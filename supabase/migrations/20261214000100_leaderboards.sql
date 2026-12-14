begin;

create table public.games (
  slug text primary key,
  title text not null,
  modes text[] not null,
  enabled boolean not null default true
);

insert into public.games (slug, title, modes) values
  ('snake', 'Snake clásico', array['solo']),
  ('pong', 'Pong', array['bot', 'local', 'online']),
  ('traffic-racer', 'Traffic Racer', array['solo', 'online']),
  ('tank-battle', 'Tank Battle', array['bot', 'online']),
  ('snake-arena', 'Snake Arena', array['bot', 'online']);

create table public.leaderboard_boards (
  id text primary key,
  game_slug text not null references public.games(slug),
  rules_version integer not null check (rules_version > 0),
  enabled boolean not null default true,
  max_score bigint not null check (max_score > 0)
);

insert into public.leaderboard_boards (id, game_slug, rules_version, max_score) values
  ('snake:classic:v1', 'snake', 1, 5730),
  ('traffic-racer:solo:v1', 'traffic-racer', 1, 2147483647);

create table public.leaderboard_entries (
  id uuid primary key default gen_random_uuid(),
  board_id text not null references public.leaderboard_boards(id),
  run_id uuid not null unique,
  nickname text not null check (char_length(nickname) between 1 and 24),
  score bigint not null check (score > 0),
  created_at timestamptz not null default clock_timestamp()
);

create index leaderboard_order on public.leaderboard_entries
  (board_id, score desc, created_at asc, id asc);

alter table public.games enable row level security;
alter table public.leaderboard_boards enable row level security;
alter table public.leaderboard_entries enable row level security;
revoke all on public.games, public.leaderboard_boards, public.leaderboard_entries from public, anon, authenticated, service_role;

grant select on public.games to anon, authenticated;
create policy enabled_games on public.games for select to anon, authenticated using (enabled);

create function public.read_top_scores(p_board text)
returns table (rank bigint, nickname text, score bigint)
language sql stable security definer set search_path = ''
as $$
  select row_number() over (order by e.score desc, e.created_at, e.id), e.nickname, e.score
  from public.leaderboard_entries e
  join public.leaderboard_boards b on b.id = e.board_id and b.enabled
  where b.id = p_board
  order by e.score desc, e.created_at, e.id
  limit 10
$$;

create function public.insert_top_score(p_board text, p_run uuid, p_nickname text, p_score bigint)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  score_limit bigint;
  cutoff bigint;
begin
  select max_score into score_limit
  from public.leaderboard_boards where id = p_board and enabled
  for update;

  if not found or p_run is null or p_score is null or p_score < 1
    or p_score > score_limit or p_nickname is null or char_length(p_nickname) not between 1 and 24 then
    raise exception 'Invalid record parameters' using errcode = '22023';
  end if;

  if exists (select 1 from public.leaderboard_entries where run_id = p_run) then
    return 'already_saved';
  end if;

  select score into cutoff from public.leaderboard_entries
    where board_id = p_board order by score desc, created_at, id offset 9 limit 1;

  if found and p_score <= cutoff then
    return 'not_eligible';
  end if;

  insert into public.leaderboard_entries (board_id, run_id, nickname, score)
    values (p_board, p_run, p_nickname, p_score)
    on conflict (run_id) do nothing;
  if not found then
    return 'already_saved';
  end if;

  delete from public.leaderboard_entries
    where id in (
      select id from public.leaderboard_entries
      where board_id = p_board order by score desc, created_at, id offset 10
    );
  return 'saved';
end
$$;

revoke all on function public.read_top_scores(text) from public, anon, authenticated, service_role;
revoke all on function public.insert_top_score(text, uuid, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.read_top_scores(text) to anon, authenticated, service_role;
grant execute on function public.insert_top_score(text, uuid, text, bigint) to service_role;

commit;
