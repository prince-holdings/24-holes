-- Sites, inspections, checklists, photos and comments

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  address text,
  archived_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  site_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  inspected_on date not null default current_date,
  notes text,
  assigned_to uuid references public.profiles (id) on delete set null,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id, workspace_id) references public.sites (id, workspace_id) on delete cascade
);

create table public.inspection_items (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  position integer not null default 0,
  label text not null check (char_length(trim(label)) between 1 and 300),
  result text check (result in ('pass', 'fail', 'na')),
  note text,
  created_at timestamptz not null default now()
);

-- Files are stored under <workspace>/<inspection>/<file>
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  storage_path text not null,
  caption text,
  uploaded_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 2) = inspection_id::text)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index sites_workspace_id_idx on public.sites (workspace_id);
create index inspections_workspace_id_idx on public.inspections (workspace_id, inspected_on desc);
create index inspections_site_id_idx on public.inspections (site_id);
create index inspection_items_inspection_id_idx on public.inspection_items (inspection_id, position);
create index photos_inspection_id_idx on public.photos (inspection_id);
create index comments_inspection_id_idx on public.comments (inspection_id, created_at);

create trigger inspections_updated_at before update on public.inspections
  for each row execute function public.set_updated_at();

-- Don't allow moving to another workspace
create or replace function public.keep_workspace()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id <> old.workspace_id then
    raise exception 'This belongs to another workspace';
  end if;
  return new;
end;
$$;

create trigger sites_keep_workspace before update on public.sites
  for each row execute function public.keep_workspace();
create trigger inspections_keep_workspace before update on public.inspections
  for each row execute function public.keep_workspace();

create or replace function public.can_access_inspection(p_inspection_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.inspections i
    where i.id = p_inspection_id and public.is_member(i.workspace_id)
  );
$$;

alter table public.sites enable row level security;
alter table public.inspections enable row level security;
alter table public.inspection_items enable row level security;
alter table public.photos enable row level security;
alter table public.comments enable row level security;

create policy "Members can view sites" on public.sites
  for select to authenticated using (public.is_member(workspace_id));
create policy "Managers can add sites" on public.sites
  for insert to authenticated with check (public.has_role(workspace_id, array['owner', 'manager']));
create policy "Managers can edit sites" on public.sites
  for update to authenticated using (public.has_role(workspace_id, array['owner', 'manager']));
create policy "Managers can delete sites" on public.sites
  for delete to authenticated using (public.has_role(workspace_id, array['owner', 'manager']));

create policy "Members can view inspections" on public.inspections
  for select to authenticated using (public.is_member(workspace_id));
create policy "Members can create inspections" on public.inspections
  for insert to authenticated
  with check (public.is_member(workspace_id) and created_by = (select auth.uid()));
create policy "Members can update inspections" on public.inspections
  for update to authenticated using (public.is_member(workspace_id));
create policy "Managers can delete inspections" on public.inspections
  for delete to authenticated using (public.has_role(workspace_id, array['owner', 'manager']));

create policy "Members can manage checklist items" on public.inspection_items
  for all to authenticated
  using (public.can_access_inspection(inspection_id))
  with check (public.can_access_inspection(inspection_id));

create policy "Members can view photos" on public.photos
  for select to authenticated using (public.can_access_inspection(inspection_id));
create policy "Members can add photos" on public.photos
  for insert to authenticated
  with check (public.can_access_inspection(inspection_id) and uploaded_by = (select auth.uid()));
create policy "Members can edit photo captions" on public.photos
  for update to authenticated using (public.can_access_inspection(inspection_id));
create policy "Members can remove photos" on public.photos
  for delete to authenticated using (public.can_access_inspection(inspection_id));

create policy "Members can view comments" on public.comments
  for select to authenticated using (public.can_access_inspection(inspection_id));
create policy "Members can comment" on public.comments
  for insert to authenticated
  with check (public.can_access_inspection(inspection_id) and author_id = (select auth.uid()));
create policy "Authors can delete their comments" on public.comments
  for delete to authenticated
  using (author_id = (select auth.uid()) and public.can_access_inspection(inspection_id));
