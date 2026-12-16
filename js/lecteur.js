// S&C ElectricByFranck — code source protégé, empreinte EBF-24AD-74AA-AFC7.
// Lecteur de manuel (pdf.js, hors ligne) : pages ◀ ▶, zoom, aller à une page, glisser pour tourner,
// recherche par mots clés surlignés, signets ⭐, sommaire du PDF, reprise à la dernière page lue.
import * as db from "./db.js";
import { dessinerPage, fermerPdf, ouvrirPdf } from "./lecteur-pdf.js";
import { t } from "./i18n.js";
import { $, echapper, lireLocal, ecrireLocal, motsDe, motifsDe, extraitAutour, historique, brancherHistorique } from "./interface.js";

const vue = { doc: null, nom: null, page: 1, zoom: 1 };
const recherche = { mots: [], pages: [], i: -1 };
let surFermeture = () => {};

// ---------- Reprise et signets (sur le téléphone) ----------
const lecture = {
  derniere: (nom) => lireLocal("lecture-pages", {})[nom],
  retenir(nom, page) { const pages = lireLocal("lecture-pages", {}); pages[nom] = page; ecrireLocal("lecture-pages", pages); },
};
export const signets = {
  tous: () => lireLocal("signets", {}),
  de: (nom) => signets.tous()[nom] || [],
  basculer(nom, page) {
    const tous = signets.tous();
    const liste = new Set(tous[nom] || []);
    if (liste.has(page)) liste.delete(page); else liste.add(page);
    if (liste.size) tous[nom] = [...liste].sort((a, b) => a - b); else delete tous[nom];
    ecrireLocal("signets", tous);
  },
  /** Manuel supprimé : ses signets et sa page de reprise aussi. */
  oublier(nom) {
    const tous = signets.tous(); delete tous[nom]; ecrireLocal("signets", tous);
    const pages = lireLocal("lecture-pages", {}); delete pages[nom]; ecrireLocal("lecture-pages", pages);
  },
};

// ---------- Ouverture et affichage ----------
/**
 * Ouvre un manuel. page = null : reprend à la dernière page lue.
 * recherchee (facultatif) : { saisie, mots, pages, i } pour arriver sur un résultat de recherche, mots surlignés.
 */
export async function ouvrirManuel(nom, page = null, recherchee = null) {
  const blob = await db.fichierManuel(nom);
  if (!blob) { alert(t("manuels.introuvable", { nom })); return; }
  if (vue.nom !== nom) {
    await fermerPdf(vue.doc);
    vue.doc = await ouvrirPdf(blob);
    vue.nom = nom;
  }
  fermerRecherche();
  $("#v-sommaire").hidden = true;
  vue.page = Math.min(Math.max(1, page ?? lecture.derniere(nom) ?? 1), vue.doc.numPages);
  vue.zoom = 1;
  $("#v-titre").textContent = nom.replace(/\.pdf$/i, "").replace(/_/g, " ");
  $("#visionneuse").hidden = false;
  if (recherchee) montrerRecherche(recherchee);
  await dessiner();
  $("#v-fermer").focus({ preventScroll: true });
}

/** Appelé quand le lecteur se ferme (ex. rafraîchir la liste des signets). */
export function quandFerme(fonction) { surFermeture = fonction; }

async function dessiner() {
  if (!vue.doc) return;
  $("#v-num").textContent = `p. ${vue.page} / ${vue.doc.numPages}`;
  lecture.retenir(vue.nom, vue.page);
  majSignet();
  majNote();
  $("#v-panneau-note").hidden = true;
  await dessinerPage(vue.doc, vue.page, $("#v-canvas"), ($("#v-zone").clientWidth - 16) * vue.zoom, recherche.mots);
  $("#v-zone").scrollTo(0, 0);
}
function allerPage(n) {
  if (!n || !vue.doc) return;
  vue.page = Math.min(Math.max(1, n), vue.doc.numPages);
  $("#v-sommaire").hidden = true;
  dessiner();
}

function fermer() {
  $("#visionneuse").hidden = true;
  $("#v-panneau-note").hidden = true;
  fermerRecherche();
  $("#v-sommaire").hidden = true;
  surFermeture();
}
$("#v-fermer").onclick = fermer;
$("#v-prec").onclick = () => { if (vue.page > 1) allerPage(vue.page - 1); };
$("#v-suiv").onclick = () => { if (vue.doc && vue.page < vue.doc.numPages) allerPage(vue.page + 1); };
$("#v-plus").onclick = () => { vue.zoom = Math.min(vue.zoom * 1.4, 5); dessiner(); };
$("#v-moins").onclick = () => { vue.zoom = Math.max(vue.zoom / 1.4, 1); dessiner(); };
document.addEventListener("keydown", (e) => {
  if ($("#visionneuse").hidden || e.target.closest("input, textarea")) return;
  if (e.key === "Escape") fermer();
  else if (e.key === "ArrowLeft") $("#v-prec").click();
  else if (e.key === "ArrowRight") $("#v-suiv").click();
});

// Aller à une page : toucher « p. 12 / 56 » (ou Entrée au clavier) et taper le numéro.
$("#v-num").addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.id === "v-num") { e.preventDefault(); $("#v-num").click(); } });
$("#v-num").onclick = () => {
  if (!vue.doc || $("#v-num").querySelector("input")) return;
  const champ = document.createElement("input");
  Object.assign(champ, { type: "number", inputMode: "numeric", min: 1, max: vue.doc.numPages, placeholder: String(vue.page), className: "v-aller" });
  champ.setAttribute("enterkeyhint", "go");
  champ.setAttribute("aria-label", t("lecteur.allerPage"));
  champ.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); champ.blur(); } };
  champ.onblur = () => {
    const n = parseInt(champ.value, 10);
    if (n >= 1 && n <= vue.doc.numPages) vue.page = n;
    dessiner();
  };
  $("#v-num").replaceChildren(champ, ` / ${vue.doc.numPages}`);
  champ.focus();
};

// Glisser le doigt sur la page (sans zoom) : gauche = page suivante, droite = page précédente.
{
  let depart = null;
  $("#v-zone").addEventListener("touchstart", (e) => {
    depart = e.touches.length === 1 && vue.zoom === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  $("#v-zone").addEventListener("touchend", (e) => {
    if (!depart || !vue.doc) return;
    const fin = e.changedTouches[0];
    const dx = fin.clientX - depart.x, dy = fin.clientY - depart.y;
    depart = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
    $(dx < 0 ? "#v-suiv" : "#v-prec").click();
  }, { passive: true });
}

// ---------- ⭐ Signets ----------
function majSignet() {
  const marque = signets.de(vue.nom).includes(vue.page);
  $("#v-signet").textContent = marque ? "⭐" : "☆";
  $("#v-signet").setAttribute("aria-pressed", String(marque));
  $("#v-signet").setAttribute("aria-label", t(marque ? "lecteur.signetRetirer" : "lecteur.signetAjouter"));
}
$("#v-signet").onclick = () => {
  if (!vue.doc) return;
  signets.basculer(vue.nom, vue.page);
  majSignet();
  if (!$("#v-sommaire").hidden) remplirSommaire();
};

// ---------- 🖍 Notes surlignées : un passage de la page + ma note (onglet « Notes » des Manuels) ----------
async function notesDeLaPage() {
  return (await db.listeNotesPages()).filter((n) => n.manuel === vue.nom && n.page === vue.page);
}
async function majNote() {
  const n = (await notesDeLaPage()).length;
  $("#v-note").classList.toggle("actif", n > 0);
  $("#v-note").setAttribute("aria-label", n ? t("notes.nPage", { n: String(n) }) : t("notes.ajouter"));
}
async function ouvrirNote() {
  if (!vue.doc) return;
  $("#v-sommaire").hidden = true;
  const panneau = $("#v-panneau-note");
  panneau.hidden = false;
  // Texte sélectionné sur la page (s'il y en a) : proposé comme passage surligné.
  $("#v-note-extrait").value = String(getSelection?.() || "").trim().slice(0, 600);
  $("#v-note-texte").value = "";
  const notes = await notesDeLaPage();
  $("#v-notes-page").replaceChildren(...notes.map((n) => {
    const p = document.createElement("p");
    p.className = "note-existante";
    p.innerHTML = (n.extrait ? `<span class="surligne">${echapper(n.extrait)}</span>` : "") + (n.texte ? `<span>${echapper(n.texte)}</span>` : "");
    return p;
  }));
  $("#v-note-texte").focus();
}
$("#v-note").onclick = () => { if ($("#v-panneau-note").hidden) ouvrirNote(); else $("#v-panneau-note").hidden = true; };
$("#v-note-annuler").onclick = () => { $("#v-panneau-note").hidden = true; };
$("#v-note-valider").onclick = async () => {
  const extrait = $("#v-note-extrait").value.trim(), texte = $("#v-note-texte").value.trim();
  if (!extrait && !texte) { $("#v-note-texte").focus(); return; }
  await db.sauverNotePage({ manuel: vue.nom, page: vue.page, extrait, texte, cree: Date.now() });
  $("#v-panneau-note").hidden = true;
  majNote();
};

// ---------- ☰ Sommaire : signets de ce manuel + table des matières du PDF ----------
async function pageDe(dest) {
  try {
    const d = typeof dest === "string" ? await vue.doc.getDestination(dest) : dest;
    return d ? (await vue.doc.getPageIndex(d[0])) + 1 : null;
  } catch { return null; }
}
async function remplirSommaire() {
  const zone = $("#v-sommaire");
  zone.replaceChildren();
  const titre = (texte) => { const h = document.createElement("p"); h.className = "titre-sommaire"; h.textContent = texte; zone.append(h); };
  const lien = (texte, page, niveau = 0) => {
    const b = document.createElement("button");
    b.type = "button";
    b.style.paddingLeft = `${10 + niveau * 16}px`;
    b.innerHTML = `<span>${echapper(texte)}</span>${page ? `<small>p. ${page}</small>` : ""}`;
    b.onclick = () => allerPage(page);
    zone.append(b);
  };
  const mes = signets.de(vue.nom);
  if (mes.length) { titre(t("lecteur.tesSignets")); for (const p of mes) lien(t("lecteur.page", { n: p }), p); }
  titre(t("lecteur.sommaireManuel"));
  const plan = await vue.doc.getOutline().catch(() => null);
  if (!plan?.length) {
    const p = document.createElement("p");
    p.className = "aide";
    p.textContent = t("lecteur.pasDeSommaire");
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

// ---------- 🔍 Recherche par mots clés dans le manuel ouvert ----------
function fermerRecherche() {
  Object.assign(recherche, { mots: [], pages: [], i: -1 });
  $("#v-recherche").hidden = true;
  $("#v-resultats").hidden = true;
  $("#v-mots").value = "";
  for (const id of ["#v-trouves", "#v-res-prec", "#v-res-suiv"]) $(id).hidden = true;
}
$("#v-chercher").onclick = () => {
  if (!$("#v-recherche").hidden) { fermerRecherche(); dessiner(); return; }
  $("#v-sommaire").hidden = true;
  $("#v-recherche").hidden = false;
  $("#v-mots").focus();
};

/** Affiche une liste de résultats (pages) et la barre ▲ ▼. */
function montrerRecherche({ saisie, mots, pages, i = -1 }) {
  Object.assign(recherche, { mots, pages, i });
  $("#v-recherche").hidden = false;
  $("#v-mots").value = saisie;
  $("#v-trouves").hidden = false;
  $("#v-trouves").textContent = i >= 0 ? `${i + 1} / ${pages.length}` : pages.length ? `${pages.length} p.` : "0";
  $("#v-res-prec").hidden = $("#v-res-suiv").hidden = pages.length < 2;
  const liste = $("#v-resultats");
  if (!pages.length) {
    liste.innerHTML = `<p class="aide">${echapper(t("lecteur.aucunePage"))}</p>`;
  } else {
    liste.replaceChildren(...pages.map((r, j) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<b class="num">p. ${r.page}</b><span>${r.extrait}</span>`;
      b.onclick = () => allerResultat(j);
      return b;
    }));
  }
  liste.hidden = i >= 0; // arrivée sur un résultat précis : la liste reste repliée
}
async function chercherDansManuel() {
  const saisie = $("#v-mots").value.trim();
  if (!saisie || !vue.doc) return;
  historique.ajouter(saisie, vue.nom);
  // Tous les mots doivent être sur la page (dans n'importe quel ordre, majuscules et accents ignorés).
  const mots = motsDe(saisie), motifs = motifsDe(mots);
  const pages = [];
  for (let n = 1; n <= vue.doc.numPages; n++) {
    const texte = (await db.lirePage(`${vue.nom}#${n}`))?.texte || "";
    if (motifs.every((re) => re.test(texte))) pages.push({ page: n, extrait: extraitAutour(texte, mots) });
  }
  montrerRecherche({ saisie, mots, pages });
  $("#v-mots").blur();
  dessiner(); // surlignage sur la page affichée
}
function allerResultat(i) {
  const r = recherche.pages;
  if (!r.length) return;
  recherche.i = (i + r.length) % r.length;
  $("#v-resultats").hidden = true; // on voit la page, mots surlignés
  $("#v-trouves").textContent = `${recherche.i + 1} / ${r.length}`;
  allerPage(r[recherche.i].page);
}
$("#v-mots").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); chercherDansManuel(); } });
$("#v-trouves").onclick = () => { $("#v-resultats").hidden = !$("#v-resultats").hidden; };
$("#v-res-suiv").onclick = () => allerResultat(recherche.i + 1);
$("#v-res-prec").onclick = () => allerResultat(recherche.i < 0 ? -1 : recherche.i - 1);
brancherHistorique($("#v-mots"), $("#v-historique"), chercherDansManuel);

// Langue changée : la page affichée (et ses libellés) est refaite.
window.addEventListener("langue", () => { if (!$("#visionneuse").hidden) dessiner(); });
