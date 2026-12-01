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
