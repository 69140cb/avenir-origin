-- v24 · Photos Miidex depuis le FAB-DIS 2026 (fonction ao-miidex, tâche planifiée « ao-miidex-photos »)
-- L'adresse du dossier photos (miidex_media) est enregistrée à part, directement dans l'éditeur SQL, jamais dans le dépôt.
create or replace function public.ao_miidex_todo(lim int) returns table(id bigint, data jsonb)
language sql security definer set search_path = public as $$
  select p.id, p.data from ao_products p
  join ao_seo_import j on j.ref = p.data->>'supRef'
  where not coalesce(p.deleted, false) and p.data->>'sup' = 'Miidex lighting' and p.data->>'photoMiidex' is null
    and (coalesce(p.data->>'img', '') = '' or coalesce(jsonb_array_length(case when jsonb_typeof(p.data->'imgs') = 'array' then p.data->'imgs' end), 0) = 0)
  order by (coalesce(p.data->>'img', '') <> ''), p.id
  limit lim
$$;
create or replace function public.ao_miidex_todo_count() returns int
language sql security definer set search_path = public as $$
  select count(*)::int from ao_products p join ao_seo_import j on j.ref = p.data->>'supRef'
  where not coalesce(p.deleted, false) and p.data->>'sup' = 'Miidex lighting' and p.data->>'photoMiidex' is null
    and (coalesce(p.data->>'img', '') = '' or coalesce(jsonb_array_length(case when jsonb_typeof(p.data->'imgs') = 'array' then p.data->'imgs' end), 0) = 0)
$$;
revoke all on function public.ao_miidex_todo(int), public.ao_miidex_todo_count(), public.ao_refresh_public_catalog() from public, anon, authenticated;
grant execute on function public.ao_miidex_todo(int), public.ao_miidex_todo_count(), public.ao_refresh_public_catalog() to service_role;
grant select on public.ao_seo_import to service_role;
insert into public.ao_kv (k, v) values ('miidex_key', replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','')) on conflict (k) do nothing;
select cron.unschedule('ao-miidex-photos') where exists (select 1 from cron.job where jobname = 'ao-miidex-photos');
select cron.schedule('ao-miidex-photos', '* * * * *', $c$
  select net.http_post(
    url := 'https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-miidex?n=25',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ao-key', (select v from public.ao_kv where k = 'miidex_key')),
    body := '{}'::jsonb, timeout_milliseconds := 120000)
  where (select public.ao_miidex_todo_count()) > 0
$c$);
select 'v24 ok' as etat;
