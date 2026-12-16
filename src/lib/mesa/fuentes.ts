import type {
  AjustesLamina,
  AperturaApi,
  AperturaVector2,
  AprobacionVigente,
  CifrasAnioApi,
  Fuente,
  LuisLamina,
  TiendasPorAnio,
  ValorParaCifras,
  Vector2Lamina,
} from "./tipos-api";

/**
 * Cifras de cada fuente de una lámina (ficha 07j, §5.2, §3.4). EL MISMO CÓDIGO en la pantalla (recalcula en vivo al escribir una celda) y en el
 * servidor (recalcula al aprobar y rechaza con `409 fuentes_cambiaron` si lo visto ya no es lo de hoy, R14). Puro.
 *
 * Reglas: las aperturas NUNCA suman en tiendas actuales (R8); «—» (`null`) cuando no hay dato, nunca 0; toda suma es suma de enteros.
 */

/** La cifra final de una tienda: el ajuste si lo hay; si no, la propuesta (`null` = «—»). */
export function valorTienda(propuestos: ReadonlyMap<string, number | null>, ajustes: Readonly<Record<string, number>>, tiendaId: string): number | null {
  if (Object.prototype.hasOwnProperty.call(ajustes, tiendaId)) return ajustes[tiendaId];
  return propuestos.get(tiendaId) ?? null;
}

/** Propuesto por tienda de un año: Σ por GML (`null` si ningún GML tiene valor en esa tienda). */
export function propuestosPorTienda(valores: readonly ValorParaCifras[], anio: "cierre" | "siguiente"): Map<string, number | null> {
  const m = new Map<string, number | null>();
  for (const v of valores) {
    const x = v[anio];
    const prev = m.get(v.tienda_id);
    if (x === null) {
      if (!m.has(v.tienda_id)) m.set(v.tienda_id, null);
    } else m.set(v.tienda_id, (prev ?? 0) + x);
  }
  return m;
}

/** Suma sobre una lista de tiendas (`null` si ninguna tiene cifra). */
function sumaTiendas(tiendas: readonly string[], cifra: (t: string) => number | null): number | null {
  let hay = false;
  let s = 0;
  for (const t of tiendas) {
    const x = cifra(t);
    if (x === null) continue;
    hay = true;
    s += x;
  }
  return hay ? s : null;
}

/** Real de `Y−1` por tienda (índice 2 de la historia). */
function realAnteriorPorTienda(valores: readonly ValorParaCifras[]): Map<string, number | null> {
  const m = new Map<string, number | null>();
  for (const v of valores) {
    const x = v.historia[2] ?? null;
    if (x === null) {
      if (!m.has(v.tienda_id)) m.set(v.tienda_id, null);
    } else m.set(v.tienda_id, (m.get(v.tienda_id) ?? 0) + x);
  }
  return m;
}

export type CifrasLamina = { cierre: CifrasAnioApi; siguiente: CifrasAnioApi; aperturas: AperturaApi[] };

/**
 * Las cifras de cada fuente por año (§5.2):
 *   - Claudio = Σ de tiendas actuales con ajustes (y sin ajustes); en `Y` las tiendas del cierre, en `Y+1` las actuales de `Y+1`.
 *   - Vector2 = `d26` y `d27 − d512` de la proyección mirada (`null` sin proyección).
 *   - Luis = su plan; si `incluye_aperturas = 'si'`, a su `Y+1` se le resta el Vector2 de las aperturas; no elegible si su grupo abarca varias láminas.
 *   - Aperturas: final = ajuste ?? Vector2 de hoy (H9); sin Vector2 ni ajuste, `null` (aprobar exige escribirla, I7).
 */
export function cifrasLamina(a: {
  valores: readonly ValorParaCifras[];
  ajustes: AjustesLamina;
  vector2: Vector2Lamina | null;
  luis: LuisLamina | null;
  aperturas: readonly AperturaVector2[];
  tiendasActuales: TiendasPorAnio;
  aprobacion?: AprobacionVigente | null;
}): CifrasLamina {
  const propC = propuestosPorTienda(a.valores, "cierre");
  const propS = propuestosPorTienda(a.valores, "siguiente");
  const real25 = realAnteriorPorTienda(a.valores);
  const hayValores = a.valores.length > 0;

  const claudioC = hayValores || Object.keys(a.ajustes.cierre).length > 0 ? sumaTiendas(a.tiendasActuales.cierre, (t) => valorTienda(propC, a.ajustes.cierre, t)) : null;
  const claudioS = hayValores || Object.keys(a.ajustes.siguiente).length > 0 ? sumaTiendas(a.tiendasActuales.siguiente, (t) => valorTienda(propS, a.ajustes.siguiente, t)) : null;
  const sinAjC = hayValores ? sumaTiendas(a.tiendasActuales.cierre, (t) => propC.get(t) ?? null) : null;
  const sinAjS = hayValores ? sumaTiendas(a.tiendasActuales.siguiente, (t) => propS.get(t) ?? null) : null;
  const realAnt = hayValores ? sumaTiendas(a.tiendasActuales.siguiente, (t) => real25.get(t) ?? null) : null;
  const realAntCierre = hayValores ? sumaTiendas(a.tiendasActuales.cierre, (t) => real25.get(t) ?? null) : null;

  const aperturas: AperturaApi[] = a.aperturas.map((ap) => {
    const ajustado = Object.prototype.hasOwnProperty.call(a.ajustes.siguiente, ap.tienda_id) ? a.ajustes.siguiente[ap.tienda_id] : null;
    return {
      tienda_id: ap.tienda_id,
      codigo: ap.codigo,
      nombre: ap.nombre,
      abre: ap.abre,
      vector2: ap.vector2,
      ajustado,
      final: ajustado ?? ap.vector2,
      aprobado: a.aprobacion?.aperturas?.[ap.tienda_id] ?? null,
    };
  });
  const v2Aperturas = a.aperturas.reduce((s, ap) => s + (ap.vector2 ?? 0), 0);

  let luisC: number | null = null;
  let luisS: number | null = null;
  let notaC: CifrasAnioApi["luis_nota"] = null;
  let notaS: CifrasAnioApi["luis_nota"] = null;
  if (a.luis) {
    luisC = a.luis.cierre;
    luisS = a.luis.siguiente;
    if (!a.luis.elegible) {
      notaC = "grupo_de_varias";
      notaS = "grupo_de_varias";
    } else if (a.luis.incluye_aperturas === "si") {
      luisS = luisS === null ? null : Math.max(0, luisS - v2Aperturas);
      notaS = "incluye_aperturas_restadas";
    } else if (a.luis.incluye_aperturas === "desconocido") notaS = "no_consta_aperturas";
  }

  const ap = a.aprobacion ?? null;
  return {
    cierre: {
      claudio: claudioC,
      claudio_sin_ajustes: sinAjC,
      vector2: a.vector2 ? a.vector2.cierre : null,
      luis: luisC,
      luis_nota: notaC,
      base_pct: realAntCierre,
      base_pct_anterior: null,
      aprobado: ap ? ap.d_cierre.valor : null,
      fuente_aprobada: ap ? ap.d_cierre.fuente : null,
    },
    siguiente: {
      claudio: claudioS,
      claudio_sin_ajustes: sinAjS,
      vector2: a.vector2 ? a.vector2.siguiente : null,
      luis: luisS,
      luis_nota: notaS,
      base_pct: claudioC,
      base_pct_anterior: realAnt,
      aprobado: ap ? ap.d_siguiente.tiendas : null,
      fuente_aprobada: ap ? ap.d_siguiente.fuente : null,
    },
    aperturas,
  };
}

/** La cifra de una fuente en un año (`manual` = la escrita). `null` si esa fuente no tiene cifra. */
export function cifraDeFuente(c: CifrasAnioApi, fuente: Fuente, manual: number | null): number | null {
  if (fuente === "claudio") return c.claudio;
  if (fuente === "vector2") return c.vector2;
  if (fuente === "luis") return c.luis;
  return manual;
}

export const ROTULOS_FUENTE: Record<Fuente, string> = { claudio: "Motor con ajustes", vector2: "Vector2", luis: "Plan comercial", manual: "otra cifra" };
/** Rótulo de la fuente aprobada cuando hay ajustes guardados después de la aprobación (sin repetir «con ajustes» en Claudio). */
export const ROTULOS_SIN_APROBAR: Record<Fuente, string> = {
  claudio: "Motor con ajustes sin aprobar",
  vector2: "Vector2 con ajustes sin aprobar",
  luis: "Plan comercial con ajustes sin aprobar",
  manual: "Otra cifra con ajustes sin aprobar",
};

/** Σ de las aperturas finales (`null` se cuenta como 0: la pantalla avisa que falta la cifra). */
export const totalAperturas = (aperturas: readonly AperturaApi[]): number => aperturas.reduce((s, x) => s + (x.final ?? 0), 0);

/**
 * Total vigente de `Y+1` de la lámina (spec §7.2, base de los repartos de la pantalla, §5.5): con aprobación vigente, `d_siguiente.valor` (si hay
 * ajustes guardados después, recalculado con ellos y rotulado «sin aprobar»); si no, la fuente marcada en pantalla (por defecto Claudio con
 * ajustes) + las aperturas.
 */
export function totalVigenteSiguiente(a: {
  aprobacion: AprobacionVigente | null;
  fuenteMarcada: Fuente;
  cifras: CifrasLamina;
  manual: number | null;
  ajustesPosteriores?: boolean;
}): { valor: number; rotulo: string } {
  const aperturas = totalAperturas(a.cifras.aperturas);
  if (a.aprobacion && !a.ajustesPosteriores) return { valor: a.aprobacion.d_siguiente.valor, rotulo: "Total aprobado (tiendas actuales + aperturas)" };
  if (a.aprobacion && a.ajustesPosteriores) {
    const f = a.aprobacion.d_siguiente.fuente;
    const tiendas = cifraDeFuente(a.cifras.siguiente, f, f === "manual" ? a.aprobacion.d_siguiente.tiendas : null) ?? a.aprobacion.d_siguiente.tiendas;
    return { valor: tiendas + aperturas, rotulo: `${ROTULOS_SIN_APROBAR[f]} + aperturas` };
  }
  const tiendas = cifraDeFuente(a.cifras.siguiente, a.fuenteMarcada, a.manual) ?? 0;
  return { valor: tiendas + aperturas, rotulo: `${ROTULOS_FUENTE[a.fuenteMarcada]} + aperturas` };
}

/** Compara lo visto con lo de hoy (R14). Devuelve los años y fuentes que cambiaron (vacío = igual). */
export function fuentesDistintas(
  hoy: CifrasLamina,
  visto: {
    cierre: { claudio: number | null; vector2: number | null; luis: number | null };
    siguiente: { claudio: number | null; vector2: number | null; luis: number | null };
    aperturas: Readonly<Record<string, number | null>>;
  }
): string[] {
  const salida: string[] = [];
  for (const anio of ["cierre", "siguiente"] as const) {
    for (const f of ["claudio", "vector2", "luis"] as const) if ((hoy[anio][f] ?? null) !== (visto[anio][f] ?? null)) salida.push(`${anio}.${f}`);
  }
  for (const ap of hoy.aperturas) {
    if (!Object.prototype.hasOwnProperty.call(visto.aperturas, ap.tienda_id)) continue;
    if ((visto.aperturas[ap.tienda_id] ?? null) !== (ap.vector2 ?? null)) salida.push(`aperturas.${ap.tienda_id}`);
  }
  return salida;
}
