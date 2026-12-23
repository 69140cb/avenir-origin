-- Avenir Origin · v19 : signature électronique des devis + alertes (gestion, e-mail, téléphone)
create extension if not exists pgcrypto;
create table if not exists public.ao_sign (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by text,
  doc_id bigint, num text,
  client_name text, client_email text,
  ttc numeric, valid_until date,
  payload jsonb not null default '{}'::jsonb,      -- ce que voit le client : lignes, photos, totaux, conditions
  pdf_path text, sha256 text,                      -- PDF d'origine (bucket ao-files) et son empreinte
  status text not null default 'envoye',           -- envoye / ouvert / signe / refuse / annule
  opened_at timestamptz, signed_at timestamptz, refused_at timestamptz,
  signer_name text, signer_role text, sig_png text,
  ip text, ua text, refuse_reason text,
  code_hash text, code_exp timestamptz, code_tries int not null default 0, code_sent int not null default 0,
  signed_path text
);
create index if not exists ao_sign_doc on public.ao_sign (doc_id);
alter table public.ao_sign enable row level security;
drop policy if exists sg_r on public.ao_sign;
create policy sg_r on public.ao_sign for select to authenticated using (ao_is_member());
drop policy if exists sg_u on public.ao_sign;
create policy sg_u on public.ao_sign for update to authenticated using (ao_is_member()) with check (status in ('envoye','ouvert','annule','signe','refuse'));
revoke all on public.ao_sign from anon;

-- Alertes de l'équipe (affichées dans la gestion, envoyées par e-mail et sur le téléphone)
create table if not exists public.ao_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null,              -- devis_ouvert / devis_signe / devis_refuse / commande / paiement / client / facture_recue
  title text not null, body text, ref text, link text,
  seen boolean not null default false,
  pushed boolean not null default false
);
create index if not exists ao_events_at on public.ao_events (at desc);
alter table public.ao_events enable row level security;
drop policy if exists ev_r on public.ao_events;
create policy ev_r on public.ao_events for select to authenticated using (ao_is_member());
drop policy if exists ev_u on public.ao_events;
create policy ev_u on public.ao_events for update to authenticated using (ao_is_member());
revoke all on public.ao_events from anon;
