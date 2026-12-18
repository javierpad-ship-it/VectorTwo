import { etiquetaMesCorta, mesDe } from "@/lib/compras/reglas";
import type { CompraRegistro, EntregaRegistro, LineaRegistro, Mes } from "@/lib/compras/tipos";
import { embarqueAdmiteComoDestino, embarqueAdmiteOperacion, validarGuardarEmbarqueFechas } from "./estados";
import { etiquetaDiaMes, ordenDeFechasRoto } from "./fechas";
import {
  aplicarMovimientos,
  clasificarAsignacion,
  conSintetico,
  embarqueSintetico,
  mesDeDestino,
  pendientesPorParte,
  pisoDePaquete,
  planMoverAPaquete,
  planPasarPendientes,
  rotuloOc,
  sha256Hex,
  type ContextoMovimiento,
  type MovimientoPlan,
  type PendientesPorParte,
  type PlanAplicable,
  type RechazoPlan,
} from "./movimiento";
import { ingresoDeEmbarque, type AsignacionTarjeta } from "./tarjetas";
import type { AvisoDetalleApi, EfectoTarjetaApi, OcMovidaApi, VistaMoverOcApi, VistaPartirApi } from "./tipos-api";
import {
  ID_AGRUPADOR_NUEVO,
  MAX_ITEMS_MOVIMIENTO,
  type AsignacionRegistro,
  type CausaFecha,
  type EmbarqueRegistro,
  type ModoPartir,
  type MotivoFuncionAgrupador,
  type PaqueteRegistro,
} from "./tipos";

/**
 * «Mover OC a otro embarque» y «Partir ingreso» (ficha 08m, §3.5). PUROS y deterministas: sin Supabase, sin reloj y sin `src/lib/flujo/`.
 * Son atajos sobre los planes de `movimiento.ts`: Mover delega en `planPasarPendientes` (con la OC ENTERA derivada aquí, R-1) y Partir en
 * `planMoverAPaquete` (mismo contenedor) o `planPasarPendientes` (otro contenedor), con el agrupador nuevo como registro sintético
 * (`ID_AGRUPADOR_NUEVO`, el marcador que sustituye `embarque_partir`). El efecto en las tarjetas se calcula con la MISMA regla de la tarjeta
 * (`ingresoDeEmbarque`) sobre el contexto simulado tras aplicar los movimientos (R-20, M-9), nunca restando lo movido.
 *
 * Importa `tarjetas.ts` (de servidor): este archivo solo lo usan el servicio y las pruebas, nunca la pantalla.
 */

// ─── Entradas y resultados ───

export type EntradaMoverOc = {
  embarque_id: string;
  revision: number;
  compras: readonly string[];
  embarque_destino_id: string;
  revision_destino: number;
  paquete_destino_id: string | null;
  causa: CausaFecha;
  motivo: string;
  /** Ids de los embarques con una validación abierta contra «Por recibir» (08f; los lee el servicio). */
  validaciones_abiertas: readonly string[];
  /** Quien mira puede cancelar un embarque (admin, planner, gerente de compras): cambia el texto de `origen_sin_pendiente`. */
  puede_cancelar: boolean;
};

export type ResultadoMoverOc = { ok: true; vista: VistaMoverOcApi; aplicable: PlanAplicable } | RechazoPlan;

/** El paquete nuevo de Partir (mismo contenedor), como llega del cuerpo ya validado. */
export type PaqueteNuevo = { codigo?: string; nombre: string; responsable_id: string | null; nota?: string | null; fecha_ingreso_stock: string };

/** El embarque nuevo de Partir (otro contenedor), sin tipo ni viaje (se heredan del origen, decisión 530). */
export type EmbarqueNuevo = {
  codigo?: string;
  nombre: string;
  responsable_id: string | null;
  referencia_logistica?: string | null;
  puerto_embarque?: string | null;
  origen?: string | null;
  nota?: string | null;
  fecha_salida_estimada?: string | null;
  fecha_puerto_estimada?: string | null;
  fecha_llegada_estimada: string;
  fecha_inicio_operativo_estimada?: string | null;
  hora_inicio_operativo?: string | null;
  fecha_ingreso_estimada?: string | null;
};

export type EntradaPartir = {
  embarque_id: string;
  revision: number;
  items: readonly { asignacion_id: string; unidades: number }[];
  causa: CausaFecha;
  motivo: string;
  validaciones_abiertas: readonly string[];
  puede_cancelar: boolean;
} & ({ modo: "paquete"; paquete: PaqueteNuevo } | { modo: "embarque"; embarque: EmbarqueNuevo });

/**
 * Lo que se manda a `embarque_partir(p_plan, p_actor)` (08m §2.2): el modo, el origen con su revisión, los campos del agrupador nuevo para
 * `guardar_paquete` o `guardar_embarque` (solo las claves con valor; sin `tipo` ni `viaje_id`) y el plan de `aplicar_movimiento_agrupador` con
 * el marcador `"nuevo"` donde va el id que todavía no existe.
 */
export type PlanFuncionPartir = {
  modo: ModoPartir;
  embarque_origen: { id: string; revision: number };
  nuevo: Record<string, string | null>;
  movimiento: PlanAplicable;
};

export type ResultadoPartir = { ok: true; vista: VistaPartirApi; aplicable: PlanAplicable; planFuncion: PlanFuncionPartir } | RechazoPlan;

// ─── Ayudas ───

const rechazo = (motivo: MotivoFuncionAgrupador, detalle?: string): RechazoPlan => (detalle === undefined ? { ok: false, motivo } : { ok: false, motivo, detalle });
/** Rechazo cuyo `detalle` ya es el mensaje entero para la pantalla (M-4 ajustado, R-24). */
const rechazoCompleto = (motivo: MotivoFuncionAgrupador, detalle: string): RechazoPlan => ({ ok: false, motivo, detalle, detalle_completo: true });

const unidadesTexto = (n: number) => `${n.toLocaleString("es-PE")} u`;
/** `2027-03-10` → `10-mar-27` (fechas cortas de UX 7). */
const fechaCorta = (f: string) => `${etiquetaDiaMes(f)}-${f.slice(2, 4)}`;
const ordenar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const nulo = <T>(v: T | null | undefined): T | null => (v === undefined ? null : v);

/** Índice mínimo del contexto para lo que arma este archivo (el de `movimiento.ts` es privado). */
class Mapas {
  readonly embarque: Map<string, EmbarqueRegistro>;
  readonly paquete: Map<string, PaqueteRegistro>;
  readonly entrega: Map<string, EntregaRegistro>;
  readonly linea: Map<string, LineaRegistro>;
  readonly compra: Map<string, CompraRegistro>;
  readonly asignacion: Map<string, AsignacionRegistro>;

  constructor(readonly ctx: ContextoMovimiento) {
    this.embarque = new Map(ctx.embarques.map((x) => [x.id, x]));
    this.paquete = new Map(ctx.paquetes.map((x) => [x.id, x]));
    this.entrega = new Map(ctx.entregas.map((x) => [x.id, x]));
    this.linea = new Map(ctx.lineas.map((x) => [x.id, x]));
    this.compra = new Map(ctx.compras.map((x) => [x.id, x]));
    this.asignacion = new Map(ctx.asignaciones.map((x) => [x.id, x]));
  }

  /** Entrega, línea y compra de una asignación (`null` si el contexto no las trae). */
  de(a: AsignacionRegistro): { entrega: EntregaRegistro; linea: LineaRegistro; compra: CompraRegistro; historica: boolean } | null {
    const entrega = this.entrega.get(a.entrega_id);
    const linea = entrega ? this.linea.get(entrega.linea_id) : undefined;
    const compra = linea ? this.compra.get(linea.compra_id) : undefined;
    if (!entrega || !linea || !compra) return null;
    return { entrega, linea, compra, historica: clasificarAsignacion(compra, linea).historica };
  }

  asignacionesDe(embarqueId: string): AsignacionRegistro[] {
    return this.ctx.asignaciones.filter((a) => a.embarque_id === embarqueId);
  }

  etiquetaLinea(l: LineaRegistro): string {
    return this.ctx.etiquetas_linea?.get(l.id) ?? (l.tipo === "especifica" ? "" : "lote");
  }
}

/** «La línea DENIM · ALFA de la OC 4501» (o «Una línea de la compra C-000204» si no hay etiqueta). */
function nombreLinea(m: Mapas, linea: LineaRegistro, compra: CompraRegistro): string {
  const etiqueta = m.etiquetaLinea(linea);
  return etiqueta ? `La línea ${etiqueta} de la ${rotuloOcLargo(compra)}` : `Una línea de la ${rotuloOcLargo(compra)}`;
}

/** «OC 4501» o «compra C-000204» (para frases como «la OC 4501» / «la compra C-000204»). */
const rotuloOcLargo = (c: Pick<CompraRegistro, "numero" | "numero_oc">) => (c.numero_oc ? `OC ${c.numero_oc}` : `compra ${c.numero}`);

/**
 * El contexto tal como quedará tras aplicar `movimientos` (R-20): entregas y asignaciones finales, con ids sintéticos para las nuevas. Lo que
 * no cambia se conserva tal cual. `null` si los movimientos no se pueden aplicar (no debería pasar: el plan ya los aplicó).
 */
export function contextoSimulado(ctx: ContextoMovimiento, movimientos: readonly MovimientoPlan[]): ContextoMovimiento | null {
  const ap = aplicarMovimientos(ctx, movimientos);
  if (!ap.ok) return null;
  const entregas = new Map(ctx.entregas.map((e) => [e.id, e]));
  const idNueva = new Map<string, string>();
  const claveDe = (lineaId: string, periodo: Mes) => `${lineaId}|${mesDe(periodo)}`;
  for (const ef of ap.entregas) {
    if (ef.id !== null) {
      if (ef.borrada) entregas.delete(ef.id);
      else {
        const e = entregas.get(ef.id);
        if (e) entregas.set(ef.id, { ...e, unidades: ef.unidades });
      }
      continue;
    }
    if (ef.borrada) continue;
    const id = `simulada:entrega:${claveDe(ef.linea_id, ef.periodo)}`;
    idNueva.set(claveDe(ef.linea_id, ef.periodo), id);
    entregas.set(id, { id, linea_id: ef.linea_id, periodo: ef.periodo, unidades: ef.unidades, origen: ef.origen });
  }
  const asignaciones = new Map(ctx.asignaciones.map((a) => [a.id, a]));
  ap.asignaciones.forEach((af, i) => {
    const entregaId = af.entrega_id ?? idNueva.get(claveDe(af.linea_id, af.periodo));
    if (af.id !== null && (af.borrada || entregaId === undefined)) {
      asignaciones.delete(af.id);
      return;
    }
    if (af.borrada || entregaId === undefined) return;
    const id = af.id ?? `simulada:asignacion:${i}`;
    asignaciones.set(id, { id, entrega_id: entregaId, embarque_id: af.embarque_id, paquete_id: af.paquete_id, unidades: af.unidades });
  });
  return { ...ctx, entregas: [...entregas.values()], asignaciones: [...asignaciones.values()] };
}

/** Las asignaciones de un embarque como las pide `tarjetas.ts` (la misma regla que `asignacionesTarjeta` del servicio, sin la marca). */
function asignacionesTarjeta(m: Mapas, pend: PendientesPorParte, e: EmbarqueRegistro): AsignacionTarjeta[] {
  const salida: AsignacionTarjeta[] = [];
  for (const a of m.asignacionesDe(e.id)) {
    const d = m.de(a);
    if (!d) continue;
    const paquete = a.paquete_id ? m.paquete.get(a.paquete_id) : undefined;
    salida.push({
      id: a.id,
      unidades: a.unidades,
      pendiente: d.historica ? 0 : (pend.asignaciones.get(a.id)?.pendiente ?? a.unidades),
      historica: d.historica,
      mes: mesDeDestino(e, paquete),
      paquete: paquete ? { id: paquete.id, codigo: paquete.codigo, ingreso_propio: paquete.periodo_ingreso !== null } : null,
      compra: { id: d.compra.id, estado: d.compra.estado, revision: d.compra.revision, numero: d.compra.numero, numero_oc: d.compra.numero_oc ?? null },
      marca: "",
      periodo_entrega: mesDe(d.entrega.periodo),
    });
  }
  return salida;
}

/**
 * Por ingresar de un embarque (la cifra de su tarjeta, 08f): el firme (`total`), lo sin OC emitida (`posibles`, 08o §4.3) y el desglose por
 * mes (meses con firme o sin OC emitida, como `por_mes` de la tarjeta).
 */
function porIngresar(m: Mapas, pend: PendientesPorParte, e: EmbarqueRegistro): { total: number; posibles: number; porMes: { mes: Mes; unidades: number; posibles: number }[] } {
  const ingreso = ingresoDeEmbarque(e, asignacionesTarjeta(m, pend, e), { k_prima: m.ctx.k_prima, hoy: "" });
  return {
    total: ingreso.por_ingresar,
    posibles: ingreso.borrador,
    porMes: ingreso.por_mes.filter((x) => x.unidades + x.posibles > 0).map((x) => ({ mes: x.mes, unidades: x.unidades, posibles: x.posibles })),
  };
}

/** ¿Le queda al embarque alguna asignación activa con algo pendiente (también en borrador)? */
function tienePendiente(m: Mapas, pend: PendientesPorParte, embarqueId: string): boolean {
  return m.asignacionesDe(embarqueId).some((a) => {
    const d = m.de(a);
    return d !== null && !d.historica && (pend.asignaciones.get(a.id)?.pendiente ?? 0) > 0;
  });
}

type Simulacion = { antes: { m: Mapas; pend: PendientesPorParte }; despues: { m: Mapas; pend: PendientesPorParte } };

function simular(ctx: ContextoMovimiento, movimientos: readonly MovimientoPlan[]): Simulacion {
  const sim = contextoSimulado(ctx, movimientos);
  if (sim === null) throw new Error("08m: los movimientos del plan no se pueden volver a aplicar sobre el contexto.");
  return { antes: { m: new Mapas(ctx), pend: pendientesPorParte(ctx) }, despues: { m: new Mapas(sim), pend: pendientesPorParte(sim) } };
}

function efectoDe(s: Simulacion, e: EmbarqueRegistro, validaciones: ReadonlySet<string>, nuevo: { codigo: string | null } | null): EfectoTarjetaApi {
  const antes = nuevo ? { total: 0, posibles: 0 } : porIngresar(s.antes.m, s.antes.pend, e);
  const despues = porIngresar(s.despues.m, s.despues.pend, e);
  return {
    embarque_id: nuevo ? null : e.id,
    codigo: nuevo ? nuevo.codigo : e.codigo,
    por_ingresar_antes: antes.total,
    por_ingresar_despues: despues.total,
    posibles_antes: antes.posibles,
    posibles_despues: despues.posibles,
    por_mes_despues: despues.porMes,
    validacion_caduca: !nuevo && validaciones.has(e.id),
  };
}

/**
 * Una fila por OC de lo que se mueve (o se parte). `quedan` = lo que la OC conserva en el origen después, fuera del agrupador nuevo
 * (`excluirPaquete`: en Partir en el mismo contenedor lo partido sigue en el embarque, pero en el paquete nuevo).
 */
function ocsDe(s: Simulacion, movimientos: readonly MovimientoPlan[], origenId: string, mesDespues: Mes, excluirPaquete: string | null): OcMovidaApi[] {
  const { m } = s.antes;
  const porCompra = new Map<string, MovimientoPlan[]>();
  for (const mv of movimientos) porCompra.set(mv.compra_id, [...(porCompra.get(mv.compra_id) ?? []), mv]);
  const filas: OcMovidaApi[] = [];
  for (const [compraId, mvs] of porCompra) {
    const compra = m.compra.get(compraId);
    if (!compra) continue;
    let quedan = 0;
    let estimadas = false;
    for (const a of s.despues.m.asignacionesDe(origenId)) {
      if (excluirPaquete !== null && a.paquete_id === excluirPaquete) continue;
      const d = s.despues.m.de(a);
      if (!d || d.compra.id !== compraId || d.historica) continue;
      quedan += a.unidades;
      const p = s.despues.pend.asignaciones.get(a.id);
      if (p && p.estimada && p.recibidas > 0) estimadas = true;
    }
    const meses = new Set<Mes>();
    const paquetes = new Set<string>();
    for (const mv of mvs) {
      const entrega = m.entrega.get(mv.entrega_id);
      if (entrega) meses.add(mesDe(entrega.periodo));
      const a = mv.asignacion_id ? m.asignacion.get(mv.asignacion_id) : undefined;
      const p = a?.paquete_id ? m.paquete.get(a.paquete_id) : undefined;
      if (p) paquetes.add(p.codigo);
    }
    filas.push({
      compra_id: compra.id,
      numero: compra.numero,
      numero_oc: compra.numero_oc ?? null,
      rotulo: rotuloOc(compra),
      proveedor: compra.proveedor_nombre,
      estado: compra.estado,
      lineas: new Set(mvs.map((x) => x.linea_id)).size,
      unidades_mueven: mvs.reduce((t, x) => t + x.unidades, 0),
      unidades_quedan: quedan,
      quedan_estimadas: estimadas,
      meses_antes: [...meses].sort(ordenar),
      mes_despues: mesDespues,
      paquetes_antes: [...paquetes].sort(ordenar),
    });
  }
  return filas.sort((a, b) => ordenar(a.rotulo, b.rotulo) || ordenar(a.compra_id, b.compra_id));
}

const avisoValidacion = (e: Pick<EmbarqueRegistro, "codigo">): AvisoDetalleApi => ({ aviso: "validacion_caduca", detalle: `La validación de ${e.codigo} contra Por recibir quedará desactualizada.` });

/** `origen_sin_pendiente` con el texto según el rol (M-7, decisión 538). */
const avisoOrigenSinPendiente = (e: Pick<EmbarqueRegistro, "codigo">, puedeCancelar: boolean): AvisoDetalleApi => ({
  aviso: "origen_sin_pendiente",
  detalle: puedeCancelar
    ? `${e.codigo} queda sin nada por ingresar: ciérralo en Por cerrar o cancélalo si ya no existe.`
    : `${e.codigo} queda sin nada por ingresar: ciérralo en Por cerrar o, si ya no existe, pídele al planner que lo cancele.`,
  puede_cancelar: puedeCancelar,
});

/** Texto de los meses de origen de un resumen: «ene-2027» o «ene-2027 y feb-2027». */
function mesesTexto(meses: readonly Mes[]): string {
  const l = [...new Set(meses)].sort(ordenar).map(etiquetaMesCorta);
  return l.length <= 1 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`;
}

/** Validación común del origen: existe y con la revisión vista. */
function origenVigente(m: Mapas, id: string, revision: number): EmbarqueRegistro | RechazoPlan {
  const e = m.embarque.get(id);
  if (!e) return rechazo("no_encontrado", "El embarque no existe.");
  if (e.revision !== revision) return rechazo("agrupador_cambio", `El embarque ${e.codigo} cambió (revisión ${e.revision}, se esperaba ${revision}).`);
  return e;
}

const esRechazo = (x: unknown): x is RechazoPlan => typeof x === "object" && x !== null && "ok" in x && (x as { ok: unknown }).ok === false;

// ─── Mover OC (§3.5) ───

/**
 * `planMoverOc` (08m §3.5, R-1, R-2, R-7, R-11, R-17, R-18, R-20): lleva TODO lo pendiente de cada OC elegida en el origen (en cualquier
 * paquete o sin paquete) al destino. Las asignaciones las deriva aquí: el cliente no manda asignaciones ni unidades. Delega en
 * `planPasarPendientes` (fusión, repartos, I2, `max_entregas` y sus avisos) con `accion = 'mover_oc'` y la causa.
 */
export function planMoverOc(entrada: EntradaMoverOc, ctx: ContextoMovimiento): ResultadoMoverOc {
  const m = new Mapas(ctx);
  const origen = origenVigente(m, entrada.embarque_id, entrada.revision);
  if (esRechazo(origen)) return origen;
  const destino = m.embarque.get(entrada.embarque_destino_id);
  if (!destino) return rechazo("no_encontrado", "El embarque de destino no existe.");
  if (destino.id === origen.id) return rechazoCompleto("no_pertenece", "Elige otro embarque: el destino es el mismo.");
  if (!embarqueAdmiteOperacion(origen.estado, "pasar_pendientes")) {
    return rechazoCompleto("embarque_no_editable", `El embarque ${origen.codigo} está cancelado: usa «Quitar del embarque» y después «Agregar compras» en el otro.`);
  }
  if (!embarqueAdmiteComoDestino(destino.estado)) {
    const como = destino.estado === "recibido" ? "ya está recibido" : "está cancelado";
    return rechazoCompleto("embarque_no_editable", `El embarque ${destino.codigo} ${como}: elige uno planificado o en tránsito.`);
  }

  // R-1: la OC entera, es decir, todas sus asignaciones activas en el origen (en cualquier paquete o sin paquete).
  const pend = pendientesPorParte(ctx);
  const elegidas = new Set(entrada.compras);
  const porCompra = new Map<string, { activas: AsignacionRegistro[]; historicas: number }>();
  for (const id of entrada.compras) porCompra.set(id, { activas: [], historicas: 0 });
  for (const a of m.asignacionesDe(origen.id)) {
    const d = m.de(a);
    if (!d || !elegidas.has(d.compra.id)) continue;
    const g = porCompra.get(d.compra.id) as { activas: AsignacionRegistro[]; historicas: number };
    if (d.historica) g.historicas += 1;
    else g.activas.push(a);
  }

  const items: { id: string; unidades: number }[] = [];
  const avisos: AvisoDetalleApi[] = [];
  for (const id of entrada.compras) {
    const g = porCompra.get(id) as { activas: AsignacionRegistro[]; historicas: number };
    const compra = m.compra.get(id);
    if (g.activas.length === 0) {
      const quien = compra ? (compra.numero_oc ? `La OC ${compra.numero_oc}` : `La compra ${compra.numero}`) : "Una de las OC elegidas";
      return rechazoCompleto("no_pertenece", `${quien} no tiene mercadería por ingresar en el embarque ${origen.codigo}.`);
    }
    const rotulo = compra ? rotuloOc(compra) : "La OC";
    if (g.historicas > 0) {
      avisos.push({ aviso: "asignaciones_historicas", detalle: `${g.historicas} línea${g.historicas === 1 ? "" : "s"} de ${rotulo} ya está${g.historicas === 1 ? "" : "n"} recibida${g.historicas === 1 ? "" : "s"} o cancelada${g.historicas === 1 ? "" : "s"}: se queda${g.historicas === 1 ? "" : "n"} en ${origen.codigo}.` });
    }
    let pendiente = 0;
    let recibidas = 0;
    let estimada = false;
    for (const a of g.activas) {
      const p = pend.asignaciones.get(a.id);
      const u = p?.pendiente ?? 0;
      recibidas += p?.recibidas ?? 0;
      if (p?.estimada && p.recibidas > 0) estimada = true;
      if (u > 0) items.push({ id: a.id, unidades: u });
      pendiente += u;
    }
    if (pendiente === 0) avisos.push({ aviso: "queda_lo_ingresado", detalle: `${rotulo} ya ingresó todo en ${origen.codigo}: no se mueve nada de ella.` });
    else if (recibidas > 0) avisos.push({ aviso: "queda_lo_ingresado", detalle: `En ${origen.codigo} quedan ${unidadesTexto(recibidas)} de ${rotulo} que ya ingresaron${estimada ? " (estimado)" : ""}.` });
  }
  if (items.length === 0) return rechazoCompleto("sin_pendientes", "Esas OCs ya ingresaron todo: no hay nada que mover.");
  if (items.length > MAX_ITEMS_MOVIMIENTO) return rechazo("demasiadas_asignaciones");

  // Resumen del evento: «OC 4501 (1.600 u) de ene-2027 a feb-2027 · Embarque 270201».
  const paqueteDestino = entrada.paquete_destino_id ? m.paquete.get(entrada.paquete_destino_id) : undefined;
  const mesDespues = mesDeDestino(destino, paqueteDestino);
  const unidadesPorCompra = new Map<string, number>();
  const mesesOrigen: Mes[] = [];
  for (const it of items) {
    const a = m.asignacion.get(it.id) as AsignacionRegistro;
    const d = m.de(a);
    if (!d) continue;
    unidadesPorCompra.set(d.compra.id, (unidadesPorCompra.get(d.compra.id) ?? 0) + it.unidades);
    mesesOrigen.push(mesDe(d.entrega.periodo));
  }
  const ocsTexto = entrada.compras
    .filter((id) => unidadesPorCompra.has(id))
    .map((id) => {
      const c = m.compra.get(id);
      return `${c ? rotuloOc(c) : "OC"} (${unidadesTexto(unidadesPorCompra.get(id) ?? 0)})`;
    })
    .join(", ");
  const resumen = `${ocsTexto} de ${mesesTexto(mesesOrigen)} a ${etiquetaMesCorta(mesDespues)} · Embarque ${destino.codigo}${paqueteDestino ? ` · paquete ${paqueteDestino.codigo}` : ""}`;

  const plan = planPasarPendientes(
    {
      embarque_id: origen.id,
      revision: entrada.revision,
      embarque_destino_id: destino.id,
      revision_destino: entrada.revision_destino,
      paquete_destino_id: entrada.paquete_destino_id,
      asignaciones: items,
      motivo: entrada.motivo,
    },
    ctx,
    { accion: "mover_oc", causa: entrada.causa, resumen },
  );
  if (!plan.ok) return plan;

  const sim = simular(ctx, plan.aplicable.movimientos);
  const validaciones = new Set(entrada.validaciones_abiertas);
  for (const e of [origen, destino]) if (validaciones.has(e.id)) avisos.push(avisoValidacion(e));
  if (tienePendiente(sim.antes.m, sim.antes.pend, origen.id) && !tienePendiente(sim.despues.m, sim.despues.pend, origen.id)) avisos.push(avisoOrigenSinPendiente(origen, entrada.puede_cancelar));

  const viaje = destino.viaje_id ? ctx.viajes.find((v) => v.id === destino.viaje_id) : undefined;
  return {
    ok: true,
    aplicable: plan.aplicable,
    vista: {
      ...plan.vista,
      avisos: [...plan.vista.avisos, ...avisos],
      destino: { id: destino.id, codigo: destino.codigo, nombre: destino.nombre, tipo: destino.tipo, viaje: viaje?.codigo ?? null, paquete: paqueteDestino?.codigo ?? null, mes: mesDespues },
      ocs: ocsDe(sim, plan.aplicable.movimientos, origen.id, mesDespues, null),
      efecto: [efectoDe(sim, origen, validaciones, null), efectoDe(sim, destino, validaciones, null)],
    },
  };
}

// ─── Partir ingreso (§3.5) ───

/**
 * `planPartir` (08m §3.5, R-3, R-4, R-5, R-8, R-9, R-11, R-14, R-18, R-20): las unidades pedidas de cada asignación del origen
 * (`0 < u ≤ pendiente`) pasan a un agrupador NUEVO: un paquete del mismo embarque con su ingreso al stock (`modo: "paquete"`) o un embarque
 * planificado con el tipo y el viaje del origen (`modo: "embarque"`). No hereda el veto de `planMoverAPaquete` a las asignaciones con
 * recepciones vinculadas (I-2): partir como máximo lo pendiente ya deja en el origen todo lo vinculado. El mes nuevo `≤ k'` da `sigue_vencida`.
 */
export function planPartir(entrada: EntradaPartir, ctx: ContextoMovimiento): ResultadoPartir {
  const m = new Mapas(ctx);
  const origen = origenVigente(m, entrada.embarque_id, entrada.revision);
  if (esRechazo(origen)) return origen;
  if (!embarqueAdmiteOperacion(origen.estado, "mover_a_paquete")) {
    const como = origen.estado === "recibido" ? "ya está recibido" : "está cancelado";
    return rechazoCompleto("embarque_no_editable", `El embarque ${origen.codigo} ${como}: solo se puede partir un embarque planificado o en tránsito.`);
  }

  // 1. Cada ítem es una asignación activa del origen con 0 < u ≤ pendiente.
  const pend = pendientesPorParte(ctx);
  const items: { id: string; unidades: number }[] = [];
  const mesesOrigen: Mes[] = [];
  for (const it of entrada.items) {
    const a = m.asignacion.get(it.asignacion_id);
    if (!a || a.embarque_id !== origen.id) return rechazoCompleto("no_pertenece", `Una de las líneas elegidas ya no está en el embarque ${origen.codigo}: vuelve a abrir el detalle.`);
    const d = m.de(a);
    if (!d) return rechazoCompleto("no_pertenece", `Una de las líneas elegidas ya no está en el embarque ${origen.codigo}: vuelve a abrir el detalle.`);
    if (d.historica) return rechazoCompleto("compra_no_asignable", `${nombreLinea(m, d.linea, d.compra)} ya está recibida o cancelada: no se puede partir.`);
    const pendiente = pend.asignaciones.get(a.id)?.pendiente ?? 0;
    if (it.unidades > pendiente) return rechazoCompleto("excede_pendiente", `${nombreLinea(m, d.linea, d.compra)} tiene ${unidadesTexto(pendiente)} por ingresar; pediste ${it.unidades.toLocaleString("es-PE")}.`);
    if (it.unidades <= 0) continue;
    items.push({ id: a.id, unidades: it.unidades });
    mesesOrigen.push(mesDe(d.entrega.periodo));
  }
  if (items.length === 0) return rechazo("sin_unidades");
  const partidas = new Map(items.map((i) => [i.id, i.unidades]));
  const parteTodo = m.asignacionesDe(origen.id).every((a) => {
    const d = m.de(a);
    const p = d && !d.historica ? (pend.asignaciones.get(a.id)?.pendiente ?? 0) : 0;
    return p <= 0 || partidas.get(a.id) === p;
  });

  // 2. El agrupador sintético (el que crearán `guardar_paquete` o `guardar_embarque` dentro de `embarque_partir`).
  const avisos: AvisoDetalleApi[] = [];
  let sinteticoPaquete: PaqueteRegistro | undefined;
  let sinteticoEmbarque: EmbarqueRegistro | undefined;
  let nuevoVista: VistaPartirApi["nuevo"];
  let nuevoFuncion: Record<string, string | null>;
  let mes: Mes;
  if (entrada.modo === "paquete") {
    const pq = entrada.paquete;
    const piso = pisoDePaquete(origen);
    const pedida = pq.fecha_ingreso_stock;
    const fecha = pedida < piso ? piso : pedida;
    if (pedida < piso) avisos.push({ aviso: "ingreso_paquete_ajustado", detalle: `Pediste el ${fechaCorta(pedida)}, pero el embarque llega al CD el ${fechaCorta(piso)}: queda el ${fechaCorta(piso)}.` });
    sinteticoPaquete = {
      id: ID_AGRUPADOR_NUEVO,
      embarque_id: origen.id,
      codigo: pq.codigo ?? ID_AGRUPADOR_NUEVO,
      nombre: pq.nombre,
      responsable_id: pq.responsable_id,
      estado: "abierto",
      nota: nulo(pq.nota),
      fecha_ingreso_estimada: fecha,
      periodo_ingreso: mesDe(fecha),
    };
    mes = mesDeDestino(origen, sinteticoPaquete);
    nuevoVista = { tipo: "paquete", codigo: pq.codigo ?? null, nombre: pq.nombre, fecha_ingreso: fecha, ingreso_ajustado_desde: pedida < piso ? pedida : null, mes };
    nuevoFuncion = { ...(pq.codigo ? { codigo: pq.codigo } : {}), nombre: pq.nombre, responsable_id: pq.responsable_id, nota: recortarNulo(pq.nota), fecha_ingreso_estimada: fecha };
  } else {
    const en = entrada.embarque;
    const motivo = validarGuardarEmbarqueFechas(
      {
        tipo: origen.tipo,
        viaje_id: origen.viaje_id,
        fecha_salida_estimada: en.fecha_salida_estimada,
        fecha_puerto_estimada: en.fecha_puerto_estimada,
        fecha_llegada_estimada: en.fecha_llegada_estimada,
        fecha_inicio_operativo_estimada: en.fecha_inicio_operativo_estimada,
        hora_inicio_operativo: en.hora_inicio_operativo,
        fecha_ingreso_estimada: en.fecha_ingreso_estimada,
      },
      null,
    );
    if (motivo !== null) return rechazo(motivo);
    const viaje = origen.viaje_id ? ctx.viajes.find((v) => v.id === origen.viaje_id) : undefined;
    if (viaje?.estado === "cancelado") return rechazo("viaje_cancelado");
    sinteticoEmbarque = embarqueSintetico(ID_AGRUPADOR_NUEVO, en.codigo ?? ID_AGRUPADOR_NUEVO, origen, {
      nombre: en.nombre,
      responsable_id: en.responsable_id,
      referencia_logistica: recortarNulo(en.referencia_logistica),
      puerto_embarque: recortarNulo(en.puerto_embarque),
      origen: recortarNulo(en.origen),
      nota: recortarNulo(en.nota),
      fecha_salida_estimada: nulo(en.fecha_salida_estimada),
      fecha_puerto_estimada: nulo(en.fecha_puerto_estimada),
      fecha_llegada_estimada: en.fecha_llegada_estimada,
      fecha_inicio_operativo_estimada: nulo(en.fecha_inicio_operativo_estimada),
      hora_inicio_operativo: nulo(en.hora_inicio_operativo),
      fecha_ingreso_estimada: nulo(en.fecha_ingreso_estimada),
    });
    for (const texto of ordenDeFechasRoto({
      zarpe: en.fecha_salida_estimada,
      arribo: en.fecha_puerto_estimada,
      ingreso_cd: en.fecha_llegada_estimada,
      inicio_operativo: en.fecha_inicio_operativo_estimada,
      ingreso_stock: en.fecha_ingreso_estimada,
    })) {
      avisos.push({ aviso: "orden_de_fechas", detalle: texto });
    }
    mes = mesDeDestino(sinteticoEmbarque, null);
    nuevoVista = {
      tipo: "embarque",
      codigo: en.codigo ?? null,
      nombre: en.nombre,
      fecha_ingreso: en.fecha_ingreso_estimada ?? en.fecha_llegada_estimada,
      ingreso_ajustado_desde: null,
      mes,
      ingreso_cd: en.fecha_llegada_estimada,
      tipo_embarque: origen.tipo,
      viaje: viaje?.codigo ?? null,
    };
    nuevoFuncion = {
      ...(en.codigo ? { codigo: en.codigo } : {}),
      nombre: en.nombre,
      responsable_id: en.responsable_id,
      referencia_logistica: recortarNulo(en.referencia_logistica),
      puerto_embarque: recortarNulo(en.puerto_embarque),
      ...(en.origen === undefined ? {} : { origen: recortarNulo(en.origen) }),
      nota: recortarNulo(en.nota),
      fecha_llegada_estimada: en.fecha_llegada_estimada,
    };
    const fechas: [string, string | null | undefined][] = [
      ["fecha_salida_estimada", en.fecha_salida_estimada],
      ["fecha_puerto_estimada", en.fecha_puerto_estimada],
      ["fecha_inicio_operativo_estimada", en.fecha_inicio_operativo_estimada],
      ["hora_inicio_operativo", en.hora_inicio_operativo],
      ["fecha_ingreso_estimada", en.fecha_ingreso_estimada],
    ];
    for (const [clave, valor] of fechas) if (valor !== undefined) nuevoFuncion[clave] = valor;
  }

  // 3. Mes nuevo: nunca un mes ya cargado (decisión 533).
  if (ctx.k_prima !== null && mes <= ctx.k_prima) return rechazo("sigue_vencida");
  if (mesesOrigen.every((x) => x === mes)) avisos.push({ aviso: "sin_cambio_de_mes", detalle: "Lo partido entra en el mismo mes: el flujo no cambia." });

  // 4. Delegar en el plan de siempre, con el agrupador sintético.
  const total = items.reduce((t, i) => t + i.unidades, 0);
  const comprasPartidas = new Set(items.map((i) => (m.de(m.asignacion.get(i.id) as AsignacionRegistro) as { compra: CompraRegistro }).compra.id));
  const cuantasOcs = `${comprasPartidas.size} OC${comprasPartidas.size === 1 ? "" : "s"}`;
  const resumen =
    entrada.modo === "paquete"
      ? `Ingreso partido: ${unidadesTexto(total)} de ${cuantasOcs} al paquete ${entrada.paquete.codigo ?? "nuevo"} «${entrada.paquete.nombre}», entra el ${fechaCorta(nuevoVista.fecha_ingreso)}`
      : `Ingreso partido: ${unidadesTexto(total)} de ${cuantasOcs} al embarque ${entrada.embarque.codigo ?? "nuevo"} «${entrada.embarque.nombre}», Ingreso CD ${fechaCorta(entrada.embarque.fecha_llegada_estimada)}, entra ${etiquetaMesCorta(mes)}`;
  const plan =
    entrada.modo === "paquete"
      ? planMoverAPaquete(
          { embarque_id: origen.id, revision: entrada.revision, paquete_id: ID_AGRUPADOR_NUEVO, asignaciones: items, motivo: entrada.motivo, causa: entrada.causa },
          ctx,
          { accion: "partir_ingreso", paqueteSintetico: sinteticoPaquete, vetoVinculadas: false, resumen },
        )
      : planPasarPendientes(
          { embarque_id: origen.id, revision: entrada.revision, embarque_destino_id: ID_AGRUPADOR_NUEVO, revision_destino: 0, paquete_destino_id: null, asignaciones: items, motivo: entrada.motivo },
          ctx,
          { accion: "partir_ingreso", causa: entrada.causa, destinoSintetico: sinteticoEmbarque, resumen },
        );
  if (!plan.ok) return plan;

  // 5. Avisos, OCs y efecto sobre el contexto simulado (con el agrupador sintético).
  const ctxSintetico = conSintetico(ctx, { paquete: sinteticoPaquete, embarque: sinteticoEmbarque });
  const sim = simular(ctxSintetico, plan.aplicable.movimientos);
  const validaciones = new Set(entrada.validaciones_abiertas);
  if (validaciones.has(origen.id)) avisos.push(avisoValidacion(origen));
  if (parteTodo) {
    avisos.push({
      aviso: "parte_todo",
      detalle:
        entrada.modo === "paquete"
          ? "Estás partiendo todo lo pendiente al paquete nuevo: es lo mismo que cambiar el ingreso del embarque con «Fechas»."
          : `Estás pasando todo lo pendiente a un embarque nuevo y ${origen.codigo} queda vacío. Si es el mismo contenedor con otra fecha, usa «Fechas» en vez de partir.`,
    });
    if (entrada.modo === "embarque") avisos.push(avisoOrigenSinPendiente(origen, entrada.puede_cancelar));
  }

  const efecto = [efectoDe(sim, origen, validaciones, null)];
  if (sinteticoEmbarque) efecto.push(efectoDe(sim, sinteticoEmbarque, validaciones, { codigo: entrada.modo === "embarque" ? (entrada.embarque.codigo ?? null) : null }));

  // 6. Huella: la del movimiento más TODO lo que define el agrupador nuevo (R-14): modo, mes, fecha de ingreso efectiva, Ingreso CD y cada
  //    dato que se manda a `guardar_paquete` / `guardar_embarque` (código, nombre, fechas, Zarpe y Arribo, hora, responsable, nota, origen,
  //    puerto y referencia), con las claves ordenadas. Aplicar con un cuerpo que difiere en cualquiera de ellos de lo que se vio da `plan_cambio`.
  const datosNuevo = Object.fromEntries(Object.entries(nuevoFuncion).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const definicion = { modo: entrada.modo, mes, fecha_ingreso: nuevoVista.fecha_ingreso, ingreso_cd: nuevoVista.ingreso_cd ?? null, nombre: nuevoVista.nombre, nuevo: datosNuevo };
  const huella = sha256Hex(`${plan.vista.huella_plan}|${JSON.stringify(definicion)}`);

  return {
    ok: true,
    aplicable: plan.aplicable,
    planFuncion: { modo: entrada.modo, embarque_origen: { id: origen.id, revision: origen.revision }, nuevo: nuevoFuncion, movimiento: plan.aplicable },
    vista: {
      ...plan.vista,
      huella_plan: huella,
      avisos: [...plan.vista.avisos, ...avisos],
      modo: entrada.modo,
      nuevo: nuevoVista,
      ocs: ocsDe(sim, plan.aplicable.movimientos, origen.id, mes, entrada.modo === "paquete" ? ID_AGRUPADOR_NUEVO : null),
      efecto,
    },
  };
}

const recortarNulo = (v: string | null | undefined): string | null => (v === undefined || v === null || v.trim() === "" ? null : v.trim());
