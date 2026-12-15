// Œuvre originale de ElectricByFranck (2026), identifiant EBF-24AD-74AA-AFC7. Usage commercial interdit sans accord écrit.
// Agent EN LIGNE (gratuit), avec TA clé personnelle. Le service est reconnu tout seul d'après la clé :
//  - Google Gemini (recommandé) : clé « AIza… » ou « AQ.… » sur aistudio.google.com/apikey (un compte Google suffit) ;
//  - Mistral, OpenRouter, Groq : autres paliers gratuits.
// Rien de lourd ne tourne sur le téléphone : plus de plantage par manque de mémoire.
// Ce qui part chez le service : ta question, les quelques passages de manuels trouvés, le fil de la conversation
// (et tes interventions passées liées à la question). Les PDF, le journal complet et les notes restent sur le téléphone.
import * as db from "./db.js";
import { t } from "./i18n.js";

/** Version d'un nom de modèle (« gemini-2.5-flash » → 2.5) pour prendre la plus récente. */
const version = (id) => Number(id.match(/(\d+(?:\.\d+)?)/)?.[1] || 0);
const parVersion = (a, b) => version(b) - version(a);

export const SERVICES = {
  gemini: {
    nom: "Google Gemini",
    api: "https://generativelanguage.googleapis.com/v1beta/openai",
    // Deux formats de clé Google : l'ancien « AIza… » et le nouveau « AQ.… ».
    reconnait: (cle) => /^AIza[0-9A-Za-z_-]{30,}$/.test(cle) || /^AQ.[0-9A-Za-z_.-]{30,}$/.test(cle),
    // Le plus récent « flash » (rapide et gratuit) ; « flash-lite » pour la réécriture des questions.
    choisir: (ids) => ({
      modele: ids.filter((i) => /^gemini-\d+(\.\d+)?-flash$/.test(i)).sort(parVersion)[0] || ids.find((i) => i === "gemini-flash-latest"),
      rapide: ids.filter((i) => /^gemini-\d+(\.\d+)?-flash-lite$/.test(i)).sort(parVersion)[0] || ids.find((i) => i === "gemini-flash-lite-latest"),
    }),
    extra: (modele) => (/flash/.test(modele) && version(modele) >= 2.5 ? { reasoning_effort: "none" } : {}),
    note: "service.noteGemini", // clé de traduction
  },
  mistral: {
    nom: "Mistral",
    api: "https://api.mistral.ai/v1",
    reconnait: (cle) => /^[A-Za-z0-9]{32}$/.test(cle),
    choisir: (ids) => ({
      modele: ["mistral-medium-latest", "mistral-small-latest", "open-mistral-nemo"].find((m) => ids.includes(m)),
      rapide: ["ministral-8b-latest", "mistral-small-latest", "open-mistral-nemo"].find((m) => ids.includes(m)),
    }),
    extra: () => ({}),
    note: "service.noteMistral",
  },
  openrouter: {
    nom: "OpenRouter",
    api: "https://openrouter.ai/api/v1",
    reconnait: (cle) => /^sk-or-/.test(cle),
    choisir: (ids) => {
      const gratuits = ids.filter((i) => i.endsWith(":free"));
      const pref = ["meta-llama/llama-3.3-70b-instruct:free", "deepseek/deepseek-chat-v3-0324:free",
        "mistralai/mistral-small-3.2-24b-instruct:free", "google/gemma-3-27b-it:free"];
      const modele = pref.find((m) => gratuits.includes(m)) || gratuits[0];
      return { modele, rapide: modele };
    },
    extra: () => ({}),
    note: "service.noteOpenrouter",
  },
  groq: {
    nom: "Groq",
    api: "https://api.groq.com/openai/v1",
    reconnait: (cle) => /^gsk_[A-Za-z0-9]{20,}$/.test(cle),
    choisir: (ids) => ({
      modele: ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "meta-llama/llama-4-maverick-17b-128e-instruct",
        "meta-llama/llama-4-scout-17b-16e-instruct", "openai/gpt-oss-20b", "qwen/qwen3-32b", "llama-3.1-8b-instant"].find((m) => ids.includes(m)),
      rapide: ["llama-3.1-8b-instant", "openai/gpt-oss-20b", "meta-llama/llama-4-scout-17b-16e-instruct"].find((m) => ids.includes(m)),
    }),
    extra: (modele) => (modele.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
    note: "service.noteGroq",
  },
  // Services PAYANTS (meilleurs résultats) : facturés à l'usage par le fournisseur, avec ta propre clé.
  anthropic: {
    nom: "Anthropic (Claude)",
    api: "https://api.anthropic.com/v1", // point d'accès compatible OpenAI
    reconnait: (cle) => /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(cle),
    choisir: (ids) => ({
      modele: ids.filter((i) => /^claude-.*sonnet/.test(i)).sort(parVersion)[0] || ids.filter((i) => /^claude-/.test(i)).sort(parVersion)[0],
      rapide: ids.filter((i) => /^claude-.*haiku/.test(i)).sort(parVersion)[0],
    }),
    // Appel direct depuis le navigateur : Anthropic l'exige explicitement.
    entetes: (cle) => ({ "x-api-key": cle, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }),
    filtre: (id) => /^claude-/.test(id),
    extra: () => ({}),
    note: "service.noteAnthropic",
  },
  openai: {
    nom: "OpenAI",
    api: "https://api.openai.com/v1",
    reconnait: (cle) => /^sk-(proj-|svcacct-)?[A-Za-z0-9_-]{20,}$/.test(cle) && !/^sk-(or|ant)-/.test(cle),
    choisir: (ids) => ({
      modele: ["gpt-4.1", "gpt-4o", "gpt-4.1-mini", "gpt-4o-mini"].find((m) => ids.includes(m)) || ids.filter((i) => /^gpt-/.test(i)).sort(parVersion)[0],
      rapide: ["gpt-4.1-mini", "gpt-4o-mini", "gpt-4.1-nano"].find((m) => ids.includes(m)),
    }),
    filtre: (id) => /^(gpt-|o\d)/.test(id) && !/(audio|realtime|transcribe|tts|image|search|embedding)/.test(id),
    extra: () => ({}),
    note: "service.noteOpenai",
  },
};
/** En-têtes d'authentification propres à chaque service (par défaut : Bearer). */
const entetes = (s, cle) => ({ Authorization: `Bearer ${cle}`, ...(s.entetes ? s.entetes(cle) : {}) });
/** Modèles de discussion proposés au choix (les autres — images, audio… — sont écartés). */
const filtreModeles = (s, ids) => ids.filter((id) => (s.filtre ? s.filtre(id) : !/(embed|whisper|tts|image|audio|moderation|guard)/i.test(id)));
export const serviceDe = (cle) => Object.keys(SERVICES).find((s) => SERVICES[s].reconnait(cle.trim()));

export async function configuration() {
  const conf = (await db.lireReglage("enLigne")) || null; // { service, cle, modele, rapide }
  if (conf && !conf.service) conf.service = "groq"; // clé enregistrée avant l'ajout des autres services
  return conf;
}
/** En ligne utilisable maintenant ? (clé enregistrée ET réseau) */
export async function disponible() {
  if (!navigator.onLine) return false;
  return !!(await configuration())?.cle;
}

/** Vérifie la clé auprès du service, choisit les modèles, enregistre. Renvoie { service, modele, rapide }. */
export async function enregistrerCle(cle) {
  cle = cle.trim();
  const service = serviceDe(cle);
  if (!service) throw new Error(t("erreur.cleNonReconnue"));
  const s = SERVICES[service];
  let rep;
  try {
    rep = await fetch(`${s.api}/models`, { headers: entetes(s, cle) });
  } catch {
    throw new Error(t("erreur.serviceMuet", { service: s.nom }));
  }
  if (rep.status === 401 || rep.status === 403 || rep.status === 400) throw new Error(t("erreur.cleRefusee", { service: s.nom }));
  if (!rep.ok) throw new Error(t("erreur.serviceCode", { service: s.nom, code: rep.status }));
  const ids = ((await rep.json()).data || []).map((m) => String(m.id).replace(/^models\//, ""));
  const { modele, rapide } = s.choisir(ids);
  if (!modele) throw new Error(t("erreur.aucunModele", { service: s.nom }));
  // La liste des modèles est gardée pour le choix dans Réglages (ex. un modèle plus puissant avec une licence payante).
  const conf = { service, cle, modele, rapide: rapide || modele, modeles: filtreModeles(s, ids).sort() };
  await db.ecrireReglage("enLigne", conf);
  localStorage.removeItem("grand-modele-en-pause");
  return conf;
}
/** Choix du modèle principal (Réglages › Agent IA). */
export async function choisirModele(modele) {
  const conf = await configuration();
  if (!conf?.cle || !modele) return;
  await db.ecrireReglage("enLigne", { ...conf, modele });
  localStorage.removeItem("grand-modele-en-pause");
}
export async function oublierCle() {
  await db.ecrireReglage("enLigne", null);
}

/** Erreur lisible pour le technicien (pas de message technique). */
function erreur(texte) { const e = new Error(texte); e.lisible = true; return e; }

// ■ Stop (comme l'app Claude) : coupe la réponse en cours et empêche les appels suivants de cette question.
let controleActuel = null, arretDemande = false;
function erreurArret(partiel = "") { const e = new Error("Réponse arrêtée"); e.arret = true; e.partiel = partiel; return e; }
export function arreter() {
  arretDemande = true;
  controleActuel?.abort();
}
/** Nouvelle question : on peut de nouveau appeler le service. */
export function reprendre() { arretDemande = false; }

/**
 * Génère une réponse en continu. ecrire(texteSoFar) est appelé à chaque morceau.
 * rapide = petit modèle (réécriture de la question).
 */
export async function generer(messages, ecrire = () => {}, maxTokens = 600, rapide = false) {
  const conf = await configuration();
  if (!conf?.cle) throw erreur(t("erreur.nonConfigure"));
  // Limite gratuite du grand modèle atteinte récemment : on passe au modèle rapide (quota plus large) pendant 1 h.
  const grandEnPause = Number(localStorage.getItem("grand-modele-en-pause") || 0) > Date.now();
  const modele = rapide || grandEnPause ? conf.rapide : conf.modele;
  if (arretDemande) throw erreurArret();
  let modeleUtilise = modele;
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const une = async (msgs, ecr) => {
    // Service surchargé (503…) : on insiste tout seul (après 2 s, puis 5 s), puis on essaie le modèle rapide,
    // souvent moins chargé. Le technicien ne voit l'erreur que si tout échoue.
    for (let essai = 0; ; essai++) {
      try {
        return await appeler(conf, modeleUtilise, msgs, ecr, maxTokens);
      } catch (e) {
        if (arretDemande) throw erreurArret(e.partiel || "");
        if (e.limite && modeleUtilise !== conf.rapide) {
          localStorage.setItem("grand-modele-en-pause", String(Date.now() + 3600e3));
          modeleUtilise = conf.rapide;
          continue;
        }
        if (e.surcharge && essai < 2) {
          await pause(essai === 0 ? 2000 : 5000);
          if (arretDemande) throw erreurArret();
          continue;
        }
        if (e.surcharge && essai === 2 && modeleUtilise !== conf.rapide) {
          modeleUtilise = conf.rapide; // dernier essai, sur le modèle rapide
          continue;
        }
        throw e;
      }
    }
  };
  await une(messages, ecrire);
  let brut = dernier.brut;
  // Réponse coupée parce que trop longue : on charge la suite, une portion à la fois (3 fois au plus),
  // pour que la réponse ramène TOUT ce qui a été trouvé.
  for (let n = 0; !rapide && dernier.fin === "length" && n < 3; n++) {
    const avant = brut;
    try {
      await une([...messages, { role: "assistant", content: avant },
        { role: "user", content: "Continue exactement là où tu t'es arrêté, sans rien répéter et sans introduction." }],
      () => ecrire(nettoyer(avant + dernier.brutEnCours)));
    } catch (e) {
      if (e.arret) throw erreurArret(nettoyer(avant + (dernier.brutEnCours || "")));
      break; // la suite n'a pas pu venir : on garde ce qu'on a
    }
    brut = avant + dernier.brut;
  }
  return nettoyer(brut);
}
// Dernier appel : texte brut (non nettoyé, pour recoller une suite) et raison de fin (« stop », « length »).
const dernier = { brut: "", brutEnCours: "", fin: "" };

async function appeler(conf, modele, messages, ecrire, maxTokens, avecExtra = true) {
  const s = SERVICES[conf.service];
  const controle = new AbortController();
  controleActuel = controle;
  const delai = setTimeout(() => controle.abort(), 60000);
  let rep;
  try {
    rep = await fetch(`${s.api}/chat/completions`, {
      method: "POST",
      signal: controle.signal,
      headers: { ...entetes(s, conf.cle), "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modele, messages, stream: true, temperature: 0.2, max_tokens: maxTokens,
        ...(avecExtra ? s.extra(modele) : {}),
      }),
    });
  } catch {
    clearTimeout(delai);
    if (arretDemande) throw erreurArret();
    throw erreur(t(navigator.onLine ? "erreur.pasDeReponse" : "erreur.pasDeReseau"));
  }
  if (!rep.ok) {
    clearTimeout(delai);
    // Option non acceptée par ce modèle (réglage de réflexion) : on réessaie sans.
    if (rep.status === 400 && avecExtra && Object.keys(s.extra(modele)).length) {
      return appeler(conf, modele, messages, ecrire, maxTokens, false);
    }
    if (rep.status === 429) {
      const e = erreur(t("erreur.limite"));
      e.limite = true;
      throw e;
    }
    if (rep.status === 401 || rep.status === 403) throw erreur(t("erreur.cleARenregistrer", { service: s.nom }));
    // 500 / 502 / 503 / 504 : service surchargé ou en panne passagère (fréquent sur le palier gratuit).
    if (rep.status >= 500) {
      const e = erreur(t("erreur.surcharge", { service: s.nom, code: rep.status }));
      e.surcharge = true;
      throw e;
    }
    if (rep.status === 404 || rep.status === 400) {
      // Modèle retiré par le service : on rechoisit pour la prochaine fois.
      await enregistrerCle(conf.cle).catch(() => {});
    }
    throw erreur(t("erreur.serveurCode", { code: rep.status }));
  }
  // Flux « server-sent events » : lignes « data: {json} », fin = « data: [DONE] ».
  dernier.fin = ""; dernier.brutEnCours = "";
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
          const choix = JSON.parse(donnee).choices?.[0];
          if (choix?.finish_reason) dernier.fin = choix.finish_reason;
          const morceau = choix?.delta?.content || "";
          if (morceau) { texte += morceau; dernier.brutEnCours = texte; ecrire(nettoyer(texte)); }
        } catch { /* ligne incomplète : ignorée */ }
      }
    }
  } catch (e) {
    // Lecture coupée : ■ Stop (on garde le début) ou coupure réseau.
    if (arretDemande) throw erreurArret(nettoyer(texte));
    throw texte ? Object.assign(erreur(t("erreur.coupee")), { partiel: nettoyer(texte) }) : e;
  } finally {
    clearTimeout(delai);
    if (controleActuel === controle) controleActuel = null;
  }
  dernier.brut = texte;
  return nettoyer(texte);
}

function nettoyer(texte) {
  return texte.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
}
