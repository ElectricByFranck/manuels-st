// S&C ElectricByFranck · © 2026 ElectricByFranck · réf. d'origine EBF-24AD-74AA-AFC7 · PolyForm Noncommercial 1.0.0
// Outils d'interface partagés : sélecteur, échappement, message temporaire, menu d'appui long,
// recherche par mots clés (insensible aux accents), historique des recherches.
import { t } from "./i18n.js";

export const $ = (s) => document.querySelector(s);

/** Texte sûr à insérer dans du HTML. */
export function echapper(texte) {
  return String(texte).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Valeur gardée sur le téléphone (localStorage), avec repli si elle est absente ou abîmée. */
export function lireLocal(cle, defaut) {
  try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; }
}
export const ecrireLocal = (cle, valeur) => localStorage.setItem(cle, JSON.stringify(valeur));

/** Petit message temporaire en bas de l'écran (annoncé aux lecteurs d'écran). */
export function toast(texte) {
  let boite = $("#toast");
  if (!boite) {
    boite = document.createElement("div");
    boite.id = "toast";
    boite.setAttribute("role", "status");
    document.body.append(boite);
  }
  boite.textContent = texte;
  boite.classList.add("visible");
  clearTimeout(boite._minuteur);
  boite._minuteur = setTimeout(() => boite.classList.remove("visible"), 3500);
}

// ---------- Menu d'appui long (comme l'app Claude) ----------
export function fermerMenu() {
  $("#menu-bulle").hidden = true;
  document.querySelectorAll(".appuyee").forEach((el) => el.classList.remove("appuyee"));
}

/** actions = [[icône, nom, faire, danger?]] ; le menu s'ouvre près du doigt, sans sortir de l'écran. */
export function menuContextuel(actions, x, y) {
  const menu = $("#menu-bulle");
  menu.replaceChildren(...actions.map(([icone, nom, faire, danger]) => {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.setAttribute("role", "menuitem");
    if (danger) bouton.className = "danger";
    bouton.innerHTML = `<span aria-hidden="true">${icone}</span>${echapper(nom)}`;
    bouton.onclick = () => { fermerMenu(); faire(); };
    return bouton;
  }));
  menu.hidden = false;
  const largeur = menu.offsetWidth, hauteur = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(x - largeur / 2, innerWidth - largeur - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y + 12, innerHeight - hauteur - 8))}px`;
  navigator.vibrate?.(10);
  menu.querySelector("button")?.focus({ preventScroll: true });
}

/** Appui long (ou clic droit) sur les éléments « selecteur » d'un conteneur → ouvrir(élément, x, y). */
export function appuiLongSur(conteneur, selecteur, ouvrir) {
  let minuteur = null, depart = null, declenche = false;
  const annuler = () => { clearTimeout(minuteur); minuteur = null; };
  conteneur.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(selecteur);
    declenche = false;
    if (!el) return;
    depart = { x: e.clientX, y: e.clientY };
    annuler();
    minuteur = setTimeout(() => {
      minuteur = null;
      declenche = true;
      el.classList.add("appuyee");
      ouvrir(el, depart.x, depart.y);
    }, 450);
  });
  conteneur.addEventListener("pointermove", (e) => {
    if (minuteur && depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 10) annuler();
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) conteneur.addEventListener(ev, annuler);
  // L'appui long ne doit pas aussi « ouvrir » l'élément au relâcher.
  conteneur.addEventListener("click", (e) => {
    if (declenche) { e.stopPropagation(); e.preventDefault(); declenche = false; }
  }, true);
  conteneur.addEventListener("contextmenu", (e) => {
    const el = e.target.closest(selecteur);
    if (!el) return;
    e.preventDefault();
    annuler();
    el.classList.add("appuyee");
    ouvrir(el, e.clientX, e.clientY);
  });
}
// Toucher ailleurs, défiler ou Échap : le menu se ferme.
document.addEventListener("pointerdown", (e) => { if (!$("#menu-bulle").hidden && !e.target.closest("#menu-bulle")) fermerMenu(); }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#menu-bulle").hidden) fermerMenu(); });
addEventListener("scroll", () => { if (!$("#menu-bulle").hidden) fermerMenu(); }, { passive: true, capture: true });

// ---------- Recherche par mots clés ----------
/** Minuscules sans accents (« Défaut » = « defaut »). */
export const sansAccents = (texte) => texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Mots d'une recherche, sans accents ni doublons. */
export const motsDe = (saisie) => [...new Set(sansAccents(saisie).split(/\s+/).filter(Boolean))];

/** Une expression par mot, insensible aux accents et aux majuscules (rapide : le texte n'est pas transformé). */
export function motifsDe(mots) {
  const accents = { a: "aàâä", e: "eéèêë", i: "iîï", o: "oôö", u: "uùûü", c: "cç", y: "yÿ" };
  return mots.map((m) => new RegExp([...m].map((ch) => (accents[ch] ? `[${accents[ch]}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join(""), "i"));
}

/**
 * Recherche dans un texte, plus précise que « tous les mots n'importe où » :
 *  - un mot très court (1 à 2 caractères : « e », « 5 », « A ») n'est pas cherché seul (il est partout) : il est
 *    rattaché au mot d'avant, en mot isolé, à moins de 12 caractères (« micrologic e » → « MicroLogic 5.2 E ») ;
 *  - chaque page reçoit une note : expression exacte ≫ mots entiers ≫ nombre d'occurrences (0 = ne correspond pas).
 * → { mots, surligner (mots à mettre en évidence), note(texte), extrait(texte) }
 */
export function requete(saisie) {
  const mots = motsDe(saisie);
  const source = (m) => motifsDe([m])[0].source;
  const isole = (src) => String.raw`(?<![\p{L}\p{N}])(?:${src})(?![\p{L}\p{N}])`;
  const conditions = [];
  for (const m of mots) {
    if (m.length <= 2 && conditions.length) conditions[conditions.length - 1] = String.raw`${conditions.at(-1)}[^\n]{0,12}?${isole(source(m))}`;
    else conditions.push(m.length <= 2 ? isole(source(m)) : source(m));
  }
  const obligatoires = conditions.map((c) => new RegExp(c, "iu"));
  const comptes = conditions.map((c) => new RegExp(c, "giu"));
  const longs = mots.filter((m) => m.length > 2);
  const entiers = longs.map((m) => new RegExp(isole(source(m)), "giu"));
  const phrase = mots.length > 1 ? new RegExp(mots.map(source).join("[\\s\\-–./:,]{0,3}"), "giu") : null;
  const nb = (re, texte) => Math.min(10, (texte.match(re) || []).length);
  const surligner = longs.length ? longs : mots;
  return {
    mots,
    surligner,
    note(texte) {
      if (!texte || !mots.length || !obligatoires.every((re) => re.test(texte))) return 0;
      let n = 1;
      for (const re of comptes) n += 3 * nb(re, texte);
      for (const re of entiers) n += nb(re, texte);
      if (phrase) n += 25 * Math.min(5, nb(phrase, texte));
      return n;
    },
    /** Extrait centré sur le meilleur endroit (expression exacte, sinon la condition la plus précise). */
    extrait(texte, avant = 60, apres = 160) {
      let pos = -1;
      if (phrase) { phrase.lastIndex = 0; pos = texte.search(phrase); }
      if (pos < 0) {
        const precise = [...obligatoires].sort((a, b) => b.source.length - a.source.length)[0];
        pos = precise ? texte.search(precise) : -1;
      }
      const debut = Math.max(0, pos - avant);
      return (debut ? "…" : "") + extraitAutour(texte.slice(debut), surligner, avant, apres);
    },
  };
}

/** Extrait autour du premier mot trouvé, mots en gras (HTML sûr). */
export function extraitAutour(texte, mots, avant = 60, apres = 120) {
  const plat = sansAccents(texte);
  const pos = Math.max(0, plat.indexOf(mots[0]));
  const debut = Math.max(0, pos - avant);
  let bout = (debut ? "…" : "") + texte.slice(debut, pos + apres).replace(/\s+/g, " ") + (pos + apres < texte.length ? "…" : "");
  bout = echapper(bout);
  for (const m of mots) {
    const s = sansAccents(bout);
    let k = s.indexOf(m), sortie = "", dernier = 0;
    while (k >= 0) {
      sortie += bout.slice(dernier, k) + "<b>" + bout.slice(k, k + m.length) + "</b>";
      dernier = k + m.length;
      k = s.indexOf(m, dernier);
    }
    bout = sortie + bout.slice(dernier);
  }
  return bout;
}

// ---------- Historique des recherches (15 dernières, sur le téléphone) ----------
export const historique = {
  liste: () => lireLocal("historique-recherches", []),
  ajouter(q, ou) {
    const l = historique.liste().filter((h) => !(h.q.toLowerCase() === q.toLowerCase() && h.ou === ou));
    l.unshift({ q, ou, quand: Date.now() });
    ecrireLocal("historique-recherches", l.slice(0, 15));
  },
  retirer: (q, ou) => ecrireLocal("historique-recherches", historique.liste().filter((h) => !(h.q === q && (h.ou || "*") === ou))),
  effacer: () => localStorage.removeItem("historique-recherches"),
};

/** Puces « recherches récentes » sous un champ vide ; un toucher relance la recherche. */
export function brancherHistorique(champ, zone, lancer, filtre = () => true) {
  const afficher = () => {
    const l = historique.liste().filter(filtre);
    if (!l.length || champ.value.trim()) { zone.hidden = true; return; }
    const titre = document.createElement("small");
    titre.textContent = t("recherche.recentes");
    const puces = l.map((h) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "puce";
      b.textContent = h.q;
      b.onmousedown = (e) => e.preventDefault(); // garde le clavier ouvert
      b.onclick = () => { champ.value = h.q; zone.hidden = true; lancer(); };
      return b;
    });
    const effacer = document.createElement("button");
    effacer.type = "button";
    effacer.className = "puce effacer";
    effacer.textContent = t("recherche.effacerHistorique");
    effacer.onmousedown = (e) => e.preventDefault();
    effacer.onclick = () => { historique.effacer(); zone.hidden = true; };
    zone.replaceChildren(titre, ...puces, effacer);
    zone.hidden = false;
  };
  champ.addEventListener("focus", afficher);
  champ.addEventListener("input", afficher);
  champ.addEventListener("blur", () => setTimeout(() => { zone.hidden = true; }, 200));
}

// ---------- ✕ dans chaque barre de recherche : vide tout le champ d'un toucher ----------
/** Ajoute un petit bouton ✕ (visible quand le champ n'est pas vide). apres() : relancer l'affichage. */
export function brancherEffacer(champ, apres = () => {}) {
  if (champ.parentElement?.classList.contains("champ-recherche")) return;
  const boite = document.createElement("span");
  boite.className = "champ-recherche";
  champ.replaceWith(boite);
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = "effacer-champ";
  bouton.textContent = "✕";
  bouton.dataset.i18nAriaLabel = "commun.effacer";
  bouton.setAttribute("aria-label", t("commun.effacer"));
  boite.append(champ, bouton);
  const maj = () => { bouton.hidden = !champ.value; };
  bouton.onmousedown = (e) => e.preventDefault(); // garde le clavier ouvert
  bouton.onclick = () => {
    champ.value = "";
    maj();
    champ.dispatchEvent(new Event("input", { bubbles: true }));
    apres();
    champ.focus();
  };
  champ.addEventListener("input", maj);
  // Valeur posée par le code (historique, relance…) : le ✕ suit aussi.
  const valeur = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  Object.defineProperty(champ, "value", { configurable: true, get() { return valeur.get.call(this); }, set(v) { valeur.set.call(this, v); maj(); } });
  maj();
}

// ---------- Liste à sélection : seulement les éléments retenus, chacun avec ✕ ; « ＋ » montre les autres ----------
/**
 * zone : conteneur ; choisis / autres : identifiants ; libelle(id) : texte affiché ;
 * retirer(id) / ajouter(id) : enregistrent le changement ; rendre() : réaffiche ; aria : nom du « ＋ » (lecteur d'écran).
 */
export function listeSelective(zone, { choisis, autres, libelle = (x) => x, retirer, ajouter, rendre, aria = "" }) {
  const ouvert = zone.dataset.ouvert === "1" && autres.length > 0;
  const retenus = document.createElement("div");
  retenus.className = "puces";
  retenus.append(...choisis.map((id) => {
    const puce = document.createElement("span");
    puce.className = "puce puce-retenue";
    const x = document.createElement("button");
    x.type = "button";
    x.className = "puce-x";
    x.textContent = "✕";
    x.setAttribute("aria-label", `${t("commun.retirer")} : ${libelle(id)}`);
    x.onclick = async () => { await retirer(id); rendre(); };
    puce.append(libelle(id), x);
    return puce;
  }));
  const morceaux = [retenus];
  if (autres.length) {
    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "bouton-plus";
    plus.textContent = ouvert ? "−" : "＋";
    plus.setAttribute("aria-label", aria);
    plus.setAttribute("aria-expanded", String(ouvert));
    plus.onclick = () => { zone.dataset.ouvert = ouvert ? "" : "1"; rendre(); };
    morceaux.push(plus);
    if (ouvert) {
      const choix = document.createElement("div");
      choix.className = "puces puces-a-ajouter";
      choix.append(...autres.map((id) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "puce";
        b.textContent = `＋ ${libelle(id)}`;
        b.onclick = async () => { await ajouter(id); rendre(); };
        return b;
      }));
      morceaux.push(choix);
    }
  }
  zone.replaceChildren(...morceaux);
}
