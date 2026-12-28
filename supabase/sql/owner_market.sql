-- 가게 물건 거래: 승인된 사장님끼리 가게에서 쓰는 물건을 알리고 연락한다. store_photos.sql 다음에 한 번 실행한다. 앱보다 먼저여도 된다.
--
-- 실행해도 닫힌 채로 있다. 관리자 > 가게 물건 거래에서 열어야 사장님이 쓸 수 있다.
-- 돈을 받거나 맡지 않는다. 연락처와 판매자 정보는 받는 쪽이 연락 요청을 받아들인 뒤에 그 두 사람에게만 보인다.
-- 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

-- 1. 표
create table public.market_state (
  only_one boolean primary key default true check (only_one),
  is_open boolean not null default false
);
insert into public.market_state default values;

-- 게시판에서 쓰는 정보. 규칙 동의와 정보 동의를 따로 받는다. 팔지 않는 사장님은 전화번호만 적는다
create table public.market_people (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  phone text not null,
  rep_name text,
  email text,
  mail_no text,               -- 통신판매업 신고번호. 신고한 사장님만
  rules_at timestamptz not null default now(),
  info_at timestamptz not null default now()
);

create table public.market_posts (
  id uuid primary key,        -- 앱이 정한다. 저장이 끊겨 다시 눌러도 두 번 올라가지 않는다
  owner_id uuid references auth.users (id) on delete set null, -- 탈퇴해도 글 기록은 6개월 남긴다
  restaurant_id bigint references public.restaurants (id) on delete set null,
  kind text not null check (kind in ('sell', 'give', 'want')),
  category text not null check (category in ('cold', 'fire', 'cook', 'table', 'seat', 'dish', 'etc')),
  title text not null,
  price integer check (price between 100 and 100000000),
  place text not null,        -- 시와 읍·면·동까지만
  bought text,
  state text not null,
  faults text,
  electric boolean not null default false,
  gas text check (gas in ('LPG', 'LNG')),
  mark text,                  -- KC 인증번호나 가스 검사 각인의 번호. 판매자가 적은 것
  pickup text,
  photos text[] not null default '{}' check (cardinality(photos) <= 5),
  status text not null default 'open' check (status in ('open', 'done', 'deleted', 'removed')),
  hidden_until timestamptz,   -- 확인하는 동안 가린다. 30일이 지나면 저절로 다시 보인다
  reason text,                -- 관리자가 가리거나 지운 이유
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  check ((status = 'open') = (ended_at is null)),
  check (kind <> 'sell' or price is not null),
  check (kind = 'want' or faults is not null),
  check (kind = 'want' or (not electric and gas is null) or (mark is not null and cardinality(photos) > 0))
);
create index market_posts_open_idx on public.market_posts (created_at desc) where status = 'open';
create index market_posts_owner_idx on public.market_posts (owner_id);
create index market_posts_store_idx on public.market_posts (restaurant_id);
create index market_posts_ended_idx on public.market_posts (ended_at);

-- 연락 요청. 받아들인 때의 두 사람 정보를 함께 적어 둔다. 한쪽이 탈퇴해도 상대가 다툼을 풀 수 있어야 한다
create table public.market_asks (
  id uuid primary key,
  post_id uuid references public.market_posts (id) on delete set null,
  offer_id uuid references public.market_posts (id) on delete set null, -- '구해요' 글에는 내가 올린 물건을 골라 연락한다
  title text not null,
  asker_id uuid references auth.users (id) on delete set null,
  writer_id uuid references auth.users (id) on delete set null,
  note text,
  status text not null default 'waiting' check (status in ('waiting', 'accepted', 'declined')),
  seller_info jsonb,
  buyer_info jsonb,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create unique index market_asks_once_idx on public.market_asks (post_id, asker_id);
create index market_asks_offer_idx on public.market_asks (offer_id);
create index market_asks_asker_idx on public.market_asks (asker_id);
create index market_asks_writer_idx on public.market_asks (writer_id);

create table public.market_reports (
  id uuid primary key,
  post_id uuid references public.market_posts (id) on delete set null,
  title text not null,
  reporter_id uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('fraud', 'banned', 'rights', 'privacy', 'other')),
  note text not null,
  result text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index market_reports_post_idx on public.market_reports (post_id);
create index market_reports_reporter_idx on public.market_reports (reporter_id);

create table public.market_blocks (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  other_id uuid not null references auth.users (id) on delete cascade,
  place text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, other_id)
);
create index market_blocks_other_idx on public.market_blocks (other_id);

-- 게시판만 멈춘다. 라운지의 다른 기능은 쓸 수 있다. until이 비어 있으면 풀 때까지다
create table public.market_bans (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  reason text not null,
  until timestamptz,
  created_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['market_state', 'market_people', 'market_posts', 'market_asks', 'market_reports', 'market_blocks', 'market_bans'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end;
$$;
create trigger tr_stop_blocked before insert on public.market_posts for each row execute function public.stop_blocked();
create trigger tr_stop_blocked before insert on public.market_asks for each row execute function public.stop_blocked();

-- 2. 함께 쓰는 것
-- 보기만 할 때도 연 게시판의 승인된 사장님이어야 한다
create function public.assert_market(p_store bigint)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not (select is_open from public.market_state) then raise exception '가게 물건 거래는 아직 열지 않았어요.'; end if;
  return public.assert_my_store(p_store);
end;
$$;

-- 글을 올리거나 연락할 때: 멈춘 사장님이 아니고, 규칙과 정보 이용에 동의했어야 한다
create function public.assert_market_write(p_store bigint, p_selling boolean)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_market(p_store);
  p public.market_people;
begin
  if exists (select 1 from public.market_bans where owner_id = v_uid and (until is null or until > now())) then
    raise exception '가게 물건 거래 이용이 제한되어 있어요. 신고 · 문의에서 이의를 낼 수 있어요.';
  end if;
  select * into p from public.market_people where owner_id = v_uid;
  if not found then raise exception '이용 규칙과 정보 안내에 먼저 동의해 주세요.'; end if;
  if p_selling and (p.rep_name is null or p.email is null) then raise exception '팔거나 나누려면 대표자 이름과 이메일을 먼저 적어 주세요.'; end if;
  return v_uid;
end;
$$;

-- 거래를 약속하기 전에 상대에게 보여 주는 정보. 파는 사람은 신원 정보를 모두, 사는 사람은 상호와 전화번호만
create function public.market_info(p_owner uuid, p_store bigint, p_selling boolean)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('store', r.store_name, 'phone', p.phone)
         || case when p_selling then jsonb_build_object('name', p.rep_name, 'address', coalesce(r.road_name, r.lot_num), 'email', p.email,
                                                        'biz_no', v.biz_reg_number, 'mail_no', p.mail_no) else '{}' end
    from public.market_people p
    join public.restaurants r on r.owner_id = p.owner_id and not coalesce(r.is_closed, false)
    join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = p.owner_id and v.status = 'approved'
   where p.owner_id = p_owner
   order by (r.id = p_store) desc nulls last, r.id limit 1; -- 가게가 여럿이면 글을 올린 가게
$$;

create function public.market_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.market_blocks where (owner_id, other_id) in ((p_a, p_b), (p_b, p_a)));
$$;

-- 지금 거래할 수 있는 글인지
create function public.market_live(p public.market_posts)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.status = 'open' and p.owner_id is not null and (p.hidden_until is null or p.hidden_until <= now())
     and not exists (select 1 from public.market_bans b where b.owner_id = p.owner_id and (b.until is null or b.until > now()));
$$;

-- 전화번호를 글에 적으면 판매자 정보를 보여 주지 않고 거래하게 되므로 받지 않는다
create function public.assert_market_words(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text ~ '01[016789][^0-9]{0,3}[0-9]{3,4}[^0-9]{0,3}[0-9]{4}' or p_text ~* '(https?://|open\.kakao)' then
    raise exception '전화번호와 바깥 주소는 적을 수 없어요. 연락 요청을 받아들이면 서로의 번호가 보여요.';
  end if;
end;
$$;

create function public.tell_market(p_user uuid, p_title text, p_body text, p_link text default '/owner?view=market')
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, deeplink) select p_user, p_title, p_body, p_link where p_user is not null;
$$;

create function public.market_post_json(p public.market_posts)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('id', p.id, 'kind', p.kind, 'category', p.category, 'title', p.title, 'price', p.price, 'place', p.place, 'bought', p.bought,
    'state', p.state, 'faults', p.faults, 'electric', p.electric, 'gas', p.gas, 'mark', p.mark, 'pickup', p.pickup, 'photos', p.photos,
    'status', p.status, 'at', p.created_at);
$$;

-- 3. 화면이 읽는 것
create function public.market_board(p_store bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_market(p_store);
begin
  return jsonb_build_object(
    'me', (select jsonb_build_object('phone', phone, 'name', rep_name, 'email', email, 'mail_no', mail_no) from public.market_people where owner_id = v_uid),
    'ban', (select jsonb_build_object('reason', reason, 'until', until) from public.market_bans where owner_id = v_uid and (until is null or until > now())),
    'posts', (select coalesce(jsonb_agg(public.market_post_json(x::public.market_posts) order by x.created_at desc), '[]')
                from (select p.* from public.market_posts p
                       where p.status = 'open' and p.owner_id <> v_uid and public.market_live(p) and not public.market_blocked(v_uid, p.owner_id)
                       order by p.created_at desc limit 300) x),
    -- 가리거나 지운 글이 있던 자리. 무엇이었는지는 보여 주지 않는다
    'gone', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'removed', p.status = 'removed', 'at', p.created_at) order by p.created_at desc), '[]')
               from public.market_posts p
              where p.owner_id <> v_uid and (p.status = 'removed' and p.ended_at > now() - interval '30 days' or p.status = 'open' and p.hidden_until > now())),
    'mine', (select coalesce(jsonb_agg(public.market_post_json(p) || jsonb_build_object('hidden_until', case when p.hidden_until > now() then p.hidden_until end, 'reason', p.reason)
                                       order by p.created_at desc), '[]')
               from public.market_posts p where p.owner_id = v_uid and p.status <> 'deleted'),
    -- 정보는 거래가 끝나고 30일까지 보인다. 다툼을 풀 때 필요하다
    'asks', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'post', a.post_id, 'title', a.title, 'note', a.note, 'status', a.status, 'at', a.created_at,
                                         'sent', a.asker_id = v_uid, 'offer', case when o.id is not null then public.market_post_json(o) end,
                                         'open', p.status = 'open',
                                         'info', case when a.status = 'accepted' and (p.ended_at is null or p.ended_at > now() - interval '30 days') and a.answered_at > now() - interval '1 year'
                                                      then case when (a.offer_id is not null) = (a.asker_id = v_uid) then a.buyer_info else a.seller_info end end)
                                       order by a.created_at desc), '[]')
               from public.market_asks a join public.market_posts p on p.id = a.post_id left join public.market_posts o on o.id = a.offer_id
              where v_uid in (a.asker_id, a.writer_id)
                and (a.status = 'accepted' or not public.market_blocked(a.asker_id, a.writer_id))),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'place', place, 'at', created_at) order by id desc), '[]') from public.market_blocks where owner_id = v_uid),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'at', created_at, 'result', result) order by created_at desc), '[]')
                  from public.market_reports where reporter_id = v_uid and (closed_at is null or closed_at > now() - interval '90 days')));
end;
$$;

-- 4. 사장님이 하는 일
create function public.save_market_person(p_store bigint, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_market(p_store);
  v_phone text := btrim(coalesce(p_data ->> 'phone', ''));
  v_name text := nullif(btrim(coalesce(p_data ->> 'name', '')), '');
  v_email text := nullif(btrim(coalesce(p_data ->> 'email', '')), '');
  v_mail text := nullif(btrim(coalesce(p_data ->> 'mail_no', '')), '');
begin
  if p_data -> 'rules' is distinct from 'true' or p_data -> 'info' is distinct from 'true' then raise exception '이용 규칙과 정보 안내에 각각 동의해 주세요.'; end if;
  if v_phone = '' or not public.is_store_phone(v_phone) then raise exception '전화번호를 확인해 주세요. (예: 010-1234-5678)'; end if;
  if length(v_name) > 40 or length(v_mail) > 40 or length(v_email) > 100 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception '대표자 이름과 이메일을 확인해 주세요.';
  end if;
  insert into public.market_people as m (owner_id, phone, rep_name, email, mail_no) values (v_uid, v_phone, v_name, v_email, v_mail)
  on conflict (owner_id) do update set phone = excluded.phone, rep_name = excluded.rep_name, email = excluded.email, mail_no = excluded.mail_no, info_at = now();
end;
$$;

create function public.save_market_post(p_id uuid, p_store bigint, p_post jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := p_post ->> 'kind';
  v_uid uuid := public.assert_market_write(p_store, coalesce(v_kind <> 'want', true));
  v_title text := btrim(coalesce(p_post ->> 'title', ''));
  v_state text := btrim(coalesce(p_post ->> 'state', ''));
  v_faults text := nullif(btrim(coalesce(p_post ->> 'faults', '')), '');
  v_bought text := nullif(btrim(coalesce(p_post ->> 'bought', '')), '');
  v_mark text := nullif(btrim(coalesce(p_post ->> 'mark', '')), '');
  v_pickup text := nullif(btrim(coalesce(p_post ->> 'pickup', '')), '');
  v_gas text := nullif(p_post ->> 'gas', '');
  v_electric boolean := coalesce((p_post ->> 'electric')::boolean, false);
  v_price integer := (p_post ->> 'price')::integer;
  v_photos text[] := array(select jsonb_array_elements_text(case when jsonb_typeof(p_post -> 'photos') = 'array' then p_post -> 'photos' else '[]' end));
  v_place text;
  v_old public.market_posts;
begin
  if p_id is null or v_kind is null or v_kind not in ('sell', 'give', 'want') then raise exception '글 종류를 골라 주세요.'; end if;
  if coalesce(p_post ->> 'category', '') not in ('cold', 'fire', 'cook', 'table', 'seat', 'dish', 'etc') then raise exception '물건 종류를 골라 주세요.'; end if;
  if p_post -> 'checked' is distinct from 'true' then raise exception '올리기 전에 확인할 것을 모두 확인해 주세요.'; end if;
  if length(v_title) not between 2 and 40 then raise exception '물건 이름을 40자까지 적어 주세요.'; end if;
  if length(v_state) not between 2 and 300 then raise exception '상태를 300자까지 적어 주세요.'; end if;
  if length(v_bought) > 30 or length(v_faults) > 300 or length(v_mark) > 60 or length(v_pickup) > 60 then raise exception '글자 수가 너무 많아요.'; end if;
  if v_kind = 'sell' and v_price is null or v_price not between 100 and 100000000 then raise exception '가격은 100원에서 1억원까지 숫자로 적어 주세요.'; end if;
  if v_gas not in ('LPG', 'LNG') then raise exception '가스 종류를 골라 주세요.'; end if;
  if v_kind <> 'want' then
    if v_faults is null then raise exception '고장 난 곳을 적어 주세요. 없으면 없다고 적어 주세요.'; end if;
    if p_post ->> 'category' = 'fire' and v_gas is null and not v_electric then raise exception '화구는 가스인지 전기인지 골라 주세요.'; end if;
    if (v_electric or v_gas is not null) and (v_mark is null or cardinality(v_photos) = 0) then
      raise exception '전기 제품과 가스 기구는 인증·검사 표시의 번호와 표시 사진이 있어야 올릴 수 있어요.';
    end if;
  end if;
  -- 이름에 나오면 올릴 수 없는 물건이다. 나머지는 신고를 받아 확인한다
  if v_title ~ '(권리금|임대차|종량제|상품권|건강기능식품|의료기기|가스통|부탄가스|사업자등록증|영업신고증)' then
    raise exception '올릴 수 없는 물건이에요. 이용 규칙에서 팔면 안 되는 물건을 확인해 주세요.';
  end if;
  perform public.assert_market_words(concat_ws(E'\n', v_title, v_bought, v_state, v_faults, v_pickup));
  if cardinality(v_photos) > 5 or exists (
    select 1 from unnest(v_photos) f where f not like v_uid::text || '/%'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'market_photos' and o.name = f)) then
    raise exception '사진을 다시 골라 주세요.';
  end if;

  select * into v_old from public.market_posts where id = p_id for update;
  if found and (v_old.owner_id is distinct from v_uid or not public.market_live(v_old)) then raise exception '지금은 고칠 수 없는 글이에요.'; end if;
  if v_old.id is null then
    if (select count(*) from public.market_posts where owner_id = v_uid and status = 'open') >= 20 then raise exception '글은 한 번에 20개까지 올릴 수 있어요. 끝난 거래는 거래 완료로 바꿔 주세요.'; end if;
    if (select count(*) from public.market_posts where owner_id = v_uid and created_at > now() - interval '1 day') >= 10 then raise exception '오늘은 더 올릴 수 없어요.'; end if;
  end if;
  select concat_ws(' ', nullif(btrim(r.si), ''), nullif(btrim(r.emd), '')) into v_place from public.restaurants r where r.id = p_store;

  insert into public.market_posts as m (id, owner_id, restaurant_id, kind, category, title, price, place, bought, state, faults, electric, gas, mark, pickup, photos)
  values (p_id, v_uid, p_store, v_kind, p_post ->> 'category', v_title, case when v_kind <> 'give' then v_price end, v_place, v_bought, v_state,
          case when v_kind <> 'want' then v_faults end, v_electric, v_gas, case when v_kind <> 'want' then v_mark end, v_pickup, v_photos)
  on conflict (id) do update set category = excluded.category, title = excluded.title, price = case when m.kind <> 'give' then excluded.price end,
    bought = excluded.bought, state = excluded.state, faults = coalesce(excluded.faults, m.faults), electric = excluded.electric, gas = excluded.gas,
    mark = excluded.mark, pickup = excluded.pickup, photos = excluded.photos, updated_at = now()
   where m.kind = excluded.kind; -- 종류를 바꾸면 이미 온 연락의 파는 사람과 사는 사람이 뒤바뀐다
  if not found then raise exception '글 종류는 바꿀 수 없어요. 새로 올려 주세요.'; end if;
end;
$$;

-- 거래 완료로 바꾸거나 지운다. 게시판을 닫았거나 이용이 멈춘 사장님도 내 글은 내릴 수 있다
create function public.end_market_post(p_id uuid, p_done boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.market_posts set status = case when p_done then 'done' else 'deleted' end, ended_at = now()
   where id = p_id and owner_id = public.get_jwt_uid() and status = 'open';
$$;

create function public.ask_market(p_id uuid, p_store bigint, p_post uuid, p_offer uuid, p_note text, p_agree boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  p public.market_posts;
begin
  select * into p from public.market_posts where id = p_post;
  v_uid := public.assert_market_write(p_store, coalesce(p.kind = 'want', false));
  if exists (select 1 from public.market_asks where id = p_id and asker_id = v_uid) then return; end if;
  if p_agree is distinct from true then raise exception '가게에서 쓰는 거래인지, 정보를 보여 줘도 되는지 확인해 주세요.'; end if;
  if p.id is null or p.owner_id = v_uid or not public.market_live(p) or public.market_blocked(v_uid, p.owner_id) then raise exception '지금은 연락할 수 없는 글이에요.'; end if;
  -- 구해요 글에도 파는 물건의 표시와 고장이 먼저 보여야 한다
  if (p.kind = 'want') <> (p_offer is not null)
     or p_offer is not null and not exists (select 1 from public.market_posts o where o.id = p_offer and o.owner_id = v_uid and o.kind <> 'want' and public.market_live(o)) then
    raise exception '내가 올린 물건을 골라 주세요.';
  end if;
  if length(v_note) > 200 then raise exception '하고 싶은 말은 200자까지 적어 주세요.'; end if;
  perform public.assert_market_words(v_note);
  if exists (select 1 from public.market_asks where post_id = p_post and asker_id = v_uid) then raise exception '이미 연락을 요청한 글이에요.'; end if;
  if (select count(*) from public.market_asks where asker_id = v_uid and created_at > now() - interval '1 day') >= 20 then raise exception '오늘은 더 요청할 수 없어요.'; end if;
  insert into public.market_asks (id, post_id, offer_id, title, asker_id, writer_id, note) values (p_id, p_post, p_offer, p.title, v_uid, p.owner_id, v_note);
  perform public.tell_market(p.owner_id, '가게 물건 거래에 연락 요청이 왔어요', p.title);
end;
$$;

create function public.answer_market_ask(p_id uuid, p_store bigint, p_accept boolean, p_agree boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_market(p_store);
  a public.market_asks;
  p public.market_posts;
  v_seller jsonb;
  v_buyer jsonb;
begin
  select * into a from public.market_asks where id = p_id and writer_id = v_uid and status = 'waiting' for update;
  if not found then raise exception '이미 답한 요청이에요. 새로고침해 주세요.'; end if;
  if not coalesce(p_accept, false) then
    update public.market_asks set status = 'declined', answered_at = now() where id = p_id;
    perform public.tell_market(a.asker_id, '이번에는 거래하지 않기로 했어요', a.title);
    return;
  end if;
  if p_agree is distinct from true then raise exception '정보를 보여 주는 데 동의해 주세요.'; end if;
  select * into p from public.market_posts where id = a.post_id;
  perform public.assert_market_write(p_store, p.kind <> 'want');
  if not public.market_live(p) or public.market_blocked(v_uid, a.asker_id)
     or a.offer_id is not null and not exists (select 1 from public.market_posts o where o.id = a.offer_id and public.market_live(o)) then
    raise exception '지금은 연락할 수 없는 글이에요.';
  end if;
  v_seller := public.market_info(case when p.kind = 'want' then a.asker_id else v_uid end, coalesce((select o.restaurant_id from public.market_posts o where o.id = a.offer_id), p.restaurant_id), true);
  v_buyer := public.market_info(case when p.kind = 'want' then v_uid else a.asker_id end, p.restaurant_id, false);
  -- 판매자 정보가 하나라도 비면 연락을 잇지 않는다
  if v_buyer is null or v_seller is null or exists (select 1 from unnest(array['store', 'name', 'address', 'phone', 'email', 'biz_no']) k where coalesce(btrim(v_seller ->> k), '') = '') then
    raise exception '판매자 정보가 모두 있어야 연락을 이을 수 있어요. 가게 정보와 내 거래 정보를 확인해 주세요.';
  end if;
  update public.market_asks set status = 'accepted', answered_at = now(), seller_info = v_seller, buyer_info = v_buyer where id = p_id;
  perform public.tell_market(a.asker_id, '연락 요청을 받아들였어요', a.title || ': 상대 정보를 확인하고 연락해 보세요.');
end;
$$;

create function public.report_market_post(p_id uuid, p_store bigint, p_post uuid, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_market(p_store);
  v_note text := btrim(coalesce(p_note, ''));
  p public.market_posts;
begin
  if exists (select 1 from public.market_reports where id = p_id and reporter_id = v_uid) then return; end if;
  select * into p from public.market_posts where id = p_post and owner_id is distinct from v_uid and status in ('open', 'done');
  if not found then raise exception '이미 없어진 글이에요.'; end if;
  if coalesce(p_reason, '') not in ('fraud', 'banned', 'rights', 'privacy', 'other') then raise exception '신고하는 까닭을 골라 주세요.'; end if;
  if length(v_note) not between 2 and 500 then raise exception '어떤 점이 문제인지 500자까지 적어 주세요.'; end if;
  if (select count(*) from public.market_reports where reporter_id = v_uid and created_at > now() - interval '1 day') >= 10 then raise exception '오늘은 더 신고할 수 없어요. 신고 · 문의로 알려 주세요.'; end if;
  insert into public.market_reports (id, post_id, title, reporter_id, reason, note) values (p_id, p_post, p.title, v_uid, p_reason, v_note);
  perform public.tell_market(id, '가게 물건 거래에 신고가 왔어요', p.title || ': 3영업일 안에 진행 상황을 알려야 해요.', '/admin/market') from public.profiles where user_type = 'admin';
end;
$$;

create function public.block_market_owner(p_store bigint, p_post uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_market(p_store);
begin
  insert into public.market_blocks (owner_id, other_id, place)
  select v_uid, p.owner_id, p.place from public.market_posts p where p.id = p_post and p.owner_id <> v_uid
  on conflict do nothing;
end;
$$;

create function public.unblock_market_owner(p_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.market_blocks where id = p_id and owner_id = public.get_jwt_uid();
$$;

-- 가게 연결이 끊기거나 폐업하면 글을 내리고 거래 정보를 지운다. 폐업 신고 뒤에는 거래할 수 없다
create function public.clear_market()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.market_posts set status = 'deleted', ended_at = now() where restaurant_id = old.id and owner_id = old.owner_id and status = 'open';
  update public.market_asks a set status = 'declined', answered_at = now() from public.market_posts p
   where a.status = 'waiting' and p.restaurant_id = old.id and p.owner_id = old.owner_id and p.id in (a.post_id, a.offer_id);
  if not exists (select 1 from public.restaurants r where r.owner_id = old.owner_id and r.id <> old.id and not coalesce(r.is_closed, false)) then
    delete from public.market_people where owner_id = old.owner_id;
  end if;
  return null;
end;
$$;
create trigger tr_clear_market after update of owner_id, is_closed on public.restaurants
  for each row when (old.owner_id is not null and (old.owner_id is distinct from new.owner_id or (coalesce(new.is_closed, false) and not coalesce(old.is_closed, false))))
  execute function public.clear_market();

-- 5. 사진. 비공개 보관함에 두고, 지금 볼 수 있는 글의 사진만 승인된 사장님에게 보인다
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('market_photos', 'market_photos', false, 1048576, '{image/jpeg}');

create function public.market_member(p_uid uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (select is_open from public.market_state) and exists (
    select 1 from public.restaurants r join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id and v.status = 'approved'
     where r.owner_id = p_uid and not coalesce(r.is_closed, false));
$$;

create function public.can_add_market_photo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.market_member(public.get_jwt_uid()) and exists (select 1 from public.market_people where owner_id = public.get_jwt_uid())
     and (select count(*) < 150 from storage.objects where bucket_id = 'market_photos' and name like public.get_jwt_uid()::text || '/%');
$$;

create function public.can_see_market_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_admin() then true
              when not public.market_member(public.get_jwt_uid()) then false
              else p_name like public.get_jwt_uid()::text || '/%'
                or exists (select 1 from public.market_posts p where p.photos @> array[p_name] and public.market_live(p) and not public.market_blocked(public.get_jwt_uid(), p.owner_id)) end;
$$;
create index market_posts_photos_idx on public.market_posts using gin (photos);

create policy market_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'market_photos' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
    and (storage.foldername(name))[1] = (select public.get_jwt_uid())::text and public.can_add_market_photo());
create policy market_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'market_photos' and public.can_see_market_photo(name));

-- 6. 관리자
create function public.admin_market()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'open', (select is_open from public.market_state),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'post', r.post_id, 'title', r.title, 'reason', r.reason, 'note', r.note, 'at', r.created_at) order by r.created_at), '[]')
                  from public.market_reports r where r.closed_at is null),
    'posts', (select coalesce(jsonb_agg(public.market_post_json(x::public.market_posts) || jsonb_build_object('store', s.store_name, 'reason', x.reason,
                                          'hidden_until', case when x.hidden_until > now() then x.hidden_until end,
                                          'ban', (select jsonb_build_object('reason', b.reason, 'until', b.until) from public.market_bans b where b.owner_id = x.owner_id and (b.until is null or b.until > now())))
                                        order by x.created_at desc), '[]')
                from (select p.* from public.market_posts p
                       where p.status <> 'deleted' or exists (select 1 from public.market_reports r where r.post_id = p.id and r.closed_at is null)
                       order by exists (select 1 from public.market_reports r where r.post_id = p.id and r.closed_at is null) desc, p.created_at desc limit 200) x
                left join public.restaurants s on s.id = x.restaurant_id));
end;
$$;

create function public.admin_open_market(p_open boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  update public.market_state set is_open = p_open where is_open <> p_open;
  if found then perform public.write_admin_log(case when p_open then 'market_open' else 'market_close' end, null, '가게 물건 거래'); end if;
end;
$$;

-- hide: 확인하는 동안 30일 가림. remove: 지움. show: 가린 글을 다시 보임. keep: 문제가 없어 그대로 둠.
-- 올린 사장님과 신고한 사장님 모두에게 이유를 알린다
create function public.admin_act_market(p_post uuid, p_action text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.market_posts;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_did text := case p_action when 'hide' then '확인하는 동안 글을 최대 30일 가려요' when 'remove' then '글을 지웠어요' when 'show' then '글을 다시 보이게 했어요' when 'keep' then '확인했고 글은 그대로 두었어요' end;
begin
  perform public.assert_admin();
  if v_did is null then raise exception '할 일을 골라 주세요.'; end if;
  if length(v_reason) not between 2 and 200 then raise exception '이유를 200자까지 적어 주세요. 두 사장님에게 그대로 보여요.'; end if;
  select * into p from public.market_posts where id = p_post for update;
  if not found then raise exception '글을 찾을 수 없습니다.'; end if;
  if p_action in ('hide', 'show') and p.status <> 'open' or p_action = 'remove' and p.status = 'removed' then raise exception '이미 끝난 글입니다. 새로고침해 주세요.'; end if;
  if p_action = 'hide' and p.hidden_until > now() then raise exception '이미 가린 글입니다.'; end if;
  if p_action = 'hide' then
    update public.market_posts set hidden_until = now() + interval '30 days', reason = v_reason where id = p_post;
  elsif p_action = 'show' then
    update public.market_posts set hidden_until = null, reason = null where id = p_post;
  elsif p_action = 'remove' then
    update public.market_posts set status = 'removed', ended_at = now(), hidden_until = null, reason = v_reason where id = p_post;
  end if;
  -- 가린 것은 아직 끝난 것이 아니어서 신고를 열어 둔다
  if p_action <> 'keep' then
    perform public.tell_market(p.owner_id, '가게 물건 거래: ' || v_did, p.title || ': ' || v_reason || ' 30일 안에 신고 · 문의로 이의를 낼 수 있어요.');
  end if;
  perform public.tell_market(reporter_id, '신고하신 글을 확인했어요', title || ': ' || v_did || '. ' || v_reason) from public.market_reports where post_id = p_post and closed_at is null;
  update public.market_reports set result = v_did || '. ' || v_reason, closed_at = case when p_action <> 'hide' then now() end where post_id = p_post and closed_at is null;
  perform public.write_admin_log('market_' || p_action, p.restaurant_id, p.title, null, null, v_reason);
end;
$$;

-- p_days: 0이면 풀고, 비어 있으면 풀 때까지 멈춘다
create function public.admin_ban_market(p_post uuid, p_days integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.market_posts;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform public.assert_admin();
  select * into p from public.market_posts where id = p_post and owner_id is not null;
  if not found then raise exception '글을 올린 사장님을 찾을 수 없습니다.'; end if;
  if p_days = 0 then
    delete from public.market_bans where owner_id = p.owner_id;
    perform public.tell_market(p.owner_id, '가게 물건 거래를 다시 쓸 수 있어요', '이용 제한을 풀었어요.');
  else
    if p_days not in (7, 30) then raise exception '기간을 골라 주세요.'; end if;
    if length(v_reason) not between 2 and 200 then raise exception '이유를 200자까지 적어 주세요. 사장님에게 그대로 보여요.'; end if;
    insert into public.market_bans (owner_id, reason, until) values (p.owner_id, v_reason, now() + make_interval(days => p_days))
    on conflict (owner_id) do update set reason = excluded.reason, until = excluded.until, created_at = now();
    perform public.tell_market(p.owner_id, '가게 물건 거래 이용을 제한했어요',
      coalesce(p_days || '일 동안', '따로 알려 드릴 때까지') || ' 쓸 수 없어요. 이유: ' || v_reason || ' 30일 안에 신고 · 문의로 이의를 낼 수 있어요.');
  end if;
  perform public.write_admin_log(case when p_days = 0 then 'market_unban' else 'market_ban' end, p.restaurant_id, p.title, null, null,
    concat_ws(' ', case when p_days > 0 then p_days || '일' end, v_reason));
end;
$$;

-- 7. 보관 기간이 지난 것을 지운다: 글은 끝나고 6개월, 연락은 1년, 신고는 처리하고 3년. 사진은 market-photos 함수가 이어서 지운다
create function public.clean_market()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.market_posts p where p.ended_at < now() - interval '6 months'
     and not exists (select 1 from public.market_reports r where r.post_id = p.id and r.closed_at is null);
  delete from public.market_asks where coalesce(answered_at, created_at) < now() - interval '1 year';
  delete from public.market_reports where closed_at < now() - interval '3 years';
$$;

-- 어느 글에도 없는 사진. 글을 쓰는 중일 수 있어 하루는 둔다
create function public.market_photos_to_clear()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
   where o.bucket_id = 'market_photos' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.market_posts p where p.photos @> array[o.name])
   order by o.created_at limit 500;
$$;
select cron.schedule('clean-market', '40 18 * * *', 'select public.clean_market()');

-- 8. 권한
revoke all on function public.assert_market(bigint), public.assert_market_write(bigint, boolean), public.market_info(uuid, bigint, boolean), public.market_blocked(uuid, uuid),
  public.market_live(public.market_posts), public.assert_market_words(text), public.tell_market(uuid, text, text, text), public.market_post_json(public.market_posts),
  public.market_board(bigint), public.save_market_person(bigint, jsonb), public.save_market_post(uuid, bigint, jsonb), public.end_market_post(uuid, boolean),
  public.ask_market(uuid, bigint, uuid, uuid, text, boolean), public.answer_market_ask(uuid, bigint, boolean, boolean), public.report_market_post(uuid, bigint, uuid, text, text),
  public.block_market_owner(bigint, uuid), public.unblock_market_owner(bigint), public.clear_market(), public.market_member(uuid), public.can_add_market_photo(),
  public.can_see_market_photo(text), public.admin_market(), public.admin_open_market(boolean), public.admin_act_market(uuid, text, text),
  public.admin_ban_market(uuid, integer, text), public.clean_market(), public.market_photos_to_clear()
  from public, anon, authenticated;
grant execute on function public.market_board(bigint), public.save_market_person(bigint, jsonb), public.save_market_post(uuid, bigint, jsonb), public.end_market_post(uuid, boolean),
  public.ask_market(uuid, bigint, uuid, uuid, text, boolean), public.answer_market_ask(uuid, bigint, boolean, boolean), public.report_market_post(uuid, bigint, uuid, text, text),
  public.block_market_owner(bigint, uuid), public.unblock_market_owner(bigint), public.can_add_market_photo(), public.can_see_market_photo(text),
  public.admin_market(), public.admin_open_market(boolean), public.admin_act_market(uuid, text, text), public.admin_ban_market(uuid, integer, text)
  to authenticated;
grant execute on function public.market_photos_to_clear() to service_role;

select public.accept_security();
commit;

notify pgrst, 'reload schema';

-- 남은 사진 지우기 예약. market-photos 함수를 배포한 다음에 실행한다 (매일 새벽 4시, 한국 시간)
-- select cron.schedule('market-photos', '0 19 * * *', $$
--   select net.http_post(
--     url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/market-photos',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 60000
--   );
-- $$);

-- 되돌리기 (보관함 market_photos는 대시보드에서 비우고 지운다):
--   select cron.unschedule('clean-market'); select cron.unschedule('market-photos');
--   drop trigger tr_clear_market on public.restaurants;
--   drop policy market_photos_insert on storage.objects; drop policy market_photos_select on storage.objects;
--   8번에 적힌 함수를 모두 지우고(market_live와 market_post_json은 market_posts보다 먼저)
--   drop table public.market_reports, public.market_asks, public.market_posts, public.market_blocks, public.market_bans, public.market_people, public.market_state;
--   select public.accept_security();
