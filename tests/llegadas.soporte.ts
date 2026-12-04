import type { CompraRegistro, EntregaRegistro, LineaRegistro, Mes, RecepcionRegistro } from "@/lib/compras/tipos";
import type { AsignacionRegistro, EmbarqueRegistro, PaqueteRegistro } from "@/lib/compras/agrupadores/tipos";
import { clasificarAsignacion, mesDeDestino, pendientesPorParte, periodoLlegada, type ContextoMovimiento } from "@/lib/compras/agrupadores/movimiento";
import type { AsignacionLlegada, EntradaLlegadas } from "@/lib/compras/agrupadores/llegadas";

/**
 * El ejemplo de la ficha 08e (§2), puro y sin base: `k' = nov-2026`, hoy 04-dic-2026. Todo inventado.
 *  - Embarque 261101 · en tránsito · Ingreso CD 20-nov; paquete T1 sin ingreso propio y T2 con ingreso propio el 10-ene-2027. C-000031 l1 de
 *    500 u: entrega nov 300 (200 directas y 100 en T1) y ene 200 (en T2). Vencido: 300.
 *  - Embarque 261102 · planificado · Ingreso CD 15-oct, sin paquetes. C-000040 l1 de 400 u (entrega oct toda asignada), con una recepción
 *    manual heredada de 150 en oct. Vencido: 250 (estimado).
 *  - Compra C-000052 · OC 4512 sin embarque: l1 200 u (oct) y l2 100 u (nov). Vencido: 300.
 */

const id = (prefijo: string, n: number) => `${prefijo}000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const K_PRIMA_EJEMPLO: Mes = "2026-11";
export const ID = {
  e261101: id("e1", 1),
  e261102: id("e1", 2),
  t1: id("f1", 1),
  t2: id("f1", 2),
  c31: id("c1", 31),
  c40: id("c1", 40),
  c52: id("c1", 52),
  l31: id("d1", 31),
  l40: id("d1", 40),
  l52a: id("d1", 521),
  l52b: id("d1", 522),
  e31Nov: id("aa", 311),
  e31Ene: id("aa", 312),
  e40Oct: id("aa", 401),
  e52Oct: id("aa", 521),
  e52Nov: id("aa", 522),
  aDirecta: id("ab", 1),
  aT1: id("ab", 2),
  aT2: id("ab", 3),
  a40: id("ab", 4),
  r40: id("ac", 1),
};

const embarque = (p: Partial<EmbarqueRegistro> & Pick<EmbarqueRegistro, "id" | "codigo" | "fecha_llegada_estimada">): EmbarqueRegistro => {
  const base: EmbarqueRegistro = {
    nombre: `Embarque ${p.codigo}`,
    tipo: "importacion",
    viaje_id: null,
    responsable_id: null,
    referencia_logistica: null,
    puerto_embarque: null,
    fecha_salida_estimada: null,
    fecha_puerto_estimada: null,
    fecha_inicio_operativo_estimada: null,
    hora_inicio_operativo: null,
    fecha_ingreso_estimada: null,
    fecha_llegada_real: null,
    periodo_llegada: "",
    hito_confirmado: null,
    origen: null,
    estado: "planificado",
    nota: null,
    revision: 1,
    ...p,
  };
  return { ...base, periodo_llegada: periodoLlegada(base.fecha_llegada_real, base.fecha_ingreso_estimada, base.fecha_llegada_estimada) };
};

const compra = (p: Partial<CompraRegistro> & Pick<CompraRegistro, "id" | "numero">): CompraRegistro => ({
  proveedor_id: id("bb", 1),
  proveedor_nombre: "Proveedor Norte",
  origen: "comprador",
  estado: "confirmada",
  fecha_compra: "2026-09-01",
  moneda: "PEN",
  cancelada_at: null,
  revision: 1,
  numero_oc: null,
  ...p,
});

const linea = (p: Partial<LineaRegistro> & Pick<LineaRegistro, "id" | "compra_id" | "unidades">): LineaRegistro => ({
  tipo: "especifica",
  genero_mundo_linea_id: null,
  equivalencia_id: null,
  marca_id: null,
  agrupacion_marca_id: null,
  tallas: "ambas",
  unidades_recibidas: 0,
  unidades_canceladas: 0,
  costo_unitario: null,
  destino: "cd",
  tienda_id: null,
  alcance: {},
  activo: true,
  ...p,
});

const entrega = (i: string, l: string, periodo: Mes, unidades: number): EntregaRegistro => ({ id: i, linea_id: l, periodo, unidades, origen: "manual" });

export function ctxEjemplo(): ContextoMovimiento {
  const paquetes: PaqueteRegistro[] = [
    { id: ID.t1, embarque_id: ID.e261101, codigo: "T1", nombre: "Paquete T1", responsable_id: null, estado: "abierto", nota: null, fecha_ingreso_estimada: null, periodo_ingreso: null },
    { id: ID.t2, embarque_id: ID.e261101, codigo: "T2", nombre: "Paquete T2", responsable_id: null, estado: "abierto", nota: null, fecha_ingreso_estimada: "2027-01-10", periodo_ingreso: "2027-01" },
  ];
  const asignaciones: AsignacionRegistro[] = [
    { id: ID.aDirecta, entrega_id: ID.e31Nov, embarque_id: ID.e261101, paquete_id: null, unidades: 200 },
    { id: ID.aT1, entrega_id: ID.e31Nov, embarque_id: ID.e261101, paquete_id: ID.t1, unidades: 100 },
    { id: ID.aT2, entrega_id: ID.e31Ene, embarque_id: ID.e261101, paquete_id: ID.t2, unidades: 200 },
    { id: ID.a40, entrega_id: ID.e40Oct, embarque_id: ID.e261102, paquete_id: null, unidades: 400 },
  ];
  const recepciones: RecepcionRegistro[] = [{ id: ID.r40, linea_id: ID.l40, recibida_periodo: "2026-10", unidades: 150, fecha_recepcion: "2026-10-20", origen: "manual" }];
  return {
    k_prima: K_PRIMA_EJEMPLO,
    viajes: [],
    embarques: [
      embarque({ id: ID.e261101, codigo: "261101", fecha_llegada_estimada: "2026-11-20", estado: "en_transito" }),
      embarque({ id: ID.e261102, codigo: "261102", fecha_llegada_estimada: "2026-10-15" }),
    ],
    paquetes,
    asignaciones,
    compras: [
      compra({ id: ID.c31, numero: "C-000031" }),
      compra({ id: ID.c40, numero: "C-000040" }),
      compra({ id: ID.c52, numero: "C-000052", numero_oc: "4512", proveedor_nombre: "Taller Lima Centro" }),
    ],
    lineas: [
      linea({ id: ID.l31, compra_id: ID.c31, unidades: 500 }),
      linea({ id: ID.l40, compra_id: ID.c40, unidades: 400, unidades_recibidas: 150 }),
      linea({ id: ID.l52a, compra_id: ID.c52, unidades: 200 }),
      linea({ id: ID.l52b, compra_id: ID.c52, unidades: 100 }),
    ],
    entregas: [
      entrega(ID.e31Nov, ID.l31, "2026-11", 300),
      entrega(ID.e31Ene, ID.l31, "2027-01", 200),
      entrega(ID.e40Oct, ID.l40, "2026-10", 400),
      entrega(ID.e52Oct, ID.l52a, "2026-10", 200),
      entrega(ID.e52Nov, ID.l52b, "2026-11", 100),
    ],
    repartos: [],
    recepciones,
    viaje_de_compra: {},
    repartos_por_id: new Map(),
    nodos: new Map(),
  };
}

/** La entrada de `llegadasVencidas` armada como la arma `servicio.ts` (asignaciones de la tarjeta de 08f más su entrega). */
export function entradaDe(ctx: ContextoMovimiento, k: Mes = K_PRIMA_EJEMPLO): EntradaLlegadas {
  const p = pendientesPorParte(ctx);
  const entrega = new Map(ctx.entregas.map((e) => [e.id, e]));
  const lineaDe = new Map(ctx.lineas.map((l) => [l.id, l]));
  const compraDe = new Map(ctx.compras.map((c) => [c.id, c]));
  const paqueteDe = new Map(ctx.paquetes.map((x) => [x.id, x]));
  return {
    k_prima: k,
    embarques: ctx.embarques.map((e) => ({
      embarque: { id: e.id, codigo: e.codigo, nombre: e.nombre, estado: e.estado, revision: e.revision, mes: e.periodo_llegada, fecha_llegada_estimada: e.fecha_llegada_estimada, fecha_ingreso_estimada: e.fecha_ingreso_estimada, fecha_llegada_real: e.fecha_llegada_real },
      asignaciones: ctx.asignaciones
        .filter((a) => a.embarque_id === e.id)
        .map((a): AsignacionLlegada => {
          const en = entrega.get(a.entrega_id) as EntregaRegistro;
          const l = lineaDe.get(en.linea_id) as LineaRegistro;
          const c = compraDe.get(l.compra_id) as CompraRegistro;
          const historica = clasificarAsignacion(c, l).historica;
          const pq = a.paquete_id ? paqueteDe.get(a.paquete_id) : undefined;
          return {
            id: a.id,
            unidades: a.unidades,
            pendiente: historica ? 0 : (p.asignaciones.get(a.id)?.pendiente ?? a.unidades),
            historica,
            mes: mesDeDestino(e, pq),
            paquete: pq ? { id: pq.id, codigo: pq.codigo, ingreso_propio: pq.periodo_ingreso !== null } : null,
            compra: { id: c.id, estado: c.estado, revision: c.revision, numero: c.numero, numero_oc: c.numero_oc ?? null },
            marca: "Sin marca",
            entrega_id: en.id,
            linea_id: l.id,
            periodo_entrega: en.periodo,
            estimada: p.asignaciones.get(a.id)?.estimada ?? false,
          };
        }),
      paquetes: ctx.paquetes.filter((x) => x.embarque_id === e.id).map((x) => ({ id: x.id, codigo: x.codigo, nombre: x.nombre, estado: x.estado, fecha_ingreso: x.fecha_ingreso_estimada })),
    })),
    compras: ctx.compras.map((c) => ({ id: c.id, numero: c.numero, numero_oc: c.numero_oc ?? null, estado: c.estado, revision: c.revision, proveedor: { id: c.proveedor_id, nombre: c.proveedor_nombre }, fecha_compra: c.fecha_compra })),
    sueltas: [...p.sueltas.values()].map((s) => ({ compra_id: (lineaDe.get(s.linea_id) as LineaRegistro).compra_id, linea_id: s.linea_id, entrega_id: s.entrega_id, periodo: s.periodo, pendiente: s.pendiente, estimada: s.estimada })),
  };
}

/** Una recepción de cierre como la escribe `cerrar_llegadas` (dirigida, en el mes de su entrega). */
export function recepcionDeCierre(n: number, lineaId: string, entregaId: string, asignacionId: string | null, unidades: number, periodo: Mes): RecepcionRegistro {
  return { id: id("ad", n), linea_id: lineaId, recibida_periodo: periodo, unidades, fecha_recepcion: `${periodo}-28`, origen: "cierre", entrega_id: entregaId, asignacion_id: asignacionId, cierre_id: id("ae", n) };
}
