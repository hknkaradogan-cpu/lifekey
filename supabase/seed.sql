-- DEVELOPMENT ONLY seed data. Never run against production.
-- Usage: create a test user in the Supabase dashboard, then:
--   select set_config('seed.user_id', '<test-user-uuid>', false);
--   \i supabase/seed.sql
do $$
declare uid uuid := current_setting('seed.user_id')::uuid;
begin
  insert into public.documents (user_id, title, category, expiry_date) values
    (uid, 'Passport (TEST)', 'passport', current_date + 60),
    (uid, 'Laptop warranty (TEST)', 'warranty', null);
  update public.documents set warranty_until = current_date + 30, merchant = 'Test Store', amount = 1299, currency = 'EUR'
    where user_id = uid and title = 'Laptop warranty (TEST)';
  insert into public.recurring_payments (user_id, name, amount, currency, interval, next_due, is_subscription) values
    (uid, 'Streaming (TEST)', 15.99, 'USD', 'monthly', current_date + 3, true),
    (uid, 'Internet (TEST)', 59.99, 'USD', 'monthly', current_date + 9, false);
  insert into public.trips (user_id, destination, depart_date, return_date) values (uid, 'Berlin (TEST)', current_date + 12, current_date + 18);
end $$;
