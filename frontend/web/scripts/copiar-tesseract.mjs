// Copia a public/tesseract los archivos del OCR (tesseract.js) para servirlos
// desde el mismo dominio: la politica de seguridad (CSP) del sitio no permite
// cargar scripts ni workers desde CDN externos. Se ejecuta antes de dev/build.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const destino = join(process.cwd(), "public", "tesseract");
const copias = [];
try {
  const tjs = dirname(require.resolve("tesseract.js/package.json"));
  const core = dirname(require.resolve("tesseract.js-core/package.json"));
  const eng = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
  copias.push([join(tjs, "dist", "worker.min.js"), "worker.min.js"]);
  for (const f of ["tesseract-core-simd-lstm.wasm", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-lstm.wasm", "tesseract-core-lstm.wasm.js"]) copias.push([join(core, f), join("core", f)]);
  copias.push([join(eng, "4.0.0_best_int", "eng.traineddata.gz"), join("lang", "eng.traineddata.gz")]);
} catch (e) {
  console.warn("[copiar-tesseract] faltan paquetes de OCR; la lectura OCR de PDF no estará disponible:", e.message);
  process.exit(0);
}
for (const [de, a] of copias) {
  if (!existsSync(de)) {
    console.warn("[copiar-tesseract] no existe", de);
    continue;
  }
  const d = join(destino, a);
  mkdirSync(dirname(d), { recursive: true });
  copyFileSync(de, d);
}
console.log(`[copiar-tesseract] ${copias.length} archivos en public/tesseract`);
