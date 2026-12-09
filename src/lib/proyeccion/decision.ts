import { partesDeFecha } from "./calendario";
import { avisosColaLarga } from "./cola-larga";
import type { CrecimientoDeFila } from "./crecimientos";
import { curvaCambio, detalleCambioCurva } from "./curva-fila";
import { explicar, textoCurva } from "./explicar";
import { UNOS } from "./nino";
import { repartirEntero, repartirResto, soloReales, type ResultadoReparto } from "./reparto";
import { aporteSaliente, proponerSiguiente, type AporteBase } from "./siguiente";
import { fraccionAbierta } from "./cierres-tienda";
import {
  escalarTienda,
  fraccionAnioApertura,
  maduroDeVigente,
  mesesCompletos,
  proponerFilaTienda,
  rampaMensual,
  sumaCurva,
  sumaSConCurva,
  unidadesMadurasDeFila,
  type FilaEscalable,
} from "./tiendas-nuevas";
import {
  claveBaseDe,
  type AvisoFila,
  type CurvaOrigen,
  type DecisionPrevia,
  type FilaModelo,
  type OrigenDecision,
  type RegistroModelo,
  type SobreBase,
  type TiendaModelo,
} from "./tipos";

/**
 * Registros por año, reparto mensual y decisiones (ficha 07, pasos 2, 4 y 6; reglas 36, 40 a 42). Puro: nada de esto
 * relee la venta; trabaja sobre lo guardado (`FilaModelo`) y por eso corre en milisegundos.
 */

/** Datos de una tienda que el método necesita para explicar y recalcular sin releer M4. */
export type InfoTienda = {
  codigo: string;
  nombre: string;
  fecha_apertura: string | null;
  fecha_cierre: string | null;
  venta_esperada: number | null;
  referente_codigo: string | null;
  /** Rampa propia de la tienda (de `proyeccion_tiendas`); `null` = la de la proyección. */
  rampa?: number[] | null;
};

export type ContextoModelo = {
  /** `Y`. */
  anio: number;
  /** Último mes cerrado, 1 a 12. */
  k: number;
  crecimiento_pct_defecto: number;
  umbral_cola_larga: number;
  rampa_maduracion: readonly number[];
  /** `agrupacion_estacionalidad_id → nombre`, para los textos de curva. */
  nombresCurva: ReadonlyMap<string, string>;
  /** Tiendas en `M(Y+1)` (las nuevas de `Y` entre ellas pasan a la base del año siguiente). */
  mismasSiguiente: ReadonlySet<string>;
  tiendas: ReadonlyMap<string, InfoTienda>;
  /**
   * `0.10.8` (07c): el `g` efectivo de la fila base del año siguiente por `claveBase`: % propio de la fila > celda GM > Resto, con el `sobre_base` de su
   * versión (`corregida` el % propio de la fila y el Resto provisional; `bruta` una versión de antes de 0.14.0). Con
   * `pctFila` explícito (aunque sea `null`) usa ese % propio; sin él, el guardado en la fila. Sin esto, el Resto
   * (`crecimiento_pct_defecto`). Lo arma `crearCrecimientoDe` (`crecimientos.ts`).
   */
  crecimientoDe?: (claveBase: string, pctFila?: number | null) => CrecimientoDeFila;
  /** Nombre de la proyección cerrada usada como plan anterior (para la explicación). */
  planAnteriorNombre?: string | null;
};

// ─── Reparto de un registro ───

export type ContextoReparto = {
  /** Año del registro. */
  anio: number;
  anioEnCurso: number;
  k: number;
  curva: readonly number[] | null;
  curva_origen: CurvaOrigen[];
  phi: readonly number[];
  /** Pesos adicionales por mes (`r_m` de una tienda nueva o `q_m` de un cierre). */
  pesosExtra?: readonly number[];
  /** Real de los primeros `k` meses (año en curso). */
  real: readonly number[] | null;
};

/** Reparte el total vigente en meses: real hasta `k` y resto con `curva × φ × pesosExtra` (año en curso), todo proyectado (siguiente). */
export function repartirVigente(vigente: number | null, ctx: ContextoReparto): ResultadoReparto {
  if (vigente === null || ctx.curva === null) return { meses: null, origen_meses: null };
  if (ctx.anio === ctx.anioEnCurso && ctx.k > 0) {
    return repartirResto(vigente, ctx.real ?? [], ctx.k, ctx.curva, ctx.phi, ctx.pesosExtra);
  }
  const pesos = ctx.curva.map((c, i) => c * (ctx.phi[i] ?? 1) * (ctx.pesosExtra?.[i] ?? 1));
  const meses = repartirEntero(vigente, pesos);
  return { meses, origen_meses: meses === null ? null : meses.map(() => "proyectado" as const) };
}

/** Lo que sale del método para un registro, antes de aplicar la decisión previa. */
export type BaseRegistro = Pick<
  RegistroModelo,
  | "anio"
  | "bloque"
  | "subbloque"
  | "vendido"
  | "propuesto"
  | "metodo"
  | "referencia_alternativa"
  | "referencia_tres_meses"
  | "explicacion"
  | "avance"
  | "avisos"
> & {
  crecimiento_pct?: number | null;
  /** `0.10.8` (07c): `B` (real) y, desde 0.14.0, `B'` (`B` corregida del Niño de `Y`) de una fila base de `Y+1` (nulos en el resto de los registros). */
  base_siguiente?: number | null;
  base_normalizada?: number | null;
};

const iguales = (a: readonly number[] | null, b: readonly number[] | null): boolean =>
  a !== null && b !== null && a.length === b.length && a.every((v, i) => v === b[i]);

/** ¿El reparto guardado de una cifra decidida sigue siendo válido (misma suma y, en el año en curso, el mismo real)? */
function mesesGuardadosValidos(guardados: readonly number[] | null, vigente: number | null, ctx: ContextoReparto): guardados is number[] {
  if (guardados === null || guardados.length !== 12 || vigente === null) return false;
  if (guardados.reduce((a, b) => a + b, 0) !== Math.round(vigente)) return false;
  if (ctx.anio === ctx.anioEnCurso && ctx.k > 0) {
    const real = ctx.real ?? [];
    for (let i = 0; i < ctx.k; i++) if (guardados[i] !== Math.round(real[i] ?? 0)) return false;
  }
  return true;
}

/**
 * Arma el registro de un año: aplica la decisión previa (si la hay) y reparte el total vigente. Reglas 41 y I8:
 *   - el total decidido y sus datos sobreviven siempre;
 *   - si el registro decidido usó otra versión de curva, conserva `meses` y `curva_origen_usada` y guarda el reparto
 *     con la curva vigente en `meses_propuestos` hasta que el planner lo aplique;
 *   - `propuesta_cambio` si la propuesta de hoy difiere de la que vio al decidir.
 */
export function armarRegistro(base: BaseRegistro, previa: DecisionPrevia | null | undefined, ctx: ContextoReparto): RegistroModelo {
  const decidido = previa?.decidido ?? null;
  const vigente = decidido ?? base.propuesto;
  const nuevo = repartirVigente(vigente, ctx);

  let meses = nuevo.meses;
  let curvaUsada = ctx.curva_origen;
  let mesesPropuestos: number[] | null = null;
  let curvaPropuesta: CurvaOrigen[] | null = null;
  const avisos: AvisoFila[] = [...base.avisos];

  if (previa && decidido !== null) {
    if (curvaCambio(previa.curva_origen_usada, ctx.curva_origen) && mesesGuardadosValidos(previa.meses, vigente, ctx)) {
      if (!iguales(previa.meses, nuevo.meses)) {
        meses = previa.meses;
        curvaUsada = previa.curva_origen_usada;
        mesesPropuestos = nuevo.meses;
        curvaPropuesta = ctx.curva_origen;
        if (!avisos.includes("curva_cambio")) avisos.push("curva_cambio");
      }
    }
    if (previa.propuesta_al_decidir !== base.propuesto && !avisos.includes("propuesta_cambio")) avisos.push("propuesta_cambio");
  }

  return {
    anio: base.anio,
    bloque: base.bloque,
    subbloque: base.subbloque,
    vendido: base.vendido,
    propuesto: base.propuesto,
    metodo: base.metodo,
    referencia_alternativa: base.referencia_alternativa,
    referencia_tres_meses: base.referencia_tres_meses,
    explicacion: base.explicacion,
    crecimiento_pct: previa?.crecimiento_pct ?? base.crecimiento_pct ?? null,
    base_siguiente: base.base_siguiente ?? null,
    base_normalizada: base.base_normalizada ?? null,
    decidido,
    origen: decidido === null ? null : (previa?.origen ?? "manual"),
    propuesta_al_decidir: decidido === null ? null : (previa?.propuesta_al_decidir ?? base.propuesto),
    vigente,
    nota: previa?.nota ?? null,
    decidido_por_nombre: previa?.decidido_por_nombre ?? null,
    decidido_at: previa?.decidido_at ?? null,
    meses,
    meses_propuestos: mesesPropuestos,
    origen_meses: nuevo.origen_meses,
    avance: base.avance,
    avisos,
    curva_origen_usada: curvaUsada,
    curva_origen_propuesta: curvaPropuesta,
  };
}

export const registroDe = (fila: FilaModelo, anio: number): RegistroModelo | undefined => fila.registros.find((r) => r.anio === anio);

function sustituirRegistro(fila: FilaModelo, registro: RegistroModelo): FilaModelo {
  const otros = fila.registros.filter((r) => r.anio !== registro.anio);
  return { ...fila, registros: [...otros, registro].sort((a, b) => a.anio - b.anio) };
}

/** `ContextoReparto` de un registro de una fila ya guardada. */
export function contextoDeReparto(fila: FilaModelo, anio: number, ctx: ContextoModelo, pesosExtra?: readonly number[]): ContextoReparto {
  const registro = registroDe(fila, anio);
  return {
    anio,
    anioEnCurso: ctx.anio,
    k: anio === ctx.anio ? ctx.k : 0,
    curva: fila.curva,
    curva_origen: fila.curva_origen,
    phi: fila.factores_mes?.[anio] ?? UNOS,
    pesosExtra,
    // El real del año en curso es la parte `≤ k` del reparto guardado.
    real: registro?.meses ? soloReales(registro.meses, ctx.k) : null,
  };
}

// ─── Año siguiente de una fila base (B2) ───

const textoCurvaFila = (fila: FilaModelo, nombres: ReadonlyMap<string, string>): string | null =>
  textoCurva(fila.curva_origen.map((o) => ({ nombre: nombres.get(o.agrupacion_id) ?? "curva", version: o.version, peso: o.peso })));

/**
 * Regla 12 a 14 (B2). Recalcula la propuesta del año siguiente de una fila base sobre lo guardado: la base es lo
 * vigente de `Y` de la fila más lo vigente de `Y` de las tiendas nuevas de `Y` que pasan a `M(Y+1)` menos el aporte de
 * las tiendas de `M(Y)` que salen de `M(Y+1)`. Conserva la decisión de `Y+1` (queda con `propuesta_cambio` si la
 * propuesta se movió). `previa` por defecto es lo guardado en el registro de `Y+1`.
 */
export function recalcularBaseSiguiente(
  base: FilaModelo,
  tiendasDeLaFila: readonly FilaModelo[],
  ctx: ContextoModelo,
  previa?: DecisionPrevia | null
): FilaModelo {
  const regY = registroDe(base, ctx.anio);
  if (!regY || base.tienda_id !== null) return base;
  const anioSig = ctx.anio + 1;
  const existente = registroDe(base, anioSig);
  const anterior: DecisionPrevia | null =
    previa !== undefined
      ? previa
      : existente
        ? {
            decidido: existente.decidido,
            origen: existente.origen,
            nota: existente.nota,
            propuesta_al_decidir: existente.propuesta_al_decidir,
            crecimiento_pct: existente.crecimiento_pct,
            decidido_por_nombre: existente.decidido_por_nombre,
            decidido_at: existente.decidido_at,
            meses: existente.meses,
            curva_origen_usada: existente.curva_origen_usada,
          }
        : null;

  const phiY = base.factores_mes?.[ctx.anio] ?? UNOS;
  const phiSig = base.factores_mes?.[anioSig] ?? UNOS;
  const aportes: AporteBase[] = [];
  const detalleAportes: { tienda: string; total: number; signo: 1 | -1 }[] = [];

  for (const f of tiendasDeLaFila) {
    if (f.tienda_id === null || !ctx.mismasSiguiente.has(f.tienda_id)) continue;
    const r = registroDe(f, ctx.anio);
    if (!r || r.bloque !== "nuevas") continue;
    aportes.push({ signo: 1, total: r.vigente, meses: r.meses });
    if (r.vigente !== null) detalleAportes.push({ tienda: ctx.tiendas.get(f.tienda_id)?.codigo ?? f.tienda_id, total: r.vigente, signo: 1 });
  }
  const cierreBase = regY.propuesto ?? regY.decidido;
  for (const s of base.historico?.salientes ?? []) {
    const total = aporteSaliente({ cierreBase, vendidoBase: regY.vendido, vendidoTienda: s.vendido });
    const meses = base.curva ? (repartirResto(total, s.meses, ctx.k, base.curva, phiY).meses ?? null) : null;
    aportes.push({ signo: -1, total, meses });
    if (total > 0) detalleAportes.push({ tienda: ctx.tiendas.get(s.tienda_id)?.codigo ?? s.tienda_id, total, signo: -1 });
  }

  // Método 5: el % (fila > celda GM > Resto) se aplica sobre `B'` (`corregida`) o sobre `B` (`bruta`, versiones de antes de 0.14.0), según su `sobre_base`.
  const efectivo: CrecimientoDeFila = ctx.crecimientoDe
    ? ctx.crecimientoDe(claveBaseDe(base.clave), anterior ? anterior.crecimiento_pct : undefined)
    : { pct: anterior?.crecimiento_pct ?? ctx.crecimiento_pct_defecto, origen: anterior?.crecimiento_pct != null ? "fila" : "resto", gm: null, celda: null, sobre_base: "corregida" };
  const g = efectivo.pct;
  const resultado = proponerSiguiente({
    baseVigente: regY.vigente,
    mesesBase: regY.meses,
    aportesTiendas: aportes,
    factoresMesEnCurso: phiY,
    crecimiento: g,
    curva: base.curva,
    factoresMesObjetivo: phiSig,
    sobreBase: efectivo.sobre_base ?? "corregida",
  });

  const avisos: AvisoFila[] = [...resultado.avisos];
  for (const a of base.avisos) if (a === "objetivo_atipico" || a === "sin_factor") if (!avisos.includes(a)) avisos.push(a);
  // Cola larga (0.10.1): la fila de `Y+1` hereda el veredicto de disponibilidad de `Y`, porque su base sale de `Y`.
  for (const a of avisosColaLarga(base.historico?.cola_larga?.veredicto ?? null, resultado.propuesto, ctx.umbral_cola_larga)) if (!avisos.includes(a)) avisos.push(a);

  const explicacion = explicar({
    metodo: resultado.metodo,
    anio: anioSig,
    anioEnCurso: ctx.anio,
    k: 0,
    vendido: 0,
    propuesto: resultado.propuesto,
    curvaTexto: textoCurvaFila(base, ctx.nombresCurva),
    phi: phiY,
    phiObjetivo: phiSig,
    baseVigente: regY.vigente,
    baseTotal: resultado.base,
    baseCorregida: resultado.base_corregida,
    sobreBase: resultado.sobre_base,
    temporada: base.temporada,
    tiendasSiguiente: ctx.mismasSiguiente.size,
    crecimientoOrigen: { origen: efectivo.origen, celda: efectivo.celda, version: efectivo.version ?? null, provisional: efectivo.provisional ?? false },
    crecimiento: g,
    aportes: detalleAportes,
    // Método 6: la cifra de `Y` de una fila para revisión sin decidir es su propuesta corregida solo en el resto del año (ya no `A_f` entera).
    baseColaLarga: base.historico?.cola_larga?.veredicto === "revision" && regY.decidido === null ? regY.propuesto : null,
  });

  const registro = armarRegistro(
    {
      anio: anioSig,
      bloque: "mismas",
      subbloque: null,
      vendido: 0,
      propuesto: resultado.propuesto,
      metodo: resultado.metodo,
      referencia_alternativa: null,
      referencia_tres_meses: null,
      explicacion,
      avance: null,
      avisos,
      crecimiento_pct: null,
      // `null` sin base o sin curva (`propuesto = null`).
      base_siguiente: resultado.propuesto === null || resultado.base === null ? null : Math.round(resultado.base),
      // 0.14.0: `B'`, la base de `Y` corregida del Niño (con `φ_Y ≡ 1` es `B`). Antes de 0.14.0 era `B''`.
      base_normalizada: resultado.propuesto === null || resultado.base_corregida === null ? null : Math.round(resultado.base_corregida * 100) / 100,
    },
    anterior,
    {
      anio: anioSig,
      anioEnCurso: ctx.anio,
      k: 0,
      curva: base.curva,
      curva_origen: base.curva_origen,
      phi: phiSig,
      real: null,
    }
  );
  return sustituirRegistro(base, registro);
}

// ─── Decisión sobre una fila base ───

export type DecisionEntrada = {
  /** `null` = volver a la propuesta. */
  decidido: number | null;
  origen: "propuesta" | "manual";
  nota?: string | null;
  /** Solo año siguiente, fila base: sustituye al crecimiento de la proyección en la propuesta. */
  crecimiento_pct?: number | null;
  decidido_por_nombre?: string | null;
  decidido_at?: string | null;
};

/**
 * Regla 41. Aplica una decisión sobre una fila base y un año sin releer venta: no cambia `propuesto`, `historico` ni
 * `curva`; recalcula `meses` y, si es `Y` y bloque `mismas`, la propuesta de `Y+1` de la misma fila (B2). Con
 * `origen = propuesta` copia `propuesto` e ignora `decidido`. Si no hay propuesta, `origen = propuesta` no tiene
 * sentido (lo rechaza `motivoRechazoDecision`).
 */
export function aplicarDecision(
  fila: FilaModelo,
  tiendasDeLaFila: readonly FilaModelo[],
  anio: number,
  decision: DecisionEntrada,
  ctx: ContextoModelo
): FilaModelo {
  const registro = registroDe(fila, anio);
  if (!registro) return fila;
  const decidido =
    decision.decidido === null ? null : decision.origen === "propuesta" ? registro.propuesto : Math.max(0, Math.round(decision.decidido));
  // `0.10.7` (D1): en una fila de tienda, aceptar la propuesta es FIJARLA (`manual` con `decidido = propuesto`). Lo único que sobrevive al
  // recálculo, al re-escalado y a `aPrevias` en una fila de tienda es `manual`; así la regla de «fijada» no cambia en esos cuatro sitios.
  const origen: "propuesta" | "manual" = fila.tienda_id !== null && decision.origen === "propuesta" ? "manual" : decision.origen;
  const previa: DecisionPrevia = {
    decidido,
    origen: decidido === null ? null : origen,
    nota: decidido === null ? null : (decision.nota ?? null),
    propuesta_al_decidir: decidido === null ? null : registro.propuesto,
    crecimiento_pct: decision.crecimiento_pct === undefined ? registro.crecimiento_pct : decision.crecimiento_pct,
    decidido_por_nombre: decidido === null ? null : (decision.decidido_por_nombre ?? null),
    decidido_at: decidido === null ? null : (decision.decidido_at ?? null),
    // Al decidir de nuevo el reparto sale con la curva vigente: la decisión es explícita sobre esta curva.
    meses: null,
    curva_origen_usada: fila.curva_origen,
  };
  const sinAvisosDeDecision = registro.avisos.filter((a) => a !== "curva_cambio" && a !== "propuesta_cambio");
  const nuevo = armarRegistro(
    { ...registro, avisos: sinAvisosDeDecision },
    previa,
    contextoDeReparto(fila, anio, ctx)
  );
  // QA E2a: `crecimiento_pct: null` QUITA el crecimiento propio, pero `armarRegistro` lee el `null` de `previa` como «sin dato» y recupera el de la base
  // (el viejo). Se fuerza aquí (no en `armarRegistro`: otras llamadas pasan ese `null` con ese otro sentido) antes de `recalcularBaseSiguiente`.
  if (decision.crecimiento_pct === null) nuevo.crecimiento_pct = null;
  let resultado = sustituirRegistro(fila, nuevo);
  if (anio === ctx.anio && fila.tienda_id === null) {
    resultado = recalcularBaseSiguiente(resultado, tiendasDeLaFila, ctx);
  } else if (anio === ctx.anio + 1 && fila.tienda_id === null && decision.crecimiento_pct !== undefined) {
    // Cambió el crecimiento de la fila: la propuesta de Y+1 se rehace con él (la decisión, si hay, se conserva).
    resultado = recalcularBaseSiguiente(resultado, tiendasDeLaFila, ctx);
  }
  return resultado;
}

/** La foto de una decisión que se restaura (lo que guarda `proyeccion_lote_filas.anterior`, sin las columnas que el modelo no conoce: autor por id, lote e IA). */
export type DecisionRestaurada = {
  decidido: number | null;
  origen: OrigenDecision | null;
  nota: string | null;
  propuesta_al_decidir: number | null;
  decidido_por_nombre: string | null;
  decidido_at: string | null;
};

/**
 * Ficha 07h §8.1 b (y §5.6, H6). Vuelve a dejar en un registro de una fila base la decisión que tenía (`anterior`), TAL CUAL: a diferencia de
 * `aplicarDecision`, con `origen = propuesta` NO copia la propuesta de hoy, sino que conserva el `decidido` y la `propuesta_al_decidir` de la foto (por eso
 * reaparece `propuesta_cambio` si la propuesta se movió). Es `armarRegistro` con `previa = anterior`: el reparto sale con la curva vigente (la foto no guarda
 * meses) y el `crecimiento_pct` del registro no cambia. En `Y` rehace la propuesta de `Y+1` de la fila (B2), como cualquier decisión. Con `anterior.decidido`
 * nulo equivale a limpiar la decisión. Puro.
 *
 * 07k E2b (I2, §12.4.4): `crecimiento_pct` opcional. `undefined` conserva el del registro (lo de siempre: cola larga y mesa); con un valor lo repone
 * (también `null`, «sin crecimiento propio», que a diferencia de `aplicarDecision` sí queda nulo) y, en `Y+1`, rehace la propuesta de la fila con él, como
 * hace `aplicarDecision` cuando cambia el crecimiento (la decisión restaurada se conserva).
 */
export function restaurarDecision(
  fila: FilaModelo,
  tiendasDeLaFila: readonly FilaModelo[],
  anio: number,
  anterior: DecisionRestaurada,
  ctx: ContextoModelo,
  crecimiento_pct?: number | null
): FilaModelo {
  const registro = registroDe(fila, anio);
  if (!registro || fila.tienda_id !== null) return fila;
  const decidido = anterior.decidido === null ? null : Math.max(0, Math.round(anterior.decidido));
  const previa: DecisionPrevia = {
    decidido,
    origen: decidido === null ? null : (anterior.origen ?? "manual"),
    nota: decidido === null ? null : anterior.nota,
    propuesta_al_decidir: decidido === null ? null : anterior.propuesta_al_decidir,
    crecimiento_pct: crecimiento_pct === undefined ? registro.crecimiento_pct : crecimiento_pct,
    decidido_por_nombre: decidido === null ? null : anterior.decidido_por_nombre,
    decidido_at: decidido === null ? null : anterior.decidido_at,
    meses: null,
    curva_origen_usada: fila.curva_origen,
  };
  const sinAvisosDeDecision = registro.avisos.filter((a) => a !== "curva_cambio" && a !== "propuesta_cambio");
  const armado = armarRegistro({ ...registro, avisos: sinAvisosDeDecision }, previa, contextoDeReparto(fila, anio, ctx));
  // `armarRegistro` toma `previa.crecimiento_pct ?? base.crecimiento_pct`: un `null` explícito («sin crecimiento propio») no llegaría.
  const nuevo = crecimiento_pct === undefined ? armado : { ...armado, crecimiento_pct };
  const resultado = sustituirRegistro(fila, nuevo);
  if (anio === ctx.anio) return recalcularBaseSiguiente(resultado, tiendasDeLaFila, ctx);
  // Cambió el crecimiento de la fila: la propuesta de Y+1 se rehace con él (igual que `aplicarDecision`).
  if (anio === ctx.anio + 1 && crecimiento_pct !== undefined) return recalcularBaseSiguiente(resultado, tiendasDeLaFila, ctx);
  return resultado;
}

/**
 * Una fila de tienda vuelve a la decisión de `anterior` tal cual (como `restaurarDecision`, que solo trata filas base). Mudada de
 * `src/lib/mesa/servicio-escribir.ts` (07j, `revertir_mesa`) en 07k E2b (I2) sin cambiar su comportamiento: la usan la mesa y el deshacer.
 * `crecimiento_pct` opcional: `undefined` conserva el del registro; con un valor lo repone (en una fila de tienda no hay propuesta de `Y+1` que rehacer,
 * igual que en `aplicarDecision`). Puro.
 */
export function restaurarDecisionTienda(fila: FilaModelo, anio: number, anterior: DecisionRestaurada, ctx: ContextoModelo, crecimiento_pct?: number | null): FilaModelo {
  const registro = registroDe(fila, anio);
  if (!registro) return fila;
  const decidido = anterior.decidido === null ? null : Math.max(0, Math.round(anterior.decidido));
  const previa: DecisionPrevia = {
    decidido,
    origen: decidido === null ? null : (anterior.origen ?? "manual"),
    nota: decidido === null ? null : anterior.nota,
    propuesta_al_decidir: decidido === null ? null : anterior.propuesta_al_decidir,
    crecimiento_pct: crecimiento_pct === undefined ? registro.crecimiento_pct : crecimiento_pct,
    decidido_por_nombre: decidido === null ? null : anterior.decidido_por_nombre,
    decidido_at: decidido === null ? null : anterior.decidido_at,
    meses: null,
    curva_origen_usada: fila.curva_origen,
  };
  const sinAvisos = registro.avisos.filter((a) => a !== "curva_cambio" && a !== "propuesta_cambio");
  const armado = armarRegistro({ ...registro, avisos: sinAvisos }, previa, contextoDeReparto(fila, anio, ctx));
  // Un `null` explícito se repone tal cual (ver `restaurarDecision`); sin parámetro, lo de siempre.
  const nuevo = crecimiento_pct === undefined ? armado : { ...armado, crecimiento_pct };
  // Como en la mesa: el registro se sustituye en su sitio (sin reordenar), no con `sustituirRegistro`.
  return { ...fila, registros: fila.registros.map((x) => (x.anio === nuevo.anio ? nuevo : x)) };
}

/**
 * Regla 42. Copia `meses_propuestos` → `meses` y `curva_origen_propuesta` → `curva_origen_usada`, y deja
 * `meses_propuestos = null`. Un registro sin `meses_propuestos` queda igual. (Sobre una cerrada es `409`: eso lo
 * decide el handler con `motivoRechazoDecision`.)
 */
export function aplicarCurvaNueva(registro: RegistroModelo): RegistroModelo {
  if (registro.meses_propuestos === null) return registro;
  return {
    ...registro,
    meses: registro.meses_propuestos,
    meses_propuestos: null,
    curva_origen_usada: registro.curva_origen_propuesta ?? registro.curva_origen_usada,
    curva_origen_propuesta: null,
    avisos: registro.avisos.filter((a) => a !== "curva_cambio"),
  };
}

/** Texto "HO INVIERNO v2 → v3" del cambio de curva de un registro. */
export function textoCambioCurva(registro: RegistroModelo, nombres: ReadonlyMap<string, string>): string | null {
  if (!registro.curva_origen_propuesta) return null;
  const partes = detalleCambioCurva(registro.curva_origen_usada, registro.curva_origen_propuesta, nombres);
  return partes.length > 0 ? partes.join(", ") : null;
}

// ─── Tiendas nuevas y cierres: recalcular y decidir ───

function rampaDeTienda(info: InfoTienda | undefined, rampa: readonly number[] | null, ctx: ContextoModelo): number[] {
  return [...(rampa ?? info?.rampa ?? ctx.rampa_maduracion)].map(Number);
}

/** `r_m` (nueva) o `q_m` (cierre) de una tienda en un año. */
export function pesosDeTienda(info: InfoTienda | undefined, bloque: "nuevas" | "cierres", rampa: readonly number[], anio: number): number[] {
  if (!info) return Array.from({ length: 12 }, () => 1);
  if (bloque === "cierres") return info.fecha_cierre ? fraccionAbierta(info.fecha_cierre, anio) : Array.from({ length: 12 }, () => 1);
  return info.fecha_apertura ? rampaMensual(info.fecha_apertura, rampa, anio) : Array.from({ length: 12 }, () => 1);
}

/**
 * `F = Σ_f s_f × A_f` de una tienda con una rampa dada (`0.10.1`): `A_f = Σ_{m∈Z_0} c_m r_m φ_m` con `Z_0` el año de su apertura,
 * sobre sus filas con composición y curva. `null` sin fecha de apertura o sin ninguna fila.
 */
export function fraccionDeTienda(filas: readonly FilaModelo[], info: InfoTienda | undefined, rampa: readonly number[]): number | null {
  if (!info?.fecha_apertura) return null;
  const z0 = partesDeFecha(info.fecha_apertura).anio;
  const r = pesosDeTienda(info, "nuevas", rampa, z0);
  const items = filas.flatMap((f) => (f.composicion && f.curva ? [{ s: f.composicion.s, curva: f.curva, phi: f.factores_mes?.[z0] ?? UNOS }] : []));
  return items.length === 0 ? null : fraccionAnioApertura(items, r);
}

/**
 * `Md_f = 12 V s_f ÷ (p_f × Σ s_f con curva)` de cada fila de UNA tienda, y su suma (`unidades_maduras` de la tienda). `F` solo se muestra: la
 * rampa mueve el total vía `A_f` y no vía `Md_f`. `null` sin venta esperada (`V`).
 */
export function unidadesMadurasDeTienda(
  filas: readonly FilaModelo[],
  info: InfoTienda | undefined,
  rampa: readonly number[]
): { fraccion: number | null; total: number | null; porFila: Map<string, number> } {
  const V = info?.venta_esperada ?? null;
  const fraccion = fraccionDeTienda(filas, info, rampa);
  const porFila = new Map<string, number>();
  if (V === null) return { fraccion, total: null, porFila };
  const suma = sumaSConCurva(filas.flatMap((f) => (f.composicion && f.curva ? [{ s: f.composicion.s, curva: f.curva }] : [])));
  let total = 0;
  for (const f of filas) {
    const md = f.composicion && f.curva ? unidadesMadurasDeFila({ V, s: f.composicion.s, p: f.composicion.p, sumaSConCurva: suma }) : 0;
    porFila.set(f.clave, md);
    total += md;
  }
  return { fraccion, total, porFila };
}

/**
 * `0.10.8` (07c §2.4): el % con que se explica una tienda `maduro_propio` en `anio`. Si todas sus filas comparten el mismo % y origen, ese; si no, el
 * ponderado `Σ w_f g_f ÷ Σ w_f` con `w_f = A_f × Σ_{Y+1} c r` (`A'` o `A^b` según el `sobre_base` de cada %). `null` si la tienda no tiene filas `maduro_propio`.
 * `sobre_base` es el de las filas si todas comparten el mismo y `corregida` si se mezclan.
 */
export function crecimientoDeTienda(
  filas: readonly FilaModelo[],
  anio: number,
  info: InfoTienda | undefined,
  rampa: readonly number[] | null,
  ctx: ContextoModelo
): { pct: number; origen: CrecimientoDeFila["origen"]; celda: string | null; ponderado: boolean; version: number | null; provisional: boolean; sobre_base: SobreBase } | null {
  const items: { w: number; e: CrecimientoDeFila }[] = [];
  const rampaUsada = rampaDeTienda(info, rampa, ctx);
  for (const f of filas) {
    const r = registroDe(f, anio);
    const regY = registroDe(f, ctx.anio);
    if (!r || r.metodo !== "maduro_propio" || !regY || f.tienda_id === null || !f.curva) continue;
    const e: CrecimientoDeFila = ctx.crecimientoDe
      ? ctx.crecimientoDe(claveBaseDe(f.clave))
      : { pct: ctx.crecimiento_pct_defecto, origen: "resto", gm: null, celda: null, sobre_base: "corregida" };
    const ab = maduroDeVigente({ vigente: regY.vigente, curva: f.curva, rampa: pesosDeTienda(info, "nuevas", rampaUsada, ctx.anio), phi: f.factores_mes?.[ctx.anio] ?? UNOS, sobreBase: e.sobre_base ?? "corregida" });
    const w = (ab ?? 0) * sumaCurva(f.curva, pesosDeTienda(info, "nuevas", rampaUsada, anio), null, 0, 12);
    items.push({ w, e });
  }
  if (items.length === 0) return null;
  const suma = items.reduce((a, x) => a + x.w, 0);
  // Una fila sin peso (su total maduro es 0) no mueve la cifra: no cuenta para decidir si todas comparten el mismo %.
  const con = suma > 0 ? items.filter((x) => x.w > 0) : items;
  const primero = con[0].e;
  const sobres = new Set(items.map((x) => x.e.sobre_base ?? "corregida"));
  const sobre_base: SobreBase = sobres.size === 1 ? ([...sobres][0] as SobreBase) : "corregida";
  if (con.every((x) => x.e.pct === primero.pct && x.e.origen === primero.origen)) {
    // El mismo % y el mismo origen; si vienen de celdas distintas, ninguna celda en particular.
    const mismaCelda = con.every((x) => x.e.celda === primero.celda);
    const mismaVersion = con.every((x) => (x.e.version ?? null) === (primero.version ?? null));
    return {
      pct: primero.pct,
      origen: primero.origen,
      celda: mismaCelda ? primero.celda : null,
      ponderado: false,
      version: mismaCelda && mismaVersion ? (primero.version ?? null) : null,
      provisional: con.every((x) => x.e.provisional === true),
      sobre_base,
    };
  }
  const pct = suma > 0 ? items.reduce((a, x) => a + x.w * x.e.pct, 0) / suma : items.reduce((a, x) => a + x.e.pct, 0) / items.length;
  return { pct, origen: "celda", celda: null, ponderado: true, version: null, provisional: false, sobre_base };
}

/**
 * Rehace las propuestas de los registros de UNA tienda y un año sobre lo guardado (sin releer venta), con la rampa
 * indicada: lo usa "cambiar la rampa de la tienda". Conserva las decisiones por fila (cifras fijadas) y el total de la
 * tienda se vuelve a escalar en `aplicarDecisionTienda`.
 */
export function recalcularFilasTienda(
  filas: readonly FilaModelo[],
  anio: number,
  rampa: readonly number[] | null,
  ctx: ContextoModelo
): FilaModelo[] {
  // `0.10.8`: `Md_f` ya no depende de `F` (ni de la rampa): solo del `s_f` normalizado a las filas con curva de la tienda.
  const sumaPorTienda = new Map<string, number>();
  return filas.map((fila) => {
    const registro = registroDe(fila, anio);
    if (!registro || fila.tienda_id === null || registro.bloque === "cierres") return fila;
    const info = ctx.tiendas.get(fila.tienda_id);
    const rampaUsada = rampaDeTienda(info, rampa, ctx);
    const tiendaId = fila.tienda_id;
    if (!sumaPorTienda.has(tiendaId)) {
      sumaPorTienda.set(tiendaId, sumaSConCurva(filas.filter((x) => x.tienda_id === tiendaId).flatMap((x) => (x.composicion && x.curva ? [{ s: x.composicion.s, curva: x.curva }] : []))));
    }
    const V = info?.venta_esperada ?? null;
    const maduras = V === null ? null : fila.composicion && fila.curva ? unidadesMadurasDeFila({ V, s: fila.composicion.s, p: fila.composicion.p, sumaSConCurva: sumaPorTienda.get(tiendaId) ?? 0 }) : 0;
    const r = pesosDeTienda(info, "nuevas", rampaUsada, anio);
    const phi = fila.factores_mes?.[anio] ?? UNOS;
    const esY = anio === ctx.anio;
    const real = registro.meses ? soloReales(registro.meses, ctx.k) : Array.from({ length: 12 }, () => 0);

    const regY = registroDe(fila, ctx.anio);
    const efectivo = ctx.crecimientoDe?.(claveBaseDe(fila.clave));
    let maduroPrevio: number | null = null;
    if (!esY && registro.subbloque === "nuevas_anterior" && regY && info) {
      const rY = pesosDeTienda(info, "nuevas", rampaUsada, ctx.anio);
      maduroPrevio = maduroDeVigente({ vigente: regY.vigente, curva: fila.curva, rampa: rY, phi: fila.factores_mes?.[ctx.anio] ?? UNOS, sobreBase: efectivo?.sobre_base ?? "corregida" });
    }
    const g = efectivo?.pct ?? ctx.crecimiento_pct_defecto;
    const resultado = proponerFilaTienda({
      esAnioEnCurso: esY,
      k: esY ? ctx.k : 0,
      subbloque: registro.subbloque ?? "aperturas",
      nCompletos: info?.fecha_apertura ? mesesCompletos(info.fecha_apertura, ctx.anio, ctx.k) : 0,
      real,
      curva: fila.curva,
      rampa: r,
      phi,
      maduras,
      maduroPrevio,
      crecimiento: g,
    });
    const nuevoRegistro = armarRegistro(
      {
        ...registro,
        vendido: resultado.vendido,
        propuesto: resultado.propuesto,
        metodo: resultado.metodo,
        referencia_alternativa: resultado.referencia_alternativa,
        referencia_tres_meses: resultado.referencia_tres_meses,
        avisos: resultado.avisos,
      },
      // La cifra fijada a mano de la fila sobrevive; la escalada se rehace con el total de la tienda.
      registro.origen === "manual" && registro.decidido !== null
        ? {
            decidido: registro.decidido,
            origen: "manual",
            nota: registro.nota,
            propuesta_al_decidir: registro.propuesta_al_decidir,
            crecimiento_pct: null,
            decidido_por_nombre: registro.decidido_por_nombre,
            decidido_at: registro.decidido_at,
            meses: null,
            curva_origen_usada: fila.curva_origen,
          }
        : null,
      contextoDeReparto(fila, anio, ctx, r)
    );
    return sustituirRegistro(fila, nuevoRegistro);
  });
}

/** Total decidido de una tienda en un año (`año → total`), con la firma de quien lo decidió. */
export type TotalesOtrosAnios = ReadonlyMap<number, { decidido: number; decidido_por_nombre: string | null; decidido_at: string | null }>;

/**
 * Regla 23. Reparte `decidido` entre las filas de la tienda de un año: las fijadas (`manual`) conservan su cifra y las demás pasan a
 * `escalada`. Devuelve las filas completas (solo cambia ese año) y los avisos del reparto.
 */
function escalarAnioTienda(
  filas: readonly FilaModelo[],
  anio: number,
  decidido: number,
  firma: { decidido_por_nombre: string | null; decidido_at: string | null },
  ctx: ContextoModelo
): { filas: FilaModelo[]; avisos: AvisoFila[] } {
  const conRegistro = filas.filter((f) => registroDe(f, anio));
  const escalables: FilaEscalable[] = conRegistro.map((f) => {
    const r = registroDe(f, anio) as RegistroModelo;
    return {
      id: f.clave,
      propuesto: r.propuesto,
      fijada: r.origen === "manual" && r.decidido !== null ? r.decidido : null,
      peso: f.composicion?.s ?? 0,
      // En el año en curso la fila no puede quedar bajo lo ya vendido: su reparto conserva el real y dejaría de sumar la cifra escalada.
      minimo: anio === ctx.anio ? r.vendido : 0,
    };
  });
  const { asignado, escaladas, avisos } = escalarTienda(escalables, decidido);
  const nuevas = filas.map((fila) => {
    const r = registroDe(fila, anio);
    if (!r || !asignado.has(fila.clave)) return fila;
    const valor = asignado.get(fila.clave) as number;
    const esEscalada = escaladas.has(fila.clave);
    const previa: DecisionPrevia = {
      decidido: valor,
      origen: esEscalada ? "escalada" : "manual",
      nota: r.nota,
      propuesta_al_decidir: esEscalada ? r.propuesto : r.propuesta_al_decidir,
      crecimiento_pct: null,
      decidido_por_nombre: firma.decidido_por_nombre ?? r.decidido_por_nombre,
      decidido_at: firma.decidido_at ?? r.decidido_at,
      meses: null,
      curva_origen_usada: fila.curva_origen,
    };
    const nuevo = armarRegistro({ ...r, avisos: r.avisos.filter((a) => a !== "curva_cambio" && a !== "propuesta_cambio") }, previa, contextoDeReparto(fila, anio, ctx, pesosDeFila(fila, anio, ctx)));
    return sustituirRegistro(fila, nuevo);
  });
  return { filas: nuevas, avisos };
}

/** Vuelve a aplicar el total decidido de la tienda en `anio` (si lo hay) tras haber rehecho sus propuestas. Sin total, deja las filas como están. */
function reaplicarTotalOtroAnio(filas: FilaModelo[], anio: number, totales: TotalesOtrosAnios | undefined, ctx: ContextoModelo): FilaModelo[] {
  const t = totales?.get(anio);
  if (!t) return filas;
  return escalarAnioTienda(filas, anio, t.decidido, { decidido_por_nombre: t.decidido_por_nombre, decidido_at: t.decidido_at }, ctx).filas;
}

export type ResultadoDecisionTienda = {
  filas: FilaModelo[];
  tienda: Pick<TiendaModelo, "vendido" | "propuesto" | "decidido" | "origen" | "propuesta_al_decidir" | "nota" | "avisos" | "rampa">;
  /** Claves base (GML-AM) cuya propuesta de `Y+1` hay que rehacer (B2): la tienda de `Y` pasa a `M(Y+1)`. */
  clavesBaseAfectadas: string[];
  /** Cuántas filas base cambiarán (lo que informa la respuesta). */
  filas_base_recalculadas: number;
};

/**
 * Regla 23 y B2. Decisión de la tienda `t` en un año: `decidido = null` vuelve a la propuesta. Reescala sus filas no
 * fijadas (`origen = escalada`); si es el año en curso rehace el año siguiente de sus filas (`maduro_propio`) y devuelve
 * las claves de las filas base cuya propuesta de `Y+1` debe recalcularse (`recalcularBaseSiguiente`).
 */
export function aplicarDecisionTienda(args: {
  filas: readonly FilaModelo[];
  tiendaId: string;
  anio: number;
  decision: {
    decidido: number | null;
    origen: "propuesta" | "manual";
    nota?: string | null;
    rampa?: readonly number[] | null;
    decidido_por_nombre?: string | null;
    decidido_at?: string | null;
  };
  ctx: ContextoModelo;
  /** Total decidido de la tienda en los OTROS años (con quién y cuándo): tras rehacer un año se vuelve a aplicar (`Σ filas = D`). */
  otrosTotales?: TotalesOtrosAnios;
}): ResultadoDecisionTienda {
  const { tiendaId, anio, decision, ctx } = args;
  let filas = args.filas.filter((f) => f.tienda_id === tiendaId);

  // 1. Rampa nueva: se rehacen las propuestas de ese año (y del siguiente, que depende de lo vigente de `Y`).
  if (decision.rampa) {
    filas = recalcularFilasTienda(filas, ctx.anio, decision.rampa, ctx);
    filas = recalcularFilasTienda(filas, ctx.anio + 1, decision.rampa, ctx);
  }

  // 2. Total de la tienda: escalar las filas no fijadas.
  const conRegistro = filas.filter((f) => registroDe(f, anio));
  const propuestoTotal = conRegistro.reduce((s, f) => s + (registroDe(f, anio)?.propuesto ?? 0), 0);
  const hayPropuesta = conRegistro.some((f) => registroDe(f, anio)?.propuesto !== null);
  const total = hayPropuesta ? propuestoTotal : null;
  const decidido = decision.decidido === null ? null : decision.origen === "propuesta" ? total : Math.max(0, Math.round(decision.decidido));
  const avisosTienda: AvisoFila[] = [];

  let nuevas = filas;
  if (decidido === null) {
    nuevas = filas.map((fila) => {
      const r = registroDe(fila, anio);
      if (!r) return fila;
      if (r.origen === "escalada") {
        const limpio = armarRegistro({ ...r, avisos: r.avisos.filter((a) => a !== "propuesta_cambio") }, null, contextoDeReparto(fila, anio, ctx, pesosDeFila(fila, anio, ctx)));
        return sustituirRegistro(fila, limpio);
      }
      return fila;
    });
  } else {
    const escalado = escalarAnioTienda(filas, anio, decidido, { decidido_por_nombre: decision.decidido_por_nombre ?? null, decidido_at: decision.decidido_at ?? null }, ctx);
    avisosTienda.push(...escalado.avisos);
    nuevas = escalado.filas;
  }

  // 1b. Rampa nueva en el año siguiente: el año en curso también se rehízo en el paso 1 y su total decidido se vuelve a aplicar.
  if (decision.rampa && anio !== ctx.anio) nuevas = reaplicarTotalOtroAnio(nuevas, ctx.anio, args.otrosTotales, ctx);

  // 3. La decisión de `Y` de una tienda nueva que pasa a `M(Y+1)` alimenta la base del año siguiente (B2).
  const sig = propagarAnioSiguienteTienda(nuevas, tiendaId, anio, decision.rampa ?? null, ctx, args.otrosTotales);
  const totales = totalesDeTienda(sig.filas, anio);
  return {
    filas: sig.filas,
    tienda: {
      ...totales,
      decidido,
      origen: decidido === null ? null : decision.origen,
      propuesta_al_decidir: decidido === null ? null : totales.propuesto,
      nota: decidido === null ? null : (decision.nota ?? null),
      avisos: avisosTienda,
      rampa: rampaDeTienda(ctx.tiendas.get(tiendaId), decision.rampa ?? null, ctx),
    },
    clavesBaseAfectadas: sig.clavesBaseAfectadas,
    filas_base_recalculadas: sig.clavesBaseAfectadas.length,
  };
}

/**
 * Tras decidir un año de la tienda: si es el año en curso, el año siguiente de la propia tienda (`maduro_propio`) depende de lo vigente de
 * `Y` y se rehace; y, si la tienda pasa a `M(Y+1)`, devuelve las claves de las filas base cuya propuesta de `Y+1` hay que rehacer (B2).
 */
function propagarAnioSiguienteTienda(
  filas: FilaModelo[],
  tiendaId: string,
  anio: number,
  rampa: readonly number[] | null,
  ctx: ContextoModelo,
  otrosTotales?: TotalesOtrosAnios
): { filas: FilaModelo[]; clavesBaseAfectadas: string[] } {
  if (anio !== ctx.anio) return { filas, clavesBaseAfectadas: [] };
  // Rehacer `Y+1` suelta las filas `escalada` a su propuesta: si la tienda ya tiene total decidido en `Y+1`, se vuelve a aplicar (las `manual` se conservan).
  const nuevas = reaplicarTotalOtroAnio(recalcularFilasTienda(filas, ctx.anio + 1, rampa, ctx), ctx.anio + 1, otrosTotales, ctx);
  const claves: string[] = [];
  if (ctx.mismasSiguiente.has(tiendaId)) {
    for (const fila of nuevas) if (registroDe(fila, ctx.anio)?.bloque === "nuevas") claves.push(claveBaseDe(fila.clave));
  }
  return { filas: nuevas, clavesBaseAfectadas: [...new Set(claves)] };
}

/** `vendido` y `propuesto` de la tienda en un año: la suma de sus filas. */
function totalesDeTienda(filas: readonly FilaModelo[], anio: number): { vendido: number; propuesto: number | null } {
  const registros = filas.map((f) => registroDe(f, anio)).filter((r): r is RegistroModelo => r !== undefined);
  return {
    vendido: registros.reduce((s, r) => s + r.vendido, 0),
    propuesto: registros.some((r) => r.propuesto !== null) ? registros.reduce((s, r) => s + (r.propuesto ?? 0), 0) : null,
  };
}

/**
 * `0.10.7` (07b), decisión de Javier: «solo se mueve lo modificado». Cuando se fija una fila de tienda y la tienda ya tiene total decidido, el
 * total pasa a `decidido` (`D + Δ`, lo calcula `totalTiendaTrasMover`) como decisión explícita del planner y las DEMÁS filas no se tocan
 * (a diferencia de `aplicarDecisionTienda`, que re-escala las no fijadas). La fila fijada ya viene guardada en `filas`. En `Y` rehace el año
 * siguiente de la tienda y devuelve las claves base de B2, igual que `aplicarDecisionTienda`.
 */
export function moverTotalTienda(args: {
  filas: readonly FilaModelo[];
  tiendaId: string;
  anio: number;
  decision: { decidido: number; nota: string | null };
  ctx: ContextoModelo;
  otrosTotales?: TotalesOtrosAnios;
}): ResultadoDecisionTienda {
  const { tiendaId, anio, decision, ctx } = args;
  const sig = propagarAnioSiguienteTienda(
    args.filas.filter((f) => f.tienda_id === tiendaId),
    tiendaId,
    anio,
    null,
    ctx,
    args.otrosTotales
  );
  const totales = totalesDeTienda(sig.filas, anio);
  return {
    filas: sig.filas,
    tienda: {
      ...totales,
      decidido: Math.max(0, Math.round(decision.decidido)),
      origen: "manual",
      propuesta_al_decidir: totales.propuesto,
      nota: decision.nota,
      avisos: [],
      rampa: rampaDeTienda(ctx.tiendas.get(tiendaId), null, ctx),
    },
    clavesBaseAfectadas: sig.clavesBaseAfectadas,
    filas_base_recalculadas: sig.clavesBaseAfectadas.length,
  };
}

function pesosDeFila(fila: FilaModelo, anio: number, ctx: ContextoModelo): number[] | undefined {
  if (fila.tienda_id === null) return undefined;
  const r = registroDe(fila, anio);
  if (!r || (r.bloque !== "nuevas" && r.bloque !== "cierres")) return undefined;
  return pesosDeTienda(ctx.tiendas.get(fila.tienda_id), r.bloque, rampaDeTienda(ctx.tiendas.get(fila.tienda_id), null, ctx), anio);
}

export { sumaCurva };
export type { OrigenDecision };
