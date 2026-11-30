-- Keep the Vercel functions of protokolle.studio-sidefin.ch warm.
--
-- After a few idle minutes Vercel shuts the function instances down, and the
-- next open of the app (typically the PWA on a phone) pays a cold start of
-- 1–2 s. This job pings the app pages and the start-up API routes every
-- 4 minutes. The requests carry no session: the pages answer with a redirect
-- to /login (src/proxy.js lets `x-warmup: 1` through to them), the API routes
-- with 400/401 — enough to load the function and its route modules.
select cron.schedule(
  'protokolle-keep-warm',
  '*/4 * * * *',
  $$
  select net.http_get(
    url := 'https://protokolle.studio-sidefin.ch' || path,
    headers := '{"x-warmup": "1"}'::jsonb,
    timeout_milliseconds := 10000
  )
  from unnest(array[
    '/',
    '/booking',
    '/api/changelog',
    '/api/entries',
    '/api/booking'
  ]) as path;
  $$
);
