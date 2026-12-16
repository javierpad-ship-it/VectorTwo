/* eslint-disable @typescript-eslint/no-require-imports */
// Une varias capturas lado a lado en una sola imagen (para revisar rápido).
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("fs");
(async () => {
  const [, , salida, alto, ...imgs] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 400 * imgs.length, height: Number(alto) } });
  const html = `<body style="margin:0;display:flex;gap:8px;background:#888;align-items:flex-start">${imgs.map((i) => `<img src="data:image/png;base64,${fs.readFileSync(i).toString("base64")}" style="width:${392}px">`).join("")}</body>`;
  await p.setContent(html);
  await p.screenshot({ path: salida });
  await b.close();
})();
