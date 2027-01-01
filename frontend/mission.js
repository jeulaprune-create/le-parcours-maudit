// Côté joueur : actualisé toutes les 3 secondes quand on est connecté.
function showMission(m) {
  $("mission").hidden = false;
  $("mtext").textContent = m.active ? m.text : "Aucune mission pour le moment.";
  $("claim").hidden = !(m.active && m.registered && !m.claimed && m.remaining);
  $("minfo").textContent = !m.active ? "" : m.claimed ? "✅ Mission réussie !"
    : !m.registered ? "Tape !init dans le chat pour participer."
    : m.remaining ? `Valide vite : ${m.remaining} secondes.` : "👻 En attente de l’événement…";
}
async function pollMission() {
  try { showMission(await api("/api/mission")); }
  catch (err) { $("minfo").textContent = err.message; }
  setTimeout(pollMission, 3000);
}
$("claim").onclick = async () => {
  try { showMission(await api("/api/mission/claim", { method: "POST" })); }
  catch (err) { $("minfo").textContent = err.message; }
};
session().then((s) => s && pollMission());
