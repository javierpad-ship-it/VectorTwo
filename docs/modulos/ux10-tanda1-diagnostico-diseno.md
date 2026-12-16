# UX 10 · Tanda 1 del diagnóstico de diseño (accesibilidad y arreglos de un día)

> **Estado: construida, QA APTO y seguridad APTO (2026-12-16), como `0.35.5 · UX 10`. Falta el hito BB con Javier.** Los arreglos tras QA (H1 a H7) están en §14; el paso 11 del checklist se corrigió a tres enlaces. Decisiones 497 a 504 registradas en `docs/DECISIONES.md`.
>
> Especificación del `arquitecto` (opus) del 2026-12-15, sobre `0.35.4 · UX 9` (`0b4d0c0`). Fuente: `docs/diagnosticos/2026-12-15-diseno.md`, §5 «Tanda 1», con las capturas y mediciones de `diag-diseno/` (`axe.json`, `recon.json`, `cap/`).
>
> **Ajustada el 2026-12-16** con la revisión independiente del `arquitecto-revisor` (9 hallazgos importantes y 13 menores, sin bloqueantes) y con las respuestas de Javier a las preguntas abiertas. Qué se incorporó y qué se descartó: §12. Respuestas: §13.
>
> - **Solo frontend, sin migración ni rutas nuevas, sin campos nuevos en ninguna respuesta.** M9 cambia textos que arma el servidor (`src/lib/mesa/avisos.ts`, `src/lib/cobertura/insumos.ts` y tres mensajes sueltos, §4.13): cambian textos, no códigos ni formas.
> - **Versión: `0.35.5 · UX 10`.** Es un parche según las reglas de las decisiones 467 y 491: no hay ninguna función nueva visible, solo arreglos de accesibilidad y textos. Commits `UX 10:`.
> - **Decisiones: 497 a 504** (§8). La última registrada es la 496 y la 495 sigue reservada para la 16b, en pausa. **Reservas propuestas: 505 a 508**, para las cuatro decisiones de Javier del 2026-12-15 que se construyen en UX 11 (§11).
> - **Hito: sección BB** del checklist. La última es la BA (UX 9) y la AZ sigue reservada para la 16b.
> - **Construcción en dos lotes** (§9): Lote 1, kit y accesibilidad (M1, M2, B1–B6, B10, A2); Lote 2, formularios y textos (A5, M10, M9). Se publican juntos como `0.35.5`.
> - **Seguridad:** no hay superficie nueva. No cambia ningún guard, ruta ni dato que llegue al navegador.

## 1. Objetivo

Corregir lo que el diagnóstico del 15 de diciembre encontró y no necesita una decisión de fondo de Javier:

- que la banda de IMI de la grilla de Inicio no dependa solo del color;
- que los errores de los formularios de compra lleven el foco y se anuncien;
- que el teclado pueda saltar el menú;
- que los bordes de los controles se distingan;
- que las pantallas no hablen en códigos de módulo ni con nombres de personas;
- cerrar los hallazgos menores de axe y el movimiento reducido.

Lo que sí pide decisión (un solo semáforo, la Mesa, el menú plegable) ya lo decidió Javier. Queda anotado en §11 para UX 11.

## 2. Modelo de datos

Ninguno. Ni tablas ni migraciones. No cambian ni `VERSION_METODO_COBERTURA` ni `VERSION_METODO_FLUJO`.

## 3. Contratos de API

Ninguno nuevo. Ninguna ruta cambia de forma, código HTTP ni guard. Solo cambian los **textos** de algunos avisos que arma el servidor (§4.13.2 y §4.13.3). Sus `codigo` no cambian, así que la pantalla sigue decidiendo por el código.

## 4. Cambios por punto (qué ve cada rol, archivos, cambio concreto)

Los cuatro roles ven lo mismo en todos los puntos, salvo donde se indique. Cada punto lista la decisión registrada que matiza, sus pruebas (detalle en §6.1) y sus pasos del checklist (§6.2).

---

### 4.1 A2 parcial · glifo y nombre de banda en la grilla de Cobertura de Inicio (Lote 1)

**Problema.** Con deuteranopía, una celda de Quiebre (rosa) y una de Sano (verde) se ven del mismo gris: el contraste de luminancia entre los fondos va de 1,01 a 1,09. En el borde, el número no desempata: por la decisión 480, «2.0» sale rojo (1,99) o ámbar (2,00). Y el lector de pantalla lee «6.9» sin la banda.

**Glifos (definitivos por banda: son los del semáforo unificado que Javier decidió el 2026-12-15, §11; UX 11 no cambia el glifo de cada banda. Cómo asigna Compras la banda a cada fila lo decide UX 11, §11.3):**

| Banda | Glifo junto a la cifra | Texto accesible (`sr-only`) | Por qué |
|---|---|---|---|
| Quiebre (< 2) | `▼▼` | «, Quiebre» | Lo más urgente lleva la marca más fuerte. Doblar la flecha de «bajo» la distingue sin inventar otro símbolo ni recurrir a un emoji (los emojis son el problema de B7). |
| Bajo (2 a < 4) | `▼` | «, Bajo» | La flecha de «por debajo» de la decisión 358, tal cual. |
| Sano (4 a 8) | sin glifo | «, Sano» | No hay nada que hacer: el hueco es la señal. En una grilla de más de 200 celdas, un glifo en cada sana sería ruido. |
| Exceso (> 8, «sin venta» y «99+») | `▲` | «, Exceso» | La flecha de «por encima» de la 358. Con el azul de UX 11 queda exactamente como en Compras. |
| Sin IMI («—») | ninguno; el «—» va `aria-hidden` | «sin IMI» | Antes se leía «guion». |

Con acromatopsia, las cuatro bandas se separan solo por el glifo: `▼▼`, `▼`, nada y `▲`. El exceso conserva además su corchete y sus rayas.

**Caracteres:** U+25BC `▼` y U+25B2 `▲`, sin selector de variación. No tienen presentación de emoji por defecto (Compras ya los usa).

**Archivos y cambio:**

- `src/components/inicio/vista-cobertura.ts` (puro):
  - `GLIFO_BANDA: Record<BandaImi, "" | "▼" | "▼▼" | "▲">`, junto a `NOMBRE_BANDA`.
  - `glifoCeldaImi(imi, p): string`: `""` sin banda o en Sano. Usa `bandaDe`, nunca umbrales copiados, así que sigue la decisión 480 (valor real, sin redondear).
  - `lecturaCeldaImi(imi, p): string`: el nombre de la banda (`NOMBRE_BANDA`) o «sin IMI».
  - `claseCeldaImi` y `tituloCeldaImi` no cambian.
- `src/components/inicio/grilla-cobertura.tsx`, celda `imi-…` (líneas 112-118). El `<span>` de la celda pasa a llevar `relative` (ancla el `sr-only` dentro del contenedor que desplaza, como `CifraImi` de `senal.tsx`) y tres partes:
  1. la cifra (`textoImi`), con `aria-hidden` solo cuando es «—»;
  2. el glifo en `<span aria-hidden="true" className="ml-0.5 select-none text-[0.7em]">`, para que copiar y pegar la columna no arrastre flechas;
  3. `<span className="sr-only select-none">, {lectura}</span>` (sin coma cuando la cifra es «—»).

  **Las dos partes añadidas llevan `select-none`.** El `sr-only` sigue siendo texto seleccionable y Chrome y Firefox lo copian: sin `select-none`, pegar la columna en Excel daría «6.9, Sano», que Excel lee como texto. `user-select` no afecta al lector de pantalla. Safari no se pudo comprobar: lo mira el checklist (paso 4). `CifraImi` de `senal.tsx:80-85` tiene el mismo defecto; queda para UX 11 (§7).
- **La clase de la celda está fijada en una prueba:** `tests/cobertura.render.test.ts:216-220` exige `class="num block rounded px-1.5 py-0.5 text-center <banda>"` exacto. Sumar `relative` la rompe; se ajusta el texto esperado (§6.1, «Ajustes»).
- **Ancho de la grilla.** «▼▼», «99+ ▲» y «sin venta ▲» suman cerca de 0,8 em por columna de mes (`whitespace-nowrap`), en 12 o más columnas. El checklist lo mide a 1366 px (paso 2). Si el desplazamiento horizontal crece de forma visible, el glifo baja a `text-[0.6em]` antes de publicar; no se quitan glifos.

  El `title` con el detalle (stock y venta) **se queda**: pasar el detalle a `Ayuda` con toque es de la Tanda 2.
- `src/components/inicio/cobertura.tsx`:
  - `LeyendaSemaforo`: después del nombre de cada banda va su glifo (`aria-hidden`), por ejemplo «Quiebre (< 2) ▼▼». Así la leyenda enseña la clave.
  - Las casillas de banda de UX 9 (`<fieldset>`) llevan el mismo glifo junto a la muestra de color, `aria-hidden`. El nombre accesible de la casilla no cambia.
- Colores: **sin cambios** (`CLASE_BANDA` sigue con el exceso rojo rayado). El azul es de UX 11.

**Decisiones que matiza:**

- La **358**: su vocabulario ▼/▲ se extiende a Inicio y gana el `▼▼` del quiebre.
- La **477**: «cada banda lleva su nombre junto al color» pasa de la leyenda también a cada celda, para el lector de pantalla.
- La **480**: el glifo desempata el «2.0» rojo del «2.0» ámbar.
- **No** toca todavía la línea «el detalle de cada celda de IMI va en `title` nativo» del bloque de M16 (299–316) ni la 466: eso es de la Tanda 2.

---

### 4.2 M1 · «Saltar al contenido» y `<main>` enfocable (Lote 1)

**Problema.** Como admin hacen falta 23 pulsaciones de Tab para llegar al contenido (13 como comprador).

**Archivo:** `src/components/layout/app-shell.tsx`.

- Primer hijo del `<div className="flex min-h-full flex-1">`, **antes** del `<Suspense>` del menú: `<a href="#contenido" inert={menuAbierto} className="…">Saltar al contenido</a>`.
  - Es un `<a>` nativo, no `Link`: es un ancla dentro de la misma página.
  - Clases: `sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:px-4 focus:py-2 rounded-md bg-superficie text-sm font-medium text-marca-oscura shadow-lg focus-visible:outline-2 focus-visible:outline-marca tactil:min-h-11`.
  - El relleno va con `focus:` a propósito: compilando el Tailwind del repo, `.focus\:not-sr-only:focus` emite `padding: 0` después de `.px-4` y `.py-2`, y un `px-4 py-2` sin variante quedaría en 0 al enfocarse.
  - Con el ☰ abierto se vuelve `inert`: el foco ya está atrapado en el menú (decisión 447) y el enlace apuntaría a una columna inerte.
  - `onClick`: `preventDefault()`, `document.getElementById("contenido")?.focus({ preventScroll: true })` y después `traerALaVista`, sin cambiar el `#` de la URL (con `preventScroll` la página no se desplaza dos veces). Las pantallas guardan su estado en la URL (decisión 459) y un `#contenido` se arrastraría a «Atrás».
- `<main>` gana `id="contenido"`, `tabIndex={-1}` y `outline-none`. El foco por programa no dibuja un contorno alrededor de toda la página; el `<main>` no es un control.
- Constante exportada `ID_CONTENIDO = "contenido"`. Ningún otro `id="contenido"` en `src/` (prueba estática).

**Decisión que matiza:** la **447**, solo en que el enlace de salto también queda inerte con el menú del celular abierto.

---

### 4.3 M2 · token `--borde-control` con contraste de 3:1 o más (Lote 1)

**Problema.** `--borde` (`#e3dfd6`) da 1,33:1 sobre blanco y 1,21:1 sobre el fondo. WCAG 1.4.11 pide 3:1 para el contorno de un control.

**Token:** `--borde-control: #8a8478`, un gris cálido de la misma familia que el beige. Contraste medido con la fórmula de luminancia:

| Sobre | Contraste |
|---|---|
| `--superficie` `#ffffff` | 3,72:1 |
| `--fondo` `#f6f4ef` | 3,38:1 |
| `--neutro-suave` `#eef0f3` (campo deshabilitado) | 3,25:1 |

`--borde` **no cambia**: lo siguen usando tarjetas, tablas, separadores y listas.

**Archivos y cambio:**

- `src/app/globals.css`: `--borde-control` en `:root`, `--color-borde-control: var(--borde-control);` en `@theme inline` y el contraste anotado en el comentario de cabecera, como los demás tokens.
- `src/components/ui/form.tsx`: en `COLOR_Y_FORMA`, `border-borde` pasa a `border-borde-control`. Así cambian de una vez `Input`, `Select`, `Textarea`, `CampoBusqueda` y el campo de `SelectorProveedor`.
- **Campo con error en rojo** (lo necesita A5, §4.11): `COLOR_Y_FORMA` suma `aria-invalid:border-alerta`. Hoy no hay ningún estilo para `aria-invalid` en `src/`, así que un campo con error sigue con el borde gris y solo cambia el mensaje de abajo. `alerta` (`#b93c0a`) da más de 3:1 sobre blanco. Como es una variante, Tailwind la emite después de `border-borde-control` y gana sin depender del orden que avisa `clasesControl` (`form.tsx:17-20`). Si el `Input` de `SelectorProveedor` no hereda `COLOR_Y_FORMA`, lleva la misma clase.
- `src/components/ui/switch.tsx`: el interruptor apagado pasa de `bg-borde` a `bg-borde-control`. La perilla blanca sobre la pista da 3,72:1.
- Casillas:
  - **Las nativas no se tocan** (`checkbox.tsx`, `select-multiple.tsx:116`, `login-form.tsx:121`, `formulario-periodo.tsx:141`, `parametros-agrupacion.tsx:23`, `antes-de-calcular.tsx:54`, `marcas-tabla.tsx:78` y las demás `type="checkbox"` con `accent-marca`). Con la apariencia nativa, el navegador dibuja su propio borde (Chrome, `#767676`, 4,5:1) y la clase `border-*` no tiene efecto. Cambiar unas sí y otras no dejaría el kit diciendo dos cosas; cambiarlas todas no cambia nada en pantalla.
  - `src/components/ui/chips-multiples.tsx:52`: la mini-casilla **dibujada** (`span` con borde) sin marcar sí pasa a `border-borde-control`. Es la única casilla en la que el borde es nuestro.
- Controles hechos a mano (los únicos con `focus:border-marca` fuera del kit): `curva-usuario-editor.tsx:188`, `marcas-barrer/bloque-reparto.tsx:387` y `marcas-barrer/celda-porcentaje.tsx` pasan a `border-borde-control`.
- **No se tocan:** chips sin marcar (`chips.tsx`, `chip-filtro.tsx`), que llevan texto que los identifica; contenedores de `DataTable` y paneles de `SelectMultiple` y `SelectorProveedor`, que no son controles.

**Decisiones que matiza:** ninguna. Extiende la familia de tokens de la 360 sin cambiar sus valores.

---

### 4.4 B1 · medidor sin `aria-valuenow` (Lote 1)

**Archivo:** `src/components/compras/senal.tsx`, `MedidorImi` (líneas 51-58).

- **Sin IMI** (`valor === null`): `role="img"` con `aria-label={`${etiqueta}: sin IMI`}`, sin `aria-value*`. axe lo marcaba como crítico.
- **Con IMI:** sigue siendo `role="meter"`, con `aria-valuenow={Math.max(0, Math.min(valor, escala))}`. Un valor fuera de `aria-valuemin`–`aria-valuemax` es inválido, y en el Flujo el IMI puede ser negativo (el quiebre es `S < 0`, `src/lib/flujo/imi.ts:76-82`). `aria-valuetext` sigue diciendo el valor real.

---

### 4.5 B2 · conteo del chip activo con contraste insuficiente (Lote 1)

**Archivo:** `src/components/ui/chips.tsx:49`. El conteo del chip seleccionado pasa de `bg-white/20` (blanco sobre `#3387ce`, 3,81:1) a `bg-marca-oscura text-white` (blanco sobre `#00539b`, más de 7:1). El chip sin seleccionar no cambia.

---

### 4.6 B3 · enlace verde sin subrayar dentro de un texto en Árbol (Lote 1)

**Archivo:** `src/app/(app)/maestros/arbol/arbol-panel.tsx` (líneas 259-266), enlace «N sin agrupación». Pasa de `underline-offset-2 hover:underline` a `underline underline-offset-2` (subrayado siempre) y conserva su color. Hoy contrasta 1,1:1 con el texto gris de al lado y solo se reconoce como enlace al pasar el ratón.

---

### 4.7 B4 · encabezados vacíos y saltos de nivel de título (Lote 1)

**Encabezados vacíos de `DataTable`:**

- `src/components/ui/data-table.tsx`: `ColumnaBase` gana `tituloOculto?: boolean`. Con `true`, el `<th>` lleva `<span className="sr-only">{titulo}</span>` y nada visible. Red de seguridad: un `titulo` vacío pinta `<span className="sr-only">Acciones</span>`.
- `src/components/ui/tarjetas-columnas.tsx`: una columna de datos con `tituloOculto` pinta su `<dt>` en `sr-only`, y la tarjeta se ve como hoy (`<dt>` vacío).
- Las **41 columnas** con `titulo: ""` de `src/` pasan a un título con `tituloOculto: true`. `grep -rn 'titulo: ""' src` da **45** resultados: los otros cuatro **no son columnas y no se tocan** (`src/lib/mesa/servicio.ts:914`, `:915` y `:1327`, argumentos de `laminaPropiaPosible` y `coincideBusqueda`; `planificacion/mesa/vista-composicion.ts:170`). Ponerles «Acciones» haría que buscar «acc» en la Mesa encontrara GML que no debe. Las columnas:
  - «Acciones» si llevan botones;
  - «Seleccionar» si llevan una casilla de selección (por ejemplo `tablas-sin-agrupador.tsx:70`);
  - el nombre de lo que muestran en otro caso.

  axe midió Usuarios, Tiendas y Marcas; el resto tiene el mismo defecto.
- Los cinco `<th scope="col" … />` vacíos escritos a mano en `planificacion/curvas-estacionalidad/` (`candidatas-tabla.tsx:293`, `genero-mundo/versiones-gm.tsx:49`, `comparador-curvas.tsx:29`, `anios-nino-tab.tsx:85`, `curva-usuario-editor.tsx:218`) ganan su `sr-only`.

**Niveles de título:**

- Huecos: `src/app/(app)/compras/huecos-panel.tsx`, antes del `<ul>` de tarjetas (línea ~249), va `<h2 className="sr-only">Filas del flujo</h2>`. Así el `<h3>` de cada tarjeta (`tarjeta-hueco.tsx:60`) queda bajo un `<h2>`.
- Mesa: `src/app/(app)/planificacion/mesa/mesa-panel.tsx`, antes de la rejilla de indicadores (líneas 128-135), va `<h2 className="sr-only">Resumen de la mesa</h2>`. Así los `<h3>` de los indicadores quedan bajo un `<h2>`.

---

### 4.8 B5 · tablas con scroll horizontal que no se alcanzan con el teclado (Lote 1)

**Problema.** El contenedor sin encabezado fijo de `DataTable` (`<div className="overflow-x-auto …">`, línea 327) desplaza y no se alcanza con el teclado. axe lo midió en Tiendas y en Motor de IA, en el celular.

**Archivos y cambio:**

- Nuevo `src/components/ui/contenedor-desplazable.tsx` (`"use client"`), hermano de `ContenedorFijo` para que `DataTable` siga sin directiva:
  - mide con `ResizeObserver` si `scrollWidth > clientWidth`;
  - **observa el contenedor y su primera `<table>`**, con el mismo patrón `observar()` + `WeakSet` de `useContenedorFijo` (`use-contenedor-fijo.ts:161-178`). El contenedor es `w-full`: cuando llegan las filas o cambian los filtros, la tabla se ensancha pero el contenedor no cambia de tamaño, y observando solo el contenedor `desborda` se quedaría en `false` (justo el caso de Tiendas en el celular que midió axe);
  - **solo si desborda**, aplica `propsDesplazable(true, etiqueta)`.
- `propsDesplazable(desborda, etiqueta)`, pura, en `tabla-fija.ts`:
  - con desborde: `{ role: "region", "aria-label": `${etiqueta || "Tabla"} (desplazable)`, tabIndex: 0 }`;
  - sin desborde: `{}`.
- Las clases `focus-visible:outline-2 focus-visible:outline-marca` se suman **solo cuando desborda**. Así el marcado del servidor queda idéntico a hoy (`<div class="overflow-x-auto rounded-lg border border-borde">`), y las seis pruebas que lo fijan exacto siguen pasando sin cambios: `ux5.tabla-fija.test.ts:120` y `:198`, `cobertura.render.test.ts:231` y `:574`, `direccion.render.test.ts:684`, `mesa.render.test.ts:274` y `:406`.
- Antes de hidratar no lleva `tabIndex`. Una tabla que cabe no añade una parada al tabulador: en escritorio casi todas caben.

**Decisión que matiza:** la **440**. Con encabezado fijo, la región es enfocable siempre; sin él, solo si desborda.

**Fuera de este punto:** los otros 33 `overflow-x-auto` escritos a mano (gráficos, matrices de Curvas y de Proyección). Casi todos contienen botones o celdas enfocables; quedan anotados en §7.

---

### 4.9 B6 · objetivos de menos de 24 px en escritorio (Lote 1)

WCAG 2.5.8. Medido en `axe.json` (Inicio):

| Objetivo | Archivo | Medido | Cambio |
|---|---|---|---|
| «Llegadas» de cada línea | `grilla-cobertura.tsx:237` | 51 × 16 | suma `min-h-6` al `inline-flex items-center` que ya tiene |
| Título de la línea (enlace a la Mesa o al Flujo) | `grilla-cobertura.tsx:218` y `:222` | 43,5 × 20 | `CLASE_ENLACE` suma `inline-flex min-h-6 items-center` (un título largo sigue partiéndose en renglones) |
| «Ver cobertura» | `linea-descuadre.tsx:71` | 77 × 16 | suma `min-h-6 leading-6` justo después de `inline-block whitespace-nowrap` (contrato de UX 9 §4.5; `tests/ux8.linea-descuadre.test.ts:42` lo busca contiguo); se conserva el `after:` táctil de 44 px |
| Versión al pie del menú | `sidebar.tsx` (líneas 174-180) | 84 × 15 | suma `min-h-6 px-1` |

«¿Cómo se lee esta pantalla?» (194 × 20) entra en la excepción de espaciado de 2.5.8 y no se toca en esta tanda (§7).

---

### 4.10 B10 · transiciones y animaciones que respetan «reducir movimiento» (Lote 1)

**Problema.** Solo 9 de 35 transiciones respetan `prefers-reduced-motion`, y hay 7 `scrollIntoView({ behavior: "smooth" })` fijos.

**Cambio:**

- **Regla global** en `src/app/globals.css`, dentro de `@layer base`:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, ::before, ::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
  ```
  Se usa 0,01 ms y no 0 para que los eventos de fin de transición sigan llegando (hoy ningún código los escucha). Las variantes `motion-safe:` y `motion-reduce:` que ya existen se quedan; la regla global cubre las otras 26.
- **Desplazamiento por programa:** `src/components/ui/traer-a-la-vista.ts` exporta `comportamientoDesplazamiento(): ScrollBehavior`, que devuelve `"auto"` con movimiento reducido y `"smooth"` si no. `traerALaVista` pasa a usarla por dentro y acepta `{ bloque }`. Los siete sitios con `behavior: "smooth"` literal pasan a esa función:
  - `proyeccion/linea-tab.tsx:140`, `proyeccion/tiendas-tab.tsx:47`;
  - `curvas-estacionalidad/periodos-tab.tsx:106`, `curvas-estacionalidad/detalle-agrupacion.tsx:222` y `:448`;
  - `mesa/desglose-gml.tsx:68`;
  - `seguimiento/seguimiento-panel.tsx:215`.

**Decisión que matiza:** ninguna. Generaliza lo que la 451 ya hacía con los esqueletos.

---

### 4.11 A5 · errores de validación con foco, anuncio y campos marcados (Lote 2)

**Problema** (`cap/nueva-compra-errores-full.png`). Tras «Guardar compra» con el formulario vacío:

- el foco sigue en el botón;
- «Elige el proveedor o créalo.» queda unos 900 px más arriba, fuera de la vista;
- ningún control lleva `aria-invalid` y el lector de pantalla no anuncia nada;
- los «*» no tienen leyenda.

#### 4.11.1 El patrón del kit (reutilizable)

| Pieza | Dónde | Contrato |
|---|---|---|
| `Field` gana `obligatorio?: boolean` | `src/components/ui/form.tsx` | Pinta, después del rótulo, `<span aria-hidden="true" className="ml-0.5 text-alerta">*</span>` y pone `aria-required="true"` en el control (`Input`, `Select`, `Textarea` o etiqueta nativa) que lleve dentro. El `label` ya no lleva el «*» escrito. |
| `Field` gana `id?: string` | `form.tsx` | Se lo pasa al control si este no trae uno. Es el destino del enlace del resumen y del foco. `aria-invalid` y `aria-describedby` siguen como hoy cuando hay `error`, y con `aria-invalid` el borde pasa a rojo (`aria-invalid:border-alerta`, §4.3). |
| `LeyendaObligatorios` y `TEXTO_OBLIGATORIOS` | `form.tsx` | `TEXTO_OBLIGATORIOS = "Los campos con * son obligatorios."`, en `text-xs text-tinta-suave`, arriba de cada formulario que lo adopta. El formulario de proveedor ya lo dice en su `descripcion`: pasa a usar la misma constante. |
| `itemsResumen(errores, campos)`, `itemsVisibles(foto, vivos)`, `tituloResumen(n)` y `destinoDelFoco(items, habilitado)`, puros | nuevo `src/components/ui/errores-formulario.ts` | `campos` es la lista ordenada `{ clave, etiqueta, destino }` del formulario, armada en cada render (el destino puede depender del estado, ver «Línea» en §4.11.3). `itemsResumen` devuelve los errores no vacíos **en el orden de los campos**, con `{ clave, etiqueta, mensaje, destino }`; las claves que no están en `campos` (`general`) van al final sin destino. `itemsVisibles` deja solo las claves de la foto que **siguen fallando** en la validación viva, con el mensaje vivo; una clave que empieza a fallar después del intento no entra hasta el siguiente. `tituloResumen(1)` = «Hay 1 dato por corregir»; `tituloResumen(n)` = «Hay n datos por corregir». `destinoDelFoco` devuelve el `destino` cuando hay **un solo** ítem y su destino está habilitado (`habilitado(id)`), y `"resumen"` en cualquier otro caso (dos o más ítems, un ítem sin destino como `general`, o un destino que no existe o está deshabilitado). `idCampo(base, clave)` = `${base}-${clave}`. |
| `ResumenErrores` | nuevo `src/components/ui/resumen-errores.tsx` (`"use client"`) | `<div role="group" tabIndex={-1} aria-labelledby={idTitulo}>` con el estilo de `Alert` de tono `alerta` y `outline-none`, el título (con su `id`) y una lista. **No lleva `role="alert"`:** el foco es lo que lo anuncia (ver «Regla del foco»), y una región viva más el foco lo leería dos veces en el primer intento y una sola en el segundo. `aria-labelledby` sobre un `div` genérico no es válido; con `role="group"` sí. Cada ítem con destino es un enlace `href="#destino"` cuyo clic hace `preventDefault()`, enfoca el campo y llama a `traerALaVista`, sin escribir `#` en la URL (decisión 459). **Tolera destinos que no están:** después de cada render comprueba en el DOM qué destinos existen y no están `disabled`, y pinta los demás como texto sin enlace. Recibe `ref`. Sin ítems no pinta nada. |
| `useFocoAlFallar()` | nuevo `src/components/ui/use-foco-al-fallar.ts` | Devuelve `{ ref, foto, fallo(errores, campos) }`. `fallo` guarda una **foto** de las claves que fallaron en ese intento y sube un contador; un efecto, con el contador > 0, calcula `destinoDelFoco` y enfoca el campo o `ref.current` (el resumen), y lo trae a la vista. Lo que se pinta es `itemsVisibles(foto, vivos)`: al corregir un dato, su ítem desaparece del resumen y el campo pierde su rojo a la vez, así que nunca hay dos mensajes que se contradicen. Como no hay región viva, filtrar no reanuncia nada. El resumen desaparece cuando ya no queda ningún ítem visible. |

**Regla del foco (respuesta 5 de Javier, §13):**

- **Un solo dato por corregir → el foco va directo a ese campo.** El campo tiene `aria-invalid` y su `aria-describedby` apunta al mensaje, así que el lector lee el rótulo, «no válido» y el mensaje. El resumen se pinta igual (con «Hay 1 dato por corregir»), para que quien mira la pantalla vea el mismo recuadro siempre.
- **Dos o más → el foco va al resumen**, que se lee con su título («Hay 3 datos por corregir»); cada enlace lleva a su campo.
- **El único error no tiene un destino enfocable** (`general`, o el destino no existe o está deshabilitado) → el foco va al resumen.
- Nunca se combinan `role="alert"` y foco programático sobre el mismo elemento.

**Rechazos de la API que no apuntan a una línea** (Nueva compra): el `AlertaErrorCompra` **conserva su `role="alert"`** (el del `Alert` de tono `alerta`) y **no recibe el foco**: es un mensaje que llega después del clic, y la región viva es la que lo anuncia. Lo que cambia es **dónde se pinta**: pasa de arriba del formulario (`nueva-compra.tsx:257`, unos 900 px por encima del botón) a **justo encima de la barra de «Total» y «Guardar compra»**, en el mismo sitio que el `ResumenErrores`. Así hay un solo lugar de errores y se ve sin desplazar. Cuando el rechazo apunta a una línea, sigue abriendo su diálogo con el texto de la API, como hasta ahora. Los otros usos de `AlertaErrorCompra` (diálogos de confirmar, etapa y correo SA) no cambian.

#### 4.11.2 Nueva compra (primera en adoptarlo)

Archivos: `src/components/compras/nueva-compra.tsx`, `formulario-cabecera.tsx` y `src/components/proveedores/selector-proveedor.tsx`.

- `SelectorProveedor` gana `error?`, `id?` y `obligatorio?`:
  - su `<Input>` lleva `aria-invalid`, `aria-describedby` y `aria-required`;
  - el mensaje se pinta dentro del selector con su `id`; se quita el `<p>` suelto de `CamposCabecera` (línea 93);
  - `etiqueta="Proveedor*"` pasa a `etiqueta="Proveedor"` con `obligatorio`.
- `CamposCabecera`: «Fecha de compra» y «Moneda» con `obligatorio` y sin el «*» en el texto. Cada `Field` con error lleva `id={idCampo(base, clave)}`; `base` sale de un `useId` que recibe por prop desde `NuevaCompra` o `DialogoCabecera`.
- `NuevaCompra`:
  - `LeyendaObligatorios` bajo el párrafo de la cabecera.
  - `campos` ordenados: proveedor «Proveedor», fecha «Fecha de compra», oc «OC», referencia «Referencia», nota «Nota» y lineas «Líneas».
  - El destino de `lineas` es el botón principal del vacío de Líneas: «+ Agregar línea» o, con hueco, «Completar la línea». Lleva `id={idCampo(base, "lineas")}` y, mientras `lineas` tenga error, `aria-describedby` al mensaje de `errores.lineas` (si el foco cae directo en el botón, el lector dice por qué).
  - `ResumenErrores` va **justo encima de la barra de «Total» y «Guardar compra»**, y el `AlertaErrorCompra` de un rechazo sin línea, junto a él: se ven sin desplazar desde el botón.
  - Reemplaza el `<Alert>{validacion.errores.general}</Alert>` suelto (línea 258): `general` entra en el resumen.
  - El aviso de `errores.lineas` junto a la tarjeta de Líneas (línea 335) se queda: es el mensaje del campo.
  - En `guardar()`, si `!validacion.cuerpo`, se llama a `fallo(validacion.errores, campos)` antes del `return`. Si la API rechaza sin línea, el foco se queda en «Guardar compra» y el `AlertaErrorCompra` se anuncia solo (`role="alert"`).

#### 4.11.3 Qué formularios lo adoptan en esta tanda y cuáles quedan

**Lo adoptan** (los de más uso del comprador y del planner en Compras):

| Formulario | Archivo | Notas |
|---|---|---|
| Nueva compra | `nueva-compra.tsx` | §4.11.2 |
| Editar cabecera | `formulario-cabecera.tsx`, `DialogoCabecera` | Comparte `CamposCabecera`. «Motivo*» pasa a `obligatorio`. El resumen va arriba del cuerpo del `Modal`, y enfocarlo desplaza ese cuerpo. |
| Agregar o editar línea | `formulario-linea.tsx` (`FormularioLinea` y `DialogoLinea`) | 16 `Field`. Los rótulos con «*» (Género, Mundo, Línea, Equivalencia, Marca al barrer, Unidades, Llegada esperada, Tienda, Motivo) pasan a `obligatorio`. Los `campos` siguen el orden de `ErroresLinea` en pantalla. **Destino de `nodo`** (etiqueta «Género, mundo y línea»; el mensaje es «Elige el género, el mundo y la línea.»): es dinámico, el primer `Select` vacío y habilitado de la cascada (Género; si ya hay género, Mundo; si ya hay mundo, Línea). Hoy el error vive en «Línea*», cuyo `Select` está `disabled` mientras no hay mundo, y `focus()` sobre un control deshabilitado no hace nada; es justo el caso más frecuente («Agregar línea» con todo vacío). Ese `Select` destino lleva `aria-describedby` al mensaje de `nodo`. Función pura `destinoNodo(borrador, base)` en `vista-captura.ts`. **Destino de `marca`:** el `Field` visible según el tipo de línea (`formulario-linea.tsx:207` en específica, `:237` al barrer). `errores.entregas` (línea 388) apunta al primer mes de entrega. |
| Proveedor (ficha) | `src/components/proveedores/formulario-proveedor.tsx` y `campos-pais-region.tsx` | Reemplaza el `errorApi` «Revisa los campos marcados en rojo.» por el resumen. Los errores de la API (nombre repetido, cambio) siguen en su `Alert` con sus botones. Los errores de contactos enlazan al campo del contacto si tiene `id`; si no, van sin enlace. «Nombre *» (`formulario-proveedor.tsx:170`) y «País *» (`campos-pais-region.tsx:29`) pasan a `obligatorio`. |
| Embarque (nuevo y editar) | `src/components/compras/agrupadores/modal-embarque.tsx` | Hoy muestra solo el primer error de zod como aviso del `Modal` (línea 186). Pasa a errores por campo (`issue.path[0]` → clave del `Field`) más el resumen. «Nombre» e «Ingreso CD» ganan `obligatorio` (hoy llevan `required` sin «*»). Es el más laborioso: va el último del Lote 2. |

**Quedan para después** (anotados en §7):

- `modal-viaje.tsx`, `modal-paquete.tsx`, `dialogo-fechas.tsx`, `dialogo-reprogramar-llegada.tsx`, `dialogo-asignar.tsx`, `dialogo-programar-barrer.tsx`;
- `dialogo-ingreso.tsx`, `dialogo-etapa.tsx`, `dialogo-cancelar.tsx`, `dialogo-confirmar-compra.tsx`, `dialogo-parametros.tsx`;
- `maestros/tiendas/formulario-tienda.tsx`, `maestros/intercompany/dialogo-regla.tsx`, `precios-objetivo/formulario-precio.tsx`, `planificacion/proyeccion/formulario-proyeccion.tsx`;
- `usuarios-panel.tsx`: usa la validación nativa del navegador, que ya enfoca y anuncia; solo le faltan el «*» y la leyenda;
- `administracion/aprobadores`, `administracion/ia/configuracion-tab.tsx`, `venta-stock/formularios-mapeo.tsx`, `catalogo/catalogo-plano.tsx`.

**Decisiones que matiza:** ninguna. Completa el contrato de `Field` («quien lo pasa lo hace a mano» en controles que no son del kit) con `SelectorProveedor`.

---

### 4.12 M10 · «Pendientes» sin pendientes (Lote 2)

**Problema.** Sin pendientes, bajo «Pendientes» queda solo «Nueva compra». No se sabe si no hay nada o si no cargó, y «Nueva compra» no es un pendiente.

**Diseño:** solo CSS, sin contexto nuevo. Se puede probar con el marcado.

- `src/components/inicio/franja-pendientes.tsx` (sigue siendo de servidor):
  - La `<section>` gana un **grupo con nombre**, `group/pendientes`. Un `group` sin nombre haría que `group-has-[…]` mirara **cualquier** ancestro con clase `group` (compilado: `:is(:where(.group):has(…) *)`), y el menú plegable de UX 11 puede poner un `group` en el shell.
  - El título pasa a una fila `flex items-center justify-between gap-2`: `<h2>Pendientes</h2>` a la izquierda y el `EnlaceBoton` «Nueva compra» (mismo destino, variante y tamaño) a la derecha. Es una acción de la sección, no un ítem. Sigue para los cuatro roles. (Confirmado por Javier, respuesta 4 de §13.)
  - Debajo, los cuatro avisos con sus mismas condiciones de rol.
  - Al final, `<p className="text-sm text-tinta-suave group-has-[[data-pendiente]]/pendientes:hidden group-has-[[data-pendiente-estado]]/pendientes:hidden">Sin pendientes</p>` (compila bien con el Tailwind del repo).
- Marcas que ponen los avisos (único cambio en sus componentes):
  - Nuevo `src/components/inicio/marca-pendiente.tsx`: `MarcaPendiente({ estado: "cargando" | "error" })` → `<span hidden data-pendiente-estado={estado} />`.
  - `AvisoAprobaciones`, `AvisoSeguimiento`, `AccesoMesa` y `AvisoLlegadasVencidas`, en su contenedor (no en la `…Vista`):
    - mientras cargan sin datos → `MarcaPendiente estado="cargando"`;
    - si la lectura falla y hoy no pintan nada → `MarcaPendiente estado="error"`;
    - cuando muestran algo (también el `Alert` de error de `AvisoAprobaciones`), su raíz lleva `data-pendiente=""` (envolviendo en un `div` si hace falta);
    - vacíos, siguen devolviendo `null`.
  - Resultado: «Sin pendientes» se ve **solo** cuando las lecturas terminaron bien y todas dieron cero. Mientras carga o si alguna falló sin decirlo, no se afirma nada.
  - Las marcas son `hidden` e inocuas donde esos avisos se usan fuera de Inicio.
- Soporte de `:has()`: Chrome 105, Safari 15.4 y Firefox 121, suficiente para el uso interno. Sin `:has()`, el texto se vería siempre, un fallo que solo afecta a navegadores viejos y no rompe nada.

**Decisiones que matiza:**

- La **299**, en su «*Al construir:* el título «Pendientes» se ve siempre, aunque solo quede «Nueva compra»»: ahora se ven el título, «Nueva compra» en la fila del título y «Sin pendientes».
- La **ficha 16 §4.2 punto 3**, que dice «sin tocar sus componentes» y «Sin pendientes, solo queda «Nueva compra»»: los avisos ganan las marcas `data-pendiente` y `data-pendiente-estado`, y sin pendientes se lee «Sin pendientes».

---

### 4.13 M9 · fuera la jerga visible (Lote 2)

**Criterio.** En pantalla, en el Excel y en los avisos del servidor no aparecen:

- códigos de módulo («M3» a «M8»);
- nombres de personas como nombre de un método («Claudio», «Luis»), de una tienda escrita a mano («Benavides») o como autor fijo de un dato («escrito por Javier», «confirmado por Javier», §4.13.3);
- el término de código «agrupador» en frases sueltas, **salvo** la pestaña «Sin agrupador» y lo que la nombra, que Javier decidió conservar (respuesta 3, §13; §4.13.4).

En su lugar va **el nombre de la pantalla del menú** o **el método**. El nombre de la tienda que llega como dato (`apertura`) sigue siendo dato, y también el nombre del usuario que llega como dato («✓ Validado por {nombre}» de los embarques, `vista-tarjetas.ts`): no es un texto fijo y no se toca.

| Código o nombre | Se dice |
|---|---|
| M3 | «Agrupaciones de estacionalidad» (en botones cortos, «Agrupaciones», «Asignación» o «Faltantes», sin el código) |
| M4 | «Tiendas y aperturas» |
| M5 | «Venta y stock» |
| M6 | «Curvas de estacionalidad» (en botones cortos, «Curvas») |
| M7 | «la proyección» |
| M8 | «Compras» o «el Flujo de Compras» |
| Claudio (motor por tienda) | «el motor por tienda» en frases; **«Motor»** en rótulos cortos, columnas y fuentes; el botón, **«Recalcular el motor»** (respuesta 1 de Javier, §13). Es el nombre que ya usaba el Excel de la Mesa (`lib/mesa/excel.ts:238`) |
| Luis (plan del planner) | «el plan comercial»; en rótulos, **«Plan comercial»** (respuesta 1) |
| «Javier» como autor de un factor | «escrito a mano», «confirmado a mano» (cualquier planner o admin lo escribe) |
| agrupador o agrupadores, en frases sueltas | «viaje o embarque», «viajes y embarques». La pestaña «Sin agrupador» se queda (respuesta 3) |

**Por qué «motor» y no «proyección por tienda».** La primera propuesta chocaba con tres nombres que ya existen: «la proyección» (M7, con su pestaña «Tiendas»), la tarjeta «Por tienda» de la lámina (`mesa/lamina.tsx:224`) y el reparto «Por tienda» del importador del prototipo (`importador.tsx:294`). Habrían quedado textos como «Por tienda con venta hasta nov-26» como descripción de la tarjeta «Por tienda», o «Por tienda hoy» junto a «Por tienda» con otro significado. Con «Motor», la tarjeta se titula «Por tienda» y dice «Motor con venta hasta nov-26», y la columna es «Motor vigente».

**Excepciones:**

- `/acerca` («Acerca de Vector2») conserva los códigos M0 a M16: es la lista de módulos (decisión 299).
- Los textos de registro de errores (segundo argumento de `fallaDb` y `fallaBase`, por ejemplo «leer el plan de Luis») no se ven y no cambian.
- Las claves internas no cambian: el `con_luis` de `?estado=`, el `sin-agrupador` de `?pestana=`, los `claudio`/`luis` de `Fuente`, la hoja `AGRUPADORES` del Excel de Viajes y embarques y los códigos de aviso. Ningún enlace guardado se rompe.
- Las siglas GML, GMLE, JPA, SA e IMI se quedan: el glosario es otra entrega (§7).

#### 4.13.1 Venta y stock: un solo nombre

| Archivo | Antes | Después |
|---|---|---|
| `src/app/(app)/planificacion/venta-stock/venta-stock-panel.tsx:57` (`<h1>`) | «Carga de venta, costo y stock» | «Carga de venta y stock» |
| `src/app/(app)/acerca/page.tsx:57` (nombre del módulo) | «Carga de venta, costo y stock» | «Carga de venta y stock» |

El menú (`nav.ts:160`) y la pestaña del navegador (`page.tsx`, `metadata`) ya dicen «Carga de venta y stock».

#### 4.13.2 Códigos de módulo (64 apariciones)

Rutas relativas a `src/`; `(app)` = `app/(app)`. Solo cambia el fragmento indicado; el resto de cada texto queda igual.

| # | Archivo:línea | Antes | Después |
|---|---|---|---|
| 1 | `components/marcas/comunes-m2b.ts:197` | «Las proyecciones de M7 en trabajo…» | «Las proyecciones en trabajo…» |
| 2 | `(app)/planificacion/proyeccion/antes-de-proyectar.tsx:76` | «Meses publicados (M5)» | «Meses publicados en Venta y stock» |
| 3 | `…/antes-de-proyectar.tsx:86` | «Curvas vigentes (M6)» | «Curvas de estacionalidad vigentes» |
| 4 | `…/proyeccion/detalle-fila.tsx:182` | «Sin curva vigente en M6 para esta fila.» | «Sin curva de estacionalidad vigente para esta fila.» |
| 5 | `…/proyeccion/vista.ts:238` | «Sin curva vigente en M6: no hay propuesta…» | «Sin curva de estacionalidad vigente: no hay propuesta…» |
| 6 | `…/proyeccion/vista.ts:1547` | «M6 dejando ${anio} fuera: EAT…» | «Curvas dejando ${anio} fuera: EAT…» |
| 7 | `…/proyeccion/vista.ts:1548` | «sin backtesting de M6» | «sin backtesting de las curvas» |
| 8 | `…/proyeccion/vista.ts:1549` | «sin backtesting de M6 (cubre…» | «sin backtesting de las curvas (cubre…» |
| 9 | `…/proyeccion/proyeccion-panel.tsx:426` | «…con la curva vigente de M6;…» | «…con la curva de estacionalidad vigente;…» |
| 10 | `…/proyeccion/proyeccion-panel.tsx:681` | «…Es solo lectura: M8 la leerá como único insumo de volumen.» | «…Es solo lectura: Compras la leerá como único insumo de volumen.» |
| 11 | `…/proyeccion/archivar-modal.tsx:77` | «…y M8 (flujo de mercadería) no tendrá datos…» | «…y el Flujo de Compras no tendrá datos…» |
| 12 | `…/proyeccion/tiendas-tab.tsx:81` | «…son de Tiendas (M4): se corrigen…» | «…son de Tiendas y aperturas: se corrigen…» |
| 13 | `…/proyeccion/tiendas-tab.tsx:84` | «No se pudieron leer las tiendas de M4 para el atajo:» | «No se pudieron leer las tiendas para el atajo:» |
| 14 | `…/proyeccion/propuesta-ia-vista.ts:287` | «en filas de M7: …» | «en filas de la proyección: …» (pantalla oculta, decisión 173; se cambia igual) |
| 15 | `…/proyeccion/propuesta-ia-vista.ts:289` | «…; M7, por fila con su propia base…» | «…; la proyección, por fila con su propia base…» |
| 16 | `…/proyeccion/mensual-tab.tsx:236` | «…con las curvas de M6, y lo que consume el flujo de mercadería (M8).» | «…con las curvas de estacionalidad, y lo que consume el Flujo de Compras.» |
| 17 | `…/proyeccion/cola-larga.tsx:46` | «(proxy mensual: M5 no trae días con stock)» | «(proxy mensual: la carga de venta y stock no trae días con stock)» |
| 18 | `…/proyeccion/atajo-tienda.tsx:57` | «Estos datos son de Tiendas (M4).» | «Estos datos son de Tiendas y aperturas.» |
| 19 | `…/proyeccion/factores-tab.tsx:264` | «Factores sincronizados con M6.» | «Factores sincronizados con Curvas de estacionalidad.» |
| 20 | `…/proyeccion/factores-tab.tsx:275` | «Sincronizar con M6» | «Sincronizar con Curvas» |
| 21 | `…/proyeccion/formulario-proyeccion.tsx:180` | «No hay meses publicados en M5: carga venta…» | «No hay meses publicados en Venta y stock: carga venta…» |
| 22 | `…/proyeccion/crecimientos-vista.ts:50` | «…Sigue sirviendo a M8 tal cual.» | «…Compras la sigue usando tal cual.» |
| 23 | `…/proyeccion/crecimientos-vista.ts:69` | «…Sirve para trabajar y M8 la sigue usando con un aviso;…» | «…Sirve para trabajar y Compras la sigue usando con un aviso;…» |
| 24 | `…/proyeccion/crecimientos-vista.ts:71` | «…M8 la usa con un aviso hasta…» | «…Compras la usa con un aviso hasta…» |
| 25 | `…/proyeccion/crecimientos-vista.ts:251` | «Filas con venta sin propuesta de M7 (sin curva…» | «Filas con venta sin propuesta de la proyección (sin curva…» |
| 26 | `(app)/planificacion/aprobacion-direccion/vista-tablero.ts:552` | «…lo del año en curso que M7 resta de la base…» | «…lo del año en curso que la proyección resta de la base…» |
| 27 | `(app)/planificacion/curvas-estacionalidad/curvas-tab.tsx:205` | «Se cambia al trabajarla o en M3.» | «Se cambia al trabajarla o en Agrupaciones de estacionalidad.» |
| 28 | `…/curvas-tab.tsx:424` | «→ Faltantes de estacionalidad (M3)» | «→ Faltantes de estacionalidad» |
| 29 | `…/curvas-panel.tsx:163` | «…venta real cargada en M5,…» | «…venta real cargada en Venta y stock,…» |
| 30–32 | `…/composicion-card.tsx:75`, `:443`, `:460` | «Reasignar en M3» | «Reasignar en Agrupaciones» |
| 33 | `…/periodos-tab.tsx:242` | «…el último mes cargado en M5, así que…» | «…el último mes cargado en Venta y stock, así que…» |
| 34 | `…/anios-nino-tab.tsx:258` | «Lo que recibirá M7» | «Lo que recibirá la proyección» |
| 35 | `…/anios-nino-tab.tsx:327` | «…: M7 guarda el valor que use y puede editarlo; lo que edite vivirá en M7, no aquí.» | «…: la proyección guarda el valor que use y puede editarlo; lo que se edite vivirá en la proyección, no aquí.» |
| 36 | `…/anios-atipicos-card.tsx:30` | «M7 lee esta lista por temporada al proyectar.» | «La proyección lee esta lista por temporada.» |
| 37 | `…/formulario-periodo.tsx:190` | «…no está cargado en M5: …» / «…no están cargados en M5: …» | «…en Venta y stock: …» |
| 38 | `…/efecto-nino-detalle.tsx:152` | «El factor que recibe M7 es el de la temporada» | «El factor que recibe la proyección es el de la temporada» |
| 39 | `…/genero-mundo/lista-gm.tsx:133` (`title`) | «…su venta no entra en la base de M7» | «…su venta no entra en la base de la proyección» |
| 40 | `…/genero-mundo/lista-gm.tsx:134` | «u de venta fuera de la base de M7» | «u de venta fuera de la base de la proyección» |
| 41 | `(app)/planificacion/marcas-barrer/versiones-reparto.tsx:73` | «M8 usa la vigente y no la recalcula.» | «Compras usa la vigente y no la recalcula.» |
| 42 | `(app)/maestros/marcas/gml-sugerencias.tsx:379` | «Las sugerencias salen de la venta de M5 y…» | «Las sugerencias salen de la venta cargada y…» |
| 43 | `(app)/maestros/marcas/destino-modalidad-dialogo.tsx:49` | «…las proyecciones de M7 en trabajo quedarán desactualizadas.» | «…las proyecciones en trabajo quedarán desactualizadas.» |
| 44 | `(app)/maestros/arbol/arbol-panel.tsx:293` | «…sin agrupación de estacionalidad: M7 no podrá proyectarla(s).» | «…sin agrupación de estacionalidad: la proyección no podrá incluirla(s).» |
| 45 | `(app)/maestros/estacionalidad/faltantes-tab.tsx:118` | «Listo para M6: cada equivalencia…» | «Listo para las curvas: cada equivalencia…» |
| 46 | `…/estacionalidad-panel.tsx:85` | «…tendrá su curva de estacionalidad (M6).» | «…tendrá su curva de estacionalidad.» |
| 47 | `…/estacionalidad/mapa-tab.tsx:100` | «…Listo para M6.» | «…Lista para las curvas.» |
| 48 | `…/estacionalidad/agrupaciones-tab.tsx:31` | «…son las que afecta El Niño (M6).…» | «…son las que afecta El Niño.…» |
| 49–51 | `(app)/maestros/agrupacion-gmle/anomalias-tab.tsx:152`, `:184`, `:209` | «Corregir en Asignación (M3)» | «Corregir en Asignación» |
| 52 | `…/anomalias-tab.tsx:208` | «Ir a Faltantes (M3)» | «Ir a Faltantes» |
| 53 | `…/anomalias-tab.tsx:225` | «Ir a Agrupaciones (M3)» | «Ir a Agrupaciones» |
| 54 | `…/anomalias-tab.tsx:181` | «…: M7 los lee como una unidad con curva mezclada.» | «…: la proyección los lee como una unidad con curva mezclada.» |
| 55 | `…/agrupacion-gmle-panel.tsx:80` | «…en un nodo GML, M7 lee todas las equivalencias…» | «…en un nodo GML, la proyección lee todas las equivalencias…» |
| 56 | `…/agrupacion-detalle.tsx:116` (`title`) | «…: M7 lo leerá con una curva mezclada.» | «…: la proyección lo leerá con una curva mezclada.» |
| 57 | `(app)/maestros/intercompany/excel-vista.ts:22` (columna del Excel) | «% observado (M8)» | «% observado (Compras)» |
| 58 | `(app)/maestros/tiendas/importar-tiendas.tsx:58` | «…imitar una tienda nueva (M7).» | «…imitar una tienda nueva en la proyección.» |
| 59 | `…/importar-tiendas.tsx:223` | «…la proyección (M7) no sabrá desde cuándo…» | «…la proyección no sabrá desde cuándo…» |
| 60 | `…/tiendas/venta-esperada.ts:9` | «…M7 la multiplica por 12…» | «…La proyección la multiplica por 12…» |
| 61 | `…/tiendas/calendario-tab.tsx:91` | «…la proyección (M7) no sabrá…» | «…la proyección no sabrá…» |
| 62 | `lib/proyeccion/reglas.ts:122` (mensaje de la API) | «…Presupuesto (M8) se queda sin proyección…» | «…Compras se queda sin proyección…» |
| 63 | `lib/reportes/textos.ts:8` | «…: M7 lo leerá con una curva mezclada.» | «…: la proyección lo leerá con una curva mezclada.» |
| 64 | `lib/crecimientos/servicio.ts:967` (aviso del servidor) | «…la base de ${ctx.anio} que usa M7.» | «…la base de ${ctx.anio} que usa la proyección.» |

#### 4.13.3 Nombres de personas (Mesa, Inicio, importador del prototipo y sus Excel)

**Inicio** (`src/components/inicio/`)

| Archivo:línea | Antes | Después |
|---|---|---|
| `grilla-cobertura.tsx:100` (ayuda de «Venta Mesa») | «…la propuesta de Claudio con sus ajustes…» | «…la propuesta del motor por tienda con sus ajustes…» |
| `grilla-cobertura.tsx:233` | «…la propuesta de Claudio (con sus ajustes y aperturas) se multiplica…» | «…la propuesta del motor por tienda (con sus ajustes y aperturas) se multiplica…» |
| `vista-cobertura.ts:213` | «…ni propuesta de Claudio para esta línea…» | «…ni propuesta del motor por tienda para esta línea…» |
| `vista-cobertura.ts:219` | «…se usa la propuesta de Claudio.» | «…se usa la propuesta del motor por tienda.» |
| `cobertura.tsx:272` | «…la propuesta de Claudio con sus ajustes…» | «…la propuesta del motor por tienda con sus ajustes…» |
| `cobertura.tsx:274` | «Las tiendas que abren (como Benavides) suman venta…» | «Las tiendas que abren suman venta…» |
| `cobertura.tsx:274-275` | «…usa la propuesta de Claudio, aunque…» | «…usa la propuesta del motor por tienda, aunque…» |
| `cobertura.tsx:286` | «…no tiene corrida de Claudio: …» | «…no tiene corrida del motor por tienda: …» |
| `cobertura.tsx:503` | «…, Claudio sin decisión …» | «…, motor sin decisión …» |
| `cobertura.tsx:506` | «…sin propuesta de Claudio en las líneas sin decisión…» | «…sin propuesta del motor en las líneas sin decisión…» |

**Mesa** (`src/app/(app)/planificacion/mesa/`)

| Archivo:línea | Antes | Después |
|---|---|---|
| `mesa-panel.tsx:123`, `:160`, `:523`; `lamina.tsx:37`; `pestana-corridas.tsx:92` | «Recalcular Claudio» | «Recalcular el motor» |
| `mesa-panel.tsx:425` | «Claudio recalculado con venta hasta X.» | «Motor por tienda recalculado con venta hasta X.» |
| `mesa-panel.tsx:463` (intro) | «…compara la proyección por tienda de Claudio con Vector2 y con el plan de Luis,…» | «…compara el motor por tienda con Vector2 y con el plan comercial,…» |
| `mesa-panel.tsx:518` | «Todavía no hay una corrida de Claudio con la venta de Vector2» | «Todavía no hay una corrida del motor por tienda con la venta de Vector2» |
| `mesa-panel.tsx:519` | «Recalcula Claudio para trabajar la mesa: las láminas pendientes muestran Claudio «—» hasta entonces,…» | «Recalcula el motor para trabajar la mesa: las láminas pendientes muestran «—» en «Motor» hasta entonces,…» |
| `vista-composicion.ts:27` | «Recalcula Claudio primero» | «Recalcula el motor primero» |
| `vista-composicion.ts:294` | «Parte según Claudio con los ajustes de hoy.» | «Parte según el motor por tienda con los ajustes de hoy.» |
| `vista.ts:50` | «Con Luis» | «Con plan comercial» (la clave `con_luis` no cambia) |
| `vista.ts:320` | «${Y+1} Claudio · tiendas + ${apertura}» | «${Y+1} motor · tiendas + ${apertura}» |
| `vista.ts:328` (`ETIQUETA_FUENTE`) | «Claudio» / «Luis» | «Motor» / «Plan comercial» |
| `vista.ts:645` | etiqueta «Claudio» | «Motor» |
| `vista.ts:653` | etiqueta «Luis» | «Plan comercial» |
| `vista.ts:825`, `:1000` | «Sin corrida de Claudio» | «Sin corrida del motor» |
| `vista.ts:826` | «Claudio de la corrida de X (la de la aprobación)» | «Motor de la corrida de X (la de la aprobación)» |
| `vista.ts:827`, `:1001` | «Claudio con venta hasta X» | «Motor con venta hasta X» (descripción de la tarjeta «Por tienda», que no cambia) |
| `vista.ts:835` | «…hace falta una corrida de Claudio del último mes publicado: pulsa «Recalcular Claudio».» | «…hace falta una corrida del motor por tienda del último mes publicado: pulsa «Recalcular el motor».» |
| `vista.ts:844` | «otra corrida de Claudio» / «Claudio de la corrida de X» | «otra corrida del motor» / «el motor de la corrida de X» |
| `vista.ts:845` | «…se usa la corrida vigente de Claudio (X);…» | «…se usa la corrida vigente del motor (X);…» |
| `pestana-corridas.tsx:41`, `:43` | «Corridas de Claudio» | «Corridas del motor» |
| `pestana-corridas.tsx:109` | «…recalcular Claudio con otros parámetros…» | «…recalcular el motor con otros parámetros…» |
| `lamina.tsx:200` | «No hay corrida de Claudio para esta lámina: pulsa «Recalcular Claudio»…» | «No hay corrida del motor por tienda para esta lámina: pulsa «Recalcular el motor»…» |
| `lamina.tsx:274` | «Cómo proyecta Claudio» | «Cómo proyecta el motor por tienda» |
| `desglose-gml.tsx:101` | «Claudio ${Y+1}» | «Motor ${Y+1}» |
| `desglose-gml.tsx:128` | «· Claudio …» | «· Motor …» |
| `bloque-decision.tsx:152` | «vs cierre ${Y} Claudio» | «vs cierre ${Y} del motor» |
| `tabla-tiendas.tsx:203` | «Claudio vigente» | «Motor vigente» |
| `tabla-tiendas.tsx:243` | «…se repartieron con Claudio para cuadrar…; «Volver a la propuesta» las devuelve al Claudio de hoy.» | «…se repartieron con el motor por tienda para cuadrar…; «Volver a la propuesta» las devuelve al motor de hoy.» |

**Migración del prototipo** (`src/app/(app)/administracion/mesa-importar/`, solo admin)

| Archivo:línea | Antes | Después |
|---|---|---|
| `vista.ts:130` | «Corrida de Claudio vigente: …» | «Corrida del motor vigente: …» |
| `vista.ts:131` | «Recalcula Claudio en la mesa antes de importar.» | «Recalcula el motor en la mesa antes de importar.» |
| `vista.ts:349` | «…del Claudio de hoy.» | «…del motor de hoy.» |
| `vista.ts:351` | «Sin Claudio en sus tiendas: …» | «Sin cifra del motor en sus tiendas: …» |
| `vista.ts:356` | «Fuente Luis: … (Luis sale «sin plan» …)» | «Fuente plan comercial: … (el plan comercial sale «sin plan» …)» |
| `vista.ts:389` | «repartidas con Claudio» | «repartidas con el motor por tienda» |
| `vista.ts:439` | «· Claudio con venta hasta X ·» | «· motor con venta hasta X ·» |
| `importador.tsx:275` | «Claudio hoy» | «Motor hoy» (junto al «Por tienda» del reparto, `:294`, que no cambia) |
| `importador.tsx:534` | «…después la corrida de Claudio vigente.» | «…después la corrida vigente del motor.» |

**Textos que arma el servidor** (`src/lib/`; cambia el texto, no el código del aviso)

| Archivo:línea | Antes | Después |
|---|---|---|
| `mesa/avisos.ts:74` | «Luis planifica X: su cifra es referencia del grupo.» | «El plan comercial agrupa X: su cifra es referencia del grupo.» |
| `mesa/avisos.ts:76` | «No consta si el ${y1} de Luis trae …» | «No consta si el ${y1} del plan comercial trae …» |
| `mesa/avisos.ts:94`, `:116` | «…: recalcular Claudio.» | «…: recalcular el motor.» |
| `mesa/avisos.ts:108` | «Todavía no hay una corrida de Claudio con la venta de Vector2 para Y.» | «Todavía no hay una corrida del motor por tienda con la venta de Vector2 para Y.» |
| `mesa/avisos.ts:120` | «Se aprobó con el Claudio del prototipo; … con el Claudio de Vector2…» | «Se aprobó con el motor del prototipo; … con el de Vector2…» |
| `mesa/avisos.ts:147` | «…recalcular Claudio con otros parámetros…» | «…recalcular el motor con otros parámetros…» |
| `mesa/avisos.ts:154` | «(otra corrida de Claudio o un cambio en Vector2)» | «(otra corrida del motor o un cambio en Vector2)» |
| `mesa/avisos.ts:155` | «Luis planifica esta lámina junto con X: …» | «El plan comercial agrupa esta lámina con X: …» |
| `mesa/avisos.ts:156` | «No hay corrida de Claudio … pulsa “Recalcular Claudio”.» | «No hay corrida del motor por tienda … pulsa “Recalcular el motor”.» |
| `mesa/avisos.ts:157` | «Claudio cambió de corrida mientras mirabas…» | «El motor cambió de corrida mientras mirabas…» |
| `mesa/avisos.ts:165` | «…antes de recalcular Claudio.» | «…antes de recalcular el motor.» |
| `mesa/avisos.ts:168` | «(Claudio, catálogo, importación…)» | «(motor, catálogo, importación…)» |
| `mesa/avisos.ts:178`, `:179` | «Recalcula Claudio antes de …» | «Recalcula el motor antes de …» |
| `mesa/avisos.ts:189` | «Claudio se recalculó desde la vista previa…» | «El motor se recalculó desde la vista previa…» |
| `mesa/fuentes.ts:162` (`ROTULOS_FUENTE`) | «Claudio con ajustes» / «Luis» | «Motor con ajustes» / «Plan comercial» |
| `mesa/fuentes.ts:165`, `:167` | «Claudio con ajustes sin aprobar» / «Luis con ajustes sin aprobar» | «Motor con ajustes sin aprobar» / «Plan comercial con ajustes sin aprobar» |
| `mesa/servicio.ts:1443` | «Todavía no hay una corrida de Claudio: pulsa «Recalcular Claudio».» | «Todavía no hay una corrida del motor: pulsa «Recalcular el motor».» |
| `mesa/servicio.ts:1447` | «Claudio del prototipo, corte X: …» | «Motor del prototipo, corte X: …» |
| `mesa/consultas.ts:36` | «Leer la venta para Claudio tardó demasiado…» | «Leer la venta para el motor por tienda tardó demasiado…» |
| `cobertura/insumos.ts:564` | «La corrida de Claudio${de} es anterior…: recalcula Claudio en la Mesa.» | «La corrida del motor${de} es anterior…: recalcula el motor en la Mesa.» |
| `cobertura/insumos.ts:584` | «…, Claudio sin decisión …» | «…, motor sin decisión …» |
| `mesa/servicio.ts:806`, `:1023`; `mesa/servicio-exportar.ts:56` | «leer el plan de Luis» | **sin cambio**: es el contexto del registro de errores y no se ve |

**Excel** (se arman en el navegador). **Cambio visible para quien use los archivos:** los encabezados de columna del Excel de la Mesa cambian de nombre. Javier lo confirmó (respuesta 2, §13) y avisa a quien los use; en el repositorio nada lee esos encabezados. Va en el CHANGELOG de la `0.35.5` con la lista antes → después (§6.1, «Siempre»).

| Archivo:línea | Antes | Después |
|---|---|---|
| `lib/mesa/excel.ts:20` | «Claudio» / «Luis» | «Motor» / «Plan comercial» |
| `lib/mesa/excel.ts:71` (columna) | «Cierre ${Y} Claudio con ajustes» | «Cierre ${Y} motor con ajustes» |
| `lib/mesa/excel.ts:73` (columna) | «Cierre ${Y} Luis» | «Cierre ${Y} plan comercial» |
| `lib/mesa/excel.ts:76` (columna) | «${Y+1} tiendas Claudio con ajustes» | «${Y+1} tiendas motor con ajustes» |
| `lib/mesa/excel.ts:78` (columna) | «${Y+1} tiendas Luis» | «${Y+1} tiendas plan comercial» |
| `lib/mesa/excel.ts:238` | «Claudio (motor por tienda con los ajustes guardados), Vector2 (…), Luis (plan del planner) u otra cifra…» | «Motor (motor por tienda con los ajustes guardados), Vector2 (…), Plan comercial (plan del planner) u otra cifra…» |
| `lib/mesa/excel.ts:240`, `:242`; `lib/cobertura/excel.ts:199` | «Corrida de Claudio» | «Corrida del motor» |
| `lib/mesa/excel.ts:241` | «Parámetros de Claudio» | «Parámetros del motor» |
| `lib/mesa/excel.ts:245` | «Plan de Luis» / «sin plan de Luis» | «Plan comercial» / «sin plan comercial» |

**«Javier» como autor fijo de un dato** (Curvas de estacionalidad y Marcas)

El texto «escrito por Javier» sale cuando `origen === "aplicado"`, pero `ratio_aplicado` lo escribe cualquier planner o admin por `/api/proyeccion/factores` (`supabase/migrations/0018_proyeccion_anual.sql:753`): el texto puede ser falso. Se cambia por uno neutro que dice cómo se obtuvo el dato, no quién.

| Archivo:línea | Antes | Después |
|---|---|---|
| `(app)/planificacion/curvas-estacionalidad/genero-mundo/vista.ts:702`, `:992`, `:1003`, `:1536` | «escrito por Javier» | «escrito a mano» |
| `…/genero-mundo/vista.ts:945` | «factor parcial · confirmado por Javier» / «escrito por Javier» | «factor parcial · confirmado a mano» / «escrito a mano» |
| `…/genero-mundo/cierre-gm.tsx:66` | «…el sistema no calcula el factor: lo escribió Javier con este diagnóstico a la vista.» | «…el sistema no calcula el factor: se escribe a mano con este diagnóstico a la vista.» |
| `…/curvas-estacionalidad/periodos-tab.tsx:266` | «Crea los cuatro que Javier confirmó para El Niño costero: …» | «Crea los cuatro periodos acordados para El Niño costero: …» |
| `(app)/maestros/marcas/gml-por-gml.tsx:200` (`title`) | «…: Javier habló de 3 o 4; es un aviso, no un tope.» | «…: lo habitual son 3 o 4; es un aviso, no un tope.» |

#### 4.13.4 «Agrupador»

**La pestaña «Sin agrupador» se queda** con ese nombre (respuesta 3 de Javier, §13), y también la frase de la tarjeta que la nombra (`tarjeta-embarque.tsx:153`, «Asignar en «Sin agrupador» →»): si se cambiara, el enlace mencionaría una pestaña que no existe. Como la palabra sigue a la vista, la intro de Viajes y embarques la explica una vez. Las frases sueltas, que no nombran la pestaña, pasan a palabras del negocio.

| Archivo:línea | Antes | Después |
|---|---|---|
| `src/app/(app)/compras/agrupadores/agrupadores-panel.tsx:98` (intro de Viajes y embarques) | «Los agrupadores de las compras: el viaje (dónde y cuándo se compró), el embarque (qué llega junto y cuándo) y el paquete (una parte del embarque), cada uno con su comprador responsable.» | «Las compras se agrupan en viajes, embarques y paquetes: el viaje (dónde y cuándo se compró), el embarque (qué llega junto y cuándo) y el paquete (una parte del embarque), cada uno con su comprador responsable. Las compras que no están en ninguno salen en «Sin agrupador».» |
| `src/components/compras/agrupadores/vista-agrupadores.ts:101` (pestaña) | «Sin agrupador» | **sin cambio** |
| `src/components/compras/agrupadores/tarjeta-embarque.tsx:153` | «Asignar en «Sin agrupador» →» | **sin cambio** |
| `src/components/compras/reporte-agrupadores-compras.tsx:88` | «Omitidas por su agrupador» | «Omitidas por su viaje o embarque» |
| `src/components/compras/importar-compras.tsx:85` | «…la compra queda sin ese agrupador…» | «…la compra queda sin ese viaje o embarque…» |
| `src/components/compras/agrupadores/pestana-importar.tsx:93` | «…elige la que contiene los agrupadores (la hoja AGRUPADORES…)» | «…elige la que contiene los viajes y embarques (la hoja AGRUPADORES…)» |

#### 4.13.5 Pruebas que fijan estos textos (aviso para quien construye)

Varias pruebas comparan textos literales. Al construir hay que **cambiar el texto esperado**, nunca borrar la aserción. Ojo con las **negativas** (`not.toContain("Recalcular Claudio")`): después del cambio pasarían sin probar nada. Tienen que pasar a buscar también el texto nuevo.

- **Mesa y prototipo:** `tests/mesa.render.test.ts` (líneas 206-236 y 313-330, con negativas), `mesa.vista.test.ts`, `mesa.fuentes.test.ts`, `mesa.e1c.pantalla.test.ts:121-122`, `mesa.importar.test.ts`, `mesa.importar.pantalla.test.ts`, `mesa.importar-decisiones.test.ts`, `mesa.catalogo.test.ts`, `mesa.otras.test.ts`, `mesa.rutas.test.ts`.
  - **Negativa que se vuelve inútil:** `mesa.importar.pantalla.test.ts:431` usa `not.toMatch(/Claudio del prototipo|archivo_prototipo|textoOrigenCorrida/)` sobre los fuentes de la carpeta de la Mesa. Con `servicio.ts:1447` diciendo «Motor del prototipo», pasaría sin probar nada. Pasa a `/(Claudio|[Mm]otor) del prototipo|archivo_prototipo|textoOrigenCorrida/`. Antes, quien construye comprueba que ningún fuente de esa carpeta contiene legítimamente «motor del prototipo» (el aviso de `lib/mesa/avisos.ts:120` está fuera de ella).
- **Cobertura:** `cobertura.insumos.test.ts`, `cobertura.render.test.ts:101`, `cobertura.excel.test.ts:130`, `cobertura.servicio.test.ts:339` y `cobertura.igualdad-mesa.golden.json`.
  - La referencia guarda textos de avisos de la Mesa: 7 campos `texto`, todos «No consta si el 2027 de Luis…».
  - Se cambian **solo esos campos `texto`**, con un reemplazo mecánico. **No se regenera la referencia**: se guardó antes de la extracción de `resumenesDeLaminas` (bloque de M16, «Prueba de igualdad de la Mesa»).
  - Las coincidencias de `proyeccion.tienda-plan` y `rend1.igualdad-proyeccion` son datos (una nota y códigos de marca «M3»–«M5»), no textos de la app: no se tocan.
- **Códigos de módulo y «Javier»:** `crecimientos.pantalla-render.test.ts:110`, `curvas.render-06c.test.ts:128` y `:391-395`, `ia.pantalla-render.test.ts:221`, `marcas.m2b-mixta.test.ts:130` y `:190`, `proyeccion.crecimientos-render.test.ts:296`, `proyeccion.crecimientos-vista.test.ts:239`, `proyeccion.metodo6-pantalla.test.ts:125`. Antes de cerrar, `grep -rn "escrito por Javier\|confirmado por Javier" tests` para las pruebas de Curvas que fijen la insignia.
- **Viajes y embarques:** `agrupadores.integracion.test.ts` («Omitidas por su agrupador»). `agrupadores.tarjetas.pantalla.test.ts:222` («Sin agrupador») **no cambia**.
- **Rótulos con «*» que pasan a `obligatorio` (A5):** `compras.pantalla.captura.test.ts:367`, `:374` y `:430-439` («Proveedor*», «Género*», «Motivo*») y `proveedores.pantalla.render.test.ts:22` y `:81` («Nombre *», «País *»). El «*» pasa a un `<span aria-hidden>` aparte: la aserción busca el rótulo sin asterisco y, aparte, el `aria-required`.
- **Otros:** `intercompany.render.test.ts` («(M8)») y, si fijan textos de `nav`, `nav.test.ts`.
- **Ruido conocido:** en varias pruebas, «(M3)», «(M6)» o «plan de Luis» aparecen en comentarios o en nombres de prueba, no en aserciones (`curvas.estatico.test.ts:182` habla de `tipos-api.ts`). Esas no se tocan.

---

## 5. Reglas de negocio (invariantes, cada una con su prueba vitest)

| Regla | Enunciado |
|---|---|
| **R1. Glifo según la banda** | `glifoCeldaImi(imi, p)` depende solo de `bandaDe(imi, p)`: quiebre `▼▼`, bajo `▼`, sano `""`, exceso `▲`, nulo `""`. Bordes con los parámetros por defecto: 1.99 da `▼▼` (y se lee «2.0»); 2 da `▼`; 3.99 da `▼`; 4 y 8 dan `""`; 8.01 da `▲` (y se lee «8.0»); ∞ da `▲` («sin venta ▲»); 120 da `▲` («99+ ▲»); `null` da `""`. |
| **R2. Lectura por celda** | Toda celda de IMI de la grilla lleva exactamente un `sr-only` con `lecturaCeldaImi` (Quiebre, Bajo, Sano, Exceso o «sin IMI»), y el glifo va siempre `aria-hidden`. El glifo y el `sr-only` llevan `select-none` (copiar la columna da solo la cifra). |
| **R3. Colores de Inicio intactos** | `claseCeldaImi` y `CLASE_BANDA` devuelven lo mismo que en `0.35.4` (las pruebas de `tests/cobertura.vista.test.ts:88-102` no cambian). |
| **R4. Salto al contenido** | En el marcado del shell, el primer elemento enfocable es `<a href="#contenido">Saltar al contenido</a>`, va antes del menú y existe un solo `id="contenido"`, en `<main tabindex="-1">`. |
| **R5. Borde de controles** | `--borde-control` contrasta 3:1 o más con `--superficie` y con `--fondo`, calculado en la prueba a partir de `globals.css`. `COLOR_Y_FORMA`, `Switch` apagado y la mini-casilla dibujada de `ChipsMultiples` usan `borde-control` y no `border-borde` ni `bg-borde` (las casillas nativas no entran). `COLOR_Y_FORMA` lleva `aria-invalid:border-alerta`, y `alerta` contrasta 3:1 o más con `--superficie`. `--borde` no cambia de valor. |
| **R6. Medidor válido** | `MedidorImi` nunca pinta `role="meter"` sin `aria-valuenow`. Sin IMI es `role="img"` con «…: sin IMI». Con IMI, 0 ≤ `aria-valuenow` ≤ `aria-valuemax`, también con un IMI negativo o mayor que la escala. |
| **R7. Contraste del chip** | El conteo del chip seleccionado es `bg-marca-oscura text-white` y contrasta 4,5:1 o más. |
| **R8. Sin encabezados vacíos** | Ningún `<th>` de `DataTable` queda sin texto accesible. En `src/` no queda ningún **objeto `Columna`** con `titulo: ""` (prueba estática con `/clave: "[^"]+",\s*titulo: ""/` en los archivos que importan `Columna`). Los cuatro `titulo: ""` que no son columnas (`lib/mesa/servicio.ts:914`, `:915`, `:1327` y `mesa/vista-composicion.ts:170`) siguen igual. |
| **R9. Región desplazable** | `propsDesplazable(false, x)` da `{}`. `propsDesplazable(true, "Tiendas")` da `role="region"`, `aria-label="Tiendas (desplazable)"` y `tabIndex: 0`. Sin etiqueta, «Tabla (desplazable)». `ContenedorDesplazable` observa el contenedor y su `<table>`: si la tabla crece hasta desbordar sin que el contenedor cambie de tamaño, pasa a enfocable (prueba con `ResizeObserver` simulado). Su marcado del servidor es idéntico al contenedor de `0.35.4`. |
| **R10. Movimiento reducido** | `globals.css` tiene la regla `prefers-reduced-motion: reduce`. En `src/` no queda `behavior: "smooth"` literal fuera de `traer-a-la-vista.ts`. |
| **R11. Resumen de errores** | `itemsResumen` devuelve los errores no vacíos en el orden de `campos`, con las claves desconocidas al final sin destino. `tituloResumen(1)` = «Hay 1 dato por corregir» y `tituloResumen(3)` = «Hay 3 datos por corregir». `itemsVisibles(foto, vivos)` deja solo las claves de la foto que siguen en `vivos`, con el mensaje vivo, y no suma claves nuevas. `destinoDelFoco`: un ítem con destino habilitado → ese destino; dos o más → `"resumen"`; un ítem sin destino o con destino deshabilitado → `"resumen"`. `ResumenErrores` lleva `role="group"` y nunca `role="alert"`. |
| **R11b. Destino de la línea** | `destinoNodo(borrador, base)` da el id de Género sin género, el de Mundo con género y sin mundo, y el de Línea con mundo. Nunca devuelve el id de un `Select` que el formulario pinta `disabled`. |
| **R12. Obligatorios** | `Field obligatorio` pone `aria-required="true"` en su control y un «*» `aria-hidden`. En los cinco formularios que adoptan el patrón (incluido `campos-pais-region.tsx`) no quedan rótulos con «*» escrito. Un control con `aria-invalid="true"` lleva la clase `aria-invalid:border-alerta` (vía `COLOR_Y_FORMA`). |
| **R13. Pendientes** | Para los cuatro roles, «Nueva compra» está en la fila del `<h2>` «Pendientes» y no después de los avisos. La `<section>` lleva `group/pendientes` y «Sin pendientes» está en el marcado con las clases `group-has-[[data-pendiente]]/pendientes:hidden` y `group-has-[[data-pendiente-estado]]/pendientes:hidden`. Un aviso cargando o con error deja su marca; uno vacío no deja nada. |
| **R14. Sin jerga** | En `src/`, **solo en literales de texto y texto JSX** (sin comentarios ni trazos SVG, salvo `app/(app)/acerca/page.tsx`, `lib/supabase/` y los textos de registro de errores de §4.13, segundo argumento de `fallaDb` y `fallaBase`), no aparece `\bClaudio\b\|\bLuis\b\|\bJavier\b\|\bM[3-8]\b`. Con `\b`, los identificadores como `textoClaudioHoy` o `conClaudio` no cuentan. «Agrupador» no se busca con una expresión (se confunde con los contextos de `fallaDb` y con la pestaña que se queda): la prueba comprueba que las cuatro frases reemplazadas de §4.13.4 ya no están y que la intro nueva sí. |
| **R15. Objetivos de 24 px** | «Llegadas», el título de cada línea de la grilla, «Ver cobertura» y la versión del menú llevan `min-h-6`. |

## 6. Criterios de aceptación · hito BB

### 6.1 Pruebas (node, `*.test.ts`, `renderToStaticMarkup`)

**Lote 1**

- **`tests/ux10.banda-glifo.test.ts`** (puras): R1 con los bordes de la tabla, `lecturaCeldaImi` en las cuatro bandas y en «sin IMI», y R3.
- **`tests/ux10.banda-glifo.render.test.ts`**: `CoberturaVista` con `next/navigation` simulado, como `tests/cobertura.render.test.ts`, sobre `tests/cobertura.pantalla.fixture.ts` (ya trae líneas en 1.99, 2, 8, 8.01, ∞ y sin IMI):
  - cada celda de IMI tiene su `sr-only` y el glifo correcto en `<span aria-hidden="true"…>`;
  - la celda «—» lleva «sin IMI»;
  - la leyenda muestra «▼▼», «▼» y «▲» junto a Quiebre, Bajo y Exceso;
  - las casillas de banda de UX 9 llevan el glifo `aria-hidden` y conservan su `aria-label`.
- **`tests/ux10.shell.test.ts`**: R4 sobre `AppShell` con `next/navigation` y `next/image` simulados (como las pruebas de menú de UX 5). Además, una prueba estática de que el enlace de salto lleva `inert={menuAbierto}`.
- **`tests/ux10.tokens.test.ts`**: R5, con el cálculo de contraste leyendo los valores de `globals.css` (como `tests/ux8.menu.test.ts`), y R7.
- **`tests/ux10.kit-a11y.test.ts`**:
  - R6: `MedidorImi` con `valor: null`, con un valor dentro de la escala, con uno mayor que `escala` y con uno negativo;
  - B3: el enlace de Árbol lleva `underline` fijo (estática);
  - R8: `DataTable` con `tituloOculto` y con un `titulo` vacío, más la prueba estática limitada a objetos `Columna`;
  - `TarjetasDeColumnas` pinta en `sr-only` el `<dt>` de una columna con `tituloOculto`;
  - el `<h2 class="sr-only">` de Huecos y de la Mesa (estática);
  - R9, incluido el caso «la tabla crece» con `ResizeObserver` simulado;
  - R15 (estática sobre las clases).
- **`tests/ux10.movimiento.test.ts`**: R10, `comportamientoDesplazamiento()` con `matchMedia` simulado y `traerALaVista` sin DOM.
- **Ajustes:**
  - `tests/cobertura.render.test.ts:216-220`: la clase exacta de la celda de IMI suma `relative` (§4.1).
  - `tests/ui.form-clases.test.ts`: si fija la clase del borde (`border-borde-control` y `aria-invalid:border-alerta`).
  - **No cambian** (y deben seguir pasando tal cual): las seis pruebas que fijan `<div class="overflow-x-auto rounded-lg border border-borde">` (§4.8) y `tests/ux8.linea-descuadre.test.ts:42`, si se respeta el orden de clases de §4.9.

**Lote 2**

- **`tests/ux10.errores-formulario.test.ts`**:
  - R11 y R11b (puras);
  - `ResumenErrores`: `role="group"` (y ningún `role="alert"`), `tabindex="-1"`, `aria-labelledby` al `id` del título, enlaces `href="#…"` y los ítems sin destino como texto; sin ítems no pinta nada;
  - `Field` con `obligatorio`, `id` y `error`: el control lleva `id`, `aria-required`, `aria-invalid` y `aria-describedby` apuntando al mensaje;
  - `SelectorProveedor` con `error` y `obligatorio`: lo mismo sobre su `<input>`, que además lleva la clase `aria-invalid:border-alerta`.
- **`tests/ux10.adopcion-errores.test.ts`** (estáticas y de marcado):
  - R12 en `formulario-cabecera.tsx`, `nueva-compra.tsx`, `formulario-linea.tsx`, `formulario-proveedor.tsx` y `modal-embarque.tsx`: importan y pintan `ResumenErrores`, llaman a `fallo(` en el camino de la validación fallida y no tienen rótulos con «*»;
  - en Nueva compra, el resumen y el `AlertaErrorCompra` van antes de la barra de «Guardar compra» (y el `AlertaErrorCompra` ya no está arriba del formulario), y `LeyendaObligatorios` después del párrafo de cabecera;
  - con `renderToStaticMarkup` de `CamposCabecera` con `errores = { proveedor, fecha }`: dos `aria-invalid="true"` con sus `id`.
- **`tests/ux10.pendientes.test.ts`**: R13. `FranjaPendientes` para los cuatro roles con los simulados de `tests/cobertura.render.test.ts`:
  - con todo vacío, el marcado no tiene marcas y sí el «Sin pendientes» con sus clases;
  - con la Mesa en `cargando`, la marca `data-pendiente-estado="cargando"`;
  - con un pendiente de la Mesa, `data-pendiente` en su raíz.
  - Ajustar `tests/cobertura.render.test.ts:338-360`, cuyo título dice «título y «Nueva compra»»; la aserción sigue valiendo.
- **`tests/ux10.textos.test.ts`**:
  - R14, con el mismo quitado de comentarios de `tests/ux3.textos.test.ts` (o uno común) y la lista blanca explícita;
  - una aserción por cada nombre nuevo clave: «Recalcular el motor», «Motor vigente», «Con plan comercial», «Carga de venta y stock» en el `<h1>`, «escrito a mano» y la intro nueva de Viajes y embarques; y que la pestaña sigue diciendo «Sin agrupador».
- **Textos fijados por pruebas:** §4.13.5.

**Siempre:**

- `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- `APP_VERSION = "0.35.5 · UX 10"` y las pruebas estáticas de versión (`tests/curvas.estatico.test.ts`, `tests/proyeccion.pantalla.estatico.test.ts`, `tests/ux8.menu.test.ts` y `tests/cobertura.render.test.ts`, si la leen).
- CHANGELOG, con un apartado **«Cambios visibles»** que diga: (a) «Claudio» pasa a «motor por tienda» («Motor», «Recalcular el motor») y «Luis» a «Plan comercial» en la Mesa, Inicio, avisos y Excel; (b) **los encabezados de columna del Excel de la Mesa cambian de nombre**, con la lista antes → después de `lib/mesa/excel.ts:71-78`, para quien tenga fórmulas o macros que los busquen; (c) «escrito por Javier» pasa a «escrito a mano» en Curvas.
- **Medición de cierre (QA):** volver a pasar `herr/` del diagnóstico (axe en las 26 pantallas × 2 anchos). Esas herramientas viven hoy en el scratchpad de la sesión del diagnóstico (`diag-diseno/herr/`: `axe.js`, `teclado.js`, `mock-supabase.js` y otros), que se puede borrar: en el Lote 1, quien construye las copia a `scripts/diag-a11y/` **después de comprobar que no llevan datos reales de Lukers** (si el simulado de Supabase los lleva, se cambia por el fixture de pruebas). Si ya no existen, el QA las reconstruye con axe-core y Playwright y lo anota. Se espera **cero** faltas de `aria-required-attr`, `color-contrast` (chip), `link-in-text-block`, `empty-table-header`, `heading-order`, `scrollable-region-focusable` y `target-size` en Inicio. Tabulaciones hasta `<main>`: 1 con el enlace de salto.

### 6.2 Checklist manual (sección BB, solo lectura)

**Prerrequisitos:**

- la `0.35.5 · UX 10` publicada;
- usuarios admin A y comprador C1 con combinaciones;
- laptop con Chrome e iPhone (o Chrome con ventana de 375 px);
- para los pasos 3 y 14, Chrome DevTools › «Rendering» (emular deficiencia de visión y `prefers-reduced-motion`).

**Ningún paso guarda datos:** en Nueva compra y en los diálogos se pulsa «Guardar» con el formulario incompleto y después se cancela o se sale sin guardar.

1. **Versión.** El pie del menú dice `0.35.5 · UX 10`.
2. **Glifos (A).** En Inicio › «Cobertura por línea», las celdas rojas de Quiebre llevan «▼▼», las ámbar de Bajo «▼», las verdes de Sano nada y las rayadas de Exceso «▲» (también «sin venta ▲»). La leyenda y las casillas de banda muestran los mismos glifos. Los colores son los de siempre. **En la laptop (1366 px)**, compara con la `0.35.4`: la grilla no gana un desplazamiento horizontal notorio (si lo gana, se avisa antes de publicar, §4.1).
3. **Daltonismo.** DevTools › Rendering › «Emulate vision deficiencies» › Deuteranopia y después Achromatopsia: Quiebre y Sano se distinguen por el glifo. Una celda «2.0» con «▼▼» es Quiebre (1,99) y una con «▼» es Bajo.
4. **Copiar.** Selecciona y copia una columna de IMI y pégala en Excel: se pega **solo la cifra**, sin flechas ni nombres de banda («Sano», «Quiebre»), y Excel la reconoce como número. Si hay un Mac a mano, repetir en Safari.
5. **Saltar al contenido (A).** Recarga cualquier pantalla y pulsa Tab una vez: aparece arriba a la izquierda «Saltar al contenido». Enter: el siguiente Tab cae en el primer control de la pantalla, no en el menú. La URL no gana `#contenido`. En el iPhone (☰ abierto), el enlace no se alcanza.
6. **Bordes.** En Nueva compra, los campos vacíos tienen un borde gris bien visible; las tarjetas siguen con su borde suave. «Mostrar inactivos» apagado (Árbol) se distingue del fondo. Las casillas sin marcar de los filtros se ven.
7. **Chip activo.** En Árbol (o en cualquier chip con conteo), el número del chip activo se lee blanco sobre azul oscuro.
8. **Enlace en Árbol.** «N sin agrupación» va subrayado siempre.
9. **Teclado en tablas.** En Tiendas, con el iPhone o una ventana angosta, Tab llega a la tabla (con contorno) y las flechas la desplazan. En escritorio, donde la tabla cabe, Tab no se detiene en ella.
10. **Nueva compra, errores (C1).** Compras › «Nueva compra» › «Guardar compra» con todo vacío:
    - justo encima del botón aparece «Hay 2 datos por corregir» (proveedor y líneas) con un enlace por dato, y el foco queda en ese recuadro;
    - el campo Proveedor tiene el **borde rojo** y su mensaje debajo;
    - pulsa «Proveedor» en el recuadro: el foco va al campo;
    - elige un proveedor (sin guardar): «Proveedor» desaparece del recuadro, que pasa a mostrar solo «Líneas», y el borde del campo vuelve a gris;
    - arriba del formulario se lee «Los campos con * son obligatorios.».
    - Sale sin guardar.
11. **Un solo error, línea y cabecera.**
    - En Nueva compra, elige un proveedor y pulsa «Guardar compra» sin líneas: aparece «Hay 1 dato por corregir» y el foco va **directo** al botón «+ Agregar línea» (no al recuadro).
    - «+ Agregar línea» › «Agregar línea» vacío: el recuadro «Hay 3 datos por corregir» aparece arriba del diálogo con el foco y tres enlaces, «Género, mundo y línea», «Marca» y «Unidades» (la línea vacía también exige la marca; corregido tras QA, §14, H3). Pulsa «Género, mundo y línea»: el foco va a «Género». Elige género y vuelve a pulsar «Agregar línea»: el enlace lleva a «Mundo», que ya está habilitado.
    - «Editar cabecera» de un borrador propio: vacía solo la fecha y guarda; el foco va directo al campo de la fecha, en rojo.
    - Lo mismo en «Nuevo proveedor» (con «Nombre» y «País» vacíos, recuadro con dos enlaces) y en «Nuevo embarque».
    - Cancela todo.
12. **Pendientes (A y C1).**
    - Con algún pendiente: «Nueva compra» está a la derecha del título «Pendientes» y los avisos debajo.
    - Sin ninguno (prueba con C1 sin aprobaciones): se lee «Sin pendientes» y «Nueva compra» sigue a la derecha del título.
    - Mientras carga, no aparece «Sin pendientes».
13. **Textos.** Recorre Proyección (pestaña Tiendas y la explicación), Curvas, Agrupaciones de estacionalidad, Tiendas, Mesa y Viajes y embarques. No aparece ningún «(M5)», «M7…», «Claudio», «Luis» ni «Javier» como texto fijo (el nombre de quien validó un embarque es un dato y sigue).
    - La Mesa dice «Recalcular el motor»; en una lámina, la tarjeta «Por tienda» dice «Motor con venta hasta …» y su columna «Motor vigente»; las fuentes dicen «Motor» y «Plan comercial». El Excel de la Mesa tiene columnas «Cierre … motor con ajustes» y «Cierre … plan comercial».
    - Viajes y embarques dice «Las compras se agrupan en viajes, embarques y paquetes…» y la pestaña sigue llamándose «Sin agrupador».
    - En Curvas › Género y mundo, un factor escrito a mano dice «escrito a mano», no «escrito por Javier».
    - Carga de venta y stock tiene el mismo título en el menú, en la pestaña del navegador y en la pantalla.
    - «Acerca de Vector2» conserva los códigos M0 a M16.
14. **Movimiento reducido.** DevTools › Rendering › «prefers-reduced-motion: reduce»: el interruptor y los chips cambian sin animación. En Proyección › Por línea, abrir una fila salta al detalle sin desplazamiento suave.
15. **Objetivos.** En Inicio, «Llegadas», el nombre de cada línea, «Ver cobertura» y la versión del pie se pulsan sin apuntar fino.
16. **Celular (375 px).** La grilla de Inicio sigue desplazando dentro de su recuadro sin desbordar la página. Nueva compra con errores: el recuadro se ve sobre «Guardar compra».

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier):**

- «Motor por tienda» («Motor», «Recalcular el motor») y «Plan comercial» se leen bien en la Mesa, en Inicio y en el Excel (respuesta 1).
- Avisaste a quien usa el Excel de la Mesa del cambio de nombre de las columnas (respuesta 2).
- «escrito a mano» y «confirmado a mano» describen bien los factores de Curvas que antes decían tu nombre.
- Con un solo error el foco va al campo, con varios al recuadro: ¿se entiende al usarlo? (respuesta 5).

## 7. Fuera de alcance

- **Tanda 2 (UX 11, §11):**
  - A1 (un solo semáforo: el exceso azul y los nombres de Inicio en toda la app);
  - A2, el detalle de la celda con `Ayuda` y toque en vez de `title`;
  - A3 (Mesa a todo el ancho);
  - A4 (menú plegable, `IntroPantalla` en diez pantallas, cabecera del Flujo);
  - M8 (filtros en el celular);
  - M11 (sello de Huecos).
- **Tanda 3:**
  - M3 (cifras, porcentajes y fechas en Planificación y Maestros);
  - M4 (escala tipográfica);
  - M5 (capas de tokens y paleta de gráficos);
  - M6 (subrayados de `Ayuda`);
  - M7 (densidad de la grilla de Inicio);
  - B7 (iconos de hitos);
  - B11 (paleta «Ir a…»);
  - B12 (región viva para los éxitos).
- **Sin tanda asignada:**
  - B8 (Flujo en un teléfono real) y B9 (formato de `<input type="date">`).
  - El glosario de siglas (GML, GMLE, JPA, SA, IMI) enlazado desde «Acerca de»; la parte del glosario de M9.
- **Formularios que no adoptan el patrón de errores en esta tanda:** la lista de §4.11.3.
- **Scroll horizontal y objetivos pequeños fuera del alcance medido:**
  - los 33 `overflow-x-auto` escritos a mano fuera de `DataTable`;
  - «¿Cómo se lee esta pantalla?» y los «?» de `Ayuda` (16–20 px, dentro de la excepción de espaciado);
  - los encabezados ordenables de 16 px.
- Cambiar `--borde` de tarjetas y tablas, y el borde de los chips sin marcar y de las casillas nativas (el navegador dibuja el suyo).
- **Para UX 11:** el `sr-only` de `CifraImi` (`senal.tsx:80-85`) también se copia al seleccionar; se arregla con la tabla única de estados de A1.
- Cualquier cambio de color de bandas, umbrales o `parametros.ts`.
- Cambiar claves internas (`con_luis`, `sin-agrupador`, `claudio` y `luis` de `Fuente`, `claudio_sin_decision`, la hoja `AGRUPADORES`).
- Renombrar la pestaña «Sin agrupador» (decisión de Javier, respuesta 3).

## 8. Decisiones (registradas en `docs/DECISIONES.md` el 2026-12-16; siguiente libre tras las reservas: 509)

- **497 · La grilla de Inicio no depende solo del color.**
  - Glifo por banda junto a la cifra: `▼▼` quiebre, `▼` bajo, nada en sano y `▲` exceso, también «sin venta» y «99+».
  - Nombre de la banda en `sr-only` por celda; «—» se lee «sin IMI». Glifo y `sr-only` con `select-none`: copiar la columna da solo la cifra.
  - El glifo sale de `bandaDe` (valor real, 480).
  - Son los glifos definitivos por banda del semáforo unificado (505): UX 11 cambia el color del exceso, no el glifo de cada banda. Cómo asigna Compras la banda lo decide UX 11.
  - Matiza la 358 (suma el `▼▼`), la 477 (el nombre también por celda, para el lector) y la 480.
  - El detalle sigue en `title` hasta UX 11.
  - *Descartado:* un glifo en sano (ruido en más de 200 celdas), símbolos distintos por banda como ✕ o ⚠ (emojis, el problema de B7) y cambiar ya el color (lo decide A1).
- **498 · Patrón de errores de formulario del kit.**
  - `Field` con `obligatorio` e `id`, `LeyendaObligatorios`, `ResumenErrores` (`role="group"` con `aria-labelledby`, enlaces a cada campo sin tocar la URL, destinos ausentes o deshabilitados sin enlace) y `useFocoAlFallar`.
  - Campo con error en rojo: `aria-invalid:border-alerta` en `COLOR_Y_FORMA`.
  - Al fallar: con **un solo** error, el foco va directo a su campo; con dos o más, o si el único no tiene un destino enfocable, al resumen (decisión de Javier del 2026-12-16).
  - El resumen guarda las claves del intento y muestra solo las que siguen fallando, con su mensaje vivo; no suma claves nuevas hasta el siguiente intento.
  - El destino de un error compuesto (género, mundo y línea) es el primer control vacío y habilitado.
  - Los rechazos de la API sin línea conservan `role="alert"`, **no** reciben el foco y se pintan junto al resumen, sobre la barra de «Guardar».
  - Lo adoptan Nueva compra, Editar cabecera, Línea, Proveedor y Embarque.
  - *Descartado:* `role="alert"` más foco programático en el mismo elemento (se anuncia dos veces en el primer intento y una en el segundo); foco siempre al resumen, también con un error (Javier prefirió ir directo al campo); un resumen congelado que sigue listando datos ya corregidos (dos mensajes que se contradicen en pantalla).
- **499 · «Saltar al contenido» como primer elemento del shell, y `<main id="contenido" tabIndex={-1}>`.**
  - El enlace no escribe `#` en la URL y queda inerte con el menú del celular abierto.
  - Matiza la 447.
- **500 · `--borde-control` (`#8a8478`, 3,72:1 sobre blanco y 3,38:1 sobre el fondo) para campos, la casilla dibujada de `ChipsMultiples` e interruptor apagado.**
  - `--borde` sigue para tarjetas y tablas.
  - Las casillas nativas no se tocan: el navegador dibuja su propio borde.
  - *Descartado:* oscurecer `--borde` (endurece todas las tarjetas y tablas) y cambiar la clase de las casillas nativas (no cambia nada en pantalla).
- **501 · En pantalla, Excel y avisos no van códigos de módulo ni nombres de personas como método o como autor fijo.**
  - Se dice el nombre de la pantalla o el método. Lo que era «Claudio» es el **motor por tienda** («Motor» en rótulos, «Recalcular el motor» en el botón); lo que era «Luis» es el **Plan comercial**. Los factores de Curvas «escritos por Javier» pasan a «escrito a mano». Nombres confirmados por Javier el 2026-12-16.
  - Las columnas del Excel de la Mesa también se renombran (confirmado por Javier, que avisa a quien use esos archivos); va como cambio visible en el CHANGELOG.
  - La pestaña «Sin agrupador» de Viajes y embarques se queda (decisión de Javier); la intro de la pantalla explica la palabra.
  - Excepciones: `/acerca`, los textos de registro, las claves internas y los nombres que llegan como dato.
  - Prueba estática R14.
  - Una sola denominación para «Carga de venta y stock».
  - *Descartado:* «proyección por tienda» (choca con «la proyección», su pestaña Tiendas y la tarjeta «Por tienda» de la lámina).
- **502 · «Pendientes» dice «Sin pendientes» solo cuando todas las lecturas terminaron en cero.**
  - Se resuelve con CSS `:has()` sobre las marcas `data-pendiente` y `data-pendiente-estado` que ponen los avisos, con un grupo con nombre (`group/pendientes`).
  - «Nueva compra» pasa a la fila del título, para los cuatro roles.
  - Matiza la 299 y la ficha 16 §4.2 punto 3 («sin tocar sus componentes» y «solo queda «Nueva compra»»).
  - *Descartado:* un contexto en el que cada aviso informe su estado (más código y no se puede probar con el marcado) y «Sin pendientes» con todo vacío aunque esté cargando (parpadeo engañoso).
- **503 · Accesibilidad menor del kit.**
  - Medidor sin IMI como `role="img"` y `aria-valuenow` acotado entre 0 y la escala.
  - Conteo del chip activo en `marca-oscura`.
  - Enlace en texto siempre subrayado.
  - `tituloOculto` en `DataTable`, sin `titulo: ""`.
  - `<h2>` ocultos en Huecos y Mesa.
  - `DataTable` sin encabezado fijo enfocable solo si desborda, midiendo el contenedor y su tabla; las clases de foco solo con desborde (matiza la 440).
  - `min-h-6` en los cuatro objetivos de Inicio.
  - Regla global de `prefers-reduced-motion` y `comportamientoDesplazamiento()`.
- **504 · Versión `0.35.5 · UX 10`, parche, hito BB.**
  - Se construye en dos lotes (§9) y se publican juntos.
  - Commits `UX 10:`.
  - Regla de las 467 y 491: sin función nueva visible.

**Reservas para UX 11 (§11): 505 a 508.**

## 9. Construcción en dos lotes

| Lote | Puntos | Por qué juntos | Riesgo |
|---|---|---|---|
| **1 · Kit y accesibilidad** | M1, M2, B1, B2, B3, B4, B5, B6, B10, A2 | Casi todo es del kit o de una pantalla, con pruebas propias y sin textos de negocio. | Bajo. Lo más laborioso son las 41 columnas de B4 (mecánico, sin tocar los cuatro `titulo: ""` que no son columnas). |
| **2 · Formularios y textos** | A5, M10, M9 | A5 toca cinco formularios de Compras; M9 toca más de 150 textos y una docena de pruebas que los fijan, incluida la referencia de igualdad de la Mesa. | Medio. Cambiar textos fijados por pruebas, sobre todo las negativas (§4.13.5). |

- Orden dentro del Lote 2: A5 (Nueva compra → Editar cabecera → Línea → Proveedor → Embarque), después M10 y al final M9.
- QA puede revisar el Lote 1 mientras se construye el 2.
- Se publican juntos como `0.35.5 · UX 10`. Si Javier quisiera el Lote 1 antes, el Lote 2 tomaría `0.35.6 · UX 10b` con su propia sección del checklist; no es lo previsto. En ese caso chocaría con `0.35.6 · SEG 1` (`seg1-correcciones-diagnostico.md`), que ya prevé correrse a la siguiente versión, decisión y letra libres al cerrar.
- Cada lote cierra con `lint`, `tsc`, `vitest` y `build` en verde y su commit (o commits) `UX 10:`.
- Al terminar, `qa` y `seguridad` (sin superficie nueva, revisión corta), después `pruebas` y `documentador`: DECISIONES 497 a 504 y reservas 505 a 508, CHANGELOG, PLAN, checklist BB y esta ficha.

## 10. Notas para quien construye

- **Next.js.** Este repo usa una versión de Next con cambios incompatibles (`AGENTS.md`). Antes de tocar el shell, `<main>` o los enlaces, hay que leer la guía que corresponda en `node_modules/next/dist/docs/`. El enlace de salto es un `<a>` nativo a propósito.
- **`DataTable` sigue sin `"use client"`.** La medición de B5 vive en `ContenedorDesplazable`, como `ContenedorFijo` (UX 5).
- **Ninguna clase de botón copiada a mano** (decisión 463). El «Nueva compra» de M10 sigue siendo `EnlaceBoton`.
- **Reutilizar lo que ya hay:** `traerALaVista` para desplazar; el `ref` y `tabIndex` de `Alert` como precedente del foco por programa (`deshacer-modal.tsx:296`); el patrón `relative` + `sr-only` de `CifraImi` para las celdas que desplazan.
- **Los textos de M9 son literales.** Si un texto se arma con plantillas, se cambia la parte fija y no se toca la lógica.

## 11. Tanda 2 (decidida, se construye después como UX 11)

Javier decidió el 2026-12-15 las dos cuestiones de fondo que el diagnóstico le dejaba y aprobó los dos rediseños. **No se especifica aquí:** la ficha UX 11 se escribe después de cerrar UX 10. Se propone registrar ya estas cuatro como **decisiones 505 a 508** (decisiones de producto con fecha). Las decisiones de construcción de UX 11 tomarán las siguientes libres de ese momento.

### 11.1 Las cuatro decisiones

| Reserva | Decisión de Javier (2026-12-15) | Hallazgos | Decisiones que revierte o matiza |
|---|---|---|---|
| **505** | **El exceso va en azul con ▲ en toda la app; el rojo queda solo para el quiebre.** Los glifos por banda son los de la 497 (`▼▼` quiebre, `▼` bajo, sin glifo sano, `▲` exceso); cómo asigna Compras la banda a cada fila lo decide UX 11 (11.3, preguntas 1 y 2). | A1 (color) | **Revierte la 477** en el color del exceso (rojo con rayas y franja roja) y **la 482** en `--exceso-suave` (rosa) y la franja roja de las pastillas. **Confirma la 358** y la extiende a Inicio, al indicador y al Excel. |
| **506** | **Los nombres de banda son los de Inicio en toda la app: Quiebre, Bajo, Sano y Exceso, definidos por el IMI.** Compras deja «Falta» y «Al día». | A1 (vocabulario) | **Matiza la 358** (Compras decidía solo «bajo el mínimo» y «sobre el máximo») y las etiquetas de señal de Compras (`senal.tsx`, `ETIQUETA_*` de `vista-flujo.ts`, `vista-huecos.ts`, `filtros-compartidos.ts` y `lib/flujo/tipos-api.ts`). Toca los filtros que viajan entre Huecos y Flujo (**356, 411, 476**: hoy usan `falta`): habrá que mantener `estado=falta` y `solo=falta` como alias en la URL. **Matiza la 305** (dos IMI distintos con los mismos nombres; ver 11.3). |
| **507** | **Mesa: con una lámina abierta, la lista pasa a un selector compacto; la columna de entrada queda fija a la derecha; «Guardar ajustes», «Aprobar lámina» y el estado van en una barra pegada al pie.** | A3 | **Extiende la 440 y la 441** (clases de `tabla-fija.ts`) con una columna fija a la **derecha**, que hoy no existe. Cambia la disposición de la Mesa de la ficha 07j (rejilla `minmax(16rem,22rem)` de `mesa-panel.tsx:556`). Hay que revisar al especificar si alguna decisión de 07j (181–230) fija esa disposición; ninguna la menciona de forma explícita. |
| **508** | **Menú lateral plegable a una tira de iconos en escritorio, con la preferencia recordada; `IntroPantalla` en las diez pantallas con párrafo largo.** | A4 | **Extiende la 417** (plegado recordado por usuario y navegador en `localStorage`) al menú entero. **Extiende la 465**, que dejaba fuera Flujo, Mesa, Fotos de la proyección y Revisión por línea «hasta que se acorte su primera frase»: hay que acortar esas primeras frases, y eso cambia textos. Las diez pantallas son Flujo, Mesa, Viajes y embarques, Venta y stock, Árbol, Responsables, Estacionalidad, Revisión por línea, Tiendas y Usuarios. |

### 11.2 Alcance de UX 11

- **A1:** una sola tabla de estados de IMI en `src/lib` (nombre, color, glifo, definición), que usan Inicio, Flujo, Huecos, Mesa y el Excel. Los glifos de la 497 pasan de `vista-cobertura.ts` a esa tabla.
- **A2, segunda parte:** el detalle de cada celda (stock y venta promedio) con `Ayuda` por clic o toque en vez de `title`. Cambia la línea «el detalle de cada celda de IMI va en `title` nativo» del bloque de M16 (299–316) y **matiza la 466** (que dejaba en `title` las definiciones repetidas por celda).
- **A3:** Mesa a todo el ancho (507).
- **A4:** menú plegable e `IntroPantalla` (508), más la cabecera del Flujo: chips y filtros en un renglón y la descripción de la tarjeta de totales a una `Ayuda`.
- **M8:** filtros en el celular detrás de «Filtros (n)», con las etiquetas «×» de lo aplicado (el patrón «Más filtros» de la **413**), y los grupos de alcance y de estado diferenciados en Viajes y embarques.
- **M11:** el sello de Huecos dice cuándo («Quiebre en oct», «Bajo en feb», con los nombres de la 506) y el medidor marca el mes del problema.
- **Versión:** la decide su ficha. Por la regla de la 491, un menú plegable puede contar como función nueva visible y tomar versión menor.

### 11.3 Preguntas que la ficha UX 11 tendrá que cerrar (no bloquean UX 10)

1. **Dos IMI con los mismos nombres.** Inicio usa el IMI a 3 meses con bandas 2, 4 y 8 (305 y 477). Compras usa el IMI del Flujo a 12 meses con `imi_min` e `imi_max` de `flujo_parametros`, y no tiene umbral de quiebre. ¿Compras gana un parámetro `banda_quiebre` propio? ¿Los nombres se aplican a cada IMI con su banda, o se unifica la medida?
2. **«Falta» y «Quiebre» de Compras no son una banda de un mes.** Hoy son la peor señal del horizonte («el stock se agota en oct», saldo por debajo del mínimo). Definirlas por IMI (506) cambia qué filas salen en «Falta» o «Bajo» y el filtro `estado` de Huecos. Hay que decir con qué mes se decide (¿el primero, como la 496?) y si `VERSION_METODO_FLUJO` sube.
3. **Color de «Bajo».** Hoy es ámbar en Inicio y naranja-rojo (`alerta`) en Compras. Con el rojo reservado al quiebre, ¿Bajo queda en ámbar en toda la app?
4. **Rayado del exceso.** Con el azul, ¿se quitan las rayas y la franja (ya no hacen falta para separarlo del quiebre) o se conservan?

## 12. Revisión incorporada (2026-12-16)

Revisión independiente del `arquitecto-revisor` (opus): sin bloqueantes, 9 hallazgos importantes y 13 menores. Se incorporaron todos los importantes y once menores; dos menores se aceptaron en parte.

### 12.1 Importantes (todos incorporados)

| Hallazgo | Qué cambió | Dónde |
|---|---|---|
| **I-1** · el `sr-only` de la celda se copia | `select-none` también en el `sr-only`; el paso 4 pide «solo la cifra, sin flechas ni nombres de banda» y se pega en Excel; `CifraImi` anotado para UX 11 | §4.1, R2, paso 4, §7, 497 |
| **I-2** · el enlace «Línea» apunta a un `Select` deshabilitado | destino dinámico de `nodo` (primer `Select` vacío y habilitado; etiqueta «Género, mundo y línea»; `destinoNodo` pura, R11b); `ResumenErrores` pinta sin enlace los destinos ausentes o deshabilitados; destino de `marca` según el tipo de línea; paso 11 corregido (los errores reales son `nodo` y `unidades`) | §4.11.1, §4.11.3, R11b, paso 11 |
| **I-3** · ningún campo con error se marca en rojo | `aria-invalid:border-alerta` en `COLOR_Y_FORMA` (y en `SelectorProveedor` si no lo hereda) | §4.3, R5, R12, paso 10 |
| **I-4** · `role="alert"` más foco se anuncia dos veces | `ResumenErrores` pasa a `role="group"` con `aria-labelledby`; el resumen muestra solo las claves del intento que siguen fallando (`itemsVisibles`); con un error, foco directo al campo (respuesta 5); `AlertaErrorCompra` conserva `role="alert"` y deja de recibir el foco | §4.11.1, §4.11.2, R11, 498 |
| **I-5** · `ResizeObserver` solo en el contenedor | observa el contenedor y su `<table>` con el patrón de `useContenedorFijo`; caso «la tabla crece» en R9 | §4.8, R9, 503 |
| **I-6** · la prueba de `titulo: ""` obliga a tocar el servidor | R8 limitada a objetos `Columna`; conteo corregido (45 resultados, 41 columnas) y los cuatro que no son columnas, nombrados y excluidos | §4.7, R8 |
| **I-7** · «proyección por tienda» choca con «la proyección» y con «Por tienda» | «motor por tienda» / «Motor» / «Recalcular el motor» (elegido por Javier, respuesta 1); todas las tablas de §4.13.3 reescritas | §4.13, 501 |
| **I-8** · falta «escrito por Javier», que además puede ser falso | inventario nuevo en §4.13.3 con texto neutro («escrito a mano», «confirmado a mano», «los cuatro periodos acordados», «lo habitual son 3 o 4»); `\bJavier\b` en R14; «Validado por {nombre}» queda como dato | §4.13, R14, paso 13 |
| **I-9** · faltan pruebas en §4.13.5 | negativa de `mesa.importar.pantalla.test.ts:431` con su nueva expresión; once pruebas positivas más; las de rótulos con «*»; nota sobre los goldens | §4.13.5 |

### 12.2 Menores

| Hallazgo | Decisión | Dónde |
|---|---|---|
| **M-1** · el enlace de salto queda sin relleno | Incorporado: `focus:px-4 focus:py-2` y `focus({ preventScroll: true })` | §4.2 |
| **M-2** · `aria-valuenow` negativo | Incorporado: acotado entre 0 y la escala | §4.4, R6, 503 |
| **M-3** · B5 sin tocar pruebas | Incorporado: clases de foco solo con desborde; las seis pruebas no cambian y se quita el ajuste de `ux5` | §4.8, R9, §6.1 |
| **M-4** · la clase de la celda está fijada | Incorporado en «Ajustes» del Lote 1 | §4.1, §6.1 |
| **M-5** · casillas nativas | Incorporado: las nativas no se tocan; solo la casilla dibujada de `ChipsMultiples` | §4.3, R5, 500, §7 |
| **M-6** · grupo con nombre | Incorporado: `group/pendientes` | §4.12, R13, 502 |
| **M-7** · «también en Compras» se adelanta a §11.3 | Incorporado: «glifo definitivo por banda; cómo asigna Compras la banda lo decide UX 11» | §4.1, 497, 505 |
| **M-8** · la grilla se ensancha | Incorporado: medición a 1366 px en el paso 2 y salida prevista (`text-[0.6em]`) | §4.1, paso 2 |
| **M-9** · expresión de R14 | Incorporado: `\b` en los cuatro términos, solo literales y JSX; «agrupador» por lista explícita de frases | R14 |
| **M-10** · «País *» y «Unidades*» | Incorporado; además se corrige «Marca del lote», que no existe, por «Marca al barrer» | §4.11.3, R12 |
| **M-11** · errores de la API arriba y de validación abajo | Incorporado, con un matiz: el `AlertaErrorCompra` se mueve junto al resumen, pero no recibe el foco (conserva su `role="alert"`, como pide I-4) | §4.11.1, §4.11.2 |
| **M-12** · la medición depende del scratchpad | **En parte:** copiar `herr/` a `scripts/diag-a11y/` solo si no lleva datos reales de Lukers (regla de `CLAUDE.md`); si no, el QA lo reconstruye. No se impone copiar a ciegas | §6.1 |
| **M-13** · choque de versión con SEG 1 | Incorporado como nota: si el Lote 2 se separa, SEG 1 se corre, como su ficha ya prevé | §9 |

**Descartado:** nada de fondo. En M-12 se descartó solo copiar las herramientas sin revisarlas. De la propuesta de I-4 se descartó una de sus dos variantes («mantener `role="alert"` y no mover el foco» para el resumen): con el foco directo al campo que pidió Javier, el foco es el mecanismo de anuncio, y la región viva sobra. Esa variante sí se usa para `AlertaErrorCompra`, que es un mensaje asíncrono de la API.

## 13. Respuestas de Javier (2026-12-16) y preguntas abiertas

1. **Nombres de los métodos de la Mesa.** «Claudio» pasa a **«motor por tienda»** en frases, **«Motor»** en rótulos cortos y **«Recalcular el motor»** en el botón. «Luis» pasa a **«Plan comercial»**. Aplicado en §4.13.3 y en la 501.
2. **Columnas del Excel de la Mesa.** **Sí se renombran**; Javier avisa a quien use esos archivos. Va como cambio visible en el CHANGELOG (§6.1).
3. **Pestaña «Sin agrupador».** **Se queda** con ese nombre, y la frase de la tarjeta que la nombra también. Las otras frases con «agrupador» pasan a «viaje o embarque»; la intro de Viajes y embarques explica la palabra (§4.13.4).
4. **«Nueva compra» en Inicio.** A la derecha del título «Pendientes» (§4.12).
5. **Foco tras un error de formulario.** Con **un solo** error, foco **directo al campo**; con varios, al resumen; y nunca `role="alert"` con foco a la vez (§4.11.1, 498).

**Preguntas abiertas:** ninguna bloquea la construcción. Los textos neutros de los factores de Curvas («escrito a mano», «confirmado a mano») se construyen así, y Javier los confirma en la validación de negocio del hito BB.

## 14. Arreglos tras QA (2026-12-16)

QA dio **APTO** sin bloqueantes, con un hallazgo importante, cuatro menores y dos informativos. La medición de cierre con `scripts/diag-a11y/` (axe en 26 pantallas, escritorio y celular, `0.35.4` frente al árbol de trabajo) dejó en cero las siete reglas que el diagnóstico marcaba (`aria-required-attr` 2→0, `color-contrast` 2→0, `empty-table-header` 6→0, `heading-order` 4→0, `link-in-text-block` 2→0, `scrollable-region-focusable` 2→0, `target-size` 6→0), sin faltas nuevas. Seguridad, APTO sin hallazgos (no hay superficie nueva). H1 a H5 los corrigió `frontend`; H6 y H7 eran de documentación.

| Hallazgo | Qué pasaba | Qué se hizo |
|---|---|---|
| **H1** · importante, viene de antes | En todo campo con `Field`, el mensaje de error (y la ayuda) estaba dentro del `<label>` que envuelve al control: entraba en el nombre accesible y además en `aria-describedby`, y el lector lo decía dos veces (nombre «Nombre Escribe el nombre del proveedor.» y, como descripción, otra vez el mensaje). No lo introdujo UX 10, pero con el foco directo al campo (§4.11.1) era lo primero que se oía, y rompía la promesa de leer el mensaje una sola vez. | El `<label>` envuelve solo el rótulo, el «*» y el control (clic en el rótulo sigue enfocando el control); el mensaje y la ayuda van fuera, enlazados por `aria-describedby`. Sin cambio visual. Prueba de que el texto del error no queda dentro del `<label>`. |
| **H2** · menor | Con el glifo a `0.7em`, la grilla de Inicio pasaba de 1788 a 1942 px a 1366 px (columna de mes de 94 a 106 px). La página no desbordaba; la tabla ya desplazaba dentro de su recuadro. Es la salida prevista en §4.1 y en el paso 2. | El glifo baja a `text-[0.6em]` con interletrado apretado en «▼▼», sin perder `select-none` ni `aria-hidden`. |
| **H3** · menor | El `Select` de Marca de una línea específica (`formulario-linea.tsx`) es obligatorio pero no llevaba `aria-required`: el «*» estaba solo en el encabezado del grupo. | Lleva `aria-required` y, cuando falta, `aria-invalid` y `aria-describedby`, como los demás campos del patrón. |
| **H3a** · checklist | El paso 11 esperaba dos enlaces («Género, mundo y línea» y «Unidades») al pulsar «Agregar línea» con todo vacío. Salen **tres**, porque la línea vacía también exige la marca (`validarLinea` en `vista-captura.ts`). | Paso 11 corregido aquí (§6.2) y en la sección BB del checklist: «Hay 3 datos por corregir», con «Género, mundo y línea», «Marca» y «Unidades». |
| **H4** · menor | En el embarque, «Viaje» e «Ingreso al stock» recibían `aria-invalid` sin `aria-describedby`, y el error de Viaje solo salía en el recuadro, no bajo el campo. Camino raro: solo con un error de zod en `viaje_id` o `fecha_ingreso_estimada`. | El error de Viaje se pinta bajo el campo y los dos se enlazan por `aria-describedby`. |
| **H5** · menor | Las regiones desplazables de `DataTable` sin `etiqueta` se anunciaban como «Tabla (desplazable)», por ejemplo en Tiendas. La ficha lo admitía (R9). | Las tablas visibles de las pantallas principales pasan su `etiqueta`: «Tiendas (desplazable)» y similares. Las que quedan sin ella siguen con el nombre genérico. |
| **H6** · informativo | La `nota` de `COBERTURA_POR_DEFECTO` en `src/lib/cobertura/parametros.ts` pasó de «Valores de la spec de Javier…» a «Valores por defecto acordados…», aunque §7 dejaba ese archivo fuera de alcance. Lo exige R14 (`\bJavier\b` en literales de `src/`). | Se acepta y queda anotado: es solo texto, viaja en `parametros.nota` de `/api/cobertura` y no se pinta en pantalla. No cambia ningún parámetro, umbral ni color, que es lo que §7 protegía. |
| **H7** · informativo | Faltaban el CHANGELOG (con «Cambios visibles» y la lista antes → después de las columnas del Excel de la Mesa), las decisiones 497 a 504 y la sección BB del checklist. | Hecho por `documentador`: `docs/CHANGELOG.md`, `docs/DECISIONES.md`, `docs/pruebas/cowork-checklist.md` (BB), `docs/PLAN.md`, `README.md` y el mapa de pruebas de usuario. |

**Quedan abiertos (para una tanda siguiente).** (1) En `src/app/(app)/maestros/intercompany/dialogo-regla.tsx` los errores de `campoError` siguen dentro del `<label>` y se leen dos veces (lo mismo que H1); ese formulario está entre los que §4.11.3 deja para después y su prueba exige `role="alert"`. (2) La ayuda «N marcadas» del `SelectorLineas` (`src/app/(app)/maestros/estacionalidad/comunes.tsx`) ya no entra en el nombre accesible y no queda enlazada, porque el control es propio; es un filtro y el efecto es menor. (3) Unas 75 tablas secundarias (importadores, IA, detalles de venta y stock, diálogos) siguen sin `etiqueta` en `DataTable`.

**Cambios respecto a la especificación.** Además de H6, dos cosas se apartan de lo escrito arriba. Las herramientas del diagnóstico sí se copiaron a `scripts/diag-a11y/` (no llevaban datos reales: Supabase simulado con usuarios ficticios y respuestas de `/api` volcadas desde los fixtures sintéticos de `tests/`), y quedan fuera de la build, de la suite de vitest y del chequeo de tipos (`tsconfig.json` excluye la carpeta); lo recoge la decisión 504. Y el `<label>` de `Field` ya no envuelve el mensaje ni la ayuda (H1), lo que completa el contrato de §4.11.1 y queda en la 498.
