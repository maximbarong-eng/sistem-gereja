-- 0020 — Super Admin dengan akses penuh data aplikasi lintas tenant
-- Jalankan SETELAH 0019_fix_chat_message_sender_fk.sql
--
-- Akun yang terdaftar aktif di public.platform_admins kini:
--   - lolos seluruh helper peran gereja (owner/admin/staff/member),
--   - bisa membaca, menambah, mengubah, dan menghapus data tenant mana pun,
--   - bisa mengubah pengaturan platform (app_settings, subscription_plans),
--   - setiap perubahan data penting dicatat ke platform_audit_logs.
--
-- TIDAK mencakup tabel internal auth.*, storage.*, atau rate_limit_counters.
-- Migrasi idempoten dan aman dijalankan ulang.

-- ---------------------------------------------------------------------
-- 1. Helper peran/keanggotaan mengenali super admin
-- ---------------------------------------------------------------------
create or replace function public.has_church_role(target_church_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
      or exists (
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

create or replace function public.is_church_member(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
      or exists (
        select 1
        from public.church_users
        where church_id = target_church_id
          and user_id = auth.uid()
          and is_active = true
      );
$$;

revoke all on function public.is_church_member(uuid) from public;
grant execute on function public.is_church_member(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. RLS: policy penuh untuk super admin pada semua tabel data aplikasi
-- ---------------------------------------------------------------------
do $$
declare
  target_table text;
  tenant_tables text[] := array[
    'announcements',
    'asset_maintenance',
    'asset_maintenance_logs',
    'assets',
    'audit_logs',
    'bulletins',
    'churches',
    'church_events',
    'church_memberships',
    'church_users',
    'chat_messages',
    'chat_participants',
    'chat_threads',
    'congregants',
    'families',
    'letter_requests',
    'letter_sequences',
    'letters',
    'member_history',
    'members',
    'notifications',
    'offerings',
    'pastoral_visits',
    'saved_drafts',
    'schedules',
    'user_profiles',
    'warta',
    'worship_schedules',
    'app_settings',
    'subscription_plans'
  ];
begin
  foreach target_table in array tenant_tables loop
    execute format(
      'drop policy if exists "super_admin_full_access" on public.%I',
      target_table
    );
    execute format($policy$
      create policy "super_admin_full_access" on public.%I
        for all to authenticated
        using (public.is_super_admin())
        with check (public.is_super_admin())
    $policy$, target_table);
  end loop;
end $$;

-- Tabel konfigurasi platform sebelumnya hanya bisa dibaca. Hak tulis tetap
-- dibatasi RLS di atas, sehingga hanya super admin yang benar-benar bisa mengubah.
grant select, insert, update, delete on public.app_settings to authenticated;
grant select, insert, update, delete on public.subscription_plans to authenticated;

-- Audit platform boleh dibaca super admin, tetapi tetap hanya bisa ditulis
-- lewat RPC security definer log_platform_audit.
grant select on public.platform_audit_logs to authenticated;
drop policy if exists "super_admin_audit_select" on public.platform_audit_logs;
create policy "super_admin_audit_select" on public.platform_audit_logs
  for select to authenticated
  using (public.is_super_admin());

-- ---------------------------------------------------------------------
-- 3. Jejak audit untuk perubahan data yang dilakukan super admin
--    Tabel bernyawa tinggi (chat, draft, notifikasi) sengaja tidak diikutsertakan
--    agar log tidak membengkak.
-- ---------------------------------------------------------------------
create or replace function public.log_super_admin_data_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  row_data jsonb;
  record_id text;
begin
  if auth.uid() is null or not public.is_super_admin() then
    return null;
  end if;

  row_data := case
    when TG_OP = 'DELETE' then to_jsonb(OLD)
    else to_jsonb(NEW)
  end;
  record_id := coalesce(row_data ->> 'id', row_data ->> 'church_id', '-');

  perform public.log_platform_audit(
    'platform.super_admin.data.' || lower(TG_OP),
    jsonb_build_object(
      'table', TG_TABLE_NAME,
      'record_id', record_id,
      'church_id', row_data ->> 'church_id'
    )
  );

  return null;
end;
$$;

revoke all on function public.log_super_admin_data_change() from public;
grant execute on function public.log_super_admin_data_change() to authenticated;

do $$
declare
  target_table text;
  audited_tables text[] := array[
    'announcements',
    'asset_maintenance',
    'asset_maintenance_logs',
    'assets',
    'bulletins',
    'churches',
    'church_events',
    'church_memberships',
    'church_users',
    'congregants',
    'families',
    'letter_requests',
    'letters',
    'member_history',
    'members',
    'offerings',
    'pastoral_visits',
    'schedules',
    'warta',
    'worship_schedules',
    'app_settings',
    'subscription_plans'
  ];
begin
  foreach target_table in array audited_tables loop
    execute format(
      'drop trigger if exists trg_super_admin_audit on public.%I',
      target_table
    );
    execute format($trigger$
      create trigger trg_super_admin_audit
        after insert or update or delete on public.%I
        for each row execute function public.log_super_admin_data_change()
    $trigger$, target_table);
  end loop;
end $$;
