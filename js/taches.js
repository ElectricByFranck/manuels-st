// S&C ElectricByFranck · © 2026 ElectricByFranck · EBF-24AD-74AA-AFC7 · voir LICENSE.md
// Tâches du superviseur et Work Orders : formulaire complet (une tâche à la fois), suivi des WO (prolongation,
// nouveau n°, échéance révisée), alarmes de retard, photos, références techniques, collègues.
// Tout reste sur le téléphone.
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, echapper, toast, lireLocal, ecrireLocal, menuContextuel, appuiLongSur } from "./interface.js";
import { ouvrirManuel } from "./lecteur.js";
import { quartOuvert } from "./quart.js";
import * as priorites from "./priorites.js";

// ---------- Catégories (icône seule sur les cartes ; noms listés en haut) ----------
// Il n'y a pas de « type WO » : n'importe quelle tâche peut avoir un Work Order associé (case dans le formulaire).
export const CATEGORIES = {
  preventive: "🛠", corrective: "🔧", inspection: "🔍", projet: "📐", depannage: "🩺", autre: "📌",
};
const categorieDe = (tache) => (CATEGORIES[tache.categorie] ? tache.categorie : "autre");
export const ORIGINES = ["assignee", "recue", "autreQuart", "aucune"];
/** Provenance d'une tâche (les anciennes tâches sans provenance étaient « assignées »). */
export const origineDe = (tache) => (tache.origine === undefined ? "assignee" : tache.origine || "aucune");
export const STATUTS = ["afaire", "encours", "attente", "termine", "ferme"];
const FINIS = new Set(["termine", "ferme"]);
let enEdition = null;       // tâche ouverte dans le formulaire
let photosEnAttente = [];   // photos ajoutées avant le premier enregistrement d'une nouvelle tâche
let quandChange = () => {};

// ---------- Dates : champs « datetime-local » ↔ millisecondes ----------
const versChamp = (ms) => {
  if (!ms) return "";
  const d = new Date(ms), z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
};
const depuisChamp = (v) => (v ? new Date(v).getTime() : null);
export const quand = (ms) => new Date(ms).toLocaleString(locale(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** Heure limite courte : « mer. 10 h 00 ». */
const heureCourte = (ms) => new Date(ms).toLocaleString(locale(), { weekday: "short", hour: "2-digit", minute: "2-digit" });

// ---------- Work Orders : échéance en vigueur et retards ----------
/** « P1 » (avec un espace devant) si le WO a une priorité. */
export const prioriteCourte = (tache) => {
  const p = tache.wo?.priorite && priorites.trouver(tache.wo.priorite);
  return p ? ` · P${p.code}` : "";
};
/** La tâche a un Work Order associé. */
export const estWo = (tache) => !!tache.wo?.numero;
/** En attente : pas terminée (une tâche avec WO n'est finie que quand le WO est FERMÉ). */
export const estEnAttente = (tache) => !(tache.statut === "ferme" || (tache.statut === "termine" && !estWo(tache)));
/** Échéance qui compte (seulement pour une tâche avec WO) : la révisée si une prolongation l'a changée, sinon celle du WO. */
export const echeanceDe = (tache) => (estWo(tache) ? tache.wo.nouvelleEcheance || tache.wo.echeance || null : null);
export const numeroWo = (tache) => tache.wo?.nouveauNumero || tache.wo?.numero || "";
/** En retard : WO (ou tâche à échéance) pas FERMÉ(E) après son échéance. */
export function enRetard(tache, maintenant = Date.now()) {
  const fin = echeanceDe(tache);
  return !!fin && fin < maintenant && tache.statut !== "ferme" && !(tache.statut === "termine" && !estWo(tache));
}

// ---------- Collègues (liste réutilisable, gérée dans Réglages ou depuis la tâche) ----------
export const collegues = {
  liste: () => lireLocal("collegues", []),
  ajouter(nom) {
    const propre = nom.trim();
    if (!propre) return;
    const l = collegues.liste();
    if (!l.some((x) => x.toLowerCase() === propre.toLowerCase())) ecrireLocal("collegues", [...l, propre].sort((a, b) => a.localeCompare(b, locale())));
  },
  retirer: (nom) => ecrireLocal("collegues", collegues.liste().filter((x) => x !== nom)),
  renommer(ancien, nouveau) {
    if (!nouveau.trim()) return;
    ecrireLocal("collegues", collegues.liste().map((x) => (x === ancien ? nouveau.trim() : x)).sort((a, b) => a.localeCompare(b, locale())));
  },
};

// ---------- Liste des tâches ----------
export async function rendre() {
  const q = await quartOuvert();
  const toutes = await db.listeTaches();
  // Ce quart : tâches et WO du quart en cours + WO ouverts des quarts précédents (pour ne rien perdre de vue).
  // Le type de la tâche se choisit dans la tâche elle-même : pas de filtre sur la page du quart.
  const visibles = toutes.filter((tache) => (q && tache.quartId === q.id) || estEnAttente(tache));
  const zone = $("#taches-liste");
  // Section cachée tant qu'il n'y a aucune tâche (on ajoute avec le petit « ＋ Tâche » en haut).
  $("#resume-taches").textContent = visibles.length ? String(visibles.length) : "";
  if (!visibles.length) {
    zone.replaceChildren(); // pas de texte d'attente sur une page vide (la recherche se fait dans le Carnet)
    return;
  }
  // Trois groupes : assignées par le superviseur · reçues pendant le quart · suivies d'un quart précédent.
  const groupes = ORIGINES.map((o) => [o, visibles.filter((x) => origineDe(x) === o)]).filter(([, l]) => l.length);
  const maintenant = Date.now();
  const tri = (a, b) => (enRetard(b, maintenant) - enRetard(a, maintenant)) || (FINIS.has(a.statut) - FINIS.has(b.statut)) ||
    ((echeanceDe(a) || Infinity) - (echeanceDe(b) || Infinity)) || (a.date - b.date);
  zone.replaceChildren(...groupes.flatMap(([origine, liste]) => {
    const titre = document.createElement("h3");
    titre.className = "titre-section";
    titre.textContent = t(`origine.${origine}`);
    return [titre, ...liste.sort(tri).map((tache) => carte(tache, maintenant))];
  }));
}

function carte(tache, maintenant) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fiche carte-tache" + (enRetard(tache, maintenant) ? " retard" : "") + (FINIS.has(tache.statut) ? " finie" : "");
  b.dataset.id = tache.id;
  const fin = echeanceDe(tache);
  const no = numeroWo(tache);
  b.setAttribute("aria-label", `${t(`categorie.${categorieDe(tache)}`)} : ${tache.titre}`);
  b.innerHTML = `<span class="icone-categorie" aria-hidden="true">${CATEGORIES[categorieDe(tache)]}</span>` +
    `<span class="corps"><span class="entete"><b>${echapper(tache.titre)}</b><span class="statut statut-${tache.statut}">${echapper(t(`statut.${tache.statut}`))}</span></span>` +
    `<small>${tache.frequence ? `🔁 ${echapper(t(`frequence.${tache.frequence}`))} · ` : ""}${tache.origineNom ? `👤 ${echapper(tache.origineNom)} · ` : ""}${no ? `🧾 WO ${echapper(no)}${prioriteCourte(tache)} · ` : ""}${fin ? `${enRetard(tache, maintenant) ? "⚠ " : "⏰ "}${echapper(quand(fin))}` : echapper(quand(tache.date))}` +
    `${tache.collegues?.length ? ` · 👥 ${tache.collegues.length}` : ""}${tache.nbPhotos ? ` · 📷 ${tache.nbPhotos}` : ""}</small></span>`;
  b.onclick = () => ouvrirFormulaire(tache.id);
  return b;
}


// ---------- Formulaire (une tâche à la fois) ----------
const champs = ["titre", "description", "categorie", "frequence", "origine", "origineNom", "statut", "notes"]; // (plus de champ « action requise » ; les anciennes valeurs restent dans le rapport)
async function ouvrirFormulaire(id = null, categorie = null) {
  enEdition = id ? await db.lireTache(id) : null;
  photosEnAttente = [];
  const tache = enEdition || { categorie: categorie || "autre", origine: "", statut: "afaire", date: Date.now() };
  const f = $("#form-tache");
  for (const c of champs) f.elements[c].value = tache[c] || "";
  f.elements.categorie.value = categorieDe(tache);
  majFrequence();
  f.elements.origine.value = tache.origine ?? "assignee";
  majOrigine();
  f.elements.statut.value = tache.statut || "afaire";
  f.elements.date.value = versChamp(tache.date || Date.now()); // rempli automatiquement, modifiable
  const wo = tache.wo || {};
  f.elements.woAssocie.checked = estWo(tache) || !!wo.associe;
  f.elements.woNumero.value = wo.numero || "";
  remplirPriorites(wo.priorite || "");
  f.elements.woEcheance.value = versChamp(wo.echeance);
  f.elements.woEcheance.dataset.auto = wo.echeanceAuto ? "1" : "";
  majDelais();
  f.elements.woProlongation.checked = !!wo.prolongation;
  f.elements.woDateDemande.value = versChamp(wo.dateDemande);
  f.elements.woNouveauNumero.value = wo.nouveauNumero || "";
  f.elements.woNouvelleEcheance.value = versChamp(wo.nouvelleEcheance);
  f.elements.woCommentaires.value = wo.commentaires || "";
  enEdition = enEdition || null;
  $("#tache-supprimer").hidden = !enEdition;
  $("#tache-feuille-titre").textContent = t(enEdition ? "taches.modifier" : "taches.nouvelle");
  majBlocWo();
  rendreCollegues(tache.collegues || []);
  // Collègues, WO, références, photos : repliés ; le résumé montre ce qu'il y a.
  for (const d of document.querySelectorAll("#form-tache details")) d.open = false;
  rendreReferences(tache.references || []);
  await rendrePhotos();
  $("#feuille-tache").hidden = false;
  if (!enEdition) f.elements.titre.focus();
}
/** Maintenance préventive et inspection : la fréquence est demandée (et obligatoire). */
export const AVEC_FREQUENCE = ["preventive", "inspection"];
function majFrequence() {
  const f = $("#form-tache");
  const avec = AVEC_FREQUENCE.includes(f.elements.categorie.value);
  $("#bloc-frequence").hidden = !avec;
  f.elements.frequence.required = avec;
}
$("#form-tache").elements.categorie.addEventListener("change", () => {
  majFrequence();
  if (!$("#bloc-frequence").hidden) $("#form-tache").elements.frequence.focus();
});
/** Provenance : une fois choisie, un nom est demandé (et obligatoire). Les noms déjà connus sont proposés. */
function majOrigine() {
  const f = $("#form-tache");
  const o = f.elements.origine.value;
  $("#bloc-origine-nom").hidden = !o;
  f.elements.origineNom.required = !!o;
  if (o) $("#origine-nom-etiquette").textContent = t(`origine.nom.${o}`);
}
$("#form-tache").elements.origine.onchange = async () => {
  majOrigine();
  const f = $("#form-tache");
  if (!f.elements.origine.value) return;
  // Suggestions : collègues + noms déjà utilisés pour cette provenance.
  const deja = (await db.listeTaches()).filter((x) => x.origine === f.elements.origine.value && x.origineNom).map((x) => x.origineNom);
  $("#liste-noms-origine").replaceChildren(...[...new Set([...deja, ...collegues.liste()])].map((n) => Object.assign(document.createElement("option"), { value: n })));
  f.elements.origineNom.focus();
};
/** Les champs du Work Order apparaissent quand la case « WO associé » est cochée. */
function majBlocWo() {
  const f = $("#form-tache");
  const wo = f.elements.woAssocie.checked;
  $("#tache-wo-ajouter").hidden = wo; // le « ＋ » disparaît une fois le WO ajouté
  $("#resume-wo").textContent = wo ? (f.elements.woNumero.value.trim() || "…") : "";
  $("#bloc-wo").hidden = !wo;
  $("#bloc-prolongation").hidden = !f.elements.woProlongation.checked;
  // Statut « Fermé » (fermeture officielle du WO) seulement quand un WO est associé.
  f.elements.statut.querySelector('option[value="ferme"]').hidden = !wo;
  if (!wo && f.elements.statut.value === "ferme") f.elements.statut.value = "termine";
}
$("#tache-wo-ajouter").onclick = () => {
  const f = $("#form-tache");
  f.elements.woAssocie.checked = true;
  majBlocWo();
  f.elements.woNumero.focus();
};
$("#form-tache").elements.woNumero.addEventListener("input", majBlocWo); // résumé : le n° du WO
$("#tache-wo-retirer").onclick = () => {
  $("#form-tache").elements.woAssocie.checked = false; // les champs du WO ne sont pas gardés à l'enregistrement
  majBlocWo();
};
// ---------- Priorité du WO : échéance calculée si rien n'est saisi ----------
function remplirPriorites(choisie) {
  const sel = $("#form-tache").elements.woPriorite;
  const l = priorites.liste();
  sel.replaceChildren(Object.assign(document.createElement("option"), { value: "", textContent: t("wo.sansPriorite") }),
    ...l.map((p) => Object.assign(document.createElement("option"), { value: p.id, textContent: priorites.libelle(p) })));
  // Une priorité supprimée depuis reste lisible sur l'ancien WO.
  if (choisie && !l.some((p) => p.id === choisie)) sel.append(Object.assign(document.createElement("option"), { value: choisie, textContent: choisie }));
  sel.value = choisie;
}
const baseWo = () => depuisChamp($("#form-tache").elements.date.value) || Date.now();
function reponseAvant() {
  const p = priorites.trouver($("#form-tache").elements.woPriorite.value);
  return p ? baseWo() + p.reponse * 60000 : null;
}
/** Échéance vide (ou calculée) : date de la tâche + rectification. Une échéance saisie à la main n'est jamais remplacée. */
function majDelais() {
  const f = $("#form-tache");
  const p = priorites.trouver(f.elements.woPriorite.value);
  const champ = f.elements.woEcheance;
  if (p && (!champ.value || champ.dataset.auto === "1")) {
    champ.value = versChamp(baseWo() + p.rectification * 60000);
    champ.dataset.auto = "1";
  } else if (!p && champ.dataset.auto === "1") { champ.value = ""; champ.dataset.auto = ""; }
  $("#wo-delais").hidden = !p;
  if (p) $("#wo-delais").textContent = t("wo.delais", { reponse: heureCourte(baseWo() + p.reponse * 60000), rectification: heureCourte(baseWo() + p.rectification * 60000) })
    + (champ.dataset.auto === "1" ? ` ${t("wo.echeanceCalculee")}` : "");
}
$("#form-tache").elements.woPriorite.onchange = majDelais;
$("#form-tache").elements.date.addEventListener("change", majDelais);
$("#form-tache").elements.woEcheance.addEventListener("input", (e) => { e.target.dataset.auto = ""; majDelais(); });

$("#form-tache").elements.woProlongation.onchange = (e) => {
  const f = $("#form-tache");
  if (e.target.checked && !f.elements.woDateDemande.value) f.elements.woDateDemande.value = versChamp(Date.now());
  majBlocWo();
};

/** Lit le formulaire en une tâche (sans perdre les champs non affichés : historique, alarme acquittée…). */
function lireFormulaire() {
  const f = $("#form-tache");
  const tache = { ...(enEdition || { cree: Date.now() }) };
  for (const c of champs) tache[c] = f.elements[c].value.trim();
  tache.date = depuisChamp(f.elements.date.value) || Date.now();
  delete tache.echeance; // pas d'échéance sur une tâche : seulement sur son WO
  tache.wo = {
    numero: f.elements.woNumero.value.trim(),
    echeance: depuisChamp(f.elements.woEcheance.value),
    echeanceAuto: f.elements.woEcheance.dataset.auto === "1" && !!f.elements.woEcheance.value,
    priorite: f.elements.woPriorite.value || null,
    reponseAvant: reponseAvant(),
    prolongation: f.elements.woProlongation.checked,
    dateDemande: f.elements.woProlongation.checked ? depuisChamp(f.elements.woDateDemande.value) : null,
    nouveauNumero: f.elements.woNouveauNumero.value.trim(),
    nouvelleEcheance: f.elements.woProlongation.checked ? depuisChamp(f.elements.woNouvelleEcheance.value) : null,
    commentaires: f.elements.woCommentaires.value.trim(),
  };
  if (!f.elements.woAssocie.checked || !estWo(tache)) delete tache.wo;
  tache.collegues = [...document.querySelectorAll("#tache-collegues button[aria-pressed=true]")].map((b) => b.dataset.nom);
  tache.references = referencesEnCours;
  return tache;
}

$("#form-tache").onsubmit = async (e) => {
  e.preventDefault();
  const tache = lireFormulaire();
  if (!tache.titre) { $("#form-tache").elements.titre.focus(); return; }
  // Préventive / inspection : la fréquence est obligatoire ; sinon, pas de fréquence.
  if (AVEC_FREQUENCE.includes(tache.categorie) && !tache.frequence) { $("#form-tache").elements.frequence.focus(); toast(t("frequence.requise")); return; }
  if (!AVEC_FREQUENCE.includes(tache.categorie)) tache.frequence = "";
  // Provenance choisie : le nom est obligatoire.
  if (tache.origine && !tache.origineNom) { $("#form-tache").elements.origineNom.focus(); toast(t("origine.nomRequis")); return; }
  if (!tache.origine) tache.origineNom = "";
  // WO associé coché : son numéro est obligatoire.
  if ($("#form-tache").elements.woAssocie.checked && !tache.wo) { $("#form-tache").elements.woNumero.focus(); toast(t("wo.numeroRequis")); return; }
  await enregistrer(tache);
  $("#feuille-tache").hidden = true;
  toast(t("taches.enregistree"));
};
/** Enregistre une tâche : quart, historique des statuts, date de fermeture. */
export async function enregistrer(tache) {
  const avant = tache.id ? await db.lireTache(tache.id) : null;
  if (!tache.quartId) tache.quartId = (await quartOuvert())?.id ?? null;
  if (!avant || avant.statut !== tache.statut) {
    tache.historique = [...(tache.historique || []), { statut: tache.statut, quand: Date.now() }];
    if (tache.statut === "ferme" || tache.statut === "termine") tache.finieLe = Date.now();
  }
  const id = await db.sauverTache(tache);
  // Photos prises avant le premier enregistrement : rattachées maintenant.
  for (const p of photosEnAttente) await db.sauverPhoto({ ...p, tacheId: id });
  photosEnAttente = [];
  await majCompteurPhotos(id);
  quandChange();
  rendre();
  return id;
}
async function majCompteurPhotos(id) {
  const tache = await db.lireTache(id);
  if (!tache) return;
  const n = (await db.photosDe(id)).length;
  if (tache.nbPhotos !== n) await db.sauverTache({ ...tache, nbPhotos: n });
}
$("#tache-annuler").onclick = () => { photosEnAttente = []; $("#feuille-tache").hidden = true; };
$("#tache-supprimer").onclick = async () => {
  if (!enEdition || !confirm(t("taches.supprimerConfirm"))) return;
  await db.supprimerTaches([enEdition.id]);
  $("#feuille-tache").hidden = true;
  quandChange();
  rendre();
};
$("#taches-ajouter").onclick = () => ouvrirFormulaire();

// ---------- Collègues dans la tâche (puces à cocher + ajout rapide) ----------
function majResumeCollegues() {
  $("#resume-tache-collegues").textContent = [...document.querySelectorAll("#tache-collegues button[aria-pressed=true]")].map((b) => b.dataset.nom).join(", ");
}
function rendreCollegues(choisis) {
  const zone = $("#tache-collegues");
  const tous = [...new Set([...collegues.liste(), ...choisis])];
  $("#tache-collegues-vide").hidden = tous.length > 0; // on les ajoute dans Réglages › Collègues
  zone.replaceChildren(...tous.map((nom) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "puce";
    b.dataset.nom = nom;
    b.textContent = nom;
    b.setAttribute("aria-pressed", String(choisis.includes(nom)));
    b.onclick = () => { b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); majResumeCollegues(); };
    return b;
  }));
  majResumeCollegues();
}


// ---------- Références techniques (manuel + page, ou document / lien) ----------
let referencesEnCours = [];
let referenceEnEdition = null; // index de la référence en cours de modification (null = nouvelle)
function rendreReferences(liste) {
  referencesEnCours = [...liste];
  const zone = $("#tache-references");
  zone.replaceChildren(...referencesEnCours.map((r, i) => {
    const ligne = document.createElement("div");
    ligne.className = "reference";
    const ouvrir = document.createElement("button");
    ouvrir.type = "button";
    ouvrir.className = "lien-reference";
    ouvrir.textContent = r.manuel ? `📚 ${r.manuel.replace(/\.pdf$/i, "").replace(/_/g, " ")}${r.page ? ` — p. ${r.page}` : ""}` : `${r.lien ? "🔗" : "📄"} ${r.texte}`;
    ouvrir.onclick = () => { if (r.manuel) ouvrirManuel(r.manuel, r.page || null); else if (r.lien) window.open(r.lien, "_blank", "noopener"); };
    const modifier = document.createElement("button");
    modifier.type = "button";
    modifier.className = "retirer";
    modifier.setAttribute("aria-label", t("appui.modifier"));
    modifier.textContent = "✎";
    modifier.onclick = () => ouvrirReference(i);
    const retirer = document.createElement("button");
    retirer.type = "button";
    retirer.className = "retirer";
    retirer.setAttribute("aria-label", t("commun.supprimer"));
    retirer.textContent = "✕";
    retirer.onclick = () => { referencesEnCours.splice(i, 1); rendreReferences(referencesEnCours); };
    ligne.append(ouvrir, modifier, retirer);
    return ligne;
  }));
  $("#resume-references").textContent = referencesEnCours.length ? String(referencesEnCours.length) : "";
}
/** Petit formulaire de référence : vide (nouvelle) ou rempli (modifier la référence n° i). */
async function ouvrirReference(i = null) {
  referenceEnEdition = i;
  const r = i === null ? {} : referencesEnCours[i];
  const manuels = await db.listeManuels();
  const choix = $("#reference-manuel");
  const nomLisible = (nom) => nom.replace(/\.pdf$/i, "").replace(/_/g, " ");
  choix.replaceChildren(new Option(t("references.autreDocument"), ""), ...manuels.sort((a, b) => a.nom.localeCompare(b.nom))
    .map((m) => new Option(nomLisible(m.nom), m.nom)));
  // Manuel retiré du téléphone depuis : il reste choisi et lisible.
  if (r.manuel && !manuels.some((m) => m.nom === r.manuel)) choix.append(new Option(nomLisible(r.manuel), r.manuel));
  choix.value = r.manuel || "";
  $("#reference-page").value = r.page || "";
  $("#reference-texte").value = r.texte || "";
  $("#reference-valider").textContent = t(i === null ? "references.ajouter" : "commun.enregistrer");
  $("#bloc-reference").hidden = false;
  majReference();
  $("#bloc-reference").scrollIntoView({ behavior: "smooth", block: "center" });
}
$("#tache-reference-ajouter").onclick = () => ouvrirReference();
function majReference() {
  const manuel = !!$("#reference-manuel").value;
  $("#reference-page").closest("label").hidden = !manuel;
  $("#reference-texte").closest("label").hidden = manuel;
}
$("#reference-manuel").onchange = majReference;
$("#reference-valider").onclick = () => {
  const manuel = $("#reference-manuel").value;
  const texte = $("#reference-texte").value.trim();
  let r;
  if (manuel) r = { manuel, page: Number($("#reference-page").value) || null };
  else if (texte) r = { texte, lien: /^https?:\/\//i.test(texte) ? texte : "" };
  else return;
  if (referenceEnEdition === null) referencesEnCours.push(r); else referencesEnCours[referenceEnEdition] = r;
  referenceEnEdition = null;
  $("#bloc-reference").hidden = true;
  rendreReferences(referencesEnCours);
};
$("#reference-annuler").onclick = () => { $("#bloc-reference").hidden = true; referenceEnEdition = null; };

// ---------- Photos de la tâche (galerie ou appareil photo ; jamais de section Photos séparée) ----------
/** Réduit une photo (1600 px max) pour garder le téléphone léger. */
export async function reduire(fichier) {
  const image = await createImageBitmap(fichier);
  const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * ratio);
  canvas.height = Math.round(image.height * ratio);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  return new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
}
let urlsPhotos = [];
async function rendrePhotos() {
  urlsPhotos.forEach((u) => URL.revokeObjectURL(u));
  urlsPhotos = [];
  const photos = [...(enEdition?.id ? await db.photosDe(enEdition.id) : []), ...photosEnAttente.map((p, i) => ({ ...p, id: `attente-${i}` }))];
  const zone = $("#tache-photos");
  zone.replaceChildren(...photos.map((p) => {
    const url = URL.createObjectURL(p.blob);
    urlsPhotos.push(url);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vignette";
    b.dataset.id = p.id;
    b.setAttribute("aria-label", p.description || t("photos.photo"));
    b.innerHTML = `<img src="${url}" alt="">${p.description ? `<small>${echapper(p.description)}</small>` : ""}`;
    b.onclick = () => voirPhoto(url, p.description);
    return b;
  }));
  $("#resume-photos").textContent = photos.length ? String(photos.length) : "";
}
async function ajouterPhotos(fichiers, remplacerId = null) {
  for (const f of fichiers) {
    try {
      const blob = await reduire(f);
      if (remplacerId) {
        const ancienne = await db.lirePhoto(remplacerId);
        await db.sauverPhoto({ ...ancienne, blob });
      } else if (enEdition?.id) {
        await db.sauverPhoto({ tacheId: enEdition.id, blob, description: "", cree: Date.now() });
      } else {
        photosEnAttente.push({ blob, description: "", cree: Date.now() });
      }
    } catch (err) { console.error(err); toast(t("photos.illisible")); }
  }
  if (enEdition?.id) await majCompteurPhotos(enEdition.id);
  await rendrePhotos();
}
for (const id of ["#photo-galerie"]) {
  $(id).addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; ajouterPhotos(f); });
}
let remplacement = null;
$("#photo-remplacer").addEventListener("change", (e) => {
  const f = [...e.target.files];
  e.target.value = "";
  if (f.length && remplacement) ajouterPhotos(f.slice(0, 1), remplacement);
  remplacement = null;
});
// Appui long sur une photo : description · remplacer · supprimer.
appuiLongSur($("#tache-photos"), ".vignette", (el, x, y) => {
  const id = el.dataset.id;
  const enAttente = String(id).startsWith("attente-");
  const index = enAttente ? Number(id.slice(8)) : null;
  menuContextuel([
    ["✎", t("photos.description"), async () => {
      const p = enAttente ? photosEnAttente[index] : await db.lirePhoto(Number(id));
      const texte = prompt(t("photos.descriptionPrompt"), p?.description || "");
      if (texte == null) return;
      if (enAttente) photosEnAttente[index].description = texte.trim();
      else await db.sauverPhoto({ ...p, description: texte.trim() });
      rendrePhotos();
    }],
    ...(enAttente ? [] : [["🔄", t("photos.remplacer"), () => { remplacement = Number(id); $("#photo-remplacer").click(); }]]),
    ["🗑", t("commun.supprimer"), async () => {
      if (!confirm(t("photos.supprimerConfirm"))) return;
      if (enAttente) photosEnAttente.splice(index, 1);
      else { await db.supprimerPhoto(Number(id)); await majCompteurPhotos(enEdition.id); }
      rendrePhotos();
    }, true],
  ], x, y);
});
/** Visionneuse de photo plein écran. */
export function voirPhoto(url, description) {
  $("#photo-grande").src = url;
  $("#photo-legende").textContent = description || "";
  $("#visionneuse-photo").hidden = false;
}
$("#photo-fermer").onclick = () => { $("#visionneuse-photo").hidden = true; $("#photo-grande").removeAttribute("src"); };

// ---------- Appui long sur une tâche ----------
appuiLongSur($("#taches-liste"), ".carte-tache", async (el, x, y) => {
  const tache = await db.lireTache(Number(el.dataset.id));
  if (!tache) return;
  const changer = (statut) => async () => { await enregistrer({ ...tache, statut }); toast(t(`statut.${statut}`)); };
  const actions = [["✎", t("appui.modifier"), () => ouvrirFormulaire(tache.id)]];
  if (estWo(tache) && tache.statut !== "ferme") actions.push(["✅", t("taches.fermerWo"), changer("ferme")]);
  if (!estWo(tache) && tache.statut !== "termine") actions.push(["✅", t("taches.terminer"), changer("termine")]);
  if (tache.statut === "afaire") actions.push(["▶", t("taches.commencer"), changer("encours")]);
  if (FINIS.has(tache.statut)) actions.push(["↺", t("taches.rouvrir"), changer("encours")]);
  if (echeanceDe(tache) && tache.statut !== "ferme") actions.push(["📅", t("alarmes.calendrier"), () => exporterCalendrier(tache)]);
  if (navigator.share) actions.push(["📤", t("commun.partager"), () => navigator.share({ text: resumeTexte(tache) }).catch(() => {})]);
  actions.push(["🗑", t("commun.supprimer"), async () => {
    if (!confirm(t("taches.supprimerConfirm"))) return;
    await db.supprimerTaches([tache.id]);
    quandChange();
    rendre();
  }, true]);
  menuContextuel(actions, x, y);
});

/** Résumé texte d'une tâche (partage, rapport). */
export function resumeTexte(tache) {
  const l = [`${CATEGORIES[categorieDe(tache)]} ${tache.titre}`];
  if (numeroWo(tache)) l.push(`WO ${tache.wo?.numero || ""}${tache.wo?.nouveauNumero ? ` → ${tache.wo.nouveauNumero}` : ""}`);
  if (tache.description) l.push(tache.description);
  if (tache.action) l.push(`${t("taches.champ.action")} : ${tache.action}`);
  if (echeanceDe(tache)) l.push(`${t("taches.champ.echeance")} : ${quand(echeanceDe(tache))}`);
  l.push(`${t("taches.champ.statut")} : ${t(`statut.${tache.statut}`)}`);
  if (tache.collegues?.length) l.push(`👥 ${tache.collegues.join(", ")}`);
  if (tache.notes) l.push(tache.notes);
  return l.join("\n");
}

// ---------- 📅 Rappel dans le Calendrier (fonctionne même app fermée) ----------
/** Fichier .ics avec alarmes 30 min avant et à l'échéance ; même identifiant = mise à jour de l'événement. */
export function exporterCalendrier(tache) {
  const fin = echeanceDe(tache);
  if (!fin) return;
  const ics = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const echapperIcs = (s) => String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const titre = `${numeroWo(tache) ? `WO ${numeroWo(tache)} — ` : ""}${tache.titre}`;
  const contenu = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ElectricByFranck//S&C//FR", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:tache-${tache.id}@manuels-st`, `SEQUENCE:${Math.floor(Date.now() / 1000)}`, `DTSTAMP:${ics(Date.now())}`,
    `DTSTART:${ics(fin)}`, `DTEND:${ics(fin + 15 * 60e3)}`, `SUMMARY:${echapperIcs(`⏰ ${titre}`)}`,
    `DESCRIPTION:${echapperIcs(resumeTexte(tache))}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT30M", `DESCRIPTION:${echapperIcs(titre)}`, "END:VALARM",
    "BEGIN:VALARM", "ACTION:AUDIO", "TRIGGER:PT0S", `DESCRIPTION:${echapperIcs(titre)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const fichier = new File([contenu], `echeance-${numeroWo(tache) || tache.id}.ics`, { type: "text/calendar" });
  if (navigator.canShare?.({ files: [fichier] })) navigator.share({ files: [fichier] }).catch(() => {});
  else { const a = document.createElement("a"); a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click(); }
}

/** Démarrage. changement : appelé quand une tâche change (alarmes, rapport). */
export function initTaches({ changement }) {
  quandChange = changement;
  // Une seule fois : l'ancienne catégorie « Work Order » devient « Autre » (le WO reste associé à la tâche).
  if (!localStorage.getItem("taches-sans-categorie-wo")) {
    db.listeTaches().then(async (l) => {
      for (const x of l.filter((x) => x.categorie === "wo")) await db.sauverTache({ ...x, categorie: "autre" });
      localStorage.setItem("taches-sans-categorie-wo", "1");
    }).catch(console.error);
  }
  window.addEventListener("langue", () => rendre());
}
export { ouvrirFormulaire };
