-- Bootstrap aman: jika sebuah gereja belum punya owner/admin, pengguna pertama
-- yang terdaftar di gereja tersebut diangkat menjadi admin. Aman dijalankan berulang
-- dan tidak menimpa admin/owner yang sudah ada.

do $$
declare
  target_church uuid;
  first_user uuid;
begin
  select id into target_church
  from public.churches
  order by created_at asc
  limit 1;

  if target_church is null then
    return;
  end if;

  select cu.user_id into first_user
  from public.church_users cu
  where cu.church_id = target_church
    and cu.is_active = true
  order by cu.created_at asc
  limit 1;

  if first_user is null then
    return;
  end if;

  if not exists (
    select 1
    from public.church_users
    where church_id = target_church
      and role in ('owner', 'admin')
      and is_active = true
  ) then
    update public.church_users
    set role = 'admin'
    where church_id = target_church
      and user_id = first_user;
  end if;
end $$;
