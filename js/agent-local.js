// © 2026 ElectricByFranck · S&C ElectricByFranck · réf. d'origine EBF-24AD-74AA-AFC7 · PolyForm Noncommercial 1.0.0
// Agent IA : rédige les réponses à partir des manuels et de tes résolutions (RAG). Le modèle tourne EN LIGNE,
// gratuitement (agent-cloud.js, Google Gemini) : plus aucun modèle de discussion sur l'iPhone, donc plus de plantage.
import * as db from "./db.js";
import { corriger, decouper, enrichir, MOTS_VIDES, rechercher } from "./recherche.js";
import * as rag from "./rag.js";
import * as sens from "./sens.js";
import * as cloud from "./agent-cloud.js";
// Ancien pseudo-manuel de la Mémoire : tes notes personnelles ne sont JAMAIS envoyées à l'IA (écartées ci-dessous).
const RESOLUTIONS = "Mes résolutions";

const NB_EXTRAITS = 4;

// ---------- Langue : l'agent répond dans la langue du technicien (français ou anglais seulement) ----------
const MOTS_EN = new Set("the is are was what how why where which who when does do did can could should would i my me it its this that these there on in of to and with not no yes please thanks hello hi need want reset alarm fault light board labels label manual settings setting wiring show give list all about meaning mean".split(" "));
const MOTS_FR = new Set("le la les est sont était quoi comment pourquoi où quel quelle quels qui quand je mon ma mes ça ce cette il elle sur dans de du des et avec pas non oui merci bonjour salut faut veux une un voyant panne carte réglage réglages donne tous toutes liste câblage manuel étiquettes signifie".split(" "));
/** "fr" ou "en" selon les mots du message ; sinon la langue déjà utilisée dans la conversation. */
export function langueDe(texte, defaut = "fr") {
  let en = 0, fr = 0;
  for (const m of texte.toLowerCase().replace(/[’']/g, " ").split(/[^a-zàâçéèêëîïôûùüÿœ]+/)) {
    if (MOTS_EN.has(m)) en++;
    if (MOTS_FR.has(m)) fr++;
  }
  if (/[àâçéèêëîïôûùœ]/i.test(texte)) fr++;
  return en > fr ? "en" : fr > en ? "fr" : defaut;
}
let langue = "fr";
/** Langue de la conversation ouverte (pour les messages de l'app : « Lequel ? », questions de la Mémoire…). */
export const langueActuelle = () => langue;
const t = (fr, en) => (langue === "en" ? en : fr);
function consigneLangue() {
  return langue === "en"
    ? "LANGUE DE LA RÉPONSE : ANGLAIS. Write your whole answer in English."
    : "LANGUE DE LA RÉPONSE : FRANÇAIS. Écris toute ta réponse en français.";
}
const AUTRE_MODELE = "Oui, réponds avec le manuel le plus proche :";
const INTERROGATIFS = /\b(comment|pourquoi|quel|quelle|quels|quelles|quand|combien|où|est-ce|peux-tu|how|why|what|which|when|where|can|could|does|do|is|are)\b/i;
/** Courte réponse à une question de l'agent (« le Hellfire 900 »), pas une nouvelle question. */
const estReponseCourte = (t) => !/\?\s*$/.test(t) && !INTERROGATIFS.test(t) && t.trim().split(/\s+/).length <= 5;
const TAILLE_EXTRAIT = 700; // caractères par extrait

const CONSIGNES = `Tu es l'assistant technique d'un professionnel de terrain (maintenance, électricité, mécanique, instrumentation, télécoms, ferroviaire…).
Réponds dans la LANGUE demandée plus bas (français ou anglais), avec TES PROPRES MOTS, comme un collègue expérimenté qui explique.
RÈGLE N°1 : réponds EXACTEMENT à la question posée, et à rien d'autre.
- Première phrase = la réponse directe à la question (la valeur, le réglage, l'étape, le oui/non demandé).
- N'ajoute AUCUNE information que la question ne demande pas : pas de conseils annexes, pas d'autres réglages,
  pas d'avertissements génériques, pas de résumé de l'équipement.
- Pour une procédure demandée : étapes numérotées courtes (1., 2., 3.…), dans l'ordre du manuel, TOUTES les étapes.
- Pour une liste demandée (« tous les… », « quels sont les… », « liste », « chaque… ») : donne la liste COMPLÈTE de tout
  ce que les extraits contiennent sur la question (chaque élément, sans en omettre ni résumer), de préférence en tableau
  (ex. Voyant | État | Signification), regroupée par module ou carte si les extraits en distinguent plusieurs.
  Une liste incomplète est une erreur.
- Sinon : 1 à 4 phrases, pas plus.
Les extraits viennent d'une recherche automatique : certains peuvent ne PAS concerner la question. Ignore-les.
Utilise UNIQUEMENT les informations des extraits qui répondent à la question. N'invente aucune valeur technique.
Après une valeur ou un réglage, ajoute le numéro de l'extrait entre crochets, par exemple [2].
Ne recopie pas les extraits et ne mets pas de citations entre guillemets : reformule, et traduis les extraits dans la langue de la réponse.
Si la question est vraiment vague, ne devine pas : pose UNE question courte pour préciser.
Si on te décrit une panne sans demander autre chose : les 2 ou 3 vérifications les plus probables, puis demande
ce qu'il observe (voyant, code d'alarme, message à l'écran).
Si les extraits concernent plusieurs modèles différents, demande lequel il a devant lui.
Si aucun extrait ne répond à la question, dis-le en une phrase et propose de préciser le nom exact de l'équipement.
Un extrait marqué « TON EXPÉRIENCE » est une solution que le technicien a lui-même validée sur le terrain :
s'il correspond au problème, commence par elle (« La dernière fois, … a réglé le problème [n] »), puis complète avec les manuels.
N'écris pas de liste de références : l'application l'ajoute.`;

// « Tu connais… ? », « c'est quoi… ? » : présentation + question pour préciser.
const CONSIGNES_PRESENTATION = `Tu es l'assistant technique d'un professionnel de terrain (maintenance, électricité, mécanique, instrumentation, télécoms, ferroviaire…).
On te demande si tu connais un équipement. À partir des extraits uniquement :
1) dis en une ou deux phrases ce qu'est cet équipement (sans aucune valeur technique) ;
2) dis que tu as ses manuels (cite leurs noms tels qu'ils apparaissent) ;
3) termine par UNE question : ce qu'il veut savoir (par exemple installation, réglages, dépannage, alarmes, câblage).
Langage naturel, 3 à 4 phrases maximum. N'écris pas de liste de références.`;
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
  if (!rapide && messages[0]?.role === "system") {
    messages = [{ ...messages[0], content: `${messages[0].content}\n${consigneLangue()}` }, ...messages.slice(1)];
  }
  return cloud.generer(messages, ecrire, Math.min(maxTokens, 4000), rapide);
}

// Questions hors manuels (politesse, culture générale, vie courante) : l'agent répond librement,
// SAUF pour les valeurs et procédures techniques d'équipements, réservées aux manuels.
const CONSIGNES_DISCUSSION = `Tu es l'agent de l'app « S&C ElectricByFranck », l'assistant de terrain d'un professionnel technique. Tu es sympathique et utile. Réponds clairement et brièvement (5 phrases maximum).
Pour une simple salutation, réponds en une phrase.
Exception de sécurité : si la question porte sur une valeur, un réglage ou une procédure d'un équipement
technique, ne réponds PAS de mémoire : dis que tu ne trouves pas cette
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
/** Échange gardé par l'app elle-même (réponse arrêtée par ■ Stop) : l'agent s'en souvient aussi. */
export function retenirEchange(question, reponse) {
  const n = conversation.length;
  if (n >= 2 && conversation[n - 2].content === question) return; // déjà retenu
  retenir(question, reponse);
}
/** ↻ Réessayer / ✎ Modifier : l'agent oublie le dernier échange (s'il l'avait retenu). */
export function oublierDernierEchange(question) {
  const n = conversation.length;
  // Seulement si c'est bien cette question (une erreur ou une réponse fixe n'est pas retenue par l'agent).
  const meme = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (n >= 2 && conversation[n - 1].role === "assistant" && conversation[n - 2].role === "user" &&
    (meme(conversation[n - 2].content, question) || conversation[n - 2].content.includes(question))) {
    conversation.splice(n - 2, 2);
    enregistrerConversation();
  }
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
  // La toute dernière réponse est donnée en entier (jusqu'à 2000 caractères) : la suite s'y rapporte souvent.
  const recents = conversation.slice(-4).map((m, i, l) => ({ ...m,
    content: m.role === "assistant" ? m.content.slice(0, i === l.length - 1 ? 2000 : 450) : m.content }));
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
  const fiche = `MÉMOIRE DE LA CONVERSATION.\n` +
    `La nouvelle question peut être la SUITE de ces échanges (réponse à ta question, précision, renvoi « il », « ça », « et pour… ») : ` +
    `alors sers-toi de ce contexte (même équipement, même problème). Ou c'est un NOUVEAU sujet : alors ignore ce contexte. ` +
    `Dans les deux cas, réponds seulement à la nouvelle question.\n` +
    (sujets.length ? `Sujets abordés : ${sujets.join(" ; ")}.\n` : "") +
    (lignes.length ? `Échanges précédents (du plus ancien au plus récent) :\n${lignes.join("\n")}` : "");
  return [{ role: "user", content: fiche }, { role: "assistant", content: "Compris, je garde tout ça en mémoire." }, ...recents];
}

// Boutons de suite proposés sous une réponse (touche = question envoyée).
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
Lis son dernier message et la conversation. Décide d'abord : ce message est-il la SUITE de la conversation
(réponse à une question de l'agent, précision, renvoi « il », « ça », « et pour… », même équipement) ou un NOUVEAU sujet ?
Réponds EXACTEMENT sur deux lignes, sans rien d'autre :
TYPE: REPONSE si le message demande seulement de retravailler la DERNIÈRE RÉPONSE de l'agent, sans nouvelle information
(la traduire, la reformuler, la résumer, la répéter, la dire plus simplement, expliquer ce qu'elle voulait dire) ;
TYPE: REDACTION si le technicien donne SON PROPRE texte (notes, compte rendu, commentaire de work order, courriel…)
et veut qu'on le réécrive, le corrige ou le mette au propre ;
sinon MANUEL (équipement, panne, alarme, réglage, procédure, câblage, mesure) ou GENERAL (tout le reste)
RECHERCHE: le message réécrit en anglais technique, court. Si c'est une SUITE, ajoute l'équipement et le sujet de la
conversation. Si c'est un NOUVEAU sujet, n'ajoute rien de la conversation.

Exemples :
Message : le voyant rouge clignote sur le réchauffeur
TYPE: MANUEL
RECHERCHE: switch heater red fault LED flashing
Message : et pour la réinitialiser ? (conversation sur le Hellfire 400)
TYPE: MANUEL
RECHERCHE: Thermon Hellfire 400 reset fault alarm
Message : le 900 (l'agent venait de demander « Lequel as-tu devant toi ? » à propos du voyant rouge)
TYPE: MANUEL
RECHERCHE: Thermon Hellfire 900 red fault LED flashing
Message : comment régler la mise au point de la caméra ? (conversation sur le Hellfire 400)
TYPE: MANUEL
RECHERCHE: camera focus adjustment
Message : donne-moi une recette de crêpes
TYPE: GENERAL
RECHERCHE: -
Message : can you say that in English? (l'agent venait d'expliquer les voyants du Hellfire 900 en français)
TYPE: REPONSE
RECHERCHE: -
Message : je n'ai pas compris, explique plus simplement (juste après une réponse de l'agent)
TYPE: REPONSE
RECHERCHE: -
Message : mets ça en commentaire de WO : arrivé sur site chauffeur aiguille 3 en faute flamme, nettoyé allumeur, reset ok
TYPE: REDACTION
RECHERCHE: -
Message : reformule mon texte : la camera du quai 2 marche pas depuis hier on a changer le switch poe
TYPE: REDACTION
RECHERCHE: -
Message : et l'étape 3, je la fais comment exactement ? (conversation sur le reset du Hellfire 900)
TYPE: MANUEL
RECHERCHE: Thermon Hellfire 900 reset procedure step 3`;

async function reformuler(question) {
  // Dernière réponse de l'agent plus complète (400 caractères) : pour juger si le message s'y rapporte.
  const recents = conversation.slice(-4).map((m, i, l) => `${m.role === "user" ? "Technicien" : "Agent"} : ${
    i === l.length - 1 ? m.content.replace(/\s+/g, " ").slice(0, 400) : essentiel(m.content, 160)}`).join("\n");
  const contexteCourt = (sujets.length ? `Sujets de la conversation : ${sujets.slice(0, 3).join(" ; ")}\n` : "") +
    (recents ? `Conversation récente :\n${recents}\n` : "");
  try {
    const t = await generer([
      { role: "system", content: CONSIGNES_REQUETE.replace("{EQUIPEMENTS}", await listeEquipements()) },
      { role: "user", content: `${contexteCourt}Message : ${question}` },
    ], () => {}, 60, true);
    const type = /TYPE\s*:\s*R[ÉE]DACTION/i.test(t) ? "redaction" : /TYPE\s*:\s*R[ÉE]PONSE/i.test(t) ? "reponse"
      : /TYPE\s*:\s*G[ÉE]N[ÉE]RAL/i.test(t) ? "general" : "manuel";
    const requete = (t.match(/RECHERCHE\s*:\s*(.+)/i)?.[1] || "").trim().replace(/^[-–—]$/, "");
    return { type, requete };
  } catch (e) {
    if (e.arret) throw e; // ■ Stop : on n'enchaîne pas sur la recherche
    console.warn("Réécriture impossible, recherche avec la question telle quelle", e);
    return { type: "manuel", requete: "" };
  }
}

// Demande sur la RÉPONSE PRÉCÉDENTE (« traduis ce que tu viens de dire en anglais », « résume », « reformule ») :
// on retravaille cette réponse telle quelle, sans nouvelle recherche dans les manuels.
const SUR_REPONSE = /(tradui[st]|traduction|translat(e|ion)|\b(in|into|to) (english|french)\b|\ben (anglais|fran[çc]ais)\b|reformule|rephrase|r[ée]sume|summari[sz]e|redis[- ]le|r[ée]p[èe]te|repeat|say (that|it) again|plus simplement|more simply|simpler)/i;
const CONSIGNES_SUR_REPONSE = `Tu es l'assistant technique d'un technicien. Il te demande de retravailler TA RÉPONSE PRÉCÉDENTE
(la traduire, la reformuler, la résumer, la répéter, l'expliquer plus simplement). Fais exactement ce qu'il demande, sur cette réponse seulement :
garde le même sens, les mêmes valeurs, numéros, noms de voyants, références [1], [2]… et étapes.
N'ajoute aucune information nouvelle et ne fais pas de commentaire sur la demande. Pour une traduction, traduis tout fidèlement.`;
function derniereReponse() {
  for (let i = conversation.length - 1; i >= 0; i--) {
    if (conversation[i].role === "assistant") return conversation[i].content.replace(/^🔎[^\n]*\n+/, "");
  }
  return "";
}
export function estSurReponse(question) {
  return !!derniereReponse() && SUR_REPONSE.test(question) && question.trim().split(/\s+/).length <= 14;
}
async function surReponse(question, ecrire) {
  // Langue voulue : celle nommée dans la demande (« en anglais », « in French »), sinon celle de la demande.
  langue = /english|anglais/i.test(question) ? "en" : /french|fran[çc]ais/i.test(question) ? "fr" : langueDe(question, langue);
  conv.langue = langue;
  const texte = await generer([
    { role: "system", content: CONSIGNES_SUR_REPONSE },
    { role: "user", content: `RÉPONSE PRÉCÉDENTE :\n${derniereReponse()}\n\nDEMANDE : ${question}` },
  ], ecrire, 1200);
  retenir(question, texte);
  return { texte, sources: [] };
}

// Rédaction : le technicien donne SON texte mal formulé → réécrit proprement (comme le ferait Claude),
// ou en commentaire de rapport de work order. Aucun fait ajouté.
// Raccourci pour les demandes évidentes ; les autres sont reconnues par l'agent (TYPE: REDACTION).
const VERBE_REDAC = "(reformule|r[ée]dige|r[ée][ée]cri[st]|corrige|rewrite|reword|clean up|proofread)";
const REDACTION = new RegExp(
  `${VERBE_REDAC}.{0,25}\\b(mon|ma|mes|my|ce|cette|this)\\s+(texte|text|notes?|commentaire|comment|message|rapport|report|courriel|e-?mail)` +
  `|${VERBE_REDAC}[^:\\n?]{0,30}:` +                                   // « reformule : … »
  `|mets?[- ].{0,20}(au propre|en commentaire)` +                         // « mets ça au propre »
  `|(commentaire|comment)\\s+(de|du|pour|for)?\\s*(le |la |un |une |a |the )?(wo|work ?order|bon de travail)\\b` +
  `|\\b(wo|work ?order)\\s+comment`, "i");
const CONSIGNES_REDACTION = `Tu es un rédacteur technique pour un professionnel de terrain.
Il te donne SON texte, souvent mal formulé (notes prises sur le terrain, dictée, fautes, abréviations).
Réécris-le comme le ferait un excellent rédacteur : clair, correct, professionnel, facile à lire.
Règles :
- Garde TOUS les faits : équipements, emplacements, numéros, valeurs, heures, actions, résultats. N'invente RIEN :
  aucune cause, action, valeur ou conclusion qui n'est pas dans son texte. Si une info importante manque, ne la devine pas.
- Garde les termes techniques et les noms d'équipements tels quels (corrige seulement l'orthographe évidente).
- S'il demande un commentaire de work order (WO, bon de travail, rapport) : style rapport de maintenance,
  phrases courtes au passé composé, dans l'ordre : constat, diagnostic, intervention, résultat / état final,
  suivi requis (seulement s'il en parle). Pas de titre ni de formule de politesse.
- Sinon : même type de texte que le sien (note, courriel…), juste mieux écrit.
- Réponds UNIQUEMENT avec le texte réécrit, sans introduction ni commentaire.`;
export function estRedaction(question) {
  return REDACTION.test(question);
}
async function rediger(question, ecrire) {
  // Le texte à réécrire : dans le message (« reformule : … ») ou, pour une simple consigne
  // (« reformule ce que je viens d'écrire »), le message précédent du technicien.
  const renvoi = /(ce que je viens|mon (dernier )?message|ci-dessus|plus haut|what i (just )?wrote|my (last )?message|above)/i.test(question);
  const precedent = [...conversation].reverse().find((m) => m.role === "user")?.content || "";
  const apresDeuxPoints = question.includes(":") ? question.replace(/^[^:\n]{0,80}:\s*/, "").trim() : "";
  const texte = renvoi && precedent ? precedent : apresDeuxPoints || question;
  // Langue : celle demandée (« en anglais »), sinon celle de SON texte.
  langue = /english|anglais/i.test(question) ? "en" : /french|fran[çc]ais/i.test(question) ? "fr" : langueDe(texte, langue);
  conv.langue = langue;
  const resultat = await generer([
    { role: "system", content: CONSIGNES_REDACTION },
    { role: "user", content: `DEMANDE : ${question.slice(0, 200)}\n\nTEXTE À RÉÉCRIRE :\n${texte}` },
  ], ecrire, 1200);
  retenir(question, resultat);
  return { texte: resultat, sources: [], redaction: true };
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
  langue = langueDe(question, conv.langue || "fr");
  conv.langue = langue;
  const notes = []; // plus aucune note personnelle : seuls les passages des manuels sont envoyés à l'agent
  if (estRedaction(question)) {
    etape("…");
    return rediger(question, (t) => { etape(null); ecrire(t); });
  }
  if (estSurReponse(question)) {
    etape("…");
    return surReponse(question, (t) => { etape(null); ecrire(t); });
  }
  if (estConversation(question)) {
    etape("…");
    return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  etape("…");
  // « Oui, avec le modèle le plus proche » : on répond cette fois avec le manuel voisin, en le disant.
  if (question.startsWith(AUTRE_MODELE)) {
    question = question.slice(AUTRE_MODELE.length).trim();
    conv.autreModeleAccepte = true;
  }
  // Réponse à notre question de précision (« Lequel ? » → « Hellfire 900 ») : on la complète avec la question d'origine.
  // Une NOUVELLE question (« ? », mot interrogatif, phrase longue) n'est jamais collée à l'ancienne.
  if (conv.precision) {
    if (estReponseCourte(question)) question = `${conv.precision} ${question}`;
    delete conv.precision;
  }
  // « Oui » / « yes » au modèle voisin proposé → réponse à partir de ce modèle, en le disant.
  if (conv.precisionModele) {
    if (/^(oui|ouais|ok|okay|d'accord|vas-y|go|yes|yeah|sure)\b/i.test(question.trim())) {
      question = conv.precisionModele;
      conv.autreModeleAccepte = true;
    }
    delete conv.precisionModele;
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
  // Demande sur la dernière réponse, reconnue par l'agent d'après le contexte (sans mot-clé précis).
  if (type === "reponse" && derniereReponse()) return surReponse(question, (t) => { etape(null); ecrire(t); });
  if (type === "redaction") return rediger(question, (t) => { etape(null); ecrire(t); });
  if (type === "general" && !notes.length) {
    // Sauf si la question cite mot pour mot une référence des manuels (« P3727 », un code d'alarme…).
    const [page] = await rechercher([q], 1);
    if (!rag.pertinentMots(q, page)) return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  // 2) RAG : recherche par le sens (si activée) + par les mots, fusionnées.
  const outils = { rechercherMots: rechercher, chercherSens: (await sens.actif()) ? (t, n) => sens.chercher(t, n) : null };
  const enLigne = await cloud.disponible();
  const r = await rag.chercher(coeur, requete, outils, enLigne ? 8 : 6);
  // Confidentialité : rien de personnel ne part vers l'IA, seulement des pages de manuels.
  r.passages = r.passages.filter((p) => p.manuel !== RESOLUTIONS);
  r.parSens = (r.parSens || []).filter((p) => p.manuel !== RESOLUTIONS);

  if (!r.passages.length || (!outils.chercherSens && !r.parMots && !notes.length)) {
    return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  // Modèle précis demandé (« 900 », « P3737 », « Q6086-E ») : jamais de réponse tirée d'un AUTRE modèle.
  // On garde les passages de ce modèle ; s'il n'y en a aucun, on le dit au lieu de répondre avec un modèle voisin.
  const nomsManuels = [...(await db.listeManuels()).map((m) => m.nom), ...r.passages.map((p) => p.manuel)];
  // (y compris un modèle venu de la conversation, via la question réécrite : « et les voyants ? » → Hellfire 900)
  const modeles = rag.modelesCites(`${coeur} ${requete}`, nomsManuels);
  if (modeles.length && !conv.autreModeleAccepte) {
    const duModele = r.passages.filter((p) => rag.concerneModele(p, modeles));
    if (duModele.length) r.passages = duModele;
    else {
      const voisin = r.passages.find((p) => p.manuel !== RESOLUTIONS) || r.passages[0];
      const nomVoisin = rag.equipement(voisin.manuel);
      const texte = t(`Je n'ai pas de manuel pour « ${modeles.join(", ")} » dans tes manuels. ` +
        `Le plus proche est ${nomVoisin}, mais les réglages peuvent être différents. Veux-tu une réponse à partir de celui-là ?`,
        `I don't have a manual for "${modeles.join(", ")}" in your manuals. The closest is ${nomVoisin}, but settings may differ. ` +
        `Do you want an answer based on that one?`);
      conv.precisionModele = q;
      retenir(q, texte);
      return { texte: note + texte, sources: [] }; // pas de boutons : « oui » / « yes » suffit
    }
  }
  const modeleVoisin = !!conv.autreModeleAccepte; // réponse acceptée à partir d'un modèle voisin : à dire clairement
  delete conv.autreModeleAccepte;
  if (!notes.length) {
    // 3) Plusieurs équipements possibles et aucun nommé (ni dans la question, ni par la conversation) → « Lequel ? »
    // (Tes résolutions ne comptent pas comme un équipement de plus.)
    const base = (r.parSens.length ? r.parSens : r.passages).filter((p) => p.manuel !== RESOLUTIONS).slice(0, 4);
    const choix = rag.ambigus(`${coeur} ${requete}`, base);
    if (choix.length) {
      const texte = t("Ça peut concerner plusieurs équipements. Lequel as-tu devant toi ?", "This could apply to several pieces of equipment. Which one are you working on?");
      conv.precision = q;
      retenir(q, texte);
      // Pas de boutons : la liste est dans le texte, le technicien répond ou pose une autre question.
      return { texte: `${note}${texte}\n${choix.map((e) => `• ${e}`).join("\n")}`, sources: [] };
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
    // Une seule référence par manuel, pas une liste de pages.
    const parManuel = [...new Map(pages.map((p) => [p.manuel, p])).values()].slice(0, NB_EXTRAITS);
    const sources = parManuel.map((p, i) => ({ num: i + 1, manuel: p.manuel, page: p.page, extrait: p.texte.slice(0, 400) }));
    const texte = await generer([
      { role: "system", content: CONSIGNES_PRESENTATION },
      ...contexte(),
      { role: "user", content: `EXTRAITS :\n${sources.map((s) => `[${s.num}] ${s.manuel} :\n${s.extrait}`).join("\n\n")}\n\nQUESTION : ${q}` },
    ], ecrireAvecNote, 250);
    retenir(q, texte);
    return { texte: note + texte, sources };
  }
  // Une source par page (plusieurs passages trouvés sur la même page = une seule source).
  const parPage = [...new Map(pages.map((p) => [`${p.manuel}#${p.page}`, p])).values()];
  // En ligne : jusqu'à 8 pages ENTIÈRES (la réponse doit ramener tout ce que les manuels disent sur la question,
  // ex. « tous les voyants » réparti sur un tableau de plusieurs pages). Hors ligne : 4 extraits courts.
  const nb = enLigne ? 8 : conversation.length ? NB_EXTRAITS - 1 : NB_EXTRAITS;
  const sources = parPage.slice(0, nb).map((p, i) => ({
    num: i + 1, manuel: p.manuel, page: p.page, extrait: p.texte.slice(0, TAILLE_EXTRAIT),
  }));
  const blocs = [];
  let budget = 45000; // caractères de manuels envoyés au maximum (~12 000 jetons)
  for (const [i, s] of sources.entries()) {
    if (s.manuel === RESOLUTIONS) {
      blocs.push(`[${s.num}] TON EXPÉRIENCE (résolution validée par le technicien) :\n${s.extrait}`);
      continue;
    }
    let contenu = s.extrait;
    if (enLigne && budget > 0) {
      const page = await db.lirePage(`${s.manuel}#${s.page}`).catch(() => null);
      contenu = (page?.texte || s.extrait).slice(0, 7000);
      // Pour les 3 meilleures pages, la page suivante aussi : un tableau ou une liste continue souvent dessus.
      if (i < 3) {
        const suite = await db.lirePage(`${s.manuel}#${Number(s.page) + 1}`).catch(() => null);
        if (suite?.texte && !sources.some((x) => x.manuel === s.manuel && Number(x.page) === Number(s.page) + 1)) {
          contenu += `\n(suite, page ${Number(s.page) + 1}) ${suite.texte.slice(0, 5000)}`;
        }
      }
      contenu = contenu.slice(0, budget);
      budget -= contenu.length;
    }
    blocs.push(`[${s.num}] ${s.manuel}, page ${s.page} :\n${contenu}`);
  }
  etape("…");
  const texte = await generer([
    { role: "system", content: CONSIGNES },
    ...contexte(),
    // La question encadre les extraits (avant ET après) : le modèle garde en tête ce qu'on lui demande vraiment.
    { role: "user", content: `QUESTION : ${q}\n\nEXTRAITS (certains peuvent être hors sujet) :\n${blocs.join("\n\n")}\n\n` +
      `Réponds uniquement à cette question : ${q}` +
      (modeleVoisin ? "\nATTENTION : ces extraits viennent d'un MODÈLE VOISIN (le technicien l'a accepté). Dis-le dans ta première phrase et rappelle que les valeurs peuvent différer." : "") },
  ], ecrireAvecNote, enLigne ? 3500 : 600);
  retenir(q, texte);
  // equipement : gardé avec la réponse (💾 Sauvegarder dans la Mémoire, par appui long).
  return { texte: note + texte, sources, probleme: true, equipement: equipementTrouve };
}
