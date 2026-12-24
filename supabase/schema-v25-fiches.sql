-- v25 · Fiches techniques et notices des produits (stockage privé « ao-docs »)
-- Lecture : tout compte connecté (équipe et clients de la boutique) ; écriture : équipe seulement.
insert into storage.buckets (id, name, public) values ('ao-docs', 'ao-docs', false) on conflict (id) do nothing;
drop policy if exists "ao-docs lecture connectés" on storage.objects;
drop policy if exists "ao-docs écriture équipe" on storage.objects;
drop policy if exists "ao-docs modif équipe" on storage.objects;
drop policy if exists "ao-docs suppression équipe" on storage.objects;
create policy "ao-docs lecture connectés" on storage.objects for select to authenticated using (bucket_id = 'ao-docs');
create policy "ao-docs écriture équipe" on storage.objects for insert to authenticated with check (bucket_id = 'ao-docs' and public.ao_is_member());
create policy "ao-docs modif équipe" on storage.objects for update to authenticated using (bucket_id = 'ao-docs' and public.ao_is_member());
create policy "ao-docs suppression équipe" on storage.objects for delete to authenticated using (bucket_id = 'ao-docs' and public.ao_is_member());

-- Copie automatique des fiches Miidex (fonction ao-miidex?a=docs)
create or replace function public.ao_miidex_docs_todo(lim int) returns table(id bigint, data jsonb)
language sql security definer set search_path = public as $$
  select p.id, p.data from ao_products p join ao_seo_import j on j.ref = p.data->>'supRef'
  where not coalesce(p.deleted, false) and p.data->>'sup' = 'Miidex lighting' and p.data->>'docsMiidex' is null
  order by ((p.data->>'web') = 'true') desc, p.id limit lim
$$;
create or replace function public.ao_miidex_docs_count() returns int
language sql security definer set search_path = public as $$
  select count(*)::int from ao_products p join ao_seo_import j on j.ref = p.data->>'supRef'
  where not coalesce(p.deleted, false) and p.data->>'sup' = 'Miidex lighting' and p.data->>'docsMiidex' is null
$$;
revoke all on function public.ao_miidex_docs_todo(int), public.ao_miidex_docs_count() from public, anon, authenticated;
grant execute on function public.ao_miidex_docs_todo(int), public.ao_miidex_docs_count() to service_role;

-- Catalogue public : la liste des documents (type, nom, taille, chemin) voyage avec le produit ; les fichiers restent privés
create or replace function ao_refresh_public_catalog() returns int language plpgsql security definer set search_path=public as $f$
declare v jsonb; n int;
begin
  select e into v from ao_docs d, jsonb_array_elements(d.data) e where d.key='public_catalog' and (e->>'id')::int=-1 limit 1;
  with items as (
    select jsonb_build_object('id',p.id,'ref',coalesce(d->'ref','""'),'ean',coalesce(d->'ean','""'),'name',coalesce(d->'name','""'),'cat',coalesce(d->'cat','""'),'cpath',coalesce(d->'cpath','[]'),
      'price',coalesce(d->'price','0'),'stock',0,'min',0,'cost',0,'sup','','img',coalesce(d->'img','""'),'src',coalesce(d->'src','""'),'url',coalesce(d->'url','""'),
      'mt',coalesce(d->'mt','""'),'md',coalesce(d->'md','""'),'kw',coalesce(d->'kw','""'),'alt',coalesce(d->'alt','""'),'desc',coalesce(d->'desc','""'),'web',true,'aud','all',
      'dly',coalesce(d->'dly','""'),'imgs',coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(case when jsonb_typeof(d->'imgs')='array' then d->'imgs' else '[]' end) with ordinality t(x,o) where o<=5) s),'[]'),
      'docs',coalesce((select jsonb_agg(jsonb_build_object('t',x->>'t','n',x->>'n','s',x->'s','path',x->>'path')) from jsonb_array_elements(case when jsonb_typeof(d->'docs')='array' then d->'docs' else '[]' end) x where coalesce(x->>'path','')<>''),'[]'),
      'star',coalesce((d->>'star')::boolean,false),'sord',coalesce(d->'sord','0'),'starAt',coalesce(d->'starAt','0')) j, p.id
    from ao_products p, lateral (select p.data d) q
    where not coalesce(p.deleted,false) and (d->>'web')='true' and coalesce(d->>'aud','')<>'pro')
  update ao_docs set data = (select coalesce(jsonb_agg(j order by id),'[]') from items) || case when v is null then '[]'::jsonb else jsonb_build_array(v) end, updated_at=now()
  where key='public_catalog';
  select jsonb_array_length(data) into n from ao_docs where key='public_catalog';
  return n;
end $f$;
revoke all on function public.ao_refresh_public_catalog() from public, anon, authenticated;
grant execute on function public.ao_refresh_public_catalog() to service_role;

select cron.unschedule('ao-miidex-docs') where exists (select 1 from cron.job where jobname = 'ao-miidex-docs');
select cron.schedule('ao-miidex-docs', '* * * * *', $c$
  select net.http_post(
    url := 'https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-miidex?a=docs&n=12',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ao-key', (select v from public.ao_kv where k = 'miidex_key')),
    body := '{}'::jsonb, timeout_milliseconds := 120000)
  where (select public.ao_miidex_docs_count()) > 0
$c$);
select 'v25 ok' as etat;
