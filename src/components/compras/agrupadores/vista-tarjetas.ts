import { ESTADOS_QUE_CUENTAN, ESTADOS_SIN_OC_EMITIDA, type EtapaCompra } from "@/lib/compras/tipos";
import {
  ETIQUETA_ESTADO_TARJETA,
  MENSAJE_ERROR_AGRUPADOR,
  type AsignacionApi,
  type CausaValidacionDesactualizada,
  type CompraSinOcApi,
  type EmbarqueApi,
  type EmbarqueDetalleApi,
  type EstadoTarjetaEmbarque,
  type HitoApi,
  type IngresoEmbarqueApi,
  type SinEmbarqueApi,
  type ValidacionEmbarqueApi,
  type ValidacionHistorialApi,
} from "@/lib/compras/agrupadores/tipos-api";
import type { Mes } from "@/lib/compras/tipos-api";
import { fechaPantalla, instantePantalla, plural } from "@/lib/formato";
import { mesLargo, unidades } from "../formato";
import { filtrarEmbarques, FILTROS_PENDIENTE_PANTALLA, type FiltroPendientePantalla, type ParametrosAgrupadores } from "./vista-agrupadores";
import { hitosDelEmbarque } from "./vista-fechas";

/**
 * Lógica pura de las tarjetas de embarques (ficha 08f §5): el filtro de pendiente, el mes de ingreso, la cabecera con las cifras de la lista,
 * los textos de cada tarjeta (insignia, subtítulo, cifras grandes, desglose, mini línea de tiempo y validación), el bloque «Por ingresar» del
 * detalle y los textos de la validación. Sin React ni reloj: «hoy» entra como parámetro. Todo lo calculado (por ingresar, estado, huella,
 * vigencia) viene de la API en `ingreso` y `validacion`; aquí solo se presenta (`tarjetas.ts` es del servidor: usa `node:crypto`).
 *
 * 08o (decisiones 560 y 561): lo que se espera de un embarque es lo FIRME (`por_ingresar`, `por_mes[].unidades`: compras con OC emitida) más
 * lo SIN OC EMITIDA (`borrador`, `por_mes[].posibles`, `compras_sin_oc`). Los chips, el mes de ingreso, la cabecera, la cifra grande y el
 * desglose usan el total; debajo se dice siempre cuánto es sin OC emitida. La validación contra «Por recibir» sigue siendo solo de lo firme.
 */

// ─── Lo que se espera (08o) ───

/** Lo que se espera que entre: firme + sin OC emitida (decisión 560). */
export const totalEsperado = (i: Pick<IngresoEmbarqueApi, "por_ingresar" | "borrador">): number => i.por_ingresar + i.borrador;

/** ¿Todo lo pendiente es sin OC emitida? (la tarjeta va en el tono claro y lleva la insignia «Sin OC emitida»). */
export const todoSinOc = (i: Pick<IngresoEmbarqueApi, "por_ingresar" | "borrador">): boolean => i.por_ingresar === 0 && i.borrador > 0;

/** Cómo va la tarjeta según lo sin OC emitida: `todo` (tono claro), `parte` (color normal y la parte sin OC en claro) o `nada`. */
export type SinOcTarjeta = "todo" | "parte" | "nada";
export const sinOcTarjeta = (i: Pick<IngresoEmbarqueApi, "por_ingresar" | "borrador">): SinOcTarjeta => (i.borrador <= 0 ? "nada" : i.por_ingresar === 0 ? "todo" : "parte");

/** La insignia de una tarjeta toda sin OC emitida (junto a la del estado). */
export const TEXTO_INSIGNIA_SIN_OC = "Sin OC emitida";

/** La etapa de una compra sin OC emitida en minúscula, para los textos: «en negociación», «en propuesta», «por aprobar» (JPA y SA). */
export const ETAPA_SIN_OC_EN_TEXTO: Record<EtapaCompra, string> = {
  negociacion: "en negociación",
  propuesta: "en propuesta",
  aprobacion_jpa: "por aprobar",
  aprobacion_sa: "por aprobar",
  oc_emitida: "con la OC emitida",
  desestimada: "desestimada",
};

/** «C-000140 (en negociación)», «C-000141 (OC 4530, por aprobar)». */
export const textoCompraSinOc = (c: CompraSinOcApi): string => `${c.numero} (${c.numero_oc ? `OC ${c.numero_oc}, ` : ""}${ETAPA_SIN_OC_EN_TEXTO[c.etapa]})`;

// ─── Filtro de pendiente (§5.1) ───

export { FILTROS_PENDIENTE_PANTALLA, type FiltroPendientePantalla };

export const ETIQUETA_FILTRO_PENDIENTE: Record<FiltroPendientePantalla, string> = {
  con: "Con pendiente",
  sin: "Sin pendiente",
  cancelados: "Cancelados",
  todos: "Todos",
};

/**
 * ¿Pasa el embarque el chip de pendiente? Igual que `pendiente=con|sin` de la API (que excluye los cancelados) más «Cancelados» (los que la
 * API da con `estado=cancelado`) y «Todos».
 */
export function pasaPendiente(e: Pick<EmbarqueApi, "estado" | "ingreso">, filtro: FiltroPendientePantalla): boolean {
  if (filtro === "todos") return true;
  if (filtro === "cancelados") return e.estado === "cancelado";
  if (e.estado === "cancelado") return false;
  // 08o: firme + sin OC emitida, como `pendiente=con|sin` de la API.
  return filtro === "con" ? totalEsperado(e.ingreso) > 0 : totalEsperado(e.ingreso) === 0;
}

/** Los meses de ingreso de un embarque: los de `por_mes` si tiene pendiente (firme o sin OC emitida); si no, el de su llegada (`periodo_llegada`). */
export function mesesDeIngreso(e: Pick<EmbarqueApi, "periodo_llegada" | "ingreso">): Mes[] {
  return totalEsperado(e.ingreso) > 0 ? e.ingreso.por_mes.filter((m) => m.unidades + m.posibles > 0).map((m) => m.mes) : [e.periodo_llegada.slice(0, 7)];
}

export const pasaMesIngreso = (e: Pick<EmbarqueApi, "periodo_llegada" | "ingreso">, mes: Mes | null): boolean => mes === null || mesesDeIngreso(e).includes(mes);

/**
 * Opciones del selector «Mes de ingreso»: solo los meses con unidades por ingresar de la lista, firmes o sin OC emitida (sin repetir y en
 * orden; los cancelados no cuentan), más el elegido si ya no está (para no perder lo que dice la URL).
 */
export function opcionesMesIngreso(lista: readonly Pick<EmbarqueApi, "estado" | "ingreso">[], elegido: Mes | null): Mes[] {
  const meses = new Set(lista.filter((e) => e.estado !== "cancelado").flatMap((e) => e.ingreso.por_mes.filter((m) => m.unidades + m.posibles > 0).map((m) => m.mes)));
  if (elegido) meses.add(elegido);
  return [...meses].sort();
}

/**
 * La lista de tarjetas tal como se ve: «Mis embarques» y el texto (que también busca en las OCs con pendiente), el chip de pendiente y el
 * mes de ingreso. Conserva el orden de la API (`ordenTarjetas`).
 */
export function filtrarTarjetas(lista: readonly EmbarqueApi[], p: ParametrosAgrupadores, perfilId: string, mio: boolean): EmbarqueApi[] {
  return filtrarEmbarques(lista, p, perfilId, mio).filter((e) => pasaPendiente(e, p.pendiente) && pasaMesIngreso(e, p.mesIngreso));
}

/** Cuántas tarjetas tendría cada chip con el resto de filtros aplicados (el número del chip). */
export function conteosPendiente(lista: readonly EmbarqueApi[], p: ParametrosAgrupadores, perfilId: string, mio: boolean): Record<FiltroPendientePantalla, number> {
  const base = filtrarEmbarques(lista, p, perfilId, mio).filter((e) => pasaMesIngreso(e, p.mesIngreso));
  return Object.fromEntries(FILTROS_PENDIENTE_PANTALLA.map((f) => [f, base.filter((e) => pasaPendiente(e, f)).length])) as Record<FiltroPendientePantalla, number>;
}

// ─── Cabecera (§5.1) ───

export type ResumenTarjetas = {
  /** Tarjetas de la lista filtrada. */
  total: number;
  conPendiente: number;
  /** Firme + sin OC emitida de los que tienen pendiente. */
  porIngresar: number;
  /** 08o: de `porIngresar`, lo sin OC emitida. */
  sinOc: number;
  retrasados: number;
  vencidos: number;
  validados: number;
  desactualizados: number;
};

/** Las cifras de la lista filtrada. «Validados» cuenta toda validación abierta; «desactualizados», las que ya no son vigentes. */
export function resumenTarjetas(lista: readonly Pick<EmbarqueApi, "estado" | "ingreso" | "validacion">[]): ResumenTarjetas {
  const r: ResumenTarjetas = { total: lista.length, conPendiente: 0, porIngresar: 0, sinOc: 0, retrasados: 0, vencidos: 0, validados: 0, desactualizados: 0 };
  for (const e of lista) {
    if (e.estado !== "cancelado" && totalEsperado(e.ingreso) > 0) {
      r.conPendiente += 1;
      r.porIngresar += totalEsperado(e.ingreso);
      r.sinOc += e.ingreso.borrador;
    }
    if (e.ingreso.estado === "retrasado") r.retrasados += 1;
    if (e.ingreso.estado === "ingreso_vencido") r.vencidos += 1;
    if (e.validacion) {
      r.validados += 1;
      if (!e.validacion.vigente) r.desactualizados += 1;
    }
  }
  return r;
}

/**
 * Las partes de la cabecera: «12 embarques con pendiente · 48,000 u por ingresar · 3 retrasados · …». La primera va en negrita. Con los
 * chips «Sin pendiente» o «Cancelados» no hay nada por ingresar que sumar: «N embarques» a secas, con los validados y el stock. 08o: si
 * algo es sin OC emitida, `aclaracion` = «(de ellas 120,924 sin OC emitida)», que va justo después del destacado, sin negrita.
 */
export function partesCabecera(r: ResumenTarjetas, kPrima: Mes | null, filtro: FiltroPendientePantalla = "con"): { destacado: string; aclaracion?: string; resto: string[] } {
  const validados = `${plural(r.validados, "validado", "validados")}${r.desactualizados > 0 ? ` (${plural(r.desactualizados, "desactualizado", "desactualizados")})` : ""}`;
  const stock = kPrima ? `Stock cargado hasta ${mesLargo(kPrima)}` : "Sin stock cargado";
  if (filtro === "sin" || filtro === "cancelados") return { destacado: plural(r.total, "embarque", "embarques"), resto: [validados, stock] };
  return {
    destacado: `${plural(r.conPendiente, "embarque con pendiente", "embarques con pendiente")} · ${unidades(r.porIngresar)} u por ingresar`,
    ...(r.sinOc > 0 ? { aclaracion: `(de ellas ${unidades(r.sinOc)} sin OC emitida)` } : {}),
    resto: [plural(r.retrasados, "retrasado", "retrasados"), `${unidades(r.vencidos)} con ingreso vencido`, validados, stock],
  };
}

// ─── Tarjeta: insignia, subtítulo y cifras (§5.1) ───

export type TonoTarjeta = "marca" | "aviso" | "alerta" | "neutro";

export const TONO_ESTADO_TARJETA: Record<EstadoTarjetaEmbarque, TonoTarjeta> = {
  ingreso_pendiente: "marca",
  retrasado: "aviso",
  ingreso_vencido: "alerta",
  sin_pendientes: "neutro",
  cancelado: "neutro",
};

/** 08o (QA H1): «Ingreso pendiente» sin «(Por recibir)», para cuando todo lo pendiente es sin OC emitida. */
export const TEXTO_INGRESO_PENDIENTE_SIN_OC = "Ingreso pendiente";

/**
 * El texto de la única insignia: «Retrasado · en CD desde 12-mar-26»; el resto, su etiqueta. 08o (QA H1): si es `ingreso_pendiente` y todo
 * lo pendiente es sin OC emitida (firme 0, `borrador` > 0), «Ingreso pendiente» a secas: lo sin OC emitida no está en «Por recibir». La
 * mixta conserva «(Por recibir)». Sin `por_ingresar`/`borrador` se lee como firme.
 */
export function textoEstadoTarjeta(i: Pick<IngresoEmbarqueApi, "estado" | "en_cd_desde"> & Partial<Pick<IngresoEmbarqueApi, "por_ingresar" | "borrador">>): string {
  if (i.estado === "ingreso_pendiente" && i.por_ingresar !== undefined && i.borrador !== undefined && todoSinOc({ por_ingresar: i.por_ingresar, borrador: i.borrador })) return TEXTO_INGRESO_PENDIENTE_SIN_OC;
  const base = ETIQUETA_ESTADO_TARJETA[i.estado];
  return i.estado === "retrasado" && i.en_cd_desde ? `${base} · en CD desde ${fechaPantalla(i.en_cd_desde)}` : base;
}

/** «A, B, C +2»: hasta `max` y el resto contado. */
export function listaCorta(items: readonly string[], max: number): string {
  if (items.length <= max) return items.join(", ");
  return `${items.slice(0, max).join(", ")} +${items.length - max}`;
}

/**
 * El subtítulo gris: OCs (hasta 3), las compras sin OC emitida con su etapa (hasta 3; 08o: «Sin OC emitida: C-000140 (en negociación),
 * C-000141 (OC 4530, por aprobar)»), proveedores (hasta 2) y «Local», el viaje o «Sin viaje». Las partes vacías no salen.
 */
export function subtituloTarjeta(e: Pick<EmbarqueApi, "ingreso" | "proveedores" | "tipo" | "viaje">): string[] {
  const partes: string[] = [];
  if (e.ingreso.ocs.length > 0) partes.push(`${e.ingreso.ocs.length === 1 ? "OC" : "OCs"} ${listaCorta(e.ingreso.ocs, 3)}`);
  const sinOc = e.ingreso.compras_sin_oc ?? [];
  if (sinOc.length > 0) partes.push(`Sin OC emitida: ${listaCorta(sinOc.map(textoCompraSinOc), 3)}`);
  if (e.proveedores.length > 0) partes.push(listaCorta(e.proveedores.map((p) => p.nombre), 2));
  partes.push(e.viaje ? `Viaje ${e.viaje.codigo}` : e.tipo === "local" ? "Local" : "Sin viaje");
  return partes;
}

/** El mes (`aaaa-mm`) en que el embarque entra al stock: el primer mes con pendiente o, si no hay, el de la llegada; `null` si no tiene. */
export const mesClaveEntraAlStock = (e: Pick<EmbarqueApi, "periodo_llegada" | "ingreso">): Mes | null => e.ingreso.primer_mes ?? (e.periodo_llegada ? e.periodo_llegada.slice(0, 7) : null);

/** «Entra al stock: mar-2027»: el primer mes con pendiente o, si no hay, el de la llegada. */
export const mesEntraAlStock = (e: Pick<EmbarqueApi, "periodo_llegada" | "ingreso">): string => {
  const mes = mesClaveEntraAlStock(e);
  return mes ? mesLargo(mes) : "—";
};

// ─── Color del mes de ingreso (UX 12) ───

/** El color de una tarjeta: uno de los cinco del mes (`--mes-1` … `--mes-5` de globals.css) o `neutro` (cancelado o sin mes). */
export type ColorMes = "1" | "2" | "3" | "4" | "5" | "neutro";

/**
 * El color de un mes `aaaa-mm`: (año·12 + mes − 1) mod 5, de 1 a 5. Cinco colores fijos en secuencia: dos meses seguidos nunca comparten
 * color (dic → ene también, porque la cuenta sigue de un año al otro) y un mes tiene siempre el mismo, sea cual sea el filtro o el orden.
 * Sin mes válido, `neutro`.
 */
export function colorDeMes(mes: string | null | undefined): ColorMes {
  const m = /^(\d{4})-(\d{2})/.exec(mes ?? "");
  if (!m) return "neutro";
  const anio = Number(m[1]);
  const numero = Number(m[2]);
  if (numero < 1 || numero > 12) return "neutro";
  return String(((anio * 12 + numero - 1) % 5) + 1) as ColorMes;
}

/** El color de la tarjeta de un embarque: el del mes en que entra al stock (el de «Entra al stock»); gris si está cancelado o no tiene mes. */
export const colorMesEmbarque = (e: Pick<EmbarqueApi, "estado" | "periodo_llegada" | "ingreso">): ColorMes => (e.estado === "cancelado" ? "neutro" : colorDeMes(mesClaveEntraAlStock(e)));

/** La línea sobre la rejilla: el color acompaña, el mes está escrito en «Entra al stock». */
export const TEXTO_LEYENDA_COLOR_MES = "El color de cada tarjeta indica el mes en que entra al stock.";

/** 08o (pedido de Javier): la segunda parte de la leyenda, junto a la muestra de los cinco tonos claros. */
export const TEXTO_LEYENDA_SIN_OC = "Tono claro = sin OC emitida.";

/**
 * «Por ingresar» (08o): la cifra grande es firme + sin OC emitida («7,100 u»); «de 15,000» aparte si es parcial (sobre `asignadas + borrador`:
 * lo sin OC emitida no tiene recepciones, su pendiente es lo asignado); y, debajo, «de ellas 7,000 sin OC emitida» o, si el firme es 0,
 * «todas sin OC emitida». Desaparece «+ N u sin OC emitida (no cuentan)».
 */
export function textoPorIngresar(i: Pick<IngresoEmbarqueApi, "por_ingresar" | "asignadas" | "borrador">): { cifra: string; de: string | null; sinOc: string | null } {
  const total = totalEsperado(i);
  const asignado = i.asignadas + i.borrador;
  return {
    cifra: `${unidades(total)} u`,
    de: total > 0 && total < asignado ? `de ${unidades(asignado)}` : null,
    sinOc: i.borrador > 0 ? (i.por_ingresar === 0 ? "todas sin OC emitida" : `de ellas ${unidades(i.borrador)} sin OC emitida`) : null,
  };
}

/**
 * Una fila del desglose por mes o por marca, en partes para pintar la de sin OC emitida en el tono claro: `base` («mar-2027 · 10,000 u», el
 * total), `sinOc` («2,000 sin OC emitida», entre paréntesis; o «sin OC emitida» a secas si toda la fila lo es) y `resto` («(paquete T2)»).
 */
export type FilaDesglose = { clave: string; base: string; sinOc: { texto: string; entre: boolean } | null; resto: string };

/** La fila como texto: «mar-2027 · 10,000 u (2,000 sin OC emitida)», «abr-2027 · 7,000 u sin OC emitida (paquete T2)». */
export const textoFilaDesglose = (f: FilaDesglose): string => `${f.base}${f.sinOc ? (f.sinOc.entre ? ` (${f.sinOc.texto})` : ` ${f.sinOc.texto}`) : ""}${f.resto}`;

const parteSinOc = (firme: number, posibles: number): FilaDesglose["sinOc"] =>
  posibles > 0 ? (firme > 0 ? { texto: `${unidades(posibles)} sin OC emitida`, entre: true } : { texto: "sin OC emitida", entre: false }) : null;

/** Por mes, en partes (08o: el total del mes y su parte sin OC emitida; un mes puede ser solo sin OC emitida). */
export function filasDesgloseMes(i: Pick<IngresoEmbarqueApi, "por_mes">): FilaDesglose[] {
  return i.por_mes
    .filter((m) => m.unidades + m.posibles > 0)
    .map((m) => ({
      clave: m.mes,
      base: `${mesLargo(m.mes)} · ${unidades(m.unidades + m.posibles)} u`,
      sinOc: parteSinOc(m.unidades, m.posibles),
      resto: m.paquetes.length > 0 ? ` (${m.paquetes.length === 1 ? "paquete" : "paquetes"} ${m.paquetes.join(", ")})` : "",
    }));
}

/** Por mes: «mar-2027 · 10,000 u», «abr-2027 · 2,400 u (paquete T2)», «mar-2027 · 12,000 u (2,000 sin OC emitida)», «abr-2027 · 7,000 u sin OC emitida». */
export const desgloseMes = (i: Pick<IngresoEmbarqueApi, "por_mes">): string[] => filasDesgloseMes(i).map(textoFilaDesglose);

/** Por marca, en partes: las `max` mayores (por el total) y «otras» con el resto (incluida la «Otras» que ya trae la API). */
export function filasDesgloseMarca(i: Pick<IngresoEmbarqueApi, "por_marca">, max = 3): FilaDesglose[] {
  const conUnidades = i.por_marca.filter((m) => m.unidades + m.posibles > 0);
  const nombradas = conUnidades.filter((m) => m.etiqueta !== "Otras");
  const sumar = (xs: readonly { unidades: number; posibles: number }[]) => xs.reduce((s, m) => ({ unidades: s.unidades + m.unidades, posibles: s.posibles + m.posibles }), { unidades: 0, posibles: 0 });
  const resto = sumar([...nombradas.slice(max), ...conUnidades.filter((m) => m.etiqueta === "Otras")]);
  const filas: FilaDesglose[] = nombradas.slice(0, max).map((m) => ({ clave: m.etiqueta, base: `${m.etiqueta} · ${unidades(m.unidades + m.posibles)} u`, sinOc: parteSinOc(m.unidades, m.posibles), resto: "" }));
  if (resto.unidades + resto.posibles > 0) filas.push({ clave: "otras", base: `otras ${unidades(resto.unidades + resto.posibles)} u`, sinOc: parteSinOc(resto.unidades, resto.posibles), resto: "" });
  return filas;
}

/** Por marca o agrupación: «ALFA · 500 u», «BETA · 400 u (100 sin OC emitida)», «otras 300 u». */
export const desgloseMarca = (i: Pick<IngresoEmbarqueApi, "por_marca">, max = 3): string[] => filasDesgloseMarca(i, max).map(textoFilaDesglose);

// ─── Mini línea de tiempo (§5.1): sin etiquetas de vencido ───

export type PuntoMiniLinea = {
  hito: "zarpe" | "arribo" | "ingreso_cd" | "inicio_operativo" | "ingreso_stock";
  etiqueta: string;
  /** `lleno` = ya pasó o es real; `hueco` = futuro o sin fecha; `no_aplica` = «—» (arribo de un local). */
  forma: "lleno" | "hueco" | "no_aplica";
  /** `04-dic-26` (UX 7), «—» si no aplica o no tiene fecha. */
  fecha: string;
  /** El de Stock: manda el mes. */
  resaltado: boolean;
  /** Texto para lectores de pantalla («Zarpe, 25-oct-26, ya pasó»). */
  descripcion: string;
};

const ETIQUETA_PUNTO: Record<PuntoMiniLinea["hito"], string> = { zarpe: "Zarpe", arribo: "Arribo", ingreso_cd: "CD", inicio_operativo: "Inicio op.", ingreso_stock: "Stock" };
const NOMBRE_PUNTO: Record<PuntoMiniLinea["hito"], string> = { zarpe: "Zarpe", arribo: "Arribo", ingreso_cd: "Ingreso CD", inicio_operativo: "Inicio operativo", ingreso_stock: "Ingreso al stock" };
const ORDEN_PUNTOS: readonly PuntoMiniLinea["hito"][] = ["zarpe", "arribo", "ingreso_cd", "inicio_operativo", "ingreso_stock"];

/** Los cinco puntos de la mini línea de tiempo: lleno si la fecha ya pasó (o es real), hueco si es futura, «—» si no aplica. */
export function puntosMiniLinea(e: Parameters<typeof hitosDelEmbarque>[0], hoy: string): PuntoMiniLinea[] {
  const hitos = new Map<string, HitoApi>(hitosDelEmbarque(e, hoy).map((h) => [h.hito, h]));
  return ORDEN_PUNTOS.map((hito) => {
    const h = hitos.get(hito);
    const noAplica = !h || h.estado === "no_aplica";
    const fecha = h?.fecha ?? null;
    const paso = !noAplica && (h.estado === "real" || h.estado === "sin_registrar" || (fecha !== null && fecha.slice(0, 10) <= hoy));
    const forma: PuntoMiniLinea["forma"] = noAplica ? "no_aplica" : paso ? "lleno" : "hueco";
    const textoFecha = noAplica || fecha === null ? "—" : fechaPantalla(fecha);
    const estado = forma === "no_aplica" ? "no aplica" : forma === "lleno" ? "ya pasó" : fecha === null ? "sin fecha" : "previsto";
    return {
      hito,
      etiqueta: ETIQUETA_PUNTO[hito],
      forma,
      fecha: textoFecha,
      resaltado: hito === "ingreso_stock",
      descripcion: `${NOMBRE_PUNTO[hito]}${textoFecha !== "—" ? `, ${textoFecha}` : ""}, ${estado}${hito === "ingreso_stock" ? " (manda el mes)" : ""}`,
    };
  });
}

// ─── Validación (§5.1 pie, §5.2) ───

/** Qué cambió desde que se validó, en llano. */
export const TEXTO_CAUSA_DESACTUALIZADA: Record<CausaValidacionDesactualizada, string> = {
  revision: "cambió el embarque después de validarlo (fechas, paquetes o asignaciones)",
  contenido: "cambiaron sus compras después de validarlo (ediciones o recepciones)",
};

/** `motivo`: qué cambió desde la validación (va en el `title` del pie y en la barra del detalle); `null` si está vigente o no hay. */
export type TextoValidacion = { texto: string; tono: "exito" | "aviso" | "neutro"; tachado: boolean; motivo: string | null };

/**
 * El pie de la tarjeta y la barra del detalle (§5.1): «✓ Validado por Javier el 04-dic-26», «✓ Validado por Javier el 04-dic-26 · cambió después»
 * (ámbar; el motivo, embarque o compras, va aparte) o «Sin validar» (gris). En un embarque cancelado, la validación abierta se muestra tachada.
 */
export function textoValidacion(v: ValidacionEmbarqueApi | null, cancelado = false): TextoValidacion {
  if (v === null) return { texto: "Sin validar", tono: "neutro", tachado: false, motivo: null };
  const base = `✓ Validado por ${v.por.nombre} el ${instantePantalla(v.validado_at, false)}`;
  if (v.vigente) return { texto: base, tono: "exito", tachado: cancelado, motivo: null };
  const motivo = v.desactualizada_por ? `Validación desactualizada: ${TEXTO_CAUSA_DESACTUALIZADA[v.desactualizada_por]}.` : "Validación desactualizada.";
  return { texto: `${base} · cambió después`, tono: "aviso", tachado: cancelado, motivo };
}

/**
 * «12,400 u por ingresar (mar-2027 10,000 · abr-2027 2,400)» o, sin pendiente, que no trae nada. Solo lo firme (decisión 564): con algo sin
 * OC emitida se agrega «Las 7,000 u sin OC emitida no están en Por recibir y no se validan.».
 */
export function textoConfirmarValidacion(e: Pick<EmbarqueApi, "codigo" | "ingreso">): string {
  const borrador = e.ingreso.borrador ?? 0;
  const nota = borrador > 0 ? ` Las ${unidades(borrador)} u sin OC emitida no están en Por recibir y no se validan.` : "";
  if (e.ingreso.por_ingresar === 0) return `Confirmas que el embarque ${e.codigo} no trae nada ${borrador > 0 ? "con OC emitida " : ""}por ingresar.${nota}`;
  const meses = e.ingreso.por_mes.filter((m) => m.unidades > 0).map((m) => `${mesLargo(m.mes)} ${unidades(m.unidades)}`);
  return `Confirmas que el embarque ${e.codigo} coincide con Por recibir: ${unidades(e.ingreso.por_ingresar)} u por ingresar${meses.length > 0 ? ` (${meses.join(" · ")})` : ""}.${nota}`;
}

/**
 * 08o (decisión 564, respuesta de Javier): ¿se ofrece [Validar]? No si el firme es 0 y hay algo sin OC emitida (no hay nada de «Por recibir»
 * que validar); el embarque vacío (sin nada) sí, como en 08f §7. Solo oculta el botón: la API no lo frena (validar 0 u es inocuo).
 */
export const puedeValidar = (e: Pick<EmbarqueApi, "ingreso">): boolean => !todoSinOc(e.ingreso);

/** Lo que dice la barra en lugar de [Validar] cuando no se ofrece. */
export const TEXTO_NADA_QUE_VALIDAR = "Nada con OC emitida que validar contra Por recibir.";

/** Una fila del historial de validaciones: quién, cuándo, cuánto y cómo terminó. */
export function textoHistorialValidacion(h: ValidacionHistorialApi): { titulo: string; detalle: string; fin: string } {
  const resumen = h.resumen.filter((m) => m.unidades > 0).map((m) => `${mesLargo(m.mes)} ${unidades(m.unidades)}`);
  const quien = h.fin_por?.nombre ?? "—";
  const fin = h.fin === null ? "Vigente (abierta)" : h.fin === "quitada" ? `Quitada por ${quien} · ${instantePantalla(h.fin_at)}` : `Reemplazada por otra validación · ${instantePantalla(h.fin_at)}`;
  return {
    titulo: `Validado por ${h.por.nombre} · ${instantePantalla(h.validado_at)}`,
    detalle: `${unidades(h.unidades)} u por ingresar${resumen.length > 0 ? ` (${resumen.join(" · ")})` : ""}${h.nota ? ` · “${h.nota}”` : ""}`,
    fin,
  };
}

/** Códigos con los que la pantalla relee el embarque y muestra el aviso con «Recargar». */
export const CODIGOS_RELEER_VALIDACION: readonly string[] = ["agrupador_cambio", "no_editable", "validacion_cambio", "conflicto_reintentar", "sin_validacion", "no_encontrado"];

/** El texto claro de cada error de validar o quitar; si no es uno de esos, el mensaje del servidor. */
export function textoErrorValidacion(operacion: "validar" | "quitar", e: { mensaje: string; codigo: string | null }): string {
  switch (e.codigo) {
    case "agrupador_cambio":
      return "Otra persona cambió el embarque mientras lo mirabas. Recargamos los datos: revisa las cifras y vuelve a validar.";
    case "validacion_cambio":
      return operacion === "validar" ? MENSAJE_ERROR_AGRUPADOR.validacion_cambio : "Alguien validó de nuevo o quitó la validación antes que tú. Recargamos los datos: revisa cuál está vigente.";
    case "no_editable":
      return "El embarque está cancelado: ya no se puede validar.";
    case "sin_validacion":
      return MENSAJE_ERROR_AGRUPADOR.sin_validacion;
    case "conflicto_reintentar":
      return "Otra persona estaba cambiando este embarque a la vez. Vuelve a intentarlo.";
    case "no_encontrado":
      return "No encontramos ese embarque: puede que lo hayan quitado. Recarga la pantalla.";
    default:
      return e.mensaje;
  }
}

// ─── Tarjeta «Sin embarque» (§5.1) ───

/**
 * ¿Se muestra la tarjeta «Sin embarque»? Solo si hay unidades sin embarque, con los chips «Con pendiente» o «Todos», sin texto de búsqueda
 * ni «Mis embarques» (no tiene responsable) y, si hay mes elegido, si tiene unidades en ese mes.
 */
export function muestraSinEmbarque(s: SinEmbarqueApi | null | undefined, p: ParametrosAgrupadores, mio: boolean): boolean {
  if (!s || s.por_ingresar <= 0) return false;
  if (p.pendiente !== "con" && p.pendiente !== "todos") return false;
  if (mio || p.q.trim() !== "") return false;
  return p.mesIngreso === null || s.por_mes.some((m) => m.mes === p.mesIngreso && m.unidades > 0);
}

/** Dónde va: al final de los que tienen pendiente, firme o sin OC emitida (antes de los sin pendiente y de los cancelados). */
export function posicionSinEmbarque(lista: readonly Pick<EmbarqueApi, "estado" | "ingreso">[]): number {
  let ultimo = -1;
  lista.forEach((e, i) => {
    if (e.estado !== "cancelado" && totalEsperado(e.ingreso) > 0) ultimo = i;
  });
  return ultimo + 1;
}

/** La cifra grande de «Sin embarque»: el total o, con un mes elegido, las unidades de ese mes. */
export function cifraSinEmbarque(s: SinEmbarqueApi, mes: Mes | null): string {
  if (mes === null) return `${unidades(s.por_ingresar)} u por ingresar`;
  const delMes = s.por_mes.filter((m) => m.mes === mes).reduce((t, m) => t + m.unidades, 0);
  return `${unidades(delMes)} u por ingresar en ${mesLargo(mes)}`;
}

/** «4 compras · nov-2026 150 u». */
export function textoSinEmbarque(s: SinEmbarqueApi): string {
  const meses = s.por_mes.filter((m) => m.unidades > 0).map((m) => `${mesLargo(m.mes)} ${unidades(m.unidades)} u`);
  return [plural(s.compras, "compra", "compras"), ...meses].join(" · ");
}

// ─── Bloque «Por ingresar» del detalle (§5.2.1) ───

export type FilaPorIngresar = { clave: string; gml: string; marca: string; unidades: number; mes: Mes };
/**
 * Una compra del bloque. `oc` = su OC («4512», que se pinta «OC 4512»; sin número de OC, el de la compra) o, sin OC emitida, el número de
 * la compra («C-000141 (OC 4530)» si ya tiene número de OC reservado), que se pinta tal cual. 08o: `sinOc` = la compra no tiene la OC emitida, con su etapa si la API la trae en `compras_sin_oc` (`null` = firme).
 */
export type OcPorIngresar = { clave: string; oc: string; proveedor: string; unidades: number; sinOc: { etapa: EtapaCompra | null } | null; filas: FilaPorIngresar[] };
/** `posibles` (08o): de `unidades`, lo sin OC emitida («400 u (de ellas 100 sin OC emitida)»). */
export type PaquetePorIngresar = { clave: string; titulo: string; unidades: number; posibles: number; ocs: OcPorIngresar[] };

const esSinOc = (a: Pick<AsignacionApi, "compra">): boolean => ESTADOS_SIN_OC_EMITIDA.includes(a.compra.estado);

/**
 * ¿La asignación suma a «Por ingresar»? No histórica, con pendiente y de compra que se espera (08o, `seEspera` del servidor): con OC emitida
 * (`confirmada`/`recibida`) o sin ella (borrador, en cualquier etapa previa a la OC).
 */
export const sumaPorIngresar = (a: Pick<AsignacionApi, "historica" | "pendiente" | "compra">): boolean => !a.historica && a.pendiente > 0 && (ESTADOS_QUE_CUENTAN.includes(a.compra.estado) || esSinOc(a));

/** El badge de una compra sin OC emitida del bloque: «Sin OC emitida · por aprobar»; sin etapa conocida, «Sin OC emitida». */
export const textoBadgeSinOc = (etapa: EtapaCompra | null): string => (etapa ? `${TEXTO_INSIGNIA_SIN_OC} · ${ETAPA_SIN_OC_EN_TEXTO[etapa]}` : TEXTO_INSIGNIA_SIN_OC);

/** «400 u» y, con algo sin OC emitida, «(de ellas 100 sin OC emitida)» o «(todas sin OC emitida)». */
export function textoTotalConSinOc(total: number, posibles: number): string {
  if (posibles <= 0) return `${unidades(total)} u`;
  return `${unidades(total)} u (${posibles >= total ? "todas" : `de ellas ${unidades(posibles)}`} sin OC emitida)`;
}

/**
 * Lo que falta ingresar agrupado por paquete («Sin paquete» primero, después los paquetes en su orden) y dentro por OC; en cada OC, una fila
 * por línea y mes (GML, marca o agrupación, unidades pendientes y mes de ingreso = el del paquete con ingreso propio o el del embarque).
 * 08o: también las compras sin OC emitida (después de las firmes), marcadas con su etapa (de `ingreso.compras_sin_oc`), y el paquete dice
 * cuánto es sin OC emitida.
 */
export function porIngresarDetalle(e: Pick<EmbarqueDetalleApi, "asignaciones" | "paquetes" | "periodo_llegada"> & { ingreso?: Pick<IngresoEmbarqueApi, "compras_sin_oc"> }): PaquetePorIngresar[] {
  const etapas = new Map((e.ingreso?.compras_sin_oc ?? []).map((c) => [c.numero, c.etapa]));
  const mesPaquete = new Map(e.paquetes.map((p) => [p.id, (p.periodo_ingreso ?? e.periodo_llegada).slice(0, 7)]));
  const grupos = new Map<string, PaquetePorIngresar>();
  const orden = ["", ...e.paquetes.map((p) => p.id)];
  const titulo = (id: string) => {
    if (id === "") return "Sin paquete";
    const p = e.paquetes.find((x) => x.id === id);
    return p ? `Paquete ${p.codigo} · ${p.nombre}` : "Paquete";
  };
  for (const a of e.asignaciones) {
    if (!sumaPorIngresar(a)) continue;
    const idPaquete = a.paquete_id ?? "";
    const mes = (a.paquete_id ? mesPaquete.get(a.paquete_id) : undefined) ?? e.periodo_llegada.slice(0, 7);
    let g = grupos.get(idPaquete);
    if (!g) {
      g = { clave: idPaquete || "sin-paquete", titulo: titulo(idPaquete), unidades: 0, posibles: 0, ocs: [] };
      grupos.set(idPaquete, g);
    }
    const sinOc = esSinOc(a);
    const oc = sinOc ? `${a.compra.numero}${a.compra.numero_oc ? ` (OC ${a.compra.numero_oc})` : ""}` : (a.compra.numero_oc ?? a.compra.numero);
    let o = g.ocs.find((x) => x.clave === a.compra.id);
    if (!o) {
      o = { clave: a.compra.id, oc, proveedor: a.compra.proveedor.nombre, unidades: 0, sinOc: sinOc ? { etapa: etapas.get(a.compra.numero) ?? null } : null, filas: [] };
      g.ocs.push(o);
    }
    const claveFila = `${a.linea.id}|${mes}`;
    const fila = o.filas.find((f) => f.clave === claveFila);
    if (fila) fila.unidades += a.pendiente;
    else o.filas.push({ clave: claveFila, gml: a.linea.gml ?? (a.linea.tipo === "especifica" ? "—" : "Lote al barrer"), marca: a.linea.agrupacion_marca ?? a.linea.marca ?? "Sin marca", unidades: a.pendiente, mes });
    o.unidades += a.pendiente;
    g.unidades += a.pendiente;
    if (sinOc) g.posibles += a.pendiente;
  }
  const comparar = (x: string, y: string) => x.localeCompare(y, "es", { numeric: true });
  return orden
    .map((id) => grupos.get(id))
    .filter((g): g is PaquetePorIngresar => g !== undefined)
    .map((g) => ({ ...g, ocs: [...g.ocs].sort((x, y) => Number(x.sinOc !== null) - Number(y.sinOc !== null) || comparar(x.oc, y.oc)).map((o) => ({ ...o, filas: [...o.filas].sort((x, y) => comparar(x.mes, y.mes) || comparar(x.gml, y.gml)) })) }));
}

