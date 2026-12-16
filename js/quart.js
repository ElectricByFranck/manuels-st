// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Le quart : quart en cours (créé tout seul), « Nouveau quart » (l'ancien est gardé dans l'historique),
// checklist personnelle (réutilisable, remise à zéro à chaque quart), observations marquantes, note du quart.
import * as db from "./db.js";
import { t, locale } from "./i18n.js";
import { $, echapper, toast, lireLocal, ecrireLocal, menuContextuel, appuiLongSur } from "./interface.js";

let cache = null; // quart en cours (évite de relire la base à chaque fois)

/** Le quart en cours ; s'il n'y en a pas (premier lancement), il est créé. */
export async function quartCourant() {
  if (cache) return cache;
  const ouvert = (await db.listeQuarts()).find((q) => !q.fin);
  cache = ouvert || { debut: Date.now(), checklist: {}, observations: [], aime: [], pasAime: [] };
  if (!ouvert) cache.id = await db.sauverQuart(cache);
  return cache;
}
async function sauver(modif) {
  cache = { ...(await quartCourant()), ...modif };
  await db.sauverQuart(cache);
  return cache;
}
/** Termine le quart en cours et en commence un nouveau (checklist remise à zéro, historique gardé). */
export async function nouveauQuart() {
  const q = await quartCourant();
  await db.sauverQuart({ ...q, fin: Date.now() });
  cache = null;
  return quartCourant();
}
export const debutQuart = (q) => new Date(q.debut).toLocaleString(locale(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

// ---------- ☑ Checklist personnelle (indépendante des tâches du superviseur) ----------
const ELEMENTS_DEFAUT = ["stepBack", "courriels", "wo", "instructions", "quartPrecedent", "misesAJour", "documente", "depannage",
  "woOuverts", "rapportGenere", "rapportRelu", "rapportEnvoye"];
/** Éléments de la checklist : [{id, texte}] ; texte vide = texte par défaut traduit (suit la langue). */
export function elements() {
  return lireLocal("checklist-elements", null) || ELEMENTS_DEFAUT.map((id) => ({ id, texte: "" }));
}
const texteDe = (el) => el.texte || t(`checklist.${el.id}`);
const sauverElements = (l) => ecrireLocal("checklist-elements", l);

export async function rendreChecklist() {
  const q = await quartCourant();
  const liste = elements();
  const faits = liste.filter((el) => q.checklist?.[el.id]).length;
  $("#checklist-progression").textContent = t("checklist.progression", { faits: String(faits), total: String(liste.length) });
  $("#checklist-barre").max = liste.length || 1;
  $("#checklist-barre").value = faits;
  $("#checklist-liste").replaceChildren(...liste.map((el) => {
    const li = document.createElement("li");
    li.dataset.id = el.id;
    const fait = q.checklist?.[el.id];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "element-checklist" + (fait ? " fait" : "");
    b.setAttribute("role", "checkbox");
    b.setAttribute("aria-checked", String(!!fait));
    b.innerHTML = `<span class="case" aria-hidden="true">${fait ? "✓" : ""}</span><span class="texte">${echapper(texteDe(el))}</span>` +
      (fait ? `<small>${new Date(fait).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}</small>` : "");
    b.onclick = async () => {
      const coches = { ...(q.checklist || {}) };
      if (coches[el.id]) delete coches[el.id]; else coches[el.id] = Date.now();
      await sauver({ checklist: coches });
      rendreChecklist();
    };
    li.append(b);
    return li;
  }));
}
// Appui long sur un élément : modifier · monter · descendre · supprimer.
appuiLongSur($("#checklist-liste"), "li[data-id]", (li, x, y) => {
  const liste = elements();
  const i = liste.findIndex((el) => el.id === li.dataset.id);
  if (i < 0) return;
  const deplacer = (d) => () => { const l = [...liste]; [l[i], l[i + d]] = [l[i + d], l[i]]; sauverElements(l); rendreChecklist(); };
  const actions = [["✎", t("appui.modifier"), () => {
    const texte = prompt(t("checklist.modifierPrompt"), texteDe(liste[i]));
    if (!texte?.trim()) return;
    liste[i] = { ...liste[i], texte: texte.trim() };
    sauverElements(liste);
    rendreChecklist();
  }]];
  if (i > 0) actions.push(["⬆", t("checklist.monter"), deplacer(-1)]);
  if (i < liste.length - 1) actions.push(["⬇", t("checklist.descendre"), deplacer(1)]);
  actions.push(["🗑", t("commun.supprimer"), () => {
    if (!confirm(t("checklist.supprimerConfirm"))) return;
    sauverElements(liste.filter((_, j) => j !== i));
    rendreChecklist();
  }, true]);
  menuContextuel(actions, x, y);
});
$("#checklist-ajouter").onclick = () => {
  const texte = prompt(t("checklist.ajouterPrompt"));
  if (!texte?.trim()) return;
  sauverElements([...elements(), { id: `perso-${Date.now()}`, texte: texte.trim() }]);
  rendreChecklist();
};

// ---------- Observations marquantes du quart ----------
export const TYPES_OBSERVATION = ["complication", "comportement", "operationnel", "retard", "securite", "communication", "nonResolu", "prochainQuart"];
export async function rendreObservations() {
  const q = await quartCourant();
  const zone = $("#observations-liste");
  const liste = q.observations || [];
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
  $("#bloc-observation").hidden = false;
  $("#bloc-observation").dataset.id = id || "";
  const o = id ? cache?.observations?.find((x) => x.id === id) : null;
  $("#observation-type").value = o?.type || "complication";
  $("#observation-texte").value = o?.texte || "";
  $("#observation-texte").focus();
}
$("#observation-ajouter").onclick = () => modifierObservation(null);
$("#observation-annuler").onclick = () => { $("#bloc-observation").hidden = true; };
$("#observation-valider").onclick = async () => {
  const texte = $("#observation-texte").value.trim();
  if (!texte) { $("#observation-texte").focus(); return; }
  const q = await quartCourant();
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
      const q = await quartCourant();
      await sauver({ observations: (q.observations || []).filter((o) => o.id !== el.dataset.id) });
      rendreObservations();
    }, true],
  ], x, y);
});

// ---------- Note du quart (1 à 10) + ce que j'ai aimé / pas aimé ----------
export const POSITIFS = ["fluide", "tachesFaites", "equipe", "communication", "aucunProbleme", "maintenance", "depannageReussi"];
export const NEGATIFS = ["complications", "chargeExcessive", "reponsesTardives", "ressources", "coordination", "woNonResolus", "equipement", "interruptions"];
export async function rendreNote() {
  const q = await quartCourant();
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
}
let pause = null;
$("#note-commentaire").addEventListener("input", (e) => {
  clearTimeout(pause);
  pause = setTimeout(() => sauver({ commentaireNote: e.target.value }), 400); // enregistré pendant la frappe
});

// ---------- Nouveau quart ----------
$("#quart-nouveau").onclick = async () => {
  if (!confirm(t("quart.nouveauConfirm"))) return;
  await nouveauQuart();
  toast(t("quart.nouveauOk"));
  window.dispatchEvent(new CustomEvent("quart"));
};
export async function majEnTete() {
  $("#quart-debut").textContent = t("quart.depuis", { debut: debutQuart(await quartCourant()) });
}
window.addEventListener("langue", () => { rendreChecklist(); rendreObservations(); rendreNote(); majEnTete(); });
