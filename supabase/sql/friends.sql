-- 친구와 채팅: 링크로 초대해 서로 받아들인 회원끼리 식당과 글을 주고받는다. diary_form.sql 다음에 한 번 실행한다. 앱보다 먼저여도 된다.
--
-- 실행해도 닫힌 채로 있다. 관리자 > 친구와 채팅에서 친구와 채팅을 따로 연다.
-- 친구에게는 별명만 보인다. 상대의 회원 번호는 어떤 답에도 넣지 않는다.
-- 관리자가 대화를 읽는 함수는 없다. 신고한 회원이 고른 메시지만 신고에 옮겨 적는다.
-- 표에는 앱이 직접 닿지 못하고 아래 함수로만 읽고 쓴다.
begin;

-- 1. 표
create table public.friend_state (
  only_one boolean primary key default true check (only_one),
  is_open boolean not null default false,
  chat_open boolean not null default false
);
insert into public.friend_state default values;

create table public.friend_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 10),
  agreed_at timestamptz not null default now()
);

-- 초대 하나로 한 사람만 친구가 된다. guest_id가 있으면 받은 사람이 받아들여 초대한 사람의 확인을 기다린다
create table public.friend_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  guest_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  closed_at timestamptz
);
create index friend_invites_user_idx on public.friend_invites (user_id, created_at);
create index friend_invites_guest_idx on public.friend_invites (guest_id);

-- 친구 사이 하나가 대화방 하나다. 끊거나 탈퇴해도 30일은 남겨, 상대가 괴롭힘을 신고할 수 있게 한다
create table public.friends (
  id uuid primary key default gen_random_uuid(),
  a uuid references auth.users (id) on delete set null,
  b uuid references auth.users (id) on delete set null,
  a_read_at timestamptz not null default now(),
  b_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (a <> b)
);
create unique index friends_pair_idx on public.friends (least(a, b), greatest(a, b)) where ended_at is null;
create index friends_a_idx on public.friends (a);
create index friends_b_idx on public.friends (b);
create index friends_ended_idx on public.friends (ended_at);

create table public.friend_messages (
  id uuid primary key,        -- 앱이 정한다. 보내기가 끊겨 다시 눌러도 두 번 가지 않는다
  friend_id uuid not null references public.friends (id) on delete cascade,
  sender_id uuid references auth.users (id) on delete set null,
  body text check (char_length(body) between 1 and 500),
  restaurant_id bigint references public.restaurants (id) on delete set null,
  store_name text,            -- 식당을 보냈을 때의 이름
  liked boolean not null default false, -- 받은 친구가 '여기 좋아요'를 눌렀는지
  created_at timestamptz not null default clock_timestamp(),
  check ((body is null) <> (store_name is null))
);
create index friend_messages_room_idx on public.friend_messages (friend_id, created_at desc);
create index friend_messages_sender_idx on public.friend_messages (sender_id, created_at);
create index friend_messages_store_idx on public.friend_messages (restaurant_id);
create index friend_messages_at_idx on public.friend_messages (created_at);

create table public.friend_blocks (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  other_id uuid not null references auth.users (id) on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now(),
  unique (user_id, other_id)
);
create index friend_blocks_other_idx on public.friend_blocks (other_id);

create table public.friend_reports (
  id uuid primary key,
  reporter_id uuid references auth.users (id) on delete set null,
  target_id uuid references auth.users (id) on delete set null,
  nickname text not null,
  reason text not null check (reason in ('abuse', 'sexual', 'money', 'ad', 'child', 'other')),
  note text not null default '',
  messages jsonb not null default '[]', -- 신고한 회원이 고른 상대의 메시지만
  result text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index friend_reports_reporter_idx on public.friend_reports (reporter_id);
create index friend_reports_target_idx on public.friend_reports (target_id);

-- 친구 기능만 멈춘다. until이 비어 있으면 풀 때까지다
create table public.friend_bans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text not null,
  until timestamptz,
  created_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['friend_state', 'friend_people', 'friend_invites', 'friends', 'friend_messages', 'friend_blocks', 'friend_reports', 'friend_bans'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end;
$$;
create trigger tr_stop_blocked before insert on public.friend_invites for each row execute function public.stop_blocked();
create trigger tr_stop_blocked before insert on public.friend_messages for each row execute function public.stop_blocked();

-- 한 사람이 탈퇴하면 친구 사이도 끝난다
create function public.end_left_friend()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.a is null or new.b is null then new.ended_at := coalesce(new.ended_at, now()); end if;
  return new;
end;
$$;
create trigger tr_end_left_friend before update of a, b on public.friends for each row execute function public.end_left_friend();

-- 2. 함께 쓰는 것
create function public.assert_friends()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then raise exception '로그인이 필요해요.'; end if;
  if not (select is_open from public.friend_state) then raise exception '친구 기능은 아직 열지 않았어요.'; end if;
  return v_uid;
end;
$$;

-- 초대하거나 받아들이거나 보낼 때: 별명을 정하고 동의했으며, 멈춘 회원이 아니어야 한다
create function public.assert_friend_write()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friends();
begin
  if exists (select 1 from public.friend_bans where user_id = v_uid and (until is null or until > now())) then
    raise exception '친구와 채팅 이용이 제한되어 있어요. 신고 · 문의에서 이의를 낼 수 있어요.';
  end if;
  if not exists (select 1 from public.friend_people where user_id = v_uid) then raise exception '별명을 먼저 정해 주세요.'; end if;
  return v_uid;
end;
$$;

create function public.friend_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.friend_blocks where (user_id, other_id) in ((p_a, p_b), (p_b, p_a)));
$$;

create function public.friend_name(p_user uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((select nickname from public.friend_people where user_id = p_user), '탈퇴한 회원');
$$;

-- 내가 있는 대화방. 차단한 사람의 방은 없는 것으로 본다. 끝난 방은 신고할 수 있게 30일 동안 찾아진다
create function public.my_friend(p_uid uuid, p_id uuid)
returns public.friends
language plpgsql
stable
set search_path = ''
as $$
declare
  f public.friends;
begin
  select * into f from public.friends where id = p_id and p_uid in (a, b) and (ended_at is null or ended_at > now() - interval '30 days');
  if not found then raise exception '친구를 찾을 수 없어요.'; end if;
  return f;
end;
$$;

create function public.tell_friend(p_user uuid, p_title text, p_body text, p_link text)
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, deeplink) select p_user, p_title, p_body, p_link where p_user is not null;
$$;

-- 3. 친구 화면
create function public.friend_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friends();
begin
  return jsonb_build_object(
    'chat', (select chat_open from public.friend_state),
    'name', (select nickname from public.friend_people where user_id = v_uid),
    'ban', (select jsonb_build_object('reason', reason, 'until', until) from public.friend_bans where user_id = v_uid and (until is null or until > now())),
    -- 내 초대를 받아들여 확인을 기다리는 사람
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', public.friend_name(i.guest_id), 'at', i.joined_at) order by i.joined_at), '[]')
                  from public.friend_invites i where i.user_id = v_uid and i.guest_id is not null and i.closed_at is null),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', public.friend_name(f.other), 'since', f.created_at, 'ended', f.ended_at is not null,
                                            'last', case when m.id is not null then jsonb_build_object('text', left(m.body, 40), 'store', m.store_name, 'mine', m.sender_id = v_uid, 'at', m.created_at) end,
                                            'unread', (select count(*) from (select 1 from public.friend_messages u where u.friend_id = f.id and u.sender_id = f.other and u.created_at > f.read_at limit 100) c))
                                          order by coalesce(m.created_at, f.created_at) desc), '[]')
                  from (select x.*, case when x.a = v_uid then x.b else x.a end as other, case when x.a = v_uid then x.a_read_at else x.b_read_at end as read_at
                          from public.friends x where v_uid in (x.a, x.b) and (x.ended_at is null or x.ended_at > now() - interval '30 days')) f
                  left join lateral (select * from public.friend_messages where friend_id = f.id order by created_at desc limit 1) m on true
                 where (f.ended_at is null or m.id is not null) and not exists (select 1 from public.friend_blocks k where k.user_id = v_uid and k.other_id = f.other)),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', nickname) order by id desc), '[]') from public.friend_blocks where user_id = v_uid),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', nickname, 'at', created_at, 'result', result) order by created_at desc), '[]')
                  from public.friend_reports where reporter_id = v_uid and (closed_at is null or closed_at > now() - interval '90 days')));
end;
$$;

-- 별명은 친구에게 보이는 단 하나의 정보다. 처음 정할 때 정보 이용에 동의한다
create function public.save_friend_name(p_name text, p_agree boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friends();
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if p_agree is distinct from true then raise exception '친구 기능에 쓰는 정보에 동의해 주세요.'; end if;
  if char_length(v_name) not between 2 and 10 then raise exception '별명은 2자에서 10자로 적어 주세요.'; end if;
  if v_name ~ '[0-9]{7,}|@|[[:cntrl:]]' or v_name ~* '(관리자|운영자|바른인증|탈퇴한 회원|admin)' then raise exception '쓸 수 없는 별명이에요.'; end if;
  insert into public.friend_people as p (user_id, nickname) values (v_uid, v_name) on conflict (user_id) do update set nickname = excluded.nickname;
end;
$$;

-- 4. 초대
create function public.make_friend_invite()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friend_write();
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('friend_invite' || v_uid, 0));
  if (select count(*) from public.friend_invites where user_id = v_uid and created_at > now() - interval '1 day') >= 10 then raise exception '초대는 하루에 10번까지 보낼 수 있어요.'; end if;
  insert into public.friend_invites (user_id) values (v_uid) returning id into v_id;
  return v_id;
end;
$$;

-- 지금 받아들일 수 있는 초대. 차단한 사이인지 알 수 없게, 안 되는 까닭은 모두 같은 말로 답한다
create function public.live_invite(p_id uuid, p_uid uuid)
returns public.friend_invites
language sql
stable
set search_path = ''
as $$
  select i from public.friend_invites i
   where i.id = p_id and i.closed_at is null and i.created_at > now() - interval '7 days' and i.user_id <> p_uid
     and (i.guest_id is null or i.guest_id = p_uid) and not public.friend_blocked(i.user_id, p_uid)
     and not exists (select 1 from public.friend_bans b where b.user_id = i.user_id and (b.until is null or b.until > now()));
$$;

-- state: open(받아들일 수 있음), sent(확인을 기다림), mine(내가 보낸 초대), friend(이미 친구), closed
create function public.see_friend_invite(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friends();
  v_me text := (select nickname from public.friend_people where user_id = v_uid);
  i public.friend_invites;
begin
  if exists (select 1 from public.friend_invites where id = p_id and user_id = v_uid) then return jsonb_build_object('state', 'mine'); end if;
  i := public.live_invite(p_id, v_uid);
  if i.id is null then return jsonb_build_object('state', 'closed'); end if;
  return jsonb_build_object('name', public.friend_name(i.user_id), 'me', v_me, 'state',
    case when exists (select 1 from public.friends where ended_at is null and v_uid in (a, b) and i.user_id in (a, b)) then 'friend' when i.guest_id = v_uid then 'sent' else 'open' end);
end;
$$;

create function public.join_friend_invite(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friend_write();
  i public.friend_invites;
begin
  perform 1 from public.friend_invites where id = p_id for update; -- 두 사람이 한꺼번에 눌러도 한 사람만 들어간다
  i := public.live_invite(p_id, v_uid);
  if i.id is null then raise exception '지금은 쓸 수 없는 초대예요. 보낸 분에게 새로 받아 주세요.'; end if;
  if i.guest_id = v_uid then return; end if;
  if exists (select 1 from public.friends where ended_at is null and v_uid in (a, b) and i.user_id in (a, b)) then raise exception '이미 친구예요.'; end if;
  update public.friend_invites set guest_id = v_uid, joined_at = now() where id = p_id;
  perform public.tell_friend(i.user_id, '초대한 친구가 왔어요', public.friend_name(v_uid) || ' 님이 내가 초대한 분이 맞는지 확인해 주세요.', '/friends');
end;
$$;

create function public.answer_friend_invite(p_id uuid, p_accept boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friend_write();
  v_friend uuid;
  i public.friend_invites;
begin
  select * into i from public.friend_invites where id = p_id and user_id = v_uid and guest_id is not null and closed_at is null for update;
  if not found then raise exception '이미 답한 초대예요. 새로고침해 주세요.'; end if;
  update public.friend_invites set closed_at = now() where id = p_id;
  if not coalesce(p_accept, false) or public.friend_blocked(v_uid, i.guest_id) then return null; end if; -- 거절은 알리지 않는다
  if (select count(*) from public.friends where ended_at is null and v_uid in (a, b)) >= 300 or (select count(*) from public.friends where ended_at is null and i.guest_id in (a, b)) >= 300 then
    raise exception '친구는 300명까지 맺을 수 있어요.';
  end if;
  insert into public.friends (a, b) values (v_uid, i.guest_id) on conflict do nothing returning id into v_friend;
  if v_friend is not null then
    perform public.tell_friend(i.guest_id, '친구가 되었어요', public.friend_name(v_uid) || ' 님과 친구가 되었어요.', '/friends');
  end if;
  return v_friend;
end;
$$;

create function public.end_friend(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.friends set ended_at = now() where id = p_id and public.get_jwt_uid() in (a, b) and ended_at is null;
$$;

-- 차단하면 친구도 끝난다. 상대에게는 알리지 않는다. 기능을 닫았거나 이용이 멈춘 회원도 할 수 있다
create function public.block_friend(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  f public.friends := public.my_friend(v_uid, p_id);
  v_other uuid := case when f.a = v_uid then f.b else f.a end;
begin
  if v_other is not null then
    insert into public.friend_blocks (user_id, other_id, nickname) values (v_uid, v_other, public.friend_name(v_other)) on conflict do nothing;
    update public.friend_invites set closed_at = now() where closed_at is null and (user_id, guest_id) in ((v_uid, v_other), (v_other, v_uid));
  end if;
  update public.friends set ended_at = now() where id = p_id and ended_at is null;
end;
$$;

create function public.unblock_friend(p_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.friend_blocks where id = p_id and user_id = public.get_jwt_uid();
$$;

-- 5. 채팅
-- 최근 100개, p_before를 주면 그 전 100개. 읽은 때도 함께 적는다
create function public.friend_chat(p_id uuid, p_before timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friends();
  f public.friends := public.my_friend(v_uid, p_id);
  v_other uuid := case when f.a = v_uid then f.b else f.a end;
  v_list jsonb;
begin
  if exists (select 1 from public.friend_blocks where user_id = v_uid and other_id = v_other) then raise exception '친구를 찾을 수 없어요.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.sender_id is not distinct from v_uid, 'text', m.body, 'store', m.restaurant_id, 'name', m.store_name, 'liked', m.liked, 'at', m.created_at)
                            order by m.created_at), '[]') into v_list
    from (select * from public.friend_messages where friend_id = p_id and (p_before is null or created_at < p_before) order by created_at desc limit 100) m;
  if p_before is null and exists (select 1 from public.friend_messages where friend_id = p_id and sender_id is distinct from v_uid and created_at > case when f.a = v_uid then f.a_read_at else f.b_read_at end) then
    update public.friends set a_read_at = case when a = v_uid then clock_timestamp() else a_read_at end, b_read_at = case when b = v_uid then clock_timestamp() else b_read_at end where id = p_id;
  end if;
  return jsonb_build_object('name', public.friend_name(v_other), 'ended', f.ended_at is not null, 'open', (select chat_open from public.friend_state), 'messages', v_list);
end;
$$;

-- 글이나 식당 하나를 보낸다. 채팅을 닫아 두어도 식당은 보낼 수 있다
create function public.send_friend_message(p_id uuid, p_friend uuid, p_text text, p_store bigint default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_friend_write();
  f public.friends := public.my_friend(v_uid, p_friend);
  v_other uuid := case when f.a = v_uid then f.b else f.a end;
  v_text text := nullif(btrim(coalesce(p_text, ''), E' \n\r\t'), '');
  v_store text;
  v_first boolean;
begin
  if exists (select 1 from public.friend_messages where id = p_id and sender_id = v_uid) then return; end if;
  if f.ended_at is not null or public.friend_blocked(v_uid, v_other) then raise exception '지금은 보낼 수 없어요.'; end if;
  if (v_text is null) = (p_store is null) then raise exception '보낼 글이나 식당을 골라 주세요.'; end if;
  if v_text is not null then
    if not (select chat_open from public.friend_state) then raise exception '채팅은 아직 열지 않았어요. 식당은 보낼 수 있어요.'; end if;
    if char_length(v_text) > 500 then raise exception '한 번에 500자까지 보낼 수 있어요.'; end if;
    -- 사기와 광고에 가장 많이 쓰이는 바깥 주소는 받지 않는다
    if v_text ~* '(https?:|www\.|[a-z0-9-]+\.(com|net|org|kr|me|io|ly|gl|gg|shop|link|site|xyz|top|app)(/|\s|$))' then raise exception '바깥 주소는 보낼 수 없어요.'; end if;
  else
    select store_name into v_store from public.restaurants where id = p_store and is_verified and not coalesce(is_closed, false);
    if not found then raise exception '지금은 보낼 수 없는 식당이에요.'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('friend_message' || v_uid, 0));
  if (select count(*) from public.friend_messages where sender_id = v_uid and created_at > now() - interval '1 minute') >= 20 then raise exception '너무 빨리 보내고 있어요. 잠시 후 다시 보내 주세요.'; end if;
  if (select count(*) from public.friend_messages where sender_id = v_uid and created_at > now() - interval '1 day') >= 500 then raise exception '오늘은 더 보낼 수 없어요.'; end if;
  -- 안 읽은 것이 쌓이는 동안에는 알림을 한 번만 보낸다. 내용은 알림에 넣지 않는다
  v_first := not exists (select 1 from public.friend_messages where friend_id = p_friend and sender_id = v_uid and created_at > case when f.a = v_uid then f.b_read_at else f.a_read_at end);
  insert into public.friend_messages (id, friend_id, sender_id, body, restaurant_id, store_name) values (p_id, p_friend, v_uid, v_text, p_store, v_store);
  if v_first then
    perform public.tell_friend(v_other, public.friend_name(v_uid) || ' 님이 ' || case when v_store is null then '메시지를' else '식당을' end || ' 보냈어요', '친구 화면에서 확인해 보세요.', '/friends/' || p_friend);
  end if;
end;
$$;

create function public.like_friend_store(p_id uuid, p_on boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.friend_messages m set liked = coalesce(p_on, false) from public.friends f
   where m.id = p_id and f.id = m.friend_id and public.get_jwt_uid() in (f.a, f.b) and f.ended_at is null and m.store_name is not null and m.sender_id is distinct from public.get_jwt_uid();
$$;

-- 신고한 회원이 고른, 상대가 보낸 메시지만 옮겨 적는다. 기능을 닫은 뒤에도 신고할 수 있다
create function public.report_friend(p_id uuid, p_friend uuid, p_reason text, p_note text, p_messages uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
  v_note text := btrim(coalesce(p_note, ''));
  f public.friends := public.my_friend(v_uid, p_friend);
  v_other uuid := case when f.a = v_uid then f.b else f.a end;
  v_picked jsonb;
begin
  if exists (select 1 from public.friend_reports where id = p_id and reporter_id = v_uid) then return; end if;
  if coalesce(p_reason, '') not in ('abuse', 'sexual', 'money', 'ad', 'child', 'other') then raise exception '신고하는 까닭을 골라 주세요.'; end if;
  if char_length(v_note) > 500 then raise exception '500자까지 적어 주세요.'; end if;
  if cardinality(p_messages) > 20 then raise exception '메시지는 20개까지 고를 수 있어요.'; end if;
  if (select count(*) from public.friend_reports where reporter_id = v_uid and created_at > now() - interval '1 day') >= 10 then raise exception '오늘은 더 신고할 수 없어요. 신고 · 문의로 알려 주세요.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('text', coalesce(m.body, '식당: ' || m.store_name), 'at', m.created_at) order by m.created_at), '[]') into v_picked
    from public.friend_messages m where m.friend_id = p_friend and m.id = any (p_messages) and m.sender_id is distinct from v_uid;
  if v_picked = '[]' and v_note = '' then raise exception '메시지를 고르거나 어떤 일이 있었는지 적어 주세요.'; end if;
  insert into public.friend_reports (id, reporter_id, target_id, nickname, reason, note, messages) values (p_id, v_uid, v_other, public.friend_name(v_other), p_reason, v_note, v_picked);
  perform public.tell_friend(id, '친구와 채팅에 신고가 왔어요', '관리자 화면에서 확인해 주세요.', '/admin/friends') from public.profiles where user_type = 'admin';
end;
$$;

-- 6. 관리자
alter table public.access_log drop constraint access_log_action_check;
alter table public.access_log add constraint access_log_action_check check (action in ('enter', 'reviews', 'review', 'doc', 'docs_clear', 'feedback', 'members', 'talk', 'friends'));

create function public.admin_friends()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reports jsonb;
begin
  perform public.assert_admin();
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.nickname, 'reason', r.reason, 'note', r.note, 'messages', r.messages, 'at', r.created_at, 'left', r.target_id is null,
                              'before', (select count(*) from public.friend_reports o where o.target_id = r.target_id and o.id <> r.id),
                              'ban', (select jsonb_build_object('reason', b.reason, 'until', b.until) from public.friend_bans b where b.user_id = r.target_id and (b.until is null or b.until > now())))
                            order by r.created_at), '[]') into v_reports
    from public.friend_reports r where r.closed_at is null;
  if v_reports <> '[]' then
    perform public.record_access('friends', (select array_agg(target_id) from public.friend_reports where closed_at is null), (select array_agg(id::text) from public.friend_reports where closed_at is null));
  end if;
  return jsonb_build_object('open', (select is_open from public.friend_state), 'chat', (select chat_open from public.friend_state),
    'people', (select count(*) from public.friend_people), 'pairs', (select count(*) from public.friends where ended_at is null),
    'week', (select count(distinct friend_id) from public.friend_messages where created_at > now() - interval '7 days'), 'reports', v_reports,
    'bans', (select coalesce(jsonb_agg(jsonb_build_object('id', user_id, 'name', public.friend_name(user_id), 'reason', reason, 'until', until) order by created_at desc), '[]') from public.friend_bans where until is null or until > now()));
end;
$$;

create function public.admin_open_friends(p_open boolean, p_chat boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_chat and not p_open then raise exception '친구를 먼저 열어야 채팅을 열 수 있습니다.'; end if;
  update public.friend_state set is_open = p_open, chat_open = p_chat where (is_open, chat_open) is distinct from (p_open, p_chat);
  if found then perform public.write_admin_log(case when p_chat then 'friend_chat_open' when p_open then 'friend_open' else 'friend_close' end, null, '친구와 채팅'); end if;
end;
$$;

-- p_ban: none(멈추지 않음), 7, 30, long(풀 때까지). 신고한 회원에게는 결과만, 멈춘 회원에게는 이유를 알린다
create function public.admin_close_friend_report(p_id uuid, p_ban text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.friend_reports;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_ban boolean := p_ban in ('7', '30', 'long');
  v_did text;
begin
  perform public.assert_admin();
  if coalesce(p_ban, '') not in ('none', '7', '30', 'long') then raise exception '할 일을 골라 주세요.'; end if;
  if char_length(v_reason) not between 2 and 200 then raise exception '이유를 200자까지 적어 주세요.'; end if;
  select * into r from public.friend_reports where id = p_id and closed_at is null for update;
  if not found then raise exception '이미 처리한 신고입니다. 새로고침해 주세요.'; end if;
  if v_ban and r.target_id is null then raise exception '이미 탈퇴한 회원입니다.'; end if;
  if v_ban then
    insert into public.friend_bans (user_id, reason, until) values (r.target_id, v_reason, case when p_ban <> 'long' then now() + make_interval(days => p_ban::integer) end)
    on conflict (user_id) do update set reason = excluded.reason, until = excluded.until, created_at = now();
    perform public.tell_friend(r.target_id, '친구와 채팅 이용을 제한했어요',
      case when p_ban = 'long' then '따로 알려 드릴 때까지' else p_ban || '일 동안' end || ' 쓸 수 없어요. 이유: ' || v_reason || ' 30일 안에 신고 · 문의로 이의를 낼 수 있어요.', '/help');
  end if;
  v_did := case when v_ban then '확인하고 이용을 제한했어요.' else '확인했고 이용 제한은 하지 않았어요.' end;
  update public.friend_reports set result = v_did, closed_at = now() where id = p_id;
  perform public.tell_friend(r.reporter_id, '신고하신 내용을 확인했어요', r.nickname || ' 님: ' || v_did, '/friends');
  perform public.write_admin_log(case when v_ban then 'friend_ban' else 'friend_keep' end, null, r.nickname, null, null, concat_ws(' ', case p_ban when 'none' then null when 'long' then '계속' else p_ban || '일' end, v_reason));
end;
$$;

create function public.admin_unban_friend(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  delete from public.friend_bans where user_id = p_user;
  if not found then return; end if;
  perform public.tell_friend(p_user, '친구와 채팅을 다시 쓸 수 있어요', '이용 제한을 풀었어요.', '/friends');
  perform public.write_admin_log('friend_unban', null, public.friend_name(p_user));
end;
$$;

-- 7. 보관 기간: 끝난 친구의 대화 30일, 메시지 1년, 끝난 초대 30일, 신고는 처리하고 3년
create function public.clean_friends()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.friends where ended_at < now() - interval '30 days';
  delete from public.friend_messages where created_at < now() - interval '1 year';
  delete from public.friend_invites where coalesce(closed_at, joined_at, created_at) < now() - interval '30 days';
  delete from public.friend_reports where closed_at < now() - interval '3 years';
  delete from public.friend_bans where until < now();
$$;
select cron.schedule('clean-friends', '50 18 * * *', 'select public.clean_friends()');

-- 8. 권한
revoke all on function public.end_left_friend(), public.assert_friends(), public.assert_friend_write(), public.friend_blocked(uuid, uuid), public.friend_name(uuid), public.my_friend(uuid, uuid),
  public.tell_friend(uuid, text, text, text), public.friend_board(), public.save_friend_name(text, boolean), public.make_friend_invite(), public.live_invite(uuid, uuid), public.see_friend_invite(uuid),
  public.join_friend_invite(uuid), public.answer_friend_invite(uuid, boolean), public.end_friend(uuid), public.block_friend(uuid), public.unblock_friend(bigint), public.friend_chat(uuid, timestamptz),
  public.send_friend_message(uuid, uuid, text, bigint), public.like_friend_store(uuid, boolean), public.report_friend(uuid, uuid, text, text, uuid[]),
  public.admin_friends(), public.admin_open_friends(boolean, boolean), public.admin_close_friend_report(uuid, text, text), public.admin_unban_friend(uuid), public.clean_friends()
  from public, anon, authenticated;
grant execute on function public.friend_board(), public.save_friend_name(text, boolean), public.make_friend_invite(), public.see_friend_invite(uuid),
  public.join_friend_invite(uuid), public.answer_friend_invite(uuid, boolean), public.end_friend(uuid), public.block_friend(uuid), public.unblock_friend(bigint), public.friend_chat(uuid, timestamptz),
  public.send_friend_message(uuid, uuid, text, bigint), public.like_friend_store(uuid, boolean), public.report_friend(uuid, uuid, text, text, uuid[]),
  public.admin_friends(), public.admin_open_friends(boolean, boolean), public.admin_close_friend_report(uuid, text, text), public.admin_unban_friend(uuid)
  to authenticated;

select public.accept_security();
commit;

notify pgrst, 'reload schema';

-- 되돌리기:
--   select cron.unschedule('clean-friends');
--   8번에 적힌 함수를 모두 지우고(my_friend와 live_invite는 표보다 먼저, end_left_friend는 표 다음에)
--   drop table public.friend_messages, public.friends, public.friend_invites, public.friend_blocks, public.friend_reports, public.friend_bans, public.friend_people, public.friend_state;
--   select public.accept_security();
