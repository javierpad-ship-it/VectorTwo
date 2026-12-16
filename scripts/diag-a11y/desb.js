/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, contexto, abrir, DIR } = require("./comun");
(async () => {
  const b = await chromium.launch();
  const c = await contexto(b, "admin", { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const q = await abrir(c, "/compras/flujo");
  console.log(await q.evaluate(() => { scrollTo(100, 0); const sx = scrollX; const r = []; for (const e of document.querySelectorAll("body *")) { const b = e.getBoundingClientRect(); if (b.right + sx > 395) { const s = getComputedStyle(e); r.push(`${e.tagName}.${String(e.className).slice(0, 70)} pos=${s.position} disp=${s.display} «${e.textContent.trim().slice(0, 25)}» l=${Math.round(b.left + sx)} r=${Math.round(b.right + sx)} y=${Math.round(b.top + scrollY)}`); } } return { sx, vv: visualViewport.width, n: r.length, r: r.filter((x) => !/pos=static/.test(x)).slice(0, 10), est: r.slice(0, 6) }; }));
  await q.screenshot({ path: `${DIR}/cap/desborde-flujo-390.png` });
  await b.close();
})();
