-- 1.5.0 : classement. À exécuter dans Supabase (SQL Editor). Peut être relancé.
create or replace view public.leaderboard with (security_invoker = true) as
select p.twitch_user_id, p.username,
  (select count(*) from public.games g where g.winner_id = p.twitch_user_id)::int as wins,
  (select count(*) from public.game_paths gp where gp.twitch_user_id = p.twitch_user_id)::int as games,
  (select coalesce(sum(gp.step), 0) from public.game_paths gp where gp.twitch_user_id = p.twitch_user_id)::int as steps
from public.players p;
revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to service_role;
