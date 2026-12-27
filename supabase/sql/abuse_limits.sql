-- 앱을 거치지 않고 DB 주소로 서버를 괴롭히는 요청을 막는다. concurrent_actions.sql 다음에 한 번 실행한다.
--
-- 앱이 하지 않는 요청과 앱에서 고를 수 없는 값만 막으므로 앱 배포와 순서는 상관없다.
begin;

-- 1. DB 주소로는 우리가 만든 함수만 부를 수 있다
-- public에는 확장 기능(PostGIS, vector)의 계산 함수도 함께 있고, 권한을 거둘 수 없는 주인의 것이다.
-- 출처(Origin) 목록이 늘면 anon_origin_guard.sql이 아니라 여기에 추가한다.
create or replace function api_guard.check_request()
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  origin text;
  path text := coalesce(current_setting('request.path', true), '');
  parts text[];
begin
  if current_user = 'service_role' then
    return;
  end if;

  parts := array_remove(string_to_array(path, '/'), '');
  -- 앱이 부르는 주소에는 %가 없다. 이름을 바꿔 적어 아래 검사를 피하지 못하게 한다
  if path like '%\%%' or ('rpc' = any (parts) and not exists (
    select 1 from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = parts[array_position(parts, 'rpc') + 1]
       and not exists (select 1 from pg_catalog.pg_depend d
                        where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  )) then
    raise sqlstate 'PT403' using message = 'forbidden';
  end if;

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

-- 2. 가입 화면과 건강 정보 화면이 저장하는 값만 받는다. 전에는 한 칸에 수 MB를 넣어 저장 공간을 채울 수 있었다
-- 질환과 단계는 src/domains/onboarding/constants.js와 같아야 한다
alter table public.user_health
  add constraint user_health_diseases_check check (
    cardinality(diseases) <= 10
    and diseases <@ array['고혈압', '고지혈증', '심장질환', '뇌혈관질환', '당뇨', '골관절염', '류마티스 관절염', '골다공증', '암', '만성콩팥병']),
  add constraint user_health_stages_check check (
    case when jsonb_typeof(stages) = 'object' then
      stages - array['고혈압', '당뇨'] = '{}'
      and coalesce(stages ->> '고혈압', 'unknown') in ('stage1', 'stage2', 'unknown')
      and coalesce(stages ->> '당뇨', 'unknown') in ('grade1', 'grade2', 'unknown')
    else stages is null end);

alter table public.profiles
  add constraint profiles_agreed_version_check check (length(agreed_version) <= 20);

-- 이름은 구글, 카카오가 주는 값이라 길어도 가입을 막지 않고 잘라서 저장한다
create function public.trim_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nickname := left(new.nickname, 50);
  new.email := left(new.email, 320);
  new.provider := left(new.provider, 20);
  return new;
end;
$$;
revoke all on function public.trim_profile() from public, anon, authenticated;
create trigger tr_trim_profile before insert or update of nickname, email, provider on public.profiles
  for each row execute function public.trim_profile();

-- 3. 앱 오류 기록은 비회원도 보내므로 하루 한도를 더한다 (monitoring.sql의 같은 함수를 대신한다)
create or replace function public.record_health(p_release text, p_speed integer default null, p_problems jsonb default '[]')
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

  -- 가짜 오류를 쏟아부어도 저장 공간이 차지 않게 한 시간에 200가지, 하루에 1,000가지까지만 새로 받는다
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
   where (select count(*) < 1000 and count(*) filter (where hour = v_hour) < 200
            from public.app_problems where hour > v_hour - interval '24 hours')
      or exists (select 1 from public.app_problems x
                  where x.hour = v_hour and x.key = md5(concat_ws('|', s.kind, s.screen, s.message, s.place, v_release)))
   order by 2
  on conflict (hour, key) do update set uses = least(t.uses + 1, 1000000), last_at = now();
end;
$$;

commit;

-- 되돌리기:
--   alter table public.user_health drop constraint user_health_diseases_check, drop constraint user_health_stages_check;
--   alter table public.profiles drop constraint profiles_agreed_version_check;
--   drop trigger tr_trim_profile on public.profiles; drop function public.trim_profile();
--   anon_origin_guard.sql의 check_request와 monitoring.sql의 record_health를 create or replace로 다시 실행한다.
