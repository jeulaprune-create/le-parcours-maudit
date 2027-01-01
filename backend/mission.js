import { call, getPlayer } from "./db.js";
import { MISSIONS } from "./missions-list.js";

const WINDOW = 120_000;

async function current() {
  const m = (await call("test_missions?closed_at=is.null&limit=1")).data[0];
  if (!m) return null;
  const left = m.validated_at ? Date.parse(m.validated_at) + WINDOW - Date.now() : 0;
  const claims = (await call(`test_claims?mission_id=eq.${m.id}&select=twitch_user_id,players(username)&order=claimed_at`)).data;
  return { id: m.id, text: MISSIONS[m.number - 1], remaining: Math.max(0, Math.ceil(left / 1000)), claims };
}
const patch = (id, body) => call(`test_missions?id=eq.${id}`, { method: "PATCH", body });

export function missionRoutes(app, need, safe) {
  const player = need("joueur", "modo", "admin");
  const staff = need("modo", "admin");

  const view = async (userId) => {
    const m = await current();
    if (!m) return { active: false };
    return {
      active: true, text: m.text, remaining: m.remaining,
      registered: Boolean(await getPlayer(`twitch_user_id=eq.${userId}`)),
      claimed: m.claims.some((c) => c.twitch_user_id === userId),
    };
  };
  app.get("/api/mission", player, safe(async (req, res) => res.json(await view(req.user.id))));

  app.post("/api/mission/claim", player, safe(async (req, res) => {
    const m = await current();
    if (!m || !m.remaining) return res.status(409).json({ error: "Trop tard, ou rien à valider." });
    if (!(await getPlayer(`twitch_user_id=eq.${req.user.id}`))) return res.status(403).json({ error: "Tape !init dans le chat d’abord." });
    await call("test_claims?on_conflict=mission_id,twitch_user_id", {
      method: "POST", prefer: "resolution=ignore-duplicates", body: { mission_id: m.id, twitch_user_id: req.user.id },
    });
    res.json(await view(req.user.id));
  }));

  const modView = async () => {
    const m = await current();
    return { missions: MISSIONS, mission: m && { text: m.text, remaining: m.remaining, claims: m.claims.map((c) => c.players?.username) } };
  };
  app.get("/api/mod/mission", staff, safe(async (req, res) => res.json(await modView())));

  app.post("/api/mod/mission", staff, safe(async (req, res) => {
    const { action, number } = req.body ?? {};
    const m = await current();
    if (action === "start") {
      if (m) return res.status(409).json({ error: "Terminez d’abord la mission en cours." });
      if (!Number.isInteger(number) || number < 1 || number > MISSIONS.length) return res.status(400).json({ error: "Mission invalide." });
      await call("test_missions", { method: "POST", body: { number, started_by: req.user.id } });
    } else if (!m) return res.status(409).json({ error: "Aucune mission en cours." });
    else if (action === "validate") await patch(m.id, { validated_at: new Date().toISOString() });
    else if (action === "close") await patch(m.id, { closed_at: new Date().toISOString() });
    else return res.status(400).json({ error: "Action inconnue." });
    res.json(await modView());
  }));
}
