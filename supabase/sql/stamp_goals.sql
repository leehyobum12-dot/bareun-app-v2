-- 밥도장 등급과 이번 달 목표. member_stamps.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
--
-- 등급과 목표는 저장하지 않고 화면에서 센다 (src/domains/stamps/lib/stamps.js). 그때 필요한 '처음 다녀온 날'(first)만 더한다.
-- 다른 값은 그대로라서 예전 앱도 문제없이 읽는다.
create or replace function public.my_stamps()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select public.get_jwt_uid() as id),
  names as (
    select r.id, jsonb_build_object('id', r.id, 'store_name', r.store_name, 'main_menu', r.main_menu, 'biz_type', r.biz_type,
             'si', r.si, 'region', r.region, 'road_name', r.road_name, 'lot_num', r.lot_num, 'emd', r.emd,
             'shown', coalesce(r.is_verified, false) and not coalesce(r.is_closed, false)) as store
      from public.restaurants r
     where r.id in (select restaurant_id from public.saved_stores where user_id = (select id from me)
                    union select restaurant_id from public.store_visits where user_id = (select id from me))
  )
  select jsonb_build_object(
    'saved', (select coalesce(jsonb_agg(n.store order by s.saved_at desc), '[]')
                from public.saved_stores s join names n on n.id = s.restaurant_id where s.user_id = (select id from me)),
    'places', (select coalesce(jsonb_agg(n.store || jsonb_build_object('visits', v.visits, 'first', v.first, 'last', v.last) order by v.last desc, n.id), '[]')
                 from (select restaurant_id, count(*) as visits, min(visited_on) as first, max(visited_on) as last
                         from public.store_visits where user_id = (select id from me) group by restaurant_id) v
                 join names n on n.id = v.restaurant_id),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'on', v.visited_on, 'store', n.store) order by v.visited_on desc, v.id desc), '[]')
                 from (select * from public.store_visits where user_id = (select id from me) order by visited_on desc, id desc limit 30) v
                 join names n on n.id = v.restaurant_id),
    'keeper', exists (select 1 from public.info_keepers where user_id = (select id from me)),
    'today', (now() at time zone 'Asia/Seoul')::date);
$$;

-- 되돌리기: member_stamps.sql의 my_stamps를 create or replace로 다시 실행한다.
