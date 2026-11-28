-- Jejak aktivitas operasional untuk audit produksi.
-- Jalankan SETELAH 0011_atomic_letter_number.sql. Aman dijalankan berulang.

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Kompatibilitas dengan tabel audit_logs yang mungkin sudah dibuat dengan
-- nama kolom lama: entity_name / old_data / new_data.
alter table public.audit_logs
  add column if not exists entity_type text,
  add column if not exists details jsonb not null default '{}'::jsonb,
  add column if not exists entity_name text not null default '';

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'audit_logs'
      and column_name = 'entity_name'
  ) then
    execute $body$
      update public.audit_logs
      set entity_type = coalesce(
        nullif(btrim(coalesce(entity_type, '')), ''),
        nullif(btrim(coalesce(entity_name, '')), ''),
        'lainnya'
      )
      where entity_type is null or btrim(entity_type) = ''
    $body$;
  end if;
end $$;

-- actor_id adalah auth.uid(), jadi FK harus ke auth.users. Tabel lama mungkin
-- mengarah ke user_profiles yang tidak berisi semua akun.
alter table public.audit_logs
  drop constraint if exists audit_logs_actor_id_fkey;
alter table public.audit_logs
  add constraint audit_logs_actor_id_fkey
  foreign key (actor_id) references auth.users(id) on delete set null;

create index if not exists idx_audit_logs_church_created
  on public.audit_logs (church_id, created_at desc);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs_owner_admin_select" on public.audit_logs;
create policy "audit_logs_owner_admin_select" on public.audit_logs
  for select to authenticated
  using (public.has_church_role(church_id, array['owner', 'admin']::text[]));

-- Tulis hanya lewat RPC security definer di bawah.
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;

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
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if btrim(coalesce(p_action, '')) = '' or btrim(coalesce(p_entity_type, '')) = '' then
    raise exception 'Aksi dan jenis data wajib diisi';
  end if;

  if not public.is_church_member(p_church_id) then
    raise exception 'Anda bukan anggota gereja ini';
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

revoke all on function public.log_audit(uuid, text, text, uuid, jsonb) from public;
grant execute on function public.log_audit(uuid, text, text, uuid, jsonb) to authenticated;
