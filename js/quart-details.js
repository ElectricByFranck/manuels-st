// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Page du quart : 👥 personnes impliquées. (Les photos sont dans chaque tâche.)
// clePhotos : les anciennes photos « du quart » (avant la v48) restent lisibles dans le Carnet.
import { t } from "./i18n.js";
import { $, listeSelective } from "./interface.js";
import { quartOuvert, sauverQuart } from "./quart.js";
import { collegues } from "./taches.js";

export const clePhotos = (quartId) => `quart-${quartId}`;

// ---------- 👥 Personnes impliquées (liste de collègues réutilisable) ----------
export async function rendrePersonnes() {
  const q = await quartOuvert();
  if (!q) return;
  const choisies = q.personnes || [];
  $("#resume-personnes").textContent = choisies.join(", ");
  const changer = async (nom, garder) => {
    const l = new Set((await quartOuvert()).personnes || []);
    if (garder) l.add(nom); else l.delete(nom);
    await sauverQuart({ personnes: [...l] });
  };
  listeSelective($("#quart-personnes"), {
    choisis: choisies,
    autres: collegues.liste().filter((n) => !choisies.includes(n)),
    retirer: (nom) => changer(nom, false),
    ajouter: (nom) => changer(nom, true),
    rendre: rendrePersonnes,
    aria: t("quart.ajouterPersonne"),
  });
  // Aucun collègue enregistré : on les ajoute dans Réglages › Collègues.
  $("#quart-personnes-vide").hidden = collegues.liste().length > 0 || choisies.length > 0;
}
