// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Carnet : ce que tu GARDES. Les quarts passés (rapport, tâches, observations, note) et tes notes de dépannage.
// Le travail du jour, lui, se fait dans l'écran Quart ; quand tu commences un nouveau quart, l'ancien arrive ici.
// RESTE SUR LE TÉLÉPHONE : jamais envoyé à l'agent IA ni ailleurs (sauf si tu partages / exportes toi-même).
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, echapper, toast, menuContextuel, appuiLongSur, motsDe, motifsDe, extraitAutour, historique, lireLocal, ecrireLocal } from "./interface.js";
import { CATEGORIES, numeroWo, voirPhoto } from "./taches.js";
import { clePhotos } from "./quart-details.js";
import { lignesChecklist } from "./quart.js";

// Anciennes entrées « Tâches » et « Rapport » (avant l'écran Quart) : gardées, rangées avec les quarts passés.
export const TYPES = {
  taches: { icone: "📋", cle: "carnet.type.taches" },
  rapport: { icone: "🌙", cle: "carnet.type.rapport" },
  note: { icone: "🔧", cle: "carnet.type.note" },
};
let onglet = "quarts"; // quarts · note · favoris · historique
// Les notes du Carnet viennent des réponses de l'agent IA sauvegardées : sans IA, le Carnet = les quarts passés.
const iaActive = () => localStorage.getItem("ia-active") === "1";
let enEdition = null; // id de la note ouverte (null = nouvelle)

const jourDe = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const aujourdhui = () => jourDe(Date.now());
const dateLisible = (jour) => new Date(`${jour}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const heure = (ms) => new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const titreQuart = (q) => t("carnet.quartDu", { debut: new Date(q.debut).toLocaleString(locale(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) });

/** Texte d'un quart passé : son rapport s'il a été rédigé, sinon un résumé (tâches, observations, note). */
function texteQuart(q, taches) {
  if (q.rapport?.trim()) return q.rapport;
  const l = [`${titreQuart(q)} → ${q.fin ? heure(q.fin) : "…"}`];
  const siennes = taches.filter((x) => x.quartId === q.id).sort((a, b) => a.date - b.date);
  if (siennes.length) {
    l.push("", t("carnet.quartTaches"));
    for (const x of siennes) l.push(`- ${heure(x.date)} ${CATEGORIES[x.categorie] || CATEGORIES.autre} ${x.titre}${numeroWo(x) ? ` · WO ${numeroWo(x)}` : ""} · ${t(`statut.${x.statut}`)}`);
  }
  const checklist = q.v ? lignesChecklist(q) : [];
  if (checklist.length) l.push("", t("rapport.checklist").toUpperCase(), ...checklist);
  if (q.observations?.length) {
    l.push("", t("rapport.observations").toUpperCase());
    for (const o of q.observations) l.push(`- ${heure(o.heure)} · ${t(`observation.${o.type}`)} : ${o.texte}`);
  }
  if (q.personnes?.length) l.push("", `👥 ${q.personnes.join(", ")}`);
  if (q.note) l.push("", `${t("rapport.note")} : ${q.note}/10`);
  if (q.commentaireNote) l.push(q.commentaireNote);
  return l.join("\n");
}

/** Les quarts terminés qui contiennent quelque chose (un quart vide n'encombre pas le carnet). */
async function quartsPasses() {
  const taches = await db.listeTaches();
  return (await db.listeQuarts())
    .filter((q) => q.fin && (q.v || q.rapport || q.observations?.length || q.note || taches.some((x) => x.quartId === q.id)))
    .map((q) => {
      const siennes = taches.filter((x) => x.quartId === q.id);
      const texte = texteQuart(q, taches);
      // Ce qu'on cherche : le texte du quart + le détail de ses tâches (n° de WO, description, notes, collègues).
      const cherche = [texte, ...siennes.map((x) => `${x.titre} ${x.description || ""} ${x.wo?.numero || ""} ${x.wo?.nouveauNumero || ""} ${x.wo?.commentaires || ""} ${x.action || ""} ${x.notes || ""} ${(x.collegues || []).join(" ")}`)].join("\n");
      return { sorte: "quart", id: q.id, jour: jourDe(q.debut), moment: q.debut, favori: !!q.favori, texte, cherche, q, nbTaches: siennes.length };
    });
}

// ---------- Liste ----------
export async function rendre() {
  const saisie = $("#carnet-recherche").value.trim();
  const mots = saisie ? motsDe(saisie) : [];
  const motifs = motifsDe(mots);
  for (const b of document.querySelectorAll("#onglets-carnet [role=tab]")) b.setAttribute("aria-selected", String(b.dataset.onglet === onglet));
  $("#carnet-affichage").textContent = enGrille() ? "☰" : "⊞";
  $("#carnet-affichage").setAttribute("aria-label", t(enGrille() ? "affichage.liste" : "affichage.grille"));
  if (onglet === "note" && !iaActive()) onglet = "quarts";
  for (const b of document.querySelectorAll("#onglets-carnet [role=tab]")) b.setAttribute("aria-selected", String(b.dataset.onglet === onglet));
  const zone = $("#carnet-liste");
  zone.classList.toggle("grille", enGrille());
  if (onglet === "historique") return rendreHistorique(zone, motifs);

  const entrees = (await db.listeEntrees()).map((e) => ({ sorte: "entree", id: e.id, jour: e.date, moment: e.cree || Date.parse(`${e.date}T12:00`), favori: !!e.favori, texte: e.texte, e }));
  const archives = entrees.filter((x) => x.e.type !== "note"); // anciennes « Tâches » / « Rapport »
  const notes = iaActive() ? entrees.filter((x) => x.e.type === "note") : []; // sans IA : pas de notes
  const quarts = onglet === "note" ? [] : await quartsPasses();
  const source = onglet === "quarts" ? [...quarts, ...archives] : onglet === "note" ? notes : [...quarts, ...archives, ...notes].filter((x) => x.favori);
  const elements = source.filter((x) => motifs.every((re) => re.test(x.cherche || x.texte))).sort((a, b) => b.moment - a.moment);
  // Pas de texte d'attente sur une page vide ; « aucun résultat » seulement pendant une recherche.
  if (!elements.length) {
    zone.innerHTML = mots.length ? `<p class="aide">${echapper(t("carnet.aucunResultat"))}</p>` : "";
    return;
  }
  // Groupés par jour, du plus récent au plus ancien.
  const parJour = new Map();
  for (const x of elements) { if (!parJour.has(x.jour)) parJour.set(x.jour, []); parJour.get(x.jour).push(x); }
  zone.replaceChildren(...[...parJour].flatMap(([jour, liste]) => {
    const titre = document.createElement("h3");
    titre.className = "titre-section";
    titre.textContent = jour === aujourdhui() ? t("carnet.aujourdhui") : dateLisible(jour);
    return [titre, ...liste.map((x) => carte(x, mots))];
  }));
}

function carte(x, mots) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `fiche entree-carnet${x.sorte === "quart" ? " quart-passe" : ""}`;
  b.dataset.sorte = x.sorte;
  b.dataset.id = x.id;
  let titre, sous;
  if (x.sorte === "quart") {
    titre = `🗂 ${t("carnet.quartDe", { debut: heure(x.q.debut), fin: heure(x.q.fin) })}`;
    sous = [x.nbTaches ? t("carnet.nTaches", { n: String(x.nbTaches) }) : "", x.q.note ? `${x.q.note}/10` : "",
      x.q.rapportEnvoyeLe ? t("carnet.rapportEnvoye") : x.q.rapportApprouveLe ? t("carnet.rapportApprouve") : x.q.rapport && !x.q.resume ? t("carnet.rapportBrouillon") : t("carnet.sansRapport")].filter(Boolean).join(" · ");
  } else {
    const type = TYPES[x.e.type] || TYPES.note;
    // Titre : la première vraie ligne (pas un en-tête de modèle « Travaux réalisés : », ni une puce vide).
    const lignes = x.texte.split("\n").map((l) => l.trim().replace(/^[-•☐☑]\s*/, "")).filter(Boolean);
    titre = `${type.icone} ${(lignes.find((l) => !/:\s*$/.test(l)) || lignes[0] || t(type.cle)).slice(0, 80)}`;
    sous = t(type.cle);
  }
  const corps = x.sorte === "quart" && (!x.q.rapport || x.q.resume) ? x.texte.split("\n").slice(2).join(" ") : x.texte.split("\n").slice(1).join(" ");
  const apercu = mots.length ? extraitAutour(x.cherche || x.texte, mots, 40, 140) : echapper(corps.replace(/[─]+/g, " ").replace(/\s+/g, " ").slice(0, 140));
  b.innerHTML = `<span class="entete"><b>${x.favori ? "⭐ " : ""}${echapper(titre)}</b><small>${echapper(sous)}</small></span>` +
    (apercu.trim() ? `<span class="apercu-carnet">${apercu}</span>` : "");
  b.onclick = () => (x.sorte === "quart" ? ouvrirQuart(x.id) : ouvrirEditeur(x.id));
  return b;
}

// ---------- Quart passé : lecture seule ----------
let quartOuvert = null;
let urlsQuart = [];
async function ouvrirQuart(id) {
  const q = await db.lireQuart(id);
  if (!q) return;
  quartOuvert = { titre: titreQuart(q), texte: texteQuart(q, await db.listeTaches()) };
  $("#quart-passe-titre").textContent = titreQuart(q);
  $("#quart-passe-texte").textContent = quartOuvert.texte;
  $("#quart-passe-partager").hidden = !navigator.share && !navigator.clipboard;
  // Photos du quart, puis celles de ses tâches (toucher = agrandir).
  urlsQuart.forEach((u) => URL.revokeObjectURL(u));
  urlsQuart = [];
  const siennes = (await db.listeTaches()).filter((x) => x.quartId === q.id);
  const photos = [...await db.photosDe(clePhotos(q.id)), ...(await Promise.all(siennes.map((x) => db.photosDe(x.id)))).flat()];
  $("#quart-passe-photos").replaceChildren(...photos.map((p) => {
    const url = URL.createObjectURL(p.blob);
    urlsQuart.push(url);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vignette";
    b.setAttribute("aria-label", p.description || t("photos.photo"));
    b.innerHTML = `<img src="${url}" alt="">${p.description ? `<small>${echapper(p.description)}</small>` : ""}`;
    b.onclick = () => voirPhoto(url, p.description);
    return b;
  }));
  $("#feuille-quart-passe").hidden = false;
}
async function partagerTexte(titre, texte) {
  try {
    if (navigator.share) await navigator.share({ title: titre, text: texte });
    else { await navigator.clipboard.writeText(texte); toast(t("memoire.copie")); }
  } catch { /* annulé */ }
}
$("#quart-passe-fermer").onclick = () => { $("#feuille-quart-passe").hidden = true; };
$("#quart-passe-partager").onclick = () => quartOuvert && partagerTexte(quartOuvert.titre, quartOuvert.texte);

// ---------- Éditeur de note ----------
async function ouvrirEditeur(id = null) {
  enEdition = id;
  const e = id ? await db.lireEntree(id) : null;
  $("#carnet-date").value = e?.date || aujourdhui();
  $("#carnet-texte").value = e?.texte || "";
  $("#carnet-supprimer").hidden = !id;
  $("#carnet-feuille-titre").textContent = t(id ? "carnet.modifier" : "carnet.nouvelle");
  $("#feuille-carnet").hidden = false;
  $("#carnet-texte").focus();
}
$("#carnet-annuler").onclick = () => { $("#feuille-carnet").hidden = true; };
$("#form-carnet").onsubmit = async (ev) => {
  ev.preventDefault();
  const texte = $("#carnet-texte").value.trim();
  if (!texte) { $("#carnet-texte").focus(); return; }
  const avant = enEdition ? await db.lireEntree(enEdition) : null;
  // Une nouvelle entrée est toujours une note ; une ancienne entrée garde son type.
  await db.sauverEntree({ ...(avant || { cree: Date.now(), type: "note" }), ...(enEdition ? { id: enEdition } : {}),
    date: $("#carnet-date").value || aujourdhui(), texte });
  $("#feuille-carnet").hidden = true;
  toast(t("carnet.enregistre"));
  rendre();
};
$("#carnet-supprimer").onclick = async () => {
  if (!enEdition || !confirm(t("carnet.supprimerConfirm"))) return;
  await db.supprimerEntrees([enEdition]);
  $("#feuille-carnet").hidden = true;
  rendre();
};
// Pas d'ajout de note depuis le Carnet : on y garde les quarts passés et les notes existantes (modifiables).

// Appui long. Note : Modifier · Favori · Partager · Dupliquer · Supprimer. Quart passé : Ouvrir · Favori · Partager.
appuiLongSur($("#carnet-liste"), ".entree-carnet", async (el, x, y) => {
  const id = Number(el.dataset.id);
  if (el.dataset.sorte === "quart") {
    const q = await db.lireQuart(id);
    if (!q) return;
    menuContextuel([
      ["📖", t("commun.ouvrir"), () => ouvrirQuart(id)],
      [q.favori ? "☆" : "⭐", t(q.favori ? "appui.retirerFavoris" : "appui.ajouterFavoris"), async () => { await db.sauverQuart({ ...q, favori: !q.favori }); rendre(); }],
      ["📤", t("commun.partager"), async () => partagerTexte(titreQuart(q), texteQuart(q, await db.listeTaches()))],
    ], x, y);
    return;
  }
  const e = await db.lireEntree(id);
  if (!e) return;
  const actions = [
    ["✎", t("appui.modifier"), () => ouvrirEditeur(id)],
    [e.favori ? "☆" : "⭐", t(e.favori ? "appui.retirerFavoris" : "appui.ajouterFavoris"), async () => { await db.sauverEntree({ ...e, favori: !e.favori }); rendre(); }],
  ];
  if (navigator.share) actions.push(["📤", t("commun.partager"), () => navigator.share({ text: `${dateLisible(e.date)}\n\n${e.texte}` }).catch(() => {})]);
  actions.push(["🗑", t("commun.supprimer"), async () => {
    if (!confirm(t("carnet.supprimerConfirm"))) return;
    await db.supprimerEntrees([id]);
    rendre();
  }, true]);
  menuContextuel(actions, x, y);
});

// Onglets et recherche par mot clé (pendant la frappe, accents et majuscules ignorés).
let dernierOnglet = "quarts"; // l'onglet de contenu où relancer une recherche de l'historique
for (const b of document.querySelectorAll("#onglets-carnet [role=tab]")) b.onclick = () => {
  onglet = b.dataset.onglet;
  if (onglet !== "historique") dernierOnglet = onglet;
  rendre();
};

// Grille ou liste (mémorisé).
const enGrille = () => lireLocal("carnet-affichage", "liste") === "grille";
$("#carnet-affichage").onclick = () => { ecrireLocal("carnet-affichage", enGrille() ? "liste" : "grille"); rendre(); };

// Onglet 🕘 Historique : les recherches faites dans le carnet (toucher = relancer ; appui long = oublier).
function rendreHistorique(zone, motifs) {
  zone.replaceChildren(...historique.liste().filter((h) => h.ou === "carnet" && motifs.every((re) => re.test(h.q))).map((h) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fiche ligne-historique";
    b.dataset.q = h.q;
    b.innerHTML = `<span class="entete"><b>🔎 ${echapper(h.q)}</b><small>${echapper(new Date(h.quand).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</small></span>`;
    b.onclick = () => { $("#carnet-recherche").value = h.q; onglet = dernierOnglet; rendre(); };
    return b;
  }));
}
appuiLongSur($("#carnet-liste"), ".ligne-historique", (el, x, y) => {
  menuContextuel([
    ["🗑", t("recherche.oublier"), () => { historique.retirer(el.dataset.q, "carnet"); rendre(); }, true],
    ["🧹", t("recherche.effacerHistorique"), () => {
      if (!confirm(t("recherche.effacerConfirm"))) return;
      for (const h of historique.liste().filter((z) => z.ou === "carnet")) historique.retirer(h.q, "carnet");
      rendre();
    }, true],
  ], x, y);
});
let pause = null;
$("#carnet-recherche").addEventListener("input", () => { clearTimeout(pause); pause = setTimeout(rendre, 250); });
$("#carnet-recherche").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); const q = e.target.value.trim(); if (q) historique.ajouter(q, "carnet"); e.target.blur(); rendre(); }
});

// ---------- Sauvegarde (export / import), pour un nouveau téléphone : notes ET quarts passés ----------
export async function exporter() {
  // Les quarts passés partent avec leur texte (rapport ou résumé) ; les photos restent sur le téléphone.
  const quarts = (await quartsPasses()).map(({ q, texte }) => { const { id, ...sansId } = q; return { ...sansId, texte }; });
  const donnees = JSON.stringify({ format: "carnet-st", version: 2, exporte: new Date().toISOString(), entrees: await db.listeEntrees(), quarts }, null, 1);
  const fichier = new File([donnees], `carnet-${aujourdhui()}.json`, { type: "application/json" });
  if (navigator.canShare?.({ files: [fichier] })) navigator.share({ files: [fichier] }).catch(() => {});
  else { const a = document.createElement("a"); a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click(); }
}
export async function importer(fichier) {
  const d = JSON.parse(await fichier.text());
  if (d.format !== "carnet-st" || !Array.isArray(d.entrees)) throw new Error(t("carnet.pasSauvegarde"));
  // Pas de doublon : une entrée identique (même jour, même type, même texte) n'est pas réimportée.
  const existantes = new Set((await db.listeEntrees()).map((e) => `${e.date}|${e.type}|${e.texte}`));
  let n = 0;
  for (const e of d.entrees) {
    if (!e?.texte || existantes.has(`${e.date}|${e.type}|${e.texte}`)) continue;
    const { id, ...sansId } = e;
    await db.sauverEntree({ ...sansId, cree: e.cree || Date.now() });
    n++;
  }
  // Quarts passés (sauvegarde version 2) : un quart déjà présent (même début) n'est pas réimporté.
  const debuts = new Set((await db.listeQuarts()).map((q) => q.debut));
  for (const q of Array.isArray(d.quarts) ? d.quarts : []) {
    if (!q?.debut || !q.fin || debuts.has(q.debut)) continue;
    // Le texte suffit : ses tâches ne sont pas recréées (pas de vieilles alarmes de WO sur le nouveau téléphone).
    const { texte, id, ...reste } = q;
    await db.sauverQuart({ ...reste, rapport: reste.rapport || texte || "", resume: !reste.rapport });
    n++;
  }
  rendre();
  return n;
}

// ---------- Migration unique : l'ancienne Mémoire devient des notes de dépannage ----------
export async function migrerMemoire() {
  if (localStorage.getItem("carnet-memoire-migree")) return;
  try {
    const suivis = (await db.listeSuivis()).filter((s) => s.statut === "resolu" && s.solution);
    for (const s of suivis) {
      const lignes = [s.equipement ? `${s.equipement} — ${s.question}` : s.question,
        s.wo ? `WO ${s.wo}` : "", s.cause ? `${t("fiche.cause")} : ${s.cause}` : "", `${t("fiche.solution")} : ${s.solution}`];
      await db.sauverEntree({ type: "note", date: s.date, cree: s.cree || Date.now(), texte: lignes.filter(Boolean).join("\n") });
    }
    localStorage.setItem("carnet-memoire-migree", "1");
  } catch (err) { console.error("Migration de la Mémoire", err); }
}

window.addEventListener("langue", () => rendre());
