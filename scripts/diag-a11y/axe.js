/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, contexto, abrir, DIR, RAIZ, fs } = require("./comun");
const AXE = fs.readFileSync(require("path").join(RAIZ, "node_modules/axe-core/axe.min.js"), "utf8");
const D = { width: 1440, height: 900 }, M = { width: 390, height: 844 };
const RUTAS = ["/", "/compras", "/compras/flujo", "/compras/registro", "/compras/registro?nueva=1", "/compras/agrupadores", "/compras/fotos", "/compras/proveedores", "/planificacion/mesa", "/planificacion/seguimiento", "/planificacion/aprobacion-direccion", "/planificacion/proyeccion", "/planificacion/curvas-estacionalidad", "/planificacion/marcas-barrer", "/planificacion/venta-stock", "/maestros/arbol", "/maestros/responsables", "/maestros/precios-objetivo", "/maestros/marcas", "/maestros/estacionalidad", "/maestros/tiendas", "/maestros/intercompany", "/usuarios", "/administracion/aprobadores", "/administracion/ia", "/acerca"];
(async () => {
  const b = await chromium.launch();
  const res = {};
  for (const [et, vp, rol, extra] of [["escritorio", D, "admin", {}], ["movil", M, "admin", { hasTouch: true, isMobile: true }]]) {
    const ctx = await contexto(b, rol, vp, extra);
    for (const r of RUTAS) {
      const p = await abrir(ctx, r);
      await p.addScriptTag({ content: AXE });
      const out = await p.evaluate(async () => {
        const r = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] } });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ej: v.nodes.slice(0, 3).map((n) => ({ html: n.html.slice(0, 160), msg: (n.any[0]?.message || n.all[0]?.message || n.none[0]?.message || "").slice(0, 160) })) }));
      });
      // medidas propias
      const med = await p.evaluate(() => {
        const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
        const inter = [...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,[role=tab],[role=switch],summary")].filter(vis);
        const peq = inter.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; });
        const peq44 = inter.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; });
        const tam = {};
        const w = document.createTreeWalker(document.querySelector("main") || document.body, NodeFilter.SHOW_TEXT);
        let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (!t) continue; const e = n.parentElement; if (!vis(e)) continue; const fs = Math.round(parseFloat(getComputedStyle(e).fontSize)); tam[fs] = (tam[fs] || 0) + t.length; }
        return { inter: inter.length, lt24: peq.length, lt24ej: peq.slice(0, 5).map((e) => `${e.tagName}:${(e.getAttribute("aria-label") || e.textContent || e.type || "").trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`), lt44: peq44.length, tam, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
      });
      res[`${et} ${r}`] = { axe: out, med };
      await p.close();
    }
    await ctx.close();
  }
  // login sin sesión
  const ctx = await contexto(b, null, D);
  const p = await abrir(ctx, "/login");
  await p.addScriptTag({ content: AXE });
  res["login"] = { axe: await p.evaluate(async () => (await axe.run()).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ej: v.nodes.slice(0, 2).map((n) => ({ html: n.html.slice(0, 160) })) }))) };
  fs.writeFileSync(`${DIR}/axe.json`, JSON.stringify(res, null, 1));
  await b.close();
})();
