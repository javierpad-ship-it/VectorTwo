import type { HuecosApi, Senal, TarjetaHuecoApi } from "@/lib/flujo/tipos-api";
import type { Rol } from "@/lib/auth/roles";
import { nombreMes, unidades } from "./formato";
import {
  aFlujo,
  alcanceInicial,
  avisoSenalNoViaja,
  catalogoDeHuecos,
  deHuecos,
  escribirFiltrosCompartidos,
  escribirIncluyeSinOc,
  leerFiltrosCompartidos,
  leerIncluyeSinOc,
  normalizarCascada,
  type Alcance,
  type CatalogoFiltros,
  type FiltrosCompartidos,
  type LecturaFiltros,
} from "./filtros-compartidos";

/**
 * Lógica de la pantalla Huecos (`/compras`, ficha 08 §4.2): parámetros de la URL, filtros y textos de la tarjeta. Pura. Los filtros de
 * alcance («Mis líneas»), estado y de género, mundo, línea y agrupación se aplican en el navegador sobre las tarjetas que ya llegaron
 * (`GET /api/flujo/huecos` trae todas, hasta 0,4 MB): así los chips responden al instante y el comprador abre en «Mis líneas» sin una
 * segunda lectura. Solo `meses` (los próximos N meses del saldo) viaja al servidor porque cambia las cifras.
 *
 * UX 3 (§3.1, decisiones 404 a 406): los filtros compartidos (`mio`, `genero`, `mundo`, `linea`, `agrupacion`) se leen y escriben con
 * `filtros-compartidos.ts`, por id. `mio` tiene tres estados (`null` = sin elegir: rige `alcanceInicial`). Los enlaces viejos por nombre y con
 * `alcance=` se leen aparte (`leerLecturaHuecos`) y se resuelven con el catálogo leído (`normalizarCascada`).
 */

export type AlcanceHuecos = Alcance;
export type EstadoHuecos = "todos" | "falta" | "exceso" | "por_confirmar";

export const ORDEN_ESTADO: readonly EstadoHuecos[] = ["falta", "exceso", "por_confirmar", "todos"];
export const ETIQUETA_ESTADO: Record<EstadoHuecos, string> = { falta: "Falta", exceso: "Exceso", por_confirmar: "Por confirmar", todos: "Todos" };

/** Opciones del selector «próximos N meses» (más el valor de los parámetros, si es otro). */
export const OPCIONES_MESES = [3, 6, 9, 12] as const;

export type ParametrosHuecos = FiltrosCompartidos & {
  estado: EstadoHuecos;
  /** `null` = `parametros.meses_tarjeta`. */
  meses: number | null;
  /**
   * 08j (decisión 469): «Incluir compras sin OC». Como `meses`, viaja al servidor porque cambia las cifras: un hueco cubierto por una compra sin
   * OC deja de ser hueco. Solo apagado se escribe (`sin_oc=0`); «Quitar filtros» no lo toca.
   */
  incluyeSinOc: boolean;
};

export const PARAMETROS_HUECOS_VACIOS: ParametrosHuecos = { mio: null, estado: "todos", meses: null, genero: null, mundo: null, linea: null, agrupacion: null, incluyeSinOc: true };

type PropiosHuecos = Pick<ParametrosHuecos, "estado" | "meses" | "incluyeSinOc">;

/** Los propios de Huecos (§3.1.2): `estado`, `meses` y, desde 08j, `sin_oc`. */
function leerPropios(get: (clave: string) => string | null): PropiosHuecos {
  const estado = get("estado");
  const meses = Number(get("meses"));
  return {
    estado: ORDEN_ESTADO.includes(estado as EstadoHuecos) ? (estado as EstadoHuecos) : "todos",
    meses: Number.isInteger(meses) && meses >= 1 && meses <= 24 ? meses : null,
    incluyeSinOc: leerIncluyeSinOc(get),
  };
}

/**
 * La lectura completa de la URL de Huecos: los parámetros (ids) y, aparte, la compatibilidad de §3.1.3 (lo que llegó por nombre o como
 * `alcance=`), pendiente de resolver con el catálogo (`normalizarCascada`, que solo corre con el catálogo leído).
 */
export function leerLecturaHuecos(get: (clave: string) => string | null): { lectura: LecturaFiltros; propios: PropiosHuecos } {
  return { lectura: leerFiltrosCompartidos(get, "huecos"), propios: leerPropios(get) };
}

/** Los parámetros de la URL: compartidos por id (lo que llegó por nombre queda fuera hasta resolverlo) y los propios. */
export function leerParametrosHuecos(get: (clave: string) => string | null): ParametrosHuecos {
  const { lectura, propios } = leerLecturaHuecos(get);
  return { mio: lectura.mio, genero: lectura.genero, mundo: lectura.mundo, linea: lectura.linea, agrupacion: lectura.agrupacion, ...propios };
}

/**
 * La consulta de Huecos: compartidos primero (con `escribirFiltrosCompartidos`; `mio` solo si se eligió y la pantalla ofrece el alcance) y
 * después `sin_oc=0` (solo apagado, 08j), `estado` y `meses`. Nunca escribe nombres ni `alcance`.
 */
export function consultaHuecos(p: ParametrosHuecos, { ofreceAlcance = true }: { ofreceAlcance?: boolean } = {}): string {
  const q = new URLSearchParams();
  escribirFiltrosCompartidos(q, p, { ofreceAlcance });
  escribirIncluyeSinOc(q, p.incluyeSinOc);
  if (p.estado !== "todos") q.set("estado", p.estado);
  if (p.meses !== null) q.set("meses", String(p.meses));
  return q.toString();
}

/** El alcance que rige (`alcanceInicial`, decisiones 28, 279 y 406): sin GM asignados, o para admin y planner, siempre «Todas». */
export function alcanceEfectivo(p: Pick<ParametrosHuecos, "mio">, rol: Rol, combinaciones: number): AlcanceHuecos {
  return alcanceInicial(rol, combinaciones, p.mio).alcance;
}

/**
 * El catálogo de Huecos para normalizar (§3.1.4, decisión 405): solo el de una respuesta leída con éxito. Mientras carga (`datos` `null`) o
 * tras un error, `null`: no se resuelve ni se quita nada y la URL no se reescribe.
 */
export function catalogoHuecosLeido(h: { datos: Pick<HuecosApi, "catalogo"> | null; error: string | null }): CatalogoFiltros | null {
  return h.datos && h.error === null ? catalogoDeHuecos(h.datos.catalogo) : null;
}

/** La URL de Huecos resuelta: los parámetros que rigen, los avisos de lo quitado y, si cambió algo, la consulta nueva (una sola vez). */
export type UrlHuecosResuelta = { parametros: ParametrosHuecos; avisos: string[]; reescribir: string | null };

/**
 * Lee la URL de Huecos y la normaliza con el catálogo leído (§3.1.3 y §3.1.4): `alcance=` pasa a `mio`, un nombre conocido se cambia por su
 * id y uno desconocido se quita con aviso; un UUID bien formado se conserva siempre (sin cascada: el catálogo de Huecos es parcial). Con
 * `catalogo` `null` devuelve los ids de la URL tal cual, sin avisos y sin reescribir. `reescribir` ya no lleva nombres ni `alcance`, y lleva
 * `mio` solo con `ofreceAlcance` (como `consultaHuecos`): un planner con `?alcance=mias` termina sin `mio`, no con `?mio=1`.
 */
export function resolverUrlHuecos(
  get: (clave: string) => string | null,
  catalogo: CatalogoFiltros | null,
  { ofreceAlcance = true }: { ofreceAlcance?: boolean } = {},
): UrlHuecosResuelta {
  const { lectura, propios } = leerLecturaHuecos(get);
  const n = normalizarCascada(lectura, catalogo, { cascada: false });
  const parametros: ParametrosHuecos = { mio: n.f.mio, genero: n.f.genero, mundo: n.f.mundo, linea: n.f.linea, agrupacion: n.f.agrupacion, ...propios };
  return { parametros, avisos: n.avisos, reescribir: n.cambio ? consultaHuecos(parametros, { ofreceAlcance }) : null };
}

/**
 * El `meses` que se escribe al elegir en «Próximos meses»: `null` si coincide con `meses_tarjeta` de Parámetros (la URL queda sin `meses` y
 * Huecos mide como el Flujo, así el menú puede llevar «Falta» y «Exceso», `hrefConFiltros`); si no, el elegido. Sin Parámetros todavía, el elegido.
 */
export function mesesDeSelector(elegido: number, mesesTarjeta: number | null): number | null {
  return mesesTarjeta !== null && elegido === mesesTarjeta ? null : elegido;
}

/**
 * «Flujo mensual» de la cabecera (§3.2.2 punto 1): el Flujo con los compartidos y la señal (`estado` → `solo`) solo si Huecos mide con los
 * meses de Parámetros (§3.2.1); si no, `aviso` explica por qué no pasa. Sin `mesesTarjeta` todavía (cargando), «Falta» y «Exceso» no viajan
 * y no se avisa. `consulta` sirve también para «Ver flujo» de cada tarjeta (`enlaceFila`).
 */
export function haciaFlujo(p: ParametrosHuecos, mesesTarjeta: number | null): { href: string; consulta: string; aviso: string | null } {
  const consulta = aFlujo(deHuecos(p, mesesTarjeta ?? Number.NaN));
  return {
    href: consulta === "" ? "/compras/flujo" : `/compras/flujo?${consulta}`,
    consulta,
    aviso: mesesTarjeta === null ? null : avisoSenalNoViaja(p, mesesTarjeta),
  };
}

// ─── Capa de vista: tarjetas con el catálogo resuelto ───

/**
 * Una tarjeta de Huecos lista para la pantalla: los índices de `catalogo` ya resueltos a ids y nombres, y los campos opcionales del
 * contrato compacto (ausente = `0` / `null`) ya con su valor. Toda función de vista (filtros, conteos, opciones, textos) trabaja sobre
 * este tipo: el catálogo se resuelve UNA vez, en `aplanarTarjetas`.
 */
export type TarjetaVista = {
  clave: string;
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  /** UX 3 (§3.4.2): los ids del nodo, del catálogo; `null` en un nodo sin nombre (el `"—"`), que el filtro por id ignora. */
  genero_id: string | null;
  mundo_id: string | null;
  linea_id: string | null;
  genero: string;
  mundo: string;
  linea: string;
  equivalencia: string | null;
  agrupacion_marca: string;
  responsable: { perfil_id: string; nombre: string } | null;
  mia: boolean;
  stock_cd: number;
  stock_total: number;
  senal: Senal;
  saldo_n_meses: number;
  imi_k: number | null;
  en_camino: number;
  primer_mes_falta: string | null;
  exceso_desde: string | null;
  por_confirmar: number;
  posible_doble_conteo: number;
  saldo_primer_mes: number;
  exceso_primer_mes: number;
  en_camino_primer_mes: { periodo: string; unidades: number } | null;
  falta_desde: string | null;
  subflujos: NonNullable<TarjetaHuecoApi["subflujos_resumen"]>;
  /** 07k §4.4: Δ de la demanda del horizonte frente a la foto de referencia de la viva (ausente o 0 si no cambió). */
  cambio_vs_foto_u?: number;
  /** 07k §4.4: su registro vigente todavía es una propuesta sin decidir. */
  sin_decidir?: boolean;
};

const claveDe = (gml: string, eq: string | null, agr: string): string => `${gml}|${eq ?? ""}|${agr}`;

/** Resuelve el catálogo de la respuesta una sola vez y devuelve las tarjetas en el mismo orden (saldo descendente). */
export function aplanarTarjetas(h: Pick<HuecosApi, "catalogo" | "tarjetas">): TarjetaVista[] {
  const c = h.catalogo;
  return h.tarjetas.map((t) => {
    const nodo = c.nodos[t.nodo];
    const agr = c.agrupaciones[t.agrupacion];
    const r = t.resumen;
    const d = t.detalle;
    return {
      clave: claveDe(nodo.gml_id, nodo.equivalencia_id ?? null, agr.id),
      gml_id: nodo.gml_id,
      equivalencia_id: nodo.equivalencia_id ?? null,
      agrupacion_marca_id: agr.id,
      genero_id: c.ids?.generos[nodo.genero] ?? null,
      mundo_id: c.ids?.mundos[nodo.mundo] ?? null,
      linea_id: c.ids?.lineas[nodo.linea] ?? null,
      genero: c.generos[nodo.genero],
      mundo: c.mundos[nodo.mundo],
      linea: c.lineas[nodo.linea],
      equivalencia: nodo.equivalencia ?? null,
      agrupacion_marca: agr.nombre,
      responsable: c.responsables[`${nodo.genero}|${nodo.mundo}`] ?? null,
      mia: t.mia ?? false,
      stock_cd: t.stock_k.cd,
      stock_total: t.stock_k.total,
      senal: r.senal,
      saldo_n_meses: r.saldo_n_meses,
      imi_k: r.imi_k ?? null,
      en_camino: r.en_camino ?? 0,
      primer_mes_falta: r.primer_mes_falta ?? null,
      exceso_desde: r.exceso_desde ?? null,
      por_confirmar: r.por_confirmar ?? 0,
      posible_doble_conteo: r.posible_doble_conteo ?? 0,
      saldo_primer_mes: d.saldo_primer_mes ?? 0,
      exceso_primer_mes: d.exceso_primer_mes ?? 0,
      en_camino_primer_mes: d.en_camino_primer_mes ?? null,
      falta_desde: d.falta_desde ?? null,
      subflujos: t.subflujos_resumen ?? [],
      cambio_vs_foto_u: t.cambio_vs_foto_u ?? 0,
      sin_decidir: t.sin_decidir === true,
    };
  });
}

/**
 * Enlace al flujo de la fila (abre su detalle). Con `filtros` (la consulta de `aFlujo`, UX 3 §3.2.2 punto 3), la fila va con los filtros de la
 * lista para que «← Volver a la lista» del detalle vuelva a la lista filtrada: los compartidos primero y la fila después.
 */
export function enlaceFila(t: Pick<TarjetaVista, "gml_id" | "equivalencia_id" | "agrupacion_marca_id">, filtros = ""): string {
  const q = new URLSearchParams(filtros);
  for (const k of ["gml", "agr", "eq"]) q.delete(k);
  q.set("gml", t.gml_id);
  q.set("agr", t.agrupacion_marca_id);
  if (t.equivalencia_id) q.set("eq", t.equivalencia_id);
  return `/compras/flujo?${q.toString()}`;
}

// ─── Filtros ───

type FiltrosTarjeta = Pick<ParametrosHuecos, "genero" | "mundo" | "linea" | "agrupacion">;

/** Sin filtro, todo pasa; con filtro, solo el mismo id (un id `null` del catálogo, el nodo sin nombre, nunca coincide). */
const coincide = (valor: string | null, filtro: string | null) => filtro === null || (valor !== null && valor === filtro);

/**
 * Género, mundo, línea y agrupación, por id (UX 3). La línea de una unidad GMLE se compara por la línea del nodo. Un id que no está en
 * ninguna tarjeta deja la lista vacía: se conserva igual (405).
 */
export function filtrarPorArbol(ts: readonly TarjetaVista[], f: FiltrosTarjeta): TarjetaVista[] {
  return ts.filter((t) => coincide(t.genero_id, f.genero) && coincide(t.mundo_id, f.mundo) && coincide(t.linea_id, f.linea) && coincide(t.agrupacion_marca_id, f.agrupacion));
}

export function cumpleEstado(t: TarjetaVista, estado: EstadoHuecos): boolean {
  switch (estado) {
    case "falta":
      // «Falta» incluye el quiebre: en los dos casos hay que comprar.
      return t.senal === "falta" || t.senal === "quiebre";
    case "exceso":
      return t.senal === "exceso";
    case "por_confirmar":
      return t.por_confirmar > 0;
    default:
      return true;
  }
}

export function filtrarTarjetas(ts: readonly TarjetaVista[], p: ParametrosHuecos, alcance: AlcanceHuecos): TarjetaVista[] {
  return filtrarPorArbol(ts, p).filter((t) => (alcance === "todas" || t.mia) && cumpleEstado(t, p.estado));
}

/** Cuántas tarjetas hay por estado, con el alcance y el árbol ya aplicados (para los conteos de los chips). */
export function contarPorEstado(ts: readonly TarjetaVista[], p: ParametrosHuecos, alcance: AlcanceHuecos): Record<EstadoHuecos, number> {
  const base = filtrarPorArbol(ts, p).filter((t) => alcance === "todas" || t.mia);
  return {
    todos: base.length,
    falta: base.filter((t) => cumpleEstado(t, "falta")).length,
    exceso: base.filter((t) => cumpleEstado(t, "exceso")).length,
    por_confirmar: base.filter((t) => cumpleEstado(t, "por_confirmar")).length,
  };
}

export type OpcionHuecos = { id: string; nombre: string };

/** Opciones por id, sin repetir y ordenadas por nombre; las de id `null` (nodo sin nombre) no se ofrecen. */
function opcionesDe(pares: Iterable<[string | null, string]>): OpcionHuecos[] {
  const m = new Map<string, string>();
  for (const [id, nombre] of pares) if (id !== null && !m.has(id)) m.set(id, nombre);
  return [...m.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** Opciones en cascada, por id: los mundos del género elegido, las líneas de ese género y mundo; las agrupaciones, todas las vistas. */
export function opcionesHuecos(ts: readonly TarjetaVista[], p: Pick<ParametrosHuecos, "genero" | "mundo">) {
  const porGenero = ts.filter((t) => coincide(t.genero_id, p.genero));
  const porMundo = porGenero.filter((t) => coincide(t.mundo_id, p.mundo));
  return {
    generos: opcionesDe(ts.map((t) => [t.genero_id, t.genero])),
    mundos: opcionesDe(porGenero.map((t) => [t.mundo_id, t.mundo])),
    lineas: opcionesDe(porMundo.map((t) => [t.linea_id, t.linea])),
    agrupaciones: opcionesDe(ts.map((t) => [t.agrupacion_marca_id, t.agrupacion_marca])),
  };
}

// ─── Textos de la tarjeta ───

/** Rótulo del saldo: `Saldo oct–mar` (de `k'+1` al mes `N`). `periodos` = `[k', k'+1 … H]`. */
export function rotuloSaldo(periodos: readonly string[], meses: number): string {
  const primero = periodos[1];
  const ultimo = periodos[Math.min(meses, periodos.length - 1)];
  if (!primero || !ultimo) return "Saldo por comprar";
  return primero === ultimo ? `Saldo ${nombreMes(primero)}` : `Saldo ${nombreMes(primero)}–${nombreMes(ultimo)}`;
}

/** La frase de pie de tarjeta: lo que falta, lo que sobra o por qué no hay cifras. */
export function fraseTarjeta(t: TarjetaVista, meses: number): string {
  switch (t.senal) {
    case "sin_curva":
      return "Venta anual proyectada sin repartir por mes: no se calcula el IMI.";
    case "sin_demanda":
      return "Sin venta proyectada en el horizonte.";
    case "exceso":
      return t.exceso_desde ? `exceso desde ${nombreMes(t.exceso_desde)}: ${unidades(t.exceso_primer_mes)} u` : "El stock supera el tope.";
    case "falta":
    case "quiebre": {
      const mes = t.primer_mes_falta;
      const cabeza = t.senal === "quiebre" ? "quiebre: el stock se agota" : "falta";
      if (!mes) return `${cabeza} en los próximos ${meses} meses`;
      const desde = t.falta_desde && t.falta_desde !== mes ? ` y desde ${nombreMes(t.falta_desde)}` : "";
      return `${cabeza} en ${nombreMes(mes)} (${unidades(t.saldo_primer_mes)})${desde}`;
    }
    default:
      return `Sin faltas en los próximos ${meses} meses.`;
  }
}

/** `500 u` y el primer mes en que llega (`nov`); `0 u` sin detalle si no hay nada en camino. */
export function textoEnCamino(t: TarjetaVista): { cifra: string; detalle: string | null } {
  if (t.en_camino <= 0) return { cifra: "0 u", detalle: null };
  const mes = t.en_camino_primer_mes;
  return { cifra: `${unidades(t.en_camino)} u`, detalle: mes ? nombreMes(mes.periodo) : null };
}
