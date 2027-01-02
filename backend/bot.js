// Écrit dans le chat Twitch avec le compte autorisé dans Gestion.
import { randomBytes } from "node:crypto";
import { call } from "./db.js";

const { TWITCH_CLIENT_ID: ID, TWITCH_CLIENT_SECRET: SECRET, TWITCH_CHANNEL = "laprune88", PORT = 3000 } = process.env;
const REDIRECT = `${process.env.RENDER_EXTERNAL_URL ?? `http://localhost:${PORT}`}/bot/callback`;
const states = new Map();
let access = null, channelId = null;

const account = async () => (await call("bot_account?id=eq.1")).data[0];
const save = (row) => call("bot_account?on_conflict=id", { method: "POST", prefer: "resolution=merge-duplicates", body: { id: 1, ...row } });
async function request(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  const data = await res.json();
  if (!res.ok) throw new Error(`Twitch ${res.status} : ${data.message}`);
  return data;
}
const token = (params) => request("https://id.twitch.tv/oauth2/token", { method: "POST", body: new URLSearchParams({ client_id: ID, client_secret: SECRET, ...params }) });

export async function sendChat(message) {
  const bot = ID && SECRET && (await account());
  if (!bot) throw new Error("Aucun compte robot connecté (Gestion, Réponses du robot).");
  if (!access || Date.now() > access.until) {
    const t = await token({ grant_type: "refresh_token", refresh_token: bot.refresh_token });
    access = { value: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
    await save({ twitch_id: bot.twitch_id, login: bot.login, refresh_token: t.refresh_token });
  }
  const headers = { Authorization: `Bearer ${access.value}`, "Client-Id": ID, "Content-Type": "application/json" };
  channelId ??= (await request(`https://api.twitch.tv/helix/users?login=${encodeURIComponent(TWITCH_CHANNEL)}`, { headers })).data[0]?.id;
  const sent = await request("https://api.twitch.tv/helix/chat/messages", { method: "POST", headers,
    body: JSON.stringify({ broadcaster_id: channelId, sender_id: bot.twitch_id, message: message.slice(0, 500) }) });
  if (!sent.data[0].is_sent) throw new Error(`Twitch a refusé le message : ${sent.data[0].drop_reason?.message}`);
}

export function botRoutes(app, need, safe, front) {
  app.get("/api/admin/bot", need("messages"), safe(async (req, res) =>
    res.json({ ready: Boolean(ID && SECRET), login: (await account())?.login ?? null, redirect: REDIRECT, channel: TWITCH_CHANNEL })));

  app.post("/api/admin/bot/connect", need("messages"), safe(async (req, res) => {
    if (!ID || !SECRET) return res.status(503).json({ error: "Ajoute TWITCH_CLIENT_ID et TWITCH_CLIENT_SECRET dans Render." });
    const state = randomBytes(24).toString("hex");
    states.set(state, Date.now() + 600_000);
    const query = new URLSearchParams({ client_id: ID, redirect_uri: REDIRECT, response_type: "code", scope: "user:write:chat", state, force_verify: "true" });
    res.json({ url: `https://id.twitch.tv/oauth2/authorize?${query}` });
  }));

  // « state » à usage unique : seule une demande lancée par un admin est acceptée.
  app.get("/bot/callback", async (req, res) => {
    const { code, state } = req.query;
    const expires = states.get(state);
    states.delete(state);
    try {
      if (!expires || Date.now() > expires || typeof code !== "string") throw new Error("Demande expirée ou refusée.");
      const t = await token({ grant_type: "authorization_code", code, redirect_uri: REDIRECT });
      const who = await request("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: `OAuth ${t.access_token}` } });
      await save({ twitch_id: who.user_id, login: who.login, refresh_token: t.refresh_token });
      access = null;
      res.redirect(`${front}/admin.html`);
    } catch (err) {
      console.error(err.message);
      res.status(400).type("text/plain; charset=utf-8").send("Connexion du robot impossible. Recommence depuis Gestion.");
    }
  });
}
