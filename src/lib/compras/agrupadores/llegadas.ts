import "server-only";
import { createHash } from "node:crypto";
import { etiquetaMesCorta, mesDe } from "@/lib/compras/reglas";
import { etapaDeCompra } from "@/lib/compras/etapas";
import { ESTADOS_SIN_OC_EMITIDA, type EstadoCompra, type EtapaCompra, type Mes } from "@/lib/compras/tipos";
import { cuenta, esPosible, esVencidaEn, etapaDe, mesDeVencimiento, seEspera, type AsignacionTarjeta } from "./tarjetas";
import { mesSiguiente, periodoLlegada, sha256Hex, type CambioIngresoPaquete, type ParteSueltaAMover } from "./movimiento";
import type { BloqueoCierreApi, CierreDetalleApi, CompraLlegadaApi, GrupoVistaCerrarApi, NoVencidoApi, VencidoSinEmbarqueApi } from "./tipos-api";
import type { EstadoEmbarque, EstadoPaquete, MotivoFuncionAgrupador, TipoCierre } from "./tipos";

/**
 * «Por cerrar» (ficha 08e, §2, §3.4 y §3.6.4 a §3.6.7): qué llegadas están vencidas respecto de `k'`, el plan de `cerrar_llegadas` y lo que
 * piden las reprogramaciones. PURO: no lee la base ni el reloj; `servicio.ts` arma las entradas con el mundo ya leído.
 *
 * 08o (decisiones 562 y 563): lo que se espera es firme + sin OC emitida (`seEspera` de `tarjetas.ts`). Lo sin OC emitida vence, entra en la
 * lista y se reprograma como lo firme, pero NO se cierra: las recepciones, `desalineadas` y lo que decide «Recibido» son solo firmes, y un
 * grupo con algo sin OC emitida vencido no se cierra (`sin_oc_vencido`, con un texto por etapa).
 *
 * UNA SOLA REGLA con las tarjetas de 08f: una asignación es «por ingresar» si `seEspera` (de `tarjetas.ts`, no copiada) y su pendiente es > 0;
 * es VENCIDA si además su mes de vencimiento es `≤ k'` (`esVencidaEn` de `tarjetas.ts`: el mes de su ENTREGA, que es el que lee el flujo y
 * el que exige `cerrar_llegadas`; manda la entrega aunque el mes de ingreso, `mesDeDestino`, sea otro). Así un embarque está en la lista si y solo si su insignia es «Ingreso vencido» (R-2). Los pendientes llegan ya calculados con `pendientesPorParte` (exactos tras un cierre; estimados con
 * el FIFO de M8 para las recepciones heredadas).
 *
 * SOLO SERVIDOR en la práctica: la huella del cierre usa `node:crypto` (md5, como la huella de contenido de 08f).
 */

const md5 = (texto: string) => createHash("md5").update(texto).digest("hex");
const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sumar = (l: readonly { unidades: number }[]) => l.reduce((s, x) => s + x.unidades, 0);
const unicos = <T extends string>(l: readonly T[]): T[] => [...new Set(l)].sort(comparar);

// ─── Entrada ───

/** Lo que «Por cerrar» necesita de un embarque. `mes` = mes de ingreso al stock del embarque (la columna generada de `compra_embarques`). */
export type EmbarqueLlegada = {
  id: string;
  codigo: string;
  nombre: string;
  estado: EstadoEmbarque;
  revision: number;
  mes: Mes;
  /** Ingreso CD. */
  fecha_llegada_estimada: string;
  fecha_ingreso_estimada: string | null;
  fecha_llegada_real: string | null;
};

export type PaqueteLlegada = { id: string; codigo: string; nombre: string; estado: EstadoPaquete; fecha_ingreso: string | null };

/** Una asignación como la de la tarjeta de 08f, más su entrega (lo que necesita el cierre) y si lo recibido es estimado. */
export type AsignacionLlegada = AsignacionTarjeta & { entrega_id: string; linea_id: string; periodo_entrega: Mes; estimada: boolean };

export type CompraLlegada = {
  id: string;
  numero: string;
  numero_oc: string | null;
  estado: EstadoCompra;
  /** 08o: etapa comercial (`etapaDeCompra`); ausente = se deriva del estado. */
  etapa?: EtapaCompra;
  revision: number;
  proveedor: { id: string; nombre: string };
  fecha_compra: string;
};

/** La parte suelta (sin embarque) de una entrega con su pendiente exacto (`pendientesPorParte`). */
export type ParteSueltaLlegada = { compra_id: string; linea_id: string; entrega_id: string; periodo: Mes; pendiente: number; estimada: boolean };

export type EntradaLlegadas = {
  k_prima: Mes;
  /** TODOS los embarques del mundo, con sus asignaciones y paquetes (los que no tienen nada vencido se filtran aquí). */
  embarques: readonly { embarque: EmbarqueLlegada; asignaciones: readonly AsignacionLlegada[]; paquetes: readonly PaqueteLlegada[] }[];
  /** Todas las compras (por id). */
  compras: readonly CompraLlegada[];
  /** Partes sueltas de las entregas (cualquier compra; aquí se filtran las confirmadas con pendiente y mes ≤ k'). */
  sueltas: readonly ParteSueltaLlegada[];
};

// ─── Salida ───

/** Una recepción de cierre: todo el pendiente de una parte vencida, en el mes de su entrega. */
export type RecepcionCierre = { compra_id: string; linea_id: string; entrega_id: string; asignacion_id: string | null; unidades: number; periodo: Mes };

/**
 * Una compra cuya `fecha_compra` es de un mes POSTERIOR al de una entrega vencida (p. ej. la carga inicial con fecha 01-dic-2026 y entregas de
 * nov-2026): `registrar_recepciones` rechazaría el cierre (`recepcion_antes_de_compra`). No se cierra hasta corregir la fecha de la compra;
 * cambiar el mes de la recepción no es la salida (la mercadería ya está en el stock de ese mes). `mes_llegada`: el primer mes vencido afectado.
 */
export type BloqueoFechaCompra = { compra_id: string; numero: string; fecha_compra: string; mes_llegada: Mes };

/**
 * 08o (decisión 563): una compra SIN OC EMITIDA (borrador) con algo vencido en la parte o el embarque. No se cierra: en negociación o
 * propuesta no pudo haber llegado (se reprograma); en aprobación, si llegó, se completa la aprobación y se emite la OC. `mes_llegada`: el
 * primer mes vencido.
 */
export type BloqueoSinOc = { compra_id: string; numero: string; etapa: EtapaCompra; fecha_compra: string; mes_llegada: Mes };

export type ParteVencida = {
  paquete: (PaqueteLlegada & { ingreso_propio: boolean }) | null;
  meses: Mes[];
  /** Vencido firme (lo que se cerraría). */
  vencido: number;
  /** 08o: vencido sin OC emitida (no se cierra). */
  vencido_posibles: number;
  compras: CompraLlegadaApi[];
  estimado: boolean;
  /** Vencidas FIRMES cuya entrega quedó después de k' (defensa; con la regla de vencido queda en 0). */
  desalineadas: number;
  /** Solo firmes: nunca una recepción de un borrador (I-E1). */
  recepciones: RecepcionCierre[];
  /** Compras con fecha posterior al mes de su llegada en esta parte: la parte (y su embarque) no se cierra. */
  bloqueos: BloqueoFechaCompra[];
  /** 08o: compras sin OC emitida con algo vencido en esta parte: la parte (y su embarque) no se cierra. */
  sin_oc: BloqueoSinOc[];
};

export type LlegadaEmbarque = {
  tipo: "embarque";
  embarque: EmbarqueLlegada;
  rotulo: string;
  /** Vencido firme. */
  vencido: number;
  /** 08o: vencido sin OC emitida. El grupo existe si `vencido + vencido_posibles > 0`. */
  vencido_posibles: number;
  meses: Mes[];
  partes: ParteVencida[];
  no_vencido: NoVencidoApi[];
  compras: CompraLlegadaApi[];
  estimado: boolean;
  borradores_excluidos: number;
  desalineadas: number;
  recepciones: RecepcionCierre[];
  /** Compras con asignaciones activas (no históricas, borradores incluidos) en el embarque: `cerrar_llegadas` exige todas con su revisión. */
  compras_del_embarque: { id: string; revision: number }[];
  /** Pendiente de cada asignación que cuenta (para decidir si el embarque pasa a recibido). */
  pendientes: { id: string; pendiente: number }[];
  /** Compras en BORRADOR con asignaciones activas en el embarque (cualquier mes): mientras sigan, el embarque no pasa a recibido. */
  borradores_del_embarque: { id: string; numero: string }[];
  /** Compras con fecha posterior al mes de su llegada (de todas las partes): el embarque entero no se cierra. */
  bloqueos: BloqueoFechaCompra[];
  /** 08o: compras sin OC emitida con algo vencido (de todas las partes): el embarque entero no se cierra. */
  sin_oc: BloqueoSinOc[];
};

export type LlegadaCompra = {
  tipo: "compra";
  compra: CompraLlegada;
  rotulo: string;
  vencido: number;
  meses: Mes[];
  lineas: number;
  entregas: ParteSueltaLlegada[];
  estimado: boolean;
  recepciones: RecepcionCierre[];
  /** La compra, si su fecha es posterior al mes de alguna entrega vencida: no se cierra. */
  bloqueos: BloqueoFechaCompra[];
};

export type EmbarqueVacio = { embarque: EmbarqueLlegada; rotulo: string; compras_del_embarque: { id: string; revision: number }[] };

export type Llegadas = {
  k_prima: Mes;
  periodo_actual: Mes;
  /** Embarques y compras con algo vencido, en orden de ingreso al stock (del más antiguo al más reciente). */
  grupos: (LlegadaEmbarque | LlegadaCompra)[];
  vacios: EmbarqueVacio[];
  /** `unidades` = vencido firme; 08o: `unidades_posibles` = vencido sin OC emitida. `llegadas` y `embarques` cuentan también los grupos solo sin OC emitida. */
  totales: { llegadas: number; embarques: number; compras: number; unidades: number; unidades_posibles: number };
};

// ─── Rótulos ───

export const rotuloEmbarque = (codigo: string) => `Embarque ${codigo}`;
export const rotuloPaquete = (codigoPaquete: string, codigoEmbarque: string) => `Paquete ${codigoPaquete} de ${codigoEmbarque}`;
export const rotuloCompra = (c: { numero: string; numero_oc: string | null }) => `Compra ${c.numero}${c.numero_oc ? ` · OC ${c.numero_oc}` : ""}`;

/** «oct-2026», «oct-2026 y nov-2026», «sep-2026, oct-2026 y nov-2026». */
export function listaMeses(meses: readonly Mes[]): string {
  const t = meses.map(etiquetaMesCorta);
  return t.length <= 1 ? (t[0] ?? "") : `${t.slice(0, -1).join(", ")} y ${t[t.length - 1]}`;
}

/** `2026-12-01` → «01-dic-2026». */
const fechaConMes = (fecha: string): string => `${fecha.slice(8, 10)}-${etiquetaMesCorta(mesDe(fecha))}`;

/** Lo que se pide corregir donde se corrige: la fecha de la compra, en su cabecera. */
export const DONDE_CORREGIR_FECHA_COMPRA = "corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar";

/**
 * Las compras de esas recepciones cuya fecha es de un mes posterior al de la entrega que se cerraría (`registrar_recepciones` lo rechaza:
 * `recepcion_antes_de_compra`). Una por compra, con el primer mes afectado; ordenadas por número.
 */
export function bloqueosFechaCompra(recepciones: readonly RecepcionCierre[], compras: ReadonlyMap<string, Pick<CompraLlegada, "id" | "numero" | "fecha_compra">>): BloqueoFechaCompra[] {
  const porCompra = new Map<string, BloqueoFechaCompra>();
  for (const r of recepciones) {
    const c = compras.get(r.compra_id);
    if (!c || r.periodo >= mesDe(c.fecha_compra)) continue;
    const previo = porCompra.get(c.id);
    if (!previo || r.periodo < previo.mes_llegada) porCompra.set(c.id, { compra_id: c.id, numero: c.numero, fecha_compra: c.fecha_compra, mes_llegada: r.periodo });
  }
  return [...porCompra.values()].sort((a, b) => comparar(a.numero, b.numero) || comparar(a.compra_id, b.compra_id));
}

/**
 * «La compra C-000082 tiene fecha 01-dic-2026, posterior al mes en que llegó (nov-2026): corrige la fecha de compra (Registro › compra ›
 * Editar cabecera) y vuelve a cerrar.» Con varias, una frase con todas. `null` sin bloqueos.
 */
export function textoFechaCompraPosterior(bloqueos: readonly BloqueoFechaCompra[]): string | null {
  if (bloqueos.length === 0) return null;
  if (bloqueos.length === 1) {
    const b = bloqueos[0];
    return `La compra ${b.numero} tiene fecha ${fechaConMes(b.fecha_compra)}, posterior al mes en que llegó (${etiquetaMesCorta(b.mes_llegada)}): ${DONDE_CORREGIR_FECHA_COMPRA}.`;
  }
  const cada = bloqueos.map((b) => `${b.numero} (fecha ${fechaConMes(b.fecha_compra)}, llegó en ${etiquetaMesCorta(b.mes_llegada)})`);
  return `Las compras ${cada.slice(0, -1).join(", ")} y ${cada[cada.length - 1]} tienen fecha posterior al mes en que llegaron: ${DONDE_CORREGIR_FECHA_COMPRA}.`;
}

/** Une los bloqueos de varias partes (una entrada por compra, con el primer mes). */
function unirBloqueos(listas: readonly (readonly BloqueoFechaCompra[])[]): BloqueoFechaCompra[] {
  const m = new Map<string, BloqueoFechaCompra>();
  for (const b of listas.flat()) {
    const previo = m.get(b.compra_id);
    if (!previo || b.mes_llegada < previo.mes_llegada) m.set(b.compra_id, b);
  }
  return [...m.values()].sort((a, b) => comparar(a.numero, b.numero) || comparar(a.compra_id, b.compra_id));
}

// ─── 08o: lo sin OC emitida vencido no se cierra (§5.3, decisión 563) ───

/** Etapa en minúscula para los textos: «en negociación», «en propuesta», «por aprobar» (JPA y SA). */
const ETAPA_EN_TEXTO: Record<EtapaCompra, string> = {
  negociacion: "en negociación",
  propuesta: "en propuesta",
  aprobacion_jpa: "por aprobar",
  aprobacion_sa: "por aprobar",
  oc_emitida: "con la OC emitida",
  desestimada: "desestimada",
};

/** Lo que se dice para mover solo lo sin OC emitida de un embarque mixto (algo firme vencido) y cerrar el resto. */
export const TEXTO_PARTIR_SIN_OC = (varias: boolean) =>
  `Para mover solo ${varias ? "esas compras" : "esa compra"}, usa Partir ingreso… en el detalle del embarque; después cierra el resto.`;

/** La frase de UNA compra sin OC emitida vencida, según su etapa. */
function fraseSinOc(b: BloqueoSinOc): string {
  if (b.etapa === "aprobacion_jpa" || b.etapa === "aprobacion_sa") {
    return `La compra ${b.numero} está por aprobar: si llegó, completa la aprobación, emite la OC y vuelve a cerrar; si no llegó, reprográmala.`;
  }
  if (b.etapa === "negociacion" || b.etapa === "propuesta") return `La compra ${b.numero} está ${ETAPA_EN_TEXTO[b.etapa]}: no puede haber llegado. Reprográmala.`;
  return `La compra ${b.numero} no tiene la OC emitida: reprográmala.`;
}

/**
 * «La compra C-000140 está en negociación: no puede haber llegado. Reprográmala.» / «La compra C-000141 está por aprobar: si llegó, …». Una
 * frase por compra (por número) y, si el grupo es mixto (`mixto`: tiene algo firme vencido), la de «Partir ingreso…». `null` sin compras.
 */
export function textoSinOcVencido(sinOc: readonly BloqueoSinOc[], mixto: boolean): string | null {
  if (sinOc.length === 0) return null;
  const frases = [...sinOc].sort((a, b) => comparar(a.numero, b.numero) || comparar(a.compra_id, b.compra_id)).map(fraseSinOc);
  return [...frases, ...(mixto ? [TEXTO_PARTIR_SIN_OC(sinOc.length > 1)] : [])].join(" ");
}

/**
 * El bloqueo de cierre de un grupo o paquete (`null` = se puede cerrar). `sin_oc_vencido` tiene precedencia sobre `fecha_compra_posterior`:
 * si concurren, el motivo es `sin_oc_vencido`, el texto lleva las dos frases (primero la de sin OC emitida) y `compras`, todas (R-6).
 */
export function bloqueoDeCierre(sinOc: readonly BloqueoSinOc[], fechas: readonly BloqueoFechaCompra[], mixto: boolean): BloqueoCierreApi | null {
  const textoSinOc = textoSinOcVencido(sinOc, mixto);
  const textoFecha = textoFechaCompraPosterior(fechas);
  if (textoSinOc === null && textoFecha === null) return null;
  const compras = new Map<string, BloqueoCierreApi["compras"][number]>();
  for (const b of sinOc) compras.set(b.compra_id, { id: b.compra_id, numero: b.numero, fecha_compra: b.fecha_compra, mes_llegada: b.mes_llegada });
  for (const b of fechas) if (!compras.has(b.compra_id)) compras.set(b.compra_id, { id: b.compra_id, numero: b.numero, fecha_compra: b.fecha_compra, mes_llegada: b.mes_llegada });
  const lista = [...compras.values()].sort((a, b) => comparar(a.numero, b.numero) || comparar(a.id, b.id));
  if (textoSinOc !== null) return { motivo: "sin_oc_vencido", texto: textoFecha === null ? textoSinOc : `${textoSinOc} ${textoFecha}`, compras: lista };
  return { motivo: "fecha_compra_posterior", texto: textoFecha ?? "", compras: lista };
}

/** Las compras sin OC emitida de esas asignaciones vencidas (una por compra, con el primer mes vencido), por número. */
function sinOcDe(vencidas: readonly AsignacionLlegada[], compras: ReadonlyMap<string, CompraLlegada>): BloqueoSinOc[] {
  const m = new Map<string, BloqueoSinOc>();
  for (const a of vencidas) {
    if (!esPosible(a)) continue;
    const mes = mesDeVencimiento(a);
    const previo = m.get(a.compra.id);
    if (previo && previo.mes_llegada <= mes) continue;
    const c = compras.get(a.compra.id);
    m.set(a.compra.id, { compra_id: a.compra.id, numero: a.compra.numero, etapa: c ? etapaDeLlegada(c) : etapaDe(a.compra), fecha_compra: c?.fecha_compra ?? "", mes_llegada: mes });
  }
  return [...m.values()].sort((a, b) => comparar(a.numero, b.numero) || comparar(a.compra_id, b.compra_id));
}

/** Une las compras sin OC emitida de varias partes (una por compra, con el primer mes). */
function unirSinOc(listas: readonly (readonly BloqueoSinOc[])[]): BloqueoSinOc[] {
  const m = new Map<string, BloqueoSinOc>();
  for (const b of listas.flat()) {
    const previo = m.get(b.compra_id);
    if (!previo || b.mes_llegada < previo.mes_llegada) m.set(b.compra_id, b);
  }
  return [...m.values()].sort((a, b) => comparar(a.numero, b.numero) || comparar(a.compra_id, b.compra_id));
}

/** La etapa de una compra de «Por cerrar» (la leída o, si no, la derivada del estado). */
const etapaDeLlegada = (c: Pick<CompraLlegada, "estado" | "etapa">): EtapaCompra => c.etapa ?? etapaDeCompra({ estado: c.estado });

const ETIQUETA_SIGUE: Partial<Record<EstadoEmbarque, string>> = { planificado: "sigue planificado", en_transito: "sigue en tránsito" };

/**
 * «El embarque sigue en tránsito porque tiene la compra borrador C-000099: confírmala o quítala del embarque para que pase a Recibido.»
 * (I2: un borrador asignado impide pasarlo a recibido). `null` sin borradores.
 */
export function textoSiguePorBorradores(estado: EstadoEmbarque, borradores: readonly { numero: string }[]): string | null {
  const numeros = [...new Set(borradores.map((b) => b.numero))].sort(comparar);
  if (numeros.length === 0) return null;
  const una = numeros.length === 1;
  const que = una ? `la compra borrador ${numeros[0]}` : `las compras borrador ${numeros.slice(0, -1).join(", ")} y ${numeros[numeros.length - 1]}`;
  const accion = una ? "confírmala o quítala" : "confírmalas o quítalas";
  return `El embarque ${ETIQUETA_SIGUE[estado] ?? "no cambia de estado"} porque tiene ${que}: ${accion} del embarque para que pase a Recibido.`;
}

// ─── Qué está vencido (§2, R-1, R-2) ───

/**
 * La MISMA regla que la insignia «Ingreso vencido» (`esVencidaEn`: manda la entrega). Incluye la asignación desalineada con mes de ingreso
 * posterior a k' y entrega `≤ k'` (el flujo la espera en k'+1: vencida, se cierra en el mes de su entrega) y deja fuera la de ingreso `≤ k'`
 * con entrega posterior (el flujo la espera en el mes de su entrega: todavía no vence).
 */
const esVencida = (a: AsignacionLlegada, k: Mes) => esVencidaEn(a, k);
/**
 * Defensa: una vencida con la entrega en un mes posterior a k' no se cierra (la base exige entrega `≤ k'`). Con la regla de
 * `mesDeVencimiento` (manda la entrega) no ocurre; `desalineadas` queda en 0.
 */
const esDesalineadaVencida = (a: AsignacionLlegada, k: Mes) => esVencida(a, k) && a.periodo_entrega > k;
/** 08o: lo que se cerraría de una parte: solo lo FIRME vencido y no desalineado (nunca un borrador). */
const esCerrable = (a: AsignacionLlegada, k: Mes) => cuenta(a) && !esDesalineadaVencida(a, k);
const sumarPendiente = (l: readonly AsignacionLlegada[]) => l.reduce((s, a) => s + a.pendiente, 0);

function unidadesPorCompra(items: readonly { compra_id: string; unidades: number }[], compras: ReadonlyMap<string, CompraLlegada>): CompraLlegadaApi[] {
  const suma = new Map<string, number>();
  for (const x of items) suma.set(x.compra_id, (suma.get(x.compra_id) ?? 0) + x.unidades);
  return [...suma]
    .map(([id, unidades]) => {
      const c = compras.get(id);
      return {
        id,
        numero: c?.numero ?? "—",
        numero_oc: c?.numero_oc ?? null,
        proveedor: c?.proveedor.nombre ?? "—",
        unidades,
        // 08o: la compra está en borrador (sin OC emitida) y su etapa.
        sin_oc: c ? ESTADOS_SIN_OC_EMITIDA.includes(c.estado) : false,
        etapa: c ? etapaDeLlegada(c) : "oc_emitida",
      };
    })
    .sort((a, b) => comparar(a.numero, b.numero) || comparar(a.id, b.id));
}

function llegadaDeEmbarque(item: EntradaLlegadas["embarques"][number], k: Mes, compras: ReadonlyMap<string, CompraLlegada>): LlegadaEmbarque | null {
  const { embarque: e, asignaciones, paquetes } = item;
  if (e.estado === "cancelado") return null;
  const vencidas = asignaciones.filter((a) => esVencida(a, k));
  if (vencidas.length === 0) return null;
  const paquete = new Map(paquetes.map((p) => [p.id, p]));

  const recepcionDe = (a: AsignacionLlegada): RecepcionCierre => ({ compra_id: a.compra.id, linea_id: a.linea_id, entrega_id: a.entrega_id, asignacion_id: a.id, unidades: a.pendiente, periodo: a.periodo_entrega });
  const porParte = new Map<string, AsignacionLlegada[]>();
  for (const a of vencidas) {
    const clave = a.paquete?.id ?? "";
    porParte.set(clave, [...(porParte.get(clave) ?? []), a]);
  }
  const partes: ParteVencida[] = [...porParte]
    .map(([clave, lista]): ParteVencida => {
      const p = clave === "" ? undefined : paquete.get(clave);
      // 08o: recepciones y desalineadas, solo de lo firme; lo sin OC emitida va aparte (`vencido_posibles`, `sin_oc`).
      const firmes = lista.filter(cuenta);
      const cerrables = lista.filter((a) => esCerrable(a, k));
      return {
        paquete: p ? { ...p, ingreso_propio: p.fecha_ingreso !== null } : null,
        meses: unicos(lista.map(mesDeVencimiento)),
        vencido: sumarPendiente(firmes),
        vencido_posibles: sumarPendiente(lista.filter(esPosible)),
        compras: unidadesPorCompra(lista.map((a) => ({ compra_id: a.compra.id, unidades: a.pendiente })), compras),
        estimado: lista.some((a) => a.estimada),
        desalineadas: firmes.length - cerrables.length,
        recepciones: cerrables.map(recepcionDe),
        bloqueos: bloqueosFechaCompra(cerrables.map(recepcionDe), compras),
        sin_oc: sinOcDe(lista, compras),
      };
    })
    // «Sin paquete» primero; después por código de paquete.
    .sort((a, b) => comparar(a.paquete?.codigo ?? "", b.paquete?.codigo ?? "") || comparar(a.paquete?.id ?? "", b.paquete?.id ?? ""));

  const noVencido = new Map<Mes, { unidades: number; posibles: number; paquetes: Set<string> }>();
  for (const a of asignaciones) {
    if (!seEspera(a) || a.pendiente <= 0 || esVencida(a, k)) continue;
    // El mes en que el flujo la espera (el de su entrega, como la regla de vencido).
    const mes = mesDeVencimiento(a);
    const m = noVencido.get(mes) ?? { unidades: 0, posibles: 0, paquetes: new Set<string>() };
    if (cuenta(a)) m.unidades += a.pendiente;
    else m.posibles += a.pendiente;
    if (a.paquete) m.paquetes.add(a.paquete.codigo);
    noVencido.set(mes, m);
  }
  const borradores = new Set(asignaciones.filter((a) => !a.historica && a.compra.estado === "borrador" && a.pendiente > 0 && mesDeVencimiento(a) <= k).map((a) => a.compra.id));
  const recepciones = partes.flatMap((p) => p.recepciones);
  return {
    tipo: "embarque",
    embarque: e,
    rotulo: rotuloEmbarque(e.codigo),
    vencido: partes.reduce((s, p) => s + p.vencido, 0),
    vencido_posibles: partes.reduce((s, p) => s + p.vencido_posibles, 0),
    meses: unicos(vencidas.map(mesDeVencimiento)),
    partes,
    no_vencido: [...noVencido].sort(([a], [b]) => comparar(a, b)).map(([mes, m]) => ({ mes, unidades: m.unidades, posibles: m.posibles, paquetes: [...m.paquetes].sort(comparar) })),
    compras: unidadesPorCompra(vencidas.map((a) => ({ compra_id: a.compra.id, unidades: a.pendiente })), compras),
    estimado: vencidas.some((a) => a.estimada),
    borradores_excluidos: borradores.size,
    desalineadas: partes.reduce((s, p) => s + p.desalineadas, 0),
    recepciones,
    compras_del_embarque: comprasActivas(asignaciones),
    pendientes: asignaciones.filter(cuenta).map((a) => ({ id: a.id, pendiente: a.pendiente })),
    borradores_del_embarque: borradoresDelEmbarque(asignaciones),
    bloqueos: unirBloqueos(partes.map((p) => p.bloqueos)),
    sin_oc: unirSinOc(partes.map((p) => p.sin_oc)),
  };
}

/** Compras en borrador con alguna asignación activa (no histórica, con unidades) en el embarque, por número. */
function borradoresDelEmbarque(asignaciones: readonly AsignacionLlegada[]): { id: string; numero: string }[] {
  const m = new Map<string, string>();
  for (const a of asignaciones) if (!a.historica && a.compra.estado === "borrador" && a.unidades > 0) m.set(a.compra.id, a.compra.numero);
  return [...m].map(([id, numero]) => ({ id, numero })).sort((a, b) => comparar(a.numero, b.numero) || comparar(a.id, b.id));
}

/** Compras con asignaciones activas (no históricas) del embarque, con la revisión vista; ordenadas por id. */
function comprasActivas(asignaciones: readonly AsignacionLlegada[]): { id: string; revision: number }[] {
  const m = new Map<string, number>();
  for (const a of asignaciones) if (!a.historica) m.set(a.compra.id, a.compra.revision);
  return [...m].sort(([a], [b]) => comparar(a, b)).map(([id, revision]) => ({ id, revision }));
}

/**
 * Los grupos de §2 (R-1, R-2): embarques con algo vencido (si y solo si su tarjeta de 08f dice «Ingreso vencido»), compras sin embarque
 * con alguna parte suelta vencida (confirmadas; todas sus líneas juntas) y los embarques vacíos vencidos (`planificado`/`en_transito`, mes
 * de ingreso `≤ k'`, sin nada por ingresar). Totales para la alerta: llegadas = embarques + compras.
 */
export function llegadasVencidas(entrada: EntradaLlegadas): Llegadas {
  const k = entrada.k_prima;
  const compras = new Map(entrada.compras.map((c) => [c.id, c]));
  const embarques: LlegadaEmbarque[] = [];
  const vacios: EmbarqueVacio[] = [];
  for (const item of entrada.embarques) {
    const g = llegadaDeEmbarque(item, k, compras);
    if (g) {
      embarques.push(g);
      continue;
    }
    const e = item.embarque;
    const porIngresar = item.asignaciones.some((a) => cuenta(a) && a.pendiente > 0);
    // I2: con una compra en borrador asignada no se marca recibido (no es un embarque «vacío»: lo del borrador aún puede entrar).
    const conBorrador = borradoresDelEmbarque(item.asignaciones).length > 0;
    if (!porIngresar && !conBorrador && (e.estado === "planificado" || e.estado === "en_transito") && e.mes <= k) {
      vacios.push({ embarque: e, rotulo: rotuloEmbarque(e.codigo), compras_del_embarque: comprasActivas(item.asignaciones) });
    }
  }

  const sueltasPorCompra = new Map<string, ParteSueltaLlegada[]>();
  for (const s of entrada.sueltas) {
    if (s.pendiente <= 0 || s.periodo > k) continue;
    if (compras.get(s.compra_id)?.estado !== "confirmada") continue;
    sueltasPorCompra.set(s.compra_id, [...(sueltasPorCompra.get(s.compra_id) ?? []), s]);
  }
  const deCompras: LlegadaCompra[] = [...sueltasPorCompra].map(([id, lista]) => {
    const c = compras.get(id) as CompraLlegada;
    const entregas = [...lista].sort((a, b) => comparar(a.periodo, b.periodo) || comparar(a.linea_id, b.linea_id) || comparar(a.entrega_id, b.entrega_id));
    const recepciones: RecepcionCierre[] = entregas.map((x) => ({ compra_id: id, linea_id: x.linea_id, entrega_id: x.entrega_id, asignacion_id: null, unidades: x.pendiente, periodo: x.periodo }));
    return {
      tipo: "compra",
      compra: c,
      rotulo: rotuloCompra(c),
      vencido: entregas.reduce((s, x) => s + x.pendiente, 0),
      meses: unicos(entregas.map((x) => x.periodo)),
      lineas: new Set(entregas.map((x) => x.linea_id)).size,
      entregas,
      estimado: entregas.some((x) => x.estimada),
      recepciones,
      bloqueos: bloqueosFechaCompra(recepciones, compras),
    };
  });

  const grupos = [...embarques, ...deCompras].sort(ordenLlegadas);
  vacios.sort((a, b) => comparar(a.embarque.mes, b.embarque.mes) || comparar(a.embarque.fecha_llegada_estimada, b.embarque.fecha_llegada_estimada) || comparar(a.embarque.codigo, b.embarque.codigo) || comparar(a.embarque.id, b.embarque.id));
  return {
    k_prima: k,
    periodo_actual: mesSiguiente(k),
    grupos,
    vacios,
    totales: totalesDe(grupos),
  };
}

/**
 * Lo vencido de la tarjeta «Sin embarque» de 08f (08e): los grupos «compra sin embarque» de `llegadasVencidas`, con sus mismas entradas
 * (pendiente FIFO de `pendientesPorParte`, compras confirmadas, entrega `≤ k'`). Así «N compras con ingreso vencido» ⇔ N tarjetas de compra en
 * «Por cerrar», sin importar filtros de la lista de embarques.
 */
export function vencidoSinEmbarque(entrada: Pick<EntradaLlegadas, "k_prima" | "compras" | "sueltas">): VencidoSinEmbarqueApi {
  const t = llegadasVencidas({ k_prima: entrada.k_prima, compras: entrada.compras, sueltas: entrada.sueltas, embarques: [] }).totales;
  return { compras_vencidas: t.compras, unidades_vencidas: t.unidades };
}

/** Totales de una lista de grupos (la alerta y la cabecera de la pestaña). */
export function totalesDe(grupos: readonly (LlegadaEmbarque | LlegadaCompra)[]): Llegadas["totales"] {
  const embarques = grupos.filter((g) => g.tipo === "embarque").length;
  return {
    llegadas: grupos.length,
    embarques,
    compras: grupos.length - embarques,
    unidades: grupos.reduce((s, g) => s + g.vencido, 0),
    unidades_posibles: grupos.reduce((s, g) => s + (g.tipo === "embarque" ? g.vencido_posibles : 0), 0),
  };
}

/** Orden de la pestaña: primer mes vencido, después la fecha (ingreso al stock del embarque; entrega de la compra), el rótulo y el id. */
function ordenLlegadas(a: LlegadaEmbarque | LlegadaCompra, b: LlegadaEmbarque | LlegadaCompra): number {
  const fecha = (g: LlegadaEmbarque | LlegadaCompra) => (g.tipo === "embarque" ? (g.embarque.fecha_llegada_real ?? g.embarque.fecha_ingreso_estimada ?? g.embarque.fecha_llegada_estimada) : `${g.meses[0]}-01`);
  const id = (g: LlegadaEmbarque | LlegadaCompra) => (g.tipo === "embarque" ? g.embarque.id : g.compra.id);
  return comparar(a.meses[0] ?? "", b.meses[0] ?? "") || comparar(fecha(a), fecha(b)) || comparar(a.rotulo, b.rotulo) || comparar(id(a), id(b));
}

/**
 * «Cerradas en los últimos 60 días» (§5.4): los primeros `tope` cierres de la ventana (ya ordenados del más reciente al más antiguo) y si
 * quedaron más fuera (`truncado`, para que la pantalla avise). Sin corte silencioso: con `truncado = false` están todos los de la ventana.
 */
export function recortarCierres<T>(filas: readonly T[], tope: number): { filas: T[]; truncado: boolean } {
  return { filas: filas.slice(0, Math.max(0, tope)), truncado: filas.length > Math.max(0, tope) };
}

// ─── El cierre en el detalle del embarque (§5.5) ───

/** Un cierre VIGENTE (no deshecho) del embarque, como lo lee el detalle (`compra_cierres_llegada`). */
export type CierreDelEmbarque = {
  id: string;
  tipo: string;
  paquete_id: string | null;
  estado_embarque_despues: string | null;
  created_at: string;
  perfil_id: string | null;
  usuario_nombre: string;
};

const masReciente = (a: CierreDelEmbarque, b: CierreDelEmbarque) => comparar(b.created_at, a.created_at) || comparar(b.id, a.id);
const rotuloDeCierre = (c: CierreDelEmbarque): CierreDetalleApi => ({ at: c.created_at, por: { perfil_id: c.perfil_id, nombre: c.usuario_nombre } });

/**
 * Los rótulos de §5.5 con los cierres vigentes de UN embarque (ya leídos de una vez):
 *  - `embarque`: el más reciente de tipo `embarque` o `paquete` con `estado_embarque_despues = 'recibido'`;
 *  - `paquetes`: por cada paquete SIN pendiente de compras que cuentan (`sinPendiente`), el más reciente de tipo `paquete` de ese paquete o
 *    de tipo `embarque` con alguna recepción (`cierre_id`) en una asignación de ese paquete.
 */
export function cierresDelDetalle(e: {
  cierres: readonly CierreDelEmbarque[];
  recepciones: readonly { cierre_id?: string | null; asignacion_id?: string | null }[];
  /** `asignacion_id → paquete_id` de las asignaciones del embarque. */
  paqueteDeAsignacion: ReadonlyMap<string, string | null>;
  sinPendiente: ReadonlySet<string>;
}): { embarque: CierreDetalleApi | null; paquetes: Map<string, CierreDetalleApi> } {
  const vigentes = [...e.cierres].sort(masReciente);
  const recibido = vigentes.find((c) => (c.tipo === "embarque" || c.tipo === "paquete") && c.estado_embarque_despues === "recibido");
  // Paquetes tocados por cada cierre de tipo embarque (por sus recepciones dirigidas).
  const paquetesDeCierre = new Map<string, Set<string>>();
  for (const r of e.recepciones) {
    if (!r.cierre_id || !r.asignacion_id) continue;
    const p = e.paqueteDeAsignacion.get(r.asignacion_id);
    if (!p) continue;
    const s = paquetesDeCierre.get(r.cierre_id) ?? new Set<string>();
    s.add(p);
    paquetesDeCierre.set(r.cierre_id, s);
  }
  const paquetes = new Map<string, CierreDetalleApi>();
  for (const c of vigentes) {
    const tocados = c.tipo === "paquete" ? (c.paquete_id ? [c.paquete_id] : []) : c.tipo === "embarque" ? [...(paquetesDeCierre.get(c.id) ?? [])] : [];
    for (const p of tocados) if (e.sinPendiente.has(p) && !paquetes.has(p)) paquetes.set(p, rotuloDeCierre(c));
  }
  return { embarque: recibido ? rotuloDeCierre(recibido) : null, paquetes };
}

// ─── Estado del embarque tras cerrar (§3.4 c) ───

/** ¿Cerradas esas recepciones, no le queda pendiente de compras que cuentan a un embarque `planificado` o `en_transito`? (sin mirar borradores). */
function quedaCompleto(g: Pick<LlegadaEmbarque, "embarque" | "pendientes">, cerradas: readonly RecepcionCierre[]): boolean {
  if (g.embarque.estado !== "planificado" && g.embarque.estado !== "en_transito") return false;
  const cerrado = new Map<string, number>();
  for (const r of cerradas) if (r.asignacion_id) cerrado.set(r.asignacion_id, (cerrado.get(r.asignacion_id) ?? 0) + r.unidades);
  return !g.pendientes.some((a) => a.pendiente - (cerrado.get(a.id) ?? 0) > 0);
}

/**
 * `recibido` si, cerradas esas recepciones, ninguna asignación del embarque de una compra que cuenta queda con pendiente, el embarque está
 * en `planificado` o `en_transito` y NO tiene asignaciones de compras en borrador; si no, `null` (no cambia). Los borradores no se cierran,
 * pero mientras sigan asignados el embarque no pasa a recibido: al confirmarlos, su entrega vencida tendría que poder reprogramarse con el
 * embarque, y un embarque recibido ya no se edita (`embarque_no_editable`).
 */
export function estadoTrasCerrar(g: Pick<LlegadaEmbarque, "embarque" | "pendientes" | "borradores_del_embarque">, cerradas: readonly RecepcionCierre[]): EstadoEmbarque | null {
  return quedaCompleto(g, cerradas) && g.borradores_del_embarque.length === 0 ? "recibido" : null;
}

/** El aviso de la vista previa cuando el embarque habría pasado a recibido y no pasa por sus borradores; `null` si no es el caso. */
export function avisoEstadoTrasCerrar(g: Pick<LlegadaEmbarque, "embarque" | "pendientes" | "borradores_del_embarque">, cerradas: readonly RecepcionCierre[]): string | null {
  return quedaCompleto(g, cerradas) ? textoSiguePorBorradores(g.embarque.estado, g.borradores_del_embarque) : null;
}

/** Fecha que el cierre fija como ingreso propio de un paquete sin él (§3.4 d): la efectiva del embarque, nunca bajo el piso (I9). */
export function fechaFijadaPaquete(e: Pick<EmbarqueLlegada, "fecha_llegada_real" | "fecha_ingreso_estimada" | "fecha_llegada_estimada">): string {
  const efectiva = e.fecha_llegada_real ?? e.fecha_ingreso_estimada ?? e.fecha_llegada_estimada;
  const piso = e.fecha_llegada_real ?? e.fecha_llegada_estimada;
  return efectiva > piso ? efectiva : piso;
}

// ─── Plan de `cerrar_llegadas` (§3.6.5) ───

export type GrupoPedido = { tipo: "embarque"; embarque_id: string; revision: number } | { tipo: "paquete"; paquete_id: string; revision_embarque: number } | { tipo: "compra"; compra_id: string; revision: number };

/** `p_plan` de `cerrar_llegadas` (sin `lote_id`: lo genera la base). */
export type PlanCierreSql = {
  k_prima: Mes;
  nota?: string;
  grupos: { tipo: TipoCierre; embarque_id?: string; paquete_id?: string; compra_id?: string; revision_embarque?: number; unidades: number; estado_embarque_despues: EstadoEmbarque | null }[];
  compras: { id: string; revision: number; recepciones: { linea_id: string; entrega_id: string; asignacion_id: string | null; unidades: number; grupo: number }[] }[];
};

export type ResultadoPlanCerrar =
  | { ok: true; plan: PlanCierreSql; huella_plan: string; grupos: GrupoVistaCerrarApi[]; unidades: number; texto: string }
  | { ok: false; motivo: MotivoFuncionAgrupador; detalle?: string };

const rechazo = (motivo: MotivoFuncionAgrupador, detalle?: string): { ok: false; motivo: MotivoFuncionAgrupador; detalle?: string } => (detalle === undefined ? { ok: false, motivo } : { ok: false, motivo, detalle });

type GrupoArmado = { vista: GrupoVistaCerrarApi; sql: PlanCierreSql["grupos"][number]; recepciones: RecepcionCierre[]; compras: { id: string; revision: number }[] };

/**
 * Arma el plan de `cerrar_llegadas` para los grupos pedidos (§3.4, §3.6.5): por grupo, una recepción por parte vencida con TODO su pendiente
 * (sin cierre parcial), el estado del embarque después y, en `compras`, todas las compras con asignaciones activas en los embarques del plan
 * (también las que no reciben nada, con `recepciones: []`). Rechaza antes de escribir lo que se sabe sin la base: `no_encontrado`,
 * `agrupador_cambio`/`compra_cambio` (revisión vista distinta de la leída), `embarque_no_editable` (cancelado), `no_vencida` (embarque vacío
 * con ingreso posterior a k') y `sin_vencido`. La `huella_plan` (md5) cubre `k'`, grupos, recepciones y revisiones: si cambia entre la vista
 * previa y la confirmación, `409 plan_cambio`.
 */
export function planCerrar(pedido: { grupos: readonly GrupoPedido[]; nota?: string }, entrada: EntradaLlegadas, llegadas: Llegadas = llegadasVencidas(entrada)): ResultadoPlanCerrar {
  const k = entrada.k_prima;
  const embarque = new Map(entrada.embarques.map((x) => [x.embarque.id, x]));
  const paqueteDe = new Map(entrada.embarques.flatMap((x) => x.paquetes.map((p) => [p.id, { paquete: p, item: x }] as const)));
  const compra = new Map(entrada.compras.map((c) => [c.id, c]));
  const grupoEmbarque = new Map(llegadas.grupos.filter((g): g is LlegadaEmbarque => g.tipo === "embarque").map((g) => [g.embarque.id, g]));
  const grupoCompra = new Map(llegadas.grupos.filter((g): g is LlegadaCompra => g.tipo === "compra").map((g) => [g.compra.id, g]));
  const vacio = new Map(llegadas.vacios.map((v) => [v.embarque.id, v]));

  const armados: GrupoArmado[] = [];
  for (const p of pedido.grupos) {
    const r = armarGrupo(p);
    if (!r.ok) return r;
    armados.push(r.grupo);
  }

  // Compras: las de las recepciones y todas las activas de los embarques del plan (la base exige la lista completa), con su revisión.
  const revision = new Map<string, number>();
  for (const g of armados) for (const c of g.compras) revision.set(c.id, c.revision);
  const recepcionesDe = new Map<string, PlanCierreSql["compras"][number]["recepciones"]>();
  armados.forEach((g, i) => {
    for (const r of g.recepciones) {
      const l = recepcionesDe.get(r.compra_id) ?? [];
      l.push({ linea_id: r.linea_id, entrega_id: r.entrega_id, asignacion_id: r.asignacion_id, unidades: r.unidades, grupo: i });
      recepcionesDe.set(r.compra_id, l);
    }
  });
  const comprasPlan = [...revision]
    .sort(([a], [b]) => comparar(a, b))
    .map(([id, rev]) => ({
      id,
      revision: rev,
      recepciones: (recepcionesDe.get(id) ?? []).sort((a, b) => a.grupo - b.grupo || comparar(a.linea_id, b.linea_id) || comparar(a.entrega_id, b.entrega_id) || comparar(a.asignacion_id ?? "", b.asignacion_id ?? "")),
    }));

  const nota = pedido.nota?.trim();
  const plan: PlanCierreSql = { k_prima: k, ...(nota ? { nota } : {}), grupos: armados.map((g) => g.sql), compras: comprasPlan };
  const huella = md5(JSON.stringify({ k_prima: plan.k_prima, grupos: plan.grupos, compras: plan.compras }));
  const unidades = armados.reduce((s, g) => s + g.vista.unidades, 0);
  const meses = unicos(armados.flatMap((g) => g.vista.meses));
  const n = armados.length;
  const texto = `Cerrar ${n} llegada${n === 1 ? "" : "s"} · ${unidades} u sin mover stock${meses.length > 0 ? `: ya están en el stock cargado (${listaMeses(meses)})` : ""}.`;
  return { ok: true, plan, huella_plan: huella, grupos: armados.map((g) => g.vista), unidades, texto };

  function armarGrupo(p: GrupoPedido): { ok: true; grupo: GrupoArmado } | { ok: false; motivo: MotivoFuncionAgrupador; detalle?: string } {
    if (p.tipo === "compra") {
      const c = compra.get(p.compra_id);
      if (!c) return rechazo("no_encontrado", "La compra no existe.");
      if (c.revision !== p.revision) return rechazo("compra_cambio");
      const g = grupoCompra.get(c.id);
      if (!g) return rechazo("sin_vencido", `${rotuloCompra(c)} no tiene nada vencido sin embarque.`);
      const bloqueo = textoFechaCompraPosterior(g.bloqueos);
      if (bloqueo) return rechazo("fecha_compra_posterior", bloqueo);
      return {
        ok: true,
        grupo: {
          vista: { tipo: "compra", objeto_id: c.id, rotulo: g.rotulo, unidades: g.vencido, meses: g.meses, compras: unidadesPorCompra([{ compra_id: c.id, unidades: g.vencido }], compra), no_vencido: [], borradores_excluidos: 0, estimado: g.estimado, estado_embarque: null, estado_embarque_despues: null, aviso_estado: null, fija_paquete: null },
          sql: { tipo: "compra", compra_id: c.id, unidades: g.vencido, estado_embarque_despues: null },
          recepciones: g.recepciones,
          compras: [{ id: c.id, revision: c.revision }],
        },
      };
    }

    if (p.tipo === "embarque") {
      const item = embarque.get(p.embarque_id);
      if (!item) return rechazo("no_encontrado", "El embarque no existe.");
      const e = item.embarque;
      if (e.revision !== p.revision) return rechazo("agrupador_cambio");
      if (e.estado === "cancelado") return rechazo("embarque_no_editable");
      const g = grupoEmbarque.get(e.id);
      if (g) {
        // 08o (R-6): lo sin OC emitida vencido va ANTES de la guarda de desalineado (sin firmes, `recepciones` está vacío) y manda sobre la fecha.
        const sinOc = bloqueoDeCierre(g.sin_oc, g.bloqueos, g.vencido > 0);
        if (sinOc?.motivo === "sin_oc_vencido") return rechazo("sin_oc_vencido", sinOc.texto);
        if (g.recepciones.length === 0) return rechazo("sin_vencido", `Lo vencido de ${g.rotulo} está desalineado: realinéalo antes de cerrarlo.`);
        const bloqueo = textoFechaCompraPosterior(g.bloqueos);
        if (bloqueo) return rechazo("fecha_compra_posterior", bloqueo);
        const unidades = sumar(g.recepciones);
        const despues = estadoTrasCerrar(g, g.recepciones);
        return {
          ok: true,
          grupo: {
            vista: { tipo: "embarque", objeto_id: e.id, rotulo: g.rotulo, unidades, meses: g.meses, compras: g.compras, no_vencido: g.no_vencido, borradores_excluidos: g.borradores_excluidos, estimado: g.estimado, estado_embarque: e.estado, estado_embarque_despues: despues, aviso_estado: avisoEstadoTrasCerrar(g, g.recepciones), fija_paquete: null },
            sql: { tipo: "embarque", embarque_id: e.id, revision_embarque: e.revision, unidades, estado_embarque_despues: despues },
            recepciones: g.recepciones,
            compras: g.compras_del_embarque,
          },
        };
      }
      const v = vacio.get(e.id);
      if (v) {
        return {
          ok: true,
          grupo: {
            vista: { tipo: "embarque", objeto_id: e.id, rotulo: v.rotulo, unidades: 0, meses: [e.mes], compras: [], no_vencido: [], borradores_excluidos: 0, estimado: false, estado_embarque: e.estado, estado_embarque_despues: "recibido", aviso_estado: null, fija_paquete: null },
            sql: { tipo: "embarque", embarque_id: e.id, revision_embarque: e.revision, unidades: 0, estado_embarque_despues: "recibido" },
            recepciones: [],
            compras: v.compras_del_embarque,
          },
        };
      }
      const porIngresar = item.asignaciones.some((a) => cuenta(a) && a.pendiente > 0);
      if (!porIngresar && e.mes > k) return rechazo("no_vencida", `${rotuloEmbarque(e.codigo)} ingresa en ${etiquetaMesCorta(e.mes)}: todavía no está vencido.`);
      const sigue = porIngresar ? null : textoSiguePorBorradores(e.estado, borradoresDelEmbarque(item.asignaciones));
      if (sigue) return rechazo("sin_vencido", `${rotuloEmbarque(e.codigo)} no tiene nada vencido por cerrar. ${sigue}`);
      return rechazo("sin_vencido", `${rotuloEmbarque(e.codigo)} no tiene nada vencido por cerrar.`);
    }

    const x = paqueteDe.get(p.paquete_id);
    if (!x) return rechazo("no_encontrado", "El paquete no existe.");
    const e = x.item.embarque;
    if (e.revision !== p.revision_embarque) return rechazo("agrupador_cambio");
    if (e.estado === "cancelado") return rechazo("embarque_no_editable");
    if (x.paquete.estado !== "abierto") return rechazo("no_editable", `El paquete ${x.paquete.codigo} está cancelado.`);
    const g = grupoEmbarque.get(e.id);
    const parte = g?.partes.find((pt) => pt.paquete?.id === x.paquete.id);
    if (!g || !parte) return rechazo("sin_vencido", `El paquete ${x.paquete.codigo} no tiene nada vencido por cerrar.`);
    // 08o (R-6): como en el embarque, antes de la guarda de desalineado.
    const sinOc = bloqueoDeCierre(parte.sin_oc, parte.bloqueos, parte.vencido > 0);
    if (sinOc?.motivo === "sin_oc_vencido") return rechazo("sin_oc_vencido", sinOc.texto);
    if (parte.recepciones.length === 0) return rechazo("sin_vencido", `Lo vencido del paquete ${x.paquete.codigo} está desalineado: realinéalo antes de cerrarlo.`);
    const bloqueo = textoFechaCompraPosterior(parte.bloqueos);
    if (bloqueo) return rechazo("fecha_compra_posterior", bloqueo);
    const unidades = sumar(parte.recepciones);
    const despues = estadoTrasCerrar(g, parte.recepciones);
    const fija = x.paquete.fecha_ingreso === null ? fechaFijadaPaquete(e) : null;
    if (fija !== null && mesDe(fija) !== e.mes) return rechazo("fechas_incoherentes");
    return {
      ok: true,
      grupo: {
        vista: {
          tipo: "paquete",
          objeto_id: x.paquete.id,
          rotulo: rotuloPaquete(x.paquete.codigo, e.codigo),
          unidades,
          meses: parte.meses,
          compras: parte.compras,
          no_vencido: g.no_vencido,
          borradores_excluidos: 0,
          estimado: parte.estimado,
          estado_embarque: e.estado,
          estado_embarque_despues: despues,
          aviso_estado: avisoEstadoTrasCerrar(g, parte.recepciones),
          fija_paquete: fija,
        },
        sql: { tipo: "paquete", paquete_id: x.paquete.id, revision_embarque: e.revision, unidades, estado_embarque_despues: despues },
        recepciones: parte.recepciones,
        compras: g.compras_del_embarque,
      },
    };
  }
}

// ─── Reprogramar (§3.6.6, §3.6.7, §4.2) ───

/** Primer día del periodo actual (`k'+1`): ninguna fecha nueva puede ser anterior (`sigue_vencida`). */
export const primerDiaAbierto = (k: Mes): string => `${mesSiguiente(k)}-01`;

/**
 * La entrada de `planCambiarFechas` que reprograma lo vencido de un embarque (§4.2): `fecha_ingreso_stock` nueva SOLO si lo vencido incluye
 * asignaciones que siguen al embarque (sin paquete o en un paquete sin ingreso propio); `paquetes` con la fecha nueva para cada paquete
 * abierto con ingreso propio vencido. Los paquetes cerrados (fijados) y los de meses futuros no se tocan. Sin nada vencido, `sin_vencido`.
 */
export function cambioReprogramarEmbarque(g: LlegadaEmbarque, fecha: string): { ok: true; fecha_ingreso_stock?: string; paquetes: CambioIngresoPaquete[] } | { ok: false; motivo: MotivoFuncionAgrupador; detalle?: string } {
  let sigueAlEmbarque = false;
  const paquetes: CambioIngresoPaquete[] = [];
  for (const p of g.partes) {
    // 08o: lo sin OC emitida vencido también se reprograma.
    if (p.vencido + p.vencido_posibles <= 0) continue;
    if (p.paquete === null || !p.paquete.ingreso_propio) sigueAlEmbarque = true;
    else if (p.paquete.estado === "abierto") paquetes.push({ id: p.paquete.id, fecha_ingreso: fecha });
  }
  if (!sigueAlEmbarque && paquetes.length === 0) return rechazo("sin_vencido", `${g.rotulo} no tiene nada vencido por reprogramar.`);
  return { ok: true, ...(sigueAlEmbarque ? { fecha_ingreso_stock: fecha } : {}), paquetes: paquetes.sort((a, b) => comparar(a.id, b.id)) };
}

/**
 * ¿Sigue vencido algo del embarque después de reprogramar? Recalcula el mes de cada asignación por ingresar con las fechas finales (el
 * embarque con su ingreso nuevo; los paquetes movidos con el suyo, sin bajar del piso; el resto como estaba). Una llegada real fija el mes del
 * embarque: reprogramar el ingreso estimado no lo mueve (§7).
 *
 * Usa la MISMA regla que la insignia (`mesDeVencimiento`: manda la entrega): el plan de fechas solo mueve la entrega de una asignación cuyo
 * mes de destino cambia (`construirCambioFechas`); si no cambia, la entrega conserva su `periodo_entrega`. Así, una asignación vencida solo
 * por su entrega (ingreso > k', entrega ≤ k') con una fecha nueva en su MISMO mes de destino seguiría vencida (y la base la rechazaría por
 * I2): se responde `sigue_vencida` antes de escribir. Y una que no vence (ingreso ≤ k' que no se mueve, entrega > k') no lo impide.
 */
export function sigueVencidaTras(
  g: Pick<LlegadaEmbarque, "embarque" | "rotulo">,
  asignaciones: readonly AsignacionLlegada[],
  cambio: { fecha_ingreso_stock?: string; paquetes: readonly CambioIngresoPaquete[] },
  k: Mes,
): { motivo: "sigue_vencida"; detalle: string } | null {
  const e = g.embarque;
  const ingreso = cambio.fecha_ingreso_stock ?? e.fecha_ingreso_estimada;
  const mesEmbarque = periodoLlegada(e.fecha_llegada_real, ingreso, e.fecha_llegada_estimada);
  const piso = e.fecha_llegada_real ?? e.fecha_llegada_estimada;
  const movidos = new Map(cambio.paquetes.map((p) => [p.id, p.fecha_ingreso]));
  for (const a of asignaciones) {
    // 08o: también lo sin OC emitida (`seEspera`): el Flujo lo sigue esperando igual.
    if (!seEspera(a) || a.pendiente <= 0) continue;
    let mes: Mes;
    if (a.paquete && movidos.has(a.paquete.id)) {
      const f = movidos.get(a.paquete.id) ?? null;
      mes = f === null ? mesEmbarque : mesDe(f < piso ? piso : f);
    } else if (a.paquete?.ingreso_propio) mes = a.mes;
    else mes = mesEmbarque;
    // La entrega tras el plan: pasa al mes nuevo si el plan mueve la asignación; si no, se queda donde está.
    const entregaFinal = mes !== a.mes ? mes : a.periodo_entrega;
    if (mesDeVencimiento({ mes, periodo_entrega: entregaFinal }) > k) continue;
    if (mes <= k) {
      const detalle = e.fecha_llegada_real ? `${g.rotulo} tiene llegada real en ${etiquetaMesCorta(mesDe(e.fecha_llegada_real))}: reprogramar el ingreso estimado no lo mueve.` : `Algo de ${g.rotulo} seguiría con ingreso en ${etiquetaMesCorta(mes)}.`;
      return { motivo: "sigue_vencida", detalle };
    }
    return { motivo: "sigue_vencida", detalle: `${g.rotulo}: esta llegada sigue vencida por la fecha de su entrega (${etiquetaMesCorta(entregaFinal)}). Elige un mes posterior a ${etiquetaMesCorta(a.mes)} o realinéala en el detalle del embarque.` };
  }
  return null;
}

/** Las partes sueltas vencidas de una compra sin embarque, con todo su pendiente (lo que mueve `reprogramar_compra_suelta`). */
export const partesReprogramarCompra = (g: LlegadaCompra): ParteSueltaAMover[] => g.entregas.map((x) => ({ linea_id: x.linea_id, entrega_id: x.entrega_id, unidades: x.pendiente }));

/** Una entrega de la compra con su parte suelta (lo no asignado a un embarque ni cerrado), para el modo previa a la OC. */
export type EntregaSueltaPreviaOc = { entrega_id: string; linea_id: string; periodo: Mes; suelto: number };

export type ResultadoPartesPreviaOc =
  | { ok: true; partes: ParteSueltaAMover[]; meses: Mes[]; unidades: number }
  | { ok: false; motivo: "no_pertenece" | "sin_suelto"; detalle?: string };

/**
 * 08h (§2.9, R-28, desvío f de la `0054`): las partes que mueve el modo previa a la OC. Cada entrega pedida mueve su parte suelta ENTERA (lo
 * asignado a un embarque o paquete no se toca); una entrega que no es de la compra → `no_pertenece`; una sin parte suelta (entera en un
 * embarque) → `sin_suelto`, nombrando el mes. Las partes salen en el orden de las entregas pedidas.
 */
export function partesPreviaOc(pedidas: readonly string[], entregas: readonly EntregaSueltaPreviaOc[]): ResultadoPartesPreviaOc {
  const porId = new Map(entregas.map((e) => [e.entrega_id, e]));
  const partes: ParteSueltaAMover[] = [];
  const meses = new Set<Mes>();
  for (const id of pedidas) {
    const e = porId.get(id);
    if (!e) return { ok: false, motivo: "no_pertenece", detalle: "Esa llegada no es de esta compra." };
    if (e.suelto <= 0) return { ok: false, motivo: "sin_suelto", detalle: `La llegada de ${etiquetaMesCorta(e.periodo)} está entera en un embarque.` };
    partes.push({ linea_id: e.linea_id, entrega_id: e.entrega_id, unidades: e.suelto });
    meses.add(e.periodo);
  }
  return { ok: true, partes, meses: [...meses].sort(), unidades: partes.reduce((s, p) => s + p.unidades, 0) };
}

/**
 * Huella SHA-256 (64 hex, el formato de los planes de movimiento y de `reprogramarLlegadaSchema`) del plan de reprogramar una compra. El modo
 * previa a la OC (08h) entra en la huella; sin modo, la huella es la misma de 08e.
 */
export function huellaReprogramarCompra(p: {
  compra_id: string;
  revision: number;
  periodo: Mes;
  movimientos: readonly ParteSueltaAMover[];
  entregas: readonly { linea_id: string; periodo: Mes; unidades: number }[];
  modo?: "previa_oc";
}): string {
  const movimientos = [...p.movimientos].sort((a, b) => comparar(a.linea_id, b.linea_id) || comparar(a.entrega_id, b.entrega_id));
  const entregas = [...p.entregas].sort((a, b) => comparar(a.linea_id, b.linea_id) || comparar(a.periodo, b.periodo));
  return sha256Hex(JSON.stringify({ compra_id: p.compra_id, revision: p.revision, periodo: p.periodo, movimientos, entregas, ...(p.modo ? { modo: p.modo } : {}) }));
}
