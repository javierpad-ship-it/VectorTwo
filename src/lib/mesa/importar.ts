import { buscarEnCatalogo } from "@/lib/arbol/importar";
import { resolverGml, type EstadoResolverGml } from "@/lib/arbol/nivel/resolver";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { decisionPrototipo, laminaPrototipo, metaPrototipo, type DecisionPrototipo, type LaminaPrototipo, type MetaPrototipo } from "./esquemas";
import { esDatosJson, MENSAJE_DATOS_JSON } from "./importar-decisiones";
import { grupoPantallaDe } from "./laminas";
import { aObjeto, mixBase, mixPrototipo, type VentaTrienal } from "./mix";
import type { FotoDecision, PesosGml, VistaPreviaImportacionApi } from "./tipos-api";

/**
 * Importador del prototipo «Mesa de decisión» (ficha 07j, §4.6, §5.11). Puro: `normalizarPrototipo` y `normalizarDecision` corren en el NAVEGADOR
 * (nada se sube crudo: solo lo tipado de `importarSchema`); `resolverPrototipo` y `fotoDePrototipo` corren en el servidor con los maestros, y
 * producen la vista previa y el cuerpo de `importar_mesa_prototipo` (que es idempotente: una segunda pasada inserta 0 filas).
 */

export type { DecisionPrototipo, LaminaPrototipo, MetaPrototipo };

const esObjeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const elegir = (o: Record<string, unknown>, claves: readonly string[]): Record<string, unknown> => {
  const r: Record<string, unknown> = {};
  for (const k of claves) if (o[k] !== undefined) r[k] = o[k];
  return r;
};

const CLAVES_LAMINA = ["id", "gen", "title", "mundo", "gmls", "note", "luis", "v2", "st", "ag", "eq"] as const;
const CLAVES_TIENDA = ["l25", "h", "f26", "c26", "p27", "s26", "mg"] as const;
const CLAVES_DECISION = ["tiendas", "mix", "eqmix", "d26", "d27", "nota", "por", "at", "ajustado_por", "ajustado_at", "nota_split", "gen", "titulo", "mundo"] as const;

/** Primer problema de zod en castellano, con el camino. */
function primerProblema(issues: readonly { path: readonly PropertyKey[]; message: string }[]): string {
  const p = issues[0];
  if (!p) return "Datos inválidos.";
  return `${p.path.length ? `${p.path.map(String).join(".")}: ` : ""}${p.message}`;
}

/**
 * `datos.json` del prototipo → lo tipado. Acepta `{ meta: { corte, stores }, laminas: [...] }` (o `corte` y `stores` en la raíz). Las láminas pueden
 * venir en `laminas` o en `lam` (la clave del archivo real); si vienen las dos, gana `laminas`. Descarta lo que no se importa (`sk`, `skd` y
 * cualquier otra clave) y valida cada lámina con `laminaPrototipo`.
 */
export function normalizarPrototipo(json: unknown): { meta: MetaPrototipo; laminas: LaminaPrototipo[] } | { error: string } {
  if (!esObjeto(json)) return { error: "El archivo no tiene la forma de datos.json del prototipo." };
  const metaCrudo = esObjeto(json.meta) ? json.meta : json;
  const meta = metaPrototipo.safeParse(elegir(metaCrudo, ["corte", "stores"]));
  if (!meta.success) return { error: `meta: ${primerProblema(meta.error.issues)}` };
  const lista = Array.isArray(json.laminas) ? json.laminas : Array.isArray(json.lam) ? json.lam : null;
  if (!lista || lista.length === 0) return { error: "El archivo no trae láminas." };
  const laminas: LaminaPrototipo[] = [];
  for (const [i, crudo] of lista.entries()) {
    if (!esObjeto(crudo)) return { error: `Lámina ${i + 1}: no es un objeto.` };
    const l = elegir(crudo, CLAVES_LAMINA);
    if (esObjeto(l.st)) l.st = Object.fromEntries(Object.entries(l.st).map(([k, v]) => [k, esObjeto(v) ? elegir(v, CLAVES_TIENDA) : v]));
    if (l.note === undefined) l.note = null;
    if (l.luis === undefined) l.luis = null;
    if (l.eq === undefined) l.eq = null;
    if (l.ag === undefined) l.ag = {};
    const r = laminaPrototipo.safeParse(l);
    if (!r.success) return { error: `Lámina ${typeof crudo.id === "string" ? crudo.id : i + 1}: ${primerProblema(r.error.issues)}` };
    laminas.push(r.data);
  }
  return { meta: meta.data, laminas };
}

/** Id de una decisión = nombre del archivo sin «.json» (I1: los documentos no traen id). */
export function idDeArchivo(nombreArchivo: string): string {
  const base = nombreArchivo.split(/[\\/]/).pop() ?? nombreArchivo;
  return base.replace(/\.json$/i, "");
}

/** Un documento de decisión del prototipo → lo tipado, con el id del nombre del archivo validado como slug. */
export function normalizarDecision(nombreArchivo: string, json: unknown): DecisionPrototipo | { error: string } {
  return normalizarDecisionConId(idDeArchivo(nombreArchivo), nombreArchivo, json, "el nombre del archivo no es un identificador de lámina válido");
}

/** ¿Tiene forma de documento de decisión? (alguna de sus claves conocidas en la raíz). */
const pareceDecision = (o: Record<string, unknown>): boolean => CLAVES_DECISION.some((k) => o[k] !== undefined);

/**
 * Un archivo de «Documentos de decisiones» → sus decisiones. Dos formas: un documento suelto (id = nombre del archivo, como siempre) o UN archivo
 * con todas, un objeto `{ id_de_lamina: documento }` (la forma del archivo real): cada entrada se normaliza con su clave como id (validada como slug).
 * La huella de cada decisión la calcula el servidor sobre el documento canónico (con su id), así que reimportar es idempotente con las dos formas.
 * `etiqueta` dice de dónde salió cada una («archivo.json › id») para la tabla y los errores.
 *
 * En el archivo único (M2 de seguridad, H8 de QA): CADA entrada objeto tiene que parecer una decisión (si no, esa entrada da error y no entra una
 * decisión vacía); las entradas que no son objeto (p. ej. `"version": 2`) se ignoran con una nota en su fila, sin rechazar el resto del archivo.
 */
export function normalizarArchivoDecisiones(nombreArchivo: string, json: unknown): { etiqueta: string; resultado: DecisionPrototipo | { error: string } }[] {
  // E1c (§3.2, R49): el datos.json del prototipo ya no se importa.
  if (esDatosJson(json)) return [{ etiqueta: nombreArchivo, resultado: { error: `${nombreArchivo}: ${MENSAJE_DATOS_JSON}` } }];
  if (esObjeto(json) && !pareceDecision(json)) {
    const entradas = Object.entries(json);
    if (entradas.some(([, v]) => esObjeto(v) && pareceDecision(v))) {
      return entradas.map(([clave, doc]) => {
        const etiqueta = `${nombreArchivo} › ${clave}`;
        if (!esObjeto(doc)) return { etiqueta, resultado: { error: `${etiqueta}: no es un documento de decisión (se ignora).` } };
        if (!pareceDecision(doc)) return { etiqueta, resultado: { error: `${etiqueta}: no parece un documento de decisión (no trae ninguna de sus claves).` } };
        return { etiqueta, resultado: normalizarDecisionConId(clave, etiqueta, doc, "la clave no es un identificador de lámina válido") };
      });
    }
  }
  return [{ etiqueta: nombreArchivo, resultado: normalizarDecision(nombreArchivo, json) }];
}

function normalizarDecisionConId(id: string, etiqueta: string, json: unknown, idInvalido: string): DecisionPrototipo | { error: string } {
  const nombreArchivo = etiqueta;
  if (!esObjeto(json)) return { error: `${nombreArchivo}: no es un documento de decisión.` };
  const d: Record<string, unknown> = { id, ...elegir(json, CLAVES_DECISION) };
  for (const k of Object.keys(d)) if (d[k] === null) delete d[k];
  if (!esObjeto(d.tiendas)) d.tiendas = { c26: {}, p27: {} };
  else d.tiendas = { c26: esObjeto(d.tiendas.c26) ? d.tiendas.c26 : {}, p27: esObjeto(d.tiendas.p27) ? d.tiendas.p27 : {} };
  const r = decisionPrototipo.safeParse(d);
  if (!r.success) {
    if (r.error.issues.some((x) => x.path[0] === "id")) return { error: `${nombreArchivo}: ${idInvalido}.` };
    return { error: `${nombreArchivo}: ${primerProblema(r.error.issues)}` };
  }
  return r.data;
}

/**
 * Partes del nombre de un GML del prototipo: «MUNDO · LINEA» en adultos y «SUBGÉNERO · MUNDO · LINEA» en Infantil, partidos por «·». El mundo puede
 * venir vacío («NIÑAS ·  · LINEA» o « · LINEA», B3).
 */
export function leerNombreGml(nombre: string, grupo: "HOMBRE" | "MUJER" | "INFANTIL"): { subgenero: string | null; mundo: string; linea: string } {
  const partes = nombre.split("·").map((p) => p.trim());
  if (grupo === "INFANTIL") {
    if (partes.length >= 3) return { subgenero: partes[0] || null, mundo: partes[partes.length - 2], linea: partes[partes.length - 1] };
    if (partes.length === 2) return { subgenero: null, mundo: partes[0], linea: partes[1] };
    return { subgenero: null, mundo: "", linea: partes[0] ?? "" };
  }
  if (partes.length >= 2) return { subgenero: null, mundo: partes[partes.length - 2], linea: partes[partes.length - 1] };
  return { subgenero: null, mundo: "", linea: partes[0] ?? "" };
}

/** «Otras líneas menores»: id con el segmento `otras` o título que empieza por «Otras» (normalizado). */
export function esOtras(l: Pick<LaminaPrototipo, "id" | "title">): boolean {
  return l.id.split("-").includes("otras") || normalizarNombre(l.title).startsWith("OTRAS");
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

// ─── Resolver (servidor) ───

export type TiendaImportacion = { id: string; codigo: string; nombre: string; tipo: string };
export type AgrupacionImportacion = { id: string; nombre: string; codigo: string };

/** Lo que ya hay en la base (para la idempotencia y la vista previa). */
export type EstadoImportado = {
  laminas: ReadonlyMap<string, { titulo: string; genero_id: string; mundo_id: string | null; es_otras: boolean; gml_ids: readonly string[] }>;
  /** GML en una lámina activa → la lámina. */
  gmlEnLamina: ReadonlyMap<string, string>;
  /** `${lamina_id}|${huella_origen}` de las decisiones ya importadas en el año. */
  huellasDecision: ReadonlySet<string>;
  /** Láminas con versiones de origen distinto de `prototipo` en el año (no reciben decisiones del prototipo). */
  laminasConVersionesMesa: ReadonlySet<string>;
  /** Plan de Luis activo del año por grupo. */
  planLuis: ReadonlyMap<string, { real_anterior: number | null; real_ytd: number | null; cierre: number | null; siguiente: number | null }>;
  corridaPrototipoExiste: boolean;
};

export type LaminaPayload = {
  id: string;
  genero_id: string;
  mundo_id: string | null;
  titulo: string;
  es_otras: boolean;
  nota: string | null;
  luis_grupo: string | null;
  orden: number;
  gml: { gml_id: string; rol: "propio" | "mal_clasificado"; destino_gml_id: string | null }[];
  grupos: { grupo: string; es_resto: boolean; descripcion: string | null; orden: number }[];
};
export type DecisionPayload = {
  lamina_id: string;
  tipo: "aprobacion" | "ajustes";
  gml_ids: string[];
  tiendas: { cierre: Record<string, number>; siguiente: Record<string, number> };
  mix: Record<string, number>;
  eqmix: Record<string, number>;
  d_cierre: { fuente: string; valor: number } | null;
  d_siguiente: { fuente: string; tiendas: number; aperturas: number; valor: number } | null;
  foto: FotoDecision | null;
  nota: string;
  perfil_id: string | null;
  fecha_origen: string | null;
  huella_origen: string;
};
export type ValorPrototipoPayload = {
  lamina_id: string;
  tienda_id: string;
  historia: (number | null)[];
  real_corte: number | null;
  mismo_periodo_ant: number | null;
  cierre: number | null;
  siguiente: number | null;
  venta_soles: number | null;
  margen: number | null;
};
export type PlanLuisPayload = {
  luis_grupo: string;
  real_anterior: number | null;
  real_ytd: number | null;
  ytd_hasta: string | null;
  cierre: number | null;
  siguiente: number | null;
  incluye_aperturas: "desconocido";
  archivo: string;
  fecha_archivo: string | null;
};

export type PlanImportacion = {
  vista: Omit<VistaPreviaImportacionApi, "huella_previa" | "perfiles" | "gml_a_otras">;
  laminas: LaminaPayload[];
  planLuis: PlanLuisPayload[];
  valores: ValorPrototipoPayload[];
  decisiones: DecisionPayload[];
  /** Identificadores del prototipo (`por ∪ ajustado_por`) de las decisiones a importar sin perfil asignado. */
  faltanUsuarios: string[];
  /** B5: un mal clasificado con destino fuera de su lámina (`409 destino_invalido`). */
  destinoInvalido: { lamina_id: string; gml: string } | null;
};

/** Ids resueltos que necesita la foto de una importada. */
export type IdsResueltos = {
  tiendaPorCodigo: ReadonlyMap<string, string>;
  /** Aperturas de `Y+1` (ids). */
  aperturas: readonly string[];
  /** Nombre normalizado (o código) de agrupación → id. */
  agrupacionPorNombre: ReadonlyMap<string, string>;
  gmlIds: readonly string[];
  /** `aaaa-mm` del corte. */
  kPrima: string;
  huellaCorrida: string;
  /** [D6] mix por GML con la base de cada GML en Vector2 (ene–`k'`), si la lámina tiene varios GML. */
  mixPorGml: ReadonlyMap<string, ReadonlyMap<string, number>> | null;
};

const agrupacionDe = (ids: ReadonlyMap<string, string>, nombre: string): string | null => ids.get(normalizarNombre(nombre)) ?? null;

/** Margen del prototipo → fracción (`mg` puede venir en % o en fracción). */
const margenDe = (mg: number | null | undefined): number | null => {
  if (mg === null || mg === undefined || !Number.isFinite(mg)) return null;
  const f = Math.abs(mg) > 1.5 ? mg / 100 : mg;
  return Math.max(-99, Math.min(99, Math.round(f * 10_000) / 10_000));
};

/**
 * B1, B2: la foto de una aprobación importada. `vector` = los finales del prototipo (`st`) con los ajustes; aperturas = `d27.benavides` (a la
 * primera apertura; si hay más de una, las demás quedan con su ajuste o en 0); `mix_efectivo` = `mixPrototipo(ag, mix)` con `mix_origen =
 * 'prototipo'`; con varios GML, `pesos_gml` = lo vigente de Vector2 por GML y bloque al importar (`pesos_origen = 'vector2_al_importar'`) y, sin
 * fijadas, `mix_por_gml` con la base de cada GML [D6]; `fuentes_vistas` = `v2`, `luis` y los totales de `st`. El eqmix va por NOMBRE de grupo (la
 * función SQL lo traduce al id del grupo).
 */
export function fotoDePrototipo(l: LaminaPrototipo, d: DecisionPrototipo, ids: IdsResueltos, pesosVector2: PesosGml | null): FotoDecision {
  const aperturas = new Set(ids.aperturas);
  const cierre: Record<string, number> = {};
  const siguiente: Record<string, number> = {};
  let claudioC = 0;
  let claudioS = 0;
  for (const codigo of Object.keys(l.st).sort()) {
    const t = ids.tiendaPorCodigo.get(codigo);
    if (!t || aperturas.has(t)) continue;
    const st = l.st[codigo];
    claudioC += st.c26 ?? 0;
    claudioS += st.p27 ?? 0;
    cierre[t] = d.tiendas.c26[codigo] ?? st.c26 ?? 0;
    siguiente[t] = d.tiendas.p27[codigo] ?? st.p27 ?? 0;
  }
  const ajusteApertura = new Map<string, number>();
  for (const [codigo, v] of Object.entries(d.tiendas.p27)) {
    const t = ids.tiendaPorCodigo.get(codigo);
    if (t && aperturas.has(t)) ajusteApertura.set(t, v);
  }
  const listaAperturas = [...ids.aperturas];
  listaAperturas.forEach((t, i) => {
    siguiente[t] = i === 0 ? (d.d27?.benavides ?? ajusteApertura.get(t) ?? 0) : (ajusteApertura.get(t) ?? 0);
  });

  const ag = new Map<string, VentaTrienal>();
  for (const [nombre, v] of Object.entries(l.ag)) {
    const id = agrupacionDe(ids.agrupacionPorNombre, nombre);
    if (id) ag.set(id, v);
  }
  const fijadas: Record<string, number> = {};
  for (const [nombre, v] of Object.entries(d.mix ?? {})) {
    const id = agrupacionDe(ids.agrupacionPorNombre, nombre);
    if (id) fijadas[id] = v;
  }
  const todas = new Set([...ids.agrupacionPorNombre.values()]);
  for (const id of todas) if (!ag.has(id)) ag.set(id, [0, 0, 0]);
  const mp = mixPrototipo(ag, fijadas);

  let eqmixEfectivo: Record<string, number> | null = null;
  if (l.eq) {
    const rows = new Map<string, VentaTrienal>(Object.entries(l.eq.rows).map(([k, v]) => [k, [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0] as const]));
    eqmixEfectivo = aObjeto(mixPrototipo(rows, d.eqmix ?? {}).mix, 4);
  }
  const varios = new Set(ids.gmlIds).size > 1;
  const sinFijadas = Object.keys(fijadas).length === 0;
  const mixPorGml =
    varios && sinFijadas && ids.mixPorGml ? Object.fromEntries([...ids.mixPorGml.keys()].sort().map((g) => [g, aObjeto(ids.mixPorGml?.get(g) ?? new Map(), 2, true)])) : null;
  const vistasAperturas: Record<string, number | null> = {};
  listaAperturas.forEach((t, i) => (vistasAperturas[t] = i === 0 ? l.v2.d512 : null));
  return {
    vector: { cierre, siguiente },
    pesos_gml: varios ? pesosVector2 : null,
    pesos_origen: varios && pesosVector2 ? "vector2_al_importar" : null,
    mix_efectivo: aObjeto(mp.mix, 4),
    mix_origen: "prototipo",
    mix_normalizado: mp.normalizado,
    mix_por_gml: mixPorGml,
    eqmix_efectivo: eqmixEfectivo,
    fuentes_vistas: {
      cierre: { claudio: claudioC, vector2: l.v2.d26, luis: l.luis?.p26 ?? null },
      siguiente: { claudio: claudioS, vector2: l.v2.d27 - l.v2.d512, luis: l.luis?.p27 ?? null },
      aperturas: vistasAperturas,
    },
    k_prima: ids.kPrima,
    huella_corrida: ids.huellaCorrida,
  };
}

type GmlResuelto = { nombre: string; gml_id: string; mundo_id: string; genero_id: string };

/**
 * Resuelve el prototipo contra los maestros y lo que ya hay (§5.11): vista previa (§3.3) y el cuerpo de `importar_mesa_prototipo`. Reglas:
 *   - género: HOMBRE y MUJER por el nombre del género del maestro; INFANTIL por el subgénero del primer segmento de sus GML (distintos → no resuelta);
 *   - GML con `resolverGml` en el género de la lámina; mundo vacío → el elegido (`mundoVacioId`) o no resuelto;
 *   - no resueltos (B3): lámina de un GML o propia de varios → no se crea; «Otras» → se crea con los resueltos;
 *   - mal clasificados confirmados (B5): destino = otro GML resuelto propio de la misma lámina (si no, `destinoInvalido`);
 *   - mundo de la lámina = el del GML propio de más venta en `Y−1` (sin los mal clasificados); «Otras» sin mundo;
 *   - decisiones: aprobación si trae `d26` y `d27` (autor = `por`), si no ajustes (autor = `ajustado_por`); huella = sha-256 del documento.
 */
export function resolverPrototipo(a: {
  anio: number;
  meta: MetaPrototipo;
  archivo: { nombre: string; huella: string };
  laminas: readonly LaminaPrototipo[];
  decisiones: readonly DecisionPrototipo[];
  arbol: EstadoResolverGml;
  /** Código de género → para el grupo de pantalla (S2). */
  mundoVacioId: string | null;
  malClasificados: readonly { lamina_id: string; gml: string; destino_gml: string }[];
  tiendas: readonly TiendaImportacion[];
  aperturas: readonly string[];
  agrupaciones: readonly AgrupacionImportacion[];
  existentes: EstadoImportado;
  usuarios: ReadonlyMap<string, string>;
  ventaAnteriorPorGml: ReadonlyMap<string, number>;
  /** Vigente de Vector2 por GML y bloque al importar (proyección en trabajo más reciente); `null` si no hay. */
  vector2PorGmlBloque: ReadonlyMap<string, Readonly<Record<string, number>>> | null;
  /** Venta de tiendas por GML y agrupación `[Y−2, Y−1, Y]` (para `mix_por_gml`, [D6]); `null` si no se leyó. */
  ventaPorGmlAgrupacion: ReadonlyMap<string, ReadonlyMap<string, VentaTrienal>> | null;
  sha256: (texto: string) => string;
}): PlanImportacion {
  const kPrima = a.meta.corte.slice(0, 7);
  const tiendaPorCodigo = new Map(a.tiendas.filter((t) => t.tipo === "Tienda").map((t) => [normalizarNombre(t.codigo), t.id]));
  const codigoTienda = (c: string): string | undefined => tiendaPorCodigo.get(normalizarNombre(c));
  const aperturas = new Set(a.aperturas);
  const agrupacionPorNombre = new Map<string, string>();
  for (const g of a.agrupaciones) {
    agrupacionPorNombre.set(normalizarNombre(g.nombre), g.id);
    agrupacionPorNombre.set(normalizarNombre(g.codigo), g.id);
  }
  const mundoVacio = a.mundoVacioId ? (a.arbol.mundos.find((m) => m.id === a.mundoVacioId && m.activo) ?? null) : null;

  const vista: PlanImportacion["vista"] = {
    laminas: { nuevas: 0, iguales: 0, cambiadas: [], no_resueltas: [], otras: [], mundos_mezclados: [], mundo_vacio: [], mal_clasificados_propuestos: [], gml_de_otro_mundo: [], gml_resueltos: [] },
    grupos_gmle: [],
    luis: { nuevos: 0, iguales: 0, cambiados: 0 },
    decisiones: { a_importar: 0, ya_importadas: 0, huerfanas: [], con_versiones_posteriores: [], descuadres: [], mix_normalizado: [] },
    usuarios: [],
    corrida_prototipo: { corte: a.meta.corte, laminas: 0, valores: 0, ya_existe: a.existentes.corridaPrototipoExiste },
  };
  const laminas: LaminaPayload[] = [];
  const planLuis: PlanLuisPayload[] = [];
  const valores: ValorPrototipoPayload[] = [];
  const decisiones: DecisionPayload[] = [];
  let destinoInvalido: PlanImportacion["destinoInvalido"] = null;

  /** Láminas que existirán tras importar (las ya existentes y las nuevas resueltas) con sus GML resueltos. */
  const resueltas = new Map<string, { lamina: LaminaPrototipo; gml: GmlResuelto[]; existente: boolean }>();
  const gmlUsados = new Map(a.existentes.gmlEnLamina);

  for (const [orden, l] of a.laminas.entries()) {
    const otras = esOtras(l);
    // Género (S2).
    let generoTexto: string | null = null;
    if (l.gen === "INFANTIL") {
      const subs = new Set(l.gmls.map((n) => normalizarNombre(leerNombreGml(n, "INFANTIL").subgenero ?? "")));
      if (subs.size !== 1 || subs.has("")) {
        vista.laminas.no_resueltas.push({ id: l.id, motivo: subs.size > 1 ? "subgeneros_mezclados" : "sin_subgenero", gml: [...l.gmls] });
        continue;
      }
      generoTexto = [...subs][0];
    } else {
      const g =
        a.arbol.generos.find((x) => x.activo && normalizarNombre(x.nombre) === l.gen) ??
        a.arbol.generos.find((x) => x.activo && grupoPantallaDe(x.codigo) === (l.gen === "HOMBRE" ? "hombre" : "mujer"));
      generoTexto = g ? g.codigo : null;
    }
    const genero = generoTexto ? buscarEnCatalogo(a.arbol.generos.filter((g) => g.activo), generoTexto) : undefined;
    if (!genero || grupoPantallaDe(genero.codigo) === null) {
      vista.laminas.no_resueltas.push({ id: l.id, motivo: "genero_desconocido", gml: [...l.gmls] });
      continue;
    }

    const ok: GmlResuelto[] = [];
    const fallidos: string[] = [];
    for (const nombre of l.gmls) {
      const partes = leerNombreGml(nombre, l.gen);
      let mundoTexto = partes.mundo;
      if (!mundoTexto) {
        vista.laminas.mundo_vacio.push({ nombre, lamina: l.id });
        if (!mundoVacio) {
          fallidos.push(nombre);
          continue;
        }
        mundoTexto = mundoVacio.codigo;
      }
      const r = resolverGml({ genero: genero.codigo, mundo: mundoTexto, linea: partes.linea }, a.arbol);
      if (r.ok) ok.push({ nombre, gml_id: r.nodo.id, mundo_id: r.nodo.mundo_id, genero_id: r.nodo.genero_id });
      else fallidos.push(nombre);
    }
    const existente = a.existentes.laminas.get(l.id);
    if (fallidos.length > 0 && !otras && !existente) {
      vista.laminas.no_resueltas.push({ id: l.id, motivo: l.gmls.length === 1 ? "gml_no_resuelto" : "gml_no_resuelto_varios", gml: fallidos });
      continue;
    }
    if (ok.length === 0 && !existente) {
      vista.laminas.no_resueltas.push({ id: l.id, motivo: "gml_no_resuelto", gml: fallidos });
      continue;
    }
    if (otras && fallidos.length > 0) vista.laminas.otras.push({ id: l.id, gml_resueltos: ok.length, gml_no_resueltos: fallidos });
    vista.laminas.gml_resueltos.push({ lamina_id: l.id, gml: ok.map((g) => ({ nombre: g.nombre, gml_id: g.gml_id })) });

    // Mal clasificados confirmados (B5).
    const porNombre = new Map(ok.map((g) => [normalizarNombre(g.nombre), g]));
    const malDe = new Map<string, string>();
    for (const m of a.malClasificados.filter((x) => x.lamina_id === l.id)) {
      const g = porNombre.get(normalizarNombre(m.gml));
      const d = porNombre.get(normalizarNombre(m.destino_gml));
      if (!g || !d || g.gml_id === d.gml_id) {
        destinoInvalido ??= { lamina_id: l.id, gml: m.gml };
        continue;
      }
      malDe.set(g.gml_id, d.gml_id);
    }
    for (const [, destino] of malDe) if (malDe.has(destino)) destinoInvalido ??= { lamina_id: l.id, gml: destino };

    // Mundo de la lámina y propuesta de mal clasificados (§4.6 paso 4).
    const propios = ok.filter((g) => !malDe.has(g.gml_id));
    const nombreMundo = (id: string) => a.arbol.mundos.find((m) => m.id === id)?.nombre ?? id;
    let mundoId: string | null = null;
    if (!otras && propios.length > 0) {
      mundoId = [...propios].sort((x, y) => (a.ventaAnteriorPorGml.get(y.gml_id) ?? 0) - (a.ventaAnteriorPorGml.get(x.gml_id) ?? 0) || (x.gml_id < y.gml_id ? -1 : 1))[0].mundo_id;
      const mundos = new Set(propios.map((g) => g.mundo_id));
      if (mundos.size > 1) vista.laminas.mundos_mezclados.push(l.id);
      const textoMundo = l.mundo.split("·").pop()?.trim() ?? "";
      const delTitulo = textoMundo ? buscarEnCatalogo(a.arbol.mundos.filter((m) => m.activo), textoMundo) : undefined;
      if (mundos.size > 1) {
        for (const g of ok) {
          const candidatos = ok.filter((x) => x.mundo_id !== g.mundo_id).map((x) => x.nombre);
          if (delTitulo && g.mundo_id !== delTitulo.id) {
            vista.laminas.gml_de_otro_mundo.push({ lamina_id: l.id, gml: g.nombre, mundo: nombreMundo(g.mundo_id), candidatos_destino: candidatos });
            const destino = ok.filter((x) => x.mundo_id === delTitulo.id).sort((x, y) => x.nombre.localeCompare(y.nombre, "es"))[0];
            if (destino && new Set(ok.map((x) => x.mundo_id)).size === 2) vista.laminas.mal_clasificados_propuestos.push({ lamina_id: l.id, gml: g.nombre, destino_gml: destino.nombre });
          }
        }
      }
    }

    if (existente) {
      const que: string[] = [];
      if (existente.titulo !== l.title) que.push("titulo");
      if (existente.genero_id !== genero.id) que.push("genero");
      if (!otras && existente.mundo_id !== mundoId) que.push("mundo");
      const a1 = [...existente.gml_ids].sort().join(",");
      const a2 = [...new Set(ok.map((g) => g.gml_id))].sort().join(",");
      if (a1 !== a2) que.push("gml");
      if (que.length === 0) vista.laminas.iguales += 1;
      else vista.laminas.cambiadas.push({ id: l.id, que });
      resueltas.set(l.id, { lamina: l, gml: existente.gml_ids.map((id) => ok.find((g) => g.gml_id === id) ?? { nombre: id, gml_id: id, mundo_id: "", genero_id: existente.genero_id }), existente: true });
    } else {
      const enOtra = ok.find((g) => gmlUsados.has(g.gml_id) && gmlUsados.get(g.gml_id) !== l.id);
      if (enOtra) {
        vista.laminas.no_resueltas.push({ id: l.id, motivo: "gml_en_otra_lamina", gml: [enOtra.nombre] });
        continue;
      }
      for (const g of ok) gmlUsados.set(g.gml_id, l.id);
      vista.laminas.nuevas += 1;
      const grupos = l.eq
        ? Object.keys(l.eq.rows).map((grupo, i) => ({ grupo: grupo.slice(0, 60), es_resto: normalizarNombre(grupo).startsWith("RESTO"), descripcion: l.eq?.det[grupo]?.slice(0, 300) ?? null, orden: i + 1 }))
        : [];
      laminas.push({
        id: l.id,
        genero_id: genero.id,
        mundo_id: otras ? null : mundoId,
        titulo: l.title,
        es_otras: otras,
        nota: l.note,
        luis_grupo: l.luis ? l.id : null,
        orden: orden + 1,
        gml: ok.map((g) => ({ gml_id: g.gml_id, rol: malDe.has(g.gml_id) ? "mal_clasificado" : "propio", destino_gml_id: malDe.get(g.gml_id) ?? null })),
        grupos,
      });
      resueltas.set(l.id, { lamina: l, gml: ok, existente: false });
    }
    for (const g of l.eq ? Object.keys(l.eq.rows) : []) vista.grupos_gmle.push({ lamina: l.id, grupo: g, descripcion: l.eq?.det[g] ?? null });

    // Plan de Luis.
    if (l.luis) {
      const nuevo: PlanLuisPayload = {
        luis_grupo: l.id,
        real_anterior: l.luis.p25,
        real_ytd: l.luis.pytd,
        ytd_hasta: null,
        cierre: l.luis.p26,
        siguiente: l.luis.p27,
        incluye_aperturas: "desconocido",
        archivo: a.archivo.nombre,
        fecha_archivo: a.meta.corte,
      };
      planLuis.push(nuevo);
      const previo = a.existentes.planLuis.get(l.id);
      if (!previo) vista.luis.nuevos += 1;
      else if (previo.real_anterior === nuevo.real_anterior && previo.real_ytd === nuevo.real_ytd && previo.cierre === nuevo.cierre && previo.siguiente === nuevo.siguiente) vista.luis.iguales += 1;
      else vista.luis.cambiados += 1;
    }

    // Valores de la corrida prototipo (solo tiendas tipo Tienda que no son apertura).
    let n = 0;
    for (const codigo of Object.keys(l.st).sort()) {
      const t = codigoTienda(codigo);
      if (!t || aperturas.has(t)) continue;
      const st = l.st[codigo];
      valores.push({ lamina_id: l.id, tienda_id: t, historia: [...st.h], real_corte: st.f26, mismo_periodo_ant: st.l25, cierre: st.c26, siguiente: st.p27, venta_soles: st.s26, margen: margenDe(st.mg) });
      n += 1;
    }
    if (n > 0) vista.corrida_prototipo.laminas += 1;
  }
  vista.corrida_prototipo.valores = valores.length;

  // Decisiones.
  const idsEnArchivo = new Set(a.laminas.map((l) => l.id));
  const usuarios = new Map<string, number>();
  const faltan = new Set<string>();
  for (const d of a.decisiones) {
    const huella = a.sha256(canonico(d));
    const omitir = (motivo: string) => vista.decisiones.huerfanas.push({ id: d.id, motivo });
    if (!idsEnArchivo.has(d.id)) {
      omitir("lamina_inexistente");
      continue;
    }
    const r = resueltas.get(d.id);
    if (!r) {
      omitir("lamina_no_resuelta");
      continue;
    }
    if (a.existentes.huellasDecision.has(`${d.id}|${huella}`)) {
      vista.decisiones.ya_importadas += 1;
      continue;
    }
    if (a.existentes.laminasConVersionesMesa.has(d.id)) {
      vista.decisiones.con_versiones_posteriores.push(d.id);
      continue;
    }
    const aprobacion = d.d26 !== undefined && d.d27 !== undefined;
    const por = aprobacion ? (d.por ?? d.ajustado_por) : (d.ajustado_por ?? d.por);
    for (const u of new Set([d.por, d.ajustado_por].filter((x): x is string => typeof x === "string" && x.length > 0))) usuarios.set(u, (usuarios.get(u) ?? 0) + 1);
    const perfil = por ? (a.usuarios.get(por) ?? null) : null;
    for (const u of [d.por, d.ajustado_por]) if (u && !a.usuarios.has(u)) faltan.add(u);
    if (!por) {
      omitir("sin_autor");
      continue;
    }

    const tiendas = { cierre: {} as Record<string, number>, siguiente: {} as Record<string, number> };
    let desconocida = false;
    for (const [codigo, v] of Object.entries(d.tiendas.c26)) {
      const t = codigoTienda(codigo);
      if (!t || aperturas.has(t)) desconocida = true;
      else tiendas.cierre[t] = v;
    }
    for (const [codigo, v] of Object.entries(d.tiendas.p27)) {
      const t = codigoTienda(codigo);
      if (!t) desconocida = true;
      else tiendas.siguiente[t] = v;
    }
    if (desconocida) {
      omitir("tienda_desconocida");
      continue;
    }
    const mix: Record<string, number> = {};
    let agDesconocida = false;
    for (const [nombre, v] of Object.entries(d.mix ?? {})) {
      const id = agrupacionDe(agrupacionPorNombre, nombre);
      if (!id) agDesconocida = true;
      else mix[id] = Math.round(v * 10) / 10;
    }
    if (agDesconocida) {
      omitir("agrupacion_desconocida");
      continue;
    }
    const gruposLamina = new Set(Object.keys(r.lamina.eq?.rows ?? {}).map((g) => normalizarNombre(g)));
    const eqmix: Record<string, number> = {};
    let grupoMalo = false;
    for (const [g, v] of Object.entries(d.eqmix ?? {})) {
      if (!gruposLamina.has(normalizarNombre(g))) grupoMalo = true;
      else eqmix[g] = v;
    }
    if (grupoMalo) {
      omitir("grupo_desconocido");
      continue;
    }
    const sumaFijadas = Object.values(d.mix ?? {}).reduce((s, x) => s + x, 0);
    if (sumaFijadas > 100) vista.decisiones.mix_normalizado.push({ id: d.id, suma_fijadas: Math.round(sumaFijadas * 10) / 10 });

    const gmlIds = [...new Set(r.gml.map((g) => g.gml_id))].sort();
    let foto: FotoDecision | null = null;
    let dCierre: DecisionPayload["d_cierre"] = null;
    let dSiguiente: DecisionPayload["d_siguiente"] = null;
    if (aprobacion && d.d26 && d.d27) {
      if (d.d27.val !== d.d27.tiendas + d.d27.benavides) {
        omitir("decision_invalida");
        continue;
      }
      dCierre = { fuente: d.d26.src, valor: d.d26.val };
      dSiguiente = { fuente: d.d27.src, tiendas: d.d27.tiendas, aperturas: d.d27.benavides, valor: d.d27.val };
      const ventaGml = a.ventaPorGmlAgrupacion;
      let mixGml: Map<string, Map<string, number>> | null = null;
      if (gmlIds.length > 1 && ventaGml) {
        const ams = a.agrupaciones.map((x) => x.id);
        mixGml = new Map(gmlIds.map((g) => [g, mixBase(ventaGml.get(g) ?? new Map(), ams)]));
      }
      let pesos: PesosGml | null = null;
      if (gmlIds.length > 1 && a.vector2PorGmlBloque) {
        pesos = {};
        for (const g of gmlIds) {
          for (const [bloque, v] of Object.entries(a.vector2PorGmlBloque.get(g) ?? {})) {
            pesos[bloque] ??= {};
            pesos[bloque][g] = v;
          }
        }
        for (const bloque of Object.keys(pesos)) for (const g of gmlIds) pesos[bloque][g] ??= 0;
      }
      foto = fotoDePrototipo(r.lamina, d, { tiendaPorCodigo: new Map([...tiendaPorCodigo]), aperturas: [...a.aperturas], agrupacionPorNombre, gmlIds, kPrima, huellaCorrida: a.archivo.huella, mixPorGml: mixGml }, pesos);
      const sumaC = Object.entries(foto.vector.cierre).reduce((s, [, v]) => s + v, 0);
      const sumaS = Object.entries(foto.vector.siguiente).filter(([t]) => !aperturas.has(t)).reduce((s, [, v]) => s + v, 0);
      if (Math.abs(sumaC - d.d26.val) > 1) vista.decisiones.descuadres.push({ id: d.id, anio: "cierre", aprobado: d.d26.val, foto: sumaC });
      if (Math.abs(sumaS - d.d27.tiendas) > 1) vista.decisiones.descuadres.push({ id: d.id, anio: "siguiente", aprobado: d.d27.tiendas, foto: sumaS });
    }
    let nota = d.nota?.trim() ?? "";
    if (aprobacion && d.at && d.ajustado_at && Date.parse(d.ajustado_at) > Date.parse(d.at)) {
      nota = `${nota}${nota ? " · " : ""}ajustada en el prototipo el ${d.ajustado_at.slice(0, 10)} por ${d.ajustado_por ?? "otra persona"}`;
    }
    nota = `${nota}${nota ? " · " : ""}importada del prototipo`.slice(0, 1000);
    vista.decisiones.a_importar += 1;
    decisiones.push({
      lamina_id: d.id,
      tipo: aprobacion ? "aprobacion" : "ajustes",
      gml_ids: gmlIds,
      tiendas,
      mix,
      eqmix,
      d_cierre: dCierre,
      d_siguiente: dSiguiente,
      foto,
      nota,
      perfil_id: perfil,
      fecha_origen: (aprobacion ? d.at : d.ajustado_at) ?? null,
      huella_origen: huella,
    });
  }
  vista.usuarios = [...usuarios].sort(([x], [y]) => x.localeCompare(y, "es")).map(([por, n]) => ({ por, decisiones: n, perfil_id: a.usuarios.get(por) ?? null }));
  return { vista, laminas, planLuis, valores, decisiones, faltanUsuarios: [...faltan].sort(), destinoInvalido };
}
