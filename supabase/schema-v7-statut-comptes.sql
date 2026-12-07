-- Avenir Origin · v7 : droits du rôle serveur + statut des comptes boutique (pastilles vert / orange / gris)
grant usage on schema public to service_role;
grant all on public.ao_members, public.ao_docs, public.ao_inbox to service_role;

create or replace function public.ao_account_status() returns table(email text, last_sign_in timestamptz, must_change boolean, invited_at text)
language sql stable security definer set search_path = public, auth as $$
  select lower(u.email)::text, u.last_sign_in_at, coalesce((u.raw_user_meta_data->>'must_change')::boolean, false), u.raw_user_meta_data->>'invited_at'
  from auth.users u where public.ao_is_manager()
$$;
revoke all on function public.ao_account_status() from public, anon;
grant execute on function public.ao_account_status() to authenticated;
select 'ok' as resultat;
