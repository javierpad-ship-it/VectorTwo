/**
 * Parche de estilos del Excel de Necesidades (ficha 08l, §4.7, Q7; decisión 523). El SheetJS de la casa (`@e965/xlsx` 0.20.3) escribe
 * fórmulas, autofiltro y nombres definidos, pero no fuentes ni rellenos: su `styles.xml` es fijo (Calibri 12) y no escribe `calcPr`. Sin
 * dependencia nueva:
 *
 *   1. Las celdas a pintar llevan un formato numérico «marcador» (`MARCADORES`). SheetJS le da a cada formato distinto su propio `xf` en
 *      `cellXfs`. Los marcadores son formatos VÁLIDOS y se ven igual que los normales: si el parche no corre, el libro abre igual, sin colores.
 *   2. Tras `XLSX.write(…, { type: "array" })` se abre el zip con el `CFB` del mismo paquete.
 *   3. `xl/styles.xml`: la fuente por defecto pasa a Arial 10, se agrega una en negrita, el amarillo `FFFF00` entra como relleno 2 (el 0 y el
 *      1 están reservados), se actualizan los `count` y los `xf` de los marcadores apuntan a esa fuente o a ese relleno.
 *   4. `xl/workbook.xml`: `<calcPr fullCalcOnLoad="1"/>` después de `<definedNames>` (el orden del esquema), para que Excel recalcule al abrir.
 *
 * Todo es texto: sin `DOMParser`, así corre igual en el navegador y en las pruebas. Las funciones LANZAN si el XML no tiene la forma esperada;
 * quien descarga atrapa el error y entrega el libro sin parchar con el aviso «El Excel salió sin colores».
 */

/** Estilo de cada marcador. */
export type EstiloMarcador = { negrita?: boolean; amarillo?: boolean };

/**
 * Formatos marcadores → estilo. Son formatos personalizados (no integrados), así que siempre aparecen en `<numFmts>` con su id; cada uno se
 * ve como el formato normal equivalente («#,##0», «0.0», texto tal cual).
 */
export const MARCADORES = {
  /** Celda editable amarilla con un decimal (Objetivo, Reposicion). */
  amarilloDecimal: "0.0;-0.0",
  /** Celda editable amarilla entera (fila Ajuste). */
  amarilloEntero: "#,##0;-#,##0",
  /** Negrita: cabeceras (texto) y cifras destacadas (Sugerida, totales). */
  negrita: "#,##0;-#,##0;0;@",
  /** Negrita con un decimal (IMI de los totales, si hiciera falta). */
  negritaDecimal: "0.0;-0.0;0.0;@",
} as const;

export const ESTILO_DE_MARCADOR: Record<string, EstiloMarcador> = {
  [MARCADORES.amarilloDecimal]: { amarillo: true },
  [MARCADORES.amarilloEntero]: { amarillo: true },
  [MARCADORES.negrita]: { negrita: true },
  [MARCADORES.negritaDecimal]: { negrita: true },
};

export const FUENTE_POR_DEFECTO = '<font><sz val="10"/><color theme="1"/><name val="Arial"/><family val="2"/></font>';
export const FUENTE_NEGRITA = '<font><b/><sz val="10"/><color theme="1"/><name val="Arial"/><family val="2"/></font>';
export const RELLENO_AMARILLO = '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill>';

const desescapar = (t: string): string => t.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** `numFmtId` de cada marcador presente en `<numFmts>`. */
export function idsDeMarcadores(styles: string): Map<number, EstiloMarcador> {
  const ids = new Map<number, EstiloMarcador>();
  for (const m of styles.matchAll(/<numFmt\s+numFmtId="(\d+)"\s+formatCode="([^"]*)"\s*\/>/g)) {
    const estilo = ESTILO_DE_MARCADOR[desescapar(m[2])];
    if (estilo) ids.set(Number(m[1]), estilo);
  }
  return ids;
}

function exigir(condicion: boolean, que: string): asserts condicion {
  if (!condicion) throw new Error(`styles.xml inesperado: ${que}`);
}

/**
 * Parcha `xl/styles.xml`: fuentes (Arial 10 y Arial 10 negrita), relleno amarillo como relleno 2 y los `xf` de los marcadores. Lanza si no
 * encuentra las secciones que escribe SheetJS (una fuente, dos rellenos, `cellXfs`).
 */
export function parchearStylesXml(styles: string): string {
  const fonts = /<fonts count="\d+">[\s\S]*?<\/fonts>/.exec(styles);
  exigir(fonts !== null, "sin <fonts>");
  const fills = /<fills count="(\d+)">([\s\S]*?)<\/fills>/.exec(styles);
  exigir(fills !== null && fills[1] === "2", "se esperaban 2 rellenos");
  const xfs = /<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/.exec(styles);
  exigir(xfs !== null, "sin <cellXfs>");

  const marcadores = idsDeMarcadores(styles);
  let n = 0;
  const xfsNuevos = xfs[2].replace(/<xf\b([^>]*?)(\/?)>/g, (_todo, attrs: string, cierre: string) => {
    n++;
    const id = /numFmtId="(\d+)"/.exec(attrs);
    const estilo = id ? marcadores.get(Number(id[1])) : undefined;
    if (!estilo) return `<xf${attrs}${cierre}>`;
    let a = attrs;
    if (estilo.negrita) a = a.replace(/fontId="\d+"/, 'fontId="1"') + ' applyFont="1"';
    if (estilo.amarillo) a = a.replace(/fillId="\d+"/, 'fillId="2"') + ' applyFill="1"';
    return `<xf${a}${cierre}>`;
  });
  exigir(n === Number(xfs[1]), "el count de cellXfs no coincide");

  return styles
    .replace(fonts[0], `<fonts count="2">${FUENTE_POR_DEFECTO}${FUENTE_NEGRITA}</fonts>`)
    .replace(fills[0], `<fills count="3">${fills[2]}${RELLENO_AMARILLO}</fills>`)
    .replace(xfs[0], `<cellXfs count="${xfs[1]}">${xfsNuevos}</cellXfs>`);
}

/** Agrega `<calcPr fullCalcOnLoad="1"/>` después de `</definedNames>` (o de `</sheets>` si no hay nombres). Idempotente. */
export function parchearWorkbookXml(workbook: string): string {
  if (/<calcPr\b/.test(workbook)) return workbook;
  const calc = '<calcPr fullCalcOnLoad="1"/>';
  if (workbook.includes("</definedNames>")) return workbook.replace("</definedNames>", `</definedNames>${calc}`);
  if (workbook.includes("<definedNames/>")) return workbook.replace("<definedNames/>", `<definedNames/>${calc}`);
  if (!workbook.includes("</sheets>")) throw new Error("workbook.xml inesperado: sin </sheets>");
  return workbook.replace("</sheets>", `</sheets>${calc}`);
}

/** Lo que se usa del `CFB` de SheetJS (en sus tipos es `any`). */
export type CfbMinimo = {
  read: (datos: Uint8Array, opciones: { type: "array" }) => unknown;
  find: (cfb: unknown, ruta: string) => { content: Uint8Array | number[]; size?: number } | null;
  write: (cfb: unknown, opciones: { fileType: "zip"; type: "array"; compression?: boolean }) => ArrayBuffer | Uint8Array | number[];
};

/**
 * Parcha el libro ya escrito (los bytes del `.xlsx`): estilos y `calcPr`. Devuelve los bytes nuevos; LANZA si algo no tiene la forma
 * esperada (quien llama entrega el libro sin parchar).
 */
export function parchearLibro(bytes: ArrayBuffer | Uint8Array, CFB: CfbMinimo): Uint8Array {
  const zip = CFB.read(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { type: "array" });
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  const reemplazar = (ruta: string, cambio: (xml: string) => string) => {
    const e = CFB.find(zip, ruta);
    if (!e) throw new Error(`falta ${ruta} en el libro`);
    const nuevo = enc.encode(cambio(dec.decode(e.content instanceof Uint8Array ? e.content : new Uint8Array(e.content))));
    e.content = nuevo;
    e.size = nuevo.length;
  };
  reemplazar("/xl/styles.xml", parchearStylesXml);
  reemplazar("/xl/workbook.xml", parchearWorkbookXml);
  const salida = CFB.write(zip, { fileType: "zip", type: "array", compression: true });
  return salida instanceof Uint8Array ? salida : new Uint8Array(salida as ArrayBuffer);
}
