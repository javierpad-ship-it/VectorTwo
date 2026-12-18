import type {
  BloqueoCierreApi,
  CausaFecha,
  CierrePaqueteApi,
  CerrarLlegadasCuerpo,
  CierreApi,
  EmbarqueVacioApi,
  GrupoCompraLlegadaApi,
  GrupoEmbarqueLlegadaApi,
  GrupoLlegadaApi,
  GrupoVistaCerrarApi,
  LlegadasApi,
  NoVencidoApi,
  PaqueteLlegadaApi,
  PlanFechasApi,
  ReprogramarLlegadaCuerpo,
  RespuestaReprogramarLlegadaApi,
  ResumenLlegadasApi,
  TotalesLlegadasApi,
  VencidoSinEmbarqueApi,
  VistaCerrarLlegadasApi,
  VistaReprogramarCompraApi,
} from "@/lib/compras/agrupadores/tipos-api";
import { ETIQUETA_ESTADO_EMBARQUE } from "@/lib/compras/agrupadores/tipos-api";
import { MAX_CIERRES_RECIENTES, MAX_GRUPOS_CIERRE, MAX_MOTIVO_CIERRE } from "@/lib/compras/agrupadores/tipos";
import type { EtapaCompra, Mes } from "@/lib/compras/tipos";
import { fechaPantalla, instantePantalla, plural } from "@/lib/formato";
import { mesLargo, sumarMes, unidades } from "../formato";
import { esMio, type FiltroLlegada } from "./vista-agrupadores";

/**
 * Lógica pura de «Por cerrar» y de la alerta al entrar (ficha 08e, §5): textos, filtros, selección, cuerpos de las peticiones y qué hacer
 * con cada error de la API. Sin React y sin I/O, para probarla y para que la usen los componentes. Los permisos de aquí solo ocultan
 * botones: la API decide (cerrar y deshacer con `requirePlanner`, reprogramar con `requireUser`).
 *
 * 08o (decisiones 561 a 563): lo vencido es lo firme (`vencido`, `unidades`) más lo sin OC emitida (`vencido_posibles`,
 * `unidades_posibles`). Las cifras dan el total y «de ellas N sin OC emitida». Lo sin OC emitida no se cierra: la API trae el bloqueo
 * `sin_oc_vencido` con su texto; se reprograma (todos los roles) y eso mueve sus posibles en el flujo.
 */

// ─── Lo sin OC emitida (08o) ───

/** «850 u» y, con algo sin OC emitida, «850 u (de ellas 300 sin OC emitida)» o «7,000 u sin OC emitida» si todo lo es. */
export function unidadesConSinOc(firme: number, posibles: number): string {
  const total = firme + posibles;
  if (posibles <= 0) return `${unidades(total)} u`;
  return firme > 0 ? `${unidades(total)} u (de ellas ${unidades(posibles)} sin OC emitida)` : `${unidades(total)} u sin OC emitida`;
}

/** El pie de una tarjeta de embarque: «Vencido: 400 u (de ellas 100 sin OC emitida)», «Vencido: 7,000 u sin OC emitida». */
export const textoVencido = (g: { vencido: number; vencido_posibles?: number }): string => `Vencido: ${unidadesConSinOc(g.vencido, g.vencido_posibles ?? 0)}`;

/** A dónde lleva «Revisar» de la alerta: la pestaña «Por cerrar» de Viajes y embarques. */
export const RUTA_POR_CERRAR = "/compras/agrupadores?pestana=por-cerrar";

const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"] as const;
const MES = /^(\d{4})-(0[1-9]|1[0-2])$/;
const FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** `2026-12` → «diciembre 2026» (la frase de la alerta). */
export function mesEnPalabras(mes: Mes): string {
  const m = MES.exec(mes);
  return m ? `${MESES_LARGOS[Number(m[2]) - 1]} ${m[1]}` : mes;
}

/** «oct-2026», «oct-2026 y nov-2026», «set-2026, oct-2026 y nov-2026» (únicos y en orden). */
export function listaMeses(meses: readonly Mes[]): string {
  const xs = [...new Set(meses)].sort().map(mesLargo);
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}

// ─── La alerta al entrar (§5.1) ───

/** La frase de Javier, literal (decisión 252). */
export const TITULO_ALERTA_LLEGADAS = "Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar.";

export type VistaAvisoLlegadas = { tipo: "nada" } | { tipo: "aviso"; titulo: string; detalle: string; enlace: string };

/** «2 embarques y 1 compra sin embarque». */
export function desgloseLlegadas(t: Pick<TotalesLlegadasApi, "embarques" | "compras">): string {
  const partes: string[] = [];
  if (t.embarques > 0) partes.push(plural(t.embarques, "embarque", "embarques"));
  if (t.compras > 0) partes.push(plural(t.compras, "compra sin embarque", "compras sin embarque"));
  return partes.join(" y ");
}

/**
 * «Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar. 3 llegadas con ingreso anterior a diciembre 2026 (2 embarques y
 * 1 compra sin embarque · 850 u). El stock está cargado hasta noviembre 2026: ciérralas si ya llegaron (no mueve stock) o reprográmalas si no.»
 * Nada con 0 llegadas, con `no_disponible` o sin resumen (la lectura falló): la alerta nunca rompe la pantalla que la aloja.
 */
export function vistaAvisoLlegadas(r: ResumenLlegadasApi | null | undefined): VistaAvisoLlegadas {
  if (!r || r.estado !== "ok" || !(r.llegadas > 0)) return { tipo: "nada" };
  const desglose = desgloseLlegadas(r);
  // 08o: «850 u, de ellas 300 sin OC emitida» (el total y lo sin OC emitida); «7,000 u sin OC emitida» si todo lo es.
  const posibles = r.unidades_posibles ?? 0;
  const total = r.unidades + posibles;
  const cifraUnidades = posibles <= 0 ? `${unidades(total)} u` : r.unidades > 0 ? `${unidades(total)} u, de ellas ${unidades(posibles)} sin OC emitida` : `${unidades(total)} u sin OC emitida`;
  const cifras = [desglose, cifraUnidades].filter((x) => x !== "").join(" · ");
  const una = r.llegadas === 1;
  // Todo sin OC emitida: no se cierra, solo se reprograma (decisión 563).
  const accion =
    r.unidades === 0 && posibles > 0
      ? `${una ? "reprográmala" : "reprográmalas"}: lo que no tiene la OC emitida no se cierra.`
      : una
        ? "ciérrala si ya llegó (no mueve stock) o reprográmala si no."
        : "ciérralas si ya llegaron (no mueve stock) o reprográmalas si no.";
  return {
    tipo: "aviso",
    titulo: TITULO_ALERTA_LLEGADAS,
    detalle: `${plural(r.llegadas, "llegada", "llegadas")} con ingreso anterior a ${mesEnPalabras(r.periodo_actual)} (${cifras}). El stock está cargado hasta ${mesEnPalabras(r.k_prima)}: ${accion}`,
    enlace: RUTA_POR_CERRAR,
  };
}

/** El conteo de la pestaña: las llegadas del resumen, o `null` si no se conoce (comprador, `no_disponible`, todavía cargando). */
export const conteoPorCerrar = (r: ResumenLlegadasApi | null | undefined): number | null => (r && r.estado === "ok" ? r.llegadas : null);

/**
 * El conteo de la pestaña para el comprador (el resumen es solo de admin y planner): el total de TODO «Por cerrar» que trae la lista
 * `GET /api/compras/llegadas` (`totales_todos.llegadas`, sin el filtro `?solo=mios`); `null` sin mes publicado o mientras carga.
 */
export const conteoPorCerrarDeLista = (l: LlegadasApi | null | undefined): number | null => (l && l.estado === "ok" ? l.totales_todos.llegadas : null);

// ─── Cabecera, filtros y totales de la pestaña (§5.2) ───

export const ETIQUETA_FILTRO_LLEGADA: Record<FiltroLlegada, string> = { todas: "Todas", embarques: "Embarques", compras: "Compras sin embarque" };

export function totalesDe(grupos: readonly GrupoLlegadaApi[]): TotalesLlegadasApi {
  const embarques = grupos.filter((g) => g.tipo === "embarque").length;
  const compras = grupos.length - embarques;
  // 08o: lo sin OC emitida va aparte (solo los embarques lo tienen; las compras sin embarque en borrador no entran en «Por cerrar», §7).
  return { llegadas: grupos.length, embarques, compras, unidades: grupos.reduce((t, g) => t + g.vencido, 0), unidades_posibles: grupos.reduce((t, g) => t + (g.tipo === "embarque" ? g.vencido_posibles : 0), 0) };
}

/**
 * «Stock cargado hasta nov-2026 · periodo actual dic-2026 · 3 llegadas · 850 u por cerrar o reprogramar. Todo esto el flujo lo sigue esperando
 * en dic-2026.» 08o: «3 llegadas · 850 u (de ellas 300 sin OC emitida)».
 */
export function cabeceraPorCerrar(kPrima: Mes, periodoActual: Mes, t: TotalesLlegadasApi): { stock: string; actual: string; cifra: string | null; espera: string | null } {
  return {
    stock: mesLargo(kPrima),
    actual: mesLargo(periodoActual),
    cifra: t.llegadas > 0 ? `${plural(t.llegadas, "llegada", "llegadas")} · ${unidadesConSinOc(t.unidades, t.unidades_posibles ?? 0)}` : null,
    espera: t.llegadas > 0 ? `Todo esto el flujo lo sigue esperando en ${mesLargo(periodoActual)}.` : null,
  };
}

const esGrupoMio = (g: GrupoLlegadaApi, perfilId: string) => g.tipo === "embarque" && esMio(g.embarque.responsable_efectivo, perfilId);

/**
 * ¿Pasa el filtro «Mis embarques»? Solo filtra embarques (por responsable efectivo). Las compras sin embarque no tienen responsable, así que
 * se ven siempre: el comprador que abre en «Mis embarques» no debe perder de vista lo suelto que también hay que cerrar o reprogramar.
 */
const pasaMio = (g: GrupoLlegadaApi, mio: boolean, perfilId: string) => !mio || g.tipo === "compra" || esGrupoMio(g, perfilId);

/** «Mis embarques» deja solo los embarques de los que es responsable efectivo, más todas las compras sin embarque (no tienen responsable). */
export function filtrarLlegadas(grupos: readonly GrupoLlegadaApi[], filtro: FiltroLlegada, mio: boolean, perfilId: string): GrupoLlegadaApi[] {
  return grupos.filter((g) => {
    if (!pasaMio(g, mio, perfilId)) return false;
    if (filtro === "embarques") return g.tipo === "embarque";
    if (filtro === "compras") return g.tipo === "compra";
    return true;
  });
}

export function conteosLlegada(grupos: readonly GrupoLlegadaApi[], mio: boolean, perfilId: string): Record<FiltroLlegada, number> {
  const base = grupos.filter((g) => pasaMio(g, mio, perfilId));
  return { todas: base.length, embarques: base.filter((g) => g.tipo === "embarque").length, compras: base.filter((g) => g.tipo === "compra").length };
}

/** ¿Es responsable de alguno? (el comprador que lo es abre con «Mis embarques»). */
export const hayLlegadasMias = (grupos: readonly GrupoLlegadaApi[], vacios: readonly EmbarqueVacioApi[], perfilId: string): boolean =>
  grupos.some((g) => esGrupoMio(g, perfilId)) || vacios.some((v) => esMio(v.responsable_efectivo, perfilId));

/** Los embarques vacíos vencidos que se muestran: ninguno con el chip «Compras sin embarque»; con «Mis embarques», solo los propios. */
export function filtrarVacios(vacios: readonly EmbarqueVacioApi[], filtro: FiltroLlegada, mio: boolean, perfilId: string): EmbarqueVacioApi[] {
  if (filtro === "compras") return [];
  return vacios.filter((v) => !mio || esMio(v.responsable_efectivo, perfilId));
}

/** «12 embarques con fecha anterior a dic-2026 y sin nada por ingresar». */
export const tituloVacios = (n: number, periodoActual: Mes): string => `${plural(n, "embarque", "embarques")} con fecha anterior a ${mesLargo(periodoActual)} y sin nada por ingresar`;

/** «Cerradas en los últimos 60 días (n)». */
export const tituloCierres = (n: number): string => `Cerradas en los últimos 60 días (${n})`;

/** El aviso de la lista de cerradas cuando la API la recortó (`truncado`): hay más cierres en esos 60 días que los que se muestran. */
export const textoCierresTruncados = (max: number = MAX_CIERRES_RECIENTES): string => `Se muestran los ${max} cierres más recientes.`;

/** ¿La API recortó la lista de cerradas? (`cierres_truncado`). */
export const cierresTruncados = (l: Pick<Extract<LlegadasApi, { estado: "ok" }>, "cierres_truncado"> | null | undefined): boolean => l?.cierres_truncado === true;

/** «T2 llega ene-2027: no se cierra» / «200 u llegan en ene-2027: no se cierran» (08o: «300 u (de ellas 100 sin OC emitida) llegan …»). */
export function textoNoVencido(nv: NoVencidoApi): string {
  if (nv.paquetes.length === 1) return `${nv.paquetes[0]} llega ${mesLargo(nv.mes)}: no se cierra`;
  if (nv.paquetes.length > 1) return `${nv.paquetes.join(", ")} llegan ${mesLargo(nv.mes)}: no se cierran`;
  return `${unidadesConSinOc(nv.unidades, nv.posibles ?? 0)} llegan ${mesLargo(nv.mes)}: no se cierran`;
}

/** «Sin paquete» o «Paquete T1 · Bolsos sur». */
export const tituloPaquete = (p: PaqueteLlegadaApi): string => (p.paquete ? `Paquete ${p.paquete.codigo}${p.paquete.nombre ? ` · ${p.paquete.nombre}` : ""}` : "Sin paquete");

/** El detalle de un paquete en el despliegue: «nov-2026 · 100 u · ingreso propio 10-ene-2027» (08o: con lo sin OC emitida). */
export function detallePaquete(p: PaqueteLlegadaApi): string {
  const partes = [listaMeses(p.meses), unidadesConSinOc(p.vencido, p.vencido_posibles ?? 0)];
  if (p.paquete?.ingreso_propio && p.paquete.fecha_ingreso) partes.push(`ingreso propio ${fechaPantalla(p.paquete.fecha_ingreso)}`);
  else if (p.paquete) partes.push("sigue al embarque");
  return partes.join(" · ");
}

/** La etapa de una compra sin OC emitida, en minúscula: «en negociación», «en propuesta», «por aprobar» (JPA y SA). */
const ETAPA_EN_TEXTO: Partial<Record<EtapaCompra, string>> = { negociacion: "en negociación", propuesta: "en propuesta", aprobacion_jpa: "por aprobar", aprobacion_sa: "por aprobar" };

/** «C-000031 · OC 4512 · Proveedor Norte · 300 u»; 08o: «C-000140 · Proveedor Norte · 100 u · sin OC emitida (en negociación)». */
export const textoCompraLlegada = (c: { numero: string; numero_oc: string | null; proveedor: string; unidades: number; sin_oc?: boolean; etapa?: EtapaCompra }): string => {
  const etapa = c.etapa ? ETAPA_EN_TEXTO[c.etapa] : undefined;
  const sinOc = c.sin_oc ? `sin OC emitida${etapa ? ` (${etapa})` : ""}` : null;
  return [c.numero, c.numero_oc ? `OC ${c.numero_oc}` : null, c.proveedor, `${unidades(c.unidades)} u`, sinOc].filter(Boolean).join(" · ");
};

/**
 * Los avisos de un embarque o de un paquete (estimado, desalineadas, borradores): nunca solo color. 08o: con el bloqueo `sin_oc_vencido`
 * no sale el de los borradores (el bloqueo ya lo dice, con su texto por etapa).
 */
export function avisosLlegada(g: { estimado: boolean; desalineadas: number; borradores_excluidos?: number; bloqueo_cierre?: BloqueoCierreApi | null }): string[] {
  const xs: string[] = [];
  if (g.estimado) xs.push("Estimado: parte de lo recibido viene de ingresos registrados por línea, repartidos en orden de llegada.");
  if (g.desalineadas > 0) xs.push(`${plural(g.desalineadas, "asignación desalineada", "asignaciones desalineadas")} con su entrega: realinéala en el detalle del embarque antes de cerrarla.`);
  const borradores = g.bloqueo_cierre?.motivo === "sin_oc_vencido" ? 0 : (g.borradores_excluidos ?? 0);
  if (borradores > 0) {
    const n = borradores === 1 ? "" : "n";
    xs.push(`${plural(borradores, "compra sin OC emitida", "compras sin OC emitida")}: no se cierra${n} y, mientras siga${n} en el embarque, este no pasa a Recibido (${borradores === 1 ? "desestimarla la libera" : "desestimarlas las libera"}).`);
  }
  return xs;
}

/**
 * 08e (B1): ¿se puede cerrar? No si la API trae `bloqueo_cierre` (una compra con fecha posterior al mes en que llegó; 08o: o algo sin OC
 * emitida vencido, `sin_oc_vencido`): la tarjeta muestra el aviso con su texto y el enlace a cada compra en vez de [Cerrar] y la casilla de
 * bloque, y «Cerrar seleccionados» lo ignora. Reprogramar sigue disponible.
 */
export const sePuedeCerrar = (g: { bloqueo_cierre?: BloqueoCierreApi | null }): boolean => !g.bloqueo_cierre;

/**
 * El enlace a una compra en Registro (donde está «Editar cabecera»). Con `mio=0` y `viaje=todos` (UX 3 §3.2.2 punto 5 y AJ paso 13, como los
 * otros enlaces globales al Registro): al cerrar el detalle la lista queda en «Todas» y con todos los viajes, y la compra sigue a la vista
 * aunque no sea de las combinaciones de quien mira ni del viaje activo.
 */
export const hrefCompra = (id: string): string => `/compras/registro?mio=0&compra=${encodeURIComponent(id)}&viaje=todos`;

/** La línea de una compra sin embarque: «Taller Lima Centro · sin embarque · oct-2026 y nov-2026 · 300 u». */
export const subtituloCompraLlegada = (g: GrupoCompraLlegadaApi): string =>
  [g.compra.proveedor.nombre, "sin embarque", listaMeses(g.meses), `${unidades(g.vencido)} u`, g.lineas > 1 ? plural(g.lineas, "línea", "líneas") : null].filter(Boolean).join(" · ");

/**
 * 08e §5.2 en la tarjeta «Sin embarque» de 08f: «1 compra con ingreso vencido · Por cerrar» / «3 compras con ingreso vencido · Por cerrar»,
 * con el número de compras sin embarque vencidas que calcula la API (`compras_vencidas`: las mismas que «Por cerrar» lista como «Compra …»),
 * no con las unidades sin asignar. `null` si no hay ninguna.
 */
export function textoVencidoSinEmbarque(s: Pick<VencidoSinEmbarqueApi, "compras_vencidas"> | null | undefined): string | null {
  const n = s?.compras_vencidas ?? 0;
  return n > 0 ? `${plural(n, "compra", "compras")} con ingreso vencido · Por cerrar` : null;
}

// ─── El cierre en el detalle del embarque (§5.5) ───

/** El cierre que el detalle del embarque o de un paquete necesita para su rótulo: cuándo y quién. */
export type CierreRotuloApi = { at: string; por: { nombre: string | null } };

/** El rótulo de un paquete cuyo vencido se cerró: «Cerrado sin mover stock». */
export const TEXTO_PAQUETE_CERRADO = "Cerrado sin mover stock";

/** 08o (R-7): «Cerrado sin mover stock (quedan 100 u sin OC emitida)»; sin nada sin OC emitida pendiente, el rótulo de siempre. */
export const textoPaqueteCerrado = (c: Pick<CierrePaqueteApi, "quedan_posibles">): string =>
  (c.quedan_posibles ?? 0) > 0 ? `${TEXTO_PAQUETE_CERRADO} (quedan ${unidades(c.quedan_posibles)} u sin OC emitida)` : TEXTO_PAQUETE_CERRADO;

/** «Cerrado sin mover stock el 04-dic-26 (P)»: el día en Lima (siempre con año, UX 7) y quién cerró. `hoy` queda sin uso; se conserva la firma. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- `hoy` queda sin uso desde UX 7 (siempre con año); se conserva la firma.
export function textoEmbarqueCerrado(c: CierreRotuloApi, hoy: string): string {
  return `${TEXTO_PAQUETE_CERRADO} el ${instantePantalla(c.at, false)} (${c.por.nombre?.trim() || "sin nombre"})`;
}

// ─── Selección y cuerpos de cerrar ───

export type GrupoCerrarCuerpo = CerrarLlegadasCuerpo["grupos"][number];

/** La clave de un grupo para la selección. */
export const claveGrupo = (g: Pick<GrupoLlegadaApi, "tipo" | "id">): string => `${g.tipo}:${g.id}`;
export const claveVacio = (v: Pick<EmbarqueVacioApi, "id">): string => `embarque:${v.id}`;

export function grupoCerrarDe(g: GrupoLlegadaApi): GrupoCerrarCuerpo {
  return g.tipo === "embarque" ? { tipo: "embarque", embarque_id: g.embarque.id, revision: g.embarque.revision } : { tipo: "compra", compra_id: g.compra.id, revision: g.compra.revision };
}
export const grupoCerrarPaquete = (g: GrupoEmbarqueLlegadaApi, paqueteId: string): GrupoCerrarCuerpo => ({ tipo: "paquete", paquete_id: paqueteId, revision_embarque: g.embarque.revision });
export const grupoCerrarVacio = (v: EmbarqueVacioApi): GrupoCerrarCuerpo => ({ tipo: "embarque", embarque_id: v.id, revision: v.revision });

/** El cuerpo de cerrar (sin la huella: la pone el diálogo tras la vista previa). La nota vacía no viaja. */
export function cuerpoCerrar(grupos: readonly GrupoCerrarCuerpo[], kPrima: Mes, nota = ""): CerrarLlegadasCuerpo {
  const n = nota.trim();
  return { grupos: [...grupos], k_prima: kPrima, ...(n === "" ? {} : { nota: n }) };
}

/**
 * Lo marcado que sigue en la lista y se puede cerrar (una recarga puede sacar grupos o bloquearlos, B1): cuántos, cuántas unidades y si pasa
 * del máximo por vez.
 */
export function resumenSeleccion(grupos: readonly GrupoLlegadaApi[], seleccion: ReadonlySet<string>): { grupos: GrupoLlegadaApi[]; n: number; unidades: number; excede: boolean } {
  const elegidos = grupos.filter((g) => seleccion.has(claveGrupo(g)) && sePuedeCerrar(g));
  return { grupos: elegidos, n: elegidos.length, unidades: elegidos.reduce((t, g) => t + g.vencido, 0), excede: elegidos.length > MAX_GRUPOS_CIERRE };
}

export const textoCerrarSeleccionados = (n: number, u: number): string => `Cerrar seleccionados (${n} · ${unidades(u)} u)`;
export const textoExcedeSeleccion = `Se cierran hasta ${MAX_GRUPOS_CIERRE} llegadas por vez: desmarca algunas.`;

/** Alterna una clave en la selección (devuelve un conjunto nuevo). */
export function alternar(seleccion: ReadonlySet<string>, clave: string, marcado: boolean): Set<string> {
  const s = new Set(seleccion);
  if (marcado) s.add(clave);
  else s.delete(clave);
  return s;
}

// ─── Vista previa de cerrar (§5.3) ───

/** «Cerrar 3 llegadas · 850 u, a tu nombre.» o, con un solo grupo, «Cerrar Embarque 261102 · 250 u, a tu nombre.». */
export function tituloVistaCerrar(v: Pick<VistaCerrarLlegadasApi, "grupos" | "unidades">): string {
  if (v.unidades === 0) return v.grupos.length === 1 ? `Marcar como recibido ${v.grupos[0].rotulo}, a tu nombre.` : `Marcar como recibidos ${plural(v.grupos.length, "embarque", "embarques")}, a tu nombre.`;
  const que = v.grupos.length === 1 ? v.grupos[0].rotulo : plural(v.grupos.length, "llegada", "llegadas");
  return `Cerrar ${que} · ${unidades(v.unidades)} u, a tu nombre.`;
}

/** Lo que se dice al terminar: «Cerrado sin mover stock: 3 llegadas · 850 u, a tu nombre. …». */
export function textoCierreHecho(v: Pick<VistaCerrarLlegadasApi, "grupos" | "unidades" | "k_prima">): string {
  const cola = "Queda en «Cerradas en los últimos 60 días» por si hay que deshacerlo.";
  if (v.unidades === 0) return `Marcado como recibido: ${v.grupos.length === 1 ? v.grupos[0].rotulo : plural(v.grupos.length, "embarque", "embarques")}, a tu nombre. ${cola}`;
  const que = v.grupos.length === 1 ? v.grupos[0].rotulo : plural(v.grupos.length, "llegada", "llegadas");
  return `Cerrado sin mover stock: ${que} · ${unidades(v.unidades)} u, a tu nombre. El flujo deja de esperarlas en ${mesLargo(sumarMes(v.k_prima, 1))}. ${cola}`;
}

/** «estas unidades ya están en el stock cargado (oct-2026 y nov-2026). Solo dejan de contarse como por recibir y el flujo deja de esperarlas en dic-2026.» */
export function textoNoMueveStock(v: Pick<VistaCerrarLlegadasApi, "grupos" | "unidades" | "k_prima">): string {
  if (v.unidades === 0) return "estos embarques no tienen nada por ingresar: solo pasan a Recibido. No se toca ninguna fecha ni ninguna compra.";
  const meses = v.grupos.filter((g) => g.unidades > 0).flatMap((g) => g.meses);
  return `estas unidades ya están en el stock cargado (${listaMeses(meses)}). Solo dejan de contarse como por recibir y el flujo deja de esperarlas en ${mesLargo(sumarMes(v.k_prima, 1))}.`;
}

/** «T2, 200 u, llega en ene-2027». */
const noVencidoCorto = (nv: NoVencidoApi) => `${nv.paquetes.length > 0 ? `${nv.paquetes.join(", ")}, ` : ""}${unidades(nv.unidades)} u, llega en ${mesLargo(nv.mes)}`;

/** «Embarque 261102 · 250 u · pasa a Recibido», «Embarque 261101 · 300 u · sigue En tránsito (T2, 200 u, llega en ene-2027 y no se cierra)», «Compra C-000052 · OC 4512 · 300 u». */
export function lineaVistaCerrar(g: GrupoVistaCerrarApi): string {
  const partes = [g.rotulo, `${unidades(g.unidades)} u${g.estimado ? " (estimado)" : ""}`];
  if (g.estado_embarque_despues) partes.push(`pasa a ${ETIQUETA_ESTADO_EMBARQUE[g.estado_embarque_despues]}`);
  else if (g.estado_embarque) {
    const resto = g.no_vencido.length > 0 ? ` (${g.no_vencido.map(noVencidoCorto).join("; ")} y no se cierra)` : "";
    partes.push(`sigue ${ETIQUETA_ESTADO_EMBARQUE[g.estado_embarque]}${resto}`);
  }
  return partes.join(" · ");
}

/** «Paquete T1 de 261101 queda con ingreso propio el 20-nov-2026 (el que ya tenía), para que reprogramar el resto del embarque no lo mueva.» */
export const textoFijaPaquete = (g: GrupoVistaCerrarApi): string | null =>
  g.fija_paquete ? `${g.rotulo} queda con ingreso propio el ${fechaPantalla(g.fija_paquete)} (el que ya tenía), para que reprogramar el resto del embarque no lo mueva.` : null;

// ─── Reprogramar (§5.3) ───

/** `unidades` = lo vencido que se mueve (08o: firme + sin OC emitida); `posibles` = de ellas, lo sin OC emitida. */
export type ObjetivoReprogramar =
  | { tipo: "embarque"; id: string; revision: number; rotulo: string; unidades: number; posibles: number; meses: Mes[]; noCambia: string[] }
  | { tipo: "paquete"; id: string; revision: number; rotulo: string; unidades: number; posibles: number; meses: Mes[]; noCambia: string[] }
  | { tipo: "compra"; id: string; revision: number; rotulo: string; unidades: number; posibles: number; meses: Mes[]; noCambia: string[]; mesCompra: Mes };

export function objetivoDeGrupo(g: GrupoLlegadaApi): ObjetivoReprogramar {
  if (g.tipo === "compra") return { tipo: "compra", id: g.compra.id, revision: g.compra.revision, rotulo: g.rotulo, unidades: g.vencido, posibles: 0, meses: g.meses, noCambia: [], mesCompra: g.compra.fecha_compra.slice(0, 7) };
  const noCambia = g.no_vencido.map((nv) => (nv.paquetes.length > 0 ? `${nv.paquetes.join(", ")} no cambia${nv.paquetes.length > 1 ? "n" : ""}.` : `Lo de ${mesLargo(nv.mes)} no cambia.`));
  const posibles = g.vencido_posibles ?? 0;
  return { tipo: "embarque", id: g.embarque.id, revision: g.embarque.revision, rotulo: g.rotulo, unidades: g.vencido + posibles, posibles, meses: g.meses, noCambia };
}

export function objetivoDePaquete(g: GrupoEmbarqueLlegadaApi, p: PaqueteLlegadaApi & { paquete: NonNullable<PaqueteLlegadaApi["paquete"]> }): ObjetivoReprogramar {
  const posibles = p.vencido_posibles ?? 0;
  return { tipo: "paquete", id: p.paquete.id, revision: g.embarque.revision, rotulo: `Paquete ${p.paquete.codigo} de ${g.embarque.codigo}`, unidades: p.vencido + posibles, posibles, meses: p.meses, noCambia: ["El resto del embarque no cambia."] };
}

/** ¿Hay algo vencido en el paquete (firme o sin OC emitida)? Es lo que se puede reprogramar desde el despliegue. */
export const paqueteConVencido = (p: Pick<PaqueteLlegadaApi, "vencido" | "vencido_posibles">): boolean => p.vencido + (p.vencido_posibles ?? 0) > 0;

/** El primer día que ofrece el selector de fecha: el 1 del periodo actual (`k'+1`). */
export const primerDiaPeriodo = (periodoActual: Mes): string => `${periodoActual}-01`;

/** Los meses que ofrece una compra sin embarque: desde el periodo actual (y no antes del mes de la compra), `n` meses. */
export function mesesParaReprogramar(periodoActual: Mes, mesCompra: Mes | null = null, n = 18): Mes[] {
  const desde = mesCompra !== null && mesCompra > periodoActual ? mesCompra : periodoActual;
  return Array.from({ length: n }, (_, i) => sumarMes(desde, i));
}

export type ValoresReprogramar = { fecha: string; periodo: string; motivo: string; causa: CausaFecha | null };

/** El cuerpo de reprogramar si el formulario es válido (sin la huella: la pone el diálogo); si no, qué falta. */
export function cuerpoReprogramar(o: ObjetivoReprogramar, v: ValoresReprogramar, kPrima: Mes): { cuerpo: ReprogramarLlegadaCuerpo | null; pista: string | null } {
  const periodoActual = sumarMes(kPrima, 1);
  const motivo = v.motivo.trim();
  if (o.tipo === "compra") {
    if (!MES.test(v.periodo)) return { cuerpo: null, pista: "Elige el nuevo mes de llegada." };
    if (v.periodo <= kPrima) return { cuerpo: null, pista: `El mes nuevo debe ser ${mesLargo(periodoActual)} o posterior.` };
  } else {
    if (!FECHA.test(v.fecha)) return { cuerpo: null, pista: "Elige el nuevo ingreso al stock." };
    if (v.fecha < primerDiaPeriodo(periodoActual)) return { cuerpo: null, pista: `La fecha nueva debe ser del ${fechaPantalla(primerDiaPeriodo(periodoActual))} en adelante.` };
  }
  if (v.causa === null) return { cuerpo: null, pista: "Elige la causa." };
  if (motivo === "") return { cuerpo: null, pista: "Escribe el motivo." };
  if (motivo.length > MAX_MOTIVO_CIERRE) return { cuerpo: null, pista: `El motivo no puede superar ${MAX_MOTIVO_CIERRE} caracteres.` };
  const base = { motivo, causa: v.causa, k_prima: kPrima };
  if (o.tipo === "embarque") return { cuerpo: { tipo: "embarque", embarque_id: o.id, revision: o.revision, fecha_ingreso_stock: v.fecha, ...base }, pista: null };
  if (o.tipo === "paquete") return { cuerpo: { tipo: "paquete", paquete_id: o.id, revision_embarque: o.revision, fecha_ingreso_stock: v.fecha, ...base }, pista: null };
  return { cuerpo: { tipo: "compra", compra_id: o.id, revision: o.revision, periodo: v.periodo, ...base }, pista: null };
}

/** ¿La vista previa es la de una compra sin embarque? (la de embarque y paquete es un `PlanFechasApi`). */
export const esVistaCompra = (v: PlanFechasApi | VistaReprogramarCompraApi): v is VistaReprogramarCompraApi => !("movimientos" in v);

/**
 * «Embarque 261101 · 300 u de nov-2026 → dic-2026. T2 no cambia.» / el texto del servidor para una compra. 08o: las unidades del plan ya
 * incluyen lo sin OC emitida; se dice cuánto lo es: «Embarque 270901 · 7,000 u sin OC emitida de nov-2026 → ene-2027».
 */
export function textoVistaReprogramar(o: ObjetivoReprogramar, v: PlanFechasApi | VistaReprogramarCompraApi): string {
  if (esVistaCompra(v)) return v.texto || `${o.rotulo} · ${listaMeses(v.desde)} → ${mesLargo(v.hacia)} · ${unidades(v.unidades)} u`;
  if (v.meses.length === 0) return "Esta fecha no cambia el mes de nada vencido: el flujo no se mueve.";
  const u = v.meses.reduce((t, m) => t + m.unidades, 0);
  const posibles = Math.min(o.posibles, u);
  const frase = `${o.rotulo} · ${unidadesConSinOc(u - posibles, posibles)} de ${listaMeses(v.meses.map((m) => m.de))} → ${listaMeses(v.meses.map((m) => m.a))}.`;
  return [frase, ...o.noCambia].join(" ");
}

/** Lo que se dice al terminar: «Embarque 261101: 300 u de nov-2026 pasan a dic-2026. El flujo las espera ahí.» */
export const textoReprogramado = (rotulo: string, r: RespuestaReprogramarLlegadaApi): string =>
  `${rotulo}: ${unidades(r.unidades)} u de ${listaMeses(r.desde)} pasan a ${mesLargo(r.hacia)}. El flujo las espera ahí.`;

// ─── Cierres recientes y deshacer (§5.4) ───

export type TextoCierre = { cuando: string; quien: string; que: string; cifra: string; nota: string | null; deshecho: string | null };

export function textoCierre(c: CierreApi): TextoCierre {
  const quien = c.por.nombre || "Sin nombre";
  const deshecho = c.revertido ? `Deshecho por ${c.revertido.por.nombre ?? "alguien"} el ${instantePantalla(c.revertido.at, false)}${c.revertido.motivo ? `: ${c.revertido.motivo}` : ""}` : null;
  return { cuando: instantePantalla(c.at), quien, que: c.rotulo, cifra: `${unidades(c.unidades)} u · stock de ${mesLargo(c.k_prima)}`, nota: c.nota, deshecho };
}

/** «Se borran las 250 u cerradas de Embarque 261102; vuelven a esperarse en dic-2026 y el embarque vuelve a Planificado.» */
export function textoConfirmarDeshacer(c: CierreApi, periodoActual: Mes | null): string {
  const vuelve = c.estado_embarque_despues === "recibido" && c.estado_embarque_antes ? `el embarque vuelve a ${ETIQUETA_ESTADO_EMBARQUE[c.estado_embarque_antes]}` : null;
  if (c.unidades === 0) return `${c.rotulo} no tenía nada por ingresar${vuelve ? `: ${vuelve}` : ""}.`;
  const espera = periodoActual ? `; vuelven a esperarse en ${mesLargo(periodoActual)}` : "; vuelven a contarse como por recibir";
  return `Se borran las ${unidades(c.unidades)} u cerradas de ${c.rotulo}${espera}${vuelve ? ` y ${vuelve}` : ""}.`;
}

// ─── Errores de la API ───

/** «Los datos cambiaron»: la vista previa ya no vale; se cierra el diálogo y se relee la lista sola (§5.2). */
export const CODIGOS_RECARGA_LLEGADAS: readonly string[] = ["periodo_cambio", "plan_cambio", "compra_cambio", "agrupador_cambio"];
export const TEXTO_DATOS_CAMBIARON = "Los datos cambiaron (se publicó un mes o alguien movió una compra). Recargamos la lista.";

/** Lo que pide mirar la lista de nuevo: se muestra el texto de la API con un botón «Recargar». */
export const CODIGOS_OFRECEN_RECARGA: readonly string[] = [
  "sin_vencido",
  "no_vencida",
  "ya_revertido",
  "cierre_modificado",
  "no_pertenece",
  "excede_pendiente",
  "excede_entrega",
  "conflicto_reintentar",
  "no_encontrado",
  "no_editable",
  "embarque_no_editable",
  "saldo_cerrado",
  "recepcion_de_cierre",
  "entrega_con_cierre",
  "mes_cerrado_usar_cierre",
  // B1: tras corregir la fecha de la compra (en Registro), recargar muestra la llegada ya cerrable.
  "fecha_compra_posterior",
  // 08o: tras emitir la OC (o reprogramar la compra sin OC emitida), recargar muestra la llegada ya cerrable o fuera de la lista.
  "sin_oc_vencido",
  "recepcion_antes_de_compra",
];

export type ReaccionError = "recargar" | "ofrecer" | "mostrar";

/** Qué hace la pantalla con un error: releer sola, ofrecer «Recargar» o solo mostrarlo (lo que la persona arregla en el formulario). */
export function reaccionError(codigo: string | null): ReaccionError {
  if (codigo !== null && CODIGOS_RECARGA_LLEGADAS.includes(codigo)) return "recargar";
  if (codigo !== null && CODIGOS_OFRECEN_RECARGA.includes(codigo)) return "ofrecer";
  return "mostrar";
}

/** Las dos notas fijas de la pestaña (lo que pidió Javier, §0.1 puntos 2 y 5). */
export const notaCerrar = (kPrima: Mes): string => `Cerrar no mueve stock: ya está en el stock cargado hasta ${mesLargo(kPrima)}.`;
export const NOTA_REPROGRAMAR = "Reprogramar mueve lo pendiente al mes que elijas.";
