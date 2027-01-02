import express from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import * as db from "./db.js";
import { call } from "./db.js";
import { gameRoutes } from "./game.js";
import { adminRoutes, loadAccess } from "./admin.js";
import { themeRoutes } from "./theme.js";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url)));
const { PORT = 3000, INIT_KEY } = process.env;
const FRONT_URL = (process.env.FRONT_URL ?? "http://localhost:5173").replace(/\/+$/, "");
if (!INIT_KEY) { console.error("Variable INIT_KEY manquante."); process.exit(1); }

const MESSAGES = {
  bienvenue: { label: "Nouveau joueur", text: "🦇 Bienvenue @{pseudo} dans {jeu} ! {etat} {site}" },
  deja: { label: "Déjà inscrit", text: "👻 @{pseudo}, tu es déjà des nôtres : {victoires} victoire(s) en {chasses} chasse(s). {etat}" },
  erreur: { label: "Problème technique", text: "@{pseudo}, le parcours est brouillé. Réessaie dans une minute." },
};

const app = express();
app.use(express.json({ limit: "10kb" }));
// Seul le site Netlify peut appeler l’API depuis un navigateur.
app.use((req, res, next) => {
  res.set({ "Access-Control-Allow-Origin": FRONT_URL, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE" });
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
  const values = { pseudo: name, jeu: "Le parcours maudit", site: FRONT_URL };
  try {
    custom = await db.getMessages();
    const type = (await db.registerPlayer(id, name)) ? "bienvenue" : "deja";
    const template = custom[type] ?? MESSAGES[type].text;
    Object.assign(values, await gameValues(id, template));
    res.send(fill(template, values));
  } catch (err) {
    console.error(err.message);
    res.send(fill(custom.erreur ?? MESSAGES.erreur.text, values));
  }
});

// Ne lit dans la base que ce que le message demande.
async function gameValues(id, template) {
  const out = {};
  if (/\{(inscrits|nombre)\}/.test(template)) out.inscrits = out.nombre = (await db.listPlayers()).total;
  if (db.persistent && /\{(victoires|chasses|etapes)\}/.test(template)) {
    const me = (await call(`leaderboard?select=wins,games,steps&twitch_user_id=eq.${id}`)).data[0];
    Object.assign(out, { victoires: me?.wins ?? 0, chasses: me?.games ?? 0, etapes: me?.steps ?? 0 });
  }
  if (db.persistent && template.includes("{etat}")) {
    const open = (await call("games?select=id&ended_at=is.null&limit=1")).data.length;
    out.etat = open ? "Une chasse est en cours, confirme ta participation sur le site !" : "Aucune chasse en cours pour le moment.";
  }
  return out;
}

app.get("/version", (req, res) => res.json({ version }));

// Identité et droits vérifiés côté serveur. Sans argument : toute personne connectée.
const need = (...perms) => async (req, res, next) => {
  try {
    const token = req.get("authorization")?.replace(/^Bearer /, "");
    const user = token && db.persistent ? await db.userFromToken(token) : null;
    if (!user) return res.status(401).json({ error: "Connectez-vous avec Twitch." });
    Object.assign(user, await loadAccess(user.id));
    if (perms.length && !perms.some((p) => user.perms.includes(p))) return res.status(403).json({ error: "Vos droits ne permettent pas cette action." });
    req.user = user;
    next();
  } catch (err) { console.error(err.message); res.status(503).json({ error: "Base indisponible." }); }
};
const safe = (handler) => (req, res) => handler(req, res).catch((err) => { console.error(err.message); res.status(503).json({ error: "Base indisponible." }); });

gameRoutes(app, need, safe);

app.get("/api/me", need(), safe(async (req, res) => {
  const player = await db.getPlayer(`twitch_user_id=eq.${req.user.id}`);
  const { isSuper, perms, groups } = req.user;
  res.json({ name: player?.username ?? req.user.name, isSuper, perms, groups });
}));
adminRoutes(app, need, safe);
themeRoutes(app, need, safe);

// Classement et statistiques : réservés aux personnes connectées.
app.get("/api/leaderboard", need(), safe(async (req, res) => {
  const top = (await call("leaderboard?select=*&order=wins.desc,steps.desc,username&limit=20", { prefer: "count=exact" }));
  const me = (await call(`leaderboard?select=*&twitch_user_id=eq.${req.user.id}`)).data[0] ?? null;
  res.json({ total: Number(top.range?.split("/")[1] ?? top.data.length), me, top: top.data.map(({ twitch_user_id, ...p }) => p) });
}));

app.get("/api/admin/messages", need("messages"), async (req, res) => {
  try {
    const custom = await db.getMessages();
    res.json({
      persistent: db.persistent,
      messages: Object.entries(MESSAGES).map(([key, m]) => ({ key, label: m.label, template: custom[key] ?? m.text, original: m.text })),
    });
  } catch (err) { console.error(err.message); res.status(503).json({ error: "Base indisponible." }); }
});

app.put("/api/admin/messages", need("messages"), async (req, res) => {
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
