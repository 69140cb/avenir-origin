-- v2 (07/12/2026) : comptes uniques par la boutique ; clients et équipe dans ao_members
alter table public.ao_members add column if not exists company text not null default '';
alter table public.ao_members add column if not exists phone text not null default '';
alter table public.ao_members add column if not exists address text not null default '';
alter table public.ao_members add column if not exists cp text not null default '';
alter table public.ao_members add column if not exists city text not null default '';

-- « membre » = équipe interne (les clients n'ont aucun accès aux données de gestion)
create or replace function public.ao_is_member() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from ao_members where user_id = auth.uid() and active and role not in ('Client','Client pro'))
$$;

-- À la connexion : rattache l'invitation de même e-mail, sinon crée un compte « Client »
create or replace function public.ao_claim() returns text language plpgsql security definer set search_path = public as $$
declare em text; nm text; r text;
begin
  if auth.uid() is null then return null; end if;
  select lower(email), coalesce(raw_user_meta_data->>'name','') into em, nm from auth.users where id = auth.uid();
  update ao_members set user_id = auth.uid() where lower(email) = em and user_id is null;
  if not exists(select 1 from ao_members where user_id = auth.uid()) then
    insert into ao_members(email, name, role, user_id) values (em, nm, 'Client', auth.uid()) on conflict (email) do nothing;
  end if;
  select case when active then role else null end into r from ao_members where user_id = auth.uid();
  return r;
end $$;

-- Chacun lit sa propre fiche
drop policy if exists m_self on public.ao_members;
create policy m_self on public.ao_members for select to authenticated using (user_id = auth.uid());

-- Un client met à jour ses coordonnées (jamais son rôle)
create or replace function public.ao_update_profile(p_name text, p_company text, p_phone text, p_address text, p_cp text, p_city text) returns void language sql security definer set search_path = public as $$
  update ao_members set name = left(coalesce(p_name,''),120), company = left(coalesce(p_company,''),120), phone = left(coalesce(p_phone,''),40),
    address = left(coalesce(p_address,''),200), cp = left(coalesce(p_cp,''),12), city = left(coalesce(p_city,''),80)
  where user_id = auth.uid()
$$;

-- Un client lit ses commandes (validées dans la gestion + en attente de traitement)
create or replace function public.ao_my_orders() returns jsonb language sql stable security definer set search_path = public as $$
  with em as (select lower(email) e from auth.users where id = auth.uid()),
  cl as (select (c->>'id')::int id from ao_docs d cross join lateral jsonb_array_elements(d.data) c, em where d.key = 'clients' and lower(c->>'email') = em.e),
  ord as (select o from ao_docs d cross join lateral jsonb_array_elements(d.data) o where d.key = 'orders' and (o->>'client')::int in (select id from cl)),
  pend as (select jsonb_build_object('pending', true, 'date', i.created_at, 'lines', i.payload->'lines') o from ao_inbox i, em where not i.handled and lower(i.payload->>'email') = em.e)
  select jsonb_build_object('orders', coalesce((select jsonb_agg(o) from ord), '[]'::jsonb), 'pending', coalesce((select jsonb_agg(o) from pend), '[]'::jsonb))
$$;

grant execute on function public.ao_update_profile(text,text,text,text,text,text), public.ao_my_orders() to authenticated;
