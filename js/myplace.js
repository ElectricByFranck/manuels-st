// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// 🔒 My Place : espace privé, protégé par un mot de passe maître et entièrement CHIFFRÉ (voir coffre-crypto.js).
//  - 📋 Procédures de maintenance : étapes, note pour chaque étape, photos pour chaque étape ;
//  - 🔑 Mots de passe de systèmes : nom, identifiant, mot de passe, adresse, notes.
// Le mot de passe, les questions de sécurité et le verrouillage se règlent dans Réglages › My Place.
// Rien n'est jamais envoyé (ni à l'agent IA, ni ailleurs) ; tout est verrouillé en quittant My Place ou l'app.
import * as db from "./db.js";
import * as C from "./coffre-crypto.js";
import { t } from "./i18n.js";
import { $, echapper, toast, menuContextuel, appuiLongSur, lireLocal, ecrireLocal, motsDe, motifsDe } from "./interface.js";
import { reduire, voirPhoto } from "./taches.js";

let cle = null;                 // clé de données : en mémoire seulement pendant que My Place est ouvert
let elements = new Map();       // id → { id, type, ...contenu déchiffré } (procédures et mots de passe)
let onglet = "procedures";
let urls = [];                  // adresses temporaires des photos affichées (libérées au verrouillage)
let minuteur = null;

const lireMeta = () => db.lireReglage("myplace-meta");
const ecrireMeta = (m) => db.ecrireReglage("myplace-meta", m);
const delaiMinutes = () => Number(lireLocal("myplace-delai", 5));
const nouvelId = (p) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const ouvrirReglagesMyPlace = () => window.dispatchEvent(new CustomEvent("ouvrir-reglages", { detail: "myplace" }));

// ---------- Freins contre les essais répétés ----------
function attenteRestante() {
  const e = lireLocal("myplace-echecs", { n: 0, jusqua: 0 });
  return Math.max(0, Math.ceil((e.jusqua - Date.now()) / 1000));
}
function noterEchec() {
  const e = lireLocal("myplace-echecs", { n: 0, jusqua: 0 });
  const n = e.n + 1;
  // Dès 5 erreurs : 30 s, puis 1 min, 2 min… (jusqu'à 1 h)
  const jusqua = n >= 5 ? Date.now() + Math.min(3600, 30 * 2 ** (n - 5)) * 1000 : 0;
  ecrireLocal("myplace-echecs", { n, jusqua });
}
const effacerEchecs = () => localStorage.removeItem("myplace-echecs");

// ---------- Verrouiller / déverrouiller ----------
export function verrouiller() {
  cle = null;
  elements = new Map();
  clearTimeout(minuteur);
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  for (const id of ["#feuille-mp-procedure", "#feuille-mp-secret"]) $(id).hidden = true;
  $("#mp-liste").replaceChildren();
  $("#mp-mdp").value = "";
  $("#mp-ouvrir-etat").textContent = "";
  $("#mp-recherche").value = "";
  if (!$("#vue-myplace").hidden) rendre();
}
/** Verrouillage automatique après X minutes sans toucher l'écran. */
function relancerMinuteur() {
  clearTimeout(minuteur);
  if (cle) minuteur = setTimeout(verrouiller, delaiMinutes() * 60000);
}
for (const ev of ["pointerdown", "keydown", "input"]) document.addEventListener(ev, () => { if (cle) relancerMinuteur(); }, { passive: true, capture: true });
// L'app passe en arrière-plan (autre app, écran éteint) : verrouillé tout de suite.
document.addEventListener("visibilitychange", () => { if (document.hidden && cle) verrouiller(); });

async function chargerTout() {
  elements = new Map();
  for (const r of await db.listeCoffre()) {
    if (r.type === "photo") continue;
    try { elements.set(r.id, { id: r.id, type: r.type, ...(await C.dechiffrer(cle, r)) }); }
    catch (e) { console.error("Élément illisible", r.id, e); }
  }
}
async function enregistrer(id, type, contenu) {
  const { iv, donnees } = await C.chiffrer(cle, contenu);
  await db.sauverCoffre({ id, type, iv, donnees });
  elements.set(id, { id, type, ...contenu });
}

// ---------- Écran My Place ----------
export async function rendre() {
  const meta = await lireMeta();
  $("#mp-verrou").hidden = !!cle;
  $("#mp-contenu").hidden = !cle;
  if (!cle) {
    $("#mp-pas-configure").hidden = !!meta;
    $("#form-mp-ouvrir").hidden = !meta;
    const attente = attenteRestante();
    if (attente) $("#mp-ouvrir-etat").textContent = t("mp.attente", { s: String(attente) }); // sinon : le dernier message reste
    return;
  }
  for (const b of document.querySelectorAll("#onglets-mp [role=tab]")) b.setAttribute("aria-selected", String(b.dataset.onglet === onglet));
  const motifs = motifsDe(motsDe($("#mp-recherche").value.trim()));
  const type = onglet === "procedures" ? "procedure" : "secret";
  const liste = [...elements.values()].filter((x) => x.type === type)
    .filter((x) => motifs.every((re) => re.test(texteRecherche(x))))
    .sort((a, b) => (a.titre || a.nom || "").localeCompare(b.titre || b.nom || ""));
  $("#mp-liste").replaceChildren(...liste.map((x) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fiche element-mp";
    b.dataset.id = x.id;
    b.innerHTML = x.type === "procedure"
      ? `<span class="entete"><b>📋 ${echapper(x.titre)}</b><small>${echapper(t("mp.nEtapes", { n: String(x.etapes?.length || 0) }))}</small></span>${x.description ? `<span class="apercu-carnet">${echapper(x.description.slice(0, 120))}</span>` : ""}`
      : `<span class="entete"><b>🔑 ${echapper(x.nom)}</b><small>${echapper(x.identifiant || "")}</small></span>`;
    b.onclick = () => (x.type === "procedure" ? ouvrirProcedure(x.id) : ouvrirSecret(x.id));
    return b;
  }));
}
/** Ce qu'on cherche (jamais le mot de passe lui-même). */
const texteRecherche = (x) => x.type === "procedure"
  ? [x.titre, x.description, ...(x.etapes || []).flatMap((e) => [e.texte, e.note])].join(" ")
  : [x.nom, x.identifiant, x.adresse, x.notes].join(" ");

$("#form-mp-ouvrir").onsubmit = async (e) => {
  e.preventDefault();
  const attente = attenteRestante();
  if (attente) { $("#mp-ouvrir-etat").textContent = t("mp.attente", { s: String(attente) }); return; }
  const meta = await lireMeta();
  if (!meta) return;
  $("#mp-ouvrir-etat").textContent = t("mp.verification");
  const k = await C.deverrouiller($("#mp-mdp").value, meta);
  $("#mp-mdp").value = "";
  if (!k) { noterEchec(); $("#mp-ouvrir-etat").textContent = t("mp.mauvais"); return; }
  effacerEchecs();
  cle = k;
  await chargerTout();
  relancerMinuteur();
  rendre();
};
$("#mp-aller-reglages").onclick = ouvrirReglagesMyPlace;
// Annuler le déverrouillage : retour au quart (rien n'est ouvert).
$("#mp-ouvrir-annuler").onclick = () => { $("#mp-mdp").value = ""; window.dispatchEvent(new CustomEvent("quart", { detail: { onglet: "quart" } })); };
$("#mp-oublie").onclick = () => { ouvrirReglagesMyPlace(); setTimeout(() => afficherForm("oubli"), 50); };
$("#mp-verrouiller").onclick = verrouiller;
for (const b of document.querySelectorAll("#onglets-mp [role=tab]")) b.onclick = () => { onglet = b.dataset.onglet; rendre(); };
$("#mp-recherche").addEventListener("input", () => rendre());
$("#mp-ajouter").onclick = () => (onglet === "procedures" ? ouvrirProcedure(null) : ouvrirSecret(null));

appuiLongSur($("#mp-liste"), ".element-mp", (el, x, y) => {
  const item = elements.get(el.dataset.id);
  if (!item) return;
  const actions = [];
  if (item.type === "secret") {
    if (item.identifiant) actions.push(["👤", t("mp.copierIdentifiant"), () => copier(item.identifiant)]);
    if (item.motDePasse) actions.push(["🔑", t("mp.copierMdp"), () => copier(item.motDePasse)]);
  } else actions.push(["📖", t("commun.ouvrir"), () => ouvrirProcedure(item.id)]);
  actions.push(["🗑", t("commun.supprimer"), () => supprimerElement(item.id), true]);
  menuContextuel(actions, x, y);
});
async function copier(texte) {
  try { await navigator.clipboard.writeText(texte); toast(t("mp.copie")); } catch { /* refusé */ }
}
async function supprimerElement(id) {
  const item = elements.get(id);
  if (!item || !confirm(t("mp.supprimerConfirm", { nom: item.titre || item.nom }))) return;
  const photos = item.type === "procedure" ? item.etapes.flatMap((e) => e.photos || []) : [];
  await db.supprimerCoffre([id, ...photos]);
  elements.delete(id);
  for (const f of ["#feuille-mp-procedure", "#feuille-mp-secret"]) $(f).hidden = true;
  rendre();
}

// ---------- 🔑 Mot de passe d'un système ----------
let secretEnCours = null;
function ouvrirSecret(id) {
  if (!cle) return;
  secretEnCours = id;
  const s = id ? elements.get(id) : {};
  const f = $("#form-mp-secret");
  for (const c of ["nom", "identifiant", "motDePasse", "adresse", "notes"]) f.elements[c].value = s[c] || "";
  f.elements.motDePasse.type = "password";
  $("#mp-secret-titre").textContent = t(id ? "mp.secretModifier" : "mp.secretNouveau");
  $("#mp-secret-supprimer").hidden = !id;
  $("#feuille-mp-secret").hidden = false;
  if (!id) f.elements.nom.focus();
}
$("#mp-secret-voir").onclick = () => { const c = $("#form-mp-secret").elements.motDePasse; c.type = c.type === "password" ? "text" : "password"; };
$("#mp-secret-copier").onclick = () => copier($("#form-mp-secret").elements.motDePasse.value);
$("#mp-secret-annuler").onclick = () => { $("#feuille-mp-secret").hidden = true; };
$("#mp-secret-supprimer").onclick = () => supprimerElement(secretEnCours);
$("#form-mp-secret").onsubmit = async (e) => {
  e.preventDefault();
  if (!cle) return;
  const f = e.target;
  const contenu = Object.fromEntries(["nom", "identifiant", "motDePasse", "adresse", "notes"].map((c) => [c, f.elements[c].value.trim()]));
  if (!contenu.nom) { f.elements.nom.focus(); return; }
  contenu.motDePasse = f.elements.motDePasse.value; // gardé tel quel (espaces compris)
  contenu.modifie = Date.now();
  await enregistrer(secretEnCours || nouvelId("sec"), "secret", contenu);
  $("#feuille-mp-secret").hidden = true;
  toast(t("mp.enregistre"));
  rendre();
};

// ---------- 📋 Procédure : étapes, note et photos pour chaque étape ----------
let proc = null;                 // { id, titre, description, etapes: [{ id, texte, note, photos: [idPhoto] }] }
let photosAjoutees = [], photosRetirees = [];
function ouvrirProcedure(id) {
  if (!cle) return;
  const p = id ? elements.get(id) : null;
  proc = p ? structuredClone({ id: p.id, titre: p.titre, description: p.description, etapes: p.etapes || [] })
    : { id: null, titre: "", description: "", etapes: [{ id: nouvelId("et"), texte: "", note: "", photos: [] }] };
  photosAjoutees = []; photosRetirees = [];
  $("#mp-proc-nom").value = proc.titre || "";
  $("#mp-proc-description").value = proc.description || "";
  $("#mp-proc-titre").textContent = t(id ? "mp.procModifier" : "mp.procNouvelle");
  $("#mp-proc-supprimer").hidden = !id;
  rendreEtapes();
  $("#feuille-mp-procedure").hidden = false;
  if (!id) $("#mp-proc-nom").focus();
}
function rendreEtapes() {
  const zone = $("#mp-etapes");
  zone.replaceChildren(...proc.etapes.map((etape, i) => {
    const bloc = document.createElement("div");
    bloc.className = "etape-mp";
    bloc.innerHTML = `<div class="etape-entete"><b>${echapper(t("mp.etape", { n: String(i + 1) }))}</b><span class="etape-actions"></span></div>`;
    const actions = bloc.querySelector(".etape-actions");
    const petit = (txt, aria, faire, cache = false) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "etape-bouton"; b.textContent = txt; b.setAttribute("aria-label", aria); b.hidden = cache;
      b.onclick = faire; actions.append(b);
    };
    petit("⬆", t("checklist.monter"), () => { [proc.etapes[i - 1], proc.etapes[i]] = [proc.etapes[i], proc.etapes[i - 1]]; rendreEtapes(); }, i === 0);
    petit("⬇", t("checklist.descendre"), () => { [proc.etapes[i + 1], proc.etapes[i]] = [proc.etapes[i], proc.etapes[i + 1]]; rendreEtapes(); }, i === proc.etapes.length - 1);
    petit("✕", t("mp.etapeRetirer"), () => {
      if ((etape.texte || etape.note || etape.photos.length) && !confirm(t("mp.etapeRetirerConfirm"))) return;
      photosRetirees.push(...etape.photos);
      proc.etapes.splice(i, 1);
      rendreEtapes();
    });
    const champ = (cleChamp, placeholder, lignes) => {
      const z = document.createElement("textarea");
      z.rows = lignes; z.placeholder = placeholder; z.value = etape[cleChamp] || ""; z.setAttribute("aria-label", placeholder);
      z.oninput = () => { etape[cleChamp] = z.value; };
      bloc.append(z);
    };
    champ("texte", t("mp.etapeTexte"), 2);
    champ("note", t("mp.etapeNote"), 2);
    const vignettes = document.createElement("div");
    vignettes.className = "vignettes";
    bloc.append(vignettes);
    afficherPhotosEtape(etape, vignettes);
    const ajout = document.createElement("label");
    ajout.className = "bouton-plus";
    ajout.setAttribute("aria-label", t("photos.ajouter"));
    ajout.innerHTML = `＋<input type="file" accept="image/*" multiple hidden>`;
    ajout.querySelector("input").onchange = async (ev) => {
      const fichiers = [...ev.target.files]; ev.target.value = "";
      for (const f of fichiers) {
        try {
          const octets = await (await reduire(f)).arrayBuffer();
          const idPhoto = nouvelId("ph");
          const { iv, donnees } = await C.chiffrerOctets(cle, octets);
          await db.sauverCoffre({ id: idPhoto, type: "photo", iv, donnees });
          etape.photos.push(idPhoto);
          photosAjoutees.push(idPhoto);
        } catch (err) { console.error(err); toast(t("photos.illisible")); }
      }
      afficherPhotosEtape(etape, vignettes);
    };
    bloc.append(ajout);
    return bloc;
  }));
}
async function afficherPhotosEtape(etape, zone) {
  const vignettes = [];
  for (const idPhoto of etape.photos) {
    const r = await db.lireCoffre(idPhoto);
    if (!r) continue;
    try {
      const url = URL.createObjectURL(new Blob([await C.dechiffrerOctets(cle, r)], { type: "image/jpeg" }));
      urls.push(url);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "vignette";
      b.dataset.id = idPhoto;
      b.setAttribute("aria-label", t("photos.photo"));
      b.innerHTML = `<img src="${url}" alt="">`;
      b.onclick = () => voirPhoto(url, "");
      // Appui long (ou clic droit) : retirer la photo de l'étape.
      b.oncontextmenu = (ev) => {
        ev.preventDefault();
        menuContextuel([["🗑", t("commun.supprimer"), () => {
          etape.photos = etape.photos.filter((x) => x !== idPhoto);
          photosRetirees.push(idPhoto);
          afficherPhotosEtape(etape, zone);
        }, true]], ev.clientX, ev.clientY);
      };
      vignettes.push(b);
    } catch (err) { console.error(err); }
  }
  zone.replaceChildren(...vignettes);
}
appuiLongSur($("#mp-etapes"), ".vignette", (el, x, y) => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: x, clientY: y })));
$("#mp-etape-ajouter").onclick = () => {
  proc.etapes.push({ id: nouvelId("et"), texte: "", note: "", photos: [] });
  rendreEtapes();
  $("#mp-etapes").lastElementChild?.querySelector("textarea")?.focus();
};
$("#mp-proc-annuler").onclick = async () => {
  if (photosAjoutees.length) await db.supprimerCoffre(photosAjoutees); // photos ajoutées puis abandonnées : effacées
  $("#feuille-mp-procedure").hidden = true;
};
$("#mp-proc-supprimer").onclick = () => supprimerElement(proc.id);
$("#form-mp-procedure").onsubmit = async (e) => {
  e.preventDefault();
  if (!cle) return;
  const titre = $("#mp-proc-nom").value.trim();
  if (!titre) { $("#mp-proc-nom").focus(); return; }
  const etapes = proc.etapes.filter((x) => x.texte.trim() || x.note.trim() || x.photos.length)
    .map((x) => ({ id: x.id, texte: x.texte.trim(), note: x.note.trim(), photos: x.photos }));
  await enregistrer(proc.id || nouvelId("proc"), "procedure", { titre, description: $("#mp-proc-description").value.trim(), etapes, modifie: Date.now() });
  if (photosRetirees.length) await db.supprimerCoffre(photosRetirees);
  $("#feuille-mp-procedure").hidden = true;
  toast(t("mp.enregistre"));
  rendre();
};

// ================= Réglages › My Place : mot de passe, questions de sécurité, verrouillage =================
// Questions prédéfinies : c'est toi qui choisis les deux qui te conviennent (aucune n'est choisie d'avance).
const QUESTIONS = ["q.ville", "q.ecole", "q.animal", "q.rue", "q.ami", "q.voiture", "q.meremaiden", "q.premierEmploi",
  "q.professeur", "q.surnom", "q.villeParents", "q.equipe", "q.plat", "q.film"];
const PERSO = "perso"; // anciennes questions personnalisées : encore lues, plus proposées

/** Champ secret (mot de passe ou réponse) avec 👁 pour voir ou masquer ce que tu tapes. */
export function ajouterOeil(champ, visible = false) {
  if (champ.parentElement?.classList.contains("champ-secret")) return champ;
  champ.type = visible ? "text" : "password";
  const boite = document.createElement("span");
  boite.className = "champ-secret";
  champ.replaceWith(boite);
  const oeil = document.createElement("button");
  oeil.type = "button";
  oeil.className = "icone oeil";
  oeil.setAttribute("aria-label", t("mp.afficher"));
  const maj = () => { oeil.textContent = champ.type === "password" ? "👁" : "🙈"; oeil.setAttribute("aria-pressed", String(champ.type !== "password")); };
  oeil.onmousedown = (e) => e.preventDefault(); // garde le clavier ouvert
  oeil.onclick = () => { champ.type = champ.type === "password" ? "text" : "password"; maj(); champ.focus(); };
  boite.append(champ, oeil);
  maj();
  return champ;
}
const champReponse = (aria) => {
  const r = document.createElement("input");
  r.autocomplete = "off"; r.spellcheck = false;
  // iOS ne doit rien corriger dans une réponse (orthographe, majuscule, point, apostrophe typographique).
  for (const [a, v] of [["autocorrect", "off"], ["autocapitalize", "none"], ["autocomplete", "off"]]) r.setAttribute(a, v);
  r.placeholder = t("mp.reponse"); r.setAttribute("aria-label", aria || t("mp.reponse"));
  return r;
};

/** Deux listes de questions prédéfinies (« — Choisis une question — ») + réponses (visibles, 👁 pour masquer). */
function blocQuestions(zone) {
  zone.replaceChildren(...[0, 1].map((i) => {
    const div = document.createElement("div");
    div.className = "question-mp";
    const titre = document.createElement("small");
    titre.textContent = t("mp.question", { n: String(i + 1) });
    const sel = document.createElement("select");
    sel.setAttribute("aria-label", t("mp.question", { n: String(i + 1) }));
    sel.append(Object.assign(new Option(t("mp.choisirQuestion"), ""), { disabled: true, selected: true }),
      ...QUESTIONS.map((q) => new Option(t(`mp.${q}`), q)));
    sel.onchange = () => majChoixQuestions(zone);
    const rep = champReponse();
    div.append(titre, sel, rep);
    ajouterOeil(rep, true);
    return div;
  }));
}
/** Une question déjà choisie dans une liste n'est plus proposée dans l'autre. */
function majChoixQuestions(zone) {
  const sels = [...zone.querySelectorAll("select")];
  for (const sel of sels) {
    const autres = sels.filter((x) => x !== sel).map((x) => x.value);
    for (const o of sel.options) if (o.value) o.hidden = autres.includes(o.value);
  }
}
/** → { questions: [{cle, texte}], reponses: [..] } ou un message d'erreur. */
function lireQuestions(zone) {
  const questions = [], reponses = [];
  for (const b of zone.querySelectorAll(".question-mp")) {
    const sel = b.querySelector("select"), rep = b.querySelector("input");
    if (!sel.value) return t("mp.erreurChoisir");
    if (C.normaliserReponse(rep.value).length < 3) return t("mp.erreurReponse");
    questions.push({ cle: sel.value, texte: "" }); reponses.push(rep.value);
  }
  if (questions[0].cle === questions[1].cle) return t("mp.erreurMemeQuestion");
  return { questions, reponses };
}
const texteQuestion = (q) => (q.cle === PERSO ? q.texte : t(`mp.${q.cle}`));
function verifierNouveau(a, b) {
  if (a.length < 12) return t("mp.erreurCourt");
  if (a !== b) return t("mp.erreurDifferent");
  return null;
}
function afficherForm(nom) {
  for (const f of ["mdp", "questions", "oubli", "effacer"]) $(`#mp-form-${f}`).hidden = f !== nom;
  $("#mp-options").hidden = !!nom;
  // Champs vidés, et les mots de passe de nouveau masqués.
  for (const champ of document.querySelectorAll("[data-page=myplace] input")) {
    champ.value = "";
    const oeil = champ.nextElementSibling;
    if (oeil?.classList.contains("oeil") && !champ.closest(".question-mp, #mp-oubli-questions")) {
      champ.type = "password"; oeil.textContent = "👁"; oeil.setAttribute("aria-pressed", "false");
    }
  }
  for (const etat of document.querySelectorAll("[data-page=myplace] .etat-mp")) etat.textContent = "";
  if (nom === "questions") blocQuestions($("#mp-questions-champs"));
  if (nom === "oubli") rendreOubli();
}
/** Page Réglages › My Place. */
export async function rendreReglages() {
  const meta = await lireMeta();
  $("#mp-creer").hidden = !!meta;
  $("#mp-options").hidden = !meta;
  for (const f of ["mdp", "questions", "oubli", "effacer"]) $(`#mp-form-${f}`).hidden = true;
  $("#mp-delai").value = String(delaiMinutes());
  if (!meta) {
    for (const c of ["#mp-nouveau", "#mp-nouveau2"]) $(c).value = "";
    $("#mp-creer-etat").textContent = "";
    blocQuestions($("#mp-creer-questions"));
  }
}
export const etatReglages = async () => t((await lireMeta()) ? "mp.etatActif" : "mp.etatAConfigurer");

$("#mp-creer-valider").onclick = async () => {
  const etat = $("#mp-creer-etat");
  const erreur = verifierNouveau($("#mp-nouveau").value, $("#mp-nouveau2").value);
  if (erreur) { etat.textContent = erreur; return; }
  const q = lireQuestions($("#mp-creer-questions"));
  if (typeof q === "string") { etat.textContent = q; return; }
  etat.textContent = t("mp.creation");
  const { meta } = await C.creer($("#mp-nouveau").value, q.questions, q.reponses);
  await ecrireMeta(meta);
  effacerEchecs();
  toast(t("mp.cree"));
  rendreReglages();
};
for (const [bouton, form] of [["#mp-opt-mdp", "mdp"], ["#mp-opt-questions", "questions"], ["#mp-opt-oubli", "oubli"], ["#mp-opt-effacer", "effacer"]]) {
  $(bouton).onclick = () => afficherForm(form);
}
for (const b of document.querySelectorAll("[data-page=myplace] .mp-annuler")) b.onclick = () => rendreReglages();
$("#mp-delai").onchange = (e) => { ecrireLocal("myplace-delai", Number(e.target.value)); relancerMinuteur(); };

/** Vérifie le mot de passe actuel (avec les freins) → clé, ou null (message affiché). */
async function avecMotDePasse(champ, etat) {
  const attente = attenteRestante();
  if (attente) { etat.textContent = t("mp.attente", { s: String(attente) }); return null; }
  etat.textContent = t("mp.verification");
  const k = await C.deverrouiller(champ.value, await lireMeta());
  if (!k) { noterEchec(); etat.textContent = t("mp.mauvais"); return null; }
  effacerEchecs();
  return k;
}
$("#mp-mdp-valider").onclick = async () => {
  const etat = $("#mp-mdp-etat");
  const erreur = verifierNouveau($("#mp-mdp-nouveau").value, $("#mp-mdp-nouveau2").value);
  if (erreur) { etat.textContent = erreur; return; }
  const k = await avecMotDePasse($("#mp-mdp-actuel"), etat);
  if (!k) return;
  await ecrireMeta(await C.changerMotDePasse(k, await lireMeta(), $("#mp-mdp-nouveau").value));
  toast(t("mp.mdpChange"));
  rendreReglages();
};
$("#mp-questions-valider").onclick = async () => {
  const etat = $("#mp-questions-etat");
  const q = lireQuestions($("#mp-questions-champs"));
  if (typeof q === "string") { etat.textContent = q; return; }
  const k = await avecMotDePasse($("#mp-questions-actuel"), etat);
  if (!k) return;
  await ecrireMeta(await C.changerQuestions(k, await lireMeta(), q.questions, q.reponses));
  toast(t("mp.questionsChangees"));
  rendreReglages();
};
// 🆘 Mot de passe oublié : les réponses aux questions ouvrent la clé, puis on choisit un nouveau mot de passe.
async function rendreOubli() {
  const meta = await lireMeta();
  if (!meta) return;
  $("#mp-oubli-questions").replaceChildren(...meta.questions.map((q, i) => {
    const l = document.createElement("label");
    l.innerHTML = `<span>${echapper(texteQuestion(q))}</span>`;
    const r = champReponse(texteQuestion(q));
    r.dataset.i = String(i);
    l.append(r);
    ajouterOeil(r, true);
    return l;
  }));
}
$("#mp-oubli-valider").onclick = async () => {
  const etat = $("#mp-oubli-etat");
  const erreur = verifierNouveau($("#mp-oubli-nouveau").value, $("#mp-oubli-nouveau2").value);
  if (erreur) { etat.textContent = erreur; return; }
  const attente = attenteRestante();
  if (attente) { etat.textContent = t("mp.attente", { s: String(attente) }); return; }
  etat.textContent = t("mp.verification");
  const meta = await lireMeta();
  const k = await C.recuperer([...document.querySelectorAll("#mp-oubli-questions input")].map((x) => x.value), meta);
  if (!k) { noterEchec(); etat.textContent = t("mp.mauvaisesReponses"); return; }
  effacerEchecs();
  await ecrireMeta(await C.changerMotDePasse(k, meta, $("#mp-oubli-nouveau").value));
  toast(t("mp.mdpChange"));
  rendreReglages();
};
// 🗑 Tout effacer (dernier recours si mot de passe ET réponses sont oubliés).
$("#mp-effacer-valider").onclick = async () => {
  if ($("#mp-effacer-confirmation").value.trim().toUpperCase() !== t("mp.motEffacer").toUpperCase()) {
    $("#mp-effacer-etat").textContent = t("mp.effacerTaper", { mot: t("mp.motEffacer") });
    return;
  }
  await db.supprimerCoffre((await db.listeCoffre()).map((r) => r.id));
  await db.ecrireReglage("myplace-meta", null);
  effacerEchecs();
  verrouiller();
  toast(t("mp.efface"));
  rendreReglages();
};
for (const id of ["#mp-mdp", "#mp-nouveau", "#mp-nouveau2", "#mp-mdp-actuel", "#mp-mdp-nouveau", "#mp-mdp-nouveau2",
  "#mp-questions-actuel", "#mp-oubli-nouveau", "#mp-oubli-nouveau2"]) ajouterOeil($(id));
window.addEventListener("langue", () => { if (cle && !$("#vue-myplace").hidden) rendre(); });
