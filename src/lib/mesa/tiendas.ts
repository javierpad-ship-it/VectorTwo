import { bloquesDeAnio } from "@/lib/proyeccion/bloques";
import type { TiendaMaestro } from "@/lib/curvas/tipos";
import type { BloquesAnioApi } from "@/lib/proyeccion/tipos-api";
import type { TiendaMotor } from "./motor";
import type { AperturaVector2, BloquesEscritura, TiendasPorAnio, Vector2Lamina } from "./tipos-api";

/**
 * Tiendas de la mesa con los bloques de M7 (ficha 07j, §5.1.2, §5.2). Puro.
 *   - antiguas = `M(Y)`; nueva = abrió en `Y−1` o en `Y` (y no está en `M(Y)`); las que cierran en `Y` (`C(Y)`) entran al motor con `cierre = real`
 *     y no están en tiendas actuales de `Y+1`;
 *   - tiendas actuales de `Y+1` = `M(Y+1) ∪ N(Y+1).nuevas_anterior` (sin las que cierran en `Y+1`, que se muestran aparte, ni las aperturas);
 *   - aperturas = `N(Y+1).aperturas` (siempre aparte: el motor no las proyecta, salen de Vector2 en vivo).
 * El CD y lo que no es tipo Tienda nunca entran (`bloquesDeAnio` los deja fuera).
 */

export type TiendaBloque = { tienda_id: string; codigo: string; nombre: string; fecha_apertura: string | null; fecha_cierre: string | null };

export type TiendasMesa = {
  motor: TiendaMotor[];
  tiendasPorAnio: TiendasPorAnio;
  bloquesEscritura: BloquesEscritura;
  /** `C(Y+1)`: aparte, no suman ni se escriben. */
  cierranSiguiente: TiendaBloque[];
  aperturas: TiendaBloque[];
  /** Foto de los bloques de `Y` e `Y+1` (para `mesa_corridas.bloques`). */
  bloques: Record<string, BloquesAnioApi>;
  porId: Map<string, TiendaBloque>;
};

export function clasificarTiendasMesa(tiendas: readonly TiendaMaestro[], anio: number): TiendasMesa {
  const bY = bloquesDeAnio(tiendas, anio);
  const bY1 = bloquesDeAnio(tiendas, anio + 1);
  const porId = new Map<string, TiendaBloque>();
  const registrar = (lista: readonly { tienda_id: string; codigo: string; nombre: string; fecha_apertura: string | null; fecha_cierre: string | null }[]) => {
    for (const t of lista) porId.set(t.tienda_id, { tienda_id: t.tienda_id, codigo: t.codigo, nombre: t.nombre, fecha_apertura: t.fecha_apertura, fecha_cierre: t.fecha_cierre });
  };
  for (const b of [bY, bY1]) {
    registrar(b.mismas);
    registrar(b.nuevas);
    registrar(b.cierres);
  }
  const porCodigo = (a: string, b: string) => (porId.get(a)?.codigo ?? a).localeCompare(porId.get(b)?.codigo ?? b, "es") || a.localeCompare(b);

  const motor = new Map<string, TiendaMotor>();
  const agregar = (id: string, tratamiento: "antigua" | "nueva", cierraEnY: boolean) => {
    const t = porId.get(id);
    if (!t || motor.has(id)) return;
    motor.set(id, { id, codigo: t.codigo, tratamiento, cierra_en_y: cierraEnY, fecha_apertura: t.fecha_apertura, fecha_cierre: t.fecha_cierre });
  };
  for (const t of bY.mismas) agregar(t.tienda_id, "antigua", false);
  for (const t of bY.cierres) agregar(t.tienda_id, t.fecha_apertura !== null && t.fecha_apertura <= `${anio - 1}-01-01` ? "antigua" : "nueva", true);
  for (const t of bY.nuevas) agregar(t.tienda_id, "nueva", false);
  for (const t of [...bY1.mismas, ...bY1.nuevas.filter((x) => x.subbloque === "nuevas_anterior")]) agregar(t.tienda_id, "nueva", false);

  const cierranSiguienteIds = new Set(bY1.cierres.map((t) => t.tienda_id));
  const aperturasIds = bY1.nuevas.filter((t) => t.subbloque === "aperturas").map((t) => t.tienda_id);
  const siguiente = [...bY1.mismas, ...bY1.nuevas.filter((t) => t.subbloque === "nuevas_anterior")].map((t) => t.tienda_id).filter((t) => !cierranSiguienteIds.has(t));
  const cierre = [...motor.keys()];

  return {
    motor: [...motor.values()].sort((a, b) => porCodigo(a.id, b.id)),
    tiendasPorAnio: { cierre: cierre.sort(porCodigo), siguiente: [...new Set(siguiente)].sort(porCodigo), aperturas: [...aperturasIds].sort(porCodigo) },
    bloquesEscritura: {
      anio,
      base_cierre: bY.mismas.map((t) => t.tienda_id).sort(porCodigo),
      nuevas_cierre: bY.nuevas.filter((t) => t.subbloque === "nuevas_anterior").map((t) => t.tienda_id).sort(porCodigo),
      base_siguiente: [...new Set(siguiente)].sort(porCodigo),
      aperturas_siguiente: [...aperturasIds].sort(porCodigo),
    },
    cierranSiguiente: [...cierranSiguienteIds].sort(porCodigo).map((id) => porId.get(id) as TiendaBloque),
    aperturas: [...aperturasIds].sort(porCodigo).map((id) => porId.get(id) as TiendaBloque),
    bloques: { [String(anio)]: bY, [String(anio + 1)]: bY1 },
    porId,
  };
}

export type FilaVigente = { gml_id: string; anio: number; tienda_id: string | null; subbloque: string | null; u: number };

/**
 * Vector2 de una lámina (§5.2) de las filas vigentes de la proyección mirada: `d26` = Σ de `Y` de las filas base + las de `N(Y).nuevas_anterior`;
 * `d27 − d512` = Σ de `Y+1` sin las filas de aperturas; `d512` por apertura. `null` si los GML de la lámina no tienen ninguna fila.
 */
export function vector2Lamina(filas: readonly FilaVigente[], gmlIds: ReadonlySet<string>, anio: number): Vector2Lamina | null {
  let hay = false;
  let cierre = 0;
  let total = 0;
  let aps = 0;
  const aperturas: Record<string, number> = {};
  for (const f of filas) {
    if (!gmlIds.has(f.gml_id)) continue;
    hay = true;
    if (f.anio === anio && (f.tienda_id === null || f.subbloque === "nuevas_anterior")) cierre += f.u;
    if (f.anio === anio + 1) {
      total += f.u;
      if (f.subbloque === "aperturas" && f.tienda_id) {
        aps += f.u;
        aperturas[f.tienda_id] = (aperturas[f.tienda_id] ?? 0) + f.u;
      }
    }
  }
  return hay ? { cierre, siguiente: total - aps, aperturas } : null;
}

/** Las aperturas de la lámina con su Vector2 (`null` = sin filas de esa apertura o sin proyección: aprobar exige escribirla, I7). */
export function aperturasDeLamina(aperturas: readonly TiendaBloque[], v2: Vector2Lamina | null): AperturaVector2[] {
  return aperturas.map((t) => ({
    tienda_id: t.tienda_id,
    codigo: t.codigo,
    nombre: t.nombre,
    abre: t.fecha_apertura,
    vector2: v2 && Object.prototype.hasOwnProperty.call(v2.aperturas, t.tienda_id) ? v2.aperturas[t.tienda_id] : null,
  }));
}

/** `d512` por GML y apertura (pesos de las aperturas, §5.7 paso 2). */
export function aperturasPorGml(filas: readonly FilaVigente[], anio: number): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>();
  for (const f of filas) {
    if (f.anio !== anio + 1 || f.subbloque !== "aperturas" || !f.tienda_id) continue;
    const porT = m.get(f.gml_id) ?? new Map<string, number>();
    porT.set(f.tienda_id, (porT.get(f.tienda_id) ?? 0) + f.u);
    m.set(f.gml_id, porT);
  }
  return m;
}

/** Lo vigente de Vector2 por GML y bloque de escritura (pesos de las importadas con varios GML, B2). */
export function vector2PorGmlBloque(filas: readonly FilaVigente[], anio: number): Map<string, Record<string, number>> {
  const m = new Map<string, Record<string, number>>();
  for (const f of filas) {
    let clave: string | null = null;
    if (f.anio === anio) clave = f.tienda_id === null ? `${anio}:base` : f.subbloque === "nuevas_anterior" ? `${anio}:${f.tienda_id}` : null;
    else if (f.anio === anio + 1) clave = f.tienda_id === null ? `${anio + 1}:base` : f.subbloque === "aperturas" ? `${anio + 1}:${f.tienda_id}` : null;
    if (!clave) continue;
    const o = m.get(f.gml_id) ?? {};
    o[clave] = (o[clave] ?? 0) + f.u;
    m.set(f.gml_id, o);
  }
  return m;
}

/** Vigente de `Y+1` de una tienda (las que cierran en `Y+1` se muestran con lo de Vector2). */
export function vigenteTiendaSiguiente(filas: readonly FilaVigente[], gmlIds: ReadonlySet<string>, anio: number, tiendaId: string): number | null {
  let hay = false;
  let s = 0;
  for (const f of filas) {
    if (f.anio !== anio + 1 || f.tienda_id !== tiendaId || !gmlIds.has(f.gml_id)) continue;
    hay = true;
    s += f.u;
  }
  return hay ? s : null;
}
