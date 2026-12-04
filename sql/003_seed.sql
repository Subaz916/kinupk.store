-- =========================================================================
-- KINU STORE - SEED DATA
-- Run AFTER 001_schema.sql and 002_rls_policies.sql.
-- Safe to re-run (upserts).
-- =========================================================================

-- Default site config row (admin panel edits this object in place)
insert into public.site_config (id, data)
values (1, '{
  "brandName": "KINU",
  "brandSub": "Kharidari Is Now Unlimited.",
  "topBanner": "Complimentary Nationwide COD Delivery on Orders Over Rs. 5,000 • Open-Parcel Inspection Available",
  "sections": { "banner": true, "hero": true, "philosophy": true, "categories": true, "featured": true, "newArrivals": true, "editorial": true, "catalog": true, "newsletter": true, "footer": true },
  "footerCopyright": "© 2026 KINU. All rights reserved. Prices in PKR (Rs.)."
}'::jsonb)
on conflict (id) do nothing;

-- Current-year order counter
insert into public.order_sequences (year, last_num)
values (extract(year from now())::int, 0)
on conflict (year) do nothing;

-- Example low-stock style product row; the admin panel overwrites these
-- from the browser once you press "Push to Supabase".
insert into public.products (id, name, category, base_price, in_stock, is_featured, data)
values
  (101, 'Arslan Structured Wool Overcoat', 'Outerwear', 11400, true,  true,  '{"badge":"NEW"}'::jsonb),
  (102, 'Desert Sand Draped Trench',       'Outerwear', 11400, true,  false, '{}'::jsonb),
  (103, 'Atelier 520gsm Boxy Hoodie',      'Street',     6900, true,  true,  '{"badge":"NEW"}'::jsonb),
  (104, 'Sienna Full-Grain Leather Tote',  'Bags',       8500, false, false, '{}'::jsonb)
on conflict (id) do nothing;

-- Helpful views for the analytics tab -------------------------------------------------
create or replace view public.v_daily_sales as
select
  date_trunc('day', created_at)::date as day,
  count(*)                             as orders,
  sum(grand_total)                     as revenue
from public.orders
group by 1
order by 1 desc;

create or replace view public.v_product_sales as
select
  p.id,
  p.name,
  p.category,
  p.in_stock,
  coalesce(sum(o.grand_total), 0) as revenue,
  count(o.order_id)               as orders
from public.products p
left join public.orders o on o.data->'items' @> jsonb_build_array(jsonb_build_object('id', p.id))
group by p.id, p.name, p.category, p.in_stock
order by revenue desc;
