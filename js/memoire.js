// Mémoire : l'historique des problèmes traités avec l'agent et TES résolutions.
// Chaque problème a une référence (le n° de work order, sinon un identifiant automatique), sa date et son
// heure d'ouverture et de résolution, et la conversation qui l'a réglé.
// Une résolution (équipement + problème + cause + ce qui a marché) devient une « page » du pseudo-manuel
// « Mes résolutions » : la recherche (mots + sens) la retrouve comme un passage de manuel, et l'agent s'en
// sert en priorité la fois suivante. Tout reste sur le téléphone ; seule une résolution qui concerne ta
// question est envoyée à l'agent en ligne (sans le n° de work order ni la conversation).
import * as db from "./db.js";
import * as recherche from "./recherche.js";
import * as sens from "./sens.js";

export const RESOLUTIONS = "Mes résolutions";
const $ = (s) => document.querySelector(s);
const aujourdhui = () => new Date().toLocaleDateString("en-CA"); // AAAA-MM-JJ, heure locale
const dateLisible = (d) => new Date(`${d}T12:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" });
const heure = (t) => new Date(t).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
const dateHeure = (t) => `${new Date(t).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" })} à ${heure(t)}`;

/** Référence d'un problème : le work order, sinon son identifiant automatique (ID-AAAAMMJJ-HHMMSS, fixé à la création). */
export const reference = (s) => (s.wo ? `WO ${s.wo}` : s.ident || `ID-${s.date.replaceAll("-", "")}-${s.id}`);
const nouvelIdent = (t) => { const d = new Date(t), z = (n) => String(n).padStart(2, "0");
  return `ID-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; };

/** Texte d'une résolution tel que la recherche et l'agent le voient (sans n° de WO ni conversation). */
export function texteResolution(s) {
  return `RÉSOLUTION DU TECHNICIEN (${dateLisible(s.date)}). Équipement : ${s.equipement || "non précisé"}. ` +
    `Problème : ${s.question}.` + (s.cause ? ` Cause : ${s.cause}.` : "") + ` Ce qui a réglé le problème : ${s.solution}`;
}

/** Un problème traité par l'agent : enregistré « ouvert » avec sa date et son heure. */
/**
 * 💾 Sauvegarder une réponse de l'agent dans la Mémoire (appui long sur la réponse).
 * Enregistrée comme résolution : l'agent s'en sert pour les problèmes semblables.
 * Le n° de work order, la cause, etc. se complètent ensuite dans l'onglet Mémoire.
 */
export async function enregistrerReponse({ question, reponse, equipement, convId, date }) {
  const cree = date || Date.now();
  const texte = String(reponse).replace(/\s?\[\d+\]/g, "").trim();
  const id = await db.sauverSuivi({ date: aujourdhui(), cree, ident: nouvelIdent(cree), question, equipement: equipement || "",
    convId: convId || "", statut: "resolu", resolu: Date.now(), wo: "", cause: "", solution: texte.slice(0, 3000),
    echanges: [{ heure: cree, question, reponse: texte.slice(0, 2000) }] });
  await reindexer();
  return db.lireSuivi(id);
}

export async function nouveauSuivi({ question, equipement, convId }) {
  const cree = Date.now();
  return db.sauverSuivi({ date: aujourdhui(), cree, ident: nouvelIdent(cree), question, equipement: equipement || "", convId: convId || "",
    statut: "ouvert", wo: "", cause: "", solution: "" });
}

// ---------- Questions de complément, après « ✅ Oui » ----------
export const QUESTIONS = {
  fr: {
    wo: "Super 👍 Pour ma mémoire : c'était pour quel work order ? (le numéro, ou « aucun »)",
    equipement: "Sur quel équipement exactement ? (ex. Hellfire 400 du PN Walkley)",
    cause: "Quelle était la cause ? (ou « je ne sais pas »)",
    solution: "Et qu'est-ce qui a réglé le problème ? (ce que tu as fait, en une ou deux phrases — seulement du technique)",
  },
  en: {
    wo: "Great 👍 For my memory: which work order was it? (the number, or \"none\")",
    equipement: "Which equipment exactly? (e.g. Hellfire 400 at Walkley crossing)",
    cause: "What was the cause? (or \"don't know\")",
    solution: "And what fixed the problem? (what you did, in one or two sentences — technical facts only)",
  },
};
const ORDRE = ["wo", "equipement", "cause", "solution"];
const RIEN = /^(aucun|aucune|non|pas de|pas d'|none|no|n\/a|-|rien|je (ne )?sais pas|sais pas|inconnu|inconnue|don'?t know|unknown|nothing)\b/i;

/** Conversation liée au problème, avec l'heure de chaque échange (gardée dans l'historique). */
function transcrire(conversation, depuis) {
  return (conversation?.affichage || [])
    .filter((a) => (a.reponse?.date || 0) >= depuis - 5 * 60e3)
    .map((a) => ({ heure: a.reponse.date, question: a.question, reponse: String(a.reponse.texte || "").slice(0, 2000) }));
}

/**
 * Enregistre la réponse à une question de complément et renvoie la suivante :
 * { etape: prochaine étape ou null si terminé, texte: ce que l'agent dit ensuite }
 */
export async function completer(attente, reponse, conversation, langue = "fr") {
  const Q = QUESTIONS[langue] || QUESTIONS.fr;
  const s = await db.lireSuivi(attente.id);
  if (!s) return { etape: null, texte: langue === "en" ? "I couldn't find that problem in the memory." : "Je n'ai pas retrouvé ce problème dans la mémoire." };
  const r = reponse.trim();
  const rien = RIEN.test(r);
  if (attente.etape === "wo") s.wo = rien ? "" : r.replace(/^(wo|work\s*order)\s*[:#n°.]*\s*/i, "").slice(0, 40);
  if (attente.etape === "equipement") s.equipement = r.slice(0, 120);
  if (attente.etape === "cause") s.cause = rien ? "" : r.slice(0, 600);
  if (attente.etape === "solution") {
    s.solution = r.slice(0, 1500);
    s.statut = "resolu";
    s.resolu = Date.now();
    s.echanges = transcrire(conversation, s.cree);
  }
  await db.sauverSuivi(s);
  let i = ORDRE.indexOf(attente.etape) + 1;
  if (ORDRE[i] === "equipement" && s.equipement) i++;
  if (i < ORDRE.length) return { etape: ORDRE[i], texte: Q[ORDRE[i]] };
  await reindexer();
  return { etape: null,
    texte: langue === "en"
      ? `📌 Saved as ${reference(s)}${s.equipement ? ` (${s.equipement})` : ""}, ${dateHeure(s.resolu)}. Next time a similar problem comes up, I'll use it.\nYou can review or edit it in Mémoire.`
      : `📌 Enregistré sous ${reference(s)}${s.equipement ? ` (${s.equipement})` : ""}, le ${dateHeure(s.resolu)}. ` +
        "La prochaine fois qu'un problème pareil arrive, je m'en servirai.\nTu peux le relire ou le corriger dans l'onglet Mémoire." };
}

/** Modification depuis la fiche (onglet Mémoire). */
export async function modifier(id, champs) {
  const s = await db.lireSuivi(id);
  if (!s) return null;
  Object.assign(s, champs);
  const resolu = !!s.solution.trim();
  if (resolu && s.statut !== "resolu") s.resolu = Date.now();
  s.statut = resolu ? "resolu" : "ouvert";
  await db.sauverSuivi(s);
  await reindexer();
  return s;
}

export async function supprimer(id) {
  await db.supprimerSuivi(id);
  await reindexer();
}
/** Supprime plusieurs fiches d'un coup (une seule remise à jour de la recherche). */
export async function supprimerPlusieurs(ids) {
  for (const id of ids) await db.supprimerSuivi(id);
  await reindexer();
}

/** Remet « Mes résolutions » à jour dans la recherche par mots et par le sens. */
export async function reindexer() {
  const resolues = (await db.listeSuivis()).filter((s) => s.statut === "resolu" && s.solution);
  const pages = resolues.map((s) => ({ page: s.id, texte: texteResolution(s) }));
  await db.remplacerPages(RESOLUTIONS, pages);
  recherche.retirerManuel(RESOLUTIONS);
  recherche.ajouterPages(pages.map((p) => ({ ...p, manuel: RESOLUTIONS, id: `${RESOLUTIONS}#${p.page}` })));
  // Recherche par le sens : seulement si elle est activée (sinon la recherche par mots suffit).
  if (await sens.actif()) {
    try { await sens.indexerManuel(RESOLUTIONS, pages); } catch (e) { console.warn("Résolutions : sens indisponible", e); }
  }
}

// ---------- Rapport du jour ----------
export async function rapport(date = aujourdhui()) {
  const du = (await db.listeSuivis()).filter((s) => s.date === date).reverse();
  if (!du.length) return `Rapport du ${dateLisible(date)}\n\nAucun problème traité ce jour-là.`;
  const resolus = du.filter((s) => s.statut === "resolu").length;
  return `Rapport du ${dateLisible(date)}\nProblèmes traités : ${du.length} (${resolus} résolu${resolus > 1 ? "s" : ""})\n\n` +
    du.map((s, i) => `${i + 1}. ${reference(s)} — ${s.statut === "resolu" ? `Résolu à ${heure(s.resolu)}` : "En cours"}` +
      `\n   Ouvert à ${heure(s.cree)}${s.equipement ? ` · ${s.equipement}` : ""}\n   Problème : ${s.question}` +
      (s.cause ? `\n   Cause : ${s.cause}` : "") + (s.solution ? `\n   Solution : ${s.solution}` : "")).join("\n\n");
}

// ---------- Écran Mémoire ----------
function echapper(t) {
  return String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}
let options = { ouvrirConversation: () => {}, conversation: () => null };
// Mode « Sélectionner » : fiches cochées à supprimer (null = mode normal).
let selection = null;

export async function rendreMemoire() {
  const tous = await db.listeSuivis();
  const resolues = tous.filter((s) => s.statut === "resolu");
  const ouvertsTous = tous.filter((s) => s.statut === "ouvert");
  const ouverts = ouvertsTous.filter((s) => Date.now() - s.cree < 14 * 864e5);
  const carte = (s) => {
    const b = document.createElement("button");
    const coche = selection?.has(s.id);
    b.className = "fiche" + (selection ? " en-selection" : "") + (coche ? " choisi" : "");
    b.innerHTML = (selection ? `<span class="coche${coche ? " cochee" : ""}">${coche ? "✓" : ""}</span>` : "") +
      `<span class="corps"><span class="entete"><b>${echapper(reference(s))}</b><small>${echapper(dateHeure(s.statut === "resolu" ? s.resolu : s.cree))}</small></span>` +
      (s.equipement ? `<small>${echapper(s.equipement)}</small>` : "") + `<span>${echapper(s.question)}</span>` +
      (s.solution ? `<small class="solution">✅ ${echapper(s.solution)}</small>` : "") + "</span>";
    b.onclick = () => {
      if (!selection) return ouvrirFiche(s.id);
      if (selection.has(s.id)) selection.delete(s.id); else selection.add(s.id);
      rendreMemoire();
    };
    return b;
  };
  $("#liste-ouverts").replaceChildren(...ouverts.map(carte));
  $("#titre-ouverts").hidden = !ouverts.length;
  const zoneR = $("#liste-resolutions");
  zoneR.replaceChildren(...resolues.map(carte));
  if (!resolues.length) zoneR.innerHTML = '<p class="aide">Aucune résolution pour l\'instant. Pour garder une réponse utile : appui long sur la réponse de l\'agent › 💾 Sauvegarder dans la Mémoire.</p>';
  // Outils de tri : Sélectionner / Supprimer (n) / Effacer les « en cours » (même les anciens, masqués après 14 jours).
  $("#outils-memoire").hidden = !tous.length;
  $("#memoire-selectionner").textContent = selection ? "Annuler" : "Sélectionner";
  $("#memoire-supprimer-choix").hidden = !selection;
  $("#memoire-supprimer-choix").disabled = !selection?.size;
  $("#memoire-supprimer-choix").textContent = `Supprimer (${selection?.size || 0})`;
  $("#memoire-effacer-encours").hidden = !!selection || !ouvertsTous.length;
  $("#memoire-effacer-encours").textContent = `Effacer les « en cours » (${ouvertsTous.length})`;
}

async function ouvrirFiche(id) {
  const s = await db.lireSuivi(id);
  if (!s) return;
  const f = $("#form-resolution");
  f.dataset.id = id;
  for (const champ of ["wo", "equipement", "question", "cause", "solution"]) f.elements[champ].value = s[champ] || "";
  $("#resolution-titre").textContent = reference(s);
  $("#resolution-dates").textContent = `Ouvert le ${dateHeure(s.cree)}` + (s.resolu && s.statut === "resolu" ? ` · Résolu le ${dateHeure(s.resolu)}` : " · En cours");
  // Conversation gardée avec le problème (heure de chaque échange)
  const echanges = s.echanges?.length ? s.echanges : [];
  $("#resolution-conversation").hidden = !echanges.length;
  $("#resolution-echanges").innerHTML = echanges.map((e) =>
    `<p><small>${heure(e.heure)}</small><b>${echapper(e.question)}</b>${echapper(e.reponse)}</p>`).join("");
  $("#resolution-ouvrir-conv").hidden = !(s.convId && options.conversation(s.convId));
  $("#resolution-ouvrir-conv").onclick = () => { $("#resolution-feuille").hidden = true; options.ouvrirConversation(s.convId); };
  $("#resolution-feuille").hidden = false;
}
/** Ouvre une résolution depuis les « Sources » d'une réponse. */
export const ouvrirResolution = (id) => ouvrirFiche(Number(id));

export function initMemoire(opts = {}) {
  options = { ...options, ...opts };
  const f = $("#form-resolution");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const champs = {};
    for (const champ of ["wo", "equipement", "question", "cause", "solution"]) champs[champ] = f.elements[champ].value.trim();
    await modifier(Number(f.dataset.id), champs);
    $("#resolution-feuille").hidden = true;
    rendreMemoire();
  };
  $("#resolution-annuler").onclick = () => ($("#resolution-feuille").hidden = true);

  // Tri de la Mémoire : ne garder que l'important.
  $("#memoire-selectionner").onclick = () => { selection = selection ? null : new Set(); rendreMemoire(); };
  $("#memoire-supprimer-choix").onclick = async () => {
    if (!selection?.size) return;
    if (!confirm(`Supprimer ${selection.size} fiche(s) de la Mémoire (problème, solution et historique) ? C'est définitif.`)) return;
    await supprimerPlusieurs([...selection]);
    selection = null;
    rendreMemoire();
  };
  $("#memoire-effacer-encours").onclick = async () => {
    const ouverts = (await db.listeSuivis()).filter((s) => s.statut === "ouvert");
    if (!ouverts.length) return;
    if (!confirm(`Effacer les ${ouverts.length} problème(s) jamais résolus ? Tes résolutions (✅) sont gardées. C'est définitif.`)) return;
    await supprimerPlusieurs(ouverts.map((s) => s.id));
    rendreMemoire();
  };
  $("#resolution-supprimer").onclick = async () => {
    if (!confirm("Supprimer ce problème, sa résolution et son historique ?")) return;
    await supprimer(Number(f.dataset.id));
    $("#resolution-feuille").hidden = true;
    rendreMemoire();
  };

  // Rapport du jour
  $("#ouvrir-rapport-jour").onclick = async () => {
    $("#rapport-date").value = aujourdhui();
    $("#rapport-texte").textContent = await rapport();
    $("#rapport-feuille").hidden = false;
  };
  $("#rapport-date").onchange = async (e) => ($("#rapport-texte").textContent = await rapport(e.target.value || aujourdhui()));
  $("#rapport-fermer").onclick = () => ($("#rapport-feuille").hidden = true);
  $("#rapport-copier").onclick = async () => {
    await navigator.clipboard?.writeText($("#rapport-texte").textContent).catch(() => {});
    $("#rapport-copier").textContent = "✓ Copié";
    setTimeout(() => ($("#rapport-copier").textContent = "Copier"), 1500);
  };
  $("#rapport-partager").onclick = () => {
    const text = $("#rapport-texte").textContent;
    if (navigator.share) navigator.share({ title: "Rapport du jour", text }).catch(() => {});
    else navigator.clipboard?.writeText(text);
  };

  // Sauvegarde de l'historique (changement de téléphone) : tout, avec dates, heures et conversations
  $("#exporter-memoire").onclick = async () => {
    const donnees = JSON.stringify({ format: "memoire-st", version: 1, exporte: new Date().toISOString(), suivis: await db.listeSuivis() }, null, 1);
    const fichier = new File([donnees], `memoire-st-${aujourdhui()}.json`, { type: "application/json" });
    if (navigator.canShare?.({ files: [fichier] })) navigator.share({ files: [fichier] }).catch(() => {});
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click(); }
  };
  $("#importer-memoire").onchange = async (e) => {
    const fichier = e.target.files[0];
    e.target.value = "";
    if (!fichier) return;
    try {
      const d = JSON.parse(await fichier.text());
      if (d.format !== "memoire-st") throw new Error("Ce n'est pas une sauvegarde de la mémoire.");
      const existants = new Set((await db.listeSuivis()).map((s) => `${s.cree}|${s.question}`));
      let n = 0;
      for (const { id, ...s } of d.suivis || []) {
        if (existants.has(`${s.cree}|${s.question}`)) continue;
        await db.sauverSuivi(s);
        n++;
      }
      await reindexer();
      rendreMemoire();
      alert(`✓ ${n} problème(s) ajouté(s).`);
    } catch (err) {
      alert(`✗ ${err.message}`);
    }
  };
}
