-- v17 (22/12/2026) : une commande en ligne exige un compte connecté, et l'e-mail de la commande doit être celui du compte
drop policy if exists i_insert on ao_inbox;
create policy i_insert on ao_inbox for insert to authenticated
  with check (lower(payload->>'email') = lower(auth.jwt()->>'email'));
revoke insert on ao_inbox from anon;
