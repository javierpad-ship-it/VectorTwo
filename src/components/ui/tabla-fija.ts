/**
 * Kit de tabla fija (UX 5, ficha `docs/modulos/ux4-kit-y-accesibilidad.md` §3.1.1, decisión 440). Una sola fuente de clases para que
 * `DataTable` (`encabezadoFijo`, `pie`) y las tablas hechas a mano (Proyección › Matriz y Por línea, 07k E2) fijen igual el encabezado,
 * el pie y la primera columna.
 *
 * API estable: la usan `DataTable` y T5 (Proyección); quien necesite algo más lo pide como cambio del kit (ficha §8.1).
 *
 * Reglas:
 * - **Solo literales enteros.** Tailwind genera únicamente las clases que encuentra escritas tal cual en el código: no se arman clases
 *   juntando piezas (`shadow-[${…}]`). Por eso las celdas con dos líneas tienen su propia constante combinada.
 * - **Una sola clase `shadow-` por celda.** Todas las `shadow-[…]` escriben la misma variable (`--tw-shadow`); dos en la misma celda no se
 *   suman: gana la que el CSS generado ponga después, que no es el orden del `className`. Nunca se junta una constante de columna fija
 *   (`CLASE_COLUMNA_FIJA`, `CLASE_ESQUINA_*`) con una de línea (`LINEA_*`) en la misma celda. Las pruebas lo comprueban sobre el HTML con
 *   `sombrasPorCelda` (`tests/tabla-fija.soporte.ts`).
 * - **Fondos opacos** en toda celda fija (`bg-neutro-suave`, `bg-superficie`, `bg-fondo` o `bg-marca-suave`), nunca translúcidos (`/60`):
 *   lo que pasa por debajo se transparentaría. Estas constantes no ponen fondo: lo pone quien las usa, según la fila.
 * - Con `border-collapse` (el de Tailwind) un borde no viaja con la celda fija: las líneas van como sombra interior.
 * - **Foco no tapado (WCAG 2.4.11):** cada contenedor fijo suma `scroll-padding` arriba y abajo (alto del encabezado y del pie, con `md:`)
 *   y a la izquierda (ancho de la columna fija, sin `md:`). Los valores dependen de cada tabla y se escriben enteros donde se usan
 *   (`md:scroll-pt-12`, `md:scroll-pb-20`, `scroll-pl-52`…). *(QA)* Son el valor de antes de hidratar: `useContenedorFijo`
 *   (`use-contenedor-fijo.ts`) mide el encabezado, el pie y la columna fija y los reescribe en línea, y desplaza al enfocar algo que se ve
 *   en parte (Chromium no lo hace solo).
 * - Encabezado y pie fijos **solo desde 768 px** (`md:`): en el celular, un desplazamiento dentro de otro atrapa el dedo. La columna fija
 *   queda fija a cualquier ancho.
 */

/**
 * Contenedor que desplaza en las dos direcciones (sin eso, `sticky top-0` no hace nada), con alto máximo casi de pantalla completa desde
 * 768 px y contorno visible con el foco (es parada del tabulador, WCAG 2.4.7). Sin `@container` (lo suma aparte quien lo necesite, p. ej.
 * Por línea) y sin `overscroll-contain` (al llegar al final, la rueda sigue con la página). Va con `propsContenedorFijo`.
 */
export const CLASE_CONTENEDOR_FIJO =
  "overflow-auto rounded-lg border border-borde md:max-h-[calc(100dvh-6rem)] focus-visible:outline-2 focus-visible:outline-marca";

/** En el `<thead>` entero: un encabezado de varios renglones se fija sin calcular alturas. */
export const CLASE_ENCABEZADO_FIJO = "md:sticky md:top-0 md:z-20";

/** En el `<tfoot>` entero. */
export const CLASE_PIE_FIJO = "md:sticky md:bottom-0 md:z-20";

/**
 * Primera columna del cuerpo (y de los renglones del pie que no llevan línea arriba): fija a la izquierda, por encima del resto de las
 * celdas, con la línea derecha como sombra. Con fondo opaco aparte.
 */
export const CLASE_COLUMNA_FIJA = "sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)]";

/**
 * 08p (QA 10): columna fija a la DERECHA (la última; p. ej. «Total» en Pagos comprometidos). Línea izquierda y una sombra hacia la izquierda
 * (`--sombra-columna-fija`) en UNA sola clase `shadow-`: avisa que la tabla sigue por debajo al desplazar. Con fondo opaco aparte.
 */
export const CLASE_COLUMNA_FIJA_DERECHA = "sticky right-0 z-10 shadow-[inset_1px_0_0_var(--color-borde),-6px_0_6px_-4px_var(--sombra-columna-fija)]";

/** Celda fija a la derecha del último renglón del encabezado: línea izquierda, línea de abajo y la sombra, en una sola clase. */
export const CLASE_ESQUINA_ENCABEZADO_DERECHA =
  "sticky right-0 z-30 shadow-[inset_1px_0_0_var(--color-borde),inset_0_-1px_0_var(--color-borde),-6px_0_6px_-4px_var(--sombra-columna-fija)]";

/** Celda fija a la derecha del pie: línea izquierda, línea de arriba y la sombra, en una sola clase. */
export const CLASE_ESQUINA_PIE_DERECHA =
  "sticky right-0 z-30 shadow-[inset_1px_0_0_var(--color-borde),inset_0_1px_0_var(--color-borde),-6px_0_6px_-4px_var(--sombra-columna-fija)]";

/** Celda fija del encabezado **sin** línea abajo (p. ej. el `th` de dos renglones de la Matriz, cuya línea inferior pone otra fila). */
export const CLASE_ESQUINA_SUPERIOR = "sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde)]";

/** Celda fija del último renglón del encabezado: línea derecha y línea de abajo en una sola sombra. Arriba a la izquierda, sobre todo. */
export const CLASE_ESQUINA_ENCABEZADO = "sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_-1px_0_var(--color-borde)]";

/** Primera celda fija del pie: línea derecha y línea de arriba en una sola sombra. */
export const CLASE_ESQUINA_PIE = "sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_1px_0_var(--color-borde)]";

/** Primera celda fija del primer renglón de un pie con línea gruesa (2 px) arriba (Por línea, que tenía `border-t-2`). */
export const CLASE_ESQUINA_PIE_GRUESA = "sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_2px_0_var(--color-borde)]";

/** Línea bajo el encabezado, en cada `th` no fijo del último renglón. */
export const LINEA_BAJO_ENCABEZADO = "shadow-[inset_0_-1px_0_var(--color-borde)]";

/** Línea sobre el pie, en cada celda no fija del primer renglón del pie. */
export const LINEA_SOBRE_PIE = "shadow-[inset_0_1px_0_var(--color-borde)]";

/** Línea gruesa (2 px) sobre el pie, en cada celda no fija del primer renglón (Por línea). */
export const LINEA_SOBRE_PIE_GRUESA = "shadow-[inset_0_2px_0_var(--color-borde)]";

/** Línea vertical a la izquierda de la celda (p. ej. entre años del encabezado de la Matriz). */
export const LINEA_IZQUIERDA = "shadow-[inset_1px_0_0_var(--color-borde)]";

/** Línea a la izquierda y línea de abajo en una sola sombra (primera celda de cada año en el último renglón del encabezado de la Matriz). */
export const LINEA_IZQUIERDA_Y_BAJO = "shadow-[inset_1px_0_0_var(--color-borde),inset_0_-1px_0_var(--color-borde)]";

/**
 * Ancho máximo (176 px) de la columna `fija` de `DataTable` con encabezado fijo. Va en un `div` **dentro** de la celda: con
 * `table-layout: auto`, un `max-w-*` en el `th` o el `td` no limita nada; el del `div` sí, y así `SCROLL_COLUMNA_FIJA_TABLA` la cubre.
 */
export const ANCHO_COLUMNA_FIJA_TABLA = "max-w-44";

/** `scroll-padding` izquierdo del contenedor de `DataTable` con columna fija: 208 px, que cubre los 176 px de `ANCHO_COLUMNA_FIJA_TABLA` más el `px-3` de la celda (200 px). Sin `md:`. */
export const SCROLL_COLUMNA_FIJA_TABLA = "scroll-pl-52";

/** Props del contenedor fijo: región con nombre que recibe el foco (para desplazarla con el teclado, WCAG 2.1.1). */
export type PropsContenedorFijo = { role: "region"; "aria-label": string; tabIndex: 0 };

/**
 * Props del contenedor fijo a partir del nombre de la tabla: `role="region"`, `tabIndex={0}` y el nombre «{etiqueta} (desplazable)». El
 * nombre de la región **no** es el de la tabla (que lleva `aria-label={etiqueta}`): si fueran iguales, el lector lo anunciaría dos veces.
 */
export function propsContenedorFijo(etiqueta: string): PropsContenedorFijo {
  return { role: "region", "aria-label": `${etiqueta} (desplazable)`, tabIndex: 0 };
}

/** UX 10 · B5: props de la región que desplaza de `DataTable` sin encabezado fijo, cuando desborda. Sin desborde, ninguna. */
export type PropsDesplazable = { role: "region"; "aria-label": string; tabIndex: 0 } | Record<string, never>;

/**
 * UX 10 · B5 (decisión 503, matiza la 440): el contenedor de `DataTable` sin encabezado fijo es enfocable (región con nombre) **solo si
 * desborda**: así el teclado puede desplazarlo (WCAG 2.1.1) y una tabla que cabe no añade una parada al tabulador. Sin etiqueta, «Tabla».
 */
export function propsDesplazable(desborda: boolean, etiqueta?: string): PropsDesplazable {
  return desborda ? { role: "region", "aria-label": `${etiqueta || "Tabla"} (desplazable)`, tabIndex: 0 } : {};
}

/** Clase de foco del contenedor desplazable: solo con desborde (sin él, el marcado del servidor queda idéntico al de antes). */
export const CLASE_FOCO_DESPLAZABLE = "focus-visible:outline-2 focus-visible:outline-marca";
