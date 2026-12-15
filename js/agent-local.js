// Agent IA : rédige les réponses à partir des manuels et de tes résolutions (RAG). Le modèle tourne EN LIGNE,
// gratuitement (agent-cloud.js, Google Gemini) : plus aucun modèle de discussion sur l'iPhone, donc plus de plantage.
import * as db from "./db.js";
import { corriger, decouper, enrichir, MOTS_VIDES, rechercher } from "./recherche.js";
import * as rag from "./rag.js";
import * as sens from "./sens.js";
import * as cloud from "./agent-cloud.js";
import { RESOLUTIONS } from "./memoire.js";

const NB_EXTRAITS = 4;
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
Un extrait marqué « TON EXPÉRIENCE » est une solution que le technicien a lui-même validée sur le terrain :
s'il correspond au problème, commence par elle (« La dernière fois, … a réglé le problème [n] »), puis complète avec les manuels.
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

/**
 * Ancien agent sur le téléphone (WebLLM, retiré) : on efface son modèle (≈ 1 Go) et ses réglages, une seule fois.
 * Ne touche ni à la recherche par le sens (« sens-1 », « transformers-cache ») ni aux données.
 */
export async function supprimerModelesTelephone() {
  if (localStorage.getItem("modeles-telephone-effaces") === "1") return false;
  let efface = false;
  for (const cle of await caches.keys()) {
    if (cle.startsWith("webllm")) { await caches.delete(cle); efface = true; }
  }
  for (const nom of ["webllm/model", "webllm/config", "webllm/wasm"]) indexedDB.deleteDatabase(nom);
  await db.ecrireReglage("agentLocalActif", false).catch(() => {});
  for (const t of ["chargement-modele-en-cours", "generation-en-cours", "plantages-redaction", "anciens-modeles-effaces"]) localStorage.removeItem(t);
  localStorage.setItem("modeles-telephone-effaces", "1");
  return efface;
}

/** Agent prêt ? = clé Groq enregistrée ET réseau. */
export function agentActif() {
  return cloud.disponible();
}

/** Génère un texte en continu (en ligne). ecrire(texteSoFar) est appelé à chaque morceau. rapide = petit modèle. */
export function generer(messages, ecrire = () => {}, maxTokens = 600, rapide = false) {
  return cloud.generer(messages, ecrire, Math.min(maxTokens, 2000), rapide);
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
    ], () => {}, 60, true);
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
export async function repondreLocal(question, _inutilise = [], etape = () => {}, ecrire = () => {}) {
  const notes = []; // plus aucune note personnelle : seuls les passages des manuels sont envoyés à l'agent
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
  const { type, requete } = await reformuler(coeur);
  if (type === "general" && !notes.length) {
    // Sauf si la question cite mot pour mot une référence des manuels (« P3727 », un code d'alarme…).
    const [page] = await rechercher([q], 1);
    if (!rag.pertinentMots(q, page)) return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  // 2) RAG : recherche par le sens (si activée) + par les mots, fusionnées.
  const outils = { rechercherMots: rechercher, chercherSens: (await sens.actif()) ? (t, n) => sens.chercher(t, n) : null };
  const enLigne = await cloud.disponible();
  const r = await rag.chercher(coeur, requete, outils, enLigne ? 8 : 6);

  if (!r.passages.length || (!outils.chercherSens && !r.parMots && !notes.length)) {
    return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  if (!notes.length) {
    // 3) Plusieurs équipements possibles et aucun nommé (ni dans la question, ni par la conversation) → « Lequel ? »
    // (Tes résolutions ne comptent pas comme un équipement de plus.)
    const base = (r.parSens.length ? r.parSens : r.passages).filter((p) => p.manuel !== RESOLUTIONS).slice(0, 4);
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
  const premierManuel = pages.find((p) => p.manuel !== RESOLUTIONS);
  const equipementTrouve = premierManuel ? rag.equipement(premierManuel.manuel) : "";
  if (equipementTrouve) retenirSujet(equipementTrouve);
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
  const nb = enLigne ? 6 : conversation.length ? NB_EXTRAITS - 1 : NB_EXTRAITS;
  const sources = pages.slice(0, nb).map((p, i) => ({
    num: i + 1, manuel: p.manuel, page: p.page, extrait: p.texte.slice(0, TAILLE_EXTRAIT),
  }));
  const blocs = sources.map((s) => s.manuel === RESOLUTIONS
    ? `[${s.num}] TON EXPÉRIENCE (résolution validée par le technicien) :\n${s.extrait}`
    : `[${s.num}] ${s.manuel}, page ${s.page} :\n${s.extrait}`);
  etape("…");
  const texte = await generer([
    { role: "system", content: CONSIGNES },
    ...contexte(),
    { role: "user", content: `EXTRAITS :\n${blocs.join("\n\n")}\n\nQUESTION${suite ? ` (suite, sujet : ${sujet})` : ""} : ${q}` },
  ], ecrireAvecNote);
  retenir(q, texte);
  // probleme : l'app demandera « Ça a réglé le problème ? » sous cette réponse.
  return { texte: note + texte, sources, probleme: true, equipement: equipementTrouve };
}
