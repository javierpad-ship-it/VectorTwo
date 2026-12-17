import { z } from "zod";
import { incluyeSinOc } from "@/lib/flujo/esquemas";
import { BASES_VENTA } from "./tipos-api";

/**
 * Esquemas zod de Necesidades de compra (ficha 08l, §3). Los mensajes van en castellano llano porque `leerCuerpo` y la barra de parámetros
 * los muestran tal cual. Los rangos son LOS MISMOS que los `check` de `necesidades_parametros` (§2.3): lo que pasa aquí nunca choca con la
 * base. P0 (Javier, 2026-12-16): el objetivo puede ser IGUAL al punto de reposición; solo es error que sea menor.
 */

// ─── Límites y textos compartidos (los usan la barra, la URL, el `PUT` y la base) ───

export const LIMITES_NECESIDADES = {
  objetivoMin: 4,
  objetivoMax: 12,
  reposicionMin: 1,
  reposicionMax: 6,
  offsetMax: 23,
  notaMax: 200,
  /** 08l2: los fines de temporada son meses del año. */
  mesMin: 1,
  mesMax: 12,
  /** 08l2: IMI objetivo fuera de temporada (R36), con un decimal. */
  objetivoFueraMin: 1,
  objetivoFueraMax: 12,
} as const;

export const MENSAJES_NECESIDADES = {
  objetivoNumero: "El IMI objetivo debe ser un número.",
  objetivoRango: "El IMI objetivo debe estar entre 4 y 12.",
  reposicionNumero: "El punto de reposición debe ser un número.",
  reposicionRango: "El punto de reposición debe estar entre 1 y 6.",
  unDecimal: "Usa como máximo un decimal.",
  objetivoMenor: "El objetivo no puede ser menor que el punto de reposición",
  desdePosterior: "El primer mes no puede ser posterior al último",
  primerMesFuera: "El primer mes en que se puede sugerir tiene que estar dentro del horizonte",
  mes: "El mes debe tener la forma aaaa-mm.",
  base: "La base de venta debe ser decidido_o_propuesto o solo_decididas.",
  offsetEntero: "Los meses deben ser un número entero entre 0 y 23.",
  leadPosterior: "El primer mes en que se puede sugerir no puede ser posterior al último mes de la ventana.",
  notaLarga: "La nota no puede superar 200 caracteres.",
  versionBase: "La versión base debe ser un entero mayor o igual que 1.",
  cuerpoInvalido: "Los parámetros enviados no son válidos.",
  finVeranoRango: "«El verano se agota en» debe estar entre 1 y 12.",
  finInviernoRango: "«El invierno se agota en» debe estar entre 1 y 12.",
  objetivoFueraNumero: "El IMI objetivo fuera de temporada debe ser un número.",
  objetivoFueraRango: "El IMI objetivo fuera de temporada debe estar entre 1 y 12.",
  agotar: "agotar debe ser 1 o 0.",
} as const;

/** `true` si `v` tiene como máximo un decimal (tolerando la coma flotante: 6.1 * 10 = 61.00000000000001). */
export const tieneUnDecimal = (v: number): boolean => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9;

/** Un mes `aaaa-mm`. */
export const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const mes = z.string(MENSAJES_NECESIDADES.mes).regex(MES_RE, MENSAJES_NECESIDADES.mes);

const baseVenta = z.enum(BASES_VENTA, MENSAJES_NECESIDADES.base);

// ─── GET /api/necesidades ───

/** `?base=`: si falta, el servidor usa la base de los predeterminados vigentes. Nada más viaja al servidor (decisión 514). */
export const necesidadesQuerySchema = z.object({ base: baseVenta.optional() });
export type NecesidadesQuery = z.infer<typeof necesidadesQuerySchema>;

// ─── Parámetros de cálculo (navegador: barra y URL, §3.2) ───

const objetivoUrl = z.coerce
  .number(MENSAJES_NECESIDADES.objetivoNumero)
  .min(LIMITES_NECESIDADES.objetivoMin, MENSAJES_NECESIDADES.objetivoRango)
  .max(LIMITES_NECESIDADES.objetivoMax, MENSAJES_NECESIDADES.objetivoRango)
  .refine(tieneUnDecimal, MENSAJES_NECESIDADES.unDecimal);

const reposicionUrl = z.coerce
  .number(MENSAJES_NECESIDADES.reposicionNumero)
  .min(LIMITES_NECESIDADES.reposicionMin, MENSAJES_NECESIDADES.reposicionRango)
  .max(LIMITES_NECESIDADES.reposicionMax, MENSAJES_NECESIDADES.reposicionRango)
  .refine(tieneUnDecimal, MENSAJES_NECESIDADES.unDecimal);

/** 08l2: un fin de temporada en la URL (`fin_ver`, `fin_inv`): mes entero 1–12. */
const finUrl = (mensaje: string) => z.coerce.number(mensaje).int(mensaje).min(LIMITES_NECESIDADES.mesMin, mensaje).max(LIMITES_NECESIDADES.mesMax, mensaje);

/** 08l2: el IMI objetivo fuera de temporada en la URL (`obj_fuera`): 1–12 con un decimal. */
const objetivoFueraUrl = z.coerce
  .number(MENSAJES_NECESIDADES.objetivoFueraNumero)
  .min(LIMITES_NECESIDADES.objetivoFueraMin, MENSAJES_NECESIDADES.objetivoFueraRango)
  .max(LIMITES_NECESIDADES.objetivoFueraMax, MENSAJES_NECESIDADES.objetivoFueraRango)
  .refine(tieneUnDecimal, MENSAJES_NECESIDADES.unDecimal);

/** 08l2: «Agotar las líneas de temporada»: solo `agotar=0` lo apaga (como `sin_oc`); ausente o «1», encendido. */
export const agotarTemporadas = z
  .enum(["0", "1"], MENSAJES_NECESIDADES.agotar)
  .optional()
  .transform((v) => v !== "0");

/** Los campos sueltos, para leer la URL campo a campo (uno inválido cae al predeterminado con aviso, sin tirar los demás). */
export const camposCalculoSchema = {
  objetivo: objetivoUrl,
  reposicion: reposicionUrl,
  desde: mes,
  hasta: mes,
  primer_mes: mes,
  sin_oc: incluyeSinOc,
  fin_ver: finUrl(MENSAJES_NECESIDADES.finVeranoRango),
  fin_inv: finUrl(MENSAJES_NECESIDADES.finInviernoRango),
  obj_fuera: objetivoFueraUrl,
  agotar: agotarTemporadas,
} as const;

/**
 * Los parámetros de cálculo de la barra y la URL. Todo opcional (lo que falta toma el predeterminado). Los refines solo comparan los que
 * vienen, con los textos de la barra (§3.2). La ventana fuera del horizonte no es error: la ajusta `resolverVentana` (`parametros.ts`).
 */
export const parametrosCalculoSchema = z
  .object({
    objetivo: objetivoUrl.optional(),
    reposicion: reposicionUrl.optional(),
    desde: mes.optional(),
    hasta: mes.optional(),
    primer_mes: mes.optional(),
    sin_oc: incluyeSinOc,
    // 08l2 (§3.2): sin refines cruzados nuevos; cualquier combinación de fines y objetivo fuera de temporada tiene un comportamiento definido.
    fin_ver: finUrl(MENSAJES_NECESIDADES.finVeranoRango).optional(),
    fin_inv: finUrl(MENSAJES_NECESIDADES.finInviernoRango).optional(),
    obj_fuera: objetivoFueraUrl.optional(),
    agotar: agotarTemporadas,
  })
  .superRefine((p, ctx) => {
    if (p.objetivo !== undefined && p.reposicion !== undefined && p.objetivo < p.reposicion) {
      ctx.addIssue({ code: "custom", path: ["objetivo"], message: MENSAJES_NECESIDADES.objetivoMenor });
    }
    if (p.desde !== undefined && p.hasta !== undefined && p.desde > p.hasta) {
      ctx.addIssue({ code: "custom", path: ["desde"], message: MENSAJES_NECESIDADES.desdePosterior });
    }
    if (p.primer_mes !== undefined && p.hasta !== undefined && p.primer_mes > p.hasta) {
      ctx.addIssue({ code: "custom", path: ["primer_mes"], message: MENSAJES_NECESIDADES.primerMesFuera });
    }
  });
export type ParametrosCalculoUrl = z.infer<typeof parametrosCalculoSchema>;

// ─── PUT /api/necesidades/parametros (§3.4) ───

const offset = z
  .number(MENSAJES_NECESIDADES.offsetEntero)
  .int(MENSAJES_NECESIDADES.offsetEntero)
  .min(0, MENSAJES_NECESIDADES.offsetEntero)
  .max(LIMITES_NECESIDADES.offsetMax, MENSAJES_NECESIDADES.offsetEntero);

/** 08l2: un fin de temporada del `PUT`: entero 1–12. */
const finCuerpo = (mensaje: string) => z.number(mensaje).int(mensaje).min(LIMITES_NECESIDADES.mesMin, mensaje).max(LIMITES_NECESIDADES.mesMax, mensaje);

/**
 * Cuerpo estricto: una clave desconocida (`ajuste`, `incluir_sin_oc`, `perfil_id`, `agotar`, `temp`, …) da `400`. El actor sale de la sesión. El interruptor
 * «Incluir compras sin OC» no se guarda: la pantalla siempre abre encendida (§2.3).
 */
export const guardarParametrosNecesidadesSchema = z
  .strictObject(
    {
      base_version: z.number(MENSAJES_NECESIDADES.versionBase).int(MENSAJES_NECESIDADES.versionBase).min(1, MENSAJES_NECESIDADES.versionBase),
      objetivo: z
        .number(MENSAJES_NECESIDADES.objetivoNumero)
        .min(LIMITES_NECESIDADES.objetivoMin, MENSAJES_NECESIDADES.objetivoRango)
        .max(LIMITES_NECESIDADES.objetivoMax, MENSAJES_NECESIDADES.objetivoRango)
        .refine(tieneUnDecimal, MENSAJES_NECESIDADES.unDecimal),
      reposicion: z
        .number(MENSAJES_NECESIDADES.reposicionNumero)
        .min(LIMITES_NECESIDADES.reposicionMin, MENSAJES_NECESIDADES.reposicionRango)
        .max(LIMITES_NECESIDADES.reposicionMax, MENSAJES_NECESIDADES.reposicionRango)
        .refine(tieneUnDecimal, MENSAJES_NECESIDADES.unDecimal),
      desde_offset: offset,
      hasta_offset: offset,
      lead_meses: offset,
      base_venta: baseVenta,
      nota: z
        .string("La nota debe ser texto.")
        .trim()
        .max(LIMITES_NECESIDADES.notaMax, MENSAJES_NECESIDADES.notaLarga)
        .optional()
        .transform((v) => (v === undefined || v === "" ? null : v)),
      // 08l2 (§3.4): opcionales; si faltan, la función conserva los de la vigente (un cuerpo de la 0.37 sigue siendo válido).
      fin_verano: finCuerpo(MENSAJES_NECESIDADES.finVeranoRango).optional(),
      fin_invierno: finCuerpo(MENSAJES_NECESIDADES.finInviernoRango).optional(),
      objetivo_fuera: z
        .number(MENSAJES_NECESIDADES.objetivoFueraNumero)
        .min(LIMITES_NECESIDADES.objetivoFueraMin, MENSAJES_NECESIDADES.objetivoFueraRango)
        .max(LIMITES_NECESIDADES.objetivoFueraMax, MENSAJES_NECESIDADES.objetivoFueraRango)
        .refine(tieneUnDecimal, MENSAJES_NECESIDADES.unDecimal)
        .optional(),
    },
    // Una clave desconocida o un cuerpo que no es un objeto: en castellano, sin el texto en inglés de zod ni eco de lo recibido (QA 8).
    {
      error: (iss) =>
        iss.code === "unrecognized_keys" || (iss.code === "invalid_type" && iss.expected === "object") ? MENSAJES_NECESIDADES.cuerpoInvalido : undefined,
    },
  )
  .superRefine((p, ctx) => {
    if (p.objetivo < p.reposicion) ctx.addIssue({ code: "custom", path: ["objetivo"], message: MENSAJES_NECESIDADES.objetivoMenor });
    if (p.desde_offset > p.hasta_offset) ctx.addIssue({ code: "custom", path: ["desde_offset"], message: MENSAJES_NECESIDADES.desdePosterior });
    if (p.lead_meses > p.hasta_offset) ctx.addIssue({ code: "custom", path: ["lead_meses"], message: MENSAJES_NECESIDADES.leadPosterior });
  });
export type GuardarParametrosNecesidadesCuerpo = z.infer<typeof guardarParametrosNecesidadesSchema>;
