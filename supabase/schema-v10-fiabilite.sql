-- Avenir Origin · v10 : fiabilité des enregistrements à plusieurs
-- 1. Numéro de version par rubrique (rev) : un enregistrement n'écrase jamais une version plus récente
-- 2. Journal « qui a modifié quoi et quand » (ao_history)
alter table public.ao_docs add column if not exists rev bigint not null default 0;

create table if not exists public.ao_history (
  id bigserial primary key,
  at timestamptz not null default now(),
  uid uuid default auth.uid(),
  who text,
  key text not null,
  item text,
  action text not null,          -- ajout / modification / suppression
  label text
);
create index if not exists ao_history_at on public.ao_history (at desc);
alter table public.ao_history enable row level security;
drop policy if exists h_read on public.ao_history;
create policy h_read on public.ao_history for select to authenticated using (ao_is_member());
drop policy if exists h_write on public.ao_history;
create policy h_write on public.ao_history for insert to authenticated with check (ao_is_member());
grant select, insert on public.ao_history to authenticated;
grant usage, select on sequence public.ao_history_id_seq to authenticated;
grant all on public.ao_history to service_role;

-- Toute autre écriture (ancienne version de l'appli encore ouverte, SQL) fait aussi avancer la version
create or replace function public.ao_docs_bump() returns trigger language plpgsql as $$
begin
  if new.rev is not distinct from old.rev then new.rev := old.rev + 1; end if;
  return new;
end $$;
drop trigger if exists ao_docs_bump on public.ao_docs;
create trigger ao_docs_bump before update on public.ao_docs for each row execute function public.ao_docs_bump();

-- Enregistre une rubrique seulement si personne ne l'a modifiée depuis la version lue (p_rev).
-- Renvoie la nouvelle version, ou null s'il faut d'abord fusionner avec la version du serveur.
-- security invoker : les règles d'accès (RLS) de ao_docs s'appliquent normalement.
create or replace function public.ao_save(p_key text, p_data jsonb, p_rev bigint, p_log jsonb default '[]'::jsonb, p_who text default null)
returns bigint language plpgsql security invoker set search_path = public as $$
declare n bigint;
begin
  if p_rev < 0 then
    insert into ao_docs(key, data, rev, updated_at) values (p_key, p_data, 1, now()) on conflict (key) do nothing returning rev into n;
  else
    update ao_docs set data = p_data, rev = rev + 1, updated_at = now() where key = p_key and rev = p_rev returning rev into n;
  end if;
  if n is null then return null; end if;
  insert into ao_history(who, key, item, action, label)
    select p_who, p_key, l->>'item', l->>'action', left(l->>'label', 200) from jsonb_array_elements(coalesce(p_log, '[]'::jsonb)) l;
  return n;
end $$;
revoke all on function public.ao_save(text, jsonb, bigint, jsonb, text) from public, anon;
grant execute on function public.ao_save(text, jsonb, bigint, jsonb, text) to authenticated;
select 'ok' as resultat;
