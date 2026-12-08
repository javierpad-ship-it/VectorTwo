import { DIAGNOSTICOS_REVISABLES, type Ambito, type Diagnostico, type DiagnosticoRevisable, type ParametrosSeguimientoApi, type Semaforo, type UmbralesSeguimiento } from "./tipos-api";

/**
 * Reglas puras del seguimiento mensual (ficha 07i, §5). Constantes y reglas de un nodo: sin datos, sin reloj ni fechas del sistema. Los umbrales son
 * constantes del código en esta entrega; cada revisión guarda en su foto los que se usaron.
 */

export const VERSION_SEGUIMIENTO = 1;
/** > 5 % alerta. */
export const UMBRAL_DESVIO_PCT = 5;
/** > 10 % rojo. */
export const UMBRAL_ROJO_PCT = 10;
/** real > 1,05 × ritmo → venta fuerte; si no, plan corto (I4). */
export const VENTA_FUERTE_SOBRE_RITMO_PCT = 5;
/** u de plan en la ventana [P4]. */
export const VOLUMEN_MIN_GML = 300;
/** |Δ u| mínimo para alertar en GML [P4]. */
export const MIN_DESVIO_U_GML = 150;
export const SENSIBILIDAD_VOLUMEN = [300, 600, 1000] as const;
export const FACTOR_CIERRE_MIN = 0.5;
export const FACTOR_CIERRE_MAX = 1.5;
export const MIN_NOTA_CONFIRMAR = 10;
export const MAX_NOTA = 500;
/** Tope del historial de revisiones que devuelve `GET /api/seguimiento/revisiones`. */
export const MAX_REVISIONES = 100;

export const UMBRALES_DEFECTO: UmbralesSeguimiento = {
  umbral_pct: UMBRAL_DESVIO_PCT,
  rojo_pct: UMBRAL_ROJO_PCT,
  venta_fuerte_pct: VENTA_FUERTE_SOBRE_RITMO_PCT,
  volumen_min_gml: VOLUMEN_MIN_GML,
  min_desvio_u_gml: MIN_DESVIO_U_GML,
  factor_min: FACTOR_CIERRE_MIN,
  factor_max: FACTOR_CIERRE_MAX,
};

/** Los parámetros que viajan en la respuesta y en la foto de cada revisión. */
export function parametrosApi(p: UmbralesSeguimiento = UMBRALES_DEFECTO): ParametrosSeguimientoApi {
  return {
    umbral_pct: p.umbral_pct,
    rojo_pct: p.rojo_pct,
    volumen_min_gml: p.volumen_min_gml,
    min_desvio_u_gml: p.min_desvio_u_gml,
    factor_min: p.factor_min,
    factor_max: p.factor_max,
    version_seguimiento: VERSION_SEGUIMIENTO,
  };
}

/**
 * Lleva una cifra decimal (ritmo, resto) a la rejilla de 1/1024 u. Con todas las cifras en esa rejilla las sumas del árbol son exactas en coma flotante
 * (SG2: el total es la suma de los géneros bit a bit, en cualquier orden) y `desvio_por_plan_u + desvio_por_venta_u = desvio_u` sin error (SG21). El
 * error que introduce (< 0,0005 u) no se ve: la pantalla redondea a unidades o a un decimal.
 */
export const cuantizar = (x: number): number => Math.round(x * 1024) / 1024;

// ─── Meses ───

const dos = (n: number) => String(n).padStart(2, "0");
export const mesTexto = (anio: number, mes: number): string => `${anio}-${dos(mes)}`;

/**
 * §5.1. `W = {k+1, k+2, …}` mientras el mes esté publicado y sea `≤ min(k', diciembre de Y)`; se corta en el primer mes sin carga y los meses publicados
 * después de ese hueco van en `faltantes` (no se usan). `hueco` es el primer mes sin carga (el que falta publicar), o `null`. `k ≥ k'` o `k = 12` → vacía.
 * Año terminado (I1): `max(W) = 12` y `k' > diciembre de Y` (se publicó enero de `Y+1`).
 */
export function ventanaSeguimiento(a: { anio: number; k: number; kPrima: string; publicados: ReadonlySet<string> }): {
  meses: string[];
  mesesIdx: number[];
  faltantes: string[];
  hueco: string | null;
  hastaVentana: string | null;
  anioTerminado: boolean;
} {
  const dic = mesTexto(a.anio, 12);
  const limite = a.kPrima < dic ? a.kPrima : dic;
  const meses: string[] = [];
  const mesesIdx: number[] = [];
  const faltantes: string[] = [];
  let hueco: string | null = null;
  for (let m = a.k + 1; m <= 12; m++) {
    const p = mesTexto(a.anio, m);
    if (p > limite) break;
    if (hueco === null && !a.publicados.has(p)) hueco = p;
    if (hueco !== null) {
      if (a.publicados.has(p)) faltantes.push(p);
      continue;
    }
    meses.push(p);
    mesesIdx.push(m);
  }
  if (faltantes.length === 0) hueco = null;
  const hastaVentana = meses.length > 0 ? meses[meses.length - 1] : null;
  return { meses, mesesIdx, faltantes, hueco, hastaVentana, anioTerminado: mesesIdx[mesesIdx.length - 1] === 12 && a.kPrima > dic };
}

/** `plan_f = Σ_{m∈W} meses_f[m]`; `null` si el registro no tiene meses (fila excluida). */
export function planVentana(meses: readonly number[] | null, mesesIdx: readonly number[]): number | null {
  if (meses === null) return null;
  let s = 0;
  for (const m of mesesIdx) s += meses[m - 1] ?? 0;
  return s;
}

/** `(real/base − 1) × 100`; null si `base ≤ 0`. */
export function desvioPct(real: number, base: number): number | null {
  if (!(base > 0) || !Number.isFinite(real)) return null;
  return (real / base - 1) * 100;
}

/**
 * §5.3. Comparación entera (sin flotantes en el borde) y simétrica: verde si `100·|real − plan| ≤ U·plan`; ámbar si además `≤ R·plan`; rojo en otro caso.
 * `plan ≤ 0` → gris (sin plan).
 */
export function semaforoDe(real: number, plan: number, p: UmbralesSeguimiento = UMBRALES_DEFECTO): Semaforo {
  if (!(plan > 0)) return "gris";
  const d = 100 * Math.abs(real - plan);
  if (d <= p.umbral_pct * plan) return "verde";
  if (d <= p.rojo_pct * plan) return "ambar";
  return "rojo";
}

/** §5.4, en el orden de la tabla y con los valores sin redondear. En agrupación de marca, tienda y mes es informativo (sin volumen mínimo). */
export function diagnosticoDe(n: { ambito: Ambito; plan: number; real: number; ritmo: number }, p: UmbralesSeguimiento = UMBRALES_DEFECTO): Diagnostico {
  const { plan, real, ritmo } = n;
  if (!(plan > 0)) return "sin_plan";
  if (n.ambito === "gml" && plan < p.volumen_min_gml) return "poco_volumen";
  if (100 * Math.abs(real - plan) <= p.umbral_pct * plan) return "en_linea";
  if (real > plan) return 100 * real > (100 + p.venta_fuerte_pct) * ritmo ? "venta_fuerte" : "plan_corto";
  return 100 * (ritmo - real) <= p.umbral_pct * ritmo ? "plan_inalcanzable" : "venta_floja";
}

/** Los cuatro diagnósticos que alertan y se revisan. */
export function generaAlerta(d: Diagnostico): d is DiagnosticoRevisable {
  return (DIAGNOSTICOS_REVISABLES as readonly string[]).includes(d);
}

/**
 * §5.5. Alerta = referencia por defecto, segmento red [P2], año no terminado (I1), diagnóstico revisable y, solo en GML, `|Δ u| ≥ MIN_DESVIO_U_GML` [P4].
 * Un GML revisable bajo ese mínimo lleva `bajoMinimoU` (I6) y no alerta, sea cual sea la referencia o el segmento (es lo que pinta la insignia gris).
 */
export function alertaDe(
  n: { ambito: Ambito; diagnostico: Diagnostico; desvioU: number; esPorDefecto: boolean; segmento: string; anioTerminado: boolean },
  p: UmbralesSeguimiento = UMBRALES_DEFECTO
): { alerta: boolean; bajoMinimoU: boolean } {
  const revisable = generaAlerta(n.diagnostico);
  const bajoMinimoU = revisable && n.ambito === "gml" && Math.abs(n.desvioU) < p.min_desvio_u_gml;
  return { alerta: revisable && !bajoMinimoU && n.esPorDefecto && n.segmento === "red" && !n.anioTerminado, bajoMinimoU };
}

/**
 * §5.6, por nodo: `factor = clamp(Σ real / Σ ritmo, 0,5, 1,5)` (Σ ritmo ≤ 0 → 1) y `cierre = vendido + real + resto × factor`, entero («estimado»).
 * Con la ventana hasta diciembre, `resto = 0` y el cierre es el real del año.
 */
export function cierreEstimado(n: { vendidoK: number; real: number; ritmo: number; resto: number }, p: UmbralesSeguimiento = UMBRALES_DEFECTO): number {
  const factor = n.ritmo > 0 ? Math.min(p.factor_max, Math.max(p.factor_min, n.real / n.ritmo)) : 1;
  return Math.round(n.vendidoK + n.real + n.resto * factor);
}

// ─── Claves de nodo ───

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `"total"` | `genero_id` | `` `${genero_id}.${mundo_id}` `` | `gml_id`. */
export function claveDeNodo(n: { ambito: Ambito; genero_id?: string | null; mundo_id?: string | null; gml_id?: string | null }): string {
  switch (n.ambito) {
    case "total":
      return "total";
    case "genero":
      return n.genero_id ?? "";
    case "genero_mundo":
      return `${n.genero_id ?? ""}.${n.mundo_id ?? ""}`;
    case "gml":
      return n.gml_id ?? "";
  }
}

/** La inversa de `claveDeNodo`, con los ids validados (minúsculas); `null` si la clave no tiene la forma del ámbito. */
export function nodoDeClave(ambito: Ambito, clave: string): { genero_id: string | null; mundo_id: string | null; gml_id: string | null } | null {
  const c = clave.trim().toLowerCase();
  switch (ambito) {
    case "total":
      return c === "total" ? { genero_id: null, mundo_id: null, gml_id: null } : null;
    case "genero":
      return UUID.test(c) ? { genero_id: c, mundo_id: null, gml_id: null } : null;
    case "genero_mundo": {
      const [g, m, ...resto] = c.split(".");
      return resto.length === 0 && g !== undefined && m !== undefined && UUID.test(g) && UUID.test(m) ? { genero_id: g, mundo_id: m, gml_id: null } : null;
    }
    case "gml":
      return UUID.test(c) ? { genero_id: null, mundo_id: null, gml_id: c } : null;
  }
}

// ─── Revisión vigente (§5.5, I7) ───

type RevisionComparable = {
  proyeccion_id: string;
  ambito: Ambito;
  clave: string;
  hasta_ventana: string;
  huella_cargas: string;
  diagnostico: DiagnosticoRevisable;
  created_at: string;
};

const masReciente = <R extends { created_at: string }>(a: R, b: R): boolean => Date.parse(a.created_at) > Date.parse(b.created_at);

/**
 * La revisión que vale hoy para un nodo. Propia: la más reciente con la misma referencia, ámbito, nodo, `hasta_ventana` y huella de las cargas de la
 * ventana (otro `hasta_ventana` u otra huella reabren; otro `k'` con la misma ventana no). Si no hay propia, la heredada (I7): la más reciente del
 * género × mundo o del género del nodo (los `ancestros`, del más cercano al más lejano) con EL MISMO diagnóstico que el nodo tiene hoy; empate en la
 * fecha, el nivel más cercano. El total no cubre a nadie (no se pasa como ancestro).
 */
export function revisionVigente<R extends RevisionComparable>(
  revisiones: readonly R[],
  nodo: { referenciaId: string; ambito: Ambito; clave: string; diagnostico: Diagnostico; ancestros: readonly { ambito: "genero_mundo" | "genero"; clave: string }[] },
  hastaVentana: string,
  huellaCargas: string
): { revision: R; heredada: boolean } | null {
  const deHoy = revisiones.filter((r) => r.proyeccion_id === nodo.referenciaId && r.hasta_ventana === hastaVentana && r.huella_cargas === huellaCargas);
  let propia: R | null = null;
  for (const r of deHoy) if (r.ambito === nodo.ambito && r.clave === nodo.clave && (propia === null || masReciente(r, propia))) propia = r;
  if (propia) return { revision: propia, heredada: false };
  if (!generaAlerta(nodo.diagnostico)) return null;
  let heredada: R | null = null;
  for (const a of nodo.ancestros) {
    for (const r of deHoy) {
      if (r.ambito !== a.ambito || r.clave !== a.clave || r.diagnostico !== nodo.diagnostico) continue;
      // Recorrer del nivel más cercano al más lejano y exigir «estrictamente más reciente» deja, en un empate, la del nivel más cercano.
      if (heredada === null || masReciente(r, heredada)) heredada = r;
    }
  }
  return heredada ? { revision: heredada, heredada: true } : null;
}

// ─── Referencia elegible y revisión (§3.3) ───

/**
 * §3.3 `GET /opciones`: una referencia distinta de la por defecto es elegible si está cerrada o archivada, se cerró (`cerrada_at` no nulo) o es una
 * foto (07k: `foto_motivo` no nulo), está activa,
 * es del año de la por defecto (sin por defecto, el año de `k'`) y su ventana no está vacía (`hasta_periodo < min(k', diciembre de su año)`). La por
 * defecto no pasa por aquí: siempre es elegible.
 */
export function referenciaElegible(
  p: { estado: string; cerrada_at: string | null; foto_motivo?: string | null; activo: boolean | null; anio: number; hastaPeriodo: string },
  a: { anioDefecto: number | null; kPrima: string }
): boolean {
  if (p.estado !== "cerrada" && p.estado !== "archivada") return false;
  if ((p.cerrada_at === null && (p.foto_motivo ?? null) === null) || p.activo === false) return false;
  if (p.anio !== (a.anioDefecto ?? Number(a.kPrima.slice(0, 4)))) return false;
  const dic = mesTexto(p.anio, 12);
  const limite = a.kPrima < dic ? a.kPrima : dic;
  return p.hastaPeriodo.slice(0, 7) < limite;
}

/** Confirmar exige nota de `MIN_NOTA_CONFIRMAR` caracteres o más sin contar los espacios de los bordes (como el `check` de la base); ajustar no. */
export function notaSuficiente(accion: "confirmar" | "ajustar", nota: string | null | undefined): boolean {
  return accion === "ajustar" || (nota ?? "").trim().length >= MIN_NOTA_CONFIRMAR;
}

/** Los ámbitos de arriba que pueden cubrir a un nodo (I7), del más cercano al más lejano. El total no cubre a nadie. */
export function ancestrosDe(n: { ambito: Ambito; genero_id: string | null; mundo_id: string | null }): { ambito: "genero_mundo" | "genero"; clave: string }[] {
  if (n.genero_id === null) return [];
  if (n.ambito === "gml" && n.mundo_id !== null) return [{ ambito: "genero_mundo", clave: `${n.genero_id}.${n.mundo_id}` }, { ambito: "genero", clave: n.genero_id }];
  if (n.ambito === "genero_mundo") return [{ ambito: "genero", clave: n.genero_id }];
  return [];
}
