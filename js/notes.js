// Notes : infos utiles au quotidien, et notes protégées (mots de passe) chiffrées.
//
// Chiffrement local (WebCrypto) :
// - les notes protégées sont chiffrées (AES-GCM 256) avec une CLÉ DE DONNÉES aléatoire ;
// - cette clé est elle-même enfermée deux fois : avec le CODE, et avec les RÉPONSES aux 2 questions
//   de sécurité (chacun dérivé par PBKDF2-SHA-256, 210 000 itérations).
// Code oublié : les réponses rouvrent la clé, puis on choisit un nouveau code.
// Ni le code ni les réponses ne sont enregistrés ; tout reste illisible sans l'un ou l'autre.
import * as db from "./db.js";

const $ = (s) => document.querySelector(s);
const ITERATIONS = 210000;
export const QUESTIONS = [
  "Nom de ton premier animal ?",
  "Ville de naissance de ta mère ?",
  "Nom de ton école primaire ?",
  "Ton premier employeur ?",
  "Surnom d'enfance ?",
  "Marque de ta première voiture ?",
  "Rue où tu as grandi ?",
];

function echapper(t = "") {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const versB64 = (u8) => btoa(String.fromCharCode(...u8));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** « Montréal  » = « montreal » : sans majuscules, accents ni espaces en trop. */
const normaliser = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

async function deriver(secret, sel) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: ITERATIONS, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const cleDonnees = (brut) => crypto.subtle.importKey("raw", brut, "AES-GCM", false, ["encrypt", "decrypt"]);

/** Enferme la clé de données avec un secret (code ou réponses). */
async function enfermer(brut, secret) {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await deriver(secret, sel);
  return { sel: versB64(sel), iv: versB64(iv), cle: versB64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, brut))) };
}
/** Ressort la clé de données ; échoue si le secret est faux. */
async function liberer(serrure, secret) {
  const k = await deriver(secret, deB64(serrure.sel));
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(serrure.iv) }, k, deB64(serrure.cle)));
}
async function chiffrerNotes(notes, k) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const donnees = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(notes))));
  return { iv: versB64(iv), donnees: versB64(donnees) };
}
async function dechiffrerNotes(coffre, k) {
  const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(coffre.iv) }, k, deB64(coffre.donnees));
  return JSON.parse(new TextDecoder().decode(clair));
}
const secretReponses = (r1, r2) => normaliser(r1) + "\u0001" + normaliser(r2);

// ---------- État ----------
let ouvert = null; // { k, notes } quand le coffre est déverrouillé
let noteCourante = null, noteProtegee = false;

async function notesSimples() { return (await db.lireReglage("notes")) || []; }
const lireCoffre = () => db.lireReglage("coffre");
async function sauverNotesCoffre() {
  const coffre = await lireCoffre();
  await db.ecrireReglage("coffre", { ...coffre, ...(await chiffrerNotes(ouvert.notes, ouvert.k)) });
}

function carteNote(n, protegee) {
  const b = document.createElement("button");
  b.className = "fiche";
  const apercu = protegee ? "••••••" : (n.texte || "").split("\n")[0];
  b.innerHTML = `<b>${protegee ? "🔒 " : ""}${echapper(n.titre || "Sans titre")}</b><small>${echapper(apercu)}</small>`;
  b.onclick = () => ouvrirNote(n, protegee);
  return b;
}

function etat(texte = "") { $("#coffre-etat").textContent = texte; }
function viderChamps() {
  document.querySelectorAll("#coffre-ferme input").forEach((i) => (i.value = ""));
}

export async function rendreNotes() {
  const liste = $("#liste-notes");
  liste.innerHTML = "";
  const notes = (await notesSimples()).sort((a, b) => b.modifie - a.modifie);
  for (const n of notes) liste.append(carteNote(n, false));
  if (!notes.length) liste.innerHTML = '<p class="aide">Aucune note.</p>';
  // Coffre
  const coffre = await lireCoffre();
  const existe = !!coffre?.code;
  $("#coffre-ferme").hidden = !!ouvert;
  $("#coffre-ouvert").hidden = !ouvert;
  $("#coffre-creation").hidden = existe;
  if (!existe) $("#coffre-connexion").hidden = true, $("#coffre-recuperation").hidden = true;
  else if ($("#coffre-recuperation").hidden) $("#coffre-connexion").hidden = false;
  if (ouvert) {
    const lc = $("#liste-coffre");
    lc.innerHTML = "";
    for (const n of [...ouvert.notes].sort((a, b) => b.modifie - a.modifie)) lc.append(carteNote(n, true));
    if (!ouvert.notes.length) lc.innerHTML = '<p class="aide">Aucune note protégée.</p>';
  }
}

export function verrouiller() {
  ouvert = null;
  if (noteProtegee) { $("#note-feuille").hidden = true; noteCourante = null; noteProtegee = false; }
  viderChamps();
  etat();
  $("#coffre-recuperation").hidden = true;
  if ($("#liste-coffre")) $("#liste-coffre").innerHTML = "";
  if (!$("#vue-notes").hidden) rendreNotes();
}

// ---------- Création (code + 2 questions de sécurité) ----------
async function creerCoffre() {
  const code = $("#creation-code").value, code2 = $("#creation-code2").value;
  const q1 = $("#creation-q1").value, q2 = $("#creation-q2").value;
  const r1 = $("#creation-r1").value, r2 = $("#creation-r2").value;
  if (code.length < 4) return etat("Code : 4 caractères minimum.");
  if (code !== code2) return etat("Les deux codes sont différents.");
  if (q1 === q2) return etat("Choisis deux questions différentes.");
  if (normaliser(r1).length < 2 || normaliser(r2).length < 2) return etat("Réponds aux deux questions.");
  etat("…");
  const brut = crypto.getRandomValues(new Uint8Array(32));
  const k = await cleDonnees(brut);
  const coffre = {
    version: 2,
    code: await enfermer(brut, code),
    secours: { questions: [q1, q2], ...(await enfermer(brut, secretReponses(r1, r2))) },
    ...(await chiffrerNotes([], k)),
  };
  await db.ecrireReglage("coffre", coffre);
  ouvert = { k, notes: [] };
  viderChamps();
  etat();
  rendreNotes();
}

// ---------- Ouverture avec le code ----------
async function ouvrirCoffre() {
  const code = $("#coffre-code").value;
  if (!code) return;
  etat("…");
  const coffre = await lireCoffre();
  try {
    const k = await cleDonnees(await liberer(coffre.code, code));
    ouvert = { k, notes: await dechiffrerNotes(coffre, k) };
    viderChamps();
    etat();
    rendreNotes();
  } catch {
    ouvert = null;
    etat("Code incorrect.");
  }
}

// ---------- Code oublié : réponses -> nouveau code ----------
async function montrerRecuperation() {
  const coffre = await lireCoffre();
  if (!coffre?.secours) return etat("Aucune question de sécurité enregistrée.");
  $("#recup-q1").textContent = coffre.secours.questions[0];
  $("#recup-q2").textContent = coffre.secours.questions[1];
  $("#coffre-connexion").hidden = true;
  $("#coffre-recuperation").hidden = false;
  etat();
}
async function recuperer() {
  const coffre = await lireCoffre();
  const nouveau = $("#recup-code").value, nouveau2 = $("#recup-code2").value;
  if (nouveau.length < 4) return etat("Nouveau code : 4 caractères minimum.");
  if (nouveau !== nouveau2) return etat("Les deux codes sont différents.");
  etat("…");
  let brut;
  try {
    brut = await liberer(coffre.secours, secretReponses($("#recup-r1").value, $("#recup-r2").value));
  } catch {
    return etat("Réponses incorrectes.");
  }
  coffre.code = await enfermer(brut, nouveau); // nouveau code ; les réponses restent valables
  await db.ecrireReglage("coffre", coffre);
  const k = await cleDonnees(brut);
  ouvert = { k, notes: await dechiffrerNotes(coffre, k) };
  $("#coffre-recuperation").hidden = true;
  viderChamps();
  etat("✓ Nouveau code enregistré.");
  rendreNotes();
}

// ---------- Éditeur de note ----------
function ouvrirNote(n = null, protegee = false) {
  noteProtegee = protegee;
  noteCourante = n || { id: String(Date.now()), titre: "", texte: "" };
  $("#note-titre").value = noteCourante.titre;
  $("#note-texte").value = noteCourante.texte;
  $("#note-entete").textContent = protegee ? "🔒 Note protégée" : "📌 Note";
  $("#note-supprimer").hidden = !n;
  $("#note-feuille").hidden = false;
}

async function enregistrerNote(supprimer = false) {
  const note = { ...noteCourante, titre: $("#note-titre").value.trim(), texte: $("#note-texte").value, modifie: Date.now() };
  const garder = (liste) => [...liste.filter((x) => x.id !== note.id), ...(supprimer ? [] : [note])];
  if (noteProtegee) {
    if (!ouvert) return; // verrouillé entre-temps
    ouvert.notes = garder(ouvert.notes);
    await sauverNotesCoffre();
  } else {
    await db.ecrireReglage("notes", garder(await notesSimples()));
  }
  $("#note-feuille").hidden = true;
  rendreNotes();
}

export function initNotes() {
  for (const id of ["#creation-q1", "#creation-q2"]) {
    for (const q of QUESTIONS) $(id).add(new Option(q, q));
  }
  $("#creation-q2").selectedIndex = 1;
  $("#note-nouvelle").onclick = () => ouvrirNote(null, false);
  $("#coffre-nouvelle").onclick = () => ouvrirNote(null, true);
  $("#creation-valider").onclick = creerCoffre;
  $("#coffre-ouvrir").onclick = ouvrirCoffre;
  $("#coffre-code").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ouvrirCoffre(); } });
  $("#coffre-oublie").onclick = montrerRecuperation;
  $("#recup-valider").onclick = recuperer;
  $("#recup-annuler").onclick = () => { $("#coffre-recuperation").hidden = true; $("#coffre-connexion").hidden = false; viderChamps(); etat(); };
  $("#coffre-verrouiller").onclick = verrouiller;
  $("#form-note").addEventListener("submit", (e) => { e.preventDefault(); enregistrerNote(); });
  $("#note-annuler").onclick = () => ($("#note-feuille").hidden = true);
  $("#note-supprimer").onclick = () => { if (confirm("Supprimer cette note ?")) enregistrerNote(true); };
  // Se reverrouille dès que l'app passe en arrière-plan.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && ouvert) verrouiller(); });
}
