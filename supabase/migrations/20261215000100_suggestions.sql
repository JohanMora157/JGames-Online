begin;

create table public.suggestions (
  id uuid primary key,
  author_id uuid not null,
  message text not null check (char_length(message) between 10 and 1500),
  created_at timestamptz not null default now(),
  email_next_attempt_at timestamptz not null default now(),
  email_sent_at timestamptz
);

create index suggestions_author_created on public.suggestions (author_id, created_at desc);
create index suggestions_pending_email on public.suggestions (email_next_attempt_at, id)
  where email_sent_at is null;

alter table public.suggestions enable row level security;
revoke all on public.suggestions from public, anon, authenticated;

create function public.submit_suggestion(p_id uuid, p_message text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  clean_message text := regexp_replace(p_message, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_id is null or clean_message is null or char_length(clean_message) not between 10 and 1500 then
    raise exception 'Invalid suggestion' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 61215));
  if exists (
    select 1 from public.suggestions
    where id = p_id and author_id = owner_id and message = clean_message
  ) then
    return 'saved';
  end if;

  if (
    select count(*) from public.suggestions
    where author_id = owner_id and created_at > now() - interval '24 hours'
  ) >= 3 then
    return 'limited';
  end if;

  insert into public.suggestions (id, author_id, message) values (p_id, owner_id, clean_message);
  return 'saved';
end;
$$;

create function public.claim_suggestion_emails()
returns table (id uuid, message text)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select s.id from public.suggestions s
    where s.email_sent_at is null and s.email_next_attempt_at <= now()
    order by s.email_next_attempt_at, s.id
    limit 10
    for update skip locked
  )
  update public.suggestions s
  set email_next_attempt_at = now() + interval '10 minutes'
  from due
  where s.id = due.id
  returning s.id, s.message;
$$;

create function public.mark_suggestion_email_sent(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.suggestions
  set email_sent_at = now()
  where id = p_id and email_sent_at is null;
$$;

revoke execute on function public.submit_suggestion(uuid, text) from public, anon, authenticated;
grant execute on function public.submit_suggestion(uuid, text) to authenticated;
revoke execute on function public.claim_suggestion_emails(), public.mark_suggestion_email_sent(uuid) from public, anon, authenticated;
grant execute on function public.claim_suggestion_emails(), public.mark_suggestion_email_sent(uuid) to service_role;

commit;
