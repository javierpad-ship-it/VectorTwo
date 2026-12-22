import type { ArbolRespuesta } from "@/lib/arbol/tipos-api";
import type { OpcionesAgrupadoresApi } from "@/lib/compras/agrupadores/tipos-api";
import { COLUMNAS_COMPRAS_AGRUPADOR } from "@/lib/compras/agrupadores/tipos";
import { COLUMNAS_PAGOS_ARCHIVO, ENCABEZADOS_PAGOS_ARCHIVO, FILAS_EJEMPLO_PAGOS, HOJA_PAGOS_ARCHIVO, type CampoPagoArchivo } from "@/lib/compras/hoja-pagos-archivo";
import { MAX_NOMBRE_PROVEEDOR, MAX_NOTA_LINEA, MAX_NOTA_PAGO, MAX_REFERENCIA } from "@/lib/compras/tipos";
import type { MarcaFila } from "@/lib/marcas/tipos-api";
import { celdaSegura } from "@/lib/mesa/excel";
import type { Hoja } from "@/lib/proyeccion/excel";
import type { ProveedorListadoApi } from "@/lib/proveedores/tipos-api";
import type { TiendaFila } from "@/lib/tiendas/tipos-api";
import type { CampoImportador } from "@/components/importador/tipos";
import type { CampoCompra } from "./use-importar-compras";
import { ENCABEZADO_MODALIDADES_GUIA, FILAS_MODALIDADES_GUIA, lineasGuiaImportar, lineasGuiaPagos, SECCION_GUIA_PAGOS, SECCION_GUIA_PLANTILLA } from "./guia-importar";
import { marcaAdmiteLote, textoCuandoCuentanEnFrase } from "./vista-captura";

/**
 * La plantilla de «Importar compras» (pura, sin navegador): las columnas que reconoce el importador (`CAMPOS_COMPRAS`), la hoja `COMPRAS`
 * con la fila de ejemplo y el libro completo que se descarga: `COMPRAS`, `INSTRUCCIONES` (cómo llenar el archivo, cómo funciona y una fila
 * por columna) y una hoja por catálogo con los valores válidos de quien descarga (`GML`, `MARCAS`, `PROVEEDORES`, `DESTINOS`, `VIAJES`,
 * `EMBARQUES` y `PAQUETES`, solo los activos). Un catálogo que no se pudo leer no frena la descarga: su hoja no va y `INSTRUCCIONES` lo
 * dice. La descarga (lectura de catálogos y SheetJS) vive en `use-plantilla-compras.ts`.
 *
 * 08n (§4.7, decisión 542): la plantilla ya no pide `AGRUPACION_MARCA` (la agrupación sale de la marca) ni trae la hoja `AGRUPACIONES`; un
 * archivo viejo con la columna se sigue mapeando solo (el campo `agrupacion_marca` se queda en `CAMPOS_COMPRAS`). LLEGADA y ENTREGAS salen con
 * celdas vacías en formato Texto creadas de antemano (`FILAS_TEXTO_PLANTILLA`), para que Excel no convierta `2026-12` en una fecha.
 */

/** Columnas de la plantilla. El ordinal de la línea se rotula `LINEA_ORDINAL` para no confundirlo con la línea de producto (`LINEA`). */
export const CAMPOS_COMPRAS: CampoImportador<CampoCompra>[] = [
  { campo: "proveedor", etiqueta: "Proveedor", alias: ["PROVEEDOR", "NOMBRE_PROVEEDOR"] },
  { campo: "fecha_compra", etiqueta: "Fecha de la compra", alias: ["FECHA_COMPRA", "FECHA"] },
  { campo: "referencia", etiqueta: "Referencia", alias: ["REFERENCIA", "REF", "PO"] },
  { campo: "linea_ordinal", etiqueta: "Número de línea", alias: ["LINEA_ORDINAL", "N_LINEA", "NRO_LINEA", "NUMERO_LINEA", "ORDINAL", "ITEM"] },
  { campo: "unidades", etiqueta: "Unidades", alias: ["UNIDADES", "CANTIDAD", "UNID"] },
  { campo: "tipo", etiqueta: "Tipo", alias: ["TIPO"], opcional: true, hint: "ESPECIFICA o UNA_MARCA; vacío = específica." },
  { campo: "genero", etiqueta: "Género", alias: ["GENERO"], opcional: true, hint: "Solo en líneas específicas." },
  { campo: "mundo", etiqueta: "Mundo", alias: ["MUNDO"], opcional: true, hint: "Solo en líneas específicas." },
  { campo: "linea", etiqueta: "Línea de producto", alias: ["LINEA", "LINEA_PRODUCTO"], opcional: true, hint: "Solo en líneas específicas." },
  { campo: "equivalencia", etiqueta: "Equivalencia", alias: ["EQUIVALENCIA"], opcional: true, hint: "Solo si el nodo se abre a equivalencias." },
  { campo: "marca", etiqueta: "Marca", alias: ["MARCA"], opcional: true, hint: "La agrupación sale de la marca." },
  { campo: "agrupacion_marca", etiqueta: "Agrupación de marca", alias: ["AGRUPACION_MARCA", "AGRUPACION_DE_MARCA", "AGRUPACION"], opcional: true, hint: "Columna vieja: si viene, manda MARCA." },
  { campo: "tallas", etiqueta: "Tallas", alias: ["TALLAS", "TALLA"], opcional: true, hint: "centrales, extremas o ambas." },
  { campo: "costo_unitario", etiqueta: "Costo unitario", alias: ["COSTO_UNITARIO", "COSTO", "COSTO_U"], opcional: true },
  { campo: "moneda", etiqueta: "Moneda", alias: ["MONEDA"], opcional: true, hint: "PEN o USD." },
  { campo: "llegada", etiqueta: "Llegada (aaaa-mm)", alias: ["LLEGADA", "MES_LLEGADA"], opcional: true, hint: "Una sola entrega; una fecha se lee como su mes." },
  { campo: "entregas", etiqueta: "Entregas (cronograma)", alias: ["ENTREGAS", "CRONOGRAMA"], opcional: true, hint: "2026-11:300;2026-12:200; manda sobre la llegada." },
  { campo: "recibidas", etiqueta: "Unidades ya recibidas", alias: ["RECIBIDAS", "UNIDADES_RECIBIDAS"], opcional: true, hint: "Solo en la carga inicial: lo que ya está en el stock." },
  { campo: "destino", etiqueta: "Destino", alias: ["DESTINO"], opcional: true, hint: "CD, un código de tienda o DIRECTO." },
  { campo: "alcance", etiqueta: "Alcance", alias: ["ALCANCE"], opcional: true, hint: "Solo en UNA_MARCA: HOMBRE;URBANO,CASUAL." },
  // Ficha 08b §3.9: códigos de agrupadores. No entran en la huella de la línea. 08n: si el código no existe, se elige o se crea al previsualizar.
  { campo: "viaje", etiqueta: "Viaje (código)", alias: ["VIAJE", "CODIGO_VIAJE"], opcional: true, hint: "Código de la hoja VIAJES; se asigna a la compra. Si no existe, al previsualizar lo eliges o lo creas." },
  { campo: "embarque", etiqueta: "Embarque (código)", alias: ["EMBARQUE", "CODIGO_EMBARQUE"], opcional: true, hint: "Código de la hoja EMBARQUES. LLEGADA debe caer en su mes y la línea lleva una sola entrega. Si no existe, al previsualizar lo eliges o lo creas." },
  { campo: "paquete", etiqueta: "Paquete (código)", alias: ["PAQUETE", "CODIGO_PAQUETE"], opcional: true, hint: "Código de un paquete de ese embarque. Exige EMBARQUE." },
  // Ficha 08b-1b §3.7: el número de la orden de compra real. No sirve para encontrar ni crear la compra (eso es PROVEEDOR + REFERENCIA), no entra
  // en la huella de la línea y vacía no borra la OC guardada. ORDEN_DE_COMPRA ya no se reconoce solo: antes caía en REFERENCIA y ahora sería ambiguo.
  {
    campo: "oc",
    etiqueta: "OC (número de la orden de compra)",
    alias: ["OC", "NUMERO_OC", "NRO_OC", "N_OC"],
    opcional: true,
    hint: "Opcional; la misma en todas las filas de la compra. Vacía no borra la OC que ya tiene. El comprador solo la pone en compras nuevas o en su borrador.",
  },
  { campo: "nota", etiqueta: "Nota", alias: ["NOTA", "NOTAS"], opcional: true },
];

// 08n (§4.7): sin AGRUPACION_MARCA.
const COLUMNAS_PLANTILLA_BASE = ["PROVEEDOR", "FECHA_COMPRA", "REFERENCIA", "OC", "LINEA_ORDINAL", "TIPO", "GENERO", "MUNDO", "LINEA", "EQUIVALENCIA", "MARCA", "TALLAS", "UNIDADES", "COSTO_UNITARIO", "MONEDA", "LLEGADA", "ENTREGAS", "RECIBIDAS", "DESTINO", "ALCANCE"];
const FILA_EJEMPLO_BASE = ["Proveedor Norte", "2026-10-14", "PO-2211", "", "1", "ESPECIFICA", "HOMBRE", "URBANO", "DENIM", "", "ALFA", "centrales", "500", "38", "PEN", "", "2026-11:300;2026-12:200", "0", "CD", ""];
const NOTA_EJEMPLO = "Fila de ejemplo: bórrala o reemplázala";

/**
 * La hoja `COMPRAS`: sin carga inicial no hay `RECIBIDAS` (solo vale con la carga inicial). `OC` (08b-1b §3.7) va junto a REFERENCIA y la fila de
 * ejemplo la deja vacía. Las columnas VIAJE, EMBARQUE y PAQUETE (ficha 08b §3.9) van al final, antes de NOTA, y la fila de ejemplo las deja vacías:
 * con un código que no existe, la fila saldría omitida.
 */
export function plantillaCompras(cargaInicial: boolean): { columnas: string[]; fila: string[] } {
  const quitarRecibidas = (xs: string[], base: string[]) => (cargaInicial ? xs : xs.filter((_, i) => base[i] !== "RECIBIDAS"));
  const agrupadores = COLUMNAS_COMPRAS_AGRUPADOR.map((c) => c.encabezado);
  return {
    columnas: [...quitarRecibidas(COLUMNAS_PLANTILLA_BASE, COLUMNAS_PLANTILLA_BASE), ...agrupadores, "NOTA"],
    fila: [...quitarRecibidas(FILA_EJEMPLO_BASE, COLUMNAS_PLANTILLA_BASE), ...agrupadores.map(() => ""), NOTA_EJEMPLO],
  };
}

export const NOMBRE_PLANTILLA_COMPRAS = "plantilla-compras.xlsx";

/**
 * 08n (§4.7, I4): cuántas filas de COMPRAS llevan, en LLEGADA y ENTREGAS, una celda vacía de texto creada de antemano (`t: "s"`, `v: ""`,
 * `z: "@"`). En SheetJS el formato solo vive en las celdas que existen; así Excel guarda `2026-12` como texto y no como el 1-dic-2026.
 * `hojaATabla` descarta las filas vacías: la lectura no cambia.
 */
export const FILAS_TEXTO_PLANTILLA = 2_000;
/** Las columnas de COMPRAS que salen en formato Texto. */
export const COLUMNAS_TEXTO_PLANTILLA = ["LLEGADA", "ENTREGAS"] as const;

/** Una celda de SheetJS (lo mínimo que se escribe aquí). */
type CeldaHoja = { t: string; v: unknown; z?: string };
type HojaSheetJs = Record<string, unknown> & { "!ref"?: string };

/**
 * Pone en formato Texto (`z: "@"`) las columnas LLEGADA y ENTREGAS de la hoja COMPRAS ya construida: la cabecera queda igual, las celdas con
 * valor (la fila de ejemplo) pasan a texto y, hasta `filas` filas de datos, se crean celdas vacías de texto. Amplía el rango de la hoja. Recibe
 * las utilidades de SheetJS (pura respecto del navegador).
 */
export function celdasTextoPlantilla(utils: Pick<typeof import("xlsx").utils, "encode_cell" | "decode_range" | "encode_range">, hoja: HojaSheetJs, columnas: readonly string[], filas: number = FILAS_TEXTO_PLANTILLA): void {
  const indices = COLUMNAS_TEXTO_PLANTILLA.map((c) => columnas.indexOf(c)).filter((i) => i >= 0);
  if (indices.length === 0) return;
  for (const c of indices) {
    for (let r = 1; r <= filas; r++) {
      const ref = utils.encode_cell({ r, c });
      const actual = hoja[ref] as CeldaHoja | undefined;
      hoja[ref] = actual ? { ...actual, t: "s", v: String(actual.v ?? ""), z: "@" } : { t: "s", v: "", z: "@" };
    }
  }
  const rango = hoja["!ref"] ? utils.decode_range(hoja["!ref"]) : { s: { r: 0, c: 0 }, e: { r: 0, c: columnas.length - 1 } };
  rango.e.r = Math.max(rango.e.r, filas);
  rango.e.c = Math.max(rango.e.c, ...indices);
  hoja["!ref"] = utils.encode_range(rango);
}

// ─── Hoja PAGOS (08p E2, §4.4) ───

/** La hoja `PAGOS`: la cabecera y dos filas de ejemplo (30 % de adelanto y el saldo a crédito de la compra de ejemplo). `MONTO` es un número. */
export function plantillaPagos(): Hoja {
  return [[...ENCABEZADOS_PAGOS_ARCHIVO], ...FILAS_EJEMPLO_PAGOS.map((f) => COLUMNAS_PAGOS_ARCHIVO.map(({ campo }) => (campo === "monto" ? Number(f.monto) : f[campo])))];
}

/** El formato de cada columna de `PAGOS`: fechas que Excel muestra como fecha, `MONTO` con dos decimales y las claves como texto. */
export const FORMATO_COLUMNA_PAGOS: Partial<Record<CampoPagoArchivo, string>> = { proveedor: "@", referencia: "@", fecha: "yyyy-mm-dd", pagado_el: "yyyy-mm-dd", monto: "#,##0.00" };

/** `aaaa-mm-dd` a la serie de Excel (sin zona horaria). */
const isoASerie = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 25_569;

/**
 * Da formato a la hoja `PAGOS` ya construida, en la fila de ejemplo y en `filas` filas vacías creadas de antemano: así Excel guarda como fecha lo
 * que se escribe en FECHA y PAGADO_EL, no convierte la referencia «3-14» en una fecha y muestra el monto con dos decimales.
 */
export function celdasPlantillaPagos(utils: Pick<typeof import("xlsx").utils, "encode_cell" | "encode_range">, hoja: HojaSheetJs, filas: number = FILAS_TEXTO_PLANTILLA): void {
  COLUMNAS_PAGOS_ARCHIVO.forEach(({ campo }, c) => {
    const z = FORMATO_COLUMNA_PAGOS[campo];
    if (z === undefined) return;
    for (let r = 1; r <= filas; r++) {
      const ref = utils.encode_cell({ r, c });
      const actual = hoja[ref] as CeldaHoja | undefined;
      const vacia = actual === undefined || actual.v === "" || actual.v === undefined || actual.v === null;
      if (z === "@") hoja[ref] = { t: "s", v: vacia ? "" : String(actual.v), z };
      else if (vacia) hoja[ref] = { t: "z", v: undefined, z };
      else hoja[ref] = { t: "n", v: campo === "monto" ? actual.v : isoASerie(String(actual.v)), z };
    }
  });
  hoja["!ref"] = utils.encode_range({ s: { r: 0, c: 0 }, e: { r: filas, c: COLUMNAS_PAGOS_ARCHIVO.length - 1 } });
}

// ─── Catálogos de la plantilla ───

/** Lo que la plantilla lee para sus hojas de valores válidos. Cada uno, `null` si no se pudo leer. */
export type CatalogoPlantilla = {
  arbol: ArbolRespuesta | null;
  marcas: readonly MarcaFila[] | null;
  tiendas: readonly TiendaFila[] | null;
  proveedores: readonly Pick<ProveedorListadoApi, "nombre" | "moneda" | "activo" | "contacto_compras">[] | null;
  agrupadores: Pick<OpcionesAgrupadoresApi, "viajes" | "embarques" | "paquetes"> | null;
};
export type ClaveCatalogoPlantilla = keyof CatalogoPlantilla;

export const CATALOGO_PLANTILLA_VACIO: CatalogoPlantilla = { arbol: null, marcas: null, tiendas: null, proveedores: null, agrupadores: null };

/** Cómo se nombra cada catálogo en el aviso de «no se pudo leer» (con las hojas que no vienen). */
export const ETIQUETA_CATALOGO_PLANTILLA: Record<ClaveCatalogoPlantilla, string> = {
  arbol: "géneros, mundos y líneas (hoja GML)",
  marcas: "marcas (hoja MARCAS)",
  tiendas: "tiendas (hoja DESTINOS)",
  proveedores: "proveedores (hoja PROVEEDORES)",
  agrupadores: "viajes y embarques (hojas VIAJES, EMBARQUES y PAQUETES)",
};

/** Una lectura por catálogo (en la app, de la caché de catálogos de la pestaña o de la API). */
export type LectoresPlantilla = { [K in ClaveCatalogoPlantilla]: () => Promise<NonNullable<CatalogoPlantilla[K]>> };

/** Lee todos los catálogos a la vez; el que falla queda en `null` (nunca rechaza: la plantilla se descarga igual). */
export async function leerCatalogoPlantilla(lectores: LectoresPlantilla): Promise<CatalogoPlantilla> {
  const leer = async <K extends ClaveCatalogoPlantilla>(clave: K): Promise<CatalogoPlantilla[K]> => {
    try {
      return await lectores[clave]();
    } catch {
      return null;
    }
  };
  const [arbol, marcas, tiendas, proveedores, agrupadores] = await Promise.all([
    leer("arbol"),
    leer("marcas"),
    leer("tiendas"),
    leer("proveedores"),
    leer("agrupadores"),
  ]);
  return { arbol, marcas, tiendas, proveedores, agrupadores };
}

/** El aviso en pantalla tras descargar sin algunos catálogos. */
export const textoPlantillaIncompleta = (faltan: readonly ClaveCatalogoPlantilla[]): string =>
  `La plantilla se descargó sin estos catálogos, que no se pudieron leer: ${faltan.map((c) => ETIQUETA_CATALOGO_PLANTILLA[c]).join("; ")}. Las hojas COMPRAS y PAGOS y las instrucciones vienen completas; vuelve a descargarla más tarde para tener los valores válidos.`;

const porNombre = (a: string, b: string) => a.localeCompare(b, "es");
const si = (v: boolean) => (v ? "Sí" : "No");
/** Los textos que vienen de la base van con `celdaSegura` (seguridad B4): un nombre que empieza por `=`, `+`, `-` o `@` no se lee como fórmula. */
const segura = (h: Hoja): Hoja => h.map((fila, i) => (i === 0 ? fila : fila.map(celdaSegura)));

/**
 * `GML`: un nodo vigente por fila (género, mundo y línea activos); los que se planifican por equivalencia, una fila por equivalencia activa
 * (y una con EQUIVALENCIA vacía si tienen la genérica «sin equivalencia»).
 */
export function hojaGml(arbol: ArbolRespuesta): Hoja {
  const filas: Hoja = [];
  const generos = [...arbol.generos].filter((g) => g.activo).sort((a, b) => a.orden - b.orden || porNombre(a.nombre, b.nombre));
  for (const g of generos) {
    const mundos = [...g.mundos].filter((m) => m.activo).sort((a, b) => a.orden - b.orden || porNombre(a.nombre, b.nombre));
    for (const m of mundos) {
      for (const l of [...m.lineas].filter((x) => x.vigente).sort((a, b) => porNombre(a.nombre, b.nombre))) {
        if (l.nivel_planificacion !== "GMLE") {
          filas.push([g.nombre, m.nombre, l.nombre, "", "Por línea: deja EQUIVALENCIA vacía"]);
          continue;
        }
        const activas = l.equivalencias.filter((e) => e.activo);
        const conNombre = activas.filter((e) => !e.es_generica).sort((a, b) => porNombre(a.nombre, b.nombre));
        for (const e of conNombre) filas.push([g.nombre, m.nombre, l.nombre, e.nombre, "Por equivalencia"]);
        if (activas.some((e) => e.es_generica)) filas.push([g.nombre, m.nombre, l.nombre, "", "Por equivalencia: vacía = sin equivalencia"]);
        if (activas.length === 0) filas.push([g.nombre, m.nombre, l.nombre, "", "Por equivalencia, pero no tiene ninguna activa: pide que la activen"]);
      }
    }
  }
  return segura([["GENERO", "MUNDO", "LINEA", "EQUIVALENCIA", "COMO SE PLANIFICA"], ...filas]);
}

/**
 * `MARCAS`: las activas, con su código, su agrupación, la marca con la que cuenta (si es de un conjunto) y si admite un lote UNA_MARCA. 08n: la
 * columna de la agrupación es informativa (no hay que llenarla en COMPRAS).
 */
export function hojaMarcas(marcas: readonly MarcaFila[]): Hoja {
  const filas: Hoja = [...marcas]
    .filter((m) => m.activo)
    .sort((a, b) => porNombre(a.nombre, b.nombre))
    .map((m) => {
      const unidad = m.unidad_marca_id !== m.id ? (marcas.find((x) => x.id === m.unidad_marca_id)?.nombre ?? "") : "";
      // Sin la modalidad (el comprador no recibe la configuración de planificación) no se puede afirmar «No»: va vacía.
      const u = marcas.find((x) => x.id === m.unidad_marca_id) ?? m;
      return [m.nombre, m.codigo ?? "", m.agrupacion_marca?.nombre ?? "", unidad, u.modalidad_efectiva === null ? "" : si(marcaAdmiteLote(m.id, marcas))];
    });
  return segura([["MARCA", "CODIGO", ENCABEZADO_AGRUPACION_MARCAS, "CUENTA COMO", "ADMITE UNA_MARCA"], ...filas]);
}

/** 08n (§4.7): el encabezado de la agrupación en la hoja MARCAS, para que nadie lo tome por una columna que hay que llenar. */
export const ENCABEZADO_AGRUPACION_MARCAS = "AGRUPACIÓN DE LA MARCA (informativa)";

/**
 * `PROVEEDORES`: todos los activos, por nombre, con su moneda habitual y (08k §4.7) si tienen un contacto para compras («Sí» o «No»), para
 * que quien arma el archivo vea por qué un nombre no sirve. NUNCA el teléfono ni el correo (decisión 510: el directorio con contactos es del
 * admin). Un nombre que no está aquí, o con «No», se resuelve al previsualizar: el importador ya no crea proveedores.
 */
export function hojaProveedores(proveedores: readonly Pick<ProveedorListadoApi, "nombre" | "moneda" | "activo" | "contacto_compras">[]): Hoja {
  const filas: Hoja = [...proveedores]
    .filter((p) => p.activo)
    .sort((a, b) => porNombre(a.nombre, b.nombre))
    .map((p) => [p.nombre, p.moneda ?? "", p.contacto_compras ? "Sí" : "No"]);
  return segura([["PROVEEDOR", "MONEDA HABITUAL", "CONTACTO PARA COMPRAS"], ...filas]);
}

/** `DESTINOS`: CD, DIRECTO y el código de cada tienda activa (los centros de distribución van como CD). */
export function hojaDestinos(tiendas: readonly TiendaFila[]): Hoja {
  const filas: Hoja = [...tiendas]
    .filter((t) => t.activo && t.tipo === "Tienda")
    .sort((a, b) => porNombre(a.codigo, b.codigo))
    .map((t) => [t.codigo, t.nombre, `Tienda (${t.estado})`]);
  return segura([["DESTINO", "NOMBRE", "QUÉ ES"], ["CD", "Centro de distribución", "Vacío también es CD"], ["DIRECTO", "Intercompany directo", "Va directo, sin pasar por el CD"], ...filas]);
}

/** `VIAJES`, `EMBARQUES` y `PAQUETES` que se pueden asignar: sin los cancelados (ni los embarques ya recibidos). */
export function hojasAgrupadores(op: Pick<OpcionesAgrupadoresApi, "viajes" | "embarques" | "paquetes">): { VIAJES: Hoja; EMBARQUES: Hoja; PAQUETES: Hoja } {
  const viajes = op.viajes.filter((v) => v.estado !== "cancelado").sort((a, b) => porNombre(a.codigo, b.codigo));
  const codigoViaje = new Map(op.viajes.map((v) => [v.id, v.codigo]));
  const embarques = op.embarques.filter((e) => e.estado !== "cancelado" && e.estado !== "recibido").sort((a, b) => porNombre(a.codigo, b.codigo));
  const codigoEmbarque = new Map(embarques.map((e) => [e.id, e.codigo]));
  const paquetes = op.paquetes.filter((p) => p.estado !== "cancelado" && codigoEmbarque.has(p.embarque_id)).sort((a, b) => porNombre(a.codigo, b.codigo));
  return {
    VIAJES: segura([["VIAJE", "NOMBRE", "ESTADO", "INICIO"], ...viajes.map((v) => [v.codigo, v.nombre, v.estado === "cerrado" ? "cerrado (se asigna igual)" : v.estado, v.fecha_inicio])]),
    EMBARQUES: segura([
      ["EMBARQUE", "NOMBRE", "MES DE LLEGADA", "VIAJE", "TIPO", "ESTADO"],
      ...embarques.map((e) => [e.codigo, e.nombre, e.periodo_llegada, e.viaje_id ? (codigoViaje.get(e.viaje_id) ?? "") : "", e.tipo === "local" ? "local" : "importación", e.estado === "en_transito" ? "en tránsito" : e.estado]),
    ]),
    PAQUETES: segura([["PAQUETE", "NOMBRE", "EMBARQUE"], ...paquetes.map((p) => [p.codigo, p.nombre, codigoEmbarque.get(p.embarque_id) ?? ""])]),
  };
}

// ─── INSTRUCCIONES ───

/** 08k (§4.7): qué poner en PROVEEDOR. El importador ya no crea proveedores: el nombre tiene que existir y tener contacto para compras. */
export const TEXTO_COLUMNA_PROVEEDOR =
  "Nombre de un proveedor de la hoja PROVEEDORES. Para importar, el proveedor necesita un contacto con teléfono y correo (columna CONTACTO PARA COMPRAS = Sí). Si el nombre no está o le falta el contacto, al previsualizar podrás elegir el proveedor correcto, crearlo o completar su contacto sin salir del importador.";

/** 08k (§4.7): la línea de «Cómo funciona» sobre el contacto obligatorio. */
export const TEXTO_COMO_FUNCIONA_CONTACTO =
  "Solo se importan compras de proveedores con un contacto con teléfono y correo. El importador ya no crea proveedores solo: un nombre que no existe se resuelve en la previsualización.";

/** Lo que la hoja INSTRUCCIONES dice de cada columna, además de la etiqueta y el `hint` de `CAMPOS_COMPRAS`. */
type DetalleColumna = { cuando?: string; que: string; formato: string; ejemplo?: string };

const DETALLE_COLUMNA: Record<CampoCompra, DetalleColumna> = {
  proveedor: { que: TEXTO_COLUMNA_PROVEEDOR, formato: `Texto (hasta ${MAX_NOMBRE_PROVEEDOR} caracteres). Valores en la hoja PROVEEDORES` },
  fecha_compra: { que: "Fecha de la compra; la misma en todas las filas de la compra.", formato: "aaaa-mm-dd (o una fecha de Excel)" },
  referencia: { que: "Tu referencia de la compra (p. ej. la PO). Con PROVEEDOR identifica la compra: las filas con el mismo par son la misma compra.", formato: `Texto (hasta ${MAX_REFERENCIA} caracteres)` },
  oc: { que: "Número de la orden de compra real; no identifica la compra.", formato: "Texto", ejemplo: "4500012345" },
  linea_ordinal: { que: "Número de la línea dentro de la compra: 1, 2, 3… Con PROVEEDOR y REFERENCIA es la clave de la línea: no lo cambies al reimportar.", formato: "Entero desde 1" },
  tipo: { que: "ESPECIFICA: un producto de género, mundo y línea. UNA_MARCA: un lote al barrer de una marca (solo marcas con ADMITE UNA_MARCA = Sí en la hoja MARCAS).", formato: "ESPECIFICA o UNA_MARCA" },
  genero: { cuando: "en ESPECIFICA", que: "Género del producto.", formato: "Como en la hoja GML" },
  mundo: { cuando: "en ESPECIFICA", que: "Mundo del producto, dentro del género.", formato: "Como en la hoja GML" },
  linea: { cuando: "en ESPECIFICA", que: "Línea de producto, dentro del género y el mundo.", formato: "Como en la hoja GML" },
  equivalencia: { cuando: "si la línea se planifica por equivalencia", que: "Mira la columna COMO SE PLANIFICA de la hoja GML.", formato: "Como en la hoja GML", ejemplo: "" },
  marca: { cuando: "en ESPECIFICA y en UNA_MARCA", que: "Marca de la línea. Solo la marca: su agrupación sale de la hoja MARCAS. Si no existe, al previsualizar eliges una parecida o la creas.", formato: "Nombre o código, como en la hoja MARCAS" },
  agrupacion_marca: { que: "Ya no hace falta: la agrupación sale de la marca. Si un archivo viejo la trae, manda MARCA.", formato: "Nombre de la agrupación de marca", ejemplo: "" },
  tallas: { que: "Vacío = ambas.", formato: "centrales, extremas o ambas" },
  unidades: { que: "Unidades de la línea.", formato: "Entero mayor que cero" },
  costo_unitario: { que: "Costo por unidad, en la MONEDA de la compra.", formato: "Número con hasta 4 decimales (38 o 38,50)" },
  moneda: { que: "La misma en todas las filas de la compra. Vacío = PEN.", formato: "PEN o USD" },
  llegada: {
    cuando: "si no hay ENTREGAS",
    que: "Mes en que llega toda la línea. También sirve una fecha (2026-12-15 o 15/12/2026): se toma su mes. Escribe el mes con números, no con letras.",
    formato: "aaaa-mm (la columna viene en formato Texto)",
    ejemplo: "2026-11",
  },
  entregas: {
    cuando: "si no hay LLEGADA",
    que: "Varias entregas: las unidades de cada mes deben sumar UNIDADES. Una sola fecha sin unidades (2026-12-01) se lee como «todo en ese mes».",
    formato: "aaaa-mm:unidades separados por ; (la columna viene en formato Texto)",
  },
  recibidas: { que: "Unidades de la línea que ya llegaron.", formato: "Entero, hasta UNIDADES" },
  destino: { que: "Vacío = CD.", formato: "Como en la hoja DESTINOS" },
  alcance: { que: "Géneros; mundos; líneas del lote, cada lista separada por comas. Vacío = toda la marca.", formato: "género;mundo,mundo;línea (nombres de la hoja GML)", ejemplo: "HOMBRE;URBANO,CASUAL" },
  viaje: { que: "", formato: "Código, como en la hoja VIAJES", ejemplo: "" },
  embarque: { que: "Si cambias el embarque al previsualizar, el PAQUETE se vacía, salvo que elijas un paquete del embarque nuevo.", formato: "Código, como en la hoja EMBARQUES", ejemplo: "" },
  paquete: { que: "", formato: "Código, como en la hoja PAQUETES", ejemplo: "" },
  nota: { que: "Nota de la línea.", formato: `Texto (hasta ${MAX_NOTA_LINEA} caracteres)` },
};

/** El campo de una columna de la plantilla (su primer alias). */
const campoDeColumna = (columna: string): CampoImportador<CampoCompra> | undefined => CAMPOS_COMPRAS.find((c) => c.alias[0] === columna) ?? CAMPOS_COMPRAS.find((c) => c.alias.includes(columna));

/** Una fila por columna de la hoja COMPRAS: COLUMNA, OBLIGATORIA, QUÉ PONER, FORMATO y EJEMPLO (de la fila de ejemplo o, si va vacía, uno propio). */
export function filasColumnasInstrucciones(cargaInicial: boolean): Hoja {
  const { columnas, fila } = plantillaCompras(cargaInicial);
  return columnas.map((columna, i) => {
    const campo = campoDeColumna(columna);
    if (!campo) return [columna, "Opcional", "", "", fila[i] ?? ""];
    const d = DETALLE_COLUMNA[campo.campo];
    const obligatoria = !campo.opcional ? "Obligatoria" : d.cuando ? `Obligatoria ${d.cuando}` : "Opcional";
    const que = [campo.etiqueta + ".", d.que, campo.hint].filter((t) => t !== undefined && t !== "").join(" ");
    const ejemplo = fila[i] !== "" && campo.campo !== "nota" ? fila[i] : (d.ejemplo ?? "");
    return [columna, obligatoria, que, d.formato, ejemplo];
  });
}

const DETALLE_COLUMNA_PAGOS: Record<CampoPagoArchivo, { obligatoria: string; que: string; formato: string }> = {
  proveedor: { obligatoria: "Obligatoria", que: "El proveedor de la compra, igual que en COMPRAS (o en la hoja SIN_FORMA_DE_PAGO del Excel de Pagos comprometidos).", formato: "Texto. Valores en la hoja PROVEEDORES" },
  referencia: { obligatoria: "Obligatoria", que: "La referencia de la compra. Con PROVEEDOR dice de qué compra es este pago.", formato: `Texto (hasta ${MAX_REFERENCIA} caracteres)` },
  con_igv: { obligatoria: "Opcional", que: "Si los montos de la compra incluyen el IGV. Basta en una fila de la compra. Vacío: SI en soles y NO en dólares.", formato: "SI o NO" },
  tipo: { obligatoria: "Obligatoria", que: "Qué parte es. Una compra no mezcla CONTADO con CREDITO.", formato: "ADELANTO, CONTADO o CREDITO" },
  fecha: { obligatoria: "Obligatoria", que: "El día probable de pago.", formato: "Fecha (día/mes/año o aaaa-mm-dd)" },
  monto: { obligatoria: "Obligatoria", que: "Lo que se gira en esta parte, en la moneda de la compra. Las partes deberían sumar el valor de la compra; si no, entra igual y se avisa.", formato: "Número mayor que cero, hasta 2 decimales" },
  nota: { obligatoria: "Opcional", que: "Nota de la parte.", formato: `Texto (hasta ${MAX_NOTA_PAGO} caracteres)` },
  pagado_el: { obligatoria: "Opcional", que: "Solo si esta parte ya se pagó: el día en que se pagó. Lo usan el administrador, el planner y el gerente de compras, en compras con la OC emitida.", formato: "Fecha, no futura" },
};

/** Una fila por columna de la hoja PAGOS, con el ejemplo de la plantilla. */
export function filasColumnasPagos(): Hoja {
  return COLUMNAS_PAGOS_ARCHIVO.map(({ campo, columna }) => {
    const d = DETALLE_COLUMNA_PAGOS[campo];
    return [columna, d.obligatoria, d.que, d.formato, campo === "nota" ? "" : campo === "pagado_el" ? "2026-11-16" : FILAS_EJEMPLO_PAGOS[0][campo]];
  });
}

/** Las líneas de «Cómo funciona» de INSTRUCCIONES (con los textos de la pantalla del importador). */
export function comoFuncionaPlantilla(cargaInicial: boolean, hojasCatalogo: readonly string[]): string[] {
  const lineas = [
    "1. Llena la hoja COMPRAS: una fila por cada línea de compra (un producto con sus unidades). Borra la fila de ejemplo y no cambies los nombres de las columnas.",
    "2. PROVEEDOR + REFERENCIA identifican la compra: todas las filas con el mismo par forman una sola compra y comparten FECHA_COMPRA, MONEDA y OC.",
    "3. LINEA_ORDINAL numera las líneas de cada compra (1, 2, 3…): proveedor + referencia + número de línea es la clave de cada línea.",
    "4. Reimportar el mismo archivo no duplica nada: las líneas iguales no hacen nada, las nuevas se agregan y las que cambiaron se omiten (para corregirlas se cancela la compra y se reimporta).",
    cargaInicial
      ? "5. Carga inicial (casilla marcada en el importador): las compras entran como OC emitida sin pasar por JPA ni SA, quedan marcadas «Sin aprobación» y cuentan en el flujo desde ahora. RECIBIDAS son las unidades que ya llegaron."
      : `5. Las compras nuevas entran en Negociación, a nombre de quien importa: ${textoCuandoCuentanEnFrase()}. Si la referencia ya existe y está en negociación, se le agregan las líneas nuevas. RECIBIDAS no va: solo es de la carga inicial.`,
    hojasCatalogo.length > 0
      ? `6. Los valores válidos (solo los activos al descargar) están en las hojas ${unirHojas(hojasCatalogo)}. Un nombre que empieza por =, +, - o @ va con un apóstrofo delante para que Excel no lo lea como fórmula: quítalo al copiarlo. Sube el archivo en Compras › Registro › Importar compras: se previsualiza antes de aplicar.`
      : "6. Sube el archivo en Compras › Registro › Importar compras: se previsualiza antes de aplicar.",
    `7. ${TEXTO_COMO_FUNCIONA_CONTACTO}`,
  ];
  return lineas;
}

const unirHojas = (hojas: readonly string[]): string => (hojas.length === 1 ? hojas[0] : `${hojas.slice(0, -1).join(", ")} y ${hojas[hojas.length - 1]}`);

/**
 * `INSTRUCCIONES`: cómo llenar el archivo (08n §4.1: el mismo texto del plegable de la pantalla, `guia-importar.ts`), cómo funciona, el aviso
 * de catálogos que no se pudieron leer (si los hay), la forma de pago (08p E2: la guía, las cinco modalidades y las columnas de PAGOS) y una fila por
 * columna de COMPRAS.
 */
export function hojaInstrucciones(cargaInicial: boolean, hojasCatalogo: readonly string[], faltan: readonly ClaveCatalogoPlantilla[]): Hoja {
  const hoja: Hoja = [[SECCION_GUIA_PLANTILLA], ...lineasGuiaImportar().map((t) => [t]), [], ["CÓMO FUNCIONA"], ...comoFuncionaPlantilla(cargaInicial, hojasCatalogo).map((t) => [t])];
  if (faltan.length > 0) {
    hoja.push([], [`AVISO: al descargar no se pudieron leer ${faltan.map((c) => ETIQUETA_CATALOGO_PLANTILLA[c]).join("; ")}. Esas hojas no vienen: vuelve a descargar la plantilla más tarde o consulta los valores en la app.`]);
  }
  // 08p E2: la forma de pago antes de la tabla de columnas de COMPRAS, que cierra la hoja.
  hoja.push(
    [],
    [SECCION_GUIA_PAGOS],
    ...lineasGuiaPagos().map((t) => [t]),
    [],
    [...ENCABEZADO_MODALIDADES_GUIA],
    ...FILAS_MODALIDADES_GUIA.map((f) => [...f]),
    [],
    ["COLUMNA DE PAGOS", "OBLIGATORIA", "QUÉ PONER", "FORMATO", "EJEMPLO"],
    ...filasColumnasPagos(),
  );
  hoja.push([], ["COLUMNA", "OBLIGATORIA", "QUÉ PONER", "FORMATO", "EJEMPLO"], ...filasColumnasInstrucciones(cargaInicial));
  return hoja;
}

/**
 * El libro de la plantilla, en orden: `COMPRAS` (la cabecera y la fila de ejemplo de `plantillaCompras`), `PAGOS` (08p E2), `INSTRUCCIONES` y las hojas de
 * los catálogos que se pudieron leer. `faltan`: los catálogos sin hoja (no se leyeron o no se pudieron armar). Nunca lanza por un catálogo.
 */
export function libroPlantillaCompras({ cargaInicial, catalogo }: { cargaInicial: boolean; catalogo: CatalogoPlantilla }): { hojas: Record<string, Hoja>; faltan: ClaveCatalogoPlantilla[] } {
  const catalogos: Record<string, Hoja> = {};
  const faltan: ClaveCatalogoPlantilla[] = [];
  const armar = <K extends ClaveCatalogoPlantilla>(clave: K, hojas: (datos: NonNullable<CatalogoPlantilla[K]>) => Record<string, Hoja>) => {
    const datos = catalogo[clave];
    if (datos === null) {
      faltan.push(clave);
      return;
    }
    try {
      Object.assign(catalogos, hojas(datos as NonNullable<CatalogoPlantilla[K]>));
    } catch {
      faltan.push(clave);
    }
  };
  armar("arbol", (a) => ({ GML: hojaGml(a) }));
  armar("marcas", (m) => ({ MARCAS: hojaMarcas(m) }));
  armar("proveedores", (p) => ({ PROVEEDORES: hojaProveedores(p) }));
  armar("tiendas", (t) => ({ DESTINOS: hojaDestinos(t) }));
  armar("agrupadores", hojasAgrupadores);
  const { columnas, fila } = plantillaCompras(cargaInicial);
  return {
    hojas: { COMPRAS: [columnas, fila], [HOJA_PAGOS_ARCHIVO]: plantillaPagos(), INSTRUCCIONES: hojaInstrucciones(cargaInicial, Object.keys(catalogos), faltan), ...catalogos },
    faltan,
  };
}
