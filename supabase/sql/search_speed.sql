-- 식당 표를 통째로 읽던 전국 검색과 지역별 식당 수 세기를 필요한 만큼만 읽게 한다.
-- friend_log.sql 다음에 한 번 실행한다. 앱이 search_stores를 부르므로 앱보다 먼저 실행한다. 먼저 실행해도 지금 앱은 그대로 돈다.
-- 색인을 만드는 동안(운영에서 1분 안쪽으로 어림) 식당 정보를 저장하는 요청은 기다린다. 보는 것은 막히지 않는다.
--
-- 식당 표(2026-12 기준 46MB)는 DB 메모리보다 먼저 밀려나, 통째로 읽으면 4.5초가 걸린다. 지역 안에서 찾을 때는 그 지역만 읽어 괜찮지만,
-- 전국에서 드문 말을 찾으면 표를 끝까지 읽어 비회원의 제한 시간 3초를 넘긴다(2027-01-03에 2.1초와 12.6초로 잼).
begin;
set local lock_timeout = '5s';

-- 1. 두 글자씩 자른 조각으로 찾는 색인. '흑염소탕'은 '흑염', '염소', '소탕'이 모두 있는 식당만 읽으면 된다.
-- 세 글자씩 자르는 pg_trgm은 '국밥', '육회' 같은 두 글자 말을 찾지 못해 쓰지 않는다
create function public.search_grams(variadic p_texts text[])
returns text[]
language sql
immutable
parallel safe
cost 2000 -- 한 곳에 0.03밀리초쯤 걸린다. 싸다고 여기면 색인을 두고 식당마다 계산한다
set search_path to ''
as $$
  select array(
    select substr(word, i, 2)
      from regexp_split_to_table(lower(left(array_to_string(p_texts, E'\n'), 2000)), '\s+') word, generate_series(1, length(word) - 1) i)
$$;
revoke all on function public.search_grams(text[]) from public, anon, authenticated, service_role;
-- 식당을 저장하는 사람의 권한으로 색인 값을 계산한다
grant execute on function public.search_grams(text[]) to authenticated, service_role;

create index restaurants_search_idx on public.restaurants
  using gin (public.search_grams(store_name, main_menu, biz_type, certs, road_name, lot_num)) with (fastupdate = off)
  where is_verified and not is_closed;

-- 2. 전국 검색. 줄 단위 보호(RLS)가 걸린 표를 바로 읽으면 이 색인을 쓸 수 없어 함수로 연다.
-- 공개된 식당의 공개 컬럼(src/domains/restaurant/constants.js의 RESTAURANT_PUBLIC_COLUMNS)만 준다.
-- p_words: [["돈까스", "돈가스"], ["제주"]]. 묶음마다 하나는 들어 있어야 한다. 찾는 칸은 앱의 lib/search.js와 같다
create function public.search_stores(
  p_words jsonb, p_food text[] default null, p_kind text[] default null, p_cert text[] default null, p_avoid text[] default null,
  p_offset integer default 0, p_limit integer default 20)
returns table (
  id bigint, store_name text, biz_type text, food_kind text, store_kind text, phone text, road_name text, lot_num text, province text, sigungu text, si text, emd text,
  lat double precision, lng double precision, main_menu text, est_sodium_mg double precision, is_measurable boolean, certs text, avoid_tags text[], naver_url text,
  business_days text[], open_time time, close_time time, closed_days text)
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  c_grams constant text := 'public.search_grams(r.store_name, r.main_menu, r.biz_type, r.certs, r.road_name, r.lot_num)';
  v_group jsonb;
  v_word text;
  v_like text;
  v_any text[];
  v_all text := '';
begin
  if jsonb_typeof(p_words) is distinct from 'array' or jsonb_array_length(p_words) not between 1 and 5 or length(p_words::text) > 1000 then
    raise exception '검색어를 확인해 주세요.';
  end if;

  for v_group in select value from jsonb_array_elements(p_words) loop
    v_any := '{}';
    for v_word in select value from jsonb_array_elements_text(v_group) where value ~ '^\S+$' limit 4 loop
      v_like := '%' || regexp_replace(v_word, '([\\%_])', '\\\1', 'g') || '%';
      v_any := v_any || case length(v_word)
        when 1 then format('(r.store_name ilike %1$L or r.main_menu ilike %1$L)', v_like)
        when 2 then format('%s @> %L', c_grams, public.search_grams(v_word))
        -- 조각이 모두 있어도 이어져 있지 않을 수 있어 낱말을 다시 본다. case로 감싸야 DB가 결과를 너무 적게 어림하지 않는다
        else format('(%1$s @> %2$L and case when r.store_name ilike %3$L or r.main_menu ilike %3$L or r.biz_type ilike %3$L or r.certs ilike %3$L or r.road_name ilike %3$L or r.lot_num ilike %3$L then true else false end)',
                    c_grams, public.search_grams(v_word), v_like)
      end;
    end loop;
    if cardinality(v_any) = 0 then raise exception '검색어를 확인해 주세요.'; end if;
    v_all := v_all || ' and (' || array_to_string(v_any, ' or ') || ')';
  end loop;

  return query execute
    'select r.id, r.store_name, r.biz_type, r.food_kind, r.store_kind, r.phone, r.road_name, r.lot_num, r.province, r.sigungu, r.si, r.emd,
            r.lat, r.lng, r.main_menu, r.est_sodium_mg, r.is_measurable, r.certs, r.avoid_tags, r.naver_url,
            r.business_days, r.open_time, r.close_time, r.closed_days
       from public.restaurants r
      where r.is_verified and not r.is_closed' || v_all || '
        and ($1 is null or r.food_kind = any ($1))
        and ($2 is null or r.store_kind = any ($2))
        and ($3 is null or exists (select 1 from unnest($3) c where strpos(r.certs, c) > 0))
        and ($4 is null or r.avoid_tags is null or not r.avoid_tags && $4)
      order by r.id offset $5 limit $6'
    using p_food, p_kind, p_cert, p_avoid, greatest(p_offset, 0), least(greatest(p_limit, 1), 1000);
end;
$$;
revoke all on function public.search_stores(jsonb, text[], text[], text[], text[], integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.search_stores(jsonb, text[], text[], text[], text[], integer, integer) to anon, authenticated;

-- 3. 지역별 식당 수는 식당이 달라졌을 때만 다시 센다. 10분마다 표를 통째로 읽어 DB가 하는 일의 3분의 2를 차지했다.
-- 바로 다시 세는 refresh_regions(region_cache.sql)는 그대로 둔다
alter table public.region_cache add column changes bigint, add column counted_at timestamptz;
create function public.refresh_changed_regions()
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  -- 지금까지 넣고 고치고 지운 줄 수. 세기 전에 읽어, 세는 동안 달라진 것은 다음번에 다시 센다
  v_changes bigint := (select n_tup_ins + n_tup_upd + n_tup_del from pg_catalog.pg_stat_all_tables where relid = 'public.restaurants'::regclass);
begin
  if exists (select 1 from public.region_cache where changes = v_changes and counted_at > now() - interval '1 day') then return; end if;
  perform public.refresh_regions();
  update public.region_cache set changes = v_changes, counted_at = now();
end;
$$;
revoke all on function public.refresh_changed_regions() from public, anon, authenticated, service_role;
select cron.schedule('region-counts', '*/10 * * * *', 'select public.refresh_changed_regions()');

select public.accept_security();

commit;

analyze public.restaurants; -- 식으로 만든 색인은 통계가 있어야 골라 쓴다
notify pgrst, 'reload schema';

-- 되돌리기: 앱을 먼저 되돌린 뒤 실행한다.
--   select cron.schedule('region-counts', '*/10 * * * *', 'select public.refresh_regions()');
--   drop function public.refresh_changed_regions(), public.search_stores(jsonb, text[], text[], text[], text[], integer, integer);
--   alter table public.region_cache drop column changes, drop column counted_at;
--   drop index public.restaurants_search_idx;
--   drop function public.search_grams(text[]);
