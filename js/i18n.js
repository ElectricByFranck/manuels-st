// Traduction de l'interface (i18n). Une clé par texte ; un fichier par langue dans js/langues/.
// Ajouter une langue = ajouter un fichier js/langues/xx.js et une ligne dans LANGUES.
//
// HTML : data-i18n="cle" (texte), data-i18n-placeholder, data-i18n-aria-label, data-i18n-title.
// JS   : t("cle", { n: 3 }) — les {n} sont remplacés ; « cle.un » / « cle.plusieurs » pour le pluriel.
import fr from "./langues/fr.js";
import en from "./langues/en.js";

export const LANGUES = {
  fr: { nom: "Français", textes: fr, locale: "fr-CA" },
  en: { nom: "English", textes: en, locale: "en-CA" },
};
const CLE = "langue-app";

/** Langue choisie ; par défaut celle du téléphone si elle est proposée, sinon le français. */
export function langue() {
  const choisie = localStorage.getItem(CLE);
  if (choisie && LANGUES[choisie]) return choisie;
  const tel = (navigator.language || "fr").slice(0, 2);
  return LANGUES[tel] ? tel : "fr";
}
/** Locale pour les dates et nombres (Intl). */
export const locale = () => LANGUES[langue()].locale;

/** Texte traduit. Repli : français, puis la clé elle-même (jamais de trou dans l'interface). */
export function t(cle, vars = {}) {
  let c = cle;
  if (typeof vars.n === "number") c = `${cle}.${vars.n > 1 ? "plusieurs" : "un"}`;
  const textes = LANGUES[langue()].textes;
  let texte = textes[c] ?? fr[c] ?? textes[cle] ?? fr[cle];
  if (texte == null) {
    console.warn(`i18n : clé manquante « ${cle} »`);
    return cle;
  }
  return texte.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

/** Texte dans une langue précise (ex. la langue de la conversation, pour ce que l'agent écrit dans le fil). */
export function tPour(code, cle, vars = {}) {
  const textes = (LANGUES[code] || LANGUES[langue()]).textes;
  const texte = textes[cle] ?? fr[cle] ?? cle;
  return texte.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

/** Traduit les éléments marqués data-i18n* dans « racine » (tout le document par défaut). */
export function appliquer(racine = document) {
  document.documentElement.lang = langue();
  for (const el of racine.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  // data-i18n-placeholder → placeholder, data-i18n-aria-label → aria-label, data-i18n-title → title
  for (const attribut of ["placeholder", "aria-label", "title"]) {
    for (const el of racine.querySelectorAll(`[data-i18n-${attribut}]`)) {
      el.setAttribute(attribut, t(el.getAttribute(`data-i18n-${attribut}`)));
    }
  }
}

/** Change la langue et retraduit la page ; les écrans dynamiques écoutent l'événement « langue ». */
export function changerLangue(code) {
  if (!LANGUES[code]) return;
  localStorage.setItem(CLE, code);
  appliquer();
  window.dispatchEvent(new CustomEvent("langue", { detail: code }));
}

/** Date et heure au format de la langue choisie. */
export const dateHeure = (ms) => new Date(ms).toLocaleString(locale());
