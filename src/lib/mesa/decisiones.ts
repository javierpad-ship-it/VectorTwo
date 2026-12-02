import { aObjeto } from "./mix";
import type {
  AjustesLamina,
  AperturaVector2,
  AprobacionVigente,
  BloquesEscritura,
  CambioVersion,
  CifrasAnioApi,
  CifrasVistas,
  EstadoLamina,
  Fuente,
  FotoDecision,
  MetodoRepartoApi,
  PesosGml,
  TiendasPorAnio,
  ValorParaCifras,
  VersionDecision,
} from "./tipos-api";
import { propuestosPorTienda, valorTienda } from "./fuentes";

/**
 * Decisiones, versiones, estados y foto de una aprobación (ficha 07j, §5.3, §5.7 paso 2, [D2], I3, I5). Puro.
 */

const esObjeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** `{ tienda_id: entero }` de un jsonb (descarta lo que no es un entero ≥ 0). */
function enteros(v: unknown): Record<string, number> {
  const o: Record<string, number> = {};
  if (!esObjeto(v)) return o;
  for (const [k, x] of Object.entries(v)) if (typeof x === "number" && Number.isInteger(x) && x >= 0) o[k] = x;
  return o;
}

/** `{ clave: número }` de un jsonb. */
export function numeros(v: unknown): Record<string, number> {
  const o: Record<string, number> = {};
  if (!esObjeto(v)) return o;
  for (const [k, x] of Object.entries(v)) if (typeof x === "number" && Number.isFinite(x)) o[k] = x;
  return o;
}

/** `decisiones_lamina.tiendas` → `AjustesLamina`. */
export function ajustesDe(v: unknown): AjustesLamina {
  const o = esObjeto(v) ? v : {};
  return { cierre: enteros(o.cierre), siguiente: enteros(o.siguiente) };
}

const FUENTES_VALIDAS: readonly string[] = ["claudio", "vector2", "luis", "manual"];
export function dCierreDe(v: unknown): VersionDecision["d_cierre"] {
  if (!esObjeto(v) || typeof v.fuente !== "string" || !FUENTES_VALIDAS.includes(v.fuente) || typeof v.valor !== "number") return null;
  return { fuente: v.fuente as Fuente, valor: v.valor };
}
export function dSiguienteDe(v: unknown): VersionDecision["d_siguiente"] {
  if (!esObjeto(v) || typeof v.fuente !== "string" || !FUENTES_VALIDAS.includes(v.fuente)) return null;
  if (typeof v.valor !== "number" || typeof v.tiendas !== "number" || typeof v.aperturas !== "number") return null;
  return { fuente: v.fuente as Fuente, tiendas: v.tiendas, aperturas: v.aperturas, valor: v.valor };
}

/** ¿La versión trae ajustes (tiendas, mix o eqmix no vacíos)? */
export const tieneAjustes = (v: Pick<VersionDecision, "tiendas" | "mix" | "eqmix">): boolean =>
  Object.keys(v.tiendas.cierre).length + Object.keys(v.tiendas.siguiente).length + Object.keys(v.mix).length + Object.keys(v.eqmix).length > 0;

/** Aprobación vigente (I3) = la última `aprobacion` SIN un `retiro` de versión mayor. */
export function aprobacionVigente(versiones: readonly VersionDecision[]): VersionDecision | null {
  const orden = [...versiones].sort((a, b) => b.version - a.version);
  for (const v of orden) {
    if (v.tipo === "retiro") return null;
    if (v.tipo === "aprobacion") return v;
  }
  return null;
}

/** ¿Los mismos GML (sin importar orden ni repetidos)? La composición de una aprobación (`gml_ids`) contra los vínculos activos de hoy. */
export const mismaComposicion = (a: readonly string[], b: readonly string[]): boolean => {
  const x = [...new Set(a)].sort();
  const y = [...new Set(b)].sort();
  return x.length === y.length && x.every((g, i) => g === y[i]);
};

/**
 * Estado (§5.3), con `A` = la aprobación vigente:
 *   - `A` nula: `con_ajustes` si la última versión trae ajustes (también tras un retiro, que los copia); si no, o sin versiones, `pendiente`.
 *   - `A` no nula: `desactualizada` si la composición activa no coincide con `A.gml_ids`; si no, `aprobada_con_cambios` si hay una `ajustes` de
 *     versión mayor que `A`; si no, `aprobada`.
 */
export function estadoLamina(versiones: readonly VersionDecision[], composicionActual: readonly string[]): EstadoLamina {
  if (versiones.length === 0) return "pendiente";
  const a = aprobacionVigente(versiones);
  if (!a) {
    const ultima = [...versiones].sort((x, y) => y.version - x.version)[0];
    return tieneAjustes(ultima) ? "con_ajustes" : "pendiente";
  }
  if (!mismaComposicion(a.gml_ids, composicionActual)) return "desactualizada";
  if (versiones.some((v) => v.tipo === "ajustes" && v.version > a.version)) return "aprobada_con_cambios";
  return "aprobada";
}

/** La forma de las reglas de una aprobación vigente. */
export function comoAprobacionVigente(v: VersionDecision | null, foto?: FotoDecision | null, aperturas?: readonly string[]): AprobacionVigente | null {
  if (!v || !v.d_cierre || !v.d_siguiente) return null;
  const porApertura: Record<string, number> = {};
  if (foto && aperturas) for (const t of aperturas) if (typeof foto.vector.siguiente[t] === "number") porApertura[t] = foto.vector.siguiente[t];
  return { version: v.version, d_cierre: v.d_cierre, d_siguiente: v.d_siguiente, ...(foto && aperturas ? { aperturas: porApertura } : {}) };
}

/** Las claves de bloque de escritura de una lámina (§5.7 paso 1). */
export function clavesDeBloques(b: BloquesEscritura): { clave: string; anio: number; tiendas: readonly string[]; apertura: boolean }[] {
  const y = b.anio;
  return [
    { clave: `${y}:base`, anio: y, tiendas: b.base_cierre, apertura: false },
    ...b.nuevas_cierre.map((t) => ({ clave: `${y}:${t}`, anio: y, tiendas: [t], apertura: false })),
    { clave: `${y + 1}:base`, anio: y + 1, tiendas: b.base_siguiente, apertura: false },
    ...b.aperturas_siguiente.map((t) => ({ clave: `${y + 1}:${t}`, anio: y + 1, tiendas: [t], apertura: true })),
  ];
}

type PorGmlTienda = ReadonlyMap<string, ReadonlyMap<string, number>>;

/**
 * Pesos de cada GML en cada bloque de escritura (§5.7 paso 2, I5), POR TIENDA para respetar el ajuste de cada una:
 *   `pesos[bloque][g] = Σ_{t ∈ bloque} final_t × Claudio_{g,t} ÷ Claudio_{lámina,t}`.
 * Si `Claudio_{lámina,t} = 0` y `final_t > 0`: esa tienda se reparte por el Claudio de cada GML en todo el bloque; si también es 0, por lo vigente de
 * Vector2 del GML en esa tienda; si también, en partes iguales. En aperturas, por `d512` del GML (si todo es 0, partes iguales).
 */
export function pesosGml(a: {
  bloques: BloquesEscritura;
  gmlIds: readonly string[];
  final: { cierre: ReadonlyMap<string, number>; siguiente: ReadonlyMap<string, number> };
  claudio: { cierre: PorGmlTienda; siguiente: PorGmlTienda };
  aperturasPorGml: PorGmlTienda;
  vector2PorGmlTienda?: { cierre: PorGmlTienda; siguiente: PorGmlTienda };
}): PesosGml {
  const gmls = [...new Set(a.gmlIds)].sort();
  const pesos: PesosGml = {};
  const de = (m: PorGmlTienda | undefined, g: string, t: string): number => m?.get(g)?.get(t) ?? 0;
  for (const b of clavesDeBloques(a.bloques)) {
    const esY = b.anio === a.bloques.anio;
    const final = esY ? a.final.cierre : a.final.siguiente;
    const cl = esY ? a.claudio.cierre : a.claudio.siguiente;
    const v2 = a.vector2PorGmlTienda ? (esY ? a.vector2PorGmlTienda.cierre : a.vector2PorGmlTienda.siguiente) : undefined;
    const acum = new Map<string, number>(gmls.map((g) => [g, 0]));
    const repartir = (total: number, base: (g: string) => number): void => {
      const suma = gmls.reduce((s, g) => s + Math.max(0, base(g)), 0);
      for (const g of gmls) acum.set(g, (acum.get(g) ?? 0) + (suma > 0 ? (total * Math.max(0, base(g))) / suma : total / gmls.length));
    };
    for (const t of b.tiendas) {
      const ft = final.get(t) ?? 0;
      if (ft <= 0) continue;
      if (b.apertura) {
        repartir(ft, (g) => de(a.aperturasPorGml, g, t));
        continue;
      }
      const lam = gmls.reduce((s, g) => s + Math.max(0, de(cl, g, t)), 0);
      if (lam > 0) repartir(ft, (g) => de(cl, g, t));
      else {
        const enBloque = (g: string) => b.tiendas.reduce((s, x) => s + Math.max(0, de(cl, g, x)), 0);
        if (gmls.some((g) => enBloque(g) > 0)) repartir(ft, enBloque);
        else repartir(ft, (g) => de(v2, g, t));
      }
    }
    pesos[b.clave] = aObjeto(acum, 4);
  }
  return pesos;
}

/**
 * Peso de cada GML en `Y+1` según la foto (I5): Σ de sus pesos en los bloques de `Y+1` (base y aperturas), lo mismo que E2 escribirá por GML.
 * `null` si la foto no trae pesos o todos son 0 (entonces la pantalla reparte por el Claudio de cada GML).
 */
export function pesosSiguienteDeFoto(pesos: PesosGml | null, anio: number, gmlIds: readonly string[]): Map<string, number> | null {
  if (!pesos) return null;
  const prefijo = `${anio + 1}:`;
  const salida = new Map<string, number>(gmlIds.map((g) => [g, 0]));
  for (const [clave, porGml] of Object.entries(pesos)) {
    if (!clave.startsWith(prefijo)) continue;
    for (const g of gmlIds) salida.set(g, (salida.get(g) ?? 0) + Math.max(0, porGml[g] ?? 0));
  }
  return [...salida.values()].some((x) => x > 0) ? salida : null;
}

/** Finales por tienda de un año (ajuste ?? propuesta), solo de las tiendas dadas. */
export function finalesPorTienda(valores: readonly ValorParaCifras[], ajustes: Readonly<Record<string, number>>, anio: "cierre" | "siguiente", tiendas: readonly string[]): Map<string, number> {
  const prop = propuestosPorTienda(valores, anio);
  const m = new Map<string, number>();
  for (const t of tiendas) {
    const v = valorTienda(prop, ajustes, t);
    if (v !== null) m.set(t, v);
  }
  return m;
}

/** Claudio por GML y tienda de un año (para los pesos). */
export function claudioPorGmlTienda(valores: readonly { gml_id: string; tienda_id: string; cierre: number | null; siguiente: number | null }[], anio: "cierre" | "siguiente"): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>();
  for (const v of valores) {
    const x = v[anio];
    if (x === null) continue;
    const porT = m.get(v.gml_id) ?? new Map<string, number>();
    porT.set(v.tienda_id, (porT.get(v.tienda_id) ?? 0) + x);
    m.set(v.gml_id, porT);
  }
  return m;
}

const vista = (c: CifrasAnioApi): CifrasVistas => ({ claudio: c.claudio, vector2: c.vector2, luis: c.luis });

/**
 * La foto de una aprobación [D2]: el vector final por tienda (tiendas actuales y aperturas), los pesos de cada GML por bloque (por tienda, I5; con la
 * corrida `prototipo`, los de la foto anterior), el mix efectivo y por GML, el eqmix y las fuentes vistas. La calcula el servidor; el cliente nunca la
 * manda. Las aperturas deben tener cifra (I7: quien llama ya rechazó con `apertura_requerida`).
 */
export function fotoAprobacion(a: {
  valores: readonly (ValorParaCifras & { gml_id: string })[];
  ajustes: AjustesLamina;
  aperturas: readonly AperturaVector2[];
  tiendasActuales: TiendasPorAnio;
  bloques: BloquesEscritura;
  gmlIds: readonly string[];
  mixEfectivo: ReadonlyMap<string, number>;
  mixPorGml: ReadonlyMap<string, ReadonlyMap<string, number>> | null;
  pesosAnteriores: PesosGml | null;
  aperturasPorGml: PorGmlTienda;
  vector2PorGmlTienda?: { cierre: PorGmlTienda; siguiente: PorGmlTienda };
  eqmixEfectivo: ReadonlyMap<string, number> | null;
  fuentes: { cierre: CifrasAnioApi; siguiente: CifrasAnioApi };
  corrida: { k_prima: string; huella: string };
}): FotoDecision {
  const cierre = finalesPorTienda(a.valores, a.ajustes.cierre, "cierre", a.tiendasActuales.cierre);
  const siguiente = finalesPorTienda(a.valores, a.ajustes.siguiente, "siguiente", a.tiendasActuales.siguiente);
  const vistasAperturas: Record<string, number | null> = {};
  for (const ap of a.aperturas) {
    const ajuste = Object.prototype.hasOwnProperty.call(a.ajustes.siguiente, ap.tienda_id) ? a.ajustes.siguiente[ap.tienda_id] : null;
    const final = ajuste ?? ap.vector2;
    if (final !== null) siguiente.set(ap.tienda_id, final);
    vistasAperturas[ap.tienda_id] = ap.vector2;
  }
  const varios = new Set(a.gmlIds).size > 1;
  let pesos: PesosGml | null = null;
  let origen: FotoDecision["pesos_origen"] = null;
  if (a.pesosAnteriores) {
    pesos = a.pesosAnteriores;
    origen = "foto_anterior";
  } else if (varios) {
    pesos = pesosGml({
      bloques: a.bloques,
      gmlIds: a.gmlIds,
      final: { cierre, siguiente },
      claudio: { cierre: claudioPorGmlTienda(a.valores, "cierre"), siguiente: claudioPorGmlTienda(a.valores, "siguiente") },
      aperturasPorGml: a.aperturasPorGml,
      vector2PorGmlTienda: a.vector2PorGmlTienda,
    });
    origen = "claudio";
  }
  const mixPorGml: Record<string, Record<string, number>> | null = a.mixPorGml
    ? Object.fromEntries([...a.mixPorGml.keys()].sort().map((g) => [g, aObjeto(a.mixPorGml?.get(g) ?? new Map(), 2, true)]))
    : null;
  return {
    vector: { cierre: Object.fromEntries([...cierre].sort()), siguiente: Object.fromEntries([...siguiente].sort()) },
    pesos_gml: pesos,
    pesos_origen: origen,
    mix_efectivo: aObjeto(a.mixEfectivo, 4),
    mix_origen: "mesa",
    mix_normalizado: false,
    mix_por_gml: mixPorGml,
    eqmix_efectivo: a.eqmixEfectivo ? aObjeto(a.eqmixEfectivo, 4) : null,
    fuentes_vistas: { cierre: vista(a.fuentes.cierre), siguiente: vista(a.fuentes.siguiente), aperturas: vistasAperturas },
    k_prima: a.corrida.k_prima,
    huella_corrida: a.corrida.huella,
  };
}

/**
 * «Importada» (ficha E1c, I4, §2): `origen = 'prototipo'`, o `origen = 'mesa'` con `fecha_origen` (lo que escribe el importador de decisiones), o
 * una `division` de E3 que copia la `fecha_origen` de su origen. La usan el detalle, Versiones y la idempotencia del importador.
 */
export const esImportada = (v: { origen: string; fecha_origen: string | null }): boolean =>
  v.origen === "prototipo" || ((v.origen === "mesa" || v.origen === "division") && v.fecha_origen !== null);

const lista = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const metodo = (v: unknown): MetodoRepartoApi | null => (v === "claudio" || v === "venta_12_meses" || v === "partes_iguales" ? v : null);

/** `foto.reparto` de una aprobación importada (E1c, R-I4); `undefined` si no lo trae. */
function repartoDe(v: unknown): FotoDecision["reparto"] {
  if (!esObjeto(v) || v.origen !== "importado") return undefined;
  const aj = esObjeto(v.ajustadas) ? v.ajustadas : {};
  const me = esObjeto(v.metodo) ? v.metodo : {};
  return { origen: "importado", ajustadas: { cierre: lista(aj.cierre), siguiente: lista(aj.siguiente) }, metodo: { cierre: metodo(me.cierre), siguiente: metodo(me.siguiente) } };
}

/** `foto` guardada → `FotoDecision` (lo que falte, vacío; `reparto` solo si lo trae). */
export function fotoDe(v: unknown): FotoDecision | null {
  if (!esObjeto(v)) return null;
  const vector = esObjeto(v.vector) ? v.vector : {};
  const pesos = esObjeto(v.pesos_gml) ? Object.fromEntries(Object.entries(v.pesos_gml).map(([k, x]) => [k, numeros(x)])) : null;
  const porGml = esObjeto(v.mix_por_gml) ? Object.fromEntries(Object.entries(v.mix_por_gml).map(([k, x]) => [k, numeros(x)])) : null;
  const fv = esObjeto(v.fuentes_vistas) ? v.fuentes_vistas : {};
  const cv = (x: unknown): CifrasVistas => {
    const o = esObjeto(x) ? x : {};
    const n = (y: unknown) => (typeof y === "number" ? y : null);
    return { claudio: n(o.claudio), vector2: n(o.vector2), luis: n(o.luis) };
  };
  const ap: Record<string, number | null> = {};
  if (esObjeto(fv.aperturas)) for (const [k, x] of Object.entries(fv.aperturas)) ap[k] = typeof x === "number" ? x : null;
  const origen = v.pesos_origen === "claudio" || v.pesos_origen === "vector2_al_importar" || v.pesos_origen === "foto_anterior" ? v.pesos_origen : null;
  return {
    vector: { cierre: numeros(vector.cierre), siguiente: numeros(vector.siguiente) },
    pesos_gml: pesos,
    pesos_origen: origen,
    mix_efectivo: numeros(v.mix_efectivo),
    mix_origen: v.mix_origen === "prototipo" ? "prototipo" : "mesa",
    mix_normalizado: v.mix_normalizado === true,
    mix_por_gml: porGml,
    eqmix_efectivo: esObjeto(v.eqmix_efectivo) ? numeros(v.eqmix_efectivo) : null,
    fuentes_vistas: { cierre: cv(fv.cierre), siguiente: cv(fv.siguiente), aperturas: ap },
    k_prima: typeof v.k_prima === "string" ? v.k_prima : "",
    huella_corrida: typeof v.huella_corrida === "string" ? v.huella_corrida : "",
    ...(repartoDe(v.reparto) ? { reparto: repartoDe(v.reparto) } : {}),
  };
}

/**
 * Tiendas «repartidas al importar» (E1c, §4.3): las del vector de la foto que el prototipo no ajustó, mientras la última versión sea la aprobación
 * importada. `null` si la foto no trae `reparto` o la última versión no es esa aprobación.
 */
export function repartidasAlImportar(foto: FotoDecision | null, ultimaEsLaAprobacion: boolean): { cierre: string[]; siguiente: string[] } | null {
  const r = foto?.reparto;
  if (!foto || !r || !ultimaEsLaAprobacion) return null;
  const fuera = (vector: Record<string, number>, ajustadas: readonly string[]) => Object.keys(vector).filter((t) => !ajustadas.includes(t)).sort();
  return { cierre: fuera(foto.vector.cierre, r.ajustadas.cierre), siguiente: fuera(foto.vector.siguiente, r.ajustadas.siguiente) };
}

const igualesObj = (a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>): boolean => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
};

/** Qué cambió de `a` (anterior) a `b` (posterior) (§5.8, versiones). */
export function diferenciasEntreVersiones(a: VersionDecision, b: VersionDecision): CambioVersion[] {
  const salida: CambioVersion[] = [];
  // Los totales solo se comparan si las dos versiones los tienen (los ajustes y los retiros no llevan `d_*`): si no, no hay nada comparable.
  if (a.d_cierre && b.d_cierre && a.d_cierre.valor !== b.d_cierre.valor) salida.push("total_cierre");
  if (a.d_siguiente && b.d_siguiente) {
    if (a.d_siguiente.tiendas !== b.d_siguiente.tiendas) salida.push("total_siguiente");
    if (a.d_siguiente.aperturas !== b.d_siguiente.aperturas) salida.push("aperturas");
  }
  if (!igualesObj(a.mix, b.mix) || !igualesObj(a.eqmix, b.eqmix)) salida.push("mix");
  if (!igualesObj(a.tiendas.cierre, b.tiendas.cierre) || !igualesObj(a.tiendas.siguiente, b.tiendas.siguiente)) salida.push("tiendas");
  if (!mismaComposicion(a.gml_ids, b.gml_ids)) salida.push("composicion");
  return salida;
}

/** Ajustes del cuerpo (con `null` = vuelve a la propuesta) → lo que se guarda (solo lo ajustado). */
export function limpiarAjustes(t: { cierre: Readonly<Record<string, number | null>>; siguiente: Readonly<Record<string, number | null>> }): AjustesLamina {
  const limpio = (o: Readonly<Record<string, number | null>>): Record<string, number> => {
    const r: Record<string, number> = {};
    for (const k of Object.keys(o).sort()) {
      const v = o[k];
      if (v !== null) r[k] = v;
    }
    return r;
  };
  return { cierre: limpio(t.cierre), siguiente: limpio(t.siguiente) };
}

/** Mix del cuerpo (con `null` = libre) → lo fijado, redondeado a 0,1. */
export function limpiarMix(m: Readonly<Record<string, number | null>> | undefined): Record<string, number> {
  const r: Record<string, number> = {};
  for (const k of Object.keys(m ?? {}).sort()) {
    const v = (m ?? {})[k];
    if (v !== null && v !== undefined) r[k] = Math.round(v * 10) / 10;
  }
  return r;
}

/** Tiendas que no se pueden ajustar (§3.1 `tienda_no_editable`): el cierre de una apertura o una tienda fuera de los bloques. */
export function tiendasNoEditables(ajustes: AjustesLamina, t: TiendasPorAnio): string[] {
  const cierre = new Set(t.cierre);
  const siguiente = new Set([...t.siguiente, ...t.aperturas]);
  return [...Object.keys(ajustes.cierre).filter((x) => !cierre.has(x)), ...Object.keys(ajustes.siguiente).filter((x) => !siguiente.has(x))].sort();
}

/**
 * El estado (§5.3) desde el resumen de `mesa_estado_laminas` (última versión, aprobación vigente y si hay ajustes posteriores), sin leer todas las
 * versiones: mismas reglas que `estadoLamina`.
 */
export function estadoDesdeResumen(
  r: { ultima: Pick<VersionDecision, "tiendas" | "mix" | "eqmix"> | null; aprobacion: Pick<VersionDecision, "gml_ids"> | null; ajustesPosteriores: boolean } | null,
  composicionActual: readonly string[]
): EstadoLamina {
  if (!r || !r.ultima) return "pendiente";
  if (!r.aprobacion) return tieneAjustes(r.ultima) ? "con_ajustes" : "pendiente";
  if (!mismaComposicion(r.aprobacion.gml_ids, composicionActual)) return "desactualizada";
  return r.ajustesPosteriores ? "aprobada_con_cambios" : "aprobada";
}
