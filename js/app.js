// S&C ElectricByFranck · © 2026 ElectricByFranck · EBF-24AD-74AA-AFC7 · voir LICENSE.md
// Démarrage et navigation. L'app : 📋 Quart (accueil : commencer · page du quart · terminer) · 📚 Manuels · 📓 Carnet · ⚙️ Réglages · 💬 Agent IA (optionnel).
// Tout est stocké sur le téléphone ; seul l'agent IA (si tu l'actives) envoie des pages de manuels à ton service d'IA.
import * as db from "./db.js";
import { t, appliquer as appliquerTraductions } from "./i18n.js";
import { $, brancherEffacer } from "./interface.js";
import { initApparence } from "./apparence.js";
import * as manuels from "./manuels.js";
import * as carnet from "./carnet.js";
import { initReglages, iaActive, ouvrirPage as ouvrirReglages } from "./reglages.js";
import * as agentUi from "./agent-ui.js";
import * as agent from "./agent-local.js";
import * as taches from "./taches.js";
import * as quart from "./quart.js";
import * as details from "./quart-details.js";
import "./rapport.js"; // 🏁 fin du quart et rapport
import * as myplace from "./myplace.js"; // 🔒 My Place (chiffré)
import * as sauvegarde from "./sauvegarde.js"; // 💾 sauvegarde complète
import { initAlarmes, verifier as verifierRetards } from "./alarmes.js";
// Identifiant d'origine de l'app (sans effet sur son fonctionnement).
document.documentElement.dataset.origine = "EBF-24AD-74AA-AFC7";

// ---------- Navigation : menu latéral (☰) ----------
const TITRES = { quart: "vue.quart", manuels: "vue.manuels", carnet: "vue.carnet", myplace: "vue.myplace", questions: "vue.questions", reglages: "vue.reglages" };
let vueCourante = "quart";

function majTitre() {
  $("#titre-vue").textContent = vueCourante === "questions" ? (agentUi.titreConversation() || t("conv.nouvelle")) : t(TITRES[vueCourante]);
}
function afficher(vue) {
  if (vue === "questions" && !iaActive()) vue = "quart";
  // On quitte My Place : il se verrouille tout de suite.
  if (vueCourante === "myplace" && vue !== "myplace") myplace.verrouiller();
  for (const v of document.querySelectorAll(".vue")) v.hidden = v.id !== `vue-${vue}`;
  for (const b of document.querySelectorAll("#menu-principal button")) {
    b.classList.toggle("actif", b.dataset.vue === vue);
    if (b.dataset.vue === vue) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  }
  document.body.dataset.vue = vue;
  vueCourante = vue;
  majTitre();
  $("#defile").scrollTo(0, 0);
  fermerTiroir();
  if (vue === "quart") rendreQuart();
  if (vue === "manuels") manuels.rendre();
  if (vue === "carnet") carnet.rendre();
  if (vue === "myplace") myplace.rendre();
  if (vue === "reglages") ouvrirReglages("accueil");
}

/** L'agent IA est optionnel : son onglet, sa zone de saisie et ses conversations n'apparaissent que s'il est activé. */
function majIa() {
  const actif = iaActive();
  document.body.classList.toggle("ia-active", actif);
  $('#menu-principal [data-vue="questions"]').hidden = !actif;
  $("#bloc-conversations").hidden = !actif;
  $("#conv-nouvelle").hidden = !actif;
  if (!actif && vueCourante === "questions") afficher("quart");
  if (vueCourante === "carnet") carnet.rendre(); // l'onglet « Notes » suit l'IA
}

const tiroirOuvert = () => $("#tiroir").classList.contains("ouvert");
function ouvrirTiroir() {
  document.activeElement?.blur?.();
  if (iaActive()) agentUi.rendreListeConversations();
  $("#tiroir").classList.add("ouvert");
  $("#voile-tiroir").hidden = false;
  $("#menu-ouvrir").setAttribute("aria-expanded", "true");
}
function fermerTiroir() {
  $("#tiroir").classList.remove("ouvert");
  $("#voile-tiroir").hidden = true;
  $("#menu-ouvrir").setAttribute("aria-expanded", "false");
}
$("#menu-ouvrir").onclick = ouvrirTiroir;
$("#tiroir-fermer").onclick = fermerTiroir;
$("#voile-tiroir").onclick = fermerTiroir;
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && tiroirOuvert()) fermerTiroir(); });
for (const b of document.querySelectorAll("#menu-principal button")) b.onclick = () => afficher(b.dataset.vue);
$("#conv-nouvelle").onclick = () => agentUi.nouvelleConversation();
$("#tiroir-nouvelle").onclick = () => agentUi.nouvelleConversation();

// ---------- Clavier ouvert : la barre du bas s'efface ----------
const CHAMP_TEXTE = "textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file])";
document.addEventListener("focusin", (e) => { if (e.target.matches?.(CHAMP_TEXTE)) document.body.classList.add("clavier"); });
document.addEventListener("focusout", () => setTimeout(() => {
  if (!document.activeElement?.matches?.(CHAMP_TEXTE)) document.body.classList.remove("clavier");
}, 50));

// ---------- Glisser du doigt ----------
// Vers la droite = ouvrir le menu ; vers la gauche = le fermer.
// Fenêtre ouverte : glisser vers la droite = fermer, sauf si on y a modifié quelque chose.
const FEUILLES = ".feuille, #visionneuse";
const feuilleOuverte = () => [...document.querySelectorAll(FEUILLES)].find((f) => !f.hidden);
document.addEventListener("input", (e) => { const f = e.target.closest?.(FEUILLES); if (f) f.dataset.modifie = "1"; });
new MutationObserver((ms) => ms.forEach((m) => { if (!m.target.hidden) delete m.target.dataset.modifie; }))
  .observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
let geste = null;
document.addEventListener("touchstart", (e) => {
  geste = null;
  if (e.touches.length !== 1 || e.target.closest("input, textarea, select, #v-zone, .defile-x")) return;
  const feuille = feuilleOuverte();
  geste = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, sens: null, feuille };
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (!geste) return;
  const dx = e.touches[0].clientX - geste.x, dy = e.touches[0].clientY - geste.y;
  if (!geste.sens) {
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
    geste.sens = Math.abs(dx) > Math.abs(dy) * 1.5 ? "h" : "v";
  }
  if (geste.sens !== "h") return;
  geste.dx = dx;
  if (!geste.feuille) return;
  geste.feuille.style.transition = "none";
  geste.feuille.style.transform = `translateX(${Math.max(0, dx)}px)`;
}, { passive: true });
document.addEventListener("touchend", () => {
  if (!geste || geste.sens !== "h") { geste = null; return; }
  const { dx, feuille } = geste;
  geste = null;
  const SEUIL = 70;
  if (feuille) {
    if (dx > SEUIL && !feuille.dataset.modifie) {
      feuille.style.transition = "transform .18s ease-in";
      feuille.style.transform = "translateX(100%)";
      setTimeout(() => {
        feuille.querySelector(".barre button")?.click(); // le bouton Fermer / Annuler de la fenêtre
        feuille.style.transition = ""; feuille.style.transform = "";
      }, 180);
    } else { feuille.style.transition = "transform .2s ease-out"; feuille.style.transform = ""; }
    return;
  }
  if (Math.abs(dx) < SEUIL) return;
  if (dx > 0 && !tiroirOuvert()) ouvrirTiroir();
  else if (dx < 0 && tiroirOuvert()) fermerTiroir();
});
document.addEventListener("touchcancel", () => {
  if (geste?.feuille) { geste.feuille.style.transform = ""; geste.feuille.style.transition = ""; }
  geste = null;
});

// ---------- 📋 Quart : ▶ Commencer (aucun quart en cours) ou la page du quart (une seule page) ----------
async function rendreQuart() {
  const q = await quart.quartOuvert();
  $("#quart-accueil").hidden = !!q;
  $("#quart-actif").hidden = !q;
  if (!q) {
    quart.rendreAccueil((await db.listeTaches()).filter(taches.estEnAttente).length);
    return;
  }
  taches.rendre();
  quart.rendreObservations();
  details.rendrePersonnes();
  quart.rendreChecklistPrevue();
  quart.rendreNote();
}
// 💾 Le bandeau de sauvegarde suit l'état (quart terminé, fréquence choisie).
window.addEventListener("quart", () => sauvegarde.majRappel());
window.addEventListener("quart", async (e) => {
  if (e.detail?.onglet && vueCourante !== "quart") afficher("quart");
  if (vueCourante === "quart") await rendreQuart();
  if (e.detail?.onglet === "taches") { $("#section-taches").open = true; $("#section-taches").scrollIntoView({ behavior: "smooth", block: "start" }); }
  verifierRetards();
});

// ---------- Réseau ----------
function majReseau() { $("#reseau").hidden = navigator.onLine; }
addEventListener("online", majReseau);
addEventListener("offline", majReseau);

// ---------- Démarrage ----------
appliquerTraductions(); // textes de la page dans la langue choisie
initApparence();
agentUi.initAgent({ afficher, majTitre });
initReglages({
  iaChange: majIa,
  conversationsEffacees: () => agentUi.effacerConversations(),
});
majIa();
majReseau();
// ✕ dans chaque barre de recherche (vide le champ d'un toucher).
for (const champ of document.querySelectorAll("input[type=search]")) brancherEffacer(champ);
taches.initTaches({ changement: () => verifierRetards() });
initAlarmes({ ouvrirTache: (id) => { afficher("quart"); taches.ouvrirFormulaire(id); } });
afficher("quart");
window.addEventListener("langue", majTitre);
// 💾 Stockage protégé (iOS ne vide pas les données faute d'espace) + rappel de sauvegarde au démarrage.
sauvegarde.proteger();
sauvegarde.majRappel();
window.addEventListener("langue", () => sauvegarde.majRappel());
// My Place demande d'ouvrir ses réglages (mot de passe, questions de sécurité).
window.addEventListener("ouvrir-reglages", (e) => { afficher("reglages"); ouvrirReglages(e.detail); });
// Une seule fois : l'ancienne Mémoire devient des notes du carnet ; ses pages quittent la recherche (et l'IA).
carnet.migrerMemoire()
  .then(() => Promise.all([db.supprimerManuel("Mes résolutions"), db.supprimerPassages("Mes résolutions")]))
  .catch(console.error);
// L'ancien modèle de discussion installé sur le téléphone (≈ 1 Go) : effacé une fois, s'il existe encore.
agent.supprimerModelesTelephone?.().catch(console.error);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
