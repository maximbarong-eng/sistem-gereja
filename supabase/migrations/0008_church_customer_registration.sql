-- Pendaftaran gereja baru (tenant/customer) beserta profil lengkap.
-- Jalankan SETELAH 0007_admin_bootstrap.sql. Aman dijalankan berulang.

-- 1. Lengkapi kolom profil customer. Sebagian sudah ada di project ini;
--    penambahan if not exists membuat migrasi ini aman di deployment lain.
alter table public.churches
  add column if not exists denomination varchar,
  add column if not exists registration_number varchar,
  add column if not exists founded_year integer,
  add column if not exists pastor_name varchar,
  add column if not exists phone varchar,
  add column if not exists email varchar,
  add column if not exists address text,
  add column if not exists vision text,
  add column if not exists mission text,
  add column if not exists logo_url text,
  add column if not exists stamp_url text,
  add column if not exists bank_name varchar,
  add column if not exists bank_account_number varchar,
  add column if not exists bank_account_holder varchar,
  add column if not exists qris_image_url text,
  add column if not exists letter_number_format varchar default '{SEQ}/{TYPE}/{CODE}/{ROMAN_MONTH}/{YEAR}',
  add column if not exists subscription_plan varchar default 'free',
  add column if not exists contact_name varchar,
  add column if not exists contact_phone varchar,
  add column if not exists city varchar,
  add column if not exists province varchar,
  add column if not exists postal_code varchar,
  add column if not exists member_count integer,
  add column if not exists registered_by uuid references auth.users(id) on delete set null,
  add column if not exists registered_at timestamptz not null default now();

create unique index if not exists idx_churches_slug_unique
  on public.churches (lower(slug));
create unique index if not exists idx_churches_code_unique
  on public.churches (lower(church_code));

drop trigger if exists trg_churches_updated_at on public.churches;
create trigger trg_churches_updated_at
  before update on public.churches
  for each row execute function public.set_updated_at();

-- 2. Helper peran berbasis teks (role di church_users memakai text).
create or replace function public.has_church_role(target_church_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.church_users
    where church_id = target_church_id
      and user_id = auth.uid()
      and is_active = true
      and role = any(allowed_roles)
  );
$$;

revoke all on function public.has_church_role(uuid, text[]) from public;
grant execute on function public.has_church_role(uuid, text[]) to authenticated;

-- 3. Policy lama memakai enum church_role yang tidak lagi dipakai church_users.
drop policy if exists "churches_admin_update" on public.churches;
drop policy if exists "churches_member_select" on public.churches;
drop policy if exists "churches_owner_admin_update" on public.churches;

create policy "churches_owner_admin_update" on public.churches
  for update
  using (public.has_church_role(id, array['owner', 'admin']::text[]))
  with check (public.has_church_role(id, array['owner', 'admin']::text[]));

grant update on public.churches to authenticated;

-- 4. Pendaftaran tenant: pembuat akun otomatis menjadi owner gereja baru.
--    Fungsi security definer agar pendaftaran bisa menulis churches & church_users
--    tanpa memberi izin insert langsung ke role authenticated.
create or replace function public.register_church(p_profile jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_name text := nullif(btrim(coalesce(p_profile->>'name', '')), '');
  v_base_slug text;
  v_slug text;
  v_code text;
  v_seq integer;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Harus login terlebih dahulu untuk mendaftarkan gereja';
  end if;

  if v_name is null then
    raise exception 'Nama gereja wajib diisi';
  end if;

  -- Idempoten: jika user ini sudah mendaftarkan gereja, kembalikan gereja tersebut.
  select c.id into v_id
  from public.churches c
  where c.registered_by = v_user
  order by c.created_at
  limit 1;

  if v_id is not null then
    insert into public.church_users (church_id, user_id, role, is_active)
    values (v_id, v_user, 'owner', true)
    on conflict (church_id, user_id) do update
      set role = 'owner', is_active = true;
    return v_id;
  end if;

  v_base_slug := lower(regexp_replace(v_name, '[^a-z0-9]+', '-', 'g'));
  v_base_slug := trim(both '-' from v_base_slug);
  if v_base_slug = '' then
    v_base_slug := 'gereja';
  end if;

  v_slug := v_base_slug;
  v_seq := 1;
  while exists (select 1 from public.churches where lower(slug) = v_slug) loop
    v_slug := v_base_slug || '-' || v_seq::text;
    v_seq := v_seq + 1;
  end loop;

  select count(*) + 1 into v_seq from public.churches;
  v_code := 'GRJ-' || lpad(v_seq::text, 3, '0');
  while exists (select 1 from public.churches where lower(church_code) = lower(v_code)) loop
    v_seq := v_seq + 1;
    v_code := 'GRJ-' || lpad(v_seq::text, 3, '0');
  end loop;

  insert into public.churches (
    name, slug, church_code, denomination, registration_number, founded_year,
    pastor_name, phone, email, address, vision, mission, logo_url, stamp_url,
    bank_name, bank_account_number, bank_account_holder, qris_image_url,
    letter_number_format, subscription_plan, is_active,
    registered_by, registered_at, contact_name, contact_phone,
    city, province, postal_code, member_count
  )
  values (
    v_name, v_slug, v_code,
    nullif(p_profile->>'denomination', ''),
    nullif(p_profile->>'registration_number', ''),
    case when nullif(p_profile->>'founded_year', '') is null
      then null else greatest(0, (p_profile->>'founded_year')::integer) end,
    nullif(p_profile->>'pastor_name', ''),
    nullif(p_profile->>'phone', ''),
    nullif(p_profile->>'email', ''),
    nullif(p_profile->>'address', ''),
    nullif(p_profile->>'vision', ''),
    nullif(p_profile->>'mission', ''),
    nullif(p_profile->>'logo_url', ''),
    nullif(p_profile->>'stamp_url', ''),
    nullif(p_profile->>'bank_name', ''),
    nullif(p_profile->>'bank_account_number', ''),
    nullif(p_profile->>'bank_account_holder', ''),
    nullif(p_profile->>'qris_image_url', ''),
    coalesce(nullif(p_profile->>'letter_number_format', ''), '{SEQ}/{TYPE}/{CODE}/{ROMAN_MONTH}/{YEAR}'),
    coalesce(nullif(p_profile->>'subscription_plan', ''), 'free'),
    true,
    v_user, now(),
    nullif(p_profile->>'contact_name', ''),
    nullif(p_profile->>'contact_phone', ''),
    nullif(p_profile->>'city', ''),
    nullif(p_profile->>'province', ''),
    nullif(p_profile->>'postal_code', ''),
    case when nullif(p_profile->>'member_count', '') is null
      then null else greatest(0, (p_profile->>'member_count')::integer) end
  )
  returning id into v_id;

  insert into public.church_users (church_id, user_id, role, is_active)
  values (v_id, v_user, 'owner', true)
  on conflict (church_id, user_id) do update
    set role = 'owner', is_active = true;

  return v_id;
end;
$$;

revoke all on function public.register_church(jsonb) from public;
grant execute on function public.register_church(jsonb) to authenticated;
