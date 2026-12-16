/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { cookieDe } = require("./sesion");
const { BASE, DIR } = require("./comun");
const RUTAS = ["/", "/acerca", "/compras", "/compras/flujo", "/compras/registro", "/compras/registro/nueva", "/compras/agrupadores", "/compras/fotos", "/compras/proveedores", "/planificacion/mesa", "/planificacion/seguimiento", "/planificacion/aprobacion-direccion", "/planificacion/proyeccion", "/planificacion/curvas-estacionalidad", "/planificacion/marcas-barrer", "/planificacion/venta-stock", "/maestros/arbol", "/maestros/responsables", "/maestros/precios-objetivo", "/maestros/marcas", "/maestros/estacionalidad", "/maestros/agrupacion-gmle", "/maestros/tiendas", "/maestros/intercompany", "/usuarios", "/administracion/aprobadores", "/administracion/ia"];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-PE", timezoneId: "America/Lima" });
  await ctx.addCookies([cookieDe("admin")]);
  const out = {};
  for (const r of RUTAS) {
    const p = await ctx.newPage();
    const apis = [];
    p.on("response", (res) => { const u = new URL(res.url()); if (u.pathname.startsWith("/api/")) apis.push(`${res.status()} ${res.request().method()} ${u.pathname}${u.search}`); });
    const errs = [];
    p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
    await p.goto(BASE + r, { waitUntil: "networkidle", timeout: 30000 }).catch((e) => errs.push("goto " + e.message.slice(0, 100)));
    await p.waitForTimeout(600);
    const info = await p.evaluate(() => ({ title: document.title, h1: [...document.querySelectorAll("h1")].map((h) => h.textContent.trim()), txt: document.querySelector("main")?.innerText.slice(0, 500) }));
    await p.screenshot({ path: `${DIR}/cap/recon${r.replace(/\//g, "_") || "_inicio"}.png`, fullPage: true });
    out[r] = { url: p.url().replace(BASE, ""), ...info, apis, errs };
    await p.close();
  }
  require("fs").writeFileSync(`${DIR}/recon.json`, JSON.stringify(out, null, 1));
  await b.close();
})();
