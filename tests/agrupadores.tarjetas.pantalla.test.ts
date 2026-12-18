import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fechaPantalla, instantePantalla } from "../src/lib/formato";
import { DetalleEmbarque } from "../src/components/compras/agrupadores/detalle-embarque";
import { DialogoValidar } from "../src/components/compras/agrupadores/dialogo-validar";
import { ListaTarjetas } from "../src/components/compras/agrupadores/lista-tarjetas";
import { PorIngresar } from "../src/components/compras/agrupadores/por-ingresar";
import { TarjetaEmbarque, TarjetaSinEmbarque } from "../src/components/compras/agrupadores/tarjeta-embarque";
import { consultaAgrupadores, leerParametrosAgrupadores, PARAMETROS_AGRUPADORES_VACIOS, type ParametrosAgrupadores } from "../src/components/compras/agrupadores/vista-agrupadores";
import {
  cifraSinEmbarque,
  conteosPendiente,
  desgloseMarca,
  desgloseMes,
  filtrarTarjetas,
  muestraSinEmbarque,
  opcionesMesIngreso,
  partesCabecera,
  pasaPendiente,
  porIngresarDetalle,
  posicionSinEmbarque,
  puntosMiniLinea,
  resumenTarjetas,
  subtituloTarjeta,
  textoConfirmarValidacion,
  textoErrorValidacion,
  textoEstadoTarjeta,
  textoHistorialValidacion,
  textoPorIngresar,
  textoSinEmbarque,
  textoValidacion,
} from "../src/components/compras/agrupadores/vista-tarjetas";
import type { AsignacionApi, EmbarqueApi, EmbarqueDetalleApi, IngresoEmbarqueApi, SinEmbarqueApi, ValidacionEmbarqueApi, ValidacionHistorialApi } from "../src/lib/compras/agrupadores/tipos-api";
import { asignacionApiL1Nov, embarqueApi261101, embarqueDetalleApi261101, EMBARQUE_AGR, PAQUETE_AGR, PERFIL_AGR } from "./agrupadores.fixture";

/**
 * 08f T3 (frontend): la pestaña Embarques en tarjetas (§5.1), el bloque «Por ingresar» y la barra de validación del detalle (§5.2). Lógica
 * pura y render estático con los casos sintéticos (embarques 261101 y 261102, «Proveedor Norte», «Taller Lima Centro»), sin red ni navegador.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const sinHacer = async () => {};
const HOY = "2026-12-04";

const ingreso = (op: Partial<IngresoEmbarqueApi> = {}): IngresoEmbarqueApi => ({ ...embarqueApi261101().ingreso, ...op });
const embarque = (op: Partial<EmbarqueApi> = {}, ing: Partial<IngresoEmbarqueApi> = {}): EmbarqueApi => ({ ...embarqueApi261101(), ...op, ingreso: ingreso(ing) });
const validacion = (op: Partial<ValidacionEmbarqueApi> = {}): ValidacionEmbarqueApi => ({
  id: "b0a70000-0000-4000-8000-000000000001",
  // 4-dic 15:00 UTC = 4-dic 10:00 en Lima.
  validado_at: "2026-12-04T15:00:00.000Z",
  por: { perfil_id: PERFIL_AGR.a, nombre: "Admin A" },
  revision: 1,
  unidades: 300,
  nota: null,
  vigente: true,
  desactualizada_por: null,
  ...op,
});
const P = (op: Partial<ParametrosAgrupadores> = {}): ParametrosAgrupadores => ({ ...PARAMETROS_AGRUPADORES_VACIOS, ...op });

// Cuatro embarques: con pendiente (nov), retrasado con pendiente en mar-27, vacío (sin pendiente) y cancelado.
const e1 = embarque();
const e2 = embarque(
  { id: EMBARQUE_AGR.e261201, codigo: "261102", nombre: "Contenedor Norte", proveedores: [{ id: "p-n", nombre: "Proveedor Norte" }], responsable_efectivo: null, periodo_llegada: "2027-03" },
  { por_ingresar: 12400, asignadas: 15000, por_mes: [{ mes: "2027-03", unidades: 10000, posibles: 0, paquetes: [] }, { mes: "2027-04", unidades: 2400, posibles: 0, paquetes: ["T2"] }], primer_mes: "2027-03", estado: "retrasado", en_cd_desde: "2026-03-12", ocs: ["OC-77"] },
);
const vacio = embarque({ id: EMBARQUE_AGR.e270301, codigo: "270301", nombre: "Planificado vacío", periodo_llegada: "2027-05" }, { por_ingresar: 0, asignadas: 0, por_mes: [], por_marca: [], primer_mes: null, estado: "sin_pendientes", ocs: [] });
const cancelado = embarque({ id: EMBARQUE_AGR.l261102, codigo: "261199", nombre: "Cancelado", estado: "cancelado", periodo_llegada: "2026-10" }, { por_ingresar: 0, estado: "cancelado", por_mes: [], ocs: [] });
const lista = [e1, e2, vacio, cancelado];
const sinEmb: SinEmbarqueApi = { por_ingresar: 150, compras: 4, por_mes: [{ mes: "2026-11", unidades: 150 }], compras_vencidas: 0, unidades_vencidas: 0 };

describe("filtros de las tarjetas (§5.1)", () => {
  it("el chip de pendiente: Con pendiente y Sin pendiente excluyen los cancelados; Cancelados y Todos", () => {
    expect(lista.filter((e) => pasaPendiente(e, "con")).map((e) => e.codigo)).toEqual(["261101", "261102"]);
    expect(lista.filter((e) => pasaPendiente(e, "sin")).map((e) => e.codigo)).toEqual(["270301"]);
    expect(lista.filter((e) => pasaPendiente(e, "cancelados")).map((e) => e.codigo)).toEqual(["261199"]);
    expect(lista.filter((e) => pasaPendiente(e, "todos"))).toHaveLength(4);
  });

  it("por defecto se ve Con pendiente; el mes filtra por los meses con pendiente o por la llegada si no tiene; el texto busca también en las OCs", () => {
    expect(filtrarTarjetas(lista, P(), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["261101", "261102"]);
    expect(filtrarTarjetas(lista, P({ mesIngreso: "2027-04" }), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["261102"]);
    expect(filtrarTarjetas(lista, P({ pendiente: "todos", mesIngreso: "2027-05" }), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["270301"]);
    expect(filtrarTarjetas(lista, P({ q: "oc-77" }), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["261102"]);
    expect(filtrarTarjetas(lista, P({ q: "proveedor norte" }), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["261102"]);
    // «Mis embarques» sigue filtrando por el responsable efectivo.
    expect(filtrarTarjetas(lista, P(), PERFIL_AGR.c1, true).map((e) => e.codigo)).toEqual(["261101"]);
  });

  it("cada chip cuenta sus tarjetas con el resto de filtros; el selector de mes ofrece solo meses con pendiente (y conserva el elegido)", () => {
    expect(conteosPendiente(lista, P(), PERFIL_AGR.c1, false)).toEqual({ con: 2, sin: 1, cancelados: 1, todos: 4 });
    expect(conteosPendiente(lista, P({ mesIngreso: "2027-03" }), PERFIL_AGR.c1, false)).toEqual({ con: 1, sin: 0, cancelados: 0, todos: 1 });
    // Ni la llegada del vacío (may-2027) ni la del cancelado (oct-2026): solo meses con unidades por ingresar.
    expect(opcionesMesIngreso(lista, null)).toEqual(["2026-11", "2027-03", "2027-04"]);
    expect(opcionesMesIngreso([{ ...cancelado, ingreso: { ...cancelado.ingreso, por_mes: [{ mes: "2026-10", unidades: 5, posibles: 0, paquetes: [] }] } }], null)).toEqual([]);
    expect(opcionesMesIngreso([e1], "2028-01")).toEqual(["2026-11", "2028-01"]);
  });

  it("el chip y el mes viajan a la URL sin escribir el valor por defecto, y vuelven igual", () => {
    expect(consultaAgrupadores(P())).toBe("");
    const p = P({ pendiente: "cancelados", mesIngreso: "2027-03", q: "norte" });
    const q = consultaAgrupadores(p);
    expect(q).toContain("pendiente=cancelados");
    expect(q).toContain("mes=2027-03");
    expect(leerParametrosAgrupadores((k) => new URLSearchParams(q).get(k))).toEqual(p);
    expect(leerParametrosAgrupadores((k) => new URLSearchParams("pendiente=zzz&mes=2027-13").get(k))).toEqual(PARAMETROS_AGRUPADORES_VACIOS);
  });
});

describe("cabecera y textos de la tarjeta", () => {
  it("la cabecera suma lo de la lista filtrada: con pendiente, por ingresar, retrasados, vencidos, validados (desactualizados) y k'", () => {
    const conValidacion = [{ ...e1, validacion: validacion() }, { ...e2, validacion: validacion({ vigente: false, desactualizada_por: "contenido" }) }, vacio, cancelado];
    const r = resumenTarjetas(conValidacion);
    expect(r).toEqual({ total: 4, conPendiente: 2, porIngresar: 12700, sinOc: 0, retrasados: 1, vencidos: 0, validados: 2, desactualizados: 1 });
    const c = partesCabecera(r, "2026-11");
    expect(c.destacado).toBe("2 embarques con pendiente · 12,700 u por ingresar");
    expect(c.resto).toEqual(["1 retrasado", "0 con ingreso vencido", "2 validados (1 desactualizado)", "Stock cargado hasta nov-2026"]);
    expect(partesCabecera(resumenTarjetas([]), null).resto.at(-1)).toBe("Sin stock cargado");
    // Con «Sin pendiente» o «Cancelados» no hay nada que sumar: «N embarques» a secas.
    expect(partesCabecera(resumenTarjetas([vacio]), "2026-11", "sin")).toEqual({ destacado: "1 embarque", resto: ["0 validados", "Stock cargado hasta nov-2026"] });
    expect(partesCabecera(resumenTarjetas([cancelado, cancelado]), null, "cancelados").destacado).toBe("2 embarques");
    expect(partesCabecera(resumenTarjetas([e1]), null, "todos").destacado).toBe("1 embarque con pendiente · 300 u por ingresar");
  });

  it("una sola insignia con texto: «Retrasado · en CD desde 12-mar-26» y las demás con su etiqueta", () => {
    expect(fechaPantalla("2026-03-12")).toBe("12-mar-26");
    expect(textoEstadoTarjeta(e2.ingreso)).toBe("Retrasado · en CD desde 12-mar-26");
    expect(textoEstadoTarjeta(e1.ingreso)).toBe("Ingreso pendiente (Por recibir)");
    expect(textoEstadoTarjeta({ estado: "ingreso_vencido", en_cd_desde: null })).toBe("Ingreso vencido");
  });

  it("subtítulo: OCs hasta 3 y «+N», proveedores hasta 2 y «+N», y Local o el viaje", () => {
    const muchas = embarque({ tipo: "local", viaje: null, proveedores: [{ id: "1", nombre: "Proveedor Norte" }, { id: "2", nombre: "Taller Lima Centro" }, { id: "3", nombre: "Otro" }] }, { ocs: ["A", "B", "C", "D", "E"] });
    expect(subtituloTarjeta(muchas)).toEqual(["OCs A, B, C +2", "Proveedor Norte, Taller Lima Centro +1", "Local"]);
    expect(subtituloTarjeta(e1)).toEqual(["OC C-000101", "Feria Sur", "Viaje 261001"]);
  });

  it("cifras y desglose: parcial «de 15,000», meses con su paquete, 3 marcas y «otras»; lo sin OC emitida suma (08o)", () => {
    expect(textoPorIngresar(e2.ingreso)).toEqual({ cifra: "12,400 u", de: "de 15,000", sinOc: null });
    expect(textoPorIngresar(e1.ingreso)).toEqual({ cifra: "300 u", de: null, sinOc: null });
    expect(desgloseMes(e2.ingreso)).toEqual(["mar-2027 · 10,000 u", "abr-2027 · 2,400 u (paquete T2)"]);
    const marcas = ingreso({ por_marca: [{ etiqueta: "ALFA", unidades: 500, posibles: 0 }, { etiqueta: "BETA", unidades: 400, posibles: 0 }, { etiqueta: "GAMA", unidades: 300, posibles: 0 }, { etiqueta: "DELTA", unidades: 200, posibles: 0 }, { etiqueta: "Otras", unidades: 100, posibles: 0 }] });
    expect(desgloseMarca(marcas)).toEqual(["ALFA · 500 u", "BETA · 400 u", "GAMA · 300 u", "otras 300 u"]);
    // 08o: desaparece «+ 2,000 u sin OC emitida (no cuentan)»: lo sin OC emitida suma a la cifra grande y se dice debajo.
    expect(textoPorIngresar(ingreso({ borrador: 2000 }))).toEqual({ cifra: "2,300 u", de: null, sinOc: "de ellas 2,000 sin OC emitida" });
    expect(textoPorIngresar(ingreso()).sinOc).toBeNull();
  });

  it("mini línea de tiempo: lleno si ya pasó, hueco si es futuro, «—» en el arribo de un local; Stock resaltado", () => {
    const puntos = puntosMiniLinea(e1, "2026-11-06");
    expect(puntos.map((p) => p.etiqueta)).toEqual(["Zarpe", "Arribo", "CD", "Inicio op.", "Stock"]);
    expect(puntos[0]).toMatchObject({ forma: "lleno", fecha: "25-oct-26" });
    expect(puntos[2]).toMatchObject({ forma: "hueco", fecha: "20-nov-26" });
    expect(puntos[4].resaltado).toBe(true);
    const local = puntosMiniLinea(embarque({ tipo: "local", viaje: null }), "2026-11-06");
    expect(local[1]).toMatchObject({ forma: "no_aplica", fecha: "—" });
    // Ya pasado el Ingreso CD (el embarque que «llegó pero no entró al stock»).
    expect(puntosMiniLinea(e1, HOY)[2].forma).toBe("lleno");
  });

  it("validación: «✓ Validado por X el 04-dic-26» (hora de Lima), «· cambió después» en ámbar con el motivo aparte, «Sin validar» y tachada si está cancelado", () => {
    expect(instantePantalla("2026-12-05T03:00:00.000Z", false)).toBe("04-dic-26");
    expect(textoValidacion(null)).toEqual({ texto: "Sin validar", tono: "neutro", tachado: false, motivo: null });
    expect(textoValidacion(validacion())).toEqual({ texto: "✓ Validado por Admin A el 04-dic-26", tono: "exito", tachado: false, motivo: null });
    expect(textoValidacion(validacion({ vigente: false, desactualizada_por: "revision" }))).toEqual({
      texto: "✓ Validado por Admin A el 04-dic-26 · cambió después",
      tono: "aviso",
      tachado: false,
      motivo: "Validación desactualizada: cambió el embarque después de validarlo (fechas, paquetes o asignaciones).",
    });
    expect(textoValidacion(validacion({ vigente: false, desactualizada_por: "contenido" })).motivo).toBe("Validación desactualizada: cambiaron sus compras después de validarlo (ediciones o recepciones).");
    expect(textoValidacion(validacion(), true).tachado).toBe(true);
  });
});

describe("tarjeta «Sin embarque» (§5.1)", () => {
  it("solo con unidades, en Con pendiente o Todos, sin texto ni «Mis» y si tiene el mes elegido; va al final de los que tienen pendiente", () => {
    expect(muestraSinEmbarque(sinEmb, P(), false)).toBe(true);
    expect(muestraSinEmbarque(sinEmb, P({ pendiente: "todos" }), false)).toBe(true);
    expect(muestraSinEmbarque(sinEmb, P({ pendiente: "sin" }), false)).toBe(false);
    expect(muestraSinEmbarque(sinEmb, P({ pendiente: "cancelados" }), false)).toBe(false);
    expect(muestraSinEmbarque(sinEmb, P({ q: "norte" }), false)).toBe(false);
    expect(muestraSinEmbarque(sinEmb, P(), true)).toBe(false);
    expect(muestraSinEmbarque(sinEmb, P({ mesIngreso: "2027-03" }), false)).toBe(false);
    expect(muestraSinEmbarque({ ...sinEmb, por_ingresar: 0, por_mes: [] }, P(), false)).toBe(false);
    expect(posicionSinEmbarque(lista)).toBe(2);
    expect(posicionSinEmbarque([vacio])).toBe(0);
    expect(textoSinEmbarque(sinEmb)).toBe("4 compras · nov-2026 150 u");
  });
});

describe("render de las tarjetas", () => {
  it("la tarjeta es un enlace al detalle con nombre, insignia, subtítulo, cifras, desglose, mini línea y validación", () => {
    const h = html(createElement(TarjetaEmbarque, { embarque: { ...e2, validacion: validacion({ vigente: false, desactualizada_por: "revision" }) }, href: "/compras/agrupadores?embarque=x", hoy: HOY }));
    // Toda la tarjeta lleva al detalle: el título es el enlace y su ::after la cubre (08e: sin enlaces anidados).
    expect(h).toMatch(/^<div [^>]*data-embarque="261102"/);
    expect(h).toMatch(/<a [^>]*after:absolute after:inset-0[^>]*href="\/compras\/agrupadores\?embarque=x"/);
    for (const t of ["261102 · Contenedor Norte", "Retrasado · en CD desde 12-mar-26", "OC OC-77", "Proveedor Norte", "Entra al stock", "mar-2027", "Por ingresar", "12,400 u", "de 15,000", "abr-2027 · 2,400 u (paquete T2)", "Por marca o agrupación", "Zarpe", "Stock", "✓ Validado por Admin A el 04-dic-26 · cambió después", 'title="Validación desactualizada: cambió el embarque después de validarlo']) expect(h, t).toContain(t);
    expect(h).toContain('data-estado-tarjeta="retrasado"');
    expect(h).not.toMatch(/<button/);
  });

  it("un cancelado se muestra tachado; sin pendiente dice «Sin pendientes», «0 u» y «Sin validar»", () => {
    const c = html(createElement(TarjetaEmbarque, { embarque: { ...cancelado, validacion: validacion() }, href: "/x", hoy: HOY }));
    expect(c).toContain("line-through");
    expect(c).toContain("Cancelado");
    const v = html(createElement(TarjetaEmbarque, { embarque: vacio, href: "/x", hoy: HOY }));
    for (const t of ["Sin pendientes", "0 u", "may-2027", "Sin validar"]) expect(v, t).toContain(t);
  });

  it("la lista: grilla de 1/2/3 columnas, «Sin embarque» después de los que tienen pendiente y con enlace a «Sin agrupador»", () => {
    const h = html(createElement(ListaTarjetas, { embarques: lista, enlace: (e: EmbarqueApi) => `/e/${e.id}`, sinEmbarque: sinEmb, hrefSinEmbarque: "/compras/agrupadores?pestana=sin-agrupador", vacio: { titulo: "vacío" }, hoy: HOY }));
    expect(h).toContain("grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3");
    expect(h).not.toContain("overflow-x-auto");
    const iSin = h.indexOf("data-sin-embarque");
    expect(iSin).toBeGreaterThan(h.indexOf('data-embarque="261102"'));
    expect(iSin).toBeLessThan(h.indexOf('data-embarque="270301"'));
    expect(h).toContain('href="/compras/agrupadores?pestana=sin-agrupador"');
    const s = html(createElement(TarjetaSinEmbarque, { sinEmbarque: sinEmb, href: "/s" }));
    for (const t of ["Sin embarque", "Sin agrupar", "150 u por ingresar", "4 compras · nov-2026 150 u", "Sin agrupador"]) expect(s, t).toContain(t);
    // Con un mes elegido, la cifra grande es la de ese mes.
    const dosMeses: SinEmbarqueApi = { por_ingresar: 187, compras: 5, por_mes: [{ mes: "2026-11", unidades: 150 }, { mes: "2026-12", unidades: 37 }], compras_vencidas: 0, unidades_vencidas: 0 };
    expect(cifraSinEmbarque(dosMeses, null)).toBe("187 u por ingresar");
    expect(cifraSinEmbarque(dosMeses, "2026-12")).toBe("37 u por ingresar en dic-2026");
    expect(html(createElement(TarjetaSinEmbarque, { sinEmbarque: dosMeses, href: "/s", mes: "2026-12" }))).toContain("37 u por ingresar en dic-2026");
  });

  it("vacía: el texto del filtro; cargando: el aviso de carga", () => {
    const vacia = html(createElement(ListaTarjetas, { embarques: [], enlace: () => "/x", hrefSinEmbarque: "/s", vacio: { titulo: "No hay embarques con unidades por ingresar.", detalle: "Cambia el filtro a Todos para ver el resto." }, hoy: HOY }));
    expect(vacia).toContain("No hay embarques con unidades por ingresar.");
    expect(vacia).toContain("Cambia el filtro a Todos para ver el resto.");
    expect(html(createElement(ListaTarjetas, { embarques: [], enlace: () => "/x", hrefSinEmbarque: "/s", vacio: { titulo: "x" }, cargando: true }))).toContain("Cargando los embarques…");
  });
});

// ─── Detalle (§5.2) ───

const asig = (op: Omit<Partial<AsignacionApi>, "compra" | "linea"> & { compra?: Partial<AsignacionApi["compra"]>; linea?: Partial<AsignacionApi["linea"]> }): AsignacionApi => {
  const b = asignacionApiL1Nov();
  return { ...b, ...op, compra: { ...b.compra, ...op.compra }, linea: { ...b.linea, ...op.linea } };
};

const detalleConVarias = (): EmbarqueDetalleApi => {
  const d = embarqueDetalleApi261101();
  return {
    ...d,
    // El paquete 261101 tiene ingreso propio en dic-2026.
    paquetes: d.paquetes.map((p) => (p.id === PAQUETE_AGR.p261101 ? { ...p, ingreso_propio: true, periodo_ingreso: "2026-12" } : p)),
    asignaciones: [
      asig({}),
      asig({ id: "a-2", paquete_id: null, pendiente: 120, compra: { id: "c-2", numero: "C-000202", numero_oc: "OC-202", proveedor: { id: "pn", nombre: "Proveedor Norte" } }, linea: { id: "l-2", gml: "MUJER · URBANO · BLUSA", marca: "BETA", agrupacion_marca: "GRUPO B" } }),
      asig({ id: "a-3", paquete_id: null, pendiente: 30, compra: { id: "c-2", numero: "C-000202", numero_oc: "OC-202", proveedor: { id: "pn", nombre: "Proveedor Norte" } }, linea: { id: "l-2", gml: "MUJER · URBANO · BLUSA", marca: "BETA", agrupacion_marca: "GRUPO B" } }),
      // No suman: histórica y sin pendiente. El borrador suma desde 08o (sin OC emitida).
      asig({ id: "a-4", paquete_id: null, pendiente: 999, compra: { id: "c-3", numero: "C-000303", estado: "borrador" } }),
      asig({ id: "a-5", paquete_id: null, pendiente: 999, historica: true }),
      asig({ id: "a-6", paquete_id: null, pendiente: 0 }),
    ],
  };
};

describe("bloque «Por ingresar» del detalle (§5.2.1)", () => {
  it("agrupa por paquete («Sin paquete» primero) y por OC; una fila por línea y mes; el mes es el del paquete con ingreso propio", () => {
    const g = porIngresarDetalle(detalleConVarias());
    expect(g.map((x) => x.titulo)).toEqual(["Sin paquete", "Paquete 261101 · Paquete denim"]);
    // 08o (decisión 560): el borrador C-000303 entra, después de las firmes y marcado sin OC emitida (sin etapa: la API no la trajo).
    expect(g[0]).toMatchObject({
      unidades: 1149,
      posibles: 999,
      ocs: [
        { oc: "OC-202", proveedor: "Proveedor Norte", unidades: 150, sinOc: null, filas: [{ gml: "MUJER · URBANO · BLUSA", marca: "GRUPO B", unidades: 150, mes: "2026-11" }] },
        { oc: "C-000303", unidades: 999, sinOc: { etapa: null } },
      ],
    });
    expect(g[1].ocs[0]).toMatchObject({ oc: "C-000101", filas: [{ marca: "ALFA", unidades: 300, mes: "2026-12" }] });
    // Excluye históricas y lo ya recibido (los borradores, desde 08o, suman).
    expect(g.reduce((s, x) => s + x.unidades, 0)).toBe(1449);
  });

  it("el bloque muestra cifras, desglose y las filas con GML, marca, unidades y mes", () => {
    const h = html(createElement(PorIngresar, { embarque: detalleConVarias() }));
    for (const t of ["Por ingresar", "Entra al stock", "Sin paquete", "OC OC-202", "Proveedor Norte", "MUJER · URBANO · BLUSA", "GRUPO B", "150 u · nov-2026", "Paquete 261101 · Paquete denim", "300 u · dic-2026", "Ingreso pendiente (Por recibir)"]) expect(h, t).toContain(t);
    const sinNada = html(createElement(PorIngresar, { embarque: { ...embarqueDetalleApi261101(), asignaciones: [], ingreso: ingreso({ por_ingresar: 0, por_mes: [], por_marca: [], estado: "sin_pendientes" }) } }));
    expect(sinNada).toContain("Este embarque no trae nada por ingresar.");
  });
});

describe("barra de validación del detalle (§5.2.2, §5.3)", () => {
  const props = { opciones: null, viajes: [], asignables: [], perfilId: PERFIL_AGR.c1, codigosEmbarque: [], codigosPaquete: [], hrefViaje: (id: string) => `/v/${id}`, onRecargar: sinHacer, onMensaje: noop };
  const historial: ValidacionHistorialApi[] = [
    { id: "v2", validado_at: "2026-12-04T15:00:00.000Z", por: { perfil_id: PERFIL_AGR.a, nombre: "Admin A" }, revision: 1, unidades: 300, resumen: [{ mes: "2026-11", unidades: 300 }], nota: "Cuadra con Por recibir", fin: null, fin_at: null, fin_por: null },
    { id: "v1", validado_at: "2026-12-01T15:00:00.000Z", por: { perfil_id: PERFIL_AGR.a, nombre: "Admin A" }, revision: 0, unidades: 250, resumen: [], nota: null, fin: "reemplazada", fin_at: "2026-12-04T15:00:00.000Z", fin_por: { perfil_id: PERFIL_AGR.a, nombre: "Admin A" } },
  ];

  it("sin validar: admin y planner ven «Validar contra Por recibir»; el comprador ve el texto sin botones", () => {
    for (const rol of ["admin", "planner"] as const) {
      const h = html(createElement(DetalleEmbarque, { ...props, embarque: embarqueDetalleApi261101(), rol }));
      expect(h, rol).toContain("Validación contra Por recibir");
      expect(h, rol).toContain("Sin validar");
      expect(h, rol).toContain("Validar contra Por recibir</button>");
    }
    const c = html(createElement(DetalleEmbarque, { ...props, embarque: embarqueDetalleApi261101(), rol: "comprador" }));
    expect(c).toContain("Sin validar");
    expect(c).not.toMatch(/Validar contra Por recibir<\/button>|Volver a validar|Quitar validación/);
  });

  it("validada y desactualizada: el texto en ámbar, «Volver a validar», «Quitar validación», la nota y el historial", () => {
    const e = { ...embarqueDetalleApi261101(), validacion: validacion({ nota: "Cuadra con Por recibir", vigente: false, desactualizada_por: "contenido" as const }), validaciones: historial };
    const h = html(createElement(DetalleEmbarque, { ...props, embarque: e, rol: "planner" }));
    for (const t of ["✓ Validado por Admin A el 04-dic-26 · cambió después", "Validación desactualizada: cambiaron sus compras después de validarlo (ediciones o recepciones). Revisa las cifras y vuelve a validar.", "Nota: “Cuadra con Por recibir”", "Volver a validar", "Quitar validación", "Ver el historial de validaciones (2)"]) expect(h, t).toContain(t);
    const comprador = html(createElement(DetalleEmbarque, { ...props, embarque: e, rol: "comprador" }));
    expect(comprador).toContain("cambió después");
    expect(comprador).not.toMatch(/Volver a validar|Quitar validación/);
  });

  it("cancelado con validación abierta: tachada, no se puede validar pero sí quitar", () => {
    const e = { ...embarqueDetalleApi261101(), estado: "cancelado" as const, validacion: validacion() };
    const h = html(createElement(DetalleEmbarque, { ...props, embarque: e, rol: "admin" }));
    expect(h).toContain("Quitar validación");
    expect(h).not.toMatch(/Volver a validar|Validar contra Por recibir<\/button>/);
    expect(h).toMatch(/line-through[^"]*" data-validacion="vigente"/);
  });

  it("historial: quién validó, cuánto, la nota y cómo terminó", () => {
    expect(textoHistorialValidacion(historial[0])).toEqual({ titulo: "Validado por Admin A · 04-dic-26 10:00", detalle: "300 u por ingresar (nov-2026 300) · “Cuadra con Por recibir”", fin: "Vigente (abierta)" });
    expect(textoHistorialValidacion(historial[1]).fin).toBe("Reemplazada por otra validación · 04-dic-26 10:00");
    expect(textoHistorialValidacion({ ...historial[1], fin: "quitada" }).fin).toBe("Quitada por Admin A · 04-dic-26 10:00");
  });

  it("el diálogo confirma las cifras que se ven, con nota opcional; sin pendiente, que no trae nada", () => {
    expect(textoConfirmarValidacion(e2)).toBe("Confirmas que el embarque 261102 coincide con Por recibir: 12,400 u por ingresar (mar-2027 10,000 · abr-2027 2,400).");
    expect(textoConfirmarValidacion(vacio)).toBe("Confirmas que el embarque 270301 no trae nada por ingresar.");
    const h = html(createElement(DialogoValidar, { embarque: e2, revalidar: false, onValidado: noop, onConflicto: noop, onCerrar: noop }));
    for (const t of ["Validar el embarque 261102", "12,400 u por ingresar", "Nota (opcional)", 'maxLength="200"', ">Validar</button>", "Cancelar"]) expect(h, t).toContain(t);
    expect(html(createElement(DialogoValidar, { embarque: e2, revalidar: true, onValidado: noop, onConflicto: noop, onCerrar: noop }))).toContain("Volver a validar el embarque 261102");
  });

  it("cada 409 tiene su texto claro; un error sin código muestra el del servidor", () => {
    const t = (op: "validar" | "quitar", codigo: string) => textoErrorValidacion(op, { mensaje: "Error 409", codigo });
    expect(t("validar", "agrupador_cambio")).toContain("Otra persona cambió el embarque");
    expect(t("validar", "validacion_cambio")).toBe("El contenido del embarque cambió desde que lo viste: revisa y vuelve a validar.");
    expect(t("quitar", "validacion_cambio")).toContain("Alguien validó de nuevo o quitó la validación");
    expect(t("validar", "no_editable")).toContain("cancelado");
    expect(t("quitar", "sin_validacion")).toBe("Este embarque ya no tiene una validación abierta: recarga.");
    expect(t("validar", "conflicto_reintentar")).toContain("Vuelve a intentarlo");
    expect(textoErrorValidacion("validar", { mensaje: "Sin permiso.", codigo: null })).toBe("Sin permiso.");
  });
});
