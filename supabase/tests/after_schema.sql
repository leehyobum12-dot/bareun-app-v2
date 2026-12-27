-- schema.sql에 없는 것. 먼저, 수집 저장소가 만드는 표 가운데 앱의 SQL이 읽는 것
create table public.pipeline_candidates (
  key text primary key, status text, reason text, restaurant_id bigint, store_name text, certs text[], province text, sigungu text, emd text,
  road_name text, lot_num text, biz_type text, lat double precision, lng double precision, phone text, permit_no text, tour jsonb, built_at timestamptz
);
alter table public.pipeline_candidates enable row level security;
revoke all on public.pipeline_candidates from anon, authenticated;

-- Supabase의 기본 권한. 새 함수는 막지 않으면 비회원에게도 열린다 (schema.sql에는 설명으로만 적혀 있다)
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant select, update, usage on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to service_role;
