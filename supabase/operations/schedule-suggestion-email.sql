-- Run as postgres after deploying suggestion-email and configuring its secrets.
-- Add suggestion_project_url, suggestion_project_anon_jwt, and suggestion_email_worker_token in Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'jgames-suggestion-email',
  '* * * * *',
  $job$
    with configuration as (
      select
        max(decrypted_secret) filter (where name = 'suggestion_project_url') as project_url,
        max(decrypted_secret) filter (where name = 'suggestion_project_anon_jwt') as anon_jwt,
        max(decrypted_secret) filter (where name = 'suggestion_email_worker_token') as worker_token
      from vault.decrypted_secrets
      where name in ('suggestion_project_url', 'suggestion_project_anon_jwt', 'suggestion_email_worker_token')
    )
    select net.http_post(
      url := rtrim(project_url, '/') || '/functions/v1/suggestion-email',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || anon_jwt,
        'apikey', anon_jwt,
        'X-Suggestion-Worker-Token', worker_token
      ),
      timeout_milliseconds := 145000
    )
    from configuration
    where project_url is not null and anon_jwt is not null and char_length(worker_token) >= 32
      and exists (
        select 1 from public.suggestions
        where email_sent_at is null and email_next_attempt_at <= now()
      );
  $job$
);
