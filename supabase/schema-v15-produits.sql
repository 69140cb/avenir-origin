-- v15 : catalogue complet (≈ 32 000 produits Dolibarr) — une ligne par produit au lieu d'un seul bloc
create table if not exists public.ao_products (
  id bigint primary key,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  who text
);
create index if not exists ao_products_upd on public.ao_products (updated_at);
alter table public.ao_products enable row level security;
grant select, insert, update, delete on public.ao_products to authenticated;
grant all on public.ao_products to service_role;
drop policy if exists p_read on public.ao_products;
drop policy if exists p_ins on public.ao_products;
drop policy if exists p_upd on public.ao_products;
drop policy if exists p_del on public.ao_products;
create policy p_read on public.ao_products for select to authenticated using (ao_is_member());
create policy p_ins  on public.ao_products for insert to authenticated with check (ao_is_member());
create policy p_upd  on public.ao_products for update to authenticated using (ao_is_member()) with check (ao_is_member());
create policy p_del  on public.ao_products for delete to authenticated using (ao_is_member());
create or replace function public.ao_products_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists ao_products_touch on public.ao_products;
create trigger ao_products_touch before insert or update on public.ao_products for each row execute function public.ao_products_touch();
-- reprise des produits existants (ancien bloc « products »)
insert into public.ao_products (id, data)
select (e->>'id')::bigint, e from public.ao_docs d, jsonb_array_elements(d.data) e
where d.key = 'products' and jsonb_typeof(d.data) = 'array' and e ? 'id'
on conflict (id) do nothing;
