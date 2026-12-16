// S&C ElectricByFranck · © 2026 ElectricByFranck · EBF-24AD-74AA-AFC7 · voir LICENSE.md
// 🏁 Fin du quart : avertissement s'il reste des tâches en attente, checklist à cocher, puis
// rapport OPTIONNEL (généré à partir du quart, modifiable, à APPROUVER avant l'envoi, photos si souhaité).
// Le quart terminé et son rapport sont rangés dans Carnet › Quarts passés.
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, echapper, toast } from "./interface.js";
import { CATEGORIES, estWo, echeanceDe, numeroWo, quand, enRetard, estEnAttente, origineDe, prioriteCourte } from "./taches.js";
import { quartOuvert, terminerQuart, debutQuart, lignesChecklist, rendreChecklistFin, POSITIFS, NEGATIFS } from "./quart.js";
import { clePhotos } from "./quart-details.js";

const heure = (ms) => new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const ORDRE = ["preventive", "corrective", "inspection", "projet", "depannage", "autre"];

/** Tâches et WO qui concernent le quart : créés pendant le quart, ou finis pendant le quart, ou WO encore ouverts. */
async function donnees() {
  const q = await quartOuvert();
  const toutes = await db.listeTaches();
  const dansLeQuart = (ms) => ms && ms >= q.debut && ms <= (q.fin || Date.now());
  const duQuart = toutes.filter((x) => x.quartId === q.id || dansLeQuart(x.finieLe));
  return { q, toutes, duQuart, dansLeQuart };
}

/** Une ligne d'activité : heure · icône · titre · WO · statut · collègues. */
function ligne(x) {
  const morceaux = [`${heure(x.date)} ${CATEGORIES[x.categorie] || ""} ${x.titre}`];
  if (numeroWo(x)) morceaux.push(`WO ${x.wo?.numero || ""}${x.wo?.nouveauNumero ? ` → ${x.wo.nouveauNumero}` : ""}${prioriteCourte(x)}`);
  morceaux.push(t(`statut.${x.statut}`));
  if (x.origineNom) morceaux.push(`${t(`origine.nom.${x.origine}`)} : ${x.origineNom}`);
  let texte = `- ${morceaux.join(" · ")}`;
  if (x.description) texte += `\n  ${x.description.replace(/\n/g, "\n  ")}`;
  if (x.action) texte += `\n  ${t("taches.champ.action")} : ${x.action}`;
  if (echeanceDe(x) && x.statut !== "ferme") texte += `\n  ${t("taches.champ.echeance")} : ${quand(echeanceDe(x))}${enRetard(x) ? ` ⚠ ${t("rapport.enRetard")}` : ""}`;
  if (x.wo?.prolongation) texte += `\n  ${t("rapport.prolongation", { date: x.wo.dateDemande ? quand(x.wo.dateDemande) : "—" })}${x.wo.nouvelleEcheance ? ` → ${quand(x.wo.nouvelleEcheance)}` : ""}`;
  if (x.wo?.commentaires) texte += `\n  ${x.wo.commentaires.replace(/\n/g, "\n  ")}`;
  if (x.collegues?.length) texte += `\n  👥 ${x.collegues.join(", ")}`;
  if (x.notes) texte += `\n  ${t("taches.champ.notes")} : ${x.notes.replace(/\n/g, "\n  ")}`;
  if (x.nbPhotos) texte += `\n  📷 ${t("rapport.photos", { n: String(x.nbPhotos) })}`;
  return texte;
}

/** Génère le texte du rapport (titres clairs, activités dans l'ordre chronologique). */
export async function generer() {
  const { q, toutes, duQuart, dansLeQuart } = await donnees();
  const parDate = (a, b) => a.date - b.date;
  const blocs = [];
  const titre = (texte) => `\n${texte.toUpperCase()}\n${"─".repeat(Math.min(40, texte.length))}`;
  blocs.push(t("rapport.entete", { debut: debutQuart(q), fin: new Date(q.fin || Date.now()).toLocaleString(locale(), { hour: "2-digit", minute: "2-digit", day: "numeric", month: "long" }) }));

  // Résumé chiffré
  const recus = duQuart.filter((x) => origineDe(x) === "recue");
  const fermes = toutes.filter((x) => estWo(x) && x.statut === "ferme" && dansLeQuart(x.finieLe));
  const ouverts = toutes.filter((x) => estWo(x) && x.statut !== "ferme");
  blocs.push(t("rapport.resume", { taches: String(duQuart.length), recus: String(recus.length), fermes: String(fermes.length), ouverts: String(ouverts.length) }));

  // Tâches du superviseur (assignées ce quart), par catégorie
  const assignees = duQuart.filter((x) => origineDe(x) === "assignee").sort(parDate);
  if (assignees.length) {
    blocs.push(titre(t("rapport.tachesSuperviseur")));
    for (const c of ORDRE) {
      const l = assignees.filter((x) => (ORDRE.includes(x.categorie) ? x.categorie : "autre") === c);
      if (l.length) blocs.push(`${CATEGORIES[c]} ${t(`categorie.${c}`)}\n${l.map(ligne).join("\n")}`);
    }
  }
  if (recus.length) blocs.push(`${titre(t("rapport.woRecus"))}\n${recus.sort(parDate).map(ligne).join("\n")}`);
  const autres = duQuart.filter((x) => origineDe(x) === "autreQuart").sort(parDate);
  if (autres.length) blocs.push(`${titre(t("rapport.woAutresQuarts"))}\n${autres.map(ligne).join("\n")}`);
  const sansProvenance = duQuart.filter((x) => origineDe(x) === "aucune").sort(parDate);
  if (sansProvenance.length) blocs.push(`${titre(t("origine.aucune"))}\n${sansProvenance.map(ligne).join("\n")}`);
  // WO fermés : une ligne courte (le détail est déjà plus haut dans le rapport).
  if (fermes.length) blocs.push(`${titre(t("rapport.woFermes"))}\n${fermes.sort((a, b) => a.finieLe - b.finieLe)
    .map((x) => `- ${heure(x.finieLe)} · WO ${numeroWo(x)} — ${x.titre}`).join("\n")}`);
  if (ouverts.length) blocs.push(`${titre(t("rapport.woOuverts"))}\n${ouverts.sort((a, b) => (echeanceDe(a) || Infinity) - (echeanceDe(b) || Infinity)).map(ligne).join("\n")}`);

  // Collègues et références
  const collegues = [...new Set([...(q.personnes || []), ...duQuart.flatMap((x) => x.collegues || [])])].sort();
  if (collegues.length) blocs.push(`${titre(t("rapport.collegues"))}\n${collegues.join(", ")}`);
  const refs = [...new Set(duQuart.flatMap((x) => (x.references || []).map((r) => (r.manuel ? `${r.manuel.replace(/\.pdf$/i, "").replace(/_/g, " ")}${r.page ? ` — p. ${r.page}` : ""}` : r.texte))))];
  if (refs.length) blocs.push(`${titre(t("rapport.references"))}\n${refs.map((r) => `- ${r}`).join("\n")}`);

  const nbPhotosQuart = (await db.photosDe(clePhotos(q.id))).length;
  if (nbPhotosQuart) blocs.push(`${titre(t("quart.section.photos"))}\n📷 ${t("rapport.photos", { n: String(nbPhotosQuart) })}`);

  // Checklist du quart (✓ fait · ✗ pas fait)
  const checklist = lignesChecklist(q);
  if (checklist.length) blocs.push(`${titre(t("rapport.checklist"))}\n${checklist.join("\n")}`);

  // Observations marquantes
  const obs = (q.observations || []).slice().sort((a, b) => a.heure - b.heure);
  if (obs.length) blocs.push(`${titre(t("rapport.observations"))}\n${obs.map((o) => `- ${heure(o.heure)} · ${t(`observation.${o.type}`)} : ${o.texte}`).join("\n")}`);

  // Note du quart
  if (q.note || q.aime?.length || q.pasAime?.length || q.commentaireNote) {
    const l = [];
    if (q.note) l.push(`${t("rapport.note")} : ${q.note}/10`);
    if (q.aime?.length) l.push(`👍 ${q.aime.filter((c) => POSITIFS.includes(c)).map((c) => t(`note.${c}`)).join(", ")}`);
    if (q.pasAime?.length) l.push(`👎 ${q.pasAime.filter((c) => NEGATIFS.includes(c)).map((c) => t(`note.${c}`)).join(", ")}`);
    if (q.commentaireNote) l.push(q.commentaireNote);
    blocs.push(`${titre(t("rapport.bilan"))}\n${l.join("\n")}`);
  }
  if (!duQuart.length && !obs.length) blocs.push(`\n${t("rapport.rien")}`);
  return blocs.join("\n").trim();
}

// ---------- Rapport (dans la fin de quart) : générer · modifier · approuver · envoyer ----------
export async function rendre() {
  const q = await quartOuvert();
  if (!q) return;
  if (document.activeElement !== $("#rapport-texte")) $("#rapport-texte").value = q.rapport || "";
  majEtat(q);
}
function majEtat(q) {
  const approuve = !!q.rapportApprouveLe && q.rapport === $("#rapport-texte").value;
  $("#rapport-etat").textContent = !$("#rapport-texte").value ? t("rapport.etatVide")
    : approuve ? t("rapport.etatApprouve", { heure: heure(q.rapportApprouveLe) }) : t("rapport.etatBrouillon");
  $("#rapport-etat").className = approuve ? "reglages-note ok" : "reglages-note";
  $("#rapport-approuver").disabled = !$("#rapport-texte").value || approuve;
  $("#rapport-envoyer").disabled = !approuve; // envoi seulement après approbation
  $("#rapport-copier").disabled = !$("#rapport-texte").value;
}
async function enregistrerRapport(modif) {
  const q = await quartOuvert();
  if (!q) return null;
  Object.assign(q, modif); // q est le quart en cours (même objet que le cache)
  await db.sauverQuart(q);
  majEtat(q);
  return q;
}
async function genererDansZone() {
  const texte = await generer();
  $("#rapport-texte").value = texte;
  await enregistrerRapport({ rapport: texte, rapportApprouveLe: null });
}
$("#rapport-generer").onclick = async () => {
  if ($("#rapport-texte").value.trim() && !confirm(t("rapport.remplacerConfirm"))) return;
  await genererDansZone();
};
let pause = null;
$("#rapport-texte").addEventListener("input", () => {
  clearTimeout(pause);
  // Modifié après approbation : il faut l'approuver à nouveau.
  pause = setTimeout(() => enregistrerRapport({ rapport: $("#rapport-texte").value, rapportApprouveLe: null }), 400);
});
$("#rapport-approuver").onclick = async () => {
  await enregistrerRapport({ rapport: $("#rapport-texte").value, rapportApprouveLe: Date.now() });
  toast(t("rapport.approuveOk"));
};
$("#rapport-copier").onclick = async () => {
  try { await navigator.clipboard.writeText($("#rapport-texte").value); toast(t("memoire.copie")); } catch { /* refusé */ }
};
$("#rapport-envoyer").onclick = async () => {
  const q = await quartOuvert();
  if (!q) return;
  const texte = $("#rapport-texte").value;
  const fichiers = [];
  if ($("#rapport-photos").checked) {
    const { duQuart } = await donnees();
    // Photos du quart d'abord, puis celles des tâches.
    for (const p of await db.photosDe(clePhotos(q.id))) fichiers.push(new File([p.blob], `quart-${p.id}.jpg`, { type: "image/jpeg" }));
    for (const x of duQuart) {
      for (const p of await db.photosDe(x.id)) {
        fichiers.push(new File([p.blob], `${(numeroWo(x) || x.titre).replace(/[^\w-]+/g, "_").slice(0, 40)}-${p.id}.jpg`, { type: "image/jpeg" }));
      }
    }
  }
  const titre = t("rapport.titreEnvoi", { date: new Date(q.debut).toLocaleDateString(locale()) });
  try {
    if (fichiers.length && navigator.canShare?.({ files: fichiers, text: texte })) await navigator.share({ title: titre, text: texte, files: fichiers });
    else if (navigator.share) await navigator.share({ title: titre, text: texte });
    else { await navigator.clipboard.writeText(texte); toast(t("memoire.copie")); }
    await enregistrerRapport({ rapportEnvoyeLe: Date.now() });
  } catch { /* envoi annulé */ }
};

// ---------- 🏁 Terminer le quart ----------
const enAttente = async () => (await db.listeTaches()).filter(estEnAttente);
async function rendrePendantes() {
  const l = await enAttente();
  const zone = $("#fin-pendantes");
  zone.hidden = !l.length;
  if (!l.length) { zone.replaceChildren(); return; }
  zone.innerHTML = `<b>⚠ ${echapper(t("fin.pendantes", { n: String(l.length) }))}</b><ul>${l.slice(0, 10).map((x) =>
    `<li>${echapper(x.titre)}${numeroWo(x) ? ` · WO ${echapper(numeroWo(x))}` : ""} — ${echapper(t(`statut.${x.statut}`))}${enRetard(x) ? " ⚠" : ""}</li>`).join("")}</ul>` +
    `<button type="button" id="fin-voir-taches" class="secondaire">${echapper(t("fin.voirTaches"))}</button>`;
  $("#fin-voir-taches").onclick = () => {
    $("#feuille-fin-quart").hidden = true;
    window.dispatchEvent(new CustomEvent("quart", { detail: { onglet: "taches" } }));
  };
}
export async function ouvrirFin() {
  const q = await quartOuvert();
  if (!q) return;
  await Promise.all([rendrePendantes(), rendreChecklistFin()]);
  $("#fin-avec-rapport").checked = !!q.rapport;
  $("#bloc-rapport").hidden = !q.rapport;
  await rendre();
  $("#feuille-fin-quart").hidden = false;
  $("#feuille-fin-quart").scrollTop = 0;
  const l = await enAttente();
  if (l.length) navigator.vibrate?.([80, 60, 80]); // tâches en attente : on le sent aussi
}
$("#quart-terminer").onclick = ouvrirFin;
$("#fin-annuler").onclick = () => { $("#feuille-fin-quart").hidden = true; };
$("#fin-avec-rapport").onchange = async (e) => {
  $("#bloc-rapport").hidden = !e.target.checked;
  if (e.target.checked && !$("#rapport-texte").value.trim()) await genererDansZone(); // prêt à relire
};
$("#fin-confirmer").onclick = async () => {
  const q = await quartOuvert();
  if (!q) return;
  const l = await enAttente();
  if (l.length && !confirm(t("fin.pendantesConfirm", { n: String(l.length) }))) return;
  const avecRapport = $("#fin-avec-rapport").checked && !!$("#rapport-texte").value.trim();
  const approuve = !!q.rapportApprouveLe && q.rapport === $("#rapport-texte").value;
  if (avecRapport && !approuve && !confirm(t("fin.rapportNonApprouve"))) return;
  await terminerQuart(avecRapport
    ? { rapport: $("#rapport-texte").value, rapportApprouveLe: approuve ? q.rapportApprouveLe : null }
    : { rapport: null, rapportApprouveLe: null }); // sans rapport : le Carnet garde un résumé du quart
  $("#feuille-fin-quart").hidden = true;
  $("#rapport-texte").value = "";
  toast(t("fin.ok"));
  window.dispatchEvent(new CustomEvent("quart"));
};
window.addEventListener("langue", () => { if (!$("#feuille-fin-quart").hidden) { rendrePendantes(); rendreChecklistFin(); } });
