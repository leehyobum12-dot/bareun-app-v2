-- 2026년 12월 23일 운영 DB의 구조. 권한 시험의 바탕이고 데이터는 없다. 직접 고치지 않는다 (README.md의 "권한 자동 시험")
create extension if not exists pg_cron with schema pg_catalog;


create extension if not exists pgcrypto with schema extensions;

create extension if not exists postgis with schema public;

create extension if not exists "uuid-ossp" with schema extensions;

create extension if not exists vector with schema public;

create schema if not exists api_guard;

create table public.admin_log (
  id bigint generated always as identity not null,
  at timestamp with time zone default now() not null,
  admin_id uuid,
  action text not null,
  target_id bigint,
  title text not null,
  before jsonb,
  after jsonb,
  note text,
  undone_at timestamp with time zone
);

create table public.ai_chat_consents (
  user_id uuid default auth.uid() not null,
  agreed_at timestamp with time zone default now() not null
);

create table public.ai_chat_usage (
  day date not null,
  user_id uuid not null,
  used integer default 0 not null
);

create table public.ai_chat_usage_total (
  day date not null,
  used integer default 0 not null,
  failed integer default 0 not null,
  daily_limit integer
);

create table public.api_cache (
  namespace text not null,
  cache_key text not null,
  value jsonb,
  expires_at timestamp with time zone not null
);

create table public.api_quota (
  provider text not null,
  quota_date date not null,
  used integer not null
);

create table public.api_usage (
  day date not null,
  name text not null,
  user_id uuid not null,
  used integer default 0 not null
);

create table public.app_problems (
  hour timestamp with time zone not null,
  key text not null,
  kind text not null,
  screen text not null,
  message text not null,
  place text not null,
  release text not null,
  uses integer default 0 not null,
  last_at timestamp with time zone default now() not null
);

create table public.app_speed (
  day date not null,
  bucket smallint not null,
  uses integer default 0 not null
);

create table public.app_switches (
  name text not null,
  enabled boolean default true not null,
  message text default ''::text not null
);

create table public.device_tokens (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  token text not null,
  platform text not null,
  keys jsonb,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.external_daily (
  metric text not null,
  day date not null,
  value numeric not null
);

create table public.feedback (
  id bigint generated always as identity not null,
  kind text not null,
  restaurant_id bigint,
  user_id uuid,
  reason text not null,
  body text default ''::text not null,
  contact text,
  status text default 'open'::text not null,
  reply text,
  created_at timestamp with time zone default now() not null,
  handled_at timestamp with time zone
);

create table public.info_keepers (
  user_id uuid not null,
  earned_at timestamp with time zone default now() not null
);

create table public.licensed_stores (
  no text not null,
  store_name text not null,
  biz_type text,
  road_name text,
  lot_num text,
  si text not null,
  emd text,
  licensed_on date not null,
  lat double precision,
  lng double precision,
  as_of date not null
);

create table public.local_doubts (
  store_id bigint not null,
  user_id uuid not null,
  created_at timestamp with time zone default now() not null
);

create table public.local_pick_usage (
  user_id uuid not null,
  day date not null,
  used integer not null
);

create table public.local_picks (
  id bigint generated always as identity not null,
  store_id bigint not null,
  user_id uuid not null,
  tags text[] not null,
  line text not null,
  hidden boolean default false not null,
  created_at timestamp with time zone default now() not null
);

create table public.local_stores (
  id bigint generated always as identity not null,
  license_no text not null,
  store_name text not null,
  main_menu text,
  heritage boolean default false not null,
  status text default 'waiting'::text not null,
  penalty_checked_on date,
  decided_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);

create table public.market_prices (
  item text not null,
  variety text not null,
  day date not null,
  price integer not null
);

create table public.menu_notes (
  id uuid not null,
  restaurant_id bigint not null,
  owner_id uuid not null,
  name text not null,
  price integer,
  servings integer not null,
  extra integer not null,
  items jsonb not null,
  memo text not null,
  updated_at timestamp with time zone default now() not null
);

create table public.monitor_checks (
  at timestamp with time zone default now() not null,
  target text not null,
  ok boolean not null,
  ms integer not null
);

create table public.monitor_incidents (
  id bigint generated always as identity not null,
  kind text not null,
  started_at timestamp with time zone default now() not null,
  ended_at timestamp with time zone
);

create table public.monitor_samples (
  at timestamp with time zone default now() not null,
  chat_used integer not null,
  chat_failed integer not null,
  chat_limit integer,
  db_bytes bigint not null,
  file_bytes bigint not null
);

create table public.notices (
  id bigint generated always as identity not null,
  body text not null,
  tone text not null,
  starts_at timestamp with time zone default now() not null,
  ends_at timestamp with time zone not null,
  created_at timestamp with time zone default now() not null
);

create table public.notifications (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  title text not null,
  body text not null,
  deeplink text,
  is_read boolean default false,
  created_at timestamp with time zone default now()
);

create table public.owner_dates (
  id uuid not null,
  restaurant_id bigint not null,
  owner_id uuid not null,
  kind text not null,
  title text not null,
  due date not null,
  every_months integer,
  told integer
);

create table public.owner_verifications (
  id uuid default gen_random_uuid() not null,
  restaurant_id bigint,
  owner_id uuid,
  biz_reg_number text not null,
  biz_reg_url text,
  cert_paths jsonb default '{"low_sodium": null, "food_safety": null, "safe_restaurant": null, "model_restaurant": null}'::jsonb,
  reject_reason text,
  status text default 'pending'::text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  requested_info jsonb
);

create table public.pipeline_checkpoints (
  scope text not null,
  source text not null,
  record_count integer not null,
  completed_at timestamp with time zone default now() not null
);

create table public.pipeline_raw_batches (
  source text not null,
  scope text not null,
  batch_id text not null,
  part_count integer default 0 not null,
  row_count bigint default 0 not null,
  complete boolean default false not null,
  created_at timestamp with time zone default now() not null
);

create table public.pipeline_seen_ids (
  source text not null,
  external_id bigint not null,
  first_seen_at timestamp with time zone default now() not null
);

create table public.profiles (
  id uuid not null,
  email text,
  nickname text,
  provider text,
  user_type text default 'member'::text not null,
  onboarding_completed boolean default false,
  terms_agreed boolean default false,
  location_agreed boolean default false,
  privacy_agreed boolean default false,
  disclaimer_agreed boolean default false,
  agreed_version text default 'v2.0'::text,
  agreed_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.restaurants (
  id bigint generated always as identity not null,
  store_name text,
  si text,
  emd text,
  region text,
  road_name text,
  lot_num text,
  main_menu text,
  low_sodium_menu text,
  biz_type text,
  lat double precision,
  lng double precision,
  geog geography(Point,4326),
  certs text,
  avoid_tags text[] default ARRAY[]::text[],
  naver_url text,
  mapped_food_code text,
  ingredient_tags text[],
  est_sodium_mg double precision,
  confidence_score double precision,
  is_measurable boolean default false,
  owner_id uuid,
  phone text,
  business_days text[],
  open_time time without time zone,
  close_time time without time zone,
  closed_days text,
  is_verified boolean default false,
  is_closed boolean default false
);

create table public.review_log (
  id bigint generated always as identity not null,
  decided_at timestamp with time zone default now() not null,
  status text not null,
  waited_seconds integer not null
);

create table public.saved_stores (
  user_id uuid not null,
  restaurant_id bigint not null,
  saved_at timestamp with time zone default now() not null,
  seen jsonb not null
);

create table public.standard_food_db (
  food_code text not null,
  food_name text not null,
  sodium_mg double precision,
  phosphorus_mg double precision,
  potassium_mg double precision,
  protein_g double precision,
  sugars_g double precision,
  serving_size_g double precision,
  food_embedding vector(1536)
);

create table public.store_news (
  id uuid not null,
  restaurant_id bigint not null,
  owner_id uuid not null,
  body text not null,
  hidden boolean default false not null,
  created_at timestamp with time zone default now() not null
);

create table public.store_today (
  restaurant_id bigint not null,
  owner_id uuid not null,
  status text not null,
  from_day date not null,
  to_day date not null,
  note text,
  updated_at timestamp with time zone default now() not null
);

create table public.store_visits (
  id bigint generated always as identity not null,
  user_id uuid not null,
  restaurant_id bigint not null,
  visited_on date not null
);

create table public.supply_orders (
  id uuid not null,
  restaurant_id bigint not null,
  owner_id uuid not null,
  ordered_on date not null,
  items jsonb not null,
  updated_at timestamp with time zone default now() not null
);

create table public.usage_actions (
  visit_id uuid not null,
  action text not null,
  uses integer default 0 not null
);

create table public.usage_reasons (
  day date not null,
  kind text not null,
  reason text not null,
  uses integer default 0 not null
);

create table public.usage_screens (
  visit_id uuid not null,
  screen text not null,
  views integer default 0 not null,
  seconds integer default 0 not null
);

create table public.usage_store_views (
  day date not null,
  store_id bigint not null,
  views integer default 0 not null
);

create table public.usage_visits (
  id uuid not null,
  visitor_id uuid not null,
  started_at timestamp with time zone default now() not null,
  last_seen_at timestamp with time zone default now() not null,
  source text not null,
  device text not null,
  installed boolean default false not null,
  is_member boolean default false not null,
  views integer default 0 not null,
  seconds integer default 0 not null
);

create table public.user_health (
  id uuid not null,
  diseases text[],
  stages jsonb,
  health_data_agreed boolean default false,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

alter table public.admin_log add constraint admin_log_pkey PRIMARY KEY (id);

alter table public.ai_chat_consents add constraint ai_chat_consents_pkey PRIMARY KEY (user_id);

alter table public.ai_chat_usage_total add constraint ai_chat_usage_total_pkey PRIMARY KEY (day);

alter table public.ai_chat_usage add constraint ai_chat_usage_pkey PRIMARY KEY (user_id, day);

alter table public.api_cache add constraint api_cache_pkey PRIMARY KEY (namespace, cache_key);

alter table public.api_quota add constraint api_quota_pkey PRIMARY KEY (provider, quota_date);

alter table public.api_usage add constraint api_usage_pkey PRIMARY KEY (day, name, user_id);

alter table public.app_problems add constraint app_problems_pkey PRIMARY KEY (hour, key);

alter table public.app_speed add constraint app_speed_bucket_check CHECK (((bucket >= 1) AND (bucket <= 4)));

alter table public.app_speed add constraint app_speed_pkey PRIMARY KEY (day, bucket);

alter table public.app_switches add constraint app_switches_pkey PRIMARY KEY (name);

alter table public.device_tokens add constraint device_tokens_pkey PRIMARY KEY (id);

alter table public.device_tokens add constraint device_tokens_platform_check CHECK ((platform = ANY (ARRAY['web'::text, 'android'::text, 'ios'::text])));

alter table public.device_tokens add constraint device_tokens_user_id_token_platform_key UNIQUE (user_id, token, platform);

alter table public.device_tokens add constraint device_tokens_web_endpoint CHECK (((length(token) <= 2000) AND (length((keys)::text) <= 1000) AND ((platform <> 'web'::text) OR (token ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'::text))));

alter table public.external_daily add constraint external_daily_metric_check CHECK ((metric = ANY (ARRAY['inquiry_open'::text, 'inquiry_done'::text, 'meta_spend'::text])));

alter table public.external_daily add constraint external_daily_pkey PRIMARY KEY (metric, day);

alter table public.external_daily add constraint external_daily_value_check CHECK ((value >= (0)::numeric));

alter table public.feedback add constraint feedback_check CHECK (((kind <> 'report'::text) OR (restaurant_id IS NOT NULL)));

alter table public.feedback add constraint feedback_check1 CHECK (((kind = 'inquiry'::text) <= (user_id IS NOT NULL)));

alter table public.feedback add constraint feedback_check2 CHECK (((kind = 'rights'::text) = (contact IS NOT NULL)));

alter table public.feedback add constraint feedback_kind_check CHECK ((kind = ANY (ARRAY['report'::text, 'rights'::text, 'inquiry'::text])));

alter table public.feedback add constraint feedback_pkey PRIMARY KEY (id);

alter table public.feedback add constraint feedback_status_check CHECK ((status = ANY (ARRAY['open'::text, 'done'::text, 'rejected'::text])));

alter table public.info_keepers add constraint info_keepers_pkey PRIMARY KEY (user_id);

alter table public.licensed_stores add constraint licensed_stores_pkey PRIMARY KEY (no);

alter table public.local_doubts add constraint local_doubts_pkey PRIMARY KEY (store_id, user_id);

alter table public.local_pick_usage add constraint local_pick_usage_pkey PRIMARY KEY (user_id, day);

alter table public.local_picks add constraint local_picks_pkey PRIMARY KEY (id);

alter table public.local_picks add constraint local_picks_store_id_user_id_key UNIQUE (store_id, user_id);

alter table public.local_stores add constraint local_stores_license_no_key UNIQUE (license_no);

alter table public.local_stores add constraint local_stores_pkey PRIMARY KEY (id);

alter table public.local_stores add constraint local_stores_status_check CHECK ((status = ANY (ARRAY['waiting'::text, 'shown'::text, 'hidden'::text])));

alter table public.market_prices add constraint market_prices_pkey PRIMARY KEY (item, variety, day);

alter table public.market_prices add constraint market_prices_price_check CHECK ((price > 0));

alter table public.menu_notes add constraint menu_notes_pkey PRIMARY KEY (id);

alter table public.monitor_checks add constraint monitor_checks_pkey PRIMARY KEY (target, at);

alter table public.monitor_checks add constraint monitor_checks_target_check CHECK ((target = ANY (ARRAY['site'::text, 'data'::text, 'login'::text, 'chat'::text])));

alter table public.monitor_incidents add constraint monitor_incidents_pkey PRIMARY KEY (id);

alter table public.monitor_samples add constraint monitor_samples_pkey PRIMARY KEY (at);

alter table public.notices add constraint notices_pkey PRIMARY KEY (id);

alter table public.notices add constraint notices_tone_check CHECK ((tone = ANY (ARRAY['info'::text, 'warn'::text])));

alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);

alter table public.owner_dates add constraint owner_dates_every_months_check CHECK ((every_months = ANY (ARRAY[1, 3, 6, 12, 24])));

alter table public.owner_dates add constraint owner_dates_kind_check CHECK ((kind = ANY (ARRAY['hygiene'::text, 'health'::text, 'cert'::text, 'etc'::text])));

alter table public.owner_dates add constraint owner_dates_pkey PRIMARY KEY (id);

alter table public.owner_verifications add constraint owner_verifications_pkey PRIMARY KEY (id);

alter table public.owner_verifications add constraint owner_verifications_restaurant_id_owner_id_key UNIQUE (restaurant_id, owner_id);

alter table public.owner_verifications add constraint owner_verifications_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));

alter table public.pipeline_checkpoints add constraint pipeline_checkpoints_pkey PRIMARY KEY (scope, source);

alter table public.pipeline_raw_batches add constraint pipeline_raw_batches_pkey PRIMARY KEY (source, scope, batch_id);

alter table public.pipeline_seen_ids add constraint pipeline_seen_ids_pkey PRIMARY KEY (source, external_id);

alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);

alter table public.profiles add constraint profiles_user_type_check CHECK ((user_type = ANY (ARRAY['member'::text, 'owner'::text, 'admin'::text])));

alter table public.restaurants add constraint restaurants_pkey PRIMARY KEY (id);

alter table public.review_log add constraint review_log_pkey PRIMARY KEY (id);

alter table public.saved_stores add constraint saved_stores_pkey PRIMARY KEY (user_id, restaurant_id);

alter table public.standard_food_db add constraint standard_food_db_pkey PRIMARY KEY (food_code);

alter table public.store_news add constraint store_news_pkey PRIMARY KEY (id);

alter table public.store_today add constraint store_today_check CHECK ((to_day >= from_day));

alter table public.store_today add constraint store_today_pkey PRIMARY KEY (restaurant_id);

alter table public.store_today add constraint store_today_status_check CHECK ((status = ANY (ARRAY['closed'::text, 'sold_out'::text, 'hours'::text])));

alter table public.store_visits add constraint store_visits_pkey PRIMARY KEY (id);

alter table public.store_visits add constraint store_visits_user_id_restaurant_id_visited_on_key UNIQUE (user_id, restaurant_id, visited_on);

alter table public.supply_orders add constraint supply_orders_pkey PRIMARY KEY (id);

alter table public.usage_actions add constraint usage_actions_pkey PRIMARY KEY (visit_id, action);

alter table public.usage_reasons add constraint usage_reasons_pkey PRIMARY KEY (day, kind, reason);

alter table public.usage_screens add constraint usage_screens_pkey PRIMARY KEY (visit_id, screen);

alter table public.usage_store_views add constraint usage_store_views_pkey PRIMARY KEY (day, store_id);

alter table public.usage_visits add constraint usage_visits_pkey PRIMARY KEY (id);

alter table public.user_health add constraint user_health_pkey PRIMARY KEY (id);

alter table public.admin_log add constraint admin_log_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES profiles(id) ON DELETE SET NULL;

alter table public.ai_chat_consents add constraint ai_chat_consents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.ai_chat_usage add constraint ai_chat_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.api_usage add constraint api_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.device_tokens add constraint device_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.feedback add constraint feedback_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.feedback add constraint feedback_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.info_keepers add constraint info_keepers_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.local_doubts add constraint local_doubts_store_id_fkey FOREIGN KEY (store_id) REFERENCES local_stores(id) ON DELETE CASCADE;

alter table public.local_doubts add constraint local_doubts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.local_pick_usage add constraint local_pick_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.local_picks add constraint local_picks_store_id_fkey FOREIGN KEY (store_id) REFERENCES local_stores(id) ON DELETE CASCADE;

alter table public.local_picks add constraint local_picks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.menu_notes add constraint menu_notes_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.menu_notes add constraint menu_notes_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.owner_dates add constraint owner_dates_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.owner_dates add constraint owner_dates_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.owner_verifications add constraint owner_verifications_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.owner_verifications add constraint owner_verifications_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.restaurants add constraint restaurants_mapped_food_code_fkey FOREIGN KEY (mapped_food_code) REFERENCES standard_food_db(food_code);

alter table public.restaurants add constraint restaurants_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public.saved_stores add constraint saved_stores_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.saved_stores add constraint saved_stores_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.store_news add constraint store_news_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.store_news add constraint store_news_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.store_today add constraint store_today_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.store_today add constraint store_today_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.store_visits add constraint store_visits_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.store_visits add constraint store_visits_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.supply_orders add constraint supply_orders_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.supply_orders add constraint supply_orders_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.usage_actions add constraint usage_actions_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES usage_visits(id) ON DELETE CASCADE;

alter table public.usage_screens add constraint usage_screens_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES usage_visits(id) ON DELETE CASCADE;

alter table public.usage_store_views add constraint usage_store_views_store_id_fkey FOREIGN KEY (store_id) REFERENCES restaurants(id) ON DELETE CASCADE;

alter table public.user_health add constraint user_health_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX admin_log_store_idx ON public.admin_log USING btree (target_id, id DESC) WHERE ((action ~~ 'store%'::text) OR (action ~~ 'review%'::text));

CREATE INDEX api_cache_expires_at_idx ON public.api_cache USING btree (expires_at);

CREATE INDEX api_usage_user_id_idx ON public.api_usage USING btree (user_id);

CREATE INDEX feedback_open_idx ON public.feedback USING btree (created_at) WHERE (status = 'open'::text);

CREATE INDEX feedback_store_idx ON public.feedback USING btree (restaurant_id);

CREATE INDEX feedback_user_idx ON public.feedback USING btree (user_id, id DESC);

CREATE INDEX idx_food_embedding ON public.standard_food_db USING hnsw (food_embedding vector_cosine_ops) WITH (m='16', ef_construction='64');

CREATE INDEX idx_restaurants_avoid_tags ON public.restaurants USING gin (avoid_tags);

CREATE INDEX idx_restaurants_ingredient_tags ON public.restaurants USING gin (ingredient_tags);

CREATE INDEX local_doubts_user_idx ON public.local_doubts USING btree (user_id);

CREATE INDEX local_picks_user_idx ON public.local_picks USING btree (user_id, id DESC);

CREATE INDEX menu_notes_owner_idx ON public.menu_notes USING btree (owner_id);

CREATE INDEX menu_notes_store_idx ON public.menu_notes USING btree (restaurant_id, owner_id);

CREATE UNIQUE INDEX monitor_incidents_open_idx ON public.monitor_incidents USING btree (kind) WHERE (ended_at IS NULL);

CREATE INDEX owner_dates_due_idx ON public.owner_dates USING btree (due);

CREATE INDEX owner_dates_owner_idx ON public.owner_dates USING btree (owner_id);

CREATE INDEX owner_dates_store_idx ON public.owner_dates USING btree (restaurant_id, owner_id);

CREATE INDEX restaurants_geo_idx ON public.restaurants USING btree (si, emd);

CREATE INDEX restaurants_geog_idx ON public.restaurants USING gist (geog);

CREATE INDEX restaurants_owner_idx ON public.restaurants USING btree (owner_id);

CREATE INDEX restaurants_verified_closed_idx ON public.restaurants USING btree (is_verified, is_closed) WHERE ((is_verified = true) AND (is_closed = false));

CREATE INDEX review_log_decided_at_idx ON public.review_log USING btree (decided_at);

CREATE INDEX saved_stores_store_idx ON public.saved_stores USING btree (restaurant_id);

CREATE INDEX store_news_owner_idx ON public.store_news USING btree (owner_id);

CREATE INDEX store_news_store_idx ON public.store_news USING btree (restaurant_id, created_at DESC);

CREATE INDEX store_today_owner_idx ON public.store_today USING btree (owner_id);

CREATE INDEX store_visits_store_idx ON public.store_visits USING btree (restaurant_id);

CREATE INDEX supply_orders_owner_idx ON public.supply_orders USING btree (owner_id);

CREATE INDEX supply_orders_store_idx ON public.supply_orders USING btree (restaurant_id, owner_id, ordered_on DESC);

CREATE INDEX usage_store_views_store_idx ON public.usage_store_views USING btree (store_id);

CREATE INDEX usage_visits_started_at_idx ON public.usage_visits USING btree (started_at);

CREATE INDEX usage_visits_visitor_idx ON public.usage_visits USING btree (visitor_id, started_at);

CREATE INDEX verifications_status_idx ON public.owner_verifications USING btree (status);

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.add_store_news(p_id uuid, p_store bigint, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_body text := btrim(coalesce(p_body, ''));
begin
  if p_id is null or length(v_body) not between 2 and 200 then raise exception '소식을 2자에서 200자까지 적어 주세요.'; end if;
  perform public.assert_plain_words(v_body);
  if exists (select 1 from public.store_news where id = p_id and owner_id = v_uid) then return; end if;
  if (select count(*) from public.store_news where restaurant_id = p_store and owner_id = v_uid and created_at > now() - interval '1 day') >= 5 then
    raise exception '소식은 하루에 5개까지 올릴 수 있어요.';
  end if;
  insert into public.store_news (id, restaurant_id, owner_id, body) values (p_id, p_store, v_uid, v_body);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.add_visit(p_store bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (select 1 from public.restaurants where id = p_store and is_verified and not is_closed) then
    raise exception '식당을 찾을 수 없습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('visit:' || v_uid::text, 0));
  if exists (select 1 from public.store_visits where user_id = v_uid and restaurant_id = p_store and visited_on = v_today) then
    raise exception '오늘은 이미 기록했어요.';
  end if;
  if (select count(*) from public.store_visits where user_id = v_uid and visited_on = v_today) >= 10 then
    raise exception '하루에 10곳까지 기록할 수 있어요.';
  end if;
  insert into public.store_visits (user_id, restaurant_id, visited_on) values (v_uid, p_store, v_today);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_add_notice(p_body text, p_tone text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id bigint;
begin
  perform public.assert_admin();
  if coalesce(btrim(p_body), '') = '' or length(p_body) > 200 then raise exception '공지를 200자 안으로 적어 주세요.'; end if;
  if p_ends_at is null or p_ends_at <= greatest(coalesce(p_starts_at, now()), now()) then raise exception '끝나는 때를 확인해 주세요.'; end if;
  insert into public.notices (body, tone, starts_at, ends_at)
  values (btrim(p_body), p_tone, coalesce(p_starts_at, now()), p_ends_at) returning id into v_id;
  perform public.write_admin_log('notice_add', v_id, left(btrim(p_body), 60));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_close_feedback(p_id bigint, p_status text, p_reply text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  f public.feedback;
  v_reply text := nullif(btrim(p_reply), '');
begin
  perform public.assert_admin();
  if p_status is null or p_status not in ('done', 'rejected') or length(v_reply) > 2000 then
    raise exception '답변을 2,000자 안으로 적어 주세요.';
  end if;
  update public.feedback set status = p_status, reply = v_reply, handled_at = now()
   where id = p_id and status = 'open' and (kind <> 'inquiry' or v_reply is not null) returning * into f;
  if f.id is null then
    raise exception '이미 처리되었거나 답변이 비어 있습니다.';
  end if;
  perform public.write_admin_log('feedback_' || p_status, p_id,
    coalesce((select store_name from public.restaurants where id = f.restaurant_id), '문의'));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_decide_local(p_id bigint, p_show boolean, p_menu text DEFAULT NULL::text, p_checked boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.local_stores;
  v_menu text := nullif(btrim(p_menu), '');
begin
  perform public.assert_admin();
  select * into s from public.local_stores where id = p_id for update;
  if s.id is null or p_show is null or not p_show and s.status = 'hidden'
     or p_show and s.status = 'shown' and not exists (select 1 from public.local_ready() where store_id = p_id) then
    raise exception '이미 처리되었습니다. 새로고침해 주세요.';
  end if;
  if p_show then
    if p_checked is not true then raise exception '행정처분 기록을 먼저 확인해 주세요.'; end if;
    if length(v_menu) > 40 then raise exception '대표 메뉴를 40자 안으로 적어 주세요.'; end if;
    if not exists (select 1 from public.licensed_stores where no = s.license_no) then raise exception '인허가 자료에서 영업 중인 곳으로 나오지 않습니다.'; end if;
    if not s.heritage and s.status <> 'shown' and (select picks from public.local_votes(p_id)) < 3 then raise exception '손님 3명이 추천한 뒤에 소개할 수 있습니다.'; end if;
  end if;
  update public.local_stores set status = case when p_show then 'shown' else 'hidden' end, decided_at = now(),
         main_menu = case when p_show then v_menu else main_menu end,
         penalty_checked_on = case when p_show then (now() at time zone 'Asia/Seoul')::date else penalty_checked_on end
   where id = p_id;
  if p_show and s.decided_at is null then
    insert into public.notifications (user_id, title, body, deeplink)
    select user_id, '추천하신 식당을 소개했어요', s.store_name || ': 동네 손맛에서 볼 수 있어요. 알려 주셔서 고맙습니다.', '/local/' || p_id
      from public.local_picks where store_id = p_id;
  end if;
  perform public.write_admin_log(case when p_show then 'local_show' else 'local_hide' end, p_id, s.store_name);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_done_chore(p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  if p_name is null or p_name not in ('stores', 'backup', 'admins', 'policy') then raise exception '요청이 올바르지 않습니다.'; end if;
  perform public.write_admin_log('chore', null, p_name);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_edit_store(p_id bigint, p_before jsonb, p_after jsonb, p_note text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  if p_after ?| array['is_closed', 'is_verified', 'is_measurable'] then
    raise exception '바꿀 수 없는 항목이 있습니다.';
  end if;
  return public.change_store(p_id, p_before, p_after, 'store_edit', p_note);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_end_notice(p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_body text;
begin
  perform public.assert_admin();
  update public.notices set ends_at = now(), starts_at = least(starts_at, now()) where id = p_id and ends_at > now() returning body into v_body;
  if v_body is null then raise exception '이미 끝난 공지입니다.'; end if;
  perform public.write_admin_log('notice_end', p_id, left(v_body, 60));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_feedback(p_open boolean DEFAULT true, p_before bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') from (
      select f.*, r.store_name, r.is_closed, p.nickname
        from public.feedback f
        left join public.restaurants r on r.id = f.restaurant_id
        left join public.profiles p on p.id = f.user_id
       where (f.status = 'open') = p_open and (p_before is null or f.id < p_before)
       order by f.id desc limit 30) t
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_finish_licenses(p_as_of date, p_total integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_new integer;
  v_gone integer;
begin
  perform public.assert_admin();
  select count(*) filter (where as_of = p_as_of), count(*) filter (where as_of < p_as_of) into v_new, v_gone from public.licensed_stores;
  -- 덜 올라간 자료로 멀쩡한 식당을 지우지 않게 한다
  if v_new <> p_total or p_total = 0 then raise exception '자료가 다 올라가지 않았습니다. 다시 올려 주세요.'; end if;
  if v_gone > (v_new + v_gone) * 0.2 then raise exception '문을 닫은 곳이 너무 많이 나옵니다. 지역이 빠진 자료인지 확인해 주세요.'; end if;
  delete from public.licensed_stores where as_of < p_as_of;
  perform public.write_admin_log('local_data', null, p_as_of || ' 인허가 자료 ' || v_new || '곳');
  return v_gone;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_hide_local_line(p_id bigint, p_hidden boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  update public.local_picks set hidden = p_hidden where id = p_id and hidden <> p_hidden;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_hide_news(p_id uuid, p_hidden boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_store bigint;
  v_body text;
begin
  perform public.assert_admin();
  update public.store_news set hidden = p_hidden where id = p_id and hidden <> p_hidden returning restaurant_id, body into v_store, v_body;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_hidden then 'news_hide' else 'news_show' end, v_store,
    (select coalesce(store_name, '식당') from public.restaurants where id = v_store), null, null, left(v_body, 200));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_insights(p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_utc_today date := (now() at time zone 'utc')::date;
  v_first date;
  v_from timestamptz;
  v_shift interval;
begin
  if not public.is_admin() then
    raise exception '관리자만 볼 수 있습니다.';
  end if;
  if p_days is null or p_days not in (1, 7, 30, 90) then
    raise exception '볼 수 없는 기간입니다.';
  end if;

  v_first := v_today - (p_days - 1);
  v_from := v_first::timestamp at time zone 'Asia/Seoul';
  v_shift := make_interval(days => p_days);

  return jsonb_build_object(
    -- 이번 기간과, 길이와 끝나는 시각을 맞춘 이전 기간
    'periods', (
      select jsonb_object_agg(p.name, public.usage_totals(p.t0, p.t1) || jsonb_build_object(
               'detail_visits', (select count(*) from public.usage_visits v join public.usage_screens s on s.visit_id = v.id
                                  where v.started_at >= p.t0 and v.started_at < p.t1 and s.screen = 'detail' and s.views > 0),
               'login_visits', (select count(*) from public.usage_visits v join public.usage_screens s on s.visit_id = v.id
                                 where v.started_at >= p.t0 and v.started_at < p.t1 and s.screen = 'login' and s.views > 0),
               'action_visits', (select count(distinct a.visit_id) from public.usage_visits v join public.usage_actions a on a.visit_id = v.id
                                  where v.started_at >= p.t0 and v.started_at < p.t1),
               'guests', (select count(*) from (select 1 from public.usage_visits v
                                                 where v.started_at >= p.t0 and v.started_at < p.t1
                                                 group by v.visitor_id having not bool_or(v.is_member)) g)))
        from (values ('now', v_from, now()), ('prev', v_from - v_shift, now() - v_shift)) as p (name, t0, t1)),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('key', source, 'count', n) order by n desc, source), '[]')
        from (select source, count(*) as n from public.usage_visits
               where started_at >= v_from group by source order by n desc, source limit 100) t),
    'actions', (
      select coalesce(jsonb_agg(jsonb_build_object('key', action, 'count', n) order by n desc, action), '[]')
        from (select a.action, count(*) as n from public.usage_actions a join public.usage_visits v on v.id = a.visit_id
               where v.started_at >= v_from group by a.action) t),

    -- 다시 온 비율: 처음 온 지 7일(30일)이 지난 사람만 센다. 같은 날 또 온 것은 재방문이 아니다
    'returning', (
      select jsonb_agg(jsonb_build_object('window', w.n, 'people', c.people, 'returned', c.returned) order by w.n)
        from (values (7), (30)) as w (n)
        cross join lateral (
          select count(*) as people, count(*) filter (where exists (
                   select 1 from public.usage_visits v
                    where v.visitor_id = f.visitor_id
                      and (v.started_at at time zone 'Asia/Seoul')::date > (f.first_at at time zone 'Asia/Seoul')::date
                      and v.started_at <= f.first_at + make_interval(days => w.n))) as returned
            from (select visitor_id, min(started_at) as first_at from public.usage_visits group by visitor_id) f
           where f.first_at < now() - make_interval(days => w.n)
             and f.first_at >= v_from - make_interval(days => w.n)) c),
    'reasons', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'key', reason, 'count', n) order by n desc, reason), '[]')
        from (select kind, reason, sum(uses) as n from public.usage_reasons where day >= v_first group by kind, reason) t),
    'regions', (
      select coalesce(jsonb_agg(jsonb_build_object('key', region, 'count', n) order by n desc, region), '[]')
        from (select coalesce(nullif(r.region, ''), '지역 없음') as region, sum(u.views) as n
                from public.usage_store_views u join public.restaurants r on r.id = u.store_id
               where u.day >= v_first group by 1 order by n desc, region limit 10) t),

    -- AI 채팅 횟수는 한국 시간 오전 9시(UTC 0시)에 날짜가 바뀐다
    'chat', jsonb_build_object(
      'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'used', coalesce(t.used, 0), 'failed', coalesce(t.failed, 0)) order by d.day)
                 from (select v_utc_today - i as day from generate_series(0, p_days - 1) i) d
                 left join public.ai_chat_usage_total t using (day)),
      'daily_limit', (select daily_limit from public.ai_chat_usage_total where daily_limit is not null order by day desc limit 1),
      'consents', (select count(*) from public.ai_chat_consents)),

    'reviews', jsonb_build_object(
      'pending', (select count(*) from public.owner_verifications where status = 'pending' and biz_reg_url is not null),
      'drafts', (select count(*) from public.owner_verifications where status = 'pending' and biz_reg_url is null),
      'oldest_seconds', (select extract(epoch from now() - min(coalesce(updated_at, created_at)))::integer
                           from public.owner_verifications where status = 'pending' and biz_reg_url is not null),
      'approved', (select count(*) from public.review_log where decided_at >= v_from and status = 'approved'),
      'rejected', (select count(*) from public.review_log where decided_at >= v_from and status = 'rejected'),
      'avg_seconds', (select round(avg(waited_seconds)) from public.review_log where decided_at >= v_from)),

    'service', jsonb_build_object(
      'members', (select count(*) from public.profiles),
      'owners', (select count(*) from public.profiles where user_type = 'owner'),
      'owned_stores', (select count(*) from public.restaurants where owner_id is not null and is_verified and not is_closed)),
    'filled', (
      select jsonb_build_object('stores', count(*), 'sodium', count(est_sodium_mg), 'phone', count(nullif(phone, '')),
               'hours', count(*) filter (where open_time is not null and close_time is not null),
               'closed_days', count(nullif(closed_days, '')), 'reserve', count(nullif(naver_url, '')),
               'menu', count(nullif(main_menu, '')), 'certs', count(nullif(btrim(certs, '{}'), '')),
               'location', count(*) filter (where lat is not null and lng is not null))
        from public.restaurants where is_verified and not is_closed),

    -- 연결하지 않은 값은 아예 넣지 않는다. 0과 '연결 전'을 구분하기 위해서다
    'external', (
      select coalesce(jsonb_object_agg(metric, jsonb_build_object('now', a, 'prev', b)), '{}')
        from (select metric, coalesce(sum(value) filter (where day >= v_first), 0) as a,
                     coalesce(sum(value) filter (where day >= v_first - p_days and day < v_first), 0) as b
                from public.external_daily group by metric) t)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_load_licenses(p_rows jsonb, p_as_of date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  if p_as_of is null or p_as_of > (now() at time zone 'Asia/Seoul')::date or p_as_of < coalesce((select max(as_of) from public.licensed_stores), p_as_of) then
    raise exception '지금 있는 자료보다 오래된 자료입니다.';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 1000 then raise exception '자료 모양이 올바르지 않습니다.'; end if;
  insert into public.licensed_stores as t (no, store_name, biz_type, road_name, lot_num, si, emd, licensed_on, lat, lng, as_of)
  select r.no, r.store_name, r.biz_type, r.road_name, r.lot_num, r.si, r.emd, r.licensed_on, r.lat, r.lng, p_as_of
    from jsonb_to_recordset(p_rows) as r (no text, store_name text, biz_type text, road_name text, lot_num text, si text, emd text, licensed_on date, lat double precision, lng double precision)
  on conflict (no) do update set store_name = excluded.store_name, biz_type = excluded.biz_type, road_name = excluded.road_name, lot_num = excluded.lot_num,
    si = excluded.si, emd = excluded.emd, licensed_on = excluded.licensed_on, lat = excluded.lat, lng = excluded.lng, as_of = excluded.as_of;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_local(p_view text DEFAULT 'ready'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'as_of', (select max(as_of) from public.licensed_stores),
    'licensed', (select count(*) from public.licensed_stores),
    'rows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'store_name', s.store_name, 'main_menu', s.main_menu, 'heritage', s.heritage, 'status', s.status,
          'penalty_checked_on', s.penalty_checked_on, 'open', l.no is not null, 'biz_type', l.biz_type, 'road_name', l.road_name, 'lot_num', l.lot_num, 'licensed_on', l.licensed_on,
          'certified', public.certified_store_of(l.store_name, l.road_name, l.emd),
          'votes', (select to_jsonb(v) from public.local_votes(s.id) v),
          'picks', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'line', p.line, 'tags', p.tags, 'hidden', p.hidden,
                       'on', (p.created_at at time zone 'Asia/Seoul')::date, 'joined', (u.created_at at time zone 'Asia/Seoul')::date) order by p.id), '[]')
                      from public.local_picks p left join public.profiles u on u.id = p.user_id where p.store_id = s.id)) order by s.id), '[]')
        from (select * from public.local_stores t
               where case p_view when 'ready' then t.id in (select r.store_id from public.local_ready() r)
                                 when 'gathering' then t.status = 'waiting' and t.id not in (select r.store_id from public.local_ready() r)
                                 else t.status = p_view end
               order by t.id desc limit 100) s
        left join public.licensed_stores l on l.no = s.license_no));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_logs(p_store bigint DEFAULT NULL::bigint, p_before bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') from (
      select l.id, l.at, l.action, l.target_id, l.title, l.before, l.after, l.note, l.undone_at, p.nickname as admin
        from public.admin_log l left join public.profiles p on p.id = l.admin_id
       where (p_store is null or l.target_id = p_store and (l.action like 'store%' or l.action like 'review%'))
         and (p_before is null or l.id < p_before)
       order by l.id desc limit 20) t
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_notices()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'notices', (select coalesce(jsonb_agg(to_jsonb(n) order by n.id desc), '[]') from (select * from public.notices order by id desc limit 20) n),
    'switches', (select jsonb_agg(to_jsonb(s)) from public.app_switches s));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_switch(p_name text, p_enabled boolean, p_message text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  if length(p_message) > 100 then raise exception '안내를 100자 안으로 적어 주세요.'; end if;
  update public.app_switches set enabled = p_enabled, message = btrim(coalesce(p_message, '')) where name = p_name and enabled <> p_enabled;
  if not found then raise exception '이미 바뀌었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_enabled then 'switch_on' else 'switch_off' end, null, p_name);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_show_store(p_id bigint, p_show boolean, p_note text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.restaurants;
begin
  perform public.assert_admin();
  select * into r from public.restaurants where id = p_id for update;
  if not p_show and (r.is_closed or not r.is_verified) or p_show and r.is_verified and not r.is_closed then
    raise exception '이미 처리되었습니다. 새로고침해 주세요.';
  end if;
  if p_show then
    return public.change_store(p_id, jsonb_build_object('is_closed', r.is_closed, 'is_verified', r.is_verified),
      '{"is_closed": false, "is_verified": true}', 'store_show', p_note);
  end if;
  return public.change_store(p_id, '{"is_closed": false}', '{"is_closed": true}', 'store_hide', p_note);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_store(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  return (
    select jsonb_build_object(
      'store', to_jsonb(r) - 'geog' - 'owner_id', 'owned', r.owner_id is not null,
      'reviewing', exists (select 1 from public.owner_verifications v where v.restaurant_id = r.id and v.status = 'pending'),
      'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'reason', f.reason, 'body', f.body, 'created_at', f.created_at) order by f.id), '[]')
                    from public.feedback f where f.restaurant_id = r.id and f.status = 'open'))
      from public.restaurants r where r.id = p_id
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_store_news(p_store bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'hidden', n.hidden, 'at', n.created_at) order by n.created_at desc), '[]')
            from (select * from public.store_news where restaurant_id = p_store order by created_at desc limit 20) n);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_stores(p_query text DEFAULT ''::text, p_filter text DEFAULT 'all'::text, p_page integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c_size constant integer := 20;
  v_like text := '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.assert_admin();
  return (
    with found as (
      select r.id, r.store_name, r.road_name, r.biz_type, r.phone, r.certs, r.is_closed, r.is_verified, r.owner_id is not null as owned,
             (select count(*) from public.feedback f where f.restaurant_id = r.id and f.status = 'open') as reports
        from public.restaurants r
       where (v_like = '%%' or r.store_name ilike v_like or r.road_name ilike v_like or r.id::text = btrim(p_query))
         and case p_filter
               when 'shown' then r.is_verified and not r.is_closed
               when 'hidden' then r.is_closed or not coalesce(r.is_verified, false)
               when 'no_phone' then r.is_verified and not r.is_closed and coalesce(r.phone, '') = ''
               when 'no_hours' then r.is_verified and not r.is_closed and r.open_time is null
               when 'no_menu' then r.is_verified and not r.is_closed and coalesce(r.main_menu, '') in ('', '-')
               when 'reported' then exists (select 1 from public.feedback f where f.restaurant_id = r.id and f.status = 'open')
               else true end
    )
    select jsonb_build_object('total', (select count(*) from found), 'size', c_size, 'rows', coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'))
      from (select * from found order by id limit c_size offset least(greatest(p_page, 0), 100000) * c_size) t
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_todo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'reviews', (select jsonb_build_object('n', count(*), 'since', min(updated_at)) from public.owner_verifications where status = 'pending' and biz_reg_url is not null),
    'reports', (select jsonb_build_object('n', count(*), 'since', min(created_at)) from public.feedback where status = 'open' and kind = 'report'),
    'rights', (select jsonb_build_object('n', count(*), 'since', min(created_at)) from public.feedback where status = 'open' and kind = 'rights'),
    'inquiries', (select jsonb_build_object('n', count(*), 'since', min(created_at)) from public.feedback where status = 'open' and kind = 'inquiry'),
    'incidents', (select jsonb_build_object('n', count(*), 'since', min(started_at)) from public.monitor_incidents where ended_at is null),
    'local', (select jsonb_build_object('n', count(*), 'since', min(ready_at)) from public.local_ready()),
    'off', (select coalesce(jsonb_agg(name), '[]') from public.app_switches where not enabled),
    'no_phone', (select count(*) from public.restaurants where is_verified and not is_closed and coalesce(phone, '') = ''),
    'no_hours', (select count(*) from public.restaurants where is_verified and not is_closed and open_time is null),
    'chores', (select coalesce(jsonb_object_agg(title, at), '{}') from (select title, max(at) as at from public.admin_log where action = 'chore' group by title) c)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_undo(p_log_id bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  l public.admin_log;
begin
  perform public.assert_admin();
  select * into l from public.admin_log where id = p_log_id for update;
  if l.id is null or l.undone_at is not null or l.action not in ('store_edit', 'store_hide', 'store_show') then
    raise exception '되돌릴 수 없는 작업입니다.';
  end if;
  update public.admin_log set undone_at = now() where id = p_log_id;
  return public.change_store(l.target_id, l.after, l.before, 'store_undo', null);
end;
$function$
;

CREATE OR REPLACE FUNCTION api_guard.block_app_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if current_user in ('anon', 'authenticated') then
    raise insufficient_privilege using message = '바꿀 수 없는 표입니다.';
  end if;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION api_guard.check_request()
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  origin text;
begin
  if current_user <> 'anon' then
    return;
  end if;

  origin := nullif(current_setting('request.headers', true), '')::json ->> 'origin';

  if origin in (
    'https://bareun-restaurant.shop',
    'https://www.bareun-restaurant.shop',
    'https://localhost',        -- 안드로이드 앱
    'capacitor://localhost',    -- 아이폰 앱
    'http://localhost:5173',    -- 개발 (vite dev)
    'http://localhost:4173'     -- 개발 (vite preview)
  ) or origin ~ '^https://bareun-[a-z0-9-]+-bateam\.vercel\.app$'  -- Vercel 미리보기
    or origin ~ '^https://([a-z0-9-]+-)?bareun-app-v2\.leehyobum12\.workers\.dev$' then  -- Cloudflare 시험 주소와 미리보기
    return;
  end if;

  raise sqlstate 'PT403' using message = 'forbidden';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.app_state()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'body', body, 'tone', tone) order by tone desc, id desc), '[]')
                  from public.notices where now() >= starts_at and now() < ends_at),
    'off', (select coalesce(jsonb_object_agg(name, message), '{}') from public.app_switches where not enabled)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.approve_restaurant(p_verification_id uuid, p_seen_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v public.owner_verifications;
  r public.restaurants;
  v_marks text[];
  i jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 승인할 수 있습니다.'; end if;
  select * into r from public.restaurants
   where id = (select restaurant_id from public.owner_verifications where id = p_verification_id) for update;
  select * into v from public.owner_verifications where id = p_verification_id and status = 'pending' for update;
  if v.id is null or r.id is distinct from v.restaurant_id then
    raise exception '이미 처리되었거나 찾을 수 없는 심사 요청입니다.';
  end if;
  if v.updated_at is distinct from p_seen_at then
    raise exception '그사이 신청 내용이 바뀌었습니다. 바뀐 내용을 다시 확인해 주세요.';
  end if;
  if v.biz_reg_url is null then raise exception '사업자등록증이 제출되지 않았습니다.'; end if;
  if r.owner_id is distinct from v.owner_id or r.is_closed then
    raise exception '신청한 사장님의 가게가 아니거나 폐업한 가게입니다.';
  end if;

  -- 인증 마크는 증명서를 낸 것만. 공공데이터에 원래 있던 마크는 그대로 둔다
  select array_agg(m.label) into v_marks
    from (values ('food_safety', '식품안심업소'), ('model_restaurant', '모범음식점'),
                 ('low_sodium', '나트륨 줄이기 실천음식점'), ('safe_restaurant', '안심식당')) as m(key, label)
   where v.cert_paths ->> m.key is not null
     and (not r.is_verified or position(m.label in coalesce(r.certs, '')) = 0);

  i := coalesce(v.requested_info, '{}');
  update public.restaurants set
    is_verified = true,
    certs = case when r.is_verified
                 then nullif(concat_ws(',', nullif(btrim(r.certs, '{}'), ''), array_to_string(v_marks, ',')), '')
                 else array_to_string(v_marks, ',') end,
    biz_type = case when i ? 'biz_type' then i ->> 'biz_type' else biz_type end,
    phone = case when i ? 'phone' then i ->> 'phone' else phone end,
    business_days = case when jsonb_typeof(i -> 'business_days') = 'array'
                         then array(select jsonb_array_elements_text(i -> 'business_days')) else business_days end,
    open_time = case when i ? 'open_time' then (i ->> 'open_time')::time else open_time end,
    close_time = case when i ? 'close_time' then (i ->> 'close_time')::time else close_time end,
    closed_days = case when i ? 'closed_days' then i ->> 'closed_days' else closed_days end
   where id = r.id;
  update public.owner_verifications set status = 'approved', updated_at = clock_timestamp() where id = v.id;
  update public.profiles set user_type = 'owner', updated_at = now() where id = v.owner_id and user_type = 'member';
end; $function$
;

CREATE OR REPLACE FUNCTION public.assert_admin()
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if not public.is_admin() then
    raise exception '관리자만 할 수 있습니다.';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.assert_my_store(p_store bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (
    select 1 from public.restaurants r
      join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id and v.status = 'approved'
     where r.id = p_store and r.owner_id = v_uid and not coalesce(r.is_closed, false)
  ) then
    raise exception '승인된 가게에서만 쓸 수 있습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('desk:' || v_uid::text, 0));
  return v_uid;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.assert_plain_words(p_text text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
  if p_text ~ '(완치|치료(에|가|를|해|제|\s*효과)|질병\s*예방|(당뇨|고혈압|고지혈|혈당|혈압|신장병|콩팥|심장병)\S{0,3}\s*(좋|효과|낫|나아|낮춰|낮추|내려|잡아|예방|개선)|암(에|을)\s*(좋|이기|낫|예방))' then
    raise exception '음식이 병을 낫게 하거나 막아 준다는 말은 쓸 수 없어요. 재료와 맛, 조리법으로 바꿔 적어 주세요.';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.assert_switched_on(p_name text, p_default text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_message text;
begin
  select coalesce(nullif(message, ''), p_default) into v_message from public.app_switches where name = p_name and not enabled;
  if found then raise exception '%', v_message; end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.auto_create_verification_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.owner_id IS NOT NULL THEN
    INSERT INTO public.owner_verifications (restaurant_id, owner_id, biz_reg_number, status)
    VALUES (NEW.id, NEW.owner_id, '미입력(사업자번호확인필요)', 'pending')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $function$
;

CREATE OR REPLACE FUNCTION public.cancel_claim(p_restaurant_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid := public.get_jwt_uid();
  v_is_verified boolean;
BEGIN
  IF v_owner IS NULL THEN RAISE EXCEPTION '로그인이 필요합니다.'; END IF;

  IF EXISTS (SELECT 1 FROM public.owner_verifications
              WHERE restaurant_id = p_restaurant_id AND owner_id = v_owner AND status = 'approved') THEN
    RAISE EXCEPTION '승인된 가게는 [가게 정보 수정]에서 연동 해제하세요.';
  END IF;

  SELECT is_verified INTO v_is_verified
    FROM public.restaurants WHERE id = p_restaurant_id AND owner_id = v_owner;
  IF NOT FOUND THEN RAISE EXCEPTION '본인 가게가 아니거나 이미 해제되었습니다.'; END IF;

  IF v_is_verified = false THEN
    -- 사장님이 직접 만든 미승인 가게: 행 삭제 (verifications는 CASCADE로 자동 삭제)
    DELETE FROM public.restaurants WHERE id = p_restaurant_id AND owner_id = v_owner;
  ELSE
    -- 공공데이터 연동 가게: 소유권만 해제
    UPDATE public.restaurants SET owner_id = NULL WHERE id = p_restaurant_id AND owner_id = v_owner;
    DELETE FROM public.owner_verifications
     WHERE restaurant_id = p_restaurant_id AND owner_id = v_owner AND status IN ('pending','rejected');
  END IF;
END; $function$
;

CREATE OR REPLACE FUNCTION public.certified_store_of(p_name text, p_road text, p_emd text)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select r.id from public.restaurants r
   where r.is_verified and not r.is_closed
     and lower(regexp_replace(r.store_name, '\s', '', 'g')) = lower(regexp_replace(p_name, '\s', '', 'g'))
     and (r.emd = p_emd or split_part(split_part(r.road_name, ',', 1), ' (', 1) = split_part(split_part(p_road, ',', 1), ' (', 1))
   order by r.id limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.change_store(p_id bigint, p_before jsonb, p_after jsonb, p_action text, p_note text)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  c_keys constant text[] := array['store_name', 'biz_type', 'phone', 'naver_url', 'open_time', 'close_time', 'closed_days',
    'main_menu', 'est_sodium_mg', 'is_measurable', 'avoid_tags', 'certs',
    'road_name', 'lot_num', 'region', 'si', 'emd', 'lat', 'lng', 'is_closed', 'is_verified'];
  r public.restaurants;
  n public.restaurants;
  v_now jsonb;
begin
  if jsonb_typeof(p_before) is distinct from 'object' or jsonb_typeof(p_after) is distinct from 'object' or p_after = '{}' then
    raise exception '바뀐 내용이 없습니다.';
  end if;
  if exists (select 1 from jsonb_object_keys(p_after) k where k <> all (c_keys) or not p_before ? k) then
    raise exception '바꿀 수 없는 항목이 있습니다.';
  end if;

  select * into r from public.restaurants where id = p_id for update;
  if not found then
    raise exception '식당을 찾을 수 없습니다.';
  end if;
  v_now := to_jsonb(r);
  if exists (select 1 from jsonb_object_keys(p_after) k where v_now -> k is distinct from p_before -> k) then
    raise exception '그사이 정보가 바뀌었습니다. 새로고침한 뒤 다시 해 주세요.';
  end if;
  n := jsonb_populate_record(r, p_after);

  -- 되돌리기는 원래 있던 값이므로 모양을 다시 따지지 않는다
  if p_action <> 'store_undo' then
    if coalesce(btrim(n.store_name), '') = '' or length(n.store_name) > 60 then raise exception '가게 이름을 60자 안으로 적어 주세요.'; end if;
    if p_after ? 'phone' and n.phone !~ '^[0-9][0-9-]{6,18}[0-9]$' then raise exception '전화번호를 확인해 주세요.'; end if;
    if p_after ? 'naver_url' and (n.naver_url !~ '^https://[^\s]+$' or length(n.naver_url) > 300) then raise exception '예약 주소는 https://로 시작해야 합니다.'; end if;
    if length(n.closed_days) > 100 or length(n.biz_type) > 30 or (p_after ? 'main_menu' and length(n.main_menu) > 200) then raise exception '글자 수가 너무 많습니다.'; end if;
    if (n.open_time is null) <> (n.close_time is null) and p_after ?| array['open_time', 'close_time'] then raise exception '여는 시간과 닫는 시간을 함께 적어 주세요.'; end if;
    if p_after ? 'est_sodium_mg' and (n.est_sodium_mg <= 0 or n.est_sodium_mg > 20000) then raise exception '나트륨 함량은 1~20,000 사이의 숫자로 적어 주세요.'; end if;
    if p_after ? 'avoid_tags' and not coalesce(n.avoid_tags, '{}') <@ array['자극적', '고지방', '고나트륨', '가공육', '단순당'] then raise exception '피할 음식 표시를 확인해 주세요.'; end if;
    if p_after ? 'certs' and exists (
      select 1 from regexp_split_to_table(btrim(coalesce(n.certs, ''), '{}'), ',') c
       where c <> '' and c <> all (array['안심식당', '식품안심업소', '모범음식점', '나트륨줄이기'])
    ) then raise exception '인증을 확인해 주세요.'; end if;
    if p_after ?| array['lat', 'lng'] and not (n.lat between 33 and 39 and n.lng between 124 and 132) then raise exception '지도 위치를 확인해 주세요.'; end if;
    if p_after ? 'certs' and btrim(coalesce(n.certs, ''), '{} ') = '' and n.is_verified and not n.is_closed then
      raise exception '손님에게 보이는 식당은 인증이 하나 이상 있어야 합니다. 인증이 끝났다면 식당을 숨겨 주세요.';
    end if;
  end if;

  -- 손님에게 새로 보이게 하는 경우
  if n.is_verified and not n.is_closed and (r.is_closed or not coalesce(r.is_verified, false)) then
    if btrim(coalesce(n.certs, ''), '{} ') = '' then raise exception '인증이 없는 식당은 보이게 할 수 없습니다. 인증을 먼저 확인해 주세요.'; end if;
    if exists (select 1 from public.owner_verifications where restaurant_id = p_id and status = 'pending') then
      raise exception '심사 중인 가게입니다. 서류 심사에서 승인해 주세요.';
    end if;
  end if;

  -- 관리자가 적은 나트륨은 실측이 아니라 추정으로 보여 준다
  if p_after ? 'est_sodium_mg' and not p_after ? 'is_measurable' and r.is_measurable then
    n.is_measurable := false;
    p_after := p_after || '{"is_measurable": false}';
  end if;

  update public.restaurants set
    store_name = n.store_name, biz_type = n.biz_type, phone = n.phone, naver_url = n.naver_url,
    open_time = n.open_time, close_time = n.close_time, closed_days = n.closed_days,
    main_menu = n.main_menu, est_sodium_mg = n.est_sodium_mg, is_measurable = n.is_measurable, avoid_tags = n.avoid_tags, certs = n.certs,
    road_name = n.road_name, lot_num = n.lot_num, region = n.region, si = n.si, emd = n.emd, lat = n.lat, lng = n.lng,
    is_closed = n.is_closed, is_verified = n.is_verified
   where id = p_id;

  -- 되돌릴 때 그대로 견줄 수 있게 DB에 저장된 모양으로 남긴다
  return public.write_admin_log(p_action, p_id, n.store_name,
    (select jsonb_object_agg(k, v_now -> k) from jsonb_object_keys(p_after) k),
    (select jsonb_object_agg(k, to_jsonb(n) -> k) from jsonb_object_keys(p_after) k), p_note);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.check_open_application(p_uid uuid, p_except bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.assert_switched_on('owner', '지금은 가게 신청을 받지 않고 있습니다. 잠시 후 다시 시도해 주세요.');
  perform pg_advisory_xact_lock(hashtextextended('owner:' || p_uid::text, 0)); -- 동시에 눌러도 한 건만
  if exists (
    select 1 from public.restaurants r
     where r.owner_id = p_uid and not r.is_closed and r.id is distinct from p_except
       and not exists (select 1 from public.owner_verifications v
                        where v.restaurant_id = r.id and v.owner_id = p_uid and v.status = 'approved')
  ) then
    raise exception '심사 중인 가게가 있습니다. 심사를 마치거나 연동을 취소한 뒤 다시 시도해 주세요.';
  end if;
end; $function$
;

CREATE OR REPLACE FUNCTION public.claim_restaurant(p_restaurant_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  perform public.check_open_application(v_uid, p_restaurant_id);

  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = v_uid) then
    update public.restaurants set owner_id = v_uid
     where id = p_restaurant_id and owner_id is null and is_closed = false and is_verified = true;
    if not found then raise exception '이미 다른 사장님이 연동했거나 존재하지 않는 가게입니다.'; end if;
  end if;

  -- 반려된 심사는 다시 열고, 승인된 심사는 건드리지 않는다
  insert into public.owner_verifications (restaurant_id, owner_id, biz_reg_number, status)
  values (p_restaurant_id, v_uid, '미입력(사업자번호확인필요)', 'pending')
  on conflict (restaurant_id, owner_id) do update
    set status = 'pending', updated_at = clock_timestamp()
    where public.owner_verifications.status = 'rejected';
end; $function$
;

CREATE OR REPLACE FUNCTION public.clear_owner_desk()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.store_today where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.store_news where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.owner_dates where restaurant_id = old.id and owner_id = old.owner_id;
  delete from public.menu_notes where restaurant_id = old.id and owner_id = old.owner_id;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.clear_review_docs(p_verification_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.owner_verifications;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있습니다.'; end if;
  select * into v from public.owner_verifications where id = p_verification_id and status <> 'pending' for update;
  if not found then return; end if; -- 그사이 다시 제출했으면 새 서류를 건드리지 않는다
  if exists (select 1 from storage.objects o
              where o.bucket_id = 'business_docs'
                and (o.name = v.biz_reg_url
                     or o.name in (select c.value from jsonb_each_text(coalesce(v.cert_paths, '{}')) c))) then
    raise exception '서류 사진이 아직 남아 있습니다.';
  end if;
  update public.owner_verifications set biz_reg_url = null, cert_paths = null where id = v.id;
end; $function$
;

CREATE OR REPLACE FUNCTION public.clear_supply_orders()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.supply_orders where restaurant_id = old.id and owner_id = old.owner_id;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.consume_api_quota(p_provider text, p_count integer, p_limit integer)
 RETURNS integer
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  insert into public.api_quota as q (provider, quota_date, used)
  select p_provider, (now() at time zone 'Asia/Seoul')::date, p_count
  where p_count > 0 and p_count <= p_limit
  on conflict (provider, quota_date) do update
    set used = q.used + excluded.used
    where q.used + excluded.used <= p_limit
  returning used;
$function$
;

CREATE OR REPLACE FUNCTION public.count_ai_chat_failure()
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update public.ai_chat_usage_total set failed = failed + 1 where day = (now() at time zone 'utc')::date;
$function$
;

CREATE OR REPLACE FUNCTION public.delete_menu_note(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.menu_notes where id = p_id and owner_id = public.get_jwt_uid();
$function$
;

CREATE OR REPLACE FUNCTION public.delete_owner_date(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.owner_dates where id = p_id and owner_id = public.get_jwt_uid();
$function$
;

CREATE OR REPLACE FUNCTION public.delete_store_news(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.store_news where id = p_id and owner_id = public.get_jwt_uid();
$function$
;

CREATE OR REPLACE FUNCTION public.delete_supply_order(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.supply_orders where id = p_id and owner_id = public.get_jwt_uid();
$function$
;

CREATE OR REPLACE FUNCTION public.disconnect_store(p_store_id bigint, p_action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (select 1 from public.owner_verifications
                  where restaurant_id = p_store_id and owner_id = v_uid and status = 'approved') then
    raise exception '승인된 가게만 처리할 수 있습니다.';
  end if;
  if p_action = 'unlink' then
    update public.restaurants set owner_id = null where id = p_store_id and owner_id = v_uid;
    if found then
      delete from public.owner_verifications where restaurant_id = p_store_id and owner_id = v_uid;
    end if;
  elsif p_action = 'close' then
    update public.restaurants set is_closed = true where id = p_store_id and owner_id = v_uid;
  else raise exception '허용되지 않는 작업입니다: %', p_action; end if;
  if not exists (select 1 from public.restaurants where owner_id = v_uid and is_closed = false) then
    update public.profiles set user_type = 'member', updated_at = now() where id = v_uid and user_type = 'owner';
  end if;
end; $function$
;

CREATE OR REPLACE FUNCTION public.doubt_local(p_id bigint, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not coalesce(p_on, false) then
    delete from public.local_doubts where store_id = p_id and user_id = v_uid;
    return;
  end if;
  if not exists (select 1 from public.local_stores where id = p_id and status = 'shown') then raise exception '식당을 찾을 수 없습니다.'; end if;
  if exists (select 1 from public.local_picks where store_id = p_id and user_id = v_uid) then
    raise exception '추천한 식당이에요. 생각이 바뀌었다면 내가 추천한 식당에서 추천을 먼저 거둬 주세요.';
  end if;
  insert into public.local_doubts (store_id, user_id) values (p_id, v_uid) on conflict do nothing;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.finish_owner_date(p_id uuid, p_due date)
 RETURNS date
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_every integer;
  v_next date;
  v_step integer := 1;
begin
  select every_months into v_every from public.owner_dates
   where id = p_id and due = p_due and owner_id = public.get_jwt_uid() for update;
  if not found then return null; end if;
  if v_every is null then
    delete from public.owner_dates where id = p_id;
    return null;
  end if;
  loop -- 처음 날짜에서 세어 31일이 28일로 줄어든 채 굳지 않게 한다
    v_next := (p_due + make_interval(months => v_every * v_step))::date;
    exit when v_next > v_today;
    v_step := v_step + 1;
  end loop;
  update public.owner_dates set due = v_next, told = null where id = p_id;
  return v_next;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_api_cache(p_namespace text, p_keys text[])
 RETURNS TABLE(cache_key text, value jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select c.cache_key, c.value from public.api_cache c
  where c.namespace = p_namespace
    and c.cache_key = any (p_keys)
    and c.expires_at > now();
$function$
;

CREATE OR REPLACE FUNCTION public.get_api_quota()
 RETURNS TABLE(provider text, used integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select q.provider, q.used from public.api_quota q
  where q.quota_date = (now() at time zone 'Asia/Seoul')::date;
$function$
;

CREATE OR REPLACE FUNCTION public.get_jwt_uid()
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid;
$function$
;

CREATE OR REPLACE FUNCTION public.get_nearby_restaurants(user_lat double precision, user_lng double precision, p_radius_meters integer DEFAULT 3000, p_si text DEFAULT NULL::text, p_emd text DEFAULT NULL::text, p_biz text DEFAULT NULL::text, p_avoid text[] DEFAULT NULL::text[], p_keyword text DEFAULT NULL::text)
 RETURNS TABLE(id bigint, store_name text, biz_type text, phone text, road_name text, lot_num text, si text, emd text, lat double precision, lng double precision, main_menu text, est_sodium_mg double precision, is_measurable boolean, certs text, naver_url text, business_days text[], open_time time without time zone, close_time time without time zone, closed_days text, distance_meters double precision)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT r.id, r.store_name, r.biz_type, r.phone, r.road_name, r.lot_num,
         r.si, r.emd, r.lat, r.lng, r.main_menu, r.est_sodium_mg, r.is_measurable,
         r.certs, r.naver_url, r.business_days, r.open_time, r.close_time, r.closed_days,
         ST_Distance(r.geog, ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography) as dist
  FROM public.restaurants r
  WHERE r.is_verified = true AND r.is_closed = false AND r.geog IS NOT NULL
    AND ST_DWithin(r.geog, ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography, p_radius_meters)
    AND (p_si IS NULL OR r.si = p_si) AND (p_emd IS NULL OR r.emd = p_emd)
    AND (p_biz IS NULL OR r.biz_type LIKE '%' || p_biz || '%')
    AND (p_avoid IS NULL OR r.avoid_tags IS NULL OR NOT (r.avoid_tags && p_avoid))
    AND (p_keyword IS NULL OR r.store_name ILIKE '%' || p_keyword || '%' OR r.main_menu ILIKE '%' || p_keyword || '%')
  ORDER BY dist ASC;
END; $function$
;

CREATE OR REPLACE FUNCTION public.give_info_keeper()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.info_keepers (user_id) values (new.user_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, title, body, deeplink)
    values (new.user_id, '정보 지킴이 도장을 받았어요', '알려 주신 식당 정보를 확인해서 반영했어요. 고맙습니다.', '/stamps');
  end if;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.guard_restaurant_owner_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  -- 앱에서 온 직접 수정만 검사한다. 승인·연동 해제 같은 DB 함수와 서버 작업은 current_user가 달라 통과한다
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if not exists (
    select 1 from public.owner_verifications v
     where v.restaurant_id = old.id and v.owner_id = public.get_jwt_uid() and v.status = 'approved'
  ) then
    raise exception '승인된 뒤에 수정할 수 있습니다.';
  end if;
  if new.est_sodium_mg <= 0 or new.est_sodium_mg > 20000 then
    raise exception '나트륨 함량은 1~20,000 사이의 숫자로 입력해 주세요.';
  end if;
  -- 사장님이 적은 값은 실측이 아니라 추정으로 보여 준다
  if new.est_sodium_mg is distinct from old.est_sodium_mg or new.main_menu is distinct from old.main_menu then
    new.is_measurable := false;
  end if;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_provider text; 
  v_nickname text;
BEGIN
  v_provider := COALESCE(new.raw_app_meta_data->>'provider', new.raw_user_meta_data->>'provider', 'email');
  v_nickname := COALESCE(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name',
                         new.raw_user_meta_data->>'preferred_username', '어르신');
  
  -- [v3.2] ON CONFLICT DO NOTHING 추가 (중복 INSERT 방지)
  INSERT INTO public.profiles (id, email, nickname, provider, user_type, onboarding_completed)
  VALUES (new.id, new.email, v_nickname, v_provider, 'member', false)
  ON CONFLICT (id) DO NOTHING;
  
  RETURN new;
END; $function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = public.get_jwt_uid()
      AND user_type = 'admin'
  );
$function$
;

CREATE OR REPLACE FUNCTION public.is_switched_on(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select enabled from public.app_switches where name = p_name), true);
$function$
;

CREATE OR REPLACE FUNCTION public.keep_recent_devices()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.device_tokens
   where id in (select id from public.device_tokens where user_id = new.user_id
                order by created_at desc, id offset 10);
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.limit_owner_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.get_jwt_uid() is not null and new.owner_id is not null then
    perform public.check_open_application(new.owner_id, null);
  end if;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.local_find(p_query text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_query text := lower(regexp_replace(coalesce(p_query, ''), '\s', '', 'g'));
begin
  if public.get_jwt_uid() is null then raise exception '로그인이 필요합니다.'; end if;
  if length(v_query) not between 2 and 40 then return '[]'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('no', t.no, 'store_name', t.store_name, 'road_name', t.road_name, 'lot_num', t.lot_num,
             'si', t.si, 'emd', t.emd, 'certified', public.certified_store_of(t.store_name, t.road_name, t.emd)) order by t.at, length(t.store_name), t.no), '[]')
      from (select l.*, strpos(lower(regexp_replace(l.store_name, '\s', '', 'g')), v_query) as at
              from public.licensed_stores l
             where strpos(lower(regexp_replace(l.store_name, '\s', '', 'g')), v_query) > 0
             order by at, length(l.store_name), l.no limit 10) t
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.local_list()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'no', l.no, 'store_name', l.store_name, 'main_menu', s.main_menu, 'biz_type', l.biz_type, 'heritage', s.heritage,
      'road_name', l.road_name, 'lot_num', l.lot_num, 'si', l.si, 'emd', l.emd, 'lat', l.lat, 'lng', l.lng,
      'licensed_year', extract(year from l.licensed_on)::integer, 'open_as_of', l.as_of, 'penalty_checked_on', s.penalty_checked_on,
      'picks', p.n, 'lines', p.lines, 'tags', p.tags) order by md5(s.id::text || (now() at time zone 'Asia/Seoul')::date)), '[]')
    from public.local_stores s
    join public.licensed_stores l on l.no = s.license_no
   cross join lateral (
     select (select picks from public.local_votes(s.id)) as n,
            coalesce((select jsonb_agg(jsonb_build_object('text', t.line, 'on', to_char(t.created_at at time zone 'Asia/Seoul', 'YYYY-MM')) order by t.id desc)
                        from (select k.* from public.local_picks k join public.profiles u on u.id = k.user_id
                               where k.store_id = s.id and not k.hidden and u.created_at <= now() - interval '7 days' order by k.id desc limit 5) t), '[]') as lines,
            coalesce((select jsonb_agg(t.tag order by t.n desc, t.tag)
                        from (select tag, count(*) as n from public.local_picks k join public.profiles u on u.id = k.user_id cross join unnest(k.tags) tag
                               where k.store_id = s.id and u.created_at <= now() - interval '7 days' group by tag order by n desc, tag limit 3) t), '[]') as tags) p
   where s.status = 'shown' and public.certified_store_of(l.store_name, l.road_name, l.emd) is null;
$function$
;

CREATE OR REPLACE FUNCTION public.local_ready()
 RETURNS TABLE(store_id bigint, ready_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select s.id, case when s.status = 'shown' then (select max(created_at) from public.local_doubts d where d.store_id = s.id)
                    when s.heritage then s.created_at else v.third_at end
    from public.local_stores s
    join public.licensed_stores l on l.no = s.license_no
   cross join lateral public.local_votes(s.id) v
   where (s.status = 'waiting' and (s.heritage or v.picks >= 3) or s.status = 'shown' and v.doubts >= 3 and v.doubts * 2 > v.picks)
     and public.certified_store_of(l.store_name, l.road_name, l.emd) is null;
$function$
;

CREATE OR REPLACE FUNCTION public.local_votes(p_store bigint)
 RETURNS TABLE(picks integer, third_at timestamp with time zone, doubts integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with v as (
    select greatest(p.created_at, u.created_at + interval '7 days') as at
      from public.local_picks p join public.profiles u on u.id = p.user_id
     where p.store_id = p_store and u.created_at <= now() - interval '7 days'
  )
  select (select count(*) from v)::integer,
         (select at from v order by at offset 2 limit 1),
         (select count(*) from public.local_doubts d join public.profiles u on u.id = d.user_id join public.local_stores s on s.id = d.store_id
           where d.store_id = p_store and u.created_at <= now() - interval '7 days' and d.created_at > coalesce(s.decided_at, '-infinity'))::integer;
$function$
;

CREATE OR REPLACE FUNCTION public.log_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.review_log (status, waited_seconds)
  values (new.status, greatest(0, extract(epoch from clock_timestamp() - coalesce(old.updated_at, old.created_at, clock_timestamp())))::integer);
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.log_review_action()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.is_admin() then
    perform public.write_admin_log('review_' || new.status, new.restaurant_id,
      (select coalesce(store_name, '식당') from public.restaurants where id = new.restaurant_id), null, null,
      case when new.status = 'rejected' then new.reject_reason end);
  end if;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.match_foods_by_embedding(query_embedding vector, match_threshold double precision, match_count integer)
 RETURNS TABLE(food_code text, food_name text, similarity double precision)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  match_count := LEAST(match_count, 100);
  RETURN QUERY
  SELECT s.food_code, s.food_name, 1 - (s.food_embedding <=> query_embedding) AS similarity
  FROM public.standard_food_db s
  WHERE s.food_embedding IS NOT NULL AND 1 - (s.food_embedding <=> query_embedding) > match_threshold
  ORDER BY s.food_embedding <=> query_embedding LIMIT match_count;
END; $function$
;

CREATE OR REPLACE FUNCTION public.monitor_age()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select extract(epoch from now() - max(at))::integer from public.monitor_checks;
$function$
;

CREATE OR REPLACE FUNCTION public.monitor_key_ok(p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from vault.decrypted_secrets where name = 'monitor_key' and decrypted_secret = p_key);
$function$
;

CREATE OR REPLACE FUNCTION public.monitor_report()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_hour timestamptz := date_trunc('hour', now());
begin
  if not public.is_admin() then
    raise exception '관리자만 볼 수 있습니다.';
  end if;

  return jsonb_build_object(
    'checked_at', (select max(at) from public.monitor_checks),
    'targets', (
      select coalesce(jsonb_object_agg(target, jsonb_build_object('ok', ok, 'ms', ms, 'checks', checks, 'passed', passed, 'usual_ms', usual_ms)), '{}')
        from (select distinct on (target) target, ok, ms,
                     count(*) over w as checks, count(*) filter (where ok) over w as passed,
                     round(avg(ms) filter (where ok) over w) as usual_ms
                from public.monitor_checks where at > now() - interval '24 hours'
              window w as (partition by target)
               order by target, at desc) t),
    -- 24시간을 30분씩 나눈 칸. 점검이 없던 칸은 checks가 0이다
    'slots', (
      select jsonb_agg(jsonb_build_object('at', s.at, 'checks', coalesce(c.checks, 0), 'failed', c.failed) order by s.at)
        from (select date_bin('30 minutes', now(), 'epoch'::timestamptz) - i * interval '30 minutes' as at from generate_series(0, 47) i) s
        left join (select date_bin('30 minutes', at, 'epoch'::timestamptz) as slot, count(*) as checks,
                          coalesce(jsonb_agg(distinct target) filter (where not ok), '[]') as failed
                     from public.monitor_checks where at > now() - interval '25 hours' group by 1) c on c.slot = s.at),
    'incidents', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.ended_at is not null, t.started_at desc), '[]')
        from (select kind, started_at, ended_at from public.monitor_incidents
               where started_at > now() - interval '30 days' or ended_at is null
               order by ended_at is not null, started_at desc limit 20) t),
    'error_days', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'uses', coalesce(p.uses, 0)) order by d.day)
        from (select v_today - i as day from generate_series(0, 6) i) d
        left join (select (hour at time zone 'Asia/Seoul')::date as day, sum(uses) as uses from public.app_problems
                    where hour > now() - interval '8 days' group by 1) p using (day)),
    'problems', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.uses desc, t.last_at desc), '[]')
        from (select kind, message, sum(uses) as uses, max(last_at) as last_at, min(hour) as first_at,
                     (array_agg(place order by last_at desc))[1] as place,
                     (array_agg(release order by last_at desc))[1] as release,
                     jsonb_agg(distinct screen) as screens
                from public.app_problems where hour >= (v_today - 6)::timestamp at time zone 'Asia/Seoul'
               group by kind, message order by uses desc, last_at desc limit 15) t),
    'speed', (
      select coalesce(jsonb_object_agg(bucket, uses), '{}')
        from (select bucket, sum(uses) as uses from public.app_speed where day > v_today - 7 group by bucket) t),
    'sample', (select to_jsonb(s) from public.monitor_samples s order by at desc limit 1),
    'devices', (select count(*) from public.device_tokens d join public.profiles p on p.id = d.user_id
                 where p.user_type = 'admin' and d.platform = 'web')
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.monitor_save(p_checks jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c_mb constant bigint := 1024 * 1024;
  v_hour timestamptz := date_trunc('hour', now());
  v_s public.monitor_samples;
  v_old public.monitor_samples;
  v_recent integer;
  v_crash integer;
  v_usual numeric;
  v_kind text;
  v_bad boolean;
  v_changes jsonb := '[]';
begin
  perform pg_advisory_xact_lock(hashtext('monitor_save'));

  insert into public.monitor_checks (target, ok, ms)
  select c.target, c.ok, least(greatest(c.ms, 0), 60000)
    from jsonb_to_recordset(p_checks) as c (target text, ok boolean, ms integer);

  insert into public.monitor_samples (chat_used, chat_failed, chat_limit, db_bytes, file_bytes)
  select coalesce(t.used, 0), coalesce(t.failed, 0), t.daily_limit, pg_database_size(current_database()),
         (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects)
    from (select 1) one left join public.ai_chat_usage_total t on t.day = (now() at time zone 'utc')::date
  returning * into v_s;

  -- 한 시간쯤 전 사용량. AI 채팅 횟수는 UTC 0시에 0으로 돌아가므로 같은 날 것만 견준다
  select * into v_old from public.monitor_samples
   where at <= now() - interval '55 minutes' and at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
   order by at desc limit 1;

  select coalesce(sum(uses), 0), coalesce(sum(uses) filter (where kind = 'crash'), 0) into v_recent, v_crash
    from public.app_problems where hour >= v_hour - interval '1 hour';
  select coalesce(sum(uses), 0) / 168.0 into v_usual
    from public.app_problems where hour >= v_hour - interval '169 hours' and hour < v_hour - interval '1 hour';

  for v_kind, v_bad in
    -- 한 번 실패는 잠깐의 끊김일 수 있어 두 번 이어져야 문제로, 세 번 이어 성공해야 끝난 것으로 본다
    select t.target, case when bool_and(not t.ok) filter (where t.n <= 2) then true when bool_and(t.ok) then false end
      from (select target, ok, row_number() over (partition by target order by at desc) as n
              from public.monitor_checks where at > now() - interval '1 hour') t
     where t.n <= 3 group by t.target having count(*) >= 2
    union all
    select 'chat_failed', v_s.chat_failed - coalesce(v_old.chat_failed, 0) >= 3
                      and (v_s.chat_failed - coalesce(v_old.chat_failed, 0)) * 2 >= v_s.chat_used - coalesce(v_old.chat_used, 0)
    union all
    select 'chat_limit', coalesce(v_s.chat_used >= v_s.chat_limit * 0.8, false)
    union all
    -- 최근 1~2시간의 오류가 평소의 3배를 넘거나, 화면이 멈춘 일이 5번 이상
    select 'errors', v_crash >= 5 or (v_recent >= 20 and v_recent >= v_usual * 2 * 3)
    union all
    -- Supabase 무료 요금제 한도(DB 500MB, 파일 1GB)의 80%
    select 'storage', v_s.db_bytes >= 400 * c_mb or v_s.file_bytes >= 800 * c_mb
  loop
    if v_bad then
      insert into public.monitor_incidents (kind) values (v_kind) on conflict (kind) where ended_at is null do nothing;
      if found then
        v_changes := v_changes || jsonb_build_object('kind', v_kind, 'state', 'started');
      end if;
    elsif not v_bad then
      -- 횟수로 보는 문제는 기준값 근처에서 오르내릴 수 있어 한 시간은 이어진 것으로 본다. 알림이 쏟아지지 않는다
      update public.monitor_incidents set ended_at = now()
       where kind = v_kind and ended_at is null
         and (kind in ('site', 'data', 'login', 'chat') or started_at <= now() - interval '1 hour');
      if found then
        v_changes := v_changes || jsonb_build_object('kind', v_kind, 'state', 'ended');
      end if;
    end if;
  end loop;

  delete from public.app_problems where hour < now() - interval '30 days';
  delete from public.app_speed where day < (now() - interval '6 months')::date;
  delete from public.monitor_checks where at < now() - interval '30 days';
  delete from public.monitor_samples where at < now() - interval '30 days';
  delete from public.monitor_incidents where ended_at < now() - interval '6 months';
  return v_changes;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.my_feedback()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') from (
    select f.id, f.kind, f.reason, f.body, f.status, f.reply, f.created_at, f.handled_at, r.store_name
      from public.feedback f left join public.restaurants r on r.id = f.restaurant_id
     where f.user_id = public.get_jwt_uid() order by f.id desc limit 30) t;
$function$
;

CREATE OR REPLACE FUNCTION public.my_local()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'counts_from', (select ((created_at + interval '7 days') at time zone 'Asia/Seoul')::date from public.profiles
                     where id = public.get_jwt_uid() and created_at > now() - interval '7 days'),
    'doubts', (select coalesce(jsonb_agg(store_id), '[]') from public.local_doubts where user_id = public.get_jwt_uid()),
    'picks', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'store_id', s.id, 'store_name', s.store_name, 'line', p.line, 'line_hidden', p.hidden,
               'picks', (select picks from public.local_votes(s.id)), 'heritage', s.heritage,
               'state', case when l.no is null then 'closed'
                             when public.certified_store_of(l.store_name, l.road_name, l.emd) is not null then 'certified'
                             else s.status end) order by p.id desc), '[]')
        from public.local_picks p
        join public.local_stores s on s.id = p.store_id
        left join public.licensed_stores l on l.no = s.license_no
       where p.user_id = public.get_jwt_uid()));
$function$
;

CREATE OR REPLACE FUNCTION public.my_stamps()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select public.get_jwt_uid() as id),
  names as (
    select r.id, jsonb_build_object('id', r.id, 'store_name', r.store_name, 'main_menu', r.main_menu, 'biz_type', r.biz_type,
             'si', r.si, 'region', r.region, 'road_name', r.road_name, 'lot_num', r.lot_num, 'emd', r.emd,
             'shown', coalesce(r.is_verified, false) and not coalesce(r.is_closed, false)) as store
      from public.restaurants r
     where r.id in (select restaurant_id from public.saved_stores where user_id = (select id from me)
                    union select restaurant_id from public.store_visits where user_id = (select id from me))
  )
  select jsonb_build_object(
    'saved', (select coalesce(jsonb_agg(n.store order by s.saved_at desc), '[]')
                from public.saved_stores s join names n on n.id = s.restaurant_id where s.user_id = (select id from me)),
    'places', (select coalesce(jsonb_agg(n.store || jsonb_build_object('visits', v.visits, 'first', v.first, 'last', v.last) order by v.last desc, n.id), '[]')
                 from (select restaurant_id, count(*) as visits, min(visited_on) as first, max(visited_on) as last
                         from public.store_visits where user_id = (select id from me) group by restaurant_id) v
                 join names n on n.id = v.restaurant_id),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'on', v.visited_on, 'store', n.store) order by v.visited_on desc, v.id desc), '[]')
                 from (select * from public.store_visits where user_id = (select id from me) order by visited_on desc, id desc limit 30) v
                 join names n on n.id = v.restaurant_id),
    'keeper', exists (select 1 from public.info_keepers where user_id = (select id from me)),
    'today', (now() at time zone 'Asia/Seoul')::date);
$function$
;

CREATE OR REPLACE FUNCTION public.my_store_desk(p_store bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select public.get_jwt_uid() as id, (now() at time zone 'Asia/Seoul')::date as today)
  select jsonb_build_object(
    'today', (select jsonb_build_object('status', t.status, 'from', t.from_day, 'to', t.to_day, 'note', t.note)
                from public.store_today t, me where t.restaurant_id = p_store and t.owner_id = me.id and t.to_day >= me.today),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'hidden', n.hidden, 'at', n.created_at) order by n.created_at desc), '[]')
               from (select * from public.store_news where restaurant_id = p_store and owner_id = (select id from me)
                      order by created_at desc limit 50) n),
    'dates', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'due', d.due, 'every', d.every_months) order by d.due, d.title), '[]')
                from public.owner_dates d, me where d.restaurant_id = p_store and d.owner_id = me.id),
    'menus', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'price', m.price, 'servings', m.servings,
                       'extra', m.extra, 'items', m.items, 'memo', m.memo) order by m.updated_at desc), '[]')
                from public.menu_notes m, me where m.restaurant_id = p_store and m.owner_id = me.id));
$function$
;

CREATE OR REPLACE FUNCTION public.my_supply_orders(p_store bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'day', o.ordered_on, 'items', o.items) order by o.ordered_on desc, o.updated_at desc), '[]')
    from (select * from public.supply_orders
           where restaurant_id = p_store and owner_id = public.get_jwt_uid()
           order by ordered_on desc, updated_at desc limit 120) o;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_owner_dates()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with near as (
    select d.id, d.due - t.day as days, case when d.due <= t.day then 0 when d.due <= t.day + 7 then 7 else 30 end as stage
      from public.owner_dates d cross join (select (now() at time zone 'Asia/Seoul')::date as day) t
     where d.due <= t.day + 30
  ), marked as (
    update public.owner_dates d set told = n.stage from near n
     where d.id = n.id and (d.told is null or n.stage < d.told)
    returning d.owner_id, d.title, n.days
  )
  insert into public.notifications (user_id, title, body, deeplink)
  select owner_id,
    case when days < 0 then title || ' 날짜가 지났어요' when days = 0 then '오늘이에요: ' || title else title || ' ' || days || '일 남았어요' end,
    '챙겼으면 사장님 라운지에서 눌러 주세요.', '/owner'
    from marked;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_saved_changes()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with changed as (
    select s.user_id, s.restaurant_id, s.seen, f.face, r.store_name
      from public.saved_stores s join public.restaurants r on r.id = s.restaurant_id
     cross join lateral (select public.store_face(r) as face) f
     where s.seen is distinct from f.face
  ), marked as (
    update public.saved_stores s set seen = c.face from changed c
     where s.user_id = c.user_id and s.restaurant_id = c.restaurant_id
  )
  insert into public.notifications (user_id, title, body, deeplink)
  select user_id,
    case when not (face ->> 'shown')::boolean then '저장한 식당을 지금은 볼 수 없어요'
         when not (seen ->> 'shown')::boolean then '저장한 식당을 다시 볼 수 있어요'
         when seen -> 'certs' <> face -> 'certs' then '저장한 식당의 인증이 바뀌었어요'
         else '저장한 식당의 영업시간이 바뀌었어요' end,
    store_name || case when not (face ->> 'shown')::boolean then ': 문을 닫았거나 인증이 끝났을 수 있어요. 가기 전에 가게에 확인해 주세요.'
         when not (seen ->> 'shown')::boolean then ': 눌러서 지금 정보를 확인해 보세요.'
         when seen -> 'certs' <> face -> 'certs' then ': 눌러서 지금 받은 인증을 확인해 보세요.'
         else ': 눌러서 영업시간과 휴무일을 확인해 보세요.' end,
    case when (face ->> 'shown')::boolean then '/r/' || restaurant_id else '/stamps' end
    from changed
   where (seen ->> 'shown')::boolean or (face ->> 'shown')::boolean;
$function$
;

CREATE OR REPLACE FUNCTION public.protect_privilege_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := public.get_jwt_uid();
BEGIN
  IF NEW.user_type IS DISTINCT FROM OLD.user_type THEN
    IF NEW.user_type = 'admin' OR OLD.user_type = 'admin' THEN
      IF v_uid IS NOT NULL THEN NEW.user_type := OLD.user_type; END IF;
      RETURN NEW;
    END IF;
    IF OLD.user_type = 'owner' AND NEW.user_type = 'member' THEN RETURN NEW; END IF;
    IF OLD.user_type = 'member' AND NEW.user_type = 'owner' THEN
      IF NOT public.is_admin() AND v_uid IS NOT NULL THEN NEW.user_type := OLD.user_type; END IF;
      RETURN NEW;
    END IF;
  END IF;
  RETURN NEW;
END; $function$
;

CREATE OR REPLACE FUNCTION public.recent_market_prices()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('item', l.item, 'variety', l.variety, 'day', l.day, 'price', l.price, 'before', b.price)), '[]')
    from (select distinct on (item, variety) * from public.market_prices
           where day > (now() at time zone 'Asia/Seoul')::date - 14 order by item, variety, day desc) l
    left join lateral (
      select m.price from public.market_prices m
       where m.item = l.item and m.variety = l.variety and m.day between l.day - 10 and l.day - 6
       order by m.day desc limit 1) b on true;
$function$
;

CREATE OR REPLACE FUNCTION public.record_health(p_release text, p_speed integer DEFAULT NULL::integer, p_problems jsonb DEFAULT '[]'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c_screens constant text[] := array['home', 'detail', 'login', 'signup', 'mypage', 'owner', 'admin', 'etc'];
  v_hour timestamptz := date_trunc('hour', now());
  v_release text := case when p_release ~ '^[a-z0-9]{1,12}$' then p_release else 'etc' end;
begin
  if p_speed between 0 and 120000 then
    insert into public.app_speed as t (day, bucket, uses)
    values ((now() at time zone 'Asia/Seoul')::date,
            case when p_speed <= 1000 then 1 when p_speed <= 1800 then 2 when p_speed <= 3000 then 3 else 4 end, 1)
    on conflict (day, bucket) do update set uses = t.uses + 1;
  end if;

  if jsonb_typeof(p_problems) is distinct from 'array' or jsonb_array_length(p_problems) not between 1 and 10 then
    return;
  end if;

  -- 가짜 오류를 쏟아부어도 저장 공간이 차지 않게 한 시간에 200가지까지만 새로 받는다
  insert into public.app_problems as t (hour, key, kind, screen, message, place, release, uses)
  select v_hour, md5(concat_ws('|', kind, screen, message, place, v_release)), kind, screen, message, place, v_release, 1
    from (
      select distinct p.kind,
             case when p.screen = any (c_screens) then p.screen else 'etc' end as screen,
             -- 앱에서 한 번 지우고 보내지만, 이메일과 긴 숫자는 여기서도 지운다
             left(regexp_replace(regexp_replace(p.message, '[^\s@]+@[^\s@]+', '[메일]', 'g'), '\d{5,}', '#', 'g'), 200) as message,
             left(coalesce(p.place, ''), 120) as place
        from jsonb_to_recordset(p_problems) as p (kind text, screen text, message text, place text)
       where p.kind in ('error', 'crash', 'server') and length(p.message) > 0
    ) s
   where (select count(*) from public.app_problems where hour = v_hour) < 200
      or exists (select 1 from public.app_problems x
                  where x.hour = v_hour and x.key = md5(concat_ws('|', s.kind, s.screen, s.message, s.place, v_release)))
   order by 2
  on conflict (hour, key) do update set uses = least(t.uses + 1, 1000000), last_at = now();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.record_usage(p_visit uuid, p_visitor uuid, p_source text, p_device text, p_installed boolean, p_member boolean, p_screens jsonb, p_stores bigint[] DEFAULT '{}'::bigint[], p_actions jsonb DEFAULT '[]'::jsonb, p_reasons jsonb DEFAULT '[]'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c_screens constant text[] := array['home', 'detail', 'login', 'signup', 'mypage', 'owner'];
  c_actions constant text[] := array['directions', 'call', 'kakaomap', 'reserve'];
  c_reasons constant text[] := array['chat', 'health', 'owner', 'mypage', 'direct'];
  v_now timestamptz := now();
  v_room integer;   -- 지난 기록 뒤로 실제 흐른 시간. 이보다 긴 사용 시간은 받지 않는다
  v_old_views integer;
  v_views integer;
  v_seconds integer;
begin
  if p_visit is null or p_visitor is null or jsonb_typeof(p_screens) is distinct from 'array'
     or jsonb_array_length(p_screens) > 10 or cardinality(p_stores) > 50
     or jsonb_typeof(p_actions) is distinct from 'array' or jsonb_array_length(p_actions) > 10
     or jsonb_typeof(p_reasons) is distinct from 'array' or jsonb_array_length(p_reasons) > 10 then
    return;
  end if;

  select v.views, ceil(extract(epoch from v_now - v.last_seen_at))::integer + 5
    into v_old_views, v_room
    from public.usage_visits v where v.id = p_visit for update;

  if not found then
    -- 자동 프로그램이 가짜 방문을 쏟아부어도 저장 공간이 차지 않게 새 방문을 1분에 300건, 24시간에 3,000건까지만 받는다
    -- 하루 방문이 2,000건을 넘기 시작하면 3,000을 늘린다 (6개월 치가 쌓이므로 DB 남은 용량을 먼저 확인)
    if (select count(*) >= 3000 or count(*) filter (where started_at > v_now - interval '1 minute') >= 300
          from public.usage_visits where started_at > v_now - interval '1 day') then
      return;
    end if;
    v_old_views := 0;
    v_room := 120;
    insert into public.usage_visits (id, visitor_id, source, device, installed)
    values (
      p_visit, p_visitor,
      case when p_source ~ '^[a-z0-9가-힣._-]{1,60}$' then p_source else 'etc' end,
      case when p_device in ('mobile', 'tablet', 'desktop') then p_device else 'desktop' end,
      coalesce(p_installed, false)
    ) on conflict (id) do nothing;
    -- 6개월 지난 기록은 지운다
    delete from public.usage_visits where started_at < v_now - interval '6 months';
    delete from public.usage_store_views where day < (v_now - interval '6 months')::date;
    delete from public.usage_reasons where day < (v_now - interval '6 months')::date;
  end if;

  if v_old_views >= 1000 then
    return;
  end if;

  with input as (
    select s.screen,
           least(greatest(coalesce(sum(s.views), 0), 0), 100)::integer as views,
           least(greatest(coalesce(sum(s.seconds), 0), 0), v_room)::integer as seconds
      from jsonb_to_recordset(p_screens) as s (screen text, views integer, seconds integer)
     where s.screen = any (c_screens)
     group by s.screen
  ), saved as (
    insert into public.usage_screens as t (visit_id, screen, views, seconds)
    select p_visit, screen, views, seconds from input
    on conflict (visit_id, screen) do update
      set views = t.views + excluded.views, seconds = t.seconds + excluded.seconds
  )
  select coalesce(sum(views), 0), least(coalesce(sum(seconds), 0), v_room) into v_views, v_seconds from input;

  update public.usage_visits
     set last_seen_at = v_now,
         views = views + v_views,
         seconds = seconds + v_seconds,
         is_member = is_member or coalesce(p_member, false)
   where id = p_visit;

  insert into public.usage_store_views as t (day, store_id, views)
  select (v_now at time zone 'Asia/Seoul')::date, r.id, 1
    from public.restaurants r
   where r.id = any (p_stores) and r.is_verified and not r.is_closed
   order by r.id
  on conflict (day, store_id) do update set views = t.views + 1;

  insert into public.usage_actions as t (visit_id, action, uses)
  select p_visit, a.action, least(greatest(sum(a.uses), 1), 50)::integer
    from jsonb_to_recordset(p_actions) as a (action text, uses integer)
   where a.action = any (c_actions)
   group by a.action
  on conflict (visit_id, action) do update set uses = t.uses + excluded.uses;

  insert into public.usage_reasons as t (day, kind, reason, uses)
  select distinct (v_now at time zone 'Asia/Seoul')::date, a.kind, a.reason, 1
    from jsonb_to_recordset(p_reasons) as a (kind text, reason text)
   where a.kind in ('login', 'signup') and a.reason = any (c_reasons)
   order by 1, 2, 3
  on conflict (day, kind, reason) do update set uses = t.uses + 1;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reject_restaurant(p_verification_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_restaurant_id bigint; v_owner_id uuid; v_is_public boolean;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION '관리자만 반려할 수 있습니다.'; END IF;
  UPDATE public.owner_verifications SET status = 'rejected', reject_reason = p_reason, updated_at = now()
   WHERE id = p_verification_id AND status = 'pending' RETURNING restaurant_id, owner_id INTO v_restaurant_id, v_owner_id;
  IF NOT FOUND THEN RAISE EXCEPTION '이미 처리되었거나 찾을 수 없는 심사 요청입니다.'; END IF;
  SELECT is_verified INTO v_is_public FROM public.restaurants WHERE id = v_restaurant_id;
  IF v_is_public = true THEN UPDATE public.restaurants SET owner_id = NULL WHERE id = v_restaurant_id AND owner_id = v_owner_id; END IF;
END; $function$
;

CREATE OR REPLACE FUNCTION public.remove_local_pick(p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_store bigint;
begin
  delete from public.local_picks where id = p_id and user_id = public.get_jwt_uid() returning store_id into v_store;
  -- 아무도 추천하지 않고 관리자가 정한 적도 없는 식당은 남겨 두지 않는다
  delete from public.local_stores s where s.id = v_store and s.status = 'waiting' and s.decided_at is null and not s.heritage
     and not exists (select 1 from public.local_picks where store_id = s.id);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.remove_visit(p_id bigint)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.store_visits where id = p_id and user_id = public.get_jwt_uid();
$function$
;

CREATE OR REPLACE FUNCTION public.save_market_prices(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_count integer;
begin
  insert into public.market_prices (item, variety, day, price)
  select r.item, r.variety, r.day, r.price from jsonb_to_recordset(p_rows) r (item text, variety text, day date, price integer)
  on conflict (item, variety, day) do update set price = excluded.price;
  get diagnostics v_count = row_count;
  delete from public.market_prices where day < (now() at time zone 'Asia/Seoul')::date - 60;
  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.save_menu_note(p_id uuid, p_store bigint, p_name text, p_price integer, p_servings integer, p_extra integer, p_items jsonb, p_memo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_name text := btrim(coalesce(p_name, ''));
  v_memo text := btrim(coalesce(p_memo, ''));
  v_items jsonb;
begin
  if p_id is null or length(v_name) not between 1 and 30 then raise exception '메뉴 이름을 30자 안으로 적어 주세요.'; end if;
  if p_price not between 1 and 10000000 or p_servings is null or p_servings not between 1 and 1000
     or p_extra is null or p_extra not between 0 and 1000000 then
    raise exception '가격과 그릇 수를 확인해 주세요.';
  end if;
  if length(v_memo) > 500 then raise exception '메모를 500자 안으로 적어 주세요.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 40 then raise exception '재료를 40개까지 적어 주세요.'; end if;
  -- 숫자로 바꾸기 전에 모양부터 본다. 정해 둔 칸만 저장한다
  if exists (
    select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) <> 'object'
        or jsonb_typeof(i -> 'name') is distinct from 'string' or length(btrim(i ->> 'name')) not between 1 and 30
        or jsonb_typeof(i -> 'unit') is distinct from 'string' or length(i ->> 'unit') > 20
        or coalesce(i ->> 'measure', '') not in ('g', 'ml', '개')
        or coalesce(i ->> 'price', '0') !~ '^\d{1,8}$'
        or coalesce(i ->> 'size', '') !~ '^\d{1,7}(\.\d{1,2})?$' or coalesce(i ->> 'size', '') ~ '^0+(\.0+)?$'
        or coalesce(i ->> 'use', '') !~ '^\d{1,7}(\.\d{1,2})?$'
  ) then
    raise exception '재료의 이름, 가격, 양을 확인해 주세요.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', btrim(i ->> 'name'), 'unit', btrim(i ->> 'unit'), 'measure', i ->> 'measure',
           'price', nullif((i ->> 'price')::integer, 0), 'size', (i ->> 'size')::numeric, 'use', (i ->> 'use')::numeric) order by n), '[]')
    into v_items from jsonb_array_elements(p_items) with ordinality t (i, n);
  if (select count(*) from public.menu_notes where restaurant_id = p_store and owner_id = v_uid and id <> p_id) >= 100 then
    raise exception '메뉴는 100개까지 적을 수 있어요.';
  end if;
  insert into public.menu_notes as m (id, restaurant_id, owner_id, name, price, servings, extra, items, memo)
  values (p_id, p_store, v_uid, v_name, p_price, p_servings, p_extra, v_items, v_memo)
  on conflict (id) do update set name = excluded.name, price = excluded.price, servings = excluded.servings, extra = excluded.extra,
    items = excluded.items, memo = excluded.memo, updated_at = now()
    where m.owner_id = v_uid and m.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.save_owner_date(p_id uuid, p_store bigint, p_kind text, p_title text, p_due date, p_every integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_title text := btrim(coalesce(p_title, ''));
begin
  if p_id is null or p_kind is null or p_kind not in ('hygiene', 'health', 'cert', 'etc') or length(v_title) not between 1 and 30 then
    raise exception '무엇을 챙길지 30자 안으로 적어 주세요.';
  end if;
  if p_due is null or p_due < v_today - 730 or p_due > v_today + 3650 then raise exception '날짜를 확인해 주세요.'; end if;
  if p_every is not null and p_every not in (1, 3, 6, 12, 24) then raise exception '반복 주기를 확인해 주세요.'; end if;
  if (select count(*) from public.owner_dates where restaurant_id = p_store and owner_id = v_uid and id <> p_id) >= 60 then
    raise exception '60개까지 적을 수 있어요. 지난 것을 지우고 다시 적어 주세요.';
  end if;
  insert into public.owner_dates as d (id, restaurant_id, owner_id, kind, title, due, every_months)
  values (p_id, p_store, v_uid, p_kind, v_title, p_due, p_every)
  on conflict (id) do update set kind = excluded.kind, title = excluded.title, due = excluded.due, every_months = excluded.every_months,
    told = case when d.due = excluded.due then d.told end
    where d.owner_id = v_uid and d.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.save_store(p_store bigint, p_saved boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not coalesce(p_saved, false) then
    delete from public.saved_stores where user_id = v_uid and restaurant_id = p_store;
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('save:' || v_uid::text, 0));
  if (select count(*) from public.saved_stores where user_id = v_uid) >= 300 then
    raise exception '식당은 300곳까지 저장할 수 있어요. 안 가는 곳을 지우고 다시 저장해 주세요.';
  end if;
  insert into public.saved_stores (user_id, restaurant_id, seen)
  select v_uid, r.id, public.store_face(r) from public.restaurants r
   where r.id = p_store and r.is_verified and not r.is_closed
  on conflict do nothing;
  if not found and not exists (select 1 from public.saved_stores where user_id = v_uid and restaurant_id = p_store) then
    raise exception '식당을 찾을 수 없습니다.';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.save_supply_order(p_id uuid, p_store bigint, p_day date, p_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_items jsonb;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (
    select 1 from public.restaurants r
      join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id and v.status = 'approved'
     where r.id = p_store and r.owner_id = v_uid and not r.is_closed
  ) then
    raise exception '승인된 가게에서만 기록할 수 있습니다.';
  end if;
  if p_id is null or p_day is null or p_day > v_today or p_day < v_today - 730 then
    raise exception '발주한 날짜를 확인해 주세요.';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 60 then
    raise exception '품목을 1개에서 60개까지 적어 주세요.';
  end if;
  -- 숫자로 바꾸기 전에 모양부터 본다. 정해 둔 네 칸만 저장한다
  if exists (
    select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) <> 'object'
        or jsonb_typeof(i -> 'name') is distinct from 'string' or length(btrim(i ->> 'name')) not between 1 and 30
        or jsonb_typeof(i -> 'unit') is distinct from 'string' or length(btrim(i ->> 'unit')) not between 1 and 20
        or coalesce(i ->> 'qty', '') !~ '^\d{1,4}(\.\d)?$' or coalesce(i ->> 'qty', '') ~ '^0+(\.0)?$'
        or coalesce(i ->> 'price', '0') !~ '^\d{1,8}$'
  ) then
    raise exception '품목 이름, 단위, 수량, 가격을 확인해 주세요.';
  end if;
  select jsonb_agg(jsonb_build_object('name', btrim(i ->> 'name'), 'unit', btrim(i ->> 'unit'),
           'qty', (i ->> 'qty')::numeric, 'price', nullif((i ->> 'price')::integer, 0)) order by n)
    into v_items from jsonb_array_elements(p_items) with ordinality t (i, n);

  if (select count(*) from public.supply_orders where restaurant_id = p_store and owner_id = v_uid and ordered_on = p_day and id <> p_id) >= 20 then
    raise exception '하루에 20번까지 기록할 수 있습니다.';
  end if;
  insert into public.supply_orders as o (id, restaurant_id, owner_id, ordered_on, items)
  values (p_id, p_store, v_uid, p_day, v_items)
  on conflict (id) do update set ordered_on = excluded.ordered_on, items = excluded.items, updated_at = now()
    where o.owner_id = v_uid and o.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.send_feedback(p_kind text, p_reason text, p_body text DEFAULT ''::text, p_store bigint DEFAULT NULL::bigint, p_contact text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_contact text := btrim(coalesce(p_contact, ''));
  v_sent integer;
begin
  perform public.assert_switched_on('feedback', '지금은 신고와 문의를 받지 않고 있어요. 잠시 후 다시 시도해 주세요.');
  if p_kind = 'report' then
    if p_reason is null or p_reason not in ('closed', 'phone', 'hours', 'menu', 'location', 'cert', 'etc')
       or not exists (select 1 from public.restaurants where id = p_store and is_verified and not is_closed) then
      raise exception '신고 내용을 확인해 주세요.';
    end if;
  elsif p_kind = 'inquiry' then
    if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
    if p_reason is null or p_reason not in ('use', 'error', 'store', 'privacy', 'etc') or v_body = '' then
      raise exception '문의 내용을 적어 주세요.';
    end if;
  elsif p_kind = 'rights' then
    if p_reason is null or p_reason not in ('copyright', 'portrait', 'trademark', 'defamation', 'etc') or v_body = '' then
      raise exception '신고 내용을 적어 주세요.';
    end if;
    if length(v_contact) not between 5 and 100 then raise exception '답을 받을 이메일이나 전화번호를 적어 주세요.'; end if;
    if p_store is not null and not exists (select 1 from public.restaurants where id = p_store) then
      raise exception '식당을 찾을 수 없습니다.';
    end if;
    v_uid := null; -- 답은 적어 준 연락처로 한다. 회원 번호와 잇지 않아 탈퇴해도 분쟁 기록이 남는다
  else
    raise exception '요청이 올바르지 않습니다.';
  end if;
  if length(v_body) > 1000 or (p_reason = 'etc' and v_body = '') then
    raise exception '내용을 1,000자 안으로 적어 주세요.';
  end if;

  -- 장난으로 저장 공간을 채우지 못하게 한다: 종류마다 회원은 하루 10건, 누구인지 모르는 신고는 모두 합쳐 하루 200건
  perform pg_advisory_xact_lock(hashtextextended('feedback:' || coalesce(v_uid::text, p_kind), 0));
  select count(*) into v_sent from public.feedback
   where kind = p_kind and user_id is not distinct from v_uid and created_at > now() - interval '1 day';
  if v_sent >= (case when v_uid is null then 200 else 10 end) then
    raise exception '오늘 보낼 수 있는 횟수를 넘었어요. 내일 다시 시도해 주세요.';
  end if;

  -- 같은 식당에 같은 내용이 열려 있으면 한 건으로 둔다
  if p_kind = 'report' and v_body = '' and exists (
    select 1 from public.feedback where restaurant_id = p_store and reason = p_reason and body = '' and status = 'open'
  ) then
    return;
  end if;
  insert into public.feedback (kind, restaurant_id, user_id, reason, body, contact)
  values (p_kind, case when p_kind <> 'inquiry' then p_store end, v_uid, p_reason, v_body, case when p_kind = 'rights' then v_contact end);
  -- 전체 성과의 '문의 완료'
  if p_kind = 'inquiry' then
    insert into public.external_daily as d (metric, day, value) values ('inquiry_done', (now() at time zone 'Asia/Seoul')::date, 1)
    on conflict (metric, day) do update set value = d.value + 1;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.send_local_pick(p_no text, p_tags text[], p_line text, p_honest boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
  v_line text := btrim(regexp_replace(coalesce(p_line, ''), '\s+', ' ', 'g'));
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  l public.licensed_stores;
  v_store bigint;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  perform public.assert_switched_on('local', '지금은 식당 추천을 받지 않고 있어요. 잠시 후 다시 시도해 주세요.');
  if p_honest is not true then raise exception '내 가게나 지인의 가게가 아니고 대가를 받지 않았는지 확인해 주세요.'; end if;
  if coalesce(cardinality(p_tags), 0) not between 1 and 5
     or not p_tags <@ array['handmade', 'one_menu', 'steady', 'fresh', 'generous'] then
    raise exception '좋았던 점을 하나 이상 골라 주세요.';
  end if;
  if length(v_line) not between 5 and 40 then raise exception '소개를 5자에서 40자 사이로 적어 주세요.'; end if;
  if v_line ~* '(https?:|www\.|\.com|\.kr|@|[0-9]{2,4}[- .]?[0-9]{3,4}[- .]?[0-9]{4})' then
    raise exception '소개에는 전화번호나 인터넷 주소를 적을 수 없어요.';
  end if;

  select * into l from public.licensed_stores where no = p_no;
  if l.no is null then raise exception '영업 중인 식당에서 찾지 못했어요. 식당을 다시 골라 주세요.'; end if;
  if public.certified_store_of(l.store_name, l.road_name, l.emd) is not null then
    raise exception '이미 인증 식당으로 소개하고 있는 곳이에요.';
  end if;
  if exists (select 1 from public.local_picks p join public.local_stores s on s.id = p.store_id where s.license_no = p_no and p.user_id = v_uid) then
    raise exception '이미 추천한 식당이에요.';
  end if;

  insert into public.local_pick_usage as u (user_id, day, used) values (v_uid, v_today, 1)
  on conflict (user_id, day) do update set used = u.used + 1 where u.used < 5;
  if not found then raise exception '하루에 5곳까지 추천할 수 있어요. 내일 다시 추천해 주세요.'; end if;
  delete from public.local_pick_usage where user_id = v_uid and day < v_today;

  insert into public.local_stores (license_no, store_name) values (l.no, l.store_name)
  on conflict (license_no) do update set store_name = excluded.store_name returning id into v_store;
  -- 건강 효과를 말하는 글은 우선 숨긴다. 관리자가 읽고 다시 보이게 할 수 있다
  insert into public.local_picks (store_id, user_id, tags, line, hidden)
  values (v_store, v_uid, (select array_agg(distinct t) from unnest(p_tags) t), v_line,
          v_line ~ '(혈압|혈당|당뇨|신장|콩팥|항암|암에|암이|치료|완치|효능|효과|낫는|나았|나아졌|병이|약이 되|다이어트|살이 빠)');
  delete from public.local_doubts where store_id = v_store and user_id = v_uid;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_store_today(p_store bigint, p_status text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.assert_my_store(p_store);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_note text := nullif(btrim(p_note), '');
  v_from date := case when p_status = 'closed' then coalesce(p_from, v_today) else v_today end;
  v_to date := case when p_status = 'closed' then coalesce(p_to, p_from, v_today) else v_today end;
begin
  if p_status is null then
    delete from public.store_today where restaurant_id = p_store;
    return;
  end if;
  if p_status not in ('closed', 'sold_out', 'hours') then raise exception '영업 상태를 확인해 주세요.'; end if;
  if v_to < v_today or v_from > v_to or v_from > v_today + 60 or v_to - v_from > 60 then
    raise exception '쉬는 날짜를 확인해 주세요. 60일 안으로 적을 수 있어요.';
  end if;
  if length(v_note) > 60 then raise exception '안내를 60자 안으로 적어 주세요.'; end if;
  if p_status = 'hours' and v_note is null then raise exception '바뀐 영업시간을 적어 주세요.'; end if;
  perform public.assert_plain_words(v_note);
  insert into public.store_today as t (restaurant_id, owner_id, status, from_day, to_day, note)
  values (p_store, v_uid, p_status, v_from, v_to, v_note)
  on conflict (restaurant_id) do update set owner_id = excluded.owner_id, status = excluded.status, from_day = excluded.from_day,
    to_day = excluded.to_day, note = excluded.note, updated_at = now();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.store_board(p_store bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'today', (select jsonb_build_object('status', t.status, 'from', t.from_day, 'to', t.to_day, 'note', t.note) from public.store_today t
               where t.restaurant_id = r.id and t.to_day >= (now() at time zone 'Asia/Seoul')::date),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.created_at) order by n.created_at desc), '[]')
               from (select * from public.store_news where restaurant_id = r.id and not hidden and created_at > now() - interval '60 days'
                      order by created_at desc limit 3) n))
    from public.restaurants r where r.id = p_store and r.is_verified and not r.is_closed;
$function$
;

CREATE OR REPLACE FUNCTION public.store_face(r restaurants)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'shown', coalesce(r.is_verified, false) and not coalesce(r.is_closed, false),
    'certs', (select coalesce(jsonb_agg(distinct btrim(c)), '[]')
                from regexp_split_to_table(translate(coalesce(r.certs, ''), '{}"', ''), ',') c where btrim(c) <> ''),
    'hours', jsonb_build_array(r.open_time, r.close_time, nullif(btrim(r.closed_days), '')));
$function$
;

CREATE OR REPLACE FUNCTION public.stores_off_today()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_object_agg(t.restaurant_id, t.status), '{}')
    from public.store_today t join public.restaurants r on r.id = t.restaurant_id and r.is_verified and not r.is_closed
   where (now() at time zone 'Asia/Seoul')::date between t.from_day and t.to_day;
$function$
;

CREATE OR REPLACE FUNCTION public.submit_owner_review(p_restaurant_id bigint, p_biz_reg_number text, p_biz_reg_url text, p_cert_paths jsonb, p_info jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := public.get_jwt_uid();
  v_public boolean;
  v_days text[];
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  select is_verified into v_public from public.restaurants
   where id = p_restaurant_id and owner_id = v_uid and not is_closed for update;
  if not found then raise exception '내가 신청한 가게가 아닙니다.'; end if;
  if exists (select 1 from public.owner_verifications
              where restaurant_id = p_restaurant_id and owner_id = v_uid and status = 'approved') then
    raise exception '이미 승인된 가게입니다.';
  end if;

  if coalesce(p_biz_reg_number, '') !~ '^\d{3}-?\d{2}-?\d{5}$' then
    raise exception '사업자등록번호 형식이 올바르지 않습니다.';
  end if;
  -- 서류는 내 폴더에 올린 것만
  if coalesce(p_biz_reg_url, '') !~ ('^' || v_uid || '/biz/[^/]+$')
     or jsonb_typeof(p_cert_paths) is distinct from 'object'
     or exists (select 1 from jsonb_each(p_cert_paths) c
                 where c.key not in ('food_safety', 'model_restaurant', 'low_sodium', 'safe_restaurant')
                    or (c.value <> 'null' and (c.value #>> '{}') !~ ('^' || v_uid || '/certs/[^/]+$'))) then
    raise exception '서류를 다시 올려 주세요.';
  end if;
  if jsonb_typeof(p_info) is distinct from 'object' or length(p_info::text) > 4000
     or (not v_public and coalesce(btrim(p_info ->> 'store_name'), '') = '')
     or coalesce(p_info ->> 'phone', '') !~ '^(0\d{1,2}-?\d{3,4}-?\d{4})?$' then
    raise exception '가게 정보를 확인해 주세요.';
  end if;

  if v_public then
    -- 손님이 이미 보고 있는 가게: 승인할 때까지 화면은 그대로 둔다
    select jsonb_object_agg(key, value) into p_info from jsonb_each(p_info)
     where key in ('biz_type', 'phone', 'business_days', 'open_time', 'close_time', 'closed_days');
  else
    if jsonb_typeof(p_info -> 'business_days') = 'array' then
      v_days := array(select jsonb_array_elements_text(p_info -> 'business_days'));
    end if;
    update public.restaurants set
      store_name = p_info ->> 'store_name', biz_type = p_info ->> 'biz_type', phone = p_info ->> 'phone',
      road_name = p_info ->> 'road_name', lot_num = p_info ->> 'lot_num', si = p_info ->> 'si', emd = p_info ->> 'emd',
      lat = (p_info ->> 'lat')::float8, lng = (p_info ->> 'lng')::float8, business_days = v_days,
      open_time = (p_info ->> 'open_time')::time, close_time = (p_info ->> 'close_time')::time,
      closed_days = p_info ->> 'closed_days', certs = p_info ->> 'certs'
     where id = p_restaurant_id;
    p_info := null;
  end if;

  insert into public.owner_verifications as v
    (restaurant_id, owner_id, biz_reg_number, biz_reg_url, cert_paths, requested_info, status, updated_at)
  values (p_restaurant_id, v_uid, p_biz_reg_number, p_biz_reg_url, p_cert_paths, p_info, 'pending', clock_timestamp())
  on conflict (restaurant_id, owner_id) do update
    set biz_reg_number = excluded.biz_reg_number, biz_reg_url = excluded.biz_reg_url, cert_paths = excluded.cert_paths,
        requested_info = excluded.requested_info, status = 'pending', updated_at = excluded.updated_at;
end; $function$
;

CREATE OR REPLACE FUNCTION public.update_restaurant_geog()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.lat IS NOT NULL AND NEW.lng IS NOT NULL THEN
    NEW.geog = ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  ELSE
    NEW.geog = NULL;
  END IF;
  RETURN NEW;
END; $function$
;

CREATE OR REPLACE FUNCTION public.usage_report(p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_first date;
  v_from timestamptz;
  v_prev_from timestamptz;
  v_prev_to timestamptz;
begin
  if not public.is_admin() then
    raise exception '관리자만 볼 수 있습니다.';
  end if;
  if p_days is null or p_days not in (1, 7, 30, 90) then
    raise exception '볼 수 없는 기간입니다.';
  end if;

  v_first := v_today - (p_days - 1);
  v_from := v_first::timestamp at time zone 'Asia/Seoul';
  v_prev_from := v_from - make_interval(days => p_days);
  v_prev_to := now() - make_interval(days => p_days);

  return jsonb_build_object(
    'since', (select min(started_at) from public.usage_visits),
    'online', (select count(distinct visitor_id) from public.usage_visits
                where started_at > now() - interval '1 day' and last_seen_at > now() - interval '5 minutes'),
    'now', public.usage_totals(v_from, now()),
    'prev', public.usage_totals(v_prev_from, v_prev_to),
    'days', (
      select jsonb_agg(jsonb_build_object(
               'day', d.day, 'visitors', coalesce(t.visitors, 0), 'visits', coalesce(t.visits, 0),
               'views', coalesce(t.views, 0), 'avg_seconds', coalesce(t.avg_seconds, 0)) order by d.day)
        from (select v_first + i as day from generate_series(0, p_days - 1) i) d
        left join (
          select (started_at at time zone 'Asia/Seoul')::date as day, count(distinct visitor_id) as visitors,
                 count(*) as visits, sum(views) as views, round(avg(seconds)) as avg_seconds
            from public.usage_visits where started_at >= v_from group by 1
        ) t using (day)),
    'hours', (
      select jsonb_agg(coalesce(t.visits, 0) order by h)
        from generate_series(0, 23) h
        left join (
          select extract(hour from started_at at time zone 'Asia/Seoul')::integer as hour, count(*) as visits
            from public.usage_visits where started_at >= v_from group by 1
        ) t on t.hour = h),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('key', source, 'count', n) order by n desc, source), '[]')
        from (select source, count(*) as n from public.usage_visits
               where started_at >= v_from group by source order by n desc, source limit 100) t),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('key', device, 'count', n) order by n desc), '[]')
        from (select device, count(*) as n from public.usage_visits where started_at >= v_from group by device) t),
    'screens', (
      select coalesce(jsonb_agg(jsonb_build_object('key', screen, 'count', n, 'avg_seconds', avg_seconds) order by n desc), '[]')
        from (select s.screen, sum(s.views) as n, round(sum(s.seconds)::numeric / greatest(sum(s.views), 1)) as avg_seconds
                from public.usage_screens s join public.usage_visits v on v.id = s.visit_id
               where v.started_at >= v_from group by s.screen) t),
    'stores', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', store_name, 'count', n) order by n desc, id), '[]')
        from (select r.id, r.store_name, sum(u.views) as n
                from public.usage_store_views u join public.restaurants r on r.id = u.store_id
               where u.day >= v_first group by r.id, r.store_name order by n desc, r.id limit 10) t)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.usage_totals(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'visitors', count(distinct v.visitor_id),
    'new_visitors', count(distinct v.visitor_id) filter (where not exists (
      select 1 from public.usage_visits o where o.visitor_id = v.visitor_id and o.started_at < p_from)),
    'visits', count(*),
    'member_visits', count(*) filter (where v.is_member),
    'short_visits', count(*) filter (where v.views <= 1 and v.seconds < 10),
    'views', coalesce(sum(v.views), 0),
    'avg_seconds', coalesce(round(avg(v.seconds)), 0),
    'signups', (select count(*) from public.profiles p where p.created_at >= p_from and p.created_at < p_to))
  from public.usage_visits v
  where v.started_at >= p_from and v.started_at < p_to;
$function$
;

CREATE OR REPLACE FUNCTION public.use_ai_chat_quota(p_user_id uuid, p_user_limit integer, p_total_limit integer)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_day date := (now() at time zone 'utc')::date;
begin
  if not public.is_switched_on('chat') then
    return 'off';
  end if;
  if exists (select 1 from public.ai_chat_usage_total where day = v_day and used >= p_total_limit) then
    return 'total';
  end if;

  insert into public.ai_chat_usage as u (user_id, day, used) values (p_user_id, v_day, 1)
  on conflict (user_id, day) do update set used = u.used + 1 where u.used < p_user_limit;
  if not found then
    return 'user';
  end if;

  insert into public.ai_chat_usage_total as t (day, used, daily_limit) values (v_day, 1, p_total_limit)
  on conflict (day) do update set used = t.used + 1, daily_limit = p_total_limit where t.used < p_total_limit;
  if not found then
    return 'total';
  end if;

  delete from public.ai_chat_usage where user_id = p_user_id and day < v_day;
  return 'ok';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.use_api_quota(p_user_id uuid, p_name text, p_user_limit integer, p_total_limit integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
begin
  if (select coalesce(sum(used), 0) from public.api_usage where day = v_day and name = p_name) >= p_total_limit then
    return false;
  end if;
  insert into public.api_usage as u (day, name, user_id, used) values (v_day, p_name, p_user_id, 1)
  on conflict (day, name, user_id) do update set used = u.used + 1 where u.used < p_user_limit;
  if not found then
    return false;
  end if;
  delete from public.api_usage where user_id = p_user_id and day < v_day;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.write_admin_log(p_action text, p_target bigint, p_title text, p_before jsonb DEFAULT NULL::jsonb, p_after jsonb DEFAULT NULL::jsonb, p_note text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  insert into public.admin_log (admin_id, action, target_id, title, before, after, note)
  values (public.get_jwt_uid(), p_action, p_target, p_title, p_before, p_after, nullif(btrim(p_note), ''))
  returning id;
$function$
;

create view public.restaurants_public with (security_invoker=true) as
 SELECT id,
    store_name,
    biz_type,
    phone,
    road_name,
    lot_num,
    si,
    emd,
    lat,
    lng,
    main_menu,
    est_sodium_mg,
    is_measurable,
    certs,
    naver_url,
    business_days,
    open_time,
    close_time,
    closed_days
   FROM restaurants
  WHERE ((is_verified = true) AND (is_closed = false));

CREATE TRIGGER log_review AFTER UPDATE OF status ON public.owner_verifications FOR EACH ROW WHEN (((old.status = 'pending'::text) AND (new.status = ANY (ARRAY['approved'::text, 'rejected'::text])))) EXECUTE FUNCTION log_review();

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();

CREATE TRIGGER protect_privilege_change BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION protect_privilege_change();

CREATE TRIGGER tr_auto_create_verification AFTER INSERT ON public.restaurants FOR EACH ROW EXECUTE FUNCTION auto_create_verification_request();

CREATE TRIGGER tr_block_app_write BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON public.spatial_ref_sys FOR EACH STATEMENT EXECUTE FUNCTION api_guard.block_app_write();

CREATE TRIGGER tr_clear_owner_desk AFTER UPDATE OF owner_id ON public.restaurants FOR EACH ROW WHEN (((old.owner_id IS NOT NULL) AND (old.owner_id IS DISTINCT FROM new.owner_id))) EXECUTE FUNCTION clear_owner_desk();

CREATE TRIGGER tr_clear_supply_orders AFTER UPDATE OF owner_id ON public.restaurants FOR EACH ROW WHEN (((old.owner_id IS NOT NULL) AND (old.owner_id IS DISTINCT FROM new.owner_id))) EXECUTE FUNCTION clear_supply_orders();

CREATE TRIGGER tr_give_info_keeper AFTER UPDATE OF status ON public.feedback FOR EACH ROW WHEN (((old.status = 'open'::text) AND (new.status = 'done'::text) AND (new.kind = 'report'::text) AND (new.user_id IS NOT NULL))) EXECUTE FUNCTION give_info_keeper();

CREATE TRIGGER tr_guard_restaurant_owner_update BEFORE UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION guard_restaurant_owner_update();

CREATE TRIGGER tr_keep_recent_devices AFTER INSERT ON public.device_tokens FOR EACH ROW EXECUTE FUNCTION keep_recent_devices();

CREATE TRIGGER tr_limit_owner_insert BEFORE INSERT ON public.restaurants FOR EACH ROW EXECUTE FUNCTION limit_owner_insert();

CREATE TRIGGER tr_log_review_action AFTER UPDATE OF status ON public.owner_verifications FOR EACH ROW WHEN (((old.status = 'pending'::text) AND (new.status = ANY (ARRAY['approved'::text, 'rejected'::text])))) EXECUTE FUNCTION log_review_action();

CREATE TRIGGER tr_update_restaurant_geog BEFORE INSERT OR UPDATE OF lat, lng ON public.restaurants FOR EACH ROW EXECUTE FUNCTION update_restaurant_geog();

alter table public.admin_log enable row level security;

alter table public.ai_chat_consents enable row level security;

alter table public.ai_chat_usage enable row level security;

alter table public.ai_chat_usage_total enable row level security;

alter table public.api_cache enable row level security;

alter table public.api_quota enable row level security;

alter table public.api_usage enable row level security;

alter table public.app_problems enable row level security;

alter table public.app_speed enable row level security;

alter table public.app_switches enable row level security;

alter table public.device_tokens enable row level security;

alter table public.external_daily enable row level security;

alter table public.feedback enable row level security;

alter table public.info_keepers enable row level security;

alter table public.licensed_stores enable row level security;

alter table public.local_doubts enable row level security;

alter table public.local_pick_usage enable row level security;

alter table public.local_picks enable row level security;

alter table public.local_stores enable row level security;

alter table public.market_prices enable row level security;

alter table public.menu_notes enable row level security;

alter table public.monitor_checks enable row level security;

alter table public.monitor_incidents enable row level security;

alter table public.monitor_samples enable row level security;

alter table public.notices enable row level security;

alter table public.notifications enable row level security;

alter table public.owner_dates enable row level security;

alter table public.owner_verifications enable row level security;

alter table public.pipeline_checkpoints enable row level security;

alter table public.pipeline_raw_batches enable row level security;

alter table public.pipeline_seen_ids enable row level security;

alter table public.profiles enable row level security;

alter table public.restaurants enable row level security;

alter table public.review_log enable row level security;

alter table public.saved_stores enable row level security;

alter table public.standard_food_db enable row level security;

alter table public.store_news enable row level security;

alter table public.store_today enable row level security;

alter table public.store_visits enable row level security;

alter table public.supply_orders enable row level security;

alter table public.usage_actions enable row level security;

alter table public.usage_reasons enable row level security;

alter table public.usage_screens enable row level security;

alter table public.usage_store_views enable row level security;

alter table public.usage_visits enable row level security;

alter table public.user_health enable row level security;

create policy ai_chat_consents_delete on public.ai_chat_consents as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));

create policy ai_chat_consents_insert on public.ai_chat_consents as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));

create policy ai_chat_consents_select on public.ai_chat_consents as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));

create policy device_tokens_all on public.device_tokens as PERMISSIVE for ALL to public using ((get_jwt_uid() = user_id)) with check ((get_jwt_uid() = user_id));

create policy notifications_all on public.notifications as PERMISSIVE for ALL to public using ((get_jwt_uid() = user_id)) with check ((get_jwt_uid() = user_id));

create policy business_docs_admin_delete on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'business_docs'::text) AND ( SELECT is_admin() AS is_admin) AND (EXISTS ( SELECT 1
   FROM owner_verifications v
  WHERE ((v.status <> 'pending'::text) AND ((v.biz_reg_url = objects.name) OR (EXISTS ( SELECT 1
           FROM jsonb_each_text(COALESCE(v.cert_paths, '{}'::jsonb)) c(key, value)
          WHERE (c.value = objects.name))))))) AND (NOT (EXISTS ( SELECT 1
   FROM owner_verifications v
  WHERE ((v.status = 'pending'::text) AND ((v.biz_reg_url = objects.name) OR (EXISTS ( SELECT 1
           FROM jsonb_each_text(COALESCE(v.cert_paths, '{}'::jsonb)) c(key, value)
          WHERE (c.value = objects.name))))))))));

create policy business_docs_delete on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'business_docs'::text) AND ((storage.foldername(name))[1] = (( SELECT get_jwt_uid() AS get_jwt_uid))::text) AND (NOT (EXISTS ( SELECT 1
   FROM owner_verifications v
  WHERE ((v.owner_id = ( SELECT get_jwt_uid() AS get_jwt_uid)) AND (v.status <> 'rejected'::text) AND ((v.biz_reg_url = objects.name) OR (EXISTS ( SELECT 1
           FROM jsonb_each_text(COALESCE(v.cert_paths, '{}'::jsonb)) c(key, value)
          WHERE (c.value = objects.name))))))))));

create policy business_docs_insert on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'business_docs'::text) AND (name ~ '^[0-9a-f-]+/(biz|certs)/[^/]+$'::text) AND ((storage.foldername(name))[1] = (( SELECT get_jwt_uid() AS get_jwt_uid))::text)));

create policy business_docs_select on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'business_docs'::text) AND (((storage.foldername(name))[1] = (( SELECT get_jwt_uid() AS get_jwt_uid))::text) OR ( SELECT is_admin() AS is_admin))));

create policy verifications_select on public.owner_verifications as PERMISSIVE for SELECT to public using (((get_jwt_uid() = owner_id) OR is_admin()));

create policy profiles_insert on public.profiles as PERMISSIVE for INSERT to public with check (((get_jwt_uid() = id) AND (user_type = 'member'::text)));

create policy profiles_select on public.profiles as PERMISSIVE for SELECT to public using (((get_jwt_uid() = id) OR is_admin()));

create policy profiles_update on public.profiles as PERMISSIVE for UPDATE to public using ((get_jwt_uid() = id)) with check ((get_jwt_uid() = id));

create policy restaurants_insert on public.restaurants as PERMISSIVE for INSERT to public with check (((get_jwt_uid() = owner_id) AND (is_verified = false) AND (is_closed = false)));

create policy restaurants_select on public.restaurants as PERMISSIVE for SELECT to authenticated using ((((is_verified = true) AND (is_closed = false)) OR (get_jwt_uid() = owner_id) OR is_admin()));

create policy restaurants_select_public on public.restaurants as PERMISSIVE for SELECT to anon using ((is_verified AND (NOT is_closed)));

create policy restaurants_update on public.restaurants as PERMISSIVE for UPDATE to public using (((get_jwt_uid() = owner_id) OR is_admin())) with check (((get_jwt_uid() = owner_id) OR is_admin()));

create policy food_db_select on public.standard_food_db as PERMISSIVE for SELECT to public using (true);

create policy food_db_write on public.standard_food_db as PERMISSIVE for ALL to public using (is_admin()) with check (is_admin());

create policy user_health_all on public.user_health as PERMISSIVE for ALL to public using ((get_jwt_uid() = id)) with check ((get_jwt_uid() = id));

revoke all on table public.admin_log from public, anon, authenticated, service_role;

revoke all on sequence public.admin_log_id_seq from public, anon, authenticated, service_role;

revoke all on table public.ai_chat_consents from public, anon, authenticated, service_role;

revoke all on table public.ai_chat_usage from public, anon, authenticated, service_role;

revoke all on table public.ai_chat_usage_total from public, anon, authenticated, service_role;

revoke all on table public.api_cache from public, anon, authenticated, service_role;

revoke all on table public.api_quota from public, anon, authenticated, service_role;

revoke all on table public.api_usage from public, anon, authenticated, service_role;

revoke all on table public.app_problems from public, anon, authenticated, service_role;

revoke all on table public.app_speed from public, anon, authenticated, service_role;

revoke all on table public.app_switches from public, anon, authenticated, service_role;

revoke all on table public.device_tokens from public, anon, authenticated, service_role;

revoke all on table public.external_daily from public, anon, authenticated, service_role;

revoke all on table public.feedback from public, anon, authenticated, service_role;

revoke all on sequence public.feedback_id_seq from public, anon, authenticated, service_role;

revoke all on table public.info_keepers from public, anon, authenticated, service_role;

revoke all on table public.licensed_stores from public, anon, authenticated, service_role;

revoke all on table public.local_doubts from public, anon, authenticated, service_role;

revoke all on table public.local_pick_usage from public, anon, authenticated, service_role;

revoke all on table public.local_picks from public, anon, authenticated, service_role;

revoke all on sequence public.local_picks_id_seq from public, anon, authenticated, service_role;

revoke all on table public.local_stores from public, anon, authenticated, service_role;

revoke all on sequence public.local_stores_id_seq from public, anon, authenticated, service_role;

revoke all on table public.market_prices from public, anon, authenticated, service_role;

revoke all on table public.menu_notes from public, anon, authenticated, service_role;

revoke all on table public.monitor_checks from public, anon, authenticated, service_role;

revoke all on table public.monitor_incidents from public, anon, authenticated, service_role;

revoke all on sequence public.monitor_incidents_id_seq from public, anon, authenticated, service_role;

revoke all on table public.monitor_samples from public, anon, authenticated, service_role;

revoke all on table public.notices from public, anon, authenticated, service_role;

revoke all on sequence public.notices_id_seq from public, anon, authenticated, service_role;

revoke all on table public.notifications from public, anon, authenticated, service_role;

revoke all on table public.owner_dates from public, anon, authenticated, service_role;

revoke all on table public.owner_verifications from public, anon, authenticated, service_role;

revoke all on table public.pipeline_checkpoints from public, anon, authenticated, service_role;

revoke all on table public.pipeline_raw_batches from public, anon, authenticated, service_role;

revoke all on table public.pipeline_seen_ids from public, anon, authenticated, service_role;

revoke all on table public.profiles from public, anon, authenticated, service_role;

revoke all on table public.restaurants from public, anon, authenticated, service_role;

revoke all on sequence public.restaurants_id_seq from public, anon, authenticated, service_role;

revoke all on table public.restaurants_public from public, anon, authenticated, service_role;

revoke all on table public.review_log from public, anon, authenticated, service_role;

revoke all on sequence public.review_log_id_seq from public, anon, authenticated, service_role;

revoke all on table public.saved_stores from public, anon, authenticated, service_role;

revoke all on table public.standard_food_db from public, anon, authenticated, service_role;

revoke all on table public.store_news from public, anon, authenticated, service_role;

revoke all on table public.store_today from public, anon, authenticated, service_role;

revoke all on table public.store_visits from public, anon, authenticated, service_role;

revoke all on sequence public.store_visits_id_seq from public, anon, authenticated, service_role;

revoke all on table public.supply_orders from public, anon, authenticated, service_role;

revoke all on table public.usage_actions from public, anon, authenticated, service_role;

revoke all on table public.usage_reasons from public, anon, authenticated, service_role;

revoke all on table public.usage_screens from public, anon, authenticated, service_role;

revoke all on table public.usage_store_views from public, anon, authenticated, service_role;

revoke all on table public.usage_visits from public, anon, authenticated, service_role;

revoke all on table public.user_health from public, anon, authenticated, service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.admin_log to service_role;

grant SELECT, UPDATE, USAGE on sequence public.admin_log_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.admin_log_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.admin_log_id_seq to service_role;

grant DELETE, SELECT on table public.ai_chat_consents to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.ai_chat_consents to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.ai_chat_usage to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.ai_chat_usage_total to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.api_cache to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.api_quota to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.api_usage to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.app_problems to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.app_speed to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.app_switches to service_role;

grant DELETE, SELECT on table public.device_tokens to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.device_tokens to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.external_daily to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.feedback to service_role;

grant SELECT, UPDATE, USAGE on sequence public.feedback_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.feedback_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.feedback_id_seq to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.info_keepers to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.licensed_stores to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.local_doubts to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.local_pick_usage to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.local_picks to service_role;

grant SELECT, UPDATE, USAGE on sequence public.local_picks_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.local_picks_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.local_picks_id_seq to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.local_stores to service_role;

grant SELECT, UPDATE, USAGE on sequence public.local_stores_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.local_stores_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.local_stores_id_seq to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.market_prices to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.menu_notes to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.monitor_checks to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.monitor_incidents to service_role;

grant SELECT, UPDATE, USAGE on sequence public.monitor_incidents_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.monitor_incidents_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.monitor_incidents_id_seq to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.monitor_samples to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.notices to service_role;

grant SELECT, UPDATE, USAGE on sequence public.notices_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.notices_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.notices_id_seq to service_role;

grant SELECT on table public.notifications to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.notifications to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.owner_dates to service_role;

grant SELECT on table public.owner_verifications to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.owner_verifications to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.pipeline_checkpoints to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.pipeline_raw_batches to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.pipeline_seen_ids to service_role;

grant SELECT on table public.profiles to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.profiles to service_role;

grant SELECT on table public.restaurants to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.restaurants to service_role;

grant SELECT, UPDATE, USAGE on sequence public.restaurants_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.restaurants_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.restaurants_id_seq to service_role;

grant SELECT on table public.restaurants_public to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.restaurants_public to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.review_log to service_role;

grant SELECT, UPDATE, USAGE on sequence public.review_log_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.review_log_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.review_log_id_seq to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.saved_stores to service_role;

grant SELECT on table public.standard_food_db to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.standard_food_db to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.store_news to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.store_today to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.store_visits to service_role;

grant SELECT, UPDATE, USAGE on sequence public.store_visits_id_seq to anon;

grant SELECT, UPDATE, USAGE on sequence public.store_visits_id_seq to authenticated;

grant SELECT, UPDATE, USAGE on sequence public.store_visits_id_seq to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.supply_orders to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.usage_actions to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.usage_reasons to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.usage_screens to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.usage_store_views to service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.usage_visits to service_role;

grant DELETE, INSERT, SELECT, UPDATE on table public.user_health to authenticated;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.user_health to service_role;

grant INSERT (user_id) on public.ai_chat_consents to authenticated;

grant INSERT (user_id, token, platform, keys) on public.device_tokens to authenticated;

grant UPDATE (user_id, token, platform, keys) on public.device_tokens to authenticated;

grant UPDATE (is_read) on public.notifications to authenticated;

grant INSERT (id, email, nickname, provider, user_type, onboarding_completed) on public.profiles to authenticated;

grant UPDATE (onboarding_completed, terms_agreed, location_agreed, privacy_agreed, disclaimer_agreed, agreed_version, agreed_at, updated_at) on public.profiles to authenticated;

grant SELECT (id, store_name, si, emd, region, road_name, lot_num, main_menu, biz_type, lat, lng, certs, avoid_tags, naver_url, est_sodium_mg, is_measurable, phone, business_days, open_time, close_time, closed_days, is_verified, is_closed) on public.restaurants to anon;

grant INSERT (store_name, si, emd, road_name, lot_num, biz_type, lat, lng, certs, owner_id, phone, business_days, open_time, close_time, closed_days) on public.restaurants to authenticated;

grant UPDATE (si, emd, region, road_name, lot_num, main_menu, lat, lng, avoid_tags, est_sodium_mg, phone, business_days, open_time, close_time, closed_days) on public.restaurants to authenticated;

revoke all on function add_store_news(uuid,bigint,text) from public, anon, authenticated, service_role;

revoke all on function add_visit(bigint) from public, anon, authenticated, service_role;

revoke all on function admin_add_notice(text,text,timestamp with time zone,timestamp with time zone) from public, anon, authenticated, service_role;

revoke all on function admin_close_feedback(bigint,text,text) from public, anon, authenticated, service_role;

revoke all on function admin_decide_local(bigint,boolean,text,boolean) from public, anon, authenticated, service_role;

revoke all on function admin_done_chore(text) from public, anon, authenticated, service_role;

revoke all on function admin_edit_store(bigint,jsonb,jsonb,text) from public, anon, authenticated, service_role;

revoke all on function admin_end_notice(bigint) from public, anon, authenticated, service_role;

revoke all on function admin_feedback(boolean,bigint) from public, anon, authenticated, service_role;

revoke all on function admin_finish_licenses(date,integer) from public, anon, authenticated, service_role;

revoke all on function admin_hide_local_line(bigint,boolean) from public, anon, authenticated, service_role;

revoke all on function admin_hide_news(uuid,boolean) from public, anon, authenticated, service_role;

revoke all on function admin_insights(integer) from public, anon, authenticated, service_role;

revoke all on function admin_load_licenses(jsonb,date) from public, anon, authenticated, service_role;

revoke all on function admin_local(text) from public, anon, authenticated, service_role;

revoke all on function admin_logs(bigint,bigint) from public, anon, authenticated, service_role;

revoke all on function admin_notices() from public, anon, authenticated, service_role;

revoke all on function admin_set_switch(text,boolean,text) from public, anon, authenticated, service_role;

revoke all on function admin_show_store(bigint,boolean,text) from public, anon, authenticated, service_role;

revoke all on function admin_store(bigint) from public, anon, authenticated, service_role;

revoke all on function admin_store_news(bigint) from public, anon, authenticated, service_role;

revoke all on function admin_stores(text,text,integer) from public, anon, authenticated, service_role;

revoke all on function admin_todo() from public, anon, authenticated, service_role;

revoke all on function admin_undo(bigint) from public, anon, authenticated, service_role;

revoke all on function api_guard.block_app_write() from public, anon, authenticated, service_role;

revoke all on function api_guard.check_request() from public, anon, authenticated, service_role;

revoke all on function app_state() from public, anon, authenticated, service_role;

revoke all on function approve_restaurant(uuid,timestamp with time zone) from public, anon, authenticated, service_role;

revoke all on function assert_admin() from public, anon, authenticated, service_role;

revoke all on function assert_my_store(bigint) from public, anon, authenticated, service_role;

revoke all on function assert_plain_words(text) from public, anon, authenticated, service_role;

revoke all on function assert_switched_on(text,text) from public, anon, authenticated, service_role;

revoke all on function auto_create_verification_request() from public, anon, authenticated, service_role;

revoke all on function cancel_claim(bigint) from public, anon, authenticated, service_role;

revoke all on function certified_store_of(text,text,text) from public, anon, authenticated, service_role;

revoke all on function change_store(bigint,jsonb,jsonb,text,text) from public, anon, authenticated, service_role;

revoke all on function check_open_application(uuid,bigint) from public, anon, authenticated, service_role;

revoke all on function claim_restaurant(bigint) from public, anon, authenticated, service_role;

revoke all on function clear_owner_desk() from public, anon, authenticated, service_role;

revoke all on function clear_review_docs(uuid) from public, anon, authenticated, service_role;

revoke all on function clear_supply_orders() from public, anon, authenticated, service_role;

revoke all on function consume_api_quota(text,integer,integer) from public, anon, authenticated, service_role;

revoke all on function count_ai_chat_failure() from public, anon, authenticated, service_role;

revoke all on function delete_menu_note(uuid) from public, anon, authenticated, service_role;

revoke all on function delete_owner_date(uuid) from public, anon, authenticated, service_role;

revoke all on function delete_store_news(uuid) from public, anon, authenticated, service_role;

revoke all on function delete_supply_order(uuid) from public, anon, authenticated, service_role;

revoke all on function disconnect_store(bigint,text) from public, anon, authenticated, service_role;

revoke all on function doubt_local(bigint,boolean) from public, anon, authenticated, service_role;

revoke all on function finish_owner_date(uuid,date) from public, anon, authenticated, service_role;

revoke all on function get_api_cache(text,text[]) from public, anon, authenticated, service_role;

revoke all on function get_api_quota() from public, anon, authenticated, service_role;

revoke all on function get_jwt_uid() from public, anon, authenticated, service_role;

revoke all on function get_nearby_restaurants(double precision,double precision,integer,text,text,text,text[],text) from public, anon, authenticated, service_role;

revoke all on function give_info_keeper() from public, anon, authenticated, service_role;

revoke all on function guard_restaurant_owner_update() from public, anon, authenticated, service_role;

revoke all on function handle_new_user() from public, anon, authenticated, service_role;

revoke all on function is_admin() from public, anon, authenticated, service_role;

revoke all on function is_switched_on(text) from public, anon, authenticated, service_role;

revoke all on function keep_recent_devices() from public, anon, authenticated, service_role;

revoke all on function limit_owner_insert() from public, anon, authenticated, service_role;

revoke all on function local_find(text) from public, anon, authenticated, service_role;

revoke all on function local_list() from public, anon, authenticated, service_role;

revoke all on function local_ready() from public, anon, authenticated, service_role;

revoke all on function local_votes(bigint) from public, anon, authenticated, service_role;

revoke all on function log_review() from public, anon, authenticated, service_role;

revoke all on function log_review_action() from public, anon, authenticated, service_role;

revoke all on function match_foods_by_embedding(vector,double precision,integer) from public, anon, authenticated, service_role;

revoke all on function monitor_age() from public, anon, authenticated, service_role;

revoke all on function monitor_key_ok(text) from public, anon, authenticated, service_role;

revoke all on function monitor_report() from public, anon, authenticated, service_role;

revoke all on function monitor_save(jsonb) from public, anon, authenticated, service_role;

revoke all on function my_feedback() from public, anon, authenticated, service_role;

revoke all on function my_local() from public, anon, authenticated, service_role;

revoke all on function my_stamps() from public, anon, authenticated, service_role;

revoke all on function my_store_desk(bigint) from public, anon, authenticated, service_role;

revoke all on function my_supply_orders(bigint) from public, anon, authenticated, service_role;

revoke all on function notify_owner_dates() from public, anon, authenticated, service_role;

revoke all on function notify_saved_changes() from public, anon, authenticated, service_role;

revoke all on function protect_privilege_change() from public, anon, authenticated, service_role;

revoke all on function recent_market_prices() from public, anon, authenticated, service_role;

revoke all on function record_health(text,integer,jsonb) from public, anon, authenticated, service_role;

revoke all on function record_usage(uuid,uuid,text,text,boolean,boolean,jsonb,bigint[],jsonb,jsonb) from public, anon, authenticated, service_role;

revoke all on function reject_restaurant(uuid,text) from public, anon, authenticated, service_role;

revoke all on function remove_local_pick(bigint) from public, anon, authenticated, service_role;

revoke all on function remove_visit(bigint) from public, anon, authenticated, service_role;

revoke all on function save_market_prices(jsonb) from public, anon, authenticated, service_role;

revoke all on function save_menu_note(uuid,bigint,text,integer,integer,integer,jsonb,text) from public, anon, authenticated, service_role;

revoke all on function save_owner_date(uuid,bigint,text,text,date,integer) from public, anon, authenticated, service_role;

revoke all on function save_store(bigint,boolean) from public, anon, authenticated, service_role;

revoke all on function save_supply_order(uuid,bigint,date,jsonb) from public, anon, authenticated, service_role;

revoke all on function send_feedback(text,text,text,bigint,text) from public, anon, authenticated, service_role;

revoke all on function send_local_pick(text,text[],text,boolean) from public, anon, authenticated, service_role;

revoke all on function set_store_today(bigint,text,date,date,text) from public, anon, authenticated, service_role;

revoke all on function store_board(bigint) from public, anon, authenticated, service_role;

revoke all on function store_face(restaurants) from public, anon, authenticated, service_role;

revoke all on function stores_off_today() from public, anon, authenticated, service_role;

revoke all on function submit_owner_review(bigint,text,text,jsonb,jsonb) from public, anon, authenticated, service_role;

revoke all on function update_restaurant_geog() from public, anon, authenticated, service_role;

revoke all on function usage_report(integer) from public, anon, authenticated, service_role;

revoke all on function usage_totals(timestamp with time zone,timestamp with time zone) from public, anon, authenticated, service_role;

revoke all on function use_ai_chat_quota(uuid,integer,integer) from public, anon, authenticated, service_role;

revoke all on function use_api_quota(uuid,text,integer,integer) from public, anon, authenticated, service_role;

revoke all on function write_admin_log(text,bigint,text,jsonb,jsonb,text) from public, anon, authenticated, service_role;

grant execute on function add_store_news(uuid,bigint,text) to authenticated;

grant execute on function add_store_news(uuid,bigint,text) to service_role;

grant execute on function add_visit(bigint) to authenticated;

grant execute on function add_visit(bigint) to service_role;

grant execute on function admin_add_notice(text,text,timestamp with time zone,timestamp with time zone) to authenticated;

grant execute on function admin_add_notice(text,text,timestamp with time zone,timestamp with time zone) to service_role;

grant execute on function admin_close_feedback(bigint,text,text) to authenticated;

grant execute on function admin_close_feedback(bigint,text,text) to service_role;

grant execute on function admin_decide_local(bigint,boolean,text,boolean) to authenticated;

grant execute on function admin_decide_local(bigint,boolean,text,boolean) to service_role;

grant execute on function admin_done_chore(text) to authenticated;

grant execute on function admin_done_chore(text) to service_role;

grant execute on function admin_edit_store(bigint,jsonb,jsonb,text) to authenticated;

grant execute on function admin_edit_store(bigint,jsonb,jsonb,text) to service_role;

grant execute on function admin_end_notice(bigint) to authenticated;

grant execute on function admin_end_notice(bigint) to service_role;

grant execute on function admin_feedback(boolean,bigint) to authenticated;

grant execute on function admin_feedback(boolean,bigint) to service_role;

grant execute on function admin_finish_licenses(date,integer) to authenticated;

grant execute on function admin_finish_licenses(date,integer) to service_role;

grant execute on function admin_hide_local_line(bigint,boolean) to authenticated;

grant execute on function admin_hide_local_line(bigint,boolean) to service_role;

grant execute on function admin_hide_news(uuid,boolean) to authenticated;

grant execute on function admin_hide_news(uuid,boolean) to service_role;

grant execute on function admin_insights(integer) to authenticated;

grant execute on function admin_insights(integer) to service_role;

grant execute on function admin_load_licenses(jsonb,date) to authenticated;

grant execute on function admin_load_licenses(jsonb,date) to service_role;

grant execute on function admin_local(text) to authenticated;

grant execute on function admin_local(text) to service_role;

grant execute on function admin_logs(bigint,bigint) to authenticated;

grant execute on function admin_logs(bigint,bigint) to service_role;

grant execute on function admin_notices() to authenticated;

grant execute on function admin_notices() to service_role;

grant execute on function admin_set_switch(text,boolean,text) to authenticated;

grant execute on function admin_set_switch(text,boolean,text) to service_role;

grant execute on function admin_show_store(bigint,boolean,text) to authenticated;

grant execute on function admin_show_store(bigint,boolean,text) to service_role;

grant execute on function admin_store(bigint) to authenticated;

grant execute on function admin_store(bigint) to service_role;

grant execute on function admin_store_news(bigint) to authenticated;

grant execute on function admin_store_news(bigint) to service_role;

grant execute on function admin_stores(text,text,integer) to authenticated;

grant execute on function admin_stores(text,text,integer) to service_role;

grant execute on function admin_todo() to authenticated;

grant execute on function admin_todo() to service_role;

grant execute on function admin_undo(bigint) to authenticated;

grant execute on function admin_undo(bigint) to service_role;

grant execute on function api_guard.block_app_write() to public;

grant execute on function api_guard.check_request() to anon;

grant execute on function api_guard.check_request() to authenticated;

grant execute on function api_guard.check_request() to service_role;

grant execute on function app_state() to anon;

grant execute on function app_state() to authenticated;

grant execute on function app_state() to service_role;

grant execute on function approve_restaurant(uuid,timestamp with time zone) to authenticated;

grant execute on function approve_restaurant(uuid,timestamp with time zone) to service_role;

grant execute on function assert_admin() to service_role;

grant execute on function assert_my_store(bigint) to service_role;

grant execute on function assert_plain_words(text) to service_role;

grant execute on function assert_switched_on(text,text) to service_role;

grant execute on function auto_create_verification_request() to public;

grant execute on function auto_create_verification_request() to anon;

grant execute on function auto_create_verification_request() to authenticated;

grant execute on function auto_create_verification_request() to service_role;

grant execute on function cancel_claim(bigint) to authenticated;

grant execute on function cancel_claim(bigint) to service_role;

grant execute on function certified_store_of(text,text,text) to service_role;

grant execute on function change_store(bigint,jsonb,jsonb,text,text) to service_role;

grant execute on function check_open_application(uuid,bigint) to service_role;

grant execute on function claim_restaurant(bigint) to authenticated;

grant execute on function claim_restaurant(bigint) to service_role;

grant execute on function clear_owner_desk() to service_role;

grant execute on function clear_review_docs(uuid) to authenticated;

grant execute on function clear_review_docs(uuid) to service_role;

grant execute on function clear_supply_orders() to service_role;

grant execute on function consume_api_quota(text,integer,integer) to service_role;

grant execute on function count_ai_chat_failure() to service_role;

grant execute on function delete_menu_note(uuid) to authenticated;

grant execute on function delete_menu_note(uuid) to service_role;

grant execute on function delete_owner_date(uuid) to authenticated;

grant execute on function delete_owner_date(uuid) to service_role;

grant execute on function delete_store_news(uuid) to authenticated;

grant execute on function delete_store_news(uuid) to service_role;

grant execute on function delete_supply_order(uuid) to authenticated;

grant execute on function delete_supply_order(uuid) to service_role;

grant execute on function disconnect_store(bigint,text) to authenticated;

grant execute on function disconnect_store(bigint,text) to service_role;

grant execute on function doubt_local(bigint,boolean) to authenticated;

grant execute on function doubt_local(bigint,boolean) to service_role;

grant execute on function finish_owner_date(uuid,date) to authenticated;

grant execute on function finish_owner_date(uuid,date) to service_role;

grant execute on function get_api_cache(text,text[]) to service_role;

grant execute on function get_api_quota() to service_role;

grant execute on function get_jwt_uid() to authenticated;

grant execute on function get_jwt_uid() to service_role;

grant execute on function get_nearby_restaurants(double precision,double precision,integer,text,text,text,text[],text) to authenticated;

grant execute on function get_nearby_restaurants(double precision,double precision,integer,text,text,text,text[],text) to service_role;

grant execute on function give_info_keeper() to service_role;

grant execute on function guard_restaurant_owner_update() to public;

grant execute on function guard_restaurant_owner_update() to anon;

grant execute on function guard_restaurant_owner_update() to authenticated;

grant execute on function guard_restaurant_owner_update() to service_role;

grant execute on function handle_new_user() to public;

grant execute on function handle_new_user() to anon;

grant execute on function handle_new_user() to authenticated;

grant execute on function handle_new_user() to service_role;

grant execute on function is_admin() to authenticated;

grant execute on function is_admin() to service_role;

grant execute on function is_switched_on(text) to service_role;

grant execute on function keep_recent_devices() to service_role;

grant execute on function limit_owner_insert() to service_role;

grant execute on function local_find(text) to authenticated;

grant execute on function local_find(text) to service_role;

grant execute on function local_list() to anon;

grant execute on function local_list() to authenticated;

grant execute on function local_list() to service_role;

grant execute on function local_ready() to service_role;

grant execute on function local_votes(bigint) to service_role;

grant execute on function log_review() to service_role;

grant execute on function log_review_action() to service_role;

grant execute on function match_foods_by_embedding(vector,double precision,integer) to authenticated;

grant execute on function match_foods_by_embedding(vector,double precision,integer) to service_role;

grant execute on function monitor_age() to service_role;

grant execute on function monitor_key_ok(text) to service_role;

grant execute on function monitor_report() to authenticated;

grant execute on function monitor_report() to service_role;

grant execute on function monitor_save(jsonb) to service_role;

grant execute on function my_feedback() to authenticated;

grant execute on function my_feedback() to service_role;

grant execute on function my_local() to authenticated;

grant execute on function my_local() to service_role;

grant execute on function my_stamps() to authenticated;

grant execute on function my_stamps() to service_role;

grant execute on function my_store_desk(bigint) to authenticated;

grant execute on function my_store_desk(bigint) to service_role;

grant execute on function my_supply_orders(bigint) to authenticated;

grant execute on function my_supply_orders(bigint) to service_role;

grant execute on function notify_owner_dates() to service_role;

grant execute on function notify_saved_changes() to service_role;

grant execute on function protect_privilege_change() to public;

grant execute on function protect_privilege_change() to anon;

grant execute on function protect_privilege_change() to authenticated;

grant execute on function protect_privilege_change() to service_role;

grant execute on function recent_market_prices() to authenticated;

grant execute on function recent_market_prices() to service_role;

grant execute on function record_health(text,integer,jsonb) to anon;

grant execute on function record_health(text,integer,jsonb) to service_role;

grant execute on function record_usage(uuid,uuid,text,text,boolean,boolean,jsonb,bigint[],jsonb,jsonb) to anon;

grant execute on function record_usage(uuid,uuid,text,text,boolean,boolean,jsonb,bigint[],jsonb,jsonb) to service_role;

grant execute on function reject_restaurant(uuid,text) to authenticated;

grant execute on function reject_restaurant(uuid,text) to service_role;

grant execute on function remove_local_pick(bigint) to authenticated;

grant execute on function remove_local_pick(bigint) to service_role;

grant execute on function remove_visit(bigint) to authenticated;

grant execute on function remove_visit(bigint) to service_role;

grant execute on function save_market_prices(jsonb) to service_role;

grant execute on function save_menu_note(uuid,bigint,text,integer,integer,integer,jsonb,text) to authenticated;

grant execute on function save_menu_note(uuid,bigint,text,integer,integer,integer,jsonb,text) to service_role;

grant execute on function save_owner_date(uuid,bigint,text,text,date,integer) to authenticated;

grant execute on function save_owner_date(uuid,bigint,text,text,date,integer) to service_role;

grant execute on function save_store(bigint,boolean) to authenticated;

grant execute on function save_store(bigint,boolean) to service_role;

grant execute on function save_supply_order(uuid,bigint,date,jsonb) to authenticated;

grant execute on function save_supply_order(uuid,bigint,date,jsonb) to service_role;

grant execute on function send_feedback(text,text,text,bigint,text) to anon;

grant execute on function send_feedback(text,text,text,bigint,text) to authenticated;

grant execute on function send_feedback(text,text,text,bigint,text) to service_role;

grant execute on function send_local_pick(text,text[],text,boolean) to authenticated;

grant execute on function send_local_pick(text,text[],text,boolean) to service_role;

grant execute on function set_store_today(bigint,text,date,date,text) to authenticated;

grant execute on function set_store_today(bigint,text,date,date,text) to service_role;

grant execute on function store_board(bigint) to anon;

grant execute on function store_board(bigint) to authenticated;

grant execute on function store_board(bigint) to service_role;

grant execute on function store_face(restaurants) to service_role;

grant execute on function stores_off_today() to anon;

grant execute on function stores_off_today() to authenticated;

grant execute on function stores_off_today() to service_role;

grant execute on function submit_owner_review(bigint,text,text,jsonb,jsonb) to authenticated;

grant execute on function submit_owner_review(bigint,text,text,jsonb,jsonb) to service_role;

grant execute on function update_restaurant_geog() to public;

grant execute on function update_restaurant_geog() to anon;

grant execute on function update_restaurant_geog() to authenticated;

grant execute on function update_restaurant_geog() to service_role;

grant execute on function usage_report(integer) to authenticated;

grant execute on function usage_report(integer) to service_role;

grant execute on function usage_totals(timestamp with time zone,timestamp with time zone) to service_role;

grant execute on function use_ai_chat_quota(uuid,integer,integer) to service_role;

grant execute on function use_api_quota(uuid,text,integer,integer) to service_role;

grant execute on function write_admin_log(text,bigint,text,jsonb,jsonb,text) to service_role;

grant usage on schema api_guard to anon;

grant usage on schema api_guard to authenticated;

grant usage on schema api_guard to service_role;

-- 기본 권한: postgres가 public에 만드는 r는 postgres에게 INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN

-- 기본 권한: postgres가 public에 만드는 r는 service_role에게 INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN

-- 기본 권한: postgres가 public에 만드는 f는 postgres에게 EXECUTE

-- 기본 권한: postgres가 public에 만드는 f는 anon에게 EXECUTE

-- 기본 권한: postgres가 public에 만드는 f는 authenticated에게 EXECUTE

-- 기본 권한: postgres가 public에 만드는 f는 service_role에게 EXECUTE

-- 기본 권한: postgres가 public에 만드는 S는 postgres에게 SELECT, UPDATE, USAGE

-- 기본 권한: postgres가 public에 만드는 S는 anon에게 SELECT, UPDATE, USAGE

-- 기본 권한: postgres가 public에 만드는 S는 authenticated에게 SELECT, UPDATE, USAGE

-- 기본 권한: postgres가 public에 만드는 S는 service_role에게 SELECT, UPDATE, USAGE

alter role authenticator set pgrst.db_pre_request = 'api_guard.check_request';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('business_docs', 'business_docs', 'f', '10485760', '{image/jpeg,image/png,image/webp,image/heic,image/heif}') on conflict do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('pipeline-raw', 'pipeline-raw', 'f', '52428800', NULL) on conflict do nothing;

select cron.schedule('feedback-cleanup', '27 19 * * *', 'delete from public.feedback where handled_at < now() - case when kind = ''report'' then interval ''1 year'' else interval ''3 years'' end');

select cron.schedule('monitor', '*/5 * * * *', '
  select net.http_post(
    url := ''https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/monitor'',
    headers := jsonb_build_object(''Content-Type'', ''application/json'',
      ''x-monitor-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''monitor_key'')),
    body := ''{}''::jsonb,
    timeout_milliseconds := 30000
  );
');

select cron.schedule('monitor-cleanup', '17 19 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''7 days''');

select cron.schedule('owner-dates', '10 0 * * *', 'select public.notify_owner_dates()');

select cron.schedule('saved-store-changes', '0 0 * * *', 'select public.notify_saved_changes()');
