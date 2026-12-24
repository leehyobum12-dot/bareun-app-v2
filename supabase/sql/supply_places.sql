-- 발주 품목에 '산 곳'을 함께 저장한다. owner_orders.sql과 concurrent_actions.sql 다음에 한 번 실행한다.
-- 함수 하나만 바뀐다. place를 보내지 않는 예전 앱도 그대로 저장된다
begin;

create or replace function public.save_supply_order(p_id uuid, p_store bigint, p_day date, p_items jsonb)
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
  -- 숫자로 바꾸기 전에 모양부터 본다. 정해 둔 칸만 저장한다
  if exists (
    select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) <> 'object'
        or jsonb_typeof(i -> 'name') is distinct from 'string' or length(btrim(i ->> 'name')) not between 1 and 30
        or jsonb_typeof(i -> 'unit') is distinct from 'string' or length(btrim(i ->> 'unit')) not between 1 and 20
        or coalesce(i ->> 'qty', '') !~ '^\d{1,4}(\.\d)?$' or coalesce(i ->> 'qty', '') ~ '^0+(\.0)?$'
        or coalesce(i ->> 'price', '0') !~ '^\d{1,8}$'
        or coalesce(jsonb_typeof(i -> 'place'), 'null') not in ('string', 'null') or length(btrim(i ->> 'place')) > 20
  ) then
    raise exception '품목 이름, 단위, 수량, 가격, 산 곳을 확인해 주세요.';
  end if;
  select jsonb_agg(jsonb_build_object('name', btrim(i ->> 'name'), 'unit', btrim(i ->> 'unit'),
           'qty', (i ->> 'qty')::numeric, 'price', nullif((i ->> 'price')::integer, 0),
           'place', nullif(btrim(i ->> 'place'), '')) order by n)
    into v_items from jsonb_array_elements(p_items) with ordinality t (i, n);

  perform pg_advisory_xact_lock(hashtextextended('desk:' || v_uid::text, 0)); -- 동시에 눌러도 하루 20건까지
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

commit;

-- 되돌리기: concurrent_actions.sql의 save_supply_order를 다시 실행한다. 이미 적은 산 곳은 남지만 화면에 쓰이지 않는다.
