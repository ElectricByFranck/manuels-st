// Agent EN LIGNE (gratuit) : Groq, avec TA clé personnelle (créée sur console.groq.com, gratuite).
// Rien ne tourne sur le téléphone : plus de plantage par manque de mémoire.
// Ce qui part chez Groq : ta question + les quelques passages de manuels trouvés + le fil de la conversation.
// Les manuels, le journal, les notes restent sur le téléphone. Sans réseau, l'app cherche dans les manuels hors ligne.
import * as db from "./db.js";

const API = "https://api.groq.com/openai/v1";
// Du meilleur au plus simple : on prend le premier que ta clé propose (la liste de Groq change avec le temps).
const PREFERES = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "meta-llama/llama-4-maverick-17b-128e-instruct",
  "meta-llama/llama-4-scout-17b-16e-instruct", "openai/gpt-oss-20b", "qwen/qwen3-32b", "llama-3.1-8b-instant"];
// Pour la petite étape de réécriture de la question : un modèle rapide (quota quotidien bien plus large).
const RAPIDES = ["llama-3.1-8b-instant", "openai/gpt-oss-20b", "meta-llama/llama-4-scout-17b-16e-instruct"];

export async function configuration() {
  return (await db.lireReglage("enLigne")) || null; // { cle, modele, rapide }
}
/** En ligne utilisable maintenant ? (clé enregistrée ET réseau) */
export async function disponible() {
  if (!navigator.onLine) return false;
  return !!(await configuration())?.cle;
}

/** Vérifie la clé auprès de Groq, choisit les modèles, enregistre. Renvoie { modele, rapide }. */
export async function enregistrerCle(cle) {
  cle = cle.trim();
  if (!/^gsk_[A-Za-z0-9]{20,}$/.test(cle)) throw new Error("Ce n'est pas une clé Groq (elle commence par « gsk_ »).");
  const rep = await fetch(`${API}/models`, { headers: { Authorization: `Bearer ${cle}` } });
  if (rep.status === 401) throw new Error("Clé refusée par Groq : vérifie-la ou crée-en une nouvelle.");
  if (!rep.ok) throw new Error(`Groq ne répond pas (${rep.status}). Réessaie avec du réseau.`);
  const ids = new Set(((await rep.json()).data || []).filter((m) => m.active !== false).map((m) => m.id));
  const modele = PREFERES.find((m) => ids.has(m));
  if (!modele) throw new Error("Aucun modèle de discussion disponible avec cette clé.");
  const rapide = RAPIDES.find((m) => ids.has(m)) || modele;
  await db.ecrireReglage("enLigne", { cle, modele, rapide });
  return { modele, rapide };
}
export async function oublierCle() {
  await db.ecrireReglage("enLigne", null);
}

/** Erreur lisible pour le technicien (pas de message technique). */
function erreur(texte) { const e = new Error(texte); e.lisible = true; return e; }

/**
 * Génère une réponse en continu (même usage que la version sur le téléphone).
 * ecrire(texteSoFar) est appelé à chaque morceau. rapide = petit modèle (réécriture de la question).
 */
export async function generer(messages, ecrire = () => {}, maxTokens = 600, rapide = false) {
  const conf = await configuration();
  if (!conf?.cle) throw erreur("Agent en ligne non configuré (Plus › Réglages).");
  // Limite gratuite du grand modèle atteinte récemment : on passe au modèle rapide (quota bien plus large) pendant 1 h.
  const grandEnPause = Number(localStorage.getItem("grand-modele-en-pause") || 0) > Date.now();
  const modele = rapide || grandEnPause ? conf.rapide : conf.modele;
  try {
    return await appeler(conf, modele, messages, ecrire, maxTokens);
  } catch (e) {
    if (e.limite && modele !== conf.rapide) {
      localStorage.setItem("grand-modele-en-pause", String(Date.now() + 3600e3));
      return appeler(conf, conf.rapide, messages, ecrire, maxTokens);
    }
    throw e;
  }
}

async function appeler(conf, modele, messages, ecrire, maxTokens) {
  const controle = new AbortController();
  const delai = setTimeout(() => controle.abort(), 45000);
  let rep;
  try {
    rep = await fetch(`${API}/chat/completions`, {
      method: "POST",
      signal: controle.signal,
      headers: { Authorization: `Bearer ${conf.cle}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modele, messages, stream: true, temperature: 0.2, max_tokens: maxTokens,
        ...(modele.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      }),
    });
  } catch (e) {
    clearTimeout(delai);
    throw erreur(navigator.onLine ? "Pas de réponse du serveur. Réessaie." : "Pas de réseau.");
  }
  if (!rep.ok) {
    clearTimeout(delai);
    if (rep.status === 429) {
      const e = erreur("Limite gratuite atteinte pour le moment. Réessaie dans quelques minutes (ou demain).");
      e.limite = true;
      throw e;
    }
    if (rep.status === 401) throw erreur("Clé Groq refusée : enregistre-la à nouveau (Plus › Réglages).");
    if (rep.status === 404 || rep.status === 400) {
      // Modèle retiré par Groq : on rechoisit au prochain coup.
      await enregistrerCle(conf.cle).catch(() => {});
    }
    throw erreur(`Le serveur a répondu ${rep.status}. Réessaie.`);
  }
  // Flux « server-sent events » : lignes « data: {json} », fin = « data: [DONE] ».
  const lecteur = rep.body.getReader();
  const decodeur = new TextDecoder();
  let tampon = "", texte = "";
  try {
    for (;;) {
      const { value, done } = await lecteur.read();
      if (done) break;
      tampon += decodeur.decode(value, { stream: true });
      const lignes = tampon.split("\n");
      tampon = lignes.pop();
      for (const ligne of lignes) {
        const l = ligne.trim();
        if (!l.startsWith("data:")) continue;
        const donnee = l.slice(5).trim();
        if (donnee === "[DONE]") continue;
        try {
          const morceau = JSON.parse(donnee).choices?.[0]?.delta?.content || "";
          if (morceau) { texte += morceau; ecrire(nettoyer(texte)); }
        } catch { /* ligne incomplète : ignorée */ }
      }
    }
  } finally {
    clearTimeout(delai);
  }
  return nettoyer(texte);
}

function nettoyer(texte) {
  return texte.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
}
