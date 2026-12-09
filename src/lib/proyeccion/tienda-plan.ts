import type { TablesUpdate } from "@/lib/supabase/database.types";
import { aplicarDecisionTienda, moverTotalTienda, recalcularBaseSiguiente, registroDe, unidadesMadurasDeTienda, type ContextoModelo, type ResultadoDecisionTienda, type TotalesOtrosAnios } from "./decision";
import type { TiendaPyDb } from "./persistencia";
import { unidadesMadurasEntero } from "./tiendas-nuevas";
import { claveBaseDe, type FilaModelo, type RegistroModelo } from "./tipos";

/**
 * 07k E2b (B1, §12.4.4 y riesgo 1 de §12.8): la parte PURA de `propagarTienda` (`servicio-edicion.ts`). Dado lo leído de una tienda (sus filas en el modelo
 * y sus totales por año), calcula todo lo que `propagarTienda` escribe, sin escribir: las filas finales (reescaladas o con el total movido, y el año siguiente
 * de la tienda rehecho, D2), los años de registros que se guardan, las unidades maduras con una rampa nueva, el cambio de cada total de la tienda y las claves
 * de las filas base cuya propuesta de `Y+1` hay que rehacer (B2). La usan `decidirTienda` y `decidirFila` (fila de tienda) a través de `propagarTienda`, y el
 * plan del deshacer (B2 de E2b) para conocer el estado final de cada `(tienda, año)` antes de mandar nada a la base. R33 prueba que extraerla no cambió nada.
 */

/** Los totales de la tienda que lee el plan (una fila de `proyeccion_tiendas` por año; también las inactivas, como `propagarTienda`). */
export type TotalTiendaLeido = Pick<TiendaPyDb, "id" | "tienda_id" | "anio" | "activo" | "bloque" | "decidido" | "origen" | "nota" | "decidido_por_nombre" | "decidido_at">;

/** La decisión del total de la tienda (la de `decidirTienda`); `null` = ninguna (se conserva el total guardado, si lo hay). */
export type DecisionTotalTienda = { decidido: number | null; origen: "propuesta" | "manual"; nota?: string | null; rampa?: readonly number[] | null };

/** `0.10.7` (07b): el total de la tienda pasa a este valor sin reescalar las demás filas («solo se mueve lo modificado»). */
export type MoverTotalTienda = { decidido: number; nota: string | null };

/** Quién firma lo que decide el plan: el total de la tienda y las filas que se reescalan. */
export type FirmaPlanTienda = { id: string | null; nombre: string | null; at: string; evento_id?: string | null };

export type CambioTotalTienda = TablesUpdate<"proyeccion_tiendas">;

export type PlanTienda = {
  /** Lo que devolvió `aplicarDecisionTienda` / `moverTotalTienda`. */
  resultado: ResultadoDecisionTienda;
  /** Las filas de la tienda tras aplicar (las que se guardan en `anios`). */
  filas: FilaModelo[];
  /** Años de los registros que se guardan: `Y` e `Y+1` con una rampa nueva; si no, `anio` y, si es `Y`, también `Y+1`. */
  anios: number[];
  /** Con una rampa nueva, las unidades maduras de la tienda y de cada fila (por clave); si no, `null`. */
  maduras: ReturnType<typeof unidadesMadurasDeTienda> | null;
  /** El cambio de cada total de la tienda, en el orden de `totales` (el que escribe `propagarTienda`, uno por fila de `proyeccion_tiendas`). */
  totales: { id: string; anio: number; cambio: CambioTotalTienda }[];
  /** Claves base (GML-AM) cuya propuesta de `Y+1` hay que rehacer (B2) y sus GML. Vacías si no es `Y` o la tienda no pasa a `M(Y+1)`. */
  clavesBase: string[];
  gmlIdsBase: string[];
  /** Suma de lo vigente de las filas de la tienda en `anio` y cuántas están fijadas (la tarjeta y la respuesta de una fila). */
  resumenFilas: { suma_filas: number | null; filas_fijadas: number };
};

/**
 * Lo que hace `propagarTienda` antes de su primera escritura, más lo que escribe (sin escribirlo). `modelos` son TODAS las filas leídas de la tienda (como
 * `leerFilasConAnios(…, { tiendaId })`) y `totales` las filas de `proyeccion_tiendas` de la proyección (se filtran por `tiendaId`). Puro.
 */
export function planTienda(args: {
  modelos: readonly FilaModelo[];
  totales: readonly TotalTiendaLeido[];
  ctx: ContextoModelo;
  tiendaId: string;
  anio: number;
  decision: DecisionTotalTienda | null;
  mover?: MoverTotalTienda | null;
  firma: FirmaPlanTienda;
}): PlanTienda {
  const { modelos, totales, ctx, tiendaId, anio, decision, firma } = args;
  const mover = args.mover ?? null;
  const Y = ctx.anio;
  const fila = totales.find((t) => t.tienda_id === tiendaId && t.anio === anio);

  // Total decidido de la tienda en sus OTROS años: al rehacer uno (p. ej. `Y+1` tras editar `Y`) se vuelve a aplicar, para que `Σ filas = D` en los dos.
  const otrosTotales: TotalesOtrosAnios = new Map(
    totales
      .filter((t) => t.tienda_id === tiendaId && t.anio !== anio && t.activo && t.decidido !== null)
      .map((t) => [t.anio, { decidido: t.decidido as number, decidido_por_nombre: t.decidido_por_nombre, decidido_at: t.decidido_at }] as const)
  );
  const D = decision ?? (fila && fila.decidido !== null ? { decidido: fila.decidido, origen: (fila.origen === "propuesta" ? "propuesta" : "manual") as "propuesta" | "manual", nota: fila.nota } : null);
  const resultado: ResultadoDecisionTienda = mover
    ? moverTotalTienda({ filas: modelos, tiendaId, anio, decision: mover, ctx, otrosTotales })
    : aplicarDecisionTienda({
        filas: modelos,
        tiendaId,
        anio,
        decision: D
          ? { decidido: D.decidido, origen: D.origen, nota: D.nota ?? null, rampa: decision?.rampa ?? null, decidido_por_nombre: firma.nombre, decidido_at: firma.at }
          : { decidido: null, origen: "manual", rampa: null },
        ctx,
        otrosTotales,
      });
  // Sin total decidido `aplicarDecisionTienda` solo suelta las escaladas huérfanas y conserva las fijadas (`manual`); además rehace el año
  // siguiente de la tienda (D2): por eso se guardan SIEMPRE sus filas, no las leídas.
  const filas = resultado.filas;
  const anios = decision?.rampa ? [Y, Y + 1] : [anio, ...(anio === Y ? [Y + 1] : [])];

  // Con una rampa nueva `F` cambia: las unidades maduras (de la tienda y de cada fila) se rehacen con la rampa efectiva.
  const maduras = decision?.rampa ? unidadesMadurasDeTienda(filas, ctx.tiendas.get(tiendaId), decision.rampa) : null;

  // Totales de la tienda (todos sus años) y su decisión.
  const cambios: PlanTienda["totales"] = [];
  for (const t of totales.filter((x) => x.tienda_id === tiendaId)) {
    const registros = filas.map((f) => registroDe(f, t.anio)).filter((x): x is RegistroModelo => x !== undefined);
    const vendido = registros.reduce((s, x) => s + x.vendido, 0);
    const propuesto = registros.some((x) => x.propuesto !== null) ? registros.reduce((s, x) => s + (x.propuesto ?? 0), 0) : null;
    const cambio: CambioTotalTienda = { vendido, propuesto };
    if (decision?.rampa) cambio.rampa = [...decision.rampa];
    if (maduras && t.bloque === "nuevas") cambio.unidades_maduras = unidadesMadurasEntero(maduras.total);
    if (t.anio === anio && (decision || mover)) {
      const D2 = resultado.tienda;
      cambio.decidido = D2.decidido;
      cambio.origen = D2.origen;
      cambio.propuesta_al_decidir = D2.propuesta_al_decidir;
      cambio.nota = D2.nota;
      cambio.decidido_at = D2.decidido === null ? null : firma.at;
      cambio.decidido_por_id = D2.decidido === null ? null : firma.id;
      cambio.decidido_por_nombre = D2.decidido === null ? null : firma.nombre;
      if (firma.evento_id) cambio.evento_id = firma.evento_id;
    }
    cambios.push({ id: t.id, anio: t.anio, cambio });
  }

  // B2: la base del año siguiente de cada GML-AM de la tienda que pasa a `M(Y+1)`.
  const clavesBase = anio === Y && ctx.mismasSiguiente.has(tiendaId) ? [...new Set(filas.filter((f) => registroDe(f, Y)?.bloque === "nuevas").map((f) => claveBaseDe(f.clave)))] : [];
  const gmlIdsBase = [...new Set(clavesBase.map((c) => c.split("|")[1]))];

  const regsAnio = filas.map((f) => registroDe(f, anio)).filter((x): x is RegistroModelo => x !== undefined);
  const resumenFilas = {
    suma_filas: regsAnio.length === 0 ? null : regsAnio.reduce((s, x) => s + (x.vigente ?? 0), 0),
    filas_fijadas: regsAnio.filter((x) => x.origen === "manual" && x.decidido !== null).length,
  };
  return { resultado, filas, anios, maduras, totales: cambios, clavesBase, gmlIdsBase, resumenFilas };
}

/**
 * B2 de la tienda (puro): con las filas de los GML de `clavesBase` leídas (`grupo`: base y tiendas) y las filas finales de la tienda, rehace la propuesta de
 * `Y+1` de cada fila base de esas claves (`recalcularBaseSiguiente`) sobre las filas de tienda con los cambios del plan. Devuelve las bases nuevas, en el
 * orden en que vienen en `grupo`.
 */
export function basesSiguienteDeTienda(grupo: readonly FilaModelo[], filasFinales: readonly FilaModelo[], clavesBase: readonly string[], ctx: ContextoModelo): FilaModelo[] {
  const sustituidas = new Map(filasFinales.map((f) => [f.clave, f]));
  const conCambios = grupo.map((f) => sustituidas.get(f.clave) ?? f);
  const porClave = new Map<string, FilaModelo[]>();
  for (const f of conCambios) if (f.tienda_id !== null) porClave.set(claveBaseDe(f.clave), [...(porClave.get(claveBaseDe(f.clave)) ?? []), f]);
  const bases = conCambios.filter((f) => f.tienda_id === null && clavesBase.includes(f.clave));
  return bases.map((b) => recalcularBaseSiguiente(b, porClave.get(b.clave) ?? [], ctx));
}

/** El estado de un `(tienda, año)` que la función SQL del deshacer vuelve a sumar después de escribir (§12.2.1, paso 11; `DE009`). */
export type EstadoFinalTienda = { decidido: number | null; suma_fijadas: number; suma_vigente: number };

/**
 * Estado final de `(tiendaId, anio)` tras el plan: el total decidido (el que escribe el plan si lo cambia; si no, el leído), `Σ decidido` de las filas fijadas
 * (`origen = manual` con cifra) y `Σ coalesce(decidido, propuesto)` sobre las filas ACTIVAS de la tienda que tienen registro ese año. Quien llama pasa en
 * `filas` solo registros activos (como `decidirFila` al sumar las fijadas). `null` si la tienda no tiene total en ese año. Puro.
 */
export function estadoFinalTienda(plan: Pick<PlanTienda, "filas" | "totales">, totales: readonly TotalTiendaLeido[], tiendaId: string, anio: number): EstadoFinalTienda | null {
  const leido = totales.find((t) => t.tienda_id === tiendaId && t.anio === anio);
  if (!leido) return null;
  const cambio = plan.totales.find((t) => t.id === leido.id)?.cambio;
  const decidido = cambio && cambio.decidido !== undefined ? cambio.decidido : leido.decidido;
  let suma_fijadas = 0;
  let suma_vigente = 0;
  for (const f of plan.filas) {
    if (f.tienda_id !== tiendaId || !f.activo) continue;
    const r = registroDe(f, anio);
    if (!r) continue;
    if (r.origen === "manual" && r.decidido !== null) suma_fijadas += r.decidido;
    suma_vigente += r.decidido ?? r.propuesto ?? 0;
  }
  return { decidido, suma_fijadas, suma_vigente };
}
