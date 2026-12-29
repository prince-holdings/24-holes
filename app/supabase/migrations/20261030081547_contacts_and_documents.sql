-- Site contacts (who to call, how to get in)
create table public.site_contacts (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  name text not null,
  role text,
  phone text,
  email text,
  access_notes text,
  created_at timestamptz not null default now()
);

create index site_contacts_site_id_idx on public.site_contacts (site_id);

-- Site documents, e.g. plans and permits. Files are stored under <workspace>/<site>/<file>
create table public.site_documents (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  name text not null,
  storage_path text not null unique,
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 2) = site_id::text)
);

create index site_documents_site_id_idx on public.site_documents (site_id);

alter table public.site_documents enable row level security;

create policy "Staff can view site documents" on public.site_documents
  for select to authenticated
  using (exists (select 1 from public.sites s where s.id = site_id and public.is_staff(s.workspace_id)));
create policy "Staff can add site documents" on public.site_documents
  for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and exists (select 1 from public.sites s where s.id = site_id and public.is_staff(s.workspace_id))
  );
create policy "Managers can remove site documents" on public.site_documents
  for delete to authenticated
  using (exists (
    select 1 from public.sites s
    where s.id = site_id and public.has_role(s.workspace_id, array['owner', 'manager'])
  ));

revoke insert, update on public.site_documents from anon, authenticated;
grant insert (site_id, name, storage_path) on public.site_documents to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('site-documents', 'site-documents', true, 26214400)
on conflict (id) do nothing;

create policy "Staff can list site documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'site-documents' and public.is_staff(((storage.foldername(name))[1])::uuid));
create policy "Staff can upload site documents" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-documents' and public.is_staff(((storage.foldername(name))[1])::uuid));
create policy "Managers can delete site documents" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'site-documents'
    and public.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'manager'])
  );
