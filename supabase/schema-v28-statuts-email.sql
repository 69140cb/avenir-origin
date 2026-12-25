-- Avenir Origin · v28 : statuts e-mail façon Brevo (pause choisie, quarantaine des inactifs, adresse invalide, réinscription confirmée)
-- ao_unsub reste la liste repoussoir : mode « stop » = ne plus jamais écrire (opposition, définitive).
-- Les autres modes ne sont pas des oppositions : « pause » (choisie par la personne, reprise à la date until),
-- « quarantaine » (n'ouvre plus rien, sort des campagnes), « invalide » (adresse qui ne reçoit pas).
alter table public.ao_unsub add column if not exists mode text not null default 'stop';
alter table public.ao_unsub add column if not exists until timestamptz;
alter table public.ao_unsub add column if not exists reason text;
alter table public.ao_unsub add column if not exists topics jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ao_unsub_mode_chk') then
    alter table public.ao_unsub add constraint ao_unsub_mode_chk check (mode in ('stop','pause','quarantaine','invalide'));
  end if;
end $$;

-- L'équipe peut : marquer « ne plus écrire » (demande par téléphone) ou « adresse invalide » ;
-- retirer seulement une quarantaine ou une adresse invalide. Une opposition (stop) ou une pause ne se lève que par la personne elle-même.
drop policy if exists un_w on public.ao_unsub;
create policy un_w on public.ao_unsub for insert to authenticated with check (ao_is_member() and mode in ('stop','invalide'));
drop policy if exists un_d on public.ao_unsub;
create policy un_d on public.ao_unsub for delete to authenticated using (ao_is_member() and mode in ('quarantaine','invalide'));
grant select, insert, delete on public.ao_unsub to authenticated;

-- E-mail « Voulez-vous continuer à nous lire ? » déjà envoyé (en attente de réaction)
create table if not exists public.ao_mail_reeng (email text primary key, sent_at timestamptz not null default now());
alter table public.ao_mail_reeng enable row level security;
drop policy if exists mr_r on public.ao_mail_reeng;
create policy mr_r on public.ao_mail_reeng for select to authenticated using (ao_is_member());
grant select on public.ao_mail_reeng to authenticated;

-- Demandes d'inscription / réinscription (double confirmation par e-mail = preuve de l'accord)
create table if not exists public.ao_optin (
  token uuid primary key default gen_random_uuid(),
  email text not null,
  at timestamptz not null default now(),
  confirmed_at timestamptz,
  source text,
  ip text
);
create index if not exists ao_optin_email on public.ao_optin (email);
alter table public.ao_optin enable row level security;
drop policy if exists oi_r on public.ao_optin;
create policy oi_r on public.ao_optin for select to authenticated using (ao_is_member());
grant select on public.ao_optin to authenticated;
grant all on public.ao_mail_reeng, public.ao_optin to service_role;

-- Inactifs : au moins 3 campagnes reçues, la première il y a plus de N mois, aucune ouverture ni clic depuis N mois
create or replace function public.ao_mail_inactive(p_months int)
returns table(email text) language sql security definer set search_path = public as $$
  with s as (select lower(to_email) e, count(*) n, min(sent_at) f from ao_mail_queue
             where kind = 'campagne' and status = 'envoye' and to_email is not null group by 1),
       g as (select lower(email) e, max(at) last from ao_mail_events where event in ('ouverture','clic') group by 1)
  select s.e from s left join g on g.e = s.e
  where s.n >= 3 and s.f < now() - make_interval(months => greatest(1, p_months))
    and (g.last is null or g.last < now() - make_interval(months => greatest(1, p_months)))
    and not exists (select 1 from ao_unsub u where u.email = s.e)
    and not exists (select 1 from ao_mail_reeng r where r.email = s.e)
  limit 300;
$$;
revoke all on function public.ao_mail_inactive(int) from public, anon, authenticated;
grant execute on function public.ao_mail_inactive(int) to service_role;

-- Dernière ouverture ou clic d'une liste d'adresses (pour sortir de quarantaine ou valider le réengagement)
create or replace function public.ao_mail_last_eng(p_emails text[])
returns table(email text, last timestamptz) language sql security definer set search_path = public as $$
  select lower(email), max(at) from ao_mail_events
  where event in ('ouverture','clic') and lower(email) = any(p_emails) group by 1;
$$;
revoke all on function public.ao_mail_last_eng(text[]) from public, anon, authenticated;
grant execute on function public.ao_mail_last_eng(text[]) to service_role;

select 'v28 ok' as etat;
