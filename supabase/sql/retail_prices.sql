-- 마트에서 파는 공산품의 평균 가격(한국소비자원). owner_orders.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
-- 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

-- 품목마다 가장 최근에 조사한 가격 한 줄. 공개 자료라 누구의 정보도 아니다
create table public.retail_prices (
  item text primary key,
  names text[] not null,   -- 사장님이 적을 만한 이름들
  day date not null,       -- 조사한 날
  per text not null check (per in ('1kg', '1L', '1개')),
  price integer not null check (price > 0),
  goods text[] not null    -- 평균에 넣은 상품
);
alter table public.retail_prices enable row level security;
revoke all on public.retail_prices from public, anon, authenticated;

-- 서버 함수(retail-prices)가 넣는다. 더 오래된 조사로 덮어쓰지 않는다
create function public.save_retail_prices(p_rows jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.retail_prices as t (item, names, day, per, price, goods)
  select r.item, r.names, r.day, r.per, r.price, r.goods
    from jsonb_to_recordset(p_rows) r (item text, names text[], day date, per text, price integer, goods text[])
  on conflict (item) do update set names = excluded.names, day = excluded.day, per = excluded.per, price = excluded.price, goods = excluded.goods
    where t.day <= excluded.day;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 로그인한 사람이 읽는다. 조사가 두 달 넘게 없으면 지난 가격이라 보여 주지 않는다
create function public.recent_retail_prices()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.item), '[]') from public.retail_prices r
   where r.day > (now() at time zone 'Asia/Seoul')::date - 60;
$$;

revoke all on function public.save_retail_prices(jsonb), public.recent_retail_prices() from public, anon, authenticated;
grant execute on function public.recent_retail_prices() to authenticated;
grant select, insert, update on public.retail_prices to service_role;
grant execute on function public.save_retail_prices(jsonb) to service_role;

commit;

-- 가격 받기 예약. retail-prices 함수를 배포한 다음에 실행한다 (매주 월요일과 금요일 아침 6시 50분, 한국 시간)
-- 조사는 두 주에 한 번쯤이고 결과는 며칠 뒤에 올라온다
-- select cron.schedule('retail-prices', '50 21 * * 0,4', $$
--   select net.http_post(
--     url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/retail-prices',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 120000
--   );
-- $$);

-- 되돌리기:
--   select cron.unschedule('retail-prices');
--   drop function public.save_retail_prices(jsonb), public.recent_retail_prices();
--   drop table public.retail_prices;
