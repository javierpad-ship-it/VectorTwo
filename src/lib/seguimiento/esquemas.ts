import { z } from "zod";
import { MAX_NOTA, MIN_NOTA_CONFIRMAR } from "./reglas";

/**
 * Esquemas zod del seguimiento mensual (ficha 07i, §3.2). Los mensajes van en castellano llano para mostrarse en pantalla. La query string se lee con
 * `leerConsultaDireccion` (un parámetro repetido da `400`); el cuerpo del `POST`, con `leerCuerpo`. Lo que depende de los datos (que la referencia
 * exista y sea elegible, que el segmento sea una tienda con filas propias, que el nodo esté en el plan) lo valida el servicio.
 */

export const MENSAJE_NOTA_CORTA = `Para confirmar el plan escribe por qué (${MIN_NOTA_CONFIRMAR} caracteres o más).`;

/** Un parámetro o un campo que no existe se rechaza (un `ref=` en vez de `referencia=` no debe dar, en silencio, la referencia por defecto). */
const estricto = {
  error: (iss: { code?: string; keys?: string[] }) => (iss.code === "unrecognized_keys" ? `Dato desconocido: la petición lleva un campo que no existe (${(iss.keys ?? []).join(", ")}).` : undefined),
};

/** Un uuid en minúsculas (como los devuelve Postgres: sirve de clave de caché y se compara sin más con los del plan). */
const uuid = (de: string) => z.uuid({ error: (iss) => (iss.input === undefined ? `Falta el identificador ${de}.` : `El identificador ${de} no es válido.`) }).toLowerCase();

const mes = z.string("El mes debe tener la forma aaaa-mm.").regex(/^\d{4}-(0[1-9]|1[0-2])$/, "El mes debe tener la forma aaaa-mm.");
const ambito = z.enum(["total", "genero", "genero_mundo", "gml"], "El ámbito debe ser total, genero, genero_mundo o gml.");

/** `red`, `mismas` o el id de una tienda con filas propias en la referencia (si no lo es, `404 segmento_no_encontrado`). */
export const SEGMENTO = z.union([z.enum(["red", "mismas"]), uuid("de la tienda")], "El segmento debe ser red, mismas o el identificador de una tienda.");

const seguimientoForma = {
  /** Ausente = la referencia por defecto (la proyección cerrada que usa Compras). */
  referencia: uuid("de la proyección").optional(),
  segmento: SEGMENTO.default("red"),
};

export const seguimientoQuerySchema = z.strictObject(seguimientoForma, estricto);
export type SeguimientoQuery = z.infer<typeof seguimientoQuerySchema>;

export const detalleQuerySchema = z.strictObject({ ...seguimientoForma, gml_id: uuid("de la línea") }, estricto);
export type DetalleQuery = z.infer<typeof detalleQuerySchema>;

export const revisionesQuerySchema = z
  .strictObject(
    {
      referencia: uuid("de la proyección"),
      ambito: ambito.optional(),
      clave: z.string().trim().min(1).max(80, "La clave del nodo es demasiado larga.").optional(),
    },
    estricto
  )
  .refine((v) => v.clave === undefined || v.ambito !== undefined, { message: "Para filtrar por un nodo indica también su ámbito.", path: ["ambito"] });
export type RevisionesQuery = z.infer<typeof revisionesQuerySchema>;

/**
 * `POST /api/seguimiento/revisiones`. Quién revisa sale de la sesión y la foto la calcula el servidor: el cuerpo no los trae (un campo de más da `400`).
 * Confirmar exige nota de 10 caracteres o más (también lo exige un `check` de la base).
 */
export const revisarCuerpoSchema = z.strictObject(
  {
    referencia_id: uuid("de la proyección"),
    ambito,
    /** `"total"` | genero_id | `${genero_id}.${mundo_id}` | gml_id (lo valida `nodoDeClave`). */
    clave: z.string("Falta la clave del nodo.").trim().min(1, "Falta la clave del nodo.").max(80, "La clave del nodo es demasiado larga."),
    accion: z.enum(["confirmar", "ajustar"], "La acción debe ser confirmar o ajustar."),
    nota: z.string().trim().max(MAX_NOTA, `La nota admite hasta ${MAX_NOTA} caracteres.`).optional(),
    /** `max(W)` que vio quien revisa. */
    hasta_ventana: mes,
    huella_cargas: z.string("Falta la huella de la venta.").regex(/^[0-9a-f]{32}$/, "La huella de la venta no es válida."),
  },
  estricto
);

/**
 * El contrato completo (lo que valida la pantalla): la forma y, además, la nota de «Confirmar». La ruta lee el cuerpo con `revisarCuerpoSchema` y el
 * servicio exige la nota con su código (`400 nota_corta`, §3.5): `leerCuerpo` no propaga el código de un `issue`.
 */
export const revisarSchema = revisarCuerpoSchema.superRefine((v, ctx) => {
  // Sin `path`: `leerCuerpo` no le antepone «nota:» y el mensaje se muestra tal cual.
  if (v.accion === "confirmar" && (v.nota ?? "").length < MIN_NOTA_CONFIRMAR) ctx.addIssue({ code: "custom", path: [], message: MENSAJE_NOTA_CORTA, params: { codigo: "nota_corta" } });
});
export type RevisarCuerpo = z.infer<typeof revisarSchema>;
