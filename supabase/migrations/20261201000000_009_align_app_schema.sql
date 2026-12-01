-- ============================================================
-- 009_align_app_schema — 앱 스키마 기준 정렬 (비파괴)
-- 설계: docs/superpowers/specs/2026-12-01-schema-alignment-design.md
--
-- - 기존 테이블/행/컬럼을 지우지 않는다 (ADD / UPDATE / CREATE OR REPLACE 만)
-- - 008(전국 확장)의 확장 컬럼을 앱 컬럼 이름 체계로 흡수
-- - 사장님 자기승인 차단, 파이프라인 업서트 RPC, 지역 옵션 RPC, 취향 저장 테이블
-- ============================================================

-- ─────────────── 1. 컬럼 추가 ───────────────
alter table public.restaurants
  add column if not exists sigungu            text,
  add column if not exists dedup_key          text,
  add column if not exists data_source        text,
  add column if not exists quality_score      smallint default 0,
  add column if not exists created_at         timestamptz default now(),
  add column if not exists updated_at         timestamptz default now(),
  add column if not exists cuisine_tags       text[] default '{}',
  add column if not exists nutrient_tags      text[] default '{}',
  add column if not exists cooking_tags       text[] default '{}',
  add column if not exists regional_tags      text[] default '{}',
  add column if not exists allergen_tags      text[] default '{}',
  add column if not exists occasion_tags      text[] default '{}',
  add column if not exists menus              text[] default '{}',
  add column if not exists photos             jsonb  default '[]',
  add column if not exists business_hours     jsonb  default '{}',
  add column if not exists hygiene_grade      text,
  add column if not exists operational_status text   default 'operational',
  add column if not exists last_verified_at   timestamptz;

create unique index if not exists restaurants_dedup_key_uidx
  on public.restaurants (dedup_key) where dedup_key is not null;
create index if not exists restaurants_region3_idx on public.restaurants (si, sigungu, emd);
create index if not exists idx_restaurants_cuisine_tags  on public.restaurants using gin (cuisine_tags);
create index if not exists idx_restaurants_nutrient_tags on public.restaurants using gin (nutrient_tags);
create index if not exists idx_restaurants_cooking_tags  on public.restaurants using gin (cooking_tags);
create index if not exists idx_restaurants_regional_tags on public.restaurants using gin (regional_tags);
create index if not exists idx_restaurants_allergen_tags on public.restaurants using gin (allergen_tags);
create index if not exists idx_restaurants_occasion_tags on public.restaurants using gin (occasion_tags);

-- ─────────────── 2. 백필 ───────────────
-- 시도 약칭 → 정식명칭 (프론트 src/core/utils/address.js SIDO_OFFICIAL 과 동일)
create or replace function public.normalize_sido(p text)
returns text language sql immutable set search_path = public as $$
  select case btrim(coalesce(p, ''))
    when '서울' then '서울특별시' when '부산' then '부산광역시' when '대구' then '대구광역시'
    when '인천' then '인천광역시' when '광주' then '광주광역시' when '대전' then '대전광역시'
    when '울산' then '울산광역시' when '세종' then '세종특별자치시'
    when '경기' then '경기도' when '강원' then '강원특별자치도' when '강원도' then '강원특별자치도'
    when '충북' then '충청북도' when '충남' then '충청남도'
    when '전북' then '전북특별자치도' when '전라북도' then '전북특별자치도' when '전남' then '전라남도'
    when '경북' then '경상북도' when '경남' then '경상남도'
    when '제주' then '제주특별자치도' when '제주도' then '제주특별자치도'
    else nullif(btrim(coalesce(p, '')), '')
  end
$$;

-- 인증 문자열 정규화: '{a,b}' 배열 표기 제거, 구 별칭 → 표준 이름, 공백·중복 정리
create or replace function public.normalize_certs(p text)
returns text language sql immutable set search_path = public as $$
  select nullif(string_agg(c, ',' order by ord), '')
  from (
    select distinct on (c) c, ord
    from (
      select case btrim(x)
               when '나트륨줄이기' then '나트륨 줄이기 실천음식점'
               else btrim(x)
             end as c,
             ord
      from unnest(string_to_array(btrim(coalesce(p, ''), '{}'), ',')) with ordinality as t(x, ord)
    ) s
    where c <> ''
    order by c, ord
  ) d
$$;

update public.restaurants set sigungu = nullif(split_part(btrim(region), ' ', 1), '')
 where sigungu is null;
update public.restaurants set si = public.normalize_sido(split_part(btrim(coalesce(road_name, lot_num, '')), ' ', 1))
 where si is null or si = '';
update public.restaurants set certs = public.normalize_certs(certs)
 where certs is distinct from public.normalize_certs(certs);
update public.restaurants set created_at = coalesce(created_at, now()), updated_at = coalesce(updated_at, now())
 where created_at is null or updated_at is null;

-- ─────────────── 3. 트리거: updated_at, region ───────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end; $$;

drop trigger if exists tr_restaurants_updated_at on public.restaurants;
create trigger tr_restaurants_updated_at before update on public.restaurants
  for each row execute function public.set_updated_at();

create or replace function public.set_restaurant_region()
returns trigger language plpgsql set search_path = public as $$
begin
  new.region := nullif(btrim(coalesce(new.sigungu, '') || ' ' || coalesce(new.emd, '')), '');
  return new;
end; $$;

drop trigger if exists tr_restaurants_region on public.restaurants;
create trigger tr_restaurants_region before insert or update of sigungu, emd on public.restaurants
  for each row execute function public.set_restaurant_region();

-- ─────────────── 4. 보안: 시스템 컬럼 임의 변경 차단 ───────────────
-- SECURITY DEFINER RPC(claim/approve 등) 안에서는 current_user 가 함수 소유자(postgres)라 통과
create or replace function public.restrict_restaurant_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin()
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.is_verified   := old.is_verified;
    new.owner_id      := old.owner_id;
    new.dedup_key     := old.dedup_key;
    new.data_source   := old.data_source;
    new.quality_score := old.quality_score;
  end if;
  return new;
end; $$;

drop trigger if exists tr_restrict_restaurant_update on public.restaurants;
create trigger tr_restrict_restaurant_update before update on public.restaurants
  for each row execute function public.restrict_restaurant_update();

-- ─────────────── 5. get_nearby_restaurants (p_sigungu 추가) ───────────────
drop function if exists public.get_nearby_restaurants(double precision, double precision, integer, text, text, text, text[], text);

create or replace function public.get_nearby_restaurants(
  user_lat double precision,
  user_lng double precision,
  p_radius_meters integer default 3000,
  p_si text default null,
  p_sigungu text default null,
  p_emd text default null,
  p_biz text default null,
  p_avoid text[] default null,
  p_keyword text default null
) returns table (
  id bigint, store_name text, biz_type text, phone text, road_name text, lot_num text,
  si text, sigungu text, emd text, region text, lat double precision, lng double precision,
  main_menu text, menus text[], est_sodium_mg double precision, is_measurable boolean,
  certs text, naver_url text, business_days text[], open_time time, close_time time, closed_days text,
  avoid_tags text[], photos jsonb, quality_score smallint, distance_meters double precision
)
language plpgsql stable set search_path = public as $$
begin
  return query
  select r.id, r.store_name, r.biz_type, r.phone, r.road_name, r.lot_num,
         r.si, r.sigungu, r.emd, r.region, r.lat, r.lng,
         r.main_menu, r.menus, r.est_sodium_mg, r.is_measurable,
         r.certs, r.naver_url, r.business_days, r.open_time, r.close_time, r.closed_days,
         r.avoid_tags, r.photos, r.quality_score,
         st_distance(r.geog, st_setsrid(st_makepoint(user_lng, user_lat), 4326)::geography) as dist
  from public.restaurants r
  where r.is_verified = true and r.is_closed = false and r.geog is not null
    and st_dwithin(r.geog, st_setsrid(st_makepoint(user_lng, user_lat), 4326)::geography, p_radius_meters)
    and (p_si is null or r.si = p_si)
    and (p_sigungu is null or r.sigungu = p_sigungu)
    and (p_emd is null or r.emd = p_emd)
    and (p_biz is null or r.biz_type like '%' || p_biz || '%')
    and (p_avoid is null or r.avoid_tags is null or not (r.avoid_tags && p_avoid))
    and (p_keyword is null or r.store_name ilike '%' || p_keyword || '%'
         or r.main_menu ilike '%' || p_keyword || '%'
         or exists (select 1 from unnest(r.menus) m where m ilike '%' || p_keyword || '%'))
  order by dist asc;
end; $$;

revoke all on function public.get_nearby_restaurants(double precision, double precision, integer, text, text, text, text, text[], text) from public, anon;
grant execute on function public.get_nearby_restaurants(double precision, double precision, integer, text, text, text, text, text[], text) to authenticated;

-- ─────────────── 6. list_region_options ───────────────
create or replace function public.list_region_options()
returns table (si text, sigungu text, emd text, cnt bigint)
language sql stable security invoker set search_path = public as $$
  select r.si, r.sigungu, r.emd, count(*)::bigint
  from public.restaurants r
  where r.is_verified = true and r.is_closed = false
  group by r.si, r.sigungu, r.emd
$$;

revoke all on function public.list_region_options() from public, anon;
grant execute on function public.list_region_options() to authenticated;

-- ─────────────── 7. bulk_upsert_restaurants (파이프라인 전용) ───────────────
create or replace function public.normalize_store_name(p text)
returns text language sql immutable set search_path = public as $$
  select lower(regexp_replace(coalesce(p, ''), '\s+|\([^)]*\)', '', 'g'))
$$;

-- 도로명 비교용: 괄호 참고항목 제거, 공백 1칸으로, 앞뒤 공백 제거
create or replace function public.normalize_road(p text)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(regexp_replace(coalesce(p, ''), '\([^)]*\)', '', 'g'), '\s+', ' ', 'g'))
$$;

-- 키 없는 기존 행 매칭용 인덱스 (전국 적재 시 전체 스캔 방지)
create index if not exists restaurants_unkeyed_road_idx
  on public.restaurants (public.normalize_road(road_name)) where dedup_key is null;

-- 빈 배열 → NULL (업서트 시 "값 없음"이 기존 값을 지우지 않게)
create or replace function public.nonempty(a text[])
returns text[] language sql immutable set search_path = public as $$
  select case when cardinality(a) > 0 then a end
$$;

create or replace function public.bulk_upsert_restaurants(payload jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  rec record;
  v_id bigint;
  v_owner uuid;
  v_n integer := 0;
begin
  for rec in
    select * from jsonb_to_recordset(payload) as x(
      dedup_key text, data_source text, quality_score smallint,
      store_name text, si text, sigungu text, emd text, road_name text, lot_num text,
      lat double precision, lng double precision, phone text, biz_type text, certs text,
      main_menu text, menus text[],
      cuisine_tags text[], nutrient_tags text[], cooking_tags text[], ingredient_tags text[],
      regional_tags text[], allergen_tags text[], occasion_tags text[], avoid_tags text[],
      hygiene_grade text, operational_status text, business_hours jsonb, photos jsonb
    )
  loop
    continue when rec.dedup_key is null or rec.store_name is null;

    -- ① dedup_key 일치
    select r.id, r.owner_id into v_id, v_owner from public.restaurants r where r.dedup_key = rec.dedup_key;

    -- ② 키 없는 기존 행: 정규화 이름 + 도로명 일치 → 키 부여
    if v_id is null then
      select r.id, r.owner_id into v_id, v_owner
        from public.restaurants r
       where r.dedup_key is null
         and public.normalize_road(r.road_name) = public.normalize_road(rec.road_name)
         and public.normalize_store_name(r.store_name) = public.normalize_store_name(rec.store_name)
       order by r.id limit 1;
      if v_id is not null then
        update public.restaurants set dedup_key = rec.dedup_key where id = v_id;
      end if;
    end if;

    if v_id is null then
      -- ③ 신규
      insert into public.restaurants (
        dedup_key, data_source, quality_score, store_name, si, sigungu, emd, road_name, lot_num,
        lat, lng, phone, biz_type, certs, main_menu, menus,
        cuisine_tags, nutrient_tags, cooking_tags, ingredient_tags, regional_tags, allergen_tags, occasion_tags, avoid_tags,
        hygiene_grade, operational_status, business_hours, photos,
        is_verified, is_closed, last_verified_at
      ) values (
        rec.dedup_key, rec.data_source, coalesce(rec.quality_score, 0), rec.store_name,
        public.normalize_sido(rec.si), rec.sigungu, rec.emd, rec.road_name, rec.lot_num,
        rec.lat, rec.lng, rec.phone, rec.biz_type, public.normalize_certs(rec.certs), rec.main_menu, coalesce(rec.menus, '{}'),
        coalesce(rec.cuisine_tags, '{}'), coalesce(rec.nutrient_tags, '{}'), coalesce(rec.cooking_tags, '{}'),
        coalesce(rec.ingredient_tags, '{}'), coalesce(rec.regional_tags, '{}'), coalesce(rec.allergen_tags, '{}'),
        coalesce(rec.occasion_tags, '{}'), coalesce(rec.avoid_tags, '{}'),
        rec.hygiene_grade, coalesce(rec.operational_status, 'operational'),
        coalesce(rec.business_hours, '{}'), coalesce(rec.photos, '[]'),
        true, coalesce(rec.operational_status, 'operational') = 'permanently_closed', now()
      );
    else
      -- 공공데이터 필드 갱신 (사장님 연동 가게는 사장님 관리 필드 보존)
      -- 빈 배열/빈 jsonb 는 "정보 없음" → 기존 값 유지 (avoid_tags 가 지워지면 건강 필터가 무력화됨)
      update public.restaurants r set
        store_name         = coalesce(rec.store_name, r.store_name),
        si                 = coalesce(public.normalize_sido(rec.si), r.si),
        sigungu            = coalesce(rec.sigungu, r.sigungu),
        emd                = coalesce(rec.emd, r.emd),
        road_name          = coalesce(rec.road_name, r.road_name),
        lot_num            = coalesce(rec.lot_num, r.lot_num),
        lat                = coalesce(rec.lat, r.lat),
        lng                = coalesce(rec.lng, r.lng),
        biz_type           = coalesce(rec.biz_type, r.biz_type),
        certs              = public.normalize_certs(concat_ws(',', r.certs, rec.certs)),
        data_source        = coalesce(rec.data_source, r.data_source),
        quality_score      = coalesce(rec.quality_score, r.quality_score),
        cuisine_tags       = coalesce(public.nonempty(rec.cuisine_tags), r.cuisine_tags),
        nutrient_tags      = coalesce(public.nonempty(rec.nutrient_tags), r.nutrient_tags),
        cooking_tags       = coalesce(public.nonempty(rec.cooking_tags), r.cooking_tags),
        ingredient_tags    = coalesce(public.nonempty(rec.ingredient_tags), r.ingredient_tags),
        regional_tags      = coalesce(public.nonempty(rec.regional_tags), r.regional_tags),
        allergen_tags      = coalesce(public.nonempty(rec.allergen_tags), r.allergen_tags),
        occasion_tags      = coalesce(public.nonempty(rec.occasion_tags), r.occasion_tags),
        menus              = coalesce(public.nonempty(rec.menus), r.menus),
        photos             = coalesce(nullif(rec.photos, '[]'::jsonb), r.photos),
        business_hours     = coalesce(nullif(rec.business_hours, '{}'::jsonb), r.business_hours),
        hygiene_grade      = coalesce(rec.hygiene_grade, r.hygiene_grade),
        operational_status = coalesce(rec.operational_status, r.operational_status),
        -- 폐업 신호는 사장님 없는 행에만 반영, 자동 재개업은 하지 않음
        is_closed  = case when v_owner is null and rec.operational_status = 'permanently_closed'
                          then true else r.is_closed end,
        last_verified_at   = now(),
        phone      = case when v_owner is null then coalesce(rec.phone, r.phone) else r.phone end,
        main_menu  = case when v_owner is null then coalesce(rec.main_menu, r.main_menu) else r.main_menu end,
        avoid_tags = case when v_owner is null then coalesce(public.nonempty(rec.avoid_tags), r.avoid_tags)
                          else r.avoid_tags end
      where r.id = v_id;
    end if;

    v_n := v_n + 1;
  end loop;
  return v_n;
end; $$;

revoke all on function public.bulk_upsert_restaurants(jsonb) from public, anon, authenticated;
grant execute on function public.bulk_upsert_restaurants(jsonb) to service_role;

-- ─────────────── 8. 취향 저장 (taste-preference 설계 §4.1) ───────────────
create table if not exists public.user_preferences (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  liked_tags text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.user_tag_signals (
  user_id    uuid not null references auth.users(id) on delete cascade,
  tag        text not null,
  weight     real not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, tag)
);

create table if not exists public.taste_view_log (
  user_id       uuid   not null references auth.users(id) on delete cascade,
  restaurant_id bigint not null references public.restaurants(id) on delete cascade,
  viewed_on     date   not null default current_date,
  primary key (user_id, restaurant_id, viewed_on)
);

alter table public.user_preferences enable row level security;
alter table public.user_tag_signals enable row level security;
alter table public.taste_view_log   enable row level security;

drop policy if exists user_preferences_own on public.user_preferences;
create policy user_preferences_own on public.user_preferences
  for all using (public.get_jwt_uid() = user_id) with check (public.get_jwt_uid() = user_id);
drop policy if exists user_tag_signals_select_own on public.user_tag_signals;
create policy user_tag_signals_select_own on public.user_tag_signals
  for select using (public.get_jwt_uid() = user_id);
drop policy if exists user_tag_signals_delete_own on public.user_tag_signals;
create policy user_tag_signals_delete_own on public.user_tag_signals
  for delete using (public.get_jwt_uid() = user_id);   -- "배운 취향 초기화"

create or replace function public.record_taste_signal(p_restaurant_id bigint, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_w real;
  v_tags text[];
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  v_w := case p_kind when 'favorite' then 3 when 'unfavorite' then -3 when 'view' then 1 end;
  if v_w is null then raise exception '허용되지 않는 신호입니다: %', p_kind; end if;

  if p_kind = 'view' then
    insert into public.taste_view_log (user_id, restaurant_id) values (v_uid, p_restaurant_id)
    on conflict do nothing;
    if not found then return; end if;   -- 같은 날 같은 식당 상세보기는 1회만
  end if;

  select array(select distinct t from unnest(
           coalesce(r.cuisine_tags, '{}') || coalesce(r.cooking_tags, '{}') || coalesce(r.ingredient_tags, '{}')
           || coalesce(r.regional_tags, '{}') || coalesce(r.occasion_tags, '{}')) t)
    into v_tags
    from public.restaurants r where r.id = p_restaurant_id;
  if v_tags is null or array_length(v_tags, 1) is null then return; end if;

  insert into public.user_tag_signals as s (user_id, tag, weight, updated_at)
  select v_uid, t, v_w, now() from unnest(v_tags) t
  on conflict (user_id, tag) do update
    set weight = s.weight + excluded.weight, updated_at = now();
end; $$;

revoke all on function public.record_taste_signal(bigint, text) from public, anon;
grant execute on function public.record_taste_signal(bigint, text) to authenticated;

-- ─────────────── 9. advisor 정리: 트리거 전용 함수 RPC 노출 회수 ───────────────
revoke execute on function public.handle_new_user()                  from public, anon, authenticated;
revoke execute on function public.protect_privilege_change()         from public, anon, authenticated;
revoke execute on function public.auto_create_verification_request() from public, anon, authenticated;
