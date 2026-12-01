-- LIFEKEY migration 3: fixes found in review. Additive, no data changes.

-- 1) Record limits must only apply to NEW rows. The app saves edits with an
--    upsert (INSERT ... ON CONFLICT DO UPDATE), which fires BEFORE INSERT
--    triggers too, so without this a free user at the limit could not edit.
create or replace function public.enforce_record_limit() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; lim int; kind text := tg_table_name; exists_already boolean;
begin
  execute format('select exists (select 1 from public.%I where id = $1)', kind) into exists_already using new.id;
  if exists_already then return new; end if;
  if kind = 'reminders' then
    select count(*) into n from public.reminders where user_id = new.user_id and not done;
  else
    execute format('select count(*) from public.%I where user_id = $1', kind) into n using new.user_id;
  end if;
  lim := public.effective_limit(new.user_id, kind);
  if n >= lim then raise exception 'limit_reached:%:%', kind, lim using errcode = 'P0001'; end if;
  return new;
end $$;

-- 2) Functions that take an arbitrary user id must not be callable by users
--    (they would reveal another user's plan, rewards or limits). They are only
--    used inside other SECURITY DEFINER functions and by the service role.
revoke all on function public.is_premium(uuid), public.rewards_for(uuid), public.effective_limit(uuid, text) from public, anon, authenticated;
grant execute on function public.is_premium(uuid), public.rewards_for(uuid), public.effective_limit(uuid, text) to service_role;

-- 3) Family file access must follow the same rule as document access:
--    readable only when the document is shared (flag or explicit share).
drop policy if exists "family reads shared files" on storage.objects;
create policy "family reads shared files" on storage.objects for select using (
  bucket_id = 'documents' and exists (
    select 1 from public.documents d
    where d.storage_path = objects.name and public.same_family(d.user_id)
      and (d.shared_with_family or exists (select 1 from public.document_shares s where s.document_id = d.id and s.group_id = public.my_family_group()))
  )
);

-- 4) One App Store / web transaction belongs to exactly one LIFEKEY account.
create unique index if not exists subscriptions_original_tx_unique
  on public.subscriptions(platform, original_transaction_id)
  where original_transaction_id is not null and original_transaction_id <> '';

-- 5) Replay protection for the external payment webhook (same payment + event once).
create unique index if not exists subscription_events_web_dedupe
  on public.subscription_events(platform, event, (raw->>'payment_id'))
  where platform = 'web' and raw ? 'payment_id';


-- 6) 'cancelled' means auto-renew was turned off: the user has still paid
--    until current_period_end, so Premium continues until then. Refunds and
--    revocations are stored as 'expired'.
create or replace function public.is_premium(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.subscriptions where user_id = uid and status in ('active','grace','cancelled') and current_period_end > now())
$$;
revoke all on function public.is_premium(uuid) from public, anon, authenticated;
grant execute on function public.is_premium(uuid) to service_role;

create or replace function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = public, storage as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'dau', (select count(distinct user_id) from user_activity where created_at >= now() - interval '1 day'),
    'mau', (select count(distinct user_id) from user_activity where created_at >= now() - interval '30 days'),
    'premium_users', (select count(*) from subscriptions where status in ('active','grace','cancelled') and current_period_end > now()),
    'free_users', (select count(*) from auth.users u where not public.is_premium(u.id)),
    'subs_by_plan', (select coalesce(jsonb_object_agg(plan, n), '{}') from (select plan, count(*) n from subscriptions where status in ('active','grace','cancelled') and current_period_end > now() group by plan) x),
    'cancellations_30d', (select count(*) from subscription_events where event in ('cancelled','refunded') and created_at >= now() - interval '30 days'),
    'revenue_30d', (select coalesce(jsonb_object_agg(currency, total), '{}') from (select currency, sum(amount_micros)/1e6 total from subscription_events where event in ('purchased','renewed') and amount_micros is not null and created_at >= now() - interval '30 days' group by currency) x),
    'ad_events_30d', (select coalesce(jsonb_object_agg(event, n), '{}') from (select event, count(*) n from ad_events where created_at >= now() - interval '30 days' group by event) x),
    'rewards_30d', (select coalesce(jsonb_object_agg(reward_type, n), '{}') from (select reward_type, count(*) n from reward_ledger where created_at >= now() - interval '30 days' group by reward_type) x),
    'ai_requests_today', (select count(*) from ai_usage where created_at >= date_trunc('day', now())),
    'ai_requests_30d', (select count(*) from ai_usage where created_at >= now() - interval '30 days'),
    'storage_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'documents'),
    'documents', (select count(*) from documents),
    'errors_7d', (select count(*) from app_errors where created_at >= now() - interval '7 days'),
    'recent_errors', (select coalesce(jsonb_agg(e), '[]') from (select message, screen, platform, app_version, created_at from app_errors order by created_at desc limit 20) e),
    'open_tickets', (select count(*) from support_tickets where status <> 'closed'),
    'config', (select jsonb_object_agg(key, value) from app_config)
  ) into r;
  return r;
end $$;
