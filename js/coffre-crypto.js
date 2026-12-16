// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Chiffrement de « My Place » (Web Crypto du navigateur, rien d'externe, rien n'est envoyé) :
//  - une CLÉ DE DONNÉES aléatoire (AES-GCM 256 bits) chiffre chaque élément (vecteur aléatoire de 12 octets à chaque fois) ;
//  - cette clé est elle-même enregistrée CHIFFRÉE deux fois :
//      1) par le mot de passe maître (PBKDF2-SHA-256, 600 000 itérations, sel aléatoire),
//      2) par les réponses aux questions de sécurité (même méthode, autre sel) — pour récupérer l'accès en cas d'oubli ;
//  - ni le mot de passe ni les réponses ne sont enregistrés ; la clé n'existe en mémoire que pendant que My Place est ouvert.
// Mot de passe ET réponses oubliés = données perdues : il n'existe aucune porte dérobée.
const ITERATIONS = 600000;
const enc = new TextEncoder(), dec = new TextDecoder();
const aleatoire = (n) => crypto.getRandomValues(new Uint8Array(n));
const versB64 = (o) => { const b = new Uint8Array(o); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const depuisB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Réponses, version 1 (v55 à v59) : sans accents, minuscules, espaces simples. Gardée pour reconnaître les anciennes réponses. */
const normaliserV1 = (r) => String(r).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/**
 * Réponses, version 2 : en plus, la ponctuation, les apostrophes et les tirets sont ignorés
 * (« L’Assomption. » = « l assomption » = « L-Assomption ») — iOS corrige parfois ces signes tout seul.
 */
export const normaliserReponse = (r) => normaliserV1(r).replace(/[^a-z0-9]+/g, " ").trim();

async function cleDeSecret(secret, sel, iterations) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations, hash: "SHA-256" }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const importerCle = (brut) => crypto.subtle.importKey("raw", brut, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);

// ---------- Chiffrer / déchiffrer les éléments ----------
export async function chiffrerOctets(cle, octets) {
  const iv = aleatoire(12);
  return { iv, donnees: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, octets) };
}
/** Erreur si la clé est fausse ou si les données ont été modifiées (AES-GCM vérifie l'intégrité). */
export const dechiffrerOctets = (cle, { iv, donnees }) => crypto.subtle.decrypt({ name: "AES-GCM", iv }, cle, donnees);
export const chiffrer = (cle, objet) => chiffrerOctets(cle, enc.encode(JSON.stringify(objet)));
export const dechiffrer = async (cle, enveloppe) => JSON.parse(dec.decode(await dechiffrerOctets(cle, enveloppe)));

// ---------- La clé de données, verrouillée par un secret (mot de passe ou réponses) ----------
async function verrouillerCle(cleDonnees, secret) {
  const sel = aleatoire(16);
  const kek = await cleDeSecret(secret, sel, ITERATIONS);
  const { iv, donnees } = await chiffrerOctets(kek, await crypto.subtle.exportKey("raw", cleDonnees));
  return { iterations: ITERATIONS, sel: versB64(sel), iv: versB64(iv), cle: versB64(donnees) };
}
async function ouvrirCle(verrou, secret) {
  try {
    const kek = await cleDeSecret(secret, depuisB64(verrou.sel), verrou.iterations);
    return await importerCle(await dechiffrerOctets(kek, { iv: depuisB64(verrou.iv), donnees: depuisB64(verrou.cle).buffer }));
  } catch { return null; } // mauvais secret
}
const secretQuestions = (reponses, normaliser = normaliserReponse) => reponses.map(normaliser).join("\u0000");

/** Création : nouvelle clé de données, verrouillée par le mot de passe et par les réponses. → { cle, meta } */
export async function creer(motDePasse, questions, reponses) {
  const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  return { cle, meta: { version: 2, motDePasse: await verrouillerCle(cle, motDePasse), questions,
    parQuestions: await verrouillerCle(cle, secretQuestions(reponses)) } };
}
/** Mot de passe juste → clé ; sinon null. */
export const deverrouiller = (motDePasse, meta) => ouvrirCle(meta.motDePasse, motDePasse);
/** Réponses justes → clé ; sinon null. On essaie la comparaison actuelle, puis l'ancienne (réponses créées avant la v60). */
export async function recuperer(reponses, meta) {
  // Anciennes réponses + signes changés par iOS : apostrophes/guillemets typographiques, point final.
  const v1Tolerant = (r) => normaliserV1(String(r).replace(/[‘’´`]/g, "'").replace(/[“”«»]/g, '"').replace(/[.\s]+$/, ""));
  return (await ouvrirCle(meta.parQuestions, secretQuestions(reponses)))
    || (await ouvrirCle(meta.parQuestions, secretQuestions(reponses, normaliserV1)))
    || (await ouvrirCle(meta.parQuestions, secretQuestions(reponses, v1Tolerant)));
}
/** Nouveau mot de passe (clé déjà ouverte) : seule la clé est re-verrouillée, les données ne changent pas. */
export const changerMotDePasse = async (cle, meta, nouveau) => ({ ...meta, motDePasse: await verrouillerCle(cle, nouveau) });
/** Nouvelles questions / réponses (clé déjà ouverte). */
export const changerQuestions = async (cle, meta, questions, reponses) =>
  ({ ...meta, questions, parQuestions: await verrouillerCle(cle, secretQuestions(reponses)) });
