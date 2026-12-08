import { z } from "zod";
import { causaFechaSchema, fechaIsoSchema, huellaPlanSchema, opcionesEstrictas, revisionSchema, uuidSchema } from "./esquemas";
import { MAX_GRUPOS_CIERRE, MAX_MOTIVO_CIERRE, MAX_NOTA_CIERRE } from "./tipos";
import { MAX_ENTREGAS } from "@/lib/compras/tipos";

/**
 * Esquemas zod de «Por cerrar» (ficha 08e, §4.1): cerrar llegadas vencidas sin mover stock, deshacer un cierre y reprogramar lo vencido.
 * Cuerpos `strictObject` (una clave desconocida da `400`); mensajes en castellano porque `leerCuerpo` los devuelve tal cual a la pantalla.
 * Reutiliza `uuid`, `revision`, `fechaIso`, `huellaPlan` y `causaFecha` de `esquemas.ts`.
 *
 * Qué NO se valida aquí (depende de la base; responde `409`): `periodo_cambio`, `sin_vencido`, `sigue_vencida`, `plan_cambio`, …
 */

const MENSAJE_MES = "El mes debe tener la forma aaaa-mm (por ejemplo 2026-11).";
/** Mes `aaaa-mm` estricto (sin día). */
const mes = z.string(MENSAJE_MES).regex(/^\d{4}-(0[1-9]|1[0-2])$/, MENSAJE_MES);

/** md5 hexadecimal de la vista previa de un cierre (32 caracteres). Obligatoria al confirmar (`409 plan_cambio` si falta o no coincide). */
const huellaCierre = z.string("La huella del plan debe ser texto.").regex(/^[0-9a-f]{32}$/, "La huella del plan no es válida: vuelve a abrir la vista previa.");

const grupoCerrar = z.discriminatedUnion(
  "tipo",
  [
    z.strictObject({ tipo: z.literal("embarque"), embarque_id: uuidSchema("El embarque"), revision: revisionSchema("La revisión del embarque") }, opcionesEstrictas),
    z.strictObject({ tipo: z.literal("paquete"), paquete_id: uuidSchema("El paquete"), revision_embarque: revisionSchema("La revisión del embarque") }, opcionesEstrictas),
    z.strictObject({ tipo: z.literal("compra"), compra_id: uuidSchema("La compra"), revision: revisionSchema("La revisión de la compra") }, opcionesEstrictas),
  ],
  "Cada grupo debe ser un embarque, un paquete o una compra.",
);
export type GrupoCerrar = z.infer<typeof grupoCerrar>;

/** Clave única de un grupo pedido (para rechazar repetidos). */
export const idDeGrupo = (g: GrupoCerrar): string => (g.tipo === "embarque" ? `embarque:${g.embarque_id}` : g.tipo === "paquete" ? `paquete:${g.paquete_id}` : `compra:${g.compra_id}`);

/** `POST /api/compras/llegadas/cerrar` (`?previsualizar=1` para la vista previa). Varios grupos = «Cerrar seleccionados»; un paquete va solo. */
export const cerrarLlegadasSchema = z
  .strictObject(
    {
      grupos: z
        .array(grupoCerrar, "Elige qué cerrar.")
        .min(1, "Elige qué cerrar.")
        .max(MAX_GRUPOS_CIERRE, `Se cierran hasta ${MAX_GRUPOS_CIERRE} llegadas por vez.`),
      k_prima: mes,
      nota: z.string("La nota debe ser texto.").trim().max(MAX_NOTA_CIERRE, `La nota no puede superar ${MAX_NOTA_CIERRE} caracteres.`).optional(),
      huella_plan: huellaCierre.optional(),
    },
    opcionesEstrictas,
  )
  .refine((b) => !b.grupos.some((g) => g.tipo === "paquete") || b.grupos.length === 1, { message: "Un paquete se cierra solo, desde su embarque.", path: ["grupos"] })
  .refine((b) => new Set(b.grupos.map(idDeGrupo)).size === b.grupos.length, { message: "Hay grupos repetidos.", path: ["grupos"] });
export type CerrarLlegadas = z.infer<typeof cerrarLlegadasSchema>;

/** `POST /api/compras/llegadas/cierres/[id]/deshacer`. */
export const deshacerCierreSchema = z.strictObject(
  {
    motivo: z
      .string("Escribe el motivo.")
      .trim()
      .min(1, "Escribe el motivo.")
      .max(MAX_MOTIVO_CIERRE, `El motivo no puede superar ${MAX_MOTIVO_CIERRE} caracteres.`),
  },
  opcionesEstrictas,
);
export type DeshacerCierre = z.infer<typeof deshacerCierreSchema>;

const base = {
  motivo: z
    .string("Escribe el motivo.")
    .trim()
    .min(1, "Escribe el motivo.")
    .max(MAX_MOTIVO_CIERRE, `El motivo no puede superar ${MAX_MOTIVO_CIERRE} caracteres.`),
  causa: causaFechaSchema,
  k_prima: mes,
  huella_plan: huellaPlanSchema,
};

/**
 * `POST /api/compras/llegadas/reprogramar` (`?previsualizar=1`): un embarque o un paquete (nuevo ingreso al stock) o una compra sin
 * embarque (nuevo mes de llegada). Motivo y causa obligatorios.
 */
export const reprogramarLlegadaSchema = z.discriminatedUnion(
  "tipo",
  [
    z.strictObject({ tipo: z.literal("embarque"), embarque_id: uuidSchema("El embarque"), revision: revisionSchema("La revisión del embarque"), fecha_ingreso_stock: fechaIsoSchema, ...base }, opcionesEstrictas),
    z.strictObject({ tipo: z.literal("paquete"), paquete_id: uuidSchema("El paquete"), revision_embarque: revisionSchema("La revisión del embarque"), fecha_ingreso_stock: fechaIsoSchema, ...base }, opcionesEstrictas),
    z.strictObject(
      {
        tipo: z.literal("compra"),
        compra_id: uuidSchema("La compra"),
        revision: revisionSchema("La revisión de la compra"),
        periodo: mes,
        // 08h (§2.9, R-28): con `entregas`, modo «previa a la OC»: mueve la parte suelta ENTERA de esas entregas (vencidas o no) de una compra
        // antes de la OC. Sin `entregas`, exactamente lo de 08e (solo lo vencido de una confirmada).
        entregas: z
          .array(uuidSchema("La entrega"), "Elige las llegadas que mueves.")
          .min(1, "Elige al menos una llegada.")
          .max(MAX_ENTREGAS, `Se mueven hasta ${MAX_ENTREGAS} llegadas por vez.`)
          .refine((xs) => new Set(xs).size === xs.length, "Hay llegadas repetidas.")
          .optional(),
        ...base,
      },
      opcionesEstrictas,
    ),
  ],
  "Indica si reprogramas un embarque, un paquete o una compra.",
);
export type ReprogramarLlegada = z.infer<typeof reprogramarLlegadaSchema>;

/** `GET /api/compras/llegadas?solo=mios`. */
export const llegadasQuerySchema = z.object({ solo: z.enum(["mios"], "El filtro «solo» admite solo «mios».").optional() });
export type LlegadasQuery = z.infer<typeof llegadasQuerySchema>;
