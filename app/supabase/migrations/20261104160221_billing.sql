-- Subscriptions, synced by the stripe-webhook edge function

create table public.subscriptions (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'starter', 'business')),
  status text not null default 'inactive',
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  last_event_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Processed webhook events
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;
alter table public.stripe_events enable row level security;

create policy "Owners can view their subscription" on public.subscriptions
  for select to authenticated using (public.has_role(workspace_id, array['owner']));

-- Upsert the subscription from a Stripe event. Skips events older than the last one, and
-- cancellations of a subscription that was already replaced.
create or replace function public.apply_subscription(
  p_workspace_id uuid,
  p_plan text,
  p_status text,
  p_customer_id text,
  p_subscription_id text,
  p_period_end timestamptz,
  p_event_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active boolean := p_status in ('active', 'trialing', 'past_due');
begin
  insert into public.subscriptions as s
    (workspace_id, plan, status, stripe_customer_id, stripe_subscription_id, current_period_end, last_event_at)
  values
    (p_workspace_id, case when v_active then p_plan else 'free' end, p_status,
     p_customer_id, p_subscription_id, p_period_end, p_event_at)
  on conflict (workspace_id) do update set
    plan = excluded.plan,
    status = excluded.status,
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id,
    current_period_end = excluded.current_period_end,
    last_event_at = excluded.last_event_at,
    updated_at = now()
  where (s.last_event_at is null or s.last_event_at <= excluded.last_event_at)
    and (v_active or s.stripe_subscription_id is null or s.stripe_subscription_id = excluded.stripe_subscription_id);
end;
$$;

-- Only called by the webhook (service role)
revoke execute on function public.apply_subscription(uuid, text, text, text, text, timestamptz, timestamptz) from public;
grant execute on function public.apply_subscription(uuid, text, text, text, text, timestamptz, timestamptz) to service_role;
