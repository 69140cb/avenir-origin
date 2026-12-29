-- v31 (29/12/2026) : une commande ne peut plus être marquée « payée » depuis la page ; seul le serveur le peut
create or replace function public.ao_inbox_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(new.payload->>'email', ''));
begin
  if em !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'e-mail invalide'; end if;
  if jsonb_typeof(new.payload->'lines') <> 'array' or jsonb_array_length(new.payload->'lines') not between 1 and 50 then raise exception 'commande invalide'; end if;
  if (select count(*) from ao_inbox where created_at > now() - interval '10 minutes' and lower(payload->>'email') = em) >= 5 then raise exception 'trop de commandes, réessayez plus tard'; end if;
  if (select count(*) from ao_inbox where created_at > now() - interval '1 hour') >= 60 then raise exception 'boutique momentanément saturée, réessayez plus tard'; end if;
  -- Marques de paiement : seul le serveur (ao-pay, après vérification auprès de Stripe) peut les poser. Retirées de toute commande envoyée depuis un compte.
  if coalesce(nullif(current_setting('role', true), ''), 'none') not in ('service_role', 'none', 'postgres') then
    new.payload := new.payload - array['paid', 'sid', 'amount', 'pay', 'pct', 'promo'];
  end if;
  new.handled := false;
  new.created_at := now();
  return new;
end $$;
select 'v31 ok' as etat;
