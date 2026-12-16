// S&C ElectricByFranck · © 2026 ElectricByFranck · EBF-24AD-74AA-AFC7 · voir LICENSE.md
// Rapport automatique de fin de quart (« rapport du matin ») : généré à partir du quart, modifiable,
// à APPROUVER avant l'envoi (texte + photos des tâches si souhaité).
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, toast } from "./interface.js";
import { CATEGORIES, estWo, echeanceDe, numeroWo, quand, enRetard } from "./taches.js";
import { quartCourant, debutQuart, POSITIFS, NEGATIFS } from "./quart.js";

const heure = (ms) => new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const ORDRE = ["preventive", "corrective", "inspection", "projet", "depannage", "wo", "autre"];

/** Coche automatiquement un élément de la checklist du quart (rapport généré / relu / envoyé). */
async function cocher(id) {
  const q = await quartCourant();
  if (q.checklist?.[id]) return;
  await db.sauverQuart({ ...q, checklist: { ...(q.checklist || {}), [id]: Date.now() } });
  Object.assign(q, { checklist: { ...(q.checklist || {}), [id]: Date.now() } });
}

/** Tâches et WO qui concernent le quart : créés pendant le quart, ou finis pendant le quart, ou WO encore ouverts. */
async function donnees() {
  const q = await quartCourant();
  const toutes = await db.listeTaches();
  const dansLeQuart = (ms) => ms && ms >= q.debut && ms <= (q.fin || Date.now());
  const duQuart = toutes.filter((x) => x.quartId === q.id || dansLeQuart(x.finieLe));
  return { q, toutes, duQuart, dansLeQuart };
}

/** Une ligne d'activité : heure · icône · titre · WO · statut · collègues. */
function ligne(x) {
  const morceaux = [`${heure(x.date)} ${CATEGORIES[x.categorie] || ""} ${x.titre}`];
  if (numeroWo(x)) morceaux.push(`WO ${x.wo?.numero || ""}${x.wo?.nouveauNumero ? ` → ${x.wo.nouveauNumero}` : ""}`);
  morceaux.push(t(`statut.${x.statut}`));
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
  const recus = duQuart.filter((x) => estWo(x) && x.origine === "recue");
  const fermes = toutes.filter((x) => estWo(x) && x.statut === "ferme" && dansLeQuart(x.finieLe));
  const ouverts = toutes.filter((x) => estWo(x) && x.statut !== "ferme");
  blocs.push(t("rapport.resume", { taches: String(duQuart.length), recus: String(recus.length), fermes: String(fermes.length), ouverts: String(ouverts.length) }));

  // Tâches du superviseur (assignées ce quart), par catégorie
  const assignees = duQuart.filter((x) => (x.origine || "assignee") === "assignee").sort(parDate);
  if (assignees.length) {
    blocs.push(titre(t("rapport.tachesSuperviseur")));
    for (const c of ORDRE) {
      const l = assignees.filter((x) => x.categorie === c);
      if (l.length) blocs.push(`${CATEGORIES[c]} ${t(`categorie.${c}`)}\n${l.map(ligne).join("\n")}`);
    }
  }
  if (recus.length) blocs.push(`${titre(t("rapport.woRecus"))}\n${recus.sort(parDate).map(ligne).join("\n")}`);
  const autres = duQuart.filter((x) => x.origine === "autreQuart").sort(parDate);
  if (autres.length) blocs.push(`${titre(t("rapport.woAutresQuarts"))}\n${autres.map(ligne).join("\n")}`);
  // WO fermés : une ligne courte (le détail est déjà plus haut dans le rapport).
  if (fermes.length) blocs.push(`${titre(t("rapport.woFermes"))}\n${fermes.sort((a, b) => a.finieLe - b.finieLe)
    .map((x) => `- ${heure(x.finieLe)} · WO ${numeroWo(x)} — ${x.titre}`).join("\n")}`);
  if (ouverts.length) blocs.push(`${titre(t("rapport.woOuverts"))}\n${ouverts.sort((a, b) => (echeanceDe(a) || Infinity) - (echeanceDe(b) || Infinity)).map(ligne).join("\n")}`);

  // Collègues et références
  const collegues = [...new Set(duQuart.flatMap((x) => x.collegues || []))].sort();
  if (collegues.length) blocs.push(`${titre(t("rapport.collegues"))}\n${collegues.join(", ")}`);
  const refs = [...new Set(duQuart.flatMap((x) => (x.references || []).map((r) => (r.manuel ? `${r.manuel.replace(/\.pdf$/i, "").replace(/_/g, " ")}${r.page ? ` — p. ${r.page}` : ""}` : r.texte))))];
  if (refs.length) blocs.push(`${titre(t("rapport.references"))}\n${refs.map((r) => `- ${r}`).join("\n")}`);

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

// ---------- Écran du rapport : générer · modifier · approuver · envoyer ----------
export async function rendre() {
  const q = await quartCourant();
  const zone = $("#rapport-texte");
  if (!q.rapport && !zone.value) zone.value = "";
  else if (q.rapport && document.activeElement !== zone) zone.value = q.rapport;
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
$("#rapport-generer").onclick = async () => {
  const q = await quartCourant();
  if ($("#rapport-texte").value.trim() && !confirm(t("rapport.remplacerConfirm"))) return;
  const texte = await generer();
  $("#rapport-texte").value = texte;
  await db.sauverQuart({ ...q, rapport: texte, rapportApprouveLe: null });
  Object.assign(q, { rapport: texte, rapportApprouveLe: null });
  await cocher("rapportGenere");
  majEtat(q);
};
let pause = null;
$("#rapport-texte").addEventListener("input", () => {
  clearTimeout(pause);
  pause = setTimeout(async () => {
    const q = await quartCourant();
    // Modifié après approbation : il faut l'approuver à nouveau.
    Object.assign(q, { rapport: $("#rapport-texte").value, rapportApprouveLe: null });
    await db.sauverQuart(q);
    majEtat(q);
  }, 400);
});
$("#rapport-approuver").onclick = async () => {
  const q = await quartCourant();
  Object.assign(q, { rapport: $("#rapport-texte").value, rapportApprouveLe: Date.now() });
  await db.sauverQuart(q);
  await cocher("rapportRelu");
  majEtat(q);
  toast(t("rapport.approuveOk"));
};
$("#rapport-copier").onclick = async () => {
  try { await navigator.clipboard.writeText($("#rapport-texte").value); toast(t("memoire.copie")); } catch { /* refusé */ }
};
$("#rapport-envoyer").onclick = async () => {
  const q = await quartCourant();
  const texte = $("#rapport-texte").value;
  const fichiers = [];
  if ($("#rapport-photos").checked) {
    const { duQuart } = await donnees();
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
    await cocher("rapportEnvoye");
  } catch { /* envoi annulé */ }
};
window.addEventListener("langue", rendre);
