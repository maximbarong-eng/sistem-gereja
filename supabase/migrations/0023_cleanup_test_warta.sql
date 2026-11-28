-- 0023 — Bersihkan warta uji hasil reproduksi fitur simpan/publikasi
-- Jalankan SETELAH 0022_clear_all_churches.sql. Aman dijalankan berulang.
--
-- Baris ini dibuat saat menguji alur "Simpan draf" dan "Terbitkan" pada
-- gereja GPdI Parakletos Engkuni Pasek. Migrasi menghapus baris uji beserta
-- jejak auditnya, lalu mencatat penghapusan di audit platform.
-- Migrasi sengaja hanya menghapus baris dengan judul dan ID yang persis sama
-- agar tidak menyentuh warta nyata milik gereja.

do $$
declare
  v_warta_id uuid := '2d0e74ae-2376-440b-9e76-3e48eb42f130'::uuid;
  v_church_id uuid := '68996d8d-6d67-4f29-8cbe-1b1618e6c435'::uuid;
  v_title text;
begin
  select title
    into v_title
    from public.warta
   where id = v_warta_id
     and church_id = v_church_id;

  if not found then
    return;
  end if;

  if coalesce(v_title, '') <> 'Warta Uji Simpan' then
    raise exception
      'Baris warta % bukan data uji yang diharapkan; penghapusan dibatalkan.', v_warta_id;
  end if;

  delete from public.audit_logs
   where church_id = v_church_id
     and entity_type = 'warta'
     and entity_id = v_warta_id;

  delete from public.warta
   where id = v_warta_id
     and church_id = v_church_id;

  insert into public.platform_audit_logs (actor_id, action, details)
  values (
    'eb977d18-0ecf-434a-a9d2-9c737b2032d2'::uuid,
    'platform.warta.test_data_cleaned',
    jsonb_build_object(
      'church_id', v_church_id,
      'warta_id', v_warta_id,
      'title', v_title
    )
  );

  -- Sampul uji berada di bucket publik church-assets. Hapus bila kebijakan
  -- Storage mengizinkan; bila tidak, berkas yatim tidak mengganggu data.
  begin
    delete from storage.objects
     where bucket_id = 'church-assets'
       and name = '68996d8d-6d67-4f29-8cbe-1b1618e6c435/warta-71c7f3a0-10d2-461f-9e04-477841086664.jpg';
  exception
    when others then
      raise notice 'Gagal menghapus sampul uji dari Storage: %', sqlerrm;
  end;
end $$;
