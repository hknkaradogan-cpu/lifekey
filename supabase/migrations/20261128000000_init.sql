-- LIFEKEY initial schema. Every table is protected by Row Level Security:
-- a user can only ever read or write their own rows (plus rows a family
-- member explicitly shared). Run with `supabase db push`.

create extension if not exists pgcrypto;

-- ---------- helpers ----------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email) values (new.id, new.raw_user_meta_data->>'full_name', new.email);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

-- ---------- user_preferences ----------
create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  language text not null default 'en' check (language in ('en','tr','de','ar')),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  notifications_enabled boolean not null default true,
  default_reminder_days int[] not null default '{30,7,1}',
  ai_consent boolean not null default false,
  ai_consent_at timestamptz,
  updated_at timestamptz not null default now()
);

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- documents ----------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  category text not null check (category in ('passport','identity','driving_license','invoice','receipt','warranty','contract','insurance','travel','other')),
  file_uri text,               -- device-local cache path (not a URL)
  storage_path text,           -- path inside the private "documents" bucket
  mime_type text,
  ocr_text text check (char_length(ocr_text) <= 20000),
  issue_date date, expiry_date date, purchase_date date, warranty_until date,
  amount numeric(14,2) check (amount is null or amount >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  merchant text, notes text,
  shared_with_family boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_user_idx on public.documents(user_id, created_at desc);
create index documents_expiry_idx on public.documents(user_id, expiry_date) where expiry_date is not null;

-- Extra key/value metadata extracted from documents (reserved for advanced analysis).
create table public.document_metadata (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null, value text, confirmed_by_user boolean not null default false,
  created_at timestamptz not null default now()
);
create index document_metadata_doc_idx on public.document_metadata(document_id);

-- ---------- reminders ----------
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null check (kind in ('document','warranty','payment','subscription','insurance','appointment','task','custom')),
  due_at timestamptz not null,
  remind_days_before int[] not null default '{30,7,1}',
  source_type text check (source_type in ('document','payment','trip')),
  source_id uuid,
  done boolean not null default false,
  notification_ids text[] not null default '{}',
  shared_with_family boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reminders_user_due_idx on public.reminders(user_id, due_at);
-- Prevents duplicate auto-reminders for the same record.
create unique index reminders_linked_unique on public.reminders(user_id, source_type, source_id, kind) where source_id is not null;

-- ---------- money ----------
create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  interval text not null check (interval in ('weekly','monthly','quarterly','yearly')),
  next_due date not null,
  category text not null default 'bill',
  is_subscription boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recurring_payments_user_idx on public.recurring_payments(user_id, next_due);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  category text not null check (category in ('food','transport','housing','bills','shopping','health','entertainment','travel','education','other')),
  spent_on date not null,
  payment_id uuid references public.recurring_payments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_user_date_idx on public.expenses(user_id, spent_on desc);

-- ---------- travel ----------
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  destination text not null check (char_length(destination) between 1 and 120),
  depart_date date not null,
  return_date date check (return_date is null or return_date >= depart_date),
  passport_doc_id uuid references public.documents(id) on delete set null,
  insurance_doc_id uuid references public.documents(id) on delete set null,
  visa_doc_id uuid references public.documents(id) on delete set null,
  requirements_source_url text check (requirements_source_url is null or requirements_source_url ~ '^https://'),
  requirements_verified_on date,
  checklist jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trips_user_idx on public.trips(user_id, depart_date);

-- ---------- premium (written only by the server after store verification) ----------
create table public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan in ('monthly','annual','family')),
  platform text not null check (platform in ('ios','android')),
  status text not null check (status in ('active','expired','cancelled','grace')),
  current_period_end timestamptz not null,
  original_transaction_id text,
  updated_at timestamptz not null default now()
);

-- ---------- family ----------
create table public.family_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.family_groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  invite_email text not null,
  display_name text,
  role text not null default 'member' check (role in ('owner','admin','member','child')),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  unique (group_id, invite_email)
);
create unique index family_one_group_per_user on public.family_members(user_id) where status = 'accepted';
create table public.family_tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.family_groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  assigned_to uuid references auth.users(id) on delete set null,
  due_on date,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Explicit per-document shares (in addition to the shared_with_family flag).
create table public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid not null references public.family_groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (document_id, group_id)
);

-- ---------- notifications, AI usage, activity ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, body text not null default '', read boolean not null default false, link text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('chat','extract')),
  tokens int,
  created_at timestamptz not null default now()
);
create index ai_usage_user_day_idx on public.ai_usage(user_id, created_at);

create table public.user_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('created','updated','deleted','completed','exported','signed_in')),
  entity text not null, label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index user_activity_user_idx on public.user_activity(user_id, created_at desc);

-- ---------- updated_at triggers ----------
do $$ declare t text; begin
  foreach t in array array['profiles','user_preferences','documents','reminders','recurring_payments','expenses','trips','family_tasks','notifications','user_activity'] loop
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- Row Level Security ----------
create or replace function public.my_family_group() returns uuid language sql stable security definer set search_path = public as $$
  select group_id from public.family_members where user_id = auth.uid() and status = 'accepted' limit 1
$$;
create or replace function public.same_family(other uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.family_members a join public.family_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and a.status = 'accepted' and b.user_id = other and b.status = 'accepted')
$$;

alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for select using (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

alter table public.user_preferences enable row level security;
create policy "own prefs" on public.user_preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$ declare t text; begin
  foreach t in array array['documents','document_metadata','reminders','recurring_payments','expenses','trips','notifications','user_activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Family can read (never modify) rows a member explicitly shared.
create policy "family reads shared documents" on public.documents for select using (shared_with_family and public.same_family(user_id));
create policy "family reads shared reminders" on public.reminders for select using (shared_with_family and public.same_family(user_id));

alter table public.subscriptions enable row level security;
create policy "read own subscription" on public.subscriptions for select using (user_id = auth.uid());
-- no insert/update policy: only the service role (verify-purchase function) writes here.

alter table public.ai_usage enable row level security;
create policy "read own ai usage" on public.ai_usage for select using (user_id = auth.uid());

alter table public.family_groups enable row level security;
create policy "members read group" on public.family_groups for select using (id = public.my_family_group() or exists (select 1 from public.family_members m where m.group_id = id and lower(m.invite_email) = lower(auth.jwt()->>'email') and m.status = 'pending'));

alter table public.family_members enable row level security;
create policy "members read members" on public.family_members for select using (group_id = public.my_family_group() or lower(invite_email) = lower(auth.jwt()->>'email'));

alter table public.family_tasks enable row level security;
create policy "members manage tasks" on public.family_tasks for all using (group_id = public.my_family_group()) with check (group_id = public.my_family_group());

alter table public.document_shares enable row level security;
create policy "owner manages shares" on public.document_shares for all using (owner_id = auth.uid()) with check (owner_id = auth.uid() and group_id = public.my_family_group());
create policy "family reads shares" on public.document_shares for select using (group_id = public.my_family_group());

-- ---------- family RPCs (validated server-side) ----------
create or replace function public.create_family_group(p_name text) returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if public.my_family_group() is not null then raise exception 'already_in_group'; end if;
  insert into family_groups (name, owner_id) values (trim(p_name), auth.uid()) returning id into gid;
  insert into family_members (group_id, user_id, invite_email, display_name, role, status)
    values (gid, auth.uid(), lower(auth.jwt()->>'email'), (select full_name from profiles where id = auth.uid()), 'owner', 'accepted');
  return gid;
end $$;

create or replace function public.invite_family_member(p_group_id uuid, p_email text, p_role text) returns void language plpgsql security definer set search_path = public as $$
declare my_role text; member_count int; limit_n int;
begin
  select role into my_role from family_members where group_id = p_group_id and user_id = auth.uid() and status = 'accepted';
  if my_role not in ('owner','admin') then raise exception 'not_allowed'; end if;
  if p_role not in ('admin','member','child') then raise exception 'invalid_role'; end if;
  select count(*) into member_count from family_members where group_id = p_group_id and status <> 'declined';
  limit_n := case when exists (select 1 from subscriptions s join family_groups g on g.owner_id = s.user_id where g.id = p_group_id and s.status = 'active' and s.current_period_end > now()) then 6 else 2 end;
  if member_count >= limit_n then raise exception 'member_limit'; end if;
  insert into family_members (group_id, invite_email, role, status) values (p_group_id, lower(trim(p_email)), p_role, 'pending')
    on conflict (group_id, invite_email) do update set status = 'pending', role = excluded.role;
end $$;

create or replace function public.respond_family_invite(p_member_id uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_accept and public.my_family_group() is not null then raise exception 'already_in_group'; end if;
  update family_members set status = case when p_accept then 'accepted' else 'declined' end,
    user_id = case when p_accept then auth.uid() else null end,
    display_name = (select full_name from profiles where id = auth.uid())
  where id = p_member_id and lower(invite_email) = lower(auth.jwt()->>'email') and status = 'pending';
  if not found then raise exception 'invite_not_found'; end if;
end $$;

create or replace function public.set_family_role(p_member_id uuid, p_role text) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_role not in ('admin','member','child') then raise exception 'invalid_role'; end if;
  update family_members m set role = p_role where m.id = p_member_id and m.role <> 'owner'
    and exists (select 1 from family_members me where me.group_id = m.group_id and me.user_id = auth.uid() and me.role in ('owner','admin') and me.status = 'accepted');
  if not found then raise exception 'not_allowed'; end if;
end $$;

create or replace function public.remove_family_member(p_member_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from family_members m where m.id = p_member_id and m.role <> 'owner' and (
    m.user_id = auth.uid() or
    exists (select 1 from family_members me where me.group_id = m.group_id and me.user_id = auth.uid() and me.role in ('owner','admin') and me.status = 'accepted'));
  if not found then raise exception 'not_allowed'; end if;
end $$;

revoke all on function public.create_family_group, public.invite_family_member, public.respond_family_invite, public.set_family_role, public.remove_family_member from public, anon;
grant execute on function public.create_family_group, public.invite_family_member, public.respond_family_invite, public.set_family_role, public.remove_family_member to authenticated;

-- ---------- private storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 15728640, array['image/jpeg','image/png','image/heic','application/pdf'])
on conflict (id) do nothing;

create policy "own files read" on storage.objects for select using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files insert" on storage.objects for insert with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files update" on storage.objects for update using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files delete" on storage.objects for delete using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
