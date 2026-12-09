import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fondoNivel, TablaMatriz } from "../src/app/(app)/planificacion/proyeccion/matriz-tab";
import { TablaFilas } from "../src/app/(app)/planificacion/proyeccion/tabla-filas";
import { nombresDeTiendas, seccionesApertura } from "../src/app/(app)/planificacion/proyeccion/vista";
import type { NodoMatrizApi } from "../src/lib/proyeccion/tipos-api";
import {
  CLASE_COLUMNA_FIJA,
  CLASE_CONTENEDOR_FIJO,
  CLASE_ENCABEZADO_FIJO,
  CLASE_ESQUINA_ENCABEZADO,
  CLASE_ESQUINA_PIE_GRUESA,
  CLASE_ESQUINA_SUPERIOR,
  CLASE_PIE_FIJO,
  LINEA_BAJO_ENCABEZADO,
  LINEA_IZQUIERDA,
  LINEA_IZQUIERDA_Y_BAJO,
  LINEA_SOBRE_PIE_GRUESA,
} from "../src/components/ui/tabla-fija";
import { bloques, nodo, proyeccion, respuestaLineas, respuestaMatriz, Y } from "./proyeccion.pantalla.fixture";
import { sombrasPorCelda } from "./tabla-fija.soporte";

/**
 * UX 5 · R-7 (ficha `docs/modulos/ux4-kit-y-accesibilidad.md` §3.2 y §6): Proyección › Matriz y Por línea con encabezado fijo, primera columna
 * fija (`th scope="row"`), la fila Compañía fija con el encabezado y el pie de Por línea fijo abajo. Render estático en node (sin DOM).
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const sinAsync = () => Promise.resolve(true);

/** El trozo de HTML de una sección de la tabla (`thead`, `tbody`, `tfoot`), o `""` si no está. */
function seccion(s: string, etiqueta: "thead" | "tbody" | "tfoot"): string {
  const i = s.indexOf(`<${etiqueta}`);
  if (i < 0) return "";
  return s.slice(i, s.indexOf(`</${etiqueta}>`, i) + etiqueta.length + 3);
}

/** La etiqueta de apertura de la celda (`th` o `td`) que contiene `texto`. */
function celdaDe(s: string, texto: string): string {
  const i = s.indexOf(texto);
  expect(i, `no aparece «${texto}»`).toBeGreaterThanOrEqual(0);
  const inicio = Math.max(s.lastIndexOf("<th", i), s.lastIndexOf("<td", i));
  return s.slice(inicio, s.indexOf(">", inicio) + 1);
}

/** El `class` de una etiqueta de apertura. */
const claseDe = (etiqueta: string) => /class="([^"]*)"/.exec(etiqueta)?.[1] ?? "";

/** Las etiquetas de apertura de todas las celdas que traen una clase dada (sticky, p. ej.). */
const celdasCon = (s: string, clase: string) => [...s.matchAll(/<t[hd]\b[^>]*class="([^"]*)"[^>]*>/g)].filter((m) => m[1].split(/\s+/).includes(clase)).map((m) => m[1]);

/** La etiqueta de apertura del contenedor que desplaza (la región). */
const contenedor = (s: string) => /<div[^>]*role="region"[^>]*>/.exec(s)?.[0] ?? "";

describe("R-7 · Matriz de Proyección", () => {
  const props = { proyeccion: proyeccion(), porMarca: false, plegados: new Set<string>(), onAlternar: noop, onIrALinea: noop, onIrATiendas: noop };
  const s = html(createElement(TablaMatriz, { ...props, datos: respuestaMatriz() }));
  const thead = seccion(s, "thead");
  const tbody = seccion(s, "tbody");

  it("el contenedor es una región fija que desplaza, con scroll-padding arriba y a la izquierda y nombre distinto del de la tabla", () => {
    const c = contenedor(s);
    expect(claseDe(c)).toContain(CLASE_CONTENEDOR_FIJO);
    expect(claseDe(c).split(/\s+/)).toEqual(expect.arrayContaining(["md:scroll-pt-44", "scroll-pl-80"]));
    expect(claseDe(c)).not.toContain("@container");
    expect(c).toContain('aria-label="Matriz de la proyección (desplazable)"');
    expect(c).toContain('tabindex="0"');
    expect(s).toContain('<table class="w-full text-sm" aria-label="Matriz de la proyección">');
    expect(s).not.toContain("overflow-x-auto");
  });

  it("el encabezado es fijo, con fondo opaco en cada th y la esquina de dos renglones sin línea abajo", () => {
    expect(thead).toContain(`class="${CLASE_ENCABEZADO_FIJO} `);
    for (const m of thead.matchAll(/<th\b[^>]*class="([^"]*)"/g)) expect(m[1].split(/\s+/)).toContain("bg-neutro-suave");
    expect(claseDe(celdaDe(thead, "Género · mundo · línea"))).toContain(CLASE_ESQUINA_SUPERIOR);
    // La línea entre años: los dos th de año y la primera cifra de cada año, sin línea abajo (la pone la fila Compañía).
    expect(claseDe(celdaDe(thead, `>${Y}<`))).toContain(LINEA_IZQUIERDA);
    expect(claseDe(celdaDe(thead, `>${Y + 1}<`))).toContain(LINEA_IZQUIERDA);
    expect(claseDe(celdaDe(thead, "Venta a la fecha"))).toContain(LINEA_IZQUIERDA);
    expect(claseDe(celdaDe(thead, "Venta a la fecha"))).not.toContain(LINEA_IZQUIERDA_Y_BAJO);
    expect(thead).not.toContain("border-l");
  });

  it("la fila Compañía va dentro del <thead>, con su nombre en th scope=row y las líneas combinadas", () => {
    expect(thead).toContain("Compañía");
    expect(tbody).not.toContain("Compañía");
    const nombre = celdaDe(thead, "Compañía");
    expect(nombre).toContain('scope="row"');
    expect(claseDe(nombre)).toContain(CLASE_ESQUINA_ENCABEZADO);
    expect(claseDe(nombre)).toContain("bg-neutro-suave");
    // Tercer renglón: aspecto de fila de datos.
    expect(thead).toMatch(/<tr class="bg-neutro-suave text-sm font-semibold normal-case tracking-normal text-tinta">/);
    const tercero = thead.slice(thead.lastIndexOf("<tr"));
    const tds = [...tercero.matchAll(/<td\b[^>]*class="([^"]*)"/g)].map((m) => m[1]);
    expect(tds.length).toBe(13);
    // La primera de cada año con línea izquierda y de abajo; el resto con la de abajo.
    expect(tds.filter((c) => c.includes(LINEA_IZQUIERDA_Y_BAJO))).toHaveLength(2);
    expect(tds.filter((c) => c.includes(LINEA_BAJO_ENCABEZADO) && !c.includes(LINEA_IZQUIERDA_Y_BAJO))).toHaveLength(11);
    for (const c of tds) expect(c.split(/\s+/)).toContain("bg-neutro-suave");
  });

  it("las filas de género, mundo y línea van en el <tbody> con su nombre en th scope=row fijo, div max-w-80 y fondo opaco del nivel", () => {
    for (const [nombre, nivel] of [["HOMBRE", "genero"], ["URBANO", "mundo"], ["DENIM", "linea"]] as const) {
      const th = celdaDe(tbody, `${nombre}</`);
      expect(th.startsWith("<th")).toBe(true);
      expect(th).toContain('scope="row"');
      const c = claseDe(th);
      expect(c).toContain(CLASE_COLUMNA_FIJA);
      expect(c.split(/\s+/)).toEqual(expect.arrayContaining(["min-w-48", fondoNivel(nivel)]));
    }
    expect(tbody.match(/<th scope="row"[^>]*><div class="max-w-80">/g)).toHaveLength(4);
    expect(tbody).not.toMatch(/<td[^>]*style="padding-left/);
  });

  it("ninguna celda fija con fondo translúcido y una sola clase shadow- por celda", () => {
    for (const c of celdasCon(s, "sticky")) expect(c).not.toMatch(/\/\d+(\s|$)/);
    expect(sombrasPorCelda(s)).toEqual([]);
  });

  it("con meta y cierres, sigue una sola sombra por celda y la fila Compañía las cubre", () => {
    const nodos = respuestaMatriz().nodos.map((n) => ({ ...n, en_curso: { ...n.en_curso, cierres: 120 }, siguiente: { ...n.siguiente, cierres: 80 } }));
    nodos[2] = { ...nodos[2], meta_siguiente: { meta_gm: 52000, desvio_u: 724, desvio_pct: 1.4, fuente: "gm" } };
    const t = html(createElement(TablaMatriz, { ...props, datos: { nodos } }));
    expect(t).toContain("Desvío frente a la meta");
    expect(t).toContain(">Cierres<");
    expect(sombrasPorCelda(t)).toEqual([]);
    const cabeza = seccion(t, "thead");
    const tercero = cabeza.slice(cabeza.lastIndexOf("<tr"));
    expect([...tercero.matchAll(/<td\b/g)]).toHaveLength(17);
  });

  it("vista por agrupación de marca: la fila de marca va en el cuerpo, fija y con fondo opaco", () => {
    const nodos: NodoMatrizApi[] = [
      nodo("compania", "Compañía", {}),
      nodo("genero", "HOMBRE", { genero_id: "g-h" }),
      nodo("agrupacion_marca", "VALOR", { genero_id: "g-h", agrupacion_marca_id: "am-valor" }),
    ];
    const t = html(createElement(TablaMatriz, { ...props, porMarca: true, datos: { nodos } }));
    const th = celdaDe(seccion(t, "tbody"), "VALOR");
    expect(th).toContain('scope="row"');
    expect(claseDe(th)).toContain(CLASE_COLUMNA_FIJA);
    expect(claseDe(th)).toContain("bg-superficie");
    expect(sombrasPorCelda(t)).toEqual([]);
  });

  it("filtros sin líneas: el cuerpo avisa y la fila Compañía sigue en el encabezado", () => {
    const t = html(createElement(TablaMatriz, { ...props, datos: { nodos: [nodo("compania", "Compañía", {})] } }));
    expect(seccion(t, "tbody")).toContain("Ninguna línea coincide con los filtros.");
    expect(seccion(t, "thead")).toContain("Compañía");
  });

  it("con nodos: [] avisa y no hay tercer renglón; la línea de abajo la pone el segundo renglón", () => {
    const t = html(createElement(TablaMatriz, { ...props, datos: { nodos: [] } }));
    const cabeza = seccion(t, "thead");
    expect(seccion(t, "tbody")).toContain("Ninguna línea coincide con los filtros.");
    expect(cabeza).not.toContain("Compañía");
    expect(cabeza.match(/<tr\b/g)).toHaveLength(2);
    expect(claseDe(celdaDe(cabeza, "Género · mundo · línea"))).toContain(CLASE_ESQUINA_ENCABEZADO);
    expect(claseDe(celdaDe(cabeza, "Venta a la fecha"))).toContain(LINEA_IZQUIERDA_Y_BAJO);
    expect(claseDe(celdaDe(cabeza, "Mismas tiendas"))).toContain(LINEA_BAJO_ENCABEZADO);
    expect(sombrasPorCelda(t)).toEqual([]);
  });

  it("plegar sigue igual: un género plegado oculta sus mundos y líneas", () => {
    const t = html(createElement(TablaMatriz, { ...props, datos: respuestaMatriz(), plegados: new Set(["g:g-h"]) }));
    expect(t).toContain("Desplegar HOMBRE");
    expect(t).not.toContain(">DENIM<");
  });
});

describe("R-7 · fondoNivel cubre los cinco niveles con fondos opacos", () => {
  it("compañía, género, mundo, línea y agrupación de marca", () => {
    expect(fondoNivel("compania")).toBe("bg-neutro-suave");
    expect(fondoNivel("genero")).toBe("bg-fondo");
    expect(fondoNivel("mundo")).toBe("bg-superficie");
    expect(fondoNivel("linea")).toBe("bg-superficie");
    expect(fondoNivel("agrupacion_marca")).toBe("bg-superficie");
    for (const n of ["compania", "genero", "mundo", "linea", "agrupacion_marca"] as const) expect(fondoNivel(n)).not.toContain("/");
  });
});

describe("R-7 · Por línea (TablaFilas)", () => {
  const datos = respuestaLineas();
  const secciones = seccionesApertura(datos, [Y, Y + 1], nombresDeTiendas(bloques()));
  const props = { filas: datos.filas, lineas: datos, secciones, anioEnCurso: Y, bloqueada: false, ocupado: false, filaSeleccionada: null, onSeleccionar: noop, onDecidir: sinAsync, onVerTienda: noop, onCsv: noop };
  const s = html(createElement(TablaFilas, props));
  const thead = seccion(s, "thead");
  const tbody = seccion(s, "tbody");
  const tfoot = seccion(s, "tfoot");

  it("el contenedor es una región fija con @container y scroll-padding arriba, abajo y a la izquierda", () => {
    const c = contenedor(s);
    expect(claseDe(c)).toContain(CLASE_CONTENEDOR_FIJO);
    expect(claseDe(c).split(/\s+/)).toEqual(expect.arrayContaining(["@container", "md:scroll-pt-16", "md:scroll-pb-36", "scroll-pl-40", "md:scroll-pl-72"]));
    expect(c).toContain('aria-label="Filas de la línea (desplazable)"');
    expect(c).toContain('tabindex="0"');
    expect(s).toContain('aria-label="Filas de la línea"');
  });

  it("encabezado fijo con fondos opacos, línea abajo y «Agrup. marca» en la esquina", () => {
    expect(thead).toContain(`class="${CLASE_ENCABEZADO_FIJO} `);
    for (const m of thead.matchAll(/<th\b[^>]*class="([^"]*)"/g)) expect(m[1].split(/\s+/)).toContain("bg-neutro-suave");
    expect(claseDe(celdaDe(thead, "Agrup. marca"))).toContain(CLASE_ESQUINA_ENCABEZADO);
    expect(claseDe(celdaDe(thead, "Avance"))).toContain(LINEA_BAJO_ENCABEZADO);
  });

  it("la primera columna de las filas base es th scope=row fija con w-40/md:w-72 y su div flex con max-w-40/md:max-w-72 (más angosta en el celular)", () => {
    const th = celdaDe(tbody, "RECONOCIDO");
    expect(th).toContain('scope="row"');
    const c = claseDe(th).split(/\s+/);
    expect(claseDe(th)).toContain(CLASE_COLUMNA_FIJA);
    expect(c).toEqual(expect.arrayContaining(["w-40", "min-w-40", "md:w-72", "md:min-w-72", "font-normal", "text-left", "bg-superficie"]));
    expect(tbody).toMatch(/<th scope="row" class="[^"]*w-40 min-w-40 md:w-72 md:min-w-72[^"]*"><div class="flex max-w-40 md:max-w-72 flex-wrap items-center gap-2"><button/);
    expect(tbody.match(/<div class="flex max-w-40 md:max-w-72 flex-wrap items-center gap-2">/g)?.length).toBeGreaterThanOrEqual(5);
  });

  it("la fila seleccionada pinta su celda fija con bg-marca-suave opaco", () => {
    const t = html(createElement(TablaFilas, { ...props, filaSeleccionada: datos.filas[0].id }));
    const th = celdaDe(seccion(t, "tbody"), datos.filas[0].agrupacion_marca);
    expect(claseDe(th).split(/\s+/)).toContain("bg-marca-suave");
    expect(claseDe(th)).not.toContain("bg-marca-suave/");
  });

  it("las filas de tienda nueva llevan también th scope=row fija con pl-6", () => {
    const filasTienda = [...tbody.matchAll(/<th scope="row" class="([^"]*)"/g)].map((m) => m[1]).filter((c) => c.includes("pl-6"));
    expect(filasTienda.length).toBeGreaterThan(0);
    for (const c of filasTienda) {
      expect(c).toContain(CLASE_COLUMNA_FIJA);
      expect(c.split(/\s+/)).toEqual(expect.arrayContaining(["w-40", "min-w-40", "md:w-72", "md:min-w-72", "bg-superficie"]));
    }
  });

  it("las filas a todo el ancho (título de sección, «meses», «¿por qué?») ponen su contenido en un div sticky left-0", () => {
    // Título de sección.
    expect(tbody).toMatch(/<th colSpan="\d+" scope="colgroup" class="p-0 [^"]*"><div class="sticky left-0 w-\[100cqw\] max-w-full /);
    // «meses» y «¿por qué?» se abren con estado interno (el render estático los da cerrados): se comprueba en el código que las tres filas a
    // todo el ancho usan la misma clase y que su celda no lleva relleno (lo lleva el div, para que el contenido no quede pegado al borde).
    const fuente = readFileSync(path.join(__dirname, "../src/app/(app)/planificacion/proyeccion/tabla-filas.tsx"), "utf8");
    expect(fuente).toContain('const CLASE_ANCHO_VISIBLE = "sticky left-0 w-[100cqw] max-w-full";');
    expect(fuente.match(/className=\{`\$\{CLASE_ANCHO_VISIBLE\} /g)).toHaveLength(3);
    expect(fuente.match(/<td colSpan=\{columnas\} className="p-0">/g)).toHaveLength(2);
  });

  it("el pie es fijo, opaco, con th scope=row y la esquina gruesa en el primer renglón", () => {
    expect(tfoot).toContain(`class="${CLASE_PIE_FIJO} bg-neutro-suave font-medium"`);
    expect(tfoot).not.toMatch(/bg-neutro-suave\/60/);
    expect(tfoot).not.toContain("border-t-2");
    const linea = celdaDe(tfoot, "Línea (mismas tiendas)");
    expect(linea).toContain('scope="row"');
    expect(claseDe(linea)).toContain(CLASE_ESQUINA_PIE_GRUESA);
    expect(claseDe(celdaDe(tfoot, "Tiendas nuevas"))).toContain(CLASE_COLUMNA_FIJA);
    expect(claseDe(celdaDe(tfoot, "Total línea"))).toContain(CLASE_COLUMNA_FIJA);
    // Primer renglón: el resto de las celdas con la línea gruesa; los siguientes, sin sombra.
    const filas = tfoot.split("<tr>").slice(1);
    const tdsPrimera = [...filas[0].matchAll(/<td\b[^>]*class="([^"]*)"/g)].map((m) => m[1]);
    expect(tdsPrimera.length).toBeGreaterThan(0);
    for (const c of tdsPrimera) expect(c).toContain(LINEA_SOBRE_PIE_GRUESA);
    for (const f of filas.slice(1)) expect(f).not.toMatch(/<td\b[^>]*shadow-/);
  });

  it("sin filas base, el primer renglón que se pinta (Tiendas nuevas) lleva la esquina gruesa", () => {
    const vacia = respuestaLineas({ filas: [] });
    const t = html(createElement(TablaFilas, { ...props, filas: [], lineas: { ...vacia, filas_tienda: datos.filas_tienda } }));
    const pie = seccion(t, "tfoot");
    expect(pie).not.toContain("Línea (mismas tiendas)");
    expect(claseDe(celdaDe(pie, "Tiendas nuevas"))).toContain(CLASE_ESQUINA_PIE_GRUESA);
    expect(claseDe(celdaDe(pie, "Total línea"))).toContain(CLASE_COLUMNA_FIJA);
    expect(sombrasPorCelda(t)).toEqual([]);
  });

  it("ninguna celda fija con fondo translúcido y una sola clase shadow- por celda (también con las columnas IA)", () => {
    for (const c of celdasCon(s, "sticky")) expect(c).not.toMatch(/\/\d+(\s|$)/);
    expect(sombrasPorCelda(s)).toEqual([]);
    const conIa = html(createElement(TablaFilas, { ...props, verIa: true, iaFilas: new Map(), onAceptarIa: sinAsync }));
    expect(conIa).toContain("Natural IA");
    expect(claseDe(celdaDe(seccion(conIa, "thead"), "Natural IA"))).toContain(LINEA_BAJO_ENCABEZADO);
    expect(sombrasPorCelda(conIa)).toEqual([]);
  });
});
