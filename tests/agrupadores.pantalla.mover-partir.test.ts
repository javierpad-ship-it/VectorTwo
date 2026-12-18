import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DetalleEmbarque } from "../src/components/compras/agrupadores/detalle-embarque";
import { SelectorMoverOPartir } from "../src/components/compras/agrupadores/dialogo-mover-o-partir";
import { FormularioMoverOc, recargarConOpciones } from "../src/components/compras/agrupadores/dialogo-mover-oc";
import { DialogoPartir, FilaOcPartir } from "../src/components/compras/agrupadores/dialogo-partir";
import { pideRelectura } from "../src/components/compras/agrupadores/vista-errores";
import { EventoAgrupador } from "../src/components/compras/agrupadores/historial";
import { ListaTarjetas } from "../src/components/compras/agrupadores/lista-tarjetas";
import { TarjetaEmbarque } from "../src/components/compras/agrupadores/tarjeta-embarque";
import { VistaPreviaMoverPartir } from "../src/components/compras/agrupadores/vista-previa-mover-partir";
import {
  avisosParaPantalla,
  comprasDe,
  cuerpoMoverOc,
  cuerpoPartir,
  destinosMover,
  estadoOcPartir,
  etiquetaDestino,
  filtrarPartir,
  focoDelErrorPartir,
  formEmbarqueInicial,
  formPaqueteInicial,
  kPrimaParaPartir,
  marcarOcPartir,
  nombreParteDos,
  nombreTandaPropuesto,
  ocsDelEmbarque,
  ocsParaPartir,
  paquetesDestino,
  planParaPantalla,
  puedeMoverOPartir,
  puedePartir,
  resumenPartir,
  responsablePropuesto,
  rotuloCompra,
  textoEfecto,
  textoExitoMover,
  textoExitoPartir,
  textoOrigenSinPendiente,
  textoTotalMover,
  textoTotalPartir,
  titularMover,
  titularPartir,
} from "../src/components/compras/agrupadores/vista-mover-partir";
import type {
  AsignableApi,
  AsignacionApi,
  EmbarqueApi,
  EmbarqueDetalleApi,
  EventoAgrupadorApi,
  OpcionesAgrupadoresApi,
  VistaMoverOcApi,
  VistaPartirApi,
} from "../src/lib/compras/agrupadores/tipos-api";
import { asignacionApiL1Nov, COMPRA_AGR, embarqueApi261101, embarqueDetalleApi261101, EMBARQUE_AGR, PAQUETE_AGR, PERFIL_AGR, PROVEEDOR_AGR, VIAJE_AGR } from "./agrupadores.fixture";

/**
 * 08m T3 (frontend): «Mover o partir…» en la tarjeta y en el detalle del embarque, el selector, los diálogos «Mover OC a otro embarque» y
 * «Partir ingreso» (OCs plegadas, buscador, total al pie, responsable propuesto solo si es asignable), la vista previa con «se numera al
 * aplicar» y el historial. Lógica pura y render estático con casos sintéticos («Proveedor Norte», «Feria Sur», «Taller Lima Centro»), sin red.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const sinHacer = async () => {};
const HOY = "2026-12-16";
const uuid = (grupo: string, n: number) => `b0${grupo}0000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const asignables: AsignableApi[] = [
  { perfil_id: PERFIL_AGR.c1, nombre: "Comprador C1", email: "c1@ejemplo.com", rol: "comprador" },
  { perfil_id: PERFIL_AGR.c2, nombre: "Comprador C2", email: "c2@ejemplo.com", rol: "comprador" },
];

// ─── Casos ───
// 261101 (nov-2026): OC 4501 con DENIM 300 en el paquete 261101 y POLO 500 sin paquete (100 ya ingresadas, estimado); C-000102 en borrador
// sin OC (CASACA 120); OC 4503 que ya ingresó todo (200 de 200); y una asignación histórica de C-000104 que no sale.
const compra4501 = { ...asignacionApiL1Nov().compra, numero_oc: "4501" };
const a1 = (): AsignacionApi => ({ ...asignacionApiL1Nov(), compra: compra4501 });
const a2 = (): AsignacionApi => ({
  ...asignacionApiL1Nov(),
  id: uuid("b9", 2),
  paquete_id: null,
  unidades: 500,
  recibidas: 100,
  pendiente: 400,
  compra: compra4501,
  linea: { ...asignacionApiL1Nov().linea, id: uuid("b7", 2), gml: "MUJER · URBANO · POLO", marca: "BETA" },
});
const a3 = (): AsignacionApi => ({
  ...asignacionApiL1Nov(),
  id: uuid("b9", 3),
  paquete_id: null,
  unidades: 120,
  recibidas: 0,
  pendiente: 120,
  compra: { ...asignacionApiL1Nov().compra, id: COMPRA_AGR.c102, numero: "C-000102", numero_oc: null, estado: "borrador", proveedor: { id: PROVEEDOR_AGR.taller, nombre: "Taller Lima Centro" } },
  linea: { ...asignacionApiL1Nov().linea, id: uuid("b7", 3), gml: "HOMBRE · CASUAL · CASACA", marca: "GAMMA" },
});
const a4 = (): AsignacionApi => ({
  ...asignacionApiL1Nov(),
  id: uuid("b9", 4),
  paquete_id: null,
  unidades: 200,
  recibidas: 200,
  pendiente: 0,
  compra: { ...asignacionApiL1Nov().compra, id: COMPRA_AGR.c103, numero: "C-000103", numero_oc: "4503", proveedor: { id: PROVEEDOR_AGR.norte, nombre: "Proveedor Norte" } },
  linea: { ...asignacionApiL1Nov().linea, id: uuid("b7", 4), gml: "NIÑO · URBANO · JOGGER", marca: "DELTA" },
});
const historica = (): AsignacionApi => ({ ...a4(), id: uuid("b9", 5), historica: true, compra: { ...a4().compra, id: uuid("a6", 104), numero: "C-000104", numero_oc: "4504", estado: "recibida" } });

const detalle = (op: Partial<EmbarqueDetalleApi> = {}): EmbarqueDetalleApi => ({
  ...embarqueDetalleApi261101(),
  asignaciones: [a1(), a2(), a3(), a4(), historica()],
  ingreso: { ...embarqueApi261101().ingreso, por_ingresar: 700, asignadas: 1000, borrador: 120 },
  ...op,
});

const E270301 = EMBARQUE_AGR.e270301;
const E_RECIBIDO = uuid("a4", 9);
const opciones = (): OpcionesAgrupadoresApi => ({
  viajes: [
    { id: VIAJE_AGR.v261001, codigo: "261001", nombre: "Feria Sur · oct-2026", estado: "abierto", fecha_inicio: "2026-10-05" },
    { id: uuid("a3", 2), codigo: "260901", nombre: "Taller Lima · sep-2026", estado: "cerrado", fecha_inicio: "2026-09-05" },
  ],
  // La API los da por mes descendente: el diálogo los reordena.
  embarques: [
    { id: E270301, codigo: "270301", nombre: "Contenedor Sur", tipo: "importacion", estado: "en_transito", periodo_llegada: "2027-03", viaje_id: uuid("a3", 2), revision: 4, origen: "California" },
    { id: EMBARQUE_AGR.e261201, codigo: "261201", nombre: "Dic-26 · Feria Sur", tipo: "importacion", estado: "planificado", periodo_llegada: "2026-12", viaje_id: VIAJE_AGR.v261001, revision: 0, origen: null },
    { id: EMBARQUE_AGR.e261101, codigo: "261101", nombre: "Nov-26 · Feria Sur", tipo: "importacion", estado: "planificado", periodo_llegada: "2026-11", viaje_id: VIAJE_AGR.v261001, revision: 1 },
    { id: EMBARQUE_AGR.l261102, codigo: "261102", nombre: "Local nov-26", tipo: "local", estado: "cancelado", periodo_llegada: "2026-11", viaje_id: null, revision: 2 },
    { id: E_RECIBIDO, codigo: "261104", nombre: "Contenedor recibido", tipo: "importacion", estado: "recibido", periodo_llegada: "2026-11", viaje_id: null, revision: 3 },
  ],
  paquetes: [
    { id: uuid("a5", 7), embarque_id: E270301, codigo: "270301", nombre: "Tanda única", estado: "abierto", periodo_ingreso: "2027-04" },
    { id: uuid("a5", 8), embarque_id: E270301, codigo: "270302", nombre: "Resto", estado: "abierto", periodo_ingreso: null },
    { id: uuid("a5", 9), embarque_id: E270301, codigo: "270303", nombre: "Cancelado", estado: "cancelado", periodo_ingreso: null },
  ],
  asignables,
  puertos: [],
});

const vistaMover = (): VistaMoverOcApi => ({
  operacion: "pasar_pendientes",
  huella_plan: "a".repeat(64),
  compras_afectadas: 1,
  lineas: 2,
  unidades_movidas: 700,
  movimientos: [
    {
      compra_numero: "C-000101",
      linea: "DENIM · ALFA",
      de: { periodo: "2026-11", embarque: { id: EMBARQUE_AGR.e261101, codigo: "261101" }, paquete: { id: PAQUETE_AGR.p261101, codigo: "261101" } },
      a: { periodo: "2027-03", embarque: { id: E270301, codigo: "270301" }, paquete: null },
      unidades: 300,
    },
  ],
  avisos: [
    { aviso: "viaje_cerrado", detalle: "El viaje 260901 está cerrado: igual se registra." },
    { aviso: "queda_lo_ingresado", detalle: "En 261101 quedan 100 u de la OC 4501 que ya ingresaron (estimado)." },
    { aviso: "validacion_caduca", detalle: "La validación de 261101 contra Por recibir quedará desactualizada." },
  ],
  destino: { id: E270301, codigo: "270301", nombre: "Contenedor Sur", tipo: "importacion", viaje: "260901", paquete: null, mes: "2027-03" },
  ocs: [{ compra_id: COMPRA_AGR.c101, numero: "C-000101", numero_oc: "4501", rotulo: "OC 4501", proveedor: "Feria Sur", estado: "confirmada", lineas: 2, unidades_mueven: 700, unidades_quedan: 100, quedan_estimadas: true, meses_antes: ["2026-11"], mes_despues: "2027-03", paquetes_antes: ["261101"] }],
  efecto: [
    { embarque_id: EMBARQUE_AGR.e261101, codigo: "261101", por_ingresar_antes: 700, por_ingresar_despues: 0, posibles_antes: 0, posibles_despues: 0, por_mes_despues: [], validacion_caduca: true },
    { embarque_id: E270301, codigo: "270301", por_ingresar_antes: 300, por_ingresar_despues: 1000, posibles_antes: 0, posibles_despues: 0, por_mes_despues: [{ mes: "2027-03", unidades: 1000, posibles: 0 }], validacion_caduca: false },
  ],
});

const vistaPartirEmbarque = (): VistaPartirApi => ({
  operacion: "pasar_pendientes",
  huella_plan: "b".repeat(64),
  compras_afectadas: 1,
  lineas: 1,
  unidades_movidas: 400,
  movimientos: [
    {
      compra_numero: "C-000101",
      linea: "POLO · BETA",
      de: { periodo: "2026-11", embarque: { id: EMBARQUE_AGR.e261101, codigo: "261101" }, paquete: null },
      a: { periodo: "2027-02", embarque: { id: "nuevo", codigo: "nuevo" }, paquete: null },
      unidades: 400,
    },
  ],
  avisos: [
    { aviso: "parte_todo", detalle: "Estás pasando todo lo pendiente a un embarque nuevo y 261101 queda vacío. Si es el mismo contenedor con otra fecha, usa «Fechas» en vez de partir." },
    { aviso: "origen_sin_pendiente", detalle: "261101 queda sin nada por ingresar: ciérralo en Por cerrar o, si ya no existe, pídele al planner que lo cancele.", puede_cancelar: false },
  ],
  modo: "embarque",
  nuevo: { tipo: "embarque", codigo: null, nombre: "Nov-26 · Feria Sur · parte 2", fecha_ingreso: "2027-02-05", ingreso_ajustado_desde: null, mes: "2027-02", ingreso_cd: "2027-02-05", tipo_embarque: "importacion", viaje: "261001" },
  ocs: [{ compra_id: COMPRA_AGR.c101, numero: "C-000101", numero_oc: "4501", rotulo: "OC 4501", proveedor: "Feria Sur", estado: "confirmada", lineas: 1, unidades_mueven: 400, unidades_quedan: 400, quedan_estimadas: true, meses_antes: ["2026-11"], mes_despues: "2027-02", paquetes_antes: [] }],
  efecto: [
    { embarque_id: EMBARQUE_AGR.e261101, codigo: "261101", por_ingresar_antes: 700, por_ingresar_despues: 300, posibles_antes: 0, posibles_despues: 0, por_mes_despues: [{ mes: "2026-11", unidades: 300, posibles: 0 }], validacion_caduca: false },
    { embarque_id: null, codigo: null, por_ingresar_antes: 0, por_ingresar_despues: 400, posibles_antes: 0, posibles_despues: 0, por_mes_despues: [{ mes: "2027-02", unidades: 400, posibles: 0 }], validacion_caduca: false },
  ],
});

// ─── Lógica pura ───

describe("cuándo se ofrece «Mover o partir…» (§4.1)", () => {
  it("con algo por ingresar o en borrador y estado planificado, en tránsito o recibido; nunca cancelado; partir solo en curso", () => {
    const e = embarqueApi261101();
    expect(puedeMoverOPartir(e)).toBe(true);
    expect(puedeMoverOPartir({ ...e, estado: "en_transito" })).toBe(true);
    expect(puedeMoverOPartir({ ...e, estado: "recibido" })).toBe(true);
    expect(puedeMoverOPartir({ ...e, estado: "cancelado" })).toBe(false);
    expect(puedeMoverOPartir({ ...e, ingreso: { ...e.ingreso, por_ingresar: 0, borrador: 0 } })).toBe(false);
    expect(puedeMoverOPartir({ ...e, ingreso: { ...e.ingreso, por_ingresar: 0, borrador: 120 } })).toBe(true);
    expect(puedePartir({ estado: "planificado" })).toBe(true);
    expect(puedePartir({ estado: "en_transito" })).toBe(true);
    expect(puedePartir({ estado: "recibido" })).toBe(false);
  });

  it("las compras se nombran con el rótulo de OC o, sin OC, con su número (M-11)", () => {
    expect(rotuloCompra({ numero: "C-000201", numero_oc: "4501" })).toBe("OC 4501");
    expect(rotuloCompra({ numero: "C-000204", numero_oc: null })).toBe("C-000204");
    expect(rotuloCompra({ numero: "C-000204" })).toBe("C-000204");
  });
});

describe("Mover OC: las OCs, los destinos y el cuerpo (§4.3)", () => {
  it("agrupa por OC sin las históricas: líneas, por ingresar, ingresado (est.), meses y paquetes", () => {
    const ocs = ocsDelEmbarque(detalle());
    expect(ocs.map((o) => o.rotulo)).toEqual(["C-000102", "OC 4501", "OC 4503"]);
    const oc4501 = ocs.find((o) => o.rotulo === "OC 4501");
    expect(oc4501).toMatchObject({ lineas: 2, porIngresar: 700, ingresado: 100, ingresadoEstimado: true, meses: ["2026-11"], paquetes: ["261101", "Sin paquete"], borrador: false });
    expect(ocs.find((o) => o.rotulo === "C-000102")).toMatchObject({ borrador: true, numero_oc: null, porIngresar: 120 });
    expect(ocs.find((o) => o.rotulo === "OC 4503")?.porIngresar).toBe(0);
    expect(textoTotalMover(ocs, new Set([COMPRA_AGR.c101, COMPRA_AGR.c102]))).toBe("2 OCs · 820 u por ingresar");
    expect(comprasDe([a1(), a2(), a3()])).toEqual([COMPRA_AGR.c101, COMPRA_AGR.c102]);
  });

  it("destinos: solo planificados o en tránsito, sin el origen, por mes ascendente y filtrados por código, nombre, origen, viaje o mes", () => {
    const o = opciones();
    expect(destinosMover(o.embarques, o.viajes, EMBARQUE_AGR.e261101, "").map((e) => e.codigo)).toEqual(["261201", "270301"]);
    expect(destinosMover(o.embarques, o.viajes, EMBARQUE_AGR.e261101, "california").map((e) => e.codigo)).toEqual(["270301"]);
    expect(destinosMover(o.embarques, o.viajes, EMBARQUE_AGR.e261101, "dic-2026").map((e) => e.codigo)).toEqual(["261201"]);
    expect(destinosMover(o.embarques, o.viajes, EMBARQUE_AGR.e261101, "260901").map((e) => e.codigo)).toEqual(["270301"]);
    expect(etiquetaDestino(o.embarques[0], o.viajes)).toBe("Embarque 270301 · Contenedor Sur · entra mar-2027 · Importación · Viaje 260901 (cerrado) · California");
  });

  it("paquetes de destino: los abiertos con su mes, el propio o el del embarque", () => {
    const o = opciones();
    expect(paquetesDestino(o.paquetes, o.embarques[0]).map((p) => p.etiqueta)).toEqual(["Paquete 270301 · Tanda única · entra abr-2027", "Paquete 270302 · Resto · entra mar-2027"]);
    expect(paquetesDestino(o.paquetes, null)).toEqual([]);
  });

  it("el cuerpo pide en orden OC, destino, causa y motivo, y no manda las OCs que ya ingresaron todo", () => {
    const e = detalle();
    const ocs = ocsDelEmbarque(e);
    const destino = opciones().embarques[0];
    const base = { origen: e, ocs, elegidas: new Set<string>(), destino: null, paqueteId: "", causa: "" as const, motivo: "" };
    expect(cuerpoMoverOc(base).pista).toBe("Elige al menos una OC.");
    expect(cuerpoMoverOc({ ...base, elegidas: new Set([COMPRA_AGR.c103]) }).pista).toBe("Elige al menos una OC.");
    const elegidas = new Set([COMPRA_AGR.c101, COMPRA_AGR.c103]);
    expect(cuerpoMoverOc({ ...base, elegidas }).pista).toBe("Elige el embarque de destino.");
    expect(cuerpoMoverOc({ ...base, elegidas, destino }).pista).toBe("Elige la causa.");
    expect(cuerpoMoverOc({ ...base, elegidas, destino, causa: "naviera" }).pista).toBe("Escribe el motivo.");
    const r = cuerpoMoverOc({ ...base, elegidas, destino, causa: "naviera", motivo: "  La naviera cambió de contenedor  " });
    expect(r.cuerpo).toEqual({ revision: 1, compras: [COMPRA_AGR.c101], embarque_destino_id: E270301, revision_destino: 4, paquete_destino_id: null, causa: "naviera", motivo: "La naviera cambió de contenedor" });
    expect(Object.keys(r.cuerpo ?? {})).not.toContain("huella_plan");
  });
});

describe("Partir: qué se parte, por unidades por línea (§4.4, decisión 527)", () => {
  const ocs = () => ocsParaPartir(detalle());

  it("solo las líneas con pendiente; una OC entera se marca y desmarca con «Toda la OC»", () => {
    const l = ocs();
    expect(l.map((o) => o.rotulo)).toEqual(["C-000102", "OC 4501"]);
    const oc = l[1];
    expect(oc.lineas.map((x) => [x.texto, x.paquete, x.pendiente])).toEqual([
      ["HOMBRE · URBANO · DENIM · ALFA", "261101", 300],
      ["MUJER · URBANO · POLO · BETA", null, 400],
    ]);
    expect(estadoOcPartir(oc, {})).toBe("nada");
    const toda = marcarOcPartir(oc, {}, true);
    expect(estadoOcPartir(oc, toda)).toBe("toda");
    expect(estadoOcPartir(oc, { ...toda, [a2().id]: "150" })).toBe("parte");
    expect(marcarOcPartir(oc, toda, false)).toEqual({});
  });

  it("el total al pie y los errores de lo escrito (entero, como máximo lo pendiente)", () => {
    const l = ocs();
    const r = resumenPartir(l, { [a1().id]: "250", [a3().id]: "120" });
    expect(r).toMatchObject({ total: 370, ocs: 2, quedan: 450, mesesQuedan: ["2026-11"], error: null });
    expect(r.items).toEqual([
      { asignacion_id: a3().id, unidades: 120 },
      { asignacion_id: a1().id, unidades: 250 },
    ]);
    expect(textoTotalPartir(r)).toBe("Partes 370 u de 2 OCs; quedan 450 u en nov-2026");
    expect(textoTotalPartir(resumenPartir(l, {}))).toContain("Todavía no eliges qué partir");
    const excede = resumenPartir(l, { [a2().id]: "450" });
    expect(excede.error).toBe("La línea MUJER · URBANO · POLO · BETA de la OC 4501 tiene 400 u por ingresar.");
    expect(excede.errorEn).toBe(a2().id);
    expect(resumenPartir(l, { [a3().id]: "1,5" }).error).toBe("Escribe un número entero en la línea HOMBRE · CASUAL · CASACA · GAMMA de la compra C-000102.");
  });

  it("el buscador filtra por GML o marca y deja solo las OCs con coincidencias", () => {
    expect(filtrarPartir(ocs(), "beta").map((o) => [o.rotulo, o.lineas.length])).toEqual([["OC 4501", 1]]);
    expect(filtrarPartir(ocs(), "casaca").map((o) => o.rotulo)).toEqual(["C-000102"]);
    expect(filtrarPartir(ocs(), "  ").length).toBe(2);
  });

  it("propuestas: «Tanda N», « · parte 2» y el responsable propio solo si es asignable (M-8)", () => {
    expect(nombreTandaPropuesto([])).toBe("Tanda 2");
    expect(nombreTandaPropuesto([{ estado: "abierto" }, { estado: "abierto" }, { estado: "cancelado" }])).toBe("Tanda 3");
    expect(nombreParteDos("Contenedor Norte")).toBe("Contenedor Norte · parte 2");
    const propio = { responsable_efectivo: { perfil_id: PERFIL_AGR.c2, nombre: "Comprador C2", origen: "propio" as const } };
    expect(responsablePropuesto(propio, asignables)).toBe(PERFIL_AGR.c2);
    expect(responsablePropuesto({ responsable_efectivo: { ...propio.responsable_efectivo, perfil_id: PERFIL_AGR.a } }, asignables)).toBe("");
    expect(responsablePropuesto(embarqueApi261101(), asignables)).toBe("");
  });

  it("el cuerpo del paquete nuevo: pistas en orden, mes ya cargado contra la fecha ajustada al Ingreso CD, sin código", () => {
    const e = detalle();
    const l = ocs();
    const resumen = resumenPartir(l, marcarOcPartir(l[1], {}, true));
    const paquete = { ...formPaqueteInicial(e), fecha: "" };
    const nuevo = formEmbarqueInicial(e, asignables);
    const base = { embarque: e, modo: "paquete" as const, resumen, paquete, nuevo, causa: "" as const, motivo: "", kPrima: "2026-11" };
    expect(cuerpoPartir({ ...base, modo: "" }).pista).toBe("Elige cómo partir.");
    expect(cuerpoPartir({ ...base, resumen: resumenPartir(l, {}) }).pista).toBe("Indica cuántas unidades partir.");
    expect(cuerpoPartir(base).pista).toBe("Indica la fecha de ingreso al stock.");
    // Pedir el 05-nov (antes del Ingreso CD 20-nov) queda en nov-2026, que ya está cargado.
    const cargado = cuerpoPartir({ ...base, paquete: { ...paquete, fecha: "2026-11-05" } });
    expect(cargado.pista).toBe("Elige un mes posterior a nov-2026: ese ya está cargado.");
    expect(cargado.errores.fecha).toBe(cargado.pista);
    const conFecha = { ...base, paquete: { ...paquete, fecha: "2027-03-10" } };
    expect(cuerpoPartir(conFecha).pista).toBe("Elige la causa.");
    expect(cuerpoPartir({ ...conFecha, causa: "cola_conteo" }).pista).toBe("Escribe el motivo.");
    const r = cuerpoPartir({ ...conFecha, causa: "cola_conteo", motivo: "El CD procesa la mitad en marzo" });
    expect(r.cuerpo).toEqual({
      revision: 1,
      items: [
        { asignacion_id: a1().id, unidades: 300 },
        { asignacion_id: a2().id, unidades: 400 },
      ],
      causa: "cola_conteo",
      motivo: "El CD procesa la mitad en marzo",
      modo: "paquete",
      paquete: { nombre: "Tanda 3", responsable_id: null, nota: null, fecha_ingreso_stock: "2027-03-10" },
    });
  });

  it("sin `k'` (`kPrima: null`) no hay aviso de mes cargado: la fecha de nov-2026 arma el cuerpo y lo frena el servidor", () => {
    const e = detalle();
    const l = ocs();
    const resumen = resumenPartir(l, marcarOcPartir(l[1], {}, true));
    const base = { embarque: e, resumen, paquete: { ...formPaqueteInicial(e), fecha: "2026-11-05" }, nuevo: { ...formEmbarqueInicial(e, asignables), llegada: "2026-11-25" }, causa: "cola_conteo" as const, motivo: "Una parte entra después", kPrima: null };
    const paquete = cuerpoPartir({ ...base, modo: "paquete" });
    expect(paquete.errores).toEqual({});
    expect(paquete.pista).toBeUndefined();
    expect(paquete.cuerpo?.modo).toBe("paquete");
    const embarque = cuerpoPartir({ ...base, modo: "embarque", nuevo: { ...base.nuevo, zarpe: "" } });
    expect(embarque.errores).toEqual({});
    expect(embarque.cuerpo?.modo).toBe("embarque");
    // Con `k'`, las mismas fechas sí avisan.
    expect(cuerpoPartir({ ...base, modo: "paquete", kPrima: "2026-11" }).errores.fecha).toBe("Elige un mes posterior a nov-2026: ese ya está cargado.");
  });

  it("`k'` para Partir: el del detalle del embarque (entrando con ?embarque=) y, si no viene, el de la lista", () => {
    expect(kPrimaParaPartir({ k_prima: "2026-11" }, null)).toBe("2026-11");
    expect(kPrimaParaPartir({ k_prima: "2026-11" }, { k_prima: "2026-10" })).toBe("2026-11");
    expect(kPrimaParaPartir({}, { k_prima: "2026-10" })).toBe("2026-10");
    expect(kPrimaParaPartir({ k_prima: null }, { k_prima: "2026-10" })).toBe("2026-10");
    expect(kPrimaParaPartir(null, null)).toBeNull();
  });

  it("foco del error: la OC a desplegar y si el buscador oculta la línea; sin error de línea, nada", () => {
    const l = ocs();
    expect(focoDelErrorPartir(l, null, "")).toBeNull();
    expect(focoDelErrorPartir(l, a2().id, "")).toEqual({ compra_id: COMPRA_AGR.c101, asignacion_id: a2().id, limpiarBusqueda: false });
    expect(focoDelErrorPartir(l, a2().id, "beta")).toEqual({ compra_id: COMPRA_AGR.c101, asignacion_id: a2().id, limpiarBusqueda: false });
    expect(focoDelErrorPartir(l, a2().id, "casaca")).toEqual({ compra_id: COMPRA_AGR.c101, asignacion_id: a2().id, limpiarBusqueda: true });
    expect(focoDelErrorPartir(l, "no-existe", "")).toBeNull();
  });

  it("el cuerpo del embarque nuevo: hereda las fechas del origen, el zarpe no pasa del Ingreso CD y el código vacío no se manda", () => {
    const e = detalle();
    const l = ocs();
    const resumen = resumenPartir(l, { [a2().id]: "400" });
    const nuevo = formEmbarqueInicial(e, asignables);
    expect(nuevo).toMatchObject({ codigo: "", nombre: "Nov-26 · Feria Sur · parte 2", llegada: "2026-11-20", zarpe: "2026-10-25", puerto: "Puerto Sur", referencia: "", responsable: "" });
    const base = { embarque: e, modo: "embarque" as const, resumen, paquete: formPaqueteInicial(e), nuevo: { ...nuevo, llegada: "2027-02-05" }, causa: "naviera" as const, motivo: "Una parte va en otro contenedor", kPrima: "2026-11" };
    expect(cuerpoPartir({ ...base, nuevo: { ...base.nuevo, llegada: "" } }).pista).toBe("Indica la fecha de ingreso al CD.");
    expect(cuerpoPartir({ ...base, nuevo: { ...base.nuevo, zarpe: "2027-03-01" } }).pista).toBe("El zarpe no puede ser posterior al ingreso al CD.");
    expect(cuerpoPartir({ ...base, nuevo: { ...base.nuevo, llegada: "2026-11-25", zarpe: "" } }).pista).toBe("Elige un mes posterior a nov-2026: ese ya está cargado.");
    const r = cuerpoPartir(base);
    expect(r.cuerpo?.modo).toBe("embarque");
    if (r.cuerpo?.modo !== "embarque") throw new Error("se esperaba el modo embarque");
    expect(r.cuerpo.embarque).toMatchObject({ nombre: "Nov-26 · Feria Sur · parte 2", fecha_llegada_estimada: "2027-02-05", fecha_salida_estimada: "2026-10-25", puerto_embarque: "Puerto Sur", referencia_logistica: null, fecha_ingreso_estimada: null });
    expect("codigo" in r.cuerpo.embarque).toBe(false);
    const conCodigo = cuerpoPartir({ ...base, nuevo: { ...base.nuevo, codigo: "270299" } });
    expect(conCodigo.cuerpo?.modo === "embarque" && conCodigo.cuerpo.embarque.codigo).toBe("270299");
  });
});

describe("vista previa y éxito: titulares, efecto, «se numera al aplicar» y el aviso del origen vacío", () => {
  it("Mover: titular, efecto en las tarjetas y éxito con el rótulo", () => {
    const v = vistaMover();
    expect(titularMover(v)).toBe("Pasan 700 u de 1 OC (2 líneas) de nov-2026 a mar-2027 al embarque 270301");
    expect(textoEfecto(v.efecto)).toBe("261101: por ingresar 700 → 0 u · 270301: 300 → 1,000 u");
    expect(textoExitoMover(v)).toBe("OC 4501 movida al embarque 270301.");
    expect(textoExitoMover({ ...v, ocs: [{ ...v.ocs[0], rotulo: "C-000204" }] })).toBe("C-000204 movida al embarque 270301.");
  });

  it("Partir: sin código dice «se numera al aplicar» en el titular, el efecto y el detalle; el éxito lleva el código real", () => {
    const v = vistaPartirEmbarque();
    expect(titularPartir(v, { quedan: 300, mesesQuedan: ["2026-11"] })).toBe(
      "Embarque nuevo (se numera al aplicar) «Nov-26 · Feria Sur · parte 2» · Ingreso CD 05-feb-27 · entra feb-2027: 400 u de 1 OC pasan de nov-2026 a feb-2027; quedan 300 u en nov-2026",
    );
    expect(textoEfecto(v.efecto)).toBe("261101: por ingresar 700 → 300 u · Embarque nuevo (se numera al aplicar): 0 → 400 u");
    expect(planParaPantalla(v, null).movimientos[0].a.embarque?.codigo).toBe("nuevo (se numera al aplicar)");
    expect(planParaPantalla(v, "270299")).toBe(v);
    expect(textoExitoPartir({ creado: { tipo: "embarque", id: uuid("a4", 20), codigo: "270202" } }, v)).toBe("Ingreso partido: 400 u al embarque nuevo 270202.");
    const paquete = { ...v, nuevo: { tipo: "paquete" as const, codigo: null, nombre: "Tanda 2", fecha_ingreso: "2027-03-10", ingreso_ajustado_desde: null, mes: "2027-03" } };
    expect(textoExitoPartir({ creado: { tipo: "paquete", id: uuid("a5", 20), codigo: "261103" } }, paquete)).toBe("Ingreso partido: 400 u al paquete 261103 «Tanda 2» (mar-2027).");
    expect(titularPartir(paquete, { quedan: 0, mesesQuedan: [] })).toBe("Paquete nuevo «Tanda 2» (se numera al aplicar) · entra el 10-mar-27 (mar-2027): 400 u de 1 OC pasan de nov-2026 a mar-2027; no queda nada por ingresar en el origen");
  });

  it("origen sin pendiente: el texto según `puede_cancelar` (el comprador se lo pide al planner) y destacado arriba con «parte todo»", () => {
    expect(textoOrigenSinPendiente({ aviso: "origen_sin_pendiente", puede_cancelar: true }, "261101")).toBe("261101 queda sin nada por ingresar: ciérralo en Por cerrar o cancélalo si ya no existe.");
    expect(textoOrigenSinPendiente({ aviso: "origen_sin_pendiente", puede_cancelar: false }, "261101")).toContain("pídele al planner que lo cancele");
    const a = avisosParaPantalla(vistaPartirEmbarque().avisos, "261101");
    expect(a.destacados).toHaveLength(2);
    expect(a.destacados[1]).toContain("pídele al planner que lo cancele");
    expect(a.resto).toEqual([]);
  });
});

// ─── Render ───

describe("render: el botón en la tarjeta y en el detalle", () => {
  it("la tarjeta lleva «Mover o partir…» encima del enlace (relative z-10) y fuera del <a>; sin la función, ninguno", () => {
    const h = html(createElement(TarjetaEmbarque, { embarque: embarqueApi261101(), href: "/x", hoy: HOY, onMoverOPartir: noop }));
    expect(h).toMatch(/<button[^>]*class="[^"]*relative z-10[^"]*"[^>]*data-mover-o-partir=""[^>]*>Mover o partir…<\/button>/);
    expect(h).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*Mover o partir/);
    expect(html(createElement(TarjetaEmbarque, { embarque: embarqueApi261101(), href: "/x", hoy: HOY }))).not.toContain("Mover o partir");
  });

  it("no sale en un cancelado ni sin nada por ingresar; un recibido con pendiente sí (para mover)", () => {
    const e = embarqueApi261101();
    const con = (x: EmbarqueApi) => html(createElement(TarjetaEmbarque, { embarque: x, href: "/x", hoy: HOY, onMoverOPartir: noop }));
    expect(con({ ...e, estado: "cancelado" })).not.toContain("Mover o partir");
    expect(con({ ...e, ingreso: { ...e.ingreso, por_ingresar: 0, borrador: 0 } })).not.toContain("Mover o partir");
    expect(con({ ...e, estado: "recibido" })).toContain("Mover o partir…");
  });

  it("la lista lo pasa a cada tarjeta de embarque, nunca a «Sin embarque»", () => {
    const h = html(
      createElement(ListaTarjetas, {
        embarques: [embarqueApi261101()],
        enlace: () => "/x",
        sinEmbarque: { compras: 2, por_ingresar: 300, por_mes: [{ mes: "2026-11", unidades: 300 }], compras_vencidas: 0, unidades_vencidas: 0 },
        hrefSinEmbarque: "/s",
        vacio: { titulo: "vacío" },
        hoy: HOY,
        onMoverOPartir: noop,
      }),
    );
    expect(h.match(/>Mover o partir…</g)).toHaveLength(1);
    const sin = h.slice(h.indexOf("data-sin-embarque"));
    expect(sin).not.toContain("Mover o partir");
  });

  it("el detalle: un solo botón «Mover o partir…» en la cabecera, para el comprador también; no en un cancelado", () => {
    const props = { opciones: opciones(), viajes: [], asignables, perfilId: PERFIL_AGR.c1, codigosEmbarque: [], codigosPaquete: [], hrefViaje: (id: string) => `/v/${id}`, onRecargar: sinHacer, onMensaje: noop };
    for (const rol of ["comprador", "planner", "admin", "gerente_compras"] as const) {
      const h = html(createElement(DetalleEmbarque, { ...props, embarque: detalle(), rol }));
      expect(h.match(/>Mover o partir…</g), rol).toHaveLength(1);
    }
    expect(html(createElement(DetalleEmbarque, { ...props, embarque: detalle({ estado: "cancelado" }), rol: "admin" }))).not.toContain("Mover o partir");
  });
});

describe("render: el selector (decisión 536)", () => {
  it("desde la tarjeta: mover, partir y abrir el detalle", () => {
    const h = html(createElement(SelectorMoverOPartir, { embarque: { codigo: "261101", estado: "en_transito" }, hrefDetalle: "/compras/agrupadores?embarque=x", onElegir: noop, onCerrar: noop }));
    for (const t of ["¿Qué quieres hacer con el embarque 261101?", "Mover OC a otro embarque…", "Partir ingreso…", "Abrir el detalle", 'href="/compras/agrupadores?embarque=x"']) expect(h, t).toContain(t);
    expect(h).not.toContain("El embarque ya está recibido");
  });

  it("recibido: partir deshabilitado con la razón; desde el detalle, sin «Abrir el detalle» y con las filas marcadas", () => {
    const h = html(createElement(SelectorMoverOPartir, { embarque: { codigo: "261104", estado: "recibido" }, marcadas: 2, onElegir: noop, onCerrar: noop }));
    expect(h).toMatch(/<button type="button" disabled=""[^>]*>(?:(?!<\/button>).)*Partir ingreso…(?:(?!<\/button>).)*El embarque ya está recibido: solo se pueden mover sus OCs\./);
    expect(h).not.toContain("Abrir el detalle");
    expect(h).toContain("Con 2 asignaciones marcadas: llegan elegidas.");
    expect(h).toContain("Se mueve la OC entera de las filas marcadas");
  });
});

describe("render: «Mover OC a otro embarque»", () => {
  const props = { embarque: detalle(), opciones: opciones(), onAplicado: noop, onCerrar: noop };

  it("las OCs (sin OC, borrador, ya ingresó todo), el destino por mes ascendente sin cancelados ni recibidos, causa y motivo", () => {
    const h = html(createElement(FormularioMoverOc, props));
    for (const t of [
      "Mover OC a otro embarque · Embarque 261101",
      "Se mueve la OC entera",
      "1. OCs del embarque",
      "Marcar todas",
      "OC 4501",
      "C-000102 · sin OC",
      "Borrador (no cuenta)",
      "Ya ingresó todo",
      "100 u est.",
      "261101, Sin paquete",
      "0 OCs · 0 u por ingresar",
      "Buscar el destino",
      "Paquete de destino",
      "Sin paquete",
      "Elige la causa",
      "Motivo",
      "Mover 1 OC",
    ])
      expect(h, t).toContain(t);
    const i1 = h.indexOf("Embarque 261201 · Dic-26 · Feria Sur · entra dic-2026");
    const i2 = h.indexOf("Embarque 270301 · Contenedor Sur · entra mar-2027");
    expect(i1).toBeGreaterThan(-1);
    expect(i2).toBeGreaterThan(i1);
    expect(h).not.toMatch(/<option[^>]*>Embarque 261101 ·/);
    expect(h).not.toContain("Local nov-26");
    expect(h).not.toContain("Contenedor recibido");
    expect(h).not.toContain("C-000104");
    // Sin datos completos, el pie dice qué falta.
    expect(h).toContain("Elige al menos una OC.");
  });

  it("a11y: la ayuda del buscador de destino queda enlazada con `aria-describedby`", () => {
    const h = html(createElement(FormularioMoverOc, props));
    const id = h.match(/<input type="search"[^>]*aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(h).toContain(`<span id="${id}" class="mt-1 block text-xs text-tinta-suave">Por código, nombre, origen, viaje o mes.`);
  });

  it("ante un código de relectura relee la pantalla Y sus opciones (la revisión del destino sale de su propia lectura)", async () => {
    const llamadas: string[] = [];
    const recargar = recargarConOpciones(
      async () => void llamadas.push("opciones"),
      async () => void llamadas.push("pantalla"),
    );
    await recargar();
    expect(llamadas.sort()).toEqual(["opciones", "pantalla"]);
    // Sin `onRecargar` (no debería pasar), igual relee las opciones.
    const solo: string[] = [];
    await recargarConOpciones(() => solo.push("opciones"))();
    expect(solo).toEqual(["opciones"]);
    for (const c of ["agrupador_cambio", "compra_cambio", "plan_cambio"]) expect(pideRelectura(c), c).toBe(true);
  });

  it("desde las filas marcadas llegan elegidas sus OCs y lo dice", () => {
    const h = html(createElement(FormularioMoverOc, { ...props, comprasIniciales: [COMPRA_AGR.c101, COMPRA_AGR.c103] }));
    expect(h).toContain("Llegan elegidas las OCs de las filas marcadas");
    expect(h).toContain("1 OC · 700 u por ingresar");
    expect(h).toMatch(/<input type="checkbox" aria-label="Elegir OC 4501"[^>]*checked=""/);
    expect(h).toMatch(/<input type="checkbox" disabled=""[^>]*aria-label="Elegir OC 4503"/);
    expect(h).toContain("Elige el embarque de destino.");
  });

  it("si no se pudieron leer las opciones, lo dice con Alert y «Reintentar»", () => {
    const h = html(createElement(FormularioMoverOc, { ...props, opciones: null, errorOpciones: "Sin conexión.", onReintentarOpciones: noop }));
    expect(h).toContain("No se pudieron leer los embarques de destino: Sin conexión.");
    expect(h).toContain("Reintentar");
  });
});

describe("render: «Partir ingreso»", () => {
  const props = { embarque: detalle(), asignables, onAplicado: noop, onCerrar: noop };

  it("la pregunta obligatoria, las OCs plegadas con «Toda la OC» y «Elegir líneas…», el buscador y el total fijo al pie", () => {
    const h = html(createElement(DialogoPartir, props));
    for (const t of [
      "Partir ingreso · Embarque 261101",
      "1. ¿Cómo se parte?",
      "Mismo contenedor: una parte entra al stock más tarde",
      "Una parte viaja en otro contenedor",
      "2. Qué se parte",
      "Buscar líneas",
      "Toda la OC",
      "Elegir líneas…",
      'aria-expanded="false"',
      "C-000102 · sin OC",
      "Borrador",
      "Todavía no eliges qué partir",
      "Elige cómo partir.",
    ])
      expect(h, t).toContain(t);
    // Plegadas: ninguna línea ni campo de unidades a la vista (una OC puede tener cientos de líneas).
    expect(h).not.toContain("Unidades a partir de");
    // OC 4503 ya ingresó todo: no se ofrece.
    expect(h).not.toContain("OC 4503");
    // El total va en el pie del diálogo, fuera del área que se desplaza.
    expect(h).toMatch(/<footer[^>]*>(?:(?!<\/footer>).)*data-total-partir=""/);
    expect(h).not.toContain("3. Paquete nuevo");
    expect(h).not.toContain("3. Embarque nuevo");
  });

  it("desde «Partir estas líneas» la OC llega desplegada con las líneas marcadas y su pendiente", () => {
    const h = html(createElement(DialogoPartir, { ...props, asignacionesIniciales: [a2().id] }));
    expect(h).toContain('aria-expanded="true"');
    expect(h).toMatch(/value="400"[^>]*aria-label="Unidades a partir de MUJER · URBANO · POLO · BETA, OC 4501"|aria-label="Unidades a partir de MUJER · URBANO · POLO · BETA, OC 4501"[^>]*value="400"/);
    expect(h).toContain('data-estado-oc="parte"');
    expect(h).toContain("En parte");
    expect(h).toContain("Partes 400 u de 1 OC; quedan 420 u en nov-2026");
    expect(h).toContain("Partir 400 u");
  });

  it("mismo contenedor: el paquete nuevo con «Tanda N», la fecha desde el Ingreso CD y «se numera al aplicar»", () => {
    const h = html(createElement(DialogoPartir, { ...props, modoInicial: "paquete" }));
    for (const t of ["3. Paquete nuevo", "Código: se numera al aplicar.", 'value="Tanda 3"', "Fecha de ingreso al stock", "Desde el 20-nov-26, cuando llega al CD.", 'min="2026-11-20"', "Hereda del embarque"]) expect(h, t).toContain(t);
  });

  it("otro contenedor: tipo y viaje heredados de solo lectura, las fechas del origen propuestas y el código vacío", () => {
    const h = html(createElement(DialogoPartir, { ...props, modoInicial: "embarque" }));
    for (const t of [
      "3. Embarque nuevo",
      "Importación · Viaje 261001 · Feria Sur · oct-2026",
      "Nace planificado",
      "Vacío = se numera al aplicar.",
      'value="Nov-26 · Feria Sur · parte 2"',
      'value="2026-11-20"',
      'value="2026-10-25"',
      "Arribo (puerto)",
      'value="Puerto Sur"',
      "Hereda del viaje",
    ])
      expect(h, t).toContain(t);
  });

  it("el responsable se propone solo si es asignable (M-8)", () => {
    const propio = { ...detalle(), responsable_efectivo: { perfil_id: PERFIL_AGR.c2, nombre: "Comprador C2", origen: "propio" as const } };
    const si = html(createElement(DialogoPartir, { ...props, embarque: propio, modoInicial: "embarque" }));
    expect(si).toMatch(new RegExp(`<option value="${PERFIL_AGR.c2}" selected="">`));
    const fuera = { ...propio, responsable_efectivo: { ...propio.responsable_efectivo, perfil_id: PERFIL_AGR.a } };
    const no = html(createElement(DialogoPartir, { ...props, embarque: fuera, modoInicial: "embarque" }));
    expect(no).not.toMatch(/<option value="[^"]+" selected="">/);
    expect(no).toMatch(/<option value="" selected="">Hereda del viaje<\/option>/);
  });

  it("un embarque local no ofrece el Arribo", () => {
    const h = html(createElement(DialogoPartir, { ...props, embarque: detalle({ tipo: "local", viaje: null }), modoInicial: "embarque" }));
    expect(h).toContain("Local · sin viaje");
    expect(h).not.toContain("Arribo (puerto)");
  });
});

describe("render: a11y de «Partir ingreso» (foco y mensajes enlazados)", () => {
  it("la ayuda del buscador de líneas queda enlazada con `aria-describedby`", () => {
    const h = html(createElement(DialogoPartir, { embarque: detalle(), asignables, onAplicado: noop, onCerrar: noop }));
    const id = h.match(/<input type="search"[^>]*aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(h).toContain(`<span id="${id}" class="mt-1 block text-xs text-tinta-suave">Por GML o marca`);
  });

  it("la línea con error lleva `id` (destino del foco), `aria-invalid` y `aria-describedby` al mensaje, que se ve debajo", () => {
    const oc = ocsParaPartir(detalle()).find((o) => o.rotulo === "OC 4501")!;
    const escritas = { [a2().id]: "450" };
    const r = resumenPartir([oc], escritas);
    const fila = (errorEn: string | null) =>
      html(
        createElement(FilaOcPartir, {
          oc,
          completa: oc,
          escritas,
          desplegada: true,
          onDesplegar: noop,
          onMarcar: noop,
          onEscribir: noop,
          errorEn,
          error: r.error,
          idCampo: (id: string) => `u-${id}`,
          idError: (id: string) => `e-${id}`,
        }),
      );
    const h = fila(r.errorEn);
    expect(h).toMatch(new RegExp(`<input [^>]*id="u-${a2().id}"[^>]*aria-invalid="true"[^>]*aria-describedby="e-${a2().id}"`));
    expect(h).toContain(`<span id="e-${a2().id}" class="block w-full text-xs font-medium text-alerta">La línea MUJER · URBANO · POLO · BETA de la OC 4501 tiene 400 u por ingresar.</span>`);
    // La otra línea tiene su `id` pero no se marca ni se enlaza.
    expect(h).toMatch(new RegExp(`<input [^>]*id="u-${a1().id}"`));
    expect(h).not.toContain(`aria-describedby="e-${a1().id}"`);
    // Sin error, ningún mensaje.
    expect(fila(null)).not.toContain('id="e-');
  });
});

describe("render: la vista previa y el historial", () => {
  it("Partir a otro contenedor: avisos destacados, efecto con el embarque nuevo y el detalle por línea plegado", () => {
    const v = vistaPartirEmbarque();
    const h = html(createElement(VistaPreviaMoverPartir, { titular: titularPartir(v, { quedan: 300, mesesQuedan: ["2026-11"] }), plan: planParaPantalla(v, null), ocs: v.ocs, efecto: v.efecto, avisos: v.avisos, codigoOrigen: "261101" }));
    for (const t of ["Embarque nuevo (se numera al aplicar)", "Estás pasando todo lo pendiente", "pídele al planner que lo cancele", "Efecto en las tarjetas:", "OC 4501", "mueve 400 u", "400 u est.", "nov-2026 → feb-2027", "<details", "Ver el detalle por línea (1 movimiento)", "Embarque nuevo (se numera al aplicar)"]) expect(h, t).toContain(t);
    expect(h.match(/data-aviso-destacado=""/g)).toHaveLength(2);
    expect(h).not.toMatch(/Embarque nuevo<|Embarque nuevo ·|«—»/);
  });

  it("Mover: el resto de los avisos, uno por línea", () => {
    const v = vistaMover();
    const h = html(createElement(VistaPreviaMoverPartir, { titular: titularMover(v), plan: v, ocs: v.ocs, efecto: v.efecto, avisos: v.avisos, codigoOrigen: "261101" }));
    for (const t of ["Pasan 700 u de 1 OC (2 líneas) de nov-2026 a mar-2027 al embarque 270301.", "El viaje 260901 está cerrado", "quedan 100 u de la OC 4501 que ya ingresaron (estimado)", "La validación de 261101 contra Por recibir quedará desactualizada."]) expect(h, t).toContain(t);
    expect(h).not.toContain("data-aviso-destacado");
  });

  it("el historial etiqueta «OC movida a otro embarque» e «Ingreso partido» con su causa, motivo y resumen", () => {
    const ev = (op: Partial<EventoAgrupadorApi>): EventoAgrupadorApi => ({
      id: uuid("e0", 1),
      viaje_id: null,
      embarque_id: EMBARQUE_AGR.e261101,
      paquete_id: null,
      accion: "mover_oc",
      antes: null,
      despues: null,
      motivo: "La naviera cambió de contenedor",
      causa: "naviera",
      resumen: "OC 4501 (700 u) de nov-2026 a mar-2027 · Embarque 270301",
      compras: [{ compra_id: COMPRA_AGR.c101, revision_nueva: 4 }],
      usuario_nombre: "Comprador C1",
      created_at: "2026-12-16T15:00:00.000Z",
      ...op,
    });
    const m = html(createElement(EventoAgrupador, { evento: ev({}), hoy: HOY }));
    for (const t of ['data-accion="mover_oc"', "OC movida a otro embarque", "Comprador C1", "Causa: Naviera", "La naviera cambió de contenedor", "OC 4501 (700 u) de nov-2026 a mar-2027 · Embarque 270301", "1 compra tocada"]) expect(m, t).toContain(t);
    const p = html(createElement(EventoAgrupador, { evento: ev({ accion: "partir_ingreso", causa: "cola_conteo", resumen: "Ingreso partido: 650 u de 2 OCs al paquete 261103 «Tanda 2», entra el 10-mar-27" }), hoy: HOY }));
    for (const t of ['data-accion="partir_ingreso"', "Ingreso partido", "«Tanda 2», entra el 10-mar-27"]) expect(p, t).toContain(t);
  });
});

describe("estático: hooks, relectura de opciones y huella", () => {
  const RAIZ = path.resolve(__dirname, "..");
  const fuente = (f: string) => readFileSync(path.join(RAIZ, f), "utf8");

  it("el hook habla con /mover-oc y /partir con ?previsualizar=1", () => {
    const h = fuente("src/lib/compras/agrupadores/use-agrupadores.ts");
    expect(h).toContain("export const moverOc = (embarqueId: string, cuerpo: MoverOcCuerpo, previsualizar = false)");
    expect(h).toContain("`${urlEmbarque(embarqueId)}/mover-oc`");
    expect(h).toContain("export const partirEmbarque = (embarqueId: string, cuerpo: PartirCuerpo, previsualizar = false)");
    expect(h).toContain("`${urlEmbarque(embarqueId)}/partir`");
  });

  it("Mover vuelve a leer las opciones al abrirse; los dos diálogos van sobre DialogoMovimiento y reprevisualizan ante plan_cambio", () => {
    const mover = fuente("src/components/compras/agrupadores/dialogo-mover-oc.tsx");
    expect(mover).toContain("const lectura = useOpciones();");
    for (const f of ["dialogo-mover-oc", "dialogo-partir"]) {
      const c = fuente(`src/components/compras/agrupadores/${f}.tsx`);
      expect(c, f).toContain("<DialogoMovimiento");
      expect(c, f).toContain("reprevisualizarSiCambia");
      expect(c, f).not.toContain("previaOpcional");
    }
    // QA de 08m: ante un código de relectura, el diálogo relee también SUS opciones (si no, cada reintento daba otra vez agrupador_cambio).
    expect(mover).toContain("onRecargar={recargarConOpciones(lectura.recargar, onRecargar)}");
    // Partir lleva el foco a la línea con error al pulsar con el formulario incompleto.
    expect(fuente("src/components/compras/agrupadores/dialogo-partir.tsx")).toContain("onFalta={llevarAlError}");
    const mov = fuente("src/components/compras/agrupadores/dialogo-movimiento.tsx");
    expect(mov.match(/setPidioConFalta\(true\);\n\s+onFalta\?\.\(\);/g)).toHaveLength(2);
    // El detalle (?embarque=) toma `k'` de su propia lectura.
    expect(fuente("src/components/compras/agrupadores/panel-embarques.tsx")).toContain("kPrima={kPrimaParaPartir(detalle.datos, lista.datos)}");
    expect(mov).toContain('reprevisualizarSiCambia && r.error.codigo === "plan_cambio"');
    expect(mov).toMatch(/llamar\(planVigente === null \? cuerpo : \{ \.\.\.cuerpo, huella_plan: planVigente\.huella_plan \}, false\)/);
  });

  it("la pantalla no importa la lógica del servidor (mover-partir.ts, tarjetas.ts)", () => {
    for (const f of ["dialogo-mover-oc.tsx", "dialogo-partir.tsx", "dialogo-mover-o-partir.tsx", "vista-mover-partir.ts", "vista-previa-mover-partir.tsx"]) {
      const c = fuente(`src/components/compras/agrupadores/${f}`);
      expect(c, f).not.toMatch(/agrupadores\/(mover-partir|tarjetas|movimiento|servicio)"/);
    }
  });
});
