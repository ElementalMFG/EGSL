-- Storage buckets and who may touch them (data foundation, 001).
-- equipment-images is read by URL through public = true, so it gets no anonymous listing policy.
-- private-files is served through short-lived signed URLs created server-side.
-- storage.objects already has row-level security; only policies are added to it.

insert into storage.buckets (id, name, public) values
  ('equipment-images', 'equipment-images', true),
  ('private-files', 'private-files', false);

create policy "admins read equipment and private files" on storage.objects
  for select to authenticated
  using (bucket_id in ('equipment-images', 'private-files') and (select public.is_admin()));

create policy "admins upload equipment and private files" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('equipment-images', 'private-files') and (select public.is_admin()));

create policy "admins change equipment and private files" on storage.objects
  for update to authenticated
  using (bucket_id in ('equipment-images', 'private-files') and (select public.is_admin()))
  with check (bucket_id in ('equipment-images', 'private-files') and (select public.is_admin()));

create policy "admins delete equipment and private files" on storage.objects
  for delete to authenticated
  using (bucket_id in ('equipment-images', 'private-files') and (select public.is_admin()));
