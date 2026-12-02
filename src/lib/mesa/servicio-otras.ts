import "server-only";
import { fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { agregarVinculos, crearLaminaOtras, leerEstadoLaminas, leerGmlDeProyecciones, leerLaminas, leerVinculos } from "./consultas";
import { planOtras, type GmlAlcance, type PlanOtras } from "./laminas";

/**
 * «Todo GML tiene que pertenecer a una lámina» (regla de Javier, 2026-12-02). Alcance: GML activos de un género de la mesa con venta de tiendas
 * (≠ 0) en `Y−1` o `Y`, o con filas en una proyección en trabajo del año. Los que no estén en ninguna lámina activa van a la «Otras líneas menores»
 * de su género (se crea si no existe). La regla es pura (`planOtras`); aquí se lee lo que hay y se escribe con `supabaseAdmin()` (el `db` que
 * pasa el servicio). Idempotente: con todo agregado, la segunda vuelta no escribe nada.
 *
 * NO se agregan GML a una «Otras» con aprobación vigente en el año: la aprobación compara su composición (`gml_ids`) con la activa y quedaría
 * `desactualizada`. Esos GML vuelven en `plan.bloqueados` y la mesa los muestra como error. `version_composicion` no se toca (no la usa ningún
 * cálculo: el estado se deriva de `gml_ids`).
 */

export type EntradaOtras = {
  anio: number;
  /** Nodos GML del árbol (activo y género). */
  nodos: readonly { id: string; genero_id: string; activo: boolean }[];
  /** género → código (solo los géneros con grupo de pantalla entran). */
  codigoGenero: ReadonlyMap<string, string>;
  /** Venta de tiendas `Y−1` + `Y` por GML (solo GML con venta ≠ 0 en alguno de los dos años). */
  venta: ReadonlyMap<string, number>;
  /** Proyecciones en trabajo del año cuyas filas también entran al alcance (`null`: no se leen, p. ej. en la lectura barata de opciones). */
  proyeccionIds: readonly string[] | null;
  /** Vista previa del importador: láminas y vínculos que el archivo creará (cuentan como si ya estuvieran). */
  extra?: {
    laminas: readonly { id: string; genero_id: string; es_otras: boolean }[];
    vinculos: readonly { lamina_id: string; gml_id: string }[];
    /** Láminas que el archivo dejará aprobadas (sus decisiones de aprobación): cuentan como bloqueadas. */
    aprobadas: readonly string[];
  };
  /** Solo calcular (vista previa): no escribe. */
  simular: boolean;
};

export type ResultadoOtras = { plan: PlanOtras; agregados: number; creadas: string[] };

export async function asegurarGmlEnLaminas(d: Db, e: EntradaOtras): Promise<Salida<ResultadoOtras>> {
  const proy = e.proyeccionIds ? await leerGmlDeProyecciones(d, e.proyeccionIds) : null;
  if (proy?.error) return fallaDb(proy.error, "mesa: leer los GML de la proyección en trabajo");
  const nodos = new Map(e.nodos.map((n) => [n.id, n]));
  const alcance: GmlAlcance[] = [];
  for (const g of new Set([...e.venta.keys(), ...(proy?.data ?? [])])) {
    const n = nodos.get(g);
    if (!n || !n.activo) continue;
    alcance.push({ gml_id: g, genero_id: n.genero_id, venta: e.venta.get(g) ?? 0 });
  }

  // Dos vueltas como mucho: si al crear una «Otras» otra petición la creó a la vez (23505), se relee y se planifica otra vez.
  for (let vuelta = 0; ; vuelta++) {
    const [laminas, vinculos] = await Promise.all([leerLaminas(d), leerVinculos(d)]);
    if (laminas.error) return fallaDb(laminas.error, "mesa: leer las láminas");
    if (vinculos.error) return fallaDb(vinculos.error, "mesa: leer los GML de las láminas");
    const todas = [...laminas.data.map((l) => ({ id: l.id, genero_id: l.genero_id, es_otras: l.es_otras, activo: l.activo })), ...(e.extra?.laminas ?? []).map((l) => ({ ...l, activo: true }))];
    const activas = new Set(todas.filter((l) => l.activo).map((l) => l.id));
    const conLamina = new Set([...vinculos.data, ...(e.extra?.vinculos ?? [])].filter((v) => activas.has(v.lamina_id)).map((v) => v.gml_id));
    const otras = laminas.data.filter((l) => l.activo && l.es_otras).map((l) => l.id);
    const bloqueadas = new Set<string>(e.extra?.aprobadas ?? []);
    if (otras.length > 0 && alcance.some((g) => !conLamina.has(g.gml_id))) {
      const est = await leerEstadoLaminas(d, { anio: e.anio, lamina_ids: otras });
      if (est.error) return fallaDb(est.error, "mesa: leer el estado de las «Otras»");
      for (const x of est.data ?? []) if (x.aprobacion) bloqueadas.add(x.lamina_id);
    }
    const plan = planOtras({ alcance, conLamina, laminas: todas, codigoGenero: e.codigoGenero, bloqueadas });
    if (e.simular || (plan.crear.length === 0 && plan.agregar.length === 0)) return listo({ plan, agregados: 0, creadas: [] });

    const creadas: string[] = [];
    let choco = false;
    for (const c of plan.crear) {
      const r = await crearLaminaOtras(d, c);
      if (r.error?.code === "23505" && vuelta === 0) {
        choco = true;
        break;
      }
      if (r.error) return fallaDb(r.error, "mesa: crear la «Otras líneas menores»");
      creadas.push(c.id);
    }
    if (choco) continue;
    const v = await agregarVinculos(d, plan.agregar);
    if (v.error) return fallaDb(v.error, "mesa: agregar GML a «Otras líneas menores»");
    return listo({ plan, agregados: v.data, creadas });
  }
}
