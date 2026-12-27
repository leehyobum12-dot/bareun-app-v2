-- 사장님 라운지: 직원(근무 시간, 급여 지급 기록), 재고, 가계부. owner_desk.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
-- 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

-- 1. 직원. 직원에 관한 정보는 꼭 필요한 것만 둔다(주민번호, 계좌, 전화번호, 서류 사진은 받지 않는다)
create table public.owner_staff (
  id uuid primary key,        -- 앱이 정한다. 저장이 끊겨 다시 눌러도 두 번 쌓이지 않는다
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  role text not null default '',
  pay_type text not null check (pay_type in ('hour', 'month')),
  pay integer not null check (pay between 1 and 100000000),
  usual_start time,
  usual_end time,
  usual_break integer not null default 0 check (usual_break between 0 and 600),
  contract boolean not null default false,   -- 근로계약서를 썼는지
  health_due date,                           -- 건강진단(보건증) 다시 받을 날. 결과는 받지 않는다
  left_on date,
  created_at timestamptz not null default now()
);
create index owner_staff_store_idx on public.owner_staff (restaurant_id, owner_id);
create index owner_staff_owner_idx on public.owner_staff (owner_id);

-- 2. 일한 시간. 끝이 시작보다 이르면 다음 날까지 일한 것이다
create table public.owner_shifts (
  id uuid primary key,
  staff_id uuid not null references public.owner_staff (id) on delete cascade,
  worked_on date not null,
  start_at time not null,
  end_at time not null check (end_at <> start_at),
  break_min integer not null default 0 check (break_min between 0 and 600)
);
create index owner_shifts_staff_idx on public.owner_shifts (staff_id, worked_on);

-- 3. 급여를 준 기록. month는 어느 달 몫인지
create table public.owner_pays (
  id uuid primary key,
  staff_id uuid not null references public.owner_staff (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount integer not null check (amount between 1 and 100000000),
  paid_on date not null
);
create index owner_pays_staff_idx on public.owner_pays (staff_id, month);

-- 4. 재고. 품목마다 마지막으로 센 것 한 줄. low개 이하면 얼마 안 남은 것으로 본다
create table public.owner_stock (
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  key text not null,          -- 띄어쓰기를 뺀 '이름|단위'. 앱의 itemKey와 같다
  name text not null,
  unit text not null,
  qty numeric(6,1) not null check (qty >= 0),
  low numeric(6,1) not null default 1 check (low >= 0),
  counted_on date not null,
  primary key (restaurant_id, owner_id, key)
);
create index owner_stock_owner_idx on public.owner_stock (owner_id);

-- 5. 가계부. 하루 매출과 지출. 발주 금액과 급여 지급은 앱이 따로 더하므로 여기에 다시 적지 않는다
create table public.owner_ledger (
  id uuid primary key,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('sales', 'cost')),
  category text not null check (category in ('cash', 'card', 'delivery', 'other_sales', 'food', 'labor', 'rent', 'utility', 'fee', 'ads', 'other')),
  amount integer not null check (amount between 1 and 1000000000),
  memo text not null default '',
  check ((kind = 'sales') = (category in ('cash', 'card', 'delivery', 'other_sales')))
);
create index owner_ledger_store_idx on public.owner_ledger (restaurant_id, owner_id, day desc);
create index owner_ledger_owner_idx on public.owner_ledger (owner_id);

alter table public.owner_staff enable row level security;
alter table public.owner_shifts enable row level security;
alter table public.owner_pays enable row level security;
alter table public.owner_stock enable row level security;
alter table public.owner_ledger enable row level security;
revoke all on public.owner_staff, public.owner_shifts, public.owner_pays, public.owner_stock, public.owner_ledger from public, anon, authenticated;

-- 6. 가게 연결이 끊기면 그 사장님이 적은 것을 모두 지운다 (근무와 급여 기록은 직원과 함께 지워진다)
create function public.clear_owner_team()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.owner_staff where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.owner_stock where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.owner_ledger where restaurant_id = old.id and owner_id = old.owner_id;
  return null;
end;
$$;
create trigger tr_clear_owner_team after update of owner_id on public.restaurants
  for each row when (old.owner_id is not null and old.owner_id is distinct from new.owner_id)
  execute function public.clear_owner_team();

-- 7. 내 직원, 근무와 급여 기록, 재고, 가계부(기록은 최근 400일)
create function public.my_store_team(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select * from public.owner_staff where restaurant_id = p_store and owner_id = public.get_jwt_uid()
  ), since as (select (now() at time zone 'Asia/Seoul')::date - 400 as day)
  select jsonb_build_object(
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'payType', s.pay_type, 'pay', s.pay,
                'start', to_char(s.usual_start, 'HH24:MI'), 'end', to_char(s.usual_end, 'HH24:MI'), 'rest', s.usual_break,
                'contract', s.contract, 'healthDue', s.health_due, 'leftOn', s.left_on) order by s.left_on nulls first, s.created_at), '[]') from mine s),
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'staff', w.staff_id, 'day', w.worked_on,
                'start', to_char(w.start_at, 'HH24:MI'), 'end', to_char(w.end_at, 'HH24:MI'), 'rest', w.break_min) order by w.worked_on desc, w.start_at), '[]')
               from public.owner_shifts w join mine s on s.id = w.staff_id, since where w.worked_on >= since.day),
    'pays', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'staff', p.staff_id, 'month', p.month, 'amount', p.amount, 'paidOn', p.paid_on) order by p.paid_on desc), '[]')
               from public.owner_pays p join mine s on s.id = p.staff_id, since where p.paid_on >= since.day),
    'stock', (select coalesce(jsonb_agg(jsonb_build_object('key', k.key, 'name', k.name, 'unit', k.unit, 'qty', k.qty, 'low', k.low, 'day', k.counted_on) order by k.name, k.unit), '[]')
               from public.owner_stock k where k.restaurant_id = p_store and k.owner_id = public.get_jwt_uid()),
    'ledger', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'day', l.day, 'kind', l.kind, 'category', l.category, 'amount', l.amount, 'memo', l.memo) order by l.day desc, l.kind, l.category), '[]')
               from public.owner_ledger l, since where l.restaurant_id = p_store and l.owner_id = public.get_jwt_uid() and l.day >= since.day));
$$;

-- 8. 직원 적기와 고치기. 이름과 하는 일에 긴 숫자(주민번호, 전화번호, 계좌)는 받지 않는다
create function public.save_owner_staff(p_id uuid, p_store bigint, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_name text := btrim(coalesce(p_data ->> 'name', ''));
  v_role text := btrim(coalesce(p_data ->> 'role', ''));
begin
  if p_id is null or length(v_name) not between 1 and 20 or length(v_role) > 20 then
    raise exception '이름(20자까지)과 하는 일을 확인해 주세요.';
  end if;
  if regexp_replace(v_name || v_role, '[\s.\-]', '', 'g') ~ '\d{6}' then
    raise exception '주민번호, 전화번호, 계좌번호는 적지 말아 주세요.';
  end if;
  if coalesce(p_data ->> 'payType', '') not in ('hour', 'month') or coalesce(p_data ->> 'pay', '') !~ '^[1-9]\d{0,7}$' then
    raise exception '급여를 확인해 주세요.';
  end if;
  if (select count(*) from public.owner_staff where restaurant_id = p_store and owner_id = v_uid and id <> p_id) >= 50 then
    raise exception '직원은 50명까지 적을 수 있습니다.';
  end if;
  insert into public.owner_staff as s (id, restaurant_id, owner_id, name, role, pay_type, pay, usual_start, usual_end, usual_break, contract, health_due, left_on)
  values (p_id, p_store, v_uid, v_name, v_role, p_data ->> 'payType', (p_data ->> 'pay')::integer,
          nullif(p_data ->> 'start', '')::time, nullif(p_data ->> 'end', '')::time, coalesce((p_data ->> 'rest')::integer, 0),
          coalesce((p_data ->> 'contract')::boolean, false), nullif(p_data ->> 'healthDue', '')::date, nullif(p_data ->> 'leftOn', '')::date)
  on conflict (id) do update set name = excluded.name, role = excluded.role, pay_type = excluded.pay_type, pay = excluded.pay,
          usual_start = excluded.usual_start, usual_end = excluded.usual_end, usual_break = excluded.usual_break,
          contract = excluded.contract, health_due = excluded.health_due, left_on = excluded.left_on
    where s.owner_id = v_uid and s.restaurant_id = p_store;
  if not found then raise exception '내 가게의 직원만 고칠 수 있습니다.'; end if;
end;
$$;

create function public.delete_owner_staff(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_staff where id = p_id and owner_id = public.get_jwt_uid();
$$;

-- 내 직원인지 보고 가게 번호를 돌려준다
create function public.assert_my_staff(p_staff uuid)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_store bigint;
begin
  select restaurant_id into v_store from public.owner_staff where id = p_staff and owner_id = public.get_jwt_uid();
  if v_store is null then raise exception '내 가게의 직원만 적을 수 있습니다.'; end if;
  perform public.assert_my_store(v_store);
  return v_store;
end;
$$;

create function public.save_owner_shift(p_id uuid, p_staff uuid, p_day date, p_start time, p_end time, p_break integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_minutes integer;
begin
  perform public.assert_my_staff(p_staff);
  if p_id is null or p_day is null or p_day > v_today or p_day < v_today - 366 then
    raise exception '일한 날짜를 확인해 주세요.';
  end if;
  if p_start is null or p_end is null or p_start = p_end then
    raise exception '시작과 끝 시간을 확인해 주세요.';
  end if;
  v_minutes := (extract(epoch from (p_end - p_start))::integer / 60 + 1440) % 1440;
  if coalesce(p_break, 0) < 0 or coalesce(p_break, 0) >= v_minutes then
    raise exception '쉰 시간이 일한 시간보다 짧아야 합니다.';
  end if;
  if (select count(*) from public.owner_shifts where staff_id = p_staff and worked_on = p_day and id <> p_id) >= 3 then
    raise exception '한 사람은 하루에 3번까지 적을 수 있습니다.';
  end if;
  insert into public.owner_shifts as w (id, staff_id, worked_on, start_at, end_at, break_min)
  values (p_id, p_staff, p_day, p_start, p_end, coalesce(p_break, 0))
  on conflict (id) do update set worked_on = excluded.worked_on, start_at = excluded.start_at, end_at = excluded.end_at, break_min = excluded.break_min
    where w.staff_id = p_staff;
  if not found then raise exception '내 가게의 직원만 적을 수 있습니다.'; end if;
end;
$$;

create function public.delete_owner_shift(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_shifts w using public.owner_staff s where w.id = p_id and s.id = w.staff_id and s.owner_id = public.get_jwt_uid();
$$;

create function public.save_owner_pay(p_id uuid, p_staff uuid, p_month text, p_amount integer, p_paid date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.assert_my_staff(p_staff);
  if p_id is null or p_paid is null or p_paid > v_today or p_paid < v_today - 366 then
    raise exception '지급한 날짜를 확인해 주세요.';
  end if;
  if coalesce(p_month, '') !~ '^\d{4}-(0[1-9]|1[0-2])$' or coalesce(p_amount, 0) not between 1 and 100000000 then
    raise exception '어느 달 급여인지와 금액을 확인해 주세요.';
  end if;
  if (select count(*) from public.owner_pays where staff_id = p_staff and month = p_month and id <> p_id) >= 10 then
    raise exception '한 달 급여는 10번까지 나눠 적을 수 있습니다.';
  end if;
  insert into public.owner_pays as p (id, staff_id, month, amount, paid_on)
  values (p_id, p_staff, p_month, p_amount, p_paid)
  on conflict (id) do nothing;
end;
$$;

create function public.delete_owner_pay(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_pays p using public.owner_staff s where p.id = p_id and s.id = p.staff_id and s.owner_id = public.get_jwt_uid();
$$;

-- 9. 센 재고를 한 번에 저장한다. 센 날은 오늘이 된다
create function public.save_owner_stock(p_store bigint, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 200 then
    raise exception '품목을 확인해 주세요.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) <> 'object'
        or length(btrim(coalesce(i ->> 'name', ''))) not between 1 and 30
        or length(btrim(coalesce(i ->> 'unit', ''))) not between 1 and 20
        or coalesce(i ->> 'qty', '') !~ '^\d{1,4}(\.\d)?$'
        or coalesce(i ->> 'low', '1') !~ '^\d{1,4}(\.\d)?$'
  ) then
    raise exception '품목 이름, 단위, 수량을 확인해 주세요.';
  end if;
  insert into public.owner_stock as k (restaurant_id, owner_id, key, name, unit, qty, low, counted_on)
  select distinct on (key) p_store, v_uid, key, name, unit, qty, low, v_today
    from (select lower(regexp_replace(i ->> 'name', '\s', '', 'g') || '|' || regexp_replace(i ->> 'unit', '\s', '', 'g')) as key,
                 btrim(i ->> 'name') as name, btrim(i ->> 'unit') as unit, (i ->> 'qty')::numeric as qty, coalesce((i ->> 'low')::numeric, 1) as low
            from jsonb_array_elements(p_items) i) t
  on conflict (restaurant_id, owner_id, key) do update set name = excluded.name, unit = excluded.unit, qty = excluded.qty, low = excluded.low,
          counted_on = excluded.counted_on;
  if (select count(*) from public.owner_stock where restaurant_id = p_store and owner_id = v_uid) > 200 then
    raise exception '재고 품목은 200개까지 적을 수 있습니다.';
  end if;
end;
$$;

create function public.delete_owner_stock(p_store bigint, p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_stock where restaurant_id = p_store and owner_id = public.get_jwt_uid() and key = p_key;
$$;

-- 10. 가계부 적기. 앱이 정한 번호라 저장이 끊겨 다시 눌러도 두 번 쌓이지 않는다
create function public.save_owner_entry(p_id uuid, p_store bigint, p_day date, p_category text, p_amount integer, p_memo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_kind text := case when p_category in ('cash', 'card', 'delivery', 'other_sales') then 'sales' else 'cost' end;
  v_memo text := btrim(coalesce(p_memo, ''));
begin
  if p_id is null or p_day is null or p_day > v_today or p_day < v_today - 366 then
    raise exception '날짜를 확인해 주세요.';
  end if;
  if coalesce(p_category, '') not in ('cash', 'card', 'delivery', 'other_sales', 'food', 'labor', 'rent', 'utility', 'fee', 'ads', 'other')
     or coalesce(p_amount, 0) not between 1 and 1000000000 or length(v_memo) > 30 then
    raise exception '금액과 분류, 메모(30자까지)를 확인해 주세요.';
  end if;
  if (select count(*) from public.owner_ledger where restaurant_id = p_store and owner_id = v_uid and day = p_day and id <> p_id) >= 40 then
    raise exception '하루에 40건까지 적을 수 있습니다.';
  end if;
  insert into public.owner_ledger as l (id, restaurant_id, owner_id, day, kind, category, amount, memo)
  values (p_id, p_store, v_uid, p_day, v_kind, p_category, p_amount, v_memo)
  on conflict (id) do update set day = excluded.day, kind = excluded.kind, category = excluded.category, amount = excluded.amount, memo = excluded.memo
    where l.owner_id = v_uid and l.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$$;

create function public.delete_owner_entry(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_ledger where id = p_id and owner_id = public.get_jwt_uid();
$$;

revoke all on function public.clear_owner_team(), public.my_store_team(bigint), public.save_owner_staff(uuid, bigint, jsonb),
  public.delete_owner_staff(uuid), public.assert_my_staff(uuid), public.save_owner_shift(uuid, uuid, date, time, time, integer),
  public.delete_owner_shift(uuid), public.save_owner_pay(uuid, uuid, text, integer, date), public.delete_owner_pay(uuid),
  public.save_owner_stock(bigint, jsonb), public.delete_owner_stock(bigint, text),
  public.save_owner_entry(uuid, bigint, date, text, integer, text), public.delete_owner_entry(uuid) from public, anon, authenticated;
grant execute on function public.my_store_team(bigint), public.save_owner_staff(uuid, bigint, jsonb), public.delete_owner_staff(uuid),
  public.save_owner_shift(uuid, uuid, date, time, time, integer), public.delete_owner_shift(uuid),
  public.save_owner_pay(uuid, uuid, text, integer, date), public.delete_owner_pay(uuid),
  public.save_owner_stock(bigint, jsonb), public.delete_owner_stock(bigint, text),
  public.save_owner_entry(uuid, bigint, date, text, integer, text), public.delete_owner_entry(uuid) to authenticated;

select public.accept_security();
commit;

-- 되돌리기:
--   drop trigger tr_clear_owner_team on public.restaurants;
--   drop function public.clear_owner_team(), public.my_store_team(bigint), public.save_owner_staff(uuid, bigint, jsonb),
--     public.delete_owner_staff(uuid), public.assert_my_staff(uuid), public.save_owner_shift(uuid, uuid, date, time, time, integer),
--     public.delete_owner_shift(uuid), public.save_owner_pay(uuid, uuid, text, integer, date), public.delete_owner_pay(uuid),
--     public.save_owner_stock(bigint, jsonb), public.delete_owner_stock(bigint, text),
--     public.save_owner_entry(uuid, bigint, date, text, integer, text), public.delete_owner_entry(uuid);
--   drop table public.owner_pays, public.owner_shifts, public.owner_staff, public.owner_stock, public.owner_ledger;
--   select public.accept_security();
