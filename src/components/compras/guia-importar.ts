/**
 * «¿Cómo lleno el archivo?» del importador de compras (ficha 08n §4.1, respuesta a «como tengo que poner los datos?»). Un solo texto, puro, que
 * usan la hoja INSTRUCCIONES de la plantilla (sección «CÓMO LLENAR EL ARCHIVO», arriba de la tabla de columnas) y el plegable de la pantalla
 * del importador. R16 comprueba que los dos dicen lo mismo. Los ejemplos de LLEGADA y ENTREGAS van siempre con `2026-12`: ni la guía ni la
 * plantilla recomiendan nombres de mes (I3), aunque el importador los acepta como texto.
 */

/** Un punto de la guía; `sub`, las viñetas que cuelgan de él (LLEGADA y ENTREGAS). */
export type PuntoGuia = { texto: string; sub?: readonly string[] };

export const TITULO_GUIA_IMPORTAR = "Cómo llenar el archivo de compras";

/** El encabezado de la sección en la hoja INSTRUCCIONES. */
export const SECCION_GUIA_PLANTILLA = "CÓMO LLENAR EL ARCHIVO";

export const PUNTOS_GUIA_IMPORTAR: readonly PuntoGuia[] = [
  {
    texto:
      "Una fila es una línea de compra: un producto con sus unidades. PROVEEDOR + REFERENCIA forman la compra: todas las filas con el mismo par son la misma compra y comparten FECHA_COMPRA, MONEDA y OC. LINEA_ORDINAL numera sus líneas (1, 2, 3…). No cambies esos tres datos al volver a importar: así el sistema reconoce lo que ya entró.",
  },
  {
    texto:
      "PROVEEDOR: el nombre como está en la hoja PROVEEDORES, de uno con CONTACTO PARA COMPRAS = Sí. Si no está o le falta el contacto, al previsualizar eliges el correcto, lo creas o completas su contacto.",
  },
  { texto: "FECHA_COMPRA: la fecha de la compra, aaaa-mm-dd (o una celda con formato de fecha)." },
  { texto: "TIPO: vacío o ESPECIFICA para un producto con su género, mundo y línea; UNA_MARCA para un lote al barrer de una marca." },
  { texto: "GENERO, MUNDO y LINEA (y EQUIVALENCIA solo si la hoja GML lo pide): cópialos de la hoja GML. Si alguno no calza, al previsualizar lo eliges con tres listas." },
  {
    texto:
      "MARCA: solo la marca, como en la hoja MARCAS (nombre o código). La agrupación sale de la marca: no la escribas. Si la marca no existe, al previsualizar eliges una parecida o la creas ahí mismo con su agrupación.",
  },
  { texto: "UNIDADES: un entero mayor que cero, sin separador de miles (1500, no 1,500)." },
  {
    texto: "Cuándo llega. Usa una de las dos columnas:",
    sub: [
      "LLEGADA, si llega todo junto: el mes, 2026-12. También sirve una fecha (2026-12-15 o 15/12/2026): se toma su mes.",
      "ENTREGAS, si llega en partes: mes:unidades separados por punto y coma, 2026-11:300;2026-12:200. Las partes suman UNIDADES. Una sola fecha sin unidades (2026-12-01) se lee como «todo en ese mes».",
      "Escribe el mes con números (2026-12), no con letras: Excel puede cambiar «ene-27» por otra fecha. En la plantilla, LLEGADA y ENTREGAS ya vienen en formato Texto para que Excel no toque lo que escribes. Si usas otro archivo y Excel cambia 2026-12 por la fecha 1-dic-2026, se acepta igual.",
    ],
  },
  { texto: "COSTO_UNITARIO: con punto o coma decimal (38 o 38,50), en la MONEDA de la compra (PEN o USD; vacío = PEN)." },
  { texto: "TALLAS: centrales, extremas o ambas (vacío = ambas). DESTINO: CD (o vacío), DIRECTO o el código de una tienda (hoja DESTINOS)." },
  {
    texto:
      "VIAJE, EMBARQUE y PAQUETE: los códigos de las hojas VIAJES, EMBARQUES y PAQUETES. Con EMBARQUE, la línea lleva una sola entrega y su mes es el de ingreso al stock del embarque. Si el código no existe, al previsualizar eliges uno, lo creas ahí mismo o importas sin él. Si cambias el embarque, el PAQUETE se vacía, salvo que elijas un paquete del embarque nuevo.",
  },
  { texto: "OC: el número de la orden de compra, igual en todas las filas de la compra. Vacía no borra la OC que ya tiene." },
  {
    texto:
      "Si algo sale mal, no vuelvas a Excel: en «Filas con errores» cada fila trae cómo corregirla. Si el mismo error se repite en varias filas (la misma marca, el mismo género, mundo y línea, el mismo código), se corrige una vez para todas las que fallan. Al final puedes descargar el archivo ya corregido.",
  },
];

/** La guía en líneas de texto, como va en la hoja INSTRUCCIONES (una celda por línea): «1. …», y las viñetas con «   - ». */
export function lineasGuiaImportar(): string[] {
  const lineas: string[] = [];
  PUNTOS_GUIA_IMPORTAR.forEach((p, i) => {
    lineas.push(`${i + 1}. ${p.texto}`);
    for (const s of p.sub ?? []) lineas.push(`   - ${s}`);
  });
  return lineas;
}
