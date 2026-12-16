// Recherche par le SENS (RAG) : trouve les passages des manuels qui veulent dire la même chose
// que la question, même avec d'autres mots ou dans l'autre langue (« ça clignote rouge » ≈ « red LED flashing »).
// Le modèle de sens (≈ 130 Mo) tourne dans un thread à part ; tout reste sur le téléphone.
import * as db from "./db.js";
import { t } from "./i18n.js";
import { compresser, decouperPage, DIMENSIONS, MODELE_SENS, pourPassage, pourQuestion } from "./passages.js";

export const CACHE_MOTEUR = "sens-1";           // fichiers du moteur (gardés entre les mises à jour de l'app)
const CACHE_MODELE = "transformers-cache";       // fichiers du modèle (gérés par la bibliothèque)
const URL_MODELE = `https://huggingface.co/${MODELE_SENS}/resolve/main/onnx/model_quantized.onnx`;
export const FICHIERS_MOTEUR = ["sens-worker.js", "transformers.web.min.js", "ort.wasm.min.mjs",
  "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"].map((f) => new URL(`../vendor/sens/${f}`, import.meta.url).href);
// Témoin de plantage : si iOS ferme l'app pendant que le modèle de sens travaille, on le coupe au redémarrage.
const TEMOIN = "sens-en-cours";
const CHARGE = "sens-en-memoire"; // le modèle de sens occupe de la mémoire en ce moment

// ---------- État ----------
export async function actif() {
  if (localStorage.getItem("sens-coupe") === "1") return false;
  return (await db.lireReglage("sensActif")) === true;
}
export async function modeleTelecharge() {
  try { return !!(await (await caches.open(CACHE_MODELE)).match(URL_MODELE)); } catch { return false; }
}
/** Au démarrage : si le modèle de sens a fait planter l'app, on le coupe (retour à la recherche par mots). */
export function verifierPlantage() {
  // Plantage pendant que le modèle de sens travaillait, OU pendant une rédaction alors qu'il était en mémoire :
  // on coupe le modèle de sens (et on ne touche pas au gros modèle, qui n'y est pour rien).
  const pendantSens = localStorage.getItem(TEMOIN);
  const pendantRedaction = localStorage.getItem("generation-en-cours") && localStorage.getItem(CHARGE);
  localStorage.removeItem(CHARGE);
  if (!pendantSens && !pendantRedaction) return "";
  localStorage.removeItem(TEMOIN);
  localStorage.removeItem("generation-en-cours");
  localStorage.setItem("sens-coupe", "1");
  return t("sens.plantage");
}

// ---------- Thread du modèle ----------
let travailleur = null, numero = 0;
const attentes = new Map();
function thread() {
  if (travailleur) return travailleur;
  travailleur = new Worker(FICHIERS_MOTEUR[0], { type: "module" });
  localStorage.setItem(CHARGE, "1");
  travailleur.onmessage = ({ data }) => {
    const a = attentes.get(data.id);
    if (!a) return;
    if (data.progression) return a.progression?.(data.progression);
    attentes.delete(data.id);
    if (data.erreur) a.ko(new Error(data.erreur)); else a.ok(data);
  };
  travailleur.onerror = (e) => {
    for (const a of attentes.values()) a.ko(new Error(e.message || t("sens.erreurModele")));
    attentes.clear();
    arreter();
  };
  return travailleur;
}
function demander(message, progression) {
  return new Promise((ok, ko) => {
    const id = ++numero;
    attentes.set(id, { ok, ko, progression });
    thread().postMessage({ id, ...message });
  });
}
/** Libère la mémoire du modèle de sens (avant une grosse rédaction, ou quand l'app passe en arrière-plan). */
export function arreter() {
  travailleur?.terminate();
  travailleur = null;
  localStorage.removeItem(CHARGE);
}

/** Vecteurs (Float32, normalisés) d'une liste de textes déjà préfixés. */
async function vecteurs(textes) {
  localStorage.setItem(TEMOIN, "1");
  try { return (await demander({ type: "vecteurs", textes })).vecteurs; } finally { localStorage.removeItem(TEMOIN); }
}

/** Téléchargement unique (Wi-Fi) : moteur + modèle. progression(texte, 0..1) */
export async function installer(progression = () => {}) {
  progression("Moteur…", 0);
  const cache = await caches.open(CACHE_MOTEUR);
  for (const url of FICHIERS_MOTEUR) {
    if (await cache.match(url)) continue;
    const rep = await fetch(url, { cache: "reload" });
    if (!rep.ok) throw new Error(t("sens.fichierManquant", { nom: url.split("/").pop() }));
    await cache.put(url, rep);
  }
  const totaux = new Map();
  await demander({ type: "charger" }, ({ fichier, charge, total }) => {
    totaux.set(fichier, [charge, total]);
    let fait = 0, attendu = 0;
    for (const [a, b] of totaux.values()) { fait += a; attendu += b; }
    progression(t("sens.telechargement", { fait: Math.round(fait / 1e6), total: Math.round(attendu / 1e6) }), attendu ? fait / attendu : 0);
  });
  await db.ecrireReglage("sensActif", true);
  localStorage.removeItem("sens-coupe");
}

export async function desinstaller() {
  arreter();
  await db.ecrireReglage("sensActif", false);
  await caches.delete(CACHE_MODELE);
  await caches.delete(CACHE_MOTEUR);
  memoire = null;
}

// ---------- Index (passages + vecteurs) en mémoire ----------
// « Centrage » : on retire de chaque vecteur la moyenne de tous les passages. Sans ça, les passages
// passe-partout (avertissements, pages blanches, sommaires) ressemblent à toutes les questions.
let memoire = null; // { manuels: [{manuel, ids, v, normes: Float32Array}], moyenne: Float32Array }
export function oublierIndex() { memoire = null; }
async function index() {
  if (memoire) return memoire;
  const manuels = await db.tousLesVecteurs();
  const moyenne = new Float32Array(DIMENSIONS);
  let n = 0;
  for (const m of manuels) {
    for (let i = 0; i < m.v.length; i++) moyenne[i % DIMENSIONS] += m.v[i];
    n += m.ids.length;
  }
  for (let d = 0; d < DIMENSIONS; d++) moyenne[d] = n ? moyenne[d] / n / ECHELLE : 0;
  for (const m of manuels) {
    m.normes = new Float32Array(m.ids.length);
    for (let i = 0; i < m.ids.length; i++) {
      let s = 0;
      for (let d = 0; d < DIMENSIONS; d++) { const x = m.v[i * DIMENSIONS + d] / ECHELLE - moyenne[d]; s += x * x; }
      m.normes[i] = Math.sqrt(s) || 1;
    }
  }
  memoire = { manuels, moyenne };
  return memoire;
}
const ECHELLE = 127 * 5; // voir compresser() dans passages.js
export async function aDesPassages(nom) {
  return (await index()).manuels.some((m) => m.manuel === nom && m.ids.length);
}
export async function stats() {
  const { manuels } = await index();
  return { manuels: manuels.length, passages: manuels.reduce((n, m) => n + m.ids.length, 0) };
}

/** Passages sans contenu utile (page blanche, sommaire à pointillés). */
export function estBruit(texte) {
  return texte.length < 120 || /intentionally left blank|page laissée blanche|cette page est vide/i.test(texte) ||
    (texte.match(/.{5,}/g) || []).length >= 3;
}

/**
 * Les passages les plus proches de la question, par le sens.
 * Renvoie [{id, manuel, page, texte, sim}] (sim centré : plus c'est haut, plus c'est proche).
 */
export async function chercher(question, k = 12) {
  const { manuels, moyenne } = await index();
  if (!manuels.length) return [];
  const brut = (await vecteurs([pourQuestion(question)])).subarray(0, DIMENSIONS);
  const q = new Float32Array(DIMENSIONS);
  let nq = 0, qm = 0;
  for (let d = 0; d < DIMENSIONS; d++) { q[d] = brut[d] - moyenne[d]; nq += q[d] * q[d]; }
  nq = Math.sqrt(nq) || 1;
  for (let d = 0; d < DIMENSIONS; d++) qm += q[d] * moyenne[d];
  const garde = k * 3; // on en prend plus, pour retirer ensuite les passages sans contenu
  const meilleurs = [];
  for (const m of manuels) {
    for (let i = 0; i < m.ids.length; i++) {
      let s = 0;
      const o = i * DIMENSIONS;
      for (let d = 0; d < DIMENSIONS; d++) s += q[d] * m.v[o + d];
      const sim = (s / ECHELLE - qm) / (nq * m.normes[i]);
      if (meilleurs.length < garde || sim > meilleurs[meilleurs.length - 1].sim) {
        let j = meilleurs.length;
        while (j > 0 && meilleurs[j - 1].sim < sim) j--;
        meilleurs.splice(j, 0, { id: m.ids[i], manuel: m.manuel, sim });
        if (meilleurs.length > garde) meilleurs.pop();
      }
    }
  }
  const passages = await Promise.all(meilleurs.map((p) => db.lirePassage(p.id)));
  return meilleurs.map((p, i) => ({ ...p, page: passages[i]?.page, texte: passages[i]?.texte || "" }))
    .filter((p) => p.texte && !estBruit(p.texte)).slice(0, k);
}

// ---------- Import ----------
/** Importe le fichier index-sens.json préparé sur le PC. progression(texte, 0..1) */
export async function importerIndex(fichier, progression = () => {}) {
  progression(t("sens.lecture"), 0);
  const donnees = JSON.parse(await fichier.text());
  if (donnees.format !== "index-sens") throw new Error(t("sens.pasUnIndex"));
  if (donnees.modele !== MODELE_SENS || donnees.dimensions !== DIMENSIONS) throw new Error(t("sens.autreModele"));
  const brut = Uint8Array.from(atob(donnees.vecteurs), (c) => c.charCodeAt(0));
  const tous = new Int8Array(brut.buffer);
  const parManuel = new Map();
  donnees.passages.forEach(([m, page, texte], i) => {
    const nom = donnees.manuels[m].nom;
    if (!parManuel.has(nom)) parManuel.set(nom, []);
    parManuel.get(nom).push({ page, texte, v: tous.subarray(i * DIMENSIONS, (i + 1) * DIMENSIONS) });
  });
  let n = 0;
  for (const [nom, liste] of parManuel) {
    await db.remplacerPassages(nom, liste, DIMENSIONS);
    progression(`${++n} / ${parManuel.size} manuels`, n / parManuel.size);
  }
  memoire = null;
  return { manuels: parManuel.size, passages: donnees.passages.length };
}

/** Manuel importé sur le téléphone sans être dans l'index du PC : on calcule ses passages ici (plus lent). */
export async function indexerManuel(nom, pages, progression = () => {}) {
  const aFaire = pages.flatMap((p) => decouperPage(p.texte).map((texte) => ({ page: p.page, texte })));
  const liste = [];
  for (let i = 0; i < aFaire.length; i += 8) {
    const lot = aFaire.slice(i, i + 8);
    const brut = await vecteurs(lot.map((p) => pourPassage(nom, p.texte)));
    lot.forEach((p, j) => liste.push({ ...p, v: compresser(brut.subarray(j * DIMENSIONS, (j + 1) * DIMENSIONS)) }));
    progression(Math.min(1, (i + 8) / aFaire.length));
  }
  await db.remplacerPassages(nom, liste, DIMENSIONS);
  memoire = null;
  return liste.length;
}

/** Manuels du téléphone pas encore indexés pour la recherche par le sens. */
export async function manuelsManquants() {
  const { manuels } = await index();
  const faits = new Set(manuels.filter((m) => m.ids.length).map((m) => m.manuel));
  return (await db.listeManuels()).map((m) => m.nom).filter((nom) => !faits.has(nom));
}
/** Indexe ici, l'un après l'autre, les manuels qui manquent (à l'activation et après l'import d'un index). */
export async function indexerManquants(progression = () => {}) {
  const manquants = await manuelsManquants();
  for (const [i, nom] of manquants.entries()) {
    const pages = await db.pagesDe(nom);
    if (pages.length) await indexerManuel(nom, pages, (p) => progression(i, manquants.length, nom, p));
  }
  return manquants.length;
}
