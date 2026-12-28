-- 목록 카드에 '최근 3달 회원 ○명이 다녀갔어요'를 붙인다. friends.sql 다음에 한 번 실행한다. 앱보다 먼저여도 나중이어도 된다(없으면 줄을 비운다).
--
-- 회원이 누른 '다녀왔어요'(store_visits)를 사람 수로 센다. 같은 사람이 여러 번 와도 한 명이다.
-- 세 명이 안 되는 곳은 빼서 누가 다녀갔는지 짐작할 수 없게 하고, 숫자만 돌려준다.
begin;

create function public.store_visitors()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(v.restaurant_id, v.people), '{}')
    from (select restaurant_id, count(distinct user_id) as people
            from public.store_visits
           where visited_on >= (now() at time zone 'Asia/Seoul')::date - 90
           group by restaurant_id
          having count(distinct user_id) >= 3) v
    join public.restaurants r on r.id = v.restaurant_id and r.is_verified and not coalesce(r.is_closed, false);
$$;

revoke execute on function public.store_visitors() from public, anon, authenticated;
grant execute on function public.store_visitors() to anon, authenticated;

select public.accept_security();
commit;

notify pgrst, 'reload schema';

-- 되돌리기:
--   drop function public.store_visitors();
--   select public.accept_security();
