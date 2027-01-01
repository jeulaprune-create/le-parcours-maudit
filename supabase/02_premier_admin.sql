-- À exécuter APRÈS avoir tapé !init dans le chat avec votre compte.
-- Remplacez laprune88 si votre pseudo est différent. Le résultat doit montrer 1 ligne.
insert into public.roles (twitch_user_id, role, granted_by)
select twitch_user_id, 'admin', 'script SQL' from public.players where lower(username) = 'laprune88'
on conflict (twitch_user_id) do update set role = 'admin'
returning *;
