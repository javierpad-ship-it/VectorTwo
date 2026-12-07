import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { compraApiC12, comprasApiEjemplo } from "./compras.fixture";
import { BarraFiltrosCompras } from "../src/components/compras/barra-filtros-compras";
import { ListaCompras } from "../src/components/compras/lista-compras";
import {
  alternarMasColumnas,
  CLAVES_ORDEN_COMPRAS,
  comprasVisibles,
  consultaCompras,
  estadoCompra,
  filtrarPorEstados,
  filtrosCompras,
  hayFiltrosCompras,
  leerOrdenCompras,
  leerParametrosCompras,
  mostrarMasColumnas,
  normalizarEstados,
  opcionesEstadoCompra,
  ordenarCompras,
  PARAMETROS_COMPRAS_VACIOS,
  siguienteOrdenCompras,
  type OrdenCompras,
} from "../src/components/compras/vista-compras";
import { ESTADOS_COMPRA } from "../src/lib/compras/tipos";
import { ETIQUETA_ESTADO_COMPRA, type CompraApi } from "../src/lib/compras/tipos-api";
import { urlCompras } from "../src/lib/compras/use-compras";

/**
 * Lista de compras (`/compras/registro`): orden por columna (en el navegador; la API no pagina), filtro de estado de selección múltiple y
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
    const a = compra("C-000002", { fecha_compra: "2026-10-01", proveedor: { id: "p", nombre: "Álamo", es_intercompany: false }, origen: "comprador" }, { unidades: 300, recibidas: 0 });
    const b = compra("C-000010", { fecha_compra: "2026-09-15", proveedor: { id: "q", nombre: "beta", es_intercompany: false }, origen: "carga_inicial" }, { unidades: 100, recibidas: 50 });
    const c = compra("C-000001", { fecha_compra: "2026-11-20", proveedor: { id: "r", nombre: "Cóndor", es_intercompany: false }, origen: "intercompany_cd", lineas: [] }, { unidades: 200, recibidas: 10 });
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
    const h = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#", orden: null, onOrdenar: noop, masColumnas: true }));
    const botones = h.match(/title="Ordenar por [^"]+"/g) ?? [];
    expect(botones).toHaveLength(CLAVES_ORDEN_COMPRAS.length);
    for (const t of ["compra", "fecha", "proveedor", "viaje", "origen", "líneas", "unidades", "costo", "entregas", "recibidas", "estado", "último cambio"]) expect(h, t).toMatch(new RegExp(`title="Ordenar por ${t}"`, "i"));
  });

  it("la columna ordenada lleva aria-sort y su flecha", () => {
    const h = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#", orden: desc("costo"), onOrdenar: noop }));
    expect(h).toMatch(/aria-sort="descending"[^>]*>(?:(?!<\/th>)[\s\S])*Costo/);
    expect(h).toContain("▼");
  });
});

describe("Compras: filtro de estado", () => {
  it("las opciones salen del catálogo de estados, con sus etiquetas y en su orden", () => {
    expect(opcionesEstadoCompra()).toEqual(ESTADOS_COMPRA.map((e) => ({ id: e, nombre: ETIQUETA_ESTADO_COMPRA[e] })));
  });

  it("varios estados viven en la URL separados por coma, en el orden del catálogo y sin repetir; uno solo sigue como antes", () => {
    const p = leerParametrosCompras(lector("estado=recibida,borrador,recibida,otro"));
    expect(p.estados).toEqual(["borrador", "recibida"]);
    expect(consultaCompras(p)).toBe("estado=borrador%2Crecibida");
    expect(leerParametrosCompras(lector(consultaCompras(p)))).toEqual(p);
    expect(leerParametrosCompras(lector("estado=confirmada")).estados).toEqual(["confirmada"]);
    expect(leerParametrosCompras(lector("estado=")).estados).toEqual([]);
    expect(normalizarEstados(["cancelada", "x", "borrador"])).toEqual(["borrador", "cancelada"]);
    expect(hayFiltrosCompras(p)).toBe(true);
  });

  it("con un estado filtra el servidor; con varios, la API trae todo y se filtra en el navegador", () => {
    expect(filtrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, estados: ["confirmada"] }).estado).toBe("confirmada");
    expect(filtrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, estados: ["borrador", "confirmada"] }).estado).toBeUndefined();
    const cs = [compra("C-1", { estado: "borrador" }), compra("C-2", { estado: "confirmada" }), compra("C-3", { estado: "cancelada" }), compra("C-4", { estado: "recibida", saldo_cerrado: true })];
    expect(numeros(filtrarPorEstados(cs, ["borrador", "confirmada"]))).toEqual(["C-1", "C-2"]);
    // Una recibida con saldo cerrado es `recibida` aunque la insignia diga «saldo cancelado».
    expect(numeros(filtrarPorEstados(cs, ["recibida"]))).toEqual(["C-4"]);
    expect(filtrarPorEstados(cs, [])).toHaveLength(4);
  });

  it("lo visible combina texto libre, estados y orden", () => {
    const cs = [compra("C-3", { estado: "borrador", referencia: "norte" }), compra("C-1", { estado: "confirmada", referencia: "norte" }), compra("C-2", { estado: "cancelada", referencia: "norte" })];
    expect(numeros(comprasVisibles(cs, { q: "", estados: ["borrador", "confirmada"], orden: asc("numero") }))).toEqual(["C-1", "C-3"]);
    expect(numeros(comprasVisibles(cs, { q: "zzz", estados: [], orden: null }))).toEqual([]);
  });

  it("la insignia de estado usa la etiqueta del catálogo", () => {
    for (const e of ESTADOS_COMPRA) expect(estadoCompra({ estado: e, saldo_cerrado: false, lineas: [] }).texto).toBe(ETIQUETA_ESTADO_COMPRA[e]);
  });

  const props = { parametros: PARAMETROS_COMPRAS_VACIOS, proveedores: [], generos: [], mundos: [], lineas: [], marcas: [], onCambiar: noop };

  it("la barra trae el selector «Estado» con todas las opciones y ya no los chips sueltos de estado", () => {
    const h = html(createElement(BarraFiltrosCompras, props));
    expect(h).toContain(">Estado<");
    for (const e of ESTADOS_COMPRA) expect(h).toContain(ETIQUETA_ESTADO_COMPRA[e]);
    expect(h).toContain('type="checkbox"');
    // Los chips excluyentes de estado («Todas», «Borrador»…) ya no están: el único grupo de chips es el de seguimiento.
    expect(h).not.toContain('aria-label="Estado"');
    expect(h).not.toContain("aria-pressed");
    // Las casillas de seguimiento siguen.
    expect(h).toContain("Por confirmar");
    expect(h).toContain("Con hitos vencidos");
  });

  it("el resumen del selector dice lo elegido y aparece «Quitar filtros»", () => {
    const dos = html(createElement(BarraFiltrosCompras, { ...props, parametros: { ...PARAMETROS_COMPRAS_VACIOS, estados: ["borrador", "confirmada"] } }));
    expect(dos).toContain("Borrador, Confirmada");
    expect(dos).toContain("Quitar filtros");
    const tres = html(createElement(BarraFiltrosCompras, { ...props, parametros: { ...PARAMETROS_COMPRAS_VACIOS, estados: ["borrador", "confirmada", "recibida"] } }));
    expect(tres).toContain("3 estados");
  });
});

describe("Compras: tabla más compacta", () => {
  it("la columna Compra queda fija a la izquierda y el estado va junto al proveedor", () => {
    const h = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#" }));
    expect(h).toMatch(/<th[^>]*class="[^"]*sticky left-0[^"]*"[^>]*>Compra<\/th>/);
    const titulos = [...h.matchAll(/<th[^>]*>(?:<button[^>]*>)?([^<]+)/g)].map((m) => m[1]);
    expect(titulos.slice(0, 4)).toEqual(["Compra", "Proveedor", "Estado", "Próximo hito"]);
  });

  it("«Creada por» y «Último cambio» van ocultas por defecto, juntas en una columna, y se muestran con «Más columnas»", () => {
    const corta = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#" }));
    expect(corta).not.toContain("Último cambio");
    expect(corta).not.toContain("Creada por");
    const larga = html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: () => "#", masColumnas: true }));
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
