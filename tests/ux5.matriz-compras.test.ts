import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  columnasDesdeK,
  columnasDetalle,
  columnasTotales,
  filasMatrizDetalle,
  filasMatrizResto,
  filasMatrizSubflujo,
  filasMatrizTotales,
  LARGO_ETIQUETA_CORTA,
  type ColumnaMatriz,
  type FilaMatriz,
} from "@/components/compras/matriz";
import { CLASE_COLUMNA_MAGNITUD, TablaMatriz } from "@/components/compras/tabla-matriz";
import { filaCamisaJhEjemplo, filaDenimEjemplo, flujoEjemplo } from "./flujo.fixture";

/**
 * UX 5 · T6: la matriz de una fila del Flujo en el celular (ficha `docs/modulos/ux4-kit-y-accesibilidad.md` §3.8 y §3.6.2, R-8; decisión 446).
 * Columna fija de 120 px con `px-2` por debajo de 768 px, rótulos cortos de hasta 20 caracteres sin contar la marca y el rótulo completo con su
 * definición en la `Ayuda`. Render de servidor sin DOM y funciones puras.
 */

const RAIZ = path.resolve(__dirname, "..");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const ctx = { imiMin: 4, imiMax: 8 };
const html = (columnas: readonly ColumnaMatriz[], filas: readonly FilaMatriz[]) => renderToStaticMarkup(createElement(TablaMatriz, { columnas, filas, titulo: "Flujo" }));

/** Los casos de prueba: la fila completa (con al barrer, con subflujo), el subflujo, el resto y los totales con todas sus filas. */
function casos() {
  const denim = filaDenimEjemplo();
  const camisa = filaCamisaJhEjemplo();
  const flujo = flujoEjemplo();
  const barrer = filaDenimEjemplo();
  barrer.al_barrer = barrer.meses.slice(1).map((m) => ({ periodo: m.periodo, marcas: [{ marca_id: "m-alfa", marca: "ALFA", unidades: 18 }] }));
  const ck = columnasDesdeK(camisa.meses);
  const ct = columnasTotales(flujo.datos.periodos);
  return {
    denim: { columnas: columnasDetalle(denim, 3), filas: filasMatrizDetalle(denim, columnasDetalle(denim, 3), ctx), marcas: [] as string[] },
    barrer: { columnas: columnasDetalle(barrer, 3), filas: filasMatrizDetalle(barrer, columnasDetalle(barrer, 3), ctx), marcas: ["ALFA"] },
    camisa: { columnas: columnasDetalle(camisa, 3), filas: filasMatrizDetalle(camisa, columnasDetalle(camisa, 3), ctx), marcas: ["JOHN HOLDEN"] },
    subflujo: { columnas: ck, filas: filasMatrizSubflujo(camisa.subflujos[0], ck), marcas: ["JOHN HOLDEN"] },
    resto: { columnas: ck, filas: filasMatrizResto(camisa.resto!.meses, ck, ctx), marcas: [] },
    totales: { columnas: ct, filas: filasMatrizTotales(flujo.totales, ct, ctx), marcas: [] },
    totalesCompletos: {
      columnas: ct,
      filas: filasMatrizTotales({ ...flujo.totales, reposicion: flujo.totales.demanda, posibles: flujo.totales.demanda }, ct, ctx),
      marcas: [],
    },
  };
}

/** Largo en caracteres (no en unidades de UTF-16) sin contar el nombre de la marca. */
const largoSinMarca = (texto: string, marcas: readonly string[]) => [...marcas.reduce((t, m) => t.split(m).join(""), texto)].length;

/** Cada `<th>` de la tabla: su atributo `class` y su contenido. Las celdas no anidan `th`, así que basta con una búsqueda perezosa. */
function celdasTh(h: string, scope: "row" | "col") {
  return [...h.matchAll(new RegExp(`<th scope="${scope}"([^>]*)>([\\s\\S]*?)</th>`, "g"))].map(([, atributos, contenido]) => ({
    atributos,
    clases: (atributos.match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/),
    contenido,
  }));
}

describe("R-8 · la columna fija de la matriz: 120 px y px-2 en el celular", () => {
  const { denim } = casos();
  const h = html(denim.columnas, denim.filas);

  it("el encabezado y cada rótulo llevan w-30 min-w-30 max-w-30 y px-2, y desde 768 px md:w-64 y md:px-3", () => {
    const magnitud = celdasTh(h, "col")[0];
    const filas = celdasTh(h, "row");
    expect(filas).toHaveLength(denim.filas.length);
    for (const th of [magnitud, ...filas]) {
      for (const c of ["sticky", "left-0", "w-30", "min-w-30", "max-w-30", "px-2", "md:w-64", "md:min-w-64", "md:max-w-72", "md:px-3"]) expect(th.clases, c).toContain(c);
      for (const c of ["w-44", "min-w-44", "max-w-52", "px-3"]) expect(th.clases, c).not.toContain(c);
    }
    expect(CLASE_COLUMNA_MAGNITUD.split(" ")).toEqual(["w-30", "min-w-30", "max-w-30", "px-2", "md:w-64", "md:min-w-64", "md:max-w-72", "md:px-3"]);
  });

  it("los rótulos pueden partirse en dos renglones (leading-snug, break-words)", () => {
    for (const th of celdasTh(h, "row")) {
      expect(th.clases).toContain("leading-snug");
      expect(th.clases).toContain("break-words");
    }
  });

  it("la aclaración de «Magnitud» se acorta a «u · IMI en meses» por debajo de 768 px", () => {
    const { contenido } = celdasTh(h, "col")[0];
    expect(contenido).toContain('<span class="block text-[11px] font-normal md:hidden">u · IMI en meses</span>');
    expect(contenido).toContain('<span class="hidden text-[11px] font-normal md:block">en unidades, salvo el IMI (meses)</span>');
  });
});

describe("R-8 · rótulos cortos de 20 caracteres como máximo, sin contar la marca", () => {
  it(`toda fila con rótulo de más de ${LARGO_ETIQUETA_CORTA} caracteres trae corta, de ${LARGO_ETIQUETA_CORTA} o menos y distinta de la completa`, () => {
    expect(LARGO_ETIQUETA_CORTA).toBe(20);
    let largas = 0;
    for (const [nombre, caso] of Object.entries(casos())) {
      for (const f of caso.filas) {
        const donde = `${nombre} · ${f.clave} · «${f.etiqueta}»`;
        if ([...f.etiqueta].length > LARGO_ETIQUETA_CORTA) {
          largas++;
          expect(f.etiquetaCorta, donde).toBeDefined();
        }
        if (f.etiquetaCorta === undefined) continue;
        expect(largoSinMarca(f.etiquetaCorta, caso.marcas), donde).toBeLessThanOrEqual(LARGO_ETIQUETA_CORTA);
        expect(f.etiquetaCorta, donde).not.toBe(f.etiqueta);
        expect(f.etiquetaCorta.trim(), donde).toBe(f.etiquetaCorta);
      }
    }
    // Que la regla no pase en vacío: los casos traen rótulos largos de sobra.
    expect(largas).toBeGreaterThan(20);
  });

  it("los cortos de la ficha (§3.8): fila completa y totales", () => {
    const c = casos();
    const cortas = (filas: readonly FilaMatriz[]) => Object.fromEntries(filas.map((f) => [f.clave, f.etiquetaCorta]));
    expect(cortas(c.camisa.filas)).toEqual({
      senal: "Señal",
      demanda: "Venta / demanda",
      ingreso_inferido: "Ingresos",
      recepciones: "recepciones",
      entregas: "Entregas",
      posibles: "Posibles (sin OC)",
      reposicion: "Reposición directa",
      stock: "Stock fin de mes",
      vpm: "Venta prom. 12 m",
      vpm_real: "Venta prom. real",
      imi: "IMI (meses)",
      saldo: "Saldo por comprar",
      exceso: "Exceso",
    });
    expect(c.barrer.filas.find((f) => f.clave === "barrer-m-alfa")).toMatchObject({ etiquetaCorta: "al barrer ALFA" });
    expect(cortas(c.totalesCompletos.filas)).toEqual({
      senal: undefined,
      demanda: "Venta / demanda",
      ingresos: undefined,
      posibles: "Posibles (sin OC)",
      reposicion: "Reposición directa",
      stock: "Stock fin de mes",
      imi: "IMI (meses)",
      saldo: "Saldo por comprar",
      exceso: "Exceso",
    });
  });

  it("los cortos de la ficha (§3.8): subflujo y resto", () => {
    const c = casos();
    const cortas = (filas: readonly FilaMatriz[]) => Object.fromEntries(filas.map((f) => [f.clave, f.etiquetaCorta]));
    expect(cortas(c.subflujo.filas)).toEqual({
      senal: undefined,
      demanda: "demanda JOHN HOLDEN",
      reposicion: "reposición directa",
      entregas: "entregas JOHN HOLDEN",
      stock: undefined,
      imi: "IMI JOHN HOLDEN",
      saldo: "saldo JOHN HOLDEN",
    });
    expect(cortas(c.resto.filas)).toEqual({ demanda: "demanda resto", stock: "stock resto", imi: "IMI resto", saldo: "saldo resto" });
  });

  it("con una marca de nombre largo, la corta solo crece en la marca (y un rótulo largo solo por la marca, como «stock …», no la necesita)", () => {
    const camisa = filaCamisaJhEjemplo();
    const marca = "UNA MARCA DE NOMBRE MUY LARGO";
    const filas = filasMatrizSubflujo({ ...camisa.subflujos[0], marca }, columnasDesdeK(camisa.meses));
    for (const f of filas) {
      if (largoSinMarca(f.etiqueta, [marca]) > LARGO_ETIQUETA_CORTA) expect(f.etiquetaCorta, f.clave).toBeDefined();
      if (f.etiquetaCorta !== undefined) expect(largoSinMarca(f.etiquetaCorta, [marca]), f.clave).toBeLessThanOrEqual(LARGO_ETIQUETA_CORTA);
    }
  });
});

describe("R-8 · los rótulos con definición o con corta se abren con la Ayuda", () => {
  const c = casos();
  const filaTh = (h: string, filas: readonly FilaMatriz[], clave: string) => {
    const i = filas.findIndex((f) => f.clave === clave);
    if (i < 0) throw new Error(`sin fila ${clave}`);
    return celdasTh(h, "row")[i];
  };

  it("una fila con ayuda y corta: la Ayuda con el rótulo completo como título, la corta en md:hidden y la completa en hidden md:inline", () => {
    const h = html(c.denim.columnas, c.denim.filas);
    const saldo = c.denim.filas.find((f) => f.clave === "saldo")!;
    const th = filaTh(h, c.denim.filas, "saldo");
    expect(th.atributos).not.toContain("title=");
    // El botón es hijo directo del `th` (nada de `p`, `span` ni otro botón alrededor del recuadro).
    expect(th.contenido).toMatch(/^<button type="button" popovertarget="[^"]+" aria-controls="[^"]+" aria-expanded="false" class="[^"]*">/i);
    const boton = th.contenido.match(/^<button[^>]*class="([^"]*)"/)![1].split(" ");
    for (const k of ["block", "w-full", "cursor-help", "underline", "decoration-dotted", "tactil:min-h-11"]) expect(boton, k).toContain(k);
    expect(th.contenido).not.toMatch(/^<button[^>]*aria-label=/);
    expect(th.contenido).toContain('<span class="md:hidden">Saldo por comprar</span><span class="hidden md:inline">Saldo por comprar (debe llegar)</span>');
    // El punto de color del renglón va dentro del rótulo, oculto para el lector.
    expect(th.contenido).toMatch(/<button[^>]*><span aria-hidden="true" class="[^"]*bg-alerta"><\/span><span class="md:hidden">/);
    expect(th.contenido).toContain('popover="auto"');
    expect(th.contenido).toContain('<p class="font-medium">Saldo por comprar (debe llegar)</p>');
    expect(th.contenido).toContain(`<div class="mt-1">${saldo.ayuda}</div>`);
  });

  it("una fila con ayuda y sin corta: la Ayuda con el rótulo tal cual, sin las dos versiones", () => {
    const h = html(c.totales.columnas, c.totales.filas);
    const th = filaTh(h, c.totales.filas, "ingresos");
    expect(th.atributos).not.toContain("title=");
    expect(th.contenido).toMatch(/^<button[^>]*>Ingresos \(con OC\)<\/button>/);
    expect(th.contenido).not.toContain("md:hidden");
    expect(th.contenido).toContain('<p class="font-medium">Ingresos (con OC)</p>');
    expect(th.contenido).toContain("entregas programadas de las compras con OC");
  });

  it("una fila con corta y sin ayuda: la Ayuda solo con el rótulo completo como título", () => {
    const h = html(c.subflujo.columnas, c.subflujo.filas);
    const th = filaTh(h, c.subflujo.filas, "imi");
    expect(th.contenido).toContain('<span class="md:hidden">IMI JOHN HOLDEN</span><span class="hidden md:inline">IMI JOHN HOLDEN (rango 4–8)</span>');
    expect(th.contenido).toContain('<p class="font-medium">IMI JOHN HOLDEN (rango 4–8)</p>');
    expect(th.contenido).not.toContain('class="mt-1"');
  });

  it("una fila sin ayuda ni corta queda como texto, sin botón", () => {
    const totales = html(c.totales.columnas, c.totales.filas);
    expect(filaTh(totales, c.totales.filas, "senal").contenido).toBe("Señal");
    const sub = html(c.subflujo.columnas, c.subflujo.filas);
    expect(filaTh(sub, c.subflujo.filas, "senal").contenido).toBe("señal");
    expect(filaTh(sub, c.subflujo.filas, "stock").contenido).toBe("stock JOHN HOLDEN");
  });

  it("ningún encabezado de la matriz lleva title, en ninguno de los casos; cada fila con ayuda o corta pinta una Ayuda", () => {
    for (const [nombre, caso] of Object.entries(casos())) {
      const h = html(caso.columnas, caso.filas);
      expect(h, nombre).not.toMatch(/<th[^>]*\stitle=/);
      const ths = celdasTh(h, "row");
      caso.filas.forEach((f, i) => {
        const conAyuda = f.ayuda !== undefined || f.etiquetaCorta !== undefined;
        expect(ths[i].contenido.startsWith("<button"), `${nombre} · ${f.clave}`).toBe(conAyuda);
      });
    }
    const fuente = sinComentarios(readFileSync(path.join(RAIZ, "src/components/compras/tabla-matriz.tsx"), "utf8"));
    expect(fuente).not.toContain("title={f.ayuda}");
    expect(fuente).not.toContain("w-44");
  });
});

describe("R-8 · no cambia ninguna celda ni ninguna fila", () => {
  /**
   * Huella de cada caso sin `etiquetaCorta`, calculada con el código de antes de T6 (a6032be) y los datos fijos de las pruebas de hoy. Si
   * cambia, cambió una cifra, un tono, un rótulo o una definición: T6 solo suma la corta.
   * 08j (decisiones 468 a 474) cambió a propósito rótulos y definiciones: «Ingresos (con OC)», «Entregas programadas (con OC)», la ayuda del
   * stock y la fila de posibles encendida («Posibles (sin OC) · suman al stock y al IMI», en tono normal). Las cifras de cada celda se
   * compararon contra el código de antes de 08j y son las mismas; `subflujo` y `resto` no cambian.
   */
  const ANTES: Record<string, string> = {
    denim: "dad2c0ca295234e5",
    barrer: "79bb1be5a1d926db",
    camisa: "49409bada2e8a04d",
    subflujo: "e38dc214e8e8c957",
    resto: "bfe38fcfbc42efcd",
    totales: "9c27b585b0a1e40c",
    totalesCompletos: "d1418c51b96a825c",
  };
  const huella = (filas: readonly FilaMatriz[]) =>
    createHash("sha256")
      .update(JSON.stringify(filas.map((f) => ({ ...f, etiquetaCorta: undefined }))))
      .digest("hex")
      .slice(0, 16);

  it("las celdas (y el resto de cada fila) de filasMatrizDetalle, filasMatrizSubflujo, filasMatrizResto y filasMatrizTotales son las de antes", () => {
    const actuales = Object.fromEntries(Object.entries(casos()).map(([nombre, caso]) => [nombre, huella(caso.filas)]));
    expect(actuales).toEqual(ANTES);
  });
});
