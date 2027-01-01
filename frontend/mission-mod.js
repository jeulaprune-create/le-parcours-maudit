// Côté modération.
function showTest(data) {
  if (!$("number").options.length)
    $("number").replaceChildren(...data.missions.map((t, i) => make("option", { value: i + 1, textContent: `${i + 1}. ${t}` })));
  const m = data.mission;
  $("test").hidden = false;
  $("start").disabled = Boolean(m);
  $("validate").disabled = $("close").disabled = !m;
  $("state").textContent = !m ? "Aucune mission en cours."
    : `${m.text} | ${m.remaining ? m.remaining + " s pour valider" : "en attente"} | ${m.claims.length} réussite(s)`;
  $("claims").replaceChildren(...(m?.claims ?? []).map((name) => make("li", { textContent: name })));
}
async function act(body) {
  try { showTest(await api("/api/mod/mission", body && { method: "POST", body: JSON.stringify(body) })); }
  catch (err) { $("state").textContent = err.message; $("test").hidden = false; }
}
$("start").onclick = () => act({ action: "start", number: Number($("number").value) });
$("validate").onclick = () => act({ action: "validate" });
$("close").onclick = () => act({ action: "close" });
(async () => {
  if (!(await session())) return;
  const me = await api("/api/me");
  if (me.role === "joueur") return;
  const loop = async () => { await act(); setTimeout(loop, 3000); };
  loop();
})().catch(() => {});
