// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// 💾 Sauvegarde complète, pour ne rien perdre si l'icône de l'app est supprimée (iOS efface alors tout son espace) :
//  - quarts, tâches et leurs photos, carnet, notes de pages, réglages personnels (collègues, checklist, priorités…) ;
//  - My Place tel quel, c'est-à-dire CHIFFRÉ : la sauvegarde ne le rend jamais lisible (il faut ton mot de passe maître) ;
//  - jamais les clés de l'agent IA ; pas les manuels PDF (ils se réimportent depuis tes dossiers).
// iOS ne laisse pas une app web écrire un fichier sans un toucher : la sauvegarde est préparée toute seule et proposée
// (bandeau après chaque quart, puis selon la fréquence choisie) ; un toucher › « Enregistrer dans Fichiers ».
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, toast, lireLocal, ecrireLocal } from "./interface.js";

const ESPACES = ["taches", "photos", "quarts", "carnet", "notesPages", "coffre"];
const LOCAL = ["collegues", "checklist-elements", "checklist-derniere", "wo-priorites", "feedback-app", "signets",
  "manuels-favoris", "manuels-affichage", "carnet-affichage", "lecture-pages", "myplace-delai", "rappel-sauvegarde"];
const REGLAGES = ["myplace-meta"];

// ---------- Binaire ↔ texte (photos, données chiffrées) ----------
const versB64 = (o) => { const b = new Uint8Array(o); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const depuisB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function encoder(v) {
  if (v instanceof Blob) return { $blob: versB64(await v.arrayBuffer()), type: v.type };
  if (v instanceof ArrayBuffer) return { $octets: versB64(v) };
  if (ArrayBuffer.isView(v)) return { $vue: versB64(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)) };
  if (Array.isArray(v)) return Promise.all(v.map(encoder));
  if (v && typeof v === "object") return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await encoder(x)])));
  return v;
}
function decoder(v) {
  if (v && typeof v === "object") {
    if ("$blob" in v) return new Blob([depuisB64(v.$blob)], { type: v.type || "" });
    if ("$octets" in v) return depuisB64(v.$octets).buffer;
    if ("$vue" in v) return depuisB64(v.$vue);
    if (Array.isArray(v)) return v.map(decoder);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decoder(x)]));
  }
  return v;
}

/** Prépare le fichier de sauvegarde complet. */
export async function preparer() {
  const espaces = {};
  for (const e of ESPACES) espaces[e] = await encoder(await db.toutEspace(e));
  const local = Object.fromEntries(LOCAL.filter((k) => localStorage.getItem(k) !== null).map((k) => [k, localStorage.getItem(k)]));
  const reglages = {};
  for (const k of REGLAGES) { const v = await db.lireReglage(k); if (v != null) reglages[k] = v; }
  const contenu = JSON.stringify({ format: "sauvegarde-st", version: 1, cree: new Date().toISOString(), espaces, local, reglages });
  const jour = new Date().toISOString().slice(0, 10);
  return new File([contenu], `Sauvegarde-ElectricByFranck-${jour}.json`, { type: "application/json" });
}

/** Un toucher : la feuille de partage d'iOS s'ouvre (« Enregistrer dans Fichiers »). */
export async function sauvegarder() {
  const fichier = await preparer();
  try {
    if (navigator.canShare?.({ files: [fichier] })) await navigator.share({ files: [fichier], title: t("sauvegarde.titre") });
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    ecrireLocal("derniere-sauvegarde", Date.now());
    toast(t("sauvegarde.ok"));
    majRappel();
    return true;
  } catch { return false; } // annulé
}

/** Restaure une sauvegarde : remplace le contenu actuel (sauf les manuels). */
export async function restaurer(fichier) {
  const d = JSON.parse(await fichier.text());
  if (d.format !== "sauvegarde-st") throw new Error(t("sauvegarde.pasUneSauvegarde"));
  if (!confirm(t("sauvegarde.restaurerConfirm", { date: new Date(d.cree).toLocaleString(locale()) }))) return false;
  for (const e of ESPACES) if (d.espaces?.[e]) await db.remplacerEspace(e, decoder(d.espaces[e]));
  for (const [k, v] of Object.entries(d.local || {})) if (LOCAL.includes(k)) localStorage.setItem(k, v);
  for (const [k, v] of Object.entries(d.reglages || {})) if (REGLAGES.includes(k)) await db.ecrireReglage(k, v);
  ecrireLocal("derniere-sauvegarde", Date.now());
  return true;
}

// ---------- Rappel : bandeau sur la page du quart ----------
// Délai entre deux rappels, en heures. « quart » : après chaque quart terminé (et au moins chaque semaine).
const HEURES = { heure: 1, quart: 0, jour: 24, semaine: 168 };
export const frequence = () => lireLocal("rappel-sauvegarde", "quart");
export const derniere = () => lireLocal("derniere-sauvegarde", 0);
/** Faut-il proposer une sauvegarde maintenant ? */
async function aProposer() {
  const der = derniere();
  // « Plus tard » : répit de 12 h (1 h si le rappel est « chaque heure »).
  const repit = frequence() === "heure" ? 1 : 12;
  if (lireLocal("sauvegarde-ignoree", 0) > Date.now() - repit * 3600e3) return false;
  const quarts = (await db.toutEspace("quarts")).filter((q) => q.fin);
  const rien = !quarts.length && !(await db.toutEspace("coffre")).length && !(await db.toutEspace("carnet")).length;
  if (rien) return false;                                                          // rien à sauvegarder
  const heures = HEURES[frequence()] ?? 0;
  const quartDepuis = quarts.some((q) => q.fin > der);
  if (frequence() === "quart") return quartDepuis || Date.now() - der > 7 * 86400e3;
  return Date.now() - der > heures * 3600e3;
}
export async function majRappel() {
  const zone = $("#bandeau-sauvegarde");
  if (!zone) return;
  const afficher = await aProposer();
  zone.hidden = !afficher;
  if (afficher) {
    const der = derniere();
    $("#bandeau-sauvegarde-texte").textContent = der
      ? t("sauvegarde.rappelDepuis", { date: new Date(der).toLocaleDateString(locale(), { day: "numeric", month: "long" }) })
      : t("sauvegarde.rappelJamais");
  }
}
$("#bandeau-sauvegarde-ok").onclick = () => sauvegarder();
$("#bandeau-sauvegarde-plus-tard").onclick = () => { ecrireLocal("sauvegarde-ignoree", Date.now()); majRappel(); };

// ---------- Stockage protégé : iOS ne vide pas les données faute d'espace ----------
export async function proteger() {
  try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; } catch { return false; }
}
// Rappel « chaque heure » : on revérifie toutes les 5 minutes, même si l'app reste ouverte (simple affichage du bandeau).
setInterval(() => { if (!document.hidden) majRappel(); }, 5 * 60000);
