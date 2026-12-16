import type { CampoFaltante } from "./constantes";

/**
 * Qué le falta a una ficha para estar completa (08c, §3.2, `faltan` y «Ficha incompleta») y qué es un «contacto para compras» (08k, §2.1,
 * decisión 511). Puro. Faltan: el país, el RUC / Tax ID, la dirección y un contacto que sirva para compras (nombre, teléfono con
 * `MIN_DIGITOS_TELEFONO` dígitos o más y correo). Un proveedor creado al vuelo o por `importar_compra` sale con casi todo.
 *
 * ÚNICA definición de «contacto para compras»: la usan la ficha y el listado (`contacto_compras`, `faltan`), el catálogo del importador y
 * de la captura, `CompraApi.proveedor.contacto_compras` y la guarda del servidor (`src/lib/compras/contacto-proveedor.ts`).
 */

/** Lo que la regla mira de un contacto. `activo` ausente o nulo cuenta como activo (la pantalla hoy no desactiva contactos). */
export type ContactoParaRegla = { nombre: string | null; telefono: string | null; correo: string | null; activo?: boolean | null };

/** Mínimo de dígitos del teléfono para que el contacto sirva (08k, propuesta c de §9): un «-» o un «0» no desbloquean. */
export const MIN_DIGITOS_TELEFONO = 6;

export type FichaParaCompletitud = {
  pais: string | null;
  identificacion: string | null;
  direccion: string | null;
  contactos: readonly ContactoParaRegla[];
};

const vacio = (v: string | null | undefined) => typeof v !== "string" || v.trim() === "";

/** Cuántos dígitos 0-9 tiene el teléfono (espacios, «+», guiones y paréntesis no cuentan). */
export const digitosDeTelefono = (telefono: string | null | undefined): number => (typeof telefono === "string" ? (telefono.match(/[0-9]/g) ?? []).length : 0);

/**
 * Un contacto sirve para compras si no está inactivo (`activo !== false`), su nombre y su correo no quedan vacíos tras recortar espacios y
 * su teléfono tiene al menos `MIN_DIGITOS_TELEFONO` dígitos. El formato del correo no se revalida: lo garantizan zod y el `check` de la base.
 */
export function contactoSirveParaCompras(c: ContactoParaRegla): boolean {
  if (c.activo === false) return false;
  if (vacio(c.nombre) || vacio(c.correo)) return false;
  return digitosDeTelefono(c.telefono) >= MIN_DIGITOS_TELEFONO;
}

/** Qué le falta a un contacto para servir para compras (08k §4.1, «falta teléfono», «falta correo»). */
export type FaltanteContacto = "nombre" | "telefono" | "correo";

/**
 * 08k (§4.1, pantalla): lo que le falta a un contacto ACTIVO para servir para compras, en el orden en que se ven los campos. Vacío ⇔
 * `contactoSirveParaCompras` (con `activo !== false`). Vive aquí, junto a la regla, para que nadie más cuente dígitos ni mire el correo.
 */
export function faltantesParaCompras(c: ContactoParaRegla): FaltanteContacto[] {
  const faltan: FaltanteContacto[] = [];
  if (vacio(c.nombre)) faltan.push("nombre");
  if (digitosDeTelefono(c.telefono) < MIN_DIGITOS_TELEFONO) faltan.push("telefono");
  if (vacio(c.correo)) faltan.push("correo");
  return faltan;
}

/** Algún contacto del proveedor sirve (cualquiera: no hace falta que sea el principal). Falso con la lista vacía. */
export const tieneContactoParaCompras = (contactos: readonly ContactoParaRegla[]): boolean => contactos.some(contactoSirveParaCompras);

export function camposFaltantes(f: FichaParaCompletitud): CampoFaltante[] {
  const faltan: CampoFaltante[] = [];
  if (vacio(f.pais)) faltan.push("pais");
  if (vacio(f.identificacion)) faltan.push("identificacion");
  if (vacio(f.direccion)) faltan.push("direccion");
  // 08k: «contacto» = no hay ningún contacto que sirva para compras (antes: ningún contacto). Una ficha completa siempre permite comprar.
  if (!tieneContactoParaCompras(f.contactos)) faltan.push("contacto");
  return faltan;
}
