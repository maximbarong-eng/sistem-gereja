-- Aset gereja (logo, stempel, QRIS) di Supabase Storage.
-- Jalankan SETELAH 0009_team_management.sql. Aman dijalankan berulang.

-- 1. Bucket publik agar URL gambar bisa dipakai surat & halaman persembahan.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'church-assets',
  'church-assets',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 2. Penentu hak kelola aset berdasarkan folder pertama: {church_id}/...
--    Fungsi security definer agar bisa membaca church_users tanpa RLS bentrok.
create or replace function public.can_manage_church_asset(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, storage
as $$
declare
  church_part text := (storage.foldername(object_name))[1];
begin
  if church_part is null
     or church_part !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return false;
  end if;

  return public.has_church_role(church_part::uuid, array['owner', 'admin']::text[]);
end;
$$;

revoke all on function public.can_manage_church_asset(text) from public;
grant execute on function public.can_manage_church_asset(text) to authenticated;

-- 3. Policies: semua orang boleh membaca, hanya owner/admin gereja yang mengelola.
drop policy if exists "church_assets_public_read" on storage.objects;
drop policy if exists "church_assets_owner_admin_insert" on storage.objects;
drop policy if exists "church_assets_owner_admin_update" on storage.objects;
drop policy if exists "church_assets_owner_admin_delete" on storage.objects;

create policy "church_assets_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'church-assets');

create policy "church_assets_owner_admin_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'church-assets'
    and public.can_manage_church_asset(name)
  );

create policy "church_assets_owner_admin_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'church-assets'
    and public.can_manage_church_asset(name)
  )
  with check (
    bucket_id = 'church-assets'
    and public.can_manage_church_asset(name)
  );

create policy "church_assets_owner_admin_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'church-assets'
    and public.can_manage_church_asset(name)
  );
