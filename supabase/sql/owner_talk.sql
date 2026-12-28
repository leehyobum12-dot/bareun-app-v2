-- 사장님 이야기: 승인된 사장님끼리 별명으로 글과 댓글을 나누는 게시판. owner_market.sql 다음에 한 번 실행한다. 앱보다 먼저여도 된다.
--
-- 실행해도 닫힌 채로 있다. 관리자 > 사장님 이야기에서 열어야 사장님이 쓸 수 있다.
-- 가게 이름은 다른 사장님에게 보내지 않는다. 고른 운영 방식은 비슷한 가게를 찾을 때만 쓰고 역시 보내지 않는다.
-- 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

-- 1. 표
create table public.talk_state (
  only_one boolean primary key default true check (only_one),
  is_open boolean not null default false
);
insert into public.talk_state default values;

-- 내 가게 소개. 규칙 동의와 정보 동의를 따로 받고, 운영 방식은 고른 사장님에게만 따로 동의받는다
create table public.talk_people (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  restaurant_id bigint references public.restaurants (id) on delete set null, -- 시·도를 견줄 때 쓴다
  name text not null,
  food text not null,         -- src/domains/restaurant/constants.js의 FOODS
  staff text not null check (staff in ('solo', 'small', 'big')),
  price text check (price in ('value', 'normal', 'premium')),
  menu text check (menu in ('few', 'many')),
  serve text check (serve in ('hall', 'delivery', 'takeout')),
  booking text check (booking in ('book', 'walk')),
  shape text check (shape in ('solo', 'chain')),
  style_at timestamptz,
  rules_at timestamptz not null default now(),
  info_at timestamptz not null default now(),
  check (style_at is not null or num_nonnulls(price, menu, serve, booking, shape) = 0)
);
create unique index talk_people_name_idx on public.talk_people (lower(name));
create index talk_people_store_idx on public.talk_people (restaurant_id);

-- 글과 댓글. 댓글은 parent_id가 있다. 운영자가 쓴 읽을거리는 owner_id가 비어 있다
create table public.talk_posts (
  id uuid primary key,        -- 앱이 정한다. 저장이 끊겨 다시 눌러도 두 번 올라가지 않는다
  parent_id uuid references public.talk_posts (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  official boolean not null default false,
  topic text check (topic in ('save', 'staff', 'policy', 'run')),
  title text,
  body text not null,
  status text not null default 'open' check (status in ('open', 'held', 'removed')), -- held: 운영자가 확인하기 전이라 아무에게도 안 보임
  hidden_until timestamptz,   -- 확인하는 동안 가린다. 30일이 지나면 저절로 다시 보인다
  reason text,                -- 가리거나 지운 이유. 글쓴이에게 보인다
  acted_at timestamptz,       -- 가리거나 지운 때. 30일 안에 의견을 낼 수 있다
  checked_at timestamptz,     -- 운영자가 문제없다고 본 때. 같은 글이 신고만으로 다시 가려지지 않는다
  appeal text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (official = (owner_id is null)),
  check (parent_id is null and topic is not null and title is not null or parent_id is not null and topic is null and title is null and not official)
);
create index talk_posts_new_idx on public.talk_posts (created_at desc) where parent_id is null;
create index talk_posts_parent_idx on public.talk_posts (parent_id, created_at);
create index talk_posts_owner_idx on public.talk_posts (owner_id, created_at desc);

create table public.talk_likes (
  post_id uuid references public.talk_posts (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  primary key (post_id, owner_id)
);
create index talk_likes_owner_idx on public.talk_likes (owner_id);

-- 신고한 때의 글을 함께 적어 둔다. 글쓴이가 고치거나 지워도 무엇이 문제였는지 남아야 한다
create table public.talk_reports (
  id uuid primary key,
  post_id uuid references public.talk_posts (id) on delete set null,
  writer_id uuid references auth.users (id) on delete set null,
  reporter_id uuid references auth.users (id) on delete set null,
  copy text not null,
  reason text not null check (reason in ('privacy', 'price', 'insult', 'rights', 'ad', 'other')),
  note text,
  result text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index talk_reports_post_idx on public.talk_reports (post_id);
create index talk_reports_writer_idx on public.talk_reports (writer_id);
create index talk_reports_reporter_idx on public.talk_reports (reporter_id, created_at desc);

create table public.talk_blocks (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  other_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, other_id)
);
create index talk_blocks_other_idx on public.talk_blocks (other_id);

-- 게시판에 쓰는 것만 멈춘다. until이 비어 있으면 풀 때까지다
create table public.talk_bans (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  reason text not null,
  until timestamptz,
  created_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['talk_state', 'talk_people', 'talk_posts', 'talk_likes', 'talk_reports', 'talk_blocks', 'talk_bans'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end;
$$;
create trigger tr_stop_blocked before insert or update of name on public.talk_people for each row execute function public.stop_blocked();
create trigger tr_stop_blocked before insert or update of title, body on public.talk_posts for each row execute function public.stop_blocked();

-- 2. 함께 쓰는 것
create function public.assert_talk(p_store bigint)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not (select is_open from public.talk_state) then raise exception '사장님 이야기는 아직 열지 않았어요.'; end if;
  return public.assert_my_store(p_store);
end;
$$;

-- 글, 댓글, 도움돼요: 멈춘 사장님이 아니고, 규칙과 정보 이용에 동의했어야 한다
create function public.assert_talk_write(p_store bigint)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk(p_store);
begin
  if exists (select 1 from public.talk_bans where owner_id = v_uid and (until is null or until > now())) then
    raise exception '사장님 이야기 이용이 제한되어 있어요. 신고 · 문의에서 이의를 낼 수 있어요.';
  end if;
  if not exists (select 1 from public.talk_people where owner_id = v_uid) then raise exception '내 가게 소개를 먼저 적어 주세요.'; end if;
  return v_uid;
end;
$$;

-- 연락처와 바깥 주소는 받지 않는다. 식은 src/domains/owner/lib/talk.js의 것과 같아야 한다 (talk.test.js가 견준다)
create function public.assert_talk_words(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text ~ '(^|[^0-9])0(1[016789]|2|[3-6][1-5]|70|50[0-9])[^0-9,]{0,3}[0-9]{3,4}[^0-9,]{0,3}[0-9]{4}([^0-9]|$)' then raise exception '전화번호가 들어 있어요. 지우고 다시 올려 주세요.'; end if;
  if p_text ~ '(^|[^0-9])[0-9]{6}[- ]?[1-4][0-9]{6}([^0-9]|$)' then raise exception '주민등록번호로 보이는 숫자가 있어요. 지우고 다시 올려 주세요.'; end if;
  if p_text ~* '(https?://|www\.|open\.kakao|[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,})' then raise exception '바깥 주소와 이메일은 적을 수 없어요. 지우고 다시 올려 주세요.'; end if;
end;
$$;

-- 운영자가 먼저 볼 말. 모두 거르지는 못하고, 걸렸다고 잘못은 아니다. 위와 같이 talk.js와 같아야 한다
create function public.talk_hold(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_text ~ '(같이|함께|다들|모두|우리끼리|한꺼번에|똑같이).{0,20}(가격|값|배달비|할인|영업시간).{0,15}(올리|올려|올립|내리|내려|맞추|맞춰|맞춥|정하|정해|통일|인상)'
      or p_text ~ '(가격|값|배달비|할인|영업시간).{0,15}(같이|함께|똑같이|통일|맞추|맞춰|맞춥).{0,10}(올리|올려|올립|내리|내려|정하|정해|하자|해요|합시다|하죠|어때|어떨)' then 'price'
    when p_text ~ '(불매|보이콧|거래하지 ?(말|맙)|거래를? ?끊자|납품 ?받지 ?(말|맙))' then 'boycott'
    when p_text ~ '(블랙 ?리스트|진상 ?(손님)? ?(명단|목록)|(뽑|채용하|고용하)지 ?(마|말|맙))' then 'people'
  end;
$$;

create function public.talk_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.talk_blocks where (owner_id, other_id) in ((p_a, p_b), (p_b, p_a)));
$$;

-- 지금 다른 사장님에게 보이는 글인지
create function public.talk_live(p public.talk_posts)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.status = 'open' and (p.hidden_until is null or p.hidden_until <= now());
$$;

-- 비슷한 가게: 업종이 같으면 다른 것이 하나 이상, 업종이 다르면 넷 이상 같을 때
create function public.talk_alike(a public.talk_people, b public.talk_people)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce((a.staff = b.staff)::int + coalesce((a.price = b.price)::int, 0) + coalesce((a.menu = b.menu)::int, 0) + coalesce((a.serve = b.serve)::int, 0)
       + coalesce((a.booking = b.booking)::int, 0) + coalesce((a.shape = b.shape)::int, 0) >= case when a.food = b.food then 1 else 4 end, false);
$$;

-- 탈퇴하는 중인 사람에게는 보내지 않는다. 보내면 탈퇴가 막힌다
create function public.tell_talk(p_user uuid, p_title text, p_body text, p_link text default '/owner?view=talk-mine')
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, deeplink)
  select p_user, p_title, p_body, p_link where exists (select 1 from auth.users where id = p_user);
$$;

create function public.tell_talk_admins(p_title text, p_body text)
returns void
language sql
set search_path = ''
as $$
  select public.tell_talk(id, p_title, p_body, '/admin/talk') from public.profiles where user_type = 'admin';
$$;

create function public.talk_name(p public.talk_posts)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(coalesce(p.title, '댓글: ' || regexp_replace(p.body, '\s+', ' ', 'g')), 40);
$$;

-- 다른 사장님에게 보내는 글쓴이 정보는 별명, 업종, 직원 규모뿐이다
create function public.talk_who(p_owner uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('name', t.name, 'food', t.food, 'staff', t.staff) from public.talk_people t where t.owner_id = p_owner;
$$;

-- 3. 화면이 읽는 것
create function public.talk_board(p_store bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk(p_store);
  v_me public.talk_people;
  v_province text;
begin
  select * into v_me from public.talk_people where owner_id = v_uid;
  select province into v_province from public.restaurants where id = p_store;
  return jsonb_build_object(
    'me', case when v_me.owner_id is not null then jsonb_build_object('name', v_me.name, 'food', v_me.food, 'staff', v_me.staff, 'price', v_me.price, 'menu', v_me.menu,
                                                                     'serve', v_me.serve, 'booking', v_me.booking, 'shape', v_me.shape) end,
    'ban', (select jsonb_build_object('reason', reason, 'until', until) from public.talk_bans where owner_id = v_uid and (until is null or until > now())),
    -- 최근 200개. 글마다 앞부분만 보내고, 댓글과 나머지는 글을 열 때 받는다
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'topic', x.topic, 'title', x.title, 'body', left(x.body, 100), 'official', x.official, 'at', x.created_at,
                                          'who', public.talk_who(x.owner_id), 'mine', x.owner_id is not distinct from v_uid,
                                          'alike', x.owner_id is distinct from v_uid and public.talk_alike(v_me, w), 'same_food', coalesce(w.food = v_me.food, false), 'near', coalesce(r.province = v_province, false),
                                          'likes', (select count(*) from public.talk_likes l where l.post_id = x.id),
                                          'comments', (select count(*) from public.talk_posts c where c.parent_id = x.id and public.talk_live(c) and not public.talk_blocked(v_uid, c.owner_id)))
                                        order by x.created_at desc), '[]')
                from (select p.* from public.talk_posts p where p.parent_id is null and public.talk_live(p) and not public.talk_blocked(v_uid, p.owner_id)
                       order by p.created_at desc limit 200) x
                left join public.talk_people w on w.owner_id = x.owner_id
                left join public.restaurants r on r.id = w.restaurant_id),
    -- 가리거나 지운 글이 있던 자리. 무엇이었는지는 보여 주지 않는다
    'gone', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'removed', p.status = 'removed', 'at', p.created_at) order by p.created_at desc), '[]')
               from public.talk_posts p
              where p.parent_id is null and p.owner_id is distinct from v_uid
                and (p.status = 'removed' and p.acted_at > now() - interval '30 days' or p.status = 'open' and p.hidden_until > now())),
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'post', coalesce(p.parent_id, p.id), 'topic', p.topic, 'title', p.title, 'body', p.body, 'status', p.status,
                                         'hidden_until', case when p.hidden_until > now() then p.hidden_until end, 'reason', p.reason, 'appeal', p.appeal,
                                         'can_appeal', p.appeal is null and p.acted_at > now() - interval '30 days' and not public.talk_live(p), 'at', p.created_at)
                                       order by p.created_at desc), '[]')
               from (select * from public.talk_posts where owner_id = v_uid order by created_at desc limit 200) p),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'at', created_at) order by id desc), '[]') from public.talk_blocks where owner_id = v_uid),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', left(copy, 40), 'at', created_at, 'result', result) order by created_at desc), '[]')
                  from public.talk_reports where reporter_id = v_uid and (closed_at is null or closed_at > now() - interval '90 days')));
end;
$$;

create function public.talk_post(p_store bigint, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk(p_store);
  p public.talk_posts;
begin
  select * into p from public.talk_posts where id = p_id and parent_id is null;
  if not found or p.owner_id is distinct from v_uid and (not public.talk_live(p) or public.talk_blocked(v_uid, p.owner_id)) then
    raise exception '볼 수 없는 글이에요. 지웠거나 확인하고 있어요.';
  end if;
  return jsonb_build_object('id', p.id, 'topic', p.topic, 'title', p.title, 'body', p.body, 'official', p.official, 'at', p.created_at, 'edited', p.updated_at > p.created_at,
    'who', public.talk_who(p.owner_id), 'mine', p.owner_id is not distinct from v_uid, 'live', public.talk_live(p),
    'likes', (select count(*) from public.talk_likes where post_id = p.id), 'liked', exists (select 1 from public.talk_likes where post_id = p.id and owner_id = v_uid),
    -- 가리거나 지운 댓글은 자리만 보인다. 확인 전인 댓글은 쓴 사람에게만 보인다
    'comments', (select coalesce(jsonb_agg(case when c.status = 'removed' or c.hidden_until > now() then jsonb_build_object('id', c.id, 'gone', case when c.status = 'removed' then 'removed' else 'hidden' end)
                                                else jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at, 'who', public.talk_who(c.owner_id), 'mine', c.owner_id = v_uid, 'held', c.status = 'held',
                                                       'likes', (select count(*) from public.talk_likes where post_id = c.id), 'liked', exists (select 1 from public.talk_likes where post_id = c.id and owner_id = v_uid)) end
                                           order by c.created_at), '[]')
                   from public.talk_posts c where c.parent_id = p.id and (c.status <> 'held' or c.owner_id = v_uid) and not public.talk_blocked(v_uid, c.owner_id)));
end;
$$;

-- 4. 사장님이 하는 일
create function public.save_talk_person(p_store bigint, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk(p_store);
  v_name text := regexp_replace(btrim(coalesce(p_data ->> 'name', '')), '\s+', ' ', 'g');
  v_plain text := lower(regexp_replace(v_name, '\s', '', 'g'));
  v_style boolean := coalesce(num_nonnulls(p_data ->> 'price', p_data ->> 'menu', p_data ->> 'serve', p_data ->> 'booking', p_data ->> 'shape') > 0, false);
begin
  if p_data -> 'rules' is distinct from 'true' or p_data -> 'info' is distinct from 'true' then raise exception '이용 규칙과 정보 안내에 각각 동의해 주세요.'; end if;
  if v_style and p_data -> 'style' is distinct from 'true' then raise exception '고른 운영 방식을 쓰는 데 동의하거나, 고른 것을 모두 풀어 주세요.'; end if;
  if length(v_name) not between 2 and 12 or v_name !~ '^[가-힣a-zA-Z0-9 ]+$' then raise exception '별명은 한글, 영어, 숫자로 2자에서 12자까지 적어 주세요.'; end if;
  if v_plain ~ '(운영자|관리자|바른인증|공지)' then raise exception '운영자로 보일 수 있는 별명은 쓸 수 없어요.'; end if;
  if v_plain ~ '[0-9]{7}' or public.talk_hold(v_name) is not null then raise exception '다른 별명을 적어 주세요.'; end if;
  if exists (select 1 from public.restaurants r where r.owner_id = v_uid and length(regexp_replace(r.store_name, '\s', '', 'g')) >= 2
              and (position(lower(regexp_replace(r.store_name, '\s', '', 'g')) in v_plain) > 0 or length(v_plain) >= 3 and position(v_plain in lower(regexp_replace(r.store_name, '\s', '', 'g'))) > 0)) then
    raise exception '가게 이름은 별명으로 쓸 수 없어요. 누구인지 알 수 없는 별명을 적어 주세요.';
  end if;
  if coalesce(p_data ->> 'food', '') not in ('밥·백반', '국밥·탕·면', '고기', '회·해산물', '중식', '일식', '양식·아시안', '분식', '치킨·피자·버거', '카페·빵', '그 밖') then raise exception '업종을 골라 주세요.'; end if;
  if coalesce(p_data ->> 'staff', '') not in ('solo', 'small', 'big') then raise exception '함께 일하는 직원 수를 골라 주세요.'; end if;
  if exists (select 1 from public.talk_people where lower(name) = lower(v_name) and owner_id <> v_uid) then raise exception '이미 쓰고 있는 별명이에요. 다른 별명을 적어 주세요.'; end if;
  insert into public.talk_people (owner_id, restaurant_id, name, food, staff, price, menu, serve, booking, shape, style_at)
  values (v_uid, p_store, v_name, p_data ->> 'food', p_data ->> 'staff', p_data ->> 'price', p_data ->> 'menu', p_data ->> 'serve', p_data ->> 'booking', p_data ->> 'shape', case when v_style then now() end)
  on conflict (owner_id) do update set restaurant_id = excluded.restaurant_id, name = excluded.name, food = excluded.food, staff = excluded.staff, price = excluded.price, menu = excluded.menu,
    serve = excluded.serve, booking = excluded.booking, shape = excluded.shape, style_at = excluded.style_at, info_at = now();
end;
$$;

-- 글을 올리거나 고친다. 'open'이면 바로 보이고 'held'면 운영자가 확인한 뒤에 보인다
create function public.save_talk_post(p_id uuid, p_store bigint, p_post jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk_write(p_store);
  v_topic text := coalesce(p_post ->> 'topic', '');
  v_title text := btrim(coalesce(p_post ->> 'title', ''));
  v_body text := btrim(coalesce(p_post ->> 'body', ''));
  v_status text := case when public.talk_hold(v_title || E'\n' || v_body) is null then 'open' else 'held' end;
  v_old public.talk_posts;
begin
  if v_topic not in ('save', 'staff', 'policy', 'run') then raise exception '이야깃거리를 골라 주세요.'; end if;
  if length(v_title) not between 2 and 60 then raise exception '제목을 60자까지 적어 주세요.'; end if;
  if length(v_body) not between 2 and 2000 then raise exception '내용을 2,000자까지 적어 주세요.'; end if;
  if p_post -> 'checked' is distinct from 'true' then raise exception '올리기 전에 확인할 것을 모두 확인해 주세요.'; end if;
  perform public.assert_talk_words(v_title || E'\n' || v_body);
  select * into v_old from public.talk_posts where id = p_id for update;
  if found and (v_old.owner_id is distinct from v_uid or v_old.parent_id is not null or v_old.status = 'removed') then raise exception '지금은 고칠 수 없는 글이에요.'; end if;
  if v_old.id is null and (select count(*) from public.talk_posts where owner_id = v_uid and parent_id is null and created_at > now() - interval '1 day') >= 5 then
    raise exception '글은 하루에 5개까지 올릴 수 있어요.';
  end if;
  if v_old.id is not null and (v_old.topic, v_old.title, v_old.body) = (v_topic, v_title, v_body) then return v_old.status; end if;
  insert into public.talk_posts (id, owner_id, topic, title, body, status) values (p_id, v_uid, v_topic, v_title, v_body, v_status)
  on conflict (id) do update set topic = excluded.topic, title = excluded.title, body = excluded.body, status = excluded.status, updated_at = now();
  if v_status = 'held' then perform public.tell_talk_admins('사장님 이야기에 확인할 글이 있어요', v_title); end if;
  return v_status;
end;
$$;

create function public.save_talk_comment(p_id uuid, p_store bigint, p_post uuid, p_body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk_write(p_store);
  v_body text := btrim(coalesce(p_body, ''));
  v_status text := case when public.talk_hold(v_body) is null then 'open' else 'held' end;
  p public.talk_posts;
begin
  if exists (select 1 from public.talk_posts where id = p_id and owner_id = v_uid) then return v_status; end if;
  select * into p from public.talk_posts where id = p_post and parent_id is null;
  if not found or not public.talk_live(p) or public.talk_blocked(v_uid, p.owner_id) then raise exception '지금은 댓글을 쓸 수 없는 글이에요.'; end if;
  if length(v_body) not between 1 and 500 then raise exception '댓글을 500자까지 적어 주세요.'; end if;
  perform public.assert_talk_words(v_body);
  if (select count(*) from public.talk_posts where owner_id = v_uid and parent_id is not null and created_at > now() - interval '1 day') >= 50 then raise exception '오늘은 댓글을 더 쓸 수 없어요.'; end if;
  insert into public.talk_posts (id, parent_id, owner_id, body, status) values (p_id, p_post, v_uid, v_body, v_status);
  if v_status = 'held' then perform public.tell_talk_admins('사장님 이야기에 확인할 댓글이 있어요', p.title);
  elsif p.owner_id <> v_uid then perform public.tell_talk(p.owner_id, '내 글에 댓글이 달렸어요', p.title, '/owner?view=talk-post&post=' || p.id);
  end if;
  return v_status;
end;
$$;

-- 게시판을 닫았거나 이용이 멈춘 사장님도 내 글과 댓글은 지울 수 있다. 글을 지우면 댓글도 함께 지운다
create function public.delete_talk(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.talk_posts where id = p_id and owner_id = public.get_jwt_uid();
$$;

create function public.like_talk(p_store bigint, p_id uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk_write(p_store);
  p public.talk_posts;
begin
  if not coalesce(p_on, false) then
    delete from public.talk_likes where post_id = p_id and owner_id = v_uid;
    return;
  end if;
  select * into p from public.talk_posts where id = p_id;
  if not found or p.owner_id = v_uid or not public.talk_live(p) or public.talk_blocked(v_uid, p.owner_id) then raise exception '지금은 누를 수 없는 글이에요.'; end if;
  insert into public.talk_likes (post_id, owner_id) values (p_id, v_uid) on conflict do nothing;
end;
$$;

-- 손님이나 직원의 정보가 보인다는 신고는 확인하기 전에 먼저 가린다
create function public.report_talk(p_id uuid, p_store bigint, p_post uuid, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk(p_store);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  p public.talk_posts;
begin
  if exists (select 1 from public.talk_reports where id = p_id and reporter_id = v_uid) then return; end if;
  select * into p from public.talk_posts where id = p_post for update;
  if not found or p.owner_id = v_uid or not public.talk_live(p) then raise exception '이미 가렸거나 없어진 글이에요.'; end if;
  if coalesce(p_reason, '') not in ('privacy', 'price', 'insult', 'rights', 'ad', 'other') then raise exception '신고하는 까닭을 골라 주세요.'; end if;
  if length(v_note) > 500 or p_reason in ('rights', 'other') and coalesce(length(v_note), 0) < 2 then raise exception '어떤 점이 문제인지 500자까지 적어 주세요.'; end if;
  if exists (select 1 from public.talk_reports where post_id = p_post and reporter_id = v_uid and closed_at is null) then raise exception '이미 신고한 글이에요. 확인하고 있어요.'; end if;
  if (select count(*) from public.talk_reports where reporter_id = v_uid and created_at > now() - interval '1 day') >= 10 then raise exception '오늘은 더 신고할 수 없어요. 신고 · 문의로 알려 주세요.'; end if;
  insert into public.talk_reports (id, post_id, writer_id, reporter_id, copy, reason, note) values (p_id, p_post, p.owner_id, v_uid, concat_ws(E'\n', p.title, p.body), p_reason, v_note);
  if p_reason = 'privacy' and not p.official and (p.checked_at is null or p.updated_at > p.checked_at) then
    update public.talk_posts set hidden_until = now() + interval '30 days', reason = '손님이나 직원의 정보가 보인다는 신고가 있어 확인하고 있어요.', acted_at = now() where id = p_post;
    perform public.tell_talk(p.owner_id, '확인하는 동안 글을 가렸어요', public.talk_name(p) || ': 손님이나 직원의 정보가 보인다는 신고가 있어요. 30일 안에 내 글에서 의견을 낼 수 있어요.');
  end if;
  perform public.tell_talk_admins(case when p_reason = 'privacy' then '급함: 사장님 이야기에 개인정보 신고가 왔어요' else '사장님 이야기에 신고가 왔어요' end, public.talk_name(p));
end;
$$;

create function public.appeal_talk(p_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := btrim(coalesce(p_text, ''));
  p public.talk_posts;
begin
  if length(v_text) not between 2 and 500 then raise exception '의견을 500자까지 적어 주세요.'; end if;
  update public.talk_posts set appeal = v_text
   where id = p_id and owner_id = public.get_jwt_uid() and appeal is null and acted_at > now() - interval '30 days' and (status = 'removed' or hidden_until > now())
  returning * into p;
  if p.id is null then raise exception '지금은 의견을 낼 수 없는 글이에요.'; end if;
  perform public.tell_talk_admins('사장님 이야기에 글쓴이의 의견이 왔어요', public.talk_name(p));
end;
$$;

create function public.block_talk(p_store bigint, p_post uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk(p_store);
begin
  insert into public.talk_blocks (owner_id, other_id, name)
  select v_uid, p.owner_id, t.name from public.talk_posts p join public.talk_people t on t.owner_id = p.owner_id where p.id = p_post and p.owner_id <> v_uid
  on conflict do nothing;
end;
$$;

create function public.unblock_talk(p_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.talk_blocks where id = p_id and owner_id = public.get_jwt_uid();
$$;

-- 동의를 거두는 것과 같다. 소개, 글, 댓글, 도움돼요를 지운다. 신고 기록과 이용 제한은 남는다
create function public.clear_talk(p_owner uuid)
returns void
language sql
set search_path = ''
as $$
  delete from public.talk_posts where owner_id = p_owner;
  delete from public.talk_likes where owner_id = p_owner;
  delete from public.talk_blocks where owner_id = p_owner;
  delete from public.talk_people where owner_id = p_owner;
$$;

create function public.leave_talk()
returns void
language sql
security definer
set search_path = ''
as $$
  select public.clear_talk(public.get_jwt_uid());
$$;

-- 가게 연결이 끊기면 지운다. 승인된 다른 가게가 있으면 그 가게로 옮긴다
create function public.move_talk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_other bigint;
begin
  select r.id into v_other from public.restaurants r join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id and v.status = 'approved'
   where r.owner_id = old.owner_id and r.id <> old.id order by r.id limit 1;
  if v_other is null then perform public.clear_talk(old.owner_id);
  else update public.talk_people set restaurant_id = v_other where owner_id = old.owner_id and restaurant_id = old.id;
  end if;
  return null;
end;
$$;
create trigger tr_move_talk after update of owner_id on public.restaurants
  for each row when (old.owner_id is not null and old.owner_id is distinct from new.owner_id) execute function public.move_talk();

-- 신고된 글을 글쓴이가 지우면 신고를 끝내고 신고한 사장님에게 알린다. 신고한 때의 글은 신고 기록에 남는다
create function public.close_talk_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.tell_talk(reporter_id, '신고하신 글이 없어졌어요', left(copy, 40) || ': 글쓴이가 지웠어요.') from public.talk_reports where post_id = old.id and closed_at is null;
  update public.talk_reports set closed_at = now(), result = '글쓴이가 지웠어요.' where post_id = old.id and closed_at is null;
  return old;
end;
$$;
create trigger tr_close_talk_reports before delete on public.talk_posts for each row execute function public.close_talk_reports();

-- 5. 관리자
alter table public.access_log drop constraint access_log_action_check;
alter table public.access_log add constraint access_log_action_check check (action in ('enter', 'reviews', 'review', 'doc', 'docs_clear', 'feedback', 'members', 'talk'));

create function public.admin_talk()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seen uuid[];
begin
  perform public.assert_admin();
  -- 별명과 가게를 이어서 보여 주므로 개인정보를 본 것으로 남긴다 (access_log.sql). 볼 것이 없으면 남기지 않는다
  select array_agg(distinct owner_id) into v_seen from (select owner_id from public.talk_posts where owner_id is not null union select writer_id from public.talk_reports where writer_id is not null) x;
  if v_seen is not null then perform public.record_access('talk', v_seen); end if;
  return jsonb_build_object(
    'open', (select is_open from public.talk_state),
    -- 확인할 것을 먼저, 그다음 최근 글과 댓글. 가게 이름은 신고를 처리하는 관리자에게만 보인다
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'topic', x.topic, 'title', x.title, 'body', x.body, 'official', x.official, 'comment', x.parent_id is not null, 'status', x.status,
                                          'hidden_until', case when x.hidden_until > now() then x.hidden_until end, 'reason', x.reason, 'appeal', x.appeal, 'hold', case when x.status = 'held' then public.talk_hold(concat_ws(E'\n', x.title, x.body)) end,
                                          'at', x.created_at, 'name', t.name, 'store', s.store_name,
                                          'ban', (select jsonb_build_object('reason', b.reason, 'until', b.until) from public.talk_bans b where b.owner_id = x.owner_id and (b.until is null or b.until > now())))
                                        order by x.todo desc, x.created_at desc), '[]')
                from (select p.*, p.status = 'held' or p.appeal is not null or exists (select 1 from public.talk_reports r where r.post_id = p.id and r.closed_at is null) as todo
                        from public.talk_posts p order by todo desc, p.created_at desc limit 200) x
                left join public.talk_people t on t.owner_id = x.owner_id
                left join public.restaurants s on s.id = t.restaurant_id),
    -- 끝나지 않은 신고와, 최근 30일 안에 글쓴이가 지운 신고 글
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'post', r.post_id, 'copy', r.copy, 'reason', r.reason, 'note', r.note, 'at', r.created_at, 'name', t.name, 'can_ban', r.writer_id is not null) order by r.created_at), '[]')
                  from public.talk_reports r left join public.talk_people t on t.owner_id = r.writer_id
                 where r.closed_at is null or r.post_id is null and r.closed_at > now() - interval '30 days'));
end;
$$;

create function public.admin_open_talk(p_open boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  update public.talk_state set is_open = p_open where is_open <> p_open;
  if found then perform public.write_admin_log(case when p_open then 'talk_open' else 'talk_close' end, null, '사장님 이야기'); end if;
end;
$$;

-- 운영자 읽을거리를 올리거나 고친다
create function public.admin_save_talk(p_id uuid, p_topic text, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
begin
  perform public.assert_admin();
  if coalesce(p_topic, '') not in ('save', 'staff', 'policy', 'run') then raise exception '이야깃거리를 골라 주세요.'; end if;
  if length(v_title) not between 2 and 60 or length(v_body) not between 2 and 4000 then raise exception '제목은 60자, 내용은 4,000자까지 적어 주세요.'; end if;
  insert into public.talk_posts as t (id, official, topic, title, body) values (p_id, true, p_topic, v_title, v_body)
  on conflict (id) do update set topic = excluded.topic, title = excluded.title, body = excluded.body, updated_at = now() where t.official;
  if not found then raise exception '운영자가 쓴 글만 고칠 수 있습니다.'; end if;
  perform public.write_admin_log('talk_write', null, v_title);
end;
$$;

-- hide: 확인하는 동안 30일 가림. remove: 지움. show: 확인 전이거나 가리거나 지운 글을 보이게 함. keep: 문제가 없어 그대로 둠.
-- 글쓴이와 신고한 사장님 모두에게 이유를 알린다
create function public.admin_act_talk(p_post uuid, p_action text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.talk_posts;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_did text := case p_action when 'hide' then '확인하는 동안 글을 최대 30일 가려요' when 'remove' then '글을 지웠어요' when 'show' then '글을 보이게 했어요' when 'keep' then '확인했고 그대로 두었어요' end;
begin
  perform public.assert_admin();
  if v_did is null then raise exception '할 일을 골라 주세요.'; end if;
  if length(v_reason) not between 2 and 200 then raise exception '이유를 200자까지 적어 주세요. 글쓴이와 신고한 분에게 그대로 보여요.'; end if;
  select * into p from public.talk_posts where id = p_post for update;
  if not found then raise exception '글을 찾을 수 없습니다. 글쓴이가 지웠을 수 있어요.'; end if;
  if p_action = 'hide' and not public.talk_live(p) or p_action = 'remove' and p.status = 'removed' or p_action = 'show' and public.talk_live(p) then raise exception '이미 처리한 글입니다. 새로고침해 주세요.'; end if;
  if p_action = 'hide' then
    update public.talk_posts set hidden_until = now() + interval '30 days', reason = v_reason, acted_at = now(), appeal = null where id = p_post;
  elsif p_action = 'show' then
    update public.talk_posts set status = 'open', hidden_until = null, reason = null, acted_at = null, checked_at = now(), appeal = null where id = p_post;
  elsif p_action = 'remove' then
    update public.talk_posts set status = 'removed', hidden_until = null, reason = v_reason, acted_at = now(), appeal = null where id = p_post;
  else
    update public.talk_posts set checked_at = now(), appeal = null where id = p_post;
  end if;
  -- 의견을 낸 글쓴이에게는 그대로 두었을 때도 답한다
  if p_action <> 'keep' or p.appeal is not null then
    perform public.tell_talk(p.owner_id, '사장님 이야기: ' || v_did, public.talk_name(p) || ': ' || v_reason || case when p_action in ('hide', 'remove') then ' 30일 안에 내 글에서 의견을 낼 수 있어요.' else '' end);
  end if;
  perform public.tell_talk(reporter_id, '신고하신 글을 확인했어요', left(copy, 40) || ': ' || v_did || '. ' || v_reason) from public.talk_reports where post_id = p_post and closed_at is null;
  -- 가린 것은 아직 끝난 것이 아니어서 신고를 열어 둔다
  update public.talk_reports set result = v_did || '. ' || v_reason, closed_at = case when p_action <> 'hide' then now() end where post_id = p_post and closed_at is null;
  perform public.write_admin_log('talk_' || p_action, null, public.talk_name(p), null, null, v_reason);
end;
$$;

-- p_target: 글, 댓글, 신고의 번호. p_days: 0이면 풀고, 비어 있으면 풀 때까지 멈춘다
create function public.admin_ban_talk(p_target uuid, p_days integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := coalesce((select owner_id from public.talk_posts where id = p_target), (select writer_id from public.talk_reports where id = p_target));
  v_name text := coalesce((select name from public.talk_people where owner_id = v_owner), '소개를 지운 사장님');
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform public.assert_admin();
  if v_owner is null then raise exception '글쓴이를 찾을 수 없습니다.'; end if;
  if p_days = 0 then
    delete from public.talk_bans where owner_id = v_owner;
    perform public.tell_talk(v_owner, '사장님 이야기를 다시 쓸 수 있어요', '이용 제한을 풀었어요.');
  else
    if p_days not in (7, 30) then raise exception '기간을 골라 주세요.'; end if;
    if length(v_reason) not between 2 and 200 then raise exception '이유를 200자까지 적어 주세요. 사장님에게 그대로 보여요.'; end if;
    insert into public.talk_bans (owner_id, reason, until) values (v_owner, v_reason, now() + make_interval(days => p_days))
    on conflict (owner_id) do update set reason = excluded.reason, until = excluded.until, created_at = now();
    perform public.tell_talk(v_owner, '사장님 이야기 이용을 제한했어요',
      coalesce(p_days || '일 동안', '따로 알려 드릴 때까지') || ' 쓸 수 없어요. 이유: ' || v_reason || ' 30일 안에 신고 · 문의로 이의를 낼 수 있어요.');
  end if;
  perform public.write_admin_log(case when p_days = 0 then 'talk_unban' else 'talk_ban' end, null, v_name, null, null, concat_ws(' ', case when p_days > 0 then p_days || '일' end, v_reason));
end;
$$;

-- 6. 운영자가 지운 글과 신고 기록은 처리하고 3년 뒤에 지운다
create function public.clean_talk()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.talk_posts where status = 'removed' and acted_at < now() - interval '3 years';
  delete from public.talk_reports where closed_at < now() - interval '3 years';
$$;
select cron.schedule('clean-talk', '50 18 * * *', 'select public.clean_talk()');

-- 7. 권한
revoke all on function public.assert_talk(bigint), public.assert_talk_write(bigint), public.assert_talk_words(text), public.talk_hold(text), public.talk_blocked(uuid, uuid), public.talk_live(public.talk_posts),
  public.talk_alike(public.talk_people, public.talk_people), public.tell_talk(uuid, text, text, text), public.tell_talk_admins(text, text), public.talk_name(public.talk_posts), public.talk_who(uuid),
  public.talk_board(bigint), public.talk_post(bigint, uuid), public.save_talk_person(bigint, jsonb), public.save_talk_post(uuid, bigint, jsonb), public.save_talk_comment(uuid, bigint, uuid, text),
  public.delete_talk(uuid), public.like_talk(bigint, uuid, boolean), public.report_talk(uuid, bigint, uuid, text, text), public.appeal_talk(uuid, text), public.block_talk(bigint, uuid), public.unblock_talk(bigint),
  public.clear_talk(uuid), public.leave_talk(), public.move_talk(), public.close_talk_reports(), public.admin_talk(), public.admin_open_talk(boolean), public.admin_save_talk(uuid, text, text, text),
  public.admin_act_talk(uuid, text, text), public.admin_ban_talk(uuid, integer, text), public.clean_talk()
  from public, anon, authenticated;
grant execute on function public.talk_board(bigint), public.talk_post(bigint, uuid), public.save_talk_person(bigint, jsonb), public.save_talk_post(uuid, bigint, jsonb),
  public.save_talk_comment(uuid, bigint, uuid, text), public.delete_talk(uuid), public.like_talk(bigint, uuid, boolean), public.report_talk(uuid, bigint, uuid, text, text), public.appeal_talk(uuid, text),
  public.block_talk(bigint, uuid), public.unblock_talk(bigint), public.leave_talk(), public.admin_talk(), public.admin_open_talk(boolean), public.admin_save_talk(uuid, text, text, text),
  public.admin_act_talk(uuid, text, text), public.admin_ban_talk(uuid, integer, text)
  to authenticated;

select public.accept_security();
commit;

notify pgrst, 'reload schema';

-- 되돌리기:
--   select cron.unschedule('clean-talk'); access_log의 'talk'은 그대로 둔다(기록은 지울 수 없다)
--   drop trigger tr_move_talk on public.restaurants;
--   7번에 적힌 함수를 지우고(표를 받는 talk_live, talk_alike, talk_name과 트리거 함수는 cascade로)
--   drop table public.talk_likes, public.talk_reports, public.talk_posts, public.talk_blocks, public.talk_bans, public.talk_people, public.talk_state;
--   select public.accept_security();
