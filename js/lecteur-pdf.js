// Lecture des PDF sur le téléphone avec pdf.js (aucun envoi sur Internet).
import * as pdfjs from "../vendor/pdf.min.mjs";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;

export async function ouvrirPdf(blob) {
  return pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
}

/** Libère la mémoire d'un PDF ouvert. */
export function fermerPdf(doc) {
  return doc?.loadingTask?.destroy();
}

/** Extrait le texte de chaque page. progression(n, total) est appelée au fil de l'eau. */
export async function extraireTexte(blob, progression = () => {}) {
  const doc = await ouvrirPdf(blob);
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const contenu = await page.getTextContent();
    const texte = contenu.items.map((i) => i.str + (i.hasEOL ? "\n" : " ")).join("")
      .replace(/[ \t]+/g, " ").trim();
    pages.push({ page: n, texte });
    page.cleanup();
    progression(n, doc.numPages);
  }
  await fermerPdf(doc);
  return pages;
}

/** Dessine une page dans un <canvas> à la largeur demandée (net sur écran Retina).
 *  surligner (facultatif) : mots à surligner en jaune (recherche dans le manuel). */
export async function dessinerPage(doc, numero, canvas, largeur, surligner = []) {
  const page = await doc.getPage(numero);
  const base = page.getViewport({ scale: 1 });
  const ratio = window.devicePixelRatio || 1;
  const vue = page.getViewport({ scale: (largeur / base.width) * ratio });
  canvas.width = vue.width;
  canvas.height = vue.height;
  canvas.style.width = `${vue.width / ratio}px`;
  const ctx = canvas.getContext("2d");
  await page.render({ canvas, canvasContext: ctx, viewport: vue }).promise;
  if (!surligner.length) return;
  // Surlignage : les morceaux de texte de la page qui contiennent un des mots cherchés.
  const contenu = await page.getTextContent();
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "rgba(255, 214, 0, 0.55)";
  for (const item of contenu.items) {
    if (!item.str || !surligner.some((m) => sansAccents(item.str).includes(m))) continue;
    const t = pdfjs.Util.transform(vue.transform, item.transform);
    const haut = Math.hypot(t[2], t[3]);
    ctx.fillRect(t[4], t[5] - haut, item.width * vue.scale, haut * 1.15);
  }
  ctx.restore();
}
/** Minuscules sans accents (« Défaut » = « defaut »). */
export const sansAccents = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
