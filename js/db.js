// S&C ElectricByFranck · © 2026 ElectricByFranck · EBF-24AD-74AA-AFC7 · voir LICENSE.md
// Stockage local sur le téléphone (IndexedDB). Rien ne sort du téléphone.
//  - manuels : {nom, fichier (Blob), nbPages, pagesSansTexte, taille, ajoute, source?}
//  - pages   : {id: "nom#page", manuel, page, texte}  → recherche par mots clés
//  - carnet  : {id (auto), type, date "AAAA-MM-JJ", texte, cree, modifie}  → rubrique personnelle
//  - reglages: valeurs diverses (clé → valeur)
//  - passages / vecteurs : index de la recherche par le sens (agent IA, optionnel)
//  - suivis  : ancienne Mémoire, migrée dans le carnet
const NOM_BASE = "manuels-st";
const VERSION_BASE = 7;
let basePromise;

function ouvrir() {
  basePromise ??= new Promise((ok, ko) => {
    const req = indexedDB.open(NOM_BASE, VERSION_BASE);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (e.oldVersion < 1) {
        db.createObjectStore("manuels", { keyPath: "nom" });
        const pages = db.createObjectStore("pages", { keyPath: "id" });
        pages.createIndex("manuel", "manuel");
        db.createObjectStore("reglages");
      }
      if (e.oldVersion < 5) {
        const passages = db.createObjectStore("passages", { keyPath: "id", autoIncrement: true });
        passages.createIndex("manuel", "manuel");
        db.createObjectStore("vecteurs", { keyPath: "manuel" });
      }
      if (e.oldVersion < 6) db.createObjectStore("suivis", { keyPath: "id", autoIncrement: true });
      if (e.oldVersion < 7) {
        // Rubrique personnelle (tâches du superviseur, rapports de fin de quart, notes de dépannage).
        const carnet = db.createObjectStore("carnet", { keyPath: "id", autoIncrement: true });
        carnet.createIndex("date", "date");
        // Anciennes fonctions retirées (journal, agenda, feuilles de journée) : déjà vidées, on enlève leurs espaces.
        for (const ancien of ["interventions", "agenda", "journees"]) {
          if (db.objectStoreNames.contains(ancien)) db.deleteObjectStore(ancien);
        }
      }
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error);
    req.onblocked = () => console.warn("Base bloquée par un autre onglet de l'app : ferme-le.");
  });
  return basePromise;
}

function attendre(req) {
  return new Promise((ok, ko) => { req.onsuccess = () => ok(req.result); req.onerror = () => ko(req.error); });
}
function finTransaction(tx) {
  return new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error); });
}

// ---------- Manuels ----------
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
  const req = index.openKeyCursor(IDBKeyRange.only(nom));
  req.onsuccess = () => {
    const c = req.result;
    if (c) { tx.objectStore("pages").delete(c.primaryKey); c.continue(); }
  };
  await finTransaction(tx);
}

/** Met à jour la fiche d'un manuel (ex. son lien d'origine) sans toucher à ses pages. */
export async function majManuel(manuel) {
  const db = await ouvrir();
  const tx = db.transaction("manuels", "readwrite");
  tx.objectStore("manuels").put(manuel);
  await finTransaction(tx);
}

/** Liste des manuels (sans le fichier PDF, pour rester léger). */
export async function listeManuels() {
  const db = await ouvrir();
  const tous = await attendre(db.transaction("manuels").objectStore("manuels").getAll());
  return tous.map(({ fichier, ...m }) => ({ ...m, taille: m.taille ?? fichier?.size ?? 0 }));
}

export async function fichierManuel(nom) {
  const db = await ouvrir();
  return (await attendre(db.transaction("manuels").objectStore("manuels").get(nom)))?.fichier;
}

/** Parcourt toutes les pages de tous les manuels (recherche par mots clés). */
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

// ---------- Réglages ----------
export async function lireReglage(cle) {
  const db = await ouvrir();
  return attendre(db.transaction("reglages").objectStore("reglages").get(cle));
}

export async function ecrireReglage(cle, valeur) {
  const db = await ouvrir();
  const tx = db.transaction("reglages", "readwrite");
  if (valeur == null) tx.objectStore("reglages").delete(cle);
  else tx.objectStore("reglages").put(valeur, cle);
  await finTransaction(tx);
}

// ---------- Carnet ----------
export async function sauverEntree(entree) {
  const db = await ouvrir();
  const tx = db.transaction("carnet", "readwrite");
  const id = await attendre(tx.objectStore("carnet").put({ ...entree, modifie: Date.now() }));
  await finTransaction(tx);
  return id;
}

export async function lireEntree(id) {
  const db = await ouvrir();
  return attendre(db.transaction("carnet").objectStore("carnet").get(id));
}

/** Toutes les entrées, de la plus récente à la plus ancienne. */
export async function listeEntrees() {
  const db = await ouvrir();
  const toutes = await attendre(db.transaction("carnet").objectStore("carnet").getAll());
  return toutes.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.cree - a.cree);
}

export async function supprimerEntrees(ids) {
  const db = await ouvrir();
  const tx = db.transaction("carnet", "readwrite");
  for (const id of ids) tx.objectStore("carnet").delete(id);
  await finTransaction(tx);
}

// ---------- Index de la recherche par le sens (agent IA, optionnel) ----------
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

// ---------- Ancienne Mémoire (migrée dans le carnet) ----------
export async function listeSuivis() {
  const db = await ouvrir();
  const tous = await attendre(db.transaction("suivis").objectStore("suivis").getAll());
  return tous.sort((a, b) => b.cree - a.cree);
}
