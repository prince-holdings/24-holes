-- Dashboard view: one row per inspection with site name and counts

create view public.inspection_overview
with (security_invoker = on) as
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
  (select count(*) from public.comments c where c.inspection_id = i.id) as comment_count
from public.inspections i
join public.sites s on s.id = i.site_id
left join public.profiles p on p.id = i.assigned_to;

-- Search on the dashboard
-- TODO: full text search once someone has thousands of these
create or replace function public.search_inspections(
  p_workspace_id uuid,
  p_query text default '',
  p_sort text default 'inspected_on',
  p_descending boolean default true
)
returns setof public.inspections
language plpgsql
stable
set search_path = public
as $$
begin
  if p_sort not in ('inspected_on', 'title', 'status', 'created_at') then
    p_sort := 'inspected_on';
  end if;

  return query execute format(
    'select * from public.inspections
     where workspace_id = $1 and (title ilike $2 or notes ilike $2)
     order by %I %s, id
     limit 100',
    p_sort,
    case when p_descending then 'desc' else 'asc' end
  ) using p_workspace_id, '%' || coalesce(p_query, '') || '%';
end;
$$;
