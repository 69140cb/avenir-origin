-- Avenir Origin Suite : schéma Supabase (07/12/2026)
-- Membres de l'équipe (lien compte Supabase <-> rôle dans l'appli)
create table if not exists public.ao_members (
  id bigint generated always as identity primary key,
  email text unique not null,
  name text not null default '',
  role text not null default 'Commercial',
  active boolean not null default true,
  user_id uuid unique references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
-- Données de l'appli, une ligne par collection (produits, clients, commandes, compta…)
create table if not exists public.ao_docs (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
-- Commandes passées par les visiteurs de la boutique (sans compte)
create table if not exists public.ao_inbox (
  id bigint generated always as identity primary key,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  handled boolean not null default false
);

alter table public.ao_members enable row level security;
alter table public.ao_docs enable row level security;
alter table public.ao_inbox enable row level security;

-- Fonctions d'aide (security definer : lisent ao_members sans boucle RLS)
create or replace function public.ao_role() returns text language sql stable security definer set search_path = public as $$
  select role from ao_members where user_id = auth.uid() and active limit 1
$$;
create or replace function public.ao_is_member() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from ao_members where user_id = auth.uid() and active)
$$;
create or replace function public.ao_is_manager() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(ao_role() = 'Gérant', false)
$$;

-- Rattache le compte connecté à l'invitation qui porte le même e-mail (seuls les invités ont des droits)
create or replace function public.ao_claim() returns text language plpgsql security definer set search_path = public as $$
declare em text; r text;
begin
  if auth.uid() is null then return null; end if;
  select lower(email) into em from auth.users where id = auth.uid();
  update ao_members set user_id = auth.uid() where lower(email) = em and user_id is null;
  select role into r from ao_members where user_id = auth.uid() and active;
  return r;
end $$;
create or replace function public.ao_has_members() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from ao_members)
$$;

-- Règles d'accès
drop policy if exists m_read on public.ao_members;
create policy m_read on public.ao_members for select to authenticated using (ao_is_member());
drop policy if exists m_write on public.ao_members;
create policy m_write on public.ao_members for all to authenticated using (ao_is_manager()) with check (ao_is_manager());

drop policy if exists d_public on public.ao_docs;
create policy d_public on public.ao_docs for select to anon, authenticated using (key = 'public_catalog');
drop policy if exists d_read on public.ao_docs;
create policy d_read on public.ao_docs for select to authenticated using (ao_is_member());
drop policy if exists d_write on public.ao_docs;
create policy d_write on public.ao_docs for insert to authenticated with check (ao_is_member() and (key not in ('roles') or ao_is_manager()));
drop policy if exists d_update on public.ao_docs;
create policy d_update on public.ao_docs for update to authenticated using (ao_is_member()) with check (ao_is_member() and (key not in ('roles') or ao_is_manager()));
drop policy if exists d_delete on public.ao_docs;
create policy d_delete on public.ao_docs for delete to authenticated using (ao_is_manager());

drop policy if exists i_insert on public.ao_inbox;
create policy i_insert on public.ao_inbox for insert to anon, authenticated with check (true);
drop policy if exists i_read on public.ao_inbox;
create policy i_read on public.ao_inbox for select to authenticated using (ao_is_member());
drop policy if exists i_update on public.ao_inbox;
create policy i_update on public.ao_inbox for update to authenticated using (ao_is_member());

grant usage on schema public to anon, authenticated;
grant select on public.ao_docs to anon;
grant select, insert, update, delete on public.ao_docs to authenticated;
grant select, insert, update, delete on public.ao_members to authenticated;
grant insert on public.ao_inbox to anon;
grant select, insert, update on public.ao_inbox to authenticated;
grant execute on function public.ao_claim(), public.ao_role(), public.ao_is_member(), public.ao_is_manager() to authenticated;
grant execute on function public.ao_has_members() to anon, authenticated;

-- Le gérant est invité d'office
insert into public.ao_members(email, name, role) values ('cyril.badagee@avenir-origin.com','Cyril Badagee','Gérant') on conflict (email) do nothing;
