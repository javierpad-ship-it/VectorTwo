import type { GrupoPantalla, LaminaResumenApi } from "./tipos-api";

/**
 * Reglas puras de las láminas (ficha 07j, §5.4 y S2). Sin base ni reloj.
 */

/** Códigos de género del maestro por grupo de pantalla (Q10, 2026-12-02). `OTROS` no entra a la mesa. */
export const CODIGOS_HOMBRE: readonly string[] = ["H"];
export const CODIGOS_MUJER: readonly string[] = ["M"];
export const CODIGOS_INFANTIL: readonly string[] = ["JOVENCITOS", "JOVENCITAS", "NINOS", "NINAS", "BEBE"];

export const NOMBRES_GRUPO: Record<GrupoPantalla, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };

/** H → hombre, M → mujer, subgéneros infantiles → infantil; `OTROS` (o desconocido) → `null`. */
export function grupoPantallaDe(codigoGenero: string): GrupoPantalla | null {
  const c = codigoGenero.trim().toUpperCase();
  if (CODIGOS_HOMBRE.includes(c)) return "hombre";
  if (CODIGOS_MUJER.includes(c)) return "mujer";
  if (CODIGOS_INFANTIL.includes(c)) return "infantil";
  return null;
}

/**
 * Cobertura (R10): los GML con venta que no están en ninguna lámina activa (`sinLamina`) y los que están en dos láminas activas a la vez (`enDos`,
 * que el índice único impide; se comprueba igual por si un dato viejo lo trae). Orden por id.
 */
export function coberturaLaminas(
  vinculos: readonly { lamina_id: string; gml_id: string; activo: boolean }[],
  gmlConVenta: ReadonlySet<string>
): { sinLamina: string[]; enDos: string[] } {
  const laminasDe = new Map<string, Set<string>>();
  for (const v of vinculos) {
    if (!v.activo) continue;
    const s = laminasDe.get(v.gml_id) ?? new Set<string>();
    s.add(v.lamina_id);
    laminasDe.set(v.gml_id, s);
  }
  const sinLamina = [...gmlConVenta].filter((g) => !laminasDe.has(g)).sort();
  const enDos = [...laminasDe].filter(([, s]) => s.size > 1).map(([g]) => g).sort();
  return { sinLamina, enDos };
}

/** Orden de la lista (§4.3): volumen de `Y+1` de mayor a menor, «Otras» al final, luego título y id. */
export function ordenarLista(l: readonly LaminaResumenApi[]): LaminaResumenApi[] {
  return [...l].sort(
    (a, b) =>
      Number(a.es_otras) - Number(b.es_otras) ||
      b.orden_volumen - a.orden_volumen ||
      a.titulo.localeCompare(b.titulo, "es") ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * ¿Mezcla mundos? (§5.4.4): una lámina que no es «Otras» con GML propios de más de un mundo. Un GML `mal_clasificado` no cuenta (el mundo de la
 * lámina es el de su destino).
 */
export function mezclaMundos(esOtras: boolean, gml: readonly { rol: "propio" | "mal_clasificado"; mundo_id: string; activo: boolean }[]): boolean {
  if (esOtras) return false;
  return new Set(gml.filter((g) => g.activo && g.rol === "propio").map((g) => g.mundo_id)).size > 1;
}

/** Umbral de los avisos de «Otras» según el grupo (§5.4.2). */
export const umbralOtras = (grupo: GrupoPantalla, u: { adultos: number; infantil: number }): number => (grupo === "infantil" ? u.infantil : u.adultos);

/**
 * Avisos de tamaño (§5.4.2): en una «Otras», los GML que vendieron ≥ umbral en `Y−1` (`otras_gml_grande`); en una lámina propia de un GML, si
 * vendió menos (`lamina_chica`). `ventaAnterior`: venta de tiendas de `Y−1` por GML.
 */
export function avisosTamano(a: { esOtras: boolean; gml: readonly string[]; ventaAnterior: ReadonlyMap<string, number>; umbral: number }): {
  otras_gml_grande: string[];
  lamina_chica: boolean;
} {
  if (a.esOtras) return { otras_gml_grande: a.gml.filter((g) => (a.ventaAnterior.get(g) ?? 0) >= a.umbral).sort(), lamina_chica: false };
  return { otras_gml_grande: [], lamina_chica: a.gml.length === 1 && (a.ventaAnterior.get(a.gml[0]) ?? 0) < a.umbral };
}

/** Filtro de texto (§4.3): título, mundo y nombres de GML, sin mayúsculas ni acentos. */
export function coincideBusqueda(l: Pick<LaminaResumenApi, "titulo" | "mundo" | "gml_nombres">, q: string | undefined): boolean {
  if (!q) return true;
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const aguja = n(q.trim());
  if (!aguja) return true;
  return [l.titulo, l.mundo ?? "", ...l.gml_nombres].some((t) => n(t).includes(aguja));
}

// ─── «Todo GML en una lámina» (regla de Javier, 2026-12-02) ───

export const TITULO_OTRAS = "Otras líneas menores";

/** Un GML del alcance: activo, de un género de la mesa, con venta de tiendas en `Y−1` o `Y` o con filas en la proyección en trabajo del año. */
export type GmlAlcance = { gml_id: string; genero_id: string; venta: number };

/** Lo que hay que hacer para que todo GML del alcance esté en una lámina activa. */
export type PlanOtras = {
  /** «Otras» que no existen y se crean (una por género, sin decisiones). */
  crear: { id: string; genero_id: string; titulo: string }[];
  /** GML sin lámina → la «Otras» de su género (existente o de `crear`). */
  agregar: { gml_id: string; lamina_id: string; venta: number }[];
  /** GML sin lámina cuya «Otras» tiene una aprobación vigente: NO se agregan (la dejarían desactualizada); quedan como error visible. */
  bloqueados: { gml_id: string; lamina_id: string; venta: number }[];
  /**
   * GML cuyo vínculo activo es de una lámina RETIRADA (dato de antes de que retirar desactivara los vínculos, H1 de QA): el índice único
   * `lamina_gml_gml_activo_uniq` rechazaría el insert, así que NUNCA van a `agregar`; se avisan como error junto con `bloqueados`. `lamina_id` = la
   * lámina retirada.
   */
  en_lamina_retirada: { gml_id: string; lamina_id: string; venta: number }[];
};

/**
 * ¿El catálogo de láminas está inicializado? = existe al menos una lámina activa que no es «Otras» (H2 de QA). Sin catálogo (producción hoy: 0
 * láminas, a la espera de «Crear láminas desde Vector2» o del importador) la auto-agregación NO corre: mandaría todos los GML a `{genero}-otras` y
 * después el importador o el creador de láminas los vería «en otra lámina».
 */
export function catalogoInicializado(laminas: readonly { es_otras: boolean; activo: boolean }[]): boolean {
  return laminas.some((l) => l.activo && !l.es_otras);
}

/**
 * Láminas con una aprobación vigente en ALGÚN año (H5 de QA): por (lámina, año), la última `aprobacion` sin un `retiro` de versión mayor (la misma
 * regla que `mesa_estado_laminas`, I3). Agregar un GML a una «Otras» aprobada en un año anterior dejaría desactualizada esa aprobación (y el año
 * cerrado ya no se puede volver a aprobar), así que también bloquea.
 */
export function laminasConAprobacionVigente(decisiones: readonly { lamina_id: string; anio: number; version: number; tipo: string }[]): Set<string> {
  const porClave = new Map<string, { aprob: number; retiro: number }>();
  for (const d of decisiones) {
    const k = `${d.lamina_id}|${d.anio}`;
    const x = porClave.get(k) ?? { aprob: 0, retiro: 0 };
    if (d.tipo === "aprobacion") x.aprob = Math.max(x.aprob, d.version);
    if (d.tipo === "retiro") x.retiro = Math.max(x.retiro, d.version);
    porClave.set(k, x);
  }
  const r = new Set<string>();
  for (const [k, x] of porClave) if (x.aprob > 0 && x.retiro < x.aprob) r.add(k.slice(0, k.lastIndexOf("|")));
  return r;
}

/** Slug del código de un género para el id de su «Otras» («H» → «h», «NIÑAS» → «ninas»). */
export function slugCodigo(codigo: string): string {
  return codigo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Id de la «Otras» nueva de un género: `{genero}-otras` como las del prototipo («h-otras»); si ya está tomado (aun inactiva), `-2`, `-3`… */
export function idOtras(codigoGenero: string, ocupados: ReadonlySet<string>): string {
  const raiz = `${slugCodigo(codigoGenero) || "genero"}-otras`;
  if (!ocupados.has(raiz)) return raiz;
  for (let i = 2; ; i++) if (!ocupados.has(`${raiz}-${i}`)) return `${raiz}-${i}`;
}

/**
 * Todo GML del alcance tiene que estar en una lámina activa (regla de Javier, 2026-12-02). Destino: la «Otras líneas menores» activa de su género
 * (la base admite UNA por género, `laminas_otras_activa_uniq`, con `mundo_id` nulo); si no hay, se crea. Un GML con lámina activa no se toca
 * (idempotente: con el plan aplicado, la segunda vuelta sale vacía). Solo géneros de la mesa (`codigoGenero` con grupo de pantalla): `OTROS` no entra.
 * `bloqueadas`: «Otras» con aprobación vigente en cualquier año; agregarles un GML las dejaría `desactualizada`, así que esos GML se informan y no se agregan.
 * Orden estable por id de GML.
 */
export function planOtras(a: {
  alcance: readonly GmlAlcance[];
  conLamina: ReadonlySet<string>;
  laminas: readonly { id: string; genero_id: string; es_otras: boolean; activo: boolean }[];
  codigoGenero: ReadonlyMap<string, string>;
  bloqueadas: ReadonlySet<string>;
  /** GML con vínculo activo hacia una lámina inactiva → esa lámina (van a `en_lamina_retirada`, nunca a `agregar`). */
  enRetirada?: ReadonlyMap<string, string>;
}): PlanOtras {
  const plan: PlanOtras = { crear: [], agregar: [], bloqueados: [], en_lamina_retirada: [] };
  const otrasDe = new Map<string, string>();
  for (const l of [...a.laminas].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))) if (l.activo && l.es_otras && !otrasDe.has(l.genero_id)) otrasDe.set(l.genero_id, l.id);
  const ocupados = new Set(a.laminas.map((l) => l.id));
  const vistos = new Set<string>();
  for (const g of [...a.alcance].sort((x, y) => (x.gml_id < y.gml_id ? -1 : x.gml_id > y.gml_id ? 1 : 0))) {
    if (vistos.has(g.gml_id) || a.conLamina.has(g.gml_id)) continue;
    vistos.add(g.gml_id);
    const codigo = a.codigoGenero.get(g.genero_id);
    if (codigo === undefined || grupoPantallaDe(codigo) === null) continue;
    const retirada = a.enRetirada?.get(g.gml_id);
    if (retirada !== undefined) {
      plan.en_lamina_retirada.push({ gml_id: g.gml_id, lamina_id: retirada, venta: g.venta });
      continue;
    }
    let destino = otrasDe.get(g.genero_id);
    if (destino === undefined) {
      destino = idOtras(codigo, ocupados);
      ocupados.add(destino);
      otrasDe.set(g.genero_id, destino);
      plan.crear.push({ id: destino, genero_id: g.genero_id, titulo: TITULO_OTRAS });
    }
    (a.bloqueadas.has(destino) ? plan.bloqueados : plan.agregar).push({ gml_id: g.gml_id, lamina_id: destino, venta: g.venta });
  }
  return plan;
}

/** GML con venta de tiendas en `Y−1` o `Y` (≠ 0) según los valores de una corrida (`historia` = `[Y−3, Y−2, Y−1, Y]`): la suma de los dos años por GML. */
export function ventaDeValores(valores: readonly { gml_id: string; historia: readonly (number | null)[] }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const v of valores) {
    const ant = v.historia[2] ?? 0;
    const act = v.historia[3] ?? 0;
    if (ant !== 0 || act !== 0) m.set(v.gml_id, (m.get(v.gml_id) ?? 0) + ant + act);
  }
  return m;
}

/** Lo mismo con la venta del motor recién leída (cubetas `y25` = `Y−1` completo y `A` = `Y` ene–`k'`, solo tiendas tipo Tienda). */
export function ventaDeCubetas(v: ReadonlyMap<string, ReadonlyMap<string, { u: Record<string, number> }>>): Map<string, number> {
  const m = new Map<string, number>();
  for (const [g, porTienda] of v) {
    let total = 0;
    let alguna = false;
    for (const x of porTienda.values()) {
      const ant = x.u.y25 ?? 0;
      const act = x.u.A ?? 0;
      if (ant !== 0 || act !== 0) alguna = true;
      total += ant + act;
    }
    if (alguna) m.set(g, total);
  }
  return m;
}
