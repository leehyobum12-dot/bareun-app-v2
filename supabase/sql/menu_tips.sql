-- 손님이 메뉴판을 보고 메뉴와 가격을 알려 준다. admin_sessions.sql 다음에, 앱을 배포하기 전에 한 번 실행한다. 예전 앱은 새 값을 읽지 않아 그대로 돈다.
--
-- 한 사람만 알려 준 가격은 앱에서 '확인 전'으로 보여 주고, 두 사람이 같은 가격을 알려 주면 그 표시를 뗀다.
-- 누가 알려 줬는지는 관리자에게도 보여 주지 않는다. 1년이 지난 것은 가격이 바뀌었을 수 있어 보여 주지 않는다.
begin;

create table public.menu_tips (
  id bigint generated always as identity primary key,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  name_key text not null,  -- 띄어쓰기와 대소문자를 뺀 이름. '고기 국수'와 '고기국수'를 같은 메뉴로 센다
  price integer not null check (price between 500 and 990000),
  hidden boolean not null default false,  -- 관리자가 숨긴 것. 같은 사람이 다시 적어도 숨긴 채로 둔다
  told_at timestamptz not null default now(),
  unique (restaurant_id, user_id, name_key)
);
create index menu_tips_user_idx on public.menu_tips (user_id, told_at);
create index menu_tips_told_idx on public.menu_tips (told_at desc);
alter table public.menu_tips enable row level security;
revoke all on public.menu_tips from public, anon, authenticated;
insert into public.app_switches (name) values ('menu_tip');

-- 1. 메뉴마다 보여 줄 가격 하나. 두 사람 이상이 같은 가격이 먼저이고, 그중 가장 최근에 알려 준 것을 고른다
create function public.menu_tips_of(p_store bigint)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with voted as (
    select name_key, price, count(*) as people, max(told_at) as at, (array_agg(name order by told_at desc, id desc))[1] as name
      from public.menu_tips
     where restaurant_id = p_store and not hidden and told_at > now() - interval '1 year'
     group by name_key, price
  ),
  best as (select distinct on (name_key) * from voted order by name_key, (people > 1) desc, at desc, price)
  select jsonb_agg(jsonb_build_object('name', name, 'price', price, 'people', people) order by (people > 1) desc, at desc, name_key)
    from (select * from best order by (people > 1) desc, at desc, name_key limit 12) b;
$$;

-- 2. 알려 주기. [{"name": "고기국수", "price": 9000}]. 가격을 비워 보내면 내가 알려 준 것을 지운다
create function public.tell_menu(p_store bigint, p_tips jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_tip jsonb;
  v_name text;
  v_key text;
  v_price text;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if (case when jsonb_typeof(p_tips) = 'array' then jsonb_array_length(p_tips) else 0 end) not between 1 and 12 then
    raise exception '메뉴와 가격을 적어 주세요.';
  end if;
  -- 같은 사람이 한꺼번에 보낸 요청은 차례로 처리해 아래에서 세는 수를 넘지 못하게 한다
  perform pg_advisory_xact_lock(hashtextextended('menu_tips:' || v_uid, 0));

  for v_tip in select value from jsonb_array_elements(p_tips) loop
    v_name := btrim(regexp_replace(coalesce(v_tip ->> 'name', ''), '\s+', ' ', 'g'));
    v_key := lower(replace(v_name, ' ', ''));
    v_price := v_tip ->> 'price';
    if v_price is null then
      delete from public.menu_tips where restaurant_id = p_store and user_id = v_uid and name_key = v_key;
      continue;
    end if;
    perform public.assert_switched_on('menu_tip', '지금은 메뉴와 가격을 받지 않고 있어요. 잠시 후 다시 시도해 주세요.');
    if char_length(v_name) not between 1 and 20 then raise exception '메뉴 이름은 20자까지 적을 수 있어요.'; end if;
    if v_name !~ '^[가-힣a-zA-Z0-9 ()/&+.,·%~-]+$' or v_name !~ '[가-힣a-zA-Z]' or v_name ~* '(https?|www\.|\.com|\.kr|\.net|[0-9]{5,}|[0-9]{2,4}[- .][0-9]{3,4})' then
      raise exception '메뉴 이름은 한국어나 영어로 적어 주세요. 전화번호나 인터넷 주소는 적을 수 없어요.';
    end if;
    perform public.assert_plain_words(v_name);
    if v_price !~ '^[0-9]{3,6}$' or v_price::integer not between 500 and 990000 then raise exception '가격을 다시 확인해 주세요.'; end if;

    insert into public.menu_tips as t (restaurant_id, user_id, name, name_key, price)
    select r.id, v_uid, v_name, v_key, v_price::integer from public.restaurants r
     where r.id = p_store and r.is_verified and not r.is_closed
       and not exists (select 1 from public.store_facts f where f.restaurant_id = r.id and f.off)
    on conflict (restaurant_id, user_id, name_key) do update set name = excluded.name, price = excluded.price, told_at = now();
    if not found then raise exception '식당을 찾을 수 없습니다.'; end if;
  end loop;

  if (select count(*) from public.menu_tips where restaurant_id = p_store and user_id = v_uid) > 20 then
    raise exception '한 식당에 메뉴를 20개까지 알려 줄 수 있어요.';
  end if;
  if (select count(distinct restaurant_id) from public.menu_tips where user_id = v_uid and told_at >= v_today) > 10 then
    raise exception '하루에 10곳까지 알려 줄 수 있어요. 내일 다시 알려 주세요.';
  end if;
end;
$$;

-- 3. 손님이 보는 것. store_facts.sql의 store_board에 tips, my_tips, off를 더했다
create or replace function public.store_board(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'today', (select jsonb_build_object('status', t.status, 'from', t.from_day, 'to', t.to_day, 'note', t.note) from public.store_today t
               where t.restaurant_id = r.id and t.to_day >= (now() at time zone 'Asia/Seoul')::date),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.created_at) order by n.created_at desc), '[]')
               from (select * from public.store_news where restaurant_id = r.id and not hidden and created_at > now() - interval '60 days'
                      order by created_at desc limit 3) n),
    'facts', case when f.off then '{"off": true}' else jsonb_build_object(
                'hours', case when r.open_time is null then f.hours end,
                'closed_days', case when r.open_time is null and coalesce(btrim(r.closed_days), '') = '' then f.closed_days end,
                'prices', f.prices, 'price_date', f.price_date,
                'tips', public.menu_tips_of(r.id),
                'my_tips', (select jsonb_agg(jsonb_build_object('name', m.name, 'price', m.price) order by m.id)
                              from public.menu_tips m where m.restaurant_id = r.id and m.user_id = public.get_jwt_uid())) end)
    from public.restaurants r left join public.store_facts f on f.restaurant_id = r.id
   where r.id = p_store and r.is_verified and not r.is_closed;
$$;

-- 4. 관리자. 식당 번호가 없으면 모든 식당에서 최근 것. 누가 적었는지는 돌려주지 않는다
create function public.admin_menu_tips(p_store bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'store_id', t.restaurant_id, 'store_name', r.store_name, 'name', t.name, 'price', t.price, 'hidden', t.hidden, 'at', t.told_at)
                                    order by t.told_at desc, t.id desc), '[]')
            from (select * from public.menu_tips where p_store is null or restaurant_id = p_store order by told_at desc, id desc limit 30) t
            join public.restaurants r on r.id = t.restaurant_id);
end;
$$;

create function public.admin_hide_menu_tip(p_id bigint, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store bigint;
  v_name text;
  v_price integer;
begin
  perform public.assert_admin();
  update public.menu_tips set hidden = p_hidden where id = p_id and hidden <> p_hidden returning restaurant_id, name, price into v_store, v_name, v_price;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_hidden then 'tip_hide' else 'tip_show' end, v_store,
    (select coalesce(store_name, '식당') from public.restaurants where id = v_store), null, null, v_name || ' ' || v_price || '원');
end;
$$;

-- 5. 권한
revoke all on function public.menu_tips_of(bigint), public.tell_menu(bigint, jsonb), public.admin_menu_tips(bigint), public.admin_hide_menu_tip(bigint, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.tell_menu(bigint, jsonb), public.admin_menu_tips(bigint), public.admin_hide_menu_tip(bigint, boolean) to authenticated;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기 (손님이 알려 준 것도 지워진다):
--   store_facts.sql의 store_board를 create or replace로 다시 실행한다.
--   drop function public.admin_hide_menu_tip(bigint, boolean), public.admin_menu_tips(bigint), public.tell_menu(bigint, jsonb), public.menu_tips_of(bigint);
--   drop table public.menu_tips; delete from public.app_switches where name = 'menu_tip';
