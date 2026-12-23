-- 관리자가 직접 처리하는 기능: 식당 고치기 · 숨기기 · 되돌리기, 손님 신고와 문의, 공지, 기능 켜고 끄기, 할 일과 작업 기록
-- monitoring.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
begin;

-- 1. 작업 기록. 되돌릴 수 있게 바뀐 칸의 앞뒤 값을 함께 남긴다
create table public.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_id bigint,           -- 식당 번호, 공지 번호, 신고 · 문의 번호
  title text not null,        -- 식당 이름처럼 목록에서 알아볼 이름
  before jsonb,
  after jsonb,
  note text,
  undone_at timestamptz
);
create index admin_log_store_idx on public.admin_log (target_id, id desc) where action like 'store%' or action like 'review%';

-- 2. 손님 신고와 문의. report 틀린 식당 정보, rights 저작권 · 초상권 같은 권리 침해, inquiry 회원의 문의
--    비회원의 식당 정보 신고에는 누구인지 알 수 있는 값을 남기지 않는다
create table public.feedback (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('report', 'rights', 'inquiry')),
  restaurant_id bigint references public.restaurants (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,  -- 탈퇴하면 함께 지운다
  reason text not null,
  body text not null default '',
  contact text,               -- 권리 침해 신고에만: 답을 받을 이메일이나 전화번호
  status text not null default 'open' check (status in ('open', 'done', 'rejected')),
  reply text,
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  check (kind <> 'report' or restaurant_id is not null),
  check ((kind = 'inquiry') <= (user_id is not null)),
  check ((kind = 'rights') = (contact is not null))
);
create index feedback_open_idx on public.feedback (created_at) where status = 'open';
create index feedback_user_idx on public.feedback (user_id, id desc);
create index feedback_store_idx on public.feedback (restaurant_id);

-- 3. 공지와 기능 스위치
create table public.notices (
  id bigint generated always as identity primary key,
  body text not null,
  tone text not null check (tone in ('info', 'warn')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.app_switches (
  name text primary key,
  enabled boolean not null default true,
  message text not null default ''  -- 껐을 때 손님에게 보이는 말
);
insert into public.app_switches (name) values ('chat'), ('owner'), ('feedback');

alter table public.admin_log enable row level security;
alter table public.feedback enable row level security;
alter table public.notices enable row level security;
alter table public.app_switches enable row level security;
revoke all on public.admin_log, public.feedback, public.notices, public.app_switches from public, anon, authenticated;

-- 4. 함께 쓰는 조각
create function public.assert_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 할 수 있습니다.';
  end if;
end;
$$;

create function public.write_admin_log(p_action text, p_target bigint, p_title text, p_before jsonb default null, p_after jsonb default null, p_note text default null)
returns bigint
language sql
set search_path = ''
as $$
  insert into public.admin_log (admin_id, action, target_id, title, before, after, note)
  values (public.get_jwt_uid(), p_action, p_target, p_title, p_before, p_after, nullif(btrim(p_note), ''))
  returning id;
$$;

create function public.is_switched_on(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select enabled from public.app_switches where name = p_name), true);
$$;

-- 꺼져 있으면 관리자가 적은 안내로 멈춘다
create function public.assert_switched_on(p_name text, p_default text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_message text;
begin
  select coalesce(nullif(message, ''), p_default) into v_message from public.app_switches where name = p_name and not enabled;
  if found then raise exception '%', v_message; end if;
end;
$$;

-- 5. 식당 바꾸기. 고치기, 숨기기, 되돌리기가 모두 이 함수를 지나간다
--    p_before는 관리자가 화면에서 본 값이다. 그사이 사장님이나 다른 관리자가 바꿨으면 덮어쓰지 않는다
create function public.change_store(p_id bigint, p_before jsonb, p_after jsonb, p_action text, p_note text)
returns bigint
language plpgsql
set search_path = ''
as $$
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
$$;

create function public.admin_edit_store(p_id bigint, p_before jsonb, p_after jsonb, p_note text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_after ?| array['is_closed', 'is_verified', 'is_measurable'] then
    raise exception '바꿀 수 없는 항목이 있습니다.';
  end if;
  return public.change_store(p_id, p_before, p_after, 'store_edit', p_note);
end;
$$;

create function public.admin_show_store(p_id bigint, p_show boolean, p_note text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.admin_undo(p_log_id bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 6. 식당 찾기. p_filter: all, shown, hidden, no_phone, no_hours, no_menu, reported
create function public.admin_stores(p_query text default '', p_filter text default 'all', p_page integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

create function public.admin_store(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- 7. 작업 기록 보기. p_store를 주면 그 식당의 기록만. 다음 쪽은 마지막 번호를 p_before로 준다
create function public.admin_logs(p_store bigint default null, p_before bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- 서류 심사 결과도 작업 기록에 남긴다
create function public.log_review_action()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_admin() then
    perform public.write_admin_log('review_' || new.status, new.restaurant_id,
      (select coalesce(store_name, '식당') from public.restaurants where id = new.restaurant_id), null, null,
      case when new.status = 'rejected' then new.reject_reason end);
  end if;
  return null;
end;
$$;
create trigger tr_log_review_action after update of status on public.owner_verifications
  for each row when (old.status = 'pending' and new.status in ('approved', 'rejected')) execute function public.log_review_action();

-- 8. 손님이 보내는 신고와 문의
create function public.send_feedback(p_kind text, p_reason text, p_body text default '', p_store bigint default null, p_contact text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.my_feedback()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') from (
    select f.id, f.kind, f.reason, f.body, f.status, f.reply, f.created_at, f.handled_at, r.store_name
      from public.feedback f left join public.restaurants r on r.id = f.restaurant_id
     where f.user_id = public.get_jwt_uid() order by f.id desc limit 30) t;
$$;

-- 9. 관리자가 신고와 문의를 처리한다
create function public.admin_feedback(p_open boolean default true, p_before bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

create function public.admin_close_feedback(p_id bigint, p_status text, p_reply text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 10. 공지와 기능 스위치
create function public.app_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'body', body, 'tone', tone) order by tone desc, id desc), '[]')
                  from public.notices where now() >= starts_at and now() < ends_at),
    'off', (select coalesce(jsonb_object_agg(name, message), '{}') from public.app_switches where not enabled)
  );
$$;

create function public.admin_notices()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'notices', (select coalesce(jsonb_agg(to_jsonb(n) order by n.id desc), '[]') from (select * from public.notices order by id desc limit 20) n),
    'switches', (select jsonb_agg(to_jsonb(s)) from public.app_switches s));
end;
$$;

create function public.admin_add_notice(p_body text, p_tone text, p_starts_at timestamptz, p_ends_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.admin_end_notice(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text;
begin
  perform public.assert_admin();
  update public.notices set ends_at = now(), starts_at = least(starts_at, now()) where id = p_id and ends_at > now() returning body into v_body;
  if v_body is null then raise exception '이미 끝난 공지입니다.'; end if;
  perform public.write_admin_log('notice_end', p_id, left(v_body, 60));
end;
$$;

create function public.admin_set_switch(p_name text, p_enabled boolean, p_message text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if length(p_message) > 100 then raise exception '안내를 100자 안으로 적어 주세요.'; end if;
  update public.app_switches set enabled = p_enabled, message = btrim(coalesce(p_message, '')) where name = p_name and enabled <> p_enabled;
  if not found then raise exception '이미 바뀌었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_enabled then 'switch_on' else 'switch_off' end, null, p_name);
end;
$$;

-- 스위치를 껐을 때 화면을 거치지 않고 부르는 것도 막는다
create or replace function public.use_ai_chat_quota(p_user_id uuid, p_user_limit integer, p_total_limit integer)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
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
$$;

create or replace function public.check_open_application(p_uid uuid, p_except bigint)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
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
end; $$;

-- 11. 할 일. chores는 사람이 정기적으로 하는 일을 마지막으로 한 때다
create function public.admin_todo()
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
    'off', (select coalesce(jsonb_agg(name), '[]') from public.app_switches where not enabled),
    'no_phone', (select count(*) from public.restaurants where is_verified and not is_closed and coalesce(phone, '') = ''),
    'no_hours', (select count(*) from public.restaurants where is_verified and not is_closed and open_time is null),
    'chores', (select coalesce(jsonb_object_agg(title, at), '{}') from (select title, max(at) as at from public.admin_log where action = 'chore' group by title) c)
  );
end;
$$;

create function public.admin_done_chore(p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_name is null or p_name not in ('stores', 'backup', 'admins', 'policy') then raise exception '요청이 올바르지 않습니다.'; end if;
  perform public.write_admin_log('chore', null, p_name);
end;
$$;

-- 12. 권한
revoke all on function
  public.assert_admin(), public.write_admin_log(text, bigint, text, jsonb, jsonb, text), public.is_switched_on(text), public.assert_switched_on(text, text),
  public.change_store(bigint, jsonb, jsonb, text, text), public.log_review_action(),
  public.admin_edit_store(bigint, jsonb, jsonb, text), public.admin_show_store(bigint, boolean, text), public.admin_undo(bigint),
  public.admin_stores(text, text, integer), public.admin_store(bigint), public.admin_logs(bigint, bigint),
  public.send_feedback(text, text, text, bigint, text), public.my_feedback(),
  public.admin_feedback(boolean, bigint), public.admin_close_feedback(bigint, text, text),
  public.app_state(), public.admin_notices(), public.admin_add_notice(text, text, timestamptz, timestamptz),
  public.admin_end_notice(bigint), public.admin_set_switch(text, boolean, text), public.admin_todo(), public.admin_done_chore(text)
  from public, anon, authenticated;
grant execute on function public.app_state(), public.send_feedback(text, text, text, bigint, text) to anon, authenticated;
grant execute on function
  public.my_feedback(),
  public.admin_edit_store(bigint, jsonb, jsonb, text), public.admin_show_store(bigint, boolean, text), public.admin_undo(bigint),
  public.admin_stores(text, text, integer), public.admin_store(bigint), public.admin_logs(bigint, bigint),
  public.admin_feedback(boolean, bigint), public.admin_close_feedback(bigint, text, text),
  public.admin_notices(), public.admin_add_notice(text, text, timestamptz, timestamptz),
  public.admin_end_notice(bigint), public.admin_set_switch(text, boolean, text), public.admin_todo(), public.admin_done_chore(text)
  to authenticated;
grant execute on function public.is_switched_on(text) to service_role;

-- 13. 처리한 뒤 식당 정보 신고는 1년, 권리 침해 신고와 문의는 3년이 지나면 지운다
select cron.schedule('feedback-cleanup', '27 19 * * *', $$delete from public.feedback where handled_at < now() - case when kind = 'report' then interval '1 year' else interval '3 years' end$$);

commit;

-- 되돌리기:
--   select cron.unschedule('feedback-cleanup');
--   drop trigger tr_log_review_action on public.owner_verifications;
--   use_ai_chat_quota는 admin_stats.sql, check_open_application은 owner_review.sql의 것을 다시 실행한다.
--   그다음 12번에 적힌 함수(두 함수는 빼고)와 admin_log, feedback, notices, app_switches 표를 지운다.
