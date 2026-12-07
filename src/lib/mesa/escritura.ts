import { esNotaMesa, PREFIJO_NOTA_MESA } from "@/lib/proyeccion/nota-mesa";
import { esAdmin, type RolPlanificacion } from "@/lib/auth/roles";
import { repartirEntero } from "@/lib/proyeccion/reparto";
import { clavesDeBloques, mismaComposicion } from "./decisiones";
import type { AjustesLamina, BloquesEscritura, EstadoEscritura, FotoDecision, Fuente } from "./tipos-api";

/**
 * Escritura de una aprobación de la mesa en la proyección (ficha 07j, §5.7 a §5.9; E2, `0.22.2 · M7 m`). Puro, sin I/O:
 *   1. `destinoPorBloque`: el vector de la foto escalado al valor aprobado de cada año, sumado por bloque de escritura;
 *   2. `bloquesAEscribir`: [D7] (fuente Vector2 sin cambios y aperturas sin ajuste: no se tocan; si Vector2 cambió, `vector2_cambio`);
 *   3. `repartirEntreGml`: pesos de la foto, GML desactivados, mal clasificados (B5) y respaldo por Vector2;
 *   4. `repartirPorMix` (`Y+1`) y `repartirAnioEnCurso` (`Y`, con piso de lo vendido);
 *   5. `planLamina`: todo lo anterior → la cifra que le toca a cada registro de la lámina (el servidor la aplica con la lógica de M7);
 *   6. `clasificarManual`, `diffConVigente`, `claseLamina` (§5.8 y §5.9), `armarTandas`, `estadoEscrituraDe` y `traducirCodigoMesa`.
 * Todo en enteros con mayor resto y orden determinista (por `clave` de fila y por id de GML).
 */

// ─── Tipos ───

/** Un registro (`proyeccion_fila_anios`) de un GML de la lámina, con lo que el plan necesita. Solo registros activos de filas activas. */
export type RegistroEscritura = {
  id: string;
  fila_id: string;
  /** `tienda|gml|equivalencia|agrupación`: el orden determinista de los repartos. */
  clave: string;
  gml_id: string;
  agrupacion_marca_id: string;
  /** `null` = fila base. */
  tienda_id: string | null;
  anio: number;
  vendido: number;
  propuesto: number | null;
  decidido: number | null;
  /** `decidido ?? propuesto ?? 0`. */
  vigente: number;
  origen: string | null;
  decision_lote_id: string | null;
  decision_ia_fila_id: string | null;
  decidido_por_id: string | null;
  decidido_por_nombre: string | null;
  decidido_at: string | null;
  nota: string | null;
  /** `updated_at` en texto ISO con microsegundos (lo compara la función SQL). */
  updated_at: string;
};

export type GmlLamina = { gml_id: string; rol: "propio" | "mal_clasificado"; destino_gml_id: string | null; mundo_id: string | null; activo: boolean };

export type AprobacionAEscribir = {
  id: string;
  version: number;
  d_cierre: { fuente: Fuente; valor: number };
  d_siguiente: { fuente: Fuente; tiendas: number; aperturas: number; valor: number };
  /** Ajustes de tiendas de la aprobación (para [D7]). */
  tiendas: AjustesLamina;
  /** Agrupaciones fijadas de la aprobación (para [D7]). */
  mix: Readonly<Record<string, number>>;
};

export type CodigoRechazoMesa = "lamina_desactualizada" | "lamina_por_resolver" | "vector2_cambio" | "sin_filas" | "bloques_distintos" | "sin_aprobacion";
export type AvisoEscritura = "mix_sin_fila" | "mix_sin_filas_validas" | "menor_que_vendido" | "pesos_redistribuidos" | "cambios_sin_aprobar";

export type BloquePlan = {
  clave: string;
  anio: number;
  /** `null` = filas base; si no, la tienda (R511 en `Y`, apertura en `Y+1`). */
  tienda_id: string | null;
  apertura: boolean;
  total: number;
  /** Σ vigente de hoy de los registros del bloque. */
  antes: number;
  /** Σ de lo que le toca a cada registro (igual a `total` salvo `menor_que_vendido`). */
  despues: number;
  escribe: boolean;
  /**
   * [D7] con B2: la base de `Y+1` no se escribe por [D7] pero `Y` sí; para que el `propuesto` que B2 rehace no mueva el vigente de `Y+1` (R22, R37),
   * sus registros sin decidir se fijan en su vigente de hoy (la cifra no cambia). Solo `true` en ese bloque.
   */
  fija_vigente: boolean;
};

export type PlanLamina = {
  lamina_id: string;
  rechazo: CodigoRechazoMesa | null;
  avisos: AvisoEscritura[];
  bloques: BloquePlan[];
  /** Registro (`proyeccion_fila_anios.id`) → `decidido` que le toca. Solo los de bloques que se escriben. */
  objetivos: Map<string, number>;
  /** Años que no se escriben por [D7] (fuente Vector2 sin cambios). Un `Y+1` cuya base se fija en su vigente (`fija_vigente`) no está aquí. */
  anios_sin_escribir: number[];
  /** Aperturas cuyo bloque no se escribe por [D7]. */
  aperturas_sin_escribir: string[];
};

// ─── Utilidades ───

const porTexto = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const suma = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
const tieneClaves = (o: Readonly<Record<string, number>> | null | undefined): boolean => !!o && Object.keys(o).length > 0;

/** Mayor resto sobre una lista ordenada: la suma es exactamente `total` (pesos 0 → partes iguales). */
function repartir(total: number, pesos: readonly number[]): number[] {
  return repartirEntero(total, pesos) ?? [];
}

/** Bloque de escritura de un registro (`null` si no forma bloque: tiendas que cierran, tiendas de otros años). */
export function bloqueDeRegistro(r: Pick<RegistroEscritura, "anio" | "tienda_id">, b: BloquesEscritura): string | null {
  const Y = b.anio;
  if (r.anio === Y) {
    if (r.tienda_id === null) return `${Y}:base`;
    return b.nuevas_cierre.includes(r.tienda_id) ? `${Y}:${r.tienda_id}` : null;
  }
  if (r.anio === Y + 1) {
    if (r.tienda_id === null) return `${Y + 1}:base`;
    return b.aperturas_siguiente.includes(r.tienda_id) ? `${Y + 1}:${r.tienda_id}` : null;
  }
  return null;
}

// ─── Paso 1 · Total por bloque ───

/**
 * §5.7 paso 1: el vector de la foto escalado al valor aprobado de cada año (`repartirEntero`, en el orden de tiendas de los bloques, que es el de
 * código) y sumado por bloque. `Y`: base (antiguas) + cada `N(Y).nuevas_anterior`, = `d_cierre.valor`; `Y+1`: base = `d_siguiente.tiendas`;
 * aperturas = `d_siguiente.aperturas`.
 */
export function destinoPorBloque(foto: Pick<FotoDecision, "vector">, ap: Pick<AprobacionAEscribir, "d_cierre" | "d_siguiente">, b: BloquesEscritura): Map<string, number> {
  const Y = b.anio;
  const salida = new Map<string, number>();
  const escalar = (total: number, tiendas: readonly string[], vector: Readonly<Record<string, number>>): Map<string, number> => {
    const m = new Map<string, number>();
    if (tiendas.length === 0) return m;
    const partes = repartir(total, tiendas.map((t) => Math.max(0, vector[t] ?? 0)));
    tiendas.forEach((t, i) => m.set(t, partes[i] ?? 0));
    return m;
  };
  const tiendasY = [...b.base_cierre, ...b.nuevas_cierre];
  const y = escalar(ap.d_cierre.valor, tiendasY, foto.vector.cierre);
  salida.set(`${Y}:base`, suma(b.base_cierre.map((t) => y.get(t) ?? 0)));
  for (const t of b.nuevas_cierre) salida.set(`${Y}:${t}`, y.get(t) ?? 0);
  const s = escalar(ap.d_siguiente.tiendas, b.base_siguiente, foto.vector.siguiente);
  salida.set(`${Y + 1}:base`, suma(b.base_siguiente.map((t) => s.get(t) ?? 0)));
  const a = escalar(ap.d_siguiente.aperturas, b.aperturas_siguiente, foto.vector.siguiente);
  for (const t of b.aperturas_siguiente) salida.set(`${Y + 1}:${t}`, a.get(t) ?? 0);
  return salida;
}

// ─── Paso 1 b · Qué bloques se escriben [D7] ───

export type BloquesAEscribir = { rechazo: "vector2_cambio" | null; aniosSinEscribir: number[]; aperturasSinEscribir: string[] };

/**
 * [D7], I6. Año con fuente `vector2`, sin ajustes de tienda en ese año y (en `Y+1`) sin agrupaciones fijadas: si Σ vigente de hoy (tiendas actuales)
 * es lo aprobado, ese año no se escribe; si no, la lámina se rechaza con `vector2_cambio`. Bloque de una apertura sin ajuste y sin fijadas: si Σ
 * vigente de sus filas es lo aprobado para esa apertura, no se escribe.
 */
export function bloquesAEscribir(a: {
  aprobacion: AprobacionAEscribir;
  bloques: BloquesEscritura;
  /** Σ vigente de hoy por bloque. */
  vigentePorBloque: ReadonlyMap<string, number>;
  destino: ReadonlyMap<string, number>;
}): BloquesAEscribir {
  const { aprobacion: ap, bloques: b } = a;
  const Y = b.anio;
  const v = (k: string) => a.vigentePorBloque.get(k) ?? 0;
  const aniosSinEscribir: number[] = [];
  const aperturasSinEscribir: string[] = [];
  const fijadas = tieneClaves(ap.mix);
  if (ap.d_cierre.fuente === "vector2" && !tieneClaves(ap.tiendas.cierre)) {
    const hoy = v(`${Y}:base`) + suma(b.nuevas_cierre.map((t) => v(`${Y}:${t}`)));
    if (hoy !== ap.d_cierre.valor) return { rechazo: "vector2_cambio", aniosSinEscribir: [], aperturasSinEscribir: [] };
    aniosSinEscribir.push(Y);
  }
  const ajustesTiendasSig = Object.keys(ap.tiendas.siguiente).filter((t) => !b.aperturas_siguiente.includes(t));
  if (ap.d_siguiente.fuente === "vector2" && ajustesTiendasSig.length === 0 && !fijadas) {
    if (v(`${Y + 1}:base`) !== ap.d_siguiente.tiendas) return { rechazo: "vector2_cambio", aniosSinEscribir: [], aperturasSinEscribir: [] };
    aniosSinEscribir.push(Y + 1);
  }
  if (!fijadas) {
    for (const t of b.aperturas_siguiente) {
      const ajustada = Object.prototype.hasOwnProperty.call(ap.tiendas.siguiente, t);
      if (!ajustada && v(`${Y + 1}:${t}`) === (a.destino.get(`${Y + 1}:${t}`) ?? 0)) aperturasSinEscribir.push(t);
    }
  }
  return { rechazo: null, aniosSinEscribir, aperturasSinEscribir };
}

// ─── Paso 2 · Entre GML ───

/**
 * §5.7 paso 2 (I5, B5). Reparte el total de un bloque entre los GML ACTIVOS de la lámina: por `pesos` de la foto (un GML desactivado o ausente
 * redistribuye su peso); pesos todos 0 → por lo vigente de Vector2 de cada GML en el bloque; también 0 → partes iguales (`pesos_redistribuidos`).
 * Un GML `mal_clasificado` suma su peso al de su destino y recibe 0 en `Y+1`; en `Y` recibe su `vendido` (lo que ya vendió no se borra) y el resto
 * se reparte entre los demás. Mayor resto por id de GML.
 */
export function repartirEntreGml(a: {
  total: number;
  anioEnCurso: boolean;
  gml: readonly GmlLamina[];
  pesos: Readonly<Record<string, number>> | null;
  vigentePorGml: ReadonlyMap<string, number>;
  vendidoPorGml: ReadonlyMap<string, number>;
}): { porGml: Map<string, number>; redistribuidos: boolean } {
  const activos = a.gml.filter((g) => g.activo);
  const propios = activos.filter((g) => g.rol === "propio").map((g) => g.gml_id).sort(porTexto);
  const mal = activos.filter((g) => g.rol === "mal_clasificado");
  const porGml = new Map<string, number>(activos.map((g) => [g.gml_id, 0]));
  let total = Math.max(0, Math.round(a.total));
  // Un mal clasificado: su vendido en `Y`, 0 en `Y+1`.
  for (const g of mal) {
    const parte = a.anioEnCurso ? Math.min(total, Math.max(0, a.vendidoPorGml.get(g.gml_id) ?? 0)) : 0;
    porGml.set(g.gml_id, parte);
    total -= parte;
  }
  if (propios.length === 0) return { porGml, redistribuidos: false };
  const peso = new Map<string, number>(propios.map((g) => [g, Math.max(0, a.pesos?.[g] ?? 0)]));
  for (const g of mal) {
    const destino = g.destino_gml_id && peso.has(g.destino_gml_id) ? g.destino_gml_id : null;
    if (destino) peso.set(destino, (peso.get(destino) ?? 0) + Math.max(0, a.pesos?.[g.gml_id] ?? 0));
  }
  let lista = propios.map((g) => peso.get(g) ?? 0);
  let redistribuidos = false;
  if (a.pesos === null && propios.length === 1) lista = [1];
  else if (suma(lista) <= 0) {
    lista = propios.map((g) => Math.max(0, a.vigentePorGml.get(g) ?? 0));
    if (suma(lista) <= 0) {
      lista = propios.map(() => 1);
      redistribuidos = propios.length > 1;
    }
  }
  const partes = repartir(total, lista);
  propios.forEach((g, i) => porGml.set(g, partes[i] ?? 0));
  return { porGml, redistribuidos };
}

// ─── Paso 3 · Dentro del GML y el bloque ───

/** Dentro de una agrupación con varias filas (GMLE): en proporción a lo vigente (si todo 0, `propuesto`; si también, partes iguales). */
function repartirEnFilas(total: number, regs: readonly RegistroEscritura[]): number[] {
  const v = regs.map((r) => Math.max(0, r.vigente));
  if (suma(v) > 0) return repartir(total, v);
  const p = regs.map((r) => Math.max(0, r.propuesto ?? 0));
  return repartir(total, suma(p) > 0 ? p : regs.map(() => 1));
}

/**
 * §5.7 paso 3, `Y+1` (spec §8.2): el total × el mix por agrupación con mayor resto ENTRE LAS AGRUPACIONES QUE TIENEN FILA; la cuota de una agrupación
 * con mix > 0 sin fila se reparte entre las que sí tienen en proporción a su mix (`mix_sin_fila`). Ninguna con mix > 0 tiene fila → por lo vigente
 * de las filas (`mix_sin_filas_validas`). Sin filas y total > 0 → `sin_filas`. Devuelve registro → cifra.
 */
export function repartirPorMix(total: number, mix: Readonly<Record<string, number>>, regs: readonly RegistroEscritura[]): { cifras: Map<string, number>; aviso: AvisoEscritura | null; rechazo: "sin_filas" | null } {
  const cifras = new Map<string, number>();
  if (regs.length === 0) return { cifras, aviso: null, rechazo: total > 0 ? "sin_filas" : null };
  const ordenados = [...regs].sort((a, b) => porTexto(a.clave, b.clave));
  const porAg = new Map<string, RegistroEscritura[]>();
  for (const r of ordenados) {
    const lista = porAg.get(r.agrupacion_marca_id);
    if (lista) lista.push(r);
    else porAg.set(r.agrupacion_marca_id, [r]);
  }
  const conFila = [...porAg.keys()].sort(porTexto);
  const validas = conFila.filter((ag) => (mix[ag] ?? 0) > 0);
  if (validas.length === 0) {
    const partes = repartirEnFilas(total, ordenados);
    ordenados.forEach((r, i) => cifras.set(r.id, partes[i] ?? 0));
    return { cifras, aviso: "mix_sin_filas_validas", rechazo: null };
  }
  const faltan = Object.entries(mix).some(([ag, pct]) => pct > 0 && !porAg.has(ag));
  const partesAg = repartir(total, validas.map((ag) => mix[ag] ?? 0));
  for (const ag of conFila) {
    const i = validas.indexOf(ag);
    const t = i >= 0 ? (partesAg[i] ?? 0) : 0;
    const lista = porAg.get(ag) ?? [];
    const partes = repartirEnFilas(t, lista);
    lista.forEach((r, j) => cifras.set(r.id, partes[j] ?? 0));
  }
  return { cifras, aviso: faltan ? "mix_sin_fila" : null, rechazo: null };
}

/**
 * §5.7 paso 3, `Y` (spec §8.2): cada registro recibe al menos su `vendido`; `resto = T − Σ vendido` se reparte en proporción a lo que le quedaba por
 * vender (`max(vigente − vendido, 0)`; si todo es 0, `max(propuesto − vendido, 0)`; si también, por `vendido`; si también, partes iguales). Con
 * `T < Σ vendido`, cada registro queda en su `vendido` (`menor_que_vendido`).
 */
export function repartirAnioEnCurso(total: number, regs: readonly RegistroEscritura[]): { cifras: Map<string, number>; aviso: AvisoEscritura | null; rechazo: "sin_filas" | null } {
  const cifras = new Map<string, number>();
  if (regs.length === 0) return { cifras, aviso: null, rechazo: total > 0 ? "sin_filas" : null };
  const ordenados = [...regs].sort((a, b) => porTexto(a.clave, b.clave));
  const vendido = ordenados.map((r) => Math.max(0, Math.round(r.vendido)));
  const piso = suma(vendido);
  if (total < piso) {
    ordenados.forEach((r, i) => cifras.set(r.id, vendido[i]));
    return { cifras, aviso: "menor_que_vendido", rechazo: null };
  }
  const resto = total - piso;
  let pesos = ordenados.map((r, i) => Math.max(r.vigente - vendido[i], 0));
  if (suma(pesos) <= 0) pesos = ordenados.map((r, i) => Math.max((r.propuesto ?? 0) - vendido[i], 0));
  if (suma(pesos) <= 0) pesos = vendido;
  const partes = repartir(resto, pesos);
  ordenados.forEach((r, i) => cifras.set(r.id, vendido[i] + (partes[i] ?? 0)));
  return { cifras, aviso: null, rechazo: null };
}

// ─── planLamina ───

export type EntradaPlanLamina = {
  lamina_id: string;
  bloques: BloquesEscritura;
  gml: readonly GmlLamina[];
  /** `mundos_mezclados` sin resolver (`mezclaMundos` de `laminas.ts`): se rechaza. */
  mundosMezclados: boolean;
  aprobacion: AprobacionAEscribir;
  foto: FotoDecision;
  /** Registros activos de los GML de la lámina en `Y` e `Y+1` (base y de tienda). */
  registros: readonly RegistroEscritura[];
  /** Hay `ajustes` posteriores a la aprobación vigente (I4): aviso `cambios_sin_aprobar`. */
  ajustesPosteriores?: boolean;
  /**
   * `gml_ids` de la aprobación vigente (la composición con que se aprobó). Si no es la composición actual (los vínculos activos de `gml`), la lámina se
   * rechaza con `lamina_desactualizada` (E3 y E1c: se sacó o se añadió un GML después de aprobar). Sin dato no se compara.
   */
  composicionAprobada?: readonly string[];
};

/**
 * §5.7 pasos 1 a 3: la cifra que le toca a cada registro de la lámina. El paso 4 (aplicar con `aplicarDecision`/`moverTotalTienda` de M7) y el 5
 * (qué columnas) los hace el servidor con estas cifras. Un plan con rechazo no trae objetivos.
 */
export function planLamina(e: EntradaPlanLamina): PlanLamina {
  const Y = e.bloques.anio;
  const avisos = new Set<AvisoEscritura>();
  if (e.ajustesPosteriores) avisos.add("cambios_sin_aprobar");
  const vacio = (rechazo: CodigoRechazoMesa): PlanLamina => ({ lamina_id: e.lamina_id, rechazo, avisos: [...avisos], bloques: [], objetivos: new Map(), anios_sin_escribir: [], aperturas_sin_escribir: [] });
  if (e.composicionAprobada && !mismaComposicion(e.composicionAprobada, e.gml.map((g) => g.gml_id))) return vacio("lamina_desactualizada");
  if (e.mundosMezclados) return vacio("lamina_por_resolver");
  const activos = new Set(e.gml.filter((g) => g.activo).map((g) => g.gml_id));
  const malClasificados = new Set(e.gml.filter((g) => g.activo && g.rol === "mal_clasificado").map((g) => g.gml_id));
  const porBloque = new Map<string, RegistroEscritura[]>();
  for (const r of e.registros) {
    if (!activos.has(r.gml_id)) continue;
    const b = bloqueDeRegistro(r, e.bloques);
    if (!b) continue;
    const lista = porBloque.get(b);
    if (lista) lista.push(r);
    else porBloque.set(b, [r]);
  }
  const destino = destinoPorBloque(e.foto, e.aprobacion, e.bloques);
  const vigentePorBloque = new Map<string, number>();
  for (const [b, regs] of porBloque) vigentePorBloque.set(b, suma(regs.map((r) => r.vigente)));
  const d7 = bloquesAEscribir({ aprobacion: e.aprobacion, bloques: e.bloques, vigentePorBloque, destino });
  if (d7.rechazo) return vacio(d7.rechazo);
  // [D7] con B2 (R22, R37): si `Y` se escribe y la base de `Y+1` no, escribir `Y` rehace el `propuesto` de `Y+1` (B2) y movería el vigente de los
  // registros sin decidir. Esos registros se fijan en su vigente de hoy: la cifra no cambia y Σ vigente de la base de `Y+1` sigue siendo lo aprobado.
  const baseSiguiente = `${Y + 1}:base`;
  const fijaSiguiente = !d7.aniosSinEscribir.includes(Y) && d7.aniosSinEscribir.includes(Y + 1) && (porBloque.get(baseSiguiente) ?? []).some((r) => r.decidido === null);
  const aniosSinEscribir = fijaSiguiente ? d7.aniosSinEscribir.filter((a) => a !== Y + 1) : d7.aniosSinEscribir;

  const objetivos = new Map<string, number>();
  const bloques: BloquePlan[] = [];
  for (const b of clavesDeBloques(e.bloques)) {
    const regs = porBloque.get(b.clave) ?? [];
    const total = destino.get(b.clave) ?? 0;
    const tiendaId = b.clave.endsWith(":base") ? null : b.clave.slice(b.clave.indexOf(":") + 1);
    // [D7]: el año sin escribir (fuente Vector2 sin cambios) solo apaga los bloques de tiendas actuales; el de cada apertura lo decide SOLO la regla de
    // aperturas (sin ajuste, sin fijadas y Σ igual), así una apertura ajustada en la aprobación se escribe aunque su año no se toque (R22, R37).
    const escribe = tiendaId !== null && b.apertura ? !d7.aperturasSinEscribir.includes(tiendaId) : !d7.aniosSinEscribir.includes(b.anio);
    const antes = vigentePorBloque.get(b.clave) ?? 0;
    if (fijaSiguiente && b.clave === baseSiguiente) {
      for (const r of regs) if (r.decidido === null) objetivos.set(r.id, r.vigente);
      bloques.push({ clave: b.clave, anio: b.anio, tienda_id: tiendaId, apertura: b.apertura, total, antes, despues: antes, escribe: true, fija_vigente: true });
      continue;
    }
    if (!escribe) {
      bloques.push({ clave: b.clave, anio: b.anio, tienda_id: tiendaId, apertura: b.apertura, total, antes, despues: antes, escribe: false, fija_vigente: false });
      continue;
    }
    if (regs.length === 0) {
      if (total > 0) return vacio("sin_filas");
      bloques.push({ clave: b.clave, anio: b.anio, tienda_id: tiendaId, apertura: b.apertura, total, antes, despues: 0, escribe: true, fija_vigente: false });
      continue;
    }
    const porGmlRegs = new Map<string, RegistroEscritura[]>();
    for (const r of regs) {
      const lista = porGmlRegs.get(r.gml_id);
      if (lista) lista.push(r);
      else porGmlRegs.set(r.gml_id, [r]);
    }
    const entre = repartirEntreGml({
      total,
      anioEnCurso: b.anio === Y,
      gml: e.gml,
      pesos: e.foto.pesos_gml?.[b.clave] ?? null,
      vigentePorGml: new Map([...porGmlRegs].map(([g, l]) => [g, suma(l.map((r) => r.vigente))])),
      vendidoPorGml: new Map([...porGmlRegs].map(([g, l]) => [g, suma(l.map((r) => r.vendido))])),
    });
    if (entre.redistribuidos) avisos.add("pesos_redistribuidos");
    let despues = 0;
    for (const g of [...porGmlRegs.keys()].sort(porTexto)) {
      const lista = porGmlRegs.get(g) ?? [];
      const tg = entre.porGml.get(g) ?? 0;
      let r: { cifras: Map<string, number>; aviso: AvisoEscritura | null; rechazo: "sin_filas" | null };
      if (malClasificados.has(g)) {
        // B5: en `Y+1` en 0; en `Y`, cada registro en su vendido.
        r = b.anio === Y ? repartirAnioEnCurso(tg, lista) : { cifras: new Map(lista.map((x) => [x.id, 0])), aviso: null, rechazo: null };
      } else if (b.anio === Y) r = repartirAnioEnCurso(tg, lista);
      else r = repartirPorMix(tg, e.foto.mix_por_gml?.[g] ?? e.foto.mix_efectivo, lista);
      if (r.rechazo) return vacio(r.rechazo);
      if (r.aviso) avisos.add(r.aviso);
      for (const [id, v] of r.cifras) {
        objetivos.set(id, v);
        despues += v;
      }
    }
    // Un GML de la composición sin filas en el bloque y con parte > 0: sus unidades no tienen dónde ir.
    for (const [g, tg] of entre.porGml) if (tg > 0 && !porGmlRegs.has(g)) return vacio("sin_filas");
    bloques.push({ clave: b.clave, anio: b.anio, tienda_id: tiendaId, apertura: b.apertura, total, antes, despues, escribe: true, fija_vigente: false });
  }
  return { lamina_id: e.lamina_id, rechazo: null, avisos: [...avisos].sort(), bloques, objetivos, anios_sin_escribir: aniosSinEscribir, aperturas_sin_escribir: d7.aperturasSinEscribir };
}

// ─── Totales de tienda (paso 4, `moverTotalTienda`) ───

/** `D' = max(D + Δ, Σ fijadas)`; sin `D`, `D = Σ vigente antes` de las filas de la tienda. */
export function totalTiendaTrasMesa(a: { decidido: number | null; vigenteAntes: number; delta: number; sumaFijadasDespues: number }): number {
  const D = a.decidido ?? a.vigenteAntes;
  return Math.max(0, Math.max(D + a.delta, a.sumaFijadasDespues));
}

// ─── Paso 6 · Cifras fijadas a mano [D4] ───

export { PREFIJO_NOTA_MESA };

export type ClaseManual = "propia" | "ajena" | "mesa_copiada";
export type ManualLamina = {
  propias: number;
  mesa_copiada: number;
  /** Por persona (nombre), con cuántas filas y unidades. */
  ajenas: { nombre: string; perfil_id: string | null; filas: number; unidades: number }[];
  /** Registro → su clase (solo los fijados a mano que cambian). */
  clase: Map<string, ClaseManual>;
};

/** ¿Fijado a mano? `origen = manual` sin lote ni traza de IA (clase «Fijado a mano» de M14, decisión 145). */
export const esFijadoAMano = (r: Pick<RegistroEscritura, "origen" | "decision_lote_id" | "decision_ia_fila_id" | "decidido">): boolean =>
  r.origen === "manual" && r.decidido !== null && r.decision_lote_id === null && r.decision_ia_fila_id === null;

/** La proyección en que se escribe, si es una copia (`copiar_de`): cuándo se creó. `null` = no es una copia. */
export type CopiaProyeccion = { creada_at: string } | null;

/** Lo que `escritoresMesaEnOrigen` necesita de los lotes `mesa`/`revertir_mesa` de la proyección de origen y de sus líneas de lámina. */
export type EscriturasOrigen = {
  lotes: readonly { id: string; tipo: string; deshace_lote_id: string | null; created_at: string; perfil_id: string | null }[];
  lineas: readonly { lote_id: string; resultado: string; decisiones_lamina: { lamina_id: string; anio: number } | null }[];
};

const antesDe = (a: string, b: string): boolean => {
  const x = Date.parse(a);
  const y = Date.parse(b);
  return Number.isFinite(x) && Number.isFinite(y) && x < y;
};

/**
 * I9 (recheck de QA, H1): quién escribió cada lámina con la mesa en la proyección de ORIGEN de una copia, ANTES de crear la copia. Cuenta el
 * `perfil_id` de un lote `mesa` del año creado antes de `creadaAt` con una línea de lámina `escrita` o `escrita_parcial` (una adopción no escribe
 * registros) y que no se deshizo antes de la copia (si se deshizo, lo copiado ya era lo de antes de la mesa). Lámina → perfiles.
 */
export function escritoresMesaEnOrigen(e: EscriturasOrigen, anio: number, creadaAt: string): Map<string, Set<string>> {
  const deshechoAntes = new Set(e.lotes.filter((l) => l.tipo === "revertir_mesa" && l.deshace_lote_id !== null && antesDe(l.created_at, creadaAt)).map((l) => l.deshace_lote_id as string));
  const autorDe = new Map<string, string>();
  for (const l of e.lotes) if (l.tipo === "mesa" && l.perfil_id !== null && antesDe(l.created_at, creadaAt) && !deshechoAntes.has(l.id)) autorDe.set(l.id, l.perfil_id);
  const salida = new Map<string, Set<string>>();
  for (const x of e.lineas) {
    const autor = autorDe.get(x.lote_id);
    const dec = x.decisiones_lamina;
    if (!autor || !dec || dec.anio !== anio || (x.resultado !== "escrita" && x.resultado !== RESULTADO_ESCRITA_PARCIAL)) continue;
    const s = salida.get(dec.lamina_id) ?? new Set<string>();
    s.add(autor);
    salida.set(dec.lamina_id, s);
  }
  return salida;
}

/** Los perfiles que pueden haber dejado lo copiado de una lámina: autores de sus aprobaciones del año más quienes la escribieron en el origen. */
export function autoresMesaCopiada(aprobaciones: Iterable<string>, escritoresOrigen: ReadonlySet<string> | undefined): Set<string> {
  return new Set([...aprobaciones, ...(escritoresOrigen ?? [])]);
}

/**
 * I9: ¿un registro fijado a mano es lo que la mesa escribió en la proyección de ORIGEN y llegó copiado? `copiar_de` copia la decisión con su firma
 * (`decidido_por_id`, `decidido_por_nombre`, `decidido_at`, `nota`) pero no `decision_lote_id`, así que en la copia parece fijado a mano. Es
 * `mesa_copiada` solo si a la vez:
 *   - la proyección es una copia (`copiada_de_id`) y el registro se decidió ANTES de crearla (`decidido_at < created_at`: una edición a mano
 *     posterior nunca lo es, conserve o no la nota);
 *   - la nota empieza por «Mesa de decisión»;
 *   - su autor (`decidido_por_id`) es `autores` de la lámina: autor de alguna aprobación de la lámina en el año, O perfil de un lote `mesa` no
 *     deshecho que escribió esa lámina en la proyección de origen antes de la copia (`escritoresMesaEnOrigen`; cubre al planner que escribió una
 *     lámina que aprobó otra persona). Mínimo seguro: la mesa solo escribe con la firma de quien escribe, y nadie más puede dejar esa firma en
 *     una fila de esa lámina antes de la copia salvo editándola a mano con la misma nota, que no pasa por la mesa.
 * Mismo criterio que `aplicar_decision_mesa` (0046). Con instantes que no se pueden leer, no (lo seguro: queda ajena y pide admin).
 */
export function esMesaCopiada(r: Pick<RegistroEscritura, "nota" | "decidido_por_id" | "decidido_at">, autores: ReadonlySet<string>, copia: CopiaProyeccion): boolean {
  if (copia === null || r.decidido_at === null || r.decidido_por_id === null) return false;
  if (!antesDe(r.decidido_at, copia.creada_at)) return false;
  return esNotaMesa(r.nota) && autores.has(r.decidido_por_id);
}

/**
 * §5.7 paso 6. Un registro fijado a mano cuyo `decidido` difiere de lo que le toca: `propia` si lo decidió quien escribe; `mesa_copiada` si
 * `esMesaCopiada` (I9, proyección copiada); si no, `ajena`. El orden es el de `aplicar_decision_mesa`.
 */
export function clasificarManual(regs: readonly RegistroEscritura[], objetivos: ReadonlyMap<string, number>, quienEscribe: string, autores: ReadonlySet<string>, copia: CopiaProyeccion): ManualLamina {
  const clase = new Map<string, ClaseManual>();
  const ajenas = new Map<string, { nombre: string; perfil_id: string | null; filas: number; unidades: number }>();
  let propias = 0;
  let copiada = 0;
  for (const r of regs) {
    const obj = objetivos.get(r.id);
    if (obj === undefined || !esFijadoAMano(r) || r.decidido === obj) continue;
    if (r.decidido_por_id !== null && r.decidido_por_id === quienEscribe) {
      clase.set(r.id, "propia");
      propias++;
    } else if (esMesaCopiada(r, autores, copia)) {
      clase.set(r.id, "mesa_copiada");
      copiada++;
    } else {
      clase.set(r.id, "ajena");
      const k = r.decidido_por_id ?? `nombre:${r.decidido_por_nombre ?? ""}`;
      const x = ajenas.get(k) ?? { nombre: r.decidido_por_nombre ?? "otra persona", perfil_id: r.decidido_por_id, filas: 0, unidades: 0 };
      x.filas++;
      x.unidades += r.decidido ?? 0;
      ajenas.set(k, x);
    }
  }
  return { propias, mesa_copiada: copiada, ajenas: [...ajenas.values()].sort((a, b) => b.filas - a.filas || porTexto(a.nombre, b.nombre)), clase };
}

// ─── §5.8 y §5.9 · «No cambió nada» y adopción ───

export const TOLERANCIA_FILA = 1;

/** Registros cuyo vigente difiere de lo que le toca en más de ±1 u (se compara `decidido`/vigente, no `meses`). */
export function diffConVigente(regs: readonly RegistroEscritura[], objetivos: ReadonlyMap<string, number>): RegistroEscritura[] {
  return regs.filter((r) => {
    const o = objetivos.get(r.id);
    return o !== undefined && Math.abs(o - r.vigente) > TOLERANCIA_FILA;
  });
}

/** Registros que cambian de verdad (los únicos que se mandan, paso 4): el `decidido` escrito no es el que le toca. */
export function registrosQueCambian(regs: readonly RegistroEscritura[], objetivos: ReadonlyMap<string, number>): RegistroEscritura[] {
  return regs.filter((r) => {
    const o = objetivos.get(r.id);
    return o !== undefined && (r.decidido !== o || r.origen !== "manual");
  });
}

export type ClaseLaminaEscritura = "nueva" | "cambiada" | "sin_cambios" | "adoptable" | "deriva" | "rechazada";

/**
 * §5.8: clase de una lámina aprobada en la simulación. `escrita` = la decisión con que se escribió o adoptó en esta proyección (`null` si nunca).
 * Escrita con la vigente: 0 filas distintas → `sin_cambios`, si no `deriva`. Escrita con otra → `cambiada`. Nunca escrita: 0 distintas → `adoptable`
 * (también si [D7] no escribe ningún bloque: así queda registrada en la proyección y deja de contar como pendiente); si no, `nueva`. Una lámina
 * escrita a medias (solo líneas `escrita_parcial`) cuenta como nunca escrita: sus GML pendientes vuelven a las tandas.
 */
export function claseLamina(a: { plan: Pick<PlanLamina, "rechazo"> & { bloques: readonly Pick<BloquePlan, "escribe">[] }; distintas: number; escritaCon: string | null; vigenteId: string; sinDecidir?: number }): ClaseLaminaEscritura {
  if (a.plan.rechazo) return "rechazada";
  if (a.escritaCon !== null) {
    if (a.escritaCon !== a.vigenteId) return "cambiada";
    return a.distintas === 0 ? "sin_cambios" : "deriva";
  }
  if (a.distintas === 0) {
    // [D7] en todos los bloques: nada que escribir, pero se adopta (una línea `adoptada`) para que conste escrita en la proyección.
    if (a.plan.bloques.every((b) => !b.escribe)) return "adoptable";
    // §5.9: adoptable es lo «escrito a mano igual que lo aprobado». Con registros sin decidir (solo el propuesto coincide), el próximo recálculo de
    // M7 los movería: se escribe como nueva.
    return (a.sinDecidir ?? 0) > 0 ? "nueva" : "adoptable";
  }
  return "nueva";
}

/** Registros con objetivo que no están decididos a mano (`decidido` nulo u `origen` distinto de `manual`): una lámina con alguno no es adoptable. */
export const registrosSinDecidir = (regs: readonly RegistroEscritura[], objetivos: ReadonlyMap<string, number>): number =>
  regs.filter((r) => objetivos.has(r.id) && (r.decidido === null || r.origen !== "manual")).length;

// ─── Bloques distintos (§3.2, tabla de avisos) ───

/** Las tiendas de un bloque de M7 que la comparación necesita (`parametros.bloques[anio]` de la proyección). */
export type BloquesProyeccionAnio = { mismas: readonly { tienda_id: string }[]; nuevas: readonly { tienda_id: string; subbloque?: string | null }[] };

const mismoConjunto = (a: readonly string[], b: readonly string[]): boolean => {
  const x = new Set(a);
  const y = new Set(b);
  return x.size === y.size && [...x].every((t) => y.has(t));
};

/**
 * `bloques_distintos`: la escritura reparte el vector de la foto sobre los bloques de hoy de la mesa y escribe en los bloques de la proyección.
 * Si no son los mismos, una tienda nueva recibiría 0 o la parte de una que ya no forma bloque se repartiría entre las demás, sin aviso. Se rechaza si:
 *   - una tienda de los bloques de hoy (tiendas actuales de `Y` y de `Y+1`, R511) no está en el vector de la foto;
 *   - el vector de la foto trae una tienda con cifra > 0 que hoy no es de la mesa (`tiendasMesa`: las de `Y` del motor y las de `Y+1` con aperturas);
 *   - la proyección (sus `parametros.bloques`, si los guardó) tiene otras tiendas antiguas en `Y`, otras R511 o otras aperturas que la mesa.
 */
export function bloquesDistintos(a: {
  foto: Pick<FotoDecision, "vector">;
  bloques: BloquesEscritura;
  tiendasMesa: { cierre: readonly string[]; siguiente: readonly string[]; aperturas: readonly string[] };
  proyeccion: { Y: BloquesProyeccionAnio | undefined; Y1: BloquesProyeccionAnio | undefined } | null;
}): boolean {
  const { foto, bloques: b } = a;
  const cierre = foto.vector.cierre;
  const siguiente = foto.vector.siguiente;
  const tiene = (o: Readonly<Record<string, number>>, t: string) => Object.prototype.hasOwnProperty.call(o, t);
  if ([...b.base_cierre, ...b.nuevas_cierre].some((t) => !tiene(cierre, t))) return true;
  if (b.base_siguiente.some((t) => !tiene(siguiente, t))) return true;
  const mesaCierre = new Set([...a.tiendasMesa.cierre, ...b.base_cierre, ...b.nuevas_cierre]);
  const mesaSiguiente = new Set([...a.tiendasMesa.siguiente, ...a.tiendasMesa.aperturas, ...b.base_siguiente, ...b.aperturas_siguiente]);
  if (Object.entries(cierre).some(([t, v]) => v > 0 && !mesaCierre.has(t))) return true;
  if (Object.entries(siguiente).some(([t, v]) => v > 0 && !mesaSiguiente.has(t))) return true;
  const py = a.proyeccion;
  if (py && py.Y && py.Y1) {
    if (!mismoConjunto(py.Y.mismas.map((t) => t.tienda_id), b.base_cierre)) return true;
    if (!mismoConjunto(py.Y.nuevas.filter((t) => t.subbloque === "nuevas_anterior").map((t) => t.tienda_id), b.nuevas_cierre)) return true;
    if (!mismoConjunto(py.Y1.nuevas.filter((t) => t.subbloque === "aperturas").map((t) => t.tienda_id), b.aperturas_siguiente)) return true;
  }
  return false;
}

// ─── Paso 7 · Tandas ───

export const MAX_REGISTROS_TANDA = 300;
export const TOPE_DURO_TANDA = 2000;
/** Topes del cuerpo de `POST /api/mesa/escritura` (`escribirSchema`): una tanda nunca trae más láminas ni más GML que esto. */
export const MAX_LAMINAS_TANDA = 60;
export const MAX_GML_TANDA = 200;

export type UnidadTanda = { lamina_id: string; gml_id: string; registros: number };
export type Tanda = { unidades: UnidadTanda[]; registros: number };
export type TopesTanda = { registros: number; tope: number; laminas: number; gml: number };

const TOPES_TANDA: TopesTanda = { registros: MAX_REGISTROS_TANDA, tope: TOPE_DURO_TANDA, laminas: MAX_LAMINAS_TANDA, gml: MAX_GML_TANDA };

/**
 * Tandas de ≤ 300 registros escritos que nunca parten un GML; un GML de más de 300 va solo en su tanda; más de 2 000 → `excede` (`413`). Además cada
 * tanda respeta los topes del esquema de la escritura (≤ 60 láminas distintas y ≤ 200 GML distintos): si la unidad siguiente los pasaría, abre otra
 * tanda. En el orden de entrada (lámina, GML).
 */
export function armarTandas(unidades: readonly UnidadTanda[], topes: Partial<TopesTanda> = {}): { tandas: Tanda[]; excede: UnidadTanda | null } {
  const t = { ...TOPES_TANDA, ...topes };
  const tandas: Tanda[] = [];
  let actual: { tanda: Tanda; laminas: Set<string>; gml: Set<string> } | null = null;
  for (const u of unidades) {
    if (u.registros > t.tope) return { tandas: [], excede: u };
    if (u.registros > t.registros) {
      tandas.push({ unidades: [u], registros: u.registros });
      actual = null;
      continue;
    }
    const cabe =
      actual !== null &&
      actual.tanda.registros + u.registros <= t.registros &&
      (actual.laminas.has(u.lamina_id) || actual.laminas.size < t.laminas) &&
      (actual.gml.has(u.gml_id) || actual.gml.size < t.gml);
    if (!cabe || actual === null) {
      actual = { tanda: { unidades: [], registros: 0 }, laminas: new Set(), gml: new Set() };
      tandas.push(actual.tanda);
    }
    actual.tanda.unidades.push(u);
    actual.tanda.registros += u.registros;
    actual.laminas.add(u.lamina_id);
    actual.gml.add(u.gml_id);
  }
  return { tandas, excede: null };
}

// ─── Estado de escritura en la lectura (§4.3, S5) ───

export type LineaLaminaMesa = { lote_id: string; lamina_id: string; decision_lamina_id: string | null; resultado: string; created_at: string };

/**
 * Resultado de la línea de lámina de un lote `mesa` cuando la tanda escribe SOLO una parte de sus GML (los demás van en otra tanda). No cuenta como
 * escrita: hasta que la tanda que completa sus GML deja una línea `escrita`, la lámina sigue pendiente (y no sale en «Deriva»).
 */
export const RESULTADO_ESCRITA_PARCIAL = "escrita_parcial";

/**
 * El estado de escritura de una lámina en una proyección: la última línea de lámina `escrita` o `adoptada` de un lote `mesa` no deshecho (las
 * `escrita_parcial` no cuentan). Con la aprobación vigente → `escrita` / `adoptada`; con otra → `escrita_otra_version`; ninguna → `sin_escribir`.
 */
export function estadoEscrituraDe(lineas: readonly LineaLaminaMesa[], lotesDeshechos: ReadonlySet<string>, aprobacionVigenteId: string | null): { estado: EstadoEscritura; decision_lamina_id: string | null; lote_id: string | null } {
  const validas = lineas
    .filter((l) => (l.resultado === "escrita" || l.resultado === "adoptada") && !lotesDeshechos.has(l.lote_id))
    .sort((a, b) => porTexto(b.created_at, a.created_at) || porTexto(b.lote_id, a.lote_id));
  const u = validas[0];
  if (!u) return { estado: "sin_escribir", decision_lamina_id: null, lote_id: null };
  if (aprobacionVigenteId !== null && u.decision_lamina_id === aprobacionVigenteId) return { estado: u.resultado === "adoptada" ? "adoptada" : "escrita", decision_lamina_id: u.decision_lamina_id, lote_id: u.lote_id };
  return { estado: "escrita_otra_version", decision_lamina_id: u.decision_lamina_id, lote_id: u.lote_id };
}

// ─── Deshacer una escritura entera (tras la QA final de E2) ───

/** Una tanda (lote `mesa`) de una escritura y, si ya se deshizo, el id del lote `revertir_mesa` que la deshizo. */
export type TandaDeEscritura = { id: string; deshecho_por: string | null };

/**
 * «Deshacer» deshace la ESCRITURA entera: todas las tandas que mandó una misma confirmación (`confirmacion_id`), juntas y en orden inverso (la más
 * reciente primero). Deshacer solo una tanda dejaba la lámina en un estado falso: la línea `escrita` de la tanda que completó una lámina seguía
 * contando aunque sus otros GML ya se hubieran devuelto (salía en «Deriva» sin que nadie la cambiara). Si un deshacer se corta a medias, lo que
 * queda escrito son las tandas MÁS ANTIGUAS, el mismo estado que deja una escritura que falló en la tanda siguiente (honesto: lo escrito a medias
 * sigue pendiente). La base lo exige (MD005 `tanda_posterior_sin_deshacer`).
 *
 * `tandas` llega de la más reciente a la más antigua; `idDe` = el id del lote `revertir_mesa` que se usaría para cada una (determinista: así un
 * reintento con el mismo cuerpo reconoce lo que ya deshizo). Devuelve las que faltan deshacer, en orden, y las que ya deshizo este mismo cuerpo.
 */
export function planDeshacerEscritura(tandas: readonly TandaDeEscritura[], idDe: (loteId: string) => string): { pendientes: string[]; repetidas: string[] } {
  return {
    pendientes: tandas.filter((t) => t.deshecho_por === null).map((t) => t.id),
    repetidas: tandas.filter((t) => t.deshecho_por !== null && t.deshecho_por === idDe(t.id)).map((t) => t.id),
  };
}

/** Las tandas de una escritura y los lotes `mesa` de la proyección con sus líneas de lámina (lo que `escriturasPosterioresQueBloquean` mira). */
export type EscriturasProyeccionLigera = {
  lotes: readonly { id: string; tipo: string; confirmacion_id: string; created_at: string }[];
  lineas: readonly { lote_id: string; resultado: string; decisiones_lamina: { lamina_id: string } | null }[];
  deshechos: ReadonlySet<string>;
};

const RESULTADOS_QUE_ESCRIBEN = new Set(["escrita", RESULTADO_ESCRITA_PARCIAL, "adoptada"]);

/** ¿El lote `a` es posterior a `b`? Por `created_at` y, a igual instante, por `id` (el mismo orden `(created_at, id)` que la base). */
function posterior(a: { id: string; created_at: string }, b: { id: string; created_at: string }): boolean {
  const x = Date.parse(a.created_at);
  const y = Date.parse(b.created_at);
  if (Number.isFinite(x) && Number.isFinite(y) && x !== y) return x > y;
  return a.created_at === b.created_at ? a.id > b.id : a.created_at > b.created_at;
}

/**
 * Recheck de QA (H2): deshacer una escritura vieja cuando OTRA escritura posterior (otro `confirmacion_id`) volvió a escribir, completó o adoptó
 * alguna de sus láminas dejaría esa línea viva con registros ya devueltos (la lámina contaría como escrita sin estarlo). Se bloquea y se pide
 * deshacer primero la más reciente. Para cada tanda sin deshacer de la escritura (`tandas`), un lote `mesa` no deshecho, de otra confirmación,
 * posterior a la tanda y con una línea de lámina `escrita`, `escrita_parcial` o `adoptada` de una lámina que la tanda escribió o adoptó.
 * Devuelve esas láminas (ordenadas, sin repetir); vacío = se puede deshacer. La base lo repite con MD005 `escritura_posterior_sin_deshacer`.
 */
export function escriturasPosterioresQueBloquean(e: EscriturasProyeccionLigera, tandas: readonly string[], confirmacionId: string): string[] {
  const porLote = new Map<string, Set<string>>();
  for (const l of e.lineas) {
    if (!l.decisiones_lamina || !RESULTADOS_QUE_ESCRIBEN.has(l.resultado)) continue;
    const s = porLote.get(l.lote_id) ?? new Set<string>();
    s.add(l.decisiones_lamina.lamina_id);
    porLote.set(l.lote_id, s);
  }
  const lotes = new Map(e.lotes.map((l) => [l.id, l]));
  const otros = e.lotes.filter((l) => l.tipo === "mesa" && l.confirmacion_id !== confirmacionId && !e.deshechos.has(l.id));
  const bloquean = new Set<string>();
  for (const id of tandas) {
    const t = lotes.get(id);
    const propias = porLote.get(id);
    if (!t || !propias) continue;
    for (const o of otros) {
      if (!posterior(o, t)) continue;
      for (const lam of porLote.get(o.id) ?? []) if (propias.has(lam)) bloquean.add(lam);
    }
  }
  return [...bloquean].sort(porTexto);
}

/** Suma, clave por clave, los conteos numéricos de primer nivel de los `resumen` de varios lotes (el resumen de una escritura en varias tandas). */
export function sumarResumenes(resumenes: readonly unknown[]): Record<string, number> {
  const suma: Record<string, number> = {};
  for (const r of resumenes) {
    if (!r || typeof r !== "object" || Array.isArray(r)) continue;
    for (const [k, v] of Object.entries(r as Record<string, unknown>)) if (typeof v === "number" && Number.isFinite(v)) suma[k] = (suma[k] ?? 0) + v;
  }
  return suma;
}

// ─── Proyección destino por defecto (la mesa y el acceso de Inicio) ───

type ProyeccionCandidata = { activo: boolean | null; estado: string; anio_en_curso: number; updated_at: string };

/**
 * Las proyecciones a las que la mesa del año `anio` (el de `k'`) puede escribir, en el orden en que las ofrece: activas, en trabajo, de ese año, la
 * modificada más recientemente primero. La primera es el destino por defecto de la mesa y la que mira Inicio («Mesa de decisión: n pendientes»):
 * así las dos cuentan lo mismo.
 */
export function proyeccionesDestino<T extends ProyeccionCandidata>(proyecciones: readonly T[], anio: number): T[] {
  return proyecciones
    .filter((p) => p.activo !== false && p.estado === "en_trabajo" && p.anio_en_curso === anio)
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0));
}

// ─── Aprobadas sin escribir (Inicio, Cerrar y Archivar de M7) ───

export type LaminaPendienteEscribir = { lamina_id: string; titulo: string; estado_escritura: EstadoEscritura };

/**
 * Láminas ACTIVAS con aprobación vigente del año que NO están escritas (ni adoptadas) en la proyección con esa aprobación: `sin_escribir` (nunca, o
 * solo a medias) o `escrita_otra_version`. Mismo criterio que el contador «aprobadas sin escribir» de la barra de la mesa. Orden por título.
 */
export function laminasSinEscribir(a: {
  laminas: readonly { id: string; titulo: string; activo: boolean }[];
  /** `lamina_id` de las láminas con aprobación vigente en el año. */
  aprobadas: ReadonlySet<string>;
  /** Estado de escritura por lámina en la proyección (las que no están, `sin_escribir`). */
  escrituras: ReadonlyMap<string, EstadoEscritura>;
}): LaminaPendienteEscribir[] {
  return a.laminas
    .filter((l) => l.activo && a.aprobadas.has(l.id))
    .map((l) => ({ lamina_id: l.id, titulo: l.titulo, estado_escritura: a.escrituras.get(l.id) ?? ("sin_escribir" as const) }))
    .filter((l) => l.estado_escritura === "sin_escribir" || l.estado_escritura === "escrita_otra_version")
    .sort((x, y) => porTexto(x.titulo, y.titulo) || porTexto(x.lamina_id, y.lamina_id));
}

/** «N láminas aprobadas no están escritas en esta proyección» (aviso de Cerrar y Archivar; `null` con 0). */
export function avisoLaminasSinEscribir(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? "1 lámina aprobada en la mesa de decisión no está escrita en esta proyección." : `${n} láminas aprobadas en la mesa de decisión no están escritas en esta proyección.`;
}

// ─── Nota de cada fila (paso 5) ───

/** «Mesa de decisión {Y+1} · {lámina} · aprobada por {nombre} el {fecha} · reparto por agrupación con el mix de la mesa · escrita por {nombre}», con el tope de nota de M7. */
export function notaMesa(a: { anioSiguiente: number; titulo: string; aprobadaPor: string; aprobadaEl: string; escritaPor: string }, tope = 300): string {
  const t = `${PREFIJO_NOTA_MESA} ${a.anioSiguiente} · ${a.titulo} · aprobada por ${a.aprobadaPor} el ${a.aprobadaEl} · reparto por agrupación con el mix de la mesa · escrita por ${a.escritaPor}`;
  return t.length <= tope ? t : `${t.slice(0, tope - 1)}…`;
}

// ─── Códigos de `aplicar_decision_mesa` → HTTP ───

export type ErrorMesaHttp = { status: number; codigo: string; mensaje: string };

export const MENSAJES_ESCRITURA = {
  proyeccion_no_editable: "La proyección ya no está en trabajo (se cerró o se archivó): elige una proyección en trabajo.",
  proyeccion_no_encontrada: "La proyección elegida no existe.",
  calculo_en_curso: "La proyección se está calculando. Espera a que termine y vuelve a intentarlo.",
  datos_cambiaron: "La proyección cambió desde la vista previa (se recalculó). No se escribió nada: vuelve a simular.",
  lote_ajeno: "Ese identificador de lote ya se usó con otra petición: vuelve a simular.",
  no_revertible: "Ese lote no se puede deshacer: solo se deshace un lote de la mesa de esta proyección, una vez.",
  escritura_posterior_sin_deshacer:
    "No se puede deshacer esta escritura: una escritura posterior de la mesa volvió a escribir alguna de sus láminas. Deshaz primero la escritura más reciente y después esta.",
  filas_cambiaron: "La proyección cambió desde la vista previa (cambió el número de filas de un GML). No se escribió nada: vuelve a simular.",
  cambio_concurrente: "La proyección cambió desde la vista previa (otra persona cambió una fila). No se escribió nada: vuelve a simular.",
  no_adoptable: "La lámina ya no coincide con lo aprobado: escríbela en vez de adoptarla.",
  decision_no_vigente: "La aprobación de la lámina cambió desde la vista previa. No se escribió nada: vuelve a simular.",
  manual_ajeno_requiere_admin: "Hay filas de esta lámina fijadas a mano por otra persona. Solo un admin puede sobrescribirlas; puedes escribir las demás láminas.",
  manual_ajeno_sin_confirmar: "Hay filas fijadas a mano por otra persona: marca «Sobrescribir» en esa lámina o déjala fuera.",
  conflicto_reintentar: "Otra persona estaba guardando lo mismo o la base tardó demasiado: vuelve a intentarlo.",
  simulacion_distinta: "La vista previa ya no coincide con la proyección: vuelve a simular.",
  tanda_grande: "Un GML de esta lámina tiene más de 2 000 registros: no se puede escribir de una vez.",
  error_interno: "No se pudo completar la escritura. No se escribió nada: vuelve a intentarlo.",
} as const;

/**
 * SQLSTATE de `aplicar_decision_mesa` (MD001–MD012, 40P01, 55P03, 57014) → respuesta HTTP. `adopcion` cambia MD007 a `no_adoptable`. `rol` decide
 * MD009: un planner recibe `403 manual_ajeno_requiere_admin`; un admin, `409 manual_ajeno_sin_confirmar`. `null` = no es de la mesa (lo traduce
 * `traducirErrorDb`).
 */
export function traducirCodigoMesa(codigo: string | undefined, mensaje: string, o: { rol: RolPlanificacion; adopcion?: boolean }): ErrorMesaHttp | null {
  const M = MENSAJES_ESCRITURA;
  const detalle = mensaje.includes(":") ? mensaje.slice(mensaje.indexOf(":") + 1).trim() : "";
  switch (codigo) {
    case "MD001":
      return mensaje.startsWith("proyeccion_no_encontrada") ? { status: 404, codigo: "proyeccion_no_encontrada", mensaje: M.proyeccion_no_encontrada } : { status: 409, codigo: "proyeccion_no_editable", mensaje: M.proyeccion_no_editable };
    case "MD002":
      return { status: 409, codigo: "calculo_en_curso", mensaje: M.calculo_en_curso };
    case "MD003":
      return { status: 409, codigo: "datos_cambiaron", mensaje: M.datos_cambiaron };
    case "MD004":
      return { status: 409, codigo: "lote_ajeno", mensaje: M.lote_ajeno };
    case "MD005":
      return mensaje.includes("escritura_posterior_sin_deshacer")
        ? { status: 409, codigo: "escritura_posterior_sin_deshacer", mensaje: M.escritura_posterior_sin_deshacer }
        : { status: 409, codigo: "no_revertible", mensaje: M.no_revertible };
    case "MD006":
      return { status: 409, codigo: "filas_cambiaron", mensaje: M.filas_cambiaron };
    case "MD007":
      return o.adopcion ? { status: 409, codigo: "no_adoptable", mensaje: M.no_adoptable } : { status: 409, codigo: "cambio_concurrente", mensaje: M.cambio_concurrente };
    case "MD008":
      return { status: 409, codigo: "decision_no_vigente", mensaje: M.decision_no_vigente };
    case "MD009":
      return esAdmin(o.rol) ? { status: 409, codigo: "manual_ajeno_sin_confirmar", mensaje: M.manual_ajeno_sin_confirmar } : { status: 403, codigo: "manual_ajeno_requiere_admin", mensaje: M.manual_ajeno_requiere_admin };
    case "MD010":
    case "MD011":
    case "MD012":
      // Errores de armado (TypeScript mandó algo que no cuadra): 500 sin detalle para la pantalla; el detalle va al registro del servidor.
      void detalle;
      return { status: 500, codigo: "error_interno", mensaje: M.error_interno };
    case "23505":
    case "40P01":
    case "55P03":
    case "57014":
      return { status: 409, codigo: "conflicto_reintentar", mensaje: M.conflicto_reintentar };
    default:
      return null;
  }
}

// ─── Payload de la adopción (§5.9) para `aplicar_decision_mesa` ───

export type LaminaAdoptada = {
  lamina_id: string;
  decision_lamina_id: string;
  valor: number;
  gml: readonly { gml_id: string; filas: number }[];
  lectura: readonly { id: string; updated_at_esperado: string }[];
};

/** Lote `mesa` con solo líneas de lámina `adoptada`: ningún registro ni total de tienda. Los timestamps viajan como texto, sin pasar por `Date`. */
export function payloadAdopcion(a: {
  lote_id: string;
  confirmacion_id: string;
  proyeccion_id: string;
  anio: number;
  huella_cuerpo: string;
  calculado_at: string;
  perfil_id: string;
  usuario_nombre: string;
  laminas: readonly LaminaAdoptada[];
}): Record<string, unknown> {
  return {
    lote: {
      id: a.lote_id,
      confirmacion_id: a.confirmacion_id,
      proyeccion_id: a.proyeccion_id,
      tipo: "mesa",
      anio: a.anio,
      huella_cuerpo: a.huella_cuerpo,
      calculado_at_esperado: a.calculado_at,
      perfil_id: a.perfil_id,
      usuario_nombre: a.usuario_nombre,
      nota: null,
    },
    laminas: a.laminas.map((l) => ({ lamina_id: l.lamina_id, resultado: "adoptada", decision_lamina_id: l.decision_lamina_id, valor: l.valor, gml: l.gml, lectura: l.lectura })),
    registros: [],
    tiendas: [],
  };
}
