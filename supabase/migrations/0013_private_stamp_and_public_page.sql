-- Stempel dipindah ke bucket privat dan halaman gereja publik lewat RPC.
-- Jalankan SETELAH 0012_audit_log.sql. Aman dijalankan berulang.

-- 1. Bucket privat untuk stempel; URL dibuat lewat signed URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'church-private-assets',
  'church-private-assets',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table public.churches
  add column if not exists stamp_object_path text;

-- 2. Pindahkan stempel lama dari bucket publik ke bucket privat.
do $$
declare
  r record;
  v_path text;
begin
  for r in
    select id, stamp_url
    from public.churches
    where stamp_object_path is null
      and stamp_url like '%/church-assets/%/stamp-%'
  loop
    v_path := substring(r.stamp_url from '/church-assets/([^?]+)');
    if v_path is not null and v_path <> '' then
      update public.churches
      set stamp_object_path = v_path,
          stamp_url = null
      where id = r.id;

      -- Jika objek sudah ada di bucket privat, hapus salinan publiknya.
      delete from storage.objects o
      where o.bucket_id = 'church-assets'
        and o.name = v_path
        and exists (
          select 1
          from storage.objects p
          where p.bucket_id = 'church-private-assets' and p.name = v_path
        );

      update storage.objects
      set bucket_id = 'church-private-assets'
      where bucket_id = 'church-assets' and name = v_path;
    end if;
  end loop;
end $$;

-- 3. Baca stempel: owner/admin/sekretariat pada gereja yang sama.
create or replace function public.can_read_church_asset(object_name text)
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

  return public.has_church_role(
    church_part::uuid,
    array['owner', 'admin', 'sekretariat']::text[]
  );
end;
$$;

revoke all on function public.can_read_church_asset(text) from public;
grant execute on function public.can_read_church_asset(text) to authenticated;

drop policy if exists "church_private_assets_role_read" on storage.objects;
drop policy if exists "church_private_assets_owner_admin_insert" on storage.objects;
drop policy if exists "church_private_assets_owner_admin_update" on storage.objects;
drop policy if exists "church_private_assets_owner_admin_delete" on storage.objects;

create policy "church_private_assets_role_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'church-private-assets'
    and public.can_read_church_asset(name)
  );

create policy "church_private_assets_owner_admin_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'church-private-assets'
    and public.can_manage_church_asset(name)
  );

create policy "church_private_assets_owner_admin_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'church-private-assets'
    and public.can_manage_church_asset(name)
  )
  with check (
    bucket_id = 'church-private-assets'
    and public.can_manage_church_asset(name)
  );

create policy "church_private_assets_owner_admin_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'church-private-assets'
    and public.can_manage_church_asset(name)
  );

-- 4. Halaman publik: hanya identitas gereja & jadwal terbit, tanpa data jemaat/surat.
create or replace function public.get_public_church_page(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_church public.churches%rowtype;
  v_schedules jsonb;
begin
  select * into v_church
  from public.churches
  where lower(btrim(slug)) = lower(btrim(coalesce(p_slug, '')))
    and is_active = true;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'title', s.title,
        'category', s.category,
        'event_date', s.event_date,
        'start_time', s.start_time,
        'end_time', s.end_time,
        'location', s.location,
        'speaker_or_leader', s.speaker_or_leader
      )
      order by s.event_date, s.start_time nulls last
    ),
    '[]'::jsonb
  )
  into v_schedules
  from (
    select *
    from public.schedules
    where church_id = v_church.id
      and is_published = true
      and event_date >= current_date
    order by event_date, start_time nulls last
    limit 10
  ) s;

  return jsonb_build_object(
    'name', v_church.name,
    'church_code', v_church.church_code,
    'denomination', v_church.denomination,
    'founded_year', v_church.founded_year,
    'pastor_name', v_church.pastor_name,
    'phone', v_church.phone,
    'email', v_church.email,
    'address', v_church.address,
    'city', v_church.city,
    'province', v_church.province,
    'postal_code', v_church.postal_code,
    'vision', v_church.vision,
    'mission', v_church.mission,
    'logo_url', v_church.logo_url,
    'qris_image_url', v_church.qris_image_url,
    'subscription_plan', v_church.subscription_plan,
    'schedules', v_schedules
  );
end;
$$;

revoke all on function public.get_public_church_page(text) from public;
grant execute on function public.get_public_church_page(text) to anon, authenticated;
