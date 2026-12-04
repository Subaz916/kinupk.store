-- =========================================================================
-- KINU STORE - SUPABASE / POSTGRESQL SCHEMA
-- Run this file FIRST in Supabase SQL Editor.
-- Then run 002_rls_policies.sql, then 003_seed.sql.
-- =========================================================================

create extension if not exists pgcrypto;

-- -------------------------------------------------------------------------
-- 0. STORE STATE (whole client snapshot in one jsonb row)
-- -------------------------------------------------------------------------
create table if not exists public.store_state (
  id          text primary key default 'current',
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- -------------------------------------------------------------------------
-- 1. SITE CONFIG (single row: brand, banner, sections, footer, delivery)
-- -------------------------------------------------------------------------
create table if not exists public.site_config (
  id          int primary key default 1 check (id = 1),
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- -------------------------------------------------------------------------
-- 2. PRODUCTS
-- -------------------------------------------------------------------------
create table if not exists public.products (
  id          bigint primary key,
  name        text not null,
  category    text not null default '',
  base_price  numeric(12,2) not null default 0,
  in_stock    boolean not null default true,
  is_featured boolean not null default false,
  is_new      boolean not null default false,
  badge       text not null default '',
  images      jsonb not null default '[]'::jsonb,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create index if not exists idx_products_category    on public.products (category);
create index if not exists idx_products_in_stock    on public.products (in_stock);
create index if not exists idx_products_featured    on public.products (is_featured);
create index if not exists idx_products_name_search  on public.products using gin (to_tsvector('simple', name));

-- -------------------------------------------------------------------------
-- 3. ORDERS (COD orders)
-- -------------------------------------------------------------------------
create table if not exists public.orders (
  order_id      text primary key,
  customer_name text not null default '',
  phone         text not null default '',
  city          text not null default '',
  status        text not null default 'placed',
  subtotal      numeric(12,2) not null default 0,
  shipping      numeric(12,2) not null default 0,
  grand_total   numeric(12,2) not null default 0,
  item_count    int not null default 0,
  data          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists idx_orders_status    on public.orders (status);
create index if not exists idx_orders_created   on public.orders (created_at desc);
create index if not exists idx_orders_city      on public.orders (city);
create index if not exists idx_orders_total     on public.orders (grand_total desc);

-- -------------------------------------------------------------------------
-- 4. CUSTOMER REVIEWS (verified, tied to a delivered order)
-- -------------------------------------------------------------------------
create table if not exists public.reviews (
  id          bigint generated always as identity primary key,
  product_id  bigint,
  order_id    text,
  name        text not null default '',
  product     text not null default '',
  rating      int not null default 5 check (rating between 1 and 5),
  comment     text not null default '',
  date        text not null default '',
  verified    boolean not null default false,
  images      jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists idx_reviews_rating   on public.reviews (rating desc);
create index if not exists idx_reviews_product   on public.reviews (product_id);
create index if not exists idx_reviews_created   on public.reviews (created_at desc);

-- -------------------------------------------------------------------------
-- 5. BULK INQUIRIES
-- -------------------------------------------------------------------------
create table if not exists public.bulk_inquiries (
  id          text primary key,
  name        text not null default '',
  phone       text not null default '',
  email       text not null default '',
  city        text not null default '',
  message     text not null default '',
  status      text not null default 'new',
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists idx_bulk_status on public.bulk_inquiries (status);

-- -------------------------------------------------------------------------
-- 6. COMPLAINTS / SUPPORT TICKETS
-- -------------------------------------------------------------------------
create table if not exists public.complaints (
  id          text primary key,
  name        text not null default '',
  phone       text not null default '',
  order_id    text not null default '',
  category    text not null default '',
  message     text not null default '',
  status      text not null default 'open',
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists idx_complaints_status on public.complaints (status);

-- -------------------------------------------------------------------------
-- 7. SLIDER IMAGES
-- -------------------------------------------------------------------------
create table if not exists public.slides (
  id          bigint primary key,
  image       text not null default '',
  title       text not null default '',
  subtitle    text not null default '',
  cta         text not null default '',
  data        jsonb not null default '{}'::jsonb,
  sort_order  int not null default 0,
  updated_at  timestamptz not null default now()
);

create index if not exists idx_slides_sort on public.slides (sort_order);

-- -------------------------------------------------------------------------
-- 8. CATEGORIES
-- -------------------------------------------------------------------------
create table if not exists public.categories (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  label       text not null default '',
  image       text not null default '',
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- -------------------------------------------------------------------------
-- 9. VISITOR / ANALYTICS LOGS
-- -------------------------------------------------------------------------
create table if not exists public.visitor_logs (
  id          bigint generated always as identity primary key,
  event_type  text not null default 'page_view',
  page        text not null default '',
  product_id  bigint,
  country     text not null default '',
  city        text not null default '',
  device      text not null default '',
  browser     text not null default '',
  session_id  text not null default '',
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists idx_visitor_created on public.visitor_logs (created_at desc);
create index if not exists idx_visitor_session on public.visitor_logs (session_id);
create index if not exists idx_visitor_product on public.visitor_logs (product_id);

-- -------------------------------------------------------------------------
-- 10. ADMIN ACTIVITY AUDIT LOG
-- -------------------------------------------------------------------------
create table if not exists public.admin_activity (
  id          bigint generated always as identity primary key,
  actor       text not null default 'owner',
  action      text not null,
  entity      text not null default '',
  entity_id   text not null default '',
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists idx_activity_created on public.admin_activity (created_at desc);
create index if not exists idx_activity_action   on public.admin_activity (action);

-- -------------------------------------------------------------------------
-- 11. PER-DEVICE LOCAL SYNC MIRROR (offline fallback state per browser)
-- -------------------------------------------------------------------------
create table if not exists public.device_state (
  device_id   text primary key,
  state       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- -------------------------------------------------------------------------
-- AUTO-UPDATED AT TRIGGERS
-- -------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_site_config_updated on public.site_config;
create trigger trg_site_config_updated before update on public.site_config
  for each row execute function public.set_updated_at();

drop trigger if exists trg_products_updated on public.products;
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_orders_updated on public.orders;
create trigger trg_orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

drop trigger if exists trg_slides_updated on public.slides;
create trigger trg_slides_updated before update on public.slides
  for each row execute function public.set_updated_at();

drop trigger if exists trg_device_state_updated on public.device_state;
create trigger trg_device_state_updated before update on public.device_state
  for each row execute function public.set_updated_at();

drop trigger if exists trg_store_state_updated on public.store_state;
create trigger trg_store_state_updated before update on public.store_state
  for each row execute function public.set_updated_at();

-- -------------------------------------------------------------------------
-- ORDER ID SEQUENCE HELPER (KINU-YYYY-NNN)
-- -------------------------------------------------------------------------
create or replace function public.next_order_id(year_prefix text default to_char(now(), 'YYYY'))
returns text language plpgsql as $$
declare
  next_num int;
begin
  insert into public.order_sequences (year, last_num)
  values (year_prefix::int, 1)
  on conflict (year) do update
    set last_num = public.order_sequences.last_num + 1,
        updated_at = now()
  returning last_num into next_num;
  return 'KINU-' || year_prefix || '-' || lpad(next_num::text, 3, '0');
end;
$$;

create table if not exists public.order_sequences (
  year        int primary key,
  last_num    int not null default 0,
  updated_at  timestamptz not null default now()
);
