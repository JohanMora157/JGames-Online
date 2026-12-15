begin;
insert into public.leaderboard_boards (id, game_slug, rules_version, max_score)
values ('tank-battle:survival:v1', 'tank-battle', 1, 2147483647);
alter table public.leaderboard_entries add column best_streak integer check (best_streak >= 0);

create function public.insert_tank_score(p_run uuid, p_nickname text, p_score bigint, p_best_streak integer)
returns text language plpgsql security definer set search_path = ''
as $$
declare outcome text;
begin
  if p_best_streak is null or p_best_streak < 0 or p_best_streak * 125::bigint > p_score then
    raise exception 'Invalid streak' using errcode = '22023';
  end if;
  outcome := public.insert_top_score('tank-battle:survival:v1', p_run, p_nickname, p_score);
  if outcome = 'saved' then
    update public.leaderboard_entries set best_streak = p_best_streak
    where board_id = 'tank-battle:survival:v1' and run_id = p_run;
  end if;
  return outcome;
end
$$;

create function public.read_tank_scores()
returns table (rank bigint, nickname text, score bigint, best_streak integer)
language sql stable security definer set search_path = ''
as $$
  select row_number() over (order by e.score desc, e.created_at, e.id), e.nickname,
    e.score, e.best_streak
  from public.leaderboard_entries e
  join public.leaderboard_boards b on b.id = e.board_id and b.enabled
  where e.board_id = 'tank-battle:survival:v1'
  order by e.score desc, e.created_at, e.id
  limit 10
$$;

revoke all on function public.insert_tank_score(uuid, text, bigint, integer) from public, anon, authenticated, service_role;
revoke all on function public.read_tank_scores() from public, anon, authenticated, service_role;
grant execute on function public.insert_tank_score(uuid, text, bigint, integer) to service_role;
grant execute on function public.read_tank_scores() to anon, authenticated, service_role;
commit;
