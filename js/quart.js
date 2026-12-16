// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Le quart, comme une vraie journée de travail :
//   ▶ Commencer un quart → choisir la checklist du quart (rien n'est coché à ce moment-là) ;
//   pendant le quart, une seule page → tâches (avec ou sans WO associé, ajoutées à tout moment), notes spéciales,
//   photos, personnes impliquées, checklist prévue, note du quart (ce qui était bien / pas bien) ;
//   🏁 Terminer le quart → avertissement s'il reste des tâches en attente, cocher la checklist, rapport (optionnel). Le quart terminé, avec son rapport, est rangé dans Carnet › Quarts passés.
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, echapper, lireLocal, ecrireLocal, menuContextuel, appuiLongSur } from "./interface.js";

let cache;          // undefined = pas encore lu ; null = aucun quart en cours ; sinon le quart en cours
let enCours = null; // un seul chargement à la fois (deux appels simultanés ne créent rien en double)

/** Le quart en cours, ou null si aucun quart n'est commencé. */
export function quartOuvert() {
  if (cache !== undefined) return Promise.resolve(cache);
  enCours ??= (async () => {
    const [ouverts, taches] = await Promise.all([db.listeQuarts().then((l) => l.filter((q) => !q.fin)), db.listeTaches()]);
    // Réparation : un seul quart peut être en cours (le plus récent). Les anciennes versions ouvraient aussi
    // un quart tout seul au démarrage : s'il est resté vide, il est simplement fermé (et n'apparaît nulle part).
    const vide = (q) => !q.v && !q.observations?.length && !q.note && !q.rapport && !taches.some((x) => x.quartId === q.id);
    for (const q of ouverts.slice(1)) await db.sauverQuart({ ...q, fin: q.debut });
    if (ouverts[0] && vide(ouverts[0])) { await db.sauverQuart({ ...ouverts[0], fin: ouverts[0].debut }); ouverts.shift(); }
    cache = ouverts[0] || null;
    return cache;
  })().finally(() => { enCours = null; });
  return enCours;
}
async function sauver(modif) {
  const q = await quartOuvert();
  if (!q) return null;
  cache = { ...q, ...modif };
  await db.sauverQuart(cache);
  return cache;
}
/** Enregistre une modification du quart en cours (photos, personnes… depuis la page du quart). */
export const sauverQuart = (modif) => sauver(modif);
/** Commence un quart avec les éléments de checklist choisis (aucun n'est coché). */
async function commencerQuart(prevue) {
  const q = { v: 2, debut: Date.now(), checklistPrevue: prevue, checklist: {}, observations: [], aime: [], pasAime: [] };
  q.id = await db.sauverQuart(q);
  cache = q;
  ecrireLocal("checklist-derniere", prevue); // proposé par défaut au prochain quart
  return q;
}
/** Termine le quart en cours (avec le rapport choisi, ou sans). */
export async function terminerQuart(modif) {
  const q = await quartOuvert();
  if (!q) return;
  await db.sauverQuart({ ...q, ...modif, fin: Date.now() });
  cache = null;
}
export const debutQuart = (q) => new Date(q.debut).toLocaleString(locale(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const annoncer = () => window.dispatchEvent(new CustomEvent("quart"));

// ---------- ☑ Checklist : éléments prédéfinis (modifiables), choisis au début, cochés à la fin ----------
const ELEMENTS_DEFAUT = ["stepBack", "courriels", "wo", "instructions", "quartPrecedent", "misesAJour", "documente", "depannage",
  "woOuverts", "rapportGenere", "rapportRelu", "rapportEnvoye"];
/** Éléments prédéfinis : [{id, texte}] ; texte vide = texte par défaut traduit (suit la langue). */
export function elements() {
  return lireLocal("checklist-elements", null) || ELEMENTS_DEFAUT.map((id) => ({ id, texte: "" }));
}
export const texteDe = (el) => el.texte || t(`checklist.${el.id}`);
const sauverElements = (l) => ecrireLocal("checklist-elements", l);
/** Les éléments choisis pour ce quart (un ancien quart sans choix : tous). */
export const prevuesDe = (q) => elements().filter((el) => (q.checklistPrevue ?? elements().map((e) => e.id)).includes(el.id));
/** Lignes « ✓ / ✗ » de la checklist d'un quart (rapport, carnet). */
export const lignesChecklist = (q) => prevuesDe(q).map((el) => `${q.checklist?.[el.id] ? "✓" : "✗"} ${texteDe(el)}`);

/** Pendant le quart : la liste prévue, sans cases (elle se coche à la fin). */
export async function rendreChecklistPrevue() {
  const q = await quartOuvert();
  if (!q) return;
  $("#checklist-prevue").replaceChildren(...prevuesDe(q).map((el) => {
    const li = document.createElement("li");
    li.className = "element-prevu";
    li.innerHTML = `<span class="puce-prevue" aria-hidden="true">○</span><span>${echapper(texteDe(el))}</span>`;
    return li;
  }));
  $("#checklist-prevue").hidden = !prevuesDe(q).length;
  $("#resume-checklist").textContent = t("checklist.nElements", { n: String(prevuesDe(q).length) });
}

// Choix des éléments (au début du quart, ou pour modifier pendant le quart).
let choix = new Set(), modeChoix = "debut";
function rendreChoix() {
  $("#checklist-choix").replaceChildren(...elements().map((el) => {
    const li = document.createElement("li");
    li.dataset.id = el.id;
    const pris = choix.has(el.id);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "element-checklist" + (pris ? " choisi" : "");
    b.setAttribute("role", "checkbox");
    b.setAttribute("aria-checked", String(pris));
    b.innerHTML = `<span class="case" aria-hidden="true">${pris ? "＋" : ""}</span><span class="texte">${echapper(texteDe(el))}</span>`;
    b.onclick = () => { if (choix.has(el.id)) choix.delete(el.id); else choix.add(el.id); rendreChoix(); };
    li.append(b);
    return li;
  }));
}
async function ouvrirChoix(mode) {
  modeChoix = mode;
  const q = mode === "modifier" ? await quartOuvert() : null;
  const tous = elements().map((e) => e.id);
  choix = new Set(q ? prevuesDe(q).map((e) => e.id) : lireLocal("checklist-derniere", tous));
  $("#checklist-valider").textContent = t(mode === "debut" ? "quart.commencerCourt" : "commun.enregistrer");
  rendreChoix();
  $("#feuille-checklist").hidden = false;
}
$("#quart-commencer").onclick = () => ouvrirChoix("debut");
$("#checklist-modifier").onclick = () => ouvrirChoix("modifier");
$("#checklist-annuler").onclick = () => { $("#feuille-checklist").hidden = true; };
$("#checklist-tous").onclick = () => { choix = new Set(elements().map((e) => e.id)); rendreChoix(); };
$("#checklist-aucun").onclick = () => { choix = new Set(); rendreChoix(); };
$("#checklist-valider").onclick = async () => {
  const prevue = elements().map((e) => e.id).filter((id) => choix.has(id));
  if (modeChoix === "debut") await commencerQuart(prevue);
  else {
    const q = await quartOuvert();
    const coches = Object.fromEntries(Object.entries(q.checklist || {}).filter(([id]) => prevue.includes(id)));
    await sauver({ checklistPrevue: prevue, checklist: coches });
    ecrireLocal("checklist-derniere", prevue);
  }
  $("#feuille-checklist").hidden = true;
  annoncer();
};
// Appui long sur un élément prédéfini : modifier · monter · descendre · supprimer.
appuiLongSur($("#checklist-choix"), "li[data-id]", (li, x, y) => {
  const liste = elements();
  const i = liste.findIndex((el) => el.id === li.dataset.id);
  if (i < 0) return;
  const deplacer = (d) => () => { const l = [...liste]; [l[i], l[i + d]] = [l[i + d], l[i]]; sauverElements(l); rendreChoix(); };
  const actions = [["✎", t("appui.modifier"), () => {
    const texte = prompt(t("checklist.modifierPrompt"), texteDe(liste[i]));
    if (!texte?.trim()) return;
    liste[i] = { ...liste[i], texte: texte.trim() };
    sauverElements(liste);
    rendreChoix();
  }]];
  if (i > 0) actions.push(["⬆", t("checklist.monter"), deplacer(-1)]);
  if (i < liste.length - 1) actions.push(["⬇", t("checklist.descendre"), deplacer(1)]);
  actions.push(["🗑", t("commun.supprimer"), () => {
    if (!confirm(t("checklist.supprimerConfirm"))) return;
    sauverElements(liste.filter((_, j) => j !== i));
    choix.delete(liste[i].id);
    rendreChoix();
  }, true]);
  menuContextuel(actions, x, y);
});
$("#checklist-ajouter").onclick = () => {
  const texte = prompt(t("checklist.ajouterPrompt"));
  if (!texte?.trim()) return;
  const id = `perso-${Date.now()}`;
  sauverElements([...elements(), { id, texte: texte.trim() }]);
  choix.add(id);
  rendreChoix();
};

/** Fin du quart : on coche ce qui a été fait. */
export async function rendreChecklistFin() {
  const q = await quartOuvert();
  if (!q) return;
  const liste = prevuesDe(q);
  const faits = liste.filter((el) => q.checklist?.[el.id]).length;
  $("#checklist-progression").textContent = t("checklist.progression", { faits: String(faits), total: String(liste.length) });
  $("#checklist-barre").max = liste.length || 1;
  $("#checklist-barre").value = faits;
  $("#checklist-liste").hidden = !liste.length;
  $("#checklist-liste").replaceChildren(...liste.map((el) => {
    const li = document.createElement("li");
    const fait = q.checklist?.[el.id];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "element-checklist" + (fait ? " fait" : "");
    b.setAttribute("role", "checkbox");
    b.setAttribute("aria-checked", String(!!fait));
    b.innerHTML = `<span class="case" aria-hidden="true">${fait ? "✓" : ""}</span><span class="texte">${echapper(texteDe(el))}</span>`;
    b.onclick = async () => {
      const coches = { ...(q.checklist || {}) };
      if (coches[el.id]) delete coches[el.id]; else coches[el.id] = Date.now();
      await sauver({ checklist: coches });
      rendreChecklistFin();
    };
    li.append(b);
    return li;
  }));
}

// ---------- Observations marquantes du quart ----------
export const TYPES_OBSERVATION = ["general", "complication", "comportement", "operationnel", "retard", "securite", "communication", "nonResolu", "prochainQuart"];
export async function rendreObservations() {
  const q = await quartOuvert();
  if (!q) return;
  const zone = $("#observations-liste");
  const liste = q.observations || [];
  // Section cachée tant qu'il n'y a aucune note (on ajoute avec le petit « ＋ Note » en haut).
  $("#section-notes").hidden = !liste.length && $("#bloc-observation").hidden;
  if (!liste.length) { zone.replaceChildren(); return; }
  zone.replaceChildren(...liste.map((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fiche observation";
    b.dataset.id = o.id;
    b.innerHTML = `<span class="entete"><b>${echapper(t(`observation.${o.type}`))}</b><small>${new Date(o.heure).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}</small></span><span>${echapper(o.texte)}</span>`;
    b.onclick = () => modifierObservation(o.id);
    return b;
  }));
}
function modifierObservation(id) {
  $("#section-notes").hidden = false;
  $("#bloc-observation").hidden = false;
  $("#bloc-observation").scrollIntoView({ behavior: "smooth", block: "center" });
  $("#bloc-observation").dataset.id = id || "";
  const o = id ? cache?.observations?.find((x) => x.id === id) : null;
  $("#observation-type").value = o?.type || "general";
  $("#observation-texte").value = o?.texte || "";
  $("#observation-texte").focus();
}
$("#observation-ajouter").onclick = () => modifierObservation(null);
$("#observation-annuler").onclick = () => { $("#bloc-observation").hidden = true; rendreObservations(); };
$("#observation-valider").onclick = async () => {
  const texte = $("#observation-texte").value.trim();
  if (!texte) { $("#observation-texte").focus(); return; }
  const q = await quartOuvert();
  const id = $("#bloc-observation").dataset.id;
  const liste = [...(q.observations || [])];
  const nouvelle = { id: id || `obs-${Date.now()}`, type: $("#observation-type").value, texte, heure: id ? liste.find((x) => x.id === id)?.heure || Date.now() : Date.now() };
  const i = liste.findIndex((x) => x.id === id);
  if (i >= 0) liste[i] = nouvelle; else liste.push(nouvelle);
  await sauver({ observations: liste });
  $("#bloc-observation").hidden = true;
  rendreObservations();
};
appuiLongSur($("#observations-liste"), ".observation", (el, x, y) => {
  menuContextuel([
    ["✎", t("appui.modifier"), () => modifierObservation(el.dataset.id)],
    ["🗑", t("commun.supprimer"), async () => {
      if (!confirm(t("observation.supprimerConfirm"))) return;
      const q = await quartOuvert();
      await sauver({ observations: (q.observations || []).filter((o) => o.id !== el.dataset.id) });
      rendreObservations();
    }, true],
  ], x, y);
});

// ---------- Note du quart (1 à 10) + ce que j'ai aimé / pas aimé ----------
export const POSITIFS = ["fluide", "tachesFaites", "equipe", "communication", "aucunProbleme", "maintenance", "depannageReussi"];
export const NEGATIFS = ["complications", "chargeExcessive", "reponsesTardives", "ressources", "coordination", "woNonResolus", "equipement", "interruptions"];
export async function rendreNote() {
  const q = await quartOuvert();
  if (!q) return;
  $("#note-quart").replaceChildren(...Array.from({ length: 10 }, (_, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = String(i + 1);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(q.note === i + 1));
    b.onclick = async () => { await sauver({ note: q.note === i + 1 ? null : i + 1 }); rendreNote(); };
    return b;
  }));
  const puces = (zone, cles, champ) => {
    $(zone).replaceChildren(...cles.map((cle) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "puce";
      b.textContent = t(`note.${cle}`);
      const choisie = (q[champ] || []).includes(cle);
      b.setAttribute("aria-pressed", String(choisie));
      b.onclick = async () => {
        const liste = new Set(q[champ] || []);
        if (liste.has(cle)) liste.delete(cle); else liste.add(cle);
        await sauver({ [champ]: [...liste] });
        rendreNote();
      };
      return b;
    }));
  };
  puces("#note-positifs", POSITIFS, "aime");
  puces("#note-negatifs", NEGATIFS, "pasAime");
  $("#note-commentaire").value = q.commentaireNote || "";
  // Section repliée : le résumé montre la note et ce qui a été choisi.
  $("#resume-note").textContent = [q.note ? `${q.note}/10` : "", q.aime?.length ? `👍 ${q.aime.length}` : "", q.pasAime?.length ? `👎 ${q.pasAime.length}` : ""].filter(Boolean).join(" · ");
}
let pause = null;
$("#note-commentaire").addEventListener("input", (e) => {
  clearTimeout(pause);
  pause = setTimeout(() => sauver({ commentaireNote: e.target.value }), 400); // enregistré pendant la frappe
});


// ---------- En-tête du quart et écran d'accueil ----------
export async function majEnTete() {
  const q = await quartOuvert();
  if (q) $("#quart-debut").textContent = t("quart.depuis", { debut: debutQuart(q) });
}
/** Accueil (aucun quart en cours) : rappel des tâches encore ouvertes des quarts précédents. */
export async function rendreAccueil(nbEnAttente) {
  $("#quart-attente").hidden = !nbEnAttente;
  $("#quart-attente").textContent = nbEnAttente ? t("quart.enAttente", { n: String(nbEnAttente) }) : "";
}
window.addEventListener("langue", () => { if (!$("#feuille-checklist").hidden) rendreChoix(); rendreChecklistPrevue(); rendreObservations(); majEnTete(); });
