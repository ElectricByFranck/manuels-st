// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Service worker : l'application entière reste disponible sans réseau.
// Les manuels, eux, sont dans la base du téléphone (IndexedDB), pas ici.
const VERSION = "v62";
const FICHIERS = ["./", "index.html", "style.css", "manifest.webmanifest",
  "js/app.js", "js/db.js", "js/lecteur-pdf.js", "js/recherche.js", "js/glossaire.js", "js/agent-local.js", "js/theme.js", "js/apparence.js", "js/conversations.js", "js/sens.js", "js/passages.js", "js/rag.js", "js/agent-cloud.js", "js/i18n.js", "js/interface.js", "js/lecteur.js", "js/manuels.js", "js/carnet.js", "js/reglages.js", "js/agent-ui.js", "js/taches.js", "js/quart.js", "js/quart-details.js", "js/priorites.js", "js/myplace.js", "js/coffre-crypto.js", "js/sauvegarde.js", "js/rapport.js", "js/alarmes.js", "js/langues/fr.js", "js/langues/en.js",
  "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs",
  "icon-180.png", "icon-192.png", "icon-512.png"];

// Réseau faible (tunnel, local technique) : au-delà de ce délai, on sert la copie du téléphone.
const DELAI_RESEAU = 2500;
// Après un délai dépassé ou un échec, on sert la copie directement pendant 30 s.
const MEMOIRE_LENTEUR = 30000;
let reseauLentJusqua = 0;

self.addEventListener("install", (e) => {
  // cache: "reload" : contourne le cache HTTP pour prendre les fichiers réellement en ligne.
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  // Ne supprime QUE les anciennes copies de l'app (v9, v10…). Surtout pas les caches
  // « sens-1 » et « transformers-cache » : ils contiennent le modèle de recherche par le sens (≈ 140 Mo).
  e.waitUntil(caches.keys().then((cles) => Promise.all(
    cles.filter((k) => /^v\d+$/.test(k) && k !== VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});

/** Télécharge et met la copie du téléphone à jour. Renvoie la réponse, ou null en cas d'échec.
 *  « no-cache » : demande toujours au serveur si le fichier a changé (sinon le cache HTTP
 *  d'iOS peut servir une ancienne version pendant 10 minutes après une mise à jour). */
function telecharger(req, cache) {
  return fetch(new Request(req.url, { cache: "no-cache", credentials: "same-origin" })).then((rep) => {
    if (!rep.ok) return null;
    return cache.put(req, rep.clone()).then(() => rep, () => rep);
  }).catch(() => null);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // seul le téléchargement du modèle sort du téléphone
  e.respondWith((async () => {
    // Moteur de la recherche par le sens (11 Mo) : rangé à part, gardé d'une version de l'app à l'autre,
    // téléchargé seulement si on active cette recherche (Réglages).
    if (url.pathname.includes("/vendor/sens/")) {
      const sens = await caches.open("sens-1");
      return (await sens.match(e.request, { ignoreSearch: true })) || (await telecharger(e.request, sens)) || Response.error();
    }
    const cache = await caches.open(VERSION);
    const copie = await cache.match(e.request, { ignoreSearch: true });

    // Bibliothèques (plusieurs Mo) et icônes : toujours la copie du téléphone, sans réseau.
    // Elles ne sont retéléchargées qu'au changement de VERSION (après un « npm run build »,
    // augmente VERSION ci-dessus pour que les téléphones reprennent les nouveaux fichiers).
    const fige = url.pathname.includes("/vendor/") || url.pathname.endsWith(".png");
    if (copie && fige) return copie;

    const reseau = telecharger(e.request, cache);
    e.waitUntil(reseau); // la mise à jour continue en arrière-plan
    if (!copie) return (await reseau) || Response.error();

    // Réseau déjà jugé lent ou absent il y a peu : la copie tout de suite, sans attendre
    // à nouveau pour chaque fichier (sinon les délais s'additionnent module après module).
    if (Date.now() < reseauLentJusqua) return copie;

    // Code de l'app (petits fichiers) : la version en ligne si elle arrive vite, sinon la copie.
    // La version téléchargée en retard est quand même enregistrée pour la prochaine ouverture.
    const delai = new Promise((ok) => setTimeout(() => ok(null), DELAI_RESEAU));
    const rep = await Promise.race([reseau, delai]);
    if (rep) return rep;
    reseauLentJusqua = Date.now() + MEMOIRE_LENTEUR;
    return copie;
  })());
});

// Notification d'un WO en retard touchée : l'app s'ouvre (ou revient au premier plan) sur la tâche concernée.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const tacheId = e.notification.data?.tacheId;
  e.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = fenetres.find((c) => new URL(c.url).origin === location.origin);
    if (app) { await app.focus(); if (tacheId) app.postMessage({ ouvrirTache: tacheId }); return; }
    await self.clients.openWindow("./");
  })());
});
