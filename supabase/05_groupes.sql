-- 1.4.0 : groupes et droits. À exécuter dans Supabase (SQL Editor). Peut être relancé.
create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  color       text not null default '#f5cc55',
  permissions text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id       uuid not null references public.groups(id) on delete cascade,
  twitch_user_id text not null references public.players(twitch_user_id) on delete cascade,
  primary key (group_id, twitch_user_id)
);
alter table public.groups        enable row level security;
alter table public.group_members enable row level security;
revoke all on public.groups, public.group_members from anon, authenticated;
grant select, insert, update, delete on public.groups, public.group_members to service_role;

insert into public.groups (name, description, color, permissions) values
  ('Modos', 'Pilotent la chasse', '#7fc4a0', '{game.view,game.control}'),
  ('Admins', 'Gèrent joueurs, groupes et robot', '#db9b9b', '{game.view,game.control,users.view,users.members,groups,messages}')
on conflict (name) do nothing;

-- Les anciens modos passent dans le groupe Modos. Les « admin » restent super admins.
insert into public.group_members (group_id, twitch_user_id)
select g.id, r.twitch_user_id from public.roles r join public.groups g on g.name = 'Modos' where r.role = 'modo'
on conflict do nothing;
delete from public.roles where role = 'modo';

-- Permettre la suppression d'un joueur.
alter table public.roles drop constraint if exists roles_twitch_user_id_fkey,
  add constraint roles_twitch_user_id_fkey foreign key (twitch_user_id) references public.players(twitch_user_id) on delete cascade;
alter table public.game_paths drop constraint if exists game_paths_twitch_user_id_fkey,
  add constraint game_paths_twitch_user_id_fkey foreign key (twitch_user_id) references public.players(twitch_user_id) on delete cascade;
alter table public.games drop constraint if exists games_winner_id_fkey,
  add constraint games_winner_id_fkey foreign key (winner_id) references public.players(twitch_user_id) on delete set null;
alter table if exists public.test_claims drop constraint if exists test_claims_twitch_user_id_fkey;
