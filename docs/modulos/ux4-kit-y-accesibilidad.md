# UX 5 · Lo que queda del kit y la accesibilidad (tanda 4 del informe de UX)

> **Estado: especificación del `arquitecto` (opus), 2026-12-09. Sin construir.** Responde a lo que falta de la **tanda 4** del informe `docs/ux/informe-ux-2026-12-07.md` (§5: «Kit y accesibilidad») y a los parciales chicos afines del bloque «Estado» del informe:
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
> - **Versión prevista: la siguiente libre al cerrar, como parche, con la etiqueta `· UX 5`** (decisión 450). Hoy sería `0.30.1 · UX 5`. La 07k E2 se prepara en paralelo como `0.31.0 · M7 r`: si cierra antes, esta tanda sería `0.31.1 · UX 5`. La etiqueta es `UX 5` y no `UX 4` porque la `0.28.2` ya usó `· UX 4`. Commits con prefijo `UX:`. Hito: sección **AL** de `docs/pruebas/cowork-checklist.md` (la AK queda para 07k E2); la escribe el `documentador` al cerrar (§14).
> - **Decisiones propuestas: 440 a 450, provisionales** (§10). Las 425 a 439 quedan para 07k E2. Se registran al construir, corridas a la siguiente libre si hace falta.
> - **Seguridad:** no toca datos, rutas, guards ni permisos (§7). Por eso no pasa por el agente `seguridad`.
> - Sin datos reales en pruebas: comprador C1, planner P, admin A; línea DENIM; agrupación VALOR; marca ALFA; proveedor «Proveedor Norte»; monedas USD y PEN.

## 0. Punto de partida (verificado en el árbol el 2026-12-09, `0.30.0 · UX 3`, commit `4d6d7f2`)

| Pieza | Estado real |
|---|---|
| `DataTable` (`src/components/ui/data-table.tsx`) | Contenedor `overflow-x-auto` (`:56`): desplaza solo en horizontal, así que **ningún encabezado queda fijo** al bajar. Tiene `fija` (columna fija a la izquierda, `CLASE_FIJA` en `:22`), `ordenable`, `unidad`, `encabezado`, `scope="col"` y `aria-sort`. **No tiene pie de totales.** Lo usan unos 94 archivos |
| Tablas con pie (`<tfoot>`) | Cinco, todas hechas a mano: `proyeccion/tabla-filas.tsx`, `proyeccion/mensual-tab.tsx`, `compras/pestana-conciliacion.tsx` y dos de Curvas. Ninguna fija su pie |
| Encabezado fijo | No hay ninguno en la app. Lo único fijo arriba es la barra de Fotos (`fotos-panel.tsx:215`) y la de decisión de Dirección (`barra-decision.tsx:49`) |
| Proyección › Matriz (`proyeccion/matriz-tab.tsx`, `TablaMatriz`, `:234-394`) | Tabla a mano: encabezado de **dos renglones** con `rowSpan` y `colSpan` (`:266-323`), de 14 a 18 columnas, árbol compañía → género → mundo → línea con plegado. La fila **Compañía** es la primera del cuerpo y hace de total. La columna del nombre es un `td` sin fijar (`:339`) y cada nivel tiene su fondo (`:334`): compañía `bg-neutro-suave`, género `bg-fondo`, mundo y línea sin fondo |
| Proyección › Por línea (`proyeccion/tabla-filas.tsx`, `TablaFilas`, `:169-449`) | Tabla a mano con celdas que se editan en línea (`CeldaDecision`, `CeldaCrecimiento`), filas que se despliegan a todo el ancho («meses» en `:295-304`, «¿por qué?» en `:288-294`), secciones de tiendas nuevas con `colSpan` (`:308-386`) y un pie de hasta tres renglones (`:388-448`: línea, tiendas nuevas y total de la línea) con fondo translúcido (`bg-neutro-suave/60`). Sin columna fija ni encabezado fijo |
| Columnas fijas hechas a mano | Unas 30 tablas usan `sticky left-0 z-10` con su propio fondo (Dirección, Mesa, Curvas, Responsables, Mensual de Proyección…). No se tocan aquí |
| `Tabs` (`src/components/ui/tabs.tsx`) | Sin `"use client"`. `role="tablist"` y `role="tab"` con `aria-selected` (`:25-35`). **No se mueve con las flechas**, todas las pestañas son paradas del tabulador y **no hay `aria-controls` ni `role="tabpanel"`** en ninguna pantalla. 19 pantallas la usan (§3.4) |
| `SelectMultiple` (`src/components/ui/select-multiple.tsx`) | `<details>` con `<summary>` y un `role="group"` de casillas nativas (`:65-95`). Cierra con Esc y al pulsar fuera (`:36-53`). **Sin flechas.** Un solo uso: Etapa en «Más filtros» del Registro (`barra-filtros-compras.tsx:215`) |
| Ayuda | No hay componente. El único «?» es local: el del viaje activo en el Registro (`agrupadores/barra-viaje-activo.tsx:56-90`), que despliega un párrafo debajo de la rejilla. UX 3 (decisión 413) dejó escrito que se reemplaza cuando exista el del kit. Las definiciones de las magnitudes van en `title=` (unos 274) |
| Botón ☰ (`src/components/layout/app-shell.tsx:31-38`) | `px-2 py-1 text-sm` con borde: **unos 30 px**. Sin `aria-expanded` ni `aria-controls`. Al cerrar el menú con Esc o con el fondo, el foco no vuelve al botón |
| Menú del celular (`sidebar.tsx`) | Esc lo cierra (`:34-42`); cerrado queda `invisible`; un enlace lo cierra al navegar (`:189`). El `<aside>` no tiene `id` |
| Matriz de una fila del Flujo (`compras/tabla-matriz.tsx`) | Columna Magnitud fija de **176 px** por debajo de 768 px y de 256 px desde 768 px (`w-44 … md:w-64`, `:91` y `:111`). Rótulos largos («Llegadas posibles (sin OC) · no suman al stock ni al IMI», «Entregas programadas (compras confirmadas)»…, en `compras/matriz.ts`) y su definición en `title={f.ayuda}` (`:110`). La usan el detalle de fila (`detalle-fila.tsx:100`, `:123`, `:153`) y los totales del Flujo (`flujo-panel.tsx:382`) |
| Registro de compras en el celular (`compras/lista-compras.tsx`) | Siempre la tabla de 15 columnas (`DataTable` en `:211`), con la columna Compra fija. Solo la usa `registro-panel.tsx:725`, que le pasa la lista ya recortada por «Mostrar más» (`visibles.slice(0, limite)`). El patrón de tabla en escritorio y tarjetas en el celular ya existe en Proveedores (`proveedores-panel.tsx:237-247`) y en Llegadas (`tabla-llegadas.tsx:130-132`): las dos vistas en el DOM, una oculta con `hidden md:block` / `md:hidden` |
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
5. **`SelectMultiple`** (§3.5): flechas para abrir y recorrer las casillas, y cierre al salir el foco.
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

Una sola fuente para que `DataTable` y las tablas hechas a mano de Proyección fijen igual. Se exportan constantes de clases y una función:

| Nombre | Qué es | Por qué así |
|---|---|---|
| `CLASE_CONTENEDOR_FIJO` | `overflow-auto rounded-lg border border-borde md:max-h-[calc(100dvh-6rem)] @container` | El encabezado solo puede quedar fijo dentro de un contenedor que desplace también en vertical: con `overflow-x-auto`, `sticky top-0` no hace nada. El alto máximo deja la tabla casi a pantalla completa cuando su borde superior llega arriba. Solo desde 768 px (pregunta 2): en el celular, un desplazamiento dentro de otro atrapa el dedo. `@container` sirve a §3.2.2 |
| `CLASE_ENCABEZADO_FIJO` | `md:sticky md:top-0 md:z-20` | Se pone en el `<thead>` entero, así que un encabezado de dos renglones (la Matriz) se fija sin calcular alturas |
| `CLASE_PIE_FIJO` | `md:sticky md:bottom-0 md:z-20` | En el `<tfoot>` |
| `CLASE_COLUMNA_FIJA` | `sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)]` | La que hoy es `CLASE_FIJA` de `data-table.tsx:22`, movida aquí sin cambios |
| `LINEA_BAJO_ENCABEZADO`, `LINEA_SOBRE_PIE` | `shadow-[inset_0_-1px_0_var(--color-borde)]`, `shadow-[inset_0_1px_0_var(--color-borde)]` | Con `border-collapse` (el que pone Tailwind) el borde no viaja con la celda fija: la línea va como sombra interior. Vale también para las líneas verticales de los encabezados agrupados de la Matriz |
| `propsContenedorFijo(etiqueta)` | `{ role: "region", "aria-label": etiqueta, tabIndex: 0 }` | Un área que desplaza tiene que poder recibir el foco para moverla con el teclado (WCAG 2.1.1) y necesita nombre |

**Reglas de fondo.** Toda celda fija (encabezado, pie o primera columna) lleva un fondo **opaco** del tema (`bg-neutro-suave`, `bg-superficie`, `bg-fondo` o `bg-marca-suave`), nunca uno translúcido (`/60`): si no, lo que pasa por debajo se transparenta. Los resaltados de fila translúcidos (`hover:bg-fondo/60`) no pintan la celda fija, como ya dice `DataTable` para `claseFila`.

**Foco que no queda tapado (WCAG 2.4.11).** Cada contenedor fijo lleva `scroll-padding` arriba y abajo del alto de su encabezado y de su pie. Así, cuando el tabulador lleva el foco a una celda que queda debajo del encabezado fijo, el navegador la desplaza hasta que se vea. Los valores van en §3.1.2 y §3.2.

#### 3.1.2 `DataTable`: `encabezadoFijo` y `pie`

Dos opciones nuevas, las dos opcionales; sin ellas la tabla queda exactamente como hoy.

- **`encabezadoFijo?: boolean`** en `DataTable`. Con `true`:
  - el contenedor usa `CLASE_CONTENEDOR_FIJO`, `md:scroll-pt-12` y, si hay pie, `md:scroll-pb-12`, más `propsContenedorFijo(etiqueta)`;
  - `etiqueta` pasa a ser **obligatoria** (tipo discriminado: `encabezadoFijo: true` exige `etiqueta: string`), porque es el nombre de la región;
  - el `<thead>` lleva `CLASE_ENCABEZADO_FIJO`; cada `th` lleva `bg-neutro-suave` (hoy solo lo lleva la fija) y `LINEA_BAJO_ENCABEZADO`;
  - el `th` de una columna `fija` queda arriba a la izquierda, por encima de las dos direcciones.
- **`pie?: ReactNode`** en `Columna<T>`: el contenido de esa columna en la fila de totales.
  - El `<tfoot>` se pinta solo si alguna columna trae `pie`, no está `cargando` y hay filas.
  - Una sola fila. La primera celda es un `<th scope="row">` con el `pie` de la primera columna, o «Total» si no trae. El resto son `td` con su `pie` o vacíos, con la misma `className` de la columna (para que los números queden alineados a la derecha).
  - Fondo `bg-neutro-suave`, `font-medium`, `LINEA_SOBRE_PIE`. Si la primera columna es `fija`, su celda del pie también lo es.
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
| Contenedor (`:264`) | `overflow-x-auto rounded-lg border` | `CLASE_CONTENEDOR_FIJO`, `md:scroll-pt-28`, `propsContenedorFijo("Matriz de la proyección")` |
| Encabezado (`:266`) | `<thead>` sin fijar; líneas verticales con `border-l` | `<thead>` con `CLASE_ENCABEZADO_FIJO`; cada `th` con fondo opaco; las líneas verticales entre años y la de abajo, como sombra interior |
| Primera columna, encabezado (`:268`, `rowSpan={2}`) | sin fijar | `CLASE_COLUMNA_FIJA` y `z-30` dentro del encabezado, `bg-neutro-suave` |
| Primera columna, cuerpo (`:339`) | `<td>` con sangría por nivel | **`<th scope="row">`** con la misma sangría, el botón de plegar y el enlace a la línea; `CLASE_COLUMNA_FIJA`; fondo opaco del nivel (compañía `bg-neutro-suave`, género `bg-fondo`, mundo y línea `bg-superficie`), sacado de una función pura `fondoNivel(nivel)` que usan la fila y la celda; ancho `min-w-48 max-w-80` |
| **Fila Compañía** | primera fila del cuerpo | **Pasa al `<thead>` como su tercer renglón** (pregunta 1), así queda fija con el encabezado: es el total y se ve siempre. Lleva el aspecto de una fila de datos (`text-sm normal-case tracking-normal text-tinta font-semibold bg-neutro-suave`), su nombre en `<th scope="row">` y sus cifras en `<td>` |
| Pie | no hay | No se agrega: el total es la fila Compañía. `PieMatriz` y las notas siguen debajo de la tabla, como hoy |

El mensaje «Ninguna línea coincide con los filtros.» y el plegado no cambian. Si un filtro deja solo la fila Compañía, el cuerpo muestra ese mensaje y la fila Compañía sigue arriba.

#### 3.2.2 Por línea (`tabla-filas.tsx`, `TablaFilas`)

| Pieza | Hoy | Queda |
|---|---|---|
| Contenedor (`:169`) | `overflow-x-auto rounded-lg border` | `CLASE_CONTENEDOR_FIJO`, `md:scroll-pt-12`, `md:scroll-pb-32` (el pie puede tener tres renglones), `propsContenedorFijo("Filas de la línea")` |
| Encabezado (`:171`) | sin fijar | `CLASE_ENCABEZADO_FIJO`, fondos opacos y línea inferior como sombra. «Agrup. marca» (`:173`) también fija a la izquierda, `z-30` |
| Primera columna de las filas base (`:209`) | `<td>` | **`<th scope="row">`** con `CLASE_COLUMNA_FIJA`, `font-normal text-left`, ancho `min-w-48 max-w-72`. Fondo `bg-superficie`, o `bg-marca-suave` (opaco) si es la fila seleccionada. El resaltado al pasar el ratón no la pinta |
| Primera columna de las filas de tienda nueva (`:326` y `:357`) | `<td>` con `pl-6` | Igual que la anterior, con su `pl-6` |
| Filas a todo el ancho: título de cada sección de tienda (`:310-318`), «meses» (`:296-303`) y «¿por qué?» (`:289-293`) | el contenido empieza a la izquierda de la tabla y se pierde al desplazar | El contenido va dentro de un `div` con `sticky left-0 w-[100cqw] max-w-full` (el `100cqw` mide el ancho visible del contenedor, que es `@container`). Así queda a la vista al desplazar en horizontal. **Si en QA esto falla en algún navegador, esas filas quedan sin fijar** (se ven al volver a la izquierda) y no bloquea |
| Pie (`:388-448`) | `<tfoot>` con `bg-neutro-suave/60` y `border-t-2` | `CLASE_PIE_FIJO`, `bg-neutro-suave` opaco, línea superior de 2 px como sombra interior. La primera celda de cada renglón («Línea (mismas tiendas)», «Tiendas nuevas», «Total línea») pasa a `<th scope="row">` fija a la izquierda |

Las celdas que se editan no cambian. Al tabular entre ellas, el `scroll-padding` evita que el encabezado o el pie fijos tapen el campo con el foco (R-7).

**Convivencia con 07k E2.** E2 suma a Por línea el chip «Cambió desde…» y, en el detalle de la fila, el Historial. Toca `linea-tab.tsx` y quizá `tabla-filas.tsx`. Quien cierre segunda rebasa; T5 va al final del bloque de pantallas para reducir el choque (§9).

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

**Pie del Registro de compras.** Función pura nueva `totalesCompras(compras)` en `vista-compras.ts`. Devuelve `{ compras, canceladas, unidades, recibidas, costo: { moneda, costo }[] }`.

- Recibe **toda la lista filtrada** (`visibles`), no solo la tanda que se ve. La pasa el panel a `ListaCompras` en una prop nueva, `totales`.
- Suma unidades, recibidas y costo **sin las compras con estado `cancelada`** (incluye las desestimadas, decisión 284). Las cuenta aparte para decirlo (pregunta 3).
- El costo se suma **por moneda**, nunca entre monedas, en el orden fijo del tipo `Moneda`.
- Compra: «Total · 71 compras» y, si alguna se dejó fuera, debajo «sin 3 canceladas». Unidades y Recibidas: la suma. Costo: «USD 12 300 · PEN 4 500» (con `dinero`, como cada fila). El resto, vacío.
- El costo ya es visible para todos los roles en la lista. No cambia nada de lo que cada rol ve.

### 3.4 `Tabs` con flechas y panel (B4)

Patrón WAI-ARIA «Tabs» con **activación manual** (decisión 443): las flechas mueven el foco y Enter o Espacio abren la pestaña.

**Por qué manual.** Varias pestañas cargan datos o escriben la URL al abrirse: Proyección, Flujo y Conciliación, Mesa, Seguimiento. Con la activación automática, recorrer cinco pestañas con la flecha dispararía cinco cargas y cinco entradas del historial.

**Teclado** (función pura nueva `siguienteIndice` en `src/components/ui/teclado.ts`, compartida con §3.5):

| Tecla | Qué hace |
|---|---|
| → / ← | Foco a la pestaña siguiente o anterior habilitada, **cíclico** (de la última pasa a la primera) |
| Inicio / Fin | Foco a la primera o la última habilitada |
| Enter / Espacio | Abre la pestaña con el foco: es el clic nativo del botón, sin código extra |
| Tab | Sale de la barra hacia el contenido. **Una sola parada** del tabulador en la barra: la pestaña activa lleva `tabIndex={0}` y las demás `-1` |

- Las pestañas deshabilitadas se saltan. Si la activa no está entre las habilitadas, la primera habilitada lleva el `tabIndex={0}`, para que la barra siga siendo alcanzable (`indiceConParada`, pura).
- `Tabs` pasa a ser `"use client"` (usa `useId` y una referencia a la barra). Los 19 usos ya están dentro de componentes de cliente.

**Enlace con el panel.**

- `Tabs` suma `idBase?: string` y `etiqueta?: string` (nombre de la barra, `aria-label`).
- Con `idBase`, cada pestaña lleva `id={`${idBase}-tab-${id}`}`, y la activa lleva además `aria-controls={`${idBase}-panel`}`. Las demás no: solo existe el panel de la activa.
- Sin `idBase`, los ids salen de `useId` y no hay `aria-controls`.
- Componente nuevo `TabPanel({ idBase, activa, children, className })` en el mismo archivo: `<div role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${activa}`}>`.
- **Sin `tabIndex` en el panel.** El patrón lo pide solo si el panel no empieza con algo enfocable, y en esta app todos empiezan con controles o con un título seguido de controles. Así no se suma una parada vacía del tabulador en cada pantalla.

**Adopción en las 19 pantallas** (mecánica, T2). Cada una pasa un `idBase` literal único y envuelve su contenido en `TabPanel`. Si el componente puede aparecer dos veces en la misma página, el `idBase` sale de `useId`.

- `compras/dialogo-correo-sa.tsx`, `proveedores/detalle-proveedor.tsx`;
- `planificacion/proyeccion/proyeccion-panel.tsx` y `aprobacion-tab.tsx`;
- `planificacion/curvas-estacionalidad/curvas-panel.tsx`, `venta-stock/venta-stock-panel.tsx`, `mesa/mesa-panel.tsx`, `seguimiento/seguimiento-panel.tsx`;
- `maestros/marcas/marcas-panel.tsx`, `arbol/catalogos/catalogos-panel.tsx`, `arbol/arbol-panel.tsx`, `estacionalidad/estacionalidad-panel.tsx`, `agrupacion-gmle/agrupacion-gmle-panel.tsx`, `intercompany/intercompany-panel.tsx`, `tiendas/tiendas-panel.tsx`, `precios-objetivo/precios-objetivo-panel.tsx`;
- `administracion/ia/ia-panel.tsx`, `compras/flujo/flujo-panel.tsx`, `compras/agrupadores/agrupadores-panel.tsx`.

Si en alguna el contenido de la pestaña no es un bloque contiguo que se pueda envolver, se deja sin `idBase` y se anota como excepción, con su motivo, en la prueba estática de R-2.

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
| Cualquiera dentro | Esc | Cierra y vuelve al resumen (ya existe) |
| Cualquiera dentro | Tab | Pasa al control siguiente, como hoy. **Nuevo:** si el foco sale del componente, la lista se cierra (`focusout` con `relatedTarget` fuera del `<details>`), así no queda abierta tapando la barra |

- Las casillas siguen siendo paradas del tabulador: es el comportamiento del grupo de casillas y no se cambia.
- La navegación usa `siguienteIndice` con `ciclico: false`.
- *Descartado:* convertirlo en un `listbox` con `aria-multiselectable` (se pierde la casilla nativa y el soporte en los lectores es más pobre) o en un menú de `menuitemcheckbox` (más código para un solo uso).

### 3.6 Componente `Ayuda` (M7, el componente) y dónde se usa primero

#### 3.6.1 El componente: `src/components/ui/ayuda.tsx` (nuevo, `"use client"`)

Un botón que, con clic, toque, Enter o Espacio, abre un recuadro con una definición. **Solo texto**: no lleva enlaces ni botones, así que el foco se queda en el botón y no hay que gestionarlo.

```ts
Ayuda({ titulo, children, disparador, etiqueta, className }: {
  titulo: string;            // título del recuadro; también arma el nombre accesible del «?»
  children?: ReactNode;      // la definición (texto); puede faltar si basta el título (rótulo completo)
  disparador?: ReactNode;    // si viene, el botón muestra esto (p. ej. el rótulo de la fila) en vez de «?»
  etiqueta?: string;         // nombre accesible del «?»; por defecto «Qué es: {titulo}»
  className?: string;
})
```

| Pieza | Diseño |
|---|---|
| Recuadro | Un `div` con **`popover="auto"`** (API nativa del navegador), colocado en el DOM **justo después del botón**, así el orden de lectura no cambia. Sube a la capa superior y **no lo recorta** el contenedor que desplaza (la matriz, la tabla), que es lo que impide usar un recuadro con `position: absolute`. Contenido: el título en `font-medium` y debajo el texto. `w-max max-w-[min(20rem,calc(100vw-1rem))] rounded-md border border-borde bg-superficie p-3 text-sm text-tinta shadow-lg` |
| Posición | Al abrir (evento `beforetoggle`), `posicionAyuda` (pura) calcula `top` y `left` fijos a partir del rectángulo del botón: debajo y alineado a su izquierda; arriba si abajo no cabe; ajustado para no salirse de la ventana (8 px de margen). Se anula el centrado del navegador con `m-0` e `inset-auto` |
| Abrir y cerrar | El botón lleva `popoverTarget` (abre y cierra con el mismo toque). Cierran también Esc y el toque fuera (nativos de `popover="auto"`, que además cierra cualquier otra `Ayuda` abierta) y desplazar la página o cambiar el tamaño de la ventana, porque la posición es fija (escucha mientras está abierto) |
| Estado accesible | El botón lleva `aria-expanded` sincronizado con el evento `toggle` del recuadro y `aria-controls` con su `id` (`useId`) |
| Botón «?» | `inline-flex h-5 w-5 items-center justify-center rounded-full border border-borde text-xs font-semibold text-tinta-suave hover:bg-neutro-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:h-11 tactil:w-11`: las mismas clases del «?» local de hoy. `aria-label` = `etiqueta` |
| Botón con `disparador` | `text-left underline decoration-dotted underline-offset-2`, `block w-full tactil:min-h-11`. **Sin `aria-label`**: su nombre es el texto visible (WCAG 2.5.3) |
| Sin la API `popover` | Si el navegador no la tiene, el recuadro se muestra en línea debajo del botón (un estado `abierta` en vez de `popover`). El recuadro nace oculto con `hidden [&:popover-open]:block data-[abierta]:block`: en un navegador viejo el selector `:popover-open` se descarta entero y el recuadro sigue oculto hasta que se abre a mano |
| Ratón | **No se abre al pasar el ratón** (pregunta 5). El `title=` que reemplaza se quita, para no tener dos globos |

#### 3.6.2 Primeros usos

1. **Registro de compras, «?» del viaje activo** (`barra-viaje-activo.tsx:56-90`, variante `compacta`). El botón y el párrafo locales se cambian por `<Ayuda titulo="Viaje activo">{TEXTO_AYUDA_VIAJE_ACTIVO}</Ayuda>`. El selector sigue con `aria-describedby` apuntando al recuadro, que está en el DOM aunque oculto. Se quita el estado `ayudaAbierta` y la fila `order-last col-span-full` del párrafo. El error del viaje sigue donde está. Abrir la ayuda ya no mueve la rejilla: el recuadro flota. Viajes y embarques sigue con la franja (no cambia).
2. **Rótulos de la matriz de una fila del Flujo** (`compras/tabla-matriz.tsx:108-115`). Cada rótulo con `ayuda` o con `etiquetaCorta` (§3.8) se vuelve el `disparador` de una `Ayuda` con `titulo` = rótulo completo y el texto = `ayuda`. Se quita `title={f.ayuda}` del `th`. Los rótulos sin una ni otra quedan como texto. Así la definición de cada magnitud se lee también con el dedo, que es lo que M5 y M7 pedían para la matriz.

Lo que **no** se cambia en esta tanda: los `title=` de las celdas (avisos de «vencidas ⚠», «sin registrar»…), los de los encabezados de `DataTable` y de Proyección, y los párrafos fijos de las pantallas (M7, resto, §12).

### 3.7 Celular: botón ☰ (M11)

- Se saca a un componente presentacional nuevo, **`BotonMenu`** (`src/components/layout/boton-menu.tsx`), para poder probarlo con `renderToStaticMarkup` sin los ganchos de navegación de `AppShell`.
- Clases: `inline-flex h-11 w-11 items-center justify-center rounded-md border border-borde text-lg text-tinta hover:bg-neutro-suave focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca`. 44 px siempre: el botón solo se ve por debajo de 1024 px (`lg:hidden`) y la cabecera mide 56 px (`h-14`).
- `aria-label="Abrir menú"`, `aria-expanded={abierto}` y `aria-controls="menu-principal"`. El `<aside>` del menú (`sidebar.tsx`) gana `id="menu-principal"`.
- **Foco.**
  - Al abrir, el foco pasa al primer enlace del menú («Vector Two, inicio»).
  - Al cerrar con Esc o tocando el fondo, vuelve al botón ☰.
  - Al cerrar porque se tocó un enlace, no se mueve: lo lleva la navegación.
  - `onCerrar` de `Sidebar` pasa a recibir `devolverFoco: boolean`, y `AppShell` guarda una referencia al botón.

### 3.8 Celular: columna fija de 120 px en la matriz de Compras (M11, con M5)

- `tabla-matriz.tsx:91` y `:111`: `w-44 min-w-44 max-w-52` pasa a **`w-30 min-w-30 max-w-30`** por debajo de 768 px. Desde 768 px queda igual (`md:w-64 md:min-w-64 md:max-w-72`). En un celular de 390 px (358 px de tabla, descontado el margen de la página) los meses pasan de 182 a 238 px visibles.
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
6. Una línea suave: viaje (código, enlace), entregas (`textoEntregas`) y origen; debajo, los embarques como insignias enlazadas, si hay.
7. Avisos: las mismas insignias de la columna Avisos, si hay.
8. Con «Más columnas»: el último cambio y quién creó la compra.

**Orden en el celular.** Sin encabezados no hay dónde tocar para ordenar. Encima de las tarjetas (`md:hidden`), si hay `onOrdenar`:

- un `Select` «Ordenar por» con las columnas ordenables, en el orden de la tabla (las de «Más columnas» solo si se ven). Sale de una función pura `opcionesOrden(columnas)` que lee las mismas definiciones de columna que la tabla, así las claves no se pueden desalinear. Sin orden elegido, muestra «Orden de la lista» (deshabilitada).
  - Elegir una columna llama a `onOrdenar(clave)`, que hoy ordena ascendente (`siguienteOrdenCompras`).
- Un `Button` secundario «▲ Ascendente» o «▼ Descendente», con `aria-label="Invertir el orden"`, que llama a `onOrdenar(clave actual)` (invierte el sentido). Deshabilitado sin orden.

**Totales en el celular.** Si llega `totales` (§3.3), una línea encima de las tarjetas: «71 compras · 12 400 u · 3 100 recibidas · USD 12 300 · PEN 4 500», con «(sin 3 canceladas)» si corresponde.

**Fuera:** el detalle de una compra y «Nueva compra» en el celular siguen como están (§12).

### 3.10 A4, lo que falta: queda fuera

El informe proponía dar color solo a «las celdas que crucen un umbral (p. ej. el primer mes en quiebre, o el saldo más alto)». No entra en esta tanda (decisión 449), por tres razones:

1. **Lo principal ya se ve.** Desde la `0.26.2` la franja de «Señal» marca mes a mes dónde empieza la falta y dónde el quiebre (con trama), con una sola leyenda. Pintar además la cifra de saldo de ese mes repite la misma señal en otro renglón.
2. **Elegir el umbral es una regla de lectura, y es de Javier.** «El saldo más alto» existe siempre, también en una fila sana, así que pintaría una celda en todas las filas y el color volvería a no señalar. «Primer quiebre», «saldo sobre X % de la venta» o «más de N meses» son criterios distintos. Ninguno está definido, y el informe no vio datos reales (§6 del informe).
3. **El código es chico, pero no es neutro.** Marcar una celda en `matriz.ts` son pocas líneas. Elegir cuál se marca es decidir qué es urgente para el comprador, y eso no se resuelve con un valor por defecto del arquitecto.

Queda como pregunta 7. Si Javier define el umbral, entra como parche aparte, con su prueba, sin tocar el cálculo del flujo.

## 4. Accesibilidad (resumen)

| Punto | Criterio |
|---|---|
| Regiones que desplazan | `role="region"`, nombre y `tabIndex={0}` (WCAG 2.1.1) |
| Foco bajo encabezados o pies fijos | `scroll-padding` del alto fijo en cada contenedor (2.4.11) |
| Encabezados de fila | La primera columna de la Matriz, de Por línea y de sus pies pasa a `<th scope="row">`: el lector anuncia el nombre de la fila con cada cifra |
| Pestañas | Una parada del tabulador, flechas, Inicio y Fin; `aria-controls` y `role="tabpanel"` con `aria-labelledby` (patrón WAI-ARIA Tabs, activación manual) |
| Selección múltiple | Casillas nativas, flechas como atajo, Esc vuelve al resumen y se cierra al salir el foco |
| Ayuda | Botón con `aria-expanded` y `aria-controls`; el «?» con `aria-label` «Qué es: …»; con rótulo visible, el nombre es el rótulo (2.5.3); el recuadro va en el DOM justo tras el botón; Esc lo cierra; 44 px en táctil |
| Botón ☰ | 44 px, `aria-expanded`, `aria-controls`, foco al menú al abrir y de vuelta al cerrar con Esc o con el fondo |
| Tarjetas | Lista con nombre «Compras»; el número de compra es el enlace y el primer elemento de cada tarjeta; nada se comunica solo con color (los estados van en texto, como en la tabla) |
| Contraste | Solo tokens del tema, ya en AA (360) |

## 5. Qué ve cada rol

Nadie gana ni pierde acceso a datos ni a acciones.

- **Planner, admin y gerente de compras:** Proyección con encabezado, primera columna y totales fijos; pestañas con flechas en toda la app.
- **Comprador:** el ☰ a 44 px, la matriz de una fila del Flujo con 120 px de rótulo y definiciones con un toque, y el Registro en tarjetas en el celular. El Registro y los Totales por grupo con su fila de totales.
- El costo del pie del Registro ya lo ve cada rol en cada fila.

## 6. Pruebas (R-*)

vitest en node, sin DOM: `renderToStaticMarkup` y funciones puras, como `tests/ui.kit-ux.test.ts`. **No se añaden dependencias.** Archivo nuevo `tests/ux5.kit.test.ts` (R-1 a R-6 y R-9) y `tests/ux5.pantallas.test.ts` (R-7, R-8, R-10 y R-11).

1. **R-1 Teclado puro.** `siguienteIndice(total, actual, tecla, { deshabilitados, ciclico })`:
   - → y ← cíclicos (de la última a la primera y al revés); ↓ y ↑ sin vuelta con `ciclico: false` (en el borde devuelve el mismo índice);
   - Inicio y Fin; salta deshabilitados; todas deshabilitadas → `null`; otra tecla → `null`.
   - `indiceConParada(items, activa)`: la activa habilitada; si está deshabilitada o no existe, la primera habilitada.
2. **R-2 `Tabs` y `TabPanel`.**
   - Render: la activa con `tabindex="0"` y `aria-selected="true"`, las demás con `tabindex="-1"`; con `idBase`, ids `idBase-tab-<id>` y `aria-controls` solo en la activa; sin `idBase`, ningún `aria-controls`; `etiqueta` como `aria-label` del `tablist`.
   - `TabPanel`: `role="tabpanel"`, `id` `idBase-panel` y `aria-labelledby` la pestaña activa; sin `tabindex`.
   - Estática: cada archivo de `src/` que importa `Tabs` le pasa `idBase` y pinta `TabPanel` con el mismo valor, salvo las excepciones listadas con su motivo.
3. **R-3 `SelectMultiple`.** Render: siguen el `<details>`, el `<summary>` con `aria-labelledby` y las casillas nativas dentro del `role="group"`. Función pura de la tecla (`accionTeclaSelect`): ↓ y ↑ desde el resumen abren y dan la primera o la última opción; dentro, sin vuelta; Inicio y Fin; Esc cierra y da «resumen»; con «Limpiar selección» presente, cuenta como la última opción.
4. **R-4 `Ayuda`.**
   - Render del «?»: botón con `aria-label` «Qué es: Viaje activo», `aria-expanded="false"`, `aria-controls` igual al `id` del recuadro y `popovertarget` igual a ese `id`; recuadro con `popover="auto"`, la clase que lo oculta, el título y el texto, inmediatamente después del botón.
   - Con `disparador`: el botón muestra el rótulo, **sin** `aria-label`.
   - Sin `dangerouslySetInnerHTML` en el archivo (estática).
   - `posicionAyuda`: abajo y alineado; arriba si abajo no cabe; ajustado al borde izquierdo y al derecho; recuadro más ancho que la ventana → `left` = 8.
5. **R-5 `DataTable`.**
   - Sin `encabezadoFijo` ni `pie`, el HTML es el de hoy (el contenedor sigue con `overflow-x-auto`, sin `role` ni `tabindex`).
   - Con `encabezadoFijo`: contenedor con `role="region"`, `aria-label`, `tabindex="0"`, `md:max-h-` y `md:scroll-pt-12`; `<thead>` con `md:sticky md:top-0`; cada `th` con `bg-neutro-suave`.
   - Con `pie`: `<tfoot>` con una fila; primera celda `<th scope="row">` (con «Total» si la columna no trae `pie`); la celda de una columna `fija` lleva la clase fija; con `encabezadoFijo`, el `<tfoot>` lleva `md:sticky md:bottom-0` y el contenedor `md:scroll-pb-12`.
   - Sin `<tfoot>` mientras `cargando` o sin filas.
   - Tipos: `encabezadoFijo` sin `etiqueta` no compila (prueba de tipos con `// @ts-expect-error`).
6. **R-6 Totales puros.**
   - `totalDeGrupos`: con grupos de prueba, cada suma es la suma de los grupos, y es igual a la suma de las filas de la lista de partida en los tres niveles. Cuenta todos los grupos aunque se pinten menos.
   - `totalesCompras`: deja fuera las `cancelada` de unidades, recibidas y costo y las cuenta aparte; suma el costo por moneda sin mezclar USD y PEN; con la lista vacía, todo en cero y `costo` vacío.
   - Render del pie de Totales por grupo con el IMI «—» y su texto para el lector, y del pie del Registro con «sin N canceladas» solo si hay.
7. **R-7 Proyección.**
   - Matriz (`TablaMatriz` de Proyección, con datos de prueba): contenedor con las clases y la región «Matriz de la proyección»; la fila Compañía **dentro del `<thead>`** con su nombre en `th scope="row"`; las filas de género, mundo y línea en el `<tbody>` con su nombre en `th scope="row"` fijo y el fondo opaco de su nivel (`fondoNivel`); ninguna celda fija con fondo `/60`.
   - Por línea (`TablaFilas`): encabezado y pie fijos; pie con `bg-neutro-suave` sin `/60`; primera columna en `th scope="row"` fija, con `bg-marca-suave` en la fila seleccionada; las filas a todo el ancho con su `div` `sticky left-0`; `md:scroll-pb-32` en el contenedor.
   - Siguen en verde `tests/proyeccion.render.test.ts`, `tests/proyeccion.crecimientos-render.test.ts` y `tests/proyeccion.ia-columnas.test.ts`, ajustadas solo donde cambia el marcado a propósito (`td` → `th scope="row"`, la fila Compañía en el encabezado).
8. **R-8 Matriz de Compras en el celular.**
   - `TablaMatriz` de Compras: la columna fija con `w-30 min-w-30 max-w-30` y `md:w-64`.
   - Con un detalle de prueba (subflujo y resto incluidos): toda fila con rótulo de más de 20 caracteres trae `etiquetaCorta` de 20 o menos sin contar la marca; ninguna corta es igual a la completa cuando la completa pasa de 20.
   - Render: una fila con `ayuda` pinta la `Ayuda` con el rótulo completo como título, la corta en `md:hidden` y la completa en `hidden md:inline`, y su `th` ya no lleva `title`; una fila sin `ayuda` ni corta queda como texto.
   - No cambia ninguna celda: las `celdas` de `filasMatrizDetalle`, `filasMatrizSubflujo`, `filasMatrizResto` y `filasMatrizTotales` son iguales antes y después (comparación con los datos fijos de las pruebas de hoy).
9. **R-9 Botón ☰.** `BotonMenu`: `h-11 w-11`, `aria-label="Abrir menú"`, `aria-expanded` según `abierto` y `aria-controls="menu-principal"`. Estática: el `<aside>` de `sidebar.tsx` lleva `id="menu-principal"`; Esc y el fondo llaman a `onCerrar(true)` y el enlace a `onCerrar(false)`.
10. **R-10 Tarjetas del Registro.**
    - Render de `ListaCompras` con tres compras de prueba: la tabla dentro de `hidden md:block`; un `<ul aria-label="Compras">` con `md:hidden` y un `<li>` por compra, cada uno con el enlace al detalle como primer elemento, el rótulo de la etapa en texto, unidades, recibidas y costo.
    - «Cargando…» y el vacío aparecen **una sola vez** en el HTML.
    - `opcionesOrden` devuelve las mismas claves ordenables de la tabla, en su orden, con «Último cambio» solo con «Más columnas».
    - El selector y «Invertir el orden» solo con `onOrdenar`; «Invertir» deshabilitado sin orden.
    - Con `totales`, la línea de totales encima de las tarjetas.
11. **R-11 Primeros usos de `Ayuda` y nada roto.**
    - `BarraViajeActiva compacta` usa `Ayuda` (estática: ya no tiene `ayudaAbierta` ni su propio botón «?»), el selector conserva `aria-describedby` hacia el recuadro y Viajes y embarques sigue con la franja.
    - Siguen en verde, ajustadas solo donde esta ficha cambia el marcado a propósito: `tests/ui.kit-ux.test.ts`, `tests/ux.tanda1.test.ts`, `tests/ux3.barra-filtros.test.ts`, `tests/ux3.registro.test.ts`, `tests/compras.pantalla.render.test.ts`, `tests/compras.lista.orden-filtro.test.ts`, `tests/compras.pantalla.oc-linea-tiempo.test.ts` y `tests/compras.correo-sa.pantalla.test.ts`. QA busca con `grep` cualquier otra prueba que lea el marcado de `Tabs`, `DataTable`, `ListaCompras`, `TablaMatriz` o el botón del menú.

## 7. Seguridad

- **No toca datos.** Ninguna ruta, ningún guard, ninguna consulta, ningún campo de la API, ninguna migración. Los totales nuevos se calculan en el navegador sobre filas que la pantalla ya recibió y ya muestra.
- **Sin HTML inyectado.** `Ayuda` recibe nodos de React con textos del código, nunca `dangerouslySetInnerHTML` (R-4).
- **Política de contenido.** Ningún manejador dentro del HTML: los eventos los pone React, así que es compatible con `script-src-attr 'none'` (S-04, `0.28.2`). `popover` y `popovertarget` son atributos, no scripts. QA mira la consola de la CSP en el recorrido.
- **Por qué no pasa por `seguridad`:** la regla de esta ficha es lanzarlo si se toca algo de datos, y no se toca nada. Si durante la construcción alguna tarea necesitara un dato nuevo de la API, se para y se lanza `seguridad` (sonnet) sobre ese cambio.

## 8. Compatibilidad

- **UX 3:** la barra de filtros, «Más filtros», las etiquetas y la medida de 768 px del Registro no cambian. La ayuda del viaje activo pasa a flotar: deja de empujar la rejilla al abrirse. La primera compra sigue a la misma altura porque el encabezado fijo no suma alto.
- **07k E2** (en paralelo): choque posible en `tabla-filas.tsx` y `linea-tab.tsx` (chip «Cambió» y Historial). Quien cierre segunda rebasa. Las clases de §3.2.2 no dependen de E2.
- **08i y 08h:** el Registro conserva sus columnas, su orden y su «Mostrar más»; las tarjetas muestran los mismos rótulos de etapa y del correo a SA.
- **Viajes y embarques:** sin cambios (la franja del viaje activo sigue igual).
- **Las demás tablas con `DataTable`:** sin cambios mientras no pidan `encabezadoFijo` o `pie`.
- **Navegadores:** `sticky` en `<thead>` y `<tfoot>`, `popover` y las unidades `cqw` están en Chrome, Edge, Firefox y Safari actuales. QA lo comprueba en Chromium y, si el entorno lo permite, en WebKit. Si no, queda como paso del hito en el iPhone o el iPad de Javier (§14).

## 9. Plan de construcción por tareas

Sin `datos` ni `backend`: no hay migración ni API. Sin `seguridad` (§7). Conviene una revisión del `arquitecto-revisor` (opus) antes de construir, como pide CLAUDE.md para fichas grandes. Esta es mediana: Javier decide si se hace.

**Un solo bloque y una publicación.** T1, T3, T4 y T7 no comparten archivos y pueden ir en paralelo. T2, T5, T6 y T8 dependen de ellas. T5 va al final del bloque de pantallas por el choque posible con 07k E2.

| Tarea | Agente | Qué entra | Prueba | Depende de |
|---|---|---|---|---|
| **T1** | `frontend` | `src/components/ui/teclado.ts` (`siguienteIndice`, `indiceConParada`). `Tabs` con `"use client"`, flechas, parada única, `idBase`, `etiqueta` y `TabPanel`. `SelectMultiple` con flechas y cierre al salir el foco (`accionTeclaSelect`) | R-1, R-2 (render), R-3 | — |
| **T2** | `frontend` | Adopción de `idBase` y `TabPanel` en las 19 pantallas de §3.4, con las excepciones anotadas | R-2 (estática) | T1 |
| **T3** | `frontend` | `src/components/ui/ayuda.tsx` con `posicionAyuda`, cierre al desplazar y su modo sin `popover`. Primer uso: el viaje activo compacto | R-4, R-11 (viaje activo) | — |
| **T4** | `frontend` | `src/components/ui/tabla-fija.ts`. `DataTable` con `encabezadoFijo` (tipo discriminado) y `Columna.pie`. `totalDeGrupos` y `totalesCompras`. Usos de §3.3: lista del Flujo, Totales por grupo (con pie) y la tabla del Registro (con pie, prop `totales` desde `registro-panel.tsx`) | R-5, R-6 | — |
| **T5** | `frontend` | Proyección: Matriz (§3.2.1, con `fondoNivel` y la fila Compañía en el encabezado) y Por línea (§3.2.2) con las clases de T4. Ajuste de las pruebas de render de Proyección | R-7 | T4 |
| **T6** | `frontend` | Matriz de Compras: `etiquetaCorta` en los constructores de `matriz.ts`, columna de 120 px, aclaración corta de «Magnitud» y rótulos con `Ayuda` | R-8 | T3 |
| **T7** | `frontend` | `BotonMenu`, `id="menu-principal"`, `onCerrar(devolverFoco)` y el foco al abrir y al cerrar | R-9 | — |
| **T8** | `frontend` | Tarjetas del Registro (§3.9): `TarjetaCompra`, `EstadoCompra` común, `opcionesOrden`, selector e «Invertir el orden», línea de totales, cargando y vacío una sola vez | R-10 | T4 (`totales` y `lista-compras.tsx`) |
| **T9** | `qa` | R-1 a R-11 en verde. Recorrido manual a 390, 768 y 1366 px de ancho: §14 pasos 1 a 10. Teclado sin ratón en Proyección, Flujo, Mesa y el Registro. Foco no tapado al tabular en Por línea. Chromium y, si se puede, WebKit. Consola sin avisos de la CSP | Informe apto | T2, T5, T6, T7, T8 |
| **T10** | `pruebas` (haiku) | Pruebas integrales según `docs/pruebas/plan-integral.md` | VERDE | T9 |
| **T11** | `documentador` | PLAN (cabecera de versión), bloque «Estado» del informe de UX (M3, M4, B4, M11 y el componente de M7 resueltos; A4 con su porqué), DECISIONES (440 a 450, o la siguiente libre), CHANGELOG, sección AL del checklist (a partir de §14) y `APP_VERSION` con la siguiente libre `· UX 5` | — | T10 |

`npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` antes de cada commit. Nada de esto toca rutas ni la carga de Next. Si una tarea tuviera que tocar algo de Next (navegación, `loading.tsx`), primero se lee la guía de `node_modules/next/dist/docs/` (AGENTS.md).

## 10. Decisiones propuestas (provisionales; se registran al construir)

- **440 · Kit de tabla fija: clases comunes en `src/components/ui/tabla-fija.ts`, `encabezadoFijo` en `DataTable` (contenedor con alto máximo y desplazamiento propio, `<thead>` fijo) y `pie` por columna (`<tfoot>`), solo desde 768 px.** Con encabezado fijo, la tabla es una región con nombre que recibe el foco, y lleva `scroll-padding` para que el foco no quede tapado. Las celdas fijas tienen fondo opaco y sus líneas van como sombra interior. *Por qué:* un encabezado solo queda fijo dentro de un contenedor que desplace en vertical. Una sola fuente de clases hace que Proyección y `DataTable` fijen igual. En el celular, un desplazamiento dentro de otro atrapa el dedo. *Descartado:* fijar contra la página moviendo el desplazamiento horizontal (rompe la columna fija) y clonar el encabezado con JavaScript (se desalinea y duplica lo que oye el lector).
- **441 · La Matriz y Por línea de Proyección no pasan a `DataTable`: usan las clases de la 440.** La primera columna pasa a `<th scope="row">`. La fila Compañía va en el `<thead>` y queda fija con el encabezado. El pie de Por línea queda fijo abajo. *Por qué:* encabezado de dos renglones, árbol plegable, celdas que se editan en línea y filas a todo el ancho son cosas que `DataTable` no hace, y migrarlas es más riesgo que ganancia. La fila Compañía es el total de la Matriz. *Descartado:* migrar a `DataTable` y mover Compañía a un pie (cambia dónde la busca el planner desde 07).
- **442 · Totales al pie en Compras: Totales por grupo suma todos los grupos (el IMI no se suma) y el Registro suma toda la lista filtrada sin las canceladas, con el costo por moneda.** *Por qué:* M4. La suma de los grupos es la suma de las filas, así que no hay regla nueva. Las canceladas no son compra y, sumadas, inflan unidades y costo. Sumar monedas distintas no tiene sentido. *Descartado:* sumar solo la tanda que se ve (cambia al pulsar «Mostrar más»), recalcular un IMI total en la tabla (otra cifra para lo que ya está arriba) y convertir monedas.
- **443 · `Tabs` sigue el patrón WAI-ARIA con activación manual:** flechas cíclicas, Inicio y Fin, una sola parada del tabulador, Enter o Espacio para abrir, y `aria-controls` y `TabPanel` con `idBase`, adoptados en las 19 pantallas. El panel no lleva `tabIndex`. *Por qué:* varias pestañas cargan datos o escriben la URL al abrirse, y la activación automática dispararía una carga por flecha. Los paneles de la app empiezan con algo enfocable. *Descartado:* activación automática y un `tabIndex` en cada panel (una parada vacía en cada pantalla).
- **444 · `SelectMultiple` sigue siendo un `<details>` con casillas nativas, con flechas como atajo** (sin vuelta), Inicio y Fin, y cierre al salir el foco. *Por qué:* la casilla nativa es lo que mejor anuncia cualquier lector, y hay un solo uso. *Descartado:* `listbox` con `aria-multiselectable` (soporte más pobre) y menú de `menuitemcheckbox` (más código para un uso).
- **445 · `Ayuda` del kit: un botón que abre un recuadro de solo texto con la API nativa `popover`, con posición calculada al abrir, Esc y toque fuera para cerrar y sin abrir al pasar el ratón.** Va en el DOM tras su botón, con modo en línea si el navegador no tiene `popover`. Primeros usos: el viaje activo del Registro (reemplaza el «?» local de la 413) y los rótulos de la matriz de una fila del Flujo (reemplaza su `title=`). *Por qué:* el recuadro tiene que salir del contenedor que desplaza sin que lo recorte, y la capa superior del navegador lo da sin una librería. Solo texto evita gestionar el foco. *Descartado:* un recuadro con `position: absolute` (lo recorta la tabla), un portal propio con gestión de foco (más código para lo mismo) y abrir al pasar el ratón (no existe en táctil y se abre sin querer).
- **446 · En el celular, la columna fija de la matriz de una fila del Flujo mide 120 px, con rótulos cortos de hasta 20 caracteres (sin contar la marca) y el rótulo completo y su definición en la `Ayuda`.** *Por qué:* M11 y M5. La columna de 176 px se comía casi la mitad de un celular de 390 px. Lo que el rótulo corto pierde sigue a un toque. *Descartado:* achicar la letra (B1 pide 12 px como mínimo para datos) y ocultar filas en el celular.
- **447 · El botón ☰ mide 44 px siempre que se ve, con `aria-expanded` y `aria-controls`. El foco pasa al menú al abrir y vuelve al botón al cerrar con Esc o con el fondo, no al tocar un enlace.** *Por qué:* M11 y B4. Solo se ve por debajo de 1024 px, donde 44 px caben en la cabecera de 56. *Descartado:* atar el tamaño a `tactil:` (en una ventana angosta con ratón seguiría en 30 px sin ganar nada).
- **448 · En el celular, el Registro de compras se ve en tarjetas.** Las dos vistas van en el DOM y una se oculta con CSS, como en Proveedores y Llegadas. «Cargando…» y el vacío se pintan una sola vez, y el orden se elige con un selector y «Invertir el orden» que llaman al mismo `onOrdenar`. *Por qué:* cambio de fondo 10. Decidir con CSS evita el desajuste de hidratación de leer el ancho en el navegador, y el patrón ya existe en la app. *Descartado:* elegir la vista con `matchMedia` (parpadeo y desajuste en la primera carga) y una pantalla aparte para el celular.
- **449 · A4, resaltar solo las celdas que crucen un umbral, queda fuera de la tanda.** *Por qué:* la franja de «Señal» ya marca dónde empieza la falta y el quiebre, y elegir el umbral es una regla de lectura que tiene que definir Javier (el «saldo más alto» siempre existe y volvería a pintar todas las filas). *Descartado:* elegir un umbral por defecto en la ficha.
- **450 · La tanda toma la siguiente versión libre al cerrar, como parche, con la etiqueta `· UX 5`:** `0.30.1 · UX 5` si cierra antes que 07k E2, o `0.31.1 · UX 5` si E2 (`0.31.0 · M7 r`) cierra antes. *Por qué:* no suma rutas ni migración (PLAN §5), y la etiqueta sigue la 362: la `0.28.2` ya usó `· UX 4`. Commits `UX:`. Hito en la sección AL del checklist.

## 11. Preguntas para Javier (con el valor por defecto con que se construye mientras no conteste)

Las marcadas **[cambia el diseño]** obligan a rehacer parte de la ficha o de las tareas si la respuesta es distinta del valor por defecto. Las demás cambian un valor, un texto o una regla acotada.

1. **En la Matriz de Proyección, ¿la fila Compañía queda fija arriba junto con el encabezado al bajar?** *Por defecto: sí.* *(Si no, vuelve a ser la primera fila del cuerpo y se va al bajar; cambia una línea de T5 y R-7.)*
2. **¿El encabezado fijo solo desde 768 px de ancho?** En el celular, una tabla con su propio desplazamiento vertical dentro de la página atrapa el dedo. *Por defecto: sí, solo en tablet y escritorio.* *(Si lo quieres también en el celular, se quitan los `md:` de tres clases.)*
3. **El pie de totales del Registro de compras, ¿deja fuera las compras canceladas (y las desestimadas)?** *Por defecto: sí, y lo dice («sin 3 canceladas»).* *(Si las quieres sumadas, cambia una condición de `totalesCompras` y R-6.)*
4. **En el celular, ¿qué datos lleva cada tarjeta de compra?** *Por defecto:* número y OC, proveedor, estado, próximo hito, unidades, recibidas y costo, viaje y entregas, embarques y avisos (§3.9). *(Solo cambia el contenido de la tarjeta.)*
5. **La ayuda «?», ¿se abre solo con clic o toque, o también al pasar el ratón en el escritorio?** *Por defecto: solo con clic o toque.* **[cambia el diseño]** Abrir al pasar el ratón suma tiempos de espera, un modo «abierta por ratón» que se cierra al salir y su prueba, y en táctil no existe.
6. **Pestañas: ¿las flechas solo mueven el foco y Enter abre la pestaña, o las flechas cambian de pestaña directamente?** *Por defecto: mueven el foco y Enter abre*, porque varias pestañas cargan datos al abrirse. *(Cambia una regla acotada de `Tabs` y R-2.)*
7. **¿Quieres que el Flujo resalte una celda concreta, además de la franja de «Señal»? Si sí, ¿cuál?** Por ejemplo, el saldo del primer mes en quiebre. *Por defecto: no en esta tanda* (§3.10). **[cambia el diseño]** Con un criterio tuyo, entraría como parche aparte con su prueba.
8. **Los rótulos cortos de la matriz en el celular (tabla de §3.8), ¿te sirven así?** *Por defecto: sí.* *(Solo cambian textos.)*
9. **¿Llevamos el encabezado fijo también a las otras pestañas de Proyección** (Mensual, Aprobación, Crecimientos, Propuesta IA)? *Por defecto: no en esta tanda*, solo la Matriz y Por línea, que son las que pidió el informe. *(Si sí, es una tarea más con las mismas clases, sin rediseño.)*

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

## 13. Riesgos

| Riesgo | Mitigación |
|---|---|
| `sticky` en `<thead>` o `<tfoot>` falla en algún navegador | Es soporte actual de los cuatro navegadores; QA en Chromium y, si se puede, WebKit; si no, paso del hito en el iPhone o el iPad de Javier. Si fallara, el recurso es fijar cada `th` por renglón con alturas fijas, sin cambiar la API del kit |
| Las celdas fijas transparentan lo que pasa por debajo | Regla de fondos opacos (§3.1.1) y R-7 y R-5 buscan `/60` en celdas fijas |
| El encabezado o el pie fijos tapan el campo con el foco en Por línea | `scroll-padding` en el contenedor y paso de QA tabulando entre celdas |
| Doble desplazamiento incómodo | Solo desde 768 px y con alto casi de pantalla completa (pregunta 2) |
| La adopción de `TabPanel` en 19 pantallas rompe algún diseño | Es solo un `div` envolvente; las excepciones se anotan en R-2 en vez de forzarlas |
| `popover` y la posición fija se desalinean al desplazar | La `Ayuda` se cierra al desplazar o cambiar el tamaño |
| Choque con 07k E2 en `tabla-filas.tsx` | T5 al final del bloque de pantallas; quien cierre segunda rebasa |
| Las dos vistas del Registro duplican ids o anuncios | Cargando y vacío una sola vez; la vista oculta con `display: none` sale del árbol de accesibilidad; R-10 |
| Un rótulo corto cambia el sentido de la fila | El rótulo completo es el título del recuadro; pregunta 8 |

## 14. Criterios de aceptación / hito de prueba

Automáticos: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` (R-1 a R-11) y `npm run build` en verde; QA apto (T9); `pruebas` en VERDE (T10).

**Pasos para la sección AL del checklist.** Aquí no se escribe la sección: la redacta el `documentador` en T11 a partir de esta lista. Solo lectura, sin migración.

1. **Matriz de Proyección.** Como P, en una laptop, abrir Proyección › Matriz con todos los géneros desplegados y bajar: el encabezado de dos renglones y la fila Compañía quedan arriba; desplazar a la derecha: la columna del nombre queda a la izquierda, también en el encabezado.
2. **Por línea.** Abrir una línea con tiendas nuevas: encabezado arriba y los totales (línea, tiendas nuevas y total) abajo, fijos. Desplazar a la derecha: «Agrup. marca» queda fija y el contenido de «meses» de una fila desplegada sigue a la vista. Tabular por las celdas de decisión: ninguna queda tapada por el encabezado ni por el pie.
3. **Compras con totales.** En el Flujo, «Totales por género, mundo y línea» trae una fila «Total · N grupos» al pie (IMI «—»), y la lista del Flujo deja su encabezado arriba al bajar. En el Registro, el pie dice «Total · N compras», con unidades, recibidas y costo por moneda, y «sin N canceladas» si hay canceladas en la lista.
4. **Pestañas con teclado.** En Proyección, con el teclado: Tab llega a la pestaña activa (una sola parada), ← y → recorren las pestañas sin abrirlas, Enter abre la elegida, Inicio y Fin van a la primera y la última. Lo mismo en el Flujo y en la Mesa.
5. **Etapa con teclado.** En el Registro, «Más filtros» › Etapa: ↓ abre y da la primera casilla, ↓ y ↑ recorren, Espacio marca, Esc cierra y vuelve al resumen; tabular fuera la cierra.
6. **Ayuda.** En el Registro, el «?» de «Viaje activo» abre un recuadro con la explicación sin mover los filtros; Esc o tocar fuera lo cierra. En el detalle de una fila del Flujo, tocar «Saldo por comprar (debe llegar)» abre su definición.
7. **Celular, menú.** En un celular, el ☰ se toca con el dedo sin apuntar. Al abrir, el foco está en el menú; Esc (con teclado) o tocar el fondo lo cierra.
8. **Celular, matriz.** En el detalle de una fila del Flujo, la columna de rótulos ocupa poco más de un cuarto de la pantalla, con rótulos cortos («Ingresos», «Posibles (sin OC)»); tocar uno muestra el rótulo completo y su definición.
9. **Celular, Registro.** El Registro se ve en tarjetas con número, proveedor, estado, próximo hito y cifras; «Ordenar por» y «Invertir el orden» cambian el orden; «Mostrar más» sigue funcionando; tocar el número abre la compra.
10. **Safari.** En el iPhone o el iPad (si QA no pudo probar WebKit): pasos 1, 6 y 9.

Además: el pie del menú muestra la versión `· UX 5` que corresponda y no hay errores en la consola. **Validación de negocio (Javier):** que en Proyección ya no se pierde la fila ni la columna al recorrer la Matriz, y que el Registro se puede usar en el celular.
