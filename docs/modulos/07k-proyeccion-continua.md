# 07k · Una sola proyección viva (proyección continua)

> **Estado:** especificada el 2026-12-07, **sin construir**. Pedido de Javier del 2026-12-07: «el flujo es un trabajo que nunca se cierra… se va actualizando mes a mes… esto tenemos que mejorarlo como flujo y dinámica de trabajo. Solo hay un flujo en proceso constante.»
> - **Migraciones:** dos, con marcador (decisión 48): `07K1` (esquema, aditiva e inocua para el código vigente) y `07K2` (el paso de los datos, que se aplica con el código nuevo ya publicado). Toman **la siguiente libre al construir**: hoy la `0056` y la `0057` (la `0054` es de 08h y la `0055`, probablemente, de M16).
> - **Versión:** la siguiente versión menor libre al cerrar, con la letra siguiente de M7 que esté libre en ese momento (la `· M7 o` la tiene reservada E3a de 07j; decisión 196).
> - **Decisiones propuestas: 314 a 328, provisionales** (§10). Se registran al construir, corridas a la siguiente libre si otra ficha cierra antes. **Esta ficha sí cambia decisiones registradas**: la lista, con su número y su porqué, está en §10.2 y en la entrada nueva de `docs/DECISIONES.md` del 2026-12-07.
> - **Checklist:** sección nueva de `docs/pruebas/cowork-checklist.md` (la siguiente libre al construir; hoy AD es de 00b y AF la reserva M16).

---

## 0. Punto de partida (verificado en el árbol el 2026-12-07, HEAD `a510360`, `0.26.0 · M0 b`)

### 0.1 Qué hay hoy en producción (consultas de solo lectura del coordinador)

| Proyección | Estado | Datos hasta | Total 2027 | Qué la lee |
|---|---|---|---|---|
| «Proyección 2026–2027» | `cerrada` el 7-nov | sep-26 | 946 455 u | Flujo, Huecos, Compras, M12, M13, M15, M14 (por defecto) y 07i (referencia) |
| «Proyección 2026–2027 (seguimiento sep)» | `en_trabajo` | sep-26 | 1 010 895 u (+64 440 u, +6,8 %) | la Mesa (destino), Proyección; Javier decidió filas hoy hasta las 20:12 |

Último mes publicado (`k'`): nov-26. La Mesa tiene una corrida de Claudio de hoy y 0 láminas (falta «Crear láminas desde Vector2»; es aparte de esta ficha).

### 0.2 Cómo funciona hoy (código)

- **Ciclo de vida** (`src/lib/proyeccion/servicio.ts`): `crearProyeccion` (con `copiar_de`, del mismo año, guarda `copiada_de_id`), `cerrarProyeccion` (exige las reglas de `motivoRechazoCerrar`: filas sin decidir sobre el umbral de cola larga, tiendas nuevas sin decidir, desactualizada salvo `forzar`, método viejo, crecimientos cambiados o sin aprobar, bloqueos del Niño y meses que no suman; **archiva la cerrada anterior del año** sin transacción, con compensación), `archivarProyeccion`, `eliminarProyeccion` (solo en trabajo sin decisiones ni aprobaciones). Tope de proyecciones en trabajo por año (`motivoRechazoTopeEnTrabajo`).
- **Lo que lee Compras:** `buscarCerrada(anio)` → `leerCerradaDeAnio` (la de `anio`; si no hay, la de `anio − 1`). La usan `leerCerradaParaFlujo` (Flujo y Huecos, `src/lib/flujo/servicio.ts:316`), `leerProyeccionCerrada` (`GET /api/proyeccion/cerrada`, M12), `leerParticipacionesDeCerrada` (M13) y `precios-objetivo/consultas.ts` (M15). `proyeccionQueUsaCompras` (`src/lib/direccion/por-defecto.ts`) aplica la misma regla para M14 y 07i.
- **Caché del Flujo:** `flujo_huella_base()` (`0025`) trae `cerradas: { id, anio_en_curso, updated_at }` de `estado = 'cerrada'`; `huellaCalculoFlujo` = sha(base + mes de Lima + `VERSION_METODO_FLUJO = 4`). Una cerrada nunca cambia, así que su `updated_at` basta.
- **Escrituras sobre una proyección:** TypeScript por PostgREST (decisiones por fila y por tienda, aplicar curva, parámetros, `calcular` por tandas de 500 sin transacción) y tres funciones SQL con `p jsonb` que rechazan `estado <> 'en_trabajo'`: `aplicar_lote_proyeccion` (07g, LP001), `devolver_cola_larga` (07h, DC001; última versión en la `0043`) y `aplicar_decision_mesa` (07j, MD001; última versión en la `0053`).
- **Mesa (07j E2):** escribe en la proyección **en trabajo** elegida (por defecto la modificada más recientemente del año de `k'`, `proyeccionesDestino`); «El flujo y las compras cambian cuando cierres esta proyección»; Cerrar y Archivar avisan «*N* láminas aprobadas no están escritas» (decisión 213).
- **Seguimiento (07i):** compara la venta de los meses publicados después del corte de **la cerrada que usa Compras** con el plan de esa cerrada; «Ajustar» exige una proyección en trabajo (`409 sin_proyeccion_en_trabajo`).
- **Trazabilidad que existe:** las cerradas y archivadas (copias enteras), los lotes de 07g, 07h y la mesa (`proyeccion_lotes` + `proyeccion_lote_filas.anterior`, con su deshacer), la firma del registro (`decidido_por_*`, `decidido_at`, `nota`) y las aprobaciones de dirección atadas a una huella por contenido (`huella_proyeccion`, decisión 137). **No hay historial de las decisiones individuales**: un «PUT» de una fila pisa la anterior.

### 0.3 El problema

1. Javier trabaja en la copia y el Flujo lee la cerrada: **no ve sus decisiones en Compras** hasta cerrar.
2. El ciclo «copiar → trabajar → cerrar y archivar» no es su dinámica: para él la proyección es **una**, que se corrige cada mes con la venta nueva, el seguimiento y la mesa.
3. Las copias multiplican qué mirar: la Mesa, 07i, M14 y M16 eligen cada una «su» proyección con reglas distintas (en trabajo más reciente, la que usa Compras, la elegida en la barra).

---

## 1. Objetivo

Que exista **una sola proyección viva**, en proceso constante, que es la que leen el Flujo, Huecos, Compras, la Mesa, el Seguimiento, la Aprobación de dirección, M12, M13, M15 y el futuro Inicio (M16). El ciclo mensual (venta publicada → seguimiento → mesa → decisiones → Flujo) la actualiza **en el lugar**, sin copiar ni cerrar. La trazabilidad que hoy dan las cerradas y archivadas se conserva con **fotos inmutables automáticas** (una por mes publicado, más las que se guarden a mano), un **historial de cambios por fila** y **deshacer**.

---

## 2. Modelo de datos

Convenciones de `docs/PLAN.md` §3: español, `id uuid`, `activo`, `created_at`/`updated_at`, RLS activo sin políticas, privilegios solo de `service_role` (las tablas de solo inserción con `select, insert`, convención de la `0035`), funciones `security invoker` con `search_path = ''`, registro en `migraciones_aplicadas`.

### 2.1 Idea central: la viva y sus fotos son filas de `proyecciones`

Una **foto** es una proyección completa con `estado = 'foto'`, copiada de la viva en una sola sentencia e inmutable desde que nace. **Por qué filas de `proyecciones` y no tablas nuevas:** todos los lectores que ya existen reciben un `proyeccion_id` (`leerFilasConAnios`, `huella_proyeccion`, `tablero_proyeccion` de M14, `venta_seguimiento` de 07i, la vista Mensual y la Matriz). Una foto se lee igual que la cerrada de hoy, sin un lector nuevo; las FK `restrict` de `aprobaciones_direccion` y `revisiones_seguimiento` siguen valiendo, y la cerrada del 7-nov se vuelve foto con un `update` de su estado, sin copiar nada.

*Descartado:* tablas `proyeccion_fotos*` paralelas (duplicaría cada lector y cada función); reconstruir el estado pasado desde el historial (frágil y caro para comparar mes contra mes); extender la viva con columnas «valor publicado» por registro (dos capas por fila en todo M7; ver §5.4, opción C).

### 2.2 `proyecciones` (cambios)

| Columna / objeto | Tipo | Nulo | Regla y porqué |
|---|---|---|---|
| `estado` (check) | `text` | no | Pasa a `check in ('en_trabajo','cerrada','archivada','viva','foto')`. Se amplía con `alter table … drop constraint if exists proyecciones_estado_check, add constraint proyecciones_estado_check check (…)` en una sola sentencia, con poscondición, como la decisión 278 (excepción a «sin `DROP`», que esta ficha pide extender a este `check`, propuesta 328). `cerrada` y `archivada` quedan para lo histórico; ninguna escritura nueva las produce. `en_trabajo` queda **solo** para la proyección del año nuevo mientras se prepara (§5.6). |
| `proyecciones_viva_uniq` | índice único parcial `on ((true)) where estado = 'viva'` | — | **A lo sumo una viva en todo el sistema** (no por año): «solo hay un flujo». |
| `proyecciones_en_trabajo_uniq` | índice único parcial `on ((true)) where estado = 'en_trabajo'` | — | A lo sumo una en preparación. Se crea **en `07K2`**, después de convertir las que haya (la `07K1` no puede crearlo mientras existan dos en trabajo). |
| `foto_motivo` | `text` `check in ('mensual','manual','aprobacion','cierre_anio','inicio_viva','cerrada_anterior')` | sí | `check ((estado = 'foto') = (foto_motivo is not null))`. Ver §2.3. |
| `foto_periodo` | `date` `check (foto_periodo is null or extract(day from foto_periodo) = 1)` | sí | El `k'` al que la foto sirve de referencia. Obligatorio con `mensual` y `cerrada_anterior` (`check`). |
| `proyecciones_foto_referencia_uniq` | índice único parcial `on (foto_periodo) where foto_motivo in ('mensual','cerrada_anterior')` | — | **Una sola foto de referencia por mes publicado**: la foto mensual es idempotente y la cerrada migrada ocupa el lugar de nov-26 (§2.8). |
| `foto_de_id` | `uuid` → `proyecciones(id)` `on delete restrict` | sí | De qué viva se tomó. Nula en `cerrada_anterior`. Índice. |
| `foto_tomada_at` | `timestamptz` | sí | Obligatoria con `estado = 'foto'` (`check`). |
| `foto_por_id` | `uuid` → `perfiles(id)` `on delete set null` | sí | Nula en las automáticas. Índice. |
| `foto_por_nombre` | `text` `check (char_length between 1 and 200)` | sí | «Automática» en las automáticas. |
| `revision` | `bigint not null default 0` | no | **La sube la base** (§2.6) en cada sentencia que escribe en una de las **tablas hijas** de esa proyección (`proyeccion_filas`, `proyeccion_fila_anios`, `proyeccion_tiendas` y `proyeccion_crecimientos`, la foto de lo aplicado de 06d). Es lo que entra en la huella del Flujo (§5.8). *Por qué no `updated_at` de la proyección:* hoy una decisión no lo toca. *Por qué no el último evento:* un camino de escritura que olvidara su evento dejaría el Flujo con cifras viejas; el trigger no se olvida. |
| `calculo_incompleto` | `boolean not null default false` | no | `calcular` lo pone en `true` al empezar y en `false` solo al terminar bien. Hoy un cálculo que falla a medias limpia `calculando_desde` y deja propuestas mezcladas, cosa tolerable en una copia pero no en la proyección que lee Compras: mientras esté en `true`, el Flujo lee la foto de referencia (§5.4). Dato de la API, nunca `update` en la migración (como `calculando_desde`, I7 de M7). |

Nombres: el índice único `(anio_en_curso, upper(nombre))` de la `0018` sigue y vale para las fotos. Las automáticas se nombran con fecha y hora (`Foto nov-26 · 2026-12-07 20:15`); una manual repetida da `409 nombre_repetido`. *Por qué no se toca el índice:* evita otro `drop`.

### 2.3 Motivos de foto

| Motivo | Cuándo nace | Cómo nace | Para qué sirve |
|---|---|---|---|
| `mensual` | Al publicar un mes en M5 y, si no se tomó, antes de la primera escritura en la viva con un `k'` sin foto de referencia (§5.2) | copia | «Lo que Compras leía cuando se publicó *mes*»: referencia del Seguimiento y del sello «Cambió desde la foto» del Flujo. |
| `manual` | «Guardar foto» en Proyección, con nombre | copia | «Antes de la reunión con dirección», «Antes de rehacer Infantil». Reemplaza el «copiar para probar». |
| `aprobacion` | Al registrar una decisión de dirección sobre la viva (M14) | copia | La aprobación queda sobre cifras que nunca cambian (§5.9). |
| `cierre_anio` | Al pasar a la proyección del año siguiente (§5.6) | **la viva misma** cambia de estado | La referencia de «plan anterior» (I4 de M7) del año nuevo y el registro del año. |
| `inicio_viva` | En `07K2`, una vez | copia | Punto de partida de la viva: «cómo estaba el día del cambio». |
| `cerrada_anterior` | En `07K2`, la cerrada del 7-nov | **la cerrada misma** cambia de estado | Referencia de nov-26 (lo que Compras leyó hasta el cambio). |

**Las fotos por copia no llevan `historico`** (`proyeccion_filas.historico = '{}'::jsonb`; es `not null`): pesa cientos de KB por línea, no lo leen ni la Matriz, ni la Mensual, ni el Flujo, ni M14, ni 07i, y doce copias al año lo multiplicarían. El detalle de una fila de una foto muestra solo cifras, con la nota «Las fotos no guardan el histórico de venta». Las que nacen por cambio de estado (`cierre_anio`, `cerrada_anterior`) lo conservan. Pregunta P3.

Se copian las cuatro tablas hijas (también `proyeccion_crecimientos`, que entra en `huella_proyeccion`) y todo lo demás, también `decision_lote_id` y `decision_ia_fila_id` (FK válidas: los lotes nunca se borran), para que M14 clasifique igual una foto y su viva, y `huella_proyeccion(foto) = huella_proyeccion(viva)` en el instante de la copia (regla R3).

### 2.4 `proyeccion_eventos` (tabla nueva, solo inserción)

Un acto sobre la viva (o sobre la que se prepara para el año nuevo).

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk `default gen_random_uuid()` | no | |
| `proyeccion_id` | `uuid` → `proyecciones(id)` `on delete cascade` | no | `cascade` solo para poder retirar una en preparación que falló (§5.6); la viva y las fotos nunca se eliminan. Índice `(proyeccion_id, created_at desc)`. |
| `tipo` | `text` `check in ('decision','decision_tienda','aplicar_curva','parametros','recalcular','avanzar_corte','lote_aprobacion','lote_cola_larga','lote_mesa','deshacer','foto','cambio_de_anio','migracion')` | no | |
| `lote_id` | `uuid` → `proyeccion_lotes(id)` `on delete restrict` | sí | En los `lote_*`. Índice. |
| `deshace_evento_id` | `uuid` → `proyeccion_eventos(id)` `on delete restrict` | sí | Solo con `tipo = 'deshacer'` (`check`). Único parcial: un evento se deshace una vez; deshacer el «deshacer» es rehacer. |
| `foto_id` | `uuid` → `proyecciones(id)` `on delete restrict` | sí | En `foto` y `cambio_de_anio`. Índice. |
| `resumen` | `jsonb` `check (jsonb_typeof = 'object')` y `check (pg_column_size(resumen) <= 16384)` | no | Lo calcula el servidor: registros tocados, Δ u por año y por bloque, `hasta_periodo` antes y después, lámina, filtro. |
| `nota` | `text` `check (nota is null or char_length(nota) <= 300)` | sí | |
| `perfil_id` | `uuid` → `perfiles(id)` `on delete set null` | sí | Índice. |
| `usuario_nombre` | `text` `check (char_length between 1 and 200)` | no | De la sesión; «Automática» en las fotos automáticas. |
| `rol` | `text` `check in ('admin','planner','gerente_compras','sistema')` | no | |
| `activo`, `created_at`, `updated_at` | | no | Convención. |

Inmutabilidad: trigger `tg_proyeccion_eventos_inmutable`, mismo patrón que `aprobaciones_direccion` (`0041`): rechaza todo `update` salvo poner `perfil_id` en `null`, todo `delete` salvo cuando su proyección está `en_trabajo` o ya no existe (la cascada al retirar una en preparación que falló) y todo `truncate`.

### 2.5 `proyeccion_cambios` (tabla nueva, solo inserción) y `evento_id` en los registros

Una fila por **registro cuya decisión cambió** en la viva.

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `proyeccion_id` | `uuid` → `proyecciones(id)` `on delete restrict` | no | Índice `(proyeccion_id, created_at desc)`. |
| `evento_id` | `uuid` → `proyeccion_eventos(id)` `on delete restrict` | sí | El que trae el registro en `evento_id`. Nulo solo si un camino de escritura no lo puso (la prueba estática R8 lo impide; el humo lo cuenta). Índice. |
| `objetivo` | `text` `check in ('registro','total_tienda')` | no | |
| `fila_anio_id` | `uuid` → `proyeccion_fila_anios(id)` `on delete restrict` | sí | Con `registro`. Índice. |
| `proyeccion_tienda_id` | `uuid` → `proyeccion_tiendas(id)` `on delete restrict` | sí | Con `total_tienda`. |
| `clave`, `anio`, `tienda_id` | `text`, `integer`, `uuid null` | | Copiados para leer el historial aunque la fila quede inactiva. |
| `antes`, `despues` | `jsonb` | no | `{ decidido, origen, nota, crecimiento_pct, propuesta_al_decidir, vigente, decidido_por_id, decidido_por_nombre, decision_lote_id }`. |
| `created_at` | `timestamptz default now()` | no | |

**Quién la escribe:** un trigger `after update` **por fila** en `proyeccion_fila_anios` y en `proyeccion_tiendas` que inserta solo cuando la proyección de la fila está en `viva` y cambia alguna de `decidido`, `origen`, `nota`, `crecimiento_pct`. Captura todos los caminos (TypeScript, las tres funciones SQL, el deshacer) sin tocarlos uno por uno. **Un recálculo no genera cambios** (mueve `propuesto` y `meses`, no la decisión): queda como un evento `recalcular` con su resumen, y la comparación con la foto dice qué filas se movieron.

**`evento_id`:** columna nueva `uuid null` → `proyeccion_eventos(id)` `on delete restrict`, con índice, en `proyeccion_fila_anios` y en `proyeccion_tiendas`. La escriben **solo las escrituras de decisión**: `payloadAnioDecision` y el equivalente de tienda en TypeScript, y las tres funciones SQL, que la leen de su `p jsonb` (clave nueva `evento_id`; `create or replace` sin cambiar la firma). El recálculo **no** la toca: así «deshacer» sabe si una decisión cambió después (§5.5).

*Descartado:* poner el actor en un parámetro de sesión (`set_config`) que lea el trigger: las escrituras por PostgREST no pueden fijarlo; una columna por registro sí viaja con el `update`.

### 2.6 Triggers de integridad

`tomar_foto_proyeccion` marca su transacción con `set_config('vector2.tomando_foto', '1', true)` antes de copiar; los tres triggers lo miran.

1. **Fotos inmutables.** `before insert or update or delete` por fila en las cuatro tablas hijas, y `before update or delete` en `proyecciones`: si la proyección es `foto`, rechaza con `restrict_violation`. Excepciones: los `insert` mientras `vector2.tomando_foto = '1'` (la copia que la crea) y los `update` que solo ponen en `null` una FK a `perfiles` (`perfil_id`, `cerrada_por_id`, `foto_por_id`, `decidido_por_id`), que emite el borrado de un usuario. Es la defensa en profundidad de §8, riesgo 3.
2. **Revisión.** `after insert or update or delete` **por sentencia** con tablas de transición en las cuatro tablas hijas: `update proyecciones set revision = revision + 1 where id in (proyecciones tocadas) and estado in ('viva','en_trabajo')` (nunca en una foto: chocaría con el trigger 1). Para `proyeccion_fila_anios` la proyección sale de `fila_id → proyeccion_filas.proyeccion_id`.
3. **Guardia de la foto de referencia (copia al escribir).** `before insert or update or delete` **por sentencia** en las cuatro tablas hijas: si existe una viva, no hay foto de referencia para `flujo_k_prima()` (la función de la `0050`, con la fecha de Lima) y la transacción no está tomando una foto, llama a `tomar_foto_proyeccion` con motivo `mensual` **antes** de que la sentencia cambie nada. Así ninguna escritura en la viva cae antes de su foto del mes, venga de donde venga (R5). **La guardia nunca hace fallar la escritura**: si la foto no se puede tomar (la viva se está calculando), deja pasar y el siguiente acto la toma; por eso `calcular` y «Avanzar el corte» llaman a la toma **antes** de poner `calculando_desde` (§5.3). El costo (una copia, unos segundos) cae una vez al mes y casi siempre en la publicación de M5, no en una decisión.

### 2.7 Funciones SQL

| Función | Qué hace |
|---|---|
| `tomar_foto_proyeccion(p jsonb) returns jsonb` (nueva) | `p = { proyeccion_id, motivo, periodo?, nombre?, nota?, huella_esperada?, perfil_id?, usuario_nombre, rol }`. Bloquea la viva `for no key update`; rechaza si está calculando o con `calculo_incompleto` (`FT001 calculo_en_curso`), si no es `viva` (`FT002 no_es_viva`) o si `huella_esperada` no coincide con `huella_proyeccion` (`FT003 huella_distinta`, para M14). Con `mensual` es idempotente: si ya hay foto de referencia para ese periodo, la devuelve (`repetida: true`). Copia **en una sola sentencia con CTE de modificación** (una sola instantánea): la cabecera, las filas (ids nuevos, emparejadas por `clave`), los registros por año, las tiendas y los crecimientos aplicados; inserta el evento `foto` en la viva. Devuelve `{ foto_id, repetida, filas, registros }`. |
| `pasar_viva(p jsonb) returns jsonb` (nueva) | Cambio de año (§5.6), en una transacción: la viva → `foto` con `foto_motivo = 'cierre_anio'`; la en trabajo indicada → `viva`. Comprueba que la nueva sea del año siguiente y esté calculada sin `calculo_incompleto` (`PV001` a `PV004`). Inserta el evento `cambio_de_anio` en las dos. |
| `aplicar_lote_proyeccion`, `devolver_cola_larga`, `aplicar_decision_mesa` (`create or replace`, misma firma) | Aceptan `estado in ('viva','en_trabajo')` y rechazan `foto` con el mismo código de hoy (LP001, DC001, MD001, mensaje «La proyección es una foto: es solo lectura»); escriben `evento_id` (de `p`) en cada registro que escriben. La de la mesa parte de la versión de la `0053`. |
| `flujo_huella_base()` (`create or replace`) | **Conserva** la clave `cerradas` tal cual (la lee la `0.26.0` y la usa el modo de transición, §2.8) y **añade** `proyeccion_compras: { viva: { id, anio_en_curso, revision, calculando, calculo_incompleto } \| null, foto_referencia: { id, foto_periodo } \| null }`. Para el código viejo solo cambia la huella (una recarga de caché). Ver §5.8. |
| `registrar_aprobacion_direccion` | Sin cambios: ya acepta cualquier estado salvo `archivada`; recibirá el id de la foto `aprobacion`. |

`huella_proyeccion`, `tablero_proyeccion`, `venta_seguimiento` y `mesa_*` no cambian: reciben un id.

### 2.8 Migración del estado actual

**`07K1` (esquema; aditiva e inocua para la `0.26.0`):** §2.2 a §2.7 salvo el índice `proyecciones_en_trabajo_uniq`. Inocua porque ninguna fila queda en `viva` ni en `foto`: los triggers de foto y de cambios no actúan, la guardia no encuentra viva, las funciones siguen aceptando `en_trabajo` y `flujo_huella_base` sigue trayendo `cerradas`. Se aplica antes del código, con `apply_migration` (una transacción), y se valida en local dos veces con su humo.

**Código nuevo con modo de transición:** el resolutor único `proyeccionDeCompras` (§3.1) lee la viva y, **si no hay viva**, la cerrada como hoy. Así el código puede publicarse antes del paso de los datos sin dejar el Flujo sin demanda.

**`07K2` (datos; se aplica con el código nuevo ya publicado y con el «sí» de Javier, tras el reporte de T0):**

1. **Precondiciones** (si falla alguna, `raise` y no cambia nada): exactamente una proyección `en_trabajo` y a lo sumo una `cerrada` de 2026; ninguna `viva` ni `foto`; ningún cálculo en curso.
2. La cerrada del 7-nov → `estado = 'foto'`, `foto_motivo = 'cerrada_anterior'`, `foto_periodo = '2026-11-01'` (el `k'` vigente: es lo que Compras leía cuando se publicó noviembre), `foto_tomada_at = cerrada_at`, `foto_por_nombre = cerrada_por_nombre`; nombre «Cerrada del 7-nov (hasta sep-26)». Conserva su id, sus filas, su histórico, `cerrada_at` y `cerrada_por_*`: las revisiones de 07i y las aprobaciones de dirección que la citan siguen valiendo.
3. La en trabajo «(seguimiento sep)» → `estado = 'viva'`, nombre «Proyección 2026–2027». Conserva su id, sus decisiones de hoy, sus lotes, sus escrituras de la mesa y su `hasta_periodo` (sep-26). **No se recalcula**: avanzar el corte a nov-26 lo decide Javier con el botón (§4.1).
4. Las `archivada` quedan como están (solo lectura; se listan en Fotos bajo «Archivo anterior»).
5. Foto `inicio_viva` de la viva recién nacida, con `tomar_foto_proyeccion`.
6. Evento `migracion` en la viva; índice `proyecciones_en_trabajo_uniq`.
7. **Poscondiciones** (`do $$` que falla y revierte): una `viva`, cero `en_trabajo`, cero `cerrada`; el número de filas, registros y tiendas de las dos proyecciones migradas es el mismo que antes; `huella_proyeccion` de la viva y de la ex-cerrada no cambió; la foto `inicio_viva` tiene la misma huella que la viva.
8. **No toca** `cargas_venta_stock`, `venta_stock_mensual` ni `venta_stock_vigente`, ni ninguna tabla fuera de `proyecciones`, `proyeccion_*` nuevas y la foto copiada (lo verifica una prueba estática sobre el archivo, R12).

**Efecto el mismo día:** el Flujo pasa de 946 455 u a 1 010 895 u en 2027 (+64 440 u, +6,8 %) y de las filas de la cerrada a las de la viva en 2026; huecos y sugerencias cambian en consecuencia. Por eso T0 entrega antes el comparativo por género × mundo y la salud de la viva (§9), y Javier autoriza el paso (P6).

### 2.9 Diagrama

```
M5 publica k' ──► tomar_foto_proyeccion(mensual, k')          (y, como red, la guardia por sentencia antes de cualquier escritura)
                        │
                        ▼
   ┌──────────── proyecciones (estado = 'viva', una sola) ◄──── decisiones (Por línea, Tiendas, 07g, cola larga, mesa 07j)
   │   revision ↑ por trigger         │  evento_id en cada registro decidido
   │                                  ├──► proyeccion_eventos (solo inserción: quién, qué, Δ)
   │                                  └──► proyeccion_cambios (trigger: antes → después por registro)
   │
   ├──► Flujo / Huecos / Compras / M12 / M13 / M15 / M16  (proyeccionDeCompras: la viva; con cálculo en curso o incompleto, la foto de referencia)
   ├──► Mesa (destino único), Seguimiento («Plan vivo»), M14 (por defecto)
   │
   └── fotos (estado = 'foto', inmutables): mensual · manual · aprobacion · inicio_viva · cerrada_anterior · cierre_anio
            └──► Seguimiento (referencia del mes), sello «Cambió desde la foto», M14 (aprobaciones), Fotos → Comparar

Cambio de año:  en_trabajo 2027–2028 (calculada, hereda las decisiones de 2027) ──pasar_viva──► viva ;  viva 2026–2027 ──► foto cierre_anio
```

---

## 3. Contratos de API

Convenciones de M7: `ok` / `error` / `leerCuerpo` / `idDeRuta` de `src/lib/api/respuestas.ts`, `errorConCodigo` para los `409` con código, `traducirErrorDb`. Toda mutación es `POST`/`PUT`/`PATCH`/`DELETE`, nunca un `GET` con efectos. Guards de `src/lib/auth`: `requirePlanner` admite `admin`, `planner` y `gerente_compras` (decisión 275); `requireAdmin`, solo `admin`; `requireUser`, los cuatro roles. Errores comunes: `401`, `403`, `400` (zod), `404`, `409` (regla), `500`.

### 3.1 Servicio compartido (no es ruta)

`src/lib/proyeccion/viva.ts` (nuevo; solo servidor; lo nombran los servicios, nunca las rutas de otros módulos):

```ts
export type FuenteCompras = "viva" | "foto_referencia" | "cerrada_transicion";
export type ProyeccionDeCompras = {
  proyeccion: ProyeccionDb;          // la que se lee
  fuente: FuenteCompras;
  motivo_foto: "calculando" | "calculo_incompleto" | "interruptor_admin" | null;
  viva: ProyeccionDb | null;         // siempre la viva, aunque se lea la foto
  foto_referencia: ProyeccionDb | null; // la de k' (o la más reciente con periodo ≤ k')
  cubre: "en_curso" | "siguiente";   // misma regla 33 de M8 (planHorizonte)
};
export function proyeccionDeCompras(d: Db, anio: number): Promise<Salida<ProyeccionDeCompras>>;  // 404 sin_proyeccion
export function asegurarFotoReferencia(d: Db, actor: ActorFoto | null): Promise<Salida<{ foto_id: string | null; tomada: boolean }>>;
export function estadoDe(p: Pick<ProyeccionDb, "estado">): "viva" | "en_trabajo" | "foto" | "cerrada" | "archivada";  // total, sin ternarios
export function esEditable(p: Pick<ProyeccionDb, "estado">): boolean;  // viva | en_trabajo
```

- **Regla de lectura:** la viva; si está calculando (`calculando_desde` vivo) o con `calculo_incompleto`, o si el admin puso el interruptor «Compras lee la foto del mes» (§3.6), la foto de referencia de `k'`; sin viva (antes de `07K2`), la cerrada con la regla de hoy (`cerrada_transicion`). Reemplaza a `buscarCerrada` en `leerCerradaParaFlujo`, `leerProyeccionCerrada`, `leerParticipacionesDeCerrada` y `precios-objetivo/consultas.ts`, y a `proyeccionQueUsaCompras` en M14 y 07i. **Un solo resolutor** para que ningún módulo vuelva a elegir «su» proyección.
- **`cubre`:** la viva cubre `anio` si `anio_en_curso = anio` (`en_curso`) o `anio_en_curso = anio − 1` (`siguiente`, horizonte corto), igual que la regla 33 de M8.
- **Foto de referencia de `k'`:** la de `foto_periodo = k'` (`mensual` o `cerrada_anterior`). Si no existe todavía (nadie publicó ni escribió desde que `k'` cambió), la viva **es** la foto de ese mes, porque nada la cambió desde entonces: los lectores la usan marcada como «sin cambios desde que se publicó *k'*» y la primera escritura la congela (§5.2).

### 3.2 Proyección (M7)

| Ruta | Método | Guard | Cuerpo (zod) | Respuesta `{ data }` y errores |
|---|---|---|---|---|
| `/api/proyeccion` | GET | `requirePlanner` | — | Lo de hoy más `viva: ProyeccionVivaApi \| null`, `en_preparacion: ProyeccionApi \| null`, `cambio_de_anio: { disponible: boolean, anio_nuevo: number \| null, motivo: string \| null }`. `proyecciones` queda (lo usan Fotos y los enlaces viejos) |
| `/api/proyeccion/viva` | GET | `requirePlanner` | — | `ProyeccionVivaApi` (abajo); `404 sin_viva` |
| `/api/proyeccion/proyecciones/[id]/avanzar-corte` | POST | `requirePlanner` | `avanzarSchema = { hasta_periodo?: mes }` (por defecto `k'`) | `201 ProyeccionApi` recalculada. Toma antes la foto de referencia si falta, luego `PATCH hasta_periodo` + `calcular` con el evento `avanzar_corte` (`resumen`: corte antes y después, Δ u por año y bloque, registros cuyo vigente cambió, filas que quedaron bajo lo vendido). `409 no_es_viva`, `409 ya_al_dia`, `409 calculo_en_curso`, `409 hasta_periodo_sin_cargar`, `409 prerrequisitos` (los de `calcular` hoy), `409 datos_cambiaron` |
| `…/[id]/calcular` | POST | `requirePlanner` | `{}` | Como hoy; en la viva, además: toma la foto si falta, `calculo_incompleto`, evento `recalcular` |
| `…/[id]` | PATCH / DELETE | `requirePlanner` | `editarSchema` | PATCH como hoy (evento `parametros`). **DELETE de la viva o de una foto: `409 no_se_elimina`** («La proyección viva y las fotos no se eliminan») |
| `…/[id]/filas/[filaId]/anios/[anio]`, `…/tiendas/[tiendaId]/anios/[anio]`, `…/aplicar-curva`, `…/aprobacion/*`, `…/aprobacion/devolver-cola-larga` | PUT / POST | `requirePlanner` | como hoy | Como hoy, sobre la viva; cada una inserta su evento (`decision`, `decision_tienda`, `aplicar_curva`, `lote_aprobacion`, `lote_cola_larga`) y pasa `evento_id`. Sobre una foto: `409 es_foto` («Es una foto: solo lectura. Trabaja en la proyección viva.») |
| `…/[id]/cerrar`, `…/[id]/archivar` | POST | `requirePlanner` | — | **Retiradas: `410 retirada`** («Ya no se cierra ni se archiva: la proyección viva es la que usa Compras. Guarda una foto si quieres conservar este momento.») |
| `/api/proyeccion/proyecciones` | POST | `requirePlanner` | `crearSchema` | **`409 una_sola_viva`** si hay viva («Ya existe la proyección viva; para el año nuevo usa “Abrir *año*”»). Sin viva (instalación nueva) crea la primera directamente como `viva`. `copiar_de` deja de ofrecerse |
| `/api/proyeccion/fotos` | GET | `requirePlanner` | `?anio&motivo&cursor` | `{ fotos: FotoApi[], archivadas: ProyeccionApi[], siguiente: string \| null }`; `FotoApi = { id, nombre, motivo, foto_periodo, foto_tomada_at, foto_por_nombre, hasta_periodo, anio_en_curso, totales: { anio, total }[], es_referencia_de_k_prima: boolean }` |
| `/api/proyeccion/fotos` | POST | `requirePlanner` | `fotoSchema = { nombre: string 1-60 (trim), nota?: ≤ 300 }` | `201 FotoApi` (motivo `manual`); `409 sin_viva`, `409 calculo_en_curso`, `409 nombre_repetido` |
| `/api/proyeccion/fotos/comparar` | GET | `requirePlanner` | `?a=<foto\|viva>&b=<foto\|viva>&anio&nivel=total\|genero\|genero_mundo\|gml\|fila&genero_id&mundo_id&gml_id&solo_cambios=1` (por defecto `a` = foto de referencia, `b` = viva) | `{ a: Encabezado, b: Encabezado, anio, nivel, filas: { clave_nivel, nombre, total_a, total_b, delta_u, delta_pct, meses_a?: number[12], meses_b?: number[12] }[], totales }`. Suma lo guardado (los `meses` y el vigente), nunca recalcula. `meses_*` solo con `nivel = fila` o con un nodo elegido. El Excel se arma en el navegador (patrón de M11) |
| `…/[id]/eventos` | GET | `requirePlanner` | `?tipo&desde&cursor` (cursor `(created_at, id)` descendente) | `{ eventos: EventoApi[], siguiente }`; `EventoApi = { id, tipo, created_at, usuario_nombre, rol, resumen, nota, lote_id, deshace_evento_id, deshecho_por_id \| null, deshacible: boolean, motivo_no_deshacible: string \| null }` |
| `…/[id]/filas/[filaId]/historial` | GET | `requirePlanner` | — | `{ cambios: CambioApi[] (por año, del más nuevo al más viejo), en_fotos: { foto_id, nombre, foto_periodo, por_anio: { anio, vigente, decidido, origen }[] }[] (las 6 fotos de referencia más recientes y las manuales del año) }` |
| `/api/proyeccion/eventos/[eventoId]/deshacer` | POST | `requirePlanner` | `deshacerSchema = { simular: boolean, nota?: ≤ 300 }` | `{ restaurables: n, cambiados_despues: { clave, anio, por, cuando }[], resumen }` al simular; `201 EventoApi` (tipo `deshacer`) al escribir. `409 no_deshacible` (tipos `recalcular`, `avanzar_corte`, `parametros`, `foto`, `cambio_de_anio`, `migracion`), `409 usar_deshacer_del_lote` (con el enlace al deshacer de 07g, de la cola larga o de la mesa), `409 ya_deshecho`, `409 nada_que_deshacer` (todo cambió después), `409 calculo_en_curso`, `409 es_foto` |
| `/api/proyeccion/cambio-de-anio` | POST | `requirePlanner` | `cambioAnioSchema = { simular: boolean, confirmacion?: literal(true) }` | Al simular: `{ anio_nuevo, k, decisiones_que_se_heredan: n, filas_bajo_vendido: n, prerrequisitos: Motivo[] }`. Al confirmar: `201 ProyeccionVivaApi` de la nueva viva (§5.6). `409 anio_no_disponible` (`k'` sigue en el año de la viva), `409 en_preparacion` (otra en curso: con su estado y «Reintentar»), `409 prerrequisitos`, `409 calculo_en_curso`, `409 datos_cambiaron` |
| `/api/proyeccion/cerrada` | GET | `requirePlanner` | `?anio` | **Se conserva el nombre y el contrato** (M12 lo usa); lee `proyeccionDeCompras` y suma `fuente: FuenteCompras` a la respuesta. `404 sin_proyeccion` (antes `sin_cerrada`; el código viejo se acepta como alias en el cliente) |

```ts
export type SaludCodigo =
  | "filas_sin_decidir" | "revision_cola_larga" | "tiendas_sin_decidir"      // lo que hoy bloquea Cerrar (motivoRechazoCerrar)
  | "desactualizada" | "metodo_viejo" | "crecimientos_cambiados" | "crecimientos_sin_aprobar"
  | "bloqueos_nino" | "meses_descuadrados"
  | "filas_bajo_vendido" | "corte_atrasado" | "calculo_incompleto"            // nuevos
  | "laminas_sin_escribir" | "alertas_seguimiento" | "direccion";            // de otros módulos
export type SaludApi = { codigo: SaludCodigo; gravedad: "critico" | "aviso"; texto: string; cuantas: number | null; enlace: string | null };
export type ProyeccionVivaApi = ProyeccionApi & {
  revision: number;
  salud: SaludApi[];
  foto_referencia: { id: string; nombre: string; foto_periodo: string; es_la_viva: boolean } | null;
  cambios_desde_foto: { anio: number; delta_u: number; registros: number }[];
  ultimo_evento: { tipo: string; usuario_nombre: string; created_at: string } | null;
  k_prima: string | null;           // para «Avanzar el corte a …»
  lee_compras: "viva" | "foto_referencia";
};
```

**Salud:** las reglas de `motivoRechazoCerrar` se evalúan con los mismos argumentos que arma hoy `cerrarProyeccion` (decisión 141: nunca una copia de las reglas), pero el resultado **no bloquea**: se devuelve como lista. Gravedad `critico`: `meses_descuadrados`, `calculo_incompleto`, `metodo_viejo`, `bloqueos_nino`, `crecimientos_sin_aprobar`. El resto, `aviso`. La salud se calcula con el contexto de cálculo de M7 (es cara: se pide en `GET /api/proyeccion/viva` y se cachea por `revision` + huella de cargas + crecimientos vigentes, como hoy `/api/direccion/bloqueos`, que pasa a llamar al mismo servicio).

### 3.3 Flujo, Huecos y Compras (M8)

| Ruta | Cambio |
|---|---|
| `GET /api/flujo`, `GET /api/flujo/huecos`, `GET /api/flujo/fila` (`requireUser`, como hoy) | La respuesta gana `proyeccion: { id, nombre, fuente: FuenteCompras, motivo_foto, revision, actualizada_at, hasta_periodo, foto_referencia: { id, nombre, foto_periodo } \| null, cambio_vs_foto_u: { anio, delta_u }[], salud_critica: number, laminas_sin_escribir: number }` y, en cada fila, `cambio_vs_foto_u: number` (Δ de la demanda del horizonte frente a la foto de referencia) y `sin_decidir: boolean` (su registro vigente es una propuesta de una fila que hoy bloquearía el cierre). Para el comprador, `salud_critica` y `laminas_sin_escribir` van como números sin texto ni enlace (decisión 113: no ve la proyección por dentro) |
| `PUT /api/flujo/parametros` | Gana `lee_proyeccion: "viva" \| "foto_referencia"` (por defecto `viva`). **Solo el admin lo cambia** (`403 solo_admin` si otro rol manda un valor distinto del guardado). Pregunta P1 |

`404 sin_cerrada` del Flujo pasa a `404 sin_proyeccion` («No hay proyección viva que cubra *año*»). La sugerencia de compra, el IMI y la conciliación no cambian de fórmula.

### 3.4 Mesa (07j)

| Ruta | Cambio |
|---|---|
| `POST /api/mesa/escritura/simular`, `POST /api/mesa/escritura`, `…/adoptar` | El destino es **la viva** (si es del año de la mesa). `proyeccion` en el cuerpo pasa a opcional; si llega, debe ser la viva: si no, `409 proyeccion_no_editable` («Es una foto o una proyección vieja: la mesa escribe en la viva»). Sin viva del año: `409 sin_viva_del_anio` («Abre *año*–*año+1* en Proyección para escribir»). TypeScript inserta el evento `lote_mesa` y pasa `evento_id` a `aplicar_decision_mesa` |
| `GET /api/mesa/pendientes` | Por defecto, la viva |
| `POST /api/mesa/lotes/[loteId]/deshacer` | Como hoy; inserta el evento `deshacer` con `lote_id` |

### 3.5 Seguimiento (07i)

| Ruta | Cambio |
|---|---|
| `GET /api/seguimiento` (`requirePlanner`) | `referencia` por defecto = la foto de referencia de `k'` (o la viva, si es la viva sin cambios). Cada nodo gana `plan_vivo: number \| null` (Σ meses de la ventana en la viva; `null` en los meses que la viva ya tiene como reales) y `delta_vivo_u` |
| `GET /api/seguimiento/opciones` | Elegibles: las fotos de referencia (`mensual`, `cerrada_anterior`), `cierre_anio` y `aprobacion` del año, y las cerradas o archivadas que se cerraron (como hoy) |
| `POST /api/seguimiento/revisiones` | Antes de insertar llama a `asegurarFotoReferencia`, para que la revisión quede atada a una foto y no a la viva. «Ajustar» siempre tiene destino: la viva. `409 sin_proyeccion_en_trabajo` se retira (queda `409 sin_viva` para una instalación sin viva) |

### 3.6 Aprobación de dirección (M14)

| Ruta | Cambio |
|---|---|
| `GET /api/direccion/*` | Por defecto, la viva (`proyeccionDeCompras`). «Comparar con» sigue siendo la última aprobada (decisión 142), que desde ahora siempre es una foto |
| `POST /api/direccion/aprobaciones` (`requireAdmin`) | Si `proyeccion_id` es la viva: `tomar_foto_proyeccion({ motivo: 'aprobacion', huella_esperada })` y después `registrar_aprobacion_direccion` sobre la foto. `409 huella_distinta` si la viva cambió desde que el admin la vio (no se crea foto). Si falla el registro con la foto ya creada, la foto queda listada como «Aprobación (sin registrar)», inofensiva |
| `GET /api/direccion/bloqueos` | Llama al servicio de salud (§3.2); vale para la viva |

---

## 4. Pantallas

### 4.1 Planificación → «Proyección de unidades» (`/planificacion/proyeccion`)

**Una sola pantalla, sin selector de versión.** Abre siempre la viva. `?foto=<id>` abre una foto en solo lectura (lo usan Fotos, el Seguimiento y M14).

**Cabecera** (admin, planner y gerente):

| Elemento | Qué dice / hace |
|---|---|
| Título | «Proyección 2026–2027 · viva · datos hasta sep-26» y, debajo, «Compras, Huecos y la Mesa leen esta proyección.» (o, con el interruptor, «Compras lee la foto de nov-26 por decisión del admin») |
| Botón principal | **«Actualizar con la venta hasta nov-26»** si `k'` > `hasta_periodo` (`POST …/avanzar-corte`). Modal: qué pasa («los meses oct–nov pasan a reales; las filas sin decidir recalculan su propuesta; lo decidido no cambia; se guarda antes la foto de nov-26 si falta»), barra de progreso y, al terminar, el resumen del evento (Δ por año, filas que quedaron bajo lo vendido con enlace). Si está al día, el botón no aparece |
| Cambios | «Desde la foto de nov-26: 2026 +1 230 u · 2027 +64 440 u · 3 812 registros» con **Ver cambios** (abre Fotos → Comparar con la viva, filtrado a «solo cambios») |
| Salud | Chips por código, rojo los críticos y ámbar los avisos, cada uno con su enlace (filas sin decidir → Por línea filtrada; láminas sin escribir → Mesa; alertas → Seguimiento; dirección → M14). Reemplaza el modal de Cerrar como lugar donde se ven los pendientes |
| Último cambio | «Último cambio: Javier · decisión · hoy 20:12» con **Historial** |
| Acciones | **Guardar foto** (nombre y nota), **Fotos**, **Recalcular** (como hoy, si está desactualizada) |
| Año nuevo | Con `cambio_de_anio.disponible`: barra «Ya se publicó enero de 2027: abre la proyección 2027–2028» con **Abrir 2027–2028** (§4.5) |

**Se retiran:** «Nueva proyección», «Copiar», el selector de proyecciones, «Cerrar», «Archivar» y «Eliminar» (sus modales `cerrar-modal.tsx`, `archivar-modal.tsx` y `formulario-proyeccion.tsx` salen del flujo normal; `formulario-proyeccion.tsx` queda solo para una instalación sin viva).

**Pestañas** (Por línea, Matriz, Mensual, Tiendas nuevas y cierres, Crecimientos, Aprobación, Factores): como hoy, sobre la viva. En **Por línea**, cada registro suma:
- el chip **«Cambió desde nov-26»** con el valor de la foto al pasar el cursor («antes 4 300, hoy 4 650; Javier, hoy»);
- en el detalle de la fila, la sección **Historial**: tabla de cambios (fecha, quién, antes → después, origen o lote, nota) y la fila «En las fotos» (vigente de cada año en las últimas seis fotos de referencia); **Deshacer** en el último cambio si es deshacible, con su vista previa.

**Con una foto abierta** (`?foto=`): banda gris «Foto de nov-26 (mensual) · tomada el … · solo lectura» con **Volver a la viva** y **Comparar con la viva**; sin acciones de decisión (los controles no se montan; la API igual responde `409 es_foto`).

**Comprador:** sin acceso, como hoy (decisión 113).

### 4.2 Fotos (`/planificacion/proyeccion/fotos`, enlazada desde la cabecera; mismo rol que Proyección)

| Columna | |
|---|---|
| Nombre | |
| Motivo | Mensual · Manual · Aprobación de dirección · Cierre de año · Inicio de la viva · Cerrada (antes de la viva) |
| Mes de referencia | `foto_periodo` (las mensuales) |
| Datos hasta | `hasta_periodo` |
| Tomada | cuándo y por quién («Automática») |
| Total 2026, Total 2027 | |
| Δ vs viva | por año |

Acciones: **Abrir** (solo lectura), **Comparar con la viva** y **Comparar dos fotos** (casillas, dos a la vez). Filtros por año y motivo. Debajo, plegado, «Archivo anterior» con las archivadas de antes de la viva.

**Comparar:** selector de nivel (Total → Género → Género × mundo → GML → Fila), clic en una fila para bajar un nivel, casilla «Solo lo que cambió», año, columnas A, B, Δ u y Δ %; con un nodo elegido, la serie de doce meses de A y B. **Descargar Excel** (en el navegador).

### 4.3 Historial (panel lateral desde la cabecera)

Lista de eventos, del más nuevo al más viejo, con filtro por tipo y fecha: «hoy 20:12 · Javier · decisión · DENIM HO × RECONOCIDO 2027: 4 300 → 4 650», «3-dic · Javier · Mesa: 12 láminas, 1 840 registros (lote)», «3-dic · Automática · Foto de nov-26», «2-dic · Javier · Avanzar el corte a oct-26: 2026 −2 100 u». Cada evento deshacible lleva **Deshacer** → vista previa («se restauran *n* registros; *m* cambiaron después y no se tocan: lista») → confirmar. Los lotes llevan **Ir a su deshacer**. Los no deshacibles explican por qué («Recalcular no se deshace: los meses reales son hechos. Compara con la foto anterior.»).

### 4.4 Flujo mensual, Huecos y Compras (los tres roles con acceso a Compras)

- **Línea de origen** en la cabecera, siempre: «Proyección viva 2026–2027 · datos hasta sep-26 · actualizada hoy 20:12 · 2027 +64 440 u desde la foto de nov-26». Admin, planner y gerente la ven con enlace a Proyección; el comprador, sin enlace.
- **Con la foto en uso** (cálculo en curso o incompleto, o interruptor): banda ámbar «La proyección se está recalculando: ves la foto de nov-26» / «Compras lee la foto de nov-26 (decisión del admin)».
- **Salud crítica** (admin, planner y gerente): banda roja «La proyección tiene 2 pendientes críticos: meses que no suman en 14 filas; crecimientos de 2027 sin aprobar en MUJER · URBANO» con enlace. El comprador ve «Planificación tiene pendientes en la proyección».
- **Láminas sin escribir** (admin, planner y gerente): «3 láminas aprobadas en la Mesa todavía no están en la proyección: Compras no las ve» con enlace a la Mesa. Reemplaza el aviso de Cerrar y Archivar (decisión 213).
- **Por fila:** insignia «Cambió» con el Δ u del horizonte frente a la foto (tooltip «antes 1 200, hoy 1 380 en dic-26 a dic-27») e insignia «Sin decidir» en las filas que hoy bloquearían el cierre. Filtro nuevo «Solo lo que cambió desde la foto».
- El aviso de dirección (decisión 138) compara la viva con la última foto aprobada («difiere de lo aprobado el 3-dic en +2,1 %»).

### 4.5 «Abrir 2027–2028» (modal desde Proyección)

1. Vista previa (`simular`): «Se calculará 2027–2028 con la venta hasta ene-27. Se heredan 1 512 decisiones de 2027 de la viva actual; 3 quedan bajo lo vendido en enero (se avisan). La viva 2026–2027 pasa a foto “Cierre 2026–2027”. Mientras se calcula, Compras sigue leyendo la viva actual.» y los prerrequisitos que falten.
2. Casilla «Entiendo que Compras pasará a leer 2027–2028» y **Abrir**.
3. Progreso. Si el cálculo falla: «No se pudo abrir 2027–2028: *motivo*. Compras sigue con 2026–2027.» con **Reintentar**.

### 4.6 Mesa de decisión (07j)

- La barra pierde el selector de proyección destino: «Escribe en: Proyección 2026–2027 (viva)».
- Tras escribir: «Listo: el Flujo y las compras ya leen estas cifras.» (antes «…cambian cuando cierres…»).
- La regla de «adoptables» de una copia (§5.8 de 07j) solo vuelve a aparecer tras el cambio de año.

### 4.7 Seguimiento mensual (07i)

- «Comparar contra: Foto de nov-26 (lo que Compras leía al publicarse noviembre)» como valor por defecto, con el selector de fotos elegibles.
- Columna nueva **Plan vivo** (y Δ vivo) junto a «Plan»: muestra si los ajustes ya hechos en la viva cierran el desvío.
- «Ajustar» siempre habilitado: abre la línea en la viva.

### 4.8 Aprobación de dirección (M14) e Inicio

- M14 abre la viva; al aprobar, el modal dice «Se guarda una foto de estas cifras y la decisión queda sobre ella».
- Inicio: la línea de salud de la viva (críticos y avisos, con enlace) para admin, planner y gerente; la barra de año nuevo cuando corresponda; «Mesa de decisión: *n* pendientes» sigue igual. M16 (ficha 16) lee la misma viva.

---

## 5. Reglas de negocio

### 5.1 El ciclo mensual, en el lugar

| Paso | Quién | Qué pasa en la viva |
|---|---|---|
| 1. Se publica el mes `m` en M5 | planner | Al terminar la publicación, M5 llama a `asegurarFotoReferencia` (si falla, la publicación no se revierte; la guardia la toma después). Queda la foto mensual de `m`: «lo que Compras leía al publicarse *m*». La viva no cambia. |
| 2. Seguimiento (07i) | planner, admin, gerente | Compara la venta de los meses después del corte de esa foto con su plan (como hoy con la cerrada) y muestra el plan vivo al lado. Confirmar o ajustar. |
| 3. «Actualizar con la venta hasta *m*» | planner, admin, gerente | Avanza el corte y recalcula: meses reales, propuestas de lo no decidido, B2; lo decidido no cambia (las filas que quedan bajo lo vendido se avisan en salud). Evento `avanzar_corte`. Opcional y en cualquier momento: no hay que hacerlo antes de la mesa. |
| 4. Mesa (07j) | planner, admin, gerente | Recalcular Claudio, aprobar láminas, «Escribir en Vector2» → la viva. Evento `lote_mesa`. |
| 5. Decisiones a mano | planner, admin, gerente | Por línea, Tiendas, Aprobación en bloque, cola larga. Un evento por acto. |
| 6. Flujo | todos | Lee la viva en cuanto cambia su `revision` (la huella), con el sello «Cambió desde la foto de *m*». |

No hay paso «cerrar». Las fotos manuales y las aprobaciones de dirección se pueden hacer en cualquier momento.

### 5.2 Fotos

- **R1.** Hay a lo sumo una `viva` y a lo sumo una `en_trabajo` (índices únicos).
- **R2.** Una foto no cambia nunca: ningún `insert`, `update` ni `delete` sobre ella o sus filas pasa, salvo la copia que la crea y el `set null` de una FK a `perfiles` (trigger; prueba de humo con cada tabla y cada operación).
- **R3.** Una foto por copia es idéntica a la viva en el instante de la copia: mismas claves, mismos `decidido`, `propuesto`, `origen`, `meses`, `origen_meses`, tiendas, crecimientos aplicados y parámetros, y `huella_proyeccion(foto) = huella_proyeccion(viva)`. Solo difiere `historico` (vacío).
- **R4.** Hay a lo sumo una foto de referencia por mes (`mensual` o `cerrada_anterior`); pedir la mensual de un mes que ya la tiene devuelve la existente (`repetida`).
- **R5.** **Copia al escribir:** tras cambiar `k'`, la primera sentencia que escribe en la viva encuentra su foto de referencia ya tomada (la publicación de M5 o la guardia). Consecuencia que se prueba: para todo `k'`, la foto de referencia de `k'` es el estado de la viva en el instante en que `k'` pasó a ser el último mes publicado.
- **R6.** Si la foto de referencia de `k'` no existe, la viva no cambió desde que `k'` es el último publicado (por R5) y los lectores pueden usarla como tal, marcada `es_la_viva`.
- **R7.** Las fotos no se eliminan (`409 no_se_elimina`) y una foto manual nace con nombre único por año.

### 5.3 La viva

- **R8.** Toda escritura de una decisión en la viva lleva `evento_id` de un evento de su tipo, y cada registro cuya decisión cambió deja exactamente una fila en `proyeccion_cambios` con su antes y su después. Prueba estática: todo handler de mutación bajo `src/app/api/proyeccion/` y `src/app/api/mesa/escritura*` pasa por el servicio que inserta el evento; todo `payloadAnioDecision` recibe `eventoId`. Humo: una escritura por cada camino (PUT de fila, PUT de tienda, aplicar curva, lote 07g, cola larga, mesa, deshacer) deja `evento_id` no nulo en sus cambios.
- **R9.** Un recálculo o un avance del corte no cambia ninguna decisión (`decidido`, `origen`, `nota`, `crecimiento_pct`, `evento_id`), no genera filas en `proyeccion_cambios` y deja un evento con el Δ por año.
- **R10.** `revision` sube en cada sentencia que escribe en las cuatro tablas hijas de la viva o de la en preparación y nunca en una foto.
- **R11.** `calcular` y `avanzar-corte` toman la foto de referencia si falta **antes** de poner `calculando_desde`; ponen `calculo_incompleto = true` al empezar y `false` solo si terminan bien.
- **R12.** Todo registro activo de la viva cumple `Σ meses = vigente` (regla 49 de M7) después de cualquier operación, también del deshacer; lo que no cumpla aparece como salud crítica `meses_descuadrados`.
- **R13.** `estadoDe` es total: ningún código trata un estado desconocido o `foto` como editable. Prueba estática: no queda ningún ternario `estado === "cerrada" ? … : "en_trabajo"` en `src/` (hoy hay cinco, en `src/lib/proyeccion/servicio.ts` y `src/lib/direccion/cierre.ts`); `esEditable` solo devuelve `true` con `viva` y `en_trabajo`.

### 5.4 Qué lee Compras: la tensión «no comprar contra cifras a medio decidir»

El diseño actual (cerrar y archivar) existe para que Compras nunca lea una proyección a mitad de trabajo. Opciones evaluadas:

| Opción | Qué lee el Flujo | A favor | En contra |
|---|---|---|---|
| **A · La viva, con sellos (default)** | La viva tal cual (decidido, o propuesta donde no hay decisión), con «Cambió desde la foto», «Sin decidir» y la salud visibles | Es lo que Javier pidió: decide y Compras lo ve. Sin pasos extra. Un solo lugar | Compras puede ver un estado intermedio (una lámina escrita y la siguiente no) |
| B · La última foto; la viva se «publica» con un botón | La foto más reciente marcada «publicada» | Compras nunca ve trabajo a medias | Es «cerrar» con otro nombre: Javier vuelve a no ver sus decisiones hasta acordarse de publicar |
| C · Decidido frente a propuesto, por registro | Un valor «publicado» por registro, separado del de trabajo | Granular | Dos capas en todo M7, la Mesa, 07g y M14; mucho código y dos verdades por fila |
| D · La viva, salvo filas sin decidir, que leen la foto | Mezcla por fila | Protege de propuestas automáticas | Una fila mezcla dos estados; difícil de explicar y de cuadrar con la Mensual |

**Default: A**, con tres protecciones que cubren los estados intermedios que sí son peligrosos:
- **R14.** Mientras la viva se calcula (`calculando_desde` vivo) o con `calculo_incompleto`, el Flujo lee la foto de referencia y lo dice. (El recálculo escribe por tandas sin transacción: a mitad, las propuestas mezclan dos estados de la venta.)
- **R15.** El admin puede poner «Compras lee la foto del mes» (`flujo_parametros.lee_proyeccion`) durante una semana de rehacer cifras; el Flujo lo dice en su cabecera y Proyección también. Es reversible en un clic. Pregunta P1.
- **R16.** Las escrituras de la mesa son atómicas por GML (los dos años juntos, decisión 189); una escritura de varias tandas a medias se ve como «escrita a medias» en la mesa y en la cabecera del Flujo, como hoy.

Lo que hoy bloquea el cierre **pasa a salud** (§3.2): no frena a Compras, pero se ve en rojo o ámbar en Proyección, Flujo e Inicio, y cada foto guarda en su `resumen` la salud del momento.

### 5.5 Historial y deshacer

- **R17.** Deshacer un evento restaura el `antes` de cada registro de sus cambios **que siga con `evento_id` = ese evento**; los que cambiaron después se listan como `cambiados_despues` y no se tocan (la misma regla que los lotes, `cambiada_despues`). El deshacer recalcula los `meses` con `aplicarDecision` y, si toca un registro de `Y` en `mismas`, la propuesta de `Y+1` (B2), como una decisión normal.
- **R18.** El deshacer es un evento (`deshacer`, con `deshace_evento_id`) y se puede deshacer (rehacer). Un evento se deshace una sola vez.
- **R19.** No se deshacen `recalcular`, `avanzar_corte`, `parametros`, `foto`, `cambio_de_anio` ni `migracion` (los meses reales son hechos; para «cómo estaba» está la foto). Los `lote_*` se deshacen con el deshacer de su módulo (07g, cola larga, mesa), que ya existe y respeta sus reglas (decisiones 207 a 210).
- **R20.** El historial de una fila lista sus cambios en orden y su vigente en las fotos de referencia; nunca recalcula.

### 5.6 Cambio de año (2026–2027 → 2027–2028)

**No se extiende la viva con un tercer año.** Todo M7 (bloques por año, cierre por avance, B2, la Mensual), la Mesa (`d_cierre` de `Y` y `d_siguiente` de `Y+1`), M14 (puente `Y` → `Y+1`) y el contrato de M8 están construidos para dos años; un tercero costaría más que todo lo que propone esta ficha y daría un año sin método.

**Se pasa la posta**, en un acto:
1. Se ofrece cuando `k'` está en `Y+1` (hoy: cuando se publique enero de 2027), porque una proyección toma como año en curso el del último mes cerrado (`crearProyeccion`). Hasta entonces el Flujo de enero lee la viva 2026–2027 con `cubre = "siguiente"` y horizonte corto, como hoy con la cerrada.
2. **Abrir 2027–2028** crea la proyección `en_trabajo` del año nuevo y la calcula con `hasta_periodo = k'`. El «plan anterior» de poco avance (I4 de M7, `leerCerradaDeAnio(anio − 1)` en `servicio.ts:735`) pasa a leer la viva de `anio − 1` (todavía viva) o, después, su foto `cierre_anio`.
3. **Herencia:** las decisiones de 2027 de la viva saliente (registros de base y de tienda, y totales de tienda) se copian al año 2027 de la nueva **por `clave`**, con su firma y su nota, como hoy `copiar_de` (que se amplía a «año siguiente → año en curso»); `copiada_de_id` = la viva saliente, así que la regla `mesa_copiada` de la decisión 212 sigue valiendo para lo escrito por la mesa. Las claves de `M(2027)` son las mismas en las dos proyecciones porque `bloquesDeAnio` depende solo del año y de M4. Lo heredado que quede bajo lo vendido en enero se avisa (salud `filas_bajo_vendido`), no se rechaza. 2028 nace con sus propuestas.
4. Si el cálculo termina bien, `pasar_viva` hace el cambio en una transacción: la viva 2026–2027 → foto `cierre_anio` (con su histórico), la nueva → viva. Si falla, la en trabajo se retira y nada cambia para Compras.
5. **R21.** Tras el cambio de año hay una viva, del año nuevo; la saliente es una foto `cierre_anio`; cada decisión de 2027 de la saliente está en la nueva con el mismo `decidido` (o se lista como no heredada, con motivo: clave inexistente o fila inactiva).

Pregunta P4: si Javier quiere revisar 2027–2028 antes de que Compras la lea, el paso 4 espera un clic en vez de ser automático.

### 5.7 Efectos en otros módulos

| Módulo | Efecto |
|---|---|
| **Flujo, Huecos y Compras (M8)** | Leen `proyeccionDeCompras` (la viva). Sellos y salud de §4.4. Las compras, las sugerencias, el IMI y la conciliación no cambian de fórmula. Huecos sale del mismo cálculo cacheado. |
| **Mesa (07j), escritura** | Destino único: la viva (§3.4). `aplicar_decision_mesa` acepta `viva` y escribe `evento_id`. «Deriva» (§5.8 de 07j) se vuelve más útil: cualquier cambio a mano posterior en la viva aparece ahí. |
| **Mesa, aviso «aprobadas sin escribir»** | Sale de Cerrar y Archivar (ya no existen) y va a la salud de la viva (`laminas_sin_escribir`), a la cabecera del Flujo (admin, planner y gerente) y a Inicio (ya está). Cada foto mensual guarda cuántas había. |
| **Mesa, `mesa_copiada` y adoptables** | Sin copias en el día a día, solo reaparecen tras el cambio de año (la nueva viva lleva `copiada_de_id`). |
| **07g, cola larga (07h)** | Trabajan sobre la viva; sus funciones aceptan `viva`; insertan su evento. Sin otro cambio. |
| **Seguimiento (07i)** | Referencia por defecto: la foto de referencia de `k'` (§3.5). Ventana: los meses publicados después del corte de esa foto, hasta diciembre de su año (sin cambio de regla). Columna «Plan vivo». «Ajustar» siempre tiene destino. Las revisiones se atan a una foto (inmutable), nunca a la viva. |
| **Aprobación de dirección (M14)** | Abre la viva. Aprobar crea una foto `aprobacion` y registra la decisión sobre ella (§3.6); la huella por contenido (decisión 137) hace que la viva diga «idéntica a lo aprobado» mientras no cambie. «Bloqueos» pasa a ser la salud de la viva. |
| **M12 (marcas al barrer)** | `GET /api/proyeccion/cerrada` lee la viva: el candidato «según la proyección» se mueve cuando la viva cambia y su huella marcará los repartos más a menudo (riesgo 6). |
| **M13 (intercompany)** | `leerParticipacionesDeCerrada` lee la viva. Las participaciones solo cambian al recalcular. |
| **M15 (precios objetivo)** | «Del plan sin definir» usa el resolutor; el plan es el de la viva. |
| **M16 (Inicio, ficha 16)** | Lee la misma viva (hoy la ficha lee «la proyección en trabajo del año» por `proyeccionMirada` de la mesa: pasa a `proyeccionDeCompras`). Desaparece su riesgo «la curva sale de la en trabajo y el Flujo usa la cerrada». |
| **Crecimientos (06d) y factores del Niño (06e)** | Aprobar un crecimiento o confirmar un factor sigue marcando la viva «desactualizada»; se aplica con «Recalcular». Lo que hoy impide cerrar (crecimientos sin aprobar, factor sin confirmar, 2027 marcado Niño) es salud crítica. |

### 5.8 Caché del Flujo: huella y `VERSION_METODO_FLUJO`

- `flujo_huella_base()` pasa a traer `proyeccion_compras` (§2.7): de la viva, `id`, `anio_en_curso`, `revision`, `calculando` y `calculo_incompleto`; de la foto de referencia, `id`. La clave `cerradas` de `ClavesCache` pasa a `proyeccion` (sha de ese bloque más `lee_proyeccion` de los parámetros).
- **R22.** La huella del cálculo cambia si y solo si cambia algo de lo que el Flujo lee: una decisión, un recálculo, un avance del corte, una escritura de la mesa o un deshacer (todos suben `revision`); el inicio o el fin de un cálculo; una foto de referencia nueva; o el interruptor. Una foto manual o una aprobación (copias) no la cambian.
- La lectura de la foto de referencia (para el sello «Cambió») se cachea por su id **sin caducidad**: una foto no cambia.
- `planHorizonte` recibe el año de la viva (en vez de los años con cerrada).
- **`VERSION_METODO_FLUJO` sube a la siguiente libre** (hoy, 5): cambian la forma de la huella y la fuente de la demanda, y así ninguna caché en memoria de la `0.26.0` sirve una respuesta vieja tras publicar. *Choque anotado:* 08b-2 tenía previsto subirla; la que cierre después toma la siguiente.

### 5.9 Roles y permisos

| Acción | admin | planner | gerente de compras | comprador |
|---|---|---|---|---|
| Ver Proyección, Fotos, Historial y Comparar | ✓ | ✓ | ✓ | — (decisión 113) |
| Decidir en la viva, avanzar el corte, recalcular | ✓ | ✓ | ✓ | — |
| Guardar foto | ✓ | ✓ | ✓ | — |
| Deshacer un evento (también de otra persona, como la decisión 208) | ✓ | ✓ | ✓ | — |
| Abrir el año nuevo | ✓ | ✓ | ✓ | — |
| Interruptor «Compras lee la foto del mes» | ✓ | ver | ver | — |
| Aprobar en dirección (crea la foto `aprobacion`) | ✓ | — | — (decisión 280) | — |
| Ver el origen de la demanda en Flujo, Huecos y Compras | ✓ con enlaces | ✓ con enlaces | ✓ con enlaces | ✓ sin enlaces ni detalle de la salud |
| Sobrescribir cifras ajenas desde la mesa | ✓ | — | — | — (sin cambio, decisiones 190 y 281) |

---

## 6. Criterios de aceptación / hito de prueba

Caso sintético `tests/viva.fixture.ts` (cifras inventadas): una viva 2026–2027 con 6 filas base, una tienda nueva y una apertura; dos cargas publicadas; una cerrada anterior.

**QA (vitest, humo e integración):**
- [ ] R1 a R22, cada una con su prueba. Humo de `07K1` y `07K2` con dos pasadas (idempotentes) en local, también detrás de la `0054` y la `0055`.
- [ ] `07K2` sobre una copia sintética: precondiciones que fallan no cambian nada; poscondiciones en verde; conteos y huellas iguales; ninguna sentencia toca `cargas_venta_stock` ni `venta_stock_mensual` (prueba estática sobre el archivo).
- [ ] Foto por copia: huella igual, todos los registros iguales salvo `historico`; dos pedidos simultáneos de la foto mensual dan una sola foto.
- [ ] Guardia: con `k'` nuevo y sin foto, un `PUT` de fila deja primero la foto (con el valor anterior) y después el cambio.
- [ ] Cálculo cortado a mitad (fallo inyectado): `calculo_incompleto` queda en `true` y el Flujo lee la foto de referencia hasta un cálculo completo.
- [ ] Deshacer: restaura lo suyo, respeta lo cambiado después, deja Σ meses = vigente y se puede rehacer.
- [ ] Mesa: escribir en la viva funciona; en una foto da `409 proyeccion_no_editable`; el aviso de láminas sin escribir aparece en Proyección y Flujo.
- [ ] Seguimiento: la referencia por defecto es la foto de `k'`; «Plan vivo» suma los meses de la viva; una revisión queda atada a la foto.
- [ ] M14: aprobar la viva crea la foto y la aprobación con la misma huella; la viva dice «idéntica»; tras un cambio, «difiere».
- [ ] Cambio de año en el fixture (con una carga de enero de 2027 inventada): herencia por clave, `pasar_viva`, I4 lee la foto `cierre_anio`, un fallo inyectado deja todo como estaba.
- [ ] Caché: una decisión cambia la huella del Flujo; una foto manual no.
- [ ] Rutas retiradas responden `410`; ningún ternario de estado queda en `src/` (R13).

**Hito con Javier (sección nueva del checklist):**
1. Antes del paso: revisar el reporte de T0 (comparativo cerrada frente a la viva por género × mundo, salud de la viva) y autorizar `07K2`.
2. Entrar en Proyección: una sola proyección, «viva», sin selector; Compras dice que lee esa; la salud muestra los pendientes que antes estaban detrás de «Cerrar».
3. Flujo: la línea de origen dice «viva»; 2027 suma 1 010 895 u en la proyección (no 946 455); el sello «Cambió desde la foto de nov-26» aparece en las filas que Javier movió.
4. Cambiar una fila en Por línea → el Flujo la refleja en la siguiente carga; Historial muestra el cambio; Deshacer lo revierte; Rehacer lo vuelve a poner.
5. «Actualizar con la venta hasta nov-26»: oct y nov pasan a reales; lo decidido no cambia; el evento lo resume.
6. Guardar una foto «Prueba del hito»; Fotos → Comparar con la viva → bajar de Total a Fila; descargar el Excel.
7. Seguimiento: compara contra la foto de nov-26 (la ex-cerrada) con la columna «Plan vivo»; «Ajustar» abre la viva.
8. Mesa: el destino dice «viva»; tras escribir una lámina (con autorización de Javier, como manda 07j), el Flujo la refleja.
9. M14: aprobar crea una foto «Aprobación de dirección».
10. (Admin) Poner y quitar «Compras lee la foto del mes»; el Flujo lo dice.

---

## 7. Fuera de alcance

- **Escenarios paralelos** («¿y si…?») sin tocar Compras: hoy se hacían copiando; aquí se cubren con fotos, deshacer y el interruptor. Un borrador aislado sería otra ficha si Javier lo extraña.
- **Traer de una foto** (devolver a la viva las decisiones de una foto para un GML o una lámina): útil, pero el deshacer por evento cubre lo urgente. Candidata a una entrega posterior.
- Un tercer año en la viva y abrir el año nuevo con `k'` en diciembre (con poco avance todo sería «plan anterior»).
- Cron o tareas programadas: las fotos nacen al publicar y por la guardia.
- Editar, renombrar o eliminar fotos; límite de cantidad.
- Reparar la cerrada guardada antes de la decisión 149 (P7 de 07i): la ex-cerrada queda como foto, tal cual.
- «Crear láminas desde Vector2» en producción (pendiente aparte, 07j E1c), el rediseño de M14 que Javier anunció y la construcción de M16.

---

## 8. Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| 1 | Compras compra contra un estado intermedio | R14 a R16, sellos «Cambió» y «Sin decidir», salud en rojo, interruptor del admin, y la foto del mes como referencia fija para comparar |
| 2 | El día del paso el Flujo de 2027 sube +64 440 u (+6,8 %) de golpe | Reporte de T0 y autorización de Javier (P6); el sello «Cambió desde la foto de nov-26» muestra dónde |
| 3 | Un ternario de estado trata `foto` como en trabajo y se escribe en una foto | `estadoDe` total, prueba estática R13 y trigger de inmutabilidad (falla cerrado en la base) |
| 4 | Un camino de escritura sin evento o sin foto previa | La guardia y la revisión viven en triggers (no dependen del código); prueba estática R8; humo por camino |
| 5 | Tamaño de la base por las fotos | Sin `historico` en las copias; T0 mide el tamaño de una proyección con y sin histórico; doce mensuales al año más las manuales |
| 6 | M12 marca sus repartos como cambiados más seguido | Se acepta (lee lo que Compras lee); si molesta, M12 puede leer la foto del mes (decisión aparte) |
| 7 | Contención: la revisión actualiza la fila de `proyecciones` en cada sentencia | Escrituras de un solo planner a la vez en la práctica; la mesa ya toma `for no key update` sobre esa fila; medir en integración con dos conexiones |
| 8 | La copia de la guardia cae dentro de una petición corta (un PUT) | Casi siempre la toma la publicación de M5; `calcular` y `avanzar-corte` la piden antes; una vez al mes |
| 9 | Javier pierde «probar en una copia» | Fotos manuales antes de probar, deshacer por evento, interruptor; escenario aislado fuera de alcance |
| 10 | Entre la publicación de enero y «Abrir 2027–2028» el Flujo tiene horizonte corto | Igual que hoy; barra en Proyección, Flujo e Inicio para abrirlo |
| 11 | `07K2` falla a mitad | Una transacción con precondiciones y poscondiciones; el código nuevo funciona con o sin viva (modo de transición) |

---

## 9. Tandas y reparto

| Tanda | Agente | Qué |
|---|---|---|
| **T0** (lectura, sin código) | coordinador, sin MCP de escritura | Consultas de solo lectura: estados y conteos de proyecciones; salud de la en trabajo (las reglas de `/api/direccion/bloqueos`); comparativo cerrada frente a la en trabajo por género × mundo y año; tamaño de una proyección con y sin `historico`; revisiones y aprobaciones que citan cada una; láminas aprobadas sin escribir. Se lo muestra a Javier |
| **T1** | `datos` (opus) | `07K1` (esquema, triggers, `tomar_foto_proyeccion`, `pasar_viva`, `create or replace` de las tres funciones de escritura y de `flujo_huella_base`) y `07K2` (paso de los datos), con humo e integración (dos conexiones para la guardia y la revisión); actualiza el registro de migraciones del PLAN |
| **T2** | `backend` (opus) | `src/lib/proyeccion/viva.ts`, fotos, eventos, historial, deshacer, avanzar el corte, salud, cambio de año, rutas retiradas, resolutor en Flujo, M12, M13, M15, M14, 07i y Mesa, gancho de M5, `VERSION_METODO_FLUJO`, pruebas |
| **T2'** (en paralelo, sobre los tipos de §3) | `frontend` (opus) | Cabecera de Proyección sin selector, Fotos y Comparar, Historial, chips de Por línea, sellos de Flujo y Huecos, Seguimiento, Mesa, Inicio, modal de año nuevo |
| **T3** | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | Puerta QA; auditoría (guards de las rutas nuevas, comprador sin detalle de la salud, inmutabilidad, que el interruptor sea solo del admin); informe; PLAN, DECISIONES 314 a 328, CHANGELOG, checklist, `APP_VERSION` |
| **Publicación** | coordinador con Javier | `07K1` → código → `07K2` con el «sí» de Javier → verificación (Flujo, Proyección, Seguimiento, Mesa) |
| **T4** | `backend` + `frontend` | El cambio de año puede ir en la misma entrega o en una siguiente, pero **tiene que estar publicado antes de que se publique enero de 2027** (mediados de febrero) |

---

## 10. Decisiones

### 10.1 Propuestas nuevas (provisionales, 314 a 328)

- **314 · Una sola proyección viva.** Es la que leen Flujo, Huecos, Compras, la Mesa, el Seguimiento, M12, M13, M14, M15 y M16, por un único resolutor (`proyeccionDeCompras`). Se acaban copiar, cerrar y archivar en el trabajo diario. *Descartado:* mantener cerrar con un botón «publicar» (opción B de §5.4).
- **315 · Las fotos son proyecciones con `estado = 'foto'`, inmutables por trigger**, copiadas en una sola sentencia y sin `historico`. Motivos: mensual, manual, aprobación, cierre de año, inicio de la viva y cerrada anterior. *Descartado:* tablas paralelas; reconstruir desde el historial.
- **316 · Una foto de referencia por mes publicado**, tomada al publicar en M5 y, como red, por la guardia de copia al escribir; una sola por mes (índice). Es «lo que Compras leía cuando se publicó el mes».
- **317 · El Flujo lee la viva con sellos** («Cambió desde la foto», «Sin decidir», salud); con cálculo en curso o incompleto lee la foto de referencia; el admin puede ponerlo a leer la foto del mes.
- **318 · Lo que bloqueaba el cierre pasa a «salud» de la viva**, evaluada con las mismas reglas de M7 (decisión 141), crítica o aviso, que no bloquea a nadie.
- **319 · Historial:** `proyeccion_eventos` (un acto) y `proyeccion_cambios` (antes y después por registro, por trigger), con `evento_id` en cada registro decidido.
- **320 · Deshacer por evento**, respetando lo cambiado después; recalcular, avanzar el corte, parámetros y fotos no se deshacen; los lotes, con su propio deshacer.
- **321 · «Actualizar con la venta hasta *m*»** avanza el corte de la viva y recalcula, sin tocar decisiones, con evento.
- **322 · Cambio de año por posta, no por tercer año:** la viva pasa a foto `cierre_anio` y la del año siguiente, que hereda las decisiones de `Y+1` por clave, pasa a viva en una transacción.
- **323 · El Seguimiento compara contra la foto de referencia del mes**, con la columna «Plan vivo»; las revisiones se atan a fotos; «Ajustar» siempre tiene destino.
- **324 · La aprobación de dirección se registra sobre una foto `aprobacion`** tomada al aprobar la viva.
- **325 · La Mesa escribe solo en la viva**; el aviso de láminas sin escribir va a la salud, al Flujo y a Inicio.
- **326 · Paso de los datos:** la en trabajo «(seguimiento sep)» pasa a viva sin recalcular; la cerrada del 7-nov pasa a foto de referencia de nov-26; las archivadas quedan; foto de inicio; el código funciona con o sin viva.
- **327 · Huella del Flujo con la `revision` de la viva** (subida por trigger) y `VERSION_METODO_FLUJO` a la siguiente libre.
- **328 · Migraciones `07K1` y `07K2`** (siguientes libres al construir), con la excepción de la decisión 278 extendida a `proyecciones_estado_check`; versión menor siguiente con la letra libre de M7.

### 10.2 Decisiones registradas que esta ficha cambia

| Decisión | Qué decía | Qué pasa | Por qué |
|---|---|---|---|
| **M7, 2026-10-15** («se rediseña como proyección de unidades…»): «la proyección cerrada (una sola por año) es el único insumo de volumen de M8» | Compras lee solo una cerrada | Compras lee la viva (314, 317) | Pedido de Javier: un solo trabajo continuo que Compras ve |
| **M7, 2026-10-15** (tres partes): Paso 7 «Cerrar» de la ficha 07 y la `cerrada` que se copia para seguir y «nunca se vuelve a repartir» | Estados `en_trabajo → cerrada → archivada` | Estados `viva` y `foto`; `cerrada` y `archivada` quedan solo en lo histórico. Lo que no se vuelve a repartir es la foto (315) | El ciclo de copias no es la dinámica de Javier; la inmutabilidad pasa a las fotos |
| **06d, 2026-10-27** («el cierre exige crecimientos aprobados, sin excepción») | Sin crecimientos aprobados no se cierra | Salud crítica que no bloquea (318) | Ya no hay cierre; el riesgo se muestra en rojo en Proyección y Flujo |
| **66** (2027 marcado como Niño: no se aprueba ni se cierra) y **67** (cerrar exige el factor confirmado cada mes) | Bloqueos del cierre | La parte «no se cierra» pasa a salud crítica; «no se aprueba» (crecimientos) sigue igual (318) | Idem |
| **69** (la cerrada de método 4 sigue sirviendo a M8 con aviso) | Habla de cerradas | Vale igual para la viva: `metodo_viejo` es salud crítica | Se conserva el sentido |
| **138** (la aprobación no bloquea; «una cerrada nunca se reabre») | Aprobación sobre la cerrada | Aprobación sobre una foto `aprobacion` (324); sigue sin bloquear | La viva cambia; lo aprobado tiene que quedar fijo |
| **141** (bloqueos solo para proyecciones en trabajo) y **142** (el tablero abre la que usa Compras; en enero, la cerrada del año anterior) | Panorama con cerradas | Mismas reglas, sobre la viva (318, 314) | Un solo resolutor |
| **149** (no se cierra con meses que no suman) | Bloqueo del cierre | La invariante sigue en cada escritura (MD010, regla 49); el descuadre es salud crítica | Ya no hay cierre que lo ataje |
| **174** (seguimiento contra la cerrada que usa Compras) y **177** («ajustar» exige proyección en trabajo) | Referencia = cerrada | Referencia = foto del mes; «Ajustar» siempre tiene destino (323) | Las fotos dan la misma referencia fija sin cerrar |
| **213** (aviso al cerrar o archivar con láminas sin escribir) y la frase de 07j §5.7 «M8 no cambia: el flujo cambia al cerrar» | Aviso en Cerrar y Archivar; destino elegido entre las en trabajo | Aviso en la salud, el Flujo e Inicio; destino único, la viva (325) | No hay cierre; lo escrito llega a Compras al instante |
| **212** (`mesa_copiada` en copias de verdad) | Para las copias del día a día | Solo tras el cambio de año (322) | No hay copias en el mes |
| **Tope de proyecciones en trabajo por año** (`MAX_EN_TRABAJO_POR_ANIO`, M7) | Varias en trabajo por año | A lo sumo una, y solo para preparar el año nuevo (índice) | Una sola viva |

Ninguna cambia la 137 (huella por contenido): al contrario, es la que permite que una foto y su viva se reconozcan iguales.

---

## 11. Preguntas para Javier (cada una con su default; se construye con él si no dice otra cosa)

1. **P1 · ¿Compras lee tus cambios al instante?** Default: **sí**, la viva, con sellos; el admin puede ponerlo a leer la foto del mes cuando quiera.
2. **P2 · ¿Una foto automática por mes publicado?** Default: **sí**, al publicar; además, las que guardes a mano con nombre.
3. **P3 · ¿Las fotos guardan el histórico de venta de cada fila?** Default: **no**, solo cifras (el histórico multiplica el tamaño y ya está en la venta publicada).
4. **P4 · Año nuevo: ¿un clic apenas se publica enero, heredando lo decidido de 2027, y Compras pasa a 2027–2028 sin otro paso?** Default: **sí**.
5. **P5 · Las filas sin decidir sobre el umbral, ¿alimentan Compras con su propuesta (marcadas «Sin decidir»)?** Default: **sí** (es lo que hacía la cerrada con la cola larga; ahora se ve).
6. **P6 · El paso: ¿la «(seguimiento sep)» queda como viva tal como está (hasta sep-26, 2027 = 1 010 895 u) y la cerrada del 7-nov como foto?** Default: **sí**, después de ver el comparativo de T0; avanzar a nov-26 lo haces tú con el botón.
7. **P7 · ¿Quién abre el año nuevo y guarda fotos?** Default: admin, planner y gerente de compras.
