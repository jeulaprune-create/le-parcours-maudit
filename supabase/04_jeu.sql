-- 1.3.0 : à exécuter une fois dans Supabase (SQL Editor)
create table if not exists public.games (
  id            uuid primary key default gen_random_uuid(),
  started_by    text not null,
  claim_seconds int not null default 120 check (claim_seconds between 10 and 900),
  winner_id     text references public.players(twitch_user_id),
  created_at    timestamptz not null default now(),
  ended_at      timestamptz
);
create unique index if not exists one_open_game on public.games ((true)) where ended_at is null;

create table if not exists public.game_paths (
  game_id        uuid not null references public.games(id) on delete cascade,
  twitch_user_id text not null references public.players(twitch_user_id),
  missions       int[] not null,
  step           int not null default 0 check (step between 0 and 8),
  pending_until  timestamptz,
  primary key (game_id, twitch_user_id)
);
alter table public.games      enable row level security;
alter table public.game_paths enable row level security;
revoke all on public.games, public.game_paths from anon, authenticated;
grant select, insert, update, delete on public.games, public.game_paths to service_role;
