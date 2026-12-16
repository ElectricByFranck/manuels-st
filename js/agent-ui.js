// S&C ElectricByFranck · © 2026 ElectricByFranck · EBF-24AD-74AA-AFC7 · voir LICENSE.md
// Agent IA (OPTIONNEL, activé dans Réglages) : la discussion, façon app Claude.
// ■ Stop, réponses mises en forme, appui long (sélectionner, 💾 carnet, partager, réessayer, modifier), flèche ↓,
// conversations dans le menu ☰. Le carnet personnel n'est JAMAIS envoyé à l'IA.
import * as db from "./db.js";
import * as agent from "./agent-local.js";
import * as cloud from "./agent-cloud.js";
import * as conv from "./conversations.js";
import { t, tPour, langue, locale } from "./i18n.js";
import { $, echapper, toast, menuContextuel, appuiLongSur } from "./interface.js";
import { ouvrirManuel } from "./lecteur.js";

let nav = { afficher: () => {}, majTitre: () => {} };

// ---------- Mise en forme des réponses (titres, gras, italique, code, listes, tableaux, renvois [n]) ----------
function enLigne(s) {
  return s
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])[*_]([^*_\s][^*_\n]*?)[*_](?![*\w])/g, "$1<em>$2</em>")
    .replace(/\s?\[(\d+)\]/g, '<sup class="ref">$1</sup>');
}
const cellules = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => enLigne(c.trim()));
const estTableau = (lignes, i) => lignes[i].includes("|") && /^\s*\|?\s*:?-{2,}/.test(lignes[i + 1] || "");
export function markdown(md) {
  const lignes = echapper(md || "").split("\n");
  const html = [];
  const puce = /^\s*[-*•]\s+(.*)$/, numero = /^\s*(\d+)[.)]\s+(.*)$/;
  for (let i = 0; i < lignes.length;) {
    const l = lignes[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^\s*#{1,4}\s+(.+)$/))) { html.push(`<p class="titre">${enLigne(m[1])}</p>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { html.push("<hr>"); i++; continue; }
    if (estTableau(lignes, i)) {
      const tete = cellules(l);
      i += 2;
      const corps = [];
      while (i < lignes.length && lignes[i].includes("|") && lignes[i].trim()) corps.push(cellules(lignes[i++]));
      html.push(`<div class="tableau"><table><thead><tr>${tete.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>` +
        corps.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>");
      continue;
    }
    if (puce.test(l) || numero.test(l)) {
      const ordonnee = numero.test(l), re = ordonnee ? numero : puce;
      const debut = ordonnee ? Number(l.match(numero)[1]) : 1;
      const items = [];
      while (i < lignes.length && re.test(lignes[i])) {
        const x = lignes[i].match(re);
        items.push(enLigne(ordonnee ? x[2] : x[1]));
        i++;
        while (i < lignes.length && /^\s{2,}\S/.test(lignes[i]) && !puce.test(lignes[i]) && !numero.test(lignes[i])) items[items.length - 1] += "<br>" + enLigne(lignes[i++].trim());
        if (i < lignes.length && !lignes[i].trim() && re.test(lignes[i + 1] || "")) i++;
      }
      html.push(ordonnee ? `<ol${debut !== 1 ? ` start="${debut}"` : ""}>${items.map((x) => `<li>${x}</li>`).join("")}</ol>`
        : `<ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>`);
      continue;
    }
    const para = [];
    while (i < lignes.length && lignes[i].trim() && !/^\s*(#{1,4}\s|[-*•]\s|\d+[.)]\s)/.test(lignes[i]) && !estTableau(lignes, i)) para.push(enLigne(lignes[i++]));
    html.push(para.length ? `<p>${para.join("<br>")}</p>` : `<p>${enLigne(lignes[i++])}</p>`);
  }
  return html.join("");
}

// ---------- Bulles du fil ----------
const reponseDe = new WeakMap(); // bulle → réponse (texte brut pour partager / sauvegarder)
const textePropre = (brut) => brut.replace(/\s?\[\d+\]/g, "").replace(/\*\*(.+?)\*\*/g, "$1").trim();

function bulle(classe, contenu) {
  const div = document.createElement("div");
  div.className = `bulle ${classe}`;
  if (typeof contenu === "string") div.textContent = contenu; else div.append(contenu);
  $("#fil").append(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });
  return div;
}
function rendreReponse(rep) {
  const frag = document.createDocumentFragment();
  const texte = document.createElement("div");
  texte.className = "md";
  texte.innerHTML = markdown(rep.texte);
  frag.append(texte);
  // Sources : une ligne repliée, seulement les pages citées dans la réponse ; un toucher ouvre la page.
  const sources = (rep.sources || []).filter((s) => s.manuel !== "Mes résolutions");
  if (sources.length) {
    const citees = new Set([...rep.texte.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
    const utiles = sources.filter((s) => citees.has(s.num));
    const liste = utiles.length ? utiles : sources.slice(0, 1);
    const d = document.createElement("details");
    d.className = "sources repliees";
    const resume = document.createElement("summary");
    resume.textContent = t("reponse.sources", { n: String(liste.length) });
    d.append(resume);
    for (const s of liste) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "source courte";
      b.innerHTML = `<sup class="ref">${s.num}</sup> ${echapper(s.manuel.replace(/\.pdf$/i, "").replace(/_/g, " "))} — p. ${s.page}`;
      b.onclick = () => ouvrirManuel(s.manuel, s.page);
      d.append(b);
    }
    frag.append(d);
  }
  const date = document.createElement("div");
  date.className = "date";
  date.textContent = (rep.enLigne ? t("reponse.enLigne") : "") + new Date(rep.date).toLocaleString(locale());
  frag.append(date);
  return frag;
}

// ---------- Appui long sur un message ----------
let enCours = false;
function ouvrirMenuMessage(b, x, y) {
  if (enCours) return;
  const c = conv.actuelle();
  const h = c.affichage.at(-1);
  const estReponse = b.classList.contains("reponse");
  const bulles = [...document.querySelectorAll(`#fil .bulle.${estReponse ? "reponse" : "moi"}`)];
  const dernier = bulles.at(-1) === b && h; // Réessayer / Modifier : seulement le dernier échange
  const rep = reponseDe.get(b);
  const texte = estReponse ? textePropre(rep?.texte || b.querySelector(".md")?.innerText || "") : b.textContent;
  const actions = [["🔤", t("appui.selectionnerTexte"), () => selectionnerTexte(b)]];
  if (estReponse) actions.push(rep?.carnet ? ["✓", t("appui.dejaCarnet"), () => nav.afficher("carnet")] : ["💾", t("appui.sauvegarderCarnet"), () => sauvegarderReponse(b)]);
  if (estReponse && navigator.share) actions.push(["📤", t("commun.partager"), () => navigator.share({ text: texte }).catch(() => {})]);
  if (estReponse && dernier) actions.push(["↻", t("appui.reessayer"), () => reessayer(h.question)]);
  if (!estReponse && dernier) actions.push(["✎", t("appui.modifier"), () => modifierDerniereQuestion(h.question)]);
  menuContextuel(actions, x, y);
}
/** 💾 Copie la réponse (et sa question) dans le carnet, en note de dépannage. Le carnet reste sur le téléphone. */
async function sauvegarderReponse(b) {
  const rep = reponseDe.get(b);
  if (!rep?.texte) return;
  const i = [...document.querySelectorAll("#fil .bulle.reponse")].indexOf(b);
  const question = rep.question || conv.actuelle().affichage[i]?.question || "";
  const d = new Date(rep.date || Date.now());
  const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  await db.sauverEntree({ type: "note", date: jour, cree: Date.now(), texte: `${question}\n\n${textePropre(rep.texte)}` });
  rep.carnet = true; // gardé dans la conversation : pas de doublon
  conv.sauver();
  toast(t("toast.sauvegardeCarnet"));
}
/** « Sélectionner le texte » : le message devient sélectionnable, sélectionné en entier (poignées iOS). */
function selectionnerTexte(b) {
  b.classList.add("selectionnable");
  const r = document.createRange();
  r.selectNodeContents(b.querySelector(".md") || b);
  const s = getSelection();
  s.removeAllRanges();
  s.addRange(r);
}
appuiLongSur($("#fil"), ".bulle.moi:not(.selectionnable), .bulle.reponse:not(.selectionnable)", ouvrirMenuMessage);
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".bulle.selectionnable")) document.querySelectorAll(".bulle.selectionnable").forEach((x) => x.classList.remove("selectionnable"));
}, true);

// ---------- Conversations (menu ☰) ----------
let edition = false; // ✎ question en cours de modification
export function afficherConversation(c) {
  agent.brancherConversation(c, conv.sauver);
  document.querySelectorAll("#fil .bulle:not(.accueil)").forEach((b) => b.remove());
  for (const h of c.affichage) { bulle("moi", h.question); reponseDe.set(bulle("reponse", rendreReponse(h.reponse)), h.reponse); }
  if (edition) { edition = false; majEdition(); }
  nav.majTitre();
}
const quand = (ms) => {
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
};
export function rendreListeConversations() {
  const zone = $("#tiroir-conversations");
  const ouverte = conv.actuelle().id;
  zone.replaceChildren(...conv.liste().filter((c) => c.affichage.length || c.id === ouverte).map((c) => {
    const ligne = document.createElement("div");
    ligne.className = "ligne-conv" + (c.id === ouverte ? " actif" : "");
    ligne.dataset.id = c.id;
    const ouvrir = document.createElement("button");
    ouvrir.type = "button";
    ouvrir.className = "ouvrir";
    ouvrir.innerHTML = `<b>${echapper(c.titre || t("conv.nouvelle"))}</b><small>${quand(c.modifie)}</small>`;
    ouvrir.onclick = () => { afficherConversation(conv.ouvrir(c.id)); nav.afficher("questions"); };
    ligne.append(ouvrir);
    return ligne;
  }));
}
appuiLongSur($("#tiroir-conversations"), ".ligne-conv[data-id]", (ligne, x, y) => {
  const c = conv.liste().find((k) => String(k.id) === ligne.dataset.id);
  if (!c) return;
  menuContextuel([
    ["💬", t("commun.ouvrir"), () => { afficherConversation(conv.ouvrir(c.id)); nav.afficher("questions"); }],
    ["🗑", t("commun.supprimer"), () => {
      if (!confirm(t("conv.supprimerConfirm", { titre: c.titre || t("conv.cette") }))) return;
      const ouverte = conv.actuelle().id;
      const restante = conv.supprimer(c.id);
      if (c.id === ouverte) afficherConversation(restante);
      rendreListeConversations();
    }, true],
  ], x, y);
});
export function nouvelleConversation() {
  afficherConversation(conv.nouvelle());
  nav.afficher("questions");
  $("#question").focus();
}
export function effacerConversations() {
  afficherConversation(conv.toutEffacer());
}
export const titreConversation = () => conv.actuelle().titre;

// ---------- Saisie, ■ Stop, flèche ↓ ----------
const ICONE_ENVOYER = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
const ICONE_STOP = '<svg class="ic plein" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>';
export function majBoutonEnvoi() {
  const b = $("#form-question button[type=submit]");
  b.innerHTML = enCours ? ICONE_STOP : ICONE_ENVOYER;
  b.setAttribute("aria-label", t(enCours ? "saisie.arreter" : "saisie.envoyer"));
  b.classList.toggle("stop", enCours);
  $("#question").required = !enCours;
}
let arretDemande = false;
$("#form-question").addEventListener("submit", (e) => {
  e.preventDefault();
  if (enCours) { arretDemande = true; cloud.arreter(); return; } // ■ Stop
  const question = $("#question").value.trim();
  if (!question) return;
  $("#question").value = "";
  $("#question").style.height = "auto";
  if (edition) { retirerDernierEchange(); edition = false; majEdition(); } // question modifiée : remplace le dernier échange
  poser(question);
});
$("#question").addEventListener("input", (e) => { e.target.style.height = "auto"; e.target.style.height = `${e.target.scrollHeight}px`; });
$("#question").addEventListener("keydown", (e) => {
  // Entrée = envoyer (sans Maj) sur ordinateur ; jamais pendant une réponse.
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer:fine)").matches) {
    e.preventDefault();
    if (!enCours) $("#form-question").requestSubmit();
  }
});
const defile = $("#defile");
defile.addEventListener("scroll", () => {
  $("#vers-bas").hidden = document.body.dataset.vue !== "questions" || defile.scrollHeight - defile.scrollTop - defile.clientHeight < 240;
}, { passive: true });
$("#vers-bas").onclick = () => defile.scrollTo({ top: defile.scrollHeight, behavior: "smooth" });

// ✎ Modifier sa dernière question / ↻ Réessayer
function majEdition() { $("#bandeau-edition").hidden = !edition; }
function modifierDerniereQuestion(question) {
  if (enCours) return;
  edition = true;
  majEdition();
  const zone = $("#question");
  zone.value = question;
  zone.style.height = "auto";
  zone.style.height = `${zone.scrollHeight}px`;
  zone.focus();
}
$("#annuler-edition").onclick = () => { edition = false; majEdition(); $("#question").value = ""; };
function retirerDernierEchange() {
  const h = conv.actuelle().affichage.at(-1);
  conv.retirerDernier();
  if (h) agent.oublierDernierEchange(h.question);
  afficherConversation(conv.actuelle());
}
function reessayer(question) {
  if (enCours) return;
  retirerDernierEchange();
  poser(question);
}
document.querySelector("#fil .accueil").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-q]");
  if (b) poser(b.textContent.trim()); // le texte affiché, dans la langue choisie
});

// ---------- Poser une question ----------
async function poser(question) {
  if (enCours) return;
  enCours = true;
  arretDemande = false;
  cloud.reprendre();
  majBoutonEnvoi();
  try { await poserMaintenant(question); } finally { enCours = false; majBoutonEnvoi(); }
}
async function poserMaintenant(question) {
  bulle("moi", question);
  const attente = bulle("attente", "…");
  const c0 = conv.actuelle();
  const langueQuestion = agent.langueDe(question, c0.langue || langue());
  let partiel = "", rep;
  try {
    if (agent.estIdentite(question)) rep = { texte: tPour(langueQuestion, "reponse.identite"), sources: [] };
    else if (!(await cloud.disponible())) rep = { texte: tPour(langueQuestion, navigator.onLine ? "reponse.agentInactif" : "reponse.pasDeReseau"), sources: [] };
    else {
      rep = await agent.repondreLocal(question, [],
        (msg) => { if (msg) attente.textContent = msg; },
        (texte) => { partiel = texte; attente.className = "bulle reponse"; attente.innerHTML = `<div class="md">${markdown(texte)}</div>`; });
      rep.enLigne = true;
      rep.question = question;
    }
  } catch (err) {
    if (err?.arret || arretDemande) {
      const fin = tPour(c0.langue || langue(), "reponse.arretee");
      rep = { texte: partiel ? `${partiel}\n\n${fin}` : fin, sources: [] };
      agent.retenirEchange(question, rep.texte);
    } else {
      console.error(err);
      rep = { texte: err?.lisible ? `⚠ ${err.message}` : t("reponse.erreur"), sources: [] };
    }
  }
  rep.date = Date.now();
  conv.ajouterAffichage(question, rep, c0);
  if (conv.actuelle().id !== c0.id || !attente.isConnected) return; // conversation changée entre-temps
  const reponse = document.createElement("div");
  reponse.className = "bulle reponse";
  reponse.append(rendreReponse(rep));
  reponseDe.set(reponse, rep);
  attente.replaceWith(reponse);
  reponse.scrollIntoView({ behavior: "smooth", block: "end" });
  nav.majTitre();
}

/** Démarrage : la navigation est fournie par app.js (pas de dépendance circulaire). */
export function initAgent(navigation) {
  nav = navigation;
  afficherConversation(conv.actuelle());
  majBoutonEnvoi();
  window.addEventListener("langue", () => { majBoutonEnvoi(); if (!enCours) afficherConversation(conv.actuelle()); });
}
