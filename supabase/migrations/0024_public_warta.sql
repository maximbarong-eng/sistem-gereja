-- 0024 — Tampilkan warta yang diterbitkan di halaman publik gereja
-- Jalankan SETELAH 0023_cleanup_test_warta.sql. Aman dijalankan berulang.
--
-- RPC get_public_church_page diperbarui dengan field `wartas` yang hanya berisi
-- warta berstatus published, belum dihapus, dan milik gereja yang bersangkutan.
-- Draft serta metadata internal (pembuat/pengubah) tidak pernah dikirim ke anon.

create or replace function public.get_public_church_page(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_church public.churches%rowtype;
  v_schedules jsonb;
  v_wartas jsonb;
begin
  select * into v_church
  from public.churches
  where lower(btrim(slug)) = lower(btrim(coalesce(p_slug, '')))
    and is_active = true;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'title', s.title,
        'category', s.category,
        'event_date', s.event_date,
        'start_time', s.start_time,
        'end_time', s.end_time,
        'location', s.location,
        'speaker_or_leader', s.speaker_or_leader
      )
      order by s.event_date, s.start_time nulls last
    ),
    '[]'::jsonb
  )
  into v_schedules
  from (
    select *
    from public.schedules
    where church_id = v_church.id
      and is_published = true
      and event_date >= current_date
    order by event_date, start_time nulls last
    limit 10
  ) s;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'title', w.title,
        'issue_date', w.issue_date,
        'service_info', w.service_info,
        'offering_info', w.offering_info,
        'schedule_info', w.schedule_info,
        'activities', w.activities,
        'prayer_points', w.prayer_points,
        'announcements', w.announcements,
        'photo_url', w.photo_url,
        'published_at', w.published_at
      )
      order by w.issue_date desc, w.published_at desc nulls last
    ),
    '[]'::jsonb
  )
  into v_wartas
  from (
    select *
    from public.warta
    where church_id = v_church.id
      and status = 'published'
      and deleted_at is null
    order by issue_date desc, published_at desc nulls last
    limit 5
  ) w;

  return jsonb_build_object(
    'name', v_church.name,
    'church_code', v_church.church_code,
    'denomination', v_church.denomination,
    'founded_year', v_church.founded_year,
    'pastor_name', v_church.pastor_name,
    'phone', v_church.phone,
    'email', v_church.email,
    'address', v_church.address,
    'city', v_church.city,
    'province', v_church.province,
    'postal_code', v_church.postal_code,
    'vision', v_church.vision,
    'mission', v_church.mission,
    'logo_url', v_church.logo_url,
    'qris_image_url', v_church.qris_image_url,
    'subscription_plan', v_church.subscription_plan,
    'schedules', v_schedules,
    'wartas', v_wartas
  );
end;
$$;

revoke all on function public.get_public_church_page(text) from public;
grant execute on function public.get_public_church_page(text) to anon, authenticated;
