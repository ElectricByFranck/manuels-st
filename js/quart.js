// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Le quart, comme une vraie journée de travail :
//   ▶ Commencer un quart → la checklist applicable se choisit dans la page du quart (rien n'est coché avant la fin) ;
//   pendant le quart, une seule page → tâches (avec ou sans WO associé, ajoutées à tout moment), notes spéciales,
//   photos, personnes impliquées, checklist prévue, note du quart (ce qui était bien / pas bien) ;
//   🏁 Terminer le quart → avertissement s'il reste des tâches en attente, cocher la checklist, rapport (optionnel). Le quart terminé, avec son rapport, est rangé dans Carnet › Quarts passés.
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, echapper, lireLocal, ecrireLocal, menuContextuel, appuiLongSur, listeSelective } from "./interface.js";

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
/** Les éléments se gèrent dans Réglages › Checklist du quart. */
export const sauverElements = (l) => ecrireLocal("checklist-elements", l);
/** Les éléments choisis pour ce quart (un ancien quart sans choix : tous). */
export const prevuesDe = (q) => elements().filter((el) => (q.checklistPrevue ?? elements().map((e) => e.id)).includes(el.id));
/** Lignes « ✓ / ✗ » de la checklist d'un quart (rapport, carnet). */
export const lignesChecklist = (q) => prevuesDe(q).map((el) => `${q.checklist?.[el.id] ? "✓" : "✗"} ${texteDe(el)}`);

/** Pendant le quart : les éléments applicables, chacun avec ✕ ; « ＋ » remet un élément enlevé. Ils se cochent à la fin. */
export async function rendreChecklistPrevue() {
  const q = await quartOuvert();
  if (!q) return;
  const tous = elements();
  const prevues = prevuesDe(q).map((e) => e.id);
  $("#resume-checklist").textContent = t("checklist.applicables", { n: String(prevues.length), total: String(tous.length) });
  const changer = async (id, garder) => {
    const actuel = await quartOuvert();
    const choisis = new Set(prevuesDe(actuel).map((e) => e.id));
    if (garder) choisis.add(id); else choisis.delete(id);
    const prevue = elements().map((e) => e.id).filter((x) => choisis.has(x));
    const coches = Object.fromEntries(Object.entries(actuel.checklist || {}).filter(([x]) => prevue.includes(x)));
    await sauver({ checklistPrevue: prevue, checklist: coches });
    ecrireLocal("checklist-derniere", prevue); // proposé au prochain quart
  };
  listeSelective($("#checklist-prevue"), {
    choisis: prevues,
    autres: tous.map((e) => e.id).filter((id) => !prevues.includes(id)),
    libelle: (id) => texteDe(tous.find((e) => e.id === id) || { id }),
    retirer: (id) => changer(id, false),
    ajouter: (id) => changer(id, true),
    rendre: rendreChecklistPrevue,
    aria: t("checklist.ajouter"),
  });
}
// ▶ Commencer : le quart démarre tout de suite, avec la checklist choisie au quart précédent.
$("#quart-commencer").onclick = async () => {
  await commencerQuart(lireLocal("checklist-derniere", elements().map((e) => e.id)));
  annoncer();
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
  $("#resume-notes").textContent = liste.length ? String(liste.length) : "";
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
  $("#section-notes").open = true;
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


// ---------- Écran d'accueil ----------
/** Accueil (aucun quart en cours) : rappel des tâches encore ouvertes des quarts précédents. */
export async function rendreAccueil(nbEnAttente) {
  $("#quart-attente").hidden = !nbEnAttente;
  $("#quart-attente").textContent = nbEnAttente ? t("quart.enAttente", { n: String(nbEnAttente) }) : "";
}
window.addEventListener("langue", () => { rendreChecklistPrevue(); rendreObservations(); });
