-- LIFEKEY database security tests (run by scripts/db-test.sh).
-- Each block acts as a real signed-in user via the "authenticated" role and
-- JWT claims, exactly like PostgREST does in Supabase.
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t;
create function t.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  if cond then raise notice 'PASS  %', name; else raise exception 'FAIL  %', name; end if;
end $$;
-- Runs SQL that MUST fail (e.g. blocked by RLS) and reports.
create function t.must_fail(sql text, name text) returns void language plpgsql as $$
declare failed boolean := false;
begin
  begin execute sql; exception when others then failed := true; end;
  perform t.ok(failed, name);
end $$;
grant usage on schema t to authenticated;
grant execute on all functions in schema t to authenticated;

-- Users (created like Supabase Auth does; trigger creates profile + prefs)
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@test.dev', '{"full_name":"Alice"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob@test.dev', '{"full_name":"Bob"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'eve@test.dev', '{"full_name":"Eve"}');
select t.ok((select count(*) from public.profiles) = 3, 'signup trigger creates profiles');
select t.ok((select count(*) from public.user_preferences where ai_consent = false) = 3, 'AI consent is OFF by default');

-- ===== Alice adds a private document and file =====
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"alice@test.dev"}', false);
set role authenticated;
insert into public.documents (id, user_id, title, category, storage_path, expiry_date)
  values ('d0000000-0000-0000-0000-00000000000a', auth.uid(), 'Alice passport', 'passport', 'aaaaaaaa-0000-0000-0000-000000000001/d0000000-0000-0000-0000-00000000000a.jpg', current_date + 60);
insert into storage.objects (bucket_id, name, metadata) values ('documents', 'aaaaaaaa-0000-0000-0000-000000000001/d0000000-0000-0000-0000-00000000000a.jpg', '{"size": 2048}');
select t.ok((select count(*) from public.documents) = 1, 'owner can read own document');
select t.must_fail($$insert into storage.objects (bucket_id, name) values ('documents', 'bbbbbbbb-0000-0000-0000-000000000002/x.jpg')$$, 'cannot upload into another user''s folder');
select t.must_fail($$insert into public.documents (user_id, title, category) values ('bbbbbbbb-0000-0000-0000-000000000002', 'forged', 'other')$$, 'cannot create a document owned by someone else');
reset role;

-- ===== Eve (stranger) tries to reach Alice's data =====
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003","email":"eve@test.dev"}', false);
set role authenticated;
select t.ok((select count(*) from public.documents) = 0, 'stranger sees none of Alice''s documents');
select t.ok((select count(*) from storage.objects where bucket_id = 'documents') = 0, 'stranger cannot read Alice''s file object');
update public.documents set title = 'hacked' where id = 'd0000000-0000-0000-0000-00000000000a';
delete from public.documents where id = 'd0000000-0000-0000-0000-00000000000a';
reset role;
select t.ok((select title from public.documents where id = 'd0000000-0000-0000-0000-00000000000a') = 'Alice passport', 'stranger update/delete has no effect');
set role authenticated;
select t.must_fail($$insert into public.subscriptions (user_id, plan, platform, status, current_period_end) values (auth.uid(), 'annual', 'android', 'active', now() + interval '1 year')$$, 'client cannot grant itself Premium');
select t.must_fail($$insert into public.reward_ledger (user_id, reward_type, amount, transaction_id) values (auth.uid(), 'ai', 100, 'fake')$$, 'client cannot grant itself ad rewards');
select t.must_fail($$select public.admin_stats()$$, 'non-admin cannot open admin stats');
select t.must_fail($$select public.admin_set_config('limits', '{}'::jsonb)$$, 'non-admin cannot change limits');
select t.must_fail($$insert into public.admins (user_id) values (auth.uid())$$, 'user cannot make themselves admin');
select t.ok((select count(*) from public.profiles) = 1, 'user sees only own profile');
reset role;

-- ===== Family: Alice creates a group and invites Bob =====
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"alice@test.dev"}', false);
set role authenticated;
select public.create_family_group('Test family');
select public.invite_family_member((select id from public.family_groups limit 1), 'bob@test.dev', 'admin');
reset role;

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","email":"bob@test.dev"}', false);
set role authenticated;
select t.ok((select count(*) from public.family_members where status = 'pending' and invite_email = 'bob@test.dev') = 1, 'invitee sees the pending invitation');
select public.respond_family_invite((select id from public.family_members where invite_email = 'bob@test.dev'), true);
select t.ok((select count(*) from public.documents) = 0, 'family ADMIN still cannot see unshared personal documents');
select t.ok((select count(*) from storage.objects) = 0, 'family member cannot read unshared files');
select t.must_fail($$select public.delete_family_group((select id from public.family_groups limit 1))$$, 'non-owner cannot delete the family group');
insert into public.family_tasks (group_id, user_id, title) values (public.my_family_group(), auth.uid(), 'Buy milk');
reset role;

select t.ok((select count(*) from public.notifications where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' and title = 'Buy milk') = 1, 'family task notifies the other member');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"alice@test.dev"}', false);
set role authenticated;
update public.documents set shared_with_family = true where id = 'd0000000-0000-0000-0000-00000000000a';
reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","email":"bob@test.dev"}', false);
set role authenticated;
select t.ok((select count(*) from public.documents) = 1, 'explicitly shared document becomes visible to family');
select t.ok((select count(*) from storage.objects) = 1, 'explicitly shared file becomes readable by family');
update public.documents set title = 'changed by bob' where id = 'd0000000-0000-0000-0000-00000000000a';
reset role;
select t.ok((select title from public.documents where id = 'd0000000-0000-0000-0000-00000000000a') = 'Alice passport', 'family can read but never modify a shared document');
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003","email":"eve@test.dev"}', false);
set role authenticated;
select t.ok((select count(*) from public.documents) = 0, 'stranger still cannot see the family-shared document');
reset role;

-- ===== Server-side limits & rewards =====
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003","email":"eve@test.dev"}', false);
set role authenticated;
insert into public.documents (user_id, title, category) select auth.uid(), 'doc ' || g, 'other' from generate_series(1, 25) g;
select t.must_fail($$insert into public.documents (user_id, title, category) values (auth.uid(), 'doc 26', 'other')$$, 'free user blocked at document limit (server-side)');
-- The app saves edits with an upsert (INSERT ... ON CONFLICT DO UPDATE); editing must still work at the limit.
do $$ declare d uuid; begin
  select id into d from public.documents where user_id = auth.uid() limit 1;
  insert into public.documents (id, user_id, title, category) values (d, auth.uid(), 'renamed at limit', 'other')
    on conflict (id) do update set title = excluded.title;
end $$;
select t.ok((select count(*) from public.documents where title = 'renamed at limit') = 1, 'editing a record at the limit still works (upsert)');
-- Users must not be able to probe other users' plan or reward state.
select t.must_fail($$select public.is_premium('aaaaaaaa-0000-0000-0000-000000000001')$$, 'cannot check another user''s Premium status');
select t.must_fail($$select * from public.rewards_for('aaaaaaaa-0000-0000-0000-000000000001')$$, 'cannot read another user''s reward balance');
select t.must_fail($$select public.effective_limit('aaaaaaaa-0000-0000-0000-000000000001', 'documents')$$, 'cannot read another user''s limits');
reset role;
-- AdMob SSV function (service role) credits a verified reward
insert into public.reward_ledger (user_id, reward_type, amount, transaction_id) values ('cccccccc-0000-0000-0000-000000000003', 'docs', 2, 'admob-tx-1');
select t.must_fail($$insert into public.reward_ledger (user_id, reward_type, amount, transaction_id) values ('cccccccc-0000-0000-0000-000000000003', 'docs', 2, 'admob-tx-1')$$, 'same AdMob transaction cannot be credited twice');
set role authenticated;
select t.ok((select doc_bonus from public.my_rewards()) = 2, 'verified reward visible to the user');
insert into public.documents (user_id, title, category) values (auth.uid(), 'doc 26', 'other');
select t.ok((select count(*) from public.documents where user_id = auth.uid()) = 26, 'rewarded document slot can be used');
select t.ok(public.ai_remaining() = 10, 'AI allowance is computed on the server (free = 10/day)');
reset role;
insert into public.reward_ledger (user_id, reward_type, amount, transaction_id) values ('cccccccc-0000-0000-0000-000000000003', 'ai', 3, 'admob-tx-2');
set role authenticated;
select t.ok(public.ai_remaining() = 13, 'rewarded ad adds AI questions for today');
reset role;
-- Premium (written by verify-purchase with the service role) lifts limits
insert into public.subscriptions (user_id, plan, platform, status, current_period_end) values ('cccccccc-0000-0000-0000-000000000003', 'annual', 'android', 'active', now() + interval '1 year');
set role authenticated;
select t.ok(public.ai_remaining() = 200, 'Premium raises the AI limit');
insert into public.documents (user_id, title, category) values (auth.uid(), 'doc 27', 'other');
select t.ok(true, 'Premium user can exceed the free document limit');
reset role;
update public.subscriptions set status = 'cancelled' where user_id = 'cccccccc-0000-0000-0000-000000000003';
select t.ok(public.is_premium('cccccccc-0000-0000-0000-000000000003'), 'auto-renew turned off: Premium stays until the paid period ends');
update public.subscriptions set current_period_end = now() - interval '1 day' where user_id = 'cccccccc-0000-0000-0000-000000000003';
select t.ok(not public.is_premium('cccccccc-0000-0000-0000-000000000003'), 'expired subscription no longer counts as Premium');

-- ===== Admin =====
insert into public.admins (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"alice@test.dev"}', false);
set role authenticated;
select t.ok((public.admin_stats()->>'total_users')::int = 3, 'admin can read aggregated stats');
select public.admin_set_config('rewards', '{"ai":5,"docs":2,"max_ads_per_day":5,"max_doc_bonus":20}');
select t.ok((select (value->>'ai')::int from public.app_config where key = 'rewards') = 5, 'admin can change reward settings');
select t.ok((select count(*) from public.documents) = 1, 'admin role gives NO access to other users'' documents');
reset role;

-- ===== Emergency info =====
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","email":"bob@test.dev"}', false);
set role authenticated;
insert into public.emergency_info (user_id, data) values (auth.uid(), '{"blood_type":"A+"}');
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"alice@test.dev"}', false);
set role authenticated;
select t.ok((select count(*) from public.emergency_info where user_id <> auth.uid()) = 0, 'emergency info is private by default');
reset role;
update public.emergency_info set share_with_family = true where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
set role authenticated;
select t.ok((select count(*) from public.emergency_info where user_id <> auth.uid()) = 1, 'emergency info visible to family only when shared');
reset role;

-- ===== Account deletion =====
delete from auth.users where id = 'cccccccc-0000-0000-0000-000000000003';
select t.ok((select count(*) from public.documents where user_id = 'cccccccc-0000-0000-0000-000000000003') = 0, 'account deletion removes all of the user''s rows (cascade)');
select t.ok((select count(*) from public.documents where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 1, 'other users'' data is untouched by a deletion');

-- ===== Owner deletes the family group =====
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"alice@test.dev"}', false);
set role authenticated;
select public.delete_family_group(public.my_family_group());
reset role;
select t.ok((select count(*) from public.family_groups) = 0 and (select count(*) from public.documents where id = 'd0000000-0000-0000-0000-00000000000a') = 1, 'deleting the group keeps members'' own documents');
\echo ALL DATABASE TESTS PASSED
