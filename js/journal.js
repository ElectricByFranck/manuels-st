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

// ---------- Feuille de journée : quart, routine à cocher, work orders du jour, notes ----------
export const QUARTS = { jour: "☀️ Jour", soir: "🌆 Soir", nuit: "🌙 Nuit" };
const ROUTINE_DEFAUT = [
  { id: "r1", nom: "Ronde bungalows / signaux" },
  { id: "r2", nom: "Passages à niveau (GCP 5000)" },
  { id: "r3", nom: "Aiguilles et réchauffeurs" },
  { id: "r4", nom: "Télécom / SCADA / caméras" },
];

export async function lireRoutine() {
  return (await db.lireReglage("routine")) || ROUTINE_DEFAUT;
}

function ajouterJours(date, n) {
  const d = new Date(date + "T12:00");
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
/** Jour de travail par défaut : avant 7 h, c'est encore la nuit de la veille. */
function jourParDefaut() {
  return new Date().getHours() < 7 ? ajouterJours(aujourdhui(), -1) : aujourdhui();
}

let jourCourant = jourParDefaut();
let journee = null;
export function jourAffiche() { return jourCourant; }

async function chargerJournee(date) {
  const j = await db.lireJournee(date);
  if (j) return j;
  const dernierQuart = localStorage.getItem("dernier-quart") || "nuit";
  return { date, quart: dernierQuart, coches: {}, notes: "" };
}
async function sauverJournee() {
  if (journee) await db.sauverJournee(journee);
}

async function rendreJournee() {
  if (!journee || journee.date !== jourCourant) journee = await chargerJournee(jourCourant);
  const titre = new Date(jourCourant + "T12:00").toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short" });
  $("#jour-titre").textContent = titre + (jourCourant === jourParDefaut() ? " · aujourd'hui" : "");
  document.querySelectorAll("#jour-quart button").forEach((b) => b.classList.toggle("actif", b.dataset.quart === journee.quart));
  const routine = await lireRoutine();
  const liste = $("#routine-liste");
  liste.innerHTML = "";
  for (const t of routine) {
    const faite = !!journee.coches[t.id];
    const d = journee.details?.[t.id] || {};
    const ligne = document.createElement("div");
    ligne.className = "tache" + (faite ? " faite" : "") + (d.resultat === "anomalie" ? " anomalie" : "");
    const cocher = document.createElement("button");
    cocher.className = "cocher";
    cocher.setAttribute("aria-label", `${faite ? "Décocher" : "Cocher"} ${t.nom}`);
    cocher.innerHTML = `<span class="case">${faite ? "✓" : ""}</span>`;
    cocher.onclick = async () => {
      journee.coches[t.id] = !faite;
      if (!faite && !d.heure) journee.details = { ...journee.details, [t.id]: { ...d, heure: heureActuelle() } };
      await sauverJournee();
      rendreJournee();
    };
    const ouvrir = document.createElement("button");
    ouvrir.className = "ouvrir";
    const resume = [d.heure, d.resultat === "ok" ? "✅ RAS" : d.resultat === "anomalie" ? "⚠️ Anomalie" : "", d.notes].filter(Boolean).join(" · ");
    ouvrir.innerHTML = `<span class="nom">${echapper(t.nom)}</span>${resume ? `<small>${echapper(resume)}</small>` : ""}`;
    ouvrir.onclick = () => ouvrirTache(t);
    ligne.append(cocher, ouvrir);
    liste.append(ligne);
  }
  $("#routine-compte").textContent = `${routine.filter((t) => journee.coches[t.id]).length}/${routine.length}`;
  const wo = $("#jour-wo");
  wo.innerHTML = "";
  const fiches = await fichesDuJour(jourCourant);
  for (const f of fiches) wo.append(carte(f, ouvrirFiche));
  if (!fiches.length) wo.innerHTML = '<p class="aide">Aucun work order ce jour-là.</p>';
  if (document.activeElement !== $("#jour-notes")) $("#jour-notes").value = journee.notes || "";
}

function heureActuelle() {
  return new Date().toTimeString().slice(0, 5);
}

// ---------- Détail d'une tâche (aussi pour les jours passés) ----------
let tacheCourante = null;
function ouvrirTache(t) {
  tacheCourante = t;
  const d = journee.details?.[t.id] || {};
  const f = $("#form-tache").elements;
  f.faite.checked = !!journee.coches[t.id];
  f.heure.value = d.heure || "";
  f.resultat.value = d.resultat || "";
  f.notes.value = d.notes || "";
  $("#tache-titre").textContent = t.nom;
  $("#tache-jour").textContent = new Date(journee.date + "T12:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" }) +
    (journee.quart ? " · " + QUARTS[journee.quart] : "");
  $("#tache-feuille").hidden = false;
}
async function enregistrerTache() {
  const f = $("#form-tache").elements;
  journee.coches[tacheCourante.id] = f.faite.checked;
  journee.details = { ...journee.details,
    [tacheCourante.id]: { heure: f.heure.value, resultat: f.resultat.value, notes: f.notes.value.trim() } };
  await sauverJournee();
}

async function rendreEditionRoutine() {
  const zone = $("#routine-taches");
  zone.innerHTML = "";
  const routine = await lireRoutine();
  for (const t of routine) {
    const ligne = document.createElement("div");
    ligne.className = "edition-tache";
    const nom = document.createElement("span");
    nom.textContent = t.nom;
    const suppr = document.createElement("button");
    suppr.className = "secondaire danger";
    suppr.textContent = "✕";
    suppr.setAttribute("aria-label", `Retirer ${t.nom}`);
    suppr.onclick = async () => {
      await db.ecrireReglage("routine", routine.filter((x) => x.id !== t.id));
      rendreEditionRoutine();
    };
    ligne.append(nom, suppr);
    zone.append(ligne);
  }
}

function initJournee() {
  const changerJour = async (date) => {
    await sauverNotes();
    jourCourant = date;
    journee = null;
    rendreJournee();
  };
  $("#jour-prec").onclick = () => changerJour(ajouterJours(jourCourant, -1));
  $("#jour-suiv").onclick = () => changerJour(ajouterJours(jourCourant, 1));
  $("#jour-titre").onclick = () => changerJour(jourParDefaut());
  document.querySelectorAll("#jour-quart button").forEach((b) => (b.onclick = async () => {
    journee.quart = b.dataset.quart;
    localStorage.setItem("dernier-quart", journee.quart);
    await sauverJournee();
    rendreJournee();
  }));
  // Notes : enregistrées automatiquement pendant la frappe.
  let minuterieNotes;
  const sauverNotes = async () => {
    clearTimeout(minuterieNotes);
    if (journee && journee.notes !== $("#jour-notes").value) { journee.notes = $("#jour-notes").value; await sauverJournee(); }
  };
  $("#jour-notes").addEventListener("input", () => { clearTimeout(minuterieNotes); minuterieNotes = setTimeout(sauverNotes, 600); });
  $("#jour-notes").addEventListener("blur", sauverNotes);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sauverNotes(); });
  // Modifier la liste de routine
  $("#routine-modifier").onclick = () => { $("#routine-edition").hidden = false; $("#routine-liste").hidden = true; rendreEditionRoutine(); };
  $("#routine-terminer").onclick = () => { $("#routine-edition").hidden = true; $("#routine-liste").hidden = false; rendreJournee(); };
  const ajouter = async () => {
    const nom = $("#routine-nouvelle").value.trim();
    if (!nom) return;
    await db.ecrireReglage("routine", [...(await lireRoutine()), { id: "t" + Date.now(), nom }]);
    $("#routine-nouvelle").value = "";
    rendreEditionRoutine();
  };
  $("#routine-ajouter").onclick = ajouter;
  // Détail d'une tâche
  $("#form-tache").addEventListener("submit", async (e) => {
    e.preventDefault();
    await enregistrerTache();
    $("#tache-feuille").hidden = true;
    rendreJournee();
  });
  $("#tache-annuler").onclick = () => ($("#tache-feuille").hidden = true);
  $("#form-tache").elements.faite.addEventListener("change", (e) => {
    const h = $("#form-tache").elements.heure;
    if (e.target.checked && !h.value) h.value = heureActuelle();
  });
  $("#tache-wo").onclick = async () => {
    // Enregistre la tâche, puis ouvre un work order pré-rempli pour ce jour.
    await enregistrerTache();
    $("#tache-feuille").hidden = true;
    const obs = $("#form-tache").elements.notes.value.trim();
    ouvrirFiche(null, journee.date);
    const fiche = $("#form-fiche").elements;
    fiche.demande.value = `Routine : ${tacheCourante.nom}`;
    if (obs) { fiche.probleme.value = obs; fiche.probleme.dispatchEvent(new Event("input", { bubbles: true })); }
    rendreJournee();
  };
  $("#routine-nouvelle").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ajouter(); } });
}

// ---------- Formulaire ----------
let ficheCourante = null;

export function ouvrirFiche(f = null, date = null) {
  ficheCourante = f || { id: String(Date.now()), date: date || aujourdhui(), statut: "suivre" };
  const form = $("#form-fiche");
  for (const champ of ["date", "wo", "demande", "site", "equipement", "probleme", "actions", "statut", "notes"]) {
    form.elements[champ].value = ficheCourante[champ] || "";
  }
  form.elements.atout.checked = !!ficheCourante.atout;
  $("#fiche-supprimer").hidden = !f;
  $("#fiche-titre").textContent = f ? "Modifier" : "Work order";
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
  $("#nouvelle-fiche").onclick = () => ouvrirFiche(null, jourCourant);
  initJournee();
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
  rendreJournee();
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
  if (!ul.children.length) ul.innerHTML = '<p class="aide">Aucune intervention.</p>';
}

// ---------- Sauvegarde ----------
// Version 3 : journal + feuilles de journée + routine + agenda + nom du technicien.
// Les sauvegardes version 1 (journal seul) et 2 (sans journées) restent lisibles.
async function exporter() {
  const donnees = JSON.stringify({
    format: "journal-manuels-st", version: 3,
    interventions: await db.listeInterventions(),
    journees: await db.listeJournees(),
    routine: await lireRoutine(),
    notes: (await db.lireReglage("notes")) || [],
    coffre: (await db.lireReglage("coffre")) || null, // chiffré : illisible sans le code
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
    const { format, interventions, agenda = [], journees = [], routine, notes, coffre, technicien } = JSON.parse(await f.text());
    if (format !== "journal-manuels-st" || !Array.isArray(interventions) || !Array.isArray(agenda) || !Array.isArray(journees)) throw new Error("fichier non reconnu");
    for (const fiche of interventions) await db.sauverIntervention(fiche);
    for (const j of journees) await db.sauverJournee(j);
    for (const ev of agenda) await db.sauverEvenement(ev);
    if (Array.isArray(routine) && routine.length) await db.ecrireReglage("routine", routine);
    if (Array.isArray(notes)) {
      const actuelles = (await db.lireReglage("notes")) || [];
      const ids = new Set(notes.map((n) => n.id));
      await db.ecrireReglage("notes", [...actuelles.filter((n) => !ids.has(n.id)), ...notes]);
    }
    if (coffre?.donnees && !(await db.lireReglage("coffre"))) await db.ecrireReglage("coffre", coffre);
    if (technicien && !localStorage.getItem("technicien")) localStorage.setItem("technicien", technicien);
    journee = null;
    alert(`✓ Restauré : ${interventions.length} work order(s), ${journees.length} journée(s), ${agenda.length} événement(s).`);
    rendreJournal();
    rendreAgenda();
  } catch (err) {
    alert(`Restauration impossible : ${err.message}`);
  }
}

// ---------- Rapport journalier ----------
const CONSIGNES_RAPPORT = `Mets en forme ce rapport journalier d'interventions (technicien signalisation et télécommunications ferroviaires).
Garde toutes les informations factuelles telles quelles (sites, équipements, valeurs, références) : n'invente rien et ne supprime rien.
Style professionnel et concis, en français. Structure : en-tête (date, quart, technicien), résumé en 2-3 lignes, routine effectuée
(tâches faites / non faites), une section par work order (n°, requête du superviseur, site, équipement, problème constaté,
solution / étapes, statut), « Points en suspens / à suivre », puis les notes du quart.`;

async function fichesDuJour(date) {
  return (await db.listeInterventions()).filter((f) => f.date === date).sort((a, b) => a.id.localeCompare(b.id));
}

function dateLongue(date) {
  return new Date(date + "T12:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function rapportTexte(date, tech, fiches, j = null, routine = []) {
  const nb = (st) => fiches.filter((f) => f.statut === st).length;
  const lignes = [
    `RAPPORT JOURNALIER`,
    `Date : ${dateLongue(date)}${j?.quart ? " · Quart : " + QUARTS[j.quart].replace(/^\S+\s/, "") : ""}`,
    ...(tech ? [`Technicien : ${tech}`] : []),
  ];
  if (j && routine.length) {
    lignes.push("", `ROUTINE (${routine.filter((t) => j.coches?.[t.id]).length}/${routine.length})`);
    for (const t of routine) {
      const d = j.details?.[t.id] || {};
      const info = [d.heure, d.resultat === "ok" ? "RAS" : d.resultat === "anomalie" ? "ANOMALIE" : ""].filter(Boolean).join(", ");
      lignes.push(`${j.coches?.[t.id] ? "✓" : "✗"} ${t.nom}${info ? ` (${info})` : ""}${d.notes ? ` — ${d.notes}` : ""}`);
    }
  }
  lignes.push("", `WORK ORDERS : ${fiches.length} (résolus : ${nb("resolu")}, à suivre : ${nb("suivre")}, en attente de pièce : ${nb("piece")})`);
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
  if (j?.notes?.trim()) lignes.push("", "NOTES DU QUART", j.notes.trim());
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
  const j = await db.lireJournee(date);
  const routine = await lireRoutine();
  const texte = rapportTexte(date, tech, fiches, j, routine);
  $("#rapport-apercu").textContent = texte;
  // Version imprimable (PDF via le menu Imprimer d'iOS)
  const imp = $("#impression");
  imp.innerHTML = `<h1>Rapport journalier</h1><p>${echapper(dateLongue(date))}${j?.quart ? " · " + echapper(QUARTS[j.quart]) : ""}${tech ? " · " + echapper(tech) : ""}</p>` +
    (j && routine.length ? `<h2>Routine (${routine.filter((t) => j.coches?.[t.id]).length}/${routine.length})</h2>` +
      routine.map((t) => {
        const d = j.details?.[t.id] || {};
        const info = [d.heure, d.resultat === "ok" ? "RAS" : d.resultat === "anomalie" ? "ANOMALIE" : ""].filter(Boolean).join(", ");
        return `<p>${j.coches?.[t.id] ? "✓" : "✗"} ${echapper(t.nom)}${info ? ` (${echapper(info)})` : ""}${d.notes ? ` — ${echapper(d.notes)}` : ""}</p>`;
      }).join("") : "") +
    `<h2>Work orders : ${fiches.length}</h2>` +
    fiches.map((f, i) => `<h2>${i + 1}. ${f.wo ? "WO " + echapper(f.wo) + " · " : ""}${echapper(f.equipement || "Équipement non précisé")}${f.site ? " — " + echapper(f.site) : ""}</h2>` +
      (f.demande ? `<p><b>Requête du superviseur :</b> ${echapper(f.demande)}</p>` : "") +
      (f.probleme ? `<p><b>Problème constaté :</b> ${echapper(f.probleme)}</p>` : "") +
      (f.actions ? `<p><b>Solution / étapes :</b>\n${echapper(f.actions)}</p>` : "") +
      `<p><b>Statut :</b> ${STATUTS[f.statut] || ""}</p>` +
      (f.notes ? `<p><b>Remarques :</b> ${echapper(f.notes)}</p>` : "")).join("") +
    (j?.notes?.trim() ? `<h2>Notes du quart</h2><p>${echapper(j.notes.trim())}</p>` : "");
  return texte;
}

function initRapport() {
  $("#ouvrir-rapport").onclick = async () => {
    // Par défaut : la journée affichée dans le journal.
    $("#rapport-date").value = jourCourant;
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
    catch { await navigator.clipboard?.writeText(texte); $("#rapport-etat").textContent = "Texte copié."; }
  };
  $("#rapport-copier").onclick = async () => {
    await navigator.clipboard.writeText(await texteAPartager());
    $("#rapport-etat").textContent = "✓ Copié.";
  };
  $("#rapport-pdf").onclick = async () => { await majRapport(); window.print(); };
  $("#rapport-agent").onclick = async () => {
    const brut = await majRapport();
    const etat = $("#rapport-etat");
    etat.textContent = "🧠 Rédaction…";
    try {
      const propre = await generer([
        { role: "system", content: CONSIGNES_RAPPORT },
        { role: "user", content: brut },
      ], (t) => ($("#rapport-apercu").textContent = t), 1200);
      $("#rapport-apercu").textContent = propre;
      texteFinal = propre;
      etat.textContent = "✓ Prêt.";
    } catch (err) {
      etat.textContent = "✗ Agent indisponible.";
    }
  };
}
