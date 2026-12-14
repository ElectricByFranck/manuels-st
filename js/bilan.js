// Bilan de période pour les évaluations de mi-année et de fin d'année.
// Calculé sur le téléphone à partir du journal et de l'agenda.
import * as db from "./db.js";
import { duree, occurrences } from "./agenda.js";
import { generer, agentActif } from "./agent-local.js";
import { STATUTS } from "./journal.js";

const $ = (s) => document.querySelector(s);

const CONSIGNES_EVALUATION = `Rédige mon auto-évaluation professionnelle (technicien signalisation et télécommunications ferroviaires) à partir du bilan factuel ci-dessous.
Règles : n'invente AUCUN fait, chiffre ou réalisation ; utilise seulement ce qui est dans le bilan. Cite les n° de work order quand ils existent.
Ton professionnel, à la première personne, en français. Structure :
1. Résumé de la période (3-4 lignes, avec les chiffres clés)
2. Principales réalisations (appuie-toi sur les interventions ⭐ et les problèmes résolus)
3. Compétences démontrées (diagnostic, sécurité, autonomie, rigueur, travail d'équipe… seulement si le bilan le justifie)
4. Formation et développement (heures d'école / formations)
5. Défis rencontrés et points à suivre
6. Objectifs proposés pour la prochaine période (3 objectifs concrets et réalistes)`;

function iso(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function dateCourte(s) { return new Date(s + "T12:00").toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" }); }

function periode(choix) {
  const an = new Date().getFullYear();
  if (choix === "mi") return [`${an}-01-01`, `${an}-06-30`];
  if (choix === "fin") return [`${an}-01-01`, `${an}-12-31`];
  if (choix === "s2") return [`${an}-07-01`, `${an}-12-31`];
  return [$("#bilan-du").value, $("#bilan-au").value];
}

function top(liste, n = 5) {
  const compte = new Map();
  for (const v of liste.map((x) => (x || "").trim()).filter(Boolean)) {
    const cle = v.toLowerCase();
    const e = compte.get(cle) || { nom: v, nb: 0 };
    e.nb++;
    compte.set(cle, e);
  }
  return [...compte.values()].sort((a, b) => b.nb - a.nb).slice(0, n);
}

export async function bilanTexte(du, au, tech) {
  const fiches = (await db.listeInterventions()).filter((f) => f.date >= du && f.date <= au)
    .sort((a, b) => a.date.localeCompare(b.date));
  const evs = await occurrences(du, au);
  const heures = (t) => evs.filter((e) => e.type === t).reduce((s, e) => s + duree(e), 0);
  const nb = (st) => fiches.filter((f) => f.statut === st).length;
  const postes = new Set(fiches.map((f) => f.date)).size;
  const taux = fiches.length ? Math.round((nb("resolu") / fiches.length) * 100) : 0;

  const L = [
    "BILAN DE PÉRIODE — ÉVALUATION",
    `Période : du ${dateCourte(du)} au ${dateCourte(au)}`,
    ...(tech ? [`Technicien : ${tech}`] : []),
    "",
    "ACTIVITÉ",
    `- Interventions : ${fiches.length}, sur ${postes} poste(s) de travail`,
    `- Résolues : ${nb("resolu")} (${taux} %) · À suivre : ${nb("suivre")} · En attente de pièce : ${nb("piece")}`,
    `- Work orders traités : ${fiches.filter((f) => f.wo).length}`,
    `- Heures de travail planifiées (agenda) : ${heures("travail").toFixed(1)} h (${evs.filter((e) => e.type === "travail").length} postes)`,
    `- Formation / école : ${heures("ecole").toFixed(1)} h (${evs.filter((e) => e.type === "ecole").length} séances)`,
  ];
  const equipements = top(fiches.map((f) => f.equipement));
  if (equipements.length) L.push("", "ÉQUIPEMENTS LES PLUS TRAITÉS", ...equipements.map((e) => `- ${e.nom} : ${e.nb} intervention(s)`));
  const sites = top(fiches.map((f) => f.site));
  if (sites.length) L.push("", "SITES", ...sites.map((e) => `- ${e.nom} : ${e.nb}`));
  const recurrents = equipements.filter((e) => e.nb >= 2);
  if (recurrents.length) L.push("", "PROBLÈMES RÉCURRENTS", ...recurrents.map((e) => `- ${e.nom} (${e.nb} fois)`));

  const atouts = fiches.filter((f) => f.atout);
  L.push("", "⭐ FAITS MARQUANTS");
  if (!atouts.length) L.push("- (aucune intervention marquée ⭐ : coche « À mettre en avant » dans tes fiches)");
  for (const f of atouts) {
    L.push(`- ${dateCourte(f.date)}${f.wo ? " · WO " + f.wo : ""} · ${f.equipement || ""}${f.site ? " (" + f.site + ")" : ""}`);
    if (f.demande) L.push(`  Requête : ${f.demande}`);
    if (f.probleme) L.push(`  Problème : ${f.probleme}`);
    if (f.actions) L.push(`  Solution : ${f.actions.replace(/\n/g, " ")}`);
    L.push(`  Résultat : ${STATUTS[f.statut] || ""}`);
  }
  const rdv = evs.filter((e) => e.type === "rdv");
  if (rdv.length) L.push("", "RENDEZ-VOUS IMPORTANTS", ...rdv.map((e) => `- ${dateCourte(e.date)} : ${e.titre || "Rendez-vous"}`));
  const formations = top(evs.filter((e) => e.type === "ecole").map((e) => e.titre || "Formation"), 10);
  if (formations.length) L.push("", "FORMATIONS SUIVIES", ...formations.map((e) => `- ${e.nom} (${e.nb} séance(s))`));
  const suivre = fiches.filter((f) => f.statut !== "resolu");
  if (suivre.length) L.push("", "POINTS EN SUSPENS", ...suivre.map((f) => `- ${f.wo ? "WO " + f.wo + " · " : ""}${f.equipement || "?"} : ${STATUTS[f.statut]}`));
  return L.join("\n");
}

function versImpression(texte) {
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  $("#impression").innerHTML = texte.split("\n").map((l) =>
    /^[A-ZÉÈ⭐0-9][A-ZÉÈÀÙÇ' —⭐\-0-9.]+$/.test(l.trim()) && l.trim().length > 3 ? `<h2>${esc(l)}</h2>` : `<p>${esc(l) || "&nbsp;"}</p>`).join("");
}

let texteCourant = "";

async function maj() {
  const choix = $("#bilan-periode").value;
  $("#bilan-dates").hidden = choix !== "perso";
  const [du, au] = periode(choix);
  if (!du || !au) return;
  const tech = localStorage.getItem("technicien") || "";
  texteCourant = await bilanTexte(du, au, tech);
  $("#bilan-apercu").textContent = texteCourant;
  versImpression(texteCourant);
}

export function initBilan() {
  const an = new Date().getFullYear();
  $("#bilan-du").value = `${an}-01-01`;
  $("#bilan-au").value = iso(new Date());
  $("#ouvrir-bilan").onclick = async () => {
    $("#bilan-periode").value = new Date().getMonth() < 8 ? "mi" : "fin";
    $("#bilan-etat").textContent = "";
    $("#bilan-agent").hidden = !(await agentActif().catch(() => false));
    await maj();
    $("#bilan").hidden = false;
  };
  $("#bilan-fermer").onclick = () => ($("#bilan").hidden = true);
  for (const id of ["#bilan-periode", "#bilan-du", "#bilan-au"]) $(id).addEventListener("change", maj);
  $("#bilan-partager").onclick = async () => {
    try { await navigator.share({ title: "Bilan de période", text: texteCourant }); }
    catch { await navigator.clipboard?.writeText(texteCourant); $("#bilan-etat").textContent = "Texte copié."; }
  };
  $("#bilan-pdf").onclick = () => { versImpression(texteCourant); window.print(); };
  $("#bilan-copier").onclick = async () => {
    await navigator.clipboard.writeText(texteCourant);
    $("#bilan-etat").textContent = "✓ Copié.";
  };
  $("#bilan-agent").onclick = async () => {
    $("#bilan-etat").textContent = "🧠 L'agent local rédige ton auto-évaluation… (peut prendre une minute)";
    try {
      texteCourant = await generer([
        { role: "system", content: CONSIGNES_EVALUATION },
        { role: "user", content: await bilanTexte(...periode($("#bilan-periode").value), localStorage.getItem("technicien") || "") },
      ], (t) => ($("#bilan-apercu").textContent = t), 1500);
      $("#bilan-apercu").textContent = texteCourant;
      versImpression(texteCourant);
      $("#bilan-etat").textContent = "✓ Auto-évaluation rédigée. Relis-la, puis partage-la ou enregistre-la en PDF.";
    } catch (err) {
      $("#bilan-etat").textContent = `✗ Agent local indisponible (${err?.message || err}).`;
    }
  };
}
