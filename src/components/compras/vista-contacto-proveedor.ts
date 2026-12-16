import { CORTE_CONTACTO_PROVEEDOR, exigeContactoProveedor, MIN_DIGITOS_TELEFONO, type OperacionContacto } from "@/lib/compras/contacto-proveedor";
import type { CompraApi } from "@/lib/compras/tipos-api";
import { etapaDeCompraApi } from "./vista-etapas";

/**
 * Ficha 08k (§4.1 a §4.5, decisión 511): lógica PURA de los avisos de «proveedor sin contacto para compras» en las pantallas de Compras. Sin
 * React: los textos, el tono y qué botones quedan bloqueados. La regla (qué es un contacto que sirve y qué operación lo exige) NO se repite
 * aquí: sale de `src/lib/compras/contacto-proveedor.ts` (`exigeContactoProveedor`) y del `contacto_compras` que calcula el servidor.
 *
 * Tono (§4.1): `alerta` solo si QUIEN MIRA tiene ahora una acción bloqueada por esto; `aviso` si no bloquea nada suyo (borradores antes de
 * «Aprobación SA», Nueva compra, el importador antes de aplicar, el comprador sobre una compra con OC); `info` en una compra exenta.
 */

export type TonoContacto = "alerta" | "aviso" | "info";

/** Un aviso listo para pintar: tono y texto (con el nombre del proveedor; nunca teléfonos ni correos). */
export type AvisoContacto = { tono: TonoContacto; texto: string };

/** `id` del texto del aviso del detalle: lo citan con `aria-describedby` los botones bloqueados. Uno por página. */
export const ID_AVISO_CONTACTO = "aviso-contacto-proveedor";

/** Rótulo del botón que abre la ficha del proveedor en un diálogo (§4.1). */
export const TEXTO_COMPLETAR_CONTACTO = "Completar contacto";

/** La marca de las opciones del autocompletado (§4.2): se lee también con el lector de pantalla. */
export const TEXTO_SIN_CONTACTO_COMPLETO = "sin contacto completo";

/** La ayuda del bloque Contactos dentro de «Completar contacto» (§4.1). */
export const AYUDA_CONTACTO_COMPRAS = `Al menos un contacto necesita nombre, teléfono (${MIN_DIGITOS_TELEFONO} dígitos o más) y correo.`;

/** La ayuda fija del bloque Contactos del formulario de proveedor (§4.8). */
export const AYUDA_CONTACTO_FORMULARIO = `Para emitir OC, importar o editar compras de este proveedor, al menos un contacto necesita teléfono (${MIN_DIGITOS_TELEFONO} dígitos o más) y correo.`;

const falta = (nombre: string) => `${nombre} no tiene un contacto con teléfono y correo`;

/**
 * La compra tal como la mira `exigeContactoProveedor`. La exención la decide el servidor (`exenta_contacto`, con la misma función y la misma
 * fecha de corte): una compra exenta se pasa con un instante anterior al corte y una no exenta con el corte mismo (que ya no exime).
 */
const comoCompraDeRegla = (c: Pick<CompraApi, "estado" | "exenta_contacto">) => ({ estado: c.estado, created_at: c.exenta_contacto ? "1970-01-01T00:00:00.000Z" : CORTE_CONTACTO_PROVEEDOR });

/** ¿Esta operación sobre esta compra exige el contacto? (un solo lugar decide: `exigeContactoProveedor`). */
export const exigeContacto = (operacion: OperacionContacto, c: Pick<CompraApi, "estado" | "exenta_contacto">): boolean => exigeContactoProveedor(operacion, comoCompraDeRegla(c));

/** Qué queda bloqueado por la falta de contacto en el detalle (sin mirar el rol: eso lo combina la pantalla con `compra.puede`). */
export type BloqueosContacto = { emitirOc: boolean; lineas: boolean };

export function bloqueosContacto(c: Pick<CompraApi, "estado" | "exenta_contacto" | "proveedor">): BloqueosContacto {
  if (c.proveedor.contacto_compras) return { emitirOc: false, lineas: false };
  return { emitirOc: exigeContacto("emitir_oc", c), lineas: exigeContacto("guardar_linea", c) };
}

/**
 * El aviso de arriba del detalle (§4.3), o `null` si el proveedor tiene contacto o la compra está cancelada o desestimada.
 * `puedeEmitir`: quien mira vería «Emitir OC»; `puedeEditar`: quien mira vería «Editar», «Quitar» y «+ Agregar línea» (`compra.puede.editar`).
 */
export function avisoContactoDetalle(
  c: Pick<CompraApi, "estado" | "exenta_contacto" | "proveedor" | "etapa" | "confirmada_por" | "cancelada_por" | "origen">,
  quien: { puedeEmitir: boolean; puedeEditar: boolean },
): AvisoContacto | null {
  if (c.proveedor.contacto_compras) return null;
  // Cancelada (también la desestimada, que es una cancelada antes de la OC): sin aviso.
  if (c.estado === "cancelada") return null;
  const nombre = c.proveedor.nombre;
  if (c.exenta_contacto) return { tono: "info", texto: textoExenta(nombre) };
  if (c.estado === "borrador") {
    if (etapaDeCompraApi(c) === "aprobacion_sa") return { tono: quien.puedeEmitir ? "alerta" : "aviso", texto: `${falta(nombre)}. La OC no se puede emitir hasta completarlo.` };
    return { tono: "aviso", texto: `${falta(nombre)}. Complétalo antes de llegar a «Emitir OC»: sin él, la OC no se emite.` };
  }
  // confirmada o recibida
  return {
    tono: quien.puedeEditar ? "alerta" : "aviso",
    texto: `${falta(nombre)}. Mientras falte, las líneas de esta compra no se pueden editar ni su cabecera guardarse. Sus llegadas, ingresos, embarques y cancelación siguen funcionando.`,
  };
}

/** §2.4: el aviso informativo de una compra exenta. */
export const textoExenta = (nombre: string): string => `Esta compra es anterior a la regla del contacto obligatorio y no se bloquea. Igual conviene completar el contacto de ${nombre}.`;

/** §4.2: bajo el selector de Nueva compra (y de «Editar cabecera» de un borrador): no bloquea. */
export const textoAvisoNuevaCompra = (nombre: string): string => `${falta(nombre)}. Puedes guardar el borrador, pero su OC no se podrá emitir hasta completarlo.`;

/** §4.4: arriba de «Emitir OC» (bloquea a quien lo tiene abierto). */
export const textoAvisoEmitir = (nombre: string): string => `${falta(nombre)}. La OC no se puede emitir hasta completarlo.`;

/** §4.5: bajo el selector de «Editar cabecera» de una compra con OC (bloquea «Guardar»). */
export const textoAvisoCabeceraConOc = (nombre: string): string => `${falta(nombre)}. Mientras falte, esta compra con OC no se puede guardar con este proveedor: completa su contacto o elige otro.`;

/**
 * El aviso bajo el selector de proveedor de «Editar cabecera» (§4.5) según el proveedor ELEGIDO en el diálogo, y si bloquea «Guardar». Una
 * compra exenta solo informa; un borrador avisa como Nueva compra; una compra con OC bloquea con tono `alerta` (quien la edita la tiene
 * bloqueada). `null` si el elegido tiene contacto.
 */
export function avisoCabecera(
  c: Pick<CompraApi, "estado" | "exenta_contacto">,
  elegido: { nombre: string; contacto_compras: boolean } | null,
): (AvisoContacto & { bloquea: boolean }) | null {
  if (elegido === null || elegido.contacto_compras) return null;
  if (c.exenta_contacto) return { tono: "info", texto: textoExenta(elegido.nombre), bloquea: false };
  if (exigeContacto("editar_cabecera", c)) return { tono: "alerta", texto: textoAvisoCabeceraConOc(elegido.nombre), bloquea: true };
  return { tono: "aviso", texto: textoAvisoNuevaCompra(elegido.nombre), bloquea: false };
}

/** El `409 proveedor_sin_contacto`: el proveedor del cuerpo (`{ id, nombre }`, sin datos de contacto), o `null` si es otro error. */
export function proveedorDelRechazo(codigo: string | null | undefined, detalle: Record<string, unknown> | null | undefined): { id: string; nombre: string } | null {
  if (codigo !== "proveedor_sin_contacto" || !detalle) return null;
  const p = detalle.proveedor;
  if (typeof p !== "object" || p === null) return null;
  const { id, nombre } = p as Record<string, unknown>;
  return typeof id === "string" && typeof nombre === "string" ? { id, nombre } : null;
}

// ─── Lectura liviana al volver a la pestaña (§4.1) ───

/**
 * Qué leer al volver a la pestaña con avisos a la vista: UNA sola petición. Con un proveedor, su ficha (`GET /api/compras/proveedores/[id]`);
 * con varios (el importador), el listado de activos, que trae `contacto_compras` de todos. `null` si no hay nada que recomprobar.
 */
export function urlRecomprobacion(ids: readonly string[]): string | null {
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) return null;
  if (unicos.length === 1) return `/api/compras/proveedores/${encodeURIComponent(unicos[0])}`;
  return "/api/compras/proveedores?activos=1";
}

/** Los ids (de los que estaban sin contacto) que ahora sí lo tienen, según lo leído (una ficha o una lista). */
export function contactosCompletados(ids: readonly string[], leido: unknown): string[] {
  const filas = Array.isArray(leido) ? leido : leido && typeof leido === "object" ? [leido] : [];
  const conContacto = new Set(
    filas.flatMap((f) => {
      if (typeof f !== "object" || f === null) return [];
      const { id, contacto_compras } = f as Record<string, unknown>;
      return typeof id === "string" && contacto_compras === true ? [id] : [];
    }),
  );
  return [...new Set(ids)].filter((id) => conContacto.has(id));
}
