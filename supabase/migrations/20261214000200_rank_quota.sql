begin;
create schema if not exists jgames_private;
revoke all on schema jgames_private from public;

create table jgames_private.rank_buckets (
  bucket text not null,
  window_start timestamptz not null,
  count integer not null,
  primary key (bucket, window_start)
);

create function public.take_rank_quota(p_user uuid, p_action text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  window_time timestamptz := date_trunc('minute', clock_timestamp());
  total integer;
begin
  if p_user is null or p_action is null or p_action not in ('start', 'qualify', 'submit', 'join') then return false; end if;
  delete from jgames_private.rank_buckets
    where (bucket, window_start) in (
      select bucket, window_start from jgames_private.rank_buckets
        where window_start < window_time - interval '10 minutes'
        order by window_start limit 30 for update skip locked
    );

  insert into jgames_private.rank_buckets as b values (p_action, window_time, 1)
    on conflict (bucket, window_start) do update set count = b.count + 1 where b.count < 120
    returning count into total;
  if not found then return false; end if;

  insert into jgames_private.rank_buckets as b values (p_user::text || ':' || p_action, window_time, 1)
    on conflict (bucket, window_start) do update set count = b.count + 1 where b.count < 8
    returning count into total;
  return found;
end
$$;

revoke all on function public.take_rank_quota(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.take_rank_quota(uuid, text) to service_role;
commit;
