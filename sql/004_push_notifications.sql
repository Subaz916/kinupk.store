-- =========================================================================
-- KINU PUSH NOTIFICATIONS
-- Run in Supabase SQL Editor after 001-003.
-- Creates admin-only subscription storage + delivery idempotency log.
-- No service role keys are stored here.
-- =========================================================================

create extension if not exists pgcrypto;

create table if not exists public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  endpoint        text not null unique,
  p256dh          text not null,
  auth            text not null,
  expiration_time timestamptz,
  subscription    jsonb not null default '{}'::jsonb,
  device_label    text not null default '',
  user_agent      text not null default '',
  platform        text not null default '',
  enabled         boolean not null default true,
  permission      text not null default 'granted',
  last_seen_at    timestamptz not null default now(),
  last_error      text not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_enabled on public.push_subscriptions (enabled);
create index if not exists idx_push_subscriptions_last_seen on public.push_subscriptions (last_seen_at desc);

create table if not exists public.notification_deliveries (
  id              bigint generated always as identity primary key,
  order_id        text not null,
  event_type      text not null default 'new_order',
  status          text not null default 'pending',
  recipient_count int not null default 0,
  success_count   int not null default 0,
  failure_count   int not null default 0,
  detail          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  unique (order_id, event_type)
);

create index if not exists idx_notification_deliveries_order on public.notification_deliveries (order_id);
create index if not exists idx_notification_deliveries_created on public.notification_deliveries (created_at desc);

drop trigger if exists trg_push_subscriptions_updated on public.push_subscriptions;
create trigger trg_push_subscriptions_updated before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
alter table public.notification_deliveries enable row level security;

-- No anon/authenticated policies on purpose.
-- Edge Functions use the service role key for these tables.
drop policy if exists push_subscriptions_none on public.push_subscriptions;
drop policy if exists notification_deliveries_none on public.notification_deliveries;

revoke all on table public.push_subscriptions from anon, authenticated;
revoke all on table public.notification_deliveries from anon, authenticated;
grant all on table public.push_subscriptions to service_role;
grant all on table public.notification_deliveries to service_role;
