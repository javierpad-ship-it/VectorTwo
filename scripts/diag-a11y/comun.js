/* eslint-disable @typescript-eslint/no-require-imports */
/*
 * Herramientas del diagnóstico de diseño del 2026-12-15 (docs/diagnosticos/2026-12-15-diseno.md), copiadas para la medición de cierre de UX 10
 * (ficha ux10 §6.1). Sin datos reales: Supabase es un simulado (`mock-supabase.js`, usuarios ficticios) y las respuestas de /api salen de los
 * fixtures sintéticos de tests/ (volcados con `volcar.test.ts`).
 *
 * Uso (Playwright y su Chromium aparte; `PLAYWRIGHT` apunta al paquete si no está en node_modules):
 *   1. node scripts/diag-a11y/mock-supabase.js                       (Supabase ficticio en 127.0.0.1:54399)
 *   2. npx vitest run --config scripts/diag-a11y/vitest.volcar.config.mjs   (vuelca los fixtures a $DIAG_DIR/fix)
 *   3. la app con NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 en el puerto 3277 (o DIAG_BASE)
 *   4. node scripts/diag-a11y/axe.js   ·   node scripts/diag-a11y/teclado.js   ·   cap1.js, cap2.js, daltonismo.js…
 */
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("fs");
const { cookieDe } = require("./sesion");
const BASE = process.env.DIAG_BASE || "http://127.0.0.1:3277";
const path = require("path");
const os = require("os");
// Carpeta de trabajo (fixtures volcados en `fix/`, capturas en `cap/`, `axe.json`), FUERA del repositorio: `DIAG_DIR` o la temporal del sistema.
const DIR = process.env.DIAG_DIR || path.join(os.tmpdir(), "diag-a11y");
const RAIZ = path.resolve(__dirname, "..", "..");
const fx = (n) => fs.readFileSync(`${DIR}/fix/${n}.json`, "utf8");
const MAPA = [
  [/^\/api\/cobertura$/, () => fx(process.env.COB || "cobertura-simple")],
  [/^\/api\/flujo\/huecos$/, () => fx("huecos")],
  [/^\/api\/flujo\/fila$/, () => fx("fila")],
  [/^\/api\/flujo$/, () => fx("flujo")],
  [/^\/api\/compras$/, () => fx("compras")],
  [/^\/api\/mesa\/opciones$/, () => fx("mesa-opciones")],
  [/^\/api\/mesa$/, () => fx("mesa")],
  [/^\/api\/mesa\/laminas\/[^/]+$/, () => fx("mesa-detalle")],
  [/^\/api\/compras\/[0-9a-f-]{36}$/, () => fx("compra1")],
  [/^\/api\/proyeccion$/, () => fx("proyeccion")],
  [/^\/api\/precios-objetivo$/, () => fx("precios")],
];
async function contexto(browser, rol, vp, extra = {}) {
  const ctx = await browser.newContext({ viewport: vp, locale: "es-PE", timezoneId: "America/Lima", ...extra });
  if (rol) await ctx.addCookies([cookieDe(rol)]);
  await ctx.route("**/api/**", (route) => {
    const u = new URL(route.request().url());
    if (route.request().method() !== "GET") return route.continue();
    for (const [re, f] of MAPA) if (re.test(u.pathname)) return route.fulfill({ status: 200, contentType: "application/json", body: f() });
    return route.continue();
  });
  return ctx;
}
async function abrir(ctx, ruta) {
  const p = await ctx.newPage();
  await p.goto(BASE + ruta, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(700);
  return p;
}
fs.mkdirSync(`${DIR}/cap`, { recursive: true });
module.exports = { chromium, contexto, abrir, BASE, DIR, RAIZ, fs };
