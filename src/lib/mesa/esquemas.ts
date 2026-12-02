import { z } from "zod";
import type { ParametrosMotorMesa } from "./tipos-api";

/**
 * Esquemas zod de la mesa de decisión (ficha 07j, §3.3). AUTOCONTENIDO (solo importa zod y los tipos de `tipos-api.ts`): lo usan la pantalla, el
 * importador del navegador y los handlers. Mensajes en castellano llano. La query string se lee con `leerConsultaDireccion` (un parámetro repetido
 * da `400`); los cuerpos con `leerCuerpo`. Lo que depende de los datos (que la corrida sea la vigente, que la tienda sea editable, que las cifras
 * vistas sigan siendo las de hoy) lo valida el servicio.
 */

/** `MAX_TOTAL` de M7 (`src/lib/proyeccion/tipos-api.ts`): se repite para que este archivo no importe nada (una prueba comprueba que coinciden). */
export const MAX_TOTAL_MESA = 100_000_000;
export const MAX_NOTA_MESA = 1000;
export const MIN_NOTA_MESA = 10;
/** Celdas de ajuste por petición (cierre + siguiente). */
export const MAX_CELDAS_AJUSTE = 60;
/** Tolerancia de «el mix suma 100» al aprobar. */
export const TOLERANCIA_MIX = 0.05;

export const FUENTES = ["claudio", "vector2", "luis", "manual"] as const;
export const GRUPOS_PANTALLA = ["hombre", "mujer", "infantil"] as const;
export const FILTROS_ESTADO = ["todas", "pendientes", "aprobadas", "con_luis"] as const;

/** Un parámetro o un campo que no existe se rechaza. */
const estricto = {
  error: (iss: { code?: string; keys?: string[] }) => (iss.code === "unrecognized_keys" ? `Dato desconocido: la petición lleva un campo que no existe (${(iss.keys ?? []).join(", ")}).` : undefined),
};

const uuid = z.uuid("Un identificador no es válido.").toLowerCase();
export const slugLamina = z
  .string("Falta el identificador de la lámina.")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "El identificador de la lámina solo admite minúsculas, dígitos y guiones.")
  .max(80, "El identificador de la lámina es demasiado largo.");
const entero = z.int("Escribe un número entero de 0 en adelante.").min(0, "Escribe un número entero de 0 en adelante.").max(MAX_TOTAL_MESA, "La cifra es demasiado grande.");
/** El servidor redondea a 0,1. */
const pct = z.number("El mix debe ser un número.").min(0, "El mix va de 0 a 100.").max(100, "El mix va de 0 a 100.");
export const anioMesa = z.int("El año no es válido.").min(2024, "El año no es válido.").max(2100, "El año no es válido.");
const nota = z.string().trim().max(MAX_NOTA_MESA, `La nota admite hasta ${MAX_NOTA_MESA} caracteres.`);

// ─── Parámetros del motor (§5.1.4) ───

const mes = z.int().min(1).max(12);
const formaParametros = {
  K: z.number().gt(0).max(100_000),
  k: z.number().gt(0).max(100_000),
  K_resto: z.number().gt(0).max(100_000),
  ritmo_min: z.number().min(0.01).max(20),
  ritmo_max: z.number().min(0.01).max(20),
  mes_inicio_ritmo: mes,
  ts_ambito: z.enum(["red", "genero"]),
  umbral_anualizar: z.number().min(0).max(100_000),
  ventana_anualizar: z.enum(["temporada", "anual"]),
  peso_anualizar: z.enum(["red_gml", "red_temporada"]),
  anualizar_cierre: z.boolean(),
  meses_verano: z.tuple([mes, mes]),
  corr_inv: z.discriminatedUnion("fuente", [
    z.strictObject({ fuente: z.literal("motor") }),
    z.strictObject({ fuente: z.literal("m6") }),
    z.strictObject({ fuente: z.literal("manual"), valor: z.number().min(0.3).max(1.5) }),
  ]),
  corr_inv_en_cierre: z.boolean(),
  meses_ventana_corta: z.int().min(1).max(4),
  ritmo_nueva: z.enum(["resto_red", "ritmo_red"]),
  redondeo: z.enum(["mitad_arriba", "banquero"]),
  umbral_otras: z.strictObject({ adultos: z.number().min(0).max(100_000), infantil: z.number().min(0).max(100_000) }),
};

export const parametrosMotorSchema = z
  .strictObject(formaParametros, estricto)
  .refine((p) => p.ritmo_min < p.ritmo_max, { message: "El ritmo mínimo debe ser menor que el máximo.", path: ["ritmo_min"] })
  .refine((p) => p.meses_verano[0] <= p.meses_verano[1], { message: "La ventana de verano va de un mes a otro posterior.", path: ["meses_verano"] });

/** Parcial (los refinamientos cruzados se comprueban con `parametrosMotorSchema` sobre los parámetros ya fusionados con los vigentes). */
export const parametrosMotorParcialSchema = z.strictObject(formaParametros, estricto).partial();

// Comprobación de tipos: el esquema produce exactamente `ParametrosMotorMesa`.
type _ParametrosIguales = z.infer<typeof parametrosMotorSchema> extends ParametrosMotorMesa
  ? ParametrosMotorMesa extends z.infer<typeof parametrosMotorSchema>
    ? true
    : never
  : never;
const _parametrosIguales: _ParametrosIguales = true;
void _parametrosIguales;

// ─── Ajustes, aprobar, retirar (§3.3) ───

const ajustesTiendas = z
  .strictObject(
    {
      /** `null` = vuelve a la propuesta. */
      cierre: z.record(uuid, entero.nullable()),
      /** Incluye la apertura (Benavides). */
      siguiente: z.record(uuid, entero.nullable()),
    },
    estricto
  )
  .refine((t) => Object.keys(t.cierre).length + Object.keys(t.siguiente).length <= MAX_CELDAS_AJUSTE, {
    message: `Se pueden ajustar hasta ${MAX_CELDAS_AJUSTE} celdas a la vez.`,
  });

/**
 * El cuerpo de ajustar y aprobar lleva el ESTADO COMPLETO de los ajustes de la lámina (no un cambio sobre lo guardado): lo que no viene vuelve a la
 * propuesta, y un `null` también. Así la versión vista basta para detectar a otra persona.
 */
export const ajustesSchema = z.strictObject(
  {
    anio: anioMesa,
    version_vista: z.int().min(0),
    corrida_id: uuid,
    proyeccion_id: uuid.nullable(),
    tiendas: ajustesTiendas,
    mix: z.record(uuid, pct.nullable()),
    eqmix: z.record(uuid, pct.nullable()).optional(),
    nota: nota.nullable(),
    modo: z.enum(["borrador", "reaprobar"]).default("borrador"),
  },
  estricto
);
export type AjustesCuerpo = z.infer<typeof ajustesSchema>;

/** `valor_manual`: tiendas actuales (sin aperturas). */
const decisionAnio = z.strictObject({ fuente: z.enum(FUENTES, "Elige de dónde sale la cifra."), valor_manual: entero.nullable() }, estricto);
const visto = z.strictObject({ claudio: entero.nullable(), vector2: entero.nullable(), luis: entero.nullable() }, estricto);

const aprobarForma = z.strictObject(
  {
    anio: anioMesa,
    version_vista: z.int().min(0),
    corrida_id: uuid,
    proyeccion_id: uuid.nullable(),
    tiendas: ajustesTiendas,
    mix: z.record(uuid, pct.nullable()),
    eqmix: z.record(uuid, pct.nullable()).optional(),
    cierre: decisionAnio,
    siguiente: decisionAnio,
    /** Lo que vio quien aprueba; `aperturas[t] = null` = sin Vector2 de esa apertura (I7). */
    visto: z.strictObject({ cierre: visto, siguiente: visto, aperturas: z.record(uuid, entero.nullable()) }, estricto),
    nota: nota.nullable(),
  },
  estricto
);

export const MENSAJE_VALOR_MANUAL = "Escribe la otra cifra.";
export const MENSAJE_NOTA_REQUERIDA = `Con otra cifra (o al retirar) la nota es obligatoria: al menos ${MIN_NOTA_MESA} caracteres.`;

/**
 * El contrato completo de aprobar (lo valida también la pantalla): «Otra cifra» exige valor y nota de 10 o más. La ruta lee el cuerpo con
 * `aprobarCuerpoSchema` y el servicio devuelve los códigos `valor_manual_requerido` y `nota_requerida` (`leerCuerpo` no propaga el código de un `issue`).
 */
export const aprobarLaminaSchema = aprobarForma.superRefine((v, ctx) => {
  for (const anio of ["cierre", "siguiente"] as const) {
    if (v[anio].fuente === "manual" && v[anio].valor_manual === null) ctx.addIssue({ code: "custom", path: [], message: MENSAJE_VALOR_MANUAL, params: { codigo: "valor_manual_requerido" } });
  }
  if ((v.cierre.fuente === "manual" || v.siguiente.fuente === "manual") && (v.nota ?? "").length < MIN_NOTA_MESA) {
    ctx.addIssue({ code: "custom", path: [], message: MENSAJE_NOTA_REQUERIDA, params: { codigo: "nota_requerida" } });
  }
});
export const aprobarCuerpoSchema = aprobarForma;
export type AprobarCuerpo = z.infer<typeof aprobarForma>;

export const retirarSchema = z.strictObject(
  {
    anio: anioMesa,
    version_vista: z.int().min(0),
    nota: z.string(MENSAJE_NOTA_REQUERIDA).trim().min(MIN_NOTA_MESA, MENSAJE_NOTA_REQUERIDA).max(MAX_NOTA_MESA, `La nota admite hasta ${MAX_NOTA_MESA} caracteres.`),
  },
  estricto
);
/**
 * Lo que lee la ruta de retirar: la nota corta o ausente no se corta en zod (saldría «nota: …» y sin código) sino en el servicio, que responde
 * `400 nota_requerida` con el mensaje de siempre, como aprobar. `retirarSchema` sigue siendo el contrato completo (lo valida la pantalla).
 */
export const retirarCuerpoSchema = z.strictObject(
  {
    anio: anioMesa,
    version_vista: z.int().min(0),
    nota: nota.nullable().optional(),
  },
  estricto
);
export type RetirarCuerpo = z.infer<typeof retirarCuerpoSchema>;

/** Parámetros distintos de los vigentes ⇒ solo admin [D8] (lo decide el servicio con el rol de la sesión). */
export const corridaSchema = z.strictObject({ anio: anioMesa, parametros: parametrosMotorParcialSchema.optional() }, estricto);
export type CorridaCuerpo = z.infer<typeof corridaSchema>;

/** `PATCH /api/mesa/laminas/[id]`: cambiar la composición es E3. `activo` solo admin. */
export const editarLaminaSchema = z
  .strictObject(
    {
      nota: z.string().trim().max(300, "La nota de la lámina admite hasta 300 caracteres.").nullable().optional(),
      orden: z.int().min(-100_000).max(100_000).nullable().optional(),
      activo: z.boolean().optional(),
    },
    estricto
  )
  .refine((v) => v.nota !== undefined || v.orden !== undefined || v.activo !== undefined, { message: "No hay nada que cambiar." });
export type EditarLaminaCuerpo = z.infer<typeof editarLaminaSchema>;

// ─── Escritura (E2: se fijan aquí para que la pantalla conozca el contrato) ───

/**
 * Láminas en «Deriva» (escritas con la aprobación vigente y cambiadas después en Por línea) que quien escribe marca para reescribir (ficha §4.7.1 y
 * §5.8). Lo puede marcar un planner: sobrescribir cifras fijadas a mano por OTRA persona sigue siendo de admin ([D4]). Sin repetidos, hasta 250.
 */
const incluirDeriva = z
  .array(slugLamina)
  .max(250)
  .refine((ls) => new Set(ls).size === ls.length, { message: "Una lámina aparece dos veces en «incluir_deriva»." })
  .default([]);
export const simularEscrituraSchema = z.strictObject(
  { proyeccion_id: uuid, laminas: z.union([z.literal("pendientes"), z.array(slugLamina).min(1).max(250)]), incluir_deriva: incluirDeriva },
  estricto
);
export const escribirSchema = z.strictObject(
  {
    confirmacion_id: uuid,
    lote_id: uuid,
    proyeccion_id: uuid,
    huella_simulacion: z.string().length(64),
    laminas: z
      .array(z.strictObject({ lamina_id: slugLamina, decision_id: uuid, sobrescribir_manual: z.enum(["no", "propias", "todas"]) }, estricto))
      .min(1)
      .max(60)
      .refine((ls) => new Set(ls.map((l) => l.lamina_id)).size === ls.length, { message: "Una lámina aparece dos veces en la tanda." }),
    gml_ids: z.array(uuid).min(1).max(200),
    /** La huella de cada GML de cada lámina que se escribe en la tanda (`unidades[].huella` de la vista previa): la tanda compara solo lo suyo. */
    huellas: z.array(z.strictObject({ lamina_id: slugLamina, gml_id: uuid, huella: z.string().length(64) }, estricto)).min(1).max(400),
    /** Las mismas que la vista previa (`simular`): una lámina en «Deriva» solo se escribe si viene aquí. Se manda igual en todas las tandas. */
    incluir_deriva: incluirDeriva,
    confirmo: z.literal(true),
    nota: z.string().trim().max(300).nullable(),
  },
  estricto
);
/** `POST /api/mesa/lotes/[loteId]/deshacer`: el lote nuevo (`revertir_mesa`) lo genera el navegador; `simular` cuenta sin escribir. */
export const deshacerSchema = z.strictObject({ lote_id: uuid, confirmacion_id: uuid, simular: z.boolean() }, estricto);
export const adoptarSchema = z.strictObject(
  {
    confirmacion_id: uuid,
    lote_id: uuid,
    proyeccion_id: uuid,
    huella_simulacion: z.string().length(64),
    laminas: z
      .array(z.strictObject({ lamina_id: slugLamina, decision_id: uuid }, estricto))
      .min(1)
      .max(250)
      .refine((ls) => new Set(ls.map((l) => l.lamina_id)).size === ls.length, { message: "Una lámina aparece dos veces en la adopción." }),
  },
  estricto
);

// ─── Importador (§3.3): el navegador lee los JSON y manda solo lo tipado ───

/** Topes de tamaño del importador (§6.4 e I-1 de la auditoría de la 0044): láminas y decisiones ≤ 400; cada mapa por tienda, agrupación o grupo, acotado. */
export const MAX_LAMINAS_IMPORTAR = 400;
export const MAX_DECISIONES_IMPORTAR = 400;
const MAX_TIENDAS_PROTOTIPO = 40;
const MAX_AGRUPACIONES_PROTOTIPO = 30;
const MAX_GRUPOS_PROTOTIPO = 60;
const acotado = <T extends z.ZodType<Record<string, unknown>>>(r: T, max: number, que: string) =>
  r.refine((o) => Object.keys(o).length <= max, { message: `Hay más de ${max} ${que}.` });

const tiendaPrototipo = z.strictObject({
  l25: z.int().nullable(),
  h: z.array(z.int().nullable()).length(4),
  f26: z.int().nullable(),
  c26: z.int().nullable(),
  p27: z.int().nullable(),
  s26: z.number().nullable(),
  mg: z.number().nullable().optional(),
});

/** `sk` y `skd` del prototipo NO se importan (se recalculan en vivo); `ag` SÍ: es la base con que el prototipo calculó el mix de lo aprobado (B1). */
export const laminaPrototipo = z.strictObject({
  id: slugLamina,
  gen: z.enum(["HOMBRE", "MUJER", "INFANTIL"]),
  title: z.string().min(1).max(80),
  mundo: z.string().max(80),
  gmls: z.array(z.string().min(1).max(160)).min(1).max(200),
  note: z.string().max(300).nullable(),
  luis: z.strictObject({ p25: z.int().nullable(), pytd: z.int().nullable(), p26: z.int().nullable(), p27: z.int().nullable() }).nullable(),
  /** Solo para comparar en la vista previa (y guardarlo en `fuentes_vistas`). */
  v2: z.strictObject({ d26: z.int(), d27: z.int(), d512: z.int(), q26: z.int() }),
  st: acotado(z.record(z.string().max(10), tiendaPrototipo), MAX_TIENDAS_PROTOTIPO, "tiendas en una lámina"),
  /** Venta por agrupación `[Y−2, Y−1, Y]` que vio el prototipo. */
  ag: acotado(z.record(z.string().max(60), z.tuple([z.int(), z.int(), z.int()])), MAX_AGRUPACIONES_PROTOTIPO, "agrupaciones en una lámina"),
  /** `det` es texto libre, no equivalencias (I2). */
  eq: z
    .strictObject({
      titulo: z.string().max(80),
      rows: acotado(z.record(z.string().max(60), z.array(z.int()).length(3)), MAX_GRUPOS_PROTOTIPO, "grupos de GMLE en una lámina"),
      det: acotado(z.record(z.string().max(60), z.string().max(300)), MAX_GRUPOS_PROTOTIPO, "grupos de GMLE en una lámina"),
    })
    .nullable(),
});
export type LaminaPrototipo = z.infer<typeof laminaPrototipo>;

/** Los documentos del prototipo NO traen id (I1): `normalizarDecision` lo toma del nombre del archivo y lo valida con el slug. */
export const decisionPrototipo = z.strictObject({
  id: slugLamina,
  tiendas: z.strictObject({
    c26: acotado(z.record(z.string().max(10), z.int().min(0)), MAX_TIENDAS_PROTOTIPO, "tiendas ajustadas"),
    p27: acotado(z.record(z.string().max(10), z.int().min(0)), MAX_TIENDAS_PROTOTIPO, "tiendas ajustadas"),
  }),
  mix: acotado(z.record(z.string().max(60), pct), MAX_AGRUPACIONES_PROTOTIPO, "agrupaciones fijadas").optional(),
  eqmix: acotado(z.record(z.string().max(60), pct), MAX_GRUPOS_PROTOTIPO, "grupos fijados").optional(),
  d26: z.strictObject({ src: z.enum(FUENTES), val: z.int().min(0) }).optional(),
  d27: z.strictObject({ src: z.enum(FUENTES), tiendas: z.int().min(0), benavides: z.int().min(0), val: z.int().min(0) }).optional(),
  nota: z.string().max(1000).optional(),
  por: z.string().max(64).optional(),
  at: z.iso.datetime({ offset: true }).optional(),
  ajustado_por: z.string().max(64).optional(),
  ajustado_at: z.iso.datetime({ offset: true }).optional(),
  nota_split: z.string().max(300).optional(),
  gen: z.string().max(40).optional(),
  titulo: z.string().max(80).optional(),
  mundo: z.string().max(80).optional(),
});
export type DecisionPrototipo = z.infer<typeof decisionPrototipo>;

export const metaPrototipo = z.strictObject({ corte: z.iso.date(), stores: z.array(z.tuple([z.string().max(10), z.string().max(80)])).max(20) });
export type MetaPrototipo = z.infer<typeof metaPrototipo>;

export const importarSchema = z.strictObject(
  {
    simular: z.boolean(),
    huella_previa: z.string().length(64).optional(),
    archivo: z.strictObject({ nombre: z.string().min(1).max(200), huella: z.string().length(64) }),
    meta: metaPrototipo,
    laminas: z.array(laminaPrototipo).min(1, "El archivo no trae láminas.").max(MAX_LAMINAS_IMPORTAR, `Se importan hasta ${MAX_LAMINAS_IMPORTAR} láminas a la vez.`),
    decisiones: z.array(decisionPrototipo).max(MAX_DECISIONES_IMPORTAR, `Se importan hasta ${MAX_DECISIONES_IMPORTAR} decisiones a la vez.`),
    /** Cubre `por ∪ ajustado_por`. */
    usuarios: z.array(z.strictObject({ por: z.string().max(64), perfil_id: uuid })).max(20),
    /** A qué mundo va el «mundo vacío» del prototipo (B3); `null` = esos GML quedan no resueltos. */
    mundo_vacio_id: uuid.nullable(),
    /** B5: GML marcados mal clasificados con su destino (nombres del prototipo). */
    mal_clasificados: z.array(z.strictObject({ lamina_id: slugLamina, gml: z.string().max(160), destino_gml: z.string().max(160) })).max(20),
  },
  estricto
);
export type ImportarCuerpo = z.infer<typeof importarSchema>;

// ─── Query strings (§3.1) ───

const anioQuery = z.coerce.number("El año no es válido.").pipe(anioMesa).optional();
const grupoQuery = z.enum(GRUPOS_PANTALLA, "El grupo debe ser hombre, mujer o infantil.");

export const opcionesQuerySchema = z.strictObject({ anio: anioQuery }, estricto);
export const mesaQuerySchema = z.strictObject(
  {
    anio: anioQuery,
    grupo: grupoQuery.default("hombre"),
    estado: z.enum(FILTROS_ESTADO, "El estado debe ser todas, pendientes, aprobadas o con_luis.").default("todas"),
    mundo: uuid.optional(),
    q: z.string().trim().max(80, "La búsqueda es demasiado larga.").optional(),
    proyeccion: uuid.optional(),
  },
  estricto
);
export type MesaQuery = z.infer<typeof mesaQuerySchema>;
export const laminaQuerySchema = z.strictObject({ anio: anioQuery, proyeccion: uuid.optional(), comparar: z.literal("vigente", "Solo se puede comparar con la corrida vigente.").optional() }, estricto);
export type LaminaQuery = z.infer<typeof laminaQuerySchema>;
export const estadoQuerySchema = z.strictObject({ anio: anioQuery, grupo: grupoQuery.optional() }, estricto);
export type EstadoQuery = z.infer<typeof estadoQuerySchema>;
export const versionesQuerySchema = z.strictObject({ anio: anioQuery }, estricto);

// ─── Escritura en la proyección (07j E2, §3.2) ───

export const OBJETIVOS_LINEA_MESA = ["fila_anio", "tienda", "lamina"] as const;
export const TIPOS_LOTE_MESA = ["mesa", "revertir_mesa"] as const;
export const FUENTES_LINEA_MESA = ["mesa", "revertir"] as const;
export const RESULTADOS_LAMINA_MESA = [
  "escrita",
  "escrita_parcial",
  "adoptada",
  "sin_cambios",
  "omitida_manual_ajeno",
  "deshecha",
  "lamina_desactualizada",
  "lamina_por_resolver",
  "vector2_cambio",
  "sin_filas",
  "bloques_distintos",
] as const;

export type SimularEscrituraCuerpo = z.infer<typeof simularEscrituraSchema>;
export type EscribirCuerpo = z.infer<typeof escribirSchema>;
export type AdoptarCuerpo = z.infer<typeof adoptarSchema>;
export type DeshacerCuerpo = z.infer<typeof deshacerSchema>;

/** `GET /api/mesa/escrituras?proyeccion=`. */
export const escriturasQuerySchema = z.strictObject({ proyeccion: uuid }, estricto);
/** `GET /api/mesa/pendientes?proyeccion=` (opcional: sin ella, la proyección en trabajo más reciente). */
export const pendientesQuerySchema = z.strictObject({ proyeccion: uuid.optional() }, estricto);
/** `GET /api/mesa/exportar` (§3.1): sin `grupo`, todas las láminas activas. */
export const exportarQuerySchema = z.strictObject({ anio: anioQuery, grupo: grupoQuery.optional(), proyeccion: uuid.optional() }, estricto);
export type ExportarQuery = z.infer<typeof exportarQuerySchema>;
