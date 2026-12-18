import { moverOcSchemaPara, partirSchema } from "@/lib/compras/agrupadores/esquemas";
import { MAX_NOMBRE_AGRUPADOR } from "@/lib/compras/agrupadores/tipos";
import {
  ETIQUETA_AVISO_AGRUPADOR,
  ETIQUETA_TIPO_EMBARQUE,
  type AsignableApi,
  type AsignacionApi,
  type AvisoDetalleApi,
  type CausaFecha,
  type EfectoTarjetaApi,
  type EmbarqueApi,
  type EmbarqueDetalleApi,
  type EmbarqueNuevoCuerpo,
  type MoverOcCuerpo,
  type OpcionEmbarqueApi,
  type OpcionPaqueteApi,
  type OpcionViajeApi,
  type PartirCuerpo,
  type PlanMovimientoApi,
  type RespuestaPartirApi,
  type UbicacionMovimientoApi,
  type VistaMoverOcApi,
  type VistaPartirApi,
} from "@/lib/compras/agrupadores/tipos-api";
import { fechaPantalla, plural } from "@/lib/formato";
import { mesLargo, unidades } from "../formato";
import { textoAvisoDetalle, textoLinea } from "./vista-agrupadores";
import { pisoDelEmbarque } from "./vista-barrer";

/**
 * Lógica de pantalla de «Mover OC a otro embarque» y «Partir ingreso» (ficha 08m §4). Pura y sin React: qué embarques ofrecen el botón, las
 * OCs del embarque agrupadas, los destinos ordenados y filtrados en el navegador, las unidades por línea que se parten, los cuerpos que se
 * mandan y los textos de la vista previa y del éxito. Las compras se nombran como `rotuloOc` del servidor: «OC 4501», o el número interno
 * («C-000204») si no tienen OC.
 */

// ─── Quién y cuándo ───

/** «OC 4501», o «C-000204» si la compra no tiene número de OC (la misma regla que `rotuloOc` del servidor; M-11). */
export const rotuloCompra = (c: { numero: string; numero_oc?: string | null }): string => (c.numero_oc ? `OC ${c.numero_oc}` : c.numero);

/** «de la OC 4501» o «de la compra C-000204». */
const deLaCompra = (c: { numero: string; numero_oc?: string | null }): string => (c.numero_oc ? `de la OC ${c.numero_oc}` : `de la compra ${c.numero}`);

/**
 * ¿Se ofrece «Mover o partir…»? (§4.1): el embarque tiene algo por ingresar o en borrador y su estado lo permite (planificado, en tránsito o,
 * solo para mover, recibido). Nunca en un cancelado.
 */
export function puedeMoverOPartir(e: Pick<EmbarqueApi, "estado" | "ingreso">): boolean {
  if (e.estado !== "planificado" && e.estado !== "en_transito" && e.estado !== "recibido") return false;
  return e.ingreso.por_ingresar + e.ingreso.borrador > 0;
}

/** Partir solo desde un embarque en curso (R-8); uno recibido solo mueve sus OCs. */
export const puedePartir = (e: Pick<EmbarqueApi, "estado">): boolean => e.estado === "planificado" || e.estado === "en_transito";

export const RAZON_NO_PARTIR = "El embarque ya está recibido: solo se pueden mover sus OCs.";

// ─── Las OCs del embarque ───

export type OcDelEmbarque = {
  compra_id: string;
  rotulo: string;
  numero: string;
  numero_oc: string | null;
  proveedor: string;
  /** Compra en borrador: no cuenta en «Por ingresar», pero se mueve igual. */
  borrador: boolean;
  lineas: number;
  porIngresar: number;
  ingresado: number;
  /** Algo de lo ingresado sale del FIFO (recepciones heredadas): se rotula «est.». */
  ingresadoEstimado: boolean;
  meses: string[];
  /** Códigos de los paquetes donde está; «Sin paquete» para lo que no está en ninguno. */
  paquetes: string[];
  /** Sus asignaciones activas (no históricas) en el embarque. */
  asignaciones: AsignacionApi[];
};

const ordenTexto = (a: string, b: string) => a.localeCompare(b, "es");

/**
 * Las OCs con mercadería activa en el embarque, una por compra (en cualquier paquete o sin paquete), ordenadas por su rótulo. Las históricas
 * (compra recibida o cancelada) no salen: no se mueven (§4.3).
 */
export function ocsDelEmbarque(e: Pick<EmbarqueDetalleApi, "asignaciones" | "paquetes">): OcDelEmbarque[] {
  const codigoPaquete = new Map(e.paquetes.map((p) => [p.id, p.codigo]));
  const grupos = new Map<string, AsignacionApi[]>();
  for (const a of e.asignaciones) {
    if (a.historica) continue;
    const g = grupos.get(a.compra.id);
    if (g) g.push(a);
    else grupos.set(a.compra.id, [a]);
  }
  const ocs: OcDelEmbarque[] = [];
  for (const [compraId, asignaciones] of grupos) {
    const c = asignaciones[0].compra;
    const paquetes = new Set(asignaciones.map((a) => (a.paquete_id === null ? "Sin paquete" : (codigoPaquete.get(a.paquete_id) ?? "Sin paquete"))));
    ocs.push({
      compra_id: compraId,
      rotulo: rotuloCompra(c),
      numero: c.numero,
      numero_oc: c.numero_oc ?? null,
      proveedor: c.proveedor.nombre,
      borrador: c.estado === "borrador",
      lineas: new Set(asignaciones.map((a) => a.linea.id)).size,
      porIngresar: asignaciones.reduce((t, a) => t + a.pendiente, 0),
      ingresado: asignaciones.reduce((t, a) => t + a.recibidas, 0),
      ingresadoEstimado: asignaciones.some((a) => a.recibidas > 0 && a.recibidas_estimadas),
      meses: [...new Set(asignaciones.map((a) => a.periodo))].sort(),
      paquetes: [...paquetes].sort((a, b) => (a === "Sin paquete" ? 1 : b === "Sin paquete" ? -1 : ordenTexto(a, b))),
      asignaciones,
    });
  }
  return ocs.sort((a, b) => ordenTexto(a.rotulo, b.rotulo) || ordenTexto(a.compra_id, b.compra_id));
}

/** «ene-2027» o «ene-2027 y feb-2027». */
export function textoMeses(meses: readonly string[]): string {
  const l = [...new Set(meses)].sort().map(mesLargo);
  return l.length <= 1 ? (l[0] ?? "—") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`;
}

/** Las compras (sin repetir) de unas asignaciones: lo que «Mover OC…» trae elegido desde la selección de la tabla (§4.2). */
export const comprasDe = (asignaciones: readonly Pick<AsignacionApi, "compra">[]): string[] => [...new Set(asignaciones.map((a) => a.compra.id))];

// ─── Mover OC ───

/** «2 OCs · 1,800 u por ingresar» (lo marcado en el diálogo). */
export function textoTotalMover(ocs: readonly OcDelEmbarque[], elegidas: ReadonlySet<string>): string {
  const marcadas = ocs.filter((o) => elegidas.has(o.compra_id));
  return `${plural(marcadas.length, "OC", "OCs")} · ${unidades(marcadas.reduce((t, o) => t + o.porIngresar, 0))} u por ingresar`;
}

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** «Embarque 270201 · Contenedor Sur · entra feb-2027 · Importación · Viaje 260901 (cerrado) · California». */
export function etiquetaDestino(e: OpcionEmbarqueApi, viajes: readonly OpcionViajeApi[]): string {
  const v = e.viaje_id ? viajes.find((x) => x.id === e.viaje_id) : undefined;
  const partes = [`Embarque ${e.codigo}`, e.nombre, `entra ${mesLargo(e.periodo_llegada)}`, ETIQUETA_TIPO_EMBARQUE[e.tipo]];
  if (v) partes.push(`Viaje ${v.codigo}${v.estado === "cerrado" ? " (cerrado)" : ""}`);
  if (e.origen) partes.push(e.origen);
  return partes.join(" · ");
}

/**
 * Embarques a los que se puede mover (§4.3, R-7): planificados o en tránsito y distintos del origen, filtrados en el navegador por código,
 * nombre, origen, viaje y mes (la API no busca), y ordenados por mes de ingreso ascendente (la API los da al revés).
 */
export function destinosMover(embarques: readonly OpcionEmbarqueApi[], viajes: readonly OpcionViajeApi[], origenId: string, texto: string): OpcionEmbarqueApi[] {
  const q = normalizar(texto.trim());
  return embarques
    .filter((e) => e.id !== origenId && (e.estado === "planificado" || e.estado === "en_transito"))
    .filter((e) => q === "" || normalizar(etiquetaDestino(e, viajes)).includes(q))
    .sort((a, b) => ordenTexto(a.periodo_llegada, b.periodo_llegada) || ordenTexto(a.codigo, b.codigo));
}

/** Los paquetes abiertos del destino, con su mes: el ingreso propio o, si es nulo, el del embarque (M-5). */
export function paquetesDestino(paquetes: readonly OpcionPaqueteApi[], destino: Pick<OpcionEmbarqueApi, "id" | "periodo_llegada"> | null): { id: string; etiqueta: string }[] {
  if (destino === null) return [];
  return paquetes
    .filter((p) => p.estado === "abierto" && p.embarque_id === destino.id)
    .map((p) => ({ id: p.id, etiqueta: `Paquete ${p.codigo} · ${p.nombre} · entra ${mesLargo(p.periodo_ingreso ?? destino.periodo_llegada)}` }));
}

/**
 * El cuerpo de «Mover OC» o, mientras falta algo, la pista de qué falta (§4.3: «Elige al menos una OC», «Elige el embarque de destino»,
 * «Elige la causa», «Escribe el motivo»). Solo se mandan las OCs con algo por ingresar. Lo valida además el esquema del contrato.
 */
export function cuerpoMoverOc(a: {
  origen: Pick<EmbarqueDetalleApi, "id" | "revision">;
  ocs: readonly OcDelEmbarque[];
  elegidas: ReadonlySet<string>;
  destino: Pick<OpcionEmbarqueApi, "id" | "revision"> | null;
  paqueteId: string;
  causa: CausaFecha | "";
  motivo: string;
}): { cuerpo: MoverOcCuerpo | null; pista?: string } {
  const compras = a.ocs.filter((o) => a.elegidas.has(o.compra_id) && o.porIngresar > 0).map((o) => o.compra_id);
  if (compras.length === 0) return { cuerpo: null, pista: "Elige al menos una OC." };
  if (a.destino === null) return { cuerpo: null, pista: "Elige el embarque de destino." };
  if (a.causa === "") return { cuerpo: null, pista: "Elige la causa." };
  if (a.motivo.trim() === "") return { cuerpo: null, pista: "Escribe el motivo." };
  const cuerpo: MoverOcCuerpo = {
    revision: a.origen.revision,
    compras,
    embarque_destino_id: a.destino.id,
    revision_destino: a.destino.revision,
    paquete_destino_id: a.paqueteId || null,
    causa: a.causa,
    motivo: a.motivo.trim(),
  };
  const v = moverOcSchemaPara(a.origen.id).safeParse(cuerpo);
  if (!v.success) return { cuerpo: null, pista: v.error.issues[0]?.message ?? "Revisa los datos." };
  return { cuerpo };
}

// ─── Partir: qué se parte ───

export type LineaPartir = { asignacion: AsignacionApi; texto: string; paquete: string | null; mes: string; pendiente: number; borrador: boolean };
export type OcPartir = { compra_id: string; rotulo: string; numero: string; numero_oc: string | null; proveedor: string; borrador: boolean; porIngresar: number; meses: string[]; lineas: LineaPartir[] };

/** Las OCs con algo por ingresar y, dentro, sus líneas con pendiente (cada asignación es una línea: en el mismo paquete y mes). */
export function ocsParaPartir(e: Pick<EmbarqueDetalleApi, "asignaciones" | "paquetes">): OcPartir[] {
  const codigoPaquete = new Map(e.paquetes.map((p) => [p.id, p.codigo]));
  return ocsDelEmbarque(e)
    .map((o) => {
      const lineas = o.asignaciones
        .filter((a) => a.pendiente > 0)
        .map((a) => ({ asignacion: a, texto: textoLinea(a.linea), paquete: a.paquete_id === null ? null : (codigoPaquete.get(a.paquete_id) ?? null), mes: a.periodo, pendiente: a.pendiente, borrador: o.borrador }));
      return { compra_id: o.compra_id, rotulo: o.rotulo, numero: o.numero, numero_oc: o.numero_oc, proveedor: o.proveedor, borrador: o.borrador, porIngresar: o.porIngresar, meses: [...new Set(lineas.map((l) => l.mes))].sort(), lineas };
    })
    .filter((o) => o.lineas.length > 0);
}

/** Lo escrito en «Unidades a partir»: vacío = 0; un entero ≥ 0; si no, `null` (inválido). */
export function leerUnidadesPartir(texto: string | undefined): number | null {
  const t = (texto ?? "").trim();
  if (t === "") return 0;
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** «toda» = cada línea con todo su pendiente («Toda la OC»); «nada» = ninguna; «parte» = cualquier otra cosa («En parte»). */
export type EstadoOcPartir = "toda" | "parte" | "nada";

export function estadoOcPartir(oc: Pick<OcPartir, "lineas">, escritas: Readonly<Record<string, string>>): EstadoOcPartir {
  const valores = oc.lineas.map((l) => leerUnidadesPartir(escritas[l.asignacion.id]));
  if (valores.every((v, i) => v === oc.lineas[i].pendiente)) return "toda";
  if (valores.every((v) => v === 0)) return "nada";
  return "parte";
}

/** Marca «Toda la OC» (cada línea con su pendiente) o la desmarca (todas en blanco). */
export function marcarOcPartir(oc: Pick<OcPartir, "lineas">, escritas: Readonly<Record<string, string>>, marcar: boolean): Record<string, string> {
  const n = { ...escritas };
  for (const l of oc.lineas) {
    if (marcar) n[l.asignacion.id] = String(l.pendiente);
    else delete n[l.asignacion.id];
  }
  return n;
}

export type ResumenPartir = {
  items: { asignacion_id: string; unidades: number }[];
  /** El primer problema de lo escrito («La línea DENIM · ALFA de la OC 4501 tiene 400 u por ingresar.»), o `null`. */
  error: string | null;
  /** La asignación del error, para llevarle el foco. */
  errorEn: string | null;
  total: number;
  ocs: number;
  /** Lo que queda por ingresar en el embarque (de las líneas que se ofrecen) y en qué meses. */
  quedan: number;
  mesesQuedan: string[];
};

/** Las unidades a partir por asignación (solo las > 0), con el primer error de lo escrito y lo que queda en el origen. */
export function resumenPartir(ocs: readonly OcPartir[], escritas: Readonly<Record<string, string>>): ResumenPartir {
  const items: ResumenPartir["items"] = [];
  let error: string | null = null;
  let errorEn: string | null = null;
  const comprasPartidas = new Set<string>();
  const mesesQuedan = new Set<string>();
  let quedan = 0;
  for (const oc of ocs) {
    for (const l of oc.lineas) {
      const v = leerUnidadesPartir(escritas[l.asignacion.id]);
      if (v === null) {
        if (error === null) {
          error = `Escribe un número entero en la línea ${l.texto} ${deLaCompra(oc)}.`;
          errorEn = l.asignacion.id;
        }
        continue;
      }
      if (v > l.pendiente) {
        if (error === null) {
          error = `La línea ${l.texto} ${deLaCompra(oc)} tiene ${unidades(l.pendiente)} u por ingresar.`;
          errorEn = l.asignacion.id;
        }
        continue;
      }
      if (v > 0) {
        items.push({ asignacion_id: l.asignacion.id, unidades: v });
        comprasPartidas.add(oc.compra_id);
      }
      const resto = l.pendiente - v;
      if (resto > 0) {
        quedan += resto;
        mesesQuedan.add(l.mes);
      }
    }
  }
  return { items, error, errorEn, total: items.reduce((t, i) => t + i.unidades, 0), ocs: comprasPartidas.size, quedan, mesesQuedan: [...mesesQuedan].sort() };
}

/**
 * A dónde llevar el foco cuando la persona pulsa con un error en las unidades (`errorEn`): la OC que hay que desplegar y si el buscador oculta
 * esa línea (entonces se vacía). `null` si no hay error de línea.
 */
export function focoDelErrorPartir(ocs: readonly OcPartir[], errorEn: string | null, busqueda: string): { compra_id: string; asignacion_id: string; limpiarBusqueda: boolean } | null {
  if (errorEn === null) return null;
  const oc = ocs.find((o) => o.lineas.some((l) => l.asignacion.id === errorEn));
  if (!oc) return null;
  const visible = filtrarPartir(ocs, busqueda).some((o) => o.lineas.some((l) => l.asignacion.id === errorEn));
  return { compra_id: oc.compra_id, asignacion_id: errorEn, limpiarBusqueda: !visible };
}

/** El total fijo al pie: «Partes 650 u de 2 OCs; quedan 1,150 u en ene-2027». */
export function textoTotalPartir(r: Pick<ResumenPartir, "total" | "ocs" | "quedan" | "mesesQuedan">): string {
  if (r.total === 0) return "Todavía no eliges qué partir: marca «Toda la OC» o usa «Elegir líneas…».";
  const quedan = r.quedan > 0 ? `quedan ${unidades(r.quedan)} u en ${textoMeses(r.mesesQuedan)}` : "no queda nada por ingresar aquí";
  return `Partes ${unidades(r.total)} u de ${plural(r.ocs, "OC", "OCs")}; ${quedan}`;
}

/**
 * El buscador de Partir (§4.4): por GML, marca o agrupación. Devuelve las OCs con alguna línea que coincide y, de cada una, solo esas líneas
 * (la pantalla las despliega). Sin texto, todo tal cual.
 */
export function filtrarPartir(ocs: readonly OcPartir[], texto: string): OcPartir[] {
  const q = normalizar(texto.trim());
  if (q === "") return [...ocs];
  return ocs
    .map((o) => ({ ...o, lineas: o.lineas.filter((l) => [l.asignacion.linea.gml, l.asignacion.linea.marca, l.asignacion.linea.agrupacion_marca].some((x) => x !== null && normalizar(x).includes(q))) }))
    .filter((o) => o.lineas.length > 0);
}

/**
 * `k'` para Partir: el que trae el detalle del embarque (`GET …/embarques/[id]`) y, si no viene (un servidor de antes), el de la lista de
 * tarjetas. Con `?embarque=` la lista no se lee: sin el del detalle, el aviso «Elige un mes posterior a …» solo salía desde la tarjeta.
 */
export function kPrimaParaPartir(detalle: { k_prima?: string | null } | null | undefined, lista: { k_prima?: string | null } | null | undefined): string | null {
  return detalle?.k_prima ?? lista?.k_prima ?? null;
}

// ─── Partir: el agrupador nuevo ───

/** «Tanda 2», con el número que sigue a los paquetes del embarque (lo que no está en ningún paquete es la primera tanda). */
export const nombreTandaPropuesto = (paquetes: readonly { estado: string }[]): string => `Tanda ${Math.max(2, paquetes.filter((p) => p.estado !== "cancelado").length + 1)}`;

/** «Contenedor Norte · parte 2», recortado al largo del nombre. */
export const nombreParteDos = (nombre: string): string => `${nombre} · parte 2`.slice(0, MAX_NOMBRE_AGRUPADOR);

/** El responsable propio del origen, solo si sigue siendo asignable (M-8); si no, vacío («hereda»). */
export function responsablePropuesto(e: Pick<EmbarqueApi, "responsable_efectivo">, asignables: readonly AsignableApi[]): string {
  const r = e.responsable_efectivo;
  return r && r.origen === "propio" && asignables.some((a) => a.perfil_id === r.perfil_id) ? r.perfil_id : "";
}

export type FormPaqueteNuevo = { nombre: string; fecha: string; responsable: string; nota: string };
export type FormEmbarqueNuevo = {
  codigo: string;
  nombre: string;
  llegada: string;
  ingreso: string;
  zarpe: string;
  arribo: string;
  inicioFecha: string;
  inicioHora: string;
  origen: string;
  puerto: string;
  referencia: string;
  responsable: string;
  nota: string;
};

export const formPaqueteInicial = (e: Pick<EmbarqueDetalleApi, "paquetes">): FormPaqueteNuevo => ({ nombre: nombreTandaPropuesto(e.paquetes), fecha: "", responsable: "", nota: "" });

/** Propone del origen el nombre, el Zarpe, el Arribo (no en un local), el Ingreso CD, el origen, el puerto y el responsable asignable (decisión 530). */
export function formEmbarqueInicial(e: EmbarqueApi, asignables: readonly AsignableApi[]): FormEmbarqueNuevo {
  return {
    codigo: "",
    nombre: nombreParteDos(e.nombre),
    llegada: e.fecha_llegada_estimada,
    ingreso: "",
    zarpe: e.fecha_salida_estimada ?? "",
    arribo: e.tipo === "local" ? "" : (e.fecha_puerto_estimada ?? ""),
    inicioFecha: "",
    inicioHora: "",
    origen: e.origen ?? "",
    puerto: e.puerto_embarque ?? "",
    referencia: "",
    responsable: responsablePropuesto(e, asignables),
    nota: "",
  };
}

/** «Importación · Viaje 261001 · Feria Sur · oct-2026» o «Importación · sin viaje»: lo que hereda el embarque nuevo, de solo lectura. */
export const textoTipoYViaje = (e: Pick<EmbarqueApi, "tipo" | "viaje">): string => `${ETIQUETA_TIPO_EMBARQUE[e.tipo]} · ${e.viaje ? `Viaje ${e.viaje.codigo} · ${e.viaje.nombre}` : "sin viaje"}`;

const mesDe = (fecha: string) => fecha.slice(0, 7);

export type ModoPartirPantalla = "" | "paquete" | "embarque";

/**
 * El cuerpo de «Partir ingreso» o la pista de qué falta, en el orden de §4.4: cómo partir, las unidades, las fechas del agrupador nuevo, el
 * mes ya cargado (`k'`), la causa y el motivo. `errores`: los problemas de un valor escrito (no los que faltan), por campo, para pintarlos en
 * rojo junto al campo. Lo valida además el esquema del contrato.
 */
export function cuerpoPartir(a: {
  embarque: Pick<EmbarqueDetalleApi, "revision" | "fecha_llegada_real" | "fecha_llegada_estimada">;
  modo: ModoPartirPantalla;
  resumen: Pick<ResumenPartir, "items" | "error">;
  paquete: FormPaqueteNuevo;
  nuevo: FormEmbarqueNuevo;
  causa: CausaFecha | "";
  motivo: string;
  kPrima: string | null;
}): { cuerpo: PartirCuerpo | null; pista?: string; errores: Record<string, string> } {
  const errores: Record<string, string> = {};
  const cargado = (fecha: string) => (a.kPrima !== null && fecha !== "" && mesDe(fecha) <= a.kPrima ? `Elige un mes posterior a ${mesLargo(a.kPrima)}: ese ya está cargado.` : null);
  if (a.modo === "paquete") {
    const piso = pisoDelEmbarque(a.embarque);
    const efectiva = a.paquete.fecha !== "" && a.paquete.fecha < piso ? piso : a.paquete.fecha;
    const k = cargado(efectiva);
    if (k) errores.fecha = k;
  } else if (a.modo === "embarque") {
    const n = a.nuevo;
    if (n.zarpe !== "" && n.llegada !== "" && n.zarpe > n.llegada) errores.zarpe = "El zarpe no puede ser posterior al ingreso al CD.";
    if (n.inicioHora !== "" && n.inicioFecha === "") errores.inicioFecha = "Pon la fecha del inicio operativo antes que la hora.";
    const k = cargado(n.ingreso || n.llegada);
    if (k) errores[n.ingreso ? "ingreso" : "llegada"] = k;
  }
  const falta = (pista: string) => ({ cuerpo: null, pista, errores });
  if (a.modo === "") return falta("Elige cómo partir.");
  if (a.resumen.error) return falta(a.resumen.error);
  if (a.resumen.items.length === 0) return falta("Indica cuántas unidades partir.");
  if (a.modo === "paquete") {
    if (a.paquete.nombre.trim() === "") return falta("Escribe el nombre del paquete nuevo.");
    if (a.paquete.fecha === "") return falta("Indica la fecha de ingreso al stock.");
    if (errores.fecha) return falta(errores.fecha);
  } else {
    if (a.nuevo.nombre.trim() === "") return falta("Escribe el nombre del embarque nuevo.");
    if (a.nuevo.llegada === "") return falta("Indica la fecha de ingreso al CD.");
    const primero = errores.zarpe ?? errores.inicioFecha ?? errores.ingreso ?? errores.llegada;
    if (primero) return falta(primero);
  }
  if (a.causa === "") return falta("Elige la causa.");
  if (a.motivo.trim() === "") return falta("Escribe el motivo.");

  const base = { revision: a.embarque.revision, items: a.resumen.items, causa: a.causa, motivo: a.motivo.trim() };
  let cuerpo: PartirCuerpo;
  if (a.modo === "paquete") {
    const p = a.paquete;
    cuerpo = { ...base, modo: "paquete", paquete: { nombre: p.nombre.trim(), responsable_id: p.responsable || null, nota: p.nota.trim() || null, fecha_ingreso_stock: p.fecha } };
  } else {
    const n = a.nuevo;
    const embarque: EmbarqueNuevoCuerpo = {
      nombre: n.nombre.trim(),
      responsable_id: n.responsable || null,
      referencia_logistica: n.referencia.trim() || null,
      puerto_embarque: n.puerto.trim() || null,
      origen: n.origen.trim() || null,
      nota: n.nota.trim() || null,
      fecha_salida_estimada: n.zarpe || null,
      fecha_puerto_estimada: n.arribo || null,
      fecha_llegada_estimada: n.llegada,
      fecha_inicio_operativo_estimada: n.inicioFecha || null,
      hora_inicio_operativo: n.inicioFecha && n.inicioHora ? n.inicioHora : null,
      fecha_ingreso_estimada: n.ingreso || null,
    };
    // Vacío = el servidor numera al aplicar (y la vista previa dice «se numera al aplicar»).
    if (n.codigo.trim() !== "") embarque.codigo = n.codigo.trim().toUpperCase();
    cuerpo = { ...base, modo: "embarque", embarque };
  }
  const v = partirSchema.safeParse(cuerpo);
  if (!v.success) return falta(v.error.issues[0]?.message ?? "Revisa los datos.");
  return { cuerpo, errores };
}

// ─── Vista previa y éxito ───

export const TEXTO_SE_NUMERA = "se numera al aplicar";

/** El código del agrupador nuevo, o «se numera al aplicar» si todavía no tiene (el servidor lo numera al crear). */
export const codigoONumera = (codigo: string | null): string => codigo ?? TEXTO_SE_NUMERA;

/**
 * El plan con el agrupador nuevo nombrado para la pantalla: mientras no se aplica, el servidor lo llama como el código pedido o `nuevo`
 * (§13.2, desvío 6); sin código, aquí dice «nuevo (se numera al aplicar)».
 */
export function planParaPantalla<P extends Pick<PlanMovimientoApi, "movimientos">>(plan: P, codigoNuevo: string | null): P {
  if (codigoNuevo !== null) return plan;
  const nombre = `nuevo (${TEXTO_SE_NUMERA})`;
  const u = (x: UbicacionMovimientoApi): UbicacionMovimientoApi => ({
    ...x,
    embarque: x.embarque && x.embarque.codigo === "nuevo" ? { ...x.embarque, codigo: nombre } : x.embarque,
    paquete: x.paquete && x.paquete.codigo === "nuevo" ? { ...x.paquete, codigo: nombre } : x.paquete,
  });
  return { ...plan, movimientos: plan.movimientos.map((m) => ({ ...m, de: u(m.de), a: u(m.a) })) };
}

/**
 * «270101: por ingresar 1,800 → 200 u · 270201: 300 → 1,900 u»; el embarque nuevo sin código, «Embarque nuevo (se numera al aplicar)». 08o
 * (§4.3): «por ingresar» es firme + sin OC emitida y, si algo lo es antes o después, «261101: por ingresar 400 → 300 u (de ellas 100 → 0
 * sin OC emitida)». Mover una compra sin OC emitida ya no se ve como «0 → 0».
 */
export function textoEfecto(efecto: readonly EfectoTarjetaApi[]): string {
  return efecto
    .map((e, i) => {
      const antes = e.posibles_antes ?? 0;
      const despues = e.posibles_despues ?? 0;
      const sinOc = antes > 0 || despues > 0 ? ` (de ellas ${unidades(antes)} → ${unidades(despues)} sin OC emitida)` : "";
      return `${e.codigo ?? `Embarque nuevo (${TEXTO_SE_NUMERA})`}: ${i === 0 ? "por ingresar " : ""}${unidades(e.por_ingresar_antes + antes)} → ${unidades(e.por_ingresar_despues + despues)} u${sinOc}`;
    })
    .join(" · ");
}

/** Los meses de origen de una vista previa, sin repetir. */
const mesesAntes = (v: { ocs: readonly { meses_antes: readonly string[] }[] }) => [...new Set(v.ocs.flatMap((o) => o.meses_antes))];

/** «de ene-2027 a feb-2027», o «sin cambiar de mes (feb-2027)» si lo movido ya estaba en el mes de destino. */
function deA(antes: readonly string[], despues: string): string {
  return antes.length > 0 && antes.every((m) => m === despues) ? `sin cambiar de mes (${mesLargo(despues)})` : `de ${textoMeses(antes)} a ${mesLargo(despues)}`;
}

const ocsQueMueven = (v: { ocs: readonly { unidades_mueven: number }[] }) => v.ocs.filter((o) => o.unidades_mueven > 0).length;

/** «Pasan 1,600 u de 1 OC (2 líneas) de ene-2027 a feb-2027 al embarque 270201». */
export function titularMover(v: VistaMoverOcApi): string {
  const destino = `al embarque ${v.destino.codigo}${v.destino.paquete ? `, paquete ${v.destino.paquete}` : ""}`;
  return `Pasan ${unidades(v.unidades_movidas)} u de ${plural(ocsQueMueven(v), "OC", "OCs")} (${plural(v.lineas, "línea", "líneas")}) ${deA(mesesAntes(v), v.destino.mes)} ${destino}`;
}

/**
 * «Paquete nuevo «Tanda 2» (se numera al aplicar) · entra el 10-mar-27 (mar-2027): 650 u de 2 OCs pasan de ene-2027 a mar-2027; quedan
 * 1,150 u en ene-2027», o «Embarque nuevo (se numera al aplicar) «Contenedor Norte · parte 2» · Ingreso CD 05-feb-27 · entra feb-2027: …».
 */
export function titularPartir(v: VistaPartirApi, quedan: Pick<ResumenPartir, "quedan" | "mesesQuedan">): string {
  const n = v.nuevo;
  const cuanto = `${unidades(v.unidades_movidas)} u de ${plural(ocsQueMueven(v), "OC", "OCs")} pasan ${deA(mesesAntes(v), n.mes)}`;
  const resto = quedan.quedan > 0 ? `; quedan ${unidades(quedan.quedan)} u en ${textoMeses(quedan.mesesQuedan)}` : "; no queda nada por ingresar en el origen";
  if (n.tipo === "paquete") return `Paquete nuevo «${n.nombre}» (${codigoONumera(n.codigo)}) · entra el ${fechaPantalla(n.fecha_ingreso)} (${mesLargo(n.mes)}): ${cuanto}${resto}`;
  return `Embarque nuevo (${codigoONumera(n.codigo)}) «${n.nombre}» · Ingreso CD ${fechaPantalla(n.ingreso_cd ?? n.fecha_ingreso)} · entra ${mesLargo(n.mes)}: ${cuanto}${resto}`;
}

/**
 * El texto de `origen_sin_pendiente` según quien mira (decisión 538): el del servidor si viene y, si no, el que corresponde a `puede_cancelar`
 * (admin, planner y gerente de compras «cancélalo»; el comprador «pídele al planner que lo cancele»).
 */
export function textoOrigenSinPendiente(a: AvisoDetalleApi, codigo: string): string {
  if (a.detalle && a.detalle.trim() !== "") return a.detalle;
  return a.puede_cancelar
    ? `${codigo} queda sin nada por ingresar: ciérralo en Por cerrar o cancélalo si ya no existe.`
    : `${codigo} queda sin nada por ingresar: ciérralo en Por cerrar o, si ya no existe, pídele al planner que lo cancele.`;
}

/** Los avisos que se destacan arriba (partir todo, origen vacío) y el resto, cada uno en su línea. */
export function avisosParaPantalla(avisos: readonly AvisoDetalleApi[], codigoOrigen: string): { destacados: string[]; resto: string[] } {
  const destacados: string[] = [];
  const resto: string[] = [];
  for (const a of avisos) {
    if (a.aviso === "origen_sin_pendiente") destacados.push(textoOrigenSinPendiente(a, codigoOrigen));
    else if (a.aviso === "parte_todo") destacados.push(textoAvisoDetalle(a, ETIQUETA_AVISO_AGRUPADOR));
    else resto.push(textoAvisoDetalle(a, ETIQUETA_AVISO_AGRUPADOR));
  }
  return { destacados, resto };
}

/** «OC 4501 movida al embarque 270201.» / «C-000204 movida al embarque 270201.» / «2 OCs movidas al embarque 270201.» */
export function textoExitoMover(v: Pick<VistaMoverOcApi, "ocs" | "destino">): string {
  const movidas = v.ocs.filter((o) => o.unidades_mueven > 0);
  const destino = `al embarque ${v.destino.codigo}${v.destino.paquete ? `, paquete ${v.destino.paquete}` : ""}`;
  return movidas.length === 1 ? `${movidas[0].rotulo} movida ${destino}.` : `${plural(movidas.length, "OC", "OCs")} movidas ${destino}.`;
}

/** «Ingreso partido: 650 u al paquete 270102 «Tanda 2» (mar-2027).» / «Ingreso partido: 300 u al embarque nuevo 270202.» */
export function textoExitoPartir(r: Pick<RespuestaPartirApi, "creado">, v: Pick<VistaPartirApi, "nuevo" | "unidades_movidas">): string {
  const u = `${unidades(v.unidades_movidas)} u`;
  if (r.creado.tipo === "paquete") return `Ingreso partido: ${u} al paquete ${r.creado.codigo} «${v.nuevo.nombre}» (${mesLargo(v.nuevo.mes)}).`;
  return `Ingreso partido: ${u} al embarque nuevo ${r.creado.codigo}.`;
}
