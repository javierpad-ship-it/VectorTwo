# 08n · El importador de compras corrige en pantalla: marca, entregas, GML, viaje y embarque

> **Estado: construida en `0.39.0 · Importador` (2026-12-18), rama `importador-08n`; falta el hito BH con Javier.** Migración `0064` (marcador `08N1`) aplicada en Vector2 el 2026-12-18, antes del código. Decisiones 540 a 549 registradas en `docs/DECISIONES.md`.
>
> **Nota (08p, `0.40.0 · Pagos`, 2026-12-20):** las compras que el importador crea quedan «Sin forma de pago» y el resumen al aplicar las lista con un enlace para completarlas. Desde la `0.40.1 · Pagos` (2026-12-23) la plantilla trae la hoja `PAGOS`, que carga la forma de pago de las compras del archivo o de compras que ya existen; sus errores se corrigen en el Excel, no en pantalla. Ver `docs/modulos/08p-forma-de-pago.md`, §3.7 y §15.
>
> **Cambios respecto a la especificación** (cada uno anotado en su sección y en su decisión): los textos que identifican la celda o la fila en una corrección admiten 300 caracteres, como la celda (QA H1, §3.2; 540); el alta rápida rechaza con `400` un nombre que empieza por `=`, `+` o `@` (seguridad H1, §3.3; 541); las parecidas suman el mismo prefijo de 4 letras con similitud ≥ 0,6 (§3.5, §9 f; 541); las sugerencias de GML son hasta 3, el tope de M5 (§3.5; 547); una corrección por fila se aplica aunque la fila ya no falle, revalidando lo elegido, y una por valor no (QA H2, §3.4; 546); el archivo corregido escribe tal cual los códigos válidos que empiezan por «-» (QA H6, §4.5; 546); la `0064` lleva las restricciones en línea, sin `do $$` (§2.2; 545); `MAX_CORRECCIONES` se queda en 2 000 tras medirlo (§4.5). El formato Texto de la plantilla se comprobó solo con SheetJS: la prueba en Excel real queda en el hito BH (§4.7). El paso de limpieza del hito pasó a ser el 16, porque la BH suma la prueba en Excel real como paso 3.
>
> *Especificación original:* del `arquitecto` (opus), 2026-12-16, ajustada el 2026-12-17 con la revisión independiente del `arquitecto-revisor` (opus) (§12). Rama de partida `main` en `1cc6914` (`0.37.1 · Selección`). Lo que cambió con la revisión: la corrección de embarque por valor solo toca las filas que fallan y agrupa por (código, mes) (B1); la nota automática en la compra sale del alcance (B2); y los ajustes I1 a I9 y M1 a M8. Las cuatro recomendaciones del revisor quedan como valores por defecto que Javier puede vetar (§9, letras m, b, o y p).
>
> - **Pedido de Javier (2026-12-16, textual):** «ponme un selector para corregir lo q esta mal y agilizar. como tengo que poner los datos? no me deberia preguntar agrupador de marca, si es una marca nueva la creamos sino esta en las seleccionables y le ponemos agrupador de marca en ese momento». Lo pidió sobre una captura del reporte del importador con «Filas con errores (2)»: una fila con «Marca desconocida» y otra con «Entregas inválidas» cuyo detalle decía «2026-12-01 no tiene la forma aaaa-mm:unidades».
> - **Sus respuestas del mismo día (mandan sobre lo que propone esta ficha):**
>   1. **Crear la marca nueva desde el importador**, con su agrupación de marca elegida ahí mismo: **todos los roles que importan** (admin, planner, comprador y gerente de compras).
>   2. **Quitar la columna `AGRUPACION_MARCA` de la plantilla.** Solo se pide `MARCA`; la agrupación sale de la marca. Un archivo viejo que la traiga se acepta igual.
>   3. **Corregir en pantalla, sin volver a subir el archivo**, estos campos de las filas con error: **Marca** (elegir una parecida o crear la nueva con su agrupación), **Entregas o llegada** (un editor de mes y unidades), **Género, mundo y línea** (listas en cascada) y **Viaje y embarque**, que también tienen que poder **crearse** desde el importador.
> - **Numeración fija (la da el coordinador):** ficha `08n`; **decisiones 540 en adelante** (la 08m usa de la 526 a la 539); **hito BH** del checklist; commits `M8:`.
> - **Versión:** la siguiente menor libre al cerrar, con la etiqueta `· Importador` (sin «M8»: `tests/ux10.textos.test.ts` lo prohíbe en `src/`). Hoy la 08m tiene reservada la `0.38.0 · Embarques`, así que esta sería la **`0.39.0 · Importador`**. Si esta se publica antes que la 08m, toma la `0.38.0` y la 08m corre a la siguiente.
> - **Una migración pequeña**, con marcador **`08N1`** (§2.2): tres columnas de autoría en `marcas`. El número es el siguiente libre al construir: hoy, con la `0062` tomada por la 08m (`0.38.0 · Embarques`) y la `0063` por la 08l2 (`0.38.1 · Temporada`), sería la `0064`. **No hay funciones SQL nuevas** ni tablas nuevas.
> - **Sin datos reales.** Proveedores de los fixtures («Proveedor Norte», «Feria Sur», «Taller Lima Centro») y dos inventados para los ejemplos, «Textiles del Sur» y «Confecciones Pacífico». Marcas inventadas: «BRISA» (la que no existe), «BRISSA» y «BRISA KIDS» (las que existen y se parecen), «ALFA». Usuarios: admin A, planner P, comprador C1 y gerente de compras G.
> - **Base real.** El arquitecto no consultó `vector-two`. El revisor sí, en solo lectura (nunca `lukers-compras`), y las cifras que usa la ficha salen de ahí: 536 marcas ya normalizadas, sin duplicados de nombre al normalizar ni al quitar signos; 7 de ellas con un código distinto del que se deriva de su nombre; 5 agrupaciones de marca activas. Si `datos` quiere medir algo más en la T1 (cuántas filas por archivo), es de solo lectura.
> - **Vector-One** no tenía corrección en pantalla: allí se corregía el Excel y se volvía a subir, que es justo lo que Javier quiere evitar. No aporta modelo.

## 0. Punto de partida (verificado en el árbol el 2026-12-16)

| Pieza | Estado real |
|---|---|
| Lectura de celdas (`src/lib/arbol/leer-archivo.ts`, `hojaATabla`) | Todo llega como texto. **Una celda con formato de fecha llega como `aaaa-mm-dd`** (`fechasExcelAIso`). Por eso, quien escribe `2026-12` en Excel recibe en el importador `2026-12-01`: Excel convirtió el texto en fecha |
| `LLEGADA` (`importar.ts`, `leerMes`) | **Ya acepta `aaaa-mm-dd`**, sin aviso, y lo lleva a su mes (`importar.ts:384`). No acepta `dd/mm/aaaa`, nombres de mes ni el número de serie de Excel. `FECHA_COMPRA` ya lee día primero e ISO con `leerFecha` de `src/lib/tiendas/fechas.ts` (`DIA_PRIMERO`, `ANIO_PRIMERO`) |
| `ENTREGAS` (`importar.ts`, `leerEntregas`) | Partes separadas por `;`, cada una `mes:unidades`. Una celda con una sola fecha (`2026-12-01`, sin `:`) da `entregas_invalidas` con el detalle «… no tiene la forma aaaa-mm:unidades». **Es el caso de la captura de Javier.** Cada parte se corta con una expresión que no admite espacios en el mes |
| Marca (`procesarFila`, paso 4) | `MARCA` y `AGRUPACION_MARCA` son excluyentes: las dos llenas dan `marca_y_agrupacion`. Una marca se busca por nombre normalizado o por código; si no existe, `marca_desconocida`; si está desactivada, `marca_inactiva`. **La agrupación de una línea con marca ya se lee de la marca** (`agrupacionVisible`); la columna solo sirve para líneas «por agrupación, sin marca». **La rama `UNA_MARCA` también da `marca_y_agrupacion`** («Un lote de una marca no lleva agrupación.», `importar.ts:1055`). Únicos: `marcas_nombre_uniq (nombre)` y `marcas_codigo_uniq (upper(codigo))`. `aCodigo` corta en 40 caracteres (`MAX_CODIGO`) y `derivarCodigo` no resuelve choques de código |
| Orden de validación | `procesarFila` devuelve **la primera** falla de la fila (`falla(...)`). Una fila con la marca y las entregas mal muestra solo la marca; al corregirla aparece la otra |
| GML (`resolverGml`, `src/lib/arbol/nivel/resolver.ts`) | Único traductor de `GENERO`, `MUNDO`, `LINEA` a un nodo; nunca crea árbol (decisión del 2026-10-02: el importador no crea géneros ni mundos). Motivos `genero_*`, `mundo_*`, `linea_*`, `gml_*` y `equivalencia_*` |
| Columnas `VIAJE`, `EMBARQUE`, `PAQUETE` (`agrupadores/importar.ts`, `evaluarAgrupadoresDeFilaCompra`, 08b §3.9) | Se evalúan después de clasificar la fila. Un código que no existe da `viaje_desconocido` o `embarque_desconocido`: **el importador no crea agrupadores**. Con `EMBARQUE`, una sola entrega (`entregas_con_embarque`) y en el mes de destino (`mesDeDestino`: el `periodo_ingreso` del paquete si lo tiene; si no, el del embarque; si no, `llegada_distinta_del_embarque`). **Esos dos motivos dependen de las entregas de cada fila, no del código** (`agrupadores/importar.ts:884-894`). Un `PAQUETE` que no es un paquete abierto de ese embarque da `paquete_desconocido` |
| Alta de viajes y embarques | `POST /api/compras/viajes` y `POST /api/compras/embarques` (`requireUser`, los cuatro roles; el responsable de un viaje tiene que ser comprador, admin o gerente activo). La pantalla ya los crea sin salir del formulario: `ModalViaje`, `ModalEmbarque` y `useAltaViaje` (UX 8, pedido del 2026-12-11) |
| Datos de los formularios de viaje y embarque | `ModalEmbarque` exige `viajes`, `asignables`, `puertos`, `codigosExistentes` y `perfilId` (`origenes` es opcional, `modal-embarque.tsx:102-130`); `ModalViaje`, algo parecido. `GET /api/compras/agrupadores/opciones` (`requireUser`, `leerOpciones`) ya devuelve viajes y embarques no cancelados, paquetes abiertos, asignables y puertos |
| Estado del importador y agrupadores | `estadoImportacion` (`servicio.ts:1232`) no trae viajes, embarques ni paquetes. El gancho de agrupadores los lee solo si alguna fila trae esas columnas, y salta las filas que el importador ya omitió (`if (!l) continue`) |
| Alta de marcas | `POST /api/marcas` es `requirePlanner` y escribe con un `insert` directo (M2). La carga de venta crea marcas con `POST /api/ventas/marcas-nuevas` (`requirePlanner`, `planificarAltaMarcas`). **`marcas` no guarda quién ni desde dónde se creó** (`0002`): no hay columnas de autoría ni tabla de eventos |
| Lo que el comprador sabe de las marcas | `GET /api/marcas` le pasa cada fila por `sinConfiguracionDePlanificacion` (`src/lib/marcas/filas.ts`): `modalidad_efectiva`, `conjunto` y `unidad_marca_id` quedan neutros. Su caché de la pestaña no sabe qué marca admite lote ni con quién cuenta. El aviso `miembro_resuelto` del importador ya le dice con qué cabeza cuenta una marca |
| Precedente 08k | `proveedores_por_resolver` en el reporte, parecidos con `buscarParecidos`, resoluciones en memoria en `use-importar-compras.ts` que viajan en `resoluciones_proveedor`, entran en la firma de la vista previa y vuelven a previsualizar solas; el alta del proveedor ocurre **al resolver**, con su propia ruta, no al aplicar |
| Aplicar (`importarCompras` en `servicio.ts`) | Vuelve a previsualizar con el estado fresco y llama a `importar_compra` una vez por compra (todo o nada por compra); después, las columnas de agrupador (`asignar_viaje_compras` y `aplicar_movimiento_agrupador`) y la OC (`editar_oc_compra`), cada una en su transacción. Un corte deja lo aplicado completo y reimportar completa el resto. **Un error de la base en `importar_compra` corta con `break`**: las compras que siguen quedan sin aplicar (`servicio.ts:1368-1374`). `importar_compra` sí guarda `p_compra.nota` (hoy va `null`) y `compras_nota_len_check` la limita a 500 caracteres |
| Tabla «Filas con errores» | `TablaErrores` de `src/components/importador/reporte.tsx`, compartida por todos los importadores: filtro por motivo, aviso «corrige el archivo» y descarga CSV. Sin acciones por fila |
| Plantilla (`plantilla-compras.ts`) | Columnas con `AGRUPACION_MARCA`; hojas `GML`, `MARCAS`, `AGRUPACIONES`, `PROVEEDORES`, `DESTINOS`, `VIAJES`, `EMBARQUES`, `PAQUETES`; `INSTRUCCIONES` con una fila por columna. La hoja `COMPRAS` trae la cabecera y una fila de ejemplo (`plantilla-compras.ts:60-61`), sin formato por columna |
| Límite de frecuencia (SEG 1) | `POST /api/compras/importar` está en el grupo `importacion` (120 por perfil cada 10 minutos). Cada vista previa cuenta. `tests/seg1.limites.test.ts` compara `LIMITES` con `toEqual` exacto contra su `TABLA` y comprueba qué rutas usan `frenoDeFrecuencia`. El alta de proveedor de la 08k no tiene freno. Todo cuerpo tiene el tope `MAX_BYTES_CUERPO = 6 MB` (`respuestas.ts`) |
| Cachés | REND 1: las rutas de `marcas/**` van envueltas en `conEpocaMaestros`. UX 6: `/api/marcas` invalida `marcas` y `agrupaciones_marca` en la caché de la pestaña; `/api/compras` está en `RUTAS_SIN_CATALOGO` |

## 1. Objetivo

Que un archivo de compras con errores se termine de cargar **en la misma pantalla**, sin volver a Excel ni subirlo de nuevo. Cada fila con error que se puede arreglar con datos del sistema trae su control: elegir la marca correcta o crear la nueva con su agrupación, poner las entregas con mes y unidades, elegir género, mundo y línea en cascada, y elegir o crear el viaje y el embarque. Cuando el mismo error se repite en muchas filas (la misma marca mal escrita en 30 filas), se corrige una vez para todas.

Además, el importador acepta las formas en que la gente escribe de verdad (una fecha donde se pedía un mes) y la plantilla deja de pedir la agrupación de marca. Y hay una respuesta clara, en la plantilla y en la pantalla, a «¿cómo tengo que poner los datos?».

## 2. Modelo de datos

**Ni tablas nuevas ni funciones SQL nuevas.** Las correcciones viven en la memoria del importador, como las resoluciones de proveedor de la 08k. Lo único nuevo en la base es la autoría de las marcas (§2.2).

### 2.1 Qué se crea, cuándo y en qué orden (respuesta a «qué se crea al aplicar»)

**Decisión 544 (vetable): marca, viaje y embarque se crean al resolver, no al aplicar.** Es el patrón de la 08k con los proveedores. Al pulsar «Aplicar» no se crea ningún maestro: solo compras, como hoy.

| Momento | Qué se escribe | Cómo | Transacción | Si falla |
|---|---|---|---|---|
| La persona crea una marca en el corrector | Una fila en `marcas`, con su agrupación y su autoría | `POST /api/marcas/alta-rapida` (nueva, §3.3) | Un `insert` | No se crea nada. El diálogo dice por qué y conserva lo escrito |
| La persona crea un viaje en el corrector | Un viaje y su evento `crear` en `compra_agrupador_eventos` | `POST /api/compras/viajes` (ya existe), `guardar_viaje` | Una | Igual |
| La persona crea un embarque en el corrector | Un embarque y su evento | `POST /api/compras/embarques` (ya existe), `guardar_embarque` | Una | Igual |
| Previsualizar | Nada | `POST /api/compras/importar`, `modo = previsualizar` | — | — |
| Aplicar | Por compra: `importar_compra`; después `asignar_viaje_compras` y `aplicar_movimiento_agrupador`; después `editar_oc_compra` | Sin cambios | Una por compra y por paso, como hoy | Un corte deja lo aplicado completo y el resto sin aplicar. Reimportar con las mismas correcciones completa lo que falta (lo aplicado da `igual`) |

**Así se cumple «marca, viaje y embarque antes que las compras»:** cuando se aplica, ya existen. Aplicar vuelve a leer el estado fresco y vuelve a validar cada corrección: si entretanto alguien desactivó la marca elegida o canceló el embarque, esas filas salen omitidas con su motivo y las demás entran. Nunca queda una compra a medias.

**Por qué al resolver y no al aplicar todo junto:**

| | Al resolver (elegida) | Al aplicar, en una transacción con los maestros |
|---|---|---|
| Rutas y validaciones | Las que ya existen y están probadas: `guardar_viaje`, `guardar_embarque`, `ModalViaje`, `ModalEmbarque`, responsables y numeración `aamm##`. Para la marca, una ruta corta nueva | Una función plpgsql nueva que cree marcas y llame a `importar_agrupadores`, con ids simulados en la vista previa |
| Vista previa | Pura, como hoy: cada corrección es «texto del archivo → id que ya existe» | Tiene que simular maestros que no existen (marca sin id, embarque sin mes real) |
| Atomicidad | Cada maestro es atómico por sí solo. Una compra entra entera o no entra | Todo o nada de los maestros, pero las compras siguen siendo una transacción cada una: la atomicidad total no existe en ninguna de las dos |
| Costo | Si la persona abandona el archivo, lo que creó queda. Es un maestro válido, visible y con autoría (§4.6) | Nada queda si se abandona |

Un viaje o un embarque sin compras es normal (se crean antes de comprar) y se cancela si sobra. Una marca sin compras queda a la vista del planner con el chip «Creadas al importar» (§4.6) y se elimina desde Maestros si no tiene referencias (M2).

### 2.2 Migración `08N1_autoria_marcas.sql` (número libre al construir; hoy, `0064`)

Javier abre el alta de marcas a los cuatro roles. Hoy no se sabe quién creó una marca ni desde dónde, así que el planner no podría revisar las que creen los compradores. Tres columnas nullable en `marcas`:

| Columna | Tipo | Notas |
|---|---|---|
| `origen` | `text null` | `check (origen in ('maestros', 'carga_venta', 'importador_compras'))`. Nulo = marca creada antes de la `08N1` (sin dato). No se rellena hacia atrás: no se sabe |
| `perfil_id` | `uuid null → perfiles(id) on delete set null` | Quién la creó. Índice `marcas_perfil_id_idx` (convención: toda FK con índice). Nombre de columna según la convención de autoría del repo (`cargas_venta_stock`, `compra_viajes`) |
| `usuario_nombre` | `text null` | El nombre de quien la creó al momento de crearla, para que sobreviva al borrado del usuario. `check (usuario_nombre is null or length(usuario_nombre) between 1 and 120)` |

- **Solo se escriben al crear.** `PATCH /api/marcas/[id]` no las toca (`editarMarcaSchema` no las incluye) y la edición no cambia la autoría.
- **Los tres caminos de alta las llenan desde esta entrega:** `POST /api/marcas` y `POST /api/marcas/importar` con `maestros`; `POST /api/ventas/marcas-nuevas` con `carga_venta`; `POST /api/marcas/alta-rapida` con `importador_compras`. Son `insert` y `upsert` directos en route handlers: agregar tres campos no reescribe nada.
- **Idempotente y sin `DROP`:** `add column if not exists`; el `check` y la FK dentro de un `do $$ … if not exists (select 1 from pg_constraint where conname = …) $$`; `create index if not exists`; `comment on column` en las tres; al final, `insert into public.migraciones_aplicadas(nombre) values ('<número>_autoria_marcas') on conflict do nothing` (convención de la `0035`).
- **Privilegios:** columnas de una tabla que ya existe, sin objetos nuevos. No cambia nada de la `0013`.
- **Borrado de usuarios:** la FK `on delete set null` entra en la lista de FKs a `perfiles` que comprueban el borrado de usuarios y el humo, si existe (`datos` la busca en `scripts/` y en las pruebas de la `0059`).
- **Humo** (`scripts/humo-<número>.sql`): las tres columnas existen y son nullable; el `check` rechaza `origen = 'otro'`; la FK es `set null`; el índice existe; correr la migración dos veces no falla; la cuenta de marcas no cambia.
- **Se aplica en Vector2 con el MCP antes del código** (inocua: columnas nullable que nadie lee todavía). Tipos regenerados en `database.types.ts`.

**Por qué columnas y no una tabla de eventos de marcas:** lo que hace falta es saber quién creó cada marca y desde dónde. Una tabla de eventos para un solo tipo de evento es desproporcionada. Si algún día se quiere el historial de cambios de agrupación de una marca, esa tabla va en su propia ficha (§7).

### 2.3 Nada más se toca en la base

- **Las correcciones no se guardan.** Viajan en el cuerpo de cada vista previa y de «Aplicar» y viven en el estado del importador hasta que se elige otro archivo u otra hoja o se sale de la pantalla (con el aviso de salida de §4.5).
- **`importar_compra` no cambia.** Las correcciones se aplican **antes** de la lógica de siempre, reescribiendo las celdas de la fila con el valor canónico (§3.4). La clave y la huella salen de los ids resueltos, así que una fila corregida en pantalla da la misma huella que la misma fila corregida en el Excel.
- **La nota de la compra no se toca** (B2 de la revisión; valor por defecto vetable, §9 m). `importar_compra` sí guarda `p_compra.nota`, pero `compras_nota_len_check` la limita a 500 caracteres y un error de la base corta el resto de la aplicación (§0): una compra con ocho o diez correcciones distintas pasaría el límite y dejaría sin aplicar las compras que siguen. Además es un campo que edita el comprador. El rastro de las correcciones queda en el reporte final y en el archivo corregido (§4.5). La nota se manda como hoy.

## 3. Contratos de API

Una sola ruta nueva, `POST /api/marcas/alta-rapida` (§3.3). El importador (`POST /api/compras/importar`) crece de forma aditiva: un campo opcional en el cuerpo (`correcciones`) y campos nuevos en el reporte. Todas las respuestas siguen siendo `{ data }` y los errores `{ error, codigo? }` de `src/lib/api/respuestas.ts`.

### 3.1 Lectura tolerante de LLEGADA y ENTREGAS (decisión 543)

**Regla general:** el flujo planifica por mes. El día exacto de llegada vive en el embarque (Ingreso CD), no en la línea. Por eso **una fecha se lee como su mes siempre que no haya dos lecturas posibles**. Solo las formas que alguien podría haber pensado de otra manera llevan el aviso `fecha_leida_como_mes` («"15/12/2026" se leyó como 2026-12»). El ISO no lo lleva: no admite dos lecturas y es lo que llega de toda celda con formato de fecha (I2). El aviso no bloquea nada.

Lo resuelve una sola función pura, `leerMesTolerante(texto, { admiteSerie }): { mes: Mes; tolerado: boolean } | null`, en `src/lib/compras/correcciones-importar.ts`. La usan `LLEGADA` (con `admiteSerie: true`), cada parte de `ENTREGAS` (con `admiteSerie: false`) y la corrección por valor de `LLEGADA`. **Para las formas con día, mes y año reutiliza `leerFecha` de `src/lib/tiendas/fechas.ts`**, la que ya lee `FECHA_COMPRA`: una sola regla de día primero en todo el importador. Lo que entra por `DIA_PRIMERO` es `tolerado`; lo que entra por `ANIO_PRIMERO`, no.

| Lo que llega | Se lee como | Aviso |
|---|---|---|
| `2026-12` · `2026/12` | 2026-12 | No |
| `2026-12-15` · `2026/12/15` (también la celda con formato de fecha, que llega así) | 2026-12 | **No**: no admite dos lecturas |
| `15/12/2026` · `15-12-2026` · `15.12.2026` · `15/12/26` (día primero, como en Perú y en el resto de los importadores, regla 7 de tiendas, por `leerFecha`) | 2026-12 | Sí |
| `12/2026` · `12-2026` (mes y año de cuatro cifras) | 2026-12 | Sí |
| `dic-26` · `dic 2026` · `diciembre 2026` · `Dec-26` (nombre o abreviatura del mes en castellano o inglés, con año de dos o cuatro cifras; `set` y `sep` valen igual). **Se aceptan como texto (por ejemplo, de un CSV), pero ni la plantilla ni la guía los recomiendan** (valor por defecto vetable, §9 b): escritos en una celda de Excel pueden convertirse en otra fecha (I3) | 2026-12 | Sí |
| `46357` (número de serie de Excel, cinco cifras, entre 2000 y 2100), **solo en `LLEGADA`** | su mes | Sí |
| `12/26`, `11/12`, `2026`, `12`, una fecha que no existe (`31/02/2026`), **un número de cinco cifras en `ENTREGAS`** (`48000`) | **No se lee**: es ambiguo o no es un mes | — |

- **Por qué el número de serie solo en `LLEGADA`** (I3): en `ENTREGAS`, unas unidades escritas por error sin `:` («48000») se leerían como «todo en 2031-06». En `LLEGADA` no hay unidades que confundir.
- **El aviso no inunda el reporte** (I2). Sigue yendo en cada línea, porque es el rastro de la fila que alguien pensó en otro orden (§11). Pero la pantalla lo muestra en **una sola línea** del bloque de avisos («38 fechas se leyeron como su mes · Ver filas»), con la lista plegada. El reporte suma `resumen.fechas_leidas_como_mes: number` para esa línea.
- **Aviso nuevo `llegada_antes_de_compra`** (I3). Una entrega (de `LLEGADA` o de `ENTREGAS`, leída como sea) cuyo mes es anterior al mes de `FECHA_COMPRA` lleva el aviso «La llegada (2026-01) es anterior al mes de la compra (2026-12): revisa la fecha.». No bloquea. Atrapa el «ene-27» que Excel convirtió en `2026-01-27` y cualquier año mal puesto.

**`ENTREGAS`:**

- Las partes se separan con `;` o con un salto de línea dentro de la celda (Alt+Enter). La coma **no** separa: choca con los miles y los decimales.
- Cada parte se corta en su **último** `:`. Así `dic 2026:300` y `15/12/2026:300` se leen bien.
- **Una celda con una sola fecha o un solo mes y sin `:`** (`2026-12-01`, `15/12/2026`; no un número suelto) se lee como **una entrega con todas las UNIDADES** en ese mes, con el aviso si la forma lo lleva. Es exactamente lo que dice `LLEGADA` y no hay otra lectura posible.
- **Varias fechas sin unidades** (`2026-11-15;2026-12-01`) **sí es ambiguo** (¿cuánto llega en cada una?): da `entregas_invalidas` con el detalle «Faltan las unidades de cada mes: escribe mes:unidades (2026-11:300;2026-12:200) o corrígelo aquí.» y el editor de §4.3 se abre con esos meses y las unidades vacías.
- Lo demás no cambia: los meses repetidos se funden, hasta 24 entregas (`MAX_ENTREGAS`) y tienen que sumar `UNIDADES`.

**La huella no cambia por leer así:** `2026-12-01` y `2026-12` producen la misma entrega. Reimportar el archivo con la celda arreglada da `igual`.

### 3.2 Cuerpo de `POST /api/compras/importar`: `correcciones`

`importarComprasSchema` (y por herencia `importarComprasConAgrupadoresSchema`) suma un campo opcional. **`resoluciones_proveedor` de la 08k no cambia.**

```ts
// src/lib/compras/esquemas.ts (los tipos de dominio, en src/lib/compras/correcciones-importar.ts, puro)
export const MAX_CORRECCIONES = 2_000;

/** Dónde aplica: a las filas con ese texto que fallan por ese campo (lote, §3.4) o a una fila concreta. */
const porValor = z.strictObject({ valor: texto(1, MAX_CELDA) });               // texto de la celda tal como vino (se compara normalizado)
const porFila = z.strictObject({
  fila: z.number().int().min(1).max(MAX_FILAS_IMPORTACION),                   // número de fila del reporte (1 = primera fila de datos)
  referencia: texto(0, MAX_CELDA),                                            // REFERENCIA y LINEA_ORDINAL de esa fila, tal como vinieron:
  linea_ordinal: texto(0, MAX_CELDA),                                         //   si no coinciden, la corrección se descarta (§3.4)
});

export const correccionSchema = z.discriminatedUnion("campo", [
  // Marca: elegida o recién creada. Por valor si la celda trae texto; por fila si venía vacía.
  z.strictObject({ campo: z.literal("marca"), donde: z.union([porValor, porFila]), marca_id: uuid }),
  // Género, mundo, línea y equivalencia. Por valor = la misma combinación de textos en todas las filas.
  z.strictObject({
    campo: z.literal("gml"),
    donde: z.union([
      z.strictObject({ valor: z.strictObject({ genero: texto(0, MAX_CELDA), mundo: texto(0, MAX_CELDA), linea: texto(0, MAX_CELDA), equivalencia: texto(0, MAX_CELDA) }) }),
      porFila,
    ]),
    genero_mundo_linea_id: uuid,
    equivalencia_id: uuid.nullable(),
  }),
  // LLEGADA ilegible: el mes para todas las filas con ese texto (solo por valor).
  z.strictObject({ campo: z.literal("llegada"), donde: porValor, periodo: mesSchema }),
  // Entregas de una fila (solo por fila): reemplazan LLEGADA y ENTREGAS de esa fila.
  z.strictObject({
    campo: z.literal("entregas"),
    donde: porFila,
    entregas: z.array(z.strictObject({ periodo: mesSchema, unidades: z.number().int().min(1).max(MAX_UNIDADES_LINEA) })).min(1).max(MAX_ENTREGAS),
  }),
  // Viaje por código. `null` = importar esas filas sin viaje.
  z.strictObject({ campo: z.literal("viaje"), donde: porValor, viaje_id: uuid.nullable() }),
  // Embarque por (código, mes de las filas): el mismo código con filas de dos meses son dos correcciones (B1).
  // `embarque_id: null` = sin embarque y sin paquete. Con otro embarque, PAQUETE queda vacío salvo que venga `paquete_id`:
  // un paquete abierto de ese embarque, para las filas que entran por el mes de su ingreso propio (I8).
  z.strictObject({
    campo: z.literal("embarque"),
    donde: z.strictObject({ valor: texto(1, MAX_CELDA), mes: mesSchema.nullable() }),   // mes de la única entrega de la fila; null si no se pudo leer
    embarque_id: uuid.nullable(),
    paquete_id: uuid.nullable().default(null),                                  // con embarque_id null, tiene que ser null (400)
  }),
]);

// en importarComprasSchema:
correcciones: z.array(correccionSchema).max(MAX_CORRECCIONES, "Son demasiadas correcciones: corrige el archivo y vuelve a subirlo.").optional()
  .superRefine(sinRepetidas),   // una sola corrección por (campo, clave del donde): el texto normalizado (§3.4), en embarque el código y el mes, o el número de fila
```

- **`400`** si una corrección está mal formada, si hay dos para el mismo campo y el mismo lugar («Hay dos correcciones de marca para "BRISA": deja una sola.») o si son más de 2 000. Una corrección **por fila** y otra **por valor** del mismo campo pueden convivir: **la de la fila manda** sobre esa fila. Dos de embarque con el mismo código y meses distintos son válidas. `paquete_id` con `embarque_id: null` → `400`.
- **Por qué `fila` lleva `referencia` y `linea_ordinal`:** el número de fila es estable mientras no cambien el archivo, la hoja ni el mapeo (la firma de la vista previa los incluye), pero si alguien vuelve a mapear columnas, la misma fila podría ser otra. Con esos dos textos el servidor comprueba que corrige la fila que la persona vio.
- **Topes:** 2 000 cubre de sobra un archivo con muchos errores repetidos (las correcciones en lote valen por todas sus filas). Un archivo con más de 2 000 errores distintos se corrige mejor en Excel.
- **Los textos que identifican la celda o la fila admiten lo mismo que la celda** (corrección de QA H1, 2026-12-18). El `valor` del lote, la `referencia` y la `linea_ordinal` de una corrección por fila, los cuatro textos de GML y el código del embarque tal como vinieron en el archivo admiten hasta `MAX_CELDA` (300, `src/lib/api/celdas.ts`), el mismo tope con que `filaImportacionCompraSchema` acepta esas celdas. Antes eran 120 (80 la referencia y 20 la línea), y el servidor ofrecía grupos de «Por corregir» con el texto completo de la celda que su propio esquema rechazaba (`400` en bucle: por ejemplo, una MARCA de 130 letras o una REFERENCIA de 90, que igual sale con `referencia_larga`). Lo que se escribe (ids, meses y unidades) conserva sus topes. El cuerpo sigue acotado: la peor corrección (GML con cuatro textos de 300) pesa unos 1,4 kB y 2 000 suman unos 2,8 MB, y todo cuerpo sigue sujeto a `MAX_BYTES_CUERPO` (6 MB → `413`, §4.5).

### 3.3 Ruta nueva: `POST /api/marcas/alta-rapida`

El alta acotada de una marca para quien importa. Vive bajo `/api/marcas` para heredar las dos invalidaciones de caché (REND 1 por `marcas/**` en `RUTAS_QUE_INVALIDAN`, que obliga a envolverla en `conEpocaMaestros`, y UX 6 por el prefijo `/api/marcas` de `INVALIDACIONES`).

| | |
|---|---|
| Guard | `requireUser` (los cuatro roles: respuesta 1 de Javier). Después, `frenoDeFrecuencia("alta_rapida", perfil.id)`: grupo nuevo en `LIMITES` con **30 por perfil cada 10 minutos** (el triple de una sesión cargada; un archivo con diez marcas nuevas son diez llamadas). En la misma tanda se actualiza `tests/seg1.limites.test.ts` (M2, §3.10) |
| Cuerpo | `altaRapidaMarcaSchema = z.strictObject({ nombre, agrupacion_marca_id: uuid, confirmar_parecida: z.boolean().default(false) })`. `nombre` es el de M1/M2 (normalizado: mayúsculas, sin espacios repetidos, 1 a 120). Un nombre que, ya normalizado, empieza por `=`, `+`, `@`, tabulador o retorno da `400` «El nombre de la marca no puede empezar con =, + o @.» (seguridad H1, 2026-12-18; solo en esta ruta, el esquema compartido de Maestros no cambia). **No admite** código, tratamiento especial, nota, modalidad ni conjunto: son configuración de planificación y siguen siendo del planner en Maestros |
| Qué guarda | `nombre`, `codigo` derivado como en M2 (`derivarCodigo`), `agrupacion_marca_id`, `tratamiento_especial = false`, modalidad nula, sin conjunto, `origen = 'importador_compras'`, `perfil_id` y `usuario_nombre` de quien la crea |
| `201` | `{ data: MarcaFila }`, la misma forma de `POST /api/marcas`. Para quien no edita maestros, con `sinConfiguracionDePlanificacion` (como el `GET`) |

**Orden de las comprobaciones** (con el estado fresco de `marcas`, sin la caché de REND 1, igual que la 08k):

1. Agrupación: no existe → `404` («La agrupación de marca ya no existe.»); desactivada → `409 agrupacion_inactiva` (el mismo texto de `motivoRechazoAgrupacionDestino`).
2. **La marca ya existe con el mismo nombre**: igual `normalizarNombre`, o igual nombre sin tildes ni signos (la transformación de `aCodigo` sin el corte de 40 caracteres: «BRISSA.» y «BRÍSSA» son «BRISSA») → `409 marca_existente` con `{ marca: { id, nombre, agrupacion: { id, nombre }, activo } }`. La pantalla la usa directamente si está activa («BRISSA ya existe (VALOR): se usará esa.») o explica que está desactivada. Comparar nombres sin signos es seguro hoy: ninguna de las 536 marcas choca con otra al quitarlos (lo verificó el revisor).
3. **Nombre genérico** que no existe como marca (`esMarcaGenerica` de `src/lib/marcas/conjuntos/reglas.ts`: VARIOS, OTROS, SIN MARCA) → `409 marca_generica` (M5). Si existe, ya la devolvió el paso 2.
4. **Mismo código, otro nombre** (el código que se derivaría es el `upper(codigo)` de otra marca): **no se usa sola** (I6). Hay 7 marcas cuyo código no sale de su nombre, y `aCodigo` corta en 40 caracteres: usarla sin preguntar asignaría el archivo a otra marca sin que nadie lo vea.
   - Con `confirmar_parecida = false`, va primera en las parecidas del paso 5, con `motivo: "mismo_codigo"`.
   - Con `confirmar_parecida = true` (la persona dice que es otra marca), `409 codigo_en_uso`: el alta rápida no acepta código y el único no deja repetirlo.
5. **Marcas parecidas** (`buscarMarcasParecidas`, §5, R12) y `confirmar_parecida = false` → `409 marca_parecida` con `{ parecidas: MarcaParecidaApi[] }`. La pantalla pregunta «¿Es alguna de estas?» y solo con «No, es una marca nueva» reenvía con `confirmar_parecida = true`.
6. `insert`. Un `23505` (otra persona la creó en ese instante) se distingue por la restricción (I6):
   - `marcas_nombre_uniq`: se relee; si ya existe, `409 marca_existente` con la que quedó; si no, `409 marca_cambio` («Otra persona estaba creando marcas. Vuelve a intentarlo.»);
   - `marcas_codigo_uniq`: `409 codigo_en_uso` (hoy caería en el mensaje engañoso de `marca_cambio`).

**Por qué una ruta aparte y no abrir `POST /api/marcas`:** `POST /api/marcas` crea con toda la configuración de planificación. Abrirlo a los cuatro roles obligaría a recortar campos por rol dentro de la misma ruta y a cambiar `tests/api.guards.*`. La ruta corta solo puede hacer lo que Javier pidió. El servidor no puede comprobar «desde el importador», así que la ruta sirve para cualquier pantalla; hoy solo el importador la ofrece. Lo que la acota es lo que acepta (nombre y agrupación), el freno de frecuencia, el aviso de parecidas y la autoría.

```ts
// src/lib/marcas/tipos-api.ts
export type MarcaParecidaApi = {
  id: string;
  nombre: string;
  codigo: string;
  agrupacion: { id: string; nombre: string };
  activo: boolean;
  /** Si la marca es de un conjunto, la cabeza con la que cuenta en el flujo («cuenta como ALFA»); si no, null.
   *  Lo calcula el servidor para los cuatro roles, también para el comprador (I5, §3.10). */
  cuenta_como: string | null;
  /** Si sirve para una fila UNA_MARCA (modalidad efectiva al barrer). También para el comprador (I5). */
  admite_lote: boolean;
  similitud: number;                       // 0 a 1, dos decimales
  motivo: "contiene" | "similar" | "mismo_codigo";   // «BRISA» dentro de «BRISA KIDS», parecido por bigramas, o el mismo código con otro nombre (I6)
};
```

### 3.4 Cómo se aplican las correcciones (una sola función, en el servidor)

**Principio: corregir es reescribir la celda con su valor canónico y dejar que el importador de siempre haga el resto.** Lo hace una función pura, `corregirFilas(filas, correcciones, catalogo, fallas)`, en `src/lib/compras/correcciones-importar.ts` (entra en `PUROS` de `tests/compras.independencia.test.ts`). **Solo la corre el servidor** (I7): necesita el catálogo completo (nombres de marca y del árbol, códigos de viajes, embarques y paquetes), que la pantalla no tiene, o tiene viejo en la caché de la pestaña. La pantalla arma el archivo corregido con lo que el servidor le devuelve en `celdas_corregidas` (§3.5, §4.5).

| Campo | Qué escribe en la fila | De dónde sale el texto |
|---|---|---|
| `marca` | `MARCA` = nombre de la marca elegida; `AGRUPACION_MARCA` = vacío | `marcas` del estado |
| `gml` | `GENERO`, `MUNDO`, `LINEA` = los nombres del nodo; `EQUIVALENCIA` = el nombre de la equivalencia o vacío | El árbol del estado |
| `llegada` | `LLEGADA` = `aaaa-mm` | El cuerpo |
| `entregas` | Una entrega: `LLEGADA` = `aaaa-mm` y `ENTREGAS` vacía. Varias: `ENTREGAS` = `aaaa-mm:u;aaaa-mm:u` y `LLEGADA` vacía | El cuerpo |
| `viaje` | `VIAJE` = código del viaje elegido, o vacío con `null` | Los agrupadores del estado |
| `embarque` | `EMBARQUE` = código del embarque elegido y `PAQUETE` = código de `paquete_id`, o vacío si no viene (B1 d: un paquete del embarque anterior daría `paquete_desconocido`, que no se corrige en pantalla). Con `embarque_id: null`, `EMBARQUE` y `PAQUETE` vacíos | Igual |

- **A qué filas toca cada corrección (B1):**
  - **Por fila:** a esa fila, si coinciden `referencia` y `linea_ordinal`.
  - **Por valor: solo a las filas con ese texto que fallan por ese campo**, como motivo principal o en `tambien` (§3.7). Una fila con el mismo texto que entra bien no se toca. Ejemplo: el embarque EMB-261201 es de diciembre; tiene 10 filas de diciembre que entran y 2 de noviembre que fallan. La corrección `{ valor: "EMB-261201", mes: "2026-11" }` reescribe solo esas 2. La regla vale para todos los campos y limita el alcance de un lote a las filas que ya fallaban.
  - **Embarque:** además del código, la fila tiene que ser del mes de `donde.mes` (el de su única entrega; `null` si no se pudo leer).
  - **Orden:** (1) se aplican las correcciones por fila; (2) `diagnosticarCorregibles` revisa las filas así corregidas y anota qué campos fallan en cada una; (3) se aplican las correcciones por valor a las filas cuyo campo falla y no tiene corrección por fila (la de la fila manda). Las correcciones por valor de campos distintos no dependen entre sí, porque el diagnóstico revisa cada campo por separado (R11). Si al aplicar, con el estado fresco, una fila ya no falla por ese campo (alguien creó el código entretanto), **una corrección por valor** no la toca y la fila entra con lo del archivo; `compararAplicadoConPrevisto` lo dice. **Una corrección por fila sí se aplica aunque la fila ya no falle** (QA H2, decisión de la ronda de correcciones del 2026-12-18): es la elección explícita de la persona para esa fila, y el valor elegido se vuelve a validar con el estado fresco (si ya no vale, se descarta y la fila entra con lo del archivo).
- **Por qué reescribir y no inyectar ids:** el resto del importador (clave, huella, clasificación, motivos, columnas de agrupador, avisos, exceso) no cambia ni una línea, y el archivo corregido que se descarga produce exactamente lo mismo al reimportarlo (R9). Funciona porque los nombres de marca son únicos (`marcas_nombre_uniq`), los de género, mundo y línea son únicos en su catálogo, los de equivalencia son únicos en su nodo y los códigos de viaje y embarque son únicos por tipo. R10 lo prueba.
- **Claves de comparación por valor** (las mismas que el importador usa para buscar): marca, `normalizarNombre`; GML, la cuarteta de `normalizarNombre`; LLEGADA, el texto recortado en mayúsculas; viaje, `normalizarCodigo`; embarque, `normalizarCodigo` y el mes de la fila. **Un texto vacío nunca es lote:** treinta filas sin marca son, casi seguro, treinta productos distintos. Las celdas vacías se corrigen por fila.
- **Validez, con el estado fresco** (en cada vista previa y otra vez al aplicar):
  - la marca existe y está activa;
  - el nodo existe y está vigente; la equivalencia es de ese nodo, está activa y el nodo es GMLE (o es nula y el nodo es GML);
  - el viaje no está cancelado; el embarque no está cancelado ni recibido; el paquete, si viene, está abierto y es de ese embarque;
  - una corrección por fila coincide en `referencia` y `linea_ordinal` con esa fila.

  **Una corrección que no vale no se aplica**: la fila se evalúa con lo que dice el archivo. Si con eso falla, sale con el motivo nuevo **`correccion_invalida`** y un detalle que dice qué pasó («La marca elegida para "BRISA" (BRISSA) se desactivó: vuelve a elegirla.»), y vuelve a «por corregir». Es el mismo criterio que `resolucion_invalida` de la 08k.
- **Las correcciones no saltan reglas.** Una fila corregida pasa por todas las validaciones de siempre: una marca elegida que no admite lote en una fila `UNA_MARCA` da `modalidad_no_barrer`; una marca nueva en `UNA_MARCA` da `sin_reparto` (no tiene reparto aprobado); unas entregas que no suman dan `entregas_invalidas`; un embarque de otro mes da `llegada_distinta_del_embarque`.
- **Marca en filas con `AGRUPACION_MARCA`** (M1, M4): la corrección de marca vacía `AGRUPACION_MARCA`, en `ESPECIFICA` y en `UNA_MARCA`. En una fila vieja «por agrupación, sin marca» con `agrupacion_desconocida`, corregir la marca **convierte la línea por agrupación en una línea con marca**, y solo de a una fila, porque la celda `MARCA` viene vacía (§3.8). El corrector lo dice: «La fila pasa a ser de la marca BRISSA, ya no por agrupación.».
- **Proveedores:** siguen por `resoluciones_proveedor` de la 08k, sin cambios (R22 de la 08k: claves con el nombre elegido).
- **En el servicio** (`importarCompras`): si alguna fila trae VIAJE, EMBARQUE o PAQUETE, primero carga una sola vez el catálogo de agrupadores (`CatalogoAgrupadoresCompra`) para el diagnóstico y para reescribir códigos (I1). `corregirFilas` corre una vez, **antes** de `previsualizarImportacionCompras` y antes del gancho de agrupadores, que recibe las filas ya corregidas (`ganchos.evaluar({ filas: filasCorregidas, … })`). Al aplicar se repite todo con el estado fresco, como hoy.

### 3.5 Reporte: qué crece

```ts
// src/lib/compras/tipos-api.ts (aditivo)
export type CampoCorregible = "marca" | "gml" | "llegada" | "entregas" | "viaje" | "embarque";

/** Un grupo de filas con el mismo problema corregible: lote (mismo texto) o una fila. */
export type PorCorregirApi = {
  clave: string;                                // estable entre vistas previas: `${campo}|${clave normalizada o "fila:N"}`
  campo: CampoCorregible;
  donde: { valor: string | { genero: string; mundo: string; linea: string; equivalencia: string } } | { valor: string; mes: Mes | null } | { fila: number; referencia: string; linea_ordinal: string };
  filas: number[];                              // filas del archivo que esperan esta corrección (ordenadas)
  motivo: MotivoOmisionCompra;                  // el motivo que comparten
  detalle: string;                              // en castellano, para la tarjeta
} & (
  | { campo: "marca"; tipo_linea: "especifica" | "barrer_marca" | "mixto"; agrupacion_del_archivo: { id: string; nombre: string } | null;
      parecidas: MarcaParecidaApi[]; existente_inactiva: { id: string; nombre: string } | null }
  | { campo: "gml"; reconocido: { genero_id: string | null; mundo_id: string | null; linea_id: string | null };
      sugerencias: { genero_mundo_linea_id: string; equivalencia_id: string | null; ruta: string; similitud: number }[] }
  | { campo: "llegada"; sugerencia: Mes | null }
  | { campo: "entregas"; unidades: number | null; texto: { llegada: string; entregas: string }; sugerencia: { periodo: Mes; unidades: number | null }[] }
  | { campo: "viaje"; parecidos: { id: string; codigo: string; nombre: string; estado: string }[];
      crear: { codigo: string | null; fecha_inicio: string | null } }
  | { campo: "embarque"; mes: Mes | null;       // el mes de las filas: es parte de la clave del grupo (B1)
      // Pares (embarque, paquete abierto o ninguno) cuyo mes de destino (`mesDeDestino`) es el de las filas (I8).
      candidatos: { id: string; codigo: string; nombre: string; mes_destino: Mes; viaje: { id: string; codigo: string } | null;
                    paquete: { id: string; codigo: string } | null }[];
      crear: { codigo: string | null; fecha_ingreso_cd: string | null; viaje_id: string | null } }
);

export type CorreccionAplicadaApi = { clave: string; campo: CampoCorregible; antes: string; despues: string; filas: number };
export type CorreccionDescartadaApi = { clave: string; campo: CampoCorregible; detalle: string };
/** Lo que el servidor reescribió, para armar el archivo corregido (I7). Solo celdas que cambiaron. `campo` es la clave de CAMPOS_COMPRAS:
 *  marca, agrupacion_marca, genero, mundo, linea, equivalencia, llegada, entregas, viaje, embarque, paquete o proveedor (08k). */
export type CeldaCorregidaApi = { fila: number; campo: CampoArchivoCompra; valor: string };

// ReporteImportacionComprasApi suma:
por_corregir: PorCorregirApi[];
correcciones: { aplicadas: CorreccionAplicadaApi[]; descartadas: CorreccionDescartadaApi[] };
celdas_corregidas: CeldaCorregidaApi[];   // vacío sin correcciones ni resoluciones de proveedor
// resumen suma: fechas_leidas_como_mes: number (§3.1)
// FilaOmitidaCompra suma:
tambien?: CampoCorregible[];          // otros campos corregibles que también fallan en esa fila (§3.7)
// LineaImportacionApi suma:
corregida?: CampoCorregible[];        // la línea entra gracias a estas correcciones
// MotivoOmisionCompra suma "correccion_invalida"; AvisoImportacionCompra suma "fecha_leida_como_mes", "llegada_antes_de_compra" y "agrupacion_ignorada".
```

**Qué trae cada grupo para resolverse en la pantalla** (lo calcula el servidor una vez por grupo, no por fila):

| Campo | Ayudas | De dónde |
|---|---|---|
| `marca` | Hasta 5 `parecidas` (activas primero; una desactivada aparece marcada, porque es la señal más fuerte de duplicado); `existente_inactiva` si el texto es una marca desactivada; `agrupacion_del_archivo` si un archivo viejo trae `AGRUPACION_MARCA` (prellena la agrupación de la marca nueva); `tipo_linea` para avisar que una marca nueva no sirve en `UNA_MARCA`. Cada parecida trae `admite_lote` y `cuenta_como`, calculados en el servidor para todos los roles (I5) | `buscarMarcasParecidas` (§5, R12) |
| `gml` | Lo que sí se reconoció (prellena la cascada) y hasta 3 nodos sugeridos (*desvío aceptado en QA*: el tope de 3 es el de M5, `crearSugeridor`, y el respaldo `nodosParecidos` usa el mismo, `MAX_SUGERENCIAS_GML`) | El núcleo de puntuación de `src/lib/ventas/sugerir-mapeo.ts` (`similitud`, `crearSugeridor`). Si su tipo de estado no calza con el de compras, se extrae la puntuación a una función común sin cambiar lo que devuelve M5 (sus pruebas quedan intactas) |
| `llegada` | `sugerencia`: lo que `leerMesTolerante` alcanzó a entender, si algo (nunca se aplica sola) | §3.1 |
| `entregas` | Los textos originales de LLEGADA y ENTREGAS, las UNIDADES de la fila y una propuesta: los meses que se pudieron leer, con las unidades que se pudieron leer o vacías | §3.1 |
| `viaje` | Códigos parecidos (`similitud` sobre el código, hasta 5, sin cancelados) y la propuesta de alta: el código del archivo si cumple `^[A-Z0-9-]{1,30}$` (si no, vacío y se numera solo) y la fecha de inicio (el primer día del mes del código si tiene forma `aamm##`; si no, la menor `FECHA_COMPRA` de esas filas) | `agrupadores` del estado |
| `embarque` | Hasta 5 candidatos **del mismo mes de destino** que las filas (los que harían entrar las filas): pares (embarque, paquete abierto o ninguno) según `mesDeDestino`, de modo que un paquete con ingreso propio en ese mes también cuenta (I8) y la propuesta de alta: código del archivo si es válido, Ingreso CD el día 15 del mes de las filas (si comparten uno) y el viaje de las filas (si comparten uno) | Igual |

**Agrupación de los grupos:** uno por (campo, clave normalizada) para los lotes y uno por fila para lo que va por fila. Un grupo de lote solo junta filas que fallan por ese campo. El embarque agrupa por (código, mes de la fila), igual que su corrección (`donde: { valor, mes }`): «EMB-PRUEBA» con filas de noviembre y de diciembre son dos grupos y dos correcciones, porque no los resuelve el mismo embarque. Un grupo de embarque junta `embarque_desconocido`, `embarque_no_editable` y `llegada_distinta_del_embarque`; `entregas_con_embarque` va al editor de entregas, por fila (B1 c).

### 3.6 `AGRUPACION_MARCA`: fuera de la plantilla, aceptada en archivos viejos (decisión 542)

- **La plantilla ya no la trae** (§4.7). `CAMPOS_COMPRAS` conserva el campo `agrupacion_marca` con sus alias, así que un archivo viejo la mapea solo.
- **Las dos llenas ya no es un error:** **manda `MARCA`**. Si la agrupación del archivo es la de la marca, no pasa nada. Si es otra, la fila entra con la agrupación de la marca y el aviso `agrupacion_ignorada` («La fila dice MID VALUE, pero BRISSA es VALOR: se usa la de la marca.»). `marca_y_agrupacion` queda en el tipo por compatibilidad de reportes viejos y **ya no se emite** (R7).
- **En `UNA_MARCA` también manda `MARCA`** (M1): la rama del lote (`importar.ts:1055`) deja de dar `marca_y_agrupacion` con las dos columnas llenas y sigue la misma regla, con el mismo aviso. Un `UNA_MARCA` con solo `AGRUPACION_MARCA` sigue dando `sin_marca_ni_agrupacion`, como hoy.
- **Solo `AGRUPACION_MARCA`, sin `MARCA`** (línea «por agrupación, sin marca»): sigue como hoy, en archivos que la traen. La plantilla nueva no la ofrece y el corrector tampoco (§7). Sigue disponible en «Nueva compra».
- **Una marca desconocida con `AGRUPACION_MARCA` en la fila:** esa agrupación prellena el alta de la marca nueva (`agrupacion_del_archivo`).

### 3.7 Varios problemas en una fila

`procesarFila` sigue devolviendo la primera falla (`motivo` de la omitida). Además, una función pura `diagnosticarCorregibles(fila, estado, agrupadores)` revisa **cada familia corregible por separado**: marca, GML, llegada o entregas, viaje y embarque. Lo que encuentre, además del motivo principal, va en `tambien` y abre sus grupos en `por_corregir`. Así la persona corrige la marca y las entregas de una fila en una sola pasada, sin esperar a que la segunda aparezca después de corregir la primera. El mismo diagnóstico decide a qué filas se aplica una corrección por valor (§3.4).

- **Ve los agrupadores** (I1). Recibe un `CatalogoAgrupadoresCompra` que el servicio carga una sola vez cuando alguna fila trae VIAJE, EMBARQUE o PAQUETE. Hoy ni el estado de compras trae agrupadores ni el gancho evalúa las filas ya omitidas: sin esto, un embarque inexistente en una fila omitida por la marca solo aparecería después de corregir la marca.
- **No reimplementa reglas.** Reutiliza los pasos de `procesarFila` (marca, GML con `resolverGml`, lectura de entregas) y de `evaluarAgrupadoresDeFilaCompra`, extraídos a funciones que llaman los dos. Una sola regla por campo.
- `llegada_distinta_del_embarque` solo se puede diagnosticar con entregas válidas: si las entregas también fallan, aparece después de corregirlas.

La prueba R11 asegura que el diagnóstico nunca contradice a `procesarFila`: si `procesarFila` falla por un campo, el diagnóstico lo encuentra; una fila sin fallas no tiene diagnóstico; y **no hay falsos positivos**: cada campo de `tambien` sigue fallando aunque se neutralicen los demás campos corregibles de la fila.

### 3.8 Motivos que se corrigen en pantalla y con qué control

| Control | Motivos | Lote o fila |
|---|---|---|
| **Marca** | `marca_desconocida`, `marca_inactiva`, `sin_marca_ni_agrupacion`, `agrupacion_desconocida` (archivo viejo sin marca) | Lote por el texto de `MARCA`; por fila si `MARCA` viene vacía, con el atajo de toda la compra (§4.3). `agrupacion_desconocida` sin marca: por fila, y la línea pasa a ser con marca (§3.4) |
| **Género, mundo y línea** | `gml_requerido`, `genero_vacio`, `genero_desconocido`, `genero_inactivo`, `mundo_vacio`, `mundo_desconocido`, `mundo_inactivo`, `linea_vacia`, `linea_desconocida`, `linea_inactiva`, `gml_inexistente`, `gml_inactivo`, `equivalencia_desconocida`, `equivalencia_requiere_gmle`, `equivalencia_de_otro_nodo` | Lote por la combinación de textos; por fila si las tres vienen vacías |
| **Llegada** | `llegada_invalida` con texto en `LLEGADA` y `ENTREGAS` vacía | Lote por el texto de `LLEGADA` |
| **Entregas** | `entregas_invalidas`; `llegada_invalida` (también con `LLEGADA` vacía); `entregas_con_embarque` (solo aquí, B1 c) | Por fila |
| **Viaje** | `viaje_desconocido`, `viaje_cancelado` | Lote por código |
| **Embarque** | `embarque_desconocido`, `embarque_no_editable`, `llegada_distinta_del_embarque` | Lote por (código, mes), solo las filas que fallan por el embarque |
| **Proveedor** | `proveedor_no_registrado`, `proveedor_sin_contacto`, `resolucion_invalida` | El bloque de la 08k, sin cambios |
| **Corrección que dejó de valer** | `correccion_invalida` | El control del campo que la tenía |

**Los demás motivos** (referencia, fecha de compra, unidades, costo, tallas, moneda, destino, alcance, cabecera, compra con OC o en aprobación, línea cambiada, paquete…) siguen como hoy: se corrigen en el archivo, y la fila lo dice («Corrígelo en el archivo»). Son errores de dato del comprador, no de catálogo; un selector no los arregla mejor que Excel (§7).

### 3.9 Errores y mensajes nuevos

| Dónde | Código | HTTP | Mensaje |
|---|---|---|---|
| Alta rápida | `marca_existente` | 409 | «BRISSA ya existe (VALOR): se usará esa.» · desactivada: «BRISOL existe pero está desactivada. Elige otra marca o pide a un planner que la reactive.» |
| Alta rápida | `codigo_en_uso` | 409 | «El código CORAL ya es de la marca CORAL MODA. Si es la misma, elígela; si es otra marca, cambia el nombre o pide a un planner que la cree en Maestros con otro código.» |
| Alta rápida | `marca_generica` | 409 | «"VARIOS" no es una marca: elige la marca real. Si de verdad hace falta, la crea un planner en Maestros.» |
| Alta rápida | `marca_parecida` | 409 | «Hay marcas parecidas. ¿Es alguna de estas?» |
| Alta rápida | `agrupacion_inactiva` | 409 | El de `motivoRechazoAgrupacionDestino` |
| Alta rápida | `marca_cambio` | 409 | «Otra persona estaba creando marcas. Vuelve a intentarlo.» |
| Alta rápida | `demasiadas_solicitudes` | 429 | El de SEG 1, con `Retry-After` |
| Importador | — | 400 | «Hay dos correcciones de marca para "BRISA": deja una sola.» · «Son demasiadas correcciones: corrige el archivo y vuelve a subirlo.» |
| Omisión | `correccion_invalida` | — | «La marca elegida para "BRISA" (BRISSA) se desactivó: vuelve a elegirla.» · «El embarque elegido para "EMB-PRUEBA" se canceló: elige otro.» · «La corrección de la fila 12 no coincide con su referencia y su línea: vuelve a corregirla.» · «El paquete elegido para "EMB-261201" se cerró: elige otro.» |
| Aviso | `fecha_leida_como_mes` | — | «"15/12/2026" se leyó como 2026-12.» (en pantalla, resumido: «38 fechas se leyeron como su mes») |
| Aviso | `llegada_antes_de_compra` | — | «La llegada (2026-01) es anterior al mes de la compra (2026-12): revisa la fecha.» |
| Aviso | `agrupacion_ignorada` | — | «La fila dice MID VALUE, pero BRISSA es VALOR: se usa la de la marca.» |

Todos van en `ETIQUETA_MOTIVO_OMISION_COMPRA` y en las etiquetas de avisos (el `Record` obliga a cubrirlos).

### 3.10 Guardas, permisos, cachés y frontera

- **`POST /api/compras/importar`:** sin cambios de guard (`requireUser` y `puedeImportar`; la carga inicial, solo admin con motivo). Las correcciones no dan ningún permiso nuevo: solo eligen entre lo que ya existe.
- **Crear marca:** los cuatro roles (§3.3). **Crear viaje y embarque:** los cuatro roles, por sus rutas de siempre; el responsable del viaje tiene que ser comprador, admin o gerente activo (`409 responsable_no_asignable` si un planner se pone a sí mismo, como hoy).
- **Caché de la pestaña (UX 6):** el alta rápida cae en el prefijo `/api/marcas` de `INVALIDACIONES` (vence `marcas` y `agrupaciones_marca`). `/api/compras/importar` sigue en `RUTAS_SIN_CATALOGO`: no crea marcas. `tests/ux6.cache-catalogos.test.ts` no cambia de lista.
- **Caché en proceso (REND 1):** la ruta nueva va envuelta en `conEpocaMaestros` (P3a la exige por estar bajo `marcas/**`).
- **`FRONTERA_CONTACTO` (08k):** no cambia. No hay rutas nuevas en `src/app/api/compras/**`, y el importador ya está «dentro».
- **`tests/api.guards.*`:** suma `POST /api/marcas/alta-rapida` con `requireUser`. Las demás no cambian.
- **«Cuenta como» y «admite lote» para el comprador** (I5; valor por defecto vetable, §9 p). Las `parecidas` de `por_corregir` y de `409 marca_parecida` traen `cuenta_como` y `admite_lote` para los cuatro roles, calculados en el servidor. Es una excepción acotada a la política de `GET /api/marcas`, que le oculta los conjuntos al comprador, y tiene precedente: el aviso `miembro_resuelto` del importador ya se lo dice. `seguridad` la revisa y la da por buena de forma explícita en la T5.
- **Datos de los formularios de viaje y embarque** (I8). El corrector los carga al abrirse, una sola vez por vista previa, desde `GET /api/compras/agrupadores/opciones` (`requireUser`, los cuatro roles; es el que usa la 08m para buscar embarques). No es una ruta nueva. `codigosExistentes` sale de los embarques que devuelve; si `ModalEmbarque` o `ModalViaje` necesitan algo que no trae (`origenes`, los códigos de embarques cancelados para proponer el siguiente), `backend` lo suma de forma aditiva.
- **SEG 1** (M2). El grupo `alta_rapida` obliga a actualizar `tests/seg1.limites.test.ts`: `LIMITES` (que va con `toEqual` exacto), `TABLA` y la lista de rutas que usan `frenoDeFrecuencia`. El alta de proveedor de la 08k sigue sin freno: no se toca aquí (§7).

## 4. Pantallas

### 4.1 «¿Cómo lleno el archivo?» (la respuesta a «como tengo que poner los datos?»)

Un solo texto, en `src/components/compras/guia-importar.ts` (puro), que usan **la hoja INSTRUCCIONES de la plantilla** (sección «CÓMO LLENAR EL ARCHIVO», arriba de la tabla de columnas) y **la pantalla del importador** (plegable «¿Cómo lleno el archivo?» bajo el título, con el patrón de explicación plegable de UX 7). Una prueba (R16) comprueba que los dos dicen lo mismo. El `documentador` lo copia al CHANGELOG para el aviso al equipo.

> **Cómo llenar el archivo de compras**
>
> 1. **Una fila es una línea de compra**: un producto con sus unidades. **PROVEEDOR + REFERENCIA** forman la compra: todas las filas con el mismo par son la misma compra y comparten FECHA_COMPRA, MONEDA y OC. **LINEA_ORDINAL** numera sus líneas (1, 2, 3…). No cambies esos tres datos al volver a importar: así el sistema reconoce lo que ya entró.
> 2. **PROVEEDOR**: el nombre como está en la hoja PROVEEDORES, de uno con CONTACTO PARA COMPRAS = Sí. Si no está o le falta el contacto, al previsualizar eliges el correcto, lo creas o completas su contacto.
> 3. **FECHA_COMPRA**: la fecha de la compra, `aaaa-mm-dd` (o una celda con formato de fecha).
> 4. **TIPO**: vacío o `ESPECIFICA` para un producto con su género, mundo y línea; `UNA_MARCA` para un lote al barrer de una marca.
> 5. **GENERO, MUNDO y LINEA** (y **EQUIVALENCIA** solo si la hoja GML lo pide): cópialos de la hoja GML. Si alguno no calza, al previsualizar lo eliges con tres listas.
> 6. **MARCA**: solo la marca, como en la hoja MARCAS (nombre o código). **La agrupación sale de la marca: no la escribas.** Si la marca no existe, al previsualizar eliges una parecida o la creas ahí mismo con su agrupación.
> 7. **UNIDADES**: un entero mayor que cero, sin separador de miles (`1500`, no `1,500`).
> 8. **Cuándo llega.** Usa **una** de las dos columnas:
>    - **LLEGADA**, si llega todo junto: el mes, `2026-12`. También sirve una fecha (`2026-12-15` o `15/12/2026`): se toma su mes.
>    - **ENTREGAS**, si llega en partes: `mes:unidades` separados por punto y coma, `2026-11:300;2026-12:200`. Las partes suman UNIDADES. Una sola fecha sin unidades (`2026-12-01`) se lee como «todo en ese mes».
>    - Escribe el mes con números (`2026-12`), no con letras: Excel puede cambiar «ene-27» por otra fecha. En la plantilla, LLEGADA y ENTREGAS ya vienen en formato Texto para que Excel no toque lo que escribes. Si usas otro archivo y Excel cambia `2026-12` por la fecha 1-dic-2026, se acepta igual.
> 9. **COSTO_UNITARIO**: con punto o coma decimal (`38` o `38,50`), en la MONEDA de la compra (`PEN` o `USD`; vacío = `PEN`).
> 10. **TALLAS**: `centrales`, `extremas` o `ambas` (vacío = ambas). **DESTINO**: `CD` (o vacío), `DIRECTO` o el código de una tienda (hoja DESTINOS).
> 11. **VIAJE, EMBARQUE y PAQUETE**: los códigos de las hojas VIAJES, EMBARQUES y PAQUETES. Con EMBARQUE, la línea lleva una sola entrega y su mes es el de ingreso al stock del embarque. Si el código no existe, al previsualizar eliges uno, lo creas ahí mismo o importas sin él. Si cambias el embarque, el PAQUETE se vacía, salvo que elijas un paquete del embarque nuevo.
> 12. **OC**: el número de la orden de compra, igual en todas las filas de la compra. Vacía no borra la OC que ya tiene.
> 13. **Si algo sale mal**, no vuelvas a Excel: en «Filas con errores» cada fila trae cómo corregirla. Si el mismo error se repite en varias filas (la misma marca, el mismo género, mundo y línea, el mismo código), se corrige una vez para todas las que fallan. Al final puedes descargar el archivo ya corregido.

### 4.2 La vista previa: «Por corregir» y «Filas con errores»

Orden de la vista previa (`importar-compras.tsx`):

1. Resumen, como hoy, con una línea nueva: «12 filas con errores: **10 se corrigen aquí** (en 4 correcciones) y 2 hay que corregirlas en el archivo.» Con más de 2 000 filas, además, [Revisar de nuevo (n)] cuando hay correcciones pendientes (§4.5).
2. «Proveedores por resolver» de la 08k, sin cambios.
3. **«Por corregir»** (nuevo, `por-corregir-importacion.tsx`): una tarjeta por cada grupo de `por_corregir` con **dos o más filas**, primero los de más filas. Es la corrección en lote.
   - Título con el problema y el alcance: «La marca "BRISA" no existe · 30 filas», «"URBNO" no es un mundo (HOMBRE · URBNO · DENIM) · 8 filas», «El embarque "EMB-PRUEBA" no existe · 12 filas de 2026-12».
   - Botón con el control del campo (§4.3): [Elegir marca], [Elegir género, mundo y línea], [Poner el mes], [Elegir embarque]…
   - Ya corregida: «Se usará BRISSA (VALOR) · 30 filas» con [Cambiar] y [Quitar corrección].
   - Tono `aviso` (todavía no se perdió nada), como el bloque de la 08k.
4. **«Filas con errores»** (la tabla de hoy) con una columna nueva, **«Corregir»**:
   - Por cada familia corregible de la fila (su motivo y lo que diga `tambien`), un botón con el control: [Elegir marca], [Editar entregas]… Hasta cuatro, apilados.
   - Si la fila es de un lote, el botón abre el control del lote y debajo dice «Se corrige junto con 29 filas más».
   - Con una corrección hecha, la celda dice «Corregida: BRISSA» y el botón pasa a [Cambiar].
   - Sin nada corregible aquí: «Corrígelo en el archivo», en texto suave.
   - Chip de filtro nuevo, además de los de motivo: «Se corrigen aquí (10)».
   - `TablaErrores` gana dos props opcionales, `columnaAccion` (título y render) y `filtroExtra` (un chip más), apagadas por defecto: los demás importadores no cambian.
5. Lo demás del reporte (compras, líneas, avisos, OC, agrupadores), como hoy. La tabla de líneas marca «corregida» en las que entran gracias a una corrección. Los avisos `fecha_leida_como_mes` van en una sola línea plegable (§3.1).

**«Aplicar»** sigue habilitado aunque queden filas por corregir: esas filas no entran, como cualquier omisión. El botón dice cuántas quedan fuera en total («Aplicar · 2 filas quedan fuera»), sumando las de proveedores (08k) y las demás.

### 4.3 Un control por campo

Todos se abren en un `Modal` (pantalla completa en el celular, `pantallaCompleta` y `enPortal` de la 08k, porque varios montan formularios propios). Arriba dicen a qué filas aplican («Fila 1 · Textiles del Sur · PO-5001 · línea 1», o «30 filas con la marca "BRISA"») y lo que trae el archivo. Al confirmar, guardan la corrección en memoria, cierran y la vista previa se rehace sola (§4.5).

**Marca** (`corrector-marca.tsx`):

- **«¿Es alguna de estas?»**: las `parecidas` como opciones, con su agrupación, «cuenta como ALFA» si es de un conjunto y «no admite UNA_MARCA» si la fila es un lote y la marca no sirve. Esos dos datos vienen del servidor para los cuatro roles (§3.10). Una desactivada aparece marcada y no se puede elegir («desactivada: pide a un planner que la reactive»). Una con `motivo: "mismo_codigo"` dice «mismo código, otro nombre».
- **«Buscar otra marca…»**: buscador sobre las marcas activas, con su agrupación al lado. Sale de la caché de catálogos de la pestaña (UX 6), sin otra petición. Para admin, planner y gerente, en filas `UNA_MARCA` las marcas que no admiten lote aparecen con «no admite UNA_MARCA». **El comprador no tiene ese dato en su caché** (`sinConfiguracionDePlanificacion`): si elige en el buscador una marca que no admite lote para una fila `UNA_MARCA`, lo descubre en la vista previa siguiente (`modalidad_no_barrer`), que se rehace sola. Se acepta así (I5): las parecidas, que son el camino principal, sí lo dicen.
- **«Crear "BRISA"»**: el alta corta (`dialogo-alta-marca.tsx`):
  - el nombre, prellenado con el del archivo y editable (para corregir el tipeo);
  - la **agrupación de marca, obligatoria**, como opciones (radio): una por cada agrupación de marca activa, construidas desde los datos y nunca fijas en el código (M8; hoy son cinco: PREMIUM, RECONOCIDO, VALOR, MID VALUE y ULTRA LOW). Sin opción elegida de antemano, salvo que el archivo viejo traiga `AGRUPACION_MARCA` en esas filas;
  - ayuda: «La agrupación decide en qué nivel de precio cuenta la marca en el flujo. Un planner la puede cambiar después en Maestros.»;
  - si alguna de las filas es `UNA_MARCA`, el aviso: «Una marca nueva no tiene reparto aprobado: sus filas UNA_MARCA no entrarán hasta que un planner lo apruebe en Marcas al barrer. Las filas ESPECIFICA entran igual.»;
  - **[Crear marca]** manda `POST /api/marcas/alta-rapida`. Con `409 marca_existente` activa, la usa y lo dice. Con `409 marca_parecida`, muestra la lista dentro del mismo diálogo: elegir una, o [No, es una marca nueva], que reenvía con `confirmar_parecida`. Con `409 codigo_en_uso` o `409 marca_generica`, lo explica y conserva lo escrito.
  - **Si la marca se crea con el mismo texto que trae el archivo, no se guarda ninguna corrección** (M7): «BRISA → BRISA» sería ruido en el reporte. La vista previa se rehace y las filas entran solas, porque la marca ya existe.
- **Atajo «Usar también en las filas sin marca de esta compra»** (M3; valor por defecto vetable, §9 o). Al corregir una fila con `MARCA` vacía, el control ofrece aplicar la misma marca a las demás filas de la misma compra (mismo PROVEEDOR y REFERENCIA) que tienen `MARCA` vacía y fallan por la marca: «Usar BRISSA también en las otras 6 filas sin marca de PO-5005». La pantalla genera una corrección por fila para cada una: el contrato no cambia y cuentan en el tope de 2 000.
- Lo elegido o creado queda como corrección `marca` del grupo (o de la fila).

**Género, mundo y línea** (`corrector-gml.tsx`):

- Los tres selectores en cascada del formulario de línea de «Nueva compra» (08g), extraídos a un componente común `SelectorGml` sin cambiar su comportamiento en «Nueva compra». Género → Mundo → Línea (solo los nodos vigentes de ese género y mundo) → Equivalencia, solo si el nodo se planifica por equivalencia.
- Se abren con lo que el archivo sí trajo bien (`reconocido`). Por ejemplo, con «HOMBRE · URBNO · DENIM», el género ya viene en HOMBRE.
- Arriba, las `sugerencias` como accesos rápidos: «HOMBRE · URBANO · DENIM (0,92)». Un toque las pone en los selectores.
- Junto a cada selector, el texto que traía el archivo («el archivo dice "URBNO"»).
- No se crean géneros, mundos, líneas ni equivalencias (decisión del 2026-10-02). Si falta uno, la ayuda lo dice: «Si la línea no existe, pídele a un planner que la cree en Maestros › Árbol.»

**Llegada, por valor** (`corrector-llegada.tsx`): un campo de mes (`input type="month"`), prellenado con la `sugerencia` si la hay: «Usar 2026-12 para las 8 filas con LLEGADA "diciembre"».

**Entregas, por fila** (`editor-entregas.tsx`):

- Una tabla de mes y unidades, con [+ Agregar mes] y [Quitar] por fila, hasta 24.
- Debajo, la suma en vivo: «Suman 300 de 500 unidades», en rojo mientras no cuadre.
- Atajos: [Todo en un mes] (un mes con todas las unidades) y [Repartir en partes iguales] (entre los meses escritos; el resto, al primero).
- Se abre con la `sugerencia` del servidor (en la captura de Javier: 2026-12 con 500).
- [Usar estas entregas] queda con `aria-disabled` mientras la suma no cuadre o falte un mes, y lleva el foco al primer problema (patrón de UX 10).
- Con embarque en la fila (`entregas_con_embarque`, que solo se corrige aquí, B1 c), el editor admite un solo mes y lo dice: «Con embarque, la línea lleva una sola entrega. Si de verdad llega en partes, quita el embarque o parte la línea en el archivo.»

**Viaje** (`corrector-viaje.tsx`):

- Los `parecidos` como opciones y un selector de los demás viajes no cancelados (los cerrados se aceptan con su aviso, decisión 95). Los viajes y los responsables salen de `GET /api/compras/agrupadores/opciones`, cargado al abrir el corrector (§3.10).
- **[Nuevo viaje]** abre `ModalViaje` con los datos prellenados: el código del archivo si es válido, el nombre igual al código, la fecha de inicio de `crear.fecha_inicio`, quien importa como responsable si es asignable y la nota «Creado al importar <archivo>». `ModalViaje` gana una prop `inicial` (opcional) para el prellenado. Todo es editable y guarda con su `POST` de siempre.
- **[Importar sin viaje]**: corrección con `viaje_id: null`.

**Embarque** (`corrector-embarque.tsx`):

- Arriba, el alcance con el mes: «El embarque "EMB-261201" es de 2026-12 · 2 filas de 2026-11». La corrección toca solo esas filas; las de diciembre con el mismo código no cambian (B1).
- Los `candidatos` del mes de las filas, cada uno como embarque o como embarque y paquete («EMB-261201 · paquete PQ-2701, ingreso 2027-01»), y un selector de los demás embarques asignables, con su mes de destino. Los datos del selector y del formulario salen de `GET /api/compras/agrupadores/opciones`, cargado al abrir (§3.10).
- Si las filas traían PAQUETE y se elige otro embarque sin paquete, el control lo dice: «El PAQUETE del archivo se vacía: era de otro embarque.» (B1 d).
- **[Nuevo embarque]** abre `ModalEmbarque` con: el código del archivo si es válido, el nombre igual al código, el Ingreso CD el día 15 del mes de las filas, el viaje de las filas, tipo importación y la nota. `ModalEmbarque` gana la misma prop `inicial` y una prop `mesRequerido`. Con ella, el modal avisa si las fechas dejan el ingreso al stock fuera de ese mes: «Las 12 filas llegan en 2026-12: el ingreso al stock tiene que caer en ese mes o no entrarán.» Avisa, no impide: el embarque puede ser de verdad de otro mes.
- **[Importar sin embarque]**: corrección con `embarque_id: null` (también vacía `PAQUETE`). Solo afecta a las filas de ese grupo.
- Con `llegada_distinta_del_embarque`, el control ofrece además «o cambia el mes de las filas» y abre el editor de entregas de cada una.

### 4.4 Corrección en lote

- **Una corrección por valor vale para todas las filas con ese texto que fallan por ese campo** (§3.4), también las que no se ven en pantalla por el filtro. Las filas con el mismo texto que entran bien no se tocan. La tarjeta y el control dicen cuántas son.
- **Marca vacía en una compra:** el atajo de §4.3 genera las correcciones por fila de toda la compra de una vez.
- **«Solo esta fila»**: en la tabla, el control de una fila de lote ofrece «Corregir solo esta fila», que crea una corrección por fila. Esa manda sobre la del lote. Sirve cuando un mismo texto mal escrito quería decir dos cosas.
- **Quitar una corrección** devuelve las filas a lo que dice el archivo.
- La cuenta de «Por corregir» baja con cada corrección. Cuando no queda nada: «No queda nada por corregir aquí.»

### 4.5 Volver a previsualizar, firma, foco, salida y archivo corregido

- **Estado en memoria.** `use-importar-compras.ts` guarda una sola lista de correcciones que también incluye las de proveedor (`ResolucionImportacion` se generaliza a una unión con `campo: "proveedor" | CampoCorregible`). Al enviar, las de proveedor van en `resoluciones_proveedor` (sin cambiar la 08k) y las demás en `correcciones`. **La firma de la vista previa incluye todas** (`firmaCorrecciones`, ordenada y canónica): cambiar una obliga a previsualizar de nuevo antes de aplicar.
- **Re-previsualización automática con espera, hasta 2 000 filas** (I9). Cada corrección pide una vista previa nueva, pero con 800 ms de espera: si llegan varias seguidas, va una sola petición. Si llega otra corrección mientras una vista previa está en vuelo, solo se pinta la respuesta de la más reciente (las anteriores se descartan al llegar). Así una sesión de correcciones queda muy por debajo del tope de 120 vistas previas cada 10 minutos. Si igual llega el `429`, el mensaje de SEG 1 se muestra en el recuadro de error del importador, con su espera.
- **Con más de 2 000 filas** (`UMBRAL_PREVIA_AUTOMATICA` en `vista-importar.ts`), la vista previa no se rehace sola (I9). Cada corrección queda «pendiente de revisar», la vista previa vigente se marca como desactualizada y aparece [Revisar de nuevo (n)], que manda una sola vista previa con todas. «Aplicar» exige una vista previa vigente (la firma ya lo obliga). Motivo: cada vista previa reenvía todas las filas y repite el gancho de agrupadores y el exceso del flujo; con datos móviles, veinte correcciones sobre 10 000 filas son decenas de MB. **`backend` mide en la T2** el tamaño del cuerpo con 10 000 filas y 2 000 correcciones contra `MAX_BYTES_CUERPO` (6 MB) y lo anota en la ficha; si no cabe, `MAX_CORRECCIONES` baja hasta que quepa.
  - **Medición de la T2 (`backend`, 2026-12-18): `MAX_CORRECCIONES` se queda en 2 000.** Cuerpo de «Aplicar» serializado como lo manda la pantalla (`JSON.stringify`, bytes UTF-8), con 50 resoluciones de proveedor:

    | Caso | Tamaño | Del tope (6 MB) |
    |---|---|---|
    | 10 000 filas «livianas» (sin ENTREGAS, NOTA ni columnas de agrupador), sin correcciones | 4,32 MB | 72 % |
    | Las mismas + 2 000 correcciones mixtas (las seis clases por igual) | 4,59 MB | 77 % |
    | 10 000 filas «pesadas» (todas las columnas llenas, proveedor de 38 letras, ENTREGAS con tres meses, NOTA, VIAJE, EMBARQUE y PAQUETE), sin correcciones | 5,37 MB | 90 % |
    | Las mismas + 2 000 correcciones mixtas | 5,64 MB | 94 % |
    | Las mismas + 2 000 correcciones de GML con los cuatro textos de 120 letras (caso artificial) | 6,67 MB | 111 % |

    Una corrección mixta pesa unos 141 bytes (2 000 suman 0,27 MB); la peor posible, 681 bytes (1,3 MB). **Lo que acerca el cuerpo al tope son las filas, no las correcciones:** 10 000 filas pesadas ya ocupan el 90 % sin ninguna corrección, y bajar `MAX_CORRECCIONES` a 1 000 tampoco haría caber el caso artificial (6,02 MB). Con nombres de catálogo reales (menos de 30 letras) las 2 000 correcciones caben en todos los casos medidos. Si un archivo extremo pasa el tope, la ruta responde `413` con el mensaje de siempre («La petición es demasiado grande (el máximo es 6 MB). Divide el archivo en partes más pequeñas.») y no se escribe nada. Script de la medición: no queda en el repo (datos sintéticos, se rehace en un minuto).
- **Foco.** Tras cada corrección, el foco sigue el patrón de la 08k (`accionFocoImportador`, generalizado de proveedores a grupos): mientras recalcula, al contenedor estable de la vista previa; al volver, a la siguiente tarjeta de «Por corregir» o a la siguiente fila con «Corregir» en la tabla (`siguientePorResolver` sobre las claves de grupo).
- **Aviso al salir.** Con correcciones hechas y sin aplicar, salir de la pantalla pregunta antes (`use-guardia-salida.ts`): «Tienes 4 correcciones sin aplicar. Si sales, se pierden.»
- **«Descargar archivo corregido»** (nuevo, en la vista previa y después de aplicar):
  - arma un `.xlsx` con las mismas columnas del archivo subido y **las celdas que el servidor dice que reescribió** (`celdas_corregidas` de la vista previa vigente, §3.5), no con una corrección calculada en el cliente (I7). Los proveedores resueltos van con el nombre elegido (también vienen ahí). Solo se ofrece con una vista previa vigente;
  - si una celda reescrita no tiene columna en el archivo (unas entregas en varias partes en un archivo sin ENTREGAS, un PAQUETE elegido, la MARCA de una línea vieja por agrupación), se agrega la columna con el encabezado de la plantilla;
  - suma una columna final `CORRECCIONES` que dice qué cambió en cada fila («MARCA: BRISA → BRISSA; ENTREGAS: 2026-12-01 → 2026-12:500»). El importador la ignora: no está en `CAMPOS_COMPRAS`;
  - los textos que vienen de la base van con `celdaSegura` (B4), salvo los códigos de VIAJE, EMBARQUE y PAQUETE que cumplen `^[A-Z0-9-]{1,30}$`, que van tal cual (QA H6: un código que empieza por `-` no es fórmula y, con el apóstrofo, no se reconocería al reimportar, R9);
  - nombre `<archivo>-corregido.xlsx`, con SheetJS cargado bajo demanda como la plantilla.

  Sirve para guardar el trabajo y para que la próxima importación del mismo archivo no repita los errores.
- **Después de aplicar:** el reporte final lista las correcciones aplicadas («Se aplicaron 4 correcciones: marca "BRISA" → BRISSA (30 filas); …»), compara lo aplicado con lo previsto (`compararAplicadoConPrevisto` de la 08k, ampliada a todos los motivos corregibles) y ofrece la descarga. Si quedaron compras sin aplicar por un corte, [Volver a previsualizar] conserva archivo, mapeo y correcciones.

### 4.6 Maestros › Marcas: lo creado al importar

- **Chip nuevo «Creadas al importar (N)»** en la lista de marcas: filtra `origen = 'importador_compras'` y ordena de la más nueva a la más vieja. Lo ven quienes ven Maestros › Marcas (admin, planner y gerente).
- **En el detalle o la fila de la marca:** «Creada al importar compras · C1 · 16-dic-26». Si `origen` es `maestros` o `carga_venta`: «Creada en Maestros» o «Creada al cargar la venta». Con `origen` nulo, nada.
- `MarcaFila` suma `origen`, `creada_por` (nombre) y `creada_at` (`created_at`). Para quien no edita maestros, `sinConfiguracionDePlanificacion` los deja en `null`: el comprador no necesita la autoría de las marcas.
- El planner corrige ahí la agrupación si el comprador eligió mal. Como la agrupación de una línea con marca se lee de la marca al calcular, **el arreglo vale también para las compras ya importadas**.

### 4.7 Plantilla Excel (`plantilla-compras.ts`)

- **Columnas:** fuera `AGRUPACION_MARCA` (de `COLUMNAS_PLANTILLA_BASE` y de la fila de ejemplo).
- **Hojas:** fuera la hoja `AGRUPACIONES`, que solo servía para esa columna. En `MARCAS`, la columna de la agrupación cambia de encabezado de `AGRUPACION_MARCA` a `AGRUPACIÓN DE LA MARCA (informativa)`, para que nadie la tome por una columna que hay que llenar.
- **`CAMPOS_COMPRAS`:** `marca` deja el hint «Marca o agrupación de marca, no las dos» y pasa a «La agrupación sale de la marca». `agrupacion_marca` se queda (archivos viejos) con el hint «Columna vieja: si viene, manda MARCA».
- **`INSTRUCCIONES`:** la sección «CÓMO LLENAR EL ARCHIVO» con el texto de §4.1, arriba de «CÓMO FUNCIONA», que se conserva. Los textos de `LLEGADA` y `ENTREGAS` en `DETALLE_COLUMNA` dicen lo de las fechas (§3.1). Los de `VIAJE` y `EMBARQUE` dejan de decir que el código tiene que existir: «Si no existe, al previsualizar lo eliges o lo creas».
- **Formato Texto en LLEGADA y ENTREGAS** (I4). En SheetJS, `z: "@"` solo afecta a las celdas que existen, y la hoja trae solo la cabecera y una fila de ejemplo. Por eso la hoja `COMPRAS` sale con **celdas vacías de texto creadas de antemano** (`t: "s"`, `v: ""`, `z: "@"`) en esas dos columnas, para unas 2 000 filas (`FILAS_TEXTO_PLANTILLA`). `hojaATabla` ya descarta las filas vacías, así que la lectura no cambia. **`frontend` lo comprueba en la T3 abriendo la plantilla en Excel real**: escribir `2026-12` y ver que queda como texto. Si no funciona, se saca la promesa de la plantilla y de la guía (§4.1, punto 8) y queda solo la lectura tolerante.
  - **Comprobación de la T3 (`frontend`, 2026-12-18):** en el entorno de construcción no hay Excel, así que se comprobó con SheetJS (`tests/compras.plantilla.test.ts`, R17): las celdas de LLEGADA y ENTREGAS de las filas 2 a 2 001 de COMPRAS salen con `t: "s"`, `v: ""` y `z: "@"`; escritas y releídas conservan `z: "@"`; la lectura del importador sigue viendo una sola fila (la de ejemplo); y un `2026-12` escrito en una de esas celdas se relee como el texto `2026-12`, no como una fecha. **La prueba en Excel real (abrir la plantilla, escribir `2026-12` en LLEGADA y ver que queda como texto) queda para el hito de Javier** (sección BH del checklist); si falla, se aplica lo de arriba.
- **La guía y la plantilla no recomiendan nombres de mes** (§3.1, I3): los ejemplos de LLEGADA y ENTREGAS van siempre con `2026-12`.

### 4.8 Celular (390 px)

- «Por corregir» va en tarjetas apiladas con su botón de 44 px.
- «Filas con errores» ya pasa a tarjetas en el celular (UX 6). Cada tarjeta suma sus botones de corrección al pie.
- Los correctores van a pantalla completa con la barra de botones fija abajo. El editor de entregas apila mes y unidades en dos columnas, con teclado numérico (`inputMode="numeric"`) en las unidades.
- `ModalViaje` y `ModalEmbarque` ya funcionan en el celular. Se abren encima del corrector, dentro de la app instalada, sin abrir otra pestaña.
- La descarga del archivo corregido funciona igual. En el iPhone el archivo va a «Archivos».

### 4.9 Qué ve cada rol

| Rol | Corrige marca, GML, llegada y entregas | Crea marca | Crea viaje o embarque | Chip «Creadas al importar» |
|---|---|---|---|---|
| Admin | Sí, en los dos modos (también en la carga inicial) | Sí | Sí | Sí |
| Planner | Sí (importador normal) | Sí | Sí (el responsable del viaje tiene que ser comprador, admin o gerente) | Sí |
| Gerente de compras | Sí (importador normal) | Sí | Sí | Sí |
| Comprador | Sí (importador normal) | Sí | Sí | No (no ve la configuración de marcas) |

Los cuatro roles ven en las marcas parecidas «cuenta como» y «no admite UNA_MARCA» (§3.10; valor por defecto vetable, §9 p). En el buscador de marcas, el comprador no (§4.3).

## 5. Reglas de negocio (cada una con su prueba en vitest)

### 5.0 Datos de prueba

| Dato | Dónde | Para qué |
|---|---|---|
| Marcas «BRISSA» (VALOR), «BRISA KIDS» (MID VALUE), «BRISOL» (desactivada) | Ayudante nuevo `sembrarMarcasParecidas()` en las pruebas nuevas, no en la siembra base (no cambian los conteos de las pruebas que existen) | Parecidas, `contiene`, desactivada |
| «ALFA» y su conjunto | Fixtures de compras que ya existen | Positivo y «cuenta como» |
| Marca «CORAL MODA» (VALOR) con código `CORAL`, distinto del que da su nombre | `sembrarMarcasParecidas()` | `mismo_codigo` y `codigo_en_uso` (I6) |
| Viaje «261201» y embarque «EMB-261201» con ingreso al stock en 2026-12; embarque «EMB-261101» con ingreso en 2026-11 | `tests/agrupadores.fake-db.ts` o el ayudante nuevo | Candidatos del mismo mes; lote que solo toca las filas que fallan (B1) |
| Paquete abierto «PQ-2701» de «EMB-261201», con ingreso propio en 2027-01 | Igual | Candidatos (embarque, paquete) y `paquete_id` (I8) |
| Proveedores «Proveedor Norte», «Feria Sur», «Taller Lima Centro» | Fixtures de la 08k, ya con contacto válido | Que la regla del contacto no interfiera |
| Archivo de ejemplo (`tests/fixtures/compras-08n.ts`) | Nuevo | Fila 1: «Proveedor Norte», PO-5001, MARCA «BRISA». Fila 2: «Feria Sur», PO-5002, ENTREGAS «2026-12-01», 500 u. Filas 3 a 32: «Proveedor Norte», PO-5003, líneas 1 a 30, MARCA «BRISA». Fila 33: MUNDO «URBNO». Fila 34: EMBARQUE «EMB-NUEVO», PAQUETE «PQ-X» (no existe), LLEGADA 2026-12. Fila 35: LLEGADA «diciembre». Fila 36: ENTREGAS «2026-11-15;2026-12-01». Fila 37: MARCA y AGRUPACION_MARCA distintas. Filas 38 a 47: «Taller Lima Centro», PO-5004, EMBARQUE «EMB-261201», LLEGADA 2026-12 (entran). Filas 48 y 49: «Taller Lima Centro», PO-5006, EMBARQUE «EMB-261201», LLEGADA 2026-11 (`llegada_distinta_del_embarque`). Fila 50: PO-5006, EMBARQUE «EMB-261201», LLEGADA 2027-01, sin PAQUETE (`llegada_distinta_del_embarque`). Filas 51 a 53: «Feria Sur», PO-5005, MARCA vacía. Fila 54: MARCA «BRISAA» y EMBARQUE «EMB-NADA» (dos problemas, uno de agrupador; otro texto de marca para no sumarse al lote de «BRISA»). Fila 55: FECHA_COMPRA 2026-12-10 y LLEGADA `2026-01-27`. |

Archivos de prueba previstos: `tests/compras.correcciones.test.ts` (puras: `leerMesTolerante`, `corregirFilas`, `diagnosticarCorregibles`, agrupación de `por_corregir`), `tests/compras.importar.correcciones.handlers.test.ts` (de punta a punta por `POST /api/compras/importar` con el fake DB), `tests/marcas.alta-rapida.handlers.test.ts`, `tests/marcas.parecidas.test.ts`, `tests/compras.plantilla.test.ts` (ampliada), `tests/compras.guia-importar.test.ts` y las de pantalla de §8.

### 5.1 Reglas

1. **R1 · Mes tolerante** (puras). `leerMesTolerante` devuelve el mes y `tolerado` para cada fila de la tabla de §3.1, y `null` para `12/26`, `11/12`, `2026`, `12`, `31/02/2026`, `abc` y vacío. `2026-12`, `2026-12-15` y `2026/12/15` no son `tolerado`; `15/12/2026`, `dic-26` y `46357` (con `admiteSerie`), sí. `46357` y `48000` sin `admiteSerie` (una parte de ENTREGAS) → `null`. Para las formas con día da lo mismo que `leerFecha` sobre los mismos casos (una sola regla de día primero).
2. **R2 · ENTREGAS tolerante** (puras y por la ruta). La fila 2 del archivo de ejemplo (ENTREGAS «2026-12-01») entra con una entrega `2026-12: 500` **sin aviso**; con ENTREGAS «15/12/2026», con el aviso `fecha_leida_como_mes`, y `resumen.fechas_leidas_como_mes` cuenta las líneas con ese aviso. `dic 2026:300;2027-01:200` se lee bien (corte en el último `:`). Un salto de línea separa partes; la coma no. La fila 36 sale con `entregas_invalidas` y el detalle de «faltan las unidades»; su grupo trae la `sugerencia` con los dos meses y las unidades nulas.
3. **R3 · La huella no cambia por tolerar.** La misma línea con ENTREGAS `2026-12-01` y con `2026-12:500` da la misma `huella_importacion`. Reimportar una con la otra da `igual`.
4. **R4 · Corrección de marca en lote** (por la ruta). Con `correcciones = [{ campo: "marca", donde: { valor: "brisa " }, marca_id: <BRISSA> }]`, las filas 1 y 3 a 32 (31 filas) entran con BRISSA; `correcciones.aplicadas` trae una entrada con `filas: 31`. Una corrección por fila de la fila 5 hacia «ALFA» manda sobre la del lote solo en esa fila.
5. **R5 · Correcciones de GML, llegada, entregas, viaje y embarque** (por la ruta, una prueba por campo):
   - la fila 33 con `gml` hacia HOMBRE · URBANO · DENIM entra;
   - la fila 35 con `llegada` hacia 2026-12 entra con una entrega de todas sus unidades;
   - la fila 36 con `entregas` `[2026-11: 300, 2026-12: 200]` entra; con `[2026-11: 300]` sale con `entregas_invalidas` («suman 300 y la línea es de 500»);
   - la fila 34 con `embarque` `{ valor: "EMB-NUEVO", mes: "2026-12" }` hacia «EMB-261201» entra con PAQUETE vacío (traía «PQ-X») y se asigna al aplicar; con `embarque_id: null` entra sin embarque y sin paquete;
   - un `viaje` hacia «261201» asigna el viaje a la compra al aplicar.
6. **R6 · Validez y `correccion_invalida`.** Una corrección de marca hacia una marca desactivada (o que no existe), de GML hacia un nodo no vigente o con una equivalencia de otro nodo, de embarque hacia uno cancelado o recibido, de paquete hacia uno cerrado o de otro embarque, o por fila con `referencia` o `linea_ordinal` que no coinciden, **no se aplica**. La fila sale con `correccion_invalida` y el detalle de §3.9, vuelve a `por_corregir` y la corrección aparece en `correcciones.descartadas`.
7. **R7 · `AGRUPACION_MARCA`, compatibilidad.** La fila 37 (BRISSA con MID VALUE en la columna) **entra** con la agrupación de BRISSA y el aviso `agrupacion_ignorada`. Con la agrupación igual a la de la marca, sin aviso. Solo `AGRUPACION_MARCA` sin `MARCA` en `ESPECIFICA`: igual que hoy. En `UNA_MARCA`, MARCA y AGRUPACION_MARCA distintas siguen la misma regla (M1): sin `marca_y_agrupacion` y con `agrupacion_ignorada`. Ningún reporte emite `marca_y_agrupacion`.
8. **R8 · Las correcciones no saltan reglas.** Una marca elegida que no admite lote en una fila `UNA_MARCA` da `modalidad_no_barrer`. Una marca recién creada en una fila `UNA_MARCA` da `sin_reparto`. Un embarque de otro mes da `llegada_distinta_del_embarque`. Una fila corregida que repite la clave de otra da `linea_repetida`.
9. **R9 · Corregir en pantalla = corregir el archivo.** Para cada caso de R4, R5 y R25, escribir `celdas_corregidas` sobre las filas originales (como hace `libroCorregido`, agregando las columnas que falten) y reimportar sin correcciones da **el mismo reporte** (mismas compras, líneas, huellas, claves y omisiones) que importar las filas originales con las correcciones. Es la prueba de que el archivo corregido (§4.5) y el servidor coinciden.
10. **R10 · La reescritura es inequívoca.** Con el estado de los fixtures, el nombre de cada marca, la cuarteta de nombres de cada nodo y equivalencia y el código de cada viaje y embarque se resuelven de vuelta al mismo id con las búsquedas del importador. Si una prueba siembra dos marcas que la búsqueda no distingue, la prueba falla (red contra un cambio futuro de unicidad).
11. **R11 · Diagnóstico de varios problemas** (puras). Una fila con MARCA «BRISA» y ENTREGAS «2026-11-15;2026-12-01» sale con `motivo = marca_desconocida` y `tambien = ["entregas"]`, y aparece en los dos grupos. La fila 54 sale con `motivo = marca_desconocida` y `tambien = ["embarque"]` (I1); el catálogo de agrupadores se carga una sola vez (espía) y no se carga si ninguna fila trae esas columnas. Sobre todas las filas del archivo de ejemplo y de los fixtures de compras: si `procesarFila` falla por un motivo corregible, `diagnosticarCorregibles` incluye ese campo; una fila sin fallas no tiene diagnóstico; y **sin falsos positivos**: cada campo de `tambien` sigue fallando aunque se neutralicen los demás campos corregibles de la fila.
12. **R12 · Marcas parecidas** (puras, `buscarMarcasParecidas` en `src/lib/marcas/parecidas.ts`). Para «BRISA»: BRISSA (`similar`, ≥ 0,75), BRISA KIDS (`contiene`) y BRISOL desactivada marcada; nunca más de 5; activas primero, después por similitud y por nombre. «ALFA» no trae a «BRISSA». La comparación es sobre `aCodigo` (sin tildes ni signos). Umbral `UMBRAL_MARCA_PARECIDA = 0.75` en `src/lib/marcas/constantes.ts` (o donde `backend` las agrupe).
13. **R13 · Alta rápida de marca** (handler):
    - los cuatro roles crean «BRISA NUEVA» con VALOR y `confirmar_parecida` → `201`, `origen = 'importador_compras'`, `perfil_id` y `usuario_nombre` de quien la creó, `tratamiento_especial = false`, modalidad nula, código derivado;
    - «BRISA» sin `confirmar_parecida` → `409 marca_parecida` con BRISSA y BRISA KIDS; con `confirmar_parecida` → `201`;
    - «brissa», «BRÍSSA» o «BRISSA.» → `409 marca_existente` con BRISSA (mismo nombre sin tildes ni signos); «BRISOL» → `409 marca_existente` con `activo: false`;
    - «CORAL» → `409 marca_parecida` con CORAL MODA primera y `motivo: "mismo_codigo"` (no se usa sola, I6); con `confirmar_parecida` → `409 codigo_en_uso`;
    - «VARIOS» (no sembrada) → `409 marca_generica`;
    - las `parecidas` traen `cuenta_como` y `admite_lote` también para el comprador;
    - agrupación inexistente → `404`; desactivada → `409 agrupacion_inactiva`;
    - un cuerpo con `codigo`, `tratamiento_especial` o `modalidad_tratamiento` → `400` (estricto);
    - el comprador recibe la fila sin configuración de planificación;
    - un `23505` simulado de `marcas_nombre_uniq` se traduce en `409 marca_existente` (o `marca_cambio` si no aparece); uno de `marcas_codigo_uniq`, en `409 codigo_en_uso`;
    - la llamada 31 en 10 minutos → `429` con `Retry-After`; `tests/seg1.limites.test.ts` incluye `alta_rapida` en `LIMITES`, en `TABLA` y en la lista de rutas con freno (M2);
    - la ruta está envuelta en `conEpocaMaestros` (P3a) y su escritura sube la época.
14. **R14 · Autoría en los tres caminos de siempre.** `POST /api/marcas` y `POST /api/marcas/importar` guardan `origen = 'maestros'` con autor; `POST /api/ventas/marcas-nuevas`, `carga_venta` con autor. `PATCH /api/marcas/[id]` no cambia ninguna de las tres columnas.
15. **R15 · Contrato del cuerpo.** Dos correcciones del mismo campo y el mismo valor (sin distinguir mayúsculas ni espacios de los bordes, según la clave de §3.4) → `400`; dos por la misma fila y el mismo campo → `400`; una por fila y una por valor del mismo campo → válidas. 2 001 correcciones → `400`. `entregas` por valor o `llegada` por fila → `400`. Una clave desconocida → `400`. Dos de embarque con el mismo código y meses distintos → válidas; con el mismo código y el mismo mes → `400`; `embarque` sin `mes` en `donde` → `400`; `paquete_id` con `embarque_id: null` → `400`.
16. **R16 · Una sola guía.** El texto de `guia-importar.ts` aparece igual en la hoja INSTRUCCIONES y en el plegable de la pantalla; menciona MARCA sin agrupación, las dos formas de LLEGADA y ENTREGAS y el aviso del formato de Excel. No contiene «M8».
17. **R17 · Plantilla.** `COMPRAS` no trae `AGRUPACION_MARCA`; no hay hoja `AGRUPACIONES`; `MARCAS` trae «AGRUPACIÓN DE LA MARCA (informativa)»; INSTRUCCIONES ya no dice «Marca o agrupación» ni «el código tiene que existir». Un archivo con la columna `AGRUPACION_MARCA` se mapea solo (`detectarMapeo`).
18. **R18 · Aplicar vuelve a validar.** Previsualizar con una corrección de marca válida; desactivar la marca en el fake DB; aplicar → esas filas salen con `correccion_invalida`, `importar_compra` no se llama para su compra y las demás compras se aplican. Lo inverso (crear la marca entre la vista previa y aplicar, para una fila sin corregir cuyo texto ahora existe) hace entrar la fila, y `compararAplicadoConPrevisto` lo dice.
19. **R19 · Nada se crea al aplicar.** Con correcciones hacia marca, viaje y embarque ya existentes, aplicar no inserta en `marcas`, `compra_viajes` ni `compra_embarques` (fake DB): solo llama a `importar_compra`, a las funciones de agrupador y a `editar_oc_compra`, en el orden de hoy. **Ninguna corrección escribe en la nota de la compra** (B2): `p_compra.nota` va como hoy.
20. **R20 · La 08k no cambia.** Las pruebas de `resoluciones_proveedor` (R7 a R9 y R20 a R22 de la 08k) siguen verdes sin tocarlas. Con correcciones y resoluciones a la vez, cada una hace lo suyo.
21. **R21 · Grupos de `por_corregir`.** Las 31 filas de «BRISA» forman un grupo con `filas` ordenadas; las celdas vacías forman un grupo por fila; el embarque agrupa por (código, mes) y solo con filas que fallan por el embarque (las filas 38 a 47 no están en ningún grupo; las 48 y 49 forman «EMB-261201 · 2026-11»); `entregas_con_embarque` va en un grupo de entregas por fila; `clave` es estable entre dos vistas previas del mismo archivo. Las `parecidas` y `sugerencias` se calculan una vez por grupo (prueba con un espía que cuenta llamadas).
22. **R22 · El gancho de agrupadores recibe las filas corregidas.** Con una corrección de embarque, `ganchos.evaluar` recibe `EMBARQUE` ya reescrito (espía).
23. **R23 · Pantalla** (`tests/compras.pantalla.importar-correcciones.test.ts`, con las funciones puras de `vista-importar.ts`):
    - `firmaCorrecciones` cambia al poner, cambiar o quitar una corrección y no depende del orden;
    - `cuerpoImportar` manda las de proveedor en `resoluciones_proveedor` y las demás en `correcciones`;
    - el texto del resumen («12 filas con errores: 10 se corrigen aquí (en 4 correcciones) y 2 hay que corregirlas en el archivo.») y el del botón «Aplicar · 2 filas quedan fuera»;
    - el editor de entregas: la suma, [Repartir en partes iguales] (el resto al primero) y el `aria-disabled` mientras no cuadra;
    - la espera de 800 ms junta tres correcciones seguidas en una sola vista previa, y una respuesta vieja que llega tarde no se pinta;
    - el aviso de salida aparece con correcciones sin aplicar;
    - `libroCorregido` escribe `celdas_corregidas` más la columna `CORRECCIONES`, con `celdaSegura`, y agrega la columna ENTREGAS o PAQUETE si el archivo no la traía;
    - con más de 2 000 filas, una corrección no pide vista previa, [Revisar de nuevo (n)] cuenta las pendientes y «Aplicar» queda deshabilitado hasta revisar;
    - crear una marca con el mismo texto del archivo no agrega corrección y sí pide una vista previa nueva (M7);
    - el atajo de la compra genera una corrección por fila solo para las filas de esa compra con MARCA vacía que fallan por la marca (filas 51 a 53) (M3).
24. **R24 · Sin escrituras fuera de lugar** (estáticas). `correcciones-importar.ts` y `parecidas.ts` están en `PUROS`. Fuera de `src/app/api/marcas/**` y de `ventas/marcas-nuevas`, nadie escribe en `marcas` (`tests/marcas.escrituras.estatico.test.ts`; los ayudantes de escritura de `src/lib/marcas/consultas.ts` solo los importan rutas de `src/app/api/marcas/**`). La ruta nueva figura en `tests/api.guards.*` con `requireUser`.
25. **R25 · El lote solo toca las filas que fallan** (B1, por la ruta).
    - Con `{ campo: "embarque", donde: { valor: "EMB-261201", mes: "2026-11" }, embarque_id: <EMB-261101> }`, cambian solo las filas 48 y 49, que entran con EMB-261101. Las 38 a 47 siguen con EMB-261201, entran igual y no aparecen en `celdas_corregidas`.
    - La fila 50 con `{ valor: "EMB-261201", mes: "2027-01" }`, `embarque_id: <EMB-261201>` y `paquete_id: <PQ-2701>` entra con ese paquete; su grupo trae el candidato (EMB-261201, PQ-2701).
    - Orden: una corrección por fila de entregas que deja la fila 48 en 2026-12 hace que la corrección por valor de noviembre ya no la toque.
    - Propiedad sobre todos los fixtures: una corrección por valor nunca reescribe una fila que sin ella entra.
26. **R26 · Llegada anterior a la compra** (I3). La fila 55 entra con el aviso `llegada_antes_de_compra`; con LLEGADA 2026-12, sin aviso.

## 6. Criterios de aceptación / hito de prueba

### 6.1 Automático (antes de cada commit)

- `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- R1 a R26 en verde. Las pruebas del importador que ya existen siguen verdes sin cambiar lo que prueban. Las únicas que cambian su expectativa son las que esperaban `marca_y_agrupacion`, las de la plantilla que contaban `AGRUPACION_MARCA` o la hoja `AGRUPACIONES`, y `tests/seg1.limites.test.ts` por el grupo `alta_rapida` (§8).
- La `08N1` validada en local en dos pasadas (`scripts/validar-migraciones-local.sh`), su humo en verde, aplicada en Vector2 con el MCP antes del código y registrada en `migraciones_aplicadas`; tipos regenerados.
- `qa` recorre §6.2 en local con datos sintéticos. `seguridad` (sonnet) revisa: el alta rápida (estricta, con freno, autoría, sin configuración de planificación para el comprador), y da por buena o rechaza de forma explícita la excepción de `cuenta_como` y `admite_lote` para el comprador en las parecidas (§3.10); que las correcciones no den permisos nuevos ni salten la regla del comprador sobre borradores ajenos, la descarga con `celdaSegura` y que el reporte no saque datos de contacto. `pruebas` (haiku) entrega su informe.

### 6.2 Hito con Javier: sección **BH** de `docs/pruebas/cowork-checklist.md`

**El hito escribe en producción. Todo lo creado lleva «PRUEBA 08N»** (en la referencia de las compras y en el nombre de la marca, el viaje y el embarque) **y se limpia al final** (paso 15).

**Prerrequisitos:** la versión publicada; el admin A y el comprador C1; un archivo de prueba armado a partir de la plantilla nueva con proveedores reales **con contacto**, referencias «PRUEBA-08N-1» a «PRUEBA-08N-4», y estos errores a propósito:

- una marca mal escrita repetida en 10 filas (por ejemplo, una marca real con una letra de más);
- una marca que no existe: «PRUEBA 08N MARCA»;
- una fila con ENTREGAS escrita como fecha en Excel (`2026-12` que Excel convirtió en fecha);
- una fila con dos fechas en ENTREGAS y sin unidades;
- una fila con el mundo mal escrito;
- tres filas con un EMBARQUE que no existe: «PRUEBA-08N-EMB», con LLEGADA de un mes;
- dos filas más con el mismo «PRUEBA-08N-EMB» y LLEGADA del mes siguiente;
- una fila con un error que no se corrige en pantalla (unidades «1,500»).

**Pasos:**

1. **Versión.** El pie del menú dice la versión de esta entrega (`0.39.0 · Importador` si la 08m salió antes).
2. **Plantilla.** «Descargar plantilla»: la hoja COMPRAS ya no trae AGRUPACION_MARCA ni hay hoja AGRUPACIONES; INSTRUCCIONES empieza con «Cómo llenar el archivo» y dice que la agrupación sale de la marca y cómo escribir LLEGADA y ENTREGAS.
3. **La guía en pantalla.** En el importador, «¿Cómo lleno el archivo?» muestra el mismo texto.
4. **Subo el archivo (C1).** La fila con la fecha de Excel en ENTREGAS **ya no es un error**: entra como «todo en 2026-12», sin aviso (una fecha ISO no tiene dos lecturas). El resumen dice cuántas filas se corrigen aquí y cuántas en el archivo. La fila de «1,500» dice «Corrígelo en el archivo».
5. **Marca en lote.** «Por corregir» muestra la marca mal escrita con 10 filas y «¿Es alguna de estas?» ofrece la correcta, con su agrupación. La elijo: la vista previa se rehace sola, sin volver a elegir el archivo, y las 10 filas entran.
6. **Marca nueva.** En «PRUEBA 08N MARCA», «Crear»: me pide el nombre y la agrupación (una opción por cada agrupación activa, sin ninguna elegida de antemano). Si me avisa de parecidas, digo «No, es una marca nueva». Se crea y la fila entra.
7. **Entregas.** En la fila de dos fechas, «Editar entregas» trae los dos meses; pongo las unidades; mientras no suman, no me deja usar; con «Repartir en partes iguales» cuadra; la uso y la fila entra.
8. **GML.** En la fila del mundo mal escrito, la cascada viene con el género puesto y una sugerencia con el mundo correcto; la toco y la fila entra.
9. **Embarque nuevo y lote que solo toca lo que falla.** En «PRUEBA-08N-EMB · 3 filas de <mes>», «Nuevo embarque» abre el formulario de siempre con el código, el Ingreso CD el 15 del mes de las filas y el aviso del mes; lo creo y las 3 filas entran con ese embarque. Las 2 filas del mes siguiente aparecen ahora como otro grupo («PRUEBA-08N-EMB · 2 filas de <mes siguiente>»): elijo «Importar sin embarque» y **solo esas 2** quedan sin embarque; las 3 siguen con él.
10. **Archivo corregido.** «Descargar archivo corregido»: el Excel trae la marca correcta, la nueva, las entregas, el mundo y el embarque reescritos, solo en las filas que se corrigieron, y la columna CORRECCIONES dice qué cambió.
11. **Aplicar.** «Aplicar · 1 fila queda fuera» (la de «1,500»). Aplico: entran las compras **como borradores**, sin nota automática; el reporte lista las correcciones aplicadas. En Compras, las líneas tienen la marca, el GML y las entregas corregidos, y el embarque nuevo tiene sus 3 líneas.
12. **Sin duplicados.** Subo el archivo corregido del paso 10 y **previsualizo**: todo sale «igual» (y la fila de «1,500» sigue omitida). No aplico.
13. **Maestros (A).** En Maestros › Marcas, el chip «Creadas al importar» muestra «PRUEBA 08N MARCA» con «C1 · hoy». Le cambio la agrupación y vuelve a la de antes.
14. **Celular, con la app instalada.** Pasos 5, 7 y 9: las tarjetas, los correctores a pantalla completa, el editor de entregas con teclado numérico y el formulario de embarque se ven y se tocan bien, sin salir de la app.
15. **Limpieza (A).** Desestimo los borradores «PRUEBA-08N-n» y cancelo el embarque «PRUEBA-08N-EMB». La marca «PRUEBA 08N MARCA» **no se va a poder eliminar**, porque las compras desestimadas la siguen referenciando: la desactivo. Se asume que queda desactivada para siempre en producción con ese nombre (M6). El embarque se crea con el código escrito a mano para no gastar un correlativo `aamm##` (hay hasta 99 por mes).

## 7. Fuera de alcance

| Queda fuera | Por qué | Cuándo |
|---|---|---|
| Recordar correcciones entre importaciones (alias de marca, mapeo de GML como el de M5) | Javier pidió corregir y agilizar, no aprender alias. El archivo corregido que se descarga cumple ese papel sin tabla nueva. Lo mismo dejó fuera la 08k con los proveedores | Si el mismo error se repite archivo tras archivo |
| Corregir en pantalla los demás motivos (referencia, fecha de compra, unidades, costo, tallas, moneda, destino, alcance, OC, paquete) | Son errores del dato, no de catálogo. Un campo de texto en pantalla no corrige mejor que Excel, y algunos cambian la clave de la línea | Si Javier lo pide, empezando por destino y tallas, que son catálogos chicos |
| Crear géneros, mundos, líneas o equivalencias desde el importador | Decisión del 2026-10-02; el árbol es del planner | No previsto |
| Crear paquetes desde el importador | No pedido. «Importar sin embarque» también vacía el paquete; elegir un paquete abierto que ya existe sí se puede, en el corrector de embarque (I8) | Si lo pide |
| La línea «por agrupación, sin marca» en la plantilla nueva y en el corrector | Javier: «no me debería preguntar agrupador de marca». Sigue en «Nueva compra» y en archivos que traen la columna vieja | Si hace falta en importación |
| Crear marcas desde «Nueva compra» | No pedido; allí el selector es de marcas existentes | Mejora menor, con la misma ruta de alta rápida |
| Aprobación de las marcas que crean los compradores antes de que cuenten | Javier abrió el alta a todos. La revisión es posterior, con el chip y la autoría (§4.6) | Si aparecen marcas mal creadas |
| Tabla de eventos de marcas (historial de cambios de agrupación) | Hoy solo hace falta saber quién la creó y desde dónde (§2.2) | En su propia ficha |
| Crear los maestros al aplicar, todo en una transacción (§2.1) | Más código y una vista previa con ids simulados, para no ganar atomicidad real | Si los maestros abandonados resultan un problema |
| Corrección en pantalla en el importador de agrupadores y en los de maestros | Otros importadores, otro pedido. `TablaErrores` queda lista para sumarles una columna de acción | Si Javier lo pide |
| Pendiente en Inicio con las marcas creadas al importar sin revisar | Pediría una marca de «revisada» (otra columna) | Si el chip no alcanza |
| Nota automática en la compra con el resumen de las correcciones | B2: puede pasar `compras_nota_len_check` (500 caracteres), y un error de la base corta la aplicación del resto del archivo. Además ensucia un campo que edita el comprador. El rastro queda en el reporte y en el archivo corregido | Si Javier la quiere (§9 m): recortada a 500 caracteres con «…» y con su prueba |
| Corregir viaje o embarque de una sola fila | El contrato es por código (y mes, en embarque). Con B1, un lote ya solo toca las filas que fallan | Si aparece un caso que lo pida |
| Una línea con embarque que de verdad llega en partes (`entregas_con_embarque`) | Partirla cambia la clave de la línea | Se corrige en el archivo |
| «No admite UNA_MARCA» en el buscador de marcas del comprador | Habría que mandarle configuración de planificación en la caché de la pestaña | Lo descubre en la vista previa siguiente (§4.3) |
| Freno de frecuencia en el alta de proveedor de la 08k (M2) | Coherencia deseable, pero es otra ruta y otro módulo | Si `seguridad` lo pide |

## 8. Inventario de archivos y plan por tandas

**`datos` (opus):**

- `supabase/migrations/<número>_autoria_marcas.sql` (marcador `08N1`), `scripts/humo-<número>.sql`, `src/lib/supabase/database.types.ts` regenerado y el registro en `docs/PLAN.md` §5.

**`backend` (opus):**

- `src/lib/compras/correcciones-importar.ts` (nuevo, puro, en `PUROS`): tipos de dominio, `leerMesTolerante` (con `leerFecha` de `tiendas/fechas.ts`), `corregirFilas` (solo filas que fallan, en el orden de §3.4), `diagnosticarCorregibles` (con el catálogo de agrupadores), armado de `por_corregir`, claves de lote y `celdas_corregidas`.
- `src/lib/compras/importar.ts`: `leerMes` y `leerEntregas` con la lectura tolerante, el aviso y `resumen.fechas_leidas_como_mes`; el aviso `llegada_antes_de_compra`; MARCA manda sobre AGRUPACION_MARCA con `agrupacion_ignorada`, también en `UNA_MARCA`; los pasos de `procesarFila` extraídos a funciones que usa el diagnóstico; `tambien`, `corregida`, `por_corregir`, `correcciones` y `celdas_corregidas` en el reporte; `correccion_invalida`.
- `src/lib/compras/esquemas.ts`: `correccionSchema`, `correcciones` y `MAX_CORRECCIONES`.
- `src/lib/compras/tipos-api.ts`: los tipos de §3.5, motivos y avisos nuevos.
- `src/lib/compras/servicio.ts`: carga del catálogo de agrupadores una sola vez si hay columnas de agrupador (I1); `corregirFilas` antes de previsualizar y antes del gancho; al aplicar, igual con el estado fresco. La nota de la compra no se toca (B2). En la T2, medir el cuerpo con 10 000 filas y 2 000 correcciones contra `MAX_BYTES_CUERPO` (I9).
- `src/lib/compras/agrupadores/servicio.ts` y `agrupadores/importar.ts`: el gancho recibe las filas corregidas; los pasos de `evaluarAgrupadoresDeFilaCompra` extraídos para el diagnóstico; `parecidos` de viaje y `candidatos` (embarque, paquete) de embarque para `por_corregir`; si hace falta, `origenes` y códigos de cancelados en `leerOpciones`, de forma aditiva (I8).
- `src/lib/marcas/parecidas.ts` (nuevo, puro; usa `similitud` de `src/lib/ventas/sugerir-mapeo.ts`, como ya hace `src/lib/marcas/conjuntos/similitud.ts`, y calcula `cuenta_como` y `admite_lote`), `esMarcaGenerica` de `src/lib/marcas/conjuntos/reglas.ts` en la ruta (M5), `src/lib/marcas/esquemas.ts` (`altaRapidaMarcaSchema`), `src/lib/marcas/tipos-api.ts` (`MarcaParecidaApi`; `MarcaFila` con `origen`, `creada_por` y `creada_at`), `src/lib/marcas/filas.ts` (`sinConfiguracionDePlanificacion` los anula).
- `src/app/api/marcas/alta-rapida/route.ts` (nuevo), y la autoría en `src/app/api/marcas/route.ts`, `src/app/api/marcas/importar/route.ts` y `src/app/api/ventas/marcas-nuevas/route.ts`.
- `src/lib/seguridad/limites-rutas.ts`: grupo `alta_rapida` (30 cada 10 minutos).
- Sugerencias de GML: reutilizar el núcleo de `src/lib/ventas/sugerir-mapeo.ts` (§3.5).
- Pruebas de §5 y los fixtures de §5.0. **Pruebas que cambian su expectativa:** las que esperan `marca_y_agrupacion` en `tests/compras.importar.test.ts` y en `tests/compras.fixture.ts`, y `tests/seg1.limites.test.ts` (`LIMITES`, `TABLA` y rutas con freno, por `alta_rapida`; M2).

**`frontend` (opus):**

- `src/components/compras/guia-importar.ts` (nuevo, puro).
- `src/components/compras/por-corregir-importacion.tsx`, `corrector-marca.tsx`, `dialogo-alta-marca.tsx`, `corrector-gml.tsx`, `corrector-llegada.tsx`, `editor-entregas.tsx`, `corrector-viaje.tsx` y `corrector-embarque.tsx` (nuevos).
- `src/components/compras/selector-gml.tsx` (nuevo, extraído de `formulario-linea.tsx`, que pasa a usarlo sin cambiar su comportamiento).
- `src/components/compras/{importar-compras,use-importar-compras,vista-importar,plantilla-compras,use-plantilla-compras}.ts(x)`; `libroCorregido` (desde `celdas_corregidas`) en `vista-importar.ts` o en un `descarga-corregido.ts` nuevo; `UMBRAL_PREVIA_AUTOMATICA` y [Revisar de nuevo (n)]; carga perezosa de `GET /api/compras/agrupadores/opciones` al abrir los correctores de viaje y embarque; en la plantilla, las celdas de texto vacías de LLEGADA y ENTREGAS (`FILAS_TEXTO_PLANTILLA`), comprobadas en Excel real.
- `src/components/importador/reporte.tsx`: `columnaAccion` y `filtroExtra` opcionales en `TablaErrores`.
- `src/components/compras/agrupadores/{modal-viaje,modal-embarque}.tsx`: props `inicial` y `mesRequerido`, opcionales.
- Maestros › Marcas: chip «Creadas al importar» y la línea de autoría (la pantalla de marcas de M2).
- Pruebas de pantalla: R23 y `tests/compras.plantilla.test.ts` (R17).

**`documentador`:** `docs/PLAN.md` (estado, versión y la fila de la `08N1` en §4 y §5), `docs/CHANGELOG.md` (con la guía de §4.1 para el aviso al equipo), `docs/DECISIONES.md` (540 a 549), `docs/pruebas/cowork-checklist.md` (sección BH) y `src/lib/version.ts`.

**Solapes:**

- **08m** (`0.38.0 · Embarques`, migración `0062`) toca `src/lib/compras/agrupadores/servicio.ts`, los modales de embarque y `FRONTERA_CONTACTO`. **Esta entrega se construye después de que la 08m esté en `main`**, en serie, nunca en paralelo.
- La 08k ya está en `main`: esta entrega generaliza su estado de pantalla sin cambiar su contrato.

**Tandas:**

1. **T1 `datos`:** la `08N1`, aplicada en Vector2 antes del código.
2. **T2 `backend`:** lo puro (`correcciones-importar.ts`, `parecidas.ts`) y los contratos primero, para que `frontend` arranque; después el servicio, la ruta y la autoría.
3. **T3 `frontend`.**
4. **T4 `qa`** → **T5 `seguridad`** → **T6 `pruebas`** → **T7 `documentador`**.

## 9. Decisiones por defecto que Javier puede vetar

Se construye con estas si nadie dice otra cosa. Ninguna contradice sus respuestas.

| # | Por defecto | Alternativa |
|---|---|---|
| a | **Marca, viaje y embarque se crean al resolver** (cuando la persona pulsa «Crear»), cada uno en su transacción; al aplicar solo se crean compras (§2.1) | Crearlos al aplicar, todo junto, con una función SQL nueva y una vista previa con ids simulados |
| b | **Una fecha en LLEGADA o ENTREGAS se lee como su mes**, salvo que sea ambigua; día primero (`15/12/2026`) como en el resto de Vector2, con aviso; el ISO, sin aviso; el número de serie de Excel, solo en LLEGADA. **Los nombres de mes (`dic-26`) se aceptan, pero ni la plantilla ni la guía los recomiendan** (§3.1). *Valor por defecto vetable propuesto por la revisión (su recomendación 2).* | No aceptar nombres de mes; o aceptar solo `aaaa-mm` y `aaaa-mm-dd` |
| c | **Una sola fecha en ENTREGAS, sin unidades, es «todo en ese mes»**; varias fechas sin unidades son un error con el editor abierto | Tratar también la primera como error |
| d | **Si un archivo viejo trae MARCA y AGRUPACION_MARCA, manda MARCA**, con aviso si no coinciden (§3.6) | Rechazar la fila como hoy |
| e | **La agrupación de la marca nueva se elige siempre, sin opción por defecto** (salvo que el archivo viejo la traiga) | Proponer MID VALUE, como la carga de venta con los comodines |
| f | **Antes de crear una marca se muestran las parecidas** (umbral 0,75, contiene, o el mismo código con otro nombre) y hay que decir «No, es una marca nueva». El mismo nombre (sin contar tildes ni signos) se usa directamente. *Desvío aceptado en QA:* una señal más, el mismo prefijo de 4 letras con similitud ≥ 0,6 (`UMBRAL_PREFIJO` y `MIN_PREFIJO` en `src/lib/marcas/parecidas.ts`), para que «BRISA» encuentre «BRISSA» aunque la similitud quede bajo 0,75 | Crear sin preguntar |
| g | **Las marcas que crean los compradores cuentan desde ya**; el planner las revisa después con el chip «Creadas al importar» | Que queden pendientes de aprobación |
| h | **Corrección en lote por texto igual** (sin distinguir mayúsculas ni espacios), **solo sobre las filas que fallan por ese campo**; el embarque, por código y mes; nunca para celdas vacías; cada fila puede tener su excepción | Solo correcciones por fila |
| i | **Embarque nuevo con el Ingreso CD propuesto el día 15** del mes de las filas, editable | El primer o el último día del mes |
| j | **«Importar sin viaje» e «Importar sin embarque»** como salida para un código basura | Obligar a elegir o crear |
| k | **«Descargar archivo corregido»** en la vista previa y después de aplicar | No ofrecerlo |
| l | **Alta rápida de marcas: 30 por persona cada 10 minutos** | Otro tope |
| m | **No se escribe nota en la compra** (B2): el rastro queda en el reporte y en el archivo corregido. *Valor por defecto vetable propuesto por la revisión (su recomendación 1).* | Una nota con el resumen de las correcciones, recortada a 500 caracteres con «…» y con su prueba |
| n | **Versión menor** con la etiqueta `· Importador` | Un parche |
| o | **Atajo para llenar una marca vacía en toda una compra** («Usar también en las filas sin marca de esta compra», §4.3). *Valor por defecto vetable propuesto por la revisión (su recomendación 3).* | Corregir de a una fila |
| p | **El comprador ve «cuenta como» y «no admite UNA_MARCA» en las marcas parecidas** (§3.10). *Valor por defecto vetable propuesto por la revisión (su recomendación 4).* | Ocultárselo, como hace `GET /api/marcas` |
| q | **Vista previa automática hasta 2 000 filas**; por encima, [Revisar de nuevo (n)] (§4.5) | Siempre automática |

## 10. Decisiones propuestas (se registran en `docs/DECISIONES.md` al construir)

- **540 · El importador de compras corrige en pantalla las filas con error de catálogo** (pedido y respuestas de Javier del 2026-12-16). Marca, género, mundo y línea, llegada, entregas, viaje y embarque se corrigen sin volver a subir el archivo. Las correcciones viven en la memoria del importador, viajan en `correcciones` del cuerpo, entran en la firma de la vista previa y se vuelven a validar al aplicar con el estado fresco; una corrección que dejó de valer da `correccion_invalida`. Corregir es reescribir la celda con su valor canónico (`corregirFilas`) antes del importador de siempre: clave, huella y reglas no cambian, y el archivo corregido que se descarga (armado con las celdas que el servidor dice que reescribió) produce lo mismo. No se escribe nota en la compra. La 08k no cambia: los proveedores siguen por `resoluciones_proveedor`. *Descartado:* inyectar ids en el importador (dos caminos que pueden divergir); guardar las correcciones en la base.
- **541 · Alta rápida de marcas para los cuatro roles, `POST /api/marcas/alta-rapida`** (respuesta 1 de Javier; **matiza M2, donde crear marcas era solo de admin y planner**). Solo nombre y agrupación (obligatoria, elegida por la persona), estricta, con aviso de parecidas y `confirmar_parecida`, `409 marca_existente` por nombre (sin contar tildes ni signos); el mismo código con otro nombre es una parecida y, si se insiste, `409 codigo_en_uso`; un nombre genérico da `409 marca_generica`; las parecidas dicen «cuenta como» y si admiten lote, también al comprador; freno de 30 cada 10 minutos y autoría. `POST /api/marcas` sigue `requirePlanner` para el alta completa. *Descartado:* abrir `POST /api/marcas` con campos recortados por rol; aprobación previa del planner.
- **542 · La plantilla deja de pedir `AGRUPACION_MARCA`** (respuesta 2). La agrupación sale de la marca. Un archivo viejo la sigue trayendo: manda MARCA, con el aviso `agrupacion_ignorada` si no coinciden, y `marca_y_agrupacion` deja de emitirse. La línea por agrupación sin marca sigue en archivos viejos y en «Nueva compra». Fuera la hoja `AGRUPACIONES`.
- **543 · Lectura tolerante de LLEGADA y ENTREGAS.** Una fecha se lee como su mes si no hay dos lecturas posibles: día primero con la misma `leerFecha` de `FECHA_COMPRA`; nombres de mes aceptados pero no recomendados en la plantilla; número de serie de Excel solo en LLEGADA. El aviso `fecha_leida_como_mes` va solo en las formas que admiten otra lectura (no en el ISO) y se muestra resumido; una llegada anterior al mes de la compra lleva `llegada_antes_de_compra`. Una sola fecha en ENTREGAS sin unidades es todo en ese mes; varias sin unidades son error. El día no se guarda en la línea porque el flujo es mensual y el día vive en el embarque. *Descartado:* exigir siempre `aaaa-mm` (la causa más común es que Excel convierte `2026-12` en fecha).
- **544 · Los maestros se crean al resolver, no al aplicar.** Marca por la ruta nueva; viaje y embarque por sus rutas y formularios de siempre, prellenados con lo del archivo. Al aplicar solo se crean compras, en el orden y con la atomicidad de hoy. Lo creado en un archivo abandonado queda como maestro válido, con autoría, a la vista del planner. *Descartado:* una función SQL que cree marcas, viajes y embarques con las compras.
- **545 · Autoría de las marcas (migración `08N1`).** `marcas.origen` (`maestros`, `carga_venta`, `importador_compras`), `perfil_id` y `usuario_nombre`, escritas al crear por los cuatro caminos de alta; nulas en las anteriores. Chip «Creadas al importar» en Maestros › Marcas. *Descartado:* tabla de eventos de marcas.
- **546 · Corrección en lote por texto igual, solo sobre las filas que fallan.** Una corrección vale para las filas con el mismo texto normalizado **que fallan por ese campo**; las que entran bien no se tocan. El embarque se corrige por código y mes, y al cambiarlo se vacía PAQUETE salvo que se elija un paquete abierto del embarque nuevo. `entregas_con_embarque` se corrige solo en el editor de entregas, por fila. Las celdas vacías se corrigen por fila (con un atajo para toda una compra); una corrección por fila manda sobre la del lote y se aplica antes.
- **547 · Varios problemas por fila.** El motivo principal sigue siendo el primero, y `tambien` lista las demás familias corregibles de la fila, para corregirlas en una pasada. El diagnóstico ve los agrupadores (catálogo cargado una vez), reutiliza los pasos del importador y decide a qué filas se aplica una corrección por valor.
- **548 · Re-previsualización automática con espera de 800 ms, hasta 2 000 filas** (por encima, [Revisar de nuevo (n)]); solo se pinta la respuesta más reciente; aviso al salir con correcciones sin aplicar.
- **549 · Versión menor `· Importador` (la siguiente libre al cerrar: `0.39.0` si la 08m sale antes), hito BH, migración `08N1` (hoy `0064`), sin funciones SQL nuevas; se construye después de la 08m.**

## 11. Riesgos

| Riesgo | Mitigación |
|---|---|
| Un comprador elige mal la agrupación de una marca nueva y el flujo por agrupación la cuenta en otro nivel | Agrupación obligatoria y explicada; parecidas a la vista con su agrupación; chip y autoría para el planner. Como la agrupación se lee de la marca al calcular, el arreglo es retroactivo (§4.6) |
| Marcas duplicadas por tipeo | Mismo nombre (sin tildes ni signos) = existente; mismo código con otro nombre = parecida, y `codigo_en_uso` si se insiste; nombres genéricos rechazados; parecidas antes de crear; «No, es una marca nueva» explícito; freno de frecuencia |
| Una corrección en lote reescribe filas que estaban bien | Solo toca las filas que fallan por ese campo; el embarque, además, por mes (B1, R25) |
| Excel convierte un nombre de mes en otra fecha («ene-27» → 27 de enero del año en curso) | La guía y la plantilla recomiendan `2026-12` en formato Texto; aviso `llegada_antes_de_compra`. Se confirma con Excel real en la T3 |
| El formato Texto de la plantilla no sobrevive en Excel | Celdas de texto creadas de antemano y prueba en Excel real en la T3; si falla, se saca la promesa (§4.7) |
| Cuerpos grandes con datos móviles | Vista previa automática solo hasta 2 000 filas; medición en la T2 (§4.5) |
| El comprador ve con quién cuenta una marca | Excepción acotada a las parecidas, con precedente en `miembro_resuelto`; `seguridad` la revisa (§3.10) |
| Maestros creados en archivos abandonados | Quedan visibles y con autoría; un viaje o embarque vacío se cancela; una marca sin referencias se elimina (§2.1) |
| Leer `03/05/2026` como 3 de mayo cuando quien escribió pensaba en marzo | Es la regla de todo Vector2 (locale de Perú) y el aviso dice el mes que se leyó. Las celdas con formato de fecha ya llegan en ISO y no tienen ese problema |
| Muchas vistas previas seguidas en archivos grandes (hasta 10 000 filas) y el tope de 120 cada 10 minutos | Espera de 800 ms y solo la última; correcciones en lote; el tope está medido para la Mesa y sobra aquí. Si estorba, se sube en `LIMITES` sin migración |
| El diagnóstico de varios problemas diverge del importador | Reutiliza los pasos del importador extraídos a funciones; R11 lo prueba sobre todos los fixtures, también sin falsos positivos |
| La reescritura por nombre deja de ser inequívoca si un día cambian los únicos | R10 falla si dos registros no se distinguen |
| Se pierden las correcciones al recargar | Aviso al salir y «Descargar archivo corregido» |
| Choque con la 08m en los archivos de agrupadores | Construcción en serie, después de la 08m |

## 12. Revisión independiente

Revisión del `arquitecto-revisor` (opus) del 2026-12-17, contrastada con `main` (`0.37.1 · Selección`) y con `vector-two` en solo lectura. Veredicto: se puede construir con ajustes. El arquitecto verificó contra el código la evidencia de cada hallazgo antes de aplicarlo: los puntos que el revisor marcó como inferencia (comportamiento de Excel, `z: "@"`, tamaño del cuerpo) quedan como comprobaciones de la construcción, no como hechos.

| Id | Qué se cambió en la ficha | Sección |
|---|---|---|
| **B1** | (a) Una corrección por valor solo reescribe las filas con ese texto que fallan por ese campo (motivo principal o `tambien`). Orden fijado: primero las correcciones por fila, después el diagnóstico, después las por valor (variante del revisor, que decía «sin corregir»: así una corrección por fila de entregas que arregla la fila evita que el lote la toque). (b) Embarque con `donde: { valor, mes }`, y la clave del grupo con el mes; dos correcciones del mismo código con meses distintos son válidas. (c) `entregas_con_embarque` sale del control de embarque y queda solo en el editor de entregas, por fila. (d) Al cambiar de embarque se vacía `PAQUETE`, salvo `paquete_id` (I8). R25 nueva; R5, R15 y R21 ajustadas | §3.2, §3.4, §3.5, §3.8, §4.3, §4.4, §5, §9 h, §10 (546) |
| **B2** | La nota automática en la compra sale del alcance: no se escribe nota (valor por defecto vetable). Pasa a «Fuera de alcance» con la alternativa recortada a 500 caracteres. R19 comprueba que la nota va como hoy | §0, §2.3, §6.2 paso 11, §7, §8, §9 m, §10 (540) |
| **I1** | `diagnosticarCorregibles(fila, estado, agrupadores)` recibe un `CatalogoAgrupadoresCompra` cargado una sola vez y reutiliza los pasos de `procesarFila` y de `evaluarAgrupadoresDeFilaCompra` extraídos a funciones. R11 suma la fila 54 y «sin falsos positivos» | §0, §3.4, §3.7, §5 (R11), §8, §10 (547) |
| **I2** | Sin aviso para `aaaa-mm-dd` y `aaaa/mm/dd`; aviso solo para día primero, mes y año, nombres de mes y número de serie, y en pantalla resumido en una línea con `resumen.fechas_leidas_como_mes`. Día primero e ISO con `leerFecha` de `tiendas/fechas.ts`. R1 y R2 ajustadas; paso 4 del hito ajustado | §0, §3.1, §3.5, §3.9, §4.2, §5, §6.2, §10 (543) |
| **I3** | La guía recomienda `2026-12` y no nombres de mes (se siguen aceptando como texto). Aviso nuevo `llegada_antes_de_compra` (R26). Número de serie solo en `LLEGADA` (`admiteSerie`); `48000` en ENTREGAS no se lee | §3.1, §3.9, §4.1, §4.7, §5, §9 b, §11 |
| **I4** | La plantilla crea de antemano celdas vacías de texto (`t:"s"`, `v:""`, `z:"@"`) en LLEGADA y ENTREGAS para unas 2 000 filas; `frontend` lo prueba en Excel real en la T3 y, si no funciona, se saca la promesa | §0, §4.7, §8, §11 |
| **I5** | El servidor calcula `cuenta_como` y `admite_lote` en las parecidas para los cuatro roles; en el buscador, el comprador descubre «no admite UNA_MARCA» en la vista previa siguiente (aceptado); `seguridad` da por buena la excepción de forma explícita | §0, §3.3, §3.5, §3.10, §4.3, §4.9, §6.1, §7, §9 p |
| **I6** | La marca existente se usa sola solo si coincide el nombre (normalizado, o sin tildes ni signos: refinamiento del arquitecto, seguro porque ninguna de las 536 choca al quitarlos). Si solo coincide el código, es una parecida con `motivo: "mismo_codigo"` y, si se insiste, `409 codigo_en_uso`. El `23505` se distingue por restricción. Fixture «CORAL MODA»; R13 ajustada | §0, §3.3, §3.9, §5, §9 f, §10 (541), §11 |
| **I7** | El archivo corregido se arma con `celdas_corregidas` que devuelve el servidor, no con `corregirFilas` en el cliente; se agrega la columna que falte (ENTREGAS, PAQUETE, MARCA). R9 y R23 ajustadas | §3.4, §3.5, §4.5, §5, §8 |
| **I8** | Los correctores de viaje y embarque cargan sus datos al abrirse desde `GET /api/compras/agrupadores/opciones` (ya existe, `requireUser`); lo que falte se suma de forma aditiva. Candidatos como pares (embarque, paquete abierto) según `mesDeDestino`, con `paquete_id` en la corrección | §0, §3.2, §3.5, §3.10, §4.3, §7, §8 |
| **I9** | Vista previa automática solo hasta 2 000 filas; por encima, correcciones pendientes y [Revisar de nuevo (n)]. `backend` mide el cuerpo en la T2 y, si no cabe, baja `MAX_CORRECCIONES` | §4.2, §4.5, §5 (R23), §8, §9 q, §10 (548), §11 |
| **M1** | En `UNA_MARCA` también manda `MARCA` sobre `AGRUPACION_MARCA`, con `agrupacion_ignorada`. R7 ajustada | §0, §3.4, §3.6, §5 |
| **M2** | `tests/seg1.limites.test.ts` entra en el inventario y en las pruebas que cambian. El alta de proveedor de la 08k sigue sin freno, decidido de forma explícita (va a «Fuera de alcance») | §0, §3.3, §3.10, §5 (R13), §6.1, §7, §8 |
| **M3** | Atajo «Usar también en las filas sin marca de esta compra», que genera correcciones por fila en el cliente sin cambiar el contrato (valor por defecto vetable). R23 lo prueba con las filas 51 a 53 | §3.8, §4.3, §4.4, §5, §9 o |
| **M4** | Dicho de forma explícita: con `agrupacion_desconocida` y sin marca, corregir la marca convierte la línea por agrupación en línea con marca, de a una fila | §3.4, §3.8 |
| **M5** | `parecidas.ts` usa `similitud` de `sugerir-mapeo.ts`, como `conjuntos/similitud.ts`; la ruta rechaza nombres genéricos con `esMarcaGenerica` (`409 marca_generica`) | §3.3, §3.9, §5 (R13), §8 |
| **M6** | La limpieza del hito asume que «PRUEBA 08N MARCA» queda desactivada para siempre en producción; el embarque de prueba se crea con código escrito a mano para no gastar un correlativo `aamm##` | §6.2 paso 15 |
| **M7** | Crear la marca con el mismo texto del archivo no guarda una corrección «BRISA → BRISA»: solo se rehace la vista previa | §4.3, §5 (R23) |
| **M8** | Las opciones de agrupación del alta salen de las agrupaciones activas, no fijas en el código (hoy son cinco) | §4.3, §6.2 paso 6 |
| Recomendaciones 1 a 4 | Adoptadas como valores por defecto vetables: sin nota en la compra (§9 m), nombres de mes aceptados y no recomendados (§9 b), atajo de marca vacía por compra (§9 o), el comprador ve «cuenta como» (§9 p) | §9, §13 |

**Ningún hallazgo quedó sin aplicar.** Las dos variantes del arquitecto (el orden de B1 y la comparación sin signos de I6) van en la misma dirección que el revisor y están dichas en la tabla.

**Numeración:** no se agregan decisiones. Las 540 a 549 absorben los cambios (540, 541, 543, 546, 547 y 548 se reescribieron). La 550 en adelante es de la 08l2, así que no se puede seguir la serie.

## 13. Preguntas abiertas para Javier

**Ninguna bloquea la construcción.** Lo que respondió el 2026-12-16 no se reabre. Si algo de §9 no le sirve, basta con decir la letra. De la revisión quedaron cuatro valores por defecto que puede vetar:

1. **¿Nota automática en la compra?** Por defecto, **no** (§9 m).
2. **¿Fechas con nombre de mes (`dic-26`)?** Por defecto, **se aceptan, pero la plantilla y la guía no las recomiendan** (§9 b).
3. **¿Atajo para poner la misma marca en todas las filas sin marca de una compra?** Por defecto, **sí** (§9 o).
4. **¿El comprador ve «cuenta como ALFA» en las marcas parecidas?** Por defecto, **sí** (§9 p).

Se comprueba al construir, no lo decide Javier: cómo trata Excel «dic-26» y si respeta el formato Texto de la plantilla (T3), y el tamaño del cuerpo con 10 000 filas (T2).
