-- 0018 — Live Chat untuk semua anggota gereja.
--
-- Sebelumnya only owner/pendeta/pengurus yang bisa melihat daftar peserta dan
-- membuat grup. Sekarang setiap anggota aktif gereja dapat:
--   - melihat daftar anggota gereja untuk memilih peserta chat (tanpa membocorkan
--     email ke jemaat biasa),
--   - membuat percakapan pribadi/grup/layanan,
--   - mengirim pesan secara realtime di thread yang diikuti.
-- Migrasi idempoten dan aman dijalankan ulang.

-- ---------------------------------------------------------------------
-- 1. Daftar pengguna untuk keperluan chat, tersedia untuk semua anggota gereja
-- ---------------------------------------------------------------------
create or replace function public.list_church_chat_users(p_church_id uuid)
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
    case
      when public.is_church_staff(p_church_id) then u.email
      else null
    end as email,
    coalesce(
      nullif(u.raw_user_meta_data ->> 'full_name', ''),
      split_part(u.email, '@', 1)
    ) as full_name,
    cu.role,
    cu.is_active,
    cu.created_at
  from public.church_users cu
  join auth.users u on u.id = cu.user_id
  where cu.church_id = p_church_id
    and cu.is_active = true
    and public.is_church_member(p_church_id)
  order by
    case cu.role
      when 'owner' then 0
      when 'pendeta' then 1
      when 'admin' then 2
      else 3
    end,
    full_name;
$$;

revoke all on function public.list_church_chat_users(uuid) from public;
grant execute on function public.list_church_chat_users(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Semua anggota gereja boleh membuat percakapan
-- ---------------------------------------------------------------------
create or replace function public.create_chat_thread(
  p_church_id uuid,
  p_title text,
  p_kind text default 'private',
  p_participants uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  tid uuid;
  staff_id uuid;
  requested uuid;
  allowed boolean;
begin
  if auth.uid() is null or not public.is_church_member(p_church_id) then
    raise exception 'Akses gereja diperlukan';
  end if;
  if p_kind not in ('private', 'group', 'service') then
    raise exception 'Jenis chat tidak valid';
  end if;
  if btrim(coalesce(p_title, '')) = '' then
    raise exception 'Judul percakapan wajib diisi';
  end if;

  -- Setiap peserta harus masih aktif di gereja yang sama.
  foreach requested in array coalesce(p_participants, '{}'::uuid[]) loop
    select exists (
      select 1
      from public.church_users
      where church_id = p_church_id
        and user_id = requested
        and is_active = true
    ) into allowed;
    if not allowed then
      raise exception 'Peserta tidak terdaftar di gereja ini';
    end if;
  end loop;

  insert into public.chat_threads (
    church_id,
    title,
    subject,
    kind,
    thread_type,
    created_by,
    participant_ids
  )
  values (
    p_church_id,
    left(btrim(p_title), 160),
    left(btrim(p_title), 160),
    p_kind,
    case p_kind
      when 'private' then 'jemaat_admin'::public.chat_thread_type
      when 'group' then 'antar_jemaat'::public.chat_thread_type
      else 'pelayanan'::public.chat_thread_type
    end,
    auth.uid(),
    coalesce(p_participants, '{}'::uuid[]) || array[auth.uid()]
  )
  returning id into tid;

  insert into public.chat_participants (thread_id, user_id, role_in_thread)
  values (tid, auth.uid(), 'admin');

  foreach requested in array coalesce(p_participants, '{}'::uuid[]) loop
    if requested <> auth.uid() then
      insert into public.chat_participants (thread_id, user_id)
      values (tid, requested)
      on conflict do nothing;
    end if;
  end loop;

  -- Grup dan layanan selalu memiliki minimal satu pengurus/pendeta aktif.
  if p_kind in ('group', 'service') then
    select cu.user_id into staff_id
    from public.church_users cu
    where cu.church_id = p_church_id
      and cu.is_active = true
      and cu.user_id <> auth.uid()
      and cu.role in ('owner', 'pendeta', 'admin')
    order by
      case cu.role when 'owner' then 0 when 'pendeta' then 1 else 2 end,
      cu.created_at
    limit 1;

    if staff_id is not null then
      insert into public.chat_participants (thread_id, user_id)
      values (tid, staff_id)
      on conflict do nothing;
      update public.chat_threads
      set participant_ids = participant_ids || array[staff_id]
      where id = tid
        and not (staff_id = any(participant_ids));
    end if;
  end if;

  return tid;
end;
$$;

revoke all on function public.create_chat_thread(uuid, text, text, uuid[]) from public;
grant execute on function public.create_chat_thread(uuid, text, text, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Pastikan tabel chat tetap masuk publikasi Realtime
-- ---------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['chat_messages', 'chat_participants', 'chat_threads'] loop
      begin
        execute 'alter publication supabase_realtime add table public.' || quote_ident(tbl);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end $$;
