// Agent IA local : un petit modèle open source qui tourne SUR l'iPhone (WebGPU),
// gratuit et sans réseau une fois téléchargé. Moteur : WebLLM.
import * as db from "./db.js";
import { extrait, rechercher } from "./recherche.js";

// Modèles proposés. Le 4B a été retiré : il dépasse la mémoire qu'iOS accorde à une web app
// et fait planter l'app (écran blanc). S'il est encore sur le téléphone, il est effacé au démarrage.
export const MODELES = {
  equilibre: { id: "Qwen3-1.7B-q4f16_1-MLC", nom: "Équilibré (1,7B) ⭐" },
  leger: { id: "Qwen3-0.6B-q4f16_1-MLC", nom: "Léger (0,6B)" },
};
const ANCIENS_MODELES = ["Qwen3-4B-q4f16_1-MLC"];
const NB_EXTRAITS = 4;      // le modèle a une mémoire de travail limitée (4 096 jetons)
const TAILLE_EXTRAIT = 700; // caractères par extrait

const CONSIGNES = `Tu es l'assistant technique d'un technicien signalisation et télécommunications ferroviaires.
Réponds UNIQUEMENT avec les extraits numérotés fournis. N'invente aucune valeur technique.
Format :
RÉPONSE : cite mot pour mot les passages utiles entre guillemets « … », chacun suivi de son numéro [1], [2]… Si le passage est en anglais, ajoute la traduction française entre parenthèses. Pour une procédure, reprends les étapes dans l'ordre.
Si les extraits ne contiennent pas la réponse, écris seulement : « Information absente des manuels trouvés. »
Sois très court. N'écris pas de liste de références : l'application l'ajoute.`;

let webllm, moteur, modeleCharge;

async function bibliotheque() {
  webllm ??= await import("../vendor/web-llm.js");
  return webllm;
}

export function webgpuDisponible() { return "gpu" in navigator; }

export async function modeleChoisi() {
  const cle = await db.lireReglage("modeleLocal");
  return MODELES[cle] ? cle : "equilibre";
}

const TEMOIN_CHARGEMENT = "chargement-modele-en-cours";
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
  const plante = localStorage.getItem(TEMOIN_CHARGEMENT);
  if (plante && !MODELES[plante]) { // ancien modèle (4B) qui avait planté : déjà effacé ci-dessus
    localStorage.removeItem(TEMOIN_CHARGEMENT);
    await db.ecrireReglage("agentLocalActif", false);
    await db.ecrireReglage("modeleLocal", "equilibre");
    return "⚠ Ancien modèle trop lourd effacé. Touche « Télécharger et activer » (Équilibré).";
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

/** Génère un texte en continu. ecrire(texteSoFar) est appelé à chaque morceau. */
export async function generer(messages, ecrire = () => {}, maxTokens = 600) {
  const m = await charger(await modeleChoisi());
  const flux = await m.chat.completions.create({
    messages, stream: true, temperature: 0.2, max_tokens: maxTokens,
    extra_body: { enable_thinking: false },
  });
  let texte = "";
  for await (const morceau of flux) {
    texte += morceau.choices[0]?.delta?.content || "";
    ecrire(nettoyer(texte));
  }
  return nettoyer(texte);
}

// Politesse et petite conversation : pas de recherche dans les manuels.
const CONSIGNES_DISCUSSION = `Tu es l'assistant d'un technicien signalisation et télécommunications ferroviaires.
Réponds en français, chaleureusement et en une ou deux phrases maximum.
Si on te pose une question technique, ne donne AUCUNE valeur ni procédure de mémoire :
dis que tu réponds à partir des manuels importés et invite à reformuler avec le nom de l'équipement.`;

const POLITESSE = /^(bonjour|bonsoir|salut|bjr|bsr|slt|cc|mrc|thx|ty|allo|allô|coucou|hello|hi|hey|yo|merci|thanks|thank you|ok|okay|d'accord|super|parfait|bravo|bonne (nuit|soirée|journée)|au revoir|bye|à plus|ça va|ca va|comment (ça|ca) va|comment vas-tu|qui es-tu|tu es qui|t'es qui|que sais-tu faire|tu fais quoi|aide|help)\b/i;

export function estConversation(question) {
  const q = question.trim().toLowerCase().replace(/[!?.,;:…]+/g, " ").trim();
  return POLITESSE.test(q) && q.split(/\s+/).length <= 8;
}

async function discuter(question, ecrire) {
  const texte = await generer([
    { role: "system", content: CONSIGNES_DISCUSSION },
    { role: "user", content: question },
  ], ecrire, 120);
  return { texte, sources: [] };
}

/** Réponse à une question : recherche locale + rédaction par l'agent. */
export async function repondreLocal(question, notes = [], etape = () => {}, ecrire = () => {}) {
  if (estConversation(question)) {
    etape("…");
    return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  etape("Recherche dans les manuels…");
  const pages = await rechercher([question], NB_EXTRAITS);
  const sources = pages.map((p, i) => ({
    num: i + 1, manuel: p.manuel, page: p.page, extrait: extrait(p.texte, [question], TAILLE_EXTRAIT),
  }));
  if (!sources.length && !notes.length) {
    // Rien dans les manuels : l'agent répond quand même, sans inventer de valeur technique.
    return discuter(question, (t) => { etape(null); ecrire(t); });
  }
  const blocs = sources.map((s) => `[${s.num}] ${s.manuel}, page ${s.page} :\n${s.extrait}`);
  const blocNotes = notes.length
    ? "\n\nNOTES PERSONNELLES DU TECHNICIEN (interventions précédentes, à mentionner à part après les citations) :\n" +
      notes.map((f) => `- ${f.date}, ${f.equipement || ""} : ${f.probleme || ""}. Fait : ${f.actions || ""}. Notes : ${f.notes || ""}`).join("\n")
    : "";
  etape("Chargement de l'agent local…");
  const texte = await generer([
    { role: "system", content: CONSIGNES },
    { role: "user", content: `EXTRAITS :\n${blocs.join("\n\n")}${blocNotes}\n\nQUESTION : ${question}` },
  ], (t) => { etape(null); ecrire(t); });
  return { texte, sources };
}
