// Travailleur (thread séparé) du modèle de sens : transforme des textes en vecteurs.
// Tourne à part pour ne jamais figer l'écran, et peut être arrêté pour libérer la mémoire.
import { pipeline, env } from "./transformers.web.min.js";

const MODELE = "Xenova/multilingual-e5-small";
env.allowLocalModels = false;
env.useBrowserCache = true; // modèle gardé dans le téléphone (cache « transformers-cache ») : marche hors ligne
env.backends.onnx.wasm.wasmPaths = new URL("./", import.meta.url).href; // moteur fourni avec l'app, pas d'Internet
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

let modele = null;
async function charger(id) {
  modele ??= await pipeline("feature-extraction", MODELE, {
    dtype: "q8", device: "wasm",
    progress_callback: (p) => {
      if (p.status === "progress" && p.total) postMessage({ id, progression: { fichier: p.file, charge: p.loaded, total: p.total } });
    },
  });
  return modele;
}

onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === "charger") {
      await charger(id);
      postMessage({ id, ok: true });
    } else if (type === "vecteurs") {
      const m = await charger(id);
      const sortie = await m(data.textes, { pooling: "mean", normalize: true });
      const brut = new Float32Array(sortie.data);
      postMessage({ id, ok: true, vecteurs: brut }, [brut.buffer]);
    }
  } catch (e) {
    postMessage({ id, erreur: String(e?.message || e) });
  }
};
