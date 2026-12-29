-- Profiles, workspaces and members

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  logo_path text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'worker' check (role in ('owner', 'manager', 'worker')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index workspace_members_user_id_idx on public.workspace_members (user_id);

-- updated_at helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger workspaces_updated_at before update on public.workspaces
  for each row execute function public.set_updated_at();

-- Create a profile on sign up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Membership helpers (security definer to avoid infinite recursion in the policies)
create or replace function public.is_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = p_workspace_id and user_id = auth.uid()
  );
$$;

create or replace function public.has_role(p_workspace_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = p_workspace_id and user_id = auth.uid() and role = any (p_roles)
  );
$$;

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
    where me.user_id = auth.uid() and them.user_id = p_user_id
  );
$$;

-- Create a workspace with the caller as owner
create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first';
  end if;

  -- one at a time per person, so the limit holds
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from public.workspace_members where user_id = auth.uid() and role = 'owner') >= 5 then
    raise exception 'You already own five workspaces';
  end if;

  insert into public.workspaces (name, created_by)
  values (trim(p_name), auth.uid())
  returning id into v_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_id, auth.uid(), 'owner');

  return v_id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create policy "Users can view their own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Users can view profiles in their workspaces" on public.profiles
  for select to authenticated using (public.shares_workspace(id));
create policy "Users can update their own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid()));

create policy "Members can view their workspaces" on public.workspaces
  for select to authenticated using (public.is_member(id));
create policy "Owners can update their workspace" on public.workspaces
  for update to authenticated using (public.has_role(id, array['owner']));

create policy "Members can view the team" on public.workspace_members
  for select to authenticated using (public.is_member(workspace_id));
create policy "Owners can change roles" on public.workspace_members
  for update to authenticated using (public.has_role(workspace_id, array['owner']));
