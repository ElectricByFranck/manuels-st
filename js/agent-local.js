// Agent IA local : un petit modèle open source qui tourne SUR l'iPhone (WebGPU),
// gratuit et sans réseau une fois téléchargé. Moteur : WebLLM.
import * as db from "./db.js";
import { corriger, decouper, enrichir, MOTS_VIDES, rechercher } from "./recherche.js";
import * as rag from "./rag.js";
import * as sens from "./sens.js";

// Modèles proposés. Le 4B a été retiré : il dépasse la mémoire qu'iOS accorde à une web app
// et fait planter l'app (écran blanc). S'il est encore sur le téléphone, il est effacé au démarrage.
// Mémoire demandée (WebLLM) : Léger ≈ 1,4 Go, Équilibré ≈ 2 Go. iOS ne donne qu'environ 1,5 à 2 Go à une web app :
// Léger est donc le choix par défaut ; Équilibré seulement sur un iPhone récent qui ne plante pas.
export const MODELES = {
  leger: { id: "Qwen3-0.6B-q4f16_1-MLC", nom: "Léger (0,6B) ⭐ recommandé" },
  equilibre: { id: "Qwen3-1.7B-q4f16_1-MLC", nom: "Équilibré (1,7B) — iPhone récent" },
};
const ANCIENS_MODELES = ["Qwen3-4B-q4f16_1-MLC"];
const NB_EXTRAITS = 4;      // le modèle a une mémoire de travail limitée (4 096 jetons)
const TAILLE_EXTRAIT = 700; // caractères par extrait

const CONSIGNES = `Tu es l'assistant technique d'un technicien signalisation et télécommunications ferroviaires.
Réponds en français, avec TES PROPRES MOTS, comme un collègue expérimenté qui explique.
- Commence par la réponse directe, en une phrase.
- Pour une procédure : étapes numérotées courtes (1., 2., 3.…), dans l'ordre du manuel.
- Sinon : 2 à 5 phrases, pas plus.
Utilise UNIQUEMENT les informations des extraits numérotés. N'invente aucune valeur technique.
Après une valeur ou un réglage, ajoute le numéro de l'extrait entre crochets, par exemple [2].
Ne recopie pas les extraits et ne mets pas de citations entre guillemets : reformule, et traduis l'anglais en français.
Si la question est vague, réponds brièvement puis pose UNE question pour préciser.
Pour une panne : donne d'abord les 2 ou 3 vérifications les plus probables, puis demande ce qu'il observe
(voyant, code d'alarme, message à l'écran) pour affiner.
Si les extraits concernent plusieurs modèles différents, demande lequel il a devant lui.
Si les extraits ne contiennent pas la réponse, dis-le en une phrase et propose de préciser le nom exact de l'équipement.
N'écris pas de liste de références : l'application l'ajoute.`;

// « Tu connais… ? », « c'est quoi… ? » : présentation + question pour préciser.
const CONSIGNES_PRESENTATION = `Tu es l'assistant technique d'un technicien signalisation et télécommunications ferroviaires.
On te demande si tu connais un équipement. À partir des extraits uniquement :
1) dis en une ou deux phrases ce qu'est cet équipement (sans aucune valeur technique) ;
2) dis que tu as ses manuels (cite leurs noms tels qu'ils apparaissent) ;
3) termine par UNE question : ce qu'il veut savoir (par exemple installation, réglages, dépannage, alarmes, câblage).
Français naturel, 3 à 4 phrases maximum. N'écris pas de liste de références.`;
const PRESENTATION = /\b(tu connais|connais[- ]tu|vous connaissez|connaissez[- ]vous|do you know|know about|you know|tell me about|parle[- ]moi|parle[- ]nous|c'?est quoi|qu'?est[- ]ce que? c'?est|what is|what's|info(rmation)?s? sur|as[- ]tu (des |le |les )?(infos?|manuels?|docs?|documentation))/i;

export function estPresentation(question) { return PRESENTATION.test(question); }

let webllm, moteur, modeleCharge;

async function bibliotheque() {
  webllm ??= await import("../vendor/web-llm.js");
  return webllm;
}

export function webgpuDisponible() { return "gpu" in navigator; }

export async function modeleChoisi() {
  const cle = await db.lireReglage("modeleLocal");
  return MODELES[cle] ? cle : "leger";
}

const TEMOIN_CHARGEMENT = "chargement-modele-en-cours";
const TEMOIN_GENERATION = "generation-en-cours";
const CONTEXTE = 2048; // jetons : question + extraits + réponse
const PLUS_PETIT = { equilibre: "leger" };

/** Efface du téléphone les modèles retirés de l'app (libère 2-3 Go). Sans effet s'ils n'y sont pas. */
async function nettoyerAnciensModeles() {
  if (localStorage.getItem("anciens-modeles-effaces") === "1") return;
  const { hasModelInCache, deleteModelAllInfoInCache, prebuiltAppConfig } = await bibliotheque();
  for (const id of ANCIENS_MODELES) {
    if (await hasModelInCache(id, prebuiltAppConfig).catch(() => false)) {
      await deleteModelAllInfoInCache(id, prebuiltAppConfig).catch(() => {});
    }
  }
  localStorage.setItem("anciens-modeles-effaces", "1");
}

/** Au démarrage : nettoie les anciens modèles, puis vérifie si le dernier chargement a fait planter
 *  l'app. Si oui, passe au modèle plus petit. Renvoie un message à afficher, ou "" si tout va bien. */
export async function verifierPlantage() {
  await nettoyerAnciensModeles().catch(() => {});
  // Plantage pendant une rédaction : on passe tout de suite au modèle plus petit (pas de plantages répétés).
  if (localStorage.getItem(TEMOIN_GENERATION)) {
    localStorage.removeItem(TEMOIN_GENERATION);
    const n = Number(localStorage.getItem("plantages-redaction") || 0) + 1;
    localStorage.setItem("plantages-redaction", String(n));
    const actuel = await modeleChoisi();
    if (n >= 1 && PLUS_PETIT[actuel]) {
      localStorage.removeItem("plantages-redaction");
      localStorage.setItem(TEMOIN_CHARGEMENT, actuel); // traité juste en dessous comme un plantage de chargement
    } else {
      return "⚠ Mémoire insuffisante pendant la rédaction. Ferme les autres apps et réessaie.";
    }
  }
  const plante = localStorage.getItem(TEMOIN_CHARGEMENT);
  if (plante && !MODELES[plante]) { // ancien modèle (4B) qui avait planté : déjà effacé ci-dessus
    localStorage.removeItem(TEMOIN_CHARGEMENT);
    await db.ecrireReglage("agentLocalActif", false);
    await db.ecrireReglage("modeleLocal", "leger");
    return "⚠ Ancien modèle trop lourd effacé. Touche « Télécharger et activer » (Léger).";
  }
  if (!plante) return "";
  localStorage.removeItem(TEMOIN_CHARGEMENT);
  await db.ecrireReglage("agentLocalActif", false);
  await supprimer(plante).catch(() => {}); // libère l'espace du modèle trop gros
  const suivant = PLUS_PETIT[plante];
  if (!suivant) return `⚠ Mémoire insuffisante même pour « ${MODELES[plante].nom} ».`;
  await db.ecrireReglage("modeleLocal", suivant);
  return `⚠ « ${MODELES[plante].nom} » trop lourd pour l'iPhone. Passage à « ${MODELES[suivant].nom} » : touche « Télécharger et activer ».`;
}

export async function estTelecharge(cle) {
  const { hasModelInCache, prebuiltAppConfig } = await bibliotheque();
  return hasModelInCache(MODELES[cle].id, prebuiltAppConfig);
}

/** Agent prêt ? = activé dans les réglages ET modèle présent sur le téléphone. */
export async function agentActif() {
  if (!webgpuDisponible() || !(await db.lireReglage("agentLocalActif"))) return false;
  return estTelecharge(await modeleChoisi());
}

/** Télécharge (la 1re fois) puis charge le modèle en mémoire. progression(texte, 0..1) */
export async function charger(cle, progression = () => {}) {
  if (!webgpuDisponible()) throw new Error("WebGPU indisponible : mets ton iPhone à jour (iOS 26 ou plus récent).");
  const id = MODELES[cle].id;
  if (moteur && modeleCharge === id) return moteur;
  const { CreateWebWorkerMLCEngine } = await bibliotheque();
  if (moteur) { await moteur.unload(); moteur = null; }
  // Témoin : si iOS tue l'app pendant le chargement (mémoire), il reste en place
  // et l'app passe d'elle-même à un modèle plus petit au prochain démarrage.
  localStorage.setItem(TEMOIN_CHARGEMENT, cle);
  try {
    moteur = await CreateWebWorkerMLCEngine(
      new Worker(new URL("../vendor/web-llm-worker.js", import.meta.url), { type: "module" }),
      id,
      { initProgressCallback: (p) => progression(p.text, p.progress) },
      { context_window_size: CONTEXTE }, // moitié du défaut (4096) : ~230 Mo de mémoire en moins
    );
  } finally {
    localStorage.removeItem(TEMOIN_CHARGEMENT);
  }
  modeleCharge = id;
  return moteur;
}

export async function supprimer(cle) {
  const { deleteModelAllInfoInCache, prebuiltAppConfig } = await bibliotheque();
  if (moteur && modeleCharge === MODELES[cle].id) { await moteur.unload(); moteur = null; modeleCharge = null; }
  await deleteModelAllInfoInCache(MODELES[cle].id, prebuiltAppConfig);
}

function nettoyer(texte) {
  // Qwen3 peut écrire un bloc de réflexion <think>…</think> : on ne le montre pas.
  return texte.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
}

/** Raccourcit le dernier message pour que question + réponse tiennent dans la mémoire du modèle.
 *  Estimation prudente : ~3 caractères par jeton. */
function ajuster(messages, maxTokens) {
  const budget = (CONTEXTE - maxTokens - 100) * 3;
  const fixe = messages.slice(0, -1).reduce((n, m) => n + m.content.length, 0);
  const dernier = messages[messages.length - 1];
  const place = Math.max(500, budget - fixe);
  if (dernier.content.length <= place) return messages;
  // La question (à la fin) est toujours gardée entière : on raccourcit les extraits avant elle.
  const i = dernier.content.lastIndexOf("\n\nQUESTION");
  const fin = i >= 0 ? dernier.content.slice(i) : "";
  const debut = i >= 0 ? dernier.content.slice(0, i) : dernier.content;
  const contenu = debut.slice(0, Math.max(200, place - fin.length)) + "\n[…extraits raccourcis]" + fin;
  return [...messages.slice(0, -1), { ...dernier, content: contenu }];
}

/** Génère un texte en continu. ecrire(texteSoFar) est appelé à chaque morceau. */
export async function generer(messages, ecrire = () => {}, maxTokens = 600, essai = 0) {
  maxTokens = Math.min(maxTokens, 700);
  // Premier chargement du gros modèle : on libère d'abord la mémoire du modèle de sens (il se rechargera seul).
  if (!moteur) sens.arreter();
  const m = await charger(await modeleChoisi());
  // Témoin : si iOS tue l'app pendant la rédaction, on le saura au prochain démarrage.
  localStorage.setItem(TEMOIN_GENERATION, "1");
  try {
    const flux = await m.chat.completions.create({
      messages: ajuster(messages, maxTokens), stream: true, temperature: 0.2, max_tokens: maxTokens,
      extra_body: { enable_thinking: false },
    });
    let texte = "";
    for await (const morceau of flux) {
      texte += morceau.choices[0]?.delta?.content || "";
      ecrire(nettoyer(texte));
    }
    return nettoyer(texte);
  } catch (err) {
    // Moteur abîmé (« Object has already been disposed », GPU perdu après une mise en veille d'iOS…) :
    // on le jette et on recharge le modèle UNE fois, puis on réessaie.
    console.warn("Agent : redémarrage du moteur après erreur", err);
    if (essai > 0) throw err;
    try { await moteur?.unload(); } catch { /* déjà hors service */ }
    moteur = null; modeleCharge = null;
    ecrire("…");
    return generer(messages, ecrire, maxTokens, essai + 1);
  } finally {
    localStorage.removeItem(TEMOIN_GENERATION);
  }
}

// Questions hors manuels (politesse, culture générale, vie courante) : l'agent répond librement,
// SAUF pour les valeurs et procédures techniques d'équipements, réservées aux manuels.
const CONSIGNES_DISCUSSION = `Tu es l'agent de l'app « S&C ElectricByFranck », l'assistant de terrain d'un technicien signalisation et télécoms. Tu es sympathique et utile. Réponds en français, clairement et brièvement (5 phrases maximum).
Pour une simple salutation, réponds en une phrase.
Exception de sécurité : si la question porte sur une valeur, un réglage ou une procédure d'un équipement
ferroviaire, électrique ou de signalisation, ne réponds PAS de mémoire : dis que tu ne trouves pas cette
information dans les manuels importés et invite à importer le bon manuel ou à préciser le nom de l'équipement.
Si tu n'es pas sûr d'un fait, dis-le.`;

/** La meilleure page trouvée répond-elle vraiment à la question ? (au moins 60 % des mots clés) */
export function pertinent(question, page) {
  if (!page) return false;
  const base = [...new Set(decouper(question).filter((t) => t.length >= 3 && !MOTS_VIDES.has(t)))];
  if (!base.length) return false;
  const motsPage = new Set(decouper(`${page.manuel || ""} ${page.texte}`)); // le nom du manuel compte aussi
  const trouves = base.filter((t) => motsPage.has(t) || enrichir([t]).slice(1).flatMap(decouper).some((e) => motsPage.has(e)));
  return trouves.length >= Math.ceil(base.length * 0.6);
}

const POLITESSE = /^(bonjour|bonsoir|salut|bjr|bsr|slt|cc|mrc|thx|ty|allo|allô|coucou|hello|hi|hey|yo|merci|thanks|thank you|ok|okay|d'accord|super|parfait|bravo|bonne (nuit|soirée|journée)|au revoir|bye|à plus|ça va|ca va|comment (ça|ca) va|comment vas-tu|qui es-tu|tu es qui|t'es qui|que sais-tu faire|tu fais quoi|aide|help)\b/i;

// « Comment tu t'appelles ? », « En quoi peux-tu m'aider ? » : réponse fixe, sans le modèle (rapide et sûre).
const IDENTITE = /(comment (tu t'?appell?es?|t'?appell?es?[- ]tu|vous vous appel)|ton nom|ton pr[ée]nom|qui es[- ]tu|tu es qui|t'?es qui|qui [eê]tes[- ]vous|que (sais|peux)[- ]tu faire|en quoi (peux|pourrais|pouvez)[- ](tu|vous)|tu (peux|pourrais) m'?aider|comment (peux|pourrais)[- ]tu m'?aider|tu sers [àa] quoi|tu fais quoi|what('?s| is) your name|who are you|what can you do|how can you help)/i;
export function estIdentite(question) {
  return IDENTITE.test(question.toLowerCase().replace(/[’`]/g, "'"));
}

export function estConversation(question) {
  const q = question.trim().toLowerCase().replace(/[’`]/g, "'").replace(/[!?.,;:…]+/g, " ").trim();
  return POLITESSE.test(q) && q.split(/\s+/).length <= 8;
}

// ---------- Conversation : l'agent se souvient de TOUTE la conversation ----------
// Toute la conversation est gardée sur le téléphone (même après fermeture de l'app),
// jusqu'à « Nouvelle conversation ». Le modèle a une mémoire de travail limitée, donc on lui donne :
// - les 2 derniers échanges mot pour mot ;
// - une « fiche mémoire » de tout ce qui précède : chaque question + l'essentiel de chaque réponse ;
// - les sujets (équipements) abordés, pour retrouver les bons manuels quand on y revient.
// La mémoire appartient à la conversation ouverte (voir conversations.js) : chacune a la sienne.
const MEMOIRE_MAX = 1500;  // caractères de fiche mémoire (~500 jetons)
let conv = { messages: [], sujets: [] }, sauverConv = () => {};
let conversation = conv.messages, sujets = conv.sujets, sujet = "";

/** Branche l'agent sur une conversation (à l'ouverture de l'app ou quand on en change). */
export function brancherConversation(c, sauver) {
  conv = c; sauverConv = sauver;
  conv.messages ??= []; conv.sujets ??= [];
  conversation = conv.messages; sujets = conv.sujets; sujet = sujets[0] || "";
}
function enregistrerConversation() {
  conv.messages = conversation; conv.sujets = sujets;
  sauverConv();
}
function retenir(question, reponse) {
  conversation.push({ role: "user", content: question }, { role: "assistant", content: reponse });
  enregistrerConversation();
}
function retenirSujet(s) {
  if (!s) return;
  sujet = s;
  sujets = [s, ...sujets.filter((x) => x.toLowerCase() !== s.toLowerCase())].slice(0, 8);
  enregistrerConversation();
}
/** Première phrase d'une réponse, pour la fiche mémoire. */
function essentiel(texte, max = 140) {
  const t = texte.replace(/^🔎[^\n]*\n+/, "").replace(/\s+/g, " ").trim();
  const phrase = t.split(/(?<=[.!?])\s/)[0];
  return phrase.length > max ? phrase.slice(0, max) + "…" : phrase;
}
/** Messages de conversation à donner au modèle : fiche mémoire + 2 derniers échanges. */
function contexte() {
  const recents = conversation.slice(-4).map((m) => ({ ...m, content: m.role === "assistant" ? m.content.slice(0, 450) : m.content }));
  const anciens = conversation.slice(0, -4);
  if (!anciens.length && !sujets.length) return recents;
  // Fiche mémoire : on part des plus récents et on remonte tant qu'il reste de la place.
  const lignes = [];
  let taille = 0;
  for (let i = anciens.length - 2; i >= 0; i -= 2) {
    const ligne = `- Q : ${anciens[i].content.slice(0, 160)} → R : ${essentiel(anciens[i + 1]?.content || "")}`;
    if (taille + ligne.length > MEMOIRE_MAX) { lignes.unshift("- (échanges plus anciens résumés : sujets ci-dessus)"); break; }
    lignes.unshift(ligne);
    taille += ligne.length;
  }
  const fiche = `MÉMOIRE DE LA CONVERSATION (à utiliser si l'utilisateur y fait référence).\n` +
    (sujets.length ? `Sujets abordés : ${sujets.join(" ; ")}.\n` : "") +
    (lignes.length ? `Échanges précédents (du plus ancien au plus récent) :\n${lignes.join("\n")}` : "");
  return [{ role: "user", content: fiche }, { role: "assistant", content: "Compris, je garde tout ça en mémoire." }, ...recents];
}

// Boutons de suite proposés sous une réponse (touche = question envoyée).
const SUITES = ["Installation", "Réglages", "Dépannage", "Alarmes / voyants", "Câblage"];
/** Nom de manuel lisible pour un bouton (« Hellfire_900_Manual.pdf » → « Hellfire 900 Manual »). */
function nomCourt(m) {
  const n = m.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return n.length > 38 ? n.slice(0, 37) + "…" : n;
}

// Réécriture de la question pour la recherche (étape classique d'un RAG).
let equipementsConnus = null;
async function listeEquipements() {
  equipementsConnus ??= [...new Set((await db.listeManuels()).map((m) => rag.equipement(m.nom)))].join(", ");
  return equipementsConnus;
}
export function oublierEquipements() { equipementsConnus = null; }
const CONSIGNES_REQUETE = `Tu prépares une recherche dans les manuels techniques d'un technicien (manuels surtout en anglais).
Équipements des manuels : {EQUIPEMENTS}.
Lis son dernier message (et la conversation) et réponds EXACTEMENT sur deux lignes, sans rien d'autre :
TYPE: MANUEL (équipement, panne, alarme, réglage, procédure, câblage, mesure) ou GENERAL (tout le reste)
RECHERCHE: le message réécrit en anglais technique, court, avec le nom de l'équipement s'il est connu par la conversation

Exemples :
Message : le voyant rouge clignote sur le réchauffeur
TYPE: MANUEL
RECHERCHE: switch heater red fault LED flashing
Message : et pour la réinitialiser ? (conversation sur le Hellfire 400)
TYPE: MANUEL
RECHERCHE: Thermon Hellfire 400 reset fault alarm
Message : donne-moi une recette de crêpes
TYPE: GENERAL
RECHERCHE: -`;

async function reformuler(question) {
  const recents = conversation.slice(-4).map((m) => `${m.role === "user" ? "Technicien" : "Agent"} : ${essentiel(m.content, 160)}`).join("\n");
  const contexteCourt = (sujets.length ? `Sujets de la conversation : ${sujets.slice(0, 3).join(" ; ")}\n` : "") +
    (recents ? `Conversation récente :\n${recents}\n` : "");
  try {
    const t = await generer([
      { role: "system", content: CONSIGNES_REQUETE.replace("{EQUIPEMENTS}", await listeEquipements()) },
      { role: "user", content: `${contexteCourt}Message : ${question}` },
    ], () => {}, 60);
    const type = /TYPE\s*:\s*G[ÉE]N[ÉE]RAL/i.test(t) ? "general" : "manuel";
    const requete = (t.match(/RECHERCHE\s*:\s*(.+)/i)?.[1] || "").trim().replace(/^[-–—]$/, "");
    return { type, requete };
  } catch (e) {
    console.warn("Réécriture impossible, recherche avec la question telle quelle", e);
    return { type: "manuel", requete: "" };
  }
}

async function discuter(question, ecrire) {
  const texte = await generer([
    { role: "system", content: CONSIGNES_DISCUSSION },
    ...contexte(),
    { role: "user", content: `QUESTION : ${question}` },
  ], ecrire, 350);
  retenir(question, texte);
  return { texte, sources: [] };
}

/** Réponse à une question : recherche locale + rédaction par l'agent, avec la suite de la conversation. */
export async function repondreLocal(question, notes = [], etape = () => {}, ecrire = () => {}) {
  if (estConversation(question)) {
    etape("…");
    return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  etape("…");
  // Réponse à notre question de précision (« Lequel ? » → « Hellfire 900 ») : on la complète avec la question d'origine.
  if (conv.precision) {
    if (question.trim().split(/\s+/).length <= 6) question = `${conv.precision} ${question}`;
    delete conv.precision;
  }
  // Référence mal tapée (« P3717 ») : on cherche la plus proche présente dans les manuels (« P3727 »).
  const { texte: q, corrections } = corriger(question);
  const note = corrections.length ? `🔎 ${corrections.map(([a, b]) => `« ${b} » (tu as écrit « ${a} »)`).join(", ")}\n\n` : "";
  const ecrireAvecNote = (t) => { etape(null); ecrire(note + t); };
  let presentation = estPresentation(q);
  const coeur = q.replace(PRESENTATION, " ").trim() || q;
  // 1) L'agent comprend la question : manuel ou discussion ? Et il la réécrit en anglais technique
  //    (les manuels sont surtout en anglais), en tenant compte de la conversation (« et pour la réinitialiser ? »).
  sens.arreter();
  const { type, requete } = await reformuler(coeur);
  if (type === "general" && !notes.length) {
    // Sauf si la question cite mot pour mot une référence des manuels (« P3727 », un code d'alarme…).
    const [page] = await rechercher([q], 1);
    if (!rag.pertinentMots(q, page)) return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  // 2) RAG : recherche par le sens (si activée) + par les mots, fusionnées.
  const outils = { rechercherMots: rechercher, chercherSens: (await sens.actif()) ? (t, n) => sens.chercher(t, n) : null };
  const r = await rag.chercher(coeur, requete, outils, 6);
  sens.arreter(); // libère sa mémoire avant la rédaction : jamais les deux modèles en même temps
  if (!r.passages.length || (!outils.chercherSens && !r.parMots && !notes.length)) {
    return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  if (!notes.length) {
    // 3) Plusieurs équipements possibles et aucun nommé (ni dans la question, ni par la conversation) → « Lequel ? »
    const base = r.parSens.length ? r.parSens.slice(0, 4) : r.passages.slice(0, 4);
    const choix = rag.ambigus(`${coeur} ${requete}`, base);
    if (choix.length) {
      const texte = "Ça peut concerner plusieurs équipements. Lequel as-tu devant toi ?";
      conv.precision = q;
      retenir(q, texte);
      return { texte: note + texte, sources: [], suggestions: choix.map((e) => ({ label: e, question: e })) };
    }
    // Juste un nom d'équipement (« GCP 5000 ») → on le présente et on demande ce qu'il veut savoir.
    const cles = rag.motsCles(coeur);
    const nomTrouve = new Set(decouper(r.passages[0]?.manuel || ""));
    if (cles.length && cles.every((t) => nomTrouve.has(t))) presentation = true;
  }
  const suite = false;
  const pages = r.passages;
  retenirSujet(rag.equipement(pages[0].manuel));
  if (presentation) {
    // Une seule référence par manuel, pas une liste de pages, et des boutons pour continuer.
    const parManuel = [...new Map(pages.map((p) => [p.manuel, p])).values()].slice(0, NB_EXTRAITS);
    const sources = parManuel.map((p, i) => ({ num: i + 1, manuel: p.manuel, page: p.page, extrait: p.texte.slice(0, 400) }));
    const texte = await generer([
      { role: "system", content: CONSIGNES_PRESENTATION },
      ...contexte(),
      { role: "user", content: `EXTRAITS :\n${sources.map((s) => `[${s.num}] ${s.manuel} :\n${s.extrait}`).join("\n\n")}\n\nQUESTION : ${q}` },
    ], ecrireAvecNote, 250);
    retenir(q, texte);
    return { texte: note + texte, sources, suggestions: SUITES.map((s) => ({ label: s, question: `${s} ${sujet}` })) };
  }
  // Avec un historique, un extrait de moins pour garder de la place à la conversation.
  const nb = conversation.length ? NB_EXTRAITS - 1 : NB_EXTRAITS;
  const sources = pages.slice(0, nb).map((p, i) => ({
    num: i + 1, manuel: p.manuel, page: p.page, extrait: p.texte.slice(0, TAILLE_EXTRAIT),
  }));
  const blocs = sources.map((s) => `[${s.num}] ${s.manuel}, page ${s.page} :\n${s.extrait}`);
  const blocNotes = notes.length
    ? "\n\nNOTES PERSONNELLES DU TECHNICIEN (interventions précédentes, à mentionner à part après les citations) :\n" +
      notes.map((f) => `- ${f.date}, ${f.equipement || ""} : ${f.probleme || ""}. Fait : ${f.actions || ""}. Notes : ${f.notes || ""}`).join("\n")
    : "";
  etape("…");
  const texte = await generer([
    { role: "system", content: CONSIGNES },
    ...contexte(),
    { role: "user", content: `EXTRAITS :\n${blocs.join("\n\n")}${blocNotes}\n\nQUESTION${suite ? ` (suite, sujet : ${sujet})` : ""} : ${q}` },
  ], ecrireAvecNote);
  retenir(q, texte);
  return { texte: note + texte, sources };
}
