import { hastaPorDefecto } from "@/lib/curvas/anios";
import { planHorizonte } from "@/lib/flujo/filas";
import type { RechazoRegla } from "./reglas";

/**
 * 07k (E1, decisiones 334 a 338): reglas PURAS de la proyección viva. Quién lee Compras, qué destino tiene la Mesa, qué se responde al tomar una
 * foto y cómo se traducen los códigos de las funciones SQL de la `0055`. Sin base ni red: las usa `viva.ts` (servidor) y las prueba
 * `tests/proyeccion.viva.test.ts`. Ningún otro archivo elige «la que usa Compras» o «la en trabajo más reciente» por su cuenta (R13).
 */

/** Lo mínimo de una proyección para elegir. `es_viva` y `foto_motivo` son de la `0055` (ausentes = `false` / `null`). */
export type ProyeccionElegible = {
  id: string;
  estado: string;
  anio_en_curso: number;
  activo?: boolean | null;
  updated_at: string;
  es_viva?: boolean | null;
  foto_motivo?: string | null;
};

export type FuenteCompras = "viva" | "foto_referencia" | "cerrada_transicion";
export type MotivoFoto = "calculando" | "calculo_incompleto" | null;
export type Cubre = "en_curso" | "siguiente";

/**
 * 07k §3.3 y §4.4: los sellos del Flujo sobre la proyección viva («Sin decidir» por fila y la salud barata: meses que no suman, filas sin decidir,
 * corte atrasado) solo existen cuando Compras lee la viva o su foto de referencia (un cálculo en curso o incompleto de la viva). Antes del paso
 * (`cerrada_transicion`) el Flujo se ve exactamente como siempre: la cerrada ya pasó su cierre y no lleva sellos. La misma regla que
 * `bandaMesesNoSuman` y `bandaFotoEnUso` en pantalla.
 */
export function conSellosDeViva(fuente: FuenteCompras | null | undefined): boolean {
  return fuente === "viva" || fuente === "foto_referencia";
}

/** Cómo cubre una proyección del año `anioProyeccion` el año pedido (regla 33 de M8, `planHorizonte`): el suyo o el siguiente; `null` si ninguno. */
export function cubreDe(anioProyeccion: number, anio: number): Cubre | null {
  if (anioProyeccion === anio) return "en_curso";
  if (anioProyeccion === anio - 1) return "siguiente";
  return null;
}

/** La viva de una lista (a lo sumo una: `proyecciones_viva_uniq`); `null` si no hay (antes del paso de los datos). */
export function vivaDeLista<P extends ProyeccionElegible>(proyecciones: readonly P[]): P | null {
  return proyecciones.find((p) => p.es_viva === true && p.estado === "en_trabajo" && p.activo !== false) ?? null;
}

export type EntradaCompras<P extends ProyeccionElegible> = {
  anio: number;
  viva: (P & { calculando: boolean; calculo_incompleto: boolean }) | null;
  /** La foto de referencia de `(año de la viva, k')`, si existe (R6: si falta, la viva vale como tal). */
  fotoReferencia: P | null;
  /** Sin viva (modo de transición): las cerradas, de la más reciente a la más antigua (la regla de hoy, `buscarCerrada`). */
  cerradas: readonly P[];
};

export type EleccionCompras<P> = { proyeccion: P; fuente: FuenteCompras; motivo_foto: MotivoFoto; cubre: Cubre };

/**
 * §3.1, regla de lectura de Compras: la viva; si se está calculando o quedó con un cálculo incompleto, la foto de referencia de `k'` (R14); sin
 * foto de referencia, la viva igual (R6: sin referencia la viva no cambió desde entonces). Sin viva (antes del paso), la cerrada que cubre el año,
 * con la regla de hoy. `null` = ninguna cubre el año (`404 sin_proyeccion`).
 */
export function elegirProyeccionDeCompras<P extends ProyeccionElegible>(e: EntradaCompras<P>): EleccionCompras<P> | null {
  if (e.viva) {
    const cubre = cubreDe(e.viva.anio_en_curso, e.anio);
    if (cubre === null) return null;
    const motivo: MotivoFoto = e.viva.calculo_incompleto ? "calculo_incompleto" : e.viva.calculando ? "calculando" : null;
    if (motivo !== null && e.fotoReferencia) return { proyeccion: e.fotoReferencia, fuente: "foto_referencia", motivo_foto: motivo, cubre };
    return { proyeccion: e.viva, fuente: "viva", motivo_foto: null, cubre };
  }
  const delAnio = e.cerradas.find((p) => p.estado === "cerrada" && p.anio_en_curso === e.anio);
  if (delAnio) return { proyeccion: delAnio, fuente: "cerrada_transicion", motivo_foto: null, cubre: "en_curso" };
  const anterior = e.cerradas.find((p) => p.estado === "cerrada" && p.anio_en_curso === e.anio - 1);
  if (anterior) return { proyeccion: anterior, fuente: "cerrada_transicion", motivo_foto: null, cubre: "siguiente" };
  return null;
}

/**
 * La proyección que usa Compras dentro de una lista ya leída (M14 y 07i, que leen todas las proyecciones): con la MISMA regla que el Flujo,
 * `k' = hastaPorDefecto(publicados, hoy)` y `planHorizonte(k', años)`. Con viva, la viva (si cubre el año de `k'+1`); sin viva, la cerrada de hoy.
 * No mira el cálculo en curso (eso lo decide `elegirProyeccionDeCompras`, que sí lee la foto): aquí se pregunta qué proyección se abre.
 */
export function proyeccionQueUsaComprasDeLista<P extends ProyeccionElegible>(
  proyecciones: readonly P[],
  publicados: Iterable<string>,
  hoy: string
): { ultimoPublicado: string | null; usaCompras: P | null } {
  const ultimoPublicado = hastaPorDefecto(publicados, hoy);
  if (ultimoPublicado === null) return { ultimoPublicado, usaCompras: null };
  const viva = vivaDeLista(proyecciones);
  if (viva) {
    const plan = planHorizonte(ultimoPublicado, [viva.anio_en_curso]);
    return { ultimoPublicado, usaCompras: plan ? viva : null };
  }
  const cerradas = proyecciones.filter((p) => p.estado === "cerrada");
  const plan = planHorizonte(ultimoPublicado, cerradas.map((p) => p.anio_en_curso));
  return { ultimoPublicado, usaCompras: plan ? (cerradas.find((p) => p.anio_en_curso === plan.anio_cerrada) ?? null) : null };
}

/**
 * Los destinos de escritura de la Mesa del año `anio` (07j; §3.4 de 07k), en el orden en que se ofrecen. Con viva: solo la viva, si es de ese año
 * (si no, ninguno: `sin_viva_del_anio`). Sin viva (modo de transición): la regla de hoy, las activas en trabajo de ese año, la modificada más
 * recientemente primero. Una en preparación del año siguiente (cambio de año, E3) nunca es destino mientras haya viva (R13).
 */
export function destinosDeEscritura<P extends ProyeccionElegible>(proyecciones: readonly P[], anio: number): P[] {
  const viva = vivaDeLista(proyecciones);
  if (viva) return viva.anio_en_curso === anio ? [viva] : [];
  return proyecciones
    .filter((p) => p.activo !== false && p.estado === "en_trabajo" && p.anio_en_curso === anio)
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0));
}

/**
 * 07k §3.4 (E3): ¿puede la Mesa escribir en `proyeccion`? Sin viva (modo de transición), lo de siempre (`null`: la regla de estado de la mesa).
 * Con viva: solo en la viva (`409 proyeccion_no_editable`; p. ej. la proyección en preparación del cambio de año) y solo si es del año de la mesa,
 * el de `k'` (`409 sin_viva_del_anio`: se publicó enero y todavía no se abrió el año nuevo). `anioMesa = null` (sin meses publicados) no rechaza.
 */
export function rechazoDestinoMesa(a: { proyeccionId: string; viva: { id: string; nombre: string; anio_en_curso: number } | null; anioMesa: number | null }): RechazoRegla | null {
  if (!a.viva) return null;
  if (a.proyeccionId !== a.viva.id) {
    return { status: 409, codigo: "proyeccion_no_editable", mensaje: `La mesa escribe solo en la proyección viva («${a.viva.nombre}»). Vuelve a cargar.` };
  }
  if (a.anioMesa !== null && a.viva.anio_en_curso !== a.anioMesa) {
    return {
      status: 409,
      codigo: "sin_viva_del_anio",
      mensaje: `La proyección viva es de ${a.viva.anio_en_curso} y la mesa es de ${a.anioMesa}: abre ${a.anioMesa}–${a.anioMesa + 1} en Proyección para escribir la mesa.`,
    };
  }
  return null;
}

/** La que se abre por defecto donde hace falta «la en trabajo» (M14, Inicio, 07i «Ajustar»): la viva; sin viva, la en trabajo más reciente. */
export function enTrabajoPorDefecto<P extends ProyeccionElegible>(proyecciones: readonly P[], anio?: number): P | null {
  const viva = vivaDeLista(proyecciones);
  if (viva) return anio === undefined || viva.anio_en_curso === anio ? viva : null;
  let mejor: P | null = null;
  for (const p of proyecciones) {
    if (p.estado !== "en_trabajo" || p.activo === false || (anio !== undefined && p.anio_en_curso !== anio)) continue;
    if (mejor === null || p.updated_at > mejor.updated_at || (p.updated_at === mejor.updated_at && p.id > mejor.id)) mejor = p;
  }
  return mejor;
}

// ─── Fotos ───

export const MOTIVOS_FOTO = ["mensual", "manual", "aprobacion", "cierre_anio", "cerrada_anterior"] as const;
export type MotivoFotoDb = (typeof MOTIVOS_FOTO)[number];
/** Los cuatro tipos que ve Javier (§4.2): la cerrada anterior se muestra como «Mensual», con su nota. */
export type TipoFotoApi = "mensual" | "manual" | "aprobacion" | "cierre_anio";

export function tipoFotoDe(motivo: string | null | undefined): TipoFotoApi | null {
  if (motivo === "mensual" || motivo === "cerrada_anterior") return "mensual";
  if (motivo === "manual" || motivo === "aprobacion" || motivo === "cierre_anio") return motivo;
  return null;
}

export const ETIQUETA_TIPO_FOTO: Record<TipoFotoApi, string> = {
  mensual: "Mensual",
  manual: "Guardada a mano",
  aprobacion: "Aprobación de dirección",
  cierre_anio: "Cierre de año",
};

/** Una foto es de solo lectura en todas partes: el `409 archivada` de hoy con su propio texto (§3.2). */
export const MENSAJE_FOTO_SOLO_LECTURA = "Es una foto: solo lectura.";

export function rechazoFoto(p: { foto_motivo?: string | null }): RechazoRegla | null {
  return p.foto_motivo ? { status: 409, codigo: "archivada", mensaje: MENSAJE_FOTO_SOLO_LECTURA } : null;
}

// ─── Mensajes y códigos ───

export const MENSAJES_VIVA = {
  /** Solo sin viva (antes del paso): Compras lee la cerrada del año, así que lo que falta es cerrar una. Con viva, `mensajeSinProyeccion`. */
  sin_proyeccion: "Todavía no hay una proyección cerrada que alimente Compras. Cierra la del año en Proyección.",
  sin_viva: "Todavía no hay una proyección viva: el paso a la proyección viva no se hizo.",
  no_es_viva: "Esa proyección no es la viva: solo la viva se actualiza, se fotografía y se aprueba.",
  calculo_en_curso: "La proyección se está recalculando (o el último cálculo no terminó): espera a que termine y vuelve a intentarlo.",
  nombre_repetido: "Ya hay una proyección o foto con ese nombre en el año. Elige otro.",
  payload_invalido: "No se pudo tomar la foto: faltan datos o no hay meses publicados.",
  retirada: "Ya no se cierra ni se archiva: la proyección viva es la que usa Compras. Guarda una foto si quieres conservar este momento.",
  una_sola_viva: "Ya hay una proyección viva: es la única que se trabaja. Para conservar un momento, guarda una foto.",
  no_se_elimina: "La proyección viva y las fotos no se eliminan.",
  ya_al_dia: "La proyección ya tiene los datos hasta el último mes publicado.",
  sin_mes: "Todavía no hay meses publicados en Venta y stock.",
} as const;

export type CodigoViva = keyof typeof MENSAJES_VIVA;

/**
 * El texto del `404 sin_proyeccion` (Flujo, Huecos, Compras y `GET /api/proyeccion/cerrada`) según haya viva: sin viva (antes del paso) falta
 * cerrar la proyección del año; con viva, la viva no cubre los meses que mira Compras (p. ej. un cambio de año pendiente).
 */
export function mensajeSinProyeccion(viva: { anio_en_curso: number } | null, anio?: number): string {
  if (!viva) return MENSAJES_VIVA.sin_proyeccion;
  return anio === undefined
    ? `La proyección viva (${viva.anio_en_curso}) no cubre los meses que mira Compras. Revísala en Proyección.`
    : `La proyección viva (${viva.anio_en_curso}) no cubre ${anio}. Revísala en Proyección.`;
}

/**
 * SQLSTATE de `tomar_foto_proyeccion` (`FT001` a `FT004`) → la respuesta que ve la pantalla. `null` = otro error (lo traduce `traducirErrorDb`).
 */
export function rechazoDeFoto(codigoSql: string | undefined): RechazoRegla | null {
  switch (codigoSql) {
    case "FT001":
      return { status: 409, codigo: "calculo_en_curso", mensaje: MENSAJES_VIVA.calculo_en_curso };
    case "FT002":
      return { status: 409, codigo: "no_es_viva", mensaje: MENSAJES_VIVA.no_es_viva };
    case "FT003":
      return { status: 409, codigo: "payload_invalido", mensaje: MENSAJES_VIVA.payload_invalido };
    case "FT004":
      return { status: 409, codigo: "nombre_repetido", mensaje: MENSAJES_VIVA.nombre_repetido };
    default:
      return null;
  }
}

/** Lo que devuelve `tomar_foto_proyeccion`: `{ foto_id, repetida, reutilizada, huella, anio, periodo }`; lo que no tenga la forma, `null`. */
export type ResultadoFotoSql = { foto_id: string; repetida: boolean; reutilizada: boolean; huella: string | null; anio: number | null; periodo: string | null };

export function comoResultadoFoto(json: unknown): ResultadoFotoSql | null {
  if (json === null || typeof json !== "object" || Array.isArray(json)) return null;
  const o = json as Record<string, unknown>;
  if (typeof o.foto_id !== "string") return null;
  return {
    foto_id: o.foto_id,
    repetida: o.repetida === true,
    reutilizada: o.reutilizada === true,
    huella: typeof o.huella === "string" ? o.huella : null,
    anio: typeof o.anio === "number" ? o.anio : null,
    periodo: typeof o.periodo === "string" ? o.periodo : null,
  };
}

// ─── Avanzar el corte (§5.3, decisión 342) ───

/**
 * ¿Se puede avanzar el corte de la viva a `hasta`? `null` = sí. `hasta` es `aaaa-mm` (por defecto `k'`). Reglas: tiene que ser la viva; `k'`
 * tiene que existir; el mes pedido no puede pasar de `k'` ni quedar fuera del año de la viva o del siguiente (eso lo resuelve E3) y tiene que ser
 * posterior al corte actual (`409 ya_al_dia`). Que el mes esté publicado lo comprueba el servicio con las cargas (`hasta_periodo_sin_cargar`).
 */
export function rechazoAvanzarCorte(a: { esViva: boolean; hastaActual: string; hastaPedido: string | null; kPrima: string | null; anioEnCurso: number }): RechazoRegla | null {
  if (!a.esViva) return { status: 409, codigo: "no_es_viva", mensaje: MENSAJES_VIVA.no_es_viva };
  if (a.kPrima === null) return { status: 409, codigo: "sin_mes", mensaje: MENSAJES_VIVA.sin_mes };
  const hasta = a.hastaPedido ?? a.kPrima;
  if (hasta > a.kPrima) return { status: 409, codigo: "hasta_periodo_sin_cargar", mensaje: `El mes ${hasta} todavía no está publicado y terminado: el último es ${a.kPrima}.` };
  if (Number(hasta.slice(0, 4)) !== a.anioEnCurso) {
    return { status: 409, codigo: "hasta_fuera_de_rango", mensaje: `La proyección viva es de ${a.anioEnCurso}: «datos hasta» tiene que ser un mes de ese año. El año nuevo se abre aparte.` };
  }
  if (hasta <= a.hastaActual.slice(0, 7)) return { status: 409, codigo: "ya_al_dia", mensaje: MENSAJES_VIVA.ya_al_dia };
  return null;
}

/** `true` si `k'` está después del corte de la proyección (chip «Al día» → `corte_atrasado`). */
export function corteAtrasado(hastaPeriodo: string, kPrima: string | null): boolean {
  return kPrima !== null && kPrima > hastaPeriodo.slice(0, 7);
}

// ─── Totales y diferencias frente a la foto ───

/** Totales vigentes por año (`resumen.totales[año].total`: base y tiendas, lo que muestra la cabecera; `refrescarResumen` lo rehace tras cada decisión). */
export type TotalesPorAnio = Map<number, number>;

export function totalesDeResumen(resumen: unknown): TotalesPorAnio {
  const t: TotalesPorAnio = new Map();
  if (resumen === null || typeof resumen !== "object") return t;
  const totales = (resumen as { totales?: unknown }).totales;
  if (totales === null || typeof totales !== "object") return t;
  for (const [anio, v] of Object.entries(totales as Record<string, unknown>)) {
    const total = v !== null && typeof v === "object" ? (v as { total?: unknown }).total : undefined;
    if (typeof total === "number" && Number.isFinite(total) && /^\d{4}$/.test(anio)) t.set(Number(anio), total);
  }
  return t;
}

/** `cambios_desde_foto` (§3.2): Δ u por año entre la viva y la foto, en el orden de los años de la viva. */
export function cambiosDesdeFoto(viva: TotalesPorAnio, foto: TotalesPorAnio): { anio: number; delta_u: number }[] {
  const anios = [...new Set([...viva.keys(), ...foto.keys()])].sort((a, b) => a - b);
  return anios.map((anio) => ({ anio, delta_u: Math.round((viva.get(anio) ?? 0) - (foto.get(anio) ?? 0)) }));
}
