import { z } from "zod";
import type { Fuente, ParametrosMotorMesa } from "./tipos-api";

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
    /** E1c (R-P4): confirma aprobar una lámina con el aviso `ajustes_otra_composicion` (si falta, `409 composicion_sin_confirmar`). */
    confirmo_composicion: z.boolean().optional(),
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

// ─── Importador «solo decisiones» (ficha E1c «Láminas desde Vector2», §3.2): el navegador lee el archivo y manda los documentos tal cual ───

/** Tope de decisiones por importación (§6.4 e I-1 de la auditoría de la 0044). */
export const MAX_LAMINAS_IMPORTAR = 400;
const MAX_TIENDAS_PROTOTIPO = 40;
const MAX_AGRUPACIONES_PROTOTIPO = 30;
const MAX_GRUPOS_PROTOTIPO = 60;
const acotado = <T extends z.ZodType<Record<string, unknown>>>(r: T, max: number, que: string) =>
  r.refine((o) => Object.keys(o).length <= max, { message: `Hay más de ${max} ${que}.` });

/** Código de las incidencias del archivo que la ruta responde con `400 archivo_no_admitido` (años mezclados o mal formados, R-I10). */
export const CODIGO_ARCHIVO_NO_ADMITIDO = "archivo_no_admitido";
export const MENSAJE_ANIOS_DOCUMENTO = "Las claves de año del documento no son de un año y el siguiente (d{aa}/c{aa} y d{aa+1}/p{aa+1}).";

const fuenteProto = z.enum(FUENTES, "La fuente del prototipo no es válida.");
const cifraProto = z.int("Las cifras del prototipo son enteros.").min(0, "Las cifras del prototipo no son negativas.").max(MAX_TOTAL_MESA, "La cifra es demasiado grande.");
const cierreProto = z.strictObject({ src: fuenteProto, val: cifraProto }, estricto);
const siguienteProto = z.strictObject({ src: fuenteProto, tiendas: cifraProto, benavides: cifraProto, val: cifraProto }, estricto);
const ajustesProto = acotado(z.record(z.string().max(10), cifraProto), MAX_TIENDAS_PROTOTIPO, "tiendas ajustadas");
const fechaProto = z.iso.datetime({ offset: true, message: "La fecha del prototipo no es válida." });

const CLAVE_D = /^d(\d{2})$/;
const CLAVE_C = /^c(\d{2})$/;
const CLAVE_P = /^p(\d{2})$/;
/** Un `d{aa}` del año siguiente trae `tiendas` y `benavides`; el del cierre, solo `src` y `val`. */
const esSiguienteProto = (v: unknown): boolean => v !== null && typeof v === "object" && ("tiendas" in v || "benavides" in v);

const formaDecision = {
  /** El navegador lo toma de la clave del archivo único o del nombre del archivo suelto (I1: los documentos no traen id). */
  id: slugLamina,
  gen: z.string().max(40).optional(),
  mundo: z.string().max(80).optional(),
  titulo: z.string().max(80).optional(),
  tiendas: acotado(z.record(z.string().max(4), ajustesProto), 4, "claves de tiendas").optional(),
  mix: acotado(z.record(z.string().max(60), pct), MAX_AGRUPACIONES_PROTOTIPO, "agrupaciones fijadas").optional(),
  eqmix: acotado(z.record(z.string().max(60), pct), MAX_GRUPOS_PROTOTIPO, "grupos fijados").optional(),
  nota: z.string().max(1000).optional(),
  por: z.string().max(64).optional(),
  at: fechaProto.optional(),
  ajustado_por: z.string().max(64).optional(),
  ajustado_at: fechaProto.optional(),
  nota_split: z.string().max(300).optional(),
};
const CLAVES_FIJAS = new Set(Object.keys(formaDecision));

/** Lo que el servidor usa de un documento: las claves de año ya leídas por patrón (`aa` = año del cierre en dos cifras). */
export type DecisionPrototipo = {
  id: string;
  gen: string | null;
  mundo: string | null;
  titulo: string | null;
  /** Año del cierre en dos cifras (`d{aa}`/`c{aa}`); `null` si el documento no trae ninguna clave de año. */
  aa: number | null;
  cierre: { fuente: Fuente; valor: number } | null;
  siguiente: { fuente: Fuente; tiendas: number; benavides: number; valor: number } | null;
  /** Ajustes por código de tienda (`c{aa}` y `p{aa+1}`), solo lo que el prototipo ajustó. */
  ajustes: { cierre: Record<string, number>; siguiente: Record<string, number> };
  mix: Record<string, number>;
  eqmix: Record<string, number>;
  nota: string | null;
  por: string | null;
  at: string | null;
  ajustado_por: string | null;
  ajustado_at: string | null;
  nota_split: string | null;
};

/**
 * Un documento de decisión del prototipo (E1a/E1b) con sus claves de año LEÍDAS POR PATRÓN, nunca fijas (R-I10): cierre `d{aa}` y `tiendas.c{aa}`,
 * siguiente `d{aa+1}` (el que trae `tiendas` y `benavides`) y `tiendas.p{aa+1}`. Una clave que no es de la forma ni conocida se rechaza; claves de
 * años que no son `aa` y `aa+1` → incidencia con `params.codigo = archivo_no_admitido`. Sale la forma canónica `DecisionPrototipo`.
 */
export const decisionPrototipo = z
  .looseObject(formaDecision)
  .superRefine((d, ctx) => {
    const raro = (path: (string | number)[], message: string, codigo?: string) => ctx.addIssue({ code: "custom", path, message, ...(codigo ? { params: { codigo } } : {}) });
    const cierres = new Set<number>();
    const siguientes = new Set<number>();
    for (const [k, v] of Object.entries(d)) {
      if (CLAVES_FIJAS.has(k)) continue;
      const m = CLAVE_D.exec(k);
      if (!m) {
        raro([k], `Dato desconocido: el documento lleva una clave que no existe (${k}).`);
        continue;
      }
      const sig = esSiguienteProto(v);
      const r = (sig ? siguienteProto : cierreProto).safeParse(v);
      if (!r.success) {
        const p = r.error.issues[0];
        raro([k, ...((p?.path ?? []) as (string | number)[])], p?.message ?? "Dato inválido.");
        continue;
      }
      (sig ? siguientes : cierres).add(Number(m[1]));
    }
    for (const k of Object.keys(d.tiendas ?? {})) {
      const c = CLAVE_C.exec(k);
      const p = CLAVE_P.exec(k);
      if (c) cierres.add(Number(c[1]));
      else if (p) siguientes.add(Number(p[1]));
      else raro(["tiendas", k], `Dato desconocido: las tiendas llevan una clave que no existe (${k}).`);
    }
    const anios = new Set([...cierres, ...[...siguientes].map((x) => x - 1)]);
    if (cierres.size > 1 || siguientes.size > 1 || anios.size > 1) raro([], MENSAJE_ANIOS_DOCUMENTO, CODIGO_ARCHIVO_NO_ADMITIDO);
  })
  .transform((d): DecisionPrototipo => {
    let aa: number | null = null;
    let cierre: DecisionPrototipo["cierre"] = null;
    let siguiente: DecisionPrototipo["siguiente"] = null;
    for (const [k, v] of Object.entries(d)) {
      const m = CLAVE_D.exec(k);
      if (!m || CLAVES_FIJAS.has(k)) continue;
      if (esSiguienteProto(v)) {
        const x = siguienteProto.parse(v);
        siguiente = { fuente: x.src, tiendas: x.tiendas, benavides: x.benavides, valor: x.val };
        aa ??= Number(m[1]) - 1;
      } else {
        const x = cierreProto.parse(v);
        cierre = { fuente: x.src, valor: x.val };
        aa = Number(m[1]);
      }
    }
    const ajustes: DecisionPrototipo["ajustes"] = { cierre: {}, siguiente: {} };
    for (const [k, v] of Object.entries(d.tiendas ?? {})) {
      const c = CLAVE_C.exec(k);
      const p = CLAVE_P.exec(k);
      if (c) {
        ajustes.cierre = { ...v };
        aa ??= Number(c[1]);
      } else if (p) {
        ajustes.siguiente = { ...v };
        aa ??= Number(p[1]) - 1;
      }
    }
    return {
      id: d.id,
      gen: d.gen ?? null,
      mundo: d.mundo ?? null,
      titulo: d.titulo ?? null,
      aa,
      cierre,
      siguiente,
      ajustes,
      mix: { ...(d.mix ?? {}) },
      eqmix: { ...(d.eqmix ?? {}) },
      nota: d.nota ?? null,
      por: d.por ?? null,
      at: d.at ?? null,
      ajustado_por: d.ajustado_por ?? null,
      ajustado_at: d.ajustado_at ?? null,
      nota_split: d.nota_split ?? null,
    };
  });
/** El documento tal como lo manda el navegador (claves de año por patrón). */
export type DocumentoDecision = z.input<typeof decisionPrototipo>;

/** El primer id que se repite en la lista, o `null` (los valores del importador se guardan por id de decisión: uno repetido mezclaría dos láminas). */
function idRepetido(ids: readonly string[]): string | null {
  const vistos = new Set<string>();
  for (const id of ids) {
    if (vistos.has(id)) return id;
    vistos.add(id);
  }
  return null;
}

/**
 * `POST /api/mesa/importar` y `/previsualizar` (§3.2). `asignaciones` manda sobre la resolución automática: `gmls = null` = no importar; un solo
 * `propio` (el GML de la lámina) y, si va, un `mal_clasificado` (destino = ese propio). Sin asignación, el servidor aplica la resolución y [D9].
 */
export const importarDecisionesSchema = z.strictObject(
  {
    simular: z.boolean(),
    huella_previa: z.string().length(64, "La huella de la vista previa no es válida.").optional(),
    archivo: z.strictObject({ nombre: z.string().min(1).max(200), huella: z.string().length(64) }, estricto),
    decisiones: z
      .array(decisionPrototipo)
      .min(1, "El archivo no trae decisiones.")
      .max(MAX_LAMINAS_IMPORTAR, `Se importan hasta ${MAX_LAMINAS_IMPORTAR} decisiones a la vez.`)
      .superRefine((ds, c) => {
        const rep = idRepetido(ds.map((d) => d.id));
        if (rep !== null) c.addIssue({ code: "custom", message: `Hay dos decisiones con el id «${rep}»: cada decisión va una sola vez.` });
      }),
    /** `por ∪ ajustado_por` → perfil admin o planner. */
    usuarios: z.array(z.strictObject({ por: z.string().max(64), perfil_id: uuid }, estricto)).max(20),
    asignaciones: z
      .array(
        z.strictObject(
          {
            decision_id: slugLamina,
            gmls: z
              .array(z.strictObject({ gml_id: uuid, rol: z.enum(["propio", "mal_clasificado"], "El rol del GML es propio o mal_clasificado.") }, estricto))
              .min(1)
              .max(5)
              .nullable()
              .refine((g) => g === null || g.filter((x) => x.rol === "propio").length === 1, { message: "Cada asignación lleva exactamente un GML propio." })
              .refine((g) => g === null || new Set(g.map((x) => x.gml_id)).size === g.length, { message: "Un GML va una sola vez en la asignación." }),
          },
          estricto
        )
      )
      .max(MAX_LAMINAS_IMPORTAR)
      .superRefine((as, c) => {
        const rep = idRepetido(as.map((a) => a.decision_id));
        if (rep !== null) c.addIssue({ code: "custom", message: `Hay dos asignaciones para la decisión «${rep}»: cada decisión se asigna una sola vez.` });
      })
      .default([]),
  },
  estricto
);
export type ImportarDecisionesCuerpo = z.infer<typeof importarDecisionesSchema>;

// ─── E1c · catálogo desde Vector2, deshacer y «Darle lámina propia» (ficha «Láminas desde Vector2», §3.2) ───

/** Umbral de lámina propia (u vendidas en tiendas en `Y−1`): confirmado por Javier (2026-12-02); el campo del catálogo SIEMPRE arranca aquí. */
export const UMBRAL_LAMINA_PROPIA = 500;
const umbralLamina = z.int("Escribe un número entero de 100 en adelante.").min(100, "El umbral mínimo es 100 u.").max(100_000, "El umbral máximo es 100 000 u.");
const huella64 = z.string().length(64, "La huella de la vista previa no es válida.");

/** GML «por crecimiento en Y» que el admin DESMARCÓ (salen premarcados; R-C11). Va también en la vista previa: entra en su huella. */
const excluirCrecimiento = z.array(uuid).max(400, "Se desmarcan hasta 400 GML a la vez.").default([]);
export const catalogoSchema = z.strictObject({ anio: anioMesa.optional(), umbral: umbralLamina.default(UMBRAL_LAMINA_PROPIA), excluir_crecimiento: excluirCrecimiento }, estricto);
export type CatalogoCuerpo = z.infer<typeof catalogoSchema>;
export const crearCatalogoSchema = z.strictObject(
  {
    anio: anioMesa.optional(),
    umbral: umbralLamina.default(UMBRAL_LAMINA_PROPIA),
    huella_previa: huella64,
    confirmo: z.literal(true, "Marca «Revisé la vista previa»."),
    excluir_crecimiento: excluirCrecimiento,
  },
  estricto
);
export type CrearCatalogoCuerpo = z.infer<typeof crearCatalogoSchema>;
export const deshacerCatalogoSchema = z.strictObject(
  {
    anio: anioMesa.optional(),
    simular: z.boolean(),
    /** Sin `lamina_ids`: todas las deshacibles. */
    lamina_ids: z.array(slugLamina).max(400, "Se deshacen hasta 400 láminas a la vez.").optional(),
    huella_previa: huella64.optional(),
  },
  estricto
);
export type DeshacerCatalogoCuerpo = z.infer<typeof deshacerCatalogoSchema>;
/** «Darle lámina propia» (§5.3): un GML de una «Otras». */
export const laminaPropiaSchema = z.strictObject(
  { anio: anioMesa, gml_id: uuid, version_vista: z.int().min(0), confirmo_ajustes: z.boolean().default(false) },
  estricto
);
export type LaminaPropiaCuerpo = z.infer<typeof laminaPropiaSchema>;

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
