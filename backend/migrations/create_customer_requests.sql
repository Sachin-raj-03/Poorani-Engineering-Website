-- =============================================================================
-- Poorani Engineering Website
-- Migration: Create `customer_requests` table for Product Enquiries & Callbacks
-- Run this script in Supabase Dashboard -> SQL Editor
-- =============================================================================

-- Ensure UUID generation function is available
create extension if not exists pgcrypto;

create table if not exists public.customer_requests (
  id uuid primary key default gen_random_uuid(),
  request_type text not null,
  customer_name text not null,
  mobile_number text not null,
  email text null,
  product_name text null,
  quantity integer null,
  preferred_callback_time text null,
  additional_requirements text null,
  status text not null default 'New',
  created_at timestamptz not null default now(),

  -- Allowed request types
  constraint customer_requests_type_check
    check (request_type in ('product_enquiry', 'callback_request')),

  -- Allowed workflow statuses
  constraint customer_requests_status_check
    check (status in ('New', 'Contacted', 'In Progress', 'Completed', 'Closed')),

  -- Basic field validation
  constraint customer_requests_name_length_check
    check (char_length(btrim(customer_name)) between 2 and 120),

  constraint customer_requests_mobile_check
    check (mobile_number ~ '^\+?[0-9]{10,15}$'),

  constraint customer_requests_email_check
    check (email is null or email ~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$'),

  constraint customer_requests_quantity_check
    check (quantity is null or (quantity >= 1 and quantity <= 100000)),

  constraint customer_requests_notes_length_check
    check (additional_requirements is null or char_length(additional_requirements) <= 1500),

  -- Type-specific required fields
  constraint customer_requests_enquiry_fields_check
    check (
      request_type <> 'product_enquiry'
      or (
        product_name is not null
        and char_length(btrim(product_name)) between 2 and 200
      )
    ),

  constraint customer_requests_callback_fields_check
    check (
      request_type <> 'callback_request'
      or (
        preferred_callback_time is not null
        and char_length(btrim(preferred_callback_time)) between 2 and 100
      )
    )
);

-- Indexes for admin filtering and chronological listing
create index if not exists idx_customer_requests_created_at
  on public.customer_requests (created_at desc);

create index if not exists idx_customer_requests_type_status
  on public.customer_requests (request_type, status);

-- Security: enable Row Level Security and block direct browser/anon access.
-- All customer submissions go through the FastAPI backend using
-- SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS safely on the server).
alter table public.customer_requests enable row level security;

revoke all on table public.customer_requests from anon, authenticated;
grant all on table public.customer_requests to service_role;

-- Explicit deny-all policy placeholder for clarity (service_role bypasses RLS).
drop policy if exists "deny_public_access" on public.customer_requests;
create policy "deny_public_access"
  on public.customer_requests
  for all
  to anon, authenticated
  using (false)
  with check (false);

