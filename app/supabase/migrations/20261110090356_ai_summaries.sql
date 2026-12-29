-- AI summary at the top of the report

alter table public.inspections
  add column summary text,
  add column summary_at timestamptz;

-- Summaries used per workspace per month
create table public.ai_usage (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  month date not null,
  used integer not null default 0,
  primary key (workspace_id, month)
);

alter table public.ai_usage enable row level security;

create policy "Staff can view AI usage" on public.ai_usage
  for select to authenticated using (public.is_staff(workspace_id));

-- Use one summary from this month's allowance, false if none left
create or replace function public.use_ai_credit(p_workspace_id uuid, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.ai_usage as u (workspace_id, month, used)
  values (p_workspace_id, date_trunc('month', now())::date, 1)
  on conflict (workspace_id, month) do update set used = u.used + 1
  where u.used < p_limit;
  return found;
end;
$$;

revoke execute on function public.use_ai_credit(uuid, integer) from public, anon, authenticated;
grant execute on function public.use_ai_credit(uuid, integer) to service_role;

-- Add failed_count and has_summary to the dashboard view
create or replace view public.inspection_overview as
select
  i.id,
  i.workspace_id,
  i.site_id,
  s.name as site_name,
  i.title,
  i.status,
  i.inspected_on,
  i.assigned_to,
  p.full_name as assigned_name,
  (select count(*) from public.photos ph where ph.inspection_id = i.id) as photo_count,
  (select count(*) from public.comments c where c.inspection_id = i.id) as comment_count,
  (select count(*) from public.inspection_items it where it.inspection_id = i.id and it.result = 'fail') as failed_count,
  i.summary is not null as has_summary
from public.inspections i
join public.sites s on s.id = i.site_id
left join public.profiles p on p.id = i.assigned_to;
