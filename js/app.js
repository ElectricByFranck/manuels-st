// Assistant manuels S&T : interface. Tout est stocké et traité sur le téléphone.
import * as db from "./db.js";
import { dessinerPage, extraireTexte, fermerPdf, ouvrirPdf } from "./lecteur-pdf.js";
import * as recherche from "./recherche.js";
import * as agent from "./agent-local.js";
import { initApparence } from "./apparence.js";
import * as conv from "./conversations.js";
import * as sens from "./sens.js";
import * as cloud from "./agent-cloud.js";
import * as memoire from "./memoire.js";

const $ = (s) => document.querySelector(s);

// ---------- Navigation : barre d'onglets en bas ----------
// L'app ne fait plus qu'une chose : répondre à partir des manuels (RAG). Journal, agenda et notes ont été retirés.
const ONGLETS = ["questions", "memoire", "manuels", "reglages"];
const TITRES = { questions: "Agent", memoire: "Mémoire", manuels: "Manuels", reglages: "Réglages" };
const ongletDe = (vue) => vue;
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
  document.body.dataset.vue = vue;
  if (sens) {
    const v = $(`#vue-${vue}`);
    void v.offsetWidth; // relance l'animation
    v.classList.add(sens > 0 ? "entree-droite" : "entree-gauche");
  }
  $("#defile").scrollTo(0, 0);
  vueCourante = vue;
  if (vue === "manuels") rendreManuels();
  if (vue === "memoire") memoire.rendreMemoire();
}
document.querySelectorAll("#onglets button").forEach((b) => b.addEventListener("click", () => {
  const vue = b.dataset.vue;
  if (vue === ongletDe(vueCourante) && vue === vueCourante) return $("#defile").scrollTo({ top: 0, behavior: "smooth" });
  afficher(vue, Math.sign(ONGLETS.indexOf(vue) - ONGLETS.indexOf(ongletDe(vueCourante))));
}));
document.body.dataset.vue = "questions";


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

/** Sous une réponse technique : « Ça a réglé le problème ? » ✅ Oui / ❌ Pas encore. */
function questionResolu(rep) {
  const zone = document.createElement("div");
  zone.className = "resolu";
  const q = document.createElement("span");
  q.textContent = "Ça a réglé le problème ?";
  const oui = document.createElement("button");
  oui.textContent = "✅ Oui";
  const non = document.createElement("button");
  non.textContent = "❌ Pas encore";
  const repondre = async (reponse) => {
    if (enCours) return;
    rep.suiviRepondu = reponse; // gardé dans la conversation : la question n'est plus reposée
    zone.remove();
    const c = conv.actuelle();
    let moi, texte;
    if (reponse === "oui") {
      // Questions de complément (work order, équipement, cause, solution), une à la fois.
      c.attente = { id: rep.suiviId, etape: "wo" };
      moi = "✅ Oui, c'est réglé";
      texte = memoire.QUESTIONS.wo;
    } else {
      moi = "❌ Pas encore";
      texte = "D'accord. Dis-moi ce que tu observes maintenant (voyant, code d'alarme, message à l'écran) et on continue.";
    }
    bulle("moi", moi);
    const r = { texte, sources: [], date: Date.now() };
    bulle("", rendreReponse(r));
    conv.ajouterAffichage(moi, r);
  };
  oui.onclick = () => repondre("oui");
  non.onclick = () => repondre("non");
  zone.append(q, oui, non);
  return zone;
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
  const texte = document.createElement("div");
  texte.innerHTML = markdownSimple(rep.texte);
  frag.append(texte);
  if (rep.sources?.length && rep.horsLigne) {
    // Sans agent, les pages trouvées SONT la réponse : on les montre.
    const s = document.createElement("div");
    s.className = "sources";
    for (const src of rep.sources) {
      if (src.manuel === memoire.RESOLUTIONS) {
        const b = boutonSource("⭐ Ta résolution", src.manuel, src.page, src.extrait);
        b.onclick = () => memoire.ouvrirResolution(src.page);
        s.append(b);
      } else s.append(boutonSource(`${src.manuel} — p. ${src.page}`, src.manuel, src.page, src.extrait));
    }
    frag.append(s);
  } else if (rep.sources?.length) {
    // Avec l'agent : une petite ligne « Sources » repliée, seulement les pages utilisées dans la réponse.
    const citees = new Set([...rep.texte.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
    const utiles = rep.sources.filter((src) => citees.has(src.num) || src.manuel === memoire.RESOLUTIONS);
    const liste = utiles.length ? utiles : rep.sources.slice(0, 1);
    const d = document.createElement("details");
    d.className = "sources repliees";
    const resume = document.createElement("summary");
    resume.textContent = `Sources · ${liste.length}`;
    d.append(resume);
    for (const src of liste) {
      const b = document.createElement("button");
      b.className = "source courte";
      const resolution = src.manuel === memoire.RESOLUTIONS;
      b.innerHTML = `<sup class="ref">${src.num}</sup> ` + (resolution ? "⭐ Ta résolution" : `${echapper(src.manuel)} — p. ${src.page}`);
      b.onclick = () => (resolution ? memoire.ouvrirResolution(src.page) : ouvrirPage(src.manuel, src.page, src.extrait));
      d.append(b);
    }
    frag.append(d);
  }
  if (rep.suiviId && !rep.suiviRepondu) frag.append(questionResolu(rep));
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
  const d = document.createElement("div");
  d.className = "date";
  d.textContent = (rep.enLigne ? "☁️ Agent en ligne · " : rep.agentLocal ? "🧠 Agent local · " : rep.horsLigne ? "Recherche dans le téléphone · " : "") +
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
      ((await cloud.configuration())?.cle && !navigator.onLine
        ? "\n📶 Pas de réseau : l'agent en ligne répondra dès que tu captes. En attendant, recherche dans tes manuels."
        : "\n🧠 Agent non activé (onglet Réglages)."),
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
  let rep;
  const identite = agent.estIdentite(question);
  const conversation = identite || agent.estConversation(question);
  try {
    const c = conv.actuelle();
    // Une réponse qui finit par « ? » est une nouvelle question : on abandonne le questionnaire.
    const enAttente = c.attente && !/\?\s*$/.test(question) ? c.attente : null;
    if (c.attente && !enAttente) { delete c.attente; conv.sauver(); }
    if (enAttente) {
      const suite = await memoire.completer(enAttente, question, c);
      if (suite.etape) c.attente = { id: enAttente.id, etape: suite.etape };
      else delete c.attente;
      conv.sauver();
      rep = { texte: suite.texte, sources: [] };
    } else if (identite) {
      rep = {
        texte: "Je suis l'agent de **S&C ElectricByFranck**, ton assistant pour les manuels techniques.\n\n" +
          "Je peux :\n1. Trouver la bonne info dans tes manuels (réglages, alarmes, câblage, procédures) et te l'expliquer en français.\n" +
          "2. T'aider à dépanner étape par étape, en te posant des questions pour cerner le problème.\n\n" +
          "Sans réseau, je cherche quand même dans tes manuels. Essaie par exemple :",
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
      rep = await agent.repondreLocal(question, [],
        (msg) => { if (msg) attente.textContent = msg; },
        (texte) => { attente.className = "bulle"; attente.textContent = texte; });
      rep.agentLocal = true;
      rep.enLigne = await cloud.disponible();
      // Problème technique : suivi dans la mémoire (avec date, heure et conversation) + « Ça a réglé le problème ? »
      if (rep.probleme && rep.sources?.length) {
        rep.suiviId = await memoire.nouveauSuivi({ question, equipement: rep.equipement, convId: conv.actuelle().id });
      }
    } else {
      rep = await rechercheLocale(question);
    }
  } catch (err) {
    console.error(err);
    // L'agent a déjà redémarré son moteur et réessayé une fois. C'est un chatbot : pas de liste de
    // résultats de recherche à la place d'une réponse, juste une phrase simple.
    rep = { texte: err?.lisible ? `⚠ ${err.message}`
      : "Désolé, je n'ai pas réussi à répondre cette fois. Repose ta question ; si ça recommence, ferme l'app et rouvre-la.",
      sources: [] };
  }
  rep.date = Date.now();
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
      ((await sens.actif()) ? "" : " Active « Recherche par le sens » (onglet Réglages).");
  } catch (err) {
    console.error(err);
    ligne.className = "ko";
    ligne.textContent = `✗ Index : ${String(err?.message || err).slice(0, 120)}`;
  }
  await finTacheLongue();
  rendreManuels();
});

// ---------- Anciennes données personnelles ----------
// Journal, agenda, routine, notes et notes protégées ont été retirés de l'app (rien de personnel ne doit
// pouvoir partir sur Internet). Leurs données sont effacées une fois ; les conversations gardées sont
// débarrassées des interventions qui y étaient jointes.
async function effacerAnciennesDonnees() {
  if (localStorage.getItem("donnees-perso-effacees") === "1") return;
  await db.effacerDonneesPersonnelles();
  for (const cle of ["technicien", "dernier-quart", "agenda-mode"]) localStorage.removeItem(cle);
  conv.retirerInterventions();
  localStorage.setItem("donnees-perso-effacees", "1");
}

// ---------- Réglages ----------
$("#effacer-historique").onclick = () => {
  if (!confirm("Effacer toutes les conversations ?")) return;
  afficherConversation(conv.toutEffacer());
  document.querySelectorAll("#fil .bulle:not(.accueil)").forEach((b) => b.remove());
};

// ---------- Agent IA local ----------
async function majAgentReglages() {
  const conf = await cloud.configuration();
  $("#groq-oublier").hidden = !conf?.cle;
  $("#groq-enregistrer").textContent = conf?.cle ? "Changer de clé" : "Enregistrer la clé";
  if (!$("#etat-ligne").classList.contains("ko")) {
    $("#etat-ligne").className = conf?.cle ? "ok" : "aide";
    $("#etat-ligne").textContent = conf?.cle
      ? `✓ Agent en ligne prêt · ${cloud.SERVICES[conf.service].nom} · ${conf.modele.split("/").pop()}` : "Pas encore de clé.";
  }
  $("#note-ligne").hidden = !conf?.cle;
  if (conf?.cle) $("#note-ligne").textContent = cloud.SERVICES[conf.service].note;
}

$("#groq-enregistrer").onclick = async () => {
  const champ = $("#groq-cle"), etat = $("#etat-ligne");
  if (!champ.value.trim()) { champ.focus(); return; }
  $("#groq-enregistrer").disabled = true;
  etat.className = "aide";
  etat.textContent = "Vérification de la clé…";
  try {
    await cloud.enregistrerCle(champ.value);
    champ.value = "";
  } catch (err) {
    etat.className = "ko";
    etat.textContent = `✗ ${err.message}`;
  }
  $("#groq-enregistrer").disabled = false;
  majAgentReglages();
};
$("#groq-oublier").onclick = async () => {
  if (!confirm("Retirer la clé de ce téléphone ?")) return;
  await cloud.oublierCle();
  $("#etat-ligne").classList.remove("ko");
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
initApparence();
// Fonctions retirées (journal, agenda, notes) : leurs données sont effacées du téléphone, une seule fois.
effacerAnciennesDonnees().catch(console.error);
memoire.initMemoire({
  ouvrirConversation: (id) => { afficherConversation(conv.ouvrir(id)); afficher("questions", -1); },
  conversation: (id) => conv.liste().find((c) => c.id === id),
});
// Plantage du modèle de sens au dernier lancement ? (il est alors coupé, la recherche par mots prend le relais)
const alerteSens = sens.verifierPlantage();
majSens().catch(console.error);
// L'ancien agent sur le téléphone est retiré : son modèle (≈ 1 Go) est effacé une fois, au premier lancement.
agent.supprimerModelesTelephone().catch(console.error);
majAgentReglages().catch(console.error);
if (alerteSens) {
  $("#sens-etat").className = "ko";
  $("#sens-etat").textContent = alerteSens;
}
majReseau();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
// Demande à iOS de ne pas effacer les manuels quand le stockage est plein.
navigator.storage?.persist?.();
await recherche.construireIndex();
