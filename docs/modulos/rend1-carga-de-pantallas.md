# REND 1 · Carga de pantallas: caché del contexto de cálculo, una sola lectura de la proyección y lecturas en paralelo

> **Estado:** ficha para el `arquitecto-revisor`, después la construye `backend`. Sin migración, sin rutas nuevas y sin cambios visibles.
> **Número y versión:** prefijo `REND 1` (commits `REND1:`). Versión `0.35.2 · REND 1`, un parche según la regla de la 491 (es un arreglo y no suma ninguna función visible). Si Javier quiere `0.36.0`, como decía el pedido, hay que registrarlo como excepción a la 491 (pregunta 1). Toma la **decisión 493** y la **sección AX** del checklist. La ficha 16b, en pausa, pasa a tomar números **desde la 494** y la sección **AY**: hay que corregir su nota de pausa cuando se registre la 493.
> **Origen:** diagnóstico de rendimiento del 2026-12-13, aprobado por Javier (arreglos 1, 2 y 4). Proyección, Seguimiento, Dirección y Maestros tardan de 8 a 15 s. Una carga de Proyección de 8,4 s hizo 176 llamadas a PostgREST. Cada llamada tarda 145–330 ms (p50) entre Railway (IAD) y la base Micro (ca-central-1), con un tope de 60 conexiones.

## 1. Objetivo

Que abrir esas cuatro pantallas haga **muchas menos llamadas a PostgREST y en menos rondas**, sin cambiar un solo byte de las respuestas. Se hacen tres cosas. (a) Leer los maestros y armar el contexto de cálculo **una vez por cada «época» de maestros**, no 3 a 8 veces por carga. (b) Leer las filas de la proyección **una vez por revisión**. (c) Lanzar en paralelo las lecturas que no dependen una de otra, con un tope de lecturas a la vez por petición. Ninguna escritura usa datos cacheados.

### 1.1 Diagnóstico revisado contra el código (0.35.1)

- **Confirmado.** `cargarContextoCalculo` (`src/lib/proyeccion/contexto.ts:220-248`) lee en tres fases seguidas. `cargarEstadoNivel` se lee dos veces: dentro de `cargarCatalogo` (`contexto.ts:67`) y dentro de `cargarEstadoGml` (`src/lib/marcas/gml/estado.ts:37`). En la primera carga se llama desde `leerEstadoInicial` (`servicio.ts:364`), `leerProyeccion` (`servicio.ts:459`) y `argumentosDeCierre` (`direccion/cierre.ts:120`, vía `saludDe`/`vivaParaApi`, `servicio-viva.ts:35,106`). Los cuatro GET de marcas (`/api/marcas`, `gml-especial`, `gml-especial/vigentes`) cargan `cargarEstadoGml` completo cada vez.
- **Además.** `leerHuellasComposicion` vuelve a leer `agrupaciones_estacionalidad` y `equivalencias`, una vez por temporada (2 × 2–4 llamadas), aunque esos mismos datos ya están en el catálogo.
- **Corregido.** En `leerEstadoInicial`, el bucle de `desactualizadaDe` (con `vigentes` ya pasado y sin `leerNiveles`) y `factoresConPendientes` (que hace `void d`) **no leen la base**. Lo único que va en serie y sí lee es `vigentesDe`.
- **Corregido.** `lineas` y `genero_mundo_linea` caben en una página de 1 000 filas. Pasarlos a `leerTodoEnParalelo` sumaría la llamada de la cuenta sin ahorrar ninguna ronda, así que solo se paraleliza `equivalencias` (unas 2 336 filas, 3 páginas).
- **Corregido (Seguimiento).** `cachePlan` ya junta las lecturas de una misma clave (*single-flight*). Lo que se repite tres veces es `leerContexto` → `leerMaestros` (`direccion/contexto.ts:58`). Ese `leerMaestros` tiene un TTL de 60 s, pero no junta lecturas ni se invalida al escribir: en frío, las tres llamadas leen `cargarCatalogo` completo.
- **Sin cambio.** `venta_mensual_tienda` ya está cacheada por huella de cargas (`curvas/cache-venta-tienda.ts`).

## 2. Modelo de datos

**Sin cambios en la base.** No hay migración, ni RPC nueva, ni índices. Lo nuevo vive en la memoria del proceso. Railway corre **una sola instancia** (PLAN y `direccion/cache.ts`); si algún día corre más de una, esta ficha deja de ser válida (R9).

### 2.1 Época de maestros (`src/lib/api/epoca-maestros.ts`, nuevo, sin `@supabase/*`)

- Es un contador entero del proceso. Expone `epocaMaestros()`, `invalidarMaestros()` y `trasEscribirMaestros(fn)`. Este último ejecuta `fn` y, en un `finally`, sube la época **haya salido bien o mal** (un importador puede dejar una escritura a medias).
- Expone también `RUTAS_QUE_INVALIDAN`: la lista de prefijos de §2.4 que usa la prueba estática.
- *Por qué una época y no una huella de contenido.* Sacar una huella de los ~12 maestros exige una lectura por tabla (`max(updated_at)`), que es justo lo que se quiere evitar, y una RPC que lo resuma en una sola llamada exigiría una migración (fuera de alcance, §7). Con una sola instancia, la época ve todas las escrituras hechas desde la app. El TTL cubre lo demás (§6, riesgos).

### 2.2 Cachés nuevas (todas con `CacheDireccion` de `src/lib/direccion/cache.ts`: *single-flight*, congelado profundo, no guarda errores, descarte LRU, `vigente()` comprobado al terminar la lectura)

| Caché (archivo) | Qué guarda | Clave exacta | TTL | Máx. | `vigente()` (si falla, se devuelve el dato pero no se guarda) |
|---|---|---|---|---|---|
| `cacheNivel` (`proyeccion/cache-contexto.ts`) | `cargarEstadoNivel` | `nivel\|e{época}` | 60 s | 2 | la época no cambió desde que empezó |
| `cacheCatalogo` (ídem) | lo que devuelve `cargarCatalogo` (armado con `cacheNivel`) | `catalogo\|e{época}` | 60 s | 2 | ídem |
| `cacheEstadoGml` (ídem) | `EstadoGmlCargado` (armado con `cacheNivel`) | `gml\|e{época}` | 60 s | 2 | ídem |
| `cacheContexto` (ídem) | `ContextoCalculo` con `{ conEat: false, conFlujo: true }` (la única variante que usan las lecturas) | `ctx\|e{época}\|{hoyLima()}\|v1` | 60 s | 2 | ídem |
| `cacheMaestros` (`direccion/contexto.ts`, reemplaza a `guardado`) | `MaestrosDireccion` (armado con `cacheCatalogo`) | `maestros\|e{época}` | 60 s | 2 | ídem |
| `cachePlanas` (`proyeccion/servicio-lectura.ts`) | `FilaPlana[]` de `planas()` | `planas\|{p.id}\|r{revision}\|{p.updated_at}\|{columnas}\|e{época}` | 5 min | 4 | `leerRevision` de nuevo: misma revisión y misma época |

- **Claves de cachés que ya existen.** Las de `cacheSalud` (`servicio-viva.ts:65`) y `cacheBloqueos` (`cierre.ts:202`) suman `|e{época}`. Así, aprobar una curva, publicar un mes o cambiar un maestro deja de esperar hasta 60 s para reflejarse en la salud o en los bloqueos. El resto de su clave no cambia.
- **`hoyLima()` en la clave del contexto**, porque `hoy`, `ultimoCerrado` y `hastaDefecto` cambian a medianoche de Lima.
- **`proyeccion_revision`** (trigger `tg_proyeccion_hija_guardia`, 0055) sube una vez por transacción que escribe en `proyeccion_filas`, `proyeccion_fila_anios`, `proyeccion_tiendas` o `proyeccion_crecimientos` de **cualquier** proyección que no sea foto, venga la escritura de la app, de una función SQL o del MCP. `p.updated_at` cubre `hasta_periodo`, `parametros` y `anio_en_curso`, y no se mueve con `calculo_avance` (decisión 492). Las fotos son inmutables. Por eso `cachePlanas` no depende de que la app invalide nada para las cifras: solo usa la época para los nombres del catálogo.
- **Congelado.** `congelar` congela objetos y arreglos, pero no el contenido de `Map` ni de `Set` (`catalogo.nodos`, `configFlujo`). La regla es que nadie los modifica. La prueba P5 lo comprueba con una huella del contexto antes y después de servir todas las lecturas. Un `.sort()` o `.push()` sobre algo cacheado lanza `TypeError`, que P5 debe detectar antes de producción. Revisé el código con grep y no encontré mutaciones de `ctx.*` ni de `cargado.*`.
- **Memoria.** El contexto con equivalencias, nodos y configuración de flujo pesa unos pocos MB, y `FilaPlana[]` de la viva (4 327 filas) ronda 2–4 MB. Con los máximos de la tabla, el total queda por debajo de 30 MB.

### 2.3 Quién usa la versión cacheada y quién la fresca

- **Cacheada (solo lecturas GET):** `leerEstadoInicial`, `leerProyeccion` (también cuando la llama `servicio.ts:754` al responder una edición, porque esa edición no toca tablas del contexto), `argumentosDeCierre` (solo la llaman `saludDe` y `leerBloqueos` de dirección), `base()` de `servicio-lectura.ts` (catálogo), `leerMaestros`, y los GET de `/api/marcas`, `/api/marcas/gml-especial` y `/api/marcas/gml-especial/vigentes` (`cacheEstadoGml`). El recorte por rol, como `sinConfiguracionDePlanificacion`, se sigue aplicando **después** de la caché.
- **Fresca (sin tocar ninguna caché):** todo lo que escribe o decide si se puede escribir: `crearProyeccion`, `editarProyeccion`, **`calcularServicio` (Recalcular)**, `avanzarCorte`, `cerrarProyeccion` y `pendientesDeCierre`, `leerFactores`/`guardarFactores`/`sincronizarFactores`, el cambio de año, la IA (`ia/servicio*.ts`), la aprobación en bloque (`leerBloqueos` de `aprobacion/servicio.ts`), Marcas al barrer, y la validación de los POST/PATCH de marcas y GML. *Por qué Recalcular va fresco:* lo que calcula se guarda en la base, así que un contexto viejo dejaría cifras equivocadas que duran. Leer el contexto fresco cuesta ~1 s frente a los 30–60 s del cálculo.
- **El camino fresco también mejora, y da el mismo resultado.** `cargarContextoCalculo` se reescribe como `armarContexto(db, fuentes, opciones)`. Las «fuentes» (nivel, catálogo, estado GML) llegan frescas o cacheadas, y las dos variantes comparten el resto del código. Mejoras: el nivel se lee **una vez** y se pasa a `cargarCatalogo(db, { nivel })` y a `cargarEstadoGml(db, { nivel })` (parámetro opcional); la huella de composición se calcula **en memoria** (§3.3); todo se lanza en una sola tanda con el semáforo de la petición (§3.2).

### 2.4 Escrituras que tocan lo cacheado: todas pasan por `trasEscribirMaestros`

Los handlers POST, PATCH, PUT y DELETE de estos prefijos de `src/app/api/` envuelven su trabajo en `trasEscribirMaestros`, después del guard:

| Tablas | Prefijos de ruta |
|---|---|
| `generos`, `mundos`, `lineas`, `genero_mundo_linea` (y el nivel), `equivalencias` | `arbol/` (importar, nodos, nivel), `generos/`, `mundos/`, `lineas/`, `equivalencias/` |
| `agrupaciones_estacionalidad`, `equivalencias.agrupacion_estacionalidad_id` | `agrupaciones-estacionalidad/`, `estacionalidad/` |
| `tiendas` | `tiendas/` (también `ubicaciones-ignoradas`: es inofensivo y deja la regla simple) |
| `agrupaciones_marca`, `marcas`, conjuntos, `marca_gml_especial` | `agrupaciones-marca/`, `marcas/` (todo), `ventas/marcas-nuevas` (crea marcas), `marcas-barrer/` |
| `curvas_estacionalidad`, corridas, crecimientos aprobados | `curvas/` (agrupaciones, calcular, composición, genero-mundo) |
| `periodos_atipicos` | `periodos-atipicos/` |
| `factores_volumen_atipico` | `proyeccion/factores/` (guardar y sincronizar) |
| `cargas_venta_stock` (publicadas) | `ventas/cargas/` (crear, filas, publicar, borrar, limpiar) |

- **Quedan fuera a propósito.** `ventas/previsualizar` y `ventas/mapeos/**` (ninguna de estas cachés los lee), `compras/**`, `mesa/**`, `ia/**`, `precios-objetivo/**`, `intercompany/**`, `responsables/**`, `usuarios/**`, `flujo/parametros`, `direccion/aprobaciones`, `seguimiento/revisiones`, `reportes/**`, y el resto de `proyeccion/**`: sus escrituras a filas se ven por `proyeccion_revision` y las de `proyecciones` por `updated_at`.
- **Orden respecto de la respuesta.** La época sube en el `finally`, **antes** de que el handler devuelva la respuesta. La siguiente petición del usuario ya ve la época nueva y nunca se suma a una lectura en vuelo de la época anterior, porque la clave es otra.

## 3. Contratos de API

**Ninguna ruta, guard, esquema zod, forma de `{ data }` ni código de error cambia.** Los guards (`requireUser`, `requirePlanner`, `requireAdmin`) siguen siendo lo primero de cada handler: no se toca ninguna caché antes del guard.

Rutas cuya respuesta debe salir **idéntica byte a byte** (con el reloj fijo): `GET /api/proyeccion`, `GET /api/proyeccion/viva`, `GET /api/proyeccion/proyecciones/[id]`, `GET …/[id]/lineas` (con y sin filtro), `…/matriz`, `…/mensual`, `GET /api/direccion/bloqueos`, `GET /api/direccion/tablero`, `GET /api/seguimiento/{opciones,seguimiento,detalle,resumen}`, `GET /api/marcas`, `GET /api/marcas/gml-especial` (y `/vigentes`), `GET /api/arbol`.

### 3.1 Contratos internos nuevos (solo servidor)

- `contextoLectura(db): Promise<Leido<ContextoCalculo>>` · `catalogoCacheado(db)` · `estadoGmlCacheado(db)` · `vaciarCachesContexto()` (solo para pruebas), en `src/lib/proyeccion/cache-contexto.ts`.
- `cargarContextoCalculo(db, opciones)` mantiene su firma y su comportamiento (fresco).
- `leerFilasConAnios` suma la opción `paginasSimultaneas?: number`. Si no se pasa, pagina en serie como hoy.
- `huellaComposicionDeFilas(agrupaciones, equivalencias, temporada): string` en `curvas/consultas.ts`. Es pura, y `leerHuellaComposicionTemporada` pasa a leer y llamarla, así que sigue siendo **la única** que calcula esa huella.

### 3.2 Paralelizaciones (tope: **4 tareas de lectura a la vez por petición**, con `crearSemaforo(4)` de `src/lib/ia/limites.ts`, movido a `src/lib/api/concurrencia.ts` y reexportado desde `ia/limites.ts`)

Regla para todas: **los errores se evalúan en el mismo orden que hoy**. Si fallan dos lecturas en paralelo, se responde con el error de la que hoy se leía primero. Así, cuando algo falla, la respuesta tampoco cambia.

| Archivo · función | Hoy | Después |
|---|---|---|
| `proyeccion/contexto.ts` · `armarContexto` | 7 en paralelo → `cargarEstadoGml` (vuelve a leer el nivel) → 2 composiciones | Una sola tanda bajo el semáforo: nivel una vez, catálogo, GML, tiendas, cargas, agrupaciones activas, vigentes, periodos y factores. La composición sale en memoria, sin lecturas |
| `arbol/consultas.ts` · `leerEquivalencias` (la usan también `api/catalogo.ts`, Compras, Flujo y Marcas al barrer: todos ganan, el resultado es el mismo) | `leerTodo` con `select *`, 3 páginas en serie | `leerTodoEnParalelo(…, 2)`, mismo `order("id")`. `cargarCatalogo` usa `leerEquivalenciasCatalogo`, que pide solo `id, nombre, genero_mundo_linea_id, agrupacion_estacionalidad_id, activo` más lo que exija el compilador (nunca vuelve a `*`). `cargarEstadoArbol` (`/api/arbol`) sigue con `*` |
| `servicio.ts` · `leerEstadoInicial` | ctx → [lista, venta, obsoletas] → `vigentesDe` | [ctx, lista] → [venta, obsoletas, `vigentesDe`]. El bucle y `factoresConPendientes` no cambian |
| `servicio.ts` · `leerProyeccion` | p → ctx → vigentes → des | [p, ctx] → vigentes → des (si p da 404, ese 404 sale primero) |
| `servicio-viva.ts` · `leerEstadoInicialConViva` | `vivaParaApi` → `cambioDeAnioDe` | [`vivaParaApi`, `cambioDeAnioDe`] |
| `direccion/cierre.ts` · `argumentosDeCierre` | ctx → vigentes → des → filas → tiendas → descuadres | [ctx, vigentes] → [des, filas (3 páginas a la vez), tiendas] → descuadres. R23 (`tests/direccion.cierre.test.ts`) tiene que seguir pasando |
| `servicio-lectura.ts` · `base`/`planas`/`leerLineas` | p → catálogo → `planas` (5 páginas OFFSET en serie). Con filtro: 6 lecturas más en serie | [p, catálogo, revisión] → `cachePlanas` (si falla: `paginasSimultaneas: 3`). Con filtro: [completas, `cargarMatriz`, tiendas, `fotoDelChip`] → [IA, lotes] → [nombres de marca, filas de la foto] |
| `seguimiento/servicio.ts` · `leerSeguimiento` | árbol → revisiones → plan vivo | árbol → [revisiones, plan vivo] |
| `seguimiento/servicio.ts` · `leerDetalle` | plan → venta → historial | [plan, venta] → historial (la venta del detalle no depende del plan; los 404 de segmento y nodo se siguen evaluando antes que el error de venta) |

- **Pico de consultas a la vez por petición: ≤ 6.** Una lectura paginada en paralelo ocupa un solo cupo del semáforo, pero puede abrir 2 o 3 páginas a la vez.
- **Paginación keyset (arreglo 3): no entra.** El keyset es en serie por naturaleza (cada página necesita la última `clave` de la anterior), así que no reduce rondas. Con `cachePlanas`, la lectura completa ocurre una vez por revisión. El OFFSET sobre unas 4 300 filas con el índice `unique (proyeccion_id, clave)` no es el cuello: el costo está en la ida y vuelta y en los años embebidos. Se vuelve a evaluar si P9 muestra que en frío sigue siendo la sentencia más cara.

### 3.3 Huella de composición en memoria

`huellaComposicionDeFilas` filtra las agrupaciones **activas** de la temporada y de `todo_el_ano` (solo `todo_el_ano` si esa es la temporada pedida), y las equivalencias **activas** con `agrupacion_estacionalidad_id` en ese conjunto. Aplica `temporadaDeFila` y `huellaComposicion`/`huellaTemporada`, que ya ordenan, así que el orden en que llegan las filas no importa. Toma las filas de `leerAgrupacionesEstacionalidadTodas` y de las equivalencias del catálogo, que vienen de la misma tanda de lecturas.

## 4. Pantallas

**Sin cambios visibles.** Ningún texto, orden, cifra ni estado cambia. Lo único que se nota es el tiempo de carga. Los cuatro roles ven lo mismo que en la 0.35.1.

## 5. Reglas de negocio (cada una con su prueba vitest en node)

- **R1. Nunca se sirve algo viejo después de una escritura propia.** Tras una escritura por cualquier ruta de §2.4, la siguiente lectura vuelve a leer los maestros y refleja el cambio. Tras un PATCH de una fila de la proyección, el siguiente `/lineas` muestra la cifra nueva.
- **R2. Una lectura que estaba en vuelo durante una escritura no se guarda.** Si la época (o la revisión, en `cachePlanas`) cambió entre el principio y el fin de la carga, el resultado se devuelve pero no se guarda.
- **R3. Single-flight.** N peticiones simultáneas con la misma clave hacen una sola carga. Una petición posterior a una escritura nunca se suma a una carga de la época anterior.
- **R4. Recalcular y todo lo que escribe usan el contexto fresco** (§2.3). Si se cambia un maestro directamente en la base falsa, sin invalidar nada, Recalcular lo ve igual.
- **R5. Lo cacheado es inmutable.** Intentar mutarlo lanza un error, y la huella del contexto (con los `Map` y `Set` serializados) es la misma antes y después de servir todas las lecturas.
- **R6. No se filtran datos entre roles.** Ninguna clave ni ningún valor cacheado depende del usuario o del rol. El recorte por rol se aplica después de leer la caché, y el guard corre antes de tocarla.
- **R7. La respuesta es idéntica byte a byte** a la de la 0.35.1 en todas las rutas de §3, con el reloj fijo y tanto en frío como en caliente.
- **R8. La huella de composición en memoria es igual a la de `leerHuellaComposicionTemporada`** en todos los casos borde (agrupación inactiva, equivalencia inactiva, `agrupacion_estacionalidad_id` nulo, `todo_el_ano`, ninguna agrupación).
- **R9. Una sola instancia.** El encabezado de `epoca-maestros.ts` dice que la corrección depende de que Railway corra una sola instancia. Si se escala, hay que reemplazar la época por una huella en la base (§7).
- **R10. Toda ruta de escritura de los prefijos de §2.4 llama a `trasEscribirMaestros`.** Una ruta nueva bajo esos prefijos que no lo haga rompe la prueba estática.
- **R11. Tope de concurrencia.** Una petición sola nunca tiene más de 6 consultas en vuelo.

## 6. Criterios de aceptación / hito de prueba

### 6.1 Pruebas que escribe `backend` (vitest, node; `tests/rend1.*.test.ts`)

- **P0 · Respuestas de referencia, ANTES de cambiar nada.** Con el código de la 0.35.1, se arma un escenario en la base falsa (sembrar como `tests/ia.escenario.ts` y `tests/proyeccion.comparar-rutas.test.ts`, más una viva con más de 1 000 filas y más de 2 000 equivalencias para forzar varias páginas). Se guardan las respuestas de las rutas de §3 en `tests/rend1.igualdad.golden.json` y se cuentan las llamadas (el «antes»). Ese commit va primero.
- **P1 · Igualdad (R7).** Las mismas rutas, en frío y en caliente, coinciden con P0 byte a byte (`vi.setSystemTime`).
- **P2 · Contador.** Se agrega a `tests/proyeccion.fake-db.ts` un registro por consulta ejecutada (`tabla` o `rpc:nombre`, contando `count head`), con `enVuelo` y `maxEnVuelo` y una demora opcional en ms. Primera carga de Proyección (las 4 peticiones del panel a la vez: `/api/proyeccion`, `/proyecciones/[id]`, `/lineas` y `/lineas?genero&mundo&linea`):
  - `generos`, `mundos`, `lineas` y `genero_mundo_linea`: **1 lectura cada una**;
  - `equivalencias`: **1 lectura completa**;
  - `proyeccion_filas` completa con años: **a lo sumo 2** (las planas y los argumentos del cierre);
  - total: **≤ 50 % del antes**.
  - En caliente (se repite dentro del TTL, sin escrituras): **0** lecturas de maestros, **0** lecturas completas de `proyeccion_filas`, total **≤ 25 % del antes**.
  - Seguimiento (opciones + seguimiento + detalle a la vez): `cargarCatalogo` se lee **1 vez**.
- **P3 · Invalidación (R1, R10).** (a) Prueba estática: recorre `src/app/api`, y todo archivo bajo `RUTAS_QUE_INVALIDAN` que exporte POST, PATCH, PUT o DELETE contiene `trasEscribirMaestros(`. (b) Prueba de handler por cada fila de la tabla de §2.4: escribir y después leer devuelve el dato nuevo. (c) Un PATCH de `filas/[filaId]/anios/[anio]` seguido de `/lineas` refleja el cambio.
- **P4 · Concurrencia de la caché (R2, R3).** Tres lecturas simultáneas hacen una sola carga. Una `invalidarMaestros()` durante una carga demorada: la carga responde pero no guarda, y la siguiente vuelve a leer. Lo mismo con la revisión en `cachePlanas`. TTL vencido (con `ahora` inyectado) vuelve a leer. Cambio de día en Lima vuelve a leer el contexto. Un error no se guarda.
- **P5 · Congelado (R5).** Se sirven todas las rutas de §3 desde la caché, se compara la huella del contexto antes y después, y se comprueba que mutar un arreglo cacheado lanza error.
- **P6 · Camino fresco (R4).** Se cambia un maestro directo en la base falsa, sin invalidar: `calcularServicio`, `crearProyeccion` y `cerrarProyeccion` ven el valor nuevo y las lecturas GET siguen cacheadas hasta que se invalida o vence el TTL.
- **P7 · Composición (R8).** `huellaComposicionDeFilas` coincide con `leerHuellaComposicionTemporada` en los casos borde.
- **P8 · Roles (R6).** El mismo GET con admin, planner, gerente de compras y comprador hace una sola carga y cada rol recibe exactamente su respuesta de P0 (el comprador, sin la configuración de planificación en `/api/marcas`).
- **P9 · Concurrencia (R11).** Con una demora de 5 ms en la base falsa, cada ruta de §3 corrida sola deja `maxEnVuelo ≤ 6`.
- Las suites que ya existen (`direccion.cierre`, `proyeccion.viva*`, `seguimiento.*`, `direccion.cache`, `api.guards.*`) pasan sin tocar sus expectativas. Si una prueba simula `@/lib/proyeccion/contexto`, se ajusta la simulación, nunca la expectativa. `lint`, `tsc`, `vitest` y `build` en verde.

### 6.2 Hito AX (QA, `pruebas` y Javier, en producción con `0.35.2 · REND 1`)

1. Proyección, Seguimiento, Dirección y Maestros se ven igual que en la 0.35.1: mismas cifras, nombres, chips de salud y bloqueos.
2. Con los logs de la API de Supabase, se cuentan las llamadas a PostgREST de una carga de Proyección. Objetivo: en frío **≤ 80** (hoy 176) y en caliente **≤ 30**. Se anotan los números.
3. Tiempo de carga de Proyección. Objetivo orientativo, no bloqueante: en frío ≤ 4 s y en caliente ≤ 2 s (hoy 8–15 s).
4. Renombrar una línea en Maestros y abrir Proyección enseguida: se ve el nombre nuevo. Lo mismo publicando un mes de venta (los chips «desactualizada» aparecen enseguida, no al minuto).
5. Decidir una fila y volver a Por línea: se ve la cifra nueva enseguida.
6. Recalcular la viva termina igual que en la 0.35.1 (mismas cifras y misma barra).

## 7. Fuera de alcance

- Una RPC `huella_maestros()` que permita una clave por contenido y que funcione con varias instancias: necesita migración, va en una ficha aparte si se escala.
- La paginación keyset (§3.2) y cualquier cambio de índices o de SQL.
- Las cachés de cliente (`cache-catalogos.ts`), el tablero de dirección (`tablero_*`), Comparar, Cobertura, la Mesa y Compras.
- Que el conteo de láminas sin escribir de la Mesa invalide la salud de la viva: hoy espera hasta 60 s y sigue así.
- Bajar el costo del cálculo (decisión 492).

## 8. Riesgos y casos borde

- **Un despliegue vacía las cachés.** La primera carga después cuesta como hoy, pero sin repeticiones. Nada se persiste.
- **Despliegue con dos instancias por unos segundos.** Una escritura que atiende la instancia nueva no sube la época de la vieja, y la vieja puede servir datos de hasta 60 s (5 min en `cachePlanas` solo para nombres; las cifras van por revisión). Se acepta porque la ventana es corta.
- **Escrituras fuera de la app** (MCP, panel de Supabase, scripts). Se ven al vencer el TTL: 60 s en el contexto y los maestros. Las cifras de la proyección se ven siempre, por la revisión.
- **Dos usuarios.** Comparten la caché, lo que es correcto porque nada depende del usuario (R6). Si uno escribe, el otro ve el cambio en su siguiente petición.
- **Recálculo en curso.** La revisión sube con cada tanda: las lecturas fallan la caché y no guardan una mezcla (R2). La salud ya no se arma mientras se calcula (`calculoEnCurso`).
- **Un handler que muta un dato cacheado.** Lanzaría `TypeError` en producción, y por eso P5 recorre todas las rutas de §3.
- **Olvidar invalidar en una ruta nueva.** La prueba estática de P3 lo detecta, siempre que la ruta esté bajo un prefijo de §2.4. Si una tabla nueva entra en el contexto, se agrega su prefijo.

## 9. Decisión propuesta

- **493 · Caché en proceso de los maestros y del contexto de cálculo de las lecturas, por época de escritura; filas de la proyección por revisión; tope de 4 lecturas a la vez por petición.** Lo que se cachea, las claves y el TTL están en §2.2; las rutas que invalidan, en §2.4. Todo lo que escribe lee fresco. Las respuestas son idénticas byte a byte. Versión `0.35.2 · REND 1`, parche (regla de la 491), hito AX. La 16b pasa a la 494 y a la sección AY. *Descartado:* clave por huella de `updated_at` (cuesta una lectura por tabla), un TTL sin invalidación (rompe «ver al instante lo que acabo de escribir»), cachear también Recalcular (dejaría cifras viejas guardadas), y la paginación keyset (en serie, no ahorra rondas).

## 10. Preguntas abiertas para Javier

1. **Versión:** ¿`0.35.2 · REND 1` (parche, como manda la 491 para los arreglos) o `0.36.0`, como decía el pedido? Si es `0.36.0`, se registra como excepción a la 491.
2. **Escrituras fuera de la app:** ¿te sirve que un cambio hecho a mano en la base (MCP o panel de Supabase) tarde hasta 1 minuto en verse en Proyección, Seguimiento y Dirección? Las cifras de la proyección se ven al instante igual.
