import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { embarqueDetalleApi261101 } from "./agrupadores.fixture";
import { FORMATO_FECHA_EXCEL, FORMATO_FECHA_HORA_EXCEL } from "../src/components/compras/descarga";
import { fechaLima } from "../src/components/compras/formato";
import { textoFecha } from "../src/components/compras/agrupadores/vista-agrupadores";
import { fechaCorta, fechaHoraCorta, textoFechaHito } from "../src/components/compras/agrupadores/vista-fechas";
import { MiniLineaTiempo } from "../src/components/compras/agrupadores/mini-linea-tiempo";
import { puntosMiniLinea, textoEstadoTarjeta } from "../src/components/compras/agrupadores/vista-tarjetas";
import { textoFechaLlegada } from "../src/components/compras/vista-llegadas";
import { fechaDeHito, notasDeHito, textoProximoHito } from "../src/components/compras/vista-linea-tiempo";
import { etiquetaDiaMes, etiquetaFecha } from "../src/lib/compras/agrupadores/fechas";
import { textoEstadoHito } from "../src/lib/compras/agrupadores/hitos";
import type { HitoApi } from "../src/lib/compras/agrupadores/tipos-api";
import { fechaHoraPantalla, fechaPantalla, instantePantalla, MESES_CORTOS } from "../src/lib/formato";

/**
 * UX 7 · E1 · fechas en pantalla (ficha `docs/modulos/ux7-cifras-botones-ayuda.md`, §3.1.2, I-1 a I-3, R-1 a R-3): un solo formato
 * «01-dic-26» (con hora, «01-dic-26 09:22»), siempre con año, solo para pintar. Lo que viaja (API, Excel, correo, `value` de un
 * `<input type="date">`) no cambia, y una prueba estática con el analizador de TypeScript impide que una fecha cruda se pinte en Compras o
 * que el servidor importe los formadores de pantalla.
 */

const hito = (h: Partial<HitoApi>): HitoApi => ({
  hito: "arribo",
  fecha: null,
  hora: null,
  estado: "previsto",
  fecha_original: null,
  retraso_dias: null,
  reprogramaciones: 0,
  manda_el_mes: false,
  ...h,
});

describe("R-1 · fechaPantalla, fechaHoraPantalla e instantePantalla", () => {
  it("una fecha de calendario sale «01-dic-26», con los meses de la app («set»)", () => {
    expect(fechaPantalla("2026-12-01")).toBe("01-dic-26");
    expect(fechaPantalla("2026-09-05")).toBe("05-set-26");
    expect(fechaPantalla("2027-01-31")).toBe("31-ene-27");
    expect(fechaPantalla("2026-12-01 09:22")).toBe("01-dic-26");
    expect(MESES_CORTOS).toEqual(["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"]);
  });

  it("nunca convierte de zona: un instante con zona sale tal cual; sin dato, «—»; lo que no entiende, tal cual", () => {
    expect(fechaPantalla("2026-12-01T03:00:00Z")).toBe("2026-12-01T03:00:00Z");
    expect(fechaPantalla("2026-12-01T03:00:00+00:00")).toBe("2026-12-01T03:00:00+00:00");
    expect(fechaPantalla(null)).toBe("—");
    expect(fechaPantalla(undefined)).toBe("—");
    expect(fechaPantalla("")).toBe("—");
    expect(fechaPantalla("abc")).toBe("abc");
    expect(fechaPantalla("2026-13-01")).toBe("2026-13-01");
  });

  it("la hora local sin zona (la de un datetime-local, `isoALimaLocal`) se trata como fecha con hora, sin convertir", () => {
    expect(fechaPantalla("2026-12-08T09:39")).toBe("08-dic-26");
    expect(fechaHoraPantalla("2026-12-08T09:39")).toBe("08-dic-26 09:39");
    expect(fechaHoraPantalla("2026-12-08 09:39")).toBe("08-dic-26 09:39");
    expect(fechaHoraPantalla("2026-12-01T03:00:00Z")).toBe("2026-12-01T03:00:00Z");
  });

  it("fechaHoraPantalla: con hora aparte, «05-nov-26 09:22»; sin hora, como fechaPantalla", () => {
    expect(fechaHoraPantalla("2026-11-05", "09:22")).toBe("05-nov-26 09:22");
    expect(fechaHoraPantalla("2026-11-05", "09:22:00")).toBe("05-nov-26 09:22");
    expect(fechaHoraPantalla("2026-11-05", null)).toBe("05-nov-26");
    expect(fechaHoraPantalla("2026-11-05")).toBe("05-nov-26");
    expect(fechaHoraPantalla(null, "09:22")).toBe("—");
  });

  it("instantePantalla convierte siempre a Lima, en 24 horas (medianoche «00:30», nunca «24:30»)", () => {
    expect(instantePantalla("2026-12-01T03:00:00Z")).toBe("30-nov-26 22:00");
    expect(instantePantalla("2026-12-01T03:00:00Z", false)).toBe("30-nov-26");
    expect(instantePantalla("2026-10-14T15:02:00.000Z")).toBe("14-oct-26 10:02");
    expect(instantePantalla("2026-12-01T05:30:00Z")).toBe("01-dic-26 00:30");
    // El «Último cambio» de Parámetros del flujo: el día de Lima, no el día UTC que daba `.slice(0, 10)`.
    expect(instantePantalla("2026-12-02T01:30:00Z", false)).toBe("01-dic-26");
    expect(instantePantalla("no es fecha")).toBe("no es fecha");
    expect(instantePantalla(null)).toBe("—");
    expect(instantePantalla(undefined)).toBe("—");
    expect(instantePantalla("")).toBe("—");
  });

  it("los formadores de Compras que se reimplementan dan la forma nueva", () => {
    expect(textoFechaHito("2027-04-04")).toBe("04-abr-27");
    expect(textoFechaHito("2026-11-05", "09:22:00")).toBe("05-nov-26 09:22");
    expect(textoFechaHito(null)).toBe("—");
    expect(fechaCorta("2026-11-15", "2026-11-06")).toBe("15-nov-26");
    expect(fechaCorta("2027-11-15", "2026-11-06")).toBe("15-nov-27");
    expect(fechaHoraCorta("2026-11-05 09:22", "2026-11-06")).toBe("05-nov-26 09:22");
    expect(fechaDeHito({ fecha: "2026-11-02", hora: null })).toBe("02-nov-26");
    expect(fechaDeHito({ fecha: "2026-11-05", hora: "09:22" })).toBe("05-nov-26 09:22");
    expect(fechaDeHito({ fecha: null, hora: null })).toBeNull();
    expect(notasDeHito(hito({ fecha: "2026-11-01", fecha_original: "2026-10-20" }))).toEqual(["Era 20-oct-26"]);
    expect(textoProximoHito({ hito: "arribo", fecha: "2026-11-18", hora: null, estado: "previsto" })).toMatchObject({ fecha: "18-nov-26" });
    expect(textoFecha("2026-11-20")).toBe("20-nov-26");
    expect(textoFecha("2026-11")).toBe("—");
    expect(textoFechaLlegada({ fecha_llegada: "2026-11", fecha_llegada_dia: "2026-11-05" })).toBe("05-nov-26");
    expect(textoFechaLlegada({ fecha_llegada: "2026-11", fecha_llegada_dia: null })).toBe("nov-26");
    expect(textoEstadoTarjeta({ estado: "retrasado", en_cd_desde: "2026-03-12" })).toBe("Retrasado · en CD desde 12-mar-26");
    const puntos = puntosMiniLinea(embarqueDetalleApi261101(), "2026-11-06");
    for (const p of puntos) expect(p.fecha, p.hito).toMatch(/^(\d{2}-[a-z]{3}-\d{2}|—)$/);
    expect(puntos.some((p) => p.fecha !== "—")).toBe(true);
  });
});

describe("R-2 · lo que viaja no cambia (servidor, Excel, inputs)", () => {
  it("los formadores del servidor y del Excel dan lo mismo que antes de UX 7", () => {
    expect(etiquetaFecha("2027-04-04")).toBe("04/04/2027");
    expect(etiquetaDiaMes("2027-04-04")).toBe("04-abr");
    expect(textoEstadoHito(hito({ hito: "zarpe", fecha: "2026-11-02", estado: "real" }), "2026-11-06")).toBe("02/11/2026 · Ocurrió ✓");
    expect(FORMATO_FECHA_EXCEL).toBe("dd/mm/yyyy");
    expect(FORMATO_FECHA_HORA_EXCEL).toBe("dd/mm/yyyy hh:mm");
    expect(fechaLima(new Date("2026-12-02T01:30:00Z"))).toBe("2026-12-01");
    expect(fechaLima(new Date("2026-12-02T01:30:00Z"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// ─── R-3 · estática con el analizador de TypeScript ───

const RAIZ = path.resolve(__dirname, "..");
const rel = (abs: string) => path.relative(RAIZ, abs).split(path.sep).join("/");

function archivos(dir: string): string[] {
  const abs = path.join(RAIZ, dir);
  const salida: string[] = [];
  for (const n of readdirSync(abs)) {
    const p = path.join(abs, n);
    if (statSync(p).isDirectory()) salida.push(...archivos(rel(p)));
    else if (/\.tsx?$/.test(n) && !n.endsWith(".d.ts")) salida.push(rel(p));
  }
  return salida;
}

const analizar = (nombre: string, texto: string) => ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, nombre.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

function recorrer(nodo: ts.Node, visitar: (n: ts.Node) => void): void {
  visitar(nodo);
  ts.forEachChild(nodo, (h) => recorrer(h, visitar));
}

type Hallazgo = { archivo: string; linea: number; motivo: string };
const lineaDe = (f: ts.SourceFile, n: ts.Node) => f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1;
const texto = (archivo: string) => readFileSync(path.join(RAIZ, archivo), "utf8");

const FORMADORES_PANTALLA = new Set(["fechaPantalla", "fechaHoraPantalla", "instantePantalla"]);

/** (a) Un archivo del servidor no menciona los formadores de pantalla (ni al importarlos, ni por un espacio de nombres). */
export function usosDeFormadoresPantalla(archivo: string, fuente: string): Hallazgo[] {
  const f = analizar(archivo, fuente);
  const fuera: Hallazgo[] = [];
  recorrer(f, (n) => {
    if (ts.isIdentifier(n) && FORMADORES_PANTALLA.has(n.text)) fuera.push({ archivo, linea: lineaDe(f, n), motivo: `usa ${n.text}` });
  });
  return fuera;
}

const PROHIBIDOS_EN_COMPRAS = new Set(["etiquetaFecha", "etiquetaDiaMes", "fechaHoraCorreo"]);
/** `vistaPreviaRespuestaSa` muestra el texto que guardará el servidor: usa a propósito `fechaHoraCorreo` (lista blanca de R-3). */
const LISTA_BLANCA_IMPORTS: Record<string, { nombre: string; motivo: string }> = {
  "src/components/compras/vista-correo-sa.ts": { nombre: "fechaHoraCorreo", motivo: "vistaPreviaRespuestaSa muestra lo que guardará el servidor" },
};

/** ¿El módulo importado es `src/components/compras/formato`? */
function esFormatoDeCompras(archivo: string, modulo: string): boolean {
  if (modulo === "@/components/compras/formato") return true;
  if (!modulo.startsWith(".")) return false;
  return rel(path.resolve(path.dirname(path.join(RAIZ, archivo)), modulo)) === "src/components/compras/formato";
}

/** (b) En Compras nadie importa los formadores del servidor ni el `fechaHora` viejo de Compras; `fechaHoraCortaLima` ya no existe. */
export function importsViejos(archivo: string, fuente: string): Hallazgo[] {
  const f = analizar(archivo, fuente);
  const fuera: Hallazgo[] = [];
  recorrer(f, (n) => {
    if (ts.isIdentifier(n) && n.text === "fechaHoraCortaLima") fuera.push({ archivo, linea: lineaDe(f, n), motivo: "fechaHoraCortaLima ya no existe" });
    if (!ts.isImportDeclaration(n) || !ts.isStringLiteral(n.moduleSpecifier)) return;
    const modulo = n.moduleSpecifier.text;
    const nombres = n.importClause?.namedBindings && ts.isNamedImports(n.importClause.namedBindings) ? n.importClause.namedBindings.elements.map((e) => (e.propertyName ?? e.name).text) : [];
    for (const nombre of nombres) {
      const blanca = LISTA_BLANCA_IMPORTS[archivo];
      if (PROHIBIDOS_EN_COMPRAS.has(nombre) && !(blanca && blanca.nombre === nombre)) fuera.push({ archivo, linea: lineaDe(f, n), motivo: `importa ${nombre}` });
      if (nombre === "fechaHora" && esFormatoDeCompras(archivo, modulo)) fuera.push({ archivo, linea: lineaDe(f, n), motivo: "importa el fechaHora de compras/formato" });
    }
  });
  return fuera;
}

/** Un acceso a una fecha cruda: `x.fecha_*`, `x.*_at`, `x.at`. */
const esPropiedadFecha = (nombre: string) => /^fecha_/.test(nombre) || /_at$/.test(nombre) || nombre === "at";

/** La fecha cruda que la expresión pinta tal cual (sin pasar por una función), o `null`. */
function fechaCruda(e: ts.Expression): string | null {
  if (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAsExpression(e)) return fechaCruda(e.expression);
  if (ts.isPropertyAccessExpression(e)) return esPropiedadFecha(e.name.text) ? e.getText() : null;
  if (ts.isCallExpression(e)) {
    const c = e.expression;
    const esSlice10 = ts.isPropertyAccessExpression(c) && c.name.text === "slice" && e.arguments.length === 2 && e.arguments[0].getText() === "0" && e.arguments[1].getText() === "10";
    return esSlice10 ? e.getText() : null; // Cualquier otra llamada es «pasar por una función».
  }
  if (ts.isConditionalExpression(e)) return fechaCruda(e.whenTrue) ?? fechaCruda(e.whenFalse);
  if (ts.isBinaryExpression(e) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(e.operatorToken.kind))
    return (e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? null : fechaCruda(e.left)) ?? fechaCruda(e.right);
  if (ts.isTemplateExpression(e)) {
    for (const s of e.templateSpans) {
      const x = fechaCruda(s.expression);
      if (x) return x;
    }
  }
  return null;
}

/** (c) Ningún hijo JSX `{…}` ni lo que devuelve el `render` de una columna pinta una fecha cruda. */
export function fechasCrudas(archivo: string, fuente: string): Hallazgo[] {
  const f = analizar(archivo, fuente);
  const fuera: Hallazgo[] = [];
  const revisar = (e: ts.Expression | undefined, donde: string) => {
    if (!e) return;
    const x = fechaCruda(e);
    if (x) fuera.push({ archivo, linea: lineaDe(f, e), motivo: `${donde} pinta ${x} sin formatear` });
  };
  recorrer(f, (n) => {
    // Hijo de un elemento o fragmento (no un atributo: `value={c.fecha_compra}` de un input es lo que viaja).
    if (ts.isJsxExpression(n) && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) revisar(n.expression, "un hijo JSX");
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && n.name.text === "render" && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))) {
      const cuerpo = n.initializer.body;
      if (ts.isBlock(cuerpo)) recorrer(cuerpo, (r) => ts.isReturnStatement(r) && revisar(r.expression, "el render de una columna"));
      else revisar(cuerpo, "el render de una columna");
    }
  });
  return fuera;
}

/** Las carpetas de Compras de R-3 (b) y (c). */
const CARPETAS_COMPRAS = ["src/components/compras", "src/app/(app)/compras", "src/components/proveedores"];
/** (c) Lista blanca con motivo: la vista previa del importador muestra lo leído del archivo, que es lo que hay que revisar. */
const LISTA_BLANCA_CRUDAS: Record<string, string> = {
  "src/components/compras/importar-compras.tsx": "vista previa del importador: muestra la fecha tal como se leyó del archivo",
};

describe("R-3 · estática: nada que viaje usa los formadores de pantalla y nada se pinta crudo en Compras", () => {
  it("casos sintéticos: (a) el servidor no los menciona", () => {
    expect(usosDeFormadoresPantalla("x.ts", `import { fechaPantalla } from "@/lib/formato";`)).toHaveLength(1);
    expect(usosDeFormadoresPantalla("x.ts", `import * as f from "@/lib/formato"; f.instantePantalla(x);`)).toHaveLength(1);
    expect(usosDeFormadoresPantalla("x.ts", `import { formatearNumero } from "@/lib/formato"; // fechaPantalla en un comentario`)).toHaveLength(0);
  });

  it("casos sintéticos: (b) imports viejos en Compras", () => {
    expect(importsViejos("src/components/compras/x.tsx", `import { fechaHora } from "./formato";`)).toHaveLength(1);
    expect(importsViejos("src/components/compras/agrupadores/x.tsx", `import { fechaHora as f } from "../formato";`)).toHaveLength(1);
    expect(importsViejos("src/components/proveedores/x.tsx", `import { fechaHora } from "@/components/compras/formato";`)).toHaveLength(1);
    expect(importsViejos("src/components/compras/x.tsx", `import { fechaHora } from "@/components/direccion/formato";`)).toHaveLength(0);
    expect(importsViejos("src/components/compras/x.ts", `import { etiquetaDiaMes } from "@/lib/compras/agrupadores/fechas";`)).toHaveLength(1);
    expect(importsViejos("src/components/compras/x.ts", `import { fechaHoraCorreo } from "@/lib/compras/correo-sa";`)).toHaveLength(1);
    expect(importsViejos("src/components/compras/vista-correo-sa.ts", `import { fechaHoraCorreo } from "@/lib/compras/correo-sa";`)).toHaveLength(0);
    expect(importsViejos("src/components/compras/x.ts", `export const a = fechaHoraCortaLima("x");`)).toHaveLength(1);
  });

  it("casos sintéticos: (c) positivos y negativos", () => {
    const tsx = (cuerpo: string) => fechasCrudas("x.tsx", cuerpo);
    expect(tsx(`const a = <span>{c.fecha_compra}</span>;`)).toHaveLength(1);
    expect(tsx(`const cols = [{ clave: "f", render: (r) => r.fecha_recepcion }];`)).toHaveLength(1);
    expect(tsx(`const cols = [{ clave: "f", render: (r) => { return r.created_at; } }];`)).toHaveLength(1);
    expect(tsx(`const a = <p>Último: {p.updated_at.slice(0, 10)}.</p>;`)).toHaveLength(1);
    expect(tsx("const a = <p>{`cuando ${x.at}`}</p>;")).toHaveLength(1);
    expect(tsx(`const a = <p>{c.fecha_compra ?? "—"}</p>;`)).toHaveLength(1);
    expect(tsx(`const a = <p>{ok ? c.fecha_compra : "—"}</p>;`)).toHaveLength(1);
    expect(tsx(`const a = <span>{fechaPantalla(c.fecha_compra)}</span>;`)).toHaveLength(0);
    expect(tsx(`const a = <input type="date" value={c.fecha_compra} />;`)).toHaveLength(0);
    expect(tsx(`const a = <span>{c.fecha_compra ? "con fecha" : null}</span>;`)).toHaveLength(0);
    expect(tsx(`const a = <span>{ok && fechaPantalla(c.fecha_compra)}</span>;`)).toHaveLength(0);
    expect(tsx(`const cols = [{ clave: "f", render: (r) => <span>{instantePantalla(r.created_at)}</span> }];`)).toHaveLength(0);
  });

  it("(a) ningún archivo de src/app/api ni de src/lib (salvo src/lib/formato.ts) usa fechaPantalla, fechaHoraPantalla ni instantePantalla", () => {
    const servidor = [...archivos("src/app/api"), ...archivos("src/lib")].filter((a) => a !== "src/lib/formato.ts");
    expect(servidor.length).toBeGreaterThan(100);
    expect(servidor.flatMap((a) => usosDeFormadoresPantalla(a, texto(a)))).toEqual([]);
  });

  it("(b) en Compras y Proveedores nadie importa etiquetaFecha, etiquetaDiaMes, fechaHoraCorreo ni el fechaHora de compras/formato", () => {
    const enCompras = CARPETAS_COMPRAS.flatMap(archivos);
    expect(enCompras.length).toBeGreaterThan(100);
    expect(enCompras.flatMap((a) => importsViejos(a, texto(a)))).toEqual([]);
  });

  it("(c) en Compras y Proveedores ninguna fecha cruda se pinta sin formatear (salvo la vista previa del importador)", () => {
    const enCompras = CARPETAS_COMPRAS.flatMap(archivos).filter((a) => !(a in LISTA_BLANCA_CRUDAS));
    expect(enCompras.flatMap((a) => fechasCrudas(a, texto(a)))).toEqual([]);
    // La lista blanca sigue haciendo falta (si el importador dejara de pintar la fecha leída, sobra la excepción).
    for (const [a, motivo] of Object.entries(LISTA_BLANCA_CRUDAS)) expect(fechasCrudas(a, texto(a)).length, motivo).toBeGreaterThan(0);
  });
});

/**
 * QA UX 7 · la fecha de la mini línea de la tarjeta va en UN renglón y dentro de su columna, de 320 px en adelante y en escritorio con tres
 * tarjetas (`xl`). Medido en Chromium con el CSS del build y Geist: con la rejilla sin `gap` la columna mide 50,8 px a 320 px de pantalla
 * (55,6 px a 1280 px con tres tarjetas) y «30-may-27» en seminegrita, el peor caso, 48,7 px a 10 px (53,6 px a 11 px) con `tracking-tighter`.
 * Estas clases fijan esa medida: sin `whitespace-nowrap` partía por el guion; sin `tracking-tighter` o con `gap-1` no cabe a 320 px.
 */
describe("Mini línea de la tarjeta: la fecha en un renglón", () => {
  const h = renderToStaticMarkup(createElement(MiniLineaTiempo, { puntos: puntosMiniLinea(embarqueDetalleApi261101(), "2026-11-06") }));

  it("la rejilla de cinco columnas no lleva `gap` (y los centros caen en el 10 % y el 90 %, donde va la raya)", () => {
    const ol = /<ol class="([^"]*)"[^>]*aria-label="Hitos del embarque"/.exec(h);
    expect(ol).not.toBeNull();
    expect(ol![1].split(" ").sort()).toEqual(["grid", "grid-cols-5", "relative"]);
    expect(h).toContain("left-[10%] right-[10%]");
  });

  it("cada fecha: `whitespace-nowrap`, `tracking-tighter`, 10 px y 11 px desde 360 px; nunca 9 px; con año; normal y seminegrita", () => {
    const fechas = [...h.matchAll(/<span aria-hidden="true" class="(num [^"]*)">([^<]*)<\/span>/g)];
    expect(fechas).toHaveLength(5);
    for (const [, clase, fecha] of fechas) {
      const c = clase.split(/\s+/);
      for (const k of ["num", "whitespace-nowrap", "tracking-tighter", "text-[10px]", "min-[360px]:text-[11px]", "leading-tight"]) expect(c, fecha).toContain(k);
      expect(clase).not.toMatch(/text-\[9px\]|\btruncate\b|tracking-(tight|normal|wide)\b/);
      expect(fecha).toMatch(/^(\d{2}-[a-z]{3}-\d{2}|—)$/);
    }
    expect(fechas.filter(([, c]) => c.includes("font-semibold"))).toHaveLength(1);
  });
});
