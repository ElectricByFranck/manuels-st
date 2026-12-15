// Stockage local sur le téléphone (IndexedDB) : les PDF et le texte de chaque page.
const NOM_BASE = "manuels-st";
let basePromise;

function ouvrir() {
  basePromise ??= new Promise((ok, ko) => {
    const req = indexedDB.open(NOM_BASE, 6);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (e.oldVersion < 1) {
        db.createObjectStore("manuels", { keyPath: "nom" });       // {nom, fichier (Blob), nbPages, ajoute, pagesSansTexte}
        const pages = db.createObjectStore("pages", { keyPath: "id" }); // {id: "nom#page", manuel, page, texte}
        pages.createIndex("manuel", "manuel");
        db.createObjectStore("reglages");                          // clé API, etc.
      }
      if (e.oldVersion < 2) {
        // Journal : {id, date, site, equipement, probleme, actions, statut, notes, modifie}
        db.createObjectStore("interventions", { keyPath: "id" });
      }
      if (e.oldVersion < 3) {
        // Agenda : {id, type: travail|ecole|rdv, titre, date, debut, fin, lieu, notes, repetition, jusquau, rappel}
        db.createObjectStore("agenda", { keyPath: "id" });
      }
      if (e.oldVersion < 4) {
        // Feuille de journée : {date, quart, coches: {idTache: true}, notes, modifie}
        db.createObjectStore("journees", { keyPath: "date" });
      }
      if (e.oldVersion < 5) {
        // Recherche par le sens (RAG) : passages des manuels {id (auto), manuel, page, texte}
        const passages = db.createObjectStore("passages", { keyPath: "id", autoIncrement: true });
        passages.createIndex("manuel", "manuel");
        // et leurs vecteurs, un enregistrement par manuel : {manuel, ids: Int32Array, v: Int8Array}
        db.createObjectStore("vecteurs", { keyPath: "manuel" });
      }
      if (e.oldVersion < 6) {
        // Mémoire : problèmes traités avec l'agent et leur résolution
        // {id (auto), date "AAAA-MM-JJ", cree, question, equipement, statut: "ouvert"|"resolu", solution, modifie}
        db.createObjectStore("suivis", { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error);
  });
  return basePromise;
}

function attendre(req) {
  return new Promise((ok, ko) => { req.onsuccess = () => ok(req.result); req.onerror = () => ko(req.error); });
}
function finTransaction(tx) {
  return new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error); });
}

export async function ajouterManuel(manuel, pages) {
  const db = await ouvrir();
  await supprimerManuel(manuel.nom); // remplace une ancienne version du même nom
  const tx = db.transaction(["manuels", "pages"], "readwrite");
  tx.objectStore("manuels").put(manuel);
  for (const p of pages) tx.objectStore("pages").put({ id: `${manuel.nom}#${p.page}`, manuel: manuel.nom, ...p });
  await finTransaction(tx);
}

export async function supprimerManuel(nom) {
  const db = await ouvrir();
  const tx = db.transaction(["manuels", "pages"], "readwrite");
  tx.objectStore("manuels").delete(nom);
  const index = tx.objectStore("pages").index("manuel");
  const cles = await attendre(index.getAllKeys(nom));
  for (const k of cles) tx.objectStore("pages").delete(k);
  await finTransaction(tx);
}

export async function listeManuels() {
  const db = await ouvrir();
  const tous = await attendre(db.transaction("manuels").objectStore("manuels").getAll());
  return tous.map(({ fichier, ...infos }) => ({ ...infos, taille: fichier.size }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export async function fichierManuel(nom) {
  const db = await ouvrir();
  return (await attendre(db.transaction("manuels").objectStore("manuels").get(nom)))?.fichier;
}

export async function toutesLesPages(chaquePage) {
  const db = await ouvrir();
  const req = db.transaction("pages").objectStore("pages").openCursor();
  await new Promise((ok, ko) => {
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return ok();
      chaquePage(c.value);
      c.continue();
    };
    req.onerror = () => ko(req.error);
  });
}

export async function lirePage(id) {
  const db = await ouvrir();
  return attendre(db.transaction("pages").objectStore("pages").get(id));
}

export async function lireReglage(cle) {
  const db = await ouvrir();
  return attendre(db.transaction("reglages").objectStore("reglages").get(cle));
}

export async function ecrireReglage(cle, valeur) {
  const db = await ouvrir();
  const tx = db.transaction("reglages", "readwrite");
  tx.objectStore("reglages").put(valeur, cle);
  await finTransaction(tx);
}

// ---------- Journal des interventions ----------
export async function sauverIntervention(fiche) {
  const db = await ouvrir();
  const tx = db.transaction("interventions", "readwrite");
  tx.objectStore("interventions").put({ ...fiche, modifie: Date.now() });
  await finTransaction(tx);
}

export async function listeInterventions() {
  const db = await ouvrir();
  const toutes = await attendre(db.transaction("interventions").objectStore("interventions").getAll());
  return toutes.sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
}

export async function supprimerIntervention(id) {
  const db = await ouvrir();
  const tx = db.transaction("interventions", "readwrite");
  tx.objectStore("interventions").delete(id);
  await finTransaction(tx);
}

// ---------- Agenda ----------
export async function sauverEvenement(ev) {
  const db = await ouvrir();
  const tx = db.transaction("agenda", "readwrite");
  tx.objectStore("agenda").put(ev);
  await finTransaction(tx);
}

export async function listeEvenements() {
  const db = await ouvrir();
  return attendre(db.transaction("agenda").objectStore("agenda").getAll());
}

export async function supprimerEvenement(id) {
  const db = await ouvrir();
  const tx = db.transaction("agenda", "readwrite");
  tx.objectStore("agenda").delete(id);
  await finTransaction(tx);
}

// ---------- Feuilles de journée ----------
export async function lireJournee(date) {
  const db = await ouvrir();
  return attendre(db.transaction("journees").objectStore("journees").get(date));
}

export async function sauverJournee(j) {
  const db = await ouvrir();
  const tx = db.transaction("journees", "readwrite");
  tx.objectStore("journees").put({ ...j, modifie: Date.now() });
  await finTransaction(tx);
}

export async function listeJournees() {
  const db = await ouvrir();
  return attendre(db.transaction("journees").objectStore("journees").getAll());
}

// ---------- Recherche par le sens : passages et vecteurs ----------
/** Remplace les passages d'un manuel. liste : [{page, texte, v: Int8Array}] */
export async function remplacerPassages(manuel, liste, dimensions) {
  const db = await ouvrir();
  const tx = db.transaction(["passages", "vecteurs"], "readwrite");
  const st = tx.objectStore("passages");
  for (const k of await attendre(st.index("manuel").getAllKeys(manuel))) st.delete(k);
  const ids = new Int32Array(liste.length);
  const v = new Int8Array(liste.length * dimensions);
  liste.forEach((p, i) => {
    v.set(p.v, i * dimensions);
    const req = st.add({ manuel, page: p.page, texte: p.texte });
    req.onsuccess = () => { ids[i] = req.result; };
  });
  // Les ajouts se terminent dans l'ordre : quand ce dernier repère est écrit, tous les ids sont connus.
  const repere = st.add({ manuel: "", page: 0, texte: "" });
  repere.onsuccess = () => {
    st.delete(repere.result);
    tx.objectStore("vecteurs").put({ manuel, ids, v });
  };
  await finTransaction(tx);
}

export async function supprimerPassages(manuel) {
  const db = await ouvrir();
  const tx = db.transaction(["passages", "vecteurs"], "readwrite");
  const st = tx.objectStore("passages");
  for (const k of await attendre(st.index("manuel").getAllKeys(manuel))) st.delete(k);
  tx.objectStore("vecteurs").delete(manuel);
  await finTransaction(tx);
}

export async function tousLesVecteurs() {
  const db = await ouvrir();
  return attendre(db.transaction("vecteurs").objectStore("vecteurs").getAll());
}

export async function lirePassage(id) {
  const db = await ouvrir();
  return attendre(db.transaction("passages").objectStore("passages").get(id));
}

// ---------- Effacement des données personnelles (fonctions retirées) ----------
/** Vide le journal, l'agenda, les feuilles de journée, la routine, les notes et les notes protégées. */
export async function effacerDonneesPersonnelles() {
  const db = await ouvrir();
  const tx = db.transaction(["interventions", "agenda", "journees", "reglages"], "readwrite");
  tx.objectStore("interventions").clear();
  tx.objectStore("agenda").clear();
  tx.objectStore("journees").clear();
  for (const cle of ["routine", "notes", "coffre"]) tx.objectStore("reglages").delete(cle);
  await finTransaction(tx);
}

// ---------- Mémoire : problèmes traités et résolutions ----------
export async function sauverSuivi(suivi) {
  const db = await ouvrir();
  const tx = db.transaction("suivis", "readwrite");
  const req = tx.objectStore("suivis").put({ ...suivi, modifie: Date.now() });
  const id = await attendre(req);
  await finTransaction(tx);
  return id;
}
export async function lireSuivi(id) {
  const db = await ouvrir();
  return attendre(db.transaction("suivis").objectStore("suivis").get(id));
}
export async function listeSuivis() {
  const db = await ouvrir();
  const tous = await attendre(db.transaction("suivis").objectStore("suivis").getAll());
  return tous.sort((a, b) => b.cree - a.cree);
}
export async function supprimerSuivi(id) {
  const db = await ouvrir();
  const tx = db.transaction("suivis", "readwrite");
  tx.objectStore("suivis").delete(id);
  await finTransaction(tx);
}
/** Remplace toutes les « pages » d'un pseudo-manuel (ex. « Mes résolutions ») dans la recherche par mots. */
export async function remplacerPages(manuel, pages) {
  const db = await ouvrir();
  const tx = db.transaction("pages", "readwrite");
  const st = tx.objectStore("pages");
  for (const k of await attendre(st.index("manuel").getAllKeys(manuel))) st.delete(k);
  for (const p of pages) st.put({ id: `${manuel}#${p.page}`, manuel, page: p.page, texte: p.texte });
  await finTransaction(tx);
}
