-- 동네 손맛 목록(local_list)이 비회원의 제한 시간 3초를 넘기지 않게 한다.
-- certified_store_of가 소개하는 식당마다 식당 표 전체(약 6만 8천 곳)를 훑어, 세 곳만 소개해도 3.7초가 걸렸다.
--
-- local_menu.sql 다음에 한 번 실행한다. 색인을 만드는 몇 초 동안 식당 정보 저장이 기다린다.
begin;
set local lock_timeout = '5s';

-- 식은 certified_store_of(local_picks.sql)의 것과 글자까지 같아야 쓰인다.
-- id를 함께 넣어야 한다. 이름만 넣으면 order by id 때문에 기본 키로 표 전체를 훑는 쪽을 고른다
create index restaurants_name_key_idx on public.restaurants (lower(regexp_replace(store_name, '\s', '', 'g')), id)
 where is_verified and not is_closed;

select public.accept_security();

commit;

analyze public.restaurants; -- 식으로 만든 색인은 통계가 있어야 골라 쓴다

-- 되돌리기: drop index public.restaurants_name_key_idx;
