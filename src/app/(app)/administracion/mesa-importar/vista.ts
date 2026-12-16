import { mesCorto, u, ETIQUETA_FUENTE } from "../../planificacion/mesa/vista";
import { grupoDeId } from "../../planificacion/mesa/vista-composicion";
import { formatearNumero, plural } from "@/lib/formato";
import { MAX_LAMINAS_IMPORTAR } from "@/lib/mesa/esquemas";
import { anioDeDecisiones, claveTexto, MENSAJE_DATOS_JSON, normalizarArchivoDecisiones, type DecisionLeida } from "@/lib/mesa/importar-decisiones";
import type {
  CodigoAvisoImportacion,
  DecisionPreviaApi,
  MetodoRepartoApi,
  MotivoHuerfana,
  OpcionesMesaApi,
  ResultadoDecisionesApi,
  VistaPreviaDecisionesApi,
} from "@/lib/mesa/tipos-api";

/**
 * Vista pura de «Migración del prototipo (una vez)» (ficha E1c «Láminas desde Vector2», §4.2): requisitos (catálogo y corrida vigente), archivo de
 * decisiones leído en el navegador (`normalizarArchivoDecisiones`: el `datos.json` se rechaza aquí mismo), elecciones del admin (perfiles de los
 * usuarios del prototipo, «Asignar a…» de las huérfanas y el [D9] desmarcable), el cuerpo de `importarDecisionesSchema` y los textos de la vista
 * previa y del resultado. Sin React ni red: se prueba con vitest.
 */

export const URL_PREVISUALIZAR = "/api/mesa/importar/previsualizar";
export const URL_IMPORTAR = "/api/mesa/importar";
export const URL_OPCIONES = "/api/mesa/opciones";
export const URL_PESTANA_LAMINAS = "/planificacion/mesa?pestana=laminas";
export const URL_MESA = "/planificacion/mesa";

/** Tope antes de leer, para que un archivo enorme no cuelgue la pestaña (el servidor corta además el cuerpo). */
export const MAX_ARCHIVO_MB = 20;

// ─── Archivos ───

export type ArchivoLeido = { nombre: string; tamano: number; huella: string };
export type EntradaLeida = { etiqueta: string } & ({ ok: true; leida: DecisionLeida } | { ok: false; error: string });
/** Un archivo elegido: sus entradas (una por documento) o el error que impidió leerlo (no es JSON, pesa demasiado). */
export type ArchivoDecisiones = ArchivoLeido & { entradas: EntradaLeida[]; error: string | null };

/** `12 345 B` → «12.1 KB». */
export function textoTamano(bytes: number): string {
  if (bytes < 1024) return `${formatearNumero(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Huella corta para la pantalla. */
export const huellaCorta = (h: string): string => h.slice(0, 12);

/** Hex de un resumen sha-256. */
export function aHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Las entradas de un archivo ya parseado: el archivo único `{ id: documento }` da una por documento; un documento suelto, una. */
export function entradasDeArchivo(nombre: string, json: unknown): EntradaLeida[] {
  return normalizarArchivoDecisiones(nombre, json).map(({ etiqueta, resultado }) =>
    "error" in resultado ? { etiqueta, ok: false as const, error: resultado.error } : { etiqueta, ok: true as const, leida: resultado }
  );
}

/** ¿Alguno de los archivos es el `datos.json` del prototipo? (§3.2: ya no se importa). */
export const hayDatosJson = (archivos: readonly ArchivoDecisiones[]): boolean => archivos.some((a) => a.entradas.some((e) => !e.ok && e.error.includes(MENSAJE_DATOS_JSON)));

/** Decisiones válidas de todos los archivos, sin repetir id (gana la última leída), ordenadas por id. */
export function decisionesDeArchivos(archivos: readonly ArchivoDecisiones[]): DecisionLeida[] {
  const porId = new Map<string, DecisionLeida>();
  for (const a of archivos) for (const e of a.entradas) if (e.ok) porId.set(e.leida.decision.id, e.leida);
  return [...porId.values()].sort((x, y) => x.decision.id.localeCompare(y.decision.id, "es"));
}

/**
 * Errores de forma por entrada («archivo › id: …») y de lectura de cada archivo, y las entradas que se omiten por repetir el id de otra (gana la
 * última leída, como en `decisionesDeArchivos`): el admin ve cuál se descartó.
 */
export function erroresDeArchivos(archivos: readonly ArchivoDecisiones[]): string[] {
  const errores = archivos.flatMap((a) => (a.error ? [a.error] : a.entradas.flatMap((e) => (e.ok ? [] : [e.error]))));
  const ultima = new Map<string, string>();
  for (const a of archivos) for (const e of a.entradas) if (e.ok) ultima.set(e.leida.decision.id, e.etiqueta);
  const restantes = new Map<string, number>();
  for (const a of archivos) for (const e of a.entradas) if (e.ok) restantes.set(e.leida.decision.id, (restantes.get(e.leida.decision.id) ?? 0) + 1);
  for (const a of archivos)
    for (const e of a.entradas) {
      if (!e.ok) continue;
      const id = e.leida.decision.id;
      const n = restantes.get(id) ?? 0;
      restantes.set(id, n - 1);
      if (n > 1) errores.push(`${e.etiqueta}: se omite porque repite el id «${id}»; se usa la de ${ultima.get(id) ?? "otro archivo"}.`);
    }
  return errores;
}

/** Resumen de un archivo para la tabla: decisiones leídas y el año de sus claves (`d{aa}`/`c{aa}`). */
export function resumenArchivo(a: ArchivoDecisiones): { decisiones: number; anio: string } {
  const ok = a.entradas.flatMap((e) => (e.ok ? [e.leida.decision] : []));
  if (ok.length === 0) return { decisiones: 0, anio: "—" };
  const r = anioDeDecisiones(ok);
  return { decisiones: ok.length, anio: "anio" in r ? String(r.anio) : r.error === "anios_distintos" ? "varios" : "sin año" };
}

/** El año de todas las decisiones leídas (R-I10) o el error que impide previsualizar (sin claves de año, años mezclados). */
export function anioDelArchivo(decisiones: readonly DecisionLeida[]): { anio: number | null; error: string | null } {
  if (decisiones.length === 0) return { anio: null, error: null };
  const r = anioDeDecisiones(decisiones.map((d) => d.decision));
  return "anio" in r ? { anio: r.anio, error: null } : { anio: null, error: r.mensaje };
}

/** El `archivo` del cuerpo: con un archivo, su nombre y huella; con varios, los nombres (hasta 200 caracteres) y la huella de sus huellas. */
export function nombreDelCuerpo(archivos: readonly ArchivoLeido[]): string {
  const n = archivos.map((a) => a.nombre).join(", ");
  return n.length <= 200 ? n : `${n.slice(0, 197)}…`;
}

// ─── Requisitos (§4.2 punto 1) ───

export type Requisito = { clave: "catalogo" | "corrida"; ok: boolean; texto: string; enlace: { href: string; texto: string } | null };

/** Catálogo creado (sin él, `409 sin_catalogo`) y corrida de Claudio vigente del último mes (sin ella, `409 sin_corrida`), en ese orden. */
export function requisitosImportar(o: Pick<OpcionesMesaApi, "avisos" | "corrida_vigente" | "mes_nuevo" | "solo_lectura" | "anio">): {
  requisitos: Requisito[];
  soloLectura: string | null;
  puedeSeguir: boolean;
} {
  const catalogo = !o.avisos.some((a) => a.codigo === "mesa_sin_laminas");
  const corrida = o.corrida_vigente !== null && !o.mes_nuevo;
  const requisitos: Requisito[] = [
    catalogo
      ? { clave: "catalogo", ok: true, texto: "Catálogo de láminas creado desde Vector2.", enlace: null }
      : { clave: "catalogo", ok: false, texto: "Crea las láminas desde Vector2 primero.", enlace: { href: URL_PESTANA_LAMINAS, texto: "Ir a la pestaña Láminas" } },
    corrida && o.corrida_vigente
      ? { clave: "corrida", ok: true, texto: `Corrida del motor vigente: venta hasta ${mesCorto(o.corrida_vigente.k_prima)}.`, enlace: null }
      : { clave: "corrida", ok: false, texto: "Recalcula el motor en la mesa antes de importar.", enlace: { href: URL_MESA, texto: "Ir a la mesa" } },
  ];
  const soloLectura = o.solo_lectura ? `La mesa de ${o.anio} es de solo lectura: ya no se importan decisiones del prototipo.` : null;
  return { requisitos, soloLectura, puedeSeguir: catalogo && corrida && !o.solo_lectura };
}

// ─── Elecciones del admin ───

/**
 * Asignación de una decisión (manda sobre la resolución del servidor). `null` = «No importar». `origen`: `huerfana` si la eligió el admin en
 * «Asignar a…»; `d9` si desmarcó el mal clasificado (o lo volvió a marcar sobre una asignada). `verificar`: la decisión había resuelto por plural
 * (al asignarla la resolución pasa a «asignada» y el `Badge` «verificar» se conserva).
 */
export type Asignacion = { gml_id: string; mal: string | null; origen: "huerfana" | "d9"; verificar: boolean } | null;

export type Elecciones = {
  /** Identificador del prototipo → perfil elegido ("" = «Sin asignar» explícito). Sin clave = la propuesta del servidor. */
  usuarios: Readonly<Record<string, string>>;
  asignaciones: Readonly<Record<string, Asignacion>>;
};

export const ELECCIONES_VACIAS: Elecciones = { usuarios: {}, asignaciones: {} };

/** El perfil efectivo de un usuario del prototipo: el elegido o, si no se tocó, la propuesta del servidor. */
export const perfilDe = (x: { por: string; perfil_id: string | null }, e: Pick<Elecciones, "usuarios">): string =>
  Object.prototype.hasOwnProperty.call(e.usuarios, x.por) ? e.usuarios[x.por] : (x.perfil_id ?? "");

/** Identificadores sin perfil (`usuarios_sin_perfil`): sin asignarlos todos no se puede importar. */
export const usuariosSinPerfil = (p: Pick<VistaPreviaDecisionesApi, "usuarios">, e: Pick<Elecciones, "usuarios">): string[] => p.usuarios.filter((x) => perfilDe(x, e) === "").map((x) => x.por);

/** «Asignar a…» de una huérfana: un GML candidato, «No importar» (`null`) o sin asignar (se quita la clave). */
export function elegirHuerfana(e: Elecciones, id: string, valor: string): Elecciones {
  const asignaciones = { ...e.asignaciones };
  if (valor === "") delete asignaciones[id];
  else asignaciones[id] = valor === NO_IMPORTAR ? null : { gml_id: valor, mal: null, origen: "huerfana", verificar: false };
  return { ...e, asignaciones };
}
export const NO_IMPORTAR = "__no_importar__";

/** Quita la asignación de una decisión (vuelve a resolverse sola, o a ser huérfana, en la siguiente vista previa). */
export function quitarAsignacion(e: Elecciones, id: string): Elecciones {
  const asignaciones = { ...e.asignaciones };
  delete asignaciones[id];
  return { ...e, asignaciones };
}

/**
 * La casilla del mal clasificado [D9] (R-I8, R61). Desmarcar = una asignación solo con el `propio`. Volver a marcar: si la desmarcó el admin sobre
 * una decisión resuelta sola, se quita la asignación (el servidor vuelve a premarcarlo); si la decisión ya iba asignada, se manda el mal clasificado
 * explícito.
 */
export function marcarMalClasificado(e: Elecciones, d: Pick<DecisionPreviaApi, "id" | "gml" | "mal_clasificado" | "resolucion">, incluir: boolean): Elecciones {
  const actual = e.asignaciones[d.id];
  const verificar = d.resolucion === "plural" || (actual?.verificar ?? false);
  const asignaciones = { ...e.asignaciones };
  if (!incluir) asignaciones[d.id] = { gml_id: d.gml.id, mal: null, origen: actual?.origen ?? "d9", verificar };
  else if (actual && actual.origen === "d9") delete asignaciones[d.id];
  else if (d.mal_clasificado) asignaciones[d.id] = { gml_id: d.gml.id, mal: d.mal_clasificado.gml_id, origen: actual?.origen ?? "huerfana", verificar };
  return { ...e, asignaciones };
}

/** ¿Lleva el `Badge` «verificar»? Resolvió por plural (o resolvía por plural antes de que el admin tocara su mal clasificado). */
export const pideVerificar = (d: Pick<DecisionPreviaApi, "id" | "resolucion">, e: Pick<Elecciones, "asignaciones">): boolean =>
  d.resolucion === "plural" || (e.asignaciones[d.id]?.verificar ?? false);

/**
 * ¿La casilla del mal clasificado va marcada? Lo que eligió el admin (aunque la vista previa aún no lo refleje) o, sin elección, lo que dice el
 * servidor (`premarcado`).
 */
export function malMarcado(d: Pick<DecisionPreviaApi, "id" | "mal_clasificado"> & { avisos?: DecisionPreviaApi["avisos"] }, e: Pick<Elecciones, "asignaciones">): boolean {
  if (!d.mal_clasificado) return false;
  // Ya está en la lámina (importación anterior cortada): va con ella aunque se haya desmarcado.
  if (d.avisos?.includes("mal_clasificado_en_lamina")) return true;
  const a = e.asignaciones[d.id];
  if (a === undefined) return d.mal_clasificado.premarcado;
  return a !== null && a.mal === d.mal_clasificado.gml_id;
}

/** ¿La casilla del mal clasificado se puede tocar? No si el servidor avisa que no se puede mover o que ya está en la lámina. */
export const malClasificadoBloqueado = (d: Pick<DecisionPreviaApi, "avisos">): boolean => d.avisos.includes("mal_clasificado_no_movible") || d.avisos.includes("mal_clasificado_en_lamina");

// ─── Cuerpo y vista previa vieja ───

export function cuerpoImportar(a: {
  archivo: { nombre: string; huella: string };
  decisiones: readonly DecisionLeida[];
  elecciones: Elecciones;
  /** Los usuarios de la última vista previa (con la propuesta del servidor); sin vista previa, solo los elegidos. */
  usuariosVista: VistaPreviaDecisionesApi["usuarios"] | null;
  simular: boolean;
  huellaPrevia?: string;
}) {
  const ids = new Set(a.decisiones.map((d) => d.decision.id));
  const usuarios = (a.usuariosVista ?? Object.keys(a.elecciones.usuarios).map((por) => ({ por, decisiones: 0, perfil_id: null })))
    .map((x) => ({ por: x.por, perfil_id: perfilDe(x, a.elecciones) }))
    .filter((x) => x.perfil_id !== "")
    .sort((x, y) => x.por.localeCompare(y.por, "es"));
  const asignaciones = Object.entries(a.elecciones.asignaciones)
    .filter(([id]) => ids.has(id))
    .sort(([x], [y]) => x.localeCompare(y, "es"))
    .map(([decision_id, s]) => ({
      decision_id,
      gmls: s === null ? null : [{ gml_id: s.gml_id, rol: "propio" as const }, ...(s.mal ? [{ gml_id: s.mal, rol: "mal_clasificado" as const }] : [])],
    }));
  return {
    simular: a.simular,
    ...(a.simular || !a.huellaPrevia ? {} : { huella_previa: a.huellaPrevia }),
    archivo: a.archivo,
    decisiones: a.decisiones.map((d) => d.documento),
    usuarios,
    asignaciones,
  };
}

/** Clave de lo que cambia la vista previa (archivo, decisiones y asignaciones; los perfiles no entran en la huella del servidor). */
export function claveVistaPrevia(a: { archivo: { huella: string } | null; decisiones: readonly DecisionLeida[]; elecciones: Elecciones }): string | null {
  if (!a.archivo || a.decisiones.length === 0) return null;
  const asign = Object.entries(a.elecciones.asignaciones)
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([id, s]) => [id, s === null ? null : [s.gml_id, s.mal]]);
  return JSON.stringify({ h: a.archivo.huella, d: a.decisiones.map((d) => d.decision.id), a: asign });
}

/** Por qué no se puede pedir la vista previa todavía (vacío = se puede). */
export function motivosNoPrevisualizar(a: { puedeSeguir: boolean; decisiones: number; anioError: string | null; datosJson: boolean }): string[] {
  const m: string[] = [];
  if (!a.puedeSeguir) m.push("Cumple primero los requisitos.");
  if (a.datosJson) m.push(MENSAJE_DATOS_JSON);
  else if (a.decisiones === 0) m.push("Elige el archivo de decisiones del prototipo.");
  if (a.decisiones > MAX_LAMINAS_IMPORTAR) m.push(`Se importan hasta ${MAX_LAMINAS_IMPORTAR} decisiones a la vez.`);
  if (a.anioError) m.push(a.anioError);
  return m;
}

/** Por qué no se puede importar todavía (vacío = se puede). */
export function motivosNoImportar(a: { vistaPrevia: VistaPreviaDecisionesApi | null; vieja: boolean; revisado: boolean; elecciones: Elecciones }): string[] {
  if (!a.vistaPrevia) return ["Primero pide la vista previa."];
  const m: string[] = [];
  if (a.vieja) m.push("Cambiaste el archivo o las asignaciones: vuelve a pedir la vista previa.");
  const sin = usuariosSinPerfil(a.vistaPrevia, a.elecciones);
  if (sin.length > 0) m.push(`Asigna un perfil a ${sin.join(", ")}.`);
  if (!a.revisado) m.push("Marca «Revisé la vista previa».");
  return m;
}

/** Candidatos vistos de cada huérfana: se recuerdan para poder volver a asignar una que el admin marcó «No importar» (el servidor ya no los manda). */
export function recordarCandidatos(
  antes: Readonly<Record<string, { gml_id: string; nombre: string }[]>>,
  p: Pick<VistaPreviaDecisionesApi, "huerfanas">
): Record<string, { gml_id: string; nombre: string }[]> {
  const r = { ...antes };
  for (const h of p.huerfanas) if (h.candidatos.length > 0) r[h.id] = h.candidatos;
  return r;
}

/** ¿La huérfana ofrece «Asignar a…»? Solo `linea_no_encontrada` y `varios_candidatos` con candidatos, y la que el admin marcó «No importar». Nunca `mundo_compuesto`. */
export function candidatosAsignables(h: VistaPreviaDecisionesApi["huerfanas"][number], recordados: Readonly<Record<string, { gml_id: string; nombre: string }[]>>): { gml_id: string; nombre: string }[] {
  if (h.motivo === "mundo_compuesto" || (h.mundo ?? "").includes("+")) return [];
  if (h.motivo === "linea_no_encontrada" || h.motivo === "varios_candidatos") return h.candidatos;
  if (h.motivo === "no_importar") return recordados[h.id] ?? [];
  return [];
}

// ─── Textos ───

export const MOTIVO_HUERFANA: Readonly<Record<MotivoHuerfana, string>> = {
  sin_titulo: "No trae título: no se puede anclar a un GML.",
  mundo_compuesto: "Es de una lámina del prototipo que ya se dividió (mundo con «+»): no se importa.",
  genero_desconocido: "No se reconoce el género (o el subgénero infantil).",
  genero_fuera_de_mesa: "Es del género OTROS, que no entra a la mesa.",
  mundo_desconocido: "No se encuentra el mundo entre los activos.",
  linea_no_encontrada: "Ninguna línea de ese género y mundo coincide con el título.",
  varios_candidatos: "Varias líneas de ese género y mundo coinciden con el título.",
  gml_inactivo: "Su GML está inactivo.",
  otras_sin_equivalente: "Es una «Otras» del prototipo: no tiene equivalente en Vector2.",
  duplicada: "Otra decisión más reciente va al mismo GML.",
  gml_en_lamina_con_decisiones: "Su GML está en una «Otras» que ya tiene decisiones en el año: dale lámina propia en la mesa y vuelve a previsualizar.",
  lamina_de_varios_gml: "Su GML está en una lámina de varios GML.",
  tienda_desconocida: "Ajusta una tienda que no existe en Vector2.",
  agrupacion_desconocida: "Fija el mix de una agrupación de marca que no existe en Vector2.",
  decision_invalida: "Sus cifras no cuadran (el año siguiente no es tiendas + apertura) o le faltan datos.",
  sin_autor: "No dice quién la tomó.",
  no_importar: "Elegiste «No importar».",
};

/** El motivo en español; un código desconocido no se traga: se muestra entre comillas. */
export const textoMotivoHuerfana = (m: string): string => MOTIVO_HUERFANA[m as MotivoHuerfana] ?? `Motivo no reconocido: «${m}».`;

const ORDEN_AVISOS: readonly CodigoAvisoImportacion[] = [
  "lejos_de_claudio",
  "ajustes_exceden_total",
  "vector2_distinto",
  "cierre_menor_que_vendido",
  "ajuste_menor_que_vendido",
  "reparto_sin_claudio",
  "ajuste_tienda_fuera",
  "mal_clasificado_no_movible",
  "mal_clasificado_en_lamina",
  "repartidas_en_cero",
  "fuente_luis",
  "mix_normalizado",
  "eqmix_por_definir",
  "lamina_chica",
  "ajustada_despues",
];

const AVISO_ATENCION: ReadonlySet<CodigoAvisoImportacion> = new Set([
  "lejos_de_claudio",
  "ajustes_exceden_total",
  "vector2_distinto",
  "cierre_menor_que_vendido",
  "ajuste_menor_que_vendido",
  "reparto_sin_claudio",
  "ajuste_tienda_fuera",
  "mal_clasificado_no_movible",
]);

export const AVISO_IMPORTACION: Readonly<Record<CodigoAvisoImportacion, string>> = {
  lejos_de_claudio: "Lo aprobado se aleja más de un 50 % del motor de hoy.",
  ajustes_exceden_total: "Los ajustes por tienda suman más que lo aprobado: al escribir se escala todo a lo aprobado.",
  reparto_sin_claudio: "Sin cifra del motor en sus tiendas: se repartió por la venta de los últimos 12 meses o en partes iguales.",
  cierre_menor_que_vendido: "Lo aprobado del cierre es menor que lo ya vendido: cada tienda queda en su vendido.",
  ajuste_menor_que_vendido: "Una tienda ajustada del cierre queda por debajo de lo ya vendido: se conserva el ajuste.",
  repartidas_en_cero: "Las tiendas ajustadas ya suman lo aprobado: las demás quedan en 0.",
  vector2_distinto: "Fuente Vector2 y Vector2 de hoy distinto: se respetará lo aprobado.",
  fuente_luis: "Fuente plan comercial: se conserva la cifra aprobada (el plan comercial sale «sin plan» hasta una entrega posterior).",
  mix_normalizado: "Las agrupaciones fijadas sumaban más de 100 %: se normalizan.",
  eqmix_por_definir: "Trae grupos de GMLE: se crean «por definir».",
  ajuste_tienda_fuera: "Ajusta una tienda cerrada: ese ajuste se ignora.",
  ajustada_despues: "Se ajustó en el prototipo después de aprobarla: la nota lo dice.",
  mal_clasificado_no_movible: "El mal clasificado no se puede mover (su lámina ya tiene decisiones): va desmarcado.",
  mal_clasificado_en_lamina: "El mal clasificado ya está en esta lámina (lo movió una importación anterior que se cortó): va con ella y no se puede desmarcar.",
  lamina_chica: "Su GML vende menos que el umbral de lámina propia: la lámina se crea igual porque tiene una decisión.",
};

export const tonoAvisoImportacion = (c: CodigoAvisoImportacion): "aviso" | "neutro" => (AVISO_ATENCION.has(c) ? "aviso" : "neutro");

/** El aviso de una decisión, con sus cifras cuando las hay (`vector2_distinto`: «aprobado x, Vector2 hoy y»). */
export function textoAvisoDecision(c: CodigoAvisoImportacion, d: Pick<DecisionPreviaApi, "aprobado" | "vector2_hoy" | "fuente">, anio: number): string {
  if (c === "vector2_distinto" && d.aprobado && d.fuente) {
    const partes: string[] = [];
    if (d.fuente.cierre === "vector2") partes.push(`${anio}: aprobado ${u(d.aprobado.cierre)}, Vector2 hoy ${u(d.vector2_hoy.cierre)}`);
    if (d.fuente.siguiente === "vector2") partes.push(`${anio + 1}: aprobado ${u(d.aprobado.tiendas)}, Vector2 hoy ${u(d.vector2_hoy.siguiente)}`);
    if (partes.length > 0) return `Fuente Vector2 (${partes.join("; ")}): se respetará lo aprobado.`;
  }
  return AVISO_IMPORTACION[c] ?? `Aviso «${c}».`;
}

/** Avisos agregados de la vista previa: cuántas decisiones tienen cada uno, en orden de importancia. */
export function avisosAgregados(p: Pick<VistaPreviaDecisionesApi, "decisiones">): { codigo: CodigoAvisoImportacion; n: number; texto: string; tono: "aviso" | "neutro" }[] {
  const n = new Map<CodigoAvisoImportacion, number>();
  for (const d of p.decisiones) for (const a of new Set(d.avisos)) n.set(a, (n.get(a) ?? 0) + 1);
  const conocidos = ORDEN_AVISOS.filter((c) => n.has(c));
  const otros = [...n.keys()].filter((c) => !ORDEN_AVISOS.includes(c)).sort();
  return [...conocidos, ...otros].map((codigo) => ({ codigo, n: n.get(codigo) ?? 0, texto: AVISO_IMPORTACION[codigo] ?? `Aviso «${codigo}».`, tono: tonoAvisoImportacion(codigo) }));
}

export const ETIQUETA_METODO: Readonly<Record<MetodoRepartoApi, string>> = {
  claudio: "repartidas con el motor por tienda",
  venta_12_meses: "repartidas por la venta de los últimos 12 meses",
  partes_iguales: "repartidas en partes iguales",
};

export const textoTipo = (d: Pick<DecisionPreviaApi, "tipo">): string => (d.tipo === "aprobacion" ? "Aprobación" : "Solo ajustes");

export const textoFuente = (d: Pick<DecisionPreviaApi, "fuente">, anio: number): string =>
  d.fuente ? `${anio}: ${ETIQUETA_FUENTE[d.fuente.cierre]} · ${anio + 1}: ${ETIQUETA_FUENTE[d.fuente.siguiente]}` : "—";

/** «2026: 1,200 · 2027: 1,300 + Tienda Cinco 80». */
export function textoAprobado(d: Pick<DecisionPreviaApi, "aprobado">, anio: number, apertura: string | null): string {
  if (!d.aprobado) return "—";
  const ap = d.aprobado.aperturas > 0 || apertura ? ` + ${apertura ?? "apertura"} ${u(d.aprobado.aperturas)}` : "";
  return `${anio}: ${u(d.aprobado.cierre)} · ${anio + 1}: ${u(d.aprobado.tiendas)}${ap}`;
}

export const textoClaudioHoy = (d: Pick<DecisionPreviaApi, "claudio_hoy">, anio: number): string => `${anio}: ${u(d.claudio_hoy.cierre)} · ${anio + 1}: ${u(d.claudio_hoy.siguiente)}`;

/** «2 ajustadas / 3 repartidas» por año (las aperturas cuentan como ajustadas del año siguiente). */
export function textoTiendas(d: Pick<DecisionPreviaApi, "ajustadas" | "repartidas" | "tipo">, anio: number): string {
  if (d.tipo === "ajustes") return `${anio}: ${d.ajustadas.cierre} · ${anio + 1}: ${d.ajustadas.siguiente} ajustadas`;
  return `${anio}: ${d.ajustadas.cierre} / ${d.repartidas.cierre} · ${anio + 1}: ${d.ajustadas.siguiente} / ${d.repartidas.siguiente}`;
}

/** Grupo de pantalla de una huérfana (no tiene lámina): por su género y, en Infantil, el primer segmento del mundo («Niñas · URBANO»). */
export function grupoDeHuerfana(h: Pick<VistaPreviaDecisionesApi["huerfanas"][number], "gen" | "mundo">): string {
  const g = claveTexto(h.gen ?? "");
  if (g === "H" || g === "HOMBRE") return "Hombre";
  if (g === "M" || g === "MUJER") return "Mujer";
  const sub = (h.mundo ?? "").includes("·") ? (h.mundo ?? "").split("·")[0].trim() : g === "INFANTIL" ? "" : (h.gen ?? "");
  if (g === "INFANTIL" || ["NINAS", "NINOS", "JOVENCITAS", "JOVENCITOS", "BEBE"].includes(claveTexto(sub))) {
    const s = claveTexto(sub);
    return s ? `Infantil · ${s.charAt(0)}${s.slice(1).toLocaleLowerCase("es")}` : "Infantil";
  }
  return "Otros";
}

export const grupoDeDecision = (d: Pick<DecisionPreviaApi, "lamina_id">): string => grupoDeId(d.lamina_id);

/** Resumen de la vista previa en una línea. */
export function textoResumenVista(p: VistaPreviaDecisionesApi): string {
  const partes = [
    plural(p.decisiones.length, "decisión a importar", "decisiones a importar"),
    plural(p.laminas.nuevas, "lámina nueva", "láminas nuevas"),
    plural(p.laminas.promovidas, "GML promovido desde Otras", "GML promovidos desde Otras"),
    plural(p.huerfanas.length, "huérfana", "huérfanas"),
    plural(p.ya_importadas.length, "ya importada", "ya importadas"),
    plural(p.con_versiones_posteriores.length, "con versiones de la mesa", "con versiones de la mesa"),
  ];
  return `Año ${p.anio} · motor con venta hasta ${mesCorto(p.corrida.k_prima)} · ${partes.join(" · ")}`;
}

export const TEXTO_REPETIDA = "No había nada nuevo que importar.";

/** El resultado de importar, en una frase (§4.2 punto 5). */
export function textoResultado(r: ResultadoDecisionesApi): string {
  if (r.repetida) return TEXTO_REPETIDA;
  const partes = [
    `Importadas ${plural(r.decisiones, "decisión", "decisiones")}`,
    plural(r.laminas_creadas, "lámina nueva", "láminas nuevas"),
    plural(r.promovidos, "GML promovido desde Otras", "GML promovidos desde Otras"),
    plural(r.mal_clasificados, "mal clasificado", "mal clasificados"),
    plural(r.grupos, "grupo de GMLE", "grupos de GMLE"),
  ];
  if (r.otras_desactivadas > 0) partes.push(plural(r.otras_desactivadas, "«Otras» vacía desactivada", "«Otras» vacías desactivadas"));
  if (r.ya_importadas > 0) partes.push(plural(r.ya_importadas, "ya estaba importada", "ya estaban importadas"));
  return `${partes.join(" · ")}.`;
}

/** Los códigos de error que se arreglan pidiendo otra vista previa. */
export const pideOtraVistaPrevia = (codigo: string | null): boolean => codigo === "vista_previa_distinta" || codigo === "sin_corrida" || codigo === "conflicto_reintentar";

/** Lista extra de un `409 usuarios_sin_perfil` (`usuarios: string[]`). */
export function usuariosDelError(detalle: Record<string, unknown> | null | undefined): string[] {
  const x = detalle?.usuarios;
  return Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : [];
}
