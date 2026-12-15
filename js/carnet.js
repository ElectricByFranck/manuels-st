// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Carnet personnel : tâches du superviseur, rapports de fin de quart, notes de dépannage.
// RESTE SUR LE TÉLÉPHONE : jamais envoyé à l'agent IA ni ailleurs (sauf si tu partages / exportes toi-même).
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, echapper, toast, menuContextuel, appuiLongSur, motsDe, motifsDe, extraitAutour, historique, brancherHistorique } from "./interface.js";

export const TYPES = {
  taches: { icone: "📋", cle: "carnet.type.taches" },
  rapport: { icone: "🌙", cle: "carnet.type.rapport" },
  note: { icone: "🔧", cle: "carnet.type.note" },
};
let filtreType = "tout";
let enEdition = null; // id de l'entrée ouverte (null = nouvelle)

const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dateLisible = (jour) => new Date(`${jour}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// ---------- Liste ----------
export async function rendre() {
  const saisie = $("#carnet-recherche").value.trim();
  const mots = saisie ? motsDe(saisie) : [];
  const motifs = motifsDe(mots);
  const toutes = await db.listeEntrees();
  const entrees = toutes.filter((e) => (filtreType === "tout" || e.type === filtreType) && motifs.every((re) => re.test(e.texte)));
  for (const b of document.querySelectorAll("#carnet-filtres button")) b.setAttribute("aria-pressed", String(b.dataset.type === filtreType));
  const zone = $("#carnet-liste");
  if (!entrees.length) {
    zone.innerHTML = `<p class="aide">${echapper(t(toutes.length ? "carnet.aucunResultat" : "carnet.vide"))}</p>`;
    return;
  }
  // Groupées par jour, du plus récent au plus ancien.
  const parJour = new Map();
  for (const e of entrees) { if (!parJour.has(e.date)) parJour.set(e.date, []); parJour.get(e.date).push(e); }
  zone.replaceChildren(...[...parJour].flatMap(([jour, liste]) => {
    const titre = document.createElement("h3");
    titre.className = "titre-section";
    titre.textContent = jour === aujourdhui() ? t("carnet.aujourdhui") : dateLisible(jour);
    return [titre, ...liste.map((e) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fiche entree-carnet";
      b.dataset.id = e.id;
      const type = TYPES[e.type] || TYPES.note;
      // Titre : la première vraie ligne de contenu (pas un en-tête de modèle « Travaux réalisés : », ni une puce vide).
      const lignes = e.texte.split("\n").map((l) => l.trim().replace(/^[-•☐☑]\s*/, "")).filter(Boolean);
      const premiere = lignes.find((l) => !/:\s*$/.test(l)) || lignes[0] || t(type.cle);
      const apercu = mots.length ? extraitAutour(e.texte, mots, 40, 140) : echapper(e.texte.split("\n").slice(1).join(" ").slice(0, 140));
      b.innerHTML = `<span class="entete"><b>${type.icone} ${echapper(premiere.slice(0, 80))}</b><small>${echapper(t(type.cle))}</small></span>` +
        (apercu.trim() ? `<span class="apercu-carnet">${apercu}</span>` : "");
      b.onclick = () => ouvrirEditeur(e.id);
      return b;
    })];
  }));
}

// ---------- Éditeur ----------
async function ouvrirEditeur(id = null, type = filtreType !== "tout" ? filtreType : "taches") {
  enEdition = id;
  const e = id ? await db.lireEntree(id) : null;
  $("#carnet-type").value = e?.type || type;
  $("#carnet-date").value = e?.date || aujourdhui();
  $("#carnet-texte").value = e?.texte || "";
  $("#carnet-supprimer").hidden = !id;
  $("#carnet-feuille-titre").textContent = t(id ? "carnet.modifier" : "carnet.nouvelle");
  majModele();
  $("#feuille-carnet").hidden = false;
  $("#carnet-texte").focus();
}
function majModele() {
  // Bouton « Insérer le modèle » pour le rapport de fin de quart et la liste de tâches.
  $("#carnet-modele").hidden = !["rapport", "taches"].includes($("#carnet-type").value);
}
$("#carnet-type").onchange = majModele;
$("#carnet-modele").onclick = () => {
  const zone = $("#carnet-texte");
  const modele = t($("#carnet-type").value === "rapport" ? "carnet.modeleRapport" : "carnet.modeleTaches");
  zone.value = zone.value.trim() ? `${zone.value.trimEnd()}\n\n${modele}` : modele;
  zone.focus();
};
$("#carnet-annuler").onclick = () => { $("#feuille-carnet").hidden = true; };
$("#form-carnet").onsubmit = async (ev) => {
  ev.preventDefault();
  const texte = $("#carnet-texte").value.trim();
  if (!texte) { $("#carnet-texte").focus(); return; }
  const avant = enEdition ? await db.lireEntree(enEdition) : null;
  await db.sauverEntree({ ...(avant || { cree: Date.now() }), ...(enEdition ? { id: enEdition } : {}),
    type: $("#carnet-type").value, date: $("#carnet-date").value || aujourdhui(), texte });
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
$("#carnet-ajouter").onclick = () => ouvrirEditeur();

// Appui long sur une entrée : Modifier · Partager · Dupliquer · Supprimer.
appuiLongSur($("#carnet-liste"), ".entree-carnet", async (el, x, y) => {
  const id = Number(el.dataset.id);
  const e = await db.lireEntree(id);
  if (!e) return;
  const actions = [["✎", t("appui.modifier"), () => ouvrirEditeur(id)]];
  if (navigator.share) actions.push(["📤", t("commun.partager"), () => navigator.share({ text: `${dateLisible(e.date)}\n\n${e.texte}` }).catch(() => {})]);
  actions.push(["⧉", t("carnet.dupliquer"), async () => {
    await db.sauverEntree({ type: e.type, date: aujourdhui(), texte: e.texte, cree: Date.now() });
    rendre();
  }]);
  actions.push(["🗑", t("commun.supprimer"), async () => {
    if (!confirm(t("carnet.supprimerConfirm"))) return;
    await db.supprimerEntrees([id]);
    rendre();
  }, true]);
  menuContextuel(actions, x, y);
});

// Filtres par type et recherche par mot clé (pendant la frappe, accents et majuscules ignorés).
for (const b of document.querySelectorAll("#carnet-filtres button")) b.onclick = () => { filtreType = b.dataset.type; rendre(); };
let pause = null;
$("#carnet-recherche").addEventListener("input", () => { clearTimeout(pause); pause = setTimeout(rendre, 250); });
$("#carnet-recherche").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); const q = e.target.value.trim(); if (q) historique.ajouter(q, "carnet"); e.target.blur(); rendre(); }
});
brancherHistorique($("#carnet-recherche"), $("#carnet-historique"), rendre, (h) => h.ou === "carnet");

// ---------- Sauvegarde (export / import), pour un nouveau téléphone ----------
export async function exporter() {
  const donnees = JSON.stringify({ format: "carnet-st", version: 1, exporte: new Date().toISOString(), entrees: await db.listeEntrees() }, null, 1);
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
