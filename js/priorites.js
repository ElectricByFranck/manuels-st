// S&C ElectricByFranck (c) 2026 ElectricByFranck — origine EBF-24AD-74AA-AFC7
// Priorités des Work Orders : délai de RÉPONSE et délai de RECTIFICATION (en minutes ; 0 = immédiat).
// Modifiables dans Réglages › Priorités des WO. Sans échéance saisie, l'échéance d'un WO = date de la tâche + rectification.
import { t } from "./i18n.js";
import { lireLocal, ecrireLocal } from "./interface.js";

const DEFAUT = [
  { id: "p0", code: "0", reponse: 0, rectification: 30 },
  { id: "p1", code: "1", reponse: 120, rectification: 480 },
];
export const liste = () => lireLocal("wo-priorites", null) || DEFAUT.map((p) => ({ ...p }));
export const sauver = (l) => ecrireLocal("wo-priorites", l);
export const trouver = (id) => liste().find((p) => p.id === id) || null;

/** 0 → « immédiat » ; 30 → « 30 min » ; 480 → « 8 h » ; 90 → « 1 h 30 » ; 2880 → « 2 j ». */
export function texteDuree(min) {
  if (!min) return t("priorites.immediat");
  if (min % 1440 === 0) return `${min / 1440} ${t("priorites.jours")}`;
  if (min < 60) return `${min} min`;
  return min % 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}` : `${min / 60} h`;
}
/** « 30 », « 30 min », « 2h », « 2 h 30 », « 1 j », « immédiat », « 0 » → minutes (null si illisible). */
export function lireDuree(texte) {
  const s = String(texte ?? "").trim().toLowerCase().replace(",", ".");
  if (!s) return null;
  if (/^(0+|imm.*)$/.test(s)) return 0;
  const j = s.match(/^(\d+(?:\.\d+)?)\s*(j|d|jours?|days?)$/);
  if (j) return Math.round(Number(j[1]) * 1440);
  const h = s.match(/^(\d+(?:\.\d+)?)\s*h\s*(\d+)?\s*(?:min)?$/);
  if (h) return Math.round(Number(h[1]) * 60 + Number(h[2] || 0));
  const m = s.match(/^(\d+)\s*(?:min|m)?$/);
  return m ? Number(m[1]) : null;
}
/** Délais au format court « réponse/rectification » : « Immédiate/30 min », « 2 h/8 h ». */
export const delais = (p) => `${texteDuree(p.reponse)}/${texteDuree(p.rectification)}`;
/** « P1 · 2 h/8 h » */
export const libelle = (p) => `P${p.code} · ${delais(p)}`;
