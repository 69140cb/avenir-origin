-- v27 · Infos FAB-DIS sur les produits (onglet FAB-DIS) et éco-participation DEEE (p.eco, € HT par pièce)
-- 1) le catalogue public transporte l'éco-participation (affichage boutique, paiement Stripe)
create or replace function ao_refresh_public_catalog() returns int language plpgsql security definer set search_path=public as $f$
declare v jsonb; n int;
begin
  select e into v from ao_docs d, jsonb_array_elements(d.data) e where d.key='public_catalog' and (e->>'id')::int=-1 limit 1;
  with items as (
    select jsonb_build_object('id',p.id,'ref',coalesce(d->'ref','""'),'ean',coalesce(d->'ean','""'),'name',coalesce(d->'name','""'),'cat',coalesce(d->'cat','""'),'cpath',coalesce(d->'cpath','[]'),
      'price',coalesce(d->'price','0'),'stock',0,'min',0,'cost',0,'sup','','img',coalesce(d->'img','""'),'src',coalesce(d->'src','""'),'url',coalesce(d->'url','""'),
      'mt',coalesce(d->'mt','""'),'md',coalesce(d->'md','""'),'kw',coalesce(d->'kw','""'),'alt',coalesce(d->'alt','""'),'desc',coalesce(d->'desc','""'),'web',true,'aud','all',
      'dly',coalesce(d->'dly','""'),'imgs',coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(case when jsonb_typeof(d->'imgs')='array' then d->'imgs' else '[]' end) with ordinality t(x,o) where o<=5) s),'[]'),
      'eco',case when coalesce(d->>'eco','')~'^[0-9.]+$' then (d->>'eco')::numeric else 0 end,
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
-- 2) remplissage des produits Miidex depuis build/fab-miidex-2026.json (téléchargé par la base : net.http_get, puis table ao_fab_import)
create table if not exists public.ao_fab_import (ref text primary key, v jsonb);
revoke all on public.ao_fab_import from anon, authenticated;
alter table public.ao_fab_import enable row level security;
select 'v27 ok' as etat;
