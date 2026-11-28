-- Manajemen pengurus/anggota tim per gereja.
-- Jalankan SETELAH 0008_church_customer_registration.sql. Aman dijalankan berulang.

-- 1. Kode undangan gereja. Anggotanya bisa dibagikan owner/admin; yang memakai
--    kode ini selalu mendapat role 'member' (tidak bisa menaikkan hak sendiri).
alter table public.churches
  add column if not exists invite_code varchar;

create unique index if not exists idx_churches_invite_code_unique
  on public.churches (upper(invite_code));

do $$
declare
  r record;
begin
  for r in select id from public.churches where invite_code is null loop
    update public.churches
    set invite_code = upper(substr(md5(r.id::text || clock_timestamp()::text || random()::text), 1, 8))
    where id = r.id;
  end loop;
end $$;

-- 2. Anggota melihat keanggotaannya sendiri; owner/admin melihat seluruh tim.
drop policy if exists "church_users_select_own" on public.church_users;
drop policy if exists "church_users_select_team" on public.church_users;
create policy "church_users_select_team" on public.church_users
  for select using (
    user_id = auth.uid()
    or public.has_church_role(church_id, array['owner', 'admin']::text[])
  );

-- Tulis ke church_users hanya melalui RPC security definer di bawah.
revoke insert, update, delete on public.church_users from authenticated;
grant select on public.church_users to authenticated;

-- 3. Daftar tim lengkap dengan email (dari auth.users, hanya untuk owner/admin).
create or replace function public.list_church_team(p_church_id uuid)
returns table (
  id uuid,
  user_id uuid,
  email text,
  full_name text,
  role text,
  is_active boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    cu.id,
    cu.user_id,
    u.email,
    coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1)) as full_name,
    cu.role,
    cu.is_active,
    cu.created_at
  from public.church_users cu
  join auth.users u on u.id = cu.user_id
  where cu.church_id = p_church_id
    and (
      public.has_church_role(p_church_id, array['owner', 'admin']::text[])
      or cu.user_id = auth.uid()
    )
  order by
    case cu.role when 'owner' then 0 when 'admin' then 1 else 2 end,
    cu.created_at;
$$;

-- 4. Tambah/diperbarui anggota tim berdasarkan email akun yang sudah terdaftar.
create or replace function public.add_church_member(
  p_church_id uuid,
  p_email text,
  p_role text default 'member'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if not public.has_church_role(p_church_id, array['owner', 'admin']::text[]) then
    raise exception 'Hanya owner atau admin yang dapat menambah anggota tim';
  end if;

  if p_role not in ('owner', 'admin', 'sekretariat', 'bendahara', 'pelayan', 'member') then
    raise exception 'Role tidak valid';
  end if;

  if p_role = 'owner' and not public.has_church_role(p_church_id, array['owner']::text[]) then
    raise exception 'Hanya owner yang dapat menetapkan owner lain';
  end if;

  if v_email = '' then
    raise exception 'Email anggota wajib diisi';
  end if;

  select id into v_target from auth.users where lower(email) = v_email;
  if v_target is null then
    raise exception 'Akun dengan email tersebut belum terdaftar. Minta yang bersangkutan mendaftar/masuk dulu.';
  end if;

  insert into public.church_users (church_id, user_id, role, is_active)
  values (p_church_id, v_target, p_role, true)
  on conflict (church_id, user_id)
  do update set role = excluded.role, is_active = true;

  return v_target;
end;
$$;

-- 5. Ubah role. Owner terakhir tidak boleh diturunkan; owner baru hanya oleh owner.
create or replace function public.set_church_member_role(
  p_church_id uuid,
  p_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_role text;
  v_owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if not public.has_church_role(p_church_id, array['owner', 'admin']::text[]) then
    raise exception 'Hanya owner atau admin yang dapat mengubah peran';
  end if;

  if p_role not in ('owner', 'admin', 'sekretariat', 'bendahara', 'pelayan', 'member') then
    raise exception 'Role tidak valid';
  end if;

  if p_role = 'owner' and not public.has_church_role(p_church_id, array['owner']::text[]) then
    raise exception 'Hanya owner yang dapat menetapkan owner lain';
  end if;

  select role into v_old_role
  from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
  if v_old_role is null then
    raise exception 'Anggota tim tidak ditemukan';
  end if;

  if v_old_role = 'owner' and p_role <> 'owner' then
    select count(*) into v_owner_count
    from public.church_users
    where church_id = p_church_id and role = 'owner' and is_active = true;
    if v_owner_count <= 1 then
      raise exception 'Gereja harus memiliki minimal satu owner';
    end if;
  end if;

  update public.church_users
  set role = p_role
  where church_id = p_church_id and user_id = p_user_id;
end;
$$;

-- 6. Aktifkan/nonaktifkan akses. Owner terakhir dan akun sendiri tidak boleh
--    dinonaktifkan agar gereja tidak kehilangan pengelola.
create or replace function public.set_church_member_active(
  p_church_id uuid,
  p_user_id uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_role text;
  v_owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if not public.has_church_role(p_church_id, array['owner', 'admin']::text[]) then
    raise exception 'Hanya owner atau admin yang dapat mengubah status akses';
  end if;

  select role into v_old_role
  from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
  if v_old_role is null then
    raise exception 'Anggota tim tidak ditemukan';
  end if;

  if p_active = false and p_user_id = auth.uid() then
    raise exception 'Tidak dapat menonaktifkan akun sendiri';
  end if;

  if p_active = false and v_old_role = 'owner' then
    select count(*) into v_owner_count
    from public.church_users
    where church_id = p_church_id and role = 'owner' and is_active = true;
    if v_owner_count <= 1 then
      raise exception 'Gereja harus memiliki minimal satu owner aktif';
    end if;
  end if;

  update public.church_users
  set is_active = p_active
  where church_id = p_church_id and user_id = p_user_id;
end;
$$;

-- 7. Hapus anggota tim (proteksi owner terakhir).
create or replace function public.remove_church_member(
  p_church_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_role text;
  v_owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if not public.has_church_role(p_church_id, array['owner', 'admin']::text[]) then
    raise exception 'Hanya owner atau admin yang dapat menghapus anggota tim';
  end if;

  select role into v_old_role
  from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
  if v_old_role is null then
    raise exception 'Anggota tim tidak ditemukan';
  end if;

  if v_old_role = 'owner' then
    select count(*) into v_owner_count
    from public.church_users
    where church_id = p_church_id and role = 'owner' and is_active = true;
    if v_owner_count <= 1 then
      raise exception 'Gereja harus memiliki minimal satu owner';
    end if;
  end if;

  delete from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
end;
$$;

-- 8. Kode undangan: dibuat/dilihat owner & admin, dipakai user lain untuk gabung.
create or replace function public.get_church_invite_code(p_church_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if not public.has_church_role(p_church_id, array['owner', 'admin']::text[]) then
    raise exception 'Hanya owner atau admin yang dapat melihat kode undangan';
  end if;

  select invite_code into v_code from public.churches where id = p_church_id;
  if v_code is null then
    v_code := upper(substr(md5(p_church_id::text || clock_timestamp()::text || random()::text), 1, 8));
    update public.churches set invite_code = v_code where id = p_church_id;
  end if;

  return v_code;
end;
$$;

create or replace function public.join_church_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  select id into v_church_id
  from public.churches
  where upper(invite_code) = upper(btrim(coalesce(p_code, '')))
    and is_active = true;

  if v_church_id is null then
    raise exception 'Kode undangan tidak ditemukan atau gereja tidak aktif';
  end if;

  insert into public.church_users (church_id, user_id, role, is_active)
  values (v_church_id, auth.uid(), 'member', true)
  on conflict (church_id, user_id) do nothing;

  return v_church_id;
end;
$$;

revoke all on function public.list_church_team(uuid) from public;
revoke all on function public.add_church_member(uuid, text, text) from public;
revoke all on function public.set_church_member_role(uuid, uuid, text) from public;
revoke all on function public.set_church_member_active(uuid, uuid, boolean) from public;
revoke all on function public.remove_church_member(uuid, uuid) from public;
revoke all on function public.get_church_invite_code(uuid) from public;
revoke all on function public.join_church_by_code(text) from public;

grant execute on function public.list_church_team(uuid) to authenticated;
grant execute on function public.add_church_member(uuid, text, text) to authenticated;
grant execute on function public.set_church_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.set_church_member_active(uuid, uuid, boolean) to authenticated;
grant execute on function public.remove_church_member(uuid, uuid) to authenticated;
grant execute on function public.get_church_invite_code(uuid) to authenticated;
grant execute on function public.join_church_by_code(text) to authenticated;
