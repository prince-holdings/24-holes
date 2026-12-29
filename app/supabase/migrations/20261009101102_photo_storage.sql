-- Storage buckets for inspection photos and company logos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('inspection-photos', 'inspection-photos', false, 15728640,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  -- public, shown on shared reports
  ('logos', 'logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- First folder = workspace id
create policy "Members can view inspection photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'inspection-photos'
    and public.is_member(((storage.foldername(name))[1])::uuid)
  );
create policy "Members can upload inspection photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'inspection-photos'
    and public.is_member(((storage.foldername(name))[1])::uuid)
  );
create policy "Members can replace inspection photos" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'inspection-photos'
    and public.is_member(((storage.foldername(name))[1])::uuid)
  );
create policy "Members can delete inspection photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'inspection-photos'
    and public.is_member(((storage.foldername(name))[1])::uuid)
  );

create policy "Owners can upload a logo" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and public.has_role(((storage.foldername(name))[1])::uuid, array['owner'])
  );
