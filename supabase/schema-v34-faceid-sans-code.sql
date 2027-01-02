-- v34 · Face ID / empreinte dispense du code à 6 chiffres (02/01/2027)
-- Une connexion par clé d'accès (Face ID, Touch ID, empreinte) prouve déjà l'appareil ET la personne :
-- elle vaut double authentification. Réglage « Face ID dispense du code » (soc.pkNoCode), activé par défaut.
-- Connexion par mot de passe : le code reste demandé comme avant.
begin;
create or replace function public.ao_mfa_pk() returns boolean language sql stable security definer set search_path = public, auth as $f$
 select coalesce((select (d.data ->> 'pkNoCode') is distinct from 'false' from ao_docs d where d.key = 'soc'), true)
  and exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a where a ->> 'method' = 'passkey')
$f$;
create or replace function public.ao_mfa_state() returns jsonb language sql stable security definer set search_path = public, auth as $f$
 select jsonb_build_object(
  'aal2', coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or ao_mfa_pk(),
  'pk', ao_mfa_pk(),
  'on', exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
  'req', coalesce((select (d.data ->> 'mfaReq') = 'true' from ao_docs d where d.key = 'soc'), false))
$f$;
create or replace function public.ao_mfa_ok() returns boolean language sql stable security definer set search_path = public, auth as $f$
 select auth.uid() is null or coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or ao_mfa_pk()
  or not (exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
   or coalesce((select (d.data ->> 'mfaReq') = 'true' from ao_docs d where d.key = 'soc'), false))
$f$;
revoke all on function public.ao_mfa_pk(), public.ao_mfa_state(), public.ao_mfa_ok() from public, anon;
grant execute on function public.ao_mfa_pk(), public.ao_mfa_state(), public.ao_mfa_ok() to authenticated, service_role;
commit;
