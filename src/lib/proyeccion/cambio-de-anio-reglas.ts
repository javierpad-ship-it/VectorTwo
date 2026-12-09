import type { BajoVendidoApi, CambioDeAnioApi, CodigoCambioDeAnio, HerenciaApi, MotivoNoHeredada, NoHeredadaApi } from "./tipos-viva";
import type { DecisionPrevia, ParametrosProyeccion, PreviasCalculo } from "./tipos";

/**
 * 07k E3 (§5.6, §2.11): reglas puras del cambio de año. La disponibilidad, la traducción de los errores de `registrar_herencia_anio` y
 * `pasar_viva` (0056), el filtro de las decisiones que hereda el cálculo del año nuevo (D1: la herencia la hace el cálculo en TypeScript con
 * `previasDe = saliente`), cuándo hay que recalcular la proyección en preparación y la lectura de lo que devuelven las dos funciones SQL.
 */

export const MENSAJES_CAMBIO_DE_ANIO = {
  sin_viva: "Todavía no hay una proyección viva: el cambio de año se hace sobre la viva.",
  en_preparacion:
    "Ya hay otra proyección del año nuevo en trabajo que no sale de la viva (u otra persona está abriendo el año en este momento). Vuelve a cargar; si sigue, pide ayuda.",
  calculo_en_curso: "La proyección del año nuevo (o la viva) se está calculando. Espera a que termine y vuelve a intentarlo.",
  datos_cambiaron: "La proyección viva o la del año nuevo cambiaron mientras se preparaba el cambio de año. No cambió nada: vuelve a intentarlo.",
  viva_cambio:
    "Alguien cambió la proyección viva mientras se abría el año nuevo. No cambió nada: vuelve a intentarlo para que el año nuevo herede también ese cambio.",
  payload_invalido: "No se pudo preparar el cambio de año (faltan datos en la petición interna). No cambió nada: vuelve a intentarlo.",
  poscondicion: "El cambio de año no quedó completo y la base lo deshizo: Compras sigue con la proyección de siempre. Avisa al equipo.",
  operacion_cruzada: "Otra operación sobre la proyección viva se cruzó con el cambio de año. No cambió nada: vuelve a intentarlo.",
  en_preparacion_solo_lectura:
    "Esta es la proyección del año nuevo en preparación: es de solo lectura hasta que abras el año desde la proyección viva («Abrir el año nuevo»). Lo que decidas hoy, decídelo en la viva: el año nuevo lo hereda.",
  confirmacion: "Para abrir el año nuevo marca «Entiendo que Compras pasará a la proyección nueva».",
} as const;

/** Un rechazo de la ruta de cambio de año. `500` solo para lo que el usuario no puede provocar (cuerpo interno inválido, poscondición). */
export type RechazoCambioDeAnio = { status: 409 | 500; codigo: CodigoCambioDeAnio; mensaje: string };

const mesCorto = (anio: number) => `enero de ${anio}`;
const rango = (anio: number) => `${anio}–${anio + 1}`;

/**
 * «Se abre cuando se publique enero de 2027.» y el resto de motivos de `anio_no_disponible`. `abiertaPorCambio`: la viva salió de un cambio de año
 * (`copiada_de_id` no nulo); con `k'` en su año, el texto dice que ya está abierta (también sirve de respuesta a un reintento de «Abrir»).
 */
export function mensajeAnioNoDisponible(anioViva: number, kPrima: string | null, abiertaPorCambio = false): string {
  if (kPrima === null) return "Todavía no hay meses publicados en Venta y stock.";
  const anioK = Number(kPrima.slice(0, 4));
  if (anioK === anioViva && abiertaPorCambio) {
    return `La proyección ${rango(anioViva)} ya está abierta y es la viva. La ${rango(anioViva + 1)} se abre cuando se publique ${mesCorto(anioViva + 1)}.`;
  }
  if (anioK <= anioViva) return `La proyección ${rango(anioViva + 1)} se abre cuando se publique ${mesCorto(anioViva + 1)}.`;
  if (anioK === anioViva + 1) return `La proyección ${rango(anioViva + 1)} ya se puede abrir.`;
  return `El último mes publicado es de ${anioK} y la proyección viva es de ${anioViva}: abrir saltando un año no está previsto. Pide ayuda.`;
}

/**
 * §5.6.1: el cambio de año se ofrece cuando `k'` (el último mes publicado y terminado, la misma regla que `flujo_k_prima()`) está en el año
 * siguiente al de la viva. Sin viva o sin meses publicados, no. Con `k'` dos o más años por delante tampoco (abrir saltando un año está fuera de
 * alcance, §7).
 */
export function disponibilidadCambioDeAnio(
  viva: { anio_en_curso: number; copiada_de_id?: string | null } | null,
  kPrima: string | null,
  enPreparacionId: string | null = null
): CambioDeAnioApi {
  if (!viva) return { disponible: false, anio_nuevo: null, motivo: MENSAJES_CAMBIO_DE_ANIO.sin_viva, en_preparacion_id: null };
  const anioNuevo = viva.anio_en_curso + 1;
  const disponible = kPrima !== null && Number(kPrima.slice(0, 4)) === anioNuevo;
  return {
    disponible,
    anio_nuevo: anioNuevo,
    motivo: disponible ? null : mensajeAnioNoDisponible(viva.anio_en_curso, kPrima, (viva.copiada_de_id ?? null) !== null),
    en_preparacion_id: disponible ? enPreparacionId : null,
  };
}

/** `k'` de los datos del estado inicial: el último mes publicado que ya terminó (la regla de `hastaPorDefecto` y de `flujo_k_prima()`). */
export function kPrimaDeDatos(datos: { meses_publicados: readonly string[]; ultimo_mes_cerrado: string | null }): string | null {
  if (datos.ultimo_mes_cerrado === null) return null;
  let mejor: string | null = null;
  for (const m of datos.meses_publicados) {
    const p = m.slice(0, 7);
    if (p <= datos.ultimo_mes_cerrado && (mejor === null || p > mejor)) mejor = p;
  }
  return mejor;
}

/** `deadlock_detected` y `lock_not_available`: el pase se cruzó con otra escritura de la viva (D4 de la 0056). Nada cambió. */
const esCruceDeCandados = (codigoSql: string | undefined): boolean => codigoSql === "40P01" || codigoSql === "55P03";

/**
 * SQLSTATE de `registrar_herencia_anio` (HA001 a HA003, PV005) y de `pasar_viva` (PV001 a PV006) → la respuesta que ve la pantalla. `null` = otro
 * error (lo traduce `traducirErrorDb`). HA002 trae dos casos que se distinguen por el texto: `anio_no_disponible` y `no_es_cambio_de_anio` (la viva
 * dejó de serlo o la nueva ya no es su preparación: otra persona se adelantó). 40P01 / 55P03 (un cruce de candados con otra escritura de la viva,
 * D4) → `409 operacion_cruzada`: la transacción se deshizo entera.
 */
export function rechazoCambioDeAnio(codigoSql: string | undefined, mensajeSql = ""): RechazoCambioDeAnio | null {
  const M = MENSAJES_CAMBIO_DE_ANIO;
  switch (codigoSql) {
    case "HA001":
    case "PV001":
      return { status: 500, codigo: "payload_invalido", mensaje: M.payload_invalido };
    case "HA002":
    case "PV002":
      if (mensajeSql.startsWith("no_es_cambio_de_anio")) return { status: 409, codigo: "datos_cambiaron", mensaje: M.datos_cambiaron };
      return { status: 409, codigo: "anio_no_disponible", mensaje: "El año nuevo ya no se puede abrir: o todavía no está publicado enero, o ya se abrió. Vuelve a cargar." };
    case "HA003":
    case "PV004":
      return { status: 409, codigo: "calculo_en_curso", mensaje: M.calculo_en_curso };
    case "PV003":
      return { status: 409, codigo: "datos_cambiaron", mensaje: M.datos_cambiaron };
    case "PV005":
      return { status: 409, codigo: "viva_cambio", mensaje: M.viva_cambio };
    case "PV006":
      return { status: 500, codigo: "poscondicion", mensaje: M.poscondicion };
    default:
      if (esCruceDeCandados(codigoSql)) return { status: 409, codigo: "operacion_cruzada", mensaje: M.operacion_cruzada };
      return null;
  }
}

/**
 * Los rechazos tras los que vale la pena repetir (UNA vez por petición, en total) la preparación, la herencia y el pase: PV005 y PV003 (alguien
 * cambió la viva o la nueva: «se repite la herencia») y el cruce de candados (40P01 / 55P03), que deshizo todo sin cambiar nada.
 */
export const esReintentable = (codigoSql: string | undefined): boolean => codigoSql === "PV005" || codigoSql === "PV003" || esCruceDeCandados(codigoSql);

/** Tras cuáles de esos rechazos el reintento recalcula la nueva aunque su herencia parezca valer (PV005 y PV003; tras un cruce, lo decide `motivoRecalcular`). */
export const pideRecalcular = (codigoSql: string | undefined): boolean => codigoSql === "PV005" || codigoSql === "PV003";

/**
 * §5.6 (QA de E3): ¿es `p` la proyección del año nuevo en preparación? En trabajo, sin `es_viva` ni foto, copiada de la viva (`origen`) y del año
 * siguiente al suyo. Es de solo lectura para todas las rutas de escritura de proyección: solo la escribe el servicio del cambio de año (que llama
 * al cálculo y a las funciones SQL directamente, no por esas rutas). `origen` es la proyección de `p.copiada_de_id` (o `null` si no tiene).
 */
export function esEnPreparacionDeCambioDeAnio(
  p: { estado: string; es_viva: boolean | null; foto_motivo: string | null; anio_en_curso: number; copiada_de_id: string | null },
  origen: { id: string; es_viva: boolean | null; anio_en_curso: number } | null
): boolean {
  const copiadaDe = p.copiada_de_id ?? null;
  if (p.estado !== "en_trabajo" || p.es_viva === true || (p.foto_motivo ?? null) !== null || copiadaDe === null) return false;
  return origen !== null && origen.id === copiadaDe && origen.es_viva === true && origen.anio_en_curso === p.anio_en_curso - 1;
}

/**
 * D1: las decisiones previas que el cálculo de la nueva (`anio_en_curso = anioNuevo`) toma de la viva saliente. Las claves `clave#anio` del año
 * siguiente de la saliente son las del año en curso de la nueva (las de `M(Y+1)` dependen solo del año y de M4), así que basta quedarse con las de
 * `anioNuevo`:
 *   - registros: solo los decididos. Un previo que solo trae `crecimiento_pct` (el % propio de la fila para `Y+1` en la saliente) no es una
 *     decisión y en la nueva ese año es el año EN CURSO, donde un % de crecimiento no significa nada: se descarta. Por lo mismo, a los decididos se
 *     les quita el `crecimiento_pct`;
 *   - tiendas: las del año nuevo, decididas o no (la rampa editada viaja con la tienda, como en `copiar_de`).
 * Lo de `Y` de la saliente (su año en curso) no pasa: es el año que se cierra.
 */
export function previasDeHerencia(previas: PreviasCalculo, anioNuevo: number): PreviasCalculo {
  const sufijo = `#${anioNuevo}`;
  const filas = new Map<string, DecisionPrevia>();
  for (const [k, v] of previas.filas) {
    if (!k.endsWith(sufijo) || v.decidido === null) continue;
    filas.set(k, { ...v, crecimiento_pct: null });
  }
  const tiendas = new Map([...previas.tiendas].filter(([k]) => k.endsWith(sufijo)));
  return { filas, tiendas };
}

/** Nombre de la proyección en preparación (no es la viva; al pasar, `pasar_viva` la renombra «Proyección Y–Y+1»). */
export const nombreEnPreparacion = (anioNuevo: number): string => `Proyección ${rango(anioNuevo)} (en preparación)`;

/**
 * Los parámetros con que nace la proyección del año nuevo: los de trabajo de la viva (Resto provisional, umbrales, disponibilidad mínima y rampa por
 * defecto). Lo que deja el cálculo (`factores_usados`, `bloques`, `crecimiento_resto_usado`), el historial de ediciones y el objetivo global de
 * crecimiento (una meta del año siguiente de la viva, que no es el de la nueva) no pasan.
 */
export function parametrosDeHerencia(p: ParametrosProyeccion): ParametrosProyeccion {
  return {
    crecimiento_pct_defecto: p.crecimiento_pct_defecto,
    umbral_avance: p.umbral_avance,
    umbral_cobertura: p.umbral_cobertura,
    umbral_cola_larga: p.umbral_cola_larga,
    umbral_disponibilidad: p.umbral_disponibilidad,
    disponibilidad_minima: p.disponibilidad_minima,
    rampa_maduracion: [...p.rampa_maduracion],
    factores_usados: [],
    bloques: {},
  };
}

/** La última herencia anotada en la nueva (evento `cambio_de_anio`, `accion = 'heredar'`): las revisiones que anotó. */
export type HerenciaAnotada = { evento_id: string; revision_saliente: number; revision_nueva: number; saliente_id: string };

/** De los eventos `cambio_de_anio` de la nueva (del más nuevo al más viejo), la herencia más reciente; `null` si no hay. */
export function ultimaHerenciaDe(eventos: readonly { id: string; resumen: unknown }[]): HerenciaAnotada | null {
  for (const e of eventos) {
    const r = e.resumen !== null && typeof e.resumen === "object" && !Array.isArray(e.resumen) ? (e.resumen as Record<string, unknown>) : null;
    if (!r || r.accion !== "heredar") continue;
    const rs = Number(r.revision_saliente);
    const rn = Number(r.revision_nueva);
    if (!Number.isFinite(rs) || !Number.isFinite(rn) || typeof r.saliente_id !== "string") return null;
    return { evento_id: e.id, revision_saliente: rs, revision_nueva: rn, saliente_id: r.saliente_id };
  }
  return null;
}

/**
 * ¿Hay que (re)calcular la proyección en preparación antes de heredar? Se reutiliza tal cual (sin recalcular) solo si está calculada hasta `k'`, sin
 * cálculo incompleto, al día con lo que el cálculo usó (`desactualizada`: los códigos de `motivosDesactualizada` de la nueva, la misma regla de la
 * marca «desactualizada» de la pantalla: venta publicada después de calcular, crecimientos o factores del Niño aprobados o cambiados, curvas,
 * tiendas, niveles, configuración de 02b, periodos atípicos, método…) y su última herencia sigue valiendo: es de esta saliente, la saliente no
 * cambió desde entonces (misma revisión) y la nueva tampoco. Devuelve el motivo (para la traza) o `null` si sirve.
 */
export function motivoRecalcular(a: {
  nueva: { hasta_periodo: string; calculado_at: string | null; calculo_incompleto: boolean | null };
  kPrima: string;
  salienteId: string;
  herencia: HerenciaAnotada | null;
  revisionSaliente: number;
  revisionNueva: number;
  /** Códigos de `motivosDesactualizada` de la nueva (vacío = al día). */
  desactualizada: readonly string[];
}): "sin_calcular" | "corte" | "desactualizada" | "sin_herencia" | "viva_cambio" | "nueva_cambio" | null {
  if (!a.nueva.calculado_at || a.nueva.calculo_incompleto === true) return "sin_calcular";
  if (a.nueva.hasta_periodo.slice(0, 7) !== a.kPrima) return "corte";
  if (a.desactualizada.length > 0) return "desactualizada";
  if (!a.herencia || a.herencia.saliente_id !== a.salienteId) return "sin_herencia";
  if (a.herencia.revision_saliente !== a.revisionSaliente) return "viva_cambio";
  if (a.herencia.revision_nueva !== a.revisionNueva) return "nueva_cambio";
  return null;
}

// ─── Lo que devuelven las funciones SQL ───

const MOTIVOS: readonly MotivoNoHeredada[] = ["sin_fila", "fila_inactiva", "sin_registro", "registro_inactivo", "sin_decidir", "escalada", "decidido_distinto"];
const esObjeto = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
const texto = (x: unknown): string | null => (typeof x === "string" ? x : null);
const numero = (x: unknown): number | null => (x === null || x === undefined || x === "" ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const objetivoDe = (x: unknown): "registro" | "total_tienda" => (x === "total_tienda" ? "total_tienda" : "registro");

/** `registrar_herencia_anio` → lo que la ruta necesita. `null` si no tiene la forma esperada. */
export type ResultadoHerenciaSql = {
  herencia_evento_id: string;
  anio_nuevo: number;
  k: string;
  revision_saliente: number;
  heredadas: number;
  no_heredadas: Omit<NoHeredadaApi, "nombre">[];
  bajo_vendido: Omit<BajoVendidoApi, "nombre">[];
  por_motivo: Partial<Record<MotivoNoHeredada, number>>;
};

export function comoHerencia(json: unknown): ResultadoHerenciaSql | null {
  if (!esObjeto(json) || typeof json.herencia_evento_id !== "string") return null;
  const anio = numero(json.anio_nuevo);
  const k = texto(json.k);
  if (anio === null || k === null) return null;
  const no = Array.isArray(json.no_heredadas) ? json.no_heredadas.filter(esObjeto) : [];
  const bajo = Array.isArray(json.bajo_vendido) ? json.bajo_vendido.filter(esObjeto) : [];
  const porMotivo: Partial<Record<MotivoNoHeredada, number>> = {};
  if (esObjeto(json.por_motivo)) for (const m of MOTIVOS) if (json.por_motivo[m] !== undefined) porMotivo[m] = Number(json.por_motivo[m]);
  return {
    herencia_evento_id: json.herencia_evento_id,
    anio_nuevo: anio,
    k,
    revision_saliente: numero(json.revision_saliente) ?? 0,
    heredadas: numero(json.heredadas) ?? 0,
    no_heredadas: no.map((x) => ({
      objetivo: objetivoDe(x.objetivo),
      clave: texto(x.clave),
      tienda_id: texto(x.tienda_id),
      motivo: MOTIVOS.includes(x.motivo as MotivoNoHeredada) ? (x.motivo as MotivoNoHeredada) : "sin_registro",
      decidido: numero(x.decidido) ?? 0,
      decidido_nueva: numero(x.decidido_nueva),
    })),
    bajo_vendido: bajo.map((x) => ({ objetivo: objetivoDe(x.objetivo), clave: texto(x.clave), tienda_id: texto(x.tienda_id), decidido: numero(x.decidido) ?? 0, vendido: numero(x.vendido) ?? 0 })),
    por_motivo: porMotivo,
  };
}

/** `pasar_viva` → lo que la ruta necesita. `null` si no tiene la forma esperada. */
export type ResultadoPaseSql = { viva_id: string; foto_cierre_id: string; foto_referencia_id: string | null; nombre_foto: string; repetida: boolean };

export function comoPase(json: unknown): ResultadoPaseSql | null {
  if (!esObjeto(json) || typeof json.viva_id !== "string" || typeof json.foto_cierre_id !== "string") return null;
  return {
    viva_id: json.viva_id,
    foto_cierre_id: json.foto_cierre_id,
    foto_referencia_id: texto(json.foto_referencia_id),
    nombre_foto: texto(json.nombre_foto) ?? "",
    repetida: json.repetida === true,
  };
}

/** La herencia para la API, con el nombre legible de cada fila o tienda (`nombreDe`). */
export function herenciaApi(h: ResultadoHerenciaSql, nombreDe: (x: { objetivo: "registro" | "total_tienda"; clave: string | null; tienda_id: string | null }) => string): HerenciaApi {
  return {
    anio_nuevo: h.anio_nuevo,
    k: h.k,
    heredadas: h.heredadas,
    no_heredadas: h.no_heredadas.map((x) => ({ ...x, nombre: nombreDe(x) })),
    bajo_vendido: h.bajo_vendido.map((x) => ({ ...x, nombre: nombreDe(x) })),
    por_motivo: h.por_motivo,
  };
}

/**
 * I4 (§5.6.2): de qué proyección sale el «plan anterior» de un cálculo del año `anio`: la viva de `anio − 1` (mientras se prepara el año nuevo);
 * después del pase, su foto `cierre_anio`; sin ninguna de las dos (antes del paso a la viva, o años viejos), la cerrada de `anio − 1` como siempre.
 */
export function fuentePlanAnterior<P extends { anio_en_curso: number }>(anio: number, o: { viva: P | null; cierreAnio: P | null; cerrada: P | null }): P | null {
  if (o.viva && o.viva.anio_en_curso === anio - 1) return o.viva;
  if (o.cierreAnio && o.cierreAnio.anio_en_curso === anio - 1) return o.cierreAnio;
  return o.cerrada;
}
