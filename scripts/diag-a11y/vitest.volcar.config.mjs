// Vuelca los fixtures sintéticos de tests/ como JSON para el simulado de /api (`comun.js`). Uso: npx vitest run --config scripts/diag-a11y/vitest.volcar.config.mjs
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..", "..");
const DIR = process.env.DIAG_DIR || path.join(os.tmpdir(), "diag-a11y");

const config = {
  root: RAIZ,
  cacheDir: path.join(DIR, ".vite"),
  server: { fs: { strict: false } },
  test: { include: [path.join(AQUI, "*.test.ts")], environment: "node", setupFiles: ["tests/setup-sin-red.ts", "tests/setup-rend1.ts"] },
  resolve: { alias: { "@": path.join(RAIZ, "src"), "server-only": path.join(RAIZ, "tests/server-only.vacio.ts") } },
};

export default config;
