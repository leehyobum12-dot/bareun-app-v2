-- 전화번호 신고를 받으면 번호를 바로 가리고, 관리자가 한 번 눌러 고치거나 되돌린다
-- concurrent_actions.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
begin;

-- 1. 신고 때문에 가린 번호. 되돌릴 때 쓰고, 신고를 지울 때(처리하고 1년 뒤) 함께 사라진다
alter table public.feedback add column hidden_phone text;
create index feedback_hidden_phone_idx on public.feedback (created_at) where hidden_phone is not null;

-- 2. 손님 신고에 '전화번호를 지워 주세요'(phone_off)를 더한다. 관리자 화면에는 지금 번호도 함께 보낸다
do $$
declare
  c_old constant text := $q$'closed', 'phone', 'hours'$q$;
  c_new constant text := $q$'closed', 'phone', 'phone_off', 'hours'$q$;
  c_cols constant text := 'select f.*, r.store_name, r.is_closed,';
  v_send text := pg_get_functiondef('public.send_feedback(text, text, text, bigint, text)'::regprocedure);
  v_list text := pg_get_functiondef('public.admin_feedback(boolean, bigint)'::regprocedure);
begin
  if strpos(v_send, c_old) = 0 or strpos(v_list, c_cols) = 0 then
    raise exception 'send_feedback이나 admin_feedback이 예상과 다릅니다. admin_tools.sql과 비교해 주세요.';
  end if;
  execute replace(v_send, c_old, c_new);
  execute replace(v_list, c_cols, 'select f.*, r.store_name, r.is_closed, r.phone as store_phone,');
end;
$$;

-- 3. 신고가 들어올 때 번호를 가린다. 장난에 대비해 아래 경우에는 가리지 않고 관리자를 기다린다
--    - 사장님이 연결된 가게, 관리자가 이미 확인해 적은 번호
--    - 하루에 10곳을 넘을 때
create function public.hide_reported_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.restaurants;
begin
  perform pg_advisory_xact_lock(hashtextextended('hide_reported_phone', 0));
  -- 신고 표의 외래 키가 잡는 잠금과 부딪혀 서로 기다리지 않게 no key로 잠근다
  select * into r from public.restaurants where id = new.restaurant_id for no key update;
  if coalesce(r.phone, '') = '' or r.owner_id is not null then return new; end if;
  if exists (
    select 1 from public.admin_log
     where target_id = r.id and action in ('store_edit', 'store_undo') and undone_at is null and after ->> 'phone' = r.phone
  ) then return new; end if;
  if (select count(*) from public.feedback where hidden_phone is not null and created_at > now() - interval '1 day') >= 10 then
    return new;
  end if;

  update public.restaurants set phone = null where id = r.id;
  new.hidden_phone := r.phone;
  -- 누가 신고했는지는 남기지 않는다
  insert into public.admin_log (admin_id, action, target_id, title, before, after)
  values (null, 'store_phone_hide', r.id, r.store_name, jsonb_build_object('phone', r.phone), '{"phone": null}');
  return new;
end;
$$;
create trigger tr_hide_reported_phone before insert on public.feedback
  for each row when (new.kind = 'report' and new.reason in ('phone', 'phone_off')) execute function public.hide_reported_phone();

-- 4. 관리자가 번호를 정하고 신고를 닫는다
--    p_now는 화면에서 본 지금 번호, p_phone은 앞으로 보여 줄 번호(null이면 비워 둔다)
create function public.admin_settle_phone(p_id bigint, p_now text, p_phone text, p_reply text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.feedback;
  r public.restaurants;
  v_phone text := nullif(btrim(p_phone), '');
begin
  perform public.assert_admin();
  if v_phone is not null and not public.is_store_phone(v_phone) then
    raise exception '전화번호를 확인해 주세요. (예: 064-123-4567)';
  end if;
  select * into f from public.feedback where id = p_id;
  if f.id is null or f.kind <> 'report' or f.reason not in ('phone', 'phone_off') then
    raise exception '전화번호 신고가 아닙니다.';
  end if;
  select * into r from public.restaurants where id = f.restaurant_id for update;
  if r.phone is distinct from p_now then
    raise exception '그사이 번호가 바뀌었습니다. 새로고침한 뒤 다시 해 주세요.';
  end if;
  -- 신고하기 전 번호 그대로면 신고가 맞지 않았던 것이다
  perform public.admin_close_feedback(p_id,
    case when v_phone is not null and v_phone = coalesce(f.hidden_phone, r.phone) then 'rejected' else 'done' end, p_reply);
  -- 번호가 같아도 기록을 남긴다. 확인한 번호라서 다음 신고에는 저절로 가려지지 않는다
  if v_phone is not null or r.phone is not null then
    perform public.change_store(r.id, jsonb_build_object('phone', r.phone), jsonb_build_object('phone', v_phone), 'store_edit', '전화번호 신고 처리');
  end if;
end;
$$;

-- 5. 권한
revoke all on function public.hide_reported_phone(), public.admin_settle_phone(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_settle_phone(bigint, text, text, text) to authenticated;

commit;

-- 되돌리기 (가려진 번호를 먼저 되살린다):
--   update public.restaurants r set phone = f.hidden_phone from public.feedback f
--    where f.restaurant_id = r.id and f.status = 'open' and f.hidden_phone is not null and r.phone is null;
--   drop trigger tr_hide_reported_phone on public.feedback;
--   drop function public.hide_reported_phone(), public.admin_settle_phone(bigint, text, text, text);
--   send_feedback과 admin_feedback은 admin_tools.sql의 것을 다시 실행하고(create or replace로), hidden_phone 칸을 지운다.
