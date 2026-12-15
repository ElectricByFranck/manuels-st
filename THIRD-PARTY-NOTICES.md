# Composants tiers / Third-party notices

Le code de l'application S&C ElectricByFranck est sous licence **PolyForm Noncommercial 1.0.0** (voir `LICENSE.md`).
Les composants ci-dessous, inclus dans le dossier `vendor/`, appartiennent à leurs auteurs et restent sous **leur propre licence** :
la licence de l'app ne s'applique pas à eux.

The S&C ElectricByFranck application code is licensed under **PolyForm Noncommercial 1.0.0** (see `LICENSE.md`).
The components below, shipped in `vendor/`, belong to their respective authors and remain under **their own licenses**.

| Composant | Fichiers | Auteur | Licence |
|---|---|---|---|
| PDF.js | `vendor/pdf.min.mjs`, `vendor/pdf.worker.min.mjs` | Mozilla Foundation | Apache License 2.0 |
| Transformers.js 3.8.1 | `vendor/sens/transformers.web.min.js` | Hugging Face | Apache License 2.0 |
| ONNX Runtime Web 1.22 | `vendor/sens/ort.wasm.min.mjs`, `vendor/sens/ort-wasm-simd-threaded.mjs`, `vendor/sens/ort-wasm-simd-threaded.wasm` | Microsoft Corporation | MIT License |
| multilingual-e5-small (modèle, téléchargé à l'activation, **pas** dans ce dépôt) | — | intfloat / Xenova (Hugging Face) | MIT License |

Le texte complet de la licence Apache 2.0 est dans `vendor/sens/LICENSE-transformers.txt` (il s'applique aussi à PDF.js).
Seule modification apportée aux fichiers tiers : dans `transformers.web.min.js`, les imports `onnxruntime-common` et
`onnxruntime-web` pointent vers `./ort.wasm.min.mjs` (voir `vendor/sens/LISEZMOI.txt`).

## MIT License (ONNX Runtime Web)

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
