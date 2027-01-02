// Onglet Apparence : envoi de fichiers, textes mis en forme et icônes.
async function upload(file) {
  if (!file) return null;
  if (file.size > 4 * 1024 * 1024) throw new Error("Fichier trop lourd (4 Mo maximum).");
  say("Envoi du fichier…");
  return (await api("/api/admin/theme/image", { method: "POST", body: file, type: "application/octet-stream" })).url;
}
function fillForm() {
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.tagName === "SELECT" && ![...el.options].some((o) => o.value === look[el.name])) el.add(new Option("Police téléversée", look[el.name]));
    el.value = look[el.name];
  }
  applyTheme(look);
}
const TOOLS = [["G", "**", "**", "Gras"], ["I", "*", "*", "Italique"], ["S", "__", "__", "Souligné"], ["Barré", "~~", "~~", "Barré"], ["🖍️", "==", "==", "Surligné"], ["A+", "++", "++", "Plus grand"]];

function richField(label, object, key) {
  const area = make("textarea", { rows: 2, maxLength: 200, value: object[key] });
  const result = make("div", { className: "preview" });
  const update = () => { object[key] = area.value; rich(result, area.value); applyTheme(look); dirty(true); };
  const wrap = (before, after) => {
    const { selectionStart: a, selectionEnd: b, value } = area;
    const next = value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b);
    if (next.length > 200) return;
    area.value = next; area.focus(); area.setSelectionRange(a + before.length, b + before.length); update();
  };
  const color = make("input", { type: "color", value: "#f5cc55", title: "Couleur du texte choisi" });
  color.onchange = () => wrap(`[c=${color.value}]`, "[/c]");
  area.oninput = update;
  const box = make("div", { className: "rich" });
  box.append(make("strong", { textContent: label }), area,
    ...TOOLS.map(([text, before, after, title]) => { const b = button(text, () => wrap(before, after)); b.title = title; return b; }),
    color, emojiPicker((e) => wrap(e, "")), result);
  rich(result, area.value);
  return box;
}
function iconField(object, key, label = "Logo") {
  const row = make("div", {});
  const current = make("span", { className: "icon-now" });
  const set = (value) => { object[key] = value; putIcon(current, value); applyTheme(look); dirty(true); };
  const file = make("input", { type: "file", accept: "image/jpeg,image/png,image/webp" });
  file.onchange = () => run(async () => { const url = await upload(file.files[0]); if (url) { set(url); say("Logo en aperçu : enregistre pour conserver."); } });
  row.append(`${label} : `, current, emojiPicker(set), button("Aucun", () => set("")), file);
  putIcon(current, object[key]);
  return row;
}
function buildNav() {
  const tabs = Object.values(look.nav).map((item) => {
    const box = make("fieldset", {});
    const name = make("input", { value: item.title, maxLength: 30 });
    name.oninput = () => { item.title = name.value; applyTheme(look); dirty(true); };
    box.append(make("legend", { textContent: `Onglet « ${item.title} »` }), name, iconField(item, "icon", "Icône"));
    return box;
  });
  $("navfields").replaceChildren(iconField(look, "favicon", "Icône de l’onglet du navigateur"), iconField(look, "navLogo", "Logo à gauche de la barre"), ...tabs);
}
function buildTexts() {
  buildNav();
  $("stepfields").replaceChildren(...[["done", "Étape réussie"], ["current", "Étape actuelle"], ["locked", "Étape secrète"]].map(([key, label]) => iconField(look.steps, key, label)));
  const group = (title, ...children) => { const d = make("details", {}); d.append(make("summary", { textContent: title }), ...children); return d; };
  $("texts").replaceChildren(
    group("En-tête et pied de page", iconField(look, "logo"), richField("Titre", look, "title"), richField("Sous-titre", look, "subtitle"), richField("Message d’accueil", look, "intro"), richField("Pied de page", look, "footer")),
    ...Object.values(look.sections).map((s) => group(`Section « ${s.title.replace(/\[.*?\]|[*_~=+]{2}|\*/g, "")} »`, iconField(s, "icon"), richField("Titre", s, "title"))),
  );
}
