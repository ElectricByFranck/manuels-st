// Réglages d'apparence : l'écran 🎨 dans ⚙️ Réglages. Le moteur est dans theme.js.
// La photo de fond est réduite puis gardée dans la base du téléphone (jamais envoyée).
import * as db from "./db.js";

const $ = (s) => document.querySelector(s);
const A = window.APPARENCE;
let urlPhoto = null;

async function poserPhoto(a) {
  if (urlPhoto) { URL.revokeObjectURL(urlPhoto); urlPhoto = null; }
  $("#photo-reglages").hidden = a.fond !== "photo";
  if (a.fond !== "photo") return;
  const blob = await db.lireReglage("fondPhoto");
  if (!blob) { document.documentElement.style.setProperty("--fond-image", "none"); return; }
  urlPhoto = URL.createObjectURL(blob);
  document.documentElement.style.setProperty("--fond-image", `url("${urlPhoto}")`);
}

/** Réduit la photo (1600 px max) pour économiser la mémoire du téléphone. */
async function reduire(fichier) {
  const image = await createImageBitmap(fichier);
  const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * ratio);
  canvas.height = Math.round(image.height * ratio);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  return new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
}

function remplir(select, options, valeur) {
  if (!select.options.length) for (const [cle, nom] of Object.entries(options)) select.add(new Option(nom, cle));
  select.value = valeur;
}

function majFormulaire(a) {
  remplir($("#ap-theme"), Object.fromEntries(Object.entries(A.THEMES).map(([k, t]) => [k, t.nom])), a.theme);
  remplir($("#ap-police"), Object.fromEntries(Object.entries(A.POLICES).map(([k, p]) => [k, p.nom])), a.police);
  remplir($("#ap-taille"), Object.fromEntries(Object.entries(A.TAILLES).map(([k, t]) => [k, t.nom])), a.taille);
  remplir($("#ap-fond"), A.FONDS, a.fond);
  $("#ap-voile").value = a.voile;
  for (const b of document.querySelectorAll("#ap-accents button")) b.classList.toggle("actif", b.dataset.accent === a.accent);
  for (const [k, p] of Object.entries(A.POLICES)) {
    const o = [...$("#ap-police").options].find((x) => x.value === k);
    if (o) o.style.fontFamily = p.css;
  }
}

function changer(modif) {
  const a = { ...A.lire(), ...modif };
  A.enregistrer(a);
  majFormulaire(a);
  return a;
}

export function initApparence() {
  // Pastilles de couleur d'accent
  const zone = $("#ap-accents");
  for (const [couleur, nom] of Object.entries(A.ACCENTS)) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.accent = couleur;
    b.title = nom;
    b.setAttribute("aria-label", `Accent ${nom}`);
    if (couleur) b.style.background = couleur; else { b.textContent = "Thème"; b.className = "du-theme"; }
    b.onclick = () => changer({ accent: couleur });
    zone.append(b);
  }
  $("#ap-theme").onchange = (e) => changer({ theme: e.target.value });
  $("#ap-police").onchange = (e) => changer({ police: e.target.value });
  $("#ap-taille").onchange = (e) => changer({ taille: e.target.value });
  $("#ap-fond").onchange = async (e) => {
    const a = changer({ fond: e.target.value });
    await poserPhoto(a);
    if (a.fond === "photo" && !(await db.lireReglage("fondPhoto"))) $("#ap-photo").click();
  };
  $("#ap-voile").oninput = (e) => changer({ voile: Number(e.target.value) });
  $("#ap-photo").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      await db.ecrireReglage("fondPhoto", await reduire(f));
      await poserPhoto(changer({ fond: "photo" }));
      $("#ap-etat").textContent = "";
    } catch (err) {
      $("#ap-etat").textContent = `✗ Photo illisible (${err?.message || err}).`;
    }
  });
  $("#ap-reinitialiser").onclick = async () => {
    await db.ecrireReglage("fondPhoto", null);
    const a = changer({ ...A.DEFAUT });
    await poserPhoto(a);
  };
  const a = A.lire();
  majFormulaire(a);
  poserPhoto(a).catch(console.error);
}
