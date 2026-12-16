// S&C ElectricByFranck — code source protégé, empreinte EBF-24AD-74AA-AFC7.
// Réglages (comme l'app Claude) : une liste groupée ; chaque rubrique s'ouvre sur sa page avec ‹ Retour.
import * as cloud from "./agent-cloud.js";
import * as sens from "./sens.js";
import { t, langue, LANGUES, changerLangue } from "./i18n.js";
import { $, echapper, toast } from "./interface.js";
import * as carnet from "./carnet.js";
import { exporterSources } from "./manuels.js";
import { collegues } from "./taches.js";
import * as priorites from "./priorites.js";
import * as myplace from "./myplace.js";
import * as sauvegarde from "./sauvegarde.js";
import { elements as elementsChecklist, texteDe, sauverElements } from "./quart.js";
import { autoriserNotifications } from "./alarmes.js";
import { menuContextuel, appuiLongSur, lireLocal, ecrireLocal } from "./interface.js";

let quandIaChange = () => {};
let quandConversationsEffacees = () => {};

/** L'agent IA est optionnel : désactivé par défaut. */
export const iaActive = () => localStorage.getItem("ia-active") === "1";

// ---------- Navigation entre les pages des Réglages ----------
export function ouvrirPage(nom) {
  for (const page of document.querySelectorAll(".reglages-page")) page.hidden = page.dataset.page !== nom;
  $("#defile").scrollTo(0, 0);
  if (nom === "accueil") majValeurs();
  if (nom === "agent") majAgent();
  if (nom === "collegues") rendreCollegues();
  if (nom === "priorites") rendrePriorites();
  if (nom === "checklist") rendreChecklistReglages();
  if (nom === "myplace") myplace.rendreReglages();
  if (nom === "feedback") rendreFeedback();
  const titre = document.querySelector(`.reglages-page[data-page="${nom}"] h2`);
  if (titre && nom !== "accueil") { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
}
document.querySelectorAll("[data-ouvrir]").forEach((b) => (b.onclick = () => ouvrirPage(b.dataset.ouvrir)));
document.querySelectorAll("[data-retour]").forEach((b) => (b.onclick = () => ouvrirPage("accueil")));

/** Valeurs affichées à droite des lignes. */
async function majValeurs() {
  $("#valeur-langue").textContent = LANGUES[langue()].nom;
  $("#valeur-apparence").textContent = $("#ap-theme")?.selectedOptions?.[0]?.textContent || "";
  const conf = await cloud.configuration().catch(() => null);
  $("#valeur-agent").textContent = !iaActive() ? t("reglages.inactive") : conf?.cle ? cloud.SERVICES[conf.service].nom : t("reglages.agentNonConfigure");
  $("#ligne-effacer-conv").hidden = !iaActive();
  $("#valeur-collegues").textContent = String(collegues.liste().length);
  $("#valeur-priorites").textContent = String(priorites.liste().length);
  $("#valeur-checklist").textContent = String(elementsChecklist().length);
  myplace.etatReglages().then((e) => { $("#valeur-myplace").textContent = e; });
  const der = sauvegarde.derniere();
  $("#valeur-sauvegarde").textContent = der ? new Date(der).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : t("sauvegarde.jamais");
  $("#rappel-sauvegarde").value = sauvegarde.frequence();
  navigator.storage?.persisted?.().then((p) => { $("#valeur-protege").textContent = t(p ? "sauvegarde.oui" : "sauvegarde.non"); }).catch(() => {});
  const ouvertes = feedback.liste().filter((x) => !x.regle).length;
  $("#valeur-feedback").textContent = ouvertes ? String(ouvertes) : "";
  $("#valeur-notifications").textContent = !("Notification" in window) ? t("notifications.indisponibles")
    : t(`notifications.${Notification.permission}`);
}
fetch("sw.js").then((r) => r.text()).then((code) => {
  $("#valeur-version").textContent = code.match(/VERSION = "([^"]+)"/)?.[1] || "—";
}).catch(() => {});

// ---------- Langue ----------
function rendreLangues() {
  $("#liste-langues").replaceChildren(...Object.entries(LANGUES).map(([code, { nom }]) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "reglages-ligne";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(code === langue()));
    b.lang = code;
    b.innerHTML = `<span class="ligne-nom">${echapper(nom)}</span><span class="ligne-coche" aria-hidden="true">${code === langue() ? "✓" : ""}</span>`;
    b.onclick = () => { changerLangue(code); rendreLangues(); };
    li.append(b);
    return li;
  }));
}

// ---------- Agent IA (optionnel) ----------
$("#ia-active").onchange = (e) => {
  localStorage.setItem("ia-active", e.target.checked ? "1" : "0");
  majAgent();
  quandIaChange(e.target.checked);
};
async function majAgent() {
  const actif = iaActive();
  $("#ia-active").checked = actif;
  $("#agent-reglages").hidden = !actif;
  if (!actif) return;
  const conf = await cloud.configuration();
  $("#groq-oublier").hidden = !conf?.cle;
  $("#groq-enregistrer").textContent = t(conf?.cle ? "agent.changer" : "agent.enregistrer");
  if (!$("#etat-ligne").classList.contains("ko")) {
    $("#etat-ligne").className = conf?.cle ? "reglages-note ok" : "reglages-note";
    $("#etat-ligne").textContent = conf?.cle ? t("agent.pret", { service: cloud.SERVICES[conf.service].nom, modele: conf.modele.split("/").pop() }) : t("agent.pasDeCle");
  }
  $("#note-ligne").hidden = !conf?.cle;
  if (conf?.cle) $("#note-ligne").textContent = t(cloud.SERVICES[conf.service].note);
  // Choix du modèle (ex. plus puissant avec une licence payante).
  const choix = $("#agent-modele");
  $("#bloc-modele").hidden = !conf?.modeles?.length;
  if (conf?.modeles?.length) {
    choix.replaceChildren(...conf.modeles.map((m) => new Option(m, m)));
    choix.value = conf.modele;
  }
  await majSens();
}
$("#agent-modele").onchange = async (e) => { await cloud.choisirModele(e.target.value); $("#etat-ligne").classList.remove("ko"); majAgent(); };
$("#groq-enregistrer").onclick = async () => {
  const champ = $("#groq-cle"), etat = $("#etat-ligne");
  if (!champ.value.trim()) { champ.focus(); return; }
  $("#groq-enregistrer").disabled = true;
  etat.className = "reglages-note";
  etat.textContent = t("agent.verification");
  try {
    await cloud.enregistrerCle(champ.value);
    champ.value = "";
  } catch (err) {
    etat.className = "reglages-note ko";
    etat.textContent = `✗ ${err.message}`;
  }
  $("#groq-enregistrer").disabled = false;
  majAgent();
};
$("#groq-annuler").onclick = () => { $("#groq-cle").value = ""; $("#groq-cle").blur(); };
$("#groq-oublier").onclick = async () => {
  if (!confirm(t("agent.retirerConfirm"))) return;
  await cloud.oublierCle();
  $("#etat-ligne").classList.remove("ko");
  majAgent();
};

// Recherche par le sens (aide l'agent à trouver les bons passages ; ≈ 140 Mo).
async function majSens() {
  const actif = await sens.actif();
  const { passages } = await sens.stats().catch(() => ({ passages: 0 }));
  $("#sens-activer").hidden = actif;
  $("#sens-supprimer").hidden = !actif;
  $("#bloc-index").hidden = !actif;
  $("#sens-etat").className = actif ? "reglages-note ok" : "reglages-note";
  $("#sens-etat").textContent = actif
    ? (passages ? t("sens.activeAvec", { n: passages }) : t("sens.activeSans"))
    : t(localStorage.getItem("sens-coupe") === "1" ? "sens.coupe" : "sens.nonActive");
  const manquants = actif ? (await sens.manuelsManquants()).length : 0;
  $("#sens-indexer").hidden = !manquants || indexationEnCours;
  $("#sens-indexer").textContent = t("sens.indexerManquants", { n: String(manquants) });
}
$("#sens-activer").onclick = async () => {
  const barre = $("#sens-progression"), etat = $("#sens-etat");
  barre.hidden = false;
  $("#sens-activer").disabled = true;
  try {
    await sens.installer((texte, p) => { etat.textContent = texte; barre.value = p; });
  } catch (err) {
    console.error(err);
    etat.className = "reglages-note ko";
    etat.textContent = t("sens.erreur", { erreur: String(err?.message || err).slice(0, 100) });
  }
  barre.hidden = true;
  $("#sens-activer").disabled = false;
  if (!etat.classList.contains("ko")) { await majSens(); indexerAuto(); } // les manuels déjà là sont indexés tout seuls
};
/** Indexe automatiquement les manuels qui ne le sont pas encore (garde l'écran allumé, montre l'avancement). */
let indexationEnCours = false;
async function indexerAuto() {
  if (indexationEnCours || !(await sens.actif())) return;
  const manquants = await sens.manuelsManquants();
  if (!manquants.length) return;
  indexationEnCours = true;
  const barre = $("#sens-progression"), etat = $("#sens-etat");
  barre.hidden = false;
  try {
    await navigator.wakeLock?.request("screen").catch(() => null);
    await sens.indexerManquants((i, total, nom, p) => {
      etat.className = "reglages-note";
      etat.textContent = t("sens.indexation", { i: String(i + 1), total: String(total), nom: nom.replace(/\.pdf$/i, "").replace(/_/g, " ") });
      barre.value = (i + p) / total;
    });
  } catch (err) {
    console.error(err);
    etat.className = "reglages-note ko";
    etat.textContent = t("sens.erreur", { erreur: String(err?.message || err).slice(0, 100) });
  }
  barre.hidden = true;
  indexationEnCours = false;
  if (!etat.classList.contains("ko")) majSens();
}
export { indexerAuto };
$("#sens-indexer").onclick = () => indexerAuto();
$("#sens-supprimer").onclick = async () => {
  if (!confirm(t("sens.supprimerConfirm"))) return;
  await sens.desinstaller();
  majSens();
};
$("#fichier-index").addEventListener("change", async (e) => {
  const fichier = e.target.files[0];
  e.target.value = "";
  if (!fichier) return;
  const etat = $("#sens-etat");
  try {
    const r = await sens.importerIndex(fichier, (_texte, p) => { etat.textContent = `${t("import.index")} ${p != null ? Math.round(p * 100) + " %" : ""}`; });
    etat.className = "reglages-note ok";
    etat.textContent = t("import.indexOk", { passages: r.passages, manuels: r.manuels });
    indexerAuto(); // manuels du téléphone absents de l'index du PC : calculés ici
  } catch (err) {
    etat.className = "reglages-note ko";
    etat.textContent = t("import.indexErreur", { erreur: String(err?.message || err).slice(0, 120) });
  }
});

// ---------- 👥 Collègues (liste réutilisable dans les tâches) ----------
function rendreCollegues() {
  const liste = collegues.liste();
  $("#liste-collegues").hidden = !liste.length;
  $("#liste-collegues").replaceChildren(...liste.map((nom) => {
    const li = document.createElement("li");
    const ligne = document.createElement("div");
    ligne.className = "reglages-ligne statique";
    if (nom) { li.dataset.nom = nom; ligne.innerHTML = `<span class="ligne-icone" aria-hidden="true">👤</span><span class="ligne-nom">${echapper(nom)}</span>`; }
    else ligne.innerHTML = `<span class="ligne-nom aide">${echapper(t("collegues.vide"))}</span>`;
    li.append(ligne);
    return li;
  }));
}
$("#collegue-ajouter").onclick = () => {
  const nom = prompt(t("collegues.ajouterPrompt"));
  if (nom?.trim()) { collegues.ajouter(nom); rendreCollegues(); }
};
appuiLongSur($("#liste-collegues"), "li[data-nom]", (li, x, y) => {
  const nom = li.dataset.nom;
  menuContextuel([
    ["✎", t("collegues.renommer"), () => { const n = prompt(t("collegues.renommerPrompt"), nom); if (n?.trim()) { collegues.renommer(nom, n); rendreCollegues(); } }],
    ["🗑", t("commun.supprimer"), () => { if (confirm(t("collegues.supprimerConfirm", { nom }))) { collegues.retirer(nom); rendreCollegues(); } }, true],
  ], x, y);
});

// ---------- 💡 Feedback de l'app : idées d'amélioration (sur le téléphone ; partage au choix) ----------
const feedback = {
  liste: () => lireLocal("feedback-app", []),
  sauver: (l) => ecrireLocal("feedback-app", l),
};
let feedbackEnEdition = null;
function rendreFeedback() {
  const l = feedback.liste();
  $("#liste-feedback").hidden = !l.length;
  $("#liste-feedback").replaceChildren(...l.map((x) => {
    const li = document.createElement("li");
    li.dataset.id = x.id;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "reglages-ligne" + (x.regle ? " regle" : "");
    b.innerHTML = `<span class="ligne-icone" aria-hidden="true">${x.regle ? "✓" : "💡"}</span><span class="ligne-nom">${echapper(x.texte)}<br><small>${echapper(new Date(x.quand).toLocaleDateString())}</small></span>`;
    b.onclick = () => ouvrirFeedback(x.id);
    li.append(b);
    return li;
  }));
}
function ouvrirFeedback(id = null) {
  feedbackEnEdition = id;
  $("#feedback-texte").value = id ? feedback.liste().find((x) => x.id === id)?.texte || "" : "";
  $("#bloc-feedback").hidden = false;
  $("#feedback-texte").focus();
}
$("#feedback-ajouter").onclick = () => ouvrirFeedback();
$("#feedback-annuler").onclick = () => { $("#bloc-feedback").hidden = true; feedbackEnEdition = null; };
$("#feedback-valider").onclick = () => {
  const texte = $("#feedback-texte").value.trim();
  if (!texte) { $("#feedback-texte").focus(); return; }
  const l = feedback.liste();
  if (feedbackEnEdition) feedback.sauver(l.map((x) => (x.id === feedbackEnEdition ? { ...x, texte } : x)));
  else feedback.sauver([{ id: `fb-${Date.now()}`, texte, quand: Date.now(), regle: false }, ...l]);
  $("#bloc-feedback").hidden = true;
  feedbackEnEdition = null;
  rendreFeedback();
  toast(t("feedback.enregistre"));
};
appuiLongSur($("#liste-feedback"), "li[data-id]", (li, x, y) => {
  const item = feedback.liste().find((f) => f.id === li.dataset.id);
  if (!item) return;
  menuContextuel([
    [item.regle ? "↺" : "✓", t(item.regle ? "feedback.rouvrir" : "feedback.regle"), () => {
      feedback.sauver(feedback.liste().map((f) => (f.id === item.id ? { ...f, regle: !f.regle } : f)));
      rendreFeedback();
    }],
    ["🗑", t("commun.supprimer"), () => {
      if (!confirm(t("feedback.supprimerConfirm"))) return;
      feedback.sauver(feedback.liste().filter((f) => f.id !== item.id));
      rendreFeedback();
    }, true],
  ], x, y);
});
$("#feedback-partager").onclick = async () => {
  const l = feedback.liste();
  if (!l.length) return;
  const version = $("#valeur-version").textContent;
  const texte = `${t("feedback.titreEnvoi", { version })}\n\n` + l.map((x) => `${x.regle ? "✓" : "-"} ${new Date(x.quand).toLocaleDateString()} · ${x.texte}`).join("\n");
  try {
    if (navigator.share) await navigator.share({ title: t("reglages.feedback"), text: texte });
    else { await navigator.clipboard.writeText(texte); toast(t("memoire.copie")); }
  } catch { /* annulé */ }
};

// ---------- ☑ Checklist du quart : éléments prédéfinis (toucher = modifier ; appui long = déplacer, supprimer) ----------
function rendreChecklistReglages() {
  $("#liste-checklist-reglages").replaceChildren(...elementsChecklist().map((el) => {
    const li = document.createElement("li");
    li.dataset.id = el.id;
    // Même présentation que les collègues : une ligne simple ; appui long = modifier, déplacer, supprimer.
    const ligne = document.createElement("div");
    ligne.className = "reglages-ligne statique";
    ligne.innerHTML = `<span class="ligne-icone" aria-hidden="true">☑</span><span class="ligne-nom">${echapper(texteDe(el))}</span>`;
    li.append(ligne);
    return li;
  }));
}
$("#checklist-ajouter").onclick = () => {
  const texte = prompt(t("checklist.ajouterPrompt"))?.trim();
  if (!texte) return;
  sauverElements([...elementsChecklist(), { id: `perso-${Date.now()}`, texte }]);
  rendreChecklistReglages();
};
appuiLongSur($("#liste-checklist-reglages"), "li[data-id]", (li, x, y) => {
  const liste = elementsChecklist();
  const i = liste.findIndex((el) => el.id === li.dataset.id);
  if (i < 0) return;
  const deplacer = (d) => () => { const l = [...liste]; [l[i], l[i + d]] = [l[i + d], l[i]]; sauverElements(l); rendreChecklistReglages(); };
  const actions = [["✎", t("appui.modifier"), () => {
    const texte = prompt(t("checklist.modifierPrompt"), texteDe(liste[i]))?.trim();
    if (!texte) return;
    sauverElements(liste.map((x, j) => (j === i ? { ...x, texte } : x)));
    rendreChecklistReglages();
  }]];
  if (i > 0) actions.push(["⬆", t("checklist.monter"), deplacer(-1)]);
  if (i < liste.length - 1) actions.push(["⬇", t("checklist.descendre"), deplacer(1)]);
  actions.push(["🗑", t("commun.supprimer"), () => {
    if (!confirm(t("checklist.supprimerConfirm"))) return;
    sauverElements(liste.filter((_, j) => j !== i));
    rendreChecklistReglages();
  }, true]);
  menuContextuel(actions, x, y);
});

// ---------- ⏱ Priorités des WO (réponse · rectification), modifiables ----------
function rendrePriorites() {
  $("#liste-priorites").replaceChildren(...priorites.liste().map((p) => {
    const li = document.createElement("li");
    li.dataset.id = p.id;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "reglages-ligne";
    b.innerHTML = `<span class="ligne-icone" aria-hidden="true">P${echapper(p.code)}</span><span class="ligne-nom">${echapper(priorites.delais(p))}</span><span class="ligne-chevron" aria-hidden="true">›</span>`;
    b.onclick = () => modifierPriorite(p.id);
    li.append(b);
    return li;
  }));
}
/** Demande code, réponse et rectification (Annuler à n'importe quelle étape = rien ne change). */
function demanderPriorite(depart) {
  const code = prompt(t("priorites.codePrompt"), depart.code)?.trim();
  if (!code) return null;
  const lire = (question, valeur) => {
    const texte = prompt(question, valeur === null ? "" : priorites.texteDuree(valeur));
    if (texte === null) return undefined;
    const min = priorites.lireDuree(texte);
    if (min === null) { toast(t("priorites.illisible")); return undefined; }
    return min;
  };
  const reponse = lire(t("priorites.reponsePrompt"), depart.reponse);
  if (reponse === undefined) return null;
  const rectification = lire(t("priorites.rectificationPrompt"), depart.rectification);
  if (rectification === undefined) return null;
  return { code, reponse, rectification };
}
function modifierPriorite(id) {
  const l = priorites.liste();
  const i = l.findIndex((p) => p.id === id);
  if (i < 0) return;
  const nouveau = demanderPriorite(l[i]);
  if (!nouveau) return;
  l[i] = { ...l[i], ...nouveau };
  priorites.sauver(l);
  rendrePriorites();
}
$("#priorite-ajouter").onclick = () => {
  const l = priorites.liste();
  const nouveau = demanderPriorite({ code: String(l.length), reponse: null, rectification: null });
  if (!nouveau) return;
  priorites.sauver([...l, { id: `p-${Date.now()}`, ...nouveau }].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })));
  rendrePriorites();
};
appuiLongSur($("#liste-priorites"), "li[data-id]", (li, x, y) => {
  const p = priorites.trouver(li.dataset.id);
  if (!p) return;
  menuContextuel([
    ["✎", t("appui.modifier"), () => modifierPriorite(p.id)],
    ["🗑", t("commun.supprimer"), () => {
      if (!confirm(t("priorites.supprimerConfirm", { code: p.code }))) return;
      priorites.sauver(priorites.liste().filter((x) => x.id !== p.id));
      rendrePriorites();
    }, true],
  ], x, y);
});

// ---------- 🔔 Notifications des WO en retard ----------
$("#notifications-activer").onclick = async () => {
  const etat = await autoriserNotifications();
  toast(t(`notifications.${etat}`));
  majValeurs();
};

// ---------- Données ----------
// 💾 Sauvegarde complète / restauration (les anciens fichiers « carnet » sont encore acceptés).
$("#sauvegarde-maintenant").onclick = async () => { await sauvegarde.sauvegarder(); majValeurs(); };
$("#sauvegarde-restaurer").addEventListener("change", async (e) => {
  const fichier = e.target.files[0];
  e.target.value = "";
  if (!fichier) return;
  try {
    const texte = await fichier.text();
    if (JSON.parse(texte).format === "carnet-st") { toast(t("carnet.importes", { n: String(await carnet.importer(fichier)) })); return; }
    if (await sauvegarde.restaurer(fichier)) { toast(t("sauvegarde.restauree")); setTimeout(() => location.reload(), 1200); }
  } catch (err) { alert(err.message); }
});
$("#rappel-sauvegarde").onchange = (e) => { ecrireLocal("rappel-sauvegarde", e.target.value); sauvegarde.majRappel(); };
$("#sources-exporter").onclick = () => exporterSources();
$("#effacer-historique").onclick = () => {
  if (!confirm(t("conv.effacerToutConfirm"))) return;
  quandConversationsEffacees();
  toast(t("reglages.conversationsEffacees"));
};

/** Démarrage. callbacks : { iaChange(actif), conversationsEffacees() } */
export function initReglages({ iaChange, conversationsEffacees }) {
  quandIaChange = iaChange;
  quandConversationsEffacees = conversationsEffacees;
  rendreLangues();
  window.addEventListener("langue", () => { rendreLangues(); majValeurs(); majAgent(); });
  const alerte = sens.verifierPlantage?.();
  if (alerte) { $("#sens-etat").className = "reglages-note ko"; $("#sens-etat").textContent = alerte; }
}
