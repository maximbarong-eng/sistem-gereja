-- Hak akses dasar untuk browser client.
-- RLS tetap aktif: anon/authenticated hanya melihat baris yang diizinkan policy.
grant select on public.churches to anon, authenticated;

grant select on public.members, public.schedules, public.letter_requests, public.offerings to anon;
grant select, insert, update, delete on public.members, public.schedules, public.letter_requests, public.offerings to authenticated;
grant select, insert on public.church_users to authenticated;
