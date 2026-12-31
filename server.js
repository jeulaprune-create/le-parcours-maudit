import express from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url)));
const app = express();
const PORT = process.env.PORT || 3000;
const KEY = process.env.INIT_KEY;

if (!KEY) {
  console.error("Variable INIT_KEY manquante.");
  process.exit(1);
}

// Joueurs en mémoire : effacés à chaque redémarrage.
const players = new Map();

const hash = (s) => createHash("sha256").update(s).digest();
const validKey = (k) => typeof k === "string" && timingSafeEqual(hash(k), hash(KEY));

app.get("/init", (req, res) => {
  res.type("text/plain; charset=utf-8");
  const { id, name, key } = req.query;

  if (!validKey(key)) {
    console.log("init refusé : mauvaise clé");
    return res.status(403).send("Accès refusé.");
  }
  if (typeof id !== "string" || !/^\d{1,20}$/.test(id) ||
      typeof name !== "string" || !/^\w{1,25}$/.test(name)) {
    console.log("init refusé : données invalides", { id, name });
    return res.status(400).send("Données invalides.");
  }

  const existing = players.get(id);
  if (existing) {
    existing.name = name; // le pseudo peut changer, pas l'identifiant
    return res.send(`${name}, ton profil existe déjà.`);
  }
  players.set(id, { id, name, createdAt: new Date().toISOString() });
  console.log("nouveau joueur", id, name);
  res.send(`Bienvenue ${name} dans Le parcours maudit ! Ton profil est créé.`);
});

app.get("/version", (req, res) => res.json({ version }));
app.get("/players", (req, res) => res.json([...players.values()]));
app.use(express.static(fileURLToPath(new URL("./public", import.meta.url))));

app.listen(PORT, () => console.log(`Le parcours maudit v${version} sur le port ${PORT}`));
