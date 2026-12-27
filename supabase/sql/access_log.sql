-- 접속기록: 관리자가 회원 · 사장님의 개인정보를 언제, 어디서, 누구 것을 열어 봤는지 남긴다
-- data_watch.sql 다음에 한 번 실행하고, 바로 이어서 앱을 배포한다. 그사이 예전 화면에서는 서류 심사 목록이 비어 보인다.
--
-- 근거: 개인정보의 안전성 확보조치 기준 제8조. 1년(민감정보를 다루면 2년) 이상 보관하고, 고치거나 지울 수 없게 하고, 정기적으로 점검한다.
-- 개인정보를 표에서 바로 읽는 길을 막고, 기록을 남기는 함수로만 읽게 해서 빠지는 것이 없게 한다.
-- Supabase 대시보드와 SQL로 직접 본 것은 여기에 남지 않는다.
begin;

-- 1. 기록. 관리자나 회원이 탈퇴해도 남아야 하므로 다른 표와 잇지 않고 번호만 둔다
create table public.access_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  admin_id uuid not null,
  ip text,
  device text,
  action text not null check (action in ('enter', 'reviews', 'review', 'doc', 'docs_clear', 'feedback')),
  subjects uuid[] not null default '{}', -- 누구의 정보인지: 회원 번호
  targets text[] not null default '{}'   -- 무엇을 봤는지: 신청 번호, 서류 파일, 신고 · 문의 번호
);
create index access_log_at_idx on public.access_log (at);
create index access_log_admin_idx on public.access_log (admin_id, at desc);
alter table public.access_log enable row level security;
revoke all on public.access_log from public, anon, authenticated, service_role;

-- 2. 고치거나 지우지 못한다. 2년이 지난 것만 지울 수 있다
create function public.protect_access_log()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.at < now() - interval '2 years' then return old; end if;
  end if;
  raise exception '접속기록은 2년 동안 고치거나 지울 수 없습니다.';
end;
$$;
create trigger tr_protect_access_log before update or delete on public.access_log
  for each row execute function public.protect_access_log();
create trigger tr_protect_access_log_all before truncate on public.access_log
  for each statement execute function public.protect_access_log();

-- 3. 어디서 접속했는지. cf-connecting-ip는 Supabase 앞의 Cloudflare가 넣어 접속한 사람이 꾸밀 수 없다
create function public.request_ip()
returns text
language sql
stable
set search_path = ''
as $$
  select left(coalesce(h ->> 'cf-connecting-ip', btrim(split_part(h ->> 'x-forwarded-for', ',', 1))), 45)
    from (select nullif(current_setting('request.headers', true), '')::json as h) t;
$$;

create function public.record_access(p_action text, p_subjects uuid[] default '{}', p_targets text[] default '{}')
returns void
language sql
set search_path = ''
as $$
  insert into public.access_log (admin_id, ip, device, action, subjects, targets)
  values (public.get_jwt_uid(), public.request_ip(),
          left(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', 300), p_action,
          (select coalesce(array_agg(distinct s), '{}') from unnest(p_subjects) s where s is not null), coalesce(p_targets, '{}'));
$$;

-- 4. 고치거나 심사한 일(admin_log)에도 어디서 했는지 남긴다. 회원의 신고로 저절로 남는 줄에는 넣지 않는다
alter table public.admin_log add column ip text;
create or replace function public.write_admin_log(p_action text, p_target bigint, p_title text, p_before jsonb default null, p_after jsonb default null, p_note text default null)
returns bigint
language sql
set search_path = ''
as $$
  insert into public.admin_log (admin_id, action, target_id, title, before, after, note, ip)
  values (public.get_jwt_uid(), p_action, p_target, p_title, p_before, p_after, nullif(btrim(p_note), ''),
          case when public.is_admin() then public.request_ip() end)
  returning id;
$$;

-- 5. 관리자 화면에 들어온 때. 로그인(기기)마다 한 번
create or replace function public.admin_ping()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new boolean;
begin
  if not public.is_admin() then return false; end if;
  insert into public.admin_activity as t (session_id) values ((auth.jwt() ->> 'session_id')::uuid)
  on conflict (session_id) do update set seen_at = now()
  returning xmax = 0 into v_new;
  if v_new then perform public.record_access('enter'); end if;
  delete from public.admin_activity where seen_at < now() - interval '1 day';
  return true;
end;
$$;

-- 6. 심사 대기 목록
create function public.admin_reviews()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_owners uuid[];
  v_ids text[];
begin
  perform public.assert_admin();
  select coalesce(jsonb_agg(to_jsonb(v) || jsonb_build_object('restaurants', (
             select to_jsonb(r) from (select store_name, road_name, biz_type, phone, certs, lat, lng, is_verified
                                        from public.restaurants where id = v.restaurant_id) r)) order by v.updated_at), '[]'),
         array_agg(v.owner_id), array_agg(v.id::text)
    into v_rows, v_owners, v_ids
    from public.owner_verifications v where v.status = 'pending';
  if v_ids is not null then perform public.record_access('reviews', v_owners, v_ids); end if;
  return v_rows;
end;
$$;

-- 7. 서류 사진. 연다고 기록한 관리자에게만 10분 동안 저장소가 열린다
create function public.admin_open_doc(p_verification_id uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  perform public.assert_admin();
  select owner_id into v_owner from public.owner_verifications
   where id = p_verification_id and status = 'pending'
     and (biz_reg_url = p_path or exists (select 1 from jsonb_each_text(coalesce(cert_paths, '{}')) c where c.value = p_path));
  if not found then raise exception '이미 처리되었거나 찾을 수 없는 서류입니다.'; end if;
  perform public.record_access('doc', array[v_owner], array[p_path]);
end;
$$;

-- 심사가 끝나 지워야 할 서류
create function public.admin_docs_to_clear()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_owners uuid[];
  v_paths text[];
begin
  perform public.assert_admin();
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'paths', p.paths)), '[]'), array_agg(v.owner_id)
    into v_rows, v_owners
    from public.owner_verifications v
    cross join lateral (select array_agg(x) as paths from (
      select v.biz_reg_url as x union select value from jsonb_each_text(coalesce(v.cert_paths, '{}'))) t where x is not null) p
   where v.status <> 'pending' and v.biz_reg_url is not null;
  if v_owners is not null then
    select array_agg(x) into v_paths from jsonb_array_elements(v_rows) e, jsonb_array_elements_text(e -> 'paths') x;
    perform public.record_access('docs_clear', v_owners, v_paths);
  end if;
  return v_rows;
end;
$$;

create function public.admin_doc_open(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() and exists (
    select 1 from public.access_log
     where admin_id = public.get_jwt_uid() and at > now() - interval '10 minutes'
       and action in ('doc', 'docs_clear') and p_path = any (targets));
$$;

-- 심사가 끝난 신청에만 붙어 있고, 대기 중인 신청에는 없는 서류인지
create function public.admin_doc_finished(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() and coalesce(bool_and(v.status <> 'pending'), false)
    from public.owner_verifications v
   where v.biz_reg_url = p_path or exists (select 1 from jsonb_each_text(coalesce(v.cert_paths, '{}')) c where c.value = p_path);
$$;

alter policy business_docs_select on storage.objects
  using (bucket_id = 'business_docs'
         and ((storage.foldername(name))[1] = (select public.get_jwt_uid())::text or public.admin_doc_open(name)));
alter policy business_docs_admin_delete on storage.objects
  using (bucket_id = 'business_docs' and public.admin_doc_finished(name));

-- 8. 표에서 바로 읽는 길을 막는다. 관리자도 자기 것만 바로 읽는다
alter policy verifications_select on public.owner_verifications using (public.get_jwt_uid() = owner_id);
alter policy profiles_select on public.profiles using (public.get_jwt_uid() = id);

-- 9. 이미 있는 두 함수에 기록을 더한다. 앞의 이름을 바꿔 안쪽 함수로 두고, 같은 이름의 새 함수가 기록하고 부른다
alter function public.admin_review_checks(uuid) rename to review_checks_of;
alter function public.admin_feedback(boolean, bigint) rename to feedback_page;
revoke all on function public.review_checks_of(uuid), public.feedback_page(boolean, bigint) from public, anon, authenticated, service_role;

create function public.admin_review_checks(p_verification_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out jsonb := public.review_checks_of(p_verification_id); -- 관리자가 아니면 여기서 멈춘다
begin
  perform public.record_access('review', (select array_agg(owner_id) from public.owner_verifications where id = p_verification_id), array[p_verification_id::text]);
  return v_out;
end;
$$;

create function public.admin_feedback(p_open boolean default true, p_before bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out jsonb := public.feedback_page(p_open, p_before);
begin
  if v_out <> '[]' then
    perform public.record_access('feedback', (select array_agg((x ->> 'user_id')::uuid) from jsonb_array_elements(v_out) x),
                                 (select array_agg(x ->> 'id') from jsonb_array_elements(v_out) x));
  end if;
  return v_out;
end;
$$;

-- 10. 점검 화면. 누구의 것인지는 이름 대신 몇 명인지만 보여 준다
create function public.admin_access_logs(p_before bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') from (
        select l.id, l.at, l.action, l.ip, l.device, cardinality(l.subjects) as people, cardinality(l.targets) as items, p.nickname as admin
          from public.access_log l left join public.profiles p on p.id = l.admin_id
         where p_before is null or l.id < p_before order by l.id desc limit 30) t),
    -- 최근 30일을 접속한 곳마다 묶는다. night는 한국 시간 0시부터 6시 전까지
    'places', (select coalesce(jsonb_agg(to_jsonb(t) order by t.last desc), '[]') from (
        select l.ip, count(*) as n, count(*) filter (where extract(hour from l.at at time zone 'Asia/Seoul') < 6) as night,
               max(l.at) as last,
               -- 견줄 옛 기록이 있을 때만 처음 온 곳을 가린다
               exists (select 1 from public.access_log where at <= now() - interval '30 days')
                 and not exists (select 1 from public.access_log o where o.ip is not distinct from l.ip and o.at <= now() - interval '30 days') as fresh
          from public.access_log l where l.at > now() - interval '30 days' group by l.ip order by max(l.at) desc limit 20) t));
end;
$$;

-- 11. 할 일의 정기 점검에 '접속기록 점검'을 더한다
create or replace function public.admin_done_chore(p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_name is null or p_name not in ('stores', 'backup', 'admins', 'policy', 'access') then raise exception '요청이 올바르지 않습니다.'; end if;
  perform public.write_admin_log('chore', null, p_name);
end;
$$;

revoke all on function
  public.protect_access_log(), public.request_ip(), public.record_access(text, uuid[], text[]),
  public.admin_reviews(), public.admin_open_doc(uuid, text), public.admin_docs_to_clear(), public.admin_doc_open(text), public.admin_doc_finished(text),
  public.admin_review_checks(uuid), public.admin_feedback(boolean, bigint), public.admin_access_logs(bigint)
  from public, anon, authenticated, service_role;
grant execute on function
  public.admin_reviews(), public.admin_open_doc(uuid, text), public.admin_docs_to_clear(), public.admin_doc_open(text), public.admin_doc_finished(text),
  public.admin_review_checks(uuid), public.admin_feedback(boolean, bigint), public.admin_access_logs(bigint)
  to authenticated;

-- 12. 2년이 지난 기록을 지운다
select cron.schedule('access-log-cleanup', '35 19 * * *', $$delete from public.access_log where at < now() - interval '2 years'$$);

commit;

notify pgrst, 'reload schema';

-- 되돌리기: 앱을 먼저 되돌린 뒤 실행한다. 쌓인 기록은 법에서 정한 기간 동안 남겨야 하므로 access_log 표와 1~3번은 지우지 않는다.
--   drop function public.admin_review_checks(uuid), public.admin_feedback(boolean, bigint);
--   alter function public.review_checks_of(uuid) rename to admin_review_checks;
--   alter function public.feedback_page(boolean, bigint) rename to admin_feedback;
--   grant execute on function public.admin_review_checks(uuid), public.admin_feedback(boolean, bigint) to authenticated;
--   alter policy verifications_select on public.owner_verifications using (public.get_jwt_uid() = owner_id or public.is_admin());
--   alter policy profiles_select on public.profiles using (public.get_jwt_uid() = id or public.is_admin());
--   서류 저장소 규칙은 owner_review.sql의 business_docs_select와 review_docs_cleanup.sql의 business_docs_admin_delete로 되돌린다.
