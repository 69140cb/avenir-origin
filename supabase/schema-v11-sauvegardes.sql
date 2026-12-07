-- Avenir Origin · v11 : sauvegarde automatique chaque nuit (3 h, heure de Paris en hiver) + restauration par le dirigeant
create table if not exists public.ao_backups (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null default 'auto',     -- auto / manuelle / avant restauration
  who text,
  data jsonb not null
);
alter table public.ao_backups enable row level security;
drop policy if exists b_read on public.ao_backups;
create policy b_read on public.ao_backups for select to authenticated using (ao_is_leader());
grant select on public.ao_backups to authenticated;
grant all on public.ao_backups to service_role;

-- Copie complète de toutes les rubriques (sauf le catalogue public, recalculé) + la liste des comptes (sans mot de passe)
create or replace function public.ao_backup(p_kind text default 'manuelle', p_who text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if auth.uid() is not null and not ao_is_leader() then raise exception 'réservé au dirigeant'; end if;
  insert into ao_backups(kind, who, data)
    select coalesce(p_kind, 'manuelle'), p_who,
      jsonb_build_object('docs', coalesce((select jsonb_object_agg(key, data) from ao_docs where key <> 'public_catalog'), '{}'::jsonb),
                         'members', coalesce((select jsonb_agg(to_jsonb(m) - 'user_id') from ao_members m), '[]'::jsonb))
    returning id into n;
  -- on garde les 35 dernières sauvegardes automatiques (environ un mois) ; les manuelles restent
  delete from ao_backups where kind = 'auto' and id not in (select id from ao_backups where kind = 'auto' order by at desc limit 35);
  return n;
end $$;
revoke all on function public.ao_backup(text, text) from public, anon;
grant execute on function public.ao_backup(text, text) to authenticated;

-- Liste légère (sans le contenu)
create or replace function public.ao_backup_list()
returns table(id bigint, at timestamptz, kind text, who text, taille int) language sql stable security definer set search_path = public as $$
  select b.id, b.at, b.kind, b.who, length(b.data::text) from ao_backups b where ao_is_leader() order by b.at desc limit 60
$$;
revoke all on function public.ao_backup_list() from public, anon;
grant execute on function public.ao_backup_list() to authenticated;

-- Restauration (Président uniquement) : sauvegarde de l'état actuel d'abord, puis remise des rubriques choisies
create or replace function public.ao_restore(p_id bigint, p_keys text[], p_who text default null)
returns int language plpgsql security definer set search_path = public as $$
declare b jsonb; k text; n int := 0;
begin
  if not ao_is_manager() then raise exception 'réservé au Président'; end if;
  select data->'docs' into b from ao_backups where id = p_id;
  if b is null then raise exception 'sauvegarde introuvable'; end if;
  perform ao_backup('avant restauration', p_who);
  for k in select jsonb_object_keys(b) loop
    if p_keys is null or k = any(p_keys) then
      insert into ao_docs(key, data, updated_at) values (k, b->k, now())
        on conflict (key) do update set data = excluded.data, updated_at = now();
      insert into ao_history(who, key, item, action, label) values (p_who, k, null, 'restauration', 'sauvegarde n° ' || p_id);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.ao_restore(bigint, text[], text) from public, anon;
grant execute on function public.ao_restore(bigint, text[], text) to authenticated;

-- Tâche planifiée chaque nuit à 2 h UTC (3 h à Paris en hiver, 4 h en été)
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'ao-sauvegarde-nuit';
select cron.schedule('ao-sauvegarde-nuit', '0 2 * * *', $$select public.ao_backup('auto', 'sauvegarde automatique')$$);
-- première sauvegarde tout de suite
select public.ao_backup('auto', 'mise en service') as premiere_sauvegarde;
