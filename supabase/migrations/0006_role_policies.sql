-- Policies RLS berbasis peran, melengkapi 0002_rls_tenant_policies.sql.
-- Jalankan SETELAH 0005_join_church.sql. Aman dijalankan berulang.

-- Helper: apakah user saat ini memiliki salah satu peran yang diizinkan pada gereja ini?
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

-- 1. Data Jemaat: tulis oleh pengelola konten, hapus oleh admin/owner.
drop policy if exists "members_tenant_access" on public.members;
drop policy if exists "members_select" on public.members;
drop policy if exists "members_insert" on public.members;
drop policy if exists "members_update" on public.members;
drop policy if exists "members_delete" on public.members;

create policy "members_select" on public.members
  for select using (public.is_church_member(church_id));
create policy "members_insert" on public.members
  for insert with check (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat', 'pelayan']::text[]));
create policy "members_update" on public.members
  for update
  using (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat', 'pelayan']::text[]))
  with check (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat', 'pelayan']::text[]));
create policy "members_delete" on public.members
  for delete using (public.has_church_role(church_id, array['owner', 'admin']::text[]));

-- 2. Jadwal & Warta: tulis oleh pengelola konten, hapus oleh admin/owner.
drop policy if exists "schedules_tenant_access" on public.schedules;
drop policy if exists "schedules_select" on public.schedules;
drop policy if exists "schedules_insert" on public.schedules;
drop policy if exists "schedules_update" on public.schedules;
drop policy if exists "schedules_delete" on public.schedules;

create policy "schedules_select" on public.schedules
  for select using (public.is_church_member(church_id));
create policy "schedules_insert" on public.schedules
  for insert with check (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat', 'pelayan']::text[]));
create policy "schedules_update" on public.schedules
  for update
  using (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat', 'pelayan']::text[]))
  with check (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat', 'pelayan']::text[]));
create policy "schedules_delete" on public.schedules
  for delete using (public.has_church_role(church_id, array['owner', 'admin']::text[]));

-- 3. Surat: semua anggota boleh mengajukan; status/nomor hanya sekretariat/admin/owner.
drop policy if exists "letter_requests_tenant_access" on public.letter_requests;
drop policy if exists "letter_requests_select" on public.letter_requests;
drop policy if exists "letter_requests_insert" on public.letter_requests;
drop policy if exists "letter_requests_update" on public.letter_requests;
drop policy if exists "letter_requests_delete" on public.letter_requests;

create policy "letter_requests_select" on public.letter_requests
  for select using (public.is_church_member(church_id));
create policy "letter_requests_insert" on public.letter_requests
  for insert with check (public.is_church_member(church_id));
create policy "letter_requests_update" on public.letter_requests
  for update
  using (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat']::text[]))
  with check (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat']::text[]));
create policy "letter_requests_delete" on public.letter_requests
  for delete using (public.has_church_role(church_id, array['owner', 'admin', 'sekretariat']::text[]));

-- 4. Persembahan: pencatatan & verifikasi hanya bendahara/admin/owner.
drop policy if exists "offerings_tenant_access" on public.offerings;
-- Policy lama dari skema sebelumnya (memakai enum church_role) tidak kompatibel.
drop policy if exists "offerings_finance_staff_all" on public.offerings;
drop policy if exists "offerings_member_insert" on public.offerings;
drop policy if exists "offerings_member_own_select" on public.offerings;
drop policy if exists "offerings_select" on public.offerings;
drop policy if exists "offerings_insert" on public.offerings;
drop policy if exists "offerings_update" on public.offerings;
drop policy if exists "offerings_delete" on public.offerings;

create policy "offerings_select" on public.offerings
  for select using (public.is_church_member(church_id));
create policy "offerings_insert" on public.offerings
  for insert with check (public.has_church_role(church_id, array['owner', 'admin', 'bendahara']::text[]));
create policy "offerings_update" on public.offerings
  for update
  using (public.has_church_role(church_id, array['owner', 'admin', 'bendahara']::text[]))
  with check (public.has_church_role(church_id, array['owner', 'admin', 'bendahara']::text[]));
create policy "offerings_delete" on public.offerings
  for delete using (public.has_church_role(church_id, array['owner', 'admin', 'bendahara']::text[]));

-- Menjaga kolom updated_at tetap akurat saat data jemaat diubah.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_members_updated_at on public.members;
create trigger trg_members_updated_at
  before update on public.members
  for each row execute function public.set_updated_at();
