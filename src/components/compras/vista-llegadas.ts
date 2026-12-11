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
import { fechaPantalla } from "@/lib/formato";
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

/** Un estado, «Posibles (sin OC)» o «Fuera del horizonte»; `todas` = sin filtro. */
export type FiltroLlegadas = "todas" | "posibles" | "fuera_horizonte" | EstadoLlegada;

export const esPosible = (e: EstadoLlegada): boolean => ESTADOS_LLEGADA_POSIBLES.includes(e);

export function filtrarLlegadas(llegadas: readonly LlegadaApi[], filtro: FiltroLlegadas): LlegadaApi[] {
  if (filtro === "todas") return [...llegadas];
  if (filtro === "posibles") return llegadas.filter((l) => esPosible(l.estado));
  if (filtro === "fuera_horizonte") return llegadas.filter((l) => l.fuera_horizonte);
  return llegadas.filter((l) => l.estado === filtro);
}

export type ChipEstadoLlegadas = { id: FiltroLlegadas; etiqueta: string; unidades: number; posible: boolean };

const sumar = (ll: readonly LlegadaApi[]): number => ll.reduce((a, l) => a + l.unidades, 0);

/**
 * Los chips de los totales por estado, en el orden del recorrido. COINCIDEN CON LO QUE FILTRAN: cada número es la suma de las unidades de las
 * filas que deja ese chip, contando lo de fuera del horizonte (que se ve, marcado); el cuadre es el que usa solo lo de dentro.
 * - Un chip por estado firme con unidades (más el elegido aunque haya quedado en cero, para poder soltarlo).
 * - Lo posible va en UN solo chip, «Posibles (sin OC)», que filtra todos los estados posibles. Solo si hay dos o más estados posibles a la
 *   vez (08h: negociación, propuesta, aprobaciones) se suma un chip por cada uno, con el sello «posible»; hoy hay uno solo (`borrador`).
 */
export function chipsEstado(llegadas: readonly LlegadaApi[], activo: FiltroLlegadas): ChipEstadoLlegadas[] {
  const porEstado = new Map<EstadoLlegada, number>();
  for (const l of llegadas) porEstado.set(l.estado, (porEstado.get(l.estado) ?? 0) + l.unidades);
  const presentes = (e: EstadoLlegada) => porEstado.has(e) || activo === e;
  const posiblesPresentes = ESTADOS_LLEGADA_POSIBLES.filter(presentes);
  const conEstadoPosible = posiblesPresentes.length >= 2;
  const chip = (e: EstadoLlegada): ChipEstadoLlegadas => ({ id: e, etiqueta: ETIQUETA_ESTADO_LLEGADA[e], unidades: porEstado.get(e) ?? 0, posible: esPosible(e) });
  const chips: ChipEstadoLlegadas[] = [];
  if (posiblesPresentes.length > 0 || activo === "posibles") {
    chips.push({ id: "posibles", etiqueta: "Posibles (sin OC)", unidades: sumar(filtrarLlegadas(llegadas, "posibles")), posible: true });
    if (conEstadoPosible) chips.push(...posiblesPresentes.map(chip));
  }
  chips.push(...ESTADOS_LLEGADA.filter((e) => !esPosible(e) && presentes(e)).map(chip));
  return chips;
}

/** El chip aparte «Fuera del horizonte» (fuera del cuadre), con las unidades de las filas que deja; `null` si no hay nada fuera y no está elegido. */
export function chipFueraHorizonte(llegadas: readonly LlegadaApi[], activo: FiltroLlegadas): ChipEstadoLlegadas | null {
  const fuera = filtrarLlegadas(llegadas, "fuera_horizonte");
  if (fuera.length === 0 && activo !== "fuera_horizonte") return null;
  return { id: "fuera_horizonte", etiqueta: "Fuera del horizonte", unidades: sumar(fuera), posible: false };
}

// ─── Cuadre (R-21) ───

export const TEXTO_NO_CUADRA = "Las llegadas no cuadran con los totales: recarga";

/**
 * La línea de cuadre: «En camino X u = firmes por llegar Y + recibidas en mes sin publicar Z · Por confirmar W u = vencidas por cerrar W»,
 * con X y W de los totales de las mismas filas. Si no cuadra, el aviso en vez de cifras silenciosamente distintas.
 */
export function textoCuadre(
  totales: Pick<TotalesLlegadasApi, "firme_pendiente" | "recibidas_sin_publicar" | "por_confirmar"> & Partial<Pick<TotalesLlegadasApi, "fuera_horizonte">>,
  cuadre: CuadreLlegadasApi,
): { cuadra: boolean; texto: string } {
  if (!cuadre.cuadra) return { cuadra: false, texto: TEXTO_NO_CUADRA };
  const fuera = (totales.fuera_horizonte?.firmes ?? 0) + (totales.fuera_horizonte?.posibles ?? 0);
  return {
    cuadra: true,
    texto:
      `En camino ${unidades(cuadre.en_camino_totales)} u = firmes por llegar ${unidades(totales.firme_pendiente)} + recibidas en mes sin publicar ${unidades(totales.recibidas_sin_publicar)}` +
      ` · Por confirmar ${unidades(cuadre.por_confirmar_totales)} u = vencidas por cerrar ${unidades(totales.por_confirmar)}` +
      (fuera > 0 ? ` · El cuadre usa solo lo de dentro del horizonte: ${unidades(fuera)} u de fuera del horizonte no entran (los chips sí las cuentan).` : ""),
  };
}

/**
 * Cabecera de las llegadas de una fila: «Firme por recibir: 1 200 u · Posibles (sin OC): 800 u». 08j: el texto vale en los dos modos de «Incluir
 * compras sin OC» (las llegadas no dependen de él).
 */
export const textoCabeceraFila = (t: Pick<TotalesLlegadasApi, "firme_pendiente" | "posibles">): string =>
  `Firme por recibir: ${unidades(t.firme_pendiente)} u · Posibles (sin OC): ${unidades(t.posibles)} u`;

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

/** `nov-26` (es un mes) o, si se conoce el día, la fecha de pantalla `15-nov-26` (UX 7). */
export function textoFechaLlegada(l: Pick<LlegadaApi, "fecha_llegada" | "fecha_llegada_dia">): string {
  const conDia = l.fecha_llegada_dia && l.fecha_llegada_dia.slice(0, 7) === l.fecha_llegada ? l.fecha_llegada_dia : null;
  return conDia ? fechaPantalla(conDia) : mesCorto(l.fecha_llegada);
}

export type TonoEstadoLlegada = "marca" | "exito" | "alerta" | "aviso" | "neutro";

export const TONO_ESTADO_LLEGADA: Record<EstadoLlegada, TonoEstadoLlegada> = {
  negociacion: "neutro",
  propuesta: "neutro",
  aprobacion_jpa: "marca",
  aprobacion_sa: "marca",
  oc_sin_embarque: "marca",
  embarque_planificado: "marca",
  en_transito: "marca",
  retrasado: "aviso",
  vencida_por_cerrar: "alerta",
  recibida: "exito",
  cancelada: "neutro",
  desestimada: "alerta",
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

/**
 * Las opciones de los chips apagados por defecto: «Desestimadas y canceladas» (se piden a la API; 08h: las desestimadas antes de la OC y las
 * canceladas después, en un solo chip, §4.5) y recibidas de meses ya publicados.
 */
export type IncluirVista = { canceladas: boolean; recibidas: boolean };
export const INCLUIR_VACIO: IncluirVista = { canceladas: false, recibidas: false };

export function listaIncluir(i: IncluirVista): IncluirLlegadas[] {
  const xs: IncluirLlegadas[] = [];
  if (i.canceladas) xs.push("desestimadas", "canceladas");
  if (i.recibidas) xs.push("recibidas");
  return xs;
}

/** Llegadas que se pintan de una vez (como los totales); el resto con «Mostrar más». */
export const PAGINA_LLEGADAS = 50;
