const sb = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
const session = async () => (await sb.auth.getSession()).data.session;
const login = () => sb.auth.signInWithOAuth({ provider: "twitch", options: { redirectTo: location.origin + location.pathname } });
const logout = async () => { await sb.auth.signOut(); location.reload(); };
async function api(path, options = {}) {
  const s = await session();
  if (!s) throw new Error("Connectez-vous avec Twitch sur la page d’accueil.");
  const res = await fetch(CONFIG.api + path, { ...options, headers: { Authorization: `Bearer ${s.access_token}`, "Content-Type": options.type ?? "application/json" } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
const $ = (id) => document.getElementById(id);
const make = (tag, props) => Object.assign(document.createElement(tag), props);

// Barre du haut : les onglets Modération et Admin dépendent du rôle.
const ready = (async () => {
  const nav = $("nav"), here = location.pathname.split("/").pop() || "index.html";
  const link = (key, href, text) => nav.append(make("a", { href, textContent: text, className: href.startsWith(here.replace(".html", "")) ? "on" : "" }));
  const add = (key, href, text) => { link(key, href, text); nav.lastElementChild.dataset.nav = key; window.decorateNav?.(); };
  add("home", "index.html", "👻 La chasse maudite");
  const s = await session();
  let me = null;
  if (s) me = await api("/api/me").catch(() => null);
  const can = (...p) => p.some((x) => me?.perms.includes(x));
  if (can("game.view", "game.control")) add("mod", "mod.html", "🛡️ Modération");
  if (can("users.view", "users.members", "groups", "messages", "appearance")) add("admin", "admin.html", "⚙️ Gestion");
  nav.append(make("button", { textContent: s ? `${me?.name ?? ""} · Déconnexion` : "Se connecter avec Twitch", onclick: s ? logout : login }));
  return me;
})();
