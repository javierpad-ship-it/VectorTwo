import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { Ayuda, CLASE_DISPARADOR_AYUDA, CLASE_ENCABEZADO_AYUDA, claseDisparadorAyuda } from "../src/components/ui/ayuda";
import { DataTable, type Columna } from "../src/components/ui/data-table";
import { ETIQUETA_SENAL, type LlegadaApi } from "../src/lib/flujo/tipos-api";
import { AYUDA_SENAL } from "../src/components/compras/formato";
import { ayudaPosibles } from "../src/components/compras/posibles";
const AYUDA_POSIBLES = ayudaPosibles(true);
import { SelloSenal } from "../src/components/compras/senal";
import { TablaMatriz } from "../src/components/compras/tabla-matriz";
import { columnasTotales, filasMatrizTotales } from "../src/components/compras/matriz";
import { ListaFilas } from "../src/components/compras/lista-filas";
import { TotalesGrupo } from "../src/components/compras/totales-grupo";
import { AYUDA_FUERA_HORIZONTE, TablaLlegadas } from "../src/components/compras/tabla-llegadas";
import { DetalleCompra } from "../src/components/compras/detalle-compra";
import { DetalleFila } from "../src/components/compras/detalle-fila";
import { RecuadroHueco } from "../src/components/compras/recuadro-hueco";
import { AYUDA_SIN_APROBACION } from "../src/components/compras/vista-etapas";
import { filasDeLista, ORDEN_INICIAL } from "../src/components/compras/vista-flujo";
import { aporteAlHueco, aporteConPosibles, referenciaHueco } from "../src/components/compras/vista-hueco-compra";
import { Puente, PuentePorGm } from "../src/app/(app)/planificacion/aprobacion-direccion/puente";
import { TablaDesglose } from "../src/app/(app)/planificacion/aprobacion-direccion/tabla-desglose";
import { AYUDA_DIFERENCIA, FILAS_DESGLOSE_ESPECIALES, tablaPuenteGm } from "../src/app/(app)/planificacion/aprobacion-direccion/vista-tablero";
import { EncabezadosIa } from "../src/app/(app)/planificacion/proyeccion/columnas-ia";
import { TablaFilas } from "../src/app/(app)/planificacion/proyeccion/tabla-filas";
import { compraApiC12Parcial } from "./compras.fixture";
import { catalogoHueco, contextoDenim, detalleHueco } from "./compras.hueco-compra.fixture";
import { desgloseMarca, opciones, tablero } from "./direccion.pantalla.fixture";
import { filaCamisaJhEjemplo, filaDenimEjemplo, flujoEjemplo } from "./flujo.fixture";
import { respuestaLineas, Y } from "./proyeccion.pantalla.fixture";

/**
 * UX 7 · E4, definiciones con `Ayuda` (ficha `docs/modulos/ux7-cifras-botones-ayuda.md`, §3.4 y §6.1 R-13 a R-16; decisión 466).
 *
 * R-13 y R-14 renderizan el kit en el servidor (sin DOM). R-15 renderiza cada conversión del corte (§3.4.3) que se puede pintar sin pedir datos a
 * la API, y lee el código de las tablas hechas a mano que sí los piden. R-16 lee `src` con el analizador de TypeScript, sin ejecutarlo.
 */

const RAIZ = path.resolve(__dirname, "..");
const leer = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
const noop = () => {};
const sinAsync = async () => true;
const ayuda = (props: Omit<Parameters<typeof Ayuda>[0], "children">, texto?: string) =>
  html(createElement(Ayuda as (p: Omit<Parameters<typeof Ayuda>[0], "children">) => ReactNode, props, texto));

/** La cadena del disparador de UX 5, tal como estaba escrita (`ayuda.tsx:156` antes de UX 7). */
const DISPARADOR_UX5 =
  "block w-full cursor-help text-left underline decoration-dotted underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11";

const desescapar = (t: string) => t.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

type AyudaPintada = { atributos: string; clases: string[]; disparador: string; titulo: string; texto: string | null };

/** Todas las `Ayuda` con disparador o «?» de un HTML: el botón, su recuadro hermano, el título y la definición. */
function ayudasEn(h: string): AyudaPintada[] {
  const re =
    /<button ([^>]*popoverTarget="[^"]*"[^>]*)>((?:(?!<\/button>).)*)<\/button><div [^>]*popover="auto"[^>]*><p class="font-medium">([^<]*)<\/p>(?:<div class="mt-1">((?:(?!<\/div><\/div>).)*)<\/div>)?<\/div>/g;
  return [...h.matchAll(re)].map((m) => ({
    atributos: m[1],
    clases: (m[1].match(/class="([^"]*)"/)?.[1] ?? "").split(" "),
    disparador: m[2],
    titulo: desescapar(m[3]),
    texto: m[4] === undefined ? null : desescapar(m[4]),
  }));
}

/** La `Ayuda` cuyo recuadro lleva este título (falla si no hay exactamente una). */
function ayudaDe(h: string, titulo: string): AyudaPintada {
  const todas = ayudasEn(h).filter((a) => a.titulo === titulo);
  expect(todas, `Ayuda «${titulo}»`).toHaveLength(1);
  return todas[0];
}

/** Profundidad máxima de `<button>` anidados (1 = ningún botón dentro de otro). */
function profundidadBotones(h: string): number {
  let d = 0;
  let max = 0;
  for (const m of h.matchAll(/<(\/?)button\b/g)) {
    d += m[1] ? -1 : 1;
    max = Math.max(max, d);
  }
  return max;
}

// ─── R-13 · `Ayuda`: forma y alineación ──────────────────────────────────────────────────────────────────────────────────────────────

describe("R-13 · Ayuda gana `forma` y `alineacion`, con la clase del disparador armada por partes", () => {
  const clasesBoton = (h: string) => (h.match(/<button [^>]*class="([^"]*)"/)?.[1] ?? "").split(" ");

  it("sin `forma` ni `alineacion`, la clase es la de UX 5 carácter por carácter (y la constante exportada también)", () => {
    expect(CLASE_DISPARADOR_AYUDA).toBe(DISPARADOR_UX5);
    expect(claseDisparadorAyuda()).toBe(DISPARADOR_UX5);
    expect(claseDisparadorAyuda("bloque", "izquierda")).toBe(DISPARADOR_UX5);
    const h = ayuda({ titulo: "Saldo", disparador: "Saldo" }, "Lo que falta comprar.");
    expect(h).toContain(`class="${DISPARADOR_UX5}"`);
  });

  it("`forma=\"linea\"`: `inline-flex w-auto items-center gap-1.5`, sin `block` ni `w-full`", () => {
    const c = clasesBoton(ayuda({ titulo: "Falta", disparador: "Falta", forma: "linea" }, "x"));
    for (const k of ["inline-flex", "w-auto", "items-center", "gap-1.5", "text-left", "underline", "decoration-dotted", "cursor-help", "tactil:min-h-11"]) expect(c, k).toContain(k);
    expect(c).not.toContain("block");
    expect(c).not.toContain("w-full");
  });

  it("`alineacion=\"heredada\"`: `[text-align:inherit]` y ningún `text-left`", () => {
    const c = clasesBoton(ayuda({ titulo: "Var.", disparador: "Var.", alineacion: "heredada" }, "x"));
    expect(c).toContain("[text-align:inherit]");
    expect(c).not.toContain("text-left");
    expect(c).toContain("block");
    const ambas = clasesBoton(ayuda({ titulo: "Var.", disparador: "Var.", alineacion: "heredada", forma: "linea" }, "x"));
    expect(ambas).toContain("[text-align:inherit]");
    expect(ambas).toContain("inline-flex");
    for (const k of ["text-left", "block", "w-full"]) expect(ambas, k).not.toContain(k);
  });

  it("`className` se suma al final sin pisar la forma ni la alineación; el «?» (sin disparador) no cambia con ellas", () => {
    const c = clasesBoton(ayuda({ titulo: "Var.", disparador: "Var.", alineacion: "heredada", className: CLASE_ENCABEZADO_AYUDA }, "x"));
    for (const k of ["uppercase", "tracking-wide", "[text-align:inherit]"]) expect(c, k).toContain(k);
    expect(ayuda({ titulo: "Viaje activo", forma: "linea", alineacion: "heredada" }, "x")).toBe(ayuda({ titulo: "Viaje activo" }, "x"));
  });
});

// ─── R-14 · `DataTable`: `ayuda` por columna ─────────────────────────────────────────────────────────────────────────────────────────

describe("R-14 · DataTable con `ayuda` en una columna no ordenable", () => {
  type F = { id: string; n: number };
  const columnas: Columna<F>[] = [
    { clave: "id", titulo: "Fila", ordenable: true, render: (f) => f.id },
    { clave: "n", titulo: "Posibles", encabezado: createElement("span", { className: "text-tinta-suave" }, "Posibles"), ayuda: AYUDA_POSIBLES, unidad: "u", className: "text-right", render: (f) => f.n },
    { clave: "m", titulo: "Sin ayuda", render: (f) => f.n },
  ];
  const h = html(createElement(DataTable<F>, { columnas, filas: [{ id: "a", n: 1 }], claveFila: (f) => f.id, ordenActual: { clave: "id", dir: "asc" }, onOrdenar: noop }));
  const th = h.split("<th").find((t) => t.includes("Posibles")) ?? "";

  it("el encabezado es el disparador: subrayado punteado, mayúsculas, alineación del `th`, sin `title`; el recuadro lleva la definición", () => {
    const a = ayudaDe(h, "Posibles");
    expect(a.disparador).toBe('<span class="text-tinta-suave">Posibles</span>');
    expect(a.texto).toBe(AYUDA_POSIBLES);
    for (const k of ["underline", "decoration-dotted", "cursor-help", "uppercase", "tracking-wide", "[text-align:inherit]"]) expect(a.clases, k).toContain(k);
    expect(a.clases).not.toContain("text-left");
    expect(a.atributos).not.toMatch(/aria-label=/);
    expect(th).not.toContain("title=");
  });

  it("la `unidad` va debajo, fuera del botón", () => {
    expect(th).toMatch(/<\/div><span class="block text-\[11px\] font-normal normal-case tracking-normal">u<\/span><\/th>/);
    expect(th.indexOf("</button>")).toBeLessThan(th.indexOf(">u</span>"));
  });

  it("la columna ordenable sigue con su botón de ordenar y las demás, con su texto tal cual", () => {
    expect(h).toContain('title="Ordenar por fila"');
    expect(h).toContain(">Sin ayuda</th>");
    expect(ayudasEn(h)).toHaveLength(1);
    expect(profundidadBotones(h)).toBe(1);
  });

  it("`ayuda` junto con `ordenable: true` no compila", () => {
    // @ts-expect-error UX 7 §3.4.2: el botón de ordenar y el de la ayuda no caben uno dentro del otro.
    const mal: Columna<F> = {
      clave: "x",
      titulo: "X",
      ordenable: true,
      ayuda: "no se admite",
      render: () => null,
    };
    expect(mal.clave).toBe("x");
  });
});

// ─── R-15 · Cada conversión del corte ────────────────────────────────────────────────────────────────────────────────────────────────

describe("R-15 · Compras: el mismo texto en la `Ayuda`, sin `title` en lo convertido", () => {
  it("leyenda de la señal: cada ítem es una `Ayuda` en línea con `AYUDA_SENAL`; la leyenda es un `div`, no un `<p>`", () => {
    const flujo = flujoEjemplo();
    const columnas = columnasTotales(flujo.datos.periodos);
    const h = html(createElement(TablaMatriz, { columnas, filas: filasMatrizTotales(flujo.totales, columnas, { imiMin: 4, imiMax: 8 }), titulo: "Totales" }));
    for (const s of ["falta", "quiebre", "exceso"] as const) {
      const a = ayudaDe(h, ETIQUETA_SENAL[s]);
      expect(a.texto).toBe(AYUDA_SENAL[s]);
      expect(a.clases).toContain("inline-flex");
      expect(a.disparador).toContain(ETIQUETA_SENAL[s]);
      expect(h).not.toContain(`title="${AYUDA_SENAL[s]}"`);
    }
    expect(h).toMatch(/<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tinta-suave"><span>Señal del mes:<\/span>/);
    expect(h).not.toMatch(/<p [^>]*>(?:(?!<\/p>).)*popover="auto"/);
  });

  it("«Posibles» en la lista del Flujo y en Totales por grupo: `ayuda` de la columna, sin `title` ni `sr-only`", () => {
    const flujo = flujoEjemplo();
    const filas = filasDeLista(flujo.filas, flujo.catalogo);
    const lista = html(createElement(ListaFilas, { filas, parametros: { imi_min: 4, imi_max: 8, meses_tarjeta: 6 }, orden: ORDEN_INICIAL, onOrdenar: noop, enlace: () => "#" }));
    const tot = html(createElement(TotalesGrupo, { filas, rango: { imi_min: 4, imi_max: 8 }, meses: 6, onElegir: noop }));
    for (const h of [lista, tot]) {
      const a = ayudaDe(h, "Posibles");
      expect(a.texto).toBe(AYUDA_POSIBLES);
      expect(a.disparador).toBe('<span class="text-tinta-suave">Posibles</span>');
      expect(h).not.toContain(`title="Posibles: ${AYUDA_POSIBLES}"`);
      expect(h).not.toContain(`<span class="sr-only"> (${AYUDA_POSIBLES})</span>`);
    }
    expect(leer("src/components/compras/posibles.tsx")).not.toMatch(/EncabezadoPosibles/);
  });

  it("chip «fuera del horizonte»: conserva su `title` y gana un «?» HERMANO del chip, nunca dentro", () => {
    const base: LlegadaApi = {
      id: "ll-1", compra_id: "c-1", numero: "C-000001", numero_oc: null, proveedor: "Proveedor Norte", etapa: null, linea_id: "l-1", entrega_id: "e-1", tipo: "especifica",
      marca: "ALFA", agrupacion_marca: "RECONOCIDO", gml: "HOMBRE · URBANO · DENIM", equivalencia: null, gml_id: "g-1", equivalencia_id: null, agrupacion_marca_id: "a-1",
      tallas: "centrales", llegada_esperada: "2028-05", fecha_llegada: "2028-05", fecha_llegada_dia: null, unidades: 100, pendiente: 100, firme: true, estado: "oc_sin_embarque",
      embarque: null, paquete: null, vencida: false, fuera_horizonte: true, recibida: null,
    } as LlegadaApi;
    const d = filaDenimEjemplo();
    const h = html(
      createElement(TablaLlegadas, {
        datos: { llegadas: [base], totales: d.llegadas_totales, cuadre: d.llegadas_cuadre },
        incluir: { canceladas: false, recibidas: false },
        onIncluir: noop,
        etiqueta: "Llegadas",
        contexto: "fila",
      } as Parameters<typeof TablaLlegadas>[0]),
    );
    const a = ayudaDe(h, "Fuera del horizonte");
    expect(a.texto).toBe(AYUDA_FUERA_HORIZONTE);
    expect(a.disparador).toBe("?");
    // El `span` con `title` envuelve el chip y se cierra ANTES del «?»: son hermanos.
    const conTitle = h.indexOf(`<span title="${AYUDA_FUERA_HORIZONTE}">`);
    expect(conTitle).toBeGreaterThan(-1);
    const finChip = h.indexOf("</span>", h.indexOf("</button>", conTitle));
    const interrogacion = h.indexOf('aria-label="Qué es: Fuera del horizonte"');
    expect(finChip).toBeLessThan(interrogacion);
    expect(h.slice(conTitle, finChip)).not.toContain("popoverTarget");
    expect(profundidadBotones(h)).toBe(1);
  });

  it("sello «Sin aprobación» del detalle de una compra: el `Badge` es el disparador de una `Ayuda` en línea, sin `title`", () => {
    const h = html(createElement(DetalleCompra, { compra: { ...compraApiC12Parcial(), sin_aprobacion: true }, puedeEscribir: false, onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop }));
    const a = ayudaDe(h, "Sin aprobación");
    expect(a.texto).toBe(AYUDA_SIN_APROBACION);
    expect(a.disparador).toContain(">Sin aprobación</span>");
    expect(a.clases).toContain("inline-flex");
    expect(h).not.toContain(`title="${AYUDA_SIN_APROBACION}"`);
  });

  it("`SelloSenal`: con `conAyuda`, el sello es el disparador; sin él, conserva su `title`", () => {
    for (const s of ["falta", "quiebre", "exceso", "al_dia", "sin_curva", "sin_demanda"] as const) {
      const con = html(createElement(SelloSenal, { senal: s, conAyuda: true }));
      const a = ayudaDe(con, ETIQUETA_SENAL[s]);
      expect(a.texto).toBe(AYUDA_SENAL[s]);
      expect(a.disparador).toMatch(new RegExp(`^<span class="inline-block [^"]*uppercase[^"]*">${ETIQUETA_SENAL[s]}</span>$`));
      expect(con).not.toContain("title=");
      const sin = html(createElement(SelloSenal, { senal: s }));
      expect(sin).toContain(`title="${AYUDA_SENAL[s]}"`);
      expect(sin).not.toContain("<button");
    }
  });

  it("detalle de una fila: el sello de la cabecera con `Ayuda`; el del `<summary>` conserva su `title` y no hay ningún botón dentro del `<summary>`", () => {
    const d = filaCamisaJhEjemplo();
    const h = html(createElement(DetalleFila, { detalle: d, parametros: { imi_min: 4, imi_max: 8 }, historia: 3, onHistoria: noop }));
    // Las leyendas de las matrices también son `Ayuda` de señal: aquí se busca la del sello (su disparador es el sello girado).
    const sellos = ayudasEn(h).filter((a) => a.disparador.includes("-rotate-2"));
    expect(sellos).toHaveLength(1);
    expect(sellos[0].titulo).toBe(ETIQUETA_SENAL[d.resumen.senal]);
    expect(sellos[0].texto).toBe(AYUDA_SENAL[d.resumen.senal]);
    const summaries = [...h.matchAll(/<summary[^>]*>((?:(?!<\/summary>).)*)<\/summary>/g)].map((m) => m[1]);
    expect(summaries.length).toBeGreaterThan(0);
    for (const s of summaries) expect(s).not.toContain("<button");
    // El `<summary>` del subflujo (JOHN HOLDEN) lleva su sello con `title`.
    const delSubflujo = summaries.filter((s) => s.includes(d.subflujos[0].marca));
    expect(delSubflujo).toHaveLength(1);
    expect(delSubflujo[0]).toContain(`<span title="${AYUDA_SENAL[d.subflujos[0].resumen.senal]}" class="inline-block`);
    expect(profundidadBotones(h)).toBe(1);
  });

  it("recuadro del hueco en Nueva compra: el sello con `Ayuda`", () => {
    const detalle = detalleHueco();
    const r = referenciaHueco(detalle, 6)!;
    const aporte = aporteAlHueco(r, [], contextoDenim(), catalogoHueco());
    const h = html(
      createElement(RecuadroHueco, { estado: { tipo: "lista", detalle }, contexto: contextoDenim(), referencia: r, aporte, conPosibles: aporteConPosibles(r, aporte), hayLineas: false, rolLimitado: false, onActualizar: noop }),
    );
    const a = ayudaDe(h, ETIQUETA_SENAL[r.senal]);
    expect(a.texto).toBe(AYUDA_SENAL[r.senal]);
    expect(h).not.toContain(`title="${AYUDA_SENAL[r.senal]}"`);
    expect(profundidadBotones(h)).toBe(1);
  });
});

describe("R-15 · Planificación: encabezados y rótulos", () => {
  it("puente: el paso y el sello «diferencia» son dos `Ayuda` hermanas, sin `sr-only` ni `span relative` en el paso", () => {
    const t = tablero();
    const conDiferencia = html(createElement(Puente, { tablero: { ...t, datos: { ...t.datos, tiendas: t.datos.tiendas.filter((x) => x.situacion !== "cierres") } } }));
    const dif = ayudaDe(conDiferencia, "diferencia");
    expect(dif.texto).toBe(AYUDA_DIFERENCIA);
    expect(dif.disparador).toContain(">diferencia</span>");
    expect(dif.clases).toContain("ml-2");
    // Hermanas: el recuadro del paso se cierra justo antes del botón de «diferencia» (ninguna dentro de la otra).
    expect(conDiferencia).toMatch(/<\/p><div class="mt-1">[^<]*<\/div><\/div><button [^>]*popoverTarget="[^"]*"[^>]*><span[^>]*>diferencia<\/span><\/button>/);
    expect(conDiferencia).not.toContain(`title="${AYUDA_DIFERENCIA}"`);
    const tbody = conDiferencia.slice(conDiferencia.indexOf("<tbody"), conDiferencia.indexOf("</tbody>"));
    const celdasPaso = [...tbody.matchAll(/<tr[^>]*><td[^>]*>((?:(?!<\/td>).)*)<\/td>/g)].map((m) => m[1]);
    expect(celdasPaso.length).toBeGreaterThan(5);
    for (const c of celdasPaso) {
      expect(c).not.toContain("sr-only");
      expect(c).not.toContain('class="relative');
      expect(c).not.toContain("title=");
    }
    const pasos = ayudasEn(tbody).filter((a) => a.titulo !== "diferencia");
    expect(pasos).toHaveLength(celdasPaso.length);
    for (const p of pasos) {
      expect(p.disparador).toBe(p.titulo.replace(/&/g, "&amp;"));
      expect(p.texto).toBeTruthy();
      expect(p.clases).toContain("inline-flex");
    }
    expect(profundidadBotones(conDiferencia)).toBe(1);
  });

  it("puente por género × mundo: cada encabezado lleva la ayuda de su columna, sin `title`", () => {
    const t = tablero();
    const porGm = tablaPuenteGm(t.puente.por_gm, t.crecimientos, t.proyeccion);
    const h = html(createElement(PuentePorGm, { tabla: porGm }));
    expect(porGm.columnas.length).toBeGreaterThan(3);
    for (const c of porGm.columnas) {
      const a = ayudaDe(h, c.titulo);
      expect(a.texto).toBe(c.ayuda);
      expect(h).not.toContain(`title="${c.ayuda}"`);
    }
  });

  it("desglose: la fila especial pierde el `title` y conserva su definición a la vista", () => {
    const h = html(createElement(TablaDesglose, { tablero: { ...tablero(), desglose: desgloseMarca() }, opciones: opciones(), actualizando: false, onDimension: noop, onFiltrar: noop }));
    expect(h).toContain(`<span class="block text-xs font-normal text-tinta-suave">Unidades de filas sin participación por marca.</span>`);
    expect(h).toMatch(/<span class="block"><span class="flex flex-wrap items-center gap-1.5 text-tinta-suave"><span>Sin participación por marca<\/span>/);
    for (const t of Object.values(FILAS_DESGLOSE_ESPECIALES)) expect(h).not.toContain(`title="${t}"`);
  });

  it("columnas de la IA: los cuatro encabezados son `Ayuda` con el texto de su `title` de antes", () => {
    const h = html(createElement("table", null, createElement("thead", null, createElement("tr", null, createElement(EncabezadosIa, { y: 2026 })))));
    const esperados: [string, string][] = [
      ["Natural IA", "Proyección de 2027 que la IA hizo sin conocer la meta"],
      ["IA con meta", "Lo que la IA propone para que el género · mundo sume su meta (vigente: las demás filas libres absorben lo que se fije)"],
      ["Absorbido", "Cuánto cambió la cifra con meta desde que la IA propuso (las filas libres absorben lo que se fija después)"],
      ["Brecha", "IA con meta menos natural: cuánto fuerza la meta a esta fila. Forzada desde +10 %, muy forzada desde +25 %, cede desde −10 %"],
    ];
    for (const [rotulo, texto] of esperados) {
      const a = ayudaDe(h, rotulo);
      expect(a.disparador).toBe(rotulo);
      expect(a.texto).toBe(texto);
      for (const k of ["[text-align:inherit]", "uppercase", "tracking-wide", "decoration-dotted"]) expect(a.clases, k).toContain(k);
    }
    expect(h).not.toContain("title=");
  });

  it("Por línea: el encabezado «Crec.» es una `Ayuda` con el texto de su `title` de antes", () => {
    const datos = respuestaLineas();
    const h = html(createElement(TablaFilas, { filas: datos.filas, lineas: datos, secciones: [], anioEnCurso: Y, bloqueada: false, ocupado: false, filaSeleccionada: null, onSeleccionar: noop, onDecidir: sinAsync, onCsv: noop }));
    const a = ayudaDe(h, "Crec.");
    expect(a.texto).toBe(`% de ${Y + 1} sobre la venta de ${Y} corregida del Niño de la fila. Vacío = el aprobado de la combinación género · mundo (o el Resto aprobado).`);
    expect(a.clases).toContain("[text-align:inherit]");
    const thead = h.slice(h.indexOf("<thead"), h.indexOf("</thead>"));
    expect(thead).not.toMatch(/<th [^>]*title=/);
  });

  /**
   * Las tablas hechas a mano que piden sus datos a la API (la Matriz de Proyección, Años del Niño, Candidatas y Composición) se leen en el
   * código: cada `th` del corte lleva una `Ayuda` con su rótulo de hoy como disparador y la definición de su `title` como hijo, sin cambiar una
   * palabra. R-16 comprueba además que ningún `th` conserva `title`.
   */
  it("la Matriz, Años del Niño, Candidatas y Composición: cada `th` del corte lleva su `Ayuda` con el mismo texto", () => {
    const P = "src/app/(app)/planificacion";
    const casos: { archivo: string; disparador: string; texto: string; clase?: string }[] = [
      { archivo: `${P}/proyeccion/matriz-tab.tsx`, disparador: '"Venta a la fecha"', texto: "Unidades reales de enero al último mes cerrado, todas las tiendas (sin el CD)" },
      { archivo: `${P}/proyeccion/matriz-tab.tsx`, disparador: '"Var."', texto: "{titulos.var}" },
      { archivo: `${P}/proyeccion/matriz-tab.tsx`, disparador: "{`Crec. sobre ${y} corregido`}", texto: "{titulos.crec}" },
      { archivo: `${P}/proyeccion/matriz-tab.tsx`, disparador: "{`Crec. sobre ${y} real`}", texto: "{titulos.real}" },
      { archivo: `${P}/proyeccion/matriz-tab.tsx`, disparador: "{`Meta ${y + 1}`}", texto: "Meta aprobada de género · mundo: Σ de lo que el método propondría con el % aprobado" },
      { archivo: `${P}/proyeccion/matriz-tab.tsx`, disparador: '"Desvío frente a la meta"', texto: "{TITULO_DESVIO_META}" },
      { archivo: `${P}/curvas-estacionalidad/anios-nino-tab.tsx`, disparador: '"Ratio de volumen"', texto: "Unidades del año frente al año normal más cercano, sobre las tiendas comunes" },
      { archivo: `${P}/curvas-estacionalidad/anios-nino-tab.tsx`, disparador: '"Control (toda temporada)"', texto: "El mismo ratio para las agrupaciones de toda temporada del mismo año y las mismas tiendas" },
      { archivo: `${P}/curvas-estacionalidad/anios-nino-tab.tsx`, disparador: '"Ratio relativo"', texto: "Ratio de volumen ÷ control" },
      { archivo: `${P}/curvas-estacionalidad/anios-nino-tab.tsx`, disparador: '"Crecimiento normal"', texto: "Ratio entre los dos años normales más recientes de la temporada" },
      { archivo: `${P}/curvas-estacionalidad/candidatas-tabla.tsx`, disparador: '"EAT"', texto: "Error absoluto total entre la candidata y la participación real de un año que quedó fuera (promedio de los pliegues)" },
      { archivo: `${P}/curvas-estacionalidad/candidatas-tabla.tsx`, disparador: '"EAT parcial"', texto: "Error frente a los meses cargados del año en curso (no entra en la recomendación)" },
      // Su `<thead>` no va en mayúsculas: el rótulo-botón no lleva `CLASE_ENCABEZADO_AYUDA` (QA UX 7), solo el realce al pasar.
      { archivo: `${P}/curvas-estacionalidad/composicion-card.tsx`, disparador: '"EAT vs resto"', texto: "Años de ajuste, en orden", clase: '"hover:text-tinta"' },
    ];
    for (const c of casos) {
      const fuente = leer(c.archivo).replace(/\s+/g, " ");
      const marca = `alineacion="heredada" className=${c.clase ?? "{CLASE_ENCABEZADO_AYUDA}"} disparador=${c.disparador}> ${c.texto} </Ayuda> </th>`;
      expect(fuente, `${c.archivo}: ${c.disparador}`).toContain(marca);
    }
  });

  /**
   * QA UX 7: `CLASE_ENCABEZADO_AYUDA` pone el rótulo en mayúsculas para que copie a un `<thead>` que va en mayúsculas. En uno que no lo va
   * (Composición, «Nivel», «Equiv.», «Curva»…) el rótulo saldría distinto de sus vecinos. Cada uso dentro de un `<thead>` escrito a mano
   * exige que ese `<thead>` lleve `uppercase`; `columnas-ia.tsx` no tiene `<thead>` propio: pinta sus encabezados en el de `tabla-filas.tsx`.
   */
  it("`CLASE_ENCABEZADO_AYUDA` solo dentro de un `<thead>` en mayúsculas; «EAT vs resto» de Composición se ve como sus vecinos", () => {
    const P = "src/app/(app)/planificacion";
    const PROPIOS = [`${P}/proyeccion/matriz-tab.tsx`, `${P}/proyeccion/tabla-filas.tsx`, `${P}/curvas-estacionalidad/anios-nino-tab.tsx`, `${P}/curvas-estacionalidad/candidatas-tabla.tsx`];
    const usos = archivosTsx("src").filter((r) => leer(r).includes("className={CLASE_ENCABEZADO_AYUDA}"));
    expect(usos.sort()).toEqual([...PROPIOS, `${P}/proyeccion/columnas-ia.tsx`, "src/components/ui/data-table.tsx"].sort());
    let revisados = 0;
    for (const r of [...PROPIOS, "src/components/ui/data-table.tsx"]) {
      const fuente = leer(r);
      // Solo las etiquetas JSX (un renglón que es la etiqueta), no las menciones a `<thead>` en los comentarios.
      const aperturas = [...fuente.matchAll(/^[ \t]*<thead\b[^\n]*>[ \t]*$/gm)];
      const cierres = [...fuente.matchAll(/^[ \t]*<\/thead>[ \t]*$/gm)].map((m) => m.index);
      for (let i = fuente.indexOf("className={CLASE_ENCABEZADO_AYUDA}"); i !== -1; i = fuente.indexOf("className={CLASE_ENCABEZADO_AYUDA}", i + 1)) {
        const apertura = aperturas.filter((m) => m.index < i).at(-1);
        expect(apertura, `${r}: uso fuera de un <thead>`).toBeDefined();
        expect(cierres.some((c) => c > apertura!.index && c < i), `${r}: uso fuera de un <thead>`).toBe(false);
        expect(apertura![0], r).toMatch(/\buppercase\b/);
        revisados += 1;
      }
    }
    expect(revisados).toBeGreaterThanOrEqual(13);
    expect(leer(`${P}/proyeccion/tabla-filas.tsx`)).toContain("<EncabezadosIa");

    const comp = leer(`${P}/curvas-estacionalidad/composicion-card.tsx`);
    expect(comp).not.toContain("CLASE_ENCABEZADO_AYUDA");
    const thead = comp.slice(comp.indexOf('<thead className="bg-neutro-suave'), comp.indexOf("</thead>", comp.indexOf('<thead className="bg-neutro-suave')));
    expect(thead.split("\n")[0]).not.toMatch(/\buppercase\b/);
    expect(thead).toContain('<Ayuda titulo="EAT vs resto" alineacion="heredada" className="hover:text-tinta" disparador="EAT vs resto">');
    expect(thead).not.toMatch(/\buppercase\b|tracking-wide/);
  });
});

// ─── R-16 · Ningún `<th>` con `title` ────────────────────────────────────────────────────────────────────────────────────────────────

const analizar = (nombre: string, texto: string) => ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function recorrer(nodo: ts.Node, visitar: (n: ts.Node) => void): void {
  visitar(nodo);
  ts.forEachChild(nodo, (h) => recorrer(h, visitar));
}

const tieneTitle = (attrs: ts.JsxAttributes) => attrs.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText() === "title");

/** Los `<th title=…>` y las propiedades `encabezado:` cuyo JSX literal lleva un `title=` (R-16). */
export function titlesEnEncabezados(archivo: string, texto: string): { linea: number; que: string }[] {
  const fuente = analizar(archivo, texto);
  const fuera: { linea: number; que: string }[] = [];
  const linea = (n: ts.Node) => fuente.getLineAndCharacterOfPosition(n.getStart(fuente)).line + 1;
  recorrer(fuente, (n) => {
    if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText(fuente) === "th" && tieneTitle(n.attributes)) {
      fuera.push({ linea: linea(n), que: "<th title>" });
    }
    if (ts.isPropertyAssignment(n) && n.name.getText(fuente) === "encabezado") {
      recorrer(n.initializer, (m) => {
        if (ts.isJsxAttribute(m) && m.name.getText(fuente) === "title") fuera.push({ linea: linea(m), que: "encabezado con title" });
      });
    }
  });
  return fuera;
}

function archivosTsx(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    const r = `${dir}/${n}`;
    return statSync(path.join(RAIZ, r)).isDirectory() ? archivosTsx(r) : n.endsWith(".tsx") ? [r] : [];
  });
}

describe("R-16 · ningún encabezado de tabla lleva `title`", () => {
  it("casos sintéticos: `<th title>` y `encabezado: <span title>` se detectan; un `title` fuera de un encabezado, un comentario o una `Ayuda` no", () => {
    expect(titlesEnEncabezados("a.tsx", `const x = <th className="a" title="Def.">Rótulo</th>;`)).toHaveLength(1);
    expect(titlesEnEncabezados("a.tsx", `const x = <th title={T} />;`)).toHaveLength(1);
    expect(titlesEnEncabezados("a.tsx", `const c = { clave: "a", encabezado: <span title={c.ayuda}>{c.titulo}</span> };`)).toHaveLength(1);
    expect(titlesEnEncabezados("a.tsx", `const c = { encabezado: <b><i title="x">y</i></b> };`)).toHaveLength(1);
    expect(titlesEnEncabezados("a.tsx", `const x = <td title="aviso">1</td>;`)).toHaveLength(0);
    expect(titlesEnEncabezados("a.tsx", `// <th title="x">\nconst x = <th><Ayuda titulo="Var." disparador="Var.">Def.</Ayuda></th>;`)).toHaveLength(0);
    expect(titlesEnEncabezados("a.tsx", `const c = { encabezado: <span className="text-tinta-suave">Posibles</span>, ayuda: AYUDA };`)).toHaveLength(0);
  });

  it("en todo `src`, ningún `<th>` con `title` ni `encabezado:` con un `title` en su JSX", () => {
    const fuera = archivosTsx("src").flatMap((a) => titlesEnEncabezados(a, leer(a)).map((h) => `${a}:${h.linea} (${h.que})`));
    expect(fuera).toEqual([]);
  });
});
