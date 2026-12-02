import "server-only";
import { fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { agregarVinculos, crearLaminaOtras, leerDecisionesDeLaminas, leerGmlDeProyecciones, leerLaminas, leerVinculos, type LaminaDb, type VinculoDb } from "./consultas";
import { catalogoInicializado, laminasConAprobacionVigente, planOtras, type GmlAlcance, type PlanOtras } from "./laminas";

/**
 * «Todo GML tiene que pertenecer a una lámina» (regla de Javier, 2026-12-02). Alcance: GML activos de un género de la mesa con venta de tiendas
 * (≠ 0) en `Y−1` o `Y`, o con filas en una proyección en trabajo del año. Los que no estén en ninguna lámina activa van a la «Otras líneas menores»
 * de su género (se crea si no existe). La regla es pura (`planOtras`); aquí se lee lo que hay y se escribe con `supabaseAdmin()` (el `db` que
 * pasa el servicio). Idempotente: con todo agregado, la segunda vuelta no escribe nada.
 *
 * - SIN CATÁLOGO (ninguna lámina activa que no sea «Otras», H2 de QA) no se planifica ni se escribe nada: `sin_catalogo = true`.
 * - NO se agregan GML a una «Otras» con aprobación vigente en CUALQUIER año (H5): la aprobación compara su composición (`gml_ids`) con la activa y
 *   quedaría `desactualizada`. Esos GML vuelven en `plan.bloqueados` y la mesa los muestra como error.
 * - Un GML con vínculo activo hacia una lámina retirada (dato viejo, H1) va a `plan.en_lamina_retirada`, nunca a `agregar` (el índice único lo
 *   rechazaría).
 * `version_composicion` no se toca (no la usa ningún cálculo: el estado se deriva de `gml_ids`).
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
  /** Láminas y vínculos activos ya leídos por quien llama (H6): la primera vuelta no los relee. */
  leidas?: { laminas: readonly LaminaDb[]; vinculos: readonly Pick<VinculoDb, "lamina_id" | "gml_id">[] };
  /** Vista previa del importador: láminas y vínculos que el archivo creará (cuentan como si ya estuvieran). */
  extra?: {
    laminas: readonly { id: string; genero_id: string; es_otras: boolean }[];
    vinculos: readonly { lamina_id: string; gml_id: string }[];
    /** Láminas que el archivo dejará aprobadas (sus decisiones de aprobación): cuentan como bloqueadas. */
    aprobadas: readonly string[];
    /** «Otras» automáticas que el importador retira antes de la RPC: cuentan como inactivas y sin vínculos. */
    retiradas?: readonly string[];
  };
  /** Quién disparó el auto-agregado (va al log del servidor, H6). */
  actor?: { id: string; nombre: string } | null;
  /** Solo calcular (vista previa): no escribe. */
  simular: boolean;
};

export type ResultadoOtras = { plan: PlanOtras; agregados: number; creadas: string[]; sin_catalogo: boolean };

const PLAN_VACIO = (): PlanOtras => ({ crear: [], agregar: [], bloqueados: [], en_lamina_retirada: [] });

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
  const retiradasExtra = new Set(e.extra?.retiradas ?? []);

  // Las «Otras» que ya existen al empezar no cambian entre vueltas salvo por la que cree otra petición: `creadas` se acumula entre vueltas (H4).
  const creadas: string[] = [];
  // Dos vueltas como mucho: si al crear una «Otras» otra petición la creó a la vez (23505), se relee y se planifica otra vez.
  for (let vuelta = 0; ; vuelta++) {
    let laminasDb: readonly LaminaDb[];
    let vinculosDb: readonly Pick<VinculoDb, "lamina_id" | "gml_id">[];
    if (vuelta === 0 && e.leidas) {
      laminasDb = e.leidas.laminas;
      vinculosDb = e.leidas.vinculos;
    } else {
      const [laminas, vinculos] = await Promise.all([leerLaminas(d), leerVinculos(d)]);
      if (laminas.error) return fallaDb(laminas.error, "mesa: leer las láminas");
      if (vinculos.error) return fallaDb(vinculos.error, "mesa: leer los GML de las láminas");
      laminasDb = laminas.data;
      vinculosDb = vinculos.data;
    }
    const todas = [
      ...laminasDb.map((l) => ({ id: l.id, genero_id: l.genero_id, es_otras: l.es_otras, activo: l.activo && !retiradasExtra.has(l.id) })),
      ...(e.extra?.laminas ?? []).map((l) => ({ ...l, activo: true })),
    ];
    if (!catalogoInicializado(todas)) return listo({ plan: PLAN_VACIO(), agregados: 0, creadas, sin_catalogo: true });
    const activas = new Set(todas.filter((l) => l.activo).map((l) => l.id));
    const existe = new Set(todas.map((l) => l.id));
    const vinculos = [...vinculosDb.filter((v) => !retiradasExtra.has(v.lamina_id)), ...(e.extra?.vinculos ?? [])];
    const conLamina = new Set(vinculos.filter((v) => activas.has(v.lamina_id)).map((v) => v.gml_id));
    const enRetirada = new Map<string, string>();
    for (const v of vinculos) if (!activas.has(v.lamina_id) && existe.has(v.lamina_id) && !conLamina.has(v.gml_id)) enRetirada.set(v.gml_id, v.lamina_id);
    const otras = laminasDb.filter((l) => l.activo && l.es_otras && !retiradasExtra.has(l.id)).map((l) => l.id);
    const bloqueadas = new Set<string>(e.extra?.aprobadas ?? []);
    if (otras.length > 0 && alcance.some((g) => !conLamina.has(g.gml_id))) {
      const dec = await leerDecisionesDeLaminas(d, otras);
      if (dec.error) return fallaDb(dec.error, "mesa: leer las decisiones de las «Otras»");
      for (const id of laminasConAprobacionVigente(dec.data)) bloqueadas.add(id);
    }
    const plan = planOtras({ alcance, conLamina, laminas: todas, codigoGenero: e.codigoGenero, bloqueadas, enRetirada });
    if (e.simular || (plan.crear.length === 0 && plan.agregar.length === 0)) return listo({ plan, agregados: 0, creadas, sin_catalogo: false });

    let choco = false;
    const sinCrear = new Set<string>();
    for (const c of plan.crear) {
      const r = await crearLaminaOtras(d, c);
      if (r.error?.code === "23505") {
        if (vuelta === 0) {
          choco = true;
          break;
        }
        // Segunda vuelta: otra petición la creó (o el id quedó tomado) entre medias: «ya existe». Sus GML se agregan en la próxima pasada.
        sinCrear.add(c.id);
        continue;
      }
      if (r.error) return fallaDb(r.error, "mesa: crear la «Otras líneas menores»");
      creadas.push(c.id);
    }
    if (choco) continue;
    const agregar = plan.agregar.filter((x) => !sinCrear.has(x.lamina_id));
    const v = await agregarVinculos(d, agregar);
    if (v.error) return fallaDb(v.error, "mesa: agregar GML a «Otras líneas menores»");
    if (v.data > 0 || creadas.length > 0) {
      console.info(
        "[mesa]",
        JSON.stringify({ evento: "gml_a_otras", anio: e.anio, perfil_id: e.actor?.id ?? null, perfil: e.actor?.nombre ?? null, agregados: v.data, otras_creadas: creadas })
      );
    }
    return listo({ plan: { ...plan, agregar }, agregados: v.data, creadas, sin_catalogo: false });
  }
}
