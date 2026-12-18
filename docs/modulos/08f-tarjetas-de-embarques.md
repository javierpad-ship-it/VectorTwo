# 08f · Tarjetas de embarques: lo que falta ingresar por contenedor, con «Validar»

> **Estado: Hecho (0.22.4 · M8 f), 2026-12-04.** Construida, con QA y seguridad pasados y la migración `0048` aplicada en Vector2 antes del código; falta el hito con Javier (sección Z de `docs/pruebas/cowork-checklist.md`). Lo que se apartó de la especificación está en «Cambios respecto a la especificación» y lo que queda por confirmar, en §14. Ficha hermana de 08b (agrupadores) y 08b-1b (fechas logísticas). **Absorbe** la propuesta de lista simplificada de 08e §5.7 (rama `claude/m8-cierre`) y aplica su mismo criterio: una sola fecha que manda (ingreso al stock), un solo indicador por embarque, sin «Vencido (hace N días)» en la lista y sin líneas de producto como unidad de decisión.
>
> - **Migración: `0048_validacion_embarques.sql`** (la `0047` sigue reservada para E3a de 07j). La 08e, que marcaba «`00E8`, propuesta `0048`», pasa a la siguiente libre al construir (previsiblemente la `0050`: la `0049` la tomó la ficha 08g, captura manual de compras, el 2026-12-04). Humo: `scripts/humo-0048.sql`.
> - **Versión: `0.22.4 · M8 f`** (decisión 236, antes D-08f-6). **E3a de 07j pasa a la `0.22.5 · M7 o`**; 08e sigue siendo la `0.23.0 · M8 e` (nota del 2026-12-04: si 08g, captura manual, cierra antes como `0.23.0 · M8 g`, 08e toma la siguiente versión menor libre al cerrar).
> - Commits `M8:`. Sin datos reales en pruebas ni en el humo: proveedores «Proveedor Norte» y «Taller Lima Centro», embarques `261101`, `261102`; planner P, comprador C1, admin A.
> - **Nota posterior (08o, `0.39.1 · Sin OC`, 2026-12-18; decisiones 560 a 564):** las compras sin OC emitida (borradores) ya cuentan en las tarjetas. «Por ingresar», la insignia, el orden, el mes y «Con pendiente» usan lo firme más lo sin OC emitida, y las cifras dicen cuánto es sin OC emitida; un embarque solo con borradores ya no es «Sin pendientes» (revisa la 232 y el caso «solo borradores» de §2 y §7). `por_ingresar` y la validación contra «Por recibir» siguen siendo solo de lo firme; [Validar] no se ofrece si el firme es 0. Detalle en `08o-tarjetas-cuentan-borradores.md`.

## 0. Punto de partida

**Javier, 2026-12-04 (textual en lo esencial):**
1. «Lo que dice el Excel (Por recibir) que está por entrar es lo correcto. Si llegó el contenedor en mar-26 pero no entró al stock, estamos retrasados.»
2. «Ármame en la sección de Embarques tarjetas amigables con la data y les marcas si tienen ingresos pendientes del Excel, y los consideramos.»
3. «Necesito alinear los contenedores, con el detalle de unidades por ingresar en cada uno y poder darle click y validar o editar en cada uno.»
4. Antes: la tabla de Embarques (18 columnas, un «Vencido (hace N días)» por fecha, scroll horizontal) «tiene un UX imposible»; los ingresos se confirman por embarque o paquete, nunca por línea.

**Datos de `vector-two` (verificados por el encargo; las cifras no se copian al repo):** unas dos docenas de embarques (los de la lista del 24-nov, los creados el 1-dic al cargar «Por recibir 261201», un par de cancelados y uno planificado vacío). Las compras activas vienen de «Por recibir»: casi todo lo confirmado está asignado a embarques y queda **un resto pequeño sin embarque**; los borradores (ESTIMADO, CADENA 2027) van aparte. El mes de ingreso al stock del embarque (`periodo_llegada`) coincide con el mes de «Por recibir»: **esa es la verdad**. Los hitos zarpe, arribo e ingreso CD son de la lista vieja; si el Ingreso CD ya pasó y el stock es de un mes posterior, el embarque está **retrasado**, no mal cargado. El ESTADO de «Por recibir» (EN ALMACEN, PACK LIST…) no se guardó y esta ficha no lo inventa (§7).

**Código de partida (`f396c4f`, `0.22.3 · M7 n`), verificado:**

| Pieza | Dónde | Qué se usa |
|---|---|---|
| Lista y detalle | `panel-embarques.tsx`, `lista-embarques.tsx` (`DataTable`, 18 columnas), `detalle-embarque.tsx`, `filtros-embarques.tsx` | El panel decide lista o detalle con `?embarque=`; el detalle se reutiliza entero |
| API | `listarEmbarques` y `detalleDe` en `src/lib/compras/agrupadores/servicio.ts` | La lista ya carga todo con `mundoCompleto` (una lectura) y calcula `ix.pend` con `pendientesDe` (FIFO de M8, «estimado»). **No** carga `nombresDeCatalogo` ni `kPrimaDe` |
| Tipos | `EmbarqueApi` (`totales.{unidades,pendientes,recibidas,compras,lineas,paquetes}`, `periodo_llegada`, `proveedores`, `hitos`, `avisos`), `EmbarqueDetalleApi` (`paquetes`, `asignaciones` con `linea.{gml,marca,agrupacion_marca}` y `compra.numero_oc`) | Se amplían (§3) |
| Pendiente | `totales.pendientes` suma **también los borradores** (`clasificarAsignacion` solo marca histórico lo recibido, cancelado o completo) | La tarjeta separa lo que cuenta (`confirmada`/`recibida`, `ESTADOS_QUE_CUENTAN`) de los borradores |
| Sin embarque | `leerSinAsignar` (pestaña «Sin agrupador») | Misma regla para el resumen «Sin embarque» |
| Permisos | `permisos.ts`: los tres roles editan (`requireUser`); cerrar, reabrir, cancelar y revertir, `requirePlanner` | «Validar» entra como `requirePlanner` |
| `k'` | `kPrimaDe` (`src/lib/compras/servicio.ts`) = `hastaPorDefecto` | Para «Ingreso vencido», igual que 08e §2 |

## 1. Objetivo

Que la pestaña Embarques responda de un vistazo, contenedor por contenedor, **cuánto falta entrar al stock y en qué mes** según «Por recibir», si va **retrasado** frente a su llegada al CD, y si Javier ya lo **validó**. Una tarjeta por embarque reemplaza la tabla ancha; el clic abre el detalle que ya existe (editar con las herramientas actuales) y suma **Validar**, una marca auditada que caduca sola si el embarque cambia después.

## 2. Conceptos

| Concepto | Definición |
|---|---|
| **Por ingresar** | Σ `pendiente` de las asignaciones activas, no históricas, de compras `confirmada` o `recibida`. Es lo que lee el flujo. Los borradores se muestran aparte («+ 2.000 u en borrador, no cuentan») |
| **Mes de ingreso** de una asignación | `coalesce(paquete.periodo_ingreso, embarque.periodo_llegada)` (`mesDeDestino`, 08b-1b §2.4 bis), igual que 08e §2 |
| **En CD desde** | `fecha_llegada_estimada` (Ingreso CD) cuando ya pasó (`< hoy` en Lima) |
| **Estado de la tarjeta** (uno solo, en este orden de precedencia) | 1. **Cancelado**: `estado = cancelado`. 2. **Ingreso vencido**: algún mes de ingreso `≤ k'` con por ingresar > 0 (mismo criterio que «vencido» de 08e; cuando 08e exista, enlaza a «Llegadas por cerrar»). 3. **Retrasado**: por ingresar > 0, Ingreso CD `< hoy` y todos sus meses con pendiente `> k'`; muestra «En CD desde 12-mar-2026». 4. **Ingreso pendiente (Por recibir)**: por ingresar > 0 y nada de lo anterior. 5. **Sin pendientes**: por ingresar = 0 (vacío, recibido o solo borradores) |
| **Validación** | Registro de que P o A revisó el embarque contra «Por recibir». **Vigente** si la `revision` del embarque y la **huella de contenido** son las mismas que al validar; si no, **desactualizada** |
| **Huella de contenido** | md5 estable (como `src/lib/curvas/huellas.ts`) de: `periodo_llegada`, `estado`, y por cada asignación activa ordenada por id: `id`, `unidades`, `pendiente`, mes de ingreso, `paquete_id`, `compra.estado`, `compra.revision`. Cubre lo que la `revision` del embarque no ve: editar la compra, registrar recepciones, recargar «Por recibir» |

**Por qué huella además de `revision`.** `compra_embarques.revision` sube con las funciones de agrupadores (asignar, quitar, fechas, paquetes, editar), pero **no** cuando se edita una compra o se registra una recepción, que también cambian lo que falta ingresar. Con las dos, «desactualizada» es fiel sin triggers en otras tablas.

## 3. Modelo de datos (`0048`)

Convenciones de `docs/PLAN.md` §3 y de 0032/0036/0038: idempotente (`create … if not exists`, `create or replace`), sin `drop`/`delete`/`update`/`truncate` a nivel de migración ni relleno; catálogos en zod sin `check`; RLS activo **sin políticas**; `revoke all … from public, anon, authenticated` y `grant` explícito a `service_role`; funciones `security invoker`, `set search_path = ''`, `execute` solo para `service_role`; `comment on` en cada objeto; registro en `public.migraciones_aplicadas`.

### 3.1 Tabla nueva `compra_embarque_validaciones` (una fila por validación)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid pk default gen_random_uuid()` | |
| `embarque_id` | `uuid not null → compra_embarques on delete restrict` | Índice `(embarque_id, created_at desc)` |
| `validado_revision` | `integer not null`, `check (>= 0)` | `compra_embarques.revision` al validar |
| `validado_huella` | `text not null`, `check (char_length = 32)` | Huella de contenido (§2), la calcula TS |
| `unidades_por_ingresar` | `integer not null`, `check (>= 0)` | Lo que se vio al validar (para el historial) |
| `resumen` | `jsonb not null default '[]'`, `check (jsonb_typeof = 'array')` | Copia de `ingreso.por_mes` al validar: `[{ mes, unidades }]` |
| `nota` | `text null`, `check (≤ 200)` | Opcional |
| `validado_por_id` | `uuid null → perfiles on delete set null` | Índice |
| `validado_por_nombre` | `text not null` | |
| `fin` | `text null` | zod `FINES_VALIDACION = ["quitada", "reemplazada"]` |
| `fin_at` | `timestamptz null` | `check ((fin is null) = (fin_at is null))` |
| `fin_por_id` | `uuid null → perfiles on delete set null` | Índice |
| `fin_por_nombre` | `text null` | |
| `activo`, `created_at` (= «validado el»), `updated_at` | | Convención; trigger `set_updated_at` |

- **Una sola validación abierta por embarque**: índice único parcial `(embarque_id) where fin_at is null`.
- **Casi inmutable** (trigger `compra_embarque_validaciones_inmutable`, `before update or delete` por fila y `before truncate`, también para `service_role`, como `compra_agrupador_eventos`): solo admite **un** `update` que llena `fin`, `fin_at`, `fin_por_*` (y `updated_at`) cuando estaban nulos, y el que pone `validado_por_id` o `fin_por_id` en nulo por borrado de usuario (excepción de la decisión 60).
- **Por qué tabla y no columnas en `compra_embarques`.** (a) Escribir en `compra_embarques` dispararía `set_updated_at` y movería el «Modificado por» del embarque sin que nadie lo modificara, y tomaría el candado de fila que usan los movimientos; (b) la tabla guarda el historial de quién validó y quitó sin parsear eventos; (c) quitar y revalidar no tocan la `revision` del embarque, así que no invalidan formularios abiertos de otros. El costo es una consulta más en la lista (todas las validaciones abiertas, una sola sentencia).

### 3.2 Funciones

| Función | Qué hace | Motivos `{ ok:false, motivo }` |
|---|---|---|
| `embarque_validar(p_embarque_id uuid, p_revision integer, p_huella text, p_unidades integer, p_resumen jsonb, p_nota text, p_actor jsonb) returns jsonb` | Bloquea el embarque `for no key update` (0036). Exige que exista, no esté `cancelado` y `revision = p_revision`. Cierra la abierta si la hay (`fin = 'reemplazada'`), inserta la nueva y un evento `validar` en `compra_agrupador_eventos` (`despues` = `{ validacion_id, revision, huella, unidades, resumen }`, `resumen` «Validado: 12.400 u por ingresar (mar-2027 y abr-2027)», `motivo` = nota). **No** sube la `revision` del embarque. Devuelve `{ ok, validacion_id }` | `no_encontrado`, `no_editable`, `agrupador_cambio` |
| `embarque_quitar_validacion(p_embarque_id uuid, p_validacion_id uuid, p_actor jsonb) returns jsonb` | Bloquea el embarque. La abierta debe ser `p_validacion_id`. La cierra con `fin = 'quitada'` e inserta el evento `quitar_validacion`. Vale también en un embarque cancelado (limpia la marca) | `no_encontrado`, `sin_validacion`, `validacion_cambio` |

`p_actor = { perfil_id, nombre }`, como el resto de funciones de agrupadores. La huella no se puede comprobar en SQL (la calcula TS): el servicio la recalcula con una lectura fresca justo antes del RPC (§4.3); la `revision` bloqueada cubre los cambios del lado del embarque y el hueco restante (una compra editada entre la lectura y el candado) solo produce una validación que ya nace desactualizada, nunca un dato erróneo.

**Catálogos zod** (`src/lib/compras/agrupadores/tipos.ts`): `ACCIONES_AGRUPADOR_EVENTO` suma `validar` y `quitar_validacion` (la columna `accion` no tiene `check`), con su etiqueta en `ETIQUETA_ACCION_AGRUPADOR_EVENTO` («Validado contra Por recibir», «Validación quitada»). `FINES_VALIDACION` nuevo.

## 4. Contratos de API

### 4.1 `GET /api/compras/embarques` (`requireUser`, sin cambio de guard)

Respuesta `{ data: { embarques: EmbarqueApi[], k_prima: Mes | null, sin_embarque: SinEmbarqueApi } }` (antes solo `embarques`; los filtros de query de hoy se conservan y se suma `pendiente=con|sin|todos`, por defecto `todos` en la API: el filtro por defecto lo pone la pantalla).

`EmbarqueApi` suma dos campos obligatorios:

```ts
ingreso: {
  por_ingresar: number;              // §2; solo compras que cuentan
  asignadas: number;                 // unidades asignadas activas de compras que cuentan (para «de 10.000»)
  borrador: number;                  // pendiente de asignaciones de compras en borrador
  por_mes: { mes: Mes; unidades: number; paquetes: string[] }[];   // ordenado por mes; paquetes = códigos con ingreso propio en ese mes
  por_marca: { etiqueta: string; unidades: number }[];             // agrupacion_marca ?? marca ?? "Sin marca"; 5 mayores + «Otras»
  primer_mes: Mes | null;            // menor mes con por ingresar > 0
  estado: "ingreso_pendiente" | "retrasado" | "ingreso_vencido" | "sin_pendientes" | "cancelado";
  en_cd_desde: string | null;        // solo si estado = retrasado
  ocs: string[];                     // numero_oc (o numero si no tiene) de las compras con por ingresar > 0, sin repetir
  huella: string;                    // huella de contenido (§2)
};
validacion: {
  id: string; validado_at: string; por: { perfil_id: string | null; nombre: string };
  revision: number; unidades: number; nota: string | null;
  vigente: boolean; desactualizada_por: "revision" | "contenido" | null;
} | null;                            // la abierta; null = «Sin validar»
```

`SinEmbarqueApi = { por_ingresar: number; compras: number; por_mes: { mes: Mes; unidades: number }[] }`: la parte sin asignar de entregas de compras **confirmadas** con línea activa no completa (misma regla que `leerSinAsignar`, sin borradores). Se extrae a una función pura que usan las dos lecturas.

**Sin N+1.** `listarEmbarques` pasa a `Promise.all([mundoCompleto, nombresDeCatalogo, kPrimaDe, leerValidacionesAbiertas])` (cuatro lecturas fijas, más `cargarResumenes` como hoy) y arma `ingreso` en `embarqueApi` con `ix.pend` ya calculado. Las funciones puras van en `src/lib/compras/agrupadores/tarjetas.ts` (nuevo): `ingresoDeEmbarque`, `estadoTarjeta`, `huellaContenido`, `validacionVigente`, `sinEmbarque`, `ordenTarjetas`. Prueba: el número de lecturas no depende del número de embarques (mock que cuenta llamadas).

### 4.2 `GET /api/compras/embarques/[id]` (`requireUser`)

`EmbarqueDetalleApi` hereda `ingreso` y `validacion` (necesita `kPrimaDe` y la validación abierta: dos lecturas más, fijas) y suma `validaciones: ValidacionHistorialApi[]` (las últimas 10, con `fin`, `fin_at` y `fin_por`). `AsignacionApi` no cambia: el detalle agrupa en el navegador con `paquete_id`, `compra.numero_oc`, `linea.gml`, `linea.marca`/`agrupacion_marca`, `pendiente` y `periodo`.

### 4.3 Ruta nueva `…/embarques/[id]/validacion` (`requirePlanner`)

| Método | Cuerpo (zod, `src/lib/compras/agrupadores/esquemas.ts`) | Respuesta | Errores |
|---|---|---|---|
| `POST` | `validarEmbarqueSchema = z.object({ revision: z.number().int().min(0), huella: z.string().regex(/^[0-9a-f]{32}$/), nota: z.string().trim().max(200).optional() }).strict()` | `200 { data: { embarque: EmbarqueDetalleApi } }` | `400` cuerpo inválido · `401` · `403` comprador · `404 no_encontrado` · `409 agrupador_cambio` (revision) · `409 validacion_cambio` (la huella recalculada ≠ la del cuerpo: «El contenido del embarque cambió desde que lo viste: revisa y vuelve a validar») · `409 no_editable` (cancelado) |
| `DELETE` | sin cuerpo; `?validacion=<uuid>` (zod `uuid`) | `200 { data: { embarque: EmbarqueDetalleApi } }` | `400` · `401` · `403` · `404 no_encontrado` · `409 sin_validacion` · `409 validacion_cambio` (alguien revalidó o quitó antes) |

El servicio (`validarEmbarque`, `quitarValidacion`) lee el embarque con `mundoAlcanzado`, recalcula `ingreso` y la huella, compara con el cuerpo y llama al RPC. Motivos nuevos en `MOTIVOS_FUNCION_AGRUPADOR` (`tipos.ts`) y, con ellos, en `ESTADO_HTTP_ERROR_AGRUPADOR` y `MENSAJE_ERROR_AGRUPADOR` de `tipos-api.ts`: `validacion_cambio: 409`, `sin_validacion: 409` («Este embarque ya no tiene una validación abierta: recarga»).

**Permisos.** `permisos.ts`: `GUARD_POR_ACCION.validar_embarque = "requirePlanner"`; `PermisosAgrupadoresApi.validar`. El comprador ve la marca pero no el botón.

**Pruebas de guardas** (`tests/api.guards.roles.test.ts`, bloque «08b: agrupadores»): la lista «están las veinte escrituras» pasa a **veintidós** (`POST compras/embarques/[id]/validacion`, `DELETE compras/embarques/[id]/validacion`) y la de «solo exigen rol de planner» suma las dos. Más un caso real: comprador `403` sin tocar datos, sin sesión `401`.

## 5. Pantallas (kit: `Badge`, `Chips`, `Modal`, `Alert`, `EmptyState`, `Button`; `es-PE`; 390 px sin scroll horizontal)

### 5.1 Pestaña Embarques: vista de tarjetas (por defecto)

**Recomendación: retirar la tabla de 18 columnas** (`lista-embarques.tsx` y sus celdas), sin interruptor «Tabla». El botón **Excel** se queda y conserva todas las columnas y la línea de tiempo: es el lugar para comparar fechas entre embarques. Mantener dos vistas duplica filtros y pruebas para un uso que el Excel ya cubre.

**Cabecera** (una línea, cifras de la lista filtrada): «**12 embarques con pendiente · 48.000 u por ingresar** · 3 retrasados · 0 con ingreso vencido · 5 validados (1 desactualizado) · Stock cargado hasta nov-2026» (cifras de ejemplo). Botones Excel y Nuevo embarque como hoy.

**Filtros mínimos** (en la URL, `vista-agrupadores.ts`): chips **Con pendiente** (defecto) · **Sin pendiente** · **Cancelados** · **Todos**; selector **Mes de ingreso** (meses con pendiente; filtra por `ingreso.por_mes`, o por `periodo_llegada` si no hay pendiente); **texto** (código, nombre, OC, proveedor, origen). Se conservan el viaje activo y «Mis embarques». `atrasados`, `reprogramados`, `estado`, `tipo` y `origen` dejan de mostrarse; si llegan en una URL vieja se ignoran.

**Orden** (`ordenTarjetas`): con por ingresar > 0 primero, por `primer_mes` y código; después sin pendiente, por `periodo_llegada` y código; cancelados al final.

**Tarjeta** (una columna en 390 px, dos en `md`, tres en `xl`; toda la tarjeta es un enlace a `?embarque=id`):

| Zona | Contenido |
|---|---|
| Encabezado | **261101 · Contenedor Norte** y la **única insignia** (§2): «Ingreso pendiente (Por recibir)» (azul), «Retrasado · en CD desde 12-mar-2026» (ámbar), «Ingreso vencido» (rojo), «Sin pendientes» (gris), «Cancelado» (gris tachado). Siempre texto, nunca solo color |
| Subtítulo (gris) | OCs (hasta 3 y «+N»), proveedores (hasta 2 y «+N»), «Local» o el viaje |
| Cifras grandes | «**Entra al stock: mar-2027**» (`primer_mes`, o `periodo_llegada` si no hay pendiente) y «**Por ingresar: 12.400 u**» con «de 15.000» en gris si es parcial |
| Desglose | Por mes: «mar-2027 · 10.000 u», «abr-2027 · 2.400 u (paquete T2)». Por marca o agrupación: las 3 mayores y «otras 1.100 u». Si hay borradores: «+ 2.000 u en borrador (no cuentan)» |
| Mini línea de tiempo | Cinco puntos Zarpe · Arribo · CD · Inicio op. · Stock: lleno si la fecha ya pasó o es real, hueco si es futura, «—» si no aplica (arribo de un local); el de Stock resaltado (manda el mes). Fecha corta debajo de cada punto (`d/m`). **Sin** etiquetas de vencido |
| Pie | «✓ Validado por Javier el 4/12» · «Validado por Javier el 4/12 · **cambió después**» (ámbar) · «Sin validar» (gris) |

**Tarjeta «Sin embarque»** (recomendada, al final de los que tienen pendiente, solo si `sin_embarque.por_ingresar > 0`): «**Sin embarque · 300 u por ingresar** · 4 compras · nov-2026 300 u» (cifras de ejemplo), insignia «Sin agrupar», enlace a la pestaña «Sin agrupador» (que ya asigna). No se valida: no es un contenedor.

**Vacía**: `EmptyState` «No hay embarques con unidades por ingresar. Cambia el filtro a Todos para ver el resto.»

### 5.2 Detalle del embarque (existente, con dos añadidos)

1. **Bloque «Por ingresar»** arriba de las tablas actuales: las cifras de la tarjeta y, debajo, las unidades agrupadas **por paquete** («Sin paquete» primero) y dentro **por OC**; en cada OC, filas de línea con GML, marca/agrupación, unidades pendientes y mes. Es lectura: sirve para cotejar con «Por recibir». Las tablas de asignaciones de hoy (`TablaAsignaciones`, con selección) siguen debajo para editar.
2. **Barra de validación** (admin y planner): «Sin validar» + **[Validar contra Por recibir]**; o «Validado por X el d/m · nota» + **[Volver a validar]** (si está desactualizada, en ámbar con «cambió después: revisa y vuelve a validar») + **[Quitar validación]**. El comprador ve el texto, sin botones.
   - *Validar* abre un `Modal`: «Confirmas que el embarque 261101 coincide con Por recibir: **12.400 u** por ingresar (mar-2027 10.000 · abr-2027 2.400). Nota (opcional).» **[Validar]** (se desactiva al primer clic). En un embarque sin pendiente: «Confirmas que no trae nada por ingresar».
   - *Quitar*: confirmación simple. Ante `409` se muestra el mensaje de `MENSAJE_ERROR_AGRUPADOR` y se recarga el detalle.
3. **Editar: se reutiliza tal cual**, sin cambios: `ModalEmbarque` (Editar), `DialogoFechas` (Ingreso CD e ingreso al stock con motivo y causa, vista previa), `DialogoIngresoPaquete`, `ModalPaquete`, `DialogoAsignar`, `DialogoQuitar`, `DialogoAPaquete`, `DialogoPasarPendientes`, `DialogoMoverPaquete`, `DialogoCancelarAgrupador`, `LineaTiempoEmbarque` (aquí sí con su «Vencido (hace N días)») y `HistorialAgrupador`, que muestra los eventos `validar` y `quitar_validacion`.

### 5.3 Qué ve cada rol

| Acción | admin | planner | comprador |
|---|:-:|:-:|:-:|
| Ver tarjetas, detalle y estado de validación | ✓ | ✓ | ✓ |
| Editar (todo lo de 5.2.3, con los permisos de hoy) | ✓ | ✓ | ✓ (cancelar no) |
| Validar, volver a validar, quitar validación | ✓ | ✓ | — |

## 6. Reglas de negocio (cada una con su prueba en vitest; las SQL, también en el humo)

- **R-1** `por_ingresar` = Σ `por_mes.unidades`; excluye borradores, históricas y cancelados; `borrador` los cuenta aparte.
- **R-2** Mes de ingreso = `mesDeDestino`: una asignación en un paquete con ingreso propio cae en el mes del paquete, no en el del embarque.
- **R-3** `estadoTarjeta` respeta la precedencia Cancelado > Ingreso vencido > Retrasado > Ingreso pendiente > Sin pendientes; con `k' = null` nunca es «Ingreso vencido»; Retrasado exige Ingreso CD `< hoy` (hoy de Lima).
- **R-4** `huellaContenido` no depende del orden de entrada y cambia si cambia unidades, pendiente, mes, paquete, estado o revisión de la compra, o `periodo_llegada`/estado del embarque; no cambia por nombre, nota o responsable.
- **R-5** Una validación es vigente solo si `revision` y huella coinciden; `desactualizada_por` dice cuál falló (revisión primero).
- **R-6** Como máximo una validación abierta por embarque (índice único); validar de nuevo cierra la anterior como `reemplazada` en la misma transacción.
- **R-7** Validar exige `revision` vigente y embarque no cancelado; nunca sube la `revision` del embarque ni toca `updated_at` de `compra_embarques`.
- **R-8** Quitar exige que la abierta sea la indicada; toda validación y retiro deja su evento en `compra_agrupador_eventos` con actor.
- **R-9** `compra_embarque_validaciones` solo admite el cierre único y el `set null` por borrado de usuario (humo: `update` de `validado_huella`, `delete` y `truncate` fallan también para `service_role`).
- **R-10** Solo admin y planner validan o quitan (`requirePlanner`); el comprador recibe `403` sin tocar datos.
- **R-11** `sinEmbarque` coincide con la suma de `sin_asignar` de `leerSinAsignar` para compras confirmadas.
- **R-12** `listarEmbarques` hace un número fijo de lecturas, independiente de la cantidad de embarques.
- **R-13** `ordenTarjetas`: con pendiente primero por `primer_mes`, luego sin pendiente por `periodo_llegada`, cancelados al final; desempate por código.

## 7. Casos borde

| Caso | Comportamiento |
|---|---|
| Embarque vacío (el planificado sin asignaciones) | «Sin pendientes», «Por ingresar: 0 u», sin desglose; se puede validar («no trae nada»). Aparece en Sin pendiente y Todos |
| Cancelado | «Cancelado», solo en Cancelados y Todos; no se valida (`409 no_editable`); si tenía validación abierta, se muestra tachada y se puede quitar |
| Local sin arribo | Punto de Arribo «—»; Retrasado se calcula con el Ingreso CD igual que uno importado |
| Paquete con ingreso propio en otro mes | Dos filas en `por_mes` («abr-2027 · 2.400 u (paquete T2)»); «Entra al stock» muestra el primer mes; si ese mes es `≤ k'` y otro no, manda «Ingreso vencido» |
| Pendiente parcial (recibido en parte, estimado FIFO) | «Por ingresar: 3.000 u de 10.000»; las cifras de recibido siguen rotuladas «estimado» en el detalle como hoy |
| Contenedor en CD desde mar-26 que entra al stock en mar-27 | «Retrasado · en CD desde 12-mar-2026», «Entra al stock: mar-2027» |
| Solo borradores asignados | «Sin pendientes» con «+ N u en borrador (no cuentan)» |
| Unidades confirmadas sin embarque | Tarjeta «Sin embarque» (§5.1), no validable, enlaza a «Sin agrupador» |
| Alguien edita una compra del embarque después de validar | La huella cambia: «cambió después» en ámbar, sin tocar nada más |
| Dos personas validan a la vez | La segunda reemplaza a la primera (ambas en el historial); si entretanto cambió el embarque, `409` |
| Llega 08e y cambia el cálculo de pendientes | Sin recepciones dirigidas el resultado es idéntico (08e §3.6), así que las huellas no cambian; tras un cierre, sí (correcto: cambió lo que falta) |

## 8. Criterios de aceptación / hito de prueba (para el checklist; lo redacta `documentador`)

1. Al abrir Compras › Viajes y embarques › Embarques veo tarjetas, no la tabla, y sin scroll horizontal en el celular.
2. Cada tarjeta me dice en grande en qué mes entra al stock y cuántas unidades faltan, y el mes coincide con mi «Por recibir».
3. Los contenedores que ya pasaron por el CD y aún no entran al stock dicen «Retrasado» y desde cuándo están en el CD.
4. Lo pendiente de cada tarjeta está partido por mes y por marca o agrupación; los borradores no se suman.
5. La suma de «Por ingresar» de la cabecera más la tarjeta «Sin embarque» da lo confirmado de «Por recibir», menos lo ya recibido.
6. Al tocar una tarjeta veo las unidades por paquete y por OC, con GML, marca y mes, y puedo editar fechas, paquetes y asignaciones como antes.
7. Puedo validar un embarque; la tarjeta dice «Validado por Javier el d/m». Si después cambio una fecha o una compra, dice «cambió después». Puedo quitar la validación. Todo queda en el historial.
8. Un comprador ve las tarjetas y la marca, pero no el botón Validar.
9. Los cancelados no aparecen salvo en Cancelados o Todos; el embarque vacío aparece en Sin pendiente.
10. Excel sigue descargando todas las columnas.

## 9. Fuera de alcance

- Guardar el ESTADO de «Por recibir» (EN ALMACEN, PACK LIST…): si se quiere, será una columna opcional `estado_origen` en la carga de compras, en otra ficha.
- Cerrar o reprogramar llegadas vencidas, alerta al entrar y retiro de la Conciliación: **08e** (la insignia «Ingreso vencido» solo enlazará allí cuando exista).
- Recibir embarques y recepciones vinculadas: 08b-2.
- Validar en bloque, o validar por paquete: no se pidió; si hace falta, se añade sobre la misma tabla.
- Cambiar el cálculo de pendientes (sigue el FIFO de M8 hasta 08e).

## 10. Ajustes que deben recoger otras fichas (sin editarlas ahora)

- **08e**: §5.7 queda sustituida por esta ficha (no construir la tabla de seis columnas); su chip «Por cerrar» en Embarques es la insignia «Ingreso vencido» de aquí, con enlace a «Llegadas por cerrar»; su «Atrasado» es el «Retrasado» de aquí; su migración pasa de «propuesta `0048`» a la siguiente libre; §13 punto 7 queda sin objeto.
- **`docs/PLAN.md` §5**: registrar `0048` para 08f y la `0.22.5 · M7 o` para E3a (lo hace `datos` en T1 y `documentador` al cerrar).

## 11. Plan por tandas (dueño único por archivo)

1. **T1 `datos`**: `0048_validacion_embarques.sql` (tabla, índices, trigger de inmutabilidad, dos funciones, grants, comentarios, registro), `scripts/humo-0048.sql` (R-6 a R-9), aplicar en `vector-two` con el MCP **antes** del código; registro en `docs/PLAN.md` §5.
2. **T2 `backend`**: `tarjetas.ts` (puro) y sus pruebas R-1 a R-5, R-11 a R-13; tipos (`ingreso`, `validacion`, `SinEmbarqueApi`, `ValidacionHistorialApi`, códigos y acciones nuevas); `listarEmbarques`/`detalleDe` con lecturas fijas; `consultas.ts` (`leerValidacionesAbiertas`, `leerValidacionesDe`); esquemas; servicio y ruta `validacion` (POST, DELETE); `permisos.ts`; `tests/api.guards.roles.test.ts`.
3. **T3 `frontend`**: `lista-tarjetas.tsx` y `tarjeta-embarque.tsx` (nuevos), `mini-linea-tiempo.tsx`, filtros nuevos en `filtros-embarques.tsx` y `vista-agrupadores.ts`, cabecera en `panel-embarques.tsx`, bloque «Por ingresar» y barra de validación en `detalle-embarque.tsx`, `dialogo-validar.tsx`; retiro de `lista-embarques.tsx`; prueba a 390 px.
4. **T4 `qa`** · **T5 `seguridad`** (sonnet, solo lectura: guards, RLS sin políticas, `search_path`, grants, inmutabilidad) · **T6 `pruebas`** (haiku, plan integral, VERDE/ÁMBAR/ROJO) · **T7 `documentador`** (checklist, CHANGELOG, decisiones, `APP_VERSION = "0.22.4 · M8 f"`).

## 12. Decisiones (registradas en `docs/DECISIONES.md` como 231 a 236, en el mismo orden; las propuestas de 08e se corren detrás)

- **D-08f-1**: la pestaña Embarques se muestra en tarjetas; la tabla de 18 columnas se retira y el Excel conserva el detalle completo.
- **D-08f-2**: en Embarques, lo que falta ingresar y su mes salen de las compras que cuentan («Por recibir»); los hitos viejos solo califican: Ingreso CD pasado con stock futuro = Retrasado.
- **D-08f-3**: un solo estado por tarjeta, con precedencia Cancelado > Ingreso vencido > Retrasado > Ingreso pendiente > Sin pendientes.
- **D-08f-4**: la validación de un embarque vive en `compra_embarque_validaciones` (no en columnas del embarque), es de admin y planner, se audita y caduca por `revision` o por huella de contenido, sin triggers en otras tablas.
- **D-08f-5**: lo sin embarque se muestra como una tarjeta «Sin embarque» no validable que lleva a «Sin agrupador».
- **D-08f-6**: 08f toma la `0.22.4 · M8 f` (parche, por ser una tabla pequeña sobre una pantalla existente, a pedido del encargo, aunque la regla de 08b-1b daría la siguiente menor); E3a de 07j pasa a la `0.22.5 · M7 o` y 08e conserva la `0.23.0 · M8 e`.

## 13. A confirmar por Javier (ninguna bloquea; se construye con la recomendación)

1. **Retirar la tabla** en vez de dejarla como opción «Tabla». *Recomendación: retirarla*; el Excel cubre la comparación de fechas.
2. **«Retrasado» desde el Ingreso CD** (no desde el arribo ni el zarpe). *Recomendación: así*, porque es la frase de Javier («llegó el contenedor… pero no entró al stock»); si prefiere avisar antes, se agrega el arribo como segundo criterio.
3. **Tarjeta «Sin embarque»** para lo confirmado sin embarque. *Recomendación: sí*, no validable y enlazada a «Sin agrupador», para que la suma cuadre con «Por recibir».

## Cambios respecto a la especificación

- **Alcance del Excel.** La ficha solo pedía que el Excel conservara todas las columnas. Lo construido descarga **todos los embarques del viaje activo**, sin aplicar el chip de pendiente ni el mes de ingreso (sí la búsqueda y «Mis embarques»): el Excel es el lugar para comparar fechas entre embarques, y con el chip por defecto («Con pendiente») dejaría fuera justo los que ya entraron.
- **Separador de miles del historial.** El texto del evento `validar` lo arma la `0048` en SQL con punto («Validado: 12.400 u por ingresar»), como decía §3.2; la pantalla formatea en `es-PE` con coma («12,400»). Queda como pendiente (§14, punto 4), sin cambiar nada todavía.

## 14. Pendientes a confirmar con Javier (después de construir; ninguno bloquea el hito)

1. **«Retrasado» y «en CD desde» usan la fecha estimada** de ingreso al CD (`fecha_llegada_estimada`), no la real: `fecha_llegada_real` existe, pero solo la escribirá 08b-2 y la tarjeta no la consulta. Si el estimado está mal cargado, la insignia también lo está. Propuesta: cuando haya fecha real, preferirla.
2. **Cualquier cambio que suba la revisión del embarque desactualiza la validación**, incluso cambiar el nombre o la nota. La huella de contenido no mira esos campos (R-4), pero la `revision` sí sube con cualquier edición del embarque, y la vigencia exige las dos. Es conservador a propósito (nunca da por vigente algo que cambió); si a Javier le molesta revalidar por un cambio de nombre, se puede comparar solo la huella cuando cambian campos que no afectan lo que falta ingresar.
3. **El comprador lee la nota de la validación.** Ve la marca y su nota en la tarjeta y en el detalle, aunque no puede validar. Si la nota se usa para comentarios internos de planificación, habría que ocultársela.
4. **Miles con punto en el historial y con coma en la pantalla**: el historial de la `0048` escribe «12.400 u» y la pantalla «12,400». Decidir cuál se queda y unificar (el historial ya escrito no se reescribe: los eventos son de solo inserción).
