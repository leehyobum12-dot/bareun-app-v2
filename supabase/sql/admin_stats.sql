-- 관리자 통계 확장: 전체 성과, 가입·재방문, AI 채팅, 서류 심사, 식당 정보
-- usage_stats.sql과 ai_chat.sql 다음에, 화면과 ai-chat 함수를 배포하기 전에 한 번 실행한다.
begin;

-- 1. 방문마다 누른 행동 (길찾기, 전화, 카카오맵, 예약)
create table public.usage_actions (
  visit_id uuid not null references public.usage_visits (id) on delete cascade,
  action text not null,
  uses integer not null default 0,
  primary key (visit_id, action)
);

-- 2. 어떤 기능을 쓰려다 로그인·가입했는지. 가입 시각으로 누구인지 짐작하지 못하게 방문과 잇지 않고 하루 합계만 센다
create table public.usage_reasons (
  day date not null,
  kind text not null,
  reason text not null,
  uses integer not null default 0,
  primary key (day, kind, reason)
);

-- 3. 심사에 걸린 시간. 심사하면 신청 시각이 덮어써지므로 그때 따로 남긴다. 가게나 사장님은 적지 않는다
create table public.review_log (
  id bigint generated always as identity primary key,
  decided_at timestamptz not null default now(),
  status text not null,
  waited_seconds integer not null
);
create index review_log_decided_at_idx on public.review_log (decided_at);

-- 4. 앱 밖이나 앞으로 만들 기능에서 들어올 하루 숫자. 한 줄도 없으면 화면에 '연결 전'으로 나온다
create table public.external_daily (
  metric text not null check (metric in ('inquiry_open', 'inquiry_done', 'meta_spend')),
  day date not null,
  value numeric not null check (value >= 0),
  primary key (metric, day)
);

alter table public.usage_actions enable row level security;
alter table public.usage_reasons enable row level security;
alter table public.review_log enable row level security;
alter table public.external_daily enable row level security;
revoke all on public.usage_actions, public.usage_reasons, public.review_log, public.external_daily from public, anon, authenticated;
grant select, insert, update on public.external_daily to service_role;

create function public.log_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.review_log (status, waited_seconds)
  values (new.status, greatest(0, extract(epoch from clock_timestamp() - coalesce(old.updated_at, old.created_at, clock_timestamp())))::integer);
  return null;
end;
$$;
revoke all on function public.log_review() from public, anon, authenticated;
create trigger log_review after update of status on public.owner_verifications
  for each row when (old.status = 'pending' and new.status in ('approved', 'rejected'))
  execute function public.log_review();

-- 5. AI 채팅: 답하지 못한 횟수와 그날의 전체 한도
alter table public.ai_chat_usage_total
  add column failed integer not null default 0,
  add column daily_limit integer;

create or replace function public.use_ai_chat_quota(p_user_id uuid, p_user_limit integer, p_total_limit integer)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
begin
  if exists (select 1 from public.ai_chat_usage_total where day = v_day and used >= p_total_limit) then
    return 'total';
  end if;

  insert into public.ai_chat_usage as u (user_id, day, used) values (p_user_id, v_day, 1)
  on conflict (user_id, day) do update set used = u.used + 1 where u.used < p_user_limit;
  if not found then
    return 'user';
  end if;

  insert into public.ai_chat_usage_total as t (day, used, daily_limit) values (v_day, 1, p_total_limit)
  on conflict (day) do update set used = t.used + 1, daily_limit = p_total_limit where t.used < p_total_limit;
  if not found then
    return 'total';
  end if;

  delete from public.ai_chat_usage where user_id = p_user_id and day < v_day;
  return 'ok';
end;
$$;

create function public.count_ai_chat_failure()
returns void
language sql
set search_path = ''
as $$
  update public.ai_chat_usage_total set failed = failed + 1 where day = (now() at time zone 'utc')::date;
$$;
revoke all on function public.count_ai_chat_failure() from public, anon, authenticated;
grant execute on function public.count_ai_chat_failure() to service_role;

-- 6. 기록 함수에 행동과 이유를 더한다. 나머지는 usage_stats.sql과 같다
drop function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[]);
create function public.record_usage(
  p_visit uuid, p_visitor uuid, p_source text, p_device text,
  p_installed boolean, p_member boolean, p_screens jsonb, p_stores bigint[] default '{}',
  p_actions jsonb default '[]', p_reasons jsonb default '[]'
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_screens constant text[] := array['home', 'detail', 'login', 'signup', 'mypage', 'owner'];
  c_actions constant text[] := array['directions', 'call', 'kakaomap', 'reserve'];
  c_reasons constant text[] := array['chat', 'health', 'owner', 'mypage', 'direct'];
  v_now timestamptz := now();
  v_room integer;   -- 지난 기록 뒤로 실제 흐른 시간. 이보다 긴 사용 시간은 받지 않는다
  v_old_views integer;
  v_views integer;
  v_seconds integer;
begin
  if p_visit is null or p_visitor is null or jsonb_typeof(p_screens) is distinct from 'array'
     or jsonb_array_length(p_screens) > 10 or cardinality(p_stores) > 50
     or jsonb_typeof(p_actions) is distinct from 'array' or jsonb_array_length(p_actions) > 10
     or jsonb_typeof(p_reasons) is distinct from 'array' or jsonb_array_length(p_reasons) > 10 then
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
    delete from public.usage_reasons where day < (v_now - interval '6 months')::date;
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

  insert into public.usage_actions as t (visit_id, action, uses)
  select p_visit, a.action, least(greatest(sum(a.uses), 1), 50)::integer
    from jsonb_to_recordset(p_actions) as a (action text, uses integer)
   where a.action = any (c_actions)
   group by a.action
  on conflict (visit_id, action) do update set uses = t.uses + excluded.uses;

  insert into public.usage_reasons as t (day, kind, reason, uses)
  select distinct (v_now at time zone 'Asia/Seoul')::date, a.kind, a.reason, 1
    from jsonb_to_recordset(p_reasons) as a (kind text, reason text)
   where a.kind in ('login', 'signup') and a.reason = any (c_reasons)
   order by 1, 2, 3
  on conflict (day, kind, reason) do update set uses = t.uses + 1;
end;
$$;
revoke all on function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[], jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[], jsonb, jsonb) to anon;

-- 7. 관리자용 집계. 합계만 돌려주고 회원이나 가게 주인을 드러내지 않는다
create function public.admin_insights(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_utc_today date := (now() at time zone 'utc')::date;
  v_first date;
  v_from timestamptz;
  v_shift interval;
begin
  if not public.is_admin() then
    raise exception '관리자만 볼 수 있습니다.';
  end if;
  if p_days is null or p_days not in (1, 7, 30, 90) then
    raise exception '볼 수 없는 기간입니다.';
  end if;

  v_first := v_today - (p_days - 1);
  v_from := v_first::timestamp at time zone 'Asia/Seoul';
  v_shift := make_interval(days => p_days);

  return jsonb_build_object(
    -- 이번 기간과, 길이와 끝나는 시각을 맞춘 이전 기간
    'periods', (
      select jsonb_object_agg(p.name, public.usage_totals(p.t0, p.t1) || jsonb_build_object(
               'detail_visits', (select count(*) from public.usage_visits v join public.usage_screens s on s.visit_id = v.id
                                  where v.started_at >= p.t0 and v.started_at < p.t1 and s.screen = 'detail' and s.views > 0),
               'login_visits', (select count(*) from public.usage_visits v join public.usage_screens s on s.visit_id = v.id
                                 where v.started_at >= p.t0 and v.started_at < p.t1 and s.screen = 'login' and s.views > 0),
               'action_visits', (select count(distinct a.visit_id) from public.usage_visits v join public.usage_actions a on a.visit_id = v.id
                                  where v.started_at >= p.t0 and v.started_at < p.t1),
               'guests', (select count(*) from (select 1 from public.usage_visits v
                                                 where v.started_at >= p.t0 and v.started_at < p.t1
                                                 group by v.visitor_id having not bool_or(v.is_member)) g)))
        from (values ('now', v_from, now()), ('prev', v_from - v_shift, now() - v_shift)) as p (name, t0, t1)),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('key', source, 'count', n) order by n desc, source), '[]')
        from (select source, count(*) as n from public.usage_visits
               where started_at >= v_from group by source order by n desc, source limit 100) t),
    'actions', (
      select coalesce(jsonb_agg(jsonb_build_object('key', action, 'count', n) order by n desc, action), '[]')
        from (select a.action, count(*) as n from public.usage_actions a join public.usage_visits v on v.id = a.visit_id
               where v.started_at >= v_from group by a.action) t),

    -- 다시 온 비율: 처음 온 지 7일(30일)이 지난 사람만 센다. 같은 날 또 온 것은 재방문이 아니다
    'returning', (
      select jsonb_agg(jsonb_build_object('window', w.n, 'people', c.people, 'returned', c.returned) order by w.n)
        from (values (7), (30)) as w (n)
        cross join lateral (
          select count(*) as people, count(*) filter (where exists (
                   select 1 from public.usage_visits v
                    where v.visitor_id = f.visitor_id
                      and (v.started_at at time zone 'Asia/Seoul')::date > (f.first_at at time zone 'Asia/Seoul')::date
                      and v.started_at <= f.first_at + make_interval(days => w.n))) as returned
            from (select visitor_id, min(started_at) as first_at from public.usage_visits group by visitor_id) f
           where f.first_at < now() - make_interval(days => w.n)
             and f.first_at >= v_from - make_interval(days => w.n)) c),
    'reasons', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'key', reason, 'count', n) order by n desc, reason), '[]')
        from (select kind, reason, sum(uses) as n from public.usage_reasons where day >= v_first group by kind, reason) t),
    'regions', (
      select coalesce(jsonb_agg(jsonb_build_object('key', region, 'count', n) order by n desc, region), '[]')
        from (select coalesce(nullif(r.region, ''), '지역 없음') as region, sum(u.views) as n
                from public.usage_store_views u join public.restaurants r on r.id = u.store_id
               where u.day >= v_first group by 1 order by n desc, region limit 10) t),

    -- AI 채팅 횟수는 한국 시간 오전 9시(UTC 0시)에 날짜가 바뀐다
    'chat', jsonb_build_object(
      'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'used', coalesce(t.used, 0), 'failed', coalesce(t.failed, 0)) order by d.day)
                 from (select v_utc_today - i as day from generate_series(0, p_days - 1) i) d
                 left join public.ai_chat_usage_total t using (day)),
      'daily_limit', (select daily_limit from public.ai_chat_usage_total where daily_limit is not null order by day desc limit 1),
      'consents', (select count(*) from public.ai_chat_consents)),

    'reviews', jsonb_build_object(
      'pending', (select count(*) from public.owner_verifications where status = 'pending' and biz_reg_url is not null),
      'drafts', (select count(*) from public.owner_verifications where status = 'pending' and biz_reg_url is null),
      'oldest_seconds', (select extract(epoch from now() - min(coalesce(updated_at, created_at)))::integer
                           from public.owner_verifications where status = 'pending' and biz_reg_url is not null),
      'approved', (select count(*) from public.review_log where decided_at >= v_from and status = 'approved'),
      'rejected', (select count(*) from public.review_log where decided_at >= v_from and status = 'rejected'),
      'avg_seconds', (select round(avg(waited_seconds)) from public.review_log where decided_at >= v_from)),

    'service', jsonb_build_object(
      'members', (select count(*) from public.profiles),
      'owners', (select count(*) from public.profiles where user_type = 'owner'),
      'owned_stores', (select count(*) from public.restaurants where owner_id is not null and is_verified and not is_closed)),
    'filled', (
      select jsonb_build_object('stores', count(*), 'sodium', count(est_sodium_mg), 'phone', count(nullif(phone, '')),
               'hours', count(*) filter (where open_time is not null and close_time is not null),
               'closed_days', count(nullif(closed_days, '')), 'reserve', count(nullif(naver_url, '')),
               'menu', count(nullif(main_menu, '')), 'certs', count(nullif(btrim(certs, '{}'), '')),
               'location', count(*) filter (where lat is not null and lng is not null))
        from public.restaurants where is_verified and not is_closed),

    -- 연결하지 않은 값은 아예 넣지 않는다. 0과 '연결 전'을 구분하기 위해서다
    'external', (
      select coalesce(jsonb_object_agg(metric, jsonb_build_object('now', a, 'prev', b)), '{}')
        from (select metric, coalesce(sum(value) filter (where day >= v_first), 0) as a,
                     coalesce(sum(value) filter (where day >= v_first - p_days and day < v_first), 0) as b
                from public.external_daily group by metric) t)
  );
end;
$$;
revoke all on function public.admin_insights(integer) from public, anon, authenticated;
grant execute on function public.admin_insights(integer) to authenticated;

commit;

-- 되돌리기: usage_stats.sql의 record_usage를 다시 만들고 아래를 실행한다 (더 모은 기록은 지워진다)
--   drop function public.admin_insights(integer), public.count_ai_chat_failure(),
--     public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[], jsonb, jsonb);
--   drop trigger log_review on public.owner_verifications; drop function public.log_review();
--   drop table public.usage_actions, public.usage_reasons, public.review_log, public.external_daily;
--   (ai_chat_usage_total의 failed, daily_limit 칸은 두어도 된다)
