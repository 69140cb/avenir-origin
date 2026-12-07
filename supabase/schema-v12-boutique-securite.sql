-- Avenir Origin · v12 : commandes de la boutique protégées contre les envois abusifs
-- 1. Taille maximale d'une commande (≈ 20 Ko)
alter table public.ao_inbox drop constraint if exists ao_inbox_taille;
alter table public.ao_inbox add constraint ao_inbox_taille check (octet_length(payload::text) < 20000 and jsonb_typeof(payload) = 'object') not valid;

-- 2. Anti-inondation : 5 commandes max par e-mail en 10 min, 60 au total par heure
create or replace function public.ao_inbox_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(new.payload->>'email', ''));
begin
  if em !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'e-mail invalide'; end if;
  if jsonb_typeof(new.payload->'lines') <> 'array' or jsonb_array_length(new.payload->'lines') not between 1 and 50 then raise exception 'commande invalide'; end if;
  if (select count(*) from ao_inbox where created_at > now() - interval '10 minutes' and lower(payload->>'email') = em) >= 5 then raise exception 'trop de commandes, réessayez plus tard'; end if;
  if (select count(*) from ao_inbox where created_at > now() - interval '1 hour') >= 60 then raise exception 'boutique momentanément saturée, réessayez plus tard'; end if;
  new.handled := false;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists ao_inbox_guard on public.ao_inbox;
create trigger ao_inbox_guard before insert on public.ao_inbox for each row execute function public.ao_inbox_guard();
select 'ok' as resultat;
