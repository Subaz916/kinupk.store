-- =========================================================================
-- KINU STORE - ROW LEVEL SECURITY POLICIES
-- Run AFTER 001_schema.sql.
-- Admin panel uses the anon key with a client-side password gate, so anon
-- is allowed to read/write business tables. Tighten this before production:
-- move admin auth to Supabase Auth and restrict writes to authenticated role.
-- =========================================================================

-- STORE STATE (snapshot row) ---------------------------------------------
alter table public.store_state enable row level security;
drop policy if exists store_state_all on public.store_state;
create policy store_state_all on public.store_state
  for all to anon, authenticated using (true) with check (true);

-- SITE CONFIG ------------------------------------------------------------
alter table public.site_config enable row level security;
drop policy if exists site_config_all on public.site_config;
create policy site_config_all on public.site_config
  for all to anon, authenticated using (true) with check (true);

-- PRODUCTS ----------------------------------------------------------------
alter table public.products enable row level security;
drop policy if exists products_all on public.products;
create policy products_all on public.products
  for all to anon, authenticated using (true) with check (true);

-- ORDERS -----------------------------------------------------------------
alter table public.orders enable row level security;
drop policy if exists orders_all on public.orders;
create policy orders_all on public.orders
  for all to anon, authenticated using (true) with check (true);

-- REVIEWS ----------------------------------------------------------------
alter table public.reviews enable row level security;
drop policy if exists reviews_all on public.reviews;
create policy reviews_all on public.reviews
  for all to anon, authenticated using (true) with check (true);

-- BULK INQUIRIES ---------------------------------------------------------
alter table public.bulk_inquiries enable row level security;
drop policy if exists bulk_all on public.bulk_inquiries;
create policy bulk_all on public.bulk_inquiries
  for all to anon, authenticated using (true) with check (true);

-- COMPLAINTS -------------------------------------------------------------
alter table public.complaints enable row level security;
drop policy if exists complaints_all on public.complaints;
create policy complaints_all on public.complaints
  for all to anon, authenticated using (true) with check (true);

-- SLIDES -----------------------------------------------------------------
alter table public.slides enable row level security;
drop policy if exists slides_all on public.slides;
create policy slides_all on public.slides
  for all to anon, authenticated using (true) with check (true);

-- CATEGORIES -------------------------------------------------------------
alter table public.categories enable row level security;
drop policy if exists categories_all on public.categories;
create policy categories_all on public.categories
  for all to anon, authenticated using (true) with check (true);

-- VISITOR LOGS -----------------------------------------------------------
alter table public.visitor_logs enable row level security;
drop policy if exists visitor_logs_insert on public.visitor_logs;
create policy visitor_logs_insert on public.visitor_logs
  for insert to anon, authenticated with check (true);
drop policy if exists visitor_logs_select on public.visitor_logs;
create policy visitor_logs_select on public.visitor_logs
  for select to anon, authenticated using (true);

-- ADMIN ACTIVITY ---------------------------------------------------------
alter table public.admin_activity enable row level security;
drop policy if exists activity_all on public.admin_activity;
create policy activity_all on public.admin_activity
  for all to anon, authenticated using (true) with check (true);

-- DEVICE STATE -----------------------------------------------------------
alter table public.device_state enable row level security;
drop policy if exists device_state_all on public.device_state;
create policy device_state_all on public.device_state
  for all to anon, authenticated using (true) with check (true);

-- ORDER SEQUENCES --------------------------------------------------------
alter table public.order_sequences enable row level security;
drop policy if exists order_sequences_all on public.order_sequences;
create policy order_sequences_all on public.order_sequences
  for all to anon, authenticated using (true) with check (true);

-- REALTIME (optional: enable in Dashboard -> Database -> Replication) ----
-- alter publication supabase_realtime add table public.orders;
-- alter publication supabase_realtime add table public.visitor_logs;
