-- 서버 함수 사용량 제한과 쓰지 않는 권한 정리.
-- directions-proxy, geocode-proxy를 배포하기 전에 한 번 실행한다. owner_review.sql 다음 순서다.
begin;

-- 1. 길찾기·주소 변환의 하루 사용량. 위치와 주소는 저장하지 않고 횟수만 센다. 서버 함수만 읽고 쓴다
create table public.api_usage (
  day date not null,
  name text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  used integer not null default 0,
  primary key (day, name, user_id)
);
create index api_usage_user_id_idx on public.api_usage (user_id);
alter table public.api_usage enable row level security;
revoke all on public.api_usage from public, anon, authenticated;
grant select, insert, update, delete on public.api_usage to service_role;

-- 쓸 수 있으면 true. 한 사람 한도나 전체 한도를 넘으면 false
create function public.use_api_quota(p_user_id uuid, p_name text, p_user_limit integer, p_total_limit integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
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
$$;
revoke all on function public.use_api_quota(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.use_api_quota(uuid, text, integer, integer) to service_role;

-- 2. 거리 계산에 쓰는 좌표계 표. 확장 기능의 표라 권한을 회수할 수 없어 앱에서 온 쓰기를 트리거로 막는다
create function api_guard.block_app_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise insufficient_privilege using message = '바꿀 수 없는 표입니다.';
  end if;
  return null;
end;
$$;
create trigger tr_block_app_write before insert or update or delete or truncate on public.spatial_ref_sys
  for each statement execute function api_guard.block_app_write();

-- 3. 비회원은 공개 식당(restaurants)만 읽는다
revoke all on public.profiles, public.user_health, public.device_tokens, public.notifications,
  public.standard_food_db, public.restaurants_public from anon;

-- 4. 회원은 앱이 쓰는 칸만 바꾼다
revoke all on public.profiles, public.user_health, public.device_tokens, public.notifications,
  public.standard_food_db, public.restaurants_public from authenticated;

grant select on public.standard_food_db, public.restaurants_public to authenticated;
grant select, insert, update, delete on public.user_health to authenticated;

grant select, insert (id, email, nickname, provider, user_type, onboarding_completed),
  update (terms_agreed, location_agreed, privacy_agreed, disclaimer_agreed, agreed_version, agreed_at,
          onboarding_completed, updated_at)
  on public.profiles to authenticated;
alter policy profiles_insert on public.profiles
  with check (public.get_jwt_uid() = id and user_type = 'member');

-- 알림은 서버가 만들고 회원은 읽음 표시만 한다
grant select, update (is_read) on public.notifications to authenticated;

-- 5. 푸시 주소. 서버가 이 주소로 요청을 보내므로 브라우저 회사의 푸시 서버만 받는다
grant select, delete, insert (user_id, token, platform, keys), update (user_id, token, platform, keys)
  on public.device_tokens to authenticated;
alter table public.device_tokens add constraint device_tokens_web_endpoint check (
  length(token) <= 2000 and length(keys::text) <= 1000 and (platform <> 'web' or token ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/')
);

create function public.keep_recent_devices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.device_tokens
   where id in (select id from public.device_tokens where user_id = new.user_id
                order by created_at desc, id offset 10);
  return null;
end;
$$;
revoke all on function public.keep_recent_devices() from public, anon, authenticated;
create trigger tr_keep_recent_devices after insert on public.device_tokens
  for each row execute function public.keep_recent_devices();

-- 6. 앞으로 만드는 표는 grant를 적은 것만 앱에 열린다
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

commit;

notify pgrst, 'reload schema';
