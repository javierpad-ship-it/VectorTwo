/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, contexto, abrir, DIR } = require("./comun");
(async () => {
  const b = await chromium.launch();
  // 1) Tab stops hasta el contenido, por rol (1366x768)
  for (const rol of ["admin", "comprador"]) {
    const ctx = await contexto(b, rol, { width: 1366, height: 768 });
    const p = await abrir(ctx, "/compras/flujo");
    let n = 0, primero = null, enMain = false; const sec = [];
    while (n < 80 && !enMain) {
      await p.keyboard.press("Tab"); n++;
      const i = await p.evaluate(() => { const e = document.activeElement; return { t: (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 25), main: !!e.closest("main"), tag: e.tagName }; });
      if (n <= 3) sec.push(i.t); enMain = i.main; if (!primero) primero = i.t;
    }
    const y = await p.evaluate(() => { const f = document.querySelector("main tbody tr, main article"); return { primeraFilaY: f ? Math.round(f.getBoundingClientRect().top) : null, tabla: Math.round(document.querySelector("main table")?.getBoundingClientRect().top ?? -1) }; });
    console.log(rol, "tabs hasta <main>:", n, "primeros:", sec, y);
    await ctx.close();
  }
  // 2) Foco visible: capturas
  const ctx = await contexto(b, "admin", { width: 1366, height: 768 });
  let p = await abrir(ctx, "/compras/registro");
  for (let i = 0; i < 3; i++) await p.keyboard.press("Tab");
  await p.screenshot({ path: `${DIR}/cap/foco-menu.png`, clip: { x: 0, y: 0, width: 420, height: 330 } });
  await p.locator("main input").first().focus();
  await p.keyboard.press("Tab");
  await p.screenshot({ path: `${DIR}/cap/foco-filtros-1366.png` });
  // alturas: dónde empieza la primera fila de datos a 1366x768
  for (const r of ["/", "/compras", "/compras/flujo", "/compras/registro", "/compras/agrupadores", "/planificacion/mesa", "/maestros/precios-objetivo"]) {
    const q = await abrir(ctx, r);
    const m = await q.evaluate(() => { const c = [...document.querySelectorAll("main tbody tr, main [data-tarjeta], main article, main li a")].map((e) => e.getBoundingClientRect().top + scrollY).filter((y) => y > 0); const t = document.querySelector("main table"); return { primeraFila: Math.round(Math.min(...c)), tablaAncho: t ? [t.scrollWidth, t.parentElement.clientWidth] : null, mainAncho: document.querySelector("main").clientWidth }; });
    console.log("1366x768", r, JSON.stringify(m));
    if (r === "/compras/registro" || r === "/compras/flujo") await q.screenshot({ path: `${DIR}/cap/laptop1366${r.replace(/\//g, "_")}.png` });
    await q.close();
  }
  await ctx.close();
  // 3) Reflow 320 px y zoom 200 % (1280x720 → 640x360 CSS)
  for (const [et, vp] of [["320", { width: 320, height: 640 }], ["zoom200", { width: 640, height: 360 }]]) {
    const c = await contexto(b, "admin", vp, { hasTouch: et === "320", isMobile: et === "320" });
    for (const r of ["/", "/compras", "/compras/flujo", "/compras/registro", "/compras/registro?nueva=1", "/compras/agrupadores", "/planificacion/mesa", "/planificacion/proyeccion", "/maestros/precios-objetivo", "/usuarios", "/maestros/intercompany", "/planificacion/curvas-estacionalidad"]) {
      const q = await abrir(c, r);
      const m = await q.evaluate(() => { const cw = document.documentElement.clientWidth; const culp = [...document.querySelectorAll("main *")].filter((e) => { const r = e.getBoundingClientRect(); if (r.right <= cw + 1 || r.width === 0) return false; let a = e.parentElement; while (a && a !== document.body) { const s = getComputedStyle(a); if (/(auto|scroll|hidden)/.test(s.overflowX)) return false; a = a.parentElement; } return true; }).slice(0, 3).map((e) => `${e.tagName}.${String(e.className).slice(0, 60)} «${e.textContent.trim().slice(0, 30)}» r=${Math.round(e.getBoundingClientRect().right)}`); return { sw: document.documentElement.scrollWidth, cw, culp }; });
      if (m.sw > m.cw) { console.log(et, r, JSON.stringify(m)); await q.screenshot({ path: `${DIR}/cap/desborde-${et}${r.replace(/[\/?=]/g, "_")}.png` }); }
      await q.close();
    }
    await c.close();
  }
  // culpable del desborde en 390
  const c = await contexto(b, "admin", { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const q = await abrir(c, "/compras/flujo");
  console.log("390 flujo", await q.evaluate(() => { const cw = document.documentElement.clientWidth; return [...document.querySelectorAll("main *")].filter((e) => { const r = e.getBoundingClientRect(); if (r.right <= cw + 1 || r.width === 0) return false; let a = e.parentElement; while (a && a !== document.body) { const s = getComputedStyle(a); if (/(auto|scroll|hidden)/.test(s.overflowX)) return false; a = a.parentElement; } return true; }).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 80)} «${e.textContent.trim().slice(0, 30)}» w=${Math.round(e.getBoundingClientRect().width)} r=${Math.round(e.getBoundingClientRect().right)}`); }));
  await b.close();
})();
