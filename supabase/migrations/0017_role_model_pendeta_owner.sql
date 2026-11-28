-- 0017 — Model peran gereja:
--   Pendeta/Gembala = setara owner
--   Pengurus Gereja (admin) = admin gereja
--   Jemaat (member) = hanya melihat informasi dan chat (read-only)
--
-- Migrasi idempoten. Menimpa policy/RPC lama yang masih memakai owner/admin saja.

-- ---------------------------------------------------------------------
-- 1. Helper peran
-- ---------------------------------------------------------------------
create or replace function public.is_church_owner_like(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_church_role(target_church_id, array['owner', 'pendeta']::text[]);
$$;

create or replace function public.is_church_admin_like(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_church_role(target_church_id, array['owner', 'pendeta', 'admin']::text[]);
$$;

create or replace function public.is_church_staff(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_church_role(
    target_church_id,
    array['owner', 'pendeta', 'admin', 'sekretariat', 'bendahara', 'pelayan']::text[]
  );
$$;

revoke all on function public.is_church_owner_like(uuid) from public;
revoke all on function public.is_church_admin_like(uuid) from public;
revoke all on function public.is_church_staff(uuid) from public;
grant execute on function public.is_church_owner_like(uuid) to authenticated;
grant execute on function public.is_church_admin_like(uuid) to authenticated;
grant execute on function public.is_church_staff(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. RLS: Jemaat read-only, Pendeta setara owner
-- ---------------------------------------------------------------------
drop policy if exists "church_users_select_team" on public.church_users;
create policy "church_users_select_team" on public.church_users
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_church_admin_like(church_id)
  );

drop policy if exists "churches_owner_admin_update" on public.churches;
create policy "churches_owner_admin_update" on public.churches
  for update using (public.is_church_admin_like(id))
  with check (public.is_church_admin_like(id));

drop policy if exists "members_insert" on public.members;
drop policy if exists "members_update" on public.members;
drop policy if exists "members_delete" on public.members;
create policy "members_insert" on public.members
  for insert with check (public.is_church_staff(church_id));
create policy "members_update" on public.members
  for update
  using (public.is_church_staff(church_id))
  with check (public.is_church_staff(church_id));
create policy "members_delete" on public.members
  for delete using (public.is_church_admin_like(church_id));

drop policy if exists "schedules_insert" on public.schedules;
drop policy if exists "schedules_update" on public.schedules;
drop policy if exists "schedules_delete" on public.schedules;
create policy "schedules_insert" on public.schedules
  for insert with check (public.is_church_staff(church_id));
create policy "schedules_update" on public.schedules
  for update
  using (public.is_church_staff(church_id))
  with check (public.is_church_staff(church_id));
create policy "schedules_delete" on public.schedules
  for delete using (public.is_church_admin_like(church_id));

-- Jemaat tidak dapat mengajukan/mengubah surat; pengajuan dibuat oleh staf gereja.
drop policy if exists "letter_requests_insert" on public.letter_requests;
drop policy if exists "letter_requests_update" on public.letter_requests;
drop policy if exists "letter_requests_delete" on public.letter_requests;
create policy "letter_requests_insert" on public.letter_requests
  for insert with check (public.is_church_staff(church_id));
create policy "letter_requests_update" on public.letter_requests
  for update
  using (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['sekretariat']::text[])
  )
  with check (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['sekretariat']::text[])
  );
create policy "letter_requests_delete" on public.letter_requests
  for delete using (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['sekretariat']::text[])
  );

-- Persembahan hanya dicatat/diverifikasi bendahara/pengurus/pendeta/owner.
drop policy if exists "offerings_insert" on public.offerings;
drop policy if exists "offerings_update" on public.offerings;
drop policy if exists "offerings_delete" on public.offerings;
create policy "offerings_insert" on public.offerings
  for insert with check (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['bendahara']::text[])
  );
create policy "offerings_update" on public.offerings
  for update
  using (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['bendahara']::text[])
  )
  with check (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['bendahara']::text[])
  );
create policy "offerings_delete" on public.offerings
  for delete using (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['bendahara']::text[])
  );

drop policy if exists "audit_logs_owner_admin_select" on public.audit_logs;
create policy "audit_logs_owner_admin_select" on public.audit_logs
  for select using (public.is_church_admin_like(church_id));

drop policy if exists "saved_drafts_own" on public.saved_drafts;
create policy "saved_drafts_own" on public.saved_drafts
  for all to authenticated
  using (user_id = auth.uid() and public.is_church_staff(church_id))
  with check (user_id = auth.uid() and public.is_church_staff(church_id));

drop policy if exists "member_history_select" on public.member_history;
create policy "member_history_select" on public.member_history
  for select using (
    public.is_church_admin_like(church_id)
    or public.has_church_role(church_id, array['sekretariat']::text[])
  );

drop policy if exists "pastoral_visits_all" on public.pastoral_visits;
create policy "pastoral_visits_all" on public.pastoral_visits
  for all to authenticated
  using (public.is_church_admin_like(church_id))
  with check (public.is_church_admin_like(church_id));

-- ---------------------------------------------------------------------
-- 3. Storage: Pendeta/Gembala ikut mengelola aset & stempel gereja
-- ---------------------------------------------------------------------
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
  return public.is_church_admin_like(church_part::uuid);
end;
$$;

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
  return public.is_church_admin_like(church_part::uuid)
    or public.has_church_role(church_part::uuid, array['sekretariat']::text[]);
end;
$$;

revoke all on function public.can_manage_church_asset(text) from public;
revoke all on function public.can_read_church_asset(text) from public;
grant execute on function public.can_manage_church_asset(text) to authenticated;
grant execute on function public.can_read_church_asset(text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. RPC manajemen tim: Pendeta/Gembala setara owner
-- ---------------------------------------------------------------------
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
    and (public.is_church_admin_like(p_church_id) or cu.user_id = auth.uid())
  order by
    case cu.role
      when 'owner' then 0
      when 'pendeta' then 1
      when 'admin' then 2
      else 3
    end,
    cu.created_at;
$$;

create or replace function public.add_church_member(
  p_church_id uuid,
  p_email text,
  p_role text default 'member'
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_target uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if auth.uid() is null then raise exception 'Harus login terlebih dahulu'; end if;
  if not public.is_church_admin_like(p_church_id) then
    raise exception 'Hanya owner, pendeta, atau pengurus gereja yang dapat menambah anggota tim';
  end if;
  if p_role not in ('owner','admin','sekretariat','bendahara','pelayan','pendeta','member') then
    raise exception 'Role tidak valid';
  end if;
  if p_role = 'owner' and not public.is_church_owner_like(p_church_id) then
    raise exception 'Hanya owner/pendeta yang dapat menetapkan owner lain';
  end if;
  if v_email = '' then raise exception 'Email anggota wajib diisi'; end if;
  select id into v_target from auth.users where lower(email) = v_email;
  if v_target is null then
    raise exception 'Akun dengan email tersebut belum terdaftar. Minta yang bersangkutan mendaftar/masuk dulu.';
  end if;
  insert into public.church_users (church_id, user_id, role, is_active)
  values (p_church_id, v_target, p_role, true)
  on conflict (church_id, user_id) do update set role = excluded.role, is_active = true;
  return v_target;
end;
$$;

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
  if auth.uid() is null then raise exception 'Harus login terlebih dahulu'; end if;
  if not public.is_church_admin_like(p_church_id) then
    raise exception 'Hanya owner, pendeta, atau pengurus gereja yang dapat mengubah peran';
  end if;
  if p_role not in ('owner','admin','sekretariat','bendahara','pelayan','pendeta','member') then
    raise exception 'Role tidak valid';
  end if;
  if p_role = 'owner' and not public.is_church_owner_like(p_church_id) then
    raise exception 'Hanya owner/pendeta yang dapat menetapkan owner lain';
  end if;
  select role into v_old_role from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
  if v_old_role is null then raise exception 'Anggota tim tidak ditemukan'; end if;
  if v_old_role in ('owner','pendeta') and p_role <> v_old_role then
    select count(*) into v_owner_count from public.church_users
    where church_id = p_church_id and role in ('owner','pendeta') and is_active = true;
    if v_owner_count <= 1 then
      raise exception 'Gereja harus memiliki minimal satu owner/pendeta';
    end if;
  end if;
  update public.church_users set role = p_role
  where church_id = p_church_id and user_id = p_user_id;
end;
$$;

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
  if auth.uid() is null then raise exception 'Harus login terlebih dahulu'; end if;
  if not public.is_church_admin_like(p_church_id) then
    raise exception 'Hanya owner, pendeta, atau pengurus gereja yang dapat mengubah status akses';
  end if;
  select role into v_old_role from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
  if v_old_role is null then raise exception 'Anggota tim tidak ditemukan'; end if;
  if p_active = false and p_user_id = auth.uid() then
    raise exception 'Tidak dapat menonaktifkan akun sendiri';
  end if;
  if p_active = false and v_old_role in ('owner','pendeta') then
    select count(*) into v_owner_count from public.church_users
    where church_id = p_church_id and role in ('owner','pendeta') and is_active = true;
    if v_owner_count <= 1 then
      raise exception 'Gereja harus memiliki minimal satu owner/pendeta aktif';
    end if;
  end if;
  update public.church_users set is_active = p_active
  where church_id = p_church_id and user_id = p_user_id;
end;
$$;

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
  if auth.uid() is null then raise exception 'Harus login terlebih dahulu'; end if;
  if not public.is_church_admin_like(p_church_id) then
    raise exception 'Hanya owner, pendeta, atau pengurus gereja yang dapat menghapus anggota tim';
  end if;
  select role into v_old_role from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
  if v_old_role is null then raise exception 'Anggota tim tidak ditemukan'; end if;
  if v_old_role in ('owner','pendeta') then
    select count(*) into v_owner_count from public.church_users
    where church_id = p_church_id and role in ('owner','pendeta') and is_active = true;
    if v_owner_count <= 1 then
      raise exception 'Gereja harus memiliki minimal satu owner/pendeta';
    end if;
  end if;
  delete from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
end;
$$;

create or replace function public.get_church_invite_code(p_church_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if auth.uid() is null then raise exception 'Harus login terlebih dahulu'; end if;
  if not public.is_church_admin_like(p_church_id) then
    raise exception 'Hanya owner, pendeta, atau pengurus gereja yang dapat melihat kode undangan';
  end if;
  select invite_code into v_code from public.churches where id = p_church_id;
  if v_code is null then
    v_code := upper(substr(md5(p_church_id::text || clock_timestamp()::text || random()::text), 1, 8));
    update public.churches set invite_code = v_code where id = p_church_id;
  end if;
  return v_code;
end;
$$;

revoke all on function public.list_church_team(uuid) from public;
revoke all on function public.add_church_member(uuid, text, text) from public;
revoke all on function public.set_church_member_role(uuid, uuid, text) from public;
revoke all on function public.set_church_member_active(uuid, uuid, boolean) from public;
revoke all on function public.remove_church_member(uuid, uuid) from public;
revoke all on function public.get_church_invite_code(uuid) from public;
grant execute on function public.list_church_team(uuid) to authenticated;
grant execute on function public.add_church_member(uuid, text, text) to authenticated;
grant execute on function public.set_church_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.set_church_member_active(uuid, uuid, boolean) to authenticated;
grant execute on function public.remove_church_member(uuid, uuid) to authenticated;
grant execute on function public.get_church_invite_code(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. RPC lain: penulisan hanya staf; jemaat tetap bisa chat & melihat info
-- ---------------------------------------------------------------------
create or replace function public.log_audit(
  p_church_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Harus login terlebih dahulu'; end if;
  if btrim(coalesce(p_action, '')) = '' or btrim(coalesce(p_entity_type, '')) = '' then
    raise exception 'Aksi dan jenis data wajib diisi';
  end if;
  if not public.is_church_staff(p_church_id) then
    raise exception 'Akses staf gereja diperlukan';
  end if;
  insert into public.audit_logs (
    church_id, actor_id, action, entity_type, entity_name, entity_id, details
  )
  values (
    p_church_id,
    auth.uid(),
    left(btrim(p_action), 120),
    left(btrim(p_entity_type), 80),
    left(btrim(p_entity_type), 80),
    p_entity_id,
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

create or replace function public.create_notification(
  p_church_id uuid,
  p_user_id uuid,
  p_title text,
  p_body text default '',
  p_link text default null,
  p_category text default 'informasi'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  nid uuid;
begin
  if auth.uid() is null or not public.is_church_staff(p_church_id) then
    raise exception 'Akses staf gereja diperlukan';
  end if;
  insert into public.notifications (church_id, user_id, title, body, link, category)
  values (p_church_id, p_user_id, left(btrim(p_title), 160), left(coalesce(p_body, ''), 1000), p_link, p_category)
  returning id into nid;
  return nid;
end;
$$;

create or replace function public.notify_church_role(
  p_church_id uuid,
  p_roles text[],
  p_title text,
  p_body text default '',
  p_link text default null,
  p_category text default 'informasi'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if auth.uid() is null or not public.is_church_staff(p_church_id) then
    raise exception 'Akses staf gereja diperlukan';
  end if;
  insert into public.notifications (church_id, user_id, title, body, link, category)
  select p_church_id, cu.user_id, left(btrim(p_title), 160), left(coalesce(p_body, ''), 1000), p_link, p_category
  from public.church_users cu
  where cu.church_id = p_church_id and cu.is_active = true and cu.role = any(p_roles);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.log_audit(uuid, text, text, uuid, jsonb) from public;
revoke all on function public.create_notification(uuid, uuid, text, text, text, text) from public;
revoke all on function public.notify_church_role(uuid, text[], text, text, text, text) from public;
grant execute on function public.log_audit(uuid, text, text, uuid, jsonb) to authenticated;
grant execute on function public.create_notification(uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.notify_church_role(uuid, text[], text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Live Chat: jemaat boleh chat, tetapi hanya pada thread yang diikuti.
--    Menimpa policy lama yang memakai enum church_role dan policy insert
--    dengan pemeriksaan church_id = church_id (tidak membatasi peserta).
-- ---------------------------------------------------------------------
drop policy if exists "chat_messages_insert" on public.chat_messages;
create policy "chat_messages_insert" on public.chat_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_thread_participant(thread_id));

drop policy if exists "chat_messages_sender_insert" on public.chat_messages;
create policy "chat_messages_sender_insert" on public.chat_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_thread_participant(thread_id));

drop policy if exists "chat_messages_thread_member" on public.chat_messages;
create policy "chat_messages_thread_member" on public.chat_messages
  for select to authenticated
  using (
    public.is_thread_participant(thread_id)
    or public.is_church_admin_like((
      select t.church_id from public.chat_threads t where t.id = chat_messages.thread_id
    ))
    or public.is_super_admin()
  );

drop policy if exists "chat_threads_participant" on public.chat_threads;
create policy "chat_threads_participant" on public.chat_threads
  for all to authenticated
  using (
    public.is_super_admin()
    or auth.uid() = any(participant_ids)
    or public.is_church_admin_like(church_id)
  )
  with check (
    auth.uid() = any(participant_ids)
    or public.is_church_admin_like(church_id)
  );
