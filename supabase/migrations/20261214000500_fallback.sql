begin;

create table jgames_private.fallback_slots (
  room_id uuid not null references public.rooms(id) on delete cascade,
  epoch integer not null,
  expires_at timestamptz not null,
  primary key (room_id, epoch)
);
create table jgames_private.fallback_budget (
  month date primary key,
  reservations integer not null check (reservations between 1 and 60)
);

create function public.reserve_room_fallback(p_code text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  room public.rooms%rowtype;
  ends timestamptz;
  period date := date_trunc('month', clock_timestamp() at time zone 'UTC')::date;
begin
  perform pg_advisory_xact_lock(5032026);
  select r.* into room from public.rooms r where r.code = upper(p_code) for update;
  if not found or auth.uid() is distinct from room.host_user_id or room.status <> 'waiting'
    or room.expires_at <= now() or room.game_slug not in ('pong','traffic-racer')
    or (select count(*) from public.room_members where room_id = room.id) <> 2 then
    return null;
  end if;
  select f.expires_at into ends from jgames_private.fallback_slots f where f.room_id = room.id and f.epoch = room.epoch;
  if found then
    return case when ends > now() then ends else null end;
  end if;
  if (select count(*) from jgames_private.fallback_slots where expires_at > now()) >= 2 then return null; end if;
  insert into jgames_private.fallback_budget as b values (period, 1)
    on conflict (month) do update set reservations = b.reservations + 1
      where b.reservations < 60;
  if not found then return null; end if;
  ends := now() + interval '5 minutes';
  insert into jgames_private.fallback_slots values (room.id, room.epoch, ends);
  return ends;
end
$$;

create function public.room_fallback_status(p_code text)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select f.expires_at from jgames_private.fallback_slots f
  join public.rooms r on r.id = f.room_id and r.epoch = f.epoch
  join public.room_members m on m.room_id = r.id and m.user_id = auth.uid()
  where r.code = upper(p_code) and r.status <> 'closed' and f.expires_at > now()
$$;

create function public.can_use_room_fallback(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from jgames_private.fallback_slots f join public.rooms r on r.id = f.room_id and r.epoch = f.epoch
    join public.room_members m on m.room_id = r.id and m.user_id = auth.uid()
    where p_topic = 'fallback:' || r.id::text || ':' || r.epoch::text
      and r.status <> 'closed' and r.expires_at > now() and f.expires_at > now()
  )
$$;
revoke all on function public.reserve_room_fallback(text) from public, anon, authenticated;
revoke all on function public.room_fallback_status(text) from public, anon, authenticated;
revoke all on function public.can_use_room_fallback(text) from public, anon, authenticated;
grant execute on function public.reserve_room_fallback(text) to authenticated;
grant execute on function public.room_fallback_status(text) to authenticated;
grant execute on function public.can_use_room_fallback(text) to authenticated;

create policy jgames_fallback_read on realtime.messages
for select to authenticated using (extension = 'broadcast' and public.can_use_room_fallback(realtime.topic()));
create policy jgames_fallback_write on realtime.messages
for insert to authenticated with check (extension = 'broadcast' and public.can_use_room_fallback(realtime.topic()));

commit;
