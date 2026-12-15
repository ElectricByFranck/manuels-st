// Assistant manuels S&T : interface. Tout est stocké et traité sur le téléphone.
import * as db from "./db.js";
import { dessinerPage, extraireTexte, fermerPdf, ouvrirPdf } from "./lecteur-pdf.js";
import * as recherche from "./recherche.js";
import * as agent from "./agent-local.js";
import { initAgenda, rendreAgenda } from "./agenda.js";
import { initBilan } from "./bilan.js";
import { initApparence } from "./apparence.js";
import { initNotes, rendreNotes, verrouiller } from "./notes.js";
import { carte, initJournal, notesLiees, ouvrirFiche, rendreJournal } from "./journal.js";
import * as conv from "./conversations.js";
import * as sens from "./sens.js";

const $ = (s) => document.querySelector(s);

// ---------- Navigation : barre d'onglets en bas ----------
const ONGLETS = ["questions", "journal", "agenda", "manuels", "plus"];
const TITRES = { questions: "Agent", journal: "Journal", agenda: "Agenda", manuels: "Manuels", plus: "Plus", notes: "Notes", reglages: "Réglages" };
const ongletDe = (vue) => (vue === "notes" || vue === "reglages" ? "plus" : vue);
let vueCourante = "questions";

/** sens : 1 = la page arrive de la droite, -1 = de la gauche, 0 = sans animation. */
function afficher(vue, sens = 0) {
  document.querySelectorAll(".vue").forEach((v) => {
    v.hidden = v.id !== `vue-${vue}`;
    v.classList.remove("entree-droite", "entree-gauche");
  });
  const onglet = ongletDe(vue);
  document.querySelectorAll("#onglets button").forEach((b) => b.classList.toggle("actif", b.dataset.vue === onglet));
  $("#titre-vue").textContent = TITRES[vue];
  $("#retour").hidden = !(vue === "notes" || vue === "reglages");
  document.body.dataset.vue = vue;
  if (sens) {
    const v = $(`#vue-${vue}`);
    void v.offsetWidth; // relance l'animation
    v.classList.add(sens > 0 ? "entree-droite" : "entree-gauche");
  }
  $("#defile").scrollTo(0, 0);
  vueCourante = vue;
  if (vue === "manuels") rendreManuels();
  if (vue === "journal") rendreJournal();
  if (vue === "agenda") rendreAgenda();
  if (vue === "notes") rendreNotes();
  else { verrouiller(); fermerCoffre(); } // les notes protégées se reverrouillent dès qu'on sort
}
document.querySelectorAll("#onglets button").forEach((b) => b.addEventListener("click", () => {
  const vue = b.dataset.vue;
  if (vue === ongletDe(vueCourante) && vue === vueCourante) return $("#defile").scrollTo({ top: 0, behavior: "smooth" });
  afficher(vue, Math.sign(ONGLETS.indexOf(vue) - ONGLETS.indexOf(ongletDe(vueCourante))));
}));
document.querySelectorAll("[data-aller]").forEach((b) => (b.onclick = () => afficher(b.dataset.aller, 1)));
$("#retour").onclick = () => afficher("plus", -1);
document.body.dataset.vue = "questions";

// Notes protégées : repliées derrière une seule ligne.
function fermerCoffre() {
  $("#coffre-zone").hidden = true;
  $("#coffre-ligne").setAttribute("aria-expanded", "false");
}
$("#coffre-ligne").onclick = () => {
  const ouvrir = $("#coffre-zone").hidden;
  $("#coffre-zone").hidden = !ouvrir;
  $("#coffre-ligne").setAttribute("aria-expanded", String(ouvrir));
};

// ---------- Clavier ouvert : on cache la barre d'onglets ----------
const CHAMP_TEXTE = "textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file])";
document.addEventListener("focusin", (e) => { if (e.target.matches?.(CHAMP_TEXTE)) document.body.classList.add("clavier"); });
document.addEventListener("focusout", () => setTimeout(() => {
  if (!document.activeElement?.matches?.(CHAMP_TEXTE)) document.body.classList.remove("clavier");
}, 50));

// ---------- Glisser du doigt ----------
// Page : glisser à gauche/droite = onglet suivant/précédent (sur le calendrier : mois suivant/précédent).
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
  const calendrier = !feuille && e.target.closest("#grille-mois");
  geste = { x: t.clientX, y: t.clientY, dx: 0, sens: null, feuille, calendrier,
    cible: feuille || calendrier || $(`#vue-${vueCourante}`) };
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
  const deplacement = geste.feuille ? Math.max(0, dx) : dx * 0.35;
  geste.cible.style.transition = "none";
  geste.cible.style.transform = `translateX(${deplacement}px)`;
}, { passive: true });
document.addEventListener("touchend", () => {
  if (!geste || geste.sens !== "h") return (geste = null);
  const { dx, cible, feuille, calendrier } = geste;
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
  cible.style.transition = ""; cible.style.transform = "";
  if (Math.abs(dx) < SEUIL) return;
  if (calendrier) return $(dx < 0 ? "#semaine-suiv" : "#semaine-prec").click();
  if (vueCourante === "notes" || vueCourante === "reglages") { if (dx > 0) afficher("plus", -1); return; }
  const i = ONGLETS.indexOf(vueCourante) + (dx < 0 ? 1 : -1);
  if (i >= 0 && i < ONGLETS.length) afficher(ONGLETS[i], dx < 0 ? 1 : -1);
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

async function ouvrirPage(nom, page, extraitCite = "") {
  const blob = await db.fichierManuel(nom);
  if (!blob) { alert(`Le manuel « ${nom} » n'est plus dans l'application.`); return; }
  if (vue.nom !== nom) {
    await fermerPdf(vue.doc);
    vue.doc = await ouvrirPdf(blob);
    vue.nom = nom;
  }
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
  await dessinerPage(vue.doc, vue.page, $("#v-canvas"), ($("#v-zone").clientWidth - 16) * vue.zoom);
  $("#v-zone").scrollTo(0, 0);
}

$("#v-fermer").onclick = () => { $("#visionneuse").hidden = true; };
$("#v-prec").onclick = () => { if (vue.page > 1) { vue.page--; $("#v-extrait").hidden = true; dessiner(); } };
$("#v-suiv").onclick = () => { if (vue.page < vue.doc.numPages) { vue.page++; $("#v-extrait").hidden = true; dessiner(); } };
$("#v-plus").onclick = () => { vue.zoom = Math.min(vue.zoom * 1.4, 5); dessiner(); };
$("#v-moins").onclick = () => { vue.zoom = Math.max(vue.zoom / 1.4, 1); dessiner(); };

// ---------- Affichage des réponses ----------
function echapper(t) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function markdownSimple(md) {
  return echapper(md)
    .replace(/^#{1,4}\s*(.+)$/gm, '<span class="titre">$1</span>')
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\s?\[(\d+)\]/g, '<sup class="ref">$1</sup>');
}

function bulle(classe, contenu) {
  const div = document.createElement("div");
  div.className = `bulle ${classe}`;
  if (typeof contenu === "string") div.textContent = contenu; else div.append(contenu);
  $("#fil").append(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });
  return div;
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
  if (rep.notes?.length) {
    const zone = document.createElement("div");
    zone.className = "notes-liees";
    const p = document.createElement("p");
    p.textContent = "📝 Tes interventions précédentes sur ce problème :";
    zone.append(p, ...rep.notes.map((f) => carte(f, ouvrirFiche)));
    frag.append(zone);
  }
  const texte = document.createElement("div");
  texte.innerHTML = markdownSimple(rep.texte);
  frag.append(texte);
  if (rep.sources?.length && rep.horsLigne) {
    // Sans agent, les pages trouvées SONT la réponse : on les montre.
    const s = document.createElement("div");
    s.className = "sources";
    for (const src of rep.sources) {
      s.append(boutonSource(`${src.manuel} — p. ${src.page}`, src.manuel, src.page, src.extrait));
    }
    frag.append(s);
  } else if (rep.sources?.length) {
    // Avec l'agent : une petite ligne « Sources » repliée, seulement les pages utilisées dans la réponse.
    const citees = new Set([...rep.texte.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
    const utiles = rep.sources.filter((src) => citees.has(src.num));
    const liste = utiles.length ? utiles : rep.sources.slice(0, 1);
    const d = document.createElement("details");
    d.className = "sources repliees";
    const resume = document.createElement("summary");
    resume.textContent = `Sources · ${liste.length}`;
    d.append(resume);
    for (const src of liste) {
      const b = document.createElement("button");
      b.className = "source courte";
      b.innerHTML = `<sup class="ref">${src.num}</sup> ${echapper(src.manuel)} — p. ${src.page}`;
      b.onclick = () => ouvrirPage(src.manuel, src.page, src.extrait);
      d.append(b);
    }
    frag.append(d);
  }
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
  if (rep.question) {
    const noter = document.createElement("button");
    noter.className = "lien";
    noter.textContent = "＋ Noter une intervention sur ce problème";
    noter.onclick = () => {
      ouvrirFiche();
      const champ = document.querySelector("#form-fiche").elements.probleme;
      champ.value = rep.question;
      champ.dispatchEvent(new Event("input", { bubbles: true })); // affiche le « Déjà vu »
    };
    frag.append(noter);
  }
  const d = document.createElement("div");
  d.className = "date";
  d.textContent = (rep.agentLocal ? "🧠 Agent local · " : rep.horsLigne ? "Recherche dans le téléphone · " : "") +
    new Date(rep.date).toLocaleString("fr-CA");
  frag.append(d);
  return frag;
}

// ---------- Questions : plusieurs conversations ----------
/** Affiche une conversation et y branche la mémoire de l'agent. */
function afficherConversation(c) {
  agent.brancherConversation(c, conv.sauver);
  document.querySelectorAll("#fil .bulle:not(.accueil)").forEach((b) => b.remove());
  for (const h of c.affichage) { bulle("moi", h.question); bulle("", rendreReponse(h.reponse)); }
  $("#conv-titre").textContent = c.titre || "Nouvelle conversation";
}
afficherConversation(conv.actuelle());

function quand(t) {
  const d = new Date(t), auj = new Date();
  return d.toDateString() === auj.toDateString()
    ? d.toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
}
function rendreListeConversations() {
  const zone = $("#liste-conversations");
  zone.innerHTML = "";
  const ouverte = conv.actuelle().id;
  for (const c of conv.liste()) {
    if (!c.affichage.length && c.id !== ouverte) continue;
    const ligne = document.createElement("div");
    ligne.className = "ligne-conv" + (c.id === ouverte ? " actif" : "");
    const ouvrir = document.createElement("button");
    ouvrir.className = "ouvrir";
    ouvrir.innerHTML = `<b>${echapper(c.titre || "Nouvelle conversation")}</b><small>${quand(c.modifie)} · ${c.affichage.length} message(s)</small>`;
    ouvrir.onclick = () => { afficherConversation(conv.ouvrir(c.id)); fermerConversations(); };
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
function fermerConversations() { $("#conversations").hidden = true; }
$("#conv-liste").onclick = () => { rendreListeConversations(); $("#conversations").hidden = false; };
$("#conversations-fermer").onclick = fermerConversations;
const nouvelleConversation = () => { afficherConversation(conv.nouvelle()); fermerConversations(); $("#question").focus(); };
$("#conv-nouvelle").onclick = nouvelleConversation;
$("#conversations-nouvelle").onclick = nouvelleConversation;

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
      "\n🧠 Agent non activé (Plus › Réglages).",
    sources: pages.map((p, i) => ({ num: i + 1, manuel: p.manuel, page: p.page, extrait: recherche.extrait(p.texte, [question]) })),
    horsLigne: true,
    question,
  };
}

$("#form-question").addEventListener("submit", (e) => {
  e.preventDefault();
  const question = $("#question").value.trim();
  if (!question) return;
  $("#question").value = "";
  $("#question").style.height = "auto";
  poser(question);
});

let enCours = false;
// Exemples de questions sur l'écran d'accueil.
document.querySelector("#fil .accueil").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-q]");
  if (b) poser(b.dataset.q);
});

async function poser(question) {
  if (enCours) return; // une question à la fois
  enCours = true;
  try { await poserMaintenant(question); } finally { enCours = false; }
}

async function poserMaintenant(question) {
  bulle("moi", question);
  const attente = bulle("attente", "…");
  let rep, notes = [];
  const identite = agent.estIdentite(question);
  const conversation = identite || agent.estConversation(question);
  try {
    if (!conversation) notes = await notesLiees(question);
    if (identite) {
      rep = {
        texte: "Je suis l'agent de **S&C ElectricByFranck**, ton assistant de terrain. Je fonctionne dans ton téléphone, même sans réseau.\n\n" +
          "Je peux :\n1. Trouver la bonne info dans tes manuels (réglages, alarmes, câblage, procédures) et te l'expliquer en français.\n" +
          "2. T'aider à dépanner étape par étape, en te posant des questions pour cerner le problème.\n" +
          "3. Te rappeler tes interventions passées sur le même équipement.\n\nEssaie par exemple :",
        sources: [],
        suggestions: [
          { label: "Dépannage GCP 5000", question: "Dépannage GCP 5000" },
          { label: "Alarmes caméra P3727", question: "Alarmes caméra Axis P3727" },
          { label: "Réchauffeur Hellfire", question: "Réglage réchauffeur d'aiguille Hellfire" },
        ],
      };
    } else if (conversation && !(await agent.agentActif())) {
      rep = { texte: "Bonjour 👋 Pose ta question sur un équipement.", sources: [] };
    } else if (await agent.agentActif()) {
      rep = await agent.repondreLocal(question, notes,
        (msg) => { if (msg) attente.textContent = msg; },
        (texte) => { attente.className = "bulle"; attente.textContent = texte; });
      rep.agentLocal = true;
    } else {
      rep = await rechercheLocale(question);
    }
  } catch (err) {
    console.error(err);
    // L'agent a déjà redémarré son moteur et réessayé une fois. C'est un chatbot : pas de liste de
    // résultats de recherche à la place d'une réponse, juste une phrase simple.
    rep = { texte: "Désolé, je n'ai pas réussi à répondre cette fois. Repose ta question ; si ça recommence, ferme l'app et rouvre-la.",
      sources: [] };
  }
  rep.date = Date.now();
  if (!conversation && rep.sources?.length) rep.question = question; // pas de « Noter une intervention » sous un bonjour ou une question de précision
  rep.notes = notes;
  attente.remove();
  bulle("", rendreReponse(rep));
  conv.ajouterAffichage(question, rep);
  $("#conv-titre").textContent = conv.actuelle().titre;
}

// ---------- Manuels : import, liste, suppression ----------
$("#fichiers").addEventListener("change", async (e) => {
  const fichiers = [...e.target.files];
  e.target.value = "";
  const etat = $("#import-etat");
  etat.innerHTML = "";
  if (!fichiers.length) return;
  await debutTacheLongue();
  for (const f of fichiers) {
    const ligne = document.createElement("div");
    ligne.innerHTML = `${echapper(f.name)} <progress max="100" value="0"></progress>`;
    etat.append(ligne);
    try {
      const pages = await extraireTexte(f, (n, total) => (ligne.querySelector("progress").value = (n / total) * 100));
      const vides = pages.filter((p) => p.texte.length < 20).length;
      const existait = (await db.listeManuels()).some((m) => m.nom === f.name);
      await db.ajouterManuel(
        { nom: f.name, fichier: f, nbPages: pages.length, pagesSansTexte: vides, ajoute: Date.now() }, pages);
      if (existait) recherche.retirerManuel(f.name);
      recherche.ajouterPages(pages.map((p) => ({ ...p, id: `${f.name}#${p.page}` })));
      ligne.className = "ok";
      ligne.textContent = `✓ ${f.name} : ${pages.length} pages` + (existait ? " (remplace l'ancienne version)" : "") +
        (vides ? `. ⚠ ${vides} pages sans texte (scan ? passer un OCR)` : "");
      if (await sens.actif() && !(await sens.aDesPassages(f.name))) {
        const texte = ligne.textContent;
        try {
          await sens.indexerManuel(f.name, pages, (p) => (ligne.textContent = `${texte} · sens ${Math.round(p * 100)} %`));
          ligne.textContent = `${texte} · ✓ sens`;
        } catch (err) { console.error(err); ligne.textContent = `${texte} · recherche par le sens indisponible`; }
      }
    } catch (err) {
      console.error(err);
      ligne.className = "ko";
      ligne.textContent = `✗ ${f.name} : lecture impossible (${err.message})`;
    }
  }
  await finTacheLongue();
  rendreManuels();
});

function taille(o) { return o > 1e6 ? `${(o / 1e6).toFixed(1)} Mo` : `${Math.round(o / 1e3)} Ko`; }

async function rendreManuels() {
  const manuels = await db.listeManuels();
  const filtre = $("#filtre").value.toLowerCase();
  const ul = $("#liste-manuels");
  ul.innerHTML = "";
  for (const m of manuels.filter((m) => m.nom.toLowerCase().includes(filtre))) {
    const li = document.createElement("li");
    const nom = document.createElement("button");
    nom.className = "nom";
    nom.innerHTML = `${echapper(m.nom)}<small>${m.nbPages} pages · ${taille(m.taille)}` +
      (m.pagesSansTexte ? ` · ⚠ ${m.pagesSansTexte} sans texte` : "") + "</small>";
    nom.onclick = () => ouvrirPage(m.nom, 1);
    const suppr = document.createElement("button");
    suppr.className = "suppr";
    suppr.textContent = "🗑";
    suppr.setAttribute("aria-label", `Supprimer ${m.nom}`);
    suppr.onclick = async () => {
      if (!confirm(`Supprimer « ${m.nom} » du téléphone ?`)) return;
      await db.supprimerManuel(m.nom);
      await db.supprimerPassages(m.nom);
      sens.oublierIndex();
      recherche.retirerManuel(m.nom);
      rendreManuels();
    };
    li.append(nom, suppr);
    ul.append(li);
  }
  if (!ul.children.length) ul.innerHTML = `<li class="aide">${manuels.length ? "Aucun résultat." : "Aucun manuel. Touche « Importer des PDF »."}</li>`;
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
  const etat = $("#import-etat");
  etat.innerHTML = "";
  const ligne = document.createElement("div");
  etat.append(ligne);
  await debutTacheLongue();
  try {
    const r = await sens.importerIndex(fichier, (t) => (ligne.textContent = `Index : ${t}`));
    ligne.className = "ok";
    ligne.textContent = `✓ Index : ${r.passages} passages de ${r.manuels} manuels.` +
      ((await sens.actif()) ? "" : " Active « Recherche par le sens » (Plus › Réglages).");
  } catch (err) {
    console.error(err);
    ligne.className = "ko";
    ligne.textContent = `✗ Index : ${String(err?.message || err).slice(0, 120)}`;
  }
  await finTacheLongue();
  rendreManuels();
});

// ---------- Réglages ----------
$("#effacer-historique").onclick = () => {
  if (!confirm("Effacer toutes les conversations ?")) return;
  afficherConversation(conv.toutEffacer());
  document.querySelectorAll("#fil .bulle:not(.accueil)").forEach((b) => b.remove());
};

// ---------- Agent IA local ----------
async function majAgentReglages() {
  const select = $("#modele-local");
  if (!select.options.length) {
    for (const [cle, m] of Object.entries(agent.MODELES)) select.add(new Option(m.nom, cle));
  }
  select.value = await agent.modeleChoisi();
  const etat = $("#etat-agent");
  if (!agent.webgpuDisponible()) {
    etat.textContent = "⚠ Mets l'iPhone à jour (iOS 26+).";
    $("#activer-agent").disabled = true;
    return;
  }
  const actif = await agent.agentActif();
  etat.className = actif ? "ok" : "aide";
  if (actif) etat.textContent = "✓ Agent activé.";
  else {
    const present = await agent.estTelecharge(select.value).catch(() => false);
    const voulu = await db.lireReglage("agentLocalActif");
    etat.textContent = present ? "Modèle présent, pas encore chargé : touche « Télécharger et activer »."
      : voulu ? "⚠ Modèle effacé du téléphone : retélécharge-le."
      : "Non activé.";
  }
  $("#activer-agent").textContent = actif ? "Recharger le modèle" : "Télécharger et activer";
  $("#supprimer-modele").hidden = !actif;
  $("#rapport-agent").hidden = !actif;
}

$("#modele-local").addEventListener("change", async (e) => {
  await db.ecrireReglage("modeleLocal", e.target.value);
  await db.ecrireReglage("agentLocalActif", false);
  majAgentReglages();
});

$("#activer-agent").onclick = async () => {
  const cle = $("#modele-local").value;
  const barre = $("#agent-progression");
  const etat = $("#etat-agent");
  barre.hidden = false;
  etat.className = "aide";
  $("#activer-agent").disabled = true;
  await debutTacheLongue();
  try {
    await navigator.storage?.persist?.();
    await agent.charger(cle, (texte, p) => { barre.value = p; etat.textContent = texte; });
    await db.ecrireReglage("modeleLocal", cle);
    // Un seul modèle sur le téléphone : on efface les autres pour libérer la place.
    for (const autre of Object.keys(agent.MODELES)) {
      if (autre !== cle && await agent.estTelecharge(autre).catch(() => false)) await agent.supprimer(autre).catch(() => {});
    }
    await db.ecrireReglage("agentLocalActif", true);
  } catch (err) {
    console.error(err);
    etat.className = "ko";
    etat.textContent = `✗ ${String(err?.message || err || "Interrompu").slice(0, 100)}. Touche à nouveau pour reprendre, ou choisis « Léger ».`;
    barre.hidden = true;
    $("#activer-agent").disabled = false;
    await finTacheLongue();
    return;
  }
  await finTacheLongue();
  barre.hidden = true;
  $("#activer-agent").disabled = false;
  majAgentReglages();
};

$("#supprimer-modele").onclick = async () => {
  if (!confirm("Supprimer le modèle du téléphone ? (il faudra le retélécharger)")) return;
  await agent.supprimer($("#modele-local").value);
  await db.ecrireReglage("agentLocalActif", false);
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
initJournal();
initAgenda();
initBilan();
initApparence();
initNotes();
// Si le dernier chargement du modèle a fait planter l'app (mémoire iOS), on passe à un plus petit.
// (D'abord le modèle de sens : s'il était chargé lors d'un plantage, c'est lui qu'on coupe, pas le gros modèle.)
const alerteSens = sens.verifierPlantage();
majSens().catch(console.error);
agent.verifierPlantage().catch(() => "").then(async (alerte) => {
  alerte ||= alerteSens;
  await majAgentReglages().catch(console.error);
  if (alerte) {
    $("#etat-agent").className = "ko";
    $("#etat-agent").textContent = alerte;
    afficher("reglages");
  }
});
majReseau();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
// Demande à iOS de ne pas effacer les manuels quand le stockage est plein.
navigator.storage?.persist?.();
await recherche.construireIndex();
