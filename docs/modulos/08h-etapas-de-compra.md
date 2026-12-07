# 08h · Etapas de una compra: negociación, propuesta, aprobación JPA, aprobación SA, OC emitida y desestimada

> **Estado: especificación del `arquitecto` (opus), 2026-12-07, ajustada el mismo día con la revisión independiente del `arquitecto-revisor` (la puerta de la carga inicial, `compra_foto` con la etapa, mover la llegada antes de la OC por la ruta real, cuadre dentro del horizonte, la 297 como regla de presentación, «Modificado por» intacto tras la migración, sin entrega de respaldo automática, `VERSION_METODO_FLUJO`, el aprobador no desestima). Sin respuestas de Javier.** Se construye **después** de la ficha [00b · Rol gerente de compras](00b-rol-gerente-de-compras.md), porque la matriz de quién mueve cada etapa ya cuenta con ese rol.
>
> - **Migración:** marcador `00H1_etapas_compra` (la siguiente libre al construir, por orden de cierre, decisión 48; con 00b en la `0053`, previsiblemente la `0054`). Tabla nueva `compra_etapa_cambios`, tabla nueva `compra_aprobadores`, columnas nuevas `compras.etapa` y `compras.etapa_desde`, un trigger de coherencia y `create or replace` de funciones de escritura existentes. **Migración y código se publican en la misma ventana** (§2.7).
> - **Versión propuesta:** la siguiente menor libre al cerrar con la letra de la ficha (previsiblemente `0.27.0 · M8 h`, si 00b toma la `0.26.0`). Hito: sección **AE** de `docs/pruebas/cowork-checklist.md` (la AD es de 00b).
> - **Ampliada el 2026-12-07 con dos requisitos de Javier** (llegados mientras se escribía): «las compras desde negociación tienen que tener una fecha de llegada esperada» (§2.9) y «cuando llego al detalle de GML necesito que me muestre el detalle de las llegadas de mercadería y sus respectivos estados» (§2.10 y §4.5). Javier precisó después dónde lo quiere (debajo de «Totales por género, mundo y línea», con la lista filtrada, una fila por llegada, totales por estado que cuadren con «En camino» y «Por confirmar») y que el comprador vea solo sus GM: está en §4.5 como decidido.
> - Commits `M8:`. Sin datos reales en pruebas ni en el humo: proveedores «Proveedor Norte» y «Taller Lima Centro»; comprador C1 y C2, planner P, gerente de compras G, admin A; aprobador JPA «J1», aprobador SA «S1».
> - Decisiones propuestas: **283 a 298, provisionales** (§10), a continuación de las 275 a 282 de 00b, que se construye antes; se registran en `docs/DECISIONES.md` al construir, corridas a la siguiente libre si otra ficha cierra antes.

> **T3b construida (2026-12-07) y adelantada a las etapas como `0.26.1 · M8 h1`, sin migración.** Commits `3ef1344` y `f749012`, con las correcciones de QA y seguridad en `e569cb6` y `41ad9ee`. Se construyó lo de §2.10, §4.5 y R-19 a R-24: `src/lib/flujo/llegadas.ts`, los posibles en el modelo del flujo (`VERSION_METODO_FLUJO` de 4 a 5), `GET /api/flujo/llegadas`, los campos nuevos de `GET /api/flujo/fila`, la columna «Posibles», la fila gris de la matriz, «Llegadas de esta fila» y la sección «Llegadas de …» debajo de los totales. Como las etapas no existen todavía, **«posible» quiere decir compra en borrador**, y el único estado posible es «Borrador». Las decisiones 296 y 297 se registraron con esta tanda; las demás de §10 siguen reservadas para T1 a T3. El hito de esta parte es la sección AE (primera parte) del checklist; el resto de §6 espera a las etapas. Siguen T1 a T3 (migración `0054`) y la ventana T5.
>
> **Cambios respecto a la especificación** (decisiones 329 a 333):
> - «Por línea» de los totales agrupa por GML (género · mundo · línea) y no por la línea del árbol, para que el clic abra un GML (§4.5 b).
> - «Cerrar» escribe `?llegadas=no` cuando la sección se abriría sola por los filtros (si solo quitara el parámetro, volvería a abrirse en el acto); si se abrió con un clic, quita el parámetro.
> - Un solo chip «Posibles (no suman)»; con las etapas habrá un chip por estado posible solo si hay dos o más. El chip de ocultas se llama «Canceladas», porque desestimar llega con T1 a T3.
> - Los lotes sin reparto guardado van al renglón «Sin fila», nunca a una fila de la tabla: para el comprador son 0; para los demás entran según su alcance, o marcados `de_toda_la_red` si el alcance no restringe lo filtrado. La pantalla muestra el total de «Sin fila» y todavía no separa esa parte.
> - Las canceladas se leen solo a pedido, acotadas a los GML pedidos y al horizonte, y con un tope de 200 compras (las más recientes); la API marca `canceladas_incompletas` si había más, aunque la pantalla aún no lo muestra.
> - Embarques, paquetes y asignaciones se guardan en caché por la huella del flujo y el marcador de `compra_agrupador_eventos`, para no releerlos al abrir cada sección (riesgo de §8 sobre la lectura del Flujo).

## 0. Punto de partida (verificado en el árbol el 2026-12-07, HEAD `8975def`, `0.25.0 · M15`; los puntos de la revisión, otra vez en HEAD `2a15634`, `0.25.1 · M8`)

**Pedido de Javier (textual).** «Las compras tienen estados: negociación, propuesta, aprobación JPA, aprobación SA, OC emitida y luego ya las que teníamos con los embarques. También podría ser que en alguno de estos puntos antes de emitir la OC pase a ser desestimada.»

**Lo que hay hoy.**

| Pieza | Estado real |
|---|---|
| `compras.estado` (`0025`) | `text not null default 'borrador'`, **sin `check`** (criterio I9: los catálogos los valida zod). Valores: `borrador`, `confirmada`, `recibida`, `cancelada`. Una `recibida` con `cancelada_at` es «saldo cerrado» (§0.11 de la 08) |
| Catálogo en TS | `ESTADOS_COMPRA` y `ESTADOS_QUE_CUENTAN = ["confirmada", "recibida"]` en `src/lib/compras/tipos.ts`; `transicion` en `reglas.ts`; `puede`, `puedeEditarCompra`, `puedeConfirmarCompra` en `permisos.ts`; `estadoCompra` (rótulos) en `src/components/compras/vista-compras.ts` |
| Cómo nace una compra | Captura manual (`crear_compra`, 08g) e importador normal (`importar_compra`, 0034): **`borrador`**. Carga inicial (planner/admin): **`confirmada`** con `confirmada_at` |
| **La puerta de la carga inicial** | `puedeImportar(rol, true)` = `esPlanner` (`compras/permisos.ts:34`): planner y admin, sin motivo. `importar_compra` (0034:30) toma `estado` y `origen` del cuerpo con valores por defecto **`confirmada`** (0034:44) y **`carga_inicial`** (0034:172): un llamado sin esos campos inserta una compra confirmada. Con un actor no restringido, el importador **agrega líneas a una compra existente aunque esté confirmada**, sin motivo (0034:146-160, revisión +1 en 0034:252), a diferencia de editar una confirmada, que pide motivo (decisión 240). Con las etapas, eso es una entrada permanente al flujo que se salta JPA y SA |
| Confirmar | `confirmar_compra` (0049), ruta `POST /api/compras/[id]/confirmar` con `requirePlanner`: `borrador → confirmada`, exige reparto vigente en los lotes (decisión 239) y justificación si excede el tope (decisión 26) |
| Cancelar | `cancelar_compra` (0025), `requirePlanner`: borrador o confirmada sin recepciones → `cancelada`; con recepciones → saldo cerrado. El comprador **no** cancela ni su propio borrador (decisión 237, pendiente con Javier) |
| Qué cuenta | Flujo, Huecos, IMI y «Por recibir»: solo `confirmada` y `recibida`. La mesa de decisión (07j) lee además los borradores como «estimado» (`ESTADOS_MESA` en `src/lib/mesa/servicio-stock.ts`). Las tarjetas de embarques (08f) muestran lo de borradores **aparte, sin sumar** (decisión 232). Un embarque con borradores no pasa a Recibido (decisión 258) |
| Dónde se pregunta por el estado en SQL | Más de 50 comparaciones con `'borrador'`, `'confirmada'`, `'recibida'` o `'cancelada'` en las funciones vigentes de `0025`, `0032`, `0034`, `0036`, `0038`, `0039`, `0049`, `0050` y `0051` (candado del borrador propio, unicidad de OC y de clave de importación entre no canceladas, asignaciones activas de embarque, saldo cerrado, cierre de llegadas…) |
| Auditoría | `compra_eventos` (inmutable por trigger, decisión 60), con `antes`/`despues` = `compra_foto(c) || compra_foto_entregas(c)`; la última versión de `compra_foto` es la de 0050:303 (`estado`, `revision`, `saldo_cerrado`, líneas y recepciones; **sin etapa**). `flujo_huella_base()` (0025) mira el número y la fecha del último evento, `sum(compras.revision)` y `max(compras.updated_at)` para invalidar la caché del flujo |
| «Modificado por» | `modificada_por.at` sale de `compras.updated_at` (`compras/servicio.ts:575`, solo si `revision > 0`) y lo usan el detalle («Último cambio»), la lista (columna y orden de 0.25.1, `vista-compras.ts:286`) y el Excel (`flujo/excel.ts:253`). El trigger `set_updated_at` de `compras` (0025:183) lo pisa con `now()` en todo `update` |
| Reprogramar una compra sin embarque (08e) | `POST /api/compras/llegadas/reprogramar` con `tipo: "compra"` (`reprogramarLlegadaSchema`), servicio `reprogramarCompraSuelta` → `planMoverSueltas` (la ficha 08e lo llama `planReprogramarSuelta`) → `reprogramar_compra_suelta` (0050). Solo mueve **lo vencido** (partes sueltas con mes `≤ k'`), **todo a un mismo mes**, de compras **`confirmada`** (0050:1990, `no_editable` si no), y la pantalla lo ofrece solo desde «Por cerrar». **No existe** `/api/compras/[id]/reprogramar` |
| Llegada de una compra | Ya es obligatoria por línea y por mes: `compra_lineas.llegada_periodo date not null` (primer día de mes) y el cronograma `compra_linea_entregas (periodo, unidades)`, que suma las unidades de la línea (lo exigen la API y las funciones de 0049; `crear_compra` pide 1 a 50 líneas con 1 a 24 entregas). La asignación a embarques es por entrega (`compra_entrega_asignaciones`, 08b) y mover un embarque mueve el mes de sus entregas. Un borrador ya se puede asignar a un embarque |
| Horizonte y filas del flujo | `ingresosPorFila` (`flujo/ingresos.ts`) suma a `por_mes` (y por eso a «En camino») solo las partes cuyo mes de ingreso es `≤ horizonte.hasta` (ingresos.ts:259-264; el horizonte lo pasa `calcularFlujo`, modelo.ts:221); lo que cae después va a `fuera`. Las partes de un lote cuya marca no tiene agrupación no tienen fila: van a `sinClave` / `pendienteSinClave` (ingresos.ts:233). `por_confirmar` = `vencidas` de la fila (modelo.ts:352). `VERSION_METODO_FLUJO = 4` (`flujo/tipos.ts:26`) entra en la huella de la caché del resultado |
| Compras › Flujo, detalle de una fila | `src/components/compras/detalle-fila.tsx` → `EntregasQueLlegan`: tabla de las entregas **solo de compras confirmadas** (`fila.entregas`, armada en `aFilaDetalleApi` de `src/lib/flujo/modelo.ts`) con llega, compra (enlace), proveedor, marca, tallas, unidades, pendiente y estado (`Vencida · por confirmar` o el estado de la compra); vacío: «Ninguna compra confirmada espera entregas en esta fila». `leerRegistrosCompras` lee `confirmada` y `recibida` (`ESTADOS_LECTURA_FLUJO`); la mesa ya le pasa `borrador` para su «estimado». Los totales por género, mundo y línea (`totales-grupo.tsx`, `totalesPorGrupo` en `vista-flujo.ts`) no se pueden abrir: «Por línea» agrupa por género · mundo · línea (el GML) |
| Regla vigente | **262**: recibir (embarque, paquete o compra) nunca mueve el stock real; solo saca de «Por recibir» |

**Consecuencia de diseño.** Las cuatro etapas nuevas antes de la OC son, para todo lo que ya existe, **un borrador**: no cuentan en el flujo, el comprador edita solo los suyos, se pueden asignar a un embarque. «OC emitida» es exactamente el `confirmar` de 08g. «Desestimada» es una cancelación antes de la OC. Por eso las etapas van en una **columna nueva al lado de `estado`**, y `estado` no cambia de valores (decisión 283): ninguna de las más de 50 comparaciones en SQL ni `ESTADOS_QUE_CUENTAN` se toca, y el flujo da las mismas cifras antes y después de la migración.

## 1. Objetivo

Que una compra recorra en Vector2 el camino comercial que ya recorre en Lukers antes de entrar al flujo: **negociación → propuesta → aprobación de JPA → aprobación de SA → OC emitida**, con quién movió cada paso, cuándo y por qué, en un historial que no se borra; que en cualquier punto antes de la OC se pueda **desestimar** (terminal, no cuenta en ningún lado); y que lo aprobado sea lo que se compra: mientras está en propuesta o en aprobación, el contenido de la compra no se edita. Después de la OC sigue todo como hoy (embarques, por recibir, recepciones, cierre de llegadas). Desde la negociación toda compra dice **cuándo se espera que llegue** (mes por entrega), y en Compras › Flujo el detalle de una fila GML × agrupación (y, nuevo, el de un GML entero) muestra **todas sus llegadas con su estado**, separando lo **firme** (OC emitida, lo único que suma al stock proyectado y a «Por recibir») de lo **posible** (antes de la OC, que se ve pero no suma).

## 2. Modelo de datos (`00H1_etapas_compra`)

### 2.1 Etapas y su correspondencia con `estado`

| Etapa (`compras.etapa`) | Rótulo | Significado (hito alcanzado) | `estado` permitido |
|---|---|---|---|
| `negociacion` | Negociación | Se está armando con el proveedor; editable | `borrador` |
| `propuesta` | Propuesta | Se envió a aprobación; contenido congelado, espera a JPA | `borrador` |
| `aprobacion_jpa` | Aprobación JPA | **JPA ya aprobó**; espera a SA | `borrador` |
| `aprobacion_sa` | Aprobación SA | **SA ya aprobó**; lista para emitir la OC | `borrador` |
| `oc_emitida` | OC emitida | Confirmada: entra al flujo y a «Por recibir» | `confirmada`, `recibida` o `cancelada` (cancelada después de la OC, como hoy) |
| `desestimada` | Desestimada | Descartada antes de la OC; terminal | `cancelada` |

«Aprobación JPA» se lee como **hito alcanzado** («ya pasó por JPA»), no como «esperando a JPA»: así cada paso tiene un único responsable y la etapa dice lo último que pasó (pregunta 1). Después de `oc_emitida`, la pantalla sigue mostrando lo de siempre: Recibida, Recibida · saldo cancelado, Cancelada, y el próximo hito logístico del embarque (08b-1b). Eso es «luego ya las que teníamos con los embarques».

### 2.2 `compras` (columnas nuevas)

| Columna | Tipo | Notas |
|---|---|---|
| `etapa` | `text not null` | Catálogo de §2.1 validado por zod (criterio I9, sin `check` de catálogo). Se agrega nullable, se rellena con la función de un solo uso de §2.6 y después `set not null` (ninguna sentencia `DROP`). Sin `default`: el trigger de §2.5 la deriva al insertar si viene nula |
| `etapa_desde` | `timestamptz not null default now()` | Cuándo entró a la etapa actual. Alimenta «días en la etapa» en la lista sin leer el historial de cada compra. Redundante con `compra_etapa_cambios` a propósito (la lista lee cientos de compras); la escriben las mismas funciones que escriben `etapa` |

Índice `compras_etapa_idx on (etapa)`: filtros de la lista y el resumen de «por aprobar». `estado` y su índice no cambian.

### 2.3 `compra_aprobadores` (quiénes son JPA y SA)

JPA y SA se modelan como **personas designadas**, no como roles (decisión 286): un perfil tiene un solo rol (`perfiles.rol`), y quien aprueba puede ser también gerente, planner o admin; un rol `jpa` le quitaría el suyo. Con una tabla, el admin designa y cambia aprobadores sin tocar roles.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid pk default gen_random_uuid()` | |
| `paso` | `text not null` | `jpa` o `sa` (zod; sin `check`, criterio I9) |
| `perfil_id` | `uuid not null → perfiles(id) on delete cascade` | Como `responsables_genero_mundo` (M1b): eliminar al usuario quita la designación; el historial de aprobaciones conserva el nombre copiado |
| `activo` | `boolean not null default true` | Por convención y sin uso: quitar una designación borra la fila (mismo criterio de M1b, decisión 7 de esa ficha) |
| `created_at`, `updated_at` | `timestamptz not null default now()` | trigger `set_updated_at` con `create or replace trigger` |

Único `compra_aprobadores_paso_perfil_uniq on (paso, perfil_id)`; índice `compra_aprobadores_perfil_id_idx on (perfil_id)`. RLS activo sin políticas; `revoke all` a `public, anon, authenticated` y `grant select, insert, update, delete` a `service_role`. Sin semilla: los designa el admin (§4.5). **Aprobador válido** = fila del paso con perfil `activo`; se calcula, no se guarda (un aprobador desactivado no aprueba y la pantalla lo marca, como el responsable desactivado de M1b). Puede haber más de uno por paso (titular y suplente); basta con que apruebe uno.

### 2.4 `compra_etapa_cambios` (historial inmutable de etapas)

Una fila por cambio de etapa. Es un índice estructurado de los eventos de etapa (como `compra_embarque_validaciones` frente a `compra_agrupador_eventos`, decisión 234): sirve para preguntar «quién aprobó como JPA esta ronda» o «cuántos días tardó SA» sin parsear `jsonb`. Las fotos antes y después no se duplican: viven en el evento de `compra_eventos` al que apunta.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid pk default gen_random_uuid()` | |
| `compra_id` | `uuid not null → compras(id) on delete restrict` | una compra nunca se borra |
| `compra_evento_id` | `uuid null → compra_eventos(id) on delete restrict` | el evento `cambiar_etapa`, `confirmar` o `cancelar` escrito en la misma transacción; nulo solo en las filas de la migración (§2.6) |
| `accion` | `text not null` | `crear`, `importar`, `proponer`, `aprobar_jpa`, `aprobar_sa`, `emitir_oc`, `devolver`, `desestimar`, `migracion` (zod) |
| `desde` | `text null` | etapa anterior; nula en `crear`, `importar` y `migracion` |
| `hacia` | `text not null` | etapa resultante |
| `motivo` | `text null`, `check (motivo is null or char_length(motivo) between 1 and 300)` | obligatorio (lo exige la función) en `devolver`, `desestimar`, en toda aprobación en sustitución y en `importar` de una carga inicial |
| `en_sustitucion` | `boolean not null default false` | el admin aprobó un paso sin estar designado (§5, R-9) |
| `sin_aprobacion` | `boolean not null default false` | la compra llegó a `oc_emitida` **sin pasar por JPA ni SA**: la carga inicial (`accion = 'importar'`, decisión 293) y las filas `migracion` de compras ya confirmadas (§2.6). La pantalla lo muestra siempre (§4.1 y §4.2); nunca es verdadero en una fila `emitir_oc` |
| `revision` | `integer not null` | `compras.revision` resultante |
| `perfil_id` | `uuid null → perfiles(id) on delete set null` | quién lo hizo |
| `usuario_nombre` | `text not null`, 1–200 | copia del nombre (sobrevive al borrado del perfil) |
| `rol` | `text not null` | rol del actor en ese momento (foto; sin `check` de catálogo, para no depender de los roles vigentes) |
| `created_at` | `timestamptz not null default now()` | sin `updated_at` ni `activo`: registro inmutable (excepción de la convención, como `compra_eventos`, decisión 60) |

Índices: `(compra_id, created_at)` para el historial y la última aprobación de la ronda; `(perfil_id)` y `(compra_evento_id)` por las FK. Trigger `tg_compra_etapa_cambios_inmutable`: rechaza `update`, `delete` y `truncate` también para `service_role`, salvo el `update` que solo pone `perfil_id` en nulo (cascada `set null` al borrar un usuario), igual que `tg_compra_agrupador_inmutable` (0032). Privilegios de `service_role`: `select, insert` y el `update` que necesita el `set null`; nada más.

### 2.5 Coherencia entre `estado` y `etapa`: trigger, no `check`

Un `check (... etapa ... estado ...)` cerraría el catálogo de etapas en la base y ampliarlo pediría `DROP CONSTRAINT`, que las migraciones evitan (decisión del 2026-10-05; la excepción de la 278 de 00b vale solo para ampliar un `check` de rol). Se usa un trigger `before insert or update of estado, etapa on compras`, `tg_compras_etapa_coherente`, que se puede reemplazar con `create or replace function`:

0. **Al insertar, rechaza un `estado` distinto de `borrador` salvo `origen = 'carga_inicial'`** (`raise` con `errcode` propio y mensaje `alta_sin_borrador`). Toda compra nace en negociación; la única que nace con la OC emitida es la carga inicial de compras ya hechas (decisión 293). Cierra la puerta en la base aunque una versión vieja de la API o un llamado directo intente insertar una confirmada.
1. **Al insertar con `etapa` nula, la deriva** de `estado`: `borrador → negociacion`, `confirmada` o `recibida → oc_emitida`, `cancelada → desestimada`. Así `crear_compra` e `importar_compra` (borrador o carga inicial confirmada) no necesitan cambiar para escribir la etapa correcta.
2. **Al pasar `estado` de `borrador` a `confirmada`, exige `old.etapa = 'aprobacion_sa'`** (si no, `raise` con `errcode` propio y mensaje `etapa_sin_aprobar`) y pone `etapa = 'oc_emitida'` y `etapa_desde = now()`. Es la última barrera: aunque una versión vieja de la API o una llamada directa a `confirmar_compra` intente confirmar un borrador sin aprobar, la base no lo deja.
3. **Al pasar `estado` de `borrador` a `cancelada`, pone `etapa = 'desestimada'`** y `etapa_desde = now()`.
4. **Al final, comprueba la tabla de §2.1** (etapa pre-OC ⇒ `borrador`; `oc_emitida` ⇒ `confirmada`, `recibida` o `cancelada`; `desestimada` ⇒ `cancelada`) y rechaza lo incoherente (`etapa_incoherente`).

El trigger no decide permisos ni el orden de las etapas pre-OC (eso es de la función de §2.7); solo garantiza que nada cuente en el flujo sin haber pasado por SA y que las dos columnas no se contradigan.

### 2.6 Migración de las compras que ya existen

**Datos reales de producción (consultados por el coordinador el 2026-12-07):** 71 compras, **todas** con `origen = 'carga_inicial'`; 5 en `borrador` y 66 `confirmada`; 0 `recibida`; 0 `cancelada`; **0 líneas activas sin entregas activas**. Perfiles: 2 admin, 2 planner, 3 comprador. Resultado esperado de la migración: **5 en `negociacion` y 66 en `oc_emitida`**, ninguna `desestimada`; 71 filas `migracion` en `compra_etapa_cambios`, de las cuales las 66 de `oc_emitida` llevan `sin_aprobacion = true`. Las filas de la tabla siguiente para `recibida` y `cancelada` no tienen casos hoy: se prueban con el juego sintético (R-16).

Regla de correspondencia (decisión 291):

| Hoy | Etapa | `etapa_desde` |
|---|---|---|
| `borrador` | `negociacion` (pregunta 4) | `created_at` |
| `confirmada`, `recibida` | `oc_emitida` | `confirmada_at` (o `created_at` si fuera nula) |
| `cancelada` con `confirmada_at` no nula, o de origen `carga_inicial` | `oc_emitida` (cancelada después de la OC) | `confirmada_at` o `created_at` |
| `cancelada` con `confirmada_at` nula | `desestimada` | `cancelada_at` (o `created_at`) |

Cómo, sin `UPDATE` suelto a nivel de migración (convención de la `0025`): una función de un solo uso, `compras_migrar_etapas()` (`security invoker`, `search_path` vacío, solo `service_role`), que (a) hace `update compras set etapa = …, etapa_desde = … where etapa is null` y (b) inserta, por cada compra sin filas en `compra_etapa_cambios`, una fila `accion = 'migracion'`, `desde = null`, `hacia = etapa`, `sin_aprobacion = (etapa = 'oc_emitida')`, `usuario_nombre = 'Migración 00H1'`, `rol = 'sistema'`, `revision = compras.revision`. Repetirla no cambia nada (todo filtra `etapa is null` o `not exists`). La migración **no** sube `revision` ni escribe `compra_eventos` (no es una acción de una persona).

**Orden dentro de la migración:**

1. **Precondición (decisión 291 y §2.9):** un bloque `do $$` cuenta las líneas activas de compras no canceladas **sin ninguna entrega activa** y, si hay alguna, hace `raise exception` con la lista (`compra.numero`, `linea_id`, `llegada_periodo`, unidades) y la migración no se aplica. **No las arregla sola**: crear una entrega de respaldo en `llegada_periodo` chocaría con `compra_linea_entregas_linea_periodo_key unique (linea_id, periodo)` (0025:307) si ya hubiera una entrega **inactiva** en ese mes, y cualquier arreglo automático es una decisión sobre datos de compras que tiene que ver una persona. Hoy hay 0 casos, así que la precondición pasa; si apareciera alguno, `datos` lo reporta y se corrige a mano en el detalle de la compra antes de volver a aplicar.
2. Columnas, tablas, índices, privilegios.
3. **Backfill con el trigger de `updated_at` apagado:** `alter table public.compras disable trigger set_updated_at;` → `select public.compras_migrar_etapas();` → `alter table public.compras enable trigger set_updated_at;`. Así «Modificado por» (que sale de `updated_at`, §0) sigue mostrando la fecha del último cambio real y no la de la migración, y el orden por «Último cambio» de la lista (0.25.1) no se desordena. `apply_migration` corre todo en una transacción: si algo falla entre el `disable` y el `enable`, se revierte entero y el trigger nunca queda apagado. *Descartado:* leer «Modificado por» del último evento de `compra_eventos` (cambia la lectura de la lista para cubrir un efecto de una sola vez).
4. `alter table … alter column etapa set not null` y recién entonces el trigger de §2.5.
5. Los `create or replace` de §2.7 (incluido `compra_foto`).
6. **Poscondición** en un bloque `do $$` que hace `raise` si: alguna compra tiene `etapa` nula; alguna combinación `estado`/`etapa` es incoherente; alguna compra no tiene exactamente una fila `migracion`; el trigger `set_updated_at` de `compras` no está habilitado (`pg_trigger.tgenabled <> 'O'`).
7. La fila en `migraciones_aplicadas`.

**Caché del flujo.** Con el trigger apagado, `max(compras.updated_at)` no cambia y `flujo_huella_base()` podría devolver la misma huella que antes de la migración. Como la salida del flujo gana `posibles` (§2.10), **`VERSION_METODO_FLUJO` sube de 4 a 5** (`src/lib/flujo/tipos.ts`) en el mismo código: invalida todo resultado guardado con la forma vieja, y la huella cambia aunque la base diga lo mismo.

**Humo** (`scripts/humo-00H1.sql`, solo SQL; no puede llamar a `GET /api/flujo`, que es una ruta de la aplicación). Comprueba antes y después, en la misma transacción de prueba: mismo número de compras por `estado` (en producción: 5 y 66); `count(*) where etapa is null = 0`; ninguna combinación incoherente; una fila `migracion` por compra y `sin_aprobacion` verdadero exactamente en las de `oc_emitida`; `updated_at` de todas las compras igual antes y después; la misma **huella SQL de lo que cuenta**: `sum` de `unidades` y de pendiente (`unidades - unidades_recibidas - unidades_canceladas`) de las entregas activas de compras `confirmada` o `recibida`, agrupada por `periodo`; y la precondición: con una línea sintética sin entregas, la migración falla con la lista. Que el **flujo** da las mismas cifras firmes lo prueba `qa` con vitest sobre un caso sintético (R-15 y R-20) y lo comprueba Javier en el hito (§6).

### 2.7 Funciones (plpgsql, `security invoker`, `set search_path = ''`, solo `service_role`, `returns jsonb`)

Todas siguen los pasos comunes de 08g §2.1: bloquean la compra (`for update`), comparan `revision` (`compra_cambio`), escriben, suben `revision` y `updated_by_*`, y dejan **un** evento en `compra_eventos` con `antes`/`despues`. Las que cambian la etapa insertan además su fila en `compra_etapa_cambios` con el id de ese evento.

| Función | Nueva o reemplazada | Qué hace | Motivos de rechazo |
|---|---|---|---|
| `cambiar_etapa_compra(p_compra uuid, p_revision int, p_accion text, p_motivo text, p_sustitucion boolean, p_actor jsonb)` | **nueva** | `proponer` (negociación → propuesta; exige ≥ 1 línea activa), `aprobar_jpa` (propuesta → aprobación JPA), `aprobar_sa` (aprobación JPA → aprobación SA), `devolver` (propuesta, aprobación JPA o aprobación SA → negociación), `desestimar` (cualquier etapa pre-OC → desestimada: `estado = 'cancelada'`, `cancelada_at`, `cancelada_por_*`, `motivo_cancelacion = motivo`). Comprueba bajo el candado: la transición (§5, R-2), el permiso por actor (§3.1) leyendo `perfiles` y `compra_aprobadores` (nunca confía en el rol del cuerpo; la designación de aprobador habilita `aprobar_*` y `devolver`, **no** `desestimar`, decisión 292), la regla «SA distinto de JPA» (R-8) y el motivo. Evento `cambiar_etapa` (accion nueva del catálogo zod de `compra_eventos`), con el texto del historial en `resumen` | `no_encontrada`, `compra_cambio`, `transicion_invalida` (con `detalle.etapa`), `sin_lineas`, `sin_permiso`, `solo_compra_propia`, `no_es_aprobador`, `aprobador_inactivo`, `mismo_aprobador`, `motivo_requerido`, `llegada_vencida` (solo `proponer`, §2.9) |
| `confirmar_compra(...)` | **`create or replace`, misma firma** que la 0049 | Antes de confirmar exige `etapa = 'aprobacion_sa'` (`sin_aprobacion`) y `numero_oc` no nulo (`oc_requerida`, pregunta 5). El resto igual (reparto, exceso, `confirmada_*`). El trigger pone `oc_emitida`; la función inserta la fila `emitir_oc` | los de 0049 más `sin_aprobacion`, `oc_requerida` |
| `cancelar_compra(...)` | **`create or replace`, misma firma** que la 0025 | Con etapa pre-OC responde `usar_desestimar` (desestimar tiene otros permisos y otra fila de historial). Con OC emitida, igual que hoy | los de 0025 más `usar_desestimar` |
| `editar_compra`, `guardar_linea`, `quitar_linea` | **`create or replace`, misma firma** que su última versión (0049 o 0050) | Con etapa `propuesta`, `aprobacion_jpa` o `aprobacion_sa` responden `en_aprobacion` (R-5). En `negociacion` y en `oc_emitida`, igual que hoy | los de hoy más `en_aprobacion` |
| `importar_compra` | **`create or replace`, misma firma** que la 0034 | (a) **Sin valores por defecto peligrosos:** `estado` y `origen` pasan a ser obligatorios en `p_compra` (hoy, ausentes, valen `confirmada` y `carga_inicial`); ausentes → `datos_invalidos`. (b) **Carga inicial** (`estado <> 'borrador'`, que exige `origen = 'carga_inicial'`, y si no el trigger responde `alta_sin_borrador`): solo si el perfil del actor, leído de `perfiles` y no del cuerpo, es `admin` activo (`solo_admin`), y con `p_compra ->> 'motivo'` de 1 a 300 caracteres (`motivo_requerido`); el evento `importar` lleva ese motivo y su `resumen` empieza con «Carga inicial sin aprobación»; la fila de `compra_etapa_cambios` es `importar` hacia `oc_emitida` con `sin_aprobacion = true`. (c) **Agregar líneas a una compra existente:** solo si está en `negociacion` (`compra_en_aprobacion` en propuesta o aprobaciones; `compra_con_oc` si está en `oc_emitida`, para todos los roles y también en la carga inicial). Para sumar una línea a una compra con OC se usa la captura (08g), que exige motivo (decisión 240). Una compra nueva nace en `negociacion` (u `oc_emitida` con carga inicial) por el trigger. Inserta la fila de historial `importar` | los de hoy más `compra_en_aprobacion`, `compra_con_oc`, `solo_admin`, `motivo_requerido`, `datos_invalidos` |
| `crear_compra` | **`create or replace`, misma firma** que la 0049 | Inserta además la fila `crear` (hacia `negociacion`) | sin cambios |
| `reprogramar_compra_suelta` | **`create or replace`, misma firma** que la 0050 | Suma el **modo `previa_oc`** (`p_plan ->> 'modo'`, §2.9): con él acepta una compra `borrador` en etapa previa a la OC (además de la `confirmada` de hoy, que sigue igual y sin modo), mueve las partes sueltas de las entregas que trae el plan aunque no estén vencidas, exige destino `> k'` como hoy (`sigue_vencida`), aplica la regla del borrador propio al comprador (`solo_compra_propia`, como `restringido` en 0049) y no toca la etapa (las aprobaciones siguen valiendo). Sin modo y con un borrador: `no_editable`, como hoy. Con modo y una compra con OC: `no_previa_oc` | los de hoy más `no_previa_oc`, `solo_compra_propia` |
| `compra_foto` | **`create or replace`, misma firma** que la 0050:303 | Suma la clave `etapa` a la foto (las demás claves conservan nombre y forma), así el `antes`/`despues` de cada evento dice en qué etapa estaba la compra | — |
| `compras_migrar_etapas()` | **nueva, de un solo uso** | §2.6 (sin entrega de respaldo: la precondición falla y lista los casos) | — |

**Quién compara las fotos de `compra_foto`.** En TS nadie: el historial muestra el `resumen` del evento y `resumenCambios` (`compras/eventos.ts`) trabaja sobre la cabecera y la línea legibles de 08g, no sobre la foto. Las comparan los humos (continuidad «`despues` de un evento = `antes` del siguiente», humo-0032 caso 1, y las claves de humo-0050). En la frontera de la migración el `despues` del último evento viejo no tiene `etapa` y el `antes` del primero nuevo sí: el humo 00H1 compara la continuidad **sin** la clave `etapa` en ese par, como se hizo al sumar `entrega_id` en la 0050.

**Lo que no cambia:** `compra_recalcular_estado` (los borradores siguen como borradores; `confirmada ↔ recibida` no toca la etapa), `registrar_recepciones`, `quitar_recepcion` (una compra con saldo cerrado que se queda sin recepciones pasa a `cancelada` con etapa `oc_emitida`, coherente), las funciones de agrupadores (asignar a viaje o embarque y mover fechas sigue abierto en toda etapa pre-OC: es logística, no contenido), `editar_oc_compra` y `editar_ficha_linea` (OC, descripción, modelo y fotos siguen abiertos), `cerrar_llegadas` y compañía.

**Orden de despliegue.** La `00H1` reemplaza `confirmar_compra` y crea el trigger: con el código anterior publicado, «Confirmar» de un borrador migrado a `negociacion` respondería `500` (`etapa_sin_aprobar`). Por eso migración y código se publican **en la misma ventana** (como la `0050` y la `0.24.0`, decisión 253): aplicar la migración, publicar enseguida, y avisar a los usuarios que no confirmen compras durante esos minutos.

### 2.8 Diagrama

```
            proponer            aprobar_jpa           aprobar_sa            emitir_oc (= confirmar de 08g)
negociacion ────────► propuesta ──────────► aprobacion_jpa ──────────► aprobacion_sa ──────────► oc_emitida ─► (confirmada → recibida | cancelada)
     ▲                    │                        │                         │                    └ embarques, Por recibir, cierre de llegadas: como hoy
     └──── devolver ──────┴────────────────────────┴─────────────────────────┘
     │                    │                        │                         │
     └──── desestimar ────┴────────────────────────┴─────────────────────────┴──► desestimada (terminal; estado = cancelada)

compras (estado sin cambios, etapa nueva) ──1:N──► compra_etapa_cambios ──N:1──► compra_eventos (antes/despues)
compra_aprobadores (paso jpa|sa) ──► perfiles
```

### 2.9 Llegada esperada desde la negociación (requisito de Javier)

**Dónde vive: en las entregas, no en la cabecera** (decisión 294). La llegada esperada de una compra es el **mes de cada entrega** de cada línea (`compra_linea_entregas.periodo`), que ya existe, ya es obligatorio y ya suma las unidades de la línea. La cabecera muestra el rango derivado («llega de nov-26 a feb-27, 3 entregas», como hoy `textoEntregas`). *Por qué no en la cabecera:* una compra llega en varios meses (decisión 31), los embarques se asignan por entrega (08b) y el flujo lee entregas; una fecha de cabecera duplicaría el dato y tarde o temprano no coincidiría con las entregas. *Descartado:* columna `compras.llegada_esperada`; fecha por día (el flujo, el IMI y «Por recibir» trabajan por mes; pregunta 10).

**Qué cambia, entonces.** Nada en las tablas. Cambian tres cosas:

1. **Rótulo y ayuda.** En la captura, el detalle y el Excel la columna «Llegada» pasa a llamarse **«Llegada esperada»** y la ayuda dice que es obligatoria desde la negociación y que se puede repartir en varios meses. En el formulario de «Nueva compra» se agrega en la cabecera un campo de ayuda **«Llegada esperada (todas las líneas)»** que solo prellena la entrega única de cada línea nueva; no se guarda aparte.
2. **Proponer exige llegada futura.** `proponer` responde `409 llegada_vencida` (con las líneas y meses) si alguna entrega activa es de un mes `≤ k'` (el último publicado, `flujo_k_prima()`): lo que se manda a aprobar tiene que decir una llegada creíble. En negociación una entrega vencida solo avisa (`entrega_pasada`, como hoy). Emitir la OC no la bloquea por esto (avisa como hoy): durante la aprobación la llegada puede correrse (se mueve con el punto 3) y, ya emitida, se reprograma con 08e o se edita con motivo (decisión 240).
3. **Mover la llegada sin perder las aprobaciones.** Cambiar el mes de las entregas es logística, no contenido: en las etapas de aprobación se permite **solo** por los caminos que ya mueven fechas sin tocar unidades ni producto. `guardar_linea` sigue bloqueada (R-5). Los caminos son dos:
   - **La parte asignada a un embarque o paquete** se mueve moviendo el embarque o el paquete (08b-1b), como hoy: un borrador ya se puede asignar.
   - **La parte suelta** se mueve con un **modo nuevo de la ruta real de 08e**, `POST /api/compras/llegadas/reprogramar` (no existe una ruta por compra). Hoy esa ruta, con `tipo: "compra"`, solo mueve lo vencido de una compra `confirmada`, todo a un mes, y la pantalla la ofrece solo desde «Por cerrar» (§0). Se amplía así (decisión 294):
     - **Esquema** (`reprogramarLlegadaSchema`, `compras/agrupadores/llegadas-esquemas.ts`): la variante `tipo: "compra"` suma `entregas: uuid[]` opcional (1 a 24, sin repetidos). **Sin `entregas`**: igual que hoy (lo vencido de una compra con OC emitida). **Con `entregas`**: modo «previa a la OC»: la compra tiene que estar en una etapa previa a la OC (si no, `409 no_previa_oc`); se mueve **la parte suelta entera** de cada entrega elegida (lo no asignado a un embarque o paquete), vencida o no, al `periodo` del cuerpo, que sigue teniendo que ser `> k'` (`sigue_vencida`) y no anterior al mes de la compra (`llegada_antes_de_compra`). Una entrega elegida sin parte suelta responde `409 sin_suelto` («está entera en el embarque X: mueve el embarque»). Motivo y causa, obligatorios como hoy.
     - **Plan** (`reprogramarCompraSuelta` en `compras/agrupadores/servicio.ts`): en el modo previa a la OC no llama a `llegadasVencidas`; arma las partes con una función pura nueva, `partesPreviaOc(ix, compra, entregas)` (la parte suelta de cada entrega), y reutiliza `planMoverSueltas` sin cambios (fusiona con la entrega del mes destino o la crea, reparte los lotes con `repartirLoteEntrega`, respeta `max_entregas`). La huella del plan suma las entregas elegidas. La función SQL recibe `modo = 'previa_oc'` (§2.7).
     - **Permisos:** los de la ruta de hoy (`requireUser`), más la regla del borrador propio: el comprador mueve solo las suyas (`403 solo_compra_propia`); gerente, planner y admin, cualquiera; un aprobador designado sin otro permiso, no.
     - **Pantalla:** botón **«Mover llegada esperada…»** en el detalle de la compra (§4.2), en las cuatro etapas previas a la OC, visible con `puede.mover_llegada`. En negociación también editar la línea sirve; el botón da el camino corto.
     - Mover la llegada **no** cambia la etapa ni invalida las aprobaciones: sube la `revision` y deja el evento `reprogramar_suelta` de siempre, con motivo y causa.

**Relación con lo que pasa después de la OC.** Son las mismas filas: al emitir la OC las entregas no se copian ni se recalculan; si la compra ya estaba asignada a un embarque, el mes de sus entregas es el del embarque (`agrupadores_desalineados` sigue exigiendo cero filas); si no, lo será cuando se asigne. Desde ahí rige todo lo de 08b, 08e y 08f.

**Compras actuales sin fecha.** Por esquema no hay líneas sin `llegada_periodo`. La invariante «al menos una entrega activa por línea activa» la garantizan la API y las funciones, no la base. La migración **no** crea entregas de respaldo: su precondición (§2.6, paso 1) falla y lista los casos si hubiera alguna línea activa sin entregas activas, porque una entrega nueva en `llegada_periodo` chocaría con `unique (linea_id, periodo)` si ya hubiera una inactiva en ese mes, y arreglar datos de compras sin que nadie lo vea no corresponde. **En producción hoy hay 0 líneas sin entregas**, así que la precondición pasa y ninguna compra queda sin llegada esperada.

### 2.10 Llegadas firmes y posibles para el Flujo (sin tablas nuevas)

El flujo (`src/lib/flujo/`) ya sabe ubicar cada entrega en su fila GML × agrupación con `ingresosPorFila` (en los lotes, con el reparto guardado), y la mesa ya lo llama con `borrador`. Se reutiliza así (decisión 295):

| Tipo de llegada | Compras | Suma al stock proyectado, IMI, saldo y «En camino» | Suma a «Por recibir» | Dónde se ve |
|---|---|---|---|---|
| **Firme** | `etapa = oc_emitida` y `estado` `confirmada` o `recibida` (lo que ya lee el flujo) | sí, como hoy | sí | todo el Flujo, Huecos, tarjetas de embarques |
| **Posible** | etapas `negociacion` a `aprobacion_sa` | **no** | **no** | solo en Compras › Flujo: fila informativa «Llegadas posibles (sin OC)» de la matriz, columna «Posibles» de la lista y de los totales, y la tabla de llegadas (§4.5) |
| Recibida | firme con pendiente 0 (recepciones o cierre de 08e) | lo que ya hace hoy el flujo con las recepciones; **nunca suma al stock real** (262) | ya salió | tabla de llegadas, oculta por defecto |
| Desestimada o cancelada | `estado = cancelada` | no | no | tabla de llegadas, oculta por defecto |

Lectura: `leerRegistrosCompras` se llama una vez con `borrador, confirmada, recibida` (la opción ya existe); el modelo separa las compras que cuentan (`ESTADOS_QUE_CUENTAN`, sin cambios) de las posibles y calcula los posibles con la misma `ingresosPorFila` en una pasada aparte, **que no entra en `S_m`, `C_m`, `X_m` ni en las señales** (prueba R-20). Para las desestimadas y canceladas que la tabla muestra a pedido, una segunda lectura acotada a la fila y al horizonte. Un lote posible sin reparto guardado no se puede ubicar en una fila: se cuenta en «Sin fila» (abajo), igual que las partes de un lote cuya marca no tiene agrupación. La caché del flujo sigue invalidándose sola: todo cambio de etapa deja un evento en `compra_eventos`, que es lo que mira `flujo_huella_base()`.

**Fecha de llegada de una llegada** (`fechaLlegada`): si la parte está en un embarque o paquete, la del embarque (el mes de ingreso al stock del paquete o del embarque, `periodo_ingreso` o `periodo_llegada`, y el día de `fecha_ingreso_estimada` cuando existe); si no, la llegada esperada (mes de la entrega, §2.9). Una entrega vencida sin embarque muestra su mes con «vencida». Es la misma fecha con que el flujo la ubica (las entregas asignadas ya están alineadas con su embarque: `agrupadores_desalineados` = 0).

**Unidades de una llegada:** lo que la fila todavía espera de ella: el pendiente si es firme (en un lote, la parte de su reparto en la fila), las unidades si es posible, lo recibido si es recibida.

**Cuadre con los totales del Flujo** (R-21). «En camino» no es «todo lo que falta por llegar»: `ingresosPorFila` solo suma a una fila lo que ingresa dentro del horizonte (mes de ingreso `≤ horizonte.hasta`) y deja sin fila las partes de un lote cuya marca no tiene agrupación (`sinClave`), §0. Por eso el cuadre se hace **solo con las llegadas que el flujo ubicó en una fila y dentro del horizonte**, y lo demás se muestra aparte, sin entrar en ninguna igualdad:

- **Dentro del horizonte, sobre las mismas filas:** `Σ` unidades de las llegadas firmes pendientes con mes de ingreso `≤ horizonte.hasta` (OC emitida sin embarque, embarque planificado, en tránsito, retrasado, vencida) **+** las recibidas en un mes todavía no publicado (`recibida_periodo > k'`, que el flujo ya cuenta como ingreso de ese mes) **= «En camino»** (`Σ I_m` del horizonte, `resumen.en_camino`); y `Σ` de «Vencida · por cerrar» **= «Por confirmar»** (`resumen.por_confirmar`; una vencida siempre ingresa en el primer mes, así que siempre está dentro).
- **«Fuera del horizonte»** (aparte): firmes pendientes cuyo mes de ingreso es posterior a `horizonte.hasta`. Se listan en la tabla con ese sello y su total va en un chip propio; no suman a «En camino».
- **«Sin fila»** (aparte): partes firmes o posibles de un lote cuya marca no tiene agrupación, o de un lote posible sin reparto guardado. No se pueden poner en ninguna fila ni en ningún GML: van en una línea de aviso de la sección («2 lotes con 340 u no tienen fila: revisar la agrupación de su marca o el reparto») con enlace a las compras, y en la cabecera del Flujo.
- **Posibles:** aparte, nunca entran en «En camino» ni en «Por confirmar»; su cuadre es `Σ` posibles de la tabla = `Σ posibles_por_mes` de las mismas filas dentro del horizonte (los posibles fuera del horizonte van al chip «Fuera del horizonte» con el sello «posible»).
- Una recibida en un mes ya publicado no está en ninguno: ya está en el stock cargado (262).

**Estado de una llegada** (`estadoLlegada`, puro, nuevo en `src/lib/flujo/llegadas.ts`). Una fila de la tabla es una **parte de entrega**: la entrega entera si no está en un embarque, o lo asignado a cada embarque o paquete más el resto suelto (como las tarjetas de 08f). El estado sale, con esta precedencia, de la compra y del embarque:

1. Desestimada (oculta por defecto) · Cancelada (oculta por defecto).
2. Antes de la OC: **Negociación**, **Propuesta**, **Aprobación JPA**, **Aprobación SA** (tono neutro, sello «posible»); si su mes es `≤ k'`, además «llegada esperada vencida».
3. OC emitida y pendiente 0: **Recibida** (con «cerrada» si fue por cierre de 08e; «mes sin publicar» si su `recibida_periodo > k'`, que es la que todavía suma en «En camino»). Texto de ayuda: «Salió de Por recibir. No suma al stock: el stock real es el que se carga cada mes».
4. OC emitida, mes `≤ k'` y pendiente > 0: **Vencida · por cerrar** (el término de 08e; reemplaza «Vencida · por confirmar»).
5. OC emitida en un embarque: **Embarque planificado**, **En tránsito** o **Retrasado** (Ingreso CD pasado con ingreso en un mes futuro, decisión 232), con el código del embarque y del paquete.
6. OC emitida sin embarque: **OC emitida · sin embarque**.

## 3. Contratos de API

Handlers en `src/app/api/compras/`; cada uno abre con su guard; zod con `leerCuerpo`/`leerConsulta`; respuesta `ok(data)` (`{ data }`); solo `.rpc(` para escribir compras (la prueba estática ya lo vigila). Motivos nuevos en `MOTIVOS_FUNCION_EXTRA` y en `ESTADO_HTTP_ERROR_COMPRA`/`MENSAJE_ERROR_COMPRA` de `tipos-api.ts`, traducidos con `errorDeMotivo`.

### 3.1 Quién mueve cada paso (decisiones 286, 287 y 292)

| Acción | comprador | gerente de compras | planner | admin | aprobador designado |
|---|---|---|---|---|---|
| Crear (nace en negociación) | sí | sí | sí | sí | — |
| Editar contenido (solo en negociación; en OC emitida, como hoy) | solo las suyas | cualquiera | cualquiera | cualquiera | — |
| Proponer (negociación → propuesta) | solo las suyas | cualquiera | cualquiera | cualquiera | — |
| Aprobar JPA (propuesta → aprobación JPA) | no | no, salvo designado | no, salvo designado | **en sustitución, con motivo** | **el designado JPA** |
| Aprobar SA (aprobación JPA → aprobación SA) | no | no, salvo designado | no, salvo designado | **en sustitución, con motivo** | **el designado SA**, distinto de quien aprobó JPA |
| Emitir OC (aprobación SA → OC emitida) | no (pregunta 6) | sí | sí | sí | — |
| Devolver a negociación (con motivo) | solo las suyas | cualquiera | cualquiera | cualquiera | el del paso pendiente (JPA en propuesta, SA en aprobación JPA) |
| Desestimar (con motivo, antes de la OC) | solo las suyas | cualquiera | cualquiera | cualquiera | **no** (solo devuelve; decisión 292) |
| Mover la llegada esperada antes de la OC (§2.9) | solo las suyas | cualquiera | cualquiera | cualquiera | — |
| Cancelar una OC emitida | no (sin cambios) | sí | sí | sí | — |
| Carga inicial de compras ya hechas (nacen en OC emitida, sin aprobación) | no | **no** | **no** | **sí, con motivo** (decisión 293, pendiente de confirmar por Javier) | — |
| Designar aprobadores | no | no (ve la pantalla en solo lectura) | no | sí | — |

«Las suyas» = `compras.perfil_id = yo` (la regla del borrador propio de la decisión 109 y 237, `restringido` en SQL). «Gerente de compras» tiene los permisos del planner en Compras por la ficha 00b; si 00b no se construyera antes, esa columna no existe y todo lo demás vale igual. Un aprobador designado puede tener cualquier rol; su designación le da **solo** aprobar y devolver a negociación en su paso, nada más. **Desestimar no**: un aprobador que sea comprador podría, si no, descartar compras ajenas, cosa que su rol no le permite; si cree que la compra no va, la devuelve con el motivo y la desestima el dueño de la compra, el gerente, el planner o el admin (decisión 292). Si el aprobador tiene además un rol que desestima (gerente, planner, admin), desestima por su rol.

### 3.2 Rutas

| Ruta | Método | Guard | Cuerpo (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/compras/[id]/etapa` | POST | `requireUser` (el permiso fino lo resuelve `puedeCambiarEtapa` en el servicio y otra vez la función SQL) | `cambiarEtapaSchema` | `CompraApi` | `400` zod, `motivo_requerido`; `403 sin_permiso`, `solo_compra_propia`, `no_es_aprobador`; `404 compra_no_encontrada`; `409 compra_cambio`, `transicion_invalida`, `sin_lineas`, `mismo_aprobador`, `aprobador_inactivo` |
| `/api/compras/[id]/confirmar` | POST | `requirePlanner` (sin cambios; con 00b admite al gerente) | `confirmarSchema` + `numero_oc?` (patrón de `editarOcSchema`) | igual que 08g; `?previsualizar=1` suma `sin_aprobacion: boolean` y `oc_requerida: boolean` | los de 08g más `409 sin_aprobacion`, `400 oc_requerida`, `409 oc_repetida` |
| `/api/compras/[id]/cancelar` | POST | `requirePlanner` (sin cambios) | sin cambios | sin cambios | más `409 usar_desestimar` |
| `PATCH /api/compras/[id]`, `POST/PATCH/DELETE …/lineas[/lineaId]` | — | sin cambios | sin cambios | sin cambios | más `409 en_aprobacion` |
| `/api/compras` | GET | `requireUser` | `leerConsulta`: suma `etapa` (lista separada por comas de §2.1) y `por_aprobar=mias` | cada `CompraApi` suma `etapa`, `etapa_desde`, `paso_pendiente` y los `puede` nuevos | `400` si una etapa no es del catálogo |
| `/api/compras/[id]/historial` | GET | `requireUser` (sin cambios) | — | suma `etapas: EtapaCambioApi[]` | — |
| `/api/compras/aprobaciones/resumen` | GET | `requireUser` | — | `{ mias: { jpa: number, sa: number }, por_emitir: number, por_etapa: Record<Etapa, number> }`; `por_emitir` solo para quien puede emitir (0 para el resto) | — |
| `/api/compras/aprobadores` | GET | `requireUser` (todos necesitan saber quién aprueba) | — | `{ jpa: AprobadorApi[], sa: AprobadorApi[], candidatos: PerfilBreve[] }`; `candidatos` (perfiles activos) solo para el admin, `[]` para el resto (mínimo privilegio, como `compradores` en M1b) | — |
| `/api/compras/aprobadores` | PUT | `requireAdmin` | `{ paso: "jpa" \| "sa", perfil_ids: uuid[] (0 a 10, sin repetidos) }`: reemplaza el conjunto del paso | igual que el GET | `400`; `404` perfil inexistente; `409` perfil desactivado |
| Excel de Compras | — | sin cambios | — | hoja `COMPRAS` suma `ETAPA` y `ETAPA_DESDE`; hoja nueva `ETAPAS` (una fila por cambio); `LLEGADA` pasa a llamarse `LLEGADA_ESPERADA` | — |
| `/api/flujo` (lista) | GET | `requireUser` (sin cambios) | sin cambios | `FilaFlujoApi.resumen` suma `posibles?: number` (unidades posibles en el horizonte; compacto: ausente si es 0). Como cambia la forma del resultado guardado, `VERSION_METODO_FLUJO` pasa de 4 a 5 (§2.6) | — |
| `/api/flujo/fila` | GET | `requireUser` (sin cambios) | sin cambios | `FilaFlujoDetalleApi` suma `posibles_por_mes: { periodo, unidades }[]` y `llegadas: LlegadaApi[]` (todas las de la fila salvo desestimadas y canceladas; vacío con `llegadas_ocultas: true` para un comprador si la fila no es de sus GM, §4.5); `entregas` queda un tiempo como alias de las firmes pendientes **y se filtra igual que `llegadas`**: para un comprador en una fila que no es de sus GM viene vacío, para que el alias no muestre lo que la tabla oculta (decisión 297) | — |
| `/api/flujo/llegadas` | GET | `requireUser` (la restricción del comprador la aplica el servicio, §4.5) | `leerConsulta`: **los mismos filtros de la lista** (`genero_id`, `mundo_id`, `linea_id`, `agrupacion_marca_id`, `solo`, `mio`; `flujoQuerySchema`) más, opcionales, `grupo` (`genero:<id>`, `mundo:<genero_id>\|<mundo_id>` o `linea:<linea_id o clave del GML>`, la clave de `totalesPorGrupo`), `gml_id` + `agrupacion_marca_id` + `equivalencia_id` (una fila) e `incluir` (`desestimadas`, `canceladas`, `recibidas`; por defecto ninguna) | `{ k_prima, filas_incluidas: number, filas_ocultas: number /* comprador: filas fuera de sus GM */, llegadas: LlegadaApi[], totales: { por_estado: Record<EstadoLlegada, number>, firme_pendiente, posibles, en_camino, por_confirmar, fuera_horizonte: { firmes, posibles }, sin_fila: { firmes, posibles, lotes } }, cuadre: { en_camino_totales, por_confirmar_totales, cuadra: boolean } }`, con `cuadre` calculado sobre las mismas filas y **solo con lo que está dentro del horizonte** (§2.10); `fuera_horizonte` y `sin_fila` no entran en el cuadre. `LlegadaApi` suma `fuera_horizonte: boolean` | `400` filtros o grupo inválido |
| `/api/compras/llegadas/reprogramar` (08e; la ruta real, no hay una por compra) | POST | `requireUser` (sin cambios) | `reprogramarLlegadaSchema`: la variante `tipo: "compra"` suma `entregas?: uuid[]` (1 a 24, sin repetidos) para el modo previa a la OC (§2.9); `?previsualizar=1` como hoy | `VistaReprogramarCompraApi` / `RespuestaReprogramarLlegadaApi` como hoy | los de hoy más `409 no_previa_oc`, `409 sin_suelto`, `403 solo_compra_propia` |
| `/api/compras/importar` | POST | `requireUser` (sin cambios) | `importarComprasSchema`: con `carga_inicial: true`, `motivo` obligatorio (1 a 300) | como hoy; el reporte suma por fila las omisiones `compra_con_oc` y `compra_en_aprobacion` | `403` carga inicial sin ser admin (`puedeImportar(rol, true)` pasa de `esPlanner` a `esAdmin`; `MENSAJE_IMPORTAR_SIN_PERMISO` pasa a «La carga inicial de compras ya hechas solo la hace el administrador»); `400 motivo_requerido`; las omisiones se calculan en la vista previa y otra vez bajo candado |

```ts
// src/lib/compras/esquemas.ts
export const ETAPAS_COMPRA = ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa", "oc_emitida", "desestimada"] as const;  // tipos.ts
export const ETAPAS_PREVIAS_A_OC = ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa"] as const;
export const ACCIONES_ETAPA = ["proponer", "aprobar_jpa", "aprobar_sa", "devolver", "desestimar"] as const;
export const cambiarEtapaSchema = z.strictObject({
  revision,
  accion: z.enum(ACCIONES_ETAPA),
  motivo: textoOpcional("El motivo", MAX_MOTIVO_EVENTO),          // refine en el servicio: obligatorio en devolver, desestimar y sustitución
  sustitucion: z.boolean().default(false),                        // solo admin; true sin ser admin → 403
});
```

`CompraApi` suma: `etapa: EtapaCompra`, `etapa_desde: string`, `sin_aprobacion: boolean` (llegó a OC emitida sin JPA ni SA: carga inicial o compra migrada ya confirmada), `paso_pendiente: "jpa" | "sa" | "oc" | null` (`null` en negociación, OC emitida y desestimada) y en `puede`: `proponer`, `aprobar` (el paso que toque), `aprobar_en_sustitucion`, `emitir_oc` (reemplaza a `confirmar`, que queda como alias un tiempo para no romper la pantalla en la ventana de despliegue), `devolver`, `desestimar`, `mover_llegada`. `EtapaCambioApi = { accion, desde, hacia, motivo, en_sustitucion, sin_aprobacion, usuario_nombre, rol, created_at }`. `AprobadorApi = { perfil_id, nombre, email, activo }`. `LlegadaApi = { compra_id, numero, numero_oc, proveedor, etapa, linea_id, entrega_id, tipo, marca, agrupacion_marca, gml: string /* «HOMBRE · URBANO · DENIM» */, equivalencia, tallas, llegada_esperada /* mes de la entrega */, fecha_llegada /* §2.10 */, fecha_llegada_dia: string | null, unidades /* §2.10 */, pendiente, firme: boolean, estado: EstadoLlegada, embarque: { id, codigo, estado } | null, paquete: { id, codigo } | null, vencida: boolean }`; sin costos (la tabla la ven todos los roles).

**Servicio.** `src/lib/compras/etapas.ts` (puro, nuevo): `ETAPA_DE_ESTADO`, `transicionEtapa(etapa, accion)`, `puedeCambiarEtapa(compra, usuario, aprobadores, ultimaAprobacionJpa)`, `pasoPendiente(etapa)`, `rotuloEtapa(compra)` y `resumenEtapa(...)`; `servicio.ts` suma `cambiarEtapa` y `resumenAprobaciones`. `puede(...)` de `permisos.ts` deja de mirar solo el estado: mira la etapa para `editar` y para `emitir_oc`.

## 4. Pantallas

Kit de Vector2 (`Alert`, `Badge`, `Chips`, `Modal`, `Field`, `Card`, `EmptyState`), `es-PE`, 390 px.

### 4.1 Compras → lista (`/compras/registro`)

| Qué cambia | Detalle |
|---|---|
| Columna «Estado» | Pasa a mostrar un solo rótulo con etapa y estado (`rotuloEtapa`): Negociación (neutro), Propuesta, Aprobación JPA, Aprobación SA (marca), OC emitida (marca), Recibida, Recibida · saldo cancelado (éxito), Cancelada, Desestimada (alerta). Siempre texto, nunca solo color. Una compra con `sin_aprobacion` lleva al lado un `Badge` **«Sin aprobación»** (aviso) con la ayuda «Entró como OC emitida por la carga inicial, sin pasar por JPA ni SA» |
| Filtro «Sin aprobación» | Chip que deja solo las compras con OC emitida sin JPA ni SA (en producción, al migrar, las 66 confirmadas de la carga inicial) |
| «Días en la etapa» | Debajo del rótulo, solo en etapas pre-OC: «hace 3 días» (de `etapa_desde`) |
| Filtros | Chips: **Antes de la OC (n)** · **Por aprobar por mí (n)** (solo si soy aprobador designado o admin) · **OC emitida (n)** · **Recibidas (n)** · **Cerradas (n)** (canceladas y desestimadas). Un `Select` «Etapa» con las seis etapas para filtrar fino. `?etapa=` en la URL; el `?estado=borrador` viejo se lee como «Antes de la OC» |
| Excel | Columnas `ETAPA` y `ETAPA_DESDE`; hoja `ETAPAS` |
| «Nueva compra» | Sin cambios; la compra nace en Negociación y el mensaje lo dice |

### 4.2 Compras → detalle

- **Línea de pasos** arriba de la cabecera: Negociación → Propuesta → Aprobación JPA → Aprobación SA → OC emitida, con el paso actual marcado, quién y cuándo movió cada uno (de `etapas`), y una desestimada tachada con su motivo. Una compra con `sin_aprobacion` muestra los pasos de JPA y SA en gris con el texto «Sin aprobación: carga inicial» (o «compra anterior a las etapas» en las migradas) y, si la hay, el motivo de la carga inicial. Después de la OC, la línea de tiempo logística de 08b-1b sigue como está.
- **Botones según etapa y permiso** (`puede`): Negociación: «Enviar a aprobación», «Desestimar». Propuesta: «Aprobar como JPA» (designado JPA), «Devolver a negociación», «Desestimar». Aprobación JPA: «Aprobar como SA» (designado SA), «Devolver», «Desestimar». Aprobación SA: «Emitir OC» (reemplaza «Confirmar compra»), «Devolver», «Desestimar». El admin no designado ve además «Aprobar en sustitución…». «Desestimar» aparece solo para el dueño de la compra, el gerente, el planner y el admin: el aprobador designado, por serlo, ve «Aprobar» y «Devolver», no «Desestimar» (decisión 292). En las cuatro etapas previas a la OC, **«Mover llegada esperada…»** (`puede.mover_llegada`, §2.9): diálogo con las entregas que tienen parte suelta (mes, unidades, y «en el embarque X» para lo asignado, que no se mueve desde aquí), un `Select` de mes (desde el siguiente a `k'`), motivo y causa; «Revisar» llama con `?previsualizar=1` y muestra cómo quedan las entregas (fusiones, cambio de temporada) antes de «Mover». Nota fija: «No pierde las aprobaciones».
- **Diálogos:** Enviar a aprobación: resumen (líneas, unidades, costo por moneda) y aviso «mientras esté en aprobación no se puede editar». Aprobar: el mismo resumen, quién propuso y cuándo; botón «Aprobar». Devolver y Desestimar: motivo obligatorio (1–300); Desestimar avisa «no se puede deshacer». Emitir OC: el diálogo de «Confirmar» de 08g (vista previa con reparto y exceso, justificación si excede) más el campo **Número de OC** prellenado si ya existe y obligatorio si falta.
- **Edición:** en Propuesta y en las aprobaciones, los botones de editar cabecera y líneas se ocultan y una nota dice «Para cambiar algo, devuélvela a negociación (se pierden las aprobaciones)». OC, viaje, embarque, fotos, descripción y modelo siguen editables.
- **Historial:** los eventos `cambiar_etapa` se leen en castellano («Aprobada como JPA por J1», «Devuelta a negociación por S1: precio fuera de objetivo»).

### 4.3 Otras pantallas

| Pantalla | Cambio |
|---|---|
| Compras → Importar | La casilla «Carga inicial de compras ya hechas» solo aparece para el admin, con un campo **Motivo** obligatorio y el aviso «Estas compras entran como OC emitida sin pasar por JPA ni SA y quedan marcadas «Sin aprobación»». La vista previa lista como omitidas las filas que agregarían líneas a una compra con OC (`compra_con_oc`: «Agrégala desde el detalle de la compra, con motivo») o en aprobación (`compra_en_aprobacion`) |
| Inicio | Aviso para cada aprobador designado con pendientes: «Tienes 3 compras esperando tu aprobación como JPA» (enlaza a la lista con «Por aprobar por mí»). Para quien puede emitir: «2 compras aprobadas por SA esperan su OC». No bloquea nada |
| Viajes y embarques → tarjetas (08f) | La cifra aparte de borradores pasa a llamarse «Sin OC emitida» (antes «en borrador»), con el desglose por etapa en el detalle de la tarjeta. Sigue sin sumar (decisión 232). La regla 258 sigue: una compra antes de la OC en el embarque le impide pasar a Recibido; desestimarla lo libera |
| Huecos, «Por recibir» | Sin cambios de cifras (solo cuenta la OC emitida). El rótulo «confirmadas» de la ayuda pasa a «con OC emitida» |
| Compras › Flujo | Ver §4.5: fila informativa de posibles, columna «Posibles», tabla de llegadas con todos los estados y detalle por GML. Las cifras firmes no cambian |
| Mesa de decisión (07j) | Sin cambios de cifras: las cuatro etapas pre-OC siguen entrando como «estimado» (pregunta 7). El detalle de «estimado» muestra la etapa |
| Administración → «Aprobadores de compras» (nueva; el admin la edita, el gerente de compras la ve en solo lectura, como Usuarios en 00b) | Dos listas (JPA y SA); para el admin, con `Select` de perfiles activos para agregar y un botón para quitar; para el gerente, las mismas listas sin controles y un `Alert` «Solo un administrador designa aprobadores»; aviso si un paso no tiene aprobador válido («Nadie puede aprobar como SA: las compras se quedarán en Aprobación JPA»). Los demás roles ven quién aprueba en el detalle de cada compra y en la ayuda de la lista |

### 4.4 Qué ve cada rol

| Rol | Ve | Hace |
|---|---|---|
| comprador | todas las compras y sus etapas | crea, edita en negociación, propone, devuelve, desestima y mueve la llegada de **las suyas** |
| gerente de compras (00b) | todo, también la pantalla de aprobadores (solo lectura) | todo lo del planner en Compras: propone, devuelve, desestima, mueve la llegada, emite OC; aprueba solo si está designado; no hace la carga inicial |
| planner | todo | igual que el gerente (sin la pantalla de aprobadores) |
| admin | todo | todo, designa aprobadores, aprueba en sustitución, carga inicial con motivo |
| aprobador designado (cualquier rol) | lo de su rol | además aprueba y devuelve en su paso; no desestima por ser aprobador |

### 4.5 Compras › Flujo: las llegadas de la fila y del GML

**Lista de filas** (`flujo-panel.tsx`, `vista-flujo.ts`): columna nueva **«Posibles»** al lado de «En camino», en gris y con la ayuda «compras antes de la OC: no suman al stock ni al IMI». Los **totales por género, mundo y línea** (`totales-grupo.tsx`) suman la misma columna.

**Detalle de una fila GML × agrupación** (`detalle-fila.tsx`):

- En la matriz, debajo de «Ingresos», una fila gris **«Llegadas posibles (sin OC)»** por mes, que no entra en el stock ni en el IMI de la columna (el título de la fila lo dice).
- «Entregas que llegan» se reemplaza por **«Llegadas de esta fila»**: la misma tabla que la sección del grupo (abajo), con sus columnas, su orden por defecto (fecha de llegada ascendente, y por columna), sus chips por estado y su línea de cuadre contra «En camino» y «Por confirmar» de la fila. Cabecera: «Firme por recibir: 1 200 u · Posibles: 800 u (no suman)». Además de ordenar, se puede **agrupar por estado** (subtotal por estado en el orden del recorrido: Negociación → … → OC emitida · sin embarque → Embarque planificado → En tránsito → Retrasado → Vencida · por cerrar → Recibida).
- Vacío: «Ninguna compra espera llegadas en esta fila» (con los chips por defecto) o «Nada con este filtro».
- En el celular (390 px) la tabla se vuelve tarjetas: mes y estado arriba, compra y proveedor, unidades y pendiente.

**Llegadas del grupo, debajo de «Totales por género, mundo y línea»** (decidido con Javier, decisión 296). Es el «detalle de GML» que pidió: en su ejemplo, la lista filtrada a HOMBRE (4 filas, 336 en camino) y, debajo, una fila por cada llegada de esas filas.

- **Dónde se abre (default elegido, sin pregunta):** una sección propia, **«Llegadas de …»**, pegada debajo de la tarjeta de totales (`totales-grupo.tsx`), que se abre de dos maneras: **(a) sola**, cuando los filtros de la lista dejan un único género, un único género · mundo o un único GML (`genero_id`, `mundo_id`, `linea_id`): muestra las llegadas de todas las filas de la lista, de todas sus agrupaciones; y **(b) con un clic en una fila de los totales** (por género, mundo o línea; en «Por línea» es el GML), que la abre para ese grupo dentro de lo filtrado. El grupo elegido va en la URL (`?llegadas=linea:<clave>`), como `?fila=`; «Cerrar» la quita. *Por qué las dos:* la (a) es el caso de la captura de Javier y no pide ningún clic; la (b) sirve cuando la lista trae varios grupos y responde a «desde los totales». *Descartado:* abrirla solo con clic (en el caso de Javier obligaría a un clic redundante); una página aparte (se pierde el contexto de los totales); una matriz mensual con IMI del grupo (no se pidió y el IMI de cada fila ya está en su detalle).
- **Columnas** (una fila por llegada, §2.10): **Marca** (o agrupación de marca si la línea es por agrupación; tipo de lote debajo, en chico) · **Agrupación** (solo si el grupo tiene más de una) · **GML** (solo si el grupo tiene más de uno) · **Proveedor** · **Fecha de llegada** (la del embarque si la tiene, si no la esperada; con «vencida» si corresponde) · **Estado** (`estadoLlegada`: Negociación … Aprobación SA con el sello «posible», OC emitida · sin embarque, Embarque planificado, En tránsito, Retrasado, Vencida · por cerrar, Recibida) · **Unidades** · **Compra** (número con enlace al detalle; OC debajo si la tiene) · **Embarque / paquete** (código con enlace a su tarjeta en Viajes y embarques, o «—»).
- **Orden:** por defecto **fecha de llegada ascendente** (y, a igual fecha, por estado en el orden del recorrido y por compra); cada columna ordena al tocar su encabezado (ascendente, descendente), como la lista del Flujo.
- **Totales por estado** encima de la tabla, en chips que además filtran: un chip por estado con sus unidades, más «Posibles (no suman)». Debajo, la **línea de cuadre**: «En camino 336 u = firmes por llegar 318 + recibidas en mes sin publicar 18 · Por confirmar 40 u = vencidas por cerrar 40», contra los mismos números de la fila de totales. Si no cuadra (no debería: lo cubre R-21), un aviso «Las llegadas no cuadran con los totales: recarga» en vez de cifras silenciosamente distintas.
- **Ocultas por defecto:** desestimadas y canceladas (chip «Desestimadas y canceladas», apagado; al encenderlo se piden a la API) y recibidas en meses ya publicados (chip «Recibidas»). Las recibidas en un mes sin publicar se ven siempre, porque suman en «En camino».
- **Volumen:** se pintan 50 llegadas y «Mostrar más», como los totales; un grupo de género entero puede traer cientos.
- **Celular:** tarjetas (fecha y estado arriba; marca, proveedor y unidades; compra y embarque como enlaces).

El detalle de una fila (arriba) muestra la misma tabla para esa sola fila, con las mismas columnas, orden y chips; desde él, «Ver las llegadas del GML» abre la sección para su GML.

**Visibilidad por rol** (pedido de Javier, decisión 297). En las tablas de llegadas (la del grupo y la de la fila) **el comprador ve solo las llegadas de las filas de sus GM** (combinaciones género × mundo de las que es responsable en M1b; un lote, por las filas de su reparto); **gerente de compras, planner y admin ven todo**. El servicio filtra las filas antes de armar las llegadas (no la pantalla) y devuelve `filas_ocultas`; la sección lo dice («Solo tus GM: 3 de 4 filas») y el cuadre se hace contra la suma de **esas** filas, para que también cuadre para él. Un comprador sin GM asignados ve «No tienes GM asignados: pide a un planner que te asigne combinaciones». En el detalle de una fila que no es suya, la matriz se sigue viendo como hoy y la tabla de llegadas dice «Las llegadas de esta fila las ve su responsable». **Conflicto con lo registrado:** hasta hoy el responsable de GM era «un filtro, no un permiso» (M1b, decisión 28, ficha 08 §3) y el comprador ve todo Compras; la decisión 297 lo cambia **solo para estas tablas**. La lista del Flujo, Huecos, la matriz de la fila y Compras siguen como están (pregunta 11).

**Es una regla de presentación, no de seguridad** (decisión 297, pendiente de que Javier confirme que basta). El comprador puede ver esas mismas compras y sus llegadas por otros caminos que esta ficha **no** cierra: `GET /api/compras` (todas las compras con sus líneas, GML y entregas), `GET /api/compras/llegadas` (las vencidas de 08e, «Por cerrar»), las tarjetas de embarques (08f) y la lista y la matriz del Flujo. El filtro sirve para que la tabla le muestre lo suyo y el cuadre le cierre, no para ocultarle datos. Por coherencia, el alias `entregas` de `GET /api/flujo/fila` se filtra igual que `llegadas` (§3.2), para que dos partes de la misma respuesta no se contradigan. Convertirla en una regla de seguridad pediría filtrar también esas rutas y es otra ficha (§7).

## 5. Reglas de negocio (vitest; las de SQL también en el humo)

1. **R-1 Correspondencia.** `ETAPA_DE_ESTADO` y el trigger: toda combinación de §2.1 se acepta y cualquier otra se rechaza (`etapa_incoherente`). Insertar un borrador sin etapa deja `negociacion`; una confirmada de carga inicial, `oc_emitida`.
2. **R-2 Transiciones.** `transicionEtapa` admite solo: negociación→propuesta (`proponer`), propuesta→aprobación JPA (`aprobar_jpa`), aprobación JPA→aprobación SA (`aprobar_sa`), aprobación SA→OC emitida (`emitir_oc`), {propuesta, aprobación JPA, aprobación SA}→negociación (`devolver`), {las cuatro pre-OC}→desestimada (`desestimar`). Todo lo demás es `transicion_invalida`: saltar pasos, aprobar SA antes que JPA, devolver desde negociación, mover una desestimada o una OC emitida.
3. **R-3 Desestimada es terminal.** Ninguna acción la mueve; no se edita (es `cancelada`); no cuenta en el flujo, ni en «Por recibir», ni en la mesa; libera su número de OC y su clave de importación (ya lo hacen los índices y funciones que excluyen `cancelada`).
4. **R-4 Nada entra al flujo sin pasar por SA.** `confirmar_compra` responde `sin_aprobacion` fuera de `aprobacion_sa`, y el trigger rechaza `borrador → confirmada` si la etapa no era `aprobacion_sa`, aunque se llame directo a la base. Única excepción: la carga inicial, que inserta compras ya hechas en `oc_emitida` (decisión 293) y queda marcada `sin_aprobacion`; el trigger rechaza todo insert con `estado <> 'borrador'` y `origen <> 'carga_inicial'` (`alta_sin_borrador`).
5. **R-5 Lo que se aprueba es lo que se ve.** En propuesta, aprobación JPA y aprobación SA, `editar_compra`, `guardar_linea`, `quitar_linea` y el importador sobre esa compra responden `en_aprobacion`/`compra_en_aprobacion`. Asignar viaje o embarque, mover fechas por agrupador o con el modo previa a la OC de `POST /api/compras/llegadas/reprogramar` (la llegada esperada, §2.9), OC, fotos, descripción y modelo siguen permitidos.
6. **R-6 Devolver reinicia la ronda.** Tras `devolver`, la compra vuelve a negociación y para llegar a OC tiene que pasar otra vez por JPA y SA; las aprobaciones viejas quedan en el historial pero no valen.
7. **R-7 Solo el designado aprueba.** `aprobar_jpa` exige un aprobador válido (fila `jpa` y perfil activo) igual al actor; `aprobar_sa`, ídem con `sa`. Un aprobador desactivado no aprueba (`aprobador_inactivo`).
8. **R-8 Cuatro ojos.** Quien aprobó como JPA en la ronda vigente no puede aprobar como SA la misma compra (`mismo_aprobador`), tampoco en sustitución.
9. **R-9 Sustitución.** El admin puede aprobar un paso sin estar designado solo con `sustitucion: true` y motivo; la fila queda con `en_sustitucion = true`. Cualquier otro rol con `sustitucion: true` → `403`.
10. **R-10 La compra propia del comprador.** El comprador propone, devuelve, desestima y mueve la llegada solo de compras con `perfil_id = yo` (`solo_compra_propia`), comprobado en el servicio y otra vez en SQL bajo candado.
11. **R-11 Motivos.** `devolver`, `desestimar` y toda sustitución sin motivo → `motivo_requerido`; el motivo se guarda en `compra_etapa_cambios.motivo`, en `compra_eventos.motivo` y, al desestimar, en `compras.motivo_cancelacion` (recortado a 200).
12. **R-12 Historial inmutable.** Todo cambio de etapa deja exactamente una fila en `compra_etapa_cambios` y un evento en `compra_eventos`, en la misma transacción, con la misma `revision`; el trigger rechaza `update`, `delete` y `truncate` (salvo `perfil_id → null`).
13. **R-13 Concurrencia.** Dos personas que aprueban la misma compra a la vez: una gana y la otra recibe `compra_cambio`; nunca quedan dos filas `aprobar_jpa` seguidas.
14. **R-14 Emitir OC pide número.** Sin `numero_oc` guardado ni enviado → `oc_requerida`; con uno repetido para el proveedor → `oc_repetida` (índice de la 0038).
15. **R-15 Lo que cuenta no cambia.** `ESTADOS_QUE_CUENTAN` sigue siendo `confirmada` y `recibida`; prueba: el flujo de un caso sintético da las mismas cifras con las compras migradas que antes de migrar. Ninguna recepción ni cambio de etapa toca `venta_stock_mensual` (decisión 262).
16. **R-16 Migración.** La correspondencia de §2.6 sobre un juego sintético con las cuatro situaciones (borrador, confirmada, recibida con saldo cerrado, cancelada sin y con `confirmada_at`) da la etapa esperada; correrla dos veces no cambia nada y deja una sola fila `migracion` por compra, con `sin_aprobacion` verdadero exactamente en las de `oc_emitida`; el `updated_at` de las compras no cambia (trigger apagado durante el backfill) y el trigger queda habilitado al terminar. Sobre una copia con la forma de producción (71 compras, 5 borradores y 66 confirmadas): 5 `negociacion` y 66 `oc_emitida`.
17. **R-17 Rótulo único.** `rotuloEtapa` da un solo texto por compra con la precedencia: saldo cerrado > desestimada > cancelada > recibida > OC emitida > etapa pre-OC.
18. **R-18 Resumen.** `resumenAprobaciones` cuenta para un usuario las compras en `propuesta` si es JPA válido y en `aprobacion_jpa` si es SA válido (excluye aquellas en que él aprobó JPA); `por_emitir` = compras en `aprobacion_sa` para quien puede emitir.

19. **R-19 Llegada esperada siempre.** Toda línea activa de una compra en cualquier etapa tiene al menos una entrega activa y sus entregas suman sus unidades; si antes de migrar hay alguna línea activa sin entregas activas, la migración falla y lista los casos (no crea entregas de respaldo: chocarían con `unique (linea_id, periodo)` si hubiera una inactiva en ese mes); `proponer` con una entrega `≤ k'` responde `llegada_vencida` con las líneas y meses.
20. **R-20 Lo posible no suma.** Con un caso sintético, agregar una compra en negociación a una fila cambia `posibles_por_mes` y la columna «Posibles» y **no** cambia `S_m`, `imi_m`, `C_m`, `X_m`, la señal, «En camino» ni «Por recibir»; emitir su OC la pasa de posible a firme y entonces sí los cambia.
21. **R-21 Cuadre.** Sobre cualquier conjunto de filas (una fila, un GML, un género filtrado) y **solo con lo que está dentro del horizonte**: `Σ` firmes pendientes con mes de ingreso `≤ horizonte.hasta` + recibidas con `recibida_periodo > k'` = `Σ resumen.en_camino`; `Σ` «Vencida · por cerrar» = `Σ resumen.por_confirmar`; `Σ` posibles dentro del horizonte = `Σ posibles_por_mes`. Lo de después de `horizonte.hasta` va a `fuera_horizonte` y lo de lotes sin agrupación de marca o sin reparto a `sin_fila`, y ninguno entra en las igualdades. Casos: lote repartido en dos filas del mismo GML, entrega partida entre un embarque y un resto suelto, recepción en mes sin publicar, cierre de 08e, una entrega firme después del horizonte, un lote con una marca sin agrupación.
22. **R-22 Estado de una llegada.** `estadoLlegada` sigue la precedencia de §2.10 con un caso por estado (incluidos: parte asignada a un embarque en tránsito y resto suelto de la misma entrega; vencida; recibida por cierre de 08e; retrasada).
23. **R-23 Ocultas por defecto.** La tabla nunca trae desestimadas ni canceladas si no se piden (`incluir`), y el filtro por defecto «Por llegar» no muestra recibidas.
24. **R-24 Recibir no mueve el stock.** Ninguna llegada en estado Recibida cambia `stock_k` ni el stock publicado de la fila (262); prueba con un cierre de 08e sobre un caso sintético.
25. **R-25 El comprador ve solo sus GM en las llegadas (regla de presentación).** Con el rol comprador, `/api/flujo/llegadas`, `llegadas` **y el alias `entregas`** de `/api/flujo/fila` no devuelven ninguna llegada de una fila fuera de sus combinaciones (también si manda `grupo` o `gml_id` de otra), y el cuadre usa solo sus filas; con gerente, planner y admin, todas. Orden por defecto: `fecha_llegada` ascendente. La prueba **no** afirma que el comprador no pueda ver esas compras por `/api/compras`, `/api/compras/llegadas` o las tarjetas de embarques (decisión 297).
26. **R-26 La puerta de la carga inicial.** (a) El trigger rechaza un insert con `estado <> 'borrador'` salvo `origen = 'carga_inicial'` (`alta_sin_borrador`), también llamando a la base directo. (b) `importar_compra` sin `estado` u `origen` responde `datos_invalidos` (sin valores por defecto); una carga inicial con actor planner, gerente o comprador responde `solo_admin` en SQL y `403` en la ruta; sin motivo, `motivo_requerido`; con admin y motivo, la compra nace en `oc_emitida` con el evento `importar` cuyo `resumen` empieza con «Carga inicial sin aprobación» y una fila `importar` con `sin_aprobacion = true`. (c) Agregar líneas a una compra existente en `oc_emitida` responde `compra_con_oc` para todos los roles, también en la carga inicial; en propuesta o aprobaciones, `compra_en_aprobacion`.
27. **R-27 La foto lleva la etapa.** Después de la migración, `compra_foto` incluye `etapa`; el `despues` de un cambio de etapa dice la etapa nueva y el `antes` la anterior; las demás claves no cambian de nombre ni de forma.
28. **R-28 Mover la llegada antes de la OC.** En propuesta y aprobaciones, el modo previa a la OC mueve la parte suelta entera de las entregas elegidas a un mes `> k'` sin cambiar la etapa ni las unidades de la línea, fusiona con la entrega del mes destino si existe y reparte los lotes; responde `sin_suelto` si la entrega está entera en un embarque, `no_previa_oc` con una compra con OC, `sigue_vencida` con un mes `≤ k'`, `solo_compra_propia` a un comprador con una compra ajena; sin `entregas`, la ruta hace exactamente lo de hoy (solo lo vencido de una confirmada).
29. **R-29 El aprobador no desestima.** Un comprador designado JPA o SA puede `aprobar_*` y `devolver` una compra ajena en su paso, y `desestimar` le responde `sin_permiso`; el dueño de la compra, el gerente, el planner y el admin sí desestiman.

## 6. Criterios de aceptación / hito de prueba (sección AE del checklist)

Automáticos (`qa`): `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`; humo `scripts/humo-00H1.sql` en dos pasadas; `tests/api.guards.roles.test.ts` con la ruta nueva `POST compras/[id]/etapa` (abierta con `requireUser`, frena en el servicio) y `PUT compras/aprobadores` (`requireAdmin`).

Con Javier, en producción y con compras de prueba rotuladas «PRUEBA 08h» (desestimarlas al terminar):

- [ ] Tras la migración: el número de compras que cuentan en Flujo y «Por recibir» es el mismo que antes; los 5 borradores aparecen como Negociación y las 66 confirmadas como OC emitida con el sello «Sin aprobación»; «Último cambio» de cada compra muestra la misma fecha que antes de la migración (no la de hoy).
- [ ] Como admin, en Administración → Aprobadores de compras, designar a J1 como JPA y a S1 como SA.
- [ ] Como C1: crear una compra (Negociación), editarla, «Enviar a aprobación» (Propuesta). Ya no puede editar líneas; sí puede asignarla a un embarque y subir una foto.
- [ ] Como J1: ve el aviso en Inicio y el chip «Por aprobar por mí (1)»; aprueba (Aprobación JPA). Como J1 otra vez, «Aprobar como SA» no aparece.
- [ ] Como S1: devuelve a negociación con motivo; C1 ve el motivo en la línea de pasos y en el historial; corrige, vuelve a proponer; J1 y S1 aprueban de nuevo.
- [ ] Como planner (o gerente G): «Emitir OC» pide el número de OC y, si excede el tope, la justificación; tras emitir, la compra aparece en Flujo y en «Por recibir» y la tarjeta del embarque la suma.
- [ ] Como C2: no puede proponer ni desestimar la compra de C1 (`403`), ni emitir OC.
- [ ] Desestimar desde Aprobación JPA con motivo: la compra queda Desestimada, no se puede mover, sale de «Sin OC emitida» en la tarjeta del embarque, y su número de OC queda libre para otra compra del mismo proveedor.
- [ ] Como admin sin estar designado: «Aprobar en sustitución…» exige motivo y el historial lo dice.
- [ ] Como planner (o gerente G), la casilla «Carga inicial» no aparece en Importar y un `POST` con `carga_inicial: true` responde 403. Como admin, sin motivo no deja importar; con motivo, la compra de prueba entra como OC emitida con «Sin aprobación» y el motivo en su historial.
- [ ] Importar (como admin o planner) un archivo que agrega una línea a una compra con OC emitida: la vista previa la omite con «Agrégala desde el detalle de la compra, con motivo».
- [ ] Con la compra de prueba en Aprobación JPA, «Mover llegada esperada…» lleva su entrega suelta a otro mes posterior al último publicado: la etapa sigue en Aprobación JPA y el historial dice el motivo; una entrega entera en un embarque no se ofrece para mover.
- [ ] Si J1 es comprador, como J1 en la compra de C1 en Propuesta: ve «Aprobar como JPA» y «Devolver», y no «Desestimar».
- [ ] Como gerente G, Administración → Aprobadores de compras se ve sin botones; como planner, no aparece en el menú.
- [ ] La mesa de decisión muestra el mismo «estimado» que antes de la migración.
- [ ] Excel de Compras con `ETAPA`, `ETAPA_DESDE`, `LLEGADA_ESPERADA` y la hoja `ETAPAS`.
- [ ] «Nueva compra» no se guarda sin llegada esperada en cada línea; «Enviar a aprobación» con una llegada en un mes ya publicado responde que hay que actualizarla.
- [ ] Compras › Flujo: la compra de prueba en Negociación aparece en «Posibles» de su fila y de su línea en los totales, y en la fila gris de la matriz; el stock proyectado, el IMI y «En camino» no cambian. Tras emitir la OC pasa a firme y entonces sí cambian.
- [ ] Detalle de la fila: «Llegadas de esta fila» muestra la compra en cada etapa por la que pasa, con su embarque cuando se asigna; los chips filtran; las desestimadas no aparecen hasta encender su chip.
- [ ] Compras › Flujo filtrado a HOMBRE: debajo de los totales se abre sola «Llegadas de HOMBRE», una fila por llegada de todas sus agrupaciones, ordenada por fecha de llegada ascendente; los totales por estado cuadran con «En camino» y «Por confirmar» de la fila de totales. Sin filtro, un clic en una fila de «Por línea» la abre para ese GML.
- [ ] Ordenar por proveedor y por estado; encender «Desestimadas y canceladas» muestra la compra desestimada de la prueba.
- [ ] Como comprador C1: la sección dice «Solo tus GM» y no muestra llegadas de filas de otros; el cuadre coincide con la suma de sus filas. Como gerente G y como admin: ven todas.

## 7. Fuera de alcance

- **Notificaciones por correo o WhatsApp** a los aprobadores: solo el aviso en Inicio y el chip. Pide un proveedor de correo y su ficha.
- **Montos o reglas que salten aprobaciones** (por ejemplo, compras chicas o intercompany del CD sin SA): todas pasan por JPA y SA (pregunta 3). Si Javier quiere umbrales, es una tabla de reglas aparte.
- **Re-aprobar una OC emitida que se edita**: sigue la decisión 240 (editar una confirmada pide motivo, sin nueva aprobación).
- **Reactivar una desestimada** o «duplicar como nueva compra»: se crea otra compra.
- **Posibles en Huecos** (tarjetas del celular): esta entrega los muestra solo en Compras › Flujo (pregunta 8).
- **Matriz mensual con IMI de un grupo** (GML, mundo o género): el detalle por grupo es la tabla de llegadas con su cuadre (§4.5).
- **Restringir al comprador fuera de las tablas de llegadas** (lista del Flujo, Huecos, matriz, Compras): sigue viendo todo con «Mis…» como filtro (pregunta 11).
- **Convertir la 297 en una regla de seguridad**: pediría filtrar por GM también `GET /api/compras`, `GET /api/compras/llegadas`, las tarjetas de embarques y la lista del Flujo, y revisar el principio «el responsable es un filtro, no un permiso» de M1b. Esta ficha la deja como regla de presentación (pregunta 14).
- **Reabrir la carga inicial al planner o al gerente**: queda solo del admin con motivo hasta que Javier diga otra cosa (pregunta 12).
- **Fecha de llegada por día**: se queda en mes (pregunta 10).
- **Etapa en el importador** (columna `ETAPA` en la plantilla) y cambios de etapa en bloque.
- **Impacto completo en el flujo al proponer o aprobar** (ver el IMI resultante antes de aprobar): es la entrega de impacto pendiente desde 08g §7.
- **Proformas y CV esperado (08c E2)**: no dependen de esta ficha.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| Ventana de despliegue: con la `00H1` aplicada y el código viejo, «Confirmar» de un borrador falla | Migración y código juntos (§2.7), aviso previo a los usuarios; el error del trigger es explícito y no deja nada a medias |
| Compras atascadas porque no hay aprobador válido (vacaciones, usuario desactivado) | Varios aprobadores por paso, aviso en Administración y sustitución del admin con motivo (R-9) |
| Javier lee «Aprobación JPA» como «esperando a JPA» | Pregunta 1; cambiar la lectura solo cambia rótulos y el orden de los botones, no el modelo |
| Los borradores importados quedan en Negociación aunque ya estén negociados | Pregunta 4; el planner puede proponerlos en lote mañana si hiciera falta (fuera de alcance: acción en bloque) |
| Cambiar la etapa sube la `revision` de la compra y caduca la validación de embarque (08f) que la contiene, aunque no cambie «Por recibir» | Se acepta: es raro y revalidar es un clic. Si molesta, `huellaContenido` deja de mirar la revisión de las compras que no cuentan (cambio chico, con su propia prueba) |
| `updated_at` de todas las compras se movería con la migración y «Modificado por» mostraría la fecha de la migración | §2.6: el backfill corre con `set_updated_at` apagado y la poscondición comprueba que quedó habilitado; `VERSION_METODO_FLUJO` sube para que la caché del flujo se invalide igual |
| La carga inicial sigue siendo una entrada al flujo que se salta JPA y SA | Solo el admin, con motivo, marcada «Sin aprobación» y visible en la lista, el detalle y el historial; el trigger cierra la base a cualquier otra alta que no sea borrador; el importador no agrega líneas a una compra con OC (decisión 293, R-26) |
| La 297 se lee como si escondiera datos al comprador | Dicha como regla de presentación en §4.5, en la decisión y en R-25 |
| El Flujo lee también los borradores y crece su lectura | Una sola lectura más amplia de compras (cientos de filas) y una pasada de `ingresosPorFila`; se mide en `qa` contra el presupuesto del flujo (08 §0.6) y, si se pasa, los posibles se calculan solo en el detalle de fila y en `/api/flujo/llegadas` y la columna de la lista se apaga |
| Confundir posibles con firmes | Siempre separados: color gris, sello «posible», fila de la matriz con «(sin OC)» en el título, cabecera «no suman»; prueba R-20 |
| Alguien escribe un `estado` sin pasar por las funciones | El trigger de coherencia lo rechaza; RLS sin políticas y solo `service_role` |
| Desacople entre `etapa` y `estado` en código TS que solo mira `estado` | Las pantallas leen `rotuloEtapa`; prueba estática que prohíbe usar `ESTADOS_COMPRA` para rótulos fuera de `etapas.ts` y `vista-compras.ts` |

## 9. Orden de construcción por tandas (después de 00b)

1. **T1 · `datos`**: `00H1` (columnas, `compra_aprobadores`, `compra_etapa_cambios` con su trigger, `compras_migrar_etapas` con su precondición, backfill con `set_updated_at` apagado y poscondición, `set not null`, trigger de coherencia, `cambiar_etapa_compra`, los `create or replace` de §2.7 incluidos `compra_foto`, `importar_compra` y `reprogramar_compra_suelta`), humo y validación local en dos pasadas, también detrás de la migración de 00b. Regenerar `database.types.ts`. **No se aplica en Vector2 hasta la ventana de T5.**
2. **T2 · `backend`**: catálogos y lógica pura (`tipos.ts`, `etapas.ts`, `permisos.ts`, `reglas.ts`), con las pruebas R-1 a R-18; servicio `cambiarEtapa`, `resumenAprobaciones`, aprobadores; rutas de §3.2; motivos nuevos; guardas en `tests/api.guards.*`.
3. **T3 · `frontend`**: lista (rótulo, días, chips, filtro, Excel), detalle (línea de pasos, botones, diálogos, edición bloqueada), Administración → Aprobadores, aviso en Inicio, rótulo «Sin OC emitida» en tarjetas, «Llegada esperada» en la captura.
3b. **T3b · `backend` + `frontend`, Flujo**: `llegadas.ts` (puro: partes de entrega, `estadoLlegada`, cuadres R-19 a R-24), posibles en el modelo del flujo, `GET /api/flujo/llegadas`, columna «Posibles», fila gris de la matriz, «Llegadas de esta fila» y el panel del GML. Se puede publicar separada de T1–T3 si se quiere ver antes (con las etapas aún sin construir, «posible» = borrador).
4. **T4 · `qa` → `seguridad` (sonnet) → `pruebas` (haiku)**: guardas por rol y por designación, concurrencia de dos aprobaciones, humo, VERDE antes de publicar.
5. **T5 · ventana de publicación**: aplicar `00H1` en `vector-two` con el MCP, registrar en `migraciones_aplicadas`, publicar el código enseguida, comprobar las cifras del flujo; `documentador` actualiza PLAN §3 y §5, DECISIONES (283 a 298), el checklist (AE) y la ficha 08 §3 («Compra» y sus estados).

## 10. Decisiones propuestas (provisionales; se registran al construir)

- **283 · Las etapas van en una columna nueva, `compras.etapa`; `estado` no cambia.** *Por qué:* hay más de 50 comparaciones con los valores de `estado` en SQL y TS, el flujo y la mesa leen `estado`, y las cuatro etapas pre-OC se comportan exactamente como un borrador. *Descartado:* ampliar `estado` con los valores nuevos (reescribir y volver a probar todas esas funciones, con el riesgo de que algo deje de contar o cuente de más).
- **284 · Seis etapas con correspondencia fija a `estado`** (§2.1); «Aprobación JPA» y «Aprobación SA» son hitos alcanzados. La coherencia la garantiza un trigger reemplazable, no un `check`. *Descartado:* `check` de pareja (pide `DROP CONSTRAINT` para ampliar); etapa nula con lectura derivada (dos representaciones de lo mismo).
- **285 · Transiciones:** adelante de a un paso; devolver a negociación desde propuesta o aprobaciones, con motivo; desestimar desde cualquier etapa previa a la OC, con motivo; desestimada terminal; la OC emitida no retrocede (se cancela como hoy). *Descartado:* retroceder un solo paso (de SA a JPA): obliga a definir qué aprobaciones siguen valiendo y no se pidió.
- **286 · JPA y SA son personas designadas por el admin en `compra_aprobadores`**, varias por paso; la designación habilita aprobar y devolver en su paso, no desestimar (292); quien aprobó JPA no aprueba SA en la misma ronda; el admin aprueba en sustitución con motivo; el gerente de compras ve la pantalla de aprobadores en solo lectura. *Descartado:* roles `jpa`/`sa` (un perfil tiene un solo rol); texto libre del aprobador (no se puede exigir ni filtrar).
- **287 · Emitir la OC es el «Confirmar» de 08g**, con la misma ruta y función: exige Aprobación SA, número de OC, reparto vigente (239) y justificación del exceso (26); la hacen admin, planner y gerente de compras.
- **288 · El contenido solo se edita en negociación** (y en OC emitida, como hoy, con motivo). Logística, OC, fotos, descripción y modelo quedan abiertos en toda etapa.
- **289 · Historial inmutable `compra_etapa_cambios`**, de solo inserción, enlazado al evento de `compra_eventos` (fotos sin duplicar).
- **290 · Qué cuenta:** solo la OC emitida cuenta en flujo y «Por recibir»; las etapas pre-OC siguen como «estimado» en la mesa y aparte en las tarjetas; desestimada no cuenta en nada; la regla 262 no cambia.
- **291 · Migración de datos** según §2.6, con una función de un solo uso y una fila `migracion` por compra (`sin_aprobacion` en las que ya tenían OC); sin `UPDATE` suelto en la migración; el backfill corre con el trigger `set_updated_at` apagado para que «Modificado por» no cambie; una precondición falla y lista las líneas activas sin entregas activas en vez de crear entregas de respaldo (hoy, 0); `VERSION_METODO_FLUJO` sube de 4 a 5. *Descartado:* leer «Modificado por» del último evento; crear la entrega de respaldo en la migración.
- **292 · Quién desestima: el dueño de la compra (el comprador, sus propias compras), el gerente de compras, el planner y el admin; el aprobador designado, por serlo, no** (solo devuelve a negociación con motivo). El comprador además propone y devuelve sus propias compras antes de la OC. Resuelve para las etapas pre-OC el pendiente de la 237 («el comprador no descarta su propio borrador»). Cancelar una compra pre-OC responde `usar_desestimar`. *Por qué el aprobador no:* un aprobador que sea comprador podría descartar compras ajenas, que su rol no le deja tocar. Pendiente de confirmar por Javier (pregunta 13).
- **293 · La carga inicial es la única alta que entra directo en OC emitida, y desde la `0.27` es solo del admin, con motivo y marcada «Sin aprobación»** (default propuesto, pendiente de confirmar por Javier, pregunta 12). Captura manual e importador normal nacen en negociación. El trigger rechaza en la base todo insert con `estado` distinto de `borrador` salvo `origen = 'carga_inicial'`; `importar_compra` deja de suponer `confirmada` y `carga_inicial` cuando faltan; el importador no agrega líneas a una compra con OC emitida (`compra_con_oc`: se agregan desde la captura, con motivo, decisión 240). *Por qué:* hoy la carga inicial (planner y admin, sin motivo) es una puerta permanente al flujo que se salta JPA y SA. *Descartado:* cerrarla del todo (Javier todavía puede necesitar cargar compras ya hechas); dejarla al planner sin motivo.
- **294 · La llegada esperada vive en el mes de cada entrega**, obligatoria desde la negociación (ya lo era por esquema y API); la cabecera solo la muestra; proponer exige que todas sean posteriores al último mes publicado; en aprobación se mueve solo por los caminos logísticos: el embarque o el paquete, y la parte suelta con el modo previa a la OC de `POST /api/compras/llegadas/reprogramar` (`entregas` en el cuerpo; mueve la parte suelta entera de cada entrega elegida, vencida o no, a un mes `> k'`, sin cambiar la etapa), con el botón «Mover llegada esperada…» del detalle. *Descartado:* fecha en la cabecera; fecha por día; recortar el movimiento a solo embarques (obligaría a devolver a negociación y repetir JPA y SA para correr un mes).
- **295 · Las compras antes de la OC se muestran como «posibles» en Compras › Flujo** (fila gris de la matriz, columna, tabla de llegadas), calculadas con la misma `ingresosPorFila`, y nunca suman al stock proyectado, al IMI, al saldo, a «En camino» ni a «Por recibir».
- **296 · Llegadas con su estado en Compras › Flujo** (Javier): una sección «Llegadas de …» debajo de los totales, que se abre sola cuando los filtros dejan un único género, género · mundo o GML, y con un clic en una fila de los totales; una fila por llegada con marca, proveedor, fecha de llegada (la del embarque o la esperada), estado, unidades, compra y embarque o paquete; orden por fecha ascendente y por columna; totales por estado que cuadran con «En camino» y «Por confirmar»; desestimadas y canceladas ocultas por defecto. El detalle de una fila muestra la misma tabla. *Descartado:* solo con clic; página aparte; matriz con IMI del grupo.
- **297 · En las tablas de llegadas el comprador ve solo las de sus GM; gerente de compras, planner y admin ven todo** (Javier). El servicio filtra (también el alias `entregas` de `/api/flujo/fila`) y el cuadre usa las mismas filas. **Es una regla de presentación, no de seguridad:** el comprador sigue pudiendo ver esas compras por `/api/compras`, `/api/compras/llegadas`, las tarjetas de embarques y la lista del Flujo; «el responsable es un filtro, no un permiso» (M1b, decisión 28) sigue valiendo como principio. Pendiente de que Javier confirme que basta (pregunta 14).
- **298 · Migración `00H1` y versión menor siguiente con `· M8 h`**, publicadas en la misma ventana; se construye después de 00b.

## 11. Preguntas abiertas para Javier (con la respuesta por defecto con que se construiría)

1. **¿«Aprobación JPA» quiere decir que JPA ya aprobó, o que la compra espera a JPA?** *Por defecto: ya aprobó (la etapa dice el último paso cumplido).*
2. **¿Quiénes son JPA y SA: personas concretas con usuario en Vector2?** ¿Puede haber un suplente? *Por defecto: personas que el admin designa, una o más por paso; el admin puede aprobar en sustitución con motivo.*
3. **¿Toda compra pasa por JPA y SA?** ¿También las del CD intercompany o las chicas? *Por defecto: todas, salvo la carga inicial de compras ya hechas.*
4. **Los borradores que ya existen, ¿quedan en Negociación o en Propuesta?** *Por defecto: Negociación.*
5. **¿Emitir la OC exige el número de OC?** *Por defecto: sí, obligatorio.*
6. **¿El comprador puede emitir la OC de su compra ya aprobada por SA?** *Por defecto: no; la emiten gerente de compras, planner o admin (como hoy confirmar).*
7. **En la mesa de decisión, ¿las compras en Negociación cuentan como «estimado»?** *Por defecto: sí, como hoy todos los borradores.*
8. **¿Las compras antes de la OC se ven como «posibles», aparte y sin sumar?** *Por defecto: sí, solo en Compras › Flujo (fila gris, columna y tabla de llegadas); en Huecos no.*
9. **¿Quien creó la compra puede aprobarla si es el JPA o el SA designado?** *Por defecto: sí; la regla de cuatro ojos es solo entre JPA y SA.*
10. **¿La llegada esperada es un mes o un día?** *Por defecto: un mes por entrega, como hoy (el flujo es mensual).*
11. **Hoy el comprador ve todo Compras con «Mis…» como filtro; en las tablas de llegadas verá solo sus GM. ¿Extendemos esa restricción a la lista del Flujo, Huecos y Compras?** *Por defecto: no, solo en las tablas de llegadas.*
12. **¿La carga inicial de compras ya hechas sigue abierta después de 08h?** Hoy la hacen planner y admin sin motivo y entra directo en OC emitida, sin JPA ni SA. *Por defecto: sí, pero solo el admin, con motivo obligatorio y marcada «Sin aprobación» (decisión 293).*
13. **¿Un aprobador designado puede desestimar la compra que está aprobando?** *Por defecto: no; solo la devuelve a negociación con motivo, y desestiman el dueño de la compra, el gerente de compras, el planner o el admin (decisión 292).*
14. **¿Basta con que «el comprador ve solo sus GM» (297) sea una regla de presentación de las tablas de llegadas?** El comprador seguiría viendo esas compras en la lista de Compras, en «Por cerrar» y en las tarjetas de embarques. *Por defecto: sí, basta.*
