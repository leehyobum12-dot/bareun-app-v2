-- 가게 행사: 사장님이 정해진 칸(메뉴, 값, 때, 끝나는 날, 조건)으로 알리고, 손님은 가게 상세와 저장한 식당에서 본다.
-- owner_desk.sql, member_control.sql 다음에, 앱을 배포하기 전에 한 번 실행한다. 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
-- 쿠폰을 만들거나 나눠 주지 않는다. 누가 보았는지, 누가 썼는지도 남기지 않는다.
begin;

create table public.store_events (
  id uuid primary key,        -- 앱이 정한다. 저장이 끊겨 다시 눌러도 두 번 올라가지 않는다
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('price', 'extra', 'new')),
  menu text not null,
  regular_price integer check (regular_price between 100 and 1000000),
  event_price integer check (event_price between 100 and 1000000),
  extra text,                 -- 'extra'일 때 더 드리는 것
  days text not null check (days in ('all', 'weekday', 'weekend')),
  from_time time,
  to_time time,
  to_day date not null,       -- 끝나는 날. 지나면 손님에게도 사장님에게도 보이지 않는다
  note text,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind <> 'price' or (regular_price is not null and event_price is not null and event_price < regular_price)),
  check (kind <> 'extra' or extra is not null),
  check ((from_time is null) = (to_time is null) and (from_time is null or from_time < to_time))
);
create index store_events_store_idx on public.store_events (restaurant_id, to_day);
create index store_events_owner_idx on public.store_events (owner_id);
alter table public.store_events enable row level security;
revoke all on public.store_events from public, anon, authenticated;

create trigger tr_stop_blocked before insert or update on public.store_events
  for each row execute function public.stop_blocked();

-- 가게 연결이 끊기면 그 사장님의 행사를 지운다
create function public.clear_store_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.store_events where restaurant_id = old.id and owner_id = old.owner_id;
  return null;
end;
$$;
create trigger tr_clear_store_events after update of owner_id on public.restaurants
  for each row when (old.owner_id is not null and old.owner_id is distinct from new.owner_id)
  execute function public.clear_store_events();

create function public.event_json(e public.store_events)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('id', e.id, 'kind', e.kind, 'menu', e.menu, 'regular', e.regular_price, 'price', e.event_price,
    'extra', e.extra, 'days', e.days, 'from', to_char(e.from_time, 'HH24:MI'), 'to', to_char(e.to_time, 'HH24:MI'), 'until', e.to_day, 'note', e.note);
$$;

-- 손님에게 보이는 행사: 숨기지 않았고, 끝나지 않았고, 지금도 그 사장님의 영업 중인 가게의 것
create function public.live_store_events()
returns setof public.store_events
language sql
stable
set search_path = ''
as $$
  select e.* from public.store_events e
    join public.restaurants r on r.id = e.restaurant_id and r.owner_id = e.owner_id and r.is_verified and not r.is_closed
   where not e.hidden and e.to_day >= (now() at time zone 'Asia/Seoul')::date;
$$;

create function public.store_events_now(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.event_json(e) order by e.created_at desc), '[]')
    from public.live_store_events() e where e.restaurant_id = p_store;
$$;

-- 저장한 식당 목록에 붙일 한 줄. 어느 가게를 저장했는지 서버가 모르게 전부를 한 번에 준다 (가게마다 가장 새 것 하나)
create function public.stores_with_events()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(x.restaurant_id, x.event), '{}')
    from (select distinct on (e.restaurant_id) e.restaurant_id, public.event_json(e) as event
            from public.live_store_events() e order by e.restaurant_id, e.created_at desc) x;
$$;

create function public.my_store_events(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.event_json(e) || jsonb_build_object('hidden', e.hidden) order by e.created_at desc), '[]')
    from public.store_events e
   where e.restaurant_id = p_store and e.owner_id = public.get_jwt_uid() and e.to_day >= (now() at time zone 'Asia/Seoul')::date;
$$;

create function public.add_store_event(p_id uuid, p_store bigint, p_event jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_kind text := p_event ->> 'kind';
  v_menu text := btrim(coalesce(p_event ->> 'menu', ''));
  v_extra text := nullif(btrim(coalesce(p_event ->> 'extra', '')), '');
  v_note text := nullif(btrim(coalesce(p_event ->> 'note', '')), '');
  v_regular integer := (p_event ->> 'regular')::integer;
  v_price integer := (p_event ->> 'price')::integer;
  v_days text := coalesce(p_event ->> 'days', 'all');
  v_from time := (p_event ->> 'from')::time;
  v_to time := (p_event ->> 'to')::time;
  v_until date := (p_event ->> 'until')::date;
begin
  if p_id is null or exists (select 1 from public.store_events where id = p_id and owner_id = v_uid) then
    if p_id is null then raise exception '다시 눌러 주세요.'; end if;
    return;
  end if;
  if v_kind is null or v_kind not in ('price', 'extra', 'new') or v_days not in ('all', 'weekday', 'weekend') then raise exception '행사 종류를 골라 주세요.'; end if;
  if length(v_menu) not between 1 and 30 then raise exception '메뉴 이름을 30자까지 적어 주세요.'; end if;
  if v_kind = 'price' and (v_regular is null or v_price is null or v_price >= v_regular) then raise exception '행사 값은 평소 값보다 낮게 적어 주세요.'; end if;
  if v_kind = 'extra' and (v_extra is null or length(v_extra) > 30) then raise exception '더 드리는 것을 30자까지 적어 주세요.'; end if;
  if (v_regular is not null and v_regular not between 100 and 1000000) or (v_price is not null and v_price not between 100 and 1000000) then
    raise exception '값은 100원에서 100만원까지 적어 주세요.';
  end if;
  if (v_from is null) <> (v_to is null) or v_from >= v_to then raise exception '시간을 확인해 주세요.'; end if;
  if v_until is null or v_until not between v_today and v_today + 60 then raise exception '끝나는 날은 오늘부터 60일 안에서 골라 주세요.'; end if;
  if length(v_note) > 60 then raise exception '조건은 60자까지 적어 주세요.'; end if;
  perform public.assert_plain_words(concat_ws(' ', v_menu, v_extra, v_note));
  if (select count(*) from public.store_events where restaurant_id = p_store and owner_id = v_uid and to_day >= v_today) >= 3 then
    raise exception '행사는 한 번에 3개까지 올릴 수 있어요. 지난 것을 지우고 올려 주세요.';
  end if;
  if (select count(*) from public.store_events where restaurant_id = p_store and owner_id = v_uid and created_at > now() - interval '1 day') >= 10 then
    raise exception '오늘은 더 올릴 수 없어요.';
  end if;
  insert into public.store_events (id, restaurant_id, owner_id, kind, menu, regular_price, event_price, extra, days, from_time, to_time, to_day, note)
  values (p_id, p_store, v_uid, v_kind, v_menu,
          case when v_kind = 'price' then v_regular end, case when v_kind <> 'extra' then v_price end,
          case when v_kind = 'extra' then v_extra end, v_days, v_from, v_to, v_until, v_note);
end;
$$;

create function public.delete_store_event(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.store_events where id = p_id and owner_id = public.get_jwt_uid();
$$;

create function public.admin_store_events(p_store bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (select coalesce(jsonb_agg(public.event_json(e::public.store_events) || jsonb_build_object('hidden', e.hidden, 'at', e.created_at) order by e.created_at desc), '[]')
            from (select * from public.store_events where restaurant_id = p_store order by created_at desc limit 20) e);
end;
$$;

create function public.admin_hide_event(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store bigint;
  v_menu text;
begin
  perform public.assert_admin();
  -- 사장님이 이용 제한 중이어도 관리자는 숨길 수 있어야 한다. stop_blocked는 부른 사람(관리자)을 본다
  update public.store_events set hidden = p_hidden where id = p_id and hidden <> p_hidden returning restaurant_id, menu into v_store, v_menu;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_hidden then 'event_hide' else 'event_show' end, v_store,
    (select coalesce(store_name, '식당') from public.restaurants where id = v_store), null, null, v_menu);
end;
$$;

revoke all on function public.clear_store_events(), public.event_json(public.store_events), public.live_store_events(), public.store_events_now(bigint), public.stores_with_events(),
  public.my_store_events(bigint), public.add_store_event(uuid, bigint, jsonb), public.delete_store_event(uuid),
  public.admin_store_events(bigint), public.admin_hide_event(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.store_events_now(bigint), public.stores_with_events() to anon, authenticated;
grant execute on function public.my_store_events(bigint), public.add_store_event(uuid, bigint, jsonb), public.delete_store_event(uuid),
  public.admin_store_events(bigint), public.admin_hide_event(uuid, boolean)
  to authenticated;

select public.accept_security();

commit;

-- 되돌리기:
--   drop trigger tr_clear_store_events on public.restaurants;
--   drop function public.clear_store_events(), public.store_events_now(bigint), public.stores_with_events(), public.my_store_events(bigint),
--     public.add_store_event(uuid, bigint, jsonb), public.delete_store_event(uuid), public.admin_store_events(bigint), public.admin_hide_event(uuid, boolean);
--   drop function public.live_store_events();
--   drop function public.event_json(public.store_events);
--   drop table public.store_events;
