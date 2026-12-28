-- 목록 카드의 음식 그림 자리에 사장님이 소식에 올린 사진을 보여 준다. owner_feed.sql 다음에 한 번 실행한다. 앱보다 먼저여도 나중이어도 된다.
--
-- 사장님 소식이 열려 있을 때(app_switches의 feed)만, 손님에게 보이는 소식(live_store_news: 숨기지 않았고 60일 안)의 사진만 쓴다.
-- 그래서 신고로 가린 사진이나 스위치를 끈 뒤의 사진은 목록에도 나오지 않는다. 보관함은 그대로 비공개이고, 앱은 news_photos의
-- 기존 규칙(can_see_news_photo)으로 한 시간짜리 주소를 받는다. 관광공사 사진은 출처를 함께 적어야 해서 가게 상세에만 둔다.
begin;

create function public.store_covers()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(c.restaurant_id, c.photo), '{}')
    from (select distinct on (n.restaurant_id) n.restaurant_id, n.photos[1] as photo
            from public.live_store_news() n
           where public.is_switched_on('feed') and cardinality(n.photos) > 0
           order by n.restaurant_id, n.created_at desc) c;
$$;

revoke execute on function public.store_covers() from public, anon, authenticated;
grant execute on function public.store_covers() to anon, authenticated;

select public.accept_security();
commit;

notify pgrst, 'reload schema';

-- 되돌리기:
--   drop function public.store_covers();
--   select public.accept_security();
