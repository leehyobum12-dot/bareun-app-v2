-- 밥 일기: 다녀온 기록에 느낌과 한 줄 메모를 더하고 달마다 읽는다.
-- stamp_goals.sql 다음에, 앱을 배포하기 전에 한 번 실행한다. 예전 앱은 새 칸을 읽지 않아 그대로 돈다.
--
-- 느낌과 메모는 회원 본인만 본다 (사장님, 관리자 화면, 통계에 내보내지 않는다).
-- 다녀온 기록과 같은 줄에 두어, 기록을 지우거나 탈퇴하면 함께 지워진다.
begin;

alter table public.store_visits
  add column feeling text check (feeling in ('again', 'fine', 'meh')),
  add column memo text check (char_length(memo) between 1 and 100);

-- 1. 한 달 일기. nth는 그 식당에 몇 번째 간 날인지, oldest는 가장 오래된 기록의 날짜
create function public.my_diary(p_month date default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select public.get_jwt_uid() as id, (now() at time zone 'Asia/Seoul')::date as today),
  span as (select date_trunc('month', coalesce(p_month, today)::timestamp)::date as first from me),
  mine as (
    select v.*, row_number() over (partition by v.restaurant_id order by v.visited_on) as nth
      from public.store_visits v where v.user_id = (select id from me)
  )
  select jsonb_build_object(
    'entries', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'on', v.visited_on, 'nth', v.nth, 'feeling', v.feeling, 'memo', v.memo,
                  'store', jsonb_build_object('id', r.id, 'store_name', r.store_name, 'main_menu', r.main_menu, 'biz_type', r.biz_type,
                    'si', r.si, 'region', r.region, 'road_name', r.road_name, 'lot_num', r.lot_num, 'emd', r.emd,
                    'shown', coalesce(r.is_verified, false) and not coalesce(r.is_closed, false)))
                  order by v.visited_on desc, v.id desc), '[]')
                  from mine v join public.restaurants r on r.id = v.restaurant_id
                 where v.visited_on >= (select first from span) and v.visited_on < (select first + interval '1 month' from span)),
    'oldest', (select min(visited_on) from mine),
    'today', (select today from me));
$$;

-- 2. 느낌과 메모 적기. 둘 다 비우면 지운다
create function public.write_diary(p_id bigint, p_feeling text, p_memo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_memo text := nullif(btrim(regexp_replace(coalesce(p_memo, ''), '\s+', ' ', 'g')), '');
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if char_length(v_memo) > 100 then raise exception '한 줄은 100자까지 적을 수 있어요.'; end if;
  if p_feeling not in ('again', 'fine', 'meh') then raise exception '느낌을 다시 골라 주세요.'; end if;
  update public.store_visits set feeling = p_feeling, memo = v_memo where id = p_id and user_id = v_uid;
  if not found then raise exception '기록을 찾을 수 없습니다.'; end if;
end;
$$;

-- 3. 권한
revoke all on function public.my_diary(date), public.write_diary(bigint, text, text) from public, anon, authenticated;
grant execute on function public.my_diary(date), public.write_diary(bigint, text, text) to authenticated;

commit;

-- 되돌리기 (적어 둔 느낌과 메모도 지워진다):
--   drop function public.my_diary(date), public.write_diary(bigint, text, text);
--   alter table public.store_visits drop column feeling, drop column memo;
