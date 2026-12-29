-- Add a client role. Clients only see released inspections, for the sites they were invited to.

alter table public.workspace_members drop constraint workspace_members_role_check;
alter table public.workspace_members add constraint workspace_members_role_check
  check (role in ('owner', 'manager', 'worker', 'client'));

alter table public.invites drop constraint invites_role_check;
alter table public.invites add constraint invites_role_check
  check (role in ('manager', 'worker', 'client'));
alter table public.invites add column site_id uuid references public.sites (id) on delete set null;

create table public.site_clients (
  site_id uuid not null references public.sites (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (site_id, user_id)
);

create index site_clients_user_id_idx on public.site_clients (user_id);

alter table public.inspections drop constraint inspections_status_check;
alter table public.inspections add constraint inspections_status_check
  check (status in ('draft', 'submitted', 'released'));
alter table public.inspections
  add column released_at timestamptz,
  add column released_by uuid references public.profiles (id) on delete set null;

-- Internal by default, staff can mark a comment as visible to the client
alter table public.comments add column is_internal boolean not null default true;

create or replace function public.is_staff(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(p_workspace_id, array['owner', 'manager', 'worker']);
$$;

create or replace function public.is_site_client(p_site_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.site_clients sc
    join public.sites s on s.id = sc.site_id
    join public.workspace_members m on m.workspace_id = s.workspace_id and m.user_id = sc.user_id
    where sc.site_id = p_site_id and sc.user_id = auth.uid() and m.role = 'client'
  );
$$;

create or replace function public.can_view_inspection(p_inspection_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.inspections i
    where i.id = p_inspection_id
      and (
        public.is_staff(i.workspace_id)
        or (i.released_at is not null and public.is_site_client(i.site_id))
      )
  );
$$;

-- Workers can edit until release, managers always
create or replace function public.can_edit_inspection(p_inspection_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.inspections i
    where i.id = p_inspection_id
      and (
        public.has_role(i.workspace_id, array['owner', 'manager'])
        or (i.released_at is null and public.has_role(i.workspace_id, array['worker']))
      )
  );
$$;

-- Same check for a photo's path in storage
create or replace function public.can_edit_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.inspections i
    where i.workspace_id::text = split_part(p_path, '/', 1)
      and i.id::text = split_part(p_path, '/', 2)
      and public.can_edit_inspection(i.id)
  );
$$;

-- Clients can see staff names but not other clients
create or replace function public.shares_workspace(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members me
    join public.workspace_members them on them.workspace_id = me.workspace_id
    where me.user_id = auth.uid()
      and them.user_id = p_user_id
      and (me.role <> 'client' or them.role <> 'client')
  );
$$;

-- Only managers can release. Stamps who and when.
create or replace function public.check_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'released' and old.status <> 'released' then
    if not public.has_role(new.workspace_id, array['owner', 'manager']) then
      raise exception 'Only a manager can release an inspection';
    end if;
    new.released_at := now();
    new.released_by := auth.uid();
  elsif new.status <> 'released' and old.status = 'released' then
    new.released_at := null;
    new.released_by := null;
  end if;
  return new;
end;
$$;

create trigger inspections_check_release
  before update of status on public.inspections
  for each row execute function public.check_release();

-- Team list
drop policy if exists "Members can view the team" on public.workspace_members;
create policy "Staff can view the team" on public.workspace_members
  for select to authenticated using (public.is_staff(workspace_id));
create policy "People can view their own membership" on public.workspace_members
  for select to authenticated using (user_id = (select auth.uid()));

-- Sites
drop policy if exists "Members can view sites" on public.sites;
create policy "Staff can view sites" on public.sites
  for select to authenticated using (public.is_staff(workspace_id));
create policy "Clients can view their sites" on public.sites
  for select to authenticated using (public.is_site_client(id));

alter table public.site_clients enable row level security;
create policy "Staff can view site clients" on public.site_clients
  for select to authenticated
  using (exists (select 1 from public.sites s where s.id = site_id and public.is_staff(s.workspace_id)));
create policy "Managers can add site clients" on public.site_clients
  for insert to authenticated
  with check (exists (
    select 1 from public.sites s
    where s.id = site_id and public.has_role(s.workspace_id, array['owner', 'manager'])
  ));
create policy "Managers can remove site clients" on public.site_clients
  for delete to authenticated
  using (exists (
    select 1 from public.sites s
    where s.id = site_id and public.has_role(s.workspace_id, array['owner', 'manager'])
  ));

-- Inspections
drop policy if exists "Members can view workspace inspections" on public.inspections;
drop policy if exists "Members can create inspections" on public.inspections;
drop policy if exists "Members can update inspections" on public.inspections;
create policy "Staff can view inspections" on public.inspections
  for select to authenticated using (public.is_staff(workspace_id));
create policy "Clients can view released inspections" on public.inspections
  for select to authenticated
  using (released_at is not null and public.is_site_client(site_id));
create policy "Staff can create inspections" on public.inspections
  for insert to authenticated
  with check (public.is_staff(workspace_id) and created_by = (select auth.uid()));
create policy "Staff can update inspections" on public.inspections
  for update to authenticated
  using (
    public.has_role(workspace_id, array['owner', 'manager'])
    or (released_at is null and public.has_role(workspace_id, array['worker']))
  )
  with check (public.is_staff(workspace_id));

-- Checklist items
drop policy if exists "Members can manage checklist items" on public.inspection_items;
create policy "People can view checklist items" on public.inspection_items
  for select to authenticated using (public.can_view_inspection(inspection_id));
create policy "Staff can add checklist items" on public.inspection_items
  for insert to authenticated with check (public.can_edit_inspection(inspection_id));
create policy "Staff can edit checklist items" on public.inspection_items
  for update to authenticated using (public.can_edit_inspection(inspection_id));
create policy "Staff can delete checklist items" on public.inspection_items
  for delete to authenticated using (public.can_edit_inspection(inspection_id));

-- Photos
drop policy if exists "Members can view photos" on public.photos;
drop policy if exists "Members can add photos" on public.photos;
drop policy if exists "Members can edit photo captions" on public.photos;
drop policy if exists "Members can remove photos" on public.photos;
create policy "People can view photos" on public.photos
  for select to authenticated using (public.can_view_inspection(inspection_id));
create policy "Staff can add photos" on public.photos
  for insert to authenticated
  with check (public.can_edit_photo(storage_path) and uploaded_by = (select auth.uid()));
create policy "Staff can edit photo captions" on public.photos
  for update to authenticated using (public.can_edit_inspection(inspection_id));
create policy "Staff can remove photos" on public.photos
  for delete to authenticated using (public.can_edit_inspection(inspection_id));

-- Comments
drop policy if exists "Members can view comments" on public.comments;
drop policy if exists "Members can comment" on public.comments;
drop policy if exists "Authors can delete their comments" on public.comments;
create policy "Staff can view comments" on public.comments
  for select to authenticated
  using (exists (
    select 1 from public.inspections i where i.id = inspection_id and public.is_staff(i.workspace_id)
  ));
create policy "Clients can view comments meant for them" on public.comments
  for select to authenticated
  using (not is_internal and public.can_view_inspection(inspection_id));
create policy "Staff can comment" on public.comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.inspections i where i.id = inspection_id and public.is_staff(i.workspace_id)
    )
  );
create policy "Clients can comment" on public.comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and not is_internal
    and public.can_view_inspection(inspection_id)
  );
create policy "Authors can delete their comments" on public.comments
  for delete to authenticated
  using (author_id = (select auth.uid()) and public.can_view_inspection(inspection_id));

drop function public.can_access_inspection(uuid);

-- Author and date always come from the database
revoke insert, update on public.photos, public.comments from anon, authenticated;
grant insert (inspection_id, storage_path, caption), update (caption) on public.photos to authenticated;
grant insert (inspection_id, body, is_internal) on public.comments to authenticated;

-- Storage: only staff can upload, replace or delete photos
drop policy if exists "Members can upload inspection photos" on storage.objects;
drop policy if exists "Members can replace inspection photos" on storage.objects;
drop policy if exists "Members can delete inspection photos" on storage.objects;
create policy "Staff can upload inspection photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'inspection-photos' and public.can_edit_photo(name));
create policy "Staff can replace inspection photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'inspection-photos' and public.can_edit_photo(name));
create policy "Staff can delete inspection photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'inspection-photos' and public.can_edit_photo(name));

-- Accepting a client invite also adds them to the site. Clients can be invited to join the team later.
create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invites;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first';
  end if;

  select * into v_invite from public.invites where token = p_token for update;

  if not found or v_invite.accepted_at is not null or v_invite.expires_at < now() then
    raise exception 'This invite is no longer valid';
  end if;

  if lower(v_invite.email) <> lower(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'This invite was sent to a different email address';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, auth.uid(), v_invite.role)
  on conflict (workspace_id, user_id) do update set role = excluded.role
  where workspace_members.role = 'client';

  if v_invite.role = 'client' and v_invite.site_id is not null then
    insert into public.site_clients (site_id, user_id)
    values (v_invite.site_id, auth.uid())
    on conflict do nothing;
  end if;

  update public.invites set accepted_at = now() where id = v_invite.id;

  return v_invite.workspace_id;
end;
$$;
