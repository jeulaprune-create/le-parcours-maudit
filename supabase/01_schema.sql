-- Le parcours maudit 1.1.0 : à exécuter une fois dans Supabase (SQL Editor)
create table if not exists public.players (
  id             uuid primary key default gen_random_uuid(),
  twitch_user_id text not null unique check (twitch_user_id ~ '^[0-9]{1,20}$'),
  username       text not null,
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now()
);

create table if not exists public.bot_messages (
  key        text primary key,
  template   text not null check (char_length(template) between 1 and 400),
  updated_at timestamptz not null default now()
);

-- Seul le serveur (clé secrète) peut lire et écrire.
alter table public.players      enable row level security;
alter table public.bot_messages enable row level security;
revoke all on public.players, public.bot_messages from anon, authenticated;
grant select, insert, update, delete on public.players, public.bot_messages to service_role;

-- Rôles : sans ligne ici, on est simplement joueur.
create table if not exists public.roles (
  twitch_user_id text primary key references public.players(twitch_user_id),
  role           text not null check (role in ('modo','admin')),
  granted_by     text not null,
  granted_at     timestamptz not null default now()
);
alter table public.roles enable row level security;
revoke all on public.roles from anon, authenticated;
grant select, insert, update, delete on public.roles to service_role;
