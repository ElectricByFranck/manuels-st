// Plusieurs conversations, comme une messagerie : chacune garde son affichage et sa mémoire (agent).
// Tout reste sur le téléphone (localStorage).
const CLE = "conversations-v1";
const MAX_CONVERSATIONS = 30;

function nouvelleObj() {
  const maintenant = Date.now();
  return { id: String(maintenant) + Math.random().toString(36).slice(2, 6), titre: "", cree: maintenant, modifie: maintenant,
    affichage: [], messages: [], sujets: [] };
}

/** Reprend l'ancien historique (une seule conversation) pour ne rien perdre. */
function migrer() {
  const c = nouvelleObj();
  try {
    c.affichage = JSON.parse(localStorage.getItem("historique-v1") || "[]");
    const mem = JSON.parse(localStorage.getItem("conversation-agent-v1") || "{}");
    c.messages = mem.messages || [];
    c.sujets = mem.sujets || [];
  } catch { /* ancien format illisible : on repart à zéro */ }
  c.titre = c.affichage[0]?.question?.slice(0, 50) || "";
  if (c.affichage.length) c.cree = c.affichage[0].reponse?.date || c.cree;
  return { actuelle: c.id, liste: [c] };
}

let etat;
try { etat = JSON.parse(localStorage.getItem(CLE) || "null"); } catch { etat = null; }
if (!etat?.liste?.length) {
  etat = migrer();
  localStorage.removeItem("historique-v1");
  localStorage.removeItem("conversation-agent-v1");
}

export function sauver() {
  for (const c of etat.liste) {
    c.affichage = c.affichage.slice(-100);
    c.messages = c.messages.slice(-80);
  }
  etat.liste = etat.liste.sort((a, b) => b.modifie - a.modifie).slice(0, MAX_CONVERSATIONS);
  // Si la mémoire du téléphone est pleine, on retire les plus anciennes conversations.
  for (;;) {
    try { localStorage.setItem(CLE, JSON.stringify(etat)); return; } catch {
      if (etat.liste.length <= 1) return;
      etat.liste.pop();
    }
  }
}

export function actuelle() {
  return etat.liste.find((c) => c.id === etat.actuelle) || etat.liste[0];
}
export function liste() {
  return [...etat.liste].sort((a, b) => b.modifie - a.modifie);
}
export function nouvelle() {
  const vide = etat.liste.find((c) => !c.affichage.length);
  const c = vide || nouvelleObj();
  if (!vide) etat.liste.unshift(c);
  c.modifie = Date.now();
  etat.actuelle = c.id;
  sauver();
  return c;
}
export function ouvrir(id) {
  if (etat.liste.some((c) => c.id === id)) etat.actuelle = id;
  sauver();
  return actuelle();
}
export function supprimer(id) {
  etat.liste = etat.liste.filter((c) => c.id !== id);
  if (!etat.liste.length) etat.liste = [nouvelleObj()];
  if (!etat.liste.some((c) => c.id === etat.actuelle)) etat.actuelle = liste()[0].id;
  sauver();
  return actuelle();
}
export function toutEffacer() {
  const c = nouvelleObj();
  etat = { actuelle: c.id, liste: [c] };
  sauver();
  return c;
}
/** Ajoute un échange affiché dans la conversation en cours. */
/** Retire le dernier échange affiché (↻ Réessayer, ✎ Modifier). */
export function retirerDernier() {
  const c = actuelle();
  c.affichage.pop();
  c.modifie = Date.now();
  sauver();
}

export function ajouterAffichage(question, reponse, c = actuelle()) {
  c.affichage.push({ question, reponse });
  if (!c.titre) c.titre = question.slice(0, 50);
  c.modifie = Date.now();
  sauver();
}

/** Retire des conversations gardées les interventions du journal qui y étaient jointes (fonction retirée). */
export function retirerInterventions() {
  for (const c of etat.liste) for (const a of c.affichage) if (a.reponse) delete a.reponse.notes;
  sauver();
}
