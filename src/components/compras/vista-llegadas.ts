import {
  ESTADOS_LLEGADA,
  ESTADOS_LLEGADA_POSIBLES,
  ETIQUETA_ESTADO_LLEGADA,
  ORDEN_ESTADO_LLEGADA,
  type CuadreLlegadasApi,
  type EstadoLlegada,
  type IncluirLlegadas,
  type LlegadaApi,
  type TotalesLlegadasApi,
} from "@/lib/flujo/tipos-api";
import { mesCorto, unidades } from "./formato";

/**
 * Lógica de la tabla de llegadas de Compras › Flujo (ficha 08h §4.5, T3b; decisiones 296 y 297): la de un grupo de los totales (debajo de
 * «Totales por género, mundo y línea») y la de una fila (en su detalle). Pura: orden por columna, chips por estado que filtran, línea de
 * cuadre contra «En camino» y «Por confirmar», textos del alcance del comprador y agrupación por estado. Lo que se calcula (estado, unidades,
 * totales, cuadre) viene hecho de la API; aquí solo se acomoda.
 */

// ─── Orden por columna ───

export const CLAVES_ORDEN_LLEGADAS = ["marca", "agrupacion", "gml", "proveedor", "fecha", "estado", "unidades", "compra", "embarque"] as const;
export type ClaveOrdenLlegadas = (typeof CLAVES_ORDEN_LLEGADAS)[number];
export type OrdenLlegadas = { clave: ClaveOrdenLlegadas; dir: "asc" | "desc" };

/** Por defecto: fecha de llegada ascendente (§4.5, R-25). */
export const ORDEN_LLEGADAS_INICIAL: OrdenLlegadas = { clave: "fecha", dir: "asc" };

/** Primer toque en una columna: ascendente; el segundo, descendente; y así. */
export function siguienteOrdenLlegadas(actual: OrdenLlegadas, clave: ClaveOrdenLlegadas): OrdenLlegadas {
  if (actual.clave === clave) return { clave, dir: actual.dir === "asc" ? "desc" : "asc" };
  return { clave, dir: "asc" };
}

const cmp = (a: string, b: string): number => a.localeCompare(b, "es");

/** La fecha con que se ordena: el mes y, si se conoce, el día (un día conocido va después del mes «a secas» del mismo mes). */
const claveFecha = (l: LlegadaApi): string => `${l.fecha_llegada}|${l.fecha_llegada_dia ?? ""}`;

function valor(l: LlegadaApi, clave: ClaveOrdenLlegadas): string | number {
  switch (clave) {
    case "marca":
      return l.marca ?? l.agrupacion_marca;
    case "agrupacion":
      return l.agrupacion_marca;
    case "gml":
      return l.gml;
    case "proveedor":
      return l.proveedor;
    case "estado":
      return ORDEN_ESTADO_LLEGADA[l.estado];
    case "unidades":
      return l.unidades;
    case "compra":
      return l.numero;
    case "embarque":
      return l.embarque ? `${l.embarque.codigo}|${l.paquete?.codigo ?? ""}` : "";
    default:
      return claveFecha(l);
  }
}

/** El desempate de siempre (§4.5): fecha, estado en el orden del recorrido, compra e id; en ascendente sea cual sea el sentido elegido. */
function desempate(a: LlegadaApi, b: LlegadaApi): number {
  return cmp(claveFecha(a), claveFecha(b)) || ORDEN_ESTADO_LLEGADA[a.estado] - ORDEN_ESTADO_LLEGADA[b.estado] || cmp(a.numero, b.numero) || cmp(a.id, b.id);
}

export function ordenarLlegadasVista(llegadas: readonly LlegadaApi[], orden: OrdenLlegadas): LlegadaApi[] {
  const signo = orden.dir === "asc" ? 1 : -1;
  // Sin embarque ni paquete va siempre al final al ordenar por esa columna, sea cual sea el sentido (como los nulos de la lista de compras).
  const sinEmbarque = (l: LlegadaApi) => orden.clave === "embarque" && l.embarque === null;
  return [...llegadas].sort((a, b) => {
    if (sinEmbarque(a) !== sinEmbarque(b)) return sinEmbarque(a) ? 1 : -1;
    const va = valor(a, orden.clave);
    const vb = valor(b, orden.clave);
    const c = typeof va === "number" && typeof vb === "number" ? va - vb : cmp(String(va), String(vb));
    return c * signo || desempate(a, b);
  });
}

// ─── Chips por estado (filtran) ───

/** Un estado, «Posibles (no suman)» o «Fuera del horizonte»; `todas` = sin filtro. */
export type FiltroLlegadas = "todas" | "posibles" | "fuera_horizonte" | EstadoLlegada;

export const esPosible = (e: EstadoLlegada): boolean => ESTADOS_LLEGADA_POSIBLES.includes(e);

export function filtrarLlegadas(llegadas: readonly LlegadaApi[], filtro: FiltroLlegadas): LlegadaApi[] {
  if (filtro === "todas") return [...llegadas];
  if (filtro === "posibles") return llegadas.filter((l) => esPosible(l.estado));
  if (filtro === "fuera_horizonte") return llegadas.filter((l) => l.fuera_horizonte);
  return llegadas.filter((l) => l.estado === filtro);
}

export type ChipEstadoLlegadas = { id: FiltroLlegadas; etiqueta: string; unidades: number; posible: boolean };

/**
 * Los chips de los totales por estado, en el orden del recorrido: uno por estado con unidades en lo que se ve (más el elegido aunque haya
 * quedado en cero, para poder soltarlo), y después «Posibles (no suman)» con los posibles dentro del horizonte. Las unidades de cada estado
 * son las de `totales.por_estado` (lo devuelto, con `incluir`).
 */
export function chipsEstado(totales: Pick<TotalesLlegadasApi, "por_estado" | "posibles">, activo: FiltroLlegadas): ChipEstadoLlegadas[] {
  const chips: ChipEstadoLlegadas[] = ESTADOS_LLEGADA.filter((e) => totales.por_estado[e] > 0 || activo === e).map((e) => ({
    id: e,
    etiqueta: ETIQUETA_ESTADO_LLEGADA[e],
    unidades: totales.por_estado[e],
    posible: esPosible(e),
  }));
  const hayPosibles = ESTADOS_LLEGADA_POSIBLES.some((e) => totales.por_estado[e] > 0) || totales.posibles > 0;
  if (hayPosibles || activo === "posibles") chips.push({ id: "posibles", etiqueta: "Posibles (no suman)", unidades: totales.posibles, posible: true });
  return chips;
}

/** El chip aparte «Fuera del horizonte» (fuera del cuadre); `null` si no hay nada fuera y no está elegido. */
export function chipFueraHorizonte(totales: Pick<TotalesLlegadasApi, "fuera_horizonte">, activo: FiltroLlegadas): ChipEstadoLlegadas | null {
  const u = totales.fuera_horizonte.firmes + totales.fuera_horizonte.posibles;
  if (u <= 0 && activo !== "fuera_horizonte") return null;
  return { id: "fuera_horizonte", etiqueta: "Fuera del horizonte", unidades: u, posible: false };
}

// ─── Cuadre (R-21) ───

export const TEXTO_NO_CUADRA = "Las llegadas no cuadran con los totales: recarga";

/**
 * La línea de cuadre: «En camino X u = firmes por llegar Y + recibidas en mes sin publicar Z · Por confirmar W u = vencidas por cerrar W»,
 * con X y W de los totales de las mismas filas. Si no cuadra, el aviso en vez de cifras silenciosamente distintas.
 */
export function textoCuadre(totales: Pick<TotalesLlegadasApi, "firme_pendiente" | "recibidas_sin_publicar" | "por_confirmar">, cuadre: CuadreLlegadasApi): { cuadra: boolean; texto: string } {
  if (!cuadre.cuadra) return { cuadra: false, texto: TEXTO_NO_CUADRA };
  return {
    cuadra: true,
    texto:
      `En camino ${unidades(cuadre.en_camino_totales)} u = firmes por llegar ${unidades(totales.firme_pendiente)} + recibidas en mes sin publicar ${unidades(totales.recibidas_sin_publicar)}` +
      ` · Por confirmar ${unidades(cuadre.por_confirmar_totales)} u = vencidas por cerrar ${unidades(totales.por_confirmar)}`,
  };
}

/** Cabecera de las llegadas de una fila: «Firme por recibir: 1 200 u · Posibles: 800 u (no suman)». */
export const textoCabeceraFila = (t: Pick<TotalesLlegadasApi, "firme_pendiente" | "posibles">): string =>
  `Firme por recibir: ${unidades(t.firme_pendiente)} u · Posibles: ${unidades(t.posibles)} u (no suman)`;

/** «Sin fila»: lotes sin reparto o de una marca sin agrupación, fuera del cuadre; `null` si no hay. */
export function textoSinFila(t: Pick<TotalesLlegadasApi, "sin_fila">): string | null {
  const s = t.sin_fila;
  if (s.firmes + s.posibles <= 0 && s.lotes <= 0) return null;
  const lotes = s.lotes === 1 ? "1 lote" : `${unidades(s.lotes)} lotes`;
  return `Sin fila: ${unidades(s.firmes)} u firmes y ${unidades(s.posibles)} u posibles de ${lotes} cuya marca no tiene agrupación (o sin reparto guardado). No entran en el cuadre.`;
}

// ─── Quién ve qué (decisión 297) ───

export const TEXTO_SIN_GM = "No tienes GM asignados: pide a un planner que te asigne combinaciones";
export const TEXTO_FILA_DE_OTRO = "Las llegadas de esta fila las ve su responsable";

/** El alcance del comprador: «Solo tus GM: 3 de 4 filas». `null` para quien ve todo (sin filas ocultas). */
export function textoAlcance(x: { filas_incluidas: number; filas_ocultas: number; sin_gm: boolean }): string | null {
  if (x.sin_gm) return TEXTO_SIN_GM;
  if (x.filas_ocultas <= 0) return null;
  const total = x.filas_incluidas + x.filas_ocultas;
  return `Solo tus GM: ${unidades(x.filas_incluidas)} de ${unidades(total)} ${total === 1 ? "fila" : "filas"}`;
}

// ─── Columnas que se muestran ───

/** «Agrupación» solo si las llegadas traen más de una; «GML» solo si traen más de un GML (o equivalencia). */
export function columnasOpcionales(llegadas: readonly Pick<LlegadaApi, "agrupacion_marca_id" | "gml_id" | "equivalencia_id">[]): { agrupacion: boolean; gml: boolean } {
  const agr = new Set(llegadas.map((l) => l.agrupacion_marca_id));
  const gml = new Set(llegadas.map((l) => `${l.gml_id}|${l.equivalencia_id ?? ""}`));
  return { agrupacion: agr.size > 1, gml: gml.size > 1 };
}

// ─── Textos de celda ───

/** `nov-26` o, si se conoce el día, `15 nov-26`. */
export function textoFechaLlegada(l: Pick<LlegadaApi, "fecha_llegada" | "fecha_llegada_dia">): string {
  const mes = mesCorto(l.fecha_llegada);
  const dia = l.fecha_llegada_dia && l.fecha_llegada_dia.slice(0, 7) === l.fecha_llegada ? Number(l.fecha_llegada_dia.slice(8, 10)) : null;
  return dia ? `${dia} ${mes}` : mes;
}

export type TonoEstadoLlegada = "marca" | "exito" | "alerta" | "aviso" | "neutro";

export const TONO_ESTADO_LLEGADA: Record<EstadoLlegada, TonoEstadoLlegada> = {
  borrador: "neutro",
  oc_sin_embarque: "marca",
  embarque_planificado: "marca",
  en_transito: "marca",
  retrasado: "aviso",
  vencida_por_cerrar: "alerta",
  recibida: "exito",
  cancelada: "neutro",
};

export const hrefCompraLlegada = (id: string): string => `/compras/registro?compra=${encodeURIComponent(id)}`;

// ─── Agrupar por estado ───

export type GrupoEstadoLlegadas = { estado: EstadoLlegada; etiqueta: string; posible: boolean; unidades: number; llegadas: LlegadaApi[] };

/** Un grupo por estado presente, en el orden del recorrido, con su subtotal; dentro de cada grupo se conserva el orden recibido. */
export function agruparPorEstado(llegadas: readonly LlegadaApi[]): GrupoEstadoLlegadas[] {
  const m = new Map<EstadoLlegada, LlegadaApi[]>();
  for (const l of llegadas) {
    const xs = m.get(l.estado);
    if (xs) xs.push(l);
    else m.set(l.estado, [l]);
  }
  return ESTADOS_LLEGADA.filter((e) => m.has(e)).map((e) => {
    const xs = m.get(e) ?? [];
    return { estado: e, etiqueta: ETIQUETA_ESTADO_LLEGADA[e], posible: esPosible(e), unidades: xs.reduce((a, l) => a + l.unidades, 0), llegadas: xs };
  });
}

// ─── Lo que se pide a la API ───

/** Las opciones de los chips apagados por defecto: canceladas (se piden a la API) y recibidas de meses ya publicados. */
export type IncluirVista = { canceladas: boolean; recibidas: boolean };
export const INCLUIR_VACIO: IncluirVista = { canceladas: false, recibidas: false };

export function listaIncluir(i: IncluirVista): IncluirLlegadas[] {
  const xs: IncluirLlegadas[] = [];
  if (i.canceladas) xs.push("canceladas");
  if (i.recibidas) xs.push("recibidas");
  return xs;
}

/** Llegadas que se pintan de una vez (como los totales); el resto con «Mostrar más». */
export const PAGINA_LLEGADAS = 50;
