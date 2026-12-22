-- v18 (22/12/2026) : le catalogue (table ao_products, 32 000 produits) n'était pas dans la sauvegarde de nuit (ao_backups = rubriques seulement).
-- Copie complète du catalogue chaque nuit à 2 h 15, on garde les 3 dernières nuits (≈ 20 Mo chacune).
create table if not exists public.ao_products_bak (
  bak_on date not null,
  id bigint not null,
  data jsonb,
  deleted boolean,
  updated_at timestamptz,
  primary key (bak_on, id)
);
alter table public.ao_products_bak enable row level security;
revoke all on public.ao_products_bak from anon, authenticated;
grant all on public.ao_products_bak to service_role;

create or replace function public.ao_backup_products()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from ao_products_bak where bak_on = current_date;
  insert into ao_products_bak(bak_on, id, data, deleted, updated_at)
    select current_date, id, data, deleted, updated_at from ao_products;
  get diagnostics n = row_count;
  delete from ao_products_bak where bak_on not in (select distinct bak_on from ao_products_bak order by bak_on desc limit 3);
  return n;
end $$;
revoke all on function public.ao_backup_products() from public, anon, authenticated;

select cron.unschedule('ao-sauvegarde-produits') where exists (select 1 from cron.job where jobname = 'ao-sauvegarde-produits');
select cron.schedule('ao-sauvegarde-produits', '15 2 * * *', 'select public.ao_backup_products()');
