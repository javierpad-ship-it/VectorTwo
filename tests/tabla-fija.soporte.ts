/**
 * Ayuda de pruebas del kit de tabla fija (UX 5, ficha §6 «Regla común»). La usan R-5 (`tests/ux5.tabla-fija.test.ts`) y R-7
 * (`tests/ux5.proyeccion.test.ts`).
 *
 * Todas las `shadow-[…]` escriben la misma variable (`--tw-shadow`): dos en la misma celda no se suman y gana la que el CSS generado ponga
 * después. Por eso cada `th` y `td` lleva como mucho una clase `shadow-`.
 */

/** Cada clase de un atributo `class` que pone una sombra (`shadow-…`, con o sin variante como `md:` u `hover:`). */
const esSombra = (clase: string): boolean => /^(?:[\w-]+:)*shadow-/.test(clase);

/**
 * Recorre el atributo `class` de cada `<th>` y `<td>` del HTML y devuelve las celdas que traen **más de una** clase `shadow-` (su `class`
 * entero, para ver cuál falla). En verde: `expect(sombrasPorCelda(html)).toEqual([])`.
 */
export function sombrasPorCelda(html: string): string[] {
  const malas: string[] = [];
  for (const m of html.matchAll(/<t[hd]\b[^>]*?\bclass="([^"]*)"/g)) {
    const sombras = m[1].split(/\s+/).filter(esSombra);
    if (sombras.length > 1) malas.push(m[1]);
  }
  return malas;
}
