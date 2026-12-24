-- 식당에 시·도(province), 시·군·구(sigungu)를 붙이고 지역별 식당 수를 알려 준다. concurrent_actions.sql 다음, 화면을 배포하기 전에 한 번 실행한다.
--
-- 전국으로 넓히면 식당 전체를 한 번에 받을 수 없어, 앱은 손님이 보는 시·군·구만 받는다.
-- 값은 정식 이름이다: '부산광역시' + '해운대구', '경기도' + '수원시 장안구', '세종특별자치시' + '세종특별자치시'.
-- '중구', '서구'처럼 여러 도시에 있는 이름이 있으므로 두 칸을 늘 함께 비교한다.
begin;

alter table public.restaurants add column province text, add column sigungu text;
comment on column public.restaurants.province is '시·도 정식 이름. 앱이 지역별로 식당을 받을 때 쓴다';
comment on column public.restaurants.sigungu is '시·군·구 정식 이름. 세종은 세종특별자치시. province와 함께 비교한다';

-- 1. 주소 앞부분에서 시·도와 시·군·구를 알아낸다. 주소 검색은 '서울', '경기'처럼 줄인 이름을 준다. 모르면 null
create function public.region_of_address(p_address text)
returns text[]
language sql
immutable
set search_path to ''
as $$
  select case
      when p.name = '세종특별자치시' then array[p.name, p.name]
      when w.words[2] ~ '^[가-힣]+(시|군|구)$' then array[p.name,
        w.words[2] || case when w.words[2] like '%시' and w.words[3] ~ '^[가-힣]+구$' then ' ' || w.words[3] else '' end]
    end
    from (select regexp_split_to_array(btrim(p_address), '\s+') as words) w
    join (values
      ('^서울', '서울특별시'), ('^부산', '부산광역시'), ('^대구', '대구광역시'), ('^인천', '인천광역시'),
      ('^(광주|전남|전라남도)', '전남광주통합특별시'), ('^대전', '대전광역시'), ('^울산', '울산광역시'),
      ('^세종', '세종특별자치시'), ('^경기', '경기도'), ('^강원', '강원특별자치도'),
      ('^(충북|충청북도)', '충청북도'), ('^(충남|충청남도)', '충청남도'), ('^(전북|전라북도)', '전북특별자치도'),
      ('^(경북|경상북도)', '경상북도'), ('^(경남|경상남도)', '경상남도'), ('^제주', '제주특별자치도')
    ) p(start, name) on w.words[1] ~ p.start
$$;

-- 2. 지금 있는 식당(모두 제주)을 채운다. region은 '서귀포시 성산읍'처럼 시 이름으로 시작한다
update public.restaurants
   set province = '제주특별자치도', sigungu = split_part(region, ' ', 1)
 where split_part(region, ' ', 1) in ('제주시', '서귀포시');

do $$
begin
  if exists (select 1 from public.restaurants where province is null or sigungu is null) then
    raise exception '지역을 채우지 못한 식당이 있습니다.';
  end if;
end $$;

-- 3. 가게를 등록하거나 주소를 고치면 저절로 맞춘다. 앱에서 온 값은 믿지 않고 늘 주소에서 다시 구한다
create function public.set_store_region()
returns trigger
language plpgsql
set search_path to ''
as $$
declare
  v_region text[];
begin
  if current_user not in ('authenticated', 'anon') then
    -- 수집한 식당을 넣을 때는 지역을 함께 준다. 준 값은 그대로 둔다
    if tg_op = 'INSERT' and new.province is not null and new.sigungu is not null then return new; end if;
    if tg_op = 'UPDATE' and (new.province, new.sigungu) is distinct from (old.province, old.sigungu) then return new; end if;
  end if;

  v_region := coalesce(public.region_of_address(new.road_name), public.region_of_address(new.lot_num));
  if v_region is not null then
    new.province := v_region[1];
    new.sigungu := v_region[2];
  elsif tg_op = 'UPDATE' then -- 주소에 시·도가 없으면 있던 지역을 지킨다
    new.province := old.province;
    new.sigungu := old.sigungu;
  else
    new.province := null;
    new.sigungu := null;
  end if;
  return new;
end; $$;

create trigger tr_set_store_region before insert or update of road_name, lot_num, province, sigungu on public.restaurants
  for each row execute function public.set_store_region();

-- 4. 한 시·군·구의 공개 식당을 번호 순으로 받는다
create index restaurants_region_idx on public.restaurants (province, sigungu, id) where is_verified and not is_closed;

-- 5. 비회원도 지역으로 고를 수 있게 한다
grant select (province, sigungu) on public.restaurants to anon;

-- 6. 지역별 공개 식당 수와 식당이 있는 범위. 앱은 이 범위로 내 위치와 가까운 시·군·구를 기기 안에서 고른다
create function public.store_regions()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'province', t.province, 'sigungu', t.sigungu, 'count', t.n,
      'south', t.south, 'north', t.north, 'west', t.west, 'east', t.east
    ) order by t.province, t.sigungu), '[]')
    from (
      select province, sigungu, count(*) as n,
             min(lat) as south, max(lat) as north, min(lng) as west, max(lng) as east
        from public.restaurants
       where is_verified and not is_closed and province is not null and sigungu is not null
       group by province, sigungu
    ) t
$$;

revoke execute on function public.region_of_address(text), public.set_store_region(), public.store_regions() from public, anon, authenticated;
grant execute on function public.region_of_address(text) to authenticated; -- 사장님이 저장할 때 방아쇠가 부른다
grant execute on function public.store_regions() to anon, authenticated;

commit;

-- 되돌리기 (화면을 먼저 이전 판으로 되돌린다):
--   drop function public.store_regions();
--   drop trigger tr_set_store_region on public.restaurants;
--   drop function public.set_store_region(), public.region_of_address(text);
--   drop index public.restaurants_region_idx;
--   alter table public.restaurants drop column province, drop column sigungu;
