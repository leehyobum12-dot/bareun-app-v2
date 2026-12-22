-- 광고 제거 이용권의 주문과 이용 기간. pass-pay 함수를 배포하기 전에 한 번 실행한다.
begin;

-- 결제 기록은 전자상거래법에 따라 5년 보관하므로, 탈퇴하면 주문은 남기고 누구인지만 지운다 (set null)
-- 탈퇴한 사람이 거래 확인을 요청하면 주문번호(id)나 결제번호(payment_key)로 찾는다
create table public.pass_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  plan text not null,
  amount integer not null check (amount > 0),
  days integer not null check (days > 0),
  status text not null default 'ready' check (status in ('ready', 'paid', 'canceled')),
  payment_key text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  canceled_at timestamptz,
  refunded_amount integer check (refunded_amount between 0 and amount),
  check (status <> 'paid' or (payment_key is not null and paid_at is not null and ends_at > starts_at))
);
create index pass_orders_user_idx on public.pass_orders (user_id, created_at desc);

-- 회원은 자기 주문을 읽기만 한다. 결제 번호는 보이지 않고, 쓰는 것은 서버 함수뿐이다
alter table public.pass_orders enable row level security;
revoke all on public.pass_orders from public, anon, authenticated;
grant select (id, user_id, plan, amount, days, status, created_at, paid_at, starts_at, ends_at, canceled_at, refunded_amount)
  on public.pass_orders to authenticated;
grant select, insert, update, delete on public.pass_orders to service_role;
create policy pass_orders_select_own on public.pass_orders
  for select to authenticated using ((select auth.uid()) = user_id);

-- 주문 만들기. 결제하지 않고 남은 하루 지난 주문은 지우고, 하루 20건이 넘으면 null을 돌려준다
create function public.create_pass_order(p_user_id uuid, p_plan text, p_amount integer, p_days integer)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  delete from public.pass_orders
    where user_id = p_user_id and status = 'ready' and payment_key is null and created_at < now() - interval '1 day';
  if (select count(*) from public.pass_orders where user_id = p_user_id and created_at > now() - interval '1 day') >= 20 then
    return null;
  end if;
  insert into public.pass_orders (user_id, plan, amount, days)
    values (p_user_id, p_plan, p_amount, p_days) returning id into v_id;
  return v_id;
end;
$$;

-- 주문에 결제 번호 붙이기. 이미 다른 결제가 붙어 있으면 false
create function public.attach_pass_payment(p_order_id uuid, p_payment_key text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.pass_orders set payment_key = p_payment_key
    where id = p_order_id and (payment_key is null or payment_key = p_payment_key);
  return found;
exception when unique_violation then
  return false; -- 다른 주문에 이미 쓴 결제
end;
$$;

-- 결제 완료. 이용 중인 기간이 있으면 그 끝에 이어 붙인다. 여러 번 불러도 한 번만 적용된다
create function public.complete_pass_order(p_order_id uuid)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid;
  v_start timestamptz;
  v_end timestamptz;
begin
  select user_id into v_user from public.pass_orders where id = p_order_id;
  -- 같은 사람의 결제 두 건이 동시에 끝나도 기간이 겹치지 않게 한 건씩 처리한다
  perform pg_advisory_xact_lock(hashtextextended(coalesce(v_user, p_order_id)::text, 0));

  select greatest(now(), max(ends_at)) into v_start
    from public.pass_orders where user_id = v_user and status = 'paid';
  update public.pass_orders
    set status = 'paid', paid_at = now(), starts_at = coalesce(v_start, now()),
        ends_at = coalesce(v_start, now()) + make_interval(days => days)
    where id = p_order_id and status = 'ready';

  select ends_at into v_end from public.pass_orders where id = p_order_id and status = 'paid';
  return v_end;
end;
$$;

-- 환불. 뒤에 이어 붙인 이용권이 있으면 돌려준 기간만큼 앞으로 당긴다
create function public.cancel_pass_order(p_order_id uuid, p_refunded integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order public.pass_orders;
  v_gap interval;
begin
  select * into v_order from public.pass_orders where id = p_order_id;
  perform pg_advisory_xact_lock(hashtextextended(coalesce(v_order.user_id, p_order_id)::text, 0));
  select * into v_order from public.pass_orders where id = p_order_id for update;
  if v_order.status is null or v_order.status = 'canceled' then
    return;
  end if;
  update public.pass_orders set status = 'canceled', canceled_at = now(), refunded_amount = p_refunded where id = p_order_id;

  if v_order.status = 'paid' and v_order.ends_at > now() then
    v_gap := v_order.ends_at - greatest(now(), v_order.starts_at);
    update public.pass_orders set starts_at = starts_at - v_gap, ends_at = ends_at - v_gap
      where user_id = v_order.user_id and status = 'paid' and starts_at >= v_order.ends_at;
  end if;
end;
$$;

revoke all on function public.create_pass_order(uuid, text, integer, integer),
  public.attach_pass_payment(uuid, text), public.complete_pass_order(uuid), public.cancel_pass_order(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.create_pass_order(uuid, text, integer, integer),
  public.attach_pass_payment(uuid, text), public.complete_pass_order(uuid), public.cancel_pass_order(uuid, integer)
  to service_role;

commit;

-- 되돌리기 (결제가 한 건이라도 있으면 표를 지우지 말고 VITE_PASS_ENABLED만 끈다):
--   drop function public.create_pass_order, public.attach_pass_payment, public.complete_pass_order, public.cancel_pass_order;
--   drop table public.pass_orders;
