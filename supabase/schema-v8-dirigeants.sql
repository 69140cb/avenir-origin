-- Avenir Origin · v8 : le Directeur général peut inviter des clients et voir le statut des comptes
create or replace function public.ao_is_leader() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from ao_members where user_id = auth.uid() and active and role in ('Gérant','Directeur général'))
$$;
grant execute on function public.ao_is_leader() to authenticated;
create or replace function public.ao_account_status() returns table(email text, last_sign_in timestamptz, must_change boolean, invited_at text)
language sql stable security definer set search_path = public, auth as $$
  select lower(u.email)::text, u.last_sign_in_at, coalesce((u.raw_user_meta_data->>'must_change')::boolean, false), u.raw_user_meta_data->>'invited_at'
  from auth.users u where public.ao_is_leader()
$$;
