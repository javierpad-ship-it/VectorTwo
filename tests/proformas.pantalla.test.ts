import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const navegacion = vi.hoisted(() => ({ consulta: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navegacion.consulta),
  usePathname: () => "/compras/proformas",
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
}));

import { ProformasPanel } from "@/app/(app)/compras/proformas/proformas-panel";
import { AvisosProformas, BloquesCompras } from "@/components/proformas/avisos";
import { CuadroCompras } from "@/components/proformas/cuadro-compras";
import { columnasInterna, TablaInterna } from "@/components/proformas/tabla-interna";
import { TarjetasCuadro, TarjetasInterna } from "@/components/proformas/tarjetas";
import {
  aMedias,
  AYUDA_TOTAL,
  consultaProformas,
  costoRegistrado,
  fechaDeUrl,
  fechasAlReves,
  FILAS_TABLA_ENTERA,
  filasCuadro,
  filtrosProforma,
  hayFiltrosProformas,
  hrefProformaDeViaje,
  importe,
  ladosConMas,
  leerLugarCuadro,
  leerParametrosProformas,
  LUGAR_CUADRO,
  opcionesProveedor,
  opcionesViaje,
  PARAMETROS_PROFORMAS_VACIOS,
  parametrosDeLineas,
  quitarFiltrosProformas,
  textoAvisoCosto,
  textoCanceladasViaje,
  textoConteoLineas,
  textoFuente,
  textoLlegada,
  textoSinLineas,
  textoSinOc as textoSinOcCrudo,
  textoUnidadesPorCosto,
  tituloLinea,
} from "@/components/proformas/vista-proformas";
import { NAV_SECTIONS, puedeVerRuta } from "@/lib/nav";
import { agregarProforma } from "@/lib/proformas/agregar";
import type { FilaProformaApi, FiltrosProforma } from "@/lib/proformas/tipos-api";
import { COMPRA, filaProforma, filasProforma, FILTROS_TODO, PROVEEDOR, VIAJE } from "./proformas.fixture";

/** Las pantallas de Proformas (ficha 08q §5, R-2 y R-12): la URL, los textos, los dos cuadros, las tarjetas del celular y el menú. */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const leer = (q = "") => leerParametrosProformas((k) => new URLSearchParams(q).get(k));
const agregar = (filas: FilaProformaApi[] = filasProforma(), f: Partial<FiltrosProforma> = {}) => agregarProforma(filas, { ...FILTROS_TODO, ...f });
/** Las cifras van con espacio duro (no se parten de su unidad): aquí se comparan con uno normal. */
const textoSinOc = (s: Parameters<typeof textoSinOcCrudo>[0]) => textoSinOcCrudo(s).replace(/\u00a0/g, " ");
const noop = () => undefined;
/** El HTML de la fila (o del elemento) que contiene `texto`. */
const fila = (h: string, marca: string) => h.slice(h.indexOf(marca), h.indexOf("</tr>", h.indexOf(marca)));
const texto = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("la URL (§5.1)", () => {
  it("ida y vuelta: solo se escribe lo que no es el valor por defecto", () => {
    expect(leer()).toEqual(PARAMETROS_PROFORMAS_VACIOS);
    expect(consultaProformas(leer())).toBe("");
    const q = `vista=interna&agrupar=proveedor&viaje=${VIAJE.v269901}&proveedor=${PROVEEDOR.delta}&desde=2026-10-01&hasta=2026-12-31&q=beta&sin_oc=0`;
    expect(leer(q)).toEqual({ vista: "interna", agrupar: "proveedor", viaje: VIAJE.v269901, proveedor: PROVEEDOR.delta, desde: "2026-10-01", hasta: "2026-12-31", q: "beta", incluirSinOc: false });
    expect(consultaProformas(leer(q))).toBe(q);
    for (const viaje of ["sin_viaje", "todos"]) expect(consultaProformas(leer(`viaje=${viaje}`))).toBe(`viaje=${viaje}`);
    // El espacio recién escrito no se pierde al volver de la URL al campo; solo espacios no es una búsqueda.
    expect(leer(consultaProformas({ ...leer(), q: "beta " })).q).toBe("beta ");
    expect(consultaProformas({ ...leer(), q: "  " })).toBe("");
  });

  it("un valor mal formado se ignora", () => {
    expect(leer("vista=externa&agrupar=mes&viaje=269901&proveedor=norte&desde=2026-13-01&hasta=31/12/2026&sin_oc=no")).toEqual(PARAMETROS_PROFORMAS_VACIOS);
    for (const f of ["2026-02-30", "0002-12-15", "0202-12-15", "", "2026-1-1"]) expect(fechaDeUrl(f), f).toBeNull();
    expect(fechaDeUrl("2028-02-29")).toBe("2028-02-29");
  });

  it("R-7 · el viaje activo solo filtra la interna, y la URL manda sobre él", () => {
    const viaje = (q: string, activo: string) => filtrosProforma(leer(q), activo).viaje;
    expect(viaje("", VIAJE.v269901)).toBeNull();
    expect(viaje("vista=interna", VIAJE.v269901)).toBe(VIAJE.v269901);
    expect(viaje("vista=interna", "todos")).toBeNull();
    expect(viaje("vista=interna", "sin_viaje")).toBe("sin_viaje");
    expect(viaje("vista=interna&viaje=todos", VIAJE.v269901)).toBeNull();
    expect(viaje(`vista=interna&viaje=${VIAJE.v269902}`, VIAJE.v269901)).toBe(VIAJE.v269902);
  });

  it("[Ver líneas] y «Proforma del viaje» escriben siempre el viaje: ausente, la interna usaría el activo", () => {
    expect(hrefProformaDeViaje(VIAJE.v269901)).toBe(`/compras/proformas?vista=interna&viaje=${VIAJE.v269901}`);
    const p = leer("agrupar=proveedor&q=beta&sin_oc=0&desde=2026-10-01");
    expect(consultaProformas(parametrosDeLineas(p, { proveedor: PROVEEDOR.delta }))).toBe(`vista=interna&agrupar=proveedor&viaje=todos&proveedor=${PROVEEDOR.delta}&desde=2026-10-01&q=beta&sin_oc=0`);
    // Con un viaje ya filtrado, la fila de un proveedor sigue en ese viaje.
    expect(parametrosDeLineas({ ...p, viaje: "sin_viaje" }, { proveedor: PROVEEDOR.delta }).viaje).toBe("sin_viaje");
    expect(parametrosDeLineas(p, { viaje: VIAJE.v269902, proveedor: PROVEEDOR.delta }).viaje).toBe(VIAJE.v269902);
  });

  it("«Quitar filtros» conserva la búsqueda, la agrupación y, en la interna, el viaje", () => {
    const q = `agrupar=proveedor&viaje=${VIAJE.v269901}&proveedor=${PROVEEDOR.delta}&desde=2026-10-01&q=beta&sin_oc=0`;
    expect(consultaProformas(quitarFiltrosProformas(leer(q)))).toBe("agrupar=proveedor&q=beta");
    expect(consultaProformas(quitarFiltrosProformas(leer(`vista=interna&${q}`)))).toBe(`vista=interna&agrupar=proveedor&viaje=${VIAJE.v269901}&q=beta`);
    for (const x of ["", "q=beta", "viaje=todos", `vista=interna&viaje=${VIAJE.v269901}`]) expect(hayFiltrosProformas(leer(x)), x).toBe(false);
    for (const x of ["viaje=sin_viaje", "sin_oc=0", "hasta=2026-10-01"]) expect(hayFiltrosProformas(leer(x)), x).toBe(true);
    expect(fechasAlReves(leer("desde=2026-12-02&hasta=2026-12-01"))).toBe(true);
    expect(fechasAlReves(leer("desde=2026-12-01&hasta=2026-12-01"))).toBe(false);
  });

  it("los selectores ofrecen lo que hay en las líneas: «Sin viaje» y los viajes por código, el mayor primero", () => {
    expect(opcionesViaje(filasProforma()).map((o) => o.nombre)).toEqual(["Sin viaje", "269902 · Viaje de febrero", "269901 · Viaje de enero"]);
    expect(opcionesProveedor(filasProforma()).map((o) => o.nombre)).toEqual(["Hilados Andinos SAC", "Proveedor Norte", "Textiles Delta Ltd."]);
  });
});

describe("textos", () => {
  it("el costo sale como está guardado, con su moneda; sin costo no es 0", () => {
    expect(costoRegistrado({ moneda: "USD", costo_unitario: 3.1525 })).toBe("US$ 3.1525");
    expect(costoRegistrado({ moneda: "PEN", costo_unitario: 44.2 })).toBe("S/ 44.20");
    expect(costoRegistrado({ moneda: "PEN", costo_unitario: 0 })).toBe("S/ 0.00");
    expect(costoRegistrado({ moneda: "PEN", costo_unitario: null })).toBe("Sin costo");
    expect([importe(null), importe(0), importe(8840)]).toEqual(["—", "0.00", "8,840.00"]);
  });

  it("de ello, sin OC: unidades y cada moneda aparte", () => {
    expect(textoSinOc(agregar().total.sin_oc)).toBe("80 u · US$ 200.00");
    expect(textoSinOc(agregar().sin_viaje.sin_oc)).toBe("—");
    expect(textoSinOc({ compras: 2, lineas: 2, unidades: 10, importe: { USD: 1, PEN: 2 } })).toBe("10 u · US$ 1.00 · S/ 2.00");
    expect(textoSinOc({ compras: 1, lineas: 1, unidades: 30, importe: { USD: null, PEN: null } })).toBe("30 u");
  });

  it("R-13 · la nota de la fuente dice cuántas compras y desaparece sin carga inicial", () => {
    expect(textoFuente(agregar().avisos, 4)).toMatch(/^1 de 4 compras viene de la carga inicial, hecha con el archivo «Por recibir» del 1 de diciembre de 2026\./);
    expect(textoFuente({ compras_carga_inicial: 12, compras_exterior_en_soles: 0, compras_en_soles_sin_pais: 0 }, 40)).toMatch(/^12 de 40 compras vienen de la carga inicial/);
    const norte = agregar(undefined, { proveedor_id: PROVEEDOR.norte });
    expect(textoFuente(norte.avisos, norte.total.compras)).toBeNull();
  });

  it("R-9 · un solo aviso del costo: la parte que vale 0 no se escribe y sin soles no hay aviso", () => {
    const aviso = (ext: number, sin: number, soles = true) => textoAvisoCosto({ compras_carga_inicial: 0, compras_exterior_en_soles: ext, compras_en_soles_sin_pais: sin }, soles);
    const base = "El costo en soles se muestra como se registró; falta confirmar qué incluye.";
    expect(aviso(8, 3)).toBe(`${base} 8 compras de proveedores del exterior están en soles, y 3 no se pudieron revisar porque su proveedor no tiene país.`);
    expect(aviso(1, 1)).toBe(`${base} 1 compra de un proveedor del exterior está en soles, y 1 no se pudo revisar porque su proveedor no tiene país.`);
    expect(aviso(2, 0)).toBe(`${base} 2 compras de proveedores del exterior están en soles.`);
    expect(aviso(0, 3)).toBe(`${base} 3 compras en soles no se pudieron revisar porque su proveedor no tiene país.`);
    expect(aviso(0, 0)).toBe(base);
    expect(aviso(0, 0, false)).toBeNull();
    expect(html(createElement(AvisosProformas, { agregada: agregar(undefined, { proveedor_id: PROVEEDOR.norte }) }))).toBe("");
    expect(html(createElement(AvisosProformas, { agregada: agregar() })).match(/data-aviso-costo/g)).toHaveLength(1);
  });

  it("R-8 · la llegada con sus unidades, o solo el mes si hay canceladas; y el conteo", () => {
    const [, l1, l2, , lote] = filasProforma();
    expect(textoLlegada(l1)).toBe("nov-26 60 · dic-26 40");
    expect(textoLlegada(l2)).toBe("nov-26");
    expect(textoLlegada({ entregas: [] })).toBe("—");
    expect(tituloLinea(l1)).toBe("HOMBRE · DENIM");
    expect(tituloLinea(lote)).toBe("Lote al barrer");
    expect(textoConteoLineas(10, 1250)).toBe("10 de 1,250 líneas");
  });
});

describe("Compras por viaje (§5.2)", () => {
  it("«En viajes» y «Sin viaje» por separado, y cada moneda en su recuadro", () => {
    const h = html(createElement(BloquesCompras, { agregada: agregar() }));
    const [enViajes, sinViaje] = [h.slice(h.indexOf('data-bloque-compras="en_viajes"'), h.indexOf('data-bloque-compras="sin_viaje"')), h.slice(h.indexOf('data-bloque-compras="sin_viaje"'))];
    expect(texto(enViajes)).toContain("3 compras · 5 líneas · 480 unidades");
    expect(texto(enViajes)).toMatch(/Total US\$ 840\.00 Total S\/ 8,840\.00/);
    expect(texto(enViajes)).toContain("80 u · US$ 200.00");
    expect(texto(enViajes)).toContain("1 línea sin costo, fuera del total");
    expect(texto(sinViaje)).toContain("1 compra · 1 línea · 50 unidades");
    expect(texto(sinViaje)).toMatch(/Total US\$ — Total S\/ 1,000\.00/);
    expect(h).not.toMatch(/locales/i);
    expect(html(createElement(BloquesCompras, { agregada: agregar(undefined, { viaje: "sin_viaje" }) }))).toContain("Ninguna compra con estos filtros.");
  });

  it("el cuadro por viaje: código mayor primero, «Sin viaje» al final, pie con el total y [Ver líneas] con el viaje escrito", () => {
    const h = html(createElement(CuadroCompras, { agregada: agregar(), agrupar: "viaje", parametros: leer("sin_oc=0"), onIr: noop }));
    expect(filasCuadro(agregar(), "viaje").map((f) => f.nombre)).toEqual(["269902 · Viaje de febrero", "269901 · Viaje de enero", "Sin viaje"]);
    expect(texto(fila(h, `data-fila-cuadro="${VIAJE.v269901}"`))).toMatch(/Ver líneas 2 2 4 280 840\.00 — 80 1 /);
    expect(texto(h.slice(h.indexOf("<tfoot")))).toMatch(/Total 4 3 6 530 840\.00 9,840\.00 80 1 /);
    expect(h).toContain(`href="/compras/proformas?vista=interna&amp;viaje=${VIAJE.v269901}&amp;sin_oc=0"`);
    expect(h).toContain('aria-label="Ver líneas de Sin viaje"');
    expect(h.match(/aria-label="[^"]*: ver sus proveedores"/g)).toHaveLength(3);
  });

  it("el cuadro por proveedor: por nombre, sin la columna de proveedores; «Líneas sin costo» solo si las hay", () => {
    const h = html(createElement(CuadroCompras, { agregada: agregar(), agrupar: "proveedor", parametros: leer(), onIr: noop }));
    expect(h).not.toContain("Prov.");
    expect(texto(fila(h, `data-fila-cuadro="${PROVEEDOR.delta}"`))).toMatch(/Ver líneas 2 3 280 200\.00 8,840\.00 80 1 /);
    expect(filasCuadro(agregar(), "proveedor").map((f) => [f.nombre, f.hijos.map((x) => x.nombre)])).toEqual([
      ["Hilados Andinos SAC", ["Sin viaje"]],
      ["Proveedor Norte", ["269901 · Viaje de enero"]],
      ["Textiles Delta Ltd.", ["269902 · Viaje de febrero", "269901 · Viaje de enero"]],
    ]);
    const conCosto = agregar(undefined, { incluir_sin_oc: false });
    expect(html(createElement(CuadroCompras, { agregada: conCosto, agrupar: "viaje", parametros: leer(), onIr: noop }))).not.toContain("Líneas sin costo");
  });

  it("celular: una tarjeta por viaje, con las dos monedas en renglones aparte", () => {
    const h = html(createElement(TarjetasCuadro, { agregada: agregar(), agrupar: "viaje", parametros: leer(), onIr: noop }));
    expect(h.match(/data-tarjeta-grupo/g)).toHaveLength(3);
    expect(texto(h)).toMatch(/269901 · Viaje de enero 2 compras · 2 proveedores · 4 líneas · 280 u Total US\$ 840\.00 Total S\/ — De ello, sin OC 80 u · US\$ 200\.00/);
    expect(h).not.toContain("<table");
  });
});

describe("Proforma interna (§5.3)", () => {
  const claves = (filas: FilaProformaApi[], f: Partial<FiltrosProforma> = {}) => columnasInterna(agregar(filas, f)).map((c) => c.clave);
  const BASE = ["proveedor", "compra", "arbol", "marca", "llegada", "total"];

  it("R-12 · foto, descripción y viaje solo si hay algo que mostrar en lo filtrado", () => {
    expect(claves(filasProforma(), { viaje: VIAJE.v269901 })).toEqual(BASE);
    expect(claves(filasProforma())).toEqual(["proveedor", "viaje", ...BASE.slice(1)]);
    const conUna = [...filasProforma(), filaProforma({ foto_url: "/api/compras/fotos/x/miniatura", modelo: "AB-12" })];
    expect(claves(conUna)).toEqual(["proveedor", "viaje", "foto", "compra", "arbol", "marca", "descripcion", "llegada", "total"]);
    // La única con foto queda fuera del filtro: la columna vuelve a ocultarse.
    expect(claves(conUna, { viaje: VIAJE.v269901 })).toEqual(BASE);
  });

  it("una fila: OC, etapa si no la tiene emitida, lote al barrer y sin costo; el pie, un total por moneda", () => {
    const h = html(createElement(TablaInterna, { agregada: agregar(), limite: 100 }));
    const t = texto(h);
    expect(h).toContain(`href="/compras/registro?compra=${COMPRA.c301}"`);
    expect(t).toMatch(/Textiles Delta Ltd\. 269902 Viaje de febrero C-000302 OC — MUJER · CASUAL · POLO/);
    expect(t).toMatch(/C-000303 OC — Negociación Lote al barrer Ambas BETA PREMIUM feb-27 30 — 30 u · Sin costo/);
    expect(t).toMatch(/nov-26 US\$ 325\.00 100 u × US\$ 3\.25/);
    const pie = h.slice(h.indexOf("<tfoot"));
    expect(texto(pie)).toContain("Total de 6 líneas");
    expect(texto(pie.slice(pie.indexOf('data-pie-moneda="USD"')))).toMatch(/US\$ 840\.00 S\/ 9,840\.00/);
  });

  it("QA E1 · un costo no puede quedar cortado: unidades, costo y total van juntos en la única columna fija de la derecha", () => {
    for (const f of [{}, { viaje: VIAJE.v269901 }]) {
      const cols = columnasInterna(agregar([...filasProforma(), filaProforma({ foto_url: "/api/x", modelo: "AB-12", unidades: 98765, costo_unitario: 9876.5432, total: 975456789.15 })], f));
      expect(cols.filter((c) => c.fijaDerecha).map((c) => c.clave)).toEqual(["total"]);
      // Ninguna otra columna lleva moneda: solo la fija puede enseñar un importe.
      for (const c of cols) for (const x of agregar().filas) expect(/US\$|S\//.test(texto(html(createElement("i", null, c.render(x))))), c.clave).toBe(c.clave === "total" && x.total !== null);
    }
    const total = columnasInterna(agregar()).at(-1)!;
    expect(texto(html(createElement("i", null, total.render(filaProforma({ unidades: 98765, costo_unitario: 9876.5432, total: 975456789.15 })))))).toContain("S/ 975,456,789.15 98,765 u × S/ 9,876.5432");
    expect(total.unidad).toBe("unidades × costo registrado");
    expect(textoUnidadesPorCosto({ unidades: 30, moneda: "USD", costo_unitario: null })).toBe("30 u · Sin costo");
    expect(textoUnidadesPorCosto({ unidades: 30, moneda: "USD", costo_unitario: 0 })).toBe("30 u × US$ 0.00");
  });

  it("QA E1 · lista corta: se ve entera y sin avisos; larga: desplaza por dentro y el pie dice que hay más filas", () => {
    const muchas = (n: number) => Array.from({ length: n }, (_, i) => filaProforma({ linea_id: `l${i}` }));
    const con = (n: number, limite = 100) => html(createElement(TablaInterna, { agregada: agregar(muchas(n)), limite }));
    const corta = con(FILAS_TABLA_ENTERA);
    expect(corta).toContain('data-marco-tabla="corta"');
    expect(corta).toContain("[&amp;_[role=region]]:max-h-none");
    expect(corta).not.toContain("Hay más filas");
    const larga = con(FILAS_TABLA_ENTERA + 1);
    expect(larga).toContain('data-marco-tabla="larga"');
    expect(larga).not.toContain("max-h-none");
    expect(larga.slice(larga.indexOf("<tfoot"))).toContain("Hay más filas");
    // Cuenta lo que se pinta, no lo filtrado.
    expect(con(200, 10)).toContain('data-marco-tabla="corta"');
  });

  it("se pintan las del límite y el pie sigue siendo de todas", () => {
    const h = html(createElement(TablaInterna, { agregada: agregar(), limite: 2 }));
    expect(h.slice(h.indexOf("<tbody"), h.indexOf("</tbody>")).match(/<tr/g)).toHaveLength(2);
    expect(texto(h.slice(h.indexOf("<tfoot")))).toMatch(/Total de 6 líneas 530/);
  });

  it("celular: el título de la tarjeta es género y línea, sin hueco para la foto", () => {
    const h = html(createElement(TarjetasInterna, { agregada: agregar(), limite: 100 }));
    expect([...h.matchAll(/<h3[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(["MUJER · POLO", "HOMBRE · DENIM", "HOMBRE · POLO", "MUJER · POLO", "Lote al barrer", "HOMBRE · POLO"]);
    expect(h).not.toMatch(/<img|<table/);
    expect(html(createElement(TarjetasInterna, { agregada: agregar([filaProforma({ foto_url: "/api/x" })]), limite: 100 }))).toMatch(/<img[^>]*loading="lazy"/);
  });
});

describe("las tablas al desplazar (QA E1)", () => {
  const region = (c: Partial<Parameters<typeof ladosConMas>[0]>) => ({ scrollLeft: 0, scrollTop: 0, scrollWidth: 900, scrollHeight: 700, clientWidth: 900, clientHeight: 700, ...c });

  it("a qué lado queda algo por ver, con 1 px de margen", () => {
    expect(ladosConMas(region({}))).toEqual({ izquierda: false, derecha: false, abajo: false });
    expect(ladosConMas(region({ scrollWidth: 901, scrollHeight: 701 }))).toEqual({ izquierda: false, derecha: false, abajo: false });
    expect(ladosConMas(region({ scrollWidth: 1083, scrollHeight: 7000 }))).toEqual({ izquierda: false, derecha: true, abajo: true });
    expect(ladosConMas(region({ scrollWidth: 1083, scrollLeft: 90, scrollHeight: 7000, scrollTop: 40 }))).toEqual({ izquierda: true, derecha: true, abajo: true });
    expect(ladosConMas(region({ scrollWidth: 1083, scrollLeft: 182.5, scrollHeight: 7000, scrollTop: 6299.6 }))).toEqual({ izquierda: true, derecha: false, abajo: false });
  });

  it("una cifra a medias se apaga; entera, tapada del todo o con solo el aire de la celda tapado, no", () => {
    const vista = { left: 150, right: 800 };
    const celda = (left: number, right: number) => aMedias({ left, right }, vista);
    expect(celda(150, 250)).toBe(false);
    expect(celda(139, 250)).toBe(false);
    expect(celda(137, 250)).toBe(true);
    expect(celda(700, 811)).toBe(false);
    expect(celda(700, 813)).toBe(true);
    expect(celda(20, 140)).toBe(false);
    expect(celda(810, 900)).toBe(false);
  });

  it("cada cifra que desplaza lleva la variable de su columna, y el marco sabe qué columnas hay", () => {
    const interna = html(createElement(TablaInterna, { agregada: agregar(), limite: 100 }));
    for (const c of ["viaje", "compra", "llegada"]) expect(interna.split(`opacity:var(--ver-${c}, 1)`).length, c).toBeGreaterThan(1);
    expect(interna).not.toContain("--ver-total");
    const cuadro = html(createElement(CuadroCompras, { agregada: agregar(), agrupar: "viaje", parametros: leer(), onIr: noop }));
    for (const c of ["compras", "proveedores", "lineas", "unidades", "USD", "PEN", "sin_oc", "sin_costo"]) expect(cuadro.split(`opacity:var(--ver-${c}, 1)`).length - 1, c).toBe(4);
  });

  it("el cuadro sigue la misma regla, por los grupos: abrir uno no cambia la tabla de forma", () => {
    const de = (n: number) => agregar(Array.from({ length: n }, (_, i) => filaProforma({ linea_id: `l${i}`, proveedor: { id: `p${i}`, nombre: `Proveedor ${i}`, pais: null } })));
    const cuadro = (n: number, agrupar: "viaje" | "proveedor") => html(createElement(CuadroCompras, { agregada: de(n), agrupar, parametros: leer(), onIr: noop }));
    expect(cuadro(40, "viaje")).toContain('data-marco-tabla="corta"');
    expect(cuadro(FILAS_TABLA_ENTERA, "proveedor")).toContain('data-marco-tabla="corta"');
    const larga = cuadro(FILAS_TABLA_ENTERA + 1, "proveedor");
    expect(larga).toContain('data-marco-tabla="larga"');
    expect(larga.slice(larga.indexOf("<tfoot"))).toContain("Hay más filas");
  });

  it("volver al cuadro: solo se usa un lugar guardado con la forma esperada", () => {
    const lugar = { abiertas: [VIAJE.v269901], pagina: 640, tabla: 0, href: "/compras/proformas?vista=interna" };
    expect(leerLugarCuadro({ __NA: true, [LUGAR_CUADRO]: lugar })).toEqual(lugar);
    for (const x of [null, undefined, "x", {}, { [LUGAR_CUADRO]: null }, { [LUGAR_CUADRO]: { ...lugar, abiertas: "x" } }, { [LUGAR_CUADRO]: { ...lugar, pagina: undefined } }]) expect(leerLugarCuadro(x)).toBeNull();
  });
});

describe("lo que explica la pantalla (QA E1)", () => {
  it("la ayuda del total nombra el detalle del viaje, además del Registro", () => {
    expect(AYUDA_TOTAL).toMatch(/detalle de un viaje en Viajes y embarques/);
    expect(AYUDA_TOTAL).toMatch(/COSTO y POR_PROVEEDOR del Excel del Registro/);
  });

  it("junto a «Proforma del viaje», solo si hay canceladas", () => {
    expect(textoCanceladasViaje(0)).toBeNull();
    expect(textoCanceladasViaje(20)).toBe("Este viaje tiene 20 unidades canceladas. Aquí cuentan en las unidades y el costo; la Proforma las descuenta.");
    expect(textoCanceladasViaje(1)).toBe("Este viaje tiene 1 unidad cancelada. Aquí cuenta en las unidades y el costo; la Proforma la descuenta.");
  });

  it("sin líneas: dice si es el viaje el que no tiene compras, y no los demás filtros", () => {
    const titulo = (viaje: string | null, filas = filasProforma()) => textoSinLineas(filas, viaje).titulo;
    expect(titulo("80000000-0000-4000-8000-000000000009")).toBe("Este viaje no tiene compras.");
    expect(titulo(VIAJE.v269901)).toBe("No hay líneas con estos filtros.");
    expect(titulo(null)).toBe("No hay líneas con estos filtros.");
    expect(titulo("sin_viaje")).toBe("No hay líneas con estos filtros.");
    expect(titulo("sin_viaje", filasProforma().filter((f) => f.viaje !== null))).toBe("No hay compras sin viaje.");
    expect(titulo(VIAJE.v269901, [])).toBe("Todavía no hay compras registradas.");
  });
});

describe("la página", () => {
  const panel = (consulta: string, viajeActivoInicial: string | null = null) => {
    navegacion.consulta = consulta;
    return html(createElement(ProformasPanel, { perfilId: "p", viajeActivoInicial }));
  };

  it("dos pestañas: ni la externa ni un PDF se anuncian como hechos; carga con su aviso", () => {
    const h = panel("");
    expect([...h.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(["Compras por viaje", "Proforma interna"]);
    expect(h).toContain("Todavía no reemplaza la proforma de COTBV: faltan sus fotos, PDF, PVP y CV.");
    expect(h).toContain("Cargando las compras");
    expect(h).not.toContain("Viaje activo");
    expect(h).not.toMatch(/externa/i);
  });

  it("la interna trae la barra del viaje activo; un viaje del enlace que no está en la lista no se ve como «Todos los viajes»", () => {
    expect(panel("vista=interna", "sin_viaje")).toMatch(/Viaje activo[\s\S]*<option value="sin_viaje" selected="">Sin viaje<\/option>/);
    expect(panel(`vista=interna&viaje=${VIAJE.v269901}`, "todos")).toMatch(new RegExp(`<option value="${VIAJE.v269901}" selected="">…</option>`));
  });

  it("menú: después de Viajes y embarques, ancha y para los cuatro roles", () => {
    const links = NAV_SECTIONS.find((s) => s.title === "Compras")!.links;
    const i = links.findIndex((l) => l.href === "/compras/proformas");
    expect(links[i]).toEqual({ href: "/compras/proformas", label: "Proformas", ancho: "amplio" });
    expect(links[i - 1].href).toBe("/compras/agrupadores");
    for (const rol of ["admin", "planner", "comprador", "gerente_compras"] as const) expect(puedeVerRuta(rol, "/compras/proformas"), rol).toBe(true);
  });
});

describe("estático", () => {
  const leerArchivo = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
  const archivos = [
    ...readdirSync("src/components/proformas").map((f) => `src/components/proformas/${f}`),
    ...readdirSync("src/app/(app)/compras/proformas").map((f) => `src/app/(app)/compras/proformas/${f}`),
    "src/lib/proformas/excel.ts",
    "src/lib/proformas/use-proformas.ts",
  ];
  const codigo = (f: string) => leerArchivo(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

  it("R-2 · ninguna pieza de la pantalla ni del Excel suma importes ni convierte monedas", () => {
    for (const f of archivos) expect(codigo(f), f).not.toMatch(/\.reduce\(|\+=|importe\.USD[^\n]*\+[^\n]*importe\.PEN|tipo_cambio|parametros_teoricos/);
  });

  it("§8.1 · nada de PVP, CV, margen ni FOB, salvo la frase que dice que faltan", () => {
    for (const f of archivos) expect(codigo(f).replace("faltan sus fotos, PDF, PVP y CV.", ""), f).not.toMatch(/pvp|\bcv\b|margen|markup|\bfob\b/i);
  });

  it("solo tokens del tema, SheetJS bajo demanda y nada de Supabase", () => {
    for (const f of archivos) {
      expect(codigo(f), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(?:bg|text|border)-(?:red|green|blue|yellow|gray|slate|zinc|amber|white|black)\b/);
      expect(codigo(f), f).not.toMatch(/from "xlsx"|supabase/);
    }
  });
});
