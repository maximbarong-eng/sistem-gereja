-- 0022 — Hapus permanen seluruh gereja yang terdaftar
-- Jalankan SETELAH 0021_deactivate_secondary_superadmin.sql
--
-- Operator ingin memberi ruang bagi pendaftaran tenant baru dengan akun lain.
-- Semua baris public.churches dihapus; FK turunan memakai ON DELETE CASCADE.
-- Objek Storage pada bucket gereja yang diawali <church_id>/ ikut dihapus.
-- Jejak penghapusan dicatat ke platform_audit_logs.
--
-- PERINGATAN: tindakan ini tidak bisa dibatalkan. Migrasi idempoten: bila tidak
-- ada gereja, tidak ada perubahan maupun audit baru.

do $$
declare
  v_count integer;
  v_ids uuid[];
begin
  select count(*), array_agg(id order by created_at)
    into v_count, v_ids
    from public.churches;

  if v_count = 0 then
    return;
  end if;

  insert into public.platform_audit_logs (actor_id, action, details)
  values (
    'eb977d18-0ecf-434a-a9d2-9c737b2032d2'::uuid,
    'platform.churches.cleared',
    jsonb_build_object(
      'deleted_churches', v_count,
      'church_ids', to_jsonb(v_ids)
    )
  );

  -- Storage melarang DELETE langsung pada storage.objects. Pastikan tidak ada
  -- berkas yang tertinggal; jika ada, hapus lewat Storage API/dashboard dulu.
  if exists (
    select 1
    from storage.objects
    where bucket_id in ('church-assets', 'church-private-assets', 'church-documents')
      and split_part(name, '/', 1) in (
        select id::text from unnest(v_ids) as id
      )
  ) then
    raise exception
      'Masih ada objek Storage milik gereja yang akan dihapus. Hapus lewat Storage API terlebih dahulu.';
  end if;

  delete from public.churches;
end $$;
