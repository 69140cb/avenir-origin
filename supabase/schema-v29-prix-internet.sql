-- Avenir Origin · v29 (29/12/2026) : meilleur prix trouvé sur internet, lisible par le Président seul
create table if not exists public.ao_prix_web (
  pid bigint primary key,
  ref text not null,
  seller text not null,
  price_ttc numeric(10,2) not null check (price_ttc > 0),
  url text not null check (url like 'https://%'),
  sites int not null default 1,
  checked_at date not null default current_date
);
alter table public.ao_prix_web enable row level security;
revoke all on public.ao_prix_web from anon, authenticated;
grant select on public.ao_prix_web to authenticated;
grant all on public.ao_prix_web to service_role;
create or replace function public.ao_is_president() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from ao_members where user_id = auth.uid() and active and role = 'Gérant')
$$;
revoke all on function public.ao_is_president() from public, anon;
grant execute on function public.ao_is_president() to authenticated;
drop policy if exists px_r on public.ao_prix_web;
create policy px_r on public.ao_prix_web for select to authenticated using (public.ao_is_president());
