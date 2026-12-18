# 08e · Cerrar o reprogramar llegadas vencidas sin mover stock, con alerta al entrar

> **Estado: Hecho y publicado (`0.24.0 · M8 e`, 2026-12-04; ajustada en `0.24.1 · M8 e`, 2026-12-05, tras la revisión independiente de diseño).** Construida en la rama `claude/m8-e` sobre `0.23.0 · M8 g`, con QA y seguridad pasados. La `0050` se aplicó en Vector2 el 2026-12-04 y la `0.24.0` se publicó ese día; la `0051` se aplicó el 2026-12-05 y la `0.24.1` se publica el mismo día (§3.7). Lo que cambió en `0.24.1` está en §15, puntos 11 a 15, y en las decisiones **257 a 261**. **Falta el hito con Javier: sección AB de `docs/pruebas/cowork-checklist.md`.** Lo que se apartó de esta especificación está en §15 y lo que queda por preguntarle a Javier en §16; las decisiones de esta ficha son las **246 a 256** de `DECISIONES.md`, más las **257 a 261** de los ajustes de `0.24.1`. El texto de §0 a §14 es la especificación tal como se aprobó, salvo las notas marcadas «Construido».
>
> Se escribió sobre **`0.22.4 · M8 f`** (08f, migración `0048`, publicada) y **08g** (captura manual, migración `0049`, versión `0.23.0 · M8 g`). Lo marcado **«a confirmar con Javier»** (§11) lleva una recomendación y se construyó así.
>
> - **Migración: `0050_cierre_llegadas.sql`** (la siguiente libre tras la `0049`; queda reservada en `docs/PLAN.md` §5). Humo: `scripts/humo-0050.sql`. **Se aplica en Vector2 junto con el despliegue de `0.24.0`**, no antes (§3.7, corregido al construir).
> - **Versión: `0.24.0 · M8 e`**: la siguiente menor libre tras la `0.23.0 · M8 g` (regla de 08b-1b y 08c E1, `docs/PLAN.md` §5), con la letra de la ficha. Se fija en `src/lib/version.ts` al cerrar (T4). Si 08g no se publicara antes, 08e **sigue siendo la `0.24.0`**: las versiones no se reusan.
> - **Decisiones: 246 a 256** (§10). Se numeraron de forma provisional desde la 231 y después desde la 237; 08f tomó la 231 a la 236 y 08g la 237 a la 245, así que 08e queda en la 246 a la 256.
> - **Manda sobre**: la ficha 08 en §0.5 (lo vencido se espera en `k'+1` hasta que una persona actúe: sigue valiendo, cambia el camino), regla 4 (pendientes: §3.6), regla 13 y decisión 55 («Aceptar sugerencia»: se retira); la 08b-2 §3.7 (vínculo recepción–asignación y `VERSION_METODO_FLUJO = 4`: se construyen aquí); la 08f §2 (la insignia «Ingreso vencido» enlaza a la pestaña «Por cerrar» de esta ficha).
> - Commits `M8:`. Sin datos reales: proveedores «Proveedor Norte» y «Taller Lima Centro», embarques `261101` y `261102`; planner P, comprador C1, admin A.
> - **Nota posterior (08o, `0.39.1 · Sin OC`, 2026-12-18; decisiones 562 y 563):** lo sin OC emitida vencido de un embarque ya entra en «Por cerrar», la alerta e «Ingreso vencido», y se reprograma; no se cierra (`409 sin_oc_vencido`, texto por etapa) ni pasa a Recibido, y las recepciones de cierre siguen siendo solo firmes (§2 y §3.4 g). Las compras sin OC emitida sin embarque siguen fuera. Detalle en `08o-tarjetas-cuentan-borradores.md`.

## 0. Punto de partida

### 0.1 Lo que pidió Javier (2026-12-04, con sus palabras)

1. «Estamos en diciembre pero está cargado noviembre cerrado; si tengo llegadas para noviembre sin cerrar me tiene que alertar para decidir cerrarlas o reprogramarlas.»
2. «El cerrarlas no mueve stock porque ya está recibido en el stock cargado. O reprogramarlas, que sí mueve lo pendiente por recibir.»
3. «Tiene que salir una alerta cuando entras que diga: tienes paquetes con fecha de llegada previa al periodo actual sin confirmar.»
4. Los ingresos se confirman **por embarque o por paquete, nunca por línea de producto**.
5. **`k'` es el último mes cerrado. Lo que está en «Por recibir» es lo que falta entrar** (es la decisión 232 de 08f).
6. (De la versión anterior de esta ficha, misma fecha) «Lo que dice que se recibió en compras no importa… puede no ser exacto, lo que vale es lo que está cargado en el mes a mes.»

### 0.2 Lo que hay hoy (leído en el código de `claude/m8-e`: `0.22.4 · M8 f` + `0049`)

| Pieza | Dónde | Qué hace hoy y qué usa 08e |
|---|---|---|
| **`k'`** | `kPrimaDe(d)` en `src/lib/compras/servicio.ts:252` = `hastaPorDefecto(meses publicados, hoyLima())` (`src/lib/curvas/anios.ts:234`) | El mayor mes **publicado** que no pase del último mes cerrado en Lima. 08e lo usa tal cual en TS; en SQL se añade su gemela `flujo_k_prima()` (§3.5) solo para comprobar bajo candado |
| **Flujo: lo vencido** | `ingresosPorFila` en `src/lib/flujo/ingresos.ts:247-287` | Meses `≤ k'`: solo el inventario publicado. Entrega con pendiente y `periodo ≤ k'` → se suma en **`k'+1`** (`mesIngreso = max(periodo, k'+1)`) y cuenta en `vencidas`. Recepción con `recibida_periodo ≤ k'`: **consume pendiente y no suma nada** (ya está en el stock); con `> k'`: suma en su mes (`ingresos.ts:291-310`). **08e no cambia esta aritmética**: cerrar = recepción en un mes `≤ k'`; reprogramar = mover la entrega a un mes `> k'` |
| **Pendientes por entrega** | `pendientesPorEntrega` en `src/lib/compras/pendientes.ts` | FIFO al leer: las recepciones no apuntan a ninguna entrega. Lo usan el flujo, compras, el importador, movimiento y la mesa (07j, `src/lib/mesa/stock.ts`) |
| **Pendiente por asignación** | `estimarPendientesAsignaciones` en `src/lib/compras/agrupadores/movimiento.ts:529` | Reparte el FIFO de la entrega entre sus asignaciones por (mes del embarque, código, paquete); siempre `estimada = true`. Lo llama `pendientesDe` (`agrupadores/servicio.ts:517`) línea a línea |
| **Tarjetas de 08f** | `src/lib/compras/agrupadores/tarjetas.ts`: `ingresoDeEmbarque`, `estadoTarjeta`, `huellaContenido`, `entregasSinAsignar`, `sinEmbarque`, `ordenTarjetas`; armadas en `asignacionesTarjeta` / `embarqueApi` de `agrupadores/servicio.ts:699-776` | Por embarque: por ingresar (compras que cuentan, sin históricas), por mes de ingreso `mesDeDestino`, por paquete de ingreso propio y por marca, y **una** insignia: **«Ingreso vencido»** = algún mes `≤ k'` con por ingresar > 0. La tarjeta «Sin embarque» suma lo confirmado sin embarque (decisión 235). **08e reutiliza estas entradas** (`AsignacionTarjeta`) para saber qué está vencido: no recalcula nada por su cuenta |
| **Validación de 08f** | `0048`: `compra_embarque_validaciones`, `embarque_validar`, `embarque_quitar_validacion`; `validacionVigente` en `tarjetas.ts` | Caduca sola si cambia la `revision` del embarque o la huella del contenido (que incluye el pendiente de cada asignación). Cerrar o reprogramar la deja **desactualizada**, que es lo correcto (cambió lo que falta entrar) |
| **Recepciones** | `0025`: `compra_linea_recepciones`, `registrar_recepciones(p_compra, p_revision, p_recepciones jsonb, p_actor, p_motivo)`, `quitar_recepcion(p_compra, p_recepcion, p_revision, p_actor)`, `compra_recalcular_estado`, `compra_foto` | Bloquean la compra, comparan `revision`, validan, recalculan el estado (`recibida` si no queda pendiente), suben `revision` y dejan evento (`recibir`, `quitar_recepcion`). `origen` = `manual` / `sugerencia` / `importada` (zod). `compra_foto` lista a mano las columnas de la recepción |
| **Vínculo recepción–asignación** | `0032`: `compra_linea_recepciones.asignacion_id` (siempre nula hoy) | Ya protegido: `agrupador_mover_entregas` nunca baja una asignación por debajo de lo vinculado ni la cambia de entrega o embarque; `aplicar_movimiento_agrupador` (vigente la de **`0038`**, que reemplazó a la de `0034`) rechaza `embarque_con_recepciones` / `asignacion_con_recepciones` si una asignación vinculada cambiaría de mes; `cambiar_estado_agrupador` no cancela un embarque con recepciones vinculadas. En TS, `vinculadasPorAsignacion` (`agrupadores/servicio.ts:299`) alimenta las mismas guardas en los planes |
| **Importador de «Por recibir»** | `importar_compra` (vigente la de **`0034`**) | Una línea igual no se toca; una cambiada se omite; nunca borra entregas ni recepciones de líneas existentes. Las recepciones que crea (`importada`) son **heredadas** (sin dirigir) |
| **Captura manual (08g)** | `0049`: `crear_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`, `confirmar_compra`; aviso `entrega_pasada` en `src/lib/compras/captura.ts` | `guardar_linea` empareja entregas por mes, actualiza en el lugar las asignadas y **borra las que salen sin asignaciones** («las recepciones no apuntan a entregas»: 08e lo cambia, §3.5). `quitar_linea` ya rechaza `linea_con_recepciones`; `editar_compra` ya rechaza `fecha_posterior_a_recepcion` |
| **Reprogramar hoy** | `planCambiarFechas` / `planIngresoPaquete` (`movimiento.ts:803-837`), servicios `cambiarFechasEmbarque` e `ingresoDePaquete` (`agrupadores/servicio.ts:1531-1560`), rutas `POST …/embarques/[id]/fechas` y `POST …/paquetes/[id]/ingreso` | Cambian el ingreso al stock y **mueven las entregas** al mes nuevo (eso mueve lo pendiente en el flujo), con vista previa, `huella_plan`, motivo y causa (`CAUSAS_FECHA`). Un paquete con ingreso propio no se mueve con el embarque salvo que quede bajo el piso (Ingreso CD o llegada real). No existe para entregas **sin embarque** |
| **Conciliación** | `src/lib/flujo/conciliacion.ts`, `GET /api/flujo/conciliacion`, `POST /api/flujo/conciliacion/aceptar`, `pestana-conciliacion.tsx` | Compara el ingreso inferido del inventario con las recepciones y sugiere `vencida` / `adelantada`; **«Aceptar sugerencia» registra una recepción por línea** |
| **Aviso «Por confirmar»** | `src/components/compras/aviso-por-confirmar.tsx` en Huecos, Flujo y Compras | «N entregas vencidas sin confirmar… posible doble conteo» → abre la Conciliación. Cuenta **entregas** (por línea), no embarques |
| **Avisos en Inicio** | `src/app/(app)/page.tsx`: `AvisoSeguimiento` (07i) y `AccesoMesa` (07j) | Patrón a copiar: componente cliente que lee un resumen que **nunca** responde `5xx`, no ocupa lugar mientras carga y no pinta nada con 0 o si falla |

### 0.3 Qué cambia y qué no

- **La aritmética del flujo no cambia.** Lo vencido deja de esperarse en `k'+1` en cuanto una persona lo **cierra** (recepción dirigida en el mes de la entrega, `≤ k'`: consume pendiente y no suma) o lo **reprograma** (la entrega pasa a un mes `> k'` y se espera ahí).
- **Nada se cierra solo** (la decisión 54 sigue en lo esencial): una persona decide, por embarque, por paquete o por compra sin embarque, y queda a su nombre.
- **Cerrar no crea ni mueve stock** ni toca fechas ni hitos del embarque. **Reprogramar** mueve lo pendiente a `k'+1` o a otro mes futuro.
- **Se reutiliza** lo que ya hay: el cálculo de las tarjetas de 08f, `kPrimaDe`, `registrar_recepciones` (ampliada, no duplicada), las guardas de recepción vinculada de 0032/0038, los planes de fechas de 08b-1b y `agrupador_mover_entregas`.

## 1. Objetivo

Cuando se publica un mes en Venta y stock, todo lo que debía entrar hasta ese mes ya está (o no está) en el stock cargado. 08e avisa **al entrar**, a admin y planner, de los embarques, paquetes y compras sin embarque con ingreso anterior al periodo actual (`k'+1`) que «Por recibir» sigue esperando, y deja decidir por **embarque o paquete** (o por compra, si no tiene embarque) entre **cerrarlos** (no mueve stock: dejan de esperarse) y **reprogramarlos** (lo pendiente pasa a `k'+1` o a un mes posterior). Así el flujo deja de contar dos veces lo que ya está en el stock, sin depender de recepciones por línea.

## 2. Conceptos

| Concepto | Definición |
|---|---|
| **`k'`** | El último mes cerrado y publicado: `kPrimaDe` en TS; `flujo_k_prima()` en SQL, misma regla (prueba de igualdad, R-17). **No es el mes calendario**: el 04-dic con noviembre publicado, `k' = nov-2026`; con noviembre sin publicar, `k' = oct-2026` |
| **Periodo actual** | `k'+1`. Es el mes en que el flujo sigue esperando lo vencido y el que nombra la alerta |
| **Mes de ingreso** de una unidad pendiente | Asignada a un embarque: `mesDeDestino` = `coalesce(paquete.periodo_ingreso, embarque.periodo_llegada)` (el de `AsignacionTarjeta.mes` de 08f). Sin embarque: el `periodo` de su entrega. Por I2 coinciden con el `periodo` de la entrega, que es lo que lee el flujo; si una asignación está `desalineada`, manda la entrega y se muestra el aviso |
| **Por ingresar** | El pendiente de las compras que cuentan (`confirmada`, `recibida`; sin históricas): lo que dice «Por recibir» (decisión 232 de 08f). Los borradores se muestran aparte y no se cierran |
| **Vencido** | Por ingresar con **mes de ingreso `≤ k'`**. En una tarjeta de 08f es exactamente lo que enciende «Ingreso vencido»: `Σ ingreso.por_mes[m]` con `m ≤ k'`. *Construido (`0.24.1`, decisión 259):* el mes que decide si vence es el de la **entrega** cuando existe (si no, el de ingreso), que es el que lee el flujo y el único que acepta `cerrar_llegadas` |
| **Grupo** (unidad de decisión) | **Embarque** (todas sus asignaciones vencidas, con o sin paquete), **paquete** (solo las de ese paquete; se actúa desde el despliegue de su embarque) y **compra sin embarque** (las partes sueltas vencidas de todas las líneas de una compra, rotuladas «Compra C-000052 · OC 4512»). **Nunca una línea de producto** |
| **Llegada vencida** | Un embarque o una compra sin embarque con algo vencido. Es lo que cuenta la alerta (los paquetes van dentro de su embarque y no se cuentan aparte) |
| **Cerrar** | Registrar como ya ingresado **todo** el vencido del grupo, sin mover stock (§3.4) |
| **Reprogramar** | Pasar el vencido del grupo a un mes `> k'`, con motivo y causa (§4.2) |
| **Recepción dirigida** | Recepción que dice a qué parte de una entrega pertenece: a una asignación (`asignacion_id`, ya existe desde 0032) o a la parte suelta de una entrega (`entrega_id` sin `asignacion_id`, nuevo). Las de cierre siempre lo son; las heredadas (`manual`, `sugerencia`, `importada`) no, y siguen el FIFO de hoy |

**Ejemplo de toda la ficha** (`k' = nov-2026`, hoy 04-dic-2026):

- **Embarque 261101** · Proveedor Norte · Ingreso CD 20-nov, sin ingreso al stock fijado, `en_transito`. Paquete **T1** sin ingreso propio; paquete **T2** con ingreso propio el 10-ene-2027. C-000031, línea 1 (específica, 500 u): entrega nov 300 (200 directas al embarque y 100 en T1) y entrega ene 200 (en T2). **Vencido: 300 u**. T2 no está vencido.
- **Embarque 261102** · Proveedor Norte · Ingreso CD 15-oct, `planificado`, sin paquetes. C-000040, línea 1 (400 u, entrega oct 400, toda asignada); una recepción manual heredada de 150 u en oct. **Vencido: 250 u** (estimado: la recepción no es dirigida).
- **Compra C-000052 · OC 4512** · Taller Lima Centro · sin embarque: línea 1 (200 u, entrega oct) y línea 2 (100 u, entrega nov). **Vencido: 300 u**, un solo grupo.
- Alerta: **3 llegadas · 850 u** (2 embarques y 1 compra sin embarque).

## 3. Modelo de datos (`0050_cierre_llegadas.sql`)

Convenciones de `docs/PLAN.md` §3 y de 0025/0032/0038/0048/0049: idempotente (`create table if not exists`, `add column if not exists`, `create index if not exists`, `create or replace`), **sin `drop`, `delete`, `update` ni `truncate` a nivel de migración**, sin `do $$`, sin relleno; catálogos en zod (sin `check` de catálogo); RLS activo **sin políticas**; `revoke all … from public, anon, authenticated` y `grant` explícito a `service_role` (en la tabla nueva, solo `select, insert, update`: `update` lo limita el trigger); funciones `security invoker`, `set search_path = ''`, todo calificado, `execute` solo para `service_role`; `comment on` en cada objeto; cuerpos sin comentarios `--` (se aplican con `execute_sql`); al final, `insert … on conflict do nothing` en `public.migraciones_aplicadas`.

### 3.1 Tabla nueva `compra_cierres_llegada` (un registro = un grupo cerrado)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid pk default gen_random_uuid()` | |
| `lote_id` | `uuid not null` | El mismo para todos los cierres de un «Cerrar seleccionados»; en uno individual, igual a su `id`. Índice. Sin FK: identifica la operación |
| `tipo` | `text not null` | zod `TIPOS_CIERRE`: `embarque`, `paquete`, `compra` |
| `embarque_id` | `uuid null → compra_embarques on delete restrict` | En `embarque` y `paquete`. Índice |
| `paquete_id` | `uuid null → compra_paquetes on delete restrict` | Solo en `paquete`. Índice |
| `compra_id` | `uuid null → compras on delete restrict` | Solo en `compra`. Índice |
| `k_prima` | `date not null` | `check` día 1. El `k'` con que se cerró (historial) |
| `unidades` | `integer not null` | `check (unidades >= 0)`. 0 solo al marcar recibido un embarque vencido sin pendiente (§3.4 c) |
| `compras` | `jsonb not null default '[]'` | `[{ compra_id, numero, revision_nueva, unidades }]`: historial y deshacer |
| `estado_embarque_antes`, `estado_embarque_despues` | `text null` | Solo en `embarque` y `paquete`; deshacer devuelve el estado |
| `paquete_ingreso_fijado` | `date null` | Solo en `paquete`: la fecha que el cierre fijó como ingreso propio de un paquete que no lo tenía (§3.4 d). Informativo; deshacer no la suelta |
| `nota` | `text null` | `check` ≤ 200 |
| `perfil_id` | `uuid null → perfiles on delete set null` | Índice |
| `usuario_nombre` | `text not null` | |
| `revertido_at` | `timestamptz null` | Índice parcial `(created_at) where revertido_at is null` |
| `revertido_por_id` | `uuid null → perfiles on delete set null` | Índice |
| `revertido_por_nombre` | `text null` | |
| `motivo_reversion` | `text null` | `check (revertido_at is null or char_length(btrim(motivo_reversion)) between 1 and 300)` |
| `activo`, `created_at`, `updated_at` | | Convención; trigger `set_updated_at` |

- `check (num_nonnulls(embarque_id, compra_id) = 1)` y `check (paquete_id is null or embarque_id is not null)`: estructura, no catálogo.
- **Casi inmutable**, como `compra_embarque_validaciones` (0048): trigger `before update or delete` por fila (vale para `service_role`) y `before truncate` por sentencia. Solo admite **un** `update` que pasa `revertido_at` de nulo a valor junto con `revertido_por_*`, `motivo_reversion` y `updated_at`, y el que pone `perfil_id` o `revertido_por_id` en nulo por el borrado de un perfil (excepción de la decisión 60). Todo lo demás lanza excepción.
- **Por qué una tabla y no solo eventos**: deshacer actúa sobre «este cierre» entero (varias compras y recepciones), necesita el estado anterior del embarque y negarse si ya se deshizo; «Cerradas recientemente» se lee de aquí en una consulta. Los eventos siguen siendo la auditoría por compra y por agrupador.

### 3.2 Columnas nuevas (aditivas, nulas, sin relleno)

| Tabla | Columna | Notas |
|---|---|---|
| `compra_linea_recepciones` | `cierre_id uuid null → compra_cierres_llegada on delete restrict` | Índice. Solo en las recepciones de cierre |
| `compra_linea_recepciones` | `entrega_id uuid null → compra_linea_entregas on delete restrict` | Índice. La entrega a la que se dirige. Con `asignacion_id`, debe ser `asignacion.entrega_id` (I-E4, lo comprueba `registrar_recepciones`) |
| `compra_linea_recepciones` | `check (cierre_id is null or entrega_id is not null)` | Toda recepción de cierre es dirigida |
| `compra_eventos` | `causa text null` | zod `CAUSAS_FECHA`. La escribe `reprogramar_compra_suelta` (los embarques ya la guardan en `compra_agrupador_eventos.causa`, 0038) |

`asignacion_id` (0032) se empieza a llenar con los cierres de embarque y de paquete. `on delete restrict` en `entrega_id`: una entrega con recepciones dirigidas no se borra por la vía normal (guardas de §3.5); si algo lo intentara, la transacción falla entera en vez de dejar una recepción huérfana.

### 3.3 Catálogos (zod)

- `ORIGENES_RECEPCION` (`src/lib/compras/tipos.ts`) suma **`cierre`** (se conserva `sugerencia`: hay recepciones guardadas con ese origen).
- `ACCIONES_EVENTO` suma **`cerrar_llegada`**, **`deshacer_cierre`** y **`reprogramar_suelta`**.
- `ACCIONES_AGRUPADOR_EVENTO` (`src/lib/compras/agrupadores/tipos.ts`) suma **`cerrar_llegada`** y **`deshacer_cierre`**.
- `TIPOS_CIERRE = ["embarque", "paquete", "compra"] as const`.

### 3.4 Qué se escribe al cerrar

**Una recepción `origen = 'cierre'` por cada parte vencida con pendiente, dirigida, en el mes de su entrega**, escrita por `registrar_recepciones` ampliada (no hay un segundo camino de inserción). Descartado cerrar el saldo (`unidades_canceladas`): cancelado significa «no llegó» (decisión 56) y confundiría el historial, el costo recibido y el ingreso tardío de §0.11 de la ficha 08.

a) **Recepciones.** Por cada asignación vencida del grupo con pendiente > 0 (o, en una compra sin embarque, por cada parte suelta vencida de cada entrega): `linea_id`, `entrega_id`, `asignacion_id` (nulo en la parte suelta), `unidades` = **todo** su pendiente (exacto con §3.6), `recibida_periodo` = `periodo` de la entrega (`≤ k'`), `fecha_recepcion` = último día de ese mes, `origen = 'cierre'`, `cierre_id`, actor, `nota` = «Cerrada sin mover stock · Embarque 261101 (stock de nov-2026)».
   - **Por qué el mes de la entrega y no `k'`**: es donde se esperaba y donde está el stock. Si después se retira la carga de ese mes en M5 y `k'` retrocede, la recepción queda en un mes `> k'` y el flujo la suma ahí como ingreso, que es lo correcto.
   - Mes de la entrega anterior al mes de la compra → `recepcion_antes_de_compra` (ya lo valida `registrar_recepciones`). *Construido (`0.24.1`, decisión 257):* el plan lo detecta antes de llegar a la base y bloquea [Cerrar] con `fecha_compra_posterior`; el aviso nombra la compra y pide **corregir su fecha de compra** (Registro › compra › Editar cabecera). No sugiere reprogramar: esa mercadería ya está en el stock del mes cerrado y reprogramarla la contaría dos veces. Reprogramar sigue disponible para el caso en que de verdad llegue después.
b) **Compra.** Lo que ya hace `registrar_recepciones`: `compra_recalcular_estado` (pasa a `recibida` si no le queda pendiente), `revision + 1`, evento. Con cierre, el evento es **`cerrar_llegada`** (no `recibir`), `motivo` = la nota o «Cierre sin mover stock de Embarque 261101 (stock de nov-2026)», `resumen` «300 u cerradas en nov-2026».
c) **Embarque.** No se toca ninguna fecha ni hito. El estado pasa a **`recibido`** si, después del cierre, ninguna asignación del embarque de una compra que cuenta tiene pendiente; si queda algo (T2 en enero), no cambia. Un embarque vencido (`periodo_llegada ≤ k'`) **sin ningún por ingresar** en `planificado` o `en_transito` también se puede cerrar: solo pasa a `recibido` y el cierre lleva `unidades = 0` (los embarques del Excel de fechas sin compras asignadas). Evento `cerrar_llegada` en `compra_agrupador_eventos` y `revision + 1` del embarque.
d) **Paquete.** No tiene estado `recibido` (sigue `abierto`); se rotula **«Cerrado sin mover stock»** cuando sus asignaciones de compras que cuentan quedan sin pendiente. **Si el paquete no tenía ingreso propio, el cierre le fija como ingreso propio la fecha efectiva que ya tenía** (`coalesce(fecha_llegada_real, fecha_ingreso_estimada, fecha_llegada_estimada)` del embarque, sin bajar del piso; mismo mes, así que ninguna entrega se mueve) y la guarda en `paquete_ingreso_fijado`. *Por qué:* sin eso, reprogramar después el resto del embarque arrastraría al paquete cerrado y `aplicar_movimiento_agrupador` lo rechazaría con `embarque_con_recepciones` (§7). Si esa fecha cayera en otro mes que el del embarque (fechas incoherentes), se rechaza con `fechas_incoherentes`. Evento `cerrar_llegada` con `paquete_id`. *(A confirmar, §11 punto 7.)*
e) **Compra sin embarque.** Recepciones sin `asignacion_id`; evento solo en `compra_eventos`.
f) **Sin cierre parcial.** Cerrar un grupo cierra **todo** su vencido. Si una parte no llegó, primero se reprograma esa parte (un paquete desde el despliegue, o el embarque y después se cierra el paquete que sí llegó; ver §7) y luego se cierra lo que quedó.
g) **Borradores.** Las asignaciones de compras en `borrador` no se cierran; la vista previa las cuenta (`borradores_excluidos`). *Construido (`0.24.1`, decisión 258, cambia lo especificado):* **mientras el embarque tenga una compra en borrador asignada, no pasa a `recibido`**, aunque no le quede nada por ingresar de las compras que cuentan. La vista previa lo avisa («El embarque sigue en tránsito porque tiene la compra borrador C-…: confírmala o quítala del embarque para que pase a Recibido.») y un embarque vacío con borradores no se ofrece para «Marcar como recibidos». *Por qué:* al confirmarse el borrador, su entrega vencida tiene que poder reprogramarse con el embarque, y un embarque recibido ya no se edita (`embarque_no_editable`). Lo especificado era que los borradores no impedían el paso a recibido.

### 3.5 Funciones de `0050`

Todas `plpgsql` salvo `flujo_k_prima` (`sql`), `returns jsonb` con `{ ok: true, … }` o `{ ok: false, motivo, detalle? }`. Toda validación de negocio antes de la primera escritura; lo que falle después de escribir lanza `AG001` con el motivo y la función de entrada lo atrapa (bloque con `exception`) para devolver `{ ok: false, motivo }` sin dejar nada escrito, como `aplicar_movimiento_agrupador`. Orden global de candados de 08b §2.9: **embarques (`for no key update`, por `id`) → compras (`for update`, por `id`)**.

| Función | Nueva o reemplazo | Qué hace | Motivos |
|---|---|---|---|
| `flujo_k_prima() returns date` | nueva, `stable` | `max(periodo)` de `cargas_venta_stock` con `estado = 'publicada'` y `periodo <` primer día del mes de hoy en `America/Lima`; nulo si no hay. Misma regla que `hastaPorDefecto` | — |
| `registrar_recepciones` (0025) | **`create or replace`, misma firma** | Igual que hoy, más claves **opcionales** en cada recepción de `p_recepciones`: `entrega_id`, `asignacion_id`, `cierre_id`. Si vienen: la entrega es de la línea y, con asignación, `asignacion.entrega_id = entrega_id` (`no_pertenece`); `cierre_id` existe y no está revertido (`no_pertenece`); `origen` se fuerza a `cierre` si hay `cierre_id` y se rechaza `origen = 'cierre'` sin él (`no_pertenece`). Después de insertar comprueba I-E4 e I-E5 (`excede_pendiente`). Si **todas** las recepciones traen `cierre_id`, el evento es `cerrar_llegada`; si no, `recibir` como hoy. La ruta `recibir` nunca manda esas claves (su zod es estricto), así que su comportamiento no cambia | los de hoy |
| `cerrar_llegadas(p_plan jsonb, p_actor jsonb)` | nueva | Un cierre o un bloque de hasta 50 grupos, **todo o nada**. `p_plan = { k_prima: 'aaaa-mm', lote_id, nota?, grupos: [{ tipo, embarque_id?, paquete_id?, compra_id?, revision_embarque?, unidades, estado_embarque_despues?, fijar_paquete? }], compras: [{ id, revision, recepciones: [{ linea_id, entrega_id, asignacion_id?, unidades, recibida_periodo, fecha_recepcion, grupo }] }] }` (una compra sin recepciones va con `recepciones: []`: solo se bloquea y se compara) (lo arma `planCerrar`, §3.6). (1) Bloquea embarques y compras en orden; `revision` de cada embarque (`agrupador_cambio`). (2) `flujo_k_prima()` = `p_plan.k_prima` (`periodo_cambio`). (3) Cada recepción: entrega con `periodo ≤ k'` (`no_vencida`); su asignación es del embarque o del paquete del grupo, o no tiene asignación en un grupo `compra` (`no_pertenece`); embarque no `cancelado` (`embarque_no_editable`). (4) Inserta los cierres. (5) Por cada compra con recepciones, llama a `registrar_recepciones` con su `revision` y las recepciones con `cierre_id`; `ok = false` → `AG001` con su motivo (`compra_cambio`, `no_confirmada`, `no_editable`, `recepcion_antes_de_compra`, `excede_pendiente`). (6) Embarques: aplica §3.4 c con el `estado_embarque_despues` del plan (lo calcula TS con los pendientes v4, que SQL no puede repetir porque el reparto de las heredadas es FIFO al leer). Para que fiarse del plan sea seguro, `p_plan.compras` trae **todas** las compras con asignaciones activas en los embarques del plan, también las que no reciben recepciones, y el paso (1) compara la `revision` de todas: si cualquiera cambió, `compra_cambio`. Además, red de seguridad en SQL: no pasa a `recibido` un embarque con alguna asignación de compra `confirmada` sin ninguna recepción (ni dirigida ni heredada en su línea). Aplica §3.4 d; `revision + 1` de cada embarque; eventos de agrupador. Devuelve `{ ok, lote_id, cierres: [{ id, tipo, objeto_id, unidades }], compras: [{ id, revision }], embarques: [{ id, revision, estado }] }` | `periodo_cambio`, `agrupador_cambio`, `compra_cambio`, `no_pertenece`, `no_confirmada`, `no_editable`, `no_vencida`, `recepcion_antes_de_compra`, `excede_pendiente`, `embarque_no_editable`, `fechas_incoherentes`, `sin_vencido` (grupo sin nada que cerrar ni estado que cambiar), `demasiados_grupos` |
| `deshacer_cierre_llegada(p_cierre uuid, p_motivo text, p_actor jsonb)` | nueva | Bloquea el embarque del cierre (si tiene) y sus compras. Exige: cierre existente (`no_encontrado`), no revertido (`ya_revertido`), motivo 1–300 (`motivo_requerido`), sus recepciones siguen todas (`cierre_modificado`), ninguna compra con saldo cerrado (`saldo_cerrado`: deshacer convertiría lo cerrado en cancelado por la regla 0.11 d de la 08) ni cancelada (`no_editable`). Borra las recepciones del cierre, recalcula cada compra (`compra_recalcular_estado`, el mismo de `quitar_recepcion`), sube revisiones, pone `revertido_*`; si el embarque está en `recibido` por este cierre (`estado_embarque_despues = 'recibido'`) y no le quedan recepciones de otros cierres vigentes, vuelve a `estado_embarque_antes`. **No suelta** el ingreso fijado del paquete. Eventos `deshacer_cierre` con el motivo. Sin plazo: si `k'` avanzó, lo reabierto vuelve a estar vencido. *Construido (`0051`, decisión 260):* si después de deshacer el embarque sigue `recibido` y a alguna asignación activa de una compra confirmada le queda pendiente, sale de recibido (a `en_transito` si tiene hito confirmado o si estaba en tránsito antes de pasar a recibido; si no, a `planificado`); y responde `no_editable` sin escribir si el embarque o el paquete del cierre están cancelados | `no_encontrado`, `ya_revertido`, `motivo_requerido`, `cierre_modificado`, `saldo_cerrado`, `no_editable` |
| `reprogramar_compra_suelta(p_plan jsonb, p_actor jsonb)` | nueva | Reprograma el grupo «compra sin embarque» entero. `p_plan = { compra_id, revision, periodo: 'aaaa-mm', motivo, causa, movimientos: [{ linea_id, entrega_id, unidades }], repartos: [...] }` (lo arma `planReprogramarSuelta`). Bloquea la compra y compara `revision`; compra `confirmada` (`no_editable`); `periodo > flujo_k_prima()` (`sigue_vencida`) y `≥ mes(fecha_compra)` (`llegada_antes_de_compra`); motivo 1–300 y causa (`motivo_requerido`, `causa_requerida`). Llama a `agrupador_mover_entregas` con `destino = { periodo, embarque_id: null }` (ya admite unidades sin embarque: funde con la entrega de ese mes o la crea y escribe los repartos de los lotes); comprueba 1–24 entregas por línea (`max_entregas`, regla de 0049) y Σ entregas = unidades; recalcula, `revision + 1`, evento `reprogramar_suelta` con `motivo`, `causa` y `resumen` «oct-2026 y nov-2026 → feb-2027 (300 u)» | `compra_cambio`, `no_pertenece`, `no_editable`, `sigue_vencida`, `llegada_antes_de_compra`, `motivo_requerido`, `causa_requerida`, `excede_entrega`, `max_entregas`, `reparto_sin_vector` |
| `quitar_recepcion` (0025) | **`create or replace`, misma firma** | Igual que hoy, más: una recepción con `cierre_id` → `recepcion_de_cierre` | los de hoy y `recepcion_de_cierre` |
| `agrupador_mover_entregas` (0032) | **`create or replace`, misma firma** | Igual que hoy, más: al sacar unidades **sin asignación** de una entrega, lo libre resta también las recepciones dirigidas a su parte suelta (`excede_entrega`). La guarda de lo vinculado a una asignación ya existe | los de hoy |
| `guardar_linea` (0049) | **`create or replace`, misma firma** | Igual que hoy, más: una entrega con recepciones dirigidas debe seguir en la lista nueva, en el mismo mes, con `unidades ≥ Σ asignaciones + Σ dirigidas a su parte suelta`; si no → `entrega_con_cierre` con `detalle = { periodo, cerradas }`. Va justo después de `entrega_asignada` | los de hoy y `entrega_con_cierre` |
| `compra_foto` (0025) | **`create or replace`, misma firma** | Suma `entrega_id`, `asignacion_id` y `cierre_id` a cada recepción de la foto | — |

**No se tocan**: `importar_compra` (0034), `aplicar_movimiento_agrupador` (0038), `cambiar_estado_agrupador` (0038), `embarque_validar` (0048), `crear_compra`, `editar_compra`, `quitar_linea` y `confirmar_compra` (0049). Sus guardas actuales ya cubren lo cerrado (§0.2).

**Huella del flujo**: no cambia. Cerrar, deshacer y reprogramar suben `compras.revision` e insertan en `compra_eventos`, que ya están en `flujo_huella_base()`.

### 3.6 Lógica pura (TS, sin I/O)

1. **`pendientesPorEntrega` v4** (`src/lib/compras/pendientes.ts`; recoge §3.7 de 08b). `RecepcionParaPendientes` suma `entrega_id?: string | null`. Orden: (i) las recepciones **dirigidas** consumen primero su entrega (hasta sus unidades; lo que exceda, que no debería ocurrir, sigue el FIFO); (ii) las heredadas, FIFO como hoy, sobre lo libre; (iii) lo cancelado, de la última entrega hacia atrás. **Sin recepciones dirigidas, el resultado es idéntico al de hoy** (regresión con todos los casos de M8). `VERSION_METODO_FLUJO` sube de **3 a 4** (`src/lib/flujo/tipos.ts`).
2. **`pendientesPorAsignacion`** (en `movimiento.ts`, **reemplaza** a `estimarPendientesAsignaciones`; misma salida `PendienteAsignacion` más `suelta` por entrega). Dentro de cada entrega, con lo que le tocó en (1): primero las recepciones con `asignacion_id` cubren su asignación; después las dirigidas a la parte suelta cubren esa parte; después lo heredado cubre las asignaciones en el orden de hoy y la parte suelta al final. `estimada = true` solo si a esa asignación le tocó algo heredado. La usan `pendientesDe` (tarjetas y detalle), `planPasarPendientes` y `llegadas.ts`.
3. **`entregasSinAsignar` / `sinEmbarque`** (`tarjetas.ts`): `sin_asignar` resta además las recepciones dirigidas a la parte suelta. Sin cierres, igual que hoy; la tarjeta «Sin embarque» y la pestaña «Sin agrupador» dejan de ofrecer lo cerrado.
4. **`src/lib/compras/agrupadores/llegadas.ts`** (nuevo, puro): `llegadasVencidas({ embarques, asignacionesPorEmbarque: AsignacionTarjeta[], sueltas, kPrima })` arma los grupos de §2 **con las mismas entradas que las tarjetas de 08f** (exporta y usa `cuenta` de `tarjetas.ts`: no la copia): por embarque, el vencido total, por paquete (con «Sin paquete»), lo no vencido del mismo embarque (para avisarlo: «T2 llega ene-2027»), compras con OC y unidades por compra, `estimado`, `borradores_excluidos`, `desalineada`; por compra sin embarque, sus entregas vencidas; los embarques vacíos vencidos (`ingreso.por_ingresar = 0`, `planificado`/`en_transito`, `periodo_llegada ≤ k'`); totales para la alerta.
5. **`planCerrar(grupos pedidos, llegadas, kPrima)`** → `{ plan, huella_plan, vista_previa }`. `huella_plan` = md5 estable de grupos, recepciones y revisiones (como 08b-1b).
6. **`planReprogramarSuelta(compra, periodo, contexto)`** → movimientos y repartos (vector de la temporada del mes destino, con el mismo ayudante de repartos que `planPasarPendientes`) y `huella_plan`.
7. **`planReprogramarEmbarque` y `planReprogramarPaquete`** (en `llegadas.ts`): **no son planes nuevos**; arman la entrada de `planCambiarFechas` / `planIngresoPaquete` (§4.2) y, sobre su resultado, comprueban que no quede vencido (`sigue_vencida`).

### 3.7 Orden de despliegue (la `0050` y `0.24.0` van juntas; la `0051` va antes de `0.24.1`)

> **Construido (`0.24.1`):** la `0051` (ajustes de `deshacer_cierre_llegada`, §15 punto 14) se aplicó en Vector2 el 2026-12-05, con la `0.24.0` ya publicada, y quedó registrada en `migraciones_aplicadas` (md5 de `pg_get_functiondef` igual al local; `anon` y `authenticated` sin `execute`). Es inocua para el código `0.24.0`: mantiene la firma y el contrato de salida de la función y solo cambia en qué estado queda el embarque al deshacer y cuándo responde `no_editable`, un motivo que ese código ya conocía. Después se publica `0.24.1 · M8 e`.

> **Construido (corrige lo especificado):** la `0050` **ya no es inocua** para el código anterior. Por la defensa en SQL que pidió seguridad (§15, punto 1), `registrar_recepciones` rechaza con `mes_cerrado_usar_cierre` toda recepción **sin** `cierre_id` con `recibida_periodo ≤ flujo_k_prima()`. El código `0.23.0` no conoce ese motivo: «Confirmar ingreso» con un mes cerrado y «Aceptar sugerencia» de la Conciliación responderían `500`. Por eso **la `0050` se aplicó en Vector2 el 2026-12-04 en la misma ventana en que se publicó `0.24.0 · M8 e`**, sin dejar el código viejo corriendo sobre la base nueva. Si hubiera que volver a `0.23.0`, esos dos botones fallan hasta reponer la `registrar_recepciones` de la `0025`.

Lo especificado era: las columnas son nulas y nadie las escribe; la tabla nueva está vacía; las funciones reemplazadas solo cambian si llegan las claves nuevas (`registrar_recepciones`) o si existen recepciones de cierre o dirigidas (`quitar_recepcion`, `agrupador_mover_entregas`, `guardar_linea`), que hasta el código de 08e no existen; `compra_foto` solo suma claves a las fotos de los eventos. Eso sigue siendo cierto para todo salvo la defensa de `registrar_recepciones`. Se aplica con `execute_sql`, y `datos` verifica `security invoker`, `search_path` vacío y `execute` solo para `service_role`.

## 4. Contratos de API

Toda ruta empieza con su guard, usa `supabaseAdmin()` solo desde el handler, lee el cuerpo con `leerCuerpo` y responde con `ok({ data })` / errores de `src/lib/api/respuestas.ts`. Ninguna escribe tablas de compras fuera de `.rpc(` (prueba estática de M8). Los mensajes de cada motivo van en `MENSAJE_ERROR_AGRUPADOR` y su homólogo de compras.

### 4.1 Esquemas zod (`src/lib/compras/agrupadores/llegadas-esquemas.ts`)

```ts
const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const grupoCerrar = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("embarque"), embarque_id: uuid, revision: revisionSchema }),
  z.strictObject({ tipo: z.literal("paquete"), paquete_id: uuid, revision_embarque: revisionSchema }),
  z.strictObject({ tipo: z.literal("compra"), compra_id: uuid, revision: revisionSchema }),
]);
export const cerrarLlegadasSchema = z.strictObject({
  grupos: z.array(grupoCerrar).min(1).max(50),   // varios = «Cerrar seleccionados»; un paquete va solo
  k_prima: mes,
  nota: z.string().trim().max(200).optional(),
  huella_plan: z.string().regex(/^[0-9a-f]{32}$/).optional(), // obligatoria sin ?previsualizar=1 (409 plan_cambio si falta o no coincide)
}).refine((b) => !b.grupos.some((g) => g.tipo === "paquete") || b.grupos.length === 1, { message: "Un paquete se cierra solo, desde su embarque." })
  .refine((b) => new Set(b.grupos.map(idDeGrupo)).size === b.grupos.length, { message: "Hay grupos repetidos." });

export const deshacerCierreSchema = z.strictObject({ motivo: z.string().trim().min(1).max(300) });

const base = { motivo: z.string().trim().min(1).max(300), causa: z.enum(CAUSAS_FECHA), k_prima: mes, huella_plan: huellaPlan.optional() };
export const reprogramarLlegadaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("embarque"), embarque_id: uuid, revision: revisionSchema, fecha_ingreso_stock: fechaIso, ...base }),
  z.strictObject({ tipo: z.literal("paquete"), paquete_id: uuid, revision_embarque: revisionSchema, fecha_ingreso_stock: fechaIso, ...base }),
  z.strictObject({ tipo: z.literal("compra"), compra_id: uuid, revision: revisionSchema, periodo: mes, ...base }),
]);
```

Reutiliza `uuid`, `revision`, `fechaIso`, `huellaPlan` y `causaFecha` de `agrupadores/esquemas.ts` (se exportan si hoy no lo están). Las rutas `…/embarques/[id]/fechas` y `…/paquetes/[id]/ingreso` **no cambian**.

### 4.2 Rutas nuevas

| Ruta | Método | Guard | Cuerpo / consulta | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/compras/llegadas` | GET | `requireUser` (todos ven todo, decisión 28) | `?solo=mios` opcional (responsable efectivo) | `LlegadasApi = { estado: "ok", k_prima, periodo_actual, grupos: GrupoLlegadaApi[], vacios: EmbarqueVacioApi[], totales: { llegadas, embarques, compras, unidades }, cierres_recientes: CierreApi[] }` (cierres de los últimos 60 días, máx. 100) o `{ estado: "sin_mes" }`. Cada grupo `embarque` trae su `EmbarqueApi` de 08f (para pintar la misma tarjeta) | `500` solo si falla la lectura |
| `/api/compras/llegadas/resumen` | GET | `requirePlanner` | — | `{ estado: "ok", k_prima, periodo_actual, llegadas, embarques, compras, unidades }` o `{ estado: "no_disponible" }` | **Nunca `5xx`** (como `/api/seguimiento/resumen`): si algo falla o no hay mes publicado, `200` con `no_disponible` |
| `/api/compras/llegadas/cerrar` | POST | `requirePlanner` | `cerrarLlegadasSchema`; `?previsualizar=1` | Vista previa: `{ huella_plan, grupos: [{ tipo, rotulo, unidades, compras, no_vencido, borradores_excluidos, estado_embarque_despues, fija_paquete }], unidades, texto }`. Confirmado: `{ lote_id, cierres, compras, embarques }` | `400`; `404 no_encontrado`; `409 periodo_cambio` («Se publicó dic-2026: recargamos»), `plan_cambio`, `sin_vencido`, `agrupador_cambio`, `compra_cambio`, `no_pertenece`, `no_vencida`, `recepcion_antes_de_compra`, `excede_pendiente`, `embarque_no_editable`, `fechas_incoherentes`, `conflicto_reintentar`; *construido (`0.24.1`):* `fecha_compra_posterior` (una compra con fecha de un mes posterior al de su llegada: el mensaje nombra la compra y pide corregir su fecha; `recepcion_antes_de_compra` lleva el mismo consejo) |
| `/api/compras/llegadas/cierres/[id]/deshacer` | POST | `requirePlanner` | `deshacerCierreSchema` | `{ cierre_id, compras }` | `400`; `404 no_encontrado`; `409 ya_revertido`, `cierre_modificado`, `saldo_cerrado`, `no_editable` (*construido, `0051`:* también si el embarque o el paquete del cierre está cancelado; mensaje «Una de las compras de este cierre, su embarque o su paquete está cancelado: no se puede deshacer.»), `agrupador_cambio`, `compra_cambio` |
| `/api/compras/llegadas/reprogramar` | POST | `requireUser` (los tres roles, como hoy las fechas: 08b §0.3) | `reprogramarLlegadaSchema`; `?previsualizar=1` | Vista previa: embarque y paquete, el `PlanFechasApi` de hoy; compra, `{ huella_plan, desde: Mes[], hacia, unidades, avisos }` (`cambia_temporada`, `entregas_fusionadas`). Confirmado: `{ tipo, objeto_id, desde, hacia, unidades }` | `400`; `404`; `409 sigue_vencida`, `periodo_cambio`, `plan_cambio`, `sin_vencido`, `agrupador_cambio`, `compra_cambio`, `embarque_no_editable`, `embarque_con_recepciones`, `asignacion_con_recepciones`, `no_editable`, `llegada_antes_de_compra`, `excede_entrega`, `max_entregas`, `reparto_sin_vector` |

**Qué hace `reprogramar` por tipo** (todo en `src/lib/compras/agrupadores/servicio.ts`, sin duplicar planes):

- **`embarque`**: comprueba `k_prima` = `kPrimaDe` (`periodo_cambio`) y `fecha_ingreso_stock ≥` primer día de `k'+1` (`sigue_vencida`). Arma una `EntradaCambiarFechas` y la pasa por el mismo `ejecutar` que usa `cambiarFechasEmbarque`: `fecha_ingreso_stock` nueva **solo si** lo vencido incluye asignaciones sin ingreso propio (las que siguen al embarque); `paquetes: [{ id, fecha_ingreso: nueva }]` para cada paquete abierto con ingreso propio en un mes `≤ k'` y vencido > 0. Así se mueve **solo lo pendiente**: los paquetes cerrados (fijados, §3.4 d) y los de meses futuros no se tocan. El Ingreso CD no cambia (el embarque queda «Retrasado» en 08f, decisión 232). Después del plan, si alguna asignación con pendiente sigue en un mes `≤ k'` → `sigue_vencida`.
- **`paquete`**: el mismo `ejecutar` que `ingresoDePaquete`, con la fecha nueva (mismo mínimo).
- **`compra`**: `planReprogramarSuelta` y la RPC `reprogramar_compra_suelta`.

### 4.3 Rutas que cambian o se retiran

| Ruta | Qué pasa |
|---|---|
| `POST /api/flujo/conciliacion/aceptar` («Aceptar sugerencia») | **Se borra**: registra recepciones por línea, contra el punto 4 de Javier (§8) |
| `POST /api/compras/[id]/recibir` («Confirmar ingreso», por línea) | Se conserva solo para meses **`> k'`** (llegó en el mes abierto y aún no está publicado). Con algún `recibida_periodo ≤ k'` → **`409 mes_cerrado_usar_cierre`** («Ese mes ya está cerrado: ciérralo en Viajes y embarques › Por cerrar, por embarque o por compra»). *(A confirmar, §11 punto 3.)* |
| `DELETE /api/compras/[id]/recepciones/[recepcionId]` | Igual, más `409 recepcion_de_cierre` |
| `POST /api/compras/[id]/lineas` y `…/lineas/[lineaId]` (08g) | Mapean el motivo nuevo `entrega_con_cierre` a `409` |
| `GET /api/compras/embarques`, `/embarques/[id]`, `/agrupadores/sin-asignar` | Sin cambio de contrato; los pendientes salen de `pendientesPorAsignacion` (exactos tras un cierre) |
| `GET /api/flujo`, `/fila`, `/huecos`, `/conciliacion`, `PUT /api/flujo/parametros` | **Sin cambio de contrato** en esta entrega (§8) |

## 5. Pantallas (kit de Vector2: `Alert`, `Tabs`, `Card`, `Modal`, `Field`, `Chips`, `Badge`, `EmptyState`; `es-PE`; 390 px)

### 5.1 La alerta al entrar

- **Dónde**: en **Inicio** (debajo de `AvisoSeguimiento` y `AccesoMesa`, con su mismo patrón: componente cliente `AvisoLlegadasVencidas` en `src/components/compras/aviso-llegadas.tsx` que lee `/api/compras/llegadas/resumen`, no ocupa lugar mientras carga y no pinta nada con 0, con `no_disponible` o si falla) y en la cabecera de **Huecos, Flujo mensual, Compras y Viajes y embarques**, donde **reemplaza** a `AvisoPorConfirmar` (que se borra). No va en el layout: se leería en cada navegación sin servir.
- **Quién**: **admin y planner**. El componente se monta solo si el rol es admin o planner (`requirePlanner` en el resumen). El comprador no la ve, pero sí la pestaña (decisión 28).
- **Texto** (ámbar, `Alert tono="alerta"`; la primera frase es la de Javier, literal):
  > **Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar.** 3 llegadas con ingreso anterior a diciembre 2026 (2 embarques y 1 compra sin embarque · 850 u). El stock está cargado hasta noviembre 2026: ciérralas si ya llegaron (no mueve stock) o reprográmalas si no. **[Revisar]**

  «Revisar» abre `/compras/agrupadores?pestana=por-cerrar`.
- **Costo**: el resumen lee el mismo mundo que `GET /api/compras/embarques` (compras, líneas, entregas, asignaciones, recepciones, embarques, paquetes) más `kPrimaDe`, y calcula en memoria. Presupuesto **≤ 500 ms en caliente** con el volumen de hoy; `backend` lo mide en T2 y lo deja en el CHANGELOG. Sin caché en la primera versión.

### 5.2 Pestaña «Por cerrar» (Compras › Viajes y embarques, `?pestana=por-cerrar`; visible para los tres roles)

No es una página nueva: es una pestaña más de `/compras/agrupadores` (`PESTANAS` en `vista-agrupadores.ts`: Embarques · **Por cerrar (n)** · Viajes · Sin agrupador · Importar), para reutilizar el contexto, las tarjetas y los mensajes de 08f. **No aplica el viaje activo** (se oculta `BarraViajeActiva`, como en Importar): muestra todo lo vencido, y la cabecera lo dice.

- **Cabecera**: «Stock cargado hasta **nov-2026** · periodo actual **dic-2026** · **3 llegadas · 850 u** por cerrar o reprogramar. Todo esto el flujo lo sigue esperando en dic-2026.» Chips: **Todas · Mis embarques** (responsable efectivo) · **Embarques · Compras sin embarque**. Orden: ingreso al stock, del más antiguo al más reciente.
- **Una tarjeta por embarque**: la `TarjetaEmbarque` de 08f tal cual (insignia «Ingreso vencido», cifras, desglose, validación), con un pie propio: «**Vencido: 300 u**» (y «*T2 llega ene-2027: no se cierra*» si hay no vencido) y los botones **[Cerrar] [Reprogramar]**, más la casilla de selección (solo admin y planner). Despliegue «Ver paquetes»: cada paquete con ingreso al stock y vencido, con **[Cerrar paquete] [Reprogramar paquete]** (solo aquí se actúa por paquete), «Sin paquete: 200 u», y, de lectura, las compras con OC y unidades por compra (no por línea) y los avisos (`estimado`, `desalineada`, `borradores_excluidos`).
- **Una tarjeta por compra sin embarque**: «**Compra C-000052 · OC 4512** · Taller Lima Centro · sin embarque · oct-2026 y nov-2026 · **300 u**» con **[Cerrar] [Reprogramar]** y casilla.
- **Cerrar en bloque**: con casillas marcadas aparece la barra «**Cerrar seleccionados (3 · 850 u)**». Hasta 50 (embarques y compras; los paquetes no se marcan).
- **Embarques vacíos**: plegable al final, «**12 embarques con fecha anterior a dic-2026 y sin nada por ingresar**», con casillas y «Marcar como recibidos» (el mismo cierre con `unidades = 0`, §3.4 c). Solo admin y planner.
- **Vacía**: `EmptyState` «No hay llegadas por cerrar: todo lo que debía entrar hasta nov-2026 está cerrado o reprogramado.» Sin mes publicado: «Todavía no hay stock cargado: no hay con qué comparar.»
- **En la pestaña Embarques** (08f): la insignia «Ingreso vencido» pasa a ser un enlace a «Por cerrar» (cumple 08f §2), y la tarjeta «Sin embarque» suma la línea «1 compra con ingreso vencido · Por cerrar» si la hay.
- **Validaciones visibles**: si al confirmar responde `periodo_cambio`, `plan_cambio`, `compra_cambio` o `agrupador_cambio`: «Los datos cambiaron (se publicó un mes o alguien movió una compra). Recargamos la lista.» y recarga.

### 5.3 Diálogos

**Cerrar** (uno o en bloque; `Modal` con la vista previa de `?previsualizar=1`):

> **Cerrar 3 llegadas · 850 u, a tu nombre.**
> **No mueve stock**: estas unidades ya están en el stock cargado (oct y nov-2026). Solo dejan de contarse como por recibir y el flujo deja de esperarlas en dic-2026.
> - Embarque 261102 · 250 u · pasa a Recibido
> - Embarque 261101 · 300 u · sigue En tránsito (T2, 200 u, llega en ene-2027 y no se cierra)
> - Compra C-000052 · OC 4512 · 300 u
>
> Si algo no llegó, cancela y reprográmalo antes. Nota (opcional): [ ] **[Cerrar sin mover stock]**

Al cerrar un paquete sin ingreso propio, la vista previa añade: «El paquete T1 queda con ingreso propio el 20-nov-2026 (el que ya tenía), para que reprogramar el resto del embarque no lo mueva.» El botón se desactiva al primer clic.

**Reprogramar** (uno solo para los tres tipos, `dialogo-reprogramar-llegada.tsx`, nuevo y simple: no reutiliza el diálogo de seis hitos):
- Embarque o paquete: «**Nuevo ingreso al stock**» (fecha; el selector no ofrece días anteriores al **01-dic-2026**, `k'+1`). Compra sin embarque: «**Nuevo mes de llegada**» (desde dic-2026).
- Motivo (obligatorio, ≤ 300) y causa (`CAUSAS_FECHA`, obligatoria).
- Vista previa antes de confirmar: «Embarque 261101 · 300 u de nov-2026 → dic-2026 (las directas y T1). T2 no cambia.» / «C-000052 · oct-2026 y nov-2026 → feb-2027 · 300 u».
- El Ingreso CD no se toca: el embarque queda «Retrasado · en CD desde 20-nov-2026» en la pestaña Embarques.

### 5.4 Cerradas recientemente y Deshacer

Debajo de la lista, plegable «**Cerradas en los últimos 60 días (n)**»: fecha y hora, quién, qué (Embarque 261102 / Paquete T1 de 261101 / Compra C-000052), unidades, `k'` con que se cerró, nota y **[Deshacer]** (solo admin y planner) o «Deshecho por P el 05-dic: *motivo*». Deshacer pide motivo obligatorio y confirma: «Se borran las 250 u cerradas de Embarque 261102; vuelven a esperarse en dic-2026 y el embarque vuelve a Planificado.» Un bloque se deshace grupo por grupo.

### 5.5 Cómo se ve un cierre en otras pantallas

- **Detalle de la compra**: la recepción se muestra «Cerrada sin mover stock · Embarque 261102 · oct-2026 · P · 04-dic», sin «Quitar» y con «Deshacer desde Por cerrar». Una entrega vencida ya no ofrece «Confirmar ingreso» con un mes cerrado: dice «Vencida · se cierra con su embarque» (o «con su compra») y enlaza a la pestaña. El historial muestra `cerrar_llegada`, `deshacer_cierre` y `reprogramar_suelta` (con su causa).
- **Detalle del embarque**: estado Recibido con «Cerrado sin mover stock el 04-dic (P)»; el paquete, «Cerrado sin mover stock». Historial con los eventos.
- **Captura manual (08g)**: el aviso `entrega_pasada` dice «Esta entrega es de un mes ya cargado: al confirmar quedará en Por cerrar». Editar una línea con entregas cerradas que las quite o las baje responde «Esa entrega tiene unidades cerradas sin mover stock: deshaz el cierre antes» (`entrega_con_cierre`).

### 5.6 Qué ve cada rol

| Acción | admin | planner | comprador |
|---|:-:|:-:|:-:|
| Ver la alerta (Inicio y cabeceras) | ✓ | ✓ | — |
| Ver la pestaña «Por cerrar» y las cerradas recientemente | ✓ | ✓ | ✓ |
| Cerrar (uno, en bloque, embarques vacíos) | ✓ | ✓ | — |
| Deshacer un cierre | ✓ | ✓ | — |
| Reprogramar embarque, paquete o compra sin embarque | ✓ | ✓ | ✓ |

## 6. Reglas de negocio (cada una con su prueba en vitest; las de SQL, también en el humo)

Invariantes de las funciones (I-E):

- **I-E1** Nunca se cierra una unidad con mes de ingreso `> k'` ni de una compra en `borrador` o `cancelada`.
- **I-E2** Cerrar no escribe en `venta_stock_mensual`, `cargas_venta_stock` ni ninguna tabla de stock, ni cambia fechas ni hitos del embarque (prueba estática sobre el cuerpo de `cerrar_llegadas` y humo con `md5` de esas tablas antes y después). La única fecha que puede escribir es el ingreso propio de un paquete que no lo tenía, con el mismo mes (§3.4 d).
- **I-E3** `unidades_recibidas + unidades_canceladas ≤ unidades` en cada línea (el `check` existente).
- **I-E4** Toda recepción dirigida es de la línea de su entrega; con asignación, `asignacion.entrega_id = entrega_id`; `Σ` recepciones con esa `asignacion_id` `≤ asignacion.unidades`.
- **I-E5** `Σ` dirigidas a la parte suelta de una entrega `≤ entrega.unidades − Σ asignaciones` de esa entrega; `Σ` dirigidas a una entrega `≤ entrega.unidades`.
- **I-E6** Un cierre se hace y se deshace entero: después de deshacer no queda ninguna recepción con su `cierre_id`, `revertido_at` no es nulo y no se vuelve a revertir.
- **I-E7** Cada cierre y cada reversión deja un evento por compra y, si es de embarque o paquete, uno de agrupador; `compra_cierres_llegada` no admite otro `update` que la reversión ni ningún `delete` (también con `service_role`).
- **I-E8** `flujo_k_prima()` = `hastaPorDefecto(publicados, hoyLima)` para cualquier juego de cargas.
- **I-E9** Después de cerrar o reprogramar, `agrupadores_desalineados()` sigue en 0 filas (el humo lo exige).

| | Regla | Prueba (datos del ejemplo de §2 salvo que se diga) |
|---|---|---|
| R-1 | **Vencido respecto de `k'`, no del calendario** | `k' = nov` el 04-dic: 261101 (nov), 261102 (oct) y C-000052 vencidos; T2 (ene) no. Con noviembre sin publicar (`k' = oct`): solo 261102 y la entrega de oct de C-000052; la alerta dice «anterior a noviembre 2026» |
| R-2 | **Grupos, nunca líneas; coherente con 08f** | `llegadasVencidas` da 2 embarques y 1 compra; ningún grupo es de línea; C-000052 junta sus dos líneas (300 u). El vencido de cada embarque = `Σ ingreso.por_mes` con mes `≤ k'` de su tarjeta 08f, y un embarque está en la lista **si y solo si** su insignia es «Ingreso vencido». La alerta cuenta 3 llegadas |
| R-3 | **Cerrar un embarque** | Cerrar 261101: 2 recepciones dirigidas (directa 200 y T1 100), `recibida_periodo = 2026-11-01`, `fecha_recepcion = 2026-11-30`, `origen = cierre`; C-000031 sigue `confirmada` (le quedan 200 u en ene); 261101 sigue `en_transito`; el flujo baja 300 u en dic-2026 y ene-2027 no cambia; el stock de los meses cerrados no cambia |
| R-4 | **Pendiente exacto con recepción heredada** | 261102: heredada de 150 en oct → pendiente 250 (`estimada = true`); cerrar crea una dirigida de 250; C-000040 pasa a `recibida`; 261102 pasa a `recibido` |
| R-5 | **Compra sin embarque** | Cerrar C-000052: 2 recepciones con `entrega_id` y sin `asignacion_id` (oct 200, nov 100); la compra pasa a `recibida`; la tarjeta «Sin embarque» de 08f deja de sumarlas |
| R-6 | **En bloque, todo o nada** | Cerrar los tres en un `POST`: 3 cierres con el mismo `lote_id`; si C-000052 cambió de `revision` entre la vista previa y la confirmación → `409 compra_cambio` y no se escribe ninguno |
| R-7 | **Paquete solo y fijado** | Cerrar T1: 1 recepción de 100; T1 queda con ingreso propio 20-nov-2026 (`paquete_ingreso_fijado`), ninguna entrega se mueve; 261101 sigue `en_transito` con 200 u vencidas sin paquete. Mandar T1 con otro grupo → `400` |
| R-8 | **Reprogramar el resto después de cerrar un paquete** | Tras R-7, reprogramar 261101 al 05-dic-2026: las 200 directas pasan a dic; T1 (cerrado y fijado) y T2 no se mueven; sin `embarque_con_recepciones`; `agrupadores_desalineados()` = 0 |
| R-9 | **Nada vencido** | Cerrar T2 → `409 sin_vencido`. Cerrar 261101 ya cerrado → `409 sin_vencido` |
| R-10 | **Embarque vacío** | `planificado`, Ingreso CD 10-mar-2026, sin asignaciones → cierre con `unidades = 0` y estado `recibido`; el mismo con Ingreso CD 10-ene-2027 → `409 no_vencida` |
| R-11 | **`k'` que cambia** | Vista previa con `k_prima = 2026-11`; se publica diciembre (hoy en enero) → `409 periodo_cambio`. Un cierre hecho con `k' = nov` sigue valiendo con `k' = dic`. Si se retira la carga de noviembre (`k' = oct`), la recepción de cierre de nov suma 300 u en nov como ingreso del flujo |
| R-12 | **Deshacer** | Deshacer el cierre de 261102 con motivo: borra la recepción de 250, C-000040 vuelve a `confirmada`, 261102 vuelve a `planificado`, `revertido_at` lleno, eventos `deshacer_cierre`; repetir → `409 ya_revertido`; sin motivo → `400`; el comprador → `403`. Deshacer R-7 no suelta el ingreso fijado de T1 |
| R-13 | **Deshacer con saldo cerrado** | C-000040 con una línea 2 de 100 u en un embarque de ene-2027; se cierra 261102 y después se cancela C-000040 (cierra el saldo) → deshacer responde `409 saldo_cerrado` y no escribe nada |
| R-14 | **Quitar una recepción de cierre** | `DELETE …/recepciones/R` con R de un cierre → `409 recepcion_de_cierre`, sin escribir nada |
| R-15 | **Reprogramar una compra sin embarque** | C-000052 a feb-2027 con causa `produccion`: oct y nov se funden en una entrega de feb de 300 u; el flujo pasa 300 u de dic-2026 a feb-2027; evento `reprogramar_suelta` con `causa`; a nov-2026 → `409 sigue_vencida`; sin causa → `400`; el comprador → `200` |
| R-16 | **Reprogramar un embarque** | 261102 al 05-dic-2026 → la asignación pasa a dic, el Ingreso CD sigue 15-oct y la tarjeta 08f dice «Retrasado»; al 28-nov → `409 sigue_vencida`. Embarque con paquete de ingreso propio vencido (oct) y resto en nov: el paquete también pasa a la fecha nueva |
| R-17 | **`flujo_k_prima` = `kPrimaDe`** | Cargas publicadas sep, oct, nov; hoy 04-dic → nov; hoy 30-nov → oct; sin cargas → nulo (la pestaña dice `sin_mes`; el resumen, `no_disponible`) |
| R-18 | **Pendientes v4: regresión y dirigidas** | Todos los casos de las reglas 4, 13 y 31 de la ficha 08 dan lo mismo sin recepciones dirigidas; `pendientesPorAsignacion` da lo mismo que `estimarPendientesAsignaciones` sin dirigidas. Línea de 500 con sep 200 (embarque A) y nov 300 (embarque B) y heredada de 100 en oct: hoy sep 100 y nov 300; cerrar B (300 dirigidas a nov) → sep 100, nov 0; A sigue vencido con 100 y B ya no aparece |
| R-19 | **Mover lo cerrado** | `pasar_pendientes` desde 261101 después de cerrar no mueve las 300 u cerradas; asignar la parte suelta de C-000052 ya cerrada → `excede_entrega` (TS y SQL); cambiar fechas de 261102 recibido → `embarque_no_editable`; `guardar_linea` que quita la entrega de oct de C-000052 cerrada → `409 entrega_con_cierre` |
| R-20 | **Borradores** | Un borrador asignado a 261102 no se cierra; la vista previa dice `borradores_excluidos = 1`. *Construido (`0.24.1`, decisión 258):* 261102 **no** pasa a `recibido` (sigue `planificado`) y la vista previa avisa que tiene la compra borrador y que hay que confirmarla o quitarla del embarque; sin el borrador, pasa a `recibido` |
| R-21 | **Alerta** | Con 0 vencidos `AvisoLlegadasVencidas` no pinta nada; con el ejemplo, el texto de §5.1 empieza con la frase de Javier y dice «3 llegadas… 850 u… diciembre 2026… noviembre 2026»; si el resumen falla, no pinta nada y la página no se rompe; solo se monta para admin y planner; `AvisoPorConfirmar` ya no existe en `src/` |
| R-22 | **Confirmar ingreso a mano** | `POST /api/compras/[id]/recibir` con `2026-12` → `200`; con `2026-11` → `409 mes_cerrado_usar_cierre` |
| R-23 | **Aceptar sugerencia retirada** | No existe `src/app/api/flujo/conciliacion/aceptar/`; ningún archivo de `src/` llama a esa ruta; la pestaña Conciliación no tiene botón «Aceptar» |
| R-24 | **Validación de 08f** | Validar 261101, cerrarlo → la validación queda no vigente con `desactualizada_por: "revision"`: `cerrar_llegadas` sube la `revision` del embarque (§3.4 c) y `validacionVigente` mira primero la revisión. La huella del contenido también cambia (bajó el pendiente), pero el motivo que se informa es la revisión |
| R-25 | **Permisos y estáticos** | En `tests/api.guards.roles.test.ts`, la lista de escrituras de M8 pierde `POST flujo/conciliacion/aceptar` y suma `POST compras/llegadas/cerrar` y `POST compras/llegadas/cierres/[id]/deshacer` (exigen rol; el comprador recibe `403` sin tocar tablas) y `POST compras/llegadas/reprogramar` (no exige rol, como las fechas); `GET compras/llegadas/resumen` exige rol |
| R-26 | **Fecha de compra posterior** (`0.24.1`, decisión 257) | C-000052 con fecha de compra 01-dic-2026 y entregas de oct y nov: la tarjeta no ofrece [Cerrar] ni casilla y muestra «La compra C-000052 tiene fecha 01-dic-2026, posterior al mes en que llegó (oct-2026): corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.» con «Abrir C-000052»; [Reprogramar] sigue; el `POST` de cerrar responde `409 fecha_compra_posterior` sin escribir; en un embarque, una sola compra así bloquea el embarque entero |
| R-27 | **Deshacer saca de Recibido** (`0051`, decisión 260) | Cerrar T1 y después el resto de 261101 (pasa a `recibido`); deshacer el resto → 261101 vuelve a `en_transito`; en el otro orden, deshacer T1 con el resto vigente → deja de estar `recibido`. Un solo cierre que lo pasó a recibido sigue volviendo a su estado anterior. Con el embarque o el paquete cancelado → `409 no_editable` sin escribir (humo `scripts/humo-0051.sql`) |
| R-28 | **Vence por la entrega** (`0.24.1`, decisión 259) | Asignación con ingreso en ene-2027 y entrega en nov-2026: vencida (insignia y «Por cerrar»). Asignación con ingreso en nov-2026 y entrega en ene-2027: no vencida; el flujo la espera en ene-2027 y la tarjeta la muestra como lo no vencido de ese mes |

## 7. Casos borde

| Caso | Qué pasa |
|---|---|
| Embarque con paquetes de meses distintos (T1 sin ingreso propio en nov, T2 en ene) | Solo lo de nov es vencido. «Cerrar» el embarque cierra lo directo y T1; T2 queda y el embarque sigue en tránsito. La tarjeta lo dice |
| Paquete con ingreso propio vencido dentro de un embarque no vencido (embarque al 05-dic, T3 con ingreso propio el 25-nov) | El embarque aparece solo con T3; «Cerrar» cierra solo T3 y el embarque no cambia de estado; «Reprogramar» mueve solo T3 |
| Llegó una parte y otra no, dentro del mismo embarque | Si llegó un paquete: se cierra el paquete (queda fijado) y se reprograma el embarque (mueve solo lo pendiente, R-8). Si llegó lo directo y no un paquete: se reprograma el paquete y se cierra el embarque. Si la parte que no llegó no tiene paquete propio, se crea uno desde el detalle del embarque («Paquetes» y «Mover a paquete», 08b-1b) y se sigue igual |
| Reprogramar un embarque cuyas asignaciones directas ya están cerradas y al que se asignó después algo nuevo en el mismo mes | `aplicar_movimiento_agrupador` responde `embarque_con_recepciones`; el mensaje dice «Este embarque tiene partes cerradas sin mover stock: pasa lo pendiente a un paquete y reprograma el paquete, o pásalo a otro embarque». Caso raro: no se añade lógica nueva |
| Llegó **antes** de lo previsto (entrega de ene ya está en el stock de nov) | No es vencido. Camino: en Embarques, «Fechas» al mes real (la pantalla de hoy avisa `fecha_en_mes_cerrado` y lo permite), y queda en «Por cerrar» para cerrarlo. Sustituye a la sugerencia `adelantada` de la Conciliación |
| Entrega con recepciones heredadas parciales | Se descuentan con el FIFO de hoy y la asignación muestra «estimado» (R-4) |
| Compra cancelada | No cuenta, no aparece. Con saldo cerrado: pendiente 0, no aparece. Cancelada **después** de un cierre: las recepciones de cierre siguen valiendo; deshacer ese cierre → `saldo_cerrado` |
| `k'` cambia al publicar un mes | La lista crece; las vistas previas abiertas fallan con `periodo_cambio` y recargan |
| `k'` retrocede (se retira una carga en M5) | Lo cerrado en ese mes pasa a sumar como ingreso del mes (R-11); nada se reabre solo |
| Reimportación de «Por recibir» | `importar_compra` (0034) no toca entregas ni recepciones de líneas existentes: lo cerrado sigue cerrado. Una compra cancelada que se reimporta entra como nueva y, si su entrega es `≤ k'`, aparece en «Por cerrar» |
| Compra creada o confirmada a mano (08g) con entregas `≤ k'` | Aparece en «Por cerrar» al confirmarse (el aviso `entrega_pasada` lo anticipa) |
| Una línea en dos embarques vencidos | Cerrar uno sube la `revision` de la compra; la vista previa del otro da `plan_cambio` y recarga |
| Asignación desalineada | Manda el `periodo` de la entrega; se muestra `desalineada` con «Realinear» (08b) |
| Mes de la entrega anterior a la compra | *Construido (`0.24.1`):* [Cerrar] bloqueado con `fecha_compra_posterior`; se corrige la fecha de la compra (la mercadería ya está en el stock de ese mes; reprogramarla la contaría dos veces). Si en realidad llega después, se reprograma (R-26) |
| Lote al barrer sin reparto | Se cierra igual (una recepción `≤ k'` no se reparte en el flujo) |
| Dos personas cierran el mismo embarque | La segunda recibe `agrupador_cambio` o `compra_cambio` |
| Embarque con `fecha_llegada_real` (llegará con 08b-2; hoy siempre nula) | Su mes lo manda la fecha real: reprogramar el ingreso estimado no lo mueve y responde `sigue_vencida` con el detalle «tiene llegada real» |
| Recepción manual con mes `> k'` hecha antes | Sigue sumando en su mes; cuando ese mes se publica, deja de sumar sola (ya estaba así) |

## 8. Qué pasa con la Conciliación del flujo

La versión anterior de esta ficha la retiraba entera en esta entrega. **Se cambia (decisión 254, a confirmar §11 punto 8):** en `0.24.0 · M8 e` **se retira solo lo que confirma por línea y el aviso que llevaba a ella**; la pestaña queda como **informe de lectura**; el retiro completo pasa a una entrega posterior sin migración (**08e-2**) cuando Javier haya usado un mes el cierre por embarque.

| En esta entrega (08e) | Se queda, de lectura | Para 08e-2 (sin migración) |
|---|---|---|
| **Se borra** `POST /api/flujo/conciliacion/aceptar` y el botón «Aceptar sugerencia» de `pestana-conciliacion.tsx` (registra recepciones por línea: contra el punto 4 de Javier y saltaría el cierre por grupo). En su lugar, una línea: «Para cerrar o reprogramar llegadas vencidas, usa Viajes y embarques › Por cerrar» con enlace | `GET /api/flujo/conciliacion`, la comparación ingreso inferido / recepciones y sus avisos, el detalle de la fila, la hoja `CONCILIACION` del Excel y los umbrales de Parámetros | Borrar la pestaña, `conciliacion.ts`, la ruta GET, la hoja del Excel, los umbrales, `posible_doble_conteo` y los `con_respaldo_*` (§9 de la versión anterior de esta ficha, en el historial de git) |
| **Se borra** `AvisoPorConfirmar`; en Huecos, Flujo y Compras lo reemplaza `AvisoLlegadasVencidas` (§5.1) | El chip «Por confirmar» de Huecos, Flujo y Compras, que filtra filas y compras con algo vencido (coincide con «sin confirmar» de la frase de Javier) | Decidir con Javier si el «% directo observado» del detalle sigue |

**Por qué no retirarla entera esta noche:** con el cierre por embarque, la comparación se vuelve coherente sola (las recepciones de cierre caen en el mes de su stock, así que «ingreso sin registrar» baja) y sirve de control durante el primer mes; su retiro toca unos veinte archivos y diez suites de pruebas (flujo, Excel, tamaños, fixtures) que no aportan a lo que pidió Javier. Con «Aceptar sugerencia» fuera, no queda ningún camino para confirmar por línea en un mes cerrado.

## 9. Fuera de alcance

- **«Recibir embarque» con fecha real** (08b-2): registrar el día real de llegada y recepciones en un mes abierto. 08b-2 queda solo con eso y con «Volver a en tránsito»; el vínculo recepción–asignación y `VERSION_METODO_FLUJO = 4` se construyen aquí.
- Cierre parcial dentro de un grupo y cualquier acción por línea de producto.
- Mover entregas sueltas fuera de la reprogramación por compra (eso sigue siendo `guardar_linea` de 08g, por línea, con motivo).
- Cierre automático o por lote sin intervención de una persona; reabrir solo lo cerrado si se reemplaza una carga de stock.
- Notificaciones por correo o en el teléfono (la alerta es en pantalla).
- El retiro completo de la Conciliación (08e-2, §8).
- Una caché del resumen de la alerta (solo si la medición de T2 pasa del presupuesto).

## 10. Decisiones (registradas en `docs/DECISIONES.md` como la 246 a la 256)

> **Construido:** se registraron con los números definitivos **246 a 256**, en el mismo orden que la lista provisional (237 → 246 … 247 → 256), porque 08f usa la 231 a la 236 y 08g la 237 a la 245.

- **246 (de Javier, 2026-12-04, vigente)**: lo que vale para los meses cerrados es el stock cargado, no lo que Compras registre como recibido. Nada se confirma por línea en un mes cerrado: se retira «Aceptar sugerencia» (**retira la 55**). La 54 sigue en lo esencial: nada deja de contarse solo. (Provisional 231 y después 237; ya no dice «se retira la Conciliación»: ver 254.)
- **247**: lo vencido se mide contra `k'` (último mes cerrado y publicado, `kPrimaDe` / `flujo_k_prima()`), no contra el mes calendario; la alerta nombra el periodo actual `k'+1`.
- **248** (requisito de Javier): se cierra y se reprograma por embarque o paquete; lo que no tiene embarque, por compra (OC). Nunca por línea de producto. Cerrar es todo el vencido del grupo; no hay cierre parcial.
- **249**: cerrar = recepciones `origen = 'cierre'` dirigidas a su asignación o a la parte suelta de su entrega, en el mes de la entrega, escritas por `registrar_recepciones` ampliada bajo un registro `compra_cierres_llegada`. No toca stock, fechas ni hitos del embarque; el embarque pasa a recibido si no le queda pendiente. *Descartado*: cerrar el saldo (decisión 56).
- **250**: deshacer un cierre es una acción de admin o planner, con motivo, entera y sin plazo; una recepción de cierre no se quita suelta.
- **251**: las recepciones dirigidas consumen primero su entrega y su asignación (`pendientesPorEntrega` v4, `pendientesPorAsignacion`, `VERSION_METODO_FLUJO = 4`); absorbe §3.7 de 08b-2.
- **252**: la alerta sale al entrar (Inicio) y en las cabeceras de Huecos, Flujo, Compras y Viajes y embarques, solo para admin y planner, con la frase de Javier; la lista es la pestaña «Por cerrar» de Viajes y embarques, con las tarjetas de 08f, para los tres roles; el comprador reprograma.
- **253** (defecto): «Confirmar ingreso» a mano solo en meses posteriores a `k'`; con un mes cerrado, `409 mes_cerrado_usar_cierre`, comprobado en la API y otra vez en `registrar_recepciones` (§15, punto 1).
- **254**: la Conciliación queda como informe de lectura en `0.24.0 · M8 e` (sin «Aceptar sugerencia» y sin el aviso «Por confirmar»); su retiro completo va en 08e-2, sin migración.
- **255**: cerrar un paquete sin ingreso propio le fija como ingreso propio la fecha efectiva que ya tenía (mismo mes, sin mover entregas), para que reprogramar el resto del embarque mueva solo lo pendiente. Deshacer no la suelta.
- **256**: versión `0.24.0 · M8 e` y migración `0050`. Reprogramar desde «Por cerrar» es una ruta propia que reutiliza los planes de fechas de 08b-1b y cambia solo el ingreso al stock (no el Ingreso CD); las rutas de fechas no cambian. La `0050` y el código se publican juntos (§3.7).
- **257 a 261** (ajustes de `0.24.1`, tras la revisión independiente de diseño; detalle en §15, puntos 11 a 15): 257, fecha de compra posterior bloquea el cierre y se corrige la fecha, no se reprograma; 258, un embarque con compras en borrador asignadas no pasa a recibido; 259, el mes de vencimiento es el de la entrega; 260, la `0051`: deshacer saca al embarque de recibido si le queda pendiente y no deshace sobre un embarque o paquete cancelado; 261, versión `0.24.1 · M8 e` (parche) con la `0051`, aplicada sobre la `0.24.0` ya publicada.

## 11. A confirmar con Javier (se construye con la recomendación)

1. **Quién cierra**: admin y planner; el comprador solo reprograma. *Recomendación: así*, porque cerrar cambia lo que todos ven en el flujo sin prueba física; si Javier quiere que el comprador cierre sus embarques, se pasa la ruta a `requireUser`.
2. **El comprador reprograma desde «Por cerrar»**. *Recomendación: sí*, ya cambia fechas de embarques hoy (decisión 92).
3. **«Confirmar ingreso» por línea**: se bloquea en meses `≤ k'` y se conserva en meses abiertos hasta 08b-2. *Recomendación: así*. Alternativa: quitarlo del todo ya (más fiel a «nunca por línea», pero deja sin forma de registrar un ingreso en el mes abierto hasta 08b-2).
4. **Sin cierre parcial**: lo que no llegó se reprograma antes (§7). *Recomendación: así*; si en el uso aparece seguido, se añade «Cerrar y reprogramar el resto» por paquete.
5. **Mes de la recepción de cierre** = mes de la entrega, no `k'`. *Recomendación: así* (§3.4 a).
6. **Embarques vencidos sin nada por ingresar** (los del Excel de fechas): se marcan recibidos con el mismo cierre (`unidades = 0`). *Recomendación: sí*; la alternativa, cancelarlos, es irreversible.
7. **Fijar el ingreso propio del paquete al cerrarlo** (§3.4 d). *Recomendación: sí*: es la forma de que «reprogramar» mueva solo lo pendiente sin reescribir las funciones de movimiento.
8. **Conciliación**: queda de lectura y se retira entera en 08e-2 (§8). *Recomendación: así*. Alternativa: retirarla ya, lo que alarga esta entrega.
9. **Texto de la alerta**: su frase literal como título, más las cifras. *Recomendación: así*.
10. **Reprogramar cambia solo el ingreso al stock** (el Ingreso CD queda como hito y el embarque pasa a «Retrasado»). *Recomendación: así*, coherente con la decisión 232 de 08f.
11. **Ventana de «Cerradas recientemente»**: 60 días. *Recomendación: así*; el historial completo queda en cada compra y embarque.

## 12. Tareas (dueño único por archivo; orden `datos` → `backend` + `frontend` → `qa` → `seguridad` → `pruebas` → `documentador`)

**T1 · `datos`** (modelo `opus`)
- `supabase/migrations/0050_cierre_llegadas.sql`: tabla `compra_cierres_llegada` con su trigger de casi inmutabilidad y privilegios; columnas `compra_linea_recepciones.cierre_id`, `.entrega_id` y su `check`; `compra_eventos.causa`; funciones nuevas `flujo_k_prima`, `cerrar_llegadas`, `deshacer_cierre_llegada`, `reprogramar_compra_suelta`; `create or replace` (misma firma) de `registrar_recepciones`, `quitar_recepcion`, `compra_foto` (0025), `agrupador_mover_entregas` (0032) y `guardar_linea` (0049); registro en `migraciones_aplicadas`.
- `scripts/humo-0050.sql`: I-E1 a I-E9, R-3 a R-15, R-17 y R-19 en SQL, dos pasadas (idempotencia), también detrás de la `0049`.
- Validar en local; **aplicar en Vector2 antes del código** con `execute_sql` y verificar (md5 de `pg_get_functiondef`, `security invoker`, `search_path`, privilegios); regenerar `src/lib/supabase/database.types.ts`; fila `0050` de `docs/PLAN.md` §5 a «aplicada».

**T2 · `backend`** (modelo `opus`; depende de T1)
- `src/lib/compras/pendientes.ts` (v4) y `src/lib/compras/tipos.ts` (`RecepcionParaPendientes.entrega_id`, `RecepcionRegistro` con `entrega_id`, `asignacion_id`, `cierre_id`; catálogos de §3.3); `src/lib/flujo/tipos.ts` (`VERSION_METODO_FLUJO = 4`); las lecturas de recepciones (`src/lib/flujo/consultas.ts`, `src/lib/compras/consultas.ts`, `src/lib/compras/agrupadores/consultas.ts`) piden las columnas nuevas.
- `src/lib/compras/agrupadores/movimiento.ts`: `pendientesPorAsignacion` en lugar de `estimarPendientesAsignaciones` (y en `planPasarPendientes`); la guarda de parte suelta dirigida en el plan de asignar.
- `src/lib/compras/agrupadores/tarjetas.ts`: exportar `cuenta`; `entregasSinAsignar` resta las dirigidas sueltas.
- `src/lib/compras/agrupadores/llegadas.ts` (nuevo) y `llegadas-esquemas.ts` (nuevo); tipos `LlegadasApi`, `GrupoLlegadaApi`, `CierreApi` en `agrupadores/tipos-api.ts`; servicio en `agrupadores/servicio.ts` (`leerLlegadas`, `resumenLlegadas`, `cerrarLlegadas`, `deshacerCierre`, `reprogramarLlegada`) reutilizando `mundoCompleto`, `kPrimaDe`, `nombresDeCatalogo`, `asignacionesTarjeta`, `embarqueApi` y `ejecutar`.
- Rutas: `src/app/api/compras/llegadas/route.ts`, `…/resumen/route.ts`, `…/cerrar/route.ts`, `…/cierres/[id]/deshacer/route.ts`, `…/reprogramar/route.ts`; `recibir` con `mes_cerrado_usar_cierre`; `recepciones/[recepcionId]` con `recepcion_de_cierre`; rutas de líneas de 08g con `entrega_con_cierre`; **borrar** `src/app/api/flujo/conciliacion/aceptar/route.ts`.
- `src/lib/compras/captura.ts`: texto del aviso `entrega_pasada`.
- Pruebas: `tests/llegadas.*.test.ts` (R-1 a R-20, R-22 a R-24), ajustes de `compras.pendientes`, `agrupadores.movimiento`, `agrupadores.tarjetas*`, `compras.handlers` (sin `aceptar`, con R-22), `compras.recepciones`, `compras.captura.handlers`, `flujo.ingresos`, `m8.esquemas`, `api.guards.roles` (R-25). Medir el resumen (§5.1).

**T3 · `frontend`** (modelo `opus`; en paralelo con T2 sobre los tipos de T2)
- `src/components/compras/aviso-llegadas.tsx` (nuevo) en `src/app/(app)/page.tsx` y en las cabeceras de `huecos-panel.tsx`, `flujo/flujo-panel.tsx`, `registro/registro-panel.tsx` y `agrupadores/agrupadores-panel.tsx`; borrar `src/components/compras/aviso-por-confirmar.tsx`.
- Pestaña «Por cerrar»: `vista-agrupadores.ts` (`PESTANAS`, etiqueta con conteo, sin barra de viaje activo), `panel-por-cerrar.tsx` y `vista-por-cerrar.ts` (nuevos, lógica pura con pruebas), `dialogo-cerrar-llegadas.tsx`, `dialogo-reprogramar-llegada.tsx`, `dialogo-deshacer-cierre.tsx` (nuevos); pie de acciones sobre `tarjeta-embarque.tsx` sin cambiar la tarjeta; insignia «Ingreso vencido» como enlace y línea en la tarjeta «Sin embarque».
- Detalle de compra (`detalle-compra.tsx`, `dialogo-ingreso.tsx`: mes mínimo `k'+1`, «Vencida · se cierra con su embarque») y detalle de embarque (rótulos «Cerrado sin mover stock»); `pestana-conciliacion.tsx` sin «Aceptar» y con el enlace.
- Pruebas: R-21 y las de pantalla (`agrupadores.pantalla.*`, `compras.pantalla.*`), 390 px sin scroll horizontal.

**T4 · `qa` + `seguridad` + `pruebas` + `documentador`**
- `qa`: recorre §13 con los datos del ejemplo; `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build` y el humo de `0050`.
- `seguridad` (modelo `sonnet`, solo lectura): guards de las cinco rutas, que ninguna escriba fuera de `.rpc(`, que `registrar_recepciones` no acepte `cierre_id` desde `recibir`, privilegios y trigger de la tabla nueva. Sin críticos ni altos.
- `pruebas` (modelo `haiku`): plan integral en VERDE.
- `documentador`: sección del checklist (la siguiente letra libre de `docs/pruebas/cowork-checklist.md`), CHANGELOG, decisiones 246 a 256, `docs/PLAN.md` (§4 M8 y §5 versión vigente), estado de esta ficha y `APP_VERSION = "0.24.0 · M8 e"` en `src/lib/version.ts`; avisar a Javier la versión.

## 13. Criterios de aceptación / hito de prueba

> **Construido:** el punto 12 es la verificación automática previa a publicar (QA, seguridad y `pruebas`); los puntos 1 a 11 son el hito con Javier, en la **sección AB** de `docs/pruebas/cowork-checklist.md`, con datos inventados como los de §2. Pendiente de su validación.

1. Con noviembre publicado y el ejemplo cargado, al entrar como **admin o planner** sale en Inicio la alerta que empieza «Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar» y dice 3 llegadas y 850 u; como **comprador** no sale; sin vencidos no sale nada; la misma alerta está en Huecos, Flujo mensual, Compras y Viajes y embarques y ya no está el aviso «Por confirmar».
2. «Revisar» abre Viajes y embarques › **Por cerrar**: una tarjeta por embarque (la misma de la pestaña Embarques, con «Ingreso vencido») y una por compra sin embarque; ninguna por línea de producto; sin scroll horizontal en PC ni a 390 px. Cada embarque de la lista tiene «Ingreso vencido» en la pestaña Embarques y viceversa.
3. **Cerrar** 261101: el diálogo dice «No mueve stock»; después el Flujo mensual deja de esperar 300 u en dic-2026, ene-2027 no cambia y el stock de los meses cerrados no cambia; C-000031 muestra la recepción «Cerrada sin mover stock» y el evento en su historial; 261101 sigue En tránsito por T2.
4. **Cerrar en bloque** 261102 y C-000052 con una sola confirmación: 261102 pasa a Recibido y C-000040 y C-000052 a recibidas.
5. **Cerrar un paquete** (T1) desde el despliegue y luego **reprogramar el embarque** al 05-dic: solo se mueven las 200 u sin paquete; T1 y T2 se quedan; no hay botones de paquete en el pie de la tarjeta.
6. **Reprogramar** un embarque y una compra sin embarque a un mes posterior a nov-2026, con motivo y causa: el selector no ofrece días de noviembre; el flujo los espera en el mes nuevo; el embarque aparece «Retrasado» en la pestaña Embarques.
7. **Deshacer** un cierre como planner con motivo: vuelve a la lista y a la alerta; como comprador no hay botón y la API responde `403`.
8. **Marcar como recibidos** los embarques vacíos del Excel de fechas.
9. «Confirmar ingreso» con un mes cerrado responde que se use «Por cerrar»; con diciembre funciona.
10. La pestaña Conciliación sigue de lectura y **no tiene «Aceptar sugerencia»**; `POST /api/flujo/conciliacion/aceptar` no existe.
11. Quitar una recepción de cierre desde el detalle de la compra no es posible (`409 recepcion_de_cierre`); editar en 08g una línea quitando una entrega cerrada responde `entrega_con_cierre`.
12. `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`, `scripts/humo-0050.sql` y `scripts/humo-0051.sql` pasan; `seguridad` sin críticos ni altos; `pruebas` en VERDE; pie del menú con `0.24.1 · M8 e`.

## 14. Preguntas abiertas

Ninguna bloquea: las once de §11 tienen un defecto razonable y se construyeron así. Las que más conviene que Javier mire en el hito están, junto con las que salieron en QA y seguridad, en §16.

## 15. Cambios respecto de la especificación

Lo que se construyó distinto de §0 a §14, casi todo por hallazgos de QA y de seguridad. Ninguno cambia lo que pidió Javier; varios hacen que las cifras de la alerta, de «Por cerrar» y de la pestaña Embarques sean las mismas.

1. **Segunda barrera en SQL para `mes_cerrado_usar_cierre`.** Además de la ruta `recibir` (§4.3), `registrar_recepciones` rechaza con `mes_cerrado_usar_cierre` toda recepción **sin** `cierre_id` cuyo `recibida_periodo` sea `≤ flujo_k_prima()`. *Por qué:* seguridad pidió que la regla «nada por línea en un mes cerrado» no dependa solo de la API; cualquier otro camino que llame a la función queda cubierto. Consecuencia: la `0050` ya no es inocua para `0.23.0` (§3.7). Está en el humo (`scripts/humo-0050.sql`, 9b).
2. **`flujo_k_prima(p_hoy date default null)` y el ayudante `compra_mes_corto(date)`.** El parámetro opcional permite probar la regla con cualquier fecha en el humo (R-17) sin tocar el reloj; el ayudante arma los textos «nov-2026» de las notas y los eventos.
3. **La tarjeta «Sin embarque» cuenta lo vencido con `compras_vencidas` / `unidades_vencidas`.** Es el mismo cálculo que «Por cerrar» (mismo pendiente, mismo `k'`), sin el filtro de viaje activo. *Por qué:* filtrar `por_mes` por `k'` daba otra cifra que la pestaña, y la tarjeta enlaza a ella.
4. **Mes de vencimiento** (`mesDeVencimiento` en `tarjetas.ts`). En `0.24.0` era el menor entre el mes de ingreso y el de la entrega; **en `0.24.1` se reemplazó** por la regla del punto 13 (manda la entrega).
5. **«Mis embarques» en «Por cerrar» filtra solo embarques.** Las compras sin embarque no tienen responsable y se ven siempre, con cualquier chip. *Por qué:* con el filtro activo desaparecían y nadie las veía.
6. **El comprador ve «Por cerrar (n)».** `GET /api/compras/llegadas` devuelve `totales_todos` (sin `?solo=mios`) para el conteo de la pestaña; el resumen de la alerta sigue exigiendo rol (decisión 252).
7. **«Cerradas en los últimos 60 días» se lee entera y se recorta a 1 000.** La consulta pagina (PostgREST corta en 1 000) para que todo cierre de la ventana se pueda deshacer; a la pantalla viajan hasta 1 000 y, si había más, `cierres_truncado` hace que la pantalla avise que no se muestran todos. La ficha decía «máx. 100» sin aviso.
8. **Reprogramar un paquete también comprueba que no quede vencido.** `sigueVencidaTras` se aplica sobre las asignaciones del paquete, como en el embarque, y responde `409 sigue_vencida` con el detalle.
9. **Rótulos de §5.5 desde la API.** El detalle del embarque trae `EmbarqueDetalleApi.cierre` y cada paquete `PaqueteApi.cierre` (el cierre vigente más reciente), con los que la pantalla escribe «Cerrado sin mover stock el 04-dic (P)». El historial de la compra muestra la causa de `reprogramar_suelta`.
10. **Pruebas de concurrencia real.** `tests/integracion/cierre-llegadas.int.test.ts` abre dos conexiones contra Postgres: dos cierres del mismo embarque (gana uno, el otro recibe `agrupador_cambio` o `compra_cambio`, nunca un cierre doble), cierre contra deshacer sobre la misma compra y cierre contra reprogramar (compra sin embarque y embarque), en los dos órdenes. Los casos de QA de los puntos 3 a 9 están en `tests/llegadas.qa.test.ts`.

**Ajustes de `0.24.1 · M8 e`** (2026-12-05, tras la revisión independiente de diseño; decisiones 257 a 261):

11. **Fecha de compra posterior al mes de la llegada (B1, decisión 257).** Si una entrega vencida es de un mes anterior al de la fecha de su compra, [Cerrar] se bloquea con `fecha_compra_posterior` y el aviso pide corregir la fecha de compra, con un enlace a la compra; la casilla de bloque desaparece y «Cerrar seleccionados» la ignora. En un embarque, una compra así bloquea el embarque entero (y su paquete). *Por qué:* lo especificado decía «reprogramar o corregir la compra», pero reprogramar algo que ya está en el stock del mes cerrado lo haría entrar otra vez en un mes futuro. El caso real son compras de la carga inicial fechadas el día en que se cargaron.
12. **Borradores impiden Recibido (I2, decisión 258).** Contradice §3.4 g y R-20 tal como se especificaron (ya corregidos arriba).
13. **Vence por la entrega (M1, decisión 259).** `mesDeVencimiento` = mes de la entrega cuando existe; si no, el de ingreso. Una desalineada con ingreso `≤ k'` y entrega posterior ya no vence (el flujo la espera en el mes de la entrega); una con ingreso posterior y entrega `≤ k'` sí. Lo no vencido de un embarque se agrupa por ese mismo mes, y reprogramar usa la misma regla para decir `sigue_vencida`. *Por qué:* con el «menor de los dos» entraban en «Por cerrar» asignaciones que `cerrar_llegadas` rechaza (exige entrega `≤ k'`); ahora la lista, la insignia, la base y el flujo miran el mismo mes. El aviso `desalineadas` queda como defensa y en la práctica vale 0.
14. **`0051_cierre_llegadas_ajustes.sql`: deshacer saca al embarque de Recibido si le queda pendiente (I1) y no deshace sobre un agrupador cancelado (M2), decisión 260.** En la `0050`, cerrar un paquete y luego el resto, y deshacer uno de los dos, podía dejar un embarque `recibido` con unidades pendientes, que ya no se puede reprogramar ni recibir asignaciones. Ahora, tras deshacer, si el embarque sigue `recibido` y alguna asignación activa de compra confirmada tiene pendiente, vuelve a `en_transito` (si tiene hito confirmado o estaba en tránsito antes de pasar a recibido) o a `planificado`. La regla de la `0050` (volver al estado anterior cuando el cierre deshecho fue el que lo pasó a recibido y no quedan otros) sigue igual. Humo: `scripts/humo-0051.sql`.
15. **Mensaje de `no_editable` al deshacer**: «Una de las compras de este cierre, su embarque o su paquete está cancelado: no se puede deshacer.»

Dos arreglos menores ya venían en la `0.24.0` publicada, aunque su documentación no los recogía: reprogramar responde `sigue_vencida` si la fecha nueva deja la entrega en un mes cerrado, y `GET /api/compras/llegadas?solo=mios` conserva las compras sin embarque, como el chip «Mis embarques» de la pantalla.

**Limitaciones conocidas de `0.24.1`** (anotadas por QA; no cambian el resultado del cierre):

- **El desglose por mes de la tarjeta sigue el mes de ingreso; la insignia, el de la entrega.** `por_mes` y `primer_mes` (`tarjetas.ts`) agrupan por mes de ingreso, mientras «Ingreso vencido» decide por mes de entrega (punto 13). En una asignación desalineada, la tarjeta puede mostrar un mes `≤ k'` en el desglose con la insignia «Retrasado», o al revés. Lo que sí se cumple es la equivalencia que importa: un embarque tiene «Ingreso vencido» si y solo si aparece en «Por cerrar». Se resuelve realineando la asignación en el detalle del embarque.
- **Deshacer solo mira pendientes de compras confirmadas para sacar al embarque de Recibido** (punto 14). Un embarque recibido cuyo único pendiente sea de compras en borrador sigue recibido. Con la decisión 258 eso ya no se produce al cerrar; solo puede pasar con embarques que quedaron recibidos antes de `0.24.1`.

## 16. Pendientes a confirmar con Javier

Ninguno bloquea el hito; se construyó como se indica y Javier puede corregirlo en la sección AB del checklist.

1. **¿El comprador ve costos y proveedores en «Por cerrar»?** Hoy sí: la pestaña muestra las mismas tarjetas de 08f, con proveedor y compras, a los tres roles (decisión 28).
2. **¿El comprador puede reprogramar cualquier compra o embarque, o solo los suyos?** Hoy cualquiera, como cambia hoy las fechas de cualquier embarque (decisión 92).
3. **¿Se retira ya «Confirmar ingreso» por línea?** (§11, punto 3; volvió a salir en la revisión de diseño). Hoy se conserva para meses posteriores a `k'` hasta 08b-2; quitarlo ya es más fiel a «nunca por línea», pero deja sin forma de registrar un ingreso en el mes abierto.
4. **Fijar la fecha del paquete al cerrarlo** (§11, punto 7, decisión 255): ¿está bien que cerrar un paquete le deje como ingreso propio la fecha que ya tenía?
5. **Retirar la Conciliación ahora o en 08e-2** (§8, decisión 254): hoy queda de lectura.
6. **¿Los embarques 261002 y 261003 están en el stock de noviembre o entran en diciembre?** Si están en noviembre, se cierran; si entran en diciembre, se reprograman. Es la duda concreta que dejó la revisión para el primer uso.
7. **Fecha real de compra de las compras de carga inicial fechadas el 01-dic.** Mientras tengan esa fecha, sus entregas de meses anteriores no se pueden cerrar (decisión 257): hay que corregir la fecha en la cabecera de cada una.
8. **¿El comprador reprograma compras confirmadas?** Hoy sí (decisión 252). *Recomendación: no*, porque reprogramar mueve lo que el flujo espera; quedaría para admin y planner, como cerrar.
