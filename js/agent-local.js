// Agent IA local : un petit modèle open source qui tourne SUR l'iPhone (WebGPU),
// gratuit et sans réseau une fois téléchargé. Moteur : WebLLM.
import * as db from "./db.js";
import { extrait, rechercher } from "./recherche.js";

// Modèles proposés (testés pour tenir dans la mémoire d'un iPhone 15 Pro / Pro Max).
export const MODELES = {
  leger: { id: "Qwen3-0.6B-q4f16_1-MLC", nom: "Léger · Qwen3 0,6B · rapide, peu précis" },
  equilibre: { id: "Qwen3-1.7B-q4f16_1-MLC", nom: "Équilibré · Qwen3 1,7B · si « Précis » manque de mémoire" },
  precis: { id: "Qwen3-4B-q4f16_1-MLC", nom: "Précis · Qwen3 4B · recommandé sur iPhone 15 Pro" },
};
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
  return MODELES[cle] ? cle : "precis";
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
  moteur = await CreateWebWorkerMLCEngine(
    new Worker(new URL("../vendor/web-llm-worker.js", import.meta.url), { type: "module" }),
    id,
    { initProgressCallback: (p) => progression(p.text, p.progress) },
  );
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

/** Réponse à une question : recherche locale + rédaction par l'agent. */
export async function repondreLocal(question, notes = [], etape = () => {}, ecrire = () => {}) {
  etape("Recherche dans les manuels du téléphone…");
  const pages = await rechercher([question], NB_EXTRAITS);
  const sources = pages.map((p, i) => ({
    num: i + 1, manuel: p.manuel, page: p.page, extrait: extrait(p.texte, [question], TAILLE_EXTRAIT),
  }));
  if (!sources.length && !notes.length) {
    return { texte: "Aucune page correspondante dans les manuels du téléphone.", sources: [] };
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
