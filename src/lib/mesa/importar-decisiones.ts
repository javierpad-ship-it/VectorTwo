import { repartirEntero } from "@/lib/proyeccion/reparto";
import { grupoPantallaDe } from "./laminas";
import type { MotivoHuerfana } from "./tipos-api";

/**
 * Importación SOLO de decisiones del prototipo (ficha E1c «Láminas desde Vector2», §5.2). Puro, sin base ni reloj: lo usan el navegador (rechazo del
 * `datos.json` y año del archivo) y el servidor (resolución por género, mundo y título, [D9] y reparto de las tiendas no ajustadas).
 *
 * - `claveTexto` (R-I1): NFD sin diacríticos, Ñ → N, mayúsculas, todo lo que no es letra o dígito pasa a espacio, espacios colapsados.
 * - `anioDeClaves` (R-I10): el año sale de las claves del formato (`d{aa}`/`c{aa}` y `d{aa+1}`/`p{aa+1}`), sin años fijos en el código.
 * - `resolverDecision` (R-I1): el GML de una decisión por (gen, mundo, título), nunca por el id del prototipo.
 * - `MAL_CLASIFICADOS_D9` y `malClasificadoD9` (R-I8): la lista explícita de mal clasificados (hoy un caso: pijamas de Mujer, RI ← URBANO).
 * - `repartoImportado` (R-I3): las tiendas no ajustadas se reparten con el Claudio de Vector2, escaladas para cuadrar con lo aprobado.
 */

// ─── Texto y forma del archivo ───

/** Normalización de textos del prototipo para comparar con los maestros (R-I1). */
export function claveTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ñ/gi, "N")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const esObjeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** ¿Es el `datos.json` del prototipo? (`lam`, `laminas` o `meta` en la raíz, §3.2): ya no se importa → `archivo_no_admitido`. */
export const esDatosJson = (json: unknown): boolean => esObjeto(json) && ["lam", "laminas", "meta"].some((k) => Object.prototype.hasOwnProperty.call(json, k));

export const MENSAJE_DATOS_JSON = "Este archivo es el datos.json del prototipo: ya no se importa. Sube el archivo de decisiones.";
export const MENSAJE_SIN_ANIO = "El archivo no dice de qué año son las decisiones.";
export const MENSAJE_ANIOS_DISTINTOS = "Los documentos del archivo son de años distintos: sube un archivo con las decisiones de un solo año.";

/** Claves de año de UN documento: `d{aa}` / `c{aa}` (cierre) y `d{aa+1}` / `p{aa+1}` (siguiente). `null` si no trae ninguna. */
export function clavesDeAnio(doc: Record<string, unknown>): number[] {
  const anios = new Set<number>();
  for (const k of Object.keys(doc)) {
    const m = /^d(\d{2})$/.exec(k);
    if (m) anios.add(Number(m[1]));
  }
  const t = doc.tiendas;
  if (esObjeto(t)) {
    for (const k of Object.keys(t)) {
      const c = /^c(\d{2})$/.exec(k);
      if (c) anios.add(Number(c[1]));
      const p = /^p(\d{2})$/.exec(k);
      if (p) anios.add(Number(p[1]) - 1);
    }
  }
  const ordenados = [...anios].sort((a, b) => a - b);
  // `d{aa}` y `d{aa+1}` en el mismo documento: el año es el menor (el cierre).
  if (ordenados.length === 2 && ordenados[1] === ordenados[0] + 1) return [ordenados[0]];
  return ordenados;
}

/**
 * Año del archivo por las claves de sus documentos (R-I10): `2000 + aa` del cierre. Sin claves → `sin_anio`; claves de años distintos entre
 * documentos (o un documento con claves que no son `aa` y `aa+1`) → `anios_distintos`. Los documentos sin ninguna clave de año («solo ajustes» sin
 * tiendas) no cuentan.
 */
export function anioDeClaves(docs: readonly Record<string, unknown>[]): { anio: number } | { error: "sin_anio" | "anios_distintos"; mensaje: string } {
  const vistos = new Set<number>();
  for (const d of docs) {
    const a = clavesDeAnio(d);
    if (a.length > 1) return { error: "anios_distintos", mensaje: MENSAJE_ANIOS_DISTINTOS };
    if (a.length === 1) vistos.add(a[0]);
  }
  if (vistos.size === 0) return { error: "sin_anio", mensaje: MENSAJE_SIN_ANIO };
  if (vistos.size > 1) return { error: "anios_distintos", mensaje: MENSAJE_ANIOS_DISTINTOS };
  return { anio: 2000 + [...vistos][0] };
}

// ─── Resolución por (gen, mundo, título) (R-I1) ───

export type GeneroResolver = { id: string; codigo: string; nombre: string };
export type MundoResolver = { id: string; codigo: string; nombre: string; activo: boolean };
export type GmlResolver = { gml_id: string; genero_id: string; mundo_id: string; linea: { codigo: string; nombre: string }; nombre: string; activo: boolean };

export type Resolucion =
  | { tipo: "ok"; gml_id: string; genero_id: string; mundo_id: string; resolucion: "exacta" | "plural" }
  | { tipo: "huerfana"; motivo: MotivoHuerfana; candidatos: { gml_id: string; nombre: string }[] };

const huerfana = (motivo: MotivoHuerfana, candidatos: { gml_id: string; nombre: string }[] = []): Resolucion => ({ tipo: "huerfana", motivo, candidatos });

const SEGMENTOS = (s: string) => s.split("·").map((x) => x.trim()).filter((x) => x !== "");

function buscar<T extends { codigo: string; nombre: string }>(lista: readonly T[], texto: string): T | undefined {
  const k = claveTexto(texto);
  if (!k) return undefined;
  return lista.find((x) => claveTexto(x.codigo) === k) ?? lista.find((x) => claveTexto(x.nombre) === k);
}

/** Variantes singulares de un texto ya normalizado: tal cual, sin «S» final y sin «ES» final (en cada palabra final). */
function variantes(k: string): Set<string> {
  const v = new Set([k]);
  if (k.endsWith("ES")) v.add(k.slice(0, -2));
  if (k.endsWith("S")) v.add(k.slice(0, -1));
  return v;
}

/**
 * El GML de una decisión (R-I1): género (`HOMBRE` → `H`, `MUJER` → `M`, `INFANTIL` → subgénero del primer segmento del mundo o del propio `gen`),
 * mundo (último segmento; con «+» → `mundo_compuesto` sin candidatos) y línea por `claveTexto` del título contra nombre o código de la línea; si no
 * hay exacta, se prueba quitando una «S» o «ES» final (resolución `plural`, la pantalla la marca «verificar»).
 */
export function resolverDecision(
  doc: { gen?: string; mundo?: string; titulo?: string },
  m: { generos: readonly GeneroResolver[]; mundos: readonly MundoResolver[]; gml: readonly GmlResolver[] }
): Resolucion {
  if (!doc.gen || !doc.mundo || !doc.titulo || !claveTexto(doc.titulo)) return huerfana("sin_titulo");
  const gen = claveTexto(doc.gen);
  if (gen === "OTROS") return huerfana("genero_fuera_de_mesa");
  const segs = SEGMENTOS(doc.mundo);
  let genero: GeneroResolver | undefined;
  if (gen === "HOMBRE") genero = m.generos.find((g) => g.codigo.toUpperCase() === "H");
  else if (gen === "MUJER") genero = m.generos.find((g) => g.codigo.toUpperCase() === "M");
  else if (gen === "INFANTIL") genero = segs.length >= 2 ? buscar(m.generos, segs[0]) : undefined;
  else genero = buscar(m.generos, doc.gen);
  if (!genero) return huerfana("genero_desconocido");
  const grupo = grupoPantallaDe(genero.codigo);
  if (grupo === null) return claveTexto(genero.codigo) === "OTROS" ? huerfana("genero_fuera_de_mesa") : huerfana("genero_desconocido");
  if (grupo === "infantil" && gen === "INFANTIL" && segs.length < 2) return huerfana("genero_desconocido");

  const mundoTexto = segs[segs.length - 1] ?? "";
  if (mundoTexto.includes("+") || doc.mundo.includes("+")) return huerfana("mundo_compuesto");
  const mundo = buscar(
    m.mundos.filter((x) => x.activo),
    mundoTexto
  );
  if (!mundo) return huerfana("mundo_desconocido");

  const titulo = claveTexto(doc.titulo);
  if (titulo.startsWith("OTRAS")) return huerfana("otras_sin_equivalente");
  const delGrupo = m.gml.filter((g) => g.genero_id === genero.id && g.mundo_id === mundo.id);
  const candidatos = delGrupo
    .filter((g) => g.activo)
    .map((g) => ({ gml_id: g.gml_id, nombre: g.nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || (a.gml_id < b.gml_id ? -1 : 1));
  const claves = (g: GmlResolver) => [claveTexto(g.linea.nombre), claveTexto(g.linea.codigo)].filter((x) => x !== "");
  let hallados = delGrupo.filter((g) => claves(g).includes(titulo));
  let resolucion: "exacta" | "plural" = "exacta";
  if (hallados.length === 0) {
    const vt = variantes(titulo);
    hallados = delGrupo.filter((g) => claves(g).some((k) => [...variantes(k)].some((x) => vt.has(x))));
    resolucion = "plural";
  }
  if (hallados.length === 0) return huerfana("linea_no_encontrada", candidatos);
  if (hallados.length > 1) {
    const activos = hallados.filter((g) => g.activo);
    if (activos.length !== 1) return huerfana("varios_candidatos", hallados.map((g) => ({ gml_id: g.gml_id, nombre: g.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
    hallados = activos;
  }
  const g = hallados[0];
  if (!g.activo) return huerfana("gml_inactivo", candidatos);
  return { tipo: "ok", gml_id: g.gml_id, genero_id: genero.id, mundo_id: mundo.id, resolucion };
}

/** Dos decisiones al mismo GML: gana la más reciente (`at ?? ajustado_at`); la otra queda `duplicada` (R-I1.5). Orden estable por id. */
export function duplicadas(ds: readonly { id: string; gml_id: string; fecha: string | null }[]): Set<string> {
  const porGml = new Map<string, { id: string; fecha: string }[]>();
  for (const d of ds) porGml.set(d.gml_id, [...(porGml.get(d.gml_id) ?? []), { id: d.id, fecha: d.fecha ?? "" }]);
  const fuera = new Set<string>();
  for (const lista of porGml.values()) {
    if (lista.length < 2) continue;
    const orden = [...lista].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.id < b.id ? -1 : 1));
    for (const x of orden.slice(1)) fuera.add(x.id);
  }
  return fuera;
}

// ─── [D9] (R-I8) ───

/**
 * Mal clasificados conocidos ([D9] de 07j), por códigos: cuando una decisión resuelve al GML de (`genero`, `mundo_lamina`, `linea`) y existe el GML
 * activo de (`genero`, `mundo_gml`, `linea`), ese otro va como `mal_clasificado` de la lámina, premarcado. Hoy un solo caso (QG-bis): «Pijama es RI».
 * Es una lista y no la regla general «misma línea en otro mundo», que marcaría GML legítimos (una línea existe en varios mundos).
 */
export const MAL_CLASIFICADOS_D9: readonly { genero: string; linea: string; mundo_lamina: string; mundo_gml: string }[] = [{ genero: "M", linea: "PIJAMAS", mundo_lamina: "RI", mundo_gml: "URBANO" }];

/** El GML mal clasificado [D9] que acompaña al GML `gmlId` de la decisión, o `null`. */
export function malClasificadoD9(
  gmlId: string,
  m: { generos: readonly GeneroResolver[]; mundos: readonly MundoResolver[]; gml: readonly GmlResolver[] },
  lista: readonly { genero: string; linea: string; mundo_lamina: string; mundo_gml: string }[] = MAL_CLASIFICADOS_D9
): string | null {
  const g = m.gml.find((x) => x.gml_id === gmlId);
  if (!g) return null;
  const genero = m.generos.find((x) => x.id === g.genero_id);
  const mundo = m.mundos.find((x) => x.id === g.mundo_id);
  if (!genero || !mundo) return null;
  const linea = claveTexto(g.linea.codigo || g.linea.nombre);
  const lineaN = claveTexto(g.linea.nombre);
  for (const c of lista) {
    if (claveTexto(genero.codigo) !== claveTexto(c.genero) || claveTexto(mundo.codigo) !== claveTexto(c.mundo_lamina)) continue;
    if (linea !== claveTexto(c.linea) && lineaN !== claveTexto(c.linea)) continue;
    const otroMundo = m.mundos.find((x) => claveTexto(x.codigo) === claveTexto(c.mundo_gml));
    if (!otroMundo) continue;
    const otro = m.gml.find(
      (x) => x.activo && x.gml_id !== gmlId && x.genero_id === g.genero_id && x.mundo_id === otroMundo.id && (claveTexto(x.linea.nombre) === lineaN || claveTexto(x.linea.codigo) === linea)
    );
    if (otro) return otro.gml_id;
  }
  return null;
}

// ─── Reparto de las tiendas no ajustadas (R-I3) ───

export type MetodoReparto = "claudio" | "venta_12_meses" | "partes_iguales";
export type AvisoReparto = "ajustes_exceden_total" | "repartidas_en_cero" | "reparto_sin_claudio" | "cierre_menor_que_vendido" | "ajuste_menor_que_vendido";

/**
 * Reparte lo aprobado de un año entre las tiendas no ajustadas (R-I3), puro y determinista (tiendas en el orden dado, el de código). `A` = ajustes
 * del prototipo sobre `tiendas`, `N` = tiendas sin ajuste, `R = total − Σ A`:
 * - `N` vacío → el vector es `A` (con `R < 0`, `ajustes_exceden_total`).
 * - `R < 0` → las de `N` llevan su Claudio sin escalar, con `ajustes_exceden_total` (E2 escala todo al aprobado al escribir).
 * - `R = 0` (sin piso) → las de `N` en 0, con `repartidas_en_cero`.
 * - Si no, `repartirEntero(R, pesos)` con pesos = Claudio; sin Claudio, la venta de 12 meses; sin venta, partes iguales (con `reparto_sin_claudio`).
 * Con `piso` (el cierre, real al corte de cada tienda): cada tienda de `N` parte de su vendido y se reparte `R' = R − Σ piso` con pesos
 * `max(C − piso, 0)`; si `R' < 0`, cada una queda en su vendido (`cierre_menor_que_vendido`). Una ajustada bajo su vendido conserva el ajuste
 * (`ajuste_menor_que_vendido`). Las ajustadas quedan siempre exactas; todo entero ≥ 0.
 */
export function repartoImportado(a: {
  tiendas: readonly string[];
  ajustes: Readonly<Record<string, number>>;
  total: number;
  claudio: ReadonlyMap<string, number>;
  venta12?: ReadonlyMap<string, number>;
  piso?: ReadonlyMap<string, number>;
}): { vector: Record<string, number>; ajustadas: string[]; repartidas: string[]; metodo: MetodoReparto | null; avisos: AvisoReparto[] } {
  const avisos = new Set<AvisoReparto>();
  const vector: Record<string, number> = {};
  const ajustadas = a.tiendas.filter((t) => Object.prototype.hasOwnProperty.call(a.ajustes, t));
  const N = a.tiendas.filter((t) => !Object.prototype.hasOwnProperty.call(a.ajustes, t));
  for (const t of ajustadas) {
    vector[t] = Math.max(0, Math.round(a.ajustes[t]));
    if (a.piso && vector[t] < Math.round(a.piso.get(t) ?? 0)) avisos.add("ajuste_menor_que_vendido");
  }
  const sumaA = ajustadas.reduce((s, t) => s + vector[t], 0);
  const R = Math.round(a.total) - sumaA;
  const C = (t: string) => Math.max(0, a.claudio.get(t) ?? 0);
  const f = (t: string) => Math.max(0, Math.round(a.piso?.get(t) ?? 0));
  const fin = (metodo: MetodoReparto | null) => ({ vector, ajustadas, repartidas: N, metodo, avisos: [...avisos].sort() });
  if (N.length === 0) {
    if (R < 0) avisos.add("ajustes_exceden_total");
    return fin(null);
  }
  if (R < 0) {
    avisos.add("ajustes_exceden_total");
    for (const t of N) vector[t] = Math.max(Math.round(C(t)), a.piso ? f(t) : 0);
    return fin("claudio");
  }
  const pisoN = a.piso ? N.reduce((s, t) => s + f(t), 0) : 0;
  const Rp = R - pisoN;
  if (a.piso && Rp < 0) {
    avisos.add("cierre_menor_que_vendido");
    for (const t of N) vector[t] = f(t);
    return fin(null);
  }
  if (!a.piso && R === 0) {
    avisos.add("repartidas_en_cero");
    for (const t of N) vector[t] = 0;
    return fin(null);
  }
  const opciones: { pesos: number[]; metodo: MetodoReparto }[] = [];
  if (a.piso) opciones.push({ pesos: N.map((t) => Math.max(0, C(t) - f(t))), metodo: "claudio" });
  opciones.push({ pesos: N.map((t) => C(t)), metodo: "claudio" });
  if (a.venta12) opciones.push({ pesos: N.map((t) => Math.max(0, a.venta12?.get(t) ?? 0)), metodo: "venta_12_meses" });
  const elegida = opciones.find((o) => o.pesos.some((p) => p > 0)) ?? { pesos: N.map(() => 1), metodo: "partes_iguales" as const };
  if (elegida.metodo !== "claudio") avisos.add("reparto_sin_claudio");
  const partes = repartirEntero(Rp, elegida.pesos) ?? N.map(() => 0);
  N.forEach((t, i) => {
    vector[t] = (a.piso ? f(t) : 0) + partes[i];
  });
  return fin(elegida.metodo);
}

/**
 * Clasifica los códigos de tienda de un documento (R-I3), en este orden: (1) la apertura de `Y+1`, antes que nada; (2) una tienda del bloque;
 * (3) una tienda tipo Tienda fuera del bloque (cerrada) → se ignora con `ajuste_tienda_fuera`; (4) cualquier otro código → `tienda_desconocida`.
 */
export function clasificarCodigos(
  ajustes: Readonly<Record<string, number>>,
  t: { porCodigo: ReadonlyMap<string, string>; bloque: ReadonlySet<string>; aperturas: ReadonlySet<string> }
): { enBloque: Record<string, number>; aperturas: Record<string, number>; fuera: string[]; desconocidas: string[] } {
  const r = { enBloque: {} as Record<string, number>, aperturas: {} as Record<string, number>, fuera: [] as string[], desconocidas: [] as string[] };
  for (const [codigo, u] of Object.entries(ajustes)) {
    const id = t.porCodigo.get(codigo.trim().toUpperCase());
    if (id === undefined) r.desconocidas.push(codigo);
    else if (t.aperturas.has(id)) r.aperturas[id] = u;
    else if (t.bloque.has(id)) r.enBloque[id] = u;
    else r.fuera.push(codigo);
  }
  return r;
}
