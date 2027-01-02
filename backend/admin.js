import { call, getPlayer, getRole } from "./db.js";

export const PERMISSIONS = {
  "game.view": "Voir les parcours", "game.control": "Piloter la chasse",
  "users.view": "Voir les profils", "users.members": "Changer les groupes des autres",
  groups: "Créer et modifier les groupes", messages: "Réponses du robot", appearance: "Changer l’apparence",
};
const ALL = Object.keys(PERMISSIONS);
const groups = async () => (await call("groups?select=*&order=name")).data;
const members = async () => (await call("group_members?select=group_id,twitch_user_id")).data;
const subset = (a, b) => a.every((x) => b.includes(x));

// Le super admin a tout ; les autres ont l'union des droits de leurs groupes.
export async function loadAccess(id) {
  const isSuper = (await getRole(id)) === "admin";
  const ids = (await call(`group_members?select=group_id&twitch_user_id=eq.${id}`)).data.map((m) => m.group_id);
  const mine = ids.length ? (await groups()).filter((g) => ids.includes(g.id)) : [];
  return { isSuper, groups: mine.map((g) => ({ name: g.name, color: g.color })), perms: isSuper ? ALL : [...new Set(mine.flatMap((g) => g.permissions))] };
}

export function adminRoutes(app, need, safe) {
  const deny = (res, error) => res.status(403).json({ error });
  const uuid = (v) => /^[0-9a-f-]{36}$/i.test(v);

  app.get("/api/admin/users", need("users.view", "users.members"), safe(async (req, res) => {
    const [players, all, links, supers] = await Promise.all([
      call("players?select=twitch_user_id,username,created_at,last_seen_at&order=username").then((r) => r.data),
      groups(), members(), call("roles?select=twitch_user_id&role=eq.admin").then((r) => r.data),
    ]);
    res.json({
      me: req.user.id,
      users: players.map((p) => ({ ...p, is_super: supers.some((s) => s.twitch_user_id === p.twitch_user_id), group_ids: links.filter((l) => l.twitch_user_id === p.twitch_user_id).map((l) => l.group_id) })),
      groups: all.map((g) => ({ id: g.id, name: g.name, color: g.color, can_assign: req.user.perms.includes("users.members") && (req.user.isSuper || subset(g.permissions, req.user.perms)) })),
    });
  }));

  app.put("/api/admin/users/:id/groups", need("users.members"), safe(async (req, res) => {
    const id = req.params.id, me = req.user;
    if (!/^\d{1,20}$/.test(id) || !(await getPlayer(`twitch_user_id=eq.${id}`))) return res.status(404).json({ error: "Joueur introuvable." });
    const all = await groups();
    const wanted = all.map((g) => g.id).filter((g) => req.body?.group_ids?.includes(g));
    const current = (await members()).filter((m) => m.twitch_user_id === id).map((m) => m.group_id);
    const add = wanted.filter((g) => !current.includes(g)), remove = current.filter((g) => !wanted.includes(g));
    if (!me.isSuper) {
      if (id === me.id) return deny(res, "Tu ne peux pas modifier tes propres groupes.");
      if ((await getRole(id)) === "admin") return deny(res, "Seul un super admin peut modifier un super admin.");
      if ([...add, ...remove].some((g) => !subset(all.find((x) => x.id === g).permissions, me.perms))) return deny(res, "Ce groupe donne plus de droits que les tiens.");
    }
    if (remove.length) await call(`group_members?twitch_user_id=eq.${id}&group_id=in.(${remove.join(",")})`, { method: "DELETE" });
    if (add.length) await call("group_members", { method: "POST", body: add.map((group_id) => ({ group_id, twitch_user_id: id })) });
    res.json({ ok: true });
  }));

  app.delete("/api/admin/users/:id", need(), safe(async (req, res) => {
    const id = req.params.id;
    if (!req.user.isSuper) return deny(res, "Réservé au super admin.");
    if (!/^\d{1,20}$/.test(id) || id === req.user.id || (await getRole(id)) === "admin") return res.status(400).json({ error: "Ce compte ne peut pas être supprimé." });
    await call(`players?twitch_user_id=eq.${id}`, { method: "DELETE" });
    res.json({ ok: true });
  }));

  app.get("/api/admin/groups", need("groups"), safe(async (req, res) => {
    const links = await members();
    res.json({ permissions: PERMISSIONS, mine: req.user.perms, groups: (await groups()).map((g) => ({ ...g, count: links.filter((l) => l.group_id === g.id).length, editable: req.user.isSuper || subset(g.permissions, req.user.perms) })) });
  }));

  // Création (sans id), modification ou suppression : jamais plus de droits que les siens.
  const save = safe(async (req, res) => {
    const { id } = req.params, me = req.user;
    const old = id && uuid(id) && (await groups()).find((g) => g.id === id);
    if (id && !old) return res.status(404).json({ error: "Groupe introuvable." });
    if (old && !me.isSuper && !subset(old.permissions, me.perms)) return deny(res, "Ce groupe donne plus de droits que les tiens.");
    if (req.method === "DELETE") { await call(`groups?id=eq.${id}`, { method: "DELETE" }); return res.json({ ok: true }); }
    const name = String(req.body?.name ?? "").trim();
    const color = /^#[0-9a-f]{6}$/i.test(req.body?.color) ? req.body.color : "#f5cc55";
    const permissions = ALL.filter((p) => req.body?.permissions?.includes(p));
    if (!name || name.length > 40) return res.status(400).json({ error: "Nom requis (40 caractères maximum)." });
    if (!me.isSuper && !subset(permissions, me.perms)) return deny(res, "Tu ne peux pas donner un droit que tu n’as pas.");
    await call(id ? `groups?id=eq.${id}` : "groups", { method: id ? "PATCH" : "POST", body: { name, color, permissions } });
    res.json({ ok: true });
  });
  app.post("/api/admin/groups", need("groups"), save);
  app.put("/api/admin/groups/:id", need("groups"), save);
  app.delete("/api/admin/groups/:id", need("groups"), save);
}
