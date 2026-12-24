-- v26 · E-mails des documents avec pièces jointes (comme Dolibarr) : copie, copie cachée, pièces jointes { bucket, path, name }
alter table public.ao_mail_queue add column if not exists cc text, add column if not exists bcc text, add column if not exists att jsonb;
select 'v26 ok' as etat;
