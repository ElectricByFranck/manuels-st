// S&C ElectricByFranck — code source protégé, empreinte EBF-24AD-74AA-AFC7.
// Alarmes de retard des Work Orders. Un WO (ou une tâche à échéance) pas FERMÉ après son échéance :
//  - alarme sonore (répétée chaque minute tant qu'elle n'est pas acquittée) ;
//  - notification système (si autorisée) ;
//  - bandeau « en retard » qui reste visible jusqu'à la fermeture.
// Acquitter coupe le son SANS fermer le WO. L'acquittement vaut pour UNE échéance : une prolongation (échéance
// révisée) ou un nouveau n° relance la surveillance ; FERMER le WO arrête tout.
// Limite iOS : une app web ne peut pas programmer d'alarme quand elle est fermée → 📅 rappel Calendrier (taches.js).
import * as db from "./db.js";
import { t } from "./i18n.js";
import { $, echapper } from "./interface.js";
import { enRetard, echeanceDe, numeroWo, quand } from "./taches.js";

/** Clé d'une alarme : n° de WO + échéance en vigueur. Si l'un change, l'alarme est réarmée. */
const cle = (x) => `${numeroWo(x)}|${echeanceDe(x)}`;
let audio = null;
let derniereSonnerie = 0;
let quandOuvrir = () => {};

/** iOS n'autorise le son qu'après un geste : on prépare le moteur audio au premier toucher. */
function preparerSon() {
  if (!audio) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  }
  if (audio.state === "suspended") audio.resume().catch(() => {});
}
document.addEventListener("pointerdown", preparerSon, { capture: true, passive: true });

/** Trois bips d'alarme (aigus, bien audibles). */
function sonner() {
  if (!audio) return;
  const debut = audio.currentTime;
  for (let i = 0; i < 3; i++) {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = "square";
    osc.frequency.value = 1046;
    gain.gain.setValueAtTime(0.0001, debut + i * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.35, debut + i * 0.45 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, debut + i * 0.45 + 0.3);
    osc.connect(gain).connect(audio.destination);
    osc.start(debut + i * 0.45);
    osc.stop(debut + i * 0.45 + 0.32);
  }
  navigator.vibrate?.([300, 150, 300, 150, 300]);
}

/** Notification système (une fois par WO et par échéance). */
async function notifier(tache) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const titre = t("alarmes.titreNotif", { wo: numeroWo(tache) || tache.titre });
  const options = { body: t("alarmes.corpsNotif", { titre: tache.titre, echeance: quand(echeanceDe(tache)) }), tag: `retard-${tache.id}`,
    icon: "icon-192.png", badge: "icon-192.png", requireInteraction: true, data: { tacheId: tache.id } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(titre, options); else new Notification(titre, options);
  } catch (err) { console.warn("Notification", err); }
}

/** Demande l'autorisation des notifications (appelé depuis un geste de l'utilisateur). */
export async function autoriserNotifications() {
  if (!("Notification" in window)) return "indisponible";
  if (Notification.permission === "default") await Notification.requestPermission().catch(() => {});
  return Notification.permission;
}

/** Vérifie tous les WO : bandeau, son et notification pour ceux en retard. */
export async function verifier() {
  const maintenant = Date.now();
  const taches = (await db.listeTaches()).filter((x) => enRetard(x, maintenant));
  const nonAcquittees = taches.filter((x) => x.acquitte !== cle(x));
  // Notification : une seule fois par échéance.
  for (const x of taches) {
    if (x.notifie !== cle(x)) {
      await notifier(x);
      await db.sauverTache({ ...x, notifie: cle(x) });
    }
  }
  // Son : tant qu'un retard n'est pas acquitté, au plus une fois par minute, app au premier plan.
  if (nonAcquittees.length && document.visibilityState === "visible" && maintenant - derniereSonnerie > 55e3) {
    derniereSonnerie = maintenant;
    sonner();
  }
  rendreBandeau(taches, nonAcquittees);
  return taches;
}

function rendreBandeau(taches, nonAcquittees) {
  const zone = $("#bandeau-retards");
  zone.hidden = !taches.length;
  document.body.classList.toggle("retards", taches.length > 0);
  if (!taches.length) return;
  const lignes = taches.map((x) => {
    const ligne = document.createElement("div");
    ligne.className = "retard-ligne" + (nonAcquittees.includes(x) ? " sonne" : "");
    const ouvrir = document.createElement("button");
    ouvrir.type = "button";
    ouvrir.className = "retard-ouvrir";
    ouvrir.innerHTML = `<b>⚠ ${echapper(numeroWo(x) ? `WO ${numeroWo(x)}` : x.titre)}</b><small>${echapper(t("alarmes.depuis", { echeance: quand(echeanceDe(x)) }))}</small>`;
    ouvrir.onclick = () => quandOuvrir(x.id);
    ligne.append(ouvrir);
    if (nonAcquittees.includes(x)) {
      const ack = document.createElement("button");
      ack.type = "button";
      ack.className = "retard-acquitter";
      ack.textContent = t("alarmes.acquitter");
      ack.onclick = async () => { await db.sauverTache({ ...x, acquitte: cle(x) }); verifier(); };
      ligne.append(ack);
    }
    return ligne;
  });
  const titre = document.createElement("p");
  titre.className = "retard-titre";
  titre.textContent = t("alarmes.titre", { n: String(taches.length) });
  zone.replaceChildren(titre, ...lignes);
}

/** Démarrage : vérification maintenant, au retour au premier plan et chaque minute. */
export function initAlarmes({ ouvrirTache }) {
  quandOuvrir = ouvrirTache;
  verifier();
  setInterval(verifier, 60e3);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") verifier(); });
  window.addEventListener("langue", verifier);
  // Notification touchée (service worker) : ouvrir la tâche concernée.
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.ouvrirTache) quandOuvrir(e.data.ouvrirTache); });
}
