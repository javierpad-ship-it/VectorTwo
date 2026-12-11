import { z } from "zod";
import { mesSchema } from "@/lib/intercompany/esquemas";
import { motivoTemporadasInvalidas } from "@/lib/marcas-barrer/temporadas";
import {
  IMI_LIMITE_MAX,
  IMI_LIMITE_MIN,
  MAX_MESES_HORIZONTE,
  MESES_TARJETA_MAX,
  MESES_TARJETA_MIN,
  UMBRAL_CONCILIACION_PCT_MAX,
  UMBRAL_CONCILIACION_U_MAX,
} from "./tipos";
import { INCLUIR_LLEGADAS, SOLO_CONCILIACION, SOLO_FLUJO, type IncluirLlegadas } from "./tipos-api";

/**
 * Esquemas zod del flujo de M8 (ficha 08, secciones 0.5 y 7; `0.13.0`). Los mensajes van en castellano porque `leerCuerpo` y
 * `leerConsulta` los devuelven tal cual a la pantalla. Los rangos de negocio se validan AQUÍ y no en la base (criterio I9). Los
 * meses entran como `aaaa-mm` (o `aaaa-mm-01`) y salen como `aaaa-mm`.
 */

const uuid = (campo: string) => z.uuid(`${campo} debe ser un identificador válido.`);

const decimales = (v: number, n: number) => Math.abs(v * 10 ** n - Math.round(v * 10 ** n)) < 1e-9;

// «Aceptar sugerencia» (`aceptarSugerenciaSchema`) se retiró en 08e (decisión 246): la Conciliación queda de lectura.

// ─── Parámetros ───

const rangoImi = (campo: string) =>
  z
    .number(`${campo} debe ser un número de meses.`)
    .min(IMI_LIMITE_MIN, `${campo} debe estar entre ${IMI_LIMITE_MIN} y ${IMI_LIMITE_MAX} meses.`)
    .max(IMI_LIMITE_MAX, `${campo} debe estar entre ${IMI_LIMITE_MIN} y ${IMI_LIMITE_MAX} meses.`)
    .refine((v) => decimales(v, 1), `${campo} admite un solo decimal.`);

const mesDelAnio = (campo: string) =>
  z
    .number(`${campo} debe ser un mes del 1 al 12.`)
    .int(`${campo} debe ser un mes del 1 al 12.`)
    .min(1, `${campo} debe ser un mes del 1 al 12.`)
    .max(12, `${campo} debe ser un mes del 1 al 12.`);

const rangoTemporada = (nombre: string) =>
  z.object({ desde_mes: mesDelAnio(`El mes inicial de ${nombre}`), hasta_mes: mesDelAnio(`El mes final de ${nombre}`) });

export const temporadasSchema = z
  .object({ verano: rangoTemporada("verano"), invierno: rangoTemporada("invierno") })
  .superRefine((t, ctx) => {
    const motivo = motivoTemporadasInvalidas(t);
    if (motivo) ctx.addIssue({ code: "custom", message: motivo });
  });

export const MENSAJE_RANGO_IMI = "El IMI máximo no puede ser menor que el mínimo.";

/** `PUT /api/flujo/parametros`: la fila es única y se reemplaza entera, así que todos los campos son obligatorios. */
export const parametrosFlujoSchema = z
  .object({
    imi_min: rangoImi("El IMI mínimo"),
    imi_max: rangoImi("El IMI máximo"),
    meses_tarjeta: z
      .number("Los meses de la tarjeta deben ser un número.")
      .int("Los meses de la tarjeta deben ser un número entero.")
      .min(MESES_TARJETA_MIN, `Los meses de la tarjeta deben estar entre ${MESES_TARJETA_MIN} y ${MESES_TARJETA_MAX}.`)
      .max(MESES_TARJETA_MAX, `Los meses de la tarjeta deben estar entre ${MESES_TARJETA_MIN} y ${MESES_TARJETA_MAX}.`),
    extender_horizonte: z.boolean("extender_horizonte debe ser verdadero o falso."),
    temporadas: temporadasSchema,
    umbral_conciliacion_u: z
      .number("El umbral en unidades debe ser un número.")
      .int("El umbral en unidades debe ser un número entero.")
      .min(0, `El umbral en unidades debe estar entre 0 y ${UMBRAL_CONCILIACION_U_MAX}.`)
      .max(UMBRAL_CONCILIACION_U_MAX, `El umbral en unidades debe estar entre 0 y ${UMBRAL_CONCILIACION_U_MAX}.`),
    umbral_conciliacion_pct: z
      .number("El umbral en porcentaje debe ser un número.")
      .min(0, `El umbral en porcentaje debe estar entre 0 y ${UMBRAL_CONCILIACION_PCT_MAX}.`)
      .max(UMBRAL_CONCILIACION_PCT_MAX, `El umbral en porcentaje debe estar entre 0 y ${UMBRAL_CONCILIACION_PCT_MAX}.`)
      .refine((v) => decimales(v, 2), "El umbral en porcentaje admite hasta dos decimales."),
  })
  .refine((v) => v.imi_max >= v.imi_min, { message: MENSAJE_RANGO_IMI, path: ["imi_max"] });
export type ParametrosFlujo = z.infer<typeof parametrosFlujoSchema>;

// ─── Lectura (query string; `leerConsulta` descarta los valores vacíos) ───

const bandera = (campo: string) =>
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === "") return false;
      if (v === "1" || v === "true") return true;
      if (v === "0" || v === "false") return false;
      ctx.addIssue({ code: "custom", message: `${campo} debe ser 1 o 0.` });
      return false;
    });

const filtrosArbol = {
  genero_id: uuid("El género").optional(),
  mundo_id: uuid("El mundo").optional(),
  linea_id: uuid("La línea").optional(),
  mio: bandera("mio"),
};

const mesesTarjeta = z.coerce
  .number("meses debe ser un número.")
  .int("meses debe ser un número entero.")
  .min(MESES_TARJETA_MIN, `meses debe estar entre ${MESES_TARJETA_MIN} y ${MAX_MESES_HORIZONTE}.`)
  .max(MAX_MESES_HORIZONTE, `meses debe estar entre ${MESES_TARJETA_MIN} y ${MAX_MESES_HORIZONTE}.`);

/** `sin_oc`: «1» o ausente = las compras sin OC suman (08j, decisión 468); «0» = solo con OC. Sale como booleano (`true` = suman). */
export const incluyeSinOc = z
  .enum(["0", "1"], "sin_oc debe ser 1 o 0.")
  .optional()
  .transform((v) => v !== "0");

/**
 * `GET /api/flujo` y `GET /api/flujo/huecos`: `?genero_id&mundo_id&linea_id&agrupacion_marca_id&solo=falta|exceso|quiebre|por_confirmar&mio=1&meses=6&sin_oc=0`.
 * `sin_oc` no filtra filas: cambia el cálculo (08j).
 */
export const flujoQuerySchema = z.object({
  ...filtrosArbol,
  agrupacion_marca_id: uuid("La agrupación de marca").optional(),
  solo: z.enum(SOLO_FLUJO, "solo debe ser falta, exceso, quiebre o por_confirmar.").optional(),
  meses: mesesTarjeta.optional(),
  sin_oc: incluyeSinOc,
});
export type FlujoQuery = z.infer<typeof flujoQuerySchema>;

/** `GET /api/flujo/fila?gml_id&equivalencia_id&agrupacion_marca_id&sin_oc=0`. */
export const filaQuerySchema = z.object({
  gml_id: uuid("El nodo género-mundo-línea"),
  equivalencia_id: uuid("La equivalencia").optional(),
  agrupacion_marca_id: uuid("La agrupación de marca"),
  sin_oc: incluyeSinOc,
});
export type FilaQuery = z.infer<typeof filaQuerySchema>;

/** `GET /api/flujo/conciliacion?periodo=aaaa-mm&genero_id&mundo_id&linea_id&solo=…&mio=1`; sin `periodo`, el último mes publicado. */
export const conciliacionQuerySchema = z.object({
  periodo: mesSchema.optional(),
  ...filtrosArbol,
  solo: z
    .enum(SOLO_CONCILIACION, "solo debe ser sin_registrar, sin_respaldo, entregas_vencidas o por_confirmar.")
    .optional(),
});
export type ConciliacionQuery = z.infer<typeof conciliacionQuerySchema>;

// ─── Llegadas (08h T3b, §3.2) ───

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esUuid = (x: string) => UUID_RE.test(x);

/**
 * El grupo de los totales por género, mundo y línea (la clave de `totalesPorGrupo`): `genero:<genero_id>`, `mundo:<genero_id>|<mundo_id>` o
 * `linea:<id>` (el id de la línea del árbol o el del nodo género-mundo-línea) o `linea:<genero_id>|<mundo_id>|<linea_id>` (el GML exacto).
 */
export type GrupoLlegadas =
  | { nivel: "genero"; genero_id: string }
  | { nivel: "mundo"; genero_id: string; mundo_id: string }
  | { nivel: "linea"; id: string }
  | { nivel: "linea"; genero_id: string; mundo_id: string; linea_id: string };

/** `null` si el texto no es un grupo válido. */
export function leerGrupoLlegadas(texto: string): GrupoLlegadas | null {
  const i = texto.indexOf(":");
  if (i <= 0) return null;
  const nivel = texto.slice(0, i);
  const ids = texto.slice(i + 1).split("|");
  if (!ids.every(esUuid)) return null;
  if (nivel === "genero" && ids.length === 1) return { nivel, genero_id: ids[0] };
  if (nivel === "mundo" && ids.length === 2) return { nivel, genero_id: ids[0], mundo_id: ids[1] };
  if (nivel === "linea" && ids.length === 1) return { nivel, id: ids[0] };
  if (nivel === "linea" && ids.length === 3) return { nivel, genero_id: ids[0], mundo_id: ids[1], linea_id: ids[2] };
  return null;
}

const MENSAJE_GRUPO = "El grupo debe ser genero:<id>, mundo:<género>|<mundo> o linea:<id> (o linea:<género>|<mundo>|<línea>).";
const MENSAJE_INCLUIR = `incluir admite ${INCLUIR_LLEGADAS.join(", ")}, separados por comas.`;

/**
 * `GET /api/flujo/llegadas`: los MISMOS filtros de la lista (`flujoQuerySchema`; `sin_oc` se acepta y no cambia nada: las llegadas salen
 * siempre del modo por defecto, 08j) más, opcionales, `grupo`, una fila (`gml_id` +
 * `agrupacion_marca_id` + `equivalencia_id`) e `incluir` (lista separada por comas). Con `gml_id`, `agrupacion_marca_id` es obligatorio.
 */
export const llegadasQuerySchema = flujoQuerySchema
  .extend({
    grupo: z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (v === undefined) return undefined;
        const g = leerGrupoLlegadas(v);
        if (!g) ctx.addIssue({ code: "custom", message: MENSAJE_GRUPO });
        return g ?? undefined;
      }),
    gml_id: uuid("El nodo género-mundo-línea").optional(),
    equivalencia_id: uuid("La equivalencia").optional(),
    incluir: z
      .string()
      .optional()
      .transform((v, ctx): IncluirLlegadas[] => {
        if (v === undefined) return [];
        const partes = v.split(",").map((x) => x.trim()).filter((x) => x !== "");
        const validas = partes.filter((x): x is IncluirLlegadas => (INCLUIR_LLEGADAS as readonly string[]).includes(x));
        if (validas.length !== partes.length) ctx.addIssue({ code: "custom", message: MENSAJE_INCLUIR });
        return [...new Set(validas)];
      }),
  })
  .refine((q) => q.gml_id === undefined || q.agrupacion_marca_id !== undefined, { message: "Para pedir las llegadas de una fila indica también la agrupación de marca.", path: ["agrupacion_marca_id"] })
  .refine((q) => q.equivalencia_id === undefined || q.gml_id !== undefined, { message: "La equivalencia va con el nodo género-mundo-línea (gml_id).", path: ["gml_id"] });
export type LlegadasQuery = z.infer<typeof llegadasQuerySchema>;
