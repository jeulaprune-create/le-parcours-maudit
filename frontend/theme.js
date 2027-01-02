// Mise en forme sans HTML : le texte ne peut jamais exécuter de code.
const MARKS = [[/\*\*(.+?)\*\*/s, "strong"], [/__(.+?)__/s, "u"], [/~~(.+?)~~/s, "s"], [/==(.+?)==/s, "mark"], [/\+\+(.+?)\+\+/s, "big"], [/\*(.+?)\*/s, "em"], [/\[c=(#[0-9a-f]{6})\](.+?)\[\/c\]/is, "span"]];
function parse(text) {
  const found = MARKS.map(([re, tag]) => ({ m: re.exec(text), tag })).filter((x) => x.m).sort((a, b) => a.m.index - b.m.index)[0];
  if (!found) return [text];
  const { m, tag } = found, el = document.createElement(tag);
  if (tag === "span") el.style.color = m[1];
  el.append(...parse(m[tag === "span" ? 2 : 1]));
  return [text.slice(0, m.index), el, ...parse(text.slice(m.index + m[0].length))];
}
function rich(el, text) { el.replaceChildren(...parse(text ?? "")); }
function putIcon(el, value) {
  if (!value?.startsWith("http")) return void (el.textContent = value ?? "");
  const img = document.createElement("img"); img.src = value; img.alt = ""; img.className = "logo"; el.replaceChildren(img);
}
// Appelée aussi par auth.js, qui crée les onglets après coup.
function decorateNav() {
  const t = window.currentTheme;
  if (!t) return;
  const root = document.documentElement.style;
  root.setProperty("--nav-color", t.navColor);
  root.setProperty("--nav-image", t.navImage ? `url("${t.navImage}")` : "none");
  for (const bar of document.querySelectorAll("nav")) {
    const logo = bar.querySelector(".nav-logo") ?? Object.assign(document.createElement("span"), { className: "nav-logo" });
    putIcon(logo, t.navLogo);
    logo.hidden = !t.navLogo;
    bar.prepend(logo);
    for (const a of bar.querySelectorAll("[data-nav]")) {
      const item = t.nav[a.dataset.nav], icon = document.createElement("span");
      putIcon(icon, item.icon);
      a.replaceChildren(icon, ` ${item.title}`);
    }
  }
}
function decorateSteps() {
  for (const cell of document.querySelectorAll("[data-step]")) putIcon(cell, window.currentTheme?.steps[cell.dataset.step] ?? { done: "✓", current: "🦇", locked: "🔒" }[cell.dataset.step]);
}
function setFavicon(value) {
  const link = document.querySelector("link[rel=icon]") ?? document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="85">${value.replace(/[<&]/g, "")}</text></svg>`;
  link.href = value.startsWith("http") ? value : `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
function useFont(variable, value = "system-ui", name) {
  let family = value;
  if (value.startsWith("http")) {
    family = name;
    new FontFace(name, `url("${value}")`).load().then((f) => document.fonts.add(f)).catch(() => {});
  } else if (value !== "system-ui" && !document.getElementById(`font-${value}`)) {
    document.head.append(Object.assign(document.createElement("link"), { id: `font-${value}`, rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${value.replaceAll(" ", "+")}&display=swap` }));
  }
  document.documentElement.style.setProperty(variable, value === "system-ui" ? "system-ui" : `"${family}", system-ui`);
}
// Applique l’apparence choisie dans Gestion ; gardée en mémoire pour éviter le clignotement.
const NAV_FALLBACK = { home: ["👻", "La chasse maudite"], mod: ["🛡️", "Modération"], admin: ["⚙️", "Gestion"] };
const FALLBACK = { navColor: "#090d14", navImage: "", navLogo: "", favicon: "🦇", logo: "", title: "Laprune88", subtitle: "Le parcours maudit", intro: "", footer: "🦇 Gotham City · Laprune88", accent: "#f5cc55", heading: "#f3d677", panel: "#1b2635", opacity: 0.88, darkness: 0.55, position: "center", image: "default", button: "#f5c84b", buttonText: "#10151e", radius: 12, buttonStyle: "plein", font: "system-ui", titleFont: "system-ui" };
const SECTION_FALLBACK = { path: "Mon parcours", stats: "Mes statistiques", board: "Classement des Lapruniens", mission: "Mission", actions: "Que se passe-t-il en jeu ?", paths: "Parcours des joueurs" };
function complete(t) {
  const sections = Object.fromEntries(Object.entries(SECTION_FALLBACK).map(([k, title]) => [k, { icon: "", title, ...t?.sections?.[k] }]));
  const nav = Object.fromEntries(Object.entries(NAV_FALLBACK).map(([k, [icon, title]]) => [k, { icon, title, ...t?.nav?.[k] }]));
  return { ...FALLBACK, ...t, sections, nav, steps: { done: "✓", current: "🦇", locked: "🔒", ...t?.steps } };
}
function applyTheme(input) {
  const t = complete(input);
  window.currentTheme = t;
  decorateNav();
  decorateSteps();
  setFavicon(t.favicon);
  const root = document.documentElement.style;
  const rgb = [1, 3, 5].map((i) => parseInt(t.panel.slice(i, i + 2), 16)).join(",");
  root.setProperty("--gold", t.accent);
  root.setProperty("--sub", t.heading);
  root.setProperty("--panel", `rgba(${rgb},${t.opacity})`);
  root.setProperty("--shade", `rgba(9,13,20,${t.darkness})`);
  root.setProperty("--photo", t.image === "none" ? "none" : `url("${t.image === "default" ? new URL("img/fond.jpg", location.href).href : t.image}")`);
  root.setProperty("--position", t.position);
  document.body.classList.toggle("has-bg", t.image !== "none");
  root.setProperty("--btn", t.button);
  root.setProperty("--btn-text", t.buttonText);
  root.setProperty("--radius", `${t.radius}px`);
  document.body.classList.toggle("outline", t.buttonStyle === "contour");
  useFont("--font", t.font, "perso-texte");
  useFont("--title-font", t.titleFont, "perso-titres");
  const title = document.querySelector(".hero h1"), sub = document.querySelector(".hero h2");
  if (title) { rich(title, t.title); if (t.logo) { const logo = document.createElement("span"); putIcon(logo, t.logo); title.prepend(logo, " "); } }
  if (sub) rich(sub, t.subtitle);
  if (document.getElementById("intro")) rich(document.getElementById("intro"), t.intro);
  const footer = document.querySelector("footer");
  if (footer) rich(footer, t.footer);
  for (const h of document.querySelectorAll("[data-sec]")) {
    const section = t.sections[h.dataset.sec], icon = document.createElement("span"), label = document.createElement("span");
    putIcon(icon, section.icon); rich(label, section.title);
    h.replaceChildren(icon, " ", label);
  }
}
try { const saved = JSON.parse(localStorage.getItem("theme2")); if (saved) applyTheme(saved); } catch {}
fetch(`${CONFIG.api}/theme`).then((r) => r.json()).then((t) => {
  applyTheme(t);
  try { localStorage.setItem("theme2", JSON.stringify(t)); } catch {}
}).catch(() => {});
