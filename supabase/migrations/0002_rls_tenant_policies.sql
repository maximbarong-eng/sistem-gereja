-- Kebijakan RLS multi-tenant untuk tabel-tabel operasional
-- Sumber: instruksi Gemini (chat 324b8f8c12e38309)
-- Jalankan SETELAH 0001_multi_tenant_schema.sql

-- Helper: cek apakah user saat ini terdaftar aktif pada church_id tertentu
create or replace function public.is_church_member(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.church_users cu
    where cu.church_id = target_church_id
      and cu.user_id = auth.uid()
      and cu.is_active = true
  );
$$;

-- Aktifkan RLS pada semua tabel operasional
alter table public.church_users enable row level security;
alter table public.members enable row level security;
alter table public.schedules enable row level security;
alter table public.letter_requests enable row level security;
alter table public.offerings enable row level security;

-- Policy church_users: user bisa melihat keanggotaannya sendiri
drop policy if exists "church_users_select_own" on public.church_users;
create policy "church_users_select_own" on public.church_users
  for select using (user_id = auth.uid());

-- Policy baca/tulis berbasis keanggotaan gereja (church_id)
drop policy if exists "members_tenant_access" on public.members;
create policy "members_tenant_access" on public.members
  for all using (public.is_church_member(church_id))
  with check (public.is_church_member(church_id));

drop policy if exists "schedules_tenant_access" on public.schedules;
create policy "schedules_tenant_access" on public.schedules
  for all using (public.is_church_member(church_id))
  with check (public.is_church_member(church_id));

drop policy if exists "letter_requests_tenant_access" on public.letter_requests;
create policy "letter_requests_tenant_access" on public.letter_requests
  for all using (public.is_church_member(church_id))
  with check (public.is_church_member(church_id));

drop policy if exists "offerings_tenant_access" on public.offerings;
create policy "offerings_tenant_access" on public.offerings
  for all using (public.is_church_member(church_id))
  with check (public.is_church_member(church_id));

-- Catatan: sebelum halaman Login aktif, auth.uid() bernilai null sehingga
-- query browser dengan role anon ke tabel-tabel di atas mengembalikan [].
-- Data baru bisa disiapkan lewat SQL Editor (role postgres) atau setelah
-- user didaftarkan di public.church_users.
