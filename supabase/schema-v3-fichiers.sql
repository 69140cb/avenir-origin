-- Avenir Origin · v3 : stockage privé des documents (Kbis, RIB, attestations…)
insert into storage.buckets (id, name, public, file_size_limit)
values ('ao-files', 'ao-files', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

drop policy if exists ao_files_read on storage.objects;
drop policy if exists ao_files_insert on storage.objects;
drop policy if exists ao_files_update on storage.objects;
drop policy if exists ao_files_delete on storage.objects;
create policy ao_files_read   on storage.objects for select to authenticated using (bucket_id = 'ao-files' and public.ao_is_member());
create policy ao_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'ao-files' and public.ao_is_member());
create policy ao_files_update on storage.objects for update to authenticated using (bucket_id = 'ao-files' and public.ao_is_member());
create policy ao_files_delete on storage.objects for delete to authenticated using (bucket_id = 'ao-files' and public.ao_is_member());
