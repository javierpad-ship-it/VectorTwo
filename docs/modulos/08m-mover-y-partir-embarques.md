# 08m · Mover OCs a otro embarque y partir el ingreso de un embarque

> **Estado: especificación del `arquitecto` (opus), 2026-12-16, sin construir.** Rama de partida `main` en `a1f5097` (`0.37.0 · Necesidades`). Falta la revisión del `arquitecto-revisor` (opus) antes de construir: la ficha es mediana y toca la función central de los agrupadores.
>
> - **Pedido de Javier (2026-12-16, textual):** «tengo que poder mover OCs a otros contenedores o partir el contenedor para ingresos parciales».
> - **Sus respuestas (mandan sobre lo que propone esta ficha):**
>   1. **Mover**: solo la **OC entera**, es decir, todas sus asignaciones activas en ese embarque. Mover no es por unidades.
>   2. **Partir**: **los dos casos**, y el botón pregunta cuál es:
>      - (a) *mismo contenedor, entra al stock en partes*;
>      - (b) *una parte se vuelve otro contenedor*.
>   3. **Dónde**: en el detalle del embarque (el que se abre desde cada tarjeta de Compras › Viajes y embarques › Embarques) y en la propia tarjeta.
>   4. **Quién**: admin, planner y comprador, igual que «Agregar compras» y «Quitar del embarque» (08b §0.3, decisión 92). El gerente de compras escribe lo mismo que el planner (decisión 275), así que también puede.
> - **Numeración fija (la da el coordinador):**
>   - ficha `08m`;
>   - **decisiones 526 a 539** (§11);
>   - **hito BG** del checklist;
>   - versión **`0.38.0 · Embarques`**. No lleva «M8» en el nombre porque `tests/ux10.textos.test.ts` prohíbe «M3» a «M8» en `src/`;
>   - commits `M8:`.
> - **Una migración**, con marcador **`08M1`** (§2.2). Solo trae una función nueva, `embarque_partir`. El número es el siguiente libre al cerrar (decisión 48): hoy es la **`0062`**. Mover no necesita migración.
> - **Dos entregas** (§9): **E1 · Mover OC**, sin migración, y **E2 · Partir ingreso**, con la `08M1`. Se publican juntas.
> - **Base real.** En esta sesión el arquitecto no tuvo acceso a `vector-two` (no hay MCP de Supabase ni credenciales). Las consultas de solo lectura que `datos` debe correr en la T1 están en §2.5. **Nunca contra `lukers-compras`.**
> - **Sin datos reales.** Proveedores «Proveedor Norte», «Feria Sur» y «Taller Lima Centro»; compradores C1 y C2; planner P; admin A; cifras inventadas.
> - **Vector-One** no tiene embarques ni paquetes: no aporta referencia aquí.

## 0. Punto de partida

### 0.1 Lo que ya existe y se reutiliza (verificado en `a1f5097`)

| Pieza | Dónde | Cómo la usa esta ficha |
|---|---|---|
| Operación `pasar_pendientes` de `aplicar_movimiento_agrupador` | `0038` (última versión) | **Mover OC es un `pasar_pendientes` acotado a las asignaciones de las OCs elegidas.** Ya hace lo necesario: mueve lo pendiente de cada asignación a otro embarque en curso (con paquete destino opcional), funde asignaciones y entregas, reparte de nuevo los lotes, deja en el origen lo recibido y verifica I1 a I3, la I2 generalizada, I5, I7 e I9. Acepta `causa` en cualquier operación y deja que `p_plan.accion` ponga el nombre del evento del agrupador (`coalesce(p_plan ->> 'accion', v_op)`). **No cambia** |
| Operación `mover_a_paquete` (por unidades, con cambio de mes; 08b-1b §2.5) | `0038` | Es el paso de movimiento de **Partir, caso (a)** |
| `agrupador_mover_entregas` | `0050` (última versión) | Mueve unidades parciales por asignación. Rechaza llevarse lo vinculado a recepciones (`asignacion_con_recepciones`) y, en la parte suelta, descuenta lo cerrado. **No cambia** |
| `guardar_paquete` y `guardar_embarque` (alta) | `0038` | Los llama `embarque_partir` para crear el agrupador nuevo, con su código `aamm##`, sus validaciones y su evento `crear`. **No cambian** |
| `planPasarPendientes`, `planMoverAPaquete`, `cerrarPlan`, `pendientesPorAsignacion`, `mesDeDestino`, `pisoDePaquete`, `huellaPlan` | `src/lib/compras/agrupadores/movimiento.ts` | Los planes nuevos (`planMoverOc`, `planPartir`) se arman sobre ellos (§3.5) |
| `ejecutar` (vista previa, huella y un solo reintento) y `respuestaDeAplicado` | `src/lib/compras/agrupadores/servicio.ts` | Se reutilizan. `ejecutar` recibe por parámetro con qué función SQL aplicar (§3.6) |
| `DialogoMovimiento` (vista previa y aplicar con huella), `DialogoPasarPendientes`, `DialogoAPaquete`, `ModalEmbarque`, `TablaAsignaciones` | `src/components/compras/agrupadores/` | Los diálogos nuevos se montan sobre `DialogoMovimiento` y reutilizan los campos de `ModalEmbarque` (§4) |
| Tarjetas de 08f y UX 12 | `tarjeta-embarque.tsx` (enlace estirado con `after:absolute`; los enlaces internos llevan `relative z-10`) | Lleva un botón nuevo con `relative z-10` (§4.1) |
| Validación de 08f | `compra_embarque_validaciones`, `validacionVigente` | Caduca sola al subir la `revision` del embarque. No se toca nada (§5, R-12) |
| Cierres de 08e | `compra_cierres_llegada`, recepciones dirigidas | Lo cerrado no se mueve (§5, R-4) |
| Guards | `requireUser` (los cuatro roles, con la verificación de origen de SEG 1) | Las dos rutas nuevas (§3) |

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

Lo único nuevo en datos son **dos valores de catálogo en zod**, sin `check` en la base porque la columna `accion` no lo tiene (08f §3.2): `mover_oc` y `partir_ingreso` en `ACCIONES_AGRUPADOR_EVENTO` (§2.4).

**Descartado: una columna o tabla de «partición» que una las dos mitades de un contenedor partido.** El evento `partir_ingreso` ya lo registra en los dos embarques (el origen y el nuevo) con la foto antes y después. Un vínculo vivo entre embarques habría que mantenerlo al volver a mover, al cancelar o al fusionar, y nadie lo pidió.

### 2.2 Migración `08M1_partir_embarque.sql` (número libre al construir; hoy, `0062`)

Sigue las convenciones de PLAN §3 y de las migraciones `0032`, `0038`, `0048` y `0050`:

- idempotente (`create or replace`), sin `drop`, `delete`, `update` ni `truncate` a nivel de migración, sin `do $$` ni relleno;
- `security invoker`, `set search_path = ''` y todo calificado;
- cuerpo sin comentarios `--` (se aplica con `execute_sql`);
- `revoke execute … from public, anon, authenticated` y `grant execute … to service_role`;
- `comment on function` y poscondición: la función existe, es `security invoker`, tiene `search_path` vacío y `anon` y `authenticated` no la ejecutan;
- al final, `insert into public.migraciones_aplicadas(nombre) values ('0062_partir_embarque') on conflict do nothing`.

**Es inocua para el código vigente:** solo crea una función que nadie llama. Se aplica en Vector2 **antes** de publicar el código.

#### `embarque_partir(p_plan jsonb, p_actor jsonb) returns jsonb` (nueva)

**Por qué hace falta una función** (decisión 529): partir crea un agrupador y le mueve mercadería. Si se hace con dos o tres llamadas, un fallo en la última deja un paquete o un embarque vacío que el comprador no puede cancelar. Con una función, todo o nada.

**Por qué no reescribe la lógica:** reutiliza las funciones vigentes dentro de su transacción. Cada una ya tiene su bloque `begin … exception`, que en plpgsql es un punto de guardado: si una devuelve `{ ok: false }`, sus escrituras ya se deshicieron, y `embarque_partir` lanza `AG001` para deshacer también lo que creó antes.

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

**Pasos** (en una transacción):

1. **Forma** (`AG002` si falla):
   - `modo = 'paquete'` ⇒ `movimiento.operacion = 'mover_a_paquete'`; `modo = 'embarque'` ⇒ `movimiento.operacion = 'pasar_pendientes'`;
   - `movimiento.accion = 'partir_ingreso'`;
   - `movimiento.embarques` contiene `embarque_origen.id`;
   - cada `movimientos[].destino` lleva el marcador `"nuevo"` en `paquete_id` (modo paquete, con `embarque_id` = el origen) o en `embarque_id` (modo embarque, con `paquete_id` nulo);
   - en `nuevo` no vienen `tipo` ni `viaje_id`;
   - hay al menos un movimiento.
2. **Lee el origen sin candado** (`tipo`, `viaje_id`, `estado`). Si no existe, `no_encontrado`. Si no está `planificado` ni `en_transito`, `embarque_no_editable`. La lectura sin candado es segura: cualquier cambio del origen sube su `revision`, y el paso 5 la compara bajo candado y lo deshace todo.
3. **Modo paquete:**
   - llama a `guardar_paquete(nuevo − fecha_ingreso_estimada || { embarque_id: origen }, embarque_origen.revision, p_actor)`. Esa función bloquea el embarque, compara la revisión que vio el usuario, crea el paquete con su código (el mes del Ingreso CD del origen) y su evento `crear`, y sube la `revision` del origen;
   - si devuelve `ok: false`, lanza `AG001` con su motivo;
   - después escribe `fecha_ingreso_estimada` del paquete nuevo (con `updated_by_*`). La I9 de la función de movimiento comprueba al final que no quede antes del piso; TypeScript ya la ajustó (§3.5).
4. **Modo embarque:**
   - llama a `guardar_embarque(nuevo || { tipo: origen.tipo, viaje_id: origen.viaje_id }, null, p_actor)`. Esa función bloquea el viaje (el orden global de candados empieza por el viaje: decisión 94), valida, crea el embarque con su código (el mes de su Ingreso CD) y su evento `crear`;
   - si devuelve `ok: false`, lanza `AG001` con su motivo (`salida_despues_de_llegada`, `puerto_en_local`, `hora_sin_fecha`, `viaje_cancelado`, `codigo_duplicado`, `responsable_no_asignable`, `correlativo_agotado`, `fecha_requerida`).
5. **Sustituye el marcador** por el id creado, de forma estructurada (nunca con `replace` sobre el texto): en `movimientos[].destino.paquete_id` o `.embarque_id`. En modo embarque agrega `{ id: nuevo, revision: <la devuelta> }` a `movimiento.embarques`. En modo paquete pone en la entrada del origen la `embarque_revision` devuelta. Si queda algún `"nuevo"`, `AG002`.
6. **Llama a `aplicar_movimiento_agrupador(movimiento, p_actor)`.** Esa función bloquea los embarques (el origen, ya bloqueado en modo paquete, y el nuevo) y después las compras, compara revisiones, mueve, verifica las invariantes y deja los eventos `partir_ingreso` en los dos embarques (o en el único, en modo paquete) y los de `compra_eventos`. Si devuelve `ok: false`, lanza `AG001` con su motivo, y eso deshace el paquete o embarque creado, su evento `crear` y su código.
7. Devuelve `{ ok: true, creado: { tipo, id, codigo }, embarques: [...], compras: [...] }`, que son la salida de `aplicar_movimiento_agrupador` más `creado`.

**Excepciones:** `AG001` → `{ ok: false, motivo }`. `AG002` y cualquier otra se propagan, como en `aplicar_movimiento_agrupador`, y la API responde 500.

**Candados:** viaje (solo en modo embarque, lo toma `guardar_embarque`) → embarques (`for no key update`) → compras (`for update`). Es el orden global de las decisiones 94 y 126. El candado consultivo del correlativo (`agrupador_siguiente_codigo`) dura hasta el final de la transacción: dos «Partir» a la vez sobre el mismo mes se ponen en fila, que es lo correcto.

**Lo que no hace:** no calcula repartos de lotes ni pendientes. Los trae el plan, que arma TypeScript con la versión de M12 de cada línea (R6 de 08b). No toca `compra_embarque_validaciones`.

### 2.3 Diagrama

```
Mover OC (E1, sin migración)
  POST …/embarques/[id]/mover-oc ─► planMoverOc (TS) ─► aplicar_movimiento_agrupador({ operacion: 'pasar_pendientes', accion: 'mover_oc', causa, … })
                                                          origen ──(lo pendiente de las asignaciones activas de las OCs)──► destino [paquete]

Partir ingreso (E2, 08M1)
  POST …/embarques/[id]/partir ─► planPartir (TS, con un agrupador sintético «nuevo»)
                                 ─► embarque_partir
                                       ├─ modo paquete:  guardar_paquete ─► fija el ingreso ─► aplicar_movimiento_agrupador('mover_a_paquete', 'partir_ingreso')
                                       └─ modo embarque: guardar_embarque ─────────────────► aplicar_movimiento_agrupador('pasar_pendientes', 'partir_ingreso')
                                    todo o nada
```

### 2.4 Catálogos (zod, `src/lib/compras/agrupadores/tipos.ts`)

- `ACCIONES_AGRUPADOR_EVENTO` suma `mover_oc` y `partir_ingreso`, con su etiqueta en `ETIQUETA_ACCION_AGRUPADOR_EVENTO`: «OC movida a otro embarque» e «Ingreso partido».
- `MODOS_PARTIR = ["paquete", "embarque"] as const`.
- `MAX_OCS_MOVER = 200`: OCs por llamada. Las unidades de cada OC caben en `MAX_ITEMS_MOVIMIENTO = 2000` asignaciones, y si el total pasa de ese tope la respuesta es `409 demasiadas_asignaciones`.
- Avisos nuevos en `AVISOS_AGRUPADOR`:
  - `validacion_caduca`: «La validación de 270101 contra Por recibir quedará desactualizada»;
  - `queda_lo_ingresado`: «En 270101 quedan 100 u de la OC 4502 que ya ingresaron (estimado)»;
  - `origen_sin_pendiente`: «270101 queda sin nada por ingresar: ciérralo en Por cerrar o cancélalo si ya no existe»;
  - `parte_todo`: «Estás partiendo todo lo pendiente: es lo mismo que cambiar las fechas del embarque»;
  - `sin_cambio_de_mes`: «Lo partido entra en el mismo mes: el flujo no cambia».
- Motivo nuevo `demasiadas_asignaciones` (409) en `MOTIVOS_FUNCION_AGRUPADOR`, `ESTADO_HTTP_ERROR_AGRUPADOR` y `MENSAJE_ERROR_AGRUPADOR`. Ningún otro motivo nuevo: se reutilizan `no_pertenece`, `sin_pendientes`, `sin_unidades`, `excede_pendiente`, `sigue_vencida`, `embarque_no_editable`, `max_entregas`, `reparto_sin_vector`, `plan_cambio`, `agrupador_cambio` y `compra_cambio`, con los textos que ya tienen o con el `detalle` de §3.4.

### 2.5 Consultas de solo lectura para `datos` (T1, `vector-two`)

```sql
select estado, tipo, count(*) from public.compra_embarques group by 1, 2 order by 1, 2;
-- OCs por embarque (para dimensionar la lista del diálogo y MAX_OCS_MOVER)
select max(n), percentile_disc(0.9) within group (order by n) from (
  select a.embarque_id, count(distinct l.compra_id) n
    from public.compra_entrega_asignaciones a
    join public.compra_linea_entregas e on e.id = a.entrega_id
    join public.compra_lineas l on l.id = e.linea_id
   group by 1) x;
-- Asignaciones por embarque (frente a MAX_ITEMS_MOVIMIENTO)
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

Solo se anotan aquí cifras agregadas, sin nombres ni códigos reales.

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
  huella_plan: huellaPlan,                                            // obligatoria al aplicar si el plan mueve meses (la exige el servidor)
}, estricto);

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
/** Una OC en la vista previa de Mover o Partir. */
type OcMovidaApi = { compra_id: string; numero: string; numero_oc: string | null; proveedor: string; estado: EstadoCompra;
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
```

`RespuestaMovimientoApi` no cambia:

- `embarque` es el detalle del origen (el de la ruta);
- `embarques_tocados` lleva el destino, o el embarque nuevo, con su código y su revisión;
- `compras` son solo las compras tocadas.

### 3.3 Rutas

| Ruta | Método | Guard | Cuerpo | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/compras/embarques/[id]/mover-oc` | POST | `requireUser` | `moverOcSchema`; `?previsualizar=1` | `VistaMoverOcApi` · `RespuestaMovimientoApi` | `400` cuerpo inválido; `401`; `403 origen_no_permitido`; `404 no_encontrado` (origen o destino), `no_pertenece` (una OC sin mercadería activa en el origen, o un paquete que no es del destino), destino = origen; `409` `embarque_no_editable` (origen cancelado; destino que no está planificado ni en tránsito), `sin_pendientes`, `max_entregas`, `reparto_sin_vector`, `demasiadas_asignaciones`, `agrupador_cambio`, `compra_cambio`, `plan_cambio`, `motivo_requerido`, `causa_requerida`, `paquete_de_otro_embarque` |
| `/api/compras/embarques/[id]/partir` | POST | `requireUser` | `partirSchema`; `?previsualizar=1` | `VistaPartirApi` · `RespuestaPartirApi` | `400`; `401`; `403 origen_no_permitido`; `404 no_encontrado`, `no_pertenece` (asignación de otro embarque); `409` `embarque_no_editable` (origen que no está planificado ni en tránsito), `compra_no_asignable` (asignación histórica), `excede_pendiente`, `sin_unidades`, `sigue_vencida` (mes nuevo `≤ k'`), `salida_despues_de_llegada`, `puerto_en_local`, `hora_sin_fecha`, `codigo_duplicado`, `codigo_invalido`, `correlativo_agotado`, `responsable_no_asignable`, `max_entregas`, `reparto_sin_vector`, `agrupador_cambio`, `compra_cambio`, `plan_cambio` |

### 3.4 Mensajes en español (en `MENSAJE_ERROR_AGRUPADOR` o en el `detalle`)

| Caso | Texto |
|---|---|
| OC que no está en el origen | «La OC 4509 no tiene mercadería por ingresar en el embarque 270101.» |
| Destino = origen | «Elige otro embarque: el destino es el mismo.» |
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
- `destinoSintetico?: EmbarqueRegistro`, para Partir en modo embarque.

Las pruebas de 08b para pasar pendientes siguen en verde sin tocarlas.

**`planMoverOc(entrada, ctx)`**, con `entrada = { embarque_id, revision, compras, embarque_destino_id, revision_destino, paquete_destino_id, causa, motivo }`:

1. Comprueba origen y destino vigentes, como `planPasarPendientes`. Destino ≠ origen. Origen en `planificado`, `en_transito` o `recibido`; destino en curso (`embarqueAdmiteComoDestino`).
2. **Deriva las asignaciones**: todas las del origen cuya compra está en `compras`, en cualquier paquete del origen o sin paquete. Excluye las históricas (aviso `asignaciones_historicas` si las hay). Una compra sin ninguna asignación activa en el origen da `no_pertenece` con su número. **La OC entera se garantiza aquí**: el cliente no manda asignaciones ni unidades.
3. Por cada asignación mueve su `pendiente` (`pendientesPorAsignacion`). Las que tienen 0 se saltan. Si una OC elegida no tiene nada pendiente, se avisa; si ninguna lo tiene, `sin_pendientes`. Lo que queda en el origen (dirigido o estimado) da el aviso `queda_lo_ingresado`, con `quedan_estimadas` si salió del FIFO.
4. Si son más de `MAX_ITEMS_MOVIMIENTO` asignaciones, `demasiadas_asignaciones`.
5. Delega en `planPasarPendientes` con `items`, `accion = 'mover_oc'` y `causa`. Así hereda la fusión, los repartos (R6), la I2, `max_entregas` y los avisos `viaje_distinto`, `viaje_cerrado`, `cambia_temporada`, `entregas_fusionadas`, `fecha_en_mes_cerrado` y `llegada_antes_de_compra`.
6. Suma los avisos `validacion_caduca` (por cada embarque del plan con una validación abierta, sea vigente o no; la entrada trae `validaciones_abiertas: string[]`, los ids de embarque, que lee el servicio) y `origen_sin_pendiente`, y arma `ocs` y `efecto` con las mismas funciones de `tarjetas.ts` (`ingresoDeEmbarque`) aplicadas al resultado simulado.

**`planPartir(entrada, ctx, kPrima)`**, con `entrada = { embarque_id, revision, modo, items, paquete | embarque, causa, motivo }`:

1. Origen vigente y en curso. Cada ítem es una asignación del origen (`no_pertenece`), no histórica (`compra_no_asignable`) y con `unidades ≤ pendiente` (`excede_pendiente`, con la línea en el detalle). Total > 0 (`sin_unidades`). Si se parte todo lo pendiente del origen, aviso `parte_todo`.
2. **Agrupador sintético** con id `ID_AGRUPADOR_NUEVO = "nuevo"` (constante exportada; es el mismo marcador que lee `embarque_partir`):
   - **modo paquete**: `PaqueteRegistro { id: "nuevo", embarque_id: origen, estado: "abierto", fecha_ingreso_estimada, periodo_ingreso }`. La fecha se ajusta al piso con la regla de 08b-1b §2.5 (`pisoDePaquete`, aviso `ingreso_paquete_ajustado`, `ingreso_ajustado_desde`);
   - **modo embarque**: `EmbarqueRegistro { id: "nuevo", revision: 0, estado: "planificado", tipo y viaje_id del origen, fechas del cuerpo, periodo_llegada: periodoLlegada(null, ingreso, ingresoCd) }`. Las mismas reglas que la función: Zarpe ≤ Ingreso CD (`salida_despues_de_llegada`), Arribo en un local (`puerto_en_local`), hora sin fecha (`hora_sin_fecha`). Un ingreso al stock fijado antes del Ingreso CD avisa `orden_de_fechas`, como en el alta.
3. **Mes nuevo** = `mesDeDestino(sintético)`. Si es `≤ kPrima`, `sigue_vencida` (decisión 533). Si es igual al mes actual de **todas** las asignaciones partidas, aviso `sin_cambio_de_mes`: el paquete o el embarque se crea y no se mueve ninguna entrega.
4. Movimientos `{ asignacion_id, entrega_id, linea_id, compra_id, unidades, destino: { periodo: mesNuevo, embarque_id, paquete_id } }`:
   - modo paquete: `embarque_id` = el origen y `paquete_id = "nuevo"`; delega en `planMoverAPaquete` con el paquete sintético agregado al índice y `accion = 'partir_ingreso'`;
   - modo embarque: `embarque_id = "nuevo"` y `paquete_id` nulo; delega en `planPasarPendientes` con `destinoSintetico` y `accion = 'partir_ingreso'`.
5. Suma `validacion_caduca` (solo el origen) y arma `nuevo`, `ocs` y `efecto` (el nuevo, con `embarque_id: null` y `codigo: null`).
6. **Huella**: `huella_plan = sha256Hex(huellaPlan(vista) + "|" + json estable de { modo, mes, fecha_ingreso, ingreso_cd?, nombre })`. Si alguien cambia la fecha o el modo después de ver la vista previa, la huella ya no coincide.
7. **Plan de la función**: `{ modo, embarque_origen: { id, revision }, nuevo: <campos para guardar_*>, movimiento: plan.aplicable }`. El `aplicable` ya trae `"nuevo"` en los destinos y, en modo embarque, `{ id: "nuevo", revision: 0 }` en `embarques`.

Las dos funciones son puras y deterministas, sin I/O, y no importan `src/lib/flujo/**` (regla de 08b §8).

### 3.6 Servicio (`src/lib/compras/agrupadores/servicio.ts`)

- `moverOc(d, usuario, id, cuerpo, { previsualizar, huella_plan })` → `ejecutar` con `planMoverOc`. Semillas: el origen y el destino. Lee además `leerValidacionesAbiertas` (ya existe, 08f) en paralelo con `contextoDe`: una lectura fija más, solo para el aviso `validacion_caduca`. **Exige `huella_plan` cuando el plan mueve meses** (`huellaSiCambiaMes = true`, como `mover_a_paquete`): una OC no se mueve sin que el usuario haya visto la vista previa.
- `partirEmbarque(d, usuario, id, cuerpo, { previsualizar, huella_plan })` → `ejecutar` con `planPartir` (usa el `k_prima` que `contextoDe` ya lee, y `leerValidacionesAbiertas`, como Mover) y aplica con `rpcEmbarquePartir`. **`ejecutar` gana un parámetro `aplicar`**: por defecto, `rpcAplicarMovimientoAgrupador`, así nada de lo actual cambia. Siempre exige `huella_plan`, porque crea un agrupador aunque no mueva meses.
- **Reintento** (R19 de 08b, sin cambios): si la función responde `compra_cambio`, se relee, se rehace el plan con las revisiones vigentes y se reintenta una sola vez si la huella nueva es idéntica; si no, `409 plan_cambio`. En Partir el reintento vuelve a crear el agrupador, porque el intento anterior se deshizo entero, código incluido. La revisión del embarque nunca se refresca (`agrupador_cambio`).
- `consultas.ts` suma `rpcEmbarquePartir(d, { plan, actor })`, que es el único lugar que la llama.
- `respuestaDeAplicado` sirve para las dos. En Partir se agrega `creado` con el código que devolvió la función.

## 4. Pantallas

Kit de Vector2: `Modal`, `Field`, `Select`, `Textarea`, `Checkbox`, `CampoBusqueda`, `Badge`, `Alert`, `DataTable`, `Button`. Formato `es-PE`, fechas cortas de UX 7 («20-ene-27») y meses «ene-2027». En 390 px sin scroll horizontal, con objetivos táctiles de 44 px. Lenguaje llano, sin códigos de módulo.

### 4.1 Tarjeta de embarque (Compras › Viajes y embarques › Embarques)

- **Botón «Mover o partir…»** (secundario, `tamano="sm"`, con `relative z-10` para quedar sobre el enlace estirado de la tarjeta), en el pie, a la derecha de la marca de validación. Se ve si el embarque tiene algo por ingresar o en borrador (`ingreso.por_ingresar + ingreso.borrador > 0`) y su estado lo permite (`planificado`, `en_transito` o, solo para mover, `recibido`). No se ve en cancelados ni en la tarjeta «Sin embarque».
- **Por qué un botón y no un menú desplegable** (decisión 536): el kit no tiene menú y un menú dentro de una tarjeta que es un enlace complica la accesibilidad (foco, Escape, lector de pantalla). El botón abre un `Modal` chico, «¿Qué quieres hacer con el embarque 270101?», con tres opciones grandes:
  - **Mover OC a otro embarque…**;
  - **Partir ingreso…**;
  - **Abrir el detalle**.
- Al elegir una de las dos primeras, la pantalla lee el detalle del embarque (`GET /api/compras/embarques/[id]`, la misma lectura del detalle) y abre el diálogo correspondiente sin salir de la lista. Al aplicar, recarga las tarjetas: el origen, el destino y el embarque nuevo cambian sus cifras y su banda de color de UX 12, que sigue al mes de ingreso.

### 4.2 Detalle del embarque

- **Cabecera**: dos botones nuevos junto a «Agregar compras» y «Pasar pendientes a…»: **«Mover OC…»** y **«Partir ingreso…»**, con las mismas condiciones de §4.1.
- **Barra de selección de la tabla de asignaciones** (cuando hay filas marcadas): **«Mover estas OCs…»** abre el diálogo con las OCs de las filas marcadas ya elegidas. Lo dice en el diálogo: «Se mueve la OC entera, también sus líneas en otros paquetes de este embarque». **«Partir estas líneas…»** abre Partir con esas líneas y su pendiente ya cargado.
- **Historial**: los eventos `mover_oc` y `partir_ingreso` salen con su etiqueta, su causa, su motivo y su resumen (p. ej. «OC 4501 (1.600 u) de ene-2027 a feb-2027 · Embarque 270201»), en el origen y en el destino o el nuevo.

### 4.3 Diálogo «Mover OC a otro embarque»

1. **OCs del embarque** (una fila por OC; en 390 px, una tarjeta por OC):
   - columnas: casilla · OC (el `numero_oc`, o «C-000204 · sin OC») · proveedor · líneas · **por ingresar** · ya ingresado (con «est.» si es estimado) · mes o meses de ingreso · paquete o paquetes · «Borrador (no cuenta)» si aplica;
   - «Marcar todas» y total marcado: «2 OCs · 1.800 u por ingresar»;
   - las OCs sin nada pendiente salen deshabilitadas con «Ya ingresó todo»;
   - las históricas (compra recibida o cancelada) no salen.
2. **Embarque de destino**: `CampoBusqueda` sobre `GET /api/compras/agrupadores/opciones`, que busca por código, nombre, origen, viaje y mes. Solo ofrece embarques `planificado` o `en_transito`, distintos del origen, ordenados por mes de ingreso. Cada opción dice «Embarque 270201 · Contenedor Sur · entra feb-2027 · Importación · Viaje 260901 (cerrado)». **Paquete de destino** (opcional): «Sin paquete» por defecto y los paquetes abiertos del destino con su mes («P270201 · Tanda única · entra mar-2027»).
3. **Causa** (`Select` con `CAUSAS_FECHA`, obligatoria) y **Motivo** (`Textarea`, 1 a 300, obligatorio).
4. **Vista previa** (la pide sola cuando hay OC, destino, causa y motivo; o con el botón «Ver vista previa»):
   - titular: «Pasan **1.600 u** de **1 OC** (2 líneas) de ene-2027 a feb-2027 al embarque 270201»;
   - tabla por OC: mueve, queda, de → a;
   - **efecto en las tarjetas**: «270101: por ingresar 1.800 → 200 u · 270201: 300 → 1.900 u»;
   - avisos en un `Alert`, uno por línea (`viaje_distinto`, `viaje_cerrado`, `cambia_temporada`, `entregas_fusionadas`, `fecha_en_mes_cerrado`, `llegada_antes_de_compra`, `queda_lo_ingresado`, `validacion_caduca`, `origen_sin_pendiente`, `asignaciones_historicas`).
5. **[Mover 1 OC]**, que se desactiva al primer clic. Éxito: «OC 4501 movida al embarque 270201.» Ante `409` se muestra el mensaje y se recarga el detalle; ante `plan_cambio`, se vuelve a pedir la vista previa.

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
2. **Qué se parte**: las líneas por ingresar agrupadas por OC.
   - En cada OC, una casilla «Toda la OC» que llena el pendiente de todas sus líneas.
   - En cada línea: GML, marca o agrupación, paquete actual, mes actual, por ingresar y el campo **«Unidades a partir»** (entero entre 0 y el pendiente, vacío = 0).
   - Total: «Partes 650 u de 2 OCs; quedan 1.150 u en ene-2027».
   - Las líneas de borradores salen marcadas «Borrador».
3. **Datos del paquete nuevo** (caso a):
   - Nombre (propuesto «Tanda 2», con el número que siga a los paquetes del embarque);
   - **Fecha de ingreso al stock** (obligatoria; el selector no ofrece días antes del Ingreso CD del embarque; la ayuda dice «Desde el 20-ene-27, cuando llega al CD»);
   - Responsable (opcional, «hereda del embarque»);
   - Nota.
4. **Datos del embarque nuevo** (caso b), con los campos y textos de `ModalEmbarque`:
   - **Tipo y viaje** heredados del origen, solo lectura: «Importación · Viaje 261001 · Feria Sur»;
   - Nombre (propuesto «Contenedor Norte · parte 2»);
   - Código (vacío = «se numera al aplicar»);
   - **Ingreso CD** (obligatorio; propuesto el del origen);
   - Ingreso al stock (vacío = el día del Ingreso CD);
   - Zarpe y Arribo, propuestos los del origen (Arribo oculto si es local);
   - Inicio operativo (vacío);
   - Origen y Puerto (propuestos los del origen);
   - Referencia logística (vacía: es otro contenedor);
   - Responsable propio del origen o «hereda del viaje»;
   - Nota.
   - Nace **planificado**. Si ya zarpó, se confirma después con «Fechas».
5. **Causa** y **Motivo**, obligatorios.
6. **Vista previa**:
   - titular: «Paquete nuevo «Tanda 2» · entra el **10-mar-27** (mar-2027): **650 u** de 2 OCs pasan de ene-2027 a mar-2027; quedan 1.150 u en ene-2027», o «Embarque nuevo (se numera al aplicar) «Contenedor Norte · parte 2» · Ingreso CD 05-feb-27 · entra feb-2027: 300 u…»;
   - si la fecha se ajustó al piso: «Pediste el 05-ene-27, pero el embarque llega al CD el 20-ene-27: queda el 20-ene-27»;
   - tabla por OC, efecto en las tarjetas y avisos.
7. **[Partir 650 u]**. Éxito: «Ingreso partido: 650 u al paquete 270102 «Tanda 2» (mar-2027).» o «Ingreso partido: 300 u al embarque nuevo 270202.» El embarque nuevo sale en la lista de tarjetas.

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
| Ver «Mover o partir…», «Mover OC…» y «Partir ingreso…» y aplicarlos | ✓ | ✓ | ✓ | ✓ |
| Cancelar el origen que quedó vacío (sigue como hoy) | ✓ | ✓ | ✓ | — |
| Validar de nuevo los embarques tocados (08f) | ✓ | ✓ | ✓ | — |

El comprador mueve y parte cualquier embarque, sea o no su responsable: el permiso es por rol (decisión 92) y «Mis embarques» es solo un filtro.

## 5. Reglas de negocio (cada una con su prueba en vitest; las de SQL, también en el humo)

| # | Regla |
|---|---|
| R-1 | **OC entera.** `planMoverOc` mueve todas las asignaciones activas del origen de cada OC elegida (en cualquier paquete o sin paquete) y ninguna de otra OC. El cuerpo no admite asignaciones ni unidades (`strictObject`) |
| R-2 | Mover lleva, de cada asignación, exactamente su `pendiente` (`pendientesPorAsignacion`). `Σ unidades_mueven` = Σ pendiente de las OCs elegidas en el origen |
| R-3 | Partir lleva exactamente las unidades pedidas por asignación, con `0 < u ≤ pendiente`. La API rechaza 0 o una lista vacía con `400` (zod); la regla pura devuelve `sin_unidades` si le llega un total 0 |
| R-4 | **Lo ingresado no se mueve**: las recepciones dirigidas (cierres de 08e, y de 08b-2 cuando exista) se quedan con su asignación en el origen; lo estimado por FIFO también se queda, rotulado «est.». La base rechaza llevarse lo vinculado (`asignacion_con_recepciones`) |
| R-5 | **Mes del flujo**: toda unidad movida o partida queda en `mesDeDestino` de su destino (embarque con su `periodo_llegada`, o paquete con su ingreso propio). Lo que queda en el origen no cambia de mes. I2 generalizada sobre los embarques del plan, en TS y en SQL |
| R-6 | Las invariantes de 08b siguen intactas: `Σ entregas = unidades` por línea (I3), `Σ asignaciones ≤ entrega` (I1), fusión de entregas por `(línea, mes)` y de asignaciones por `(entrega, embarque, paquete)`, como máximo 24 entregas por línea (`max_entregas`) y, en los lotes, repartos de origen y destino con la misma versión de M12 y la temporada del mes (`reparto_sin_vector`) |
| R-7 | Destino de Mover: embarque `planificado` o `en_transito`, distinto del origen, y su paquete abierto si se elige uno. Origen de Mover: `planificado`, `en_transito` o `recibido`; cancelado → `embarque_no_editable` |
| R-8 | Origen de Partir: `planificado` o `en_transito` |
| R-9 | Partir crea **siempre** un agrupador nuevo. Modo paquete: paquete del origen con `fecha_ingreso_estimada ≥ piso` (ajustado con aviso, nunca rechazado; I9). Modo embarque: embarque `planificado`, con el `tipo` y el `viaje_id` del origen y su propio código `aamm##` (el mes del Ingreso CD) |
| R-10 | **Atomicidad**: si cualquier paso de `embarque_partir` falla, no queda el agrupador creado, ni su evento `crear`, ni su código (el siguiente alta recibe el mismo correlativo), ni entregas o asignaciones a medias |
| R-11 | Meses cerrados: Partir a un mes `≤ k'` da `sigue_vencida`. Mover a un destino con mes `≤ k'` se permite con el aviso `fecha_en_mes_cerrado`, y lo movido aparece en «Por cerrar» |
| R-12 | Toda operación aplicada sube la `revision` de cada embarque del plan, así que **su validación de 08f queda desactualizada** por revisión, sin escribir en `compra_embarque_validaciones`. La vista previa avisa `validacion_caduca` por cada embarque con una validación abierta |
| R-13 | Eventos: uno `mover_oc` o `partir_ingreso` por embarque del plan en `compra_agrupador_eventos`, con causa, motivo, resumen y la foto antes y después. Partir deja antes el `crear` del agrupador nuevo. Cada compra cuyas entregas o asignaciones cambiaron sube su revisión y deja su evento en `compra_eventos` (I5) |
| R-14 | Concurrencia: revisión de los embarques (`agrupador_cambio`, sin reintento), revisión de todas las compras con asignaciones activas en los embarques del plan (`compra_cambio`, con un reintento solo si la huella es idéntica; si no, `plan_cambio`). La huella de Partir cubre modo, fecha, mes, Ingreso CD y nombre |
| R-15 | `huella_plan` obligatoria al aplicar Partir siempre, y Mover cuando mueve meses |
| R-16 | Permisos: las dos rutas son `requireUser` (los cuatro roles); sin sesión, `401`; con un origen ajeno, `403 origen_no_permitido`. Ninguna escritura directa: solo `.rpc(` |
| R-17 | El viaje de la compra **no cambia** al moverla a un embarque de otro viaje o a uno local (aviso `viaje_distinto`; si el destino es de un viaje cerrado, también `viaje_cerrado`). El tipo del destino (local o importación) no se valida ni se avisa |
| R-18 | El origen que queda sin nada por ingresar **no se cancela ni se cierra solo**: aviso `origen_sin_pendiente` |
| R-19 | `embarque_partir` rechaza con `AG002` un plan mal formado: modo y operación que no se corresponden, `accion` distinta de `partir_ingreso`, un destino sin el marcador o con otro id, `tipo` o `viaje_id` en `nuevo`, sin movimientos, o un marcador que queda después de sustituir |
| R-20 | La vista previa nunca escribe nada (tampoco consume códigos) y el efecto en las tarjetas coincide con lo que muestran las tarjetas después de aplicar |

### 5.1 Casos sintéticos (`tests/agrupadores.fixture.ts`, ampliado; `k' = nov-2026`; hoy 16-dic-2026)

**Agrupadores**:

- **Viaje 261001** «Feria Sur · oct-2026», abierto (C1). **Viaje 260901**, cerrado.
- **Embarque 270101** «Contenedor Norte»: importación, viaje 261001, `en_transito`, Ingreso CD 20-ene-2027 sin ingreso fijado (mes ene-2027). Paquete **P270101** «Cajas grandes», sin ingreso propio. **Validado** por P (vigente).
- **Embarque 270201** «Contenedor Sur»: importación, viaje 260901 (cerrado), `planificado`, Ingreso CD 12-feb-2027. Paquete **P270201** «Tanda única», con ingreso propio el 03-mar-2027.
- **Embarque 270102** «Camión Lima»: local, sin viaje, `planificado`, Ingreso CD 15-ene-2027.
- **Embarque 261102** «Contenedor Este»: importación, viaje 261001, `en_transito`, Ingreso CD 15-nov-2026 (vencido). Paquete **P261102**, cerrado sin mover stock (08e).
- **Embarque 261103**, cancelado. **Embarque 261104**, recibido.

**Compras**:

- **C-000201 · OC 4501** · Proveedor Norte · viaje 261001 · confirmada:
  - l1 DENIM × ALFA, específica, 700 u: entrega ene-27 de 600 (400 en 270101 sin paquete y 200 en P270101) y entrega feb-27 de 100 (en 270201 sin paquete);
  - l2 lote BETA, 1.000 u: entrega ene-27 en 270101 sin paquete (reparto v2).
- **C-000202 · OC 4502** · Feria Sur · viaje 261001 · confirmada: POLO, 300 u, ene-27, en 270101; una recepción manual heredada de 100 u en dic-26 (pendiente estimado: 200).
- **C-000203 · OC 4503** · Taller Lima Centro · viaje 261001 · confirmada: CAMISA, 500 u, nov-26, en 261102: 200 en P261102 (recepción de cierre dirigida) y 300 sin paquete, pendientes.
- **C-000204** (sin OC, borrador en negociación) · Taller Lima Centro: CASACA, 120 u, ene-27, en 270101.
- **C-000205 · OC 4505** · Feria Sur · viaje 261001 · confirmada: JOGGER, 200 u, feb-27, en 270201.

**Por ingresar al empezar**: 270101 tiene 1.800 u (l1 600, l2 1.000, POLO 200) más 120 u en borrador; 270201 tiene 300 u (l1 100, JOGGER 200).

| # | Caso | Resultado esperado |
|---|---|---|
| M1 | C1 mueve la **OC 4501** de 270101 a 270201, sin paquete, causa `naviera` | l1: la entrega ene-27 desaparece y la feb-27 queda en 700, con una sola asignación de 700 en 270201 (fusión: aviso `entregas_fusionadas`). l2: feb-27 de 1.000, repartida otra vez (aviso `cambia_temporada` si la temporada de feb difiere de la de ene). 270101: 1.800 → 200 u. 270201: 300 → 1.900 u. Avisos `viaje_cerrado`, `viaje_distinto` y `validacion_caduca` (270101). Revisión +1 en los dos embarques y en C-000201; un evento `mover_oc` en cada embarque; `compra_eventos` con `mover_entregas`, la causa y el motivo |
| M2 | Mover la **OC 4502** a 270201, paquete P270201 | Pasan 200 u a mar-27 (el ingreso propio del paquete); quedan 100 u en 270101, ene-27, con aviso `queda_lo_ingresado` (estimado). POLO: ene 100 y mar 200 |
| M3 | Mover la **OC 4503** de 261102 a 270102 (local) | Pasan 300 u de nov-26 a ene-27; las 200 cerradas siguen en P261102 (nov-26). Avisos `viaje_distinto` y `origen_sin_pendiente` (261102) |
| M4 | Mover **C-000204** (borrador) a 270201 | Se aplica; la tarjeta de destino la muestra «en borrador (no cuenta)» |
| M5 | Destino 261103 (cancelado) o 261104 (recibido) | `409 embarque_no_editable`; el buscador no los ofrece |
| M6 | Origen 261103 (cancelado) | `409 embarque_no_editable`, con el texto que sugiere «Quitar del embarque» |
| M7 | `compras` con la OC 4505 (que no está en 270101) | `404 no_pertenece` con «La OC 4505 no tiene mercadería por ingresar en el embarque 270101» |
| M8 | Solo una OC que ya ingresó todo | `409 sin_pendientes` |
| M9 | Una línea con 24 entregas y un destino en un mes nuevo | `409 max_entregas` con la línea |
| M10 | C-000201 cambia después de la vista previa sin cambiar el plan, y después cambiando el plan | Reintenta una vez y aplica; en el segundo caso, `409 plan_cambio`. Si cambió 270101, `409 agrupador_cambio` |
| M11 | Mover la OC 4501 a 261102 (en tránsito, nov-26 `≤ k'`) | Se aplica con `fecha_en_mes_cerrado`; 261102 aparece en «Por cerrar» con esas unidades |
| M12 | l2 a un mes cuya temporada no tiene vector en v2 | `409 reparto_sin_vector` |
| M13 | Destino = origen | `404 no_pertenece` («el destino es el mismo») |
| M14 | Mover sin `huella_plan` (mueve meses) | `409 plan_cambio` sin escribir |
| P1 | **Partir (a)** en 270101: 250 de las 400 u de l1 sin paquete y 400 de l2; paquete «Tanda 2» con ingreso el 10-mar-2027, causa `cola_conteo` | Se crea el **paquete 270102** (mes del Ingreso CD de 270101) con ingreso el 10-mar-27. l1: ene 350 (150 sin paquete y 200 en P270101), feb 100, mar 250. l2: ene 600 y mar 400, las dos repartidas. Tarjeta 270101: ene-2027 1.150 u y mar-2027 650 u (paquete 270102); total 1.800 sin cambio. Eventos `crear` (paquete) y `partir_ingreso`; aviso `validacion_caduca` |
| P2 | Partir (a) con fecha 05-ene-2027 | Queda el 20-ene-27 (aviso `ingreso_paquete_ajustado`); el mes es ene, así que aviso `sin_cambio_de_mes`: se crea el paquete y no se mueve ninguna entrega |
| P3 | Partir (a) en 261102 con fecha 20-nov-2026, y después con 10-ene-2027 | `409 sigue_vencida`; la segunda se aplica: las 300 u pendientes pasan a ene-27 y salen de «Por cerrar» (una forma de reprogramar solo una parte de un vencido) |
| P4 | **Partir (b)** en 270101: POLO 200 (toda la OC 4502) y 100 de l1 sin paquete; embarque «Contenedor Norte · parte 2», Ingreso CD 05-feb-2027 | Se crea el **embarque 270202**: importación, viaje 261001, planificado, mes feb-2027. POLO: ene 100 y feb 200. l1: ene 500, feb 200 (dos asignaciones: 270201 con 100 y 270202 con 100; aviso `entregas_fusionadas`). Eventos `crear` (270202) y `partir_ingreso` en 270101 y en 270202 |
| P5 | Partir (b) con Zarpe posterior al Ingreso CD; partir (b) desde 270102 (local) con Arribo | `409 salida_despues_de_llegada`; `409 puerto_en_local` |
| P6 | **Atomicidad**: Partir (b) que falla en el movimiento (`reparto_sin_vector`, o `compra_cambio` sin huella igual) | No existe el embarque, ni su evento `crear`, ni movimientos. Crear después un embarque con Ingreso CD en feb-2027 recibe **270202** |
| P7 | 450 u en una línea con 400 pendientes; un ítem con 0 u o sin ítems; una asignación histórica; una asignación de 270201 | `409 excede_pendiente`; `400` de zod (las unidades deben ser mayores que cero; `sin_unidades` queda como defensa de la regla pura); `409 compra_no_asignable`; `404 no_pertenece` |
| P8 | Partir desde 261104 (recibido) o 261103 (cancelado) | `409 embarque_no_editable` |
| P9 | Partir todo lo pendiente de 270101 a un paquete | Se aplica con el aviso `parte_todo` |
| P10 | Dos pestañas parten 270101 a la vez | La segunda recibe `409 agrupador_cambio` y no crea nada |
| P11 | C2 (comprador, no responsable) hace P1 y P4; una petición sin sesión; una con un origen ajeno | `200`; `401`; `403 origen_no_permitido` |

## 6. Criterios de aceptación / hito de prueba

### 6.1 Antes de pedir el hito

- [ ] `08M1` (`0062`) validada en local en dos pasadas con `scripts/validar-migraciones-local.sh`; `scripts/humo-0062.sql` en verde. El humo comprueba:
  - P1 y P4 en SQL, con la sustitución del marcador y las revisiones encadenadas;
  - rollback total: agrupador, evento `crear`, código y movimientos, con un movimiento que falla a propósito;
  - los `AG002` de R-19;
  - `tipo` y `viaje_id` tomados del origen;
  - origen cancelado o recibido → `embarque_no_editable`;
  - I2, I3, I9 y `agrupadores_desalineados()` = 0 al final;
  - `security invoker`, `search_path` vacío, y sin `execute` para `anon` ni `authenticated`.
- [ ] La `0062` aplicada en Vector2 con el MCP **antes** del código: `md5(prosrc)` igual al local, registrada en `migraciones_aplicadas`. Tipos regenerados en `database.types.ts`.
- [ ] Integración con dos conexiones (`tests/integracion/partir.int.test.ts`):
  - dos Partir del mismo mes se ponen en fila y reciben correlativos seguidos;
  - Partir contra un movimiento simultáneo da `agrupador_cambio` sin dejar nada;
  - P6 contra la base real de pruebas.
- [ ] vitest: casos M1–M14 y P1–P11 en `tests/agrupadores.mover-partir.test.ts` (puros), `tests/agrupadores.mover-partir.handlers.test.ts` (rutas con la base falsa) y `tests/agrupadores.esquemas.test.ts` (los dos esquemas). Más:
  - `tests/api.guards.roles.test.ts`: dos escrituras nuevas `requireUser`;
  - `tests/agrupadores.estatico.test.ts`: solo `.rpc(`, guard primero y `mesDeDestino` como única regla de mes;
  - `tests/agrupadores.pantalla.*`: los dos diálogos, el botón de la tarjeta, 390 px y la vista previa;
  - `tests/ux10.textos.test.ts` sigue en verde;
  - las pruebas de pasar pendientes, mover a paquete y M8 siguen en verde sin tocarlas.
- [ ] `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- [ ] `qa`; `seguridad` (sonnet, solo lectura: guards, IDOR de compras y asignaciones de otro embarque, la función solo para `service_role`, marcador no inyectable); `pruebas` (haiku) en VERDE.

### 6.2 Hito con Javier: sección **BG** de `docs/pruebas/cowork-checklist.md`

Antes: un embarque en tránsito con dos o más OCs (una con líneas en dos paquetes), otro embarque planificado de otro mes y un usuario comprador de prueba.

1. [ ] En la tarjeta de un embarque con unidades por ingresar está el botón **«Mover o partir…»**. Abre las tres opciones sin salir de la lista. No aparece en los cancelados ni en «Sin embarque».
2. [ ] **Mover OC**, como comprador:
   - elijo una OC (la que tiene líneas en dos paquetes) y busco el destino por código o por nombre;
   - la vista previa dice cuántas unidades pasan, de qué mes a qué mes, qué queda y cómo cambian las dos tarjetas;
   - escribo causa y motivo y aplico;
   - la OC desaparece entera del origen (de los dos paquetes) y aparece en el destino, en su mes;
   - en **Flujo mensual** esas unidades están en el mes nuevo.
3. [ ] Una OC que ya ingresó en parte deja en el origen lo ingresado y el aviso lo dice.
4. [ ] Mover a un embarque de otro viaje avisa «viaje distinto» y no cambia el viaje de la compra (lo veo en el detalle de la compra).
5. [ ] **Partir, mismo contenedor**: elijo unidades de dos líneas (una con «Toda la OC») y una fecha de ingreso en un mes posterior. Aplico y el embarque tiene un paquete nuevo con esa fecha. La tarjeta muestra los dos meses y el Flujo mueve solo lo partido. Una fecha antes del ingreso al CD se ajusta y lo avisa.
6. [ ] **Partir, otro contenedor**: completo el embarque nuevo (Ingreso CD obligatorio; tipo y viaje heredados) y aplico. Aparece la tarjeta del embarque nuevo con su código, su mes y su color, y el origen baja sus unidades.
7. [ ] Partir a un mes ya cargado en Venta y stock se rechaza con un mensaje claro.
8. [ ] Si el embarque estaba **validado**, después de mover o partir dice «cambió después». La vista previa ya lo había avisado.
9. [ ] El **historial** del origen, del destino y del embarque o paquete nuevo dice «OC movida a otro embarque» o «Ingreso partido», con causa, motivo, quién y cuándo. El de la compra también lo registra.
10. [ ] Lo mismo como admin. Como comprador, cancelar el origen que quedó vacío sigue sin estar disponible.
11. [ ] Todo se ve bien a **390 px** (las OCs y las líneas en tarjetas, los diálogos sin cortarse) y sin errores en la consola.

## 7. Fuera de alcance

- **Mover una OC por unidades o por línea**: Javier pidió la OC entera. Para unidades están «Partir ingreso» (a un agrupador nuevo), «Pasar pendientes a…» y «Mover a paquete».
- **Partir hacia un paquete o un embarque que ya existe**: para eso están «Mover a paquete», «Mover OC» y «Pasar pendientes a…».
- Mover a la vez lo que la OC tiene **sin embarque** o en **otros embarques**: Mover solo actúa sobre el embarque de origen.
- Cambiar el viaje de la compra al moverla: sigue en «Cambiar viaje» del detalle de la compra.
- Mover o partir desde un embarque **cancelado**: «Quitar del embarque» y después «Agregar compras».
- Unir dos embarques o deshacer una partición con un botón: se hace moviendo las OCs de vuelta y cancelando (admin o planner) el que queda vacío.
- Mover o partir **en bloque** varios embarques a la vez.
- Revalidar automáticamente contra «Por recibir» después de mover.
- Recibir un embarque con fecha real (08b-2): cuando exista, sus recepciones vinculadas se quedan en el origen por R-4 sin cambiar nada de esta ficha.
- Que «Programar lo al barrer» use `embarque_partir`: puede hacerlo más adelante, con la misma función.

## 8. Inventario de archivos (dueño único por archivo)

| Agente | Archivos |
|---|---|
| `datos` | `supabase/migrations/0062_partir_embarque.sql`, `scripts/humo-0062.sql`, `tests/integracion/partir.int.test.ts`, `src/lib/supabase/database.types.ts`, registro en `docs/PLAN.md` §5 |
| `backend` | `src/lib/compras/agrupadores/{tipos,tipos-api,esquemas,movimiento,servicio,consultas}.ts`, rutas `src/app/api/compras/embarques/[id]/{mover-oc,partir}/route.ts`, `tests/agrupadores.mover-partir{,.handlers}.test.ts`, altas en `tests/agrupadores.fixture.ts`, `tests/agrupadores.esquemas.test.ts`, `tests/api.guards.roles.test.ts` y `tests/agrupadores.estatico.test.ts` |
| `frontend` | `src/components/compras/agrupadores/{dialogo-mover-oc,dialogo-partir,dialogo-mover-o-partir}.tsx` (nuevos), `detalle-embarque.tsx`, `tarjeta-embarque.tsx`, `lista-tarjetas.tsx`, `historial.tsx` (etiquetas), `src/lib/compras/agrupadores/use-agrupadores.ts` (`moverOc`, `partirEmbarque`), `tests/agrupadores.pantalla.mover-partir.test.ts` |
| `documentador` | `docs/**`, `src/lib/version.ts` (`APP_VERSION = "0.38.0 · Embarques"`) |

## 9. Entregas, tandas y versión

| Entrega | Qué trae | Migración | Tandas |
|---|---|---|---|
| **E1 · Mover OC** | Generalizar `planPasarPendientes`, `planMoverOc`, ruta `mover-oc`, diálogo, botón de la tarjeta y selector «Mover o partir…» (con Partir deshabilitado hasta la E2 si se publicara sola) | ninguna | T0 contratos (`backend`) → T2 lógica y API (`backend`) ∥ T3 pantalla con fixtures (`frontend`) → T4 integración |
| **E2 · Partir ingreso** | `embarque_partir`, `planPartir`, `ejecutar` con `aplicar`, ruta `partir`, diálogo | `08M1` (`0062`) | T1 datos (`datos`, aplicar antes del código) → T2 (`backend`) ∥ T3 (`frontend`) → T4 |
| Cierre | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | — | Hito BG |

- **Orden**: E1 y después E2, en serie (comparten `movimiento.ts`, `servicio.ts`, `tipos-api.ts` y `detalle-embarque.tsx`). Se publican **juntas** como `0.38.0 · Embarques`, por la regla de la 491 (funcionalidad nueva = versión menor). Si Javier quiere Mover antes, E1 sale sola como `0.38.0 · Embarques` y E2 toma la siguiente menor libre al cerrar.
- **Para no pisarse**: `database.types.ts`, solo `datos`; `tests/api.guards.roles.test.ts`, solo `backend`; `src/lib/flujo/**`, nadie (no cambia).

## 10. Riesgos

| Riesgo | Mitigación |
|---|---|
| `embarque_partir` encadena tres funciones con su propio manejo de errores: un `ok: false` sin propagar dejaría el agrupador creado | Paso a paso de §2.2 con `AG001` después de cada llamada; P6 en el humo y en la integración comprueba que no queda nada, ni el código |
| El marcador `"nuevo"` termina en un id real si la sustitución falla | Sustitución estructurada y comprobación final (`AG002` si queda un marcador). Los casts a `uuid` de `aplicar_movimiento_agrupador` fallarían de todos modos antes de escribir |
| Validaciones de 08f caducan más seguido y Javier tiene que revalidar | Es lo correcto (cambió lo que falta ingresar). La vista previa lo avisa; la ficha 08f §14 punto 2 ya anota el criterio |
| Lo estimado por FIFO (recepciones heredadas) se queda en el origen y puede no ser lo que llegó en ese contenedor | Se rotula «est.» en la vista previa y en la tarjeta; es el mismo criterio que «Pasar pendientes» desde 08b-1 |
| OCs con muchas asignaciones superan `MAX_ITEMS_MOVIMIENTO` | `demasiadas_asignaciones` con el mensaje «hazlo en dos tandas»; `datos` mide el máximo real (§2.5) y el tiempo con 500 asignaciones (tope 2 s, como 08b) |
| Partir a un mes de otra temporada cambia el reparto de los lotes al barrer | Aviso `cambia_temporada` en la vista previa; misma versión de M12 (R6) |
| El botón en la tarjeta compite con el enlace estirado | `relative z-10`, como los enlaces a «Por cerrar» que ya tiene la tarjeta; prueba de render de que el botón no queda dentro del `<a>` |

## 11. Decisiones por defecto (526 a 539; Javier puede vetarlas en el hito)

- **526 · Mover = la OC entera, como «Pasar pendientes» acotado a esa OC.** Se mueve lo pendiente de todas sus asignaciones activas en el embarque de origen (de todos sus paquetes); lo ingresado (cierres y, cuando exista, recepciones de 08b-2) y lo estimado por FIFO se quedan. Reutiliza la operación `pasar_pendientes` con la acción `mover_oc`: **sin migración**. *Descartado:* «Quitar» y después «Asignar», que deja la mercadería sin embarque entre los dos pasos y no garantiza la OC entera.
- **527 · Partir se elige por unidades por línea, con el atajo «Toda la OC».** Un ingreso parcial casi nunca respeta las OCs: el CD procesa o aduana libera una parte de las cajas, y el flujo necesita las unidades exactas por mes y por GML. Partir por OC entera obligaría a poner en el mes equivocado una parte de cada OC. La base ya mueve por unidades (`mover_a_paquete`, decisión 119). *Si Javier prefiere OC entera también aquí*, la pantalla oculta los campos de unidades y deja solo la casilla por OC: la API no cambia.
- **528 · Partir crea siempre un agrupador nuevo** (un paquete del mismo embarque o un embarque nuevo), y el diálogo pregunta cuál. Para mandar a uno que ya existe están «Mover a paquete», «Mover OC» y «Pasar pendientes».
- **529 · Partir es atómico, con una función nueva, `embarque_partir` (migración `08M1`, hoy `0062`).** Llama a `guardar_paquete` o `guardar_embarque` y a `aplicar_movimiento_agrupador` en una sola transacción, con el marcador `"nuevo"` en el plan. *Descartado:* tres llamadas desde la API, que dejan un paquete o embarque vacío que el comprador no puede cancelar; y duplicar en SQL la validación y la numeración del alta.
- **530 · El embarque nuevo hereda del origen el tipo y el viaje** (no se eligen en el diálogo; se cambian después con «Editar»). Propone del origen el nombre (« · parte 2»), el Zarpe, el Arribo, el Ingreso CD, el origen, el puerto y el responsable propio. La referencia logística va vacía y nace `planificado`, sin hito confirmado.
- **531 · Mover y Partir piden siempre causa (`CAUSAS_FECHA`) y motivo**, aunque no cambie el mes. Son reprogramaciones y cuentan en el contador de reprogramaciones de 08b-1b, salvo `correccion` y `programacion`.
- **532 · Estados.** Destinos: solo embarques `planificado` o `en_transito` y paquetes abiertos. Origen de Mover: `planificado`, `en_transito` o `recibido`. Origen de Partir: `planificado` o `en_transito`. Desde un cancelado, «Quitar del embarque».
- **533 · Meses cerrados.** Partir a un mes `≤ k'` se rechaza (`sigue_vencida`): es una fecha que se elige en ese momento, y un mes ya cargado no tiene sentido. Mover a un embarque existente de un mes `≤ k'` se permite con aviso, porque puede ser que la mercadería llegó en ese contenedor; queda en «Por cerrar».
- **534 · Permisos**: `requireUser` (admin, planner, gerente de compras y comprador), como agregar y quitar compras (decisión 92). Permiso por rol, no por responsable.
- **535 · La validación de 08f caduca sola** en el origen y en el destino (por revisión). La vista previa avisa `validacion_caduca` y no se revalida automáticamente.
- **536 · En la tarjeta, un botón «Mover o partir…» que abre un selector**, no un menú desplegable (el kit no tiene uno y la tarjeta es un enlace). En el detalle, botones en la cabecera y en la barra de selección.
- **537 · El viaje de la compra no cambia al moverla.** Se avisa `viaje_distinto` y, si el destino es de un viaje cerrado, `viaje_cerrado`. Moverla entre local e importación se permite sin aviso.
- **538 · El origen que queda sin nada por ingresar no se cierra ni se cancela solo**: aviso `origen_sin_pendiente`, que lleva a «Por cerrar» o a cancelar (admin o planner).
- **539 · Versión `0.38.0 · Embarques`, hito BG, migración `0062` (marcador `08M1`), dos entregas (E1 sin migración y E2 con ella) que se publican juntas, eventos `mover_oc` y `partir_ingreso`.**

## 12. Preguntas abiertas para Javier

**Ninguna bloquea la construcción.** Se construye con las decisiones por defecto de §11. Las que más conviene que Javier mire en el hito:

1. **527**: ¿partir por unidades por línea (recomendado) o solo por OC entera, como en Mover?
2. **530**: ¿el embarque nuevo hereda siempre el viaje del origen, o a veces la otra parte es de otro viaje?
3. **533**: ¿mover una OC a un embarque cuyo mes ya está cargado debe permitirse con aviso (recomendado) o rechazarse como en Partir?
