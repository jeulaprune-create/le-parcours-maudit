import express from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import * as db from "./db.js";
import { missionRoutes } from "./mission.js";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url)));
const { PORT = 3000, INIT_KEY } = process.env;
const FRONT_URL = (process.env.FRONT_URL ?? "http://localhost:5173").replace(/\/+$/, "");
if (!INIT_KEY) { console.error("Variable INIT_KEY manquante."); process.exit(1); }

const MESSAGES = {
  bienvenue: { label: "Nouveau joueur", text: "🦇 Bienvenue {pseudo} dans {jeu} ! Ton profil est créé." },
  deja: { label: "Déjà inscrit", text: "{pseudo}, ton profil existe déjà. 👻" },
  erreur: { label: "Problème technique", text: "{pseudo}, le parcours est brouillé. Réessaie dans une minute." },
};

const app = express();
app.use(express.json({ limit: "10kb" }));
// Seul le site Netlify peut appeler l’API depuis un navigateur.
app.use((req, res, next) => {
  res.set({ "Access-Control-Allow-Origin": FRONT_URL, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, PUT, POST" });
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const hash = (s) => createHash("sha256").update(s).digest();
const same = (a, b) => typeof a === "string" && Boolean(b) && timingSafeEqual(hash(a), hash(b));

const fill = (template, values) =>
  template.replace(/\{(\w+)\}/g, (tag, name) => (name in values ? values[name] : tag));

app.get("/init", async (req, res) => {
  res.type("text/plain; charset=utf-8");
  const { id, name, key } = req.query;
  if (!same(key, INIT_KEY)) return res.status(403).send("Accès refusé.");
  if (typeof id !== "string" || !/^\d{1,20}$/.test(id) || typeof name !== "string" || !/^\w{1,25}$/.test(name))
    return res.status(400).send("Données invalides.");

  let custom = {};
  try {
    custom = await db.getMessages();
    const isNew = await db.registerPlayer(id, name);
    const { total } = await db.listPlayers();
    const type = isNew ? "bienvenue" : "deja";
    res.send(fill(custom[type] ?? MESSAGES[type].text, {
      pseudo: name, jeu: "Le parcours maudit", site: FRONT_URL, nombre: total,
    }));
  } catch (err) {
    console.error(err.message);
    res.send(fill(custom.erreur ?? MESSAGES.erreur.text, {
      pseudo: name, jeu: "Le parcours maudit", site: FRONT_URL, nombre: "",
    }));
  }
});

app.get("/version", (req, res) => res.json({ version }));
app.get("/players", async (req, res) => {
  try { res.json(await db.listPlayers()); }
  catch (err) { console.error(err.message); res.status(503).json({ error: "Base indisponible." }); }
});

// Chaque route protégée vérifie l’identité et le rôle côté serveur.
const need = (...allowed) => async (req, res, next) => {
  try {
    const token = req.get("authorization")?.replace(/^Bearer /, "");
    const user = token && db.persistent ? await db.userFromToken(token) : null;
    if (!user) return res.status(401).json({ error: "Connectez-vous avec Twitch." });
    user.role = await db.getRole(user.id);
    if (!allowed.includes(user.role)) return res.status(403).json({ error: "Votre rôle ne permet pas cette action." });
    req.user = user;
    next();
  } catch (err) { console.error(err.message); res.status(503).json({ error: "Base indisponible." }); }
};
const safe = (handler) => (req, res) => handler(req, res).catch((err) => { console.error(err.message); res.status(503).json({ error: "Base indisponible." }); });

missionRoutes(app, need, safe);

app.get("/api/me", need("joueur", "modo", "admin"), safe(async (req, res) => {
  const player = await db.getPlayer(`twitch_user_id=eq.${req.user.id}`);
  res.json({ name: player?.username ?? req.user.name, role: req.user.role, since: player?.created_at ?? null });
}));
app.get("/api/mod/players", need("modo", "admin"), safe(async (req, res) => res.json(await db.listPlayers())));
app.get("/api/admin/roles", need("admin"), safe(async (req, res) => res.json(await db.listRoles())));
app.put("/api/admin/roles", need("admin"), safe(async (req, res) => {
  const name = String(req.body?.username ?? "").trim(), role = req.body?.role;
  if (!/^\w{1,25}$/.test(name) || !["joueur", "modo", "admin"].includes(role)) return res.status(400).json({ error: "Pseudo ou rôle invalide." });
  // ilike sans joker : _ est échappé.
  const player = await db.getPlayer(`username=ilike.${name.replaceAll("_", "\\_")}`);
  if (!player) return res.status(404).json({ error: "Ce joueur doit d’abord taper !init." });
  if (player.twitch_user_id === req.user.id) return res.status(400).json({ error: "Vous ne pouvez pas changer votre propre rôle." });
  await db.setRole(player.twitch_user_id, role, req.user.id);
  res.json({ ok: true });
}));

app.get("/api/admin/messages", need("admin"), async (req, res) => {
  try {
    const custom = await db.getMessages();
    res.json({
      persistent: db.persistent,
      messages: Object.entries(MESSAGES).map(([key, m]) => ({ key, label: m.label, template: custom[key] ?? m.text, original: m.text })),
    });
  } catch (err) { console.error(err.message); res.status(503).json({ error: "Base indisponible." }); }
});

app.put("/api/admin/messages", need("admin"), async (req, res) => {
  const clean = {};
  for (const key of Object.keys(MESSAGES)) {
    const value = String(req.body?.[key] ?? "").replace(/\s+/g, " ").trim();
    // Un message commençant par / ou . serait lu comme une commande Twitch.
    if (!value || value.length > 400 || /^[/.$]/.test(value))
      return res.status(400).json({ error: `« ${MESSAGES[key].label} » : 1 à 400 caractères, sans / . ou $ au début.` });
    clean[key] = value;
  }
  try { await db.saveMessages(clean); res.json({ ok: true }); }
  catch (err) { console.error(err.message); res.status(503).json({ error: "Enregistrement impossible." }); }
});

app.get("/", (req, res) => res.send("API Le parcours maudit en ligne."));
app.listen(PORT, () => console.log(`Le parcours maudit v${version}, port ${PORT}, ${db.persistent ? "Supabase" : "MÉMOIRE (rien n’est sauvegardé)"}`));
