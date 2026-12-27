-- 동네 손맛의 행정처분 기록을 저절로 조회하고, 걸리는 것이 없으면 저절로 소개한다.
--   1. 소개할 차례가 된 식당을 30분 안에 식약처 자료에서 찾아본다 (Edge Function check-penalties)
--   2. 처분이 없고 추천이 광고로 의심되지 않으면 바로 소개한다. 나머지만 관리자에게 남긴다
--   3. 소개한 뒤에도 일주일마다 다시 본다. 처분이 새로 나오면 바로 내리고 관리자에게 알린다
--
-- store_facts.sql 다음에, check-penalties 함수를 배포하고 비밀 값 FOODSAFETY_KEY를 넣은 뒤 한 번 실행한다.
-- 열쇠 없이 실행하면 조회만 되지 않고, 관리자가 직접 찾아보고 소개하는 것은 그대로 된다.
begin;

-- 1. 조회 결과. 대표자 이름과 전화번호는 받지 않는다
create table public.local_checks (
  store_id bigint primary key references public.local_stores (id) on delete cascade,
  tried_at timestamptz not null default now(),  -- 마지막으로 물어본 때. 답을 받지 못하면 1시간 뒤에 다시 묻는다
  checked_at timestamptz,                       -- 마지막으로 답을 받은 때
  -- clear: 공개된 처분 없음, found: 처분 있음, unmatched: 식약처 자료에서 같은 가게를 찾지 못함
  result text check (result in ('clear', 'found', 'unmatched')),
  records jsonb not null default '[]'           -- 처분 [{on, type, reason}]
);
alter table public.local_checks enable row level security;
revoke all on public.local_checks from public, anon, authenticated;

-- 2. 조회할 차례가 된 식당. 소개 전에는 하루에 한 번, 소개한 뒤에는 일주일에 한 번 다시 본다
create function public.local_check_due()
returns table (store_id bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
    from public.local_stores s
    join public.licensed_stores l on l.no = s.license_no
    left join public.local_checks c on c.store_id = s.id
   where (s.status = 'shown' or s.status = 'waiting' and (s.heritage or (select v.picks from public.local_votes(s.id) v) >= 3))
     and (c.tried_at is null or c.tried_at < now() - interval '1 hour')
     and (c.checked_at is null or c.checked_at < now() - case s.status when 'shown' then interval '7 days' else interval '1 day' end)
     and public.certified_store_of(l.store_name, l.road_name, l.emd) is null;
$$;

-- 서버 함수가 한 번에 가져갈 식당. 가져가면서 물어본 때를 적어 같은 곳을 두 번 묻지 않는다
create function public.local_check_queue(p_limit integer default 10)
returns table (id bigint, store_name text, road_name text, lot_num text, licensed_on date)
language sql
security definer
set search_path = ''
as $$
  with picked as (
    select d.store_id from public.local_check_due() d
      left join public.local_checks c on c.store_id = d.store_id
     order by c.tried_at nulls first, d.store_id
     limit least(greatest(p_limit, 1), 20)
  ), taken as (
    insert into public.local_checks as c (store_id) select p.store_id from picked p
    on conflict (store_id) do update set tried_at = now() where c.tried_at < now() - interval '1 hour'
    returning c.store_id
  )
  select s.id, l.store_name, l.road_name, l.lot_num, l.licensed_on
    from taken t join public.local_stores s on s.id = t.store_id join public.licensed_stores l on l.no = s.license_no;
$$;

-- 3. 추천한 회원들의 가입일이나 추천한 날이 한날에 몰렸는지. src/domains/local/lib/local.js의 suspicionsOf와 같아야 한다
create function public.local_suspicious(p_store bigint)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.local_picks p join public.profiles u on u.id = p.user_id where p.store_id = p_store
                  group by (u.created_at at time zone 'Asia/Seoul')::date having count(*) >= 2)
      or exists (select 1 from public.local_picks p where p.store_id = p_store
                  group by (p.created_at at time zone 'Asia/Seoul')::date having count(*) >= 3);
$$;

-- 4. 소개하기. 관리자가 누를 때와 저절로 소개할 때가 함께 쓴다. 처음 소개할 때만 추천한 손님에게 알린다
create function public.local_publish(p_id bigint, p_checked_on date, p_action text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
  v_first boolean;
begin
  select store_name, decided_at is null into v_name, v_first from public.local_stores where id = p_id for update;
  update public.local_stores set status = 'shown', decided_at = now(), penalty_checked_on = p_checked_on where id = p_id;
  if v_first then
    insert into public.notifications (user_id, title, body, deeplink)
    select user_id, '추천하신 식당을 소개했어요', v_name || ': 동네 손맛에서 볼 수 있어요. 알려 주셔서 고맙습니다.', '/local/' || p_id
      from public.local_picks where store_id = p_id;
  end if;
  perform public.write_admin_log(p_action, p_id, v_name);
end;
$$;

-- 5. 조회한 결과를 적고, 걸리는 것이 없으면 소개한다. 관리자가 한 번이라도 정한 식당은 저절로 다시 소개하지 않는다
create function public.save_local_check(p_id bigint, p_result text, p_records jsonb default '[]')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.local_stores;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_result is null or p_result not in ('clear', 'found', 'unmatched') then raise exception '알 수 없는 조회 결과입니다.'; end if;
  select * into s from public.local_stores where id = p_id for update;
  if s.id is null then return 'gone'; end if;
  insert into public.local_checks as c (store_id, checked_at, result, records) values (p_id, now(), p_result, p_records)
  on conflict (store_id) do update set checked_at = excluded.checked_at, result = excluded.result, records = excluded.records;

  if s.status = 'shown' and p_result = 'clear' then
    update public.local_stores set penalty_checked_on = v_today where id = p_id;
  elsif s.status = 'shown' and p_result = 'found' then
    -- 손님 화면에 '공개된 행정처분이 없어요'가 남지 않게 먼저 내린다
    update public.local_stores set status = 'waiting', decided_at = now(), penalty_checked_on = null where id = p_id;
    perform public.write_admin_log('local_auto_hide', p_id, s.store_name);
    return 'hidden';
  elsif s.status = 'waiting' and s.decided_at is null and p_result = 'clear' and not public.local_suspicious(p_id)
        and (s.heritage or (select v.picks from public.local_votes(p_id) v) >= 3)
        and exists (select 1 from public.licensed_stores l where l.no = s.license_no and public.certified_store_of(l.store_name, l.road_name, l.emd) is null) then
    perform public.local_publish(p_id, v_today, 'local_auto_show');
    return 'shown';
  end if;
  return p_result;
end;
$$;

-- 6. 관리자가 확인할 곳에서 아직 조회하지 않은 곳은 하루까지 뺀다. 그 안에 저절로 끝난다.
--    처분이 나와 내린 곳은 추천 수가 줄었어도 넣는다. 나머지는 local_picks.sql과 같다
create or replace function public.local_ready()
returns table (store_id bigint, ready_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select r.id, r.at
    from (
      select s.id, s.status, c.checked_at,
             case when s.status = 'shown' then (select max(created_at) from public.local_doubts d where d.store_id = s.id)
                  when c.result = 'found' then c.checked_at
                  when s.heritage then s.created_at else v.third_at end as at
        from public.local_stores s
        join public.licensed_stores l on l.no = s.license_no
        left join public.local_checks c on c.store_id = s.id
       cross join lateral public.local_votes(s.id) v
       where (s.status = 'waiting' and (s.heritage or v.picks >= 3 or c.result = 'found' and s.decided_at is not null)
              or s.status = 'shown' and v.doubts >= 3 and v.doubts * 2 > v.picks)
         and public.certified_store_of(l.store_name, l.road_name, l.emd) is null) r
   where r.status = 'shown' or r.checked_at is not null or r.at < now() - interval '1 day';
$$;

-- 7. 관리자 화면에 조회 결과(check)를 더한다. 나머지는 local_picks.sql과 같다
do $$
declare
  c_old constant text := $q$'votes', (select to_jsonb(v)$q$;
  v_def text := pg_get_functiondef('public.admin_local(text)'::regprocedure);
begin
  if strpos(v_def, c_old) = 0 then
    raise exception 'admin_local이 예상과 다릅니다. local_picks.sql과 비교해 주세요.';
  end if;
  execute replace(v_def, c_old, $q$'check', (select jsonb_build_object('at', c.checked_at, 'result', c.result, 'records', c.records) from public.local_checks c where c.store_id = s.id),
          $q$ || c_old);
end;
$$;

-- p_checked: 저절로 조회하지 못한 곳을 관리자가 직접 찾아봤다고 표시한 것. 조회 결과가 있으면 그것을 따른다
create or replace function public.admin_decide_local(p_id bigint, p_show boolean, p_menu text default null, p_checked boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.local_stores;
  c public.local_checks;
  v_menu text := nullif(btrim(p_menu), '');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.assert_admin();
  select * into s from public.local_stores where id = p_id for update;
  if s.id is null or p_show is null or not p_show and s.status = 'hidden'
     or p_show and s.status = 'shown' and not exists (select 1 from public.local_ready() where store_id = p_id) then
    raise exception '이미 처리되었습니다. 새로고침해 주세요.';
  end if;
  if not p_show then
    update public.local_stores set status = 'hidden', decided_at = now() where id = p_id;
    perform public.write_admin_log('local_hide', p_id, s.store_name);
    return;
  end if;

  select * into c from public.local_checks where store_id = p_id and checked_at > now() - interval '14 days';
  if c.result = 'found' then raise exception '공개된 행정처분이 있어 소개할 수 없습니다.'; end if;
  if c.result is distinct from 'clear' and p_checked is not true then raise exception '행정처분 기록을 먼저 확인해 주세요.'; end if;
  if length(v_menu) > 40 then raise exception '대표 메뉴를 40자 안으로 적어 주세요.'; end if;
  if not exists (select 1 from public.licensed_stores where no = s.license_no) then raise exception '인허가 자료에서 영업 중인 곳으로 나오지 않습니다.'; end if;
  if not s.heritage and s.status <> 'shown' and (select picks from public.local_votes(p_id)) < 3 then raise exception '손님 3명이 추천한 뒤에 소개할 수 있습니다.'; end if;
  update public.local_stores set main_menu = v_menu where id = p_id;
  perform public.local_publish(p_id, case when c.result = 'clear' then (c.checked_at at time zone 'Asia/Seoul')::date else v_today end, 'local_show');
end;
$$;

-- 8. 권한
revoke all on function public.local_check_due(), public.local_check_queue(integer), public.local_suspicious(bigint),
  public.local_publish(bigint, date, text), public.save_local_check(bigint, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.local_check_queue(integer), public.save_local_check(bigint, text, jsonb) to service_role;

-- 9. 30분마다, 조회할 식당이 있을 때만 check-penalties를 부른다
select cron.schedule('penalty-check', '*/30 * * * *', $$
  select net.http_post(
    url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/check-penalties',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  )
  where exists (select 1 from public.local_check_due());
$$);

-- 모니터링 화면의 자동 작업 목록에 이름을 더한다. 나머지는 admin_auto_checks.sql과 같다
do $$
declare
  c_old constant text := $q$('monitor', '5분마다 서비스 점검'), $q$;
  v_def text := pg_get_functiondef('public.watch_items()'::regprocedure);
begin
  if strpos(v_def, c_old) = 0 then
    raise exception 'watch_items가 예상과 다릅니다. data_watch.sql과 비교해 주세요.';
  end if;
  execute replace(v_def, c_old, c_old || $q$('penalty-check', '추천 식당 행정처분 조회'), $q$);
end;
$$;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기: select cron.unschedule('penalty-check'); 를 먼저 실행한 뒤
--   local_picks.sql의 local_ready, admin_local, admin_decide_local과 admin_auto_checks.sql까지 적용한 watch_items를 create or replace로 다시 실행하고
--   drop function public.save_local_check(bigint, text, jsonb), public.local_publish(bigint, date, text), public.local_suspicious(bigint),
--     public.local_check_queue(integer), public.local_check_due();
--   drop table public.local_checks;
