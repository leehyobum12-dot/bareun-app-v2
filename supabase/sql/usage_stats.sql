-- 이용 분석: 방문 기록과 관리자용 집계. 화면을 배포하기 전에 한 번 실행한다.
--
-- 회원 번호, 이메일, 위치, 건강 정보, 검색어, IP는 저장하지 않는다.
-- 어느 가게를 봤는지는 방문과 이어지지 않게 하루 합계만 센다 (본 가게로 건강 상태를 짐작하지 못하게).

-- 1. 방문 한 번에 한 줄. visitor_id는 기기가 만든 임의 번호다
create table public.usage_visits (
  id uuid primary key,
  visitor_id uuid not null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  source text not null,
  device text not null,
  installed boolean not null default false,
  is_member boolean not null default false,
  views integer not null default 0,
  seconds integer not null default 0
);
create index usage_visits_started_at_idx on public.usage_visits (started_at);
create index usage_visits_visitor_idx on public.usage_visits (visitor_id, started_at);

-- 2. 방문마다 화면별 조회 수와 사용 시간
create table public.usage_screens (
  visit_id uuid not null references public.usage_visits (id) on delete cascade,
  screen text not null,
  views integer not null default 0,
  seconds integer not null default 0,
  primary key (visit_id, screen)
);

-- 3. 가게 상세 조회 수: 하루 합계만
create table public.usage_store_views (
  day date not null,
  store_id bigint not null references public.restaurants (id) on delete cascade,
  views integer not null default 0,
  primary key (day, store_id)
);
create index usage_store_views_store_idx on public.usage_store_views (store_id);

-- 표는 아무도 직접 읽고 쓰지 못한다. 아래 두 함수로만 쓴다
alter table public.usage_visits enable row level security;
alter table public.usage_screens enable row level security;
alter table public.usage_store_views enable row level security;
revoke all on public.usage_visits, public.usage_screens, public.usage_store_views from public, anon, authenticated;

-- 4. 기록. 로그인 정보 없이 부르므로(anon) 누구의 기록인지 서버도 알 수 없다
--    누구나 부를 수 있어서 값의 종류와 크기를 여기서 제한한다
create function public.record_usage(
  p_visit uuid, p_visitor uuid, p_source text, p_device text,
  p_installed boolean, p_member boolean, p_screens jsonb, p_stores bigint[] default '{}'
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_screens constant text[] := array['home', 'detail', 'login', 'signup', 'mypage', 'owner'];
  v_now timestamptz := now();
  v_room integer;   -- 지난 기록 뒤로 실제 흐른 시간. 이보다 긴 사용 시간은 받지 않는다
  v_old_views integer;
  v_views integer;
  v_seconds integer;
begin
  if p_visit is null or p_visitor is null or jsonb_typeof(p_screens) is distinct from 'array'
     or jsonb_array_length(p_screens) > 10 or cardinality(p_stores) > 50 then
    return;
  end if;

  select v.views, ceil(extract(epoch from v_now - v.last_seen_at))::integer + 5
    into v_old_views, v_room
    from public.usage_visits v where v.id = p_visit for update;

  if not found then
    -- 자동 프로그램이 가짜 방문을 쏟아부어도 저장 공간이 차지 않게 새 방문을 1분에 300건, 24시간에 3,000건까지만 받는다
    -- 하루 방문이 2,000건을 넘기 시작하면 3,000을 늘린다 (6개월 치가 쌓이므로 DB 남은 용량을 먼저 확인)
    if (select count(*) >= 3000 or count(*) filter (where started_at > v_now - interval '1 minute') >= 300
          from public.usage_visits where started_at > v_now - interval '1 day') then
      return;
    end if;
    v_old_views := 0;
    v_room := 120;
    insert into public.usage_visits (id, visitor_id, source, device, installed)
    values (
      p_visit, p_visitor,
      case when p_source ~ '^[a-z0-9가-힣._-]{1,60}$' then p_source else 'etc' end,
      case when p_device in ('mobile', 'tablet', 'desktop') then p_device else 'desktop' end,
      coalesce(p_installed, false)
    ) on conflict (id) do nothing;
    -- 6개월 지난 기록은 지운다
    delete from public.usage_visits where started_at < v_now - interval '6 months';
    delete from public.usage_store_views where day < (v_now - interval '6 months')::date;
  end if;

  if v_old_views >= 1000 then
    return;
  end if;

  with input as (
    select s.screen,
           least(greatest(coalesce(sum(s.views), 0), 0), 100)::integer as views,
           least(greatest(coalesce(sum(s.seconds), 0), 0), v_room)::integer as seconds
      from jsonb_to_recordset(p_screens) as s (screen text, views integer, seconds integer)
     where s.screen = any (c_screens)
     group by s.screen
  ), saved as (
    insert into public.usage_screens as t (visit_id, screen, views, seconds)
    select p_visit, screen, views, seconds from input
    on conflict (visit_id, screen) do update
      set views = t.views + excluded.views, seconds = t.seconds + excluded.seconds
  )
  select coalesce(sum(views), 0), least(coalesce(sum(seconds), 0), v_room) into v_views, v_seconds from input;

  update public.usage_visits
     set last_seen_at = v_now,
         views = views + v_views,
         seconds = seconds + v_seconds,
         is_member = is_member or coalesce(p_member, false)
   where id = p_visit;

  insert into public.usage_store_views as t (day, store_id, views)
  select (v_now at time zone 'Asia/Seoul')::date, r.id, 1
    from public.restaurants r
   where r.id = any (p_stores) and r.is_verified and not r.is_closed
   order by r.id
  on conflict (day, store_id) do update set views = t.views + 1;
end;
$$;
revoke all on function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[]) from public, anon, authenticated;
grant execute on function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[]) to anon;

-- 5. 관리자용 집계. 날짜는 한국 시간으로 나눈다
--    이전 기간은 같은 길이, 같은 시각까지로 맞춰 '오늘 오전'을 '어제 하루'와 비교하지 않는다
create function public.usage_report(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_first date;
  v_from timestamptz;
  v_prev_from timestamptz;
  v_prev_to timestamptz;
begin
  if not public.is_admin() then
    raise exception '관리자만 볼 수 있습니다.';
  end if;
  if p_days is null or p_days not in (1, 7, 30, 90) then
    raise exception '볼 수 없는 기간입니다.';
  end if;

  v_first := v_today - (p_days - 1);
  v_from := v_first::timestamp at time zone 'Asia/Seoul';
  v_prev_from := v_from - make_interval(days => p_days);
  v_prev_to := now() - make_interval(days => p_days);

  return jsonb_build_object(
    'since', (select min(started_at) from public.usage_visits),
    'online', (select count(distinct visitor_id) from public.usage_visits
                where started_at > now() - interval '1 day' and last_seen_at > now() - interval '5 minutes'),
    'now', public.usage_totals(v_from, now()),
    'prev', public.usage_totals(v_prev_from, v_prev_to),
    'days', (
      select jsonb_agg(jsonb_build_object(
               'day', d.day, 'visitors', coalesce(t.visitors, 0), 'visits', coalesce(t.visits, 0),
               'views', coalesce(t.views, 0), 'avg_seconds', coalesce(t.avg_seconds, 0)) order by d.day)
        from (select v_first + i as day from generate_series(0, p_days - 1) i) d
        left join (
          select (started_at at time zone 'Asia/Seoul')::date as day, count(distinct visitor_id) as visitors,
                 count(*) as visits, sum(views) as views, round(avg(seconds)) as avg_seconds
            from public.usage_visits where started_at >= v_from group by 1
        ) t using (day)),
    'hours', (
      select jsonb_agg(coalesce(t.visits, 0) order by h)
        from generate_series(0, 23) h
        left join (
          select extract(hour from started_at at time zone 'Asia/Seoul')::integer as hour, count(*) as visits
            from public.usage_visits where started_at >= v_from group by 1
        ) t on t.hour = h),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('key', source, 'count', n) order by n desc, source), '[]')
        from (select source, count(*) as n from public.usage_visits
               where started_at >= v_from group by source order by n desc, source limit 100) t),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('key', device, 'count', n) order by n desc), '[]')
        from (select device, count(*) as n from public.usage_visits where started_at >= v_from group by device) t),
    'screens', (
      select coalesce(jsonb_agg(jsonb_build_object('key', screen, 'count', n, 'avg_seconds', avg_seconds) order by n desc), '[]')
        from (select s.screen, sum(s.views) as n, round(sum(s.seconds)::numeric / greatest(sum(s.views), 1)) as avg_seconds
                from public.usage_screens s join public.usage_visits v on v.id = s.visit_id
               where v.started_at >= v_from group by s.screen) t),
    'stores', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', store_name, 'count', n) order by n desc, id), '[]')
        from (select r.id, r.store_name, sum(u.views) as n
                from public.usage_store_views u join public.restaurants r on r.id = u.store_id
               where u.day >= v_first group by r.id, r.store_name order by n desc, r.id limit 10) t)
  );
end;
$$;

-- 한 기간의 합계. usage_report만 부른다
create function public.usage_totals(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'visitors', count(distinct v.visitor_id),
    'new_visitors', count(distinct v.visitor_id) filter (where not exists (
      select 1 from public.usage_visits o where o.visitor_id = v.visitor_id and o.started_at < p_from)),
    'visits', count(*),
    'member_visits', count(*) filter (where v.is_member),
    'short_visits', count(*) filter (where v.views <= 1 and v.seconds < 10),
    'views', coalesce(sum(v.views), 0),
    'avg_seconds', coalesce(round(avg(v.seconds)), 0),
    'signups', (select count(*) from public.profiles p where p.created_at >= p_from and p.created_at < p_to))
  from public.usage_visits v
  where v.started_at >= p_from and v.started_at < p_to;
$$;
revoke all on function public.usage_totals(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.usage_report(integer) from public, anon, authenticated;
grant execute on function public.usage_report(integer) to authenticated;

-- 되돌리기 (모은 기록도 모두 지워진다):
--   drop function public.usage_report(integer), public.usage_totals(timestamptz, timestamptz),
--     public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[]);
--   drop table public.usage_store_views, public.usage_screens, public.usage_visits;
