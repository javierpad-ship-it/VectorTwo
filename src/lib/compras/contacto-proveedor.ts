import { contactoSirveParaCompras, MIN_DIGITOS_TELEFONO, tieneContactoParaCompras, type ContactoParaRegla } from "@/lib/proveedores/completitud";
import type { EstadoCompra } from "./tipos";

/**
 * Contacto del proveedor obligatorio para cargar compras (ficha 08k, decisión 511). Puro: no importa `next`, Supabase, `flujo` ni React, no
 * lee el reloj y NO arma respuestas HTTP (devuelve un descriptor y `servicio.ts` arma el `409`).
 *
 *  - Qué es «contacto para compras» se define UNA sola vez en `src/lib/proveedores/completitud.ts` (aquí solo se reexporta).
 *  - `CORTE_CONTACTO_PROVEEDOR`: las compras creadas antes del corte quedan exentas para siempre (respuesta 1 de Javier, §2.4).
 *  - `exigeContactoProveedor`: si una operación sobre una compra concreta exige el contacto (mira primero la exención, después el estado).
 *  - `exigirContactoProveedor`: la guarda de los servicios «dentro»; con proveedor sin contacto devuelve el descriptor del `409`.
 *  - `FRONTERA_CONTACTO`: TODAS las rutas de escritura de `src/app/api/compras/**`, cada una con su lado y su motivo (R11).
 */

export { contactoSirveParaCompras, MIN_DIGITOS_TELEFONO, tieneContactoParaCompras, type ContactoParaRegla };

// ─── Excepción de las compras ya creadas (§2.4) ───

/**
 * Instante de publicación de la regla (decisión 511). Las compras creadas ANTES quedan exentas. ISO con zona.
 * PROVISIONAL: se fija al instante del push al publicar (lo ajusta el agente principal en el commit de publicación, con `APP_VERSION`).
 */
export const CORTE_CONTACTO_PROVEEDOR = "2026-12-16T06:30:00.000Z"; // instante de la publicación de la 0.35.7 (decisión 511)

const INSTANTE_CORTE = Date.parse(CORTE_CONTACTO_PROVEEDOR);

/**
 * Una compra está exenta si su `created_at` es anterior al corte, comparando INSTANTES (un `created_at` en `Z` y el corte en `-05:00` se
 * comparan bien). Un `created_at` que no se entiende no exime: la regla se aplica.
 */
export function compraExentaDeContacto(c: { created_at: string }): boolean {
  const t = Date.parse(c.created_at);
  return Number.isFinite(t) && t < INSTANTE_CORTE;
}

// ─── Qué operaciones exigen el contacto (§3.2) ───

/** Las operaciones «dentro» sobre una compra existente (el importador decide por fila con `compraExentaDeContacto`). */
export type OperacionContacto = "emitir_oc" | "editar_cabecera" | "guardar_linea" | "quitar_linea";

export const OPERACIONES_CONTACTO: readonly OperacionContacto[] = ["emitir_oc", "editar_cabecera", "guardar_linea", "quitar_linea"];

const CON_OC: readonly EstadoCompra[] = ["confirmada", "recibida"];

/**
 * Si la operación sobre esta compra exige que el proveedor tenga contacto para compras. Primero la exención (una compra exenta nunca lo
 * exige); después:
 *  - `emitir_oc`: solo un borrador (es el paso de borrador a OC emitida; en qué etapa está lo deciden antes `sin_aprobacion` y compañía);
 *  - cabecera y líneas: solo una compra `confirmada` o `recibida` (un borrador se trabaja libre; las etapas de aprobación ya las cierra
 *    `en_aprobacion`; una cancelada ya la rechaza `no_editable`).
 * Lo consultan los servicios y las pantallas: un solo lugar decide.
 */
export function exigeContactoProveedor(operacion: OperacionContacto, compra: { estado: EstadoCompra; created_at: string }): boolean {
  if (compraExentaDeContacto(compra)) return false;
  if (operacion === "emitir_oc") return compra.estado === "borrador";
  return CON_OC.includes(compra.estado);
}

// ─── El rechazo (§3.1) ───

/** Dónde se informa la falta de contacto: cambia el texto. */
export type MomentoContacto = "emitir_oc" | "editar" | "importar" | "crear";

/** Texto para mostrar tal cual, con el nombre del proveedor. Nunca lleva teléfonos ni correos de nadie. */
export function mensajeProveedorSinContacto(nombre: string, momento: MomentoContacto): string {
  const falta = `${nombre} no tiene un contacto con teléfono y correo`;
  switch (momento) {
    case "emitir_oc":
      return `${falta}. Complétalo y vuelve a emitir la OC.`;
    case "editar":
      return `${falta}. Mientras falte, esta compra con OC no se puede editar. Complétalo y vuelve a intentarlo.`;
    case "importar":
      return `${falta}: estas filas no se importan. Complétalo o elige otro proveedor.`;
    case "crear":
      return `La compra quedó en borrador. ${falta}: complétalo antes de emitir la OC.`;
  }
}

/** Lo que `servicio.ts` convierte en `errorConDetalle(mensaje, status, codigo, detalle)`. */
export type RechazoContactoProveedor = {
  status: 409;
  codigo: "proveedor_sin_contacto";
  mensaje: string;
  detalle: { proveedor: { id: string; nombre: string } };
};

/**
 * La guarda de los cinco servicios «dentro» (emitir, cabecera, alta/edición de línea, quitar línea): `null` si la operación no exige contacto
 * (exenta o por estado) o si el proveedor lo tiene; si no, el descriptor del `409 proveedor_sin_contacto` con el `id` y el nombre del
 * proveedor (sin datos de contacto).
 */
export function exigirContactoProveedor(args: {
  operacion: OperacionContacto;
  compra: { estado: EstadoCompra; created_at: string };
  proveedor: { id: string; nombre: string; contacto_compras: boolean };
}): RechazoContactoProveedor | null {
  if (!exigeContactoProveedor(args.operacion, args.compra)) return null;
  if (args.proveedor.contacto_compras) return null;
  return {
    status: 409,
    codigo: "proveedor_sin_contacto",
    mensaje: mensajeProveedorSinContacto(args.proveedor.nombre, args.operacion === "emitir_oc" ? "emitir_oc" : "editar"),
    detalle: { proveedor: { id: args.proveedor.id, nombre: args.proveedor.nombre } },
  };
}

// ─── Frontera exhaustiva (§3.2, R11) ───

export type MetodoEscritura = "POST" | "PUT" | "PATCH" | "DELETE";
export type FilaFronteraContacto = { metodo: MetodoEscritura; ruta: string; lado: "dentro" | "fuera"; motivo: string };

const LOGISTICA = "Logística: no cambia qué se compró ni a quién (08k §3.2).";
const MES_DE_LLEGADA = "Cambia el mes de lo que llega, pero no qué se compró ni a quién: fuera a propósito (08k §3.2, propuesta a de §9).";
const SALIDA = "Es la salida del bloqueo: completar el contacto o crear el proveedor con su contacto.";

/**
 * Todas las rutas de escritura de `src/app/api/compras/**`, por método y ruta exacta (como en el árbol). La prueba R11 recorre el árbol y
 * falla si falta una, si sobra o si está dos veces: una ruta de escritura nueva en Compras obliga a decidir su lado.
 */
export const FRONTERA_CONTACTO: readonly FilaFronteraContacto[] = [
  // ── Dentro: bloquean con 409 proveedor_sin_contacto (si la compra no está exenta) ──
  { metodo: "POST", ruta: "/api/compras/[id]/confirmar", lado: "dentro", motivo: "Emitir la OC: paso de borrador a OC emitida (sin previsualizar). Mira el proveedor de la compra." },
  { metodo: "PATCH", ruta: "/api/compras/[id]", lado: "dentro", motivo: "Editar la cabecera de una compra con OC: mira el proveedor que queda tras la edición." },
  { metodo: "POST", ruta: "/api/compras/[id]/lineas", lado: "dentro", motivo: "Agregar una línea a una compra con OC." },
  { metodo: "PATCH", ruta: "/api/compras/[id]/lineas/[lineaId]", lado: "dentro", motivo: "Editar una línea de una compra con OC." },
  { metodo: "DELETE", ruta: "/api/compras/[id]/lineas/[lineaId]", lado: "dentro", motivo: "Quitar una línea de una compra con OC." },
  { metodo: "POST", ruta: "/api/compras/importar", lado: "dentro", motivo: "Importar: cada fila nueva que crea una compra o agrega a una no exenta se omite si su proveedor no tiene contacto." },
  // ── Fuera ──
  { metodo: "POST", ruta: "/api/compras", lado: "fuera", motivo: "Crea un borrador: la creación no se bloquea (decisión 511). La respuesta suma el aviso proveedor_sin_contacto." },
  { metodo: "POST", ruta: "/api/compras/[id]/etapa", lado: "fuera", motivo: "Proponer, aprobar, devolver o desestimar no emiten la OC: solo se avisa." },
  { metodo: "POST", ruta: "/api/compras/[id]/etapa/sa-correo", lado: "fuera", motivo: "Registrar la respuesta de SA por correo no emite la OC: solo se avisa." },
  { metodo: "POST", ruta: "/api/compras/[id]/correo-sa", lado: "fuera", motivo: "El correo a SA no emite la OC: solo se avisa." },
  { metodo: "POST", ruta: "/api/compras/[id]/correo-sa/enviar", lado: "fuera", motivo: "El correo a SA no emite la OC: solo se avisa." },
  { metodo: "POST", ruta: "/api/compras/[id]/cancelar", lado: "fuera", motivo: "Cancelar reduce compromiso: tiene que poderse siempre." },
  { metodo: "POST", ruta: "/api/compras/[id]/recibir", lado: "fuera", motivo: "Ingreso: operación logística diaria." },
  { metodo: "DELETE", ruta: "/api/compras/[id]/recepciones/[recepcionId]", lado: "fuera", motivo: "Quitar un ingreso: operación logística diaria." },
  { metodo: "PUT", ruta: "/api/compras/[id]/oc", lado: "fuera", motivo: "La OC es administrativa: no sube la revisión ni cambia el contenido (decisión 511)." },
  { metodo: "PUT", ruta: "/api/compras/[id]/pagos", lado: "fuera", motivo: "La forma de pago no cambia qué se compró ni a quién, ni sube la revisión (08p §2.4)." },
  { metodo: "POST", ruta: "/api/compras/[id]/pagos/[pagoId]/pagado", lado: "fuera", motivo: "Marcar un pago como pagado es administrativo: no cambia la compra (08p §3.4)." },
  { metodo: "POST", ruta: "/api/compras/[id]/pagos/[pagoId]/desmarcar", lado: "fuera", motivo: "Quitar la marca de pagado es administrativo: no cambia la compra (08p §3.5)." },
  { metodo: "PATCH", ruta: "/api/compras/[id]/lineas/[lineaId]/ficha", lado: "fuera", motivo: "Descripción y modelo no cambian cifras ni la revisión (decisión 511)." },
  { metodo: "POST", ruta: "/api/compras/[id]/lineas/[lineaId]/fotos", lado: "fuera", motivo: "Las fotos no cambian cifras ni la revisión (decisión 511)." },
  { metodo: "POST", ruta: "/api/compras/[id]/lineas/[lineaId]/fotos/traer", lado: "fuera", motivo: "Las fotos no cambian cifras ni la revisión (decisión 511)." },
  { metodo: "DELETE", ruta: "/api/compras/[id]/lineas/[lineaId]/fotos/[fotoId]", lado: "fuera", motivo: "Las fotos no cambian cifras ni la revisión (decisión 511)." },
  { metodo: "POST", ruta: "/api/compras/fotos/limpiar", lado: "fuera", motivo: "Mantenimiento de fotos huérfanas: no toca compras." },
  { metodo: "POST", ruta: "/api/compras/viajes", lado: "fuera", motivo: LOGISTICA },
  { metodo: "PATCH", ruta: "/api/compras/viajes/[id]", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/viajes/[id]/estado", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/viajes/[id]/compras", lado: "fuera", motivo: LOGISTICA },
  { metodo: "PUT", ruta: "/api/compras/viaje-activo", lado: "fuera", motivo: "Preferencia del viaje activo: no toca compras." },
  { metodo: "POST", ruta: "/api/compras/embarques", lado: "fuera", motivo: LOGISTICA },
  { metodo: "PATCH", ruta: "/api/compras/embarques/[id]", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/asignar", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/quitar", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/estado", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/fecha", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/fechas", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/paquete", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/paquetes", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/pasar-pendientes", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/mover-oc", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/partir", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/embarques/[id]/validacion", lado: "fuera", motivo: LOGISTICA },
  { metodo: "DELETE", ruta: "/api/compras/embarques/[id]/validacion", lado: "fuera", motivo: LOGISTICA },
  { metodo: "PATCH", ruta: "/api/compras/paquetes/[id]", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/paquetes/[id]/estado", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/paquetes/[id]/ingreso", lado: "fuera", motivo: LOGISTICA },
  { metodo: "POST", ruta: "/api/compras/paquetes/[id]/mover", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/llegadas/cerrar", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/llegadas/reprogramar", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/llegadas/cierres/[id]/deshacer", lado: "fuera", motivo: MES_DE_LLEGADA },
  { metodo: "POST", ruta: "/api/compras/agrupadores/importar", lado: "fuera", motivo: "Solo crea viajes, embarques y paquetes: no toca compras." },
  { metodo: "PUT", ruta: "/api/compras/aprobadores", lado: "fuera", motivo: "Configuración de aprobadores: no toca compras." },
  { metodo: "POST", ruta: "/api/compras/aprobadores/externos", lado: "fuera", motivo: "Configuración de aprobadores: no toca compras." },
  { metodo: "DELETE", ruta: "/api/compras/aprobadores/externos/[aprobadorId]", lado: "fuera", motivo: "Configuración de aprobadores: no toca compras." },
  { metodo: "POST", ruta: "/api/compras/proveedores", lado: "fuera", motivo: SALIDA },
  { metodo: "PATCH", ruta: "/api/compras/proveedores/[id]", lado: "fuera", motivo: SALIDA },
  { metodo: "DELETE", ruta: "/api/compras/proveedores/[id]", lado: "fuera", motivo: "Borrar o desactivar un proveedor ya tiene sus propias reglas." },
  { metodo: "POST", ruta: "/api/compras/proveedores/[id]/activo", lado: "fuera", motivo: "Desactivar o reactivar un proveedor ya tiene sus propias reglas." },
];
