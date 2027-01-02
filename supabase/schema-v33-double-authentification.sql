-- v33 · Double authentification contrôlée par la base (02/01/2027)
-- Dès qu'un compte a activé le code à 6 chiffres, le mot de passe (ou Face ID) seul ne donne plus accès à la gestion.
-- Sans effet pour les comptes qui ne l'ont pas activé, sauf si « Exiger pour toute l'équipe » est coché.
begin;
create or replace function public.ao_mfa_state() returns jsonb language sql stable security definer set search_path = public, auth as $f$
 select jsonb_build_object(
  'aal2', coalesce(auth.jwt() ->> 'aal', '') = 'aal2',
  'on', exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
  'req', coalesce((select (d.data ->> 'mfaReq') = 'true' from ao_docs d where d.key = 'soc'), false))
$f$;
create or replace function public.ao_mfa_ok() returns boolean language sql stable security definer set search_path = public, auth as $f$
 select auth.uid() is null or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
  or not (exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
   or coalesce((select (d.data ->> 'mfaReq') = 'true' from ao_docs d where d.key = 'soc'), false))
$f$;
revoke all on function public.ao_mfa_state(), public.ao_mfa_ok() from public, anon;
grant execute on function public.ao_mfa_state(), public.ao_mfa_ok() to authenticated, service_role;
create or replace function public.ao_is_member() returns boolean language sql stable security definer set search_path to 'public' as $f$
 select exists(select 1 from ao_members where user_id = auth.uid() and active and role not in ('Client','Client pro')) and ao_mfa_ok()
$f$;
create or replace function public.ao_is_leader() returns boolean language sql stable security definer set search_path to 'public' as $f$
 select exists (select 1 from ao_members where user_id = auth.uid() and active and role in ('Gérant','Directeur général')) and ao_mfa_ok()
$f$;
create or replace function public.ao_is_president() returns boolean language sql stable security definer set search_path to 'public' as $f$
 select exists (select 1 from ao_members where user_id = auth.uid() and active and role = 'Gérant') and ao_mfa_ok()
$f$;
create or replace function public.ao_is_manager() returns boolean language sql stable security definer set search_path to 'public' as $f$
 select coalesce(ao_role() = 'Gérant', false) and ao_mfa_ok()
$f$;
commit;
