import { dinero, mesCorto, unidades } from "@/components/compras/formato";
import { VIAJE_TODOS } from "@/components/compras/agrupadores/vista-agrupadores";
import { esUuid, escribirIncluyeSinOc, leerIncluyeSinOc } from "@/components/compras/filtros-compartidos";
import type { OpcionFiltro } from "@/components/compras/barra-filtros";
import { fechaPantalla, formatearNumero, plural } from "@/lib/formato";
import {
  SIN_VIAJE,
  type AvisosProforma,
  type Cifras,
  type FilaProformaApi,
  type FiltrosProforma,
  type Moneda,
  type ProformaAgregada,
  type TallasCompra,
} from "@/lib/proformas/tipos-api";

/**
 * La URL y los textos de Proformas (ficha 08q §5). PURO: sin React ni red. Aquí NO se suma nada: las cifras salen de `agregarProforma`, y los
 * soles y los dólares van siempre en renglones o columnas distintas (R-2).
 */

export const RUTA_PROFORMAS = "/compras/proformas";
export const ROTULO_SIN_VIAJE = "Sin viaje";
export const ROTULO_LOTE_BARRER = "Lote al barrer";

// ─── Parámetros de la URL (§5.1) ───

export type VistaProformas = "viajes" | "interna";
export type AgruparProformas = "viaje" | "proveedor";

export type ParametrosProformas = {
  vista: VistaProformas;
  agrupar: AgruparProformas;
  /** Un uuid, `sin_viaje`, `todos` o `null` = ausente: en Compras por viaje, todos; en la interna, el viaje activo. */
  viaje: string | null;
  proveedor: string | null;
  desde: string | null;
  hasta: string | null;
  q: string;
  incluirSinOc: boolean;
};

export const PARAMETROS_PROFORMAS_VACIOS: ParametrosProformas = {
  vista: "viajes",
  agrupar: "viaje",
  viaje: null,
  proveedor: null,
  desde: null,
  hasta: null,
  q: "",
  incluirSinOc: true,
};

/**
 * `aaaa-mm-dd` de un día que existe, desde el año 2000; si no, `null`. El tope de abajo no es solo limpieza: al teclear «2026» en un campo de
 * fecha el navegador entrega antes los años 0002, 0020 y 0202, que dejarían la pantalla vacía por un instante.
 */
export function fechaDeUrl(v: string | null): string | null {
  if (v === null || !/^[2-9]\d{3}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

/** Lo mal formado se ignora, como si no estuviera. */
export function leerParametrosProformas(get: (clave: string) => string | null): ParametrosProformas {
  const viaje = get("viaje");
  const proveedor = get("proveedor");
  return {
    vista: get("vista") === "interna" ? "interna" : "viajes",
    agrupar: get("agrupar") === "proveedor" ? "proveedor" : "viaje",
    viaje: viaje === VIAJE_TODOS || viaje === SIN_VIAJE || esUuid(viaje) ? viaje : null,
    proveedor: esUuid(proveedor) ? proveedor : null,
    desde: fechaDeUrl(get("desde")),
    hasta: fechaDeUrl(get("hasta")),
    // Tal cual, con su espacio final: recortarla borraría el espacio recién escrito al volver de la URL al campo.
    q: get("q") ?? "",
    incluirSinOc: leerIncluyeSinOc(get),
  };
}

/** Solo escribe lo que no es el valor por defecto. */
export function consultaProformas(p: ParametrosProformas): string {
  const q = new URLSearchParams();
  if (p.vista === "interna") q.set("vista", "interna");
  if (p.agrupar === "proveedor") q.set("agrupar", "proveedor");
  if (p.viaje !== null) q.set("viaje", p.viaje);
  if (p.proveedor !== null) q.set("proveedor", p.proveedor);
  if (p.desde !== null) q.set("desde", p.desde);
  if (p.hasta !== null) q.set("hasta", p.hasta);
  if (p.q.trim() !== "") q.set("q", p.q);
  escribirIncluyeSinOc(q, p.incluirSinOc);
  return q.toString();
}

export function hrefProformas(p: ParametrosProformas): string {
  const q = consultaProformas(p);
  return q === "" ? RUTA_PROFORMAS : `${RUTA_PROFORMAS}?${q}`;
}

/** «Proforma del viaje», desde el detalle de un viaje: la interna de ese viaje, sin tocar el viaje activo. */
export const hrefProformaDeViaje = (viajeId: string): string => hrefProformas({ ...PARAMETROS_PROFORMAS_VACIOS, vista: "interna", viaje: viajeId });

/** El detalle de la compra en el Registro. */
export const hrefCompra = (compraId: string): string => `/compras/registro?compra=${encodeURIComponent(compraId)}`;

/**
 * [Ver líneas]: la interna de esa fila del cuadro, con los mismos filtros. El viaje va siempre escrito: ausente, la interna usaría el viaje
 * activo y mostraría otra cosa que la fila pulsada.
 */
export function parametrosDeLineas(p: ParametrosProformas, fila: { viaje?: string; proveedor?: string }): ParametrosProformas {
  return { ...p, vista: "interna", viaje: fila.viaje ?? p.viaje ?? VIAJE_TODOS, proveedor: fila.proveedor ?? p.proveedor };
}

/** El viaje que filtra: un uuid, `sin_viaje` o `null` = todos. `viajeActivo` (la preferencia) solo cuenta en la interna y sin `viaje` en la URL. */
export function viajeQueFiltra(p: Pick<ParametrosProformas, "vista" | "viaje">, viajeActivo: string): string | null {
  const v = p.viaje ?? (p.vista === "interna" ? viajeActivo : VIAJE_TODOS);
  return v === VIAJE_TODOS ? null : v;
}

export const filtrosProforma = (p: ParametrosProformas, viajeActivo: string): FiltrosProforma => ({
  viaje: viajeQueFiltra(p, viajeActivo),
  proveedor_id: p.proveedor,
  desde: p.desde,
  hasta: p.hasta,
  q: p.q,
  incluir_sin_oc: p.incluirSinOc,
});

/** ¿Hay algo que quite «Quitar filtros»? El viaje solo cuenta en Compras por viaje: en la interna tiene su propio botón. La búsqueda, su «×». */
export const hayFiltrosProformas = (p: ParametrosProformas): boolean =>
  p.proveedor !== null || p.desde !== null || p.hasta !== null || !p.incluirSinOc || (p.vista === "viajes" && p.viaje !== null && p.viaje !== VIAJE_TODOS);

export const quitarFiltrosProformas = (p: ParametrosProformas): ParametrosProformas => ({
  ...p,
  proveedor: null,
  desde: null,
  hasta: null,
  incluirSinOc: true,
  viaje: p.vista === "viajes" ? null : p.viaje,
});

export const ERROR_FECHAS = "«Hasta» es anterior a «Desde».";
export const fechasAlReves = (p: Pick<ParametrosProformas, "desde" | "hasta">): boolean => p.desde !== null && p.hasta !== null && p.desde > p.hasta;

// ─── Opciones de los selectores: salen de las líneas leídas, sin filtrar ───

export const rotuloViaje = (v: FilaProformaApi["viaje"]): string => (v === null ? ROTULO_SIN_VIAJE : `${v.codigo} · ${v.nombre}`);
/** La clave de un viaje en la URL y en las listas. */
export const claveViaje = (v: FilaProformaApi["viaje"]): string => v?.id ?? SIN_VIAJE;

const comparador = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/** «Sin viaje» (si hay alguna) y los viajes, el de código mayor primero. */
export function opcionesViaje(filas: readonly FilaProformaApi[]): OpcionFiltro[] {
  const viajes = new Map<string, NonNullable<FilaProformaApi["viaje"]>>();
  let sinViaje = false;
  for (const f of filas) {
    if (f.viaje === null) sinViaje = true;
    else viajes.set(f.viaje.id, f.viaje);
  }
  const orden = [...viajes.values()].sort((a, b) => comparador.compare(b.codigo, a.codigo));
  return [...(sinViaje ? [{ id: SIN_VIAJE, nombre: ROTULO_SIN_VIAJE }] : []), ...orden.map((v) => ({ id: v.id, nombre: rotuloViaje(v) }))];
}

export function opcionesProveedor(filas: readonly FilaProformaApi[]): OpcionFiltro[] {
  const nombres = new Map(filas.map((f) => [f.proveedor.id, f.proveedor.nombre]));
  return [...nombres].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => comparador.compare(a.nombre, b.nombre));
}

// ─── Cifras ───

export const MONEDAS_PROFORMA: readonly { id: Moneda; titulo: string }[] = [
  { id: "USD", titulo: "Total US$" },
  { id: "PEN", titulo: "Total S/" },
];

const NUMERO_COSTO = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const NUMERO_IMPORTE = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** El costo tal como está guardado (hasta 4 decimales, sin redondear a 2) y con su moneda. `null` = «Sin costo», que no es 0 (R-5). */
export const costoRegistrado = (f: Pick<FilaProformaApi, "moneda" | "costo_unitario">): string =>
  f.costo_unitario === null ? "Sin costo" : `${f.moneda === "PEN" ? "S/" : "US$"} ${NUMERO_COSTO.format(f.costo_unitario)}`;

/** Un total en la columna de su moneda, sin símbolo; «—» si no hay líneas con costo en ella (nunca 0,00). */
export const importe = (n: number | null): string => (n === null ? "—" : NUMERO_IMPORTE.format(n));

/** «230 u × S/ 24.9539» o «30 u · Sin costo»: de dónde sale el total de una línea. */
export const textoUnidadesPorCosto = (f: Pick<FilaProformaApi, "unidades" | "moneda" | "costo_unitario">): string =>
  `${unidades(f.unidades)} u ${f.costo_unitario === null ? "·" : "×"} ${costoRegistrado(f)}`;

/** «80 u · US$ 200.00», «80 u · US$ 200.00 · S/ 50.00», «30 u» (sin costo) o «—». Cada cifra va sin partirse de su unidad. */
export function textoSinOc(s: Cifras["sin_oc"]): string {
  if (s.lineas === 0) return "—";
  return [`${unidades(s.unidades)} u`, ...MONEDAS_PROFORMA.flatMap((m) => (s.importe[m.id] === null ? [] : [dinero(m.id, s.importe[m.id])]))].map((t) => t.replaceAll(" ", "\u00a0")).join(" · ");
}

/** «1 línea sin costo, fuera del total». `null` si todas lo tienen. */
export const textoSinCosto = (n: number): string | null => (n === 0 ? null : `${plural(n, "línea sin costo, fuera del total", "líneas sin costo, fuera del total")}`);

export const TITULO_AYUDA_TOTAL = "Cómo se calcula el total";
export const AYUDA_TOTAL =
  "Unidades por costo registrado, sin las unidades canceladas. El detalle de un viaje en Viajes y embarques y las hojas COSTO y POR_PROVEEDOR del Excel del Registro usan las unidades originales, así que pueden mostrar más.";

/** Junto a «Proforma del viaje»: por qué sus cifras no serán las del detalle. `null` si el viaje no tiene unidades canceladas. */
export const textoCanceladasViaje = (canceladas: number): string | null =>
  canceladas === 0
    ? null
    : `Este viaje tiene ${plural(canceladas, "unidad cancelada", "unidades canceladas")}. Aquí ${canceladas === 1 ? "cuenta" : "cuentan"} en las unidades y el costo; la Proforma ${canceladas === 1 ? "la" : "las"} descuenta.`;

export const AYUDA_SIN_OC_PROFORMAS =
  "Compras en negociación, propuesta o aprobación, todavía sin OC emitida. Encendido, suman en las cifras y se dice aparte cuánto es de ellas; apagado, ves solo lo que ya tiene OC emitida.";

/**
 * Lo que dice la pantalla cuando el filtro no deja ninguna línea. Si el viaje elegido no tiene ninguna, el motivo es ese y no los demás filtros:
 * quitarlos no serviría. `filas` son todas las leídas, sin filtrar.
 */
export function textoSinLineas(filas: readonly FilaProformaApi[], viaje: string | null): { titulo: string; detalle: string; porViaje: boolean } {
  if (filas.length === 0) return { titulo: "Todavía no hay compras registradas.", detalle: "Cuando registres una compra en el Registro de compras, sus líneas aparecerán aquí.", porViaje: false };
  if (viaje !== null && !filas.some((f) => claveViaje(f.viaje) === viaje)) {
    return viaje === SIN_VIAJE
      ? { titulo: "No hay compras sin viaje.", detalle: "Todas las compras tienen un viaje.", porViaje: true }
      : { titulo: "Este viaje no tiene compras.", detalle: "Se agregan desde Viajes y embarques, en el detalle del viaje.", porViaje: true };
  }
  return { titulo: "No hay líneas con estos filtros.", detalle: "Prueba quitando filtros o cambiando la búsqueda.", porViaje: false };
}

/** «10 de 1,800 líneas». */
export const textoConteoLineas = (visibles: number, enTotal: number): string => `${formatearNumero(visibles)} de ${plural(enTotal, "línea", "líneas")}`;

// ─── Avisos (R-9 y R-13) ───

/** De dónde salen las compras, mientras haya alguna de la carga inicial entre lo filtrado; si no, `null`. */
export function textoFuente(avisos: AvisosProforma, compras: number): string | null {
  const n = avisos.compras_carga_inicial;
  if (n === 0) return null;
  return `${formatearNumero(n)} de ${plural(compras, "compra", "compras")} ${n === 1 ? "viene" : "vienen"} de la carga inicial, hecha con el archivo «Por recibir» del 1 de diciembre de 2026. Ese archivo lista lo que faltaba llegar: un viaje puede mostrar menos de lo que se compró.`;
}

/** El único aviso sobre el costo: sin líneas en soles, `null`; la parte que vale 0 no se escribe. */
export function textoAvisoCosto(avisos: AvisosProforma, haySoles: boolean): string | null {
  if (!haySoles) return null;
  const ext = avisos.compras_exterior_en_soles;
  const sin = avisos.compras_en_soles_sin_pais;
  const partes = ["El costo en soles se muestra como se registró; falta confirmar qué incluye."];
  const revisar = (n: number) => (n === 1 ? "no se pudo revisar" : "no se pudieron revisar");
  if (ext > 0) {
    const cola = sin > 0 ? `, y ${formatearNumero(sin)} ${revisar(sin)} porque su proveedor no tiene país` : "";
    partes.push(`${plural(ext, "compra de un proveedor del exterior está", "compras de proveedores del exterior están")} en soles${cola}.`);
  } else if (sin > 0) {
    partes.push(`${plural(sin, "compra en soles", "compras en soles")} ${revisar(sin)} porque su proveedor no tiene país.`);
  }
  return partes.join(" ");
}

export const hayLineasEnSoles = (filas: readonly FilaProformaApi[]): boolean => filas.some((f) => f.moneda === "PEN");

// ─── Una línea ───

/** «MUJER · CASUAL · POLO» o «Lote al barrer». En una celda angosta parte después del punto, nunca antes. */
export const textoArbol = (f: Pick<FilaProformaApi, "genero" | "mundo" | "linea">): string => [f.genero, f.mundo, f.linea].filter(Boolean).join("\u00a0· ") || ROTULO_LOTE_BARRER;
/** El título de la tarjeta del celular: género y línea. */
export const tituloLinea = (f: Pick<FilaProformaApi, "genero" | "linea">): string => [f.genero, f.linea].filter(Boolean).join(" · ") || ROTULO_LOTE_BARRER;
/** «Polo de algodón · AB-12»; `null` si no tiene ninguna de las dos. */
export const textoDescripcion = (f: Pick<FilaProformaApi, "descripcion" | "modelo">): string | null => [f.descripcion, f.modelo].filter(Boolean).join(" · ") || null;

export const ETIQUETA_TALLAS_PROFORMA: Record<TallasCompra, string> = { centrales: "Centrales", extremas: "Extremas", ambas: "Ambas" };

/** «nov-26 300», «dic-26 200»; solo el mes si la línea tiene canceladas (R-8). */
export const textosLlegada = (f: Pick<FilaProformaApi, "entregas">): string[] => f.entregas.map((e) => (e.unidades === null ? mesCorto(e.periodo) : `${mesCorto(e.periodo)} ${unidades(e.unidades)}`));
/** «nov-26 300 · dic-26 200»; «—» sin llegadas. */
export const textoLlegada = (f: Pick<FilaProformaApi, "entregas">): string => textosLlegada(f).join(" · ") || "—";

export const textoOc = (c: Pick<FilaProformaApi["compra"], "numero_oc">): string => `OC ${c.numero_oc ?? "—"}`;

// ─── El cuadro ───

/** Una fila del cuadro (un viaje o un proveedor) y, dentro, su reparto. */
export type FilaCuadro = { clave: string; nombre: string; cifras: Cifras; destino: { viaje?: string; proveedor?: string }; hijos: FilaCuadro[] };

/** El cuadro en la agrupación elegida, ya sumado por `agregarProforma`. */
export function filasCuadro(a: Pick<ProformaAgregada, "por_viaje" | "por_proveedor">, agrupar: AgruparProformas): FilaCuadro[] {
  if (agrupar === "viaje") {
    return a.por_viaje.map((g) => {
      const viaje = claveViaje(g.viaje);
      return {
        clave: viaje,
        nombre: rotuloViaje(g.viaje),
        cifras: g.cifras,
        destino: { viaje },
        hijos: g.proveedores.map((p) => ({ clave: `${viaje}|${p.proveedor.id}`, nombre: p.proveedor.nombre, cifras: p.cifras, destino: { viaje, proveedor: p.proveedor.id }, hijos: [] })),
      };
    });
  }
  return a.por_proveedor.map((g) => ({
    clave: g.proveedor.id,
    nombre: g.proveedor.nombre,
    cifras: g.cifras,
    destino: { proveedor: g.proveedor.id },
    hijos: g.viajes.map((v) => {
      const viaje = claveViaje(v.viaje);
      return { clave: `${g.proveedor.id}|${viaje}`, nombre: rotuloViaje(v.viaje), cifras: v.cifras, destino: { viaje, proveedor: g.proveedor.id }, hijos: [] };
    }),
  }));
}

// ─── Las tablas en PC ───

/** Hasta estas filas, la tabla se ve entera y desplaza la página; con más, desplaza por dentro con el encabezado y el total a la vista. */
export const FILAS_TABLA_ENTERA = 20;

/** Hacia dónde queda algo por ver en una tabla que desplaza. Con 1 px de margen: el navegador redondea las posiciones. */
export function ladosConMas(r: Pick<HTMLElement, "scrollLeft" | "scrollTop" | "scrollWidth" | "scrollHeight" | "clientWidth" | "clientHeight">): { izquierda: boolean; derecha: boolean; abajo: boolean } {
  return { izquierda: r.scrollLeft > 1, derecha: r.scrollLeft + r.clientWidth < r.scrollWidth - 1, abajo: r.scrollTop + r.clientHeight < r.scrollHeight - 1 };
}

/** El `px-3` de las celdas de `DataTable`: hasta ahí, lo que se tapa de una celda es aire y no cifras. */
const AIRE_CELDA_PX = 12;

/** Si a la celda le tapan parte de su contenido, por un lado o por el otro, dejando el resto a la vista. Del todo tapada o del todo a la vista, `false`. */
export const aMedias = (celda: { left: number; right: number }, vista: { left: number; right: number }): boolean =>
  celda.right > vista.left && celda.left < vista.right && (celda.left + AIRE_CELDA_PX < vista.left || celda.right - AIRE_CELDA_PX > vista.right);

// ─── Volver al cuadro ───

/** La clave del estado del historial donde se guarda. */
export const LUGAR_CUADRO = "v2ProformasCuadro";
/** Cómo estaba el cuadro al salir por [Ver líneas]: grupos abiertos, desplazamiento de la página y de la tabla, y el enlace pulsado. */
export type LugarCuadro = { abiertas: string[]; pagina: number; tabla: number; href: string };

/** El lugar guardado en un estado del historial, o `null` si no hay o no tiene la forma esperada. */
export function leerLugarCuadro(estado: unknown): LugarCuadro | null {
  const l = (estado as Record<string, unknown> | null | undefined)?.[LUGAR_CUADRO] as Partial<LugarCuadro> | undefined;
  return l && Array.isArray(l.abiertas) && typeof l.pagina === "number" && typeof l.tabla === "number" && typeof l.href === "string" ? (l as LugarCuadro) : null;
}

// ─── Los filtros, en palabras (hoja FILTROS del Excel) ───

export function textosFiltros(p: ParametrosProformas, nombres: { viaje: string; proveedor: string }): [string, string][] {
  const rango =
    p.desde === null && p.hasta === null
      ? "Todas"
      : [p.desde === null ? null : `desde ${fechaPantalla(p.desde)}`, p.hasta === null ? null : `hasta ${fechaPantalla(p.hasta)}`].filter(Boolean).join(" ");
  return [
    ["Viaje", nombres.viaje],
    ["Proveedor", nombres.proveedor],
    ["Fecha de compra", rango],
    ["Búsqueda", p.q.trim() || "Ninguna"],
    ["Compras sin OC", p.incluirSinOc ? "Incluidas" : "No incluidas"],
  ];
}
