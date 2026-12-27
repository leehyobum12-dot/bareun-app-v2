-- 사장님 라운지: 직원 근태 표시와 사장님 개인 일정. owner_team.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
-- 직원 근태(owner_marks)와 사장님 일정(owner_events)은 표를 따로 둔다. 표에는 앱이 직접 닿지 못한다.
begin;

-- 1. 직원의 하루 표시. 병가는 종류만 적는다(병명과 사유는 받지 않는다). 실제로 일한 시간은 owner_shifts
create table public.owner_marks (
  staff_id uuid not null references public.owner_staff (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('work', 'off', 'leave', 'sick', 'absent')),
  primary key (staff_id, day)
);

-- 2. 사장님 개인 일정
create table public.owner_events (
  id uuid primary key,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  at time,
  title text not null
);
create index owner_events_store_idx on public.owner_events (restaurant_id, owner_id, day);
create index owner_events_owner_idx on public.owner_events (owner_id);

alter table public.owner_marks enable row level security;
alter table public.owner_events enable row level security;
revoke all on public.owner_marks, public.owner_events from public, anon, authenticated;

create function public.clear_owner_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.owner_events where restaurant_id = old.id and owner_id = old.owner_id;
  return null;
end;
$$;
create trigger tr_clear_owner_events after update of owner_id on public.restaurants
  for each row when (old.owner_id is not null and old.owner_id is distinct from new.owner_id)
  execute function public.clear_owner_events();

create function public.my_store_calendar(p_store bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with since as (select (now() at time zone 'Asia/Seoul')::date - 400 as day)
  select jsonb_build_object(
    'marks', (select coalesce(jsonb_agg(jsonb_build_object('staff', m.staff_id, 'day', m.day, 'kind', m.kind) order by m.day), '[]')
               from public.owner_marks m join public.owner_staff s on s.id = m.staff_id, since
              where s.restaurant_id = p_store and s.owner_id = public.get_jwt_uid() and m.day >= since.day),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'day', e.day, 'at', to_char(e.at, 'HH24:MI'), 'title', e.title) order by e.day, e.at nulls first, e.title), '[]')
               from public.owner_events e, since where e.restaurant_id = p_store and e.owner_id = public.get_jwt_uid() and e.day >= since.day));
$$;

-- 근태 표시. p_kind가 비면 지운다
create function public.save_owner_mark(p_staff uuid, p_day date, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.assert_my_staff(p_staff);
  if p_day is null or p_day < v_today - 366 or p_day > v_today + 366 then
    raise exception '날짜를 확인해 주세요.';
  end if;
  if coalesce(p_kind, '') = '' then
    delete from public.owner_marks where staff_id = p_staff and day = p_day;
    return;
  end if;
  if p_kind not in ('work', 'off', 'leave', 'sick', 'absent') then
    raise exception '표시를 확인해 주세요.';
  end if;
  insert into public.owner_marks (staff_id, day, kind) values (p_staff, p_day, p_kind)
  on conflict (staff_id, day) do update set kind = excluded.kind;
end;
$$;

create function public.save_owner_event(p_id uuid, p_store bigint, p_day date, p_at time, p_title text)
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
  if p_id is null or p_day is null or p_day < v_today - 366 or p_day > v_today + 730 or length(v_title) not between 1 and 40 then
    raise exception '날짜와 내용(40자까지)을 확인해 주세요.';
  end if;
  if (select count(*) from public.owner_events where restaurant_id = p_store and owner_id = v_uid and day = p_day and id <> p_id) >= 20
     or (select count(*) from public.owner_events where restaurant_id = p_store and owner_id = v_uid and id <> p_id) >= 1000 then
    raise exception '일정은 하루 20개, 모두 1000개까지 적을 수 있습니다.';
  end if;
  insert into public.owner_events as e (id, restaurant_id, owner_id, day, at, title)
  values (p_id, p_store, v_uid, p_day, p_at, v_title)
  on conflict (id) do update set day = excluded.day, at = excluded.at, title = excluded.title
    where e.owner_id = v_uid and e.restaurant_id = p_store;
  if not found then raise exception '내 일정만 고칠 수 있습니다.'; end if;
end;
$$;

create function public.delete_owner_event(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_events where id = p_id and owner_id = public.get_jwt_uid();
$$;

revoke all on function public.clear_owner_events(), public.my_store_calendar(bigint), public.save_owner_mark(uuid, date, text),
  public.save_owner_event(uuid, bigint, date, time, text), public.delete_owner_event(uuid) from public, anon, authenticated;
grant execute on function public.my_store_calendar(bigint), public.save_owner_mark(uuid, date, text),
  public.save_owner_event(uuid, bigint, date, time, text), public.delete_owner_event(uuid) to authenticated;

select public.accept_security();
commit;

-- 되돌리기:
--   drop trigger tr_clear_owner_events on public.restaurants;
--   drop function public.clear_owner_events(), public.my_store_calendar(bigint), public.save_owner_mark(uuid, date, text),
--     public.save_owner_event(uuid, bigint, date, time, text), public.delete_owner_event(uuid);
--   drop table public.owner_marks, public.owner_events;
--   select public.accept_security();
