-- 식당 저장, 다녀온 기록, 밥도장. admin_tools.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
--
-- 다녀온 기록은 회원이 직접 누른 것이고 기기 위치와 견주지 않는다. 회원 본인만 본다 (사장님과 관리자 화면에 내보내지 않는다).
begin;

-- 1. 저장한 식당. seen은 회원에게 마지막으로 알려 준 식당 모습이다. 하루 한 번 지금 모습과 견준다
create table public.saved_stores (
  user_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  saved_at timestamptz not null default now(),
  seen jsonb not null,
  primary key (user_id, restaurant_id)
);
create index saved_stores_store_idx on public.saved_stores (restaurant_id);

-- 2. 다녀온 기록. 같은 식당은 하루에 한 번만 센다
create table public.store_visits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  visited_on date not null,
  unique (user_id, restaurant_id, visited_on)
);
create index store_visits_store_idx on public.store_visits (restaurant_id);

-- 3. 정보 지킴이. 다른 도장은 기록에서 바로 세지만, 신고는 처리하고 1년 뒤 지우므로 받은 때를 따로 남긴다
create table public.info_keepers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  earned_at timestamptz not null default now()
);

alter table public.saved_stores enable row level security;
alter table public.store_visits enable row level security;
alter table public.info_keepers enable row level security;
revoke all on public.saved_stores, public.store_visits, public.info_keepers from public, anon, authenticated;

-- 4. 저장한 회원에게 알릴 만한 것만 모은 식당 모습. 인증은 적힌 순서가 달라도 같게 본다
create function public.store_face(r public.restaurants)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'shown', coalesce(r.is_verified, false) and not coalesce(r.is_closed, false),
    'certs', (select coalesce(jsonb_agg(distinct btrim(c)), '[]')
                from regexp_split_to_table(translate(coalesce(r.certs, ''), '{}"', ''), ',') c where btrim(c) <> ''),
    'hours', jsonb_build_array(r.open_time, r.close_time, nullif(btrim(r.closed_days), '')));
$$;

create function public.save_store(p_store bigint, p_saved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not coalesce(p_saved, false) then
    delete from public.saved_stores where user_id = v_uid and restaurant_id = p_store;
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('save:' || v_uid::text, 0));
  if (select count(*) from public.saved_stores where user_id = v_uid) >= 300 then
    raise exception '식당은 300곳까지 저장할 수 있어요. 안 가는 곳을 지우고 다시 저장해 주세요.';
  end if;
  insert into public.saved_stores (user_id, restaurant_id, seen)
  select v_uid, r.id, public.store_face(r) from public.restaurants r
   where r.id = p_store and r.is_verified and not r.is_closed
  on conflict do nothing;
  if not found and not exists (select 1 from public.saved_stores where user_id = v_uid and restaurant_id = p_store) then
    raise exception '식당을 찾을 수 없습니다.';
  end if;
end;
$$;

create function public.add_visit(p_store bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (select 1 from public.restaurants where id = p_store and is_verified and not is_closed) then
    raise exception '식당을 찾을 수 없습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('visit:' || v_uid::text, 0));
  if exists (select 1 from public.store_visits where user_id = v_uid and restaurant_id = p_store and visited_on = v_today) then
    raise exception '오늘은 이미 기록했어요.';
  end if;
  if (select count(*) from public.store_visits where user_id = v_uid and visited_on = v_today) >= 10 then
    raise exception '하루에 10곳까지 기록할 수 있어요.';
  end if;
  insert into public.store_visits (user_id, restaurant_id, visited_on) values (v_uid, p_store, v_today);
end;
$$;

create function public.remove_visit(p_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.store_visits where id = p_id and user_id = public.get_jwt_uid();
$$;

-- 5. 내 저장과 기록 전부. 도장은 화면에서 이 값으로 센다 (src/domains/stamps/lib/stamps.js)
--    문을 닫거나 숨긴 식당도 이름은 보여 준다
create function public.my_stamps()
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
    'places', (select coalesce(jsonb_agg(n.store || jsonb_build_object('visits', v.visits, 'last', v.last) order by v.last desc, n.id), '[]')
                 from (select restaurant_id, count(*) as visits, max(visited_on) as last
                         from public.store_visits where user_id = (select id from me) group by restaurant_id) v
                 join names n on n.id = v.restaurant_id),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'on', v.visited_on, 'store', n.store) order by v.visited_on desc, v.id desc), '[]')
                 from (select * from public.store_visits where user_id = (select id from me) order by visited_on desc, id desc limit 30) v
                 join names n on n.id = v.restaurant_id),
    'keeper', exists (select 1 from public.info_keepers where user_id = (select id from me)),
    'today', (now() at time zone 'Asia/Seoul')::date);
$$;

-- 6. 로그인하고 보낸 식당 정보 신고가 반영되면 정보 지킴이 도장을 주고 알린다
create function public.give_info_keeper()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.info_keepers (user_id) values (new.user_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, title, body, deeplink)
    values (new.user_id, '정보 지킴이 도장을 받았어요', '알려 주신 식당 정보를 확인해서 반영했어요. 고맙습니다.', '/stamps');
  end if;
  return null;
end;
$$;
create trigger tr_give_info_keeper after update of status on public.feedback
  for each row when (old.status = 'open' and new.status = 'done' and new.kind = 'report' and new.user_id is not null)
  execute function public.give_info_keeper();

-- 7. 저장한 식당이 바뀌었으면 하루 한 번 알린다. 그날 고쳤다가 되돌린 것은 알리지 않는다
create function public.notify_saved_changes()
returns void
language sql
security definer
set search_path = ''
as $$
  with changed as (
    select s.user_id, s.restaurant_id, s.seen, f.face, r.store_name
      from public.saved_stores s join public.restaurants r on r.id = s.restaurant_id
     cross join lateral (select public.store_face(r) as face) f
     where s.seen is distinct from f.face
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
    case when (face ->> 'shown')::boolean then '/r/' || restaurant_id else '/stamps' end
    from changed
   where (seen ->> 'shown')::boolean or (face ->> 'shown')::boolean;
$$;

-- 8. 권한
revoke all on function public.store_face(public.restaurants), public.save_store(bigint, boolean), public.add_visit(bigint),
  public.remove_visit(bigint), public.my_stamps(), public.give_info_keeper(), public.notify_saved_changes()
  from public, anon, authenticated;
grant execute on function public.save_store(bigint, boolean), public.add_visit(bigint), public.remove_visit(bigint), public.my_stamps()
  to authenticated;

-- 매일 오전 9시(한국 시간)
select cron.schedule('saved-store-changes', '0 0 * * *', 'select public.notify_saved_changes()');

commit;

-- 되돌리기:
--   select cron.unschedule('saved-store-changes');
--   drop trigger tr_give_info_keeper on public.feedback;
--   그다음 8번에 적힌 함수와 saved_stores, store_visits, info_keepers 표를 지운다.
