// Supabase par son API REST. Sans configuration : mémoire (essais seulement).
const URL_ = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SECRET_KEY;
export const persistent = Boolean(URL_ && KEY);

const memPlayers = new Map();
const memMessages = new Map();

export async function call(path, { method = "GET", body, prefer } = {}) {
  const headers = { apikey: KEY, "Content-Type": "application/json" };
  if (KEY.startsWith("eyJ")) headers.Authorization = `Bearer ${KEY}`; // ancienne clé service_role
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status} : ${await res.text()}`);
  const text = await res.text();
  return { data: text ? JSON.parse(text) : null, range: res.headers.get("content-range") };
}

// Retourne true si le joueur est nouveau.
export async function registerPlayer(id, username) {
  if (!persistent) {
    const old = memPlayers.get(id);
    memPlayers.set(id, { username, created_at: old?.created_at ?? new Date().toISOString() });
    return !old;
  }
  const { data } = await call("players?on_conflict=twitch_user_id", {
    method: "POST", body: { twitch_user_id: id, username },
    prefer: "resolution=ignore-duplicates,return=representation",
  });
  if (data.length) return true;
  await call(`players?twitch_user_id=eq.${id}`, {
    method: "PATCH", body: { username, last_seen_at: new Date().toISOString() },
  });
  return false;
}

export async function listPlayers() {
  if (!persistent) {
    const all = [...memPlayers.values()].reverse();
    return { total: all.length, players: all.slice(0, 100) };
  }
  const { data, range } = await call("players?select=username,created_at&order=created_at.desc&limit=100", { prefer: "count=exact" });
  return { total: Number(range?.split("/")[1] ?? data.length), players: data };
}

export async function getMessages() {
  if (!persistent) return Object.fromEntries(memMessages);
  const { data } = await call("bot_messages?select=key,template");
  return Object.fromEntries(data.map((r) => [r.key, r.template]));
}

export async function saveMessages(messages) {
  if (!persistent) return Object.entries(messages).forEach(([k, v]) => memMessages.set(k, v));
  await call("bot_messages?on_conflict=key", {
    method: "POST", prefer: "resolution=merge-duplicates",
    body: Object.entries(messages).map(([key, template]) => ({ key, template, updated_at: new Date().toISOString() })),
  });
}

// Identité Twitch à partir du jeton de connexion, vérifié par Supabase.
export async function userFromToken(token) {
  const res = await fetch(`${URL_}/auth/v1/user`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const twitch = (await res.json()).identities?.find((i) => i.provider === "twitch");
  const d = twitch?.identity_data;
  const id = String(d?.provider_id ?? d?.sub ?? "");
  return /^\d{1,20}$/.test(id) ? { id, name: d.nickname ?? d.name ?? d.full_name } : null;
}
export async function getPlayer(filter) {
  const { data } = await call(`players?select=twitch_user_id,username,created_at&${filter}&limit=1`);
  return data[0];
}
export async function listRoles() {
  return (await call("roles?select=twitch_user_id,role,players(username)")).data;
}
export async function getRole(id) {
  return (await call(`roles?select=role&twitch_user_id=eq.${id}`)).data[0]?.role ?? "joueur";
}
export async function setRole(id, role, by) {
  if (role === "joueur") return call(`roles?twitch_user_id=eq.${id}`, { method: "DELETE" });
  return call("roles?on_conflict=twitch_user_id", {
    method: "POST", prefer: "resolution=merge-duplicates",
    body: { twitch_user_id: id, role, granted_by: by, granted_at: new Date().toISOString() },
  });
}
