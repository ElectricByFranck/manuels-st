// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Page du quart : 👥 personnes impliquées. (Les photos sont dans chaque tâche.)
// clePhotos : les anciennes photos « du quart » (avant la v48) restent lisibles dans le Carnet.
import { t } from "./i18n.js";
import { $ } from "./interface.js";
import { quartOuvert, sauverQuart } from "./quart.js";
import { collegues } from "./taches.js";

export const clePhotos = (quartId) => `quart-${quartId}`;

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
