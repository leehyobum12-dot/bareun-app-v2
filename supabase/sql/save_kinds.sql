-- 저장을 단골, 관심, 같이 고르기로 나눈다. stamp_goals.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
--
-- 단골과 관심은 하나만 고르고(kind), 친구와 같이 고르기(together)는 따로 켠다. 전에 저장한 식당은 모두 관심이 된다.
-- 예전 앱은 my_stamps의 saved와 save_store만 쓰므로, 갱신하기 전까지 관심 저장으로 그대로 움직인다.
begin;

-- 1. 저장 종류. 기본값은 이미 있는 줄을 관심으로 채우는 데만 쓰고 바로 없앤다
alter table public.saved_stores
  add column kind text default 'wish' constraint saved_stores_kind_ok check (kind in ('regular', 'wish')),
  add column together boolean not null default false,
  add constraint saved_stores_some_kind check (kind is not null or together);
alter table public.saved_stores alter column kind drop default;

-- 2. 한 종류를 켜거나 끈다. 켜면 단골과 관심은 서로 바뀌고, 남은 종류가 없으면 줄을 지운다
create function public.keep_store(p_store bigint, p_kind text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_face jsonb;
  v_together boolean := p_kind = 'together';
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if p_kind is null or p_kind not in ('regular', 'wish', 'together') then raise exception '저장 종류가 올바르지 않습니다.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('save:' || v_uid::text, 0));

  if not coalesce(p_on, false) then
    -- 남는 종류가 없는 줄은 지우고, 있으면 그 종류만 끈다
    delete from public.saved_stores s
     where s.user_id = v_uid and s.restaurant_id = p_store
       and case when v_together then s.kind is null else s.kind = p_kind and not s.together end;
    update public.saved_stores s
       set kind = case when s.kind = p_kind then null else s.kind end, together = s.together and not v_together
     where s.user_id = v_uid and s.restaurant_id = p_store and (v_together or s.kind = p_kind);
    return;
  end if;

  select public.store_face(r) into v_face from public.restaurants r where r.id = p_store and r.is_verified and not r.is_closed;
  if v_face is null then raise exception '식당을 찾을 수 없습니다.'; end if;
  if v_together and (select count(*) from public.saved_stores where user_id = v_uid and together and restaurant_id <> p_store) >= 20 then
    raise exception '같이 고르기에는 20곳까지 담을 수 있어요. 안 고를 곳을 빼고 다시 담아 주세요.';
  end if;
  if not v_together and (select count(*) from public.saved_stores where user_id = v_uid and kind is not null and restaurant_id <> p_store) >= 300 then
    raise exception '식당은 300곳까지 저장할 수 있어요. 안 가는 곳을 지우고 다시 저장해 주세요.';
  end if;
  insert into public.saved_stores as s (user_id, restaurant_id, seen, kind, together)
  values (v_uid, p_store, v_face, case when not v_together then p_kind end, v_together)
  on conflict (user_id, restaurant_id) do update
    -- 같이 고르기에만 담겨 알림을 받지 않던 식당은 지금 모습부터 견준다
    set seen = case when s.kind is null then excluded.seen else s.seen end,
        kind = coalesce(excluded.kind, s.kind), together = s.together or excluded.together;
end;
$$;

-- 3. 예전 앱의 저장 단추. 이미 단골이면 그대로 두고, 풀면 단골과 관심만 푼다
create or replace function public.save_store(p_store bigint, p_saved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := (select kind from public.saved_stores where user_id = public.get_jwt_uid() and restaurant_id = p_store);
begin
  perform public.keep_store(p_store, coalesce(v_kind, 'wish'), p_saved);
end;
$$;

-- 4. 저장에 종류를 붙이고, 같이 고르기는 따로 준다. 나머지는 stamp_goals.sql과 같다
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
    'saved', (select coalesce(jsonb_agg(n.store || jsonb_build_object('kind', s.kind) order by s.saved_at desc, n.id), '[]')
                from public.saved_stores s join names n on n.id = s.restaurant_id where s.user_id = (select id from me) and s.kind is not null),
    'together', (select coalesce(jsonb_agg(n.store order by s.saved_at desc, n.id), '[]')
                   from public.saved_stores s join names n on n.id = s.restaurant_id where s.user_id = (select id from me) and s.together),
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

-- 5. 같이 고르기에만 담은 식당은 알리지 않는다. 볼 수 없게 된 식당은 저장 목록으로 보낸다. 나머지는 member_stamps.sql과 같다
create or replace function public.notify_saved_changes()
returns void
language sql
security definer
set search_path = ''
as $$
  with changed as (
    select s.user_id, s.restaurant_id, s.seen, f.face, r.store_name
      from public.saved_stores s join public.restaurants r on r.id = s.restaurant_id
     cross join lateral (select public.store_face(r) as face) f
     where s.kind is not null and s.seen is distinct from f.face
  ), marked as (
    update public.saved_stores s set seen = c.face from changed c
     where s.user_id = c.user_id and s.restaurant_id = c.restaurant_id
  )
  insert into public.notifications (user_id, title, body, deeplink)
  select user_id,
    case when not (face ->> 'shown')::boolean then '저장한 식당을 지금은 볼 수 없어요'
         when not (seen ->> 'shown')::boolean then '저장한 식당을 다시 볼 수 있어요'
         when seen -> 'certs' <> face -> 'certs' then '저장한 식당의 인증이 바뀌었어요'
         else '저장한 식당의 영업시간이 바뀌었어요' end,
    store_name || case when not (face ->> 'shown')::boolean then ': 문을 닫았거나 인증이 끝났을 수 있어요. 가기 전에 가게에 확인해 주세요.'
         when not (seen ->> 'shown')::boolean then ': 눌러서 지금 정보를 확인해 보세요.'
         when seen -> 'certs' <> face -> 'certs' then ': 눌러서 지금 받은 인증을 확인해 보세요.'
         else ': 눌러서 영업시간과 휴무일을 확인해 보세요.' end,
    case when (face ->> 'shown')::boolean then '/r/' || restaurant_id else '/saved' end
    from changed
   where (seen ->> 'shown')::boolean or (face ->> 'shown')::boolean;
$$;

-- 6. 권한
revoke all on function public.keep_store(bigint, text, boolean) from public, anon, authenticated;
grant execute on function public.keep_store(bigint, text, boolean) to authenticated;

commit;

-- 되돌리기: 앱을 먼저 되돌린 뒤
--   delete from public.saved_stores where kind is null;
--   drop function public.keep_store(bigint, text, boolean);
--   member_stamps.sql의 save_store와 notify_saved_changes, stamp_goals.sql의 my_stamps를 create or replace로 다시 실행하고
--   alter table public.saved_stores drop column kind, drop column together;
