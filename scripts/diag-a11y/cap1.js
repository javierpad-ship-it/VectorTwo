/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, contexto, abrir, DIR } = require("./comun");
const D = { width: 1440, height: 900 }, L = { width: 1280, height: 720 }, M = { width: 390, height: 844 };
const TIROS = [
  ["admin", D, "/", "inicio-admin-1440"], ["comprador", D, "/", "inicio-comprador-1440"], ["admin", M, "/", "inicio-admin-390"],
  ["admin", D, "/compras", "huecos-1440"], ["comprador", M, "/compras", "huecos-390"],
  ["admin", D, "/compras/flujo", "flujo-1440"], ["admin", L, "/compras/flujo", "flujo-1280"], ["admin", M, "/compras/flujo", "flujo-390"],
  ["admin", D, "/compras/registro", "registro-1440"], ["comprador", M, "/compras/registro", "registro-390"],
  ["admin", D, "/planificacion/mesa", "mesa-1440"], ["admin", D, "/planificacion/proyeccion", "proyeccion-1440"],
  ["admin", D, "/maestros/precios-objetivo", "precios-1440"], ["planner", D, "/planificacion/seguimiento", "seguimiento-vacio-1440"],
  ["admin", D, "/usuarios", "usuarios-1440"], ["admin", D, "/maestros/intercompany", "intercompany-1440"], ["admin", M, "/compras/agrupadores", "agrupadores-390"],
  [null, D, "/login", "login-1440"], [null, M, "/login", "login-390"],
];
(async () => {
  const b = await chromium.launch();
  for (const [rol, vp, ruta, nombre] of TIROS) {
    const ctx = await contexto(b, rol, vp, vp.width < 500 ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {});
    const p = await abrir(ctx, ruta);
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.documentElement.scrollHeight, h1: document.querySelector("h1")?.textContent }));
    await p.screenshot({ path: `${DIR}/cap/${nombre}.png`, fullPage: false });
    await p.screenshot({ path: `${DIR}/cap/${nombre}-full.png`, fullPage: true });
    console.log(nombre, JSON.stringify(m));
    await ctx.close();
  }
  await b.close();
})();
