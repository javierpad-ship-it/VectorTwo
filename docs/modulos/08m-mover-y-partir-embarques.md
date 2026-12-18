# 08m · Mover OCs a otro embarque y partir el ingreso de un embarque

> **Estado: construida y publicada como `0.38.0 · Embarques` (2026-12-17), E1 y E2 juntas; migración `0062` (marcador `08M1`) aplicada en Vector2 el 2026-12-17, antes del código. QA apta con observaciones (corregidas) y seguridad sin bloqueantes ni importantes (§13.3). Falta el hito BG con Javier, que confirma además los valores por defecto 527, 530, 531 y 538 (§12).** Lo que la construcción cambió respecto de esta especificación está en §13 (cambios respecto a la especificación: los «Desvíos» de §13.1 y §13.2, las correcciones de §13.3 y el resumen de §13.4); §2 a §9 se conservan como se diseñaron, con `NNNN` = `0062`. Especificación del `arquitecto` (opus), 2026-12-16, ajustada el 2026-12-17 con la revisión independiente del `arquitecto-revisor` (opus). Veredicto de la revisión: construible con ajustes, sin bloqueantes. Cómo quedó cada punto está en «Revisión independiente (2026-12-17)», justo debajo. Rama de partida `main` en `a1f5097` (`0.37.0 · Necesidades`); la vigente al ajustar es `0.37.1 · Selección`.
>
> - **Pedido de Javier (2026-12-16, textual):** «tengo que poder mover OCs a otros contenedores o partir el contenedor para ingresos parciales».
> - **Sus respuestas (mandan sobre lo que propone esta ficha):**
>   1. **Mover**: solo la **OC entera**, es decir, todas sus asignaciones activas en ese embarque. Mover no es por unidades.
>   2. **Partir**: **los dos casos**, y el botón pregunta cuál es:
>      - (a) *mismo contenedor, entra al stock en partes*;
>      - (b) *una parte se vuelve otro contenedor*.
>   3. **Dónde**: en el detalle del embarque (el que se abre desde cada tarjeta de Compras › Viajes y embarques › Embarques) y en la propia tarjeta.
>   4. **Quién**: admin, planner y comprador, igual que «Agregar compras» y «Quitar del embarque» (08b §0.3, decisión 92). El gerente de compras escribe lo mismo que el planner (decisión 275), así que también puede.
> - **Numeración (la da el coordinador):**
>   - ficha `08m`;
>   - **decisiones 526 a 539** (§11);
>   - **hito BG** del checklist;
>   - versión: **la siguiente menor libre al cerrar, con la etiqueta `· Embarques`** (hoy sería la `0.38.0` si ninguna otra versión menor cierra antes; la 08l2 sale como parche y no la consume). No lleva «M8» en el nombre porque `tests/ux10.textos.test.ts` prohíbe «M3» a «M8» en `src/`;
>   - commits `M8:`.
> - **Una migración**, con marcador **`08M1`** (§2.2). Solo trae una función nueva, `embarque_partir`. Su número es **el siguiente libre al cerrar** (decisión 48): Javier priorizó el ajuste de Necesidades (08l2), que probablemente tome la `0062`, y la 08n reserva otra. En esta ficha la migración se nombra siempre por su marcador; `NNNN` es su número cuando se cierre. Mover no necesita migración.
> - **Dos entregas** (§9): **E1 · Mover OC**, sin migración, y **E2 · Partir ingreso**, con la `08M1`. Se publican juntas.
> - **Base real.** El arquitecto no tuvo acceso a `vector-two`; el revisor sí corrió consultas de solo lectura (cifras agregadas en §2.5). `datos` las repite en la T1. **Nunca contra `lukers-compras`.**
> - **Sin datos reales.** Proveedores «Proveedor Norte», «Feria Sur» y «Taller Lima Centro»; compradores C1 y C2; planner P; admin A; cifras inventadas.
> - **Vector-One** no tiene embarques ni paquetes: no aporta referencia aquí.
> - **Nota posterior (08o, `0.39.1 · Sin OC`, 2026-12-18; decisión 561):** la vista previa de Mover o partir cuenta lo sin OC emitida (`posibles_antes`, `posibles_despues`): «por ingresar 400 → 300 u (de ellas 100 → 0 sin OC emitida)». Mover una compra en borrador ya no se ve como «0 → 0». Detalle en `08o-tarjetas-cuentan-borradores.md`.

## Revisión independiente (2026-12-17)

El `arquitecto-revisor` (opus) revisó la ficha contra el código de `main` y contra `vector-two` (solo `SELECT`). Veredicto: se puede construir con ajustes, sin rehacer nada; no encontró nada que deje datos equivocados. Se incorporaron los seis importantes y los once menores. En uno (M-4) la propuesta se ajustó porque, tal como venía, rompía una prueba vigente; la evidencia está en la fila. Las cuatro preguntas que dejó para Javier quedan como decisiones por defecto vetables (§12).

| Punto | Qué señaló | Dónde quedó |
|---|---|---|
| I-1 · Partir (a) y `planMoverAPaquete` | Fija `accion: "mover_a_paquete"`, descarta la causa si el mes no cambia y no admite paquete sintético (`movimiento.ts:819-863`, verificado). El plan llegaría a `embarque_partir` con otra acción, R-19 daría `AG002` y la ruta, 500 | §3.5: `planMoverAPaquete` se generaliza con `accion?`, `causa?` (se conserva siempre que venga), `paqueteSintetico?` y `vetoVinculadas?`, sin cambiar su comportamiento por defecto. R-23 y caso P2 |
| I-2 · Recepciones vinculadas en (a) y (b) | `planMoverAPaquete` rechaza cualquier asignación con recepciones si cambia el mes; `planPasarPendientes` no. La base solo rechaza si lo que queda no cubre lo vinculado (`0050:796`, verificado) | §3.5 `planPartir` paso 1: valida solo `0 < u ≤ pendiente` y no hereda el veto (`vetoVinculadas: false`). R-4 reescrita. Caso P12 (recepción dirigida parcial, en (a) y en (b)) |
| I-3 · Id del embarque nuevo en la respuesta | `respuestaDeAplicado` arma `embarques_tocados` con los ids del plan, que en modo embarque llevan `"nuevo"` (`servicio.ts:1609-1612`, verificado) | §3.6: antes de responder se sustituye `"nuevo"` por `creado.id` y el código sale de `creado.codigo`. R-21 y caso P13 (prueba de handler) |
| I-4 · Orden de candados | `guardar_embarque` toma el candado consultivo global `agrupador_codigo:embarque` antes de que se bloquee el origen; `importar_agrupadores` bloquea embarques y después ese candado: posible interbloqueo | §2.2 paso 2: `embarque_partir` bloquea primero el viaje del origen y el origen (`for no key update`, revisión comparada bajo candado) y recién después llama a `guardar_*`. Orden viaje → embarque → consultivo → compras. «Candados» corregido: se ponen en fila **todas** las altas del mismo tipo. R-22 y caso P15 |
| I-5 · La 531 decía algo falso | `agrupador_hitos_resumen` (`0038:1703-1835`) solo cuenta cambios de fechas del embarque o del ingreso de un paquete que ya tenía valor. Mover no cambia fechas; Partir (a) escribe la fecha del paquete nuevo antes de la foto «antes» | Decisión 531 reescrita: la causa queda en el evento y **no suma** al contador. R-23. Pregunta 3 de §12 como decisión por defecto |
| I-6 · Partir en el celular con OCs grandes | Una OC real tiene 181 líneas en un mismo embarque; un campo por línea son 181 tarjetas a 390 px. La cabecera del detalle pasaría de 9 a 11 botones | §4.4: cada OC empieza plegada con «Toda la OC» y «Elegir líneas…», buscador por GML o marca y total fijo abajo. §4.2: un solo botón «Mover o partir…» en la cabecera y otro en la barra de selección, con el mismo selector de §4.1. Decisiones 527 y 536 |
| M-1 · «No se mueve ninguna entrega» | Con el mismo mes las asignaciones sí cambian de paquete; leerlo como plan vacío daría `AG002` | §3.5 paso 3, caso P2 y R-19: «las entregas no cambian de mes; las asignaciones sí pasan al paquete o embarque nuevo» |
| M-2 · Bloques `begin … exception` | Falso para `guardar_paquete` y `guardar_embarque` (devuelven `ok:false` antes de escribir; solo el `insert` del embarque tiene su bloque, `0038:436-452`, verificado) | §2.2 «Por qué no reescribe la lógica»: `embarque_partir` envuelve todos sus pasos en su propio bloque, que atrapa solo `AG001` y deja pasar `AG002` |
| M-3 · Historial del paquete nuevo | El evento de `aplicar_movimiento_agrupador` guarda `paquete_id` nulo fuera de `mover_paquete` (`0038:1370`, verificado); el `crear` del paquete sale con ingreso nulo; en `compra_eventos` Partir (a) queda como `asignar_agrupador` (`0038:914`, verificado) | §2.2 paso 6 (resumen del evento con el paquete y su fecha), §4.2 y criterio 9 de §6.2: el paquete muestra «creado» y el embarque, «Ingreso partido». Casos P1 y P4 con la acción de `compra_eventos` |
| M-4 · Mensajes con detalle | `no_pertenece`, `excede_pendiente` y `embarque_no_editable` no están en `MOTIVOS_CON_DETALLE` (`servicio.ts:263-266`, verificado) | **Ajustado**: no se agregan a `MOTIVOS_DETALLE_COMPLETO`, porque esos motivos los comparten otras operaciones y `tests/agrupadores.handlers.test.ts:673-674` exige que `no_pertenece` de «Quitar» siga diciendo «el embarque cambió… se vuelve a leer». En su lugar, el rechazo de los planes nuevos lleva `detalle_completo: true` y `respuestaDeMotivo` lo respeta (§2.4, R-24). El destino igual a la ruta se rechaza con `400` (§3.1) |
| M-5 · Opciones para el buscador | `GET /api/compras/agrupadores/opciones` no busca, `OpcionPaqueteApi` no trae el mes y `leerOpciones` no llena `origen` (`servicio.ts:1110-1131`, verificado) | §3.3 (ruta modificada) y §4.3: búsqueda en el cliente, `periodo_ingreso` en el paquete, `origen` lleno, orden por mes ascendente en el diálogo y relectura de las opciones al abrirlo. §8 |
| M-6 · Huella de Mover | Solo se exigía si cambiaba el mes | §3.6 y R-15: Mover exige la huella siempre, como Partir. Caso M14 |
| M-7 · Embarques que quedan vacíos | `parte_todo` en (b) deja el origen vacío y el comprador no puede cancelarlo; el texto «es lo mismo que cambiar las fechas» solo vale en (a) | §2.4: `parte_todo` con texto por modo y `origen_sin_pendiente` también en (b); para el comprador, «pídele al planner que lo cancele». §4.4, R-18, caso P14 y decisión 538 |
| M-8 · Responsable no asignable | Proponer el del origen puede dar `responsable_no_asignable` | §4.4: se propone solo si está en `asignables` |
| M-9 · FIFO heredado | Mover a un mes anterior hace que el FIFO cargue lo heredado a la parte movida | §3.5 (paso 6 de `planMoverOc`) y R-20: el efecto en las tarjetas se calcula con `pendientesPorParte` sobre el contexto simulado, no con una resta |
| M-10 · Preparar el hito BG | En producción no hay embarques en tránsito ni paquetes | §6.2 «Preparación» y «Limpieza», con nombres «PRUEBA BG …» |
| M-11 · Textos con OC | El 65 % de las compras no tiene `numero_oc` | §3.4: todos los textos usan `rotuloOc` («OC 4501» o «C-000204») |

## 0. Punto de partida

### 0.1 Lo que ya existe y se reutiliza (verificado en `a1f5097` y de nuevo el 2026-12-17)

| Pieza | Dónde | Cómo la usa esta ficha |
|---|---|---|
| Operación `pasar_pendientes` de `aplicar_movimiento_agrupador` | `0038` (última versión) | **Mover OC es un `pasar_pendientes` acotado a las asignaciones de las OCs elegidas.** Ya hace lo necesario: mueve lo pendiente de cada asignación a otro embarque en curso (con paquete destino opcional), funde asignaciones y entregas, reparte de nuevo los lotes, deja en el origen lo recibido y verifica I1 a I3, la I2 generalizada, I5, I7 e I9. Acepta `causa` en cualquier operación (la guarda tal cual en el evento) y deja que `p_plan.accion` ponga el nombre del evento del agrupador (`coalesce(p_plan ->> 'accion', v_op)`, `0038:1371`). **No cambia** |
| Operación `mover_a_paquete` (por unidades, con cambio de mes; 08b-1b §2.5) | `0038` | Es el paso de movimiento de **Partir, caso (a)**. En SQL no tiene veto propio por recepciones; ese veto está solo en el plan de TypeScript |
| `agrupador_mover_entregas` | `0050` (última versión) | Mueve unidades parciales por asignación. Rechaza (`asignacion_con_recepciones`) llevarse una asignación entera con recepciones a otro destino, o dejar en el origen menos que lo vinculado (`0050:786-797`). En la parte suelta, descuenta lo cerrado. **No cambia** |
| `guardar_paquete` y `guardar_embarque` (alta) | `0038` | Los llama `embarque_partir` para crear el agrupador nuevo, con su código `aamm##`, sus validaciones y su evento `crear`. Devuelven `{ ok: false, motivo }` antes de escribir. **No cambian** |
| `planPasarPendientes`, `planMoverAPaquete`, `cerrarPlan`, `pendientesPorAsignacion`, `pendientesPorParte`, `mesDeDestino`, `pisoDePaquete`, `huellaPlan` | `src/lib/compras/agrupadores/movimiento.ts` | Los planes nuevos (`planMoverOc`, `planPartir`) se arman sobre ellos. `planPasarPendientes` y `planMoverAPaquete` ganan parámetros opcionales (§3.5) |
| `ejecutar` (vista previa, huella y un solo reintento) y `respuestaDeAplicado` | `src/lib/compras/agrupadores/servicio.ts` | Se reutilizan. `ejecutar` recibe con qué función SQL aplicar y cuándo exige la huella; `respuestaDeAplicado` sustituye el marcador (§3.6) |
| `respuestaDeMotivo`, `MOTIVOS_CON_DETALLE`, `MOTIVOS_DETALLE_COMPLETO` | `servicio.ts:259-279` | Gana el indicador por rechazo `detalle_completo` (§2.4) |
| `leerOpciones` (`GET /api/compras/agrupadores/opciones`) | `servicio.ts:1110` | Suma `periodo_ingreso` al paquete y llena `origen` del embarque (§3.3) |
| `DialogoMovimiento` (vista previa y aplicar con huella), `DialogoPasarPendientes`, `DialogoAPaquete`, `ModalEmbarque`, `TablaAsignaciones` | `src/components/compras/agrupadores/` | Los diálogos nuevos se montan sobre `DialogoMovimiento` y reutilizan los campos de `ModalEmbarque` (§4) |
| Tarjetas de 08f y UX 12 | `tarjeta-embarque.tsx` (enlace estirado con `after:absolute`; los enlaces internos llevan `relative z-10`) | Lleva un botón nuevo con `relative z-10` (§4.1) |
| Validación de 08f | `compra_embarque_validaciones`, `validacionVigente` | Caduca sola al subir la `revision` del embarque. No se toca nada (§5, R-12) |
| Cierres de 08e | `compra_cierres_llegada`, recepciones dirigidas | Lo cerrado no se mueve (§5, R-4) |
| Guards | `requireUser` (los cuatro roles, con la verificación de origen de SEG 1, `guard.ts:50-52`); `guardar_embarque`, `guardar_paquete` y `movimiento_entregas` ya son `requireUser` (`permisos.ts:40-58`) | Las dos rutas nuevas (§3). Partir no amplía lo que el comprador ya puede hacer por separado |

### 0.2 Qué falta hoy

- **Mover una OC a otro contenedor** se hace hoy en dos pasos: «Quitar del embarque», que deja las unidades sin embarque en el mismo mes, y después «Agregar compras» en el otro embarque, eligiendo línea por línea. Otra opción es marcar a mano todas las asignaciones de la OC (pueden estar en varios paquetes) y usar «Pasar pendientes a…». Nada garantiza que se lleve la OC entera, el historial no dice «se movió la OC 4501» y en el camino de dos pasos hay un momento en que la mercadería queda sin embarque.
- **Partir para un ingreso parcial**:
  - Caso (a), mismo contenedor: hoy son tres operaciones, cada una consistente por sí sola: «Nuevo paquete», «Fijar ingreso» y «Mover a paquete». Si la tercera falla queda un paquete vacío con fecha, y **el comprador no puede cancelarlo** (cancelar es de admin y planner).
  - Caso (b), otro contenedor: hoy es «Nuevo embarque» seguido de «Pasar pendientes». Mueve lo pendiente entero, no las unidades que se eligen. Y si el segundo paso falla, el comprador se queda con un embarque vacío que no puede cancelar.

## 1. Objetivo

Que, desde un embarque, se pueda **llevar una o varias OCs enteras a otro embarque** en una sola operación con vista previa, y **partir lo que falta ingresar** cuando una parte entra al stock después (en el mismo contenedor o en otro). En los dos casos lo partido queda con su propia fecha y su mes. El flujo, las tarjetas y «Por recibir» reflejan el cambio al instante, y el historial dice qué se movió, por qué y quién lo hizo. No cambia el método del flujo ni el modelo de agrupadores: son atajos atómicos sobre las mismas funciones.

## 2. Modelo de datos

### 2.1 Sin tablas ni columnas nuevas

Todo cabe en lo que ya existe:

- el embarque (`compra_embarques`), con sus fechas de 08b-1b;
- el paquete con ingreso propio (`compra_paquetes.fecha_ingreso_estimada`, `periodo_ingreso`);
- las asignaciones por unidades (`compra_entrega_asignaciones`) y las entregas por mes (`compra_linea_entregas`);
- los dos historiales inmutables (`compra_agrupador_eventos`, `compra_eventos`).

Lo único nuevo en datos son **dos valores de catálogo en zod**, sin `check` en la base porque la columna `accion` no lo tiene (08f §3.2; el revisor lo comprobó en `vector-two`): `mover_oc` y `partir_ingreso` en `ACCIONES_AGRUPADOR_EVENTO` (§2.4).

**Descartado: una columna o tabla de «partición» que una las dos mitades de un contenedor partido.** El evento `partir_ingreso` ya lo registra en los dos embarques (el origen y el nuevo) con la foto antes y después. Un vínculo vivo entre embarques habría que mantenerlo al volver a mover, al cancelar o al fusionar, y nadie lo pidió.

### 2.2 Migración `08M1` (`NNNN_partir_embarque.sql`, número libre al cerrar)

Sigue las convenciones de PLAN §3 y de las migraciones `0032`, `0038`, `0048` y `0050`:

- idempotente (`create or replace`), sin `drop`, `delete`, `update` ni `truncate` a nivel de migración, sin `do $$` ni relleno;
- `security invoker`, `set search_path = ''` y todo calificado;
- cuerpo sin comentarios `--` (se aplica con `execute_sql`);
- `revoke execute … from public, anon, authenticated` y `grant execute … to service_role`;
- `comment on function` y poscondición: la función existe, es `security invoker`, tiene `search_path` vacío y `anon` y `authenticated` no la ejecutan;
- al final, `insert into public.migraciones_aplicadas(nombre) values ('NNNN_partir_embarque') on conflict do nothing`, con el número que le toque al cerrar.

**Es inocua para el código vigente:** solo crea una función que nadie llama. Se aplica en Vector2 **antes** de publicar el código.

#### `embarque_partir(p_plan jsonb, p_actor jsonb) returns jsonb` (nueva)

**Por qué hace falta una función** (decisión 529): partir crea un agrupador y le mueve mercadería. Si se hace con dos o tres llamadas, un fallo en la última deja un paquete o un embarque vacío que el comprador no puede cancelar. Con una función, todo o nada.

**Por qué no reescribe la lógica:** reutiliza las funciones vigentes dentro de su transacción. `guardar_paquete` y `guardar_embarque` devuelven `{ ok: false }` **antes** de escribir (solo el `insert` del embarque tiene su propio bloque, para `unique_violation`); `aplicar_movimiento_agrupador` sí deshace lo suyo antes de devolver `{ ok: false }`. Lo que garantiza el todo o nada es que **`embarque_partir` envuelve todos sus pasos en su propio bloque `begin … exception when sqlstate 'AG001'`**: después de cada llamada que devuelve `ok: false` lanza `AG001` con ese motivo, el bloque deshace todo lo escrito en la función (agrupador, evento `crear`, fecha del paquete) y devuelve `{ ok: false, motivo }`. El bloque **no atrapa** `AG002` ni ningún otro error: se propagan y abortan la transacción entera.

```
p_plan = {
  modo: 'paquete' | 'embarque',
  embarque_origen: { id, revision },
  nuevo: {                                             -- modo 'paquete': lo de guardar_paquete, más la fecha de ingreso
    codigo?, nombre, responsable_id, nota?, fecha_ingreso_estimada
  } | {                                                -- modo 'embarque': lo de guardar_embarque SIN tipo ni viaje_id
    codigo?, nombre, responsable_id, referencia_logistica?, puerto_embarque?, origen?, nota?,
    fecha_salida_estimada?, fecha_puerto_estimada?, fecha_llegada_estimada,
    fecha_inicio_operativo_estimada?, hora_inicio_operativo?, fecha_ingreso_estimada?
  },
  movimiento: <PlanAplicable de aplicar_movimiento_agrupador>   -- con el marcador "nuevo" donde va el id que todavía no existe
}
```

**Pasos** (en una transacción, dentro del bloque descrito arriba):

1. **Forma** (`AG002` si falla):
   - `modo = 'paquete'` ⇒ `movimiento.operacion = 'mover_a_paquete'`; `modo = 'embarque'` ⇒ `movimiento.operacion = 'pasar_pendientes'`;
   - `movimiento.accion = 'partir_ingreso'`;
   - `movimiento.embarques` contiene `embarque_origen.id`;
   - cada `movimientos[].destino` lleva el marcador `"nuevo"` en `paquete_id` (modo paquete, con `embarque_id` = el origen) o en `embarque_id` (modo embarque, con `paquete_id` nulo);
   - en `nuevo` no vienen `tipo` ni `viaje_id`;
   - `movimiento.movimientos` no está vacío. Con el mismo mes también hay movimientos: las entregas no cambian de mes, pero las asignaciones pasan al paquete o embarque nuevo (caso P2).
2. **Candados del origen, en el orden global** (decisión 94; I-4 de la revisión):
   - lee `viaje_id` del origen sin candado; si no existe, `no_encontrado`;
   - **modo embarque**: si el origen tiene viaje, lo bloquea (`compra_viajes … for no key update`, el mismo modo que usa `guardar_embarque`);
   - en los dos modos, bloquea el origen (`compra_embarques … for no key update`) y relee `tipo`, `viaje_id`, `estado` y `revision`. Si el `viaje_id` cambió entre la lectura y el candado, `agrupador_cambio` (cambiar el viaje sube la revisión);
   - compara `revision` con `embarque_origen.revision` → `agrupador_cambio`. Si no está `planificado` ni `en_transito`, `embarque_no_editable`.
   - Así, cuando después `guardar_*` toma el candado consultivo del correlativo, ya tiene el viaje y el embarque: el orden queda viaje → embarque → consultivo → compras, el mismo que `importar_agrupadores` (`0038:1448-1461` y `1582`). Los candados de filas son reentrantes en la misma transacción.
3. **Modo paquete:**
   - llama a `guardar_paquete(nuevo − fecha_ingreso_estimada || { embarque_id: origen }, embarque_origen.revision, p_actor)`. Esa función vuelve a bloquear el embarque (ya lo tiene), compara la revisión, crea el paquete con su código (el mes del Ingreso CD del origen) y su evento `crear`, y sube la `revision` del origen;
   - si devuelve `ok: false`, lanza `AG001` con su motivo;
   - después escribe `fecha_ingreso_estimada` del paquete nuevo (con `updated_by_*`). Es necesario escribirla directo: `aplicar_movimiento_agrupador` solo acepta `paquetes` en `cambiar_fecha` y `mover_paquete` (`0038:911`). La I9 de la función de movimiento comprueba al final que no quede antes del piso; TypeScript ya la ajustó (§3.5). El evento `crear` del paquete queda con el ingreso nulo, porque la fecha se escribe después; la fecha aparece en el evento `partir_ingreso` (paso 6).
4. **Modo embarque:**
   - llama a `guardar_embarque(nuevo || { tipo: origen.tipo, viaje_id: origen.viaje_id }, null, p_actor)`. Esa función vuelve a bloquear el viaje (ya lo tiene), valida, crea el embarque con su código (el mes de su Ingreso CD) y su evento `crear`;
   - si devuelve `ok: false`, lanza `AG001` con su motivo (`salida_despues_de_llegada`, `puerto_en_local`, `hora_sin_fecha`, `viaje_cancelado`, `codigo_duplicado`, `codigo_invalido`, `responsable_no_asignable`, `correlativo_agotado`, `fecha_requerida`).
5. **Sustituye el marcador** por el id creado, de forma estructurada (nunca con `replace` sobre el texto): en `movimientos[].destino.paquete_id` o `.embarque_id`. En modo embarque agrega `{ id: nuevo, revision: <la devuelta> }` a `movimiento.embarques`. En modo paquete pone en la entrada del origen la `embarque_revision` devuelta por `guardar_paquete`. Si queda algún `"nuevo"`, `AG002`.
6. **Llama a `aplicar_movimiento_agrupador(movimiento, p_actor)`.** Esa función bloquea los embarques (el origen ya está bloqueado; el nuevo no lo ve nadie más porque no está confirmado) y después las compras, compara revisiones, mueve, verifica las invariantes y deja los eventos `partir_ingreso` en los dos embarques (o en el único, en modo paquete) y los de `compra_eventos` (`asignar_agrupador` en modo paquete y `mover_entregas` en modo embarque, `0038:914`). El evento del agrupador guarda `paquete_id` nulo fuera de `mover_paquete`, así que **el resumen** del evento nombra el agrupador nuevo y su fecha: «Ingreso partido: 650 u al paquete 270102 «Tanda 2», entra el 10-mar-27». Lo arma TypeScript en el plan (`resumen`), como en las demás operaciones. Si devuelve `ok: false`, lanza `AG001` con su motivo, y eso deshace el paquete o embarque creado, su evento `crear` y su código.
7. Devuelve `{ ok: true, creado: { tipo, id, codigo, revision }, embarques: [...], compras: [...] }`, que son la salida de `aplicar_movimiento_agrupador` más `creado`.

**Excepciones:** `AG001` → `{ ok: false, motivo }`. `AG002` y cualquier otra se propagan, como en `aplicar_movimiento_agrupador`, y la API responde 500.

**Candados:** viaje (solo en modo embarque y si el origen tiene viaje) → origen (`for no key update`) → candado consultivo del correlativo → embarque nuevo y compras (`for update`). Es el orden global de las decisiones 94 y 126 y el de `importar_agrupadores`. El candado consultivo (`pg_advisory_xact_lock('agrupador_codigo:<tipo>')`, `0032:512`) es **global por tipo, no por mes**, y dura hasta el final de la transacción: **todas** las altas de paquetes (o de embarques) de la base, por cualquier camino, se ponen en fila detrás de un Partir en curso. La espera dura lo que tarda la función (tope de 2 s con 500 asignaciones, §10).

**Lo que no hace:** no calcula repartos de lotes ni pendientes. Los trae el plan, que arma TypeScript con la versión de M12 de cada línea (R6 de 08b). No toca `compra_embarque_validaciones`.

### 2.3 Diagrama

```
Mover OC (E1, sin migración)
  POST …/embarques/[id]/mover-oc ─► planMoverOc (TS) ─► aplicar_movimiento_agrupador({ operacion: 'pasar_pendientes', accion: 'mover_oc', causa, … })
                                                          origen ──(lo pendiente de las asignaciones activas de las OCs)──► destino [paquete]

Partir ingreso (E2, 08M1)
  POST …/embarques/[id]/partir ─► planPartir (TS, con un agrupador sintético «nuevo»)
                                 ─► embarque_partir
                                       ├─ candados: [viaje] ─► origen (revisión bajo candado)
                                       ├─ modo paquete:  guardar_paquete ─► fija el ingreso ─► aplicar_movimiento_agrupador('mover_a_paquete', 'partir_ingreso')
                                       └─ modo embarque: guardar_embarque ─────────────────► aplicar_movimiento_agrupador('pasar_pendientes', 'partir_ingreso')
                                    todo o nada (bloque propio: AG001 → { ok: false }; AG002 → 500)
```

### 2.4 Catálogos (zod, `src/lib/compras/agrupadores/tipos.ts`)

- `ACCIONES_AGRUPADOR_EVENTO` suma `mover_oc` y `partir_ingreso`, con su etiqueta en `ETIQUETA_ACCION_AGRUPADOR_EVENTO`: «OC movida a otro embarque» e «Ingreso partido».
- `MODOS_PARTIR = ["paquete", "embarque"] as const`.
- `MAX_OCS_MOVER = 200`: OCs por llamada. Las unidades de cada OC caben en `MAX_ITEMS_MOVIMIENTO = 2000` asignaciones, y si el total pasa de ese tope la respuesta es `409 demasiadas_asignaciones`. En `vector-two` el máximo real es 15 OCs y 181 asignaciones de una OC en un embarque (§2.5).
- Avisos nuevos en `AVISOS_AGRUPADOR`:
  - `validacion_caduca`: «La validación de 270101 contra Por recibir quedará desactualizada»;
  - `queda_lo_ingresado`: «En 270101 quedan 100 u de la OC 4502 que ya ingresaron (estimado)»;
  - `origen_sin_pendiente`: lleva `puede_cancelar` (lo calcula el servicio con el rol: admin, planner y gerente de compras sí; comprador no). Con `puede_cancelar`: «270101 queda sin nada por ingresar: ciérralo en Por cerrar o cancélalo si ya no existe». Sin él: «270101 queda sin nada por ingresar: ciérralo en Por cerrar o, si ya no existe, pídele al planner que lo cancele»;
  - `parte_todo`, con texto por modo. Modo paquete: «Estás partiendo todo lo pendiente al paquete nuevo: es lo mismo que cambiar el ingreso del embarque con «Fechas»». Modo embarque: «Estás pasando todo lo pendiente a un embarque nuevo y 270101 queda vacío. Si es el mismo contenedor con otra fecha, usa «Fechas» en vez de partir». En modo embarque va siempre junto con `origen_sin_pendiente`;
  - `sin_cambio_de_mes`: «Lo partido entra en el mismo mes: el flujo no cambia».
- Motivo nuevo `demasiadas_asignaciones` (409) en `MOTIVOS_FUNCION_AGRUPADOR`, `ESTADO_HTTP_ERROR_AGRUPADOR` y `MENSAJE_ERROR_AGRUPADOR`. Ningún otro motivo nuevo: se reutilizan `no_pertenece`, `sin_pendientes`, `sin_unidades`, `excede_pendiente`, `sigue_vencida`, `embarque_no_editable`, `max_entregas`, `reparto_sin_vector`, `plan_cambio`, `agrupador_cambio` y `compra_cambio`.
- **Detalle completo por rechazo** (M-4, ajustado). El rechazo de un plan puro gana un campo opcional `detalle_completo?: true`; `respuestaDeMotivo(motivo, detalle, detalleCompleto?)` usa el detalle como mensaje entero cuando viene marcado, igual que hoy con `MOTIVOS_DETALLE_COMPLETO`. `planMoverOc` y `planPartir` marcan así sus `no_pertenece`, `excede_pendiente` y `embarque_no_editable` (los textos de §3.4). **No se agregan esos motivos a `MOTIVOS_DETALLE_COMPLETO`**: los usan también «Quitar», «Mover a paquete» y «Mover paquete» con detalles cortos («Esa asignación no es de este embarque.»), y `tests/agrupadores.handlers.test.ts:673-674` exige que el `no_pertenece` de «Quitar» siga diciendo que el embarque cambió y se vuelve a leer. Los rechazos existentes no llevan el campo y sus mensajes no cambian.

### 2.5 Base real (`vector-two`)

**Cifras del revisor (2026-12-17, solo `SELECT`, agregadas):**

- 29 embarques: 25 de importación planificados, 2 locales planificados y 2 cancelados. Ninguno en tránsito ni recibido. 24 de los 25 de importación no tienen viaje.
- 0 paquetes, 0 recepciones, 0 cierres, 0 validaciones abiertas, 0 hitos confirmados. Nunca se usó un movimiento (`pasar_pendientes`, `mover_a_paquete` ni `mover_paquete`).
- Por embarque: como máximo 15 OCs (percentil 90: 13). La OC más grande tiene 181 asignaciones en un mismo embarque.
- Como máximo 1 entrega por línea. Ninguna OC está en dos embarques.
- 49 de las 75 compras no tienen `numero_oc` (44 de ellas confirmadas).
- `k'` = nov-2026. `agrupadores_desalineados()` = 0.

Consecuencias en la ficha: el diálogo de Partir pliega las OCs (§4.4, I-6); los textos no suponen OC (§3.4, M-11); el hito se prepara con datos de prueba (§6.2, M-10); el caso de recepciones vinculadas solo se prueba con fixtures (P12).

**Consultas que `datos` repite en la T1** (solo lectura; solo cifras agregadas, sin nombres ni códigos reales):

```sql
select estado, tipo, count(*) from public.compra_embarques group by 1, 2 order by 1, 2;
-- OCs por embarque (para dimensionar la lista del diálogo y MAX_OCS_MOVER)
select max(n), percentile_disc(0.9) within group (order by n) from (
  select a.embarque_id, count(distinct l.compra_id) n
    from public.compra_entrega_asignaciones a
    join public.compra_linea_entregas e on e.id = a.entrega_id
    join public.compra_lineas l on l.id = e.linea_id
   group by 1) x;
-- Asignaciones por embarque y por OC dentro de un embarque (frente a MAX_ITEMS_MOVIMIENTO)
select max(n) from (select embarque_id, count(*) n from public.compra_entrega_asignaciones group by 1) x;
-- Líneas cerca del tope de 24 entregas
select count(*) filter (where n >= 20), max(n) from (select linea_id, count(*) n from public.compra_linea_entregas group by 1) x;
-- Recepciones dirigidas (cierres de 08e) y paquetes con ingreso propio
select count(*) filter (where asignacion_id is not null), count(*) filter (where cierre_id is not null) from public.compra_linea_recepciones;
select count(*) filter (where fecha_ingreso_estimada is not null), count(*) from public.compra_paquetes where estado = 'abierto';
-- Validaciones abiertas (cuántas caducarían con un movimiento)
select count(*) from public.compra_embarque_validaciones where fin_at is null;
select count(*) from public.agrupadores_desalineados();   -- debe dar 0 antes y después de aplicar la 08M1
```

## 3. Contratos de API

Reglas comunes:

- cada handler empieza con `requireUser()`, que admite los cuatro roles y hace la comprobación de origen de SEG 1 (`403 origen_no_permitido`);
- datos solo con `supabaseAdmin()` desde el handler;
- `idDeRuta`, `leerConsulta(previsualizarQuerySchema)`, `leerCuerpo` y `ok({ … })`, de `src/lib/api/respuestas.ts`;
- ninguna escritura directa, solo `.rpc(` (la prueba estática de 08b cubre los archivos nuevos);
- `?previsualizar=1` devuelve la vista previa sin escribir nada, y tampoco consume códigos;
- el permiso de pantalla es el de `movimiento_entregas` (`GUARD_POR_ACCION`, `requireUser`), sin acción nueva.

### 3.1 Esquemas zod (`src/lib/compras/agrupadores/esquemas.ts`)

```ts
const causaObligatoria = causaFecha;                                  // CAUSAS_FECHA; obligatoria aquí (decisión 531)
export const moverOcSchema = z.strictObject({
  revision: revision("La revisión del embarque de origen"),
  compras: z.array(uuid("La OC")).min(1, "Elige al menos una OC.").max(MAX_OCS_MOVER, itemsMax("OC"))
    .refine((v) => new Set(v).size === v.length, "Hay una OC repetida."),
  embarque_destino_id: uuid("El embarque de destino"),
  revision_destino: revision("La revisión del embarque de destino"),
  paquete_destino_id: uuid("El paquete de destino").nullable(),
  causa: causaObligatoria,
  motivo: motivoObligatorio,                                          // 1 a 300
  huella_plan: huellaPlan,                                            // obligatoria al aplicar, siempre (la exige el servidor; M-6)
}, estricto);

/** El handler lo arma con el id de la ruta: el destino igual al origen es un cuerpo inválido (400), no un 404. */
export const moverOcSchemaPara = (idRuta: string) =>
  moverOcSchema.refine((c) => c.embarque_destino_id !== idRuta, { message: "Elige otro embarque: el destino es el mismo.", path: ["embarque_destino_id"] });

const itemPartir = z.strictObject({ asignacion_id: uuid("La asignación"), unidades: unidadesTope().positive("Las unidades deben ser mayores que cero.") }, estricto);
const itemsPartir = z.array(itemPartir).min(1, "Elige qué partir.").max(MAX_ITEMS_MOVIMIENTO, itemsMax("líneas"))
  .refine((v) => new Set(v.map((i) => i.asignacion_id)).size === v.length, "Hay una línea repetida.");

const paqueteNuevo = z.strictObject({
  codigo: codigoSchema, nombre, responsable_id: uuid("El responsable").nullable(),
  nota: textoOpcional("La nota", MAX_NOTA_PAQUETE),
  fecha_ingreso_stock: fechaIso,                                      // obligatoria: es lo que se parte
}, estricto);
const embarqueNuevo = z.strictObject({                               // sin tipo ni viaje_id: se heredan del origen (decisión 530)
  codigo: codigoSchema, nombre, responsable_id: uuid("El responsable").nullable(),
  referencia_logistica: textoOpcional("La referencia logística", MAX_REFERENCIA_LOGISTICA),
  puerto_embarque: textoOpcional("El puerto", MAX_PUERTO_EMBARQUE),
  origen: textoOpcional("El origen", MAX_ORIGEN_EMBARQUE),
  nota: textoOpcional("La nota", MAX_NOTA_EMBARQUE),
  fecha_salida_estimada: fechaOpcional(), fecha_puerto_estimada: fechaOpcional(),
  fecha_llegada_estimada: fechaIso,                                   // Ingreso CD, obligatoria
  fecha_inicio_operativo_estimada: fechaOpcional(), hora_inicio_operativo: horaSchema.nullable().optional(),
  fecha_ingreso_estimada: fechaOpcional(),                            // vacío = el día del Ingreso CD
}, estricto);

export const partirSchema = z.discriminatedUnion("modo", [
  z.strictObject({ modo: z.literal("paquete"), revision: revision("La revisión del embarque"), items: itemsPartir,
                   paquete: paqueteNuevo, causa: causaObligatoria, motivo: motivoObligatorio, huella_plan: huellaPlan }, estricto),
  z.strictObject({ modo: z.literal("embarque"), revision: revision("La revisión del embarque"), items: itemsPartir,
                   embarque: embarqueNuevo, causa: causaObligatoria, motivo: motivoObligatorio, huella_plan: huellaPlan }, estricto),
], "Elige cómo partir: en el mismo contenedor o en otro.");
```

Los nombres de los campos del embarque nuevo son los de `embarqueBase` (`fecha_llegada_estimada` = Ingreso CD, etc.) para que el diálogo reutilice `ModalEmbarque` sin traducir nada.

### 3.2 Tipos (`src/lib/compras/agrupadores/tipos-api.ts`)

```ts
/** Una OC en la vista previa de Mover o Partir. `rotulo` = «OC 4501» o «C-000204» si no tiene OC (rotuloOc, M-11). */
type OcMovidaApi = { compra_id: string; numero: string; numero_oc: string | null; rotulo: string; proveedor: string; estado: EstadoCompra;
  lineas: number; unidades_mueven: number; unidades_quedan: number; quedan_estimadas: boolean;
  meses_antes: Mes[]; mes_despues: Mes; paquetes_antes: string[] };
type EfectoTarjetaApi = { embarque_id: string | null /* null = el nuevo */; codigo: string | null /* null = «se numera al aplicar» */;
  por_ingresar_antes: number; por_ingresar_despues: number; por_mes_despues: { mes: Mes; unidades: number }[];
  validacion_caduca: boolean };

export type VistaMoverOcApi = PlanMovimientoApi & {
  destino: { id: string; codigo: string; nombre: string; tipo: TipoEmbarque; viaje: string | null; paquete: string | null; mes: Mes };
  ocs: OcMovidaApi[];
  efecto: EfectoTarjetaApi[];                                         // origen y destino
};
export type VistaPartirApi = PlanMovimientoApi & {
  modo: ModoPartir;
  nuevo: { tipo: "paquete" | "embarque"; codigo: string | null; nombre: string;
           fecha_ingreso: string; ingreso_ajustado_desde: string | null; mes: Mes;
           ingreso_cd?: string; tipo_embarque?: TipoEmbarque; viaje?: string | null };
  ocs: OcMovidaApi[];
  efecto: EfectoTarjetaApi[];
};
export type RespuestaPartirApi = RespuestaMovimientoApi & { creado: { tipo: "paquete" | "embarque"; id: string; codigo: string } };

// Cambio en un tipo existente (M-5):
export type OpcionPaqueteApi = { id: string; embarque_id: string; codigo: string; nombre: string; estado: EstadoPaquete;
  periodo_ingreso: Mes | null /* null = entra con su embarque */ };
```

`RespuestaMovimientoApi` no cambia de forma:

- `embarque` es el detalle del origen (el de la ruta);
- `embarques_tocados` lleva el destino, o el embarque nuevo, con su **id real**, su código y su revisión (R-21). En modo paquete no hay otro embarque tocado: va vacío;
- `compras` son solo las compras tocadas.

### 3.3 Rutas

| Ruta | Método | Guard | Cuerpo | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/compras/embarques/[id]/mover-oc` (nueva) | POST | `requireUser` | `moverOcSchemaPara(id)`; `?previsualizar=1` | `VistaMoverOcApi` · `RespuestaMovimientoApi` | `400` cuerpo inválido, también destino = origen («Elige otro embarque: el destino es el mismo.»); `401`; `403 origen_no_permitido`; `404 no_encontrado` (origen o destino), `no_pertenece` (una OC sin mercadería activa en el origen, o un paquete que no es del destino); `409` `embarque_no_editable` (origen cancelado; destino que no está planificado ni en tránsito), `sin_pendientes`, `max_entregas`, `reparto_sin_vector`, `demasiadas_asignaciones`, `agrupador_cambio`, `compra_cambio`, `plan_cambio` (también sin `huella_plan` al aplicar), `motivo_requerido`, `causa_requerida`, `paquete_de_otro_embarque` |
| `/api/compras/embarques/[id]/partir` (nueva) | POST | `requireUser` | `partirSchema`; `?previsualizar=1` | `VistaPartirApi` · `RespuestaPartirApi` | `400`; `401`; `403 origen_no_permitido`; `404 no_encontrado`, `no_pertenece` (asignación de otro embarque); `409` `embarque_no_editable` (origen que no está planificado ni en tránsito), `compra_no_asignable` (asignación histórica), `excede_pendiente`, `sin_unidades`, `sigue_vencida` (mes nuevo `≤ k'`), `salida_despues_de_llegada`, `puerto_en_local`, `hora_sin_fecha`, `viaje_cancelado`, `codigo_duplicado`, `codigo_invalido`, `correlativo_agotado`, `responsable_no_asignable`, `max_entregas`, `reparto_sin_vector`, `agrupador_cambio`, `compra_cambio`, `plan_cambio` (también sin `huella_plan` al aplicar) |
| `/api/compras/agrupadores/opciones` (cambia) | GET | `requireUser` (sin cambio) | — | `OpcionesAgrupadoresApi` con `paquetes[].periodo_ingreso` y `embarques[].origen` llenos | Sin cambio. No gana parámetros de búsqueda: el diálogo busca en el cliente (la lista completa es de decenas de embarques) |

### 3.4 Mensajes en español (en `MENSAJE_ERROR_AGRUPADOR` o en el `detalle` marcado como completo)

Todos los textos que nombran una compra usan **`rotuloOc(compra)`**, función pura nueva en `movimiento.ts`: «OC 4501» si tiene `numero_oc`, o el número interno («C-000204») si no. Hoy el 65 % de las compras no tiene OC (§2.5).

| Caso | Texto |
|---|---|
| OC que no está en el origen | «La OC 4509 no tiene mercadería por ingresar en el embarque 270101.» / «La compra C-000204 no tiene…» |
| Destino = origen (400) | «Elige otro embarque: el destino es el mismo.» |
| Destino cancelado o recibido | «El embarque 261104 ya está recibido: elige uno planificado o en tránsito.» |
| Origen cancelado (mover) | «El embarque 261103 está cancelado: usa «Quitar del embarque» y después «Agregar compras» en el otro.» |
| Nada pendiente | «Esas OCs ya ingresaron todo: no hay nada que mover.» |
| Unidades de más (partir) | «La línea DENIM de la OC 4501 tiene 400 u por ingresar; pediste 450.» |
| Mes cerrado (partir) | El de `sigue_vencida`: «La fecha nueva cae en un mes ya cargado: elige una a partir del primer día del periodo actual.» |
| 25 entregas | «La línea DENIM de la OC 4501 llegaría a 25 entregas: el máximo es 24.» |
| Demasiadas asignaciones | «Son más de 2000 líneas por mover: hazlo en dos tandas.» |
| Plan cambió | El de `plan_cambio`: «Revisa la vista previa: el plan cambió.» |

### 3.5 Lógica pura (`src/lib/compras/agrupadores/movimiento.ts`)

**`planPasarPendientes` se generaliza** sin cambiar su comportamiento actual:

- `items?: { id: string; unidades?: number }[]` reemplaza a `asignaciones?: string[]` (un id suelto equivale a `{ id }`, que mueve todo lo pendiente);
- `accion?` (por defecto `pasar_pendientes`) y `causa?`;
- `destinoSintetico?: EmbarqueRegistro`, para Partir en modo embarque;
- `resumen?`, para que Partir ponga el suyo (paso 6 de §2.2).

**`planMoverAPaquete` se generaliza** (I-1) sin cambiar su comportamiento actual:

- `accion?` (por defecto `mover_a_paquete`);
- `causa?`: si viene, **se conserva siempre** en el plan, aunque ningún movimiento cambie de mes (hoy se descarta en ese caso, `movimiento.ts:857`; sin `accion` explícita sigue igual que hoy);
- `paqueteSintetico?: PaqueteRegistro`, que se agrega al índice antes de `paqueteDelEmbarque`;
- `vetoVinculadas?: boolean` (por defecto `true`, el comportamiento de hoy, `movimiento.ts:843-845`). Con `false` no rechaza `asignacion_con_recepciones`: quien llama garantiza que solo mueve lo pendiente;
- `resumen?`, como arriba.

Las pruebas de 08b para pasar pendientes y mover a paquete siguen en verde sin tocarlas.

**`planMoverOc(entrada, ctx)`**, con `entrada = { embarque_id, revision, compras, embarque_destino_id, revision_destino, paquete_destino_id, causa, motivo, validaciones_abiertas, puede_cancelar }`:

1. Comprueba origen y destino vigentes, como `planPasarPendientes`. Destino ≠ origen (defensa; la API ya lo rechaza con `400`). Origen en `planificado`, `en_transito` o `recibido`; destino en curso (`embarqueAdmiteComoDestino`).
2. **Deriva las asignaciones**: todas las del origen cuya compra está en `compras`, en cualquier paquete del origen o sin paquete. Excluye las históricas (aviso `asignaciones_historicas` si las hay). Una compra sin ninguna asignación activa en el origen da `no_pertenece` con su `rotuloOc` (detalle completo). **La OC entera se garantiza aquí**: el cliente no manda asignaciones ni unidades.
3. Por cada asignación mueve su `pendiente` (`pendientesPorAsignacion`). Las que tienen 0 se saltan. Si una OC elegida no tiene nada pendiente, se avisa; si ninguna lo tiene, `sin_pendientes`. Lo que queda en el origen (dirigido o estimado) da el aviso `queda_lo_ingresado`, con `quedan_estimadas` si salió del FIFO.
4. Si son más de `MAX_ITEMS_MOVIMIENTO` asignaciones, `demasiadas_asignaciones`.
5. Delega en `planPasarPendientes` con `items`, `accion = 'mover_oc'` y `causa`. Así hereda la fusión, los repartos (R6), la I2, `max_entregas` y los avisos `viaje_distinto`, `viaje_cerrado`, `cambia_temporada`, `entregas_fusionadas`, `fecha_en_mes_cerrado` y `llegada_antes_de_compra`.
6. Suma los avisos `validacion_caduca` (por cada embarque del plan con una validación abierta, sea vigente o no; `validaciones_abiertas: string[]` son los ids de embarque que lee el servicio) y `origen_sin_pendiente` (con `puede_cancelar`), y arma `ocs` y `efecto`. **El efecto se calcula sobre el contexto simulado** (M-9): se aplican los movimientos del plan a una copia del contexto y se recalculan `pendientesPorParte` e `ingresoDeEmbarque` de `tarjetas.ts`, nunca restando lo movido. Así, si al mover a un mes anterior el FIFO de una recepción heredada pasa a cargar la parte movida, el origen muestra de nuevo el pendiente que le corresponde, igual que la tarjeta después de aplicar (R-20).

**`planPartir(entrada, ctx, kPrima)`**, con `entrada = { embarque_id, revision, modo, items, paquete | embarque, causa, motivo, validaciones_abiertas, puede_cancelar }`:

1. Origen vigente y en curso. Cada ítem es una asignación del origen (`no_pertenece`), no histórica (`compra_no_asignable`) y con `0 < unidades ≤ pendiente` (`excede_pendiente`, con la línea en el detalle completo). Total > 0 (`sin_unidades`). **No se aplica el veto por recepciones vinculadas** (I-2): como `pendiente ≤ unidades − vinculadas`, partir como máximo lo pendiente ya deja en el origen todo lo vinculado, y `agrupador_mover_entregas` lo vuelve a comprobar (`0050:796`). Así, (a) y (b) tratan igual una asignación cerrada en parte. Si se parte todo lo pendiente del origen, aviso `parte_todo` (con el texto del modo) y, en modo embarque, también `origen_sin_pendiente`.
2. **Agrupador sintético** con id `ID_AGRUPADOR_NUEVO = "nuevo"` (constante exportada; es el mismo marcador que lee `embarque_partir`):
   - **modo paquete**: `PaqueteRegistro { id: "nuevo", embarque_id: origen, estado: "abierto", fecha_ingreso_estimada, periodo_ingreso }`. La fecha se ajusta al piso con la regla de 08b-1b §2.5 (`pisoDePaquete`, aviso `ingreso_paquete_ajustado`, `ingreso_ajustado_desde`);
   - **modo embarque**: `EmbarqueRegistro { id: "nuevo", revision: 0, estado: "planificado", tipo y viaje_id del origen, fechas del cuerpo, periodo_llegada: periodoLlegada(null, ingreso, ingresoCd) }`. Las mismas reglas que la función: Zarpe ≤ Ingreso CD (`salida_despues_de_llegada`), Arribo en un local (`puerto_en_local`), hora sin fecha (`hora_sin_fecha`). Un ingreso al stock fijado antes del Ingreso CD avisa `orden_de_fechas`, como en el alta.
3. **Mes nuevo** = `mesDeDestino(sintético)`. Si es `≤ kPrima`, `sigue_vencida` (decisión 533). Si es igual al mes actual de **todas** las asignaciones partidas, aviso `sin_cambio_de_mes`: se crea el paquete o el embarque, **las entregas no cambian de mes y las asignaciones sí pasan al agrupador nuevo** (el plan tiene movimientos; M-1).
4. Movimientos `{ asignacion_id, entrega_id, linea_id, compra_id, unidades, destino: { periodo: mesNuevo, embarque_id, paquete_id } }`:
   - modo paquete: `embarque_id` = el origen y `paquete_id = "nuevo"`; delega en `planMoverAPaquete` con `paqueteSintetico`, `accion = 'partir_ingreso'`, `causa`, `vetoVinculadas: false` y `resumen`;
   - modo embarque: `embarque_id = "nuevo"` y `paquete_id` nulo; delega en `planPasarPendientes` con `destinoSintetico`, `accion = 'partir_ingreso'`, `causa` y `resumen`.
5. Suma `validacion_caduca` (solo el origen) y arma `nuevo`, `ocs` y `efecto` (el nuevo, con `embarque_id: null` y `codigo: null`), con el efecto sobre el contexto simulado, como Mover.
6. **Huella**: `huella_plan = sha256Hex(huellaPlan(vista) + "|" + json estable de { modo, mes, fecha_ingreso, ingreso_cd?, nombre })`. Si alguien cambia la fecha o el modo después de ver la vista previa, la huella ya no coincide.
7. **Plan de la función**: `{ modo, embarque_origen: { id, revision }, nuevo: <campos para guardar_*>, movimiento: plan.aplicable }`. El `aplicable` ya trae `"nuevo"` en los destinos, `accion = 'partir_ingreso'`, la `causa` y, en modo embarque, `{ id: "nuevo", revision: 0 }` en `embarques`.

Las funciones son puras y deterministas, sin I/O, y no importan `src/lib/flujo/**` (regla de 08b §8).

### 3.6 Servicio (`src/lib/compras/agrupadores/servicio.ts`)

- **`ejecutar` gana dos parámetros con valores por defecto**, así nada de lo actual cambia:
  - `aplicar`: por defecto `rpcAplicarMovimientoAgrupador`;
  - `exigirHuella: "nunca" | "si_cambia_mes" | "siempre"`, que reemplaza al booleano `huellaSiCambiaMes` (`false` → `"nunca"`, `true` → `"si_cambia_mes"`). Con `"siempre"`, aplicar sin `huella_plan` o con una distinta de la recalculada da `409 plan_cambio` sin escribir.
- `moverOc(d, usuario, id, cuerpo, { previsualizar, huella_plan })` → `ejecutar` con `planMoverOc` y `exigirHuella: "siempre"` (M-6: la pantalla siempre previsualiza, y una OC no se mueve sin que el usuario la haya visto). Semillas: el origen y el destino. Lee además `leerValidacionesAbiertas` (ya existe, 08f) en paralelo con `contextoDe`: una lectura fija más, solo para el aviso `validacion_caduca`. `puede_cancelar` sale del rol del usuario (`GUARD_POR_ACCION.cancelar`).
- `partirEmbarque(d, usuario, id, cuerpo, { previsualizar, huella_plan })` → `ejecutar` con `planPartir` (usa el `k_prima` que `contextoDe` ya lee, y `leerValidacionesAbiertas`, como Mover), `aplicar = rpcEmbarquePartir` y `exigirHuella: "siempre"`, porque crea un agrupador aunque no mueva meses.
- **Reintento** (R19 de 08b, sin cambios): si la función responde `compra_cambio`, se relee, se rehace el plan con las revisiones vigentes y se reintenta una sola vez si la huella nueva es idéntica; si no, `409 plan_cambio`. En Partir el reintento vuelve a crear el agrupador, porque el intento anterior se deshizo entero, código incluido. La revisión del embarque nunca se refresca (`agrupador_cambio`).
- `consultas.ts` suma `rpcEmbarquePartir(d, { plan, actor })`, que es el único lugar que la llama.
- **`respuestaDeAplicado` sustituye el marcador** (I-3). Recibe opcionalmente `creado` (lo que devolvió `embarque_partir`). Antes de armar `embarques_tocados`, cambia el id `"nuevo"` de `plan.aplicable.embarques` por `creado.id`, toma el código de `creado.codigo` y la revisión del mapa de `resultado.embarques` (o de `creado.revision`). Nunca devuelve `"nuevo"` ni el código «—». En Partir agrega `creado` a la respuesta. Para Mover y las operaciones de hoy no cambia nada (no traen `creado`).

## 4. Pantallas

Kit de Vector2: `Modal`, `Field`, `Select`, `Textarea`, `Checkbox`, `CampoBusqueda`, `Badge`, `Alert`, `DataTable`, `Button`. Formato `es-PE`, fechas cortas de UX 7 («20-ene-27») y meses «ene-2027». En 390 px sin scroll horizontal, con objetivos táctiles de 44 px. Lenguaje llano, sin códigos de módulo. Las compras se nombran con `rotuloOc`.

### 4.1 Tarjeta de embarque (Compras › Viajes y embarques › Embarques)

- **Botón «Mover o partir…»** (secundario, `tamano="sm"`, con `relative z-10` para quedar sobre el enlace estirado de la tarjeta), en el pie, a la derecha de la marca de validación. Se ve si el embarque tiene algo por ingresar o en borrador (`ingreso.por_ingresar + ingreso.borrador > 0`) y su estado lo permite (`planificado`, `en_transito` o, solo para mover, `recibido`). No se ve en cancelados ni en la tarjeta «Sin embarque».
- **Por qué un botón y no un menú desplegable** (decisión 536): el kit no tiene menú y un menú dentro de una tarjeta que es un enlace complica la accesibilidad (foco, Escape, lector de pantalla). El botón abre un `Modal` chico, el **selector** «¿Qué quieres hacer con el embarque 270101?», con tres opciones grandes:
  - **Mover OC a otro embarque…**;
  - **Partir ingreso…** (deshabilitada, con la razón, si el embarque está recibido);
  - **Abrir el detalle**.
- Al elegir una de las dos primeras, la pantalla lee el detalle del embarque (`GET /api/compras/embarques/[id]`, la misma lectura del detalle) y abre el diálogo correspondiente sin salir de la lista. Al aplicar, recarga las tarjetas: el origen, el destino y el embarque nuevo cambian sus cifras y su banda de color de UX 12, que sigue al mes de ingreso.

### 4.2 Detalle del embarque

- **Cabecera**: **un solo botón nuevo, «Mover o partir…»**, junto a «Agregar compras» y «Pasar pendientes a…», con las mismas condiciones de §4.1. Abre el mismo selector de §4.1, sin la opción «Abrir el detalle». Así la cabecera pasa de 9 a 10 botones, no a 11 (I-6).
- **Barra de selección de la tabla de asignaciones** (cuando hay filas marcadas): **un botón «Mover o partir…»** que abre el mismo selector con la selección cargada:
  - «Mover OC…» llega con las OCs de las filas marcadas ya elegidas y el diálogo lo dice: «Se mueve la OC entera, también sus líneas en otros paquetes de este embarque»;
  - «Partir ingreso…» llega con esas líneas desplegadas y su pendiente ya cargado.
- **Historial**: los eventos `mover_oc` y `partir_ingreso` salen con su etiqueta, su causa, su motivo y su resumen (p. ej. «OC 4501 (1.600 u) de ene-2027 a feb-2027 · Embarque 270201» o «Ingreso partido: 650 u al paquete 270102 «Tanda 2», entra el 10-mar-27»), en el origen y en el destino o el embarque nuevo. El paquete nuevo muestra su evento «creado»; «Ingreso partido» se ve en el historial del embarque (M-3).

### 4.3 Diálogo «Mover OC a otro embarque»

Al abrirse, **vuelve a leer** `GET /api/compras/agrupadores/opciones` (M-5): la `revision_destino` de una lectura vieja daría `agrupador_cambio`, que no se reintenta.

1. **OCs del embarque** (una fila por OC; en 390 px, una tarjeta por OC; como máximo unas 15 en la base real):
   - columnas: casilla · OC (`rotuloOc`; si no tiene OC, «C-000204 · sin OC») · proveedor · líneas · **por ingresar** · ya ingresado (con «est.» si es estimado) · mes o meses de ingreso · paquete o paquetes · «Borrador (no cuenta)» si aplica;
   - «Marcar todas» y total marcado: «2 OCs · 1.800 u por ingresar»;
   - las OCs sin nada pendiente salen deshabilitadas con «Ya ingresó todo»;
   - las históricas (compra recibida o cancelada) no salen.
2. **Embarque de destino**: `CampoBusqueda` que **filtra en el cliente** la lista de opciones por código, nombre, origen, viaje y mes. Solo ofrece embarques `planificado` o `en_transito`, distintos del origen, **ordenados por mes de ingreso ascendente** (la API los da descendentes; el diálogo los reordena). Cada opción dice «Embarque 270201 · Contenedor Sur · entra feb-2027 · Importación · Viaje 260901 (cerrado)». **Paquete de destino** (opcional): «Sin paquete» por defecto y los paquetes abiertos del destino con su mes (`periodo_ingreso`, o el del embarque si es nulo): «P270201 · Tanda única · entra mar-2027».
3. **Causa** (`Select` con `CAUSAS_FECHA`, obligatoria) y **Motivo** (`Textarea`, 1 a 300, obligatorio).
4. **Vista previa** (la pide sola cuando hay OC, destino, causa y motivo; o con el botón «Ver vista previa»):
   - titular: «Pasan **1.600 u** de **1 OC** (2 líneas) de ene-2027 a feb-2027 al embarque 270201»;
   - tabla por OC: mueve, queda, de → a;
   - **efecto en las tarjetas**: «270101: por ingresar 1.800 → 200 u · 270201: 300 → 1.900 u»;
   - avisos en un `Alert`, uno por línea (`viaje_distinto`, `viaje_cerrado`, `cambia_temporada`, `entregas_fusionadas`, `fecha_en_mes_cerrado`, `llegada_antes_de_compra`, `queda_lo_ingresado`, `validacion_caduca`, `origen_sin_pendiente`, `asignaciones_historicas`).
5. **[Mover 1 OC]**, que solo se habilita con una vista previa vigente y se desactiva al primer clic. Éxito: «OC 4501 movida al embarque 270201.» Ante `409` se muestra el mensaje y se recarga el detalle; ante `plan_cambio`, se vuelve a pedir la vista previa.

**Validaciones en pantalla** (con el foco al error, decisión de UX 10):

- «Elige al menos una OC»;
- «Elige el embarque de destino»;
- «Elige la causa»;
- «Escribe el motivo».

El botón principal queda deshabilitado con la pista de qué falta, como en `DialogoPasarPendientes`.

### 4.4 Diálogo «Partir ingreso»

1. **La pregunta** (obligatoria, dos tarjetas de radio):
   - **«Mismo contenedor: una parte entra al stock más tarde»**: «Se crea un paquete con su propia fecha de ingreso al stock; el contenedor y sus fechas no cambian»;
   - **«Una parte viaja en otro contenedor»**: «Se crea un embarque nuevo con sus fechas; la parte elegida pasa a él».
2. **Qué se parte** (I-6; decisión 527): las líneas por ingresar agrupadas por OC, pensado para OCs de cientos de líneas.
   - **Cada OC empieza plegada**, en una fila: casilla «Toda la OC» · `rotuloOc` · proveedor · líneas · por ingresar · mes o meses. Marcar «Toda la OC» parte todo su pendiente: es la forma por defecto.
   - **«Elegir líneas…»** despliega la OC. Cada línea muestra GML, marca o agrupación, paquete actual, mes actual, por ingresar y el campo **«Unidades a partir»** (entero entre 0 y el pendiente, vacío = 0). Al editar una línea, «Toda la OC» pasa a «En parte».
   - **Buscador** (`CampoBusqueda`) por GML o marca dentro del diálogo: filtra las líneas y despliega las OCs que tienen coincidencias.
   - **Total fijo abajo** (siempre visible, también en 390 px): «Partes 650 u de 2 OCs; quedan 1.150 u en ene-2027».
   - Las líneas de borradores salen marcadas «Borrador».
   - Si se llegó desde «Partir estas líneas», esas OCs vienen desplegadas con las líneas marcadas cargadas.
3. **Datos del paquete nuevo** (caso a):
   - Nombre (propuesto «Tanda 2», con el número que siga a los paquetes del embarque);
   - **Fecha de ingreso al stock** (obligatoria; el selector no ofrece días antes del Ingreso CD del embarque; la ayuda dice «Desde el 20-ene-27, cuando llega al CD»);
   - Responsable (opcional, «hereda del embarque»);
   - Nota.
4. **Datos del embarque nuevo** (caso b), con los campos y textos de `ModalEmbarque`:
   - **Tipo y viaje** heredados del origen, solo lectura: «Importación · Viaje 261001 · Feria Sur» (o «Importación · sin viaje»);
   - Nombre (propuesto «Contenedor Norte · parte 2»);
   - Código (vacío = «se numera al aplicar»);
   - **Ingreso CD** (obligatorio; propuesto el del origen);
   - Ingreso al stock (vacío = el día del Ingreso CD);
   - Zarpe y Arribo, propuestos los del origen (Arribo oculto si es local);
   - Inicio operativo (vacío);
   - Origen y Puerto (propuestos los del origen);
   - Referencia logística (vacía: es otro contenedor);
   - Responsable: se propone el responsable propio del origen **solo si está en `asignables`** de las opciones (M-8); si no, «hereda del viaje»;
   - Nota.
   - Nace **planificado** (decisión 530). Si ya zarpó, se confirma después con «Fechas».
5. **Causa** y **Motivo**, obligatorios.
6. **Vista previa**:
   - titular: «Paquete nuevo «Tanda 2» · entra el **10-mar-27** (mar-2027): **650 u** de 2 OCs pasan de ene-2027 a mar-2027; quedan 1.150 u en ene-2027», o «Embarque nuevo (se numera al aplicar) «Contenedor Norte · parte 2» · Ingreso CD 05-feb-27 · entra feb-2027: 300 u…»;
   - si la fecha se ajustó al piso: «Pediste el 05-ene-27, pero el embarque llega al CD el 20-ene-27: queda el 20-ene-27»;
   - tabla por OC, efecto en las tarjetas y avisos;
   - si se parte todo lo pendiente (M-7): el `Alert` destaca `parte_todo`. En modo paquete sugiere «Fechas». En modo embarque dice que el origen queda vacío, sugiere «Fechas» si es el mismo contenedor y, para el comprador, termina con «pídele al planner que lo cancele si ya no existe».
7. **[Partir 650 u]**, solo con vista previa vigente. Éxito: «Ingreso partido: 650 u al paquete 270102 «Tanda 2» (mar-2027).» o «Ingreso partido: 300 u al embarque nuevo 270202.» El embarque nuevo sale en la lista de tarjetas.

**Validaciones en pantalla**:

- «Elige cómo partir»;
- «Indica cuántas unidades partir»;
- «La línea … tiene 400 u por ingresar» (el máximo del campo);
- «Indica la fecha de ingreso al stock» o «Indica la fecha de ingreso al CD»;
- «El zarpe no puede ser posterior al ingreso al CD»;
- «Elige un mes posterior a nov-2026: ese ya está cargado» (con `k'`);
- «Elige la causa» y «Escribe el motivo».

### 4.5 Qué ve cada rol

| Acción | admin | planner | gerente de compras | comprador |
|---|:-:|:-:|:-:|:-:|
| Ver «Mover o partir…» y aplicar Mover OC y Partir ingreso | ✓ | ✓ | ✓ | ✓ |
| Cancelar el origen que quedó vacío (sigue como hoy, `requirePlanner`) | ✓ | ✓ | ✓ | — (el aviso le dice que se lo pida al planner) |
| Validar de nuevo los embarques tocados (08f) | ✓ | ✓ | ✓ | — |

El comprador mueve y parte cualquier embarque, sea o no su responsable: el permiso es por rol (decisión 92) y «Mis embarques» es solo un filtro.

## 5. Reglas de negocio (cada una con su prueba en vitest; las de SQL, también en el humo)

| # | Regla |
|---|---|
| R-1 | **OC entera.** `planMoverOc` mueve todas las asignaciones activas del origen de cada OC elegida (en cualquier paquete o sin paquete) y ninguna de otra OC. El cuerpo no admite asignaciones ni unidades (`strictObject`) |
| R-2 | Mover lleva, de cada asignación, exactamente su `pendiente` (`pendientesPorAsignacion`). `Σ unidades_mueven` = Σ pendiente de las OCs elegidas en el origen |
| R-3 | Partir lleva exactamente las unidades pedidas por asignación, con `0 < u ≤ pendiente`. La API rechaza 0 o una lista vacía con `400` (zod); la regla pura devuelve `sin_unidades` si le llega un total 0 |
| R-4 | **Lo ingresado no se mueve.** Mover y Partir solo llevan lo pendiente, y `pendiente ≤ unidades − vinculadas`, así que las recepciones dirigidas (cierres de 08e, y de 08b-2 cuando exista) se quedan con su asignación en el origen; lo estimado por FIFO también se queda, rotulado «est.». La base es la segunda barrera: `agrupador_mover_entregas` rechaza dejar menos que lo vinculado (`asignacion_con_recepciones`). Partir (a) **no** hereda el veto de `planMoverAPaquete` a toda asignación con recepciones: (a) y (b) aceptan y rechazan lo mismo (caso P12) |
| R-5 | **Mes del flujo**: toda unidad movida o partida queda en `mesDeDestino` de su destino (embarque con su `periodo_llegada`, o paquete con su ingreso propio). Lo que queda en el origen no cambia de mes. I2 generalizada sobre los embarques del plan, en TS y en SQL |
| R-6 | Las invariantes de 08b siguen intactas: `Σ entregas = unidades` por línea (I3), `Σ asignaciones ≤ entrega` (I1), fusión de entregas por `(línea, mes)` y de asignaciones por `(entrega, embarque, paquete)`, como máximo 24 entregas por línea (`max_entregas`) y, en los lotes, repartos de origen y destino con la misma versión de M12 y la temporada del mes (`reparto_sin_vector`) |
| R-7 | Destino de Mover: embarque `planificado` o `en_transito`, distinto del origen (`400` si es el mismo), y su paquete abierto si se elige uno. Origen de Mover: `planificado`, `en_transito` o `recibido`; cancelado → `embarque_no_editable` |
| R-8 | Origen de Partir: `planificado` o `en_transito` |
| R-9 | Partir crea **siempre** un agrupador nuevo. Modo paquete: paquete del origen con `fecha_ingreso_estimada ≥ piso` (ajustado con aviso, nunca rechazado; I9). Modo embarque: embarque `planificado`, con el `tipo` y el `viaje_id` del origen y su propio código `aamm##` (el mes del Ingreso CD) |
| R-10 | **Atomicidad**: si cualquier paso de `embarque_partir` falla, no queda el agrupador creado, ni su evento `crear`, ni su código (el siguiente alta recibe el mismo correlativo, porque es el máximo más uno, sin secuencia), ni la fecha del paquete, ni entregas o asignaciones a medias |
| R-11 | Meses cerrados: Partir a un mes `≤ k'` da `sigue_vencida`. Mover a un destino con mes `≤ k'` se permite con el aviso `fecha_en_mes_cerrado`, y lo movido aparece en «Por cerrar» |
| R-12 | Toda operación aplicada sube la `revision` de cada embarque del plan, así que **su validación de 08f queda desactualizada** por revisión, sin escribir en `compra_embarque_validaciones`. La vista previa avisa `validacion_caduca` por cada embarque con una validación abierta |
| R-13 | Eventos: uno `mover_oc` o `partir_ingreso` por embarque del plan en `compra_agrupador_eventos`, con causa, motivo, resumen y la foto antes y después. Partir deja antes el `crear` del agrupador nuevo. Cada compra cuyas entregas o asignaciones cambiaron sube su revisión y deja su evento en `compra_eventos` (I5): `mover_entregas` en Mover y en Partir (b), `asignar_agrupador` en Partir (a) |
| R-14 | Concurrencia: revisión de los embarques (`agrupador_cambio`, sin reintento), revisión de todas las compras con asignaciones activas en los embarques del plan (`compra_cambio`, con un reintento solo si la huella es idéntica; si no, `plan_cambio`). La huella de Partir cubre modo, fecha, mes, Ingreso CD y **todos** los datos del agrupador nuevo (código, nombre, fechas, Zarpe, Arribo, hora, responsable, nota, origen, puerto y referencia; §13.3) |
| R-15 | `huella_plan` obligatoria al aplicar **siempre**, en Mover y en Partir. Sin ella, o distinta, `409 plan_cambio` sin escribir |
| R-16 | Permisos: las dos rutas son `requireUser` (los cuatro roles); sin sesión, `401`; con un origen ajeno, `403 origen_no_permitido`. Ninguna escritura directa: solo `.rpc(` |
| R-17 | El viaje de la compra **no cambia** al moverla a un embarque de otro viaje o a uno local (aviso `viaje_distinto`; si el destino es de un viaje cerrado, también `viaje_cerrado`). El tipo del destino (local o importación) no se valida ni se avisa |
| R-18 | El origen que queda sin nada por ingresar **no se cancela ni se cierra solo**: aviso `origen_sin_pendiente`, también en Partir (b) con todo lo pendiente. Para el comprador el aviso dice que se lo pida al planner; cancelar sigue siendo `requirePlanner` |
| R-19 | `embarque_partir` rechaza con `AG002` un plan mal formado: modo y operación que no se corresponden, `accion` distinta de `partir_ingreso`, un destino sin el marcador o con otro id, `tipo` o `viaje_id` en `nuevo`, `movimientos` vacío, o un marcador que queda después de sustituir. Un Partir con el mismo mes **no** tiene `movimientos` vacío (las asignaciones cambian de agrupador) y no da `AG002` |
| R-20 | La vista previa nunca escribe nada (tampoco consume códigos) y el efecto en las tarjetas coincide con lo que muestran las tarjetas después de aplicar: se calcula con `pendientesPorParte` sobre el contexto simulado, también cuando el FIFO de una recepción heredada cambia de parte |
| R-21 | La respuesta de Partir (b) lleva en `embarques_tocados` y en `creado` el **id real** y el código del embarque nuevo; nunca `"nuevo"` ni «—» |
| R-22 | **Orden de candados** de `embarque_partir`: viaje del origen (modo embarque) → origen (revisión comparada bajo candado) → candado consultivo del correlativo → embarque nuevo y compras. Un Partir (b) y un `importar_agrupadores` que toca el mismo embarque y crea un embarque sin código, en paralelo, no se interbloquean: uno espera al otro |
| R-23 | La **causa** de Mover y Partir queda guardada en el evento del agrupador, también cuando no cambia el mes (Partir con el mismo mes). Ni Mover ni Partir **suman** al contador de reprogramaciones de 08b-1b (`agrupador_hitos_resumen`): no cambian las fechas del contenedor ni un ingreso de paquete que ya tenía valor (decisión 531) |
| R-24 | Los rechazos de `planMoverOc` y `planPartir` con detalle (`no_pertenece`, `excede_pendiente`, `embarque_no_editable`) llegan con su texto completo de §3.4; los mismos motivos en las operaciones de hoy conservan su mensaje actual |

### 5.1 Casos sintéticos (`tests/agrupadores.fixture.ts`, ampliado; `k' = nov-2026`; hoy 16-dic-2026)

**Agrupadores**:

- **Viaje 261001** «Feria Sur · oct-2026», abierto (C1). **Viaje 260901**, cerrado.
- **Embarque 270101** «Contenedor Norte»: importación, viaje 261001, `en_transito`, Ingreso CD 20-ene-2027 sin ingreso fijado (mes ene-2027). Paquete **P270101** «Cajas grandes», sin ingreso propio. **Validado** por P (vigente).
- **Embarque 270201** «Contenedor Sur»: importación, viaje 260901 (cerrado), `planificado`, Ingreso CD 12-feb-2027. Paquete **P270201** «Tanda única», con ingreso propio el 03-mar-2027.
- **Embarque 270102** «Camión Lima»: local, sin viaje, `planificado`, Ingreso CD 15-ene-2027.
- **Embarque 261102** «Contenedor Este»: importación, viaje 261001, `en_transito`, Ingreso CD 15-nov-2026 (vencido). Paquete **P261102**, cerrado sin mover stock (08e).
- **Embarque 261105** «Contenedor Oeste»: importación, sin viaje, `en_transito`, Ingreso CD 10-nov-2026 (vencido). Sin paquetes. Es el embarque de P12.
- **Embarque 261103**, cancelado. **Embarque 261104**, recibido.

**Compras**:

- **C-000201 · OC 4501** · Proveedor Norte · viaje 261001 · confirmada:
  - l1 DENIM × ALFA, específica, 700 u: entrega ene-27 de 600 (400 en 270101 sin paquete y 200 en P270101) y entrega feb-27 de 100 (en 270201 sin paquete);
  - l2 lote BETA, 1.000 u: entrega ene-27 en 270101 sin paquete (reparto v2).
- **C-000202 · OC 4502** · Feria Sur · viaje 261001 · confirmada: POLO, 300 u, ene-27, en 270101; una recepción manual heredada de 100 u en dic-26 (pendiente estimado: 200).
- **C-000203 · OC 4503** · Taller Lima Centro · viaje 261001 · confirmada: CAMISA, 500 u, nov-26, en 261102: 200 en P261102 (recepción de cierre dirigida) y 300 sin paquete, pendientes.
- **C-000204** (sin OC, borrador en negociación) · Taller Lima Centro: CASACA, 120 u, ene-27, en 270101.
- **C-000205 · OC 4505** · Feria Sur · viaje 261001 · confirmada: JOGGER, 200 u, feb-27, en 270201.
- **C-000206** (sin OC, confirmada) · Proveedor Norte: PANTALÓN, 400 u, nov-26, una sola asignación en 261105 sin paquete, con **una recepción dirigida de 150 u vinculada a esa asignación** (cierre parcial de 08e). Pendiente: 250.

**Por ingresar al empezar**: 270101 tiene 1.800 u (l1 600, l2 1.000, POLO 200) más 120 u en borrador; 270201 tiene 300 u (l1 100, JOGGER 200); 261105 tiene 250 u.

| # | Caso | Resultado esperado |
|---|---|---|
| M1 | C1 mueve la **OC 4501** de 270101 a 270201, sin paquete, causa `naviera` | l1: la entrega ene-27 desaparece y la feb-27 queda en 700, con una sola asignación de 700 en 270201 (fusión: aviso `entregas_fusionadas`). l2: feb-27 de 1.000, repartida otra vez (aviso `cambia_temporada` si la temporada de feb difiere de la de ene). 270101: 1.800 → 200 u. 270201: 300 → 1.900 u. Avisos `viaje_cerrado`, `viaje_distinto` y `validacion_caduca` (270101). Revisión +1 en los dos embarques y en C-000201; un evento `mover_oc` en cada embarque, con la causa; `compra_eventos` con `mover_entregas`, la causa y el motivo. El contador de reprogramaciones de 270101 y de 270201 no cambia (R-23) |
| M2 | Mover la **OC 4502** a 270201, paquete P270201 | Pasan 200 u a mar-27 (el ingreso propio del paquete); quedan 100 u en 270101, ene-27, con aviso `queda_lo_ingresado` (estimado). POLO: ene 100 y mar 200 |
| M3 | Mover la **OC 4503** de 261102 a 270102 (local) | Pasan 300 u de nov-26 a ene-27; las 200 cerradas siguen en P261102 (nov-26). Avisos `viaje_distinto` y `origen_sin_pendiente` (261102). Como C1, el aviso dice «pídele al planner que lo cancele»; como P, «cancélalo» |
| M4 | Mover **C-000204** (borrador) a 270201 | Se aplica; la tarjeta de destino la muestra «en borrador (no cuenta)». El éxito dice «C-000204 movida al embarque 270201» (`rotuloOc`) |
| M5 | Destino 261103 (cancelado) o 261104 (recibido) | `409 embarque_no_editable`; el buscador no los ofrece |
| M6 | Origen 261103 (cancelado) | `409 embarque_no_editable`, con el texto que sugiere «Quitar del embarque» |
| M7 | `compras` con la OC 4505 (que no está en 270101) | `404 no_pertenece` con el texto completo «La OC 4505 no tiene mercadería por ingresar en el embarque 270101» |
| M8 | Solo una OC que ya ingresó todo | `409 sin_pendientes` |
| M9 | Una línea con 24 entregas y un destino en un mes nuevo | `409 max_entregas` con la línea |
| M10 | C-000201 cambia después de la vista previa sin cambiar el plan, y después cambiando el plan | Reintenta una vez y aplica; en el segundo caso, `409 plan_cambio`. Si cambió 270101, `409 agrupador_cambio` |
| M11 | Mover la OC 4501 a 261102 (en tránsito, nov-26 `≤ k'`) | Se aplica con `fecha_en_mes_cerrado`; 261102 aparece en «Por cerrar» con esas unidades |
| M12 | l2 a un mes cuya temporada no tiene vector en v2 | `409 reparto_sin_vector` |
| M13 | Destino = origen | `400` de zod con «Elige otro embarque: el destino es el mismo.» (la regla pura conserva `no_pertenece` como defensa) |
| M14 | Mover sin `huella_plan`, tanto si mueve meses (M1) como si no (destino en el mismo mes) | `409 plan_cambio` sin escribir |
| M15 | Mover la OC 4502 a un destino de dic-26 (mes anterior a su recepción heredada) | El efecto de la vista previa coincide con las tarjetas después de aplicar, también en lo que el FIFO carga a cada parte (R-20) |
| P1 | **Partir (a)** en 270101: 250 de las 400 u de l1 sin paquete y 400 de l2; paquete «Tanda 2» con ingreso el 10-mar-2027, causa `cola_conteo` | Se crea el **paquete 270102** (mes del Ingreso CD de 270101) con ingreso el 10-mar-27. l1: ene 350 (150 sin paquete y 200 en P270101), feb 100, mar 250. l2: ene 600 y mar 400, las dos repartidas. Tarjeta 270101: ene-2027 1.150 u y mar-2027 650 u (paquete 270102); total 1.800 sin cambio. Eventos `crear` (paquete, con ingreso nulo) y `partir_ingreso` en 270101, con la causa y el resumen que nombra el paquete y su fecha; `compra_eventos` con `asignar_agrupador`; aviso `validacion_caduca`. Contador de reprogramaciones sin cambio |
| P2 | Partir (a) con fecha 05-ene-2027, causa `correccion` | Queda el 20-ene-27 (aviso `ingreso_paquete_ajustado`); el mes es ene, así que aviso `sin_cambio_de_mes`: se crea el paquete, **las entregas no cambian de mes y las asignaciones pasan al paquete nuevo**. El plan tiene movimientos (no da `AG002`) y el evento `partir_ingreso` conserva la causa |
| P3 | Partir (a) en 261102 con fecha 20-nov-2026, y después con 10-ene-2027 | `409 sigue_vencida`; la segunda se aplica: las 300 u pendientes pasan a ene-27 y salen de «Por cerrar» (una forma de reprogramar solo una parte de un vencido) |
| P4 | **Partir (b)** en 270101: POLO 200 (toda la OC 4502) y 100 de l1 sin paquete; embarque «Contenedor Norte · parte 2», Ingreso CD 05-feb-2027 | Se crea el **embarque 270202**: importación, viaje 261001, planificado, mes feb-2027. POLO: ene 100 y feb 200. l1: ene 500, feb 200 (dos asignaciones: 270201 con 100 y 270202 con 100; aviso `entregas_fusionadas`). Eventos `crear` (270202) y `partir_ingreso` en 270101 y en 270202; `compra_eventos` con `mover_entregas` |
| P5 | Partir (b) con Zarpe posterior al Ingreso CD; partir (b) desde 270102 (local) con Arribo | `409 salida_despues_de_llegada`; `409 puerto_en_local` |
| P6 | **Atomicidad**: Partir (b) que falla en el movimiento (`reparto_sin_vector`, o `compra_cambio` sin huella igual); Partir (a) que falla en el movimiento | No existe el embarque o el paquete, ni su evento `crear`, ni la fecha, ni movimientos. Crear después un embarque con Ingreso CD en feb-2027 recibe **270202** |
| P7 | 450 u en una línea con 400 pendientes; un ítem con 0 u o sin ítems; una asignación histórica; una asignación de 270201 | `409 excede_pendiente` (texto completo de §3.4); `400` de zod (las unidades deben ser mayores que cero; `sin_unidades` queda como defensa de la regla pura); `409 compra_no_asignable`; `404 no_pertenece` |
| P8 | Partir desde 261104 (recibido) o 261103 (cancelado) | `409 embarque_no_editable` |
| P9 | Partir (a) con todo lo pendiente de 270101 | Se aplica con el aviso `parte_todo` (texto del modo paquete, que sugiere «Fechas») |
| P10 | Dos pestañas parten 270101 a la vez | La segunda recibe `409 agrupador_cambio` y no crea nada |
| P11 | C2 (comprador, no responsable) hace P1 y P4; una petición sin sesión; una con un origen ajeno | `200`; `401`; `403 origen_no_permitido` |
| P12 | **Recepción dirigida parcial** (I-2): en 261105, Partir (a) de 250 u de C-000206 con ingreso el 10-ene-2027; en otra corrida, Partir (b) de 250 u a un embarque nuevo con Ingreso CD 10-ene-2027; y en las dos, 251 u | (a) y (b) se aplican igual: 250 u pasan a ene-27 y las 150 vinculadas siguen en 261105, nov-26, con su recepción. Con 251 u, las dos dan `409 excede_pendiente`. Ninguna da `asignacion_con_recepciones` |
| P13 | **Respuesta de Partir (b)** (I-3), prueba de handler con la base falsa | `embarques_tocados = [{ id: <id real de 270202>, codigo: "270202", revision: 1 }]` y `creado.codigo = "270202"`; ningún `"nuevo"` ni «—» |
| P14 | Partir (b) con todo lo pendiente de 270101, como C1 y como P | Avisos `parte_todo` (texto del modo embarque) y `origen_sin_pendiente`; como C1 el texto dice «pídele al planner que lo cancele»; como P, «cancélalo». El origen sigue `en_transito` con 0 u por ingresar |
| P15 | **Candados** (I-4), integración con dos conexiones: un `importar_agrupadores` con un paquete para 270101 y un embarque nuevo sin código, en paralelo con Partir (b) desde 270101 | Ninguna transacción aborta por interbloqueo: una espera a la otra. La segunda ve `agrupador_cambio` o se aplica, según el orden, sin dejar nada a medias |

## 6. Criterios de aceptación / hito de prueba

### 6.1 Antes de pedir el hito

- [x] `08M1` (`NNNN_partir_embarque.sql`) validada en local en dos pasadas con `scripts/validar-migraciones-local.sh`; `scripts/humo-NNNN.sql` en verde. El humo comprueba:
  - P1 y P4 en SQL, con la sustitución del marcador y las revisiones encadenadas;
  - P12 en SQL: lo vinculado se queda en (a) y en (b);
  - rollback total: agrupador, evento `crear`, código, fecha del paquete y movimientos, con un movimiento que falla a propósito en cada modo;
  - los `AG002` de R-19, que se propagan (no los atrapa el bloque de la función), y un Partir con el mismo mes que **no** da `AG002`;
  - `agrupador_cambio` comprobado bajo candado antes de crear nada;
  - `tipo` y `viaje_id` tomados del origen;
  - origen cancelado o recibido → `embarque_no_editable`;
  - la causa guardada en el evento `partir_ingreso` y `agrupador_hitos_resumen` sin reprogramaciones nuevas;
  - I2, I3, I9 y `agrupadores_desalineados()` = 0 al final;
  - `security invoker`, `search_path` vacío, y sin `execute` para `anon` ni `authenticated`.
- [x] La `08M1` aplicada en Vector2 con el MCP **antes** del código: `md5(prosrc)` igual al local, registrada en `migraciones_aplicadas` con su número. Tipos regenerados en `database.types.ts`.
- [x] Integración con dos conexiones (`tests/integracion/partir.int.test.ts`):
  - dos Partir del mismo tipo (aunque sean de meses distintos) se ponen en fila y, si son del mismo mes, reciben correlativos seguidos;
  - Partir contra un movimiento simultáneo da `agrupador_cambio` sin dejar nada;
  - P15 (import y Partir (b) en paralelo, sin interbloqueo);
  - P6 contra la base real de pruebas.
- [x] vitest: casos M1–M15 y P1–P14 en `tests/agrupadores.mover-partir.test.ts` (puros), `tests/agrupadores.mover-partir.handlers.test.ts` (rutas con la base falsa, incluidos P13, M13, M14 y R-24) y `tests/agrupadores.esquemas.test.ts` (los dos esquemas y `moverOcSchemaPara`). Más:
  - `tests/api.guards.roles.test.ts`: dos escrituras nuevas `requireUser`;
  - `tests/agrupadores.estatico.test.ts`: solo `.rpc(`, guard primero y `mesDeDestino` como única regla de mes;
  - `tests/agrupadores.pantalla.*`: el selector (en la tarjeta y en el detalle), los dos diálogos, las OCs plegadas y el buscador de Partir, el responsable propuesto solo si es asignable, 390 px y la vista previa;
  - `tests/ux10.textos.test.ts` sigue en verde;
  - las pruebas de pasar pendientes, mover a paquete, `respuestaDeMotivo` (incluida `agrupadores.handlers.test.ts:673-674`) y M8 siguen en verde sin tocarlas.
- [x] `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- [x] `qa`; `seguridad` (sonnet, solo lectura: guards, IDOR de compras y asignaciones de otro embarque, la función solo para `service_role`, marcador no inyectable); `pruebas` (haiku) en VERDE. *Al cerrar: QA apta con observaciones, todas corregidas en `f771cd1`; seguridad con 0 bloqueantes, 0 importantes y 3 menores, corregidos o documentados en §13.3. La corrida de `pruebas` (haiku) no consta en este cierre: si no se hizo, va antes de pedir el hito.*

### 6.2 Hito con Javier: sección **BG** de `docs/pruebas/cowork-checklist.md`

**Preparación** (M-10; en producción hoy no hay embarques en tránsito ni paquetes). La hace un planner, con nombres que empiezan por «PRUEBA BG» para encontrarlos y limpiarlos:

1. Dos compras **en borrador** «PRUEBA BG 1» y «PRUEBA BG 2» (los borradores no cuentan en el flujo, así que no ensucian «Flujo mensual»), cada una con dos líneas y entregas en un mes posterior a `k'`.
2. Un embarque «PRUEBA BG Origen» (importación, sin viaje), con dos paquetes «PRUEBA BG P1» y «PRUEBA BG P2». Con «Agregar compras», PRUEBA BG 1 repartida entre los dos paquetes y PRUEBA BG 2 sin paquete. Después, «En tránsito».
3. Un embarque «PRUEBA BG Destino», planificado, con Ingreso CD en el mes siguiente al del origen.
4. Un usuario comprador de prueba.

Si Javier tiene un caso real (una OC que de verdad cambió de contenedor), puede hacer el paso 2 del hito con ese caso y comprobar también «Flujo mensual». El paso 3 (lo ya ingresado se queda) no se puede preparar en producción (hay 0 recepciones): se comprueba en la vista previa de Vercel con los fixtures (casos M2 y P12).

1. [ ] En la tarjeta de un embarque con unidades por ingresar está el botón **«Mover o partir…»**. Abre las tres opciones sin salir de la lista. No aparece en los cancelados ni en «Sin embarque». En el detalle, la cabecera tiene un solo botón «Mover o partir…».
2. [ ] **Mover OC**, como comprador:
   - elijo una OC (la que tiene líneas en dos paquetes) y busco el destino por código o por nombre;
   - la vista previa dice cuántas unidades pasan, de qué mes a qué mes, qué queda y cómo cambian las dos tarjetas;
   - escribo causa y motivo y aplico;
   - la OC desaparece entera del origen (de los dos paquetes) y aparece en el destino, en su mes;
   - las compras sin OC se nombran por su número (C-…);
   - si uso un caso real: en **Flujo mensual** esas unidades están en el mes nuevo.
3. [ ] Una OC que ya ingresó en parte deja en el origen lo ingresado y el aviso lo dice (en la vista previa con fixtures).
4. [ ] Mover a un embarque de otro viaje avisa «viaje distinto» y no cambia el viaje de la compra (lo veo en el detalle de la compra).
5. [ ] **Partir, mismo contenedor**: las OCs salen plegadas; marco una con «Toda la OC» y en otra uso «Elegir líneas…» y el buscador; elijo una fecha de ingreso en un mes posterior. Aplico y el embarque tiene un paquete nuevo con esa fecha. La tarjeta muestra los dos meses y lo partido cambia de mes. Una fecha antes del ingreso al CD se ajusta y lo avisa.
6. [ ] **Partir, otro contenedor**: completo el embarque nuevo (Ingreso CD obligatorio; tipo y viaje heredados; nace planificado) y aplico. Aparece la tarjeta del embarque nuevo con su código, su mes y su color, y el origen baja sus unidades.
7. [ ] Partir a un mes ya cargado en Venta y stock se rechaza con un mensaje claro.
8. [ ] Si el embarque estaba **validado**, después de mover o partir dice «cambió después». La vista previa ya lo había avisado.
9. [ ] El **historial** del origen y del destino o del embarque nuevo dice «OC movida a otro embarque» o «Ingreso partido», con causa, motivo, quién y cuándo; en Partir (a) el resumen nombra el paquete nuevo y su fecha. El paquete nuevo muestra su evento «creado». El historial de la compra también lo registra.
10. [ ] Lo mismo como admin. Como comprador, si partir o mover deja el origen vacío, el aviso dice que se lo pida al planner, y cancelar sigue sin estar disponible para él.
11. [ ] Todo se ve bien a **390 px** (las OCs y las líneas en tarjetas, el total de Partir siempre visible, los diálogos sin cortarse) y sin errores en la consola.

**Limpieza** (la hace el planner: los embarques creados por Partir (b) solo los cancelan admin o planner): quitar las compras de prueba de los embarques con «Quitar del embarque», cancelar los paquetes y los embarques «PRUEBA BG …» (también el creado al partir), y cancelar los dos borradores. Si se usó un caso real, se deja como quedó.

## 7. Fuera de alcance

- **Mover una OC por unidades o por línea**: Javier pidió la OC entera. Para unidades están «Partir ingreso» (a un agrupador nuevo), «Pasar pendientes a…» y «Mover a paquete».
- **Partir hacia un paquete o un embarque que ya existe**: para eso están «Mover a paquete», «Mover OC» y «Pasar pendientes a…».
- Mover a la vez lo que la OC tiene **sin embarque** o en **otros embarques**: Mover solo actúa sobre el embarque de origen.
- Cambiar el viaje de la compra al moverla: sigue en «Cambiar viaje» del detalle de la compra.
- Mover o partir desde un embarque **cancelado**: «Quitar del embarque» y después «Agregar compras».
- Unir dos embarques o deshacer una partición con un botón: se hace moviendo las OCs de vuelta y cancelando (admin o planner) el que queda vacío.
- Mover o partir **en bloque** varios embarques a la vez.
- Revalidar automáticamente contra «Por recibir» después de mover.
- Que Mover o Partir cuenten como reprogramación en el contador de 08b-1b: si Javier lo quiere, es otra decisión con su propio cambio en `agrupador_hitos_resumen` (decisión 531).
- Que el comprador cancele un embarque que quedó vacío (decisión 538).
- Búsqueda en el servidor para las opciones de agrupadores: con decenas de embarques basta filtrar en el cliente.
- Recibir un embarque con fecha real (08b-2): cuando exista, sus recepciones vinculadas se quedan en el origen por R-4 sin cambiar nada de esta ficha.
- Que «Programar lo al barrer» use `embarque_partir`: puede hacerlo más adelante, con la misma función.

## 8. Inventario de archivos (dueño único por archivo)

| Agente | Archivos |
|---|---|
| `datos` | `supabase/migrations/NNNN_partir_embarque.sql` (marcador `08M1`, número libre al cerrar), `scripts/humo-NNNN.sql`, `tests/integracion/partir.int.test.ts`, `src/lib/supabase/database.types.ts`, registro en `docs/PLAN.md` §5 |
| `backend` | `src/lib/compras/agrupadores/{tipos,tipos-api,esquemas,movimiento,servicio,consultas}.ts` (incluye `rotuloOc`, la generalización de `planPasarPendientes` y `planMoverAPaquete`, `detalle_completo` en `respuestaDeMotivo`, `exigirHuella` y `aplicar` en `ejecutar`, la sustitución del marcador en `respuestaDeAplicado`, y `periodo_ingreso` y `origen` en `leerOpciones`), rutas `src/app/api/compras/embarques/[id]/{mover-oc,partir}/route.ts`, `tests/agrupadores.mover-partir{,.handlers}.test.ts`, altas en `tests/agrupadores.fixture.ts` (261105 y C-000206), `tests/agrupadores.esquemas.test.ts`, `tests/api.guards.roles.test.ts` y `tests/agrupadores.estatico.test.ts` |
| `frontend` | `src/components/compras/agrupadores/{dialogo-mover-oc,dialogo-partir,dialogo-mover-o-partir}.tsx` (nuevos), `detalle-embarque.tsx`, `tarjeta-embarque.tsx`, `lista-tarjetas.tsx`, `historial.tsx` (etiquetas), `src/lib/compras/agrupadores/use-agrupadores.ts` (`moverOc`, `partirEmbarque`, relectura de opciones), `tests/agrupadores.pantalla.mover-partir.test.ts` |
| `documentador` | `docs/**`, `src/lib/version.ts` (`APP_VERSION` = la siguiente menor libre al cerrar, `· Embarques`) |

## 9. Entregas, tandas y versión

| Entrega | Qué trae | Migración | Tandas |
|---|---|---|---|
| **E1 · Mover OC** | Generalizar `planPasarPendientes`, `rotuloOc`, `detalle_completo`, `exigirHuella`, opciones con `periodo_ingreso` y `origen`, `planMoverOc`, ruta `mover-oc`, diálogo, selector «Mover o partir…» en la tarjeta y en el detalle (con Partir deshabilitado hasta la E2 si se publicara sola) | ninguna | T0 contratos (`backend`) → T2 lógica y API (`backend`) ∥ T3 pantalla con fixtures (`frontend`) → T4 integración |
| **E2 · Partir ingreso** | `embarque_partir`, generalizar `planMoverAPaquete`, `planPartir`, `ejecutar` con `aplicar`, `respuestaDeAplicado` con `creado`, ruta `partir`, diálogo | `08M1` | T1 datos (`datos`, aplicar antes del código) → T2 (`backend`) ∥ T3 (`frontend`) → T4 |
| Cierre | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | — | Hito BG |

- **Orden**: E1 y después E2, en serie (comparten `movimiento.ts`, `servicio.ts`, `tipos-api.ts` y `detalle-embarque.tsx`). Se publican **juntas** como **la siguiente versión menor libre al cerrar, `· Embarques`**, por la regla de la 491 (funcionalidad nueva = versión menor). Si Javier quiere Mover antes, E1 sale sola con la siguiente menor libre y E2 toma la menor que siga.
- **Con las otras fichas abiertas**: la 08l2 (priorizada por Javier) probablemente cierre antes y tome el número de migración libre en ese momento; la 08n se construye después de esta (su §10). La `08M1` toma el número libre cuando `datos` la cierre en la T1.
- **Para no pisarse**: `database.types.ts`, solo `datos`; `tests/api.guards.roles.test.ts`, solo `backend`; `src/lib/flujo/**`, nadie (no cambia).

## 10. Riesgos

| Riesgo | Mitigación |
|---|---|
| `embarque_partir` encadena tres funciones con su propio manejo de errores: un `ok: false` sin propagar dejaría el agrupador creado | Bloque propio de la función (§2.2) con `AG001` después de cada llamada; P6 en el humo y en la integración comprueba que no queda nada, ni el código ni la fecha |
| Interbloqueo con `importar_agrupadores` u otras altas por el candado consultivo global del correlativo | Orden viaje → origen → consultivo → compras, igual al del import (§2.2 paso 2, R-22); P15 en la integración |
| El candado consultivo es global por tipo: un Partir en curso hace esperar a cualquier alta de paquete o embarque | La espera dura lo que la función (tope de 2 s con 500 asignaciones); con el uso real (0 movimientos hasta hoy) es raro |
| El marcador `"nuevo"` termina en un id real si la sustitución falla, o sale en la respuesta | Sustitución estructurada y comprobación final (`AG002` si queda un marcador); los casts a `uuid` de `aplicar_movimiento_agrupador` fallarían de todos modos antes de escribir. En la respuesta, `respuestaDeAplicado` lo sustituye (R-21, P13) |
| Validaciones de 08f caducan más seguido y Javier tiene que revalidar | Es lo correcto (cambió lo que falta ingresar). La vista previa lo avisa; la ficha 08f §14 punto 2 ya anota el criterio |
| Lo estimado por FIFO (recepciones heredadas) se queda en el origen y puede no ser lo que llegó en ese contenedor; al mover a un mes anterior, el FIFO puede cambiar de parte | Se rotula «est.» en la vista previa y en la tarjeta; el efecto se calcula sobre el contexto simulado (R-20, M15). Es el mismo criterio que «Pasar pendientes» desde 08b-1 |
| OCs con muchas asignaciones superan `MAX_ITEMS_MOVIMIENTO` o hacen pesado el diálogo | `demasiadas_asignaciones` con «hazlo en dos tandas»; el máximo real es 181 (§2.5); OCs plegadas y buscador en Partir (§4.4); `datos` mide el tiempo con 500 asignaciones (tope 2 s, como 08b) |
| Partir a un mes de otra temporada cambia el reparto de los lotes al barrer | Aviso `cambia_temporada` en la vista previa; misma versión de M12 (R6) |
| El botón en la tarjeta compite con el enlace estirado | `relative z-10`, como los enlaces a «Por cerrar» que ya tiene la tarjeta; prueba de render de que el botón no queda dentro del `<a>` |
| El comprador deja un embarque vacío que no puede cancelar | Aviso `origen_sin_pendiente` con el texto «pídele al planner que lo cancele» (R-18, decisión 538) |

## 11. Decisiones por defecto (526 a 539; Javier puede vetarlas en el hito)

- **526 · Mover = la OC entera, como «Pasar pendientes» acotado a esa OC.** Se mueve lo pendiente de todas sus asignaciones activas en el embarque de origen (de todos sus paquetes); lo ingresado (cierres y, cuando exista, recepciones de 08b-2) y lo estimado por FIFO se quedan. Reutiliza la operación `pasar_pendientes` con la acción `mover_oc`: **sin migración**. *Descartado:* «Quitar» y después «Asignar», que deja la mercadería sin embarque entre los dos pasos y no garantiza la OC entera.
- **527 · Partir se elige por unidades por línea, con «Toda la OC» por defecto y las líneas plegadas** (vetable; pregunta 1 de §12). Cada OC empieza plegada y marcarla parte todo su pendiente; «Elegir líneas…» la despliega para poner unidades por línea, con buscador por GML o marca. Un ingreso parcial casi nunca respeta las OCs: el CD procesa o aduana libera una parte de las cajas, y el flujo necesita las unidades exactas por mes y por GML. La base ya mueve por unidades (`mover_a_paquete`, decisión 119). *Si Javier prefiere OC entera también aquí*, la pantalla quita «Elegir líneas…» y deja solo la casilla por OC: la API no cambia.
- **528 · Partir crea siempre un agrupador nuevo** (un paquete del mismo embarque o un embarque nuevo), y el diálogo pregunta cuál. Para mandar a uno que ya existe están «Mover a paquete», «Mover OC» y «Pasar pendientes».
- **529 · Partir es atómico, con una función nueva, `embarque_partir` (migración `08M1`, número libre al cerrar).** Bloquea el viaje y el origen en el orden global, llama a `guardar_paquete` o `guardar_embarque` y a `aplicar_movimiento_agrupador` en una sola transacción, con el marcador `"nuevo"` en el plan y un bloque propio que deshace todo ante `AG001`. *Descartado:* tres llamadas desde la API, que dejan un paquete o embarque vacío que el comprador no puede cancelar; y duplicar en SQL la validación y la numeración del alta.
- **530 · El embarque nuevo hereda del origen el tipo y el viaje y nace planificado** (vetable; pregunta 2 de §12). Tipo y viaje no se eligen en el diálogo (se cambian después con «Editar»). Propone del origen el nombre (« · parte 2»), el Zarpe, el Arribo, el Ingreso CD, el origen, el puerto y el responsable propio si sigue siendo asignable. La referencia logística va vacía. Nace `planificado`, sin hito confirmado, aunque el origen esté en tránsito: se confirma después con «Fechas».
- **531 · Mover y Partir piden siempre causa (`CAUSAS_FECHA`) y motivo, y la causa queda en el evento, pero no cuentan como reprogramación** (vetable; pregunta 3 de §12). *Corrige la versión del 2026-12-16*, que decía que sumaban al contador: `agrupador_hitos_resumen` solo cuenta cambios de fechas del embarque o del ingreso de un paquete que ya tenía valor, y ni Mover ni Partir los hacen (Partir (a) fija la fecha de un paquete nuevo, sin valor previo). La causa se guarda en el evento `mover_oc` o `partir_ingreso` aunque no cambie el mes, para que el historial diga por qué. *Si Javier quiere que cuenten*, es otra decisión con su propio cambio en SQL.
- **532 · Estados.** Destinos: solo embarques `planificado` o `en_transito` y paquetes abiertos. Origen de Mover: `planificado`, `en_transito` o `recibido`. Origen de Partir: `planificado` o `en_transito`. Desde un cancelado, «Quitar del embarque».
- **533 · Meses cerrados.** Partir a un mes `≤ k'` se rechaza (`sigue_vencida`): es una fecha que se elige en ese momento, y un mes ya cargado no tiene sentido. Mover a un embarque existente de un mes `≤ k'` se permite con aviso, porque puede ser que la mercadería llegó en ese contenedor; queda en «Por cerrar».
- **534 · Permisos**: `requireUser` (admin, planner, gerente de compras y comprador), como agregar y quitar compras (decisión 92). Permiso por rol, no por responsable.
- **535 · La validación de 08f caduca sola** en el origen y en el destino (por revisión). La vista previa avisa `validacion_caduca` y no se revalida automáticamente.
- **536 · Un solo botón «Mover o partir…» que abre un selector**, en la tarjeta (con «Abrir el detalle») y en la cabecera y la barra de selección del detalle (sin esa opción). No es un menú desplegable: el kit no tiene uno y la tarjeta es un enlace. Así la cabecera del detalle suma un botón, no dos.
- **537 · El viaje de la compra no cambia al moverla.** Se avisa `viaje_distinto` y, si el destino es de un viaje cerrado, `viaje_cerrado`. Moverla entre local e importación se permite sin aviso.
- **538 · El origen que queda sin nada por ingresar no se cierra ni se cancela solo, y el comprador no puede cancelarlo** (vetable; pregunta 4 de §12). Aviso `origen_sin_pendiente`, también en Partir (b) con todo lo pendiente: lleva a «Por cerrar» o a cancelar (admin, planner o gerente de compras). Para el comprador, el aviso dice «pídele al planner que lo cancele». Cancelar sigue siendo `requirePlanner`.
- **539 · Versión: la siguiente menor libre al cerrar, con la etiqueta `· Embarques`; hito BG; migración con marcador `08M1` y el número libre al cerrar; dos entregas (E1 sin migración y E2 con ella) que se publican juntas; eventos `mover_oc` y `partir_ingreso`.**

## 12. Decisiones por defecto que Javier puede vetar (no bloquean la construcción)

**Ninguna bloquea la construcción.** Las cuatro preguntas que dejó la revisión independiente se construyen con la recomendación del revisor; Javier puede vetarlas en el hito BG:

1. **527 · ¿Partir por unidades por línea o por OC entera?** Por defecto: **por unidades por línea, con «Toda la OC» por defecto y las líneas plegadas** (§4.4). Si veta: solo la casilla por OC, sin cambiar la API.
2. **530 · Si el origen está en tránsito, ¿el contenedor nuevo nace en tránsito o planificado?** Por defecto: **nace planificado** y se confirma después con «Fechas». Si veta: nacería con el estado del origen, lo que pide validar sus hitos al crear (cambio en `embarque_partir`).
3. **531 · ¿Mover o partir cuenta como reprogramación?** Por defecto: **no**; la causa queda en el evento. Si veta: cambio en SQL de `agrupador_hitos_resumen`, en otra ficha.
4. **538 · Si el comprador deja un embarque vacío, ¿puede cancelarlo?** Por defecto: **no, como hoy**; el aviso le dice que se lo pida al planner. Si veta: habría que bajar «cancelar embarque» a `requireUser` solo para embarques vacíos (cambio de permisos, con su revisión de seguridad).

Siguen además vetables, sin cambio desde la versión anterior:

5. **530 · ¿El embarque nuevo hereda siempre el viaje del origen, o a veces la otra parte es de otro viaje?** Por defecto hereda; se cambia después con «Editar».
6. **533 · ¿Mover una OC a un embarque cuyo mes ya está cargado se permite con aviso (por defecto) o se rechaza como en Partir?**

## 13. Construcción

### 13.1 Datos · T1 de la E2 (`datos`, 2026-12-17)

- **Migración `08M1` = `supabase/migrations/0062_partir_embarque.sql`.** Se escribió como `0063` provisional, con la `0062` reservada para el ajuste de Necesidades (08l2). La 08m cerró antes, así que al publicar se renombró a `0062` (archivo, humo, registro en `migraciones_aplicadas`, tipos, PLAN) y se quitó la reserva de `tests/integracion/migraciones.int.test.ts`; la 08l2 toma la siguiente libre.
- **Función**: `public.embarque_partir(p_plan jsonb, p_actor jsonb) returns jsonb`. Es `security invoker`, con `search_path = ''`, `volatile` y `execute` solo para `service_role`. Sigue los pasos 1 a 7 de §2.2 y devuelve la salida de `aplicar_movimiento_agrupador` más `creado: { tipo, id, codigo, revision }`. `revision` es la final: la del embarque nuevo después del movimiento o, en modo paquete, la del embarque origen, porque los paquetes no tienen revisión propia. Ninguna tabla ni función existente cambia.
- **Desvíos (más estrictos que la ficha; están en la cabecera de la migración):**
  1. La forma también rechaza con `AG002` un `nuevo` que traiga `id` o `embarque_id`. Con `id`, `guardar_*` editaría un agrupador existente en vez de crear uno.
  2. `movimiento.embarques` debe ser exactamente el origen, más a lo sumo la entrada `"nuevo"` en modo embarque. Si esa entrada falta, la función la agrega; el humo lo prueba en P12 (b).
  3. `paquete_a_mover` y `paquetes` no vacíos se rechazan antes de crear nada.
  4. La poscondición no va en un bloque `do $$`. Es un `select` que solo lee el catálogo y falla forzando un cast inválido a `integer` con el mensaje.
- **SQL frente a TypeScript en P12**: con 251 u, la base responde `asignacion_con_recepciones`; es la segunda barrera de R-4. El `409 excede_pendiente` de P12 lo da `planPartir`, antes de llegar a la base.
- **Validación local**: `validar-migraciones-local.sh` en dos pasadas (60 archivos). `scripts/humo-0062.sql` pasa 76 de 76 y cubre lo que pide §6.1:
  - los `AG002` de R-19 y los de la forma, que se propagan;
  - los rechazos del paso 2 y del alta;
  - el rollback total en los dos modos, con el código que no se consume;
  - P1, P2, P4 y P12;
  - los eventos y la causa, y `agrupador_hitos_resumen` sin reprogramaciones nuevas;
  - I1, I2, I3, I9 y `agrupadores_desalineados() = 0`;
  - los privilegios.

  Los 37 humos están en verde.
- **Integración**: `tests/integracion/partir.int.test.ts`, con dos conexiones, en verde. Prueba:
  - dos Partir del mismo tipo en fila, con correlativos seguidos en el mismo mes y el 01 de cada mes si son de meses distintos;
  - Partir contra un movimiento del origen, en los dos órdenes;
  - P15 contra `importar_agrupadores` en los dos órdenes, con el paquete por id y por código, sin interbloqueo.

  La suite de integración completa (228 casos en 28 archivos) también pasa.
- **Tipos**: el bloque `embarque_partir` se agregó a mano a `src/lib/supabase/database.types.ts`; tras aplicarla en Vector2, la cabecera del archivo la registra como aplicada. `tests/integracion/deriva-tipos.int.test.ts` coincide con la base local.
- **Aplicación en Vector2 (hecha el 2026-12-17):** con `execute_sql`, antes del código; `md5(prosrc)` igual al del repo y registro en `migraciones_aplicadas` con el número `0062`.

### 13.2 Backend · T0 y T2 de la E1 y la E2 (`backend`, 2026-12-17)

**Rutas** (las dos empiezan con `requireUser`, que admite los cuatro roles y hace la comprobación de origen de SEG 1; datos solo con `supabaseAdmin()`; escriben solo por `.rpc(` desde `consultas.ts`):

| Ruta | Guard | Cuerpo | `?previsualizar=1` | Al aplicar |
|---|---|---|---|---|
| `POST /api/compras/embarques/[id]/mover-oc` | `requireUser` | `moverOcSchemaPara(id)` | `{ data: VistaMoverOcApi }` | `{ data: RespuestaMovimientoApi }` (el origen; el destino en `embarques_tocados`) |
| `POST /api/compras/embarques/[id]/partir` | `requireUser` | `partirSchema` | `{ data: VistaPartirApi }` | `{ data: RespuestaPartirApi }` (`creado: { tipo, id, codigo }` reales; en modo embarque, el nuevo también en `embarques_tocados`) |
| `GET /api/compras/agrupadores/opciones` (cambia) | `requireUser` | — | — | `paquetes[].periodo_ingreso` y `embarques[].origen` llenos |

**Qué se construyó:**

- `tipos.ts`: `mover_oc` y `partir_ingreso`; los cinco avisos de §2.4; `demasiadas_asignaciones`; `MAX_OCS_MOVER = 200`; `MODOS_PARTIR`; `ID_AGRUPADOR_NUEVO = "nuevo"`.
- `tipos-api.ts`: etiquetas y mensajes nuevos; `AvisoDetalleApi.puede_cancelar?`; `OpcionPaqueteApi.periodo_ingreso`; `OcMovidaApi`, `EfectoTarjetaApi`, `VistaMoverOcApi`, `VistaPartirApi`, `RespuestaPartirApi` y los cuerpos `MoverOcCuerpo`, `PartirCuerpo`, `PaqueteNuevoCuerpo` y `EmbarqueNuevoCuerpo` para la pantalla.
- `esquemas.ts`: `moverOcSchema`, `moverOcSchemaPara`, `partirSchema` (unión por `modo`) con los textos de §3.1.
- `movimiento.ts`: `rotuloOc`; `conSintetico` y `embarqueSintetico` (el agrupador nuevo como registro); `planPasarPendientes(entrada, ctx, { accion, causa, destinoSintetico, resumen })` con unidades por asignación (`excede_pendiente` si pasan lo pendiente); `planMoverAPaquete(entrada, ctx, { accion, paqueteSintetico, vetoVinculadas, resumen })`; `resumen?` en el cierre; el tipo `RechazoPlan` con `detalle_completo?`. Sin opciones, los dos planes se comportan como antes (las pruebas de 08b y 08b-1b siguen sin tocarse).
- `mover-partir.ts` (nuevo): `planMoverOc`, `planPartir` y `contextoSimulado`. El efecto en las tarjetas sale de `ingresoDeEmbarque` sobre el contexto simulado (R-20; M15 lo prueba con el FIFO de la recepción heredada).
- `consultas.ts`: `rpcEmbarquePartir`, único lugar que llama a `embarque_partir`.
- `servicio.ts`: `ejecutar` genérico con `ajustes: { exigirHuella: "nunca" | "si_cambia_mes" | "siempre", aplicar }` (los cuatro llamadores que pasaban `true` pasan `"si_cambia_mes"`; `moverEntregas`, `"si_cambia_mes"` solo en `mover_a_paquete`); `respuestaDeMotivo(motivo, detalle, detalleCompleto?)`; `moverOc` y `partirEmbarque` (huella siempre; `puede_cancelar` con `puedeAgrupador(rol, "cancelar")`; validaciones abiertas leídas con `leerValidacionesAbiertas`); `respuestaDeAplicado(…, creado?)` sustituye `"nuevo"` por el id, el código y la revisión reales; `leerOpciones` con `periodo_ingreso` y `origen`.

**Desvíos respecto de la ficha:**

1. `planMoverOc` y `planPartir` viven en `src/lib/compras/agrupadores/mover-partir.ts`, no en `movimiento.ts`. Usan `ingresoDeEmbarque` de `tarjetas.ts` (de servidor, por `node:crypto`) y `movimiento.ts` lo importa también la pantalla. Siguen siendo puros y sin `src/lib/flujo/**`.
2. `planPasarPendientes` conserva el nombre `asignaciones` y ahora acepta `(string | { id, unidades? })[]`, en vez de renombrarlo a `items`. Así la ruta `pasar-pendientes` y sus pruebas no cambian.
3. Las validaciones abiertas se leen antes de `ejecutar`, no en paralelo con `contextoDe`: es una lectura más, chica, y no toca la firma de `ejecutar`.
4. `moverOc` siembra también las OCs del cuerpo (`Semillas.compras`), para que el `no_pertenece` de una OC que está en otro embarque la nombre (M7).
5. `sin_pendientes` de Mover también lleva detalle completo («Esas OCs ya ingresaron todo…»). Una OC elegida sin nada pendiente, junto con otras que sí tienen, avisa con `queda_lo_ingresado` («OC 4502 ya ingresó todo en 270101: no se mueve nada de ella»).
6. Mientras no se aplica, el agrupador sintético se llama como el código pedido o `nuevo`. Así sale en `vista.movimientos[].a` y la pantalla debe mostrar «se numera al aplicar» cuando `nuevo.codigo` es nulo. El resumen del evento dice «al paquete nuevo «Tanda 2»» o «al embarque nuevo «…»» si no hay código, porque la función no reescribe el resumen.
7. M3 no avisa `viaje_distinto` cuando el destino es local sin viaje: la regla de 08b solo avisa si los dos tienen viaje, y R-17 no pide más.
8. Casos sintéticos de §5.1 en un archivo propio, `tests/agrupadores.mover-partir.fixture.ts` (puro), en vez de altas en `tests/agrupadores.fixture.ts`: ese archivo es el escenario de 08b, con otros códigos y otro `k'`. Las pruebas de handler usan el escenario de 08b de la base falsa, así que en P13 el embarque nuevo es el `270201`, no el `270202`.
9. Fuera del inventario de §8, pero obligatorios para que las pruebas vigentes pasen: las dos rutas se registraron en `FRONTERA_CONTACTO` de `src/lib/compras/contacto-proveedor.ts` (lado `fuera`, `MES_DE_LLEGADA`, como `pasar-pendientes`), en `ESCRITURAS_ABIERTAS_A_COMPRADOR` de `tests/api.guards.analizador.ts` (decisión 534) y en el conteo de `tests/api.guards.estatico.test.ts` (34 → 36). `tests/seg1.limites.test.ts` no cambia: `pasar-pendientes` tampoco tiene freno de frecuencia.

**Pruebas:**

- `tests/agrupadores.mover-partir.test.ts` (35): generalización sin cambio por defecto; M1 a M8, M11 a M13 y M15; P1 a P5, P7 a P9, P12 (a) y (b), P14; huella de Partir (R-14); contexto simulado.
- `tests/agrupadores.mover-partir.handlers.test.ts` (18, base falsa que ahora simula `embarque_partir` todo o nada): vista previa sin escribir, M13, M14, R-1, R-15, R-24, P6 (reintento sin consumir el código), P7, P11, P13, `AG002` → 500 y opciones.
- `tests/agrupadores.mover-partir.guards.test.ts` (4): guard real, `403 origen_no_permitido` y `401` sin tocar la base.
- `tests/agrupadores.esquemas.test.ts` (+4 y 17 → 19 acciones), `tests/agrupadores.estatico.test.ts` (rutas y `embarque_partir`), `tests/api.guards.roles.test.ts` (veinticuatro escrituras).
- `tests/integracion/mover-partir-servicio.int.test.ts` (5): el servicio contra el Postgres local con la `0062`. La función real acepta los planes de `planPartir` en los dos modos, sin `AG002`; Mover escribe con `aplicar_movimiento_agrupador`; `creado` y `embarques_tocados` traen el id real. `agrupador_hitos_resumen` se lee vacío porque el cliente de pruebas no pasa `uuid[]` a una `rpc`.
- Resultados: `npx tsc --noEmit`, `npm run lint` y `npx vitest run` limpios (618 archivos, 12 958 pruebas). La integración local completa da 29 archivos y 233 pruebas.

**Para `frontend`:**

- los diálogos y el selector de §4;
- `moverOc` y `partirEmbarque` en `use-agrupadores.ts`, con relectura de opciones al abrir Mover;
- las etiquetas en `historial.tsx`;
- `huella_plan` de la vista previa siempre al aplicar;
- `puede_cancelar` del aviso `origen_sin_pendiente`;
- con `nuevo.codigo` nulo, «se numera al aplicar».

### 13.3 Correcciones de QA y seguridad (`frontend`, 2026-12-17)

- **«Mover OC» ya no se queda trabado con la revisión vieja del destino (QA, importante).** El diálogo lee las opciones con su propio `useOpciones()` y de ahí sale `revision_destino`. Ante un código de relectura (`agrupador_cambio`, `compra_cambio`, `plan_cambio`…), `DialogoMovimiento` llamaba solo al `onRecargar` de la pantalla, así que cada reintento volvía a mandar la revisión vieja y daba otra vez `409`. Ahora `DialogoMoverOc` le pasa `recargarConOpciones(lectura.recargar, onRecargar)`, que relee las dos cosas. Partir no lo necesita: no tiene lectura propia y su `revision` sale del detalle, que relee `onRecargar` (desde el detalle y desde la tarjeta).
- **Partir lleva el foco al error (QA, a11y).** `DialogoMovimiento` acepta `onFalta`. Se llama cuando se pulsa «Ver vista previa» o el botón principal con el formulario incompleto, además del aviso en rojo al pie. En Partir, `llevarAlError` usa `focoDelErrorPartir`: despliega la OC del error, vacía el buscador si oculta esa línea y enfoca «Unidades a partir». El mensaje del error sale debajo de la línea y queda enlazado con `aria-describedby`; el campo lleva `aria-invalid`.
- **La ayuda de los buscadores queda enlazada (QA, a11y).** `Field` solo enlaza su ayuda a `Input`, `Select` y `Textarea`. En «Buscar el destino» (Mover) y «Buscar líneas» (Partir), el `id` va con `idMensaje` y `CampoBusqueda` recibe `aria-describedby` a mano. `Field` no cambia: si reconociera `CampoBusqueda`, `form.tsx` y `campo-busqueda.tsx` se importarían entre sí.
- **`k'` también entrando al detalle (QA).** Con `?embarque=` la lista no se lee, así que `kPrima` llegaba siempre nulo y el aviso «Elige un mes posterior a …» solo salía desde la tarjeta. `GET /api/compras/embarques/[id]` devuelve ahora `{ embarque, k_prima }`; `k_prima` es el mismo `kPrimaDe` que el detalle ya leía para las tarjetas, sin lecturas nuevas (`RespuestaEmbarqueApi`). La pantalla usa `kPrimaParaPartir(detalle, lista)`: primero el del detalle y, si no viene, el de la lista. Con `kPrima: null` no hay aviso y el mes cargado lo frena el servidor (`sigue_vencida`); hay prueba de `cuerpoPartir` para ese caso.
- **R-14 · la huella de Partir cubre todo el agrupador nuevo (seguridad y QA).** Antes cubría modo, mes, fecha efectiva, Ingreso CD y nombre. Ahora suma, con las claves ordenadas, todo lo que se manda a `guardar_paquete` o `guardar_embarque`:
  - en modo paquete: código, nombre, responsable, nota y fecha;
  - en modo embarque: código, nombre, responsable, referencia, puerto, origen, nota, Ingreso CD, Zarpe, Arribo, inicio operativo, hora e ingreso al stock.

  Si se aplica con un cuerpo que difiere en cualquiera de esos datos de lo que se vio, el resultado es `409 plan_cambio`. Lo prueban `tests/agrupadores.mover-partir.test.ts` (cada cambio da otra huella; el orden de las claves no la cambia) y el handler R-15.
- **M-5 · `opciones` expone `origen` y `periodo_ingreso` al comprador, por decisión.** `GET /api/compras/agrupadores/opciones` (`requireUser`, los cuatro roles) trae `embarques[].origen` y `paquetes[].periodo_ingreso` para el buscador de destino de Mover. Son datos logísticos del agrupador (de dónde sale y en qué mes entra al stock), sin proveedor, precio ni costo, y los cuatro roles ya los ven en las tarjetas y el detalle.
- **Recepción y Partir del mismo origen (seguridad): no aplica el riesgo, con evidencia.** `registrar_recepciones` toma la compra `for update`, compara su `revision` y la sube. `embarque_partir`, vía `aplicar_movimiento_agrupador`, bloquea las compras del plan y compara su `revision`. Además, al aplicar, el servicio vuelve a leer y a calcular lo pendiente. `tests/integracion/partir-recepcion.int.test.ts` (5 casos, Postgres local con la `0062`, meses de 2032) lo comprueba en cada caso:
  1. Recepción confirmada entre la lectura del plan y la escritura: Partir da `compra_cambio` y no parte nada.
  2. Recepción abierta y Partir a la vez: Partir espera la compra y da `compra_cambio`.
  3. Partir abierto y recepción con la revisión de antes: la recepción espera y da `compra_cambio`, sin insertar.
  4. Por el servicio, vista previa de 100 u, entran 30 y se aplica: `409 excede_pendiente` («tiene 70 u por ingresar; pediste 100»), sin escribir.
  5. Por el servicio, vista previa de 40 u, entran 30 y se aplica: la huella es la misma y se aplica. Las 30 recibidas siguen en la asignación del origen.

  En todos los casos se comprueba que no queda nada negativo: lo recibido no pasa de la entrega, de la asignación ni de la línea, y lo asignado no pasa de la entrega.
- **Pruebas nuevas (QA):**
  - `tests/agrupadores.mover-partir.topes.test.ts` (3): `MAX_OCS_MOVER = 200` (201 OCs dan `400`), `MAX_ITEMS_MOVIMIENTO = 2000` y `demasiadas_asignaciones` (`409` con su texto). El tope de asignaciones se baja a 1 solo en ese archivo.
  - M9 (`max_entregas` en Mover, con la línea; con 23 entregas se aplica).
  - M10 en el handler: el reintento tras `compra_cambio` con la misma huella aplica; si sigue, `plan_cambio`; si cambia el plan, `plan_cambio` sin llamar a la base; con el origen cambiado, `agrupador_cambio`.
  - En la pantalla: relectura de opciones, foco y mensajes enlazados, buscadores, `k'` del detalle y `cuerpoPartir` con `kPrima: null`.
  - `tests/ux7.vista-previa-movil.test.ts` admite la llamada a `onFalta` en `pulsarPrincipal`.

### 13.4 Cierre y publicación (`0.38.0 · Embarques`, 2026-12-17)

- **Commits de la construcción:** `0604fd9` y `dcb4027` (datos), `41f3197` (backend), `5bbfdb2` (pantalla), `f771cd1` (correcciones de QA y seguridad) y el merge `ec68bae`, que trae la `0.37.2 · Fechas` («Programación de fechas» como segunda tarjeta del detalle del embarque).
- **Pantalla (`5bbfdb2`):** como §4, con el selector `dialogo-mover-o-partir.tsx`, los diálogos `dialogo-mover-oc.tsx` y `dialogo-partir.tsx`, las piezas nuevas del kit `OpcionGrande`, `OpcionGrandeEnlace` y `TarjetaRadio`, y `DialogoMovimiento` ampliado con `renderVista`, `resumenPie` y la relectura ante `plan_cambio`. El botón de la tarjeta queda fuera del enlace estirado. El historial destaca «OC movida a otro embarque» e «Ingreso partido».
- **Número de migración:** se escribió como `0063` provisional, con la `0062` reservada para la 08l2. La 08m cerró antes y, por la decisión 48, tomó la `0062`: se renombraron el archivo y el humo y se actualizaron las referencias en pruebas, tipos, ficha y PLAN. La 08l2 toma la siguiente libre.
- **Aplicada en Vector2** el 2026-12-17 con `execute_sql`, `md5(prosrc)` igual al del repo y registrada en `migraciones_aplicadas`.
- **Cifras finales:** vitest 620 archivos y 13 011 pruebas (más 4 omitidas); integración 30 archivos y 238 pruebas; humos en verde.
- **Pendiente:** el hito BG con Javier (`docs/pruebas/cowork-checklist.md`), con la confirmación de los valores por defecto de §12.
