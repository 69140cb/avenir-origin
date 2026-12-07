-- Avenir Origin · v4 : « Mes factures » côté client (chaque client ne voit que les siennes)
create or replace function public.ao_my_invoices() returns jsonb language sql stable security definer set search_path = public as $$
  with em as (select lower(email) e from auth.users where id = auth.uid()),
  cl as (select c from ao_docs d cross join lateral jsonb_array_elements(d.data) c, em
         where d.key = 'clients' and em.e <> '' and lower(c->>'email') = em.e),
  ids as (select (c->>'id')::int id from cl),
  ord as (select o from ao_docs d cross join lateral jsonb_array_elements(d.data) o
          where d.key = 'orders' and (o->>'client')::int in (select id from ids)),
  av as (select a from ao_docs d cross join lateral jsonb_array_elements(d.data) a
         where d.key = 'avoirs' and (a->>'orderId')::int in (select (o->>'id')::int from ord)),
  so as (select data s from ao_docs where key = 'soc')
  select jsonb_build_object(
    'clients', coalesce((select jsonb_agg(c) from cl), '[]'::jsonb),
    'orders',  coalesce((select jsonb_agg(o) from ord), '[]'::jsonb),
    'avoirs',  coalesce((select jsonb_agg(a) from av), '[]'::jsonb),
    'soc',     coalesce((select s from so), '{}'::jsonb))
$$;
revoke all on function public.ao_my_invoices() from public, anon;
grant execute on function public.ao_my_invoices() to authenticated;
