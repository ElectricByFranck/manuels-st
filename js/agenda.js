// Agenda personnel : horaire de travail, horaire scolaire, rendez-vous importants.
// Stocké sur le téléphone. Les rappels passent par le Calendrier de l'iPhone (fichier .ics).
import * as db from "./db.js";

const $ = (s) => document.querySelector(s);
export const TYPES = {
  travail: { nom: "Travail", icone: "🦺" },
  ecole: { nom: "École / formation", icone: "🎓" },
  rdv: { nom: "Rendez-vous important", icone: "⭐" },
};

function iso(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function versDate(s) { return new Date(s + "T12:00"); }
function ajouterJours(s, n) { const d = versDate(s); d.setDate(d.getDate() + n); return iso(d); }
function lundi(s) { const d = versDate(s); return ajouterJours(s, -((d.getDay() + 6) % 7)); }
function echapper(t = "") {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Durée en heures (gère les postes de nuit : 22:00 -> 06:00 = 8 h). */
export function duree(ev) {
  if (!ev.debut || !ev.fin) return 0;
  const [h1, m1] = ev.debut.split(":").map(Number), [h2, m2] = ev.fin.split(":").map(Number);
  let min = h2 * 60 + m2 - (h1 * 60 + m1);
  if (min <= 0) min += 24 * 60;
  return min / 60;
}

/** Toutes les occurrences (répétitions hebdomadaires comprises) entre deux dates incluses. */
export async function occurrences(du, au) {
  const resultat = [];
  for (const ev of await db.listeEvenements()) {
    if (ev.repetition === "hebdo") {
      const fin = ev.jusquau && ev.jusquau < au ? ev.jusquau : au;
      let d = ev.date;
      if (d < du) d = ajouterJours(d, Math.ceil((versDate(du) - versDate(d)) / 86400000 / 7) * 7);
      for (; d <= fin; d = ajouterJours(d, 7)) if (!(ev.exceptions || []).includes(d)) resultat.push({ ...ev, date: d });
    } else if (ev.date >= du && ev.date <= au) {
      resultat.push(ev);
    }
  }
  return resultat.sort((a, b) => (a.date + (a.debut || "")).localeCompare(b.date + (b.debut || "")));
}

// ---------- Affichage : calendrier du mois (par défaut) ou semaine ----------
let mode = localStorage.getItem("agenda-mode") === "semaine" ? "semaine" : "mois";
let semaine = lundi(iso(new Date()));
let mois = iso(new Date()).slice(0, 8) + "01";  // 1er du mois affiché
let jourChoisi = iso(new Date());

function resume(evs) {
  const heures = (t) => evs.filter((e) => e.type === t).reduce((s, e) => s + duree(e), 0);
  return `🦺 ${heures("travail").toFixed(1)} h de travail · 🎓 ${heures("ecole").toFixed(1)} h d'école · ⭐ ${evs.filter((e) => e.type === "rdv").length} rendez-vous`;
}

function boutonEvenement(ev) {
  const b = document.createElement("button");
  b.className = `evenement ${ev.type}`;
  b.innerHTML = `<b>${TYPES[ev.type].icone} ${echapper(ev.titre || TYPES[ev.type].nom)}</b>` +
    `<small>${ev.debut || ""}${ev.fin ? "–" + ev.fin : ""}${ev.lieu ? " · " + echapper(ev.lieu) : ""}${ev.repetition === "hebdo" ? " · 🔁" : ""}</small>`;
  b.onclick = async () => ouvrirEvenement((await db.listeEvenements()).find((x) => x.id === ev.id), ev.date);
  return b;
}

function titreJour(jour, auj) {
  const h = document.createElement("h3");
  h.className = jour === auj ? "aujourdhui" : "";
  h.textContent = versDate(jour).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" }) + (jour === auj ? " · aujourd'hui" : "");
  return h;
}

export async function rendreAgenda() {
  document.querySelectorAll("#bascule-agenda button").forEach((b) => b.classList.toggle("actif", b.dataset.mode === mode));
  $("#grille-mois").hidden = mode !== "mois";
  return mode === "mois" ? rendreMois() : rendreSemaine();
}

async function rendreSemaine() {
  const fin = ajouterJours(semaine, 6);
  $("#semaine-titre").textContent = `${versDate(semaine).toLocaleDateString("fr-CA", { day: "numeric", month: "short" })} – ` +
    versDate(fin).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" });
  const evs = await occurrences(semaine, fin);
  $("#semaine-resume").textContent = resume(evs);
  const zone = $("#liste-agenda");
  zone.innerHTML = "";
  const auj = iso(new Date());
  for (let i = 0; i < 7; i++) {
    const jour = ajouterJours(semaine, i);
    zone.append(titreJour(jour, auj));
    const duJour = evs.filter((e) => e.date === jour);
    if (!duJour.length) { const p = document.createElement("p"); p.className = "vide"; p.textContent = "—"; zone.append(p); }
    for (const ev of duJour) zone.append(boutonEvenement(ev));
  }
}

async function rendreMois() {
  const finMois = ajouterJours(iso(new Date(versDate(mois).getFullYear(), versDate(mois).getMonth() + 1, 1, 12)), -1);
  const titre = versDate(mois).toLocaleDateString("fr-CA", { month: "long", year: "numeric" });
  $("#semaine-titre").textContent = titre.charAt(0).toUpperCase() + titre.slice(1);
  const debutGrille = lundi(mois);
  const finGrille = ajouterJours(lundi(finMois), 6);
  const evs = await occurrences(debutGrille, finGrille);
  $("#semaine-resume").textContent = resume(evs.filter((e) => e.date >= mois && e.date <= finMois));
  const auj = iso(new Date());

  const grille = $("#grille-mois");
  grille.innerHTML = "";
  for (const j of ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]) {
    const t = document.createElement("div");
    t.className = "entete-jour";
    t.textContent = j;
    grille.append(t);
  }
  for (let jour = debutGrille; jour <= finGrille; jour = ajouterJours(jour, 1)) {
    const duJour = evs.filter((e) => e.date === jour);
    const c = document.createElement("button");
    c.type = "button";
    c.className = "case-jour" + (jour < mois || jour > finMois ? " hors-mois" : "") + (jour === auj ? " aujourdhui" : "") +
      (jour === jourChoisi ? " choisi" : "");
    c.setAttribute("aria-label", versDate(jour).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" }) +
      (duJour.length ? `, ${duJour.length} événement(s)` : ""));
    c.innerHTML = `<span class="num">${Number(jour.slice(8))}</span>` +
      duJour.slice(0, 3).map((e) => `<span class="puce ${e.type}">${echapper(e.debut || TYPES[e.type].icone)}</span>`).join("") +
      (duJour.length > 3 ? `<span class="plus">+${duJour.length - 3}</span>` : "");
    c.onclick = () => {
      jourChoisi = jour;
      if (jour < mois || jour > finMois) mois = jour.slice(0, 8) + "01";
      rendreMois();
    };
    grille.append(c);
  }

  // Détail du jour choisi sous la grille
  const zone = $("#liste-agenda");
  zone.innerHTML = "";
  zone.append(titreJour(jourChoisi, auj));
  const choisis = evs.filter((e) => e.date === jourChoisi);
  if (!choisis.length) { const p = document.createElement("p"); p.className = "vide"; p.textContent = "Rien de prévu. Utilise ＋ en haut pour ajouter à ce jour."; zone.append(p); }
  for (const ev of choisis) zone.append(boutonEvenement(ev));
}

function deplacer(sens) {
  if (mode === "semaine") semaine = ajouterJours(semaine, 7 * sens);
  else {
    const d = versDate(mois);
    mois = iso(new Date(d.getFullYear(), d.getMonth() + sens, 1, 12));
    jourChoisi = mois.slice(0, 7) === iso(new Date()).slice(0, 7) ? iso(new Date()) : mois;
  }
  rendreAgenda();
}

// ---------- Formulaire ----------
let courant = null, dateOccurrence = null;

function ouvrirEvenement(ev = null, occurrence = null, type = "travail", date = null) {
  courant = ev || { id: String(Date.now()), type, date: date || iso(new Date()), repetition: "aucune", rappel: "" };
  dateOccurrence = occurrence;
  const f = $("#form-evenement");
  for (const c of ["type", "titre", "date", "debut", "fin", "lieu", "notes", "repetition", "jusquau", "rappel"]) f.elements[c].value = courant[c] || "";
  if (!courant.repetition) f.elements.repetition.value = "aucune";
  $("#evenement-titre").textContent = ev ? "Modifier" : "Ajouter à l'agenda";
  $("#evenement-supprimer").hidden = !ev;
  $("#evenement-occurrence").hidden = !(ev && ev.repetition === "hebdo" && occurrence);
  majChamps();
  $("#evenement").hidden = false;
}

function majChamps() {
  const f = $("#form-evenement");
  f.querySelector(".jusquau").hidden = f.elements.repetition.value !== "hebdo";
}

// ---------- Export vers le Calendrier iPhone (.ics) ----------
function icsDate(date, heure) { return date.replace(/-/g, "") + "T" + (heure || "00:00").replace(":", "") + "00"; }
function icsTexte(t = "") { return t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }

function ics(ev) {
  const finDate = ev.fin && ev.debut && ev.fin <= ev.debut ? ajouterJours(ev.date, 1) : ev.date;
  const lignes = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ElectricByFranck//App//FR", "BEGIN:VEVENT",
    `UID:${ev.id}@manuels-st`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${icsDate(ev.date, ev.debut)}`, `DTEND:${icsDate(finDate, ev.fin || ev.debut)}`,
    `SUMMARY:${icsTexte(`${TYPES[ev.type].icone} ${ev.titre || TYPES[ev.type].nom}`)}`];
  if (ev.lieu) lignes.push(`LOCATION:${icsTexte(ev.lieu)}`);
  if (ev.notes) lignes.push(`DESCRIPTION:${icsTexte(ev.notes)}`);
  if (ev.repetition === "hebdo") lignes.push(`RRULE:FREQ=WEEKLY${ev.jusquau ? ";UNTIL=" + ev.jusquau.replace(/-/g, "") + "T235959" : ""}`);
  if (ev.rappel) lignes.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsTexte(ev.titre || "Rappel")}`, `TRIGGER:-PT${ev.rappel}M`, "END:VALARM");
  lignes.push("END:VEVENT", "END:VCALENDAR");
  return lignes.join("\r\n");
}

async function envoyerAuCalendrier(ev) {
  const fichier = new File([ics(ev)], `${(ev.titre || "evenement").replace(/[^\w-]+/g, "_")}.ics`, { type: "text/calendar" });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return; } catch { /* annulé */ }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(fichier);
  a.download = fichier.name;
  a.click();
}

export function initAgenda() {
  const f = $("#form-evenement");
  f.elements.repetition.addEventListener("change", majChamps);
  const lire = () => ({ ...courant, ...Object.fromEntries(new FormData(f)) });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    await db.sauverEvenement(lire());
    $("#evenement").hidden = true;
    rendreAgenda();
  });
  $("#evenement-annuler").onclick = () => ($("#evenement").hidden = true);
  $("#evenement-supprimer").onclick = async () => {
    if (!confirm(courant.repetition === "hebdo" ? "Supprimer toute la série ?" : "Supprimer cet événement ?")) return;
    await db.supprimerEvenement(courant.id);
    $("#evenement").hidden = true;
    rendreAgenda();
  };
  $("#evenement-occurrence").onclick = async () => {
    // Retire seulement ce jour-là d'un horaire répété (congé, cours annulé…).
    await db.sauverEvenement({ ...courant, exceptions: [...(courant.exceptions || []), dateOccurrence] });
    $("#evenement").hidden = true;
    rendreAgenda();
  };
  $("#evenement-calendrier").onclick = () => envoyerAuCalendrier(lire());
  $("#semaine-prec").onclick = () => deplacer(-1);
  $("#semaine-suiv").onclick = () => deplacer(1);
  $("#semaine-auj").onclick = () => { // retour à aujourd'hui
    jourChoisi = iso(new Date());
    semaine = lundi(jourChoisi);
    mois = jourChoisi.slice(0, 8) + "01";
    rendreAgenda();
  };
  document.querySelectorAll("#bascule-agenda button").forEach((b) => (b.onclick = () => {
    mode = b.dataset.mode;
    localStorage.setItem("agenda-mode", mode);
    if (mode === "semaine") semaine = lundi(jourChoisi); else mois = jourChoisi.slice(0, 8) + "01";
    rendreAgenda();
  }));
  // En vue mois, « ＋ » ajoute au jour sélectionné.
  document.querySelectorAll("[data-ajout]").forEach((b) => (b.onclick = () =>
    ouvrirEvenement(null, null, b.dataset.ajout, mode === "mois" ? jourChoisi : null)));
}
