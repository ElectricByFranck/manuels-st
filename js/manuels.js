// Œuvre originale de ElectricByFranck (2026), identifiant EBF-24AD-74AA-AFC7. Usage commercial interdit sans accord écrit.
// Manuels : ajout depuis le téléphone (parcours guidé, doublons refusés, français/anglais seulement, lien d'origine),
// recherche par mot clé dans TOUS les manuels pendant la frappe, liste, favoris, appui long, sélection multiple.
import * as db from "./db.js";
import { extraireTexte } from "./lecteur-pdf.js";
import * as recherche from "./recherche.js";
import * as sens from "./sens.js";
import { t, locale } from "./i18n.js";
import { $, echapper, lireLocal, ecrireLocal, toast, menuContextuel, appuiLongSur, motsDe, motifsDe, extraitAutour, requete,
  historique } from "./interface.js";
import { ouvrirManuel, signets, quandFerme } from "./lecteur.js";

// ---------- Écran allumé pendant un import (iOS suspend l'app quand l'écran se verrouille) ----------
let verrouEcran = null;
async function garderEcranAllume(oui) {
  if (oui && !verrouEcran && "wakeLock" in navigator) {
    try { verrouEcran = await navigator.wakeLock.request("screen"); verrouEcran.addEventListener("release", () => { verrouEcran = null; }); }
    catch { /* refusé (économie d'énergie) */ }
  } else if (!oui) { await verrouEcran?.release().catch(() => {}); verrouEcran = null; }
}

// ---------- Utilitaires ----------
/** Taille lisible au format de la langue (« 1,2 Mo » / « 1.2 MB »). */
export function taille(octets) {
  const [valeur, unite] = octets > 1e6 ? [octets / 1e6, "megabyte"] : [octets / 1e3, "kilobyte"];
  return new Intl.NumberFormat(locale(), { style: "unit", unit: unite, maximumFractionDigits: octets > 1e6 ? 1 : 0 }).format(valeur);
}
const nomLisible = (nom) => nom.replace(/\.pdf$/i, "").replace(/_/g, " ");

/**
 * Langue d'un document d'après ses mots courants : "fr", "en", "autre", ou "?" (trop peu de texte : scan).
 * Seuls le français et l'anglais sont gardés (règle du technicien).
 */
const MOTS_LANGUES = {
  en: "the and of to in is for with on that this are be by or from as at it not can an your you all if when must shall",
  fr: "le la les des et est pour dans une un du que qui sur par avec au aux ce cette sont pas il ou vous être doit",
  de: "der die das und ist nicht mit für von den dem ein eine zu im auf sie werden oder bei",
  es: "el los las del y es para con por una un que se en su al como este esta son",
  it: "il di che è per con della una gli sono del alla questo",
  nl: "het een van en de is niet met voor op zijn dat",
};
const ENSEMBLES = Object.fromEntries(Object.entries(MOTS_LANGUES).map(([k, v]) => [k, new Set(v.split(" "))]));
export function langueDocument(pages) {
  const texte = pages.slice(0, 12).map((p) => p.texte).join(" ");
  const asiatique = (texte.match(/[぀-ヿ一-鿿가-힯]/g) || []).length;
  const mots = texte.toLowerCase().split(/[^a-zàâçéèêëîïôûùüÿœäöüßñ]+/).filter(Boolean);
  if (mots.length < 50 && asiatique < 50) return "?";
  const compte = Object.fromEntries(Object.keys(ENSEMBLES).map((k) => [k, 0]));
  for (const m of mots) for (const k in ENSEMBLES) if (ENSEMBLES[k].has(m)) compte[k]++;
  const total = Object.values(compte).reduce((a, b) => a + b, 0) || 1;
  if ((compte.en + compte.fr) / total < 0.45 || asiatique >= mots.length) return "autre";
  return compte.fr > compte.en ? "fr" : "en";
}

// ---------- Ajouter des manuels depuis le téléphone ----------
function progression(texte, valeur) {
  $("#import-etat").hidden = false;
  $("#import-barre").hidden = valeur == null;
  if (valeur != null) $("#import-barre").value = valeur;
  $("#import-texte").className = "aide";
  $("#import-texte").textContent = texte;
}
function resume(texte, ok = true) {
  $("#import-etat").hidden = false;
  $("#import-barre").hidden = true;
  $("#import-texte").className = ok ? "ok" : "ko";
  $("#import-texte").textContent = texte;
}

/** Empreinte simple d'un document (taille + début du texte) pour repérer un doublon sous un autre nom. */
const empreinte = (tailleFichier, pages) => `${tailleFichier}|${(pages[0]?.texte || "").slice(0, 200)}`;

/** Importe des PDF : doublons refusés, autres langues mises de côté, lien d'origine gardé. */
export async function importer(fichiers, source = "") {
  if (!fichiers.length) return;
  await garderEcranAllume(true);
  const existants = await db.listeManuels();
  const noms = new Set(existants.map((m) => m.nom));
  const empreintes = new Map(existants.filter((m) => m.empreinte).map((m) => [m.empreinte, m.nom]));
  const avecSens = await sens.actif().catch(() => false);
  const bilan = { ajoutes: 0, doublons: [], langues: [], illisibles: [] };
  for (const [i, f] of fichiers.entries()) {
    const etape = (fraction) => progression(t("import.progression", { i: i + 1, total: fichiers.length }), (i + fraction) / fichiers.length);
    etape(0);
    if (noms.has(f.name)) { bilan.doublons.push(f.name); continue; } // déjà dans tes manuels : pas de doublon
    try {
      const pages = await extraireTexte(f, (n, total) => etape((avecSens ? 0.5 : 1) * (n / total)));
      const langue = langueDocument(pages);
      if (langue === "autre") { bilan.langues.push(f.name); continue; }
      const marque = empreinte(f.size, pages);
      if (empreintes.has(marque)) { bilan.doublons.push(`${f.name} = ${empreintes.get(marque)}`); continue; }
      const vides = pages.filter((p) => p.texte.length < 20).length;
      await db.ajouterManuel({ nom: f.name, fichier: f, nbPages: pages.length, pagesSansTexte: vides, taille: f.size,
        ajoute: Date.now(), source: fichiers.length === 1 ? source.trim() : "", langue, empreinte: marque }, pages);
      recherche.ajouterPages(pages.map((p) => ({ ...p, id: `${f.name}#${p.page}` }))); // pour l'agent IA (optionnel)
      if (avecSens) { try { await sens.indexerManuel(f.name, pages, (p) => etape(0.5 + 0.5 * p)); } catch (err) { console.error(err); } }
      noms.add(f.name);
      empreintes.set(marque, f.name);
      bilan.ajoutes++;
    } catch (err) {
      console.error(err);
      bilan.illisibles.push(f.name);
    }
  }
  await garderEcranAllume(false);
  resume((bilan.ajoutes ? t("import.importes", { n: bilan.ajoutes }) : t("import.aucun")) +
    (bilan.doublons.length ? t("import.doublons", { n: String(bilan.doublons.length) }) : "") +
    (bilan.langues.length ? t("import.langues", { n: String(bilan.langues.length) }) : "") +
    (bilan.illisibles.length ? t("import.illisibles", { noms: bilan.illisibles.join(", ") }) : ""),
  bilan.ajoutes > 0);
  rendre();
}

// Feuille « Ajouter des manuels » : 1. trouver le PDF sur le web  2. l'enregistrer dans Fichiers  3. l'importer ici.
$("#manuels-ajouter").onclick = () => {
  $("#feuille-ajout").hidden = false;
  $("#ajout-recherche").focus();
};
$("#ajout-fermer").onclick = () => { $("#feuille-ajout").hidden = true; };
$("#ajout-web").onclick = () => {
  const q = $("#ajout-recherche").value.trim();
  if (!q) { $("#ajout-recherche").focus(); return; }
  // Ouvre Safari (hors de l'app) : le PDF trouvé s'enregistre dans Fichiers avec Partager.
  window.open(`https://www.google.com/search?q=${encodeURIComponent(`${q} manual filetype:pdf`)}`, "_blank", "noopener");
};
$("#fichiers").addEventListener("change", async (e) => {
  const fichiers = [...e.target.files];
  e.target.value = "";
  if (!fichiers.length) return;
  $("#feuille-ajout").hidden = true;
  const source = $("#ajout-source").value;
  $("#ajout-source").value = "";
  await importer(fichiers, source);
});

// ---------- Suppression ----------
export async function supprimerManuels(noms) {
  for (const nom of noms) {
    await db.supprimerManuel(nom);
    await db.supprimerPassages(nom).catch(() => {});
    recherche.retirerManuel(nom);
    signets.oublier(nom);
  }
  // Ses notes surlignées partent avec lui.
  const notes = (await db.listeNotesPages()).filter((n) => noms.includes(n.manuel)).map((n) => n.id);
  if (notes.length) await db.supprimerNotesPages(notes);
  sens.oublierIndex?.();
  const favoris = new Set(lireFavoris());
  for (const nom of noms) favoris.delete(nom);
  ecrireLocal("manuels-favoris", [...favoris]);
}

// ---------- ⭐ Favoris ----------
const lireFavoris = () => lireLocal("manuels-favoris", []);
function basculerFavoris(noms, ajouter) {
  const favoris = new Set(lireFavoris());
  for (const nom of noms) { if (ajouter) favoris.add(nom); else favoris.delete(nom); }
  ecrireLocal("manuels-favoris", [...favoris]);
}

// ---------- Onglets : Tous · Manuels · Favoris · Signets · Notes surlignées · Historique ----------
let onglet = "tous";
let selection = null; // null = mode normal ; sinon les noms cochés
let visibles = [];    // noms affichés (après filtre), pour « Tout sélectionner »
const ONGLETS_LISTE = new Set(["tous", "manuels", "favoris"]);

// Grille ou liste (mémorisé sur le téléphone).
const enGrille = () => lireLocal("manuels-affichage", "liste") === "grille";
function majBoutonAffichage() {
  $("#manuels-affichage").textContent = enGrille() ? "☰" : "⊞";
  $("#manuels-affichage").setAttribute("aria-label", t(enGrille() ? "affichage.liste" : "affichage.grille"));
}
$("#manuels-affichage").onclick = () => { ecrireLocal("manuels-affichage", enGrille() ? "liste" : "grille"); rendre(); };

for (const b of document.querySelectorAll("#onglets-manuels [role=tab]")) {
  b.onclick = () => {
    onglet = b.dataset.onglet;
    selection = null;
    $("#resultats-tous").hidden = true;
    rendre();
    if (onglet === "tous" && $("#filtre").value.trim().length >= 3) chercherPartout(true);
  };
}

export async function rendre() {
  for (const b of document.querySelectorAll("#onglets-manuels [role=tab]")) b.setAttribute("aria-selected", String(b.dataset.onglet === onglet));
  majBoutonAffichage();
  const liste = ONGLETS_LISTE.has(onglet);
  $("#liste-manuels").hidden = !liste;
  $("#manuels-annexe").hidden = liste;
  if (!liste) { selection = null; majSelection(); await rendreAnnexe(); return; }
  const manuels = await db.listeManuels();
  const filtre = $("#filtre").value.trim().toLowerCase();
  const favoris = new Set(lireFavoris());
  const choisis = manuels.filter((m) => m.nom.toLowerCase().includes(filtre) && (onglet !== "favoris" || favoris.has(m.nom)))
    .sort((a, b) => (favoris.has(b.nom) - favoris.has(a.nom)) || a.nom.localeCompare(b.nom, locale()));
  visibles = choisis.map((m) => m.nom);
  const ul = $("#liste-manuels");
  ul.classList.toggle("en-selection", !!selection);
  ul.classList.toggle("grille", enGrille());
  ul.replaceChildren(...choisis.map((m) => {
    const li = document.createElement("li");
    li.dataset.nom = m.nom;
    const coche = selection?.has(m.nom);
    li.classList.toggle("choisi", !!coche);
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "nom";
    bouton.innerHTML = (selection ? `<span class="coche${coche ? " cochee" : ""}" aria-hidden="true">${coche ? "✓" : ""}</span>` : "") +
      (enGrille() ? `<span class="vignette-manuel" aria-hidden="true">${favoris.has(m.nom) ? "⭐" : "📘"}</span>` : "") +
      `<span class="corps">${!enGrille() && favoris.has(m.nom) ? "⭐ " : ""}${echapper(nomLisible(m.nom))}` +
      `<small>${t("manuels.pages", { nb: m.nbPages })} · ${taille(m.taille || 0)}` +
      "</small></span>";
    if (selection) bouton.setAttribute("aria-pressed", String(!!coche));
    bouton.onclick = () => {
      if (!selection) return ouvrirManuel(m.nom, null);
      if (selection.has(m.nom)) selection.delete(m.nom); else selection.add(m.nom);
      rendre();
    };
    li.append(bouton);
    return li;
  }));
  // Pas de texte d'attente sur une page vide ; seulement « aucun résultat » quand on cherche.
  if (!choisis.length && filtre && onglet !== "tous") ul.innerHTML = `<li class="aide">${echapper(t("manuels.aucunNom"))}</li>`;
  majSelection();
  if (navigator.storage?.estimate && manuels.length) {
    const { usage } = await navigator.storage.estimate();
    $("#stockage").textContent = t("manuels.stockageSimple", { nb: manuels.length, taille: taille(usage || 0) });
  } else $("#stockage").textContent = "";
}

function majSelection() {
  $("#outils-manuels").hidden = !selection;
  if (!selection) return;
  const n = selection.size;
  $("#manuels-compte").textContent = t("manuels.selectionnes", { n });
  const tous = visibles.length && visibles.every((m) => selection.has(m));
  $("#manuels-tout-choisir").textContent = t(tous ? "manuels.toutDeselectionner" : "manuels.toutSelectionner");
  $("#manuels-actions").hidden = n < 2; // actions groupées dès 2 manuels cochés
  const favoris = new Set(lireFavoris());
  const tousFavoris = n && [...selection].every((m) => favoris.has(m));
  $("#manuels-favoris-choix").textContent = t(tousFavoris ? "manuels.retirerFavorisN" : "manuels.ajouterFavorisN", { n: String(n) });
  $("#manuels-partager-choix").hidden = !navigator.share;
  $("#manuels-partager-choix").textContent = t("manuels.partagerN", { n: String(n) });
  $("#manuels-supprimer-choix").textContent = t("manuels.supprimerN", { n: String(n) });
}
$("#manuels-annuler").onclick = () => { selection = null; rendre(); };
$("#manuels-tout-choisir").onclick = () => {
  const tous = visibles.every((m) => selection.has(m));
  selection = new Set(tous ? [] : visibles);
  rendre();
};
$("#manuels-favoris-choix").onclick = () => {
  const favoris = new Set(lireFavoris());
  basculerFavoris(selection, ![...selection].every((m) => favoris.has(m)));
  selection = null;
  rendre();
};
async function partager(noms) {
  const fichiers = [];
  for (const nom of noms) {
    const blob = await db.fichierManuel(nom);
    if (blob) fichiers.push(new File([blob], nom, { type: "application/pdf" }));
  }
  if (fichiers.length && navigator.canShare?.({ files: fichiers })) navigator.share({ files: fichiers }).catch(() => {});
}
$("#manuels-partager-choix").onclick = () => partager([...selection]);
$("#manuels-supprimer-choix").onclick = async () => {
  const n = selection.size;
  if (!confirm(t("manuels.supprimerPlusieursConfirm", { n: String(n) }))) return;
  await supprimerManuels([...selection]);
  selection = null;
  resume(t("manuels.supprimes", { n }));
  rendre();
};

// Appui long sur un manuel : Ouvrir · Favori · Lien d'origine · Partager · Sélectionner · Supprimer.
appuiLongSur($("#liste-manuels"), "li[data-nom]", async (li, x, y) => {
  if (selection) return;
  const nom = li.dataset.nom;
  const favori = lireFavoris().includes(nom);
  const fiche = (await db.listeManuels()).find((m) => m.nom === nom);
  const actions = [
    ["📖", t("commun.ouvrir"), () => ouvrirManuel(nom, null)],
    [favori ? "☆" : "⭐", t(favori ? "appui.retirerFavoris" : "appui.ajouterFavoris"), () => { basculerFavoris([nom], !favori); rendre(); }],
  ];
  if (fiche?.source) actions.push(["🔗", t("manuels.ouvrirSource"), () => window.open(fiche.source, "_blank", "noopener")]);
  actions.push(["✏️", t(fiche?.source ? "manuels.modifierSource" : "manuels.ajouterSource"), () => modifierSource(nom, fiche?.source || "")]);
  if (navigator.share) actions.push(["📤", t("appui.partagerPdf"), () => partager([nom])]);
  actions.push(["☑", t("commun.selectionner"), () => { selection = new Set([nom]); rendre(); }]);
  actions.push(["🗑", t("commun.supprimer"), async () => {
    if (!confirm(t("manuels.supprimerConfirm", { nom: nomLisible(nom) }))) return;
    await supprimerManuels([nom]);
    rendre();
  }, true]);
  menuContextuel(actions, x, y);
});

/** Lien d'origine d'un manuel (pour le registre des sources). */
async function modifierSource(nom, actuelle) {
  const lien = prompt(t("manuels.sourcePrompt", { nom: nomLisible(nom) }), actuelle);
  if (lien == null) return;
  const propre = lien.trim();
  if (propre && !/^https?:\/\//i.test(propre)) { toast(t("manuels.sourceInvalide")); return; }
  const blob = await db.fichierManuel(nom);
  const fiche = (await db.listeManuels()).find((m) => m.nom === nom);
  if (!blob || !fiche) return;
  // Seule la fiche du manuel change : les pages déjà lues restent telles quelles.
  await db.majManuel({ ...fiche, fichier: blob, source: propre });
  toast(t("manuels.sourceEnregistree"));
}

/** Registre des sources (CSV pour Excel) : nom, pages, langue, date d'ajout, lien d'origine. */
export async function exporterSources() {
  const manuels = (await db.listeManuels()).sort((a, b) => a.nom.localeCompare(b.nom));
  const cellule = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lignes = [[t("csv.fichier"), t("csv.pages"), t("csv.langue"), t("csv.ajoute"), t("csv.source")].map(cellule).join(";"),
    ...manuels.map((m) => [m.nom, m.nbPages, m.langue || "", new Date(m.ajoute || 0).toLocaleDateString(locale()), m.source || ""].map(cellule).join(";"))];
  const fichier = new File(["﻿" + lignes.join("\r\n")], `sources-manuels-${new Date().toISOString().slice(0, 10)}.csv`, { type: "text/csv" });
  if (navigator.canShare?.({ files: [fichier] })) navigator.share({ files: [fichier] }).catch(() => {});
  else { const a = document.createElement("a"); a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click(); }
}

// ---------- Onglets Signets · Notes surlignées · Historique ----------
/** Une ligne d'annexe : titre, détail, extrait facultatif ; data-* pour l'appui long. */
function ligneAnnexe({ titre, detail, extrait, note, donnees, ouvrir }) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fiche ligne-annexe";
  Object.assign(b.dataset, donnees);
  b.innerHTML = `<span class="entete"><b>${echapper(titre)}</b><small>${echapper(detail)}</small></span>` +
    (extrait ? `<span class="surligne">${echapper(extrait)}</span>` : "") + (note ? `<span>${echapper(note)}</span>` : "");
  b.onclick = ouvrir;
  return b;
}
async function rendreAnnexe() {
  const zone = $("#manuels-annexe");
  zone.classList.toggle("grille", enGrille());
  const motifs = motifsDe(motsDe($("#filtre").value.trim()));
  const garde = (texte) => motifs.every((re) => re.test(texte));
  let lignes = [];
  if (onglet === "signets") {
    lignes = Object.entries(signets.tous()).flatMap(([nom, pages]) => pages.map((p) => ({ nom, p })))
      .filter(({ nom }) => garde(nomLisible(nom)))
      .map(({ nom, p }) => ligneAnnexe({ titre: nomLisible(nom), detail: `p. ${p}`, donnees: { nom, page: p }, ouvrir: () => ouvrirManuel(nom, p) }));
  } else if (onglet === "notes") {
    lignes = (await db.listeNotesPages()).filter((n) => garde(`${nomLisible(n.manuel)} ${n.extrait || ""} ${n.texte || ""}`))
      .map((n) => ligneAnnexe({ titre: nomLisible(n.manuel), detail: `p. ${n.page}`, extrait: n.extrait, note: n.texte,
        donnees: { note: n.id }, ouvrir: () => ouvrirManuel(n.manuel, n.page) }));
  } else if (onglet === "historique") {
    lignes = historique.liste().filter((h) => h.ou !== "carnet" && garde(h.q)).map((h) => ligneAnnexe({
      titre: h.q, detail: new Date(h.quand).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      note: h.ou && h.ou !== "*" ? nomLisible(h.ou) : "", donnees: { q: h.q, ou: h.ou || "*" },
      ouvrir: () => { $("#filtre").value = h.q; onglet = "tous"; rendre(); chercherPartout(); },
    }));
  }
  zone.replaceChildren(...lignes);
  if (!lignes.length && motifs.length) zone.innerHTML = `<p class="aide">${echapper(t("recherche.aucune"))}</p>`;
}
// Appui long dans les annexes : retirer le signet · modifier / supprimer la note · oublier la recherche.
appuiLongSur($("#manuels-annexe"), ".ligne-annexe", async (el, x, y) => {
  const d = el.dataset;
  if (d.page) {
    menuContextuel([
      ["📖", t("commun.ouvrir"), () => ouvrirManuel(d.nom, Number(d.page))],
      ["🗑", t("lecteur.signetRetirer"), () => { signets.basculer(d.nom, Number(d.page)); rendre(); }, true],
    ], x, y);
  } else if (d.note) {
    const n = (await db.listeNotesPages()).find((z) => z.id === Number(d.note));
    if (!n) return;
    const actions = [
      ["📖", t("commun.ouvrir"), () => ouvrirManuel(n.manuel, n.page)],
      ["✎", t("appui.modifier"), async () => {
        const texte = prompt(t("notes.texte"), n.texte || "");
        if (texte == null) return;
        await db.sauverNotePage({ ...n, texte: texte.trim() });
        rendre();
      }],
    ];
    if (navigator.share) actions.push(["📤", t("commun.partager"), () => navigator.share({ text: `${nomLisible(n.manuel)} — p. ${n.page}\n${n.extrait ? `« ${n.extrait} »\n` : ""}${n.texte || ""}` }).catch(() => {})]);
    actions.push(["🗑", t("commun.supprimer"), async () => {
      if (!confirm(t("notes.supprimerConfirm"))) return;
      await db.supprimerNotesPages([n.id]);
      rendre();
    }, true]);
    menuContextuel(actions, x, y);
  } else if (d.q) {
    menuContextuel([
      ["🔎", t("recherche.relancer"), () => el.click()],
      ["🗑", t("recherche.oublier"), () => { historique.retirer(d.q, d.ou); rendre(); }, true],
      ["🧹", t("recherche.effacerHistorique"), () => { if (confirm(t("recherche.effacerConfirm"))) { historique.effacer(); rendre(); } }, true],
    ], x, y);
  }
});
quandFerme(() => { if (!ONGLETS_LISTE.has(onglet)) rendre(); });

// ---------- 🔎 Un seul champ : nom de manuel (liste) ET mot clé (contenu de tous les manuels, onglet Tous) ----------
let jeton = 0, pause = null;
async function chercherPartout(auto = false) {
  const saisie = $("#filtre").value.trim();
  const zone = $("#resultats-tous");
  if (!saisie || onglet !== "tous") { zone.hidden = true; return; }
  if (!auto) historique.ajouter(saisie, "*");
  const q = requete(saisie);
  const monJeton = ++jeton; // une nouvelle recherche remplace la précédente
  if (!auto) $("#filtre").blur();
  zone.hidden = false;
  zone.innerHTML = `<p class="aide">${echapper(t("recherche.encours"))}</p>`;
  // Toutes les pages qui correspondent reçoivent une note ; on garde les 300 meilleures, les plus pertinentes d'abord.
  const trouvees = [];
  let lues = 0;
  await db.toutesLesPages((p) => {
    lues++;
    if (lues % 2000 === 0 && monJeton === jeton) zone.innerHTML = `<p class="aide">${echapper(t("recherche.pagesLues", { n: lues }))}</p>`;
    if (!p.texte || p.manuel === "Mes résolutions") return;
    const note = q.note(p.texte);
    if (note) trouvees.push({ manuel: p.manuel, page: p.page, note, texte: p.texte });
  });
  if (monJeton !== jeton) return;
  const total = trouvees.length;
  trouvees.sort((a, b) => b.note - a.note);
  const parManuel = new Map();
  for (const r of trouvees.slice(0, 300)) {
    if (!parManuel.has(r.manuel)) parManuel.set(r.manuel, []);
    parManuel.get(r.manuel).push({ page: r.page, note: r.note, extrait: q.extrait(r.texte) });
  }
  if (!parManuel.size) { zone.innerHTML = `<p class="aide">${echapper(t("recherche.aucune"))}</p>`; return; }
  const resumeRes = document.createElement("p");
  resumeRes.className = "aide";
  resumeRes.textContent = t(total > 300 ? "recherche.resumeMeilleures" : "recherche.resume", { total: String(total), manuels: parManuel.size });
  // Manuels classés par leur meilleure page ; dans chaque manuel, les pages les plus pertinentes d'abord.
  zone.replaceChildren(resumeRes, ...[...parManuel].sort((a, b) => b[1][0].note - a[1][0].note).map(([nom, pages]) => {
    const groupe = document.createElement("details");
    groupe.className = "groupe-resultats";
    groupe.open = parManuel.size <= 3 || nom === [...parManuel.keys()][0]; // le plus pertinent : ouvert
    groupe.innerHTML = `<summary><b>${echapper(nomLisible(nom))}</b><small>${pages.length} p.</small></summary>`;
    pages.forEach((r, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<b class="num">p. ${r.page}</b><span>${r.extrait}</span>`;
      b.onclick = () => { historique.ajouter(saisie, "*"); ouvrirManuel(nom, r.page, { saisie, mots: q.surligner, pages, i }); };
      groupe.append(b);
    });
    return groupe;
  }));
}
$("#filtre").addEventListener("input", () => {
  rendre(); // les noms (ou signets, notes, historique) se filtrent tout de suite
  clearTimeout(pause);
  const v = $("#filtre").value.trim();
  if (!v) { $("#resultats-tous").hidden = true; return; }
  if (v.length >= 3 && onglet === "tous") pause = setTimeout(() => chercherPartout(true), 700); // le contenu, après une petite pause
});
$("#filtre").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(pause); chercherPartout(); } });

window.addEventListener("langue", () => rendre());
