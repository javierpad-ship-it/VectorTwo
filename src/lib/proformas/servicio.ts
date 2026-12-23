import "server-only";
import { nombresDeCatalogo } from "@/lib/compras/servicio";
import { falla, fallaDb, fallaMensaje, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import { armarFilas, lineasQueEntran } from "./armar";
import { leerBaseProformas, leerDetalleProformas } from "./consultas";
import { MAX_LINEAS_PROFORMAS, MENSAJE_ERROR_PROFORMA, type ProformaInternaApi } from "./tipos-api";

/** Todas las líneas de las compras no canceladas (08q §4.1). Sin truncar: con más de `MAX_LINEAS_PROFORMAS` responde `409` (R-11). */
export async function leerProformaInterna(d: Db): Promise<Salida<ProformaInternaApi>> {
  const [base, nombres] = await Promise.all([leerBaseProformas(d), nombresDeCatalogo(d)]);
  if (base.error) return fallaDb(base.error, "proformas: leer las compras y sus líneas");
  if (nombres.respuesta) return falla(nombres.respuesta);
  if (lineasQueEntran(base.data.compras, base.data.lineas).length > MAX_LINEAS_PROFORMAS) {
    return fallaMensaje(MENSAJE_ERROR_PROFORMA.demasiadas_lineas, 409, "demasiadas_lineas");
  }
  const detalle = await leerDetalleProformas(d);
  if (detalle.error) return fallaDb(detalle.error, "proformas: leer entregas, fotos, proveedores y viajes");
  return listo({ hoy: hoyLima(), filas: armarFilas({ ...base.data, ...detalle.data }, nombres.data) });
}
