-- Run only after checking pg_cron and the migration on the target project.
select cron.schedule('jgames-casino-expiry','* * * * *','select casino.sweep()');
