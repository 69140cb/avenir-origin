-- Avenir Origin · v23 : prospection (contacts entrants des formulaires, pages d'arrivée, fenêtre de la boutique, réseaux sociaux)
create extension if not exists pgcrypto;

create table if not exists public.ao_leads (
  id bigserial primary key,
  at timestamptz not null default now(),
  email text not null,
  name text, phone text, company text, project text,
  source text not null default 'site',        -- fenetre / page / devis / instagram / facebook / autre
  campaign text,                              -- page d'arrivée, mot-clé, publicité…
  consent boolean not null default false,     -- accord pour recevoir conseils et offres
  pro boolean not null default false,
  handled boolean not null default false
);
create index if not exists ao_leads_email on public.ao_leads (lower(email));
create index if not exists ao_leads_at on public.ao_leads (at);
alter table public.ao_leads enable row level security;
drop policy if exists ld_r on public.ao_leads;
create policy ld_r on public.ao_leads for select to authenticated using (ao_is_member());
drop policy if exists ld_u on public.ao_leads;
create policy ld_u on public.ao_leads for update to authenticated using (ao_is_member()) with check (ao_is_member());
drop policy if exists ld_d on public.ao_leads;
create policy ld_d on public.ao_leads for delete to authenticated using (ao_is_member());
grant select, update, delete on public.ao_leads to authenticated;
grant all on public.ao_leads to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Dépôt d'un contact par un formulaire du site (visiteur sans compte) : contrôles et limites anti-abus ici
create or replace function public.ao_lead_add(p jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare em text := lower(trim(coalesce(p->>'email','')));
        src text := left(coalesce(nullif(p->>'source',''),'site'), 20);
begin
  if coalesce(p->>'hp','') <> '' then return true; end if;                       -- case piège pour robots
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(em) > 120 then return false; end if;
  if src not in ('fenetre','page','devis','site') then src := 'site'; end if;
  if (select count(*) from ao_leads where lower(email) = em and at > now() - interval '1 day') >= 3 then return true; end if;
  if (select count(*) from ao_leads where at > now() - interval '1 hour') >= 300 then return false; end if;
  insert into ao_leads(email, name, phone, company, project, source, campaign, consent, pro)
  values (em, left(p->>'name',120), left(p->>'phone',30), left(p->>'company',120), left(p->>'project',2000),
          src, left(p->>'campaign',60), coalesce((p->>'consent')::boolean,false), coalesce(nullif(p->>'company',''),'') <> '');
  return true;
end $$;
revoke all on function public.ao_lead_add(jsonb) from public;
grant execute on function public.ao_lead_add(jsonb) to anon, authenticated;

-- Alerte de l'équipe (cloche, e-mail, téléphone) à chaque demande de devis
create or replace function public.ao_lead_event() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source in ('devis','page') then
    begin
      insert into ao_events(kind, title, body) values ('client', '📝 Demande : ' || coalesce(nullif(new.name,''), new.email),
        coalesce(new.campaign,'') || case when coalesce(new.project,'') <> '' then ' · ' || left(new.project,140) else '' end);
    exception when others then null; end;
  end if;
  return new;
end $$;
drop trigger if exists ao_lead_event on public.ao_leads;
create trigger ao_lead_event after insert on public.ao_leads for each row execute function public.ao_lead_event();

select 'v23 ok' as resultat;
