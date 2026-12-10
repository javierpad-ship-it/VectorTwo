# Informe de UX de Vector2 · 2026-12-07

> **Estado (0.32.3 · UX 7, 2026-12-10).** La tanda 1 y el kit de la tanda 4 están construidos (detalle en `docs/CHANGELOG.md`, entrada 0.26.2; decisiones 357 a 362), y la tanda 2 también: A3 en la `0.26.1 · M8 h1` y A2 en la `0.28.1 · M8 i`. La tanda 3 (filtros y menú) salió en la `0.30.0 · UX 3` (ficha `docs/modulos/ux3-filtros-y-menu.md`, decisiones 404 a 424). Lo que quedaba de la tanda 4 (kit y accesibilidad) salió en la `0.30.1 · UX 5` (ficha `docs/modulos/ux4-kit-y-accesibilidad.md`, decisiones 440 a 450), pendiente del hito AL. La tanda 5 **sin el Inicio** (carga y errores, Compras en el celular y pestañas en la URL) está construida en la `0.32.2 · UX 6` (ficha `docs/modulos/ux6-carga-celular-maestros.md`, decisiones 451 a 460), pendiente del hito AN; el Inicio (cambio de fondo 5, M1) sigue en M16 (`docs/modulos/16-inicio-cobertura-lineas.md`). B2, B3 y el resto de M7 están construidos en la `0.32.3 · UX 7` (ficha `docs/modulos/ux7-cifras-botones-ayuda.md`, decisiones 461 a 467), pendiente del hito AO. El resto del informe se conserva tal como se escribió el 2026-12-07: los números de línea citados son de entonces.
>
> **Resueltos:**
> - **A2** hueco → compra en `0.28.1 · M8 i` (ficha `docs/modulos/08i-hueco-a-compra.md`, decisiones 349 a 356 y 388 a 391). Con A3, la tanda 2 queda construida.
> - **A1** ancho completo en las siete pantallas de tabla (`ancho: "amplio"` por entrada del menú).
> - **A3** llegadas del Flujo con marca, proveedor, fecha y embarque, en `0.26.1 · M8 h1`.
> - **A4, parcial (la versión S):** saldo y exceso en tinta normal con un punto de color en el renglón, «Señal» como franja por mes con leyenda única. Resaltar solo las celdas que crucen un umbral **queda fuera** (decisión 449): la franja de «Señal» ya marca la falta y el quiebre, y el umbral es una regla de lectura que tiene que definir Javier. Candidato anotado para un parche aparte, si él lo confirma: el primer mes con «Stock fin de mes» menor que cero.
> - **A5** regla única del IMI: rojo y ▼ bajo el mínimo, azul y ▲ sobre el máximo.
> - **A6** en dos pasos: el renombre sin siglas en `0.26.2 · UX 1`, y en `0.30.0 · UX 3` el menú por rol con bloques plegables (abre lo que cada rol usa y recuerda el estado), Planificación bajo un título con tres subtítulos, Maestros en «Consulta» y «Configuración» y «Migración del prototipo» fuera del menú. «Crecimiento por género y mundo» y «Curvas de estacionalidad» siguen separadas (pregunta 10 de la ficha).
> - **A8** filtros que viajan en `0.30.0 · UX 3`: una barra común en Huecos, Flujo y Registro de compras, filtros por id en la URL que pasan de una pantalla a otra (botones, «Ver flujo», «Volver al hueco» y menú), la misma regla de inicio «Mis…» en las tres y «Mis compras» nuevo.
> - **M2** Registro de compras compacto en `0.30.0 · UX 3`: a la vista lo esencial, el resto en «Más filtros (n)», con etiquetas «×» de lo aplicado.
> - **Arreglo rápido 12** en `0.30.0 · UX 3`: «Mis…» primero en todos los grupos de alcance y «Quitar filtros» como único texto.
> - **A7** en dos pasos: `useConfirmar()` en Compras, Viajes y embarques, Proveedores y Usuarios (`0.26.2 · UX 1`), y los 62 `confirm()` restantes de Planificación, Maestros y Administración en `0.28.2 · UX 4` (cambio de fondo 8), con una prueba estática que impide que vuelvan.
> - **M3:** Totales por grupo ordenables con la columna Grupo fija y la columna Fila del flujo fija, y en `0.30.1 · UX 5` la Matriz y Por línea de Proyección con encabezado, primera columna y totales fijos (la fila Compañía queda arriba con el encabezado).
> - **M4** en `0.30.1 · UX 5`: `DataTable` con `encabezadoFijo` y fila de totales `pie`, en la lista del Flujo, Totales por grupo y el Registro de compras (este con borradores dichos, sin canceladas y con las compras sin costo contadas aparte).
> - **M5** unidades en los encabezados. **M6** orden y búsqueda del flujo en la URL (se pierden al pasar a Conciliación; aceptado). **M8** mensajes de red en español y «Reintentar». **M10** «Mostrar más» en Compras y búsqueda con espera, y en `0.32.2 · UX 6` la caché de los catálogos de maestros (árbol, marcas, agrupaciones de marca y tiendas, por perfil y rol, en la memoria de la pestaña); siguen sin caché el flujo, Huecos, proveedores y viajes, y las recargas tras cada acción en una compra. **M11** 44 px en el kit táctil y, en `0.30.1 · UX 5`, el botón ☰ del celular a 44 px con menú accesible, la columna fija de 120 px con rótulos cortos en la matriz de una fila del Flujo y el Registro de compras en tarjetas; en `0.32.2 · UX 6`, la lista del Flujo y las entregas e ingresos del detalle de compra en tarjetas (quedan fuera Totales por grupo, «Nueva compra» y la edición de líneas). **M12** contraste AA con el azul de marca `#0069c2`.
> - **B1, parcial:** 12 px en los datos de la tarjeta de hueco y 11 px en sus rótulos y el sello; el resto de la app sigue igual.
> - **B4:** `aria-current`, nombre del menú, `scope="col"`, `role` de `Alert` y foco visible, y en `0.30.1 · UX 5` las flechas del teclado en `Tabs` (activación manual, una sola parada y `TabPanel` en las 19 pantallas) y en `SelectMultiple`.
> - **M7** en dos pasos: el componente `Ayuda` del kit en `0.30.1 · UX 5` (se abre con clic o toque), en el viaje activo del Registro y en los rótulos de la matriz de una fila del Flujo; y en `0.32.3 · UX 7`, la explicación plegable bajo el título (`IntroPantalla`: una frase a la vista y el resto tras «¿Cómo se lee esta pantalla?») en 13 pantallas sin cambiar textos, y 28 definiciones de `title=` a `Ayuda` en Compras y en los encabezados de Planificación. **Queda:** los `title` del Anexo A de la ficha (definiciones de Planificación fuera de los encabezados, Maestros y menú; las repetidas por fila, los avisos y los motivos de botón deshabilitado se quedan a propósito); la poda de textos con Javier; y cuatro pantallas (Flujo, Mesa, Fotos de la proyección y Revisión por línea) que esperan a que su primera frase sea corta para plegarse. Los importadores no cambian.
>
> - **M9** en `0.32.2 · UX 6`: esqueletos en el kit y en Compras, un `loading.tsx` por sección, pantallas propias de error (con «Reintentar» y código) y de página no encontrada, y un aviso en vez de la columna en blanco en una ruta de otro rol.
> - **B5** en `0.32.2 · UX 6`: pestañas y focos en la URL en Marcas, Tiendas, Árbol, Catálogos, Estacionalidad, Responsables, Reporte GMLE, Venta y stock, Motor de IA y Proveedores.
> - **B2** en `0.32.3 · UX 7`: utilidad `num` del kit (letra normal con dígitos tabulares, verificada con Geist) y fecha corta «01-dic-26» solo en pantalla, en Compras, Viajes y embarques, Proveedores y los conteos del kit; corrige de paso el día UTC de «Último cambio» en Parámetros. Lo que viaja (API, Excel, correo) no cambia. **Queda:** Planificación y Maestros siguen sin `num` ni fecha corta (pregunta 4 de la ficha).
> - **B3** en `0.32.3 · UX 7`: `EnlaceBoton`, `BotonVolver` y la variante `suave` de `Button`; los 15 «←» y los 23 enlaces con aspecto de botón (19 a `EnlaceBoton`, 4 a `EnlaceFila`) salen del kit, con dos pruebas estáticas que impiden que vuelvan.
>
> **Pendientes:** M1 (Inicio, en M16) y B6 (comprobarlo antes con datos reales), y las partes que faltan de los parciales y de B2 y M7 de arriba.

Para: Javier. Versión revisada: `0.25.1 · M8` (`src/lib/version.ts:6`).

**Cómo se hizo.** Revisión del código (pantallas, kit de UI, menú, fichas) y de las cuatro capturas que mandaste. No se levantó la app ni se entró con sesión: lo que no se pudo comprobar está al final. No se tocó ningún archivo fuera de este informe. El informe no copia cifras de las capturas (son datos reales).

**Ya resuelto, no se repite aquí.** El arreglo de la lista de compras (commit `c09ff1d`): orden por columna, filtro Estado de selección múltiple, columna Compra fija y «Más columnas». Varias propuestas de abajo consisten en llevar ese mismo arreglo al resto de las tablas.

Esfuerzo: **S** = hasta 1 día · **M** = 2 a 4 días · **L** = una semana o más.

---

## 1. Resumen

1. **La página desperdicia el ancho de la pantalla.** Todo el contenido vive en una columna de 1152 px como máximo (`src/components/layout/app-shell.tsx:42`). En tu captura de Compras se ve: la tabla se corta a la derecha mientras quedan franjas vacías a ambos lados. Es el arreglo más barato y el que más se va a notar.
2. **Los recorridos de compra tienen callejones.** De un hueco no se puede pasar a «comprar» (la tarjeta solo ofrece «Ver flujo») y la compra nueva arranca en blanco. El detalle de llegadas con marca, proveedor y fecha que pediste solo existe fila por fila, con el mes y sin la fecha.
3. **En las tablas del flujo el color ya no señala nada.** Tres renglones enteros van pintados en todos los meses (saldo en rojo, exceso en azul, «falta» repetido). Además el IMI se pinta en rojo tanto si falta como si sobra, aunque en el resto de la pantalla el exceso es azul.
4. **El menú es largo y usa nombres internos.** El admin ve 26 entradas en 7 secciones y necesita scroll; hay una entrada «Compras» dentro de la sección «Compras», siglas (GM, GML, GMLE) y dos entradas que abren la misma página. El gerente de compras verá casi todo: conviene ordenarlo antes de sumarlo.
5. **Cada pantalla filtra a su manera.** «Mis líneas / Todas» cambia de orden, de valor por defecto y de nombre según la pantalla; Compras no tiene «Mis compras»; los filtros no viajan de Huecos al Flujo ni del Flujo a Compras; el orden de la lista del Flujo se pierde al recargar.
6. **Las confirmaciones usan la ventana del navegador.** Hay unas 95 llamadas a `confirm()` (y un `prompt()` para la contraseña) pese a que el kit ya tiene su propio diálogo. En el celular se ven ajenas a la app y no distinguen lo destructivo.
7. **Mucho texto fijo y mucha ayuda escondida.** Cada pantalla abre con un párrafo y varias tarjetas llevan descripciones de 250 a 380 caracteres; en cambio, la explicación de cada cifra está en globos que solo aparecen al pasar el ratón (274 `title=`), invisibles en tablet y celular.
8. **Inicio no ayuda a trabajar.** Muestra el estado de construcción de los módulos M0 a M6 en vez de lo que cada rol tiene pendiente hoy.

---

## 2. Hallazgos priorizados

### Prioridad alta

#### A1. El contenido no usa el ancho de la pantalla y las tablas se cortan
- **Dónde:** todas las pantallas. `src/components/layout/app-shell.tsx:42` (`max-w-6xl`).
- **Qué pasa:** el contenido nunca pasa de 1152 px. En la captura 3 (Compras) la tabla termina cortada en «Estado» y hay espacio libre a los dos lados. Lo mismo le pasa al flujo mensual (captura 2: la matriz muestra hasta ago-27 y pide scroll) y a las matrices de Proyección.
- **Por qué molesta:** obliga a desplazar en horizontal tablas que cabrían enteras en un monitor normal de oficina. Es la queja «la tabla se cortaba», y la columna fija la alivia pero no la quita.
- **Propuesta:** dejar el tope de 1152 px solo para pantallas de lectura y formularios, y permitir ancho completo (o un tope mucho mayor, p. ej. 1800 px) en las pantallas de tabla: Flujo, Compras, Viajes y embarques, Proyección, Mesa, Seguimiento, Aprobación de dirección. Una propiedad `ancho` en el shell o una clase por página.
- **Esfuerzo:** S.

#### A2. De un hueco no se puede pasar a comprar
- **Dónde:** Compras › Huecos y Nueva compra. `src/components/compras/tarjeta-hueco.tsx:9-10` y `:105-107`; `src/components/compras/vista-compras.ts:89-123`; `src/components/compras/nueva-compra.tsx:53`.
- **Qué pasa:** la tarjeta solo tiene «Ver flujo» (el comentario del código dice que «Comprar» llegaría en `0.13.1`; no llegó). Para comprar hay que ir al menú, abrir Compras, pulsar «Nueva compra» y volver a elegir género, mundo, línea y agrupación a mano: la URL de la compra nueva no acepta ningún dato de partida y el formulario nace vacío.
- **Por qué molesta:** es el recorrido central del comprador (ver un hueco → registrar la compra) y hoy son cuatro saltos con la información copiada de memoria. Además se pierde de vista cuánto faltaba.
- **Propuesta:** botón «Comprar» en la tarjeta del hueco y en el detalle de la fila del flujo que abra `/compras/registro?nueva=1` con la primera línea ya propuesta (género, mundo, línea, agrupación de marca) y un recuadro de referencia con el saldo por comprar y el mes en que hace falta. Al guardar, «Volver al hueco».
- **Esfuerzo:** M.

#### A3. Detalle de llegadas (marca, proveedor, fecha) al filtrar el flujo
- **Dónde:** Compras › Flujo mensual, lista filtrada (captura 4). `src/app/(app)/compras/flujo/flujo-panel.tsx:255-263`; `src/components/compras/detalle-fila.tsx:129-162`; `src/lib/flujo/tipos-api.ts:279-294`.
- **Qué pasa:** con el flujo filtrado a un GML se ven los totales («Ingresos», «En camino») pero no qué compras los componen. El detalle existe solo al abrir una fila («Entregas que llegan»), y ahí trae compra, proveedor, marca, tallas y unidades con el **mes** de llegada, sin la fecha ni el embarque. Con 4 filas hay que abrirlas una por una.
- **Por qué molesta:** la pregunta natural frente a un número de ingresos es «¿qué llega, de quién y cuándo?». Hoy se responde saliendo del flujo.
- **Propuesta:** debajo de los totales, un bloque plegable «Llegadas de las filas mostradas» con una línea por entrega: fecha de ingreso al stock (la del embarque; si no tiene, el mes), compra (enlace), proveedor, marca, embarque (enlace), unidades y pendiente, ordenable y con total al pie. Mostrarlo abierto cuando el filtro deja pocas filas y plegado en la vista general. Añadir la fecha y el embarque también a «Entregas que llegan» del detalle. Segundo paso opcional: que las celdas del renglón «Ingresos» sean clicables y filtren ese bloque por mes.
- **Esfuerzo:** M (la lista del flujo hoy no trae entregas; hay que ampliar la API).

#### A4. Rojo, azul y «falta» en todas las celdas: el color deja de señalar
- **Dónde:** Flujo mensual, tabla de totales y detalle de fila. `src/components/compras/matriz.ts:60-65`, `:226`, `:298-306`; `src/components/compras/tabla-matriz.tsx:3-9`.
- **Qué pasa:** el renglón «Saldo por comprar» va en rojo y negrita siempre que sea mayor que cero; «Exceso», en azul y negrita en todos los meses; y «Señal» repite la palabra «falta» o «quiebre» mes a mes. En tus capturas 2 y 4 los tres renglones están pintados de punta a punta.
- **Por qué molesta:** cuando todo está resaltado, nada destaca. No se distingue el mes en que el problema empieza ni el que es grave. La palabra repetida ocupa un renglón entero sin añadir información que el IMI en rojo no dé ya.
- **Propuesta:**
  - Cifras de saldo y exceso en tinta normal; color solo en el encabezado del renglón (un punto rojo o azul) y en las celdas que crucen un umbral (p. ej. el primer mes en quiebre, o el saldo más alto).
  - Cambiar el renglón «Señal» por una franja fina de color bajo el encabezado de cada mes (rojo = falta, rojo oscuro con trama = quiebre, azul = exceso, sin color = al día), con una leyenda única arriba de la tabla. El texto queda para el lector de pantalla.
  - Mantener el rojo fuerte para lo excepcional: stock negativo y entregas vencidas.
- **Esfuerzo:** S para apagar el color sobrante; M con la franja y la leyenda.

#### A5. El IMI en rojo significa dos cosas opuestas
- **Dónde:** lista del flujo, totales por grupo y matrices. `src/components/compras/lista-filas.tsx:59-61`; `src/components/compras/totales-grupo.tsx:44-45`; `src/components/compras/matriz.ts:203` y `:295`. Contraste: `src/components/compras/senal.tsx:36` y `src/components/compras/formato.ts:100-107`.
- **Qué pasa:** el IMI se pinta en rojo cuando está «fuera de rango», sea por debajo del mínimo o por encima del máximo. En la captura 2 hay un género con el IMI por encima del máximo y otro por debajo del mínimo, y los dos se ven igual. En cambio el medidor de las tarjetas, el sello y la columna «En exceso» usan azul para el exceso.
- **Por qué molesta:** obliga a recordar el rango para saber si el rojo es «compra» o «frena». Es justo la lectura que el color debería ahorrar.
- **Propuesta:** una sola regla en todo Compras: rojo = por debajo del mínimo, azul = por encima del máximo, y una flecha (▼ / ▲) junto al número para quien no distingue colores. Centralizarla en una función de `formato.ts` y usarla en los cuatro sitios.
- **Esfuerzo:** S.

#### A6. El menú: largo, con nombres internos y entradas que confunden
- **Dónde:** menú lateral. `src/lib/nav.ts:42-143`; `src/components/layout/sidebar.tsx:54-95`.
- **Qué pasa:**
  - El admin ve 26 entradas en 7 secciones, el planner 23 y el comprador 10. En la captura 3 el menú ya necesita scroll propio en una pantalla de 920 px de alto. Según la ficha `docs/modulos/00b-rol-gerente-de-compras.md`, el gerente de compras verá todo salvo Usuarios.
  - Dentro de la sección «Compras» hay una entrada «Compras» (`nav.ts:58`, ruta `/compras/registro`), y la ruta `/compras` se llama «Huecos». Tú mismo la nombras «Compras › Registro».
  - Siglas que solo conoce el equipo de planeamiento: «Crecimiento por GM», «Marcas al barrer por GML», «Reporte agrupación GMLE» (`nav.ts:94`, `:96`, `:125`).
  - «Crecimiento por GM» y «Curvas de estacionalidad» abren la misma página con distinta pestaña y están en secciones distintas (`nav.ts:94` y `:104`).
  - Tres entradas empiezan por «Agrupación»: de marcas, de estacionalidad y reporte GMLE (`nav.ts:119`, `:123`, `:125`).
  - «Planificación · Proyección en detalle» no cabe en una línea; «Migración del prototipo (una vez)» sigue fija en el menú (`nav.ts:140`).
  - «Proveedores» está en Compras aunque es un maestro; para el comprador está bien ahí, pero conviene decidirlo a propósito.
  - No se pueden plegar secciones ni hay buscador.
- **Por qué molesta:** el comprador y el futuro gerente tienen que leer la lista entera para encontrar lo suyo, y los nombres no dicen qué se hace en cada pantalla.
- **Propuesta:**
  - Renombrar: «Compras» → «Registro de compras» (o «Órdenes de compra»); «Huecos» → «Huecos por comprar»; escribir «género-mundo» y «género-mundo-línea» en vez de las siglas, con la sigla solo en el `title`.
  - Secciones plegables que recuerdan su estado por usuario; abierta por defecto la del rol (Compras para comprador y gerente, Planificación para el planner).
  - Juntar los tres grupos de Planificación bajo un solo título con subtítulos más cortos («Decidir», «Proyección», «Datos»).
  - Separar en Maestros lo que se consulta a diario (Árbol, Responsables, Precios objetivo, Proveedores) de la configuración (agrupaciones, estacionalidad, tiendas, intercompany).
  - Pasar «Migración del prototipo» a un enlace dentro de Administración › Motor de IA o de la Mesa, fuera del menú.
  - Definir el menú del gerente de compras en esta misma tanda, con Compras arriba.
- **Esfuerzo:** S para los nombres; M para plegar y reordenar (hay que ajustar `tests/nav.test.ts`; las rutas no cambian).

#### A7. Confirmaciones con la ventana del navegador
- **Dónde:** toda la app: unas 95 llamadas a `confirm()` y un `prompt()`. Ejemplos: `src/app/(app)/compras/registro/registro-panel.tsx:176`; `src/components/compras/dialogo-cancelar.tsx:28`; `src/components/compras/nueva-compra.tsx:97`; `src/components/compras/use-importar-compras.ts:128`; `src/components/compras/agrupadores/dialogo-cancelar.tsx:49`; `src/app/(app)/maestros/marcas/marcas-tabla.tsx:328`; `src/app/(app)/usuarios/usuarios-panel.tsx:81` (pide la contraseña nueva con `prompt()`, a la vista).
- **Qué pasa:** el kit ya tiene `DialogoConfirmar` (`src/components/ui/dialogo-confirmar.tsx:7-9`, creado justamente para reemplazar al `confirm()` nativo) pero casi nadie lo usa. Dentro de un mismo flujo se mezclan: en Nueva compra, «Salir sin guardar» usa el diálogo propio (`nueva-compra.tsx:206-218`) y «Quitar línea» el del navegador (`:97`).
- **Por qué molesta:** la ventana nativa no tiene el estilo de la app, no pone en rojo lo irreversible, en el celular tapa la pantalla con el nombre del sitio, y los textos largos con saltos de línea se leen mal. La contraseña escrita en un `prompt()` queda visible.
- **Propuesta:** un gancho `useConfirmar()` que devuelva una promesa y pinte `DialogoConfirmar`, para que el cambio en cada sitio sea de una línea. Empezar por Compras y Viajes y embarques (lo que usa el comprador en el celular) y por lo irreversible (eliminar, cancelar, aplicar importación). Cambiar la contraseña con un modal con campo oculto y confirmación.
- **Esfuerzo:** S el gancho y Compras; M el resto de la app (mecánico).

#### A8. El orden y el filtro «mío» cambian de una pantalla a otra
- **Dónde:** `src/app/(app)/compras/huecos-panel.tsx:73-76` y `:125`; `src/components/compras/barra-filtros-flujo.tsx:42-45`; `src/components/compras/agrupadores/filtros-embarques.tsx` (chips «Mis embarques / Todos»); `src/components/compras/barra-filtros-compras.tsx:50-127`; `src/components/compras/vista-flujo.ts:34-46`.
- **Qué pasa:**
  - Huecos ofrece «Mis líneas · Todas» y al comprador con líneas asignadas le abre en «Mis líneas». Flujo ofrece «Todas · Mis líneas» (orden inverso) y abre siempre en «Todas». Embarques: «Mis embarques · Todos». Compras no tiene el filtro.
  - El estado se filtra con chips con conteo (Huecos, Embarques), chips sin conteo (Flujo) o un desplegable de selección múltiple (Compras).
  - Huecos guarda género, mundo y línea en la URL por **nombre**; Flujo y Compras, por identificador (`vista-huecos.ts:37-54` frente a `vista-flujo.ts:52-77`). El botón «Flujo mensual» de Huecos (`huecos-panel.tsx:96`) abre el flujo sin los filtros que tenías puestos.
  - Limpiar se llama «Quitar filtros» en Compras y «Limpiar filtros» en Mesa, Seguimiento, Dirección y el reporte GMLE.
- **Por qué molesta:** el comprador filtra «Mujer · Mis líneas» en Huecos, pasa al Flujo y tiene que volver a filtrar; y cada pantalla le pide aprender un control distinto para lo mismo.
- **Propuesta:** un componente `BarraFiltros` para todo Compras con el mismo orden (Mío/Todos, Estado, Género → Mundo → Línea, Agrupación o Marca, Buscar, Quitar filtros), los mismos nombres de parámetro en la URL (por identificador) y la misma regla de inicio («Mis…» para comprador y gerente con líneas asignadas). Que los enlaces entre Huecos, Flujo y Compras conserven género, mundo y línea. Añadir «Mis compras» a la lista de compras. Un solo texto: «Quitar filtros».
- **Esfuerzo:** M.

### Prioridad media

#### M1. Inicio muestra el avance del proyecto, no el trabajo del día
- **Dónde:** `src/app/(app)/page.tsx:23-66` y `:103-129`.
- **Qué pasa:** saluda con «Vector2 se está construyendo módulo por módulo» y lista los módulos M0 a M6 con su estado. Compras (M8), que es lo que usa el comprador, no aparece. Lo único útil son los tres avisos de arriba, y solo los ven admin y planner.
- **Por qué molesta:** la primera pantalla no le dice a nadie qué tiene pendiente.
- **Propuesta:** un tablero corto por rol con enlaces ya filtrados. Comprador y gerente: mis huecos en falta o quiebre, mis borradores sin confirmar, mis embarques con hitos vencidos, botón «Nueva compra». Planner: llegadas por cerrar, compras por confirmar, desvíos del seguimiento sin revisar, pendientes de la mesa. El estado de los módulos puede quedar en un enlace «Acerca de».
- **Esfuerzo:** M (los conteos ya existen en las pantallas respectivas; hay que exponerlos juntos).

#### M2. Los filtros de Compras ocupan media pantalla antes de la tabla
- **Dónde:** `src/components/compras/barra-filtros-compras.tsx:62-127`; `src/app/(app)/compras/registro/registro-panel.tsx:406-493`; `src/components/compras/agrupadores/barra-viaje-activo.tsx:31-46`.
- **Qué pasa:** sobre la tabla hay, en este orden: título con párrafo, barra del viaje activo con su explicación, aviso de llegadas, dos chips y once campos de filtro en tres renglones. En la captura 3 la primera compra aparece pasada la mitad de la pantalla.
- **Por qué molesta:** en una laptop se ven dos o tres compras por pantalla; cada vez que se ordena o se filtra hay que bajar.
- **Propuesta:** dejar a la vista Buscar, Estado, Proveedor y Viaje activo (este como un selector más, con su explicación en un «?»), y pasar el resto a «Más filtros (n)». Mostrar los filtros aplicados como etiquetas con «×» encima de la tabla, que es además donde se entiende por qué la lista muestra menos compras que el total.
- **Esfuerzo:** M.

#### M3. Las demás tablas no tienen el arreglo de la lista de compras
- **Dónde:** `src/components/ui/data-table.tsx` (soporta `ordenable` y `fija`); 94 archivos usan `DataTable`; solo una docena ordena y solo `lista-compras.tsx` usa la columna fija del kit. Sin ordenar ni fijar: «Totales por género, mundo y línea» (`src/components/compras/totales-grupo.tsx:25-58`), «Entregas que llegan» (`detalle-fila.tsx:130-156`), el detalle de la compra. Sin primera columna fija: la lista del flujo (`lista-filas.tsx:29-51`), la matriz de Proyección (`src/app/(app)/planificacion/proyeccion/matriz-tab.tsx:264-268`, 16 columnas o más) y su tabla de filas (`tabla-filas.tsx:169-173`).
- **Qué pasa:** en los totales por línea (un centenar de grupos, `totales-grupo.tsx:11-12`) no se puede ordenar por «En falta» ni por saldo para ver lo peor primero. En Proyección, al desplazar a la derecha se pierde el nombre de la fila.
- **Propuesta:** activar orden en todas las columnas numéricas de las tablas de Compras; `fija: true` en la primera columna de la lista del flujo y de los totales; llevar la matriz y la tabla de filas de Proyección a `DataTable` o darles `sticky left-0`.
- **Esfuerzo:** S en Compras; M en Proyección.

#### M4. Los encabezados se pierden al bajar y faltan totales al pie
- **Dónde:** `src/components/ui/data-table.tsx:53-55` (el contenedor desplaza solo en horizontal; no hay encabezado fijo en ninguna tabla: la única barra fija de la app está en Fotos, `fotos-panel.tsx:215`). Pie de totales (`<tfoot>`) solo en 5 archivos.
- **Qué pasa:** en la lista del flujo (60 filas por tanda), en Compras (todas las filas) y en las matrices de Proyección, al bajar ya no se sabe qué columna es cuál. «Totales por género…» no suma sus columnas; la lista de compras no totaliza unidades ni costo de lo filtrado.
- **Propuesta:** opción `encabezadoFijo` en `DataTable` (alto máximo con scroll interno, o `sticky top-0` con el scroll horizontal movido a la página) y opción `pie` para una fila de totales. Usarlas en Flujo, Totales por grupo y Compras (unidades, recibidas y costo por moneda).
- **Esfuerzo:** M.

#### M5. Unidades y abreviaturas en los encabezados
- **Dónde:** `src/components/compras/lista-filas.tsx:64`; `totales-grupo.tsx:48-56`; `matriz.ts:282-306`.
- **Qué pasa:** «Saldo 6 m», «IMI», «En falta», «En exceso», «Por confirmar» no dicen su unidad. En la captura 2, «En falta» cuenta filas y «Por confirmar» cuenta unidades, en la misma tabla y con el mismo aspecto. «IMI» son meses. Las etiquetas del flujo son largas («Ingresos (inventario en el último mes; entregas programadas después)») y la columna de nombres se queda con 256 px.
- **Propuesta:** encabezados con la unidad en un segundo renglón gris («Saldo por comprar / u, próx. 6 meses», «IMI / meses», «Filas en falta», «Por confirmar / u»). En la matriz, etiquetas cortas («Ingresos», «Stock fin de mes», «Saldo por comprar») y la aclaración en un icono «?» que funcione con toque.
- **Esfuerzo:** S.

#### M6. La lista del flujo olvida el orden y la búsqueda
- **Dónde:** `src/app/(app)/compras/flujo/flujo-panel.tsx:82-84` (orden, texto y paginado en memoria) frente a `:89-96` (filtros en la URL). En Compras el orden sí está en la URL (`vista-compras.ts:120`).
- **Qué pasa:** se ordena por saldo, se abre una fila, se vuelve con «← Volver a la lista» y la lista regresa a su orden inicial, sin el texto buscado y mostrando solo las primeras 60.
- **Propuesta:** llevar `orden`, `dir` y `q` a la URL igual que en Compras, y conservar cuántas filas estaban a la vista.
- **Esfuerzo:** S.

#### M7. Textos de ayuda largos arriba, y ayuda útil escondida en globos
- **Dónde:** párrafos bajo el título en todas las pantallas (p. ej. `flujo-panel.tsx:185-188`, `huecos-panel.tsx:86-89`, `registro-panel.tsx:409-413`, `proyeccion-panel.tsx:245-248`). Descripciones de tarjeta de más de 180 caracteres en 20 sitios, casi todos importadores (`src/components/compras/importar-compras.tsx:167` con 385 caracteres y `:209` con 339; `src/app/(app)/maestros/marcas/importar-conjuntos.tsx:98`; `src/app/(app)/maestros/tiendas/ubicaciones-tab.tsx:148`). Y 274 atributos `title=` con la definición de cada magnitud (`matriz.ts:86-218`, `formato.ts:110-117`).
- **Qué pasa:** quien entra todos los días relee el mismo párrafo y pierde espacio; quien necesita saber qué es «Saldo por comprar» tiene que adivinar que hay un globo, y en tablet o celular no lo hay.
- **Propuesta:** una línea bajo el título y un enlace «¿Cómo se lee esta pantalla?» que despliegue el resto (recordando si se cerró). Un componente `Ayuda` (icono «?» que abre con clic o toque) para las definiciones, en lugar de `title`. En los importadores, convertir la descripción en una lista de 3 pasos.
- **Esfuerzo:** M (el componente es S; repasar los textos lleva tiempo y conviene hacerlo contigo).

#### M8. Mensajes cuando falla la red o el servidor
- **Dónde:** `src/lib/api-client.ts:32-51`; `src/lib/formato.ts:7-9`.
- **Qué pasa:** si no hay conexión, `fetch` lanza un error del navegador en inglés («Failed to fetch») y eso es lo que se muestra; si el servidor responde sin cuerpo (por ejemplo un tiempo de espera agotado), se muestra «Error 504». Los errores de la API sí vienen en español claro.
- **Propuesta:** en `llamar()`, capturar el fallo de red («No se pudo conectar. Revisa tu conexión y vuelve a intentar.») y traducir los estados sin cuerpo (401: la sesión venció; 403: tu rol no puede hacer esto; 413: el archivo es muy grande; 5xx: el servidor tardó demasiado). Añadir un botón «Reintentar» en las alertas de carga.
- **Esfuerzo:** S.

#### M9. Estados de carga: solo texto, y sin pantalla de error
- **Dónde:** unas 150 apariciones de «Cargando…» o «Calculando…» y ningún esqueleto; no existe ningún `loading.tsx` ni `error.tsx` en `src/app`. El shell devuelve una pantalla en blanco mientras decide si el rol puede ver la ruta (`app-shell.tsx:22`).
- **Qué pasa:** al abrir el Flujo aparece una frase centrada y luego la página entera salta. Si un componente falla al pintar, no hay una pantalla propia que lo explique.
- **Propuesta:** esqueletos simples para tarjeta y tabla en el kit (los `DataTable` ya reciben `cargando`); un `error.tsx` en `(app)` con «Algo falló al mostrar esta pantalla» y «Reintentar»; un `loading.tsx` mínimo. Antes de tocarlo hay que leer la guía de Next 16 en `node_modules/next/dist/docs/` (lo exige `AGENTS.md`).
- **Esfuerzo:** M.

#### M10. Listas grandes y recargas
- **Dónde:** `registro-panel.tsx:135-136` (la API devuelve todas las compras y la tabla las pinta todas); `src/lib/api-client.ts:37` (`cache: "no-store"`) y `src/lib/use-coleccion.ts`; `flujo-panel.tsx:73-79`; `registro-panel.tsx:158-160`.
- **Qué pasa:**
  - Compras pinta todas las filas, y cada fila es alta (próximo hito, embarques, avisos). Hoy son decenas; con un año de compras serán cientos.
  - Cada pantalla vuelve a pedir el árbol, los proveedores, las marcas y los viajes al entrar. No se comparte nada entre pantallas.
  - Tras cada acción en una compra se recargan la lista, el detalle y la cabecera del flujo.
  - Buscar en Compras reescribe la URL en cada tecla (`barra-filtros-compras.tsx:64`).
- **Propuesta:** «Mostrar más» de 60 en 60 en Compras, como ya hacen Flujo y Huecos; una caché en memoria para los catálogos que casi no cambian (árbol, proveedores, marcas, viajes); espera de 250 ms en los campos de búsqueda. Si la lista crece mucho, paginar en el servidor.
- **Esfuerzo:** S la paginación en pantalla y la espera; M la caché.

#### M11. Celular y tablet: objetivos pequeños y menú
- **Dónde:** botón del menú `app-shell.tsx:31-38` (unos 30 px); enlaces del menú `sidebar.tsx:81` (unos 32 px de alto); `Button` pequeño de 32 px y normal de 40 px (`src/components/ui/button.tsx:16-19`); chips de unos 26 px (`src/components/ui/chips.tsx:39`); casillas de 16 px (`src/components/ui/checkbox.tsx:28`), usadas para marcar llegadas en bloque (`panel-por-cerrar.tsx:373`); la «×» de las alertas sin área propia (`src/components/ui/alert.tsx:25`). El menú cerrado en el celular sigue recibiendo el foco del teclado (`sidebar.tsx:36-40`: solo se desplaza fuera de la vista). La columna fija de la matriz ocupa 176 px (`tabla-matriz.tsx:30`), casi la mitad de un celular de 390 px.
- **Qué pasa:** el kit ya tiene piezas pensadas para el dedo (`ChipFiltro` de 44 px, los botones de `DialogoConfirmar`), pero las más usadas no llegan. Huecos y Fotos están pensadas para el celular; Flujo, Compras y el detalle de compra, no.
- **Propuesta:** en pantallas táctiles, subir a 44 px el alto de `Button`, `Chips`, enlaces del menú, casillas (con área ampliada) y la «×»; cerrar el menú con Esc y dejarlo inerte cuando está oculto; en el celular, columna fija de la matriz a 120 px con etiquetas cortas (ver M5). Para Compras en el celular, una vista de tarjetas en lugar de la tabla (Embarques ya la tiene).
- **Esfuerzo:** S los tamaños; M la vista de tarjetas.

#### M12. Contraste de algunos colores del tema
- **Dónde:** `src/app/globals.css:7-23`; `src/components/ui/button.tsx:10`; `src/components/ui/chips.tsx:41`; `src/components/ui/badge.tsx:8`; `src/components/ui/form.tsx:4`.
- **Qué pasa (calculado con la fórmula de contraste, no medido en pantalla):**
  - Texto blanco sobre el azul de marca `#008cff` (botón primario, chip activo): cerca de 3,4 a 1. Lo recomendado para texto normal es 4,5 a 1. Los chips usan letra de 12 px.
  - Verde `#1f9d55` sobre su fondo suave (badge «Listo», estados recibidos): cerca de 3,1 a 1.
  - Texto de ejemplo de los campos al 70 % de opacidad: por debajo de lo recomendado.
  - Están bien: tinta suave sobre blanco (unos 6 a 1), rojo de alerta sobre blanco (unos 5,2 a 1) y azul oscuro sobre blanco (unos 5,5 a 1).
- **Propuesta:** usar `marca-oscura` (`#0069c2`) como fondo de botones y chips activos, oscurecer el verde de texto (p. ej. `#157a41`) y quitar la opacidad del texto de ejemplo. Son tres líneas en `globals.css` y dos en el kit.
- **Esfuerzo:** S.

### Prioridad baja

#### B1. Letra muy pequeña en datos que importan
- **Dónde:** 57 usos de 10 u 11 px. Ejemplos: el stock del CD bajo el stock de la cadena (`lista-filas.tsx:74`, `totales-grupo.tsx:35`), rótulos de las tres cifras de la tarjeta de hueco (`tarjeta-hueco.tsx:85-95`), avisos de la fila (`lista-filas.tsx:41`), el sello de estado (`senal.tsx:21`).
- **Propuesta:** mínimo de 12 px para cualquier dato; reservar 11 px para etiquetas en mayúsculas.
- **Esfuerzo:** S.

#### B2. Números en monoespaciada: correcto, con dos matices
- **Dónde:** `font-mono tabular-nums` en casi todas las cifras (bien: alinea columnas). Excepciones: cifras de «Por cerrar» sin monoespaciada (`panel-por-cerrar.tsx:375`, `:413`, `:488`), fechas en formato `2026-12-01` (`lista-compras.tsx:105`) frente al formato «dd-mes» del próximo hito y «dd/mm/aaaa» de los embarques (captura 1).
- **Qué pasa:** la monoespaciada con cero tachado hace las tablas más anchas y densas; tres formatos de fecha conviven en Compras.
- **Propuesta:** una clase `.num` en el kit (cifras tabulares de la fuente normal, que ocupan menos) y un único formato de fecha corta («01-dic-26») en una función de `formato.ts`.
- **Esfuerzo:** S.

#### B3. Botones hechos a mano fuera del kit
- **Dónde:** 113 `<button>` sueltos frente a 652 `<Button>`; el enlace «← Volver…» repite a mano las mismas clases en 7 sitios (`flujo-panel.tsx:296`, `registro-panel.tsx:238` y `:261`, `panel-embarques.tsx:82`…); en Nueva compra el mismo «Volver» es un `Button` (`nueva-compra.tsx:108`).
- **Propuesta:** `EnlaceBoton` (un `Link` con aspecto de botón) y `BotonVolver` en el kit; migrar los sueltos al tocar cada pantalla.
- **Esfuerzo:** S.

#### B4. Detalles de accesibilidad del kit
- **Dónde y qué:**
  - El enlace activo del menú no lleva `aria-current="page"` y el `<nav>` no tiene nombre (`sidebar.tsx:54`, `:78-88`).
  - `Alert` usa `role="alert"` en todos los tonos, también en los informativos que están siempre en pantalla (`alert.tsx:22`): el lector de pantalla los anuncia como urgentes.
  - `Tabs` declara `role="tablist"` pero no se mueve con las flechas ni enlaza con su panel (`tabs.tsx:25-45`).
  - Los encabezados de `DataTable` no llevan `scope="col"` (`data-table.tsx:61`). El `aria-sort` sí está bien puesto (`:64`).
  - `SelectMultiple` es un `<details>` sin navegación con flechas (`select-multiple.tsx:65-95`).
  - El anillo de foco de los campos es muy tenue (`form.tsx:4`: `ring-marca/20`).
- **Propuesta:** corregirlos en el kit de una vez; son cambios de una línea salvo las flechas en pestañas.
- **Esfuerzo:** S.

#### B5. Pestañas que no quedan en la URL
- **Dónde:** `src/app/(app)/planificacion/venta-stock/venta-stock-panel.tsx:25`; `src/app/(app)/maestros/tiendas/tiendas-panel.tsx:38-40`; `src/app/(app)/maestros/marcas/marcas-panel.tsx:40`; también Árbol, Estacionalidad, Responsables, Reporte GMLE, Proveedores y Motor de IA (ninguno lee la URL).
- **Qué pasa:** al recargar o compartir el enlace se vuelve a la primera pestaña y se pierden los filtros. En Compras y casi toda Planificación esto ya está resuelto.
- **Propuesta:** un gancho común `useParametrosUrl` (el patrón de `flujo-panel.tsx:89-96`) y aplicarlo a esas pantallas.
- **Esfuerzo:** M.

#### B6. Tarjetas y listas de Viajes y embarques
- **Dónde:** captura 1 (anterior a las tarjetas de la ficha 08f) y `panel-por-cerrar.tsx:343-450`.
- **Qué pasa:** en la captura, «Vencido (hace N días)» se repite en cada hito de cada fila y «Sin responsable ⚠» en todas: el mismo problema de A4. La lista actual ya son tarjetas (`panel-embarques.tsx:143`); no se pudo ver cómo quedó con datos.
- **Propuesta:** comprobar con datos reales que la tarjeta resume lo vencido una sola vez («3 hitos vencidos, el más antiguo hace N días») y que «sin responsable» es un filtro y no una marca en cada tarjeta.
- **Esfuerzo:** S (si hiciera falta).

---

## 3. Arreglos rápidos (un día o menos cada uno)

| # | Arreglo | Hallazgo | Archivo principal |
|---|---|---|---|
| 1 | Ancho completo en las pantallas de tabla | A1 | `src/components/layout/app-shell.tsx:42` |
| 2 | IMI: rojo si falta, azul si sobra, con flecha | A5 | `src/components/compras/formato.ts`, `lista-filas.tsx:59`, `totales-grupo.tsx:44`, `matriz.ts:203` |
| 3 | Apagar el rojo y el azul permanentes de saldo y exceso; «Señal» sin palabra repetida | A4 | `src/components/compras/matriz.ts:60-65`, `:298-306` |
| 4 | Renombrar entradas del menú (sin mover rutas) | A6 | `src/lib/nav.ts:56-58`, `:94-96`, `:119-125` |
| 5 | Orden y búsqueda del flujo en la URL | M6 | `src/app/(app)/compras/flujo/flujo-panel.tsx:82-84` |
| 6 | Orden por columna en Totales por grupo y Entregas que llegan; primera columna fija en la lista del flujo | M3 | `totales-grupo.tsx:25`, `detalle-fila.tsx:130`, `lista-filas.tsx:31` |
| 7 | Unidades en los encabezados | M5 | `lista-filas.tsx:64`, `totales-grupo.tsx:48-56` |
| 8 | Mensajes de red en español y «Reintentar» | M8 | `src/lib/api-client.ts:32-51` |
| 9 | «Mostrar más» en Compras y espera al buscar | M10 | `registro-panel.tsx:494-504`, `barra-filtros-compras.tsx:64` |
| 10 | Contraste: azul oscuro en botones y chips, verde más oscuro | M12 | `src/app/globals.css:13-16` |
| 11 | `useConfirmar()` y reemplazo de `confirm()` en Compras y Viajes y embarques | A7 | `src/components/ui/dialogo-confirmar.tsx` |
| 12 | Mismo orden de «Mis… / Todos» y un solo «Quitar filtros» | A8 | `barra-filtros-flujo.tsx:42-45`, `huecos-panel.tsx:73-76` |
| 13 | Accesibilidad del kit (`aria-current`, `scope`, `role` de `Alert`, foco) | B4 | `src/components/ui/*`, `sidebar.tsx` |
| 14 | Tamaños táctiles de 44 px en el kit | M11 | `button.tsx:16-19`, `chips.tsx:39`, `checkbox.tsx:28` |

## 4. Cambios de fondo

1. **Recorrido «hueco → compra»** (A2): botón Comprar con la línea propuesta y el saldo a la vista. M.
2. **Llegadas del flujo con marca, proveedor, fecha y embarque** (A3): bloque nuevo y ampliación de la API. M.
3. **Barra de filtros única para Compras**, con filtros que viajan entre Huecos, Flujo y Compras (A8) y versión compacta con «Más filtros» (M2). M.
4. **Menú por rol**, con secciones plegables y el gerente de compras incluido (A6). M.
5. **Inicio como tablero de pendientes por rol** (M1). M.
6. **`DataTable` 2**: encabezado fijo, fila de totales, y migración de las tablas hechas a mano de Proyección (M3, M4). M a L.
7. **Ayuda en contexto**: componente «?» que funcione con toque y poda de los párrafos fijos (M7). M.
8. **Sustituir el resto de los `confirm()`** en Planificación y Maestros (A7). M, mecánico.
9. **Carga y errores**: esqueletos, `error.tsx`, caché de catálogos (M9, M10). M.
10. **Compras en el celular** con tarjetas en vez de tabla (M11). M.

## 5. Orden propuesto por tandas

**Tanda 1 · Lo que se nota al día siguiente (2 a 3 días).** Arreglos rápidos 1 a 9: ancho, colores del flujo, nombres del menú, orden y unidades en tablas, mensajes de red, paginación de Compras. No cambia ninguna ruta ni la base de datos.

**Tanda 2 · Recorridos de compra (1 semana).** Cambios de fondo 1 y 2 (hueco → compra; llegadas con marca, proveedor y fecha). Son los dos pedidos directos del uso diario.

**Tanda 3 · Filtros y menú, junto con el rol de gerente de compras (1 semana).** Cambios de fondo 3 y 4, más los arreglos rápidos 11 y 12. Conviene hacerla a la vez que la ficha 00b, porque esa ficha ya toca `nav.ts` y las reglas de «Mis…».

**Tanda 4 · Kit y accesibilidad (3 a 4 días).** Arreglos rápidos 10, 13 y 14; `DataTable` con encabezado fijo y totales; componente de ayuda; resto de los `confirm()`.

**Tanda 5 · Inicio, carga y celular (1 a 2 semanas, divisible).** Cambios de fondo 5, 9 y 10; pestañas en la URL en Maestros (B5).

Cada tanda pasa por el ciclo habitual (arquitecto → backend y frontend → qa → pruebas). Las tandas 2 y 3 necesitan ficha de diseño porque tocan la API y el menú.

## 6. Lo que no se pudo comprobar

- **No se entró con sesión ni se levantó la app.** Todo sale del código y de tus cuatro capturas; no se vieron datos reales ni volúmenes (cuántas compras, filas o embarques hay hoy).
- **Tiempos de carga reales.** «Calculando el flujo…» y las recargas se dedujeron del código; no se midieron.
- **Celular y tablet.** Los tamaños se calcularon a partir de las clases; no se probó en un dispositivo ni en un navegador a 390 px.
- **Contraste.** Calculado con la fórmula a partir de los colores de `globals.css`, no medido sobre la pantalla.
- **Capturas 1 y 3 anteriores a arreglos ya publicados.** La 1 muestra Embarques como tabla (hoy son tarjetas) y la 3, Estado como chips (hoy es un desplegable). Lo dicho sobre esas pantallas se basa en el código actual; el aspecto final con datos queda por ver.
- **Lo que ve cada rol.** Se leyó en `nav.ts` y en las condiciones de cada pantalla; no se entró como comprador ni como planner. El menú del gerente de compras se tomó de la ficha 00b, que aún no está construida.
- **Planificación y Maestros** se revisaron por muestreo (Proyección, Mesa, Seguimiento, Curvas, Marcas, Tiendas); Compras se revisó entera salvo el detalle de compra, Fotos y Proveedores, que solo se muestrearon. El login no se revisó.
- **Lector de pantalla y teclado.** Se revisaron los atributos en el código; no se probó con un lector real.
- **Comportamiento de Next 16** (carga, errores, navegación): las propuestas M9 y B5 deben validarse contra la guía de `node_modules/next/dist/docs/` antes de construir.
