// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Page du quart : 📷 photos du quart (pas liées à une tâche) et 👥 personnes impliquées.
// Les photos du quart sont rangées avec celles des tâches, sous la clé « quart-<id> ».
import * as db from "./db.js";
import { t } from "./i18n.js";
import { $, echapper, toast, menuContextuel, appuiLongSur } from "./interface.js";
import { quartOuvert, sauverQuart } from "./quart.js";
import { reduire, voirPhoto, collegues } from "./taches.js";

export const clePhotos = (quartId) => `quart-${quartId}`;

// ---------- 📷 Photos du quart ----------
let urls = [];
export async function rendrePhotos() {
  const q = await quartOuvert();
  if (!q) return;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  const photos = await db.photosDe(clePhotos(q.id));
  $("#quart-photos").replaceChildren(...photos.map((p) => {
    const url = URL.createObjectURL(p.blob);
    urls.push(url);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vignette";
    b.dataset.id = p.id;
    b.setAttribute("aria-label", p.description || t("photos.photo"));
    b.innerHTML = `<img src="${url}" alt="">${p.description ? `<small>${echapper(p.description)}</small>` : ""}`;
    b.onclick = () => voirPhoto(url, p.description);
    return b;
  }));
}
async function ajouter(fichiers) {
  const q = await quartOuvert();
  if (!q) return;
  for (const f of fichiers) {
    try { await db.sauverPhoto({ tacheId: clePhotos(q.id), blob: await reduire(f), description: "", cree: Date.now() }); }
    catch (err) { console.error(err); toast(t("photos.illisible")); }
  }
  rendrePhotos();
}
for (const id of ["#quart-photo-camera", "#quart-photo-galerie"]) {
  $(id).addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; ajouter(f); });
}
// Appui long sur une photo du quart : description · supprimer.
appuiLongSur($("#quart-photos"), ".vignette", (el, x, y) => {
  const id = Number(el.dataset.id);
  menuContextuel([
    ["✎", t("photos.description"), async () => {
      const p = await db.lirePhoto(id);
      const texte = prompt(t("photos.descriptionPrompt"), p?.description || "");
      if (texte === null || !p) return;
      await db.sauverPhoto({ ...p, description: texte.trim() });
      rendrePhotos();
    }],
    ["🗑", t("commun.supprimer"), async () => {
      if (!confirm(t("photos.supprimerConfirm"))) return;
      await db.supprimerPhoto(id);
      rendrePhotos();
    }, true],
  ], x, y);
});

// ---------- 👥 Personnes impliquées (liste de collègues réutilisable) ----------
export async function rendrePersonnes() {
  const q = await quartOuvert();
  if (!q) return;
  const choisies = q.personnes || [];
  const toutes = [...new Set([...collegues.liste(), ...choisies])];
  $("#resume-personnes").textContent = choisies.join(", ");
  $("#quart-personnes").replaceChildren(...toutes.map((nom) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "puce";
    b.textContent = nom;
    b.setAttribute("aria-pressed", String(choisies.includes(nom)));
    b.onclick = async () => {
      const l = new Set((await quartOuvert()).personnes || []);
      if (l.has(nom)) l.delete(nom); else l.add(nom);
      await sauverQuart({ personnes: [...l] });
      rendrePersonnes();
    };
    return b;
  }));
}
$("#quart-personne-ajouter").onclick = async () => {
  const nom = prompt(t("collegues.ajouterPrompt"))?.trim();
  if (!nom) return;
  collegues.ajouter(nom);
  const q = await quartOuvert();
  await sauverQuart({ personnes: [...new Set([...(q.personnes || []), nom])] });
  rendrePersonnes();
};
window.addEventListener("langue", () => rendrePhotos());
