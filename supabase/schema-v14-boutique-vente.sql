-- v14 : produits « pros seulement » — catalogue séparé, lisible uniquement par les comptes Client pro (et l'équipe)
drop policy if exists d_pro on public.ao_docs;
create policy d_pro on public.ao_docs for select to authenticated
  using (key = 'pro_catalog' and (ao_role() = 'Client pro' or ao_is_member()));
