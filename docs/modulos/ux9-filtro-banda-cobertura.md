# UX 9 · Filtro por banda de IMI en la grilla de Inicio › Cobertura

> **Estado: construida como `0.35.4 · UX 9` (2026-12-13), QA APTO (con tres arreglos, §12) y seguridad APTO sin hallazgos importantes (dos informativos en §11).** **Falta el hito con Javier**, sección **BA** de `docs/pruebas/cowork-checklist.md`. Especificación del `arquitecto` (opus) del mismo día sobre `0.35.3 · REND 1`; esta ficha está puesta al día con lo construido. Lo que se apartó de la especificación está en «Cambios respecto a la especificación» (§10).
>
> - **Solo frontend**: ninguna migración, ninguna ruta ni campo nuevo en `GET /api/cobertura`. Commits `UX 9:`.
> - **Versión: `0.35.4 · UX 9`.** Parche según la regla de las 467 y 491: es un filtro más sobre datos que la grilla ya tiene, no una función nueva.
> - **Decisión: 496** (registrada en `docs/DECISIONES.md`; texto en §8). Siguiente número libre: **497** (la 495 sigue reservada para la 16b, en pausa).
> - **Hito: sección BA** del checklist (la AX es de REND 1, la AY de UX 8 y la AZ queda para la 16b).
> - **Seguridad:** sin superficie nueva. El comprador ya recibe todas las líneas («Mis GM es un filtro, no un permiso»); el filtro es de presentación y vive en la URL.
> - **Nombre.** Es la primera entrega llamada «UX 9».

## 1. Objetivo

Que en la grilla «Cobertura de líneas · IMI a 3 meses» se puedan ver solo las líneas de una o varias bandas de IMI (Quiebre, Bajo, Sano, Exceso). Y que «Ver cobertura», en la línea «fuera de rangos aceptables» del saludo (UX 8), abra la grilla ya filtrada en Quiebre y Exceso. Así las líneas que se ven son exactamente las que forman el porcentaje.

## 2. Modelo de datos

Ninguno. Ni tablas ni migraciones. `VERSION_METODO_COBERTURA` no cambia, porque el cálculo es el mismo.

## 3. Contratos de API

Ninguno. Todo sale de la respuesta de `GET /api/cobertura` que Inicio ya lee una sola vez (`CoberturaInicioProvider`, UX 8 §3.1). No se pide nada más al marcar casillas.

## 4. Diseño

### 4.1 Qué decide la banda de una línea

- **Mes:** el **primero de la grilla, `meses[0]`** (decisión de Javier). Es el mismo mes de `resumenDescuadre`. **No sigue** el selector «Indicador de IMI al cierre de» (`?mes=`): por eso el rótulo del grupo nombra el mes (§4.4).
- **IMI:** el de la línea calculada **con el interruptor «Incluir compras sin OC» de la grilla** (el `calc` que ya pinta las celdas). Si el filtro siguiera otro interruptor, una línea marcada como «Quiebre» podría verse verde en su propia celda de `meses[0]`. Al abrir Inicio, el interruptor está en el defecto de `parametros.llegadas`, que es lo que usa el saludo: ahí coinciden.
- **Banda:** `bandaDe(calc.get(lamina_id)?.imi[0] ?? null, parametros)`, la misma función que usan `indicador` y el saludo. No hay umbrales copiados. Se sigue de ahí que:
  - **∞ («sin venta» con stock) es Exceso**, como en el saludo y en la tarjeta.
  - **Las líneas sin IMI (`null`, «—») no son de ninguna banda.** Con alguna casilla marcada, no se ven. Sin ninguna marcada, se ven, como hoy. Marcar las cuatro **no** equivale a «sin filtro»: muestra las T líneas con IMI, que son el denominador del saludo. Esa diferencia se avisa en la nota (§4.4).
  - Una línea que no está en `calc` cuenta como `null`. No debería pasar, pero así queda definido.
- **Alcance:** el de la grilla (`lineasDelAlcance` según «Mis GM» o «Todas»). El filtro por banda se aplica **después** de género, mundo y búsqueda, y se combina con ellos con «y».

**Coherencia con el saludo (regla R1).** Con el interruptor en el defecto, sin género, mundo ni búsqueda, y con el alcance que deja «Ver cobertura» (§4.5), marcar Quiebre y Exceso deja visibles **exactamente** las líneas que cuentan en N + M del desglose. La fila Total dice «Total (N + M)».

### 4.2 Funciones puras (en `src/components/inicio/vista-cobertura.ts`)

| Función / cambio | Contrato |
|---|---|
| `FiltrosCobertura.bandas: BandaImi[]` | Siempre en el orden de `BANDAS_IMI` y sin repetidas. `[]` = todas. `FILTROS_COBERTURA_VACIOS.bandas = []`. |
| `leerFiltrosCobertura` | Lee `?banda=` separado por comas. `URLSearchParams` lo escribe como `quiebre%2Cexceso` y se leen igual las dos formas. Sin mayúsculas, sin espacios. Los valores desconocidos se ignoran (un `?banda=foo` da `[]`). Las repetidas se eliminan y el orden se normaliza (`exceso,quiebre` da `[quiebre, exceso]`). Con las cuatro marcadas, se quedan las cuatro. |
| `valorBandas(bandas): string \| null` | `null` si está vacío (no se escribe el parámetro). Si no, `bandas.join(",")` en orden canónico. |
| `alternarBanda(bandas, b): BandaImi[]` | Marca o desmarca `b` y devuelve el orden canónico. |
| `filtrarPorBanda(lineas, calc, p, bandas)` | Con `bandas = []` devuelve las mismas líneas, en el mismo orden, «—» incluidas. Si no, solo las que cumplen `bandaDe(imi[0]) ∈ bandas`. |
| `conteoBandasGrilla(lineas, calc, p)` | `Record<BandaImi, number> & { sin_imi: number }` sobre `imi[0]`. Es la cifra que va junto a cada casilla. |
| `hayFiltrosGrilla` | También es verdadera con `bandas.length > 0`. Acepta objetos sin `bandas` (lo trata como `[]`) para no romper las llamadas ni las pruebas que ya hay. |
| `filasGrilla(…, opciones.abrirPorDefecto?)` | Si viene, reemplaza a `lineas.length <= LINEAS_PARA_ABRIR` como defecto de cada subtotal. Lo elegido a mano (`abierto`) sigue mandando. |
| `cambiosVerCobertura(rol): CambiosUrl` y `enlaceVerCobertura(rol): string` | §4.5. |

`filtrarLineas` no se toca: no conoce `calc` ni `p`, y su prueba sigue igual.

### 4.3 Cambios en `CoberturaVista` (`src/components/inicio/cobertura.tsx`)

- `visibles = filtrarPorBanda(filtrarLineas(delAlcance, filtros), calc, p, filtros.bandas)`.
- Los **conteos de las casillas** se calculan con `conteoBandasGrilla` sobre `filtrarLineas(delAlcance, filtros)`, o sea **antes** del filtro por banda. Así cada casilla dice cuántas líneas traería, esté marcada o no.
- **Subtotales y Total.** No cambia nada en `filasGrilla`: suman las líneas visibles, como ya pasa con género, mundo y búsqueda (Σ stock fin ÷ Σ venta promedio, nunca un promedio de IMI). Su IMI es el del conjunto y **puede caer en otra banda**: juntar líneas en quiebre con líneas en exceso puede dar un subtotal verde. Por eso va la nota de §4.4.
- **Plegado.** Con alguna banda marcada, `abrirPorDefecto: true`: todos los subtotales abren, aunque queden más de `LINEAS_PARA_ABRIR` líneas. Quien marca una banda quiere ver *qué líneas* son, y un subtotal plegado, con su IMI de conjunto quizá verde, lo esconde. Sin bandas, la regla de 40 sigue igual. La firma del plegado suma las bandas: `${alcance}|${genero}|${mundo}|${q}|${bandas.join(",")}`. Al cambiar las casillas vuelve el defecto, como con los demás filtros.
- **«Quitar filtros»** limpia también la banda: `cambiar({ genero: null, mundo: null, q: null, banda: null }, "push")`. No toca `mes`, `mio`, `cruce` ni el interruptor, que no son filtros de la grilla (igual que hoy).
- **Texto de vacío.** Sin cambios: con banda marcada, `hayFiltrosGrilla` ya es verdadera y sale «Ninguna línea con este filtro.».
- **Escritura en la URL.** Cada casilla hace `cambiar({ banda: valorBandas(alternarBanda(…)) }, "replace")`. Se usa `replace`, como los chips «Mis GM/Todas» y el mes, para que cuatro clics no dejen cuatro pasos en «Atrás». La entrada desde «Ver cobertura» sí es `push` (§4.5).
- **El indicador no cambia** (tarjetas, «Por comprador», «Por agrupación»): el filtro es solo de la grilla.
- **Excel: no respeta el filtro.** Hoy `hojasCobertura(api, { incluirPosibles, mes })` ya ignora alcance, género, mundo y búsqueda: la hoja `cobertura` lleva todas las líneas y la hoja `indicador`, todo el total. Filtrar solo por banda haría del Excel una mezcla difícil de explicar. Además, quien lo baja puede filtrar las columnas «IMI …» en el propio Excel. El botón y el archivo no cambian. Un Excel con los filtros de pantalla queda fuera de alcance (§7).

### 4.4 Pantalla (los cuatro roles ven lo mismo, cada uno sobre su alcance)

En la fila de filtros de «Cobertura por línea», después de «Buscar línea» y antes de «Quitar filtros», va un `<fieldset>`:

| Elemento | Detalle |
|---|---|
| `<legend>` | «Banda al cierre de {mesPantalla(meses[0])}», p. ej. «Banda al cierre de dic-26», con el estilo del rótulo de `Field` (`text-sm font-medium text-tinta`). Nombra el mes porque no sigue el selector del indicador. |
| 4 casillas, en el orden de `BANDAS_IMI` | Cada una es un `<label>` que envuelve el `Checkbox` del kit, la muestra de color (`CLASE_BANDA[b]`, `aria-hidden`, como en la leyenda), el **nombre visible** y su rango con `rangoLeyenda` («Quiebre (< 2)», «Bajo (2 a < 4)», «Sano (4 a 8)», «Exceso (> 8 o sin venta)») y el conteo en `num text-tinta-suave` («· 12»). La prop `label` del `Checkbox` lleva el mismo texto que se ve, sin el conteo, para que el nombre accesible coincida con el visible. El color nunca va solo: las dos rojas se distinguen por el nombre. |
| Táctil | El `Checkbox` ya trae su área de 44 × 44 px (`tactil:-m-3 tactil:p-3`). El `<label>` lleva además `tactil:min-h-11` e `inline-flex items-center gap-2`, así que todo el rótulo marca y desmarca. |
| Diseño | `flex flex-wrap gap-x-4 gap-y-1`. El fieldset es `w-full` en el celular y del ancho de su contenido desde `sm:`. A 375 px las casillas bajan de renglón (dos por renglón como mucho) **sin scroll horizontal**. |
| Nota (solo con alguna banda marcada) | En `text-xs text-tinta-suave`, bajo la fila de filtros (no dentro del fieldset; ver §10): «Solo líneas con IMI en {mes}: las «—» se ven sin banda marcada. El Total y los subtotales suman solo las líneas que se ven, y su IMI puede caer en otra banda.» |

La leyenda de colores de abajo (`LeyendaSemaforo`) se queda como está. `rangoLeyenda` ya vive en `cobertura.tsx` y se reutiliza.

### 4.5 «Ver cobertura» abre la grilla filtrada (`src/components/inicio/linea-descuadre.tsx`)

- **Destino:** la URL de Inicio con `banda=quiebre,exceso`, sin `genero`, `mundo` ni `q`, y con el `mio` que iguala el universo del saludo:
  - **comprador** (`cuentaSoloSusLineasEnInicio`): `mio` se borra. Su alcance queda en «Mis GM» (`alcanceInicial`) aunque antes hubiera elegido «Todas». Sin combinaciones no ve la línea, así que no hay enlace.
  - **gerente de compras** (`puedeSerResponsableGm` y no comprador): `mio=0`, «Todas», porque su porcentaje cuenta todas las líneas aunque su grilla abra en «Mis GM». Si no tiene combinaciones, `alcanceInicial` ignora el `mio`.
  - **admin y planner:** `mio` se borra (no se les ofrece el chip).
  - `mes` y `cruce` **se conservan**: no cambian qué líneas se ven.
- **`enlaceVerCobertura(rol)`** arma el `href` completo: `/?banda=quiebre%2Cexceso[&mio=0]#cobertura-por-linea`. Abrir con clic central o con Ctrl/Cmd lo abre en otra pestaña ya filtrado. Al cargar, el navegador baja al ancla, que existe también en el esqueleto (`CoberturaCargando` lleva el mismo `id`).
- **Clic normal:** sin `router.push` ni viaje al servidor (decisión 459). El manejador corta el comportamiento por defecto, salvo con tecla modificadora o un botón que no sea el principal. Escribe con `pushState` `consultaCon(location.search, cambiosVerCobertura(rol))` más `#titulo-cobertura`, para que «Atrás» vuelva a la grilla sin filtro, y después hace `scrollIntoView({ block: "start" })` (instantáneo) y pasa el foco al `<h2 id="titulo-cobertura">`, que lleva `tabIndex={-1}` y `outline-none` porque recibe foco por programa, no por teclado. Para no duplicar `escribir` de `src/lib/url/use-parametros-url.ts`, se exporta desde ahí una función que no es hook, `escribirParametros(cambios, modo, { ancla, porDefecto })` (ver §10). El hook `cambiar` pasa a usarla por dentro. `LineaDescuadre` no llama a `useSearchParams`: está fuera del `<Suspense>` de la página.
- `CoberturaVista` relee la URL con `useSearchParams`, que Next actualiza con `pushState`, y la grilla se filtra sin volver a pedir nada. El interruptor (estado local) no se toca.
- Se mantienen la apariencia, el `inline-block whitespace-nowrap` y el área táctil de 44 px del enlace. `ANCLA_COBERTURA` sigue exportada.

## 5. Reglas de negocio (cada una con su prueba vitest)

- **R1. Coherencia con el saludo.** Para cada rol (admin, gerente con `mis_gm`, comprador con `mis_gm`), con el interruptor en el defecto: el conjunto de `lamina_id` de `filtrarPorBanda(lineasDelAlcance(api.lineas, alcance según el destino de §4.5), calcDefecto, p, ["quiebre","exceso"])` tiene tamaño `quiebre + exceso` de `resumenDescuadre(api, rol)` y es igual al de `lineasDeDescuadre(rol, api.lineas)` con `bandaDe(imi[0])` en Quiebre o Exceso.
- **R2.** La banda se decide con `imi[0]` y no con el mes del selector: con `?mes=` distinto del primero, el filtro no cambia.
- **R3.** Bordes con los parámetros por defecto: 1.99 es Quiebre; 2 no; 8 es Sano; 8.01 es Exceso; ∞ es Exceso; `null` no entra con ninguna banda marcada y sí entra sin ninguna.
- **R4.** Sin bandas, `filtrarPorBanda` devuelve la misma lista. Con las cuatro, devuelve solo las líneas con IMI (la cantidad es `indicador(...).total.lineas`).
- **R5.** El filtro sigue al interruptor de la grilla: en el fixture, una línea que pasa de Quiebre a Sano al sumar las compras sin OC sale del filtro «Quiebre» al encender el interruptor.
- **R6.** La URL es canónica y robusta: lo desconocido se ignora, las repetidas se eliminan, el orden es fijo y con la lista vacía no se escribe parámetro.
- **R7.** El Excel no depende de la banda: `hojasCobertura` no recibe filtros, porque su firma no cambia.
- **R8.** Con banda marcada, todos los subtotales abren aunque haya más de 40 líneas, y lo plegado a mano sigue mandando. Sin banda, la regla de 40 no cambia.

## 6. Criterios de aceptación · hito BA

### 6.1 Pruebas (node, `*.test.ts`, `renderToStaticMarkup`)

- `tests/ux9.vista-cobertura.banda.test.ts` (puras):
  - `leerFiltrosCobertura` con `banda` en `quiebre,exceso`, en `quiebre%2Cexceso`, en `exceso,quiebre,exceso`, en `foo`, vacío y con las cuatro.
  - `valorBandas` y `alternarBanda`.
  - R1 a R6 y R8 sobre `tests/cobertura.pantalla.fixture.ts`: añadir líneas con IMI 1.99, 2, 8, 8.01, ∞ y `null` en `meses[0]` si el fixture no las trae.
  - `hayFiltrosGrilla` con `bandas` y sin la clave.
  - `conteoBandasGrilla` (con `sin_imi`).
  - `cambiosVerCobertura` y `enlaceVerCobertura` por rol: comprador sin `mio`, gerente `mio=0`, admin y planner sin `mio`, `genero`, `mundo` y `q` borrados, `mes` y `cruce` conservados, y el ancla al final.
- `tests/ux9.cobertura.banda.render.test.ts`: `CoberturaVista` con `next/navigation` simulado, igual que en `tests/cobertura.render.test.ts`.
  - Sin `banda`: las cuatro casillas desmarcadas, con su nombre y rango visibles, el `<legend>` con el mes de `meses[0]` y sin la nota.
  - Con `banda=quiebre,exceso`: las dos marcadas, la nota visible, «Total (N)» con N igual a quiebre + exceso del fixture, subtotales abiertos y «Quitar filtros» visible.
  - Con una banda que no deja líneas: «Ninguna línea con este filtro.».
  - Cada `<input type="checkbox">` lleva un `aria-label` igual al texto visible de su `<label>` y el `<label>` lleva `tactil:min-h-11`.
- Ajustes:
  - `tests/ux8.linea-descuadre.test.ts`: el `href` deja de ser `#titulo-cobertura` y pasa a `/?banda=quiebre%2Cexceso#cobertura-por-linea` como admin, con `mio=0` como gerente. El resto sin cambios.
  - `tests/cobertura.vista.test.ts`: si hace falta, que `FILTROS_COBERTURA_VACIOS` incluya `bandas: []` y que `filasGrilla` acepte `abrirPorDefecto`.
- `lint`, `tsc`, `vitest` y `build` en verde; `APP_VERSION = "0.35.4 · UX 9"`; CHANGELOG.

### 6.2 Checklist manual (sección BA, solo lectura)

Prerrequisitos: la `0.35.4 · UX 9` publicada; usuarios admin A, comprador C1 con combinaciones y, si lo hay, el gerente G; una laptop y un iPhone o Chrome a 375 px.

1. **Versión.** El pie del menú dice `0.35.4 · UX 9`.
2. **Casillas (A).** En «Cobertura por línea» aparece «Banda al cierre de *mes*» con Quiebre, Bajo, Sano y Exceso, cada una con su color, su nombre, su rango y un conteo. El mes es el primero de la grilla.
3. **Una banda.** Marca solo «Quiebre»: toda celda del primer mes de las líneas visibles es roja y dice menos de 2. La URL lleva `banda=quiebre`. Recarga: sigue filtrado.
4. **Varias.** Suma «Exceso»: aparecen también las rojas rayadas, incluidas las «sin venta». Las líneas con «—» no se ven. Desmarca las dos: vuelve todo, «—» incluidas.
5. **Cuadre con el saludo.** Recarga Inicio sin tocar el interruptor y pulsa «Ver cobertura»: la página baja a la cobertura con Quiebre y Exceso marcadas, los subtotales abiertos y «Total (*n*)», donde *n* = N + M del desglose del saludo.
6. **Atrás.** Pulsa «Atrás» del navegador: la grilla vuelve sin filtro, sin recargar la página.
7. **Mes del indicador.** Cambia «Indicador de IMI al cierre de» a otro mes: la tarjeta cambia, el filtro y su leyenda no.
8. **Combinar y quitar.** Con la banda marcada, elige un género y escribe en «Buscar línea»: se combinan. Los conteos de las casillas cambian con el género. «Quitar filtros» limpia género, búsqueda y bandas.
9. **Nota.** Con alguna banda marcada se lee la nota sobre las «—» y sobre los totales. Sin banda, desaparece.
10. **Excel.** Con una banda marcada, «Descargar Excel» trae todas las líneas, igual que sin filtro.
11. **Comprador C1.** «Ver cobertura» deja «Mis GM» aunque antes hubiera elegido «Todas», y el Total vuelve a cuadrar con su N + M. **Gerente G**, si lo hay: deja «Todas» y cuadra con su N + M.
12. **Celular (375 px).** Las cuatro casillas caben sin scroll horizontal, se tocan sin errar tocando el nombre y el color nunca va sin el nombre.

## 7. Fuera de alcance

- Excel con los filtros de pantalla.
- Filtrar por banda la tarjeta del indicador, «Por comprador» o «Por agrupación».
- Elegir el mes del filtro (Javier decidió `meses[0]`).
- Una casilla para «sin IMI».
- Que «Ver cobertura» reinicie el interruptor (estado local, no en la URL; §9).
- Cambiar los umbrales o las bandas (`parametros.ts`).
- Cualquier cambio en `/api/cobertura`, en el saludo o en el cálculo de su porcentaje.
- El cambio REND 1 que está en el árbol.

## 8. Decisión (496, registrada en `docs/DECISIONES.md`)

**496 · Filtro por banda de IMI en la grilla de Inicio.**
- Varias bandas a la vez, en `?banda=` separadas por comas y en orden canónico. Sin ninguna, todas.
- La banda se decide con `bandaDe` sobre `imi[0]` (`meses[0]`), con el interruptor de la grilla: ∞ es Exceso y las «—» solo se ven sin banda marcada.
- El filtro va después de alcance, género, mundo y búsqueda.
- Los subtotales suman lo visible y, con banda marcada, abren todos.
- El Excel y el indicador no se filtran.
- «Ver cobertura» escribe con `pushState` `banda=quiebre,exceso`, borra género, mundo y búsqueda, ajusta `mio` al universo del saludo (gerente `mio=0`, comprador «Mis GM») y lleva el foco a la sección. Con el interruptor en el defecto, lo visible es exactamente lo que cuenta en el porcentaje.
- Parche `0.35.4 · UX 9`, hito BA.

## 9. Preguntas abiertas para Javier (construidas con su defecto)

Ninguna bloqueaba la construcción. Las tres se construyeron con su valor por defecto; Javier las confirma o las cambia en el hito BA (están en la «Validación de negocio» de la sección).

1. **Subtotales abiertos con banda marcada.** El defecto es que abren todos, aunque Quiebre + Exceso traiga más de 40 líneas, porque un subtotal plegado con IMI de conjunto puede verse verde. ¿Prefieres la regla de siempre (40)?
2. **Interruptor movido.** Si alguien enciende o apaga «Incluir compras sin OC» y después pulsa «Ver cobertura», el filtro sigue el interruptor de la grilla y el Total puede no cuadrar con el saludo, que siempre usa el defecto. El defecto es dejarlo así (al abrir Inicio siempre cuadra). ¿Quieres que «Ver cobertura» vuelva también el interruptor a su posición por defecto? Habría que llevar el interruptor a la URL o al contexto.
3. **Conteo junto a cada casilla.** El defecto es mostrarlo («Quiebre (< 2) · 12»). Si recarga la fila de filtros, se quita sin tocar la lógica.

## 10. Cambios respecto a la especificación

Ninguno cambia lo que el usuario ve ni las reglas de §5; todos son de construcción.

1. **La nota va bajo la fila de filtros, no dentro del fieldset.** Dentro, su largo ensanchaba el fieldset desde `sm:` y empujaba «Quitar filtros» al renglón siguiente. Fuera (`NotaBandas`, en `cobertura.tsx`) se lee igual, justo encima de la grilla, y solo aparece con alguna banda marcada.
2. **Cada casilla lee las bandas de la URL del navegador al hacer clic**, no las del último pintado (`bandasDelNavegador()` en `cobertura.tsx`). Con las del pintado, dos clics rápidos seguidos partían de la misma lista y el segundo borraba el primero. Es la misma razón por la que `cambiar` de `useParametrosUrl` ya leía `window.location.search` al escribir.
3. **`escribirParametros(cambios, modo, { ancla, porDefecto })`** en `src/lib/url/use-parametros-url.ts`, con un objeto de opciones en vez del `ancla?` suelto que sugería §4.5, porque `cambiar` también necesita pasar `porDefecto`. Acepta el ancla con o sin `#` y no escribe nada si ni la búsqueda ni el ancla cambian. El hook `cambiar` la usa por dentro.
4. **`prefetch={false}` en «Ver cobertura».** El `href` apunta a la propia Inicio con otra búsqueda; sin esto, Next la precargaba al pasar el mouse o al entrar en pantalla, un viaje al servidor que nunca se usa porque el clic normal no navega (decisión 459: escribir en la URL sin viaje al servidor; la regla de precarga del kit es la 453).

Además se añadieron `BANDAS_DESCUADRE` (las bandas que forman el porcentaje del saludo), `bandaFiltroDe` (la banda de una línea para el filtro, compartida por `filtrarPorBanda` y `conteoBandasGrilla`) e `ID_TITULO_COBERTURA` (el `id` del `<h2>`, del que sale también `ANCLA_COBERTURA`), todas en `vista-cobertura.ts`.

**Pruebas.** `tests/ux9.vista-cobertura.banda.test.ts` (26, puras) y `tests/ux9.cobertura.banda.render.test.ts` (14, `renderToStaticMarkup`), más los ajustes previstos en §6.1 (`tests/ux8.linea-descuadre.test.ts`, `tests/cobertura.vista.test.ts`, `tests/cobertura.render.test.ts` y el fixture `tests/cobertura.pantalla.fixture.ts`, que suma líneas en los bordes 1.99, 2, 8, 8.01, ∞ y sin IMI) y las dos pruebas estáticas de versión. Corrida del constructor: 558 archivos, 12 019 pruebas en verde y 4 omitidas.

## 11. Hallazgos informativos de seguridad (sin acción)

- **El alcance del comprador es de presentación.** `/api/cobertura` devuelve todas las líneas a los cuatro roles y «Mis GM» las recorta en el navegador. Es el diseño ya documentado de M16 («Mis GM es un filtro, no un permiso») y UX 9 no lo cambia: el filtro por banda trabaja sobre las mismas líneas.
- **`escribirParametros` acepta un ancla libre.** Hoy solo recibe constantes (`ID_TITULO_COBERTURA`). Si algún día se le pasa un valor que venga del usuario o de la URL, hay que validarlo antes.

## 12. Arreglos tras QA

QA dio APTO con cuatro hallazgos menores y una observación; se corrigieron tres antes de publicar:

1. **«Ver cobertura» aterriza en «Cobertura por línea»**, no en el título de la sección. El `<h3>` «Cobertura por línea» lleva `id="cobertura-por-linea"` (`ID_GRILLA_COBERTURA`), `tabIndex={-1}` y `scroll-mt-4`, y recibe el foco; el `href` termina en `#cobertura-por-linea`. Al llegar se ven las casillas Quiebre y Exceso marcadas (antes quedaban ~1200 px más abajo, detrás del indicador y «Por género»). En otra pestaña o al recargar, un efecto de montaje baja al `<h3>` cuando la grilla ya existe. El `<h2 id="titulo-cobertura">` sigue rotulando la sección, sin `tabIndex`.
2. **Toque en táctil:** el área de 44 px del `Checkbox` del kit sobresalía al hueco entre casillas y Chrome desviaba el toque a la vecina. Prop nueva `areaTactil` (por defecto `true`, sin cambio en los otros 51 usos); las casillas de banda usan `areaTactil={false}` y el objetivo de toque es el propio `<label>` (`tactil:min-h-11`).
3. **El `#` ya no se arrastra:** todos los cambios de filtros de la sección (casillas, «Quitar filtros», género, mundo, búsqueda, mes, «Mis GM/Todas», cruce) escriben con `ancla: ""`; solo «Ver cobertura» escribe el ancla. `useParametrosUrl.cambiar` no cambia en las demás pantallas.

Queda como mejora futura (QA, menor de accesibilidad): el `aria-label` de las casillas no incluye el conteo y el cambio de «Total (n)» no se anuncia.

Pruebas tras los arreglos: vitest 558 archivos, 12 023 en verde y 4 omitidas; lint, tsc y build en verde.
