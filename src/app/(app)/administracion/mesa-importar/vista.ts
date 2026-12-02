import type { DecisionPrototipo, LaminaPrototipo, MetaPrototipo } from "@/lib/mesa/esquemas";
import type { ResultadoImportacionApi, VistaPreviaImportacionApi } from "@/lib/mesa/tipos-api";
import { formatearNumero, plural } from "@/lib/formato";
import { normalizarArchivoDecisiones } from "@/lib/mesa/importar";

/**
 * Vista pura del importador del prototipo de la mesa (ficha 07j, §4.6, §5.11): archivos leídos en el navegador, usuarios del prototipo a asignar,
 * mundo vacío, mal clasificados y el cuerpo de `importarSchema`. Nada se sube crudo: solo lo que ya normalizaron `normalizarPrototipo` y
 * `normalizarDecision`. Sin React ni red.
 */

export const URL_PREVISUALIZAR = "/api/mesa/importar/previsualizar";
export const URL_IMPORTAR = "/api/mesa/importar";
export const URL_MUNDOS = "/api/mundos";

export type ArchivoLeido = { nombre: string; tamano: number; huella: string };
export type PrototipoLeido = ArchivoLeido & { meta: MetaPrototipo; laminas: LaminaPrototipo[] };
export type DecisionLeida = ArchivoLeido & ({ ok: true; decision: DecisionPrototipo } | { ok: false; error: string });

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

/**
 * Las decisiones de un archivo elegido en «Documentos de decisiones», ya parseado: un documento suelto da una fila (nombre = el del archivo); un
 * archivo con todas (`{ id_de_lamina: documento }`) da una fila por entrada, con nombre «archivo.json › id». Todas llevan la huella del archivo.
 */
export function decisionesDeArchivo(base: ArchivoLeido, json: unknown): DecisionLeida[] {
  return normalizarArchivoDecisiones(base.nombre, json).map(({ etiqueta, resultado }) =>
    "error" in resultado ? { ...base, nombre: etiqueta, ok: false, error: resultado.error } : { ...base, nombre: etiqueta, ok: true, decision: resultado }
  );
}

/** Las decisiones válidas, sin repetir id (un archivo repetido cuenta una vez: gana el último). */
export function decisionesValidas(leidas: readonly DecisionLeida[]): DecisionPrototipo[] {
  const porId = new Map<string, DecisionPrototipo>();
  for (const d of leidas) if (d.ok) porId.set(d.decision.id, d.decision);
  return [...porId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** Identificadores del prototipo (`por ∪ ajustado_por`, I1) con cuántas decisiones lleva cada uno. */
export function usuariosDelPrototipo(decisiones: readonly DecisionPrototipo[]): { por: string; decisiones: number }[] {
  const n = new Map<string, number>();
  for (const d of decisiones) {
    const ids = new Set([d.por, d.ajustado_por].filter((x): x is string => typeof x === "string" && x.trim() !== ""));
    for (const id of ids) n.set(id, (n.get(id) ?? 0) + 1);
  }
  return [...n.entries()].map(([por, decisiones]) => ({ por, decisiones })).sort((a, b) => a.por.localeCompare(b.por));
}

/** Clave de una fila de mal clasificado (lámina × GML del prototipo). */
export const claveMal = (laminaId: string, gml: string): string => `${laminaId}|${gml}`;

/** Los mal clasificados que propone la vista previa ([D9]), marcados por defecto con su destino. */
export function malClasificadosPropuestos(p: Pick<VistaPreviaImportacionApi, "laminas">): Record<string, string> {
  const r: Record<string, string> = {};
  for (const m of p.laminas.mal_clasificados_propuestos) r[claveMal(m.lamina_id, m.gml)] = m.destino_gml;
  return r;
}

export type Elecciones = {
  /** `por` del prototipo → perfil. */
  usuarios: Readonly<Record<string, string>>;
  mundoVacioId: string | null;
  /** Clave `lámina|gml` → GML destino (presente = marcado como mal clasificado). */
  malClasificados: Readonly<Record<string, string>>;
};

export const ELECCIONES_VACIAS: Elecciones = { usuarios: {}, mundoVacioId: null, malClasificados: {} };

/** El cuerpo de `importarSchema` (vista previa con `simular`, importar con la `huella_previa` de esa vista previa). */
export function cuerpoImportar(a: { prototipo: PrototipoLeido; decisiones: readonly DecisionPrototipo[]; elecciones: Elecciones; simular: boolean; huellaPrevia?: string }) {
  const usuarios = Object.entries(a.elecciones.usuarios)
    .filter(([, perfil]) => perfil !== "")
    .map(([por, perfil_id]) => ({ por, perfil_id }))
    .sort((x, y) => x.por.localeCompare(y.por));
  const mal_clasificados = Object.entries(a.elecciones.malClasificados)
    .filter(([, destino]) => destino !== "")
    .map(([clave, destino_gml]) => {
      const i = clave.indexOf("|");
      return { lamina_id: clave.slice(0, i), gml: clave.slice(i + 1), destino_gml };
    })
    .sort((x, y) => (x.lamina_id + x.gml).localeCompare(y.lamina_id + y.gml));
  return {
    simular: a.simular,
    ...(a.simular || !a.huellaPrevia ? {} : { huella_previa: a.huellaPrevia }),
    archivo: { nombre: a.prototipo.nombre, huella: a.prototipo.huella },
    meta: a.prototipo.meta,
    laminas: a.prototipo.laminas,
    decisiones: [...a.decisiones],
    usuarios,
    mundo_vacio_id: a.elecciones.mundoVacioId,
    mal_clasificados,
  };
}

/** Una clave estable de lo que se mandó a la vista previa: si cambia (archivos o elecciones), la vista previa quedó vieja y hay que repetirla. */
export function claveVistaPrevia(a: { prototipo: PrototipoLeido | null; decisiones: readonly DecisionPrototipo[]; elecciones: Elecciones }): string | null {
  if (!a.prototipo) return null;
  const c = cuerpoImportar({ prototipo: a.prototipo, decisiones: a.decisiones, elecciones: a.elecciones, simular: true });
  return JSON.stringify({ h: a.prototipo.huella, d: c.decisiones.map((d) => d.id), u: c.usuarios, m: c.mundo_vacio_id, x: c.mal_clasificados });
}

/** Identificadores sin perfil asignado (`usuarios_sin_perfil`): sin asignarlos todos no se puede importar. */
export function usuariosSinPerfil(p: Pick<VistaPreviaImportacionApi, "usuarios">, elecciones: Pick<Elecciones, "usuarios">): string[] {
  return p.usuarios.filter((x) => !(elecciones.usuarios[x.por] ?? x.perfil_id)).map((x) => x.por);
}

/** Asignaciones iniciales: las que propone el servidor (si reconoce al usuario). */
export function usuariosIniciales(p: Pick<VistaPreviaImportacionApi, "usuarios">, actuales: Readonly<Record<string, string>>): Record<string, string> {
  const r: Record<string, string> = { ...actuales };
  for (const u of p.usuarios) if (r[u.por] === undefined && u.perfil_id) r[u.por] = u.perfil_id;
  return r;
}

/** Por qué no se puede importar todavía (vacío = se puede). */
export function motivosNoImportar(a: { vistaPrevia: VistaPreviaImportacionApi | null; vieja: boolean; revisado: boolean; elecciones: Elecciones }): string[] {
  if (!a.vistaPrevia) return ["Primero pide la vista previa."];
  const m: string[] = [];
  if (a.vieja) m.push("Cambiaste archivos o elecciones: vuelve a pedir la vista previa.");
  const sin = usuariosSinPerfil(a.vistaPrevia, a.elecciones);
  if (sin.length > 0) m.push(`Asigna un perfil a ${sin.join(", ")}.`);
  if (!a.revisado) m.push("Marca «Revisé la vista previa».");
  return m;
}

export type Tarjeta = { clave: string; titulo: string; valor: string; detalle: string[] };

/** Las tarjetas de la vista previa (§4.6 paso 5). */
export function tarjetasVistaPrevia(p: VistaPreviaImportacionApi): Tarjeta[] {
  const l = p.laminas;
  const dd = p.decisiones;
  return [
    {
      clave: "laminas",
      titulo: "Láminas",
      valor: `${l.nuevas} nuevas · ${l.iguales} iguales`,
      detalle: [
        ...l.cambiadas.map((c) => `Cambiada (no se toca): ${c.id} — ${c.que.join(", ")}`),
        ...l.no_resueltas.map((n) => `No resuelta: ${n.id} — ${n.motivo}${n.gml.length ? ` (${n.gml.join("; ")})` : ""}`),
      ],
    },
    {
      clave: "otras",
      titulo: "«Otras» y mundos",
      valor: `${l.otras.length} «Otras» · ${l.mundos_mezclados.length} con varios mundos`,
      detalle: [
        ...l.otras.map((o) => `${o.id}: se crea con ${plural(o.gml_resueltos, "GML", "GML")}${o.gml_no_resueltos.length ? `; sin resolver: ${o.gml_no_resueltos.join("; ")}` : ""}`),
        ...l.mundos_mezclados.map((id) => `${id}: varios mundos (aviso; a dividir en 0.22.3, no se escribe hasta resolverla)`),
        ...l.mundo_vacio.map((x) => `Mundo vacío: ${x.nombre} (${x.lamina})`),
      ],
    },
    {
      clave: "gml_a_otras",
      titulo: "GML sin lámina que van a Otras",
      valor: `${plural(p.gml_a_otras.agregar.length, "GML", "GML")}${p.gml_a_otras.otras_nuevas.length ? ` · ${plural(p.gml_a_otras.otras_nuevas.length, "«Otras» nueva", "«Otras» nuevas")}` : ""}`,
      detalle: [
        ...p.gml_a_otras.otras_nuevas.map((id) => `Se crea «Otras líneas menores»: ${id}`),
        ...p.gml_a_otras.agregar.map((g) => `${g.nombre}${g.genero ? ` (${g.genero})` : ""} → ${g.lamina_id} · venta ${formatearNumero(g.venta)} u`),
        ...p.gml_a_otras.bloqueados.map((g) => `No se agrega (su «Otras» ${g.lamina_id} está aprobada; quedará sin lámina): ${g.nombre} · venta ${formatearNumero(g.venta)} u`),
      ],
    },
    {
      clave: "decisiones",
      titulo: "Decisiones",
      valor: `${dd.a_importar} a importar · ${dd.ya_importadas} ya importadas`,
      detalle: [
        ...dd.huerfanas.map((h) => `Huérfana: ${h.id} — ${h.motivo}`),
        ...dd.con_versiones_posteriores.map((id) => `Con versiones posteriores en Vector2 (no se toca): ${id}`),
        ...dd.mix_normalizado.map((x) => `Mix normalizado: ${x.id} (las fijadas sumaban ${x.suma_fijadas.toFixed(1)} %)`),
        ...dd.descuadres.map((x) => `Descuadre en ${x.id} (${x.anio === "cierre" ? "cierre" : "año siguiente"}): aprobado ${formatearNumero(x.aprobado)}, foto ${formatearNumero(x.foto)}`),
      ],
    },
    {
      clave: "luis",
      titulo: "Plan de Luis",
      valor: `${p.luis.nuevos} nuevos · ${p.luis.iguales} iguales · ${p.luis.cambiados} cambiados`,
      detalle: [],
    },
    {
      clave: "gmle",
      titulo: "Grupos de GMLE",
      valor: `${p.grupos_gmle.length} (por definir)`,
      detalle: p.grupos_gmle.map((g) => `${g.lamina} · ${g.grupo}${g.descripcion ? `: ${g.descripcion}` : ""}`),
    },
    {
      clave: "corrida",
      titulo: "Corrida del prototipo",
      valor: p.corrida_prototipo.ya_existe ? "Ya existe" : "Nueva",
      detalle: [`Corte ${p.corrida_prototipo.corte} · ${plural(p.corrida_prototipo.laminas, "lámina", "láminas")} · ${plural(p.corrida_prototipo.valores, "valor", "valores")}`],
    },
  ];
}

/** El resultado de importar, en una frase. «No había nada nuevo que importar» si se repite con los mismos archivos (§4.6 paso 6). */
export function textoResultado(r: ResultadoImportacionApi): string {
  if (r.repetida) return "No había nada nuevo que importar.";
  const c = r.conteos;
  return [
    `Importado: ${plural(c.laminas_creadas, "lámina nueva", "láminas nuevas")}`,
    plural(c.vinculos, "GML vinculado", "GML vinculados"),
    plural(c.grupos, "grupo de GMLE", "grupos de GMLE"),
    plural(c.decisiones, "decisión", "decisiones"),
    c.corrida_creada ? `corrida del prototipo con ${plural(c.valores, "valor", "valores")}` : "corrida del prototipo ya existente",
    ...(c.gml_a_otras > 0 ? [`${plural(c.gml_a_otras, "GML agregado", "GML agregados")} a Otras líneas menores`] : []),
  ].join(" · ");
}

// ─── Omitidos de la importación (QA 07j E1a #7) ───

/** Un omitido tal como lo devuelve `importar_mesa_prototipo`; `detalle` solo viene en `decision_invalida`. */
export type OmitidoImportacion = ResultadoImportacionApi["omitidos"][number] & { detalle?: unknown };

/** Láminas nuevas que no se crearon (`tipo: "lamina"`). */
const MOTIVO_LAMINA: Readonly<Record<string, string>> = {
  sin_gml: "no se creó: ninguno de sus GML existe en Vector2.",
  gml_en_otra_lamina: "no se creó: alguno de sus GML ya está en otra lámina activa (o en otra anterior de este mismo archivo).",
  lamina_duplicada: "no se creó: ya hay otra lámina activa del mismo género con ese título (o su «Otras líneas menores»).",
};

/** Decisiones que no se importaron (`tipo: "decision"`, `id` = la lámina). */
const MOTIVO_DECISION: Readonly<Record<string, string>> = {
  lamina_inexistente: "su decisión no se importó: la lámina no existe en Vector2.",
  lamina_fuera_del_archivo: "su decisión no se importó: la lámina no viene en este datos.json.",
  lamina_inactiva: "su decisión no se importó: la lámina está inactiva.",
  con_versiones_posteriores: "su decisión no se importó: la lámina ya tiene versiones hechas en Vector2, que no se tocan.",
  grupo_desconocido: "su decisión no se importó: reparte el mix entre grupos de GMLE que la lámina no tiene.",
};

/** `decision_invalida` según su `detalle`. */
const DETALLE_DECISION_INVALIDA: Readonly<Record<string, string>> = {
  campos: "su decisión no se importó: le faltan datos o alguno es demasiado grande.",
  valores: "su decisión no se importó: alguna cifra aprobada no es un entero entre 0 y 100,000,000.",
  d_siguiente_valor: "su decisión no se importó: el total del año siguiente no es la suma de tiendas actuales y aperturas.",
  gml_fuera_de_lamina: "su decisión no se importó: sus GML no coinciden con los de la lámina en Vector2.",
};
const DECISION_INVALIDA_GENERICA = "su decisión no se importó: no es válida.";

/** Filas de la corrida del prototipo que no se importaron (`tipo: "valores"`, con `n`): «… filas de {esto}». */
const MOTIVO_VALORES: Readonly<Record<string, string>> = {
  lamina_inexistente: "láminas que no existen en Vector2",
  tienda_no_valida: "tiendas que no existen en Vector2 o no son tiendas",
};

const motivoGenerico = (motivo: string): string => `se omitió (motivo no reconocido: «${motivo}»).`;

/**
 * Un omitido en español (§3.5): «Lámina {id}: {texto}» para láminas y decisiones, «Valores: {n} filas de {…} no se importaron.» para la corrida.
 * Un código desconocido no se traga: se muestra con un texto genérico y el código entre comillas.
 */
export function textoOmitido(o: OmitidoImportacion): string {
  if (o.tipo === "valores") {
    const n = typeof o.n === "number" ? o.n : 0;
    const de = MOTIVO_VALORES[o.motivo];
    const filas = plural(n, "fila", "filas");
    return de ? `Valores: ${filas} de ${de} ${n === 1 ? "no se importó" : "no se importaron"}.` : `Valores: ${filas} ${n === 1 ? "omitida" : "omitidas"} (motivo no reconocido: «${o.motivo}»).`;
  }
  let texto: string | undefined;
  if (o.tipo === "lamina") texto = MOTIVO_LAMINA[o.motivo];
  else if (o.tipo === "decision") {
    texto = o.motivo === "decision_invalida" ? (DETALLE_DECISION_INVALIDA[typeof o.detalle === "string" ? o.detalle : ""] ?? DECISION_INVALIDA_GENERICA) : MOTIVO_DECISION[o.motivo];
  }
  const sujeto = o.id ? `Lámina ${o.id}` : o.tipo === "decision" ? "Una decisión" : o.tipo === "lamina" ? "Una lámina" : "Un elemento";
  const extra = o.n !== undefined && o.tipo !== "lamina" && o.tipo !== "decision" ? ` (${formatearNumero(o.n)})` : "";
  return `${sujeto}: ${texto ?? motivoGenerico(o.motivo)}${extra}`;
}
