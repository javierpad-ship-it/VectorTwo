/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, contexto, abrir, DIR } = require("./comun");
const D = { width: 1440, height: 900 }, M = { width: 390, height: 844 };
const paso = async (n, f) => { try { await f(); console.log("ok", n); } catch (e) { console.log("FALLO", n, e.message.slice(0, 160)); } };
(async () => {
  const b = await chromium.launch();
  let ctx = await contexto(b, "admin", D);
  await paso("mesa-lamina", async () => { const p = await abrir(ctx, "/planificacion/mesa"); await p.getByText("Polos urbanos").first().click(); await p.waitForTimeout(1200); await p.screenshot({ path: `${DIR}/cap/mesa-lamina-1440-full.png`, fullPage: true }); });
  await paso("flujo-fila", async () => { const p = await abrir(ctx, "/compras/flujo"); await p.locator("main table a").filter({ hasText: "DENIM" }).first().click(); await p.waitForTimeout(1500); await p.screenshot({ path: `${DIR}/cap/flujo-fila-1440-full.png`, fullPage: true }); console.log(p.url()); });
  await paso("compra-detalle", async () => { const p = await abrir(ctx, "/compras/registro"); await p.getByRole("link", { name: /C-000012/ }).first().click(); await p.waitForTimeout(1500); await p.screenshot({ path: `${DIR}/cap/compra-detalle-1440-full.png`, fullPage: true });
    const bt = p.getByRole("button", { name: /Cancelar compra|Cancelar/ }).first(); if (await bt.count()) { await bt.click(); await p.waitForTimeout(500); await p.screenshot({ path: `${DIR}/cap/compra-cancelar-dialogo.png` }); } });
  await paso("nueva-compra", async () => { const p = await abrir(ctx, "/compras/registro?nueva=1"); await p.screenshot({ path: `${DIR}/cap/nueva-compra-1440-full.png`, fullPage: true }); const g = p.getByRole("button", { name: /Guardar|Registrar|Crear/ }).first(); console.log("boton:", await g.textContent(), "disabled:", await g.isDisabled()); if (!(await g.isDisabled())) { await g.click(); await p.waitForTimeout(600); } await p.screenshot({ path: `${DIR}/cap/nueva-compra-errores-full.png`, fullPage: true }); console.log("foco tras enviar:", await p.evaluate(() => `${document.activeElement.tagName} ${document.activeElement.getAttribute("role") || ""} ${(document.activeElement.textContent || "").slice(0, 60)}`), "invalid:", await p.locator("[aria-invalid=true]").count()); });
  await paso("ayuda", async () => { const p = await abrir(ctx, "/"); await p.getByRole("button", { name: /Salud general|Qué es/ }).first().click(); await p.waitForTimeout(300); await p.screenshot({ path: `${DIR}/cap/inicio-ayuda-abierta.png` }); await p.keyboard.press("Escape");
    // hover/título en celda IMI
    const celdas = await p.evaluate(() => { const t = [...document.querySelectorAll("main table")].pop(); const c = t.querySelectorAll("tbody td"); let conTitle = 0, conAria = 0, foc = 0; c.forEach((x) => { if (x.querySelector("[title]") || x.title) conTitle++; if (x.querySelector("[aria-label]")) conAria++; if (x.querySelector("button,a,[tabindex]")) foc++; }); const ej = [...c].find((x) => x.querySelector("[title]")); return { total: c.length, conTitle, conAria, foc, ej: ej ? ej.innerHTML.slice(0, 420) : null }; }); console.log(JSON.stringify(celdas)); });
  await paso("usuarios", async () => { const p = await abrir(ctx, "/usuarios"); await p.screenshot({ path: `${DIR}/cap/usuarios-1440-full.png`, fullPage: true }); });
  await paso("precios", async () => { const p = await abrir(ctx, "/maestros/precios-objetivo"); await p.screenshot({ path: `${DIR}/cap/precios-1440-full.png`, fullPage: true }); });
  await ctx.close();
  ctx = await contexto(b, "comprador", M, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await paso("menu-movil", async () => { const p = await abrir(ctx, "/compras"); await p.getByRole("button", { name: /menú/i }).first().click(); await p.waitForTimeout(500); await p.screenshot({ path: `${DIR}/cap/menu-movil-comprador.png` }); });
  await paso("flujo-fila-movil", async () => { const p = await abrir(ctx, "/compras/flujo"); await p.screenshot({ path: `${DIR}/cap/flujo-390-full.png`, fullPage: true }); });
  await ctx.close();
  await b.close();
})();
