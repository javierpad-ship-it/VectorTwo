import { repartirEntero } from "@/lib/proyeccion/reparto";
import { esImportada, fotoAprobacion } from "./decisiones";
import { decisionPrototipo, type DecisionPrototipo, type DocumentoDecision } from "./esquemas";
import { destinoPropio, grupoPantallaDe, laminasReutilizables, notaImportacion, titulosActivos, versionesPorLamina, type LaminaCatalogo } from "./laminas";
import { aObjeto, mixPorGml, mixPrototipo, type VentaTrienal } from "./mix";
import type { CodigoAvisoImportacion, FotoDecision, Fuente, MetodoRepartoApi, MotivoHuerfana } from "./tipos-api";

export type { DecisionPrototipo, DocumentoDecision };
export { esImportada };

/**
 * Importación SOLO de decisiones del prototipo (ficha E1c «Láminas desde Vector2», §5.2). Puro, sin base ni reloj: lo usan el navegador (rechazo del
 * `datos.json` y año del archivo) y el servidor (resolución por género, mundo y título, [D9] y reparto de las tiendas no ajustadas).
 *
 * - `claveTexto` (R-I1): NFD sin diacríticos, Ñ → N, mayúsculas, todo lo que no es letra o dígito pasa a espacio, espacios colapsados.
 * - `anioDeClaves` (R-I10): el año sale de las claves del formato (`d{aa}`/`c{aa}` y `d{aa+1}`/`p{aa+1}`), sin años fijos en el código.
 * - `resolverDecision` (R-I1): el GML de una decisión por (gen, mundo, título), nunca por el id del prototipo.
 * - `MAL_CLASIFICADOS_D9` y `malClasificadoD9` (R-I8): la lista explícita de mal clasificados (hoy un caso: pijamas de Mujer, RI ← URBANO).
 * - `repartoImportado` (R-I3): las tiendas no ajustadas se reparten con el Claudio de Vector2, escaladas para cuadrar con lo aprobado.
 * - `normalizarArchivoDecisiones` (§3.2): el archivo único `{ id: documento }` (o un documento suelto) → documentos para el cuerpo del importador.
 * - `validarDocumento` y `planImportacion` (R-I2, R-I4, R-I6, R-I8): tipo, autor y fecha; lámina destino, promociones, [D9] e idempotencia.
 * - `valoresImportados`, `mixImportado`, `eqmixImportado`, `fotoDeDecisionImportada` y `notaDecisionImportada` (R-I3 a R-I7): lo que se registra.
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
  for (const [k, v] of Object.entries(doc)) {
    const m = /^d(\d{2})$/.exec(k);
    // El `d{aa+1}` del año siguiente trae `tiendas` y `benavides`: su año de cierre es `aa+1 − 1`.
    if (m) anios.add(esObjeto(v) && ("tiendas" in v || "benavides" in v) ? Number(m[1]) - 1 : Number(m[1]));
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
  return [...anios].sort((a, b) => a - b);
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
 * El género de una decisión (R-I1.1): `HOMBRE` → `H`, `MUJER` → `M`, `INFANTIL` → el subgénero del primer segmento del mundo; si `gen` ya es un
 * subgénero (u otro género), se busca por código o nombre. `OTROS` → `genero_fuera_de_mesa`.
 */
export function generoDeDecision(
  doc: { gen?: string | null; mundo?: string | null },
  generos: readonly GeneroResolver[]
): { genero: GeneroResolver } | { motivo: "genero_desconocido" | "genero_fuera_de_mesa" } {
  if (!doc.gen) return { motivo: "genero_desconocido" };
  const gen = claveTexto(doc.gen);
  if (gen === "OTROS") return { motivo: "genero_fuera_de_mesa" };
  const segs = SEGMENTOS(doc.mundo ?? "");
  let genero: GeneroResolver | undefined;
  if (gen === "HOMBRE") genero = generos.find((g) => g.codigo.toUpperCase() === "H");
  else if (gen === "MUJER") genero = generos.find((g) => g.codigo.toUpperCase() === "M");
  else if (gen === "INFANTIL") genero = segs.length >= 2 ? buscar(generos, segs[0]) : undefined;
  else genero = buscar(generos, doc.gen);
  if (!genero) return { motivo: "genero_desconocido" };
  const grupo = grupoPantallaDe(genero.codigo);
  if (grupo === null) return { motivo: claveTexto(genero.codigo) === "OTROS" ? "genero_fuera_de_mesa" : "genero_desconocido" };
  return { genero };
}

/**
 * El GML de una decisión (R-I1): género (`HOMBRE` → `H`, `MUJER` → `M`, `INFANTIL` → subgénero del primer segmento del mundo o del propio `gen`),
 * mundo (último segmento; con «+» → `mundo_compuesto` sin candidatos) y línea por `claveTexto` del título contra nombre o código de la línea; si no
 * hay exacta, se prueba quitando una «S» o «ES» final (resolución `plural`, la pantalla la marca «verificar»).
 */
export function resolverDecision(
  doc: { gen?: string | null; mundo?: string | null; titulo?: string | null },
  m: { generos: readonly GeneroResolver[]; mundos: readonly MundoResolver[]; gml: readonly GmlResolver[] }
): Resolucion {
  if (!doc.gen || !doc.mundo || !doc.titulo || !claveTexto(doc.titulo)) return huerfana("sin_titulo");
  const g0 = generoDeDecision(doc, m.generos);
  if ("motivo" in g0) return huerfana(g0.motivo);
  const genero = g0.genero;
  const segs = SEGMENTOS(doc.mundo);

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

export type MetodoReparto = MetodoRepartoApi;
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

// ─── Archivo de decisiones en el navegador (§3.2): documentos tal cual, con el id de su clave o del nombre del archivo ───

/** Id de una decisión suelta = nombre del archivo sin «.json» (I1: los documentos no traen id). */
export function idDeArchivo(nombreArchivo: string): string {
  const base = nombreArchivo.split(/[\\/]/).pop() ?? nombreArchivo;
  return base.replace(/\.json$/i, "");
}

const CLAVES_DOCUMENTO = ["gen", "mundo", "titulo", "tiendas", "mix", "eqmix", "nota", "por", "at", "ajustado_por", "ajustado_at", "nota_split"] as const;
const esClaveDocumento = (k: string): boolean => (CLAVES_DOCUMENTO as readonly string[]).includes(k) || /^d\d{2}$/.test(k);
/** ¿Tiene forma de documento de decisión? (alguna de sus claves en la raíz). */
const pareceDecision = (o: Record<string, unknown>): boolean => Object.keys(o).some((k) => esClaveDocumento(k) && o[k] !== undefined && o[k] !== null);

/** Primer problema de zod en castellano, con el camino. */
function primerProblema(issues: readonly { path: readonly PropertyKey[]; message: string }[]): string {
  const p = issues[0];
  if (!p) return "Datos inválidos.";
  return `${p.path.length ? `${p.path.map(String).join(".")}: ` : ""}${p.message}`;
}

/** Una decisión leída en el navegador: el `documento` es lo que se manda al servidor; `decision`, lo que el servidor leerá (año, totales, ajustes). */
export type DecisionLeida = { documento: DocumentoDecision; decision: DecisionPrototipo };

function leerDocumento(id: string, etiqueta: string, json: unknown, idInvalido: string): DecisionLeida | { error: string } {
  if (!esObjeto(json)) return { error: `${etiqueta}: no es un documento de decisión.` };
  const d: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(json)) {
    if (!esClaveDocumento(k) || v === null || v === undefined) continue;
    if (k === "tiendas") {
      if (!esObjeto(v)) continue;
      const t: Record<string, unknown> = {};
      for (const [tk, tv] of Object.entries(v)) if (esObjeto(tv)) t[tk] = tv;
      d.tiendas = t;
      continue;
    }
    d[k] = v;
  }
  const r = decisionPrototipo.safeParse(d);
  if (!r.success) {
    if (r.error.issues.some((x) => x.path[0] === "id")) return { error: `${etiqueta}: ${idInvalido}.` };
    return { error: `${etiqueta}: ${primerProblema(r.error.issues)}` };
  }
  return { documento: d as DocumentoDecision, decision: r.data };
}

/**
 * Un archivo de decisiones → sus decisiones (§3.2). Dos formas: el archivo único `{ id_de_lamina: documento }` (la forma real) o un documento
 * suelto (id = nombre del archivo). El `datos.json` del prototipo se rechaza con el mensaje de §3.2. En el archivo único, cada entrada objeto tiene
 * que parecer una decisión; las que no son objeto (p. ej. `"version": 2`) se ignoran con una nota en su fila. `etiqueta` dice de dónde salió cada
 * una («archivo.json › id»). Las claves de año se leen por patrón (`decisionPrototipo`).
 */
export function normalizarArchivoDecisiones(nombreArchivo: string, json: unknown): { etiqueta: string; resultado: DecisionLeida | { error: string } }[] {
  if (esDatosJson(json)) return [{ etiqueta: nombreArchivo, resultado: { error: `${nombreArchivo}: ${MENSAJE_DATOS_JSON}` } }];
  if (esObjeto(json) && !pareceDecision(json)) {
    const entradas = Object.entries(json);
    if (entradas.some(([, v]) => esObjeto(v) && pareceDecision(v))) {
      return entradas.map(([clave, doc]) => {
        const etiqueta = `${nombreArchivo} › ${clave}`;
        if (!esObjeto(doc)) return { etiqueta, resultado: { error: `${etiqueta}: no es un documento de decisión (se ignora).` } };
        if (!pareceDecision(doc)) return { etiqueta, resultado: { error: `${etiqueta}: no parece un documento de decisión (no trae ninguna de sus claves).` } };
        return { etiqueta, resultado: leerDocumento(clave, etiqueta, doc, "la clave no es un identificador de lámina válido") };
      });
    }
  }
  return [{ etiqueta: nombreArchivo, resultado: leerDocumento(idDeArchivo(nombreArchivo), nombreArchivo, json, "el nombre del archivo no es un identificador de lámina válido") }];
}

/** Año de las decisiones ya leídas (R-I10): `2000 + aa`; sin claves → `sin_anio`; de años distintos → `anios_distintos`. */
export function anioDeDecisiones(ds: readonly { aa: number | null }[]): { anio: number } | { error: "sin_anio" | "anios_distintos"; mensaje: string } {
  const vistos = new Set(ds.map((d) => d.aa).filter((x): x is number => x !== null));
  if (vistos.size === 0) return { error: "sin_anio", mensaje: MENSAJE_SIN_ANIO };
  if (vistos.size > 1) return { error: "anios_distintos", mensaje: MENSAJE_ANIOS_DISTINTOS };
  return { anio: 2000 + [...vistos][0] };
}

/** Identificadores del prototipo (`por ∪ ajustado_por`) con cuántas decisiones firmó cada uno, ordenados. */
export function usuariosDelArchivo(ds: readonly Pick<DecisionPrototipo, "por" | "ajustado_por">[]): { por: string; decisiones: number }[] {
  const n = new Map<string, number>();
  for (const d of ds) for (const p of new Set([d.por, d.ajustado_por].filter((x): x is string => typeof x === "string" && x.trim() !== ""))) n.set(p, (n.get(p) ?? 0) + 1);
  return [...n].map(([por, decisiones]) => ({ por, decisiones })).sort((a, b) => a.por.localeCompare(b.por, "es"));
}

/** Texto canónico (claves ordenadas) de un valor JSON: entra en las huellas. */
export function canonico(v: unknown): string {
  const ordenar = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(ordenar);
    if (esObjeto(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenar(x[k])]));
    return x;
  };
  return JSON.stringify(ordenar(v));
}

// ─── Plan del importador (R-I1, R-I2, R-I6, R-I8), puro ───

/** El árbol para resolver: géneros, mundos y GML (con su línea). */
export type ArbolResolver = { generos: readonly GeneroResolver[]; mundos: readonly MundoResolver[]; gml: readonly GmlResolver[] };

/** El árbol de la base (`cargarEstadoArbol`) → lo que necesita la resolución. Estructural: no depende de la consulta. */
export function arbolResolver(a: {
  generos: readonly { id: string; codigo: string; nombre: string }[];
  mundos: readonly { id: string; codigo: string; nombre: string; activo: boolean }[];
  lineas: readonly { id: string; codigo: string; nombre: string }[];
  nodos: readonly { id: string; genero_id: string; mundo_id: string; linea_id: string; activo: boolean }[];
}): ArbolResolver {
  const mundos = new Map(a.mundos.map((m) => [m.id, m]));
  const lineas = new Map(a.lineas.map((l) => [l.id, l]));
  return {
    generos: a.generos.map((g) => ({ id: g.id, codigo: g.codigo, nombre: g.nombre })),
    mundos: a.mundos.map((m) => ({ id: m.id, codigo: m.codigo, nombre: m.nombre, activo: m.activo })),
    gml: a.nodos.map((n) => {
      const mu = mundos.get(n.mundo_id);
      const li = lineas.get(n.linea_id);
      return {
        gml_id: n.id,
        genero_id: n.genero_id,
        mundo_id: n.mundo_id,
        linea: { codigo: li?.codigo ?? "", nombre: li?.nombre ?? "" },
        nombre: `${mu?.nombre || mu?.codigo || ""} · ${li?.nombre ?? ""}`,
        activo: n.activo,
      };
    }),
  };
}

/** Las tiendas para leer los códigos del prototipo (R-I3): `cierre` = `Tc`, `siguiente` = `Ts` y `aperturas`, cada lista en orden de código. */
export type TiendasImportar = {
  /** Código (mayúsculas) → id, de las tiendas tipo Tienda del maestro (activas o cerradas). */
  porCodigo: ReadonlyMap<string, string>;
  cierre: readonly string[];
  siguiente: readonly string[];
  aperturas: readonly string[];
};

/** Avisos de una decisión en la vista previa (§3.3); `mal_clasificado_no_movible`: el [D9] no se puede mover (va desmarcado). */
export type AvisoImportacion = CodigoAvisoImportacion;

/** Un movimiento de GML para `moverGml` (misma forma que `MovimientoGml`). */
export type MovimientoPlan = { gml_id: string; vinculo_id: string | null; desde: string | null; hacia: string; rol: "propio" | "mal_clasificado"; destino_gml_id: string | null };

export type DecisionPlan = {
  doc: DecisionPrototipo;
  tipo: "aprobacion" | "ajustes";
  gml_id: string;
  resolucion: "exacta" | "plural" | "asignada";
  /** [D9] o asignado: el mal clasificado que la vista previa muestra, con si va marcado (incluido). */
  mal_vista: { gml_id: string; premarcado: boolean } | null;
  /** Composición de la lámina tras importar (ordenada): el GML de la decisión y sus mal clasificados incluidos. */
  gml_ids: string[];
  lamina_id: string;
  /** Se crea (o se completa una vacía) o se promueve desde una «Otras». */
  lamina_nueva: boolean;
  /** Identificador del prototipo de quien firma: `por` (aprobación) o `ajustado_por` (ajustes). */
  autor: string;
  fecha_origen: string;
  /** Ajustes del prototipo por id de tienda: los del bloque de cada año y los de las aperturas de `Y+1`. */
  ajustes: { cierre: Record<string, number>; siguiente: Record<string, number>; aperturas: Record<string, number> };
  /** Fijadas por id de agrupación, a 0,1. */
  mix: Record<string, number>;
  avisos: AvisoImportacion[];
};

export type HuerfanaPlan = { id: string; gen: string | null; mundo: string | null; titulo: string | null; motivo: MotivoHuerfana; candidatos: { gml_id: string; nombre: string }[] };

export type PlanImportacion = {
  decisiones: DecisionPlan[];
  ya_importadas: string[];
  con_versiones_posteriores: string[];
  huerfanas: HuerfanaPlan[];
  /** Láminas propias que se crean y vacías que se completan (con la nota de importación). */
  crear: { id: string; genero_id: string; mundo_id: string; titulo: string; nota: string }[];
  reutilizar: { lamina_id: string; nota: string }[];
  movimientos: MovimientoPlan[];
  vaciables: string[];
  /** Un mal clasificado asignado que no se puede mover → `409 destino_invalido`. */
  destino_invalido: { decision_id: string; gml_id: string; nombre: string } | null;
  /** Una asignación que no cuadra con el archivo o el árbol → `400 asignacion_invalida`. */
  asignacion_invalida: string | null;
};

const porIdDoc = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const sumaValores = (o: Readonly<Record<string, number>>): number => Object.values(o).reduce((s, x) => s + x, 0);


type Validada = {
  tipo: "aprobacion" | "ajustes";
  autor: string;
  fecha_origen: string;
  ajustes: DecisionPlan["ajustes"];
  mix: Record<string, number>;
  avisos: AvisoImportacion[];
};

/** Tipo, autor, fecha, tiendas y fijadas de un documento (R-I3, R-I4): un problema lo deja huérfano con su motivo. */
export function validarDocumento(
  d: DecisionPrototipo,
  tiendas: TiendasImportar,
  agrupaciones: readonly { id: string; codigo: string; nombre: string }[]
): Validada | { motivo: MotivoHuerfana } {
  const tipo = d.cierre && d.siguiente ? "aprobacion" : "ajustes";
  if (d.siguiente && d.siguiente.valor !== d.siguiente.tiendas + d.siguiente.benavides) return { motivo: "decision_invalida" };
  const autor = (tipo === "aprobacion" ? d.por : (d.ajustado_por ?? d.por))?.trim() ?? "";
  if (autor === "") return { motivo: "sin_autor" };
  const fecha = tipo === "aprobacion" ? d.at : (d.ajustado_at ?? d.at);
  if (!fecha) return { motivo: "decision_invalida" };
  const c = clasificarCodigos(d.ajustes.cierre, { porCodigo: tiendas.porCodigo, bloque: new Set(tiendas.cierre), aperturas: new Set() });
  const s = clasificarCodigos(d.ajustes.siguiente, { porCodigo: tiendas.porCodigo, bloque: new Set(tiendas.siguiente), aperturas: new Set(tiendas.aperturas) });
  if (c.desconocidas.length + s.desconocidas.length > 0) return { motivo: "tienda_desconocida" };
  if (d.siguiente && d.siguiente.benavides > 0 && tiendas.aperturas.length === 0) return { motivo: "decision_invalida" };
  const mix: Record<string, number> = {};
  for (const [nombre, v] of Object.entries(d.mix)) {
    const am = buscar(agrupaciones, nombre);
    if (!am) return { motivo: "agrupacion_desconocida" };
    mix[am.id] = Math.round(v * 10) / 10;
  }
  const ajustes = { cierre: c.enBloque, siguiente: s.enBloque, aperturas: s.aperturas };
  if (tipo === "ajustes" && Object.keys(c.enBloque).length + Object.keys(s.enBloque).length + Object.keys(s.aperturas).length + Object.keys(mix).length + Object.keys(d.eqmix).length === 0)
    return { motivo: "decision_invalida" };
  const avisos = new Set<AvisoImportacion>();
  if (c.fuera.length + s.fuera.length > 0) avisos.add("ajuste_tienda_fuera");
  if (d.cierre?.fuente === "luis" || d.siguiente?.fuente === "luis") avisos.add("fuente_luis");
  if (sumaValores(d.mix) > 100) avisos.add("mix_normalizado");
  if (Object.keys(d.eqmix).length > 0 && Math.abs(sumaValores(d.eqmix) - 100) > 0.05) avisos.add("eqmix_por_definir");
  if (tipo === "aprobacion" && d.at && d.ajustado_at && Date.parse(d.ajustado_at) > Date.parse(d.at)) avisos.add("ajustada_despues");
  return { tipo, autor, fecha_origen: fecha, ajustes, mix, avisos: [...avisos].sort() };
}

const MENSAJE_ASIGNACION_COMPUESTA = (id: string) => `«${id}» es de una lámina del prototipo ya dividida (mundo con «+»): no se asigna a un GML.`;

/**
 * Plan del importador, puro y determinista (decisiones en orden de id). Resuelve cada decisión (R-I1, o la asignación del admin), descarta las
 * duplicadas y las inválidas, y busca su lámina destino (R-I2): la propia de su GML; si está en una «Otras» sin versiones en `Y`, se promueve
 * con `destinoPropio` (mismo id que le daría el catálogo); sin lámina, una propia nueva. Una lámina con versiones en `Y` no recibe nada: «ya
 * importada» si alguna cumple «importada», si no «con versiones posteriores» (R-I6). El mal clasificado [D9] (o asignado) se mueve desde una
 * «Otras» sin versiones en `Y` o desde una propia sin versiones (R-I8); si no se puede, el [D9] va desmarcado con `mal_clasificado_no_movible` y
 * uno asignado da `destino_invalido`.
 */
export function planImportacion(a: {
  anio: number;
  decisiones: readonly DecisionPrototipo[];
  asignaciones: readonly { decision_id: string; gmls: readonly { gml_id: string; rol: "propio" | "mal_clasificado" }[] | null }[];
  arbol: ArbolResolver;
  laminas: readonly LaminaCatalogo[];
  /** Vínculos ACTIVOS. */
  vinculos: readonly { id: string; lamina_id: string; gml_id: string }[];
  decisionesBase: readonly { lamina_id: string; anio: number; version: number; tipo: string; origen: string; fecha_origen: string | null }[];
  tiendas: TiendasImportar;
  agrupaciones: readonly { id: string; codigo: string; nombre: string }[];
}): PlanImportacion {
  const plan: PlanImportacion = { decisiones: [], ya_importadas: [], con_versiones_posteriores: [], huerfanas: [], crear: [], reutilizar: [], movimientos: [], vaciables: [], destino_invalido: null, asignacion_invalida: null };
  const invalida = (m: string): PlanImportacion => ({ ...plan, asignacion_invalida: m });
  const huerfana = (d: DecisionPrototipo, motivo: MotivoHuerfana, candidatos: { gml_id: string; nombre: string }[] = []) =>
    plan.huerfanas.push({ id: d.id, gen: d.gen, mundo: d.mundo, titulo: d.titulo, motivo, candidatos });
  const gmlDe = new Map(a.arbol.gml.map((g) => [g.gml_id, g]));
  const mundoDe = new Map(a.arbol.mundos.map((m) => [m.id, m]));
  const codigoGenero = new Map(a.arbol.generos.map((g) => [g.id, g.codigo]));
  const asig = new Map(a.asignaciones.map((x) => [x.decision_id, x.gmls]));
  const ids = new Set(a.decisiones.map((d) => d.id));
  for (const x of a.asignaciones) if (!ids.has(x.decision_id)) return invalida(`La asignación de «${x.decision_id}» no corresponde a ninguna decisión del archivo.`);

  // 1. Resolución (R-I1) o asignación del admin.
  type Resuelta = { d: DecisionPrototipo; g: string; resolucion: DecisionPlan["resolucion"]; mal: { gml_id: string; explicito: boolean }[]; d9: string | null };
  const resueltas: Resuelta[] = [];
  for (const d of [...a.decisiones].sort(porIdDoc)) {
    const x = asig.get(d.id);
    if (x === null) {
      huerfana(d, "no_importar");
      continue;
    }
    if (x !== undefined) {
      if (d.mundo?.includes("+")) return invalida(MENSAJE_ASIGNACION_COMPUESTA(d.id));
      const propio = x.find((y) => y.rol === "propio");
      const gp = propio ? gmlDe.get(propio.gml_id) : undefined;
      if (!propio || !gp || !gp.activo) return invalida(`El GML asignado a «${d.id}» no existe o está inactivo en el árbol.`);
      // El género de la decisión tiene que resolverse a uno de la mesa (H, M o un subgénero infantil): con «OTROS» o un género desconocido no se
      // asigna nada, y cada GML asignado es de ESE género y de un grupo de pantalla (R41, R-C7, §6.3: ningún GML ajeno al género de la decisión).
      const gen = generoDeDecision(d, a.arbol.generos);
      if (!("genero" in gen))
        return invalida(
          gen.motivo === "genero_fuera_de_mesa"
            ? `«${d.id}» es de un género que no va en la mesa (Otros): no se le asigna un GML.`
            : `No se reconoce el género de «${d.id}»: no se le asigna un GML.`
        );
      for (const y of x) {
        const gy = gmlDe.get(y.gml_id);
        if (!gy || !gy.activo) return invalida(`Un GML asignado a «${d.id}» no existe o está inactivo en el árbol.`);
        if (gy.genero_id !== gp.genero_id || gy.genero_id !== gen.genero.id || grupoPantallaDe(codigoGenero.get(gy.genero_id) ?? "") === null)
          return invalida(`Un GML asignado a «${d.id}» es de otro género que la decisión.`);
      }
      resueltas.push({ d, g: propio.gml_id, resolucion: "asignada", mal: x.filter((y) => y.rol === "mal_clasificado").map((y) => ({ gml_id: y.gml_id, explicito: true })), d9: malClasificadoD9(propio.gml_id, a.arbol) });
      continue;
    }
    const r = resolverDecision(d, a.arbol);
    if (r.tipo === "huerfana") {
      huerfana(d, r.motivo, r.candidatos);
      continue;
    }
    const m = malClasificadoD9(r.gml_id, a.arbol);
    resueltas.push({ d, g: r.gml_id, resolucion: r.resolucion, mal: m ? [{ gml_id: m, explicito: false }] : [], d9: m });
  }

  // 2. Dos decisiones al mismo GML (R-I1.5) y documentos que no se pueden importar.
  const dup = duplicadas(resueltas.map((x) => ({ id: x.d.id, gml_id: x.g, fecha: x.d.at ?? x.d.ajustado_at })));
  const validas: (Resuelta & { v: Validada })[] = [];
  for (const x of resueltas) {
    if (dup.has(x.d.id)) {
      huerfana(x.d, "duplicada");
      continue;
    }
    const v = validarDocumento(x.d, a.tiendas, a.agrupaciones);
    if ("motivo" in v) {
      huerfana(x.d, v.motivo);
      continue;
    }
    validas.push({ ...x, v });
  }

  // 3. Lámina destino (R-I2, R-I6) y mal clasificados (R-I8).
  const lamDe = new Map(a.laminas.map((l) => [l.id, l]));
  const activas = new Set(a.laminas.filter((l) => l.activo).map((l) => l.id));
  const vinc = new Map<string, { id: string; lamina_id: string }>();
  const gmlDeLamina = new Map<string, string[]>();
  for (const v of a.vinculos) {
    if (!activas.has(v.lamina_id)) continue;
    vinc.set(v.gml_id, { id: v.id, lamina_id: v.lamina_id });
    gmlDeLamina.set(v.lamina_id, [...(gmlDeLamina.get(v.lamina_id) ?? []), v.gml_id]);
  }
  const vers = versionesPorLamina(a.decisionesBase, a.anio);
  const importadaY = new Set(a.decisionesBase.filter((d) => d.anio === a.anio && esImportada(d)).map((d) => d.lamina_id));
  const reserva = { ocupados: new Set(a.laminas.map((l) => l.id)), titulos: titulosActivos(a.laminas), reutilizables: laminasReutilizables(a.laminas, new Set(gmlDeLamina.keys()), vers.conVersiones) };
  const propios = new Set(validas.map((x) => x.g));
  const usados = new Set<string>();
  const vaciables = new Set<string>();
  const nombreDe = (g: string) => gmlDe.get(g)?.nombre ?? g;

  for (const x of validas) {
    const { d, g } = x;
    const vg = vinc.get(g);
    let destino: { lamina_id: string; nueva: boolean; comp: string[] };
    const nuevaPropia = (): { lamina_id: string; nueva: boolean; comp: string[] } | null => {
      const n = gmlDe.get(g);
      const codigo = n ? codigoGenero.get(n.genero_id) : undefined;
      const mu = n ? mundoDe.get(n.mundo_id) : undefined;
      if (!n || !codigo || !mu) return null;
      const dp = destinoPropio({ genero_id: n.genero_id, mundo_id: n.mundo_id, mundo: { codigo: mu.codigo, nombre: mu.nombre }, linea: { nombre: n.linea.nombre } }, codigo, reserva);
      const nota = notaImportacion(d.titulo ?? d.id);
      if (dp.reutiliza) plan.reutilizar.push({ lamina_id: dp.lamina_id, nota });
      else plan.crear.push({ id: dp.lamina_id, genero_id: n.genero_id, mundo_id: n.mundo_id, titulo: dp.titulo, nota });
      return { lamina_id: dp.lamina_id, nueva: true, comp: [] };
    };
    if (vg) {
      const L = lamDe.get(vg.lamina_id);
      if (!L) continue;
      if (!L.es_otras) {
        if (vers.conVersionesY.has(L.id)) {
          (importadaY.has(L.id) ? plan.ya_importadas : plan.con_versiones_posteriores).push(d.id);
          continue;
        }
        const comp = gmlDeLamina.get(L.id) ?? [];
        // El [D9] de la decisión que YA está en la lámina (una importación anterior lo movió y se cortó antes de registrar) no la vuelve «de varios
        // GML» aunque venga desmarcado: no se puede desmarcar sin sacarlo, así que va con ella (aviso `mal_clasificado_en_lamina`).
        const otros = comp.filter((c) => c !== g && c !== x.d9 && !x.mal.some((m) => m.gml_id === c));
        if (otros.length > 0) {
          huerfana(d, "lamina_de_varios_gml");
          continue;
        }
        destino = { lamina_id: L.id, nueva: false, comp };
      } else {
        if (vers.conVersionesY.has(L.id)) {
          huerfana(d, "gml_en_lamina_con_decisiones");
          continue;
        }
        const n = nuevaPropia();
        if (!n) {
          huerfana(d, "gml_inactivo");
          continue;
        }
        destino = n;
        plan.movimientos.push({ gml_id: g, vinculo_id: vg.id, desde: L.id, hacia: n.lamina_id, rol: "propio", destino_gml_id: null });
        vaciables.add(L.id);
      }
    } else {
      const n = nuevaPropia();
      if (!n) {
        huerfana(d, "gml_inactivo");
        continue;
      }
      destino = n;
      plan.movimientos.push({ gml_id: g, vinculo_id: null, desde: null, hacia: n.lamina_id, rol: "propio", destino_gml_id: null });
    }

    const incluidos = [g];
    const avisos = new Set(x.v.avisos);
    let malVista: DecisionPlan["mal_vista"] = null;
    for (const m of x.mal) {
      if (destino.comp.includes(m.gml_id)) {
        incluidos.push(m.gml_id);
        malVista ??= { gml_id: m.gml_id, premarcado: true };
        continue;
      }
      const vm = vinc.get(m.gml_id);
      const Lm = vm ? lamDe.get(vm.lamina_id) : undefined;
      const movible =
        !propios.has(m.gml_id) &&
        !usados.has(m.gml_id) &&
        (!vm || (Lm !== undefined && (Lm.es_otras ? !vers.conVersionesY.has(Lm.id) : !vers.conVersiones.has(Lm.id))));
      if (!movible) {
        if (m.explicito) plan.destino_invalido ??= { decision_id: d.id, gml_id: m.gml_id, nombre: nombreDe(m.gml_id) };
        else {
          malVista = { gml_id: m.gml_id, premarcado: false };
          avisos.add("mal_clasificado_no_movible");
        }
        continue;
      }
      plan.movimientos.push({ gml_id: m.gml_id, vinculo_id: vm?.id ?? null, desde: vm?.lamina_id ?? null, hacia: destino.lamina_id, rol: "mal_clasificado", destino_gml_id: g });
      if (vm) vaciables.add(vm.lamina_id);
      incluidos.push(m.gml_id);
      malVista ??= { gml_id: m.gml_id, premarcado: true };
    }
    if (x.d9 && destino.comp.includes(x.d9) && !incluidos.includes(x.d9)) {
      incluidos.push(x.d9);
      malVista ??= { gml_id: x.d9, premarcado: true };
      avisos.add("mal_clasificado_en_lamina");
    }
    // Asignación sin el [D9] (el admin lo desmarcó): la vista lo muestra desmarcado para poder volver a marcarlo (R61).
    if (malVista === null && x.d9 && x.resolucion === "asignada" && !incluidos.includes(x.d9)) malVista = { gml_id: x.d9, premarcado: false };
    for (const i of incluidos) usados.add(i);
    plan.decisiones.push({
      doc: d,
      tipo: x.v.tipo,
      gml_id: g,
      resolucion: x.resolucion,
      mal_vista: malVista,
      gml_ids: [...new Set(incluidos)].sort(),
      lamina_id: destino.lamina_id,
      lamina_nueva: destino.nueva,
      autor: x.v.autor,
      fecha_origen: x.v.fecha_origen,
      ajustes: x.v.ajustes,
      mix: x.v.mix,
      avisos: [...avisos].sort(),
    });
  }
  // Una lámina que recibe un GML no se vacía (solo las de origen que quedan sin GML).
  const destinos = new Set(plan.decisiones.map((x) => x.lamina_id));
  plan.vaciables = [...vaciables].filter((id) => !destinos.has(id)).sort();
  plan.huerfanas.sort(porIdDoc);
  return plan;
}

/** ¿Hay algo que escribir? (segunda pasada con el mismo archivo: no). */
export const planImportacionVacio = (p: PlanImportacion): boolean => p.decisiones.length === 0 && p.crear.length === 0 && p.movimientos.length === 0;

// ─── Valores de una decisión importada (R-I3, R-I4, R-I5, R-I7), puro ───

export type RepartoImportado = NonNullable<FotoDecision["reparto"]>;

/** Valores de la corrida vigente que usa el reparto (los de los GML de la lámina). */
type ValorReparto = { gml_id: string; tienda_id: string; real_corte: number | null; mismo_periodo_ant: number | null; historia: readonly (number | null)[]; cierre: number | null; siguiente: number | null };

export type ValoresImportados = {
  /** Lo que se guarda en `tiendas`: el vector completo (aprobación) o solo lo ajustado (ajustes). */
  tiendas: { cierre: Record<string, number>; siguiente: Record<string, number> };
  reparto: RepartoImportado | null;
  d_cierre: { fuente: Fuente; valor: number } | null;
  d_siguiente: { fuente: Fuente; tiendas: number; aperturas: number; valor: number } | null;
  /** Claudio de la corrida vigente en las tiendas actuales (sin aperturas). */
  claudio: { cierre: number; siguiente: number };
  ajustadas: { cierre: number; siguiente: number };
  repartidas: { cierre: number; siguiente: number };
  metodo: MetodoReparto | null;
  avisos: AvisoImportacion[];
};

/** Distancia que dispara `lejos_de_claudio`: lo aprobado se aleja más de un 50 % del Claudio de hoy. */
export const LEJOS_DE_CLAUDIO = 0.5;

/**
 * Valores de una decisión importada (R-I3, R-I4): en una aprobación, el vector completo con las tiendas no ajustadas repartidas con el Claudio de
 * la corrida vigente (`repartoImportado`: `Y+1` sobre `Ts` con `d{aa+1}.tiendas`; `Y` sobre `Tc` con `d{aa}.val` y el piso de lo vendido) y la
 * primera apertura = `benavides` (las demás, su ajuste o 0); en «solo ajustes», solo lo ajustado. Avisos de la vista previa: los del reparto,
 * `lejos_de_claudio` y `vector2_distinto` (fuente Vector2 con Vector2 de hoy distinto: se respeta lo aprobado).
 */
export function valoresImportados(a: { p: DecisionPlan; tiendas: TiendasImportar; valores: readonly ValorReparto[]; vector2: { cierre: number; siguiente: number } | null }): ValoresImportados {
  const g = new Set(a.p.gml_ids);
  const claudioC = new Map<string, number>();
  const claudioS = new Map<string, number>();
  const piso = new Map<string, number>();
  const venta12 = new Map<string, number>();
  for (const v of a.valores) {
    if (!g.has(v.gml_id)) continue;
    const t = v.tienda_id;
    claudioC.set(t, (claudioC.get(t) ?? 0) + Math.max(0, v.cierre ?? 0));
    claudioS.set(t, (claudioS.get(t) ?? 0) + Math.max(0, v.siguiente ?? 0));
    piso.set(t, (piso.get(t) ?? 0) + Math.max(0, v.real_corte ?? 0));
    venta12.set(t, (venta12.get(t) ?? 0) + Math.max(0, (v.real_corte ?? 0) + (v.historia[2] ?? 0) - (v.mismo_periodo_ant ?? 0)));
  }
  const sumaEn = (m: ReadonlyMap<string, number>, ts: readonly string[]) => Math.round(ts.reduce((s, t) => s + (m.get(t) ?? 0), 0));
  const claudio = { cierre: sumaEn(claudioC, a.tiendas.cierre), siguiente: sumaEn(claudioS, a.tiendas.siguiente) };
  const { doc, ajustes } = a.p;
  const avisos = new Set<AvisoImportacion>(a.p.avisos);
  const nAjustadas = { cierre: Object.keys(ajustes.cierre).length, siguiente: Object.keys(ajustes.siguiente).length + Object.keys(ajustes.aperturas).length };
  if (a.p.tipo === "ajustes" || !doc.cierre || !doc.siguiente) {
    return {
      tiendas: { cierre: { ...ajustes.cierre }, siguiente: { ...ajustes.siguiente, ...ajustes.aperturas } },
      reparto: null,
      d_cierre: null,
      d_siguiente: null,
      claudio,
      ajustadas: nAjustadas,
      repartidas: { cierre: 0, siguiente: 0 },
      metodo: null,
      avisos: [...avisos].sort(),
    };
  }
  const rs = repartoImportado({ tiendas: a.tiendas.siguiente, ajustes: ajustes.siguiente, total: doc.siguiente.tiendas, claudio: claudioS, venta12 });
  const rc = repartoImportado({ tiendas: a.tiendas.cierre, ajustes: ajustes.cierre, total: doc.cierre.valor, claudio: claudioC, venta12, piso });
  for (const x of [...rs.avisos, ...rc.avisos]) avisos.add(x);
  const siguiente: Record<string, number> = { ...rs.vector };
  a.tiendas.aperturas.forEach((t, i) => {
    siguiente[t] = i === 0 ? doc.siguiente?.benavides ?? 0 : Math.max(0, Math.round(ajustes.aperturas[t] ?? 0));
  });
  const lejos = (aprobado: number, hoy: number) => Math.abs(aprobado - hoy) > LEJOS_DE_CLAUDIO * hoy;
  if (lejos(doc.cierre.valor, claudio.cierre) || lejos(doc.siguiente.tiendas, claudio.siguiente)) avisos.add("lejos_de_claudio");
  if (a.vector2 && ((doc.cierre.fuente === "vector2" && doc.cierre.valor !== a.vector2.cierre) || (doc.siguiente.fuente === "vector2" && doc.siguiente.tiendas !== a.vector2.siguiente))) avisos.add("vector2_distinto");
  return {
    tiendas: { cierre: { ...rc.vector }, siguiente },
    reparto: { origen: "importado", ajustadas: { cierre: [...rc.ajustadas].sort(), siguiente: [...rs.ajustadas, ...a.tiendas.aperturas].sort() }, metodo: { cierre: rc.metodo, siguiente: rs.metodo } },
    d_cierre: { fuente: doc.cierre.fuente, valor: doc.cierre.valor },
    d_siguiente: { fuente: doc.siguiente.fuente, tiendas: doc.siguiente.tiendas, aperturas: doc.siguiente.benavides, valor: doc.siguiente.valor },
    claudio,
    ajustadas: nAjustadas,
    repartidas: { cierre: rc.repartidas.length, siguiente: rs.repartidas.length },
    metodo: rs.metodo ?? rc.metodo,
    avisos: [...avisos].sort(),
  };
}

/**
 * Mix de una aprobación importada (R-I5, B1/[D5]): `mixPrototipo` sobre la venta por agrupación de Vector2 de los GML de la lámina (todas las
 * agrupaciones activas, las que no venden en `[0, 0, 0]`); fijadas que suman más de 100 → normalizadas. Con varios GML y sin fijadas, `mix_por_gml`
 * con la base de cada GML ([D6]).
 */
export function mixImportado(a: {
  fijadas: Readonly<Record<string, number>>;
  agrupaciones: readonly string[];
  ventaPorGml: ReadonlyMap<string, ReadonlyMap<string, VentaTrienal>>;
  gmlIds: readonly string[];
}): { mix: Map<string, number>; normalizado: boolean; porGml: Map<string, Map<string, number>> | null } {
  const ag = new Map<string, VentaTrienal>(a.agrupaciones.map((am) => [am, [0, 0, 0] as const]));
  const porGml = new Map<string, ReadonlyMap<string, VentaTrienal>>();
  for (const g of a.gmlIds) {
    const v = a.ventaPorGml.get(g) ?? new Map<string, VentaTrienal>();
    porGml.set(g, v);
    for (const [am, x] of v) {
      if (!ag.has(am)) continue;
      const t = ag.get(am) ?? [0, 0, 0];
      ag.set(am, [t[0] + x[0], t[1] + x[1], t[2] + x[2]]);
    }
  }
  const mp = mixPrototipo(ag, a.fijadas);
  return { mix: mp.mix, normalizado: mp.normalizado, porGml: mixPorGml(porGml, a.agrupaciones, a.fijadas) };
}

/** Grupos de GMLE de un `eqmix` (R-I7): uno por clave, en el orden del documento; el que empieza por «RESTO» es `es_resto`. */
export function gruposDeEqmix(eqmix: Readonly<Record<string, number>>): { grupo: string; es_resto: boolean; orden: number }[] {
  return Object.keys(eqmix).map((grupo, i) => ({ grupo: grupo.trim().slice(0, 60), es_resto: claveTexto(grupo).startsWith("RESTO"), orden: i + 1 }));
}

/** `eqmix` por id de grupo y el efectivo de la foto (R-I7): las fijadas si suman 100 ± 0,05; si no, `null` (aviso `eqmix_por_definir`). */
export function eqmixImportado(eqmix: Readonly<Record<string, number>>, ids: ReadonlyMap<string, string>): { eqmix: Record<string, number>; efectivo: Map<string, number> | null } {
  const porId: Record<string, number> = {};
  for (const [grupo, v] of Object.entries(eqmix)) {
    const id = ids.get(grupo.trim().slice(0, 60).toLocaleUpperCase("es"));
    if (id) porId[id] = Math.round(v * 10) / 10;
  }
  const suma = sumaValores(porId);
  return { eqmix: porId, efectivo: Object.keys(porId).length > 0 && Math.abs(suma - 100) <= 0.05 ? new Map(Object.entries(porId)) : null };
}

/**
 * La foto de una aprobación importada (R-I4): `fotoAprobacion` (la misma de la mesa) con el vector completo como ajustes, y después `mix_efectivo`
 * de `mixPrototipo`, `mix_origen = 'prototipo'`, `mix_normalizado` y `reparto` (qué tiendas ajustó el prototipo y cómo se repartieron las demás).
 */
export function fotoDeDecisionImportada(
  a: Omit<Parameters<typeof fotoAprobacion>[0], "mixEfectivo" | "pesosAnteriores"> & { mixImportado: { mix: ReadonlyMap<string, number>; normalizado: boolean }; reparto: RepartoImportado }
): FotoDecision {
  // Sin pesos anteriores: con un GML no hay pesos; con un mal clasificado, `pesosGml` con el Claudio de cada GML (`pesos_origen = 'claudio'`).
  const f = fotoAprobacion({ ...a, mixEfectivo: a.mixImportado.mix, pesosAnteriores: null });
  return { ...f, mix_efectivo: aObjeto(a.mixImportado.mix, 4), mix_origen: "prototipo", mix_normalizado: a.mixImportado.normalizado, reparto: a.reparto };
}

const fechaLima = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
};

/**
 * Nota de una decisión importada (R-I4), hasta 1 000 caracteres: la del prototipo, «Nota de la división: …», «ajustada en el prototipo el {fecha}
 * por {nombre}» (si `ajustado_at` es posterior a `at`) e «importada del prototipo», separadas por « · ». Siempre llega a 10 caracteres.
 */
export function notaDecisionImportada(d: Pick<DecisionPrototipo, "nota" | "nota_split" | "at" | "ajustado_at" | "ajustado_por">): string {
  const partes: string[] = [];
  if (d.nota?.trim()) partes.push(d.nota.trim());
  if (d.nota_split?.trim()) partes.push(`Nota de la división: ${d.nota_split.trim()}`);
  if (d.at && d.ajustado_at && Date.parse(d.ajustado_at) > Date.parse(d.at)) partes.push(`ajustada en el prototipo el ${fechaLima(d.ajustado_at)} por ${d.ajustado_por?.trim() || "alguien sin nombre"}`);
  const fin = "importada del prototipo";
  const texto = partes.join(" · ");
  const max = 1000 - fin.length - 3;
  return `${texto.length > max ? `${texto.slice(0, max - 1)}…` : texto}${texto ? " · " : ""}${fin}`;
}
