import { indexarNodos } from "@/lib/arbol/nivel/indice";
import type { DatosProformas, NombresProformas } from "@/lib/proformas/armar";
import { clienteFalso, escenario, type Fila } from "./compras.fake-db";
import { COMPRA, LINEA, PROVEEDOR, VIAJE, VIAJES } from "./proformas.fixture";

/**
 * El ejemplo de la ficha 08q §7.1 como FILAS DE LA BASE, con `C-000305` (cancelada) y con textos centinela en las columnas que Proformas nunca
 * debe leer. `datosEjemplo()` es lo que `consultas.ts` entrega a `armarFilas`; `sembrarProformas()` deja la base en memoria de compras
 * (`compras.fake-db.ts`, que corta en 1 000 filas por petición como PostgREST) con esas mismas filas, y `clienteProformas()` devuelve SOLO las
 * columnas pedidas en el `select`, anota cada lectura y falla ante cualquier escritura.
 */

const uuid = (grupo: string, n: number) => `${grupo}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const GENERO = { hombre: uuid("a", 1), mujer: uuid("a", 2) };
const MUNDO = { urbano: uuid("b", 1), casual: uuid("b", 2) };
const LIN = { denim: uuid("c", 1), polo: uuid("c", 2) };
const GML = { hombreUrbanoDenim: uuid("d", 1), hombreUrbanoPolo: uuid("d", 2), mujerCasualPolo: uuid("d", 3), hombreCasualPolo: uuid("d", 4) };
const AGR = { reconocido: uuid("9", 1), premium: uuid("9", 2) };
const MARCA = { alfa: uuid("f", 1), beta: uuid("f", 2) };

/** Está en la base y no debe salir por la API. */
export const CENTINELA = "CENTINELA-INTERNO";
const SELLO = "2026-12-01T10:00:00+00:00";

const activo = true;
const ARBOL = {
  generos: [
    { id: GENERO.hombre, nombre: "HOMBRE", activo },
    { id: GENERO.mujer, nombre: "MUJER", activo },
  ],
  mundos: [
    { id: MUNDO.urbano, nombre: "URBANO", activo },
    { id: MUNDO.casual, nombre: "CASUAL", activo },
  ],
  lineas: [
    { id: LIN.denim, nombre: "DENIM", activo },
    { id: LIN.polo, nombre: "POLO", activo },
  ],
  nodos: [
    { id: GML.hombreUrbanoDenim, genero_id: GENERO.hombre, mundo_id: MUNDO.urbano, linea_id: LIN.denim, activo },
    { id: GML.hombreUrbanoPolo, genero_id: GENERO.hombre, mundo_id: MUNDO.urbano, linea_id: LIN.polo, activo },
    { id: GML.mujerCasualPolo, genero_id: GENERO.mujer, mundo_id: MUNDO.casual, linea_id: LIN.polo, activo },
    { id: GML.hombreCasualPolo, genero_id: GENERO.hombre, mundo_id: MUNDO.casual, linea_id: LIN.polo, activo },
  ],
};
const MARCAS = [
  { id: MARCA.alfa, nombre: "ALFA", activo, agrupacion_marca_id: AGR.reconocido, conjunto_marca_id: null, tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false },
  { id: MARCA.beta, nombre: "BETA", activo, agrupacion_marca_id: AGR.premium, conjunto_marca_id: null, tratamiento_especial: true, modalidad_tratamiento: "barrido", resto_al_barrer: false },
];
const AGRUPACIONES = [
  { id: AGR.reconocido, nombre: "RECONOCIDO", activo },
  { id: AGR.premium, nombre: "PREMIUM", activo },
];

export const nombresEjemplo = (): NombresProformas => ({
  marcas: new Map(MARCAS.map((m) => [m.id, m.nombre])),
  agrupaciones: new Map(AGRUPACIONES.map((a) => [a.id, a.nombre])),
  equivalencias: new Map(),
  nodos: indexarNodos(ARBOL),
});

/** Lo que devuelve `cargarEstadoGml` (los nombres del catálogo salen de aquí por `nombresDeCatalogo`, que es el real). */
export const estadoGmlProformas = () => ({ error: null, marcas: MARCAS, arbol: ARBOL, estado: { marcas: MARCAS, agrupaciones: AGRUPACIONES, asignaciones: [], nodos: nombresEjemplo().nodos } });

type Mutable<T> = { -readonly [K in keyof T]: T[K] extends readonly (infer X)[] ? X[] : T[K] };

export const datosEjemplo = (): Mutable<DatosProformas> => {
  const compra = { referencia: null, estado: "confirmada", etapa: "oc_emitida", confirmada_at: SELLO, origen: "comprador" };
  const linea = { tipo: "especifica", equivalencia_id: null, agrupacion_marca_id: null, tallas: "ambas", unidades_canceladas: 0, descripcion: null, modelo: null };
  return {
    compras: [
      { ...compra, id: COMPRA.c301, numero: "C-000301", numero_oc: "4601", fecha_compra: "2026-10-05", moneda: "USD", proveedor_id: PROVEEDOR.norte, viaje_id: VIAJE.v269901 },
      { ...compra, id: COMPRA.c302, numero: "C-000302", numero_oc: null, fecha_compra: "2026-11-20", moneda: "PEN", proveedor_id: PROVEEDOR.delta, viaje_id: VIAJE.v269902, origen: "carga_inicial" },
      { ...compra, id: COMPRA.c303, numero: "C-000303", numero_oc: null, fecha_compra: "2026-12-10", moneda: "USD", proveedor_id: PROVEEDOR.delta, viaje_id: VIAJE.v269901, estado: "borrador", etapa: "negociacion", confirmada_at: null },
      { ...compra, id: COMPRA.c304, numero: "C-000304", numero_oc: "4602", fecha_compra: "2026-11-02", moneda: "PEN", proveedor_id: PROVEEDOR.hilados, viaje_id: null },
    ],
    lineas: [
      { ...linea, id: LINEA.c301_l1, compra_id: COMPRA.c301, genero_mundo_linea_id: GML.hombreUrbanoDenim, marca_id: MARCA.alfa, unidades: 100, costo_unitario: 3.15 },
      { ...linea, id: LINEA.c301_l2, compra_id: COMPRA.c301, genero_mundo_linea_id: GML.hombreUrbanoPolo, marca_id: MARCA.alfa, unidades: 120, unidades_canceladas: 20, costo_unitario: 3.25 },
      { ...linea, id: LINEA.c302_l1, compra_id: COMPRA.c302, genero_mundo_linea_id: GML.mujerCasualPolo, marca_id: MARCA.beta, unidades: 200, costo_unitario: 44.2 },
      { ...linea, id: LINEA.c303_l1, compra_id: COMPRA.c303, genero_mundo_linea_id: GML.mujerCasualPolo, marca_id: MARCA.beta, unidades: 50, costo_unitario: 4 },
      { ...linea, id: LINEA.c303_l2, compra_id: COMPRA.c303, tipo: "barrer_marca", genero_mundo_linea_id: null, marca_id: MARCA.beta, unidades: 30, costo_unitario: null },
      { ...linea, id: LINEA.c304_l1, compra_id: COMPRA.c304, genero_mundo_linea_id: GML.hombreCasualPolo, marca_id: MARCA.alfa, unidades: 50, costo_unitario: 20 },
      { ...linea, id: LINEA.c305_l1, compra_id: COMPRA.c305, genero_mundo_linea_id: GML.hombreCasualPolo, marca_id: MARCA.alfa, unidades: 500, costo_unitario: 9.99 },
    ],
    entregas: [
      { id: uuid("e", 1), linea_id: LINEA.c301_l1, periodo: "2026-11-01", unidades: 60 },
      { id: uuid("e", 2), linea_id: LINEA.c301_l1, periodo: "2026-12-01", unidades: 40 },
      { id: uuid("e", 3), linea_id: LINEA.c301_l2, periodo: "2026-11-01", unidades: 120 },
      { id: uuid("e", 4), linea_id: LINEA.c302_l1, periodo: "2027-01-01", unidades: 200 },
      { id: uuid("e", 5), linea_id: LINEA.c303_l1, periodo: "2027-02-01", unidades: 50 },
      { id: uuid("e", 6), linea_id: LINEA.c303_l2, periodo: "2027-02-01", unidades: 30 },
      { id: uuid("e", 7), linea_id: LINEA.c304_l1, periodo: "2026-12-01", unidades: 50 },
      { id: uuid("e", 8), linea_id: LINEA.c305_l1, periodo: "2026-12-01", unidades: 500 },
    ],
    fotos: [],
    proveedores: [
      { id: PROVEEDOR.norte, nombre: "Proveedor Norte", pais: "Panamá" },
      { id: PROVEEDOR.delta, nombre: "Textiles Delta Ltd.", pais: "Estados Unidos" },
      { id: PROVEEDOR.hilados, nombre: "Hilados Andinos SAC", pais: "Perú" },
    ],
    viajes: [{ ...VIAJES.v269901 }, { ...VIAJES.v269902 }],
    marcas: MARCAS.map((m) => ({ id: m.id, agrupacion_marca_id: m.agrupacion_marca_id })),
  };
};

/** Reemplaza las tablas de compras de `escenario` por el ejemplo (llamar después de `reiniciarEscenario({ sembrar: false })`). */
export function sembrarProformas(): void {
  const d = datosEjemplo();
  const base = { activo: true, created_at: SELLO, updated_at: SELLO };
  const cancelada = { ...d.compras[0], id: COMPRA.c305, numero: "C-000305", numero_oc: null, estado: "cancelada" };
  Object.assign(escenario.tablas, {
    compras: [...d.compras, cancelada].map((c) => ({ ...base, ...c, nota: CENTINELA, usuario_nombre: CENTINELA, perfil_id: null, pagos_con_igv: false, pagos_revision: 0, revision: 0, cancelada_at: null, excede_tope_al_confirmar: [] })),
    compra_lineas: d.lineas.map((l) => ({ ...base, ...l, nota: CENTINELA, avisos: [], alcance: {}, destino: "cd", tienda_id: null, unidades_recibidas: 0, llegada_periodo: "2026-12-01", clave_importacion: null })),
    compra_linea_entregas: d.entregas.map((e) => ({ ...base, ...e, origen: "manual" })),
    compra_linea_fotos: [],
    proveedores: d.proveedores.map((p) => ({ ...base, ...p, codigo: null, ciudad: CENTINELA, direccion: CENTINELA, identificacion: CENTINELA, nota: CENTINELA, es_intercompany: false })),
    proveedor_contactos: d.proveedores.map((p, i) => ({ ...base, id: uuid("1", i + 1), proveedor_id: p.id, nombre: CENTINELA, telefono: "999000111", correo: `${CENTINELA}@example.invalid` })),
    compra_pagos: [{ ...base, id: uuid("2", 1), compra_id: COMPRA.c301, tipo: "contado", fecha: "2026-12-30", monto: 640, nota: CENTINELA }],
    compra_viajes: d.viajes.map((v) => ({ ...base, ...v, estado: "abierto", nota: CENTINELA })),
    marcas: MARCAS.map((m) => ({ ...base, ...m })),
  });
}

// ─── El cliente ───

export const registro = {
  /** Cada `select`, con su tabla y sus columnas, en orden. */
  selects: [] as { tabla: string; columnas: string }[],
  /** Tabla cuya lectura falla (para el `500`). */
  falla: null as string | null,
};
export const reiniciarRegistro = (): void => {
  registro.selects = [];
  registro.falla = null;
};

const ESCRITURAS = new Set(["insert", "update", "upsert", "delete"]);
type Respuesta = { data: Fila | Fila[] | null; error: unknown };

function envolver(consulta: object, tabla: string): unknown {
  let columnas = "*";
  const proyectar = (r: Respuesta): Respuesta => {
    if (registro.falla === tabla) return { data: null, error: { code: "XX000", message: "fallo simulado", details: null, hint: null } };
    if (columnas === "*" || columnas.includes("(") || r.data === null) return r;
    const lista = columnas.split(",").map((c) => c.trim());
    const recortar = (f: Fila): Fila => Object.fromEntries(lista.map((c) => [c, f[c]]));
    return { ...r, data: Array.isArray(r.data) ? r.data.map(recortar) : recortar(r.data) };
  };
  const proxy: object = new Proxy(consulta, {
    get(objetivo, prop) {
      if (typeof prop === "string" && ESCRITURAS.has(prop)) throw new Error(`Proformas intentó ${prop} en ${tabla}`);
      const valor: unknown = Reflect.get(objetivo, prop, objetivo);
      if (typeof valor !== "function") return valor;
      if (prop === "then") return (si: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve(objetivo as PromiseLike<Respuesta>).then(proyectar).then(si, no);
      return (...args: unknown[]) => {
        if (prop === "select") {
          columnas = typeof args[0] === "string" ? args[0] : "*";
          registro.selects.push({ tabla, columnas });
        }
        const r: unknown = valor.apply(objetivo, args);
        return r === objetivo ? proxy : r;
      };
    },
  });
  return proxy;
}

export function clienteProformas() {
  const base = clienteFalso();
  return { from: (tabla: string) => envolver(base.from(tabla), tabla), rpc: base.rpc };
}
