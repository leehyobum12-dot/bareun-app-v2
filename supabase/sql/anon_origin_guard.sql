-- 우리 앱 화면이 아닌 곳에서 비회원 열쇠(anon)로 DB 주소를 직접 부르면 403으로 막는다.
--
-- 비회원에게 식당을 공개하면서 DB 주소로 공개 식당 전체를 한 번에 받아 갈 수 있게 되었다.
-- 브라우저는 다른 주소의 DB를 부를 때 출처(Origin)를 반드시 붙이고 웹페이지가 이 값을 바꿀 수 없으므로,
-- 다른 사이트가 우리 DB를 자기 화면에 붙여 쓰는 것과, 출처를 보내지 않는 단순 수집 도구가 막힌다.
-- 막지 못하는 것: 브라우저 밖에서 Origin 값을 일부러 꾸며 보내는 프로그램.
--
-- 회원(authenticated)과 서버(service_role)는 검사하지 않는다. Edge Function은 Origin 없이 부르기 때문이다.
-- 앱 주소가 바뀌거나 늘면 목록에 먼저 추가해야 한다(지금 쓰는 목록은 abuse_limits.sql에 있다). 빠지면 비회원 화면에 식당이 나오지 않는다.
begin;

create schema if not exists api_guard;

create or replace function api_guard.check_request()
returns void
language plpgsql
stable
set search_path = ''
as $$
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
$$;

grant usage on schema api_guard to anon, authenticated, service_role;
revoke all on function api_guard.check_request() from public;
grant execute on function api_guard.check_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'api_guard.check_request';

commit;

notify pgrst, 'reload config';

-- 되돌리기:
--   alter role authenticator reset pgrst.db_pre_request;
--   notify pgrst, 'reload config';
--   drop schema api_guard cascade;
