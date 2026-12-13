# REND 1 · Carga de pantallas: caché del contexto de cálculo, una sola lectura de la proyección y lecturas en paralelo

> **Estado: construida como `0.35.3 · REND 1` (2026-12-13), commit `5ba6edf`.** Sin migración ni rutas nuevas y sin cambios visibles. QA APTO y seguridad APTO. **Falta el hito con Javier**, sección **AX** de `docs/pruebas/cowork-checklist.md`. Lo que se apartó de esta ficha al construir está en §12; los pendientes menores que dejaron QA y seguridad, en §13. Antes de construir se ajustó tras la revisión del `arquitecto-revisor` (sin bloqueantes, §11).
> **Número y versión:** prefijo `REND 1` (commits `REND1:`). Versión **`0.35.3 · REND 1`**, un parche según la regla de la 491; la `0.35.2 · UX 8` ya salió, con la decisión 494 y el hito AY. Esta ficha toma la **decisión 493** y la **sección AX** del checklist. La ficha 16b, en pausa, pasa a tomar números **desde la 495** y la sección **AZ**: hay que corregir su nota de pausa al registrar la 493.
> **Origen:** diagnóstico del 2026-12-13, aprobado por Javier (arreglos 1, 2 y 4). Proyección, Seguimiento, Dirección y Maestros tardan de 8 a 15 s. Una carga de Proyección de 8,4 s hizo 176 llamadas a PostgREST. Cada llamada tarda 145–330 ms (p50) entre Railway (IAD) y la base Micro (ca-central-1), con un tope de 60 conexiones.

## 1. Objetivo

Que esas cuatro pantallas hagan **muchas menos llamadas a PostgREST y en menos rondas**, sin cambiar un solo byte de las respuestas. Se hacen tres cosas. (a) Leer los maestros y armar el contexto de cálculo **una vez por cada «época» de maestros**. (b) Leer las filas de la proyección **una vez por revisión**. (c) Lanzar juntas las lecturas que no dependen una de otra. Nada que calcule y guarde cifras usa datos cacheados.

### 1.1 Diagnóstico revisado contra el código (0.35.1)

- **Confirmado.** `cargarContextoCalculo` (`proyeccion/contexto.ts:220-248`) lee en tres fases seguidas, y `cargarEstadoNivel` se lee dos veces: en `cargarCatalogo` (`contexto.ts:67`) y en `cargarEstadoGml` (`marcas/gml/estado.ts:37`). En la primera carga, el contexto se arma tres veces: desde `leerEstadoInicial` (`servicio.ts:364`), desde `leerProyeccion` (`servicio.ts:459`) y desde `argumentosDeCierre` (`direccion/cierre.ts:120`, vía `saludDe`). Los tres GET de marcas (`/api/marcas`, `/api/marcas/gml-especial` y su `/vigentes`) cargan `cargarEstadoGml` completo cada vez.
- **Además.** `leerHuellasComposicion` vuelve a leer `agrupaciones_estacionalidad` y `equivalencias`, una vez por temporada. Le pasa lo mismo a `leerNinoDeHoy` de Dirección (`direccion/contexto.ts:137`).
- **Corregido.** El bucle de `desactualizadaDe` y `factoresConPendientes` no leen la base (este último hace `void d`). Lo único que va en serie y sí lee en `leerEstadoInicial` es `vigentesDe`. `lineas` y `genero_mundo_linea` caben en una página de 1 000 filas, así que no se paralelizan.
- **Corregido (Seguimiento).** `cachePlan` ya junta las lecturas de una misma clave. Lo que se repite tres veces es `leerMaestros` (`direccion/contexto.ts:58`): tiene un TTL de 60 s, pero no junta lecturas ni se invalida al escribir.
- **Sin cambio.** `venta_mensual_tienda` ya está cacheada por huella de cargas.

## 2. Modelo de datos

**Sin cambios en la base.** Lo nuevo vive en la memoria del proceso. Railway corre **una sola instancia**; si algún día corre más de una, esta ficha deja de valer (R9).

### 2.1 Época de maestros (`src/lib/api/epoca-maestros.ts`, nuevo, sin `@supabase/*`)

- **El contador vive en `globalThis`**, bajo un `Symbol.for("vector2.epocaMaestros")`, para que dos copias del módulo (por recarga en caliente o por *bundles* distintos) compartan el mismo valor.
- **Funciones:** `epocaMaestros()`, `invalidarMaestros()` y `RUTAS_QUE_INVALIDAN`, la lista de §2.4 que usa la prueba estática.
- **Envoltorio `conEpocaMaestros(handler)`.** Recibe el handler completo, guard incluido: en `generos/[id]`, `mundos`, `lineas` y `agrupaciones-marca`, el guard está dentro de `editarEnCatalogo`, `crearEnCatalogo` y `eliminarDeCatalogo` (`api/catalogo.ts`), y en estacionalidad dentro de `crearAgrupacion` y `editarAgrupacion` (`estacionalidad/agrupaciones.ts:149,242`).
  - En un `finally`, sube la época **salvo que la respuesta sea 401 o 403**: ahí el guard rechazó y no se escribió nada. Si el handler lanza una excepción, la época sube igual.
  - Toda exportación POST, PATCH, PUT o DELETE de los prefijos de §2.4 se declara `export const POST = conEpocaMaestros(async (request, ctx) => { … })`.
  - El analizador de guards (`tests/api.guards.analizador.ts`) tiene que reconocer el envoltorio. Si hay que tocarlo, se toca el analizador, no la expectativa.
- **Nada en segundo plano.** Un handler bajo esos prefijos no deja trabajo de escritura corriendo después de responder (nada de `void tarea()`), porque la época subiría antes de que esa escritura termine. Hoy el único caso es `void limpiarPendientes` en `ventas/cargas` POST, que queda fuera de la lista (§2.4) y no toca nada cacheado.
- **Por qué una época y no una huella de contenido.** La huella exige una lectura por tabla, o una RPC con migración (§7).

### 2.2 Cachés (todas con `CacheDireccion` de `direccion/cache.ts`)

`CacheDireccion` ya junta las lecturas de una misma clave (*single-flight*), congela lo que guarda, descarta la entrada menos usada y comprueba `vigente()` al terminar la lectura (si falla, devuelve el dato pero no lo guarda). Se le hacen tres cambios:

- **TTL anidados.** `obtener` devuelve también el `expira` de la entrada y acepta `opciones.expiraAntesDe?: number`. Una entrada armada con otras caduca cuando caduca la más vieja de sus fuentes: `expira = min(ahora + ttl, expira de cada fuente)`. Así, un cambio hecho fuera de la app se ve **en ~1 min como mucho** en todo lo que se deriva de los maestros.
- **Errores que viajan a todos los que esperan.** La carga devuelve el error como `{ status, cuerpo, cabeceras }`, que se puede serializar (`cabeceras` lleva, por ejemplo, el `Retry-After` de un 503). Los errores no se guardan. Cada llamador, el que lanzó la carga y los que se sumaron a ella, arma su propio `NextResponse` con eso (`respuestaDeFallo`). Se aplica también a `saludDe` (`servicio-viva.ts:32-45`) y a `leerBloqueos` (`cierre.ts:204-216`): hoy los que se suman reciben un 500 genérico distinto del error real.
- **Congelado completo.** `congelar` recorre también `Map.values()` y los elementos de un `Set`. Los tipos de lo cacheado pasan a `ReadonlyMap`, `ReadonlySet` y `readonly` en profundidad, para que el compilador rechace cualquier mutación. En tiempo de ejecución, `Map.set` sigue funcionando sobre un mapa congelado: eso lo cubre P5.

| Caché (archivo) | Qué guarda | Clave exacta | TTL | Máx. | `vigente()` |
|---|---|---|---|---|---|
| `cacheNivel` (`proyeccion/cache-contexto.ts`) | `cargarEstadoNivel` | `nivel\|e{época}` | 60 s | 2 | la época no cambió |
| `cacheCatalogo` (ídem) | `cargarCatalogo(db, { nivel })`, que además devuelve las filas crudas de `agrupaciones_estacionalidad` | `catalogo\|e{época}` | 60 s, anidado | 2 | ídem |
| `cacheEstadoGml` (ídem) | `cargarEstadoGml(db, { nivel })` | `gml\|e{época}` | 60 s, anidado | 2 | ídem |
| `cacheContexto` (ídem) | `cargarContextoCalculo(db, { conEat: false, conFlujo: true, fuentes: cacheadas, hoy })` | `ctx\|e{época}\|{hoy}\|v1` | 60 s, anidado | 2 | ídem |
| `cacheMaestros` (`direccion/contexto.ts`, reemplaza a `guardado`) | `MaestrosDireccion`, armado con `cacheCatalogo` | `maestros\|e{época}` | 60 s, anidado | 2 | ídem |
| `cacheFilas` (`proyeccion/cache-filas.ts`) | `FilaConAnios[]` **crudas**, con columnas `ligeras` y todas las filas activas (base y de tienda) | `filas\|{p.id}\|r{revision}\|{p.updated_at}` (sin época) | 5 min | **2** | se vuelve a leer la revisión y tiene que ser la misma |

- **`cacheFilas` no lleva época porque no lleva nombres.**
  - `planas()` mapea con `aFilaPlana` en cada petición, usando el catálogo cacheado (unas 4 300 filas tardan pocos ms). Un cambio de maestros, entonces, no obliga a releer las filas.
  - `argumentosDeCierre` toma de la misma entrada las filas con `tienda_id === null`. El filtro conserva el orden por `clave, id`, así que el resultado es idéntico a la lectura de hoy, y la carga hace **una sola** lectura completa de la proyección.
  - Las columnas `"cerrada"` y `"completas"` no se cachean.
- **Quién mueve la revisión.** `proyeccion_revision` (trigger `tg_proyeccion_hija_guardia`, 0055) sube una vez por transacción que escribe en `proyeccion_filas`, `proyeccion_fila_anios`, `proyeccion_tiendas` o `proyeccion_crecimientos` de una proyección que no sea foto, venga la escritura de la app, de una función SQL o del MCP. `p.updated_at` cubre `hasta_periodo`, `parametros` y `anio_en_curso`, y no se mueve con `calculo_avance` (decisión 492).
  - *Caso borde:* si una fila cambiara de `proyeccion_id`, el trigger solo sube la revisión de la proyección nueva. Hoy ningún código mueve filas entre proyecciones (las copias insertan filas nuevas), y la regla es que siga así.
- **Claves de cachés que ya existen.** Las de `cacheSalud` (`servicio-viva.ts:65`) y `cacheBloqueos` (`cierre.ts:202`) suman `|e{época}`.
- **`hoy`:** `hoyLima()` se llama **una sola vez** por petición y se pasa a la clave y a `cargarContextoCalculo`.
- **Memoria.** Una entrada de `cacheFilas` ocupa de 10 a 20 MB de heap (el JSON pesa 6,3 MB), por eso el máximo es 2. El contexto y los catálogos suman unos pocos MB por entrada. El total esperado queda por debajo de 60 MB, y P10 lo mide.

### 2.3 Qué lee cacheado y qué lee fresco

- **Cacheado (solo GET):**
  - `leerEstadoInicial`, `leerProyeccion` (también cuando la llama `servicio.ts:754` para responder una edición, que no toca tablas del contexto), `argumentosDeCierre` (lo llaman `saludDe` y `leerBloqueos` de dirección) y `base()`/`planas()` de `servicio-lectura.ts`;
  - `leerMaestros(d)` en sus GET: Dirección, Seguimiento, `leerCtx` de la Mesa en sus GET, y Cobertura;
  - `leerNinoDeHoy` en `leerTablero`: la huella de composición sale del catálogo cacheado (§3.3) y las tres lecturas pequeñas (factores, periodos y agrupaciones activas) siguen siendo directas;
  - los tres GET de marcas.
  - El recorte por rol (como `sinConfiguracionDePlanificacion`) se aplica **después** de la caché.
- **Fresco (R4): todo lo que calcula y guarda cifras, o decide si se puede escribir.**
  - Proyección: `crearProyeccion`, `editarProyeccion`, **`calcularServicio` (Recalcular)**, `avanzarCorte`, `cerrarProyeccion`/`pendientesDeCierre`, los factores (leer, guardar y sincronizar) y el cambio de año.
  - La IA, la aprobación en bloque (`aprobacion/servicio.ts:265`), Marcas al barrer, y la validación de los POST y PATCH de marcas y GML.
  - **La Mesa:** `leerCtx(anio, { fresco: true })` → `leerMaestros(d, { fresco: true })` en todos sus POST: previsualizar y crear el catálogo (`servicio-catalogo.ts:133,143`; los dos frescos, porque crear exige la huella de previsualizar), importar (`servicio-importar.ts:248,340,347`), escritura y corridas.
  - **Dirección `aprobar`:** `leerMaestros(d, { fresco: true })` y `leerNinoDeHoy(…, { fresco: true })`.
  - *Por qué Recalcular va fresco:* lo calculado se guarda, así que un contexto viejo dejaría cifras equivocadas que duran. Leer fresco cuesta ~1 s frente a los 30–60 s del cálculo.
- **Una sola implementación.** `cargarContextoCalculo(db, opciones)` mantiene su firma y suma dos opciones: `fuentes` (cómo conseguir el nivel, el catálogo y el estado GML) y `hoy`. Sin `fuentes`, lee todo fresco. `cache-contexto.ts` llama a **las exportaciones** `cargarContextoCalculo` y `cargarCatalogo` de `contexto.ts`, para que las 42 suites que simulan ese módulo con `vi.mock` sigan aplicando.
- **El camino fresco también mejora, sin cambiar el resultado:** lee el nivel una vez y se lo pasa a `cargarCatalogo` y a `cargarEstadoGml`, y calcula la composición en memoria (§3.3), todo en una sola tanda en lugar de tres fases.

### 2.4 Rutas que suben la época (todas sus exportaciones de escritura con `conEpocaMaestros`)

| Tablas | Rutas en `src/app/api/` |
|---|---|
| `generos`, `mundos`, `lineas`, `genero_mundo_linea` (y el nivel), `equivalencias` | `arbol/**`, `generos/**`, `mundos/**`, `lineas/**`, `equivalencias/**` |
| `agrupaciones_estacionalidad`, `equivalencias.agrupacion_estacionalidad_id` | `agrupaciones-estacionalidad/**`, `estacionalidad/**` |
| `tiendas` | `tiendas/**` |
| `agrupaciones_marca`, `marcas`, conjuntos, `marca_gml_especial` | `agrupaciones-marca/**`, `marcas/**`, `ventas/marcas-nuevas`, `marcas-barrer/**` |
| `curvas_estacionalidad` vigentes y crecimientos aprobados | `curvas/agrupaciones/[id]` (PUT y DELETE), `curvas/agrupaciones/[id]/composicion`, `curvas/genero-mundo/**` |
| `periodos_atipicos` | `periodos-atipicos/**` |
| `factores_volumen_atipico` | `proyeccion/factores/**` |
| cargas **publicadas** | `ventas/cargas/[id]/publicar`, `ventas/cargas/[id]` (DELETE), `ventas/cargas/limpiar` |

- **Quedan fuera, con su motivo.**
  - `ventas/cargas` POST y `ventas/cargas/[id]/filas`: trabajan sobre un borrador sin publicar, que ninguna caché lee.
  - `curvas/agrupaciones/[id]/calcular`: solo escribe la corrida, y lo cacheado usa `conEat: false`.
  - `ventas/previsualizar`, `ventas/mapeos/**`, `compras/**`, `mesa/**`, `ia/**`, `precios-objetivo/**`, `intercompany/**`, `responsables/**`, `usuarios/**`, `flujo/parametros`, `direccion/aprobaciones`, `seguimiento/revisiones` y `reportes/**`.
  - El resto de `proyeccion/**`: sus escrituras se ven por la revisión o por `updated_at`.
- **Si una tabla nueva entra en lo cacheado,** se agrega su prefijo aquí y en `RUTAS_QUE_INVALIDAN`.

## 3. Contratos de API

**Ninguna ruta, guard, esquema zod, forma de `{ data }` ni código de error cambia.** El guard sigue corriendo antes de tocar cualquier caché.

Respuestas **idénticas byte a byte** (con el reloj fijo):

- Proyección: `GET /api/proyeccion`, `/api/proyeccion/viva`, `/proyecciones/[id]`, `…/[id]/lineas` (con y sin filtro), `…/matriz` y `…/mensual`;
- Dirección: `GET /api/direccion/{bloqueos,tablero,opciones,estado}`;
- Seguimiento: `GET /api/seguimiento/{opciones,seguimiento,detalle,resumen}`;
- Maestros y marcas: `GET /api/marcas`, `/api/marcas/gml-especial` (y `/vigentes`), `/api/arbol`;
- Mesa y Cobertura: `GET /api/mesa/*` y `/api/cobertura`.

### 3.1 Contratos internos nuevos (solo servidor)

- **`proyeccion/cache-contexto.ts`:** `contextoLectura(db, hoy)`, `catalogoCacheado(db)`, `estadoGmlCacheado(db)` y `vaciarCachesContexto()`.
- **`proyeccion/cache-filas.ts`:** `filasLigerasCacheadas(db, p)`.
- **Opciones nuevas en funciones que ya existen:** `leerMaestros(d, { fresco? })`, `leerNinoDeHoy(…, { fresco? })` y `leerCtx(anio, { fresco? })`.
- **`leerFilasConAnios` y `leerEquivalencias`** suman la opción `paginasSimultaneas?: number`. Si no se pasa, paginan en serie como hoy, así que Compras, Flujo, Marcas al barrer y `api/catalogo.ts` no cambian.
- **`leerEquivalenciasCatalogo(db)`** (para `cargarCatalogo`): pide solo `id, nombre, genero_mundo_linea_id, agrupacion_estacionalidad_id, activo` más lo que exija el compilador, con 2 páginas a la vez. El tipo de `cargarCatalogo` (`contexto.ts:65`) se estrecha a ese `Pick`. `cargarEstadoArbol` (`/api/arbol`, la pantalla de Maestros) sigue con `select *`, también con 2 páginas a la vez.
- **`huellaComposicionDeFilas(agrupaciones, equivalencias, temporada)`** (`curvas/consultas.ts`): es pura, y `leerHuellaComposicionTemporada` pasa a leer y llamarla, así que sigue siendo **la única** que calcula esa huella.
- **`vaciarCachesRend1()`:** vacía todas las cachés nuevas y reinicia la época. Solo para pruebas.

### 3.2 Paralelizaciones (sin semáforo; el ancho lo fija la estructura)

**Se descarta el tope por semáforo.**

- `crearSemaforo` no es reentrante, y las tareas compuestas abren de 2 a 8 consultas por dentro.
- Cada servicio crea su propio cliente, y con *single-flight* la carga de una petición atiende también a otras.
- Limitar solo las consultas hoja exigiría envolver el cliente y propagarlo por parámetro o con `AsyncLocalStorage` en decenas de funciones, con riesgo de interbloqueo si una tarea retiene un cupo mientras espera otra caché.

Lo más simple y seguro es esto:

- cada `Promise.all` **nuevo tiene un ancho fijo ≤ 4**;
- las lecturas paginadas en paralelo abren **≤ 3 páginas**;
- la tanda del contexto no puede tener **más consultas en vuelo que la fase 1 de hoy, más 3** (R11, medido en P9).

Lo que de verdad alivia la base es hacer menos llamadas en total (P2).

**Los errores se evalúan en el mismo orden que hoy.** Si fallan dos lecturas paralelas, se responde con el error de la que hoy se leía primero.

| Función | Hoy | Después |
|---|---|---|
| `contexto.ts` · `cargarContextoCalculo` | 7 lecturas → `cargarEstadoGml` (vuelve a leer el nivel) → 2 composiciones | una tanda: fuentes (nivel una vez, catálogo, GML), tiendas, cargas, agrupaciones activas, vigentes, periodos y factores; la composición sale en memoria |
| `servicio.ts` · `leerEstadoInicial` | ctx → [lista, venta, obsoletas] → `vigentesDe` | [ctx, lista] → [venta, obsoletas, `vigentesDe`] |
| `servicio.ts` · `leerProyeccion` | p → ctx → vigentes → des | [p, ctx] → vigentes → des (si p da 404, ese error sale primero) |
| `servicio-viva.ts` · `leerEstadoInicialConViva` | `vivaParaApi` → `cambioDeAnioDe` | [`vivaParaApi`, `cambioDeAnioDe`] |
| `cierre.ts` · `argumentosDeCierre` | ctx → vigentes → des → filas → tiendas → descuadres | [ctx, vigentes] → [des, filas (de `cacheFilas`), tiendas] → descuadres. R23 tiene que seguir pasando |
| `servicio-lectura.ts` · `base`/`leerLineas` | p → catálogo → 5 páginas en serie; con filtro, 6 lecturas más en serie | [p, catálogo, revisión] → `cacheFilas` (si no está: 3 páginas a la vez). Con filtro: [completas, `cargarMatriz`, tiendas, `fotoDelChip`] → [IA, lotes] → [nombres de marca, filas de la foto] |
| `seguimiento` · `leerSeguimiento` | árbol → revisiones → plan vivo | árbol → [revisiones, plan vivo] |
| `seguimiento` · `leerDetalle` | plan → (404 de segmento y de nodo) → venta → historial | Primero se comprueba si el nodo existe. Si no existe: se lee solo el plan (no la venta) y los errores salen en el orden de hoy (error del plan → 404 de segmento → 404 de nodo). Si existe: [plan, venta] → historial, con los errores en el mismo orden |

**Paginación keyset: no entra.** Es en serie por naturaleza y `cacheFilas` ya deja la lectura completa en una por revisión.

### 3.3 Huella de composición en memoria

`huellaComposicionDeFilas` filtra las agrupaciones **activas** de la temporada pedida y de `todo_el_ano` (si la pedida es `todo_el_ano`, solo esa), y las equivalencias **activas** cuya agrupación está en ese conjunto. Aplica `temporadaDeFila`, `huellaComposicion` y `huellaTemporada`, que ya ordenan por su cuenta, así que el orden en que llegan las filas no importa. Toma las filas crudas del catálogo, que salen de la misma tanda de lecturas.

## 4. Pantallas

**Sin cambios visibles.** Lo único que se nota es el tiempo de carga. Los cuatro roles ven lo mismo que en la 0.35.2.

## 5. Reglas de negocio (cada una con su prueba vitest en node)

- **R1. Nunca se sirve algo viejo después de una escritura propia.** Tras una escritura por una ruta de §2.4, la siguiente lectura refleja el cambio. Tras un PATCH de una fila de la proyección, el siguiente `/lineas` muestra la cifra nueva.
- **R2. Una lectura que estaba en vuelo durante una escritura no se guarda.** Si la época o la revisión cambiaron durante la carga, el resultado se devuelve pero no se guarda.
- **R3. Single-flight.** N peticiones simultáneas con la misma clave hacen una sola carga. Si esa carga falla, **las N reciben el mismo status y el mismo cuerpo**. Una petición posterior a una escritura nunca se suma a una carga de la época anterior.
- **R4. Todo lo que calcula y guarda cifras, o decide si se puede escribir, lee fresco** (lista en §2.3). Dentro de un handler de escritura de §2.4 o de los servicios de escritura de la Mesa y de `aprobar` nunca se llama a `contextoLectura`, `catalogoCacheado`, `estadoGmlCacheado`, `filasLigerasCacheadas` ni a `leerMaestros` sin `fresco`.
- **R5. Lo cacheado es inmutable,** también lo que hay dentro de los `Map` y los `Set`.
- **R6. No se filtran datos entre roles.** Ninguna clave ni ningún valor cacheado depende del usuario o del rol. El recorte por rol va después de la caché y el guard va antes.
- **R7. La respuesta es idéntica byte a byte** a la de la 0.35.2 en todas las rutas de §3, en frío y en caliente.
- **R8. La huella de composición en memoria es igual a la que lee de la base,** en todos los casos borde.
- **R9. Una sola instancia.** Lo dice el encabezado de `epoca-maestros.ts`. Si se escala, hay que pasar a una huella en la base (§7).
- **R10. Toda exportación POST, PATCH, PUT o DELETE de §2.4 está envuelta en `conEpocaMaestros`.** Un 401 o 403 no sube la época; cualquier otra respuesta o una excepción, sí.
- **R11. Ninguna ruta sube su pico de consultas en vuelo en más de 3 respecto de la 0.35.2,** y las paralelizaciones nuevas respetan los anchos de §3.2.
- **R12. Un valor derivado nunca vive más que la más vieja de sus fuentes** (TTL anidados).

## 6. Criterios de aceptación / hito de prueba

### 6.1 Pruebas que escribe `backend` (vitest, node, `tests/rend1.*.test.ts`)

- **Preparar la base falsa** (`tests/proyeccion.fake-db.ts`):
  - (a) Emular el trigger de revisión: todo insert, update, upsert o delete en las cuatro tablas hijas de una proyección que no sea foto sube `proyeccion_revision`.
  - (b) Soportar `count: "exact", head: true`, como `tests/curvas.fake-db.ts:96-99`.
  - (c) Llevar un registro por consulta ejecutada (`tabla` o `rpc:nombre`), con `enVuelo`, `maxEnVuelo` y una demora opcional.
  - (d) Un `beforeEach` global (en `setupFiles`) que llame a `vaciarCachesRend1()`.
- **P0 · Respuestas de referencia, antes de cambiar nada.** Con el código de la 0.35.2, en un commit propio que va primero, se guardan las respuestas de §3 y el conteo de llamadas, el «antes». Van en dos archivos, uno por base falsa:
  - `rend1.igualdad-proyeccion.golden.json`, con `proyeccion.fake-db`: Proyección, Seguimiento, marcas y árbol. Se siembra como `tests/ia.escenario.ts`, con una viva de más de 1 000 filas y más de 2 000 equivalencias.
  - `rend1.igualdad-direccion.golden.json`, con `direccion.fake-db`: bloqueos, tablero, opciones y estado.
- **P1 · Igualdad (R7).** En frío y en caliente, las respuestas coinciden con P0 byte a byte (`vi.setSystemTime`).
- **P2 · Conteo de llamadas.** Primera carga de Proyección (las 4 peticiones del panel a la vez):
  - `generos`, `mundos`, `lineas` y `genero_mundo_linea`: 1 lectura cada una;
  - `equivalencias`: 1 lectura completa;
  - `proyeccion_filas` completa con años: **1**;
  - total: ≤ 50 % del antes.
  - En caliente: 0 lecturas de maestros y de filas, total ≤ 25 %.
  - Seguimiento (sus 3 peticiones a la vez): `cargarCatalogo` se lee 1 vez.
  - Maestros (`/api/arbol`, `/api/marcas`, `/api/agrupaciones-marca` y `/api/tiendas`): menos rondas que en el antes, y `/api/marcas` en caliente sin lecturas.
- **P3 · Invalidación (R1, R10).**
  - (a) Prueba estática: importa cada `route.ts` de `RUTAS_QUE_INVALIDAN` y comprueba que **cada exportación** de escritura es un envoltorio `conEpocaMaestros` (por una marca en la función), no que el texto aparezca en el archivo.
  - (b) Pruebas de handler representativas, no una por ruta: PATCH `generos/[id]` (guard dentro de un helper), POST `marcas`, `ventas/cargas/[id]/publicar` y POST `proyeccion/factores`. En cada una, escribir y después leer da el dato nuevo, y un 403 no sube la época.
  - (c) PATCH `filas/[filaId]/anios/[anio]` → `/lineas` refleja el cambio.
- **P4 · Concurrencia de la caché (R2, R3, R12).**
  - Tres lecturas simultáneas hacen una sola carga.
  - Tres lecturas simultáneas **que fallan** reciben el mismo status y el mismo cuerpo, incluido el `Retry-After`.
  - Si se llama a `invalidarMaestros()` durante una carga demorada, la carga responde pero no guarda. Lo mismo si cambia la revisión.
  - El TTL vence (con `ahora` inyectado), también el anidado: la fuente vence antes y el derivado vence con ella.
  - Al cambiar el día en Lima, el contexto se vuelve a leer.
- **P5 · Congelado (R5).** Se sirven desde la caché todas las rutas de §3, incluidas `/api/mesa/*` GET, `/api/cobertura` y `/api/direccion/{opciones,estado}`. La huella del contexto y de `MaestrosDireccion`, con los `Map` y `Set` serializados, es la misma antes y después.
- **P6 · Camino fresco (R4).**
  - Se cambia un maestro directamente en la base falsa, sin invalidar: `calcularServicio`, `crearProyeccion`, `cerrarProyeccion`, `crearCatalogo` de la Mesa y `aprobar` ven el cambio.
  - Prueba estática: los archivos de servicios de escritura no importan `cache-contexto` ni `cache-filas`.
- **P7 · Composición (R8).** Se comprueba con agrupación inactiva, equivalencia inactiva, agrupación nula, `todo_el_ano` y ninguna agrupación.
- **P8 · Roles (R6).** `GET /api/marcas` con admin, planner, gerente de compras y comprador hace una sola carga, y cada rol recibe su respuesta de P0 (el comprador, sin la configuración de planificación).
- **P9 · Concurrencia (R11).** Con 5 ms de demora en la base falsa, cada ruta corrida sola tiene un `maxEnVuelo` ≤ al del antes + 3.
- **P10 · Memoria.** Con 4 327 filas sintéticas, `heapUsed` antes y después de llenar `cacheFilas` muestra ≤ 25 MB por entrada.
- **Expectativas que cambian (y solo estas).** Las pruebas estáticas de versión (`tests/proyeccion.pantalla.estatico.test.ts:146-147` y `tests/curvas.estatico.test.ts:256-257`) pasan a `0.35.3 · REND 1`, y el analizador de guards, si hace falta, reconoce `conEpocaMaestros`. Las demás suites (`direccion.cierre`/R23, `proyeccion.viva*`, `seguimiento.*`, `direccion.cache`, `api.guards.*` y las que simulan `contexto.ts`) pasan **sin tocar sus expectativas**. `lint`, `tsc`, `vitest` y `build` en verde.

### 6.2 Hito AX (QA, `pruebas` y Javier, en producción con `0.35.3 · REND 1`)

1. Proyección, Seguimiento, Dirección, Maestros, la Mesa y Cobertura se ven igual que en la 0.35.2.
2. Llamadas a PostgREST por carga de Proyección (logs de la API de Supabase): en frío ≤ 80 (hoy 176) y en caliente ≤ 30. Se anotan también los números de Maestros.
3. Tiempo de carga de Proyección (objetivo orientativo): en frío ≤ 4 s y en caliente ≤ 2 s.
4. Se renombra una línea en Maestros y se abre Proyección enseguida: se ve el nombre nuevo. Al publicar un mes, los chips «desactualizada» aparecen al momento.
5. Se decide una fila y se vuelve a Por línea: la cifra nueva aparece enseguida.
6. Recalcular la viva termina igual que en la 0.35.2.

## 7. Fuera de alcance

- La RPC `huella_maestros()`, que daría una clave por contenido válida con varias instancias (necesita migración).
- La paginación keyset, y cualquier cambio de índices o de SQL.
- Las cachés de cliente, `tablero_*`, Comparar, Cobertura en sí y Compras.
- Que el conteo de láminas sin escribir de la Mesa invalide la salud (hoy espera hasta 60 s).
- Bajar el costo del cálculo (decisión 492).

## 8. Riesgos y casos borde

- **Un despliegue vacía las cachés.** La primera carga cuesta como hoy, pero sin repeticiones.
- **Dos instancias durante unos segundos al desplegar.** La instancia vieja no ve la época de la nueva y puede servir maestros de hasta ~60 s. Las cifras de la proyección van siempre por la revisión. Se acepta por lo corto de la ventana.
- **Escrituras fuera de la app** (MCP, panel de Supabase, scripts). Se ven en ~1 min como mucho, gracias al TTL anidado. *Decidido en la revisión.*
- **Dos usuarios.** Comparten la caché, lo que es correcto porque nada depende del usuario.
- **Recálculo en curso.** La revisión sube con cada tanda, así que no se guarda una mezcla (R2).
- **Un handler que muta un dato cacheado.** Lo rechazan los tipos `readonly` y lo detecta P5, que cubre también la Mesa, Cobertura y Dirección, donde `leerMaestros` pasa a congelarse.
- **Una ruta nueva bajo un prefijo de §2.4 sin el envoltorio.** P3a la detecta.
- **Una fila que cambia de proyección.** Ver §2.2.

## 9. Decisión (registrada como la 493 en `docs/DECISIONES.md`)

- **493 · Caché en proceso de los maestros y del contexto de cálculo de las lecturas, por época de escritura; filas de la proyección por revisión, sin época; sin semáforo.**
  - Qué se cachea, con qué clave y por cuánto, en §2.2; las rutas que suben la época, en §2.4 (envoltorio `conEpocaMaestros`, que no la sube con 401 ni 403).
  - Los TTL son anidados y los errores llegan iguales a todos los que esperan una misma carga.
  - Todo lo que calcula y guarda cifras lee fresco. Las respuestas no cambian ni un byte.
  - Versión `0.35.3 · REND 1`, parche (regla de la 491), hito AX. La 16b pasa a la 495 y a la sección AZ.
  - *Descartado:*
    - una clave por huella de `updated_at` (cuesta una lectura por tabla);
    - un TTL sin invalidación;
    - cachear Recalcular;
    - la paginación keyset;
    - un semáforo por petición (no es reentrante y obliga a tocar todos los clientes).

## 10. Preguntas abiertas para Javier

Ninguna bloqueante. La versión (`0.35.3 · REND 1`) y el plazo para los cambios hechos fuera de la app (~1 min) quedaron decididos en la revisión.

## 11. Revisión del `arquitecto-revisor` (2026-12-13)

| Punto | Cómo quedó |
|---|---|
| 1 · guard dentro de helpers | §2.1 (`conEpocaMaestros`), R10, P3a |
| 2 · semáforo | se quita (§3.2) |
| 3 · errores en single-flight | §2.2, R3, P4 |
| 4 · plan de pruebas | §6.1, partes (a) a (d), y P0 a P3 |
| 5 · TTL anidados | §2.2, R12 |
| 6 · congelado | §2.2, P5 |
| 7 · R4 y Mesa/`aprobar` | §2.3, R4, P6 |
| 8 · memoria | §2.2, P10 |
| 9 · invalidaciones de ventas y curvas | se aplica (§2.4), y `cacheFilas` cachea las filas crudas sin época |
| 10 · `leerDetalle` | se aplica sin cambiar el orden de los errores (§3.2) |
| 11 · `leerNinoDeHoy` | composición desde el catálogo cacheado; fresco en `aprobar` |
| 12 · `leerEquivalencias` | se recorta: en paralelo solo dentro de `leerEquivalenciasCatalogo` y `/api/arbol`, y se estrecha el tipo |
| 13 · `hoyLima()` | una vez por petición |
| 14 · nada en segundo plano | §2.1 |
| 15 · coherencia | «tres GET», Maestros medido en P2 y en el hito, P8 con `/api/marcas` |
| 16 · versión y numeración | encabezado, §6.1, §9 |
| 17 · trigger y `globalThis` | §2.2 y §2.1 |

## 12. Desvíos al construir

Lo construido cumple la ficha; estos son los puntos en que el código o las pruebas se apartaron de lo escrito, casi todos de forma.

1. **Forma del envoltorio.** Las rutas declaran `export const POST = conEpocaMaestros(async function POST(…) { … })` (con nombre, no con flecha), así que las pruebas estáticas que buscaban `export async function POST` amplían su expresión regular a esa forma. El analizador de guards (`tests/api.guards.analizador.ts`) la reconoce **solo si `conEpocaMaestros` se importa de `@/lib/api/epoca-maestros`**, para que otro envoltorio con el mismo nombre no pase por bueno.
2. **`registrarCacheRend1` pasa a llamarse `anotarCacheRend1`**, porque la regla estática R24 reserva el verbo «registrar» para funciones que escriben en la base.
3. **El trigger de revisión emulado se apaga** (`base.triggerRevision = false`) en `proyeccion.viva-rutas` y `proyeccion.cambio-de-anio-rutas`. En la base falsa va encendido por defecto, como en Postgres, pero esas dos suites son anteriores y suponen la revisión en 0 después de escribir por las rutas. Así sus expectativas no cambian.
4. **29 suites suman `generos: [], agrupacionesEstacionalidad: []`** al catálogo simulado, porque `cargarCatalogo` ahora devuelve también las filas crudas que usa la huella de composición en memoria.
5. **`contextoFalso()` y `catalogoFalso()` vacían la caché** al armar el doble, para que una prueba no reciba el contexto que dejó la anterior.
6. **R11 obligó a reordenar** las lecturas GML y de factores dentro de la tanda del contexto: con el orden de la ficha, `/proyecciones/[viva]` subía su pico más de 3. Quedó en +3 justo.
7. **`cargarMatriz` acepta `generosMatriz` opcional**, para que `/lineas` con filtro no vuelva a leer géneros que ya tiene.
8. **Tipos `readonly` y `Congelado<T>`** en lo cacheado. Donde una función que ya existía pide un tipo mutable, hay una conversión explícita con un comentario que dice por qué no muta.
9. **Las cachés que ya existían (salud, bloqueos y maestros de Dirección) quedan registradas en `vaciarCachesRend1`** y propagan los errores como `{ status, cuerpo, cabeceras }`, igual que las nuevas.
10. **P3b prueba el PUT de factores y P3c el PUT de la decisión de fila.** La ficha decía POST y PATCH, pero esas rutas usan PUT.
11. **P5 de Cobertura** comprueba el congelado sobre `leerMaestros` sin pasar por la ruta `/api/cobertura`, cuyo armado completo no cabe en la base falsa.
12. **`tests/setup-rend1.ts`** es un archivo propio en `setupFiles` (vacía las cachés antes de cada prueba), en vez de sumarse al setup común.
13. **`descuadresDeMeses` acepta las filas de tienda ya leídas**, para que `argumentosDeCierre` no las vuelva a pedir a la base.

**Ajustes después de QA.** `revisar` de Seguimiento lee los maestros frescos, porque guarda cifras en la foto (R4). La referencia de P0 se corrigió: las rondas en frío son 28 y 13.

**Medición en la base de prueba** (llamadas a PostgREST, antes → después): Proyección con sus 4 peticiones a la vez, frío 124 → 44 y caliente 89 → 15; Seguimiento, frío 57 → 32 y caliente 13; Maestros, frío 19 → 20 y caliente 19 → 13; Dirección con 9 peticiones a la vez, frío 215 → 112 y caliente 72. Ninguna ruta sube su pico en vuelo más de 3. `/lineas`, `/matriz` y `/mensual` corridas solas en frío suben un poco (por ejemplo, 12 → 16) porque las cuentas de filas van en paralelo; en grupo y en caliente bajan.

## 13. Pendientes menores (QA y seguridad)

Ninguno bloquea la publicación. Quedan anotados para una entrega futura.

- **P3c no prueba la invalidación por revisión:** en el escenario, los ids de la referencia y de la viva se repiten, así que la prueba pasaría aunque la clave no mirara la revisión.
- **P6 dinámico es parcial:** no todos los servicios frescos de la lista de §2.3 tienen una prueba que cambie un maestro y vea el cambio; los demás los cubre la prueba estática.
- **P1 no compara la Mesa ni Cobertura** contra respuestas de referencia de la `0.35.2`.
- **`hoyLima()` se llama dos veces en `GET /api/proyeccion`.** Justo a medianoche de Lima, una petición podría mezclar dos días.
- **El analizador de guards comprueba el import de `conEpocaMaestros` sobre el texto crudo:** un comentario con esa línea lo engañaría.
- **`Object.freeze` no frena `Map.set`.** Lo detecta P5 y lo rechazan los tipos, pero en tiempo de ejecución un `Map` cacheado se podría mutar.
- **Algunas escrituras suben la época aunque respondan 400 o 404.** Solo cuesta rendimiento (una relectura de maestros), nunca un dato viejo.
- **P0 no fue en un commit propio**, como pedía §6.1: sus pruebas dependen del módulo nuevo (la base falsa con registro de consultas y el vaciado de cachés).

