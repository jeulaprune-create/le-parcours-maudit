-- 1.2.0 : à exécuter une fois dans Supabase (SQL Editor)
create table if not exists public.test_missions (
  id           uuid primary key default gen_random_uuid(),
  number       int not null check (number between 1 and 30),
  started_by   text not null,
  created_at   timestamptz not null default now(),
  validated_at timestamptz,
  closed_at    timestamptz
);
-- Une seule mission test ouverte à la fois.
create unique index if not exists one_open_test on public.test_missions ((true)) where closed_at is null;

create table if not exists public.test_claims (
  mission_id     uuid not null references public.test_missions(id) on delete cascade,
  twitch_user_id text not null references public.players(twitch_user_id),
  claimed_at     timestamptz not null default now(),
  primary key (mission_id, twitch_user_id)
);

alter table public.test_missions enable row level security;
alter table public.test_claims   enable row level security;
revoke all on public.test_missions, public.test_claims from anon, authenticated;
grant select, insert, update, delete on public.test_missions, public.test_claims to service_role;
