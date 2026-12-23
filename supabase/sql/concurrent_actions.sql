-- 같은 순간에 누른 일이 서로 어긋나지 않게 한다. owner_input_checks.sql 다음에 한 번 실행한다.
--
-- 가게 신청을 다루는 함수는 모두 restaurants 행을 먼저 잠그고 그다음 owner_verifications를 본다.
-- 순서가 다르면 서로 기다리다 오류가 나고, 잠그지 않으면 방금 바뀐 상태를 못 보고 덮어쓴다.
begin;

-- 1. 반려. 가게를 먼저 잠근다
CREATE OR REPLACE FUNCTION public.reject_restaurant(p_verification_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_restaurant_id bigint; v_owner_id uuid; v_is_public boolean;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION '관리자만 반려할 수 있습니다.'; END IF;
  PERFORM 1 FROM public.restaurants
   WHERE id = (SELECT restaurant_id FROM public.owner_verifications WHERE id = p_verification_id) FOR UPDATE;
  UPDATE public.owner_verifications SET status = 'rejected', reject_reason = p_reason, updated_at = now()
   WHERE id = p_verification_id AND status = 'pending' RETURNING restaurant_id, owner_id INTO v_restaurant_id, v_owner_id;
  IF NOT FOUND THEN RAISE EXCEPTION '이미 처리되었거나 찾을 수 없는 심사 요청입니다.'; END IF;
  SELECT is_verified INTO v_is_public FROM public.restaurants WHERE id = v_restaurant_id;
  IF v_is_public = true THEN UPDATE public.restaurants SET owner_id = NULL WHERE id = v_restaurant_id AND owner_id = v_owner_id; END IF;
END; $function$;

-- 2. 신청 취소. 승인되는 순간에 취소해도 승인된 가게를 지우지 않는다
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

  SELECT is_verified INTO v_is_verified
    FROM public.restaurants WHERE id = p_restaurant_id AND owner_id = v_owner FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '본인 가게가 아니거나 이미 해제되었습니다.'; END IF;

  -- 잠근 뒤에 봐야 그사이 승인된 것을 놓치지 않는다
  IF EXISTS (SELECT 1 FROM public.owner_verifications
              WHERE restaurant_id = p_restaurant_id AND owner_id = v_owner AND status = 'approved') THEN
    RAISE EXCEPTION '승인된 가게는 [가게 정보 수정]에서 연동 해제하세요.';
  END IF;

  IF v_is_verified = false THEN
    -- 사장님이 직접 만든 미승인 가게: 행 삭제 (verifications는 CASCADE로 자동 삭제)
    DELETE FROM public.restaurants WHERE id = p_restaurant_id AND owner_id = v_owner;
  ELSE
    -- 공공데이터 연동 가게: 소유권만 해제
    UPDATE public.restaurants SET owner_id = NULL WHERE id = p_restaurant_id AND owner_id = v_owner;
    DELETE FROM public.owner_verifications
     WHERE restaurant_id = p_restaurant_id AND owner_id = v_owner AND status IN ('pending','rejected');
  END IF;
END; $function$;

-- 3. 연동 해제와 폐업
CREATE OR REPLACE FUNCTION public.disconnect_store(p_store_id bigint, p_action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  perform 1 from public.restaurants where id = p_store_id and owner_id = v_uid for update;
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
  perform 1 from public.profiles where id = v_uid for update; -- 두 가게를 동시에 해제해도 마지막 가게를 알아본다
  if not exists (select 1 from public.restaurants where owner_id = v_uid and is_closed = false) then
    update public.profiles set user_type = 'member', updated_at = now() where id = v_uid and user_type = 'owner';
  end if;
end; $function$;

-- 4. 서류를 내지 않은 신청 정리
CREATE OR REPLACE FUNCTION public.release_idle_claims()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  with idle as (
    -- 지금 서류를 내고 있는 가게는 건너뛴다
    select v.id, v.restaurant_id, v.owner_id
      from public.restaurants r join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id
     where r.is_verified and not r.is_closed
       and v.status = 'pending' and v.biz_reg_url is null and v.updated_at < now() - interval '7 days'
       for update skip locked
  ), gone as (
    delete from public.owner_verifications v using idle where v.id = idle.id
  )
  update public.restaurants r set owner_id = null from idle where r.id = idle.restaurant_id and r.owner_id = idle.owner_id;
end; $function$;

-- 5. 발주 기록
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

  perform pg_advisory_xact_lock(hashtextextended('desk:' || v_uid::text, 0)); -- 동시에 눌러도 하루 20건까지
  if (select count(*) from public.supply_orders where restaurant_id = p_store and owner_id = v_uid and ordered_on = p_day and id <> p_id) >= 20 then
    raise exception '하루에 20번까지 기록할 수 있습니다.';
  end if;
  insert into public.supply_orders as o (id, restaurant_id, owner_id, ordered_on, items)
  values (p_id, p_store, v_uid, p_day, v_items)
  on conflict (id) do update set ordered_on = excluded.ordered_on, items = excluded.items, updated_at = now()
    where o.owner_id = v_uid and o.restaurant_id = p_store;
  if not found then raise exception '내 기록만 고칠 수 있습니다.'; end if;
end;
$function$;

-- 6. 식당 추천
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
  perform pg_advisory_xact_lock(hashtextextended('pick:' || v_uid::text, 0)); -- 두 번 눌러도 안내가 나가게 한다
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
$function$;

commit;
