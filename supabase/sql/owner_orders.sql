-- 사장님 발주 기록과 공공 도매 시세. admin_tools.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
-- 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

-- 1. 발주 한 번이 한 줄. 품목은 늘 통째로 읽고 쓰므로 나누지 않고 함께 둔다
--    items: [{"name": "양파", "unit": "15kg 망", "qty": 3, "price": 19500}]  price는 한 단위 가격(원), 모르면 null
create table public.supply_orders (
  id uuid primary key,        -- 앱이 정한다. 저장이 끊겨 다시 눌러도 두 번 쌓이지 않는다
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,  -- 탈퇴하면 함께 지운다
  ordered_on date not null,
  items jsonb not null,
  updated_at timestamptz not null default now()
);
create index supply_orders_store_idx on public.supply_orders (restaurant_id, owner_id, ordered_on desc);
create index supply_orders_owner_idx on public.supply_orders (owner_id);

-- 2. 전국 도매시장의 하루 평균 가격(1kg에 몇 원). 공개 자료라 누구의 정보도 아니다
create table public.market_prices (
  item text not null,
  variety text not null,
  day date not null,
  price integer not null check (price > 0),
  primary key (item, variety, day)
);

alter table public.supply_orders enable row level security;
alter table public.market_prices enable row level security;
revoke all on public.supply_orders, public.market_prices from public, anon, authenticated;

-- 3. 가게 연결이 끊기면 그 사장님의 기록을 지운다. 다음 사장님에게 넘어가지 않게 한다
create function public.clear_supply_orders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.supply_orders where restaurant_id = old.id and owner_id = old.owner_id;
  return null;
end;
$$;
create trigger tr_clear_supply_orders after update of owner_id on public.restaurants
  for each row when (old.owner_id is not null and old.owner_id is distinct from new.owner_id)
  execute function public.clear_supply_orders();

-- 4. 내 가게의 최근 발주. 평소 수량과 주기는 앱에서 셈한다
create function public.my_supply_orders(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'day', o.ordered_on, 'items', o.items) order by o.ordered_on desc, o.updated_at desc), '[]')
    from (select * from public.supply_orders
           where restaurant_id = p_store and owner_id = public.get_jwt_uid()
           order by ordered_on desc, updated_at desc limit 120) o;
$$;

-- 5. 새로 적기와 고치기. 승인된 사장님만 쓴다
create function public.save_supply_order(p_id uuid, p_store bigint, p_day date, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_items jsonb;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (
    select 1 from public.restaurants r
      join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id and v.status = 'approved'
     where r.id = p_store and r.owner_id = v_uid and not r.is_closed
  ) then
    raise exception '승인된 가게에서만 기록할 수 있습니다.';
  end if;
  if p_id is null or p_day is null or p_day > v_today or p_day < v_today - 730 then
    raise exception '발주한 날짜를 확인해 주세요.';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 60 then
    raise exception '품목을 1개에서 60개까지 적어 주세요.';
  end if;
  -- 숫자로 바꾸기 전에 모양부터 본다. 정해 둔 네 칸만 저장한다
  if exists (
    select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) <> 'object'
        or jsonb_typeof(i -> 'name') is distinct from 'string' or length(btrim(i ->> 'name')) not between 1 and 30
        or jsonb_typeof(i -> 'unit') is distinct from 'string' or length(btrim(i ->> 'unit')) not between 1 and 20
        or coalesce(i ->> 'qty', '') !~ '^\d{1,4}(\.\d)?$' or coalesce(i ->> 'qty', '') ~ '^0+(\.0)?$'
        or coalesce(i ->> 'price', '0') !~ '^\d{1,8}$'
  ) then
    raise exception '품목 이름, 단위, 수량, 가격을 확인해 주세요.';
  end if;
  select jsonb_agg(jsonb_build_object('name', btrim(i ->> 'name'), 'unit', btrim(i ->> 'unit'),
           'qty', (i ->> 'qty')::numeric, 'price', nullif((i ->> 'price')::integer, 0)) order by n)
    into v_items from jsonb_array_elements(p_items) with ordinality t (i, n);

  if (select count(*) from public.supply_orders where restaurant_id = p_store and owner_id = v_uid and ordered_on = p_day and id <> p_id) >= 20 then
    raise exception '하루에 20번까지 기록할 수 있습니다.';
  end if;
  insert into public.supply_orders as o (id, restaurant_id, owner_id, ordered_on, items)
  values (p_id, p_store, v_uid, p_day, v_items)
  on conflict (id) do update set ordered_on = excluded.ordered_on, items = excluded.items, updated_at = now()
    where o.owner_id = v_uid and o.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$$;

create function public.delete_supply_order(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.supply_orders where id = p_id and owner_id = public.get_jwt_uid();
$$;

-- 6. 시세. 서버 함수(market-prices)가 넣고, 로그인한 사람이 읽는다. 지난주와 견줄 만큼만 보관한다
create function public.save_market_prices(p_rows jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.market_prices (item, variety, day, price)
  select r.item, r.variety, r.day, r.price from jsonb_to_recordset(p_rows) r (item text, variety text, day date, price integer)
  on conflict (item, variety, day) do update set price = excluded.price;
  get diagnostics v_count = row_count;
  delete from public.market_prices where day < (now() at time zone 'Asia/Seoul')::date - 60;
  return v_count;
end;
$$;

-- 품목마다 가장 최근 가격과, 그보다 6~10일 전의 가격. 2주 넘게 새 가격이 없으면 보여 주지 않는다
create function public.recent_market_prices()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('item', l.item, 'variety', l.variety, 'day', l.day, 'price', l.price, 'before', b.price)), '[]')
    from (select distinct on (item, variety) * from public.market_prices
           where day > (now() at time zone 'Asia/Seoul')::date - 14 order by item, variety, day desc) l
    left join lateral (
      select m.price from public.market_prices m
       where m.item = l.item and m.variety = l.variety and m.day between l.day - 10 and l.day - 6
       order by m.day desc limit 1) b on true;
$$;

revoke all on function public.clear_supply_orders(), public.my_supply_orders(bigint), public.save_supply_order(uuid, bigint, date, jsonb),
  public.delete_supply_order(uuid), public.save_market_prices(jsonb), public.recent_market_prices() from public, anon, authenticated;
grant execute on function public.my_supply_orders(bigint), public.save_supply_order(uuid, bigint, date, jsonb),
  public.delete_supply_order(uuid), public.recent_market_prices() to authenticated;
grant select, insert, update, delete on public.market_prices to service_role;
grant execute on function public.save_market_prices(jsonb) to service_role;

commit;

-- 7. 시세 받기 예약. market-prices 함수를 배포하고 DATA_GO_KR_KEY를 넣은 다음에 실행한다 (매일 아침 6시 30분, 한국 시간. 전날 정산까지 받는다)
-- select cron.schedule('market-prices', '30 21 * * *', $$
--   select net.http_post(
--     url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/market-prices',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 60000
--   );
-- $$);

-- 되돌리기:
--   select cron.unschedule('market-prices');
--   drop trigger tr_clear_supply_orders on public.restaurants;
--   drop function public.clear_supply_orders(), public.my_supply_orders(bigint), public.save_supply_order(uuid, bigint, date, jsonb),
--     public.delete_supply_order(uuid), public.save_market_prices(jsonb), public.recent_market_prices();
--   drop table public.supply_orders, public.market_prices;
