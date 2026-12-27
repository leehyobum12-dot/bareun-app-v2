-- 같이 고르기: 식당 몇 곳을 링크로 보내고, 받은 사람이 로그인 없이 투표한다. concurrent_actions.sql 다음에, 앱을 배포하기 전에 한 번 실행한다.
--
-- 어느 식당인지는 저장하지 않는다. '내 주변'에서 고른 식당 번호로 위치가 드러날 수 있어, 번호는 링크의 # 뒤에만 둔다.
-- 브라우저는 # 뒤를 서버로 보내지 않는다. 여기에는 몇 번째 식당을 골랐는지만 남는다.
-- voter는 투표마다 기기에서 새로 만드는 임의 번호다. 회원 번호와 잇지 않고, 다른 사람에게 돌려주지 않는다.
begin;

create table public.group_picks (
  id uuid primary key default gen_random_uuid(),
  options smallint not null check (options between 2 and 5),
  created_at timestamptz not null default now()
);
create index group_picks_created_at_idx on public.group_picks (created_at);

create table public.group_votes (
  pick_id uuid not null references public.group_picks (id) on delete cascade,
  voter uuid not null,
  name text not null default '' check (char_length(name) <= 10),
  choices smallint[] not null check (cardinality(choices) between 1 and 5),
  voted_at timestamptz not null default now(),
  primary key (pick_id, voter)
);

alter table public.group_picks enable row level security;
alter table public.group_votes enable row level security;
revoke all on public.group_picks, public.group_votes from public, anon, authenticated;

insert into public.app_switches (name) values ('group_pick');

-- 1. 투표 만들기. 누구인지 모르므로 하루에 만드는 수를 모두 합쳐 막는다
create function public.start_group_pick(p_options integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_switched_on('group_pick', '지금은 같이 고르기를 쓸 수 없어요. 잠시 후 다시 시도해 주세요.');
  if p_options is null or p_options not between 2 and 5 then raise exception '식당을 2곳에서 5곳 사이로 골라 주세요.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('group_pick', 0));
  if (select count(*) from public.group_picks where created_at > now() - interval '1 day') >= 2000 then
    raise exception '오늘은 투표를 더 만들 수 없어요. 내일 다시 시도해 주세요.';
  end if;
  insert into public.group_picks (options) values (p_options) returning id into v_id;
  return v_id;
end;
$$;

-- 2. 투표 보기. 없거나 7일이 지났으면 null
create function public.group_pick(p_id uuid, p_voter uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'options', p.options,
    'until', p.created_at + interval '7 days',
    'votes', (select coalesce(jsonb_agg(jsonb_build_object('name', v.name, 'choices', v.choices, 'mine', v.voter is not distinct from p_voter)
                                        order by v.voted_at, v.voter), '[]')
                from public.group_votes v where v.pick_id = p.id))
    from public.group_picks p
   where p.id = p_id and p.created_at > now() - interval '7 days';
$$;

-- 3. 투표하기. 다시 보내면 바뀌고, 아무것도 고르지 않으면 거둔다
create function public.vote_group_pick(p_id uuid, p_voter uuid, p_choices integer[], p_name text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_options integer;
  v_choices smallint[];
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
begin
  perform public.assert_switched_on('group_pick', '지금은 같이 고르기를 쓸 수 없어요. 잠시 후 다시 시도해 주세요.');
  -- 함께 누른 표가 30명을 넘기지 않게 이 투표를 먼저 잠근다
  select options into v_options from public.group_picks
   where id = p_id and created_at > now() - interval '7 days' for update;
  if not found then raise exception '끝난 투표예요.'; end if;
  if p_voter is null or p_choices is null or cardinality(p_choices) > 5 then raise exception '요청이 올바르지 않습니다.'; end if;
  if char_length(v_name) > 10 then raise exception '이름은 10자까지 적을 수 있어요.'; end if;

  if cardinality(p_choices) = 0 then
    delete from public.group_votes where pick_id = p_id and voter = p_voter;
    return public.group_pick(p_id, p_voter);
  end if;
  if exists (select 1 from unnest(p_choices) c where c is null or c not between 1 and v_options) then
    raise exception '요청이 올바르지 않습니다.';
  end if;
  select array_agg(distinct c order by c) into v_choices from unnest(p_choices) c;

  if (select count(*) from public.group_votes where pick_id = p_id and voter <> p_voter) >= 30 then
    raise exception '한 투표에는 30명까지 참여할 수 있어요.';
  end if;
  insert into public.group_votes (pick_id, voter, name, choices) values (p_id, p_voter, v_name, v_choices)
  on conflict (pick_id, voter) do update set name = excluded.name, choices = excluded.choices;
  return public.group_pick(p_id, p_voter);
end;
$$;

revoke all on function public.start_group_pick(integer), public.group_pick(uuid, uuid),
  public.vote_group_pick(uuid, uuid, integer[], text) from public;
grant execute on function public.start_group_pick(integer), public.group_pick(uuid, uuid),
  public.vote_group_pick(uuid, uuid, integer[], text) to anon, authenticated;

-- 4. 7일이 지난 투표는 매일 오전 4시 25분에 지운다
select cron.schedule('group-pick-cleanup', '25 19 * * *', $$delete from public.group_picks where created_at < now() - interval '7 days'$$);

commit;

-- 되돌리기:
--   select cron.unschedule('group-pick-cleanup');
--   drop function public.vote_group_pick(uuid, uuid, integer[], text), public.group_pick(uuid, uuid), public.start_group_pick(integer);
--   drop table public.group_votes, public.group_picks;
--   delete from public.app_switches where name = 'group_pick';
