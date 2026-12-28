-- 사장님 소식 넓히기(종류, 제목, 사진)와 사장님 팔로우. diary_form.sql 다음에 한 번 실행한다. 앱보다 먼저여도 된다.
--
-- 닫힌 채로 들어간다. 관리자 > 공지 · 기능의 "사장님 소식과 팔로우" 스위치(app_switches의 feed)를 켜야 팔로우하고 새 소식을 올릴 수 있다.
-- 누가 팔로우했는지는 본인만 본다. 사장님에게는 수만 보이고, 친구나 관리자 화면에는 나오지 않는다.
-- 지금 쓰는 "가게 소식"(owner_desk.sql의 store_news, add_store_news)은 그대로 움직인다.
begin;

insert into public.app_switches (name, enabled) values ('feed', false);

-- 1. 소식에 더한 칸. hidden_why는 가려진 까닭, checked_at은 관리자가 보고 괜찮다고 한 때(그 뒤에는 신고만으로 가리지 않는다)
alter table public.store_news
  add column kind text not null default 'story' check (kind in ('menu', 'food', 'closed', 'story')),
  add column title text check (length(title) between 1 and 40),
  add column photos text[] not null default '{}' check (cardinality(photos) <= 3),
  add column hidden_why text check (hidden_why in ('report', 'admin')),
  add column checked_at timestamptz;
create index store_news_photos_idx on public.store_news using gin (photos);

-- 2. 팔로우. seen_at은 소식을 마지막으로 본 때. 저장(단골·관심)과는 따로다
create table public.store_follows (
  user_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id bigint not null references public.restaurants (id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  primary key (user_id, restaurant_id)
);
create index store_follows_store_idx on public.store_follows (restaurant_id);
alter table public.store_follows enable row level security;
revoke all on public.store_follows from public, anon, authenticated;

-- 팔로우는 그 사장님을 고른 것이다. 가게 연결이 끊기거나 주인이 바뀌면 이어 주지 않는다
create function public.clear_store_follows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.store_follows where restaurant_id = old.id;
  return null;
end;
$$;
create trigger tr_clear_store_follows after update of owner_id on public.restaurants
  for each row when (old.owner_id is not null and old.owner_id is distinct from new.owner_id)
  execute function public.clear_store_follows();

-- 3. 함께 쓰는 조각
create function public.assert_feed()
returns void
language sql
stable
set search_path = ''
as $$
  select public.assert_switched_on('feed', '사장님 소식과 팔로우는 아직 열지 않았어요.');
$$;

-- 승인된 사장님이 있는, 지금 손님에게 보이는 가게
create function public.has_open_owner(p_store bigint)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.restaurants r
    join public.owner_verifications v on v.restaurant_id = r.id and v.owner_id = r.owner_id and v.status = 'approved'
   where r.id = p_store and r.is_verified and not coalesce(r.is_closed, false));
$$;

-- 손님에게 보이는 소식: 가리지 않았고, 60일이 지나지 않았고, 지금도 그 사장님의 영업 중인 가게의 것
create function public.live_store_news()
returns setof public.store_news
language sql
stable
set search_path = ''
as $$
  select n.* from public.store_news n
    join public.restaurants r on r.id = n.restaurant_id and r.owner_id = n.owner_id and r.is_verified and not coalesce(r.is_closed, false)
   where not n.hidden and n.created_at > now() - interval '60 days';
$$;

create function public.news_json(n public.store_news)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'photos', n.photos, 'at', n.created_at);
$$;

-- 술을 깎아 주거나 덤으로 준다는 말은 국민건강증진법의 주류 광고 기준에 걸릴 수 있어 막는다. 뻔한 표현만 거르고 나머지는 신고로 살핀다
create function public.assert_feed_words(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  c_drink constant text := '(소주|맥주|막걸리|와인|위스키|하이볼|사케|주류|(^|[^가-힣])술)';
  c_gift constant text := '(무료|공짜|서비스|할인|반값|증정|경품|무제한|1\s*\+\s*1|원\s*플러스\s*원)';
begin
  perform public.assert_plain_words(p_text);
  if p_text ~ (c_drink || '.{0,12}' || c_gift) or p_text ~ (c_gift || '.{0,6}' || c_drink) then
    raise exception '술을 깎아 주거나 덤으로 준다는 말은 쓸 수 없어요. 음식 이야기로 바꿔 적어 주세요.';
  end if;
  if p_text ~ '01[016789][^0-9]{0,3}[0-9]{3,4}[^0-9]{0,3}[0-9]{4}' then
    raise exception '휴대폰 번호는 적을 수 없어요. 가게 전화번호는 내 가게에서 고쳐 주세요.';
  end if;
end;
$$;

-- 4. 손님
-- 가게 상세: 그 가게의 소식과 내가 팔로우했는지. 비회원도 소식은 본다
create function public.store_feed(p_store bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_feed();
  return jsonb_build_object(
    'owner', public.has_open_owner(p_store),
    'mine', exists (select 1 from public.restaurants where id = p_store and owner_id = public.get_jwt_uid()),
    'following', exists (select 1 from public.store_follows where restaurant_id = p_store and user_id = public.get_jwt_uid()),
    'posts', (select coalesce(jsonb_agg(public.news_json(n::public.store_news) order by n.created_at desc), '[]')
                from (select * from public.live_store_news() l where l.restaurant_id = p_store order by l.created_at desc limit 10) n));
end;
$$;

-- 끊기는 언제나 된다(스위치를 꺼도)
create function public.follow_store(p_store bigint, p_on boolean)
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
    delete from public.store_follows where user_id = v_uid and restaurant_id = p_store;
    return;
  end if;
  perform public.assert_feed();
  if not public.has_open_owner(p_store) then raise exception '아직 사장님이 함께하지 않는 가게예요.'; end if;
  if exists (select 1 from public.restaurants where id = p_store and owner_id = v_uid) then raise exception '내 가게는 팔로우할 수 없어요.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('follow:' || v_uid::text, 0));
  if (select count(*) from public.store_follows where user_id = v_uid) >= 300 then
    raise exception '사장님은 300분까지 팔로우할 수 있어요.';
  end if;
  insert into public.store_follows (user_id, restaurant_id) values (v_uid, p_store) on conflict do nothing;
end;
$$;

-- 내가 팔로우한 사장님과 그 소식. 새로 올라온 순서로만 준다. open이 false인 가게는 숨겼거나 닫은 곳이다
create function public.my_follows()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  perform public.assert_feed();
  return (
    with f as (
      select s.*, r.store_name, r.region, public.has_open_owner(s.restaurant_id) as open
        from public.store_follows s join public.restaurants r on r.id = s.restaurant_id where s.user_id = v_uid
    ), news as (
      select n.restaurant_id, n.created_at, n.created_at > f.seen_at as fresh, public.news_json(n) as post
        from f cross join lateral (select l.* from public.live_store_news() l where l.restaurant_id = f.restaurant_id) n
       where n.created_at > now() - interval '30 days'
      union all
      -- 할인처럼 끝나는 날이 있는 것은 가게 행사에 올린다. 같은 자리에서 함께 본다
      select e.restaurant_id, e.created_at, e.created_at > f.seen_at, jsonb_build_object('id', e.id, 'at', e.created_at, 'event', public.event_json(e))
        from f cross join lateral (select l.* from public.live_store_events() l where l.restaurant_id = f.restaurant_id) e
    )
    select jsonb_build_object(
      'fresh', (select count(*) from news where fresh),
      'stores', (select coalesce(jsonb_agg(jsonb_build_object('id', f.restaurant_id, 'name', f.store_name, 'region', f.region, 'open', f.open,
                    'last', (select max(n.created_at) from news n where n.restaurant_id = f.restaurant_id)) order by f.created_at desc), '[]') from f),
      'posts', (select coalesce(jsonb_agg(x.post || jsonb_build_object('store', x.restaurant_id, 'name', f.store_name, 'fresh', x.fresh) order by x.created_at desc), '[]')
                  from (select * from news order by created_at desc limit 60) x join f on f.restaurant_id = x.restaurant_id)));
end;
$$;

create function public.see_follows()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.store_follows set seen_at = now() where user_id = public.get_jwt_uid();
$$;

-- 신고. 사람이 나온 사진(photo)은 회원이 신고하면 먼저 가리고 관리자가 확인한다. 나머지는 신고 · 문의로만 보낸다
create function public.report_store_news(p_id uuid, p_reason text, p_body text default '')
returns boolean  -- 바로 가렸는지
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_news public.store_news;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into v_news from public.live_store_news() where id = p_id;
  if not found then raise exception '이미 내려간 소식이에요.'; end if;
  if p_reason is null or p_reason not in ('photo', 'false', 'ad', 'etc') then raise exception '신고 이유를 골라 주세요.'; end if;
  if length(v_body) > 500 or (p_reason = 'etc' and v_body = '') then raise exception '내용을 500자 안으로 적어 주세요.'; end if;
  -- 하루 횟수, 이용 제한, 신고 스위치는 send_feedback이 본다
  perform public.send_feedback('report', 'etc', concat_ws(' ', '[사장님 소식]',
    case p_reason when 'photo' then '사람이 나온 사진' when 'false' then '사실과 다름' when 'ad' then '맞지 않는 광고' else '기타' end,
    '"' || left(coalesce(v_news.title, v_news.body), 40) || '"', nullif(v_body, '')), v_news.restaurant_id);
  if p_reason <> 'photo' or cardinality(v_news.photos) = 0 or v_news.checked_at is not null or public.get_jwt_uid() is null then return false; end if;
  update public.store_news set hidden = true, hidden_why = 'report' where id = p_id;
  insert into public.notifications (user_id, title, body, deeplink)
  values (v_news.owner_id, '소식을 잠시 가렸어요', '사진에 대한 신고가 들어와 확인하는 동안 가려 두었어요. 다르게 생각하시면 신고 · 문의로 알려 주세요.', '/owner?view=tell');
  return true;
end;
$$;

-- 5. 사장님
create function public.my_store_news(p_store bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.get_jwt_uid();
begin
  perform public.assert_feed();
  if not exists (select 1 from public.restaurants where id = p_store and owner_id = v_uid) then raise exception '내 가게가 아니에요.'; end if;
  return jsonb_build_object(
    'followers', (select count(*) from public.store_follows where restaurant_id = p_store),
    'month', (select count(*) from public.store_news where restaurant_id = p_store and owner_id = v_uid
                 and created_at >= date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'),
    'posts', (select coalesce(jsonb_agg(public.news_json(n::public.store_news) || jsonb_build_object('hidden', n.hidden, 'why', n.hidden_why) order by n.created_at desc), '[]')
                from (select * from public.store_news where restaurant_id = p_store and owner_id = v_uid order by created_at desc limit 50) n));
end;
$$;

create function public.add_store_post(p_id uuid, p_store bigint, p_post jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_kind text := p_post ->> 'kind';
  v_title text := nullif(btrim(coalesce(p_post ->> 'title', '')), '');
  v_body text := btrim(coalesce(p_post ->> 'body', ''));
  v_photos text[] := array(select jsonb_array_elements_text(case when jsonb_typeof(p_post -> 'photos') = 'array' then p_post -> 'photos' else '[]' end));
begin
  perform public.assert_feed();
  v_uid := public.assert_my_store(p_store);
  if p_id is null then raise exception '다시 눌러 주세요.'; end if;
  if exists (select 1 from public.store_news where id = p_id and owner_id = v_uid) then return; end if;
  if v_kind is null or v_kind not in ('menu', 'food', 'closed', 'story') then raise exception '소식의 종류를 골라 주세요.'; end if;
  if length(v_title) > 40 then raise exception '제목은 40자까지 적어 주세요.'; end if;
  if length(v_body) not between 2 and 500 then raise exception '소식을 2자에서 500자까지 적어 주세요.'; end if;
  perform public.assert_feed_words(concat_ws(' ', v_title, v_body));
  if cardinality(v_photos) > 3 or exists (
    select 1 from unnest(v_photos) f where f not like v_uid::text || '/%'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'news_photos' and o.name = f)) then
    raise exception '사진을 다시 골라 주세요. 3장까지 올릴 수 있어요.';
  end if;
  if cardinality(v_photos) > 0 and (p_post -> 'mine') is distinct from 'true'::jsonb then
    raise exception '내가 찍은 사진인지, 손님 얼굴이 없는지 확인해 주세요.';
  end if;
  if (select count(*) from public.store_news where restaurant_id = p_store and owner_id = v_uid and created_at > now() - interval '1 day') >= 5 then
    raise exception '소식은 하루에 5개까지 올릴 수 있어요.';
  end if;
  insert into public.store_news (id, restaurant_id, owner_id, kind, title, body, photos) values (p_id, p_store, v_uid, v_kind, v_title, v_body, v_photos);
end;
$$;

-- 6. 사진. 비공개 보관함에 두고, 손님에게는 지금 볼 수 있는 소식의 사진만 보인다
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news_photos', 'news_photos', false, 1048576, '{image/jpeg}');

create function public.can_add_news_photo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_switched_on('feed')
     and exists (select 1 from public.restaurants r where r.owner_id = public.get_jwt_uid() and public.has_open_owner(r.id))
     and (select count(*) < 300 from storage.objects where bucket_id = 'news_photos' and name like public.get_jwt_uid()::text || '/%');
$$;

create function public.can_see_news_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_name like public.get_jwt_uid()::text || '/%', false) or public.is_admin()
      or (public.is_switched_on('feed') and exists (select 1 from public.live_store_news() n where n.photos @> array[p_name]));
$$;

create policy news_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'news_photos' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
    and (storage.foldername(name))[1] = (select public.get_jwt_uid())::text and public.can_add_news_photo());
create policy news_photos_select on storage.objects for select to anon, authenticated
  using (bucket_id = 'news_photos' and public.can_see_news_photo(name));

-- 어느 소식에도 없는 사진. 글을 쓰는 중일 수 있어 하루는 둔다. market-photos 함수가 가게 물건 사진과 함께 지운다
create function public.news_photos_to_clear()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
   where o.bucket_id = 'news_photos' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.store_news n where n.photos @> array[o.name])
   order by o.created_at limit 500;
$$;

-- 7. 관리자. owner_desk.sql의 두 함수에 새 칸을 더했다
create or replace function public.admin_store_news(p_store bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (select coalesce(jsonb_agg(public.news_json(n::public.store_news) || jsonb_build_object('hidden', n.hidden, 'why', n.hidden_why) order by n.created_at desc), '[]')
            from (select * from public.store_news where restaurant_id = p_store order by created_at desc limit 20) n);
end;
$$;

create or replace function public.admin_hide_news(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store bigint;
  v_owner uuid;
  v_body text;
begin
  perform public.assert_admin();
  update public.store_news set hidden = p_hidden, hidden_why = case when p_hidden then 'admin' end, checked_at = case when p_hidden then checked_at else now() end
   where id = p_id and hidden <> p_hidden returning restaurant_id, owner_id, coalesce(title || ' ', '') || body into v_store, v_owner, v_body;
  if not found then raise exception '이미 처리되었습니다. 새로고침해 주세요.'; end if;
  perform public.write_admin_log(case when p_hidden then 'news_hide' else 'news_show' end, v_store,
    (select coalesce(store_name, '식당') from public.restaurants where id = v_store), null, null, left(v_body, 200));
  if public.is_switched_on('feed') then
    insert into public.notifications (user_id, title, body, deeplink)
    values (v_owner, case when p_hidden then '소식을 가렸어요' else '소식이 다시 보여요' end,
      case when p_hidden then '운영 기준에 맞지 않아 손님에게 보이지 않게 했어요. 다르게 생각하시면 신고 · 문의로 알려 주세요.' else '확인을 마쳐 손님에게 다시 보여요.' end, '/owner?view=tell');
  end if;
end;
$$;

-- 8. 올린 지 1년이 지난 소식을 지운다. 손님에게는 60일이 지나면 이미 보이지 않는다
create function public.clean_store_news()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.store_news where created_at < now() - interval '1 year';
$$;
select cron.schedule('clean-store-news', '45 18 * * *', 'select public.clean_store_news()');

-- 9. 권한
revoke all on function public.clear_store_follows(), public.assert_feed(), public.has_open_owner(bigint), public.live_store_news(), public.news_json(public.store_news),
  public.assert_feed_words(text), public.store_feed(bigint), public.follow_store(bigint, boolean), public.my_follows(), public.see_follows(),
  public.report_store_news(uuid, text, text), public.my_store_news(bigint), public.add_store_post(uuid, bigint, jsonb),
  public.can_add_news_photo(), public.can_see_news_photo(text), public.news_photos_to_clear(), public.clean_store_news()
  from public, anon, authenticated;
grant execute on function public.store_feed(bigint), public.report_store_news(uuid, text, text), public.can_see_news_photo(text) to anon, authenticated;
grant execute on function public.follow_store(bigint, boolean), public.my_follows(), public.see_follows(), public.my_store_news(bigint),
  public.add_store_post(uuid, bigint, jsonb), public.can_add_news_photo() to authenticated;
grant execute on function public.news_photos_to_clear() to service_role;

select public.accept_security();
commit;

notify pgrst, 'reload schema';

-- 되돌리기 (보관함 news_photos는 대시보드에서 비우고 지운다):
--   select cron.unschedule('clean-store-news');
--   drop trigger tr_clear_store_follows on public.restaurants;
--   drop policy news_photos_insert on storage.objects; drop policy news_photos_select on storage.objects;
--   owner_desk.sql의 admin_store_news와 admin_hide_news를 create or replace로 다시 실행한 뒤 9번에 적힌 함수를 지운다(live_store_news와 news_json은 맨 나중에)
--   drop table public.store_follows; delete from public.app_switches where name = 'feed';
--   alter table public.store_news drop column kind, drop column title, drop column photos, drop column hidden_why, drop column checked_at;
--   select public.accept_security();
