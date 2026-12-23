-- 사장님 라운지: 오늘 영업과 가게 소식, 챙길 날짜, 메뉴 노트.
-- owner_orders.sql 다음에, 앱을 배포하기 전에 한 번 실행한다. 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

-- 1. 평소와 다른 영업. 가게마다 한 줄이고, 끝나는 날이 지나면 손님에게 보이지 않는다
create table public.store_today (
  restaurant_id bigint primary key references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('closed', 'sold_out', 'hours')),
  from_day date not null,
  to_day date not null check (to_day >= from_day),
  note text,
  updated_at timestamptz not null default now()
);
create index store_today_owner_idx on public.store_today (owner_id);

-- 2. 가게 소식. 손님에게는 최근 60일 것만 3개까지 보인다. hidden은 관리자가 숨긴 것
create table public.store_news (
  id uuid primary key,        -- 앱이 정한다. 저장이 끊겨 다시 눌러도 두 번 올라가지 않는다
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index store_news_store_idx on public.store_news (restaurant_id, created_at desc);
create index store_news_owner_idx on public.store_news (owner_id);

-- 3. 챙길 날짜. told는 마지막으로 알린 때(30일 전, 7일 전, 당일). 날짜가 바뀌면 비운다
create table public.owner_dates (
  id uuid primary key,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('hygiene', 'health', 'cert', 'etc')),
  title text not null,
  due date not null,
  every_months integer check (every_months in (1, 3, 6, 12, 24)),
  told integer
);
create index owner_dates_store_idx on public.owner_dates (restaurant_id, owner_id);
create index owner_dates_owner_idx on public.owner_dates (owner_id);
create index owner_dates_due_idx on public.owner_dates (due);

-- 4. 메뉴 노트. 재료는 늘 통째로 읽고 쓰므로 함께 둔다
--    items: [{"name": "양파", "unit": "15kg 망", "price": 19000, "size": 15000, "measure": "g", "use": 120}]
--    size는 한 단위에 든 양, use는 만들 때 쓰는 양
create table public.menu_notes (
  id uuid primary key,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  price integer,
  servings integer not null,
  extra integer not null,     -- 한 그릇에 드는 그 밖의 재료비(양념, 포장)
  items jsonb not null,
  memo text not null,
  updated_at timestamptz not null default now()
);
create index menu_notes_store_idx on public.menu_notes (restaurant_id, owner_id);
create index menu_notes_owner_idx on public.menu_notes (owner_id);

alter table public.store_today enable row level security;
alter table public.store_news enable row level security;
alter table public.owner_dates enable row level security;
alter table public.menu_notes enable row level security;
revoke all on public.store_today, public.store_news, public.owner_dates, public.menu_notes from public, anon, authenticated;

-- 5. 가게 연결이 끊기면 그 사장님이 적은 것을 모두 지운다
create function public.clear_owner_desk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.store_today where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.store_news where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.owner_dates where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.menu_notes where restaurant_id = old.id and owner_id = old.owner_id;
  return null;
end;
$$;
create trigger tr_clear_owner_desk after update of owner_id on public.restaurants
  for each row when (old.owner_id is not null and old.owner_id is distinct from new.owner_id)
  execute function public.clear_owner_desk();

-- 6. 승인된 내 가게인지 보고 내 번호를 돌려준다. 같은 사장님의 저장은 차례로 처리해 개수 제한이 새지 않게 한다
create function public.assert_my_store(p_store bigint)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (
    select 1 from public.restaurants r
      join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id and v.status = 'approved'
     where r.id = p_store and r.owner_id = v_uid and not coalesce(r.is_closed, false)
  ) then
    raise exception '승인된 가게에서만 쓸 수 있습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('desk:' || v_uid::text, 0));
  return v_uid;
end;
$$;

-- 음식이 병을 낫게 한다는 말은 식품표시광고법이 막는다. 뻔한 표현만 거르고 나머지는 신고로 살핀다
create function public.assert_plain_words(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text ~ '(완치|치료(에|가|를|해|제|\s*효과)|질병\s*예방|(당뇨|고혈압|고지혈|혈당|혈압|신장병|콩팥|심장병)\S{0,3}\s*(좋|효과|낫|나아|낮춰|낮추|내려|잡아|예방|개선)|암(에|을)\s*(좋|이기|낫|예방))' then
    raise exception '음식이 병을 낫게 하거나 막아 준다는 말은 쓸 수 없어요. 재료와 맛, 조리법으로 바꿔 적어 주세요.';
  end if;
end;
$$;

-- 7. 내 라운지에 필요한 것 전부
create function public.my_store_desk(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select public.get_jwt_uid() as id, (now() at time zone 'Asia/Seoul')::date as today)
  select jsonb_build_object(
    'today', (select jsonb_build_object('status', t.status, 'from', t.from_day, 'to', t.to_day, 'note', t.note)
                from public.store_today t, me where t.restaurant_id = p_store and t.owner_id = me.id and t.to_day >= me.today),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'hidden', n.hidden, 'at', n.created_at) order by n.created_at desc), '[]')
               from (select * from public.store_news where restaurant_id = p_store and owner_id = (select id from me)
                      order by created_at desc limit 50) n),
    'dates', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'due', d.due, 'every', d.every_months) order by d.due, d.title), '[]')
                from public.owner_dates d, me where d.restaurant_id = p_store and d.owner_id = me.id),
    'menus', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'price', m.price, 'servings', m.servings,
                       'extra', m.extra, 'items', m.items, 'memo', m.memo) order by m.updated_at desc), '[]')
                from public.menu_notes m, me where m.restaurant_id = p_store and m.owner_id = me.id));
$$;

-- 8. 오늘 영업. 상태를 비우면 평소대로 돌아간다. 재료 소진과 시간 변경은 그날 하루만이다
create function public.set_store_today(p_store bigint, p_status text, p_from date default null, p_to date default null, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_note text := nullif(btrim(p_note), '');
  v_from date := case when p_status = 'closed' then coalesce(p_from, v_today) else v_today end;
  v_to date := case when p_status = 'closed' then coalesce(p_to, p_from, v_today) else v_today end;
begin
  if p_status is null then
    delete from public.store_today where restaurant_id = p_store;
    return;
  end if;
  if p_status not in ('closed', 'sold_out', 'hours') then raise exception '영업 상태를 확인해 주세요.'; end if;
  if v_to < v_today or v_from > v_to or v_from > v_today + 60 or v_to - v_from > 60 then
    raise exception '쉬는 날짜를 확인해 주세요. 60일 안으로 적을 수 있어요.';
  end if;
  if length(v_note) > 60 then raise exception '안내를 60자 안으로 적어 주세요.'; end if;
  if p_status = 'hours' and v_note is null then raise exception '바뀐 영업시간을 적어 주세요.'; end if;
  perform public.assert_plain_words(v_note);
  insert into public.store_today as t (restaurant_id, owner_id, status, from_day, to_day, note)
  values (p_store, v_uid, p_status, v_from, v_to, v_note)
  on conflict (restaurant_id) do update set owner_id = excluded.owner_id, status = excluded.status, from_day = excluded.from_day,
    to_day = excluded.to_day, note = excluded.note, updated_at = now();
end;
$$;

-- 9. 소식 올리기와 지우기
create function public.add_store_news(p_id uuid, p_store bigint, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_body text := btrim(coalesce(p_body, ''));
begin
  if p_id is null or length(v_body) not between 2 and 200 then raise exception '소식을 2자에서 200자까지 적어 주세요.'; end if;
  perform public.assert_plain_words(v_body);
  if exists (select 1 from public.store_news where id = p_id and owner_id = v_uid) then return; end if;
  if (select count(*) from public.store_news where restaurant_id = p_store and owner_id = v_uid and created_at > now() - interval '1 day') >= 5 then
    raise exception '소식은 하루에 5개까지 올릴 수 있어요.';
  end if;
  insert into public.store_news (id, restaurant_id, owner_id, body) values (p_id, p_store, v_uid, v_body);
end;
$$;

create function public.delete_store_news(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.store_news where id = p_id and owner_id = public.get_jwt_uid();
$$;

-- 10. 챙길 날짜
create function public.save_owner_date(p_id uuid, p_store bigint, p_kind text, p_title text, p_due date, p_every integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_title text := btrim(coalesce(p_title, ''));
begin
  if p_id is null or p_kind is null or p_kind not in ('hygiene', 'health', 'cert', 'etc') or length(v_title) not between 1 and 30 then
    raise exception '무엇을 챙길지 30자 안으로 적어 주세요.';
  end if;
  if p_due is null or p_due < v_today - 730 or p_due > v_today + 3650 then raise exception '날짜를 확인해 주세요.'; end if;
  if p_every is not null and p_every not in (1, 3, 6, 12, 24) then raise exception '반복 주기를 확인해 주세요.'; end if;
  if (select count(*) from public.owner_dates where restaurant_id = p_store and owner_id = v_uid and id <> p_id) >= 60 then
    raise exception '60개까지 적을 수 있어요. 지난 것을 지우고 다시 적어 주세요.';
  end if;
  insert into public.owner_dates as d (id, restaurant_id, owner_id, kind, title, due, every_months)
  values (p_id, p_store, v_uid, p_kind, v_title, p_due, p_every)
  on conflict (id) do update set kind = excluded.kind, title = excluded.title, due = excluded.due, every_months = excluded.every_months,
    told = case when d.due = excluded.due then d.told end
    where d.owner_id = v_uid and d.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$$;

-- 챙겼어요. 반복하는 것은 다음 날짜로 넘기고 아니면 지운다. p_due가 다르면 이미 넘긴 것이라 아무 일도 하지 않는다
create function public.finish_owner_date(p_id uuid, p_due date)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_every integer;
  v_next date;
  v_step integer := 1;
begin
  select every_months into v_every from public.owner_dates
   where id = p_id and due = p_due and owner_id = public.get_jwt_uid() for update;
  if not found then return null; end if;
  if v_every is null then
    delete from public.owner_dates where id = p_id;
    return null;
  end if;
  loop -- 처음 날짜에서 세어 31일이 28일로 줄어든 채 굳지 않게 한다
    v_next := (p_due + make_interval(months => v_every * v_step))::date;
    exit when v_next > v_today;
    v_step := v_step + 1;
  end loop;
  update public.owner_dates set due = v_next, told = null where id = p_id;
  return v_next;
end;
$$;

create function public.delete_owner_date(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_dates where id = p_id and owner_id = public.get_jwt_uid();
$$;

-- 30일 전, 7일 전, 당일에 한 번씩 알린다. 하루를 걸러도 다음 날 알린다
create function public.notify_owner_dates()
returns void
language sql
security definer
set search_path = ''
as $$
  with near as (
    select d.id, d.due - t.day as days, case when d.due <= t.day then 0 when d.due <= t.day + 7 then 7 else 30 end as stage
      from public.owner_dates d cross join (select (now() at time zone 'Asia/Seoul')::date as day) t
     where d.due <= t.day + 30
  ), marked as (
    update public.owner_dates d set told = n.stage from near n
     where d.id = n.id and (d.told is null or n.stage < d.told)
    returning d.owner_id, d.title, n.days
  )
  insert into public.notifications (user_id, title, body, deeplink)
  select owner_id,
    case when days < 0 then title || ' 날짜가 지났어요' when days = 0 then '오늘이에요: ' || title else title || ' ' || days || '일 남았어요' end,
    '챙겼으면 사장님 라운지에서 눌러 주세요.', '/owner'
    from marked;
$$;

-- 11. 메뉴 노트
create function public.save_menu_note(p_id uuid, p_store bigint, p_name text, p_price integer, p_servings integer, p_extra integer, p_items jsonb, p_memo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_name text := btrim(coalesce(p_name, ''));
  v_memo text := btrim(coalesce(p_memo, ''));
  v_items jsonb;
begin
  if p_id is null or length(v_name) not between 1 and 30 then raise exception '메뉴 이름을 30자 안으로 적어 주세요.'; end if;
  if p_price not between 1 and 10000000 or p_servings is null or p_servings not between 1 and 1000
     or p_extra is null or p_extra not between 0 and 1000000 then
    raise exception '가격과 그릇 수를 확인해 주세요.';
  end if;
  if length(v_memo) > 500 then raise exception '메모를 500자 안으로 적어 주세요.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 40 then raise exception '재료를 40개까지 적어 주세요.'; end if;
  -- 숫자로 바꾸기 전에 모양부터 본다. 정해 둔 칸만 저장한다
  if exists (
    select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) <> 'object'
        or jsonb_typeof(i -> 'name') is distinct from 'string' or length(btrim(i ->> 'name')) not between 1 and 30
        or jsonb_typeof(i -> 'unit') is distinct from 'string' or length(i ->> 'unit') > 20
        or coalesce(i ->> 'measure', '') not in ('g', 'ml', '개')
        or coalesce(i ->> 'price', '0') !~ '^\d{1,8}$'
        or coalesce(i ->> 'size', '') !~ '^\d{1,7}(\.\d{1,2})?$' or coalesce(i ->> 'size', '') ~ '^0+(\.0+)?$'
        or coalesce(i ->> 'use', '') !~ '^\d{1,7}(\.\d{1,2})?$'
  ) then
    raise exception '재료의 이름, 가격, 양을 확인해 주세요.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', btrim(i ->> 'name'), 'unit', btrim(i ->> 'unit'), 'measure', i ->> 'measure',
           'price', nullif((i ->> 'price')::integer, 0), 'size', (i ->> 'size')::numeric, 'use', (i ->> 'use')::numeric) order by n), '[]')
    into v_items from jsonb_array_elements(p_items) with ordinality t (i, n);
  if (select count(*) from public.menu_notes where restaurant_id = p_store and owner_id = v_uid and id <> p_id) >= 100 then
    raise exception '메뉴는 100개까지 적을 수 있어요.';
  end if;
  insert into public.menu_notes as m (id, restaurant_id, owner_id, name, price, servings, extra, items, memo)
  values (p_id, p_store, v_uid, v_name, p_price, p_servings, p_extra, v_items, v_memo)
  on conflict (id) do update set name = excluded.name, price = excluded.price, servings = excluded.servings, extra = excluded.extra,
    items = excluded.items, memo = excluded.memo, updated_at = now()
    where m.owner_id = v_uid and m.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$$;

create function public.delete_menu_note(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.menu_notes where id = p_id and owner_id = public.get_jwt_uid();
$$;

-- 12. 손님이 보는 것. 공개된 식당만, 누가 적었는지는 내보내지 않는다
create function public.store_board(p_store bigint)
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
                      order by created_at desc limit 3) n))
    from public.restaurants r where r.id = p_store and r.is_verified and not r.is_closed;
$$;

-- 목록 카드에 붙일 오늘의 쉬는 가게와 재료가 떨어진 가게
create function public.stores_off_today()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(t.restaurant_id, t.status), '{}')
    from public.store_today t join public.restaurants r on r.id = t.restaurant_id and r.is_verified and not r.is_closed
   where (now() at time zone 'Asia/Seoul')::date between t.from_day and t.to_day;
$$;

-- 13. 관리자: 소식을 보고 숨기거나 다시 보이게 한다
create function public.admin_store_news(p_store bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'hidden', n.hidden, 'at', n.created_at) order by n.created_at desc), '[]')
            from (select * from public.store_news where restaurant_id = p_store order by created_at desc limit 20) n);
end;
$$;

create function public.admin_hide_news(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store bigint;
  v_body text;
begin
  perform public.assert_admin();
  update public.store_news set hidden = p_hidden where id = p_id and hidden <> p_hidden returning restaurant_id, body into v_store, v_body;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_hidden then 'news_hide' else 'news_show' end, v_store,
    (select coalesce(store_name, '식당') from public.restaurants where id = v_store), null, null, left(v_body, 200));
end;
$$;

-- 14. 권한
revoke all on function public.clear_owner_desk(), public.assert_my_store(bigint), public.assert_plain_words(text), public.my_store_desk(bigint),
  public.set_store_today(bigint, text, date, date, text), public.add_store_news(uuid, bigint, text), public.delete_store_news(uuid),
  public.save_owner_date(uuid, bigint, text, text, date, integer), public.finish_owner_date(uuid, date), public.delete_owner_date(uuid),
  public.notify_owner_dates(), public.save_menu_note(uuid, bigint, text, integer, integer, integer, jsonb, text), public.delete_menu_note(uuid),
  public.store_board(bigint), public.stores_off_today(), public.admin_store_news(bigint), public.admin_hide_news(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.store_board(bigint), public.stores_off_today() to anon, authenticated;
grant execute on function public.my_store_desk(bigint), public.set_store_today(bigint, text, date, date, text),
  public.add_store_news(uuid, bigint, text), public.delete_store_news(uuid),
  public.save_owner_date(uuid, bigint, text, text, date, integer), public.finish_owner_date(uuid, date), public.delete_owner_date(uuid),
  public.save_menu_note(uuid, bigint, text, integer, integer, integer, jsonb, text), public.delete_menu_note(uuid),
  public.admin_store_news(bigint), public.admin_hide_news(uuid, boolean)
  to authenticated;

-- 매일 오전 9시 10분(한국 시간)
select cron.schedule('owner-dates', '10 0 * * *', 'select public.notify_owner_dates()');

commit;

-- 되돌리기:
--   select cron.unschedule('owner-dates');
--   drop trigger tr_clear_owner_desk on public.restaurants;
--   그다음 14번에 적힌 함수와 store_today, store_news, owner_dates, menu_notes 표를 지운다.
