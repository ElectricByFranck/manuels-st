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

/** Dessine une page dans un <canvas> à la largeur demandée (net sur écran Retina). */
export async function dessinerPage(doc, numero, canvas, largeur) {
  const page = await doc.getPage(numero);
  const base = page.getViewport({ scale: 1 });
  const ratio = window.devicePixelRatio || 1;
  const vue = page.getViewport({ scale: (largeur / base.width) * ratio });
  canvas.width = vue.width;
  canvas.height = vue.height;
  canvas.style.width = `${vue.width / ratio}px`;
  await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport: vue }).promise;
}
