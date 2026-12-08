-- Avenir Origin · v13 : module E-mailing (envoi par Brevo, suivi maison, désinscriptions, SMS)
create extension if not exists pgcrypto;
create table if not exists public.ao_mail_queue (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  send_after timestamptz not null default now(),
  kind text not null default 'campagne',          -- campagne / auto / test / sms
  campaign text,                                  -- identifiant de campagne ou d'automatisme
  to_email text, to_name text, to_phone text,
  client_id bigint,
  from_name text, from_email text, reply_to text,
  subject text, html text, sms text,
  status text not null default 'attente',         -- attente / envoye / erreur / ignore
  message_id text, error text, sent_at timestamptz,
  token uuid not null default gen_random_uuid(),
  by_who text
);
create index if not exists ao_mail_queue_wait on public.ao_mail_queue (status, send_after);
create index if not exists ao_mail_queue_camp on public.ao_mail_queue (campaign);
create unique index if not exists ao_mail_queue_token on public.ao_mail_queue (token);

create table if not exists public.ao_mail_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  qid bigint references public.ao_mail_queue(id) on delete cascade,
  campaign text, email text,
  event text not null,                            -- ouverture / clic / desinscription / erreur
  url text
);
create index if not exists ao_mail_events_camp on public.ao_mail_events (campaign, event);

create table if not exists public.ao_unsub (
  email text primary key,
  at timestamptz not null default now(),
  source text
);

alter table public.ao_mail_queue enable row level security;
alter table public.ao_mail_events enable row level security;
alter table public.ao_unsub enable row level security;
drop policy if exists mq_r on public.ao_mail_queue;
create policy mq_r on public.ao_mail_queue for select to authenticated using (ao_is_member());
drop policy if exists mq_w on public.ao_mail_queue;
create policy mq_w on public.ao_mail_queue for insert to authenticated with check (ao_is_member() and status = 'attente');
drop policy if exists mq_u on public.ao_mail_queue;
create policy mq_u on public.ao_mail_queue for update to authenticated using (ao_is_member() and status = 'attente') with check (status in ('attente','ignore'));
drop policy if exists me_r on public.ao_mail_events;
create policy me_r on public.ao_mail_events for select to authenticated using (ao_is_member());
drop policy if exists un_r on public.ao_unsub;
create policy un_r on public.ao_unsub for select to authenticated using (ao_is_member());
drop policy if exists un_w on public.ao_unsub;
create policy un_w on public.ao_unsub for insert to authenticated with check (ao_is_member());
grant select, insert, update on public.ao_mail_queue to authenticated;
grant usage, select on sequence public.ao_mail_queue_id_seq to authenticated;
grant select on public.ao_mail_events to authenticated;
grant select, insert on public.ao_unsub to authenticated;
grant all on public.ao_mail_queue, public.ao_mail_events, public.ao_unsub to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Statistiques par campagne (sans transférer tout le contenu)
create or replace function public.ao_mail_stats()
returns table(campaign text, total int, envoyes int, attente int, erreurs int, ouverts int, clics int, desinscrits int, dernier timestamptz)
language sql stable security definer set search_path = public as $$
  select q.campaign, count(*)::int, count(*) filter (where q.status='envoye')::int, count(*) filter (where q.status='attente')::int,
         count(*) filter (where q.status='erreur')::int,
         (select count(distinct e.qid) from ao_mail_events e where e.campaign = q.campaign and e.event='ouverture')::int,
         (select count(distinct e.qid) from ao_mail_events e where e.campaign = q.campaign and e.event='clic')::int,
         (select count(distinct e.qid) from ao_mail_events e where e.campaign = q.campaign and e.event='desinscription')::int,
         max(q.sent_at)
  from ao_mail_queue q where ao_is_member() and q.campaign is not null group by q.campaign
$$;
revoke all on function public.ao_mail_stats() from public, anon;
grant execute on function public.ao_mail_stats() to authenticated;

-- Envoi de la file toutes les 10 minutes (la fonction respecte la limite de 300 e-mails par jour du forfait gratuit)
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'ao-mail-envoi';
select cron.schedule('ao-mail-envoi', '*/10 * * * *', $$select net.http_post(url := 'https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-mail?a=run', body := '{}'::jsonb, headers := '{"content-type":"application/json"}'::jsonb)$$);
select 'ok' as resultat;
