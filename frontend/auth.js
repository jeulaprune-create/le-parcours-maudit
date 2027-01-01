const sb = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
const session = async () => (await sb.auth.getSession()).data.session;
const login = () => sb.auth.signInWithOAuth({ provider: "twitch", options: { redirectTo: location.origin + location.pathname } });
const logout = async () => { await sb.auth.signOut(); location.reload(); };
async function api(path, options = {}) {
  const s = await session();
  if (!s) throw new Error("Connectez-vous avec Twitch sur la page d’accueil.");
  const res = await fetch(CONFIG.api + path, { ...options, headers: { Authorization: `Bearer ${s.access_token}`, "Content-Type": "application/json" } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
