-- 053 the admin's AI switches and daily limit actually take effect.
--
-- THE GAP. The portal's AI health page writes settings.ai (admin_update_ai_feature, 025): one boolean
-- per feature plus daily_request_limit (default 5000). Nothing read them. studia-api, the app and
-- reserve_ai_request (035) all ignored settings.ai, so switching "AI chat" off changed a toggle on
-- the page while every phone kept chatting, and the "daily quota" bar could pass 100% with nothing
-- stopping it. An admin who turned a feature off believed it was off.
--
-- THE FIX. reserve_ai_request is the one door every AI call already goes through before the
-- provider is called (studia-api/src/lib/ai-guard.ts), so it checks, in order:
--   1. the feature's switch: settings.ai.<feature> = false  -> 55000 (feature turned off)
--   2. the campus-wide daily limit: ai_requests since midnight Asia/Manila, counted the same way
--      admin_ai_health() shows "requests used today"           -> 54000 (daily limit reached)
--   3. the per-user hourly limit, unchanged from 035           -> 22023
-- studia-api maps 55000 / 54000 to AI_UNAVAILABLE with a readable message, which the app already
-- shows as-is. A missing key means "on", the same default admin_ai_health() reports.
--
-- CONCURRENCY. The daily count takes one campus-wide advisory lock, so a burst cannot all read the
-- same count and overshoot the limit. The lock is held only for this short transaction (a count
-- on the indexed created_at range and one insert), not while the provider answers.
--
-- EXISTING DATA. Nothing is rewritten. If an admin had already switched a feature off, it is off
-- from the moment this runs, which is what the page has been saying all along.

create or replace function private.reserve_ai_request(
  p_user_id uuid, p_feature public.ai_feature, p_limit int,
  p_source_type public.ai_source_type default null, p_source_id text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_ai    jsonb;
  v_daily int;
  v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila';
  v_used  int;
  v_id    text;
begin
  select coalesce(data, '{}'::jsonb) into v_ai from public.settings where section = 'ai';
  v_ai := coalesce(v_ai, '{}'::jsonb);

  -- 1. switched off by the admin
  if (v_ai ->> p_feature::text) = 'false' then
    raise exception 'ai feature turned off' using errcode = '55000';
  end if;

  -- 2. campus-wide daily limit (one decision at a time for the whole campus)
  v_daily := coalesce((v_ai ->> 'daily_request_limit')::int, 5000);
  perform pg_advisory_xact_lock(hashtext('studia.ai:daily'));
  if (select count(*) from public.ai_requests where created_at >= v_today) >= v_daily then
    raise exception 'ai daily limit reached' using errcode = '54000';
  end if;

  -- 3. per-user hourly limit (035): one decision at a time per user+feature
  perform pg_advisory_xact_lock(hashtext('studia.ai:' || p_user_id::text || ':' || p_feature::text));

  select count(*) into v_used
    from public.ai_requests
   where user_id = p_user_id and feature = p_feature and created_at > now() - interval '1 hour';

  if v_used >= p_limit then
    raise exception 'ai quota reached' using errcode = '22023';
  end if;

  -- Inserted as 'ok' and corrected on failure (035): a reservation must count for the next caller
  -- immediately, and 'ok' is the only status that does not page the admins.
  insert into public.ai_requests (user_id, feature, status, source_type, source_id)
  values (p_user_id, p_feature, 'ok', p_source_type, p_source_id)
  returning id into v_id;
  return v_id;
end $$;

revoke execute on function private.reserve_ai_request(uuid, public.ai_feature, int, public.ai_source_type, text)
  from public, anon, authenticated;

-- The day's count scans ai_requests by created_at alone; the existing indexes lead with feature or
-- user_id.
create index if not exists ix_ai_created on public.ai_requests (created_at);
