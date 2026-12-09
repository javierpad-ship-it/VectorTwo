import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataTable, type Columna, type PropsDataTable } from "../src/components/ui/data-table";
import * as kit from "../src/components/ui/tabla-fija";
import {
  ANCHO_COLUMNA_FIJA_TABLA,
  CLASE_COLUMNA_FIJA,
  CLASE_CONTENEDOR_FIJO,
  CLASE_ENCABEZADO_FIJO,
  CLASE_ESQUINA_ENCABEZADO,
  CLASE_ESQUINA_PIE,
  CLASE_ESQUINA_PIE_GRUESA,
  CLASE_ESQUINA_SUPERIOR,
  CLASE_PIE_FIJO,
  LINEA_BAJO_ENCABEZADO,
  LINEA_IZQUIERDA,
  LINEA_IZQUIERDA_Y_BAJO,
  LINEA_SOBRE_PIE,
  LINEA_SOBRE_PIE_GRUESA,
  SCROLL_COLUMNA_FIJA_TABLA,
  propsContenedorFijo,
} from "../src/components/ui/tabla-fija";
import { ListaCompras } from "../src/components/compras/lista-compras";
import { ListaFilas } from "../src/components/compras/lista-filas";
import { TotalesGrupo } from "../src/components/compras/totales-grupo";
import {
  filasDeLista,
  NIVELES_GRUPO,
  ORDEN_INICIAL,
  TEXTO_IMI_SIN_TOTAL,
  totalDeGrupos,
  totalesPorGrupo,
  type FilaDeLista,
} from "../src/components/compras/vista-flujo";
import { notasTotalesCompras, textoCostoTotales, textoTotalCompras, totalesCompras } from "../src/components/compras/vista-compras";
import type { CompraApi } from "../src/lib/compras/tipos-api";
import { comprasApiEjemplo } from "./compras.fixture";
import { flujoEjemplo } from "./flujo.fixture";
import { sombrasPorCelda } from "./tabla-fija.soporte";

/** UX 5 · T4: kit de tabla fija, `DataTable` con `encabezadoFijo` y `pie`, y los totales de Compras (ficha §3.1, §3.3; R-5 y R-6). */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const cuenta = (s: string, sub: string) => s.split(sub).length - 1;

type Fila = { id: string; n: number };
const FILAS: Fila[] = [
  { id: "x", n: 1 },
  { id: "y", n: 2 },
];
const columnas = (o: { fija?: boolean; pie?: boolean } = {}): Columna<Fila>[] => [
  { clave: "a", titulo: "Nombre", fija: o.fija, ordenable: true, className: "min-w-28", render: (f) => f.id, ...(o.pie ? { pie: "Total · 2" } : {}) },
  { clave: "b", titulo: "Cifra", unidad: "u", className: "text-right", render: (f) => String(f.n), ...(o.pie ? { pie: "3" } : {}) },
  { clave: "c", titulo: "Nota", render: () => "—" },
];
const tabla = (props: PropsDataTable<Fila>) => html(createElement(DataTable<Fila>, props));
const base = { filas: FILAS, claveFila: (f: Fila) => f.id, ordenActual: { clave: "a", dir: "asc" as const }, onOrdenar: () => {} };

/** Atributo `class` de la celda cuya apertura (`<th …` o `<td …`) contiene `marca`. */
const claseDe = (s: string, re: RegExp): string => {
  const m = s.match(re);
  if (!m) throw new Error(`no aparece ${re}`);
  return m[1];
};

describe("tabla-fija.ts: constantes del kit", () => {
  it("son literales enteros (Tailwind solo genera lo que ve escrito) y cada una lleva como mucho una clase shadow-", () => {
    const src = fuente("src/components/ui/tabla-fija.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    // Ninguna clase armada con piezas: sin `shadow-[${…}]` ni concatenaciones en las constantes.
    expect(src).not.toMatch(/shadow-\[\$\{/);
    for (const [nombre, valor] of Object.entries(kit)) {
      if (typeof valor !== "string") continue;
      expect(src, nombre).toMatch(new RegExp(`export const ${nombre} =\\s*"[^"]+";`));
      expect(valor.split(/\s+/).filter((c) => c.startsWith("shadow-")).length, nombre).toBeLessThanOrEqual(1);
    }
  });

  it("valores de la ficha §3.1.1 (incluidas las combinadas)", () => {
    expect(CLASE_CONTENEDOR_FIJO).toBe("overflow-auto rounded-lg border border-borde md:max-h-[calc(100dvh-6rem)] focus-visible:outline-2 focus-visible:outline-marca");
    expect(CLASE_CONTENEDOR_FIJO).not.toContain("@container");
    expect(CLASE_CONTENEDOR_FIJO).not.toContain("overscroll");
    expect(CLASE_ENCABEZADO_FIJO).toBe("md:sticky md:top-0 md:z-20");
    expect(CLASE_PIE_FIJO).toBe("md:sticky md:bottom-0 md:z-20");
    expect(CLASE_COLUMNA_FIJA).toBe("sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)]");
    expect(CLASE_ESQUINA_SUPERIOR).toBe("sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde)]");
    expect(CLASE_ESQUINA_ENCABEZADO).toBe("sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_-1px_0_var(--color-borde)]");
    expect(CLASE_ESQUINA_PIE).toBe("sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_1px_0_var(--color-borde)]");
    expect(CLASE_ESQUINA_PIE_GRUESA).toBe("sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_2px_0_var(--color-borde)]");
    expect(LINEA_BAJO_ENCABEZADO).toBe("shadow-[inset_0_-1px_0_var(--color-borde)]");
    expect(LINEA_SOBRE_PIE).toBe("shadow-[inset_0_1px_0_var(--color-borde)]");
    expect(LINEA_SOBRE_PIE_GRUESA).toBe("shadow-[inset_0_2px_0_var(--color-borde)]");
    expect(LINEA_IZQUIERDA).toBe("shadow-[inset_1px_0_0_var(--color-borde)]");
    expect(LINEA_IZQUIERDA_Y_BAJO).toBe("shadow-[inset_1px_0_0_var(--color-borde),inset_0_-1px_0_var(--color-borde)]");
    expect(ANCHO_COLUMNA_FIJA_TABLA).toBe("max-w-44");
    expect(SCROLL_COLUMNA_FIJA_TABLA).toBe("scroll-pl-52");
  });

  it("propsContenedorFijo: región que recibe el foco, con nombre distinto del de la tabla", () => {
    expect(propsContenedorFijo("Compras")).toEqual({ role: "region", "aria-label": "Compras (desplazable)", tabIndex: 0 });
  });

  it("sombrasPorCelda detecta una celda con dos sombras y deja pasar una sola", () => {
    expect(sombrasPorCelda(`<table><tr><td class="a ${LINEA_SOBRE_PIE}">1</td><th class="${CLASE_ESQUINA_PIE}">2</th></tr></table>`)).toEqual([]);
    const mala = `${CLASE_COLUMNA_FIJA} ${LINEA_BAJO_ENCABEZADO}`;
    expect(sombrasPorCelda(`<thead class="${mala}"><tr><th scope="col" class="${mala}">x</th></tr></thead>`)).toEqual([mala]);
    expect(sombrasPorCelda(`<td class="shadow-lg md:shadow-[inset_0_1px_0_red]">x</td>`)).toHaveLength(1);
  });
});

describe("R-5 · DataTable", () => {
  it("sin encabezadoFijo ni pie, el HTML es el de antes (contenedor overflow-x-auto, sin role ni tabindex)", () => {
    const h = tabla({ ...base, columnas: columnas({ fija: true }).slice(0, 2), etiqueta: "Prueba", claseFila: (f) => (f.id === "y" ? "bg-marca-suave/60" : undefined) });
    // HTML exacto del `DataTable` de `9b8dacd`, antes de UX 5.
    expect(h).toBe(
      '<div class="overflow-x-auto rounded-lg border border-borde"><table class="w-full text-sm" aria-label="Prueba"><thead class="bg-neutro-suave text-left text-xs uppercase tracking-wide text-tinta-suave"><tr><th scope="col" class="px-3 py-2 font-medium sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)] bg-neutro-suave min-w-28" aria-sort="ascending"><button type="button" class="inline-flex items-center gap-1 rounded-sm uppercase tracking-wide hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca" title="Ordenar por nombre">Nombre<span aria-hidden="true" class="text-tinta">▲</span></button></th><th scope="col" class="px-3 py-2 font-medium  text-right">Cifra<span class="block text-[11px] font-normal normal-case tracking-normal">u</span></th></tr></thead><tbody class="divide-y divide-borde"><tr class="hover:bg-fondo/60"><td class="px-3 py-2 align-middle sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)] bg-superficie min-w-28">x</td><td class="px-3 py-2 align-middle  text-right">1</td></tr><tr class="bg-marca-suave/60"><td class="px-3 py-2 align-middle sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)] bg-superficie min-w-28">y</td><td class="px-3 py-2 align-middle  text-right">2</td></tr></tbody></table></div>',
    );
    expect(h).not.toContain("role=");
    expect(h).not.toContain("tabindex");
    expect(h).not.toContain("<tfoot");
  });

  it("con encabezadoFijo: región con nombre propio, foco visible, alto máximo y thead fijo; cada th con fondo opaco y la línea de abajo", () => {
    const h = tabla({ ...base, columnas: columnas(), encabezadoFijo: true, etiqueta: "Compras" });
    const contenedor = claseDe(h, /^<div[^>]*class="([^"]*)"/);
    expect(h).toMatch(/^<div[^>]*role="region"/);
    expect(h).toMatch(/^<div[^>]*aria-label="Compras \(desplazable\)"/);
    expect(h).toMatch(/^<div[^>]*tabindex="0"/);
    expect(h).toContain('<table class="w-full text-sm" aria-label="Compras">');
    expect(contenedor).toContain(CLASE_CONTENEDOR_FIJO);
    for (const c of ["md:max-h-", "focus-visible:outline-2", "md:scroll-pt-12"]) expect(contenedor, c).toContain(c);
    expect(contenedor).not.toContain("@container");
    expect(contenedor).not.toContain("overflow-x-auto");
    // Sin columna fija ni pie: sin `scroll-pl-52` ni `scroll-pb`.
    expect(contenedor).not.toContain(SCROLL_COLUMNA_FIJA_TABLA);
    expect(contenedor).not.toContain("scroll-pb");
    expect(claseDe(h, /<thead class="([^"]*)"/)).toContain("md:sticky md:top-0");
    const ths = [...h.matchAll(/<th scope="col"[^>]*class="([^"]*)"/g)].map((m) => m[1]);
    expect(ths).toHaveLength(3);
    for (const c of ths) {
      expect(c).toContain("bg-neutro-suave");
      expect(c).toContain(LINEA_BAJO_ENCABEZADO);
    }
    expect(sombrasPorCelda(h)).toEqual([]);
  });

  it("con una columna fija: scroll-pl-52, esquina del encabezado (no la línea suelta) y el contenido en un div de max-w-44 en encabezado, cuerpo y pie", () => {
    const h = tabla({ ...base, columnas: columnas({ fija: true, pie: true }), encabezadoFijo: true, etiqueta: "Compras" });
    expect(claseDe(h, /^<div[^>]*class="([^"]*)"/)).toContain(SCROLL_COLUMNA_FIJA_TABLA);
    const thFija = claseDe(h, /<th scope="col"[^>]*class="([^"]*)"[^>]*><div class="max-w-44">/);
    expect(thFija).toContain(CLASE_ESQUINA_ENCABEZADO);
    expect(thFija).not.toContain(LINEA_BAJO_ENCABEZADO);
    expect(thFija).toContain("bg-neutro-suave");
    // Un div por cada celda de la columna fija: encabezado, dos filas y pie.
    expect(cuenta(h, `<div class="${ANCHO_COLUMNA_FIJA_TABLA}">`)).toBe(4);
    expect(h).toMatch(/<td class="[^"]*sticky left-0 z-10[^"]*bg-superficie[^"]*"><div class="max-w-44">x<\/div><\/td>/);
    expect(h).toMatch(/<th scope="row"[^>]*><div class="max-w-44">Total · 2<\/div><\/th>/);
    expect(sombrasPorCelda(h)).toEqual([]);
  });

  it("la columna fija sin encabezadoFijo no gana el div ni el scroll-pl", () => {
    const h = tabla({ ...base, columnas: columnas({ fija: true }) });
    expect(h).not.toContain('<div class="max-w-44">');
    expect(h).not.toContain(SCROLL_COLUMNA_FIJA_TABLA);
  });

  it("con pie: tfoot de una fila, primera celda th scope=row (con «Total» si falta), esquina del pie en la fija y línea arriba en el resto", () => {
    const conFija = tabla({ ...base, columnas: columnas({ fija: true, pie: true }), encabezadoFijo: true, etiqueta: "Compras" });
    expect(cuenta(conFija, "<tfoot")).toBe(1);
    const pie = conFija.slice(conFija.indexOf("<tfoot"));
    expect(cuenta(pie, "<tr")).toBe(1);
    expect(claseDe(pie, /<tfoot class="([^"]*)"/)).toContain("md:sticky md:bottom-0");
    expect(claseDe(pie, /<tfoot class="([^"]*)"/)).toContain("bg-neutro-suave");
    // Valor de antes de hidratar (QA: el pie del Registro con dos notas mide hasta 76 px); luego `useContenedorFijo` lo mide.
    expect(claseDe(conFija, /^<div[^>]*class="([^"]*)"/)).toContain("md:scroll-pb-20");
    const primera = claseDe(pie, /<th scope="row" class="([^"]*)"/);
    expect(primera).toContain(CLASE_ESQUINA_PIE);
    expect(primera).toContain("bg-neutro-suave");
    const tds = [...pie.matchAll(/<td class="([^"]*)"/g)].map((m) => m[1]);
    expect(tds).toHaveLength(2);
    for (const c of tds) expect(c).toContain(LINEA_SOBRE_PIE);
    // La columna con su `className` lo conserva (cifras a la derecha) y la que no trae pie queda vacía.
    expect(pie).toMatch(/<td class="[^"]*text-right">3<\/td>/);
    expect(pie).toMatch(/<td class="[^"]*"><\/td>/);
    expect(sombrasPorCelda(conFija)).toEqual([]);

    // Sin pie en la primera columna: «Total». Sin columna fija: la primera lleva la línea, no la esquina. Sin encabezadoFijo: tfoot sin sticky.
    const cols = columnas({ pie: true }).map((c, i) => (i === 0 ? { ...c, pie: undefined } : c));
    const suelta = tabla({ ...base, columnas: cols });
    expect(suelta).toMatch(/<th scope="row" class="[^"]*">Total<\/th>/);
    expect(claseDe(suelta, /<th scope="row" class="([^"]*)"/)).toContain(LINEA_SOBRE_PIE);
    expect(claseDe(suelta, /<th scope="row" class="([^"]*)"/)).not.toContain("sticky");
    expect(claseDe(suelta, /<tfoot class="([^"]*)"/)).not.toContain("sticky");
    expect(suelta).toContain('<div class="overflow-x-auto rounded-lg border border-borde">');
  });

  it("sombrasPorCelda en verde con encabezadoFijo, pie y columna fija juntos", () => {
    expect(sombrasPorCelda(tabla({ ...base, columnas: columnas({ fija: true, pie: true }), encabezadoFijo: true, etiqueta: "T" }))).toEqual([]);
  });

  it("sin tfoot mientras carga o sin filas; sin columnas con pie, tampoco", () => {
    const cols = columnas({ fija: true, pie: true });
    expect(tabla({ ...base, columnas: cols, cargando: true })).not.toContain("<tfoot");
    expect(tabla({ ...base, columnas: cols, filas: [] })).not.toContain("<tfoot");
    expect(tabla({ ...base, columnas: columnas({ fija: true }) })).not.toContain("<tfoot");
    // Y sin pie el contenedor fijo no reserva el alto del pie.
    expect(claseDe(tabla({ ...base, columnas: cols, filas: [], encabezadoFijo: true, etiqueta: "T" }), /^<div[^>]*class="([^"]*)"/)).not.toContain("scroll-pb");
  });

  it("tipos: encabezadoFijo sin etiqueta no compila", () => {
    const ok: PropsDataTable<Fila> = { ...base, columnas: columnas(), encabezadoFijo: true, etiqueta: "T" };
    // @ts-expect-error con `encabezadoFijo: true`, `etiqueta` es obligatoria (arma el nombre de la región).
    const sinEtiqueta: PropsDataTable<Fila> = { ...base, columnas: columnas(), encabezadoFijo: true };
    expect(ok.etiqueta).toBe("T");
    expect(sinEtiqueta.encabezadoFijo).toBe(true);
  });
});

describe("§3.3 · usos en Compras", () => {
  const flujo = flujoEjemplo();
  const filas = filasDeLista(flujo.filas, flujo.catalogo);

  it("lista del Flujo: encabezado fijo, sin pie", () => {
    const h = html(createElement(ListaFilas, { filas, parametros: { imi_min: 4, imi_max: 8, meses_tarjeta: 6 }, orden: ORDEN_INICIAL, onOrdenar: () => {}, enlace: () => "#" }));
    expect(h).toContain('aria-label="Filas del flujo (desplazable)"');
    expect(h).toContain(SCROLL_COLUMNA_FIJA_TABLA);
    expect(h).not.toContain("<tfoot");
    expect(sombrasPorCelda(h)).toEqual([]);
    // El contenido de la columna fija no pide más que los 176 px del div (antes `min-w-48`, 192 px).
    expect(h).not.toContain("min-w-48");
  });

  it("registro: encabezado fijo y, sin `totales`, sin pie", () => {
    const h = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#" }));
    expect(h).toContain('role="region" aria-label="Compras (desplazable)"');
    expect(h).toContain('aria-label="Compras"');
    expect(h).not.toContain("<tfoot");
    expect(sombrasPorCelda(h)).toEqual([]);
  });

  it("ningún uso pasa encabezadoFijo sin etiqueta (estática)", () => {
    for (const r of ["src/components/compras/lista-filas.tsx", "src/components/compras/totales-grupo.tsx", "src/components/compras/lista-compras.tsx"]) {
      const s = fuente(r);
      expect(s, r).toMatch(/encabezadoFijo\s+etiqueta="[^"]+"/);
    }
    expect(fuente("src/app/(app)/compras/registro/registro-panel.tsx")).toContain("totales={totalesCompras(visibles)}");
  });
});

describe("R-6 · totales puros", () => {
  const flujo = flujoEjemplo();
  const filas = filasDeLista(flujo.filas, flujo.catalogo);
  const sumar = (f: (x: FilaDeLista) => number) => filas.reduce((s, x) => s + f(x), 0);

  it("totalDeGrupos: cada suma es la de los grupos y la de las filas de la lista, en los tres niveles", () => {
    expect(filas.length).toBeGreaterThan(1);
    for (const nivel of NIVELES_GRUPO) {
      const grupos = totalesPorGrupo(filas, nivel);
      const t = totalDeGrupos(grupos);
      expect(t.grupos, nivel).toBe(grupos.length);
      expect(t.filas, nivel).toBe(filas.length);
      expect(t.stock, nivel).toBeCloseTo(sumar((x) => x.fila.stock_k.total));
      expect(t.stockCd, nivel).toBeCloseTo(sumar((x) => x.fila.stock_k.cd));
      expect(t.saldo, nivel).toBeCloseTo(sumar((x) => x.fila.resumen.saldo_n_meses));
      expect(t.enCamino, nivel).toBeCloseTo(sumar((x) => x.fila.resumen.en_camino));
      expect(t.posibles, nivel).toBeCloseTo(sumar((x) => x.fila.resumen.posibles ?? 0));
      expect(t.porConfirmar, nivel).toBeCloseTo(sumar((x) => x.fila.resumen.por_confirmar));
      expect(t.enFalta, nivel).toBe(filas.filter((x) => x.fila.resumen.senal === "falta" || x.fila.resumen.senal === "quiebre").length);
      expect(t.enExceso, nivel).toBe(filas.filter((x) => x.fila.resumen.senal === "exceso").length);
      expect(t.saldo).toBeCloseTo(grupos.reduce((s, g) => s + g.saldo, 0));
    }
    expect(totalDeGrupos([])).toEqual({ grupos: 0, filas: 0, stock: 0, stockCd: 0, saldo: 0, enCamino: 0, posibles: 0, enFalta: 0, enExceso: 0, porConfirmar: 0 });
  });

  it("Totales por grupo: el pie cuenta todos los grupos aunque se pinten menos, con el IMI «—» y su texto para el lector", () => {
    // 15 géneros: «Mostrar más» deja 12 a la vista, el pie suma los 15.
    const muchas: FilaDeLista[] = Array.from({ length: 15 }, (_, i) => ({ ...filas[0], clave: `k${i}`, genero: `G${String(i).padStart(2, "0")}`, generoId: null }));
    const h = html(createElement(TotalesGrupo, { filas: muchas, rango: { imi_min: 4, imi_max: 8 }, meses: 6 }));
    expect(h).toContain('aria-label="Totales por grupo (desplazable)"');
    const cuerpo = h.slice(h.indexOf("<tbody"), h.indexOf("</tbody>"));
    expect(cuenta(cuerpo, "<tr")).toBe(12);
    const pie = h.slice(h.indexOf("<tfoot"), h.indexOf("</tfoot>"));
    expect(pie).toContain("Total · 15 grupos");
    expect(pie).toContain('<span aria-hidden="true" class="text-tinta-suave">—</span>');
    expect(pie).toContain(`<span class="sr-only">${TEXTO_IMI_SIN_TOTAL}</span>`);
    expect(TEXTO_IMI_SIN_TOTAL).toBe("El IMI no se suma; el total está en la tabla de totales de arriba");
    expect(pie).toContain("CD ");
    expect(claseDe(h, /<tfoot class="([^"]*)"/)).toContain("md:sticky md:bottom-0");
    expect(claseDe(pie, /<th scope="row" class="([^"]*)"/)).toContain(CLASE_ESQUINA_PIE);
    expect(sombrasPorCelda(h)).toEqual([]);
    // Un solo grupo: singular.
    const uno = html(createElement(TotalesGrupo, { filas: muchas.slice(0, 1), rango: { imi_min: 4, imi_max: 8 }, meses: 6 }));
    expect(uno).toContain("Total · 1 grupo<");
  });

  type CompraMin = Pick<CompraApi, "estado" | "moneda" | "totales">;
  const c = (estado: CompraApi["estado"], moneda: CompraApi["moneda"], unidades: number, recibidas: number, costo: number | null): CompraMin => ({ estado, moneda, totales: { unidades, recibidas, costo } });

  it("totalesCompras: fuera las canceladas (contadas aparte), borradores dentro y contados, costo por moneda y las sin costo aparte", () => {
    const t = totalesCompras([
      c("confirmada", "USD", 100, 0, 1000),
      c("borrador", "PEN", 50, 0, 200),
      c("borrador", "USD", 10, 0, null),
      c("recibida", "PEN", 30, 30, 90.5),
      c("cancelada", "USD", 999, 0, 99999),
      c("cancelada", "PEN", 1, 0, null),
    ]);
    expect(t).toEqual({ compras: 4, canceladas: 2, enBorrador: 2, sinCosto: 1, unidades: 190, recibidas: 30, costo: [{ moneda: "PEN", costo: 290.5 }, { moneda: "USD", costo: 1000 }] });
  });

  it("totalesCompras: una cancelada con recepciones (recibida con saldo cerrado) sí suma sus recibidas", () => {
    const saldoCerrado = comprasApiEjemplo().find((x) => x.saldo_cerrado);
    expect(saldoCerrado?.estado).toBe("recibida");
    const t = totalesCompras([saldoCerrado as CompraApi]);
    expect(t.canceladas).toBe(0);
    expect(t.compras).toBe(1);
    expect(t.recibidas).toBe((saldoCerrado as CompraApi).totales.recibidas);
    expect(t.recibidas).toBeGreaterThan(0);
  });

  it("totalesCompras: una compra sin costo no cambia el costo; nunca se mezclan USD y PEN; lista vacía en cero", () => {
    expect(totalesCompras([c("confirmada", "USD", 5, 0, null)])).toMatchObject({ sinCosto: 1, costo: [] });
    const dos = totalesCompras([c("confirmada", "USD", 1, 0, 10), c("confirmada", "PEN", 1, 0, 20), c("confirmada", "USD", 1, 0, 5)]);
    expect(dos.costo).toEqual([{ moneda: "PEN", costo: 20 }, { moneda: "USD", costo: 15 }]);
    expect(totalesCompras([])).toEqual({ compras: 0, canceladas: 0, enBorrador: 0, sinCosto: 0, unidades: 0, recibidas: 0, costo: [] });
  });

  it("textos del pie: total, notas solo si corresponden y costo con «sin costo»", () => {
    expect(textoTotalCompras({ compras: 71 })).toBe("Total · 71 compras");
    expect(textoTotalCompras({ compras: 1 })).toBe("Total · 1 compra");
    expect(notasTotalesCompras({ enBorrador: 5, canceladas: 3 })).toEqual(["de ellas 5 en borrador", "sin 3 canceladas"]);
    expect(notasTotalesCompras({ enBorrador: 0, canceladas: 1 })).toEqual(["sin 1 cancelada"]);
    expect(notasTotalesCompras({ enBorrador: 0, canceladas: 0 })).toEqual([]);
    expect(textoCostoTotales({ costo: [{ moneda: "PEN", costo: 4500 }, { moneda: "USD", costo: 12300 }], sinCosto: 0 })).toBe("S/ 4,500.00 · US$ 12,300.00");
    expect(textoCostoTotales({ costo: [{ moneda: "USD", costo: 1 }], sinCosto: 2 })).toBe("US$ 1.00 · 2 sin costo");
    expect(textoCostoTotales({ costo: [], sinCosto: 2 })).toBe("2 sin costo");
    expect(textoCostoTotales({ costo: [], sinCosto: 0 })).toBe("—");
  });

  it("pie del Registro: suma toda la lista que llega en `totales` (no la tanda), con borradores, canceladas y sin costo solo si hay", () => {
    const ej = comprasApiEjemplo()[0];
    const lista: CompraApi[] = [
      { ...ej, id: "a", numero: "C-1", estado: "confirmada", moneda: "USD", totales: { unidades: 100, recibidas: 10, costo: 1000 } },
      { ...ej, id: "b", numero: "C-2", estado: "borrador", moneda: "PEN", totales: { unidades: 50, recibidas: 0, costo: null } },
      { ...ej, id: "c", numero: "C-3", estado: "cancelada", moneda: "USD", totales: { unidades: 7, recibidas: 0, costo: 70 } },
    ];
    // Se ve solo la primera (tanda de «Mostrar más»), el pie suma las tres.
    const h = html(createElement(ListaCompras, { compras: lista.slice(0, 1), enlace: () => "#", totales: totalesCompras(lista) }));
    const pie = h.slice(h.indexOf("<tfoot"), h.indexOf("</tfoot>"));
    expect(pie).toContain("Total · 2 compras");
    expect(pie).toContain("de ellas 1 en borrador");
    expect(pie).toContain("sin 1 cancelada");
    expect(pie).toContain(">150<");
    expect(pie).toContain(">10<");
    expect(pie).toContain("US$ 1,000.00 · 1 sin costo");
    expect(claseDe(pie, /<th scope="row" class="([^"]*)"/)).toContain(CLASE_ESQUINA_PIE);
    expect(pie).toContain('<div class="max-w-44">');
    expect(claseDe(h, /<tfoot class="([^"]*)"/)).toContain("md:sticky md:bottom-0");
    // UX 5 · T8 (§3.9): la tabla va dentro de `hidden md:block`; el contenedor fijo es la región que desplaza.
    expect(claseDe(h, /<div class="([^"]*)" role="region"/)).toContain("md:scroll-pb-20");
    // UX 5 *(QA)*: el total y las notas no se parten (si no, el pie crecía a cuatro renglones dentro de la columna Compra).
    expect(pie).toContain('<span class="whitespace-nowrap">Total · 2 compras</span>');
    for (const n of ["de ellas 1 en borrador", "sin 1 cancelada"]) expect(pie, n).toMatch(new RegExp(`<span class="block whitespace-nowrap[^"]*">${n}</span>`));
    expect(sombrasPorCelda(h)).toEqual([]);

    // Sin borradores, canceladas ni compras sin costo: ninguna nota.
    const limpio = html(createElement(ListaCompras, { compras: lista.slice(0, 1), enlace: () => "#", totales: totalesCompras(lista.slice(0, 1)) }));
    const piel = limpio.slice(limpio.indexOf("<tfoot"), limpio.indexOf("</tfoot>"));
    expect(piel).toContain("Total · 1 compra");
    for (const t of ["en borrador", "cancelada", "sin costo"]) expect(piel, t).not.toContain(t);
  });
});
