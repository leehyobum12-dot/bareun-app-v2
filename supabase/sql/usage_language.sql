-- 외국인 유입과 내국인 유입: 어느 언어로 봤는지와 한국 시간대의 기기인지를 방문에 더하고, 관리자용 집계를 만든다
-- admin_stats.sql 다음에, 화면을 배포하기 전에 한 번 실행한다. 두 값을 보내지 않는 이전 화면도 그대로 기록된다.
--
-- 국적은 알 수 없고 묻지도 않는다. 한국어가 아닌 화면으로 본 방문을 외국인, 한국어 화면으로 본 방문을 내국인으로 센다.
-- 시간대는 이름을 저장하지 않고 한국 시간인지 아닌지만 남긴다. 어느 나라인지는 모은 적이 없으므로 알 수 없다.
begin;

alter table public.usage_visits
  add column lang text check (lang in ('ko', 'en', 'zh-CN', 'zh-TW', 'ja', 'vi')),
  add column korea_time boolean;

-- 1. 기록 함수에 언어와 시간대를 더한다. 나머지는 admin_stats.sql과 같다
drop function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[], jsonb, jsonb);
create function public.record_usage(
  p_visit uuid, p_visitor uuid, p_source text, p_device text,
  p_installed boolean, p_member boolean, p_screens jsonb, p_stores bigint[] default '{}',
  p_actions jsonb default '[]', p_reasons jsonb default '[]',
  p_lang text default null, p_korea_time boolean default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_screens constant text[] := array['home', 'detail', 'login', 'signup', 'mypage', 'owner'];
  c_actions constant text[] := array['directions', 'call', 'kakaomap', 'reserve'];
  c_langs constant text[] := array['ko', 'en', 'zh-CN', 'zh-TW', 'ja', 'vi'];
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
    insert into public.usage_visits (id, visitor_id, source, device, installed, lang, korea_time)
    values (
      p_visit, p_visitor,
      case when p_source ~ '^[a-z0-9가-힣._-]{1,60}$' then p_source else 'etc' end,
      case when p_device in ('mobile', 'tablet', 'desktop') then p_device else 'desktop' end,
      coalesce(p_installed, false),
      case when p_lang = any (c_langs) then p_lang end, p_korea_time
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
         is_member = is_member or coalesce(p_member, false),
         lang = case when p_lang = any (c_langs) then p_lang else lang end -- 방문 중에 언어를 바꾸면 마지막에 본 언어로 센다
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
revoke all on function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[], jsonb, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[], jsonb, jsonb, text, boolean) to anon;

-- 2. 한 기간의 합계. admin_visitors만 부른다
create function public.usage_group_totals(p_korean boolean, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'visitors', count(distinct v.visitor_id) filter (where (v.lang = 'ko') = p_korean),
    'visits', count(*) filter (where (v.lang = 'ko') = p_korean),
    'known_visits', count(v.lang),
    'member_visits', count(*) filter (where (v.lang = 'ko') = p_korean and v.is_member),
    'abroad', count(*) filter (where (v.lang = 'ko') = p_korean and not v.korea_time),
    'in_korea', count(*) filter (where (v.lang = 'ko') = p_korean and v.korea_time),
    'avg_seconds', coalesce(round(avg(v.seconds) filter (where (v.lang = 'ko') = p_korean)), 0),
    'detail_visits', count(*) filter (where (v.lang = 'ko') = p_korean and exists (
      select 1 from public.usage_screens s where s.visit_id = v.id and s.screen = 'detail' and s.views > 0)),
    'login_visits', count(*) filter (where (v.lang = 'ko') = p_korean and exists (
      select 1 from public.usage_screens s where s.visit_id = v.id and s.screen = 'login' and s.views > 0)),
    'action_visits', count(*) filter (where (v.lang = 'ko') = p_korean and exists (
      select 1 from public.usage_actions a where a.visit_id = v.id)))
  from public.usage_visits v
  where v.started_at >= p_from and v.started_at < p_to;
$$;
revoke all on function public.usage_group_totals(boolean, timestamptz, timestamptz) from public, anon, authenticated;

-- 3. 관리자용 집계. 기간을 나누는 법은 usage_report와 같다
create function public.admin_visitors(p_days integer, p_korean boolean)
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
  v_shift interval;
begin
  if not public.is_admin() then
    raise exception '관리자만 볼 수 있습니다.';
  end if;
  if p_korean is null or p_days is null or p_days not in (1, 7, 30, 90) then
    raise exception '볼 수 없는 기간입니다.';
  end if;

  v_first := v_today - (p_days - 1);
  v_from := v_first::timestamp at time zone 'Asia/Seoul';
  v_shift := make_interval(days => p_days);

  return jsonb_build_object(
    'since', (select min(started_at) from public.usage_visits where lang is not null),
    'now', public.usage_group_totals(p_korean, v_from, now()),
    'prev', public.usage_group_totals(p_korean, v_from - v_shift, now() - v_shift),
    'days', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'visits', coalesce(t.visits, 0)) order by d.day)
        from (select v_first + i as day from generate_series(0, p_days - 1) i) d
        left join (
          select (started_at at time zone 'Asia/Seoul')::date as day, count(*) as visits
            from public.usage_visits where started_at >= v_from and (lang = 'ko') = p_korean group by 1
        ) t using (day)),
    'langs', (
      select coalesce(jsonb_agg(jsonb_build_object('key', lang, 'count', n, 'abroad', abroad, 'avg_seconds', avg_seconds) order by n desc, lang), '[]')
        from (select lang, count(*) as n, count(*) filter (where not korea_time) as abroad, round(avg(seconds)) as avg_seconds
                from public.usage_visits where started_at >= v_from and (lang = 'ko') = p_korean group by lang) t),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('key', source, 'count', n) order by n desc, source), '[]')
        from (select source, count(*) as n from public.usage_visits
               where started_at >= v_from and (lang = 'ko') = p_korean group by source order by n desc, source limit 100) t),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('key', device, 'count', n) order by n desc, device), '[]')
        from (select device, count(*) as n from public.usage_visits
               where started_at >= v_from and (lang = 'ko') = p_korean group by device) t),
    'actions', (
      select coalesce(jsonb_agg(jsonb_build_object('key', action, 'count', n) order by n desc, action), '[]')
        from (select a.action, count(*) as n from public.usage_actions a join public.usage_visits v on v.id = a.visit_id
               where v.started_at >= v_from and (v.lang = 'ko') = p_korean group by a.action) t)
  );
end;
$$;
revoke all on function public.admin_visitors(integer, boolean) from public, anon, authenticated;
grant execute on function public.admin_visitors(integer, boolean) to authenticated;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기 (모은 언어와 시간대 기록은 지워진다). 화면을 먼저 되돌린 뒤에 한다:
--   drop function public.admin_visitors(integer, boolean), public.usage_group_totals(boolean, timestamptz, timestamptz),
--     public.record_usage(uuid, uuid, text, text, boolean, boolean, jsonb, bigint[], jsonb, jsonb, text, boolean);
--   admin_stats.sql의 6번(record_usage 만들기와 권한)을 다시 실행하고
--   alter table public.usage_visits drop column lang, drop column korea_time;
--   select public.accept_security();
