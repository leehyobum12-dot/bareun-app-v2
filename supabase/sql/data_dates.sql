-- 손님 화면의 '공공 지정' 아래에 인증 명단을 언제 받았는지 적는다. friends.sql 다음에 한 번 실행한다. 앱보다 먼저여도 나중이어도 된다(없으면 날짜 줄을 비운다).
--
-- 인증 명단은 수집하는 PC가 일주일마다 새로 받는다(data_watch.sql의 watch_items와 같은 기준). 명단이 여럿이면 가장 오래된 날을 적어,
-- 손님에게 실제보다 새것처럼 보이지 않게 한다. 식당마다가 아니라 명단 전체의 날짜다.
begin;

create function public.data_dates()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'certs', (select (min(completed_at) at time zone 'Asia/Seoul')::date from public.pipeline_checkpoints
               where scope = 'nationwide' and source in ('safe_restaurant', 'food_safety', 'low_sodium'))
  )
$$;

revoke execute on function public.data_dates() from public, anon, authenticated;
grant execute on function public.data_dates() to anon, authenticated;

select public.accept_security();
commit;

notify pgrst, 'reload schema';

-- 되돌리기:
--   drop function public.data_dates();
--   select public.accept_security();
