# UX 10 · Tanda 1 del diagnóstico de diseño (accesibilidad y arreglos de un día)

> **Estado: especificación del `arquitecto` (opus) del 2026-12-15, sobre `0.35.4 · UX 9` (`0b4d0c0`). Sin construir.** Fuente: `docs/diagnosticos/2026-12-15-diseno.md`, §5 «Tanda 1», con las capturas y mediciones de `diag-diseno/` (`axe.json`, `recon.json`, `cap/`).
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

**Glifos (definitivos: son los del semáforo unificado que Javier decidió el 2026-12-15, §11; UX 11 no los cambia):**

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
  3. `<span className="sr-only">, {lectura}</span>` (sin coma cuando la cifra es «—»).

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
  - Clases: `sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 rounded-md bg-superficie px-4 py-2 text-sm font-medium text-marca-oscura shadow-lg focus-visible:outline-2 focus-visible:outline-marca tactil:min-h-11`.
  - Con el ☰ abierto se vuelve `inert`: el foco ya está atrapado en el menú (decisión 447) y el enlace apuntaría a una columna inerte.
  - `onClick`: `preventDefault()`, foco a `document.getElementById("contenido")` y `traerALaVista` sin cambiar el `#` de la URL. Las pantallas guardan su estado en la URL (decisión 459) y un `#contenido` se arrastraría a «Atrás».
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
- `src/components/ui/switch.tsx`: el interruptor apagado pasa de `bg-borde` a `bg-borde-control`. La perilla blanca sobre la pista da 3,72:1.
- Casillas:
  - `src/components/ui/checkbox.tsx`, `src/components/ui/select-multiple.tsx:116`, `src/app/login/login-form.tsx:121` y `src/app/(app)/planificacion/curvas-estacionalidad/formulario-periodo.tsx`: `border-borde` pasa a `border-borde-control`.
  - Ojo: con la apariencia nativa, Chrome dibuja su propio borde (`#767676`, 4,5:1) y esa clase no tiene efecto. Se cambia para que el kit diga una sola cosa, y el checklist lo comprueba en la pantalla.
  - `src/components/ui/chips-multiples.tsx:52`: la mini-casilla dibujada (`span` con borde) sin marcar pasa a `border-borde-control`.
- Controles hechos a mano (los únicos con `focus:border-marca` fuera del kit): `curva-usuario-editor.tsx:188`, `marcas-barrer/bloque-reparto.tsx:387` y `marcas-barrer/celda-porcentaje.tsx` pasan a `border-borde-control`.
- **No se tocan:** chips sin marcar (`chips.tsx`, `chip-filtro.tsx`), que llevan texto que los identifica; contenedores de `DataTable` y paneles de `SelectMultiple` y `SelectorProveedor`, que no son controles.

**Decisiones que matiza:** ninguna. Extiende la familia de tokens de la 360 sin cambiar sus valores.

---

### 4.4 B1 · medidor sin `aria-valuenow` (Lote 1)

**Archivo:** `src/components/compras/senal.tsx`, `MedidorImi` (líneas 51-58).

- **Sin IMI** (`valor === null`): `role="img"` con `aria-label={`${etiqueta}: sin IMI`}`, sin `aria-value*`. axe lo marcaba como crítico.
- **Con IMI:** sigue siendo `role="meter"`, con `aria-valuenow={Math.min(valor, escala)}`. Un valor por encima de `aria-valuemax` es inválido; `aria-valuetext` sigue diciendo el valor real.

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
- Las **41 columnas** con `titulo: ""` de `src/` (lista con `grep -rn 'titulo: ""' src`) pasan a un título con `tituloOculto: true`:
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
  - **solo si desborda**, aplica `propsDesplazable(true, etiqueta)`.
- `propsDesplazable(desborda, etiqueta)`, pura, en `tabla-fija.ts`:
  - con desborde: `{ role: "region", "aria-label": `${etiqueta || "Tabla"} (desplazable)`, tabIndex: 0 }`;
  - sin desborde: `{}`.
- La clase del contenedor suma `focus-visible:outline-2 focus-visible:outline-marca`.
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
| `Field` gana `id?: string` | `form.tsx` | Se lo pasa al control si este no trae uno. Es el destino del enlace del resumen. `aria-invalid` y `aria-describedby` siguen como hoy cuando hay `error`. |
| `LeyendaObligatorios` y `TEXTO_OBLIGATORIOS` | `form.tsx` | `TEXTO_OBLIGATORIOS = "Los campos con * son obligatorios."`, en `text-xs text-tinta-suave`, arriba de cada formulario que lo adopta. El formulario de proveedor ya lo dice en su `descripcion`: pasa a usar la misma constante. |
| `itemsResumen(errores, campos)` y `tituloResumen(n)`, puros | nuevo `src/components/ui/errores-formulario.ts` | `campos` es la lista ordenada `{ clave, etiqueta, destino }` del formulario. Devuelve los errores no vacíos **en el orden de los campos**, con `{ clave, etiqueta, mensaje, destino }`. Las claves que no están en `campos` (`general`) van al final sin destino. `tituloResumen(1)` = «Hay 1 dato por corregir»; `tituloResumen(n)` = «Hay n datos por corregir». `idCampo(base, clave)` = `${base}-${clave}`. |
| `ResumenErrores` | nuevo `src/components/ui/resumen-errores.tsx` (`"use client"`) | `<div role="alert" tabIndex={-1} aria-labelledby=…>` con el estilo de `Alert` de tono `alerta` y `outline-none`, el título y una lista. Cada ítem con destino es un enlace `href="#destino"` cuyo clic hace `preventDefault()`, enfoca el campo y llama a `traerALaVista`, sin escribir `#` en la URL (decisión 459). Recibe `ref`. Sin ítems no pinta nada. |
| `useFocoAlFallar()` | nuevo `src/components/ui/use-foco-al-fallar.ts` | Devuelve `{ ref, foto, fallo(errores) }`. `fallo` guarda una **foto** de los errores de ese intento y sube un contador; un efecto, con el contador > 0, enfoca `ref.current` y lo trae a la vista. La foto **no** se recalcula al escribir, para que el `role="alert"` no se vuelva a anunciar con cada tecla. Los mensajes de cada campo sí se actualizan en vivo. El resumen desaparece cuando la validación actual ya no tiene errores. |

**Regla del foco:** al fallar la validación, el foco va **siempre al resumen**, también con un solo error. El resumen anuncia cuántos datos faltan y cada enlace lleva a su campo. Una sola regla para todos los formularios; se descartó «al campo si es uno solo, al resumen si son varios» porque deja dos comportamientos que aprender. Javier puede cambiarlo (pregunta 5).

**Rechazos de la API que no apuntan a una línea:** el `AlertaErrorCompra` gana `ref`, se pinta con `tabIndex={-1}` y recibe el foco del mismo modo. Hoy queda arriba, fuera de la vista. Cuando el rechazo apunta a una línea, sigue abriendo su diálogo con el texto de la API, como hasta ahora.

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
  - El destino de `lineas` es el botón principal del vacío de Líneas: «+ Agregar línea» o, con hueco, «Completar la línea». Lleva `id={idCampo(base, "lineas")}`.
  - `ResumenErrores` va **justo encima de la barra de «Total» y «Guardar compra»**: se ve sin desplazar desde el botón y, al enfocarse, ya está a la vista.
  - Reemplaza el `<Alert>{validacion.errores.general}</Alert>` suelto (línea 258): `general` entra en el resumen.
  - El aviso de `errores.lineas` junto a la tarjeta de Líneas (línea 335) se queda: es el mensaje del campo.
  - En `guardar()`, si `!validacion.cuerpo`, se llama a `fallo(validacion.errores)` antes del `return`. Si la API rechaza sin línea, el foco va a `AlertaErrorCompra`.

#### 4.11.3 Qué formularios lo adoptan en esta tanda y cuáles quedan

**Lo adoptan** (los de más uso del comprador y del planner en Compras):

| Formulario | Archivo | Notas |
|---|---|---|
| Nueva compra | `nueva-compra.tsx` | §4.11.2 |
| Editar cabecera | `formulario-cabecera.tsx`, `DialogoCabecera` | Comparte `CamposCabecera`. «Motivo*» pasa a `obligatorio`. El resumen va arriba del cuerpo del `Modal`, y enfocarlo desplaza ese cuerpo. |
| Agregar o editar línea | `formulario-linea.tsx` (`FormularioLinea` y `DialogoLinea`) | 16 `Field`. Los rótulos con «*» (Género, Mundo, Línea, Equivalencia, Marca del lote, Llegada esperada, Tienda, Motivo) pasan a `obligatorio`. Los `campos` siguen el orden de `ErroresLinea` en pantalla. `errores.entregas` (línea 388) apunta al primer mes de entrega. |
| Proveedor (ficha) | `src/components/proveedores/formulario-proveedor.tsx` | Reemplaza el `errorApi` «Revisa los campos marcados en rojo.» por el resumen. Los errores de la API (nombre repetido, cambio) siguen en su `Alert` con sus botones. Los errores de contactos enlazan al campo del contacto si tiene `id`; si no, van sin enlace. «Nombre *» pasa a `obligatorio`. |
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
  - La `<section>` gana `group`.
  - El título pasa a una fila `flex items-center justify-between gap-2`: `<h2>Pendientes</h2>` a la izquierda y el `EnlaceBoton` «Nueva compra» (mismo destino, variante y tamaño) a la derecha. Es una acción de la sección, no un ítem. Sigue para los cuatro roles.
  - Debajo, los cuatro avisos con sus mismas condiciones de rol.
  - Al final, `<p className="text-sm text-tinta-suave group-has-[[data-pendiente]]:hidden group-has-[[data-pendiente-estado]]:hidden">Sin pendientes</p>`.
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
- nombres de personas como nombre de un método («Claudio», «Luis») o de una tienda escrita a mano («Benavides»);
- el término de código «agrupador».

En su lugar va **el nombre de la pantalla del menú** o **el método**. El nombre de la tienda que llega como dato (`apertura`) sigue siendo dato.

| Código o nombre | Se dice |
|---|---|
| M3 | «Agrupaciones de estacionalidad» (en botones cortos, «Agrupaciones», «Asignación» o «Faltantes», sin el código) |
| M4 | «Tiendas y aperturas» |
| M5 | «Venta y stock» |
| M6 | «Curvas de estacionalidad» (en botones cortos, «Curvas») |
| M7 | «la proyección» |
| M8 | «Compras» o «el Flujo de Compras» |
| Claudio (motor por tienda) | «proyección por tienda»; en rótulos y columnas cortas, «Por tienda»; el botón, «Recalcular por tienda» |
| Luis (plan del planner) | «plan comercial»; en rótulos, «Plan comercial» (nombre por defecto, pregunta 1) |
| agrupador o agrupadores | «viaje o embarque», «viajes y embarques» |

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
| `grilla-cobertura.tsx:100` (ayuda de «Venta Mesa») | «…la propuesta de Claudio con sus ajustes…» | «…la proyección por tienda con sus ajustes…» |
| `grilla-cobertura.tsx:233` | «…la propuesta de Claudio (con sus ajustes y aperturas) se multiplica…» | «…la proyección por tienda (con sus ajustes y aperturas) se multiplica…» |
| `vista-cobertura.ts:213` | «…ni propuesta de Claudio para esta línea…» | «…ni proyección por tienda para esta línea…» |
| `vista-cobertura.ts:219` | «…se usa la propuesta de Claudio.» | «…se usa la proyección por tienda.» |
| `cobertura.tsx:272` | «…la propuesta de Claudio con sus ajustes…» | «…la proyección por tienda con sus ajustes…» |
| `cobertura.tsx:274` | «Las tiendas que abren (como Benavides) suman venta…» | «Las tiendas que abren suman venta…» |
| `cobertura.tsx:274-275` | «…usa la propuesta de Claudio, aunque…» | «…usa la proyección por tienda, aunque…» |
| `cobertura.tsx:286` | «…no tiene corrida de Claudio: …» | «…no tiene proyección por tienda calculada: …» |
| `cobertura.tsx:503` | «…, Claudio sin decisión …» | «…, por tienda sin decisión …» |
| `cobertura.tsx:506` | «…sin propuesta de Claudio en las líneas sin decisión…» | «…sin proyección por tienda en las líneas sin decisión…» |

**Mesa** (`src/app/(app)/planificacion/mesa/`)

| Archivo:línea | Antes | Después |
|---|---|---|
| `mesa-panel.tsx:123`, `:160`, `:523`; `lamina.tsx:37`; `pestana-corridas.tsx:92` | «Recalcular Claudio» | «Recalcular por tienda» |
| `mesa-panel.tsx:425` | «Claudio recalculado con venta hasta X.» | «Proyección por tienda recalculada con venta hasta X.» |
| `mesa-panel.tsx:463` (intro) | «…compara la proyección por tienda de Claudio con Vector2 y con el plan de Luis,…» | «…compara la proyección por tienda con la de Vector2 y con el plan comercial,…» |
| `mesa-panel.tsx:518` | «Todavía no hay una corrida de Claudio con la venta de Vector2» | «Todavía no hay una proyección por tienda con la venta de Vector2» |
| `mesa-panel.tsx:519` | «Recalcula Claudio para trabajar la mesa: las láminas pendientes muestran Claudio «—» hasta entonces,…» | «Recalcula por tienda para trabajar la mesa: las láminas pendientes muestran «—» en «Por tienda» hasta entonces,…» |
| `vista-composicion.ts:27` | «Recalcula Claudio primero» | «Recalcula por tienda primero» |
| `vista-composicion.ts:294` | «Parte según Claudio con los ajustes de hoy.» | «Parte según la proyección por tienda con los ajustes de hoy.» |
| `vista.ts:50` | «Con Luis» | «Con plan comercial» (la clave `con_luis` no cambia) |
| `vista.ts:320` | «${Y+1} Claudio · tiendas + ${apertura}» | «${Y+1} por tienda · tiendas + ${apertura}» |
| `vista.ts:328` (`ETIQUETA_FUENTE`) | «Claudio» / «Luis» | «Por tienda» / «Plan comercial» |
| `vista.ts:645` | etiqueta «Claudio» | «Por tienda» |
| `vista.ts:653` | etiqueta «Luis» | «Plan comercial» |
| `vista.ts:825`, `:1000` | «Sin corrida de Claudio» | «Sin proyección por tienda» |
| `vista.ts:826` | «Claudio de la corrida de X (la de la aprobación)» | «Por tienda, corrida de X (la de la aprobación)» |
| `vista.ts:827`, `:1001` | «Claudio con venta hasta X» | «Por tienda con venta hasta X» |
| `vista.ts:835` | «…hace falta una corrida de Claudio del último mes publicado: pulsa «Recalcular Claudio».» | «…hace falta la proyección por tienda del último mes publicado: pulsa «Recalcular por tienda».» |
| `vista.ts:844` | «otra corrida de Claudio» / «Claudio de la corrida de X» | «otra corrida por tienda» / «la corrida por tienda de X» |
| `vista.ts:845` | «…se usa la corrida vigente de Claudio (X);…» | «…se usa la corrida por tienda vigente (X);…» |
| `pestana-corridas.tsx:41`, `:43` | «Corridas de Claudio» | «Corridas por tienda» |
| `pestana-corridas.tsx:109` | «…recalcular Claudio con otros parámetros…» | «…recalcular por tienda con otros parámetros…» |
| `lamina.tsx:200` | «No hay corrida de Claudio para esta lámina: pulsa «Recalcular Claudio»…» | «No hay proyección por tienda para esta lámina: pulsa «Recalcular por tienda»…» |
| `lamina.tsx:274` | «Cómo proyecta Claudio» | «Cómo se proyecta por tienda» |
| `desglose-gml.tsx:101` | «Claudio ${Y+1}» | «Por tienda ${Y+1}» |
| `desglose-gml.tsx:128` | «· Claudio …» | «· Por tienda …» |
| `bloque-decision.tsx:152` | «vs cierre ${Y} Claudio» | «vs cierre ${Y} por tienda» |
| `tabla-tiendas.tsx:203` | «Claudio vigente» | «Por tienda vigente» |
| `tabla-tiendas.tsx:243` | «…se repartieron con Claudio para cuadrar…; «Volver a la propuesta» las devuelve al Claudio de hoy.» | «…se repartieron con la proyección por tienda para cuadrar…; «Volver a la propuesta» las devuelve a la proyección por tienda de hoy.» |

**Migración del prototipo** (`src/app/(app)/administracion/mesa-importar/`, solo admin)

| Archivo:línea | Antes | Después |
|---|---|---|
| `vista.ts:130` | «Corrida de Claudio vigente: …» | «Proyección por tienda vigente: …» |
| `vista.ts:131` | «Recalcula Claudio en la mesa antes de importar.» | «Recalcula por tienda en la mesa antes de importar.» |
| `vista.ts:349` | «…del Claudio de hoy.» | «…de la proyección por tienda de hoy.» |
| `vista.ts:351` | «Sin Claudio en sus tiendas: …» | «Sin proyección por tienda en sus tiendas: …» |
| `vista.ts:356` | «Fuente Luis: … (Luis sale «sin plan» …)» | «Fuente plan comercial: … (el plan comercial sale «sin plan» …)» |
| `vista.ts:389` | «repartidas con Claudio» | «repartidas con la proyección por tienda» |
| `vista.ts:439` | «· Claudio con venta hasta X ·» | «· por tienda con venta hasta X ·» |
| `importador.tsx:275` | «Claudio hoy» | «Por tienda hoy» |
| `importador.tsx:534` | «…después la corrida de Claudio vigente.» | «…después la proyección por tienda vigente.» |

**Textos que arma el servidor** (`src/lib/`; cambia el texto, no el código del aviso)

| Archivo:línea | Antes | Después |
|---|---|---|
| `mesa/avisos.ts:74` | «Luis planifica X: su cifra es referencia del grupo.» | «El plan comercial agrupa X: su cifra es referencia del grupo.» |
| `mesa/avisos.ts:76` | «No consta si el ${y1} de Luis trae …» | «No consta si el ${y1} del plan comercial trae …» |
| `mesa/avisos.ts:94`, `:116` | «…: recalcular Claudio.» | «…: recalcular por tienda.» |
| `mesa/avisos.ts:108` | «Todavía no hay una corrida de Claudio con la venta de Vector2 para Y.» | «Todavía no hay una proyección por tienda con la venta de Vector2 para Y.» |
| `mesa/avisos.ts:120` | «Se aprobó con el Claudio del prototipo; … con el Claudio de Vector2…» | «Se aprobó con la proyección por tienda del prototipo; … con la de Vector2…» |
| `mesa/avisos.ts:147` | «…recalcular Claudio con otros parámetros…» | «…recalcular por tienda con otros parámetros…» |
| `mesa/avisos.ts:154` | «(otra corrida de Claudio o un cambio en Vector2)» | «(otra corrida por tienda o un cambio en Vector2)» |
| `mesa/avisos.ts:155` | «Luis planifica esta lámina junto con X: …» | «El plan comercial agrupa esta lámina con X: …» |
| `mesa/avisos.ts:156` | «No hay corrida de Claudio … pulsa “Recalcular Claudio”.» | «No hay proyección por tienda … pulsa “Recalcular por tienda”.» |
| `mesa/avisos.ts:157` | «Claudio cambió de corrida mientras mirabas…» | «La proyección por tienda cambió de corrida mientras mirabas…» |
| `mesa/avisos.ts:165` | «…antes de recalcular Claudio.» | «…antes de recalcular por tienda.» |
| `mesa/avisos.ts:168` | «(Claudio, catálogo, importación…)» | «(por tienda, catálogo, importación…)» |
| `mesa/avisos.ts:178`, `:179` | «Recalcula Claudio antes de …» | «Recalcula por tienda antes de …» |
| `mesa/avisos.ts:189` | «Claudio se recalculó desde la vista previa…» | «La proyección por tienda se recalculó desde la vista previa…» |
| `mesa/fuentes.ts:162` (`ROTULOS_FUENTE`) | «Claudio con ajustes» / «Luis» | «Por tienda con ajustes» / «Plan comercial» |
| `mesa/fuentes.ts:165`, `:167` | «Claudio con ajustes sin aprobar» / «Luis con ajustes sin aprobar» | «Por tienda con ajustes sin aprobar» / «Plan comercial con ajustes sin aprobar» |
| `mesa/servicio.ts:1443` | «Todavía no hay una corrida de Claudio: pulsa «Recalcular Claudio».» | «Todavía no hay proyección por tienda: pulsa «Recalcular por tienda».» |
| `mesa/servicio.ts:1447` | «Claudio del prototipo, corte X: …» | «Proyección por tienda del prototipo, corte X: …» |
| `mesa/consultas.ts:36` | «Leer la venta para Claudio tardó demasiado…» | «Leer la venta para la proyección por tienda tardó demasiado…» |
| `cobertura/insumos.ts:564` | «La corrida de Claudio${de} es anterior…: recalcula Claudio en la Mesa.» | «La corrida por tienda${de} es anterior…: recalcula por tienda en la Mesa.» |
| `cobertura/insumos.ts:584` | «…, Claudio sin decisión …» | «…, por tienda sin decisión …» |
| `mesa/servicio.ts:806`, `:1023`; `mesa/servicio-exportar.ts:56` | «leer el plan de Luis» | **sin cambio**: es el contexto del registro de errores y no se ve |

**Excel** (se arman en el navegador)

| Archivo:línea | Antes | Después |
|---|---|---|
| `lib/mesa/excel.ts:20` | «Claudio» / «Luis» | «Por tienda» / «Plan comercial» |
| `lib/mesa/excel.ts:71` | «Cierre ${Y} Claudio con ajustes» | «Cierre ${Y} por tienda con ajustes» |
| `lib/mesa/excel.ts:73` | «Cierre ${Y} Luis» | «Cierre ${Y} plan comercial» |
| `lib/mesa/excel.ts:76` | «${Y+1} tiendas Claudio con ajustes» | «${Y+1} suma por tienda con ajustes» |
| `lib/mesa/excel.ts:78` | «${Y+1} tiendas Luis» | «${Y+1} plan comercial» |
| `lib/mesa/excel.ts:238` | «Claudio (motor por tienda con los ajustes guardados), Vector2 (…), Luis (plan del planner) u otra cifra…» | «Por tienda (motor por tienda con los ajustes guardados), Vector2 (…), Plan comercial (plan del planner) u otra cifra…» |
| `lib/mesa/excel.ts:240`, `:242`; `lib/cobertura/excel.ts:199` | «Corrida de Claudio» | «Corrida por tienda» |
| `lib/mesa/excel.ts:241` | «Parámetros de Claudio» | «Parámetros de la proyección por tienda» |
| `lib/mesa/excel.ts:245` | «Plan de Luis» / «sin plan de Luis» | «Plan comercial» / «sin plan comercial» |

#### 4.13.4 «Agrupador»

| Archivo:línea | Antes | Después |
|---|---|---|
| `src/app/(app)/compras/agrupadores/agrupadores-panel.tsx:98` (intro de Viajes y embarques) | «Los agrupadores de las compras: el viaje…» | «Cómo se agrupan las compras: el viaje…» |
| `src/components/compras/agrupadores/vista-agrupadores.ts:101` (pestaña) | «Sin agrupador» | «Sin viaje ni embarque» (la clave `sin-agrupador` no cambia; pregunta 2) |
| `src/components/compras/agrupadores/tarjeta-embarque.tsx:153` | «Asignar en «Sin agrupador» →» | «Asignar en «Sin viaje ni embarque» →» |
| `src/components/compras/reporte-agrupadores-compras.tsx:88` | «Omitidas por su agrupador» | «Omitidas por su viaje o embarque» |
| `src/components/compras/importar-compras.tsx:85` | «…la compra queda sin ese agrupador…» | «…la compra queda sin ese viaje o embarque…» |
| `src/components/compras/agrupadores/pestana-importar.tsx:93` | «…elige la que contiene los agrupadores (la hoja AGRUPADORES…)» | «…elige la que contiene los viajes y embarques (la hoja AGRUPADORES…)» |

#### 4.13.5 Pruebas que fijan estos textos (aviso para quien construye)

Varias pruebas comparan textos literales. Al construir hay que **cambiar el texto esperado**, nunca borrar la aserción. Ojo con las **negativas** (`not.toContain("Recalcular Claudio")`): después del cambio pasarían sin probar nada. Tienen que pasar a buscar el texto nuevo.

- **Mesa y prototipo:** `tests/mesa.render.test.ts` (líneas 206-236 y 313-330, con negativas), `mesa.vista.test.ts`, `mesa.fuentes.test.ts`, `mesa.e1c.pantalla.test.ts:121-122`, `mesa.importar.test.ts`, `mesa.importar.pantalla.test.ts`, `mesa.importar-decisiones.test.ts`, `mesa.catalogo.test.ts`, `mesa.otras.test.ts`, `mesa.rutas.test.ts`.
- **Cobertura:** `cobertura.insumos.test.ts` y `cobertura.igualdad-mesa.golden.json`.
  - La referencia guarda textos de avisos de la Mesa («No consta si el 2027 de Luis trae…»).
  - Se cambian **solo los campos `texto`**, con un reemplazo mecánico. **No se regenera la referencia**: se guardó antes de la extracción de `resumenesDeLaminas` (bloque de M16, «Prueba de igualdad de la Mesa»).
- **Viajes y embarques:** `agrupadores.integracion.test.ts` («Omitidas por su agrupador») y `agrupadores.tarjetas.pantalla.test.ts:222` («Sin agrupador»).
- **Otros:** `intercompany.render.test.ts` («(M8)») y, si fijan textos de `nav`, `nav.test.ts`.
- **Ruido conocido:** en varias pruebas, «(M3)», «(M6)» o «plan de Luis» aparecen en comentarios o en nombres de prueba, no en aserciones (`curvas.estatico.test.ts:182` habla de `tipos-api.ts`). Esas no se tocan.

---

## 5. Reglas de negocio (invariantes, cada una con su prueba vitest)

| Regla | Enunciado |
|---|---|
| **R1. Glifo según la banda** | `glifoCeldaImi(imi, p)` depende solo de `bandaDe(imi, p)`: quiebre `▼▼`, bajo `▼`, sano `""`, exceso `▲`, nulo `""`. Bordes con los parámetros por defecto: 1.99 da `▼▼` (y se lee «2.0»); 2 da `▼`; 3.99 da `▼`; 4 y 8 dan `""`; 8.01 da `▲` (y se lee «8.0»); ∞ da `▲` («sin venta ▲»); 120 da `▲` («99+ ▲»); `null` da `""`. |
| **R2. Lectura por celda** | Toda celda de IMI de la grilla lleva exactamente un `sr-only` con `lecturaCeldaImi` (Quiebre, Bajo, Sano, Exceso o «sin IMI»), y el glifo va siempre `aria-hidden`. |
| **R3. Colores de Inicio intactos** | `claseCeldaImi` y `CLASE_BANDA` devuelven lo mismo que en `0.35.4` (las pruebas de `tests/cobertura.vista.test.ts:88-102` no cambian). |
| **R4. Salto al contenido** | En el marcado del shell, el primer elemento enfocable es `<a href="#contenido">Saltar al contenido</a>`, va antes del menú y existe un solo `id="contenido"`, en `<main tabindex="-1">`. |
| **R5. Borde de controles** | `--borde-control` contrasta 3:1 o más con `--superficie` y con `--fondo`, calculado en la prueba a partir de `globals.css`. `COLOR_Y_FORMA`, `Switch` apagado, `Checkbox` y la mini-casilla de `ChipsMultiples` usan `borde-control` y no `border-borde` ni `bg-borde`. `--borde` no cambia de valor. |
| **R6. Medidor válido** | `MedidorImi` nunca pinta `role="meter"` sin `aria-valuenow`. Sin IMI es `role="img"` con «…: sin IMI». Con IMI, `aria-valuenow` ≤ `aria-valuemax`. |
| **R7. Contraste del chip** | El conteo del chip seleccionado es `bg-marca-oscura text-white` y contrasta 4,5:1 o más. |
| **R8. Sin encabezados vacíos** | Ningún `<th>` de `DataTable` queda sin texto accesible. En `src/` no queda `titulo: ""` (prueba estática). |
| **R9. Región desplazable** | `propsDesplazable(false, x)` da `{}`. `propsDesplazable(true, "Tiendas")` da `role="region"`, `aria-label="Tiendas (desplazable)"` y `tabIndex: 0`. Sin etiqueta, «Tabla (desplazable)». |
| **R10. Movimiento reducido** | `globals.css` tiene la regla `prefers-reduced-motion: reduce`. En `src/` no queda `behavior: "smooth"` literal fuera de `traer-a-la-vista.ts`. |
| **R11. Resumen de errores** | `itemsResumen` devuelve los errores no vacíos en el orden de `campos`, con las claves desconocidas al final sin destino. `tituloResumen(1)` = «Hay 1 dato por corregir» y `tituloResumen(3)` = «Hay 3 datos por corregir». La foto no cambia al cambiar los errores vivos. |
| **R12. Obligatorios** | `Field obligatorio` pone `aria-required="true"` en su control y un «*» `aria-hidden`. En los cinco formularios que adoptan el patrón no quedan rótulos con «*» escrito. |
| **R13. Pendientes** | Para los cuatro roles, «Nueva compra» está en la fila del `<h2>` «Pendientes» y no después de los avisos. «Sin pendientes» está en el marcado con las clases `group-has-[[data-pendiente]]:hidden` y `group-has-[[data-pendiente-estado]]:hidden`. Un aviso cargando o con error deja su marca; uno vacío no deja nada. |
| **R14. Sin jerga** | En `src/` (sin comentarios ni trazos SVG, salvo `app/(app)/acerca/page.tsx`, `lib/supabase/` y los textos de registro de errores de §4.13) no aparece `\bM(3\|4\|5\|6\|7\|8)\b` en un texto, ni `Claudio`, ni `\bLuis\b`, ni «agrupador» en una frase visible. |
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
  - R6: `MedidorImi` con `valor: null`, con un valor dentro de la escala y con uno mayor que `escala`;
  - B3: el enlace de Árbol lleva `underline` fijo (estática);
  - R8: `DataTable` con `tituloOculto` y con un `titulo` vacío, más la prueba estática de `titulo: ""`;
  - `TarjetasDeColumnas` pinta en `sr-only` el `<dt>` de una columna con `tituloOculto`;
  - el `<h2 class="sr-only">` de Huecos y de la Mesa (estática);
  - R9;
  - R15 (estática sobre las clases).
- **`tests/ux10.movimiento.test.ts`**: R10, `comportamientoDesplazamiento()` con `matchMedia` simulado y `traerALaVista` sin DOM.
- **Ajustes:**
  - `tests/ux5.tabla-fija.test.ts:120` y `:198`: el contenedor sin encabezado fijo suma las clases de foco y deja de ser `<div class="overflow-x-auto rounded-lg border border-borde">` exacto.
  - `tests/ui.form-clases.test.ts`: si fija la clase del borde.
  - `tests/ux8.linea-descuadre.test.ts:42`: no cambia si se respeta el orden de clases de §4.9.

**Lote 2**

- **`tests/ux10.errores-formulario.test.ts`**:
  - R11 (puras);
  - `ResumenErrores`: `role="alert"`, `tabindex="-1"`, título, enlaces `href="#…"` y los ítems sin destino como texto; sin ítems no pinta nada;
  - `Field` con `obligatorio`, `id` y `error`: el control lleva `id`, `aria-required`, `aria-invalid` y `aria-describedby` apuntando al mensaje;
  - `SelectorProveedor` con `error` y `obligatorio`: lo mismo sobre su `<input>`.
- **`tests/ux10.adopcion-errores.test.ts`** (estáticas y de marcado):
  - R12 en `formulario-cabecera.tsx`, `nueva-compra.tsx`, `formulario-linea.tsx`, `formulario-proveedor.tsx` y `modal-embarque.tsx`: importan y pintan `ResumenErrores`, llaman a `fallo(` en el camino de la validación fallida y no tienen rótulos con «*»;
  - en Nueva compra, el resumen va antes de la barra de «Guardar compra» y `LeyendaObligatorios` después del párrafo de cabecera;
  - con `renderToStaticMarkup` de `CamposCabecera` con `errores = { proveedor, fecha }`: dos `aria-invalid="true"` con sus `id`.
- **`tests/ux10.pendientes.test.ts`**: R13. `FranjaPendientes` para los cuatro roles con los simulados de `tests/cobertura.render.test.ts`:
  - con todo vacío, el marcado no tiene marcas y sí el «Sin pendientes» con sus clases;
  - con la Mesa en `cargando`, la marca `data-pendiente-estado="cargando"`;
  - con un pendiente de la Mesa, `data-pendiente` en su raíz.
  - Ajustar `tests/cobertura.render.test.ts:338-360`, cuyo título dice «título y «Nueva compra»»; la aserción sigue valiendo.
- **`tests/ux10.textos.test.ts`**:
  - R14, con el mismo quitado de comentarios de `tests/ux3.textos.test.ts` (o uno común) y la lista blanca explícita;
  - una aserción por cada nombre nuevo clave: «Recalcular por tienda», «Con plan comercial», «Carga de venta y stock» en el `<h1>` y «Sin viaje ni embarque».
- **Textos fijados por pruebas:** §4.13.5.

**Siempre:**

- `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- `APP_VERSION = "0.35.5 · UX 10"` y las pruebas estáticas de versión (`tests/curvas.estatico.test.ts`, `tests/proyeccion.pantalla.estatico.test.ts`, `tests/ux8.menu.test.ts` y `tests/cobertura.render.test.ts`, si la leen).
- CHANGELOG.
- **Medición de cierre (QA):** volver a pasar `herr/` del diagnóstico (axe en las 26 pantallas × 2 anchos). Se espera **cero** faltas de `aria-required-attr`, `color-contrast` (chip), `link-in-text-block`, `empty-table-header`, `heading-order`, `scrollable-region-focusable` y `target-size` en Inicio. Tabulaciones hasta `<main>`: 1 con el enlace de salto.

### 6.2 Checklist manual (sección BB, solo lectura)

**Prerrequisitos:**

- la `0.35.5 · UX 10` publicada;
- usuarios admin A y comprador C1 con combinaciones;
- laptop con Chrome e iPhone (o Chrome con ventana de 375 px);
- para los pasos 3 y 14, Chrome DevTools › «Rendering» (emular deficiencia de visión y `prefers-reduced-motion`).

**Ningún paso guarda datos:** en Nueva compra y en los diálogos se pulsa «Guardar» con el formulario incompleto y después se cancela o se sale sin guardar.

1. **Versión.** El pie del menú dice `0.35.5 · UX 10`.
2. **Glifos (A).** En Inicio › «Cobertura por línea», las celdas rojas de Quiebre llevan «▼▼», las ámbar de Bajo «▼», las verdes de Sano nada y las rayadas de Exceso «▲» (también «sin venta ▲»). La leyenda y las casillas de banda muestran los mismos glifos. Los colores son los de siempre.
3. **Daltonismo.** DevTools › Rendering › «Emulate vision deficiencies» › Deuteranopia y después Achromatopsia: Quiebre y Sano se distinguen por el glifo. Una celda «2.0» con «▼▼» es Quiebre (1,99) y una con «▼» es Bajo.
4. **Copiar.** Selecciona y copia una columna de IMI: se pega sin flechas.
5. **Saltar al contenido (A).** Recarga cualquier pantalla y pulsa Tab una vez: aparece arriba a la izquierda «Saltar al contenido». Enter: el siguiente Tab cae en el primer control de la pantalla, no en el menú. La URL no gana `#contenido`. En el iPhone (☰ abierto), el enlace no se alcanza.
6. **Bordes.** En Nueva compra, los campos vacíos tienen un borde gris bien visible; las tarjetas siguen con su borde suave. «Mostrar inactivos» apagado (Árbol) se distingue del fondo. Las casillas sin marcar de los filtros se ven.
7. **Chip activo.** En Árbol (o en cualquier chip con conteo), el número del chip activo se lee blanco sobre azul oscuro.
8. **Enlace en Árbol.** «N sin agrupación» va subrayado siempre.
9. **Teclado en tablas.** En Tiendas, con el iPhone o una ventana angosta, Tab llega a la tabla (con contorno) y las flechas la desplazan. En escritorio, donde la tabla cabe, Tab no se detiene en ella.
10. **Nueva compra, errores (C1).** Compras › «Nueva compra» › «Guardar compra» con todo vacío:
    - justo encima del botón aparece «Hay 2 datos por corregir» (proveedor y líneas, o los que falten) con un enlace por dato, y el foco queda en ese recuadro;
    - pulsa «Proveedor»: el foco va al campo, que está marcado en rojo con su mensaje debajo;
    - arriba del formulario se lee «Los campos con * son obligatorios.».
    - Sale sin guardar.
11. **Línea y cabecera.** En Nueva compra, «+ Agregar línea» › «Agregar línea» vacío: el recuadro aparece arriba del diálogo con el foco y enlaces a Género, Unidades y Llegada esperada. Lo mismo en «Editar cabecera» de un borrador propio (vacía la fecha) y en «Nuevo proveedor» y «Nuevo embarque». Cancela todo.
12. **Pendientes (A y C1).**
    - Con algún pendiente: «Nueva compra» está a la derecha del título «Pendientes» y los avisos debajo.
    - Sin ninguno (prueba con C1 sin aprobaciones): se lee «Sin pendientes» y «Nueva compra» sigue a la derecha del título.
    - Mientras carga, no aparece «Sin pendientes».
13. **Textos.** Recorre Proyección (pestaña Tiendas y la explicación), Curvas, Agrupaciones de estacionalidad, Tiendas, Mesa y Viajes y embarques. No aparece ningún «(M5)», «M7…», «Claudio» ni «Luis».
    - La Mesa dice «Recalcular por tienda», «Por tienda» y «Plan comercial».
    - Viajes y embarques dice «Cómo se agrupan las compras…» y la pestaña «Sin viaje ni embarque».
    - Carga de venta y stock tiene el mismo título en el menú, en la pestaña del navegador y en la pantalla.
    - «Acerca de Vector2» conserva los códigos M0 a M16.
14. **Movimiento reducido.** DevTools › Rendering › «prefers-reduced-motion: reduce»: el interruptor y los chips cambian sin animación. En Proyección › Por línea, abrir una fila salta al detalle sin desplazamiento suave.
15. **Objetivos.** En Inicio, «Llegadas», el nombre de cada línea, «Ver cobertura» y la versión del pie se pulsan sin apuntar fino.
16. **Celular (375 px).** La grilla de Inicio sigue desplazando dentro de su recuadro sin desbordar la página. Nueva compra con errores: el recuadro se ve sobre «Guardar compra».

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier):**

- ¿«Proyección por tienda» y «Plan comercial» están bien como nombres de lo que antes eran «Claudio» y «Luis»? (Pregunta 1.)
- ¿«Sin viaje ni embarque» te sirve como nombre de la pestaña? (Pregunta 2.)
- ¿«Nueva compra» junto al título «Pendientes» o prefieres verla en la cabecera del saludo? (Pregunta 3.)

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
- Cambiar `--borde` de tarjetas y tablas, y el borde de los chips sin marcar.
- Cualquier cambio de color de bandas, umbrales o `parametros.ts`.
- Cambiar claves internas (`con_luis`, `sin-agrupador`, `claudio` y `luis` de `Fuente`, la hoja `AGRUPADORES`).

## 8. Decisiones (a registrar en `docs/DECISIONES.md` al construir; siguiente libre: 497)

- **497 · La grilla de Inicio no depende solo del color.**
  - Glifo por banda junto a la cifra: `▼▼` quiebre, `▼` bajo, nada en sano y `▲` exceso, también «sin venta» y «99+».
  - Nombre de la banda en `sr-only` por celda; «—» se lee «sin IMI».
  - El glifo sale de `bandaDe` (valor real, 480).
  - Son los glifos definitivos del semáforo unificado (505): UX 11 cambia el color del exceso, no los glifos.
  - Matiza la 358 (suma el `▼▼`), la 477 (el nombre también por celda, para el lector) y la 480.
  - El detalle sigue en `title` hasta UX 11.
  - *Descartado:* un glifo en sano (ruido en más de 200 celdas), símbolos distintos por banda como ✕ o ⚠ (emojis, el problema de B7) y cambiar ya el color (lo decide A1).
- **498 · Patrón de errores de formulario del kit.**
  - `Field` con `obligatorio` e `id`, `LeyendaObligatorios`, `ResumenErrores` (`role="alert"`, enlaces a cada campo sin tocar la URL) y `useFocoAlFallar`.
  - Al fallar, el foco va siempre al resumen, que es una foto del intento.
  - Los rechazos de la API sin línea también reciben el foco.
  - Lo adoptan Nueva compra, Editar cabecera, Línea, Proveedor y Embarque.
  - *Descartado:* foco al primer campo cuando hay un solo error (dos reglas que aprender) y un resumen que se recalcula al escribir (reanuncia con cada tecla).
- **499 · «Saltar al contenido» como primer elemento del shell, y `<main id="contenido" tabIndex={-1}>`.**
  - El enlace no escribe `#` en la URL y queda inerte con el menú del celular abierto.
  - Matiza la 447.
- **500 · `--borde-control` (`#8a8478`, 3,72:1 sobre blanco y 3,38:1 sobre el fondo) para campos, casillas e interruptor apagado.**
  - `--borde` sigue para tarjetas y tablas.
  - *Descartado:* oscurecer `--borde` (endurece todas las tarjetas y tablas).
- **501 · En pantalla, Excel y avisos no van códigos de módulo ni nombres de personas como método.**
  - Se dice el nombre de la pantalla o el método: «proyección por tienda» y «plan comercial» (nombres por confirmar, pregunta 1).
  - Excepciones: `/acerca`, los textos de registro y las claves internas, que no cambian.
  - Prueba estática R14.
  - Una sola denominación para «Carga de venta y stock».
- **502 · «Pendientes» dice «Sin pendientes» solo cuando todas las lecturas terminaron en cero.**
  - Se resuelve con CSS `:has()` sobre las marcas `data-pendiente` y `data-pendiente-estado` que ponen los avisos.
  - «Nueva compra» pasa a la fila del título, para los cuatro roles.
  - Matiza la 299 y la ficha 16 §4.2 punto 3 («sin tocar sus componentes» y «solo queda «Nueva compra»»).
  - *Descartado:* un contexto en el que cada aviso informe su estado (más código y no se puede probar con el marcado) y «Sin pendientes» con todo vacío aunque esté cargando (parpadeo engañoso).
- **503 · Accesibilidad menor del kit.**
  - Medidor sin IMI como `role="img"` y `aria-valuenow` acotado.
  - Conteo del chip activo en `marca-oscura`.
  - Enlace en texto siempre subrayado.
  - `tituloOculto` en `DataTable`, sin `titulo: ""`.
  - `<h2>` ocultos en Huecos y Mesa.
  - `DataTable` sin encabezado fijo enfocable solo si desborda (matiza la 440).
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
| **1 · Kit y accesibilidad** | M1, M2, B1, B2, B3, B4, B5, B6, B10, A2 | Casi todo es del kit o de una pantalla, con pruebas propias y sin textos de negocio. | Bajo. Lo más laborioso son las 41 columnas de B4 (mecánico) y el ajuste de `ux5.tabla-fija.test.ts`. |
| **2 · Formularios y textos** | A5, M10, M9 | A5 toca cinco formularios de Compras; M9 toca más de 150 textos y una docena de pruebas que los fijan, incluida la referencia de igualdad de la Mesa. | Medio. Cambiar textos fijados por pruebas, sobre todo las negativas (§4.13.5). |

- Orden dentro del Lote 2: A5 (Nueva compra → Editar cabecera → Línea → Proveedor → Embarque), después M10 y al final M9.
- QA puede revisar el Lote 1 mientras se construye el 2.
- Se publican juntos como `0.35.5 · UX 10`. Si Javier quisiera el Lote 1 antes, el Lote 2 tomaría `0.35.6 · UX 10b` con su propia sección del checklist; no es lo previsto.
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
| **505** | **El exceso va en azul con ▲ en toda la app; el rojo queda solo para el quiebre.** Los glifos son los de la 497 (`▼▼` quiebre, `▼` bajo, sin glifo sano, `▲` exceso), también en Compras. | A1 (color) | **Revierte la 477** en el color del exceso (rojo con rayas y franja roja) y **la 482** en `--exceso-suave` (rosa) y la franja roja de las pastillas. **Confirma la 358** y la extiende a Inicio, al indicador y al Excel. |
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

## 12. Preguntas abiertas para Javier (UX 10)

Ninguna bloquea la construcción: cada una tiene un valor por defecto con el que se construye, y Javier lo confirma o lo cambia en el hito BB (están en la «Validación de negocio» de §6.2).

1. **Nombres de los métodos de la Mesa.** Por defecto, «Claudio» pasa a **«proyección por tienda»** (botón «Recalcular por tienda», columna «Por tienda») y «Luis» a **«plan comercial»**. El Excel de la Mesa ya describía a Luis como «plan del planner»: si «plan comercial» no es como se le llama en Lukers, dime el nombre.
2. **Pestaña «Sin agrupador» de Viajes y embarques.** Por defecto pasa a «Sin viaje ni embarque» (la URL no cambia). ¿Te sirve, o prefieres «Por asignar»?
3. **Dónde va «Nueva compra» en Inicio.** Por defecto, a la derecha del título «Pendientes». La otra opción es la cabecera del saludo, junto a «Entraste como…».
4. **Columnas del Excel de la Mesa.** Por defecto se renombran igual que la pantalla («Cierre 2026 por tienda con ajustes», «Cierre 2026 plan comercial»…). Si alguien tiene fórmulas o macros que buscan las columnas por su nombre viejo, conviene saberlo antes de publicar.
5. **Foco tras un error de formulario.** Por defecto va siempre al recuadro «Hay n datos por corregir», también con un solo dato. ¿Prefieres que, con un solo error, vaya directo al campo?
