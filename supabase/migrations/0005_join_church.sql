-- Fungsi aman untuk menghubungkan user yang sudah login ke gereja aktif.
-- Role yang diberikan hanya 'member' agar user tidak bisa menaikkan haknya sendiri.
create or replace function public.join_church(target_church_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if not exists (
    select 1 from public.churches
    where id = target_church_id and is_active = true
  ) then
    raise exception 'Gereja tidak ditemukan atau tidak aktif';
  end if;

  insert into public.church_users (church_id, user_id, role)
  values (target_church_id, auth.uid(), 'member')
  on conflict (church_id, user_id) do nothing;
end;
$$;

revoke all on function public.join_church(uuid) from public;
grant execute on function public.join_church(uuid) to authenticated;
