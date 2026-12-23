# Checklist de prueba en navegador para Cowork (Vector2)

Objetivo: recorrer las pantallas nuevas con un navegador real, que es lo único que no han podido hacer ni los tests ni QA. Cowork **observa y reporta**; no decide ni cambia datos salvo donde el paso lo diga.

**Nota de numeración.** Las secciones A a D son de las primeras entregas (hasta `0.9.7`). Las fichas 07, 12 y 13 citan las letras F, G y H para los hitos de M7, M12 y M13; esos hitos todavía no se han pasado a este archivo y las letras quedan reservadas. Las secciones **I** (`0.12.1 · M6`), **J** (`0.13.0 · M8`), **K** (`0.14.0 · M6`), **L** (`0.15.0 · M7`) **N** (`0.15.0 · M7 c`, aprobación en bloque), **O** (`0.16.0 · M8 b`, agrupadores de compras) **P** (`0.16.1 · M7 d`, «Ver por tienda» de 07f) y **Q** (`0.17.0 · M8 b`, fechas logísticas, línea de tiempo y OC de 08b-1b) y **R** (`0.18.0 · M8 c`, proveedores y fotos de las líneas, 08c E1) y **S** (`0.19.0 · M14`, tablero de aprobación de dirección; la ficha 14 la fijó en su §6.2) son las nuevas; la M queda reservada para M9a. Después de la **Z** (`0.22.4 · M8 f`, 08f) se sigue con letras dobles: la **AA** es de `0.23.0 · M8 g` (08g, captura manual de compras) la **AB** de `0.24.0 · M8 e` (08e, cerrar o reprogramar llegadas vencidas) la **AC** de `0.25.0 · M15` (M15, precios objetivo; la ficha 15 la fijó en su §6) y la **AD** de `0.26.0 · M0 b` (00b, rol gerente de compras). La ficha 07f citaba la letra M para su hito: se usó la **P**, la siguiente libre, porque la M es de M9a y la O de 08b-1. La ficha 08c no fijaba letra para E1: toma la **R**, la siguiente libre después de la Q (E2 y E3 de 08c tomarán las siguientes). La ficha 08b-1b no fijaba letra: toma la **Q**, la siguiente libre después de la P (la O es de 08b-1; sus fechas y OC se recorren aparte porque se prueban con compras y embarques ya cargados).

## Reglas para Cowork (leer antes de empezar)

1. Usa **solo** los usuarios de prueba que Javier cree (un `planner` y un `comprador`). No uses el usuario admin. **Nunca pegues claves en el chat ni en capturas.**
2. La base es la de producción (no hay otra). No pulses **Retirar**, **Aprobar esta curva**, **Aprobar** un crecimiento, **Reaprobar**, **Desactivar**, **Eliminar**, **Cerrar proyección**, **Cancelar** una compra, **Confirmar ingreso**, **Cambiar fechas** de un embarque, **Programar lo al barrer**, **Registrar OC** o **Cambiar OC**, **Quitar** una foto, **Eliminar** un proveedor, **Limpiar fotos huérfanas**, **Traer fotos**, **Aceptar sugerencia**, **Aplicar** una importación (de compras o de agrupadores), **Cancelar** o **Cerrar** un viaje, embarque o paquete, **Generar propuesta IA**, **Regenerar**, **Aceptar IA**, **Aprobar** o **Reaprobar** en la pestaña Aprobación, **Deshacer esta aprobación**, **Decidir** en Aprobación de dirección, **Guardar borrador** de una compra nueva, **Editar cabecera**, **Editar**, **Quitar** o **Agregar línea** en una compra, **Confirmar compra**, **Cerrar**, **Cerrar seleccionados**, **Cerrar paquete**, **Marcar como recibidos**, **Reprogramar** o **Deshacer** en «Por cerrar», **Definir**, **Editar**, **Quitar** o **Guardar nueva versión** en Precios objetivo ni **Nueva evaluación** (esta última cuesta dinero, como **Decidir**) en ningún sitio, salvo en un paso ✍️ que Javier haya autorizado. No edites maestros, tiendas, marcas ni agrupaciones fuera de lo que diga un paso ✍️.
3. Los únicos pasos que escriben datos son los marcados con ✍️ (crear periodos atípicos, aprobar curvas, aprobar y reaprobar crecimientos, sincronizar y confirmar factores del Niño, importar, crear, editar, confirmar y mover compras, cerrar, reprogramar y deshacer llegadas vencidas, definir, editar, quitar e importar precios objetivo y guardar parámetros teóricos, subir fotos de líneas y completar fichas de proveedores y de líneas, cambiar un parámetro, y en dos pasos tocar un maestro y revertirlo). En la sección AD esos pasos van marcados **(escribe)** y también incluyen dar el rol de gerente de compras y escribir con él. Antes de cada ✍️, pide confirmación a Javier y espera su "sí" **en ese paso**; una autorización general no vale. Si Javier no lo autoriza, salta el paso, anótalo como "no ejecutado" y sigue.
4. En cada paso: captura de pantalla, qué esperabas, qué viste, y si hubo errores en la consola del navegador. Si algo se ve lento (más de 3 s), anótalo con el tiempo.
5. Anota la versión que aparece al pie del menú: debe ser la que Javier diga para la sección que vas a recorrer (**0.9.7 · M6** para la D, **0.12.1 · M6** o posterior para la I, **0.13.0 · M8** o posterior para la J, **0.14.0 · M6** o posterior para la K, **0.15.0 · M7** o posterior para la L, **0.15.0 · M7 c** o posterior para la N, **0.16.0 · M8 b** o posterior para la O, **0.16.1 · M7 d** o posterior para la P, **0.17.0 · M8 b** o posterior para la Q, **0.18.0 · M8 c** o posterior para la R, **0.19.0 · M14** o posterior para la S, **0.19.1 · M7 g** o posterior para la T, **0.20.0 · M7 i** o posterior para la U, **0.21.0 · M7 j** o posterior para la V, **0.22.0 · M7 k** o posterior para la W, **0.22.2 · M7 m** o posterior para la X, **0.22.3 · M7 n** o posterior para la Y, **0.22.4 · M8 f** o posterior para la Z, **0.23.0 · M8 g** o posterior para la AA, **0.24.0 · M8 e** o posterior para la AB, **0.25.0 · M15** o posterior para la AC, **0.26.0 · M0 b** o posterior para la AD, **0.26.1 · M8 h1** o posterior para la primera parte de la AE y **0.28.0 · M8 h** o posterior para la segunda, **0.28.1 · M8 i** o posterior para la AF, **0.26.2 · UX 1** o posterior para la AG, **0.27.0 · M7 p** o posterior para la AH, **0.29.0 · M7 q** o posterior para la AI, **0.30.0 · UX 3** o posterior para la AJ, **0.30.1 · UX 5** o posterior para la AL, **0.31.0 · M7 r** o posterior para la AK, **0.32.0 · M7 s** o posterior para la AM, **0.32.2 · UX 6** o posterior para la AN, **0.32.3 · UX 7** o posterior para la AO, **0.32.6 · UX 7c** o posterior para la AP, **0.32.7 · UX 8** o posterior para la AQ, **0.33.0 · M16** o posterior para la AR, **0.33.2 · M8 j** o posterior para la AS, **0.33.4 · M16** o posterior para la AT, **0.33.6 · M16** o posterior para la AU, **0.34.0 · M16** o posterior para la AV, **0.35.0 · M7** o posterior para la AW, **0.35.3 · REND 1** o posterior para la AX, **0.35.2 · UX 8** o posterior para la AY, **0.35.4 · UX 9** o posterior para la BA, **0.35.5 · UX 10** o posterior para la BB, **0.35.6 · UX 12** o posterior para la BD, **0.35.7 · Contactos** o posterior para la BE, **0.36.0 · SEG 1** o posterior para la BC, **0.37.0 · Necesidades** o posterior para la BF, **0.38.0 · Embarques** o posterior para la BG, **0.38.1 · Temporada** o posterior para la BI, **0.39.0 · Importador** o posterior para la BH, **0.39.1 · Sin OC** o posterior para la BJ, **0.40.0 · Pagos** o posterior para la primera parte de la BK, **0.40.1 · Pagos** o posterior para la segunda, **0.41.0 · Proformas** o posterior para la BL). Si es otra, detente y avisa.
6. Los números de este documento van con punto decimal (0.66), como los muestra la pantalla; si ves una coma como separador decimal en algún texto de la pantalla, anótalo como hallazgo.

## A. Roles y seguridad (comprador)

Con el usuario **comprador**:
- No aparecen en el menú: Reporte agrupación GMLE, Agrupaciones de estacionalidad, Curvas de estacionalidad, Carga de venta y stock, Usuarios.
- Abrir a mano `/maestros/agrupacion-gmle`, `/planificacion/curvas-estacionalidad` y `/usuarios` redirige a Inicio.
- En Tiendas, la columna de venta esperada aparece vacía (no debe verse ninguna cifra).

## B. Reporte agrupación GMLE (`/maestros/agrupacion-gmle`, usuario planner)

- Resumen sin filtros: 15 agrupaciones activas; **2 336 equivalencias**; 403 genéricas; ninguna equivalencia sin agrupación.
- Histograma "Unidades vendidas por mes y año": total **1 983 921** unidades; 4 años (2023 a 2026); 2026 solo hasta setiembre y octubre a diciembre de 2026 **vacíos** (no en cero). Tabla mes × año con totales y variación.
- Filtrar por una agrupación (por ejemplo la de invierno de hombre): el histograma y la tabla cambian; escribir en el buscador no se traba.
- Detalle: se ven 200 filas con "Mostrar más"; descargar CSV y Excel: abren sin error y traen todas las filas filtradas.
- Anomalías: bloques visibles; con datos de hoy no deben aparecer equivalencias sin agrupación.

## C. Marcas relevantes por GML (`/maestros/marcas`, usuario planner)

- En la vista "Por marca", en **Agregar GML** aparece "Marcas que recibirán estos GML": agregar una segunda marca con el selector, quitarla con la ×, y el botón dice "…para las 2 marcas". **No pulses el botón de asignar.**

## D. Curvas de estacionalidad, trabajo por agrupación (`/planificacion/curvas-estacionalidad`) — solo después del despliegue 0.9.7 · M6

Contexto: desde la 0.9.7 se trabaja **una agrupación a la vez**. Ya no existe el botón Calcular global, ni corridas, ni "Marcar como referencia", ni aprobación en bloque: si ves alguno de ellos, es un hallazgo bloqueante. Una agrupación se abre desde la lista (botón **Trabajar**) y queda en la URL como `?agrupacion=<id>`.

Prerrequisitos de Javier (antes de empezar): faltantes de M3 en cero, fechas de apertura y cierre en M4, las 10 agrupaciones de toda temporada revisadas. Los cuatro periodos del Niño **no** deben estar creados todavía: se crean en el paso 4.

Con el usuario **planner**, salvo el paso 1 (comprador). Los pasos con ✍️ escriben datos y exigen la autorización de Javier en ese momento.

1. **Roles.** Con el **comprador**: no ve "Curvas de estacionalidad" en el menú; abrir a mano `/planificacion/curvas-estacionalidad` redirige a Inicio; abrir a mano en el navegador las rutas GET de la API (`/api/curvas`, `/api/curvas/vigentes`) responde 403. No envíes POST ni PUT desde la consola: eso lo cubren los tests.
2. **Lista sin periodos** (antes del paso 4). La pestaña **Agrupaciones** abre primero. Arriba, el aviso "No hay periodos atípicos para invierno (4) ni verano (1)". Las 5 filas de invierno y verano dicen "Bloqueada: sin periodos"; las 10 de toda temporada, "Sin curva". No hay tarjeta Calcular, selector de corridas ni botón de referencia. Las pestañas son Agrupaciones, Años Niño y Periodos atípicos.
3. **Abrir una de invierno sin periodos** (botón Trabajar). Aparece la tarjeta "No se puede calcular todavía" con el enlace a Periodos atípicos y la casilla "Confirmo que esta temporada no tiene años atípicos"; no hay gráfico. Marcar la casilla calcula y 2023 sale "normal" con su aviso; **desmárcala después y no aprobes**.
4. ✍️ **Crear los cuatro periodos atípicos** con los atajos de Periodos atípicos: Niño 2023 invierno 2023-01 a 2023-12; Niño 2023 verano 2023-09 a 2023-12; Niño 2026 invierno 2026-01 a 2026-12; Niño 2026 verano 2026-09 a 2026-12 ("Año completo", "Desde setiembre", "En curso"). Volver a la lista: las 5 filas pasan a "Sin curva".
5. **Abrir una de toda temporada** (cifras agregadas, sin nombres). La vista aparece en **menos de 3 s**: anota `duracion_ms` de la cabecera y el tiempo percibido. Se ven 2023, 2024 y 2025 continuas, 2026 discontinua hasta setiembre, la propuesta del sistema en trazo grueso y la banda mín–máx. **No hay curva aprobada** (no hay fila "Aprobada"). La tabla año × mes suma 100 % por año. La frase de recomendación se lee entera. Cambiar la candidata dibujada (radio) cambia la propuesta sin esperar al servidor. Aparece el aviso "Sigue en Toda temporada: confirma la temporada".
6. **Abrir una de invierno.** Red por año 8 · 9 · 9 · 10 tiendas; 2023 "Niño completo" con su tratamiento y las tres cifras del veredicto de forma; 2026 parcial con las dos formas; volumen de 2023 y 2026 sobre tiendas comunes; la tienda que abrió en noviembre de 2025 con su peso en 2026 y, si aplica, "Distinta".
7. **Parámetros de la agrupación.** Excluir esa tienda nueva de la red recalcula en **menos de 1 s**; la red de 2026 baja a 9 y la curva parcial de 2026 cambia; "Restablecer" vuelve al valor por defecto. Excluir 2023 del ajuste: las candidatas cambian, 2023 queda **visible en gris** (no desaparece del gráfico ni de la tabla), cada candidata dice "2 pruebas" y, si hay curva aprobada, aparece "EAT no comparable". El chip cuenta los parámetros distintos del valor por defecto. Intentar aprobar con la tienda excluida y sin nota da "nota requerida" (**no aprobar**: si el botón deja pulsar, el mensaje debe salir igual; anota qué viste). El panel no muestra umbrales editables.
8. ✍️ **Aprobar la recomendada** en **una** agrupación de toda temporada, solo si Javier lo autoriza en este paso. El `confirm` resume agrupación, temporada, candidata, años usados, EAT frente al ruido y avisos. Resultado esperado: "Curva A aprobada como versión 1"; la vista muestra la fila "Aprobada v1" igual a la propuesta (diferencia 0.0) y la lista dice "Al día · v1".
9. ✍️ **Aprobar otra candidata** en esa misma agrupación, solo con autorización de Javier. Sin nota: mensaje "nota requerida". Con nota: versión 2, la lista dice "Al día" distinta de la recomendada (A). En **Versiones**, la v1 figura "reemplazada" y su **Ver foto** abre el detalle congelado comparado con la curva de esa misma versión (diferencia 0.0), sin aviso de obsolescencia.
9b. ✍️ **Dos pestañas.** Con la misma agrupación abierta en dos pestañas, aprobar en una y después en la otra (solo con autorización de Javier): la segunda debe mostrar un mensaje legible de que otra persona cambió la curva ("vigente cambiada") y ofrecer volver a cargar.
9c. ✍️ **"Calcular hasta" no se hereda.** Aprobar con "Calcular hasta" un mes antes del defecto (solo con autorización de Javier); reabrir la agrupación: el selector vuelve al defecto y la cabecera dice "la vigente usó datos hasta …"; la lista no la marca obsoleta por el mes siguiente, sino "datos posteriores".
10. ✍️ **Datos cambiados.** Con una agrupación abierta, pedir a Javier (o hacer con su autorización) un cambio reversible en otra pestaña: la temporada de esa agrupación o una fecha de tienda en M4; revertirlo al terminar. De vuelta en la primera pestaña, Aprobar debe dar un mensaje legible de "los datos cambiaron" y ofrecer volver a calcular (**el mensaje es lo que se prueba; no insistas en aprobar**). La lista marca la agrupación **Obsoleta** con el motivo. **Comparar con el sistema** (botón de la fila) llena la columna "Sistema hoy" sin crear nada; Javier confirma con SQL que el conteo de `corridas_estacionalidad` no cambió.
11. ✍️ **Las 15 una por una.** Lo hace **Javier**, no Cowork: recorre cada agrupación, revisa, ajusta y aprueba. Cowork solo observa si Javier lo pide. Al final Javier comprueba con SQL: 15 curvas vigentes y tantas fotos como aprobaciones; "Sin curva" = 0; no hay aprobación en bloque en ningún sitio.
12. **Años Niño** (a demanda). Los ratios de volumen sobre tiendas comunes son: 2026 enero a setiembre, invierno ≈ 0.66, verano ≈ 1.24, toda temporada ≈ 0.975; 2023, invierno ≈ 0.63, verano ≈ 0.73, toda temporada ≈ 0.95. Cada uno con su ratio de control y el relativo. "Lo que recibirá M7" lista el factor por temporada con "N agrupaciones" junto a cada uno y descarga CSV sin error. La cabecera dice que se calculó ahora con los parámetros por defecto.
12a. ✍️ **Curva prestada** (solo si alguna agrupación tiene aprobada la candidata T). Mover una equivalencia entre dos agrupaciones de su temporada en M3 y volver (solo con autorización de Javier; revertir al terminar): la prestada pasa a "Obsoleta: cambió la composición de …"; una curva propia de la misma temporada solo muestra un aviso; revertir limpia ambas.
12b. **Hallazgos de QA de la 0.9.6.** En una de invierno con 2023 descartado (forzar el tratamiento "descartar" en el panel, sin aprobar), 2023 sigue visible en gris en el gráfico y en la tabla. En una de toda temporada, el ruido entre años normales aparece junto al EAT (en la tabla de candidatas, en la lista y en el `confirm`). Tras aprobar con datos hasta setiembre de 2026, la lista no marca Obsoleta por un mes posterior no cerrado, sino "datos posteriores". Recargar el navegador con `?agrupacion=<id>` reabre la misma vista, y "← Agrupaciones" quita el parámetro. Todas las cifras se leen con **punto decimal** (27.4), en la pantalla y en las frases de recomendación.
13. **Contrato con M7.** Abrir `/api/curvas/vigentes` en el navegador (con el planner): 15 filas, cada una con `curva` (suma 1), `acumulada`, `version`, `curva_id` y huellas. El enlace "Descargar curvas vigentes (CSV)" abre en Excel sin error.
14. **Validación de negocio** (Javier). En cinco agrupaciones conocidas, la curva aprobada se parece a la del Excel de planeamiento; donde difiere, la tabla año × mes, la red comparable y los parámetros explican por qué; se anota qué parámetro la acerca y que toda curva aprobada distinta de la recomendada tiene su nota. Cowork no decide aquí: solo recoge lo que Javier dicte.

Además, en cada paso de D: la **versión del pie del menú es 0.9.7 · M6**, la tarjeta de M6 en Inicio dice "En validación" y no hay errores en la consola del navegador.

## I. Crecimiento por género × mundo (hito de `0.12.1 · M6`, ficha `docs/modulos/06d-curva-y-crecimiento-por-genero-mundo.md`, §6)

Contexto: desde la `0.12.1` el crecimiento bruto del año siguiente por género × mundo (GM) y el **Resto** se analiza y se aprueba una sola vez en Curvas de estacionalidad, en la pestaña **«Crecimiento por género × mundo»**, y todas las proyecciones lo leen. La pestaña **Crecimientos** de la proyección ya no se edita. Solo se aprueban HOMBRE, MUJER y el Resto; los demás géneros se ven y siguen al Resto. Usuarios: planner y comprador. **Cowork no cierra ninguna proyección.**

**Prerrequisito de Javier (✍️, antes de empezar):** **recalcular la proyección 2026 en trabajo** con la `0.12.1`. Hoy es del método 3 y no trae la base que usan las cifras de referencia («Cierre proyectado», «Aplicado hoy» y la base del año siguiente). Sin esto, esas columnas dicen «recalcula la proyección (método anterior)». Con el recálculo, la proyección queda al día; las decisiones del planner no se pierden.

1. **Roles.** Con el **comprador**: no ve «Curvas de estacionalidad» en el menú; abrir a mano `/planificacion/curvas-estacionalidad` redirige a Inicio; abrir en el navegador `/api/curvas/genero-mundo` responde 403. No envíes POST desde la consola.
2. **Lista.** Con el planner, pestaña «Crecimiento por género × mundo». Se ven los GM con venta, con su crecimiento aprobado (o «Sin aprobar»), su estado y «Trabajar»; los géneros que no se aprueban aparecen bajo **Resto** con «sigue al Resto»; hay fila Resto y fila Total. El texto fijo dice que el % es bruto y sin corregir por el Niño. Si la proyección de referencia no es del método 4, un aviso lo dice y las cifras que dependen de ella salen con «—».
3. **Detalle de un GM de invierno** (por ejemplo HOMBRE · URBANO). El gráfico muestra las curvas de 2023 a 2026 (2026 real hasta setiembre y proyectado después), las bandas del Niño con su factor (en 2026, «factor parcial»), los modos **Unidades / Forma / Sin Niño**, la tabla año × mes con totales y el CSV, que abre en Excel sin error.
4. **Referencias.** Las cuatro referencias aparecen con sus tiendas y en sus dos variantes (bruto y sin Niño más rebote), con «extremo», tienda mayor y cobertura donde correspondan. **Comprobar a mano una** con la fórmula de §5.1 de la ficha (Javier dicta la cifra esperada; Cowork anota qué ve).
5. ✍️ **Aprobar un crecimiento** (solo con la autorización de Javier en este paso). Con la base precargada y **sin nota**, el sistema debe rechazar («nota requerida»); con nota, crea la **v1** con su foto y la lista dice «Aprobado v1». Aprobar también el **Resto** con «Aplicado hoy» de un clic. Repetir el mismo % no crea otra versión («es igual a la v1»).
6. **La proyección queda desactualizada.** En la proyección 2026 en trabajo, el estado pasa a «desactualizada: crecimientos» y **no se puede cerrar ni forzando**. ✍️ **Recalcular** (con autorización) la deja al día, con el GM aprobado en «Crec. mismas tiendas» y **ninguna decisión perdida**. Cambiar un umbral de la proyección después no cambia el Resto aplicado.
7. **Cierre bloqueado.** Con algún GM de HOMBRE o MUJER sin aprobar (o el Resto provisional), el botón «Cerrar proyección» está **deshabilitado** y el motivo dice qué falta, con el enlace «Ir a Crecimiento por género × mundo». **No pulses cerrar.** (El servidor responde `409 crecimientos_sin_aprobar` también con `?forzar=1`; eso lo cubren los tests, no lo pruebes desde la consola.) Cuando Javier haya aprobado todos los GM y el Resto y la proyección esté recalculada, el botón se habilita: Cowork solo lo anota, **no cierra**.
8. **Pestaña Crecimientos de la proyección.** Solo lectura: «HOMBRE · URBANO v1 · 15 % · Javier · fecha» (el % y el autor que corresponda), el enlace «Analizar y aprobar» abre el detalle del GM, y Por línea muestra «15 % · HOMBRE · URBANO v1» como origen. No hay «Alinear», «Calcular promedio» editable ni Modal de «Pisar / Conservar». Una fila con % propio vuelve al aprobado con «Volver a la propuesta».
9. ✍️ **Una cerrada no cambia.** Con una proyección cerrada (solo si ya existe; Cowork no la cierra), aprobar la versión 2 de un GM no la modifica: sigue mostrando la foto de lo que aplicó.
10. **Rendimiento.** La pestaña abre en **menos de 3 s en frío**: anota el tiempo y los errores de consola. (`venta_genero_mundo` se midió en ~1,5 s.)

Además, en cada paso de I: la versión del pie del menú es **0.12.1 · M6** o posterior y no hay errores en la consola del navegador. Validación de negocio (Javier): el % aprobado de un GM que conoce coincide con lo que espera planificar; Cowork solo recoge lo que dicte.

## J. Flujo y compras (hito de `0.13.0 · M8`, ficha `docs/modulos/08-flujo-y-compras.md`, §10)

Contexto: M8 calcula, a demanda, el **IMI** (meses de inventario: stock de la cadena, tiendas más CD, entre la venta promedio mensual de los doce meses siguientes proyectados) mes a mes, y deja el saldo por comprar y el exceso. Las compras comprometidas entran por una **carga inicial** (plantilla Excel) y una persona **confirma el ingreso** de cada una en un mes X; no hay recepción automática. La sección Compras (Huecos, Flujo mensual, Compras) la ven los tres roles; escriben solo admin y planner. Usuarios: planner y comprador de prueba.

**Prerrequisitos de Javier (sin ellos no hay nada que recorrer):**
- Una **proyección cerrada en M7 con método 4 o posterior** (`version_metodo ≥ 4`; calculada con la `0.11.0` o después, para que traiga la participación por marca y la huella de configuración). Si no hay cerrada, `/api/flujo` responde `404 sin_cerrada` y la pantalla lo dice: anótalo y detente. Si la cerrada es de un método anterior, aparece el aviso `cerrada_metodo_anterior`: no bloquea, pero anótalo.
- Las **reglas de M13** (rango 4–8 y % directo de JOHN HOLDEN, DONATELLI y VAN HEUSEN).
- Los **repartos de M12 aprobados** para las marcas al barrer con lotes en la carga inicial (sin reparto vigente, esa fila se omite con `sin_reparto`).
- La **plantilla de carga inicial** llena, con `PROVEEDOR`, `FECHA_COMPRA`, `REFERENCIA`, `LINEA_ORDINAL` (el número de la línea dentro de la referencia; no es la línea de producto), `TIPO`, unidades y, según el caso, `ENTREGAS` y `RECIBIDAS`. **`REFERENCIA`, `LINEA_ORDINAL` y `FECHA_COMPRA` son obligatorias.** Si el archivo repite el encabezado `LINEA`, renombrar el primero a `LINEA_ORDINAL`.
- Dos usuarios de prueba: un planner y un comprador.

1. **Comprador.** La sección **Compras** aparece con Huecos, Flujo mensual y Compras; la lista y el detalle de compras se leen (con historial) **sin botones de escritura**; toda escritura responde `403` (no la pruebes desde la consola: lo cubren los tests); `GET /api/flujo` en el navegador devuelve unidades y **ninguna cifra en soles**. Anota qué ve el comprador de **costos, proveedores y demanda proyectada**: es una decisión de producto pendiente de Javier.
2. ✍️ **Importar la carga inicial** como planner. Previsualizar: proveedores a crear, compras y líneas con entregas y recibidas, clasificación **nueva / igual / cambiada**, omitidas con su motivo (`referencia_requerida`, `linea_requerida`, `sin_reparto`, `cabecera_inconsistente`…); aplicar. Reimportar el mismo archivo da **0 nuevas**; insertar una fila arriba en el Excel y reimportar deja **solo esa fila como nueva**; ver el evento `importar` en el historial de una compra.
3. **Huecos** abre en «Mis líneas» (comprador, si tiene combinaciones) o «Todas» (planner), con el medidor de IMI; una tarjeta con **FALTA** bajo 4 y otra con **EXCESO** sobre 8; stock de la cadena con el CD entre paréntesis. **Supuesto a confirmar por Javier (§0.14, punto 2):** el aviso `filas_sin_curva` dice cuántas filas, cuánta venta anual y cuánto stock quedan **fuera del IMI de los totales** por no tener curva de estacionalidad; Cowork anota las cifras que ve y Javier dice si así le sirve o si prefiere contarlas.
4. **Flujo mensual.** Comprobar a mano una celda de VPM, una de IMI y una de saldo (Javier dicta la cifra esperada); ver un mes con IMI **fuera de rango**; desplegar el detalle por marca; en una fila de **JH, DONATELLI o VAN HEUSEN**, ver el **subflujo** (rango 4–8 y reposición directa) y que el stock de la fila baja la demanda menos la reposición directa, no la demanda completa. **Supuesto a confirmar por Javier (§0.14, punto 1):** ✍️ si hay una línea con destino `intercompany_directo` y regla vigente, leer el aviso `directo_con_regla` («esta compra directa se suma a la reposición directa esperada… se estaría contando dos veces si ya es parte de esa reposición habitual») y anotar si Javier acepta ese comportamiento o prefiere bajar el % directo en M13 o no registrar esas compras.
5. **Conciliación.** Elegir el último mes publicado: ver ingreso inferido, recepciones registradas y entregas programadas; una fila con `ingreso_sin_registrar` y su **sugerencia con el mes X**; ✍️ pulsar **«Aceptar sugerencia»** y ver que la diferencia baja y que la recepción queda **a tu nombre** (`origen = sugerencia`); una `recepcion_sin_respaldo`; en una fila de JH, el % directo observado (del mes y de los doce meses) frente al de la regla.
6. ✍️ **Confirmar ingreso a mano.** En una compra importada: una entrega en un mes ya publicado (deja de sumar en el flujo futuro y aparece en la conciliación) y otra en el mes en curso (suma en ese mes); quitar una de ellas y ver el evento `quitar_recepcion`.
7. ✍️ **Cancelar.** Una compra **sin recepciones** (queda `cancelada` y deja de contar) y otra **con recepciones** (queda «Recibida · saldo cancelado»; sus recepciones siguen y el saldo deja de esperarse); ver quién canceló y el motivo en el historial.
8. **Dos pestañas.** Abrir la misma compra en dos y confirmar un ingreso en la primera y otro en la segunda: la segunda debe dar un mensaje legible de «otra persona cambió esta compra» (`compra_cambio`) y ofrecer recargar.
9. ✍️ **Parámetros.** Cambiar el IMI mínimo a 3 y ver menos faltas; volver a 4. Cambiar las fechas de temporada y ver que los repartos de M12 quedan «Obsoleto: config_cambiada» y que un lote importado **no** cambia de vector. Revertir las fechas al terminar.
10. ✍️ **Publicar un mes en M5** sin cerrar una proyección nueva (solo con autorización de Javier): el flujo arranca con el stock nuevo, el mes pasa a historia con su ingreso inferido y aparece el aviso `cerrada_atrasada`; las recepciones confirmadas de ese mes dejan de sumar. **Caso «llegó y nadie lo confirmó»:** si en ese mes llegó una entrega sin confirmar, la tarjeta y el flujo muestran «por confirmar · posible doble conteo», la cabecera dice `entregas_sin_confirmar` y la conciliación propone el mes; **el sistema no lo corrige solo**; tras «Aceptar sugerencia» el stock proyectado vuelve al valor sin doble conteo.
11. **Excel.** Exportar el flujo y la conciliación con un filtro de género: abren sin error. Javier los compara con el documento que hoy entrega a los compradores.
12. ✍️ **Validación de negocio (Javier).** Revisa tres huecos que conoce y valida el flujo de inventarios y el IMI. Cowork solo recoge lo que dicte.
13. **Rendimiento.** Anota `GET /api/flujo` **en frío (primera carga tras un deploy) y en caliente**, su tamaño sin comprimir y transferido (esperado ≤ 1,5 MB sin comprimir con 1 600 filas; la 0.13.0 midió 1,38 a 1,49 MiB), y el tiempo de Huecos (~0,35 a 0,39 MB). Cualquier cosa sobre 3 s se anota con su tiempo.

Además, en cada paso de J: la versión del pie del menú es **0.13.0 · M8** o posterior y no hay errores en la consola del navegador. **Cowork no escribe ningún dato fuera de los pasos ✍️ ni usa el usuario admin.**

## K. Cierre del año en curso y base sin Niño (hito de `0.14.0 · M6`, ficha `docs/modulos/06e-cierre-del-anio-y-base-sin-nino.md`, §6)

Contexto: desde la `0.14.0` la pantalla «Crecimiento por género × mundo» calcula sola el **cierre de 2026** de cada GM con las curvas de estacionalidad, muestra **«2026 corregido (sin Niño)»** y una **vista previa de 2027**, y el % que se aprueba es **«2027 sobre 2026 corregido del Niño»** (el que se escribe) y se muestra también **sobre 2026 real**. La proyección (método 5) usa esa base. El factor del Niño ahora es **relativo** (≈ 0.70 en invierno con los datos de hoy), el de verano lo escribe Javier a mano con un diagnóstico y **cada factor del año en curso se confirma cada mes publicado** antes de poder cerrar. **Cowork no cierra ninguna proyección y no escribe ningún factor**: eso lo hace Javier (o lo autoriza paso a paso).

**Prerrequisitos de Javier (✍️, antes de empezar):**
- La migración `0029` aplicada (ya lo está en Vector2) y la `0.14.0` desplegada.
- **Recalcular la proyección 2026 en trabajo** con la `0.14.0` (hoy es del método 3 y no trae la base que usan las cifras). Si la proyección en trabajo es de método 4, aparece «desactualizada: método nuevo»; recalcular conserva las decisiones.
- En **Factores del Niño**: **Sincronizar**; **confirmar el invierno 2026** escribiendo el valor (escribir el mismo que el calculado lo confirma) y **escribir el verano 2026** con el diagnóstico delante.
- Si Javier va a validar M8 antes, puede haber **cerrado ya una proyección con el método 4**: no se toca (paso 11).

1. **Factores del Niño** (pestaña de la proyección). Antes de sincronizar, la fila de 2026 dice «fórmula anterior». Después: **invierno 2026** muestra ratio de volumen, ratio de control y el **calculado relativo (≈ 0.70)**, «9 de 12 meses» (o los que haya publicados) y su diagnóstico mes a mes; **verano 2026** muestra «—» en calculado (con menos de 2 meses del periodo no se propone), el diagnóstico de setiembre con el exceso sobre su tendencia y sobre la red, y el aviso de dato frágil. Cada factor dice si está al día, «por confirmar» o «desfasado». Todos los factores salen con dos decimales en texto y tres en las tablas de diagnóstico, con punto decimal.
2. **Lista de «Crecimiento por género × mundo».** Cada GM muestra el **cierre 2026 por curva** (mismas tiendas de 2025 y 2026: unidades corregidas, % real y % corregido, con insignias como «avance bajo», «factor parcial» o «factor por confirmar») y la **base 2027** (tiendas que tendrá 2027: real, corregida y «corrección del Niño +x %»). Las versiones aprobadas antes de la `0.14.0` llevan la insignia «bruto · antes de 0.14.0» y, si el GM tiene Niño material (corrección de 0.5 % o más), también «reaprobar». Un GM sin Niño material no pide reaprobar. La fila Total muestra los dos % (corregido y real). Con 2027 marcado como atípico, un aviso arriba y «Aprobar» deshabilitado (paso 10).
3. **Detalle de un GM de invierno** (por ejemplo HOMBRE · URBANO). «Cómo se cierra 2026» lista sus agrupaciones con curva (versión), avance, factor del Niño y cierres, y el rótulo del factor relativo con sus dos números. **Comprobar a mano una fila** con la fórmula de §5.1 de la ficha: Javier dicta la cifra esperada; Cowork anota qué ve.
4. **Gráfico.** Muestra 2026 completo (real y proyectado), la línea **«2026 corregido (sin Niño)»** y **«2027 vista previa»** rotulada con las tiendas de 2027, que **se mueve al escribir el %** sin esperar al servidor. La tabla año × mes trae las filas nuevas y el CSV también, y abre en Excel sin error. En un **GM sin Niño material no aparece** la línea corregida.
5. **Referencias.** La base por defecto es **«Cierre 2026 por curva · corregido»** (o «Año completo» si el avance es bajo). **No aparecen** «Sin Niño + rebote» ni «Cierre proyectado» como bases elegibles.
6. ✍️ **Aprobar con los dos %** (solo con la autorización de Javier en este paso). Con un % distinto del precargado y **sin nota** se rechaza («nota requerida»); con nota, crea la versión «sobre 2026 corregido» y el `confirm` muestra **los dos %** (sobre 2026 corregido y sobre 2026 real) y las **dos bases en unidades**. La lista dice «Aprobado vN». Una base retirada (por ejemplo, pedirla desde la consola) responde `400 base_retirada`; eso lo cubre vitest, no lo pruebes desde la consola.
7. ✍️ **Reaprobar en un clic** (solo con autorización de Javier, en un GM con Niño material y versión antigua). «Reaprobar» precarga el equivalente con **dos decimales** y su `confirm` dice cuántas filas suben, cuántas bajan y cuántas decididas quedarán con «propuesta cambió». Tras aprobar y **recalcular**, **el total de 2027 del GM es el mismo (con una diferencia de pocas unidades) y sus líneas se redistribuyen hacia las de invierno**, como dijo el `confirm`. Anota el total antes y después.
8. **Proyección con el método nuevo.** Una proyección en trabajo de método anterior aparece «desactualizada: método nuevo» y **no se puede cerrar ni forzando**. Tras ✍️ recalcular: una línea de invierno con Niño muestra «+x % sobre 2026 corregido · +y % sobre 2026 real»; una de verano con Niño puede bajar sobre real; **una línea sin Niño queda con la misma cifra que antes**; ninguna decisión se pierde. La **Matriz** muestra «Crec. sobre 2026 corregido» (= el % aprobado del GM, si no hay filas fijadas a mano) y «Crec. sobre 2026 real», también en el Excel.
9. **Bloqueos de cierre.** Cowork **no pulsa Cerrar**: observa que «Cerrar proyección» queda **deshabilitado** y que la cabecera da el motivo. Con un factor de 2026 sin confirmar: «El factor de invierno 2026 (0.70) es parcial y nadie lo confirmó con los datos de hoy…» (`factor_sin_confirmar`); confirmarlo (✍️ Javier) lo resuelve. Si Javier cambia el factor de invierno: la proyección queda «desactualizada: factores», «Cerrar de todos modos» **no lo salta**, y recalcular lo resuelve. Sin factor de verano: `factor_faltante`. Con un GM de Niño material con versión antigua: «reaprobar» en el modal de cierre, un clic por GM. (El `409` con `?forzar=1` y `factor_desfasado`, que exige publicar un mes, los cubre vitest.)
10. ✍️ **2027 marcado como Niño** (opcional; si Javier prefiere no tocar periodos, lo cubre vitest). Marcar un periodo atípico en 2027 y quitarlo enseguida: mientras esté marcado, la pantalla de GM bloquea «Aprobar» con el mensaje «2027 está marcado como año del Niño…» y la proyección no se puede cerrar; calcular sigue permitido. Quitar la marca lo resuelve.
11. ✍️ **Cerrar con método 4 para validar M8** (lo hace **Javier**, no Cowork). Con la `0.13.x` o con la `0.14.0` antes de recalcular, cerrar una proyección de método 4 sirve a M8: en `/compras` y `/compras/flujo` aparece el aviso `cerrada_metodo_anterior` («los meses de 2027 de las líneas con Niño no están corregidos»), que **no bloquea**, y el flujo da las mismas cifras que antes de la `0.14.0`. Cuando Javier cierre después una de método 5, la anterior queda **archivada sola** y el aviso desaparece. Cowork solo anota qué ve en M8.
12. **Rendimiento.** La pantalla «Crecimiento por género × mundo» abre en **menos de 3 s en frío** (`venta_genero_mundo` se midió en 1.6 s). Anota el tiempo, el tamaño de la respuesta de `GET /api/curvas/genero-mundo` y los errores de consola.

Además, en cada paso de K: la versión del pie del menú es **0.14.0 · M6** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** el invierno corregido de un GM que conoce se parece a lo que él esperaría para un año sin Niño, y decide el factor de verano con el diagnóstico; Cowork solo recoge lo que dicte. **Cowork no escribe datos fuera de los pasos ✍️, no cierra proyecciones y no usa el usuario admin.**

## L. Propuesta con IA (hito de `0.15.0 · M7`, ficha `docs/modulos/07e-propuesta-con-ia.md`, §6.3 y §12)

Contexto: desde la `0.15.0` la proyección tiene una pestaña **«Propuesta IA»** (entre Crecimientos y Por línea). Un motor de IA propone, por género × mundo (GM), cuánto vendería cada fila libre de 2027 sin conocer la meta (el «natural») y cómo se reparte la meta del GM entre ellas, con su motivo. **La IA no decide nada:** es una segunda cifra por fila y «Aceptar IA» es una decisión manual, una fila a la vez. Se despliega **apagada** y solo se enciende si una evaluación (backtest) la da por ganadora. La Matriz muestra por GM «Meta 2027» y «Desvío frente a la meta». Los usuarios de prueba son un planner y un comprador; **la administración del Motor de IA es solo del admin y la recorre Javier, no Cowork** (regla 1). Generar y evaluar **cuestan dinero**: Cowork no los pulsa sin la autorización de Javier en ese paso.

La sección tiene dos partes. **L1** se recorre ya, con la IA apagada. **L2 a L4** solo después de que Javier haya hecho las acciones de abajo y encendido la IA; si Javier decide no encenderla (la evaluación no ganó), el hito termina en L3 y es un resultado válido.

### L1. Con la IA apagada (Cowork puede recorrerlo)

**Prerrequisito de Javier:** la `0.15.0` desplegada y, en Railway, **sin** `OPENAI_API_KEY` o con `IA_DESACTIVADA=1`. La proyección en trabajo debe ser de método 5 (si sigue en método 3, Javier la recalcula antes; conserva las decisiones).

1. **Pestaña sin clave.** Con el planner, la pestaña «Propuesta IA» abre sin error y dice el motivo por el que no hay cifras («falta la clave en el servidor» o «sin proveedor configurado»; con `IA_DESACTIVADA=1`, que está desactivada). **No hay ninguna cifra de IA** y no se puede generar. Si faltan prerrequisitos (proyección de método anterior, factor del Niño sin confirmar, crecimientos sin aprobar), la pestaña los lista.
2. **Todo lo demás funciona igual que en `0.14.0`.** Por línea carga (sin cifras de IA y sin errores), la Matriz, la Mensual y los Factores del Niño abren, y «Cerrar proyección» se habilita o se bloquea por los mismos motivos de siempre; **no pulses cerrar**. Si la IA falla o está apagada, ninguna otra pestaña se rompe.
3. **Matriz: «Meta 2027» y «Desvío frente a la meta».** Cada GM muestra su meta en unidades, el desvío de lo decidido frente a ella (en unidades y en %) y su fuente. **Comprobar a mano un GM** con la fórmula de §5.1 de la ficha: la meta es la suma de lo que el método propondría para todas sus filas siguiendo al GM. Javier dicta la cifra esperada; Cowork anota qué ve. Una fila decidida a mano mueve el desvío; cerrar no lo exige.
4. **Excel de la Matriz.** Descargarlo: abre sin error y trae la meta y el desvío por GM.
5. **Roles.** Con el **comprador**: no ve la pestaña «Propuesta IA» ni «Motor de IA» en el menú; abrir a mano `/administracion/ia` redirige a Inicio; abrir en el navegador `/api/proyeccion/proyecciones/<id>/ia`, `/api/ia/uso` y `/api/ia/configuracion` responde 403. Con el **planner**: no ve Administración y esas dos últimas rutas también responden 403. No envíes POST desde la consola.
6. **Nada sale del navegador hacia la IA.** En la pestaña de red del navegador, ninguna petición va a un dominio de OpenAI ni lleva una clave: el navegador solo habla con la propia aplicación.
7. **Rendimiento.** La pestaña «Propuesta IA» y Por línea abren en **menos de 3 s**; anota el tiempo y los errores de consola.

### L2. Acciones de Javier fuera del código (antes de encender)

Las hace **Javier**, con TIC; Cowork no participa y la clave **nunca** pasa por el chat ni por una captura.
1. Clave de OpenAI **dedicada a Vector2** (proyecto propio de la cuenta, si se puede).
2. En Railway: `OPENAI_API_KEY` como variable secreta (escrita directamente en el panel), `IA_PROVEEDOR=openai` e `IA_MODELO` con los modelos candidatos separados por comas. Los pasos están en el CHANGELOG de `0.15.0`.
3. **Límite de gasto mensual duro** en la cuenta, por encima del tope de la app (por defecto US$ 60), y saber si **corta las peticiones o solo avisa**; conocer las cuotas de uso.
4. **Retención de datos** de la organización (y *zero data retention* si aplica), acordada con TIC antes de encender.
5. Con TIC o con `backend`, confirmar en la **documentación de OpenAI** lo que falta (ficha §11.2: modelos con salida estructurada estricta, parámetros por modelo, precios, límites, caché de prompt, cobro del razonamiento).
6. Proyección **recalculada con el método 5**, factores del Niño confirmados y crecimientos de 2027 aprobados (incluido el Resto, sin «reaprobar» pendiente).

### L3. Administración y evaluación (lo hace Javier, con el usuario admin)

1. ✍️ **Configuración v1.** En Administración → Motor de IA: proveedor `openai` en solo lectura, uno de los modelos de `IA_MODELO`, prompt `v1`, **sin capacidades**, precios vigentes copiados de la página de OpenAI, topes por defecto y **al menos un término privado: el nombre de la empresa**. Un modelo fuera de `IA_MODELO` se rechaza. Intentar encender la capacidad **sin evaluación** se rechaza con el motivo; intentar encenderla **sin término privado** se rechaza con «Antes de encender la IA, agrega…».
2. ✍️ **Evaluación (backtest).** «Nueva evaluación» con ese modelo y `v1`; revisar la **estimación de costo** con los precios cargados y confirmar solo si Javier la acepta. Ver «preparando…», el progreso y el informe: error del método, de la regla de tendencia y de la IA, rival, mejora, intervalo, GM ganados, resultado por género, natural, estabilidad, cobertura, veredicto, costo real frente al estimado e intento n.º. Repetir con otros modelos candidatos si Javier quiere comparar; se queda el más barato que gane.
3. **Si no gana:** la IA queda apagada, el informe se guarda y **el hito termina aquí** (criterio cumplido: «no se enciende sin ganar»). **Si gana:** ✍️ guardar la versión 2 con esa evaluación y la capacidad `distribucion_y1`.
4. **Verificación de privacidad.** En Administración → Uso, abrir «Ver entrada» de una llamada de la evaluación: **los nombres de marca y de tienda aparecen como alias, no hay ningún año real ni el nombre de la empresa**. Anotar lo que se vea; cualquier nombre real de marca, tienda o empresa es **bloqueante**.

### L4. Con la IA encendida (planner, cada ✍️ con autorización de Javier en ese paso)

1. ✍️ **Generar.** «Generar propuesta IA» → estimación de costo → confirmar. Ver el avance por pasos (y «esperando al proveedor» si hay límite). Al terminar, la tabla de GM con meta, esfuerzo, filas forzadas y «2026 sin decidir». En Uso, la corrida con tokens (entrada, entrada en caché, salida), costo, proveedor, modelo, prompt y huellas.
2. **Cuadre y lectura.** En un GM de HOMBRE con una fila decidida, comprobar con §5.1 que `Σ fijas + Σ IA con meta = Meta_GM`. Leer cinco razones (natural y reparto): ¿citan una cifra, tienen sentido y muestran los **nombres reales**, no alias? Un alias visible en pantalla es un hallazgo.
3. ✍️ **Aceptar IA.** En Por línea, con «Ver IA», aceptar la cifra de una fila de 2027: queda decidida con el badge «IA» y sus meses salen de la curva. Las demás libres del GM no cambian la cifra que aceptaste.
4. ✍️ **Fijar a mano y absorción.** Fijar otra fila del GM bastante por encima de su cifra IA: las libres se reajustan, «Absorbido» lo muestra, el GM pasa a «meta movida» desde el 5 % y las filas avisan desde el 10 %. Con la pantalla abierta en otra pestaña sin refrescar, intentar «Aceptar IA» en una libre da «la cifra IA cambió»; aceptar la nueva.
5. ✍️ **2026 primero.** Decidir el 2026 de una fila libre del GM y ver cómo cambia la meta; «Volver a la propuesta» en la fila aceptada quita el badge.
6. **Desactualización.** Tras aprobar una curva o publicar un mes y recalcular, los GM afectados quedan «desactualizada: la historia cambió» y «Aceptar IA» se deshabilita; «Regenerar» ese GM lo deja al día. Recalcular sin cambiar nada deja todo «al día» y la siguiente corrida **reusa sin llamar** al proveedor.
7. **Matriz.** El desvío frente a la meta refleja lo aceptado y lo fijado a mano; el Excel coincide.
8. **Cerrar y M8.** Cerrar (o dejarlo descrito) exige decidir las filas libres como siempre y **no pide nada de la IA**; la cerrada no cambia al regenerar; M8 da las mismas cifras. **Cowork no pulsa Cerrar.**

Además, en cada paso de L: la versión del pie del menú es **0.15.0 · M7** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** las razones de la IA y su reparto le sirven para decidir más rápido y mejor que con el reparto parejo; Cowork solo recoge lo que dicte. **Cowork no usa el usuario admin, no genera ni evalúa sin autorización, no cierra proyecciones y no escribe datos fuera de los pasos ✍️.**

## N. Aprobación en bloque (hito de `0.15.0 · M7 c`, ficha `docs/modulos/07g-aprobacion-en-bloque.md`, §6.2)

Contexto: desde la `0.15.0 · M7 c` la proyección tiene una pestaña **«Aprobación»** (entre «Por línea» y «Matriz»). Sirve para decidir de una vez muchas de las filas que bloquean el cierre: **2026 con la propuesta del método** y **2027 con la IA** (o con el método, en los géneros × mundos sin IA). Es una decisión de una persona que filtra, elige y confirma viendo el efecto por género × mundo (GM). **Lo decidido a mano no lo toca nunca un lote**, y todo lote se puede deshacer. Esta sección la recorre **Javier** (o Cowork con su autorización en cada ✍️), porque todos los pasos de aprobar escriben decisiones en la proyección real.

**Prerrequisitos de Javier (todos, antes de empezar).**
1. Proyección en trabajo **recalculada con el método 5** (si sigue en método 3, la pestaña lo dice y no deja aprobar). Recalcular conserva las decisiones.
2. **Los cuatro factores del Niño confirmados** (pestaña «Factores del Niño»).
3. **Crecimientos de 2027 aprobados** para HOMBRE, MUJER y el Resto, sin «reaprobar» pendiente (pestaña «Crecimientos»).
4. **IA apagada** (sin `OPENAI_API_KEY` o con `IA_DESACTIVADA=1`). Con la IA apagada, 2027 se aprueba solo con el método y las filas salen rotuladas «Método · GM sin IA». Aprobar 2027 con cifras de IA queda para cuando Javier la encienda (sección L4).
5. Sin proyección desactualizada: ningún aviso de «desactualizada» en la cabecera de la proyección.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

1. **La pestaña abre y dice lo que falta.** Con el planner, «Aprobación» abre sin error. La cabecera dice cuántas filas faltan para cerrar en 2026 y en 2027 (y cuántas son «para revisión»). Hay dos pestañas de año, «2026 · Método» y «2027 · IA», y empieza por 2026. Sin ningún bloqueo, hay casillas. Si hay un bloqueo (método anterior, desactualizada, Niño, crecimientos), aparece un aviso con el motivo y el enlace para resolverlo, y **no hay casillas**. Anotar los tiempos de carga (menos de 3 s).
2. **Elegir 2026 con método.** En «2026 · Método», cada fila muestra su cifra del método y la columna «Se aprueba con» dice «Método» con la cifra. Filtrar un género y un mundo (por ejemplo, uno pequeño) y usar «Seleccionar las N visibles». La barra de selección dice cuántas filas, cuántas unidades y en cuántos GM. Las filas con avisos fuertes quedan fuera por defecto, y las excluidas tienen la casilla deshabilitada con su motivo.
3. **Simular y ver el resumen por GM.** Pulsar «Revisar y aprobar». El modal **simula sin escribir** y muestra, por GM, el total antes y después, el crecimiento implícito y el desvío frente a la meta (en ámbar si pasa de ±1 %), las 10 filas con más unidades y las 10 con mayor brecha, y las filas que no se aprobarían con su motivo. En 2026 puede avisar «este lote dejará N GM con crecimientos que reaprobar»: anotarlo. Con más de 100 filas, o algún GM fuera de ±1 %, aparece la casilla obligatoria **«Revisé el resumen por GM»** y el botón de aprobar no se habilita hasta marcarla. Cerrar el modal sin aprobar no cambia nada (comprobar en Por línea).
4. ✍️ **Confirmar.** Marcar la casilla si la pide, escribir una nota corta y pulsar «Aprobar N filas». Con más de 300 filas se ve «tanda 1 de 2» y ninguna tanda parte un GM. Al terminar, dice «N aprobadas · M no aprobadas (ver)». Comprobar en **Por línea** una fila aprobada: su decisión muestra el badge **«En bloque · Método»** (al pasar el cursor, «Aprobada en bloque (Método)» con la fecha y quién), y los meses salen de la curva como al aceptar una fila a mano. En la cabecera, el conteo de «faltan para cerrar» bajó en las filas aprobadas.
5. ✍️ **Deshacer.** Pulsar «Deshacer esta aprobación» (revierte todas las tandas de esa confirmación) o, desde el **historial de lotes**, revertir un lote entero o solo algunas filas, siempre con simulación previa. Las filas vuelven a «sin decidir» y el badge desaparece. **Antes de deshacer**, cambiar a mano en Por línea una de las filas aprobadas (✍️, otro valor): al deshacer, esa fila queda «cambiada después» y **no se toca**. Una reversión no se puede revertir. Deshacer sigue permitido aunque la proyección haya quedado desactualizada, siempre que esté en trabajo.
6. **Reaprobar tras recalcular.** Volver a aprobar un lote pequeño de 2026 (✍️, pasos 2 a 4). Después, Javier publica un mes (o cambia algo que desactive la proyección) y **recalcula**: mientras esté desactualizada, **Aprobar y Reaprobar están bloqueados** con el motivo (comprobarlo). Tras recalcular, la cabecera dice «N filas aprobadas en bloque cambiaron de propuesta tras el último recálculo». ✍️ Pulsar «Reaprobar 2026»: el modal muestra «aprobada → hoy» por fila, y al confirmar solo cambian las filas aprobadas en bloque que nadie tocó; **la fila que se cambió a mano en el paso 5 no aparece ni se modifica**. Anotar si la simulación de 2026 avisa de crecimientos que reaprobar y, de ser así, resolverlos en Crecimientos antes de seguir con 2027.
7. **Revisar el badge «Aprobada en bloque».** En Por línea, en el detalle de una fila aprobada en bloque y en una reaprobada: el badge dice «En bloque · Método» y el detalle dice «Aprobada en bloque» o «Reaprobada en bloque», con fecha y usuario, y «ver lote» abre el historial. En 2027, con la IA apagada, las filas dicen **«Método · GM sin IA»** y la confirmación avisa «N filas con método en GM sin IA».
8. **Historial.** En «Aprobación», el historial lista cada lote con fecha, quién, tipo (aprobar, reaprobar o revertir), año, filas pedidas, aplicadas y rechazadas, si se marcó la revisión, la nota y su estado (vigente, revertido en parte, revertido). «Ver» abre el detalle por fila.
9. **Cerrar (Javier, no Cowork).** Con todo lo aprobado y las filas excluidas decididas en Por línea (las de confianza baja y las libres sin cifra de IA salen con su motivo), más las tiendas nuevas decididas, «Cerrar proyección» ya no pide filas sin decidir. ✍️ Cerrar una proyección es definitivo y archiva la anterior: solo si Javier lo decide. **Comprobar M8** con las cifras de la cerrada. El modal de Cerrar trae el enlace «Ir a Aprobación» mientras falten filas.
10. **Roles y rendimiento.** Con el **comprador**: no ve la pestaña; abrir en el navegador `/api/proyeccion/proyecciones/<id>/aprobacion` responde 403. Con el planner, un lote de unas 300 filas se simula y se aprueba en pocos segundos; anotar el tiempo de la simulación y de cada tanda, y los errores de consola. No enviar POST desde la consola.

Además, en cada paso de N: la versión del pie del menú es **0.15.0 · M7 c** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** el resumen por GM le basta para decidir con confianza un lote grande, y aprobar así le ahorra tiempo frente a decidir fila por fila; Cowork solo recoge lo que dicte. **Cowork no aprueba, reaprueba, deshace ni cierra sin autorización en ese paso, y no usa el usuario admin.**

## O. Agrupadores de compras (hito de `0.16.0 · M8 b`, ficha `docs/modulos/08b-agrupadores-de-compras.md`, §6 y §11.4)

Contexto: desde la `0.16.0 · M8 b` el menú Compras tiene **Viajes y embarques** (`/compras/agrupadores`) y las compras muestran su viaje y sus embarques. El **viaje** es lo comercial (dónde y cuándo se compró y viaje activo de cada usuario), el **embarque** es lo logístico (sale, llega, puerto) y el **paquete** subdivide un embarque; **la fecha de llegada vive en el embarque** y mover la llegada mueve las entregas. El comprador escribe todo esto, salvo cerrar, reabrir y cancelar (admin y planner). El importador normal de compras también es del comprador (compras en borrador); la carga inicial no. Esta sección la recorre **Javier** (o Cowork con su autorización en cada ✍️), porque casi todos los pasos escriben en las compras reales.

**Prerrequisitos de Javier.**
1. Algunas **compras confirmadas** (de la carga inicial o a mano) para que «Sin agrupador» tenga qué asignar.
2. Un usuario **comprador** de prueba (y otro planner si se quiere probar cerrar sin el admin).
3. Para el importador de agrupadores, la lista de **viajes y embarques abiertos** (se descarga la plantilla en la pestaña Importar).
4. Una proyección cerrada con método 4 o posterior (para que Flujo mensual muestre las entregas).

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

*Compras con viaje y embarque (con el comprador salvo que se diga otro rol).*
1. **Barra de viaje activo.** En `/compras/registro` la barra ofrece «Todos los viajes», «Sin viaje» (así, a secas, desde la `0.41.0 · Proformas`) y los viajes (los cerrados al final, marcados «(cerrado)»). Al elegir uno, la lista muestra solo sus compras; recargar la página conserva la elección; «Todos» devuelve todo. Huecos y Flujo mensual **no** cambian con el viaje activo.
2. **Columnas y filtro.** La lista tiene columnas de **Viaje** y **Embarque** y un filtro por embarque.
3. **Detalle.** Se lee «Viaje: 261101 · Proveedor Norte» con **Cambiar** (o «Asignar a viaje…» si no tiene) y, por cada entrega, chips `Embarque … · P … · N u` y «N u sin embarque».
4. ✍️ **Cambiar viaje.** El diálogo lista los viajes; uno cerrado avisa «está cerrado: igual se registra» y se guarda; el historial de la compra lo registra con el autor.
5. ✍️ **Importar como admin o planner.** La casilla «Carga inicial de compras ya hechas» aparece marcada; sin tocarla, las compras entran confirmadas. Desmarcarla da el importador normal (borrador).
6. ✍️ **Importar como comprador.** No hay casilla; el aviso dice que las compras nuevas entran en borrador a su nombre y que no cuentan en el flujo hasta confirmarse. No enviar `carga_inicial` desde la consola (daría `403`).
7. **Mapeo de columnas.** El paso de mapeo reconoce `VIAJE`, `EMBARQUE` y `PAQUETE` (códigos de agrupadores que ya existen; el importador no los crea).
8. ✍️ **Reporte.** El reporte previo y el final dicen qué hizo cada fila con su agrupador (se asignó, quedó igual o se omitió y por qué). Reimportar el mismo archivo no duplica nada.
9. **390 px.** Todo lo anterior se ve bien en un celular o a 390 px de ancho (tarjetas en lugar de tablas, diálogos sin cortarse) y sin errores en la consola.

*El comprador sobre una compra que ya existe (decisión 109).* Con el usuario comprador y un archivo cuya referencia ya existe:
10. ✍️ Sobre un **borrador propio**, las líneas nuevas se agregan a esa compra.
11. ✍️ Sobre el **borrador de otra persona**, esas filas se omiten con el aviso «ya está confirmada o es de otra persona» y no cambia nada.
12. ✍️ Sobre una compra **confirmada** (propia o ajena), igual: se omiten, y la compra y el flujo no cambian. Con admin o planner, esas mismas filas sí se agregan (el aviso de confirmación lo dice).
13. ✍️ El comprador puede ingresar una marca, un género × mundo y un proveedor que no son «suyos», y varios proveedores nuevos en el mismo archivo, sin que nada se lo impida.

*Viajes y embarques.*
14. ✍️ **Como comprador**, crear un viaje (el código `aamm##` se propone y se puede editar; el nombre es libre), un embarque de importación con puerto y fecha de salida y llegada, dos paquetes y un embarque **local** sin viaje. Un local con viaje se rechaza; una salida posterior a la llegada también.
15. ✍️ **Asignar** compras desde «Sin agrupador» a un embarque y a un paquete (con unidades editables y vista previa); el resumen dice cuántas entregas se mueven y a qué mes. Mover a otro paquete y quitar del embarque.
16. ✍️ **Cambiar la fecha de llegada** del embarque: la vista previa dice cuántas líneas y compras se mueven de qué mes a qué mes; al guardar, en **Flujo mensual** las entregas aparecen en el mes nuevo. Devolverla recupera el mes anterior. Un lote al barrer que cruza de temporada lo avisa. Cambiar solo la **salida** no mueve nada.
17. **Historial** del embarque: quién, cuándo, motivo y qué cambió.
18. **Cerrar y cancelar.** Como comprador, cerrar, reabrir y cancelar un viaje, embarque o paquete dan `403` (o el botón no aparece). ✍️ Como **admin**, cerrar el viaje: el comprador sigue pudiendo añadirle y quitarle compras y ve el aviso «está cerrado: igual se registra»; el viaje cerrado deja de ser el activo por defecto; el comprador no puede reabrirlo.
19. ✍️ **Importador de agrupadores, como comprador** (pestaña Importar): descargar la plantilla, cargar todos los viajes y embarques abiertos reales (más de 15) con sus paquetes, puerto y responsables (comprador o admin), revisar el reporte (nuevas con el código que tendrán o «se numera al aplicar», omitidas con motivo), aplicar y reimportar sin duplicar. Un responsable planner se rechaza.
20. **Responsables.** El responsable efectivo se hereda (paquete, embarque, viaje); «Mis embarques» es solo un filtro (el comprador abre con él si es responsable de alguno). Un embarque sin responsable efectivo aparece como faltante.
21. **Excel.** El Excel de embarques y de viajes se descarga y abre (hojas `EMBARQUES`, `PAQUETES` y `ASIGNACIONES`).

Además, en cada paso de O: la versión del pie del menú es **0.16.0 · M8 b** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** la barra de viaje activo y los códigos `aamm##` le sirven para trabajar sus viajes, mover la llegada de un embarque refleja bien el flujo, y el comprador puede cargar sus compras sin pedirle nada. **Cowork no cierra, cancela, aplica importaciones ni mueve fechas sin autorización en ese paso, y no usa el usuario admin** (los pasos que lo requieren los hace Javier).

## P. «Ver por tienda» en Crecimientos (hito de `0.16.1 · M7 d`, ficha `docs/modulos/07f-venta-por-tienda-en-crecimientos.md`, §9)

Contexto: desde la `0.16.1 · M7 d`, en la pestaña **Crecimientos**, cada fila de género × mundo (GM) y la del Resto tienen el botón **«Ver por tienda»**, bajo el nombre del GM. Abre una tarjeta con la venta por tienda y año (unidades y soles netos de IGV), con las tiendas de la base de 2027 aparte de las que quedan fuera, y un subtotal que debe ser igual a la «Base 2026 (u) real» de la tabla de arriba. Es solo lectura: no escribe nada, así que **ningún paso es ✍️** y Cowork puede recorrerla entera. Solo la ven admin y planner (el comprador no ve Planificación).

**Prerrequisitos de Javier.**
1. Una proyección **calculada con el método 5** (si es del método anterior, la tarjeta lo dice y no muestra la base).
2. Ventas publicadas de 2023 en adelante (45 meses ya cargados).
3. Un usuario planner y otro comprador de prueba.

**Pasos** (todos de solo lectura; Cowork anota tiempos y errores de consola).

1. **El botón.** En Crecimientos hay «Ver por tienda» en cada GM y en el Resto, **no** en el Total. Se ve sin desplazarse a la derecha, bajo el nombre del GM. Pulsarlo en MUJER · URBANO abre, debajo de la tabla, la tarjeta «Venta por tienda · MUJER · URBANO», con un selector para cambiar de GM o pasar al Resto y el botón «Cerrar». Anotar cuánto tarda en cargar (MUJER · URBANO debería estar bajo 1 s; el Resto puede tardar 1 a 2 s).
2. **La cabecera.** Dice «Base 2027 = N u» y cuántas tiendas tiene la base (las abiertas todo 2026), y que la base es «2026 vigente = real ene–sep + proyectado oct–dic». Si la base corregida del Niño difiere, la cabecera la cita aparte.
3. **El cuadre (el punto clave).** El subtotal «Base 2027 · mismas tiendas de 2027 (N)» tiene en la columna «2026 cierre vigente» un número **igual** a la «Base 2026 (u) real» de esa fila en la tabla de arriba. **Comprobar en dos GM y en el Resto.** Si alguno no cuadra, es bloqueante: anotar el GM, ambas cifras y la captura.
4. **Tiendas de la base y de fuera.** Las tiendas de la base salen primero; después el subtotal; después, aparte, «Fuera de la base» con las que cierran en 2027, las que abrieron en 2026 y las ya cerradas, cada una con su motivo (el texto también sale al pasar el cursor por el badge). **El CD no aparece en ningún sitio.** Una tienda de la base sin venta en el GM sale en ceros.
5. **Unidades, soles y variaciones.** Cada periodo muestra «N u» y «S/ N», netos de IGV. Hay cuatro columnas «Var.» (2024 frente a 2023, 2025 frente a 2024, 2026 ene–sep frente a 2025 ene–sep y cierre vigente frente a 2025). Una variación que no se puede dar dice «nueva», «parcial», «incompleto» o «—», con el motivo al pasar el cursor, y la leyenda de motivos está visible bajo la tabla. Los miles llevan coma (15,600) y septiembre se escribe «set».
6. **Comparable y meses faltantes.** Si el subtotal incluye una tienda con año parcial (por ejemplo, una que abrió a fines de 2025), la variación trae una segunda línea «comparable +X %» con el título «sin T…». Si algún mes no está publicado, la cabecera de ese periodo dice «faltan: mar 2024» (o el que sea) y sus variaciones salen «incompleto».
7. **«Sin atribuir a tienda» y método anterior.** Si aparece la fila «Sin atribuir a tienda» dentro de la base, el subtotal sigue cuadrando contra la tabla de arriba y se ve el aviso que lo explica. Con una proyección de método anterior (si hay una a mano), la cabecera dice «Recalcula la proyección para ver la base 2027» y no hay columna de vigente.
8. **La dirección web.** Al abrir una tarjeta, la URL trae `?por_tienda=…`. Recargar la página (F5) la deja abierta en el mismo GM. Cambiar de pestaña (por ejemplo, a Matriz) la cierra y borra el parámetro. Cambiar de GM con el selector actualiza la tarjeta.
9. **Excel (abrirlo a mano).** «Descargar Excel» baja `proyeccion-2026-2027-por-tienda.xlsx`. Abrirlo: la hoja `POR_TIENDA` repite las filas con una columna por cifra (u, S/ y %) y legible, y la hoja `FILTROS` dice proyección, conjunto, corte y fecha. Las cifras son las de la pantalla.
10. **Celular a 390 px.** El botón «Ver por tienda» se ve sin desplazarse, la tarjeta se abre y la tabla se desplaza hacia el lado sin cortar la primera columna. Sin errores en la consola.

*Roles.* Con el **comprador**: no ve la pestaña; abrir en el navegador `/api/proyeccion/proyecciones/<id>/crecimientos/por-tienda?gm=resto` responde 403. No enviar nada desde la consola. En una proyección cerrada o archivada la tarjeta se ve igual.

Además, en cada paso de P: la versión del pie del menú es **0.16.1 · M7 d** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** la tarjeta responde a «¿qué tiendas hay detrás de la base y son las mismas?»; el reparto por tienda del cierre vigente (rotulado «estimado») le parece razonable; y si quiere soles estimados del cierre, ver el Resto o abrir Planificación al comprador, lo dice (son decisiones suyas, no defectos). **No hay nada que Cowork deba evitar salvo el usuario admin.** No verificado antes de este hito: el cuadre con las cifras reales de Vector2, la descarga real del Excel y la vista de escritorio.

## Q. Fechas logísticas, línea de tiempo y OC (hito de `0.17.0 · M8 b`, ficha `docs/modulos/08b-fechas-logisticas.md`, §6 y §13.4)

Contexto: desde la `0.17.0 · M8 b`, cada compra muestra su **línea de tiempo de seis hitos** (Orden de compra, Zarpe, Arribo, Ingreso CD, Inicio operativo e Ingreso al stock), las fechas de un embarque se editan y **reprogramar exige causa y motivo**, el número de la **OC** se completa después del código `C-000001` con el que nace la compra, y lo al barrer se programa en tandas con fechas de ingreso distintas. **El mes del flujo lo manda el Ingreso al stock**; si no se fija, es el día del Ingreso CD, así que nada cambia de mes por sí solo. Esta sección la recorre **Javier** (o Cowork con su autorización en cada ✍️): casi todo escribe en compras y embarques reales, y las fechas mueven el Flujo mensual. Los tres roles hacen todo lo de abajo (decisiones 92 y 121); cerrar, reabrir y cancelar siguen siendo de admin y planner.

**Prerrequisitos de Javier.**
1. Algunas **compras confirmadas** y un viaje con al menos un embarque (los de la sección O sirven; si no, el primer paso crea uno).
2. Una compra con un **lote al barrer** repartido en un embarque, y el vector de la temporada aprobado en M12 para el mes de destino (sin vector, la pantalla responde `reparto_sin_vector` y es lo esperado).
3. Una proyección cerrada con método 4 o posterior (para que Flujo mensual muestre las entregas).
4. Un usuario **comprador** de prueba y, si se quiere ver los dos lados, un planner.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

*Fechas de un embarque* (en `/compras/agrupadores`, pestaña Embarques).
1. ✍️ **Registrar las fechas.** Crear un embarque de importación con **Ingreso CD** (obligatoria), Zarpe, Arribo, **Inicio operativo con hora** y origen («California»); dejar el **Ingreso al stock** vacío. En el detalle se ve su línea de tiempo y el ingreso al stock dice «igual al Ingreso CD». En un embarque **local** el Arribo no aplica. Un Zarpe posterior al Ingreso CD se rechaza.
2. ✍️ **«Ya ocurrió».** En «Cambiar fechas», marcar hasta qué hito ya ocurrió. Exige la fecha de ese hito y no admite una fecha futura. Los hitos anteriores sin fecha quedan «Ocurrió · sin fecha» (el caso de su reporte: Zarpe y Arribo sin fecha con el Ingreso CD ya ocurrido).
3. ✍️ **Reprogramar con causa y motivo.** Cambiar el Ingreso CD de un embarque que ya lo tenía: la vista previa dice cuántas compras y líneas se mueven de qué mes a qué mes; guardar pide **causa** (pago, producción, naviera, aduana, transporte, cola de conteo, programación, corrección u otro) y **motivo**, y sin ellos no deja. En el **Historial** quedan quién, cuándo, causa y motivo; el embarque muestra el contador de reprogramaciones. **Completar una fecha vacía** o marcar «Ya ocurrió» no pide motivo. Editar solo el nombre del embarque **no borra** el Zarpe.
4. ✍️ **Ingreso al stock en otro mes.** Fijar el Ingreso al stock en un mes distinto del Ingreso CD (pide causa y motivo): en **Flujo mensual** las compras del embarque pasan al mes nuevo. «Igualar al Ingreso CD» las devuelve.

*Línea de tiempo de la compra* (en `/compras/registro`).
5. **Los seis hitos.** El detalle de una compra muestra Orden de compra, Zarpe, Arribo, Ingreso CD, Inicio operativo (con su hora) e Ingreso al stock, cada uno con su fecha y su **estado escrito** (Real ✓, previsto, pendiente, vencido, ocurrió sin fecha, no aplica o Por confirmar), no solo el color. Comparar con el ejemplo de su reporte: Orden de compra 06/07/2026, Zarpe y Arribo «Pendiente», Ingreso CD 02/11/2026, Inicio operativo 05/11/2026 09:22. Una compra repartida en dos embarques muestra **un tramo por embarque**; lo que no tiene embarque es el tramo «Sin embarque».
6. **Próximo hito y vencidos.** La lista de Compras tiene la columna **«Próximo hito»** y el filtro **«Con hitos vencidos»**. Un embarque cuyo Ingreso al stock ya pasó pero con la mercadería ya en el CD (hito «Ingreso CD» o «Inicio operativo» ocurrido) se ve **«Por confirmar»** y **no** sale como atrasado ni como vencido.

*Número de OC.*
7. ✍️ **Registrar y cambiar.** Una compra nueva muestra «Compra C-000201 · OC sin registrar». **«Registrar OC»** guarda el número; **«Cambiar OC»** lo reemplaza y **pide motivo**, y **quitarla también pide motivo**. El Historial de la compra lo muestra con el autor.
8. ✍️ **Repetida.** La misma OC en otra compra del **mismo proveedor** se **bloquea** (la OC ya está en C-…). En otra compra de **otro proveedor** se guarda y **avisa** («también está en C-… de otro proveedor»); el aviso sale al guardar, no mientras se escribe.
9. **Buscar.** El buscador de la lista encuentra la compra por su **OC** y por su código `C-0000…`.
10. ✍️ **Importar con la columna `OC`.** Un archivo de compras con la columna `OC` llena: el mapeo la reconoce (una columna llamada `ORDEN_DE_COMPRA` **no** se reconoce sola: se elige a mano); el reporte dice «OC registrada» o «OC cambiada» por compra; una OC repetida en el mismo proveedor **no se aplica** y lo dice; reimportar el mismo archivo no duplica ninguna compra. Como **comprador**, la OC solo se aplica en compras nuevas o en su propio borrador (sobre una compra ajena o confirmada se omite con un aviso).

*Lo al barrer.*
11. ✍️ **«Programar lo al barrer» en dos tandas.** En el detalle de un embarque con un lote al barrer, el botón **«Programar lo al barrer»** abre la vista previa. Primero, todo junto en un mes; después, en **dos tandas** con unidades y fechas de ingreso distintas (por ejemplo abril y mayo). La vista previa muestra el mes y la **temporada** de cada tanda y **avisa si cambia de temporada** (el lote se reparte de nuevo con el vector del mes nuevo); guardar pide causa y motivo. En **Flujo mensual** el lote aparece repartido en sus meses.
12. ✍️ **Nunca antes de la llegada.** Atrasar el Ingreso CD del embarque después de programar la tanda 1: la vista previa sube el ingreso de la tanda a la llegada y **avisa** que lo ajustó, sin rechazar. «Mover a paquete» permite elegir unidades y también pide motivo cuando cambia el mes.
13. **Ingreso real: «Por confirmar» hasta 08b-2.** Todavía no hay «Recibir embarque»: no se puede confirmar el ingreso real, así que un ingreso pasado con la mercadería ya en el CD queda «Por confirmar». Un embarque **recibido** no ofrece «Cambiar fechas».

*Excel y celular.*
14. **Excel.** Descargar el Excel de Viajes y embarques: trae la hoja **`LINEA_DE_TIEMPO`** (una fila por compra y tramo, con la orden de compra, las fechas y el estado de cada hito, el mes del flujo y las reprogramaciones) y la hoja `ASIGNACIONES` con la columna `OC`.
15. **390 px.** Todo lo anterior (línea de tiempo, diálogos de fechas y de OC, «Programar lo al barrer») se ve bien en un celular o a 390 px de ancho, los marcadores se entienden sin color (el estado está escrito) y no hay errores en la consola.

*Roles.* Con el **comprador**: puede registrar y cambiar fechas y OC y programar lo al barrer; cerrar, reabrir y cancelar un embarque o paquete dan `403` (o el botón no aparece). No enviar nada desde la consola.

Además, en cada paso de Q: la versión del pie del menú es **0.17.0 · M8 b** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** la línea de tiempo de la compra es «el detalle que pedí para la compra a cada proveedor»; las causas de reprogramación le alcanzan; que el ingreso al stock lo fije él (sin cola calculada) le sirve para lo al barrer; y «Por confirmar» le parece mejor que «Vencido» mientras no exista «Recibir embarque». **Cowork no cambia fechas, no registra ni cambia OC, no importa ni programa nada sin autorización en ese paso, y no usa el usuario admin.** No verificado antes de este hito: la carga real de COTV (la planilla agrupada existe y se ensayó con datos sintéticos, no se ha corrido con datos reales), el Excel descargado en un navegador real y la vista de escritorio.

## R. Proveedores y fotos de las líneas (hito de `0.18.0 · M8 c`, ficha `docs/modulos/08c-proveedores-y-fotos-de-compras.md`, §6 y §12.7)

Contexto: desde la `0.18.0 · M8 c` (entrega E1 de 08c), **Proveedores** es un maestro dentro del menú Compras, con ficha completa, contactos e historial; cada línea de una compra puede llevar **hasta tres fotos**, una **descripción** y un **modelo**; y la pantalla **Compras → Fotos** está pensada para el celular, con el contador «N de M líneas con foto». Galería y Directorio **no existen todavía** (E2 y E3) y no aparecen en el menú; Proformas llegó con la `0.41.0 · Proformas` y se recorre en la sección BL. El selector de proveedor «al vuelo» tampoco se monta aún en ninguna pantalla (entra con la captura manual de `0.13.1`): no se prueba aquí.

**Regla de datos reales (decisión 105).** En Vector2 solo entran datos reales. Subir una foto es subir **la foto real de una línea real**, no una imagen de prueba; completar una ficha es escribir lo que de verdad sabe Javier. Un paso que cree un proveedor de prueba o suba una foto de prueba solo se hace con la **autorización expresa de Javier en ese paso**, sabiendo que **el historial de proveedores y el de fotos no se borran**: queda el rastro aunque el proveedor se elimine o la foto se quite.

**Prerrequisitos de Javier.**
1. Proveedores cargados (la carga C1 desde COTV, o los que él ya tenga en Vector2) y, al menos, **una compra con líneas** (de la carga inicial o de la C2). Sin compras, Fotos dice «Todavía no hay compras» y es lo esperado: los pasos de fotos quedan «no ejecutados».
2. Un usuario **comprador** y un **planner** de prueba; el admin solo para los pasos marcados «admin».
3. **Un teléfono Android con Chrome y un iPhone con Safari**, con la sesión abierta, para los pasos T (los que ni Cowork ni Claude Code pueden hacer).

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

*Proveedores* (`/compras/proveedores`).
1. **Lista.** Con buscador y filtros Activos, Inactivos y Todos, país e intercompany. Cada proveedor muestra país y región, puerto habitual, incoterm, moneda, contacto principal, número de compras y estado. Los que no tienen país, puerto o contacto llevan la insignia **«Ficha incompleta»**, que dice qué falta. **Descargar Excel**: la hoja `PROVEEDORES` **no trae ninguna columna de banco ni de cuenta**.
2. ✍️ **Completar la ficha de un proveedor real.** Puerto de embarque e incoterm habituales, moneda, plazos, condiciones de pago y **un contacto principal** (los contactos admiten hasta 20, con uno principal). Con país «Estados Unidos» pide el estado, de una lista; con otro país, es texto. Al guardar, la insignia cambia y el **Historial** del proveedor muestra el cambio con quién, cuándo y qué valía antes.
3. **Nombre repetido.** Intentar crear un proveedor con el nombre exacto de uno existente: dice «Ya existe «…»: [Abrir]» y no crea nada (el aviso no escribe). Con un proveedor **inactivo**, dice que está inactivo y que pida a un admin o planner reactivarlo.
4. ✍️ **Nombre parecido** (solo con autorización de Javier para crear uno de prueba). Un nombre que solo difiere de otro en la razón social (por ejemplo, el mismo nombre con «Ltd.» o «SAC») avisa del parecido y **no bloquea**.
5. ✍️ **Dos pestañas.** Abrir el mismo proveedor en dos pestañas, guardar un cambio en la primera y otro en la segunda: la segunda recibe «Otro usuario guardó cambios: recarga» (`409 proveedor_cambio`) y no pisa nada.
6. **Detalle.** Resumen de compras (cuántas, la última, unidades y costo por moneda) y **«Ver sus compras»**, que abre `/compras/registro` filtrado por ese proveedor.
7. **Roles.** Como **comprador**: crea y edita, pero la casilla **intercompany** sale deshabilitada («la marca el planner») y no aparecen Desactivar ni Eliminar. Como **planner** o **admin**: ✍️ **Desactivar** un proveedor (ya no sale en los listados de activos) y **Reactivar**. **Eliminar** (✍️, solo con autorización de Javier y sobre uno sin compras): se borra y su evento queda con el proveedor en blanco; con compras, **queda desactivado** y la respuesta lo dice.

*Fotos en el detalle de la compra* (`/compras/registro`).
8. ✍️ **Subir una foto real** a una línea que no tenga, con **[Galería]**. La miniatura aparece en la línea; al tocarla se abre el visor con la foto de 800 px. Subir la tercera hace **desaparecer los botones** y se lee «3/3».
9. ✍️ **Descripción y modelo.** Editar los dos campos de una línea y guardar. En el **Historial de la compra** queda «editar_linea» con el valor anterior y el nuevo. Dos pestañas editando la misma línea: la segunda recibe «la línea cambió» (`409 linea_cambio`).
10. **Las fotos no mueven el flujo.** Después de subir o quitar una foto, **Flujo mensual** se ve igual, sin aviso de recálculo y con las mismas cifras; editar la descripción es lo único que deja una marca en el historial de la compra.
11. **Compra cancelada.** Sus líneas salen en solo lectura: el comprador y el planner no ven botones de subir ni de quitar. El **admin** ve la ✕ para quitar una foto equivocada. (Observar; no quitar.)
12. ✍️ **Traer fotos de la versión cancelada** (solo si existe el caso: una compra cancelada y reimportada cuya línea nueva tiene fotos por traer). El botón solo aparece si hay algo que traer y copia hasta completar tres; las de la compra cancelada no cambian.

*Compras → Fotos* (`/compras/fotos`).
13. **La pantalla.** Abre con la **barra de viaje activo** y filtra por ese viaje; cambiar el viaje (o elegir «Todos» o «Sin viaje») cambia la lista. El selector de proveedor dice «N líneas · M sin foto»; el chip **«Solo sin foto»** deja las que faltan; el buscador encuentra por descripción, modelo, marca o compra; el contador **«N de M líneas con foto»** cuadra con lo que hay.
14. **La tarjeta.** Cada línea muestra su compra y proveedor, el género · mundo · línea (o «Lote … al barrer»), marca, unidades, costo, la descripción y el modelo (editables en el lugar), las miniaturas y los botones **[Cámara]** y **[Galería]** de al menos 44 px. La ✕ de una miniatura **pide confirmar** («¿Quitar esta foto? Quedará registrado que la quitaste»): no confirmar sin autorización.
15. **Limpieza (admin).** En el menú «…» de la cabecera, «Limpiar fotos huérfanas» dice cuántos archivos hay sin registro y cuántos de fotos quitadas (de hace más de 24 horas). **No pulsar el botón de borrar** sin autorización (✍️). Comprador y planner no ven la acción.
16. **Puerto habitual.** En `/compras/agrupadores`, un embarque con compras de un proveedor que tenga puerto habitual **sugiere ese puerto**; al importar un embarque con un puerto distinto, el reporte avisa **«Puerto distinto del habitual del proveedor»** (informativo, nunca bloquea).

*En un teléfono real* (pasos T; los hace Javier, no Cowork).
17. **T1 · Android, la cámara (H-3).** Con Chrome, en Fotos, **[Cámara]** abre la cámara **trasera**, la foto se sube y se ve; **[Galería]** deja elegir varias. Hoy el sitio sirve `Permissions-Policy: camera=(self)` por precaución. **Después** de probarlo así, pedir a Claude Code una versión con `camera=()` y repetir: si [Cámara] sigue abriendo la cámara, se vuelve a `camera=()` (decisión 132); si no, se queda en `(self)` y se anota en la ficha.
18. **T2 · iPhone, la cámara y las fotos HEIC.** Con Safari, **[Cámara]** y **[Galería]**; elegir de la galería una foto en formato **HEIC** (la que saca el iPhone por defecto). Anotar qué pasa: se convierte y sube, o dice «Formato no compatible: expórtala como JPEG». Una foto con la ubicación activada no debe quedar con la ubicación en el servidor (Claude Code lo comprueba con `exiftool` sobre una descarga).
19. **T3 · Railway y el tamaño de la subida.** Subir una foto desde el teléfono **a la app desplegada en Railway** funciona. Si da el error **«longitud requerida»** (`411`), Railway no conserva el `content-length` de las subidas *multipart* y **ninguna subida funciona**: es **bloqueante**, avisar a Claude Code (la auditoría de seguridad lo deja como no comprobado).
20. **T4 · La caché de miniaturas.** En el navegador del computador, DevTools → Network: abrir Fotos dos veces seguidas dentro de **cinco minutos**; la segunda vez las miniaturas salen «de la caché» y no se vuelven a bajar (`Cache-Control: private, max-age=300`).

*Celular y roles.*
21. **390 px.** Proveedores (lista, ficha, historial), el detalle de la compra con fotos y Compras → Fotos se ven bien a 390 px: sin controles fuera de pantalla, botones grandes y sin errores en la consola.
22. **Roles.** Con el **comprador**: ve los tres, **sube fotos, edita descripción, modelo y proveedores**, pero no marca intercompany, no desactiva ni elimina proveedores y no limpia huérfanas (la API da `403`). Con el **planner**: desactiva y elimina, pero no limpia huérfanas. Solo el **admin** limpia. Nadie ve datos bancarios.

Además, en cada paso de R: la versión del pie del menú es **0.18.0 · M8 c** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** la ficha del proveedor tiene lo que necesita para comprar (¿le falta algún dato?); no hace falta banco ni cuenta; Fotos le sirve para la feria desde el celular; y decidir **H-4: ¿quitar una foto borra el archivo al instante (hoy) o a las 24 horas, para poder deshacer?** **Cowork no ejecuta los pasos T ni los ✍️ sin el «sí» de Javier en ese paso.**

## S. Aprobación de dirección (hito de `0.19.0 · M14`, ficha `docs/modulos/14-dashboard-aprobacion-direccion.md`, §6.2 y §13)

Contexto: desde la `0.19.0 · M14` hay una pantalla nueva, **Planificación → Aprobación de dirección**, para que dirección revise y apruebe la proyección. Arriba («Para decidir») muestra siempre la proyección entera: un resumen en cinco frases, el paso de 2026 a 2027 (el «puente»), las alertas y la diferencia con lo último aprobado. Abajo («Explorar») se filtra y se compara mes a mes con lo vendido en 2023, 2024, 2025 y 2026. La decisión de dirección (aprobar, aprobar con observaciones o rechazar) **no bloquea nada**: cerrar la proyección, comprar y el Flujo mensual funcionan igual con o sin ella; solo aparece un aviso en Proyección y en Flujo.

**Advertencia antes de empezar: una decisión registrada no se puede borrar ni editar.** Queda en el historial para siempre, con quién y cuándo; si fue un error, se corrige registrando otra decisión encima. Por eso el paso 11 lo hace solo Javier, con el usuario admin, y conviene recorrer antes todos los demás.

**Prerrequisitos de Javier.**
1. Una proyección **cerrada** (la que usa Compras) calculada con el método vigente. Si hay además una **en trabajo**, sirve para ver los avisos del paso 4.
2. El usuario **admin** (solo para el paso 10), un **planner** y un **comprador** de prueba.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

*Para decidir.*
1. **Abrir la pantalla.** Planificación → «Aprobación de dirección». Abre la proyección cerrada que usa Compras y lo dice en la cabecera: «cerrada el … por …», «la que usa Compras» y el estado de dirección en palabras («Sin aprobación de dirección», «Aprobada por …», etc.). «Comparar con» trae por defecto la última proyección aprobada (o «Sin comparar» si nunca se aprobó ninguna). Anotar cuánto tarda en cargar.
2. **Resumen.** Se leen cinco frases sin bajar: qué se compra en 2027 frente al cierre de 2026 y frente a 2025 (el último año normal), de dónde sale el aumento, el riesgo principal, la diferencia con lo último aprobado y quién cerró y cuándo.
3. **Puente de 2026 a 2027.** La tabla parte del cierre de 2026 y llega al total de 2027 paso a paso (lo que sale de la base, base, corrección del Niño, crecimiento declarado, «Fijado a mano», «Otras diferencias con la propuesta», aperturas y cierres). Los pasos suman exacto. Cada línea tiene una ayuda al pasar el ratón. Debajo, la misma tabla por género × mundo. **Comparar** el 2027 y el 2026 cierre con los totales de la Matriz de Proyección de esa misma proyección: deben ser iguales.
4. **Alertas.** Cada alerta dice su nivel con palabras («Importante», «Informativo») y lleva un enlace a donde se resuelve; las informativas van plegadas. Con la proyección **en trabajo** (elegirla en el selector), aparece primero «Bloquearían el cierre», con los mismos textos que daría el botón Cerrar en Proyección; si solo está desactualizada, dice «Se puede cerrar igual».
5. **Frente a lo aprobado.** Si hubo una aprobación anterior, una tabla por género × mundo con lo aprobado, lo actual y la diferencia. Si la proyección es una copia sin cambios de una aprobada, dice «idéntica a lo aprobado».

*Explorar.*
6. **Filtros.** Probar, solos y combinados: varios **géneros** y el atajo **«Resto»**; **mundo** y **línea**; **temporada**; **agrupación de marca**; una **marca**; **tiendas**; y el **bloque** (mismas tiendas, nuevas, cierres). Cada cambio mueve tarjetas, gráfico, tablas y comparativos, y la dirección de la página guarda los filtros (copiarla en otra pestaña abre lo mismo). Anotar cuánto tarda cada cambio de filtro. Bajo los filtros se lee el recorte en texto.
7. **Mes a mes frente a años anteriores.** El gráfico y la tabla mensual muestran 2023, 2024 y 2025 reales, 2026 real hasta el último mes publicado y proyectado después, «2026 sin Niño», 2027 y la proyección comparada. 2023 y 2026 dicen «Niño». Las variaciones de 2027 frente a 2026 y frente a 2025 salen mes a mes.
8. **Tiendas y marcas estimadas.** Elegir una tienda que esté en las mismas tiendas: su 2026 cierre es **el mismo número** que muestra «Ver por tienda» en Crecimientos para su género × mundo, y la pantalla dice «estimado» y con qué participación se repartió. Con una marca elegida, lo proyectado y el cierre dicen «estimado» y los comparativos que lo mezclan con la venta real llevan una advertencia. En el desglose por **Marca**, la fila «Sin participación por marca» (si aparece) hace que el total cuadre con las tarjetas.
9. **El resto de Explorar.** Desglose (elegir una fila la aplica como filtro); crecimientos con declarado, implícito, tendencia y su semáforo en palabras; «Cómo se decidió» (en bloque, IA, tal cual, a mano, quién y cuándo); datos de apoyo con soles reales y estimados (la palabra «estimado» al lado de cada cifra estimada) y meses de cobertura; las 10 filas mayores; y el historial de decisiones.

*Excel.*
10. **Descargar Excel.** Baja `proyeccion-AAAA-AAAA-direccion.xlsx` con 11 hojas (`RESUMEN`, `PUENTE`, `ALERTAS`, `FRENTE_APROBADA`, `MENSUAL`, `DESGLOSE`, `CRECIMIENTOS`, `DECISIONES`, `APOYO`, `APROBACIONES`, `FILTROS`). **Abrirlo en Excel** (no solo en el navegador): las cifras coinciden con la pantalla y la hoja `FILTROS` dice con qué filtros se bajó.

*Decidir (solo Javier, con el usuario admin).*
11. ✍️ **Decidir.** Solo después de recorrer los pasos anteriores y con la proyección que de verdad se quiere aprobar. «Decidir» abre una ventana que recuerda que la decisión es sobre **la proyección entera**, no sobre el recorte filtrado. Elegir **Aprobar**, **Aprobar con observaciones** o **Rechazar**; las dos últimas piden motivo y un comentario de al menos 10 caracteres; hay que marcar «Revisé las alertas y las cifras de toda la proyección». Al confirmar, la cabecera cambia al nuevo estado y el historial gana una fila. **No se puede deshacer.**
12. **Avisos en Proyección y en Flujo mensual** (admin o planner). Con la cerrada **sin** aprobación vigente: aviso ámbar con quién cerró, cuándo, «sin aprobación de dirección vigente» y cuánto difiere de lo último aprobado. Con aprobación vigente: una línea de texto («Dirección: aprobada por …»). Si se rechazó: aviso rojo con el motivo. En los tres casos el Flujo calcula y muestra lo mismo; nada queda bloqueado. Cada aviso enlaza al tablero.
13. **Una cifra que cambia invalida.** (Solo si Javier lo autoriza y sobre una proyección **en trabajo** aprobada, no sobre la cerrada.) ✍️ Cambiar una fila en Proyección y volver: el estado dice «Aprobación invalidada». Si «Decidir» está abierto en otra pestaña mientras alguien cambia una fila, al confirmar dice «La proyección cambió mientras la mirabas» y no registra nada.

*Roles y celular.*
14. **Roles.** Como **planner**: ve la pantalla entera y el historial, pero no el botón «Decidir». Como **comprador**: el menú no tiene «Aprobación de dirección», escribir la dirección a mano lo saca de la página, y en Flujo no ve el aviso de dirección.
15. **Eliminar con aprobaciones.** Una proyección que ya tiene alguna decisión de dirección no se puede eliminar en Proyección: dice que hay que archivarla. (Observar el mensaje si aparece; no eliminar nada.)
16. **390 px.** En un teléfono (o a 390 px): los filtros se abren en una ventana, las tarjetas van de dos en dos, el gráfico se lee, las tablas se desplazan con la primera columna fija y el botón «Decidir» queda abajo, usable. Si es posible, probar en un **teléfono real**.

Además, en cada paso de S: la versión del pie del menú es **0.19.0 · M14** o posterior y no hay errores en la consola del navegador. Si una pantalla dice «Hay otras consultas pesadas del tablero en curso», esperar unos segundos y reintentar, y anotarlo. **Validación de negocio (Javier):** ¿el resumen y el puente bastan para decidir sin bajar a las tablas? ¿Los umbrales de las alertas (desvío de crecimiento 2 puntos, contra la tendencia 5 puntos, decisión masiva 80 %, tienda nueva relevante 5 %) le parecen bien? ¿Los soles estimados al precio medio de los últimos 12 meses le sirven, o prefiere el precio del mismo mes del año anterior? ¿Quiere la segunda entrega de M14 (observaciones por género × mundo con «atendida», varias marcas a la vez y la hoja de Excel por fila)? **Cowork no ejecuta los pasos ✍️ sin el «sí» de Javier en ese paso, y nunca el paso 11.**

## T. Proyección: meses que suman su total (ajuste `0.19.1 · M7 g`, ficha `docs/modulos/07-proyeccion-anual.md`, reglas 23, 37 y 49)

Contexto: hasta la `0.19.0`, recalcular una proyección con tiendas nuevas o cierres ya decididos podía dejar filas de tienda cuyo total anual no era la suma de sus doce meses. Desde la `0.19.1 · M7 g` recalcular ya no lo produce y **«Cerrar» se niega si algún registro no cuadra**, sin opción de forzar. La proyección **cerrada** guardada antes del arreglo sigue descuadrada hasta que Javier decida cómo repararla. Toda la sección es de **solo lectura**: Cowork **no pulsa «Cerrar proyección»** ni recalcula; el mensaje del cierre se ve en el tablero de dirección, que usa las mismas reglas que el botón.

1. **El cierre lo bloquea y lo explica.** En Planificación → Aprobación de dirección, elegir en el selector una proyección **en trabajo** (si Javier indica una que se recalculó antes de la `0.19.1`, mejor esa). En «Bloquearían el cierre», si algún registro no cuadra aparece una causa que empieza «Hay N filas de 2026 (y M de 2027) cuyos meses no suman su total: recalcula la proyección para rehacer el reparto antes de cerrar (no se puede forzar).»; si alguna tiene un total menor que lo vendido, añade que se corrija en Por línea. Comprobar que dice de qué año son las filas, que **no** ofrece «Se puede cerrar igual» para esta causa y anotar los números exactos que muestra. Si no aparece, anotar «sin descuadres» (es lo esperado en una proyección recalculada con la `0.19.1` o posterior).
2. **Los demás mensajes dicen el año.** En la misma lista, si hay filas o tiendas nuevas sin decidir, el mensaje dice de qué año son («Faltan 12 filas por decidir: 8 de 2026 y 4 de 2027 (…)» o, con un solo año, «Faltan 4 filas de 2027 por decidir (…)»). Anotar el texto.
3. **Recalcular lo arregla (Javier, no Cowork).** ✍️ Solo si Javier lo autoriza en ese paso y sobre la proyección **en trabajo**: recalcularla en Proyección y volver al tablero. La causa del paso 1 desaparece de «Bloquearían el cierre».

Además, en cada paso de T: la versión del pie del menú es **0.19.1 · M7 g** o posterior y no hay errores en la consola del navegador. **Cowork no cierra ni recalcula ninguna proyección.**

## U. Cola larga del método 6 y devolver la cola larga heredada (hito de `0.20.0 · M7 i`, ficha `docs/modulos/07h-plan-por-tienda.md`, §6.2 punto 1 y §8.1)

Contexto: desde la `0.20.0 · M7 i` la proyección calcula con el **método 6**. Una fila de cola larga corregida por quiebres de stock (la que se vendió poco porque no había stock) ya no propone su demanda de todo el año: propone lo vendido más esa demanda **solo en los meses que faltan**, nunca menos que el avance y sin techo. Si la disponibilidad medida es menor que la **mínima** (25 % por defecto), no se corrige: propone el avance, no bloquea el cierre y se aprueba en bloque. En la pestaña Aprobación aparece **«Devolver a la propuesta la cola larga heredada»**, que deja sin decidir la cola larga que la copia trajo aceptada tal cual, **sin tocar lo fijado a mano**, y se puede deshacer. La **propuesta con IA** ya no se ve. Es el orden operativo de la ficha (§8.4, pasos 1 a 4) sobre **«seguimiento sep»**. Las cifras reales se comparan **fuera del repositorio** (ficha §6.3): no se anotan en el informe ni en el repo.

**Advertencia:** los pasos ✍️ cambian la proyección «seguimiento sep». Todo se puede deshacer (el paso 6 lo prueba), pero cada uno lo hace Javier o Cowork con su «sí» en ese paso. La proyección cerrada no se toca en ningún paso.

**Prerrequisitos de Javier.**
1. Octubre de 2026 publicado en M5 (si aún no lo está, el paso 1 empieza por ahí).
2. El usuario **planner** (o admin) y un **comprador** de prueba.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

1. ✍️ **Factor del Niño.** En Proyección → «seguimiento sep» → Factores del Niño, pulsar **«Sincronizar factores»**. El verano 2026 muestra un calculado. Si el aplicado se aparta más de 15 % del calculado, aparece el aviso «se aparta más de 15 % del calculado… no bloquea» en la fila, en el formulario de confirmar y en la cabecera de Proyección. Confirmar el factor (con el valor que Javier decida).
2. **Desactualizada por el método.** Antes de recalcular, la cabecera de «seguimiento sep» dice que está desactualizada porque cambió el método («método nuevo (6): la corrección de cola larga tiene mínimo de disponibilidad y solo corrige el resto del año») y que las decisiones se conservan. En Parámetros aparece **«Disponibilidad mínima»** con 25 %; un valor mayor que el umbral de disponibilidad se rechaza con un mensaje claro (no guardarlo).
3. ✍️ **Recalcular con el método 6.** Recalcular «seguimiento sep» (no se crea una copia). Anotar cuánto tarda. Al terminar ya no dice desactualizada por el método. Las cifras fijadas a mano por el planner siguen iguales (mirar tres o cuatro conocidas en Por línea).
4. **Filas bajo el mínimo y filas corregidas.** En Por línea, buscar una fila con el aviso **«Disponibilidad bajo el mínimo»**: propone el avance, el aviso dice la demanda que habría corregido y la fila no aparece como «para revisión». Buscar una fila **corregida** (cola larga «para revisión»): su detalle explica que la corrección se aplica solo a los meses que faltan, y en Mensual los meses ya vendidos son el real. En Aprobación, con «Aprobar», las filas corregidas aparecen excluidas con «Cola larga corregida por quiebres de stock: no se aprueba en bloque, decídela en Por línea»; lo mismo en «Reaprobar». Las de bajo el mínimo que superan el umbral de cola larga sí se pueden marcar.
5. ✍️ **Vista previa y devolver.** En Aprobación, el aviso dice cuántos registros de cola larga aceptados tal cual hay en 2026 y en 2027. Pulsar **«Devolver a la propuesta la cola larga heredada»**. **Anotar cuánto tarda la vista previa** (QA no pudo medirlo con el volumen real). La vista previa muestra los dos años y, aparte, la tabla **«Fijadas a mano: no se tocan»** con la línea, el año, la cifra decidida, la propuesta de hoy, quién y cuándo. Comprobar que ninguna cifra que Javier sepa fijada a mano aparece entre las que se devuelven. Confirmar. El historial gana un lote por año («Cola larga devuelta a la propuesta · N registros · quién · cuándo»). En Por línea, una fila devuelta queda sin decidir con la propuesta de hoy; una fijada a mano no cambió. El total de la cola larga baja (comparar fuera del repo).
6. ✍️ **Deshacer y volver a devolver.** En el historial, **«Deshacer»** el lote devuelto (o la confirmación entera). Las filas devueltas vuelven a la cifra que tenían, con su origen y, si venían de un lote de 07g, con su lote. Volver a devolver (paso 5) para dejarlo como debe quedar. En ningún momento cambió un registro fijado a mano.
7. **La cerrada no cambió.** Abrir la proyección cerrada: no está desactualizada por nada nuevo, sus cifras son las de antes, su pestaña Crecimientos muestra los crecimientos y total (dice que se calculó con el método 5, sin «antes de 0.14.0»), y en Aprobación de dirección (M14) no aparece «sin base corregida del Niño».
8. **IA oculta.** En Proyección no hay pestaña «Propuesta IA»; un enlace viejo con `pestana=ia` abre Por línea; en Por línea no hay «Ver IA»; en Aprobación no hay filtros, columnas ni cabecera de la IA. Siguen visibles las insignias de decisiones ya tomadas con IA (si hay), Administración → Motor de IA (solo admin) y la categoría «IA» de «Cómo se decidió» en M14.
9. **Roles.** Como **comprador**, el menú no muestra Planificación y, escribiendo la dirección de Proyección a mano, no puede ver ni usar la proyección (ni el botón de devolver ni «Deshacer»).
10. **390 px.** En un teléfono (o a 390 px): el aviso y el botón de devolver se ven, la vista previa con sus dos tablas se desplaza y se lee, el botón de confirmar queda usable, y «Deshacer» del historial se alcanza.

Además, en cada paso de U: la versión del pie del menú es **0.20.0 · M7 i** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** ¿la cola larga de «seguimiento sep» queda en cifras razonables tras recalcular y devolver? ¿El 25 % de disponibilidad mínima le parece bien? ¿Las filas corregidas que quedan para decidir a mano son una cantidad abordable? **Cowork no ejecuta los pasos ✍️ sin el «sí» de Javier en ese paso, y nunca cierra ni archiva una proyección.**

## V. Seguimiento mensual del año en curso (hito de `0.21.0 · M7 j`, ficha `docs/modulos/07i-seguimiento-mensual.md`, §7)

Contexto: desde la `0.21.0 · M7 j` hay una pantalla nueva, **Planificación → Seguimiento mensual**, justo debajo de «Proyección de unidades». Compara la venta real de los meses publicados **después del corte** de la proyección cerrada que usa Compras (hoy, octubre y noviembre de 2026) con el plan de esos meses y con el **ritmo por estacionalidad** (la misma cuenta con que M7 propuso el cierre). Lo hace por línea (GML), género × mundo, género y total. Cada nodo lleva un **diagnóstico** («Plan inalcanzable», «Venta floja», «Venta fuerte», «Plan corto», «En línea», «Poco volumen», «Sin plan») y el Δ u partido en «por el plan» y «por la venta». Todo desvío de más de 5 % es una **alerta** que se revisa: «Confirmar el plan» con una nota o «Ajustar» en Proyección. **No cambia ninguna cifra de la proyección ni bloquea nada**: cerrar, el Flujo y la aprobación de dirección funcionan igual. Las cifras reales de la red se comparan **fuera del repositorio**: no se anotan en el informe ni en el repo.

**Advertencia antes de empezar: una revisión registrada no se puede borrar ni editar.** Queda en el historial para siempre, con quién y cuándo. Si fue un error, se registra otra encima (manda la más reciente). Por eso los pasos 12 y 13 los hace Javier, o Cowork con su «sí» en ese paso, y conviene recorrer antes todos los demás.

**Prerrequisitos de Javier.**
1. La migración `0043` aplicada en `vector-two`. El coordinador corrió las consultas C1 a C13 de la ficha (§12) y la medición de `venta_seguimiento` (lista < 3 s, detalle < 1 s).
2. La proyección **cerrada** que usa Compras (corte en septiembre de 2026), con octubre y noviembre de 2026 publicados en M5.
3. Para el paso 13, una proyección **en trabajo** de 2026. Si no la hay, el paso 13 solo comprueba que «Ajustar» está deshabilitado.
4. El usuario **planner** (o admin) y un **comprador** de prueba.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

*Abrir y leer la cabecera.*
1. **Abrir la pantalla.** Planificación → «Seguimiento mensual» (el ítem va justo después de «Proyección de unidades»). Abre la cerrada que usa Compras: en el selector «Plan de referencia» aparece marcada «la que usa Compras». La línea de contexto dice «Plan: «{nombre}» (cerrado el … por …, datos hasta set 2026) · comparado con la venta publicada de oct–nov 2026». La tabla abre en la vista **«Grupos»**, con los GM plegados (▸). Anotar cuánto tarda la primera carga y cuánto la segunda (la segunda suele salir de la caché).
2. **Parámetros y sensibilidad [P4] (Javier).** Debajo de los chips de segmento se lee «Alerta si la venta se aparta más de 5 % del plan (rojo desde 10 %); en una línea, solo si su plan de estos meses es de 300 u o más y el desvío llega a 150 u.» y, en gris, «Con un mínimo de 300 u salen {a} alertas de línea; con 600 u, {b}; con 1,000 u, {c}.». Pasar a la vista **«Líneas»**: las líneas con «Sin revisar» o revisadas deben ser {a}. **Javier decide si mantiene 300 u y 150 u o los cambia**, con estos tres números a la vista (y con C13); anotar su respuesta.
3. **Tarjetas.** Plan de la ventana, Real, Desvío frente al plan (u y %, con su semáforo, y debajo «{x} u por el plan» y «{y} u por la venta»), Ritmo por estacionalidad (real frente al ritmo y cuánto pide el plan sobre el ritmo), «vs mismo periodo del año anterior» con el rótulo **«red comparable (mismas tiendas)»** y Cierre estimado con la insignia «estimado» frente al plan anual. El contador dice «{n} alertas sin revisar ({r} en rojo) · {m} revisadas» y, debajo, cuántas por diagnóstico.

*Cuadres (comparar fuera del repositorio).*
4. **El árbol cuadra.** En «Grupos», desplegar un GM: la suma de sus líneas da el plan, el real y el ritmo del GM; la suma de los GM da el género, y la de los géneros, el total (el cierre estimado **no** suma: lo dice la nota al pie). **El plan de una línea en la ventana coincide con la vista Mensual de la cerrada**: en Proyección → la cerrada → Mensual, sumar octubre y noviembre de esa línea.
5. **El real cuadra con Venta y stock.** El real de dos o tres líneas en la ventana es el de Venta y stock para octubre y noviembre **sin el CD**. Si hay venta sin fila en el plan, una nota al pie dice cuántas unidades son («… u vendidas sin fila en el plan cuentan en el real con plan 0»). Si hay tiendas fuera del plan, otra nota dice cuánto vendieron (esa venta no entra al desvío). Si aparece «{n} filas sin reparto mensual quedan fuera», anotar la línea afectada: su venta tampoco entra al real.
6. **Los segmentos suman la red.** Chips «Mismas tiendas» y «R511 · nueva» (y cualquier tienda «· cierra», si aparece): sus planes y reales suman los de «Red». En un segmento distinto de «Red» no hay columna «Revisión» ni botón «Revisar». En «Red», las columnas «Δ % mismas» y «Δ % R511 · nueva» van al lado de la del plan.
7. **El ritmo es el de M7 (lo comprueba el coordinador).** En una línea con mucho Niño o en una fila de R511 que nadie cambió después de la propuesta (elegida con C9 o C10), el ritmo de la ventana está a **1.5 u o menos** del plan. Anotar la línea elegida y la diferencia, no las cifras.
8. **vs año anterior.** El rótulo dice «red comparable (mismas tiendas)». Abrir el detalle de una línea donde venda R511 (clic en el nombre de la línea): en «Por tienda», R511 dice **«no comparable»** si abrió dentro de octubre–noviembre de 2025 o después, y no tiene año anterior.

*Alertas y diagnósticos.*
9. **Alertas y semáforo.** Hay alertas en líneas, en GM, en géneros y, si corresponde, en el total. Una línea solo alerta con plan de 300 u o más y desvío de 150 u o más; una línea fuera del 5 % que no llega a 150 u lleva su diagnóstico en gris con «sin alerta: menos de 150 u», y una línea con menos de 300 u de plan dice «Poco volumen». Ningún nodo dentro de ±5 % está en alerta. Ámbar entre 5 y 10 %, rojo de más de 10 %. Los chips de diagnóstico y «Solo sin revisar» filtran la tabla y quedan en la dirección de la página.
10. **Diagnósticos con sentido (Javier).** La red sale **«Plan inalcanzable»** y no «Venta floja» (como en el primer seguimiento real) y la partición pone casi todo el Δ u **«por el plan»**. En el detalle de una línea «Plan inalcanzable» se lee el recordatorio «El plan de estos meses sale del anual decidido en la cerrada…». Javier dice si los diagnósticos de las líneas que conoce le cuadran.
11. **Meses descuadrados.** Si la cerrada tiene registros cuyos meses no suman su anual vigente (C3), una nota dice cuántas filas y cuántas unidades, y en la columna «Plan anual» de esas líneas aparece debajo «anual vigente {v} *». El cierre estimado se compara con la suma de los meses.

*Revisar.*
12. ✍️ **Confirmar un GM y su cobertura.** Elegir un GM en alerta con alguna línea en alerta con **el mismo** diagnóstico. «Revisar» abre una ventana con plan, real, ritmo, desvíos, la partición, el diagnóstico explicado, la ventana («oct–nov 2026») y «Esta revisión cubre también a {n} líneas de este grupo con el mismo diagnóstico». «Confirmar el plan» está **deshabilitado** hasta escribir 10 caracteres (los espacios del principio y el final no cuentan); el contador dice cuántos faltan. Confirmar con una nota real. La fila del GM pasa a «Plan confirmado · {quién} · {fecha}», el contador baja y sus líneas con el mismo diagnóstico dicen **«cubierta por {GM}»**; una línea del mismo GM con **otro** diagnóstico sigue «Sin revisar». En el detalle de una línea cubierta, «Revisiones de esta línea» muestra la del GM marcada «Vigente». **No se puede deshacer.**
13. ✍️ **Ajustar.** Con proyección en trabajo de 2026: «Revisar» en una línea en alerta → «Ajustar en Proyección» (la nota es opcional). Registra la revisión y abre Proyección → Por línea en la proyección en trabajo, con el género y el mundo puestos y **la línea correcta elegida**: comprobar que se ve la línea revisada y no una lista vacía ni otra línea (QA encontró que el enlace podía llevar un identificador equivocado). Sin proyección en trabajo: el botón está deshabilitado y dice «No hay una proyección en trabajo de 2026: crea una copia de la cerrada en Proyección para ajustar el plan»; arriba de la página está el mismo aviso; se puede confirmar con nota.
14. **«Volver a cargar».** Si mientras la ventana de revisar está abierta se publica venta nueva (o pasa en la práctica), al confirmar dice «Se publicó venta nueva mientras mirabas: vuelve a cargar.» con el botón «Volver a cargar», y no registra nada. (Solo observar si ocurre; no forzarlo.)

*Avisos fuera de la página.*
15. **Avisos.** Con alertas sin revisar: en **Inicio** (arriba de las tarjetas de fases) y en la cabecera de **Proyección de unidades** aparece «Seguimiento mensual: {n} desvíos del plan sin revisar ({r} en rojo) con la venta de oct–nov 2026. Revisar», con enlace a la página. En **Aprobación de dirección**, con la cerrada que usa Compras, aparece la alerta importante «{n} desvíos del plan sin revisar». Esa alerta solo sale si el seguimiento se abrió en los últimos 5 minutos (M14 no lee la venta del seguimiento): abrir antes la página del seguimiento. Cuando todo está revisado, los avisos de Inicio y Proyección desaparecen y en M14 queda «Desvíos del plan revisados» (informativa).
16. **Otra referencia.** En «Plan de referencia», elegir otra cerrada o archivada de 2026 (la lista solo trae las que tienen meses publicados después de su corte). Las cifras cambian (y la ventana, si su corte es otro), arriba aparece «Estás viendo otro plan: las cifras sirven para comparar, pero las alertas que hay que revisar son las del plan que usa Compras» y **no hay botones «Revisar»**. Volver al plan que usa Compras.

*Año terminado [P6] (solo se puede ver en enero de 2027).*
17. **Diciembre reabre.** Cuando se publique diciembre de 2026 (en enero), la ventana pasa a «oct–dic 2026» y las alertas que siguen fuera del 5 % **vuelven a «Sin revisar»** aunque se hubieran confirmado con oct–nov (también las cubiertas por su GM). Diciembre se revisa como cualquier mes.
18. **Año terminado.** Cuando se publique enero de 2027 y todavía no haya cerrada de 2027, la página sigue con la cerrada de 2026, dice «El año 2026 terminó: este seguimiento queda como consulta. El de 2027 empieza cuando se cierre su primera proyección.», las cifras se ven pero **no hay columna «Revisión» ni botones «Revisar»**, y los avisos de Inicio, Proyección y M14 desaparecen. Publicar enero no reabre ninguna revisión. Si este paso no se puede hacer en la fecha de la prueba, anotarlo como «pendiente de enero de 2027».

*Lo que no debe cambiar, roles y celular.*
19. **Nada se bloquea.** Con alertas sin revisar: cerrar una proyección en trabajo (solo mirar el botón y sus mensajes, no cerrar), el Flujo mensual y la aprobación de dirección funcionan igual que antes; M14 no tarda más en abrir que en la `0.20.0`.
20. **Cola larga sin cambios visibles.** «Devolver a la propuesta la cola larga heredada» y su «Deshacer» (sección U) se ven y se comportan igual que en la `0.20.0` (los arreglos de seguridad S1 y S2 de la `0043` no cambian nada visible). Solo mirar la vista previa; no confirmar.
21. **Roles.** Como **planner**: ve la página entera y puede revisar (lo mismo que el admin). Como **comprador**: el menú no tiene «Seguimiento mensual», escribir `/planificacion/seguimiento` a mano lo devuelve a Inicio, y en Inicio no ve el aviso del seguimiento.
22. **390 px.** En un teléfono (o a 390 px): las tarjetas van de dos en dos, la tabla se desplaza, el detalle de una línea se lee y la ventana «Revisar» deja escribir la nota y pulsar «Confirmar el plan».

Además, en cada paso de V: la versión del pie del menú es **0.21.0 · M7 j** o posterior y no hay errores en la consola del navegador. Si una pantalla dice que hay otras consultas pesadas en curso, esperar unos segundos, reintentar y anotarlo. **Validación de negocio (Javier):** ¿el ritmo con la cuenta de M7 [P1] le sirve para separar «plan inalcanzable» de «venta floja»? ¿Las alertas solo en la red, con mismas y R511 al lado [P2], bastan? ¿«Ajustar» debe cerrar la alerta [P3]? ¿Mantiene 300 u y 150 u en las líneas [P4], a la vista de la sensibilidad? ¿Quiere «Plan corto» separado de «Venta fuerte» [P5]? ¿Con el año terminado basta la consulta sin revisiones [P6]? ¿Se repara ya la cerrada con meses descuadrados [P7]? Si el primer mes trae demasiadas alertas para revisarlas una por una, decirlo (la revisión en bloque va aparte). **Cowork no ejecuta los pasos ✍️ sin el «sí» de Javier en ese paso, y nunca cierra ni archiva una proyección.**

## W. Mesa de decisión anual, primera entrega (hito de `0.22.0 · M7 k` y `0.22.1 · M7 l`, ficha `docs/modulos/07j-mesa-de-decision.md`, §6.2 E1)

Contexto: desde la `0.22.0 · M7 k` hay una pantalla nueva, **Planificación → Mesa de decisión anual** (la primera de la sección), y una de administración, **Administración → Importar mesa (prototipo)** (solo admin). La mesa muestra, lámina por lámina, el cierre de 2026 y el objetivo de 2027 por tienda con tres fuentes: **Claudio** (el motor del prototipo, recalculado con la venta publicada en M5), **Vector2** (lo vigente en la proyección en trabajo) y **Luis** (su plan importado). Permite ajustar tiendas y Benavides, fijar el mix por agrupación, aprobar, guardar sin aprobar, retirar y ver las versiones. **La mesa no escribe nada en la proyección hasta la `0.22.2 · M7 m`** (la escritura se prueba en la sección X). Desde la `0.22.1 · M7 l` trae además el **stock, las llegadas, la ventana flotante y el Excel** (puntos 5 y 7 de la ficha), que se prueban en los pasos 14 a 17. También desde la `0.22.1`, **todo GML con venta pertenece a una lámina**: el que no está en ninguna se agrega solo a la «Otras líneas menores» de su género (paso 18). Las cifras reales (totales del prototipo, salidas de `engine.py`) se comparan **fuera del repositorio** (ficha §6.3): no se anotan en el informe ni en el repo.

**Advertencia antes de empezar: las aprobaciones, los ajustes, los retiros y las importaciones no se pueden borrar.** Quedan como versiones con quién y cuándo. Una corrección se registra encima. Por eso los pasos ✍️ los hace Javier, o Cowork con su «sí» en ese paso.

**Prerrequisitos de Javier.**
1. Las migraciones `0044` y `0045` aplicadas en `vector-two` (hecho el 2026-12-02; el coordinador verificó funciones, RLS, privilegios y advisors, y midió «Recalcular Claudio» por debajo de 3 s en la base).
2. Octubre y noviembre de 2026 publicados en M5 por la plataforma, y una proyección **en trabajo** de 2026 (de ella salen las cifras de Vector2).
3. Los archivos del prototipo (el `datos.json` y los documentos de decisión, sueltos o en un solo archivo `{ lámina: documento }`) en `datos/`, fuera del repo.

**La importación va a cambiar.** Javier decidió el 2026-12-02 el camino B (decisión 205): las láminas se crearán desde Vector2 con el botón de admin «Crear láminas desde Vector2» y del prototipo solo se importarán las decisiones. Los pasos 1 a 3 valen para la `0.22.1 · M7 l` y la `0.22.2 · M7 m`. **Desde la `0.22.3 · M7 n` el camino B está construido:** el `datos.json` ya no se importa, así que esos tres pasos se sustituyen por la sección Y (crear láminas, importar decisiones y recalcular Claudio), y el paso 16 ya no aplica (el aviso de compras infantiles sin subgénero se retiró). El resto de W se recorre igual, con las láminas creadas en Y. Y la importación es de una sola vez, para 2027 (decisión 204): no hace falta repetirla con datos reales más que lo necesario.
4. Un usuario **admin**, un **planner** y un **comprador** de prueba.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

*Importar el prototipo (como admin).*
1. ✍️ **Importar.** Administración → «Importar mesa (prototipo)». En «1 · Archivos», elegir `datos.json` y los documentos de decisión. Un documento con un nombre que no corresponde a una lámina del archivo se omite con su motivo. En «2 · Usuarios del prototipo», asignar a cada nombre del prototipo (`por` y `ajustado_por`) un usuario de Vector2: **«Importar» sigue deshabilitado hasta asignarlos todos**. En «3 · Mundo vacío», elegir el mundo que propuso QA para las láminas sin mundo. En «4 · Mal clasificados», confirmar el mal clasificado propuesto de la lámina de pijamas RI. En «5 · Vista previa», revisar: láminas nuevas, huérfanas (decisiones de láminas que no existen), GML no resueltos, «Otras» completas o parciales (una parcial se completa eligiendo el mundo), las dos láminas de Hombre con dos mundos, las dos aprobaciones con **mix normalizado** (fijadas que pasaban de 100 %), los grupos de GMLE «por definir», el plan de Luis y la corrida del prototipo. En «6 · Importar», importar y anotar los conteos.
2. ✍️ **Repetir.** Volver a importar los mismos archivos: dice «No había nada nuevo que importar.» y no crea nada.
3. **Una importada aprobada.** En la mesa, abrir una lámina importada y aprobada: la tabla por tienda dice «Claudio del prototipo, corte …», el mix sale de la foto aprobada, aparecen los avisos de pesos tomados de Vector2 al importar y, si corresponde, «Luis no consta». Activar «Comparar con la corrida vigente» y ver las dos cifras de Claudio lado a lado.

*Recalcular Claudio y comparar.*
4. ✍️ **Recalcular.** En «Corridas», pulsar «Recalcular Claudio» con el corte de noviembre. Al volver a pulsarlo sin cambios dice que ya existe esa corrida y no crea otra. **Comparar con `engine.py` corrido al mismo corte** (ficha §6.3 y P11): ±0,5 % por género y en una lámina grande, fuera del repo. Anotar solo si cuadra o la diferencia en %, no las cifras.
5. **Parámetros solo admin [D8].** Como admin, «Recalcular con otros parámetros» crea una corrida nueva que pasa a ser la vigente; las láminas ya aprobadas conservan su foto y avisan «corrida anterior». Como **planner**, intentar recalcular con otros parámetros: el servidor lo rechaza (403) con un mensaje claro. Después de que se publique un mes nuevo, el planner recalcula con los parámetros que eligió el admin en la última corrida del año, no con los de defecto, y no recibe 403 por ello (QA lo encontró al revés y quedó corregido: si vuelve a los de defecto, es un hallazgo).

*Recorrer la lista.*
6. **Hombre, Mujer e Infantil.** El filtro de mundo deja solo las láminas de ese mundo; la lista va ordenada por 2027 de mayor a menor y las «Otras» al final; ninguna lámina de Mujer tiene dos mundos. Los filtros «Pendientes» y «Aprobadas» y las tarjetas de arriba cuadran con la lista.

*Ajustar una lámina grande.*
7. ✍️ **Ajustes y mix.** En una lámina grande: ajustar una tienda y Benavides y ver cómo se recalculan los totales de 2026 y 2027 y las 2027 u por agrupación. Vaciar el ajuste: vuelve a la propuesta. Fijar el mix de una agrupación y ver cómo escala el resto. Todas las agrupaciones activas aparecen siempre, también las que tienen 0 %. Un mix fijado que no suma 100 se puede guardar con aviso, pero no aprobar. Salir de la lámina con cambios sin guardar pide confirmación.

*Aprobar, guardar, retirar y versiones.*
8. ✍️ **Aprobar como admin y como planner.** Aprobar una lámina como admin y otra como planner. Con fuente «manual» pide el valor; con una cifra distinta de la propuesta pide una nota; una apertura sin cifra no deja aprobar. Si otra persona aprobó la lámina mientras mirabas, dice quién y a qué hora (hora de Lima) y ofrece «Recargar».
9. ✍️ **Guardar sin aprobar y volver a aprobar.** En una lámina aprobada, cambiar una tienda y pulsar «Guardar sin aprobar»: la lámina queda «con ajustes» y lo aprobado sigue mostrándose aparte. Cambiar otra y pulsar «Guardar y volver a aprobar»: nace una versión de aprobación nueva. **Hacerlo también en una lámina importada y aprobada:** la pantalla avisa que al guardar o aprobar se usa la corrida vigente de Claudio (las cifras pueden cambiar respecto de las del prototipo) y los dos botones funcionan. Si no hay corrida vigente, los botones están deshabilitados con el aviso «pulsa Recalcular Claudio». (QA encontró que aquí fallaban y quedó corregido: si sale «No hay corrida de Claudio…» habiendo corrida vigente, es un hallazgo bloqueante.)
10. ✍️ **Retirar.** «Retirar aprobación» con una nota: la lámina vuelve a pendiente y **los ajustes siguen** (no se pierden). Retirar otra vez no es posible.
11. **Versiones.** En la lámina, la lista de versiones muestra cada aprobación, ajuste y retiro en orden, con quién, cuándo, la nota y qué cambió.

*Roles y celular.*
12. **Roles.** Como **planner**: ve la mesa entera, aprueba, guarda, retira y recalcula con los parámetros vigentes, pero el menú no tiene «Importar mesa (prototipo)» y escribir `/administracion/mesa-importar` a mano lo devuelve. Como **comprador**: el menú no tiene «Mesa de decisión anual» y escribir `/planificacion/mesa` a mano lo devuelve a Inicio.
13. **390 px.** En un teléfono (o a 390 px): la lista sale primero y se lee sin desplazamiento horizontal de la página; al abrir una lámina, la tabla se desplaza, una celda se edita con el teclado numérico y se puede aprobar.

*Stock, llegadas, ventana flotante y Excel (desde `0.22.1 · M7 l`).*
14. **Stock y llegadas.** En una lámina grande, la tabla por agrupación muestra Stock hoy (est.), Por llegar a dic 2026, Por llegar 2027 en adelante y Cobertura. El rótulo del stock dice qué mes incluye lo recibido y cuál no descuenta su venta. Javier compara stock y llegadas con lo que sabe de sus compras, **fuera del repo** (anotar solo si cuadra). Al cambiar el mix, la cobertura se mueve con las 2027 u. Debajo de la tabla, las notas de lo que no se pudo repartir (lotes sin reparto guardado, unidades sin agrupación) dicen cuántas unidades son.
15. **Ventana flotante.** Pasar el mouse por una cifra de «Por llegar» mayor que 0: se abre la vista previa con las líneas de compra (llega, compra y OC, embarque, marca de la compra, estado, unidades) y el Total, **igual a la cifra de la celda**; con más de seis líneas, dice «y *k* líneas más». Un clic la fija como diálogo con todas las líneas; Esc o un clic fuera la cierra. Repetirlo con el teclado (Tab hasta la cifra) y en el teléfono (tocar). En la fila Total de la tabla, la ventana trae las líneas de todas las agrupaciones.
16. **Infantil.** En una lámina infantil sin compras de su subgénero, si hay compras infantiles sin subgénero, las columnas de llegadas dicen «sin subgénero» con el aviso, no ceros. **Confirmar con Javier** cómo se reconocen esas compras: hoy se toma un género que empieza por «INFANT» o «KIDS» (supuesto de la ficha §5.6).
17. **Excel.** «Descargar Excel» en la barra baja `mesa-decision-2027.xlsx` con cinco hojas: plan, tiendas, agrupaciones, gmle y notas. Benavides va aparte de las tiendas actuales; la hoja agrupaciones omite las agrupaciones en cero en todo; la cabecera del año en curso dice «2026 ene–nov» como en pantalla. Anotar cuánto tardó la descarga con el grupo más grande (no tiene tope de tamaño: si tarda mucho, es un hallazgo menor).
18. **Todo GML en una lámina.** Tras importar o pulsar «Recalcular Claudio», la barra avisa «*n* GML nuevos agregados a Otras líneas menores» si había GML con venta sin lámina, y la pestaña Láminas los muestra en la «Otras» de su género. Con el catálogo del año vacío no se agrega nada (la regla espera a que exista). Retirar una lámina no deja sus GML vinculados y fuera de la regla (QA lo encontró así en la ronda 3 y quedó corregido). Si una «Otras» ya estaba aprobada, sus GML nuevos no se agregan y aparecen como error; para agregarlos, se retira la aprobación de esa «Otras», se recalcula Claudio y se vuelve a aprobar.

Además, en cada paso de W: la versión del pie del menú es **0.22.0 · M7 k** o posterior (**0.22.1 · M7 l** o posterior para los pasos 14 a 18) y no hay errores en la consola del navegador. **Validación de negocio (Javier):** ¿las cifras de Claudio recalculado cuadran con `engine.py` al mismo corte? ¿La mesa ordena las láminas como le sirve? ¿El mix por agrupación y su escalado se comportan como espera? ¿Está bien que, al publicar un mes nuevo, lo aprobado quede fijo [D2] y solo cambien las pendientes? **Cowork no ejecuta los pasos ✍️ sin el «sí» de Javier en ese paso.**

## X. Mesa de decisión anual, escritura en la proyección (hito de `0.22.2 · M7 m`, ficha `docs/modulos/07j-mesa-de-decision.md`, §6.2 E2 y bloque «Construido E2»)

Contexto: desde la `0.22.2 · M7 m` la mesa **escribe lo aprobado en la proyección en trabajo**. En una lámina aprobada aparece «Escribir en Vector2» y, en la barra de la mesa, «Escribir todas las aprobadas pendientes» e «Historial de escrituras». Siempre se simula antes: la vista previa muestra lo ya escrito que sigue igual, las láminas nuevas y cambiadas con el antes y el después, las adoptables, las cifras fijadas a mano por persona, los avisos y los rechazos. Lo escrito queda como decisión de la fila (firmada por quien aprobó la lámina), se puede deshacer por escritura entera y no cambia el flujo de compras hasta que se cierre la proyección. Además: aviso en Cerrar y Archivar, «Mesa de decisión: *n* pendientes» en Inicio, badge «Mesa» en Por línea, clase «Mesa de decisión» en Aprobación de dirección y el menú de Planificación partido en Decidir, Proyección en detalle y Datos.

**Advertencia antes de empezar: ninguna lámina se escribe en la proyección de producción hasta que Javier lo autorice.** Hoy la mesa de producción está vacía (sin láminas ni aprobaciones), así que esta sección espera a que haya láminas (camino B) y aprobaciones. Escribir cambia cifras de la proyección en trabajo; se puede deshacer, pero lo deshecho queda registrado. Javier decide en qué proyección se prueba (por ejemplo, una copia en trabajo creada para el hito) y da su «sí» en cada paso ✍️.

**Prerrequisitos de Javier.**
1. La migración `0046` aplicada en `vector-two` antes de publicar la `0.22.2 · M7 m` (confirmar en `migraciones_aplicadas`).
2. Láminas cargadas y algunas aprobadas en la mesa (sección W o la del camino B), y una proyección **en trabajo** del año.
3. Un usuario **admin**, dos **planner** (para las cifras fijadas a mano por otra persona) y un **comprador** de prueba.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).
1. **Simular sin escribir.** «Escribir todas las aprobadas pendientes»: la vista previa sale en este orden: «no cambió nada» (o la tabla «Deriva»), láminas nuevas y cambiadas con el antes y el después por año y bloque (tiendas actuales y Benavides por separado), adoptables con «Adoptar todas», cifras fijadas a mano por persona, avisos, años que «no se tocan» y rechazos con su texto. «Escribir» sigue deshabilitado hasta marcar «Revisé el antes y el después». Cerrar sin escribir no cambia nada.
2. ✍️ **Adoptar.** Si hay láminas escritas a mano igual que lo aprobado, «Adoptar todas»: pasan a «Adoptada» y en Por línea sus filas no cambian (ni su autor ni su fecha).
3. ✍️ **Escribir.** Escribir las nuevas: barra de progreso por tandas y, al terminar, el resumen y el enlace a Proyección. En Proyección, comprobar que Σ decidido de las filas base más las de tiendas nuevas del año en curso es lo aprobado de tiendas actuales, que las de Benavides suman lo aprobado de Benavides y que enero a `k` de 2026 no cambió. Las filas escritas llevan el badge «Mesa · *lámina*» con quién y cuándo, y su enlace abre la lámina en la mesa. Anotar solo si cuadra, no las cifras.
4. **Volver a simular.** Todo sale «sin cambios», 0 filas distintas; la lista y la cabecera de las láminas dicen «Escrita».
5. ✍️ **Deriva.** Cambiar a mano en Por línea una fila escrita: al volver a simular, la lámina sale en «Deriva» con quién y cuándo y no entra en la escritura salvo que se marque su casilla. El campo «Nota» de Por línea no trae precargada la nota «Mesa de decisión…».
6. ✍️ **Deshacer.** En «Historial de escrituras», «Deshacer» una escritura: primero muestra cuántos registros vuelven, cuántos cambió alguien después (esos no se tocan) y cuántas filas ya no existen; al confirmar, se deshacen todas sus tandas y la lámina vuelve a pendiente. Si hay una escritura más reciente sobre las mismas láminas, pide deshacer primero esa.
7. **Cifras de otra persona.** Con una lámina que tenga filas fijadas a mano por el otro planner: como **planner**, la lámina sale «omitida: tiene cifras fijadas por otra persona» y el resto se escribe; como **admin**, la casilla dice cuántas filas y de quién, y con ella se sobrescriben (✍️, con el «sí» de Javier).
8. **Cerrar y Archivar.** Con una lámina aprobada sin escribir, «Cerrar» o «Archivar» en Proyección avisa «*N* láminas aprobadas no están escritas en esta proyección» antes de confirmar, sin bloquear. (No confirmar el cierre salvo que Javier lo pida.)
9. **Inicio y menú.** Como admin o planner, Inicio muestra «Mesa de decisión: *n* pendientes» (nada si son 0). El menú de Planificación tiene tres grupos: «Decidir», «Proyección en detalle» y «Datos», con las mismas pantallas de antes. Como **comprador**, ni el acceso de Inicio ni la mesa.
10. **Aprobación de dirección y 07g.** En Aprobación de dirección, «Cómo se decidió» muestra «Mesa de decisión» aparte de «Aprobado en bloque» y de «Fijado a mano», sin alerta de decisión masiva por esas filas. En la pestaña Aprobación de Proyección, «Reaprobar» no ofrece las filas escritas por la mesa.
11. **Casos de la ficha (12b).** Si hay una lámina con un GML mal clasificado, al escribirla ese GML queda en 0 en 2027; una lámina aprobada con fuente Vector2 sin cambios sale «no se toca».
12. **Proyección copiada.** En una proyección en trabajo creada «copiando de» otra donde ya se escribió, las láminas salen «adoptables» (no «fijadas por otra persona»); adoptarlas no cambia ninguna cifra.
13. **390 px.** En un teléfono, la vista previa se lee sin desplazamiento horizontal de la página y la tabla del antes y el después se apila.

Además, en cada paso de X: la versión del pie del menú es **0.22.2 · M7 m** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** ¿el reparto por agrupación y entre GML de lo escrito es el que espera? ¿Está bien que los totales de tienda los mueva cualquier planner sin bajar de lo fijado (decisión 206) y que cualquier planner pueda deshacer lo que escribió otro (decisión 208)? ¿El aviso al cerrar con láminas sin escribir basta, o prefiere que bloquee? **Cowork no ejecuta los pasos ✍️ sin el «sí» de Javier en ese paso, y no escribe ninguna lámina en producción sin su autorización.**

## Y. Mesa de decisión anual, láminas desde Vector2 e importación de decisiones (hito de `0.22.3 · M7 n`, ficha `docs/modulos/07j-mesa-de-decision.md`, bloque «Construido E1c»)

Contexto: desde la `0.22.3 · M7 n` la mesa ya no depende del `datos.json` del prototipo. En la pestaña **Láminas** de la mesa, el admin tiene **«Crear láminas desde Vector2»** y **«Deshacer catálogo»**. Un GML tiene lámina propia si vendió 500 u o más en 2025 en las tiendas del motor; los que vendieron 500 u o más en lo que va de 2026 salen premarcados en «Por crecimiento en 2026»; el resto va a la «Otras líneas menores» de su género (en Infantil, de su subgénero). Un GML que quedó en «Otras» se encuentra con la búsqueda y tiene **«Darle lámina propia»** (admin y planner). En Administración, **«Migración del prototipo (una vez)»** importa solo las decisiones del prototipo.

**Advertencia antes de empezar: crear láminas, darle lámina propia a un GML e importar decisiones escriben en la base de producción.** El catálogo se puede deshacer mientras nadie decida sobre esas láminas; las decisiones importadas quedan como versiones que no se borran. Los ids de lámina no se renombran nunca (decisión 217). Por eso los pasos ✍️ los hace Javier, o Cowork con su «sí» en ese paso.

**Orden de uso (una sola vez, para 2027):** 1) Crear láminas desde Vector2; 2) importar las decisiones; 3) Recalcular Claudio. Los dos primeros piden una corrida de Claudio vigente para el último mes publicado; si el botón dice «Recalcula Claudio primero», se recalcula antes.

**Prerrequisitos de Javier.**
1. La `0.22.3 · M7 n` publicada (sin migración nueva; la `0046` de E2 aplicada) y una corrida de Claudio vigente.
2. Confirmar la forma de los ids infantiles (`i-ninas-…` para las propias, `ninas-otras` para la «Otras») **antes** del paso 1: no se renombran.
3. El archivo de decisiones del prototipo (un solo archivo `{ lámina: documento }` o documentos sueltos) y la hoja con los conteos que Javier espera por grupo, en `datos/`, fuera del repo.
4. Un usuario **admin**, un **planner** y un **comprador** de prueba.

**Pasos** (✍️ = escribe datos; antes de cada uno, pedir el «sí» de Javier en ese paso).

*Crear el catálogo (como admin).*
1. **Vista previa.** Pestaña Láminas → «Crear láminas desde Vector2». El umbral arranca en 500. Los conteos por grupo (Hombre, Mujer, Infantil) son los que Javier espera: compararlos con la hoja de `datos/` y anotar solo si cuadran.
2. **Umbral y crecimiento.** Cambiar el umbral cambia los conteos; un 50 da el error de mínimo («Escribe un número entero de 100 en adelante»); volver a 500. El bloque «Por crecimiento en 2026» sale todo premarcado: desmarcar uno y ver que pasa a «A Otras líneas menores»; volver a marcarlo. Mientras el umbral no sea el de la vista previa, «Crear láminas» está deshabilitado.
3. ✍️ **Crear y repetir.** Marcar «Revisé la vista previa» y «Crear láminas»: el resultado dice cuántas láminas se crearon (y cuántas por crecimiento), cuántos GML se promovieron y cuántos fueron a Otras. Abrir otra vez la vista previa y pulsar «Crear»: «No había láminas nuevas que crear».
4. **Ids y títulos.** Comprobar el id y el título de una lámina de cada grupo (`h-…`, `m-…`, `i-ninas-…`; título = nombre de la línea en tipo oración) y que ninguna lámina es del género OTROS (la vista previa los cuenta como «fuera de la mesa»).
5. **Deshacer catálogo, solo vista previa.** «Deshacer catálogo» lista las láminas del catálogo sin versiones con la «Otras» a la que volvería su GML, y las que no se pueden deshacer con su motivo. **No confirmar** salvo que Javier lo pida.
6. **Roles.** Como **planner**: no ve «Crear láminas desde Vector2» ni «Deshacer catálogo», y un `POST` a `/api/mesa/catalogo` da 403. Como **comprador**: ni la mesa ni «Migración del prototipo (una vez)».

*Importar las decisiones (como admin).*
7. **Sin catálogo** (solo en un entorno de prueba con la mesa vacía, nunca en producción tras el paso 3): el importador dice «Crea las láminas desde Vector2 primero» y no deja seguir.
8. **Vista previa.** Administración → «Migración del prototipo (una vez)»: los requisitos salen «listo». Elegir el archivo, asignar cada usuario del prototipo a un perfil y ver la vista previa: las dos decisiones de láminas ya divididas (mundo con «+») salen como huérfanas **sin** «Asignar a…»; pijamas RI de Mujer sale con el GML de pijamas URBANO **premarcado** como mal clasificado; las que se resolvieron quitando un plural llevan «verificar».
9. **Tres decisiones a mano.** En tres decisiones, «Ver tiendas»: Aprobado = el del prototipo; las tiendas ajustadas, exactas (en negrita); las repartidas (en gris), proporcionales a «Claudio hoy». Anotar solo si cuadra.
10. ✍️ **Importar.** Marcar «Revisé» e «Importar». En la mesa, una aprobada importada dice «Aprobada por *nombre* en el prototipo el *fecha*», Claudio con ajustes = lo aprobado y las tiendas no ajustadas se rotulan «repartida al importar». Si alguna sale en «omitidas», anotar su motivo.
11. ✍️ **Repetir.** Importar otra vez el mismo archivo: «No había nada nuevo que importar».
12. **El `datos.json`.** Elegir el `datos.json`: la pantalla dice que ya no se importa y no deja previsualizar.
13. ✍️ **Recalcular Claudio.** En Corridas, «Recalcular Claudio». Si había GML con venta sin lámina, la barra avisa «*n* GML nuevos agregados a Otras líneas menores».

*Ver y sacar un GML de «Otras» (como planner).*
14. **Búsqueda y desglose.** Buscar en la lista la línea de un GML chico: aparece su «Otras» con «contiene: …»; al abrirla, ese GML sale resaltado en «Desglose por GML». El desglose suma el total de la «Otras», va ordenado por venta de 2025 y el filtro de texto y «Solo los que venden ≥ 500 u» funcionan.
15. ✍️ **Darle lámina propia.** Una vez desde el botón de «contiene: …» y otra (con otro GML) desde el desglose: el diálogo nombra el id y el título de la lámina que se crea; al confirmar, la lámina aparece en la lista como pendiente, con el id esperado, y la «Otras» ya no tiene ese GML. Repetir no hace nada. Si la «Otras» tenía ajustes, el diálogo lo advierte, queda el aviso «Los ajustes de *fecha* se guardaron con otros GML» y aprobarla pide confirmar.
16. **«Otras» aprobada.** En una «Otras» aprobada en 2026, «Darle lámina propia» está deshabilitado con el texto «Retira primero la aprobación de …».

*Celular.*
17. **390 px.** En un teléfono, las tablas de la vista previa del catálogo y del importador van agrupadas por grupo y plegadas, con la primera columna fija y sin desplazamiento horizontal de la página. En el desglose, la acción es un botón en la última columna (la ficha pedía un menú: anotar si estorba).

Además, en cada paso de Y: la versión del pie del menú es **0.22.3 · M7 n** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** ¿los conteos por grupo con 500 u son los que esperaba? ¿Está bien que lo que creció en 2026 tenga lámina propia por defecto? ¿Los ids infantiles le sirven tal como quedan? ¿El reparto de las tiendas no ajustadas respeta lo que aprobó en el prototipo? **Cowork no ejecuta los pasos ✍️ sin el «sí» de Javier en ese paso, y no escribe ninguna lámina en la proyección sin su autorización.**

## Z. Tarjetas de embarques y validación contra «Por recibir» (hito de `0.22.4 · M8 f`, ficha `docs/modulos/08f-tarjetas-de-embarques.md`, §8 y §14)

Contexto: desde la `0.22.4 · M8 f`, Compras › Viajes y embarques › Embarques muestra tarjetas en lugar de la tabla. Cada tarjeta dice en qué mes entra al stock y cuántas unidades faltan según «Por recibir», con una sola insignia; el detalle suma el bloque «Por ingresar» y «Validar contra Por recibir» (admin y planner).

**Advertencia: validar y quitar una validación escriben en la base de producción** (quedan en el historial del embarque y no se borran). Los pasos ✍️ los hace Javier, o Cowork con su «sí» en ese paso.

**Prerrequisitos.**
1. La `0.22.4 · M8 f` publicada (la `0048` ya está aplicada en Vector2).
2. El último «Por recibir» de Javier a mano, en `datos/`, fuera del repo, para cotejar.
3. Un usuario **admin** o **planner** y un **comprador** de prueba.

**Pasos.**
1. **Tarjetas.** Abrir Embarques: hay tarjetas, no la tabla. En un teléfono (390 px), una columna y sin desplazamiento horizontal.
2. **Mes y unidades.** En tres embarques, «Entra al stock» y «Por ingresar» coinciden con «Por recibir». El desglose por mes y por marca suma lo pendiente, y los borradores salen aparte («no cuentan»).
3. **Retrasado.** Un contenedor con el ingreso al CD ya pasado y el stock en un mes futuro dice «Retrasado · en CD desde *fecha*». Anotar si la fecha es la estimada y no la real (§14, punto 1).
4. **Cabecera y «Sin embarque».** La suma de «Por ingresar» de la cabecera más la tarjeta «Sin embarque» da lo confirmado de «Por recibir», menos lo ya recibido. «Sin embarque» lleva a la pestaña «Sin agrupador».
5. **Filtros.** Por defecto, «Con pendiente». Los cancelados solo aparecen en «Cancelados» y «Todos»; el embarque vacío, en «Sin pendiente». El mes de ingreso deja solo los embarques con pendiente en ese mes. Una URL vieja con `?atrasados=1` abre la pantalla sin error.
6. **Detalle.** Tocar una tarjeta: arriba, «Por ingresar» por paquete y por OC, con GML, marca, unidades y mes. Debajo, cambiar fechas, paquetes y asignaciones funciona como antes.
7. ✍️ **Validar.** «Validar contra Por recibir», con una nota: la tarjeta dice «Validado por *nombre* el d/m» y el historial muestra el evento.
8. ✍️ **Cambió después.** Cambiar una fecha o una compra de ese embarque: la tarjeta dice «cambió después» en ámbar. Anotar también qué pasa al cambiar solo el nombre o la nota (§14, punto 2).
9. ✍️ **Volver a validar y quitar.** «Volver a validar» deja la marca vigente; «Quitar validación» la retira. Las dos acciones quedan en el historial. Anotar el separador de miles del historial frente al de la pantalla (§14, punto 4).
10. **Comprador.** Como comprador: ve las tarjetas, la marca de validación y su nota, pero no los botones; un `POST` a `/api/compras/embarques/<id>/validacion` da 403.
11. **Excel.** Descarga todos los embarques del viaje activo, también los que el chip de pendiente esconde, con todas las columnas de antes.

Además, en cada paso de Z: la versión del pie del menú es **0.22.4 · M8 f** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** los cuatro pendientes de §14 de la ficha (fecha estimada en «Retrasado», revisión que desactualiza por nombre o nota, nota visible al comprador, separador de miles).

## AA. Captura manual de compras: crear, editar y confirmar (hito de `0.23.0 · M8 g`, ficha `docs/modulos/08g-captura-manual-de-compras.md`, §6 y §12)

Contexto: desde la `0.23.0 · M8 g`, Compras tiene el botón «Nueva compra» para los tres roles. La compra nace en borrador y no cuenta en el flujo hasta que un planner o un admin la confirma; el detalle permite editar la cabecera y las líneas (con motivo si ya está confirmada). El comprador solo edita sus propios borradores y no confirma.

**Advertencia: crear, editar, confirmar y cancelar escriben en la base de producción**, y cada cambio queda en el historial de la compra, que no se borra. Los pasos ✍️ los hace Javier, o Cowork con su «sí» en ese paso. Toda compra de prueba lleva en **Referencia** el texto `PRUEBA 08g`, con proveedores y cifras inventados, y se cancela en el último paso.

**Prerrequisitos.**
1. La `0.23.0 · M8 g` publicada (la `0049` ya está aplicada en Vector2).
2. Un **planner** y un **comprador** de prueba. Los pasos de **admin** los hace Javier con su usuario (Cowork no usa el admin).
3. Saber de antemano, por Javier: una marca al barrer **con** reparto aprobado y una **sin** él; una compra con unidades ya **recibidas**; una compra con una entrega ya **asignada a un embarque**. Las dos últimas solo se miran o se intenta un cambio que debe rechazarse.
4. Anotar antes, en Huecos o Flujo mensual, la cifra de la fila y el mes que se va a usar en el paso 2 (por ejemplo, HOMBRE · URBANO · un GML, noviembre).

**Pasos con el planner.**
1. **Botón.** En Compras se ve «Nueva compra» junto a «Importar». En un teléfono (390 px), de ancho completo arriba de la lista.
2. ✍️ **Compra con proveedor que existe.** Proveedor existente, fecha de hoy, una línea específica de 600 u que llega en noviembre, referencia `PRUEBA 08g`. «Guardar borrador» abre el detalle con «C-… quedó en borrador». Huecos y Flujo mensual muestran la misma cifra que antes.
3. ✍️ **Proveedor nuevo.** En otra compra, escribir un nombre que no existe (`Proveedor Prueba 08g`): ofrece «Crear «Proveedor Prueba 08g»». Al guardar, en Proveedores aparece con «Ficha incompleta».
4. ✍️ **OC repetida.** Poner la OC de otra compra viva del mismo proveedor: el mensaje dice en qué compra está. Con otra OC se guarda.
5. **Entregas.** En una línea, «Partir en varias entregas» con 300 en noviembre y 200 en diciembre: dice «Faltan 100 u» y «Guardar línea» no se habilita. ✍️ Con 300 y 300 se guarda y el detalle muestra las dos entregas.
6. ✍️ **Lote al barrer.** Agregar una línea «Lote al barrer de una marca» con la marca con reparto: el detalle muestra su reparto. Con la marca sin reparto, el formulario avisa que no se podrá confirmar y el borrador se guarda igual.
7. ✍️ **Confirmar.** En la compra del paso 2, «Confirmar compra»: primero la vista previa («entra al flujo: … u entre …»). Si hay exceso, se ve por fila y mes y «Confirmar» no se habilita sin **Justificación**. Al confirmar, la cifra anotada en el prerrequisito 4 sube en Flujo mensual y en Huecos. La compra con el lote sin reparto **no** se deja confirmar y lo explica. Un borrador real que vino del importador solo se confirma si Javier quiere hacerlo de verdad.
8. ✍️ **Editar una confirmada.** En la compra confirmada, cambiar unidades y costo de la línea: pide **Motivo***. El historial muestra quién, cuándo, qué cambió y el motivo.
9. **Lo recibido manda.** En la compra con unidades recibidas, el botón «Quitar» de esa línea sale deshabilitado con la razón. ✍️ Intentar dejar la línea por debajo de lo recibido: se rechaza y no cambia nada.
10. **Entrega en un embarque.** En la compra con una entrega asignada, abrir «Editar» de esa línea: la entrega muestra su chip de embarque y su mes no se puede cambiar («Para moverla, usa el embarque»). Cerrar sin guardar.
11. ✍️ **Asignar a un embarque.** Con «Asignar a embarque…», poner la compra del paso 2 en un embarque de prueba: aparece en la tarjeta del embarque (sección Z).
12. **Salir sin guardar.** En «Nueva compra», escribir algo y tocar otra entrada del menú: pregunta «¿Salir sin guardar?». «Seguir editando» conserva lo escrito.
13. ✍️ **Dos pestañas.** Abrir la misma compra en dos pestañas, editar la cabecera en una y guardar en la otra: la segunda dice que otra persona cambió la compra y pide recargar, sin guardar nada.
14. **Línea vieja no vigente** (solo si Javier conoce una línea cuyo GML se desactivó). «Editar» la abre con «(no vigente)» y deja cambiar el resto. Cerrar sin guardar, salvo que Javier lo autorice.

**Pasos con el comprador.**
15. Ve «Nueva compra». ✍️ Crea un borrador `PRUEBA 08g` y lo edita (cabecera y una línea). Con una marca sin reparto, el formulario no avisa al elegirla, pero el aviso aparece al guardar (§12, punto 6).
16. En su borrador **no** ve «Confirmar compra»: dice «Pide al planner que la confirme».
17. En el borrador del planner (paso 3) y en la compra confirmada (paso 7) no ve «Editar cabecera», «Editar», «Quitar» ni «Agregar línea». Tampoco ve «Cancelar» en su propio borrador (§12, punto 5).

**Pasos con el admin (Javier).**
18. Ve «Nueva compra» y, en el borrador del comprador (paso 15), «Editar cabecera» y «Confirmar compra»; abre la vista previa y la cierra sin confirmar.

**Cierre.**
19. **Celular.** Los pasos 1, 2, 5 y 7 en 390 px: nada se sale de la pantalla, los botones se tocan bien y el teclado numérico sale en unidades y costo.
20. ✍️ **Limpiar.** Con el planner, quitar la asignación del paso 11 si hace falta y cancelar cada compra `PRUEBA 08g` con el motivo «Prueba 08g». Desactivar `Proveedor Prueba 08g`.

Además, en cada paso de AA: la versión del pie del menú es **0.23.0 · M8 g** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** los seis pendientes de §12 de la ficha (textos del historial sin tilde ni separador de miles, motivo de quitar una línea en la query, sin tope de borradores, inactivos ya guardados aceptados al editar, el comprador no descarta su borrador, aviso de lote sin reparto al capturar solo para admin y planner).

## AB. Cerrar o reprogramar llegadas vencidas sin mover stock (hito de `0.24.0 · M8 e` y sus ajustes `0.24.1 · M8 e`, ficha `docs/modulos/08e-cierre-de-llegadas.md`, §13, §15 y §16)

Contexto: desde la `0.24.0 · M8 e`, cuando el stock está cargado hasta un mes (por ejemplo noviembre) y «Por recibir» sigue esperando embarques, paquetes o compras sin embarque con ingreso en ese mes o antes, admin y planner ven al entrar la alerta «Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar». «Revisar» abre Compras › Viajes y embarques › **Por cerrar**. Ahí cada embarque, paquete o compra sin embarque se **cierra** (ya está en el stock cargado: no mueve stock, solo deja de esperarse) o se **reprograma** a un mes abierto. Nunca por línea de producto.

**Advertencia: cerrar, reprogramar y deshacer escriben en la base de producción** y quedan en el historial de la compra y del embarque, que no se borra. Los pasos ✍️ los hace Javier, o Cowork con su «sí» en ese paso. Para no tocar llegadas reales, las pruebas se hacen sobre compras y embarques de prueba (`PRUEBA 08e` en Referencia o en el nombre, proveedores y cifras inventados) y cada cierre de prueba se deshace al final.

**Prerrequisitos.**
1. La **`0.24.1 · M8 e` publicada**. La `0050` (2026-12-04) y la `0051` (2026-12-05) ya están aplicadas en Vector2 y registradas en `migraciones_aplicadas`.
2. Un **planner** y un **comprador** de prueba. Los pasos de **admin** los hace Javier con su usuario.
3. Un mes publicado en Venta y stock (por ejemplo noviembre, con diciembre como periodo actual). Anotar cuál es: la alerta y «Por cerrar» lo nombran.
4. ✍️ Datos de prueba (con la captura manual de la sección AA, confirmados por el planner): (a) una compra `PRUEBA 08e A` **sin embarque** con dos líneas cuyas entregas caen en meses ya cargados (por ejemplo octubre y noviembre); (b) una compra `PRUEBA 08e B` asignada a un embarque de prueba `PRUEBA 08e 1` con ingreso al stock en el último mes cargado, con parte de las unidades en un paquete sin ingreso propio y parte en otro paquete con ingreso propio en un mes futuro; (c) un embarque de prueba `PRUEBA 08e 2` con fecha en un mes cargado y una compra de prueba asignada; (d) si Javier lo autoriza, un embarque de prueba vencido sin compras; para los pasos 12b a 12d, además: (e) una compra `PRUEBA 08e C` sin embarque con fecha de compra en el periodo actual y una entrega en un mes cargado; (f) un embarque de prueba `PRUEBA 08e 3` con fecha en un mes cargado, una compra de prueba confirmada y otra compra de prueba **en borrador** asignadas; (g) un embarque de prueba `PRUEBA 08e 4` con fecha en un mes cargado, un paquete sin ingreso propio y unidades sin paquete, de una compra de prueba confirmada.
5. Anotar antes, en Flujo mensual, la cifra de ingresos del periodo actual y del mes futuro de las filas de esas compras.

**Pasos con el planner.**
1. **Alerta en Inicio.** Al entrar sale la alerta ámbar que empieza «Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar» y dice cuántas llegadas, de qué tipo y cuántas unidades, con el mes cargado y el periodo actual. La misma alerta está en Huecos, Flujo mensual, Compras y Viajes y embarques; el aviso «Por confirmar» ya no aparece.
2. **Por cerrar.** «Revisar» abre la pestaña **Por cerrar (n)**: una tarjeta por embarque (la misma de la pestaña Embarques, con «Ingreso vencido») y una por compra sin embarque («Compra C-… · OC …»). Ninguna tarjeta por línea de producto. La cabecera dice hasta qué mes está cargado el stock y no aplica el viaje activo. En PC y a 390 px, sin scroll horizontal.
3. **Coherencia con Embarques.** Cada embarque de «Por cerrar» tiene «Ingreso vencido» en la pestaña Embarques, y la insignia enlaza a «Por cerrar». La tarjeta «Sin embarque» dice cuántas compras sin embarque están vencidas, con la misma cifra que «Por cerrar».
4. ✍️ **Cerrar un embarque.** En `PRUEBA 08e 1`, «Cerrar»: el diálogo dice «No mueve stock», lista lo que se cierra y avisa que el paquete del mes futuro no se cierra. Al confirmar: el Flujo mensual deja de esperar esas unidades en el periodo actual, el mes futuro no cambia y los meses cargados no cambian (comparar con el prerrequisito 5). La compra muestra la recepción «Cerrada sin mover stock», sin «Quitar», y el evento en su historial. El embarque sigue en tránsito por el paquete futuro.
5. ✍️ **Cerrar en bloque.** Marcar `PRUEBA 08e 2` y `PRUEBA 08e A` y «Cerrar seleccionados»: una sola confirmación. El embarque pasa a Recibido y las dos compras a recibidas.
6. ✍️ **Cerrar un paquete y reprogramar el resto.** (Requiere otro embarque de prueba con un paquete sin ingreso propio vencido y unidades sin paquete.) Desde «Ver paquetes», «Cerrar paquete»: la vista previa avisa que el paquete queda con ingreso propio en la fecha que ya tenía. Después, «Reprogramar» el embarque a un día del periodo actual: solo se mueven las unidades sin paquete; el paquete cerrado no se mueve. En el pie de la tarjeta no hay botones de paquete.
7. ✍️ **Reprogramar.** Reprogramar un embarque de prueba y una compra de prueba sin embarque a un mes posterior al cargado, con motivo y causa: el selector no ofrece días del mes cargado ni anteriores. El Flujo mensual los espera en el mes nuevo; el embarque aparece «Retrasado» en la pestaña Embarques; el historial de la compra muestra la causa.
8. ✍️ **Deshacer.** En «Cerradas en los últimos 60 días», «Deshacer» un cierre de prueba con motivo: vuelve a la lista y a la alerta, y el embarque vuelve a su estado anterior. Sin motivo no deja.
9. ✍️ **Embarques vacíos.** En el plegable «… embarques con fecha anterior a … y sin nada por ingresar», «Marcar como recibidos» solo sobre el embarque de prueba vacío del prerrequisito 4 (d); los reales, solo si Javier lo decide.
10. **Confirmar ingreso.** En una compra de prueba con algo pendiente, «Confirmar ingreso» no ofrece meses cargados; si alguien lo intenta con un mes cerrado, el mensaje dice que se use «Por cerrar». Con el periodo actual funciona (✍️ solo si Javier lo autoriza).
11. **Conciliación.** En Flujo mensual › Conciliación no hay botón «Aceptar sugerencia»; hay un enlace a Viajes y embarques › Por cerrar.
12. **Lo cerrado no se edita por la vía corta.** En una compra con un cierre, «Quitar» la recepción de cierre no está disponible. ✍️ Editar la línea quitando la entrega cerrada responde que hay unidades cerradas y que se deshaga el cierre antes.
12b. **Fecha de compra posterior (0.24.1).** La tarjeta de `PRUEBA 08e C` no tiene «Cerrar» ni casilla: dice que la compra tiene fecha posterior al mes en que llegó, pide corregir la fecha de compra y trae el enlace «Abrir C-…»; «Reprogramar» sigue. No propone reprogramar como salida. ✍️ Corregir la fecha de compra a un mes cargado desde «Editar cabecera», volver y recargar: ahora se puede cerrar.
12c. ✍️ **Borrador en el embarque (0.24.1).** En `PRUEBA 08e 3`, «Cerrar»: la vista previa avisa que el embarque sigue planificado o en tránsito porque tiene la compra borrador y pide confirmarla o quitarla. Al confirmar, la compra confirmada queda cerrada y el embarque **no** pasa a Recibido. Quitar el borrador del embarque: el embarque ya no aparece en «Por cerrar» con unidades; si aparece entre los vacíos, se puede marcar como recibido.
12d. ✍️ **Deshacer en dos partes (0.24.1).** En `PRUEBA 08e 4`, cerrar primero el paquete y después el embarque (pasa a Recibido). Deshacer el cierre del embarque: vuelve a En tránsito o Planificado, no a Recibido, y «Reprogramar» funciona. Con el otro orden (deshacer primero el paquete con el resto vigente), el embarque tampoco queda en Recibido. Si un embarque o paquete de prueba con un cierre vigente se cancela, «Deshacer» ese cierre responde que su embarque o paquete está cancelado y no se puede deshacer.

**Pasos con el comprador.**
13. No ve la alerta en Inicio ni en las cabeceras. Ve la pestaña **Por cerrar (n)** con el mismo número que el planner y las mismas tarjetas, sin casillas ni botones «Cerrar» ni «Deshacer» (§16, punto 1: hoy ve proveedores y compras).
14. ✍️ Puede **reprogramar** una compra de prueba sin embarque (§16, punto 2: hoy puede reprogramar cualquiera).
15. Con «Mis embarques», las compras sin embarque siguen visibles.

**Pasos con el admin (Javier).**
16. Ve la alerta y la pestaña como el planner; abre la vista previa de «Cerrar» de un embarque real y la cierra sin confirmar.

**Cierre.**
17. **Celular.** Los pasos 1, 2, 4 y 7 en 390 px: nada se sale de la pantalla y los botones se tocan bien.
18. ✍️ **Limpiar.** Con el planner, deshacer cada cierre de prueba que quede vigente (motivo «Prueba 08e»), quitar las asignaciones de prueba si hace falta, cancelar las compras `PRUEBA 08e` (si alguna tiene un cierre vigente, deshacerlo primero) y cancelar los embarques de prueba.

Además, en cada paso de AB: la versión del pie del menú es **0.24.1 · M8 e** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** los ocho pendientes de §16 de la ficha (si el comprador ve costos y proveedores en «Por cerrar»; si reprograma cualquier compra o embarque o solo los suyos; si se retira ya «Confirmar ingreso» por línea; fijar la fecha del paquete al cerrarlo; retirar la Conciliación ahora o en 08e-2; si los embarques 261002 y 261003 están en el stock de noviembre o entran en diciembre; la fecha real de las compras de carga inicial fechadas el 01-dic; si el comprador reprograma compras confirmadas, con la recomendación de que no).

## AC. Precios objetivo de compra en cinco orígenes y parámetros teóricos (hito de `0.25.0 · M15`, ficha `docs/modulos/15-precios-objetivo.md`, §6 y §13)

Contexto: desde la `0.25.0 · M15`, Maestros tiene «Precios objetivo» para los tres roles. Por cada GML × agrupación de marca se definen el PVP máximo, el PVP mínimo (con IGV) y el marcaje, y la pantalla calcula, sin guardarlo, el precio objetivo de compra máximo y mínimo en cinco orígenes: Perú (S/, sin IGV y con IGV debajo), Panamá, USA y Asia (US$) y Europa (€). Los factores por origen, los tipos de cambio y el IGV son parámetros teóricos versionados; la v1 ya viene guardada con los valores de Javier (Perú 1, Panamá 1,25, USA 1,35, Europa 1,30, Asia 1,30, US$ 3,5, € 4,1, IGV 18 %).

**Advertencia: definir, editar, quitar, importar y guardar parámetros escriben en la base de producción** y quedan en un historial que no se borra; una versión de parámetros tampoco se borra. Los pasos ✍️ los hace Javier, o Cowork con su «sí» en ese paso. Conviene usar una o dos combinaciones elegidas por Javier, escribir `PRUEBA M15` en la nota y, al terminar, quitar las de prueba y dejar los parámetros con los mismos valores de la v1.

**Prerrequisitos.**
1. La **`0052` aplicada en Vector2** y registrada en `migraciones_aplicadas` (se aplica antes del código), y la `0.25.0 · M15` publicada.
2. Un **planner** y un **comprador** de prueba. Los pasos de admin, si hacen falta, los hace Javier.
3. Una proyección cerrada que use Compras con un mes publicado, para que exista «Del plan sin definir». Sin ella, la pantalla lo avisa y los pasos que filtran por el plan se hacen con «Todas».

**Pasos con el planner.**
1. **Entrada y cabecera.** Maestros → «Precios objetivo» (después de «Agrupaciones y marcas»). La banda dice «Parámetros v1 · Perú 1.00 · Panamá 1.25 · USA 1.35 · Europa 1.30 · Asia 1.30 · US$ 3.50 · € 4.10 · IGV 18 %». El contador muestra cuántas combinaciones hay definidas y cuántas del plan faltan. Entra con el filtro «Del plan sin definir».
2. ✍️ **Definir una combinación.** Con «Del plan sin definir», [Definir] en una combinación que elija Javier, con PVP máximo 99.90, PVP mínimo 49.90 y marcaje 2.5. La vista previa y después la fila muestran: Perú S/ 33.86 – 16.92 (con IGV 39.96 – 19.96), Panamá US$ 7.74 – 3.87, USA US$ 7.17 – 3.58, Europa € 6.35 – 3.17 y Asia US$ 7.44 – 3.72. **Javier confirma que la fórmula es la que usa** (si no, se anota cómo calcula él; cambiarla no pide migración).
3. **Validaciones.** En el formulario, un PVP mínimo mayor que el máximo y un marcaje 0 no dejan guardar y la pantalla explica por qué. Un marcaje 0.8 muestra un aviso («el PVP sin IGV no cubre el costo puesto») pero deja guardar. Cerrar sin guardar.
4. ✍️ **Historial de una fila.** [Editar] la misma combinación (por ejemplo, PVP máximo 109.90) y abrir su [Historial]: se ve antes → después, quién, cuándo, «Pantalla» y la versión de parámetros. «Quitar filtro» muestra todo el historial.
5. ✍️ **Excel.** Con «Del plan sin definir», [Descargar Excel]: trae las columnas de importación, `ESTADO`, `EN_PLAN`, las diez calculadas y la hoja `PARAMETROS`. Llenar dos o tres filas, [Importar Excel], revisar la vista previa (cuántas se crean, cuántas quedan sin valores y ningún error) y [Aplicar]. En Historial, «Ver esta importación» muestra solo esas filas. Importar otra vez el mismo archivo: todo «sin cambios» y nada que aplicar. Una fila con solo uno de los tres valores llenos da error y no deja aplicar.
6. ✍️ **Parámetros.** En Parámetros teóricos, [Guardar nueva versión] con el TC del dólar en 3.60 y una nota: la vista previa muestra el ejemplo antes → después. Al guardar (v2), en Precios la combinación del paso 2 con 99.90 / 2.5 pasa a Panamá 7.53, USA 6.97 y Asia 7.24; Perú y Europa no cambian. Volver a 3.50 (v3). La lista muestra las tres versiones. Se ve el aviso de cuántos proveedores activos no tienen país, con enlace a Proveedores. Guardar sin cambiar nada dice «No cambiaste ningún valor» y no crea versión.
7. ✍️ **Quitar y reactivar.** [Quitar] la combinación de prueba: vuelve a «Sin definir» (con la marca «Quitada») y el historial lo registra. [Definir] sobre ella abre los últimos valores; al guardar, el historial dice «reactivar».
8. ✍️ **Concurrencia.** Abrir la misma combinación en dos pestañas y guardar un cambio en las dos: la segunda avisa que alguien guardó antes y ofrece recargar, sin guardar nada.

**Pasos con el comprador.**
9. En el celular (390 px): Maestros → «Precios objetivo» entra con el filtro «Definidas». Buscar una línea: cada fila se lee como tarjeta con los cinco orígenes en cinco renglones. Ve los parámetros y el historial y puede [Descargar Excel]. No ve [Definir], [Editar], [Quitar], [Importar Excel] ni [Guardar nueva versión].

**Cierre.**
10. **Celular.** Los pasos 1, 2 y 6 en 390 px: nada se sale de la pantalla y los botones se tocan bien.
11. ✍️ **Limpiar.** Con el planner, quitar las combinaciones de prueba que no deban quedar y comprobar que la versión vigente de parámetros tiene los valores de la v1.

Además, en cada paso de AC: la versión del pie del menú es **0.25.0 · M15** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** la fórmula (paso 2) y lo que se construyó con la recomendación de §11 de la ficha (un solo marcaje para los cinco orígenes, Perú sin IGV con el valor con IGV debajo, sin aviso de PVP que no termina en 9,90). Para la E2: a qué origen van los países sin bloque claro y si las compras de proveedores de Estados Unidos registradas en soles están en dólares.

## AD. Rol «Gerente de compras» (hito de `0.26.0 · M0 b`, ficha `docs/modulos/00b-rol-gerente-de-compras.md`, §6 y «Lo construido»)

Contexto: desde la `0.26.0 · M0 b` hay un cuarto rol, «Gerente de compras». Ve todo lo que ve el admin, escribe lo mismo que el planner y el comprador, puede tener GM asignados y ser responsable de viajes, ve Administración → Usuarios en solo lectura y el tablero de dirección sin el botón de decidir. Lo único que no hace es gestionar usuarios (y las herramientas reservadas al admin: motor de IA, migración del prototipo, recalcular y sobrescribir en la mesa).

**Advertencia: esta sección escribe en la base de producción.** Los pasos marcados **(escribe)** son pasos de escritura de la regla 3: Javier los autoriza uno por uno. Una revisión del seguimiento no se borra nunca, y las compras y viajes de prueba quedan en el historial aunque se cancelen; conviene escribir `PRUEBA M0b` en cada nota o motivo. Los pasos de admin los hace Javier.

**Prerrequisitos.**
1. La **`0053` aplicada en Vector2** y registrada en `migraciones_aplicadas` (aplicada el 2026-12-07), y la `0.26.0 · M0 b` publicada.
2. Un **planner** P y un **comprador** C1 de prueba, más un gerente G que crea Javier en el paso 1.
3. Una compra en borrador y una confirmada de prueba, y un embarque sin validar, para los pasos 10 y 11. Si no hay, el paso se salta y se anota.

**Paso con el admin (Javier).**
1. (escribe) En `/usuarios`, crear el usuario G con rol «Gerente de compras». El selector muestra la descripción «Ve todo y escribe lo mismo que el planner y el comprador; puede tener GM asignados; no gestiona usuarios.».

**Con G: qué ve.**
2. **Menú.** Inicio dice «Entraste como Gerente de compras». El menú tiene Inicio, Compras, las tres secciones de Planificación (Decidir, Proyección en detalle, Datos), Maestros completos (también Agrupaciones de estacionalidad y Reporte agrupación GMLE) y Administración solo con **Usuarios**. No aparecen Motor de IA ni Migración del prototipo.
3. **Rutas del admin.** Abrir a mano `/administracion/ia` y `/administracion/mesa-importar`: las dos devuelven a Inicio.
4. **Usuarios en solo lectura.** `/usuarios` abre la lista completa (nombre, correo, rol, activo, «Responsable de N combinaciones») con el aviso «Vista de solo lectura: solo un administrador gestiona usuarios». No hay formulario de alta, ni selector de rol, ni interruptor de activo, ni botones de clave o eliminar.
5. **Aprobación de dirección.** Planificación → «Aprobación de dirección» muestra el tablero completo y **no** tiene el botón de decidir.
6. **Planificación y venta.** Mesa de decisión, Seguimiento mensual, Proyección y Carga de venta y stock abren con las cifras, como para el planner (solo mirar).
7. **Precios objetivo.** Maestros → «Precios objetivo» entra con el filtro «Del plan sin definir» (como el planner, no «Definidas» como el comprador) y muestra [Definir] y [Editar].

**Con G: qué puede escribir.**
8. (escribe) **GM asignados.** Con P, en Maestros → Responsables, asignar a G dos combinaciones: el selector lo muestra como «NOMBRE · gerente de compras». Con G, la matriz abre en «Mis combinaciones» con esas dos, y Compras → Huecos abre en «Mis líneas».
9. (escribe) **Editar la matriz.** Con G, cambiar el responsable de una tercera combinación y devolverlo al que tenía: el selector y la asignación en bloque («Elige un responsable…») funcionan como para el planner.
10. (escribe) **Compras.** Con G: confirmar la compra en borrador de prueba, editar la confirmada con motivo y cancelar una de prueba. Ningún mensaje dice que solo puede tocar sus propios borradores.
11. (escribe) **Viajes y embarques.** Con G: crear un viaje de prueba y elegirse como responsable (el selector lo lista como «NOMBRE (gerente de compras)»), cerrarlo, y validar el embarque de prueba contra «Por recibir».
12. (escribe) **Precio objetivo.** Editar una combinación de prueba y devolverla a sus valores.
13. (escribe) **Seguimiento.** Revisar un desvío con nota `PRUEBA M0b`: el historial de esa alerta dice «Gerente de compras», no «Planner».

**Con G: qué no puede.**
14. Repetir el paso 4: sigue sin ningún control de gestión. (Opcional, si Cowork sabe usar la consola del navegador: un `POST /api/usuarios` responde 403 «Requiere permisos de administrador.» y no crea nada.)

**Con el admin (Javier) y el comprador.**
15. (escribe) Cambiar el rol de G a comprador: no sale aviso y sus dos combinaciones siguen válidas. Cambiarlo a planner: sale el aviso de responsabilidades y sus celdas quedan Faltantes con «ya no puede tener GM». Devolverlo a gerente de compras: las celdas vuelven a estar bien.
16. Con C1: ve exactamente lo de antes. Sin Planificación ni Administración en el menú; `/usuarios` lo devuelve a Inicio.

**Cierre.**
17. (escribe) Con P, quitar o devolver las combinaciones asignadas a G en el paso 8. Javier decide si desactiva a G o lo deja para el uso real.

Además, en cada paso de AD: la versión del pie del menú es **0.26.0 · M0 b** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** que lo que ve y escribe el gerente es lo que pidió, y que las excepciones (no decide en dirección, no tiene los poderes del admin en la mesa, no gestiona usuarios) son las correctas.

## AE (primera parte). Llegadas del Flujo (hito de `0.26.1 · M8 h1`, T3b adelantada de la ficha `docs/modulos/08h-etapas-de-compra.md`, §4.5 y la nota «T3b construida»)

Contexto: debajo de los totales de Compras › Flujo hay una sección «Llegadas de …» con una fila por cada llegada de mercadería del grupo: marca, proveedor, fecha de llegada, estado, unidades, compra y embarque. Mientras no existan las etapas de compra, «posible» es una compra en borrador: se ve aparte, en gris, y no suma. El resto de la sección AE (las etapas, la migración `0054` y la aprobación de SA por correo) está en «AE (segunda parte)», más abajo.

**Solo lectura**, salvo el paso 9, que es opcional y está marcado **(escribe)**.

**Prerrequisitos.**
1. La `0.26.1 · M8 h1` publicada. Sin migración.
2. Un GML con compras confirmadas por llegar (mejor si alguna está en un embarque) y, para el paso 9, un comprador C1 con GM asignados y un planner P.

**Con el admin o el planner.**
1. **Se abre sola.** Compras › Flujo, filtrar a un solo GML (género, mundo y línea). Debajo de «Totales por género, mundo y línea» aparece «Llegadas de GÉNERO · MUNDO · LÍNEA» sin hacer clic, con una fila por llegada de todas sus agrupaciones, ordenada por fecha de llegada de la más próxima a la más lejana.
2. **Columnas.** Cada fila trae marca (con el tipo de lote debajo), proveedor, fecha de llegada (con «vencida» si ya pasó), estado, unidades, compra (con su OC debajo) y embarque o paquete. El número de compra abre su detalle y el embarque abre su tarjeta en Viajes y embarques.
3. **Cuadre.** La línea de cuadre bajo los chips da lo mismo que «En camino» y «Por confirmar» de la fila del GML en los totales. No debe aparecer «Las llegadas no cuadran con los totales: recarga».
4. **Chips y orden.** Tocar un chip de estado filtra la tabla; «Todas» la devuelve. Ordenar por proveedor y por unidades (un clic ascendente, otro descendente). Encender «Canceladas» y «Recibidas» muestra las ocultas; apagarlas las vuelve a ocultar.
5. **Posibles.** La columna «Posibles», en gris al lado de «En camino», muestra las unidades en borrador de cada fila y de cada grupo de los totales. Si hay borradores en el GML, aparecen en la tabla con el sello «posible» y en el chip «Posibles (no suman)». «En camino», el stock proyectado y el IMI no cambian por ellos.
6. **Cerrar.** «Cerrar» oculta la sección y no vuelve a abrirse mientras no cambien los filtros. Quitar el filtro de línea y volver a ponerlo la abre otra vez.
7. **Por línea y clic en los totales.** Sin filtros, en los totales «Por línea», cada fila es un GML (género · mundo · línea). Un clic en una fila abre «Llegadas de …» para ese GML.
8. **Detalle de una fila.** Abrir una fila del GML: en la matriz aparece la fila gris «Llegadas posibles (sin OC)» si hay borradores, y debajo, «Llegadas de esta fila» con la cabecera «Firme por recibir: … u · Posibles: … u (no suman)». «Agrupar por estado» muestra subtotales. «Ver las llegadas del GML» vuelve a la lista con la sección del GML abierta.

**Con el comprador.**
9. (escribe, opcional) Si no hay borradores en el GML, C1 crea una compra de prueba en borrador con la nota `PRUEBA 08h-T3b` y llegada en un mes futuro, y comprueba el paso 5 con ella. Al terminar, P la cancela.
10. **Solo sus GM.** C1 filtra a un género donde tiene algunas combinaciones y otras no: la sección dice «Solo tus GM: N de M filas», no muestra llegadas de filas ajenas y el cuadre coincide con la suma de sus filas. En el detalle de una fila ajena, la matriz se ve y la tabla dice «Las llegadas de esta fila las ve su responsable».
11. Un comprador sin GM asignados ve «No tienes GM asignados: pide a un planner que te asigne combinaciones» (si no hay uno a mano, se salta y se anota).

**Celular y Mesa.**
12. **390 px.** En un teléfono (o el navegador a 390 px de ancho), la sección y «Llegadas de esta fila» se ven como tarjetas y la página no se desplaza de lado.
13. **Mesa sin láminas.** Planificación → Mesa de decisión, en un grupo sin láminas: en vez de quedar en blanco, explica que faltan y ofrece ir a la pestaña Láminas (con el admin, «Créalas una sola vez con «Crear láminas desde Vector2»…»; con el planner, que un admin tiene que crearlas).

Además, en cada paso: la versión del pie del menú es **0.26.1 · M8 h1** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** que la sección es el «detalle del GML» que pidió, que el estado de cada llegada es el correcto y que basta con que el comprador vea solo sus GM en estas tablas (pregunta 14 de 08h).

## AE (segunda parte). Etapas de la compra y aprobación de SA por correo (hito de `0.28.0 · M8 h`, ficha `docs/modulos/08h-etapas-de-compra.md`, §6, §12.8 y la nota «T1 a T3 y el agregado §12 construidos»)

Contexto: una compra pasa por Negociación → Propuesta → Aprobación JPA → Aprobación SA → OC emitida, y antes de la OC se puede desestimar. Solo la OC emitida suma en el Flujo y en «Por recibir». JPA aprueba en Vector2; SA es un **externo sin usuario** que aprueba por correo, y alguien del equipo (nunca el comprador) anota su respuesta. El envío automático del correo se publica **apagado**.

**Escribe en producción.** Todas las compras se crean con la nota `PRUEBA 08h` y se desestiman al terminar. Para SA se usa primero un **externo de prueba** con un buzón propio de prueba, no el de Samuel.

**Prerrequisitos.**
1. La `0054` aplicada en Vector2 y registrada en `migraciones_aplicadas`, y la `0.28.0 · M8 h` publicada enseguida.
2. Antes de aplicar, anotar cuántas compras cuentan en Flujo y en «Por recibir», cuántos borradores y cuántas confirmadas hay, y la fecha de «Último cambio» de dos o tres compras.
3. Usuarios: admin A (quien hará de JPA, J1), comprador C1 y C2, planner P y gerente de compras G.

**Migración.**
1. Las cifras del Flujo y de «Por recibir» son las mismas que antes. Los borradores aparecen como Negociación y las confirmadas como OC emitida con el sello «Sin aprobación». «Último cambio» muestra la misma fecha que antes (no la de hoy).
2. La mesa de decisión muestra el mismo «estimado» que antes.

**Aprobadores.**
3. (escribe) Como A, en Administración → «Aprobadores de compras», designar a J1 como JPA por su usuario. En la tarjeta SA, agregar un **SA externo de prueba** con nombre y un correo de prueba propio. Probar a agregar el correo de un usuario existente: responde «Ese correo es de un usuario de Vector2». La pantalla dice «Envío automático: apagado».
4. Como G: la misma pantalla sin botones y sin correos. Como P: la entrada no aparece en el menú.

**Etapas.**
5. (escribe) Como C1: crear una compra (nace en Negociación); no se guarda sin llegada esperada en cada línea. Editarla y «Enviar a aprobación» (Propuesta). Ya no puede editar líneas; sí asignarla a un embarque y subir una foto.
6. Como C2: no puede enviar a aprobación ni desestimar la compra de C1, ni emitir OC.
7. Como J1: ve en Inicio «Tienes 1 compra esperando tu aprobación como JPA» y el chip «Por aprobar por mí (1)».
8. (escribe) **Diálogo tras aprobar.** J1 aprueba como JPA. El aviso dice que el envío automático está apagado y **se abre solo el diálogo «Enviar a SA»**, sin abrir el programa de correo. «Aprobar como SA» no le aparece a J1.
9. En el diálogo: Para es el externo de prueba; **Copia, C1 y J1**; la vista previa HTML y la pestaña «Texto» traen proveedor, comprador, «Aprobó JPA», total, llegada esperada, detalle por línea y la frase «Responde OK para aprobar, o indica qué cambiar». Con una compra de una línea, «Abrir en mi correo» abre el correo completo; con tres o más, abre «Pega aquí…» y Ctrl+V pega el texto completo.
10. (escribe) Enviar el correo desde el propio buzón y responder «Sí, registrar envío». La lista muestra «Correo a SA: enviado hace 0 días».
11. Como C1: no ve los botones de SA. En la lista ve «Correo a SA: …».
12. (escribe) **Registrar la respuesta.** J1, que aprobó JPA, usa «Registrar aprobación de SA (por correo)…» con la fecha y hora de la respuesta y una nota. La compra queda en Aprobación SA y la línea de pasos dice «{externo} (por correo) · registró J1». Sin nota, o con una hora futura, no deja registrar.
13. En otra compra que J1 aprobó como JPA, «Aprobar en sustitución…» como SA responde que la aprobación de SA tiene que darla otra persona.
14. (escribe) **Devolver.** En una segunda compra en Aprobación JPA, P usa «Registrar devolución de SA (por correo)…» con lo que SA pidió cambiar: vuelve a Negociación y C1 ve el motivo en la línea de pasos. C1 corrige y la reenvía; J1 aprueba otra vez y el diálogo vuelve a abrirse.
15. Como P: Inicio dice «N compras esperan la respuesta de SA por correo…».
16. (escribe) **Emitir OC.** Como P (o G): «Emitir OC» pide el número de OC y, si excede el tope, la justificación. Tras emitir, la compra aparece en Flujo y en «Por recibir» y la tarjeta del embarque la suma.
17. (escribe) **Desestimar.** Desde Aprobación JPA, con motivo: queda Desestimada, no se puede mover, sale de «Sin OC emitida» en la tarjeta del embarque y su número de OC queda libre.
18. (escribe) **Mover la llegada.** En una compra en Aprobación JPA, «Mover llegada esperada…» lleva una entrega suelta a un mes posterior al último publicado: la etapa no cambia y el historial dice el motivo. Una entrega entera en un embarque no se ofrece.
19. Si J1 fuera comprador (o con otro comprador designado JPA de prueba): en una compra ajena en Propuesta ve «Aprobar como JPA» y «Devolver», y no «Desestimar».

**Carga inicial e importador.**
20. Como P o G, la casilla «Carga inicial» no aparece en Importar. Como A, sin motivo no deja importar; con motivo, una compra de prueba entra como OC emitida con «Sin aprobación» y el motivo en su historial.
21. Importar un archivo que agrega una línea a una compra con OC emitida: la vista previa la omite con «Agrégala desde el detalle de la compra, con motivo».

**Flujo y Excel.**
22. La compra de prueba en Negociación aparece en «Posibles» de su fila y en la tabla de llegadas, sin cambiar el stock proyectado, el IMI ni «En camino». Tras emitir la OC pasa a firme y entonces sí cambian. Encender «Desestimadas y canceladas» muestra la desestimada.
23. Excel de Compras con la etapa y la hoja `ETAPAS`, que trae `POR_CORREO`, `APROBADOR` y `RESPUESTA_AT`.

**Después de configurar el envío** (Javier, en el panel de Resend y en Railway: dominio verificado, rastreo de clics y aperturas apagado; `RESEND_API_KEY` solo en Railway, `CORREO_REMITENTE`, `URL_PUBLICA` con `https://` y, al final, `CORREO_ENVIO=resend`).
24. Administración dice «Envío automático: encendido».
25. (escribe) J1 aprueba como JPA otra compra de prueba: el aviso dice «Se envió el correo a SA…» y no se abre ningún diálogo. El correo llega al buzón de prueba en HTML, con copia a C1 y a J1, «Responder a» J1 y **sin enlaces reescritos** por el servicio. El historial dice «Correo a SA enviado al aprobar JPA…».
26. (escribe) «Reenviar a SA…» → «Enviar ahora» lo vuelve a enviar. Un segundo intento antes de 10 minutos dice «Ya se envió hace menos de 10 minutos».
27. (escribe, opcional y controlado) Con `RESEND_API_KEY` cambiada a una inválida: la aprobación JPA queda igual, el aviso dice que el correo no salió, el diálogo se abre en el respaldo y la lista dice «Correo a SA: falló». Restaurar la clave.

**Cierre.**
28. (escribe) Quitar al externo de prueba, designar a Samuel como SA externo con su correo real y desestimar las compras de prueba.

Además, en cada paso: la versión del pie del menú es **0.28.0 · M8 h** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** las respuestas de §11 y §12.13 de la ficha (en especial el formato SA-1, quién anota el OK y que la carga inicial quede solo para el admin), y que el camino de las etapas es el que se recorre en Lukers.

## AF. Comprar desde el hueco (hito de `0.28.1 · M8 i`, ficha `docs/modulos/08i-hueco-a-compra.md`, §6 y «Cambios respecto a la especificación»)

Contexto: de una tarjeta de Huecos o del detalle de una fila del Flujo se pasa a «Nueva compra» en un toque, con la línea propuesta y el saldo del hueco a la vista. No cambia ninguna ruta ni la base de datos: la dirección de la página solo lleva el hueco como ayuda y el servidor valida la compra como siempre. Se construyó con las respuestas por defecto de la §11 de la ficha; Javier las confirma o corrige al terminar.

**Solo lectura**, salvo los pasos marcados **(escribe)**, que se hacen con compras rotuladas `PRUEBA 08i` que al final se **desestiman**.

**Prerrequisitos.** La `0.28.0 · M8 h` publicada con su `0054` aplicada, y encima la `0.28.1 · M8 i` (sin migración). Sesiones de admin (o planner o gerente de compras), de un planner para el paso 8, de un comprador C1 responsable de un género · mundo con huecos en falta y, si existe, de un comprador C3 sin GM asignados. Para el paso 8, un JPA y un SA designados que puedan aprobar una compra de prueba (o el admin aprobando en sustitución, con motivo). Una fila con subflujo de intercompany si se quiere probar el paso 4 completo.

1. **«Comprar» en las tarjetas.** En Compras › Huecos, como admin (o planner, o gerente), cada tarjeta tiene «Comprar» junto a «Ver flujo»: destacado (azul) en las que tienen falta o quiebre, discreto en las demás. Tocar el resto de la tarjeta sigue abriendo el flujo de la fila.
2. **La captura con el hueco.** «Comprar» en una tarjeta en falta: se ve «Calculando la referencia del hueco…» un momento y luego el recuadro con el saldo de los mismos meses que la tarjeta (con la nota de que ya descuenta lo firme en camino), desde qué mes hace falta, el saldo por mes, lo que falta después del tramo y «Compras sin confirmar para esta fila» (las que aún no tienen OC emitida), cada una con su enlace. Arriba dice «← Volver al hueco» y, en lugar de la lista vacía, la tarjeta «Línea propuesta desde el hueco» con el género, mundo, línea y la llegada en el mes de necesidad.
3. **(escribe) Completar la línea.** «Completar la línea»: «Marca» viene elegido y vacío, con las marcas de la agrupación del hueco primero; al cambiar a «Agrupación de marcas» viene la del hueco. «Usar el saldo» pone el saldo en Unidades; «Repartir como el saldo» arma una entrega por cada mes con saldo. Elegir una marca de otra agrupación, o otra agrupación, muestra el aviso «… esta línea no cuenta para el hueco de …» sin bloquear.
4. **(escribe) La estimación.** Mientras se agregan líneas, el recuadro dice cuánto quedaría en los próximos meses y después, o que lo cubre y cuánto sobra. Una línea que llega tarde no cubre los primeros meses; una de otra agrupación o un lote al barrer salen como «no cuenta», con el motivo. En una fila con subflujo, una línea de esa marca baja su parte y una por agrupación baja el resto.
5. **(escribe) Guardar y volver.** «Guardar borrador» con el rótulo `PRUEBA 08i`: se ve el detalle de la compra con el mensaje (que dice «No cuenta en el flujo hasta que JPA y SA la aprueben y se emita su OC» y que el hueco no cambia mientras tanto) y «Volver al hueco». Recargar la página: el botón sigue. «Volver al hueco» deja en Huecos con los mismos filtros, y la tarjeta tiene el mismo saldo. Abrir otra compra desde la lista: el botón ya no está.
6. **Desde el Flujo.** En Compras › Flujo mensual, en el detalle de esa fila, la compra aparece como posible (en gris, sin sumar). «Comprar» de la cabecera, junto al sello, abre la captura con la misma fila, y «Volver al hueco» devuelve a ese detalle.
7. **Como comprador.** C1 ve «Comprar» destacado solo en sus tarjetas en falta o quiebre; en una de otro género · mundo está discreto, puede comprar, ve «Responsable: …» y de las compras sin confirmar solo el total. C3, sin GM, lo ve discreto en todas.
8. **(escribe) El saldo cambió.** Abrir «Comprar» en una tarjeta y dejar la pestaña abierta. En otra pestaña, como planner, llevar hasta la OC emitida una compra de prueba que cubra parte de ese hueco (Propuesta, Aprobación JPA, Aprobación SA y «Emitir OC»). Volver a la primera y tocar «Actualizar»: el saldo baja. Volver a abrir «Comprar» desde la tarjeta vieja (sin recargar Huecos): «El saldo cambió desde que lo viste: era …, ahora …».
9. **(escribe) Posible duplicado.** Con dos compras de prueba en Negociación para la misma fila que ya suman más que el saldo, el recuadro avisa que las compras sin confirmar de esta fila ya cubren el saldo y pide revisar que no se esté duplicando.
10. **Dirección cambiada a mano.** Sin `hueco_agr`: la línea viene sin agrupación, no hay recuadro de saldo («El saldo se mide por agrupación de marca…») y «Volver» va a Huecos. Con un `hueco_gml` inventado: «Nueva compra» en blanco con el aviso «El enlace del hueco no es válido…». Con `volver=https://…`: «Volver al hueco» lleva a la fila, nunca a otro sitio.
11. **Salir sin guardar.** Con algo escrito, «← Volver al hueco» pide «¿Salir sin guardar?».
12. **Celular a 390 px.** Todo lo anterior en un teléfono: el recuadro nace plegado en una línea («Hueco: … u desde … ▾»), «Comprar» se toca sin errar y nada queda fuera de pantalla. Con el saldo cambiado (paso 8), la línea plegada termina en «· cambió» y el aviso se ve sin desplegar.

**Cierre.** (escribe) Desestimar las compras `PRUEBA 08i`, con motivo «prueba».

Además, en cada paso: la versión del pie del menú es **0.28.1 · M8 i** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** las 12 preguntas de la §11 de la ficha, en especial si el comprador ve «Comprar» en todas las filas o solo en las suyas (1), si va en todas las señales (2), si la línea propuesta va por marca (3) y si al guardar prefiere quedarse en el detalle o volver directo al hueco (12).

## AG. Tanda 1 de UX: ancho, colores del Flujo, menú, red, confirmaciones y celular (hito de `0.26.2 · UX 1`, informe `docs/ux/informe-ux-2026-12-07.md`, bloque «Estado»)

Contexto: la misma app, más fácil de leer y de tocar. No cambia ninguna ruta ni la base de datos. La sección AF, de la ficha 08i (hueco → compra), va antes de esta.

**Solo lectura**, salvo los pasos 8 y 9, marcados **(escribe)**, que se hacen con datos de prueba.

**Prerrequisitos.** La `0.26.2 · UX 1` publicada (sin migración); sesión de admin; una compra de prueba en borrador rotulada `PRUEBA UX1` y un usuario de prueba para el paso 9.

1. **Ancho.** En un monitor de oficina, Compras › Flujo mensual y Compras › Registro de compras ocupan casi todo el ancho y la tabla de compras se ve hasta «Último cambio» sin desplazar de lado. Huecos y cualquier maestro siguen en la columna angosta.
2. **IMI rojo o azul con flecha.** En la lista del flujo y en los totales por grupo, un IMI bajo el mínimo va en rojo con ▼ y uno sobre el máximo en azul con ▲; dentro del rango, sin color. Pasar el ratón por la cifra dice «bajo el mínimo» o «sobre el máximo».
3. **Franja de Señal.** Abrir el detalle de una fila: arriba de la matriz está la leyenda «Señal del mes» y el primer renglón es una franja de color por mes (trama en quiebre), sin la palabra repetida. Saldo y exceso van en tinta normal con un punto de color al inicio; el stock negativo y lo vencido siguen en rojo. Los encabezados muestran la unidad en gris («u», «meses», «filas»).
4. **Orden y búsqueda.** En la lista del flujo, ordenar por una columna y buscar un texto; abrir una fila y volver con «← Volver a la lista»: el orden y el texto siguen ahí. Recargar la página da lo mismo.
5. **Nombres del menú.** Se lee «Registro de compras», «Crecimiento por género y mundo», «Marcas al barrer por línea», «Marcas y agrupaciones» y «Revisión de estacionalidad por línea». Pasar el ratón muestra la sigla vieja. Cada entrada abre la misma página que antes.
6. **Reintentar.** Con el Flujo o el Registro de compras abiertos, cortar el wifi y recargar los datos (cambiar un filtro): el aviso dice «No se pudo conectar con el servidor…» en español y trae «Reintentar». Volver a conectar y pulsarlo carga la pantalla.
7. **Mostrar más.** En el Registro de compras, si hay más de 60 compras, al pie aparece «Mostrar más»; cambiar un filtro vuelve a las primeras 60.
8. **(escribe) Confirmaciones nuevas.** Con la compra `PRUEBA UX1`: «Cancelar compra» abre el diálogo de la app (no la ventana gris del navegador) con el botón «Cancelar compra» en rojo; «Volver» no hace nada. En una compra confirmada con un ingreso de prueba, «Quitar ingreso» pide lo mismo. En Viajes y embarques, cerrar o reabrir un viaje de prueba también usa el diálogo, con el botón en azul porque no destruye nada; Esc cierra solo el diálogo, no la ventana de detrás. Al terminar, la compra de prueba queda cancelada.
9. **(escribe) Cambiar la contraseña.** En Administración › Usuarios, «Clave» en el usuario de prueba abre «Cambiar contraseña» con dos campos ocultos; una contraseña corta o dos distintas muestran el error sin enviar; una válida se guarda y el usuario de prueba entra con ella.
10. **Celular a 390 px.** En un teléfono (o el navegador a 390 px): botones, chips, pestañas y enlaces del menú se tocan sin errar (unos 44 px); Esc o el fondo oscuro cierran el menú. Se anota si el botón ☰ se siente chico (conocido, unos 30 px).

Además, en cada paso: la versión del pie del menú es **0.26.2 · UX 1** o posterior, los botones azules se leen bien (azul más oscuro que antes) y no hay errores en la consola del navegador. **Validación de negocio (Javier):** que los nombres nuevos del menú se entienden y que el rojo o azul del IMI se lee de un vistazo.

## AH. 07k E1: proyección viva (hito de `0.27.0 · M7 p`, ficha `docs/modulos/07k-proyeccion-continua.md`, §6 «Hito con Javier (E1)» y «Cambios respecto a la especificación (E1)»)

Contexto: esta versión trae una sola proyección viva, la que leerán Compras, Huecos, la Mesa, el Seguimiento y la Aprobación de dirección, corregida en el lugar y con fotos que no cambian. Pero **la viva no existe hasta que se ejecuta el paso** (`pasar_a_proyeccion_viva`), y el paso **no se hace hasta que Javier diga «sí» de forma explícita**, después de revisar el reporte `scripts/t0-0055.sql`. Por eso la sección tiene dos partes: la primera se recorre en cuanto se publica; la segunda, solo después del paso autorizado. La sección AF es la de la ficha 08i.

**Prerrequisitos.** La `0055` aplicada en Vector2 y la `0.27.0 · M7 p` publicada. Sesión de admin o planner y, para los pasos marcados, un comprador.

### Parte 1. Antes del paso: todo se ve igual

**Solo lectura**, salvo el paso 4, marcado **(escribe)**.

1. **Proyección como siempre.** Planificación → Proyección muestra el selector, «Nueva proyección», «Copiar» y, según el estado, «Cerrar», «Archivar» y «Eliminar». No aparecen la cabecera de la viva, «Guardar foto» ni «Fotos».
2. **Flujo sin sellos.** Compras › Flujo: las cifras son las de la cerrada de siempre (el primer Flujo después de publicar tarda más: se recalcula entero). No aparecen la línea de origen, las insignias «Cambió» ni «Sin decidir», el filtro «Solo lo que cambió» ni la banda de meses que no suman. Huecos, igual.
3. **Inicio sin línea de salud** de la proyección, con cualquier rol.
4. **(escribe) Cerrar y archivar funcionan.** Solo con una proyección de prueba que se pueda cerrar o archivar sin afectar a Compras (si no hay, se salta y se anota): «Cerrar» abre su modal con los motivos de siempre y «Archivar» pide confirmar con el diálogo de la app. Ninguno responde «retirada».
5. **Aprobación de dirección, Seguimiento y Mesa** abren y comparan como en la `0.26.2`: no aparecen «Escribe en: …» en la Mesa ni fotos en «Comparar con».

### Parte 2. Después del paso (solo cuando Javier lo autorice)

**Solo lectura**, salvo los pasos 7, 8 y 12, marcados **(escribe)**. Antes de empezar, el coordinador confirma que el paso se ejecutó y que hay una sola viva.

6. **Cabecera de la viva.** Planificación → Proyección abre una sola proyección, sin selector, con «Compras, Huecos y la Mesa leen esta proyección.», los datos hasta qué mes, los cambios desde la foto de referencia y el último cambio. No están «Nueva proyección», «Copiar», «Cerrar», «Archivar» ni «Eliminar».
7. **(escribe) «Guardar foto».** Guardar una foto con el nombre `PRUEBA AH` y una nota. Un nombre repetido da error con su explicación.
8. **(escribe) «Avanzar el corte».** Si hay un mes publicado posterior a «datos hasta», el botón «Actualizar con la venta hasta …» está visible; el modal explica qué pasa, pide confirmar, muestra el progreso y termina con un resumen por año. Lo decidido no cambia. Si ya está al día, el botón no aparece.
9. **Los cinco chips.** Solo se ven los que tienen algo: «Filas sin decidir», «Meses que no suman», «Crecimientos o factor sin aprobar», «Láminas sin escribir» y «Al día». Cada uno lleva a su lugar (Aprobación, Mensual, Crecimientos o Factores, la Mesa, o abre «Actualizar con la venta» pidiendo confirmar); ninguno recalcula solo.
10. **«Fotos».** La pantalla lista la cerrada anterior como «Mensual» (con su nota), la foto `PRUEBA AH` como «Guardada a mano» y la foto automática del mes, si ya se tomó. «Abrir» la muestra en solo lectura con la banda «Foto … · solo lectura» y «Volver a la viva»; no hay controles de decisión.
11. **Flujo con origen y sellos.** Compras › Flujo muestra la línea de origen («Proyección … · datos hasta … · actualizada …»), con enlace para el planner y sin enlace para el comprador. Las filas que cambiaron frente a la foto llevan «Cambió ±N u» y las propuestas sin decidir «Sin decidir», también en el detalle de la fila; «Solo lo que cambió» las filtra. Si hay meses que no suman, el planner ve la banda roja y el comprador solo «Planificación tiene pendientes en la proyección». Huecos, igual.
12. **(escribe) Una decisión llega al Flujo.** Cambiar la cifra de una fila de prueba en Proyección y recargar el Flujo: la fila refleja el cambio y lleva «Cambió». Al terminar, devolverla a su valor.
13. **Aprobación de dirección «Comparar con».** El selector separa proyecciones y fotos y, si hubo una aprobación, por defecto compara con su foto. La pestaña «Bloqueos» muestra los cinco chips. (Aprobar solo con autorización de Javier: crea una foto «Aprobación de dirección» en Fotos.)
14. **Seguimiento con referencia en una foto.** Compara contra «lo que Compras leía al publicarse …» (la foto del mes) o la viva; las fotos aparecen entre las referencias elegibles; «Ajustar» abre la viva.
15. **Mesa «Escribe en».** La Mesa dice «Escribe en: Proyección …», sin selector de destino. (Escribir una lámina solo con autorización, como manda 07j; al terminar dice «Listo: el Flujo y las compras ya leen estas cifras.».)
16. **Inicio con la línea de salud.** Admin, planner y gerente de compras ven en Inicio una línea con la salud de la viva; el comprador no la ve.

Además, en cada paso: la versión del pie del menú es **0.27.0 · M7 p** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** autorizar el paso con el reporte de T0 delante; después, que la viva es «la» proyección que quiere trabajar, que los chips muestran lo que antes estaba detrás de «Cerrar» y que confirma los defaults P1 a P6 de la §11 de la ficha.

## AI. 07k E3: abrir el año nuevo de la proyección viva (hito de `0.29.0 · M7 q`, ficha `docs/modulos/07k-proyeccion-continua.md`, §4.5, §5.6, §6 «Hito E3» y «Cambios respecto a la especificación (E3)»)

Contexto: cuando se publique enero de 2027, Vector2 ofrece abrir la proyección 2027–2028. Calcula la nueva con enero ya real, hereda las decisiones de 2027 de la viva de hoy y, al confirmar, la nueva pasa a ser la que lee Compras; la de hoy queda como foto «Cierre 2026–2027». Como el paso cambia lo que lee Compras, **la prueba completa se hace en un entorno de pruebas con una carga de enero inventada, antes de la real**. En producción solo se comprueba que hoy no se ofrece nada.

**Prerrequisitos.** La `0056` aplicada en Vector2 y la `0.29.0 · M7 q` publicada. Para la parte 2: un entorno de pruebas aparte de producción (proyecto Supabase de pruebas o rama de base, N5 de `docs/pruebas/plan-integral.md`; **lo decide Javier y todavía no existe**) con la `0000` a la `0056`, la `0.29.0` publicada contra él, una viva 2026–2027 hecha con el paso (`pasar_a_proyeccion_viva`) y algunas decisiones de 2027 en ella. **La parte 2 solo se puede hacer desde el 1 de febrero de 2027:** Venta y stock publica meses terminados, así que enero no cuenta antes. La ventana es del 1 de febrero a la publicación real de enero (previsiblemente a mediados de febrero). Sesiones de admin, planner, gerente de compras y comprador.

### Parte 1. En producción, en cuanto se publique: no se ofrece nada

**Solo lectura.**

1. **Sin barra.** Como admin, planner y gerente de compras: Planificación → Proyección e Inicio no muestran la barra «Año nuevo». La cabecera de la viva, los chips y Fotos se ven como en la sección AH.
2. **Enlace a mano.** Abrir `/planificacion/proyeccion?accion=abrir_anio`: si aparece el modal «Abrir 2027–2028», dice «La proyección 2027–2028 se abre cuando se publique enero de 2027.» y «Ver qué pasa» está deshabilitado. Cerrarlo sin tocar nada.

### Parte 2. En el entorno de pruebas, con enero de 2027 inventado

**Escribe solo en el entorno de pruebas**: los pasos marcados **(escribe)** nunca se hacen en producción.

3. **(escribe) Publicar enero inventado.** En el entorno de pruebas, Venta y stock: cargar y publicar una carga de enero de 2027 con cifras inventadas.
4. **La barra aparece.** Proyección e Inicio muestran «Ya se publicó enero de 2027: abre la proyección 2027–2028.», la aclaración de que Compras, Huecos y la Mesa siguen con la 2026–2027 y el botón «Abrir 2027–2028». El comprador no la ve. En Inicio, el botón lleva a Proyección con el modal abierto.
5. **(escribe) «Ver qué pasa».** El pie dice que está preparando la vista previa y cuánto lleva; el modal no se cierra mientras calcula (puede pasar de un minuto). Al terminar: cuántas decisiones de 2027 se heredan con la misma cifra, las que no agrupadas por motivo en palabras, las que quedan bajo lo vendido en enero (aviso, no bloqueo), los avisos del cálculo y que la viva pasará a la foto «Cierre 2026–2027». Comparar dos o tres heredadas con su cifra en la viva.
6. **Compras no cambia todavía.** Cerrar el modal sin abrir. Compras › Flujo y Huecos siguen leyendo la 2026–2027 (línea de origen); Proyección sigue abriendo la viva y la proyección en preparación no aparece para editar.
7. **(escribe) Una decisión en el medio.** En la viva, cambiar una fila de 2027 de prueba. Volver a «Abrir 2027–2028» → «Ver qué pasa»: la vista previa se recalcula y la fila cambiada se hereda con la cifra nueva.
8. **La casilla manda.** «Abrir» está deshabilitado hasta marcar «Entiendo que Compras pasará a la proyección nueva (2027–2028)».
9. **(escribe) Abrir.** Marcar la casilla y «Abrir»: «Listo: la proyección 2027–2028 es la viva y Compras ya la lee. La anterior quedó en Fotos como «Cierre 2026–2027».». Proyección abre la 2027–2028; la barra ya no está.
10. **Después del pase.** Fotos lista «Cierre 2026–2027» y abre en solo lectura. El Flujo dice «Proyección 2027–2028 · datos hasta ene-27…». Una decisión heredada tiene en la nueva la misma cifra que tenía en la foto de cierre. El Seguimiento y la Aprobación de dirección abren sin errores.
11. **Mesa.** La Mesa dice «Escribe en: Proyección 2027–2028». (Escribir una lámina solo si Javier lo autoriza, también en pruebas.)
12. **Repetir.** Volver a `/planificacion/proyeccion?accion=abrir_anio`: el modal dice que la 2027–2028 ya está abierta y no ofrece abrir nada.

**Al terminar.** El entorno de pruebas queda con la 2027–2028 viva; no se deshace. En producción no se hizo nada.

Además, en cada paso: la versión del pie del menú es **0.29.0 · M7 q** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** que la vista previa le dice lo suficiente para decidir (en especial las no heredadas y las que quedan bajo lo vendido), que el nombre «Cierre 2026–2027» le sirve, y la fecha en que abrirá el año real, después de publicar enero.

## AJ. Tanda 3 de UX: filtros que viajan en Compras y menú por rol (hito de `0.30.0 · UX 3`, ficha `docs/modulos/ux3-filtros-y-menu.md`, §14 y §16 «Cambios respecto a la especificación»)

Contexto: los filtros de Huecos, Flujo y Registro de compras son los mismos y te acompañan de una pantalla a otra. El Registro muestra lo esencial y guarda el resto en «Más filtros». El menú se pliega por bloques. Sin migración. **Solo lectura.**

**Prerrequisitos.** La `0.30.0 · UX 3` publicada (sin migración); usuarios de prueba: comprador C1 responsable de una combinación género × mundo, comprador C3 sin combinaciones, gerente G con una combinación, planner P y tu admin A.

### AJ-A. Menú (pasos 1 a 6)

1. **Menú del admin.** Entrando como A por primera vez en este navegador:
   - Inicio sin título; Compras y Planificación abiertas; Maestros y Administración plegadas, con su número al lado.
   - Planificación tiene los subtítulos «Decidir», «Proyección» y «Datos».
   - No está «Migración del prototipo».
   - Plegar Compras y recargar: sigue plegada.
2. **Menú del resto.**
   - Como P: Planificación abierta, Compras plegada, sin Administración.
   - Como G: Compras abierta, Planificación y Maestros plegadas, Administración con Usuarios y Aprobadores de compras.
   - Como C1: Inicio, Compras abierta y Maestros plegado con Árbol, Responsables y Precios objetivo, sin subtítulo.
   - Cerrar sesión como C1 y entrar como P en la misma pestaña: P ve su propio menú, no el de C1.
3. **Se abre donde estás.** Como A, con Maestros plegado, abrir por URL `/maestros/tiendas`: Maestros se despliega y «Tiendas y aperturas» queda marcada.
4. **Teclado.** Con Tab se llega a los títulos de bloque; Enter y Espacio los pliegan y despliegan; plegado, Tab salta sus entradas.
5. **Migración del prototipo.** Como A, en Mesa de decisión anual › Láminas está el enlace «Migración del prototipo (una vez)» y abre la pantalla de siempre, sin desplegar ningún bloque del menú. Como G o P, el enlace no está y la URL `/administracion/mesa-importar` los devuelve a Inicio.
6. **Mismo orden y mismo texto.** «Mis…» va primero en Huecos, Flujo, Registro, Viajes, Embarques, Por cerrar y Responsables. En Aprobación de dirección, Mesa, Seguimiento y Revisión de estacionalidad por línea el botón dice «Quitar filtros».

### AJ-B. Filtros (pasos 7 a 16)

7. **Huecos → Flujo con filtros.** Como C1, Huecos abre en «Mis líneas» (primero a la izquierda). Elegir un género, un mundo y «Falta», sin tocar «Próximos meses». Pulsar «Flujo mensual»: el Flujo abre con «Mis líneas», ese género, ese mundo y «Mostrar solo: Falta». Volver con «Huecos»: los mismos filtros.
8. **Otros meses.** En Huecos, poner «Próximos meses» en un valor distinto del de Parámetros y «Falta»: junto a «Flujo mensual» aparece el aviso de que en el Flujo «Falta» se mide a N meses. Pulsarlo: el Flujo abre con género y mundo, pero sin «Mostrar solo: Falta».
9. **Por el menú.** Con filtros en el Flujo, pulsar «Registro de compras» en el menú: abre con «Mis compras», el género y el mundo (como etiquetas encima de la tabla). Pulsar «Viajes y embarques»: abre sin esos filtros. Pulsar «Flujo mensual» estando en el Flujo: abre limpio.
10. **Un filtro sin filas no se pierde.** En el Registro, elegir una línea que no tenga tarjetas en Huecos y pulsar «Huecos» en el menú: Huecos dice «Ninguna tarjeta con ese filtro» y el selector muestra «(sin filas en esta pantalla)», sin decir que el filtro no existe. Volver por el menú al Registro: la línea sigue puesta.
11. **Ver flujo y volver.** En Huecos filtrado, «Ver flujo» de una tarjeta abre la fila; «← Volver a la lista» vuelve a la lista del Flujo con los mismos filtros.
12. **Registro compacto.** Como A, en Registro de compras:
    - Sobre la tabla solo hay los chips de etapa, Buscar, Proveedor, Viaje activo (con «?» que explica qué es) y «Más filtros».
    - Abrir «Más filtros», elegir una marca y «Por confirmar», y plegar: el botón dice «Más filtros (2)» y encima de la tabla están «Marca: … ×» y «Por confirmar ×».
    - La «×» de la marca la quita sola.
    - La primera compra se ve sin bajar en una laptop.
13. **Mis compras.**
    - Como C1, el Registro abre en «Mis compras» y solo muestra compras con líneas de su combinación; el conteo dice «… · solo mías». «Todas» muestra el resto.
    - Como C3 y como A no aparecen esos chips.
    - Como C1, abrir desde Viajes y embarques › Por cerrar una compra que no sea de su combinación y cerrar el detalle: la lista queda en «Todas» y la compra está.
    - En la misma pestaña, cerrar sesión como C1 y entrar como C3: el Flujo y el Registro abren sin chips de alcance y muestran todo.
14. **Quitar filtros.** En cualquiera de las tres pantallas, con filtros puestos y «Mis…» elegido, «Quitar filtros» suelta todo menos «Mis…». En el Registro, además, conserva el orden de la tabla y el viaje, también si estaba «todos los viajes». En Viajes y embarques «Quitar filtros» funciona como antes.
15. **Enlace viejo.** Abrir un enlace guardado de Huecos con el género por nombre (p. ej. `/compras?genero=MUJER&alcance=todas`): abre filtrado y la URL pasa a la forma nueva.
16. **Por aprobar por mí** (solo si hay un aprobador designado con GM; hoy no lo hay, se anota «no aplica»). Con ese usuario, el chip del Registro muestra el mismo número que Inicio, con «, de todas».

Además, en cada paso: la versión del pie del menú es **0.30.0 · UX 3** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** que el menú de cada rol abre lo que esa persona usa, y que pasar de Huecos al Flujo y al Registro ya no obliga a volver a filtrar.

## AK. 07k E2a: Historial, chip «Cambió desde …», Comparar y Plan vivo (hito de `0.31.0 · M7 r`, ficha `docs/modulos/07k-proyeccion-continua.md`, §12.5 y «Cambios respecto a la especificación (E2a)»)

Contexto: la proyección viva ya guardaba cada cambio; ahora se puede leer. El Historial dice quién cambió qué y cuándo, Por línea marca lo que se movió desde la foto de referencia, Comparar enfrenta dos proyecciones nivel por nivel y el Seguimiento suma lo que dice hoy la viva. **Todo es de solo lectura**: todavía no hay botón «Deshacer» en ningún sitio (llega con la E2b, hito AM). Sin migración.

**Prerrequisitos.** La `0.31.0 · M7 r` publicada, la viva existente y al menos una foto mensual (por ejemplo «Foto de nov-26»). Usuarios: planner P, tu admin A y comprador C1. Una laptop con Chrome; el celular, solo para el paso 6. Nombres de la ficha como ejemplo: la viva «Proyección 2026–2027» y la línea DENIM.

### AK-A. Historial (pasos 1 a 5)

1. **Abrir el Historial.** Como P, en Proyección, la cabecera de la viva tiene **Historial** junto a «Guardar foto» y «Fotos». Al abrirlo:
   - Los cambios van del más nuevo al más viejo, cada uno con cuándo, quién (o «Automática»), el tipo y qué movió, con la diferencia por año si la hay.
   - Los chips Todos, Decisiones, Lotes, Cálculo y Fotos filtran la lista. «Mostrar más» trae los siguientes sin repetir ninguno.
   - Ningún cambio tiene botón «Deshacer». Los que no se podrán deshacer dicen por qué, en gris (por ejemplo, un cálculo).
2. **Una decisión que acabas de tomar** (opcional, solo si ibas a decidir algo de todas formas). Decide una fila en Por línea y vuelve a abrir el Historial: tu decisión está arriba, con tu nombre, la fila, el año y la cifra de antes y la de después. Si fue una decisión de tienda con rampa, se ve la rampa de antes y la de después; si reenviaste la misma rampa, dice «rampa sin cambio».
3. **Ir al lote.** En un lote (Lotes), «*n* filas · se ve en su lote» e **Ir a su deshacer**:
   - Si es una aprobación en bloque o una corrección de cola larga, abre la pestaña Aprobación de Proyección con ese lote abierto en su historial, sin buscarlo.
   - Si es una escritura de la Mesa, abre la Mesa con el historial de escrituras y esa escritura resaltada.
4. **Historial de una foto.** Abrir una foto desde «Fotos» (`?foto=`): la banda de solo lectura tiene **Historial**, con lo que pasó hasta la foto. Los lotes dicen **Ver su lote** y no hay nada que deshacer.
5. **Historial de una fila.** En Por línea, abrir el detalle de una fila que haya cambiado:
   - La sección **Historial** lista sus cambios con antes → después (cifra y cómo: «Propuesta aceptada», «A mano», «Escalada», «Sin decidir») y la nota. En una fila de tienda, los cambios del total de la tienda van aparte.
   - **En las fotos** dice cómo estaba la fila en cada foto del año, o «no estaba».

### AK-B. Chip y «Ver cambios» (pasos 6 y 7)

6. **Chip «Cambió desde …».** En Por línea, las filas cuyo vigente cambió desde la foto de referencia llevan «Cambió desde nov-26»; las que no estaban en la foto, «Nueva desde nov-26». Un clic o un toque en el chip abre «nov-26: antes → hoy: después». El recuadro se lee entero, partido en líneas, sin salir cortado por la celda. En el celular, el chip no ensancha la primera columna. Si una fila que en la foto estaba sin cifra o inactiva sale como «Nueva desde …», anotarlo pero no es un fallo: es una limitación conocida.
7. **Ver cambios.** En la cabecera, al lado de «Desde la foto de …», **Ver cambios** abre Comparar con la foto de referencia (A) frente a la viva (B) y «Solo lo que cambió» encendido. Si la referencia es la viva, no aparece.

### AK-C. Comparar (pasos 8 a 13)

8. **Entrar desde Fotos.** En Fotos, cada foto (y el archivo anterior, si tiene un año en común) tiene **Comparar con la viva**. Marcar dos fotos activa **Comparar dos fotos**, con la más vieja como A. Con una sola marcada, o con tres, el botón no se activa. Los selectores de A y B muestran todas las fotos, también las más viejas.
9. **Bajar por niveles.** Desde Total, un clic en una fila baja a Género, Género × mundo, Línea y Fila; las migas de arriba suben. En cada nivel, la suma de las filas da el Total de arriba. Las filas que están en un solo lado dicen «solo en A» o «solo en B»; un nodo inactivo dice «(inactiva)»; si hay algo «Fuera del árbol de hoy», va al final.
10. **Solo lo que cambió, orden y meses.** El interruptor deja solo las filas con diferencia (también las que solo cambiaron el reparto en meses). Las columnas se ordenan; por defecto, lo que más cambió arriba. Al elegir una fila se ven sus doce meses de A y de B, en gráfico y en tabla.
11. **Excel.** «Descargar Excel» baja una hoja «Comparar» con lo que se ve (A, B, Δ u, Δ % y los 24 meses), el total y qué eran A y B. Las cifras son las de la pantalla.
12. **Enlace y tiempos.** Copiar la URL y abrirla en otra ventana: sale la misma comparación (A, B, año, nivel y «Solo lo que cambió»). La primera vez que se compara una foto puede tardar uno o dos segundos; repetirla es casi inmediato. Anotar cualquier espera de más de 3 s.
13. **Desde Aprobación de dirección.** Si la comparada del tablero es la foto de la última aprobación, aparece **Ver qué cambió desde lo aprobado**, que abre Comparar con esa foto frente a la viva. Si no hay aprobación con foto, el enlace no aparece. Nada más cambia en el tablero.

### AK-D. Seguimiento (paso 14)

14. **Plan vivo.** En Seguimiento, con una foto como referencia, la columna **Plan vivo** sale a la derecha de «Plan anual»: la cifra de la viva y, debajo, la diferencia con la referencia. Tocar el rótulo abre su explicación, entera. Al elegir la viva como referencia, la columna desaparece. Elegir un nodo con una decisión reciente en la viva: la diferencia cuadra con lo que se movió.

**Con los tres roles.** Como A: lo mismo que P. Como C1: Proyección, Fotos, Comparar (también pegando la URL `/planificacion/proyeccion/fotos/comparar`) y Seguimiento siguen sin abrirse.

Además, en cada paso: la versión del pie del menú es **0.31.0 · M7 r** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** que el Historial cuenta lo que pasó con palabras que entiendes, y que Comparar responde «qué cambió desde el cierre del mes» sin bajar dos Excel.

## AL. Tanda 5 de UX: kit y accesibilidad (hito de `0.30.1 · UX 5`, ficha `docs/modulos/ux4-kit-y-accesibilidad.md`, §14 y §16 «Cierre»)

Contexto: en Proyección, el encabezado, la primera columna y los totales quedan a la vista al recorrer la Matriz y Por línea; el Flujo y el Registro suman al pie; las pestañas y la lista de Etapa se mueven con las flechas; las definiciones se abren con un toque; en el celular, el ☰ mide 44 px, la matriz de una fila deja más sitio a los meses y el Registro se ve en tarjetas. Sin migración ni rutas. **Solo lectura.** La sección AK es la de la E2a de 07k.

**Prerrequisitos.** La `0.30.1 · UX 5` publicada; usuarios de prueba: comprador C1, planner P y tu admin A. Dispositivos: una laptop (Chrome y, si se puede, Safari), un iPad y un iPhone; VoiceOver para el paso 11. Datos de ejemplo de la ficha: línea DENIM, agrupación VALOR, marca ALFA, proveedor «Proveedor Norte», monedas USD y PEN.

### AL-A. Laptop (pasos 1 a 6)

1. **Matriz de Proyección.** Como P, abrir Proyección › Matriz con todos los géneros desplegados y bajar: el encabezado de dos renglones y la fila Compañía quedan arriba. Desplazar a la derecha: la columna del nombre queda a la izquierda, también en el encabezado.
2. **Por línea.** Abrir una línea con tiendas nuevas:
   - El encabezado queda arriba y los totales (línea, tiendas nuevas y total) abajo, fijos.
   - Desplazar a la derecha: «Agrup. marca» queda fija y el contenido de «meses» de una fila desplegada sigue a la vista.
   - Tabular por las celdas de decisión: ninguna queda tapada por el encabezado ni por el pie. Repetir con las columnas IA a la vista (encabezado de dos renglones) y con los tres renglones del pie.
3. **Compras con totales.**
   - En el Flujo, «Totales por género, mundo y línea» trae al pie una fila «Total · N grupos» (IMI «—»), y la lista del Flujo deja su encabezado arriba al bajar.
   - En el Registro, el pie dice «Total · N compras», con unidades, recibidas y costo por moneda; «de ellas N en borrador» si hay borradores, «sin N canceladas» si hay canceladas en la lista y «N sin costo» si alguna compra no tiene costo. Cada texto va en un solo renglón.
   - Con «Mostrar más» el pie no cambia (suma toda la lista filtrada).
   - Tabulando por los enlaces de la columna Compra, ninguno queda bajo el pie y la tabla no salta a la izquierda; tabulando por los botones de ordenar, la tabla no sube.
   - **Primera compra a la vista.** En una laptop de 1366 × 768, sin filtros, la primera fila del Registro queda a 255 px o menos del borde superior (la medida de UX 3, decisión 423).
4. **Pestañas con teclado.** En Proyección: Tab llega a la pestaña activa (una sola parada), ← y → recorren las pestañas sin abrirlas, Enter abre la elegida, Inicio y Fin van a la primera y la última. Lo mismo en el Flujo y en la Mesa.
5. **Etapa con teclado.** En el Registro, «Más filtros» › Etapa: ↓ abre y da la primera casilla, ↓ y ↑ recorren, Espacio marca, Esc cierra y vuelve al resumen; tabular fuera la cierra.
6. **Ayuda.** En el Registro, el «?» de «Viaje activo» abre un recuadro con la explicación sin mover los filtros; Esc o tocar fuera lo cierra. En el detalle de una fila del Flujo, tocar «Saldo por comprar (debe llegar)» abre su definición. Pasar el ratón sin hacer clic no abre nada.

### AL-B. Celular (pasos 7 a 9, en el iPhone)

7. **Menú.** El ☰ se toca con el dedo sin apuntar. En una página larga (el Registro) la cabecera sigue midiendo lo mismo. Al abrir, el foco está en el menú y, con teclado, Tab no sale del menú hacia la página de detrás. Esc o tocar el fondo lo cierra y el foco vuelve al ☰. Tocar un enlace navega sin devolver el foco al ☰.
8. **Matriz de una fila.** En el detalle de una fila del Flujo, la columna de rótulos ocupa poco más de un cuarto de la pantalla, con rótulos cortos («Ingresos», «Posibles (sin OC)»); tocar uno muestra el rótulo completo y su definición. Anotar si la matriz resulta demasiado larga (pregunta 1 de §15 de la ficha).
9. **Registro en tarjetas.** El Registro se ve en tarjetas con número, proveedor, estado, próximo hito, cifras, fecha y número de líneas. «Ordenar por» y el botón «▲ Ascendente» / «▼ Descendente» cambian el orden; «Mostrar más» sigue funcionando; tocar el número abre la compra. Encima de las tarjetas, la línea de totales dice lo mismo que el pie de la laptop.

### AL-C. Teclado a la izquierda, lector, iPad y Safari (pasos 10 a 13)

10. **Foco a la izquierda.** En Por línea, desplazado a la derecha, Mayús+Tab por las celdas de decisión hasta la primera: ninguna queda debajo de «Agrup. marca». Lo mismo en el Registro con la columna Compra. Con Tab hacia delante, a 1024 px de ancho, con los ✓/↺ de «decidido» en parte bajo «Agrup. marca»: la tabla se corre lo justo. En la Matriz con todo desplegado, Mayús+Tab de abajo arriba: ninguna parada queda bajo el encabezado. Probar en Chrome y en Safari.
11. **VoiceOver.** En Proyección › Matriz, al recorrer la fila Compañía (que está en el encabezado) se anuncia su nombre y cada cifra con su columna. Al entrar en la tabla del Registro, la región y la tabla se anuncian con nombres distintos: «Compras (desplazable)» y «Compras».
12. **iPad.** En Proyección › Matriz y en el Registro: el dedo sobre la tabla la desplaza por dentro y, al llegar al final, sigue la página; tocando fuera de la tabla se mueve la página. Abrir «Más filtros» › Etapa y tocar las etiquetas de dos casillas seguidas: la lista no se cierra. Con el menú ☰ abierto, el teclado (si hay) no sale del menú. Anotar si el doble desplazamiento incomoda (pregunta 2 de §15 de la ficha).
13. **Safari.** En el iPhone o el iPad: repetir los pasos 1, 2 (las filas «meses» a la vista al desplazar), 6 y 9; el encabezado y el pie quedan fijos.

**Con los tres roles.** Recorrer los pasos 3, 6 y 9 también como C1 y como A: cada uno ve las mismas cifras que antes y nada nuevo que no viera ya.

Además, en cada paso: la versión del pie del menú es **0.30.1 · UX 5** o posterior y no hay errores en la consola del navegador. **Validación de negocio (Javier):** que en Proyección ya no se pierde la fila ni la columna al recorrer la Matriz, y que el Registro se puede usar en el celular.

## AM. 07k E2b: Deshacer y Rehacer en la proyección viva (hito de `0.32.0 · M7 s`, ficha `docs/modulos/07k-proyeccion-continua.md`, §12.4, §12.5.2 a §12.5.4 y «Cambios respecto a la especificación (E2b)»)

Contexto: desde la `0.31.0` el Historial cuenta cada cambio de la viva; ahora una decisión de fila, de total de tienda o de IA se deshace desde ahí, con una vista previa de qué vuelve a qué, y lo deshecho se puede rehacer. Se escribe todo o nada. Los lotes siguen deshaciéndose en su módulo. Migración `0057`, ya aplicada en Vector2.

**Cuidado: esto escribe en la proyección viva de verdad**, la que leen el Flujo y las compras. Usa filas de prueba que no importen (por ejemplo una línea chica de DENIM) y deja cada una como estaba al terminar: lo más simple es volver a poner la cifra original a mano en Por línea. Anota las cifras de partida antes de empezar.

**Prerrequisitos.** La `0.32.0 · M7 s` publicada y la viva existente con al menos una foto mensual. Usuarios: planner P, tu admin A y comprador C1. Una laptop con Chrome. Para el paso 3, una tienda nueva con total decidido en «Tiendas nuevas y cierres».

### AM-A. Deshacer una decisión (pasos 1 a 4)

1. **Decisión de fila.** Como P, en Por línea, cambia a mano la cifra de una fila de prueba (anota la de antes). Abre **Historial**: tu decisión está arriba con el botón **Deshacer**. Pulsa:
   - La vista previa dice «Se restaura 1 decisión» y la línea «ahora → vuelve a» con la cifra que pusiste y la de antes. Si la fila estaba sin decidir, dice «sin decidir (propuesta de hoy: …)».
   - Abajo, la diferencia por año (por ejemplo «2027 −350 u»).
   - Escribe una nota corta en «Nota (opcional)» y confirma. Sale «Listo: se deshizo. El Flujo y las compras ya leen estas cifras.».
   - En Por línea, la fila volvió a la cifra de antes, y su reparto en meses suma esa cifra.
2. **«Deshecho por …».** En el Historial (se relee solo):
   - Arriba aparece el deshacer, con tu nombre, tu nota y el botón **Rehacer**.
   - Tu decisión original ya no tiene Deshacer y lleva la insignia **«Deshecho por *tu nombre* el *día*»**.
3. **Rehacer.** Pulsa **Rehacer** en el deshacer: la vista previa dice lo contrario (vuelve tu cifra). Confirma: la fila vuelve a tu cifra y el deshacer queda «Deshecho por …». Después, deja la fila como estaba poniendo a mano la cifra original.
4. **Desde el detalle de fila.** En Por línea, abre el detalle de una fila que hayas decidido hoy. En su sección Historial, el último cambio de cada evento que se puede deshacer tiene **Deshacer** (o **Rehacer**) en la columna «Acción»; los demás cambios, no. Pulsa: se abre la misma vista previa. Cancela o ciérrala con Esc: el foco vuelve al encabezado del Historial de la fila, no se pierde al principio de la página. Si confirmas, deshace el evento entero, no solo esa fila.

### AM-B. Total de tienda (paso 5)

5. **Las dos formas de una tienda.**
   - **Reescalar.** En «Tiendas nuevas y cierres», cambia el total de una tienda nueva de prueba (anota el de antes). En el Historial, pulsa **Deshacer** en esa decisión de tienda: la vista previa trae la línea «Total de la tienda» con el total de ahora y el de antes y dice «y se reescalan *n* filas de la tienda». Confirma: el total vuelve y las filas escaladas de la tienda suman lo mismo que antes del cambio; las que fijaste a mano no se mueven.
   - **Mover.** En Por línea, en las filas de esa tienda (la apertura de la línea), fija a mano una fila: el aviso dice el total de la tienda ya movido. En el Historial, **Deshacer** esa decisión: la vista previa dice la fila con su cifra de antes y «el total de la tienda vuelve a …; las demás filas no cambian». Confirma y comprueba las dos cosas.
   - Si la decisión de tienda cambió la **rampa**, no tiene Deshacer: dice en gris por qué y cuál era la rampa de antes. Si reenviaste la misma rampa, sí se puede deshacer.

### AM-C. Lo que no se puede restaurar (pasos 6 y 7)

6. **Un evento con cosas no restaurables.** Decide a mano una fila de prueba (cifra B) y, enseguida, vuelve a decidirla con otra cifra (C). En el Historial, pulsa **Deshacer** en la **primera** decisión (la de B):
   - La vista previa la pone en «No se puede restaurar 1», con el motivo **«Cambió después»** y quién y cuándo la dejó así (tú, hace un momento).
   - Como no queda nada más, dice «Nada que deshacer: todo cambió después.» una sola vez y el botón de confirmar queda deshabilitado.
   - Si el evento hubiera tocado más cosas, lo restaurable se lista arriba y lo que no, abajo con «Esto se queda como está; lo demás sí vuelve.».
   - Deja la fila como estaba.
7. **Un lote.** En el Historial, chip **Lotes**: un lote (aprobación en bloque, cola larga o escritura de la Mesa) no tiene Deshacer; tiene **Ir a su deshacer**, que abre ese lote en su historial (pestaña Aprobación) o esa escritura en la Mesa. No deshagas el lote: basta con ver que llega al lugar correcto.

### AM-D. Dónde no aparece (pasos 8 y 9)

8. **Desde una foto.** Abre una foto desde «Fotos» y su **Historial**: no hay ningún botón Deshacer ni Rehacer, aunque veas las mismas decisiones que en la viva.
9. **El comprador.** Como C1, Proyección sigue sin abrirse (tampoco pegando `/planificacion/proyeccion` en la barra), así que no ve el Historial ni los botones.

**Con los tres roles.** Como A, repite el paso 1 con otra fila de prueba: lo mismo que P. Como C1, el paso 9.

Además, en cada paso: la versión del pie del menú es **0.32.0 · M7 s** o posterior y no hay errores en la consola del navegador. Si en algún momento sale «La proyección cambió mientras se deshacía. No cambió nada», anótalo con la hora: la vista previa se repite sola y no es un fallo, salvo que se repita sin que nadie más esté trabajando. Tras deshacer, la pestaña abierta se recarga y se pierde la búsqueda de Por línea; es conocido. **Validación de negocio (Javier):** que la vista previa te deja claro qué vuelve, qué no y por qué antes de confirmar, y que deshacer una decisión equivocada te ahorra rehacerla a mano.

## AN. UX 6: carga y errores, Compras en el celular y pestañas en la URL (hito de `0.32.2 · UX 6`, ficha `docs/modulos/ux6-carga-celular-maestros.md`, §6.3 y «Cambios respecto a la especificación»)

Contexto: al cambiar de pantalla se ve al instante la forma de lo que viene, también dentro de la misma sección; tablas y tarjetas cargan con esqueleto; si algo falla al pintar hay una pantalla propia con «Reintentar»; una URL que no existe tiene su página; las pantallas no vuelven a esperar el árbol, las marcas ni las tiendas que acaban de leer; en el celular, la lista del Flujo y las entregas de una compra se ven en tarjetas; en Maestros y otras pantallas, la pestaña queda en la URL. Sin migración ni rutas. **Solo lectura:** ningún paso guarda nada.

**Prerrequisitos.** La `0.32.2 · UX 6` publicada; usuarios de prueba: comprador C1 (con GM asignados), planner P y tu admin A. Dispositivos: una laptop con Chrome (y Safari si se puede) y un iPhone. Datos de ejemplo: línea DENIM, agrupación VALOR, marca ALFA, proveedor «Proveedor Norte» (o el que tengas de prueba).

### AN-A. Carga y errores (laptop, pasos 1 a 6)

1. **Cambiar de pantalla.** Como P, desde el menú ir de Inicio a Registro de compras y, **dentro de Compras**, del Registro al Flujo mensual y a Viajes y embarques; después a Proyección y, dentro de Maestros, de Árbol de producto a Catálogos: al hacer clic, la pantalla muestra al instante su forma en gris (título, barra y tabla o tarjetas) y luego los datos, sin que la página salte. Anota si alguna se queda en gris más de 3 s o si en algún cambio la pantalla vieja se queda quieta sin señal.
2. **Misma pantalla, otro elemento.** En el Registro, abre una compra y vuelve; en el Flujo, abre una fila y vuelve; en Tiendas y aperturas, cambia de pestaña: **no** aparece la forma en gris de toda la pantalla.
3. **Primera carga de una tabla.** Al entrar por primera vez al Registro, la tabla muestra renglones grises mientras llegan las compras. Al filtrar después, conserva las filas y avisa «actualizando», como antes.
4. **Página que no existe.** Abre `/compras/no-existe`: «No encontramos esta página» con «Volver al inicio», que lleva a Inicio.
5. **Pantalla de otro rol.** Como C1, pega en la barra `/maestros/agrupacion-gmle`: un aviso breve, «Esta pantalla no está disponible para tu rol. Volviendo al inicio…», con el menú a la vista, y luego Inicio. Nunca una pantalla en blanco.
6. **Pantalla de error.** No se puede forzar en producción (QA la probó). Si durante el hito aparece «Algo falló al mostrar esta pantalla», anota el «Código» si lo muestra, pulsa «Reintentar» y di si se recuperó. Nunca debe verse un texto técnico en inglés.

### AN-B. Catálogos sin esperar (laptop, pasos 7 y 8)

7. **Ida y vuelta.** Como C1, abre el Registro, pasa al Flujo y vuelve al Registro en menos de dos minutos: los filtros de género, mundo, línea y marca están listos al instante, sin «…».
8. **Cambio de usuario.** Como P, abre el Registro; cierra sesión; entra como C1 **en la misma pestaña** y abre el Registro: todo funciona y C1 no ve nada que no viera antes. QA comprobó aparte que no se reutiliza nada de P.

### AN-C. Celular (iPhone, pasos 9 a 11)

9. **Flujo en tarjetas.** Como C1, Compras › Flujo mensual: la lista se ve en tarjetas con la fila (enlace), el estado en texto, IMI con su flecha, saldo por comprar, en camino y stock con el CD; posibles y por confirmar solo aparecen si no son cero. «Ordenar por» y «▲ Ascendente» / «▼ Descendente» cambian el orden; «Mostrar más» sigue; tocar la fila abre su detalle. Nada obliga a desplazar en horizontal.
10. **Entregas de una compra.** Abre una compra con entregas: cada entrega es una tarjeta con mes, estado, unidades, recibidas y pendiente; si C1 puede asignar embarque o confirmar ingreso, el botón ocupa el ancho abajo de la tarjeta. **No lo pulses.** Los ingresos confirmados, también en tarjetas.
11. **Registro.** Las tarjetas del Registro siguen como en la AL (paso 9).

### AN-D. Pestañas en la URL (laptop, pasos 12 a 16)

12. **Recargar.** Como P, en Maestros › Marcas y agrupaciones abre «Marcas relevantes por GML» y recarga: sigue en esa pestaña. Lo mismo en Tiendas y aperturas («Calendario»), Árbol de producto › Catálogos («Mundos»), Agrupaciones de estacionalidad («Faltantes»), Revisión de estacionalidad por línea (otra pestaña, con una agrupación elegida: sigue elegida), Carga de venta y stock («Cargas por mes») y, como A, Motor de IA («Uso»).
13. **Responsables.** Como C1, en Responsables género-mundo elige «Todas» y recarga: sigue en «Todas», no vuelve a «Mis combinaciones».
14. **Atrás.** En Tiendas y aperturas, pasa de «Tiendas» a «Calendario» y a «Importar»; Atrás vuelve a «Calendario» y luego a «Tiendas».
15. **Compartir.** Copia el enlace de Compras › Proveedores › «Proveedor Norte» › «Historial» y ábrelo en otra pestaña (también como C1): abre ese proveedor en «Historial». Atrás vuelve a la lista.
16. **Enlaces de siempre.** Desde el Árbol, el enlace a las marcas relevantes de un nodo y el de faltantes de estacionalidad abren lo mismo que antes; desde Usuarios, el enlace a los responsables de una persona abre la matriz filtrada por ella.

**Con los tres roles.** Repite 1, 7 y 9 como A: nada nuevo que no viera ya.

**Valores por defecto que confirmar** (ficha §11; se construyó con ellos mientras estabas de feriado): una línea, marca o tienda nueva puede tardar hasta 2 minutos en verse en otra sesión (en la misma pestaña, al instante); proveedores y viajes no se guardan; Totales por grupo, «Nueva compra» y la edición de líneas siguen sin tarjetas en el celular; Atrás vuelve a la pestaña anterior; la pantalla de error manda avisar «al administrador» y muestra el código de Next.

Además, en cada paso: la versión del pie del menú es **0.32.2 · UX 6** o posterior y no hay errores en la consola. **Validación de negocio (Javier):** que la app ya no parece colgada al cambiar de pantalla, que el Flujo y una compra se pueden usar en el celular, y que en Maestros el enlace abre la misma pestaña.

## AO. UX 7: cifras, fechas, botones del kit y ayuda en contexto (hito de `0.32.3 · UX 7`, ficha `docs/modulos/ux7-cifras-botones-ayuda.md`, §6.3, §11 y «Cambios respecto a la especificación»)

Contexto: en Compras las cifras van en la letra normal con dígitos alineados y las fechas se escriben siempre «01-dic-26»; los «Volver» y los botones que llevan a otra pantalla son del kit; las pantallas con párrafo largo muestran una frase y «¿Cómo se lee esta pantalla?»; varias definiciones que solo salían pasando el ratón ahora se abren con un toque. Ningún texto cambió de palabras. Sin migración ni rutas. **Solo lectura:** ningún paso guarda nada (los Excel se bajan, no se suben).

**Prerrequisitos.** La `0.32.3 · UX 7` publicada; usuarios de prueba: comprador C1 (con GM asignados), planner P y tu admin A. Dispositivos: una laptop con Chrome (y Safari si se puede) y un iPhone. Un Excel de compras y uno de embarques bajados con la `0.32.2 · UX 6`, para comparar. Datos de ejemplo: línea DENIM, agrupación VALOR, marca ALFA, proveedor «Proveedor Norte», embarque 261101 (o los que tengas de prueba).

### AO-A. Cifras y fechas (laptop, pasos 1 a 5)

1. **Registro de compras.** La columna Fecha dice «01-dic-26» (antes «2026-12-01»); el próximo hito, «18-nov-26 · …» con el año. Ya no aparece un globo con la fecha al pasar el ratón por el próximo hito.
2. **Detalle de una compra.** «Creada por … · 14-oct-26 10:02», la línea de tiempo, las recepciones y el historial, todo con la misma forma.
3. **Viajes y embarques.** Una tarjeta (la mini línea con «04-dic-26» debajo de cada punto, en un solo renglón y sin pisar a la vecina, también en el celular), el detalle de un embarque, «Fechas del embarque» y «Por cerrar»: misma forma. Los avisos que escribe el sistema pueden decir «el 04-dic» sin año: es lo esperado (pregunta 3). Como P, en el Flujo mensual, abre «Parámetros» (no guardes): «Último cambio» muestra el día de Lima (antes, un cambio hecho después de las 19:00 salía con el día siguiente).
4. **Excel.** Baja el Excel de Compras y el de embarques: las fechas siguen siendo fechas de Excel, como antes. Compáralos con los de la versión anterior.
5. **Cifras.** En el Flujo (matriz de totales y lista), Totales por grupo y el Registro: los números alinean por la derecha y las columnas se ven algo más angostas; los códigos (compra, OC, embarque) siguen como antes. Di si prefieres la letra de antes en la matriz del Flujo (pregunta 1).

### AO-B. Botones (laptop y celular, pasos 6 y 7)

6. **«Volver».** En el Flujo (abre una fila), el Registro (una compra, Importar y, desde un hueco, «Volver al hueco»), un embarque, un viaje, Nueva compra, un proveedor, el detalle de una curva, Marcas al barrer, un GM de la propuesta con IA y una lámina de la Mesa en el celular: el mismo texto de siempre; con Tab, un anillo azul alrededor; en el celular, un poco más alto (44 px). «Volver» de Nueva compra con cambios sin guardar sigue preguntando «¿Salir sin guardar?» (responde «Seguir editando»).
7. **Botones que llevan a otra pantalla.** «Huecos» y «Flujo mensual» en sus cabeceras, Árbol › Catálogos, la cabecera de Proyección, los dos de Aprobación de dirección, «Ajustar» en Seguimiento, «Ir a Proyección» en Seguimiento cuando no hay plan cerrado, y «Comparar dos fotos» y «Volver a Proyección» en Fotos: se ven como los demás botones y tienen el anillo de foco. Los enlaces de cada foto en las listas de Fotos se ven igual que antes.

### AO-C. Explicación plegada (pasos 8 y 9)

8. **Huecos.** Bajo el título, una sola frase y «¿Cómo se lee esta pantalla? ▸». Tócalo: aparece el resto del texto de siempre. Recarga: sigue abierto. Ve a Proveedores: ahí está cerrado (cada pantalla recuerda lo suyo). Vuelve a Huecos: abierto. En el celular también. En Safari en modo privado funciona igual, pero no recuerda.
9. **Las demás:** Proveedores; Proyección, Seguimiento, Aprobación de dirección, Curvas, Marcas al barrer y Comparar proyecciones; Intercompany, Marcas y agrupaciones y Precios objetivo; Aprobadores y Motor de IA (como A). Recorre al menos Proyección, Seguimiento, Marcas y Motor de IA. Ningún texto cambió de palabras, solo se pliega. El Flujo, la Mesa, las Fotos y la Revisión por línea **no** se pliegan todavía: su primera frase es casi todo el párrafo (pregunta 14). Anota en cuáles la primera frase te parece demasiado larga para quedar sola (pregunta 7).

### AO-D. Definiciones con un toque (celular y laptop, pasos 10 a 12)

10. **Flujo.** Toca «falta», «quiebre» y «exceso» en la leyenda sobre la tabla, y el encabezado «Posibles» (también con la tabla desplazada, con el encabezado fijo): se abre un recuadro con su definición; tocar fuera o Esc lo cierra. En el detalle de una fila, toca el sello de señal.
11. **Compra y llegadas.** En el detalle de una compra con «Sin aprobación», toca el sello. En las llegadas del Flujo, junto al chip de lo que llega fuera del horizonte hay un «?»: tócalo y se abre la misma explicación que el chip da al pasar el ratón; el chip sigue filtrando como antes (pregunta 13).
12. **Planificación.** En la Matriz de Proyección, toca los encabezados («Venta a la fecha», «Var.», «Crec. sobre … corregido», «Crec. sobre … real», «Meta …», «Desvío frente a la meta»); en Por línea, «Crec.»; las columnas de la IA si se ven; en el puente de Aprobación de dirección, un paso y, si aparece, el sello «diferencia»; en Curvas, los encabezados de Años del Niño, Candidatas y Composición («EAT vs resto» sin mayúsculas, como sus vecinos). Con el ratón ya **no** salen globos en esos sitios: se abren con clic. «Plan vivo» en Seguimiento ahora va con subrayado punteado (pregunta 11).

### AO-E. Lo que no cambió (paso 13)

13. En las filas de la lista del Flujo y del Registro, los avisos siguen mostrando su explicación al pasar el ratón, y un botón deshabilitado sigue diciendo por qué en su globo. También siguen con globo los estados de los hitos en la línea de tiempo de una compra y las tarjetas de Factores (se repiten por hito o por factor). En el desglose de Dirección, la fila que ya tiene su definición escrita debajo deja de repetirla en un globo. Es lo esperado (preguntas 9 y 10).

**Con los tres roles.** Repite 1, 8 y 10 como P y como A: nada nuevo que no vieran ya, salvo la forma.

**Valores por defecto que confirmar** (ficha §11; se construyó con ellos). Las que más importan para cerrar el hito son la **1, 2, 6, 8, 13 y 14**:

- **1. Cifras en la matriz del Flujo:** letra normal con dígitos alineados en todo Compras, también en la matriz densa.
- **2. Año en las fechas:** siempre «01-dic-26», también en el año en curso (en la mini línea, 10 px en celulares de menos de 360 px).
- 3. Avisos que escribe el sistema («Debía ocurrir el 04-dic…»): se quedan como están, sin año.
- 4. Planificación y Maestros: llevar `num` y la fecha corta al resto de la app en una tanda corta tras este hito.
- 5. «Volver» de Planificación: cada uno conserva su aspecto (con o sin borde); solo pasaron al kit.
- **6. Explicación plegada:** cerrada para todos de entrada, recordada por pantalla y navegador (quien comparte computadora comparte también esto).
- 7. Poda de textos: no se tocó ningún texto; acortar primeras frases sería una sesión corta contigo.
- **8. Importadores:** sus descripciones quedan como están (ni plegadas ni reescritas en 3 pasos).
- 9. Definiciones repetidas en cada fila: siguen como globo del ratón; la definición está en el encabezado o la leyenda.
- 10. Motivo de un botón deshabilitado: sin cambios (en el celular no se ve; mostrarlo como texto sería otra tanda).
- 11. «Plan vivo» en Seguimiento: con subrayado punteado, como los demás encabezados que se tocan.
- 12. B6 (tarjetas de Viajes y embarques con datos reales): durante este hito si hay tiempo; si no, aparte.
- **13. Chip «fuera del horizonte»:** conserva su globo y gana un «?» al lado que abre lo mismo con un toque.
- **14. Flujo, Mesa, Fotos y Revisión por línea:** no se pliegan hasta que acortemos su primera frase contigo.

Además, en cada paso: la versión del pie del menú es **0.32.3 · UX 7** o posterior y no hay errores ni avisos de hidratación en la consola. **Validación de negocio (Javier):** que las fechas y las cifras de Compras se leen mejor, que los botones se ven parejos, y que la explicación plegada y las definiciones con un toque sirven en el celular.

## AP. Fechas del embarque y llegadas en el celular (arreglos `0.32.4` a `0.32.6 · UX 7c`, a partir de las capturas de Javier del embarque 261002)

Contexto: en el iPhone, «Guardar las fechas» quedaba gris y la vista previa salía fuera de la pantalla, así que parecía que no grababa. Desde la `0.32.6` los botones de los tres diálogos que cambian fechas (**Fechas del embarque**, **Por cerrar › Reprogramar** y **Mover la llegada esperada** de una compra) siempre se pueden pulsar: si falta un dato, lo dicen en rojo al pie; con todo completo, el primer toque calcula la vista previa y la trae a la vista, y el segundo aplica. Las fechas del iPhone quedan dentro de su recuadro. Sin migración ni rutas.

**Prerrequisitos.** La `0.32.6 · UX 7c` publicada; usuario de prueba planner P. Dispositivos: un iPhone con Safari (lo principal) y una laptop con Chrome. Un embarque abierto con al menos una compra (Javier dice cuál; **no** el 261002, que lo prueba él).

### AP-A. Fechas del embarque en el iPhone (pasos 1 a 5)

1. **Abrir.** Viajes y embarques → el embarque indicado → «Fechas del embarque». Los campos de fecha caben en su recuadro (no se salen por la derecha) y el texto de la fecha va a la izquierda.
2. **Sin cambios.** Sin tocar nada, pulsa el botón principal: **no** está gris; al pie aparece en rojo «Cambia alguna fecha o marca un hito como ocurrido.» (o el dato que falte). No se guarda nada.
3. **Primer toque.** Cambia una fecha (por ejemplo, Ingreso a stock un día más tarde). Al pie: «Al pulsar «…» verás primero la vista previa; revísala y vuelve a pulsarlo para aplicar.» Pulsa el botón: dice «Calculando…» y luego la pantalla baja sola hasta la vista previa (qué hitos se mueven y cuántas unidades cambian de mes).
4. ✍️ **Segundo toque (solo si Javier lo autoriza en este paso).** Pulsa otra vez: dice «Aplicando…», se guarda y el embarque muestra la fecha nueva. Si Javier no lo autoriza, cierra el diálogo sin aplicar y anótalo como «no ejecutado».
5. **Error a la vista.** Si en algún momento sale un mensaje de error, la pantalla baja sola hasta él. Captura el texto exacto.

### AP-B. Los otros dos diálogos (pasos 6 y 7)

6. **Por cerrar › Reprogramar** (en Viajes y embarques, si hay alguna llegada vencida): pulsa el botón sin elegir fecha → mensaje en rojo al pie; elige una fecha → el primer toque muestra la vista previa y la trae a la vista. **No** pulses el segundo toque salvo ✍️.
7. **Mover la llegada esperada** (detalle de una compra con entregas pendientes): mismo comportamiento. **No** apliques salvo ✍️.

### AP-C. Laptop (paso 8)

8. Repite 2 y 3 en Chrome. Con «Reducir movimiento» activo en el sistema, la pantalla salta a la vista previa sin animación. Con Tab llegas a los dos botones y tienen el anillo azul.

Además, en cada paso: la versión del pie del menú es **0.32.6 · UX 7c** o posterior y no hay errores en la consola. **Validación de negocio (Javier):** que en su iPhone el embarque 261002 por fin graba las fechas.

## AQ. Menú lateral rediseñado y «Nuevo embarque» al asignar (hito de `0.32.7 · UX 8`)

Contexto: el menú cambió de aspecto, pero tiene las mismas opciones, en el mismo orden y para los mismos roles. Ahora cada bloque tiene su color e icono, las entradas cuelgan de su título con una línea, hay animaciones suaves y el pie muestra un avatar con iniciales. En «Asignar a embarque» hay un botón para crear el embarque sin salir del diálogo. Sin migración ni rutas.

**Prerrequisitos.** La `0.32.7 · UX 8` publicada. Usuarios: comprador C1, planner P y tu admin A. Una laptop con Chrome y un iPhone.

### AQ-A. Menú en la laptop (pasos 1 a 7)

1. **Lo mismo de siempre.** Como A, compara con la lista de la sección AJ: Inicio; Compras (6); Planificación con Decidir (3), Proyección (3) y Datos (2); Maestros con Consulta (3) y Configuración (5); Administración (3). Abre cada entrada: todas cargan su pantalla.
2. **Aspecto.** Cada bloque tiene su color: Compras azul, Planificación turquesa, Maestros violeta y Administración gris azulado. Cada uno lleva un icono y una flecha. Al pasar el puntero por una entrada, se pone azul y se corre un poco a la derecha. Al pasar por un título, sube un pelo con una sombra suave. No se mueve nada alrededor y no aparece una barra horizontal.
3. **Activa.** La pantalla abierta se ve con fondo azul claro, en negrita y con una raya azul a la izquierda.
   - Recarga la página: sigue marcada.
   - Pega en la barra la dirección de «Tiendas y aperturas»: Maestros se despliega solo y la entrada queda marcada.
4. **Plegar.**
   - Pliega y despliega Compras: se anima.
   - Plegado, muestra cuántas entradas tiene (Maestros 8, Administración 3).
   - Deja Planificación plegado y recarga: sigue plegado.
   - Se pueden tener varios abiertos a la vez.
5. **Teclado.** Con Tab recorres el logo, Inicio, los títulos y las entradas visibles, con un anillo azul. Las entradas de un bloque plegado **no** reciben el foco. Intro en un título lo pliega o despliega.
6. **Pie.** Muestra tus iniciales, tu nombre, tu rol y la versión. «Cerrar sesión» se pone rojo al pasar el puntero. Púlsalo: sales a la pantalla de ingreso.
7. **Altura.** Con la ventana baja, el logo queda arriba y el perfil abajo, y solo la lista de en medio hace scroll. Con una pantalla larga (el Flujo), al bajar la página el menú no se va.

### AQ-B. Roles y celular (pasos 8 y 9)

8. **Roles.**
   - Como C1: Inicio, Compras y Maestros, este sin el subtítulo «Consulta».
   - Como P: sin Administración.
   - Sin entradas nuevas ni de menos respecto a la sección AJ.
9. **iPhone.**
   - El ☰ abre el menú desde la izquierda y deja ver el fondo oscuro a la derecha.
   - Tocar una entrada navega y cierra el menú.
   - El fondo o Esc lo cierran.
   - Las entradas miden al menos 44 px.

### AQ-C. «Nuevo embarque» al asignar (pasos 10 a 12)

10. Como P, en Viajes y embarques → Sin agrupador, marca entregas y pulsa «Asignar a embarque…». Junto a «Embarque de destino» está el botón **Nuevo embarque**.
11. ✍️ **(solo con el «sí» de Javier en este paso)** Pulsa «Nuevo embarque»:
    - Se abre encima el formulario de siempre. Si las compras marcadas son de un mismo viaje, viene con ese viaje.
    - Llena el Ingreso CD y guarda.
    - Vuelves al diálogo de asignar, con el embarque nuevo elegido y el texto «Embarque … creado y elegido como destino.». Las marcas y unidades siguen como estaban.
    - No pulses «Asignar» salvo que Javier también lo autorice.
12. En el detalle de un embarque, «Agregar compras» **no** tiene ese botón: el embarque ya está elegido.

### AQ-D. «Nuevo viaje» y vista previa en el celular (pasos 13 a 16, desde `0.32.8 · UX 8b`)

13. En Viajes y embarques → Embarques, «Nuevo embarque»: junto a «Viaje» está el botón **Nuevo viaje**. Con tipo «local» queda deshabilitado.
14. El mismo botón está en: Sin agrupador → marcar entregas → «Asignar a viaje…»; Registro → una compra → «Viaje»; Registro → «Nueva compra», campo Viaje. En «Agregar compras» de un viaje **no** aparece.
15. ✍️ **(solo con el «sí» de Javier)** Pulsa «Nuevo viaje» en uno de ellos, llena el formulario y guarda: vuelves al formulario de fondo con lo que habías escrito, el viaje nuevo elegido y el texto «Viaje … creado y elegido.». No guardes el formulario de fondo salvo que Javier lo autorice.
16. Con ventana de 375 px, abre «Mover entregas» de un embarque, marca algo y calcula la vista previa: los movimientos salen como lista (compra y unidades, línea, «de → a») sin cortarse ni desplazarse a lo ancho. Con ventana ancha sale la tabla.

Además, en cada paso: la versión del pie del menú es **0.32.7 · UX 8** o posterior (**0.32.8 · UX 8b** para AQ-D) y no hay errores en la consola. **Validación de negocio (Javier):** que el menú se ve como la maqueta y se sigue usando igual, y que ya puedes crear el embarque desde «Asignar a embarque».

## AR. Inicio con pendientes y cobertura de líneas (hito de `0.33.0 · M16`, ficha `docs/modulos/16-inicio-cobertura-lineas.md`, §6.2, §11 y §13)

Contexto: Inicio ya no muestra la lista de módulos. Arriba van los pendientes de cada uno y debajo el tablero «Cobertura de líneas · IMI a 3 meses»: cuántos meses de venta cubre el stock proyectado de cada línea al cierre de cada mes, de dic-26 a dic-27. El IMI es stock fin de mes ÷ venta promedio de los 3 meses siguientes, con banda sana de 4 a 8 (no es el IMI del Flujo, que usa 12 meses). La venta es la de la Mesa de decisión (lo aprobado o, sin decisión, Claudio con ajustes y Benavides), la curva por mes es la de la proyección del Flujo, el stock es el real de nov-26 y las llegadas son las compras registradas. El estado de los módulos pasó a «Acerca de Vector2». Sin migración. **Solo lectura: ningún paso escribe datos, así que esta sección no tiene pasos ✍️** (los parámetros editables son la T3, que no está construida). Si algún paso pareciera pedir que guardes algo, no lo hagas y avisa.

**Prerrequisitos.** La `0.33.0 · M16` publicada. Usuarios de prueba: planner P, comprador C1 responsable de al menos una combinación género × mundo, gerente de compras G con al menos una combinación y tu admin A. Una laptop con Chrome y un iPhone. Ten a mano la Mesa de decisión y el Flujo mensual en otra pestaña para comparar. Las preguntas de la §11 de la ficha se construyeron con su defecto: los pasos marcados **(pregunta n)** le muestran a Javier ese defecto para que lo confirme o lo cambie.

### AR-A. Inicio y «Acerca de» (laptop, como P, pasos 1 a 3)

1. **Orden.** Abre Inicio. Ves, en este orden: «Hola, *nombre*» con tu rol; la salud de la proyección viva; el bloque **Pendientes** con los avisos que haya (compras por aprobar, desvíos, Mesa pendientes, llegadas vencidas) y el botón «Nueva compra»; y debajo «Cobertura de líneas · IMI a 3 meses». Los pendientes aparecen enseguida y la cobertura llega después, con su relleno gris mientras carga. Ya no están las tarjetas de módulos. Anota cuántos segundos tarda la cobertura la primera vez y al recargar.
2. **Acerca de (pregunta 7).** Al pie del menú, pulsa la versión: se abre «Acerca de Vector2» con las tarjetas de módulos de antes. No hay una entrada nueva en el menú.
3. **Explicación.** Bajo el título de la cobertura, una frase y «¿Cómo se lee esta pantalla?» plegado; ábrelo y léelo. Debajo, una línea con el corte (nov-26), «Mesa de decisión 2026», la proyección del Flujo usada, «Sano: 4 a 8 meses», «Promedio de 3 meses» y, si se aplica, el ajuste de Infantil (objetivo, aprobado, Claudio sin decisión y el factor «×…»). **La proyección que nombra es la misma que usa el Flujo** (compárala con la del Flujo mensual).

### AR-B. Indicador (laptop, como P, pasos 4 y 5)

4. **Tabla.** Para dic-26, filas Total, Hombre, Mujer e Infantil, con Líneas, % de líneas y % de venta por banda y «Hasta dic-27». Desde `0.33.4` son cuatro bandas, Quiebre (< 2), Bajo (2–4), Sano (4–8) y Exceso (> 8), y entre Total y los géneros va el bloque «Por comprador» (sección AT); con `0.33.0` a `0.33.3` eran tres, corto (< 4), sano (4–8) y sobrestock (> 8). Los decimales van con punto (por ejemplo «25.0»). Cambia «Indicador de IMI al cierre de» a otro mes: las cifras cambian y la dirección de la página lleva `mes=`.
5. **Compras sin OC (pregunta 1).** «Incluir compras sin OC» viene encendido. Apágalo: el indicador y la grilla se recalculan al instante, sin recargar, y en las líneas con compras sin OC las llegadas bajan.

### AR-C. Grilla (laptop, como P, pasos 6 a 9)

6. **Hombre.** Sin filtros ves el Total, una fila por género y sus subtotales por mundo, plegados (con más de 40 líneas la grilla abre plegada). El filtro «Mundo» dice «Elige un género» hasta que eliges uno. Elige Género = Hombre: Total, subtotales por mundo plegables (▸ / ▾) y, al desplegar uno, sus líneas de mayor a menor venta. Pliega y despliega uno.
7. **Infantil por subgénero.** Elige Género = Infantil: los subtotales se llaman «subgénero · mundo» (por ejemplo «NIÑAS · URBANO») y cada línea cuelga de su subgénero. El filtro se llama «Subgénero · mundo». «Quitar filtros» vuelve a todo.
8. **Colores (preguntas 6 y 9).** Hay 13 columnas de IMI, de dic-26 a dic-27. Pasa el puntero por una celda: sale «*mes*: stock fin de mes … u · venta prom. 3 meses siguientes … u». Los colores siguen la leyenda de debajo (desde `0.33.4`, la misma escala del indicador): rojo bajo 2 (Quiebre), naranja de 2 a menos de 4 (Bajo), verde de 4 a 8 (Sano), rojo rayado sobre 8 o «sin venta» (Exceso); «99+» si es 99 o más y «—» si no hay dato. El color sale del número que se ve: una celda «4.0» es verde aunque el valor exacto fuera 3.96. *Con `0.33.0` a `0.33.3` la escala era otra (rojo bajo 1, ámbar, verde, azul sobre 8); los colores nuevos se recorren en la sección AT.*
9. **Avisos.** Si aparece «*n* avisos de la cobertura», ábrelo: cada aviso dice cuántas unidades y, si va por mes, el reparto. Las compras vencidas con OC llevan «Revisar en «Por cerrar»» (solo para admin, planner y gerente) y las sin OC, «Ir a Registro de compras». Abre uno de los enlaces y vuelve.

### AR-D. Cuadre con la Mesa y el Flujo (laptop, como P, pasos 10 a 13)

10. **Línea aprobada.** Busca una línea con el chip «Aprobada» y pulsa su título: se abre la Mesa en su lámina. Su «Venta Mesa» en Inicio es el total 2027 aprobado de la lámina (tiendas + Benavides) más lo que falta vender de 2026 (cierre 2026 − lo vendido de enero a noviembre). Anota las tres cifras.
11. **Línea sin decisión.** Una línea sin «Aprobada»: su venta 2027 es la propuesta de Claudio con los ajustes guardados más Benavides. En Infantil lleva además el chip «×…» con el factor de la línea de arriba (paso 3).
12. **Stock.** Elige una línea de un solo GML y pulsa «Llegadas» debajo de su título: el Flujo abre en esa línea con su sección de llegadas. El «Stock cierre nov-26» de Inicio es igual al stock de tiendas + CD del Flujo al cierre de nov-26.
13. **Llegadas.** En esa misma línea, las llegadas con OC de Inicio coinciden con las del Flujo **dentro de dic-26 a dic-27 y solo en las filas que el Flujo ubica** (lo que el Flujo pone en «Sin fila» no entra en ninguna línea de Inicio). Con «Incluir compras sin OC» apagado quedan solo las que tienen OC. Si la línea tiene compras sin OC o vencidas, la cifra de «Llega» se puede pulsar: el detalle dice cuánto es con OC, cuánto sin OC y cuánto venía de meses vencidos.

### AR-E. Roles (pasos 14 a 16)

14. **Comprador (como C1; preguntas 2 y 3).**
    - Inicio no muestra la salud de la viva ni «Mesa de decisión: *n* pendientes»; sí «Pendientes» con «Nueva compra».
    - La cobertura abre en **«Mis GM»** (chips «Mis GM» / «Todas») y el indicador dice «· mis GM». Pulsa «Todas»: aparecen todas las líneas.
    - Ves la columna «Venta Mesa» y los chips «Aprobada» y «×…».
    - Pulsa el título de una línea tuya de un solo GML: abre el Flujo en esa línea con sus llegadas (si la línea tiene varios GML, abre el Flujo filtrado por género y mundo).
    - En «Todas», pulsa una línea de otro responsable: abre el Flujo en «Todas», sin la sección de llegadas, y bajo el título de esa línea en Inicio se lee «Las llegadas las ve su responsable.».
15. **Gerente (como G).** Ves la salud de la viva y los pendientes de quien planifica. La cobertura abre en «Mis GM». El título de una línea abre la Mesa; «Llegadas» de una línea de un solo GML que no es suya abre el Flujo en «Todas» (no en «Mis líneas») y con su sección de llegadas.
16. **Admin (como A).** Todo como P. Como C1, en cambio, el aviso de vencidas con OC (si sale) no lleva «Revisar en «Por cerrar»».

### AR-F. Excel (laptop, pasos 17 y 18)

17. **Inicio** (como P y como C1). «Descargar Excel» baja `Cobertura aaaa-mm-dd.xlsx` con tres hojas:
    - `cobertura`: una fila por línea, **todas** aunque tengas filtros o «Mis GM»; columnas Género, Subgénero (llena solo en Infantil), Mundo, Línea, Stock cierre, Llega, Venta Mesa e IMI por mes (números con un decimal, sin tope de 99; «sin venta»; vacío si no hay dato).
    - `indicador`: el mes elegido en pantalla, con todas las líneas.
    - `parametros`: banda, promedio, objetivo de Infantil, llegadas, corte, año de la Mesa, corrida y proyección del Flujo.
18. **Mesa** (como P). En la Mesa de decisión, «Descargar Excel»: el libro trae, además de las hojas de siempre, la hoja `cobertura`.

### AR-G. Celular y enlaces (iPhone, pasos 19 y 20)

19. **iPhone, como C1.** El indicador sale en tarjetas, una por grupo, con su barra de colores. La grilla se desplaza a lo ancho dentro de su recuadro, con la columna Línea fija, y la página no se sale de la pantalla. Chips, interruptor y filtros se tocan sin problema (al menos 44 px).
20. **Dirección con filtros.** En la laptop, como P, filtra (Género = Mujer, un mundo y un mes), copia la dirección y ábrela en otra pestaña: aparecen los mismos filtros.

Además, en cada paso: la versión del pie del menú es **0.33.0 · M16** o posterior y no hay errores en la consola. Si la cobertura tarda más de 4 s en cargar la primera vez, anótalo. **Validación de negocio (Javier):**
- que las cifras de los pasos 10 a 13 cuadran con la Mesa y el Flujo;
- que la proyección del paso 3 es la del Flujo;
- que confirma o cambia los defectos de las preguntas 1 (compras sin OC encendidas), 2 (el comprador ve todas, abriendo en «Mis GM»), 3 (el comprador ve la venta de la Mesa), 6 (13 columnas), 7 (módulos en «Acerca de») y 9 (color según el número que se ve). Si alguna respuesta es «no», se corrige con un parche; la 3 es una constante.

## AS. Las compras sin OC suman en el Flujo, «Excel» en la tarjeta de totales y plantilla de compras (hito de `0.33.2 · M8 j`, ficha `docs/modulos/08j-posibles-suman-en-el-flujo.md`, §8, §10, §11 y «Al construir»)

Contexto: hasta ahora el Flujo mostraba aparte, sin sumarlas, las compras que todavía no tienen OC (negociación, propuesta, aprobación JPA o SA). Desde esta versión **suman por defecto** al stock, al IMI, al saldo por comprar, al exceso y a la señal del Flujo y de Huecos, como ya hacían la Mesa e Inicio. Un interruptor, «Incluir compras sin OC» (el mismo de Inicio), permite ver el flujo solo con OC. «En camino», «Por confirmar», embarques y «Por cerrar» siguen contando solo lo que tiene OC. Además: un botón «Excel» dentro de la tarjeta de totales, y una plantilla Excel de compras con instrucciones y hojas de valores válidos, que también se ofrece desde «Nueva compra». Sin migración. **Solo lectura: ningún paso escribe datos, así que esta sección no tiene pasos ✍️.** En el importador solo se previsualiza: **no pulses «Aplicar»**. Si algún paso pareciera pedir que guardes algo, no lo hagas y avisa.

**Prerrequisitos.** La `0.33.2 · M8 j` publicada. Usuarios de prueba: planner P y comprador C1. Una laptop con Chrome y un iPhone. Javier te dice qué línea usar; la ficha usa HOMBRE · URBANO · ZAPATILLAS con la agrupación VALOR, que tiene dos compras en propuesta (C-000131 y C-000132) que llegan en dic-26. Si esas compras ya tienen OC o se desestimaron, pide a Javier otra fila con compras sin OC y adapta las cifras. Las preguntas de la §10 de la ficha se construyeron con su defecto: los pasos marcados **(pregunta n)** se lo muestran a Javier para que lo confirme o lo cambie.

### AS-A. El interruptor en el Flujo (laptop, como P, pasos 1 a 4)

1. **Versión.** El pie del menú dice `0.33.2 · M8 j`.
2. **Encendido (pregunta 1).** Compras › Flujo mensual, con la línea y la agrupación de la fila elegida. En la barra de filtros de la pestaña Flujo está «Incluir compras sin OC», encendido, con su «?»; ábrelo y léelo. En «Total de las filas mostradas»:
   - Las filas dicen «Ingresos (con OC)» y «Posibles (sin OC) · suman al stock y al IMI»; en dic-26 los posibles muestran las unidades de las compras sin OC (509 en la fila de la ficha).
   - El stock de dic-26 = stock de nov-26 + ingresos (con OC) + posibles − venta.
   - La descripción de la tarjeta termina en «El stock suma los ingresos con OC y las compras sin OC.».
   - Anota el stock, el IMI y la señal de los meses de 2027.
3. **Apagado.** Apaga el interruptor:
   - La dirección de la página lleva `sin_oc=0`.
   - El stock baja en las unidades de los posibles desde dic-26 y la señal vuelve a como estaba antes (en la fila de la ficha, quiebre en 2027).
   - La fila de posibles pasa a gris con «Llegadas posibles (sin OC) · no suman al stock ni al IMI», y la descripción de la tarjeta dice que no suman.
   - «En camino» de la lista **no cambia** entre los dos modos.
   - Pulsa «Quitar filtros»: el interruptor sigue apagado (no es un filtro).
4. **Detalle de la fila.** Enciéndelo y abre la fila:
   - La matriz del detalle cuadra con el paso 2; «Entregas programadas (con OC)» y la fila de posibles en tono normal.
   - «Llegadas de esta fila» muestra las compras sin OC con el sello «posible» y el chip «Posibles (sin OC)» (ya no «no suman»).
   - Vuelve a la lista, apaga el interruptor y abre la fila otra vez: la fila de posibles del detalle sale en gris y el stock sin ellos.

### AS-B. Huecos, «Comprar» y el Registro (laptop, como P, pasos 5 a 8)

5. **Huecos.** Desde el Flujo con el interruptor apagado, pulsa «Huecos»: llega apagado (la dirección conserva `sin_oc=0`) y el interruptor está junto a «Próximos meses». Los filtros caben en una fila en pantalla ancha. Enciéndelo: la tarjeta de la fila elegida muestra un saldo menor o desaparece si las compras sin OC la cubren; apágalo y vuelve el de antes. Cambia de pantalla por el menú entre Huecos y Flujo: el interruptor se conserva. Abre Registro de compras por el menú: la dirección **no** lleva `sin_oc`.
6. **«Comprar» con el interruptor encendido.** Desde el detalle de la fila, pulsa «Comprar»: el recuadro dice «ya descuenta lo con OC en camino y las compras sin OC», lista las compras como «Compras sin OC para esta fila (ya restadas del saldo):» y el renglón fijo del formulario dice «(con lo con OC en camino y las compras sin OC ya descontados)». No aparece la simulación aparte «con posibles». **Sal sin guardar.**
7. **«Comprar» con el interruptor apagado.** Repite con el interruptor apagado: el recuadro vuelve a «ya descuenta lo firme en camino», la lista dice «(no restadas del saldo)» y vuelve la estimación aparte con las compras sin OC (si la fila tiene subflujo de intercompany, solo su total). **Sal sin guardar.**
8. **Textos de las etapas.** Compras › Registro, abre una de las compras sin OC de la fila: la nota de la etapa dice «Propuesta: … Suma en el flujo como compra sin OC.». Si en esa fila hay una compra desestimada, no aparece entre los posibles del Flujo ni del detalle (en ningún modo).

### AS-C. Inicio y Excel del Flujo (pasos 9 a 11)

9. **Inicio.** En Inicio, en la misma línea, con «Incluir compras sin OC» encendido, «Llega» de dic-26 coincide con ingresos + posibles del Flujo. Apágalo en Inicio y pulsa «Llegadas»: el Flujo abre con el interruptor apagado.
10. **Excel de la tarjeta (laptop).** En el Flujo, la tarjeta «Total de las filas mostradas» tiene un botón «Excel» en su cabecera (además del de la página). Púlsalo con el interruptor encendido y luego apagado:
    - En la hoja `FLUJO`, las magnitudes dicen «Ingresos (con OC)» y, en las filas con compras sin OC y en TOTAL, «Posibles (sin OC)». En TOTAL, mes a mes, stock = stock anterior + ingresos + posibles (solo con el interruptor encendido) + reposición − venta.
    - En la hoja `FILTROS`, `compras_sin_oc` dice «suman (con OC y sin OC)» o «no suman (solo con OC)», según el interruptor.
11. **Celular (iPhone, como C1; pregunta 4).** El interruptor se toca sin problema (44 px). La tarjeta de totales tiene su propio «Excel» en la cabecera, fácil de tocar, y descarga el archivo. No hay Excel de una sola fila en el detalle.

### AS-D. Plantilla Excel de compras (laptop, pasos 12 a 15)

12. **Botones en «Nueva compra».** Como P, Compras › Registro › «Nueva compra»: bajo el título, «¿Tienes la compra en Excel?» con «Subir desde Excel» y «Descargar plantilla». Como C1, también aparecen. Escribe algo en la cabecera y pulsa «Subir desde Excel»: pide confirmar porque se pierde lo escrito; cancela. Sin escribir nada, «Subir desde Excel» abre directo «Importar compras».
13. **Descargar la plantilla.** Pulsa «Descargar plantilla» (en «Nueva compra» o en «Importar compras»): baja `plantilla-compras.xlsx`. Ábrelo y revisa las hojas, en este orden:
    - `COMPRAS`: las mismas columnas de siempre (PROVEEDOR, FECHA_COMPRA, REFERENCIA, OC, LINEA_ORDINAL, TIPO, …, VIAJE, EMBARQUE, PAQUETE, NOTA) y una fila de ejemplo. Sin `RECIBIDAS`.
    - `INSTRUCCIONES`: «CÓMO FUNCIONA» en seis puntos y una tabla con una fila por columna de `COMPRAS` (COLUMNA, OBLIGATORIA, QUÉ PONER, FORMATO, EJEMPLO).
    - `GML`, `MARCAS`, `AGRUPACIONES`, `PROVEEDORES`, `DESTINOS`, `VIAJES`, `EMBARQUES` y `PAQUETES`, con valores de hoy y solo lo activo (por ejemplo, una marca desactivada no aparece; `DESTINOS` empieza con CD y DIRECTO).
    - Anota cualquier hoja que falte. Si en pantalla salió el aviso «La plantilla se descargó sin estos catálogos…», anota cuáles nombra.
14. **Texto del importador.** En «Importar compras», la tarjeta «Plantilla y modo» dice que la plantilla trae la hoja `COMPRAS`, una hoja `INSTRUCCIONES` y hojas con los valores válidos.
15. **Importar solo en previsualización.** Llena en `COMPRAS` una compra de prueba de una o dos líneas con valores tomados de las hojas de catálogo (borra la fila de ejemplo). En «Importar compras» (sin «Carga inicial»), súbela y pulsa **«Previsualizar»**: las columnas se reconocen solas y las líneas salen como nuevas, sin omitidas por valores desconocidos. **No pulses «Aplicar».** Sal del importador.

Además, en cada paso: la versión del pie del menú es **0.33.2 · M8 j** o posterior y no hay errores en la consola. **Validación de negocio (Javier):**
- que con el interruptor encendido el Flujo dice lo que espera para la fila de la ficha (las compras en propuesta cubren el quiebre) y que apagado vuelve a lo de antes;
- que confirma o cambia los defectos de las preguntas 1 (el interruptor de Inicio, no un selector «Sumar / No sumar»), 2 (el aviso de exceso al emitir la OC sigue solo con OC), 3 (la Mesa no lleva interruptor), 4 (sin Excel de una sola fila) y 5 (un borrador vencido suma en el primer mes; conviene desestimar los borradores muertos);
- que la plantilla trae lo que necesita para armar una compra sin salir del Excel.

## AT. Una sola escala de IMI y el indicador por comprador en Inicio (hito de `0.33.4 · M16`, ficha `docs/modulos/16-inicio-cobertura-lineas.md`, §14)

Contexto: dos pedidos de Javier del 2026-12-11 sobre Inicio › Cobertura. (1) El indicador, la grilla, la leyenda y el Excel usan ahora **la misma escala** de IMI, de cuatro bandas: **Quiebre** bajo 2 (rojo), **Bajo** de 2 a menos de 4 (naranja), **Sano** de 4 a 8 (verde) y **Exceso** sobre 8 o «sin venta» (rojo **rayado**, para no confundirlo con el quiebre). La banda sale del número que se ve, redondeado a un decimal. (2) El indicador suma un bloque **«Por comprador»** entre Total y los géneros: una fila por responsable de género × mundo, con las mismas columnas. Sin migración. **Solo lectura: ningún paso escribe datos, así que esta sección no tiene pasos de escritura.** Si algún paso pareciera pedir que guardes algo, no lo hagas y avisa.

**Prerrequisitos.** La `0.33.5 · M16` publicada (desde la 0.33.5 el color sale del valor real). Usuarios de prueba: planner P y comprador C1, responsable de al menos una combinación género × mundo. Una laptop con Chrome y un iPhone (o Chrome con ventana de 375 px). Ten abierta en otra pestaña Maestros › Responsables para saber quién es responsable de qué.

### AT-A. Bandas y colores (laptop, como P, pasos 1 a 4)

1. **Versión y leyenda.** El pie del menú dice `0.33.5 · M16`. Bajo la grilla, la leyenda dice «Quiebre (< 2)», «Bajo (2 a < 4)», «Sano (4 a 8)» y «Exceso (> 8 o sin venta)», cada una con su muestra de color; abre el «?» de una y lee su definición.
2. **Indicador.** Las columnas de banda son «Quiebre < 2», «Bajo 2–4», «Sano 4–8» y «Exceso > 8», cada una con su muestra de color, en % de líneas y en % de venta. En cada fila, los cuatro % de líneas suman 100 (salvo redondeo). Las cifras de Quiebre y Exceso van en rojo, Bajo en naranja y Sano en verde.
3. **Bordes.** El color sale del IMI **real**, aunque la celda muestre un decimal (decisión 480). «1.9» es rojo y «8.1» es rojo rayado. Una celda que se lee «2.0» puede ser roja si el valor real es 1,99; una «4.0» puede ser naranja (3,99); y una «8.0» puede ser roja rayada (8,01). Pasa el puntero por una celda de borde, anota el stock y la venta del detalle, y calcula stock ÷ venta para confirmar que el color corresponde al valor sin redondear.
4. **Rayado.** Una celda en Exceso (o «sin venta») se ve rosa con rayas blancas diagonales y texto rojo, distinta a simple vista de una en Quiebre (rosa liso). Haz una captura de una de cada una, juntas si es posible.

### AT-B. Por comprador (pasos 5 a 7)

5. **Bloque (como P, en «Todas»).** En el indicador, debajo de Total, el título «Por comprador» con una fila por responsable (por nombre) y, debajo, «Por género» con Hombre, Mujer e Infantil. Cada fila de comprador muestra su nombre, nunca un correo. «Sin responsable» aparece al final solo si hay líneas cuyo género × mundo no tiene responsable. Anota las líneas de cada fila: su suma puede ser mayor que el Total, porque una línea con dos compradores (por ejemplo, en Infantil) cuenta en los dos; nunca puede ser menor. Abre el «?» de la columna «Grupo»: lo explica.
6. **«Mis GM» (como C1).** Inicio abre en «Mis GM». El bloque «Por comprador» muestra tu fila (y la de otro comprador solo si alguna de tus líneas es compartida); no aparece «Sin responsable», porque todas tus líneas te tienen a ti como responsable. Pulsa «Todas»: aparecen todos los compradores, igual que en el paso 5. Anota que C1 ve la cobertura de los otros compradores (pregunta abierta para Javier).
7. **Interruptor sin OC (como P).** Apaga «Incluir compras sin OC»: las filas por comprador se recalculan al instante, igual que Total y los géneros, sin recargar. Vuelve a encenderlo.

### AT-C. Excel y celular (pasos 8 a 10)

8. **Excel (como P).** «Descargar Excel». En la hoja `indicador`:
   - las columnas de banda son «% líneas quiebre < 2», «% líneas bajo 2–4», «% líneas sano 4–8», «% líneas exceso > 8» y las cuatro de «% venta»;
   - entre la fila Total y Hombre van las filas «Comprador · *nombre*» (y «Comprador · Sin responsable», si salía en pantalla), con todas las líneas aunque la pantalla esté en «Mis GM»;
   - las cifras coinciden con las de la pantalla en «Todas», con el mismo mes y el mismo interruptor.

   En la hoja `parametros`, la fila «Bandas del IMI (meses)» dice «quiebre < 2 · bajo 2 a < 4 · sano 4 a 8 · exceso > 8 o sin venta».
9. **Celular, 375 px (como C1).** Cada grupo y cada comprador es una tarjeta con una barra de cuatro tramos (el de exceso, rayado) y una tabla corta: una fila por banda con su color, nombre y rango, y dos columnas, «% líneas» y «% venta»; al final, «Completa hasta dic-27». Nada se corta ni obliga a desplazar a lo ancho dentro de la tarjeta. Los títulos «Por comprador» y «Por género» separan las tarjetas.
10. **Celular, grilla.** Las celdas de la grilla muestran los cuatro colores y el rayado se distingue del quiebre también en la pantalla chica.

Además, en cada paso: la versión del pie del menú es **0.33.4 · M16** o posterior y no hay errores en la consola. **Validación de negocio (Javier):**
- que la escala es la que pidió: Bajo de 2 a 4 (escribió «3–4»; se tomó 2–4 para no dejar hueco) y Exceso sobre 8 (escribió «< 8»);
- que un IMI que se lee «8.0» es Sano y uno que se lee «2.0» es Bajo;
- que el rojo rayado del exceso se distingue bien del rojo del quiebre;
- que una línea con dos compradores debe contar en los dos (y el Total, una vez);
- si el comprador debe ver las filas de los otros compradores (hoy las ven los cuatro roles).

## Informe (al terminar cualquier sección)

Entrega: lista de pasos con ✔ / ✘, capturas de cada ✘, tiempos lentos y errores de consola. Marca como **bloqueante** cualquier cosa que impida usar la pantalla o muestre cifras distintas de las esperadas.

## AU. Rediseño del indicador de Inicio (hito de `0.33.6 · M16`, ficha 16 §14.4)

**Prerrequisitos.** Tener publicada la `0.33.6 · M16`. Planner P y comprador C1, como en la AT. Laptop e iPhone (o una ventana de 375 px).

1. **Versión.** El pie del menú dice `0.33.6 · M16`.
2. **Salud general.**
   - Ves cuatro tarjetas (Quiebre, Bajo, Sano, Exceso) con el % de líneas en grande y el «% de la venta» debajo.
   - Arriba a la derecha está el número de líneas activas.
   - La barra de colores es proporcional a los cuatro % y su pie dice «+N sin stock ni venta».
3. **Dos tablas.** Debajo hay dos tarjetas separadas, «Desempeño por comprador» y «Desempeño por género», cada una con su chip («N compradores», «3 géneros»).
   - Los encabezados agrupan «Cobertura · % líneas» y «Cobertura · % venta».
   - Las cifras van en pastillas de color suave.
   - Al pasar el mouse, la fila se pinta de azul suave.
4. **Coherencia.** Las cifras de la tabla por género coinciden con las del indicador de la `0.33.5`, para el mismo mes y los mismos filtros.
5. **Filtros.** Cambia el mes, «Mis GM» y «Incluir compras sin OC»: las tres tarjetas se recalculan. Con «Mis GM», el subtítulo dice «Mis GM · …».
6. **Celular (375 px).**
   - Las cuatro tarjetas van en 2×2.
   - Cada comprador y cada género es una tarjeta con su tabla corta.
   - No hay desplazamiento horizontal de la página.

**Validación de negocio (Javier).** ¿Se ve como la maqueta? ¿Falta algo?

## AV. Desempeño por agrupación de marca, con cruces por género y por comprador (hito de `0.34.0 · M16`, ficha `docs/modulos/16c-cobertura-por-agrupacion-de-marca.md`, §6.2 y §12.8)

Contexto: el indicador de Inicio suma una cuarta tarjeta, «Desempeño por agrupación de marca». Cada línea se parte en sus agrupaciones de marca (PREMIUM, RECONOCIDO, VALOR, MID VALUE y ULTRA LOW), y cada parte tiene su propio IMI: el stock y las llegadas son los de la agrupación, y la venta de la línea se reparte con el peso de cada agrupación en la proyección del Flujo. Por eso esta tabla **no suma el Total** de «Salud general»: cuenta partes, no líneas. Con el selector «Cruzar con», cada agrupación se abre por género o por comprador. Sin migración. **Solo lectura: ningún paso escribe datos.** Si algún paso pareciera pedir que guardes algo, no lo hagas y avisa.

**Aviso antes de empezar.** PREMIUM pesa menos del 1 % de la venta y puede salir casi entera en Quiebre. No es un error: sus partes son chicas, y una parte con venta y sin stock sale en Quiebre aunque sean pocas unidades. Mira primero el «% de la venta» bajo su nombre y el % de venta de las bandas, y anótalo para Javier, que decidirá después de este hito si las partes chicas se excluyen o se atenúan.

**Prerrequisitos.** La `0.34.0 · M16` publicada. Planner P y comprador C1, como en la AT. Laptop e iPhone (o Chrome con ventana de 375 px).

### AV-A. La tarjeta (laptop, como P, pasos 1 a 11)

1. **Versión.** El pie del menú dice `0.34.0 · M16`.
2. **Dónde y cómo se ve.** Después de «Desempeño por género» hay una cuarta tarjeta, «Desempeño por agrupación de marca», con el chip «5 agrupaciones» y el «?» junto al título. Tiene los encabezados «Cobertura · % líneas» y «Cobertura · % venta», las cifras en pastillas y el resaltado azul al pasar el mouse, igual que las otras dos tablas.
3. **Filas.** «Todas las agrupaciones» va primero, en negrita. Después van PREMIUM, RECONOCIDO, VALOR, MID VALUE y ULTRA LOW, en ese orden, cada una con «*x*% de la venta» bajo el nombre. Esos porcentajes suman ~100. Anota el de PREMIUM y cuánto de su fila está en Quiebre.
4. **Cuadre.** Las líneas de las cinco filas suman las de «Todas las agrupaciones», y estas son más que las líneas activas de «Salud general». El «?» del título explica por qué.
5. **Excel, hoja `por_agrupacion`.** Toma una línea de un solo GML. El stock de cada agrupación coincide con el de esa fila en el Flujo (Compras › Flujo, mismo mes publicado), y la venta de sus partes suma su «Venta Mesa» de la hoja `cobertura`.
6. **Una línea Sana con una agrupación en Quiebre.** Búscala en la hoja `por_agrupacion`. Si no hay ninguna, anótalo.
7. **Filtros.** Al cambiar el mes, «Mis GM» e «Incluir compras sin OC», esta tarjeta cambia junto con las otras tres. Con «Mis GM», no sale ninguna agrupación sin líneas propias y el chip cuenta solo las que salen.
8. **Comprador.** Como C1, la tarjeta se ve igual.
9. **La grilla no cambia.** Los avisos de las líneas en la grilla son los mismos que en la `0.33.6`; el reparto no agrega ninguno.
10. **Celular (375 px).** Hay una tarjeta por fila, como en las otras dos tablas, sin desplazamiento horizontal de la página.
11. **Excel, hoja `indicador`.** Trae el bloque «Agrupación · …» después de los géneros.

### AV-B. Cruces (pasos 12 a 19)

12. **Selector.** En la tarjeta está «Cruzar con: — / Género / Comprador», con «—» marcado. Como P aparece la opción «Comprador». El «?» que está al lado explica los dos cruces.
13. **Género.** Al elegir «Género», cada agrupación se abre en Hombre, Mujer e Infantil (solo las que tienen líneas), con sangría. «Todas» no se abre, y ella y las cinco agrupaciones muestran las mismas cifras que con «—». El encabezado dice «Agrupación › Género» y el chip, «5 agrupaciones · 3 géneros».
14. **Cuadre por género.** En dos agrupaciones, las líneas de sus subfilas suman las de la agrupación, incluido el «+N s/c ni v.».
15. **Comprador.** Al elegir «Comprador», cada agrupación se abre en sus compradores, ordenados por nombre, con «Sin responsable» al final solo donde haya. Las subfilas pueden sumar más que su agrupación. Si hay una línea con dos compradores (Infantil), búscala en la hoja `por_agrupacion` (columna «Compradores») y comprueba que sus partes cuentan en los dos. Si no hay, anótalo.
16. **Enlace.** Con un cruce elegido, recarga la página: sigue el mismo cruce. Copia la URL en otra pestaña: abre igual.
17. **Comprador C1 con «Mis GM».** El cruce por comprador muestra a C1 y, en sus líneas compartidas, al otro comprador. Las cifras cambian con «Mis GM» / «Todas», con el mes y con el interruptor.
18. **Celular (375 px), con cada cruce.** Hay una tarjeta por agrupación con su tabla corta y, debajo, cada subfila en dos renglones: «Hombre · N líneas» y las cuatro pastillas del % de líneas con el % de venta debajo. No hay desplazamiento horizontal de la página, ni siquiera con el nombre de comprador más largo.
19. **Excel.** Con el selector en «—», la hoja `indicador` igual trae los bloques «Agrupación × género · …» y «Agrupación × comprador · …», y `por_agrupacion` trae la columna «Compradores» sin correos.

Además, en cada paso: no hay errores en la consola. Si puedes, anota el tamaño de la respuesta de `GET /api/cobertura` (pestaña Red de Chrome, transferido y sin comprimir). Está pendiente medirlo en producción, y el presupuesto es de 600 KB sin comprimir y 80 KB con gzip.

**Validación de negocio (Javier).**
- ¿La tabla por agrupación dice algo que el Total escondía?
- ¿Se entiende que «Todas» no es el Total?
- ¿Los cruces se leen bien o la tarjeta quedó larga? ¿Prefieres plegar cada agrupación por separado?
- ¿El cruce por género basta con Hombre, Mujer e Infantil, o quieres los 7 géneros del maestro?
- ¿Las partes chicas (PREMIUM) se excluyen, se atenúan o se dejan como están?
- ¿Confirmas la versión menor `0.34.0` (decisión 491) o prefieres `0.33.7`?

## AW. Recálculo robusto con barra de avance y búsqueda del Flujo con «×» (hito de `0.35.0 · M7`, decisión 492)

Contexto: el «Recalcular» de la proyección viva del 12-dic falló sin escribir nada porque una de las diez lecturas de venta tardó más de 7,5 s. Ahora la venta se lee en unas 20 tandas más chicas, cada una con un reintento si se corta por tiempo, y la cabecera muestra una barra con el avance del cálculo. En el Flujo, «Quitar filtros» vuelve a respetar la búsqueda y el campo tiene su «×». Migración `0058`, ya aplicada. **Solo el paso 4 escribe**, y solo con el «sí» de Javier en ese paso.

**Prerrequisitos.** La `0.35.0 · M7` publicada. Planner P. Laptop e iPhone (o Chrome con ventana de 375 px). Para el paso 6, una segunda sesión (otro navegador) con P o con el gerente.

1. **Versión.** El pie del menú dice `0.35.0 · M7`.
2. **Búsqueda del Flujo (laptop, como P).** En Compras › Flujo, pestaña «Flujo», escribe en «Buscar fila» y elige un «Género». Pulsa «Quitar filtros»: se va el género y **la búsqueda queda** (campo, URL con `q=` y lista). Con solo la búsqueda, «Quitar filtros» no aparece.
3. **La «×».** Dentro del campo, a la derecha, hay una «×» («Borrar búsqueda») solo cuando hay texto. Al pulsarla el campo se vacía al instante, `q=` sale de la URL, vuelven todas las filas y el cursor queda en el campo. En el iPhone la «×» se toca bien con el dedo y no tapa el texto.
4. **(escribe) «Recalcular» con su barra (laptop o iPhone, como P).** Pide el «sí» de Javier en este paso; sin él, sáltalo y anótalo como «no ejecutado». En Proyección, pulsa «Recalcular» y anota la hora. La cabecera muestra «Preparando…» y después «Leyendo la venta: *n* de *N*» (*N* ≈ 20), «Calculando» y «Guardando: *n* de *M*», con un porcentaje que nunca retrocede y «Empezó hace … s». Al terminar sale «Proyección recalculada…». Anota el tiempo total (se espera de 30 a 60 s). Si Javier prefiere pulsarlo él, haz los pasos 5 y 6 mirando.
5. **Pantalla apagada (iPhone).** Durante el paso 4, apaga la pantalla 10 a 20 s y vuelve. La barra sigue (o ya terminó) y no aparece un error; si el pedido se cortó, se lee «Se perdió la conexión con esta pantalla, pero el cálculo sigue en el servidor. La barra se actualiza sola.».
6. **Otra sesión.** En la segunda sesión, abierta en Proyección durante el paso 4, se ve la misma barra, que se actualiza cada ~5 s, y al terminar la pantalla se refresca sola.

Además, en cada paso: no hay errores en la consola. Si el recálculo falla, copia el texto exacto del aviso y la hora.

**Validación de negocio (Javier).**
- ¿La barra te dice lo que necesitabas mientras esperas?
- ¿Las etapas se entienden o prefieres solo el porcentaje?
- ¿«Quitar filtros» sin tocar la búsqueda, más la «×», es como lo querías?

## AX. Pantallas más rápidas, mismas cifras (hito de `0.35.3 · REND 1`, ficha `docs/modulos/rend1-carga-de-pantallas.md`, §6.2; decisión 493)

Contexto: Proyección, Seguimiento, Dirección y Maestros tardaban de 8 a 15 s en abrir porque cada carga hacía decenas de consultas a la base. Ahora el servidor guarda en memoria los maestros y el contexto de cálculo hasta que alguien los cambia, lee las filas de la proyección una sola vez por cambio y lanza juntas las lecturas que no dependen una de otra. **No cambia nada de lo que se ve**: las cifras, los textos y los permisos son los de la `0.35.2`. Lo único que debería notarse es la velocidad. Sin migración. **Solo los pasos 5, 6 y 7 escriben**, y solo con el «sí» de Javier en cada uno; sin él, sáltalos y anótalos como «no ejecutado».

**Prerrequisitos.** La `0.35.3 · REND 1` publicada. Admin A, planner P y comprador C1 (y el gerente G, si hay). Laptop con Chrome y la pestaña Red abierta. Un cronómetro (o la columna de tiempos de la pestaña Red). Para el paso 3, conviene que nadie más esté usando la app.

1. **Versión.** El pie del menú dice `0.35.3 · REND 1`.
2. **En frío.** Justo después de publicar (o tras unos minutos sin uso), como P, abre Proyección y anota cuánto tarda hasta ver las cifras. Haz lo mismo con Dirección (como A), Seguimiento y Maestros › Marcas. Objetivo orientativo para Proyección: 4 s o menos.
3. **En caliente.** Vuelve a abrir cada pantalla del paso 2 una o dos veces más y anota los tiempos. Objetivo orientativo para Proyección: 2 s o menos. Si lo tiene a mano, Javier anota además las llamadas a la base por carga de Proyección en los registros de la API de Supabase (en frío, 80 o menos; en caliente, 30 o menos).
4. **Mismas cifras.** En Proyección (Por línea, Matriz y Mensual), Dirección, Seguimiento, la Mesa y Inicio › Cobertura, toma tres cifras que conozcas de la `0.35.2` (o compáralas con una captura previa): son las mismas.
5. **(escribe) Renombrar un maestro.** Con el «sí» de Javier, como A, en Maestros cambia el nombre de una línea (por ejemplo, agrégale « X» al final). Abre Proyección enseguida: la línea ya sale con el nombre nuevo, sin esperar. Vuelve a dejar el nombre como estaba y comprueba que también se ve al instante.
6. **(escribe) Decidir una fila.** Con el «sí» de Javier, como P, cambia la decisión de una fila de la viva en su detalle, anota la cifra y vuelve a Por línea: la cifra nueva aparece enseguida. Después deshaz el cambio (Historial › Deshacer, o vuelve a dejar la decisión anterior) y comprueba que también se ve al instante. Si en estos días se publica un mes de venta, anota además si los chips «desactualizada» aparecen al momento.
7. **(escribe) «Recalcular» sigue igual.** Solo con el «sí» de Javier (o mirando mientras él lo pulsa). La barra de avance se comporta como en la AW y termina con «Proyección recalculada…» en un tiempo parecido al de la `0.35.2` (de 30 a 60 s). Las cifras que salen son las de siempre.
8. **Los tres roles ven lo mismo que antes.** Como A, P y C1 (y G, si hay), abre Proyección, Dirección, Seguimiento, Maestros › Marcas e Inicio: cada uno ve exactamente lo mismo que en la `0.35.2`, ni más ni menos. En particular, el comprador sigue sin ver la configuración de planificación en Marcas.

Además, en cada paso: no hay errores en la consola ni respuestas 500 en la pestaña Red.

**Validación de negocio (Javier).**
- ¿Se nota la diferencia al abrir Proyección y Dirección?
- ¿Alguna pantalla sigue lenta? Anota cuál y cuánto tarda, para la siguiente tanda de rendimiento.

## AY. Saludo de Inicio y línea «fuera de rangos aceptables» (hito de `0.35.2 · UX 8`, ficha `docs/modulos/ux8-saludo-de-inicio.md`, §6; decisión 494)

Contexto: Inicio deja de decir «Hola, *nombre completo*» y saluda solo por el nombre de pila con una frase que depende de la hora de Lima (mañana, tarde o noche). «Entraste como …» sigue, en letra chica. Debajo aparece «Tienes el X% de tus líneas fuera de rangos aceptables»: X son las líneas con IMI menor que 2 más las de IMI mayor que 8 (las «sin venta» cuentan como exceso), sobre las líneas con IMI, en el primer mes de la cobertura. El comprador cuenta solo sus líneas; admin, planner y gerente, todas. Además, el botón «¿Cómo se lee esta pantalla?» ya no abre un hueco entre renglones en el celular. Sin migración. **Solo lectura: ningún paso escribe datos.** (La sección AX queda reservada para la entrega de rendimiento rend1.)

**Prerrequisitos.** La `0.35.2 · UX 8` publicada. Tu admin A, comprador C1 (con combinaciones) y, si hay, el gerente G y un comprador sin combinaciones. Laptop con Chrome e iPhone (o Chrome con ventana de 375 px).

1. **Versión.** El pie del menú dice `0.35.2 · UX 8`.
2. **Saludo (laptop, como A).** El título de Inicio es una frase con tu nombre de pila y sin apellido («Buenos días, Javier», «¿Qué tal, Javier?»…), nunca tu correo. Anota la frase y la hora. Debajo, en letra más chica, «Entraste como **Administrador**.».
3. **No cambia al recargar.** Recarga dos o tres veces y vuelve a Inicio desde el menú: la frase es la misma. Si puedes, vuelve en otra franja (antes y después de las 12:00 o de las 19:00, hora de Lima) y anota si cambió (puede cambiar o no; no puede cambiar dentro de la misma franja).
4. **La línea (como A).** Bajo el saludo se lee «Tienes el X% de tus líneas **fuera de rangos aceptables**» y, más chico, «N con poco stock (IMI < 2) · M con exceso (IMI > 8), de T con IMI al cierre de *mes* · Ver cobertura».
5. **Cuadre con la tarjeta.** Sin tocar filtros, baja a la cobertura: en «Salud general», Quiebre + Exceso de la fila Total da X (diferencia máxima de un punto por redondeo), y el mes del desglose es el que la tarjeta muestra al abrir.
6. **Fija ante los filtros.** Cambia el mes de la cobertura, «Mis GM» / «Todas» y «Incluir compras sin OC»: la tarjeta cambia, la línea de la cabecera no.
7. **«Ver cobertura».** Al pulsarlo, la página baja al título «Cobertura de líneas». En el iPhone se toca sin errar y no se parte en dos renglones.
8. **Comprador C1.** El desglose cuenta solo sus líneas (T es menor que el de A). Un comprador sin combinaciones no ve la línea. Como G, si hay, cuenta todas (el mismo T que A).
9. **Carga y error.** Al entrar se ven dos renglones grises bajo el saludo, nunca un «0%». Si la cobertura falla (anótalo si pasa), la línea desaparece y la sección muestra «Reintentar»; al pulsarlo vuelven las dos.
10. **Una sola petición.** En la pestaña Red de Chrome, al abrir Inicio hay **una** petición a `/api/cobertura`, no dos.
11. **Celular (375 px), «¿Cómo se lee esta pantalla?».** En Inicio › Cobertura y en dos pantallas más que lo tengan (por ejemplo Compras › Huecos y Maestros › Marcas), el párrafo bajo el título no tiene un hueco entre renglones, y el botón se toca sin errar.

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿Las frases suenan bien? ¿Quitarías o sumarías alguna?
- ¿«fuera de rangos aceptables» se entiende a la primera?
- ¿La cifra te sirve como está (sin contar la banda «Bajo», de 2 a 4) o la querrías distinta?
- ¿Te hace falta que «Ver cobertura» filtre la grilla a solo esas líneas? (Sería otra entrega.)

## BA. Filtro por banda en la grilla de Inicio y «Ver cobertura» filtrado (hito de `0.35.4 · UX 9`, ficha `docs/modulos/ux9-filtro-banda-cobertura.md`, §6.2; decisión 496)

Contexto: en Inicio › «Cobertura por línea» aparecen cuatro casillas, Quiebre, Bajo, Sano y Exceso, para ver solo las líneas de esas bandas. La banda de cada línea es la de su IMI en el **primer mes de la grilla** (el mismo que usa el saludo), no la del mes elegido en el indicador. Y «Ver cobertura», bajo el saludo, abre la grilla ya filtrada en Quiebre y Exceso: las líneas que se ven son las que forman el porcentaje. El Excel no cambia. Sin migración. **Solo lectura: ningún paso escribe datos.** (La sección AZ queda reservada para la 16b, en pausa.)

**Prerrequisitos.** La `0.35.4 · UX 9` publicada. Tu admin A, comprador C1 con combinaciones y, si lo hay, el gerente G. Laptop con Chrome e iPhone (o Chrome con ventana de 375 px).

1. **Versión.** El pie del menú dice `0.35.4 · UX 9`.
2. **Casillas (A).** En «Cobertura por línea» aparece «Banda al cierre de *mes*» con Quiebre, Bajo, Sano y Exceso, cada una con su color, su nombre, su rango y un conteo. El mes es el primero de la grilla.
3. **Una banda.** Marca solo «Quiebre»: toda celda del primer mes de las líneas visibles es roja y dice menos de 2. La URL lleva `banda=quiebre`. Recarga: sigue filtrado.
4. **Varias.** Suma «Exceso»: aparecen también las rojas rayadas, incluidas las «sin venta». Las líneas con «—» no se ven. Desmarca las dos: vuelve todo, «—» incluidas.
5. **Cuadre con el saludo.** Recarga Inicio sin tocar el interruptor y pulsa «Ver cobertura»: la página baja a «Cobertura por línea» con las casillas Quiebre y Exceso marcadas a la vista, los subtotales abiertos y «Total (*n*)», donde *n* = N + M del desglose del saludo.
6. **Atrás.** Pulsa «Atrás» del navegador: la grilla vuelve sin filtro, sin recargar la página.
7. **Mes del indicador.** Cambia «Indicador de IMI al cierre de» a otro mes: la tarjeta cambia, el filtro y su leyenda no.
8. **Combinar y quitar.** Con la banda marcada, elige un género y escribe en «Buscar línea»: se combinan. Los conteos de las casillas cambian con el género. «Quitar filtros» limpia género, búsqueda y bandas.
9. **Nota.** Con alguna banda marcada se lee, bajo los filtros, la nota sobre las «—» y sobre los totales. Sin banda, desaparece.
10. **Excel.** Con una banda marcada, «Descargar Excel» trae todas las líneas, igual que sin filtro.
11. **Comprador C1.** «Ver cobertura» deja «Mis GM» aunque antes hubiera elegido «Todas», y el Total vuelve a cuadrar con su N + M. **Gerente G**, si lo hay: deja «Todas» y cuadra con su N + M.
12. **Celular (375 px).** Las cuatro casillas caben sin scroll horizontal, se tocan sin errar tocando el nombre y el color nunca va sin el nombre.

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- Con banda marcada, todos los subtotales abren aunque sean más de 40 líneas. ¿Te sirve así o prefieres la regla de siempre (abiertos solo hasta 40)?
- Si mueves «Incluir compras sin OC» y después pulsas «Ver cobertura», el filtro sigue al interruptor y el Total puede no cuadrar con el saludo. ¿Lo dejamos así o quieres que «Ver cobertura» vuelva el interruptor a su posición por defecto? (Sería otra entrega.)
- ¿El conteo junto a cada casilla («· 12») ayuda o recarga la fila de filtros?

## BB. Accesibilidad y textos, tanda 1 del diagnóstico de diseño (hito de `0.35.5 · UX 10`, ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md`, §6.2; decisiones 497 a 504)

Contexto: arreglos que el diagnóstico de diseño del 15 de diciembre encontró y no pedían una decisión de fondo. La grilla de Inicio lleva un glifo por banda además del color; los formularios de Compras llevan el foco al error y lo anuncian; hay un enlace «Saltar al contenido»; los bordes de los campos se ven mejor; y las pantallas dejan de decir «M5», «Claudio», «Luis» o «Javier» (ahora «motor por tienda», «Motor», «Recalcular el motor» y «Plan comercial»). Sin migración. **Solo lectura: ningún paso guarda datos.** En Nueva compra y en los diálogos se pulsa «Guardar» con el formulario incompleto (la validación lo impide) y después se cancela o se sale sin guardar.

**Prerrequisitos.** La `0.35.5 · UX 10` publicada. Tu admin A y el comprador C1 con combinaciones. Laptop con Chrome e iPhone (o Chrome con ventana de 375 px). Para los pasos 3 y 14, Chrome DevTools › «Rendering» (emular deficiencias de visión y `prefers-reduced-motion`).

1. **Versión.** El pie del menú dice `0.35.5 · UX 10`.
2. **Glifos (A).** En Inicio › «Cobertura por línea», las celdas rojas de Quiebre llevan «▼▼», las ámbar de Bajo «▼», las verdes de Sano nada y las rayadas de Exceso «▲» (también «sin venta ▲» y «99+ ▲»). La leyenda y las casillas de banda muestran los mismos glifos. Los colores son los de siempre. **En la laptop (1366 px)**, la grilla no gana un desplazamiento horizontal notorio respecto de la `0.35.4` (el glifo se achicó tras QA para eso).
3. **Daltonismo.** DevTools › Rendering › «Emulate vision deficiencies» › Deuteranopia y después Achromatopsia: Quiebre y Sano se distinguen por el glifo. Una celda «2.0» con «▼▼» es Quiebre (1,99) y una con «▼» es Bajo.
4. **Copiar.** Selecciona y copia una columna de IMI y pégala en Excel: se pega **solo la cifra**, sin flechas ni nombres de banda («Sano», «Quiebre»), y Excel la reconoce como número. Si hay un Mac a mano, repetir en Safari.
5. **Saltar al contenido (A).** Recarga cualquier pantalla y pulsa Tab una vez: aparece arriba a la izquierda «Saltar al contenido». Enter: el siguiente Tab cae en el primer control de la pantalla, no en el menú. La URL no gana `#contenido`. En el iPhone, con el ☰ abierto, el enlace no se alcanza.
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
    - «+ Agregar línea» › «Agregar línea» vacío: el recuadro «Hay 3 datos por corregir» aparece arriba del diálogo con el foco y **tres** enlaces, «Género, mundo y línea», «Marca» y «Unidades» (la línea vacía también exige la marca). Pulsa «Género, mundo y línea»: el foco va a «Género». Elige género y vuelve a pulsar «Agregar línea»: el enlace lleva a «Mundo», que ya está habilitado.
    - «Editar cabecera» de un borrador propio: vacía solo la fecha y pulsa guardar; el foco va directo al campo de la fecha, en rojo.
    - Lo mismo en «Nuevo proveedor» (con «Nombre» y «País» vacíos, recuadro con dos enlaces) y en «Nuevo embarque».
    - Con lector de pantalla (VoiceOver o NVDA), si lo hay: al caer el foco en un campo con error se oye el rótulo, «no válido» y el mensaje **una sola vez**.
    - Cancela todo.
12. **Pendientes (A y C1).**
    - Con algún pendiente: «Nueva compra» está a la derecha del título «Pendientes» y los avisos debajo.
    - Sin ninguno (prueba con C1 sin aprobaciones): se lee «Sin pendientes» y «Nueva compra» sigue a la derecha del título.
    - Mientras carga, no aparece «Sin pendientes».
13. **Textos.** Recorre Proyección (pestaña Tiendas y la explicación), Curvas, Agrupaciones de estacionalidad, Tiendas, Mesa y Viajes y embarques. No aparece ningún «(M5)», «M7…», «Claudio», «Luis» ni «Javier» como texto fijo (el nombre de quien validó un embarque es un dato y sigue).
    - La Mesa dice «Recalcular el motor»; en una lámina, la tarjeta «Por tienda» dice «Motor con venta hasta …» y su columna «Motor vigente»; las fuentes dicen «Motor» y «Plan comercial»; el filtro de estado dice «Con plan comercial». El Excel de la Mesa tiene columnas «Cierre … motor con ajustes» y «Cierre … plan comercial».
    - Viajes y embarques dice «Las compras se agrupan en viajes, embarques y paquetes…» y la pestaña sigue llamándose «Sin agrupador».
    - En Curvas › Género y mundo, un factor escrito a mano dice «escrito a mano», no «escrito por Javier».
    - Carga de venta y stock tiene el mismo título en el menú, en la pestaña del navegador y en la pantalla.
    - «Acerca de Vector2» conserva los códigos M0 a M16.
14. **Movimiento reducido.** DevTools › Rendering › «prefers-reduced-motion: reduce»: el interruptor y los chips cambian sin animación. En Proyección › Por línea, abrir una fila salta al detalle sin desplazamiento suave.
15. **Objetivos.** En Inicio, «Llegadas», el nombre de cada línea, «Ver cobertura» y la versión del pie se pulsan sin apuntar fino.
16. **Celular (375 px).** La grilla de Inicio sigue desplazando dentro de su recuadro sin desbordar la página. Nueva compra con errores: el recuadro se ve sobre «Guardar compra».

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- «Motor por tienda» («Motor», «Recalcular el motor») y «Plan comercial» se leen bien en la Mesa, en Inicio y en el Excel.
- Avisaste a quien usa el Excel de la Mesa del cambio de nombre de las columnas.
- «escrito a mano» y «confirmado a mano» describen bien los factores de Curvas que antes decían tu nombre.
- Con un solo error el foco va al campo, y con varios al recuadro: ¿se entiende al usarlo?

## BC. Correcciones del diagnóstico de seguridad: sesiones, CSP, origen, Mi cuenta, historial y límites (hito de `0.36.0 · SEG 1`, ficha `docs/modulos/seg1-correcciones-diagnostico.md`, §6.4 y §15; decisión 509)

Contexto: esta versión no cambia cómo trabaja nadie y **publicarla no cierra ninguna sesión**. La cookie de sesión viaja solo por HTTPS, la CSP pasa de observar a frenar, la API rechaza lo que llega de otro sitio, cada persona cambia su propia contraseña en «Mi cuenta», «Cerrar sesión» cierra solo el dispositivo donde se pulsa, Usuarios suma la pestaña «Historial» (solo el admin) y las acciones costosas tienen un tope por persona. Migraciones `0059` y `0060`, ya aplicadas.

**Esta sección la hace Javier, no Cowork.** Los pasos con usuarios de prueba escriben en producción (crear, cambiar contraseñas, degradar y eliminar usuarios de prueba). Todo usuario que se cree lleva **«PRUEBA SEG1»** en el nombre. **Nunca se degrada, desactiva ni elimina al segundo admin real.** Ninguna contraseña se pega en un chat ni sale en una captura.

**Prerrequisitos.**
- **Antes de publicar**, en Supabase › Authentication: «Secure password change» en **OFF** y la protección de contraseñas filtradas **activada** (ficha §10.1).
- Antes de publicar, sesión abierta de Javier en la laptop y en el teléfono (BC-A).
- Un usuario de prueba «PRUEBA SEG1» (planner o comprador) y, para BC-G, un admin de prueba «PRUEBA SEG1 admin», los dos creados por Javier.
- Dos navegadores en la laptop (por ejemplo Chrome y una ventana de otro perfil, A y B) y una ventana privada.
- Para contar sesiones, en el SQL Editor de Supabase y solo para leer: `select count(*) from auth.sessions where user_id = '<id del usuario de prueba>';`.

1. **Versión.** El pie del menú dice `0.36.0 · SEG 1`, con «Mi cuenta» (con ícono) junto a «Cerrar sesión», cada rótulo en una sola línea.

### BC-A. Sesiones (laptop y teléfono de Javier, pasos 2 a 4)

2. **Nada se cerró al publicar.** Después de publicar, Javier sigue usando la laptop y el teléfono sin volver a entrar.
3. **Cookie.** Pasada al menos una hora de uso, en la laptop, DevTools › Application › Cookies: `sb-…-auth-token` tiene **Secure** marcado, **HttpOnly** sin marcar y **SameSite** `Lax`. Las dos sesiones siguen abiertas.
4. **Cerrar sesión en la laptop no te saca del teléfono.** «Cerrar sesión» en la laptop lleva a `/login`; en el teléfono, al navegar a otra pantalla, sigue dentro. Volver a entrar en la laptop funciona como antes.

### BC-B. CSP en uso real (pasos 5 a 9)

5. **Laptop, con DevTools › Console filtrada por «Content Security Policy» y «Refused»:** descargar el Excel desde la tarjeta de totales del Flujo, en Compras › Registro, en la Mesa y en Proyección; en Maestros › Marcas › Importar, elegir un archivo y llegar a la vista previa (**no aplicar**); abrir la vista previa del correo a SA de una compra en «Aprobación SA»; abrir y cerrar un diálogo, una confirmación, una ayuda «?» y el menú del celular. **Cero violaciones**, también al entrar a cualquier pantalla con sesión.
6. **iPhone (Safari):** subir una foto desde la cámara a una línea de un borrador de prueba, verla en grande y quitarla; abrir la vista previa del correo a SA.
7. **Android (Chrome):** lo mismo.
8. Si algo falla en 5 a 7: poner `CSP_SOLO_OBSERVAR=1` en Railway y avisar.
9. **Cambiar una variable en Railway dispara un build nuevo.** Crear una variable inocua (`SEG1_PRUEBA_BUILD=1`), mirar en Deployments que el despliegue que arranca tiene fase **Build** (no solo Deploy), y después borrarla. Si no hay build, anotarlo: el interruptor de la CSP exigiría además disparar un build.

### BC-C. Origen (pasos 10 y 11)

10. QA repite contra producción con `curl` (ficha §6.3, paso 8): un `POST` a `/api/usuarios` con `Origin: https://otro.example` da `403` con `origen_no_permitido`; lo mismo con `Sec-Fetch-Site: cross-site`, también en un `GET`; sin ninguna de las dos cabeceras, `401`.
11. En todo el recorrido de esta sección, el uso normal no da ningún 403.

### BC-D. Mi cuenta (usuario de prueba abierto en A y en B, pasos 12 a 18)

12. Con el usuario de prueba abierto en A y en B, el conteo de `auth.sessions` da al menos 2.
13. **(escribe)** En A, «Mi cuenta» muestra nombre, correo y rol en solo lectura y el aviso «Se cerrarán tus sesiones en otros dispositivos; este equipo sigue conectado.», sin casilla. Cambiar la contraseña: aparece «Listo: tu contraseña cambió. Este equipo sigue conectado; tus sesiones en otros dispositivos se cerraron.», los campos se vacían y A **sigue dentro** al navegar a otra pantalla.
14. En B, la siguiente navegación lleva a `/login`.
15. El conteo de `auth.sessions` da **1** (la de A). **Si da 0 y A también cae a `/login`**, detener el hito y avisar: es el riesgo de la ficha §9.
16. En la ventana privada, entrar con la contraseña nueva funciona y con la vieja no.
17. Con una contraseña actual errónea aparece «La contraseña actual no es correcta.» bajo ese campo. Al sexto intento seguido aparece el aviso de espera («Hiciste muchas solicitudes… Espera unos N minutos…»), el foco va al aviso y el botón espera ese tiempo.
18. Solo si 13 a 15 salieron bien, y si Javier quiere: repetir con su propia cuenta desde la laptop. El teléfono pide volver a entrar; la laptop sigue.

### BC-E. Cambiar la contraseña de otro (Javier como admin, pasos 19 a 21)

19. **(escribe)** Con el usuario de prueba abierto en otro navegador, en Usuarios pulsar «Clave» en su fila: el diálogo dice «… Se cerrarán sus sesiones abiertas.» y solo pide la contraseña. Al guardar aparece «Contraseña de *correo* actualizada.». El conteo de `auth.sessions` del usuario de prueba da **0** y en su navegador la siguiente navegación lleva a `/login`; entra con la contraseña nueva. **Si sigue dentro**, el aviso es falso: se cambia el texto (ficha §3.5.3) antes de cerrar el hito.
20. La sesión de Javier sigue abierta.
21. En la fila propia no está «Clave»: está el enlace «Mi cuenta», que lleva a `/cuenta`.

### BC-F. Historial (pasos 22 a 24)

22. Usuarios › «Historial» muestra cada acción de BC-D, BC-E y BC-G con cuándo, quién, a quién y qué («Cambió su propia contraseña», «Cambió la contraseña», «Cambió el rol: administrador → planner», «Eliminó el usuario»…). Ninguna contraseña aparece.
23. Los filtros «Usuario» y «Acción» y «Mostrar más» funcionan. El filtro «Usuario» incluye al usuario eliminado en BC-G, marcado «(eliminado)». En el celular, el historial se ve en tarjetas.
24. Como gerente de compras, la pestaña «Historial» no aparece.

### BC-G. Último admin (producción tiene 2 admins reales, pasos 25 a 27)

25. Intentar quitarse a uno mismo el rol de admin da el mensaje de siempre, «No puedes quitarte el rol de administrador.», y no cambia nada.
26. **(escribe)** Con el admin de prueba «PRUEBA SEG1 admin»: degradarlo a planner funciona y queda en el Historial. Después, eliminarlo. **Nunca se degrada, desactiva ni elimina al segundo admin real.**
27. **(escribe)** Eliminar el usuario de prueba de BC-D funciona. Confirma que el trigger del último admin no estorba el borrado de Auth.

### BC-H. Límites (paso 28)

28. Un Recalcular normal, una importación normal (previsualizar y aplicar, con un archivo de prueba) y un rato de ajuste de parámetros en Curvas funcionan sin aviso de «demasiadas solicitudes». El 429 lo prueba QA con un bucle local, no Javier.

### BC-I. Base (paso 29)

29. En Supabase, el advisor `no_primary_key` ya no lista `prueba_conexion`, y `migraciones_aplicadas` tiene `0059_auditoria_usuarios` y `0060_borrar_prueba_conexion`.

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿Se entiende en «Mi cuenta» qué pasa con tus otras sesiones al cambiar la contraseña?
- «Cerrar sesión» ya no te saca de los otros equipos. ¿Te sirve así, sabiendo que para cerrar todo hay que cambiar la contraseña?
- ¿El Historial dice lo que necesitas para saber quién tocó qué usuario?
- ¿Algún flujo real tuyo chocó con un aviso de «demasiadas solicitudes»? Si pasa, el tope se sube sin migración.

## BD. Tarjetas de embarque con color por mes de ingreso y Excel de Proveedores solo para el admin (hito de `0.35.6 · UX 12`, ficha `docs/modulos/ux12-tarjetas-embarque-color-mes.md`, §6.2; decisión 510)

Contexto: en Viajes y embarques, cada tarjeta de embarque lleva arriba una banda del color del mes en que entra al stock, en una secuencia fija de cinco colores (ciruela, violeta, verde azulado, azul y verde). Dos meses seguidos nunca comparten color y un mes tiene siempre el mismo: diciembre de 2026 es azul, enero de 2027 verde, febrero ciruela y marzo violeta. Cancelados y embarques sin mes van en gris claro. Además, el botón «Excel» de Proveedores solo aparece para el admin. Sin migración. **Solo lectura: ningún paso guarda datos.** (La BC es de SEG 1.)

**Prerrequisitos.** La `0.35.6 · UX 12` publicada. Tu admin A, un planner P y el comprador C1. Laptop con Chrome e iPhone (o Chrome con ventana de 375 px). Para el paso 5, Chrome DevTools › Rendering › «Emulate vision deficiencies».

1. **Versión.** El pie del menú dice `0.35.6 · UX 12`.
2. **Colores en Embarques (A).** Viajes y embarques › «Embarques», filtro «Todos»:
   - sobre la rejilla se lee «El color de cada tarjeta indica el mes en que entra al stock.», con una muestra de los cinco colores;
   - cada tarjeta tiene arriba una banda de color con un ícono de caja y el código y nombre en blanco; la insignia de estado va debajo de la banda;
   - el color coincide con el mes escrito en «Entra al stock»: dos tarjetas con el mismo mes tienen el mismo color.
3. **Meses seguidos.** Busca dos embarques cuyos «Entra al stock» sean meses consecutivos (por ejemplo dic-2026 y ene-2027): sus colores son distintos. Si hay cinco meses seguidos en la lista, salen los cinco colores; el sexto mes repite el color del primero.
4. **Cancelado y sin embarque.** Con «Cancelados», las tarjetas tienen la banda en gris claro con el título tachado en letra oscura. La tarjeta «Sin embarque» no lleva color: borde punteado y el ícono de caja en gris.
5. **Daltonismo.** Con Deuteranopia y después Protanopia, dos meses seguidos se siguen distinguiendo. Ninguno se confunde con el gris de los cancelados.
6. **Por cerrar.** En «Por cerrar», las tarjetas de embarque tienen la misma banda y sobre la rejilla se lee «El color de cada embarque indica el mes en que entra al stock.». Las tarjetas de compras sin embarque no llevan color. **No se pulsa** «Cerrar» ni «Reprogramar».
7. **Detalle sin cambios.** Abre un embarque: el bloque «Por ingresar» del detalle se ve como antes, sin recuadros de color ni íconos.
8. **Clic en cualquier zona.** En una tarjeta de Embarques, pulsa por separado la banda, las cifras «Entra al stock» y «Por ingresar», el desglose «Por mes» y «Por marca o agrupación», la mini línea de tiempo, el subtítulo y el recuadro gris del pie. Cada clic abre el detalle de ese embarque; vuelve con «Volver a los embarques» entre uno y otro. Si una insignia «Ingreso vencido» lleva a «Por cerrar», ese clic va a «Por cerrar», no al detalle.
9. **Teclado.** Con Tab, al llegar al título de una tarjeta, toda la tarjeta toma un contorno del color de su mes y el título un contorno visible sobre la banda. Enter abre el detalle.
10. **Laptop.** Cambia el ancho de la ventana: cuando la tarjeta mide unos 460 px o más, «Por mes» y «Por marca o agrupación» van en dos columnas con una raya entre ellas; más angosta, van apilados. Depende del ancho de la tarjeta, no del de la pantalla. Nada se corta.
11. **Celular (375 px).** Una tarjeta por fila, sin scroll horizontal en la página ni dentro de la tarjeta. «Entra al stock» y «Por ingresar» caben lado a lado; las fechas de la mini línea se leen en un renglón y «Stock» va en su pastilla. Repite el paso 8 tocando las cifras y la mini línea.
12. **Excel de Proveedores.** En Compras › Proveedores:
    - con A, junto a «Nuevo proveedor» aparece «Excel»; pulsarlo baja `proveedores-aaaa-mm-dd.xlsx` (abrirlo sin copiar datos);
    - con P y con C1, solo aparece «Nuevo proveedor»; la lista y la ficha siguen mostrando los contactos;
    - con P, en Registro › «Nueva compra» › «Descargar plantilla», el archivo sigue trayendo la hoja `PROVEEDORES` con nombre y moneda.

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿Los cinco colores se distinguen bien entre sí en tu pantalla y se parecen a la maqueta?
- ¿Se entiende que el color es del mes y no un estado (nada rojo ni amarillo)?
- El botón «Excel» ya no está para planner, comprador ni gerente, pero ellos siguen viendo teléfonos y correos en la lista y la ficha. ¿Basta con eso o quieres que dejen de ver los contactos? (Sería otra entrega: cambia lo que ven tres roles.)

## BE. Contacto del proveedor obligatorio para cargar compras (hito de `0.35.7 · Contactos`, ficha `docs/modulos/08k-contacto-proveedor-obligatorio.md`, §6.2; decisión 511)

Contexto: desde esta versión, emitir la OC, importar compras y editar la cabecera o las líneas de una compra con OC exigen que el proveedor tenga un contacto con nombre, teléfono (6 dígitos o más) y correo. Crear un borrador sigue libre, la logística no se bloquea y las compras creadas antes de publicar quedan exentas. El importador ya no crea proveedores: los resuelve en la vista previa. Sin migración. (La BC es de SEG 1, en `0.36.0`.)

**Esta sección escribe en producción.** Todo lo que se crea lleva **«PRUEBA 08K»** en la referencia (o en la nota de la compra, si no tiene referencia) y, el proveedor nuevo del paso 9, en su nombre. Los pasos que escriben van marcados **(escribe)**: antes de cada uno, el «sí» de Javier en ese paso. La limpieza está en el paso 14. Los contactos reales que se toquen quedan completos al terminar.

**Prerrequisitos.**
- La `0.35.7 · Contactos` publicada. Tu admin A y el comprador C1. Laptop con Chrome e iPhone con Vector2 instalado como app.
- Un proveedor real sin contacto completo (el chip del paso 2 sirve para encontrarlo).
- Una compra confirmada **anterior** a la publicación, de un proveedor sin contacto (para el paso 6b).
- **Aprobación SA:** hoy no hay borradores en esa etapa. El paso 5 lleva hasta ahí el borrador de prueba del paso 4. Los borradores reales en Aprobación JPA son anteriores a la publicación y están exentos: sirven para ver la exención, no el bloqueo.

1. **Versión.** El pie del menú dice `0.35.7 · Contactos`.
2. **Proveedores.** En Compras › Proveedores, el chip «Sin contacto para compras (N)» cuenta los activos sin un contacto con teléfono y correo. Con el chip activo, la lista se ordena por «Compras», de más a menos, y cada uno lleva el badge rojo «Sin contacto para compras». Uno con contacto pero sin correo también aparece. Los que tenían contactos incompletos y figuraban completos ahora dicen «Ficha incompleta» (badge ámbar).
3. **Plantilla.** En Nueva compra › «Descargar plantilla», la hoja `PROVEEDORES` trae la columna `CONTACTO PARA COMPRAS` con Sí y No, sin teléfonos ni correos. `INSTRUCCIONES` dice que solo se importan proveedores con contacto y que el importador ya no crea proveedores.
4. **(escribe) Nueva compra (C1).** Creo una compra «PRUEBA 08K» y elijo un proveedor sin contacto:
   - en la lista del selector ya se ve «sin contacto completo»;
   - al elegirlo aparece el aviso bajo el selector;
   - guardo el borrador sin problema;
   - el detalle repite el aviso, en tono de aviso (ámbar).
5. **(escribe) Emitir OC (A).** Llevo ese borrador hasta «Aprobación SA» (proponer y aprobar solo avisan) y pulso «Emitir OC»:
   - el diálogo se abre, con el aviso y el nombre del proveedor arriba, y su botón «Emitir OC» no emite;
   - escribo el número de OC;
   - pulso «Completar contacto»: se abre encima la ficha del proveedor, con el foco en Contactos; agrego un contacto real con teléfono y correo (y el país, si me lo pide) y guardo;
   - el aviso desaparece, **la OC que escribí sigue ahí** y emito.
6. **(escribe) Editar con OC (A).** Le quito el teléfono a ese contacto (en Proveedores). En la compra que acabo de emitir:
   - «Editar», «Quitar» y «+ Agregar línea» se ven apagados y, al tocarlos, me llevan al aviso, que explica por qué;
   - «Editar cabecera» abre, pero su «Guardar» está apagado mientras el proveedor siga sin contacto;
   - completo el contacto desde el aviso (vuelvo a poner el teléfono) y edito una línea con motivo.

   6b. **(escribe) Compras de antes (A).** En la compra anterior a la publicación, de un proveedor sin contacto: veo un aviso informativo («anterior a la regla»), edito la cabecera con motivo y una línea sin que nada me frene. Deshago el cambio después.
7. **(escribe) Cambiar el proveedor (A).** En la compra «PRUEBA 08K», con su proveedor otra vez sin teléfono, abro «Editar cabecera»: con el proveedor actual no puedo guardar; elijo uno que sí tiene contacto y guardo con motivo. Al revés, hacia uno sin contacto, «Guardar» se apaga y me dice por qué. Al final restauro el teléfono del contacto.
8. **(escribe) La operación sigue (A y C1).** En la compra «PRUEBA 08K», con su proveedor sin contacto otra vez, puedo:
   - registrar un ingreso (y lo quito al final del paso);
   - asignarla a un embarque y cambiar la fecha de ese embarque;
   - reprogramar su llegada en Viajes y embarques;
   - cambiar su OC;
   - subirle una foto.
9. **(escribe) Importar (C1 y A), en modo normal.** Importo un archivo con cuatro compras, con referencias «PRUEBA-08K-1» a «PRUEBA-08K-4»: una de un proveedor con contacto, una de un proveedor sin contacto, una con el nombre de un proveedor existente **mal escrito** y una con un proveedor que de verdad no existe («PRUEBA 08K Proveedor»):
   - la vista previa muestra «Proveedores por resolver» con tres tarjetas;
   - en el mal escrito, «¿Quisiste decir…?» me ofrece el correcto; lo elijo;
   - en el que no existe, «Crear» me pide nombre y un contacto con teléfono y correo; lo creo;
   - en el que no tiene contacto, «Completar contacto» me abre su ficha; completo un contacto real;
   - después de cada paso la vista previa se rehace sola **sin volver a elegir el archivo**, hasta que dice «Todos los proveedores están resueltos»;
   - aplico: entran las cuatro compras enteras **como borradores**, y en Proveedores solo aparece el que creé, con su contacto.

   9b. **Sin duplicados.** Corrijo en el Excel el nombre mal escrito y lo **previsualizo**: esas líneas salen «iguales», no nuevas. **No aplico.**
10. **Carga inicial (A), solo previsualizar.** El mismo archivo con la casilla de carga inicial y un proveedor sin contacto: en la vista previa, sus filas salen omitidas por falta de contacto. **No aplico** (la carga inicial crea compras confirmadas).
11. **(escribe) Formulario de proveedor.** Al dejar sin teléfono el único contacto válido de un proveedor con compras, el formulario me avisa antes de guardar, pero me deja guardar. Después, sus compras con OC creadas desde la publicación aparecen bloqueadas para editar. Restauro el teléfono.
12. **Lo de antes sigue igual.** Las compras con OC de proveedores sin contacto siguen en Compras › Flujo y en Huecos con las mismas cifras que antes de publicar.
13. **(escribe) Celular, con la app instalada en el iPhone.** Repito los pasos 4, 5 y 9 (sobre registros «PRUEBA 08K»):
    - los avisos, las tarjetas del importador y los diálogos caben y se tocan bien;
    - «Completar contacto» abre la ficha **dentro de la app**, a pantalla completa, sin saltar a Safari; al guardar, vuelvo a la misma pantalla y el aviso se recalcula solo.
14. **(escribe) Limpieza (A).**
    - Cancelo la compra «PRUEBA 08K» de los pasos 4 a 8 (y las que haya creado en el paso 13).
    - Desestimo los cuatro borradores «PRUEBA-08K-1» a «PRUEBA-08K-4» del paso 9.
    - Desactivo el proveedor «PRUEBA 08K Proveedor».
    - Compruebo que los contactos reales tocados en los pasos 5, 6, 7, 9 y 11 quedaron completos.

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿El mínimo de 6 dígitos del teléfono te sirve, o hay proveedores con teléfonos más cortos?
- ¿Se entiende en cada pantalla por qué no se puede emitir o editar, y cómo resolverlo sin salir?
- En el importador, ¿los parecidos que ofrece «¿Quisiste decir…?» son los que esperabas?
- ¿Avisaste al equipo de que el Excel de Proveedores ya es solo del admin y de que ahora se pide el contacto completo antes de emitir la OC o importar?

## BF. Necesidades de compra por IMI (hito de `0.37.0 · Necesidades`, ficha `docs/modulos/08l-necesidades-de-compra-imi.md`, §6.2; decisiones 512 a 525)

Contexto: pantalla nueva Compras › «Necesidades de compra». Para cada línea × agrupación de marca y cada mes de una ventana, dice cuánto conviene que llegue para no bajar del **punto de reposición** y volver al **IMI objetivo**, con el IMI a 3 meses (stock al cierre ÷ venta promedio de los tres meses siguientes). Usa las mismas entradas que el Flujo mensual y calcula en el navegador. Huecos y el Flujo sugieren con otra regla, así que las cifras no tienen por qué coincidir. Migración `0061` (`necesidades_parametros`). (La BC es de SEG 1.)

**Casi todo es solo lectura.** Los ajustes manuales del panel viven en la pestaña del navegador y no se guardan en ningún lado. Lo único que escribe en producción es «Guardar como predeterminados» (paso 13), marcado **(escribe)**: antes, el «sí» de Javier en ese paso. Cada guardado crea una versión que **no se puede borrar** (la tabla es de solo inserción); para deshacerlo se guarda otra versión con los valores de antes. Las notas de prueba llevan «PRUEBA BF».

**Los casos 8.1 a 8.7** son los del spec en `datos/specs/` (fuera de git, con cifras reales). Se tienen a mano para comparar; sus cifras no se copian en el informe.

**Prerrequisitos.**
- La `0.37.0 · Necesidades` publicada y la `0061` aplicada en Vector2.
- Tu admin A, un planner P, el comprador C1 con combinaciones y, si lo hay, el gerente G.
- Laptop con Chrome, **Microsoft Excel** (de escritorio o en la web) y LibreOffice, e iPhone (o Chrome con ventana de 375 px).
- El spec con los casos 8.1 a 8.7.

1. **Versión.** El pie del menú dice `0.37.0 · Necesidades`.
2. **Menú y permisos.**
   - Con A, P, C1 y G, «Necesidades de compra» aparece en Compras justo después de «Flujo mensual».
   - Como C1: no hay «Guardar como predeterminados»; la decisión de cada línea dice solo Decidida, Pendiente o Sin proyección, sin autor ni fecha (también en el panel); el historial de predeterminados no muestra autores ni notas; el panel no tiene «Abrir lámina en Mesa»; y en «Compras que llegan» las compras de otras GM salen como «N u de otras líneas».
3. **Predeterminados.** Abre con objetivo 6.0, reposición 3.0, enero a julio del año siguiente, primer mes febrero, base «Decidido, o si no hay, propuesto» y «Incluir compras sin OC» encendido. Bajo la barra se lee «Predeterminados: versión N del …» (con A, P y G, además «de …»).
4. **Validación (caso 8.5 ajustado).**
   - Objetivo 4 y reposición 5: el campo queda en rojo con su mensaje («El objetivo no puede ser menor que el punto de reposición»), aparece el resumen de errores arriba, el foco va al campo y la tabla no cambia, con «Mostrando el último cálculo válido (objetivo …, reposición …)».
   - Objetivo 6 y reposición 6: no hay error.
5. **Cuadre con el Flujo (caso 8.1).** En el panel de la línea del caso, el stock inicial, las llegadas por mes y la venta por mes coinciden con el spec y con el detalle de esa fila en «Flujo mensual», con el mismo interruptor. No aparece el aviso de descuadre con el Flujo.
6. **Sugeridas de una línea (casos 8.2 y 8.3).** Con los parámetros de cada caso:
   - los importes, el total y el número de llegadas son los del spec;
   - la segunda llegada cae en el mes en que el IMI base baja de la reposición: **abril en 8.2 y mayo en 8.3**, no en el mes que rotula el spec (valor por defecto, pendiente de tu veto);
   - en cada mes que repone, la celda dice «IMI base → cierre»: el de la izquierda es el que se compara con la reposición y el de la derecha ya incluye la sugerida.
7. **Total general (caso 8.4).** Con **reposición = objetivo = 6**, primer mes **enero**, enero a julio, base por defecto e interruptor encendido, el KPI «Total sugerido» queda dentro de la tolerancia del spec. Con primer mes febrero sale algo menor, y es lo esperado.
8. **Quiebre sin solución (caso 8.6).** Con «Desde» en enero y primer mes en marzo, la línea del caso marca «Quiebre» en enero y febrero, su primera sugerida cae en marzo y el KPI «En quiebre sin solución» la cuenta. Con «Desde» en febrero, enero deja de contar (valor por defecto).
9. **Sin venta (caso 8.7).** La línea dice «Sin proyección», su IMI «sin venta» va en azul con ▲ y no tiene sugerida.
10. **Tabla.**
    - Agrupada por Grupo › Mundo, con subtotales arriba y ordenada por «Total sugerido» de mayor a menor.
    - «Solo las que piden», la búsqueda y los filtros compartidos (selección única) funcionan; los KPIs cambian con los filtros y la búsqueda, pero no con «Solo las que piden».
    - «Mínimo por llegada» con un valor atenúa las sugeridas menores sin cambiar ninguna cifra.
    - En «Agrupar por», elige ninguna: salen 300 líneas con «Mostrar más», ordenadas, y el total de arriba no cambia al pulsarlo.
    - Las columnas «Stock hoy» y «Stock al inicio de la ventana» se entienden.
    - Debajo de la tabla, «Avisos del cálculo (N)» se despliega y se lee.
11. **Recálculo.** Cambiar objetivo, reposición, ventana, primer mes o el interruptor es instantáneo y no muestra «Recalculando…». Pasar a «Solo decididas» sí lo muestra un momento, y donde hay decisiones pendientes las celdas dicen «sin decidir».
12. **Colores.** Las bandas llevan glifo (▼▼, ▼, nada, ▲), la leyenda dice los rangos efectivos y el lector de pantalla lee el nombre de la banda. Con reposición 4, la banda ámbar desaparece; con objetivo 10, los meses repuestos se ven en verde, no en azul.
13. **Panel del flujo.**
    - Abre con el nombre de la línea y con un clic en la fila; cierra con Escape y con «atrás» del navegador (y «adelante» lo reabre).
    - Muestra las cabeceras «antes de la ventana» y «después», el desglose de llegadas con OC y sin OC, «Compras que llegan» al desplegar las llegadas (con enlace a cada compra), el gráfico con la banda entre reposición y objetivo y los ▲, y la nota de cálculo por mes.
    - Un ajuste manual recalcula al instante la fila, los KPIs y el gráfico, y la fila dice «con ajustes». Sigue ahí al recargar la pestaña, no está en otra ventana privada o en otra sesión, y «Quitar ajustes» lo borra.
14. **(escribe) Guardar predeterminados (A, P o G).** Con el «sí» de Javier:
    - cambia el objetivo a 7, pulsa «Guardar como predeterminados», escribe la nota «PRUEBA BF» y guarda: aparece la versión nueva en el historial;
    - vuelve a guardar sin cambiar nada: «Ya eran los predeterminados» (no crea versión);
    - abre la pantalla en dos pestañas, cambia algo en las dos y guarda primero en una y después en la otra: la segunda dice «Otra persona guardó predeterminados mientras tanto» y muestra los nuevos; cancélala;
    - abre «Flujo mensual» enseguida: carga tan rápido como antes (no se recalcula en frío);
    - **limpieza:** vuelve a objetivo 6.0 con la configuración de antes y guarda con la nota «PRUEBA BF: vuelta atrás». Comprueba que la pantalla abre otra vez como en el paso 3.
15. **Excel.**
    - «Descargar Excel» baja `necesidades-imi-6.0-3.0-aaaammdd.xlsx`.
    - **Ábrelo en Microsoft Excel**, no solo en LibreOffice: abre sin «reparar», sin `#DIV/0!`, en Arial, con las celdas editables en amarillo y cuatro hojas (Resumen, Flujo, Llegadas y Por agrupación) con los totales `SUBTOTAL` arriba.
    - Cambia «Objetivo» o «Reposicion» en Resumen: las sugeridas recalculan. Un ajuste en la fila amarilla «Ajuste» de la hoja Flujo cambia esa línea.
    - Sin tocar nada, las cifras son las de la pantalla (puede haber ±1 u en algún empate).
    - Repite la apertura en LibreOffice.
16. **Celular (375 px).** Los parámetros se pliegan con un resumen («objetivo 6.0 · reposición 3.0 · …»), los KPIs van de dos en dos, cada línea es una tarjeta y el panel ocupa toda la pantalla, con la tabla desplazable.

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿Las sugeridas son las que pedirías con tu planilla?
- ¿Se entiende la diferencia con el IMI a 12 meses del Flujo y con las sugerencias de Huecos?
- ¿Siguen valiendo los valores por defecto de la §12 de la ficha? En particular: los meses de 8.2 y 8.3 según la fórmula; el comprador sin autor, fecha ni notas; el quiebre antes de la ventana que no cuenta; «Mínimo por llegada» apagado al abrir; y que Huecos y Necesidades convivan con reglas distintas.

## BG. Mover OCs a otro embarque y partir el ingreso (hito de `0.38.0 · Embarques`, ficha `docs/modulos/08m-mover-y-partir-embarques.md`, §6.2; decisiones 526 a 539)

Contexto: en Compras › Viajes y embarques › Embarques, el botón **«Mover o partir…»** (en la tarjeta, en la cabecera del detalle y al marcar filas de las asignaciones) abre dos acciones. **Mover OC** lleva una OC entera, todas sus líneas y de todos sus paquetes, a otro embarque. **Partir ingreso** pasa una parte a otra tanda del mismo contenedor (un paquete con su propia fecha de ingreso al stock) o a un embarque nuevo. Las dos piden causa y motivo y no se aplican sin vista previa. Lo ya ingresado nunca se mueve. Migración `0062` (`embarque_partir`).

**Esta sección escribe en producción.** Todo lo que se crea lleva **«PRUEBA BG»** en el nombre. Los pasos que escriben van marcados **(escribe)**: antes de cada uno, el «sí» de Javier en ese paso. Se trabaja con compras **en borrador**, que no cuentan en el Flujo, así que no ensucian ninguna cifra. La limpieza está al final.

**Prerrequisitos.**
- La `0.38.0 · Embarques` publicada y la `0062` aplicada en Vector2.
- Tu admin A, un planner P y un comprador C1 de prueba. Laptop con Chrome e iPhone (o Chrome con ventana de 390 px).
- **Preparación (escribe; la hace P):**
  1. Dos compras **en borrador**, «PRUEBA BG 1» y «PRUEBA BG 2», cada una con dos líneas y entregas en un mes posterior al último cargado en Venta y stock.
  2. Un embarque «PRUEBA BG Origen» (importación, sin viaje) con dos paquetes, «PRUEBA BG P1» y «PRUEBA BG P2». Con «Agregar compras», PRUEBA BG 1 repartida entre los dos paquetes y PRUEBA BG 2 sin paquete. Después, pasarlo a «En tránsito».
  3. Un embarque «PRUEBA BG Destino», planificado, con Ingreso CD en el mes siguiente al del origen.
- Si tienes un caso real (una OC que de verdad cambió de contenedor), puedes usarlo en el paso 2 y comprobar también «Flujo mensual».
- El paso 3 (lo ya ingresado se queda) no se puede preparar en producción, porque hoy no hay recepciones: se comprueba en la vista previa de Vercel con los datos de prueba.

1. **Versión y botón.** El pie del menú dice `0.38.0 · Embarques`. La tarjeta de «PRUEBA BG Origen» tiene el botón **«Mover o partir…»**, que abre tres opciones (Mover OC, Partir ingreso, Abrir el detalle) sin salir de la lista. No aparece en los embarques cancelados ni en la tarjeta «Sin embarque». En el detalle, la cabecera tiene un solo botón «Mover o partir…», y al marcar filas de la tabla de asignaciones aparece otro en la barra de selección.
2. **(escribe) Mover OC, como C1.**
   - Elige PRUEBA BG 1 (la que tiene líneas en los dos paquetes) y busca el destino «PRUEBA BG Destino» por código o por nombre; la lista va del mes más cercano al más lejano.
   - La vista previa dice cuántas unidades pasan, de qué mes a qué mes, qué queda y cómo cambian las dos tarjetas.
   - Sin causa o sin motivo, el botón principal no se habilita y dice qué falta. Escribe causa y motivo «PRUEBA BG» y aplica.
   - La OC desaparece entera del origen (de los dos paquetes) y aparece en el destino, en su mes. Las compras sin número de OC se nombran por su número interno (C-…).
   - Si usaste un caso real: en «Flujo mensual» esas unidades están en el mes nuevo.
3. **Lo ingresado se queda** (vista previa de Vercel). Una OC que ya ingresó en parte deja en el origen lo ingresado y la vista previa lo avisa.
4. **Viaje distinto.** Mover a un embarque de otro viaje avisa «viaje distinto» en la vista previa y, después de aplicar, el detalle de la compra sigue con su viaje de antes. (Si no hay un embarque de otro viaje a mano, se comprueba en la vista previa sin aplicar.)
5. **(escribe) Partir, mismo contenedor.** En «PRUEBA BG Origen», «Partir ingreso…» y elige «Mismo contenedor: una parte entra al stock más tarde».
   - Las OCs salen plegadas. Marca una con «Toda la OC»; en otra, «Elegir líneas…», usa el buscador por GML o marca y pon unidades en una línea. El total del pie dice cuánto partes y cuánto queda.
   - Elige una fecha de ingreso al stock en un mes posterior, con causa y motivo «PRUEBA BG». Aplica: el embarque tiene un paquete nuevo con esa fecha, la tarjeta muestra los dos meses y lo partido cambió de mes.
   - Repite hasta la vista previa con una fecha anterior al Ingreso CD del embarque: la fecha se ajusta al Ingreso CD y la vista previa lo dice. Cancela sin aplicar.
6. **(escribe) Partir, otro contenedor.** Elige «Una parte viaja en otro contenedor». Tipo y viaje vienen del origen y no se pueden cambiar; el Ingreso CD es obligatorio y el código, si se deja vacío, dice «se numera al aplicar». Nombre «PRUEBA BG Nuevo». Aplica: aparece la tarjeta del embarque nuevo, planificado, con su código, su mes y su color, y el origen baja sus unidades.
7. **Mes ya cargado.** Partir hacia un mes ya cargado en Venta y stock se rechaza con un mensaje claro («Elige un mes posterior a …»), tanto abriendo desde la tarjeta como entrando directo al detalle.
8. **Validación que caduca.** Si un embarque estaba **validado** contra «Por recibir», la vista previa avisa que la validación caduca y, después de aplicar, el embarque dice «cambió después». (Si no hay uno validado, valida «PRUEBA BG Destino» como P antes del paso 2.)
9. **Historial.** El historial del origen, del destino y del embarque nuevo dice «OC movida a otro embarque» o «Ingreso partido», con causa, motivo, quién y cuándo. En el Partir del paso 5, el resumen nombra el paquete nuevo y su fecha, y el paquete muestra su evento «creado». El historial de la compra también lo registra. La tarjeta no suma una reprogramación por mover o partir.
10. **Roles.** Lo mismo funciona como A. Como C1, si partir o mover deja el origen sin nada por ingresar, el aviso dice que le pida al planner que lo cancele, y cancelar no le aparece.
11. **Celular (390 px).** Las OCs y las líneas se ven en tarjetas, el total de Partir queda siempre visible, los diálogos no se cortan y no hay desplazamiento horizontal.

Además, en cada paso: no hay errores en la consola.

**Limpieza (escribe; la hace P, porque los embarques creados al partir solo los cancelan admin, planner o gerente de compras).** Quitar las compras de prueba de los embarques con «Quitar del embarque», cancelar los paquetes y los embarques «PRUEBA BG …» (también el creado en el paso 6) y cancelar los dos borradores. Si se usó un caso real, se deja como quedó.

**Validación de negocio (Javier).** ¿Siguen valiendo los valores por defecto de la §12 de la ficha?
- **527:** partir por unidades por línea, con «Toda la OC» por defecto y las líneas plegadas (si prefieres solo OC entera, se quita «Elegir líneas…» sin tocar la API).
- **530:** el embarque nuevo nace planificado aunque el original esté en tránsito, y hereda tipo y viaje.
- **531:** mover o partir no cuenta como reprogramación; la causa queda en el historial.
- **538:** el comprador no cancela el embarque que dejó vacío; se lo pide al planner.
- Y de la 533: mover una OC a un embarque cuyo mes ya está cargado se permite con aviso (Partir sí lo rechaza).

## BH. El importador de compras corrige en pantalla (hito de `0.39.0 · Importador`, ficha `docs/modulos/08n-importador-corrige-en-pantalla.md`, §6.2; decisiones 540 a 549)

Contexto: en Compras › Registro › «Importar compras», la vista previa ya no obliga a volver a Excel por un error de catálogo. «Por corregir» agrupa los errores repetidos (la misma marca, el mismo género, mundo y línea, el mismo código) y «Filas con errores» trae un corrector por fila para la marca, el género, mundo y línea, la llegada, las entregas, el viaje y el embarque. La marca, el viaje y el embarque que no existen se crean ahí mismo. Una fecha en LLEGADA o ENTREGAS se toma como su mes. La plantilla deja de pedir `AGRUPACION_MARCA` y trae «Cómo llenar el archivo». Migración `0064` (autoría de las marcas).

**Esta sección escribe en producción.** Los pasos marcados **(escribe)** necesitan el «sí» de Javier en ese paso. Todo lo creado lleva «PRUEBA 08N» (en la referencia de las compras y en el nombre de la marca, el viaje y el embarque) y se limpia en el paso 16. La marca de prueba **no se podrá eliminar** (las compras desestimadas la siguen referenciando): queda desactivada para siempre con ese nombre.

**Prerrequisitos.**
- La `0.39.0 · Importador` publicada y la `0064` aplicada en Vector2 (aplicada el 2026-12-18).
- Tu admin A y el comprador C1. Laptop con Chrome y **Microsoft Excel** (no basta LibreOffice), e iPhone con la app instalada (o Chrome con una ventana de 390 px).
- Un archivo de prueba armado a partir de la plantilla nueva, con proveedores reales **con contacto**, referencias «PRUEBA-08N-1» a «PRUEBA-08N-4» y estos errores a propósito:
  - una marca mal escrita repetida en 10 filas (por ejemplo, una marca real con una letra de más);
  - una marca que no existe: «PRUEBA 08N MARCA»;
  - una fila con ENTREGAS escrita como fecha por Excel (`2026-12` que Excel convirtió en fecha; se arma en una celda **sin** formato Texto);
  - una fila con dos fechas en ENTREGAS y sin unidades;
  - una fila con el mundo mal escrito;
  - tres filas con un EMBARQUE que no existe, «PRUEBA-08N-EMB», con LLEGADA de un mes;
  - dos filas más con el mismo «PRUEBA-08N-EMB» y LLEGADA del mes siguiente;
  - una fila con un error que no se corrige en pantalla (UNIDADES «1,500»).

1. **Versión.** El pie del menú dice `0.39.0 · Importador`.
2. **Plantilla.** «Descargar plantilla»: la hoja COMPRAS ya no trae AGRUPACION_MARCA y no hay hoja AGRUPACIONES. INSTRUCCIONES empieza con «CÓMO LLENAR EL ARCHIVO» y dice que la agrupación sale de la marca y cómo escribir LLEGADA y ENTREGAS.
3. **Plantilla en un Excel de verdad.** Abre la plantilla en Microsoft Excel y escribe `2026-12` en LLEGADA y `2026-11:300;2026-12:200` en ENTREGAS de una fila nueva: quedan tal cual, como texto, alineados a la izquierda, y Excel no los cambia por «dic-26» ni por una fecha. En el entorno de construcción solo se comprobó con SheetJS. **Si Excel los convierte en fecha, es un hallazgo importante:** la guía promete el formato Texto y habría que sacar esa frase.
4. **La guía en pantalla.** En el importador, el plegable «¿Cómo lleno el archivo?» muestra el mismo texto que la hoja INSTRUCCIONES.
5. **Subo el archivo (C1).** La fila con la fecha de Excel en ENTREGAS **ya no es un error**: entra como «todo en 2026-12», sin aviso. El resumen dice cuántas filas se corrigen aquí y cuántas en el archivo; el chip «Se corrigen aquí» las filtra. La fila de «1,500» dice «Corrígelo en el archivo».
6. **Marca en lote.** «Por corregir» muestra la marca mal escrita con 10 filas y «¿Es alguna de estas?» ofrece la correcta, con su agrupación. La elijo: la vista previa se rehace sola, sin volver a elegir el archivo, y las 10 filas entran.
7. **Marca nueva (escribe).** En «PRUEBA 08N MARCA», «Crear»: pide el nombre y la agrupación (una opción por cada agrupación activa, ninguna marcada de antemano). Antes de crear, prueba un nombre que empiece por `=`: lo rechaza con «El nombre de la marca no puede empezar con =, + o @.». Con el nombre de prueba, si avisa de parecidas, digo «No, es una marca nueva». Se crea y la fila entra.
8. **Entregas.** En la fila de dos fechas, «Editar entregas» trae los dos meses con las unidades vacías; mientras no suman, no deja usarlas («Suman … de … unidades», en rojo); con «Repartir en partes iguales» cuadra; las uso y la fila entra.
9. **GML.** En la fila del mundo mal escrito, la cascada viene con el género puesto y hasta tres sugerencias, una con el mundo correcto; la toco y la fila entra.
10. **Embarque nuevo y lote que solo toca lo que falla (escribe).** En «PRUEBA-08N-EMB · 3 filas de <mes>», «Nuevo embarque» abre el formulario de siempre con el código, el Ingreso CD el día 15 del mes de las filas y el aviso del mes. Lo creo **con el código escrito a mano** (para no gastar un correlativo `aamm##`) y las 3 filas entran con ese embarque. Las 2 filas del mes siguiente aparecen como otro grupo («PRUEBA-08N-EMB · 2 filas de <mes siguiente>»): elijo «Importar sin embarque» y **solo esas 2** quedan sin embarque; las 3 siguen con él.
11. **Archivo corregido.** «Descargar archivo corregido»: el Excel trae la marca correcta, la nueva, las entregas, el mundo y el embarque reescritos solo en las filas corregidas, y la columna CORRECCIONES dice qué cambió. Se abre en Excel sin avisos de reparación.
12. **Aplicar (escribe).** El botón dice «Aplicar · 1 fila queda fuera» (la de «1,500»). Aplico: entran las compras **como borradores**, sin nota automática; el reporte lista las correcciones aplicadas. En Compras, las líneas tienen la marca, el GML y las entregas corregidos, y el embarque nuevo tiene sus 3 líneas.
13. **Sin duplicados.** Subo el archivo corregido del paso 11 y **previsualizo**: todo sale «igual» (y la fila de «1,500» sigue omitida). No aplico.
14. **Maestros (A).** En Maestros › Marcas, el chip «Creadas al importar» muestra «PRUEBA 08N MARCA», con la línea «Creada al importar compras · C1 · <fecha de hoy>». **(escribe)** Le cambio la agrupación y la vuelvo a la de antes.
15. **Celular (390 px, con la app instalada).** Repite los pasos 6, 8 y 10 sin aplicar: las tarjetas de «Por corregir», los correctores a pantalla completa, el editor de entregas con teclado numérico y el formulario de embarque se ven y se tocan bien, sin desbordes ni salir de la app.
16. **Limpieza (A, escribe).** Desestimo los borradores «PRUEBA-08N-n», cancelo el embarque «PRUEBA-08N-EMB» y desactivo la marca «PRUEBA 08N MARCA».

Además, en cada paso: no hay errores en la consola. Si al salir del importador con correcciones sin aplicar el navegador no avisa, anótalo.

**Validación de negocio (Javier).**
- ¿Corregir en pantalla agiliza lo que hacías volviendo a Excel?
- ¿Las parecidas que ofrece «¿Es alguna de estas?» son las que esperabas?
- ¿Siguen valiendo los valores por defecto (ficha §9)?
  - **m:** no se escribe nota en la compra; el rastro queda en el reporte y en el archivo corregido.
  - **b:** las fechas con nombre de mes (`dic-26`) se aceptan, pero ni la plantilla ni la guía las recomiendan.
  - **o:** el atajo «Usar <marca> también en las otras N filas sin marca de <referencia>», que pone la misma marca en las filas vacías de una compra.
  - **p:** el comprador ve «cuenta como» y «no admite UNA_MARCA» en las marcas parecidas.

## BI. Necesidades por temporada: las líneas de temporada se agotan (hito de `0.38.1 · Temporada`, ficha `docs/modulos/08l2-necesidades-por-temporada.md`, §6.2 y §13; decisiones 550 a 559)

Contexto: ajuste de Compras › «Necesidades de compra» (sección BF). Las líneas de **verano e invierno**, según la marca de su agrupación de estacionalidad (Maestros), ya no piden en el último tramo de la temporada más de lo que falta para **agotarse al fin**: el verano en abril y el invierno en septiembre, editables. **Fuera de temporada** se reponen a un IMI propio (5 por defecto) medido con su **venta baja**, con el mismo diente de sierra. Las líneas de **todo el año** dan lo mismo que en la 0.37. Migración `0063` (tres columnas en `necesidades_parametros`). (La BH queda para la 08n.)

**Casi todo es solo lectura.** Los parámetros de temporada, el interruptor y «Tratar como» viven en la URL o en la pestaña y no se guardan. Lo único que escribe en producción es «Guardar como predeterminados» (pasos 4 y 8), marcado **(escribe)**: antes, el «sí» de Javier en ese paso. Cada guardado crea una versión que **no se puede borrar**; para deshacerlo se guarda otra versión con los valores de antes. Las notas de prueba llevan «PRUEBA BI».

**Prerrequisitos.**
- La `0.38.1 · Temporada` publicada y la `0063` aplicada en Vector2 (aplicada el 2026-12-17).
- Tu admin A, un planner P y el comprador C1. Laptop con Chrome, **Microsoft Excel** y LibreOffice, e iPhone (o Chrome con ventana de 375 px).
- Una captura de Necesidades en la `0.38.0` (o el Excel bajado antes de publicar), para comparar en los pasos 7 y 10.
- La lista de la T0 (fuera del repo): hoy ninguna línea × agrupación de marca mezcla marcas distintas.

1. **Versión y diente de sierra.** El pie del menú dice `0.38.1 · Temporada`. Con objetivo 6.0 y reposición 3.0, la línea gris bajo la barra dice «Con venta pareja, una línea pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6». En una línea de todo el año con venta pareja, el panel muestra el ciclo: no pide mientras el IMI baja de 6 a 3 y pide cuando cae bajo 3.
2. **Temporada por la marca.**
   - La columna «Temporada» dice Verano, Invierno o Todo el año según la marca de la agrupación de estacionalidad; el filtro «Temporada» y «Agrupar por › Temporada» funcionan.
   - Javier dice si las líneas que conoce (camisas manga corta, polos, shorts…) caen donde deben. Si alguna no, prueba «Tratar como» en su panel: la fila dice «cambiada», la corrección sigue al recargar y no se ve en otra sesión. La corrección para todos se hace en la marca de la agrupación (Maestros) y se ve aquí cuando se recalcula la proyección.
3. **Camisas manga corta** (o la línea de verano que Javier elija), con la ventana de enero a julio:
   - en marzo no aparece una recompra a IMI 6: aparece, como mucho, lo que falta hasta abril, con «hasta abr»; o «◆ cubre hasta abr» si el stock alcanza;
   - el stock de cierre de abril queda cerca de 0;
   - de mayo a julio, «fuera de temp.»: la sugerida lleva el stock a IMI 5 de su venta baja y vuelve a pedir solo cuando baja de 3;
   - el encabezado del panel explica la temporada, cuándo se agota y cuándo vuelve a la regla de temporada.
4. **Parámetro fuera de temporada.** Con «IMI objetivo fuera de temporada» en 2, las compras de mayo a septiembre se vuelven más chicas y frecuentes; en 8, más grandes. **(escribe)** Con el «sí» de Javier: «Guardar como predeterminados» con la nota «PRUEBA BI», el diálogo muestra los fines y el objetivo fuera de temporada y el historial suma la columna «Temporada»; después, **limpieza:** vuelve a 5.0 y guarda con la nota «PRUEBA BI: vuelta atrás».
5. **Vuelta de temporada.** Con una ventana que llegue a octubre, en septiembre no se compra la venta de octubre, y la compra de temporada cae en octubre con tope hasta abril. Puede ser grande: es casi toda la temporada de una vez.
6. **Invierno.** Una línea de invierno, con la ventana de enero a julio: regla de fuera de temporada hasta marzo, primera compra de temporada en abril con tope hasta septiembre, y «cubre hasta set» donde corresponda.
7. **Interruptor.** «Agotar las líneas de temporada» apagado: las cifras vuelven a las de la 0.38.0 (comparar con la captura) y el KPI «Total sugerido» deja de mostrar «Sin agotar las líneas de temporada serían N u más/menos». Encendido, esa línea aparece con una cifra coherente.
8. **Fines editables.** Con el verano en marzo, la línea de verano deja de pedir para abril con la regla de temporada y abril pasa a fuera de temporada. **(escribe)** Con el «sí» de Javier, «Guardar como predeterminados» guarda los fines (nota «PRUEBA BI») y aparecen en el historial; «Volver a los predeterminados» los repone. **Limpieza:** guarda de nuevo abril y septiembre con «PRUEBA BI: vuelta atrás».
9. **Quiebre.** Con el primer mes en marzo, una línea de verano que no llega a abril marca «Quiebre» en febrero. Si llega, marca «◆ cubre hasta abr» y no cuenta en «En quiebre sin solución». Ningún mes dice a la vez «cubre» y «Quiebre».
10. **Todo el año intacto.** Una línea de todo el año da las mismas sugeridas que en la captura de la 0.38.0.
11. **Excel.**
    - Abre sin reparaciones ni errores; Resumen trae en `B1:B12` los nombres (con `AgotarOn`, `FinVerano`, `FinInvierno` y `ObjetivoFuera` en amarillo), la fila 13 solo con los totales y la columna «Temporada» al final; la hoja Flujo trae las filas «Falta hasta el fin» y «Estado».
    - Cambiar `FinVerano`, `ObjetivoFuera` o el código de temporada de un bloque recalcula igual que la pantalla.
    - Con `AgotarOn = 0`, queda igual que el Excel de la 0.37.
    - **Se abre en un Excel de verdad**, no solo en LibreOffice (pendiente heredado de BF).
12. **Celular (375 px).** Chip de temporada, «se agota en abr», meses con «(hasta abr)» o «(fuera de temp.)», el bloque «Líneas de temporada» dentro de los parámetros plegados y un «Peor IMI» de la tarjeta que no toma los meses «cubre».

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿Las cantidades de fin de temporada son las que pedirías?
- ¿Las compras fuera de temporada con IMI 5 sobre la venta baja son las que esperabas (553)?
- ¿Siguen valiendo los valores por defecto (ficha §13)?
  - **550:** una línea que mezcla agrupaciones de marcas distintas toma la marca con más de la mitad de su venta; si ninguna llega, todo el año (hoy no hay ninguna mixta).
  - **553:** la venta baja cuenta como 0 los meses que ya son de la temporada siguiente (así se llega al inicio de la temporada con poco stock).
  - **553:** el punto de reposición fuera de temporada es el mismo de la barra (3), sin pasar del objetivo fuera de temporada.
  - Un cambio de marca en Maestros se ve aquí cuando se recalcula la proyección, no al instante.

## BJ. Las compras sin OC emitida cuentan en los embarques (hito de `0.39.1 · Sin OC`, ficha `docs/modulos/08o-tarjetas-cuentan-borradores.md`, §8; decisiones 560 a 566)

Contexto: en Compras › Viajes y embarques, un embarque cuyas compras todavía no tienen la OC emitida (borradores en negociación, en propuesta o por aprobar) se ve y se gestiona como cualquier otro. Entra en «Con pendiente», dice cuánto entra y en qué mes, puede quedar «Retrasado» o «Ingreso vencido», entra en «Por cerrar» y se reprograma. Dos cosas siguen siendo distintas: **lo sin OC emitida no se cierra ni pasa a Recibido**, y las cifras dicen siempre cuánto es sin OC emitida, con esa parte en un **tono más claro del color del mes**. Sin migración ni rutas nuevas.

**Casi todo es solo lectura.** Escriben en producción tres pasos, marcados **(escribe)**: validar un embarque mixto (paso 10) y las dos variantes de cambio de fechas (pasos 12 y 13). Antes de cada uno, el «sí» de Javier en ese paso. Cada uno trae su limpieza: quitar la validación y devolver las fechas originales (los cambios de fecha quedan en el historial del embarque, con su causa y motivo). Las notas y motivos de prueba llevan «PRUEBA BJ».

**Prerrequisitos.**
- La `0.39.1 · Sin OC` publicada. No hay migración.
- Tu admin A y el comprador C1. Laptop con Chrome, e iPhone con la app instalada (o Chrome con una ventana de 390 px).
- La lista de los **3 embarques locales que pasan a «Retrasado»** (Ingreso CD del 01, 08 y 15 de diciembre de 2026) y la de un embarque mixto, si lo hay (algo con OC emitida y algo sin ella). Te las da el coordinador al presentarte el hito; no se escriben en el repo.
- Si puedes, una captura de Embarques en la `0.39.0` con el chip «Con pendiente» (decía 23).

### En la PC (Chrome)

1. **Versión.** El pie del menú dice `0.39.1 · Sin OC`.
2. **Chips y cabecera (A).** En Embarques, el chip «Con pendiente» muestra **42** embarques (antes 23): los 19 nuevos son los que solo tienen compras sin OC emitida. La cabecera dice «42 embarques con pendiente · N u por ingresar (de ellas M sin OC emitida) · …». En «Sin pendiente» ya no aparecen esos 19.
3. **Tarjeta toda sin OC emitida.** Abre la lista y busca una de las 19:
   - la banda de cabecera y los recuadros «Entra al stock» y «Por ingresar» van en el tono claro del color de su mes, con el texto oscuro;
   - lleva la insignia «Sin OC emitida» y su estado dice «Ingreso pendiente» a secas, sin «(Por recibir)» (o «Retrasado» si es una de las 3);
   - «Por ingresar» trae la cifra y, debajo, «todas sin OC emitida»; el desglose por mes dice, por ejemplo, «ene-2027 · 7,000 u sin OC emitida»;
   - ya no aparece «+ N u sin OC emitida (no cuentan)»;
   - sobre la rejilla, la leyenda suma «Tono claro = sin OC emitida.».
4. **Retrasados.** Los 3 embarques locales de diciembre dicen «Retrasado · en CD desde …», con la fecha de su Ingreso CD (01, 08 y 15 de diciembre).
5. **Subtítulo y búsqueda.** Una compra por aprobar que ya tiene número de OC se lee en el subtítulo como «Sin OC emitida: C-… (OC …, por aprobar)»; una en negociación, «C-… (en negociación)». Buscar por ese número de OC encuentra el embarque; buscar por el número de la compra, también.
6. **Tarjeta mixta** (si hay una). Va con el color normal del mes. «Por ingresar» dice «de ellas N sin OC emitida»; en «Por mes» y «Por marca», la parte sin OC emitida va en el tono claro dentro de la misma pastilla, por ejemplo «mar-2027 · 400 u (100 sin OC emitida)». La insignia conserva «Ingreso pendiente (Por recibir)». Si no hay ninguna mixta, anótalo y sigue.
7. **Mes de ingreso.** El filtro «Mes de ingreso» ofrece también los meses de los embarques sin OC emitida, y al elegir uno aparecen.
8. **El cuadre con «Por recibir» sigue valiendo.** «Por ingresar» de la cabecera, menos lo sin OC emitida, más la tarjeta «Sin embarque», da lo confirmado de «Por recibir».
9. **Detalle de un embarque todo sin OC emitida.** El bloque «Por ingresar» lista sus compras con un badge de etapa («Sin OC emitida · por aprobar», «Sin OC emitida · en negociación»). **No aparece [Validar]**: la barra dice «Nada con OC emitida que validar contra Por recibir.».
10. **Validar un mixto (escribe).** Si hay un embarque mixto: [Validar] abre el modal con las unidades firmes y la frase «Las N u sin OC emitida no están en Por recibir y no se validan.». Valido con la nota «PRUEBA BJ». **Limpieza:** «Quitar validación».
11. **Ayuda de fechas.** En uno de los 3, «Cambiar fechas» muestra la ayuda de las dos variantes: con el Ingreso al stock fijado, cambiar solo el Ingreso CD no mueve el mes ni el flujo; sin fijar (o con «Igualar al Ingreso CD»), el mes sigue al CD y las unidades, con OC emitida o sin ella, se mueven en el flujo. Cierro sin guardar.
12. **Variante A: retrasar solo el Ingreso CD (escribe).** En uno de los 3, con el Ingreso al stock **fijado**, cambio solo el Ingreso CD a enero de 2027 (motivo «PRUEBA BJ»). El mes de «Entra al stock» de la tarjeta no cambia y, en Compras › Flujo mensual, sus unidades siguen en el mismo mes. **Limpieza:** devuelvo el Ingreso CD a su fecha original.
13. **Variante B: el ingreso al stock sigue al CD (escribe).** En otro de los 3, con el Ingreso al stock **sin fijar** (o tras «Igualar al Ingreso CD»), muevo el Ingreso CD a enero de 2027 (motivo «PRUEBA BJ»). La tarjeta pasa a ene-2027, toma ese color y deja de estar «Retrasado». En Compras › Flujo mensual, sus unidades pasan de dic-2026 a ene-2027 en la fila «Posibles (sin OC)», no en «Ingresos (con OC)». **Limpieza:** devuelvo las dos fechas a las originales y compruebo que la tarjeta y el Flujo vuelven a dic-2026.
14. **Mover o partir, sin aplicar.** En un embarque con una compra sin OC emitida, «Mover o partir…» › «Mover OC», elijo esa compra y otro embarque: la vista previa dice «… por ingresar N → M u (de ellas X → 0 sin OC emitida)» en el origen y lo contrario en el destino, nunca «0 → 0». Cancelo sin aplicar.
15. **«Por cerrar» y alerta.** Hoy no hay compras sin OC emitida vencidas en embarques, así que la pestaña y la alerta se ven como antes y sin errores. Las reglas de cierre (sin [Cerrar], aviso por etapa, reprogramar) las probó QA con datos inventados; las verás cuando se publique el stock de diciembre si alguno de los 3 sigue en dic-2026.
16. **Inicio.** En «Cobertura de líneas», los avisos plegados bajo el título no repiten unidades: si hubiera compras sin OC emitida vencidas en embarques, saldrían en un aviso propio con «Reprogramar en «Por cerrar»»; las sueltas, en el de siempre con «Ir a Registro de compras». Hoy lo esperable es que el primero no aparezca.
17. **Comprador (C1).** Ve las mismas tarjetas, el tono claro y las cifras, y no ve [Cerrar] ni [Validar].

### En el celular (390 px, con la app instalada)

18. **Lista.** Repite los pasos 2 a 6: la cabecera, la tarjeta toda sin OC emitida (banda y recuadros en el tono claro, insignia «Sin OC emitida», «todas sin OC emitida») y, si la hay, la mixta. Cada pastilla del desglose va en una sola pieza, sin partir «(100 sin OC emitida)» en dos líneas. El subtítulo con las compras sin OC emitida no desborda y no hay scroll horizontal.
19. **Tono claro al sol.** Con el brillo normal del teléfono, el tono claro se distingue del color normal del mismo mes y el texto se lee bien.
20. **Detalle.** Abre uno de los 3: el bloque «Por ingresar» con los badges de etapa, la frase «Nada con OC emitida que validar contra Por recibir.» en lugar de [Validar] y la ayuda del diálogo de fechas (sin guardar) se ven completas.

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿Los 19 embarques nuevos en «Con pendiente» y los 3 retrasados son los que esperabas ver?
- ¿El tono claro distingue bien lo sin OC emitida de lo confirmado, en la PC y en el celular?
- ¿Siguen valiendo los valores por defecto (ficha §11)?
  - **563:** mientras un embarque tenga algo sin OC emitida vencido, no se cierra; el camino es reprogramar o, si es mixto, «Partir ingreso…» y cerrar el resto.
  - **562:** las compras sin OC emitida sin embarque no entran en «Por cerrar»; se reprograman desde la compra y en Inicio conservan su aviso con enlace a Registro.
  - **562:** la alerta de llegadas sale aunque lo único vencido sea sin OC emitida, porque mueve el Flujo igual.
  - **561:** las dos etapas de aprobación (JPA y SA) se muestran como «por aprobar», más corto para el celular.

## BK. Forma de pago de las compras y hoja de pagos comprometidos (hito de `0.40.0 · Pagos`, ficha `docs/modulos/08p-forma-de-pago.md`, §6, criterios 1 a 16; decisiones 570 a 584)

Contexto: desde esta versión cada compra dice cómo y cuándo se le paga al proveedor. Al crearla en Nueva compra se elige una de cinco modalidades (Adelanto, Contado, Crédito, Adelanto + contado, Adelanto + crédito) y se escriben a mano la fecha probable y el monto de cada parte. La casilla «Pagos con IGV» dice si los montos incluyen el IGV, y el pie compara la suma con el valor para pagar **solo como aviso**. El único bloqueo nuevo: sin forma de pago no se propone ni se emite la OC. Los cuatro roles marcan pagado en las compras con OC emitida; desmarcar es solo de gestión, con motivo. La hoja nueva **Pagos comprometidos** (`/compras/pagos`) suma lo que falta pagar por moneda, tipo y mes. Migraciones `0065` y `0066`. La segunda parte de la BK, más abajo, es de la `0.40.1 · Pagos`.

**Si la recorres con la `0.40.1` ya publicada**, cambia esto: el pie dice `0.40.1 · Pagos` (paso 1); el Excel de la hoja trae tres hojas y no una (paso 6); y la vista previa del importador avisa antes de aplicar qué compras quedarán sin forma de pago (paso 7). Las cifras de «76 compras» son del 2026-12-20: si ya se crearon o completaron compras, compara contra lo que diga el aviso al empezar.

**Esta sección escribe en producción.** Los pasos marcados **(escribe)** necesitan el «sí» de Javier en ese paso. Todo lo creado lleva **«PRUEBA-08P-n»** en la referencia y los motivos dicen «PRUEBA BK». Las compras de prueba suman como posibles en el Flujo, Huecos e Inicio hasta que se desestimen, y la que llega a OC emitida suma como firme hasta que se cancele: la limpieza (paso 21) las saca a todas. Una forma de pago guardada **no se puede borrar** (una compra con partes no vuelve a cero), así que la limpieza es desestimar o cancelar la compra; sus partes quedan en el historial.

**Prerrequisitos.**
- La `0.40.0 · Pagos` publicada y la `0065` y la `0066` aplicadas en Vector2 (las dos el 2026-12-20).
- Tu admin A (que también aprueba como JPA) y el comprador C1. Laptop con Chrome, e iPhone con la app instalada (o Chrome con una ventana de 390 px).
- Dos proveedores reales **con contacto completo** (lo pide emitir la OC desde la `0.35.7`): uno del exterior, para una compra en dólares, y uno local, para una en soles. Si puedes, un tercero con país distinto de Perú, para ver el aviso del IGV. Te los da el coordinador; no se escriben en el repo.
- Un archivo de importación de siempre (plantilla actual, sin hoja `PAGOS`) con una sola compra nueva, referencia «PRUEBA-08P-3», de un proveedor con contacto y una línea.

### En la PC (Chrome)

1. **Versión.** El pie del menú dice `0.40.0 · Pagos`.
2. **La hoja al publicar (A).** Compras muestra «Pagos comprometidos» justo después de «Registro de compras». La hoja abre sin cuadros («No hay pagos comprometidos con estos filtros.» · «Ninguna compra tiene partes sin pagar.») y con el aviso «76 compras no tienen forma de pago y no están en este cuadro: 66 con OC emitida (S/ …, costo sin IGV) y 10 sin OC emitida.» (más, si se crearon compras desde el 2026-12-20). [Ver en Registro] abre Registro con el filtro «Forma de pago: Sin forma de pago» y `forma_pago=sin` en la URL; cada fila lleva el chip ámbar «Sin forma de pago». Quitar el filtro desde la barra lo saca de la URL.
3. **Nueva compra en dólares (C1, escribe).** Creo «PRUEBA-08P-1» del proveedor del exterior, en USD, con dos líneas con costo.
   - «Pagos con IGV» viene **desmarcada**.
   - Sin elegir modalidad, «Guardar compra» no guarda: el foco va a «Indica la forma de pago.».
   - Elijo «Adelanto + crédito». En el adelanto, el selector en «%» y 30: la fila muestra el monto calculado.
   - «¿En cuántas cuotas?» en 3. Escribo las fechas **en desorden** (la tercera cuota con la fecha más temprana) y montos a mano en las dos primeras; en la última, «Completar con el saldo».
   - En una cuota pruebo «9,44»: lo rechaza con un mensaje. «1,000.00» lo acepta como mil.
   - El pie dice «Diferencia: 0.00 (0.0 %)» en verde. Guardo.
   - En el detalle, la tarjeta «Forma de pago» dice «Adelanto + crédito: 1 + 3» y «Pagos con IGV: no», y lista las cuotas ordenadas por fecha como «Crédito 1 de 3», «2 de 3» y «3 de 3», todas «Por pagar».
4. **Compra local con IGV (A, escribe).** En Nueva compra, «PRUEBA-08P-2», en soles, con una línea con costo.
   - Si tengo el proveedor de otro país: lo elijo con soles y la casilla marcada, y aparece «El proveedor es de …: revisa si lleva IGV.». Lo cambio por el local y el aviso desaparece.
   - La casilla viene **marcada**. El pie muestra el valor para pagar con IGV y, debajo, en gris, «Costo vigente S/ … + IGV 18 %».
   - Elijo «Crédito», 2 cuotas con fechas futuras, y escribo montos que suman **el costo sin IGV**: el pie se pone en ámbar con la diferencia y el porcentaje. **Guardo igual**: no hay bloqueo.
   - El detalle muestra el aviso de que los pagos no cuadran, con las dos cifras y la diferencia.
5. **La hoja con lo sin OC emitida (A).** En Pagos comprometidos aparecen las dos compras de prueba:
   - un bloque «Soles (S/)» y debajo uno «Dólares (US$)», siempre en ese orden;
   - las cifras de las dos compras van en el tono claro del color del mes, con «(… sin OC emitida)» en la celda, y los KPIs dicen «de ellas N sin OC emitida»;
   - en el detalle por proveedor, «C-… · sin OC emitida · negociación», con «Registrada por» y **sin** [Marcar pagado] (son borradores);
   - el aviso de arriba sigue diciendo las 76 (las dos de prueba ya tienen forma de pago).
6. **Filtros y Excel (A).**
   - «Incluir compras sin OC emitida» apagado: las dos desaparecen y la hoja queda vacía. Lo vuelvo a encender.
   - Moneda «USD» deja solo el bloque de dólares; el chip «Crédito» deja solo esa fila; la búsqueda por el número de la compra la encuentra. Todo queda en la URL y sigue al recargar; «Quitar filtros» conserva la búsqueda.
   - Con la ventana en 18 meses y la ventana del navegador angosta, al desplazar el cuadro hacia la derecha la columna «Total» queda fija, con sombra; el detalle también.
   - «Descargar Excel» baja `pagos-comprometidos-aaaa-mm-dd.xlsx` con la hoja `PAGOS`: la primera fila dice la fecha y los filtros; las columnas traen «OC» (con «—» si no hay número), «Firme o sin OC emitida», «Registrada por» y «Pagos con IGV». Abre sin avisos de reparación.
7. **Importar (C1, escribe).** Importo el archivo de «PRUEBA-08P-3» y aplico. El resumen dice «1 compra quedó sin forma de pago. Complétala para que cuente en Pagos comprometidos.», con una fila (número, proveedor, referencia y etapa) y el enlace «Completar», que abre su detalle. Ahí sale el aviso «Esta compra no tiene forma de pago…» con «Completar forma de pago», y en Registro la compra lleva el chip. El aviso de la hoja sube en uno.
8. **Proponer sin forma de pago (C1, escribe).** En «PRUEBA-08P-3», «Enviar a aprobación» no la propone: dice que falta la forma de pago y ofrece «Completar forma de pago». La completo («Contado», una parte, con «Completar con el saldo»), el chip desaparece y ahora sí la propongo.
9. **Proponer con pagos que no cuadran (A, escribe).** «PRUEBA-08P-2» (la del paso 4, que no cuadra) **sí** se propone; el aviso de cuadre sigue a la vista.
10. **En aprobación (A).**
    - En «PRUEBA-08P-2», ya en propuesta o aprobación JPA, la tarjeta «Forma de pago» no ofrece «Editar forma de pago».
    - En una de las 4 compras reales en Aprobación JPA, que no tienen forma de pago, aparece «Completar forma de pago». Lo abro y cierro **sin guardar** (salvo que Javier quiera cargar ahí su forma de pago real).
11. **Emitir la OC (A, escribe).** Llevo «PRUEBA-08P-2» hasta Aprobación SA como se hace hoy y pulso «Emitir OC». El diálogo resume la forma de pago (modalidad, partes y cuadre) y muestra en ámbar que no cuadra, sin frenar. Emito con un número de OC de prueba que Javier elija, que no choque con uno real. (Sin forma de pago el diálogo no deja emitir, pero con datos de prueba no se llega a Aprobación SA sin ella; lo cubren las pruebas automáticas, R-11.)
12. **Editar con OC emitida (A, escribe).** En «PRUEBA-08P-2», «Editar forma de pago» abre la ventana con el editor y pide motivo. Cambio la fecha de la cuota 2 y corrijo los montos para que cuadren con el IGV (el pie pasa a verde). Guardo con el motivo «PRUEBA BK». El historial muestra el cambio con antes y después (por ejemplo, «Crédito 2 de 2 · 15-mar-27 → 30-mar-27», con las fechas de la prueba) y el motivo. (Que la validación de embarques siga vigente después de editar los pagos lo cubren las pruebas automáticas, R-14: la compra de prueba no está en un embarque validado.)
13. **El comprador marca pagado (C1, escribe).** En «PRUEBA-08P-2», que no es suya:
    - ve [Marcar pagado] en cada cuota y no ve «Editar forma de pago»;
    - en la cuota 1, el diálogo propone la fecha de hoy y no acepta una futura; marco con la fecha de ayer;
    - la cuota queda «Pagado el …» y C1 no ve [Desmarcar];
    - en «PRUEBA-08P-1» (borrador) no hay [Marcar pagado].
14. **Marcar desde la hoja (A, escribe).** En Pagos comprometidos, «PRUEBA-08P-2» ya va en el color normal del mes (firme), con «OC …» en su rótulo. La cuota 2 trae [Marcar pagado] dentro de la columna «Total». La marco: sale «Crédito 2 de 2 de C-… marcado como pagado. Ya no suma; queda en el historial.», y los KPIs y el cuadro bajan en ese monto al instante, sin recargar. La parte queda como «Pagado el …», sin avisos y con [Desmarcar].
15. **Desmarcar (A, escribe).** [Desmarcar] en esa cuota pide el motivo y sin él no deja. Con «PRUEBA BK», la cuota vuelve a «Por pagar» y a sumar. En el detalle, el historial muestra el desmarcado con el motivo.
16. **Cancelar con un pago marcado (A, escribe; es parte de la limpieza).** En «PRUEBA-08P-2», «Cancelar compra» avisa «Tiene 1 pago marcado como pagado: queda en el historial.» y deja cancelar. Cancelo con el motivo «PRUEBA BK, se cancela al terminar». La compra desaparece de la hoja.
17. **El comprador en la hoja (C1).** Abre Pagos comprometidos: ve los mismos bloques y cifras (en «Mis compras» si tiene GM asignados) y, en las compras con OC emitida, [Marcar pagado] pero nunca [Desmarcar].

### En el celular (390 px, con la app instalada)

18. **Nueva compra (C1, escribe).** Creo «PRUEBA-08P-4» con «Adelanto + contado»:
    - cada parte es una tarjeta apilada, con el tipo como etiqueta y la fecha y el monto a todo el ancho; los botones se tocan sin errar;
    - el pie queda fijo abajo en una sola línea («Pagos S/ … de … · Dif …»); al tocarlo se abre el detalle del cuadre;
    - pongo el adelanto con **la fecha de ayer**: sale el aviso de que la fecha ya pasó, sin bloquear;
    - sin scroll horizontal. Guardo.
19. **Detalle.** En «PRUEBA-08P-4», la tarjeta «Forma de pago» muestra las partes como tarjetas, el adelanto con «Vencido» en ámbar. «Editar forma de pago» abre el editor a pantalla completa, con los botones abajo. Cierro sin guardar.
20. **La hoja en el celular.** Los KPIs se apilan; en lugar del cuadro hay una tarjeta por mes, con «Vencido» primero (trae el adelanto de ayer), el total, el desglose por tipo y los proveedores ordenados por monto. Tocar un proveedor abre su detalle a pantalla completa, sin [Marcar pagado] (es un borrador). Sin scroll horizontal.

### Limpieza

21. **Limpieza (A, escribe).** Desestimo «PRUEBA-08P-1», «PRUEBA-08P-3» y «PRUEBA-08P-4» con el motivo «PRUEBA BK, se desestima al terminar» («PRUEBA-08P-2» ya quedó cancelada en el paso 16). La hoja vuelve a quedar sin cuadros y el aviso vuelve a las 76 compras de antes (o a las que hubiera, más las reales que Javier haya completado).

Además, en cada paso: no hay errores en la consola.

**Validación de negocio (Javier).**
- ¿Las cinco modalidades cubren todas las formas en que pagas a tus proveedores?
- ¿La hoja te sirve como flujo de caja de lo comprometido? ¿Se entiende «Vencido sin marcar como pagado»?
- ¿Cómo vas a completar la forma de pago de las 76 compras de hoy: a mano, o con la hoja `PAGOS` del importador (desde la `0.40.1`), que también carga lo ya pagado?
- Las 37 compras de proveedores de EE. UU. siguen registradas en soles, y así salen en la hoja: ¿cuándo y cómo las corregimos? Es una tarea de datos aparte.
- ¿Siguen valiendo los valores por defecto (ficha §11)?
  - **572:** «Pagos con IGV» viene marcada en soles y desmarcada en dólares, con aviso si el proveedor es de otro país.
  - **572:** el cuadre avisa cuando la diferencia pasa de 1.00 en la moneda de la compra.
  - **577:** la hoja muestra 12 meses desde el actual (se puede pasar a 6 o 18).

## BK, segunda parte. Importar la forma de pago y completar la hoja (hito de `0.40.1 · Pagos`, ficha `docs/modulos/08p-forma-de-pago.md`, §6, criterios 17 a 23; decisiones 573, 577, 579, 582 y 585 a 589)

Contexto: la forma de pago ya se puede cargar desde Excel, con la hoja `PAGOS` del importador de compras. Sirve para compras nuevas y, sobre todo, para completar de una vez las que ya existen, con un archivo solo con esa hoja. Lo ya pagado entra con `PAGADO_EL`. La hoja Pagos comprometidos suma «Todo en soles (referencial)», «Mostrar pagados» y un Excel de tres hojas. Las fechas de pago avisan si no calzan con la llegada, sin bloquear. Migración `0067`.

**Esta sección escribe en producción.** Los pasos marcados **(escribe)** necesitan el «sí» de Javier en ese paso. Todo lo creado lleva **«PRUEBA-08P2-n»** en la referencia (el embarque, «PRUEBA-08P2-EMB») y los motivos dicen «PRUEBA BK».

**Ningún paso toca una compra real.** Una parte marcada como pagada deja historial y una forma de pago guardada no se borra; por eso `PAGADO_EL` se prueba con «PRUEBA-08P2-2», creada con la **carga inicial**. Es la única vía que deja una compra con la OC emitida y sin forma de pago, la misma situación de las compras actuales. Hasta la limpieza (paso 19) esa compra suma 1 unidad como firme en el Flujo; las otras tres, como posibles. En cualquier vista previa, **si aparece una compra que no sea «PRUEBA-08P2-n», no apliques y avisa.**

**Prerrequisitos.**
- La `0.40.1 · Pagos` publicada y la `0067` aplicada en Vector2 (aplicada el 2026-12-22).
- Tu admin A (que también aprueba como JPA), un planner P si lo hay (si no, A hace su parte) y el comprador C1. Laptop con Chrome y **Microsoft Excel**, e iPhone con la app instalada (o Chrome con una ventana de 390 px).
- Un proveedor real **con contacto completo**, del exterior. Te lo da el coordinador; no se escribe en el repo.
- Cuatro archivos, armados con la plantilla del paso 2. Todas las compras van en USD, con **una línea de 1 unidad y costo 1000**, y con llegada en un mes futuro.

| Archivo | Hoja `COMPRAS` | Hoja `PAGOS` |
|---|---|---|
| A | «PRUEBA-08P2-3» y «PRUEBA-08P2-4» | de la 3: ADELANTO 300 y CREDITO 700, con `CON_IGV` = NO en la primera fila; de la 4: ADELANTO 300 y CONTADO con el monto **`1,5` escrito como texto** (con un apóstrofo delante) |
| B | vacía | las dos filas de la 3, iguales, y las dos de la 4 con el CONTADO corregido a 700 |
| C | solo «PRUEBA-08P2-2», con fecha de compra de hace un mes | sin filas (borra las de ejemplo) |
| D | vacía | de la 2: ADELANTO 300 con `FECHA` y `PAGADO_EL` de ayer, y CREDITO 700 con fecha futura |

### En la PC (Chrome)

1. **Versión.** El pie del menú dice `0.40.1 · Pagos`.
2. **Plantilla (C1).** En Registro › «Importar compras», «Descargar plantilla (Excel)». Ábrela en Microsoft Excel:
   - trae la hoja `PAGOS` con `PROVEEDOR`, `REFERENCIA`, `CON_IGV`, `TIPO`, `FECHA`, `MONTO`, `NOTA` y `PAGADO_EL`, y dos filas de ejemplo;
   - INSTRUCCIONES tiene la sección «FORMA DE PAGO (HOJA PAGOS)», con las cinco modalidades y una fila por columna. El plegable «¿Cómo lleno el archivo?» dice lo mismo;
   - una fecha escrita en `FECHA` se ve como fecha y un monto, con dos decimales.
3. **Avisos de fecha (C1, escribe).** En Nueva compra creo «PRUEBA-08P2-1», una línea de 1 unidad, costo 1000, que llega en un mes futuro; «Adelanto + contado».
   - Pongo el adelanto **después** del mes de llegada: bajo su fila sale «Un adelanto se paga antes de que llegue la mercadería (llega en …).».
   - Lo cambio a una fecha anterior a la llegada y el contado al mes de llegada: los avisos desaparecen.
   - Vuelvo a poner el adelanto tarde y **guardo igual**: no bloquea. En Registro, la compra lleva el chip «Revisar fechas de pago» y la columna «Forma de pago» dice «Adel. + cont.».
   - En el detalle, «Editar forma de pago»: dejo el adelanto antes de la llegada y el contado en el mes de llegada. El chip desaparece.
4. **Mover el embarque recalcula el aviso (A, escribe).** Creo el embarque «PRUEBA-08P2-EMB», **con el código escrito a mano** y el Ingreso CD en el mes de llegada, y le asigno «PRUEBA-08P2-1» («Asignar a embarque…»). Con «Cambiar fechas» llevo el Ingreso CD tres meses más adelante, con el Ingreso al stock sin fijar y el motivo «PRUEBA BK».
   - En el detalle de la compra, la fecha del contado **no cambió**, y debajo sale «El contado se paga al recibir: la mercadería llega en …».
   - En Registro vuelve el chip «Revisar fechas de pago».
5. **Filtros de Registro (A).** «Más filtros» › «Forma de pago» ofrece Todas, Sin forma de pago, Pagos no cuadran y Revisar fechas de pago. Con la última aparece «PRUEBA-08P2-1»; el filtro queda en la URL (`forma_pago=con_avisos`) y se quita desde la barra.
6. **Importar compras con `PAGOS` (C1, escribe).** Subo el archivo A y previsualizo.
   - «Forma de pago (hoja PAGOS)»: la 3 entra con «Adelanto + crédito: 1 + 1» y «Sin IGV».
   - «Filas de la hoja PAGOS que no entran» lista las dos filas de la 4: la del `1,5`, con «no es un monto claro», y la otra, «Entra cuando corrijas la fila …». El número es el de la fila en Excel. «Descargar estas filas (CSV)» las baja.
   - Aplico: se crean **las dos** compras. La 3, con su forma de pago; la 4, «Sin forma de pago», con el enlace «Completar».
7. **Completar con un archivo solo con `PAGOS` (C1, escribe).** Subo el archivo B.
   - No pide elegir columnas: el paso 2 se llama «Revisar» y dice que el archivo no trae compras nuevas.
   - La vista previa dice «Se completará la forma de pago de 1 compra.»; la 4 sale «Se completa» y la 3, «Ya la tenía igual».
   - El botón dice «Aplicar · completa 1 compra». Aplico: la 4 queda con «Adelanto + contado: 1 + 1» y no se creó ninguna compra.
8. **No sobrescribe ni duplica (C1).** Subo otra vez el archivo B y previsualizo: las dos salen «Ya la tenía igual» y el botón dice «Aplicar · nada que completar». Cambio en el Excel un monto de la 3 y previsualizo de nuevo: sale «Ya tiene otra forma de pago» y no se puede aplicar.
9. **Compra con OC emitida y sin forma de pago (A, escribe).** En el importador marco «Carga inicial de compras ya hechas», con el motivo «PRUEBA BK», subo el archivo C, compruebo que solo trae «PRUEBA-08P2-2» y aplico. Queda con la OC emitida, el sello «Sin aprobación» y «Sin forma de pago». **Desmarca la casilla al terminar.**
10. **La hoja `SIN_FORMA_DE_PAGO` (A).** En Pagos comprometidos, «Descargar Excel». Trae `PAGOS`, `POR_MES` y `SIN_FORMA_DE_PAGO`, y abre sin avisos de reparación. «PRUEBA-08P2-2» está en la tercera, con «OC EMITIDA» en Sí y cómo completarla. Copio de ahí su `PROVEEDOR` y su `REFERENCIA` al archivo D.
11. **El Excel de Pagos comprometidos no se importa (A).** Subo ese mismo Excel al importador: lo rechaza y dice qué columnas le faltan a su hoja `PAGOS`. No se envía nada.
12. **`PAGADO_EL` como comprador (C1).** Subo el archivo D y previsualizo: la fila pagada dice «No admite pagos ya hechos», con «No puedes importar pagos ya hechos: lo hacen el administrador, el planner o el gerente de compras.»; la otra, que entra cuando se corrija la primera. El botón dice «Aplicar · nada que completar».
13. **`PAGADO_EL` como planner (P o A, escribe).** Con el mismo archivo D, la vista previa dice «Se completará la forma de pago de 1 compra. Entran 2 partes de pago: 1 ya pagada y 1 por pagar.». Al aplicar, el diálogo avisa que las partes pagadas quedan marcadas a mi nombre. En el detalle, el adelanto dice «Pagado el …», con la fecha de ayer, y el crédito, «Por pagar». El historial dice de qué archivo vino.
14. **Todo en soles (A).** En Pagos comprometidos, Moneda › «Todo en soles (referencial)»: queda un solo bloque, con la frase «Los pagos en dólares van convertidos al TC teórico S/ … por US$ (versión …), referencial. Se siguen pagando en dólares.». Cada parte de las compras de prueba muestra debajo su monto en dólares. Vuelvo a «Todas, por separado».
15. **Mostrar pagados (A).** Anoto los cuatro KPIs y enciendo «Mostrar pagados».
    - Aparece la columna gris «Pagado (últimos 12 meses)», a la izquierda de «Vencido», con los US$ 300 de «PRUEBA-08P2-2».
    - En el detalle, esa parte dice «Pagado el …» y quién la marcó.
    - **Los KPIs y el «Total» no cambian.**
    - «Descargar Excel»: `PAGOS` suma «Pagado el» y «Marcado por».
16. **Correo a SA (A, escribe).** Envío «PRUEBA-08P2-1» a aprobación y la apruebo como JPA. En «Enviar a SA por correo…» (puede abrirse solo), la vista previa trae «Forma de pago» con las dos partes, su fecha, su monto y el total. **Cierro sin abrir el correo, sin copiarlo y sin registrar el envío.** Si una compra real en Aprobación JPA sigue sin forma de pago, abro su vista previa solo para leer «Sin forma de pago» y cierro igual. Si no hay ninguna, lo cubren las pruebas automáticas (R-37).

### En el celular (390 px, con la app instalada)

17. **Registro e importador (C1).**
    - En Registro, la tarjeta de «PRUEBA-08P2-1» muestra «Pago: …» y el chip «Revisar fechas de pago» sin desbordar.
    - En el importador subo el archivo B y **solo previsualizo**: las tablas de `PAGOS` son tarjetas, los botones se tocan sin errar y no hay scroll horizontal.
    - En el detalle de «PRUEBA-08P2-4», «Editar forma de pago»: pongo el adelanto después de la llegada, el aviso se lee completo bajo su fila y cierro **sin guardar**.
18. **Pagos comprometidos (A).** Enciendo «Mostrar pagados»: la última tarjeta es «Pagado (últimos 12 meses)», en gris, y su total no suma en los KPIs. Paso a «Todo en soles (referencial)»: la frase del tipo de cambio se lee entera y cada parte conserva su monto en dólares. Sin scroll horizontal.

### Limpieza

19. **Limpieza (A, escribe), en este orden.**
    1. En «PRUEBA-08P2-2», **[Desmarcar] el adelanto antes de cancelar**, con el motivo «PRUEBA BK». Si se cancela con el pago marcado, sigue saliendo en «Mostrar pagados» durante 12 meses.
    2. «Cancelar compra» en «PRUEBA-08P2-2», con el motivo «PRUEBA BK, se cancela al terminar».
    3. Desestimo «PRUEBA-08P2-1», «PRUEBA-08P2-3» y «PRUEBA-08P2-4», con el mismo motivo, y cancelo el embarque «PRUEBA-08P2-EMB».
    4. Si se recorrió la primera parte, «PRUEBA-08P-2» quedó cancelada con una cuota pagada (paso 16 de aquella): la abro y la desmarco igual.
    5. Con «Mostrar pagados» encendido, busco en Pagos comprometidos el número (C-…) de cada compra de prueba: no queda ninguna. Las compras siguen en Registro como canceladas o desestimadas, con su historial.

Además, en cada paso: no hay errores en la consola.

Los criterios 17 a 23 de la ficha quedan cubiertos así: 17 en los pasos 3 a 5; 18 en el 2; 19 en el 6 al 8; 20 en el 9 al 13; 21 en el 14; 22 en el 15; y 23 en el 10 y el 16. El 24 es de las puertas automáticas.

**Validación de negocio (Javier).**
- ¿Vas a completar las compras actuales con la hoja `PAGOS`? ¿Desde qué fecha de pago quieres cargar lo ya pagado?
- **Antes de cargar:** 37 compras de proveedores de EE. UU. siguen registradas en soles. No cambiar su moneda ni cargar todavía sus pagos: el cambio no convierte el costo ni los montos. Primero hay que confirmar qué incluye ese costo (pregunta 1 de 08q). ¿Lo confirmas?
- ¿Los avisos de fecha ayudan o hacen ruido?
- ¿Siguen valiendo los valores por defecto (ficha §11)?
  - **573:** el aviso de crédito lejano sale a más de 180 días de la última llegada.
  - **577:** «Mostrar pagados» trae los últimos 12 meses, en una sola columna.

## BL. Compras por viaje y Proforma interna (hito de `0.41.0 · Proformas`, ficha `docs/modulos/08q-proformas-y-compras-por-viaje.md`, §10.1; decisiones 590 a 596, 602 a 605 y 609 a 612)

Contexto: Compras tiene una pantalla nueva, **Proformas** (`/compras/proformas`), con dos pestañas. «Compras por viaje» dice qué se compró en cada viaje, a quién, cuánto y a qué costo; «Proforma interna» lo muestra línea por línea. Las dos se descargan en Excel. **Todavía no reemplaza la proforma de COTBV:** no trae sus fotos y descripciones, ni la proforma para el proveedor, el PDF, el PVP o el CV.

**Esta sección es de lectura.** Ningún paso crea, cambia ni cancela una compra. Lo único que se mueve es el viaje activo de tu propio navegador, y el paso 14 lo devuelve. En el detalle de un viaje, no pulses «Editar», «Cerrar viaje» ni «Cancelar viaje».

**No copies cifras, proveedores ni marcas reales** en el informe ni en el chat: basta «coincide», «sale menos» o «sale más». Los Excel se quedan en tu equipo.

**Prerrequisitos.**
- La `0.41.0 · Proformas` a la vista. Se construyó para que Javier la vea antes de publicarla: él dice en qué dirección se recorre.
- El admin A y el comprador C1. Laptop con Chrome y Excel, e iPhone con la app instalada (o Chrome con una ventana de 390 px).
- COTBV abierto en otra pestaña, en «Compras por viaje».
- Javier elige y anota aparte: un viaje al que **no le había llegado nada** antes del 1 de diciembre de 2026 (**viaje 1**), uno que **ya había recibido una parte** (**viaje 2**), una compra **sin** unidades canceladas y, si hay, un viaje con alguna unidad cancelada.

### En la PC (Chrome)

1. **Versión y menú (A).** El pie dice `0.41.0 · Proformas`. Compras muestra «Proformas» justo después de «Viajes y embarques», y abre en «Compras por viaje».
2. **Los dos bloques (A).** «En viajes» y «Sin viaje» van separados, cada uno con compras, líneas, unidades, «Total US$», «Total S/» y «De ello, sin OC».
   - Una moneda sin líneas dice «—», nunca 0.00. En ninguna parte hay un total que junte soles y dólares.
   - Las líneas, las unidades y cada moneda de los dos bloques suman el pie del cuadro de abajo.
   - En ninguna parte dice «locales».
3. **Agrupar (A).** Con «Agrupar por: Viaje», el viaje de código más alto (el más reciente) va primero y «Sin viaje», al final. Abro uno: salen sus proveedores y suman lo de su fila. Cambio a «Proveedor»: el pie da los mismos totales, y al abrir un proveedor salen sus viajes.
4. **Contra COTBV, viaje 1 (A).** En COTBV filtro ese viaje y anoto la cantidad de cada proveedor. En Vector2 abro ese viaje en el cuadro. **Las unidades por proveedor deben coincidir.** Los importes no se comparan: COTBV está en dólares y aquí la mayoría de los costos está en soles.
5. **Contra COTBV, viaje 2 (A).** Lo mismo. **Vector2 debe mostrar menos**, porque «Por recibir» no traía lo que ya había llegado. Si sale igual o con más, es un hallazgo.
6. **Ver líneas y volver (A).** Con dos viajes abiertos y la página desplazada, pulso «Ver líneas» de un proveedor: abre «Proforma interna» con ese viaje y ese proveedor. «Atrás» del navegador vuelve al cuadro con los mismos grupos abiertos y en la misma posición.
7. **Proforma interna (A).** Quito los filtros y abro la pestaña.
   - Arriba dice «N de M líneas». Si tengo un viaje activo, «Ver todos los viajes» las muestra todas y la barra vuelve a mi viaje activo con «Volver al viaje activo».
   - Cada fila lleva a la derecha su total con la moneda y, debajo, las unidades por el costo registrado («50 u × S/ 20.00») o «Sin costo». El pie da las unidades y un total por moneda.
   - Foto y Descripción aparecen solo si alguna línea a la vista las tiene cargadas en Compras › Fotos.
   - Angosto la ventana hasta 1 024 px y desplazo la tabla de lado: ninguna cifra se ve cortada, y arriba se lee hacia dónde hay más columnas.
   - Con más de 100 líneas, «Ver 100 más» agrega filas y **los totales no cambian**.
8. **Contra el Registro (A).** Busco por su número la compra sin canceladas y pulso el enlace: abre su detalle en el Registro. Mismas unidades y mismo costo, salvo centavos.
9. **Filtros (A).** Pruebo proveedor, búsqueda (dos palabras: un proveedor y una marca), fechas de compra en «Más filtros» e «Incluir compras sin OC» apagado.
   - Con el interruptor apagado, «De ello, sin OC» queda en «—» y bajan las unidades.
   - Todo queda en la URL y sigue al recargar. (El viaje elegido en la barra «Viaje activo» no va en la URL: es la preferencia de cada persona.)
   - «Quitar filtros» los limpia y conserva la búsqueda.
10. **Los avisos (A).**
    - Con compras de la carga inicial a la vista, una nota dice cuántas son y que un viaje puede mostrar menos de lo que se compró.
    - Con costos en soles, un solo aviso dice que se muestran como se registraron y que falta confirmar qué incluyen. Al filtrar solo compras en dólares, desaparece.
    - No hay PVP, CV, margen ni FOB en ninguna columna.
11. **Excel (A).** «Descargar Excel» desde cada pestaña baja `compras-por-viaje-aaaa-mm-dd.xlsx` y `proforma-interna-aaaa-mm-dd.xlsx`. Los dos traen `COMPRAS`, `POR_VIAJE`, `POR_PROVEEDOR` y `FILTROS`, y abren sin avisos de reparación. En `COMPRAS`, la suma de «Total US$» y la de «Total S/» dan los totales de la pantalla. `FILTROS` dice lo que estaba filtrado.
12. **Proforma del viaje (A).** En Viajes y embarques abro el viaje 1 y pulso «Proforma del viaje»: abre su proforma interna. Si no es mi viaje activo, dice «Tu viaje activo no cambió.».
    - En un viaje con unidades canceladas, una frase dice cuántas son y que la Proforma las descuenta. La diferencia de unidades entre las dos pantallas es esa.
    - Un viaje cancelado no ofrece el botón.
13. **El comprador (C1).** Ve la misma entrada, las mismas dos pestañas y las mismas cifras que A, y descarga el Excel.
14. **Viaje activo (A).** Anoto el mío. En la barra «Viaje activo» de la Proforma interna elijo «Sin viaje» (sin «locales»): la lista cambia. Voy al Registro: también quedó en «Sin viaje». «Compras por viaje» sigue mostrando todos. **Devuelvo el viaje activo anotado.**

### En el celular (390 px, con la app instalada)

15. **Compras por viaje (C1).** «En viajes» y «Sin viaje» son dos tarjetas, y debajo hay una por viaje, con «Total US$» y «Total S/» en renglones separados. «Por proveedor» abre el reparto. «Ver líneas» y volver atrás conservan el lugar.
16. **Proforma interna (C1).** Una tarjeta por línea, con género y línea de título («Lote al barrer» si no los tiene). «Ver más» muestra el costo registrado, la compra, el viaje, las tallas y la llegada. Los botones se tocan sin errar, nada se sale de la pantalla y no hay scroll horizontal.

Además, en cada paso: no hay errores en la consola, y nada tarda más de 3 s en abrir.

**Validación de negocio (Javier).**
- «Sin viaje», agrupado por proveedor: ¿se entiende qué hay ahí?
- Con el Excel de un viaje abierto: ¿qué le falta para dejar de usar el de COTBV?
- ¿Está bien «Compras por viaje» como pestaña, o la quieres como entrada propia del menú? (decisión 591)
- ¿Está bien que los cuatro roles vean y descarguen todo, con costos? (decisión 602)
- Las preguntas de la ficha §15. La que más abre es la primera: ¿el costo en soles de las importaciones ya incluye el factor de importación y el tipo de cambio, sin IGV? Mira dos o tres compras.
- ¿Se publica?
