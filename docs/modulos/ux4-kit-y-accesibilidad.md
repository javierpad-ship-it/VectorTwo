# UX 5 · Lo que queda del kit y la accesibilidad (tanda 4 del informe de UX)

> **Estado: construida como `0.30.1 · UX 5`, 2026-12-09, pendiente del hito AL de Javier.** Sin migración ni rutas. QA: apta con arreglos, corregidos en `8750e76`; seguridad: apta. Decisiones 440 a 450 en `docs/DECISIONES.md`. Lo que queda para el hito con dispositivo real (Safari/WebKit, iPad, iPhone, VoiceOver, la app con sesión y los tres roles, y la primera fila del Registro a 255 px o menos en el panel real) está en §16. La E2a de 07k (`0.31.0 · M7 r`) se construye sobre UX 5.
>
> Historia: especificación del `arquitecto` (opus), 2026-12-09, ajustada el mismo día con la segunda opinión del `arquitecto-revisor` (opus) y las respuestas a las preguntas de §11. Lo que cambió con la revisión va marcado *(rev.)* y lo que cambió tras QA, *(QA)*. Responde a lo que falta de la **tanda 4** del informe `docs/ux/informe-ux-2026-12-07.md` (§5: «Kit y accesibilidad») y a los parciales chicos afines del bloque «Estado» del informe:
>
> - **M3, lo que falta:** Proyección (Matriz y Por línea) con encabezado fijo, columna fija y totales a la vista.
> - **M4** (es de la tanda 4 y sigue entero): `DataTable` con encabezado fijo y fila de totales al pie. Es la base de M3 y se usa también en Compras.
> - **B4, lo que falta:** flechas del teclado en `Tabs` y `SelectMultiple`, y el enlace de cada pestaña con su panel.
> - **Componente `Ayuda`** del kit (M7 lo define: un «?» que se abre con clic o toque), con sus dos primeros usos.
> - **M11, lo que falta:** el botón ☰ del celular a 44 px, la columna fija de 120 px de la matriz de Compras y las tarjetas del Registro de compras en el celular (cambio de fondo 10).
> - **A4, lo que falta** (resaltar solo las celdas que crucen un umbral): **queda fuera**, con su porqué en §3.10.
>
> - **Lo que ya está hecho y no se rediseña:** arreglos rápidos 10, 13 y 14 de la tanda 4 (en la `0.26.2 · UX 1`, decisiones 357 a 362), el resto de los `confirm()` (en la `0.28.2 · UX 4`), la variante `tactil:` (357), `scope="col"` y `aria-sort` de `DataTable`, la columna `fija` de `DataTable`, el «?» local del viaje activo (UX 3, 413) y la barra de filtros de UX 3.
> - **Base de datos: ninguna migración.** **API: ninguna ruta ni campo nuevo.** Todo es presentación sobre datos que la pantalla ya recibe.
> - **Versión: `0.30.1 · UX 5`, como parche** (decisión 450). **Secuencia decidida el 2026-12-09:** UX 5 se construye y se publica **antes** que la E2a de 07k, para que la E2a (Historial, Comparar fotos, chip «Cambió desde…» en Por línea, «Plan vivo» en Seguimiento) adopte el kit ya hecho: `encabezadoFijo` y `pie`, `Ayuda` y `Tabs` con `idBase` (contrato en §8.1). La etiqueta es `UX 5` y no `UX 4` porque la `0.28.2` ya usó `· UX 4`. Commits con prefijo `UX:`. Hito: sección **AL** de `docs/pruebas/cowork-checklist.md` (la AK queda para 07k E2); la escribe el `documentador` al cerrar (§14).
> - **Decisiones 440 a 450, registradas** en `docs/DECISIONES.md` con su número (la 440, tal como quedó tras QA). **Las 425 a 439 siguen reservadas para 07k E2** aunque UX 5 se publique antes.
> - **Seguridad:** no toca datos, rutas, guards ni permisos (§7). La ficha preveía no pasar por el agente `seguridad`; se lanzó igual al cerrar y salió apta.
> - Sin datos reales en pruebas: comprador C1, planner P, admin A; línea DENIM; agrupación VALOR; marca ALFA; proveedor «Proveedor Norte»; monedas USD y PEN.

## 0. Punto de partida (verificado en el árbol el 2026-12-09, `0.30.0 · UX 3`, commit `4d6d7f2`)

| Pieza | Estado real |
|---|---|
| `DataTable` (`src/components/ui/data-table.tsx`) | Contenedor `overflow-x-auto` (`:56`): desplaza solo en horizontal, así que **ningún encabezado queda fijo** al bajar. Tiene `fija` (columna fija a la izquierda, `CLASE_FIJA` en `:22`), `ordenable`, `unidad`, `encabezado`, `scope="col"` y `aria-sort`. **No tiene pie de totales.** Lo usan unos 94 archivos |
| Tablas con pie (`<tfoot>`) | Cinco, todas hechas a mano: `proyeccion/tabla-filas.tsx`, `proyeccion/mensual-tab.tsx`, `compras/pestana-conciliacion.tsx` y dos de Curvas. Ninguna fija su pie |
| Encabezado fijo | No hay ninguno en la app. Lo único fijo arriba es la barra de Fotos (`fotos-panel.tsx:215`) y la de decisión de Dirección (`barra-decision.tsx:49`) |
| Proyección › Matriz (`proyeccion/matriz-tab.tsx`, `TablaMatriz`, `:234-394`) | Tabla a mano: encabezado de **dos renglones** con `rowSpan` y `colSpan` (`:266-323`), de 14 a 18 columnas, árbol compañía → género → mundo → línea con plegado. La fila **Compañía** es la primera del cuerpo y hace de total. El nodo Compañía **existe siempre** (`lib/proyeccion/matriz.ts:442` y `:444`), así que hoy el aviso de `visibles.length === 0` (`:325`) nunca se cumple. Los niveles son cinco: compañía, género, mundo, línea y agrupación de marca (`NodoMatrizApi.nivel`, `tipos-api.ts:834`) La columna del nombre es un `td` sin fijar (`:339`) y cada nivel tiene su fondo (`:334`): compañía `bg-neutro-suave`, género `bg-fondo`, mundo, línea y agrupación de marca sin fondo |
| Proyección › Por línea (`proyeccion/tabla-filas.tsx`, `TablaFilas`, `:169-449`) | Tabla a mano con celdas que se editan en línea (`CeldaDecision`, `CeldaCrecimiento`), filas que se despliegan a todo el ancho («meses» en `:295-304`, «¿por qué?» en `:288-294`), secciones de tiendas nuevas con `colSpan` (`:308-386`) y un pie de hasta tres renglones (`:388-448`: línea, tiendas nuevas y total de la línea) con fondo translúcido (`bg-neutro-suave/60`). Sin columna fija ni encabezado fijo. La primera celda (`:209-235`) junta el nombre, los avisos, el texto de cola larga (`basis-full`) y los botones «meses» y «¿por qué?» en un `flex-wrap` |
| Columnas fijas hechas a mano | Unas 30 tablas usan `sticky left-0 z-10` con su propio fondo (Dirección, Mesa, Curvas, Responsables, Mensual de Proyección…). No se tocan aquí |
| `Tabs` (`src/components/ui/tabs.tsx`) | Sin `"use client"`. `role="tablist"` y `role="tab"` con `aria-selected` (`:25-35`). **No se mueve con las flechas**, todas las pestañas son paradas del tabulador y **no hay `aria-controls` ni `role="tabpanel"`** en ninguna pantalla. 19 pantallas la usan (§3.4) |
| `SelectMultiple` (`src/components/ui/select-multiple.tsx`) | `<details>` con `<summary>` y un `role="group"` de casillas nativas (`:65-95`). Cierra con Esc y al pulsar fuera (`:36-53`). **Sin flechas.** Un solo uso: Etapa en «Más filtros» del Registro (`barra-filtros-compras.tsx:215`) |
| Ayuda | No hay componente. El único «?» es local: el del viaje activo en el Registro (`agrupadores/barra-viaje-activo.tsx:56-90`), que despliega un párrafo debajo de la rejilla. UX 3 (decisión 413) dejó escrito que se reemplaza cuando exista el del kit. Las definiciones de las magnitudes van en `title=` (unos 274) |
| Botón ☰ (`src/components/layout/app-shell.tsx:31-38`) | `px-2 py-1 text-sm` con borde: **unos 30 px**. Sin `aria-expanded` ni `aria-controls`. Al cerrar el menú con Esc o con el fondo, el foco no vuelve al botón |
| Menú del celular (`sidebar.tsx`) | Esc lo cierra (`:34-42`); cerrado queda `invisible`; un enlace lo cierra al navegar (`:189`). El `<aside>` no tiene `id` |
| Matriz de una fila del Flujo (`compras/tabla-matriz.tsx`) | Columna Magnitud fija de **176 px** por debajo de 768 px y de 256 px desde 768 px (`w-44 … md:w-64`, `:91` y `:111`). Rótulos largos («Llegadas posibles (sin OC) · no suman al stock ni al IMI», «Entregas programadas (compras confirmadas)»…, en `compras/matriz.ts`) y su definición en `title={f.ayuda}` (`:110`). La usan el detalle de fila (`detalle-fila.tsx:100`, `:123`, `:153`) y los totales del Flujo (`flujo-panel.tsx:382`) |
| Registro de compras en el celular (`compras/lista-compras.tsx`) | Siempre la tabla de 15 columnas (`DataTable` en `:211`), con la columna Compra fija. Solo la usa `registro-panel.tsx:725`, que le pasa la lista ya recortada por «Mostrar más» (`visibles.slice(0, limite)`). El patrón de tabla en escritorio y tarjetas en el celular ya existe en Proveedores (`proveedores-panel.tsx:237-247`) y en Llegadas (`tabla-llegadas.tsx:130-132`): las dos vistas en el DOM, una oculta con `hidden md:block` / `md:hidden`. El costo de una compra **puede ser nulo** (`totales.costo`, `servicio.ts:740`: ninguna línea con costo) |
| Pruebas | vitest en node, sin DOM. El kit se prueba con `renderToStaticMarkup` (`tests/ui.kit-ux.test.ts`, `tests/ux3.barra-filtros.test.ts`) y funciones puras. No se añaden dependencias |

## 1. Objetivo

El planner deja de perder el nombre de la fila y el de la columna cuando recorre las matrices grandes de Proyección: el encabezado, la primera columna y los totales quedan a la vista al desplazar en cualquier dirección. Lo mismo vale para las tablas largas de Compras, que además suman lo filtrado al pie.

Quien usa el teclado se mueve por las pestañas y por las listas de selección múltiple con las flechas, como en cualquier aplicación. Las definiciones de las cifras se leen con un toque, no solo al pasar el ratón.

En el celular, el comprador abre el menú con un objetivo de dedo de verdad, lee la matriz de una fila con la mitad de pantalla libre para los meses y recorre el Registro de compras en tarjetas en vez de en una tabla de 15 columnas.

## 2. Alcance y fuera de alcance

**Entra:**

1. **Kit de tabla fija** (§3.1): clases comunes en un módulo nuevo del kit, `encabezadoFijo` en `DataTable` y la fila de totales `pie` en sus columnas.
2. **Proyección** (§3.2): Matriz y Por línea con encabezado fijo y primera columna fija; la fila Compañía fija con el encabezado y el pie de Por línea fijo abajo.
3. **Totales y encabezado fijo en Compras** (§3.3): lista del Flujo y Totales por grupo con encabezado fijo; Totales por grupo y Registro de compras con pie de totales.
4. **`Tabs`** (§3.4): flechas, Inicio y Fin, una sola parada del tabulador y el enlace con su panel (`TabPanel`) en las 19 pantallas.
5. **`SelectMultiple`** (§3.5): flechas para abrir y recorrer las casillas, y cierre cuando el foco pasa a otro control *(rev.: no cuando queda en el cuerpo de la página, por Safari)*.
6. **`Ayuda`** (§3.6): componente del kit y sus dos primeros usos, el viaje activo del Registro y los rótulos de la matriz de una fila del Flujo.
7. **Celular** (§3.7 a §3.9): botón ☰ de 44 px con su estado y el foco de vuelta; columna fija de 120 px con rótulos cortos; tarjetas en el Registro de compras.

**No entra** (§12 lo detalla):

- Resaltar solo las celdas que crucen un umbral (A4, resto): §3.10.
- Encabezado fijo en otras tablas de Proyección (Mensual, Aprobación, Crecimientos, Propuesta IA), de Planificación o de Maestros.
- Cambiar los 274 `title=` por `Ayuda` y podar los párrafos fijos de cada pantalla (M7, resto).
- Flujo y detalle de compra en el celular; caché de catálogos; esqueletos y `error.tsx` (tanda 5).

## 3. Diseño por punto

### 3.1 Kit de tabla fija (M4, base de M3)

#### 3.1.1 Clases comunes: `src/components/ui/tabla-fija.ts` (nuevo, sin JSX)

Una sola fuente para que `DataTable` y las tablas hechas a mano de Proyección fijen igual. **Solo constantes de texto escritas enteras** y una función que arma props: Tailwind genera únicamente las clases que encuentra literales en el código, así que no puede haber una función que componga sombras a partir de piezas.

| Nombre | Valor | Por qué así |
|---|---|---|
| `CLASE_CONTENEDOR_FIJO` | `overflow-auto rounded-lg border border-borde md:max-h-[calc(100dvh-6rem)] focus-visible:outline-2 focus-visible:outline-marca` | El encabezado solo puede quedar fijo dentro de un contenedor que desplace también en vertical: con `overflow-x-auto`, `sticky top-0` no hace nada. El alto máximo deja la tabla casi a pantalla completa cuando su borde superior llega arriba. Solo desde 768 px (pregunta 2): en el celular, un desplazamiento dentro de otro atrapa el dedo. *(rev.)* El contorno con foco es obligatorio: el contenedor es parada del tabulador y sin contorno no se ve dónde está el foco (WCAG 2.4.7). *(rev.)* **Sin `@container`**: cambia cómo se calcula el ancho del contenedor y solo lo necesita Por línea, que lo suma aparte (§3.2.2). Sin `overscroll-contain`: al llegar al final de la tabla, la rueda sigue con la página |
| `CLASE_ENCABEZADO_FIJO` | `md:sticky md:top-0 md:z-20` | Se pone en el `<thead>` entero, así que un encabezado de varios renglones (la Matriz) se fija sin calcular alturas |
| `CLASE_PIE_FIJO` | `md:sticky md:bottom-0 md:z-20` | En el `<tfoot>` |
| `CLASE_COLUMNA_FIJA` | `sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)]` | La que hoy es `CLASE_FIJA` de `data-table.tsx:22`, movida aquí sin cambios. Primera columna del cuerpo y de los renglones del pie que no llevan línea arriba |
| `CLASE_ESQUINA_SUPERIOR` *(rev.)* | `sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde)]` | Celda fija del encabezado sin línea abajo (el `th` de dos renglones de la Matriz, cuya línea inferior la pone la fila Compañía) |
| `CLASE_ESQUINA_ENCABEZADO` *(rev.)* | `sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_-1px_0_var(--color-borde)]` | Celda fija del último renglón del encabezado: línea derecha y línea de abajo **en una sola sombra** |
| `CLASE_ESQUINA_PIE` *(rev.)* | `sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_1px_0_var(--color-borde)]` | Primera celda del pie de `DataTable` |
| `CLASE_ESQUINA_PIE_GRUESA` *(rev.)* | `sticky left-0 z-30 shadow-[inset_-1px_0_0_var(--color-borde),inset_0_2px_0_var(--color-borde)]` | Primera celda del primer renglón del pie de Por línea, que hoy tiene `border-t-2` |
| `LINEA_BAJO_ENCABEZADO` | `shadow-[inset_0_-1px_0_var(--color-borde)]` | Con `border-collapse` (el que pone Tailwind) el borde no viaja con la celda fija: la línea va como sombra interior |
| `LINEA_SOBRE_PIE`, `LINEA_SOBRE_PIE_GRUESA` | `shadow-[inset_0_1px_0_var(--color-borde)]`, `shadow-[inset_0_2px_0_var(--color-borde)]` | Ídem, en el pie |
| `LINEA_IZQUIERDA`, `LINEA_IZQUIERDA_Y_BAJO` *(rev.)* | `shadow-[inset_1px_0_0_var(--color-borde)]`, `shadow-[inset_1px_0_0_var(--color-borde),inset_0_-1px_0_var(--color-borde)]` | La línea entre años del encabezado de la Matriz, sola o junto con la de abajo |
| `ANCHO_COLUMNA_FIJA_TABLA`, `SCROLL_COLUMNA_FIJA_TABLA` *(rev.)* | `max-w-44`, `scroll-pl-52` | Ancho máximo de la columna `fija` de `DataTable` con encabezado fijo y su `scroll-padding` (§3.1.2) |
| `propsContenedorFijo(etiqueta)` | `` { role: "region", "aria-label": `${etiqueta} (desplazable)`, tabIndex: 0 } `` | Un área que desplaza tiene que poder recibir el foco para moverla con el teclado (WCAG 2.1.1) y necesita nombre. *(rev.)* El nombre de la región **no es el mismo que el de la tabla** (`aria-label` del `<table>`, p. ej. `lista-compras.tsx:217`): si no, el lector anuncia dos veces «Compras» al entrar |

**Una sola clase `shadow-` por celda** *(rev., regla nueva)*. Todas las `shadow-[…]` escriben la misma variable (`--tw-shadow`), así que dos en la misma celda no se suman: gana la que el CSS generado ponga después, que no es el orden del `className`. Por eso las celdas con dos líneas (la esquina del encabezado, la esquina del pie, la primera de cada año en la Matriz) usan las constantes combinadas de la tabla, y ninguna celda junta una constante de columna fija con una de línea. R-5 y R-7 lo comprueban sobre el HTML.

**Reglas de fondo.** Toda celda fija (encabezado, pie o primera columna) lleva un fondo **opaco** del tema (`bg-neutro-suave`, `bg-superficie`, `bg-fondo` o `bg-marca-suave`), nunca uno translúcido (`/60`): si no, lo que pasa por debajo se transparenta. Los resaltados de fila translúcidos (`hover:bg-fondo/60`) no pintan la celda fija, como ya dice `DataTable` para `claseFila`.

**Foco que no queda tapado (WCAG 2.4.11).** Cada contenedor fijo lleva `scroll-padding` arriba y abajo del alto de su encabezado y de su pie, y *(rev.)* **a la izquierda del ancho de su columna fija**. Así, cuando el tabulador lleva el foco a una celda que queda debajo del encabezado, del pie o de la primera columna, el navegador la desplaza hasta que se vea. El de la izquierda va sin `md:`, porque la columna queda fija a cualquier ancho. Los valores van en §3.1.2 y §3.2. Que el navegador respete el `scroll-padding` al mover el foco con el tabulador no se comprobó en Chrome ni en Safari: es paso explícito del hito (§14).

*(QA)* **El `scroll-padding` se mide: `useContenedorFijo()`** (`src/components/ui/use-contenedor-fijo.ts`, `"use client"`; `tabla-fija.ts` sigue siendo solo de constantes). QA midió en Chromium que los valores fijos no alcanzan: el encabezado de la Matriz crece con los códigos de tienda (~163 px frente a 112), el pie del Registro se partía en cuatro renglones (88 px frente a 48) y Por línea con columnas IA llega a 64 px de encabezado y 140 px de pie. Y Chromium no desplaza al enfocar algo que ya se ve en parte, así que el padding no actúa. El hook devuelve `ref` y `onFocus` para el contenedor fijo:

- *(QA)* **Medida.** Con `ResizeObserver` mide el alto del `<thead>` y del `<tfoot>` de la primera `<table>` y el ancho de la primera celda del encabezado si es `sticky` a la izquierda, y los escribe en `style.scrollPaddingTop/Bottom/Left` con 4 px más (el contorno del foco). Arriba y abajo solo desde 768 px (`matchMedia("(min-width: 48rem)")`, el `md:` de `CLASE_ENCABEZADO_FIJO`); por debajo se borran (`""`). La izquierda, a cualquier ancho. Observa también la tabla, así que un pie que aparece después (al llegar las filas) se suma. Las clases `scroll-p*` quedan como valor de antes de hidratar, subidas para cubrir lo medido. Sin `window` no hace nada; sin `ResizeObserver`, mide al montar y al cambiar el tamaño de la ventana. El cálculo es una función pura (`paddingContenedorFijo`).
- *(QA)* **Foco.** `onFocus` (en React burbujea como `focusin`): en una celda del cuerpo, `scrollIntoView({ block: "nearest", inline: "nearest" })`, que sí respeta el `scroll-padding`. Solo con foco visible (un clic con el ratón no desplaza: el botón se movería bajo el puntero y el clic se perdería) y nunca sobre el propio contenedor.
- *(QA)* **Celdas fijas.** Con `scroll-padding`, Chromium desplaza al enfocar algo dentro de una celda `sticky`, porque siempre queda «dentro» del padding: un botón de ordenar del encabezado llevaba la tabla arriba del todo y un enlace de la columna fija la corría cientos de px a la izquierda (al tabular el salto llega antes del evento `focus`; con `focus()`, después). El hook repone la posición de antes del salto (la del último evento `scroll`), también en el cuadro siguiente, y corrige solo el eje que no está fijo: vertical en la columna fija, horizontal en el encabezado y el pie, ninguno en la esquina (`modoDesplazamientoFoco`, `desplazamientoEje`).
- *(QA)* Lo usan `DataTable` con `encabezadoFijo` (por un componente cliente aparte, `ContenedorFijo`, para que `DataTable` siga sin `"use client"`), la Matriz y Por línea.

#### 3.1.2 `DataTable`: `encabezadoFijo` y `pie`

Dos opciones nuevas, las dos opcionales; sin ellas la tabla queda exactamente como hoy.

- **`encabezadoFijo?: boolean`** en `DataTable`. Con `true`:
  - el contenedor usa `CLASE_CONTENEDOR_FIJO`, `md:scroll-pt-12`, si hay pie `md:scroll-pb-12` y, si alguna columna es `fija`, `SCROLL_COLUMNA_FIJA_TABLA` *(rev.)*, más `propsContenedorFijo(etiqueta)`;
  - *(QA)* el pie reserva `md:scroll-pb-20` (80 px, el pie del Registro con dos notas) y el contenedor es `ContenedorFijo` con `useContenedorFijo` (§3.1.1), que reescribe los tres valores con lo medido;
  - `etiqueta` pasa a ser **obligatoria** (tipo discriminado: `encabezadoFijo: true` exige `etiqueta: string`), porque arma el nombre de la región; la tabla sigue con `aria-label={etiqueta}`;
  - el `<thead>` lleva `CLASE_ENCABEZADO_FIJO`; cada `th` lleva `bg-neutro-suave` (hoy solo lo lleva la fija) y `LINEA_BAJO_ENCABEZADO`, **salvo** el de la columna `fija`, que lleva `CLASE_ESQUINA_ENCABEZADO` y queda arriba a la izquierda, por encima de las dos direcciones *(rev.: no `CLASE_COLUMNA_FIJA` más `LINEA_BAJO_ENCABEZADO`, que se pisarían)*;
  - *(rev.)* el contenido de la columna `fija`, en el encabezado, el cuerpo y el pie, va dentro de un `div` con `ANCHO_COLUMNA_FIJA_TABLA` (176 px como máximo). Un `max-w-*` puesto en el `th` o el `td` no limita nada con `table-layout: auto`; el `div` interior sí, y así el `scroll-pl-52` del contenedor cubre siempre la columna. La del Registro ya declara `max-w-44` (`lista-compras.tsx:83`), así que no cambia de aspecto.
- **`pie?: ReactNode`** en `Columna<T>`: el contenido de esa columna en la fila de totales.
  - El `<tfoot>` se pinta solo si alguna columna trae `pie`, no está `cargando` y hay filas.
  - Una sola fila. La primera celda es un `<th scope="row">` con el `pie` de la primera columna, o «Total» si no trae. El resto son `td` con su `pie` o vacíos, con la misma `className` de la columna (para que los números queden alineados a la derecha).
  - Fondo `bg-neutro-suave` y `font-medium`. Cada celda lleva `LINEA_SOBRE_PIE`, salvo la primera si la columna es `fija`, que lleva `CLASE_ESQUINA_PIE` *(rev.)*.
  - Con `encabezadoFijo`, el `<tfoot>` lleva `CLASE_PIE_FIJO`.
- `DataTable` no suma nada: quien la usa calcula los totales con una función pura y los pasa en `pie`.

#### 3.1.3 Qué no se hace

- *Descartado:* fijar el encabezado contra la página (`sticky top-0` sin alto máximo) moviendo el desplazamiento horizontal a la página. Rompe la columna fija, que necesita un contenedor que desplace, y ensancha la página entera.
- *Descartado:* clonar el encabezado en una capa aparte sincronizada con JavaScript. Es más código, se desalinea con columnas de ancho variable y duplica los encabezados para el lector de pantalla.

### 3.2 Proyección: Matriz y Por línea (M3, lo que falta)

**No pasan a `DataTable`** (decisión 441): la Matriz tiene un encabezado de dos renglones con grupos por año y un árbol que se pliega; Por línea tiene celdas que se editan en línea, filas que se despliegan a todo el ancho y secciones con `colSpan`. `DataTable` no sabe hacer nada de eso, y enseñárselo para dos tablas es más riesgo que ganancia. Se usan las mismas clases de §3.1.1, así que se fijan igual que el resto.

#### 3.2.1 Matriz (`matriz-tab.tsx`, `TablaMatriz`)

| Pieza | Hoy | Queda |
|---|---|---|
| Contenedor (`:264`) | `overflow-x-auto rounded-lg border` | `CLASE_CONTENEDOR_FIJO`, `md:scroll-pt-28` (el encabezado pasa a tres renglones con la fila Compañía: QA ajusta el valor al alto real) *(QA: `md:scroll-pt-44`, 176 px, porque el encabezado mide ~163 px con los códigos de tienda; además `useContenedorFijo`, §3.1.1)*, `scroll-pl-80` *(rev.)*, `propsContenedorFijo("Matriz de la proyección")`. La `<table>` gana `aria-label="Matriz de la proyección"` (la región se llama «Matriz de la proyección (desplazable)») |
| Encabezado (`:266`) | `<thead>` sin fijar; líneas verticales con `border-l` | `<thead>` con `CLASE_ENCABEZADO_FIJO`; cada `th` con fondo opaco (`bg-neutro-suave`). Líneas como sombra, **una sola clase `shadow-` por celda** *(rev.)*: los dos `th` de año del primer renglón y la primera celda de cada año del segundo llevan `LINEA_IZQUIERDA`; la línea de abajo la pone la fila Compañía, que es el último renglón del encabezado |
| Primera columna, encabezado (`:268`, `rowSpan={2}`) | sin fijar | `CLASE_ESQUINA_SUPERIOR` *(rev.)*, `bg-neutro-suave` |
| Primera columna, cuerpo (`:339`) | `<td>` con sangría por nivel | **`<th scope="row">`** con la misma sangría, el botón de plegar y el enlace a la línea; `CLASE_COLUMNA_FIJA`; `min-w-48`; *(rev.)* el contenido dentro de un `div` con `max-w-80`, que es lo que de verdad limita el ancho (un `max-w-*` en la celda no limita con `table-layout: auto`) y lo que cubre el `scroll-pl-80`. Fondo opaco del nivel sacado de una función pura `fondoNivel(nivel)` que usan la fila y la celda: compañía `bg-neutro-suave`, género `bg-fondo`, y mundo, línea y **agrupación de marca** `bg-superficie` *(rev.: son cinco niveles, `tipos-api.ts:834`; la de marca aparece con «Por agrupación de marca»)* |
| **Fila Compañía** | primera fila del cuerpo | **Pasa al `<thead>` como su tercer renglón** (pregunta 1: sí), así queda fija con el encabezado: es el total y se ve siempre. Aspecto de fila de datos (`text-sm normal-case tracking-normal text-tinta font-semibold bg-neutro-suave`); su nombre en `<th scope="row">` con `CLASE_ESQUINA_ENCABEZADO`, y sus cifras en `<td>` con `LINEA_BAJO_ENCABEZADO`, salvo la primera de cada año, con `LINEA_IZQUIERDA_Y_BAJO` *(rev.)*. Un `<td>` dentro de `<thead>` es HTML válido; cómo lo anuncia VoiceOver no se comprobó y es paso del hito (§14) |
| Pie | no hay | No se agrega: el total es la fila Compañía. `PieMatriz` y las notas siguen debajo de la tabla, como hoy |

**Cuerpo y vacío** *(rev.)*. El nodo Compañía existe siempre (§0), así que el cuerpo se arma con `cuerpo = visibles.filter((n) => n.nivel !== "compania")` y la fila del encabezado con el nodo `compania` de `datos.nodos`. El mensaje «Ninguna línea coincide con los filtros.» sale cuando `cuerpo` está vacío; si `datos.nodos` llega vacío (`[]`), tampoco se pinta el tercer renglón del encabezado. El plegado no cambia.

#### 3.2.2 Por línea (`tabla-filas.tsx`, `TablaFilas`)

| Pieza | Hoy | Queda |
|---|---|---|
| Contenedor (`:169`) | `overflow-x-auto rounded-lg border` | `CLASE_CONTENEDOR_FIJO` más **`@container`** (solo aquí, *rev.*), `md:scroll-pt-12`, `md:scroll-pb-32` (el pie puede tener tres renglones) *(QA: `md:scroll-pt-16 md:scroll-pb-36`, porque con columnas IA el encabezado mide 64 px y el pie 140 px; además `useContenedorFijo`, §3.1.1)*, `scroll-pl-72` *(rev.)*, `propsContenedorFijo("Filas de la línea")`. La `<table>` gana `aria-label="Filas de la línea"` |
| Encabezado (`:171`) | sin fijar | `CLASE_ENCABEZADO_FIJO`, fondos opacos y `LINEA_BAJO_ENCABEZADO`. «Agrup. marca» (`:173`) lleva `CLASE_ESQUINA_ENCABEZADO` *(rev.)* |
| Primera columna de las filas base (`:209`) | `<td>` | **`<th scope="row">`** con `CLASE_COLUMNA_FIJA`, `font-normal text-left` y **ancho definido `w-72 min-w-72`** *(rev.)* *(QA 2: `w-40 min-w-40 md:w-72 md:min-w-72`, y el `div` `max-w-40 md:max-w-72`, con `scroll-pl-40 md:scroll-pl-72`: a 390 px la columna de 288 px dejaba 68 px libres y los botones de decisión de 96 px quedaban tapados 12–28 px)*; el `div` `flex flex-wrap` que ya existe gana `max-w-72`. Hoy esa celda junta nombre, avisos, el texto de cola larga (`basis-full`) y dos botones (`:209-235`): con `table-layout: auto` un `max-w-*` en la celda no la limita y la columna crecería con el texto más largo, que es lo que el `scroll-pl-72` no cubriría. Fondo `bg-superficie`, o `bg-marca-suave` (opaco) si es la fila seleccionada. El resaltado al pasar el ratón no la pinta. **Aquí va el chip «Cambió desde…» de 07k E2** (contrato en §8.1) |
| Primera columna de las filas de tienda nueva (`:326` y `:357`) | `<td>` con `pl-6` | Igual que la anterior, con su `pl-6` |
| Filas a todo el ancho: título de cada sección de tienda (`:310-318`), «meses» (`:296-303`) y «¿por qué?» (`:289-293`) | el contenido empieza a la izquierda de la tabla y se pierde al desplazar | El contenido va dentro de un `div` con `sticky left-0 w-[100cqw] max-w-full` (el `100cqw` mide el ancho visible del contenedor, que es `@container`). Así queda a la vista al desplazar en horizontal. **Si en QA esto falla en algún navegador, esas filas quedan sin fijar** (se ven al volver a la izquierda) y no bloquea. `container-type` junto con `sticky` y el apilamiento no se comprobó en WebKit: paso del hito (§14) |
| Pie (`:388-448`) | `<tfoot>` con `bg-neutro-suave/60` y `border-t-2` | `CLASE_PIE_FIJO`, `bg-neutro-suave` opaco. La primera celda de cada renglón («Línea (mismas tiendas)», «Tiendas nuevas», «Total línea») pasa a `<th scope="row">` fija. *(rev.)* En el **primer renglón que se pinte**, la primera celda lleva `CLASE_ESQUINA_PIE_GRUESA` y las demás `LINEA_SOBRE_PIE_GRUESA`; en los renglones siguientes, la primera lleva `CLASE_COLUMNA_FIJA` y las demás ninguna sombra |

Las celdas que se editan no cambian. Al tabular entre ellas, el `scroll-padding` de arriba, de abajo y de la izquierda evita que el encabezado, el pie o la primera columna fijos tapen el campo con el foco (R-7).

**Convivencia con 07k E2.** UX 5 se publica antes (decisión 450), así que E2 parte de este marcado: el chip «Cambió desde…» va dentro de la `th` fija y el Historial adopta el kit. Contrato en §8.1.

### 3.3 Encabezado fijo y totales en Compras (M4, usos)

| Tabla | Archivo | `encabezadoFijo` | `pie` |
|---|---|---|---|
| Lista del Flujo | `lista-filas.tsx:121` | Sí (60 filas por tanda) | No: los totales del Flujo ya están en la matriz de totales de arriba |
| Totales por género, mundo y línea | `totales-grupo.tsx:127` | Sí (hasta un centenar de grupos en «Por línea») | Sí |
| Registro de compras (vista de escritorio) | `lista-compras.tsx:211` | Sí | Sí |

**Pie de Totales por grupo.** Función pura nueva `totalDeGrupos(grupos)` en `vista-flujo.ts`, que suma **todos** los grupos del nivel elegido, no solo los que se ven antes de «Mostrar más».

- Grupo: «Total · N grupos».
- Filas, Stock cadena (y debajo «CD …»), Saldo por comprar, En camino, Posibles, En falta, En exceso y Por confirmar: la suma.
- IMI: «—», con el texto para el lector de pantalla «El IMI no se suma; el total está en la tabla de totales de arriba». El IMI de cada grupo es stock ÷ suma de las ventas promedio de sus filas con curva, y ese denominador no viaja en `GrupoTotales`. Recalcularlo aquí sería otra cifra para lo mismo.
- No es una regla nueva: cada grupo ya es la suma de sus filas, y la suma de los grupos es la suma de las filas de la lista.

**Pie del Registro de compras.** Función pura nueva `totalesCompras(compras)` en `vista-compras.ts`. Devuelve `{ compras, canceladas, enBorrador, sinCosto, unidades, recibidas, costo: { moneda, costo }[] }` *(rev.: `enBorrador` y `sinCosto`)*.

- Recibe **toda la lista filtrada** (`visibles`, `registro-panel.tsx:182`), no solo la tanda que se ve. La pasa el panel a `ListaCompras` en una prop nueva, `totales`.
- Suma unidades, recibidas y costo **sin las compras con estado `cancelada`** (incluye las desestimadas, decisión 284) y las cuenta aparte (pregunta 3: sí). Dejarlas fuera **no pierde recepciones**: una compra cancelada con recepciones queda `recibida` con saldo cerrado (decisión 56), así que suma como cualquier recibida. Unidades y recibidas son las mismas cifras que muestra cada fila (`totales.unidades`, `totales.recibidas`): el pie es la suma de lo que se ve.
- **Los borradores suman** (pregunta 3) y se cuentan en `enBorrador`, para decirlo.
- El costo se suma **por moneda**, nunca entre monedas, en el orden fijo del tipo `Moneda`. *(rev.)* Una compra con `totales.costo` nulo (ninguna línea con costo, `servicio.ts:740`) **no suma 0 en silencio**: se cuenta en `sinCosto`. Una con costo parcial (algunas líneas sin costo) suma lo que tiene, igual que su fila, que ya lleva el aviso «líneas sin costo».
- Compra: «Total · 71 compras» y debajo, en texto suave y solo lo que corresponda, «de ellas 5 en borrador» y «sin 3 canceladas». *(QA)* Las tres con `whitespace-nowrap`: caben en los 176 px de `max-w-44`, y partidas el pie crecía a cuatro renglones (88 px) dentro de la columna Compra. Unidades y Recibidas: la suma. Costo: «USD 12 300 · PEN 4 500» (con `dinero`, como cada fila) y, si hay, «· 2 sin costo»; si ninguna tiene costo, solo «2 sin costo». El resto, vacío.
- El costo ya es visible para todos los roles en la lista. No cambia nada de lo que cada rol ve.

### 3.4 `Tabs` con flechas y panel (B4)

Patrón WAI-ARIA «Tabs» con **activación manual** (decisión 443; pregunta 6: sí): las flechas mueven el foco y Enter o Espacio abren la pestaña.

**Por qué manual.** Varias pestañas cargan datos o escriben la URL al abrirse: Proyección, Flujo y Conciliación, Mesa, Seguimiento. Con la activación automática, recorrer cinco pestañas con la flecha dispararía cinco cargas y cinco entradas del historial.

**Teclado** (funciones puras nuevas en `src/components/ui/teclado.ts`, compartidas con §3.5):

| Tecla | Qué hace |
|---|---|
| → / ← | Foco a la pestaña siguiente o anterior habilitada, **cíclico** (de la última pasa a la primera) |
| Inicio / Fin | Foco a la primera o la última habilitada |
| Enter / Espacio | Abre la pestaña con el foco: es el clic nativo del botón, sin código extra |
| Tab | Sale de la barra hacia el contenido. **Una sola parada** del tabulador en la barra: la pestaña activa lleva `tabIndex={0}` y las demás `-1` |
| Cualquiera con Alt, Ctrl o Meta *(rev.)* | **No se captura**: Alt+← es «atrás» en el navegador y Ctrl o Cmd con flechas son atajos del sistema |

- `teclaNavegacion({ key, altKey, ctrlKey, metaKey })` *(rev.)* devuelve la tecla normalizada (`"siguiente"`, `"anterior"`, `"inicio"`, `"fin"`) o `null` si no es de navegación o lleva un modificador. `siguienteIndice(total, actual, tecla, { deshabilitados, ciclico })` calcula el destino. El manejador solo llama a `preventDefault` cuando las dos devuelven algo.
- Las pestañas deshabilitadas se saltan. Si la activa no está entre las habilitadas, la primera habilitada lleva el `tabIndex={0}`, para que la barra siga siendo alcanzable (`indiceConParada`, pura).
- `Tabs` pasa a ser `"use client"` (usa `useId` y una referencia a la barra). Los 19 usos ya están dentro de componentes de cliente.

**Enlace con el panel.**

- `Tabs` suma `idBase?: string` y `etiqueta: string` (nombre de la barra, `aria-label`). *(rev.)* **Toda barra lleva nombre**: `etiqueta` queda opcional en el tipo durante T1 y T2 la vuelve obligatoria al terminar la adopción, así ninguna barra nueva (las de E2 incluidas) se queda sin nombre.
- Con `idBase`, cada pestaña lleva `id={`${idBase}-tab-${id}`}`, y la activa lleva además `aria-controls={`${idBase}-panel`}`. Las demás no: solo existe el panel de la activa.
- Sin `idBase`, los ids salen de `useId` y no hay `aria-controls`.
- Componente nuevo `TabPanel({ idBase, activa, children, className })` en el mismo archivo: `<div role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${activa}`}>`.
- *(rev.)* **`Tabs` y `TabPanel` reciben la misma `activa`, ya normalizada.** Si la activa pudiera no estar entre las pestañas que se pintan, `aria-labelledby` apuntaría a un `id` que no existe. La pantalla que pueda recibir una pestaña oculta la normaliza antes de pasarla a las dos. Proyección ya lo hace (`pestanaVisibleDe`, `vista.ts:77`, para `pestana=ia` con «Propuesta IA» oculta); quien adopte revisa que las demás no lo necesiten y, si alguna sí, normaliza igual.
- **Sin `tabIndex` en el panel.** El patrón lo pide solo si el panel no empieza con algo enfocable, y en esta app todos empiezan con controles o con un título seguido de controles. Así no se suma una parada vacía del tabulador en cada pantalla.

**Adopción en las 19 pantallas** (mecánica, T2). Cada una pasa un `idBase` literal único y una `etiqueta`, y envuelve su contenido en `TabPanel`. Si el componente puede aparecer dos veces en la misma página, el `idBase` sale de `useId`.

- `compras/dialogo-correo-sa.tsx`, `proveedores/detalle-proveedor.tsx`;
- `planificacion/proyeccion/proyeccion-panel.tsx` (todo lo que va después de la barra, `:424-493`, en un solo `TabPanel`) y `aprobacion-tab.tsx`;
- `planificacion/curvas-estacionalidad/curvas-panel.tsx`, `venta-stock/venta-stock-panel.tsx`, `mesa/mesa-panel.tsx`, `seguimiento/seguimiento-panel.tsx`;
- `maestros/marcas/marcas-panel.tsx`, `arbol/catalogos/catalogos-panel.tsx`, `arbol/arbol-panel.tsx`, `estacionalidad/estacionalidad-panel.tsx`, `agrupacion-gmle/agrupacion-gmle-panel.tsx`, `intercompany/intercompany-panel.tsx`, `tiendas/tiendas-panel.tsx`, `precios-objetivo/precios-objetivo-panel.tsx`;
- `administracion/ia/ia-panel.tsx`, `compras/flujo/flujo-panel.tsx`, `compras/agrupadores/agrupadores-panel.tsx`.

Casos conocidos *(rev.)*:

- **Venta y stock** (`venta-stock-panel.tsx:85`) mantiene montada la pestaña Cargar con `hidden` para no perder un archivo leído. El `TabPanel` envuelve **la zona entera** que sigue a la barra (el aviso de error, el `div` oculto de Cargar y las otras dos pestañas), no cada pestaña: así hay un solo panel y el `hidden` interior sigue igual.
- **Seguimiento** (`seguimiento-panel.tsx:359`): la barra Grupos · Líneas está dentro de una `Card`; el `TabPanel` envuelve lo que sigue dentro de esa `Card`, de los chips de diagnóstico a `TablaNodos`. La columna «Plan vivo» de E2 entra dentro de ese panel.

Si en alguna pantalla el contenido de la pestaña no es un bloque contiguo que se pueda envolver, se deja sin `idBase` y se anota como excepción, con su motivo, en la prueba estática de R-2. La `etiqueta` no tiene excepciones.

### 3.5 `SelectMultiple` con flechas (B4)

**Se mantiene el `<details>` con casillas nativas** (decisión 444): es el patrón de mostrar y ocultar, y las casillas nativas son lo que mejor anuncia cualquier lector de pantalla. Las flechas se suman como atajo.

| Dónde está el foco | Tecla | Qué hace |
|---|---|---|
| Resumen (`<summary>`) | ↓ | Abre la lista y pone el foco en la primera casilla |
| Resumen | ↑ | Abre la lista y pone el foco en la última opción (la casilla final o «Limpiar selección») |
| Resumen | Enter / Espacio | Abre y cierra, como hoy (nativo) |
| Una casilla o «Limpiar selección» | ↓ / ↑ | Foco a la opción siguiente o anterior, **sin dar la vuelta** (como una lista) |
| Una casilla o «Limpiar selección» | Inicio / Fin | Primera o última opción |
| Una casilla | Espacio | Marca o desmarca (nativo) |
| «Limpiar selección» | Enter / Espacio / clic | Deja la lista en «todos» y *(rev.)* **devuelve el foco al resumen**: el botón desaparece al vaciar la selección y, sin esto, el foco caería en el cuerpo de la página |
| Cualquiera dentro | Esc | Cierra y vuelve al resumen (ya existe) |
| Cualquiera dentro | Tab | Pasa al control siguiente, como hoy. **Nuevo:** si el foco pasa a **otro control** fuera del componente, la lista se cierra, así no queda abierta tapando la barra |
| Cualquiera, con Alt, Ctrl o Meta *(rev.)* | flechas, Inicio, Fin | No se capturan (`teclaNavegacion`, §3.4) |

- **Cierre al salir el foco** *(rev.)*: en `focusout`, se cierra solo si `relatedTarget` **no es nulo** y queda fuera del `<details>` (función pura `debeCerrarAlSalirFoco(relatedTarget, contiene)`). Con `relatedTarget` nulo no se cierra: en Safari y en el iPad, tocar la etiqueta de una casilla no le da el foco y lo deja en el cuerpo de la página (`relatedTarget` nulo), y la lista se cerraría a mitad de la elección. El toque o clic fuera ya lo cubre `pointerdown` (`select-multiple.tsx:37-41`), que no cambia.
- Las casillas siguen siendo paradas del tabulador: es el comportamiento del grupo de casillas y no se cambia.
- La navegación usa `siguienteIndice` con `ciclico: false`.
- *Descartado:* convertirlo en un `listbox` con `aria-multiselectable` (se pierde la casilla nativa y el soporte en los lectores es más pobre) o en un menú de `menuitemcheckbox` (más código para un solo uso).

### 3.6 Componente `Ayuda` (M7, el componente) y dónde se usa primero

#### 3.6.1 El componente: `src/components/ui/ayuda.tsx` (nuevo, `"use client"`)

Un botón que, con clic, toque, Enter o Espacio, abre un recuadro con una definición. **Solo texto**: no lleva enlaces ni botones, así que el foco se queda en el botón y no hay que gestionarlo.

```ts
Ayuda({ titulo, children, disparador, etiqueta, id, className }: {
  titulo: string;            // título del recuadro; también arma el nombre accesible del «?»
  children?: ReactNode;      // la definición (texto); puede faltar si basta el título (rótulo completo)
  disparador?: ReactNode;    // si viene, el botón muestra esto (p. ej. el rótulo de la fila) en vez de «?»
  etiqueta?: string;         // nombre accesible del «?»; por defecto «Qué es: {titulo}»
  id?: string;               // (rev.) id del recuadro, para que otro control lo cite en aria-describedby; por defecto, useId
  className?: string;
})
```

| Pieza | Diseño |
|---|---|
| Recuadro | Un `div` con **`popover="auto"`** (API nativa del navegador), colocado en el DOM **justo después del botón**, así el orden de lectura no cambia. Sube a la capa superior y **no lo recorta** el contenedor que desplaza (la matriz, la tabla), que es lo que impide usar un recuadro con `position: absolute`. Contenido: el título en `font-medium` y debajo el texto. `w-max max-w-[min(20rem,calc(100vw-1rem))] rounded-md border border-borde bg-superficie p-3 text-sm text-tinta shadow-lg` |
| `id` y referencia *(rev.)* | El `id` del recuadro es el que llega por `id` o, si no llega, el de `useId`. Solo se usa en atributos (`popovertarget`, `aria-controls` y el `aria-describedby` de quien lo cite). Para leer o mover el recuadro el componente usa una **referencia** (`useRef`), nunca `querySelector` con el `id`: los de `useId` llevan caracteres que en un selector CSS habría que escapar |
| Posición *(rev.)* | Se mide en el evento **`toggle`** (con `newState === "open"`), no en `beforetoggle`: antes de abrirse el recuadro no se muestra y no se sabe su alto ni su ancho, que hacen falta para decidir arriba o abajo y para no salirse por la derecha. `posicionAyuda` (pura) calcula `top` y `left` fijos a partir del rectángulo del botón y del recuadro: debajo y alineado a su izquierda; arriba si abajo no cabe; ajustado para no salirse de la ventana (8 px de margen). El recuadro **nace `invisible`** y se hace visible al quedar colocado, para que no se vea un instante en el centro. Se anula el centrado del navegador con `m-0` e `inset-auto` |
| Abrir y cerrar | El botón lleva `popoverTarget` (abre y cierra con el mismo toque). Cierran también Esc y el toque fuera (nativos de `popover="auto"`, que además cierra cualquier otra `Ayuda` abierta), y desplazar o cambiar el tamaño de la ventana, porque la posición es fija. *(rev.)* El desplazamiento se escucha en `document` con **`capture: true`**: el evento `scroll` no sube, y sin captura desplazar la matriz o la tabla que contiene el botón no llegaría y el recuadro quedaría flotando lejos de su botón. Se escucha solo mientras está abierto |
| Estado accesible | El botón lleva `aria-expanded` sincronizado con el evento `toggle` del recuadro y `aria-controls` con su `id` |
| Botón «?» | `inline-flex h-5 w-5 cursor-help items-center justify-center rounded-full border border-borde text-xs font-semibold text-tinta-suave hover:bg-neutro-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:h-11 tactil:w-11`: las clases del «?» local de hoy más `cursor-help`. `aria-label` = `etiqueta` |
| Botón con `disparador` | `block w-full cursor-help text-left underline decoration-dotted underline-offset-2 tactil:min-h-11` (pregunta 5: subrayado punteado y cursor de ayuda, que es lo que dice «esto se toca»). **Sin `aria-label`**: su nombre es el texto visible (WCAG 2.5.3). *(rev., que conste)* En táctil, `min-h-11` hace que cada fila de la matriz de una fila del Flujo con rótulo tocable mida 44 px en vez de unos 28: la matriz del detalle casi duplica su alto en el celular. Se acepta (objetivo de dedo de M11); si en el hito molesta, se baja a `tactil:min-h-6` (24 px, el mínimo de WCAG 2.5.8) sin tocar nada más |
| Sin la API `popover` | Si el navegador no la tiene, el recuadro se muestra en línea debajo del botón (un estado `abierta` en vez de `popover`). El recuadro nace oculto con `hidden [&:popover-open]:block data-[abierta]:block`: en un navegador viejo el selector `:popover-open` se descarta entero y el recuadro sigue oculto hasta que se abre a mano |
| Ratón | **Solo clic o toque** (pregunta 5: decidido). No se abre al pasar el ratón y **no lleva `title`**. El `title=` que reemplaza se quita, para no tener dos globos |

#### 3.6.2 Primeros usos

1. **Registro de compras, «?» del viaje activo** (`barra-viaje-activo.tsx:56-90`, variante `compacta`). El botón y el párrafo locales se cambian por `<Ayuda id={idAyuda} titulo="Viaje activo">{TEXTO_AYUDA_VIAJE_ACTIVO}</Ayuda>`. *(rev.)* El `idAyuda` es el que ya arma el componente con el `useId` limpio (`:42` y `:58`), y el selector sigue con `aria-describedby={idAyuda}` (`:45`, `:81`), que apunta al recuadro: está en el DOM aunque oculto, y una descripción puede salir de un elemento oculto. Se quita el estado `ayudaAbierta` y la fila `order-last col-span-full` del párrafo. El error del viaje sigue donde está. Abrir la ayuda ya no mueve la rejilla: el recuadro flota. Viajes y embarques sigue con la franja (no cambia).
2. **Rótulos de la matriz de una fila del Flujo** (`compras/tabla-matriz.tsx:108-115`). Cada rótulo con `ayuda` o con `etiquetaCorta` (§3.8) se vuelve el `disparador` de una `Ayuda` con `titulo` = rótulo completo y el texto = `ayuda`. Se quita `title={f.ayuda}` del `th`. Los rótulos sin una ni otra quedan como texto. Así la definición de cada magnitud se lee también con el dedo, que es lo que M5 y M7 pedían para la matriz.

Lo que **no** se cambia en esta tanda: los `title=` de las celdas (avisos de «vencidas ⚠», «sin registrar»…), los de los encabezados de `DataTable` y de Proyección, y los párrafos fijos de las pantallas (M7, resto, §12).

### 3.7 Celular: botón ☰ (M11)

- Se saca a un componente presentacional nuevo, **`BotonMenu`** (`src/components/layout/boton-menu.tsx`), para poder probarlo con `renderToStaticMarkup` sin los ganchos de navegación de `AppShell`.
- Clases: `inline-flex h-11 w-11 items-center justify-center rounded-md border border-borde text-lg text-tinta hover:bg-neutro-suave focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca`. 44 px siempre: el botón solo se ve por debajo de 1024 px (`lg:hidden`) y la cabecera mide 56 px (`h-14`). *(QA)* La cabecera lleva `shrink-0`: dentro de la columna `flex-col` se encogía a 45 px en las páginas largas.
- `aria-label="Abrir menú"`, `aria-expanded={abierto}` y `aria-controls="menu-principal"`. El `<aside>` del menú (`sidebar.tsx`) gana `id="menu-principal"`.
- **Foco.**
  - Al abrir, el foco pasa al primer enlace del menú («Vector Two, inicio»).
  - Al cerrar con Esc o tocando el fondo, vuelve al botón ☰.
  - Al cerrar porque se tocó un enlace, no se mueve: lo lleva la navegación.
  - `onCerrar` de `Sidebar` (y de su hijo, que lo recibe en `sidebar.tsx:86`) pasa a ser `(devolverFoco: boolean) => void`, y `AppShell` guarda una referencia al botón.
  - *(rev.)* **Siempre con funciones explícitas**: `onClick={() => onCerrar(true)}` en el fondo (`:50`), `onCerrar(true)` en Esc (`:38`) y `onClick={() => onCerrar(false)}` en los enlaces (`:189`). Hoy se pasa como manejador directo (`onClick={onCerrar}`); si siguiera así, el evento del clic llegaría como `devolverFoco` y, como un objeto es verdadero, el enlace devolvería el foco al ☰ en vez de dejarlo a la navegación. R-9 lo comprueba en el código.
- *(rev.)* **El resto de la página queda inerte mientras el menú está abierto.** La columna de contenido de `AppShell` (el `div` con la cabecera y el `<main>`) lleva `inert` mientras `menuAbierto`: el tabulador no se escapa detrás del menú y el lector no lee la página tapada. El fondo «Cerrar menú» y el `<aside>` son hermanos de esa columna, así que siguen activos. Al cerrar, primero se quita `inert` y después se enfoca el ☰ (en un efecto tras el render con el menú cerrado: un elemento inerte no recibe el foco). Si la ventana se ensancha a 1024 px o más con el menú abierto, el menú se cierra (escucha de `matchMedia("(min-width: 1024px)")`), para que el contenido no quede inerte en el escritorio.

### 3.8 Celular: columna fija de 120 px en la matriz de Compras (M11, con M5)

- `tabla-matriz.tsx:91` y `:111`: `w-44 min-w-44 max-w-52` pasa a **`w-30 min-w-30 max-w-30`** por debajo de 768 px. Desde 768 px queda igual (`md:w-64 md:min-w-64 md:max-w-72`). En un celular de 390 px (358 px de tabla, descontado el margen de la página) los meses pasan de 182 a 238 px visibles.
- Relleno horizontal de esa columna: **`px-2` por debajo de 768 px** y `md:px-3` desde ahí (pregunta 8: sí, con `px-2`), en el encabezado y en cada fila. Deja 104 px de texto en vez de 96.
- Debajo de «Magnitud», la aclaración «en unidades, salvo el IMI (meses)» se muestra como «u · IMI en meses» por debajo de 768 px.
- **Rótulos cortos.** `FilaMatriz` (`matriz.ts`) suma `etiquetaCorta?: string`.
  - El `th` pinta `<span class="md:hidden">{corta}</span><span class="hidden md:inline">{etiqueta}</span>` dentro del disparador de la `Ayuda` (§3.6.2). El rótulo completo y su definición se leen con un toque.
  - Regla: toda fila cuyo rótulo pase de 20 caracteres lleva corta, de 20 caracteres como máximo **sin contar el nombre de la marca**. Puede partirse en dos renglones (`leading-snug`, `break-words`).

| Clave (en `filasMatrizDetalle` y `filasMatrizTotales`) | Rótulo de hoy | Corto |
|---|---|---|
| `senal` | «Señal (IMI fuera de 2–4)» | «Señal» |
| `demanda` | «Venta real / demanda proyectada» | «Venta / demanda» |
| `barrer-<marca>` | «de la cual al barrer (ALFA 12 %)» | «al barrer ALFA» |
| `ingreso_inferido` | «Ingresos (inventario, meses cerrados)» | «Ingresos» |
| `recepciones` | «recepciones registradas» | «recepciones» |
| `entregas` | «Entregas programadas (compras confirmadas)» | «Entregas» |
| `posibles` | «Llegadas posibles (sin OC) · no suman al stock ni al IMI» | «Posibles (sin OC)» |
| `reposicion` | «Reposición directa esperada (…)» | «Reposición directa» |
| `stock` | «Stock fin de mes (cadena)» | «Stock fin de mes» |
| `vpm` | «Venta promedio mensual (12 meses siguientes)» | «Venta prom. 12 m» |
| `vpm_real` | «Venta promedio real (últimos 12 meses)» | «Venta prom. real» |
| `imi` | «IMI sin compras sugeridas (meses)» / «IMI en meses (sin las filas sin curva)» | «IMI (meses)» |
| `saldo` | «Saldo por comprar (debe llegar)» / «… (suma de las filas)» | «Saldo por comprar» |
| `exceso` | «Exceso (sobre 4 meses)» / «… (suma de las partes …)» | «Exceso» |

| Clave (subflujo y resto) | Rótulo de hoy | Corto |
|---|---|---|
| `demanda` | «demanda ALFA (35 %)» / «demanda del resto» | «demanda ALFA» / «demanda resto» |
| `reposicion` | «reposición directa esperada (40 %)» | «reposición directa» |
| `entregas` | «entregas de ALFA (compras)» | «entregas ALFA» |
| `stock` | «stock ALFA» / «stock del resto» | (no hace falta) / «stock resto» |
| `imi` | «IMI ALFA (rango 2–4)» / «IMI del resto (rango 2–4)» | «IMI ALFA» / «IMI resto» |
| `saldo` | «saldo ALFA (debe llegar)» / «saldo del resto (debe llegar)» | «saldo ALFA» / «saldo resto» |

- Lo que se pierde en el rótulo corto (rangos, porcentajes, «no suman al stock…») está en el recuadro, porque su título es el rótulo completo.
- No cambia ninguna cifra ni ninguna fila: solo el texto en pantallas angostas.
- La columna fija de la Matriz de Proyección (§3.2.1) **no** baja a 120 px: Proyección no es una pantalla de celular (§12).

### 3.9 Celular: tarjetas del Registro de compras (M11, cambio de fondo 10)

**Cómo se muestra.** `ListaCompras` pinta la tabla de hoy dentro de `<div className="hidden md:block">` y, para menos de 768 px, una lista de tarjetas `<ul className="space-y-2 md:hidden" aria-label="Compras">`. Es el mismo patrón de Proveedores y Llegadas (decisión 448). La vista oculta no está en el árbol de accesibilidad (`display: none`).

- **«Cargando…» y el estado vacío se pintan una sola vez**, fuera de las dos vistas. El contenido de `vacio` puede traer botones («Ver todas», «Quitar filtros») y no debe duplicarse.
- Las tarjetas reciben la misma lista recortada por «Mostrar más», así que el botón y su conteo no cambian.

**Cada tarjeta** (`TarjetaCompra`, en `lista-compras.tsx`), de arriba abajo. Datos en 12 px como mínimo y rótulos en 11 px (B1):

1. **Número de compra** como enlace al detalle, toda la línea como objetivo (`flex min-h-11 items-center`), y a la derecha la OC (`textoOc`) y la referencia, si hay.
2. Proveedor.
3. Estado: el mismo bloque de la columna Estado (rótulo de etapa, «Sin aprobación», días en la etapa y estado del correo a SA), sacado a un componente común `EstadoCompra` para no duplicarlo.
4. Próximo hito: el `ProximoHito` de hoy.
5. Cifras en una rejilla de tres: Unidades · Recibidas · Costo, con su rótulo encima.
6. Una línea suave: **fecha de la compra y número de líneas** *(rev.: las dos columnas son ordenables, `lista-compras.tsx:127` y `:143`, y si la tarjeta no las mostrara, ordenar por ellas no se vería)*, viaje (código, enlace), entregas (`textoEntregas`) y origen; debajo, los embarques como insignias enlazadas, si hay.
7. Avisos: las mismas insignias de la columna Avisos, si hay.
8. Con «Más columnas»: el último cambio y quién creó la compra.

**Orden en el celular.** Sin encabezados no hay dónde tocar para ordenar. Encima de las tarjetas (`md:hidden`), si hay `onOrdenar`:

- un `Select` «Ordenar por» con las columnas ordenables, en el orden de la tabla (las de «Más columnas» solo si se ven). Sale de una función pura `opcionesOrden(columnas)` que lee las mismas definiciones de columna que la tabla, así las claves no se pueden desalinear. Sin orden elegido, muestra «Orden de la lista» (deshabilitada).
  - Elegir una columna llama a `onOrdenar(clave)`, que hoy ordena ascendente (`siguienteOrdenCompras`).
- Un `Button` secundario «▲ Ascendente» o «▼ Descendente», con `aria-label` «Ascendente: invertir el orden» o «Descendente: invertir el orden» (el nombre accesible empieza por el texto visible, WCAG 2.5.3; ajustado al juntar T8), que llama a `onOrdenar(clave actual)` (invierte el sentido). Deshabilitado sin orden.

**Totales en el celular.** Si llega `totales` (§3.3), una línea encima de las tarjetas: «71 compras · 12 400 u · 3 100 recibidas · USD 12 300 · PEN 4 500», con «de ellas 5 en borrador», «sin 3 canceladas» y «2 sin costo» si corresponde *(rev.)*.

**Las dos vistas en el HTML** *(rev.)*. Como la tabla y las tarjetas están las dos en el marcado, cada número de compra, cada enlace y cada cifra aparece **dos veces** en el HTML que leen las pruebas. Toda prueba que cuente apariciones (enlaces al detalle, números, insignias) se ajusta a contar dentro de una de las dos vistas o a esperar el doble; QA las busca en T9 (R-11).

**Fuera:** el detalle de una compra y «Nueva compra» en el celular siguen como están (§12).

### 3.10 A4, lo que falta: queda fuera

El informe proponía dar color solo a «las celdas que crucen un umbral (p. ej. el primer mes en quiebre, o el saldo más alto)». No entra en esta tanda (decisión 449), por tres razones:

1. **Lo principal ya se ve.** Desde la `0.26.2` la franja de «Señal» marca mes a mes dónde empieza la falta y dónde el quiebre (con trama), con una sola leyenda. Pintar además la cifra de saldo de ese mes repite la misma señal en otro renglón.
2. **Elegir el umbral es una regla de lectura, y es de Javier.** «El saldo más alto» existe siempre, también en una fila sana, así que pintaría una celda en todas las filas y el color volvería a no señalar. «Primer quiebre», «saldo sobre X % de la venta» o «más de N meses» son criterios distintos. Ninguno está definido, y el informe no vio datos reales (§6 del informe).
3. **El código es chico, pero no es neutro.** Marcar una celda en `matriz.ts` son pocas líneas. Elegir cuál se marca es decidir qué es urgente para el comprador, y eso no se resuelve con un valor por defecto del arquitecto.

Pregunta 7: **no en esta tanda** (decidido). Queda anotado un candidato para un parche aparte, con su prueba y sin tocar el cálculo del flujo: **resaltar el primer mes con «Stock fin de mes» menor que cero**. Es un umbral que no depende de una opinión (el stock no puede ser negativo: ahí falta mercadería), aparece solo en las filas con problema y cae en una sola celda. Javier lo confirma antes de abrir ese parche.

## 4. Accesibilidad (resumen)

| Punto | Criterio |
|---|---|
| Regiones que desplazan | `role="region"`, nombre distinto del de la tabla y `tabIndex={0}` (WCAG 2.1.1), con contorno visible al recibir el foco (2.4.7) *(rev.)* |
| Foco bajo encabezados, pies o columnas fijos | `scroll-padding` arriba, abajo y *(rev.)* a la izquierda del alto o ancho fijo en cada contenedor (2.4.11) |
| Encabezados de fila | La primera columna de la Matriz, de Por línea y de sus pies pasa a `<th scope="row">`: el lector anuncia el nombre de la fila con cada cifra |
| Pestañas | Una parada del tabulador, flechas, Inicio y Fin (sin capturar Alt, Ctrl ni Meta); `aria-controls` y `role="tabpanel"` con `aria-labelledby` (patrón WAI-ARIA Tabs, activación manual); toda barra con nombre |
| Selección múltiple | Casillas nativas, flechas como atajo, Esc vuelve al resumen, «Limpiar selección» devuelve el foco al resumen y se cierra cuando el foco pasa a otro control |
| Ayuda | Botón con `aria-expanded` y `aria-controls`; el «?» con `aria-label` «Qué es: …»; con rótulo visible, el nombre es el rótulo (2.5.3); el recuadro va en el DOM justo tras el botón; Esc lo cierra; 44 px en táctil; solo clic o toque |
| Botón ☰ | 44 px, `aria-expanded`, `aria-controls`, foco al menú al abrir y de vuelta al cerrar con Esc o con el fondo; *(rev.)* la página detrás, inerte mientras el menú está abierto |
| Tarjetas | Lista con nombre «Compras»; el número de compra es el enlace y el primer elemento de cada tarjeta; nada se comunica solo con color (los estados van en texto, como en la tabla) |
| Contraste | Solo tokens del tema, ya en AA (360) |

## 5. Qué ve cada rol

Nadie gana ni pierde acceso a datos ni a acciones.

- **Planner, admin y gerente de compras:** Proyección con encabezado, primera columna y totales fijos; pestañas con flechas en toda la app.
- **Comprador:** el ☰ a 44 px, la matriz de una fila del Flujo con 120 px de rótulo y definiciones con un toque, y el Registro en tarjetas en el celular. El Registro y los Totales por grupo con su fila de totales.
- El costo del pie del Registro ya lo ve cada rol en cada fila.

## 6. Pruebas (R-*)

vitest en node, sin DOM: `renderToStaticMarkup` y funciones puras, como `tests/ui.kit-ux.test.ts`. **No se añaden dependencias.** *(rev.)* **Un archivo por tarea**, para que las tareas que van en paralelo no editen el mismo archivo de pruebas: `tests/ux5.teclado-tabs.test.ts` (R-1, R-2 y R-3, T1 y T2), `tests/ux5.ayuda.test.ts` (R-4 y R-11 del viaje activo, T3), `tests/ux5.tabla-fija.test.ts` (R-5 y R-6, T4), `tests/ux5.proyeccion.test.ts` (R-7, T5), `tests/ux5.matriz-compras.test.ts` (R-8, T6), `tests/ux5.menu.test.ts` (R-9, T7) y `tests/ux5.tarjetas.test.ts` (R-10, T8).

**Regla común** *(rev.)*: una función de ayuda de las pruebas, `sombrasPorCelda(html)`, recorre cada atributo `class` de `th` y `td` y falla si alguno trae más de una clase `shadow-`. La usan R-5 y R-7.

1. **R-1 Teclado puro.**
   - `teclaNavegacion`: → ← ↓ ↑ Inicio y Fin se normalizan; *(rev.)* con `altKey`, `ctrlKey` o `metaKey` devuelve `null`; otra tecla, `null`.
   - `siguienteIndice(total, actual, tecla, { deshabilitados, ciclico })`: → y ← cíclicos (de la última a la primera y al revés); ↓ y ↑ sin vuelta con `ciclico: false` (en el borde devuelve el mismo índice); Inicio y Fin; salta deshabilitados; todas deshabilitadas → `null`.
   - `indiceConParada(items, activa)`: la activa habilitada; si está deshabilitada o no existe, la primera habilitada.
2. **R-2 `Tabs` y `TabPanel`.**
   - Render: la activa con `tabindex="0"` y `aria-selected="true"`, las demás con `tabindex="-1"`; con `idBase`, ids `idBase-tab-<id>` y `aria-controls` solo en la activa; sin `idBase`, ningún `aria-controls`; `etiqueta` como `aria-label` del `tablist`.
   - `TabPanel`: `role="tabpanel"`, `id` `idBase-panel` y `aria-labelledby` la pestaña activa; sin `tabindex`.
   - Estática: cada archivo de `src/` que importa `Tabs` le pasa `idBase` **y `etiqueta`** *(rev.)* y pinta `TabPanel` con el mismo `idBase`, salvo las excepciones de `idBase` listadas con su motivo (la `etiqueta` no tiene excepciones). Tras T2, `etiqueta` es obligatoria en el tipo (prueba de tipos con `// @ts-expect-error`).
   - *(rev.)* Proyección: con `pestana=ia` y «Propuesta IA» oculta, la activa que reciben `Tabs` y `TabPanel` es la normalizada (`pestanaVisibleDe`), y el `aria-labelledby` del panel apunta a un `id` que existe en el HTML.
3. **R-3 `SelectMultiple`.** Render: siguen el `<details>`, el `<summary>` con `aria-labelledby` y las casillas nativas dentro del `role="group"`. Función pura de la tecla (`accionTeclaSelect`): ↓ y ↑ desde el resumen abren y dan la primera o la última opción; dentro, sin vuelta; Inicio y Fin; Esc cierra y da «resumen»; con «Limpiar selección» presente, cuenta como la última opción; con un modificador, ninguna acción. *(rev.)* `debeCerrarAlSalirFoco`: `relatedTarget` nulo → no cierra; dentro → no cierra; fuera y no nulo → cierra. «Limpiar selección» da «resumen» como destino del foco.
4. **R-4 `Ayuda`.**
   - Render del «?»: botón con `aria-label` «Qué es: Viaje activo», `aria-expanded="false"`, `aria-controls` igual al `id` del recuadro y `popovertarget` igual a ese `id`; recuadro con `popover="auto"`, la clase que lo oculta, la de `invisible`, el título y el texto, inmediatamente después del botón; `cursor-help` en el botón; **ningún `title`** en el HTML del componente.
   - *(rev.)* Con `id="x"`, el recuadro lleva `id="x"` y el botón `aria-controls="x"` y `popovertarget="x"`.
   - Con `disparador`: el botón muestra el rótulo, **sin** `aria-label`, con `underline decoration-dotted cursor-help`.
   - Estática: sin `dangerouslySetInnerHTML` ni `querySelector` en el archivo; el listener de `scroll` con `capture: true`; la posición se calcula en `toggle`.
   - `posicionAyuda`: abajo y alineado; arriba si abajo no cabe; ajustado al borde izquierdo y al derecho; recuadro más ancho que la ventana → `left` = 8.
5. **R-5 `DataTable`.**
   - Sin `encabezadoFijo` ni `pie`, el HTML es el de hoy (el contenedor sigue con `overflow-x-auto`, sin `role` ni `tabindex`).
   - Con `encabezadoFijo`: contenedor con `role="region"`, `aria-label` «{etiqueta} (desplazable)» distinto del `aria-label` de la tabla, `tabindex="0"`, `md:max-h-`, `focus-visible:outline-2` y `md:scroll-pt-12`; **sin `@container`**; `<thead>` con `md:sticky md:top-0`; cada `th` con `bg-neutro-suave`.
   - *(rev.)* Con una columna `fija`: el contenedor lleva `scroll-pl-52`; el `th` fijo lleva `CLASE_ESQUINA_ENCABEZADO` y no `LINEA_BAJO_ENCABEZADO`; el contenido de la columna fija va en un `div` con `max-w-44` en encabezado, cuerpo y pie.
   - Con `pie`: `<tfoot>` con una fila; primera celda `<th scope="row">` (con «Total» si la columna no trae `pie`); la de una columna `fija` lleva `CLASE_ESQUINA_PIE`; con `encabezadoFijo`, el `<tfoot>` lleva `md:sticky md:bottom-0` y el contenedor `md:scroll-pb-12` *(QA: `md:scroll-pb-20`)*.
   - `sombrasPorCelda` en verde con `encabezadoFijo`, `pie` y columna fija juntos.
   - Sin `<tfoot>` mientras `cargando` o sin filas.
   - Tipos: `encabezadoFijo` sin `etiqueta` no compila (prueba de tipos con `// @ts-expect-error`).
6. **R-6 Totales puros.**
   - `totalDeGrupos`: con grupos de prueba, cada suma es la suma de los grupos, y es igual a la suma de las filas de la lista de partida en los tres niveles. Cuenta todos los grupos aunque se pinten menos.
   - `totalesCompras`: deja fuera las `cancelada` de unidades, recibidas y costo y las cuenta aparte; *(rev.)* una compra cancelada con recepciones (estado `recibida`, `saldo_cerrado`) **sí** suma sus recibidas; los borradores suman y se cuentan en `enBorrador`; una compra con `totales.costo` nulo no cambia el costo y se cuenta en `sinCosto`; suma el costo por moneda sin mezclar USD y PEN; con la lista vacía, todo en cero y `costo` vacío.
   - Render del pie de Totales por grupo con el IMI «—» y su texto para el lector, y del pie del Registro con «de ellas N en borrador», «sin N canceladas» y «N sin costo» solo si hay.
7. **R-7 Proyección.**
   - Matriz (`TablaMatriz` de Proyección, con datos de prueba): contenedor con las clases, `scroll-pl-80` y la región «Matriz de la proyección (desplazable)»; la fila Compañía **dentro del `<thead>`** con su nombre en `th scope="row"`; las filas de género, mundo, línea y *(rev.)* agrupación de marca en el `<tbody>` con su nombre en `th scope="row"` fijo, el `div` interior con `max-w-80` y el fondo opaco de su nivel (`fondoNivel`, que cubre los cinco niveles); ninguna celda fija con fondo `/60`; `sombrasPorCelda` en verde.
   - *(rev.)* Matriz con filtros que no dejan líneas: el `<tbody>` muestra «Ninguna línea coincide con los filtros.» y la fila Compañía sigue en el `<thead>`; con `nodos: []`, el mensaje y sin tercer renglón en el encabezado.
   - Por línea (`TablaFilas`): encabezado y pie fijos; contenedor con `@container`, `md:scroll-pb-32` *(QA: `md:scroll-pt-16 md:scroll-pb-36`; la Matriz, `md:scroll-pt-44`)* y `scroll-pl-72`; pie con `bg-neutro-suave` sin `/60`; primera columna en `th scope="row"` fija con `w-72 min-w-72` y su `div` con `max-w-72`, con `bg-marca-suave` en la fila seleccionada; las filas a todo el ancho con su `div` `sticky left-0`; la primera celda del primer renglón del pie con `CLASE_ESQUINA_PIE_GRUESA`; `sombrasPorCelda` en verde.
   - Siguen en verde `tests/proyeccion.render.test.ts`, `tests/proyeccion.crecimientos-render.test.ts` y `tests/proyeccion.ia-columnas.test.ts`, ajustadas solo donde cambia el marcado a propósito (`td` → `th scope="row"`, la fila Compañía en el encabezado).
8. **R-8 Matriz de Compras en el celular.**
   - `TablaMatriz` de Compras: la columna fija con `w-30 min-w-30 max-w-30`, `md:w-64` y *(rev.)* `px-2 md:px-3`.
   - Con un detalle de prueba (subflujo y resto incluidos): toda fila con rótulo de más de 20 caracteres trae `etiquetaCorta` de 20 o menos sin contar la marca; ninguna corta es igual a la completa cuando la completa pasa de 20.
   - Render: una fila con `ayuda` pinta la `Ayuda` con el rótulo completo como título, la corta en `md:hidden` y la completa en `hidden md:inline`, y su `th` ya no lleva `title`; una fila sin `ayuda` ni corta queda como texto.
   - No cambia ninguna celda: las `celdas` de `filasMatrizDetalle`, `filasMatrizSubflujo`, `filasMatrizResto` y `filasMatrizTotales` son iguales antes y después (comparación con los datos fijos de las pruebas de hoy).
9. **R-9 Botón ☰.** `BotonMenu`: `h-11 w-11`, `aria-label="Abrir menú"`, `aria-expanded` según `abierto` y `aria-controls="menu-principal"`. Estática: el `<aside>` de `sidebar.tsx` lleva `id="menu-principal"`; Esc y el fondo llaman a `onCerrar(true)` y el enlace a `onCerrar(false)`; *(rev.)* **no queda ningún `onClick={onCerrar}`** en `sidebar.tsx`; `app-shell.tsx` pone `inert` en la columna de contenido según `menuAbierto` y cierra el menú al pasar a 1024 px.
10. **R-10 Tarjetas del Registro.**
    - Render de `ListaCompras` con tres compras de prueba: la tabla dentro de `hidden md:block`; un `<ul aria-label="Compras">` con `md:hidden` y un `<li>` por compra, cada uno con el enlace al detalle como primer elemento, el rótulo de la etapa en texto, unidades, recibidas, costo y *(rev.)* fecha y número de líneas.
    - «Cargando…» y el vacío aparecen **una sola vez** en el HTML.
    - `opcionesOrden` devuelve las mismas claves ordenables de la tabla, en su orden, con «Último cambio» solo con «Más columnas».
    - El selector y «Invertir el orden» solo con `onOrdenar`; «Invertir» deshabilitado sin orden.
    - Con `totales`, la línea de totales encima de las tarjetas, con «sin costo» solo si hay.
11. **R-11 Primeros usos de `Ayuda` y nada roto.**
    - `BarraViajeActiva compacta` usa `Ayuda` con el `id` del componente (estática: ya no tiene `ayudaAbierta` ni su propio botón «?»), el selector conserva `aria-describedby` hacia el recuadro y Viajes y embarques sigue con la franja.
    - Siguen en verde, ajustadas solo donde esta ficha cambia el marcado a propósito: `tests/ui.kit-ux.test.ts`, `tests/ux.tanda1.test.ts`, `tests/ux3.barra-filtros.test.ts`, `tests/ux3.registro.test.ts`, `tests/compras.pantalla.render.test.ts`, `tests/compras.lista.orden-filtro.test.ts`, `tests/compras.pantalla.oc-linea-tiempo.test.ts`, `tests/compras.correo-sa.pantalla.test.ts` y *(rev.)* `tests/compras.pantalla.estatico.test.ts`, `tests/agrupadores.integracion.test.ts`, `tests/agrupadores.integracion.api.test.ts`, `tests/agrupadores.tarjetas.pantalla.test.ts`, `tests/direccion.render.test.ts`, `tests/mesa.render.test.ts`, `tests/mesa.escritura.render.test.ts`, `tests/mesa.importar.pantalla.test.ts` y `tests/precios-objetivo.pantalla.render.test.ts` (leen el marcado de `Tabs`, de `DataTable` o del Registro).
    - *(rev.)* Las pruebas que cuentan apariciones en el HTML del Registro (enlaces, números, insignias) se ajustan a las dos vistas (§3.9).
    - *(QA)* Las de `tests/agrupadores.integracion.test.ts`, `tests/agrupadores.integracion.api.test.ts` y `tests/compras.correo-sa.pantalla.test.ts` que leían la lista entera comprueban cada vista por separado con `vistaTabla` y `vistaTarjetas` (`tests/registro.soporte.ts`).
12. *(QA)* **R-12 `useContenedorFijo`** (`tests/ux5.contenedor-fijo.test.ts`). Funciones puras: `paddingContenedorFijo` (los casos medidos por QA, por debajo de 768 px arriba y abajo en `""`, medidas raras en `0px`), `modoDesplazamientoFoco` (cuerpo, contenedor, clic con el ratón, columna fija, encabezado y pie, esquina) y `desplazamientoEje` (sin moverse, tapado arriba, abajo, a la izquierda y más grande que la vista). `ContenedorFijo` se pinta en el servidor sin `window`; `DataTable` sigue sin `"use client"`; la Matriz y Por línea ponen `ref` y `onFocus` del hook; la cabecera del celular lleva `shrink-0`.
    - QA busca con `grep` cualquier otra prueba que lea el marcado de `Tabs`, `DataTable`, `ListaCompras`, `TablaMatriz` o el botón del menú.

## 7. Seguridad

- **No toca datos.** Ninguna ruta, ningún guard, ninguna consulta, ningún campo de la API, ninguna migración. Los totales nuevos se calculan en el navegador sobre filas que la pantalla ya recibió y ya muestra.
- **Sin HTML inyectado.** `Ayuda` recibe nodos de React con textos del código, nunca `dangerouslySetInnerHTML` (R-4).
- **Política de contenido.** Ningún manejador dentro del HTML: los eventos los pone React, así que es compatible con `script-src-attr 'none'` (S-04, `0.28.2`). `popover` y `popovertarget` son atributos, no scripts. QA mira la consola de la CSP en el recorrido.
- **Por qué no pasa por `seguridad`:** la regla de esta ficha es lanzarlo si se toca algo de datos, y no se toca nada. Si durante la construcción alguna tarea necesitara un dato nuevo de la API, se para y se lanza `seguridad` (sonnet) sobre ese cambio.

## 8. Compatibilidad

- **UX 3:** la barra de filtros, «Más filtros», las etiquetas y la medida de 768 px del Registro no cambian. La ayuda del viaje activo pasa a flotar: deja de empujar la rejilla al abrirse. La primera compra sigue a la misma altura porque el encabezado fijo no suma alto.
- **08i y 08h:** el Registro conserva sus columnas, su orden y su «Mostrar más»; las tarjetas muestran los mismos rótulos de etapa y del correo a SA.
- **Viajes y embarques:** sin cambios (la franja del viaje activo sigue igual).
- **Las demás tablas con `DataTable`:** sin cambios mientras no pidan `encabezadoFijo` o `pie`.
- **Navegadores:** `sticky` en `<thead>` y `<tfoot>`, `popover` y las unidades `cqw` están en Chrome, Edge, Firefox y Safari actuales. *(rev.)* **No comprobado** y por eso pasos explícitos del hito (§14): que el `scroll-padding` se respete al tabular (Chrome y Safari), `sticky` en `<thead>` y `<tfoot>` en WebKit, `container-type` junto con `sticky` y el apilamiento de las celdas fijas. QA lo prueba en Chromium y, si el entorno lo permite, en WebKit; si no, en el iPhone o el iPad de Javier.
- **iPad** *(rev., pregunta 2)*: desde 768 px, Matriz, Por línea y las tablas de Compras con encabezado fijo desplazan **por dentro**. En un iPad, el dedo que empieza sobre la tabla mueve la tabla y no la página hasta que la tabla llega a su borde; para mover la página hay que tocar fuera de la tabla. Con el alto casi de pantalla completa queda margen arriba y abajo, y no se pone `overscroll-contain` para que el desplazamiento pase a la página al llegar al final. Es paso del hito.

### 8.1 07k E2: secuencia y contrato *(rev.)*

**Secuencia (decisión 450).** UX 5 se construye y se publica como `0.30.1 · UX 5` **antes** que la E2a de 07k. La E2a parte de este marcado y adopta el kit ya hecho; no rebasa sobre él.

**Archivos que toca UX 5 y que también tocará E2:**

| Archivo | Qué hace UX 5 | Qué suma E2 |
|---|---|---|
| `src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx` | T2: `idBase`, `etiqueta` y un `TabPanel` alrededor de todo lo que sigue a la barra (`:424-493`) | Historial (si es pestaña o sección nueva) y lo que haga falta para Comparar |
| `src/app/(app)/planificacion/seguimiento/seguimiento-panel.tsx` | T2: `idBase`, `etiqueta` y `TabPanel` en la barra Grupos · Líneas (`:359`) | La columna «Plan vivo», dentro de ese panel |
| `src/app/(app)/planificacion/proyeccion/tabla-filas.tsx` | T5: `th scope="row"` fija con `w-72`, encabezado y pie fijos | El chip «Cambió desde…» en la primera celda |
| `src/app/(app)/planificacion/proyeccion/matriz-tab.tsx` | T5: Matriz fija, Compañía en el encabezado | Nada previsto; si suma sellos, en la `th` fija |
| `src/app/(app)/planificacion/proyeccion/detalle-fila.tsx` | **No lo toca** | La sección Historial con Deshacer: usa `Ayuda`, y `Tabs` con `idBase` si lleva pestañas |
| `src/components/ui/data-table.tsx`, `tabs.tsx`, `ayuda.tsx`, `tabla-fija.ts` | Los crea o los amplía (T1, T3, T4) | Los usa tal cual; si necesita algo más, lo pide como cambio del kit |

**Contrato para E2** (lo que la E2a debe cumplir al adoptar el kit):

1. **Chip «Cambió desde…» en Por línea.** Va **dentro de la `th` fija** de la primera columna, dentro del `div` con `max-w-72`, como un elemento más del `flex-wrap` (no en una columna nueva ni en una celda aparte). Su antes y después se lee con **`Ayuda`** (el chip es el `disparador`, o lleva un «?» al lado): **clic o toque, no al pasar el ratón ni con `title`**. Esto reemplaza el «antes y después al pasar el cursor» que dice hoy `07k-proyeccion-continua.md` §4 (línea 434); el `arquitecto` de E2 ajusta esa línea al especificar la E2a.
2. **Pestañas nuevas** (Historial, Comparar u otras): pasan **`idBase` y `etiqueta`** a `Tabs` y envuelven su contenido en `TabPanel`. La prueba estática de R-2 recorre todo `src/` y falla con una barra sin `idBase` que no esté en la lista de excepciones.
3. **Tablas grandes** (Comparar fotos, Historial): `DataTable` con `encabezadoFijo` y, si suman, `pie`; si son a mano, las clases de `tabla-fija.ts` con una sola clase `shadow-` por celda y su `scroll-padding`.
4. **Definiciones** de cifras nuevas: `Ayuda`, no `title=`.

## 9. Plan de construcción por tareas

Sin `datos` ni `backend`: no hay migración ni API. Sin `seguridad` (§7). La revisión del `arquitecto-revisor` (opus) ya se hizo y está incorporada (marcas *(rev.)*).

**Un solo bloque y una publicación, `0.30.1 · UX 5`, antes de la E2a de 07k** (decisión 450, §8.1). Cada tarea trae su propio archivo de pruebas (§6), así las que van en paralelo no se pisan.

| Tarea | Agente | Qué entra | Archivos que toca | Prueba | Depende de |
|---|---|---|---|---|---|
| **T1** | `frontend` | `teclaNavegacion`, `siguienteIndice`, `indiceConParada`. `Tabs` con `"use client"`, flechas sin modificadores, parada única, `idBase`, `etiqueta` (todavía opcional) y `TabPanel`. `SelectMultiple` con flechas, `debeCerrarAlSalirFoco`, foco al resumen tras «Limpiar selección» (`accionTeclaSelect`) | `src/components/ui/teclado.ts` (nuevo), `src/components/ui/tabs.tsx`, `src/components/ui/select-multiple.tsx`, `tests/ux5.teclado-tabs.test.ts` (nuevo) | R-1, R-2 (render), R-3 | — |
| **T2** | `frontend` | Adopción de `idBase`, `etiqueta` y `TabPanel` en las 19 pantallas de §3.4 (Venta y stock y Seguimiento como dice §3.4), con las excepciones anotadas; al final, `etiqueta` obligatoria en el tipo | Las 19 pantallas de §3.4 (entre ellas `proyeccion-panel.tsx`, `seguimiento-panel.tsx`, `venta-stock-panel.tsx`, `flujo-panel.tsx`, `agrupadores-panel.tsx`), `tabs.tsx` (solo el tipo), `tests/ux5.teclado-tabs.test.ts`, y si su marcado lo pide `tests/agrupadores.integracion*.test.ts` y `tests/compras.correo-sa.pantalla.test.ts` | R-2 (estática y Proyección) | T1 |
| **T3** | `frontend` | `Ayuda` con `id`, referencia, posición en `toggle`, `invisible` hasta colocarse, cierre al desplazar con captura y su modo sin `popover`. Primer uso: el viaje activo compacto | `src/components/ui/ayuda.tsx` (nuevo), `src/components/compras/agrupadores/barra-viaje-activo.tsx`, `tests/ux5.ayuda.test.ts` (nuevo); si hace falta, `tests/ux3.barra-filtros.test.ts` | R-4, R-11 (viaje activo) | — |
| **T4** | `frontend` | `tabla-fija.ts` con las constantes combinadas. `DataTable` con `encabezadoFijo` (tipo discriminado, `scroll-pl-52` y `div` de `max-w-44` en la fija) y `Columna.pie`. `totalDeGrupos` y `totalesCompras` (con `enBorrador` y `sinCosto`). Usos de §3.3: lista del Flujo, Totales por grupo (con pie) y la tabla del Registro (con pie, prop `totales` desde `registro-panel.tsx`) | `src/components/ui/tabla-fija.ts` (nuevo), `src/components/ui/data-table.tsx`, `src/components/compras/vista-flujo.ts`, `src/components/compras/vista-compras.ts`, `src/components/compras/lista-filas.tsx`, `src/components/compras/totales-grupo.tsx`, `src/components/compras/lista-compras.tsx` (solo la tabla), `src/app/(app)/compras/registro/registro-panel.tsx`, `tests/ux5.tabla-fija.test.ts` (nuevo) y los de Compras que lean la tabla del Registro | R-5, R-6 | — |
| **T5** | `frontend` | Proyección: Matriz (§3.2.1: `fondoNivel` de cinco niveles, `cuerpo` sin Compañía, Compañía en el encabezado, `max-w-80`) y Por línea (§3.2.2: `@container`, `w-72`, pie con esquina gruesa) con las clases de T4. Ajuste de las pruebas de render de Proyección | `src/app/(app)/planificacion/proyeccion/matriz-tab.tsx`, `src/app/(app)/planificacion/proyeccion/tabla-filas.tsx`, `tests/ux5.proyeccion.test.ts` (nuevo), `tests/proyeccion.render.test.ts`, `tests/proyeccion.crecimientos-render.test.ts`, `tests/proyeccion.ia-columnas.test.ts` | R-7 | T4 |
| **T6** | `frontend` | Matriz de Compras: `etiquetaCorta` en los constructores, columna de 120 px con `px-2 md:px-3`, aclaración corta de «Magnitud» y rótulos con `Ayuda` | `src/components/compras/matriz.ts`, `src/components/compras/tabla-matriz.tsx`, `tests/ux5.matriz-compras.test.ts` (nuevo) | R-8 | T3 |
| **T7** | `frontend` | `BotonMenu`, `id="menu-principal"`, `onCerrar(devolverFoco)` con funciones explícitas, foco al abrir y al cerrar, `inert` en el contenido y cierre al pasar a 1024 px | `src/components/layout/boton-menu.tsx` (nuevo), `src/components/layout/app-shell.tsx`, `src/components/layout/sidebar.tsx`, `tests/ux5.menu.test.ts` (nuevo) | R-9 | — |
| **T8** | `frontend` | Tarjetas del Registro (§3.9): `TarjetaCompra` con fecha y líneas, `EstadoCompra` común, `opcionesOrden`, selector e «Invertir el orden», línea de totales con borradores y sin costo, cargando y vacío una sola vez; ajuste de las pruebas que cuentan apariciones | `src/components/compras/lista-compras.tsx`, `src/components/compras/vista-compras.ts` (si `opcionesOrden` va ahí), `tests/ux5.tarjetas.test.ts` (nuevo), `tests/ux3.registro.test.ts`, `tests/compras.pantalla.render.test.ts`, `tests/compras.pantalla.estatico.test.ts`, `tests/compras.lista.orden-filtro.test.ts`, `tests/compras.pantalla.oc-linea-tiempo.test.ts` | R-10, R-11 (conteos) | T4 |
| **T9** | `qa` | R-1 a R-11 en verde. Recorrido manual a 390, 768 y 1366 px de ancho: §14 pasos 1 a 13. Teclado sin ratón en Proyección, Flujo, Mesa y el Registro. Foco no tapado al tabular en Por línea, también hacia la izquierda. Chromium y, si se puede, WebKit. Consola sin avisos de la CSP. `grep` de pruebas que lean el marcado tocado | Informe apto | T2, T5, T6, T7, T8 |
| **T10** | `pruebas` (haiku) | Pruebas integrales según `docs/pruebas/plan-integral.md` | VERDE | T9 |
| **T11** | `documentador` | PLAN (cabecera de versión), bloque «Estado» del informe de UX (M3, M4, B4, M11 y el componente de M7 resueltos; A4 con su porqué y el candidato de §3.10), DECISIONES (440 a 450), CHANGELOG, sección AL del checklist (a partir de §14) y `APP_VERSION` `0.30.1 · UX 5` | — | T10 |

**Orden y paralelo.**

- **Ola 1, en paralelo:** T1, T3, T4 y T7. No comparten ningún archivo de código ni de pruebas (pestañas y selección; ayuda y viaje activo; tabla fija, Compras y Registro; menú).
- **Ola 2, en paralelo**, cada una en cuanto termina la suya: T2 (tras T1), T5 (tras T4), T6 (tras T3) y T8 (tras T4). Tampoco se pisan: T2 toca los paneles y `tabs.tsx`; T5 solo `matriz-tab.tsx`, `tabla-filas.tsx` y las pruebas de Proyección (T2 toca `proyeccion-panel.tsx`, no esas dos); T6 solo la matriz de Compras (`flujo-panel.tsx` es de T2 y T6 no lo toca); T8 `lista-compras.tsx` y las pruebas del Registro, que T4 ya dejó.
- **Archivos que pasan de una ola a la otra** (por eso las dependencias): `tabs.tsx` (T1 → T2), `tabla-fija.ts` (T4 → T5), `ayuda.tsx` (T3 → T6), `lista-compras.tsx` y `vista-compras.ts` (T4 → T8).
- **Ola 3, en serie:** T9, T10 y T11.
- Si dos tareas de la misma ola corren a la vez en el mismo árbol, cada una hace su commit al terminar y la siguiente parte de ese commit; `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` pasan antes de cada uno.

Nada de esto toca rutas ni la carga de Next. Si una tarea tuviera que tocar algo de Next (navegación, `loading.tsx`), primero se lee la guía de `node_modules/next/dist/docs/` (AGENTS.md).

## 10. Decisiones (registradas en `docs/DECISIONES.md` con este número)

Dentro de 440 a 450. Las 425 a 439 quedan reservadas para 07k E2.

- **440 · Kit de tabla fija: clases comunes en `src/components/ui/tabla-fija.ts`, `encabezadoFijo` en `DataTable` (contenedor con alto máximo y desplazamiento propio, `<thead>` fijo) y `pie` por columna (`<tfoot>`), solo desde 768 px.** Con encabezado fijo, la tabla es una región que recibe el foco, con contorno visible y un nombre distinto del de la tabla, y lleva `scroll-padding` arriba, abajo y a la izquierda (del ancho de la columna fija) para que el foco no quede tapado. *(QA)* Ese `scroll-padding` lo mide `useContenedorFijo` (alto real del encabezado y del pie, ancho de la columna fija; las clases son el valor de antes de hidratar), que además desplaza lo mínimo al enfocar algo que se ve en parte y evita el salto del navegador al enfocar algo dentro de una celda fija. Las celdas fijas tienen fondo opaco y sus líneas van como sombra interior, **una sola clase `shadow-` por celda** (constantes combinadas para las esquinas). La columna `fija` de `DataTable` con encabezado fijo mide como máximo 176 px por un `div` interior. *Por qué:* un encabezado solo queda fijo dentro de un contenedor que desplace en vertical. Una sola fuente de clases hace que Proyección y `DataTable` fijen igual. Todas las `shadow-[…]` escriben la misma variable y dos en una celda se pisan. Un `max-w-*` en una celda no limita con `table-layout: auto`. En el celular, un desplazamiento dentro de otro atrapa el dedo. *(QA)* El alto del encabezado y del pie cambia con los datos (códigos de tienda, columnas IA, notas del total), Chromium no desplaza al enfocar algo que ya se ve en parte y, con `scroll-padding`, desplaza de más al enfocar dentro de una celda `sticky`. *Descartado:* fijar contra la página moviendo el desplazamiento horizontal (rompe la columna fija), clonar el encabezado con JavaScript (se desalinea y duplica lo que oye el lector) y solo subir los valores fijos (no cubre datos que crecen ni el foco en parte visible).
- **441 · La Matriz y Por línea de Proyección no pasan a `DataTable`: usan las clases de la 440.** La primera columna pasa a `<th scope="row">` con ancho definido (Matriz hasta 320 px, Por línea 288 px) y su `scroll-padding`. La fila Compañía va en el `<thead>` y queda fija con el encabezado; el cuerpo es el resto de los nodos, y el vacío se decide sobre él. El pie de Por línea queda fijo abajo. *Por qué:* encabezado de dos renglones, árbol plegable, celdas que se editan en línea y filas a todo el ancho son cosas que `DataTable` no hace, y migrarlas es más riesgo que ganancia. La fila Compañía es el total de la Matriz y su nodo existe siempre. *Descartado:* migrar a `DataTable` y mover Compañía a un pie (cambia dónde la busca el planner desde 07).
- **442 · Totales al pie en Compras: Totales por grupo suma todos los grupos (el IMI no se suma) y el Registro suma toda la lista filtrada sin las canceladas, con los borradores dentro y dichos, el costo por moneda y las compras sin costo contadas aparte.** *Por qué:* M4. La suma de los grupos es la suma de las filas, así que no hay regla nueva. Las canceladas no son compra y, sumadas, inflan unidades y costo; una cancelada con recepciones queda recibida (56) y sus recibidas cuentan. Un borrador es compra en curso y Javier lo quiere en el total, pero dicho. Sumar monedas distintas no tiene sentido, y sumar como 0 una compra sin costo haría pasar por completo un total que no lo es. *Descartado:* sumar solo la tanda que se ve (cambia al pulsar «Mostrar más»), recalcular un IMI total en la tabla (otra cifra para lo que ya está arriba), convertir monedas y dejar fuera los borradores.
- **443 · `Tabs` sigue el patrón WAI-ARIA con activación manual:** flechas cíclicas (sin capturar Alt, Ctrl ni Meta), Inicio y Fin, una sola parada del tabulador, Enter o Espacio para abrir, nombre obligatorio en cada barra, y `aria-controls` y `TabPanel` con `idBase`, adoptados en las 19 pantallas. `Tabs` y `TabPanel` reciben la misma pestaña activa ya normalizada. El panel no lleva `tabIndex`. *Por qué:* varias pestañas cargan datos o escriben la URL al abrirse, y la activación automática dispararía una carga por flecha. Alt+← es «atrás» en el navegador. Una activa que no está entre las pestañas dejaría el panel con un nombre que apunta a nada. Los paneles de la app empiezan con algo enfocable. *Descartado:* activación automática y un `tabIndex` en cada panel (una parada vacía en cada pantalla).
- **444 · `SelectMultiple` sigue siendo un `<details>` con casillas nativas, con flechas como atajo** (sin vuelta), Inicio y Fin, cierre cuando el foco pasa a otro control fuera (no cuando queda en el cuerpo de la página) y foco al resumen tras «Limpiar selección». *Por qué:* la casilla nativa es lo que mejor anuncia cualquier lector, y hay un solo uso. En Safari y el iPad, tocar la etiqueta de una casilla deja el foco en el cuerpo de la página, y cerrar entonces cortaría la elección; el toque fuera ya cierra por su lado. *Descartado:* `listbox` con `aria-multiselectable` (soporte más pobre), menú de `menuitemcheckbox` (más código para un uso) y cerrar con cualquier salida del foco.
- **445 · `Ayuda` del kit: un botón que abre un recuadro de solo texto con la API nativa `popover`, solo con clic o toque (sin pasar el ratón ni `title`), con subrayado punteado y cursor de ayuda cuando el botón es el propio rótulo.** El recuadro va en el DOM tras su botón, acepta un `id` para que otro control lo cite en `aria-describedby`, se coloca al abrirse (evento `toggle`, nace invisible hasta quedar colocado), y se cierra con Esc, con el toque fuera y al desplazar cualquier contenedor (escucha con captura). Modo en línea si el navegador no tiene `popover`. Primeros usos: el viaje activo del Registro (reemplaza el «?» local de la 413) y los rótulos de la matriz de una fila del Flujo (reemplaza su `title=`). Es también el contrato del chip «Cambió desde…» de 07k E2 (§8.1). *Por qué:* el recuadro tiene que salir del contenedor que desplaza sin que lo recorte, y la capa superior del navegador lo da sin una librería. Solo texto evita gestionar el foco. Antes de abrirse no se conoce el tamaño del recuadro. *Descartado:* un recuadro con `position: absolute` (lo recorta la tabla), un portal propio con gestión de foco (más código para lo mismo) y abrir al pasar el ratón (no existe en táctil y se abre sin querer).
- **446 · En el celular, la columna fija de la matriz de una fila del Flujo mide 120 px con `px-2`, con rótulos cortos de hasta 20 caracteres (sin contar la marca) y el rótulo completo y su definición en la `Ayuda`.** *Por qué:* M11 y M5. La columna de 176 px se comía casi la mitad de un celular de 390 px. Lo que el rótulo corto pierde sigue a un toque. Las filas con rótulo tocable miden 44 px en táctil, y se acepta. *Descartado:* achicar la letra (B1 pide 12 px como mínimo para datos) y ocultar filas en el celular.
- **447 · El botón ☰ mide 44 px siempre que se ve, con `aria-expanded` y `aria-controls`. El foco pasa al menú al abrir y vuelve al botón al cerrar con Esc o con el fondo, no al tocar un enlace; mientras el menú está abierto, el resto de la página queda inerte.** `onCerrar` recibe `devolverFoco` siempre desde funciones explícitas. *Por qué:* M11 y B4. Solo se ve por debajo de 1024 px, donde 44 px caben en la cabecera de 56. Sin `inert`, el tabulador se escapa detrás del menú. Pasado como manejador directo, el evento del clic llegaría como `devolverFoco`. *Descartado:* atar el tamaño a `tactil:` (en una ventana angosta con ratón seguiría en 30 px sin ganar nada).
- **448 · En el celular, el Registro de compras se ve en tarjetas**, con fecha y número de líneas además de lo de la tabla que importa en el celular. Las dos vistas van en el DOM y una se oculta con CSS, como en Proveedores y Llegadas. «Cargando…» y el vacío se pintan una sola vez, y el orden se elige con un selector y «Invertir el orden» que llaman al mismo `onOrdenar`. *Por qué:* cambio de fondo 10. Decidir con CSS evita el desajuste de hidratación de leer el ancho en el navegador, y el patrón ya existe en la app. Fecha y líneas son columnas ordenables: si la tarjeta no las muestra, ordenar por ellas no se ve. *Descartado:* elegir la vista con `matchMedia` (parpadeo y desajuste en la primera carga) y una pantalla aparte para el celular.
- **449 · A4, resaltar solo las celdas que crucen un umbral, queda fuera de la tanda.** Queda anotado como candidato para un parche aparte el primer mes con «Stock fin de mes» menor que cero. *Por qué:* la franja de «Señal» ya marca dónde empieza la falta y el quiebre, y elegir el umbral es una regla de lectura que tiene que definir Javier (el «saldo más alto» siempre existe y volvería a pintar todas las filas). *Descartado:* elegir un umbral por defecto en la ficha.
- **450 · La tanda se publica como `0.30.1 · UX 5`, antes de la E2a de 07k, como parche.** *Por qué:* no suma rutas ni migración (PLAN §5), y la etiqueta sigue la 362: la `0.28.2` ya usó `· UX 4`. Ir antes deja el kit hecho para que la E2a lo adopte (encabezado fijo y pie, `Ayuda`, pestañas con `idBase`) en vez de rehacer pantallas recién hechas, y fija el contrato del chip «Cambió desde…» (§8.1). Commits `UX:`. Hito en la sección AL del checklist. *Descartado:* construir en paralelo con E2 y que rebase quien cierre segundo (choques en Por línea, Proyección y Seguimiento, y pestañas nuevas sin `idBase` que romperían la prueba de R-2).

## 11. Preguntas para Javier: resueltas

Respondidas el 2026-12-09 en la sesión que coordina la tanda, con los valores que proponía el `arquitecto-revisor`. La ficha ya está escrita con estas respuestas.

| # | Pregunta | Respuesta | Dónde se nota |
|---|---|---|---|
| 1 | ¿La fila Compañía de la Matriz queda fija arriba con el encabezado? | **Sí** | §3.2.1, R-7 |
| 2 | ¿El encabezado fijo solo desde 768 px? | **Sí**, con el aviso del iPad: desde 768 px la tabla desplaza por dentro y el dedo que empieza sobre ella la mueve a ella, no a la página | §3.1.1, §8, §13, paso 12 de §14 |
| 3 | ¿El pie del Registro deja fuera las canceladas (y desestimadas)? | **Sí.** Los borradores **suman**, con «de ellas N en borrador», y las compras sin costo se dicen con «N sin costo» | §3.3, §3.9, 442, R-6 |
| 4 | ¿Qué lleva cada tarjeta de compra? | **La de la ficha más fecha y número de líneas** | §3.9, 448, R-10 |
| 5 | ¿La ayuda se abre solo con clic o toque? | **Solo clic o toque**, sin pasar el ratón y sin `title`; rótulo con subrayado punteado y `cursor-help` | §3.6.1, 445, §8.1 |
| 6 | ¿Flechas mueven el foco y Enter abre? | **Sí** (activación manual) | §3.4, 443 |
| 7 | ¿Resaltar una celda del Flujo además de la «Señal»? | **No en esta tanda.** Candidato anotado para un parche aparte: el primer mes con «Stock fin de mes» menor que cero | §3.10, 449 |
| 8 | ¿Sirven los rótulos cortos? | **Sí**, con `px-2` por debajo de 768 px | §3.8, 446, R-8 |
| 9 | ¿Encabezado fijo en las otras pestañas de Proyección? | **No en esta tanda** | §12 |

## 12. Fuera de alcance

- **A4, resaltar solo las celdas que crucen un umbral** (§3.10, pregunta 7).
- **Encabezado fijo en el resto de las tablas:** Mensual, Aprobación, Crecimientos y Propuesta IA de Proyección (pregunta 9), Dirección, Mesa, Seguimiento, Curvas y Maestros. Las clases quedan listas para usarlas.
- **Migrar a `DataTable`** las tablas hechas a mano con columna fija propia (unas 30).
- **M7, resto:** cambiar los 274 `title=` por `Ayuda`, podar los párrafos fijos y el enlace «¿Cómo se lee esta pantalla?».
- **Proyección en el celular** (columna de 120 px, tarjetas): no es una pantalla de celular.
- **Flujo, detalle de compra y «Nueva compra» en el celular.**
- **Pie de totales en la lista del Flujo** (los totales ya están en su matriz de arriba).
- **Caché de catálogos (M10), esqueletos y `error.tsx` (M9), Inicio como tablero (M1), pestañas de Maestros en la URL (B5)**: tanda 5.
- **B2, B3 y B6.**
- **Rendimiento de las tablas grandes** *(rev.)*: Por línea pinta una sola línea a la vez (`linea-tab.tsx:389`) y no lo necesita, pero Aprobación pinta todas sus filas sin paginar (`tabla-aprobacion.tsx:128-182`). Con la pregunta 9 en «no», queda para cuando Aprobación reciba el encabezado fijo.
- **El candidato de A4** (primer mes con «Stock fin de mes» menor que cero): parche aparte, si Javier lo confirma.

## 13. Riesgos

| Riesgo | Mitigación |
|---|---|
| `sticky` en `<thead>` o `<tfoot>` falla en algún navegador | Es soporte actual de los cuatro navegadores, pero en WebKit no se comprobó: paso explícito del hito (§14). Si fallara, el recurso es fijar cada `th` por renglón con alturas fijas, sin cambiar la API del kit |
| Dos líneas en la misma celda fija se pisan y una desaparece *(rev.)* | Constantes combinadas y regla de una sola clase `shadow-` por celda; `sombrasPorCelda` en R-5 y R-7 |
| Las celdas fijas transparentan lo que pasa por debajo | Regla de fondos opacos (§3.1.1) y R-7 y R-5 buscan `/60` en celdas fijas |
| El encabezado, el pie o la primera columna fijos tapan el campo con el foco en Por línea | `scroll-padding` arriba, abajo y a la izquierda; anchos definidos para que el de la izquierda cubra la columna; paso de QA tabulando hacia los dos lados. Que el navegador lo respete al tabular no se comprobó: paso explícito |
| Doble desplazamiento incómodo, sobre todo en el iPad *(rev.)* | Solo desde 768 px, alto casi de pantalla completa y sin `overscroll-contain`, para que el desplazamiento pase a la página al llegar al borde. Paso del hito en el iPad (§14). Si molesta, el arreglo es subir el corte a 1024 px (tres clases) |
| La lista de Etapa se cierra sola en Safari al tocar una etiqueta *(rev.)* | Solo cierra con `relatedTarget` no nulo; R-3 y paso de Safari en el hito |
| La adopción de `TabPanel` en 19 pantallas rompe algún diseño | Es solo un `div` envolvente; los dos casos conocidos (Venta y stock, Seguimiento) ya están resueltos en §3.4; las excepciones se anotan en R-2 en vez de forzarlas |
| `popover` y la posición fija se desalinean al desplazar | La `Ayuda` se cierra al desplazar cualquier contenedor (escucha con captura) o al cambiar el tamaño |
| Choque con 07k E2 *(rev.)* | UX 5 se publica antes (450); E2 parte de este marcado y cumple el contrato de §8.1; la prueba estática de R-2 avisa si una pestaña nueva no pasa `idBase` |
| Las dos vistas del Registro duplican ids, anuncios o conteos en las pruebas | Cargando y vacío una sola vez; la vista oculta con `display: none` sale del árbol de accesibilidad; R-10; las pruebas que cuentan apariciones se ajustan (R-11) |
| La matriz de una fila del Flujo crece mucho en el celular con filas de 44 px *(rev.)* | Se acepta; si en el hito molesta, `tactil:min-h-6` (24 px) en el disparador |
| Un rótulo corto cambia el sentido de la fila | El rótulo completo es el título del recuadro; pregunta 8 |

## 14. Criterios de aceptación / hito de prueba

Automáticos: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` (R-1 a R-11) y `npm run build` en verde; QA apto (T9); `pruebas` en VERDE (T10).

**Pasos para la sección AL del checklist.** Aquí no se escribe la sección: la redacta el `documentador` en T11 a partir de esta lista. Solo lectura, sin migración.

1. **Matriz de Proyección.** Como P, en una laptop, abrir Proyección › Matriz con todos los géneros desplegados y bajar: el encabezado de dos renglones y la fila Compañía quedan arriba; desplazar a la derecha: la columna del nombre queda a la izquierda, también en el encabezado.
2. **Por línea.** Abrir una línea con tiendas nuevas: encabezado arriba y los totales (línea, tiendas nuevas y total) abajo, fijos. Desplazar a la derecha: «Agrup. marca» queda fija y el contenido de «meses» de una fila desplegada sigue a la vista. Tabular por las celdas de decisión: ninguna queda tapada por el encabezado ni por el pie. *(QA)* Lo mismo con las columnas IA a la vista (encabezado de dos renglones) y con los tres renglones del pie.
3. **Compras con totales.** En el Flujo, «Totales por género, mundo y línea» trae una fila «Total · N grupos» al pie (IMI «—»), y la lista del Flujo deja su encabezado arriba al bajar. En el Registro, el pie dice «Total · N compras», con unidades, recibidas y costo por moneda, «de ellas N en borrador» si hay borradores, «sin N canceladas» si hay canceladas en la lista y «N sin costo» si alguna compra no tiene costo. Con «Mostrar más» el pie no cambia (suma toda la lista filtrada). *(QA)* «Total · N compras» y cada nota van en un solo renglón, y tabulando por los enlaces de la columna Compra ninguno queda bajo el pie ni la tabla salta a la izquierda; tabulando por los botones de ordenar, la tabla no sube.
4. **Pestañas con teclado.** En Proyección, con el teclado: Tab llega a la pestaña activa (una sola parada), ← y → recorren las pestañas sin abrirlas, Enter abre la elegida, Inicio y Fin van a la primera y la última. Lo mismo en el Flujo y en la Mesa.
5. **Etapa con teclado.** En el Registro, «Más filtros» › Etapa: ↓ abre y da la primera casilla, ↓ y ↑ recorren, Espacio marca, Esc cierra y vuelve al resumen; tabular fuera la cierra.
6. **Ayuda.** En el Registro, el «?» de «Viaje activo» abre un recuadro con la explicación sin mover los filtros; Esc o tocar fuera lo cierra. En el detalle de una fila del Flujo, tocar «Saldo por comprar (debe llegar)» abre su definición.
7. **Celular, menú.** En un celular, el ☰ se toca con el dedo sin apuntar. *(QA)* En una página larga (el Registro) la cabecera sigue midiendo 56 px. Al abrir, el foco está en el menú y, con teclado, Tab no sale del menú hacia la página de detrás; Esc o tocar el fondo lo cierra y el foco vuelve al ☰. Tocar un enlace navega sin devolver el foco al ☰.
8. **Celular, matriz.** En el detalle de una fila del Flujo, la columna de rótulos ocupa poco más de un cuarto de la pantalla, con rótulos cortos («Ingresos», «Posibles (sin OC)»); tocar uno muestra el rótulo completo y su definición.
9. **Celular, Registro.** El Registro se ve en tarjetas con número, proveedor, estado, próximo hito, cifras, fecha y número de líneas; «Ordenar por» y «Invertir el orden» cambian el orden; «Mostrar más» sigue funcionando; tocar el número abre la compra.
10. **Foco a la izquierda** *(rev.)*. En Por línea, desplazado a la derecha, tabular hacia atrás (Mayús+Tab) por las celdas de decisión hasta la primera: ninguna queda debajo de «Agrup. marca». Lo mismo en el Registro con la columna Compra. Probar en Chromium y en Safari. *(QA)* También con Tab hacia delante, a 1024 px, con los ✓/↺ de «decidido» en parte bajo «Agrup. marca»: la tabla se corre lo justo. Y en la Matriz con todos los géneros desplegados, Mayús+Tab de abajo arriba: ninguna parada queda bajo el encabezado de tres renglones.
11. **Lector de pantalla** *(rev.)*. Con VoiceOver en Proyección › Matriz: al recorrer la fila Compañía (en el encabezado) se anuncia su nombre y cada cifra con su columna. Al entrar en la tabla del Registro, la región y la tabla se anuncian con nombres distintos.
12. **iPad** *(rev.)*. En Proyección › Matriz y en el Registro: el dedo sobre la tabla la desplaza por dentro y, al llegar al final, sigue la página; tocando fuera de la tabla se mueve la página. Abrir «Más filtros» › Etapa y tocar las etiquetas de dos casillas seguidas: la lista no se cierra. Con el menú ☰ abierto, el teclado (si hay) no sale del menú.
13. **Safari.** En el iPhone o el iPad (si QA no pudo probar WebKit): pasos 1, 2 (las filas «meses» a la vista), 6 y 9; el encabezado y el pie quedan fijos.

Además: el pie del menú muestra la versión `0.30.1 · UX 5` y no hay errores en la consola. **Validación de negocio (Javier):** que en Proyección ya no se pierde la fila ni la columna al recorrer la Matriz, y que el Registro se puede usar en el celular.

## 15. Preguntas abiertas

Ninguna bloquea la construcción: las nueve de §11 están respondidas. Quedan dos cosas que Javier confirma al recorrer el hito, sin rehacer la ficha:

1. **Alto de la matriz de una fila del Flujo en el celular** (filas de 44 px con rótulo tocable, §3.6.1). Si le resulta demasiado larga, se baja a 24 px con una clase.
2. **Doble desplazamiento en el iPad** (paso 12 de §14). Si le incomoda, el encabezado fijo pasa a empezar en 1024 px en vez de 768 px (tres clases de `tabla-fija.ts`).

Y una para más adelante, fuera de esta tanda: **¿abrimos el parche de A4 con «primer mes con Stock fin de mes menor que cero»?** (§3.10).

## 16. Cierre: lo construido, QA, seguridad y lo que queda para el hito

**Construida el 2026-12-09 como `0.30.1 · UX 5`**, en las dos olas de §9: `5abd612` (T1), `a6032be` (T3), `8c03076` (T4), `caa8e6d` (T7), `d4fc85e` (T2), `d597597` y `e2ae35e` (T5), `9ce71dd` (T6), `6c8fe26` y `6a0582e` (T8), y los arreglos de QA en `8750e76`. Sin migración ni rutas. El hito es la sección **AL** de `docs/pruebas/cowork-checklist.md`.

**Cambios respecto a la especificación.** Todos van marcados en el texto con *(QA)* o en la nota de la tarea; aquí, el resumen:

- **`scroll-padding` medido** (`useContenedorFijo`, §3.1.1, decisión 440 reescrita). Los valores fijos de la ficha no alcanzaban con datos que crecen (códigos de tienda en la Matriz, columnas IA en Por línea, notas en el pie del Registro), y Chromium ni desplaza al enfocar algo que ya se ve en parte ni se porta bien al enfocar dentro de una celda `sticky`. Las clases quedan como valor de antes de hidratar, subidas: `md:scroll-pt-44` en la Matriz, `md:scroll-pt-16 md:scroll-pb-36` en Por línea y `md:scroll-pb-20` en `DataTable` con pie.
- **Columna fija de `DataTable`: `scroll-pl-52` (208 px)**, no 176 px, porque al contenido se suma el `px-3` de la celda (`e2ae35e`).
- **Pie del Registro** con «Total · N compras» y sus notas en un solo renglón (`whitespace-nowrap`): partido, crecía a cuatro renglones.
- **Cabecera del celular con `shrink-0`**: en las páginas largas se encogía a 45 px y el ☰ de 44 px quedaba justo.
- **Botón de sentido de las tarjetas**: el texto visible es «▲ Ascendente» o «▼ Descendente» y su nombre accesible empieza por ese texto (WCAG 2.5.3, `6a0582e`).
- **R-2 sin excepciones de `idBase`.** Las 19 barras lo pasan. Aprobación y Árbol entregan la pestaña activa al panel por otro componente y quedan anotadas en la prueba como equivalentes.
- **Seguridad**: la ficha decía que no hacía falta (§7); se lanzó igual.
- Prueba nueva **R-12** (`tests/ux5.contenedor-fijo.test.ts`) para las funciones puras del hook. Tres pruebas del Registro comprueban la tabla y las tarjetas por separado.

**QA (T9): apta con arreglos**, todos corregidos en `8750e76`: el `scroll-padding` que no cubría el alto real (y su medida), los saltos del foco en celdas fijas, el pie del Registro en cuatro renglones y la cabecera del celular encogida. QA midió en Chromium. En la segunda pasada (antes/después con el mismo script) quedaron 0 paradas tapadas en Matriz, Por línea y Registro a 1366, 1024 y 800 px, sin saltos al enfocar celdas fijas ni bucles de medida; a 390 px Por línea seguía con paradas tapadas a medias por el ancho de la columna fija, que pasó a `w-40` en el celular (`9fdb630`, *QA 2*).

**Pruebas integrales (T10): ÁMBAR sin bloqueantes** sobre `9fdb630`: N1, N2, N3 y N6 en verde (10 831 pruebas, 54 migraciones dos veces, 33 humos bien y 1 omitido, 187 pruebas de integración, 29 páginas y 295 pedidos de API sin sesión bien cerrados); N4 (producción) y N5 (con sesión) no se corrieron.

**Seguridad: apta.** No hay datos, rutas, guards ni permisos nuevos; sin HTML inyectado y compatible con la CSP en observación.

**Lo que queda para el hito con dispositivo real** (QA no pudo comprobarlo: trabajó en Chromium y sin sesión en la app real):

1. **Safari y WebKit:** `sticky` en `<thead>` y `<tfoot>`, `container-type` junto con `sticky` (las filas «meses» y «¿por qué?» de Por línea), el apilamiento de las celdas fijas y que el `scroll-padding` se respete al tabular.
2. **iPad:** el doble desplazamiento desde 768 px (la tabla se mueve por dentro y, al llegar al borde, sigue la página) y que la lista de Etapa no se cierre al tocar etiquetas seguidas.
3. **iPhone:** el ☰, la matriz de una fila del Flujo con 120 px y rótulos tocables, y el Registro en tarjetas.
4. **VoiceOver:** cómo anuncia la fila Compañía dentro del `<thead>` y que la región y la tabla del Registro suenen con nombres distintos.
5. **La app con sesión y los tres roles** (comprador, planner y admin), con datos de verdad en la Matriz, Por línea y el Registro.
6. **Primera fila del Registro a 255 px o menos** del borde superior en el panel real (la medida de la decisión 423, en una laptop de 1366 × 768): el pie y el encabezado fijos no deben empujarla.

Las dos preguntas de §15 (alto de la matriz del Flujo en el celular y doble desplazamiento en el iPad) se contestan en ese recorrido.
