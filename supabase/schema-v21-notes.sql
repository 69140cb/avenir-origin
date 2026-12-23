-- Avenir Origin · v21 : notes de la gestion — « Équipe » (lues par l'équipe, jamais par les clients) et « Perso » (lues par leur auteur seul)
create table if not exists public.ao_notes (
  id bigserial primary key,
  at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  author_id uuid not null default auth.uid(),
  author_name text,
  scope text not null check (scope in ('team','perso')),
  body text not null check (char_length(body) between 1 and 5000),
  pinned boolean not null default false,
  done boolean not null default false,
  link jsonb
);
create index if not exists ao_notes_scope on public.ao_notes (scope, at desc);
alter table public.ao_notes enable row level security;
drop policy if exists nt_r on public.ao_notes;
create policy nt_r on public.ao_notes for select to authenticated using ((scope = 'team' and ao_is_member()) or (scope = 'perso' and author_id = auth.uid() and ao_is_member()));
drop policy if exists nt_i on public.ao_notes;
create policy nt_i on public.ao_notes for insert to authenticated with check (ao_is_member() and author_id = auth.uid());
drop policy if exists nt_u on public.ao_notes;
create policy nt_u on public.ao_notes for update to authenticated using ((scope = 'team' and ao_is_member()) or (scope = 'perso' and author_id = auth.uid()))
  with check ((scope = 'team' and ao_is_member()) or (scope = 'perso' and author_id = auth.uid()));
drop policy if exists nt_d on public.ao_notes;
create policy nt_d on public.ao_notes for delete to authenticated using ((scope = 'team' and ao_is_member()) or (scope = 'perso' and author_id = auth.uid()));
revoke all on public.ao_notes from anon;
grant select, insert, update, delete on public.ao_notes to authenticated;
grant usage, select on sequence public.ao_notes_id_seq to authenticated;
grant select, insert, update, delete on public.ao_notes to service_role;
-- une note perso ne peut pas devenir une note d'équipe d'un autre auteur, ni changer d'auteur
create or replace function public.ao_notes_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.author_id := old.author_id; new.at := old.at;
    if old.scope = 'perso' and new.scope <> 'perso' and old.author_id <> auth.uid() then raise exception 'note perso'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists ao_notes_guard on public.ao_notes;
create trigger ao_notes_guard before insert or update on public.ao_notes for each row execute function public.ao_notes_guard();
select 'v21 ok' as resultat;
