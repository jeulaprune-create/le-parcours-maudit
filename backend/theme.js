import express from "express";
import { call } from "./db.js";

const SUPA = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SECRET_KEY;
const PUBLIC = `${SUPA}/storage/v1/object/public/site/`;
const FONTS = ["system-ui", "Cinzel", "Creepster", "Special Elite", "Bebas Neue", "Nosifer", "Poppins"];
const SECTIONS = { path: ["🦇", "Mon parcours"], stats: ["📊", "Mes statistiques"], board: ["🏆", "Classement des Lapruniens"], mission: ["🚀", "Mission"], actions: ["👻", "Que se passe-t-il en jeu ?"], paths: ["🗺️", "Parcours des joueurs"] };
const NAV = { home: ["👻", "La chasse maudite"], mod: ["🛡️", "Modération"], admin: ["⚙️", "Gestion"] };
export const DEFAULTS = {
  steps: { done: "✓", current: "🦇", locked: "🔒" },
  navColor: "#090d14", navImage: "", navLogo: "", favicon: "🦇",
  nav: Object.fromEntries(Object.entries(NAV).map(([k, [icon, title]]) => [k, { icon, title }])),
  logo: "🦇", title: "Laprune88", subtitle: "Le parcours maudit", intro: "", footer: "🦇 Gotham City · Laprune88",
  accent: "#f5cc55", heading: "#f3d677", panel: "#1b2635", opacity: 0.88, darkness: 0.55, position: "center", image: "default",
  button: "#f5c84b", buttonText: "#10151e", radius: 12, buttonStyle: "plein", font: "system-ui", titleFont: "system-ui",
  sections: Object.fromEntries(Object.entries(SECTIONS).map(([k, [icon, title]]) => [k, { icon, title }])),
};
const uploaded = (v, ext) => typeof v === "string" && v.startsWith(PUBLIC) && new RegExp(`^[\\w-]+\\.(${ext})$`).test(v.slice(PUBLIC.length));
const IMAGES = "jpg|png|webp";
// Une icône est un emoji court, une image téléversée ou rien.
const icon = (v, fallback) => typeof v === "string" && (v.length <= 12 || uploaded(v, IMAGES)) ? v.trim() : fallback;
const text = (v, fallback) => typeof v === "string" ? v.slice(0, 200) : fallback;

function clean(input) {
  const t = structuredClone(DEFAULTS);
  for (const k of ["title", "subtitle", "intro", "footer"]) t[k] = text(input?.[k], t[k]);
  // Un ancien titre enregistré contient déjà son emblème.
  t.logo = input?.title !== undefined && input.logo === undefined ? "" : icon(input?.logo, t.logo);
  for (const k of ["accent", "heading", "panel", "button", "buttonText"]) if (/^#[0-9a-f]{6}$/i.test(input?.[k])) t[k] = input[k];
  for (const [k, min, max] of [["opacity", 0.4, 1], ["darkness", 0, 0.9], ["radius", 0, 30]]) { const n = Number(input?.[k] ?? NaN); if (Number.isFinite(n)) t[k] = Math.min(max, Math.max(min, n)); }
  if (["center", "top", "bottom", "left", "right"].includes(input?.position)) t.position = input.position;
  if (["plein", "contour"].includes(input?.buttonStyle)) t.buttonStyle = input.buttonStyle;
  for (const k of ["font", "titleFont"]) if (FONTS.includes(input?.[k]) || uploaded(input?.[k], "woff2|woff|ttf|otf")) t[k] = input[k];
  if (["default", "none"].includes(input?.image) || uploaded(input?.image, IMAGES)) t.image = input.image;
  for (const k of Object.keys(SECTIONS)) t.sections[k] = { icon: icon(input?.sections?.[k]?.icon, t.sections[k].icon), title: text(input?.sections?.[k]?.title, t.sections[k].title) };
  if (/^#[0-9a-f]{6}$/i.test(input?.navColor)) t.navColor = input.navColor;
  if (input?.navImage === "" || uploaded(input?.navImage, IMAGES)) t.navImage = input.navImage;
  for (const k of ["navLogo", "favicon"]) t[k] = icon(input?.[k], t[k]);
  for (const k of Object.keys(NAV)) t.nav[k] = { icon: icon(input?.nav?.[k]?.icon, t.nav[k].icon), title: text(input?.nav?.[k]?.title, t.nav[k].title).slice(0, 30) };
  for (const k of Object.keys(t.steps)) t.steps[k] = icon(input?.steps?.[k], t.steps[k]);
  return t;
}
// Signature du fichier : on ne se fie pas au type annoncé par le navigateur.
const SIGNATURES = [["ffd8ff", "jpg", "image/jpeg"], ["89504e47", "png", "image/png"], ["774f4632", "woff2", "font/woff2"], ["774f4646", "woff", "font/woff"], ["00010000", "ttf", "font/ttf"], ["4f54544f", "otf", "font/otf"]];
const kind = (b) => {
  if (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return ["webp", "image/webp"];
  return SIGNATURES.find(([hex]) => b.toString("hex", 0, hex.length / 2) === hex)?.slice(1) ?? null;
};
export function themeRoutes(app, need, safe) {
  app.get("/theme", async (req, res) => {
    try { res.json(clean((await call("site_settings?select=theme&id=eq.1")).data[0]?.theme)); }
    catch (err) { console.error(err.message); res.json(DEFAULTS); }
  });
  app.put("/api/admin/theme", need("appearance"), safe(async (req, res) => {
    const theme = clean(req.body);
    await call("site_settings?on_conflict=id", { method: "POST", prefer: "resolution=merge-duplicates", body: { id: 1, theme } });
    res.json(theme);
  }));
  // Les droits sont vérifiés AVANT de lire le fichier.
  app.post("/api/admin/theme/image", need("appearance"), express.raw({ type: () => true, limit: "4mb" }), safe(async (req, res) => {
    const type = Buffer.isBuffer(req.body) && kind(req.body);
    if (!type) return res.status(400).json({ error: "Fichier refusé : image JPG, PNG, WebP ou police WOFF2, WOFF, TTF, OTF." });
    const name = `fichier-${Date.now()}.${type[0]}`;
    const up = await fetch(`${SUPA}/storage/v1/object/site/${name}`, {
      method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": type[1] }, body: req.body, signal: AbortSignal.timeout(15000),
    });
    if (!up.ok) throw new Error(`Supabase storage ${up.status} : ${await up.text()}`);
    res.json({ url: PUBLIC + name });
  }));
}
