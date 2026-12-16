/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, contexto, abrir, DIR } = require("./comun");
(async () => {
  const b = await chromium.launch();
  const ctx = await contexto(b, "admin", { width: 1440, height: 900 });
  for (const [ruta, nombre, sel] of [["/", "inicio-grilla", "main table >> nth=-1"], ["/compras", "huecos", "main"], ["/compras/flujo", "flujo", "main"]]) {
    const p = await abrir(ctx, ruta);
    const cdp = await ctx.newCDPSession(p);
    for (const tipo of ["none", "deuteranopia", "achromatopsia"]) {
      await cdp.send("Emulation.setEmulatedVisionDeficiency", { type: tipo });
      const el = p.locator(sel).first();
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox();
      await p.screenshot({ path: `${DIR}/cap/vision-${nombre}-${tipo}.png`, clip: { x: box.x, y: Math.max(0, box.y), width: Math.min(box.width, 1100), height: Math.min(box.height, 520) } });
    }
    await p.close();
  }
  await b.close();
})();
