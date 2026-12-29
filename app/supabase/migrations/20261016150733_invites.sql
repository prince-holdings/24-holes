-- Invites (created by the invite-member edge function, which also sends the email)

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  role text not null default 'worker' check (role in ('manager', 'worker')),
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  invited_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index invites_workspace_id_idx on public.invites (workspace_id);

alter table public.invites enable row level security;

create policy "Managers can view invites" on public.invites
  for select to authenticated using (public.has_role(workspace_id, array['owner', 'manager']));

-- Cancel by expiring. Rows are kept for the daily limit in invite-member.
create or replace function public.cancel_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.invites set expires_at = now()
  where id = p_invite_id
    and accepted_at is null
    and public.has_role(workspace_id, array['owner', 'manager']);

  if not found then
    raise exception 'Invite not found';
  end if;
end;
$$;

-- Public lookup for the invite page
create or replace function public.invite_details(p_token text)
returns table (workspace_name text, email text, role text, expired boolean)
language sql
stable
security definer
set search_path = public
as $$
  select w.name, i.email, i.role, (i.accepted_at is not null or i.expires_at < now())
  from public.invites i
  join public.workspaces w on w.id = i.workspace_id
  where i.token = p_token;
$$;

grant execute on function public.invite_details(text) to anon, authenticated;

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
  on conflict (workspace_id, user_id) do nothing;

  update public.invites set accepted_at = now() where id = v_invite.id;

  return v_invite.workspace_id;
end;
$$;

-- Team list with emails (auth.users isn't readable from the client)
create or replace function public.get_team(p_workspace_id uuid)
returns table (user_id uuid, full_name text, email text, role text, last_sign_in_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, p.full_name, u.email::text, m.role, u.last_sign_in_at
  from public.workspace_members m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.workspace_id = p_workspace_id
  order by m.created_at;
$$;
