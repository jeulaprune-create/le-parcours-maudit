import { randomInt } from "node:crypto";
import { call, getPlayer } from "./db.js";
import { MISSIONS } from "./missions-list.js";

const STEPS = 8;
const rep = "return=representation";
const now = () => new Date().toISOString();
const left = (p) => Math.max(0, Math.ceil((Date.parse(p.pending_until ?? 0) - Date.now()) / 1000));
const latest = async () => (await call("games?order=created_at.desc&limit=1&select=*,players!winner_id(username)")).data[0];
const paths = async (game) => (await call(`game_paths?game_id=eq.${game}&select=*,players(username)&order=step.desc`)).data;
const draw = () => {
  const all = MISSIONS.map((_, i) => i + 1);
  for (let i = 0; i < STEPS; i++) { const j = i + randomInt(all.length - i); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, STEPS);
};
const info = (g) => g && { open: !g.ended_at, winner: g.players?.username ?? null, seconds: g.claim_seconds };

export function gameRoutes(app, need, safe) {
  const player = need();
  const viewer = need("game.view", "game.control");
  const staff = need("game.control");

  const view = async (id) => {
    const g = await latest();
    const p = g && (await call(`game_paths?game_id=eq.${g.id}&twitch_user_id=eq.${id}`)).data[0];
    return {
      game: info(g), inGame: Boolean(p), registered: Boolean(await getPlayer(`twitch_user_id=eq.${id}`)), step: p?.step ?? 0,
      mission: p && !g.ended_at ? MISSIONS[p.missions[p.step] - 1] ?? null : null,
      remaining: p && !g.ended_at ? left(p) : 0,
    };
  };
  app.get("/api/game", player, safe(async (req, res) => res.json(await view(req.user.id))));

  app.post("/api/game/join", player, safe(async (req, res) => {
    const g = await latest();
    if (!g || g.ended_at) return res.status(409).json({ error: "Aucune mission à rejoindre." });
    if (!(await getPlayer(`twitch_user_id=eq.${req.user.id}`))) return res.status(403).json({ error: "Tape !init dans le chat d’abord." });
    // Un double clic ne retire pas un nouveau parcours.
    await call("game_paths?on_conflict=game_id,twitch_user_id", {
      method: "POST", prefer: "resolution=ignore-duplicates", body: { game_id: g.id, twitch_user_id: req.user.id, missions: draw() },
    });
    res.json(await view(req.user.id));
  }));

  app.post("/api/game/claim", player, safe(async (req, res) => {
    const g = await latest();
    const mine = `game_paths?game_id=eq.${g?.id}&twitch_user_id=eq.${req.user.id}`;
    const p = g && !g.ended_at && (await call(mine)).data[0];
    if (!p || !left(p)) return res.status(409).json({ error: "Trop tard, ou rien à valider." });
    // Conditions dans la requête : impossible de valider deux fois la même étape.
    const done = (await call(`${mine}&step=eq.${p.step}&pending_until=gt.${now()}`, { method: "PATCH", prefer: rep, body: { step: p.step + 1, pending_until: null } })).data;
    if (done.length && p.step + 1 === STEPS)
      await call(`games?id=eq.${g.id}&ended_at=is.null`, { method: "PATCH", body: { winner_id: req.user.id, ended_at: now() } });
    res.json(await view(req.user.id));
  }));

  const modView = async () => {
    const g = await latest();
    const list = g ? await paths(g.id) : [];
    return {
      actions: MISSIONS, game: info(g),
      players: list.map((p) => ({ name: p.players?.username, step: p.step, missions: p.missions, remaining: g.ended_at ? 0 : left(p) })),
    };
  };
  app.get("/api/mod/game", viewer, safe(async (req, res) => res.json(await modView())));

  app.post("/api/mod/game", staff, safe(async (req, res) => {
    const { action, number, seconds } = req.body ?? {};
    let g = await latest();
    if (g?.ended_at) g = null;
    const validDelay = Number.isInteger(seconds) && seconds >= 10 && seconds <= 900;
    const fail = (msg) => res.status(409).json({ error: msg });

    if (action === "start") {
      if (g) return fail("Une mission est déjà en cours.");
      if (!validDelay) return fail("Délai : de 10 à 900 secondes.");
      await call("games", { method: "POST", body: { started_by: req.user.id, claim_seconds: seconds } });
    } else if (!g) return fail("Aucune mission en cours.");
    else if (action === "trigger") {
      const hit = (await paths(g.id)).filter((p) => p.missions[p.step] === number);
      const until = new Date(Date.now() + g.claim_seconds * 1000).toISOString();
      for (const step of new Set(hit.map((p) => p.step))) {
        const ids = hit.filter((p) => p.step === step).map((p) => p.twitch_user_id).join(",");
        await call(`game_paths?game_id=eq.${g.id}&step=eq.${step}&twitch_user_id=in.(${ids})`, { method: "PATCH", body: { pending_until: until } });
      }
    } else if (action === "cancel") await call(`game_paths?game_id=eq.${g.id}`, { method: "PATCH", body: { pending_until: null } });
    else if (action === "delay") {
      if (!validDelay) return fail("Délai : de 10 à 900 secondes.");
      await call(`games?id=eq.${g.id}`, { method: "PATCH", body: { claim_seconds: seconds } });
    } else if (action === "end") await call(`games?id=eq.${g.id}`, { method: "PATCH", body: { ended_at: now() } });
    else return fail("Action inconnue.");
    res.json(await modView());
  }));
}
