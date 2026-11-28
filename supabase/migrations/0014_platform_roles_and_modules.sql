-- =====================================================================
-- 0014 — Peran platform, pendeta, dan modul lanjutan
-- Jalankan SETELAH 0013_private_stamp_and_public_page.sql
-- Aman dijalankan berulang (idempoten).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Peran baru: pendeta/gembala (level gereja) dan super admin (platform)
--    "Admin Gereja" dipetakan ke owner/admin yang sudah ada.
-- ---------------------------------------------------------------------
alter table public.church_users drop constraint if exists church_users_role_check;
alter table public.church_users
  add constraint church_users_role_check
  check (role in ('owner', 'admin', 'sekretariat', 'bendahara', 'pelayan', 'pendeta', 'member'));

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.subscription_plans (
  code text primary key,
  name text not null,
  max_churches integer,
  max_members integer,
  price_monthly numeric(14,2) not null default 0,
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true
);

alter table public.platform_admins enable row level security;
alter table public.platform_audit_logs enable row level security;
alter table public.app_settings enable row level security;
alter table public.subscription_plans enable row level security;

revoke all on public.platform_admins from anon, authenticated;
revoke all on public.platform_audit_logs from anon, authenticated;
revoke all on public.app_settings from anon, authenticated;
revoke all on public.subscription_plans from anon, authenticated;

insert into public.app_settings (key, value)
values
  ('registration', '{"enabled": true, "require_email_verification": false}'::jsonb),
  ('maintenance', '{"enabled": false, "message": ""}'::jsonb)
on conflict (key) do nothing;

insert into public.subscription_plans (code, name, max_churches, max_members, price_monthly, features)
values
  ('free', 'Gratis', 1, 100, 0, '["Jemaat", "Jadwal", "Surat", "Persembahan"]'::jsonb),
  ('pro', 'Pro', 5, 5000, 150000, '["Semua modul", "Warta", "Inventaris", "Live chat", "Laporan"]'::jsonb),
  ('enterprise', 'Enterprise', null, null, 500000, '["Semua modul", "Multi-cabang tanpa batas", "Dukungan prioritas"]'::jsonb)
on conflict (code) do nothing;

drop policy if exists "app_settings_select" on public.app_settings;
drop policy if exists "subscription_plans_select" on public.subscription_plans;
create policy "app_settings_select" on public.app_settings for select using (true);
create policy "subscription_plans_select" on public.subscription_plans
  for select using (is_active);

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid() and is_active = true
  );
$$;

revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to authenticated;

create or replace function public.log_platform_audit(
  p_action text,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Akses super admin diperlukan';
  end if;
  insert into public.platform_audit_logs (actor_id, action, details)
  values (auth.uid(), left(btrim(p_action), 120), coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke all on function public.log_platform_audit(text, jsonb) from public;
grant execute on function public.log_platform_audit(text, jsonb) to authenticated;

create or replace function public.list_platform_admins()
returns table (user_id uuid, email text, is_active boolean, created_at timestamptz)
language sql
stable
security definer
set search_path = public, auth
as $$
  select pa.user_id, u.email, pa.is_active, pa.created_at
  from public.platform_admins pa
  join auth.users u on u.id = pa.user_id
  where public.is_super_admin()
  order by pa.created_at desc;
$$;

revoke all on function public.list_platform_admins() from public;
grant execute on function public.list_platform_admins() to authenticated;

create or replace function public.set_platform_admin(p_email text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Akses super admin diperlukan';
  end if;
  select id into target from auth.users where lower(email) = lower(btrim(p_email));
  if target is null then
    raise exception 'Email tidak ditemukan';
  end if;
  if p_active then
    insert into public.platform_admins (user_id, is_active, created_by)
    values (target, true, auth.uid())
    on conflict (user_id) do update set is_active = true;
  else
    if (select count(*) from public.platform_admins where is_active = true) <= 1
       and exists (select 1 from public.platform_admins where user_id = target and is_active = true) then
      raise exception 'Super admin aktif terakhir tidak boleh dinonaktifkan';
    end if;
    update public.platform_admins set is_active = false where user_id = target;
  end if;
  perform public.log_platform_audit(
    case when p_active then 'platform.super_admin.ditambahkan' else 'platform.super_admin.dinonaktifkan' end,
    jsonb_build_object('email', p_email)
  );
end;
$$;

revoke all on function public.set_platform_admin(text, boolean) from public;
grant execute on function public.set_platform_admin(text, boolean) to authenticated;

create or replace function public.set_church_active(p_church_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Akses super admin diperlukan';
  end if;
  if not p_active and (select count(*) from public.churches where is_active = true) <= 1
     and exists (select 1 from public.churches where id = p_church_id and is_active = true) then
    raise exception 'Gereja aktif terakhir tidak boleh dinonaktifkan';
  end if;
  update public.churches set is_active = p_active where id = p_church_id;
  perform public.log_platform_audit(
    case when p_active then 'platform.gereja.diaktifkan' else 'platform.gereja.dinonaktifkan' end,
    jsonb_build_object('church_id', p_church_id)
  );
end;
$$;

revoke all on function public.set_church_active(uuid, boolean) from public;
grant execute on function public.set_church_active(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Perluasan tabel existing
-- ---------------------------------------------------------------------
alter table public.members
  add column if not exists photo_url text,
  add column if not exists spouse_name text,
  add column if not exists father_name text,
  add column if not exists mother_name text,
  add column if not exists baptism_date date,
  add column if not exists service_group text,
  add column if not exists notes text,
  add column if not exists family_id uuid,
  add column if not exists deleted_at timestamptz,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_by uuid references auth.users(id) on delete set null;

alter table public.letter_requests
  add column if not exists letter_details jsonb not null default '{}'::jsonb,
  add column if not exists signature_path text,
  add column if not exists signature_name text,
  add column if not exists approved_by uuid references auth.users(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists qr_token text,
  add column if not exists issued_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists requested_by uuid references auth.users(id) on delete set null;

create unique index if not exists idx_letter_requests_qr_token
  on public.letter_requests(qr_token) where qr_token is not null;

do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.letter_requests'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%letter_type%'
  loop
    execute 'alter table public.letter_requests drop constraint ' || quote_ident(c.conname);
  end loop;
  for c in
    select conname from pg_constraint
    where conrelid = 'public.letter_requests'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%status%'
  loop
    execute 'alter table public.letter_requests drop constraint ' || quote_ident(c.conname);
  end loop;
end $$;

alter table public.letter_requests
  add constraint letter_requests_letter_type_check
  check (letter_type in ('baptis', 'nikah', 'penyerahan_anak', 'rekomendasi', 'sidi',
    'keanggotaan', 'domisili', 'pindah_anggota', 'kunjungan', 'lainnya')),
  add constraint letter_requests_status_check
  check (status in ('draft', 'diajukan', 'diproses', 'disetujui', 'ditolak', 'terbit', 'selesai'));

do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.schedules'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%category%'
  loop
    execute 'alter table public.schedules drop constraint ' || quote_ident(c.conname);
  end loop;
end $$;

alter table public.schedules
  add constraint schedules_category_check
  check (category in ('ibadah', 'ibadah_minggu', 'ibadah_tengah_minggu', 'ibadah_doa', 'pemuda_remaja',
    'sekolah_minggu', 'perjamuan_kudus', 'baptisan', 'pernikahan', 'kkr', 'komisi',
    'warta', 'doa', 'khusus', 'lainnya'));

-- Kategori persembahan pada database existing berupa enum. Tambahkan nilai
-- yang dipakai aplikasi tanpa menghapus nilai lama.
alter type public.offering_category add value if not exists 'persembahan_umum';
alter type public.offering_category add value if not exists 'perpuluhan';
alter type public.offering_category add value if not exists 'syukur';
alter type public.offering_category add value if not exists 'diakonia';
alter type public.offering_category add value if not exists 'lainnya';

alter table public.offerings
  add column if not exists proof_path text,
  add column if not exists is_verified boolean not null default false,
  add column if not exists donor_name text,
  add column if not exists donor_user_id uuid references auth.users(id) on delete set null,
  add column if not exists verified_by uuid references auth.users(id) on delete set null,
  add column if not exists verified_at timestamptz,
  add column if not exists private_note text;

-- Jaga agar status enum lama dan flag is_verified yang dipakai aplikasi selalu sinkron.
create or replace function public.sync_offering_verification()
returns trigger
language plpgsql
as $$
begin
  if new.status is null then
    new.status := 'menunggu_verifikasi';
  end if;
  if new.is_verified then
    new.status := 'terverifikasi';
    if new.verified_at is null then new.verified_at := now(); end if;
  elsif new.status = 'terverifikasi' then
    new.is_verified := true;
  elsif new.status not in ('menunggu_verifikasi', 'ditolak') then
    new.status := 'menunggu_verifikasi';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_offering_verification on public.offerings;
create trigger trg_sync_offering_verification
  before insert or update of is_verified, status on public.offerings
  for each row execute function public.sync_offering_verification();

alter table public.schedules
  add column if not exists officers text,
  add column if not exists deleted_at timestamptz;

create or replace function public.get_platform_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when public.is_super_admin() then jsonb_build_object(
    'total_churches', (select count(*) from public.churches),
    'active_churches', (select count(*) from public.churches where is_active = true),
    'total_members', (select count(*) from public.members where deleted_at is null),
    'total_users', (select count(distinct user_id) from public.church_users),
    'total_super_admins', (select count(*) from public.platform_admins where is_active = true)
  ) else '{}'::jsonb end;
$$;

revoke all on function public.get_platform_stats() from public;
grant execute on function public.get_platform_stats() to authenticated;

-- ---------------------------------------------------------------------
-- 3. Tabel modul baru
-- ---------------------------------------------------------------------
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  family_name text not null,
  head_member_id uuid references public.members(id) on delete set null,
  address text,
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.members drop constraint if exists members_family_id_fkey;
alter table public.members
  add constraint members_family_id_fkey foreign key (family_id) references public.families(id) on delete set null;

create table if not exists public.member_history (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  member_id uuid,
  action text not null,
  changes jsonb not null default '{}'::jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  asset_code text not null,
  name text not null,
  category text,
  photo_url text,
  purchase_date date,
  purchase_price numeric(14,2),
  quantity integer not null default 1,
  condition_status text not null default 'baik',
  status text not null default 'baik',
  location text,
  responsible_person text,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, asset_code)
);

create table if not exists public.asset_maintenance (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  asset_id uuid not null references public.assets(id) on delete cascade,
  maintenance_date date not null default current_date,
  description text not null,
  cost numeric(14,2),
  performed_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.warta (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null,
  issue_date date not null default current_date,
  service_info text,
  offering_info text,
  schedule_info text,
  activities text,
  prayer_points text,
  announcements text,
  photo_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null,
  body text not null,
  audience text not null default 'semua',
  is_published boolean not null default false,
  published_at timestamptz,
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null,
  kind text not null default 'private' check (kind in ('private', 'group', 'service')),
  created_by uuid references auth.users(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_participants (
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_in_thread text not null default 'member',
  last_read_at timestamptz,
  is_muted boolean not null default false,
  is_blocked boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text,
  attachment_path text,
  attachment_name text,
  created_at timestamptz not null default now()
);
create index if not exists idx_chat_messages_thread_created
  on public.chat_messages(thread_id, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text,
  category text not null default 'informasi',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_user_created
  on public.notifications(user_id, created_at desc);

create table if not exists public.saved_drafts (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  draft_key text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (church_id, user_id, draft_key)
);

create table if not exists public.pastoral_visits (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  member_id uuid references public.members(id) on delete set null,
  visit_date date not null default current_date,
  purpose text,
  notes text,
  pastor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3b. Kompatibilitas dengan tabel yang sudah ada di database produksi
--     (skema awal memakai nama kolom/enum berbeda).
-- ---------------------------------------------------------------------
alter table public.families
  add column if not exists family_name text,
  add column if not exists head_member_id uuid,
  add column if not exists phone text,
  add column if not exists notes text;
update public.families set family_name = head_of_family_name
where family_name is null and head_of_family_name is not null;

alter table public.assets
  add column if not exists condition_status text not null default 'baik',
  add column if not exists status text not null default 'baik',
  add column if not exists location text,
  add column if not exists responsible_person text;
update public.assets set location = storage_location where location is null and storage_location is not null;
update public.assets set responsible_person = pic_name where responsible_person is null and pic_name is not null;
update public.assets set condition_status = condition::text where condition is not null;

create or replace function public.sync_asset_condition()
returns trigger
language plpgsql
as $$
begin
  if new.condition_status is null then new.condition_status := 'baik'; end if;
  if new.status is null then new.status := new.condition_status; end if;
  if new.condition_status in ('baik','rusak','perbaikan','hilang') then
    new.condition := new.condition_status::public.asset_condition;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_sync_asset_condition on public.assets;
create trigger trg_sync_asset_condition
  before insert or update of condition_status, condition on public.assets
  for each row execute function public.sync_asset_condition();

alter table public.announcements
  add column if not exists is_published boolean not null default false,
  add column if not exists audience text not null default 'semua';

alter table public.chat_threads
  add column if not exists title text,
  add column if not exists kind text not null default 'private',
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists is_active boolean not null default true;
update public.chat_threads set title = subject where title is null and subject is not null;

alter table public.chat_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text;

alter table public.notifications
  add column if not exists body text not null default '',
  add column if not exists link text,
  add column if not exists category text not null default 'informasi';

create or replace function public.sync_notification_legacy()
returns trigger
language plpgsql
as $$
begin
  new.message := new.body;
  new.link_url := new.link;
  return new;
end;
$$;
drop trigger if exists trg_sync_notification_legacy on public.notifications;
create trigger trg_sync_notification_legacy
  before insert or update of body, link on public.notifications
  for each row execute function public.sync_notification_legacy();

-- ---------------------------------------------------------------------
-- 4. Indeks performa
-- ---------------------------------------------------------------------
create index if not exists idx_members_church_deleted on public.members(church_id, deleted_at);
create index if not exists idx_members_birth_month on public.members(church_id, birth_date);
create index if not exists idx_families_church on public.families(church_id);
create index if not exists idx_assets_church on public.assets(church_id, deleted_at);
create index if not exists idx_asset_maintenance_asset on public.asset_maintenance(asset_id, maintenance_date desc);
create index if not exists idx_warta_church on public.warta(church_id, issue_date desc);
create index if not exists idx_announcements_church on public.announcements(church_id, published_at desc);
create index if not exists idx_chat_participants_user on public.chat_participants(user_id);
create index if not exists idx_platform_audit_created on public.platform_audit_logs(created_at desc);

-- ---------------------------------------------------------------------
-- 5. RLS helper untuk file privat dan thread chat
-- ---------------------------------------------------------------------
create or replace function public.is_church_staff(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_church_role(target_church_id,
    array['owner','admin','sekretariat','bendahara','pelayan','pendeta']::text[]);
$$;

revoke all on function public.is_church_staff(uuid) from public;
grant execute on function public.is_church_staff(uuid) to authenticated;

create or replace function public.can_upload_church_file(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, storage
as $$
declare
  parts text[] := storage.foldername(object_name);
  cid uuid;
begin
  if auth.uid() is null or array_length(parts, 1) is null then return false; end if;
  begin cid := parts[1]::uuid; exception when others then return false; end;
  if not public.is_church_member(cid) then return false; end if;
  return array_length(parts, 1) >= 2 and parts[2] = auth.uid()::text;
end;
$$;

create or replace function public.can_read_church_file(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, storage
as $$
declare
  parts text[] := storage.foldername(object_name);
  cid uuid;
begin
  if auth.uid() is null or array_length(parts, 1) is null then return false; end if;
  begin cid := parts[1]::uuid; exception when others then return false; end;
  if not public.is_church_member(cid) then return false; end if;
  if public.is_church_staff(cid) then return true; end if;
  return array_length(parts, 1) >= 2 and parts[2] = auth.uid()::text;
end;
$$;

revoke all on function public.can_upload_church_file(text) from public;
revoke all on function public.can_read_church_file(text) from public;
grant execute on function public.can_upload_church_file(text) to authenticated;
grant execute on function public.can_read_church_file(text) to authenticated;

create or replace function public.is_thread_participant(target_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chat_participants cp
    where cp.thread_id = target_thread_id and cp.user_id = auth.uid()
      and cp.is_blocked = false
  );
$$;

revoke all on function public.is_thread_participant(uuid) from public;
grant execute on function public.is_thread_participant(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. RLS dan grant tabel baru
-- ---------------------------------------------------------------------
alter table public.families enable row level security;
alter table public.member_history enable row level security;
alter table public.assets enable row level security;
alter table public.asset_maintenance enable row level security;
alter table public.warta enable row level security;
alter table public.announcements enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_participants enable row level security;
alter table public.chat_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.saved_drafts enable row level security;
alter table public.pastoral_visits enable row level security;

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.platform_admins, public.platform_audit_logs, public.app_settings,
  public.subscription_plans, public.letter_sequences from anon, authenticated;
grant select on public.app_settings, public.subscription_plans to authenticated;
revoke delete on public.member_history from authenticated;
revoke insert, update, delete on public.platform_admins from authenticated;

-- Keluarga jemaat
drop policy if exists "families_select" on public.families;
drop policy if exists "families_write" on public.families;
drop policy if exists "families_delete" on public.families;
create policy "families_select" on public.families
  for select using (public.is_church_member(church_id));
create policy "families_write" on public.families
  for all to authenticated
  using (public.has_church_role(church_id, array['owner','admin','sekretariat','pelayan','pendeta']::text[]))
  with check (public.has_church_role(church_id, array['owner','admin','sekretariat','pelayan','pendeta']::text[]));

-- Riwayat data jemaat (hanya staf; tidak bisa diubah/dihapus dari client)
drop policy if exists "member_history_select" on public.member_history;
create policy "member_history_select" on public.member_history
  for select using (public.has_church_role(church_id,
    array['owner','admin','sekretariat','pendeta']::text[]));

-- Aset & pemeliharaan
drop policy if exists "assets_select" on public.assets;
drop policy if exists "assets_write" on public.assets;
drop policy if exists "assets_delete" on public.assets;
create policy "assets_select" on public.assets
  for select using (public.is_church_member(church_id));
create policy "assets_write" on public.assets
  for all to authenticated
  using (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]))
  with check (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]));
drop policy if exists "asset_maintenance_all" on public.asset_maintenance;
create policy "asset_maintenance_all" on public.asset_maintenance
  for all to authenticated
  using (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]))
  with check (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]));

-- Warta: draft hanya penulis/staf, publik terbit untuk anggota
drop policy if exists "warta_select" on public.warta;
drop policy if exists "warta_write" on public.warta;
create policy "warta_select" on public.warta
  for select using (
    public.is_church_member(church_id)
    and (status = 'published' or public.has_church_role(church_id,
      array['owner','admin','sekretariat','pendeta']::text[]))
  );
create policy "warta_write" on public.warta
  for all to authenticated
  using (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]))
  with check (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]));

-- Pengumuman
drop policy if exists "announcements_select" on public.announcements;
drop policy if exists "announcements_write" on public.announcements;
create policy "announcements_select" on public.announcements
  for select using (
    public.is_church_member(church_id)
    and (is_published or public.has_church_role(church_id,
      array['owner','admin','sekretariat','pendeta']::text[]))
  );
create policy "announcements_write" on public.announcements
  for all to authenticated
  using (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]))
  with check (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]));

-- Chat: hanya peserta thread
drop policy if exists "chat_threads_select" on public.chat_threads;
create policy "chat_threads_select" on public.chat_threads
  for select using (public.is_thread_participant(id) or public.is_super_admin());
drop policy if exists "chat_participants_select" on public.chat_participants;
create policy "chat_participants_select" on public.chat_participants
  for select using (public.is_thread_participant(thread_id));
drop policy if exists "chat_messages_select" on public.chat_messages;
create policy "chat_messages_select" on public.chat_messages
  for select using (public.is_thread_participant(thread_id));
drop policy if exists "chat_messages_insert" on public.chat_messages;
create policy "chat_messages_insert" on public.chat_messages
  for insert with check (
    sender_id = auth.uid() and public.is_thread_participant(thread_id)
  );

-- Notifikasi & draft pribadi
drop policy if exists "notifications_own" on public.notifications;
create policy "notifications_own" on public.notifications
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "saved_drafts_own" on public.saved_drafts;
create policy "saved_drafts_own" on public.saved_drafts
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Kunjungan pastoral
drop policy if exists "pastoral_visits_all" on public.pastoral_visits;
create policy "pastoral_visits_all" on public.pastoral_visits
  for all to authenticated
  using (public.has_church_role(church_id, array['owner','admin','pendeta']::text[]))
  with check (public.has_church_role(church_id, array['owner','admin','pendeta']::text[]));

-- ---------------------------------------------------------------------
-- 7. Perbarui policy tabel lama untuk peran pendeta & privasi persembahan
-- ---------------------------------------------------------------------
drop policy if exists "members_insert" on public.members;
drop policy if exists "members_update" on public.members;
create policy "members_insert" on public.members
  for insert with check (public.has_church_role(church_id,
    array['owner','admin','sekretariat','pelayan','pendeta']::text[]));
create policy "members_update" on public.members
  for update
  using (public.has_church_role(church_id,
    array['owner','admin','sekretariat','pelayan','pendeta']::text[]))
  with check (public.has_church_role(church_id,
    array['owner','admin','sekretariat','pelayan','pendeta']::text[]));

drop policy if exists "schedules_insert" on public.schedules;
drop policy if exists "schedules_update" on public.schedules;
create policy "schedules_insert" on public.schedules
  for insert with check (public.has_church_role(church_id,
    array['owner','admin','sekretariat','pelayan','pendeta']::text[]));
create policy "schedules_update" on public.schedules
  for update
  using (public.has_church_role(church_id,
    array['owner','admin','sekretariat','pelayan','pendeta']::text[]))
  with check (public.has_church_role(church_id,
    array['owner','admin','sekretariat','pelayan','pendeta']::text[]));

drop policy if exists "letter_requests_update" on public.letter_requests;
create policy "letter_requests_update" on public.letter_requests
  for update
  using (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]))
  with check (public.has_church_role(church_id, array['owner','admin','sekretariat','pendeta']::text[]));

-- Nominal persembahan individu hanya untuk bendahara/admin/pendeta atau pemberinya sendiri.
drop policy if exists "offerings_select" on public.offerings;
create policy "offerings_select" on public.offerings
  for select using (
    public.has_church_role(church_id, array['owner','admin','bendahara','pendeta']::text[])
    or donor_user_id = auth.uid()
  );
drop policy if exists "offerings_insert" on public.offerings;
create policy "offerings_insert" on public.offerings
  for insert with check (
    public.has_church_role(church_id, array['owner','admin','bendahara']::text[])
    or (public.is_church_member(church_id) and donor_user_id = auth.uid() and not is_verified)
  );
drop policy if exists "offerings_update" on public.offerings;
create policy "offerings_update" on public.offerings
  for update
  using (
    public.has_church_role(church_id, array['owner','admin','bendahara']::text[])
    or (donor_user_id = auth.uid() and not is_verified)
  )
  with check (
    public.has_church_role(church_id, array['owner','admin','bendahara']::text[])
    or (donor_user_id = auth.uid() and not is_verified)
  );

-- ---------------------------------------------------------------------
-- 8. RPC modul: notifikasi, chat, ringkasan, verifikasi surat
-- ---------------------------------------------------------------------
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
  if auth.uid() is null or not public.is_church_member(p_church_id) then
    raise exception 'Akses gereja diperlukan';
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
  if auth.uid() is null or not public.has_church_role(p_church_id,
      array['owner','admin','sekretariat','pendeta']::text[]) then
    raise exception 'Akses pengurus diperlukan';
  end if;
  insert into public.notifications (church_id, user_id, title, body, link, category)
  select p_church_id, cu.user_id, left(btrim(p_title), 160), left(coalesce(p_body, ''), 1000), p_link, p_category
  from public.church_users cu
  where cu.church_id = p_church_id and cu.is_active = true and cu.role = any(p_roles);
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.create_chat_thread(
  p_church_id uuid,
  p_title text,
  p_kind text default 'private',
  p_participants uuid[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  tid uuid;
  uid uuid;
  requested uuid;
  allowed boolean;
begin
  if auth.uid() is null or not public.is_church_member(p_church_id) then
    raise exception 'Akses gereja diperlukan';
  end if;
  if p_kind not in ('private', 'group', 'service') then
    raise exception 'Jenis chat tidak valid';
  end if;
  if p_kind = 'group' and not public.has_church_role(p_church_id,
      array['owner','admin','pendeta']::text[]) then
    raise exception 'Hanya pengurus yang dapat membuat chat grup';
  end if;

  foreach requested in array coalesce(p_participants, '{}'::uuid[]) loop
    select exists (
      select 1 from public.church_users
      where church_id = p_church_id and user_id = requested and is_active = true
    ) into allowed;
    if not allowed then
      raise exception 'Peserta tidak terdaftar di gereja ini';
    end if;
  end loop;

  insert into public.chat_threads (church_id, title, subject, kind, thread_type, created_by, participant_ids)
  values (
    p_church_id,
    left(btrim(p_title), 160),
    left(btrim(p_title), 160),
    p_kind,
    case p_kind when 'private' then 'jemaat_admin'::public.chat_thread_type
                when 'group' then 'antar_jemaat'::public.chat_thread_type
                else 'pelayanan'::public.chat_thread_type end,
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

  if p_kind = 'service' or p_kind = 'group' then
    select user_id into uid from public.church_users
    where church_id = p_church_id and is_active = true
      and role in ('owner','admin','pendeta') limit 1;
    if uid is not null and uid <> auth.uid() then
      insert into public.chat_participants (thread_id, user_id)
      values (tid, uid) on conflict do nothing;
    end if;
  end if;

  return tid;
end;
$$;

create or replace function public.mark_chat_read(p_thread_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_thread_participant(p_thread_id) then
    raise exception 'Bukan peserta percakapan';
  end if;
  update public.chat_participants
  set last_read_at = now()
  where thread_id = p_thread_id and user_id = auth.uid();
end;
$$;

create or replace function public.get_offering_summary(p_church_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when public.is_church_member(p_church_id) then (
    select jsonb_build_object(
      'total_verified', coalesce(sum(amount) filter (where is_verified), 0),
      'total_pending', coalesce(sum(amount) filter (where not is_verified), 0),
      'count', count(*),
      'by_category', coalesce(jsonb_object_agg(category, total) filter (where category is not null), '{}'::jsonb)
    )
    from (
      select category, amount, is_verified, sum(amount) as total
      from public.offerings where church_id = p_church_id group by category, amount, is_verified
    ) x
  ) else '{}'::jsonb end;
$$;

create or replace function public.verify_letter_token(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when p_token is null or btrim(p_token) = '' then
    jsonb_build_object('valid', false)
  else
    coalesce((
      select jsonb_build_object(
        'valid', true,
        'church_name', c.name,
        'letter_number', lr.letter_number,
        'letter_type', lr.letter_type,
        'applicant_name', lr.applicant_name,
        'status', lr.status,
        'issued_date', lr.issued_date,
        'signed_by', lr.signature_name
      )
      from public.letter_requests lr
      join public.churches c on c.id = lr.church_id
      where lr.qr_token = btrim(p_token)
        and lr.status in ('disetujui', 'terbit', 'selesai')
    ), jsonb_build_object('valid', false))
  end;
$$;

create or replace function public.approve_letter(
  p_letter_id uuid,
  p_signature_name text,
  p_signature_path text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  church uuid;
  status_now text;
  token text;
begin
  select church_id, status into church, status_now
  from public.letter_requests where id = p_letter_id;
  if church is null then raise exception 'Surat tidak ditemukan'; end if;
  if not public.has_church_role(church, array['owner','admin','sekretariat','pendeta']::text[]) then
    raise exception 'Akses persetujuan diperlukan';
  end if;
  if status_now = 'terbit' then raise exception 'Surat sudah diterbitkan'; end if;

  token := md5(p_letter_id::text || clock_timestamp()::text || random()::text);
  update public.letter_requests
  set status = 'disetujui',
      signature_name = left(btrim(p_signature_name), 160),
      signature_path = p_signature_path,
      approved_by = auth.uid(),
      approved_at = now(),
      qr_token = token
  where id = p_letter_id;
  return token;
end;
$$;

revoke all on function public.create_notification(uuid, uuid, text, text, text, text) from public;
revoke all on function public.notify_church_role(uuid, text[], text, text, text, text) from public;
revoke all on function public.create_chat_thread(uuid, text, text, uuid[]) from public;
revoke all on function public.mark_chat_read(uuid) from public;
revoke all on function public.get_offering_summary(uuid) from public;
revoke all on function public.approve_letter(uuid, text, text) from public;
grant execute on function public.create_notification(uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.notify_church_role(uuid, text[], text, text, text, text) to authenticated;
grant execute on function public.create_chat_thread(uuid, text, text, uuid[]) to authenticated;
grant execute on function public.mark_chat_read(uuid) to authenticated;
grant execute on function public.get_offering_summary(uuid) to authenticated;
grant execute on function public.approve_letter(uuid, text, text) to authenticated;
revoke all on function public.verify_letter_token(text) from public;
grant execute on function public.verify_letter_token(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 9. Storage bucket privat untuk bukti transfer, lampiran chat, tanda tangan
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('church-documents', 'church-documents', false, 10485760,
  array['image/png','image/jpeg','image/webp','application/pdf']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "church_documents_upload" on storage.objects;
drop policy if exists "church_documents_read" on storage.objects;
drop policy if exists "church_documents_delete" on storage.objects;
create policy "church_documents_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'church-documents' and public.can_upload_church_file(name));
create policy "church_documents_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'church-documents' and public.can_read_church_file(name));
create policy "church_documents_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'church-documents' and public.can_upload_church_file(name));

-- Perluas pembacaan stempel privat untuk pendeta
drop policy if exists "church_private_assets_role_read" on storage.objects;
create policy "church_private_assets_role_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'church-private-assets' and public.can_read_church_file(name));

-- ---------------------------------------------------------------------
-- 10. Realtime untuk chat, notifikasi, dan pengumuman
-- ---------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['chat_messages','chat_participants','notifications','announcements'] loop
      begin
        execute 'alter publication supabase_realtime add table public.' || quote_ident(tbl);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 11. Pendeta juga dapat menerbitkan nomor surat (menyetujui administrasi)
-- ---------------------------------------------------------------------
create or replace function public.next_letter_number(
  p_church_id uuid,
  p_letter_type text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local_date date := (clock_timestamp() at time zone 'Asia/Jakarta')::date;
  v_year integer := extract(year from v_local_date)::integer;
  v_month integer := extract(month from v_local_date)::integer;
  v_roman text[] := array['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  v_seq integer;
  v_format text;
  v_code text;
  v_type text;
  v_result text;
begin
  if auth.uid() is null then raise exception 'Harus login terlebih dahulu'; end if;
  if not public.is_church_member(p_church_id) then raise exception 'Anda bukan anggota gereja ini'; end if;
  if not public.has_church_role(p_church_id,
      array['owner','admin','sekretariat','pendeta']::text[]) then
    raise exception 'Hanya pengurus/pendeta yang dapat menerbitkan nomor surat';
  end if;

  insert into public.letter_sequences (church_id, year, next_seq)
  values (p_church_id, v_year, 1)
  on conflict (church_id, year) do nothing;

  select next_seq into v_seq
  from public.letter_sequences
  where church_id = p_church_id and year = v_year
  for update;

  select coalesce(nullif(btrim(letter_number_format), ''), '{SEQ}/{TYPE}/{CODE}/{ROMAN_MONTH}/{YEAR}'),
         coalesce(nullif(btrim(church_code), ''), 'GRJ')
  into v_format, v_code
  from public.churches where id = p_church_id;
  if not found then raise exception 'Gereja tidak ditemukan'; end if;

  v_type := upper(regexp_replace(coalesce(p_letter_type, 'surat'), '[^A-Za-z0-9]+', '', 'g'));
  if v_type = '' then v_type := 'SURAT'; end if;

  v_result := v_format;
  v_result := replace(v_result, '{SEQ}', lpad(v_seq::text, 3, '0'));
  v_result := replace(v_result, '{TYPE}', v_type);
  v_result := replace(v_result, '{CODE}', v_code);
  v_result := replace(v_result, '{ROMAN_MONTH}', v_roman[v_month]);
  v_result := replace(v_result, '{MONTH}', lpad(v_month::text, 2, '0'));
  v_result := replace(v_result, '{YEAR}', v_year::text);
  v_result := replace(v_result, '{SHORT_YEAR}', right(v_year::text, 2));

  update public.letter_sequences set next_seq = next_seq + 1
  where church_id = p_church_id and year = v_year;
  return v_result;
end;
$$;

revoke all on function public.next_letter_number(uuid, text) from public;
grant execute on function public.next_letter_number(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 12. Role pendeta tersedia melalui RPC manajemen tim
-- ---------------------------------------------------------------------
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
  if not public.has_church_role(p_church_id, array['owner','admin']::text[]) then
    raise exception 'Hanya owner atau admin yang dapat menambah anggota tim';
  end if;
  if p_role not in ('owner','admin','sekretariat','bendahara','pelayan','pendeta','member') then
    raise exception 'Role tidak valid';
  end if;
  if p_role = 'owner' and not public.has_church_role(p_church_id, array['owner']::text[]) then
    raise exception 'Hanya owner yang dapat menetapkan owner lain';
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
  if not public.has_church_role(p_church_id, array['owner','admin']::text[]) then
    raise exception 'Hanya owner atau admin yang dapat mengubah peran';
  end if;
  if p_role not in ('owner','admin','sekretariat','bendahara','pelayan','pendeta','member') then
    raise exception 'Role tidak valid';
  end if;
  if p_role = 'owner' and not public.has_church_role(p_church_id, array['owner']::text[]) then
    raise exception 'Hanya owner yang dapat menetapkan owner lain';
  end if;
  select role into v_old_role from public.church_users
  where church_id = p_church_id and user_id = p_user_id;
  if v_old_role is null then raise exception 'Anggota tim tidak ditemukan'; end if;
  if v_old_role = 'owner' and p_role <> 'owner' then
    select count(*) into v_owner_count from public.church_users
    where church_id = p_church_id and role = 'owner' and is_active = true;
    if v_owner_count <= 1 then raise exception 'Gereja harus memiliki minimal satu owner'; end if;
  end if;
  update public.church_users set role = p_role
  where church_id = p_church_id and user_id = p_user_id;
end;
$$;

revoke all on function public.add_church_member(uuid, text, text) from public;
revoke all on function public.set_church_member_role(uuid, uuid, text) from public;
grant execute on function public.add_church_member(uuid, text, text) to authenticated;
grant execute on function public.set_church_member_role(uuid, uuid, text) to authenticated;
