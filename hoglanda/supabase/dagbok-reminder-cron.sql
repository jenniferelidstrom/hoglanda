-- Schemalägg dagbok-reminder kl 22 svensk tid.
-- Körs i Supabase SQL Editor. pg_cron schemalägger i UTC, så vi kör både
-- 20:00 och 21:00 UTC – edge-funktionen släpper bara igenom det anrop som
-- råkar vara kl 22 i svensk tid (hanterar sommar-/vintertid automatiskt).

-- 1) Aktivera tillägg (ofarligt att köra igen)
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2) Ta bort ev. tidigare jobb med samma namn (så skriptet kan köras om)
select cron.unschedule('dagbok-reminder-a') where exists (select 1 from cron.job where jobname = 'dagbok-reminder-a');
select cron.unschedule('dagbok-reminder-b') where exists (select 1 from cron.job where jobname = 'dagbok-reminder-b');

-- 3) Schemalägg (20:00 och 21:00 UTC varje dag)
select cron.schedule(
  'dagbok-reminder-a',
  '0 20 * * *',
  $CRON$
    select net.http_post(
      url := 'https://vzuocuhthbuyeiwtjmvg.supabase.co/functions/v1/dagbok-reminder',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := '{}'::jsonb
    );
  $CRON$
);

select cron.schedule(
  'dagbok-reminder-b',
  '0 21 * * *',
  $CRON$
    select net.http_post(
      url := 'https://vzuocuhthbuyeiwtjmvg.supabase.co/functions/v1/dagbok-reminder',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := '{}'::jsonb
    );
  $CRON$
);

-- Se schemalagda jobb:        select jobname, schedule from cron.job;
-- Se senaste körningar:       select * from cron.job_run_details order by start_time desc limit 10;
-- Ta bort igen vid behov:     select cron.unschedule('dagbok-reminder-a');
--                             select cron.unschedule('dagbok-reminder-b');
