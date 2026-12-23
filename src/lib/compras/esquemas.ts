import { z } from "zod";
import { celdaTexto, MAX_CELDA, MAX_CELDA_NOTA } from "@/lib/api/celdas";
import { mesSchema } from "@/lib/intercompany/esquemas";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { MAX_DESCRIPCION_LINEA, MAX_MODELO_LINEA } from "@/lib/fotos/esquemas";
import { hoyLima } from "@/lib/tiendas/estado";
import { modalidadDeTipos } from "./pagos";
import {
  ACCIONES_ETAPA,
  ANIOS_MAX_PAGO,
  DESTINOS_COMPRA,
  FECHA_MIN_PAGO,
  FILTROS_FORMA_PAGO,
  MAX_MONTO_PAGO,
  MAX_NOTA_PAGO,
  MAX_PARTES_PAGO,
  TIPOS_PAGO,
  ESTADOS_COMPRA,
  ETAPAS_COMPRA,
  MAX_APROBADORES_POR_PASO,
  PASOS_APROBACION,
  type EtapaCompra,
  MAX_ENTREGAS,
  MAX_JUSTIFICACION_EXCESO,
  MAX_LINEAS_COMPRA,
  MAX_MOTIVO_EVENTO,
  MAX_NOTA_COMPRA,
  MAX_NOTA_LINEA,
  MAX_REFERENCIA,
  MONEDAS,
  TALLAS_COMPRA,
  MAX_FILAS_IMPORTACION,
  MAX_FILAS_MEZCLA,
  MAX_FILAS_PAGOS,
  MAX_MOTIVO_CANCELACION,
  MAX_MOTIVO_OC,
  MAX_NUMERO_OC,
  MAX_NOMBRE_PROVEEDOR,
  MAX_NOTA_PROVEEDOR,
  MAX_NOTA_RECEPCION,
  MAX_RECEPCIONES_POR_LLAMADA,
  MAX_UNIDADES_LINEA,
  ORIGENES_COMPRA,
  PATRON_NUMERO_OC,
} from "./tipos";

/**
 * Esquemas zod de las compras de M8 (ficha 08, secciones 0.5, 0.11, 0.13 y 7; solo lo de `0.13.0`: la captura y la edición de
 * `0.13.1` se fijan entonces). Los mensajes van en castellano porque `leerCuerpo` y `leerConsulta` los devuelven tal cual a la
 * pantalla. Los catálogos y los rangos de negocio se validan AQUÍ y no en la base (criterio I9).
 *
 * Los meses entran como `aaaa-mm` (o `aaaa-mm-01`) y salen como `aaaa-mm` (`mesSchema` de M13). Los números de la plantilla de
 * importación llegan como texto de celda: `importar.ts` (T2b) los interpreta y omite la fila con su motivo en vez de dar `400`.
 */

const uuid = (campo: string) => z.uuid(`${campo} debe ser un identificador válido.`);

const MENSAJE_FECHA = "La fecha debe tener la forma aaaa-mm-dd (por ejemplo 2026-10-14).";

/** `aaaa-mm-dd` de un día que existe en el calendario (rechaza `2026-02-30`). */
export const fechaSchema = z
  .string(MENSAJE_FECHA)
  .regex(/^\d{4}-\d{2}-\d{2}$/, MENSAJE_FECHA)
  .refine((v) => {
    const [a, m, d] = v.split("-").map(Number);
    const f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d && a >= 2000 && a <= 2100;
  }, MENSAJE_FECHA);

/** La revisión vigente de la compra: toda escritura la lleva (`409 compra_cambio` si ya no lo es). */
const revision = z
  .number("La revisión debe ser un número.")
  .int("La revisión debe ser un entero.")
  .min(0, "La revisión no puede ser negativa.");

/** Texto recortado; vacío o solo espacios cuenta como «sin texto» (`null`). */
const textoOpcional = (campo: string, max: number) =>
  z
    .string(`${campo} debe ser texto.`)
    .trim()
    .max(max, `${campo} no puede superar ${max} caracteres.`)
    .nullish()
    .transform((v) => (v === undefined || v === null || v === "" ? null : v));

// ─── Confirmar ingreso (recepciones, §0.5) ───

export const recepcionNuevaSchema = z.object({
  linea_id: uuid("La línea"),
  recibida_periodo: mesSchema,
  unidades: z
    .number("Las unidades deben ser un número.")
    .int("Las unidades deben ser un número entero.")
    .min(1, "Las unidades deben ser mayores que cero.")
    .max(MAX_UNIDADES_LINEA, "Las unidades son demasiadas."),
  fecha_recepcion: fechaSchema,
  nota: textoOpcional("La nota", MAX_NOTA_RECEPCION),
});
export type RecepcionNuevaCuerpo = z.infer<typeof recepcionNuevaSchema>;

/** `POST /api/compras/[id]/recibir` («Confirmar ingreso»). */
export const recibirSchema = z.object({
  revision,
  recepciones: z
    .array(recepcionNuevaSchema, "Indica qué ingresos confirmar.")
    .min(1, "Indica al menos un ingreso.")
    .max(MAX_RECEPCIONES_POR_LLAMADA, `Se admiten hasta ${MAX_RECEPCIONES_POR_LLAMADA} ingresos por vez.`),
});
export type Recibir = z.infer<typeof recibirSchema>;

/** `DELETE /api/compras/[id]/recepciones/[recepcionId]?revision=`: la revisión viaja en la query string. */
export const quitarRecepcionSchema = z.object({
  revision: z.coerce
    .number("La revisión debe ser un número.")
    .int("La revisión debe ser un entero.")
    .min(0, "La revisión no puede ser negativa."),
});
export type QuitarRecepcion = z.infer<typeof quitarRecepcionSchema>;

// ─── Cancelar (§0.11) ───

/** `POST /api/compras/[id]/cancelar`: el motivo es obligatorio. */
export const cancelarSchema = z.object({
  motivo: z
    .string("Escribe el motivo de la cancelación.")
    .trim()
    .min(1, "Escribe el motivo de la cancelación.")
    .max(MAX_MOTIVO_CANCELACION, `El motivo no puede superar ${MAX_MOTIVO_CANCELACION} caracteres.`),
  revision,
});
export type Cancelar = z.infer<typeof cancelarSchema>;

// ─── Proveedores (regla 19: sin datos bancarios, clave desconocida = 400) ───

const MENSAJE_CLAVE_DESCONOCIDA = "Dato desconocido: el proveedor no admite datos bancarios ni otros campos que los de la ficha.";

export const proveedorSchema = z.strictObject(
  {
    nombre: z
      .string("El nombre debe ser texto.")
      .trim()
      .min(1, "Escribe el nombre del proveedor.")
      .max(MAX_NOMBRE_PROVEEDOR, `El nombre no puede superar ${MAX_NOMBRE_PROVEEDOR} caracteres.`),
    codigo: textoOpcional("El código", 30),
    pais: textoOpcional("El país", 80),
    ciudad: textoOpcional("La ciudad", 80),
    identificacion: textoOpcional("La identificación", 40),
    es_intercompany: z.boolean("es_intercompany debe ser verdadero o falso.").optional(),
    nota: textoOpcional("La nota", MAX_NOTA_PROVEEDOR),
  },
  { error: (iss) => (iss.code === "unrecognized_keys" ? MENSAJE_CLAVE_DESCONOCIDA : undefined) },
);
export type ProveedorCuerpo = z.infer<typeof proveedorSchema>;

// ─── Número de OC (08b-1b §2.11, decisión 121) ───

const MENSAJE_OC = `La OC admite letras, números, guiones, barras, puntos, guiones bajos y espacios (hasta ${MAX_NUMERO_OC} caracteres) y empieza con letra o número.`;

const MENSAJE_ANTES_OC = `La OC anterior no puede superar ${MAX_NUMERO_OC} caracteres.`;

/**
 * `PUT /api/compras/[id]/oc`. `antes` es la OC que vio el formulario (`null` = «sin registrar»): si otra persona la cambió entre medio,
 * `409 oc_cambio`. `numero_oc = null` la quita. El motivo es opcional en el esquema, pero el servicio lo exige cuando `antes` no es `null` y la OC cambia o se
 * quita (`409 motivo_requerido`, regla mínima de seguridad; el importador no pasa por aquí). Una OC repetida en el mismo proveedor (`409 oc_repetida`) la decide la base, no este esquema.
 */
export const editarOcSchema = z.strictObject(
  {
    antes: z.string("`antes` debe ser texto o null.").max(MAX_NUMERO_OC, MENSAJE_ANTES_OC).nullable(),
    numero_oc: z.string("La OC debe ser texto.").trim().regex(PATRON_NUMERO_OC, MENSAJE_OC).nullable(),
    motivo: z
      .string("El motivo debe ser texto.")
      .trim()
      .min(1, "Escribe el motivo.")
      .max(MAX_MOTIVO_OC, `El motivo no puede superar ${MAX_MOTIVO_OC} caracteres.`)
      .optional(),
  },
  { error: (iss) => (iss.code === "unrecognized_keys" ? `Dato desconocido: la petición lleva un campo que no existe. (${(iss as { keys?: string[] }).keys?.join(", ") ?? ""})` : undefined) },
);
export type EditarOc = z.infer<typeof editarOcSchema>;

// ─── Captura manual, edición y confirmación (08g §3.2, `0.13.1`) ───

const MENSAJE_CLAVE_CAPTURA = (iss: { code: string; keys?: string[] }) =>
  iss.code === "unrecognized_keys" ? `Dato desconocido: la petición lleva un campo que no existe (${iss.keys?.join(", ") ?? ""}).` : undefined;

const unidadesLinea = (campo: string) =>
  z
    .number(`${campo} deben ser un número.`)
    .int(`${campo} deben ser un número entero.`)
    .min(1, `${campo} deben ser mayores que cero.`)
    .max(MAX_UNIDADES_LINEA, `${campo} son demasiadas.`);

/** Una entrega: mes (`aaaa-mm`, o `aaaa-mm-01`) y unidades. Dos entregas del mismo mes se funden al guardar (`fundirEntregas`). */
export const entregaCapturaSchema = z.strictObject({ periodo: mesSchema, unidades: unidadesLinea("Las unidades de la entrega") }, { error: MENSAJE_CLAVE_CAPTURA });

/** OC opcional al crear: el mismo patrón que `PUT …/oc`; vacía = sin OC. */
const ocOpcional = z
  .string("La OC debe ser texto.")
  .trim()
  .nullish()
  .transform((v) => (v === undefined || v === null || v === "" ? null : v))
  .refine((v) => v === null || PATRON_NUMERO_OC.test(v), MENSAJE_OC);

const alcanceSchema = z
  .strictObject(
    {
      generos: z.array(uuid("El género del alcance"), "Los géneros del alcance deben ser una lista.").max(20, "El alcance admite hasta 20 géneros.").optional(),
      mundos: z.array(uuid("El mundo del alcance"), "Los mundos del alcance deben ser una lista.").max(20, "El alcance admite hasta 20 mundos.").optional(),
      lineas: z.array(uuid("La línea del alcance"), "Las líneas del alcance deben ser una lista.").max(200, "El alcance admite hasta 200 líneas.").optional(),
    },
    { error: MENSAJE_CLAVE_CAPTURA },
  )
  .nullish();

const comunLinea = {
  tallas: z.enum(TALLAS_COMPRA, "Las tallas deben ser centrales, extremas o ambas.").default("ambas"),
  unidades: unidadesLinea("Las unidades"),
  costo_unitario: z.number("El costo debe ser un número.").min(0, "El costo no puede ser negativo.").max(1_000_000, "El costo es demasiado alto.").nullish(),
  entregas: z
    .array(entregaCapturaSchema, "Indica las entregas de la línea.")
    .min(1, "La línea necesita al menos una entrega.")
    .max(MAX_ENTREGAS, `Una línea admite hasta ${MAX_ENTREGAS} entregas.`),
  destino: z.enum(DESTINOS_COMPRA, "El destino debe ser cd, tienda o intercompany_directo.").default("cd"),
  tienda_id: uuid("La tienda").nullish(),
  nota: textoOpcional("La nota", MAX_NOTA_LINEA),
  /** Solo al crear la línea (08g §2.2, D-08g-6): al editarla van por `PATCH …/lineas/[lineaId]/ficha` (08c) y aquí se ignoran. */
  descripcion: textoOpcional("La descripción", MAX_DESCRIPCION_LINEA),
  modelo: textoOpcional("El modelo", MAX_MODELO_LINEA),
};

const lineaEspecificaSchema = z.strictObject(
  {
    tipo: z.literal("especifica"),
    genero_mundo_linea_id: uuid("La línea de producto"),
    equivalencia_id: uuid("La equivalencia").nullish(),
    marca_id: uuid("La marca").nullish(),
    agrupacion_marca_id: uuid("La agrupación de marcas").nullish(),
    ...comunLinea,
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);

const lineaLoteSchema = z.strictObject(
  {
    tipo: z.literal("barrer_marca"),
    marca_id: uuid("La marca"),
    alcance: alcanceSchema,
    ...comunLinea,
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);

/**
 * Una línea de la captura: específica (GML y exactamente una de marca o agrupación) o lote al barrer de UNA marca. `barrer_mezcla` no
 * entra (M9a): el discriminador lo rechaza con `400`. Las entregas suman las unidades; el destino `tienda` lleva tienda y solo él.
 * Lo que mira catálogos (GML activo, marca al barrer, equivalencia del nodo, tienda activa) lo decide `motivoRechazoLinea` en el servicio.
 */
export const lineaCapturaSchema = z
  .discriminatedUnion("tipo", [lineaEspecificaSchema, lineaLoteSchema], { error: () => "El tipo de línea debe ser «especifica» o «barrer_marca» (los lotes de varias marcas llegan con M9a)." })
  .superRefine((l, ctx) => {
    const suma = l.entregas.reduce((a, e) => a + e.unidades, 0);
    if (suma !== l.unidades) ctx.addIssue({ code: "custom", path: ["entregas"], message: `Las entregas suman ${suma} y la línea es de ${l.unidades}.` });
    if (l.destino === "tienda" && (l.tienda_id ?? null) === null) ctx.addIssue({ code: "custom", path: ["tienda_id"], message: "Elige la tienda de destino." });
    if (l.destino !== "tienda" && (l.tienda_id ?? null) !== null) ctx.addIssue({ code: "custom", path: ["tienda_id"], message: "Solo el destino «tienda» lleva tienda." });
    if (l.tipo === "especifica") {
      const marca = (l.marca_id ?? null) !== null;
      const agrupacion = (l.agrupacion_marca_id ?? null) !== null;
      if (marca && agrupacion) ctx.addIssue({ code: "custom", path: ["agrupacion_marca_id"], message: "Elige la marca o la agrupación, no las dos." });
      if (!marca && !agrupacion) ctx.addIssue({ code: "custom", path: ["marca_id"], message: "Indica la marca o la agrupación de marcas." });
    }
  });
export type LineaCaptura = z.infer<typeof lineaCapturaSchema>;
export type LineaCapturaCuerpo = z.input<typeof lineaCapturaSchema>;

// ─── Forma de pago (08p §3.1) ───

const MENSAJE_FORMA_PAGO = "Indica la forma de pago.";
const MENSAJE_MONTO_PAGO = "El monto debe ser mayor que 0.";
const MENSAJE_MODALIDAD = "Esa combinación de pagos no está admitida: usa adelanto, contado, crédito, adelanto + contado o adelanto + crédito.";

/** `aaaa-mm-dd` + `n` años, como texto (se compara como texto: un 29-feb sumado no necesita existir). */
const sumarAnios = (fecha: string, n: number): string => `${Number(fecha.slice(0, 4)) + n}${fecha.slice(4)}`;
const dosDecimales = (v: number): boolean => Math.abs(Math.round(v * 100) - v * 100) < 1e-6;

/**
 * Monto de una parte: lo que se gira al proveedor, > 0, con dos decimales a lo sumo (R-3). QA 4: lo que pasa el `refine` (con su tolerancia
 * de coma flotante, p. ej. `0.1 + 0.2` o `12.3400000001`) sale REDONDEADO a 2 decimales: la base (`v_monto <> round(v_monto, 2)` → CP003)
 * nunca recibe un monto que zod haya dado por bueno con más decimales. El tope se vuelve a mirar después de redondear.
 */
export const montoPagoSchema = z
  .number("El monto debe ser un número.")
  .positive(MENSAJE_MONTO_PAGO)
  .max(MAX_MONTO_PAGO, "El monto es demasiado alto.")
  .refine(dosDecimales, "El monto admite hasta dos decimales.")
  .transform((v) => Math.round(v * 100) / 100)
  .pipe(z.number().positive(MENSAJE_MONTO_PAGO).max(MAX_MONTO_PAGO, "El monto es demasiado alto."));

export const MENSAJE_RANGO_FECHA_PAGO = `La fecha probable de pago debe estar entre ${FECHA_MIN_PAGO.slice(0, 4)} y dentro de ${ANIOS_MAX_PAGO} años.`;
/** Fecha PROBABLE de pago: entre `2020-01-01` y hoy (Lima) + 5 años. Puede estar en el pasado (aviso `pago_en_pasado`, no error). */
export const fechaPagoSchema = fechaSchema.refine(
  (v) => v >= FECHA_MIN_PAGO && v <= sumarAnios(hoyLima(), ANIOS_MAX_PAGO),
  MENSAJE_RANGO_FECHA_PAGO,
);

/** Una parte: sin `id` se crea; con `id` se actualiza la guardada (una pagada no se cambia: `409 pago_pagado`). */
export const parteSchema = z.strictObject(
  {
    id: uuid("La parte de pago").optional(),
    tipo: z.enum(TIPOS_PAGO, "El tipo de pago debe ser adelanto, contado o crédito."),
    fecha: fechaPagoSchema,
    monto: montoPagoSchema,
    nota: textoOpcional("La nota del pago", MAX_NOTA_PAGO),
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type ParteEntrada = z.infer<typeof parteSchema>;

/**
 * La lista COMPLETA de partes (1 a 24), con una de las cinco modalidades (`400 modalidad_no_admitida`, con `codigo`) y sin `id` repetidos. El
 * cuadre NO se valida aquí: nunca bloquea (decisión 572).
 */
export const partesSchema = z
  .array(parteSchema, MENSAJE_FORMA_PAGO)
  .min(1, MENSAJE_FORMA_PAGO)
  .max(MAX_PARTES_PAGO, `Una compra admite hasta ${MAX_PARTES_PAGO} partes de pago.`)
  .superRefine((partes, ctx) => {
    if (modalidadDeTipos(partes.map((p) => p.tipo)) === "no_admitida") ctx.addIssue({ code: "custom", message: MENSAJE_MODALIDAD, params: { codigo: "modalidad_no_admitida" } });
    const ids = partes.flatMap((p) => (p.id ? [p.id] : []));
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "Hay una parte de pago repetida: recarga la compra." });
  });

/** La casilla «Pagos con IGV»: explícita, sin valor por defecto (§2.3). */
const pagosConIgvSchema = z.boolean("Indica si los pagos llevan IGV (verdadero o falso).");

/** La forma de pago completa (lo que comparten la compra nueva y `PUT …/pagos`). */
export const formaPagoSchema = z.strictObject({ pagos_con_igv: pagosConIgvSchema, pagos: partesSchema }, { error: MENSAJE_CLAVE_CAPTURA });
export type FormaPagoEntrada = z.infer<typeof formaPagoSchema>;
export type FormaPagoCuerpo = z.input<typeof formaPagoSchema>;

/** `PUT /api/compras/[id]/pagos`: con la `pagos_revision` vista; el motivo es obligatorio con la OC emitida (lo decide la base: `409`). */
export const guardarPagosSchema = z.strictObject(
  {
    pagos_revision: z.number("La versión de la forma de pago debe ser un número.").int("La versión debe ser un entero.").min(0, "La versión no puede ser negativa."),
    pagos_con_igv: pagosConIgvSchema,
    pagos: partesSchema,
    motivo: textoOpcional("El motivo", MAX_MOTIVO_EVENTO),
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type GuardarPagos = z.infer<typeof guardarPagosSchema>;
export type GuardarPagosCuerpoEntrada = z.input<typeof guardarPagosSchema>;

/** Lo que la persona vio de la parte: la base lo compara exacto (`409 pago_cambio`). No pide `pagos_revision` (I3). */
const esperadoPagoSchema = z.strictObject(
  { fecha: fechaSchema, monto: z.number("El monto esperado debe ser un número.") },
  { error: MENSAJE_CLAVE_CAPTURA },
);

/** `POST …/pagos/[pagoId]/pagado`: la fecha REAL del pago, no futura ni anterior a 2020 (`400 fecha_invalida`). */
export const marcarPagoSchema = z.strictObject(
  {
    fecha: fechaSchema.refine((v) => v >= FECHA_MIN_PAGO && v <= hoyLima(), {
      message: "La fecha del pago no puede ser futura ni anterior a 2020.",
      params: { codigo: "fecha_invalida" },
    }),
    esperado: esperadoPagoSchema,
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type MarcarPago = z.infer<typeof marcarPagoSchema>;

/** `POST …/pagos/[pagoId]/desmarcar` (solo gestores): con motivo (1 a 300). */
export const desmarcarPagoSchema = z.strictObject(
  {
    motivo: z
      .string("Escribe el motivo para quitar la marca de pagado.")
      .trim()
      .min(1, "Escribe el motivo para quitar la marca de pagado.")
      .max(MAX_MOTIVO_EVENTO, `El motivo no puede superar ${MAX_MOTIVO_EVENTO} caracteres.`),
    esperado: esperadoPagoSchema,
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type DesmarcarPago = z.infer<typeof desmarcarPagoSchema>;

/**
 * `POST /api/compras`: la compra nace en borrador con sus líneas (una sola transacción). El proveedor se elige por id (08c crea al vuelo).
 * 08p (§3.2, decisión 571): la forma de pago es obligatoria desde el borrador (`pagos` de 1 a 24 y `pagos_con_igv` explícita); se escribe con
 * `crear_compra_con_pagos` en la misma transacción.
 */
export const crearCompraSchema = z.strictObject(
  {
    proveedor_id: uuid("El proveedor"),
    fecha_compra: fechaSchema,
    moneda: z.enum(MONEDAS, "La moneda debe ser PEN o USD.").default("PEN"),
    numero_oc: ocOpcional,
    referencia: textoOpcional("La referencia", MAX_REFERENCIA),
    nota: textoOpcional("La nota", MAX_NOTA_COMPRA),
    /** Viaje en que se registra (el activo, por defecto en la pantalla); se asigna después de crear, en otra transacción (08b §3.9). */
    viaje_id: uuid("El viaje").nullish(),
    lineas: z
      .array(lineaCapturaSchema, "Agrega las líneas de la compra.")
      .min(1, "Agrega al menos una línea.")
      .max(MAX_LINEAS_COMPRA, `Una compra admite hasta ${MAX_LINEAS_COMPRA} líneas.`),
    pagos_con_igv: pagosConIgvSchema,
    pagos: partesSchema,
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type CrearCompra = z.infer<typeof crearCompraSchema>;
export type CrearCompraCuerpo = z.input<typeof crearCompraSchema>;

/**
 * QA 5 (R-2): el cuerpo de `POST /api/compras` tal como lo lee la ruta. Sin forma de pago (`pagos` ausente, `null` o `[]`, venga o no
 * `pagos_con_igv`) responde solo «Indica la forma de pago.», sin el prefijo del campo ni el mensaje de la casilla, que zod daría antes por
 * el orden de las claves. Lo que no es un objeto pasa tal cual y falla con el mensaje de zod. La pantalla usa `crearCompraSchema` (sus tipos).
 */
export const crearCompraCuerpoSchema = z.preprocess((v, ctx) => {
  if (typeof v === "object" && v !== null && !Array.isArray(v)) {
    const pagos = (v as Record<string, unknown>).pagos;
    if (pagos === undefined || pagos === null || (Array.isArray(pagos) && pagos.length === 0)) ctx.addIssue({ code: "custom", message: MENSAJE_FORMA_PAGO, path: [] });
  }
  return v;
}, crearCompraSchema);

const motivoEvento = textoOpcional("El motivo", MAX_MOTIVO_EVENTO);

/** Claves de la cabecera que se pueden editar (`editar_compra`): solo viajan las presentes; `null` en referencia o nota la vacía. */
export const CAMPOS_CABECERA = ["proveedor_id", "fecha_compra", "moneda", "referencia", "nota"] as const;

/** `PATCH /api/compras/[id]`: la OC sigue en `PUT …/oc` y el viaje en su diálogo. El motivo es obligatorio si la compra no es borrador (409). */
export const editarCompraSchema = z
  .strictObject(
    {
      revision,
      proveedor_id: uuid("El proveedor").optional(),
      fecha_compra: fechaSchema.optional(),
      moneda: z.enum(MONEDAS, "La moneda debe ser PEN o USD.").optional(),
      referencia: textoOpcional("La referencia", MAX_REFERENCIA).optional(),
      nota: textoOpcional("La nota", MAX_NOTA_COMPRA).optional(),
      motivo: motivoEvento,
    },
    { error: MENSAJE_CLAVE_CAPTURA },
  )
  .refine((v) => CAMPOS_CABECERA.some((k) => v[k] !== undefined), { message: "Indica qué cambiar de la cabecera." });
export type EditarCompra = z.infer<typeof editarCompraSchema>;
export type EditarCompraCuerpo = z.input<typeof editarCompraSchema>;

/** `POST /api/compras/[id]/lineas` y `PATCH /api/compras/[id]/lineas/[lineaId]`: la línea entera con sus entregas. */
export const guardarLineaSchema = z.strictObject({ revision, linea: lineaCapturaSchema, motivo: motivoEvento }, { error: MENSAJE_CLAVE_CAPTURA });
export type GuardarLinea = z.infer<typeof guardarLineaSchema>;
export type GuardarLineaCuerpo = z.input<typeof guardarLineaSchema>;

/** `DELETE /api/compras/[id]/lineas/[lineaId]?revision=&motivo=` (sin cuerpo: todo viaja en la query string). */
export const quitarLineaSchema = z.strictObject({
  revision: z.coerce.number("La revisión debe ser un número.").int("La revisión debe ser un entero.").min(0, "La revisión no puede ser negativa."),
  motivo: motivoEvento,
});
export type QuitarLinea = z.infer<typeof quitarLineaSchema>;

/**
 * `POST /api/compras/[id]/confirmar` = EMITIR LA OC (con o sin `?previsualizar=1`). La justificación se exige solo si la compra sube el exceso.
 * 08h: `numero_oc` opcional (el patrón de `PUT …/oc`); si viene y difiere de la guardada, el servicio la guarda ANTES con `editar_oc_compra`
 * (que responde `oc_repetida`) y después confirma; sin OC guardada ni enviada, `400 oc_requerida` (pregunta 5 de la ficha).
 */
export const confirmarSchema = z.strictObject(
  { revision, justificacion_exceso: textoOpcional("La justificación", MAX_JUSTIFICACION_EXCESO), numero_oc: ocOpcional },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type Confirmar = z.infer<typeof confirmarSchema>;
export type ConfirmarCuerpo = z.input<typeof confirmarSchema>;

/** `?previsualizar=1` de confirmar (cualquier otro valor es `400`). */
export const previsualizarQuerySchema = z.object({
  previsualizar: z.enum(["1", "0", "true", "false"], "previsualizar debe ser 1 o 0.").optional().transform((v) => v === "1" || v === "true"),
});

// ─── Etapas de una compra (08h §3.2) ───

/**
 * `POST /api/compras/[id]/etapa`. `motivo` es obligatorio en `devolver`, `desestimar` y toda sustitución (lo decide el servicio y otra vez la
 * función SQL: `400 motivo_requerido`); `sustitucion` solo la usa el admin para aprobar sin estar designado (cualquier otro rol: `403`).
 */
export const cambiarEtapaSchema = z.strictObject(
  {
    revision,
    accion: z.enum(ACCIONES_ETAPA, "La acción debe ser proponer, aprobar_jpa, aprobar_sa, devolver o desestimar."),
    motivo: textoOpcional("El motivo", MAX_MOTIVO_EVENTO),
    sustitucion: z.boolean("sustitucion debe ser verdadero o falso.").default(false),
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type CambiarEtapa = z.infer<typeof cambiarEtapaSchema>;
export type CambiarEtapaCuerpoEntrada = z.input<typeof cambiarEtapaSchema>;

/** `PUT /api/compras/aprobadores` (solo admin): REEMPLAZA el conjunto de aprobadores del paso. */
export const guardarAprobadoresSchema = z.strictObject(
  {
    paso: z.enum(PASOS_APROBACION, "El paso debe ser jpa o sa."),
    perfil_ids: z
      .array(uuid("El usuario"), "Indica la lista de usuarios.")
      .max(MAX_APROBADORES_POR_PASO, `Un paso admite hasta ${MAX_APROBADORES_POR_PASO} aprobadores.`)
      .refine((xs) => new Set(xs).size === xs.length, "Hay usuarios repetidos en la lista."),
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type GuardarAprobadores = z.infer<typeof guardarAprobadoresSchema>;

// ─── Aprobación de SA por correo (08h §12.4.3) ───

/** Nombre de un aprobador externo: recortado, de 2 a 120 (la base exige `nombre = btrim(nombre)`). */
const MAX_NOMBRE_EXTERNO = 120;
/** Correo de un aprobador externo: recortado y en minúsculas ANTES de validar (la base exige `email = lower(btrim(email))`). */
const MAX_EMAIL_EXTERNO = 254;

/** `POST /api/compras/aprobadores/externos` (solo admin): un SA externo (sin usuario). Solo el paso `sa` (decisión 363). */
export const externoSaSchema = z.strictObject(
  {
    paso: z.literal("sa", "Los aprobadores externos (sin usuario) solo se designan para SA."),
    nombre: z
      .string("El nombre debe ser texto.")
      .transform((v) => v.replace(/\s+/g, " ").trim())
      .pipe(z.string().min(2, "El nombre debe tener al menos 2 caracteres.").max(MAX_NOMBRE_EXTERNO, `El nombre no puede superar ${MAX_NOMBRE_EXTERNO} caracteres.`)),
    email: z
      .string("El correo debe ser texto.")
      .transform((v) => v.trim().toLowerCase())
      .pipe(z.email("Escribe un correo válido (por ejemplo nombre@empresa.pe).").min(6, "Escribe un correo válido (por ejemplo nombre@empresa.pe).").max(MAX_EMAIL_EXTERNO, `El correo no puede superar ${MAX_EMAIL_EXTERNO} caracteres.`)),
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type ExternoSa = z.infer<typeof externoSaSchema>;

/** `POST /api/compras/[id]/correo-sa/enviar` («Enviar ahora» / «Reenviar a SA» por el servicio). */
export const enviarCorreoSaSchema = z.strictObject({ revision }, { error: MENSAJE_CLAVE_CAPTURA });
export type EnviarCorreoSa = z.infer<typeof enviarCorreoSaSchema>;

/** `POST /api/compras/[id]/correo-sa` («Ya lo envié» desde el correo propio o con el texto copiado). */
export const declararEnvioSaSchema = z.strictObject(
  { revision, via: z.enum(["mailto", "copiar"], "via debe ser mailto o copiar.") },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type DeclararEnvioSa = z.infer<typeof declararEnvioSaSchema>;

/** `POST /api/compras/[id]/etapa/sa-correo`: la respuesta de un SA externo por correo, anotada por un gestor. */
export const respuestaSaSchema = z.strictObject(
  {
    revision,
    respuesta: z.enum(["aprobar", "devolver"], "La respuesta debe ser aprobar o devolver."),
    aprobador_id: uuid("El aprobador"),
    respuesta_at: z.iso.datetime({ offset: true, message: "Indica la fecha y hora del correo de SA (con su zona horaria)." }),
    nota: z
      .string("Escribe la nota.")
      .trim()
      .min(1, "Escribe la nota (la evidencia del OK o lo que SA pidió cambiar).")
      .max(MAX_MOTIVO_EVENTO, `La nota no puede superar ${MAX_MOTIVO_EVENTO} caracteres.`),
  },
  { error: MENSAJE_CLAVE_CAPTURA },
);
export type RespuestaSa = z.infer<typeof respuestaSaSchema>;

// ─── Importador de carga inicial (§0.13, 4.7) ───

const celda = (campo: string) => celdaTexto(campo).default("");

/**
 * Una fila de la hoja de compras tal como la lee el navegador: todo texto, `""` si la columna no venía. Columnas de la plantilla →
 * claves: `PROVEEDOR`, `FECHA_COMPRA`, `REFERENCIA`, `LINEA` (el ordinal dentro de la referencia) → `linea_ordinal`, `TIPO`,
 * `GENERO`, `MUNDO`, `LINEA` (la línea de producto) → `linea`, `EQUIVALENCIA`, `MARCA`, `AGRUPACION_MARCA`, `TALLAS`, `UNIDADES`,
 * `COSTO_UNITARIO`, `MONEDA`, `LLEGADA`, `ENTREGAS`, `RECIBIDAS`, `DESTINO`, `ALCANCE`, `NOTA`. La plantilla repite el encabezado
 * `LINEA`: la pantalla debe rotular el ordinal como `LINEA_ORDINAL` (como la hoja `MEZCLA`) para no confundirlos.
 */
export const filaImportacionCompraSchema = z.object({
  proveedor: celda("proveedor"),
  fecha_compra: celda("fecha_compra"),
  referencia: celda("referencia"),
  linea_ordinal: celda("linea_ordinal"),
  tipo: celda("tipo"),
  genero: celda("genero"),
  mundo: celda("mundo"),
  linea: celda("linea"),
  equivalencia: celda("equivalencia"),
  marca: celda("marca"),
  agrupacion_marca: celda("agrupacion_marca"),
  tallas: celda("tallas"),
  unidades: celda("unidades"),
  costo_unitario: celda("costo_unitario"),
  moneda: celda("moneda"),
  llegada: celda("llegada"),
  entregas: celdaTexto("entregas", 500).default(""),
  recibidas: celda("recibidas"),
  destino: celda("destino"),
  alcance: celdaTexto("alcance", 500).default(""),
  nota: celdaTexto("nota", MAX_CELDA_NOTA).default(""),
  /**
   * Número de OC de la compra (08b-1b §3.7). Opcional y SIN valor por defecto: así los archivos y los fixtures de M8 que no la traen
   * siguen siendo válidos; ausente o vacía = «no dice nada» (nunca borra una OC). NO entra en la huella ni en la clave de importación.
   */
  oc: celdaTexto("oc").optional(),
});
export type FilaImportacionCompra = z.infer<typeof filaImportacionCompraSchema>;

/** Hoja `MEZCLA` (M9a): `REFERENCIA`, `LINEA_ORDINAL`, `MARCA`, `GENERO`, `MUNDO`, `LINEA`, `EQUIVALENCIA`, `PCT`. */
export const filaMezclaImportacionSchema = z.object({
  referencia: celda("referencia"),
  linea_ordinal: celda("linea_ordinal"),
  marca: celda("marca"),
  genero: celda("genero"),
  mundo: celda("mundo"),
  linea: celda("linea"),
  equivalencia: celda("equivalencia"),
  pct: celda("pct"),
});
export type FilaMezclaImportacion = z.infer<typeof filaMezclaImportacionSchema>;

/** `POST /api/compras/importar`. Sin `carga_inicial` (o en `false`) es el importador normal (borrador, origen comprador; los tres roles); con `true`, la carga inicial (solo admin y planner). */
/** 08k (§3.3): tope de resoluciones de proveedor por importación. */
export const MAX_RESOLUCIONES_PROVEEDOR = 200;

/**
 * 08k (§3.4): lo que la persona eligió o creó en la vista previa para un nombre de proveedor del archivo (`nombre → proveedor_id`). Los nombres
 * no se repiten (sin distinguir mayúsculas ni espacios de los bordes, como `claveProveedor`): dos resoluciones para el mismo nombre dan `400`.
 */
export const resolucionesProveedorSchema = z
  .array(
    z.object({
      nombre: z.string("El nombre del proveedor del archivo debe ser texto.").trim().min(1, "Falta el nombre del proveedor del archivo.").max(120, "El nombre del proveedor del archivo no puede superar 120 caracteres."),
      proveedor_id: uuid("El proveedor elegido"),
    }),
    "Las resoluciones de proveedor deben ser una lista.",
  )
  .max(MAX_RESOLUCIONES_PROVEEDOR, `Se admiten hasta ${MAX_RESOLUCIONES_PROVEEDOR} resoluciones de proveedor.`)
  .superRefine((lista, ctx) => {
    const vistos = new Set<string>();
    for (const [i, r] of lista.entries()) {
      const clave = r.nombre.trim().toUpperCase();
      if (vistos.has(clave)) ctx.addIssue({ code: "custom", path: [i, "nombre"], message: `«${r.nombre}» tiene dos proveedores elegidos: deja uno solo.` });
      vistos.add(clave);
    }
  });

// ─── 08n: correcciones hechas en pantalla (§3.2) ───

/** 08n (§3.2): tope de correcciones por importación (las de lote valen por todas sus filas). Medido contra `MAX_BYTES_CUERPO` en la T2 (I9). */
export const MAX_CORRECCIONES = 2_000;

const MENSAJE_CLAVE_CORRECCION = "La corrección trae un dato que no corresponde: vuelve a corregir la fila.";

const textoCorreccion = (campo: string, min: number, max: number) =>
  z
    .string(`${campo} debe ser texto.`)
    .min(min, `Falta ${campo.toLowerCase()}.`)
    .max(max, `${campo} no puede superar ${max} caracteres.`);

/**
 * Los textos que IDENTIFICAN la celda o la fila del archivo (el valor del lote, la REFERENCIA y la LINEA_ORDINAL, los textos de GML y el código
 * del embarque tal como vinieron) admiten lo mismo que la celda en `filaImportacionCompraSchema` (`MAX_CELDA`): así todo grupo de «por corregir»
 * que arma el servidor (con el texto completo de la celda) es corregible (QA H1 de la 08n). Lo que se escribe son ids, meses y unidades, con sus
 * propios topes. El cuerpo sigue acotado por `MAX_CORRECCIONES` y por `MAX_BYTES_CUERPO`.
 */
const MAX_TEXTO_CELDA_CORRECCION = MAX_CELDA;

/** Por valor: el texto de la celda tal como vino (se compara normalizado, §3.4). */
const correccionPorValor = z.strictObject({ valor: textoCorreccion("El texto corregido", 1, MAX_TEXTO_CELDA_CORRECCION) }, { error: MENSAJE_CLAVE_CORRECCION });
/** Por fila: el número de fila del reporte, con su REFERENCIA y su LINEA_ORDINAL tal como vinieron (si no coinciden, se descarta). */
const correccionPorFila = z.strictObject(
  {
    fila: z.number("La fila debe ser un número.").int("La fila debe ser un entero.").min(1, "La fila empieza en 1.").max(MAX_FILAS_IMPORTACION, "La fila no existe."),
    referencia: textoCorreccion("La referencia", 0, MAX_TEXTO_CELDA_CORRECCION),
    linea_ordinal: textoCorreccion("La línea", 0, MAX_TEXTO_CELDA_CORRECCION),
  },
  { error: MENSAJE_CLAVE_CORRECCION },
);
const textosGml = z.strictObject(
  {
    genero: textoCorreccion("El género", 0, MAX_TEXTO_CELDA_CORRECCION),
    mundo: textoCorreccion("El mundo", 0, MAX_TEXTO_CELDA_CORRECCION),
    linea: textoCorreccion("La línea", 0, MAX_TEXTO_CELDA_CORRECCION),
    equivalencia: textoCorreccion("La equivalencia", 0, MAX_TEXTO_CELDA_CORRECCION),
  },
  { error: MENSAJE_CLAVE_CORRECCION },
);

export const correccionSchema = z.discriminatedUnion(
  "campo",
  [
    // Marca elegida o recién creada. Por valor si la celda trae texto; por fila si venía vacía.
    z.strictObject({ campo: z.literal("marca"), donde: z.union([correccionPorValor, correccionPorFila]), marca_id: uuid("La marca elegida") }, { error: MENSAJE_CLAVE_CORRECCION }),
    // Género, mundo, línea y equivalencia: por valor = la misma combinación de textos en todas las filas.
    z.strictObject(
      {
        campo: z.literal("gml"),
        donde: z.union([z.strictObject({ valor: textosGml }, { error: MENSAJE_CLAVE_CORRECCION }), correccionPorFila]),
        genero_mundo_linea_id: uuid("El género, mundo y línea elegidos"),
        equivalencia_id: uuid("La equivalencia elegida").nullable(),
      },
      { error: MENSAJE_CLAVE_CORRECCION },
    ),
    // LLEGADA ilegible: el mes para todas las filas con ese texto (solo por valor).
    z.strictObject({ campo: z.literal("llegada"), donde: correccionPorValor, periodo: mesSchema }, { error: MENSAJE_CLAVE_CORRECCION }),
    // Entregas de una fila (solo por fila): reemplazan LLEGADA y ENTREGAS de esa fila.
    z.strictObject(
      {
        campo: z.literal("entregas"),
        donde: correccionPorFila,
        entregas: z
          .array(
            z.strictObject(
              {
                periodo: mesSchema,
                unidades: z.number("Las unidades deben ser un número.").int("Las unidades deben ser un entero.").min(1, "Cada entrega lleva al menos 1 unidad.").max(MAX_UNIDADES_LINEA, `Una entrega no puede superar ${MAX_UNIDADES_LINEA} unidades.`),
              },
              { error: MENSAJE_CLAVE_CORRECCION },
            ),
            "Las entregas deben ser una lista.",
          )
          .min(1, "Indica al menos una entrega.")
          .max(MAX_ENTREGAS, `Una línea admite hasta ${MAX_ENTREGAS} entregas.`),
      },
      { error: MENSAJE_CLAVE_CORRECCION },
    ),
    // Viaje por código. `null` = importar esas filas sin viaje.
    z.strictObject({ campo: z.literal("viaje"), donde: correccionPorValor, viaje_id: uuid("El viaje elegido").nullable() }, { error: MENSAJE_CLAVE_CORRECCION }),
    // Embarque por (código, mes de las filas). `null` = sin embarque y sin paquete; `paquete_id`, un paquete abierto de ese embarque (I8).
    z
      .strictObject(
        {
          campo: z.literal("embarque"),
          donde: z.strictObject({ valor: textoCorreccion("El código del embarque", 1, MAX_TEXTO_CELDA_CORRECCION), mes: mesSchema.nullable() }, { error: MENSAJE_CLAVE_CORRECCION }),
          embarque_id: uuid("El embarque elegido").nullable(),
          paquete_id: uuid("El paquete elegido").nullable().default(null),
        },
        { error: MENSAJE_CLAVE_CORRECCION },
      )
      .refine((c) => c.embarque_id !== null || c.paquete_id === null, { message: "Para importar sin embarque, deja también el paquete vacío.", path: ["paquete_id"] }),
  ],
  { error: "Cada corrección dice qué campo corrige: marca, gml, llegada, entregas, viaje o embarque." },
);
export type CorreccionImportar = z.infer<typeof correccionSchema>;

const ETIQUETA_CAMPO_CORRECCION: Record<CorreccionImportar["campo"], string> = {
  marca: "marca",
  gml: "género, mundo y línea",
  llegada: "llegada",
  entregas: "entregas",
  viaje: "viaje",
  embarque: "embarque",
};

const sinBordesMayusculas = (t: string) => t.trim().toUpperCase();

/**
 * 08n (§3.4): la clave con que una corrección (y un grupo de «por corregir») se compara: por fila, `fila:N`; marca, `normalizarNombre`; GML, la
 * cuarteta de `normalizarNombre`; LLEGADA y viaje, el texto recortado en mayúsculas (`normalizarCodigo`); embarque, el código y el mes. La usan
 * el esquema (una sola corrección por campo y lugar) y `correcciones-importar.ts` (a qué filas toca y la `clave` de cada grupo).
 */
export function claveDondeCorreccion(c: Pick<CorreccionImportar, "campo" | "donde">): string {
  const donde = c.donde as { fila?: number; valor?: unknown; mes?: string | null };
  if (typeof donde.fila === "number") return `fila:${donde.fila}`;
  const v = donde.valor;
  if (c.campo === "gml" && typeof v === "object" && v !== null) {
    const g = v as { genero: string; mundo: string; linea: string; equivalencia: string };
    return [g.genero, g.mundo, g.linea, g.equivalencia].map(normalizarNombre).join("|");
  }
  const texto = typeof v === "string" ? v : "";
  if (c.campo === "marca") return normalizarNombre(texto);
  if (c.campo === "embarque") return `${sinBordesMayusculas(texto)}|${donde.mes ?? ""}`;
  return sinBordesMayusculas(texto);
}

/** `${campo}|${claveDondeCorreccion}`: estable entre vistas previas del mismo archivo. */
export const claveCorreccion = (c: Pick<CorreccionImportar, "campo" | "donde">): string => `${c.campo}|${claveDondeCorreccion(c)}`;

/** «para "BRISA"», «para la fila 12» o «para "EMB-PRUEBA" (2026-11)»: el lugar de una corrección en un mensaje. */
export function lugarDeCorreccion(c: Pick<CorreccionImportar, "campo" | "donde">): string {
  const donde = c.donde as { fila?: number; valor?: unknown; mes?: string | null };
  if (typeof donde.fila === "number") return `la fila ${donde.fila}`;
  const v = donde.valor;
  if (typeof v === "object" && v !== null) {
    const g = v as { genero: string; mundo: string; linea: string; equivalencia: string };
    const partes = [g.genero, g.mundo, g.linea, g.equivalencia].map((x) => x.trim()).filter((x) => x !== "");
    return `"${partes.join(" · ")}"`;
  }
  return `"${typeof v === "string" ? v.trim() : ""}"`;
}

export const correccionesSchema = z
  .array(correccionSchema, "Las correcciones deben ser una lista.")
  .max(MAX_CORRECCIONES, "Son demasiadas correcciones: corrige el archivo y vuelve a subirlo.")
  .superRefine((lista, ctx) => {
    const vistas = new Set<string>();
    for (const [i, c] of lista.entries()) {
      const clave = claveCorreccion(c);
      if (vistas.has(clave)) {
        const donde = c.donde as { fila?: number; valor?: unknown };
        const lugar = typeof donde.fila === "number" ? `la fila ${donde.fila}` : `"${c.campo === "marca" ? normalizarNombre(String(donde.valor)) : lugarDeCorreccion(c).slice(1, -1)}"`;
        ctx.addIssue({ code: "custom", path: [i], message: `Hay dos correcciones de ${ETIQUETA_CAMPO_CORRECCION[c.campo]} para ${lugar}: deja una sola.` });
      }
      vistas.add(clave);
    }
  });

/**
 * 08p E2 (§3.7): una fila de la hoja `PAGOS`, una parte por fila. Todo texto de celda: `pagos-importar.ts` la interpreta y avisa por fila en vez
 * de dar `400`. `con_igv` vale en cualquiera de las filas de la compra (la ficha pide la primera).
 */
export const filaPagoImportacionSchema = z.object({
  proveedor: celda("proveedor"),
  referencia: celda("referencia"),
  con_igv: celda("con_igv"),
  tipo: celda("tipo"),
  fecha: celda("fecha"),
  monto: celda("monto"),
  nota: celdaTexto("nota", MAX_CELDA_NOTA).default(""),
  pagado_el: celda("pagado_el"),
});
export type FilaPagoImportacion = z.infer<typeof filaPagoImportacionSchema>;

/** Una importación trae filas de compras o, para completar compras que ya existen, solo la hoja `PAGOS` (08p E2). */
export function exigirFilasOPagos(v: { filas: readonly unknown[]; pagos: readonly unknown[] }, ctx: z.RefinementCtx): void {
  if (v.filas.length === 0 && v.pagos.length === 0) ctx.addIssue({ code: "custom", path: ["filas"], message: "No hay filas que importar." });
}

/** El cuerpo sin la regla «filas o pagos» (zod no deja ampliar un objeto con reglas): lo amplía `importarComprasConAgrupadoresSchema`. */
export const importarComprasBaseSchema = z.object({
  modo: z.enum(["previsualizar", "aplicar"], "El modo debe ser previsualizar o aplicar."),
  carga_inicial: z.boolean("carga_inicial debe ser verdadero o falso.").default(false),
  filas: z
    .array(filaImportacionCompraSchema)
    .max(MAX_FILAS_IMPORTACION, "Se admiten hasta 10 000 filas por importación.")
    .default([]),
  /** 08p E2: la hoja `PAGOS` (forma de pago). Con ella, `filas` puede venir vacía: completa compras que ya existen. */
  pagos: z
    .array(filaPagoImportacionSchema, "La hoja PAGOS debe ser una lista de filas.")
    .max(MAX_FILAS_PAGOS, "Se admiten hasta 20 000 filas en la hoja PAGOS.")
    .default([]),
  mezcla: z
    .array(filaMezclaImportacionSchema)
    .max(MAX_FILAS_MEZCLA, "Se admiten hasta 20 000 filas en la hoja MEZCLA.")
    .default([]),
  /** Nombre del archivo que se importa: solo para el motivo «Importado de <archivo>» del cambio de OC (§3.7). Opcional. */
  archivo_nombre: z.string("El nombre del archivo debe ser texto.").trim().max(120, "El nombre del archivo no puede superar 120 caracteres.").optional(),
  /**
   * 08h (decisión 293, R-26): por qué se cargan compras ya hechas sin pasar por JPA ni SA. Obligatorio (1 a 300) con `carga_inicial = true`: lo
   * exige el servicio DESPUÉS del rol (un planner recibe `403`, no `400`) y otra vez `importar_compra`. Sin carga inicial se ignora.
   */
  motivo: textoOpcional("El motivo", MAX_MOTIVO_EVENTO),
  /** 08k: el proveedor elegido o creado para cada nombre del archivo que no entraba (opcional; vacío = ninguno). */
  resoluciones_proveedor: resolucionesProveedorSchema.optional(),
  /** 08n (§3.2): lo corregido en pantalla (marca, GML, llegada, entregas, viaje y embarque). Opcional; vacío = ninguna. */
  correcciones: correccionesSchema.optional(),
});
export const importarComprasSchema = importarComprasBaseSchema.superRefine(exigirFilasOPagos);
export type ImportarCompras = z.infer<typeof importarComprasSchema>;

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

/** `?etapa=a,b,c`: cada valor del catálogo de §2.1 (sin repetir); otro valor, `400`. */
const etapasConsulta = z
  .string()
  .transform((v, ctx): EtapaCompra[] => {
    const valores = [...new Set(v.split(",").map((x) => x.trim()).filter((x) => x !== ""))];
    const malas = valores.filter((x) => !(ETAPAS_COMPRA as readonly string[]).includes(x));
    if (valores.length === 0 || malas.length > 0) {
      ctx.addIssue({ code: "custom", message: `La etapa debe ser ${ETAPAS_COMPRA.join(", ")} (separadas por comas).` });
      return [];
    }
    return valores as EtapaCompra[];
  });

/**
 * `GET /api/compras?estado&proveedor_id&origen&llegada_desde&llegada_hasta&genero_id&mundo_id&linea_id&marca_id&mio=1&por_confirmar=1&q=`
 * más, desde la ficha 08b, `viaje_id=<uuid>|sin_viaje` y `embarque_id=<uuid>`. La API nunca lee la cookie del viaje activo (R22): la pantalla
 * manda `viaje_id` explícito.
 */
export const comprasQuerySchema = z
  .object({
    estado: z.enum(ESTADOS_COMPRA, "El estado debe ser borrador, confirmada, recibida o cancelada.").optional(),
    proveedor_id: uuid("El proveedor").optional(),
    origen: z.enum(ORIGENES_COMPRA, "El origen debe ser comprador, carga_inicial o intercompany_cd.").optional(),
    llegada_desde: mesSchema.optional(),
    llegada_hasta: mesSchema.optional(),
    genero_id: uuid("El género").optional(),
    mundo_id: uuid("El mundo").optional(),
    linea_id: uuid("La línea").optional(),
    marca_id: uuid("La marca").optional(),
    viaje_id: z.union([uuid("El viaje"), z.literal("sin_viaje")], "El viaje debe ser un identificador o «sin_viaje».").optional(),
    embarque_id: uuid("El embarque").optional(),
    mio: bandera("mio"),
    por_confirmar: bandera("por_confirmar"),
    /** `vencido`: solo las compras con algún hito `vencido`; un ingreso «por confirmar» no entra (08b-1b §3.2). */
    proximo_hito: z.literal("vencido", "proximo_hito solo admite «vencido».").optional(),
    /** Busca en código X (`numero`), `numero_oc` y `referencia` (08b-1b). */
    q: z.string().trim().max(100, "La búsqueda no puede superar 100 caracteres.").optional(),
    /** 08h: una o varias etapas separadas por comas (`?etapa=negociacion,propuesta`). */
    etapa: etapasConsulta.optional(),
    /** 08h: `mias` = las que puedo aprobar ahora (designado en el paso pendiente o, el admin, en sustitución). */
    por_aprobar: z.literal("mias", "por_aprobar solo admite «mias».").optional(),
    /** 08h: solo las que llegaron a OC emitida sin JPA ni SA (carga inicial o anteriores a las etapas). */
    sin_aprobacion: bandera("sin_aprobacion"),
    /** 08h: trae `etapas` (historial de etapas) de cada compra, para la hoja `ETAPAS` del Excel; sin ella, `etapas` va vacío. */
    con_etapas: bandera("con_etapas"),
    /**
     * 08p, siempre sobre compras no canceladas. `sin` = ninguna parte de pago («Sin forma de pago»). E2: `no_cuadra` = las partes no suman el
     * valor para pagar («Pagos no cuadran»); `con_avisos` = algún aviso de fecha («Revisar fechas de pago»).
     */
    forma_pago: z.enum(FILTROS_FORMA_PAGO, "forma_pago solo admite «sin», «no_cuadra» o «con_avisos».").optional(),
  })
  .refine((v) => v.llegada_desde === undefined || v.llegada_hasta === undefined || v.llegada_desde <= v.llegada_hasta, {
    message: "«llegada_desde» no puede ser posterior a «llegada_hasta».",
    path: ["llegada_hasta"],
  });
export type ComprasQuery = z.infer<typeof comprasQuerySchema>;

/** `GET /api/compras/pagos?pagados=1` (08p E2): suma las partes pagadas de los últimos 12 meses. */
export const hojaPagosQuerySchema = z.object({ pagados: bandera("pagados") });
export type HojaPagosQuery = z.infer<typeof hojaPagosQuerySchema>;
