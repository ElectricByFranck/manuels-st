// S&C ElectricByFranck · © 2026 ElectricByFranck · EBF-24AD-74AA-AFC7 · voir LICENSE.md
// Assistant manuels S&T : interface. Tout est stocké et traité sur le téléphone.
import * as db from "./db.js";
import { dessinerPage, extraireTexte, fermerPdf, ouvrirPdf, sansAccents } from "./lecteur-pdf.js";
import * as recherche from "./recherche.js";
import * as agent from "./agent-local.js";
import { initApparence } from "./apparence.js";
import * as conv from "./conversations.js";
import * as sens from "./sens.js";
import * as cloud from "./agent-cloud.js";
import * as memoire from "./memoire.js";
// Identifiant d'origine de l'app (sans effet sur son fonctionnement).
document.documentElement.dataset.origine = "EBF-24AD-74AA-AFC7";

const $ = (s) => document.querySelector(s);

// ---------- Navigation : menu latéral (☰), comme une app de discussion ----------
// L'app ne fait qu'une chose : répondre à partir des manuels (RAG), avec la Mémoire de tes résolutions.
const TITRES = { questions: "Agent", memoire: "Mémoire", manuels: "Manuels", reglages: "Réglages" };
let vueCourante = "questions";

/** Titre en haut : la conversation ouverte (écran Agent) ou le nom de la section. */
function majTitre() {
  $("#titre-vue").textContent = vueCourante === "questions" ? (conv.actuelle().titre || "Nouvelle conversation") : TITRES[vueCourante];
}
/** sens : 1 = la page arrive de la droite, -1 = de la gauche, 0 = sans animation. */
function afficher(vue, sens = 0) {
  document.querySelectorAll(".vue").forEach((v) => {
    v.hidden = v.id !== `vue-${vue}`;
    v.classList.remove("entree-droite", "entree-gauche");
  });
  document.querySelectorAll("#menu-principal button").forEach((b) => b.classList.toggle("actif", b.dataset.vue === vue));
  document.body.dataset.vue = vue;
  vueCourante = vue;
  majTitre();
  if (sens) {
    const v = $(`#vue-${vue}`);
    void v.offsetWidth; // relance l'animation
    v.classList.add(sens > 0 ? "entree-droite" : "entree-gauche");
  }
  $("#defile").scrollTo(0, 0);
  fermerTiroir();
  if (vue === "manuels") rendreManuels();
  if (vue === "memoire") memoire.rendreMemoire();
}
const tiroirOuvert = () => $("#tiroir").classList.contains("ouvert");
function ouvrirTiroir() {
  document.activeElement?.blur?.();
  rendreListeConversations();
  majEtatTiroir();
  $("#tiroir").classList.add("ouvert");
  $("#voile-tiroir").hidden = false;
}
function fermerTiroir() {
  $("#tiroir").classList.remove("ouvert");
  $("#voile-tiroir").hidden = true;
}
$("#menu-ouvrir").onclick = ouvrirTiroir;
$("#tiroir-fermer").onclick = fermerTiroir;
$("#voile-tiroir").onclick = fermerTiroir;
document.querySelectorAll("#menu-principal button").forEach((b) => (b.onclick = () => afficher(b.dataset.vue)));
document.body.dataset.vue = "questions";
/** Bas du menu : l'agent est-il prêt ? */
async function majEtatTiroir() {
  const conf = await cloud.configuration().catch(() => null);
  $("#tiroir-etat").textContent = !navigator.onLine ? "📶 Hors ligne : recherche dans tes manuels"
    : conf?.cle ? `☁️ Agent en ligne · ${cloud.SERVICES[conf.service].nom}` : "⚠ Pas de clé : Réglages › Agent IA";
}

// ---------- Clavier ouvert : on cache la barre d'onglets ----------
const CHAMP_TEXTE = "textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file])";
document.addEventListener("focusin", (e) => { if (e.target.matches?.(CHAMP_TEXTE)) document.body.classList.add("clavier"); });
document.addEventListener("focusout", () => setTimeout(() => {
  if (!document.activeElement?.matches?.(CHAMP_TEXTE)) document.body.classList.remove("clavier");
}, 50));

// ---------- Glisser du doigt ----------
// Glisser vers la droite = ouvrir le menu ; vers la gauche = le fermer.
// Fenêtre ouverte (fiche, note…) : glisser vers la droite = fermer, sauf si on y a modifié quelque chose.
const FEUILLES = ".feuille, #fiche, #rapport, #bilan, #visionneuse";
const feuilleOuverte = () => [...document.querySelectorAll(FEUILLES)].find((f) => !f.hidden);
document.addEventListener("input", (e) => { const f = e.target.closest?.(FEUILLES); if (f) f.dataset.modifie = "1"; });
new MutationObserver((ms) => ms.forEach((m) => { if (!m.target.hidden) delete m.target.dataset.modifie; }))
  .observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });

let geste = null;
document.addEventListener("touchstart", (e) => {
  geste = null;
  if (e.touches.length !== 1) return;
  if (e.target.closest("input, textarea, select, #filtres-statut, #v-zone, .defile-x")) return;
  const t = e.touches[0];
  const feuille = feuilleOuverte();
  geste = { x: t.clientX, y: t.clientY, dx: 0, sens: null, feuille, cible: feuille };
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (!geste) return;
  const t = e.touches[0];
  const dx = t.clientX - geste.x, dy = t.clientY - geste.y;
  if (!geste.sens) {
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
    geste.sens = Math.abs(dx) > Math.abs(dy) * 1.5 ? "h" : "v";
  }
  if (geste.sens !== "h") return;
  geste.dx = dx;
  if (!geste.feuille) return; // seule une fenêtre suit le doigt ; le menu s'ouvre au lâcher
  const deplacement = Math.max(0, dx);
  geste.cible.style.transition = "none";
  geste.cible.style.transform = `translateX(${deplacement}px)`;
}, { passive: true });
document.addEventListener("touchend", () => {
  if (!geste || geste.sens !== "h") return (geste = null);
  const { dx, cible, feuille } = geste;
  geste = null;
  const SEUIL = 70;
  const remettre = () => { cible.style.transition = "transform .2s ease-out"; cible.style.transform = ""; };
  if (feuille) {
    if (dx > SEUIL && !feuille.dataset.modifie) {
      cible.style.transition = "transform .18s ease-in";
      cible.style.transform = "translateX(100%)";
      setTimeout(() => {
        feuille.querySelector(".barre button")?.click();
        cible.style.transition = ""; cible.style.transform = "";
      }, 180);
    } else remettre();
    return;
  }
  if (Math.abs(dx) < SEUIL) return;
  if (dx > 0 && !tiroirOuvert()) ouvrirTiroir();
  else if (dx < 0 && tiroirOuvert()) fermerTiroir();
});
document.addEventListener("touchcancel", () => {
  if (geste?.cible) { geste.cible.style.transform = ""; geste.cible.style.transition = ""; }
  geste = null;
});

function majReseau() { $("#reseau").hidden = navigator.onLine; }
addEventListener("online", majReseau);
addEventListener("offline", majReseau);

// ---------- Écran allumé pendant les tâches longues ----------
// iOS suspend l'app quand l'écran se verrouille : un téléchargement ou un import s'arrête.
// Pendant ces tâches, on empêche la mise en veille (Screen Wake Lock).
let verrouEcran = null, tachesLongues = 0;
async function garderEcranAllume() {
  if (verrouEcran || !("wakeLock" in navigator)) return;
  try {
    verrouEcran = await navigator.wakeLock.request("screen");
    verrouEcran.addEventListener("release", () => { verrouEcran = null; });
  } catch { /* refusé (mode économie d'énergie…) : le message à l'écran le rappelle */ }
}
async function debutTacheLongue() { tachesLongues++; await garderEcranAllume(); }
async function finTacheLongue() {
  tachesLongues = Math.max(0, tachesLongues - 1);
  if (!tachesLongues) { await verrouEcran?.release().catch(() => {}); verrouEcran = null; }
}
// iOS relâche le verrou si l'app passe en arrière-plan : on le reprend au retour.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && tachesLongues) garderEcranAllume();
  // En arrière-plan, on rend la mémoire du modèle de sens à iOS (il se recharge à la question suivante).
  if (document.visibilityState === "hidden" && !tachesLongues) sens.arreter();
});

// ---------- Visionneuse de page (pdf.js, hors ligne) ----------
const vue = { doc: null, nom: null, page: 1, zoom: 1 };

/** page = null : reprendre à la dernière page lue de ce manuel (ouverture depuis la liste des manuels). */
async function ouvrirPage(nom, page, extraitCite = "") {
  const blob = await db.fichierManuel(nom);
  if (!blob) { alert(`Le manuel « ${nom} » n'est plus dans l'application.`); return; }
  if (vue.nom !== nom) {
    await fermerPdf(vue.doc);
    vue.doc = await ouvrirPdf(blob);
    vue.nom = nom;
    fermerRechercheManuel(); // autre manuel : l'ancienne recherche ne s'applique plus
    $("#v-sommaire").hidden = true;
  }
  if (page == null) page = lecture.derniere(nom) || 1;
  vue.page = Math.min(Math.max(1, page), vue.doc.numPages);
  vue.zoom = 1;
  $("#v-titre").textContent = nom;
  $("#v-extrait").textContent = extraitCite;
  $("#v-extrait").hidden = !extraitCite;
  $("#visionneuse").hidden = false;
  await dessiner();
}

async function dessiner() {
  $("#v-num").textContent = `p. ${vue.page} / ${vue.doc.numPages}`;
  lecture.retenir(vue.nom, vue.page); // reprise à cette page la prochaine fois
  majSignet();
  // Recherche active : les mots cherchés sont surlignés sur la page.
  await dessinerPage(vue.doc, vue.page, $("#v-canvas"), ($("#v-zone").clientWidth - 16) * vue.zoom, rechercheManuel.mots);
  $("#v-zone").scrollTo(0, 0);
}

$("#v-fermer").onclick = () => {
  $("#visionneuse").hidden = true;
  // Le lecteur se rouvre propre : sommaire et recherche refermés.
  fermerRechercheManuel();
  $("#v-sommaire").hidden = true;
  rendreSignetsTous();
};
$("#v-prec").onclick = () => { if (vue.page > 1) { vue.page--; $("#v-extrait").hidden = true; dessiner(); } };
$("#v-suiv").onclick = () => { if (vue.page < vue.doc.numPages) { vue.page++; $("#v-extrait").hidden = true; dessiner(); } };
$("#v-plus").onclick = () => { vue.zoom = Math.min(vue.zoom * 1.4, 5); dessiner(); };
$("#v-moins").onclick = () => { vue.zoom = Math.max(vue.zoom / 1.4, 1); dessiner(); };

// Aller directement à une page : toucher « p. 12 / 56 » et taper le numéro.
$("#v-num").onclick = () => {
  if (!vue.doc || $("#v-num").querySelector("input")) return;
  const champ = document.createElement("input");
  champ.type = "number";
  champ.inputMode = "numeric";
  champ.min = 1;
  champ.max = vue.doc.numPages;
  champ.placeholder = String(vue.page);
  champ.className = "v-aller";
  champ.setAttribute("enterkeyhint", "go");
  const valider = () => {
    const n = parseInt(champ.value, 10);
    if (n >= 1 && n <= vue.doc.numPages && n !== vue.page) { vue.page = n; $("#v-extrait").hidden = true; }
    dessiner(); // réaffiche « p. x / n » (et la page si elle a changé)
  };
  champ.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); champ.blur(); } };
  champ.onblur = valider;
  $("#v-num").replaceChildren(champ, ` / ${vue.doc.numPages}`);
  champ.focus();
};

// Recherche par mots clés dans le manuel ouvert (texte des pages déjà enregistré dans le téléphone).
const rechercheManuel = { mots: [], pages: [], i: -1 };
function fermerRechercheManuel() {
  Object.assign(rechercheManuel, { mots: [], pages: [], i: -1 });
  $("#v-recherche").hidden = true;
  $("#v-resultats").hidden = true;
  $("#v-mots").value = "";
  for (const id of ["#v-trouves", "#v-res-prec", "#v-res-suiv"]) $(id).hidden = true;
}
$("#v-chercher").onclick = () => {
  const ouvrir = $("#v-recherche").hidden;
  if (!ouvrir) { fermerRechercheManuel(); if (vue.doc) dessiner(); return; }
  $("#v-recherche").hidden = false;
  $("#v-mots").focus();
};
/** Extrait autour du premier mot trouvé, avec les mots en gras. */
function extraitAutour(texte, mots) {
  const plat = sansAccents(texte);
  const pos = Math.max(0, plat.indexOf(mots[0]));
  const debut = Math.max(0, pos - 60);
  let bout = (debut ? "…" : "") + texte.slice(debut, pos + 120).replace(/\s+/g, " ") + (pos + 120 < texte.length ? "…" : "");
  bout = echapper(bout);
  for (const m of mots) {
    // Mise en gras insensible aux accents : on repère les positions dans la version sans accents.
    const s = sansAccents(bout);
    let k = s.indexOf(m), sortie = "", dernier = 0;
    while (k >= 0) { sortie += bout.slice(dernier, k) + "<b>" + bout.slice(k, k + m.length) + "</b>"; dernier = k + m.length; k = s.indexOf(m, dernier); }
    bout = sortie + bout.slice(dernier);
  }
  return bout;
}
async function chercherDansManuel() {
  const saisie = $("#v-mots").value.trim();
  if (!saisie || !vue.doc) return;
  historique.ajouter(saisie, vue.nom);
  // Tous les mots doivent être sur la page (dans n'importe quel ordre, majuscules et accents ignorés).
  const mots = [...new Set(sansAccents(saisie).split(/\s+/).filter(Boolean))];
  const trouvees = [];
  for (let n = 1; n <= vue.doc.numPages; n++) {
    const p = await db.lirePage(`${vue.nom}#${n}`);
    const texte = p?.texte || "";
    const plat = sansAccents(texte);
    if (mots.every((m) => plat.includes(m))) trouvees.push({ page: n, extrait: extraitAutour(texte, mots) });
  }
  Object.assign(rechercheManuel, { mots, pages: trouvees, i: -1 });
  const liste = $("#v-resultats");
  $("#v-trouves").hidden = false;
  $("#v-trouves").textContent = trouvees.length ? `${trouvees.length} p.` : "0";
  $("#v-res-prec").hidden = $("#v-res-suiv").hidden = trouvees.length < 2;
  if (!trouvees.length) {
    liste.innerHTML = '<p class="aide">Aucune page ne contient ces mots. (Un manuel scanné n\'a pas de texte cherchable.)</p>';
    liste.hidden = false;
    return;
  }
  liste.replaceChildren(...trouvees.map((r, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<b class="num">p. ${r.page}</b><span>${r.extrait}</span>`;
    b.onclick = () => allerResultat(i);
    return b;
  }));
  liste.hidden = false;
  $("#v-mots").blur();
}
function allerResultat(i) {
  const r = rechercheManuel.pages;
  if (!r.length) return;
  rechercheManuel.i = (i + r.length) % r.length;
  vue.page = r[rechercheManuel.i].page;
  $("#v-extrait").hidden = true;
  $("#v-resultats").hidden = true; // la liste se replie : on voit la page, mots surlignés
  $("#v-trouves").textContent = `${rechercheManuel.i + 1} / ${r.length}`;
  dessiner();
}
$("#v-mots").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); chercherDansManuel(); } });
$("#v-mots").addEventListener("search", chercherDansManuel);
$("#v-trouves").onclick = () => { $("#v-resultats").hidden = !$("#v-resultats").hidden; }; // rouvre / replie la liste
$("#v-res-suiv").onclick = () => allerResultat(rechercheManuel.i + 1);
$("#v-res-prec").onclick = () => allerResultat(rechercheManuel.i < 0 ? -1 : rechercheManuel.i - 1);

// ---------- Lecture sans l'agent : reprise, signets, sommaire, glisser, historique, recherche dans tous les manuels ----------
// Tout reste sur le téléphone (localStorage).
const memoireLocale = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
const lecture = {
  derniere: (nom) => memoireLocale("lecture-pages", {})[nom],
  retenir(nom, page) { const t = memoireLocale("lecture-pages", {}); t[nom] = page; localStorage.setItem("lecture-pages", JSON.stringify(t)); },
};

// ⭐ Signets : pages favorites, par manuel.
const signets = {
  tous: () => memoireLocale("signets", {}),
  de: (nom) => signets.tous()[nom] || [],
  basculer(nom, page) {
    const t = signets.tous();
    const l = new Set(t[nom] || []);
    if (l.has(page)) l.delete(page); else l.add(page);
    if (l.size) t[nom] = [...l].sort((a, b) => a - b); else delete t[nom];
    localStorage.setItem("signets", JSON.stringify(t));
  },
};
function majSignet() {
  const marque = signets.de(vue.nom).includes(vue.page);
  $("#v-signet").textContent = marque ? "⭐" : "☆";
  $("#v-signet").setAttribute("aria-label", marque ? "Retirer le signet de cette page" : "Ajouter un signet sur cette page");
}
$("#v-signet").onclick = () => {
  if (!vue.doc) return;
  signets.basculer(vue.nom, vue.page);
  majSignet();
  if (!$("#v-sommaire").hidden) remplirSommaire();
};

// ☰ Sommaire : tes signets de ce manuel + la table des matières du PDF (chapitres cliquables).
async function pageDe(dest) {
  try {
    const d = typeof dest === "string" ? await vue.doc.getDestination(dest) : dest;
    return d ? (await vue.doc.getPageIndex(d[0])) + 1 : null;
  } catch { return null; }
}
function allerPage(n) {
  if (!n || !vue.doc) return;
  vue.page = Math.min(Math.max(1, n), vue.doc.numPages);
  $("#v-extrait").hidden = true;
  $("#v-sommaire").hidden = true;
  dessiner();
}
async function remplirSommaire() {
  const zone = $("#v-sommaire");
  zone.replaceChildren();
  const titre = (t) => { const h = document.createElement("p"); h.className = "titre-sommaire"; h.textContent = t; zone.append(h); };
  const lien = (texte, page, niveau = 0) => {
    const b = document.createElement("button");
    b.type = "button";
    b.style.paddingLeft = `${10 + niveau * 16}px`;
    b.innerHTML = `<span>${echapper(texte)}</span>${page ? `<small>p. ${page}</small>` : ""}`;
    b.onclick = () => allerPage(page);
    zone.append(b);
  };
  const mes = signets.de(vue.nom);
  if (mes.length) { titre("⭐ Tes signets"); for (const p of mes) lien(`Page ${p}`, p); }
  const plan = await vue.doc.getOutline().catch(() => null);
  titre("Sommaire du manuel");
  if (!plan?.length) {
    const p = document.createElement("p");
    p.className = "aide";
    p.textContent = "Ce PDF n'a pas de sommaire intégré. Utilise 🔍 pour chercher un mot, ou touche le numéro de page en bas.";
    zone.append(p);
    return;
  }
  const parcourir = async (items, niveau) => {
    for (const it of items) {
      lien(it.title, await pageDe(it.dest), niveau);
      if (it.items?.length && niveau < 2) await parcourir(it.items, niveau + 1);
    }
  };
  await parcourir(plan, 0);
}
$("#v-sommaire-btn").onclick = async () => {
  if (!vue.doc) return;
  if (!$("#v-sommaire").hidden) { $("#v-sommaire").hidden = true; return; }
  $("#v-resultats").hidden = true;
  $("#v-sommaire").hidden = false;
  await remplirSommaire();
};

// Glisser le doigt sur la page (sans zoom) : gauche = page suivante, droite = page précédente.
{
  let depart = null;
  $("#v-zone").addEventListener("touchstart", (e) => {
    depart = e.touches.length === 1 && vue.zoom === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  $("#v-zone").addEventListener("touchend", (e) => {
    if (!depart || !vue.doc) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - depart.x, dy = t.clientY - depart.y;
    depart = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
    if (dx < 0) $("#v-suiv").click(); else $("#v-prec").click();
  }, { passive: true });
}

// Historique de tes recherches par mots clés (dans un manuel ou dans tous) : les 15 dernières.
const historique = {
  liste: () => memoireLocale("historique-recherches", []),
  ajouter(q, ou) {
    const l = historique.liste().filter((h) => !(h.q.toLowerCase() === q.toLowerCase() && h.ou === ou));
    l.unshift({ q, ou, quand: Date.now() });
    localStorage.setItem("historique-recherches", JSON.stringify(l.slice(0, 15)));
  },
  effacer: () => localStorage.removeItem("historique-recherches"),
};
/** Puces « recherches récentes » sous un champ de recherche. */
function afficherHistorique(zone, champ, lancer) {
  const l = historique.liste();
  if (!l.length || champ.value.trim()) { zone.hidden = true; return; }
  zone.replaceChildren();
  const t = document.createElement("small");
  t.textContent = "Recherches récentes";
  zone.append(t);
  for (const h of l) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "puce";
    b.textContent = h.q;
    b.title = h.ou === "*" ? "Dans tous les manuels" : h.ou;
    b.onmousedown = (e) => e.preventDefault(); // garde le clavier : le clic passe avant la perte du focus
    b.onclick = () => { champ.value = h.q; zone.hidden = true; lancer(); };
    zone.append(b);
  }
  const eff = document.createElement("button");
  eff.type = "button";
  eff.className = "puce effacer";
  eff.textContent = "Effacer l'historique";
  eff.onmousedown = (e) => e.preventDefault();
  eff.onclick = () => { historique.effacer(); zone.hidden = true; };
  zone.append(eff);
  zone.hidden = false;
}
for (const [champ, zone, lancer] of [["#v-mots", "#v-historique", () => chercherDansManuel()], ["#mots-tous", "#historique-tous", () => chercherTousManuels()]]) {
  const c = $(champ), z = $(zone);
  c.addEventListener("focus", () => afficherHistorique(z, c, lancer));
  c.addEventListener("input", () => afficherHistorique(z, c, lancer));
  c.addEventListener("blur", () => setTimeout(() => { z.hidden = true; }, 200));
}

// 🔎 Recherche dans TOUS les manuels (onglet Manuels), hors ligne.
async function chercherTousManuels() {
  const saisie = $("#mots-tous").value.trim();
  const zone = $("#resultats-tous");
  if (!saisie) { zone.hidden = true; return; }
  historique.ajouter(saisie, "*");
  const mots = [...new Set(sansAccents(saisie).split(/\s+/).filter(Boolean))];
  zone.hidden = false;
  zone.innerHTML = '<p class="aide">Recherche…</p>';
  const parManuel = new Map();
  let total = 0;
  await db.toutesLesPages((p) => {
    if (total >= 400 || p.manuel === memoire.RESOLUTIONS || !p.texte) return;
    const plat = sansAccents(p.texte);
    if (!mots.every((m) => plat.includes(m))) return;
    if (!parManuel.has(p.manuel)) parManuel.set(p.manuel, []);
    parManuel.get(p.manuel).push({ page: p.page, extrait: extraitAutour(p.texte, mots) });
    total++;
  });
  $("#mots-tous").blur();
  if (!parManuel.size) { zone.innerHTML = '<p class="aide">Aucun manuel ne contient ces mots.</p>'; return; }
  zone.replaceChildren();
  const resume = document.createElement("p");
  resume.className = "aide";
  resume.textContent = `${total}${total >= 400 ? "+" : ""} page(s) dans ${parManuel.size} manuel(s)`;
  zone.append(resume);
  for (const [nom, pages] of [...parManuel].sort((a, b) => b[1].length - a[1].length)) {
    pages.sort((a, b) => a.page - b.page);
    const d = document.createElement("details");
    d.className = "groupe-resultats";
    d.open = parManuel.size <= 3;
    d.innerHTML = `<summary><b>${echapper(nom.replace(/\.pdf$/i, "").replace(/_/g, " "))}</b><small>${pages.length} p.</small></summary>`;
    pages.forEach((r, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<b class="num">p. ${r.page}</b><span>${r.extrait}</span>`;
      // Ouvre la page, mots surlignés, avec ▲ ▼ entre les pages trouvées de ce manuel.
      b.onclick = async () => {
        await ouvrirPage(nom, r.page);
        Object.assign(rechercheManuel, { mots, pages, i });
        $("#v-recherche").hidden = false;
        $("#v-mots").value = saisie;
        $("#v-trouves").hidden = false;
        $("#v-trouves").textContent = `${i + 1} / ${pages.length}`;
        $("#v-res-prec").hidden = $("#v-res-suiv").hidden = pages.length < 2;
        $("#v-resultats").replaceChildren(...pages.map((x, j) => {
          const bb = document.createElement("button");
          bb.type = "button";
          bb.innerHTML = `<b class="num">p. ${x.page}</b><span>${x.extrait}</span>`;
          bb.onclick = () => allerResultat(j);
          return bb;
        }));
        dessiner();
      };
      d.append(b);
    });
    zone.append(d);
  }
}
$("#mots-tous").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); chercherTousManuels(); } });
$("#mots-tous").addEventListener("search", chercherTousManuels);

// ⭐ Tous tes signets, dans l'onglet Manuels.
function rendreSignetsTous() {
  const zone = $("#signets-tous");
  const t = Object.entries(signets.tous());
  zone.hidden = !t.length;
  if (!t.length) return;
  zone.replaceChildren();
  const h = document.createElement("p");
  h.className = "titre-sommaire";
  h.textContent = "⭐ Tes signets";
  zone.append(h);
  for (const [nom, pages] of t) {
    for (const p of pages) {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<span>${echapper(nom.replace(/\.pdf$/i, "").replace(/_/g, " "))}</span><small>p. ${p}</small>`;
      b.onclick = () => ouvrirPage(nom, p);
      zone.append(b);
    }
  }
}

// ---------- Affichage des réponses ----------
function echapper(t) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
/** Mise en forme des réponses (comme l'app Claude) : titres, gras, italique, code, listes, tableaux, renvois [n]. */
function enLigne(s) {
  return s
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])[*_]([^*_\s][^*_\n]*?)[*_](?![*\w])/g, "$1<em>$2</em>")
    .replace(/\s?\[(\d+)\]/g, '<sup class="ref">$1</sup>');
}
const cellules = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => enLigne(c.trim()));
function markdown(md) {
  const lignes = echapper(md || "").split("\n");
  const html = [];
  for (let i = 0; i < lignes.length;) {
    const l = lignes[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^\s*#{1,4}\s+(.+)$/))) { html.push(`<p class="titre">${enLigne(m[1])}</p>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { html.push("<hr>"); i++; continue; }
    // Tableau : ligne « | a | b | » suivie de « |---|---| ».
    if (l.includes("|") && /^\s*\|?\s*:?-{2,}/.test(lignes[i + 1] || "")) {
      const tete = cellules(l);
      i += 2;
      const corps = [];
      while (i < lignes.length && lignes[i].includes("|") && lignes[i].trim()) corps.push(cellules(lignes[i++]));
      html.push(`<div class="tableau"><table><thead><tr>${tete.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>` +
        corps.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>");
      continue;
    }
    // Listes à puces / numérotées (lignes consécutives).
    const puce = /^\s*[-*•]\s+(.*)$/, numero = /^\s*(\d+)[.)]\s+(.*)$/;
    if (puce.test(l) || numero.test(l)) {
      const ordonnee = numero.test(l);
      const re = ordonnee ? numero : puce;
      const debut = ordonnee ? Number(l.match(numero)[1]) : 1;
      const items = [];
      while (i < lignes.length && re.test(lignes[i])) {
        const x = lignes[i].match(re);
        items.push(enLigne(ordonnee ? x[2] : x[1]));
        i++;
        // Ligne de suite indentée sous un point de liste.
        while (i < lignes.length && /^\s{2,}\S/.test(lignes[i]) && !puce.test(lignes[i]) && !numero.test(lignes[i])) items[items.length - 1] += "<br>" + enLigne(lignes[i++].trim());
        if (i < lignes.length && !lignes[i].trim() && re.test(lignes[i + 1] || "")) i++; // liste « aérée »
      }
      html.push(ordonnee ? `<ol${debut !== 1 ? ` start="${debut}"` : ""}>${items.map((x) => `<li>${x}</li>`).join("")}</ol>`
        : `<ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>`);
      continue;
    }
    // Paragraphe : lignes consécutives ordinaires.
    const para = [];
    while (i < lignes.length && lignes[i].trim() && !/^\s*(#{1,4}\s|[-*•]\s|\d+[.)]\s)/.test(lignes[i]) &&
      !(lignes[i].includes("|") && /^\s*\|?\s*:?-{2,}/.test(lignes[i + 1] || ""))) para.push(enLigne(lignes[i++]));
    if (!para.length) { html.push(`<p>${enLigne(lignes[i++])}</p>`); continue; }
    html.push(`<p>${para.join("<br>")}</p>`);
  }
  return html.join("");
}

function bulle(classe, contenu) {
  const div = document.createElement("div");
  div.className = `bulle ${classe}`;
  if (typeof contenu === "string") div.textContent = contenu; else div.append(contenu);
  $("#fil").append(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });
  return div;
}

/** Sous une réponse technique : « Ça a réglé le problème ? » ✅ Oui / ❌ Pas encore. */
function questionResolu(rep) {
  const zone = document.createElement("div");
  zone.className = "resolu";
  const q = document.createElement("span");
  const en = (conv.actuelle().langue || "fr") === "en";
  q.textContent = en ? "Did that fix the problem?" : "Ça a réglé le problème ?";
  const oui = document.createElement("button");
  oui.textContent = en ? "✅ Yes" : "✅ Oui";
  const non = document.createElement("button");
  non.textContent = en ? "❌ Not yet" : "❌ Pas encore";
  const repondre = async (reponse) => {
    if (enCours) return;
    rep.suiviRepondu = reponse; // gardé dans la conversation : la question n'est plus reposée
    zone.remove();
    const c = conv.actuelle();
    let moi, texte;
    if (reponse === "oui") {
      // Questions de complément (work order, équipement, cause, solution), une à la fois.
      c.attente = { id: rep.suiviId, etape: "wo" };
      moi = en ? "✅ Yes, it's fixed" : "✅ Oui, c'est réglé";
      texte = memoire.QUESTIONS[en ? "en" : "fr"].wo;
    } else {
      moi = en ? "❌ Not yet" : "❌ Pas encore";
      texte = en ? "OK. Tell me what you see now (light, alarm code, message on the display) and we'll keep going."
        : "D'accord. Dis-moi ce que tu observes maintenant (voyant, code d'alarme, message à l'écran) et on continue.";
    }
    bulle("moi", moi);
    const r = { texte, sources: [], date: Date.now(), systeme: true };
    reponseDe.set(bulle("reponse", rendreReponse(r)), r);
    conv.ajouterAffichage(moi, r);
    majActions();
  };
  oui.onclick = () => repondre("oui");
  non.onclick = () => repondre("non");
  zone.append(q, oui, non);
  return zone;
}

function boutonSource(titre, manuel, page, citation) {
  const b = document.createElement("button");
  b.className = "source";
  b.innerHTML = `<q>${echapper(citation)}</q><b>${echapper(titre)}</b>`;
  b.onclick = () => ouvrirPage(manuel, page, citation);
  return b;
}

function rendreReponse(rep) {
  const frag = document.createDocumentFragment();
  const texte = document.createElement("div");
  texte.className = "md";
  texte.innerHTML = markdown(rep.texte);
  frag.append(texte);
  if (rep.sources?.length && rep.horsLigne) {
    // Sans agent, les pages trouvées SONT la réponse : on les montre.
    const s = document.createElement("div");
    s.className = "sources";
    for (const src of rep.sources) {
      if (src.manuel === memoire.RESOLUTIONS) {
        const b = boutonSource("⭐ Ta résolution", src.manuel, src.page, src.extrait);
        b.onclick = () => memoire.ouvrirResolution(src.page);
        s.append(b);
      } else s.append(boutonSource(`${src.manuel} — p. ${src.page}`, src.manuel, src.page, src.extrait));
    }
    frag.append(s);
  } else if (rep.sources?.length) {
    // Avec l'agent : une petite ligne « Sources » repliée, seulement les pages utilisées dans la réponse.
    const citees = new Set([...rep.texte.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
    const utiles = rep.sources.filter((src) => citees.has(src.num) || src.manuel === memoire.RESOLUTIONS);
    const liste = utiles.length ? utiles : rep.sources.slice(0, 1);
    const d = document.createElement("details");
    d.className = "sources repliees";
    const resume = document.createElement("summary");
    resume.textContent = `Sources · ${liste.length}`;
    d.append(resume);
    for (const src of liste) {
      const b = document.createElement("button");
      b.className = "source courte";
      const resolution = src.manuel === memoire.RESOLUTIONS;
      b.innerHTML = `<sup class="ref">${src.num}</sup> ` + (resolution ? "⭐ Ta résolution" : `${echapper(src.manuel)} — p. ${src.page}`);
      b.onclick = () => (resolution ? memoire.ouvrirResolution(src.page) : ouvrirPage(src.manuel, src.page, src.extrait));
      d.append(b);
    }
    frag.append(d);
  }
  // (« Ça a réglé le problème ? » retiré : 💾 Sauvegarder dans la Mémoire par appui long sur la réponse.)
  if (rep.suggestions?.length) {
    // Boutons pour continuer la conversation : touche = question envoyée.
    const zone = document.createElement("div");
    zone.className = "suggestions";
    for (const s of rep.suggestions) {
      // Format actuel {label, question} ; ancien format « Label — sujet » (conversations déjà enregistrées).
      const label = typeof s === "string" ? s.split(" — ")[0] : s.label;
      const question = typeof s === "string" ? s.replace(" — ", " ") : s.question;
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = () => poser(question);
      zone.append(b);
    }
    frag.append(zone);
  }
  const d = document.createElement("div");
  d.className = "date";
  d.textContent = (rep.enLigne ? "☁️ Agent en ligne · " : rep.agentLocal ? "🧠 Agent local · " : rep.horsLigne ? "Recherche dans le téléphone · " : "") +
    new Date(rep.date).toLocaleString("fr-CA");
  frag.append(d);
  return frag;
}

// ---------- Appui long sur un message (comme l'app Claude) ----------
// Réponse : Sélectionner le texte · Partager · Réessayer (dernière). Question : Sélectionner le texte · Modifier (dernière).
// Sur ordinateur : clic droit.
const reponseDe = new WeakMap(); // bulle → réponse affichée (texte brut pour Partager)
function majActions() { /* les actions passent par l'appui long : plus de boutons sous les messages */ }
const textePropre = (t) => t.replace(/\s?\[\d+\]/g, "").replace(/\*\*(.+?)\*\*/g, "$1").trim();

function fermerMenuBulle() {
  $("#menu-bulle").hidden = true;
  document.querySelectorAll("#fil .bulle.appuyee").forEach((b) => b.classList.remove("appuyee"));
}
function ouvrirMenuBulle(b, x, y) {
  if (enCours) return;
  const c = conv.actuelle();
  const h = c.affichage.at(-1);
  const en = (c.langue || "fr") === "en";
  const estReponse = b.classList.contains("reponse");
  const bulles = [...document.querySelectorAll(`#fil .bulle.${estReponse ? "reponse" : "moi"}`)];
  // Réessayer / Modifier : seulement le dernier échange, et pas pendant le questionnaire Mémoire.
  const dernier = bulles.at(-1) === b && h && !h.reponse.systeme && !c.attente;
  const texte = estReponse ? textePropre(reponseDe.get(b)?.texte || b.querySelector(".md")?.innerText || "") : b.textContent;
  // Pas de « Copier » : « Sélectionner le texte » ouvre la sélection iOS, qui propose déjà Copier.
  const actions = [
    ["🔤", en ? "Select text" : "Sélectionner le texte", () => selectionnerTexte(b)],
  ];
  if (estReponse) {
    const deja = reponseDe.get(b)?.sauvegarde;
    actions.push(deja
      ? ["✓", en ? "Already in Memory" : "Déjà dans la Mémoire", () => memoire.ouvrirResolution(deja)]
      : ["💾", en ? "Save to Memory" : "Sauvegarder dans la Mémoire", () => sauvegarderReponse(b)]);
  }
  if (estReponse && navigator.share) actions.push(["📤", en ? "Share" : "Partager", () => navigator.share({ text: texte }).catch(() => {})]);
  if (estReponse && dernier) actions.push(["↻", en ? "Retry" : "Réessayer", () => reessayer(h.question)]);
  if (!estReponse && dernier) actions.push(["✎", en ? "Edit" : "Modifier", () => modifierDerniereQuestion(h.question)]);
  const menu = $("#menu-bulle");
  menu.replaceChildren(...actions.map(([icone, nom, faire]) => {
    const bt = document.createElement("button");
    bt.type = "button";
    bt.innerHTML = `<span>${icone}</span>${echapper(nom)}`;
    bt.onclick = () => { fermerMenuBulle(); faire(); };
    return bt;
  }));
  b.classList.add("appuyee");
  menu.hidden = false;
  // Placé près du doigt, sans sortir de l'écran.
  const l = menu.offsetWidth, ht = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(x - l / 2, innerWidth - l - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y + 12, innerHeight - ht - 8))}px`;
  navigator.vibrate?.(10);
}
/** 💾 Sauvegarder une réponse dans la Mémoire (devient une résolution que l'agent réutilise). */
async function sauvegarderReponse(b) {
  const rep = reponseDe.get(b);
  if (!rep?.texte) return;
  const c = conv.actuelle();
  // La question qui a donné cette réponse (même position dans la conversation).
  const i = [...document.querySelectorAll("#fil .bulle.reponse")].indexOf(b);
  const question = rep.question || c.affichage[i]?.question || "";
  const s = await memoire.enregistrerReponse({ question, reponse: rep.texte, equipement: rep.equipement, convId: c.id, date: rep.date });
  rep.sauvegarde = s.id; // gardé dans la conversation : pas de doublon
  conv.sauver();
  const en = (c.langue || "fr") === "en";
  toast(en ? `💾 Saved to Memory (${memoire.reference(s)}). Add the work order in Mémoire if needed.`
    : `💾 Sauvegardé dans ta Mémoire (${memoire.reference(s)}). Ajoute le n° de WO dans l'onglet Mémoire si besoin.`);
}
/** Petit message temporaire en bas de l'écran. */
function toast(texte) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = texte;
  t.classList.add("visible");
  clearTimeout(t._minuteur);
  t._minuteur = setTimeout(() => t.classList.remove("visible"), 3500);
}
/** « Sélectionner le texte » : rend le message sélectionnable et le sélectionne en entier (poignées iOS). */
function selectionnerTexte(b) {
  b.classList.add("selectionnable");
  const r = document.createRange();
  r.selectNodeContents(b.querySelector(".md") || b);
  const s = getSelection();
  s.removeAllRanges();
  s.addRange(r);
}
{
  const fil = $("#fil");
  let minuteur = null, depart = null;
  const annuler = () => { clearTimeout(minuteur); minuteur = null; };
  fil.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".bulle.moi, .bulle.reponse");
    if (!b || b.classList.contains("selectionnable") || e.target.closest("button, a, summary, details")) return;
    depart = { x: e.clientX, y: e.clientY };
    annuler();
    minuteur = setTimeout(() => { minuteur = null; ouvrirMenuBulle(b, depart.x, depart.y); }, 450);
  });
  fil.addEventListener("pointermove", (e) => {
    if (minuteur && depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 10) annuler();
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) fil.addEventListener(ev, annuler);
  fil.addEventListener("contextmenu", (e) => {
    const b = e.target.closest(".bulle.moi, .bulle.reponse");
    if (!b || b.classList.contains("selectionnable")) return;
    e.preventDefault();
    annuler();
    ouvrirMenuBulle(b, e.clientX, e.clientY);
  });
  // Toucher ailleurs ou faire défiler : le menu se ferme ; fin de « Sélectionner le texte ».
  document.addEventListener("pointerdown", (e) => {
    if (!$("#menu-bulle").hidden && !e.target.closest("#menu-bulle")) fermerMenuBulle();
    if (!e.target.closest(".bulle.selectionnable")) document.querySelectorAll(".bulle.selectionnable").forEach((x) => x.classList.remove("selectionnable"));
  }, true);
  $("#defile").addEventListener("scroll", () => { annuler(); if (!$("#menu-bulle").hidden) fermerMenuBulle(); }, { passive: true });
}

// ---------- Questions : plusieurs conversations ----------
let edition = false; // ✎ question en cours de modification (voir modifierDerniereQuestion)
/** Affiche une conversation et y branche la mémoire de l'agent. */
function afficherConversation(c) {
  agent.brancherConversation(c, conv.sauver);
  document.querySelectorAll("#fil .bulle:not(.accueil)").forEach((b) => b.remove());
  for (const h of c.affichage) { bulle("moi", h.question); reponseDe.set(bulle("reponse", rendreReponse(h.reponse)), h.reponse); }
  if (edition) { edition = false; majEdition(); }
  majActions();
  majTitre();
}
afficherConversation(conv.actuelle());

function quand(t) {
  const d = new Date(t), auj = new Date();
  return d.toDateString() === auj.toDateString()
    ? d.toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
}
function rendreListeConversations() {
  const zone = $("#tiroir-conversations");
  zone.innerHTML = "";
  const ouverte = conv.actuelle().id;
  for (const c of conv.liste()) {
    if (!c.affichage.length && c.id !== ouverte) continue;
    const ligne = document.createElement("div");
    ligne.className = "ligne-conv" + (c.id === ouverte ? " actif" : "");
    const ouvrir = document.createElement("button");
    ouvrir.className = "ouvrir";
    ouvrir.innerHTML = `<b>${echapper(c.titre || "Nouvelle conversation")}</b><small>${quand(c.modifie)}</small>`;
    ouvrir.onclick = () => { afficherConversation(conv.ouvrir(c.id)); afficher("questions"); };
    const suppr = document.createElement("button");
    suppr.className = "suppr";
    suppr.textContent = "🗑";
    suppr.setAttribute("aria-label", `Supprimer ${c.titre || "la conversation"}`);
    suppr.onclick = () => {
      if (!confirm(`Supprimer « ${c.titre || "cette conversation"} » ?`)) return;
      const restante = conv.supprimer(c.id);
      if (c.id === ouverte) afficherConversation(restante);
      rendreListeConversations();
    };
    ligne.append(ouvrir, suppr);
    zone.append(ligne);
  }
}
const nouvelleConversation = () => { afficherConversation(conv.nouvelle()); afficher("questions"); $("#question").focus(); };
$("#conv-nouvelle").onclick = nouvelleConversation;
$("#tiroir-nouvelle").onclick = nouvelleConversation;

$("#question").addEventListener("input", (e) => {
  e.target.style.height = "auto";
  e.target.style.height = e.target.scrollHeight + "px";
});

/** Sans agent : on affiche les pages trouvées par la recherche locale. */
async function rechercheLocale(question) {
  // Seulement les pages qui répondent vraiment (pas une liste de documents sans rapport).
  const pages = (await recherche.rechercher([question], 8)).filter((p) => agent.pertinent(question, p));
  const nbManuels = (await db.listeManuels()).length;
  return {
    texte: (pages.length ? "Pages trouvées :" : nbManuels ? "Rien trouvé dans tes manuels pour ça." : "Aucun manuel importé (onglet Manuels).") +
      ((await cloud.configuration())?.cle && !navigator.onLine
        ? "\n📶 Pas de réseau : l'agent en ligne répondra dès que tu captes. En attendant, recherche dans tes manuels."
        : "\n🧠 Agent non activé (onglet Réglages)."),
    sources: pages.map((p, i) => ({ num: i + 1, manuel: p.manuel, page: p.page, extrait: recherche.extrait(p.texte, [question]) })),
    horsLigne: true,
    question,
  };
}

$("#form-question").addEventListener("submit", (e) => {
  e.preventDefault();
  // Comme l'app Claude : pendant une réponse, le bouton est « ■ Stop ». On peut écrire, mais on envoie
  // après la fin de la réponse (ou après avoir arrêté).
  if (enCours) { arreter(); return; }
  const question = $("#question").value.trim();
  if (!question) return;
  $("#question").value = "";
  $("#question").style.height = "auto";
  // Question modifiée (✎) : on remplace le dernier échange.
  if (edition) { retirerDernierEchange(); edition = false; majEdition(); }
  poser(question);
});

let enCours = false;
const ICONE_ENVOYER = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
const ICONE_STOP = '<svg class="ic plein" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>';
function majBoutonEnvoi() {
  const b = $("#form-question button[type=submit]");
  b.innerHTML = enCours ? ICONE_STOP : ICONE_ENVOYER;
  b.setAttribute("aria-label", enCours ? "Arrêter la réponse" : "Envoyer");
  b.classList.toggle("stop", enCours);
  $("#question").required = !enCours;
}
// Flèche ↓ (comme l'app Claude) : visible quand on a remonté le fil ; touche = retour à la dernière réponse.
const defile = $("#defile");
function majVersBas() {
  $("#vers-bas").hidden = defile.scrollHeight - defile.scrollTop - defile.clientHeight < 240;
}
defile.addEventListener("scroll", majVersBas, { passive: true });
$("#vers-bas").onclick = () => defile.scrollTo({ top: defile.scrollHeight, behavior: "smooth" });

let arretDemande = false;
function arreter() {
  arretDemande = true;
  cloud.arreter();
}
// Entrée = envoyer (sans Maj), comme dans l'app Claude ; jamais pendant une réponse.
$("#question").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer:fine)").matches) {
    e.preventDefault();
    if (!enCours) $("#form-question").requestSubmit();
  }
});

// ✎ Modifier sa dernière question (comme l'app Claude) : le texte revient dans la zone de saisie ;
// à l'envoi, il remplace l'ancienne question et sa réponse. (« edition » est déclarée plus haut.)
function majEdition() {
  $("#bandeau-edition").hidden = !edition;
}
function modifierDerniereQuestion(question) {
  if (enCours) return;
  edition = true;
  majEdition();
  const zone = $("#question");
  zone.value = question;
  zone.style.height = "auto";
  zone.style.height = zone.scrollHeight + "px";
  zone.focus();
}
$("#annuler-edition").onclick = () => { edition = false; majEdition(); $("#question").value = ""; };
/** Retire le dernier échange (question + réponse) de l'écran, de la conversation et de la mémoire de l'agent. */
function retirerDernierEchange() {
  // Le suivi Mémoire ouvert pour l'ancienne réponse (jamais confirmé) n'a plus lieu d'être.
  const h = conv.actuelle().affichage.at(-1);
  if (h?.reponse.suiviId && !h.reponse.suiviRepondu) memoire.supprimer(h.reponse.suiviId).catch(console.error);
  conv.retirerDernier();
  if (h) agent.oublierDernierEchange(h.question);
  afficherConversation(conv.actuelle());
}
/** ↻ Réessayer : nouvelle réponse à la même question. */
function reessayer(question) {
  if (enCours) return;
  retirerDernierEchange();
  poser(question);
}
// Exemples de questions sur l'écran d'accueil.
document.querySelector("#fil .accueil").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-q]");
  if (b) poser(b.dataset.q);
});

async function poser(question) {
  if (enCours) return; // une réponse à la fois : le bouton est « ■ Stop » pendant ce temps
  enCours = true;
  arretDemande = false;
  cloud.reprendre();
  majBoutonEnvoi();
  try { await poserMaintenant(question); } finally { enCours = false; majBoutonEnvoi(); }
}

async function poserMaintenant(question) {
  bulle("moi", question);
  const attente = bulle("attente", "…");
  const c0 = conv.actuelle(); // la conversation où la question a été posée
  let partiel = ""; // texte déjà écrit, gardé si on appuie sur Stop
  let rep;
  const identite = agent.estIdentite(question);
  const conversation = identite || agent.estConversation(question);
  try {
    const c = conv.actuelle();
    const enAnglais = agent.langueDe(question, c.langue || "fr") === "en";
    // Une réponse qui finit par « ? » est une nouvelle question : on abandonne le questionnaire.
    const enAttente = c.attente && !/\?\s*$/.test(question) ? c.attente : null;
    if (c.attente && !enAttente) { delete c.attente; conv.sauver(); }
    if (enAttente) {
      const suite = await memoire.completer(enAttente, question, c, c.langue || "fr");
      if (suite.etape) c.attente = { id: enAttente.id, etape: suite.etape };
      else delete c.attente;
      conv.sauver();
      rep = { texte: suite.texte, sources: [], systeme: true };
    } else if (identite) {
      rep = {
        texte: enAnglais ? "I'm the **S&C ElectricByFranck** agent, your assistant for technical manuals.\n\n" +
          "I can:\n1. Find the right information in your manuals (settings, alarms, wiring, procedures) and explain it.\n" +
          "2. Help you troubleshoot step by step, asking questions to narrow down the problem.\n\n" +
          "3. Remember what fixed your problems (Mémoire) and use it next time.\n\n" +
          "I answer in French or English, whichever you use. Without signal, I still search your manuals." :
          "Je suis l'agent de **S&C ElectricByFranck**, ton assistant pour les manuels techniques.\n\n" +
          "Je peux :\n1. Trouver la bonne info dans tes manuels (réglages, alarmes, câblage, procédures) et te l'expliquer.\n" +
          "2. T'aider à dépanner étape par étape, en te posant des questions pour cerner le problème.\n" +
          "3. Retenir ce qui a réglé tes problèmes (Mémoire) et m'en servir la fois suivante.\n\n" +
          "Je réponds en français ou en anglais, selon ta langue. Sans réseau, je cherche quand même dans tes manuels.",
        sources: [],
      };
    } else if (conversation && !(await agent.agentActif())) {
      rep = { texte: enAnglais ? "Hello 👋 Ask me about a piece of equipment." : "Bonjour 👋 Pose ta question sur un équipement.", sources: [] };
    } else if (await agent.agentActif()) {
      rep = await agent.repondreLocal(question, [],
        (msg) => { if (msg) attente.textContent = msg; },
        // Le texte s'affiche mis en forme au fur et à mesure (comme dans l'app Claude).
        (texte) => { partiel = texte; attente.className = "bulle reponse"; attente.innerHTML = `<div class="md">${markdown(texte)}</div>`; });
      rep.agentLocal = true;
      rep.enLigne = await cloud.disponible();
      // Plus de fiche automatique ni de « Ça a réglé le problème ? » : on sauvegarde une réponse
      // dans la Mémoire par appui long (💾), seulement quand elle en vaut la peine.
      rep.question = question;
    } else {
      rep = await rechercheLocale(question);
    }
  } catch (err) {
    if (err?.arret || arretDemande) {
      // ■ Stop : on garde ce qui était déjà écrit, comme l'app Claude.
      const fin = (c0.langue || "fr") === "en" ? "_(Response stopped)_" : "_(Réponse arrêtée)_";
      rep = { texte: partiel ? `${partiel}\n\n${fin}` : fin, sources: [], arretee: true };
      agent.retenirEchange(question, rep.texte);
    } else {
      console.error(err);
      // C'est un chatbot : pas de liste de résultats de recherche à la place d'une réponse, juste une phrase simple.
      rep = { texte: err?.lisible ? `⚠ ${err.message}`
        : "Désolé, je n'ai pas réussi à répondre cette fois. Repose ta question ; si ça recommence, ferme l'app et rouvre-la.",
        sources: [] };
    }
  }
  rep.date = Date.now();
  conv.ajouterAffichage(question, rep, c0);
  // Conversation changée entre-temps : la réponse est gardée dans la bonne conversation, sans l'afficher ici.
  if (conv.actuelle().id !== c0.id || !attente.isConnected) return;
  const reponse = document.createElement("div");
  reponse.className = "bulle reponse";
  reponse.append(rendreReponse(rep));
  reponseDe.set(reponse, rep);
  attente.replaceWith(reponse);
  reponse.scrollIntoView({ behavior: "smooth", block: "end" });
  majActions();
  majTitre();
}

// ---------- Manuels : import, liste, suppression ----------
// Pendant un import : une seule barre de progression (« 12 / 54 »), puis un résumé. Pas de liste de fichiers.
function progressionImport(texte, valeur) {
  $("#import-etat").hidden = false;
  $("#import-barre").hidden = valeur == null;
  if (valeur != null) $("#import-barre").value = valeur;
  $("#import-texte").className = "aide";
  $("#import-texte").textContent = texte;
}
function resumeImport(texte, ok = true) {
  $("#import-etat").hidden = false;
  $("#import-barre").hidden = true;
  $("#import-texte").className = ok ? "ok" : "ko";
  $("#import-texte").textContent = texte;
}

$("#fichiers").addEventListener("change", async (e) => {
  const fichiers = [...e.target.files];
  e.target.value = "";
  if (!fichiers.length) return;
  await debutTacheLongue();
  const avecSens = await sens.actif();
  let importes = 0, remplaces = 0, scans = 0;
  const illisibles = [];
  for (const [i, f] of fichiers.entries()) {
    // Part de ce fichier dans la barre : lecture du PDF, puis (si activée) recherche par le sens.
    const etape = (fraction) => progressionImport(`Import ${i + 1} / ${fichiers.length}`, (i + fraction) / fichiers.length);
    etape(0);
    try {
      const pages = await extraireTexte(f, (n, total) => etape((avecSens ? 0.5 : 1) * (n / total)));
      const vides = pages.filter((p) => p.texte.length < 20).length;
      const existait = (await db.listeManuels()).some((m) => m.nom === f.name);
      await db.ajouterManuel(
        { nom: f.name, fichier: f, nbPages: pages.length, pagesSansTexte: vides, ajoute: Date.now() }, pages);
      if (existait) { recherche.retirerManuel(f.name); remplaces++; }
      recherche.ajouterPages(pages.map((p) => ({ ...p, id: `${f.name}#${p.page}` })));
      if (vides) scans++;
      if (avecSens && !(await sens.aDesPassages(f.name))) {
        try { await sens.indexerManuel(f.name, pages, (p) => etape(0.5 + 0.5 * p)); } catch (err) { console.error(err); }
      }
      importes++;
    } catch (err) {
      console.error(err);
      illisibles.push(f.name);
    }
  }
  await finTacheLongue();
  resumeImport(`✓ ${importes} manuel${importes > 1 ? "s" : ""} importé${importes > 1 ? "s" : ""}` +
    (remplaces ? ` (dont ${remplaces} remplacé${remplaces > 1 ? "s" : ""})` : "") +
    (scans ? ` · ⚠ ${scans} avec des pages scannées (sans texte)` : "") +
    (illisibles.length ? ` · ✗ illisible : ${illisibles.join(", ")}` : ""), !illisibles.length || importes > 0);
  rendreManuels();
});

function taille(o) { return o > 1e6 ? `${(o / 1e6).toFixed(1)} Mo` : `${Math.round(o / 1e3)} Ko`; }

/** Supprime des manuels du téléphone (PDF, pages, passages de la recherche par le sens). */
async function supprimerManuels(noms) {
  for (const nom of noms) {
    await db.supprimerManuel(nom);
    await db.supprimerPassages(nom);
    recherche.retirerManuel(nom);
  }
  sens.oublierIndex();
}

// Sélection pour supprimer plusieurs manuels : null = mode normal, sinon l'ensemble des noms cochés.
let selection = null;
function majOutilsManuels(nbManuels) {
  const enSelection = !!selection;
  $("#manuels-selectionner").textContent = enSelection ? "Annuler" : "Sélectionner";
  $("#manuels-tout-supprimer").hidden = enSelection || !nbManuels;
  $("#manuels-supprimer-choix").hidden = !enSelection;
  $("#manuels-supprimer-choix").disabled = enSelection && !selection.size;
  $("#manuels-supprimer-choix").textContent = `Supprimer (${enSelection ? selection.size : 0})`;
  $("#outils-manuels").hidden = !nbManuels;
}
$("#manuels-selectionner").onclick = () => { selection = selection ? null : new Set(); rendreManuels(); };
$("#manuels-supprimer-choix").onclick = async () => {
  if (!selection?.size) return;
  if (!confirm(`Supprimer ${selection.size} manuel(s) du téléphone ?`)) return;
  await supprimerManuels([...selection]);
  selection = null;
  rendreManuels();
};
$("#manuels-tout-supprimer").onclick = async () => {
  const manuels = await db.listeManuels();
  if (!manuels.length) return;
  if (!confirm(`Supprimer les ${manuels.length} manuels du téléphone ?\nIl faudra les réimporter (tes résolutions de la Mémoire sont gardées).`)) return;
  await supprimerManuels(manuels.map((m) => m.nom));
  selection = null;
  resumeImport(`✓ ${manuels.length} manuel${manuels.length > 1 ? "s" : ""} supprimé${manuels.length > 1 ? "s" : ""}.`);
  rendreManuels();
};

async function rendreManuels() {
  rendreSignetsTous();
  const manuels = await db.listeManuels();
  const filtre = $("#filtre").value.toLowerCase();
  const ul = $("#liste-manuels");
  ul.innerHTML = "";
  ul.classList.toggle("en-selection", !!selection);
  for (const m of manuels.filter((m) => m.nom.toLowerCase().includes(filtre))) {
    const li = document.createElement("li");
    const nom = document.createElement("button");
    nom.className = "nom";
    nom.innerHTML = `${echapper(m.nom)}<small>${m.nbPages} pages · ${taille(m.taille)}` +
      (m.pagesSansTexte ? ` · ⚠ ${m.pagesSansTexte} sans texte` : "") + "</small>";
    if (selection) {
      // Mode sélection : toucher la ligne coche / décoche.
      const coche = document.createElement("span");
      coche.className = "coche" + (selection.has(m.nom) ? " cochee" : "");
      coche.textContent = selection.has(m.nom) ? "✓" : "";
      li.classList.toggle("choisi", selection.has(m.nom));
      li.onclick = () => {
        if (selection.has(m.nom)) selection.delete(m.nom); else selection.add(m.nom);
        rendreManuels();
      };
      li.append(coche, nom);
    } else {
      nom.onclick = () => ouvrirPage(m.nom, null); // reprend à la dernière page lue
      const suppr = document.createElement("button");
      suppr.className = "suppr";
      suppr.textContent = "🗑";
      suppr.setAttribute("aria-label", `Supprimer ${m.nom}`);
      suppr.onclick = async () => {
        if (!confirm(`Supprimer « ${m.nom} » du téléphone ?`)) return;
        await supprimerManuels([m.nom]);
        rendreManuels();
      };
      li.append(nom, suppr);
    }
    ul.append(li);
  }
  if (!ul.children.length) ul.innerHTML = `<li class="aide">${manuels.length ? "Aucun résultat." : "Aucun manuel. Touche « Importer des PDF »."}</li>`;
  majOutilsManuels(manuels.length);
  if (navigator.storage?.estimate) {
    const { usage } = await navigator.storage.estimate();
    const { passages } = await sens.stats().catch(() => ({ passages: 0 }));
    $("#stockage").textContent = `${manuels.length} manuel(s) · ${passages ? `${passages} passages indexés · ` : ""}${taille(usage || 0)} utilisés`;
  }
}
$("#filtre").addEventListener("input", rendreManuels);

// Index préparé sur le PC (manuels-st-outils) : passages + vecteurs de tous les manuels.
$("#fichier-index").addEventListener("change", async (e) => {
  const fichier = e.target.files[0];
  e.target.value = "";
  if (!fichier) return;
  await debutTacheLongue();
  progressionImport("Index de recherche…", 0);
  try {
    const r = await sens.importerIndex(fichier, (t, p) => progressionImport("Index de recherche…", p ?? null));
    resumeImport(`✓ Index : ${r.passages} passages de ${r.manuels} manuels.` +
      ((await sens.actif()) ? "" : " Active « Recherche par le sens » (Réglages)."));
  } catch (err) {
    console.error(err);
    resumeImport(`✗ Index : ${String(err?.message || err).slice(0, 120)}`, false);
  }
  await finTacheLongue();
  rendreManuels();
});

// ---------- Anciennes données personnelles ----------
// Journal, agenda, routine, notes et notes protégées ont été retirés de l'app (rien de personnel ne doit
// pouvoir partir sur Internet). Leurs données sont effacées une fois ; les conversations gardées sont
// débarrassées des interventions qui y étaient jointes.
async function effacerAnciennesDonnees() {
  if (localStorage.getItem("donnees-perso-effacees") === "1") return;
  await db.effacerDonneesPersonnelles();
  for (const cle of ["technicien", "dernier-quart", "agenda-mode"]) localStorage.removeItem(cle);
  conv.retirerInterventions();
  localStorage.setItem("donnees-perso-effacees", "1");
}

// ---------- Réglages ----------
$("#effacer-historique").onclick = () => {
  if (!confirm("Effacer toutes les conversations ?")) return;
  afficherConversation(conv.toutEffacer());
  document.querySelectorAll("#fil .bulle:not(.accueil)").forEach((b) => b.remove());
};

// ---------- Agent IA local ----------
async function majAgentReglages() {
  const conf = await cloud.configuration();
  $("#groq-oublier").hidden = !conf?.cle;
  $("#groq-enregistrer").textContent = conf?.cle ? "Changer de clé" : "Enregistrer la clé";
  if (!$("#etat-ligne").classList.contains("ko")) {
    $("#etat-ligne").className = conf?.cle ? "ok" : "aide";
    $("#etat-ligne").textContent = conf?.cle
      ? `✓ Agent en ligne prêt · ${cloud.SERVICES[conf.service].nom} · ${conf.modele.split("/").pop()}` : "Pas encore de clé.";
  }
  $("#note-ligne").hidden = !conf?.cle;
  if (conf?.cle) $("#note-ligne").textContent = cloud.SERVICES[conf.service].note;
}

$("#groq-enregistrer").onclick = async () => {
  const champ = $("#groq-cle"), etat = $("#etat-ligne");
  if (!champ.value.trim()) { champ.focus(); return; }
  $("#groq-enregistrer").disabled = true;
  etat.className = "aide";
  etat.textContent = "Vérification de la clé…";
  try {
    await cloud.enregistrerCle(champ.value);
    champ.value = "";
  } catch (err) {
    etat.className = "ko";
    etat.textContent = `✗ ${err.message}`;
  }
  $("#groq-enregistrer").disabled = false;
  majAgentReglages();
};
$("#groq-oublier").onclick = async () => {
  if (!confirm("Retirer la clé de ce téléphone ?")) return;
  await cloud.oublierCle();
  $("#etat-ligne").classList.remove("ko");
  majAgentReglages();
};

// ---------- Recherche par le sens ----------
async function majSens() {
  const actif = await sens.actif();
  const { passages } = await sens.stats().catch(() => ({ passages: 0 }));
  $("#sens-activer").hidden = actif;
  $("#sens-supprimer").hidden = !actif;
  $("#sens-etat").className = actif ? "ok" : "aide";
  $("#sens-etat").textContent = actif
    ? (passages ? `✓ Activée · ${passages} passages indexés.` : "✓ Activée. Importe l'index (Manuels › Importer l'index de recherche).")
    : localStorage.getItem("sens-coupe") === "1" ? "Coupée après un manque de mémoire. Touche « Activer » pour réessayer." : "Non activée.";
}
$("#sens-activer").onclick = async () => {
  const barre = $("#sens-progression"), etat = $("#sens-etat");
  barre.hidden = false;
  $("#sens-activer").disabled = true;
  etat.className = "aide";
  await debutTacheLongue();
  try {
    await sens.installer((t, p) => { etat.textContent = t; barre.value = p; });
  } catch (err) {
    console.error(err);
    etat.className = "ko";
    etat.textContent = `✗ ${String(err?.message || err).slice(0, 100)}. Touche à nouveau pour reprendre.`;
  }
  await finTacheLongue();
  barre.hidden = true;
  $("#sens-activer").disabled = false;
  if (etat.className !== "ko") majSens();
};
$("#sens-supprimer").onclick = async () => {
  if (!confirm("Désactiver la recherche par le sens et supprimer son modèle ? (l'index des manuels est gardé)")) return;
  await sens.desinstaller();
  majSens();
};

// ---------- Démarrage ----------
initApparence();
// Fonctions retirées (journal, agenda, notes) : leurs données sont effacées du téléphone, une seule fois.
effacerAnciennesDonnees().catch(console.error);
memoire.initMemoire({
  ouvrirConversation: (id) => { afficherConversation(conv.ouvrir(id)); afficher("questions", -1); },
  conversation: (id) => conv.liste().find((c) => c.id === id),
});
// Plantage du modèle de sens au dernier lancement ? (il est alors coupé, la recherche par mots prend le relais)
const alerteSens = sens.verifierPlantage();
majSens().catch(console.error);
// L'ancien agent sur le téléphone est retiré : son modèle (≈ 1 Go) est effacé une fois, au premier lancement.
agent.supprimerModelesTelephone().catch(console.error);
majAgentReglages().catch(console.error);
if (alerteSens) {
  $("#sens-etat").className = "ko";
  $("#sens-etat").textContent = alerteSens;
}
majReseau();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
// Demande à iOS de ne pas effacer les manuels quand le stockage est plein.
navigator.storage?.persist?.();
await recherche.construireIndex();
