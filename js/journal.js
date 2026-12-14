// Journal des interventions : ce que tu as fait chaque soir, et tes notes pour la prochaine fois.
// Tout est stocké sur le téléphone (IndexedDB).
import * as db from "./db.js";
import { decouper, enrichir, MOTS_VIDES } from "./recherche.js";
import { generer } from "./agent-local.js";
import { rendreAgenda } from "./agenda.js";

const $ = (s) => document.querySelector(s);
export const STATUTS = { resolu: "✅ Résolu", suivre: "🔁 À suivre", piece: "📦 En attente de pièce" };

function termes(texte) {
  return new Set(decouper(enrichir([texte]).join(" ")).filter((t) => t.length >= 3 && !MOTS_VIDES.has(t)));
}
function texteFiche(f) {
  return [f.wo, f.demande, f.site, f.equipement, f.probleme, f.actions, f.notes].join(" ");
}
function aujourdhui() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function echapper(t = "") {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Interventions passées qui ressemblent à un texte (question, équipement, problème). */
export async function notesLiees(texte, exclureId = null, max = 3) {
  const cherches = termes(texte);
  if (!cherches.size) return [];
  const resultats = [];
  for (const f of await db.listeInterventions()) {
    if (f.id === exclureId) continue;
    const communs = [...termes(texteFiche(f))].filter((t) => cherches.has(t));
    // Un code ou une référence (contient un chiffre) en commun suffit ; sinon 2 mots.
    const score = communs.length + communs.filter((t) => /\d/.test(t)).length;
    if (score >= 2) resultats.push({ fiche: f, score });
  }
  return resultats.sort((a, b) => b.score - a.score).slice(0, max).map((r) => r.fiche);
}

/** Petite carte d'intervention (liste du journal, et rappels dans les questions). */
export function carte(f, auClic) {
  const b = document.createElement("button");
  b.className = "fiche";
  b.innerHTML = (f.wo ? `<span class="wo">WO ${echapper(f.wo)}${f.atout ? " · ⭐" : ""}</span>` : f.atout ? `<span class="wo">⭐</span>` : "") +
    `<span class="entete"><b>${echapper(f.equipement || "Sans équipement")}</b>` +
    `<span class="statut ${f.statut}">${STATUTS[f.statut] || ""}</span></span>` +
    `<small>${new Date(f.date + "T12:00").toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}` +
    `${f.site ? " · " + echapper(f.site) : ""}</small>` +
    (f.probleme ? `<span>${echapper(f.probleme)}</span>` : "") +
    (f.notes ? `<span class="note">📝 ${echapper(f.notes)}</span>` : "");
  b.onclick = () => auClic(f);
  return b;
}

// ---------- Formulaire ----------
let ficheCourante = null;

export function ouvrirFiche(f = null) {
  ficheCourante = f || { id: String(Date.now()), date: aujourdhui(), statut: "suivre" };
  const form = $("#form-fiche");
  for (const champ of ["date", "wo", "demande", "site", "equipement", "probleme", "actions", "statut", "notes"]) {
    form.elements[champ].value = ficheCourante[champ] || "";
  }
  form.elements.atout.checked = !!ficheCourante.atout;
  $("#fiche-supprimer").hidden = !f;
  $("#fiche-titre").textContent = f ? "Modifier l'intervention" : "Nouvelle intervention";
  $("#fiche").hidden = false;
  majDejaVu();
}

let minuterie;
async function majDejaVu() {
  const form = $("#form-fiche");
  const liees = await notesLiees(`${form.elements.equipement.value} ${form.elements.probleme.value}`, ficheCourante.id);
  const zone = $("#deja-vu");
  zone.innerHTML = "";
  zone.hidden = !liees.length;
  if (!liees.length) return;
  const titre = document.createElement("p");
  titre.textContent = "🔎 Déjà vu : tes interventions précédentes sur un problème proche";
  zone.append(titre, ...liees.map((f) => carte(f, ouvrirFiche)));
}

export function initJournal(apresChangement = () => {}) {
  const form = $("#form-fiche");
  form.addEventListener("input", (e) => {
    if (["equipement", "probleme"].includes(e.target.name)) { clearTimeout(minuterie); minuterie = setTimeout(majDejaVu, 400); }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const donnees = Object.fromEntries(new FormData(form));
    donnees.atout = form.elements.atout.checked;
    donnees.wo = (donnees.wo || "").replace(/^\s*w\.?o\.?[\s\-#:]*/i, "").trim(); // « WO-123 » -> « 123 »
    await db.sauverIntervention({ ...ficheCourante, ...donnees });
    $("#fiche").hidden = true;
    rendreJournal();
    apresChangement();
  });
  $("#fiche-annuler").onclick = () => ($("#fiche").hidden = true);
  $("#fiche-supprimer").onclick = async () => {
    if (!confirm("Supprimer cette intervention ?")) return;
    await db.supprimerIntervention(ficheCourante.id);
    $("#fiche").hidden = true;
    rendreJournal();
  };
  $("#nouvelle-fiche").onclick = () => ouvrirFiche();
  $("#filtre-journal").addEventListener("input", rendreJournal);
  document.querySelectorAll("#filtres-statut button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("#filtres-statut button").forEach((x) => x.classList.toggle("actif", x === b));
    rendreJournal();
  }));
  $("#exporter-journal").onclick = exporter;
  initRapport();
  $("#importer-journal").addEventListener("change", importer);
}

export async function rendreJournal() {
  const filtre = $("#filtre-journal").value;
  const statut = document.querySelector("#filtres-statut button.actif")?.dataset.statut || "";
  const cherches = filtre ? termes(filtre) : null;
  const ul = $("#liste-journal");
  ul.innerHTML = "";
  let moisCourant = "";
  for (const f of await db.listeInterventions()) {
    if (statut && f.statut !== statut) continue;
    if (cherches && ![...cherches].every((t) => termes(texteFiche(f)).has(t) ||
      texteFiche(f).toLowerCase().includes(t))) continue;
    const mois = new Date(f.date + "T12:00").toLocaleDateString("fr-CA", { month: "long", year: "numeric" });
    if (mois !== moisCourant) {
      moisCourant = mois;
      const h = document.createElement("h3");
      h.textContent = mois;
      ul.append(h);
    }
    ul.append(carte(f, ouvrirFiche));
  }
  if (!ul.children.length) ul.innerHTML = '<p class="aide">Aucune intervention. Touche « Nouvelle intervention » après ta nuit de travail.</p>';
}

// ---------- Sauvegarde ----------
// Version 2 : journal + agenda + nom du technicien. Les sauvegardes version 1 (journal seul) restent lisibles.
async function exporter() {
  const donnees = JSON.stringify({
    format: "journal-manuels-st", version: 2,
    interventions: await db.listeInterventions(),
    agenda: await db.listeEvenements(),
    technicien: localStorage.getItem("technicien") || "",
  }, null, 2);
  const fichier = new File([donnees], `sauvegarde-manuels-st-${aujourdhui()}.json`, { type: "application/json" });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: "Sauvegarde journal et agenda" }); return; } catch { /* annulé */ }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(fichier);
  a.download = fichier.name;
  a.click();
}

async function importer(e) {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const { format, interventions, agenda = [], technicien } = JSON.parse(await f.text());
    if (format !== "journal-manuels-st" || !Array.isArray(interventions) || !Array.isArray(agenda)) throw new Error("fichier non reconnu");
    for (const fiche of interventions) await db.sauverIntervention(fiche);
    for (const ev of agenda) await db.sauverEvenement(ev);
    if (technicien && !localStorage.getItem("technicien")) localStorage.setItem("technicien", technicien);
    alert(`${interventions.length} intervention(s) et ${agenda.length} événement(s) d'agenda restauré(s).`);
    rendreJournal();
    rendreAgenda();
  } catch (err) {
    alert(`Restauration impossible : ${err.message}`);
  }
}

// ---------- Rapport journalier ----------
const CONSIGNES_RAPPORT = `Mets en forme ce rapport journalier d'interventions (technicien signalisation et télécommunications ferroviaires).
Garde toutes les informations factuelles telles quelles (sites, équipements, valeurs, références) : n'invente rien et ne supprime rien.
Style professionnel et concis, en français. Structure : en-tête (date, technicien), résumé en 2-3 lignes, une section par intervention
(n° work order, requête du superviseur, site, équipement, problème constaté, solution / étapes, statut), puis une section « Points en suspens / à suivre ».`;

async function fichesDuJour(date) {
  return (await db.listeInterventions()).filter((f) => f.date === date).sort((a, b) => a.id.localeCompare(b.id));
}

function dateLongue(date) {
  return new Date(date + "T12:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function rapportTexte(date, tech, fiches) {
  const nb = (st) => fiches.filter((f) => f.statut === st).length;
  const lignes = [
    `RAPPORT JOURNALIER D'INTERVENTIONS`,
    `Date : ${dateLongue(date)}`,
    ...(tech ? [`Technicien : ${tech}`] : []),
    `Interventions : ${fiches.length} (résolues : ${nb("resolu")}, à suivre : ${nb("suivre")}, en attente de pièce : ${nb("piece")})`,
  ];
  fiches.forEach((f, i) => {
    lignes.push("", `${i + 1}. ${f.wo ? "[WO " + f.wo + "] " : ""}${f.equipement || "Équipement non précisé"}${f.site ? " — " + f.site : ""}`);
    if (f.demande) lignes.push(`   Requête du superviseur : ${f.demande}`);
    if (f.probleme) lignes.push(`   Problème constaté : ${f.probleme}`);
    if (f.actions) lignes.push(`   Solution / étapes :\n${f.actions.split("\n").map((l) => "     " + l).join("\n")}`);
    lignes.push(`   Statut : ${STATUTS[f.statut] || f.statut}`);
    if (f.notes) lignes.push(`   Remarques : ${f.notes}`);
  });
  const enSuspens = fiches.filter((f) => f.statut !== "resolu");
  if (enSuspens.length) {
    lignes.push("", "POINTS EN SUSPENS");
    for (const f of enSuspens) lignes.push(`- ${f.wo ? "WO " + f.wo + " · " : ""}${f.equipement || "?"}${f.site ? " (" + f.site + ")" : ""} : ${STATUTS[f.statut]}`);
  }
  if (!fiches.length) lignes.push("", "Aucune intervention enregistrée pour cette date.");
  return lignes.join("\n");
}

let texteFinal = null; // rapport mis en forme par l'agent local, s'il y en a un

async function texteAPartager() {
  return texteFinal || (await majRapport());
}

async function majRapport() {
  texteFinal = null;
  const date = $("#rapport-date").value;
  const tech = $("#rapport-tech").value.trim();
  localStorage.setItem("technicien", tech);
  const fiches = await fichesDuJour(date);
  const texte = rapportTexte(date, tech, fiches);
  $("#rapport-apercu").textContent = texte;
  // Version imprimable (PDF via le menu Imprimer d'iOS)
  const imp = $("#impression");
  imp.innerHTML = `<h1>Rapport journalier d'interventions</h1><p>${echapper(dateLongue(date))}${tech ? " · " + echapper(tech) : ""}</p>` +
    `<p>${fiches.length} intervention(s)</p>` +
    fiches.map((f, i) => `<h2>${i + 1}. ${f.wo ? "WO " + echapper(f.wo) + " · " : ""}${echapper(f.equipement || "Équipement non précisé")}${f.site ? " — " + echapper(f.site) : ""}</h2>` +
      (f.demande ? `<p><b>Requête du superviseur :</b> ${echapper(f.demande)}</p>` : "") +
      (f.probleme ? `<p><b>Problème constaté :</b> ${echapper(f.probleme)}</p>` : "") +
      (f.actions ? `<p><b>Solution / étapes :</b>\n${echapper(f.actions)}</p>` : "") +
      `<p><b>Statut :</b> ${STATUTS[f.statut] || ""}</p>` +
      (f.notes ? `<p><b>Remarques :</b> ${echapper(f.notes)}</p>` : "")).join("");
  return texte;
}

function initRapport() {
  $("#ouvrir-rapport").onclick = async () => {
    // Par défaut : la date de la dernière intervention saisie (pratique pour un poste de nuit).
    const derniere = (await db.listeInterventions())[0];
    $("#rapport-date").value = derniere?.date || aujourdhui();
    $("#rapport-tech").value = localStorage.getItem("technicien") || "";
    $("#rapport-etat").textContent = "";
    await majRapport();
    $("#rapport").hidden = false;
  };
  $("#rapport-fermer").onclick = () => ($("#rapport").hidden = true);
  $("#rapport-date").addEventListener("change", majRapport);
  $("#rapport-tech").addEventListener("change", majRapport);
  $("#rapport-partager").onclick = async () => {
    const texte = await texteAPartager();
    try { await navigator.share({ title: `Rapport du ${$("#rapport-date").value}`, text: texte }); }
    catch { await navigator.clipboard?.writeText(texte); $("#rapport-etat").textContent = "Partage indisponible : texte copié."; }
  };
  $("#rapport-copier").onclick = async () => {
    await navigator.clipboard.writeText(await texteAPartager());
    $("#rapport-etat").textContent = "✓ Texte copié.";
  };
  $("#rapport-pdf").onclick = async () => { await majRapport(); window.print(); };
  $("#rapport-agent").onclick = async () => {
    const brut = await majRapport();
    const etat = $("#rapport-etat");
    etat.textContent = "🧠 L'agent local rédige le rapport…";
    try {
      const propre = await generer([
        { role: "system", content: CONSIGNES_RAPPORT },
        { role: "user", content: brut },
      ], (t) => ($("#rapport-apercu").textContent = t), 1200);
      $("#rapport-apercu").textContent = propre;
      texteFinal = propre;
      etat.textContent = "✓ Rapport mis en forme. Tu peux le partager ou le copier.";
    } catch (err) {
      etat.textContent = `✗ Agent local indisponible (${err.message}).`;
    }
  };
}
