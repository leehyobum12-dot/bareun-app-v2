-- 회원 관리(찾기, 이용 멈추기), 신고 · 문의 찾기, 정보 채움률 바로잡기. menu_tips.sql 다음에 한 번 실행하고, 바로 이어서 앱을 배포한다.
--
-- 이용을 멈춘 회원도 로그인해 보는 것, 저장, 문의, 권리 침해 신고, 탈퇴는 할 수 있다.
-- 남에게 보이거나 관리자가 처리해야 하는 글(추천, 메뉴 알리기, 식당 정보 신고, 같이 고르기, 사장님의 가게 글)만 막는다.
begin;

-- 1. 이용을 멈춘 회원. until이 비어 있으면 풀 때까지다
create table public.member_blocks (
  user_id uuid primary key references auth.users (id) on delete cascade, -- 탈퇴하면 함께 지운다
  reason text not null check (length(reason) between 2 and 200),
  until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.member_blocks enable row level security;
revoke all on public.member_blocks from public, anon, authenticated, service_role;

create function public.stop_blocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.member_blocks b where b.user_id = public.get_jwt_uid() and (b.until is null or b.until > now())) then
    raise exception '이용이 제한된 계정이에요. 신고 · 문의에서 문의해 주세요.';
  end if;
  return new;
end;
$$;
revoke all on function public.stop_blocked() from public, anon, authenticated, service_role;

do $$
declare
  t text;
begin
  foreach t in array array['local_picks', 'local_doubts', 'menu_tips', 'group_picks', 'group_votes', 'store_news', 'store_today',
                           'owner_dates', 'menu_notes', 'owner_verifications', 'restaurants'] loop
    execute format('create trigger tr_stop_blocked before insert or update on public.%I for each row execute function public.stop_blocked()', t);
  end loop;
end;
$$;
create trigger tr_stop_blocked before insert on public.feedback
  for each row when (new.kind = 'report') execute function public.stop_blocked();

-- 2. 회원 목록. 이메일을 보므로 접속기록에 남긴다
alter table public.access_log drop constraint access_log_action_check;
alter table public.access_log add constraint access_log_action_check check (action in ('enter', 'reviews', 'review', 'doc', 'docs_clear', 'feedback', 'members'));

create function public.admin_members(p_query text default '', p_blocked boolean default false, p_page integer default 0)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_size constant integer := 20;
  v_like text := '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_total bigint;
  v_rows jsonb;
  v_ids uuid[];
begin
  perform public.assert_admin();
  with found as (
    select p.id, p.nickname, p.email, p.provider, p.user_type, u.created_at, u.last_sign_in_at,
           b.reason, b.until, b.created_at as blocked_at, b.user_id is not null as blocked
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.member_blocks b on b.user_id = p.id and (b.until is null or b.until > now())
     where (coalesce(p.nickname, '') ilike v_like or coalesce(p.email, '') ilike v_like)
       and (not coalesce(p_blocked, false) or b.user_id is not null)
  ), shown as (
    select * from found order by created_at desc, id limit c_size offset least(greatest(coalesce(p_page, 0), 0), 100000) * c_size
  )
  select (select count(*) from found),
         coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object(
             'reports', (select count(*) from public.feedback f where f.user_id = s.id and f.kind = 'report'),
             'picks', (select count(*) from public.local_picks l where l.user_id = s.id),
             'tips', (select count(*) from public.menu_tips m where m.user_id = s.id),
             'stores', (select count(*) from public.restaurants r where r.owner_id = s.id)
           ) order by s.created_at desc, s.id), '[]'),
         array_agg(s.id)
    into v_total, v_rows, v_ids
    from shown s;
  if v_ids is not null then perform public.record_access('members', v_ids, '{}'); end if;
  return jsonb_build_object('total', v_total, 'size', c_size, 'rows', v_rows);
end;
$$;

-- p_days가 비어 있으면 풀 때까지
create function public.admin_block_member(p_user uuid, p_reason text, p_days integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_type text;
begin
  perform public.assert_admin();
  if p_days is not null and p_days not in (1, 7, 30) then
    raise exception '고를 수 없는 기간이에요.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) not between 2 and 200 then
    raise exception '사유를 2자에서 200자 사이로 적어 주세요.';
  end if;
  select nickname, user_type into v_name, v_type from public.profiles where id = p_user;
  if not found then raise exception '없는 회원이에요. 탈퇴했을 수 있어요.'; end if;
  if v_type = 'admin' then raise exception '관리자 계정은 멈출 수 없어요.'; end if;

  insert into public.member_blocks (user_id, reason, until)
  values (p_user, btrim(p_reason), now() + make_interval(days => p_days))
  on conflict (user_id) do update set reason = excluded.reason, until = excluded.until, created_at = now();
  perform public.write_admin_log('member_block', null, coalesce(left(v_name, 1), '') || '**',
    null, null, btrim(p_reason) || ' · ' || coalesce(p_days || '일', '풀 때까지'));
end;
$$;

create function public.admin_unblock_member(p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  delete from public.member_blocks where user_id = p_user;
  if not found then return false; end if;
  perform public.write_admin_log('member_unblock', null,
    (select coalesce(left(nickname, 1), '') || '**' from public.profiles where id = p_user));
  return true;
end;
$$;
revoke all on function public.admin_members(text, boolean, integer), public.admin_block_member(uuid, text, integer), public.admin_unblock_member(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_members(text, boolean, integer), public.admin_block_member(uuid, text, integer), public.admin_unblock_member(uuid) to authenticated;

-- 3. 신고 · 문의: 종류, 글, 식당으로 좁혀 본다. 같은 식당에 쌓인 건수를 함께 준다. 열어 본 것은 접속기록에 남긴다
drop function public.admin_feedback(boolean, bigint);
drop function public.feedback_page(boolean, bigint);
create function public.admin_feedback(p_open boolean default true, p_before bigint default null, p_kind text default null, p_query text default null, p_store bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_like text := '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_out jsonb;
begin
  perform public.assert_admin();
  select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') into v_out from (
    select f.*, r.store_name, r.is_closed, r.phone as store_phone, p.nickname,
           case when f.status = 'open' and f.restaurant_id is not null then
             (select count(*) from public.feedback o where o.restaurant_id = f.restaurant_id and o.status = 'open') end as same_store
      from public.feedback f
      left join public.restaurants r on r.id = f.restaurant_id
      left join public.profiles p on p.id = f.user_id
     where (f.status = 'open') = p_open and (p_before is null or f.id < p_before)
       and (p_kind is null or f.kind = p_kind)
       and (p_store is null or f.restaurant_id = p_store)
       and (v_like = '%%' or r.store_name ilike v_like or f.body ilike v_like or p.nickname ilike v_like)
     order by f.id desc limit 30) t;
  if v_out <> '[]' then
    perform public.record_access('feedback', (select array_agg((x ->> 'user_id')::uuid) from jsonb_array_elements(v_out) x),
                                 (select array_agg(x ->> 'id') from jsonb_array_elements(v_out) x));
  end if;
  return v_out;
end;
$$;
revoke all on function public.admin_feedback(boolean, bigint, text, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.admin_feedback(boolean, bigint, text, text, bigint) to authenticated;

-- 4. 정보 채움률: 공공 자료로 채운 영업시간과 휴무일(store_facts)은 손님에게 보이므로 채운 것으로 센다
do $$
declare
  c_hours constant text := $q$count(*) filter (where open_time is not null and close_time is not null)$q$;
  c_closed constant text := $q$count(nullif(closed_days, ''))$q$;
  v_def text := pg_get_functiondef('public.admin_insights(integer)'::regprocedure);
begin
  if strpos(v_def, c_hours) = 0 or strpos(v_def, c_closed) = 0 then
    raise exception 'admin_insights가 예상과 다릅니다. admin_stats.sql과 비교해 주세요.';
  end if;
  v_def := replace(v_def, c_hours, $q$count(*) filter (where open_time is not null and close_time is not null
                 or exists (select 1 from public.store_facts f where f.restaurant_id = restaurants.id and not f.off and f.hours is not null))$q$);
  v_def := replace(v_def, c_closed, $q$count(*) filter (where nullif(closed_days, '') is not null
                 or exists (select 1 from public.store_facts f where f.restaurant_id = restaurants.id and not f.off and f.closed_days is not null))$q$);
  execute v_def;
end;
$$;

select public.accept_security();

commit;

notify pgrst, 'reload schema';

-- 되돌리기 (화면을 먼저 이전 판으로 되돌린다): tr_stop_blocked 트리거들과 stop_blocked, member_blocks, admin_members, admin_block_member,
-- admin_unblock_member를 지우고, access_log.sql의 admin_feedback · feedback_page 부분과 admin_stats.sql의 admin_insights를 다시 실행한다.
