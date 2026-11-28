-- =====================================================================
-- 0015 — Pembatasan percobaan login tambahan
-- Jalankan SETELAH 0014_platform_roles_and_modules.sql
-- Aman dijalankan berulang.
--
-- Catatan: Supabase Auth sudah memiliki rate limiting sendiri. Migration ini
-- menambah pembatasan per perangkat+email yang bisa ditampilkan ke pengguna.
-- Kunci dibuat di browser agar tidak mengunci akun orang lain secara global.
-- =====================================================================

create table if not exists public.rate_limit_counters (
  key text primary key,
  window_start timestamptz not null default now(),
  attempts integer not null default 0
);

alter table public.rate_limit_counters enable row level security;
revoke all on public.rate_limit_counters from anon, authenticated;

create or replace function public.check_login_rate_limit(
  p_key text,
  p_limit integer default 8,
  p_window_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := left(btrim(coalesce(p_key, '')), 200);
  v_limit integer := greatest(1, least(coalesce(p_limit, 8), 100));
  v_window integer := greatest(10, least(coalesce(p_window_seconds, 300), 86400));
  v_start timestamptz;
  v_attempts integer;
begin
  if v_key = '' then
    return jsonb_build_object('allowed', false, 'remaining', 0, 'retry_seconds', v_window);
  end if;

  select window_start, attempts into v_start, v_attempts
  from public.rate_limit_counters where key = v_key;

  if not found or v_start is null
     or now() - v_start > interval '1 second' * v_window then
    insert into public.rate_limit_counters (key, window_start, attempts)
    values (v_key, now(), 0)
    on conflict (key) do update set window_start = excluded.window_start, attempts = 0;
    return jsonb_build_object('allowed', true, 'remaining', v_limit, 'retry_seconds', 0);
  end if;

  return jsonb_build_object(
    'allowed', v_attempts < v_limit,
    'remaining', greatest(v_limit - v_attempts, 0),
    'retry_seconds', greatest(0, v_window - extract(epoch from now() - v_start)::integer)
  );
end;
$$;

create or replace function public.record_login_failure(
  p_key text,
  p_limit integer default 8,
  p_window_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := left(btrim(coalesce(p_key, '')), 200);
  v_limit integer := greatest(1, least(coalesce(p_limit, 8), 100));
  v_window integer := greatest(10, least(coalesce(p_window_seconds, 300), 86400));
  v_start timestamptz;
  v_attempts integer;
begin
  if v_key = '' then
    return jsonb_build_object('allowed', false, 'remaining', 0, 'retry_seconds', v_window);
  end if;

  insert into public.rate_limit_counters (key, window_start, attempts)
  values (v_key, now(), 1)
  on conflict (key) do update set
    window_start = case
      when now() - public.rate_limit_counters.window_start > interval '1 second' * v_window
      then now() else public.rate_limit_counters.window_start end,
    attempts = case
      when now() - public.rate_limit_counters.window_start > interval '1 second' * v_window
      then 1 else public.rate_limit_counters.attempts + 1 end
  returning window_start, attempts into v_start, v_attempts;

  return jsonb_build_object(
    'allowed', v_attempts < v_limit,
    'remaining', greatest(v_limit - v_attempts, 0),
    'retry_seconds', greatest(0, v_window - extract(epoch from now() - v_start)::integer)
  );
end;
$$;

create or replace function public.reset_login_rate_limit(p_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.rate_limit_counters where key = left(btrim(coalesce(p_key, '')), 200);
end;
$$;

revoke all on function public.check_login_rate_limit(text, integer, integer) from public;
revoke all on function public.record_login_failure(text, integer, integer) from public;
revoke all on function public.reset_login_rate_limit(text) from public;
grant execute on function public.check_login_rate_limit(text, integer, integer) to anon, authenticated;
grant execute on function public.record_login_failure(text, integer, integer) to anon, authenticated;
grant execute on function public.reset_login_rate_limit(text) to anon, authenticated;
