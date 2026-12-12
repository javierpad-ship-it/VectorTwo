import { fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { leerLineasLaminaMesa, leerLotesMesa, type LineaLaminaDb, type LoteMesaDb } from "./consultas";
import { estadoEscrituraDe } from "./escritura";
import type { EstadoEscritura, LoteMesaApi } from "./tipos-api";

/**
 * Lecturas de la escritura de la mesa (07j E2, §4.3 y §3.2 `GET /api/mesa/escrituras`): el estado de escritura de cada lámina en una proyección
 * (`escrita`, `adoptada`, `escrita_otra_version`, `sin_escribir`) y el historial de lotes `mesa` y `revertir_mesa`. Datos con el cliente que pasa
 * quien llama (`supabaseAdmin()` desde `servicio.ts`).
 */

export type EscriturasProyeccion = { lotes: LoteMesaDb[]; lineas: LineaLaminaDb[]; deshechos: Set<string> };

export async function leerEscrituras(d: Db, proyeccionId: string): Promise<Salida<EscriturasProyeccion>> {
  const lotes = await leerLotesMesa(d, proyeccionId);
  if (lotes.error) return fallaDb(lotes.error, "mesa: leer los lotes de la mesa");
  const deshechos = new Set(lotes.data.filter((l) => l.tipo === "revertir_mesa" && l.deshace_lote_id).map((l) => l.deshace_lote_id as string));
  const mesa = lotes.data.filter((l) => l.tipo === "mesa").map((l) => l.id);
  const lineas = await leerLineasLaminaMesa(d, mesa);
  if (lineas.error) return fallaDb(lineas.error, "mesa: leer las líneas de lámina");
  return listo({ lotes: lotes.data, lineas: lineas.data, deshechos });
}

/**
 * Estado de escritura por lámina del año: compara la VERSIÓN de la decisión escrita con la de la aprobación vigente (las dos de `decisiones_lamina`).
 * `versionVigente` = versión de la aprobación vigente de cada lámina (sin aprobación, `null`).
 */
export function estadosPorLamina(e: EscriturasProyeccion, anio: number, versionVigente: ReadonlyMap<string, number | null>): Map<string, EstadoEscritura> {
  const porLamina = new Map<string, { lote_id: string; lamina_id: string; decision_lamina_id: string | null; resultado: string; created_at: string }[]>();
  for (const l of e.lineas) {
    const dec = l.decisiones_lamina;
    if (!dec || dec.anio !== anio) continue;
    const lista = porLamina.get(dec.lamina_id) ?? [];
    lista.push({ lote_id: l.lote_id, lamina_id: dec.lamina_id, decision_lamina_id: String(dec.version), resultado: l.resultado, created_at: l.created_at });
    porLamina.set(dec.lamina_id, lista);
  }
  const salida = new Map<string, EstadoEscritura>();
  for (const [lamina, lineas] of porLamina) {
    const v = versionVigente.get(lamina) ?? null;
    salida.set(lamina, estadoEscrituraDe(lineas, e.deshechos, v === null ? null : String(v)).estado);
  }
  return salida;
}

export type { LoteMesaApi };

/** La lámina de una línea del historial: la de su decisión o, sin ella, la de su `fila_clave` (`lamina:<id>`). */
export const laminaDeLinea = (l: Pick<LineaLaminaDb, "decisiones_lamina" | "fila_clave">): string => l.decisiones_lamina?.lamina_id ?? l.fila_clave.replace(/^lamina:/, "");

/** Historial (`GET /api/mesa/escrituras?proyeccion=`), más reciente primero. `titulos` nombra cada lámina (sin título, `null`: la pantalla cae al id). */
export function historialApi(e: EscriturasProyeccion, titulos: ReadonlyMap<string, string> = new Map()): LoteMesaApi[] {
  const porLote = new Map<string, LoteMesaApi["laminas"]>();
  for (const l of e.lineas) {
    const lista = porLote.get(l.lote_id) ?? [];
    const laminaId = laminaDeLinea(l);
    lista.push({ lamina_id: laminaId, titulo: titulos.get(laminaId) ?? null, version: l.decisiones_lamina?.version ?? null, resultado: l.resultado, valor: l.valor });
    porLote.set(l.lote_id, lista);
  }
  return e.lotes.map((l) => ({
    id: l.id,
    tipo: l.tipo === "revertir_mesa" ? "revertir_mesa" : "mesa",
    deshace_lote_id: l.deshace_lote_id,
    deshecho: e.deshechos.has(l.id),
    confirmacion_id: l.confirmacion_id,
    created_at: l.created_at,
    usuario_nombre: l.usuario_nombre,
    anio: l.anio,
    resumen: l.resumen,
    laminas: (porLote.get(l.id) ?? []).sort((a, b) => (a.lamina_id < b.lamina_id ? -1 : a.lamina_id > b.lamina_id ? 1 : 0)),
  }));
}
