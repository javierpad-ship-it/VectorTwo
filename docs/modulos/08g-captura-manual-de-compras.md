# 08g · Captura manual, edición y confirmación de compras (entrega `0.13.1 · M8`)

> **Estado: Hecho (`0.23.0 · M8 g`, 2026-12-04).** Construida, con QA y seguridad pasados y la `0049` aplicada en Vector2 antes del código y registrada en `migraciones_aplicadas`. **Falta el hito con Javier: sección AA de `docs/pruebas/cowork-checklist.md`.** Lo que se apartó de esta especificación está en §11 y lo que queda por confirmar con Javier en §12; las decisiones D-08g son las **237 a 245** de `DECISIONES.md`. El texto de §0 a §10 es la especificación tal como se aprobó, salvo las notas marcadas «Construido».
>
> **Nota (08p, `0.40.0 · Pagos`, 2026-12-20):** Nueva compra exige además la forma de pago (cinco modalidades, partes con fecha probable y monto, casilla «Pagos con IGV») y crea con `crear_compra_con_pagos`, que envuelve a `crear_compra` sin cambiarla. Ver `docs/modulos/08p-forma-de-pago.md`.
>
> Es la entrega que la ficha 08 llamaba `0.13.1 · M8` (§0.4, §0.7, §11), **recortada** a lo que cabe en una noche y con lo recortado anotado en §7 con su motivo.
>
> - **Migración: `0049_compras_captura.sql`**, solo funciones nuevas (ninguna tabla ni columna, ningún `create or replace` de funciones existentes). La `0026` que tenía reservada `0.13.1` **se retira sin usarse**: aplicar hoy una `0026` detrás de la `0048` rompería el orden del registro (`migraciones_aplicadas`). La `0047` sigue reservada para E3a de 07j y la `0048` es de 08f (validación de embarques). **08e pasa a la siguiente libre después de esta (previsiblemente la `0050`)**. Humo: `scripts/humo-0049.sql`.
> - **Versión propuesta: `0.23.0 · M8 g`**: lleva migración y pantallas nuevas, así que toma la siguiente versión menor libre después de la `0.22.4 · M8 f` de 08f (regla de 08b-1b y de 08c E1, PLAN §5), con la letra de su ficha. **La etiqueta `0.13.1` queda como nombre de la entrega** («captura manual de `0.13.1`») y no como número: las versiones no bajan. 08f anotaba que 08e «sigue siendo la `0.23.0 · M8 e`»: si 08g cierra antes, 08e toma la siguiente menor libre al cerrar (previsiblemente `0.24.0 · M8 e`). No se toca `src/lib/version.ts` hasta cerrar.
> - Commits `M8:`. Sin datos reales en pruebas ni en el humo: proveedores «Proveedor Norte» y «Taller Lima Centro», marcas ALFA (específica) y BETA (al barrer), planner P, comprador C1 y C2, admin A.

## 0. Punto de partida (verificado en el árbol el 2026-12-04)

**Pedido de Javier (2026-12-04).** «No pude crear ninguna compra nueva en la plataforma.» Quiere crear compras a mano, editarlas y confirmar borradores, validado y publicado mañana.

**Por qué no puede hoy.** La captura manual nunca se construyó. Verificado:

| Pieza | Estado real |
|---|---|
| `src/app/api/compras/route.ts` | Solo `GET`. El comentario dice «No hay `POST` en `0.13.0`» |
| `src/app/api/compras/[id]/route.ts` | Solo `GET`. No hay `PATCH` |
| Rutas de líneas | Solo las de 08c: `lineas/[lineaId]/ficha` (descripción y modelo) y `lineas/[lineaId]/fotos…`. No hay alta, edición ni baja de líneas |
| Confirmar | No existe ruta ni función SQL. Un borrador del importador normal **no se puede confirmar** |
| `src/lib/compras/permisos.ts` | `FUNCIONES_DISPONIBLES_0_13_0 = { editar: false, confirmar: false, aplicar_reparto: false }` y `FUNCIONES_DISPONIBLES_0_13_1` (todo `true`) ya definidas; `armarCompraApi` (`servicio.ts`) usa la `0_13_0` y la fase `m8` |
| `src/lib/compras/reglas.ts` | `transicion` ya admite `editar` (salvo `cancelada`) y `confirmar` (`borrador` con ≥ 1 línea activa). `motivoRechazoLinea` (regla 15: específica con exactamente una de marca o agrupación; `barrer_marca` sin GML ni agrupación y con marca `barrido` o `mixta`; equivalencia solo en nodo GMLE y del mismo nodo; destino `tienda` con tienda activa; entregas el primer día de mes que suman las unidades), `fundirEntregas`, `resolverUnidadDeMarca`, `admiteLote` |
| `src/lib/compras/reparto.ts` | `repartirLinea` (reparto por entrega con la temporada del mes y el alcance), `hayRepartoCambio` |
| `src/lib/flujo/servicio.ts` | `excesoDeLineasNuevas(d, lineas)`: calcula el flujo de hoy con líneas hipotéticas añadidas como confirmadas y devuelve las que suben el exceso. Lo usa el importador (aviso informativo) |
| SQL vigente | `importar_compra` (versión de la `0034`; misma firma que la `0025`; motivo `compra_no_borrador` para el actor `restringido`), `registrar_recepciones`, `quitar_recepcion`, `cancelar_compra`, `compra_recalcular_estado` (recalcula recibidas, canceladas, `llegada_periodo` y estado; con borrador devuelve `borrador`), `compra_foto`, `compra_foto_entregas` (08b), `editar_oc_compra` (08b-1b, no sube `revision`), `editar_ficha_linea` (08c, bloquea solo la línea) |
| Agrupadores (08b) | `compra_entrega_asignaciones.entrega_id → compra_linea_entregas` **`on delete restrict`**: una entrega con asignaciones no se puede borrar. Contrato §3.10 de 08b para esta entrega: actualizar en el lugar, `409 entrega_asignada`, nunca escribir asignaciones |
| Proveedores (08c) | `SelectorProveedor` (`src/components/proveedores/selector-proveedor.tsx`) construido y **sin montar**; usa `POST /api/compras/proveedores` con `modo: "rapido"` (`requireUser`). `proveedores.moneda` (habitual) existe |
| Pantalla | `/compras/registro` (`registro-panel.tsx`): lista, detalle (`DetalleCompra`), importador, diálogos de ingreso, cancelar, viaje y asignar a embarque. Sin botón «Nueva compra» |

**Cómo entran hoy las compras.** Carga inicial del planner → `confirmada`; importador normal (los tres roles) → `borrador`, que no cuenta en el flujo (`ESTADOS_QUE_CUENTAN = confirmada, recibida`) y hoy se queda así para siempre.

**Decisiones vigentes que esta ficha respeta** (no se contradicen; donde se recorta, va en §9 como propuesta):

- 26 (definiciones del dueño): se puede confirmar una compra que excede el máximo **con advertencia visible y justificación registrada**. Por eso el exceso **no es solo informativo al confirmar**: pide justificación, pero nunca bloquea (§5, R13).
- 28: no hay propiedad entre quienes escriben; `puede` mira estado y rol. 60: auditoría inmutable. 107: la carga inicial es de admin y planner. 108 y 109: el importador normal es de los tres roles y **el comprador solo agrega líneas a su propio borrador**. 121: la OC la registran los tres roles, única por proveedor entre compras no canceladas. 92: el comprador asigna viajes y embarques.
- 08b §2.9 (orden de candados viaje → embarque → compra) y §3.10 (contrato con esta entrega). 08c §2.7 (contratos de `editar_linea`).

## 1. Objetivo

Que cualquier usuario pueda **registrar una compra a mano** desde Compras (proveedor, fecha, OC, moneda y sus líneas con entregas por mes), que el planner o el admin la **confirmen** para que entre al flujo (también los borradores que llegaron por el importador), y que una compra se pueda **corregir** después sin cancelar y reimportar: cabecera y líneas, con motivo y rastro en el historial cuando ya está confirmada, sin contradecir lo que ya se recibió ni lo que ya viaja en un embarque.

## 2. Modelo de datos (`0049_compras_captura.sql`)

**Ninguna tabla ni columna nueva.** La `0025` ya trae todo lo que esta entrega usa (`compras.revision`, `justificacion_exceso`, `excede_tope_al_confirmar`, `confirmada_*`, `updated_by_*`; `compra_lineas.activo`; `compra_eventos.accion` con `crear`, `editar_cabecera`, `agregar_linea`, `editar_linea`, `quitar_linea`, `confirmar`). `compra_lineas.descripcion` y `.modelo` vienen de la `0039`; `compras.numero_oc` y su índice único parcial `compras_proveedor_oc_uidx` (proveedor, OC entre no canceladas) de la `0038`.

**`importar_compra` no se toca.** La reimportación de filas `cambiada` queda fuera (§7), así que no hace falta.

### 2.1 Convenciones de la migración

Las de la `0025`, `0032`, `0038` y `0039`: idempotente (`create or replace function`); sin `drop`, `delete`, `update` ni `truncate` a nivel de migración (dentro de los cuerpos sí, como en `0007`); sin `do $$`; `language plpgsql`, `security invoker`, `set search_path = ''`; `revoke execute … from public, anon, authenticated` y `grant execute … to service_role` por función; `comment on function` en cada una; termina con su fila en `public.migraciones_aplicadas` (como desde la `0035`). Todas devuelven `jsonb`: `{ ok: true, compra_id, numero, revision, estado, linea_id? }` o `{ ok: false, motivo, detalle? }`. `p_actor = { perfil_id, nombre, restringido? }` (`restringido = true` cuando quien llama es comprador, como en `importar_compra` de la `0034`).

**Pasos comunes de toda función que modifica una compra existente** (los de §0.12 de la ficha 08):

1. `select … from compras where id = p_compra for update` (solo la compra: estas funciones **no** bloquean viajes ni embarques; leen las asignaciones bajo el candado de la compra, que es el que las funciones de agrupadores toman después de los embarques, así que no hay ciclo de interbloqueo con el orden de 08b §2.9; y como suben `revision`, un movimiento de agrupador planificado antes recibe `compra_cambio`).
2. No existe → `no_encontrada`. `estado = 'cancelada'` → `no_editable`. `revision <> p_revision` → `compra_cambio`.
3. Actor restringido: la compra debe ser `borrador` y `perfil_id = actor` (si no, `solo_borrador_propio`). Es la misma regla de la decisión 109, comprobada otra vez bajo el candado.
4. Pertenencia: la línea es de la compra y está activa (`no_pertenece`, `linea_inactiva`).
5. Compra no borrador y `p_motivo` vacío → `motivo_requerido`.
6. Escribe, llama a `compra_recalcular_estado(p_compra)`, sube `revision + 1`, escribe `updated_by_*`.
7. Inserta **un** evento con `antes = compra_foto(c) || compra_foto_entregas(c)` tomado antes de escribir, `despues` igual después, `motivo` y `resumen` (≤ 300, lo arma la API con `resumenCambios`; la función lo recorta).

### 2.2 Las cinco funciones

| Función | Qué hace | Motivos de rechazo |
|---|---|---|
| `crear_compra(p_compra jsonb, p_actor jsonb)` | Inserta una compra **`borrador`** con `origen` = `intercompany_cd` si el proveedor es intercompany y `comprador` si no; `fecha_compra`, `referencia`, `moneda`, `nota`, `numero_oc` (opcional); `perfil_id` y `usuario_nombre` del actor. Inserta sus líneas (1 a 50) con `descripcion` y `modelo` opcionales, sus entregas (`origen = 'manual'`) y, en los lotes, los repartos por entrega que manda la API (pueden venir vacíos: lote sin reparto vigente, R9). `llegada_periodo` = primera entrega. Evento `crear`. **No** asigna viaje: si la pantalla eligió uno, la API llama después a `asignar_viaje_compras` en otra transacción (como el importador, 08b §3.9) | `proveedor_inexistente`, `proveedor_inactivo`, `sin_lineas`, `entregas_no_cuadran`, `max_entregas`, `oc_repetida` (captura `unique_violation` de `compras_proveedor_oc_uidx` y devuelve el número de la compra que ya la tiene) |
| `editar_compra(p_compra uuid, p_revision int, p_cambios jsonb, p_motivo text, p_actor jsonb)` | Cambia solo las claves presentes de `proveedor_id`, `fecha_compra`, `referencia`, `moneda`, `nota`. Si cambia el proveedor, recalcula `origen` (`comprador` ⇄ `intercompany_cd`; `carga_inicial` se conserva). Evento `editar_cabecera` | comunes; `proveedor_inexistente`, `proveedor_inactivo`, `oc_repetida` (cambiar de proveedor una compra con OC choca con el índice, 08b-1b §2.11), `fecha_posterior_a_recepcion` (alguna recepción con `recibida_periodo` < mes de la nueva fecha), `entrega_antes_de_compra` (alguna entrega activa antes del mes de la nueva fecha), `sin_cambios` |
| `guardar_linea(p_compra uuid, p_revision int, p_linea jsonb, p_motivo text, p_actor jsonb)` | **Sin `p_linea.id`**: agrega una línea (con `descripcion` y `modelo` opcionales), sus entregas y repartos; evento `agregar_linea`. **Con `p_linea.id`**: reemplaza la línea entera (tipo, GML, equivalencia, marca o agrupación, alcance, tallas, unidades, costo, destino, tienda, nota) y **reemplaza sus entregas** (ver «Entregas» abajo); los repartos: `p_linea.repartos = null` los conserva, un arreglo los reemplaza (la API decide, R10); evento `editar_linea`. **No toca `descripcion` ni `modelo` al editar**: siguen yendo por `editar_ficha_linea` (08c), que no usa la `revision`; así no hay `409 linea_cambio` falsos ni dos caminos para lo mismo. Conserva `clave_importacion` y `huella_importacion` | comunes; `unidades_menores_que_recibidas`, `saldo_cerrado` (en saldo cerrado no cambian unidades ni entregas), `entregas_no_cuadran`, `max_entregas`, `entrega_antes_de_compra`, `entrega_asignada` |
| `quitar_linea(p_compra uuid, p_linea uuid, p_revision int, p_motivo text, p_actor jsonb)` | `activo = false` (una línea nunca se borra, §0.12 de la 08). Sus entregas y repartos quedan, pero no cuentan (el flujo lee solo líneas activas: `ingresos.ts` filtra `linea.activo`). Evento `quitar_linea` | comunes; `linea_con_recepciones`, `entrega_asignada` (alguna entrega de la línea tiene asignaciones activas), `ultima_linea` (la compra no es borrador y es su única línea activa: se cancela la compra, no se vacía) |
| `confirmar_compra(p_compra uuid, p_revision int, p_repartos jsonb, p_justificacion text, p_excede_tope jsonb, p_actor jsonb)` | `borrador` → `confirmada`. Reemplaza los repartos de **todas** sus líneas activas `barrer_marca` con los que manda la API, calculados con el reparto vigente de hoy (R9). Escribe `confirmada_at`, `confirmada_por_*`, `justificacion_exceso` y `excede_tope_al_confirmar` (la foto `[{ periodo, fila, imi, exceso }]` que calculó la API; `[]` si no hubo). Recalcula estado. Evento `confirmar` con la justificación en `motivo` | `no_encontrada`, `no_editable`, `compra_cambio`, `sin_permiso` (actor restringido: el comprador no confirma), `ya_confirmada`, `sin_lineas`, `sin_reparto` (alguna línea de lote quedaría sin reparto o con repartos que no suman su entrega) |

**Entregas en `guardar_linea` (edición).** Se empareja por `periodo` contra las entregas actuales de la línea:

- Entrega actual **con asignaciones activas** (08b): debe seguir en la lista nueva con el **mismo mes** y con `unidades ≥ Σ asignaciones activas`. Se actualiza **en el lugar** (conserva su `id`, sus asignaciones y su `origen`) y se rehacen solo sus repartos si cambian sus unidades. Si falta o baja de lo asignado → `entrega_asignada` con `detalle = { periodo, asignadas, embarque }` (contrato 08b §3.10).
- Entrega actual **sin asignaciones**: si sigue el mes, se actualiza en el lugar; si no, se borra (sus repartos caen por la cascada; su estado queda en el `antes` del evento).
- Entrega nueva: se inserta con `origen = 'manual'`, sin embarque.
- Al final: `Σ entregas = unidades` (`entregas_no_cuadran`), 1 a 24 entregas (`max_entregas`), y en un lote `Σ repartos` por entrega = sus unidades (`sin_reparto` si la línea está en una compra que no es borrador).

Las recepciones no apuntan a entregas (se asignan FIFO al leer, regla 4 de la 08), así que reemplazar entregas nunca toca recepciones.

**Por qué estas cinco y no las seis de la 08 (§0.4).** `reemplazar_entregas` queda dentro de `guardar_linea`: la pantalla edita una línea con sus entregas de una vez, y una sola función evita estados intermedios (unidades nuevas con entregas viejas que no cuadran). `aplicar_reparto` queda fuera (§7).

### 2.3 Diagrama

```
Nueva compra ─POST /api/compras─► validar (zod + regla 15 + reparto vigente) ─► rpc crear_compra ─► [rpc asignar_viaje_compras]
Detalle ─PATCH /api/compras/[id]──────────────► rpc editar_compra
       ─POST|PATCH …/lineas[/id]──────────────► rpc guardar_linea
       ─DELETE …/lineas/[id]──────────────────► rpc quitar_linea
       ─POST …/confirmar?previsualizar=1──────► repartos de hoy + excesoDeLineasNuevas (sin escribir)
       ─POST …/confirmar──────────────────────► ídem + rpc confirmar_compra
cada rpc: for update compra → revision → escribe → compra_recalcular_estado → revision+1 → compra_eventos
```

## 3. Contratos de API

Handlers en `src/app/api/compras/`, cada uno abre con su guard como primera sentencia, valida con zod (`leerCuerpo` / `leerConsulta` de `src/lib/api/respuestas.ts`), llama a un servicio de `src/lib/compras/servicio.ts` y responde `ok(data)` (`{ data }`). La API **no escribe tablas de compras** (solo `.rpc(`; lo vigila la prueba estática existente). Los motivos de las funciones se traducen con `errorDeMotivo` (`reglas.ts`), ampliando `MOTIVOS_FUNCION_EXTRA` y `ESTADO_HTTP_ERROR_COMPRA` / `MENSAJE_ERROR_COMPRA` (`tipos-api.ts`).

### 3.1 Quién escribe qué (decisión de esta ficha, D-08g-1)

| Acción | admin, planner | comprador |
|---|---|---|
| Crear compra (queda en borrador) | sí | sí |
| Editar cabecera, agregar, editar o quitar línea **de un borrador** | cualquiera | **solo sus propios borradores** (`compras.perfil_id = yo`), como en la decisión 109 |
| Editar una compra **confirmada o recibida** | sí, con motivo | no (`403 solo_borrador_propio`) |
| Confirmar | sí | no (`403` del guard) |
| Cancelar | sí (sin cambios) | sin cambios en esta entrega (`requirePlanner`); ver pregunta 2 |
| Asignar viaje y embarque, OC, fotos, descripción y modelo | sin cambios (los tres roles) | sin cambios |

El resto de la escritura del comprador sigue en M9a (§7). El guard de cada ruta es la barrera de rol; la regla del borrador propio la comprueba el servicio **y** la función SQL (`restringido`) bajo candado.

### 3.2 Rutas

| Ruta | Método | Guard | Cuerpo (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/compras` | POST | `requireUser` | `crearCompraSchema` | `201` `{ compra: CompraApi, avisos: AvisoCapturaApi[] }` | `400` validación; `404 proveedor_inexistente`; `409 proveedor_inactivo`, `409 oc_repetida`, `409 <motivo regla 15>` con `detalle.linea` (índice) y el texto de `motivoRechazoLinea`, `409 entregas_no_cuadran`, `409 max_entregas`, `409 entrega_antes_de_compra` |
| `/api/compras/[id]` | PATCH | `requireUser` + `puedeEditarCompra` | `editarCompraSchema` | `RespuestaEdicionApi` | `400`; `403 solo_borrador_propio`; `404 no_encontrada`; `409 no_editable`, `compra_cambio`, `motivo_requerido`, `proveedor_inactivo`, `oc_repetida`, `fecha_posterior_a_recepcion`, `entrega_antes_de_compra`, `sin_cambios` |
| `/api/compras/[id]/lineas` | POST | `requireUser` + `puedeEditarCompra` | `{ revision, linea: lineaSchema, motivo? }` | `201` `RespuestaEdicionApi` (con `linea_id`) | los de `PATCH /api/compras/[id]` que aplican, más los de regla 15, `entregas_no_cuadran`, `max_entregas`, `sin_reparto` (solo si la compra no es borrador) |
| `/api/compras/[id]/lineas/[lineaId]` | PATCH | `requireUser` + `puedeEditarCompra` | `{ revision, linea: lineaSchema, motivo? }` | `RespuestaEdicionApi` | los de `POST …/lineas`, más `404 no_pertenece`, `409 linea_inactiva`, `409 unidades_menores_que_recibidas`, `409 saldo_cerrado`, `409 entrega_asignada` |
| `/api/compras/[id]/lineas/[lineaId]` | DELETE | `requireUser` + `puedeEditarCompra` | query `quitarLineaSchema = { revision: coerce int ≥ 0, motivo?: ≤ 300 }` | `RespuestaEdicionApi` | `404 no_pertenece`; `409 linea_con_recepciones`, `409 entrega_asignada`, `409 ultima_linea`, `409 motivo_requerido`, `409 compra_cambio`, `409 no_editable`, `403 solo_borrador_propio` |
| `/api/compras/[id]/confirmar` | POST | **`requirePlanner`** | `confirmarSchema = { revision, justificacion_exceso?: 1-300 }`; `?previsualizar=1` no escribe | sin previsualizar: `CompraApi` (`confirmada`). Con `previsualizar=1`: `VistaPreviaConfirmarApi = { excede_tope: ExcesoFilaApi[], exceso_evaluado: boolean, sin_reparto: { linea_id, marca }[], reparto_actualizado: { linea_id, de, a }[], avisos }` | `404`; `409 ya_confirmada`, `sin_lineas`, `sin_reparto` (con las líneas), **`exceso_sin_justificar`** (con `excede_tope[]`), `compra_cambio`, `no_editable` |

**Esquemas** (en `src/lib/compras/esquemas.ts`, con los mensajes en castellano y reutilizando `fechaSchema`, `mesSchema`, `textoOpcional`, `revision`, el patrón de OC de `editarOcSchema` y las constantes `MAX_*` de `tipos.ts`):

```ts
const entregaSchema = z.object({ periodo: mesSchema, unidades: z.number().int().min(1).max(MAX_UNIDADES_LINEA) });
const comunLinea = {
  tallas: z.enum(TALLAS_COMPRA).default("ambas"),
  unidades: z.number().int().min(1).max(MAX_UNIDADES_LINEA),
  costo_unitario: z.number().min(0).max(1_000_000).nullish(),
  entregas: z.array(entregaSchema).min(1).max(MAX_ENTREGAS),          // refine: Σ = unidades; meses sin repetir (o fundirEntregas)
  destino: z.enum(DESTINOS_COMPRA).default("cd"),
  tienda_id: z.uuid().nullish(),                                    // refine: destino 'tienda' ⇔ tienda_id
  nota: textoOpcional("La nota", MAX_NOTA_LINEA),
  descripcion: textoOpcional("La descripción", MAX_DESCRIPCION_LINEA), // solo al crear la línea (§2.2); 200, de src/lib/fotos/esquemas.ts
  modelo: textoOpcional("El modelo", MAX_MODELO_LINEA),                 // ídem; 60
};
export const lineaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("especifica"), genero_mundo_linea_id: z.uuid(), equivalencia_id: z.uuid().nullish(),
    marca_id: z.uuid().nullish(), agrupacion_marca_id: z.uuid().nullish(), ...comunLinea }),   // refine: exactamente una de marca / agrupación
  z.strictObject({ tipo: z.literal("barrer_marca"), marca_id: z.uuid(),
    alcance: z.object({ generos: z.array(z.uuid()).max(20), mundos: z.array(z.uuid()).max(20), lineas: z.array(z.uuid()).max(200) }).partial().nullish(),
    ...comunLinea }),
]);                                                                 // 'barrer_mezcla' no entra: tipo_no_disponible (M9a)
export const crearCompraSchema = z.strictObject({
  proveedor_id: z.uuid(), fecha_compra: fechaSchema, moneda: z.enum(MONEDAS).default("PEN"),
  numero_oc: ocOpcional, referencia: textoOpcional("La referencia", MAX_REFERENCIA), nota: textoOpcional("La nota", MAX_NOTA_COMPRA),
  viaje_id: z.uuid().nullish(), lineas: z.array(lineaSchema).min(1).max(50),
});
export const editarCompraSchema = z.strictObject({
  revision, proveedor_id: z.uuid().optional(), fecha_compra: fechaSchema.optional(), moneda: z.enum(MONEDAS).optional(),
  referencia: textoOpcional(...).optional(), nota: textoOpcional(...).optional(), motivo: textoOpcional("El motivo", MAX_MOTIVO_EVENTO),
});                                                                 // refine: al menos un campo además de revision y motivo
export const guardarLineaSchema = z.strictObject({ revision, linea: lineaSchema, motivo: textoOpcional("El motivo", MAX_MOTIVO_EVENTO) });
export const confirmarSchema = z.strictObject({ revision, justificacion_exceso: textoOpcional("La justificación", MAX_JUSTIFICACION_EXCESO) });
```

Cambios respecto de los esquemas de §0.4 y §7 de la 08: el proveedor se elige siempre por `id` (el alta al vuelo la hace `SelectorProveedor` contra `POST /api/compras/proveedores` antes de guardar, así que desaparece `proveedor_nombre`); `origen` lo decide el servidor; la compra nace con sus líneas (una sola transacción); `llegada_periodo` suelto desaparece (la pantalla manda siempre `entregas`, con una por defecto); `justificacion_exceso` deja de ir en `editarLineaSchema` (§7). Un nombre de clave desconocido da `400` (`strictObject`).

**Tipos nuevos** (`src/lib/compras/tipos-api.ts`): `AvisoCapturaApi` (`sin_reparto`, `miembro_resuelto`, `directo_con_regla`, `directo_sin_regla`, `entrega_pasada`, `viaje_no_asignado`, `exceso_no_evaluado`); `ExcesoFilaApi = { linea_id: string; fila: string /* «HOMBRE · URBANO · DENIM × RECONOCIDO» */; periodo: string; imi: number; exceso: number }`; `VistaPreviaConfirmarApi`. `AvisoEdicion` y `RespuestaEdicionApi` ya están en la 08 §7: se usan `vuelve_a_confirmada`, `reparto_actualizado`, `recepciones_reclasificadas` y `moneda_sin_conversion`, más `clave_otro_proveedor` (nuevo: se cambió el proveedor de una compra con líneas importadas; reimportar el archivo original creará líneas nuevas). `CompraApi.puede` no cambia de forma: `editar` y `confirmar` pasan a calcularse con `FUNCIONES_DISPONIBLES_0_13_1` y la regla de §3.1.

**Servicio** (`src/lib/compras/servicio.ts`, con un archivo puro nuevo `src/lib/compras/captura.ts`): `crearCompra`, `editarCompra`, `guardarLinea`, `quitarLinea`, `confirmarCompra` y `vistaPreviaConfirmar`. Para validar leen el catálogo con la misma función que el importador (`estadoImportacion` o una extracción suya: nodos, equivalencias, marcas con `modalidad_efectiva`, agrupaciones, tiendas, proveedores, repartos vigentes de las marcas con lote y reglas intercompany) y reutilizan `motivoRechazoLinea`, `resolverUnidadDeMarca` (un miembro de conjunto se guarda como su cabeza, aviso `miembro_resuelto`), `repartirLinea`, `fundirEntregas` y los avisos de línea del importador. El exceso al confirmar usa `excesoDeLineasNuevas` (o una variante `excedeTopeDeLineas` que devuelva `ExcesoFilaApi[]` estructurado en vez del texto; `excesoDeLineasNuevas` queda como envoltura para el importador). Como la ruta de compras no importa `src/lib/flujo/**` desde `src/lib/compras/**` (prueba de independencia), el cálculo se inyecta desde el handler, igual que en `POST /api/compras/importar`.

**`puedeEditarCompra(rol, compra, perfilId)`** (pura, en `permisos.ts`): `false` si `cancelada`; admin y planner, `true`; comprador, solo `estado = 'borrador' && compra.perfil_id === perfilId`. `puede(...)` la usa para `editar`; `confirmar` exige `esPlanner`.

### 3.3 Pruebas de guardas que cambian

En `tests/api.guards.roles.test.ts` (solo `backend`):

- **`esDe08c` deja de tragarse las rutas nuevas.** Hoy es `/^compras\/(proveedores|fotos|\[id\]\/lineas)\//`, que también captura `compras/[id]/lineas/route.ts` y `compras/[id]/lineas/[lineaId]/route.ts`. Pasa a `/^compras\/(proveedores|fotos|\[id\]\/lineas\/\[lineaId\]\/(fotos|ficha))(\/|$)/` (o equivalente). La lista de nueve escrituras de 08c no cambia.
- **Bloque M8**: la lista de escrituras pasa de siete a trece: suma `POST compras`, `PATCH compras/[id]`, `POST compras/[id]/lineas`, `PATCH compras/[id]/lineas/[lineaId]`, `DELETE compras/[id]/lineas/[lineaId]` y `POST compras/[id]/confirmar`. Las que no exigen rol pasan de dos a siete: `POST compras/importar`, `PUT compras/[id]/oc` y las cinco de captura y edición. `POST compras/[id]/confirmar` **exige rol**.
- Casos nuevos: sin sesión, `401` en las seis; comprador, `403` en `confirmar` sin tocar tablas; comprador en las cinco abiertas pasa el guard y se frena en el cuerpo (`400` con cuerpo vacío) sin tocar ninguna tabla de datos.

En `tests/api.guards.analizador.ts` y `tests/api.guards.estatico.test.ts`: las cinco escrituras abiertas se suman a `ESCRITURAS_ABIERTAS_A_COMPRADOR` (26 → 31, con la cita de esta ficha y de la decisión 109) y la expresión que exige que sean de compras admite `src/app/api/compras/route.ts` y `src/app/api/compras/[id]/route.ts`. Si se adopta la pregunta 2 (el comprador descarta su borrador), `POST compras/[id]/cancelar` pasa también a abierta (32) y deja de exigir rol.

Pruebas de handler (`tests/compras.captura.handlers.test.ts`, con `tests/compras.fake-db.ts`): C1 edita su borrador (200), C1 edita el de C2 (`403 solo_borrador_propio`) y una confirmada (`403`), P edita el borrador de C1 (200), P edita una confirmada sin motivo (`409 motivo_requerido`), ids cruzados de otra compra (`404 no_pertenece`, regla 30 de la 08).

## 4. Pantallas

**Recomendación: una sola página para la compra nueva, y modales sobre el detalle para editar.** Una compra típica tiene una a cinco líneas; un asistente por pasos obliga a ir y volver para corregir y en el celular esconde el total. Una página con tres bloques apilados se lee igual en 390 px y en el escritorio, y guarda todo en una sola petición (un solo borrador, sin compras a medias).

### 4.1 Compras → «Nueva compra» (`/compras/registro/nueva`, los tres roles)

> **Construido:** la captura vive en el panel de Compras con `?nueva=1`; `/compras/registro/nueva` redirige ahí (§11, punto 1).

- **Entrada**: botón primario **«Nueva compra»** en la cabecera de `/compras/registro`, junto a «Importar», para los tres roles. En el celular, un botón de ancho completo arriba de la lista.
- **Bloque Cabecera** (`Card`, `Field`, `Input`, `Select`, `Textarea` de `src/components/ui/form.tsx`):
  - Proveedor* con **`SelectorProveedor`** de 08c (se monta por primera vez aquí): autocompletado de activos y «Crear «X»» con sus avisos de repetido y parecido. Al elegir, la moneda toma la **habitual del proveedor** si la tiene.
  - Fecha de compra* (hoy en Lima por defecto), Moneda* (PEN / USD), OC (opcional; mismo patrón y mensaje que `EditorOc`), Referencia (≤ 80), Nota (≤ 500).
  - Viaje: el **viaje activo** por defecto (`useViajeActivo`), «Sin viaje» posible (08b §3.9, contrato §3.10).
- **Bloque Líneas**: una tarjeta por línea con un resumen en dos renglones («1 · Específica · HOMBRE · URBANO · DENIM · ALFA · ambas · 600 u · S/ 12,50 · llega nov-2026 · CD» / «Entregas: nov 300 · dic 300»), con [Editar] y [Quitar]. Debajo, **«+ Agregar línea»**, que abre el formulario de línea (§4.3). Al pie, el total de unidades y de costo por moneda.
- **Guardar**: botón **«Guardar borrador»** (deshabilitado mientras envía, para no crear dos compras con un doble toque). Al guardar abre el detalle de la compra creada (`/compras/registro?compra=<id>`) con el mensaje «C-000123 quedó en borrador. No cuenta en el flujo hasta que el planner la confirme.» y los avisos de la respuesta.
- **Validaciones visibles**: campo obligatorio vacío; OC con caracteres no admitidos; «La OC 4500123 ya está en C-000101 de este proveedor» (`409 oc_repetida`); «Proveedor inactivo: pide a un planner que lo reactive»; un error de línea marca su tarjeta y abre su formulario con el texto de `motivoRechazoLinea`; salir con cambios sin guardar pide confirmación (`DialogoConfirmar`).

### 4.2 Detalle de la compra (`DetalleCompra`, ampliado)

| Rol y estado | Acciones nuevas |
|---|---|
| admin o planner, `borrador` | «Editar cabecera», por línea «Editar» y «Quitar», «+ Agregar línea» y **«Confirmar compra»** (botón primario) |
| admin o planner, `confirmada` o `recibida` | «Editar cabecera», «Editar», «Quitar», «+ Agregar línea»; cada uno pide **Motivo*** antes de guardar |
| comprador, borrador **propio** | «Editar cabecera», «Editar», «Quitar», «+ Agregar línea». Sin «Confirmar»: «Pide al planner que la confirme» |
| comprador, cualquier otro caso | lo de hoy (solo lectura, más OC, viaje, embarque y fotos) |
| `cancelada` | nada nuevo |

- **Editar cabecera** (`Modal`; pantalla completa en el celular): los mismos campos del bloque Cabecera salvo OC (sigue con `EditorOc`) y viaje (sigue con `DialogoViajeCompra`). Con motivo si no es borrador.
- **Editar línea** y **Agregar línea**: el formulario de §4.3 en un `Modal`. Una línea con recepciones muestra «300 u ya recibidas: no puede quedar por debajo». Una entrega asignada a un embarque se ve con su chip `Embarque 261101 · 300 u` y su mes **no se puede cambiar ni bajar de lo asignado** en el formulario («Para moverla, usa el embarque»).
- **Quitar línea**: `DialogoConfirmar` («¿Quitar la línea 2 · 600 u? Deja de contar en el flujo. Queda en el historial.»), con motivo si no es borrador. Si tiene recepciones o embarque, el botón aparece deshabilitado con la razón.
- **Confirmar compra**: abre un `Modal` que primero pide la vista previa (`?previsualizar=1`) y muestra:
  - «Al confirmar, C-000123 entra al flujo: 1 200 u entre nov-2026 y ene-2027.»
  - Si hay exceso: un `Alert` de advertencia por fila y mes («HOMBRE · URBANO · DENIM × RECONOCIDO · nov-2026 · IMI 15,1 · 1 127 u sobre el tope») y el campo **Justificación*** (1 a 300). Confirmar sin ella no se habilita.
  - Si no se pudo evaluar (no hay proyección cerrada): «No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual.» (no bloquea).
  - Si un lote no tiene reparto vigente: `Alert` de error «La línea 2 (BETA al barrer) no tiene reparto aprobado en Marcas al barrer: apruébalo o cámbiala a específica» y el botón deshabilitado.
  - Si el reparto vigente es otro que el guardado en el borrador: «La línea 2 se repartirá con la versión 3 (el borrador tenía la 2)».
  - [Cancelar] [Confirmar compra].
- **`409 compra_cambio`** en cualquier acción: el mensaje de siempre («Otra persona cambió esta compra mientras editabas: recarga.») con [Recargar], como hoy en recibir y cancelar.
- **Fotos**: una línea guardada ya muestra `FotosLinea` y `FichaLinea` en el detalle (08c). En el formulario de una línea nueva no hay fotos: «Guarda la compra para agregar fotos» (contrato 08c §11.P1).

### 4.3 Formulario de línea (`src/components/compras/formulario-linea.tsx`, nuevo; lo usan la página nueva y el detalle)

- **Tipo**: «Específica» o «Lote al barrer de una marca» (`Chips` o radio).
- **Específica**: Género*, Mundo*, Línea* en cascada (`useArbol` + `nodosDeArbol` / `opcionesArbol` de `vista-flujo.ts`, como `BarraFiltrosCompras`); Equivalencia* solo si el nodo es GMLE; **Marca o Agrupación de marcas** (un conmutador: exactamente una, con `useMarcas` y la lista de agrupaciones de marca).
- **Lote**: Marca* (solo las de modalidad al barrer o mixta; si se elige otra, «ALFA no se trabaja al barrer: usa una línea específica»); Alcance opcional por géneros, mundos y líneas (`ChipsMultiples`). Si la marca no tiene reparto vigente: aviso «BETA no tiene reparto aprobado: el borrador se guarda, pero no se podrá confirmar hasta aprobarlo en Marcas al barrer».
- **Comunes**: Tallas (Centrales / Extremas / Ambas, por defecto Ambas), Unidades*, Costo unitario (en la moneda de la compra), **Mes de llegada*** (`aaaa-mm`), Destino (CD por defecto / Tienda, que pide la tienda / Intercompany directo, con el aviso `directo_con_regla` existente), Nota. En una línea nueva, Descripción y Modelo (08c).
- **Entregas**: por defecto **una entrega**: todas las unidades en el mes de llegada, sin mostrar tabla. «Partir en varias entregas» abre una tabla editable (mes, unidades; «+ Entrega»; hasta 24) con la suma en vivo «Asignadas 600 de 600»; si no cuadra, el botón Guardar se deshabilita con «Faltan 100 u» o «Sobran 100 u». El mes de llegada pasa a ser la primera entrega.
- **Celular**: todo en una columna, controles de 44 px, teclado numérico en unidades y costo (`inputMode="numeric"` / `"decimal"`), botones fijos al pie del `Modal`. Nada fuera de pantalla a 390 px.

**Componentes que se reutilizan**: `Modal`, `DialogoConfirmar`, `Card`, `Button`, `Alert`, `Badge`, `Field`/`Input`/`Select`/`Textarea`, `Chips`, `ChipsMultiples`, `EmptyState` (`src/components/ui/`); `SelectorProveedor` (08c); `EditorOc`, `DialogoViajeCompra`, `DialogoAsignar`, `DialogoCancelar`, `DetalleCompra`, `formato.ts`, `vista-compras.ts`, `vista-flujo.ts` (compras); `FotosLinea`, `FichaLinea` (fotos); hooks `useCompra`, `useCompras`, `useMarcas`, `useProveedores`, `useAccion` (`use-compras.ts`), `useArbol`, `useViajeActivo`. Lógica de pantalla pura y probada en `src/components/compras/vista-captura.ts` (resumen de línea, entregas por defecto, suma, textos de error).

## 5. Reglas de negocio (vitest)

Cada una con su prueba; las de la base, además, en `scripts/humo-0049.sql`.

1. **R1 · Nace en borrador.** `POST /api/compras` crea siempre `borrador`, a nombre de quien la crea, `origen = comprador` (o `intercompany_cd` con proveedor intercompany); no suma al flujo ni a «Por ingresar» de Embarques hasta confirmarse.
2. **R2 · Línea válida** = regla 15 de la 08 (`motivoRechazoLinea`), la misma que el importador: específica con GML y **exactamente una** de marca o agrupación; lote con marca al barrer o mixta, sin GML ni agrupación; equivalencia solo en nodo GMLE y del mismo nodo; destino `tienda` ⇔ tienda activa de tipo Tienda; `barrer_mezcla` → `tipo_no_disponible`.
3. **R3 · Entregas.** 1 a 24 por línea, meses sin repetir (se funden), primer día del mes en la base, `Σ = unidades`; una línea sin «Partir» lleva una sola entrega en su mes de llegada; `llegada_periodo` = la primera.
4. **R4 · Concurrencia.** Toda escritura sobre una compra existente lleva `revision`: dos pestañas con la misma → la primera pasa y sube `revision`; la segunda recibe `409 compra_cambio` sin escribir nada (regla 25 de la 08). Un fallo a mitad de función no deja nada escrito.
5. **R5 · Cancelada es inmutable**: editar cabecera, guardar o quitar línea y confirmar → `409 no_editable`.
6. **R6 · Motivo.** En una compra `confirmada` o `recibida`, toda edición exige motivo (`409 motivo_requerido`) y queda en `compra_eventos.motivo`; en un borrador es opcional.
7. **R7 · Auditoría.** Cada escritura deja exactamente un evento (`crear`, `editar_cabecera`, `agregar_linea`, `editar_linea`, `quitar_linea`, `confirmar`) con `antes` y `despues` completos (compra, líneas, entregas, repartos resumidos y asignaciones), quién y cuándo, y sube `updated_by_*`.
8. **R8 · Lo recibido manda.** Una línea con recepciones no baja de lo recibido (`409 unidades_menores_que_recibidas`) ni se quita (`409 linea_con_recepciones`); en saldo cerrado no cambian unidades ni entregas (`409 saldo_cerrado`). Si una edición deja algo pendiente en una `recibida`, vuelve a `confirmada` (aviso `vuelve_a_confirmada`); si todo queda recibido, pasa a `recibida`.
9. **R9 · Lote y reparto vigente.** Un lote se reparte por entrega con el reparto **vigente** de M12 (temporada del mes de la entrega, alcance). En un borrador se puede guardar sin reparto vigente (aviso `sin_reparto`, no cuenta). **Confirmar** recalcula el reparto de todos los lotes con el vigente de hoy y se niega si alguno no lo tiene (`409 sin_reparto`). En una compra confirmada, una edición que obliga a rehacer el reparto sin vigente → `409 sin_reparto`. **Invariante: una línea de lote activa de una compra que cuenta siempre tiene repartos que suman cada entrega** (D-08g-3).
10. **R10 · Cuándo se rehace el reparto** de un lote al editar: si cambian tipo, marca, alcance, unidades o entregas; si solo cambian costo, tallas, destino, tienda o nota, se conservan los repartos guardados. Si se rehace con otra versión, aviso `reparto_actualizado` (`v2 → v3`).
11. **R11 · Embarques (08b §3.10).** Ninguna función de esta ficha escribe `compra_entrega_asignaciones`. Una entrega con asignaciones activas no cambia de mes ni baja de lo asignado y no se borra (`409 entrega_asignada`, con el embarque); una línea con entregas asignadas no se quita (`409 entrega_asignada`). Lo demás de la línea (GML, marca, costo, tallas) sí cambia: la asignación sigue siendo de la misma entrega. Las entregas nuevas nacen sin embarque y se asignan con «Asignar a embarque…». Tras cualquier edición, `agrupadores_desalineados()` no gana filas.
12. **R12 · OC única por proveedor** (decisión 121): crear con una OC que ya tiene otra compra viva del mismo proveedor, o cambiar de proveedor una compra con OC que choca, → `409 oc_repetida` con el número de la otra compra. Una compra cancelada no bloquea su OC.
13. **R13 · Exceso al confirmar** (decisión 26): el servidor calcula siempre si las líneas de la compra suben el exceso de algún mes de su fila (`excesoDeLineasNuevas`, nunca lo que diga el navegador). Si lo suben y no viene justificación → `409 exceso_sin_justificar` con `excede_tope[]`; con justificación, confirma y guarda `justificacion_exceso` y `excede_tope_al_confirmar`. Sin proyección cerrada no se evalúa: confirma con aviso `exceso_no_evaluado` y `excede_tope_al_confirmar = []`. Nunca bloquea una compra justificada.
14. **R14 · Fechas.** La fecha de compra no puede quedar después del mes de una recepción ya registrada (`409 fecha_posterior_a_recepcion`, espejo de `recepcion_antes_de_compra`) ni después del mes de una entrega (`409 entrega_antes_de_compra`); una entrega en un mes ya cerrado (`≤ k'`) se acepta con el aviso `entrega_pasada` de siempre.
15. **R15 · Roles** (§3.1): el comprador crea, y edita solo sus borradores (`403 solo_borrador_propio`, comprobado en el servicio y en la función bajo candado); no confirma (`403`). Admin y planner editan cualquier compra no cancelada y confirman.
16. **R16 · Quitar línea.** Desactiva, nunca borra; la línea inactiva no cuenta en flujo, pendientes, Embarques ni totales de la compra; en una compra que no es borrador no se puede quitar la única línea activa (`409 ultima_linea`: se cancela la compra).
17. **R17 · Proveedor.** Inactivo no se elige (`409 proveedor_inactivo`); cambiarlo recalcula `origen` entre `comprador` e `intercompany_cd` (la `carga_inicial` se conserva) y, si la compra tiene líneas importadas, avisa `clave_otro_proveedor`.
18. **R18 · Miembro de conjunto.** Elegir una marca miembro guarda la cabeza (`resolverUnidadDeMarca`) con aviso `miembro_resuelto`.
19. **R19 · Borradores del importador.** Se confirman y se editan igual que los capturados a mano; conservan `clave_importacion` y `huella_importacion`.
20. **R20 · Independencia y escritura.** `src/lib/compras/**` sigue sin importar `src/lib/flujo/**` (el exceso se inyecta desde el handler); ninguna ruta escribe tablas de compras salvo por `.rpc(`.

**Casos borde pedidos, resumidos.** Compra con recepciones: R8. Compra cancelada: R5. Línea en un embarque cuyas entregas cambian: R11 (lo más simple y seguro: el formulario fija mes y mínimo de las entregas asignadas y para moverlas se usa el embarque, que ya tiene su motivo, su trazabilidad y su orden de candados). Lote sin reparto vigente: R9. OC duplicada por proveedor: R12. Fecha de compra posterior a una recepción: R14.

**Casos sintéticos** (`tests/compras.fixture.ts`, ampliado): (a) P crea C-000201 a Proveedor Norte con ALFA · HOMBRE · URBANO · DENIM · 600 u en nov y una línea BETA al barrer · 1 000 u nov–dic; queda borrador con 2 líneas, 3 entregas, repartos por entrega y evento `crear`. (b) C1 crea un borrador e intenta editar el de C2 → `403`. (c) P confirma (a) y la línea ALFA deja nov sobre el tope → `409 exceso_sin_justificar`; con justificación → `confirmada`, evento `confirmar`, el flujo suma 1 600 u. (d) Caso 20 de la 08 (edición completa) recortado a esta entrega: C-000012 con 300 de 500 recibidas; bajar a 200 → `409`; bajar a 400 con motivo → pendiente 100; cambiar de GML con recepciones de meses `≤ k'` → aviso `recepciones_reclasificadas`. (e) Línea con la entrega de nov asignada al embarque 261101 (300 u): moverla a dic → `409 entrega_asignada`; subirla a 400 → pasa y la asignación sigue. (f) Borrador del importador con BETA y M12 aprueba la v3 → la vista previa dice `reparto_actualizado 2 → 3` y confirmar guarda la v3.

## 6. Criterios de aceptación / hito de prueba

**Automático** (antes de cada commit): `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`; `scripts/validar-migraciones-local.sh` con la `0049` dos veces; `scripts/humo-0049.sql` en verde (atomicidad, `compra_cambio`, `entrega_asignada`, `oc_repetida`, `sin_reparto` al confirmar, solo `service_role` puede ejecutar, `agrupadores_desalineados() = 0`); la `0049` aplicada en `vector-two` **antes** de publicar el código, verificada (md5 de `pg_get_functiondef` igual al local, `security invoker`, `search_path` vacío, privilegios) y registrada en `migraciones_aplicadas`; tipos regenerados si hiciera falta (no debería: solo funciones).

**Hito con Javier** (sección nueva del `docs/pruebas/cowork-checklist.md`, la siguiente libre después de la de 08f: **la AA**, porque la de 08f es la Z). En sus palabras:

1. Entro a Compras y veo el botón «Nueva compra» (también entrando como comprador).
2. Creo una compra a un proveedor que ya existe, con una línea específica de 600 u que llega en noviembre. Se guarda como borrador y no cambia el flujo.
3. Creo otra compra escribiendo un proveedor nuevo: me ofrece crearlo y queda con «Ficha incompleta» en Proveedores.
4. Pongo una OC que ya tiene otra compra del mismo proveedor y me avisa cuál; con otra OC se guarda.
5. Parto una línea en dos entregas (300 en noviembre y 300 en diciembre); si no suman, no me deja guardar.
6. Agrego una línea de lote al barrer de una marca con reparto aprobado y veo su reparto en el detalle; con una marca sin reparto me deja guardar el borrador pero me avisa que no podré confirmarlo.
7. Confirmo un borrador (uno mío y uno que vino del importador): veo antes el aviso de exceso si lo hay, escribo la justificación, y después la compra aparece en el flujo y en Huecos.
8. Edito una compra confirmada: cambio unidades y costo; me pide motivo y en el historial veo quién, cuándo, qué cambió y por qué.
9. En una compra con unidades ya recibidas no puedo dejar la línea por debajo de lo recibido, ni quitarla.
10. En una línea que ya está en un embarque no puedo mover esa entrega de mes desde la compra; el mensaje me dice que lo haga desde el embarque.
11. Asigno la compra nueva a un embarque con «Asignar a embarque…» y aparece en la tarjeta del embarque.
12. Como comprador: creo y edito mi borrador, no veo «Confirmar», y no puedo editar el borrador de otro ni una compra confirmada.
13. Abro la misma compra en dos pestañas, edito en una y al guardar en la otra me pide recargar.
14. Todo lo anterior en el celular: nada se sale de la pantalla y los botones se tocan bien.

## 7. Fuera de alcance (después, con el motivo)

| Queda fuera | Motivo | Cuándo |
|---|---|---|
| **Reimportar filas `cambiada` como edición** (el importador sigue omitiéndolas con `cambiada_requiere_edicion`; solo cambia el texto: «Edítala a mano en el detalle de C-000101») | Exige comparar `RECIBIDAS` del archivo con recepciones confirmadas después, decidir qué hacer con entregas en embarques y rehacer el reporte: no cabe con seguridad en una noche. Con la edición manual ya hay camino | Ficha propia, siguiente libre |
| **Exceso al editar una compra confirmada** (`409 exceso_sin_justificar` en ediciones, §0.4 de la 08) | `excesoDeLineasNuevas` suma líneas hipotéticas a un flujo que **ya** contiene la línea vieja: para una edición contaría dos veces. Hace falta el cálculo de impacto que quite la línea vieja y ponga la nueva. Mientras tanto la edición de una confirmada exige motivo (R6) | Con el impacto completo (D-08g-4) |
| **Impacto completo** (`POST /api/compras/impacto`, vista previa mientras se escribe, IMI antes y después por mes y por `g` del lote) | Lo más pesado de `0.13.1`; para esta noche basta el exceso en la vista previa de confirmar | Siguiente entrega de compras |
| **Aplicar reparto** por línea, por compra y en bloque por marca | Necesita recorrer compras en lote, subir `revision` en cada una y una pantalla propia; confirmar ya reparte con el vigente | Ídem |
| **Lotes de varias marcas** (`barrer_mezcla`) | Es de M9a (`compra_linea_mezcla`) | M9a |
| «Distribuir por demanda proyectada» (`distribuirPorEstacionalidad`) | Lee la demanda de la fila del flujo; la entrega manual y la de una sola entrega cubren el pedido | Con el impacto |
| Sugerir el mes de llegada con los plazos del proveedor (08c §2.7) | Útil pero no pedido; la moneda habitual sí se prellena | Mejora menor |
| Embarque y paquete por entrega dentro del formulario | La asignación ya existe en el detalle (`DialogoAsignar`) con sus reglas y candados; meterla en la captura duplicaría lógica | M9a o mejora |
| Avisos `entra_en_subflujo` / `sale_de_subflujo` | Requieren evaluar reglas intercompany mes a mes por línea editada | Con el impacto |
| Mover, dividir o unir líneas entre compras (08b-1b §2.7) | Dos compras bajo candado, arrastre de entregas, asignaciones y recepciones | Ficha propia |
| Pendientes, vista por marca al barrer, Avance por árbol y demás «segunda entrega» de la 08 §0.7 | No son captura ni edición | Siguiente entrega de compras |
| El resto de la escritura del comprador (recibir, cancelar, editar confirmadas, «Aceptar sugerencia») | Decisión 108/109 y §3.1: M9a | M9a |

## 8. Plan por tandas (esta noche)

Cada tanda tiene dueño y archivos exclusivos. No se tocan los cambios sin commit de 08f (`src/lib/compras/agrupadores/**`, `0048`, `scripts/humo-0048.sql`).

| Tanda | Agente (modelo) | Depende de | Archivos | Se da por buena cuando |
|---|---|---|---|---|
| **T1 · Datos** | `datos` (opus) | — | `supabase/migrations/0049_compras_captura.sql`, `scripts/humo-0049.sql`, fila `0049` del registro de `docs/PLAN.md` §5 | Aplica dos veces en local; humo en verde; aplicada y verificada en `vector-two` antes del código (§6) |
| **T2 · Backend** | `backend` (opus) | T1 en local (puede empezar en paralelo con los esquemas y lo puro) | `src/lib/compras/{esquemas,tipos,tipos-api,reglas,permisos,captura,servicio}.ts`, `src/lib/flujo/servicio.ts` (solo la variante estructurada del exceso), rutas `src/app/api/compras/route.ts` (POST), `[id]/route.ts` (PATCH), `[id]/lineas/route.ts`, `[id]/lineas/[lineaId]/route.ts`, `[id]/confirmar/route.ts`; `src/lib/compras/importar.ts` (solo el texto de `cambiada_requiere_edicion`); tests `compras.captura.test.ts`, `compras.captura.handlers.test.ts`, `api.guards.roles.test.ts`, `api.guards.analizador.ts`, `api.guards.estatico.test.ts`, `compras.permisos.test.ts` | R1–R20 en verde; guardas de §3.3; `armarCompraApi` con `FUNCIONES_DISPONIBLES_0_13_1` y `puedeEditarCompra` |
| **T3 · Frontend** | `frontend` (opus) | contratos de T2 (tipos y esquemas primero) | `src/app/(app)/compras/registro/nueva/page.tsx`, `registro-panel.tsx`, `src/components/compras/{formulario-linea,formulario-cabecera,dialogo-confirmar-compra,vista-captura}.tsx/.ts`, `detalle-compra.tsx`, `src/lib/compras/use-compras.ts` (llamadas nuevas), tests `compras.pantalla.captura.test.ts` | Build y tsc limpios; flujo completo en local contra la API; 390 px sin nada fuera |
| **T4 · QA** | `qa` | T2, T3 | solo lectura | Hito de §6 recorrido en Chromium con datos sintéticos; casos (a)–(f) |
| **T5 · Seguridad** | `seguridad` (sonnet) | T4 | solo lectura | Sin críticos ni altos: guardas, `restringido` bajo candado, privilegios de la `0049`, ninguna escritura directa |
| **T6 · Pruebas** | `pruebas` (haiku) | T5 | solo lectura | Informe VERDE o ÁMBAR según `docs/pruebas/plan-integral.md` |
| **T7 · Cierre** | `documentador` | T6 | `docs/**`, `src/lib/version.ts` (`0.23.0 · M8 g`) | PLAN, CHANGELOG, DECISIONES (D-08g-1 a 6), checklist; versión anunciada a Javier |

## 9. Decisiones propuestas (se registran en `docs/DECISIONES.md` al construir)

> **Construido:** registradas como las decisiones **237 a 242** de `DECISIONES.md`, en el mismo orden (D-08g-1 = 237 … D-08g-6 = 242). Lo que se decidió al construir y no estaba aquí va en la 243 a la 245 (§11).

- **D-08g-1 · Roles de la captura.** Crear compra: los tres roles. Editar un borrador: admin y planner cualquiera; el comprador solo los suyos (`403 solo_borrador_propio`, extensión de la decisión 109 a la captura manual). Editar confirmadas y confirmar: admin y planner. Matiza la tabla de guards de la 08 §7, que dejaba toda la escritura del comprador para M9a.
- **D-08g-2 · Migración y versión.** `0.13.1` se construye en la `0049` (la `0026` se retira sin usarse) y publica como `0.23.0 · M8 g`; la etiqueta `0.13.1` queda como nombre de la entrega. 08e pasa a la siguiente migración libre y a la siguiente versión menor libre al cerrar.
- **D-08g-3 · Un lote sin reparto vigente no se confirma.** Reemplaza el «queda `sin_reparto`, no cuenta, avisada» de la 08 §0.4 para líneas sin recepciones: una línea confirmada que no cuenta es la confusión que la `0.13.0` evitó al no importarlas.
- **D-08g-4 · La edición de una confirmada exige motivo y no recalcula el exceso** hasta que exista el impacto completo (la 08 §0.4 pedía `exceso_sin_justificar` también al editar). Confirmar sí lo exige (decisión 26).
- **D-08g-5 · Cinco funciones** (`crear_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`, `confirmar_compra`); reemplazar entregas va dentro de `guardar_linea`, que actualiza en el lugar las entregas asignadas a un embarque.
- **D-08g-6 · Descripción y modelo** se escriben al crear la línea; al editarla siguen por `editar_ficha_linea` (08c), sin pasar por la `revision`. Resuelve el contrato 1 de 08c §2.7 sin `p_antes` en `guardar_linea`.

## 10. Preguntas abiertas para Javier (no bloquean: se construye con la recomendación)

1. **¿El comprador también confirma sus compras?** *Recomendación: no por ahora* (como lo pediste en el encargo): confirmar mete la compra en el flujo y pide justificar el exceso; queda en planner y admin hasta M9a.
2. **¿El comprador puede descartar (cancelar) su propio borrador?** *Recomendación: sí*, solo sus borradores y con motivo, con la función `cancelar_compra` de siempre (sin cambios en la base: la `revision` evita cancelar algo que el planner acaba de confirmar). Sin esto, un borrador mal hecho por un comprador queda en la lista hasta que un planner lo cancele. Si dices que no, se quita de la tanda de backend sin afectar lo demás.
3. **¿Editar una compra confirmada debe pedir justificación de exceso, además del motivo?** *Recomendación: esta noche solo motivo*; el exceso al editar llega con el impacto completo (§7, D-08g-4).

> **Construido (2026-12-04):** (1) el comprador **no** confirma, como se recomendaba; (2) el comprador **no** descarta su borrador: `POST /api/compras/[id]/cancelar` sigue con `requirePlanner`, al revés de la recomendación, y queda en §12 para que Javier lo decida; (3) editar una confirmada pide solo motivo.

## 11. Cambios respecto de la especificación

1. **La captura vive en `?nueva=1`.** La página «Nueva compra» se abre dentro del panel de Compras (`/compras/registro?nueva=1`), como el importador con `?importar=1`, y no en una página propia. `/compras/registro/nueva` existe y redirige ahí. *Por qué:* al guardar, el panel pasa directo al detalle de la compra creada con su mensaje y sus avisos, sin perderlos en una navegación entre páginas (decisión 243).
2. **Pide confirmación al salir con cambios sin guardar** (`use-guardia-salida.ts`), al volver a la lista, al tocar otra entrada del menú y al cerrar o recargar la pestaña: «¿Salir sin guardar?» con [Seguir editando] y [Salir sin guardar]. La ficha lo pedía solo como validación visible; se implementó para todo el formulario de la compra nueva (decisión 243).
3. **El aviso «no tiene reparto aprobado» mientras se llena el formulario lo ven solo admin y planner.** El comprador no puede leer los repartos vigentes de Marcas al barrer (`/api/marcas-barrer/*` es de admin y planner), así que su formulario no avisa al elegir la marca; su borrador se guarda igual, el aviso le llega con la respuesta al guardar, y el planner lo vuelve a ver en la vista previa de «Confirmar», que no deja confirmar (decisión 245).
4. **Al editar, lo ya guardado se acepta aunque hoy esté inactivo.** Una línea vieja cuyo GML ya no está vigente, o con una marca, equivalencia, tienda o alcance desactivados, se puede editar (unidades, costo, entregas, nota) sin obligar a cambiar ese dato: el formulario lo ofrece con «(no vigente)» y la API lo acepta porque es el mismo que ya tenía la línea. Lo que se cambia sí se valida contra el catálogo vigente (decisión 244).
5. **Los lotes de varias marcas (`barrer_mezcla`) no se editan.** En el detalle, «Editar» sale deshabilitado con «Los lotes de varias marcas se editan desde M9a»; «Quitar» funciona como en cualquier línea. La API responde `409 tipo_no_disponible` si se intenta. La ficha los dejaba fuera solo para crear (§7).
6. **Las cuatro funciones que modifican una compra llevan un `p_resumen text default null` al final** de su firma: el texto corto del historial lo arma la API y la función lo recorta a 300; si llega nulo, la función escribe uno propio. Una llamada con los parámetros de §2.2 sigue valiendo (decisión 241).

## 12. Pendientes a confirmar con Javier

Ninguno bloquea el hito. Se construyó como se indica y Javier puede corregirlo en la sección AA del checklist.

1. **Textos del historial escritos por la base.** El evento «crear» lo escribe siempre la `0049` («Compra creada en borrador: 2 linea(s), 1600 u»), y los de editar, agregar, quitar y confirmar también cuando la API no manda su resumen (por ejemplo «Linea quitada: 1200 u»). Esos textos van **sin tildes ni separador de miles**, como el resto de los textos de las migraciones, mientras que la pantalla escribe «línea» y «1 200». ¿Se deja así o se igualan?
2. **El motivo al quitar una línea viaja en la dirección (query) del `DELETE`**, no en un cuerpo, como dice §3.2. Funciona, pero el motivo puede quedar en los registros de acceso del servidor. Si Javier prefiere que no, se pasa a un cuerpo.
3. **No hay tope de borradores por usuario.** Un comprador puede crear tantos borradores como quiera; no cuentan en el flujo, pero ensucian la lista. ¿Hace falta un límite o basta con filtrarlos?
4. **Inactivos ya guardados que se aceptan al editar** (§11, punto 4): GML, marca, equivalencia, tienda y alcance. ¿Está bien que una línea siga con una marca o tienda desactivada mientras no se cambie ese dato?
5. **El comprador no puede descartar su propio borrador** (pregunta 2 de §10, construida al revés de la recomendación): hoy solo admin y planner cancelan. Si Javier dice que sí, es un cambio de guard y de pruebas, sin migración.
6. **El aviso de lote sin reparto mientras se captura, solo para admin y planner** (§11, punto 3): ¿basta con que el comprador lo vea al guardar, o debería verlo ya al elegir la marca (hay que abrirle la lectura de los repartos vigentes)?
