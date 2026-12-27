-- 손님이 영업시간과 쉬는 날을 눌러서 알려 준다. member_control.sql 다음에, 앱을 배포하기 전에 한 번 실행한다. 예전 앱은 새 값을 읽지 않아 그대로 돈다.
--
-- 보여 주는 차례는 사장님 · 관리자가 적은 것, 손님 두 사람이 같게 알려 준 것, 공공 자료, 손님 한 사람이 알려 준 것('확인 전')이다.
-- 공공 자료를 보고 '맞아요'를 누르면 그때의 글을 'ok:' 뒤에 지문(md5)으로 남긴다. 자료가 바뀌면 세지 않는다.
-- 누가 알려 줬는지는 관리자에게도 보여 주지 않는다. 1년이 지난 것은 바뀌었을 수 있어 보여 주지 않는다.
begin;

create table public.hour_tips (
  id bigint generated always as identity primary key,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('hours', 'closed')),
  -- hours는 '11:00~21:00'(24시간은 '00:00~24:00'), closed는 쉬는 요일 번호(일요일이 0)를 이은 '12'나 'none'(쉬는 날 없음)
  value text not null check (char_length(value) <= 40),
  hidden boolean not null default false,  -- 관리자가 숨긴 것. 같은 사람이 다시 적어도 숨긴 채로 둔다
  told_at timestamptz not null default now(),
  unique (restaurant_id, user_id, kind)
);
create index hour_tips_user_idx on public.hour_tips (user_id, told_at);
create index hour_tips_told_idx on public.hour_tips (told_at desc);
alter table public.hour_tips enable row level security;
revoke all on public.hour_tips from public, anon, authenticated;
insert into public.app_switches (name) values ('hour_tip');

-- 이용을 멈춘 회원은 알려 주지 못한다 (member_control.sql)
create trigger tr_stop_blocked before insert or update on public.hour_tips for each row execute function public.stop_blocked();

-- 1. 영업시간과 쉬는 날마다 보여 줄 값 하나. 두 사람 이상이 같은 값이 먼저이고, 그중 가장 최근 것을 고른다
create function public.hour_tips_of(p_store bigint)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with voted as (
    select kind, value, count(*) as people, max(told_at) as at
      from public.hour_tips
     where restaurant_id = p_store and not hidden and value not like 'ok:%' and told_at > now() - interval '1 year'
     group by kind, value
  ),
  best as (select distinct on (kind) * from voted order by kind, (people > 1) desc, at desc, value)
  select coalesce(jsonb_object_agg(kind, jsonb_build_object('value', value, 'people', people)), '{}') from best;
$$;

-- 2. 공공 자료가 맞다고 한 사람 수
create function public.hour_oks(p_store bigint, p_kind text, p_text text)
returns bigint
language sql
stable
set search_path = ''
as $$
  select count(*) from public.hour_tips
   where restaurant_id = p_store and kind = p_kind and not hidden and value = 'ok:' || md5(p_text) and told_at > now() - interval '1 year';
$$;

-- 3. 알려 주기. 비워 두면(null) 그대로, ''이면 내가 알려 준 것을 지우고, 'ok'는 공공 자료가 맞다는 뜻이다
create function public.tell_hours(p_store bigint, p_hours text default null, p_closed text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_store record;
  v_kind text;
  v_value text;
  v_public text;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if p_hours is null and p_closed is null then raise exception '알려 줄 것을 골라 주세요.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hour_tips:' || v_uid, 0));

  for v_kind, v_value in select * from (values ('hours', p_hours), ('closed', p_closed)) x (kind, value) where value is not null loop
    if v_value = '' then
      delete from public.hour_tips where restaurant_id = p_store and user_id = v_uid and kind = v_kind;
      continue;
    end if;
    perform public.assert_switched_on('hour_tip', '지금은 영업시간과 쉬는 날을 받지 않고 있어요. 잠시 후 다시 시도해 주세요.');
    select r.open_time, r.closed_days, f.hours, f.closed_days as public_closed into v_store
      from public.restaurants r left join public.store_facts f on f.restaurant_id = r.id
     where r.id = p_store and r.is_verified and not r.is_closed and not coalesce(f.off, false);
    if not found then raise exception '식당을 찾을 수 없습니다.'; end if;
    if (v_kind = 'hours' and v_store.open_time is not null) or (v_kind = 'closed' and coalesce(btrim(v_store.closed_days), '') <> '') then
      raise exception '가게에서 적은 정보가 있어요. 다르면 ''정보가 달라요''로 알려 주세요.';
    end if;
    if v_value = 'ok' then
      v_public := case v_kind when 'hours' then v_store.hours else v_store.public_closed end;
      if v_public is null then raise exception '정보가 바뀌었어요. 새로고침해 주세요.'; end if;
      v_value := 'ok:' || md5(v_public);
    elsif v_kind = 'hours' then
      if v_value !~ '^([01][0-9]|2[0-3]):[0-5][0-9]~(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$'
         or (split_part(v_value, '~', 1) = split_part(v_value, '~', 2)) then
        raise exception '영업시간을 다시 확인해 주세요.';
      end if;
    elsif v_value <> 'none' and (v_value !~ '^[0-6]{1,6}$'
          or v_value <> (select string_agg(d, '' order by d) from (select distinct d from regexp_split_to_table(v_value, '') d) u)) then
      raise exception '쉬는 날을 다시 확인해 주세요.';
    end if;

    insert into public.hour_tips (restaurant_id, user_id, kind, value) values (p_store, v_uid, v_kind, v_value)
    on conflict (restaurant_id, user_id, kind) do update set value = excluded.value, told_at = now();
  end loop;

  if (select count(distinct restaurant_id) from public.hour_tips where user_id = v_uid and told_at >= v_today) > 10 then
    raise exception '하루에 10곳까지 알려 줄 수 있어요. 내일 다시 알려 주세요.';
  end if;
end;
$$;

-- 4. 손님이 보는 것. menu_tips.sql의 store_board에 hour_tips, hour_oks, my_hours를 더했다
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
                              from public.menu_tips m where m.restaurant_id = r.id and m.user_id = public.get_jwt_uid()),
                'hour_tips', public.hour_tips_of(r.id),
                'hour_oks', jsonb_build_object('hours', public.hour_oks(r.id, 'hours', f.hours), 'closed', public.hour_oks(r.id, 'closed', f.closed_days)),
                'my_hours', (select jsonb_object_agg(h.kind, h.value) from public.hour_tips h where h.restaurant_id = r.id and h.user_id = public.get_jwt_uid())) end)
    from public.restaurants r left join public.store_facts f on f.restaurant_id = r.id
   where r.id = p_store and r.is_verified and not r.is_closed;
$$;

-- 5. 관리자. 식당 번호가 없으면 모든 식당에서 최근 것. 누가 적었는지는 돌려주지 않는다
create function public.admin_hour_tips(p_store bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'store_id', t.restaurant_id, 'store_name', r.store_name, 'kind', t.kind,
                                    'value', case when t.value like 'ok:%' then 'ok' else t.value end, 'hidden', t.hidden, 'at', t.told_at)
                                    order by t.told_at desc, t.id desc), '[]')
            from (select * from public.hour_tips where p_store is null or restaurant_id = p_store order by told_at desc, id desc limit 30) t
            join public.restaurants r on r.id = t.restaurant_id);
end;
$$;

create function public.admin_hide_hour_tip(p_id bigint, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store bigint;
  v_note text;
begin
  perform public.assert_admin();
  update public.hour_tips set hidden = p_hidden where id = p_id and hidden <> p_hidden
  returning restaurant_id, case kind when 'hours' then '영업시간 ' else '쉬는 날 ' end || case when value like 'ok:%' then '맞아요' else value end into v_store, v_note;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_hidden then 'hour_tip_hide' else 'hour_tip_show' end, v_store,
    (select coalesce(store_name, '식당') from public.restaurants where id = v_store), null, null, v_note);
end;
$$;

-- 6. 권한
revoke all on function public.hour_tips_of(bigint), public.hour_oks(bigint, text, text), public.tell_hours(bigint, text, text),
  public.admin_hour_tips(bigint), public.admin_hide_hour_tip(bigint, boolean) from public, anon, authenticated, service_role;
grant execute on function public.tell_hours(bigint, text, text), public.admin_hour_tips(bigint), public.admin_hide_hour_tip(bigint, boolean) to authenticated;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기 (손님이 알려 준 것도 지워진다):
--   menu_tips.sql의 store_board를 create or replace로 다시 실행한다.
--   drop function public.admin_hide_hour_tip(bigint, boolean), public.admin_hour_tips(bigint), public.tell_hours(bigint, text, text), public.hour_oks(bigint, text, text), public.hour_tips_of(bigint);
--   drop table public.hour_tips; delete from public.app_switches where name = 'hour_tip';
