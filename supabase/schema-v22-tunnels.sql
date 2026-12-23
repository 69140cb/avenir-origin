-- Avenir Origin · v22 : tunnels de vente (relance de devis, panier abandonné, bienvenue, après achat, retour en stock, client inactif)
-- Tout tourne sur le serveur (fonction ao-tunnel toutes les 15 minutes), même gestion fermée.
create extension if not exists pgcrypto;

-- Une ligne = une personne dans un tunnel
create table if not exists public.ao_tun_runs (
  id bigserial primary key,
  tunnel text not null,                        -- devis / panier / bienvenue / apres / stock / inactif
  key text not null,                           -- ce qui l'a fait entrer (devis, panier, client, produit…)
  email text not null,
  name text, prenom text, client_id bigint, pro boolean not null default false,
  entered_at timestamptz not null default now(),
  step int not null default 0,                 -- prochaine étape à jouer
  next_at timestamptz,
  status text not null default 'en cours',     -- en cours / converti / sorti / fini
  exit_reason text, exited_at timestamptz,
  value numeric,                               -- montant HT gagné (devis signé, commande…)
  data jsonb not null default '{}'::jsonb,     -- numéro, articles, produit, e-mails envoyés…
  unique (tunnel, key)
);
create index if not exists ao_tun_runs_next on public.ao_tun_runs (status, next_at);
create index if not exists ao_tun_runs_email on public.ao_tun_runs (email);

-- Codes de réduction personnels (un seul usage, date limite)
create table if not exists public.ao_tun_codes (
  code text primary key,
  created_at timestamptz not null default now(),
  email text not null,
  pct numeric not null check (pct > 0 and pct <= 50),
  min_ht numeric not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz, used_ref text,
  tunnel text, run_id bigint
);
alter table public.ao_tun_codes add column if not exists used_ref text;
create index if not exists ao_tun_codes_email on public.ao_tun_codes (email);

-- Panier des clients connectés (pour la relance du panier abandonné et pour le retrouver sur un autre appareil)
create table if not exists public.ao_carts (
  user_id uuid primary key,
  email text not null,
  items jsonb not null default '[]'::jsonb,
  ht numeric not null default 0,
  updated_at timestamptz not null default now()
);

-- « Me prévenir du retour en stock » (clients connectés)
create table if not exists public.ao_stock_watch (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid not null, email text not null,
  pid bigint not null,
  done_at timestamptz,
  unique (user_id, pid)
);

alter table public.ao_tun_runs enable row level security;
alter table public.ao_tun_codes enable row level security;
alter table public.ao_carts enable row level security;
alter table public.ao_stock_watch enable row level security;

-- L'équipe lit tout (statistiques) et peut sortir quelqu'un d'un tunnel
drop policy if exists tr_r on public.ao_tun_runs;
create policy tr_r on public.ao_tun_runs for select to authenticated using (ao_is_member());
drop policy if exists tr_u on public.ao_tun_runs;
create policy tr_u on public.ao_tun_runs for update to authenticated using (ao_is_member()) with check (ao_is_member());
drop policy if exists tc_r on public.ao_tun_codes;
create policy tc_r on public.ao_tun_codes for select to authenticated using (ao_is_member() or lower(email) = lower(coalesce(auth.jwt()->>'email','')));
drop policy if exists tc_u on public.ao_tun_codes;
create policy tc_u on public.ao_tun_codes for update to authenticated using (ao_is_member()) with check (ao_is_member());
drop policy if exists ca_r on public.ao_carts;
create policy ca_r on public.ao_carts for select to authenticated using (user_id = auth.uid() or ao_is_member());
drop policy if exists sw_r on public.ao_stock_watch;
create policy sw_r on public.ao_stock_watch for select to authenticated using (user_id = auth.uid() or ao_is_member());

grant select, update on public.ao_tun_runs to authenticated;
grant select on public.ao_tun_codes, public.ao_carts, public.ao_stock_watch to authenticated;
grant update (used_at, used_ref) on public.ao_tun_codes to authenticated;
grant all on public.ao_tun_runs, public.ao_tun_codes, public.ao_carts, public.ao_stock_watch to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Enregistrer son panier (client connecté seulement : l'adresse vient du compte, jamais de la page)
create or replace function public.ao_cart_save(p_items jsonb, p_ht numeric)
returns void language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(auth.jwt()->>'email',''));
begin
  if auth.uid() is null or em = '' then return; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 50 then return; end if;
  insert into ao_carts(user_id, email, items, ht, updated_at)
  values (auth.uid(), em, p_items, greatest(0, least(coalesce(p_ht,0), 1000000)), now())
  on conflict (user_id) do update set items = excluded.items, ht = excluded.ht, email = excluded.email,
    updated_at = case when ao_carts.items = excluded.items then ao_carts.updated_at else now() end;
end $$;
revoke all on function public.ao_cart_save(jsonb, numeric) from public, anon;
grant execute on function public.ao_cart_save(jsonb, numeric) to authenticated;

create or replace function public.ao_cart_get()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select items from ao_carts where user_id = auth.uid()), '[]'::jsonb)
$$;
revoke all on function public.ao_cart_get() from public, anon;
grant execute on function public.ao_cart_get() to authenticated;

-- S'inscrire / se désinscrire à l'alerte de retour en stock d'un produit
create or replace function public.ao_stock_watch_set(p_pid bigint, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(auth.jwt()->>'email',''));
begin
  if auth.uid() is null or em = '' then return false; end if;
  if p_on then
    if (select count(*) from ao_stock_watch where user_id = auth.uid() and done_at is null) >= 30 then return false; end if;
    insert into ao_stock_watch(user_id, email, pid) values (auth.uid(), em, p_pid)
    on conflict (user_id, pid) do update set done_at = null, at = now();
  else
    delete from ao_stock_watch where user_id = auth.uid() and pid = p_pid;
  end if;
  return true;
end $$;
revoke all on function public.ao_stock_watch_set(bigint, boolean) from public, anon;
grant execute on function public.ao_stock_watch_set(bigint, boolean) to authenticated;

-- Statistiques des tunnels sans transférer les lignes
create or replace function public.ao_tun_stats()
returns table(tunnel text, entres int, en_cours int, convertis int, sortis int, finis int, valeur numeric)
language sql stable security definer set search_path = public as $$
  select r.tunnel, count(*)::int, count(*) filter (where status='en cours')::int, count(*) filter (where status='converti')::int,
         count(*) filter (where status='sorti')::int, count(*) filter (where status='fini')::int, coalesce(sum(value) filter (where status='converti'),0)
  from ao_tun_runs r where ao_is_member() group by r.tunnel
$$;
revoke all on function public.ao_tun_stats() from public, anon;
grant execute on function public.ao_tun_stats() to authenticated;

-- Le moteur des tunnels tourne toutes les 15 minutes
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'ao-tunnels';
select cron.schedule('ao-tunnels', '*/15 * * * *', $$select net.http_post(url := 'https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-tunnel?a=run', body := '{}'::jsonb, headers := '{"content-type":"application/json"}'::jsonb, timeout_milliseconds := 60000)$$);
select 'v22 ok' as resultat;
