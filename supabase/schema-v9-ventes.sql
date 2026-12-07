-- Avenir Origin · v9 : « Mon compte » reçoit aussi les devis, commandes et factures saisis par l'équipe (module Ventes)
-- Brouillons et notes internes exclus ; chaque client ne reçoit que ce qui le concerne.
create or replace function public.ao_my_account() returns jsonb language sql stable security definer set search_path = public as $$
  with em as (select lower(email) e from auth.users where id = auth.uid()),
  cl as (select c from ao_docs d cross join lateral jsonb_array_elements(d.data) c, em
         where d.key = 'clients' and em.e <> '' and (lower(c->>'email') = em.e
           or exists (select 1 from jsonb_array_elements(coalesce(c->'contacts', '[]'::jsonb)) p
                      where lower(p->>'email') = em.e and coalesce((p->>'acces')::boolean, false)))),
  ids as (select (c->>'id')::int id from cl),
  prod as (select p from ao_docs d cross join lateral jsonb_array_elements(d.data) p where d.key = 'products'),
  ord as (select o - 'notes' - 'marge' o from ao_docs d cross join lateral jsonb_array_elements(d.data) o
          where d.key = 'orders' and (o->>'client')::int in (select id from ids)),
  av as (select a from ao_docs d cross join lateral jsonb_array_elements(d.data) a
         where d.key = 'avoirs' and (a->>'orderId')::int in (select (o->>'id')::int from ord)),
  qt as (select (q - 'owner' - 'next' - 'notes') || jsonb_build_object('lines', coalesce((
            select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('pu', (select p->'price' from prod where p->>'id' = l->>'pid' limit 1),
                                                'name', (select p->'name' from prod where p->>'id' = l->>'pid' limit 1),
                                                'ref',  (select p->'ref'  from prod where p->>'id' = l->>'pid' limit 1))) || l)
            from jsonb_array_elements(q->'lines') l), '[]'::jsonb)) q
         from ao_docs d cross join lateral jsonb_array_elements(d.data) q
         where d.key = 'opps' and (q->>'client')::int in (select id from ids)
           and q->>'stage' in ('Devis envoyé', 'Négociation', 'Signé', 'Perdu')),
  tk as (select t - 'internal' - 'notes' t from ao_docs d cross join lateral jsonb_array_elements(d.data) t
         where d.key = 'tickets' and (t->>'client')::int in (select id from ids)),
  pend as (select jsonb_build_object('pending', true, 'date', i.created_at, 'lines', i.payload->'lines') o
           from ao_inbox i, em where not i.handled and lower(i.payload->>'email') = em.e),
  vd as (select v - 'notes' - 'by' - 'stk' - 'puManual' v from ao_docs d cross join lateral jsonb_array_elements(d.data) v
         where d.key = 'vdocs' and (v->>'client')::int in (select id from ids)
           and coalesce(v->>'num', '') <> ''
           and not (v->>'t' = 'D' and coalesce(v->>'st', '') = 'Brouillon')),
  so as (select data - 'remisePro' s from ao_docs where key = 'soc')
  select jsonb_build_object(
    'clients', coalesce((select jsonb_agg(c - 'notes' - 'follow' - 'contacts') from cl), '[]'::jsonb),
    'me', (select p from cl, em, jsonb_array_elements(coalesce(c->'contacts', '[]'::jsonb)) p where lower(p->>'email') = em.e limit 1),
    'orders',  coalesce((select jsonb_agg(o) from ord), '[]'::jsonb),
    'avoirs',  coalesce((select jsonb_agg(a) from av), '[]'::jsonb),
    'quotes',  coalesce((select jsonb_agg(q) from qt), '[]'::jsonb),
    'tickets', coalesce((select jsonb_agg(t) from tk), '[]'::jsonb),
    'pending', coalesce((select jsonb_agg(o) from pend), '[]'::jsonb),
    'vdocs',   coalesce((select jsonb_agg(v) from vd), '[]'::jsonb),
    'soc',     coalesce((select s from so), '{}'::jsonb))
$$;
revoke all on function public.ao_my_account() from public, anon;
grant execute on function public.ao_my_account() to authenticated;
select 'ok' as resultat;

-- Avenir Origin · v4 : « Mes factures » côté client (chaque client ne voit que les siennes)
create or replace function public.ao_my_invoices() returns jsonb language sql stable security definer set search_path = public as $$
  with em as (select lower(email) e from auth.users where id = auth.uid()),
  cl as (select c from ao_docs d cross join lateral jsonb_array_elements(d.data) c, em
         where d.key = 'clients' and em.e <> '' and (lower(c->>'email') = em.e
           or exists (select 1 from jsonb_array_elements(coalesce(c->'contacts', '[]'::jsonb)) p
                      where lower(p->>'email') = em.e and coalesce((p->>'acces')::boolean, false)))),
  ids as (select (c->>'id')::int id from cl),
  ord as (select o from ao_docs d cross join lateral jsonb_array_elements(d.data) o
          where d.key = 'orders' and (o->>'client')::int in (select id from ids)),
  av as (select a from ao_docs d cross join lateral jsonb_array_elements(d.data) a
         where d.key = 'avoirs' and (a->>'orderId')::int in (select (o->>'id')::int from ord)),
  so as (select data s from ao_docs where key = 'soc')
  select jsonb_build_object(
    'clients', coalesce((select jsonb_agg(c - 'notes' - 'follow' - 'contacts') from cl), '[]'::jsonb),
    'orders',  coalesce((select jsonb_agg(o) from ord), '[]'::jsonb),
    'avoirs',  coalesce((select jsonb_agg(a) from av), '[]'::jsonb),
    'soc',     coalesce((select s from so), '{}'::jsonb))
$$;
revoke all on function public.ao_my_invoices() from public, anon;
grant execute on function public.ao_my_invoices() to authenticated;
