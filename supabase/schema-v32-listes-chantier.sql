-- v32 (29/12/2026) : listes de chantier des comptes pros (commande rapide)
-- Chaque compte connecté ne voit, ne crée, ne modifie et ne supprime que ses propres listes (100 au plus, 20 Ko par liste).
create table if not exists public.ao_lists (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array' and octet_length(lines::text) < 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ao_lists_user on public.ao_lists(user_id);
alter table public.ao_lists enable row level security;
drop policy if exists l_sel on public.ao_lists;
drop policy if exists l_ins on public.ao_lists;
drop policy if exists l_upd on public.ao_lists;
drop policy if exists l_del on public.ao_lists;
create policy l_sel on public.ao_lists for select to authenticated using (user_id = auth.uid());
create policy l_ins on public.ao_lists for insert to authenticated with check (user_id = auth.uid() and (select count(*) from public.ao_lists x where x.user_id = auth.uid()) < 100);
create policy l_upd on public.ao_lists for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy l_del on public.ao_lists for delete to authenticated using (user_id = auth.uid());
revoke all on public.ao_lists from anon;
grant select, insert, update, delete on public.ao_lists to authenticated;
select 'ok' as resultat;
