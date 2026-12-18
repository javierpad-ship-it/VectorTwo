import type {
  CierreApi,
  EmbarqueApi,
  EmbarqueVacioApi,
  GrupoCompraLlegadaApi,
  GrupoEmbarqueLlegadaApi,
  LlegadasApi,
  VistaCerrarLlegadasApi,
} from "../src/lib/compras/agrupadores/tipos-api";
import { embarqueApi261101, PERFIL_AGR } from "./agrupadores.fixture";

/**
 * Datos sintéticos de «Por cerrar» (ficha 08e §2), con la forma de la API: `k' = nov-2026`, periodo actual dic-2026. Embarques 261101 (300 u
 * vencidas: 200 directas y T1 100; T2 llega en ene-2027) y 261102 (250 u, estimado por una recepción heredada); compra sin embarque
 * C-000052 · OC 4512 de «Taller Lima Centro» (oct 200 y nov 100). Alerta: 3 llegadas · 850 u. Sin datos reales.
 */

const id = (bloque: string, n: number) => `e8e${bloque}0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const ID_LLEGADAS = {
  e261101: id("1", 1),
  e261102: id("1", 2),
  e260301: id("1", 3),
  t1: id("2", 1),
  t2: id("2", 2),
  c31: id("3", 31),
  c40: id("3", 40),
  c52: id("3", 52),
  cierre1: id("4", 1),
  cierre2: id("4", 2),
};

const base = embarqueApi261101();

export const embarque261101 = (): EmbarqueApi => ({
  ...base,
  id: ID_LLEGADAS.e261101,
  codigo: "261101",
  nombre: "Nov-26 · Proveedor Norte",
  estado: "en_transito",
  revision: 4,
  proveedores: [{ id: "p-norte", nombre: "Proveedor Norte" }],
  responsable_efectivo: { perfil_id: PERFIL_AGR.c1, nombre: "Comprador C1", origen: "propio" },
  ingreso: {
    ...base.ingreso,
    por_ingresar: 500,
    asignadas: 500,
    por_mes: [
      { mes: "2026-11", unidades: 300, posibles: 0, paquetes: ["T1"] },
      { mes: "2027-01", unidades: 200, posibles: 0, paquetes: ["T2"] },
    ],
    primer_mes: "2026-11",
    estado: "ingreso_vencido",
    ocs: ["4501"],
  },
});

export const embarque261102 = (): EmbarqueApi => ({
  ...base,
  id: ID_LLEGADAS.e261102,
  codigo: "261102",
  nombre: "Oct-26 · Proveedor Norte",
  estado: "planificado",
  revision: 2,
  viaje: null,
  fecha_llegada_estimada: "2026-10-15",
  periodo_llegada: "2026-10",
  proveedores: [{ id: "p-norte", nombre: "Proveedor Norte" }],
  responsable_efectivo: null,
  ingreso: { ...base.ingreso, por_ingresar: 250, asignadas: 400, por_mes: [{ mes: "2026-10", unidades: 250, posibles: 0, paquetes: [] }], primer_mes: "2026-10", estado: "ingreso_vencido", ocs: ["4502"] },
});

export const grupo261101 = (): GrupoEmbarqueLlegadaApi => ({
  tipo: "embarque",
  id: ID_LLEGADAS.e261101,
  rotulo: "Embarque 261101",
  embarque: embarque261101(),
  vencido: 300,
  vencido_posibles: 0,
  meses: ["2026-11"],
  paquetes: [
    { paquete: null, meses: ["2026-11"], vencido: 200, vencido_posibles: 0, compras: [{ id: ID_LLEGADAS.c31, numero: "C-000031", numero_oc: "4501", proveedor: "Proveedor Norte", unidades: 200, sin_oc: false, etapa: "oc_emitida" }], estimado: false, desalineadas: 0, fija_paquete: null, estado_embarque_despues: null, bloqueo_cierre: null },
    {
      paquete: { id: ID_LLEGADAS.t1, codigo: "T1", nombre: "Bolsos", ingreso_propio: false, fecha_ingreso: null },
      meses: ["2026-11"],
      vencido: 100,
      vencido_posibles: 0,
      compras: [{ id: ID_LLEGADAS.c31, numero: "C-000031", numero_oc: "4501", proveedor: "Proveedor Norte", unidades: 100, sin_oc: false, etapa: "oc_emitida" }],
      estimado: false,
      desalineadas: 0,
      fija_paquete: "2026-11-20",
      estado_embarque_despues: null,
      bloqueo_cierre: null,
    },
  ],
  no_vencido: [{ mes: "2027-01", unidades: 200, posibles: 0, paquetes: ["T2"] }],
  compras: [{ id: ID_LLEGADAS.c31, numero: "C-000031", numero_oc: "4501", proveedor: "Proveedor Norte", unidades: 300, sin_oc: false, etapa: "oc_emitida" }],
  estimado: false,
  borradores_excluidos: 1,
  desalineadas: 0,
  estado_embarque_despues: null,
  bloqueo_cierre: null,
});

export const grupo261102 = (): GrupoEmbarqueLlegadaApi => ({
  tipo: "embarque",
  id: ID_LLEGADAS.e261102,
  rotulo: "Embarque 261102",
  embarque: embarque261102(),
  vencido: 250,
  vencido_posibles: 0,
  meses: ["2026-10"],
  paquetes: [{ paquete: null, meses: ["2026-10"], vencido: 250, vencido_posibles: 0, compras: [{ id: ID_LLEGADAS.c40, numero: "C-000040", numero_oc: "4502", proveedor: "Proveedor Norte", unidades: 250, sin_oc: false, etapa: "oc_emitida" }], estimado: true, desalineadas: 0, fija_paquete: null, estado_embarque_despues: "recibido", bloqueo_cierre: null }],
  no_vencido: [],
  compras: [{ id: ID_LLEGADAS.c40, numero: "C-000040", numero_oc: "4502", proveedor: "Proveedor Norte", unidades: 250, sin_oc: false, etapa: "oc_emitida" }],
  estimado: true,
  borradores_excluidos: 0,
  desalineadas: 0,
  estado_embarque_despues: "recibido",
  bloqueo_cierre: null,
});

export const grupoC52 = (): GrupoCompraLlegadaApi => ({
  tipo: "compra",
  id: ID_LLEGADAS.c52,
  rotulo: "Compra C-000052 · OC 4512",
  compra: { id: ID_LLEGADAS.c52, numero: "C-000052", numero_oc: "4512", revision: 3, proveedor: { id: "p-taller", nombre: "Taller Lima Centro" }, fecha_compra: "2026-09-10" },
  vencido: 300,
  meses: ["2026-10", "2026-11"],
  lineas: 2,
  entregas: [
    { linea_id: id("5", 1), entrega_id: id("6", 1), periodo: "2026-10", unidades: 200 },
    { linea_id: id("5", 2), entrega_id: id("6", 2), periodo: "2026-11", unidades: 100 },
  ],
  estimado: false,
  bloqueo_cierre: null,
});

export const vacio260301 = (): EmbarqueVacioApi => ({
  id: ID_LLEGADAS.e260301,
  codigo: "260301",
  nombre: "Planificado del Excel de fechas",
  rotulo: "Embarque 260301",
  estado: "planificado",
  periodo_llegada: "2026-03",
  fecha_llegada_estimada: "2026-03-10",
  revision: 1,
  responsable_efectivo: null,
});

export const cierreVigente = (): CierreApi => ({
  id: ID_LLEGADAS.cierre1,
  lote_id: ID_LLEGADAS.cierre1,
  tipo: "embarque",
  rotulo: "Embarque 261090",
  embarque: { id: id("1", 90), codigo: "261090" },
  paquete: null,
  compra: null,
  k_prima: "2026-11",
  unidades: 120,
  compras: [{ compra_id: id("3", 20), numero: "C-000020", unidades: 120 }],
  estado_embarque_antes: "planificado",
  estado_embarque_despues: "recibido",
  paquete_ingreso_fijado: null,
  nota: "Llegó completo",
  por: { perfil_id: PERFIL_AGR.pl, nombre: "Planner P" },
  // 4-dic 15:00 UTC = 10:00 en Lima.
  at: "2026-12-04T15:00:00.000Z",
  revertido: null,
});

export const cierreDeshecho = (): CierreApi => ({
  ...cierreVigente(),
  id: ID_LLEGADAS.cierre2,
  lote_id: ID_LLEGADAS.cierre2,
  rotulo: "Paquete T9 de 261080",
  tipo: "paquete",
  unidades: 40,
  nota: null,
  revertido: { at: "2026-12-05T14:00:00.000Z", por: { perfil_id: PERFIL_AGR.pl, nombre: "Planner P" }, motivo: "No había llegado" },
});

export const llegadasEjemplo = (): Extract<LlegadasApi, { estado: "ok" }> => ({
  estado: "ok",
  k_prima: "2026-11",
  periodo_actual: "2026-12",
  grupos: [grupo261102(), grupoC52(), grupo261101()],
  vacios: [vacio260301()],
  totales: { llegadas: 3, embarques: 2, compras: 1, unidades: 850, unidades_posibles: 0 },
  totales_todos: { llegadas: 3, embarques: 2, compras: 1, unidades: 850, unidades_posibles: 0 },
  cierres_recientes: [cierreVigente(), cierreDeshecho()],
  cierres_truncado: false,
});

export const vistaCerrarBloque = (): VistaCerrarLlegadasApi => ({
  huella_plan: "0123456789abcdef0123456789abcdef",
  k_prima: "2026-11",
  unidades: 850,
  texto: "Cerrar 3 llegadas · 850 u sin mover stock.",
  grupos: [
    { tipo: "embarque", objeto_id: ID_LLEGADAS.e261102, rotulo: "Embarque 261102", unidades: 250, meses: ["2026-10"], compras: [], no_vencido: [], borradores_excluidos: 0, estimado: true, estado_embarque: "planificado", estado_embarque_despues: "recibido", aviso_estado: null, fija_paquete: null },
    { tipo: "embarque", objeto_id: ID_LLEGADAS.e261101, rotulo: "Embarque 261101", unidades: 300, meses: ["2026-11"], compras: [], no_vencido: [{ mes: "2027-01", unidades: 200, posibles: 0, paquetes: ["T2"] }], borradores_excluidos: 1, estimado: false, estado_embarque: "en_transito", estado_embarque_despues: null, aviso_estado: null, fija_paquete: null },
    { tipo: "compra", objeto_id: ID_LLEGADAS.c52, rotulo: "Compra C-000052 · OC 4512", unidades: 300, meses: ["2026-10", "2026-11"], compras: [], no_vencido: [], borradores_excluidos: 0, estimado: false, estado_embarque: null, estado_embarque_despues: null, aviso_estado: null, fija_paquete: null },
  ],
});

export const vistaCerrarT1 = (): VistaCerrarLlegadasApi => ({
  huella_plan: "fedcba9876543210fedcba9876543210",
  k_prima: "2026-11",
  unidades: 100,
  texto: "Cerrar 1 llegada · 100 u sin mover stock.",
  grupos: [{ tipo: "paquete", objeto_id: ID_LLEGADAS.t1, rotulo: "Paquete T1 de 261101", unidades: 100, meses: ["2026-11"], compras: [], no_vencido: [], borradores_excluidos: 0, estimado: false, estado_embarque: "en_transito", estado_embarque_despues: null, aviso_estado: null, fija_paquete: "2026-11-20" }],
});
