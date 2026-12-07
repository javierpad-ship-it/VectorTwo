import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { CELDA_INVALIDA, leerDecimalTexto } from "@/lib/api/celdas";
import { formatearNumero, plural } from "@/lib/formato";
import { calcularObjetivos, cvEsperadoPct, redondearMitadArriba, type ObjetivoOrigen, type ParametrosCalculo } from "@/lib/precios-objetivo/calculo";
import { guardarParametrosSchema, guardarPrecioObjetivoSchema, LIMITES_PRECIO } from "@/lib/precios-objetivo/esquemas";
import { ORIGENES, SIMBOLO_MONEDA } from "@/lib/precios-objetivo/origenes";
import type {
  AccionEventoPrecio,
  AccionFilaImportacion,
  DefinicionApi,
  FilaPrecioObjetivoApi,
  MotivoFilaImportacion,
  OrigenEventoPrecio,
  ParametrosTeoricosApi,
  TablaPreciosObjetivoApi,
  TotalesPreciosApi,
  ValoresPrecioApi,
} from "@/lib/precios-objetivo/tipos-api";

/**
 * Lógica pura de la pantalla /maestros/precios-objetivo (M15, ficha 15 §4): estado de cada combinación, filtros, formato `es-PE`,
 * textos y validación del formulario con los MISMOS esquemas zod de la API. Sin React ni red: se prueba en vitest sin navegador.
 * Los objetivos por origen se calculan aquí con `calculo.ts` (no viajan en la respuesta, decisión 265).
 */

// ─── URL: pestaña y filtros del historial ───

export const PESTANAS = ["precios", "parametros", "historial"] as const;
export type Pestana = (typeof PESTANAS)[number];

export type ParametrosUrl = { pestana: Pestana; precio: string | null; lote: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esUuid = (v: string | null): v is string => v !== null && UUID.test(v);

/** `?pestana=&precio=&lote=`: un valor desconocido cae en el defecto (Precios, sin filtro). */
export function leerParametrosUrl(get: (clave: string) => string | null): ParametrosUrl {
  const p = get("pestana");
  return {
    pestana: (PESTANAS as readonly string[]).includes(p ?? "") ? (p as Pestana) : "precios",
    precio: esUuid(get("precio")) ? get("precio") : null,
    lote: esUuid(get("lote")) ? get("lote") : null,
  };
}

/** La consulta de la URL: lo que es el defecto no se escribe; `precio` y `lote` solo viajan con la pestaña Historial. */
export function consultaUrl(p: ParametrosUrl): string {
  const q = new URLSearchParams();
  if (p.pestana !== "precios") q.set("pestana", p.pestana);
  if (p.pestana === "historial" && p.precio) q.set("precio", p.precio);
  if (p.pestana === "historial" && p.lote) q.set("lote", p.lote);
  return q.toString();
}

// ─── Estado de una combinación ───

export type EstadoFila = "sin_definir" | "definida" | "quitada" | "fuera_de_vigencia";

/**
 * Sin fila → «Sin definir»; fila inactiva → «Quitada» (se ve como sin definir y se reactiva); fila activa de un GML o una agrupación que
 * ya no está vigente → «Fuera de vigencia» (no cuenta en «definidas», R6); el resto → «Definida».
 */
export function estadoFila(f: Pick<FilaPrecioObjetivoApi, "definicion" | "vigente">): EstadoFila {
  if (f.definicion === null) return "sin_definir";
  if (!f.definicion.activo) return "quitada";
  return f.vigente ? "definida" : "fuera_de_vigencia";
}

/** Lo que se cuenta como «sin definir» para filtrar: nunca tuvo fila o la quitaron, y la combinación es vigente. */
export function esSinDefinir(f: Pick<FilaPrecioObjetivoApi, "definicion" | "vigente">): boolean {
  const e = estadoFila(f);
  return f.vigente && (e === "sin_definir" || e === "quitada");
}

export type AccionFila = "definir" | "editar" | "reactivar" | "quitar" | "historial";

/**
 * Acciones de cada fila según su estado (ficha 15 §4.2). El comprador solo ve [Historial] donde haya fila. Una quitada fuera de vigencia
 * solo muestra el historial: no se puede definir una combinación que no es vigente (R6).
 */
export function accionesFila(f: Pick<FilaPrecioObjetivoApi, "definicion" | "vigente">, puedeEditar: boolean): AccionFila[] {
  const e = estadoFila(f);
  const historial: AccionFila[] = f.definicion ? ["historial"] : [];
  if (!puedeEditar) return historial;
  switch (e) {
    case "sin_definir":
      return f.vigente ? ["definir"] : [];
    case "definida":
      return ["editar", "quitar", "historial"];
    case "quitada":
      return f.vigente ? ["reactivar", "historial"] : historial;
    case "fuera_de_vigencia":
      return ["quitar", "historial"];
  }
}

// ─── Filtros ───

export const FILTROS_ESTADO = ["todas", "definidas", "sin_definir", "plan_sin_definir", "fuera_de_vigencia"] as const;
export type FiltroEstado = (typeof FILTROS_ESTADO)[number];

export const ETIQUETA_FILTRO_ESTADO: Record<FiltroEstado, string> = {
  todas: "Todas",
  definidas: "Definidas",
  sin_definir: "Sin definir",
  plan_sin_definir: "Del plan sin definir",
  fuera_de_vigencia: "Fuera de vigencia",
};

/** Filtro con que se entra (I7): el comprador consulta («Definidas»); admin, planner y gerente de compras, lo que falta del plan si hay cerrada. */
export function filtroPorDefecto(rol: Rol, hayPlan: boolean): FiltroEstado {
  if (!puedeEditarMaestros(rol)) return "definidas";
  return hayPlan ? "plan_sin_definir" : "todas";
}

export function cumpleEstado(f: Pick<FilaPrecioObjetivoApi, "definicion" | "vigente" | "en_plan">, filtro: FiltroEstado): boolean {
  switch (filtro) {
    case "todas":
      return true;
    case "definidas":
      return estadoFila(f) === "definida";
    case "sin_definir":
      return esSinDefinir(f);
    case "plan_sin_definir":
      return esSinDefinir(f) && f.en_plan;
    case "fuera_de_vigencia":
      return !f.vigente;
  }
}

/** Filtros de la pestaña Precios. `null` en género o mundo = todos; `agrupaciones` vacía = todas; `estado` nulo = el de defecto. */
export type FiltrosPrecios = {
  genero: string | null;
  mundo: string | null;
  linea: string;
  agrupaciones: string[];
  estado: FiltroEstado | null;
};

export const FILTROS_VACIOS: FiltrosPrecios = { genero: null, mundo: null, linea: "", agrupaciones: [], estado: null };

// ─── Filas de la vista ───

/** Una combinación lista para pintar: la fila de la API con sus nombres resueltos, su estado y sus objetivos. */
export type FilaVista = {
  fila: FilaPrecioObjetivoApi;
  clave: string;
  genero: string;
  mundo: string;
  linea: string;
  agrupacion: string;
  ordenAgrupacion: number;
  estado: EstadoFila;
  /** «HOMBRE · URBANO · DENIM × RECONOCIDO». */
  combinacion: string;
  /** «HOMBRE · URBANO» (el grupo de la tabla). */
  grupo: string;
  /** Objetivos de la definición activa con los parámetros vigentes; `null` si está sin definir o quitada. */
  objetivos: ObjetivoOrigen[] | null;
};

export const claveFila = (f: Pick<FilaPrecioObjetivoApi, "gml_id" | "agrupacion_marca_id">) => `${f.gml_id}|${f.agrupacion_marca_id}`;

const comparar = (a: string, b: string) => a.localeCompare(b, "es");

/**
 * Resuelve nombres, estado y objetivos de cada fila y las ordena por género, mundo, línea y la agrupación en el `orden` de M2. Los
 * objetivos solo se calculan para las definiciones activas (una quitada se ve como sin definir).
 */
export function filasVista(tabla: Pick<TablaPreciosObjetivoApi, "catalogos" | "filas" | "parametros">): FilaVista[] {
  const nombre = (lista: { id: string; nombre: string }[]) => new Map(lista.map((x) => [x.id, x.nombre]));
  const generos = nombre(tabla.catalogos.generos);
  const mundos = nombre(tabla.catalogos.mundos);
  const lineas = nombre(tabla.catalogos.lineas);
  const agrupaciones = new Map(tabla.catalogos.agrupaciones.map((a) => [a.id, a]));
  const vista = tabla.filas.map((f): FilaVista => {
    const genero = generos.get(f.genero_id) ?? "—";
    const mundo = mundos.get(f.mundo_id) ?? "—";
    const linea = lineas.get(f.linea_id) ?? "—";
    const ag = agrupaciones.get(f.agrupacion_marca_id);
    const agrupacion = ag?.nombre ?? "—";
    const estado = estadoFila(f);
    const def = f.definicion;
    return {
      fila: f,
      clave: claveFila(f),
      genero,
      mundo,
      linea,
      agrupacion,
      ordenAgrupacion: ag?.orden ?? Number.MAX_SAFE_INTEGER,
      estado,
      combinacion: `${genero} · ${mundo} · ${linea} × ${agrupacion}`,
      grupo: `${genero} · ${mundo}`,
      objetivos: def && def.activo ? calcularObjetivos(def, tabla.parametros) : null,
    };
  });
  return vista.sort(
    (a, b) => comparar(a.genero, b.genero) || comparar(a.mundo, b.mundo) || comparar(a.linea, b.linea) || a.ordenAgrupacion - b.ordenAgrupacion || comparar(a.agrupacion, b.agrupacion)
  );
}

/** Texto para buscar sin distinguir mayúsculas ni tildes. */
export function normalizarBusqueda(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Filtros de género, mundo, línea («contiene») y agrupación; el estado se aplica aparte para poder contar cada chip. */
export function filtrarSinEstado(filas: readonly FilaVista[], f: FiltrosPrecios): FilaVista[] {
  const busca = normalizarBusqueda(f.linea);
  const ags = new Set(f.agrupaciones);
  return filas.filter(
    (x) =>
      (f.genero === null || x.fila.genero_id === f.genero) &&
      (f.mundo === null || x.fila.mundo_id === f.mundo) &&
      (busca === "" || normalizarBusqueda(x.linea).includes(busca)) &&
      (ags.size === 0 || ags.has(x.fila.agrupacion_marca_id))
  );
}

export function contarPorEstado(filas: readonly FilaVista[]): Record<FiltroEstado, number> {
  const c = Object.fromEntries(FILTROS_ESTADO.map((e) => [e, 0])) as Record<FiltroEstado, number>;
  for (const x of filas) for (const e of FILTROS_ESTADO) if (cumpleEstado(x.fila, e)) c[e] += 1;
  return c;
}

/** «definidas 12 de 40» de cada género × mundo, sobre TODAS sus combinaciones vigentes (no solo las visibles). */
export function resumenGrupos(filas: readonly FilaVista[]): Map<string, { definidas: number; total: number }> {
  const m = new Map<string, { definidas: number; total: number }>();
  for (const x of filas) {
    if (!x.fila.vigente) continue;
    const r = m.get(x.grupo) ?? { definidas: 0, total: 0 };
    r.total += 1;
    if (x.estado === "definida") r.definidas += 1;
    m.set(x.grupo, r);
  }
  return m;
}

export function textoGrupo(grupo: string, resumen: { definidas: number; total: number } | undefined): string {
  return resumen ? `${grupo} · definidas ${formatearNumero(resumen.definidas)} de ${formatearNumero(resumen.total)}` : grupo;
}

/** Géneros y mundos que aparecen en las filas (para los chips), ordenados por nombre. Los mundos, solo del género elegido. */
export function opcionesFiltro(filas: readonly FilaVista[], genero: string | null) {
  const generos = new Map<string, string>();
  const mundos = new Map<string, string>();
  for (const x of filas) {
    generos.set(x.fila.genero_id, x.genero);
    if (genero === null || x.fila.genero_id === genero) mundos.set(x.fila.mundo_id, x.mundo);
  }
  const lista = (m: Map<string, string>) => [...m.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => comparar(a.nombre, b.nombre));
  return { generos: lista(generos), mundos: lista(mundos) };
}

// ─── Formato es-PE ───

const formatear = (n: number, min: number, max: number) => n.toLocaleString("es-PE", { minimumFractionDigits: min, maximumFractionDigits: max });

/** Montos (PVP y objetivos): siempre 2 decimales (`99.90`, `1,299.90`). */
export const formatearMonto = (n: number) => formatear(n, 2, 2);

/** Marcaje: 2 decimales y el tercero solo si no es 0 (`2.50`, `2.569`). */
export function formatearMarcaje(n: number): string {
  const r = redondearMitadArriba(n, LIMITES_PRECIO.decimalesMarcaje);
  return formatear(r, 2, 3);
}

/** Factores: 2 decimales y el tercero si no es 0 (`1.25`, `1.325`). */
export const formatearFactor = (n: number) => formatear(n, 2, LIMITES_PRECIO.decimalesFactor);
/** Tipos de cambio: 2 decimales y hasta 4 si los hay (`3.50`, `3.4567`). */
export const formatearTipoCambio = (n: number) => formatear(n, 2, LIMITES_PRECIO.decimalesTipoCambio);
/** IGV en %: sin decimales si es entero (`18`, `18.5`). */
export const formatearIgv = (n: number) => formatear(n, 0, LIMITES_PRECIO.decimalesIgv);

/** `S/ 99.90` */
export const conSoles = (n: number) => `${SIMBOLO_MONEDA.PEN} ${formatearMonto(n)}`;

/** CV esperado (1 ÷ marcaje), con un decimal: `40.0 %`. */
export const formatearCv = (marcaje: number) => `${formatear(cvEsperadoPct(marcaje), 1, 1)} %`;

const formatoFecha = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric" });
const formatoHora = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false });

/** `05/12/2026` (hora de Lima). */
export function formatearFecha(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : formatoFecha.format(d);
}

/** `05/12/2026 14:30` (hora de Lima). */
export function formatearFechaHora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${formatoFecha.format(d)} ${formatoHora.format(d)}`;
}

// ─── Textos de la cabecera ───

/** «Parámetros v1 · Perú 1.00 · Panamá 1.25 · … · US$ 3.50 · € 4.10 · IGV 18 % · guardados por Sistema el 05/12/2026». */
export function textoBandaParametros(p: ParametrosTeoricosApi): string {
  const factores = ORIGENES.map((o) => `${o.nombre} ${formatearFactor(p[o.columnaFactor])}`);
  const quien = p.usuario_nombre ? ` por ${p.usuario_nombre}` : "";
  return [
    `Parámetros v${p.version}`,
    ...factores,
    `${SIMBOLO_MONEDA.USD} ${formatearTipoCambio(p.tipo_cambio_usd)}`,
    `${SIMBOLO_MONEDA.EUR} ${formatearTipoCambio(p.tipo_cambio_eur)}`,
    `IGV ${formatearIgv(p.igv_pct)} %`,
    `guardados${quien} el ${formatearFecha(p.created_at)}`,
  ].join(" · ");
}

/** «Definidas N de 2,950 combinaciones · K del plan sin definir · J definidas fuera de vigencia». */
export function textoContador(t: TotalesPreciosApi): string {
  return [
    `Definidas ${formatearNumero(t.definidas)} de ${formatearNumero(t.combinaciones)} combinaciones`,
    `${formatearNumero(t.en_plan_sin_definir)} del plan sin definir`,
    `${plural(t.no_vigentes, "definida", "definidas")} fuera de vigencia`,
  ].join(" · ");
}

export const TEXTO_SIN_PLAN = "No hay una proyección cerrada que use Compras: no se puede marcar qué combinaciones están en el plan.";

export function textoConfirmarQuitar(combinacion: string): string {
  return `Quitar el precio objetivo de ${combinacion}. La combinación vuelve a «Sin definir»; los valores quedan en el historial y puedes volver a definirla.`;
}

/** I10: los parámetros cambiaron mientras se editaba; se guardó igual. */
export function textoAvisoParametros(p: Pick<ParametrosTeoricosApi, "version">): string {
  return `Los parámetros cambiaron a la v${p.version} mientras editabas; los objetivos que ves ahora usan la v${p.version}.`;
}

// ─── Errores de la API ───

export const MENSAJES_CODIGO: Partial<Record<string, string>> = {
  precio_cambio: "Alguien guardó este precio mientras lo editabas. Recarga para ver lo último.",
  combinacion_no_vigente: "Este GML o esta agrupación ya no están vigentes.",
  ya_quitado: "Este precio ya estaba quitado. Recarga para ver lo último.",
  no_encontrado: "Este precio ya no existe. Recarga para ver lo último.",
  precios_cambiaron: "Alguien cambió precios desde la vista previa. Vuelve a previsualizar.",
  parametros_cambiaron: "Alguien guardó otra versión: recarga.",
};

/** Códigos tras los que la pantalla ofrece [Recargar]. */
export const CODIGOS_RECARGAR = new Set(["precio_cambio", "ya_quitado", "no_encontrado", "parametros_cambiaron"]);

/** El texto de un error de la API: el de la ficha si el `codigo` es conocido; si no, el mensaje de la API tal cual. */
export function textoError(e: { mensaje: string; codigo: string | null }): string {
  return (e.codigo && MENSAJES_CODIGO[e.codigo]) || e.mensaje;
}

// ─── Formulario Definir / Editar ───

export type ValoresFormulario = { pvp_maximo: string; pvp_minimo: string; marcaje: string; nota: string };
export type CampoFormulario = keyof ValoresFormulario;

export const FORMULARIO_VACIO: ValoresFormulario = { pvp_maximo: "", pvp_minimo: "", marcaje: "", nota: "" };

/** Los últimos valores de la fila (al editar y al reactivar, I4). El marcaje, con su tercer decimal solo si no es 0. */
export function valoresDeDefinicion(d: Pick<DefinicionApi, "pvp_maximo" | "pvp_minimo" | "marcaje" | "nota">): ValoresFormulario {
  const sinMiles = (s: string) => s.replace(/,/g, "");
  return {
    pvp_maximo: sinMiles(formatearMonto(d.pvp_maximo)),
    pvp_minimo: sinMiles(formatearMonto(d.pvp_minimo)),
    marcaje: sinMiles(formatearMarcaje(d.marcaje)),
    nota: d.nota ?? "",
  };
}

/**
 * Lee un número escrito a mano con el mismo lector que los importadores (`leerDecimalTexto`, hermano sin redondeo de
 * `leerDecimalCelda`): quita `S/` y espacios, admite la coma decimal de Javier (`99,90`, `2,5`) y, con punto, las comas de miles bien
 * agrupadas (`1,299.90`). Una coma ambigua (`1,299`, `1,2,3`), vacío o ilegible → `NaN` (zod responde «… debe ser un número.»).
 * Un signo menos delante se respeta para que zod diga «… debe ser mayor que 0.».
 */
export function leerNumero(texto: string): number {
  const t = texto.trim();
  const negativo = t.startsWith("-");
  const n = leerDecimalTexto(negativo ? t.slice(1) : t);
  if (n === null || n === CELDA_INVALIDA) return Number.NaN;
  return negativo ? -n : n;
}

export type ResultadoValidacion =
  | { ok: true; definicion: { pvp_maximo: number; pvp_minimo: number; marcaje: number; nota: string | null } }
  | { ok: false; errores: Partial<Record<CampoFormulario, string>> };

/**
 * Valida con `guardarPrecioObjetivoSchema` (los mismos textos que la API, R5): se arma el cuerpo con ids y versión válidos de relleno y
 * se toma el primer mensaje de cada campo. Devuelve los valores ya redondeados como los guardará la base.
 */
export function validarFormulario(v: ValoresFormulario): ResultadoValidacion {
  const relleno = "00000000-0000-4000-8000-000000000000";
  const r = guardarPrecioObjetivoSchema.safeParse({
    genero_mundo_linea_id: relleno,
    agrupacion_marca_id: relleno,
    revision: null,
    pvp_maximo: leerNumero(v.pvp_maximo),
    pvp_minimo: leerNumero(v.pvp_minimo),
    marcaje: leerNumero(v.marcaje),
    nota: v.nota,
    parametros_version_vista: 1,
  });
  if (r.success) return { ok: true, definicion: { pvp_maximo: r.data.pvp_maximo, pvp_minimo: r.data.pvp_minimo, marcaje: r.data.marcaje, nota: r.data.nota } };
  const errores: Partial<Record<CampoFormulario, string>> = {};
  for (const i of r.error.issues) {
    const campo = i.path[0];
    if ((campo === "pvp_maximo" || campo === "pvp_minimo" || campo === "marcaje" || campo === "nota") && !errores[campo]) errores[campo] = i.message;
  }
  return { ok: false, errores };
}

/**
 * Lo que se puede previsualizar mientras se escribe: los dos PVP y el marcaje legibles y positivos (aunque el formulario aún tenga otro
 * error, p. ej. el mínimo mayor que el máximo). `null` si falta alguno.
 */
export function definicionParaVistaPrevia(v: ValoresFormulario): { pvp_maximo: number; pvp_minimo: number; marcaje: number } | null {
  const max = leerNumero(v.pvp_maximo);
  const min = leerNumero(v.pvp_minimo);
  const m = leerNumero(v.marcaje);
  if (![max, min, m].every((n) => Number.isFinite(n) && n > 0)) return null;
  return {
    pvp_maximo: redondearMitadArriba(max, LIMITES_PRECIO.decimalesPvp),
    pvp_minimo: redondearMitadArriba(min, LIMITES_PRECIO.decimalesPvp),
    marcaje: redondearMitadArriba(m, LIMITES_PRECIO.decimalesMarcaje),
  };
}

// ─── Parámetros teóricos ───

export const CAMPOS_PARAMETROS = [
  ...ORIGENES.map((o) => ({ campo: o.columnaFactor, etiqueta: `Factor ${o.nombre}`, hint: `Moneda ${o.moneda} (fija)` })),
  { campo: "tipo_cambio_usd", etiqueta: "Tipo de cambio USD", hint: "Soles por dólar" },
  { campo: "tipo_cambio_eur", etiqueta: "Tipo de cambio EUR", hint: "Soles por euro" },
  { campo: "igv_pct", etiqueta: "IGV %", hint: "18, no 0.18" },
] as const;

export type CampoParametro = (typeof CAMPOS_PARAMETROS)[number]["campo"];
export type ValoresParametros = Record<CampoParametro, string> & { nota: string };

export function valoresDeParametros(p: ParametrosTeoricosApi): ValoresParametros {
  const v = { nota: "" } as ValoresParametros;
  for (const { campo } of CAMPOS_PARAMETROS) v[campo] = String(p[campo]);
  return v;
}

export type ResultadoParametros =
  | { ok: true; cuerpo: ParametrosCalculo & { base_version: number; nota: string | null } }
  | { ok: false; errores: Partial<Record<CampoParametro | "nota", string>> };

/** Valida con `guardarParametrosSchema` (rangos y textos de la API) y devuelve el cuerpo redondeado a la precisión de cada columna. */
export function validarParametros(v: ValoresParametros, baseVersion: number): ResultadoParametros {
  const crudo: Record<string, unknown> = { base_version: baseVersion, nota: v.nota };
  for (const { campo } of CAMPOS_PARAMETROS) crudo[campo] = leerNumero(v[campo]);
  const r = guardarParametrosSchema.safeParse(crudo);
  if (r.success) return { ok: true, cuerpo: r.data };
  const errores: Partial<Record<CampoParametro | "nota", string>> = {};
  for (const i of r.error.issues) {
    const campo = String(i.path[0]) as CampoParametro | "nota";
    if (!errores[campo]) errores[campo] = i.message;
  }
  return { ok: false, errores };
}

/** ¿Los valores (ya redondeados) son iguales a los de la versión vigente? Entonces guardar no crea versión (R15). */
export function parametrosSinCambios(nuevos: ParametrosCalculo, vigente: ParametrosCalculo): boolean {
  return CAMPOS_PARAMETROS.every(({ campo }) => nuevos[campo] === vigente[campo]);
}

// ─── Historial ───

export const ETIQUETA_ACCION_EVENTO: Record<AccionEventoPrecio, string> = { crear: "Crear", editar: "Editar", quitar: "Quitar", reactivar: "Reactivar" };

export function textoOrigenEvento(e: { origen: OrigenEventoPrecio; archivo_nombre: string | null }): string {
  return e.origen === "pantalla" ? "Pantalla" : `Importación: ${e.archivo_nombre ?? "archivo"}`;
}

/** «PVP S/ 99.90 · S/ 49.90 · marcaje 2.50» (valores de `antes` o `despues`). */
export function textoValores(v: Pick<ValoresPrecioApi, "pvp_maximo" | "pvp_minimo" | "marcaje"> | null | undefined): string {
  if (!v) return "—";
  return `${conSoles(v.pvp_maximo)} · ${conSoles(v.pvp_minimo)} · marcaje ${formatearMarcaje(v.marcaje)}`;
}

export function urlHistorial(f: { precio: string | null; lote: string | null }, antes?: string | null): string {
  const q = new URLSearchParams();
  if (f.precio) q.set("precio_objetivo_id", f.precio);
  if (f.lote) q.set("lote_id", f.lote);
  if (antes) q.set("antes", antes);
  const s = q.toString();
  return s ? `/api/precios-objetivo/historial?${s}` : "/api/precios-objetivo/historial";
}

// ─── Importación ───

export type CampoImportacion = "genero" | "mundo" | "linea" | "agrupacion_marca" | "pvp_maximo" | "pvp_minimo" | "marcaje" | "nota";

export const ETIQUETA_ACCION_IMPORTACION: Record<AccionFilaImportacion, string> = {
  crear: "Crear",
  editar: "Editar",
  reactivar: "Reactivar",
  sin_cambios: "Sin cambios",
  sin_valores: "Sin valores",
  error: "Error",
};

/** Texto de cada motivo si la API no trae `mensaje` (ficha 15 §4.2). */
export const ETIQUETA_MOTIVO_IMPORTACION: Record<MotivoFilaImportacion, string> = {
  fila_incompleta: "Faltan valores: llena PVP máximo, PVP mínimo y marcaje, o deja los tres vacíos",
  numero_invalido: "Un valor no es un número válido",
  minimo_mayor_que_maximo: "El PVP mínimo no puede ser mayor que el máximo",
  marcaje_fuera_de_rango: "El marcaje debe ser mayor que 0 y no superar 20",
  pvp_fuera_de_rango: "El PVP debe ser mayor que 0 y no superar 99,999.99",
  nota_larga: "La nota no puede superar 200 caracteres",
  gml_desconocido: "No existe el GML",
  agrupacion_desconocida: "No existe la agrupación de marca",
  duplicada: "La combinación está repetida en el archivo",
  gml_no_vigente: "El GML no está vigente y la fila trae cambios",
  agrupacion_inactiva: "La agrupación no está activa y la fila trae cambios",
};

/**
 * Combinación de una fila del reporte: el nombre de la tabla de la pantalla si la clave está en ella; si no (p. ej. `gml_no_vigente` de un
 * GML que nunca se definió, o una fila sin resolver), el texto del archivo «género · mundo · línea × agrupación». «—» si no hay nada.
 */
export function combinacionFilaReporte(
  f: { fila_archivo: number; clave: string | null },
  nombres: Map<string, string>,
  filasArchivo: readonly Partial<Record<CampoImportacion, string>>[] | undefined
): string {
  const nombre = f.clave ? nombres.get(f.clave) : undefined;
  if (nombre) return nombre;
  const fila = filasArchivo?.[f.fila_archivo - 1];
  if (!fila) return "—";
  const [genero, mundo, linea, agrupacion] = (["genero", "mundo", "linea", "agrupacion_marca"] as const).map((c) => (fila[c] ?? "").trim());
  if (!genero && !mundo && !linea && !agrupacion) return "—";
  return `${genero || "—"} · ${mundo || "—"} · ${linea || "—"} × ${agrupacion || "—"}`;
}

/** Filtros del reporte previo. */
export const FILTROS_REPORTE = ["todas", "error", "cambios", "sin_cambios", "sin_valores"] as const;
export type FiltroReporte = (typeof FILTROS_REPORTE)[number];

export const ETIQUETA_FILTRO_REPORTE: Record<FiltroReporte, string> = {
  todas: "Todas",
  error: "Errores",
  cambios: "Crear, editar o reactivar",
  sin_cambios: "Sin cambios",
  sin_valores: "Sin valores",
};

export function cumpleFiltroReporte(accion: AccionFilaImportacion, filtro: FiltroReporte): boolean {
  if (filtro === "todas") return true;
  if (filtro === "cambios") return accion === "crear" || accion === "editar" || accion === "reactivar";
  return accion === filtro;
}

/** Cuántas filas cambiarían; aplicar sin cambios no tiene sentido. */
export function cambiosDelReporte(r: { crear: number; editar: number; reactivar: number }): number {
  return r.crear + r.editar + r.reactivar;
}

export function textoConfirmarAplicar(nombreArchivo: string, r: { crear: number; editar: number; reactivar: number }): string {
  return `Aplicar «${nombreArchivo}»: se crean ${formatearNumero(r.crear)}, se editan ${formatearNumero(r.editar)} y se reactivan ${formatearNumero(
    r.reactivar
  )} combinaciones. Es todo o nada y queda en el historial como una importación.`;
}
