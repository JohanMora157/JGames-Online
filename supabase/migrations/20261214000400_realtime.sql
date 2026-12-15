begin;

create function public.can_signal_room(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rooms r join public.room_members m on m.room_id = r.id
    where p_topic = 'room:' || r.id::text || ':' || r.epoch::text
      and m.user_id = auth.uid() and r.status <> 'closed' and r.expires_at > now()
  )
$$;
revoke all on function public.can_signal_room(text) from public, anon, authenticated;
grant execute on function public.can_signal_room(text) to authenticated;

create policy jgames_signal_read on realtime.messages
for select to authenticated using (extension = 'broadcast' and public.can_signal_room(realtime.topic()));
create policy jgames_signal_write on realtime.messages
for insert to authenticated with check (extension = 'broadcast' and public.can_signal_room(realtime.topic()));

commit;
