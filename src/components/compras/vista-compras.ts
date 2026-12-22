import {
  ETIQUETA_ORIGEN_COMPRA,
  type AvisoLineaCompra,
  type AvisoRecepcion,
  type CompraApi,
  type EntregaLineaApi,
  type EtapaCompra,
  type LineaCompraApi,
  type Moneda,
  type OrigenCompra,
  type RecepcionLineaApi,
} from "@/lib/compras/tipos-api";
import { FILTROS_FORMA_PAGO, MONEDAS, ORIGENES_COMPRA, type FiltroFormaPago } from "@/lib/compras/tipos";
import type { FiltrosCompras } from "@/lib/compras/use-compras";
import { plural } from "@/lib/formato";
import { dinero, mesCorto, mesLargo, sumarMes, ultimoDiaDelMes, unidades } from "./formato";
import { embarquesDeCompra } from "./vista-agrupadores-compras";
import { escribirFiltrosCompartidos, esUuid, hayFiltrosAparteDelAlcance, leerFiltrosCompartidos, quitarFiltros, type Alcance } from "./filtros-compartidos";
import { consultaContextoHueco, leerContextoHueco, type ContextoHueco } from "./vista-hueco-compra";
import { conteosGrupoEtapa, enGrupoEtapa, etapaDeCompraApi, GRUPOS_ETAPA, grupoDeEstadoViejo, normalizarEtapas, ORDEN_ROTULO, rotuloCompra, type GrupoEtapa } from "./vista-etapas";
import { opcionesOrden as opcionesOrdenKit, textoSentidoOrden, type OpcionOrden } from "@/components/ui/orden-tarjetas-vista";

/**
 * Lógica de la pantalla Compras (`/compras/registro`, ficha 08 §4.4 y §4.7): parámetros de la URL, filtros, textos y valores por defecto
 * de «Confirmar ingreso», y los textos de los `confirm`. Pura. En `0.13.0` la pantalla es la lista y el detalle (cabecera, líneas, entregas
 * con su pendiente, recepciones e historial) más las acciones de admin y planner: importar la carga inicial, confirmar ingreso, quitar un
 * ingreso y cancelar. «Ingreso» es el nombre en pantalla de lo que la base y la API llaman recepción.
 */

export type ParametrosCompras = {
  /**
   * UX 3 (§3.1.1 y §4.2, decisiones 406 y 407): «Mis compras» (`mio=1`), «Todas» elegido a mano (`mio=0`) o sin elegir (`null`, rige
   * `alcanceInicial`). Se lee y se escribe con `filtros-compartidos.ts`. Es un filtro de presentación que se aplica en el navegador con `mia`
   * (`listaRegistro`): nunca viaja a `GET /api/compras` ni da permisos. Para quien no tiene el alcance se ignora, sin reescribir la URL.
   */
  mio: boolean | null;
  /** La compra abierta (detalle), o `null` para la lista. */
  compra: string | null;
  /**
   * 08h: etapas elegidas en el selector «Etapa» (vacío = todas), en el orden del catálogo `ETAPAS_COMPRA`. En la URL viajan separadas por coma
   * (`?etapa=negociacion,propuesta`). Se filtran en el navegador (la API devuelve la lista entera), así los chips cuentan sobre lo mismo.
   */
  etapas: EtapaCompra[];
  /**
   * 08h: el chip de etapa elegido (`?grupo=antes_oc`): Antes de la OC, Por aprobar por mí, OC emitida, Recibidas o Cerradas; `null` = todas.
   * El viejo `?estado=borrador` se lee como «Antes de la OC» (y cada estado suelto, como su grupo).
   */
  grupo: GrupoEtapa | null;
  /** 08h: `?sin_aprobacion=1`, solo las que llegaron a OC emitida sin JPA ni SA (carga inicial o anteriores a las etapas). */
  sinAprobacion: boolean;
  /** 08p (§4.3): `?forma_pago=`, solo las no canceladas sin forma de pago, cuyos pagos no cuadran o con avisos de fecha. Viaja al servidor. */
  formaPago: FiltroFormaPago | null;
  proveedor: string | null;
  origen: OrigenCompra | null;
  /** Mes de entrega (`aaaa-mm`): compras con alguna entrega entre `desde` y `hasta`, ambos incluidos. */
  desde: string | null;
  hasta: string | null;
  /** Ids del árbol de producto (compartidos con Huecos y Flujo, UX 3 §3.1) y de la marca; viajan al servidor. */
  genero: string | null;
  mundo: string | null;
  linea: string | null;
  marca: string | null;
  /** Ficha 08b: compras con alguna entrega asignada a este embarque (el viaje lo filtra la barra del viaje activo, que no vive en la URL). */
  embarque: string | null;
  porConfirmar: boolean;
  /** Ficha 08b-1b: solo compras con algún hito vencido (`proximo_hito=vencido` en la API; un ingreso «por confirmar» no cuenta). */
  hitosVencidos: boolean;
  q: string;
  importar: boolean;
  /** Ficha 08g: `?nueva=1` abre «Nueva compra» (captura manual; los tres roles). */
  nueva: boolean;
  /**
   * `?viaje=todos`: la lista ignora el viaje activo y muestra las compras de TODOS los viajes. Lo pone un enlace que debe cuadrar con un
   * conteo global (p. ej. «Ver sus compras» del proveedor). No cambia la preferencia del navegador: es solo de esta URL.
   */
  todosLosViajes: boolean;
  /** Orden elegido con un clic en el encabezado (`?orden=costo&dir=desc`); `null` = el de la API (fecha de compra y número, de la más nueva a la más antigua). */
  orden: OrdenCompras | null;
  /** `?mas_columnas=1`: muestra las columnas que la tabla oculta por defecto (`COLUMNAS_OCULTAS_COMPRAS`). */
  masColumnas: boolean;
  /**
   * Ficha 08i (§3.1): el contexto del hueco de «Comprar» (`hueco_*` y `volver`). Solo se lee con `nueva=1` o `compra=<id>` y solo se escribe con
   * ellos; en la lista se ignora. Es ayuda de pantalla: nunca un permiso ni un dato que viaje a la API. Toda transición que no sea «guardar la
   * compra nueva» lo limpia EXPLÍCITAMENTE (`hueco: null`).
   */
  hueco: ContextoHueco | null;
  /** El enlace traía `hueco_*` pero sin un `hueco_gml` válido: «Nueva compra» abre en blanco con un aviso. No se escribe en la URL. */
  huecoInvalido: boolean;
};

export const PARAMETROS_COMPRAS_VACIOS: ParametrosCompras = {
  mio: null,
  compra: null,
  etapas: [],
  grupo: null,
  sinAprobacion: false,
  formaPago: null,
  proveedor: null,
  origen: null,
  desde: null,
  hasta: null,
  genero: null,
  mundo: null,
  linea: null,
  marca: null,
  embarque: null,
  porConfirmar: false,
  hitosVencidos: false,
  q: "",
  importar: false,
  nueva: false,
  todosLosViajes: false,
  orden: null,
  masColumnas: false,
  hueco: null,
  huecoInvalido: false,
};

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export function leerParametrosCompras(get: (clave: string) => string | null): ParametrosCompras {
  const origen = get("origen");
  const uuidONulo = (k: string) => {
    const v = get(k);
    return esUuid(v) ? v : null;
  };
  // UX 3 (§3.1): `mio`, `genero`, `mundo` y `linea` con el contrato común (en el Registro no hay `agrupacion`: filtra por marca).
  const compartidos = leerFiltrosCompartidos(get, "registro");
  const mesONulo = (k: string) => {
    const v = get(k);
    return v !== null && MES.test(v) ? v : null;
  };
  const desde = mesONulo("desde");
  const hasta = mesONulo("hasta");
  const nueva = get("nueva") === "1";
  const compra = uuidONulo("compra");
  const hueco = nueva || compra !== null ? leerContextoHueco(get) : { contexto: null, invalido: false };
  return {
    mio: compartidos.mio,
    compra,
    etapas: normalizarEtapas((get("etapa") ?? "").split(",")),
    grupo: leerGrupo(get("grupo")) ?? grupoDeEstadoViejo(get("estado")),
    sinAprobacion: get("sin_aprobacion") === "1",
    formaPago: FILTROS_FORMA_PAGO.find((f) => f === get("forma_pago")) ?? null,
    proveedor: uuidONulo("proveedor"),
    origen: (ORIGENES_COMPRA as readonly string[]).includes(origen ?? "") ? (origen as OrigenCompra) : null,
    // Un rango al revés (`desde` después de `hasta`) se ignora entero: la API lo rechazaría con 400.
    desde: desde !== null && hasta !== null && desde > hasta ? null : desde,
    hasta: desde !== null && hasta !== null && desde > hasta ? null : hasta,
    genero: compartidos.genero,
    mundo: compartidos.mundo,
    linea: compartidos.linea,
    marca: uuidONulo("marca"),
    embarque: uuidONulo("embarque"),
    porConfirmar: get("por_confirmar") === "1",
    hitosVencidos: get("hitos_vencidos") === "1",
    q: get("q") ?? "",
    importar: get("importar") === "1",
    nueva,
    todosLosViajes: get("viaje") === "todos",
    orden: leerOrdenCompras(get("orden"), get("dir")),
    masColumnas: get("mas_columnas") === "1",
    hueco: hueco.contexto,
    huecoInvalido: hueco.invalido,
  };
}

/**
 * La consulta de la URL del Registro. Los compartidos van primero (UX 3 §3.1.1): `mio` tal como llegó o se eligió (si quien mira no tiene el
 * alcance se ignora al leer, pero no se reescribe la URL), y `genero`, `mundo` y `linea`.
 */
export function consultaCompras(p: ParametrosCompras): string {
  const q = new URLSearchParams();
  escribirFiltrosCompartidos(q, { mio: p.mio, genero: p.genero, mundo: p.mundo, linea: p.linea, agrupacion: null }, { ofreceAlcance: true });
  if (p.compra) q.set("compra", p.compra);
  if (p.etapas.length > 0) q.set("etapa", p.etapas.join(","));
  if (p.grupo) q.set("grupo", p.grupo);
  if (p.sinAprobacion) q.set("sin_aprobacion", "1");
  if (p.formaPago) q.set("forma_pago", p.formaPago);
  if (p.proveedor) q.set("proveedor", p.proveedor);
  if (p.origen) q.set("origen", p.origen);
  if (p.desde) q.set("desde", p.desde);
  if (p.hasta) q.set("hasta", p.hasta);
  if (p.marca) q.set("marca", p.marca);
  if (p.embarque) q.set("embarque", p.embarque);
  if (p.porConfirmar) q.set("por_confirmar", "1");
  if (p.hitosVencidos) q.set("hitos_vencidos", "1");
  if (p.q.trim() !== "") q.set("q", p.q);
  if (p.importar) q.set("importar", "1");
  if (p.nueva) q.set("nueva", "1");
  if (p.todosLosViajes) q.set("viaje", "todos");
  if (p.orden) {
    q.set("orden", p.orden.clave);
    if (p.orden.dir === "desc") q.set("dir", "desc");
  }
  if (p.masColumnas) q.set("mas_columnas", "1");
  if (p.hueco && (p.nueva || p.compra)) for (const [k, v] of consultaContextoHueco(p.hueco)) q.set(k, v);
  return q.toString();
}

/**
 * Lo que viaja al servidor; el texto libre, la etapa, el chip de etapa y «Sin aprobación» se aplican en el navegador (`comprasVisibles`), para
 * que los conteos de los chips salgan de la misma lista que se ve.
 */
export function filtrosCompras(p: ParametrosCompras): FiltrosCompras {
  return {
    proveedor_id: p.proveedor ?? undefined,
    origen: p.origen ?? undefined,
    llegada_desde: p.desde ?? undefined,
    llegada_hasta: p.hasta ?? undefined,
    genero_id: p.genero ?? undefined,
    mundo_id: p.mundo ?? undefined,
    linea_id: p.linea ?? undefined,
    marca_id: p.marca ?? undefined,
    embarque_id: p.embarque ?? undefined,
    por_confirmar: p.porConfirmar || undefined,
    proximo_hito: p.hitosVencidos ? "vencido" : undefined,
    forma_pago: p.formaPago ?? undefined,
  };
}

/** Lo que habilita «Quitar filtros» (UX 3 §4.4): algún filtro de la barra aparte del alcance; ni el viaje, ni el orden, ni las columnas cuentan. */
export const hayFiltrosCompras = (p: ParametrosCompras): boolean => hayFiltrosAparteDelAlcance("registro", p);

/**
 * «Quitar filtros» del Registro (UX 3 §4.4, decisión 412): suelta los filtros de la barra y conserva TAL CUAL el alcance (`mio`), el viaje
 * (`viaje=todos` o el activo), el orden y las columnas. La barra solo se pinta en la lista, donde `compra`, `nueva`, `importar` y el contexto
 * del hueco ya están vacíos, así que tampoco se nombran.
 */
export const quitarFiltrosCompras = (p: ParametrosCompras): ParametrosCompras => quitarFiltros("registro", p);

/**
 * Cuántos filtros de «Más filtros» están aplicados (UX 3 §4.3, punto 5): cada chip de seguimiento cuenta uno; la Etapa con algo elegido, uno;
 * Entrega desde y hasta juntas, uno; cada selector (Origen, Marca, Embarque, Género, Mundo, Línea), uno. Buscar, Proveedor y el chip de etapa
 * están a la vista y no cuentan.
 */
export function aplicadosMasFiltros(p: ParametrosCompras): number {
  return [
    p.porConfirmar,
    p.hitosVencidos,
    p.sinAprobacion,
    p.formaPago !== null,
    p.etapas.length > 0,
    p.desde !== null || p.hasta !== null,
    p.origen !== null,
    p.marca !== null,
    p.embarque !== null,
    p.genero !== null,
    p.mundo !== null,
    p.linea !== null,
  ].filter(Boolean).length;
}

/** Código X, número de OC, proveedor, referencia, nota y, desde la ficha 08b, viaje (código y nombre) y códigos de embarque; sin distinguir mayúsculas ni acentos. */
export function filtrarCompras(compras: readonly CompraApi[], q: string): CompraApi[] {
  const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es");
  const t = norm(q.trim());
  if (t === "") return [...compras];
  return compras.filter((c) => {
    const agrupadores = `${c.viaje?.codigo ?? ""} ${c.viaje?.nombre ?? ""} ${embarquesDeCompra(c)
      .map((e) => e.codigo)
      .join(" ")}`;
    return norm(`${c.numero} ${c.numero_oc ?? ""} ${c.proveedor.nombre} ${c.referencia ?? ""} ${c.nota ?? ""} ${agrupadores}`).includes(t);
  });
}

// ─── Filtro de etapa (08h §4.1) ───

const leerGrupo = (v: string | null): GrupoEtapa | null => ((GRUPOS_ETAPA as readonly string[]).includes(v ?? "") ? (v as GrupoEtapa) : null);

/** Las compras en alguna de las etapas elegidas (sin ninguna, todas). La etapa la da la API; sin ella se deriva de `estado`. */
export function filtrarPorEtapas<T extends Parameters<typeof etapaDeCompraApi>[0]>(compras: readonly T[], etapas: readonly EtapaCompra[]): T[] {
  if (etapas.length === 0) return [...compras];
  return compras.filter((c) => etapas.includes(etapaDeCompraApi(c)));
}

/**
 * Lo que filtra todo menos el chip de etapa: texto libre, selector «Etapa» y «Sin aprobación». Los conteos de los chips se calculan sobre esto
 * (así «Antes de la OC (3)» dice cuántas verías al pulsarlo).
 */
export function comprasParaChips(compras: readonly CompraApi[], p: Pick<ParametrosCompras, "q" | "etapas" | "sinAprobacion">): CompraApi[] {
  const xs = filtrarPorEtapas(filtrarCompras(compras, p.q), p.etapas);
  return p.sinAprobacion ? xs.filter((c) => c.sin_aprobacion === true) : xs;
}

// ─── Orden por columna ───

/** Columnas de la lista que se ordenan con un clic en el encabezado (la `clave` de cada columna de `ListaCompras`). */
export const CLAVES_ORDEN_COMPRAS = ["numero", "fecha", "proveedor", "viaje", "origen", "lineas", "unidades", "costo", "entregas", "recibidas", "estado", "cambio"] as const;
export type ClaveOrdenCompras = (typeof CLAVES_ORDEN_COMPRAS)[number];
export type OrdenCompras = { clave: ClaveOrdenCompras; dir: "asc" | "desc" };

/** Columnas que la tabla oculta por defecto y muestra con «Más columnas»: quién la creó y el último cambio, juntos en una columna compacta. */
export const COLUMNAS_OCULTAS_COMPRAS: readonly string[] = ["cambio"];

export function leerOrdenCompras(clave: string | null, dir: string | null): OrdenCompras | null {
  if (clave === null || !(CLAVES_ORDEN_COMPRAS as readonly string[]).includes(clave)) return null;
  return { clave: clave as ClaveOrdenCompras, dir: dir === "desc" ? "desc" : "asc" };
}

/** Primer clic en una columna: de menor a mayor; otro clic en la misma: de mayor a menor (y vuelta). */
export function siguienteOrdenCompras(actual: OrdenCompras | null, clave: ClaveOrdenCompras): OrdenCompras {
  if (actual?.clave === clave) return { clave, dir: actual.dir === "asc" ? "desc" : "asc" };
  return { clave, dir: "asc" };
}

/** Una opción del selector «Ordenar por» de las tarjetas del Registro en el celular (UX 5 §3.9). */
export type OpcionOrdenCompras = OpcionOrden<ClaveOrdenCompras>;

/**
 * UX 5 (§3.9): las opciones de «Ordenar por» en el celular, sacadas de **las mismas definiciones de columna** que pinta la tabla (ya filtradas
 * por «Más columnas»): las ordenables, en el orden de la tabla. Solo las que son clave de orden válida, así el selector y los encabezados no
 * se pueden desalinear. El puro vive en el kit (UX 6 §3.4.0); aquí se fija a las claves del Registro.
 */
export const opcionesOrden = (columnas: readonly { clave: string; titulo: string; ordenable?: boolean }[]): OpcionOrdenCompras[] =>
  opcionesOrdenKit(columnas, CLAVES_ORDEN_COMPRAS);

/** Texto del botón que invierte el orden en el celular (reexportado del kit, UX 6 §3.4.0). */
export { textoSentidoOrden };

/** ¿Se muestran las columnas ocultas? Sí si se pidieron o si la lista está ordenada por una de ellas (para que se vea por qué ese orden). */
export const mostrarMasColumnas = (p: Pick<ParametrosCompras, "masColumnas" | "orden">): boolean =>
  p.masColumnas || (p.orden !== null && COLUMNAS_OCULTAS_COMPRAS.includes(p.orden.clave));

/** Lo que cambia al pulsar «Más columnas» / «Menos columnas»: al ocultarlas se suelta un orden por una columna que deja de verse. */
export function alternarMasColumnas(p: Pick<ParametrosCompras, "masColumnas" | "orden">): Pick<ParametrosCompras, "masColumnas" | "orden"> {
  if (!mostrarMasColumnas(p)) return { masColumnas: true, orden: p.orden };
  return { masColumnas: false, orden: p.orden !== null && COLUMNAS_OCULTAS_COMPRAS.includes(p.orden.clave) ? null : p.orden };
}

type ValorOrden = string | number | null;

const compararTexto = (a: string, b: string): number => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
const compararValor = (a: string | number, b: string | number): number => (typeof a === "string" && typeof b === "string" ? compararTexto(a, b) : Number(a) - Number(b));

/** El valor por el que se ordena cada columna; `null` (sin viaje, sin entregas, sin cambios, sin costo) va siempre al final. */
function valorOrden(c: CompraApi, clave: ClaveOrdenCompras): ValorOrden {
  switch (clave) {
    case "numero":
      return c.numero;
    case "fecha":
      return c.fecha_compra;
    case "proveedor":
      return c.proveedor.nombre;
    case "viaje":
      return c.viaje?.codigo ?? null;
    case "origen":
      // Por el texto que se ve en la columna, no por el código.
      return ETIQUETA_ORIGEN_COMPRA[c.origen];
    case "lineas":
      return c.lineas.length;
    case "unidades":
      return c.totales.unidades;
    case "costo":
      return c.totales.costo;
    case "entregas":
      // Por la primera entrega (el mes `desde` de la columna).
      return c.llegadas?.desde ?? null;
    case "recibidas":
      return c.totales.recibidas;
    case "estado":
      // En el orden del recorrido (Negociación → … → OC emitida → Recibida → Cancelada → Desestimada), no alfabético.
      return ORDEN_ROTULO.indexOf(rotuloCompra(c).codigo);
    case "cambio":
      return c.modificada_por?.at ?? null;
  }
}

/**
 * Ordena la lista por una columna. Se hace en el navegador: `GET /api/compras` devuelve la lista entera, sin paginar. Reglas:
 * - los nulos van siempre al final, en los dos sentidos;
 * - empate: por número de compra de menor a mayor (y por id), en los dos sentidos, para que el orden sea estable;
 * - **Costo**: la lista no trae un monto en soles (ni tipo de cambio), así que no se mezclan monedas: primero las compras en soles y después
 *   las en dólares (orden de `MONEDAS`, fijo en los dos sentidos) y, dentro de cada moneda, por el monto en el sentido elegido.
 * Sin orden (`null`) devuelve una copia en el orden de la API.
 */
export function ordenarCompras(compras: readonly CompraApi[], orden: OrdenCompras | null): CompraApi[] {
  if (orden === null) return [...compras];
  const signo = orden.dir === "asc" ? 1 : -1;
  const desempate = (a: CompraApi, b: CompraApi) => compararTexto(a.numero, b.numero) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return [...compras].sort((a, b) => {
    const va = valorOrden(a, orden.clave);
    const vb = valorOrden(b, orden.clave);
    if (va === null || vb === null) return va === vb ? desempate(a, b) : va === null ? 1 : -1;
    if (orden.clave === "costo" && a.moneda !== b.moneda) return MONEDAS.indexOf(a.moneda) - MONEDAS.indexOf(b.moneda);
    return compararValor(va, vb) * signo || desempate(a, b);
  });
}

/** Lo que muestra la tabla: texto libre, etapa, chip de etapa y «Sin aprobación» (en el navegador) y el orden elegido, sobre la lista de la API. */
export function comprasVisibles(compras: readonly CompraApi[], p: Pick<ParametrosCompras, "q" | "etapas" | "grupo" | "sinAprobacion" | "orden">): CompraApi[] {
  const base = comprasParaChips(compras, p);
  const grupo = p.grupo;
  return ordenarCompras(grupo === null ? base : base.filter((c) => enGrupoEtapa(c, grupo)), p.orden);
}

// ─── «Mis compras» y la lista que se ve (UX 3 §4.2, decisiones 407 y 408) ───

/** Estado vacío con «Mis compras» (§4.2): el único texto; va con «Ver todas». */
/** El vacío del Registro con filtros (UX 3 §3.1.4): «Ninguna compra con esos filtros.», con «Quitar filtros» si hay algo aparte del alcance. */
export const TEXTO_VACIO_FILTROS = "Ninguna compra con esos filtros.";
/** El mismo, con el viaje activo filtrando la lista (08b). */
export const TEXTO_VACIO_FILTROS_VIAJE = "Ninguna compra con esos filtros en el viaje activo.";
export const TEXTO_VACIO_MIS_COMPRAS = "Ninguna compra con líneas en tus género-mundo con estos filtros.";

/** «Mis compras» = las compras con alguna línea en mis género-mundo (`mia`, que calcula el servidor con `compraEsMia`). */
export const filtrarPorAlcance = <T extends Pick<CompraApi, "mia">>(compras: readonly T[], alcance: Alcance): T[] =>
  alcance === "mias" ? compras.filter((c) => c.mia === true) : [...compras];

/**
 * La lista del Registro con el alcance efectivo, sobre la respuesta de la API:
 * - «Mis compras» se filtra antes que todo, así los chips de etapa cuentan sobre lo que se ve (§4.2);
 * - excepción, «Por aprobar por mí» (decisión 408): cuenta y filtra siempre sobre la lista SIN alcance, porque sale de la designación como
 *   aprobador y tiene que cuadrar con Inicio. Con ese chip elegido la lista no es «solo mías»;
 * - `deTodas`: el rótulo del chip añade «, de todas» mientras el alcance efectivo es «mias».
 */
export function listaRegistro(
  compras: readonly CompraApi[],
  p: Pick<ParametrosCompras, "q" | "etapas" | "grupo" | "sinAprobacion" | "orden">,
  alcance: Alcance,
): { visibles: CompraApi[]; conteos: Record<GrupoEtapa | "todas", number>; soloMias: boolean; deTodas: boolean } {
  const delAlcance = filtrarPorAlcance(compras, alcance);
  const porAprobar = p.grupo === "por_aprobar";
  const paraChips = comprasParaChips(delAlcance, p);
  const conteos = {
    ...conteosGrupoEtapa(paraChips),
    por_aprobar: comprasParaChips(compras, p).filter((c) => enGrupoEtapa(c, "por_aprobar")).length,
    todas: paraChips.length,
  };
  return { visibles: comprasVisibles(porAprobar ? compras : delAlcance, p), conteos, soloMias: alcance === "mias" && !porAprobar, deTodas: alcance === "mias" };
}

// ─── Estado y totales ───

export type TonoEstado = "marca" | "exito" | "alerta" | "neutro";

export const textoCosto = (c: Pick<CompraApi, "moneda" | "totales">): string => dinero(c.moneda, c.totales.costo);

/** UX 5 (§3.3): los totales del pie del Registro. `compras` no cuenta las canceladas, que van aparte en `canceladas`. */
export type TotalesCompras = {
  /** Compras que suman (todas menos las `cancelada`; los borradores sí). */
  compras: number;
  /** Compras con estado `cancelada` (incluye las desestimadas): no suman y se dicen aparte. */
  canceladas: number;
  /** De las que suman, las que siguen en `borrador` (se dicen: «de ellas N en borrador»). */
  enBorrador: number;
  /** De las que suman, las que no tienen ningún costo (`totales.costo` nulo): no suman 0 en silencio («N sin costo»). */
  sinCosto: number;
  unidades: number;
  recibidas: number;
  /** Costo por moneda, en el orden fijo de `MONEDAS`, solo las monedas que aparecen; nunca se suman monedas distintas. */
  costo: { moneda: Moneda; costo: number }[];
};

/**
 * UX 5 (§3.3, decisión 442): totales de **toda la lista filtrada** del Registro (no solo la tanda que se ve con «Mostrar más»). Deja fuera
 * de unidades, recibidas y costo las compras con estado `cancelada` (también las desestimadas) y las cuenta aparte; una cancelada con
 * recepciones queda `recibida` con saldo cerrado (decisión 56) y suma como cualquier recibida. Los borradores suman y se cuentan. El costo
 * se suma por moneda; una compra sin ningún costo se cuenta en `sinCosto`, y una con costo parcial suma lo que tiene (como su fila).
 */
export function totalesCompras(compras: readonly Pick<CompraApi, "estado" | "moneda" | "totales">[]): TotalesCompras {
  const t: TotalesCompras = { compras: 0, canceladas: 0, enBorrador: 0, sinCosto: 0, unidades: 0, recibidas: 0, costo: [] };
  const porMoneda = new Map<Moneda, number>();
  for (const c of compras) {
    if (c.estado === "cancelada") {
      t.canceladas += 1;
      continue;
    }
    t.compras += 1;
    if (c.estado === "borrador") t.enBorrador += 1;
    t.unidades += c.totales.unidades;
    t.recibidas += c.totales.recibidas;
    if (c.totales.costo === null) t.sinCosto += 1;
    else porMoneda.set(c.moneda, (porMoneda.get(c.moneda) ?? 0) + c.totales.costo);
  }
  t.costo = MONEDAS.filter((m) => porMoneda.has(m)).map((m) => ({ moneda: m, costo: porMoneda.get(m) as number }));
  return t;
}

/** «Total · 71 compras». */
export const textoTotalCompras = (t: Pick<TotalesCompras, "compras">): string => `Total · ${plural(t.compras, "compra", "compras")}`;

/** Lo que se dice debajo del total, solo lo que corresponda: «de ellas 5 en borrador», «sin 3 canceladas». */
export function notasTotalesCompras(t: Pick<TotalesCompras, "enBorrador" | "canceladas">): string[] {
  const notas: string[] = [];
  if (t.enBorrador > 0) notas.push(`de ellas ${unidades(t.enBorrador)} en borrador`);
  if (t.canceladas > 0) notas.push(`sin ${plural(t.canceladas, "cancelada", "canceladas")}`);
  return notas;
}

/**
 * Costo del total por moneda con `dinero` («S/ 4 500,00 · US$ 12 300,00»), con «· 2 sin costo» si alguna compra no tiene costo; si
 * ninguna lo tiene, solo «2 sin costo». Sin compras que sumen, «—».
 */
export function textoCostoTotales(t: Pick<TotalesCompras, "costo" | "sinCosto">): string {
  const partes = t.costo.map((c) => dinero(c.moneda, c.costo));
  if (t.sinCosto > 0) partes.push(`${unidades(t.sinCosto)} sin costo`);
  return partes.length > 0 ? partes.join(" · ") : "—";
}

/**
 * UX 5 (§3.9): la línea de totales encima de las tarjetas del Registro en el celular, con los mismos textos que el pie de la tabla:
 * «Total · 71 compras · 12 400 u · 3 100 recibidas · S/ 4 500,00 · US$ 12 300,00 · 2 sin costo». El costo se omite si no hay nada que decir
 * («—»). Las notas («de ellas 5 en borrador», «sin 3 canceladas») van aparte, con `notasTotalesCompras`.
 */
export function textoTotalesTarjetas(t: TotalesCompras): string {
  const costo = textoCostoTotales(t);
  return [textoTotalCompras(t), `${unidades(t.unidades)} u`, `${unidades(t.recibidas)} recibidas`, ...(costo === "—" ? [] : [costo])].join(" · ");
}

export function textoEntregas(c: Pick<CompraApi, "llegadas">): string {
  if (!c.llegadas) return "—";
  const { desde, hasta, entregas } = c.llegadas;
  return `${desde === hasta ? mesCorto(desde) : `${mesCorto(desde)} a ${mesCorto(hasta)}`} (${entregas})`;
}

/** Unidades de entregas vencidas que nadie confirmó (solo cuentan compras confirmadas). */
export function unidadesPorConfirmar(c: Pick<CompraApi, "estado" | "lineas">): number {
  if (c.estado !== "confirmada") return 0;
  return c.lineas.reduce((a, l) => a + l.entregas.filter((e) => e.vencida).reduce((b, e) => b + e.pendiente, 0), 0);
}

export const TEXTO_AVISO_LINEA: Record<AvisoLineaCompra, string> = {
  sin_reparto: "Sin reparto vigente: no cuenta en el flujo hasta que se apruebe uno en Marcas al barrer.",
  reparto_cambio: "Se aprobó un reparto nuevo: esta línea conserva el que tenía hasta que se aplique.",
  exceso: "Deja el IMI por encima del máximo en algún mes (informativo).",
  entrega_vencida: "Tiene entregas vencidas sin confirmar: el flujo las sigue esperando.",
  entrega_pasada: "Tiene una entrega en un mes ya publicado sin ingreso confirmado: quedará vencida.",
  miembro_resuelto: "Un miembro de la agrupación se resolvió automáticamente.",
  directo_con_regla:
    "Esta compra directa se suma a la reposición directa esperada. Si ya es parte de esa reposición habitual, se está contando dos veces: en ese caso no la registres o baja el % directo en Intercompany.",
  directo_sin_regla: "Compra directa de una marca intercompany sin regla vigente para ese GML.",
};

export const TEXTO_AVISO_RECEPCION: Record<AvisoRecepcion, string> = {
  recepcion_en_mes_cerrado: "Mes ya publicado: no suma al flujo futuro y la conciliación la contrasta con el inventario.",
  recibida_futura: "Mes sin publicar: suma al flujo en ese mes.",
  recepcion_sin_respaldo: "El inventario publicado no muestra este ingreso.",
  recepcion_sobre_saldo_cancelado: "Ingreso tardío sobre el saldo que se había cancelado.",
};

/** Estado de una entrega para la tabla del detalle. */
export function estadoEntrega(e: Pick<EntregaLineaApi, "vencida" | "pendiente" | "asignadas" | "canceladas" | "unidades">): { texto: string; tono: TonoEstado } {
  if (e.vencida) return { texto: "Vencida · por confirmar", tono: "alerta" };
  if (e.pendiente === 0 && e.canceladas > 0) return { texto: "Saldo cancelado", tono: "neutro" };
  if (e.pendiente === 0) return { texto: "Recibida", tono: "exito" };
  if (e.asignadas > 0) return { texto: "Parcial", tono: "marca" };
  return { texto: "Pendiente", tono: "neutro" };
}

/** Descripción de dónde cae una línea: la ruta GML(E) de una específica o «al barrer» con su alcance en un lote. */
export function descripcionLinea(l: LineaCompraApi): string {
  if (l.tipo === "especifica") return l.ruta ?? "—";
  if (l.tipo === "barrer_marca") {
    const a = l.alcance;
    const partes = a ? [...a.generos, ...a.mundos, ...a.lineas] : [];
    return partes.length > 0 ? `al barrer · alcance ${partes.join(", ")}` : "al barrer · todos los GML de la marca";
  }
  return "mezcla de varias marcas";
}

/** Lo que se puede confirmar como ingresado en una línea: todo lo que no está recibido (con saldo cerrado, hasta lo cancelado). */
export const unidadesConfirmables = (l: Pick<LineaCompraApi, "unidades" | "unidades_recibidas">): number => Math.max(0, l.unidades - l.unidades_recibidas);

// ─── Confirmar ingreso: valores por defecto (ficha 08 §4.4) ───

/** Mes X por defecto: el que sugiere la conciliación; si no hay, el de la entrega; si la entrega es futura, el mes en curso. Nunca antes de la compra. */
export function mesPorDefectoIngreso(p: { entrega: Pick<EntregaLineaApi, "periodo" | "sugerencia"> | null; fechaCompra: string; hoyMes: string; kPrima?: string | null }): string {
  const base = p.entrega?.sugerencia?.periodo ?? (p.entrega && p.entrega.periodo <= p.hoyMes ? p.entrega.periodo : p.hoyMes);
  const minimo = minimoIngreso(p.fechaCompra, p.kPrima ?? null);
  return base < minimo ? minimo : base;
}

/** 08e (decisión 253): el primer mes que admite «Confirmar ingreso»: el de la compra y, con `k'`, el siguiente al último mes cargado. */
export function minimoIngreso(fechaCompra: string, kPrima: string | null): string {
  const compra = fechaCompra.slice(0, 7);
  if (kPrima === null) return compra;
  const abierto = sumarMes(kPrima, 1);
  return abierto > compra ? abierto : compra;
}

/** Fecha del ingreso por defecto: hoy si X es el mes en curso, el último día de X si ya pasó y el primero si es futuro. */
export function fechaPorDefectoIngreso(mes: string, hoyFecha: string): string {
  const hoyMes = hoyFecha.slice(0, 7);
  if (mes === hoyMes) return hoyFecha;
  return mes < hoyMes ? ultimoDiaDelMes(mes) : `${mes}-01`;
}

/** Los meses que ofrece el selector: de la compra a seis meses después de hoy (o después de la entrega, si es más tarde). */
export function mesesParaIngreso(p: { fechaCompra: string; hoyMes: string; hastaMin?: string; kPrima?: string | null }): string[] {
  const desde = minimoIngreso(p.fechaCompra, p.kPrima ?? null);
  const hasta = [sumarMes(p.hoyMes, 6), p.hastaMin ?? ""].reduce((a, b) => (b > a ? b : a));
  const salida: string[] = [];
  for (let m = desde; m <= hasta && salida.length < 120; m = sumarMes(m, 1)) salida.push(m);
  return salida;
}

// ─── Textos de los `confirm` (acciones destructivas o que cambian el flujo) ───

/** Lo que se va a registrar, en una frase: la usa el diálogo de Confirmar ingreso (meses posteriores al último cargado, 08e). */
export function resumenIngreso(numeroCompra: string, numeroLinea: number | null, unidadesIngreso: number, mes: string): string {
  return `${unidades(unidadesIngreso)} u de ${numeroCompra}${numeroLinea !== null && numeroLinea > 0 ? `, línea ${numeroLinea}` : ""}, como ingresadas en ${mesLargo(mes)}, a tu nombre`;
}

export function textoConfirmarQuitar(c: Pick<CompraApi, "numero">, numeroLinea: number, r: Pick<RecepcionLineaApi, "unidades" | "recibida_periodo">): string {
  return `Quitar el ingreso de ${unidades(r.unidades)} u de ${mesLargo(r.recibida_periodo)} de ${c.numero}, línea ${numeroLinea}. Esas unidades vuelven a esperarse en el flujo; queda en el historial.`;
}

/** El `confirm` de cancelar: sin ingresos se cancela entera; con ingresos se cierra el saldo y la compra queda recibida (§0.11). */
export function textoConfirmarCancelar(c: Pick<CompraApi, "numero" | "totales" | "lineas">): string {
  const recibidas = c.totales.recibidas;
  if (recibidas <= 0) return `Se cancela ${c.numero}: dejará de contar en el flujo y ya no se podrá modificar. Queda en el historial.`;
  const saldo = c.lineas.reduce((a, l) => a + Math.max(0, l.unidades - l.unidades_recibidas - l.unidades_canceladas), 0);
  return `${c.numero} tiene ${unidades(recibidas)} u confirmadas de ${unidades(c.totales.unidades)}: se cancela el saldo de ${unidades(saldo)} u y la compra queda como recibida parcialmente. Los ingresos siguen valiendo.`;
}

/** Etiqueta corta de un aviso de línea (la lista de compras); el texto completo va en el detalle. */
export const ETIQUETA_CORTA_AVISO_LINEA: Record<AvisoLineaCompra, string> = {
  sin_reparto: "Sin reparto",
  reparto_cambio: "Reparto nuevo",
  exceso: "Exceso",
  entrega_vencida: "Entrega vencida",
  entrega_pasada: "Entrega pasada",
  miembro_resuelto: "Miembro resuelto",
  directo_con_regla: "Directo con regla",
  directo_sin_regla: "Directo sin regla",
};
