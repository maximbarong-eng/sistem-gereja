-- 0021 — Nonaktifkan Super Admin tambahan
-- Jalankan SETELAH 0020_superadmin_full_data_access.sql
--
-- Sesuai keputusan operator, hanya kojohendra@gmail.com yang boleh tetap
-- aktif sebagai Super Admin. Akun maximbarong@gmail.com dinonaktifkan lewat
-- RPC resmi agar jejak audit platform tetap tercatat. Migrasi idempoten:
-- bila akun sudah nonaktif/tidak ada, tidak ada perubahan atau audit baru.

begin;
set local role authenticated;
set local request.jwt.claim.sub = 'eb977d18-0ecf-434a-a9d2-9c737b2032d2';
set local request.jwt.claim.role = 'authenticated';

do $$
begin
  if exists (
    select 1
    from public.list_platform_admins()
    where lower(email) = lower('maximbarong@gmail.com')
      and is_active = true
  ) then
    perform public.set_platform_admin('maximbarong@gmail.com', false);
  end if;
end $$;

commit;
