-- Pause members (seasonal crews) and transfer ownership

alter table public.workspace_members add column deactivated_at timestamptz;

drop function public.get_team(uuid);
create function public.get_team(p_workspace_id uuid)
returns table (
  user_id uuid,
  full_name text,
  email text,
  role text,
  deactivated_at timestamptz,
  last_sign_in_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, p.full_name, u.email::text, m.role, m.deactivated_at, u.last_sign_in_at
  from public.workspace_members m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.workspace_id = p_workspace_id
  order by m.created_at;
$$;

-- Managers can pause members and change roles too
drop policy if exists "Owners can change roles" on public.workspace_members;
create policy "Managers can update members" on public.workspace_members
  for update to authenticated using (public.has_role(workspace_id, array['owner', 'manager']));

-- Pausing or removing someone also ends open invites to them and from them
create or replace function public.end_invites()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' or new.deactivated_at is not null then
    update public.invites i set expires_at = now()
    where i.workspace_id = old.workspace_id
      and i.accepted_at is null
      and i.expires_at > now()
      and (i.invited_by = old.user_id or i.email = (select lower(u.email) from auth.users u where u.id = old.user_id));
  end if;
  return null;
end;
$$;

create trigger workspace_members_end_invites
  after delete or update of deactivated_at on public.workspace_members
  for each row execute function public.end_invites();

create or replace function public.transfer_ownership(p_workspace_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role
  from public.workspace_members
  where workspace_id = p_workspace_id and user_id = auth.uid();

  if v_role <> 'owner' then
    raise exception 'Only the owner can hand over the workspace';
  end if;

  update public.workspace_members set role = 'owner'
  where workspace_id = p_workspace_id and user_id = p_new_owner_id;

  if not found then
    raise exception 'That person is not on the team';
  end if;

  update public.workspace_members set role = 'manager'
  where workspace_id = p_workspace_id and role = 'owner' and user_id <> p_new_owner_id;
end;
$$;
