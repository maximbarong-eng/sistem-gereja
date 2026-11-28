-- 0025 — Bersihkan warta uji pengujian portal publik
-- Jalankan SETELAH 0024_public_warta.sql. Aman dijalankan berulang.
--
-- Dua baris ini dibuat saat memverifikasi bahwa RPC get_public_church_page
-- menyembunyikan draf dan menampilkan warta published. Migrasi hanya menghapus
-- baris dengan ID dan judul yang persis sama, beserta jejak auditnya.

do $$
declare
  v_church_id uuid := '68996d8d-6d67-4f29-8cbe-1b1618e6c435'::uuid;
  v_ids uuid[] := array[
    'cd892069-a0c2-41e3-be14-feb86b2afda3'::uuid,
    '734a704a-e3f4-4c52-a60c-dbcc6210968b'::uuid
  ]::uuid[];
  v_row record;
begin
  for v_row in
    select id, title
      from public.warta
     where id = any(v_ids)
       and church_id = v_church_id
  loop
    if v_row.title not in ('Uji Publik RPC', 'Uji Audit UI') then
      raise exception
        'Baris warta % dengan judul % bukan data uji yang diharapkan; penghapusan dibatalkan.',
        v_row.id, v_row.title;
    end if;

    delete from public.audit_logs
     where church_id = v_church_id
       and entity_type = 'warta'
       and entity_id = v_row.id;

    delete from public.warta
     where id = v_row.id
       and church_id = v_church_id;

    insert into public.platform_audit_logs (actor_id, action, details)
    values (
      'eb977d18-0ecf-434a-a9d2-9c737b2032d2'::uuid,
      'platform.warta.test_data_cleaned',
      jsonb_build_object(
        'church_id', v_church_id,
        'warta_id', v_row.id,
        'title', v_row.title,
        'source', '0025_cleanup_public_warta_test'
      )
    );
  end loop;
end $$;
