-- 관리자가 볼 근거를 미리 준비한다.
--   1. 사장님이 서류를 내면 10분 안에 국세청에 저절로 묻는다 (Edge Function check-business)
--   2. '문을 닫았어요' 신고에는 수집 자료(인허가 대조)와 국세청 기록을 붙여 보여 준다
-- 승인, 반려, 식당 숨김은 지금처럼 관리자가 정한다.
--
-- security_watch.sql 다음에, check-business 함수를 다시 배포한 뒤 한 번 실행한다.
-- 함수를 먼저 배포하지 않으면 예약 작업이 부를 때 401이 나고, 관리자가 누르는 조회는 그대로 된다.
begin;

-- 1. 저절로 물어본 때. 국세청이 답하지 않을 때 10분마다 같은 신청을 다시 묻지 않게 한다
alter table public.owner_checks add column nts_tried_at timestamptz;

-- 2. 국세청에 물을 차례가 된 신청
--    - 처음 낸 신청과 다시 낸 신청 (조회 기록이 신청보다 오래됨)
--    - '맞지 않음'은 새로 연 가게가 국세청에 나오기까지 1~2일 걸릴 수 있어, 낸 지 사흘 안에는 하루에 한 번 다시 묻는다
--    - 한 번 물은 뒤 1시간 안에는 다시 묻지 않는다
create function public.nts_due()
returns table (id uuid, seen_at timestamptz)
language sql
stable
security definer
set search_path to ''
as $$
  select v.id, v.updated_at
    from public.owner_verifications v
    join public.owner_checks c on c.verification_id = v.id
   where v.status = 'pending' and v.biz_reg_url is not null
     and c.owner_name is not null and c.opened_on is not null
     and (c.nts_tried_at is null or c.nts_tried_at < now() - interval '1 hour')
     and (c.nts_checked_at is null or c.nts_checked_at < v.updated_at
          or (c.nts_result = 'mismatch' and c.nts_checked_at < now() - interval '1 day' and v.updated_at > now() - interval '3 days'))
$$;

-- 서버 함수가 한 번에 가져갈 신청. 가져가면서 물어본 때를 적어, 둘이 동시에 불러도 같은 신청을 두 번 묻지 않는다
create function public.nts_queue(p_limit integer default 5)
returns table (id uuid, seen_at timestamptz)
language sql
security definer
set search_path to ''
as $$
  with picked as (
    select d.id, d.seen_at
      from public.nts_due() d
      join public.owner_checks c on c.verification_id = d.id
     order by d.seen_at
     limit least(greatest(p_limit, 1), 20)
       for update of c skip locked
  )
  update public.owner_checks c set nts_tried_at = now()
    from picked p
   where c.verification_id = p.id
  returning p.id, p.seen_at;
$$;
revoke all on function public.nts_due(), public.nts_queue(integer) from public, anon, authenticated;
grant execute on function public.nts_queue(integer) to service_role;

-- 3. '문을 닫았어요' 신고의 근거. 수집 저장소(python)가 인허가 자료와 견준 결과(pipeline_candidates)에서
--    이 식당이나 같은 건물의 같은 이름을 찾고, 사장님이 연결된 가게면 심사 때 국세청 답도 함께 준다
create function public.admin_closed_evidence(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  f public.feedback;
begin
  perform public.assert_admin();
  select * into f from public.feedback where id = p_id;
  if f.id is null or f.kind <> 'report' or f.reason <> 'closed' or f.restaurant_id is null then
    raise exception '식당 폐업 신고가 아닙니다.';
  end if;
  return (
    with r as (
      select s.*, regexp_match(s.road_name, '(\S+(?:로|길))\s*(?:지하\s*)?(\d+(?:-\d+)?)') as road
        from public.restaurants s where s.id = f.restaurant_id
    ),
    hits as (
      select distinct c.store_name, c.status, c.reason
        from r join public.pipeline_candidates c
          on c.restaurant_id = r.id
          or (c.province = r.province and coalesce(c.sigungu, c.province) = r.sigungu
              and strpos(c.key, '|' || r.road[1] || '|' || r.road[2] || '|') > 0
              and regexp_replace(lower(c.store_name), '[^0-9a-z가-힣]', '', 'g') = regexp_replace(lower(r.store_name), '[^0-9a-z가-힣]', '', 'g'))
       limit 5
    )
    select jsonb_build_object(
      'built_at', (select built_at from public.pipeline_candidates limit 1),
      'rows', coalesce((select jsonb_agg(jsonb_build_object('store_name', x.store_name, 'reason', x.reason,
                 'closed', coalesce(x.reason, '') like '%폐업%')) from hits x), '[]'),
      'owner', (select r.owner_id is not null from r),
      'nts', (select jsonb_build_object('result', k.nts_result, 'at', k.nts_checked_at)
                from public.owner_verifications v join public.owner_checks k on k.verification_id = v.id
               where v.restaurant_id = f.restaurant_id and v.status = 'approved' and k.nts_checked_at is not null
               order by k.nts_checked_at desc limit 1)
    )
  );
end;
$$;
revoke all on function public.admin_closed_evidence(bigint) from public, anon, authenticated;
grant execute on function public.admin_closed_evidence(bigint) to authenticated;

-- 4. 10분마다, 물을 신청이 있을 때만 check-business를 부른다
select cron.schedule('nts-check', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/check-business',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
    body := '{"queue": true}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.nts_due());
$$);

-- 5. 모니터링 화면의 자동 작업 목록에 이름을 더한다. 나머지는 data_watch.sql과 같다
do $$
declare
  c_old constant text := $q$('monitor', '5분마다 서비스 점검'), $q$;
  v_def text := pg_get_functiondef('public.watch_items()'::regprocedure);
begin
  if strpos(v_def, c_old) = 0 then
    raise exception 'watch_items가 예상과 다릅니다. data_watch.sql과 비교해 주세요.';
  end if;
  execute replace(v_def, c_old, c_old || $q$('nts-check', '사업자 정보 저절로 조회'), $q$);
end;
$$;

-- 일부러 연 기능(admin_closed_evidence)을 보안 자동 점검에 알린다
select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기: data_watch.sql의 watch_items를 create or replace로 다시 실행한 뒤
--   select cron.unschedule('nts-check');
--   drop function public.admin_closed_evidence(bigint), public.nts_queue(integer), public.nts_due();
--   alter table public.owner_checks drop column nts_tried_at;
