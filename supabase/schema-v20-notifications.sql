-- Avenir Origin · v20 : notifications sur le téléphone (Web Push) + alertes automatiques (commandes, paiements, nouveaux clients)
create table if not exists public.ao_push_subs (
  endpoint text primary key,
  created_at timestamptz not null default now(),
  user_id uuid, who text, device text,
  p256dh text not null, auth text not null,
  kinds text[] not null default array['devis_ouvert','devis_signe','devis_refuse','commande','paiement','client'],
  last_ok timestamptz, fails int not null default 0
);
alter table public.ao_push_subs enable row level security;
revoke all on public.ao_push_subs from anon, authenticated;
create table if not exists public.ao_kv (k text primary key, v text not null, at timestamptz not null default now());
alter table public.ao_kv enable row level security;
revoke all on public.ao_kv from anon, authenticated;

-- chaque nouvelle alerte part tout de suite vers les téléphones (fonction ao-push)
create or replace function public.ao_events_push() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(url := 'https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-push?a=send', body := jsonb_build_object('id', new.id), headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 15000);
  return new;
exception when others then return new;
end $$;
drop trigger if exists ao_events_push on public.ao_events;
create trigger ao_events_push after insert on public.ao_events for each row execute function public.ao_events_push();

-- alertes automatiques : commande en ligne / paiement par carte
create or replace function public.ao_inbox_event() returns trigger language plpgsql security definer set search_path = public as $$
declare p jsonb := new.payload; nm text := coalesce(nullif(p->>'name',''), p->>'email', 'Un client');
begin
  if coalesce((p->>'paid')::boolean, false) then
    insert into ao_events(kind,title,body,ref) values ('paiement', '💳 Paiement reçu : ' || coalesce(to_char((p->>'amount')::numeric, 'FM999G999D00'), '') || ' €', nm, new.id::text);
  else
    insert into ao_events(kind,title,body,ref) values ('commande', '🛒 Nouvelle commande en ligne', nm || coalesce(' · ' || nullif(p->>'city',''), ''), new.id::text);
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists ao_inbox_event on public.ao_inbox;
create trigger ao_inbox_event after insert on public.ao_inbox for each row execute function public.ao_inbox_event();

-- alerte : nouveau compte client
create or replace function public.ao_member_event() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role in ('Client','Client pro') then
    insert into ao_events(kind,title,body,ref) values ('client', '👤 Nouveau client inscrit', coalesce(nullif(new.company,''), new.name, '') || coalesce(' · ' || nullif(new.email,''), ''), new.id::text);
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists ao_member_event on public.ao_members;
create trigger ao_member_event after insert on public.ao_members for each row execute function public.ao_member_event();
select 'v20 ok' as resultat;
-- droits explicites (ce projet ne donne pas de droits par défaut aux nouvelles tables)
grant select, insert, update, delete on public.ao_sign, public.ao_events, public.ao_push_subs, public.ao_kv to service_role;
grant usage, select on sequence public.ao_events_id_seq to service_role;
grant select on public.ao_sign to authenticated;
grant select, update on public.ao_events to authenticated;
