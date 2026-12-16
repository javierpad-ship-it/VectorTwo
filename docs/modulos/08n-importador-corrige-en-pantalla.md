# 08n · El importador de compras corrige en pantalla: marca, entregas, GML, viaje y embarque

> **Estado: especificación del `arquitecto` (opus), 2026-12-16, sin construir.** Rama de partida `main` en `1cc6914` (`0.37.1 · Selección`). Es una ficha grande: antes de construir pasa por el `arquitecto-revisor` (opus).
>
> - **Pedido de Javier (2026-12-16, textual):** «ponme un selector para corregir lo q esta mal y agilizar. como tengo que poner los datos? no me deberia preguntar agrupador de marca, si es una marca nueva la creamos sino esta en las seleccionables y le ponemos agrupador de marca en ese momento». Lo pidió sobre una captura del reporte del importador con «Filas con errores (2)»: una fila con «Marca desconocida» y otra con «Entregas inválidas» cuyo detalle decía «2026-12-01 no tiene la forma aaaa-mm:unidades».
> - **Sus respuestas del mismo día (mandan sobre lo que propone esta ficha):**
>   1. **Crear la marca nueva desde el importador**, con su agrupación de marca elegida ahí mismo: **todos los roles que importan** (admin, planner, comprador y gerente de compras).
>   2. **Quitar la columna `AGRUPACION_MARCA` de la plantilla.** Solo se pide `MARCA`; la agrupación sale de la marca. Un archivo viejo que la traiga se acepta igual.
>   3. **Corregir en pantalla, sin volver a subir el archivo**, estos campos de las filas con error: **Marca** (elegir una parecida o crear la nueva con su agrupación), **Entregas o llegada** (un editor de mes y unidades), **Género, mundo y línea** (listas en cascada) y **Viaje y embarque**, que también tienen que poder **crearse** desde el importador.
> - **Numeración fija (la da el coordinador):** ficha `08n`; **decisiones 540 en adelante** (la 08m usa de la 526 a la 539); **hito BH** del checklist; commits `M8:`.
> - **Versión:** la siguiente menor libre al cerrar, con la etiqueta `· Importador` (sin «M8»: `tests/ux10.textos.test.ts` lo prohíbe en `src/`). Hoy la 08m tiene reservada la `0.38.0 · Embarques`, así que esta sería la **`0.39.0 · Importador`**. Si esta se publica antes que la 08m, toma la `0.38.0` y la 08m corre a la siguiente.
> - **Una migración pequeña**, con marcador **`08N1`** (§2.2): tres columnas de autoría en `marcas`. El número es el siguiente libre al construir: hoy, con la `0062` reservada por la 08m, sería la `0063`. **No hay funciones SQL nuevas** ni tablas nuevas.
> - **Sin datos reales.** Proveedores de los fixtures («Proveedor Norte», «Feria Sur», «Taller Lima Centro») y dos inventados para los ejemplos, «Textiles del Sur» y «Confecciones Pacífico». Marcas inventadas: «BRISA» (la que no existe), «BRISSA» y «BRISA KIDS» (las que existen y se parecen), «ALFA». Usuarios: admin A, planner P, comprador C1 y gerente de compras G.
> - **Base real.** El arquitecto no consultó `vector-two`: no hace falta ninguna cifra de producción para decidir. Si `datos` quiere medir algo en la T1 (cuántas marcas hay, cuántas filas por archivo), es de solo lectura y nunca contra `lukers-compras`.
> - **Vector-One** no tenía corrección en pantalla: allí se corregía el Excel y se volvía a subir, que es justo lo que Javier quiere evitar. No aporta modelo.

## 0. Punto de partida (verificado en el árbol el 2026-12-16)

| Pieza | Estado real |
|---|---|
| Lectura de celdas (`src/lib/arbol/leer-archivo.ts`, `hojaATabla`) | Todo llega como texto. **Una celda con formato de fecha llega como `aaaa-mm-dd`** (`fechasExcelAIso`). Por eso, quien escribe `2026-12` en Excel recibe en el importador `2026-12-01`: Excel convirtió el texto en fecha |
| `LLEGADA` (`importar.ts`, `leerMes`) | **Ya acepta `aaaa-mm-dd`** y lo lleva a su mes. No acepta `dd/mm/aaaa`, nombres de mes ni el número de serie de Excel |
| `ENTREGAS` (`importar.ts`, `leerEntregas`) | Partes separadas por `;`, cada una `mes:unidades`. Una celda con una sola fecha (`2026-12-01`, sin `:`) da `entregas_invalidas` con el detalle «… no tiene la forma aaaa-mm:unidades». **Es el caso de la captura de Javier.** Cada parte se corta con una expresión que no admite espacios en el mes |
| Marca (`procesarFila`, paso 4) | `MARCA` y `AGRUPACION_MARCA` son excluyentes: las dos llenas dan `marca_y_agrupacion`. Una marca se busca por nombre normalizado o por código; si no existe, `marca_desconocida`; si está desactivada, `marca_inactiva`. **La agrupación de una línea con marca ya se lee de la marca** (`agrupacionVisible`); la columna solo sirve para líneas «por agrupación, sin marca» |
| Orden de validación | `procesarFila` devuelve **la primera** falla de la fila (`falla(...)`). Una fila con la marca y las entregas mal muestra solo la marca; al corregirla aparece la otra |
| GML (`resolverGml`, `src/lib/arbol/nivel/resolver.ts`) | Único traductor de `GENERO`, `MUNDO`, `LINEA` a un nodo; nunca crea árbol (decisión del 2026-10-02: el importador no crea géneros ni mundos). Motivos `genero_*`, `mundo_*`, `linea_*`, `gml_*` y `equivalencia_*` |
| Columnas `VIAJE`, `EMBARQUE`, `PAQUETE` (`agrupadores/importar.ts`, `evaluarAgrupadoresDeFilaCompra`, 08b §3.9) | Se evalúan después de clasificar la fila. Un código que no existe da `viaje_desconocido` o `embarque_desconocido`: **el importador no crea agrupadores**. Con `EMBARQUE`, una sola entrega y en el mes de destino del embarque |
| Alta de viajes y embarques | `POST /api/compras/viajes` y `POST /api/compras/embarques` (`requireUser`, los cuatro roles; el responsable de un viaje tiene que ser comprador, admin o gerente activo). La pantalla ya los crea sin salir del formulario: `ModalViaje`, `ModalEmbarque` y `useAltaViaje` (UX 8, pedido del 2026-12-11) |
| Alta de marcas | `POST /api/marcas` es `requirePlanner` y escribe con un `insert` directo (M2). La carga de venta crea marcas con `POST /api/ventas/marcas-nuevas` (`requirePlanner`, `planificarAltaMarcas`). **`marcas` no guarda quién ni desde dónde se creó** (`0002`): no hay columnas de autoría ni tabla de eventos |
| Precedente 08k | `proveedores_por_resolver` en el reporte, parecidos con `buscarParecidos`, resoluciones en memoria en `use-importar-compras.ts` que viajan en `resoluciones_proveedor`, entran en la firma de la vista previa y vuelven a previsualizar solas; el alta del proveedor ocurre **al resolver**, con su propia ruta, no al aplicar |
| Aplicar (`importarCompras` en `servicio.ts`) | Vuelve a previsualizar con el estado fresco y llama a `importar_compra` una vez por compra (todo o nada por compra); después, las columnas de agrupador (`asignar_viaje_compras` y `aplicar_movimiento_agrupador`) y la OC (`editar_oc_compra`), cada una en su transacción. Un corte deja lo aplicado completo y reimportar completa el resto |
| Tabla «Filas con errores» | `TablaErrores` de `src/components/importador/reporte.tsx`, compartida por todos los importadores: filtro por motivo, aviso «corrige el archivo» y descarga CSV. Sin acciones por fila |
| Plantilla (`plantilla-compras.ts`) | Columnas con `AGRUPACION_MARCA`; hojas `GML`, `MARCAS`, `AGRUPACIONES`, `PROVEEDORES`, `DESTINOS`, `VIAJES`, `EMBARQUES`, `PAQUETES`; `INSTRUCCIONES` con una fila por columna |
| Límite de frecuencia (SEG 1) | `POST /api/compras/importar` está en el grupo `importacion` (120 por perfil cada 10 minutos). Cada vista previa cuenta |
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

### 2.2 Migración `08N1_autoria_marcas.sql` (número libre al construir; hoy, `0063`)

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
- **La nota de la compra nueva** lleva el resumen de las correcciones de sus filas (§3.6), si `importar_compra` guarda `p_compra.nota` (hoy se manda `null`; `backend` lo confirma en la T1). Si no la guarda, se deja fuera: no justifica tocar la función.

## 3. Contratos de API

Una sola ruta nueva, `POST /api/marcas/alta-rapida` (§3.3). El importador (`POST /api/compras/importar`) crece de forma aditiva: un campo opcional en el cuerpo (`correcciones`) y campos nuevos en el reporte. Todas las respuestas siguen siendo `{ data }` y los errores `{ error, codigo? }` de `src/lib/api/respuestas.ts`.

### 3.1 Lectura tolerante de LLEGADA y ENTREGAS (decisión 543)

**Regla general:** el flujo planifica por mes. El día exacto de llegada vive en el embarque (Ingreso CD), no en la línea. Por eso **una fecha se lee como su mes siempre que no haya dos lecturas posibles**, y la fila lleva el aviso `fecha_leida_como_mes`, que dice qué se leyó («"15/12/2026" se leyó como 2026-12»). El aviso no bloquea nada.

Lo resuelve una sola función pura, `leerMesTolerante(texto): { mes: Mes; tolerado: boolean } | null`, en `src/lib/compras/correcciones-importar.ts`. La usan `LLEGADA`, cada parte de `ENTREGAS` y la corrección por valor de `LLEGADA`.

| Lo que llega | Se lee como | Aviso |
|---|---|---|
| `2026-12` · `2026/12` | 2026-12 | No |
| `2026-12-15` · `2026/12/15` (también la celda con formato de fecha, que llega así) | 2026-12 | Sí |
| `15/12/2026` · `15-12-2026` · `15.12.2026` · `15/12/26` (día primero, como en Perú y en el resto de los importadores, regla 7 de tiendas) | 2026-12 | Sí |
| `12/2026` · `12-2026` (mes y año de cuatro cifras) | 2026-12 | Sí |
| `dic-26` · `dic 2026` · `diciembre 2026` · `Dec-26` (nombre o abreviatura del mes en castellano o inglés, con año de dos o cuatro cifras; `set` y `sep` valen igual) | 2026-12 | Sí |
| `46357` (número de serie de Excel, cinco cifras, entre 2000 y 2100) | su mes | Sí |
| `12/26`, `11/12`, `2026`, `12`, una fecha que no existe (`31/02/2026`) | **No se lee**: es ambiguo o no es un mes | — |

**`ENTREGAS`:**

- Las partes se separan con `;` o con un salto de línea dentro de la celda (Alt+Enter). La coma **no** separa: choca con los miles y los decimales.
- Cada parte se corta en su **último** `:`. Así `dic 2026:300` y `15/12/2026:300` se leen bien.
- **Una celda con una sola fecha o un solo mes y sin `:`** (`2026-12-01`, `dic-26`) se lee como **una entrega con todas las UNIDADES** en ese mes, con el aviso. Es exactamente lo que dice `LLEGADA` y no hay otra lectura posible.
- **Varias fechas sin unidades** (`2026-11-15;2026-12-01`) **sí es ambiguo** (¿cuánto llega en cada una?): da `entregas_invalidas` con el detalle «Faltan las unidades de cada mes: escribe mes:unidades (2026-11:300;2026-12:200) o corrígelo aquí.» y el editor de §4.3 se abre con esos meses y las unidades vacías.
- Lo demás no cambia: los meses repetidos se funden, hasta 24 entregas (`MAX_ENTREGAS`) y tienen que sumar `UNIDADES`.

**La huella no cambia por leer así:** `2026-12-01` y `2026-12` producen la misma entrega. Reimportar el archivo con la celda arreglada da `igual`.

### 3.2 Cuerpo de `POST /api/compras/importar`: `correcciones`

`importarComprasSchema` (y por herencia `importarComprasConAgrupadoresSchema`) suma un campo opcional. **`resoluciones_proveedor` de la 08k no cambia.**

```ts
// src/lib/compras/esquemas.ts (los tipos de dominio, en src/lib/compras/correcciones-importar.ts, puro)
export const MAX_CORRECCIONES = 2_000;

/** Dónde aplica: a todas las filas con ese texto (lote) o a una fila concreta. */
const porValor = z.strictObject({ valor: texto(1, 120) });                     // texto de la celda tal como vino (se compara normalizado)
const porFila = z.strictObject({
  fila: z.number().int().min(1).max(MAX_FILAS_IMPORTACION),                   // número de fila del reporte (1 = primera fila de datos)
  referencia: texto(0, MAX_REFERENCIA),                                       // REFERENCIA y LINEA_ORDINAL de esa fila, tal como vinieron:
  linea_ordinal: texto(0, 20),                                                //   si no coinciden, la corrección se descarta (§3.4)
});

export const correccionSchema = z.discriminatedUnion("campo", [
  // Marca: elegida o recién creada. Por valor si la celda trae texto; por fila si venía vacía.
  z.strictObject({ campo: z.literal("marca"), donde: z.union([porValor, porFila]), marca_id: uuid }),
  // Género, mundo, línea y equivalencia. Por valor = la misma combinación de textos en todas las filas.
  z.strictObject({
    campo: z.literal("gml"),
    donde: z.union([
      z.strictObject({ valor: z.strictObject({ genero: texto(0, 120), mundo: texto(0, 120), linea: texto(0, 120), equivalencia: texto(0, 120) }) }),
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
  // Viaje o embarque por código. `null` = importar esas filas sin viaje o sin embarque (sin embarque también ignora PAQUETE).
  z.strictObject({ campo: z.literal("viaje"), donde: porValor, viaje_id: uuid.nullable() }),
  z.strictObject({ campo: z.literal("embarque"), donde: porValor, embarque_id: uuid.nullable() }),
]);

// en importarComprasSchema:
correcciones: z.array(correccionSchema).max(MAX_CORRECCIONES, "Son demasiadas correcciones: corrige el archivo y vuelve a subirlo.").optional()
  .superRefine(sinRepetidas),   // una sola corrección por (campo, clave del donde): la clave es el texto normalizado (§3.4) o el número de fila
```

- **`400`** si una corrección está mal formada, si hay dos para el mismo campo y el mismo lugar («Hay dos correcciones de marca para "BRISA": deja una sola.») o si son más de 2 000. Una corrección **por fila** y otra **por valor** del mismo campo pueden convivir: **la de la fila manda** sobre esa fila.
- **Por qué `fila` lleva `referencia` y `linea_ordinal`:** el número de fila es estable mientras no cambien el archivo, la hoja ni el mapeo (la firma de la vista previa los incluye), pero si alguien vuelve a mapear columnas, la misma fila podría ser otra. Con esos dos textos el servidor comprueba que corrige la fila que la persona vio.
- **Topes:** 2 000 cubre de sobra un archivo con muchos errores repetidos (las correcciones en lote valen por todas sus filas). Un archivo con más de 2 000 errores distintos se corrige mejor en Excel.

### 3.3 Ruta nueva: `POST /api/marcas/alta-rapida`

El alta acotada de una marca para quien importa. Vive bajo `/api/marcas` para heredar las dos invalidaciones de caché (REND 1 por `marcas/**` en `RUTAS_QUE_INVALIDAN`, que obliga a envolverla en `conEpocaMaestros`, y UX 6 por el prefijo `/api/marcas` de `INVALIDACIONES`).

| | |
|---|---|
| Guard | `requireUser` (los cuatro roles: respuesta 1 de Javier). Después, `frenoDeFrecuencia("alta_rapida", perfil.id)`: grupo nuevo en `LIMITES` con **30 por perfil cada 10 minutos** (el triple de una sesión cargada; un archivo con diez marcas nuevas son diez llamadas) |
| Cuerpo | `altaRapidaMarcaSchema = z.strictObject({ nombre, agrupacion_marca_id: uuid, confirmar_parecida: z.boolean().default(false) })`. `nombre` es el de M1/M2 (normalizado: mayúsculas, sin espacios repetidos, 1 a 120). **No admite** código, tratamiento especial, nota, modalidad ni conjunto: son configuración de planificación y siguen siendo del planner en Maestros |
| Qué guarda | `nombre`, `codigo` derivado como en M2 (`derivarCodigo`), `agrupacion_marca_id`, `tratamiento_especial = false`, modalidad nula, sin conjunto, `origen = 'importador_compras'`, `perfil_id` y `usuario_nombre` de quien la crea |
| `201` | `{ data: MarcaFila }`, la misma forma de `POST /api/marcas`. Para quien no edita maestros, con `sinConfiguracionDePlanificacion` (como el `GET`) |

**Orden de las comprobaciones** (con el estado fresco de `marcas`, sin la caché de REND 1, igual que la 08k):

1. Agrupación: no existe → `404` («La agrupación de marca ya no existe.»); desactivada → `409 agrupacion_inactiva` (el mismo texto de `motivoRechazoAgrupacionDestino`).
2. **La marca ya existe** con el mismo nombre normalizado **o con el mismo código** (`aCodigo`, que quita tildes y signos: «BRISA.» y «BRÍSA» son «BRISA») → `409 marca_existente` con `{ marca: { id, nombre, agrupacion: { id, nombre }, activo } }`. La pantalla la usa directamente si está activa («BRISA ya existe (VALOR): se usará esa.») o explica que está desactivada.
3. **Marcas parecidas** (`buscarMarcasParecidas`, §5, R12) y `confirmar_parecida = false` → `409 marca_parecida` con `{ parecidas: MarcaParecidaApi[] }`. La pantalla pregunta «¿Es alguna de estas?» y solo con «No, es una marca nueva» reenvía con `confirmar_parecida = true`.
4. `insert`. Un `23505` (otra persona la creó en ese instante) se resuelve releyendo: si ya existe, `409 marca_existente` con la que quedó; si no, `409 marca_cambio` («Otra persona estaba creando marcas. Vuelve a intentarlo.»).

**Por qué una ruta aparte y no abrir `POST /api/marcas`:** `POST /api/marcas` crea con toda la configuración de planificación. Abrirlo a los cuatro roles obligaría a recortar campos por rol dentro de la misma ruta y a cambiar `tests/api.guards.*`. La ruta corta solo puede hacer lo que Javier pidió. El servidor no puede comprobar «desde el importador», así que la ruta sirve para cualquier pantalla; hoy solo el importador la ofrece. Lo que la acota es lo que acepta (nombre y agrupación), el freno de frecuencia, el aviso de parecidas y la autoría.

```ts
// src/lib/marcas/tipos-api.ts
export type MarcaParecidaApi = {
  id: string;
  nombre: string;
  codigo: string;
  agrupacion: { id: string; nombre: string };
  activo: boolean;
  /** Si la marca es de un conjunto, la cabeza con la que cuenta en el flujo («cuenta como ALFA»); si no, null. */
  cuenta_como: string | null;
  similitud: number;                       // 0 a 1, dos decimales
  motivo: "contiene" | "similar";          // «BRISA» dentro de «BRISA KIDS», o parecido por bigramas
};
```

### 3.4 Cómo se aplican las correcciones (servidor y pantalla, una sola función)

**Principio: corregir es reescribir la celda con su valor canónico y dejar que el importador de siempre haga el resto.** Lo hace una función pura, `corregirFilas(filas, correcciones, catalogo)`, en `src/lib/compras/correcciones-importar.ts` (entra en `PUROS` de `tests/compras.independencia.test.ts`). La usan el servicio antes de previsualizar y la pantalla para descargar el archivo corregido (§4.5): los dos dan lo mismo por construcción.

| Campo | Qué escribe en la fila | De dónde sale el texto |
|---|---|---|
| `marca` | `MARCA` = nombre de la marca elegida; `AGRUPACION_MARCA` = vacío | `marcas` del estado |
| `gml` | `GENERO`, `MUNDO`, `LINEA` = los nombres del nodo; `EQUIVALENCIA` = el nombre de la equivalencia o vacío | El árbol del estado |
| `llegada` | `LLEGADA` = `aaaa-mm` | El cuerpo |
| `entregas` | Una entrega: `LLEGADA` = `aaaa-mm` y `ENTREGAS` vacía. Varias: `ENTREGAS` = `aaaa-mm:u;aaaa-mm:u` y `LLEGADA` vacía | El cuerpo |
| `viaje` | `VIAJE` = código del viaje elegido, o vacío con `null` | Los agrupadores del estado |
| `embarque` | `EMBARQUE` = código del embarque elegido; con `null`, `EMBARQUE` y `PAQUETE` vacíos | Igual |

- **Por qué reescribir y no inyectar ids:** el resto del importador (clave, huella, clasificación, motivos, columnas de agrupador, avisos, exceso) no cambia ni una línea, y el archivo corregido que se descarga produce exactamente lo mismo al reimportarlo (R9). Funciona porque los nombres de marca son únicos (`marcas_nombre_uniq`), los de género, mundo y línea son únicos en su catálogo, los de equivalencia son únicos en su nodo y los códigos de viaje y embarque son únicos por tipo. R10 lo prueba.
- **Claves de comparación por valor** (las mismas que el importador usa para buscar): marca, `normalizarNombre`; GML, la cuarteta de `normalizarNombre`; LLEGADA, el texto recortado en mayúsculas; viaje y embarque, `normalizarCodigo`. **Un texto vacío nunca es lote:** treinta filas sin marca son, casi seguro, treinta productos distintos. Las celdas vacías se corrigen por fila.
- **Validez, con el estado fresco** (en cada vista previa y otra vez al aplicar):
  - la marca existe y está activa;
  - el nodo existe y está vigente; la equivalencia es de ese nodo, está activa y el nodo es GMLE (o es nula y el nodo es GML);
  - el viaje no está cancelado; el embarque no está cancelado ni recibido;
  - una corrección por fila coincide en `referencia` y `linea_ordinal` con esa fila.

  **Una corrección que no vale no se aplica**: la fila se evalúa con lo que dice el archivo. Si con eso falla, sale con el motivo nuevo **`correccion_invalida`** y un detalle que dice qué pasó («La marca elegida para "BRISA" (BRISSA) se desactivó: vuelve a elegirla.»), y vuelve a «por corregir». Es el mismo criterio que `resolucion_invalida` de la 08k.
- **Las correcciones no saltan reglas.** Una fila corregida pasa por todas las validaciones de siempre: una marca elegida que no admite lote en una fila `UNA_MARCA` da `modalidad_no_barrer`; una marca nueva en `UNA_MARCA` da `sin_reparto` (no tiene reparto aprobado); unas entregas que no suman dan `entregas_invalidas`; un embarque de otro mes da `llegada_distinta_del_embarque`.
- **Proveedores:** siguen por `resoluciones_proveedor` de la 08k, sin cambios (R22 de la 08k: claves con el nombre elegido).
- **En el servicio** (`importarCompras`): `corregirFilas` corre una vez, **antes** de `previsualizarImportacionCompras` y antes del gancho de agrupadores, que recibe las filas ya corregidas (`ganchos.evaluar({ filas: filasCorregidas, … })`). Al aplicar se repite todo con el estado fresco, como hoy.

### 3.5 Reporte: qué crece

```ts
// src/lib/compras/tipos-api.ts (aditivo)
export type CampoCorregible = "marca" | "gml" | "llegada" | "entregas" | "viaje" | "embarque";

/** Un grupo de filas con el mismo problema corregible: lote (mismo texto) o una fila. */
export type PorCorregirApi = {
  clave: string;                                // estable entre vistas previas: `${campo}|${clave normalizada o "fila:N"}`
  campo: CampoCorregible;
  donde: { valor: string | { genero: string; mundo: string; linea: string; equivalencia: string } } | { fila: number; referencia: string; linea_ordinal: string };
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
  | { campo: "embarque"; mes: Mes | null;       // el mes de las filas, si todas comparten uno
      candidatos: { id: string; codigo: string; nombre: string; mes_destino: Mes; viaje: { id: string; codigo: string } | null }[];
      crear: { codigo: string | null; fecha_ingreso_cd: string | null; viaje_id: string | null } }
);

export type CorreccionAplicadaApi = { clave: string; campo: CampoCorregible; antes: string; despues: string; filas: number };
export type CorreccionDescartadaApi = { clave: string; campo: CampoCorregible; detalle: string };

// ReporteImportacionComprasApi suma:
por_corregir: PorCorregirApi[];
correcciones: { aplicadas: CorreccionAplicadaApi[]; descartadas: CorreccionDescartadaApi[] };
// FilaOmitidaCompra suma:
tambien?: CampoCorregible[];          // otros campos corregibles que también fallan en esa fila (§3.7)
// LineaImportacionApi suma:
corregida?: CampoCorregible[];        // la línea entra gracias a estas correcciones
// MotivoOmisionCompra suma "correccion_invalida"; AvisoImportacionCompra suma "fecha_leida_como_mes" y "agrupacion_ignorada".
```

**Qué trae cada grupo para resolverse en la pantalla** (lo calcula el servidor una vez por grupo, no por fila):

| Campo | Ayudas | De dónde |
|---|---|---|
| `marca` | Hasta 5 `parecidas` (activas primero; una desactivada aparece marcada, porque es la señal más fuerte de duplicado); `existente_inactiva` si el texto es una marca desactivada; `agrupacion_del_archivo` si un archivo viejo trae `AGRUPACION_MARCA` (prellena la agrupación de la marca nueva); `tipo_linea` para avisar que una marca nueva no sirve en `UNA_MARCA` | `buscarMarcasParecidas` (§5, R12) |
| `gml` | Lo que sí se reconoció (prellena la cascada) y hasta 5 nodos sugeridos | El núcleo de puntuación de `src/lib/ventas/sugerir-mapeo.ts` (`similitud`, `crearSugeridor`). Si su tipo de estado no calza con el de compras, se extrae la puntuación a una función común sin cambiar lo que devuelve M5 (sus pruebas quedan intactas) |
| `llegada` | `sugerencia`: lo que `leerMesTolerante` alcanzó a entender, si algo (nunca se aplica sola) | §3.1 |
| `entregas` | Los textos originales de LLEGADA y ENTREGAS, las UNIDADES de la fila y una propuesta: los meses que se pudieron leer, con las unidades que se pudieron leer o vacías | §3.1 |
| `viaje` | Códigos parecidos (`similitud` sobre el código, hasta 5, sin cancelados) y la propuesta de alta: el código del archivo si cumple `^[A-Z0-9-]{1,30}$` (si no, vacío y se numera solo) y la fecha de inicio (el primer día del mes del código si tiene forma `aamm##`; si no, la menor `FECHA_COMPRA` de esas filas) | `agrupadores` del estado |
| `embarque` | Hasta 5 candidatos **del mismo mes de destino** que las filas (los que harían entrar las filas) y la propuesta de alta: código del archivo si es válido, Ingreso CD el día 15 del mes de las filas (si comparten uno) y el viaje de las filas (si comparten uno) | Igual |

**Agrupación de los grupos:** uno por (campo, clave normalizada) para los lotes y uno por fila para lo que va por fila. El embarque agrupa por (código, mes de la fila): «EMB-PRUEBA» con filas de noviembre y de diciembre son dos grupos, porque no los resuelve el mismo embarque.

### 3.6 `AGRUPACION_MARCA`: fuera de la plantilla, aceptada en archivos viejos (decisión 542)

- **La plantilla ya no la trae** (§4.7). `CAMPOS_COMPRAS` conserva el campo `agrupacion_marca` con sus alias, así que un archivo viejo la mapea solo.
- **Las dos llenas ya no es un error:** **manda `MARCA`**. Si la agrupación del archivo es la de la marca, no pasa nada. Si es otra, la fila entra con la agrupación de la marca y el aviso `agrupacion_ignorada` («La fila dice MID VALUE, pero BRISSA es VALOR: se usa la de la marca.»). `marca_y_agrupacion` queda en el tipo por compatibilidad de reportes viejos y **ya no se emite** (R7).
- **Solo `AGRUPACION_MARCA`, sin `MARCA`** (línea «por agrupación, sin marca»): sigue como hoy, en archivos que la traen. La plantilla nueva no la ofrece y el corrector tampoco (§7). Sigue disponible en «Nueva compra».
- **Una marca desconocida con `AGRUPACION_MARCA` en la fila:** esa agrupación prellena el alta de la marca nueva (`agrupacion_del_archivo`).

### 3.7 Varios problemas en una fila

`procesarFila` sigue devolviendo la primera falla (`motivo` de la omitida). Además, para las filas omitidas, una función pura `diagnosticarCorregibles(fila, estado)` revisa **cada familia corregible por separado**: marca, GML, llegada o entregas, y si los códigos de viaje y embarque existen. Lo que encuentre, además del motivo principal, va en `tambien` y abre sus grupos en `por_corregir`. Así la persona corrige la marca y las entregas de una fila en una sola pasada, sin esperar a que la segunda aparezca después de corregir la primera.

`llegada_distinta_del_embarque` y `entregas_con_embarque` solo se pueden diagnosticar con entregas válidas: si las entregas también fallan, aparecen después de corregirlas. La prueba R11 asegura que el diagnóstico nunca contradice a `procesarFila`: si `procesarFila` falla por un campo, el diagnóstico lo encuentra; y una fila sin fallas no tiene diagnóstico.

### 3.8 Motivos que se corrigen en pantalla y con qué control

| Control | Motivos | Lote o fila |
|---|---|---|
| **Marca** | `marca_desconocida`, `marca_inactiva`, `sin_marca_ni_agrupacion`, `agrupacion_desconocida` (archivo viejo sin marca) | Lote por el texto de `MARCA`; por fila si `MARCA` viene vacía |
| **Género, mundo y línea** | `gml_requerido`, `genero_vacio`, `genero_desconocido`, `genero_inactivo`, `mundo_vacio`, `mundo_desconocido`, `mundo_inactivo`, `linea_vacia`, `linea_desconocida`, `linea_inactiva`, `gml_inexistente`, `gml_inactivo`, `equivalencia_desconocida`, `equivalencia_requiere_gmle`, `equivalencia_de_otro_nodo` | Lote por la combinación de textos; por fila si las tres vienen vacías |
| **Llegada** | `llegada_invalida` con texto en `LLEGADA` y `ENTREGAS` vacía | Lote por el texto de `LLEGADA` |
| **Entregas** | `entregas_invalidas`; `llegada_invalida` (también con `LLEGADA` vacía); `entregas_con_embarque` | Por fila |
| **Viaje** | `viaje_desconocido`, `viaje_cancelado` | Lote por código |
| **Embarque** | `embarque_desconocido`, `embarque_no_editable`, `llegada_distinta_del_embarque`, `entregas_con_embarque` | Lote por (código, mes) |
| **Proveedor** | `proveedor_no_registrado`, `proveedor_sin_contacto`, `resolucion_invalida` | El bloque de la 08k, sin cambios |
| **Corrección que dejó de valer** | `correccion_invalida` | El control del campo que la tenía |

**Los demás motivos** (referencia, fecha de compra, unidades, costo, tallas, moneda, destino, alcance, cabecera, compra con OC o en aprobación, línea cambiada, paquete…) siguen como hoy: se corrigen en el archivo, y la fila lo dice («Corrígelo en el archivo»). Son errores de dato del comprador, no de catálogo; un selector no los arregla mejor que Excel (§7).

### 3.9 Errores y mensajes nuevos

| Dónde | Código | HTTP | Mensaje |
|---|---|---|---|
| Alta rápida | `marca_existente` | 409 | «BRISA ya existe (VALOR): se usará esa.» · desactivada: «BRISA existe pero está desactivada. Elige otra marca o pide a un planner que la reactive.» |
| Alta rápida | `marca_parecida` | 409 | «Hay marcas parecidas. ¿Es alguna de estas?» |
| Alta rápida | `agrupacion_inactiva` | 409 | El de `motivoRechazoAgrupacionDestino` |
| Alta rápida | `marca_cambio` | 409 | «Otra persona estaba creando marcas. Vuelve a intentarlo.» |
| Alta rápida | `demasiadas_solicitudes` | 429 | El de SEG 1, con `Retry-After` |
| Importador | — | 400 | «Hay dos correcciones de marca para "BRISA": deja una sola.» · «Son demasiadas correcciones: corrige el archivo y vuelve a subirlo.» |
| Omisión | `correccion_invalida` | — | «La marca elegida para "BRISA" (BRISSA) se desactivó: vuelve a elegirla.» · «El embarque elegido para "EMB-PRUEBA" se canceló: elige otro.» · «La corrección de la fila 12 no coincide con su referencia y su línea: vuelve a corregirla.» |
| Aviso | `fecha_leida_como_mes` | — | «"15/12/2026" se leyó como 2026-12.» |
| Aviso | `agrupacion_ignorada` | — | «La fila dice MID VALUE, pero BRISSA es VALOR: se usa la de la marca.» |

Todos van en `ETIQUETA_MOTIVO_OMISION_COMPRA` y en las etiquetas de avisos (el `Record` obliga a cubrirlos).

### 3.10 Guardas, permisos, cachés y frontera

- **`POST /api/compras/importar`:** sin cambios de guard (`requireUser` y `puedeImportar`; la carga inicial, solo admin con motivo). Las correcciones no dan ningún permiso nuevo: solo eligen entre lo que ya existe.
- **Crear marca:** los cuatro roles (§3.3). **Crear viaje y embarque:** los cuatro roles, por sus rutas de siempre; el responsable del viaje tiene que ser comprador, admin o gerente activo (`409 responsable_no_asignable` si un planner se pone a sí mismo, como hoy).
- **Caché de la pestaña (UX 6):** el alta rápida cae en el prefijo `/api/marcas` de `INVALIDACIONES` (vence `marcas` y `agrupaciones_marca`). `/api/compras/importar` sigue en `RUTAS_SIN_CATALOGO`: no crea marcas. `tests/ux6.cache-catalogos.test.ts` no cambia de lista.
- **Caché en proceso (REND 1):** la ruta nueva va envuelta en `conEpocaMaestros` (P3a la exige por estar bajo `marcas/**`).
- **`FRONTERA_CONTACTO` (08k):** no cambia. No hay rutas nuevas en `src/app/api/compras/**`, y el importador ya está «dentro».
- **`tests/api.guards.*`:** suma `POST /api/marcas/alta-rapida` con `requireUser`. Las demás no cambian.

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
>    - **LLEGADA**, si llega todo junto: el mes, `2026-12`. También sirve una fecha (`2026-12-15`, `15/12/2026`, `dic-26`): se toma su mes.
>    - **ENTREGAS**, si llega en partes: `mes:unidades` separados por punto y coma, `2026-11:300;2026-12:200`. Las partes suman UNIDADES. Una sola fecha sin unidades (`2026-12-01`) se lee como «todo en ese mes».
>    - Ojo: si escribes `2026-12` en Excel, Excel lo cambia a la fecha 1-dic-2026. Se acepta igual. Para que no pase, pon esas columnas en formato Texto antes de escribir.
> 9. **COSTO_UNITARIO**: con punto o coma decimal (`38` o `38,50`), en la MONEDA de la compra (`PEN` o `USD`; vacío = `PEN`).
> 10. **TALLAS**: `centrales`, `extremas` o `ambas` (vacío = ambas). **DESTINO**: `CD` (o vacío), `DIRECTO` o el código de una tienda (hoja DESTINOS).
> 11. **VIAJE, EMBARQUE y PAQUETE**: los códigos de las hojas VIAJES, EMBARQUES y PAQUETES. Con EMBARQUE, la línea lleva una sola entrega y su mes es el de ingreso al stock del embarque. Si el código no existe, al previsualizar eliges uno, lo creas ahí mismo o importas sin él.
> 12. **OC**: el número de la orden de compra, igual en todas las filas de la compra. Vacía no borra la OC que ya tiene.
> 13. **Si algo sale mal**, no vuelvas a Excel: en «Filas con errores» cada fila trae cómo corregirla. Si el mismo error se repite en varias filas (la misma marca, el mismo género, mundo y línea, el mismo código), se corrige una vez para todas. Al final puedes descargar el archivo ya corregido.

### 4.2 La vista previa: «Por corregir» y «Filas con errores»

Orden de la vista previa (`importar-compras.tsx`):

1. Resumen, como hoy, con una línea nueva: «12 filas con errores: **10 se corrigen aquí** (en 4 correcciones) y 2 hay que corregirlas en el archivo.»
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
5. Lo demás del reporte (compras, líneas, avisos, OC, agrupadores), como hoy. La tabla de líneas marca «corregida» en las que entran gracias a una corrección.

**«Aplicar»** sigue habilitado aunque queden filas por corregir: esas filas no entran, como cualquier omisión. El botón dice cuántas quedan fuera en total («Aplicar · 2 filas quedan fuera»), sumando las de proveedores (08k) y las demás.

### 4.3 Un control por campo

Todos se abren en un `Modal` (pantalla completa en el celular, `pantallaCompleta` y `enPortal` de la 08k, porque varios montan formularios propios). Arriba dicen a qué filas aplican («Fila 1 · Textiles del Sur · PO-5001 · línea 1», o «30 filas con la marca "BRISA"») y lo que trae el archivo. Al confirmar, guardan la corrección en memoria, cierran y la vista previa se rehace sola (§4.5).

**Marca** (`corrector-marca.tsx`):

- **«¿Es alguna de estas?»**: las `parecidas` como opciones, con su agrupación y, si es de un conjunto, «cuenta como ALFA». Una desactivada aparece marcada y no se puede elegir («desactivada: pide a un planner que la reactive»).
- **«Buscar otra marca…»**: buscador sobre las marcas activas, con su agrupación al lado. Sale de la caché de catálogos de la pestaña (UX 6), sin otra petición. En filas `UNA_MARCA`, las marcas que no admiten lote aparecen con «no admite UNA_MARCA».
- **«Crear "BRISA"»**: el alta corta (`dialogo-alta-marca.tsx`):
  - el nombre, prellenado con el del archivo y editable (para corregir el tipeo);
  - la **agrupación de marca, obligatoria**, como cinco opciones (radio) con el nombre de cada una. Sin opción elegida de antemano, salvo que el archivo viejo traiga `AGRUPACION_MARCA` en esas filas;
  - ayuda: «La agrupación decide en qué nivel de precio cuenta la marca en el flujo. Un planner la puede cambiar después en Maestros.»;
  - si alguna de las filas es `UNA_MARCA`, el aviso: «Una marca nueva no tiene reparto aprobado: sus filas UNA_MARCA no entrarán hasta que un planner lo apruebe en Marcas al barrer. Las filas ESPECIFICA entran igual.»;
  - **[Crear marca]** manda `POST /api/marcas/alta-rapida`. Con `409 marca_existente` activa, la usa y lo dice. Con `409 marca_parecida`, muestra la lista dentro del mismo diálogo: elegir una, o [No, es una marca nueva], que reenvía con `confirmar_parecida`.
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
- Con embarque en la fila (`entregas_con_embarque`), el editor admite un solo mes y lo dice: «Con embarque, la línea lleva una sola entrega.»

**Viaje** (`corrector-viaje.tsx`):

- Los `parecidos` como opciones y un selector de los demás viajes no cancelados (los cerrados se aceptan con su aviso, decisión 95).
- **[Nuevo viaje]** abre `ModalViaje` con los datos prellenados: el código del archivo si es válido, el nombre igual al código, la fecha de inicio de `crear.fecha_inicio`, quien importa como responsable si es asignable y la nota «Creado al importar <archivo>». `ModalViaje` gana una prop `inicial` (opcional) para el prellenado. Todo es editable y guarda con su `POST` de siempre.
- **[Importar sin viaje]**: corrección con `viaje_id: null`.

**Embarque** (`corrector-embarque.tsx`):

- Los `candidatos` del mes de las filas y un selector de los demás embarques asignables, con su mes de destino.
- **[Nuevo embarque]** abre `ModalEmbarque` con: el código del archivo si es válido, el nombre igual al código, el Ingreso CD el día 15 del mes de las filas, el viaje de las filas, tipo importación y la nota. `ModalEmbarque` gana la misma prop `inicial` y una prop `mesRequerido`. Con ella, el modal avisa si las fechas dejan el ingreso al stock fuera de ese mes: «Las 12 filas llegan en 2026-12: el ingreso al stock tiene que caer en ese mes o no entrarán.» Avisa, no impide: el embarque puede ser de verdad de otro mes.
- **[Importar sin embarque]**: corrección con `embarque_id: null` (también ignora `PAQUETE`).
- Con `llegada_distinta_del_embarque`, el control ofrece además «o cambia el mes de las filas» y abre el editor de entregas de cada una.

### 4.4 Corrección en lote

- **Una corrección por valor vale para todas las filas con ese texto**, también las que no se ven en pantalla por el filtro. La tarjeta y el control dicen cuántas son.
- **«Solo esta fila»**: en la tabla, el control de una fila de lote ofrece «Corregir solo esta fila», que crea una corrección por fila. Esa manda sobre la del lote. Sirve cuando un mismo texto mal escrito quería decir dos cosas.
- **Quitar una corrección** devuelve las filas a lo que dice el archivo.
- La cuenta de «Por corregir» baja con cada corrección. Cuando no queda nada: «No queda nada por corregir aquí.»

### 4.5 Volver a previsualizar, firma, foco, salida y archivo corregido

- **Estado en memoria.** `use-importar-compras.ts` guarda una sola lista de correcciones que también incluye las de proveedor (`ResolucionImportacion` se generaliza a una unión con `campo: "proveedor" | CampoCorregible`). Al enviar, las de proveedor van en `resoluciones_proveedor` (sin cambiar la 08k) y las demás en `correcciones`. **La firma de la vista previa incluye todas** (`firmaCorrecciones`, ordenada y canónica): cambiar una obliga a previsualizar de nuevo antes de aplicar.
- **Re-previsualización automática con espera.** Cada corrección pide una vista previa nueva, pero con 800 ms de espera: si llegan varias seguidas, va una sola petición. Si llega otra corrección mientras una vista previa está en vuelo, solo se pinta la respuesta de la más reciente (las anteriores se descartan al llegar). Así una sesión de correcciones queda muy por debajo del tope de 120 vistas previas cada 10 minutos. Si igual llega el `429`, el mensaje de SEG 1 se muestra en el recuadro de error del importador, con su espera.
- **Foco.** Tras cada corrección, el foco sigue el patrón de la 08k (`accionFocoImportador`, generalizado de proveedores a grupos): mientras recalcula, al contenedor estable de la vista previa; al volver, a la siguiente tarjeta de «Por corregir» o a la siguiente fila con «Corregir» en la tabla (`siguientePorResolver` sobre las claves de grupo).
- **Aviso al salir.** Con correcciones hechas y sin aplicar, salir de la pantalla pregunta antes (`use-guardia-salida.ts`): «Tienes 4 correcciones sin aplicar. Si sales, se pierden.»
- **«Descargar archivo corregido»** (nuevo, en la vista previa y después de aplicar):
  - arma un `.xlsx` con las mismas columnas del archivo subido y las celdas reescritas por `corregirFilas` (la misma función del servidor, §3.4). Los proveedores resueltos van con el nombre elegido;
  - suma una columna final `CORRECCIONES` que dice qué cambió en cada fila («MARCA: BRISA → BRISSA; ENTREGAS: 2026-12-01 → 2026-12:500»). El importador la ignora: no está en `CAMPOS_COMPRAS`;
  - los textos que vienen de la base van con `celdaSegura` (B4);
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
- **Formato Texto en LLEGADA y ENTREGAS:** la hoja `COMPRAS` sale con esas dos columnas en formato Texto (`z: "@"` en SheetJS), para que Excel no convierta `2026-12` en fecha. Si SheetJS no lo conserva en la descarga, basta con lo que dice el punto 8 de la guía y la lectura tolerante.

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

## 5. Reglas de negocio (cada una con su prueba en vitest)

### 5.0 Datos de prueba

| Dato | Dónde | Para qué |
|---|---|---|
| Marcas «BRISSA» (VALOR), «BRISA KIDS» (MID VALUE), «BRISOL» (desactivada) | Ayudante nuevo `sembrarMarcasParecidas()` en las pruebas nuevas, no en la siembra base (no cambian los conteos de las pruebas que existen) | Parecidas, `contiene`, desactivada |
| «ALFA» y su conjunto | Fixtures de compras que ya existen | Positivo y «cuenta como» |
| Viaje «261201» y embarque «EMB-261201» con ingreso al stock en 2026-12 | `tests/agrupadores.fake-db.ts` o el ayudante nuevo | Candidatos del mismo mes |
| Proveedores «Proveedor Norte», «Feria Sur», «Taller Lima Centro» | Fixtures de la 08k, ya con contacto válido | Que la regla del contacto no interfiera |
| Archivo de ejemplo (`tests/fixtures/compras-08n.ts`) | Nuevo | Fila 1: «Proveedor Norte», PO-5001, MARCA «BRISA». Fila 2: «Feria Sur», PO-5002, ENTREGAS «2026-12-01», 500 u. Filas 3 a 32: «Proveedor Norte», PO-5003, líneas 1 a 30, MARCA «BRISA». Fila 33: MUNDO «URBNO». Fila 34: EMBARQUE «EMB-NUEVO». Fila 35: LLEGADA «diciembre». Fila 36: ENTREGAS «2026-11-15;2026-12-01». Fila 37: MARCA y AGRUPACION_MARCA distintas |

Archivos de prueba previstos: `tests/compras.correcciones.test.ts` (puras: `leerMesTolerante`, `corregirFilas`, `diagnosticarCorregibles`, agrupación de `por_corregir`), `tests/compras.importar.correcciones.handlers.test.ts` (de punta a punta por `POST /api/compras/importar` con el fake DB), `tests/marcas.alta-rapida.handlers.test.ts`, `tests/marcas.parecidas.test.ts`, `tests/compras.plantilla.test.ts` (ampliada), `tests/compras.guia-importar.test.ts` y las de pantalla de §8.

### 5.1 Reglas

1. **R1 · Mes tolerante** (puras). `leerMesTolerante` devuelve el mes y `tolerado` para cada fila de la tabla de §3.1, y `null` para `12/26`, `11/12`, `2026`, `12`, `31/02/2026`, `abc` y vacío. `2026-12` no es `tolerado`; `2026-12-15`, sí.
2. **R2 · ENTREGAS tolerante** (puras y por la ruta). La fila 2 del archivo de ejemplo entra con una entrega `2026-12: 500` y el aviso `fecha_leida_como_mes`. `dic 2026:300;2027-01:200` se lee bien (corte en el último `:`). Un salto de línea separa partes; la coma no. La fila 36 sale con `entregas_invalidas` y el detalle de «faltan las unidades»; su grupo trae la `sugerencia` con los dos meses y las unidades nulas.
3. **R3 · La huella no cambia por tolerar.** La misma línea con ENTREGAS `2026-12-01` y con `2026-12:500` da la misma `huella_importacion`. Reimportar una con la otra da `igual`.
4. **R4 · Corrección de marca en lote** (por la ruta). Con `correcciones = [{ campo: "marca", donde: { valor: "brisa " }, marca_id: <BRISSA> }]`, las filas 1 y 3 a 32 (31 filas) entran con BRISSA; `correcciones.aplicadas` trae una entrada con `filas: 31`. Una corrección por fila de la fila 5 hacia «ALFA» manda sobre la del lote solo en esa fila.
5. **R5 · Correcciones de GML, llegada, entregas, viaje y embarque** (por la ruta, una prueba por campo):
   - la fila 33 con `gml` hacia HOMBRE · URBANO · DENIM entra;
   - la fila 35 con `llegada` hacia 2026-12 entra con una entrega de todas sus unidades;
   - la fila 36 con `entregas` `[2026-11: 300, 2026-12: 200]` entra; con `[2026-11: 300]` sale con `entregas_invalidas` («suman 300 y la línea es de 500»);
   - la fila 34 con `embarque` hacia «EMB-261201» entra y se asigna al aplicar; con `embarque_id: null` entra sin embarque y sin paquete;
   - un `viaje` hacia «261201» asigna el viaje a la compra al aplicar.
6. **R6 · Validez y `correccion_invalida`.** Una corrección de marca hacia una marca desactivada (o que no existe), de GML hacia un nodo no vigente o con una equivalencia de otro nodo, de embarque hacia uno cancelado o recibido, o por fila con `referencia` o `linea_ordinal` que no coinciden, **no se aplica**. La fila sale con `correccion_invalida` y el detalle de §3.9, vuelve a `por_corregir` y la corrección aparece en `correcciones.descartadas`.
7. **R7 · `AGRUPACION_MARCA`, compatibilidad.** La fila 37 (BRISSA con MID VALUE en la columna) **entra** con la agrupación de BRISSA y el aviso `agrupacion_ignorada`. Con la agrupación igual a la de la marca, sin aviso. Solo `AGRUPACION_MARCA` sin `MARCA` en `ESPECIFICA`: igual que hoy. Ningún reporte emite `marca_y_agrupacion`.
8. **R8 · Las correcciones no saltan reglas.** Una marca elegida que no admite lote en una fila `UNA_MARCA` da `modalidad_no_barrer`. Una marca recién creada en una fila `UNA_MARCA` da `sin_reparto`. Un embarque de otro mes da `llegada_distinta_del_embarque`. Una fila corregida que repite la clave de otra da `linea_repetida`.
9. **R9 · Corregir en pantalla = corregir el archivo.** Para cada caso de R4 y R5, `corregirFilas` aplicado a las filas y reimportado sin correcciones da **el mismo reporte** (mismas compras, líneas, huellas, claves y omisiones) que importar las filas originales con las correcciones. Es la prueba de que la descarga del archivo corregido (§4.5) y el servidor coinciden.
10. **R10 · La reescritura es inequívoca.** Con el estado de los fixtures, el nombre de cada marca, la cuarteta de nombres de cada nodo y equivalencia y el código de cada viaje y embarque se resuelven de vuelta al mismo id con las búsquedas del importador. Si una prueba siembra dos marcas que la búsqueda no distingue, la prueba falla (red contra un cambio futuro de unicidad).
11. **R11 · Diagnóstico de varios problemas** (puras). Una fila con MARCA «BRISA» y ENTREGAS «2026-11-15;2026-12-01» sale con `motivo = marca_desconocida` y `tambien = ["entregas"]`, y aparece en los dos grupos. Sobre todas las filas del archivo de ejemplo y de los fixtures de compras: si `procesarFila` falla por un motivo corregible, `diagnosticarCorregibles` incluye ese campo; una fila sin fallas no tiene diagnóstico.
12. **R12 · Marcas parecidas** (puras, `buscarMarcasParecidas` en `src/lib/marcas/parecidas.ts`). Para «BRISA»: BRISSA (`similar`, ≥ 0,75), BRISA KIDS (`contiene`) y BRISOL desactivada marcada; nunca más de 5; activas primero, después por similitud y por nombre. «ALFA» no trae a «BRISSA». La comparación es sobre `aCodigo` (sin tildes ni signos). Umbral `UMBRAL_MARCA_PARECIDA = 0.75` en `src/lib/marcas/constantes.ts` (o donde `backend` las agrupe).
13. **R13 · Alta rápida de marca** (handler):
    - los cuatro roles crean «BRISA NUEVA» con VALOR y `confirmar_parecida` → `201`, `origen = 'importador_compras'`, `perfil_id` y `usuario_nombre` de quien la creó, `tratamiento_especial = false`, modalidad nula, código derivado;
    - «BRISA» sin `confirmar_parecida` → `409 marca_parecida` con BRISSA y BRISA KIDS; con `confirmar_parecida` → `201`;
    - «brissa», «BRÍSSA» o «BRISSA.» → `409 marca_existente` con BRISSA; «BRISOL» → `409 marca_existente` con `activo: false`;
    - agrupación inexistente → `404`; desactivada → `409 agrupacion_inactiva`;
    - un cuerpo con `codigo`, `tratamiento_especial` o `modalidad_tratamiento` → `400` (estricto);
    - el comprador recibe la fila sin configuración de planificación;
    - el `23505` simulado se traduce en `409 marca_existente` (o `marca_cambio` si no aparece);
    - la llamada 31 en 10 minutos → `429` con `Retry-After`;
    - la ruta está envuelta en `conEpocaMaestros` (P3a) y su escritura sube la época.
14. **R14 · Autoría en los tres caminos de siempre.** `POST /api/marcas` y `POST /api/marcas/importar` guardan `origen = 'maestros'` con autor; `POST /api/ventas/marcas-nuevas`, `carga_venta` con autor. `PATCH /api/marcas/[id]` no cambia ninguna de las tres columnas.
15. **R15 · Contrato del cuerpo.** Dos correcciones del mismo campo y el mismo valor (sin distinguir mayúsculas ni espacios de los bordes, según la clave de §3.4) → `400`; dos por la misma fila y el mismo campo → `400`; una por fila y una por valor del mismo campo → válidas. 2 001 correcciones → `400`. `entregas` por valor o `llegada` por fila → `400`. Una clave desconocida → `400`.
16. **R16 · Una sola guía.** El texto de `guia-importar.ts` aparece igual en la hoja INSTRUCCIONES y en el plegable de la pantalla; menciona MARCA sin agrupación, las dos formas de LLEGADA y ENTREGAS y el aviso del formato de Excel. No contiene «M8».
17. **R17 · Plantilla.** `COMPRAS` no trae `AGRUPACION_MARCA`; no hay hoja `AGRUPACIONES`; `MARCAS` trae «AGRUPACIÓN DE LA MARCA (informativa)»; INSTRUCCIONES ya no dice «Marca o agrupación» ni «el código tiene que existir». Un archivo con la columna `AGRUPACION_MARCA` se mapea solo (`detectarMapeo`).
18. **R18 · Aplicar vuelve a validar.** Previsualizar con una corrección de marca válida; desactivar la marca en el fake DB; aplicar → esas filas salen con `correccion_invalida`, `importar_compra` no se llama para su compra y las demás compras se aplican. Lo inverso (crear la marca entre la vista previa y aplicar, para una fila sin corregir cuyo texto ahora existe) hace entrar la fila, y `compararAplicadoConPrevisto` lo dice.
19. **R19 · Nada se crea al aplicar.** Con correcciones hacia marca, viaje y embarque ya existentes, aplicar no inserta en `marcas`, `compra_viajes` ni `compra_embarques` (fake DB): solo llama a `importar_compra`, a las funciones de agrupador y a `editar_oc_compra`, en el orden de hoy.
20. **R20 · La 08k no cambia.** Las pruebas de `resoluciones_proveedor` (R7 a R9 y R20 a R22 de la 08k) siguen verdes sin tocarlas. Con correcciones y resoluciones a la vez, cada una hace lo suyo.
21. **R21 · Grupos de `por_corregir`.** Las 31 filas de «BRISA» forman un grupo con `filas` ordenadas; las celdas vacías forman un grupo por fila; el embarque agrupa por (código, mes); `clave` es estable entre dos vistas previas del mismo archivo. Las `parecidas` y `sugerencias` se calculan una vez por grupo (prueba con un espía que cuenta llamadas).
22. **R22 · El gancho de agrupadores recibe las filas corregidas.** Con una corrección de embarque, `ganchos.evaluar` recibe `EMBARQUE` ya reescrito (espía).
23. **R23 · Pantalla** (`tests/compras.pantalla.importar-correcciones.test.ts`, con las funciones puras de `vista-importar.ts`):
    - `firmaCorrecciones` cambia al poner, cambiar o quitar una corrección y no depende del orden;
    - `cuerpoImportar` manda las de proveedor en `resoluciones_proveedor` y las demás en `correcciones`;
    - el texto del resumen («12 filas con errores: 10 se corrigen aquí (en 4 correcciones) y 2 hay que corregirlas en el archivo.») y el del botón «Aplicar · 2 filas quedan fuera»;
    - el editor de entregas: la suma, [Repartir en partes iguales] (el resto al primero) y el `aria-disabled` mientras no cuadra;
    - la espera de 800 ms junta tres correcciones seguidas en una sola vista previa, y una respuesta vieja que llega tarde no se pinta;
    - el aviso de salida aparece con correcciones sin aplicar;
    - `libroCorregido` produce las celdas de `corregirFilas` más la columna `CORRECCIONES`, con `celdaSegura`.
24. **R24 · Sin escrituras fuera de lugar** (estáticas). `correcciones-importar.ts` y `parecidas.ts` están en `PUROS`. Fuera de `src/app/api/marcas/**` y de `ventas/marcas-nuevas`, nadie escribe en `marcas`. La ruta nueva figura en `tests/api.guards.*` con `requireUser`.

## 6. Criterios de aceptación / hito de prueba

### 6.1 Automático (antes de cada commit)

- `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- R1 a R24 en verde. Las pruebas del importador que ya existen siguen verdes sin cambiar lo que prueban. Las únicas que cambian su expectativa son las que esperaban `marca_y_agrupacion` y las de la plantilla que contaban `AGRUPACION_MARCA` o la hoja `AGRUPACIONES` (§8).
- La `08N1` validada en local en dos pasadas (`scripts/validar-migraciones-local.sh`), su humo en verde, aplicada en Vector2 con el MCP antes del código y registrada en `migraciones_aplicadas`; tipos regenerados.
- `qa` recorre §6.2 en local con datos sintéticos. `seguridad` (sonnet) revisa: el alta rápida (estricta, con freno, autoría, sin configuración de planificación para el comprador), que las correcciones no den permisos nuevos ni salten la regla del comprador sobre borradores ajenos, la descarga con `celdaSegura` y que el reporte no saque datos de contacto. `pruebas` (haiku) entrega su informe.

### 6.2 Hito con Javier: sección **BH** de `docs/pruebas/cowork-checklist.md`

**El hito escribe en producción. Todo lo creado lleva «PRUEBA 08N»** (en la referencia de las compras y en el nombre de la marca, el viaje y el embarque) **y se limpia al final** (paso 14).

**Prerrequisitos:** la versión publicada; el admin A y el comprador C1; un archivo de prueba armado a partir de la plantilla nueva con proveedores reales **con contacto**, referencias «PRUEBA-08N-1» a «PRUEBA-08N-4», y estos errores a propósito:

- una marca mal escrita repetida en 10 filas (por ejemplo, una marca real con una letra de más);
- una marca que no existe: «PRUEBA 08N MARCA»;
- una fila con ENTREGAS escrita como fecha en Excel (`2026-12` que Excel convirtió en fecha);
- una fila con dos fechas en ENTREGAS y sin unidades;
- una fila con el mundo mal escrito;
- tres filas con un EMBARQUE que no existe: «PRUEBA-08N-EMB»;
- una fila con un error que no se corrige en pantalla (unidades «1,500»).

**Pasos:**

1. **Versión.** El pie del menú dice la versión de esta entrega (`0.39.0 · Importador` si la 08m salió antes).
2. **Plantilla.** «Descargar plantilla»: la hoja COMPRAS ya no trae AGRUPACION_MARCA ni hay hoja AGRUPACIONES; INSTRUCCIONES empieza con «Cómo llenar el archivo» y dice que la agrupación sale de la marca y cómo escribir LLEGADA y ENTREGAS.
3. **La guía en pantalla.** En el importador, «¿Cómo lleno el archivo?» muestra el mismo texto.
4. **Subo el archivo (C1).** La fila con la fecha de Excel en ENTREGAS **ya no es un error**: entra con el aviso «se leyó como 2026-12». El resumen dice cuántas filas se corrigen aquí y cuántas en el archivo. La fila de «1,500» dice «Corrígelo en el archivo».
5. **Marca en lote.** «Por corregir» muestra la marca mal escrita con 10 filas y «¿Es alguna de estas?» ofrece la correcta, con su agrupación. La elijo: la vista previa se rehace sola, sin volver a elegir el archivo, y las 10 filas entran.
6. **Marca nueva.** En «PRUEBA 08N MARCA», «Crear»: me pide el nombre y la agrupación (sin ninguna elegida de antemano). Si me avisa de parecidas, digo «No, es una marca nueva». Se crea y la fila entra.
7. **Entregas.** En la fila de dos fechas, «Editar entregas» trae los dos meses; pongo las unidades; mientras no suman, no me deja usar; con «Repartir en partes iguales» cuadra; la uso y la fila entra.
8. **GML.** En la fila del mundo mal escrito, la cascada viene con el género puesto y una sugerencia con el mundo correcto; la toco y la fila entra.
9. **Embarque nuevo.** En «PRUEBA-08N-EMB» (3 filas), «Nuevo embarque» abre el formulario de siempre con el código, el Ingreso CD el 15 del mes de las filas y el aviso del mes; lo creo y las 3 filas entran con ese embarque.
10. **Archivo corregido.** «Descargar archivo corregido»: el Excel trae la marca correcta, la nueva, las entregas, el mundo y el embarque reescritos, y la columna CORRECCIONES dice qué cambió.
11. **Aplicar.** «Aplicar · 1 fila queda fuera» (la de «1,500»). Aplico: entran las compras **como borradores**; el reporte lista las correcciones aplicadas. En Compras, las líneas tienen la marca, el GML y las entregas corregidos, y el embarque nuevo tiene sus 3 líneas.
12. **Sin duplicados.** Subo el archivo corregido del paso 10 y **previsualizo**: todo sale «igual» (y la fila de «1,500» sigue omitida). No aplico.
13. **Maestros (A).** En Maestros › Marcas, el chip «Creadas al importar» muestra «PRUEBA 08N MARCA» con «C1 · hoy». Le cambio la agrupación y vuelve a la de antes.
14. **Celular, con la app instalada.** Pasos 5, 7 y 9: las tarjetas, los correctores a pantalla completa, el editor de entregas con teclado numérico y el formulario de embarque se ven y se tocan bien, sin salir de la app.
15. **Limpieza (A).** Desestimo los borradores «PRUEBA-08N-n», cancelo el embarque «PRUEBA-08N-EMB» y elimino la marca «PRUEBA 08N MARCA» (ya sin compras vivas). Si no se deja eliminar porque las compras desestimadas la siguen referenciando, la desactivo.

## 7. Fuera de alcance

| Queda fuera | Por qué | Cuándo |
|---|---|---|
| Recordar correcciones entre importaciones (alias de marca, mapeo de GML como el de M5) | Javier pidió corregir y agilizar, no aprender alias. El archivo corregido que se descarga cumple ese papel sin tabla nueva. Lo mismo dejó fuera la 08k con los proveedores | Si el mismo error se repite archivo tras archivo |
| Corregir en pantalla los demás motivos (referencia, fecha de compra, unidades, costo, tallas, moneda, destino, alcance, OC, paquete) | Son errores del dato, no de catálogo. Un campo de texto en pantalla no corrige mejor que Excel, y algunos cambian la clave de la línea | Si Javier lo pide, empezando por destino y tallas, que son catálogos chicos |
| Crear géneros, mundos, líneas o equivalencias desde el importador | Decisión del 2026-10-02; el árbol es del planner | No previsto |
| Crear paquetes desde el importador | No pedido. «Importar sin embarque» también ignora el paquete | Si lo pide |
| La línea «por agrupación, sin marca» en la plantilla nueva y en el corrector | Javier: «no me debería preguntar agrupador de marca». Sigue en «Nueva compra» y en archivos que traen la columna vieja | Si hace falta en importación |
| Crear marcas desde «Nueva compra» | No pedido; allí el selector es de marcas existentes | Mejora menor, con la misma ruta de alta rápida |
| Aprobación de las marcas que crean los compradores antes de que cuenten | Javier abrió el alta a todos. La revisión es posterior, con el chip y la autoría (§4.6) | Si aparecen marcas mal creadas |
| Tabla de eventos de marcas (historial de cambios de agrupación) | Hoy solo hace falta saber quién la creó y desde dónde (§2.2) | En su propia ficha |
| Crear los maestros al aplicar, todo en una transacción (§2.1) | Más código y una vista previa con ids simulados, para no ganar atomicidad real | Si los maestros abandonados resultan un problema |
| Corrección en pantalla en el importador de agrupadores y en los de maestros | Otros importadores, otro pedido. `TablaErrores` queda lista para sumarles una columna de acción | Si Javier lo pide |
| Pendiente en Inicio con las marcas creadas al importar sin revisar | Pediría una marca de «revisada» (otra columna) | Si el chip no alcanza |

## 8. Inventario de archivos y plan por tandas

**`datos` (opus):**

- `supabase/migrations/<número>_autoria_marcas.sql` (marcador `08N1`), `scripts/humo-<número>.sql`, `src/lib/supabase/database.types.ts` regenerado y el registro en `docs/PLAN.md` §5.

**`backend` (opus):**

- `src/lib/compras/correcciones-importar.ts` (nuevo, puro, en `PUROS`): tipos de dominio, `leerMesTolerante`, `corregirFilas`, `diagnosticarCorregibles`, armado de `por_corregir` y claves de lote.
- `src/lib/compras/importar.ts`: `leerMes` y `leerEntregas` con la lectura tolerante y el aviso; MARCA manda sobre AGRUPACION_MARCA con `agrupacion_ignorada`; `tambien`, `corregida`, `por_corregir` y `correcciones` en el reporte; `correccion_invalida`.
- `src/lib/compras/esquemas.ts`: `correccionSchema`, `correcciones` y `MAX_CORRECCIONES`.
- `src/lib/compras/tipos-api.ts`: los tipos de §3.5, motivos y avisos nuevos.
- `src/lib/compras/servicio.ts`: `corregirFilas` antes de previsualizar y antes del gancho; al aplicar, igual con el estado fresco; la nota de la compra nueva (§2.3, si `importar_compra` la guarda).
- `src/lib/compras/agrupadores/servicio.ts`: el gancho recibe las filas corregidas; `parecidos` y `candidatos` de viaje y embarque para `por_corregir`.
- `src/lib/marcas/parecidas.ts` (nuevo, puro), `src/lib/marcas/esquemas.ts` (`altaRapidaMarcaSchema`), `src/lib/marcas/tipos-api.ts` (`MarcaParecidaApi`; `MarcaFila` con `origen`, `creada_por` y `creada_at`), `src/lib/marcas/filas.ts` (`sinConfiguracionDePlanificacion` los anula).
- `src/app/api/marcas/alta-rapida/route.ts` (nuevo), y la autoría en `src/app/api/marcas/route.ts`, `src/app/api/marcas/importar/route.ts` y `src/app/api/ventas/marcas-nuevas/route.ts`.
- `src/lib/seguridad/limites-rutas.ts`: grupo `alta_rapida` (30 cada 10 minutos).
- Sugerencias de GML: reutilizar el núcleo de `src/lib/ventas/sugerir-mapeo.ts` (§3.5).
- Pruebas de §5 y los fixtures de §5.0. **Pruebas que cambian su expectativa:** las que esperan `marca_y_agrupacion` en `tests/compras.importar.test.ts` y en `tests/compras.fixture.ts`.

**`frontend` (opus):**

- `src/components/compras/guia-importar.ts` (nuevo, puro).
- `src/components/compras/por-corregir-importacion.tsx`, `corrector-marca.tsx`, `dialogo-alta-marca.tsx`, `corrector-gml.tsx`, `corrector-llegada.tsx`, `editor-entregas.tsx`, `corrector-viaje.tsx` y `corrector-embarque.tsx` (nuevos).
- `src/components/compras/selector-gml.tsx` (nuevo, extraído de `formulario-linea.tsx`, que pasa a usarlo sin cambiar su comportamiento).
- `src/components/compras/{importar-compras,use-importar-compras,vista-importar,plantilla-compras,use-plantilla-compras}.ts(x)`; `libroCorregido` en `vista-importar.ts` o en un `descarga-corregido.ts` nuevo.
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
| b | **Una fecha en LLEGADA o ENTREGAS se lee como su mes**, con aviso, salvo que sea ambigua; día primero (`15/12/2026`) como en el resto de Vector2; también nombres de mes y el número de serie de Excel (§3.1) | Aceptar solo `aaaa-mm` y `aaaa-mm-dd` |
| c | **Una sola fecha en ENTREGAS, sin unidades, es «todo en ese mes»**; varias fechas sin unidades son un error con el editor abierto | Tratar también la primera como error |
| d | **Si un archivo viejo trae MARCA y AGRUPACION_MARCA, manda MARCA**, con aviso si no coinciden (§3.6) | Rechazar la fila como hoy |
| e | **La agrupación de la marca nueva se elige siempre, sin opción por defecto** (salvo que el archivo viejo la traiga) | Proponer MID VALUE, como la carga de venta con los comodines |
| f | **Antes de crear una marca se muestran las parecidas** (umbral 0,75, contiene, o mismo código) y hay que decir «No, es una marca nueva» | Crear sin preguntar |
| g | **Las marcas que crean los compradores cuentan desde ya**; el planner las revisa después con el chip «Creadas al importar» | Que queden pendientes de aprobación |
| h | **Corrección en lote por texto igual** (sin distinguir mayúsculas ni espacios), nunca para celdas vacías; cada fila puede tener su excepción | Solo correcciones por fila |
| i | **Embarque nuevo con el Ingreso CD propuesto el día 15** del mes de las filas, editable | El primer o el último día del mes |
| j | **«Importar sin viaje» e «Importar sin embarque»** como salida para un código basura | Obligar a elegir o crear |
| k | **«Descargar archivo corregido»** en la vista previa y después de aplicar | No ofrecerlo |
| l | **Alta rápida de marcas: 30 por persona cada 10 minutos** | Otro tope |
| m | **La nota de la compra nueva resume sus correcciones** («Importada de compras-dic.xlsx con correcciones en pantalla: marca BRISA → BRISSA»), si la función ya guarda esa nota | No dejar rastro en la compra |
| n | **Versión menor** con la etiqueta `· Importador` | Un parche |

## 10. Decisiones propuestas (se registran en `docs/DECISIONES.md` al construir)

- **540 · El importador de compras corrige en pantalla las filas con error de catálogo** (pedido y respuestas de Javier del 2026-12-16). Marca, género, mundo y línea, llegada, entregas, viaje y embarque se corrigen sin volver a subir el archivo. Las correcciones viven en la memoria del importador, viajan en `correcciones` del cuerpo, entran en la firma de la vista previa y se vuelven a validar al aplicar con el estado fresco; una corrección que dejó de valer da `correccion_invalida`. Corregir es reescribir la celda con su valor canónico (`corregirFilas`) antes del importador de siempre: clave, huella y reglas no cambian, y el archivo corregido que se descarga produce lo mismo. La 08k no cambia: los proveedores siguen por `resoluciones_proveedor`. *Descartado:* inyectar ids en el importador (dos caminos que pueden divergir); guardar las correcciones en la base.
- **541 · Alta rápida de marcas para los cuatro roles, `POST /api/marcas/alta-rapida`** (respuesta 1 de Javier; **matiza M2, donde crear marcas era solo de admin y planner**). Solo nombre y agrupación (obligatoria, elegida por la persona), estricta, con aviso de parecidas y `confirmar_parecida`, `409 marca_existente` por nombre o código, freno de 30 cada 10 minutos y autoría. `POST /api/marcas` sigue `requirePlanner` para el alta completa. *Descartado:* abrir `POST /api/marcas` con campos recortados por rol; aprobación previa del planner.
- **542 · La plantilla deja de pedir `AGRUPACION_MARCA`** (respuesta 2). La agrupación sale de la marca. Un archivo viejo la sigue trayendo: manda MARCA, con el aviso `agrupacion_ignorada` si no coinciden, y `marca_y_agrupacion` deja de emitirse. La línea por agrupación sin marca sigue en archivos viejos y en «Nueva compra». Fuera la hoja `AGRUPACIONES`.
- **543 · Lectura tolerante de LLEGADA y ENTREGAS.** Una fecha se lee como su mes si no hay dos lecturas posibles (día primero, nombres de mes, número de serie de Excel), con el aviso `fecha_leida_como_mes`; una sola fecha en ENTREGAS sin unidades es todo en ese mes; varias sin unidades son error. El día no se guarda en la línea porque el flujo es mensual y el día vive en el embarque. *Descartado:* exigir siempre `aaaa-mm` (la causa más común es que Excel convierte `2026-12` en fecha).
- **544 · Los maestros se crean al resolver, no al aplicar.** Marca por la ruta nueva; viaje y embarque por sus rutas y formularios de siempre, prellenados con lo del archivo. Al aplicar solo se crean compras, en el orden y con la atomicidad de hoy. Lo creado en un archivo abandonado queda como maestro válido, con autoría, a la vista del planner. *Descartado:* una función SQL que cree marcas, viajes y embarques con las compras.
- **545 · Autoría de las marcas (migración `08N1`).** `marcas.origen` (`maestros`, `carga_venta`, `importador_compras`), `perfil_id` y `usuario_nombre`, escritas al crear por los cuatro caminos de alta; nulas en las anteriores. Chip «Creadas al importar» en Maestros › Marcas. *Descartado:* tabla de eventos de marcas.
- **546 · Corrección en lote por texto igual.** Una corrección vale para todas las filas con el mismo texto normalizado (el embarque, además, por mes); las celdas vacías se corrigen por fila; una corrección por fila manda sobre la del lote.
- **547 · Varios problemas por fila.** El motivo principal sigue siendo el primero, y `tambien` lista las demás familias corregibles de la fila, para corregirlas en una pasada.
- **548 · Re-previsualización con espera de 800 ms**, solo la respuesta más reciente se pinta, y aviso al salir con correcciones sin aplicar.
- **549 · Versión menor `· Importador` (la siguiente libre al cerrar: `0.39.0` si la 08m sale antes), hito BH, migración `08N1` (hoy `0063`), sin funciones SQL nuevas; se construye después de la 08m.**

## 11. Riesgos

| Riesgo | Mitigación |
|---|---|
| Un comprador elige mal la agrupación de una marca nueva y el flujo por agrupación la cuenta en otro nivel | Agrupación obligatoria y explicada; parecidas a la vista con su agrupación; chip y autoría para el planner. Como la agrupación se lee de la marca al calcular, el arreglo es retroactivo (§4.6) |
| Marcas duplicadas por tipeo | Mismo nombre o código = existente; parecidas antes de crear; «No, es una marca nueva» explícito; freno de frecuencia |
| Maestros creados en archivos abandonados | Quedan visibles y con autoría; un viaje o embarque vacío se cancela; una marca sin referencias se elimina (§2.1) |
| Leer `03/05/2026` como 3 de mayo cuando quien escribió pensaba en marzo | Es la regla de todo Vector2 (locale de Perú) y el aviso dice el mes que se leyó. Las celdas con formato de fecha ya llegan en ISO y no tienen ese problema |
| Muchas vistas previas seguidas en archivos grandes (hasta 10 000 filas) y el tope de 120 cada 10 minutos | Espera de 800 ms y solo la última; correcciones en lote; el tope está medido para la Mesa y sobra aquí. Si estorba, se sube en `LIMITES` sin migración |
| El diagnóstico de varios problemas diverge del importador | R11 lo prueba sobre todos los fixtures |
| La reescritura por nombre deja de ser inequívoca si un día cambian los únicos | R10 falla si dos registros no se distinguen |
| Se pierden las correcciones al recargar | Aviso al salir y «Descargar archivo corregido» |
| Choque con la 08m en los archivos de agrupadores | Construcción en serie, después de la 08m |

## 12. Preguntas abiertas para Javier

**Ninguna bloquea la construcción.** Lo que respondió no se reabre. Si algo de §9 no le sirve, basta con decir la letra.
