-- Share links for released inspections, no account needed

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '30 days',
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index share_links_inspection_id_idx on public.share_links (inspection_id);

create or replace function public.can_manage_inspection(p_inspection_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.inspections i
    where i.id = p_inspection_id and public.has_role(i.workspace_id, array['owner', 'manager'])
  );
$$;

alter table public.share_links enable row level security;

create policy "Managers can view share links" on public.share_links
  for select to authenticated using (public.can_manage_inspection(inspection_id));
create policy "Managers can create share links" on public.share_links
  for insert to authenticated
  with check (
    public.can_manage_inspection(inspection_id)
    and exists (select 1 from public.inspections i where i.id = inspection_id and i.released_at is not null)
    and expires_at <= now() + interval '91 days'
    and created_by = (select auth.uid())
  );
create policy "Managers can turn off share links" on public.share_links
  for update to authenticated using (public.can_manage_inspection(inspection_id));
-- Needed by the public page to check the link before loading the report
create policy "Anyone with a link can check it" on public.share_links
  for select to anon, authenticated using (true);

-- Links can only be created and turned off, not edited
revoke insert, update on public.share_links from anon, authenticated;
grant insert (inspection_id, expires_at), update (revoked_at) on public.share_links to authenticated;
