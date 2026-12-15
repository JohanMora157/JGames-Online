begin;
create function public.find_my_active_room()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jgames_private.room_snapshot(r.id, auth.uid())
  from public.rooms r join public.room_members m on m.room_id = r.id
  where m.user_id = auth.uid() and r.status <> 'closed' and r.expires_at > now()
  order by r.created_at desc
  limit 1
$$;
revoke all on function public.find_my_active_room() from public, anon, authenticated;
grant execute on function public.find_my_active_room() to authenticated;
commit;
