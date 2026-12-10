import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  destinoAlBajar,
  ESTADO_COMPARAR_VACIO,
  consultaComparar,
  leerEstadoComparar,
  migasComparar,
  leerFotosParaComparar,
  MAX_PAGINAS_FOTOS_COMPARAR,
  opcionesLados,
  ORDEN_COMPARAR_DEFECTO,
  ordenarFilasComparar,
  salidaDeErrorComparar,
  siguienteOrdenComparar,
  urlApiComparar,
  urlCambiosDesdeAprobado,
  urlComparar,
  urlCompararConViva,
  urlCompararDosFotos,
  TEXTO_LADO_DEL_ENLACE,
  type EstadoComparar,
} from "../src/app/(app)/planificacion/proyeccion/fotos/comparar/comparar-vista";
import { SelectoresComparar, SerieMeses, VistaComparacion } from "../src/app/(app)/planificacion/proyeccion/fotos/comparar/comparar-panel";
import { BarraDosFotos } from "../src/app/(app)/planificacion/proyeccion/fotos/fotos-panel";
import { CeldaPlanVivo, conPlanVivo, TablaNodos, textoDeltaVivo } from "../src/app/(app)/planificacion/seguimiento/tabla-nodos";
import { ORDEN_DEFECTO, type FilaNodo } from "../src/app/(app)/planificacion/seguimiento/vista";
import { EnlaceCambiosDesdeAprobado } from "../src/app/(app)/planificacion/aprobacion-direccion/tablero-panel";
import { cabeceraComparar, hojaComparar, nombreArchivoComparar, textoLado } from "../src/lib/proyeccion/comparar-excel";
import type { ComparacionApi, FilaComparacionApi, FotoApi, ListaFotosApi } from "../src/lib/proyeccion/tipos-viva";
import type { NodoSeguimientoApi, SeguimientoApi } from "../src/lib/seguimiento/tipos-api";

/**
 * 07k E2a · A5 (§12.5.5 a §12.5.8): la pantalla Comparar (estado en la URL, migas, bajar un nivel, orden con «Fuera del árbol de hoy» al final, tabla
 * con encabezado fijo y pie, `Ayuda` sin `title`), su Excel (R32: columnas de §12.5.6), las acciones de Fotos, la columna «Plan vivo» de Seguimiento
 * y el enlace de M14. Vitest en node: funciones puras y `renderToStaticMarkup`. Cifras sintéticas.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const nada = () => {};

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const FOTO = id(1);
const VIVA = id(2);
const ARCH = id(3);
const GEN = id(10);
const MUN = id(11);
const GML = id(12);
const doce = (v: number) => Array.from({ length: 12 }, () => v);

function fila(c: Partial<FilaComparacionApi> & Pick<FilaComparacionApi, "clave_nivel" | "nombre">): FilaComparacionApi {
  const total_a = c.total_a ?? 120;
  const total_b = c.total_b ?? 120;
  return {
    inactiva: false,
    total_a,
    total_b,
    delta_u: total_b - total_a,
    delta_pct: total_a === 0 ? null : (total_b / total_a - 1) * 100,
    meses_a: doce(total_a / 12),
    meses_b: doce(total_b / 12),
    solo_en: null,
    ...c,
  };
}

function comparacion(c: Partial<ComparacionApi> = {}): ComparacionApi {
  const filas = c.filas ?? [
    fila({ clave_nivel: GEN, nombre: "HOMBRE", total_a: 1200, total_b: 1320 }),
    fila({ clave_nivel: id(20), nombre: "MUJER", inactiva: true, total_a: 600, total_b: 540 }),
    fila({ clave_nivel: id(21), nombre: "NIÑO", total_a: 0, total_b: 240, solo_en: "b" }),
    fila({ clave_nivel: "fuera", nombre: "Fuera del árbol de hoy", total_a: 12, total_b: 0, solo_en: "a" }),
  ];
  return {
    a: { id: FOTO, nombre: "Foto de nov-26", tipo: "mensual", anio_en_curso: 2026, hasta_periodo: "2026-10", foto_tomada_at: "2026-12-03T15:00:00Z" },
    b: { id: VIVA, nombre: "Proyección 2026–2027", tipo: "viva", anio_en_curso: 2026, hasta_periodo: "2026-11", foto_tomada_at: null },
    anio: 2026,
    nivel: "genero",
    ruta: { genero: null, mundo: null, gml: null },
    filas,
    totales: { total_a: 1812, total_b: 2100, delta_u: 288, delta_pct: (2100 / 1812 - 1) * 100, meses_a: doce(151), meses_b: doce(175) },
    anios_comunes: [2026, 2027],
    ...c,
  };
}

const estado = (c: Partial<EstadoComparar> = {}): EstadoComparar => ({ ...ESTADO_COMPARAR_VACIO, ...c });

describe("Comparar · estado en la URL", () => {
  it("lee y escribe a, b, anio, nivel, filtros y solo_cambios en un orden fijo (ida y vuelta)", () => {
    const q = `a=${FOTO}&b=${VIVA}&anio=2027&nivel=fila&genero_id=${GEN}&mundo_id=${MUN}&gml_id=${GML}&solo_cambios=1`;
    const e = leerEstadoComparar(new URLSearchParams(q));
    expect(e).toEqual({ a: FOTO, b: VIVA, anio: 2027, nivel: "fila", genero_id: GEN, mundo_id: MUN, gml_id: GML, solo_cambios: true });
    expect(consultaComparar(e)).toBe(q);
    expect(urlApiComparar(e)).toBe(`/api/proyeccion/fotos/comparar?${q}`);
  });

  it("descarta lo inválido (queda el default del servidor) y `fila` sin línea baja a `gml`", () => {
    expect(leerEstadoComparar(new URLSearchParams("a=x&b=1,2&anio=27&nivel=marca&solo_cambios=si"))).toEqual(ESTADO_COMPARAR_VACIO);
    expect(leerEstadoComparar(new URLSearchParams("nivel=fila")).nivel).toBe("gml");
    expect(urlComparar()).toBe("/planificacion/proyeccion/fotos/comparar");
    expect(urlApiComparar(ESTADO_COMPARAR_VACIO)).toBe("/api/proyeccion/fotos/comparar");
  });
});

describe("Comparar · bajar un nivel y migas", () => {
  it("cada nivel baja al siguiente con su filtro; «Fuera del árbol de hoy» y el nivel `fila` no bajan", () => {
    const base = estado({ a: FOTO, solo_cambios: true });
    expect(destinoAlBajar(base, { clave_nivel: "total" })).toMatchObject({ nivel: "genero", a: FOTO, solo_cambios: true });
    expect(destinoAlBajar({ ...base, nivel: "genero" }, { clave_nivel: GEN })).toMatchObject({ nivel: "genero_mundo", genero_id: GEN });
    expect(destinoAlBajar({ ...base, nivel: "genero_mundo" }, { clave_nivel: `${GEN}.${MUN}` })).toMatchObject({ nivel: "gml", genero_id: GEN, mundo_id: MUN });
    expect(destinoAlBajar({ ...base, nivel: "gml", genero_id: GEN, mundo_id: MUN }, { clave_nivel: GML })).toMatchObject({ nivel: "fila", gml_id: GML, genero_id: GEN });
    expect(destinoAlBajar({ ...base, nivel: "fila", gml_id: GML }, { clave_nivel: "x" })).toBeNull();
    expect(destinoAlBajar({ ...base, nivel: "genero" }, { clave_nivel: "fuera" })).toBeNull();
  });

  it("migas Total › Géneros › género › mundo › línea con los nombres de la ruta; la última es la actual", () => {
    const ruta = { genero: { id: GEN, nombre: "HOMBRE" }, mundo: { id: MUN, nombre: "URBANO" }, gml: { id: GML, nombre: "POLOS" } };
    const m = migasComparar(estado({ nivel: "fila", gml_id: GML }), ruta);
    expect(m.map((x) => x.texto)).toEqual(["Total", "Géneros", "HOMBRE", "URBANO", "POLOS"]);
    expect(m[4].destino).toBeNull();
    expect(m[0].destino).toMatchObject({ nivel: "total", genero_id: null, gml_id: null });
    expect(m[3].destino).toMatchObject({ nivel: "gml", genero_id: GEN, mundo_id: MUN });
    expect(migasComparar(estado(), null).map((x) => [x.texto, x.destino])).toEqual([["Total", null]]);
    expect(migasComparar(estado({ nivel: "genero_mundo" }), { genero: null, mundo: null, gml: null }).map((x) => x.texto)).toEqual(["Total", "Géneros", "Género × mundo"]);
  });
});

describe("Comparar · orden de la tabla", () => {
  const filas = comparacion().filas;

  it("por defecto |Δ u| de mayor a menor, con «Fuera del árbol de hoy» al final", () => {
    expect(ordenarFilasComparar(filas, ORDEN_COMPARAR_DEFECTO).map((f) => f.nombre)).toEqual(["NIÑO", "HOMBRE", "MUJER", "Fuera del árbol de hoy"]);
  });

  it("Δ %: los vacíos (A = 0) al final en los dos sentidos; «Fuera» sigue al final", () => {
    const asc = ordenarFilasComparar(filas, { clave: "delta_pct", dir: "asc" }).map((f) => f.nombre);
    const desc = ordenarFilasComparar(filas, { clave: "delta_pct", dir: "desc" }).map((f) => f.nombre);
    expect(asc).toEqual(["MUJER", "HOMBRE", "NIÑO", "Fuera del árbol de hoy"]);
    expect(desc).toEqual(["HOMBRE", "MUJER", "NIÑO", "Fuera del árbol de hoy"]);
  });

  it("la misma columna invierte; el nombre empieza de la A a la Z; no muta el arreglo", () => {
    expect(siguienteOrdenComparar(ORDEN_COMPARAR_DEFECTO, "delta_u")).toEqual({ clave: "delta_u", dir: "asc" });
    expect(siguienteOrdenComparar(ORDEN_COMPARAR_DEFECTO, "nombre")).toEqual({ clave: "nombre", dir: "asc" });
    const copia = [...filas];
    ordenarFilasComparar(filas, { clave: "nombre", dir: "asc" });
    expect(filas).toEqual(copia);
  });
});

describe("Comparar · selectores, errores y enlaces", () => {
  it("opciones: la viva, las fotos y el archivo, más los lados que no estaban en la lista", () => {
    const o = opcionesLados({
      viva: { id: VIVA, anio_en_curso: 2026, anio_siguiente: 2027 },
      fotos: [{ id: FOTO, nombre: "Foto de nov-26", motivo_db: "mensual", foto_tomada_at: "2026-12-03T15:00:00Z" }],
      archivadas: [{ id: ARCH, nombre: "Cierre 2025", estado: "cerrada", anio_en_curso: 2025, anio_siguiente: 2026 }],
      lados: [comparacion().a, { ...comparacion().a, id: id(9), nombre: "Foto vieja", tipo: "manual" }],
    });
    expect(o.map((x) => [x.grupo, x.texto])).toEqual([
      ["viva", "Proyección viva 2026–2027"],
      ["fotos", "Foto de nov-26 · Mensual · 3-dic"],
      ["fotos", "Foto vieja"],
      ["archivo", "Cierre 2025 · cerrada · 2025–2026"],
    ]);
  });

  it("QA E2a H5: un id de la URL que no está en lo leído (ni llegó la comparación) sigue en el selector; si llegó, con su nombre", () => {
    const base = { viva: { id: VIVA, anio_en_curso: 2026, anio_siguiente: 2027 }, fotos: [], archivadas: [] };
    const sinComparacion = opcionesLados({ ...base, lados: [], pedidos: [id(9), VIVA] });
    expect(sinComparacion.map((x) => [x.id, x.grupo, x.texto])).toEqual([
      [VIVA, "viva", "Proyección viva 2026–2027"],
      [id(9), "fotos", TEXTO_LADO_DEL_ENLACE],
    ]);
    const conComparacion = opcionesLados({ ...base, lados: [{ ...comparacion().a, id: id(9), nombre: "Foto vieja", tipo: "manual" }], pedidos: [id(9), null] });
    expect(conComparacion.filter((x) => x.id === id(9)).map((x) => x.texto)).toEqual(["Foto vieja"]);
    const h = html(createElement(SelectoresComparar, { estado: estado({ a: id(9), b: VIVA }), comparacion: null, opciones: sinComparacion, onCambiar: nada }));
    expect(h).toContain(`<option value="${id(9)}" selected="">${TEXTO_LADO_DEL_ENLACE}</option>`);
  });

  it("QA E2a H5: los selectores leen todas las páginas de fotos siguiendo `siguiente`, hasta el tope", async () => {
    const foto = (n: number) => ({ id: id(100 + n), nombre: `Foto ${n}` }) as unknown as FotoApi;
    const pedidas: string[] = [];
    const leer = (paginas: number) => async (url: string): Promise<ListaFotosApi> => {
      pedidas.push(url);
      const n = pedidas.length;
      return { fotos: [foto(n)], archivadas: n === 1 ? ([{ id: ARCH }] as unknown as ListaFotosApi["archivadas"]) : [], siguiente: n < paginas ? `c|${n}` : null };
    };
    const tres = await leerFotosParaComparar(leer(3));
    expect(pedidas).toEqual(["/api/proyeccion/fotos", "/api/proyeccion/fotos?cursor=c%7C1", "/api/proyeccion/fotos?cursor=c%7C2"]);
    expect(tres.fotos.map((f) => f.nombre)).toEqual(["Foto 1", "Foto 2", "Foto 3"]);
    expect(tres.archivadas).toHaveLength(1);
    expect(tres.siguiente).toBeNull();
    pedidas.length = 0;
    const tope = await leerFotosParaComparar(leer(50));
    expect(pedidas).toHaveLength(MAX_PAGINAS_FOTOS_COMPARAR);
    expect(tope.fotos).toHaveLength(MAX_PAGINAS_FOTOS_COMPARAR);
    expect(tope.siguiente).toBe(`c|${MAX_PAGINAS_FOTOS_COMPARAR}`);
  });

  it("salidas del error: año por defecto con anio_no_comun, comparación por defecto con un 404 de un lado elegido, nada con sin_viva/sin_fotos", () => {
    expect(salidaDeErrorComparar("anio_no_comun", estado({ anio: 2028, a: FOTO }))?.destino).toMatchObject({ anio: null, a: FOTO });
    expect(salidaDeErrorComparar(null, estado({ a: FOTO }))?.destino).toEqual(ESTADO_COMPARAR_VACIO);
    expect(salidaDeErrorComparar("en_preparacion", estado({ b: VIVA }))?.texto).toBe("Volver a la comparación por defecto");
    expect(salidaDeErrorComparar("sin_fotos", estado())).toBeNull();
    expect(salidaDeErrorComparar("sin_viva", estado({ a: FOTO }))).toBeNull();
    expect(salidaDeErrorComparar(null, estado())).toBeNull();
  });

  it("Fotos: «Comparar con la viva» solo con viva y año en común; «Comparar dos fotos» con exactamente dos y A = la más vieja", () => {
    const viva = { id: VIVA, anio_en_curso: 2026 };
    expect(urlCompararConViva({ id: FOTO, anio_en_curso: 2026 }, viva)).toBe(`/planificacion/proyeccion/fotos/comparar?a=${FOTO}&b=${VIVA}`);
    expect(urlCompararConViva({ id: ARCH, anio_en_curso: 2025 }, viva)).toBe(`/planificacion/proyeccion/fotos/comparar?a=${ARCH}&b=${VIVA}`);
    expect(urlCompararConViva({ id: ARCH, anio_en_curso: 2024 }, viva)).toBeNull();
    expect(urlCompararConViva({ id: FOTO, anio_en_curso: 2026 }, null)).toBeNull();
    const nueva = { id: id(5), foto_tomada_at: "2026-12-05T10:00:00Z" };
    const vieja = { id: id(6), foto_tomada_at: "2026-11-02T10:00:00Z" };
    expect(urlCompararDosFotos([nueva, vieja])).toBe(`/planificacion/proyeccion/fotos/comparar?a=${vieja.id}&b=${nueva.id}`);
    expect(urlCompararDosFotos([nueva])).toBeNull();
    expect(urlCompararDosFotos([nueva, vieja, { id: id(7), foto_tomada_at: "2026-10-01" }])).toBeNull();
  });

  it("M14: el enlace solo si la comparada es la foto de la última aprobación (A = esa foto, B por defecto = la viva)", () => {
    expect(urlCambiosDesdeAprobado({ id: FOTO, motivo: "aprobada", foto_motivo: "aprobacion" })).toBe(`/planificacion/proyeccion/fotos/comparar?a=${FOTO}`);
    expect(urlCambiosDesdeAprobado({ id: FOTO, motivo: "elegida", foto_motivo: "aprobacion" })).toBeNull();
    expect(urlCambiosDesdeAprobado({ id: ARCH, motivo: "aprobada", foto_motivo: null })).toBeNull();
    expect(urlCambiosDesdeAprobado(null)).toBeNull();
    const h = html(createElement(EnlaceCambiosDesdeAprobado, { tablero: { comparada: { id: FOTO, motivo: "aprobada", foto_motivo: "aprobacion" } as never } }));
    expect(h).toContain("Ver qué cambió desde lo aprobado");
    expect(h).toContain(`href="/planificacion/proyeccion/fotos/comparar?a=${FOTO}"`);
    expect(html(createElement(EnlaceCambiosDesdeAprobado, { tablero: { comparada: null } }))).toBe("");
  });
});

describe("R32 · Excel de Comparar (§12.5.6)", () => {
  it("una hoja con nombre, solo en, A, B, Δ u, Δ % y los 24 meses; fila TOTAL y qué se comparó", () => {
    const c = comparacion({ ruta: { genero: { id: GEN, nombre: "HOMBRE" }, mundo: null, gml: null } });
    const filas = ordenarFilasComparar(c.filas, ORDEN_COMPARAR_DEFECTO);
    const h = hojaComparar(c, filas, true);
    expect(cabeceraComparar(2026)).toHaveLength(30);
    expect(h[0].slice(0, 7)).toEqual(["NOMBRE", "SOLO EN", "A", "B", "Δ U", "Δ %", "A 2026-01"]);
    expect(h[0][17]).toBe("A 2026-12");
    expect(h[0][18]).toBe("B 2026-01");
    expect(h[0][29]).toBe("B 2026-12");
    expect(h.slice(1, 5).map((f) => f[0])).toEqual(["NIÑO", "HOMBRE", "MUJER (inactiva)", "Fuera del árbol de hoy"]);
    expect(h[1].slice(1, 6)).toEqual(["B", 0, 240, 240, null]);
    expect(h[2][5]).toBe(10);
    expect(h[5].slice(0, 6)).toEqual(["TOTAL", null, 1812, 2100, 288, 15.9]);
    expect(h[5]).toHaveLength(30);
    const contexto = Object.fromEntries(h.slice(7).map((f) => [f[0], f[1]]));
    expect(contexto).toMatchObject({ A: "Foto de nov-26 (Mensual, 3-dic)", B: "Proyección 2026–2027 (viva)", AÑO: 2026, NIVEL: "Género", GÉNERO: "HOMBRE", "SOLO LO QUE CAMBIÓ": "Sí" });
    expect(nombreArchivoComparar({ anio: 2026, nivel: "genero_mundo" })).toBe("comparar-2026-genero-mundo.xlsx");
    expect(textoLado({ nombre: "Cierre 2025", tipo: "archivo", foto_tomada_at: null })).toBe("Cierre 2025 (archivo anterior)");
  });
});

describe("Comparar · pantalla (render)", () => {
  const c = comparacion();
  const filas = ordenarFilasComparar(c.filas, ORDEN_COMPARAR_DEFECTO);
  const props = {
    comparacion: c,
    estado: estado({ nivel: "genero" as const }),
    filas,
    orden: ORDEN_COMPARAR_DEFECTO,
    claveElegida: null,
    actualizando: false,
    descargando: false,
    onOrdenar: nada,
    onNavegar: nada,
    onElegir: nada,
    onExcel: nada,
  };
  const h = html(createElement(VistaComparacion, props));

  it("encabezado A · B, migas con la actual marcada, interruptor y Excel", () => {
    expect(h).toContain("Foto de nov-26 (Mensual, 3-dic)");
    expect(h).toContain("Proyección 2026–2027 (viva)");
    expect(h).toMatch(/<span aria-current="page"[^>]*>Géneros<\/span>/);
    expect(h).toContain('role="switch"');
    expect(h).toContain("Solo lo que cambió");
    expect(h).toContain("Descargar Excel");
  });

  it("UX 5: tabla con encabezado fijo y nombre, pie con el total, Ayuda (sin title en las definiciones)", () => {
    expect(h).toContain('aria-label="Comparación de A frente a B, 2026, por género (desplazable)"');
    expect(h).toContain("<tfoot");
    expect(h).toContain("2,100");
    expect(h).toContain("+288");
    expect(h).toContain('aria-label="Qué es: Δ u"');
    expect(h).toContain('aria-label="Qué es: Fuera del árbol de hoy"');
    expect(h).not.toMatch(/title="(?!Ordenar por)/);
  });

  it("filas: «(inactiva)», «solo en B», Δ % vacío con A = 0, la fila baja de nivel con su botón y «Fuera» no", () => {
    expect(h).toContain("(inactiva)");
    expect(h).toContain("solo en B");
    expect(h).toContain("—");
    expect(h).toMatch(/<button type="button" class="[^"]*">HOMBRE<span class="sr-only">, ver por mundo<\/span><\/button>/);
    expect(h).not.toMatch(/<button[^>]*>Fuera del árbol de hoy/);
    const cuerpo = h.slice(h.indexOf("<tbody"), h.indexOf("</tbody>"));
    expect(cuerpo.indexOf("NIÑO")).toBeLessThan(cuerpo.indexOf("HOMBRE"));
    expect(cuerpo.indexOf("HOMBRE")).toBeLessThan(cuerpo.indexOf("Fuera del árbol de hoy"));
  });

  it("actualizando: las filas no bajan (lo que se ve es de la consulta anterior) y se anuncia", () => {
    const a = html(createElement(VistaComparacion, { ...props, actualizando: true }));
    expect(a).not.toMatch(/>HOMBRE<span class="sr-only">/);
    expect(a).toContain("Actualizando…");
    expect(a).toContain('aria-busy="true"');
  });

  it("serie de meses: del total por defecto y de la fila elegida, con gráfico y tabla de doce meses", () => {
    expect(h).toContain("Mes a mes · Total");
    const elegida = c.filas[1];
    const s = html(createElement(SerieMeses, { comparacion: c, fila: elegida }));
    expect(s).toContain("Mes a mes · MUJER (inactiva)");
    expect(s).toContain("Diciembre");
    expect(s).toContain("A · Foto de nov-26");
    expect(html(createElement(VistaComparacion, { ...props, claveElegida: elegida.clave_nivel }))).toContain('aria-current="true"');
  });

  it("selectores de A, B y año: los comunes; con un solo año, deshabilitado", () => {
    const opciones = [
      { id: VIVA, texto: "Proyección viva 2026–2027", grupo: "viva" as const },
      { id: FOTO, texto: "Foto de nov-26", grupo: "fotos" as const },
    ];
    const s = html(createElement(SelectoresComparar, { estado: estado(), comparacion: c, opciones, onCambiar: nada }));
    expect(s).toContain('<optgroup label="Proyección viva">');
    expect(s).toContain('<option value="2027">2027</option>');
    const uno = html(createElement(SelectoresComparar, { estado: estado(), comparacion: { ...c, anios_comunes: [2026] }, opciones, onCambiar: nada }));
    expect(uno).toMatch(/<select[^>]*disabled/);
  });
});

describe("Fotos · «Comparar dos fotos»", () => {
  it("deshabilitado sin exactamente dos; con dos, un enlace a Comparar", () => {
    expect(html(createElement(BarraDosFotos, { marcadas: [], url: null, onLimpiar: nada }))).toMatch(/<button[^>]*disabled[^>]*>Comparar dos fotos/);
    const dos = html(createElement(BarraDosFotos, { marcadas: [{ id: FOTO }, { id: ARCH }], url: "/x", onLimpiar: nada }));
    expect(dos).toContain('href="/x"');
    expect(dos).toContain("2 fotos marcadas.");
    expect(html(createElement(BarraDosFotos, { marcadas: [{ id: FOTO }, { id: ARCH }, { id: VIVA }], url: null, onLimpiar: nada }))).toContain("deja solo dos");
  });
});

describe("Seguimiento · columna «Plan vivo» (§12.5.7)", () => {
  const nodo = (c: Partial<NodoSeguimientoApi> = {}): NodoSeguimientoApi =>
    ({
      ambito: "total",
      clave: "total",
      nombre: "Total",
      padre: null,
      genero_id: null,
      mundo_id: null,
      gml_id: null,
      diagnostico: "en_linea",
      semaforo: "verde",
      alerta: false,
      bajo_minimo_u: false,
      por_segmento: [],
      revision: null,
      plan_anual: 10000,
      anual_vigente: 10000,
      descuadre_u: 0,
      plan_vivo: 10120,
      delta_vivo_u: 120,
      ...c,
    }) as NodoSeguimientoApi;
  const seg = (nodos: NodoSeguimientoApi[], esViva = false): SeguimientoApi =>
    ({ referencia: { es_viva: esViva }, nodos, parametros: { min_desvio_u_gml: 150 } }) as unknown as SeguimientoApi;
  const filas = (nodos: NodoSeguimientoApi[]): FilaNodo[] => nodos.map((n) => ({ nodo: n, nivel: 0, tieneHijos: false, abierto: false, contexto: false }));
  const tabla = (s: SeguimientoApi) =>
    html(
      createElement(TablaNodos, {
        filas: filas(s.nodos),
        seguimiento: s,
        columnasSegmento: [],
        conRevision: false,
        orden: ORDEN_DEFECTO,
        onOrdenar: nada,
        onAlternar: nada,
        onDetalle: nada,
        onRevisar: nada,
        gmlAbierto: null,
        cargando: false,
        vacio: "",
      })
    );

  it("aparece a la derecha de «Plan anual» con la cifra y el Δ; su rótulo es una Ayuda, sin title", () => {
    const h = tabla(seg([nodo()]));
    expect(h).toContain("Plan vivo");
    expect(h.indexOf("Plan anual")).toBeLessThan(h.indexOf("Plan vivo"));
    expect(h.indexOf("Plan vivo")).toBeLessThan(h.indexOf("Cierre estimado"));
    expect(h).toContain("10,120");
    expect(h).toContain("+120 desde la referencia");
    expect(h).toContain("Lo que dice hoy la proyección viva para el año");
    expect(h).not.toMatch(/title="Lo que dice/);
  });

  it("QA E2a H1: el rótulo se ve como los demás encabezados y sigue siendo el botón de la Ayuda; la ventanita parte el texto (`whitespace-normal`)", () => {
    const h = tabla(seg([nodo()]));
    const boton = h.match(/<button[^>]*aria-controls="[^"]*"[^>]*>(?:(?!<\/button>).)*Plan vivo(?:(?!<\/button>).)*<\/button>/)?.[0] ?? "";
    expect(boton).not.toBe("");
    const clases = boton.match(/class="([^"]*)"/)?.[1].split(" ") ?? [];
    // UX 7 (§3.4.2, pregunta 11): `ayuda` de la columna; hereda la alineación del `th` (a la derecha) y gana el subrayado punteado.
    for (const c of ["uppercase", "tracking-wide", "[text-align:inherit]", "underline", "decoration-dotted", "cursor-help"]) expect(clases, c).toContain(c);
    expect(clases).not.toContain("text-left");
    expect(boton).not.toMatch(/aria-label=/);
    const recuadro = h.slice(h.indexOf(boton) + boton.length).match(/^<div [^>]*popover="auto"[^>]*>/)?.[0] ?? "";
    expect(recuadro).not.toBe("");
    const clasesRecuadro = recuadro.match(/class="([^"]*)"/)?.[1].split(" ") ?? [];
    for (const c of ["whitespace-normal", "wrap-break-word", "font-sans", "normal-nums", "max-w-[min(20rem,calc(100vw-1rem))]"]) expect(clasesRecuadro, c).toContain(c);
  });

  it("no aparece con la referencia viva ni cuando ningún nodo la tiene (viva de otro año o sin viva)", () => {
    expect(conPlanVivo(seg([nodo()], true))).toBe(false);
    expect(conPlanVivo(seg([nodo({ plan_vivo: null, delta_vivo_u: null })]))).toBe(false);
    expect(conPlanVivo(seg([nodo()]))).toBe(true);
    expect(tabla(seg([nodo()], true))).not.toContain("Plan vivo");
  });

  it("la celda: «—» sin cifra; «sin cambio» con Δ 0", () => {
    expect(html(createElement(CeldaPlanVivo, { planVivo: null, deltaVivo: null }))).toContain("—");
    expect(textoDeltaVivo(0.4)).toBe("sin cambio desde la referencia");
    expect(textoDeltaVivo(-35)).toBe("−35 desde la referencia");
  });
});

describe("estático: A5", () => {
  const raiz = path.resolve(__dirname, "..");
  const fuente = (f: string) => readFileSync(path.join(raiz, f), "utf8");
  const NUEVOS = [
    "src/app/(app)/planificacion/proyeccion/fotos/comparar/page.tsx",
    "src/app/(app)/planificacion/proyeccion/fotos/comparar/comparar-panel.tsx",
    "src/app/(app)/planificacion/proyeccion/fotos/comparar/comparar-vista.ts",
    "src/lib/proyeccion/comparar-excel.ts",
  ];

  it("sin confirm/prompt, Supabase, fetch directo ni title=", () => {
    for (const f of NUEVOS) {
      const t = fuente(f);
      expect(t, f).not.toMatch(/(^|[^.\w])(confirm|prompt)\(/m);
      expect(t, f).not.toMatch(/@supabase|\bfetch\(/);
      expect(t, f).not.toMatch(/\btitle=/);
    }
  });

  it("la página es del mismo rol que Proyección (sin item de menú propio) y el panel lee por /api", () => {
    const pagina = fuente("src/app/(app)/planificacion/proyeccion/fotos/comparar/page.tsx");
    expect(pagina).toContain("perfilActual()");
    expect(pagina).toContain('puedeEditarMaestros(r.rol)) redirect("/")');
    expect(pagina).toContain("<Suspense");
    const panel = fuente("src/app/(app)/planificacion/proyeccion/fotos/comparar/comparar-panel.tsx");
    expect(panel.startsWith('"use client"')).toBe(true);
    expect(panel).toContain("encabezadoFijo");
    expect(fuente("src/lib/nav.ts")).not.toContain("/fotos/comparar");
  });

  it("Fotos ya no dice «Comparar es de E2»", () => {
    expect(fuente("src/app/(app)/planificacion/proyeccion/fotos/fotos-panel.tsx")).not.toContain("Comparar es de E2");
  });
});
