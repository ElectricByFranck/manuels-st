// S&C ElectricByFranck — code source protégé, empreinte EBF-24AD-74AA-AFC7.
// RAG : trouve les passages des manuels à donner à l'agent pour qu'il rédige sa réponse.
// Deux recherches combinées :
//  - par le SENS (sens.js) : comprend les reformulations et le français ↔ anglais ;
//  - par les MOTS (recherche.js, BM25) : imbattable pour les références exactes (P3727, GCP 5000, codes d'alarme).
// Les deux classements sont fusionnés (« reciprocal rank fusion »).
import { decouper, enrichir, extrait, MOTS_VIDES } from "./recherche.js";

const K = 20; // fusion : poids des premiers rangs

/** Mots qui comptent dans la question (sans les mots vides). */
export function motsCles(texte) {
  return [...new Set(decouper(texte).filter((t) => t.length >= 3 && !MOTS_VIDES.has(t)))];
}

/** La page trouvée par mots contient-elle au moins 60 % des mots clés (nom du manuel compris) ? */
export function pertinentMots(question, page) {
  if (!page) return false;
  const base = motsCles(question);
  if (!base.length) return false;
  const motsPage = new Set(decouper(`${page.manuel || ""} ${page.texte}`));
  const trouves = base.filter((t) => motsPage.has(t) || enrichir([t]).slice(1).flatMap(decouper).some((e) => motsPage.has(e)));
  return trouves.length >= Math.ceil(base.length * 0.6);
}

/**
 * Recherche combinée.
 * question : ce que le technicien a écrit ; requete : la même chose réécrite par l'agent en anglais technique
 * (les manuels sont surtout en anglais), en tenant compte de la conversation.
 * outils : { rechercherMots(requetes, n) → pages BM25, chercherSens(texte, n) → passages | null }
 * Renvoie { passages: [{manuel, page, texte, sim, mots}], parMots, parSens: [passages du sens, meilleurs d'abord] }
 */
export async function chercher(question, requete, outils, nb = 4) {
  const textes = [question, requete].filter(Boolean);
  const [mots, sens] = await Promise.all([
    outils.rechercherMots(textes, 8),
    outils.chercherSens ? outils.chercherSens(requete || question, 16).catch((e) => { console.warn(e); return null; }) : null,
  ]);
  const parMots = pertinentMots(question, mots[0]) || (!!requete && pertinentMots(requete, mots[0]));

  // Fusion par page : chaque page prend des points selon son rang dans chaque recherche.
  const fiches = new Map();
  const fiche = (manuel, page) => {
    const cle = `${manuel}#${page}`;
    if (!fiches.has(cle)) fiches.set(cle, { manuel, page, score: 0, sim: 0, texteSens: "", pageMots: null });
    return fiches.get(cle);
  };
  (sens || []).forEach((p, rang) => {
    const f = fiche(p.manuel, p.page);
    if (!f.texteSens || p.sim > f.sim) { f.sim = p.sim; f.texteSens = p.texte; }
    f.score += 1 / (K + rang);
  });
  mots.forEach((p, rang) => {
    if (p.score < mots[0].score * 0.4) return;
    const f = fiche(p.manuel, p.page);
    f.pageMots = p;
    f.score += 1 / (K + rang);
  });
  const classees = [...fiches.values()].filter((f) => f.score > 0).sort((a, b) => b.score - a.score);
  const passages = classees.slice(0, nb).map((f) => ({
    manuel: f.manuel, page: f.page, sim: f.sim, mots: !!f.pageMots,
    // Passage choisi par le sens s'il y en a un, sinon la fenêtre de la page la plus dense en mots cherchés.
    texte: f.texteSens || extrait(f.pageMots.texte, textes, 600),
  }));
  return { passages, parMots, parSens: sens || [] };
}

/** Équipement d'un manuel = marque + modèle (2 premiers mots du nom) : « Axis_P3727-PLE_Guide.pdf » → « Axis P3727 ».
 *  Plusieurs documents du même équipement (fiche, guide, manuel) comptent pour un seul. */
export function equipement(nomManuel) {
  return nomManuel.replace(/\.pdf$/i, "").split(/[_\s]+/).slice(0, 2).join(" ").replace(/-[A-Z]+$/i, "");
}

/**
 * Plusieurs ÉQUIPEMENTS possibles et aucun nommé dans la question ? → liste des équipements à proposer.
 */
export function ambigus(question, passages) {
  const equipements = [...new Set(passages.map((p) => equipement(p.manuel)))];
  if (equipements.length < 2) return [];
  const cles = motsCles(question);
  const nomme = passages.some((p) => { const n = new Set(decouper(p.manuel)); return cles.some((t) => n.has(t)); });
  return nomme ? [] : equipements.slice(0, 4);
}

/**
 * Modèles précis cités dans la question : « P3737 », « Q6086-E », « M241 »… (lettres + chiffres),
 * ou un nombre juste après un nom d'équipement connu (« Hellfire 900 », « GCP 5000 »).
 * Un nombre seul (« 120 V », « 3 s ») n'est pas un modèle.
 */
export function modelesCites(question, nomsManuels) {
  const t = decouper(question);
  const noms = new Set(nomsManuels.flatMap((n) => decouper(n)).filter((x) => !/\d/.test(x) && x.length >= 3));
  const res = [];
  t.forEach((x, i) => {
    if (!/\d/.test(x) || x.length < 3) return;
    if (/[a-z]/.test(x) || (i > 0 && noms.has(t[i - 1]))) res.push(x);
  });
  return [...new Set(res)];
}

/** Ce passage concerne-t-il un des modèles cités ? (nom du manuel ; pour un code lettres+chiffres, aussi le texte) */
export function concerneModele(passage, modeles) {
  const nom = new Set(decouper(passage.manuel));
  const texte = new Set(decouper(passage.texte || ""));
  const resolution = passage.manuel === "Mes résolutions";
  return modeles.some((m) => nom.has(m) || ((resolution || /[a-z]/.test(m)) && texte.has(m)));
}
