begin;

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  game_slug text not null references public.games(slug),
  visibility text not null check (visibility in ('public', 'private')),
  host_user_id uuid not null references auth.users(id) on delete cascade,
  capacity integer not null check (capacity between 2 and 6),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'closed')),
  epoch integer not null default 1,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create table public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  peer_id uuid not null default gen_random_uuid() unique,
  alias text not null check (char_length(alias) between 1 and 24),
  seat integer not null check (seat between 1 and 6),
  ready boolean not null default false,
  last_seen timestamptz not null default now(),
  primary key (room_id,user_id),
  unique (room_id,seat)
);
create index rooms_find on public.rooms (game_slug, visibility, status, expires_at);
create index room_members_user on public.room_members (user_id);
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
revoke all on public.rooms, public.room_members from public, anon, authenticated;

create function jgames_private.room_alias(p_alias text)
returns text language sql immutable set search_path = '' as $$
  select case when trim(p_alias) ~ '^[[:alnum:]_ -]{1,24}$' then trim(p_alias) else 'Invitado' end
$$;

create function jgames_private.room_snapshot(p_id uuid, p_user uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'code', r.code, 'game', r.game_slug, 'visibility', r.visibility,
    'status', r.status, 'epoch', r.epoch, 'capacity', r.capacity, 'me', own.peer_id,
    'host', host.peer_id, 'members', (
      select jsonb_agg(jsonb_build_object('peer', m.peer_id,'alias', m.alias,'seat', m.seat,'ready',m.ready) order by m.seat)
      from public.room_members m where m.room_id = r.id
    )
  )
  from public.rooms r
  join public.room_members own on own.room_id = r.id and own.user_id = p_user
  left join public.room_members host on host.room_id = r.id and host.user_id = r.host_user_id
  where r.id = p_id and r.expires_at > now()
$$;

create function public.list_public_rooms(p_game text)
returns table (code text, game text, capacity integer, players bigint)
language sql stable security definer set search_path = '' as $$
  select r.code, r.game_slug, r.capacity, count(m.user_id)
  from public.rooms r join public.room_members m on m.room_id = r.id
  where r.game_slug = p_game and r.visibility = 'public'
    and r.status = 'waiting' and r.expires_at > now()
  group by r.id having count(m.user_id) < r.capacity
  order by r.created_at limit 20
$$;

create function public.room_lobby(p_action text, p_game text default null, p_code text default null,
  p_visibility text default 'public', p_alias text default null, p_ready boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  room public.rooms%rowtype;
  host boolean;
  player_count integer;
  next_seat integer;
  loc_code text;
  capacity integer;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  previous_room uuid;
  random_bytes bytea;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 100));
  if p_action in ('create','quick','join') then
    if not public.take_rank_quota(uid, 'join') then return jsonb_build_object('error','RATE_LIMIT'); end if;
    delete from public.rooms where id in (
      select r.id from public.rooms r where r.expires_at <= now()
      order by r.expires_at limit 12 for update skip locked
    );
    select r.id into previous_room from public.rooms r
      join public.room_members m on m.room_id = r.id
      where m.user_id = uid and r.status <> 'closed' and r.expires_at > now()
      limit 1;
    if previous_room is not null then
      if p_action = 'join' and exists (select 1 from public.rooms r where r.id = previous_room and r.code = upper(p_code)) then
        return jgames_private.room_snapshot(previous_room, uid);
      end if;
      raise exception 'ACTIVE_ROOM';
    end if;
    if p_action in ('create','quick') then
      select case g.slug when 'pong' then 2 when 'tank-battle' then 2 when 'traffic-racer' then 4 when 'snake-arena' then 6 end
      into capacity from public.games g where g.slug = p_game and g.enabled;
      if capacity is null or p_visibility not in ('public','private') then raise exception 'INVALID_ROOM'; end if;
      perform pg_advisory_xact_lock(hashtextextended(p_game, 200));
    end if;
    if p_action = 'quick' then
      select r.* into room from public.rooms r
      where r.game_slug = p_game and r.visibility = 'public' and r.status = 'waiting' and r.expires_at > now()
        and (select count(*) from public.room_members m where m.room_id = r.id) < r.capacity
      order by r.created_at limit 1 for update skip locked;
    elsif p_action = 'join' then
      select r.* into room from public.rooms r where r.code = upper(p_code) for update;
      if not found or room.expires_at <= now() or room.status <> 'waiting' then return jsonb_build_object('error','ROOM_UNAVAILABLE'); end if;
    end if;
    if room.id is null then
      random_bytes := uuid_send(gen_random_uuid());
      select string_agg(substr(alphabet, 1 + (get_byte(random_bytes, positions.i) % 32), 1), '' order by positions.i)
      into loc_code from unnest(array[0,1,2,3,4,5,7,9]) as positions(i);
      insert into public.rooms(code, game_slug, visibility, host_user_id, capacity)
        values (loc_code, p_game, case when p_action = 'quick' then 'public' else p_visibility end, uid, capacity)
        returning * into room;
    end if;
    select seat into next_seat from generate_series(1,room.capacity) as s(seat)
      where not exists (select 1 from public.room_members m where m.room_id = room.id and m.seat = s.seat)
      order by seat limit 1;
    if next_seat is null then raise exception 'ROOM_FULL'; end if;
    update public.room_members set ready = false where room_id = room.id;
    insert into public.room_members(room_id,user_id,alias,seat)
      values(room.id,uid,jgames_private.room_alias(p_alias),next_seat);
    return jgames_private.room_snapshot(room.id,uid);
  end if;
  select r.* into room from public.rooms r where r.code = upper(p_code) for update;
  if not found or room.expires_at <= now() or not exists (
    select 1 from public.room_members m where m.room_id = room.id and m.user_id = uid
  ) then raise exception 'ROOM_UNAVAILABLE'; end if;
  host := room.host_user_id = uid;
  if p_action = 'leave' then
    if host then update public.rooms set status='closed', epoch=epoch+1, expires_at=now()+interval '2 minutes' where id=room.id;
    else
      delete from public.room_members where room_id=room.id and user_id=uid;
      update public.room_members set ready=false where room_id=room.id and room.status='waiting';
    end if;
    return null;
  elsif p_action = 'ready' and room.status = 'waiting' and p_ready is not null then
    update public.room_members set ready=p_ready, last_seen=now() where room_id=room.id and user_id=uid;
  elsif p_action = 'start' and host and room.status = 'waiting' then
    select count(*) into player_count from public.room_members where room_id=room.id;
    if player_count < 2 or exists (select 1 from public.room_members where room_id=room.id and not ready) then raise exception 'NOT_READY'; end if;
    update public.rooms set status='playing', expires_at=now()+interval '60 minutes' where id=room.id;
  elsif p_action = 'rematch' and host and room.status = 'playing' then
    update public.room_members set ready=false where room_id=room.id;
    update public.rooms set status='waiting', epoch=epoch+1, expires_at=now()+interval '10 minutes' where id=room.id;
  elsif p_action = 'heartbeat' then
    update public.room_members set last_seen=now() where room_id=room.id and user_id=uid;
    if host and room.status='waiting' then
      update public.rooms set expires_at=least(room.created_at+interval '30 minutes',now()+interval '10 minutes') where id=room.id;
    end if;
  elsif p_action <> 'get' then raise exception 'INVALID_TRANSITION';
  end if;
  return jgames_private.room_snapshot(room.id,uid);
end
$$;

revoke all on function public.list_public_rooms(text) from public, anon, authenticated;
revoke all on function public.room_lobby(text,text,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.list_public_rooms(text) to anon, authenticated;
grant execute on function public.room_lobby(text,text,text,text,text,boolean) to authenticated;
commit;
