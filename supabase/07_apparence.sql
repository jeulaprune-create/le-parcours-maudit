-- 1.6.0 : apparence. À exécuter dans Supabase (SQL Editor). Peut être relancé.
create table if not exists public.site_settings (
  id    int primary key default 1 check (id = 1),
  theme jsonb not null default '{}'
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select, insert, update on public.site_settings to service_role;
-- Dossier public pour les images de fond téléversées.
insert into storage.buckets (id, name, public) values ('site', 'site', true) on conflict (id) do nothing;
