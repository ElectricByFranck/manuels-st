// Découpage des manuels en passages pour la recherche par le sens (RAG).
// Ce fichier sert à la fois au téléphone ET à l'outil du PC (manuels-st-outils) :
// les deux découpent donc exactement de la même façon.

export const MODELE_SENS = "Xenova/multilingual-e5-small"; // comprend le français ET l'anglais
export const DIMENSIONS = 384;
export const TAILLE_PASSAGE = 600;  // caractères
const CHEVAUCHEMENT = 120;          // un passage reprend la fin du précédent (rien ne tombe entre deux)

/** Nom lisible d'un manuel (« Hellfire_900_Manual.pdf » → « Hellfire 900 Manual »). */
export function nomLisible(nom) {
  return nom.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Découpe le texte d'une page en passages d'environ 600 caractères, coupés entre deux mots. */
export function decouperPage(texte) {
  const t = texte.replace(/\s+/g, " ").trim();
  if (t.length < 40) return [];
  if (t.length <= TAILLE_PASSAGE) return [t];
  const passages = [];
  let debut = 0;
  while (debut < t.length) {
    let fin = Math.min(t.length, debut + TAILLE_PASSAGE);
    if (fin < t.length) {
      const coupure = t.lastIndexOf(" ", fin);
      if (coupure > debut + TAILLE_PASSAGE / 2) fin = coupure;
    }
    passages.push(t.slice(debut, fin).trim());
    if (fin >= t.length) break;
    let suivant = fin - CHEVAUCHEMENT;
    const espace = t.indexOf(" ", suivant);
    if (espace > 0 && espace < fin) suivant = espace + 1;
    debut = Math.max(suivant, debut + 1);
  }
  // Un dernier passage minuscule est fusionné avec le précédent.
  if (passages.length > 1 && passages.at(-1).length < 120) {
    const petit = passages.pop();
    passages[passages.length - 1] = `${passages.at(-1)} ${petit.slice(CHEVAUCHEMENT / 2)}`.trim();
  }
  return passages;
}

/** Texte donné au modèle de sens pour un passage (le nom du manuel aide à reconnaître l'équipement). */
export const pourPassage = (manuel, texte) => `passage: ${nomLisible(manuel)} — ${texte}`;
/** Texte donné au modèle de sens pour une question. */
export const pourQuestion = (question) => `query: ${question}`;

/** Vecteur normalisé (Float32) → entiers -127..127 (4 fois moins de place, même classement). */
export function compresser(vecteur) {
  const v = new Int8Array(vecteur.length);
  for (let i = 0; i < vecteur.length; i++) v[i] = Math.max(-127, Math.min(127, Math.round(vecteur[i] * 127 * 5)));
  return v;
}
/** Similarité (cosinus approché) entre une question (Float32 normalisé) et un passage compressé. */
export function similarite(question, compresse, decalage = 0) {
  let s = 0;
  for (let i = 0; i < DIMENSIONS; i++) s += question[i] * compresse[decalage + i];
  return s / (127 * 5);
}
