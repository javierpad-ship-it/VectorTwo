import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { compraApiC12, comprasApiEjemplo } from "./compras.fixture";
import { BarraFiltrosCompras } from "../src/components/compras/barra-filtros-compras";
import { ListaCompras } from "../src/components/compras/lista-compras";
import { vistaTabla } from "./registro.soporte";
import {
  alternarMasColumnas,
  CLAVES_ORDEN_COMPRAS,
  comprasVisibles,
  consultaCompras,
  comprasParaChips,
  filtrarPorEtapas,
  filtrosCompras,
  hayFiltrosCompras,
  leerOrdenCompras,
  leerParametrosCompras,
  mostrarMasColumnas,
  ordenarCompras,
  PARAMETROS_COMPRAS_VACIOS,
  siguienteOrdenCompras,
  type OrdenCompras,
} from "../src/components/compras/vista-compras";
import { conteosGrupoEtapa, normalizarEtapas, opcionesEtapa, rotuloCompra } from "../src/components/compras/vista-etapas";
import { ETIQUETA_ETAPA } from "../src/lib/compras/etapas";
import { ETAPAS_COMPRA, ESTADOS_COMPRA, type EtapaCompra } from "../src/lib/compras/tipos";
import { type CompraApi } from "../src/lib/compras/tipos-api";
import { urlCompras } from "../src/lib/compras/use-compras";

/**
 * Lista de compras (`/compras/registro`): orden por columna (en el navegador; la API no pagina), filtro de etapa de selección múltiple, chips de etapa (08h) y
 * columnas ocultas con «Más columnas». Todo en funciones puras de `vista-compras.ts`; el render solo comprueba lo que ve la persona.
 */

const lector = (q: string) => {
  const p = new URLSearchParams(q);
  return (k: string) => p.get(k);
};
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};

/** Una compra con solo lo que importa para ordenar; el resto sale de la C-000012 del fixture. */
function compra(numero: string, extra: Partial<CompraApi> = {}, totales: Partial<CompraApi["totales"]> = {}): CompraApi {
  const base = compraApiC12();
  return { ...base, id: `id-${numero}`, numero, ...extra, totales: { ...base.totales, ...totales } };
}
const numeros = (cs: readonly CompraApi[]) => cs.map((c) => c.numero);
const asc = (clave: OrdenCompras["clave"]): OrdenCompras => ({ clave, dir: "asc" });
const desc = (clave: OrdenCompras["clave"]): OrdenCompras => ({ clave, dir: "desc" });

describe("Compras: orden por columna", () => {
  it("primer clic ordena de menor a mayor y el segundo de mayor a menor; otra columna vuelve a empezar de menor a mayor", () => {
    const uno = siguienteOrdenCompras(null, "costo");
    expect(uno).toEqual({ clave: "costo", dir: "asc" });
    const dos = siguienteOrdenCompras(uno, "costo");
    expect(dos).toEqual({ clave: "costo", dir: "desc" });
    expect(siguienteOrdenCompras(dos, "costo")).toEqual({ clave: "costo", dir: "asc" });
    expect(siguienteOrdenCompras(dos, "fecha")).toEqual({ clave: "fecha", dir: "asc" });
  });

  it("el orden vive en la URL (`orden` y `dir`, solo si es descendente) y un valor desconocido se ignora", () => {
    const p = { ...PARAMETROS_COMPRAS_VACIOS, orden: desc("costo") };
    expect(consultaCompras(p)).toBe("orden=costo&dir=desc");
    expect(leerParametrosCompras(lector(consultaCompras(p)))).toEqual(p);
    expect(consultaCompras({ ...PARAMETROS_COMPRAS_VACIOS, orden: asc("numero") })).toBe("orden=numero");
    expect(leerOrdenCompras("numero", null)).toEqual(asc("numero"));
    expect(leerOrdenCompras("numero", "cualquiera")).toEqual(asc("numero"));
    expect(leerOrdenCompras("embarques", "desc")).toBeNull();
    expect(leerOrdenCompras(null, "desc")).toBeNull();
    // El orden no es un filtro: no enciende «Quitar filtros» ni viaja al servidor.
    expect(hayFiltrosCompras(p)).toBe(false);
    expect(urlCompras(filtrosCompras(p))).toBe("/api/compras");
  });

  it("sin orden, la lista queda como la devuelve la API", () => {
    const cs = [compra("C-3"), compra("C-1"), compra("C-2")];
    expect(numeros(ordenarCompras(cs, null))).toEqual(["C-3", "C-1", "C-2"]);
  });

  it("número, fecha, proveedor, origen, líneas, unidades y recibidas ordenan en los dos sentidos", () => {
    const a = compra("C-000002", { fecha_compra: "2026-10-01", proveedor: { id: "p", nombre: "Álamo", es_intercompany: false, contacto_compras: true }, origen: "comprador" }, { unidades: 300, recibidas: 0 });
    const b = compra("C-000010", { fecha_compra: "2026-09-15", proveedor: { id: "q", nombre: "beta", es_intercompany: false, contacto_compras: true }, origen: "carga_inicial" }, { unidades: 100, recibidas: 50 });
    const c = compra("C-000001", { fecha_compra: "2026-11-20", proveedor: { id: "r", nombre: "Cóndor", es_intercompany: false, contacto_compras: true }, origen: "intercompany_cd", lineas: [] }, { unidades: 200, recibidas: 10 });
    const cs = [a, b, c];
    expect(numeros(ordenarCompras(cs, asc("numero")))).toEqual(["C-000001", "C-000002", "C-000010"]);
    expect(numeros(ordenarCompras(cs, desc("numero")))).toEqual(["C-000010", "C-000002", "C-000001"]);
    expect(numeros(ordenarCompras(cs, asc("fecha")))).toEqual(["C-000010", "C-000002", "C-000001"]);
    // Sin distinguir mayúsculas ni acentos.
    expect(numeros(ordenarCompras(cs, asc("proveedor")))).toEqual(["C-000002", "C-000010", "C-000001"]);
    // Por el texto que se ve: «Carga inicial», «CD intercompany», «Comprador».
    expect(numeros(ordenarCompras(cs, asc("origen")))).toEqual(["C-000010", "C-000001", "C-000002"]);
    expect(numeros(ordenarCompras(cs, asc("lineas")))[0]).toBe("C-000001");
    expect(numeros(ordenarCompras(cs, asc("unidades")))).toEqual(["C-000010", "C-000001", "C-000002"]);
    expect(numeros(ordenarCompras(cs, desc("recibidas")))).toEqual(["C-000010", "C-000001", "C-000002"]);
  });

  it("un número sin ceros a la izquierda se ordena como número, no como texto", () => {
    expect(numeros(ordenarCompras([compra("C-10"), compra("C-9"), compra("C-100")], asc("numero")))).toEqual(["C-9", "C-10", "C-100"]);
  });

  it("los nulos van siempre al final (viaje, entregas, último cambio, costo), en los dos sentidos", () => {
    const sinViaje = compra("C-1", { viaje: null, llegadas: null, modificada_por: null }, { costo: null });
    const v1 = compra("C-2", { viaje: { id: "v1", codigo: "261001", nombre: "Feria", estado: "abierto" } as CompraApi["viaje"], llegadas: { desde: "2026-12", hasta: "2027-02", entregas: 2 }, modificada_por: { nombre: "Ana", at: "2026-11-01T10:00:00Z" } }, { costo: 10 });
    const v2 = compra("C-3", { viaje: { id: "v2", codigo: "261101", nombre: "Otra", estado: "abierto" } as CompraApi["viaje"], llegadas: { desde: "2026-11", hasta: "2026-11", entregas: 1 }, modificada_por: { nombre: "Luis", at: "2026-11-05T10:00:00Z" } }, { costo: 20 });
    const cs = [sinViaje, v2, v1];
    for (const clave of ["viaje", "entregas", "cambio", "costo"] as const) {
      expect(numeros(ordenarCompras(cs, asc(clave))).at(-1), `${clave} asc`).toBe("C-1");
      expect(numeros(ordenarCompras(cs, desc(clave))).at(-1), `${clave} desc`).toBe("C-1");
    }
    expect(numeros(ordenarCompras(cs, asc("viaje")))).toEqual(["C-2", "C-3", "C-1"]);
    // Entregas: por la primera entrega (`llegadas.desde`), no por la última.
    expect(numeros(ordenarCompras(cs, asc("entregas")))).toEqual(["C-3", "C-2", "C-1"]);
    expect(numeros(ordenarCompras(cs, desc("cambio")))).toEqual(["C-3", "C-2", "C-1"]);
  });

  it("estado: en el orden del ciclo de vida del catálogo, no alfabético", () => {
    const cs = [compra("C-1", { estado: "cancelada" }), compra("C-2", { estado: "recibida" }), compra("C-3", { estado: "borrador" }), compra("C-4", { estado: "confirmada" })];
    expect(ordenarCompras(cs, asc("estado")).map((c) => c.estado)).toEqual([...ESTADOS_COMPRA]);
    expect(ordenarCompras(cs, desc("estado")).map((c) => c.estado)).toEqual([...ESTADOS_COMPRA].reverse());
  });

  it("costo: soles primero y dólares después (sin mezclar monedas), y dentro de cada moneda por el monto", () => {
    const cs = [
      compra("C-1", { moneda: "USD" }, { costo: 500 }),
      compra("C-2", { moneda: "PEN" }, { costo: 9000 }),
      compra("C-3", { moneda: "USD" }, { costo: 100 }),
      compra("C-4", { moneda: "PEN" }, { costo: 50 }),
      compra("C-5", { moneda: "USD" }, { costo: null }),
    ];
    expect(numeros(ordenarCompras(cs, asc("costo")))).toEqual(["C-4", "C-2", "C-3", "C-1", "C-5"]);
    expect(numeros(ordenarCompras(cs, desc("costo")))).toEqual(["C-2", "C-4", "C-1", "C-3", "C-5"]);
  });

  it("empate: por número de compra de menor a mayor, en los dos sentidos (orden estable)", () => {
    const cs = [compra("C-3", {}, { unidades: 10 }), compra("C-1", {}, { unidades: 10 }), compra("C-2", {}, { unidades: 5 })];
    expect(numeros(ordenarCompras(cs, asc("unidades")))).toEqual(["C-2", "C-1", "C-3"]);
    expect(numeros(ordenarCompras(cs, desc("unidades")))).toEqual(["C-1", "C-3", "C-2"]);
    const nulos = [compra("C-9", { viaje: null }), compra("C-4", { viaje: null })];
    expect(numeros(ordenarCompras(nulos, desc("viaje")))).toEqual(["C-4", "C-9"]);
  });

  it("todas las claves de orden son columnas ordenables de la lista", () => {
    // UX 5 · T8: la tabla y las tarjetas van las dos en el HTML; se cuenta dentro de la tabla.
    const h = vistaTabla(html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#", orden: null, onOrdenar: noop, masColumnas: true })));
    const botones = h.match(/title="Ordenar por [^"]+"/g) ?? [];
    expect(botones).toHaveLength(CLAVES_ORDEN_COMPRAS.length);
    for (const t of ["compra", "fecha", "proveedor", "viaje", "origen", "líneas", "unidades", "costo", "entregas", "recibidas", "estado", "último cambio"]) expect(h, t).toMatch(new RegExp(`title="Ordenar por ${t}"`, "i"));
  });

  it("la columna ordenada lleva aria-sort y su flecha", () => {
    const h = vistaTabla(html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#", orden: desc("costo"), onOrdenar: noop })));
    expect(h).toMatch(/aria-sort="descending"[^>]*>(?:(?!<\/th>)[\s\S])*Costo/);
    expect(h).toContain("▼");
  });
});

describe("Compras: filtro de etapa (08h §4.1)", () => {
  it("las opciones salen del catálogo de etapas, con sus rótulos y en su orden", () => {
    expect(opcionesEtapa()).toEqual(ETAPAS_COMPRA.map((e) => ({ id: e, nombre: ETIQUETA_ETAPA[e] })));
  });

  it("varias etapas viven en la URL separadas por coma, en el orden del catálogo y sin repetir; el chip y «Sin aprobación» también", () => {
    const p = leerParametrosCompras(lector("etapa=aprobacion_sa,negociacion,aprobacion_sa,otra&grupo=antes_oc&sin_aprobacion=1"));
    expect(p.etapas).toEqual(["negociacion", "aprobacion_sa"]);
    expect(p.grupo).toBe("antes_oc");
    expect(p.sinAprobacion).toBe(true);
    expect(consultaCompras(p)).toBe("etapa=negociacion%2Caprobacion_sa&grupo=antes_oc&sin_aprobacion=1");
    expect(leerParametrosCompras(lector(consultaCompras(p)))).toEqual(p);
    expect(leerParametrosCompras(lector("etapa=")).etapas).toEqual([]);
    expect(leerParametrosCompras(lector("grupo=otro")).grupo).toBeNull();
    expect(normalizarEtapas(["desestimada", "x", "negociacion"])).toEqual(["negociacion", "desestimada"]);
    expect(hayFiltrosCompras(p)).toBe(true);
    expect(hayFiltrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, grupo: "cerradas" })).toBe(true);
    expect(hayFiltrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, sinAprobacion: true })).toBe(true);
  });

  it("el viejo `?estado=` se lee como su chip: borrador = «Antes de la OC»", () => {
    expect(leerParametrosCompras(lector("estado=borrador")).grupo).toBe("antes_oc");
    expect(leerParametrosCompras(lector("estado=confirmada")).grupo).toBe("oc_emitida");
    expect(leerParametrosCompras(lector("estado=recibida")).grupo).toBe("recibidas");
    expect(leerParametrosCompras(lector("estado=cancelada")).grupo).toBe("cerradas");
    expect(leerParametrosCompras(lector("estado=borrador,confirmada")).grupo).toBeNull();
    // `grupo` manda sobre el viejo `estado`.
    expect(leerParametrosCompras(lector("estado=borrador&grupo=cerradas")).grupo).toBe("cerradas");
  });

  it("la etapa, el chip y «Sin aprobación» se filtran en el navegador: no viajan al servidor", () => {
    const f = filtrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, etapas: ["negociacion"], grupo: "antes_oc", sinAprobacion: true });
    expect(f).not.toHaveProperty("estado");
    expect(urlCompras(f)).not.toMatch(/etapa|grupo|sin_aprobacion|estado/);
    const cs = [
      compra("C-1", { estado: "borrador", etapa: "negociacion" }),
      compra("C-2", { estado: "borrador", etapa: "aprobacion_jpa" }),
      compra("C-3", { estado: "cancelada", etapa: "desestimada" }),
      compra("C-4", { estado: "recibida", etapa: "oc_emitida", saldo_cerrado: true }),
      // Sin `etapa` (antes de la 0054): se deriva de `estado`.
      compra("C-5", { estado: "borrador", etapa: undefined }),
    ];
    expect(numeros(filtrarPorEtapas(cs, ["negociacion"]))).toEqual(["C-1", "C-5"]);
    expect(numeros(filtrarPorEtapas(cs, ["oc_emitida", "desestimada"]))).toEqual(["C-3", "C-4"]);
    expect(filtrarPorEtapas(cs, [])).toHaveLength(5);
  });

  it("lo visible combina texto libre, etapa, chip, «Sin aprobación» y orden; los conteos de los chips no dependen del chip elegido", () => {
    const cs = [
      compra("C-3", { estado: "borrador", etapa: "negociacion", referencia: "xqnorte" }),
      compra("C-1", { estado: "confirmada", etapa: "oc_emitida", referencia: "xqnorte", sin_aprobacion: true }),
      compra("C-2", { estado: "cancelada", etapa: "desestimada", referencia: "xqnorte" }),
      compra("C-4", { estado: "borrador", etapa: "propuesta", referencia: "xqsur" }),
    ];
    const base = { q: "", etapas: [] as EtapaCompra[], grupo: null, sinAprobacion: false, orden: asc("numero") };
    expect(numeros(comprasVisibles(cs, { ...base, etapas: ["negociacion", "oc_emitida"] }))).toEqual(["C-1", "C-3"]);
    expect(numeros(comprasVisibles(cs, { ...base, grupo: "antes_oc" }))).toEqual(["C-3", "C-4"]);
    expect(numeros(comprasVisibles(cs, { ...base, grupo: "cerradas" }))).toEqual(["C-2"]);
    expect(numeros(comprasVisibles(cs, { ...base, sinAprobacion: true }))).toEqual(["C-1"]);
    expect(numeros(comprasVisibles(cs, { ...base, q: "zzz" }))).toEqual([]);
    const paraChips = comprasParaChips(cs, { q: "xqnorte", etapas: [], sinAprobacion: false });
    expect(numeros(paraChips)).toEqual(["C-3", "C-1", "C-2"]);
    expect(conteosGrupoEtapa(paraChips)).toEqual({ antes_oc: 1, por_aprobar: 0, oc_emitida: 1, recibidas: 0, cerradas: 1 });
  });

  it("la insignia usa el rótulo de la etapa, y después de la OC el de la recepción", () => {
    for (const e of ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa"] as const) {
      expect(rotuloCompra({ ...compraApiC12(), estado: "borrador", etapa: e, saldo_cerrado: false }).texto).toBe(ETIQUETA_ETAPA[e]);
    }
    expect(rotuloCompra({ ...compraApiC12(), estado: "confirmada", etapa: "oc_emitida", saldo_cerrado: false }).texto).toBe("OC emitida");
    expect(rotuloCompra({ ...compraApiC12(), estado: "cancelada", etapa: "desestimada", saldo_cerrado: false }).texto).toBe("Desestimada");
  });

  const props = { parametros: PARAMETROS_COMPRAS_VACIOS, proveedores: [], generos: [], mundos: [], lineas: [], marcas: [], onCambiar: noop };
  const conteos = { todas: 9, antes_oc: 3, por_aprobar: 2, oc_emitida: 2, recibidas: 1, cerradas: 1 };

  it("la barra trae el selector «Etapa» con las seis etapas y ya no el de estado", () => {
    const h = html(createElement(BarraFiltrosCompras, props));
    expect(h).toContain(">Etapa<");
    expect(h).not.toContain(">Estado<");
    for (const e of ETAPAS_COMPRA) expect(h).toContain(ETIQUETA_ETAPA[e]);
    expect(h).toContain('type="checkbox"');
    // Sin conteos no hay chips de etapa; las casillas de seguimiento siguen, con «Sin aprobación».
    expect(h).not.toContain('aria-label="Etapa de la compra"');
    expect(h).toContain("Por confirmar");
    expect(h).toContain("Con hitos vencidos");
    expect(h).toContain("Sin aprobación");
  });

  it("con conteos salen los chips de etapa; «Por aprobar por mí» solo para quien aprueba (o si ya viene en la URL)", () => {
    const sin = html(createElement(BarraFiltrosCompras, { ...props, conteos }));
    expect(sin).toContain('aria-label="Etapa de la compra"');
    for (const t of ["Todas", "Antes de la OC", "OC emitida", "Recibidas", "Cerradas"]) expect(sin).toContain(t);
    expect(sin).not.toContain("Por aprobar por mí");
    const con = html(createElement(BarraFiltrosCompras, { ...props, conteos, ofrecerPorAprobar: true }));
    expect(con).toContain("Por aprobar por mí");
    const url = html(createElement(BarraFiltrosCompras, { ...props, conteos, parametros: { ...PARAMETROS_COMPRAS_VACIOS, grupo: "por_aprobar" } }));
    expect(url).toContain("Por aprobar por mí");
  });

  it("el resumen del selector dice lo elegido y aparece «Quitar filtros»", () => {
    const dos = html(createElement(BarraFiltrosCompras, { ...props, parametros: { ...PARAMETROS_COMPRAS_VACIOS, etapas: ["negociacion", "propuesta"] } }));
    expect(dos).toContain("Negociación, Propuesta");
    expect(dos).toContain("Quitar filtros");
    const tres = html(createElement(BarraFiltrosCompras, { ...props, parametros: { ...PARAMETROS_COMPRAS_VACIOS, etapas: ["negociacion", "propuesta", "oc_emitida"] } }));
    expect(tres).toContain("3 etapas");
  });
});

describe("Compras: tabla más compacta", () => {
  it("la columna Compra queda fija a la izquierda y el estado va junto al proveedor", () => {
    const h = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#" }));
    // UX 5 (§3.1.2): con encabezado fijo, el contenido de la columna fija va en un `div` de 176 px como máximo.
    expect(h).toMatch(/<th[^>]*class="[^"]*sticky left-0[^"]*"[^>]*><div class="max-w-44">Compra<\/div><\/th>/);
    const titulos = [...h.matchAll(/<th[^>]*>(?:<div[^>]*>)?(?:<button[^>]*>)?([^<]+)/g)].map((m) => m[1]);
    expect(titulos.slice(0, 4)).toEqual(["Compra", "Proveedor", "Estado", "Próximo hito"]);
  });

  it("«Creada por» y «Último cambio» van ocultas por defecto, juntas en una columna, y se muestran con «Más columnas»", () => {
    // UX 5 · T8: cada vista por separado (la tarjeta también muestra «Creada por» con «Más columnas»).
    const corta = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#" }));
    expect(corta).not.toContain("Último cambio");
    expect(corta).not.toContain("Creada por");
    const larga = vistaTabla(html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#", masColumnas: true })));
    expect(larga).toContain("Último cambio");
    expect(larga).toContain("Creada por");
    expect(larga).not.toContain(">Creada por</th>");
  });

  it("ordenar por una columna oculta la muestra; ocultarlas suelta ese orden y conserva los demás", () => {
    expect(mostrarMasColumnas({ masColumnas: false, orden: null })).toBe(false);
    expect(mostrarMasColumnas({ masColumnas: false, orden: asc("cambio") })).toBe(true);
    expect(alternarMasColumnas({ masColumnas: false, orden: asc("costo") })).toEqual({ masColumnas: true, orden: asc("costo") });
    expect(alternarMasColumnas({ masColumnas: true, orden: asc("costo") })).toEqual({ masColumnas: false, orden: asc("costo") });
    expect(alternarMasColumnas({ masColumnas: false, orden: desc("cambio") })).toEqual({ masColumnas: false, orden: null });
    const p = { ...PARAMETROS_COMPRAS_VACIOS, masColumnas: true };
    expect(consultaCompras(p)).toBe("mas_columnas=1");
    expect(leerParametrosCompras(lector("mas_columnas=1")).masColumnas).toBe(true);
    expect(hayFiltrosCompras(p)).toBe(false);
  });
});
