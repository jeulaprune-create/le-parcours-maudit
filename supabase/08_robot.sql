-- 1.6.6 : compte qui écrit dans le chat. À exécuter dans Supabase (SQL Editor).
create table if not exists public.bot_account (
  id            int primary key default 1 check (id = 1),
  twitch_id     text not null,
  login         text not null,
  refresh_token text not null
);
alter table public.bot_account enable row level security;
revoke all on public.bot_account from anon, authenticated;
grant select, insert, update on public.bot_account to service_role;
