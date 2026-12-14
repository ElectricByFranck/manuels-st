// Moteur de recherche plein texte (BM25) qui tourne entièrement sur le téléphone.
import { lirePage, toutesLesPages } from "./db.js";
import { GLOSSAIRE } from "./glossaire.js";

/** Ajoute les équivalents anglais des termes français trouvés dans la question. */
export function enrichir(requetes) {
  const texte = " " + requetes.join(" ").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ") + " ";
  const ajouts = [];
  for (const [fr, en] of Object.entries(GLOSSAIRE)) if (texte.includes(` ${fr} `)) ajouts.push(...en);
  return [...requetes, ...ajouts];
}

const K1 = 1.2, B = 0.75;
let index = new Map();      // terme -> Map(idPage -> nb d'occurrences)
let longueurs = new Map();  // idPage -> nb de termes
let longueurMoyenne = 1;

const MARQUES = /[̀-ͯ]/g; // accents détachés par normalize("NFD")

/** Mots trop courants pour guider la recherche (comparés sans accents). */
export const MOTS_VIDES = new Set(("les des une pour avec sur dans par que qui est sont pas plus the and for with " +
  "from this that are was not quel quelle quels quelles comment faire fait ete etre avoir pourquoi quand " +
  "faut dois doit peut cette ces son ses leur aux what how which when where does should can " +
  "you your about know tell connais connaissez sais savoir info infos parle moi quoi").split(" "));

export function decouper(texte) {
  return texte.toLowerCase().normalize("NFD").replace(MARQUES, "")
    .split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
}

function indexerPage(p) {
  const termes = decouper(p.texte);
  longueurs.set(p.id, termes.length);
  for (const t of termes) {
    let docs = index.get(t);
    if (!docs) index.set(t, (docs = new Map()));
    docs.set(p.id, (docs.get(p.id) || 0) + 1);
  }
}

function majMoyenne() {
  let total = 0;
  for (const l of longueurs.values()) total += l;
  longueurMoyenne = longueurs.size ? total / longueurs.size : 1;
}

/** (Re)construit l'index à partir de toutes les pages stockées. */
export async function construireIndex() {
  index = new Map();
  longueurs = new Map();
  await toutesLesPages(indexerPage);
  majMoyenne();
}

export function ajouterPages(pages) { pages.forEach(indexerPage); majMoyenne(); }

export function retirerManuel(nom) {
  const prefixe = `${nom}#`;
  for (const id of [...longueurs.keys()]) if (id.startsWith(prefixe)) longueurs.delete(id);
  for (const [t, docs] of index) {
    for (const id of docs.keys()) if (id.startsWith(prefixe)) docs.delete(id);
    if (!docs.size) index.delete(t);
  }
  majMoyenne();
}

/** Renvoie les `limite` pages les plus pertinentes : [{id, manuel, page, texte, score}] */
export async function rechercher(requetes, limite = 12) {
  const termes = [...new Set(enrichir(requetes).flatMap(decouper))];
  const N = longueurs.size;
  const scores = new Map();
  for (const t of termes) {
    const docs = index.get(t);
    if (!docs) continue;
    const idf = Math.log(1 + (N - docs.size + 0.5) / (docs.size + 0.5));
    for (const [id, tf] of docs) {
      const l = longueurs.get(id);
      const s = idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * l / longueurMoyenne));
      scores.set(id, (scores.get(id) || 0) + s);
    }
  }
  const meilleurs = [...scores].sort((a, b) => b[1] - a[1]).slice(0, limite);
  return Promise.all(meilleurs.map(async ([id, score]) => ({ ...(await lirePage(id)), score })));
}

/** Poids d'un terme : rare dans les manuels = important (même formule que BM25). */
function poids(t) {
  const docs = index.get(t);
  if (!docs) return 0;
  const N = longueurs.size;
  return Math.log(1 + (N - docs.size + 0.5) / (docs.size + 0.5));
}

/**
 * Extrait de la page centré sur le passage le plus pertinent : la fenêtre où se
 * regroupent le plus de termes cherchés (mots entiers, mots rares favorisés,
 * équivalents anglais du glossaire compris). C'est ce passage que lit l'agent.
 */
export function extrait(texte, requetes, taille = 220) {
  const cherches = new Set(decouper(enrichir(requetes).join(" ")).filter((t) => t.length >= 3 && !MOTS_VIDES.has(t)));
  // Texte normalisé + correspondance position normalisée -> position d'origine.
  let bas = "";
  const origine = [];
  for (let i = 0; i < texte.length; i++) {
    for (const c of texte[i].toLowerCase().normalize("NFD").replace(MARQUES, "")) { bas += c; origine.push(i); }
  }
  // Positions des mots entiers qui correspondent aux termes cherchés.
  const trouves = [];
  for (const m of bas.matchAll(/[a-z0-9]+/g)) {
    if (cherches.has(m[0])) trouves.push({ pos: origine[m.index], terme: m[0], poids: poids(m[0]) || 0.1 });
    if (trouves.length >= 2000) break;
  }
  // Meilleure fenêtre : somme des poids des termes DIFFÉRENTS qu'elle contient.
  const portee = taille * 0.75;
  let meilleur = 0, meilleurScore = -1;
  for (let i = 0; i < trouves.length; i++) {
    const vus = new Map();
    for (let j = i; j < trouves.length && trouves[j].pos - trouves[i].pos <= portee; j++) vus.set(trouves[j].terme, trouves[j].poids);
    let score = 0;
    for (const p of vus.values()) score += p;
    if (score > meilleurScore) { meilleurScore = score; meilleur = trouves[i].pos; }
  }
  let debut = trouves.length ? Math.max(0, Math.round(meilleur - taille * 0.2)) : 0;
  // Commence sur un début de mot plutôt qu'au milieu.
  if (debut > 0) {
    const espace = texte.slice(debut, debut + 30).search(/\s/);
    if (espace >= 0 && debut + espace < meilleur) debut += espace + 1;
  }
  const fin = debut + taille;
  return (debut > 0 ? "…" : "") + texte.slice(debut, fin).replace(/\s+/g, " ").trim() + (fin < texte.length ? "…" : "");
}

/** Distance d'édition (fautes de frappe : une lettre ou un chiffre de différence). */
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const prec = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prec[0];
    prec[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prec[j];
      prec[j] = Math.min(prec[j] + 1, prec[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prec[b.length];
}

/**
 * Corrige les références d'équipement mal tapées (« P3717 » -> « p3727 ») : un mot avec des chiffres
 * absent des manuels est remplacé par la référence la plus proche (1 caractère d'écart) qui y figure.
 * Renvoie { texte, corrections: [[tapé, corrigé]] }.
 */
export function corriger(texte) {
  const corrections = [];
  const corrige = texte.replace(/[A-Za-zÀ-ÿ]*\d[A-Za-z0-9]*/g, (mot) => {
    const t = decouper(mot)[0];
    if (!t || t.length < 4 || index.has(t)) return mot;
    let meilleur = null, nb = 0;
    for (const [terme, docs] of index) {
      if (/\d/.test(terme) && distance(t, terme) === 1 && docs.size > nb) { meilleur = terme; nb = docs.size; }
    }
    if (!meilleur) return mot;
    corrections.push([mot, meilleur.toUpperCase()]);
    return meilleur;
  });
  return { texte: corrige, corrections };
}
