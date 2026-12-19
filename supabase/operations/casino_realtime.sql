begin;
create function public.casino_member(topic_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from casino.sessions s join casino.rooms r on s.room=r.code
 where s.player=auth.uid() and s.ended is null and topic_name='casino:'||r.topic::text)
$$;
revoke all on function public.casino_member(text) from public,anon,authenticated;
grant execute on function public.casino_member(text) to authenticated;
create policy casino_notice on realtime.messages for select to authenticated
 using(extension='broadcast' and public.casino_member(realtime.topic()));

create function casino.notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 -- The old topic gets only one invalidation to make remaining seats resubscribe.
 perform realtime.send('{}'::jsonb,'changed','casino:'||old.topic::text,true);
 return new;
end $$;
revoke all on function casino.notice() from public,anon,authenticated;
create trigger casino_notice after update of rev on casino.rooms for each row execute function casino.notice();
commit;
