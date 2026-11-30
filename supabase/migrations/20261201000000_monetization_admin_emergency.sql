-- LIFEKEY migration 2: server-enforced limits, subscriptions lifecycle,
-- rewarded-ad ledger (AdMob SSV), admin panel, emergency info, support,
-- family improvements, new document categories.
-- Additive only: no existing user data is deleted.

-- ---------- new document categories ----------
alter table public.documents drop constraint if exists documents_category_check;
alter table public.documents add constraint documents_category_check
  check (category in ('passport','identity','driving_license','health','property','invoice','receipt','warranty','contract','insurance','travel','personal','other'));

-- ---------- admins & runtime configuration ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- no policies: only the service role / security-definer functions can read it.

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create table if not exists public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.app_config enable row level security;
create policy "everyone reads config" on public.app_config for select using (true);

insert into public.app_config (key, value) values
  ('limits', '{"free":{"documents":25,"reminders":30,"recurring_payments":15,"ai_per_day":10,"family_members":2},"premium":{"documents":1000,"reminders":1000,"recurring_payments":500,"ai_per_day":200,"family_members":6}}'),
  ('rewards', '{"ai":3,"docs":2,"max_ads_per_day":5,"max_doc_bonus":20}'),
  ('ads', '{"banner":true,"interstitial":true,"rewarded":true,"interstitial_every_actions":4,"interstitial_cooldown_sec":180}'),
  ('plans', '{"monthly":{"product_id":"lifekey_premium_monthly","enabled":true},"annual":{"product_id":"lifekey_premium_annual","enabled":true},"family":{"product_id":"lifekey_family_annual","enabled":true}}')
on conflict (key) do nothing;

create or replace function public.cfg(k text) returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.app_config where key = k
$$;

-- ---------- subscriptions lifecycle ----------
alter table public.subscriptions drop constraint if exists subscriptions_platform_check;
alter table public.subscriptions add constraint subscriptions_platform_check check (platform in ('ios','android','web'));
alter table public.subscriptions add column if not exists product_id text;
alter table public.subscriptions add column if not exists auto_renewing boolean;
alter table public.subscriptions add column if not exists purchase_token text;
alter table public.subscriptions add column if not exists cancelled_at timestamptz;
alter table public.subscriptions add column if not exists created_at timestamptz not null default now();
create unique index if not exists subscriptions_token_unique on public.subscriptions(purchase_token) where purchase_token is not null;

create table if not exists public.subscription_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  platform text not null,
  event text not null,          -- purchased | renewed | cancelled | expired | restored | refunded | verify_failed
  product_id text,
  amount_micros bigint,         -- price reported by the store (for revenue reports)
  currency text,
  raw jsonb,
  created_at timestamptz not null default now()
);
create index if not exists subscription_events_created_idx on public.subscription_events(created_at desc);
alter table public.subscription_events enable row level security;

create or replace function public.is_premium(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.subscriptions where user_id = uid and status in ('active','grace') and current_period_end > now())
$$;

-- ---------- rewarded ads (credited only by the AdMob SSV edge function) ----------
create table if not exists public.reward_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_type text not null check (reward_type in ('ai','docs')),
  amount int not null check (amount > 0),
  transaction_id text not null unique,   -- AdMob transaction id → idempotent
  ad_unit text,
  created_at timestamptz not null default now()
);
create index if not exists reward_ledger_user_idx on public.reward_ledger(user_id, created_at);
alter table public.reward_ledger enable row level security;
create policy "read own rewards" on public.reward_ledger for select using (user_id = auth.uid());

create or replace function public.rewards_for(uid uuid) returns table (ai_today int, doc_bonus int, ads_today int)
language sql stable security definer set search_path = public as $$
  select
    coalesce(sum(amount) filter (where reward_type = 'ai' and created_at >= date_trunc('day', now())), 0)::int,
    least(coalesce(sum(amount) filter (where reward_type = 'docs'), 0), coalesce((public.cfg('rewards')->>'max_doc_bonus')::int, 20))::int,
    count(*) filter (where created_at >= date_trunc('day', now()))::int
  from public.reward_ledger where user_id = uid
$$;
create or replace function public.my_rewards() returns table (ai_today int, doc_bonus int, ads_today int)
language sql stable security definer set search_path = public as $$ select * from public.rewards_for(auth.uid()) $$;

-- ---------- server-side usage limits ----------
create or replace function public.effective_limit(uid uuid, kind text) returns int language plpgsql stable security definer set search_path = public as $$
declare tier text := case when public.is_premium(uid) then 'premium' else 'free' end; base int; bonus int := 0;
begin
  base := coalesce((public.cfg('limits')->tier->>kind)::int, 0);
  if tier = 'free' and kind = 'documents' then select doc_bonus into bonus from public.rewards_for(uid); end if;
  if tier = 'free' and kind = 'ai_per_day' then select ai_today into bonus from public.rewards_for(uid); end if;
  return base + coalesce(bonus, 0);
end $$;

create or replace function public.enforce_record_limit() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; lim int; kind text := tg_table_name;
begin
  if kind = 'reminders' then
    select count(*) into n from public.reminders where user_id = new.user_id and not done;
  else
    execute format('select count(*) from public.%I where user_id = $1', kind) into n using new.user_id;
  end if;
  lim := public.effective_limit(new.user_id, kind);
  if n >= lim then raise exception 'limit_reached:%:%', kind, lim using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists limit_documents on public.documents;
create trigger limit_documents before insert on public.documents for each row execute function public.enforce_record_limit();
drop trigger if exists limit_reminders on public.reminders;
create trigger limit_reminders before insert on public.reminders for each row execute function public.enforce_record_limit();
drop trigger if exists limit_payments on public.recurring_payments;
create trigger limit_payments before insert on public.recurring_payments for each row execute function public.enforce_record_limit();

create or replace function public.ai_remaining() returns int language sql stable security definer set search_path = public as $$
  select greatest(0, public.effective_limit(auth.uid(), 'ai_per_day') - (select count(*)::int from public.ai_usage where user_id = auth.uid() and created_at >= date_trunc('day', now())))
$$;

-- ---------- ad analytics (aggregate counts only, no personal data) ----------
create table if not exists public.ad_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  event text not null check (event in ('banner_impression','interstitial_shown','rewarded_started','rewarded_completed')),
  placement text,
  created_at timestamptz not null default now()
);
create index if not exists ad_events_created_idx on public.ad_events(created_at);
alter table public.ad_events enable row level security;
create policy "insert own ad events" on public.ad_events for insert with check (user_id = auth.uid());

-- ---------- client error reports (no personal data) ----------
create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  message text not null check (char_length(message) <= 500),
  screen text, app_version text, platform text,
  created_at timestamptz not null default now()
);
alter table public.app_errors enable row level security;
create policy "insert own errors" on public.app_errors for insert with check (user_id = auth.uid());

-- ---------- support tickets ----------
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 150),
  message text not null check (char_length(message) between 1 and 4000),
  status text not null default 'open' check (status in ('open','in_progress','closed')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
create policy "own tickets read" on public.support_tickets for select using (user_id = auth.uid());
create policy "own tickets create" on public.support_tickets for insert with check (user_id = auth.uid() and status = 'open' and admin_reply is null);

-- ---------- emergency information ----------
create table if not exists public.emergency_info (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}',     -- contacts, blood type, allergies, medications, conditions, notes
  share_with_family boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.emergency_info enable row level security;
create policy "own emergency" on public.emergency_info for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "family reads shared emergency" on public.emergency_info for select using (share_with_family and public.same_family(user_id));

-- ---------- family improvements ----------
create or replace function public.delete_family_group(p_group_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from family_groups where id = p_group_id and owner_id = auth.uid();
  if not found then raise exception 'not_allowed'; end if;
  -- shares disappear by cascade; documents themselves stay with their owners.
end $$;
revoke all on function public.delete_family_group from public, anon;
grant execute on function public.delete_family_group to authenticated;

-- In-app notifications for family task activity (delivered to the other members).
create or replace function public.notify_family_task() returns trigger language plpgsql security definer set search_path = public as $$
declare actor text;
begin
  select coalesce(full_name, 'LIFEKEY') into actor from profiles where id = auth.uid();
  if tg_op = 'INSERT' then
    insert into notifications (user_id, title, body, link)
      select m.user_id, new.title, coalesce(actor, '') || ' · +', '/family' from family_members m
      where m.group_id = new.group_id and m.status = 'accepted' and m.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000');
  elsif tg_op = 'UPDATE' and new.done and not old.done then
    insert into notifications (user_id, title, body, link)
      select m.user_id, new.title, coalesce(actor, '') || ' · ✓', '/family' from family_members m
      where m.group_id = new.group_id and m.status = 'accepted' and m.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000');
  end if;
  return new;
end $$;
drop trigger if exists family_task_notify on public.family_tasks;
create trigger family_task_notify after insert or update on public.family_tasks for each row execute function public.notify_family_task();

-- Explicit per-document sharing is the only way family can read a document
-- (owners/admins of the group get no extra access to personal files).
drop policy if exists "family reads shared documents" on public.documents;
create policy "family reads shared documents" on public.documents for select using (
  public.same_family(user_id) and (shared_with_family or exists (select 1 from public.document_shares s where s.document_id = documents.id and s.group_id = public.my_family_group()))
);
-- Shared document files: family members may read the object of an explicitly shared document.
create policy "family reads shared files" on storage.objects for select using (
  bucket_id = 'documents' and exists (
    select 1 from public.documents d
    where d.storage_path = objects.name and d.shared_with_family and public.same_family(d.user_id)
  )
);

-- ---------- admin panel RPCs (authorisation checked server-side) ----------
create or replace function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = public, storage as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'dau', (select count(distinct user_id) from user_activity where created_at >= now() - interval '1 day'),
    'mau', (select count(distinct user_id) from user_activity where created_at >= now() - interval '30 days'),
    'premium_users', (select count(*) from subscriptions where status in ('active','grace') and current_period_end > now()),
    'free_users', (select count(*) from auth.users u where not public.is_premium(u.id)),
    'subs_by_plan', (select coalesce(jsonb_object_agg(plan, n), '{}') from (select plan, count(*) n from subscriptions where status in ('active','grace') and current_period_end > now() group by plan) x),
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

create or replace function public.admin_set_config(p_key text, p_value jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_key not in ('limits','rewards','ads','plans') then raise exception 'unknown_key'; end if;
  update app_config set value = p_value, updated_at = now(), updated_by = auth.uid() where key = p_key;
end $$;

create or replace function public.admin_tickets() returns setof public.support_tickets language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  return query select * from support_tickets order by (status = 'closed'), created_at desc limit 200;
end $$;

create or replace function public.admin_update_ticket(p_id uuid, p_status text, p_reply text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update support_tickets set status = p_status, admin_reply = p_reply, updated_at = now() where id = p_id;
end $$;

revoke all on function public.admin_stats, public.admin_set_config, public.admin_tickets, public.admin_update_ticket from public, anon;
grant execute on function public.admin_stats, public.admin_set_config, public.admin_tickets, public.admin_update_ticket, public.is_admin, public.my_rewards, public.ai_remaining to authenticated;
revoke execute on function public.rewards_for, public.effective_limit, public.is_premium from anon;

-- Make yourself admin (run once in the SQL editor with your user id):
--   insert into public.admins (user_id) values ('<your-auth-user-uuid>');
