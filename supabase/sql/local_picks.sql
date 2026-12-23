-- 동네 손맛: 백년가게와 손님이 추천한 식당. stamp_goals.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
--
-- 인증 식당(restaurants)과 섞이지 않게 표를 따로 둔다. 지도, 목록, 검색, AI 채팅에는 나오지 않는다.
-- 영업 중인지는 인허가 자료(licensed_stores)에 있는지로 안다. 관리자가 새 자료를 넣어 거기서 빠지면 손님 화면에서도 바로 빠진다.
begin;

-- 1. 지금 영업 중인 일반음식점 (행정안전부 인허가 자료). licensed_on은 개업일이 아니라 영업 신고일이다
create table public.licensed_stores (
  no text primary key,          -- 관리번호
  store_name text not null,
  biz_type text,
  road_name text,
  lot_num text,
  si text not null,
  emd text,
  licensed_on date not null,
  lat double precision,
  lng double precision,
  as_of date not null           -- 이 자료의 기준일
);

-- 2. 소개하거나 소개할지 살펴보는 식당
create table public.local_stores (
  id bigint generated always as identity primary key,
  license_no text not null unique,  -- 문을 닫으면 licensed_stores에서 사라지므로 외래 키로 묶지 않는다
  store_name text not null,
  main_menu text,
  heritage boolean not null default false,  -- 백년가게 (소상공인시장진흥공단 지정 목록)
  status text not null default 'waiting' check (status in ('waiting', 'shown', 'hidden')),
  penalty_checked_on date,          -- 식약처 행정처분 공개 자료에서 없음을 확인한 날
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. 손님의 추천. 누가 추천했는지는 본인만 안다. 관리자에게도 가입한 날만 보인다
create table public.local_picks (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.local_stores (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  tags text[] not null,
  line text not null,
  hidden boolean not null default false,    -- 소개 글만 숨긴다. 추천한 사람 수에는 들어간다
  created_at timestamptz not null default now(),
  unique (store_id, user_id)
);
create index local_picks_user_idx on public.local_picks (user_id, id desc);

-- '기대와 달랐어요'. 손님에게는 보여 주지 않고 관리자가 다시 확인할 곳을 찾는 데만 쓴다
create table public.local_doubts (
  store_id bigint not null references public.local_stores (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);
create index local_doubts_user_idx on public.local_doubts (user_id);

-- 하루에 보낸 수. 지웠다가 다시 보내도 줄지 않게 추천과 따로 센다
create table public.local_pick_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  used integer not null,
  primary key (user_id, day)
);

alter table public.licensed_stores enable row level security;
alter table public.local_stores enable row level security;
alter table public.local_picks enable row level security;
alter table public.local_doubts enable row level security;
alter table public.local_pick_usage enable row level security;
revoke all on public.licensed_stores, public.local_stores, public.local_picks, public.local_doubts, public.local_pick_usage from public, anon, authenticated;
insert into public.app_switches (name) values ('local');

-- 4. 이미 인증 식당으로 보여 주는 곳인지. 이름의 띄어쓰기와 읍면동 표기 차이는 넘긴다
create function public.certified_store_of(p_name text, p_road text, p_emd text)
returns bigint
language sql
stable
set search_path = ''
as $$
  select r.id from public.restaurants r
   where r.is_verified and not r.is_closed
     and lower(regexp_replace(r.store_name, '\s', '', 'g')) = lower(regexp_replace(p_name, '\s', '', 'g'))
     and (r.emd = p_emd or split_part(split_part(r.road_name, ',', 1), ' (', 1) = split_part(split_part(p_road, ',', 1), ' (', 1))
   order by r.id limit 1;
$$;

-- 추천과 '달랐어요'를 센다. 추천하려고 새로 만든 계정을 거르려고 가입한 지 7일이 지난 회원만 센다
-- third_at: 세 번째 추천이 세어진 때. doubts: 관리자가 마지막으로 정한 뒤에 들어온 것만
create function public.local_votes(p_store bigint)
returns table (picks integer, third_at timestamptz, doubts integer)
language sql
stable
set search_path = ''
as $$
  with v as (
    select greatest(p.created_at, u.created_at + interval '7 days') as at
      from public.local_picks p join public.profiles u on u.id = p.user_id
     where p.store_id = p_store and u.created_at <= now() - interval '7 days'
  )
  select (select count(*) from v)::integer,
         (select at from v order by at offset 2 limit 1),
         (select count(*) from public.local_doubts d join public.profiles u on u.id = d.user_id join public.local_stores s on s.id = d.store_id
           where d.store_id = p_store and u.created_at <= now() - interval '7 days' and d.created_at > coalesce(s.decided_at, '-infinity'))::integer;
$$;

-- 5. 손님 화면. 비회원도 본다
create function public.local_list()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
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
$$;

-- 추천할 식당 찾기
create function public.local_find(p_query text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

create function public.send_local_pick(p_no text, p_tags text[], p_line text, p_honest boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.doubt_local(p_id bigint, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 내 추천과 '달랐어요'를 누른 식당 번호. counts_from은 내 추천이 세어지기 시작하는 날
create function public.my_local()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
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
$$;

create function public.remove_local_pick(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store bigint;
begin
  delete from public.local_picks where id = p_id and user_id = public.get_jwt_uid() returning store_id into v_store;
  -- 아무도 추천하지 않고 관리자가 정한 적도 없는 식당은 남겨 두지 않는다
  delete from public.local_stores s where s.id = v_store and s.status = 'waiting' and s.decided_at is null and not s.heritage
     and not exists (select 1 from public.local_picks where store_id = s.id);
end;
$$;

-- 6. 관리자. 확인할 차례가 되는 곳: 백년가게, 3명이 추천한 곳, 소개한 뒤 '달랐어요'가 3명 이상이고 추천의 절반을 넘은 곳
create function public.local_ready()
returns table (store_id bigint, ready_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select s.id, case when s.status = 'shown' then (select max(created_at) from public.local_doubts d where d.store_id = s.id)
                    when s.heritage then s.created_at else v.third_at end
    from public.local_stores s
    join public.licensed_stores l on l.no = s.license_no
   cross join lateral public.local_votes(s.id) v
   where (s.status = 'waiting' and (s.heritage or v.picks >= 3) or s.status = 'shown' and v.doubts >= 3 and v.doubts * 2 > v.picks)
     and public.certified_store_of(l.store_name, l.road_name, l.emd) is null;
$$;

create function public.admin_local(p_view text default 'ready')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- p_checked: 식약처 행정처분 공개 자료에서 없음을 확인했다고 관리자가 표시한 것
create function public.admin_decide_local(p_id bigint, p_show boolean, p_menu text default null, p_checked boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.admin_hide_local_line(p_id bigint, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  update public.local_picks set hidden = p_hidden where id = p_id and hidden <> p_hidden;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
end;
$$;

-- 7. 인허가 자료 넣기. 화면이 나눠 보내고, 마지막에 finish를 불러 이번 자료에 없는 곳(폐업)을 지운다
create function public.admin_load_licenses(p_rows jsonb, p_as_of date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.admin_finish_licenses(p_as_of date, p_total integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 8. 할 일에 '확인할 추천'을 더한다. 나머지는 admin_tools.sql과 같다
create or replace function public.admin_todo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- 9. 권한
revoke all on function
  public.certified_store_of(text, text, text), public.local_list(), public.local_find(text), public.send_local_pick(text, text[], text, boolean),
  public.local_votes(bigint), public.doubt_local(bigint, boolean), public.my_local(), public.remove_local_pick(bigint), public.local_ready(), public.admin_local(text),
  public.admin_decide_local(bigint, boolean, text, boolean), public.admin_hide_local_line(bigint, boolean),
  public.admin_load_licenses(jsonb, date), public.admin_finish_licenses(date, integer)
  from public, anon, authenticated;
grant execute on function public.local_list() to anon, authenticated;
grant execute on function
  public.local_find(text), public.send_local_pick(text, text[], text, boolean), public.doubt_local(bigint, boolean), public.my_local(), public.remove_local_pick(bigint),
  public.admin_local(text), public.admin_decide_local(bigint, boolean, text, boolean), public.admin_hide_local_line(bigint, boolean),
  public.admin_load_licenses(jsonb, date), public.admin_finish_licenses(date, integer)
  to authenticated;

commit;

-- 되돌리기:
--   admin_todo는 admin_tools.sql의 것을 다시 실행한다 (create를 create or replace로).
--   9번에 적힌 함수와 local_pick_usage, local_doubts, local_picks, local_stores, licensed_stores 표를 지우고, app_switches에서 'local'을 지운다.
