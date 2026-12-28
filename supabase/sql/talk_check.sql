-- 사장님 이야기: 자동 확인을 넓히고, 모든 글과 댓글을 운영자가 확인한 뒤에 보이는 스위치를 더한다.
-- owner_talk.sql 다음에 한 번 실행한다. 앱을 먼저 배포한다(새 까닭의 이름을 앱이 알아야 한다).
--
-- 가상 사장님 시험에서 처음 보는 말은 대부분 자동 확인을 지나갔다. 그래서 사람이 적은 동안에는 운영자가 먼저 본다.
-- 스위치는 켜진 채로 들어가고 관리자 > 사장님 이야기에서 끈다. 게시판은 닫힌 그대로이고, 이미 올라온 글은 바뀌지 않는다.
begin;

alter table public.talk_state add column check_all boolean not null default true;

-- 1. 자동 확인. 식은 src/domains/owner/lib/talk.js와 글자까지 같아야 한다
-- 있으면 올릴 수 없는 것
create or replace function public.assert_talk_words(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text ~* '(^|[^0-9])0(1[016789]|2|[3-6][1-5]|70|50[0-9])[^0-9,]{0,3}[0-9]{3,4}[^0-9,]{0,3}[0-9]{4}([^0-9]|$)' then raise exception '전화번호가 들어 있어요. 지우고 다시 올려 주세요.'; end if;
  if p_text ~* '(^|[^0-9.,])[0공영][ .-]?[1일][ .-]?[0공영]([ .-]*[0-9공영일이삼사오육칠팔구]){8}' then raise exception '전화번호가 들어 있어요. 지우고 다시 올려 주세요.'; end if;
  if p_text ~* '(^|[^0-9])[0-9]{6}[- ]?[1-4][0-9]{6}([^0-9]|$)' then raise exception '주민등록번호로 보이는 숫자가 있어요. 지우고 다시 올려 주세요.'; end if;
  if p_text ~* '(계좌|입금|송금|은행|농협|뱅크).{0,12}[0-9]{2,6}[- ]?[0-9]{2,6}[- ]?[0-9]{4,8}' then raise exception '계좌번호로 보이는 숫자가 있어요. 지우고 다시 올려 주세요.'; end if;
  if p_text ~* '((open\.kakao|[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}|(https?://(www\.)?|www\.)(?!([a-z0-9-]+\.)+go\.kr\.?([^a-z0-9.-]|$))|(^|[^a-z0-9./@-])(?!([a-z0-9-]+\.)+go\.kr\.?([^a-z0-9.-]|$))([a-z0-9-]+\.)+(com|net|org|kr|me|io|ly|gl|gg|shop|store|link|site|xyz|top|app)([^a-z0-9]|$))|골뱅이.{0,12}닷 ?컴)' then raise exception '바깥 주소와 이메일은 적을 수 없어요. 나라 기관 주소(go.kr)만 돼요. 지우고 다시 올려 주세요.'; end if;
  if p_text ~* '((카톡|카카오톡|텔레그램|라인|인스타|인스타그램) ?(아이디|id|친추)[^a-z0-9]{0,6}[a-z0-9._]{4,}|(카톡|카카오톡|텔레그램|라인|인스타|인스타그램)[^a-z0-9]{0,6}[a-z][a-z.]*[0-9_][a-z0-9_.]+|(^|[^a-z0-9])@[a-z0-9._]{3,})' then raise exception '메신저나 SNS 아이디는 적을 수 없어요. 지우고 다시 올려 주세요.'; end if;
end;
$$;

-- 운영자가 먼저 볼 말. 모두 거르지는 못하고, 걸렸다고 잘못은 아니다
create or replace function public.talk_hold(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_text ~ '(같이|함께|다들|모두|우리끼리|서로|한꺼번에|똑같이|사장님들|전부|모든 ?가게).{0,25}(가격|단가|값|배달비|할인|영업시간|[0-9천만] ?원).{0,20}(올리|올려|올립|올리자|내리|내려|내립|맞추|맞춰|맞춥|정하|정해|정합|통일|인상|받)(요|.{0,12}(시다|하자|[리추]자|하죠|[리추]죠|할까요|릴까요|어때|어떨|어떠세요|어떻습|기로|동참|약속|통일해요))'
      or p_text ~ '(가격|단가|값|배달비|할인|영업시간|[0-9천만] ?원).{0,25}(같이|함께|다들|모두|우리끼리|서로|한꺼번에|똑같이|사장님들|전부|모든 ?가게).{0,20}(올리|올려|올립|올리자|내리|내려|내립|맞추|맞춰|맞춥|정하|정해|정합|통일|인상|받)(요|.{0,12}(시다|하자|[리추]자|하죠|[리추]죠|할까요|릴까요|어때|어떨|어떠세요|어떻습|기로|동참|약속|통일해요))'
      or p_text ~ '(가격|단가|값|배달비|할인|영업시간|[0-9천만] ?원).{0,12}(올리|올려|올립|올리자|내리|내려|내립|맞추|맞춰|맞춥|정하|정해|정합|통일|인상|받).{0,8}(시다|하죠|자고|했으면)'
      or p_text ~ '[0-9] ?월(에|부터).{0,25}(원|가격|값|단가).{0,8}(올립니다|올려요|올릴|인상합)'
      or p_text ~ '(가격|단가|값|배달비|할인).{0,10}(통일|맞추|맞춥|맞춰).{0,8}(하자|합시다|시다|하죠|해요|어때|어떨|추자|기로)'
      or p_text ~ '(원.{0,3}|가격.{0,3}|값.{0,3})(밑|아래|이하|미만)(로|으로|에)?.{0,8}(팔|받)지 ?(말|맙|않기)'
      or p_text ~ '(최소|적어도).{0,14}원.{0,6}(받아야|받읍시다|받자|받죠|받기로)'
      or p_text ~ '할인.{0,8}(말자|맙시다|말죠|말기로|않기로|그만합시다|그만하자)'
      or p_text ~ '((단톡|단체방|단체 ?톡|모임).{0,20}(가격|단가|배달비)|(가격|단가|배달비).{0,15}(단톡|단체방|단체 ?톡))'
      or p_text ~ '(같이|함께|다들|모두|우리끼리|서로|한꺼번에|똑같이|사장님들|전부|모든 ?가게).{0,15}(문 ?닫|쉬|쉽|휴무|휴업|영업).{0,8}(시다|하자|쉬자|닫자|하죠|기로)'
      or p_text ~ '(원|가격|값|단가|배달비).{0,10}(다음 ?(달|주)|내년|새해|내일|이번 ?(달|주)).{0,20}(올릴|인상할|내릴|올리려|인상하려) ?(거예요|겁니다|게요|예정|계획|생각|고 ?(해|합))' then 'price'
    when p_text ~ '(불매|보이콧|(거래|납품)[^.?!]{0,6}지 ?(말자|말죠|말아요|맙|마세요)|(거래|계약).{0,6}끊(자|읍시다|어요 ?우리|죠|기로)|지 ?맙시다)'
      or p_text ~ '(같이|함께|다들|모두|우리끼리|서로|한꺼번에|똑같이|사장님들|전부|모든 ?가게).{0,15}(탈퇴|해지|안 ?사면|안 ?쓰면|안 ?삽시다|안 ?씁시다).{0,10}' then 'boycott'
    when p_text ~ '(블랙 ?리스트|진상 ?(손님)? ?(명단|목록)|(뽑|채용하|고용하)지 ?(마세|마요|마시|말자|말아요|말아 ?주|맙|말라|마라))'
      or p_text ~ '(일하던|일했던|그만둔|알바|직원|이 ?사람|절대).{0,20}[^가-힣]쓰(지 ?(마세|마요|마시|말아요|맙)|면 ?안)'
      or p_text ~ '(전과 ?(있|가 ?있|[0-9]범)|씨.{0,8}(뽑으면|쓰면|채용하면))'
      or p_text ~ '((손님|노쇼|진상).{0,30}조심하|뒷 ?(자리|번호).{0,4}[0-9]{4}|(^|[^0-9])[0-9]{2,3} ?[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주하허호배] ?[0-9]{4}([^0-9]|$))' then 'people'
    when p_text ~ '(미친 ?(놈|년|새끼)|개새끼|씨발|씨팔|시발(놈|년|$|[ .!,])|ㅅㅂ|병신|사기꾼|도둑놈|ㅂㅅ|지랄|좆)'
      or p_text ~ '(전라도|경상도|충청도|외국인|조선족|중국인|중국 ?사람|동남아|여자|남자|장애인|노인).{0,15}(게을|게으|더럽|못 ?믿|쓰면 ?안|안 ?(써요|씁니다|뽑아요|뽑습니다)|받지 ?마|사절)' then 'insult'
    when p_text ~ '((지원금|정책자금|대출).{0,15}(받아 ?드|해 ?드|대행|100 ?%|책임)|(100 ?%|무조건).{0,10}(승인|대출|환급)|(리뷰|후기).{0,8}(써|작성해|올려) ?드(려|립|릴)|제가 (파는|판매하는)|쪽지 ?(주세요|주시면|보내)|싸게 (드려|드립|드릴))' then 'ad'
    when p_text ~ '(안 ?걸(려|리|립)|안 ?들(켜|키)|(매출|현금).{0,12}(빼면|빼고|누락|숨기|줄여 ?신고)|(계약서|휴게|수당|퇴직금|보건증).{0,10}(안 ?(쓰고|써도|줘도|챙겨도)|없어도)|(유통|소비) ?기한.{0,15}(바꾸면|고치면|떼면))' then 'law'
  end;
$$;

-- 2. 새 글과 고친 글의 첫 상태. 'held'면 운영자가 확인한 뒤에 보인다
create function public.talk_first(p_text text)
returns text
language sql
stable
set search_path = ''
as $$
  select case when (select check_all from public.talk_state) or public.talk_hold(p_text) is not null then 'held' else 'open' end;
$$;

create or replace function public.save_talk_post(p_id uuid, p_store bigint, p_post jsonb)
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
  v_status text := public.talk_first(v_title || E'\n' || v_body);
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

create or replace function public.save_talk_comment(p_id uuid, p_store bigint, p_post uuid, p_body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_talk_write(p_store);
  v_body text := btrim(coalesce(p_body, ''));
  v_status text := public.talk_first(v_body);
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

-- 3. 처리와 스위치
-- 올리기 전 확인만 거친 글은 개인정보 신고가 오면 전처럼 먼저 가린다. 신고를 받고 확인한 글만 그대로 둔다
create or replace function public.admin_act_talk(p_post uuid, p_action text, p_reason text)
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
    update public.talk_posts set status = 'open', hidden_until = null, reason = null, acted_at = null, checked_at = case when p.status <> 'held' then now() end, appeal = null where id = p_post;
    -- 확인을 기다리던 댓글은 이제야 글쓴이에게 알린다
    if p.status = 'held' and p.parent_id is not null then
      perform public.tell_talk(q.owner_id, '내 글에 댓글이 달렸어요', q.title, '/owner?view=talk-post&post=' || q.id)
        from public.talk_posts q where q.id = p.parent_id and q.owner_id <> p.owner_id and public.talk_live(q) and not public.talk_blocked(q.owner_id, p.owner_id);
    end if;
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

create function public.admin_check_talk(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  update public.talk_state set check_all = p_on where check_all <> p_on;
  if found then perform public.write_admin_log(case when p_on then 'talk_check_on' else 'talk_check_off' end, null, '사장님 이야기'); end if;
end;
$$;

-- 4. 화면이 읽는 것에 스위치를 더한다. 나머지는 owner_talk.sql과 같다
create or replace function public.talk_board(p_store bigint)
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
    'check_all', (select check_all from public.talk_state),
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

create or replace function public.admin_talk()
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
    'check_all', (select check_all from public.talk_state),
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

-- 5. 권한
revoke all on function public.talk_first(text), public.admin_check_talk(boolean) from public, anon, authenticated;
grant execute on function public.admin_check_talk(boolean) to authenticated;

select public.accept_security();
commit;

-- 되돌리기: owner_talk.sql에 있는 함수 일곱 개(assert_talk_words, talk_hold, save_talk_post, save_talk_comment, admin_act_talk, talk_board, admin_talk)를
--   create or replace로 다시 실행하고, drop function public.talk_first(text), public.admin_check_talk(boolean);
--   alter table public.talk_state drop column check_all; select public.accept_security();
