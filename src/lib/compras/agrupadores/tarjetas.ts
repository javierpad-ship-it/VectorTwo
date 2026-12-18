import "server-only";
import { createHash } from "node:crypto";
import { etapaDeCompra } from "@/lib/compras/etapas";
import { ESTADOS_QUE_CUENTAN, ESTADOS_SIN_OC_EMITIDA, type EstadoCompra, type EtapaCompra, type Mes } from "@/lib/compras/tipos";
import type { EstadoEmbarque, EstadoTarjetaEmbarque } from "./tipos";
import type { CompraSinOcApi, IngresoEmbarqueApi, SinEmbarqueApi, ValidacionEmbarqueApi, VencidoSinEmbarqueApi } from "./tipos-api";

/**
 * Tarjetas de embarques (ficha 08f, §2, §4.1 y §6): lo que falta ingresar al stock por contenedor, en qué mes, su única insignia y si la
 * validación contra «Por recibir» sigue vigente. Funciones PURAS: no leen la base ni el reloj (el «hoy» de Lima y `k'` llegan como
 * argumento); `servicio.ts` arma las entradas con el mundo ya leído.
 *
 * SOLO SERVIDOR en la práctica: `huellaContenido` usa `node:crypto` (md5 hexadecimal, como `src/lib/curvas/huellas.ts`; sirve para detectar
 * cambios, no es criptografía). La pantalla no importa este archivo: recibe todo calculado en `EmbarqueApi.ingreso` y `validacion`.
 */

const md5 = (texto: string) => createHash("md5").update(texto).digest("hex");
const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Etiqueta de marca de una línea sin marca ni agrupación (lotes sin marca). */
export const SIN_MARCA = "Sin marca";
/** Grupo que junta las marcas fuera de las cinco mayores en `por_marca`. */
export const OTRAS_MARCAS = "Otras";
/** Marcas o agrupaciones que se muestran con nombre en `por_marca`; el resto va a «Otras». */
export const MAX_MARCAS_TARJETA = 5;

// ─── Entrada ───

/**
 * Una asignación del embarque tal como la necesita la tarjeta (la arma `servicio.ts`): `pendiente` ya estimado con el FIFO de M8 (0 si es
 * histórica), `mes` = `mesDeDestino` (08b-1b §2.4 bis) y la etiqueta de marca ya resuelta (`agrupacion_marca ?? marca ?? "Sin marca"`).
 */
export type AsignacionTarjeta = {
  id: string;
  unidades: number;
  pendiente: number;
  /** Compra recibida o cancelada, línea inactiva o recibida al 100 % (`clasificarAsignacion`). */
  historica: boolean;
  /** Mes de ingreso al stock de la asignación: `coalesce(paquete.periodo_ingreso, embarque.periodo_llegada)`. */
  mes: Mes;
  /** El paquete de la asignación; `ingreso_propio` = el paquete tiene su propio ingreso al stock. */
  paquete: { id: string; codigo: string; ingreso_propio: boolean } | null;
  /** `etapa` (08o): la etapa comercial (`etapaDeCompra`); ausente = se deriva del estado (borrador → negociación). */
  compra: { id: string; estado: EstadoCompra; revision: number; numero: string; numero_oc: string | null; etapa?: EtapaCompra };
  marca: string;
  /**
   * 08e: mes (`periodo`) de la entrega de la asignación, el que lee el flujo. Coincide con `mes` salvo que la asignación esté desalineada;
   * es el que decide si vence (`mesDeVencimiento`, `esVencidaEn`): manda la entrega. Ausente = igual a `mes`.
   */
  periodo_entrega?: Mes;
};

/** Lo que la tarjeta necesita del embarque. */
export type EmbarqueTarjeta = {
  estado: EstadoEmbarque;
  periodo_llegada: Mes;
  /** Ingreso CD (aaaa-mm-dd). */
  fecha_llegada_estimada: string;
};

export type ContextoTarjeta = {
  /** Último mes publicado; `null` si no hay ninguno (nunca hay «Ingreso vencido»). */
  k_prima: Mes | null;
  /** Hoy en Lima (aaaa-mm-dd). */
  hoy: string;
};

// ─── Qué cuenta (08o §3: tres predicados, uno por concepto; ningún otro archivo los copia) ───

/**
 * Lo FIRME: la asignación es de una compra que cuenta para «Por recibir» (`confirmada` o `recibida`) y no es histórica. Es lo que se valida,
 * lo que se cierra (recepciones de cierre, `desalineadas`) y lo que decide si el embarque pasa a recibido. Exportada para 08e (`llegadas.ts`).
 */
export const cuenta = (a: Pick<AsignacionTarjeta, "historica" | "compra">) => !a.historica && ESTADOS_QUE_CUENTAN.includes(a.compra.estado);
/**
 * 08o: lo SIN OC EMITIDA: compra en borrador (`ESTADOS_SIN_OC_EMITIDA` = `ESTADOS_COMPRA_POSIBLES` del Flujo; cualquier etapa previa a la OC), no
 * histórica. El Flujo la suma como posible en el mes de su entrega. Va en `borrador`, `posibles` y `compras_sin_oc`; nunca se cierra.
 */
export const esPosible = (a: Pick<AsignacionTarjeta, "historica" | "compra">) => !a.historica && ESTADOS_SIN_OC_EMITIDA.includes(a.compra.estado);
/**
 * 08o (decisión 560): lo que el Flujo ESPERA que llegue = firme + sin OC emitida. Decide la insignia, «Con pendiente», el orden, `primer_mes`,
 * «Ingreso vencido», «Por cerrar» y reprogramar.
 */
export const seEspera = (a: Pick<AsignacionTarjeta, "historica" | "compra">) => cuenta(a) || esPosible(a);
/** La etapa de la compra de una asignación (la que trae o, si no, la derivada del estado). */
export const etapaDe = (c: AsignacionTarjeta["compra"]): EtapaCompra => c.etapa ?? etapaDeCompra({ estado: c.estado });

/**
 * El mes en que la asignación «vence»: el de su ENTREGA (`periodo_entrega`), que es el que lee el flujo y el único en que `cerrar_llegadas`
 * la acepta (exige entrega `≤ k'`); sin entrega conocida, su mes de ingreso (`mes`). Ficha 08e §2: si una asignación está desalineada,
 * manda la entrega. Así una desalineada con ingreso `≤ k'` y entrega posterior NO vence (el flujo la espera en el mes de su entrega) y una
 * con ingreso posterior y entrega `≤ k'` sí (el flujo la sigue esperando en `k'+1`).
 */
export const mesDeVencimiento = (a: Pick<AsignacionTarjeta, "mes" | "periodo_entrega">): Mes => a.periodo_entrega ?? a.mes;

/**
 * UNA SOLA REGLA de «Ingreso vencido» (08f) y de «Por cerrar» (08e, `llegadas.ts`): la asignación se espera (`seEspera`: firme o sin OC
 * emitida, 08o decisión 562), tiene pendiente y su mes de vencimiento (`mesDeVencimiento`) es `≤ k'`. Con `k' = null`, nunca.
 */
export const esVencidaEn = (a: AsignacionTarjeta, k: Mes | null): boolean => k !== null && seEspera(a) && a.pendiente > 0 && mesDeVencimiento(a) <= k;

// ─── Huella de contenido (§2, R-4; 08o §3) ───

/**
 * md5 estable del contenido del embarque que decide lo que falta ingresar: `periodo_llegada`, `estado` y, por cada asignación ordenada por id,
 * `id`, `unidades`, `pendiente`, mes de ingreso, `paquete_id`, estado de la compra y, SOLO si la compra no está en borrador, su revisión
 * (08o, decisión 564: pasar el borrador de etapa o editarle la cabecera no desactualiza la validación de lo firme; confirmarlo o cambiarle
 * unidades o mes sí). Un embarque sin borradores tiene la misma huella que antes de 08o. No depende del orden de entrada y no cambia por
 * nombre, nota, responsable ni fechas que no muevan el mes.
 */
export function huellaContenido(embarque: Pick<EmbarqueTarjeta, "estado" | "periodo_llegada">, asignaciones: readonly AsignacionTarjeta[]): string {
  const filas = [...asignaciones]
    .sort((a, b) => comparar(a.id, b.id))
    .map((a) => {
      const base = [a.id, a.unidades, a.pendiente, a.mes, a.paquete?.id ?? "", a.compra.estado];
      return (ESTADOS_SIN_OC_EMITIDA.includes(a.compra.estado) ? base : [...base, a.compra.revision]).join("|");
    });
  return md5([`embarque|${embarque.periodo_llegada}|${embarque.estado}`, ...filas].join("\n"));
}

// ─── Estado de la tarjeta (§2, R-3) ───

/**
 * La única insignia, con precedencia Cancelado > Ingreso vencido > Retrasado > Ingreso pendiente > Sin pendientes. `porMes` trae lo que se
 * espera por mes (08o: firme + sin OC emitida). «Ingreso vencido»: `vencida` (08e) o, sin él, algún mes `≤ k'` (con `k' = null`, nunca). «Retrasado»:
 * Ingreso CD `< hoy` y nada vencido (lo garantiza la precedencia).
 */
export function estadoTarjeta(
  embarque: Pick<EmbarqueTarjeta, "estado" | "fecha_llegada_estimada">,
  porMes: readonly { mes: Mes; unidades: number }[],
  ctx: ContextoTarjeta,
  /**
   * 08e: si viene, decide por sí solo «Ingreso vencido» (alguna asignación `esVencidaEn`, la regla de «Por cerrar», que mira la entrega).
   * Sin él, vence si algún mes de `porMes` es `≤ k'` (lo mismo cuando las asignaciones están alineadas).
   */
  vencida?: boolean,
): EstadoTarjetaEmbarque {
  if (embarque.estado === "cancelado") return "cancelado";
  const conPendiente = porMes.filter((m) => m.unidades > 0);
  if (conPendiente.length === 0) return "sin_pendientes";
  const kPrima = ctx.k_prima;
  if (kPrima !== null && (vencida ?? conPendiente.some((m) => m.mes <= kPrima))) return "ingreso_vencido";
  if (embarque.fecha_llegada_estimada < ctx.hoy) return "retrasado";
  return "ingreso_pendiente";
}

// ─── El bloque `ingreso` (§4.1, R-1, R-2; 08o §4.1) ───

/** Lo que se espera por marca o agrupación (firme y sin OC emitida): las cinco mayores por el total (desc, nombre) y el resto en «Otras». */
function porMarca(asignaciones: readonly AsignacionTarjeta[]): IngresoEmbarqueApi["por_marca"] {
  const suma = new Map<string, { unidades: number; posibles: number }>();
  for (const a of asignaciones) {
    if (!seEspera(a) || a.pendiente <= 0) continue;
    const m = suma.get(a.marca) ?? { unidades: 0, posibles: 0 };
    if (cuenta(a)) m.unidades += a.pendiente;
    else m.posibles += a.pendiente;
    suma.set(a.marca, m);
  }
  const total = (m: { unidades: number; posibles: number }) => m.unidades + m.posibles;
  const ordenadas = [...suma].map(([etiqueta, m]) => ({ etiqueta, ...m })).sort((a, b) => total(b) - total(a) || comparar(a.etiqueta, b.etiqueta));
  if (ordenadas.length <= MAX_MARCAS_TARJETA) return ordenadas;
  const resto = ordenadas.slice(MAX_MARCAS_TARJETA);
  return [
    ...ordenadas.slice(0, MAX_MARCAS_TARJETA),
    { etiqueta: OTRAS_MARCAS, unidades: resto.reduce((s, m) => s + m.unidades, 0), posibles: resto.reduce((s, m) => s + m.posibles, 0) },
  ];
}

/**
 * El bloque `ingreso` de un embarque. FIRME (compras que cuentan, sin históricas): `por_ingresar`, `asignadas`, `ocs` y `por_mes[].unidades`.
 * SIN OC EMITIDA (borradores, 08o): `borrador`, `por_mes[].posibles`, `por_marca[].posibles` y `compras_sin_oc`. Sobre los dos (decisión
 * 560): los meses de `por_mes` (con los paquetes de ingreso propio de cada mes), `primer_mes`, la insignia y «en CD desde» (solo si está
 * retrasado). Y la huella de contenido.
 */
export function ingresoDeEmbarque(embarque: EmbarqueTarjeta, asignaciones: readonly AsignacionTarjeta[], ctx: ContextoTarjeta): IngresoEmbarqueApi {
  const meses = new Map<Mes, { unidades: number; posibles: number; paquetes: Set<string> }>();
  const ocs = new Set<string>();
  const sinOc = new Map<string, CompraSinOcApi>();
  for (const a of asignaciones) {
    if (!seEspera(a) || a.pendiente <= 0) continue;
    const m = meses.get(a.mes) ?? { unidades: 0, posibles: 0, paquetes: new Set<string>() };
    if (cuenta(a)) {
      m.unidades += a.pendiente;
      ocs.add(a.compra.numero_oc ?? a.compra.numero);
    } else {
      m.posibles += a.pendiente;
      sinOc.set(a.compra.id, { numero: a.compra.numero, numero_oc: a.compra.numero_oc, etapa: etapaDe(a.compra) });
    }
    if (a.paquete?.ingreso_propio) m.paquetes.add(a.paquete.codigo);
    meses.set(a.mes, m);
  }
  const por_mes = [...meses]
    .sort(([a], [b]) => comparar(a, b))
    .map(([mes, m]) => ({ mes, unidades: m.unidades, posibles: m.posibles, paquetes: [...m.paquetes].sort(comparar) }));
  // 08e: misma regla que «Por cerrar» (`esVencidaEn`, manda la entrega): vence lo que el flujo espera en un mes `≤ k'`, sea cual sea el de
  // ingreso. 08o: la insignia mira firme + sin OC emitida.
  const estado = estadoTarjeta(
    embarque,
    por_mes.map((m) => ({ mes: m.mes, unidades: m.unidades + m.posibles })),
    ctx,
    asignaciones.some((a) => esVencidaEn(a, ctx.k_prima)),
  );
  return {
    por_ingresar: por_mes.reduce((s, m) => s + m.unidades, 0),
    asignadas: asignaciones.filter(cuenta).reduce((s, a) => s + a.unidades, 0),
    borrador: por_mes.reduce((s, m) => s + m.posibles, 0),
    por_mes,
    por_marca: porMarca(asignaciones),
    primer_mes: por_mes[0]?.mes ?? null,
    estado,
    en_cd_desde: estado === "retrasado" ? embarque.fecha_llegada_estimada : null,
    ocs: [...ocs].sort(comparar),
    compras_sin_oc: [...sinOc.values()].sort((a, b) => comparar(a.numero, b.numero)),
    huella: huellaContenido(embarque, asignaciones),
  };
}

/**
 * 08o (decisión 564, R-11): el `resumen` que se guarda al validar: solo lo firme, por mes, sin los meses que solo traen lo sin OC emitida.
 */
export const resumenAValidar = (ingreso: Pick<IngresoEmbarqueApi, "por_mes">): { mes: Mes; unidades: number }[] =>
  ingreso.por_mes.filter((m) => m.unidades > 0).map((m) => ({ mes: m.mes, unidades: m.unidades }));

/**
 * 08o (§5.3, R-7): lo sin OC emitida (borrador, no histórico) con pendiente que le queda a cada paquete: el rótulo de un paquete cerrado dice
 * «(quedan 100 u sin OC emitida)». Solo paquetes con algo.
 */
export function posiblesPorPaquete(asignaciones: readonly AsignacionTarjeta[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of asignaciones) if (a.paquete && esPosible(a) && a.pendiente > 0) m.set(a.paquete.id, (m.get(a.paquete.id) ?? 0) + a.pendiente);
  return m;
}

/** 08o (R-2): el texto en que busca `q` por las compras sin OC emitida de la tarjeta (su número y, si ya lo tiene, su número de OC). */
export const textoComprasSinOc = (ingreso: Pick<IngresoEmbarqueApi, "compras_sin_oc">): string => ingreso.compras_sin_oc.map((c) => `${c.numero} ${c.numero_oc ?? ""}`).join(" ");

// ─── Validación (§2, R-5) ───

/** La validación abierta tal como se guarda (`compra_embarque_validaciones`), ya traducida. */
export type ValidacionGuardada = {
  id: string;
  created_at: string;
  validado_por_id: string | null;
  validado_por_nombre: string;
  validado_revision: number;
  validado_huella: string;
  unidades_por_ingresar: number;
  nota: string | null;
};

/** Vigente solo si la `revision` y la huella son las de ahora; `desactualizada_por` dice cuál falló (la revisión primero). */
export function validacionVigente(
  guardada: Pick<ValidacionGuardada, "validado_revision" | "validado_huella">,
  actual: { revision: number; huella: string },
): Pick<ValidacionEmbarqueApi, "vigente" | "desactualizada_por"> {
  if (guardada.validado_revision !== actual.revision) return { vigente: false, desactualizada_por: "revision" };
  if (guardada.validado_huella !== actual.huella) return { vigente: false, desactualizada_por: "contenido" };
  return { vigente: true, desactualizada_por: null };
}

/** El bloque `validacion` de `EmbarqueApi` (la abierta; `null` = «Sin validar»). */
export function validacionApi(guardada: ValidacionGuardada | null | undefined, actual: { revision: number; huella: string }): ValidacionEmbarqueApi | null {
  if (!guardada) return null;
  return {
    id: guardada.id,
    validado_at: guardada.created_at,
    por: { perfil_id: guardada.validado_por_id, nombre: guardada.validado_por_nombre },
    revision: guardada.validado_revision,
    unidades: guardada.unidades_por_ingresar,
    nota: guardada.nota,
    ...validacionVigente(guardada, actual),
  };
}

// ─── Sin embarque (§4.1, R-11) ───

/** Lo que se necesita para calcular lo sin asignar: compras, líneas, entregas y las asignaciones de cada entrega. */
export type EntradaSinAsignar = {
  compras: readonly { id: string; estado: EstadoCompra }[];
  lineas: readonly { id: string; compra_id: string; activo: boolean; unidades: number; unidades_recibidas: number; unidades_canceladas: number }[];
  entregas: readonly { id: string; linea_id: string; periodo: Mes; unidades: number }[];
  asignaciones: readonly { entrega_id: string; unidades: number }[];
  /**
   * 08e: recepciones de las líneas; solo cuentan las DIRIGIDAS a la parte suelta de una entrega (`entrega_id` sin `asignacion_id`, las de los
   * cierres sin mover stock), que dejan de estar «sin agrupador». Ausente = ninguna (igual que antes de 08e).
   */
  recepciones?: readonly { entrega_id?: string | null; asignacion_id?: string | null; unidades: number }[];
};

export type EntregaSinAsignar = { compra_id: string; linea_id: string; entrega_id: string; periodo: Mes; unidades: number; sin_asignar: number };

/** Estados de compra cuyas entregas pueden quedar «sin agrupador» (la pestaña los muestra todos; la tarjeta solo los confirmados). */
export const ESTADOS_SIN_AGRUPADOR: readonly EstadoCompra[] = ["borrador", "confirmada"];

/**
 * Las entregas con unidades sin embarque (UNA SOLA REGLA para la pestaña «Sin agrupador» y la tarjeta «Sin embarque»): compras de esos
 * estados, línea activa y no recibida por completo (`recibidas + canceladas < unidades`), y `unidades − Σ asignadas − Σ cerradas sueltas > 0`
 * (08e: las recepciones dirigidas a la parte suelta). En el orden de entrada de las compras, sus líneas y sus entregas.
 */
export function entregasSinAsignar(e: EntradaSinAsignar, estados: readonly EstadoCompra[] = ESTADOS_SIN_AGRUPADOR): EntregaSinAsignar[] {
  const lineasDeCompra = new Map<string, EntradaSinAsignar["lineas"][number][]>();
  for (const l of e.lineas) lineasDeCompra.set(l.compra_id, [...(lineasDeCompra.get(l.compra_id) ?? []), l]);
  const entregasDeLinea = new Map<string, EntradaSinAsignar["entregas"][number][]>();
  for (const x of e.entregas) entregasDeLinea.set(x.linea_id, [...(entregasDeLinea.get(x.linea_id) ?? []), x]);
  const asignado = new Map<string, number>();
  for (const a of e.asignaciones) asignado.set(a.entrega_id, (asignado.get(a.entrega_id) ?? 0) + a.unidades);
  // 08e: lo cerrado de la parte suelta (dirigido, sin asignación) ya no está sin agrupador.
  for (const r of e.recepciones ?? []) if (r.entrega_id && !r.asignacion_id) asignado.set(r.entrega_id, (asignado.get(r.entrega_id) ?? 0) + r.unidades);

  const salida: EntregaSinAsignar[] = [];
  for (const c of e.compras) {
    if (!estados.includes(c.estado)) continue;
    for (const l of lineasDeCompra.get(c.id) ?? []) {
      if (!l.activo || l.unidades_recibidas + l.unidades_canceladas >= l.unidades) continue;
      for (const x of entregasDeLinea.get(l.id) ?? []) {
        const sinAsignar = x.unidades - (asignado.get(x.id) ?? 0);
        if (sinAsignar > 0) salida.push({ compra_id: c.id, linea_id: l.id, entrega_id: x.id, periodo: x.periodo, unidades: x.unidades, sin_asignar: sinAsignar });
      }
    }
  }
  return salida;
}

/** «Sin embarque» sin nada vencido (sin `k'` o sin compras sin embarque vencidas). */
export const SIN_VENCIDO_SIN_EMBARQUE: VencidoSinEmbarqueApi = { compras_vencidas: 0, unidades_vencidas: 0 };

/**
 * Resumen «Sin embarque»: lo sin asignar de compras CONFIRMADAS (sin borradores), cuántas compras y por mes de la entrega. Lo vencido
 * (`compras_vencidas`, `unidades_vencidas`) NO se calcula aquí: lo da `vencidoSinEmbarque` (`llegadas.ts`), con el MISMO pendiente FIFO y
 * el mismo filtro que «Por cerrar» (08e), para que «N compras con ingreso vencido» sea exactamente el número de compras sin embarque de
 * esa pestaña.
 */
export function sinEmbarque(e: EntradaSinAsignar, vencido: VencidoSinEmbarqueApi = SIN_VENCIDO_SIN_EMBARQUE): SinEmbarqueApi {
  const entregas = entregasSinAsignar(e, ["confirmada"]);
  const meses = new Map<Mes, number>();
  for (const x of entregas) meses.set(x.periodo, (meses.get(x.periodo) ?? 0) + x.sin_asignar);
  return {
    por_ingresar: entregas.reduce((s, x) => s + x.sin_asignar, 0),
    compras: new Set(entregas.map((x) => x.compra_id)).size,
    por_mes: [...meses].sort(([a], [b]) => comparar(a, b)).map(([mes, unidades]) => ({ mes, unidades })),
    compras_vencidas: vencido.compras_vencidas,
    unidades_vencidas: vencido.unidades_vencidas,
  };
}

// ─── Orden (§5.1, R-13; 08o §4.1) ───

type ParaOrden = { id: string; codigo: string; estado: EstadoEmbarque; periodo_llegada: Mes; ingreso: Pick<IngresoEmbarqueApi, "por_ingresar" | "borrador" | "primer_mes"> };

/** 08o: lo que se espera del embarque (firme + sin OC emitida). */
const pendienteTotal = (e: Pick<ParaOrden, "ingreso">) => e.ingreso.por_ingresar + e.ingreso.borrador;

/** 0 = con pendiente (firme o sin OC emitida), 1 = sin pendiente, 2 = cancelado. */
const grupo = (e: ParaOrden) => (e.estado === "cancelado" ? 2 : pendienteTotal(e) > 0 ? 0 : 1);

/**
 * Comparador de las tarjetas: primero las que tienen pendiente (firme o sin OC emitida), por `primer_mes`; después las sin pendiente, por
 * `periodo_llegada`; los cancelados al final (por `periodo_llegada`). Desempate por código y, al final, por id (orden total y estable).
 */
export function ordenTarjetas(a: ParaOrden, b: ParaOrden): number {
  const ga = grupo(a);
  const gb = grupo(b);
  if (ga !== gb) return ga - gb;
  const mesA = ga === 0 ? (a.ingreso.primer_mes ?? a.periodo_llegada) : a.periodo_llegada;
  const mesB = gb === 0 ? (b.ingreso.primer_mes ?? b.periodo_llegada) : b.periodo_llegada;
  return comparar(mesA, mesB) || comparar(a.codigo, b.codigo) || comparar(a.id, b.id);
}

/**
 * Filtro `pendiente` de la lista (08o: decide por `por_ingresar + borrador`): `con` = no cancelado con algo pendiente; `sin` = no cancelado
 * sin nada pendiente; `todos`.
 */
export function pasaFiltroPendiente(e: Pick<ParaOrden, "estado" | "ingreso">, filtro: "con" | "sin" | "todos"): boolean {
  if (filtro === "todos") return true;
  if (e.estado === "cancelado") return false;
  return filtro === "con" ? pendienteTotal(e) > 0 : pendienteTotal(e) === 0;
}
