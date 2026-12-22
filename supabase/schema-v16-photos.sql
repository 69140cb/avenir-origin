-- v16 : photos produits copiées depuis schift.fr — stockage public (lecture pour tous, écriture équipe et fonction serveur)
insert into storage.buckets (id, name, public, file_size_limit)
values ('ao-photos', 'ao-photos', true, 5242880)
on conflict (id) do update set public = true;
drop policy if exists ao_photos_insert on storage.objects;
drop policy if exists ao_photos_update on storage.objects;
drop policy if exists ao_photos_delete on storage.objects;
create policy ao_photos_insert on storage.objects for insert to authenticated with check (bucket_id = 'ao-photos' and public.ao_is_member());
create policy ao_photos_update on storage.objects for update to authenticated using (bucket_id = 'ao-photos' and public.ao_is_member());
create policy ao_photos_delete on storage.objects for delete to authenticated using (bucket_id = 'ao-photos' and public.ao_is_member());
select id, public from storage.buckets where id = 'ao-photos';
