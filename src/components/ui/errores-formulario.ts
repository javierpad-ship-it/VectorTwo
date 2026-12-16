/**
 * UX 10 · A5 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.11.1, decisión 498): lógica PURA del resumen de errores de un
 * formulario. Sin React ni DOM: el componente (`resumen-errores.tsx`) y el hook (`use-foco-al-fallar.ts`) la usan; las pruebas, en Node.
 */

/** Un campo del formulario, en el orden en que se ve. `destino` es el `id` del control que recibe el foco (puede depender del estado). */
export type CampoFormulario = { clave: string; etiqueta: string; destino?: string | null };

/** Un ítem del resumen: el campo, su mensaje y, si lo hay, el control al que lleva. */
export type ItemResumen = { clave: string; etiqueta: string; mensaje: string; destino: string | null };

/** Errores de una validación: clave del campo → mensaje (vacío o ausente = sin error). */
export type ErroresFormulario = Readonly<Partial<Record<string, string | null | undefined>>>;

/** `id` de un control del formulario: `${base}-${clave}` (`base` sale de un `useId`). */
export const idCampo = (base: string, clave: string): string => `${base}-${clave}`;

/**
 * Los errores no vacíos **en el orden de los campos**, con su etiqueta y su destino. Las claves que no están en `campos` (p. ej. `general`) van
 * al final, sin destino y con la clave como etiqueta vacía.
 */
export function itemsResumen(errores: ErroresFormulario, campos: readonly CampoFormulario[]): ItemResumen[] {
  const conMensaje = (clave: string): string | null => {
    const m = errores[clave];
    return typeof m === "string" && m.trim() !== "" ? m : null;
  };
  const conocidas = new Set(campos.map((c) => c.clave));
  const items: ItemResumen[] = [];
  for (const c of campos) {
    const mensaje = conMensaje(c.clave);
    if (mensaje !== null) items.push({ clave: c.clave, etiqueta: c.etiqueta, mensaje, destino: c.destino || null });
  }
  for (const clave of Object.keys(errores)) {
    if (conocidas.has(clave)) continue;
    const mensaje = conMensaje(clave);
    if (mensaje !== null) items.push({ clave, etiqueta: "", mensaje, destino: null });
  }
  return items;
}

/**
 * Lo que se pinta después de un intento: solo las claves de la `foto` (las que fallaron al pulsar «Guardar») que **siguen fallando** en la
 * validación viva, con el mensaje y el destino vivos. Una clave que empieza a fallar después del intento no entra hasta el siguiente.
 */
export function itemsVisibles(foto: readonly string[], vivos: readonly ItemResumen[]): ItemResumen[] {
  const enFoto = new Set(foto);
  return vivos.filter((i) => enFoto.has(i.clave));
}

/** «Hay 1 dato por corregir» / «Hay n datos por corregir». */
export function tituloResumen(n: number): string {
  return n === 1 ? "Hay 1 dato por corregir" : `Hay ${n} datos por corregir`;
}

/**
 * Adónde va el foco al fallar (respuesta 5 de Javier): con **un solo** ítem cuyo destino existe y está habilitado, a ese control; en cualquier
 * otro caso (dos o más, un ítem sin destino como `general`, o un destino que no existe o está deshabilitado), al resumen.
 */
export function destinoDelFoco(items: readonly ItemResumen[], habilitado: (id: string) => boolean): string | "resumen" {
  if (items.length !== 1) return "resumen";
  const d = items[0].destino;
  return d && habilitado(d) ? d : "resumen";
}
