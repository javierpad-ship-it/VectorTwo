# 08p · Forma de pago de las compras y hoja de pagos comprometidos

> **Estado: E1 y E2 construidas.** E1 (`0.40.0 · Pagos`) el 2026-12-20 y E2 (`0.40.1 · Pagos`) el 2026-12-23. **Falta el hito BK con Javier en sus dos partes** (sección BK de `docs/pruebas/cowork-checklist.md`). Migraciones `0065` (marcador `08P1`) y `0066` (marcador `08P1b`, ajustes tras QA y seguridad) aplicadas en Vector2 el 2026-12-20, y `0067` (marcador `08P2`) el 2026-12-22, siempre antes del código. Decisiones 570 a 584 (ficha) y 585 a 589 (al construir la E2) registradas en `docs/DECISIONES.md`. Lo que se apartó de esta especificación al construir está en **§14** (E1) y **§15** (E2); el resto del documento es la especificación tal como se aprobó.
>
> Especificación del `arquitecto` (opus), 2026-12-18, ajustada el 2026-12-20 con la revisión independiente del `arquitecto-revisor` (opus), la T0 medida y las respuestas de Javier del 2026-12-20 (§13). **Se publica en dos entregas**: E1 · `0.40.0 · Pagos` y E2 · `0.40.1 · Pagos` (§1.1).
>
> - **Pedido de Javier (2026-12-18, textual):** «Al momento de registrar una compra, hay que poner si es que se paga a crédito, contado, si se paga a crédito, en cuántas cuotas, y si es así, cuáles serían las fechas probables de pago.» Y después: «y me haces una hojita donde pongamos el flujo de los pagos comprometidos».
> - **Sus respuestas mandan sobre lo que propone esta ficha.** Las del 2026-12-18 están en §12 y las del 2026-12-20 en §13; las dos ya están incorporadas en el cuerpo. En resumen:
>   1. **Fechas y montos a mano**, parte por parte. Nada se calcula desde un hito y nada se mueve solo.
>   2. **Cinco modalidades:** adelanto, contado, crédito, adelanto + contado y adelanto + crédito, cada tipo en una o varias partes.
>   3. **Obligatoria desde el borrador** en el formulario, «para contarlo en el flujo de caja». El importador importa igual la compra que no la trae y la deja «Sin forma de pago».
>   4. **Los montos son lo que se le gira al proveedor**: en las compras locales, con IGV. Cada compra lleva la casilla «Pagos con IGV». **El cuadre solo avisa y nunca bloquea.** El único bloqueo es `sin_forma_de_pago`, al proponer y al emitir la OC.
>   5. **«Pagado»:** lo marca cualquiera de los cuatro roles en cualquier compra con OC emitida; lo desmarcan solo admin, planner y gerente de compras, con motivo, y la base lo comprueba.
>   6. **La hoja de pagos comprometidos entra en esta ficha** y la ven los cuatro roles, con su Excel.
> - **Numeración (la da el coordinador):**
>   - ficha `08p`;
>   - E1: migración **`0065`**, marcador **`08P1`**, versión **`0.40.0 · Pagos`** (versión menor: tabla nueva, rutas nuevas y una pantalla nueva);
>   - E2: migración **`0067`** (la siguiente libre al cerrar, decisión 48; la `0066` la tomó la E1), marcador **`08P2`**, versión **`0.40.1 · Pagos`**;
>   - sin «M8» en los nombres de versión, porque `tests/ux10.textos.test.ts` lo prohíbe en `src/`;
>   - **decisiones 570 a 584** (la 08o usó de la 560 a la 566) y **585 a 589**, tomadas al construir la E2;
>   - **hito BK** del checklist (E1) y **BK, segunda parte** (E2);
>   - commits `M8:`.
> - **Sin datos reales.** Proveedores «Proveedor Norte» (importación, USD, sin IGV) y «Taller Sur» (local, PEN, con IGV). Compras `C-000201` (en negociación), `C-000202` (OC 4601, confirmada), `C-000203` (confirmada, sin forma de pago, sin número de OC), `C-000204` (en aprobación JPA, sin forma de pago) y `C-000205` (importada en negociación, sin forma de pago). Usuarios: admin A, planner P, gerente de compras G, comprador C1 (creó `C-000201`) y comprador C2. Cifras inventadas.
> - **Vector-One** no registraba forma de pago ni flujo de caja: no aporta modelo.

## 0. Punto de partida

### 0.1 Código (verificado en el árbol de `pagos-08p` sobre `f610dab`)

| Pieza | Estado real |
|---|---|
| Moneda | `compras.moneda text not null default 'PEN'`, catálogo en zod `MONEDAS = ["PEN", "USD"]` (`src/lib/compras/tipos.ts`), sin `check` (criterio I9). **Una sola moneda por compra**; las líneas no tienen moneda propia |
| Costo | `compra_lineas.costo_unitario numeric(12,4)`, **nulo permitido**. Es el costo **sin IGV**. No hay precio de venta en la compra |
| Total de la compra | No se guarda. `servicio.ts` lo calcula al leer: `totales.costo = Σ costo_unitario × unidades` **solo de las líneas con costo** (nulo si ninguna tiene). Usa las `unidades` originales, también con saldo cerrado. El detalle lo rotula «Costo» |
| IGV | `parametros_teoricos.igv_pct` (M15, versionado y de solo inserción), leído con `leerParametrosVigente` (`src/lib/precios-objetivo/consultas.ts`). Hoy no lo usa Compras |
| Quién ve costos de compras | **Los cuatro roles.** `GET /api/compras` y `GET /api/compras/[id]` van con `requireUser` y entregan `costo_unitario` y `totales.costo`. La restricción de la decisión de M5 (2026-10-11) es sobre venta y costo vendido de `/api/ventas`, no sobre compras |
| Proveedor | `proveedores.condiciones_pago text` (≤ 200, libre, 08c), `moneda` y `pais` (texto libre validado contra `PAISES`). No se interpretan |
| Crear compra | `POST /api/compras` (`requireUser`) → `crear_compra(p_compra jsonb, p_actor jsonb)` (`0054`). Nace en borrador, etapa negociación, con **al menos una línea** (`crearCompraSchema`) |
| Editar | Cabecera por `PATCH /api/compras/[id]` (`editar_compra`), líneas por `…/lineas`. Cada una sube `compras.revision` y `updated_by_*`. `puedeEditarCompra`: nadie edita una cancelada; admin, planner y gerente cualquier otra (con motivo si no es borrador); el comprador, **solo sus borradores**. En propuesta y aprobaciones el contenido está **congelado** (`ETAPAS_EN_APROBACION`, R-5 de 08h) |
| Borrador sin líneas | Posible: `quitar_linea` solo rechaza la última línea de una compra **no** borrador. `proponer` responde `sin_lineas` |
| Emitir la OC | `POST /api/compras/[id]/confirmar` (`requirePlanner`), con `?previsualizar=1` para el diálogo → `confirmar_compra`; solo en Aprobación SA (08h) |
| Proponer | `POST /api/compras/[id]/etapa` → `puedeCambiarEtapa` (`etapas.ts`): `sin_lineas` y `llegada_vencida` se comprueban en TS antes del RPC |
| «Con OC emitida» | `etapa = 'oc_emitida'`: estados `confirmada` y `recibida`, y `cancelada` después de la OC (`confirmada_at` no nulo o carga inicial, derivación de la `0054`). Las 66 confirmadas de hoy vienen de la carga inicial |
| Importador | Una fila de `COMPRAS` = una línea; la compra son las filas con el mismo `(PROVEEDOR, REFERENCIA)`. Una llamada a `importar_compra(p_compra, p_actor)` por compra, que devuelve `compra_id` y `creada`. `importar_compra` vuelve a derivar del perfil si el actor es comprador (`0034`). Solo agrega líneas a una compra existente **en negociación** |
| Partir o mover (08m) | **No parte compras**: mueve asignaciones de entregas entre embarques y paquetes y, a lo sumo, cambia el mes de las entregas. La compra, sus líneas y su total no cambian |
| Historial | `compra_eventos` (inmutable por trigger), con `accion` (catálogo en zod, sin `check`), `antes`, `despues`, `motivo` y `resumen` |
| Huellas | La del Flujo (`flujo_huella_base()`) lee de las compras el conteo y el último `created_at` de `compra_eventos`, la suma de `revision` y el último `updated_at`. La de validación de embarques (08f/08o, `tarjetas.ts`) lee la `revision` de las compras firmes, no `updated_at` |
| Tipo de cambio | `parametros_teoricos.tipo_cambio_usd` (decisión 267: **única fuente** del TC en Vector2) |
| Exportar a Excel | Abierto a los cuatro roles en todas las pantallas, salvo el directorio de Proveedores (decisión 510) |
| Kit | `Modal` (`src/components/ui/modal.tsx`), `DataTable` con `encabezadoFijo` y `pie`, `opciones-grandes.tsx`, `barra-filtros`, `IntroPantalla`, `celdaSegura` |
| Flujo de caja | **No existe.** El Flujo mensual es de unidades |

### 0.2 Datos reales (T0, medida por `datos` en `vector-two`, solo lectura, 2026-12-20)

**Compras: 76.** Ninguna cancelada ni recibida.

| Estado · etapa · moneda | Compras | Valor (costo sin IGV) | Líneas |
|---|---|---|---|
| confirmada · OC emitida · PEN (todas de carga inicial) | 66 | S/ 5.89 M | 1 105 |
| borrador · negociación · PEN | 5 | S/ 1.82 M | 647 |
| borrador · negociación · USD | 1 | US$ 4 168 | — |
| borrador · aprobación JPA · PEN | 4 | S/ 104 366 | — |

- Propuesta y Aprobación SA: 0 compras. Ninguna compra fue creada por un comprador (`perfil_id`).
- Líneas: 1 772, todas activas y específicas; 0 sin costo; 0 compras sin líneas; 0 compras intercompany.
- **44 de las 66 confirmadas no tienen número de OC** (en pantalla, «OC —»).
- Las 76 compras tienen referencia y no hay pares (proveedor, referencia) repetidos.
- **Proveedores: 55.** Ninguno tiene `condiciones_pago` ni moneda; 30 no tienen país.
- **24 proveedores de EE. UU. tienen 37 compras, todas en PEN.** A esos proveedores se les paga en dólares (§13.3): ver riesgo 10.
- `crear_compra` e `importar_compra` son `security invoker`, con `search_path = ''`, y solo las ejecuta `service_role`. `compra_lineas.costo_unitario` es `numeric(12,4)` nulo; `compras.moneda` es `text not null default 'PEN'`.
- M15 `parametros_teoricos` v1: `tipo_cambio_usd` 3.5 e `igv_pct` 18.
- Libres: migración `0065` (la última es la `0064`, registrada en `migraciones_aplicadas`), hito BK, decisiones desde la 567 (la última es la 566).
- **Tamaño de la hoja:** unas 230 partes con una compra media de 3, muy por debajo de 2 MB.

**Lo que significa para la 08p:**
- Al publicar la E1, **las 76 compras quedan «Sin forma de pago»**: 66 con OC emitida (solo salen en el aviso de la hoja; no se bloquea nada) y 10 borradores (6 en negociación y 4 en aprobación JPA) que habrá que completar antes de proponer o emitir la OC.
- Con 0 líneas sin costo, el cuadre se podrá comprobar en todas las compras de hoy.
- El volumen no exige paginar la hoja (M10).

**Conclusión:** hace falta una tabla de partes de pago por compra, una casilla «Pagos con IGV» por compra, su captura al crear y al editar, su auditoría, marcar y desmarcar pagado y una pantalla nueva de lectura. Nada de esto toca el Flujo de unidades, los embarques ni la validación de embarques.

## 1. Objetivo

Que cada compra diga, desde que se guarda como borrador, **cómo y cuándo se le paga al proveedor**: una o varias partes, cada una con su tipo (adelanto, contado o crédito), su fecha probable y su monto, escritos a mano y por lo que realmente se gira (con IGV en las compras locales). Con eso, la hoja nueva **«Pagos comprometidos»** muestra mes a mes cuánto hay que pagar, a quién, cuánto ya venció sin marcarse como pagado y cuánto es firme (OC emitida) o todavía sin OC emitida, con el mismo criterio de la 08o.

### 1.1 Alcance por entrega

Cada pieza de la ficha lleva la marca **[E1]** o **[E2]**. Lo que no lleva marca es de la E1. La E2 se construye sobre la E1 ya publicada.

| Pieza | E1 · `0.40.0 · Pagos` | E2 · `0.40.1 · Pagos` |
|---|---|---|
| Base de datos | Migración `0065` (`08P1`): `compra_pagos` (sin `activo`), `compras.pagos_revision`, `compras.pagos_con_igv`, `compra_pagos_foto`, `compra_escribir_pagos` (con `p_admite_pagado`, que en la E1 nadie pasa en verdadero), `guardar_pagos_compra`, `marcar_pago_compra`, `desmarcar_pago_compra` y `crear_compra_con_pagos`; termina con su fila en `migraciones_aplicadas` | Migración `08P2`: `importar_compra_con_pagos` |
| Modalidades | Las cinco, en el editor, las etiquetas y los avisos | — |
| Cuadre | «Valor para pagar» con la casilla «Pagos con IGV», diferencia y porcentaje; **solo avisa** | — |
| Avisos | `pago_en_pasado`, `pagos_no_cuadran`, `costo_incompleto` e `igv_no_disponible` | Avisos de fecha contra la compra y las llegadas: `pago_antes_de_compra`, `adelanto_despues_de_llegada`, `contado_lejos_de_llegada`, `credito_lejos_de_llegada` y `adelanto_despues_de_credito` |
| Contratos de API | `POST /api/compras` con pagos; `GET /api/compras` y `GET /api/compras/[id]` con forma de pago; filtro `forma_pago=sin`; `PATCH` (aviso de moneda); proponer y emitir la OC con `409 sin_forma_de_pago`; vista previa de emitir con la forma de pago; historial; `PUT …/pagos`; `POST …/pagado`; `POST …/desmarcar`; `GET /api/compras/pagos` (sin `?pagados`); el importador responde la lista de compras sin forma de pago | `GET /api/compras/pagos?pagados=1` y `tc_usd`; filtros `forma_pago=no_cuadra\|con_avisos`; `POST /api/compras/importar` con la hoja `PAGOS`; correo a SA |
| Pantallas | Editor de la forma de pago (Nueva compra y `Modal` del detalle, selector «monto / %»); tarjeta del detalle con marcar y desmarcar; diálogo de emitir la OC; aviso al cancelar; chip y filtro «Sin forma de pago» en Registro; resumen del importador con enlaces; hoja básica (KPIs, cuadro por tipo y mes en bloques por moneda, detalle proveedor › compra › parte, aviso de compras sin forma de pago, tarjetas por mes en el celular, Excel con la hoja `PAGOS`) | Hoja `PAGOS` en la plantilla y la vista previa del importador; correo a SA; «Todo en soles»; «Mostrar pagados»; hojas `POR_MES` y `SIN_FORMA_DE_PAGO` del Excel; columna «Forma de pago» y chips «Pagos no cuadran» y «Revisar fechas de pago» en Registro |
| Reglas (§5.4) | R-1 a R-27 | R-28 a R-37 |
| Criterios (§6) | 1 a 16 | 17 a 24 |
| Inventario (§9) | T0 (hecha), T1 a T7 de la E1 | T1 a T7 de la E2 |

## 2. Modelo de datos

### 2.1 La forma de pago es una lista de partes; la modalidad se deriva

Una **parte** es `(tipo, fecha probable, monto)`. Los tres tipos:

| Tipo | Qué es | Cuándo se paga |
|---|---|---|
| `adelanto` | Pago antes de que llegue la mercadería | Antes de la llegada (al pedir o antes del zarpe) |
| `contado` | Pago al recibir o al facturar | En la llegada |
| `credito` | Pago diferido después de recibir o facturar | Después de la llegada |

La **modalidad** no se guarda: se deriva del conjunto de tipos presentes. Así no puede contradecir a las partes. Se admiten las cinco de Javier (§12.1):

| Modalidad (`ModalidadPago`) | Tipos presentes | Partes | Ejemplo de etiqueta |
|---|---|---|---|
| `adelanto` · «Adelanto» | solo `adelanto` | 1 o más | «Adelanto en 2 partes» |
| `contado` · «Contado» | solo `contado` | 1 o más (una por entrega, si se recibe en tandas) | «Contado» |
| `credito` · «Crédito» | solo `credito` | 1 o más («en N cuotas») | «Crédito en 3 cuotas» |
| `adelanto_contado` · «Adelanto + contado» | `adelanto` y `contado` | 1 o más de cada uno | «Adelanto + contado: 1 + 1» |
| `adelanto_credito` · «Adelanto + crédito» | `adelanto` y `credito` | 1 o más de cada uno | «Adelanto + crédito: 1 + 2» |

Cualquier otro conjunto (`contado` + `credito`, o los tres) se rechaza con `400 modalidad_no_admitida`. Ampliarlo es una regla de zod, **sin migración**.

*Por qué una lista y no columnas fijas* (`modalidad`, `n_cuotas`, `fecha_cuota_1..n`): Javier pide montos y fechas a mano y combinaciones con N partes de cada tipo. Una lista cubre todas las modalidades con la misma tabla, y la hoja de pagos la lee tal cual, una fila por parte.

### 2.2 Tabla nueva `compra_pagos`

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `uuid` PK `default gen_random_uuid()` | no | |
| `compra_id` | `uuid` FK `compras(id) on delete restrict` | no | Las compras nunca se borran |
| `tipo` | `text` | no | `adelanto`, `contado` o `credito`. Catálogo en zod, **sin `check`** (criterio I9, como `estado`, `etapa` y `accion`) |
| `fecha` | `date` | no | Fecha **probable** de pago, en día. La escribe la persona; nada la mueve |
| `monto` | `numeric(14,2)` | no | `check (monto > 0)`. En la moneda de la compra (`compras.moneda`). Es **lo que se gira al proveedor**: con IGV si la compra tiene marcada «Pagos con IGV» |
| `nota` | `text` | sí | `check (nota is null or char_length(nota) <= 120)`. Ej.: «contra copia de BL» |
| `pagado_el` | `date` | sí | Fecha real del pago. Nula = sin pagar |
| `pagado_por_id` | `uuid` FK `perfiles(id) on delete set null` | sí | Quién lo marcó |
| `pagado_por_nombre` | `text` | sí | Foto del nombre, leída de `perfiles` en la base (no del cuerpo) |
| `pagado_registrado_at` | `timestamptz` | sí | Cuándo se marcó |
| `created_at`, `updated_at` | `timestamptz not null default now()` | no | Trigger `set_updated_at` |

- `check compra_pagos_pagado_check ((pagado_el is null) = (pagado_registrado_at is null))`.
- **Sin columna `activo`** (excepción a PLAN §3, decisión 570). Quitar una parte **borra la fila** y el historial queda completo en `compra_eventos` (foto de antes y de después). Una columna `activo` sin uso invita a que una consulta la filtre y otra no; aquí no hay nada que «desactivar»: una parte existe o no.
- **Sin moneda por parte.** La moneda es la de la compra. Pagar una parte en otra moneda queda fuera (§7).
- **Sin columna de orden.** Las partes se ordenan al leer por `(fecha, tipo en el orden adelanto · contado · crédito, created_at, id)`. «Crédito 2 de 3» es la posición dentro de su tipo. Por eso las fechas se pueden escribir en cualquier orden.
- **Índices:** `(compra_id)` (detalle, escritura y la FK) y `(pagado_por_id)` (solo porque el advisor marca toda FK sin índice). **Sin índice por `fecha`**: la hoja lee todo lo sin pagar de las compras no canceladas (unas 230 partes en la T0), sin rango (M10).
- RLS activo sin políticas; `revoke all` a `public`, `anon` y `authenticated`; `grant select, insert, update, delete` a `service_role`.

### 2.3 Columnas nuevas en `compras`

| Columna | Tipo | Notas |
|---|---|---|
| `pagos_revision` | `integer not null default 0`, `check (pagos_revision >= 0)` | Concurrencia propia de la forma de pago |
| `pagos_con_igv` | `boolean not null default false` | La casilla **«Pagos con IGV»**. La escriben solo `crear_compra_con_pagos` y `guardar_pagos_compra`, junto con las partes |

*Por qué una revisión aparte y no `compras.revision`*: editar los pagos **no cambia unidades, meses ni costos**. Si subiera `revision`:
- desactualizaría la validación de embarques, porque la huella de 08f/08o lleva la `revision` de las compras firmes;
- haría chocar con `409 compra_cambio` a quien edita líneas en paralelo.

Es el mismo criterio que `editar_oc_compra` (08b-1b) y las fotos (decisión 88). Para no pisar dos ediciones de pagos simultáneas basta con `pagos_revision`. Sí se actualizan `updated_at` (por el trigger) y `updated_by_*`, como en cualquier escritura sobre la compra (M2).

*Por qué la casilla va en `compras` y no en cada parte ni solo en la foto del evento:*
- **Es una propiedad de la compra, no de la parte.** Si fuera por parte, una compra podría tener partes con IGV y partes sin él, y el «Valor para pagar» no tendría un solo sentido.
- **Tiene que poder leerse sin abrir el historial.** La hoja, el Registro y el detalle calculan el cuadre en cada lectura; guardarla solo en `compra_eventos.despues` obligaría a buscar el último evento de cada compra.
- **No se deriva del país del proveedor** (§13.1): 30 de los 55 proveedores no tienen país, y una compra local puede ser de un proveedor sin país.
- **Viaja con las partes:** la escriben las mismas funciones, sube `pagos_revision`, entra en la foto de pagos (`antes` y `despues`) y se bloquea en las mismas etapas. Cambiar solo la casilla es una edición de la forma de pago (`editar_pagos`).
- **`default false` y obligatoria en la API.** El valor por defecto de la base solo vale para las compras sin partes, donde no se usa. Cada vez que se guarda la forma de pago, zod exige `pagos_con_igv` explícito (sin valor por defecto), y el editor la propone según la moneda (§4.1).

### 2.4 Funciones de la `0065` (todas `security invoker`, `search_path = ''`, solo `service_role`, con `revoke`, `grant` y `comment on`)

1. **`compra_pagos_foto(p_compra uuid) returns jsonb`**: devuelve `{ con_igv, partes: [...] }`, con las partes ordenadas y, de cada una, `id`, `tipo`, `fecha`, `monto`, `nota` y `pagado_el`. Es lo que va en `antes` y `despues` de los eventos `definir_pagos` y `editar_pagos`.
2. **`compra_escribir_pagos(p_compra uuid, p_pagos jsonb, p_admite_pagado boolean default false) returns void`** (interna, sin candado propio: la llama una función que ya bloqueó la compra):
   - recibe la lista completa: una parte con `id` se actualiza, sin `id` se inserta y una parte guardada que no viene se borra;
   - una parte guardada con `pagado_el` no nulo **no se cambia ni se borra**: si cambia el tipo, la fecha o el monto, o si falta en la lista, lanza `CP001 pago_pagado`;
   - con `p_admite_pagado = false`, una parte de entrada que trae `pagado_el` lanza `CP002 pagado_no_admitido`. En la E1 nadie pasa `true`; el parámetro existe para que la E2 no cambie la firma (una firma distinta en plpgsql es una sobrecarga, no un reemplazo);
   - valida la forma: arreglo de 1 a 24, `tipo` no vacío, `fecha` válida y `monto > 0` con dos decimales. El catálogo de tipos y de modalidades lo valida zod.
   - Como exige al menos una parte, **una compra con forma de pago no puede volver a quedarse sin ella**.
3. **`guardar_pagos_compra(p_compra uuid, p_pagos_revision integer, p_con_igv boolean, p_pagos jsonb, p_motivo text, p_actor jsonb, p_resumen text default null) returns jsonb`**. Deriva la restricción del actor como `importar_compra` (`0034`): es restringido si `p_actor.restringido` es verdadero **o** su perfil, leído de `perfiles`, es comprador; sin perfil activo, `sin_permiso`. Bajo `for no key update` de la compra comprueba, en este orden:
   - `no_encontrada`;
   - `compra_cancelada`;
   - `solo_borrador_propio`: un actor restringido solo edita su borrador (`perfil_id` = actor), la misma regla que `editar_compra`;
   - `pagos_cambio`: `pagos_revision` distinta;
   - `en_aprobacion`: etapa en propuesta o aprobación y **la compra ya tenía partes**; con cero partes se permite completar (§2.5, R-6);
   - `motivo_requerido`: compra no borrador sin motivo.

   Luego escribe con `compra_escribir_pagos`, pone `pagos_con_igv`, sube `pagos_revision`, actualiza `updated_by_*`, **no toca `revision`** y deja el evento `editar_pagos` (o `definir_pagos` si antes no había partes) con la foto de antes y la de después. Devuelve `{ ok, pagos_revision, accion }`.
4. **`marcar_pago_compra(p_compra uuid, p_pago uuid, p_fecha date, p_esperado jsonb, p_actor jsonb) returns jsonb`**. Vuelve a leer de `perfiles` el actor (`p_actor.perfil_id`) y exige que exista y esté activo (si no, `sin_permiso`); **cualquiera de los cuatro roles puede marcar**. Bloquea la compra y comprueba:
   - `pago_no_encontrado`: la parte no existe o no es de `p_compra`;
   - `sin_oc_emitida`: la compra no está en etapa `oc_emitida` (borradores y desestimadas). Una compra **cancelada después de la OC sí se puede marcar** (§13.2);
   - `pago_cambio`: la `fecha` o el `monto` de la parte no son los de `p_esperado` (`{ fecha, monto }`, lo que la persona vio);
   - `ya_pagado`;
   - `fecha_invalida`: `p_fecha` mayor que la fecha de Lima de hoy, o anterior a `2020-01-01`.

   Escribe `pagado_el`, `pagado_por_id`, `pagado_por_nombre` (de `perfiles`) y `pagado_registrado_at`; sube `pagos_revision`; actualiza `updated_by_*`; deja el evento `marcar_pago` con `antes` y `despues` de esa parte y `linea_id` nulo.
5. **`desmarcar_pago_compra(p_compra uuid, p_pago uuid, p_motivo text, p_esperado jsonb, p_actor jsonb) returns jsonb`**. Igual que la anterior, pero **exige en la base que el rol leído de `perfiles` sea `admin`, `planner` o `gerente_compras`** (si no, `sin_permiso`), aunque la ruta ya lo filtre con `requirePlanner` (I7). Comprueba `pago_no_encontrado`, `pago_cambio`, `no_pagado` y `motivo_requerido` (1 a 300). Vacía las cuatro columnas de pagado, sube `pagos_revision`, actualiza `updated_by_*` y deja `desmarcar_pago` con el motivo. No exige etapa: una parte pagada solo existe en compras con OC emitida.
6. **`crear_compra_con_pagos(p_compra jsonb, p_actor jsonb) returns jsonb`**: llama a `crear_compra(p_compra - 'pagos' - 'pagos_con_igv', p_actor)`. Si responde `ok`, escribe `p_compra->'pagos'` con `compra_escribir_pagos`, pone `pagos_con_igv`, deja `pagos_revision = 1` y el evento `definir_pagos`. Todo pasa en la misma transacción: si los pagos fallan, la excepción deshace también la compra. Si `crear_compra` responde `ok:false`, lo devuelve sin escribir nada.

La migración **termina con el `insert` en `migraciones_aplicadas`** (`on conflict (nombre) do nothing`), como la `0035` y la `0064` (M8).

**[E2] Migración `08P2`:**

7. **`importar_compra_con_pagos(p_compra jsonb, p_actor jsonb) returns jsonb`**: igual sobre `importar_compra`. Si `p_compra` no trae `pagos`, no toca los pagos. Si la compra ya existía, solo escribe cuando no tenía partes. Llama a `compra_escribir_pagos` con `p_admite_pagado = true` **solo** si el rol leído de `perfiles` es `admin`, `planner` o `gerente_compras` y la compra está en `oc_emitida` (I1); si no, una parte con `pagado_el` da `CP002`. La respuesta suma `pagos: "definidos" | "completados" | "sin_cambios" | "distintos" | "no_vienen"`. Con `distintos` no escribe nada: la pantalla avisa (§3.7).

*Por qué envoltorios y no reescribir `crear_compra` e `importar_compra`*: las dos son largas y ya se reemplazaron en la `0049`, la `0054` y la `0034`. Copiarlas otra vez arriesga perder un ajuste. Un envoltorio en plpgsql corre en la misma transacción que la función que llama, así que da la misma atomicidad sin tocar su cuerpo. Las funciones viejas siguen vivas: el código anterior al despliegue las sigue llamando sin pagos. La migración es **inocua** y se aplica antes del código.

*Lo que la base no garantiza y sí TS:* «al menos una parte» al crear desde el formulario (en la base no cabe sin un trigger diferido entre tablas), la modalidad admitida, el cuadre y la regla de proponer y emitir la OC. Es el mismo reparto que `sin_oc_vencido` y `fecha_compra_posterior` (08o): la base garantiza la forma, los permisos de escritura y la auditoría; TS, las reglas de negocio.

### 2.5 Compras sin forma de pago

**No se inventa nada y no hay relleno hacia atrás.** Una compra sin ninguna parte es una compra **«Sin forma de pago»**, venga de donde venga: creada antes de la E1, importada sin forma de pago (§3.7) o creada con el código viejo en la ventana de despliegue. Es un estado derivado (`forma_pago.cuadre = "sin_forma_pago"`), sin columna ni fecha de corte. Al publicar la E1 son las 76 compras de la T0.

| Situación | Qué pasa | Cuándo se exige completarla |
|---|---|---|
| Borrador en negociación | Se edita como hoy. El detalle y Registro la marcan «Sin forma de pago» | **Al proponer** (`409 sin_forma_de_pago`) |
| Borrador en propuesta, aprobación JPA o SA | Su contenido sigue congelado, **salvo completar la forma de pago** (de cero a N partes) | **Al emitir la OC** (`409 sin_forma_de_pago`). Sin esta excepción habría que devolverla a negociación solo para escribir los pagos |
| Con OC emitida (confirmada o recibida) | La completan admin, planner y gerente, con motivo | **Nunca se bloquea nada**: no se puede volver a emitir. La hoja la cuenta en el aviso «Sin forma de pago» con su valor, para que el flujo de caja no parezca completo |
| Cancelada (desestimada o cancelada con OC) | No se edita | No se exige |

Ningún flujo de hoy se rompe: editar cabecera y líneas, importar, recibir, cerrar, reprogramar, mover o partir y validar siguen igual. Solo **proponer** y **emitir la OC** ganan una condición nueva.

### 2.6 Valor para pagar (no se guarda)

- **Costo vigente** = `Σ (unidades − unidades_canceladas) × costo_unitario` de las líneas activas. Usa las unidades vigentes y no las originales: con saldo cerrado, al proveedor se le paga lo recibido.
- **Valor para pagar** = costo vigente × `(1 + igv_pct / 100)` si `pagos_con_igv`, o el costo vigente si no; redondeado a 2 decimales al final. `igv_pct` es el de la versión vigente de M15, leído en cada consulta.
- Es una cifra **distinta del «Costo» que ya muestra el detalle** (unidades originales, sin IGV), y la pantalla lo rotula así (M3).

## 3. Contratos de API

Todas las respuestas van con `{ data }` (`ok()` de `src/lib/api/respuestas.ts`) y los errores con `errorConCodigo` o `errorConDetalle`. Los montos viajan como `number` con dos decimales y las fechas como `aaaa-mm-dd`.

### 3.1 Tipos comunes (`src/lib/compras/tipos.ts` y `tipos-api.ts`)

```ts
export const TIPOS_PAGO = ["adelanto", "contado", "credito"] as const;
export type TipoPago = (typeof TIPOS_PAGO)[number];
export const MODALIDADES_PAGO = ["adelanto", "contado", "credito", "adelanto_contado", "adelanto_credito"] as const;
export const MAX_PARTES_PAGO = 24;
export const TOLERANCIA_CUADRE_PAGOS = 1;      // ±1.00 en la moneda de la compra; solo decide el aviso
export const DIAS_CREDITO_LEJOS = 180;          // [E2]

type PagoApi = {
  id: string; tipo: TipoPago; parte: number; partes_del_tipo: number;   // «Crédito 2 de 3»
  fecha: string; monto: number; nota: string | null;
  pagado: { el: string; por_nombre: string | null; registrado_at: string } | null;
  estado: "pagado" | "vencido" | "por_pagar";    // vencido = sin pagar y fecha < hoy (Lima)
};
type FormaPagoApi = {
  modalidad: ModalidadPago | null;               // null = sin forma de pago
  partes: { adelanto: number; contado: number; credito: number };
  con_igv: boolean;                              // la casilla «Pagos con IGV»
  igv_pct: number | null;                        // el de M15 usado en el cálculo
  total_pagos: number;
  costo_vigente: number | null;                  // Σ (unidades − canceladas) × costo, sin IGV
  valor_para_pagar: number | null;               // costo_vigente × (1 + igv) si con_igv
  valor_completo: boolean;                       // todas las líneas activas tienen costo
  cuadre: "cuadra" | "no_cuadra" | "sin_costo" | "sin_lineas" | "sin_igv" | "sin_forma_pago";
  diferencia: number | null;                     // total_pagos − valor_para_pagar, si se puede comparar
  diferencia_pct: number | null;                 // diferencia / valor_para_pagar × 100, a 1 decimal
  avisos: AvisoPagoApi[];
};
type AvisoPagoApi = { codigo: CodigoAvisoPago; pago_id: string | null; texto: string };
```

`parteSchema` (zod, `esquemas.ts`): `strictObject({ id?: uuid, tipo: enum(TIPOS_PAGO), fecha: fechaSchema, monto: number > 0 y ≤ 100,000,000,000 con dos decimales a lo sumo, nota?: texto ≤ 120 })`. La fecha debe caer entre `2020-01-01` y hoy + 5 años. `partesSchema = array(parteSchema).min(1, "Indica la forma de pago.").max(24)` con `superRefine`: modalidad admitida (`modalidad_no_admitida`) e `id` sin repetir. `formaPagoSchema = strictObject({ pagos_con_igv: boolean, pagos: partesSchema })`, sin valor por defecto para la casilla.

### 3.2 Compras: lo que cambia

| Ruta | Guard | Cambio | Entrega |
|---|---|---|---|
| `POST /api/compras` | `requireUser` | `crearCompraSchema` suma **`pagos_con_igv`** y **`pagos: partesSchema`** (obligatorias). Sin pagos, `400` con «Indica la forma de pago.». Escribe con `crear_compra_con_pagos`. La respuesta suma `forma_pago` y sus avisos | E1 |
| `GET /api/compras` | `requireUser` | Cada compra suma `forma_pago` (sin la lista de partes). Filtro `?forma_pago=sin` | E1 |
| `GET /api/compras` | `requireUser` | Filtro `?forma_pago=no_cuadra\|con_avisos` | E2 |
| `GET /api/compras/[id]` | `requireUser` | Suma `pagos: PagoApi[]`, `pagos_revision`, `forma_pago`, `puede.editar_pagos`, `puede.marcar_pagado` y `puede.desmarcar_pagado` | E1 |
| `PATCH /api/compras/[id]` | `requireUser` | Si cambia la moneda y hay partes, el aviso `moneda_sin_conversion` dice también «Los pagos conservan sus cifras: revísalos» | E1 |
| `POST /api/compras/[id]/etapa` (`proponer`) | `requireUser` | `409 sin_forma_de_pago`, comprobado en `puedeCambiarEtapa` después de `sin_lineas` y antes de `llegada_vencida`. **El cuadre no bloquea** | E1 |
| `POST /api/compras/[id]/confirmar` (emitir OC) | `requirePlanner` | `409 sin_forma_de_pago` antes del RPC, junto a las comprobaciones de hoy. Con `?previsualizar=1`, `VistaPreviaConfirmarApi` suma `forma_pago` y `pagos` para el diálogo. **El cuadre no bloquea** | E1 |
| `POST /api/compras/[id]/cancelar` | `requirePlanner` | Sin cambio de contrato: el diálogo cuenta las partes pagadas con lo que ya trae `GET /api/compras/[id]` (M12) | E1 |
| `GET /api/compras/[id]/historial` | `requireUser` | Lista `definir_pagos`, `editar_pagos`, `marcar_pago` y `desmarcar_pago` con su resumen («Pagos: Crédito 1 de 2 · 15-mar-27 → 30-mar-27», «Pagos con IGV: no → sí») | E1 |

`ACCIONES_EVENTO` suma las cuatro acciones nuevas.

### 3.3 `PUT /api/compras/[id]/pagos` (nueva): guardar la forma de pago

- **Guard:** `requireUser`. Se registra en `ESCRITURAS_ABIERTAS_A_COMPRADOR` (`tests/api.guards.analizador.ts`, citando la decisión 575). El permiso fino es `puedeEditarPagos`, y la base lo repite.
- **Cuerpo:** `strictObject({ pagos_revision: int ≥ 0, pagos_con_igv: boolean, pagos: partesSchema, motivo?: texto ≤ 300 })`.
- **Respuesta `200`:** `{ data: { compra_id, pagos_revision, pagos: PagoApi[], forma_pago: FormaPagoApi } }`. Si no cuadra, `forma_pago.avisos` trae `pagos_no_cuadran`: **se guarda igual**.

| Código | HTTP | Cuándo |
|---|---|---|
| `datos_invalidos` / `modalidad_no_admitida` | 400 | zod |
| `sin_permiso` / `solo_borrador_propio` | 403 | `puedeEditarPagos` falso, o la base lo repite bajo candado |
| `no_encontrada` | 404 | |
| `pagos_cambio` | 409 | Otra persona guardó o marcó antes (ofrece recargar) |
| `compra_cancelada` | 409 | |
| `en_aprobacion` | 409 | En propuesta o aprobación, con partes ya guardadas |
| `motivo_requerido` | 409 | Compra con OC emitida sin motivo |
| `pago_pagado` | 409 | Se cambió o quitó una parte pagada (detalle: `pago_id`) |

### 3.4 `POST /api/compras/[id]/pagos/[pagoId]/pagado` (nueva): marcar pagado

- **Guard:** `requireUser`. Se registra en `ESCRITURAS_ABIERTAS_A_COMPRADOR` citando la decisión 576. El permiso fino es `puedeMarcarPagado` (los cuatro roles, compra en `oc_emitida`), y la base lo repite.
- **Cuerpo:** `strictObject({ fecha: aaaa-mm-dd, esperado: strictObject({ fecha: aaaa-mm-dd, monto: number }) })`. **No pide `pagos_revision`** (I3): `esperado` es la fecha y el monto de esa parte tal como los vio la persona, así que marcar una parte no choca con que otra persona haya marcado otra parte de la misma compra.
- **Respuesta `200`:** `{ data: { compra_id, pagos_revision, pago: PagoApi, forma_pago: FormaPagoApi, puede_desmarcar: boolean } }`.

| Código | HTTP | Cuándo |
|---|---|---|
| `datos_invalidos` / `fecha_invalida` | 400 | zod, o fecha futura o anterior a 2020 |
| `sin_permiso` | 403 | Perfil inexistente o inactivo (guard o base) |
| `pago_no_encontrado` | 404 | También si la parte no es de esa compra |
| `sin_oc_emitida` | 409 | Compra en borrador o desestimada |
| `pago_cambio` | 409 | La fecha o el monto de la parte cambiaron desde que se vio (ofrece recargar) |
| `ya_pagado` | 409 | |

### 3.5 `POST /api/compras/[id]/pagos/[pagoId]/desmarcar` (nueva): desmarcar pagado

- **Guard:** `requirePlanner` (admin, planner y gerente de compras). No entra en las listas del comprador. La base vuelve a comprobar el rol (§2.4.5).
- **Cuerpo:** `strictObject({ motivo: texto 1 a 300, esperado: strictObject({ fecha, monto }) })`.
- **Respuesta `200`:** `{ data: { compra_id, pagos_revision, pago: PagoApi, forma_pago: FormaPagoApi } }`.
- **Errores:** `400` zod; `403` del guard o `sin_permiso` de la base; `404 pago_no_encontrado`; `409 pago_cambio` o `no_pagado`.

*Por qué dos rutas y no una con `pagado: true | false`*: cada ruta tiene un solo guard fijo, y el analizador de guardas (`api.guards.analizador.ts`) lo comprueba por ruta y método. Con una sola ruta, el control de quién desmarca quedaría solo dentro del handler.

### 3.6 `GET /api/compras/pagos` (nueva): la hoja

- **Guard:** `requireUser`, registrada en `LECTURAS_ABIERTAS_A_COMPRADOR` (decisión 578).
- **Lee:** compras no canceladas con sus partes sin pagar, líneas activas (costo, unidades y canceladas), proveedor e `igv_pct` vigente; y la lista de compras sin forma de pago. Todos los filtros se aplican en el navegador, como en Necesidades de compra. **Sin `?desde`** (M10): la T0 mide unas 230 partes.
- **Respuesta:**

```ts
{ data: {
  hoy: string;                                    // fecha de Lima
  pagos: PagoHojaApi[];
  sin_forma_pago: { compra_id: string; numero: string; numero_oc: string | null; etapa: EtapaCompra; firme: boolean;
                    proveedor: string; moneda: Moneda; valor_para_pagar: number | null; mia: boolean }[];
  tc_usd?: { valor: number; version: number } | null;   // [E2] parametros_teoricos vigente
} }
type PagoHojaApi = PagoApi & {
  compra: { id: string; numero: string; numero_oc: string | null; etapa: EtapaCompra; firme: boolean; cancelada: boolean;
            moneda: Moneda; proveedor: { id: string; nombre: string; es_intercompany: boolean };
            registrada_por: string | null;        // compras.usuario_nombre (M11)
            mia: boolean; cuadre: FormaPagoApi["cuadre"];
            puede_marcar: boolean; puede_desmarcar: boolean };   // I3
  mes: string;                                    // aaaa-mm de `fecha` (o de `pagado.el` si está pagada)
  avisos: CodigoAvisoPago[];
};
```

- `firme` = estado `confirmada` o `recibida` (`ESTADOS_QUE_CUENTAN`). Sin OC emitida = `ESTADOS_SIN_OC_EMITIDA`, el criterio de la 08o. `mia` es la regla de «Mis compras» del Registro (`compraEsMia`, por GM): un filtro, no un permiso (decisión 28). Para su valor, `sin_forma_pago` pone el «Valor para pagar» con la casilla que tenga la compra (falsa si nunca tuvo partes), así que en las compras locales sin forma de pago **es el costo sin IGV** y la pantalla lo dice.
- **[E2]** `?pagados=1` suma las partes pagadas de los últimos 12 meses, también las de compras canceladas, y `tc_usd`.
- **Errores:** los del guard y `500` de lectura.

### 3.7 `POST /api/compras/importar`: lo que cambia

**E1: el importador importa como siempre.**
- La compra nueva queda «Sin forma de pago» (§12.4). Lo mismo en la carga inicial.
- El cuerpo y la escritura no cambian (sigue `importar_compra`).
- **Reporte:** suma `sin_forma_de_pago: { compra_id, numero, proveedor, referencia, etapa }[]` con las compras **creadas o con líneas nuevas en esta importación** que quedaron sin partes.

**[E2] Hoja `PAGOS`:**
- **Cuerpo:** `importarComprasSchema` suma `pagos: array(filaPagoImportacionSchema).max(20_000).default([])`. Cada fila lleva `proveedor`, `referencia`, `tipo`, `fecha`, `monto`, `nota` y `pagado_el`.
- **Lectura:**
  - `TIPO` acepta `ADELANTO`/`ANTICIPO`, `CONTADO` y `CREDITO`/`CRÉDITO`/`CUOTA`;
  - `FECHA` y `PAGADO_EL` se leen con `leerFecha`; `MONTO`, con el lector numérico de `COSTO_UNITARIO`;
  - la clave es `(PROVEEDOR, REFERENCIA)` normalizada como la de las compras;
  - la hoja trae también `CON_IGV` (`SI`/`NO`) por compra, en la primera fila de cada compra; vacía, se propone por la moneda como en el editor (§4.1).
- **Compra nueva** (normal o carga inicial):
  - sin filas en `PAGOS` → se importa sin forma de pago y entra en `sin_forma_de_pago` (igual que en la E1);
  - con alguna fila inválida o una modalidad fuera de las cinco → **la compra se importa sin pagos** y cada fila mala da su aviso (`pago_invalido` con la fila y el motivo, o `modalidad_no_admitida`) (I5). No se escribe una forma de pago a medias;
  - si no cuadra → se importa con el aviso `pagos_no_cuadran`. **Nunca se omite por el cuadre**, tampoco en la carga inicial.
- **Compra que ya existe:**
  - sin partes guardadas → se completan (`pagos_completados`) con el motivo «Importado de <archivo>» si tiene OC. Si no hay líneas nuevas, se escribe con `completar_pagos_compra` sin llamar a `importar_compra` (antes decía `guardar_pagos_compra`; ver §15.1). El comprador solo completa sus borradores (la regla de siempre);
  - iguales a las guardadas → nada;
  - distintas → aviso `pagos_distintos` («edítalos en el detalle»), sin escribir. Mismo criterio que una línea `cambiada`.
- **`PAGADO_EL`** (I1): solo vale si quien importa es admin, planner o gerente y la compra está en `oc_emitida`; sirve para cargar de una vez las partes ya pagadas de las compras con OC de hoy. Si lo trae un comprador, o una compra sin OC emitida, la fila da el aviso `pagado_no_admitido` y la compra se importa sin pagos (I5).
- **Filas de `PAGOS` sin su compra** (ni en `COMPRAS` ni en la base): `pago_sin_compra`, en la lista de filas omitidas.
- **Reporte:** cada compra suma `forma_pago: { modalidad, partes, total, cuadre }`.
- **Escritura:** con `importar_compra_con_pagos`. Ruta y guard, los mismos.

## 4. Pantallas

### 4.1 Editor de la forma de pago (Nueva compra y modal del detalle, los cuatro roles)

En Nueva compra es una tarjeta **«Forma de pago»** después de «Líneas» y antes de guardar (el valor sale de las líneas). En el detalle, el mismo componente dentro del `Modal` del kit (M6).

| Elemento | Comportamiento |
|---|---|
| Recordatorio | Si el proveedor tiene `condiciones_pago`: «Condiciones del proveedor: …» en gris, como ayuda |
| Casilla «Pagos con IGV» | Arriba de las partes, con la ayuda «Marca si lo que le pagas al proveedor incluye el IGV (compras locales).». **Propuesta:** marcada si la moneda es PEN y desmarcada si es USD; la persona la ve y la puede cambiar. En una compra que ya tiene partes, muestra lo guardado. Si la moneda es PEN, la casilla está marcada y el proveedor tiene un país distinto de Perú, aviso en línea, sin bloquear: «El proveedor es de <país>: revisa si lleva IGV.» |
| Modalidad | Cinco opciones grandes (`opciones-grandes.tsx`): Adelanto · Contado · Crédito · Adelanto + contado · Adelanto + crédito. Elegirla crea las filas vacías de sus tipos. Cambiarla con filas llenas pide confirmar |
| «¿En cuántas cuotas?» | Con crédito, un contador de 1 a 24 que agrega o quita filas de crédito vacías. Con adelanto, otro igual («¿En cuántas partes el adelanto?»). Con contado: botón «+ Agregar parte» |
| Cada fila | Tipo (fijo, o lista entre los dos tipos de la modalidad combinada), **Fecha probable** (fecha), **Monto** con un selector **«monto / %»** (M5) y Nota (plegada). Botón «Quitar». Con «%», la persona escribe el porcentaje y la fila muestra el monto calculado sobre el «Valor para pagar», redondeado a 2 decimales; **lo que se guarda es siempre el monto**. Sin valor calculable, «%» está deshabilitado con «Falta el costo de N líneas» |
| Pie de la tarjeta, fijo | «Valor para pagar: S/ 9,440.00 · Pagos: S/ 9,440.00 · Diferencia: 0.00 (0.0 %)», en verde si cuadra (±1.00) y en ámbar si no, **sin bloquear**. Debajo, en gris: «Costo vigente S/ 8,000.00 + IGV 18 %» (o «sin IGV») (M3). Sin costo completo: «Valor sin calcular: N líneas sin costo». Botón «Completar con el saldo», que pone la diferencia en la fila con el foco |
| Validaciones (bloquean el guardado) | Sin partes: «Indica la forma de pago.». Monto vacío, 0 o negativo: «El monto debe ser mayor que 0.». Fecha vacía o fuera de rango. Combinada sin uno de sus dos tipos: «Adelanto + crédito necesita al menos un adelanto y un crédito.» (o «Adelanto + contado…»). El foco va al error (decisión de UX 10) |
| Avisos (no bloquean) | `pagos_no_cuadran` con la diferencia y el porcentaje, `costo_incompleto`, `pago_en_pasado` y, **[E2]**, los de fecha contra las llegadas (§5.3), bajo cada fila |
| Celular (390 px) | Cada fila es una tarjeta apilada (tipo como `Badge`, fecha y monto a todo el ancho, objetivos de 44 px). El pie con la diferencia queda fijo abajo, encima del botón Guardar. Sin scroll horizontal |

### 4.2 Detalle de la compra (los cuatro roles ven; editan y marcan según `puede`)

- **Tarjeta «Forma de pago»**, debajo de los datos de cabecera:
  - modalidad en una línea («Crédito en 3 cuotas», «Adelanto + contado: 1 + 1») y «Pagos con IGV: sí/no»;
  - tabla con Parte · Tipo · Fecha probable · Monto · Estado (`Por pagar`, `Vencido` en ámbar, `Pagado el 12-ene-27` en verde, con quién lo marcó en la ayuda);
  - la línea del cuadre («Valor para pagar … · Pagos … · Diferencia … (… %)», con el rótulo que la distingue del «Costo» de la cabecera) y los avisos.

  En el celular, la tabla pasa a tarjetas.
- **Sin forma de pago:** `Alert` de aviso con «Esta compra no tiene forma de pago. Complétala para que cuente en Pagos comprometidos.» y el botón «Completar forma de pago», si `puede.editar_pagos`. Si no está en negociación, explica cuándo frena: «Sin ella no se puede proponer» o «no se puede emitir la OC».
- **[Editar forma de pago]** (`puede.editar_pagos`): abre el `Modal` con el editor de §4.1. Las partes pagadas aparecen bloqueadas con «Pagada: para cambiarla, que admin, planner o gerente la desmarquen». Con OC emitida pide el motivo. En propuesta y aprobación no aparece, salvo para completar una compra sin partes.
- **[Marcar pagado]** por parte sin pagar (`puede.marcar_pagado`: los cuatro roles, compra con OC emitida, también cancelada después de la OC): diálogo con la fecha real (por defecto hoy, no futura).
- **[Desmarcar]** por parte pagada (`puede.desmarcar_pagado`: admin, planner y gerente): diálogo que pide el motivo. El comprador no lo ve.
- Un `409 pago_cambio` o `pagos_cambio` muestra «Alguien cambió la forma de pago mientras la mirabas» y recarga la tarjeta.
- **Historial:** los cuatro eventos nuevos, con antes y después.
- **Diálogo «Emitir OC»** (`dialogo-confirmar-compra.tsx`): resume la forma de pago (modalidad, partes, cuadre con su aviso si no cuadra) y no deja confirmar sin partes (muestra el `409 sin_forma_de_pago` en el diálogo, con «Completar forma de pago»). Un cuadre que no da es un aviso en ámbar, **no frena**.
- **Diálogo «Cancelar compra»** (`dialogo-cancelar.tsx`, M12): si hay partes pagadas, avisa «Tiene N pagos marcados como pagados: quedan en el historial.». No bloquea.
- **[E2] Correo a SA** (`correo-sa.ts`): suma la tabla de forma de pago, porque SA aprueba también el compromiso de pago; sin partes, dice «Sin forma de pago» (M14).

### 4.3 Registro de compras

- **E1:**
  - chip **«Sin forma de pago»** en tono de aviso, en la fila de la tabla y en la tarjeta del celular;
  - en «Más filtros», el filtro **Forma de pago**: todas · sin forma de pago, en la URL `forma_pago=sin`;
  - una compra sin número de OC sigue mostrándose como hoy, y en las pantallas nuevas de esta ficha como «OC —» (M4).
- **[E2]:**
  - columna **«Forma de pago»** (modalidad corta: «Crédito 3», «Adel. + créd. 1+2», «Adel. + cont.», «Contado»), también en las tarjetas del celular;
  - chips «Pagos no cuadran» y «Revisar fechas de pago»;
  - el filtro suma no cuadra · con avisos.

### 4.4 Importar compras

- **E1:** la plantilla, la lectura y la vista previa no cambian. Después de aplicar, el resumen suma un bloque **«N compras quedaron sin forma de pago»** con una fila por compra (número, proveedor, referencia, etapa) y el enlace «Completar» a `/compras/registro?compra=<id>`, donde el detalle ofrece «Completar forma de pago». Si son cero, no aparece.
- **[E2]:**
  - **Plantilla:** hoja nueva **`PAGOS`** con `PROVEEDOR`, `REFERENCIA`, `CON_IGV`, `TIPO`, `FECHA`, `MONTO`, `NOTA` y `PAGADO_EL`; filas de ejemplo «Proveedor Norte · PO-2211 · NO · ADELANTO · 2026-11-15 · 5700» y otra de crédito; `FECHA` con formato de fecha y `MONTO` numérico; `INSTRUCCIONES` suma una sección «Forma de pago» con las cinco modalidades, una fila por columna y quién puede usar `PAGADO_EL`.
  - **Lectura:** además de la hoja de compras elegida, la hoja `PAGOS` (sin distinguir mayúsculas), si existe. Sin esa hoja, las compras nuevas se importan sin forma de pago, como en la E1, y la vista previa lo dice antes de aplicar.
  - **Vista previa:** cada compra muestra su forma de pago, o «se importará sin forma de pago» con los avisos de sus filas de `PAGOS`; las filas de `PAGOS` con aviso u omitidas van en la tabla de filas omitidas, marcadas «Hoja PAGOS». Corregir pagos en pantalla queda fuera (§7).

### 4.5 Hoja nueva «Pagos comprometidos» (`/compras/pagos`)

**Menú:** Compras › «Pagos comprometidos», después de «Registro de compras», `ancho: "amplio"`, para los cuatro roles (`roles: TODOS` de la sección). Abre con `IntroPantalla` y la explicación plegable: qué cuenta, qué es firme, qué es vencido, que los montos son lo que se gira (con IGV en las compras locales).

**Filtros** (`barra-filtros`, todos en la URL):
- búsqueda (proveedor, compra u OC);
- **Moneda** (todas · PEN · USD); **[E2]** «Todo en soles (referencial)»;
- **Tipo** (chips múltiples: Adelanto, Contado, Crédito);
- **«Incluir compras sin OC emitida»** (interruptor, encendido por defecto, como el del Flujo y la 08o);
- «Mis compras»;
- «Incluir intercompany» (encendido);
- **Ventana** (6, 12 o 18 meses desde el mes actual; por defecto 12);
- **[E2]** «Mostrar pagados» (apagado).

«Quitar filtros» conserva la búsqueda.

**Moneda.** Nunca se suman montos de monedas distintas sin decirlo:
- un bloque por moneda, en orden fijo (PEN, luego USD y luego las demás alfabéticamente; nunca por monto), cada uno con sus KPIs y su cuadro;
- **[E2]** «Todo en soles (referencial)» convierte el USD con el `tipo_cambio_usd` vigente de M15 y lo rotula «al TC teórico S/ 3.50 por US$ (versión N), referencial». Si no hay TC, la opción no aparece.

**KPIs** (por moneda):
- **Vencido sin marcar como pagado**: fecha anterior a hoy y sin marca; en ámbar;
- **Este mes**: lo que falta pagar del mes actual, de hoy en adelante;
- **Próximos 3 meses**;
- **Total comprometido**: todo lo sin pagar.

Cada uno dice «de ellas N sin OC emitida», con la redacción de la decisión 561.

**Cuadro «Por mes»** (PC):

| | Vencido | dic-26 | ene-27 | … | Más adelante | Total |
|---|---|---|---|---|---|---|
| Adelanto | | | | | | |
| Contado | | | | | | |
| Crédito | | | | | | |
| **Total** | | | | | | |

Debajo va el **detalle por proveedor**, con las mismas columnas. Cada proveedor se despliega en sus compras (`C-000202 · OC 4601`, `C-000203 · OC —`, o `C-000201 · sin OC emitida · en negociación`), con «Registrada por» (M11), y cada compra en sus partes: tipo, parte, fecha, monto, avisos, enlace a la compra y [Marcar pagado] si `puede_marcar`.

- **Marcar desde la hoja** (I3): usa la ruta de §3.4 con `esperado` de esa parte. La parte queda en la fila como «Pagado el …» hasta recargar, con [Desmarcar] si `puede_desmarcar`, y deja de sumar en KPIs y cuadro al instante. Un `409 pago_cambio` recarga la compra.
- **Celdas:** el total; lo sin OC emitida va en el **tono claro del color del mes** (`--mes-N-claro` de la 08o) y entre paréntesis dentro de la celda: «12,000 (4,000 sin OC emitida)».
- **Columna «Vencido»:** en ámbar.
- **Encabezado y primera columna fijos** (`DataTable` con `encabezadoFijo` y `pie`).
- **[E2] Pagados** (I4): con «Mostrar pagados», una sola columna **«Pagado (últimos 12 meses)»** a la izquierda de «Vencido», en gris, y en el detalle cada parte pagada con su fecha y quién la marcó. No entran en los KPIs ni en «Total comprometido». *Por qué una sola columna:* la ventana empieza en el mes actual, así que los meses de pagos pasados no tienen columna; repartirlos en columnas propias mezclaría el pasado con lo comprometido. Las de compras canceladas llevan «Compra cancelada».

**Aviso «Sin forma de pago»** (sobre el cuadro):

> «N compras no tienen forma de pago y no están en este cuadro: X con OC emitida (S/ … y US$ …, costo sin IGV) y Y sin OC emitida.» [Ver en Registro]

El enlace abre Registro con `forma_pago=sin`. Si son cero, no aparece. Al publicar la E1 dirá 76.

**Celular (390 px):**
- los KPIs se apilan;
- en lugar del cuadro, **una tarjeta por mes** (primero «Vencido»), con el total, el desglose por tipo y los proveedores ordenados por monto (hasta 5, con «+N»);
- tocar un proveedor abre su detalle en una hoja inferior, con [Marcar pagado];
- sin scroll horizontal.

**Excel** (botón en la cabecera, los cuatro roles, generado en el navegador con SheetJS y `celdaSegura`):
- **E1:** hoja `PAGOS`, una fila por parte: proveedor, compra, OC («—» si no tiene), etapa, firme o sin OC emitida, tipo, parte, fecha probable, mes, monto, moneda, pagos con IGV, estado, registrada por, avisos. Respeta los filtros y lo dice en la primera fila;
- **[E2]** hoja `POR_MES` (el cuadro por proveedor × mes de cada moneda), hoja `SIN_FORMA_DE_PAGO` y la columna «Pagado el» en `PAGOS` con «Mostrar pagados».

**Lo que ve cada rol:** los cuatro ven todo y pueden marcar pagado en las compras con OC emitida. Solo admin, planner y gerente ven [Desmarcar]. El comprador abre en «Mis compras» si tiene GM asignados.

## 5. Reglas de negocio

### 5.1 Permisos (puros, en `src/lib/compras/permisos.ts`)

- **`puedeEditarPagos(rol, compra, perfilId, tienePartes)`**:
  - cancelada: nadie;
  - en propuesta o aprobación: solo si **no tiene partes**, y entonces quien podría editarla en negociación (gestores o el comprador que la creó);
  - en lo demás: `puedeEditarCompra` (gestores cualquiera, con motivo si no es borrador; el comprador, solo su borrador). El comprador no cambia la forma de pago de una compra con OC emitida (§12.5).
- **`puedeMarcarPagado(rol, compra)`**: cualquier rol activo y `etapa = 'oc_emitida'` (confirmada, recibida o cancelada después de la OC) (decisión 576).
- **`puedeDesmarcarPagado(rol)`**: `esPlanner(rol)` (admin, planner y gerente de compras).
- La base repite los tres: `guardar_pagos_compra` y `marcar_pago_compra` derivan el actor de `perfiles`, y `desmarcar_pago_compra` exige el rol de gestión (I7).
- **Ver** montos y fechas: los cuatro roles, igual que los costos de las compras (decisión 578).

### 5.2 Valor, cuadre y modalidad (puros, en `src/lib/compras/pagos.ts`)

- **Valor para pagar:** §2.6.
- **Cuadre**, en este orden:
  - sin partes: `sin_forma_pago`;
  - sin líneas activas: `sin_lineas`;
  - con alguna línea sin costo: `sin_costo` (no se compara);
  - con la casilla marcada y sin `igv_pct` vigente: `sin_igv` (no se compara; hoy no pasa, M15 tiene la v1 y es de solo inserción);
  - si \|Σ montos − valor para pagar\| ≤ 1.00: `cuadra`;
  - si no: `no_cuadra`, con `diferencia` y `diferencia_pct`.
- **El cuadre nunca bloquea** (§13.1): ni al crear, ni al guardar pagos (con o sin OC), ni al proponer, ni al emitir la OC, ni al importar, tampoco en la carga inicial. Siempre es un aviso con la diferencia y el porcentaje.
- **El único bloqueo nuevo es `sin_forma_de_pago`**, al proponer y al emitir la OC.
- **Modalidad:** derivada del conjunto de tipos (§2.1); `null` sin partes.

### 5.3 Avisos (calculados al leer, nunca guardados)

| Código | Cuándo | Texto | Entrega |
|---|---|---|---|
| `pago_en_pasado` | Sin pagar y `fecha < hoy` | Con OC emitida: «La fecha probable ya pasó: márcala como pagada o cámbiala.» Sin OC emitida: «La compra aún no tiene OC emitida y su pago del … ya pasó: cambia la fecha o avanza la compra.» | E1 |
| `pagos_no_cuadran` | `cuadre = no_cuadra` | «Los pagos suman X y el valor para pagar es Y (con IGV 18 % / sin IGV): diferencia Z (P %).» | E1 |
| `costo_incompleto` | `cuadre = sin_costo` | «N líneas sin costo: no se puede comprobar que los pagos cuadren.» | E1 |
| `igv_no_disponible` | `cuadre = sin_igv` | «No hay IGV vigente en Parámetros teóricos: no se puede comprobar que los pagos cuadren.» | E1 |
| `pago_antes_de_compra` | `fecha < fecha_compra` | «Es anterior a la fecha de la compra.» | E2 |
| `adelanto_despues_de_llegada` | Adelanto con `fecha >` último día de `L1` | «Un adelanto se paga antes de que llegue la mercadería (llega en L1).» | E2 |
| `contado_lejos_de_llegada` | Contado fuera de [1.º del mes anterior a `L1`, último día del mes siguiente a `Ln`] | «El contado se paga al recibir: la mercadería llega entre L1 y Ln.» | E2 |
| `credito_lejos_de_llegada` | Crédito con `fecha >` último día de `Ln` + 180 días | «Queda a más de 180 días de la última llegada.» | E2 |
| `adelanto_despues_de_credito` | Algún adelanto posterior a algún contado o crédito (M13) | «Hay un adelanto después de un pago de contado o de crédito.» | E2 |

Los de fecha de la E2 se calculan cada vez contra los meses de entrega **vigentes** de la compra. Por eso, si un embarque se mueve (fechas, reprogramar, Mover o partir), **las fechas de pago no cambian, pero el aviso aparece solo**. Llegada = meses de `compra_linea_entregas` activas de las líneas activas: primer mes `L1`, último `Ln`. Sin entregas no hay avisos de llegada.

*Descartado:* avisar de un crédito **antes** de la llegada (en importación el crédito suele contarse desde el BL o el zarpe, así que saldría casi siempre y dejaría de leerse), y comparar con las fechas del embarque (exige leer asignaciones por compra y daría avisos distintos según la parte asignada). *Unificado:* el `sin_oc_pago_vencido` de la versión anterior es ahora el texto de `pago_en_pasado` para compras sin OC emitida: era la misma condición con otra frase.

### 5.4 Reglas con su prueba vitest

**Archivos:**
- `tests/compras.pagos.reglas.test.ts` (puras): R-1 a R-12 y R-26;
- `tests/compras.pagos.handlers.test.ts` (rutas con Supabase simulado): R-13 a R-18;
- `tests/compras.pagos.importar.test.ts`: R-19 (E1) y R-30 a R-33 (E2);
- `tests/pagos.hoja.test.ts` (agregación): R-20 a R-24 (E1) y R-34 y R-35 (E2);
- `tests/pagos.hoja.pantalla.test.ts` y `tests/compras.pagos.pantalla.test.ts`: R-25 y R-27 (E1) y R-36 (E2);
- `tests/api.guards.*`: las cuatro rutas nuevas de la E1 en sus listas (`PUT …/pagos` y `POST …/pagado` en escrituras abiertas al comprador; `GET /api/compras/pagos` en lecturas; `POST …/desmarcar` fuera de las dos);
- humo SQL de `datos` (§9): la parte de base de R-7, R-8 y R-13.

**Datos comunes:** hoy `2026-12-18`; IGV vigente 18 %.
- `C-000201`: Proveedor Norte, USD, negociación, creada por C1; dos líneas de 500 u a US$ 12.00, costo vigente 12,000.00; sin IGV; entregas en mar-2027.
- `C-000202`: Taller Sur, PEN, OC 4601, confirmada, costo vigente S/ 8,000.00; con IGV, valor para pagar S/ 9,440.00; entregas en ene-2027.
- `C-000203`: confirmada, sin número de OC, sin partes.
- `C-000204`: aprobación JPA, sin partes.
- `C-000205`: importada por C1 en negociación, sin partes.

| | Regla | Prueba | Entrega |
|---|---|---|---|
| R-1 | **Modalidad derivada** | `{adelanto}` → `adelanto`; `{credito×3}` → `credito` con `partes.credito = 3`; `{adelanto, contado}` → `adelanto_contado`; `{adelanto, credito, credito}` → `adelanto_credito`; `{contado, credito}` → `modalidad_no_admitida`; `[]` → `null` | E1 |
| R-2 | **Al menos una parte al crear** | `crearCompraSchema` sin `pagos` o con `[]` falla con «Indica la forma de pago.»; sin `pagos_con_igv` falla; con 25 partes falla | E1 |
| R-3 | **Monto > 0 con dos decimales** | 0, −5 y 10.005 fallan; 0.01 pasa | E1 |
| R-4 | **Orden estable** | `[crédito 30-abr, adelanto 15-ene, crédito 31-mar]` se lee `[adelanto 15-ene (1/1), crédito 31-mar (1/2), crédito 30-abr (2/2)]`; dos partes con la misma fecha se ordenan por tipo y después por `created_at` | E1 |
| R-5 | **Valor para pagar y cuadre (solo aviso)** | `C-000201` con 3,600 + 8,400 → `cuadra`; con 3,600 + 8,399.50 → `cuadra` (dif. −0.50); con 3,600 + 8,000 → `no_cuadra`, dif. −400, −3.3 %, aviso `pagos_no_cuadran`. `C-000202` con 9,440 → `cuadra`; con 8,000 → `no_cuadra` (dif. −1,440, −15.3 %); al desmarcar la casilla, 8,000 → `cuadra`. Con una línea sin costo → `sin_costo` y `costo_incompleto`; sin líneas activas → `sin_lineas`; con saldo cerrado de 200 u el costo vigente de `C-000201` baja a 9,600; sin IGV vigente y casilla marcada → `sin_igv` | E1 |
| R-6 | **Permisos de edición** | C1 edita los pagos de `C-000201`; C2 no (`solo_borrador_propio`, también en la base con `restringido` ausente). En `C-000204` (aprobación, sin partes) P puede completar; con partes ya guardadas, `en_aprobacion`. Una cancelada: nadie. En `C-000202`, P con motivo sí y C1 no | E1 |
| R-7 | **Marcar pagado** | C1 marca el crédito de `C-000202` (compra que no creó) con fecha de hoy: ok, `pagado_por_nombre` sale de `perfiles`. Con fecha futura, `fecha_invalida`; en `C-000201` (borrador), `sin_oc_emitida`; en una desestimada, `sin_oc_emitida`; en una cancelada después de la OC, ok; con `esperado.monto` distinto del guardado, `pago_cambio`; dos veces, `ya_pagado`. Un perfil inactivo, `sin_permiso` en la base | E1 |
| R-8 | **Desmarcar** | C1 recibe `403` del guard; `desmarcar_pago_compra` llamada con el perfil de C1 aunque el cuerpo diga `admin` → `sin_permiso`; P sin motivo → `400`; P con motivo → ok y evento `desmarcar_pago` con el motivo; una parte sin pagar → `no_pagado` | E1 |
| R-9 | **Parte pagada inmutable** | Guardar `C-000202` cambiando el monto de una parte pagada, o sin ella, da `pago_pagado`; cambiar las otras partes, sí. Una parte de entrada con `pagado_el` da `pagado_no_admitido` | E1 |
| R-10 | **Proponer exige forma de pago y nada más** | Proponer `C-000205` sin partes → `409 sin_forma_de_pago`; con partes que no cuadran → **pasa** (con el aviso); `sin_lineas` sigue teniendo precedencia | E1 |
| R-11 | **Emitir la OC exige forma de pago y nada más** | `C-000204` en Aprobación SA sin partes → `409 sin_forma_de_pago` sin llamar al RPC; completada sin cuadrar → ok; la vista previa trae `forma_pago` | E1 |
| R-12 | **Avisos de la E1** | Un adelanto de `C-000201` del 01-dic-2026 sin pagar → `pago_en_pasado` con el texto de sin OC emitida; un crédito de `C-000202` del 10-dic-2026 → `pago_en_pasado` con el texto de OC emitida; marcado pagado, sin aviso | E1 |
| R-13 | **Crear atómico** | `POST /api/compras` llama a `crear_compra_con_pagos` con `pagos` y `pagos_con_igv` dentro de `p_compra`; si la RPC lanza `CP001`, responde el error y no queda compra (simulado); el humo de `datos` lo comprueba en la base con `rollback` | E1 |
| R-14 | **Editar o marcar no sube `revision`** | `PUT …/pagos` y marcar en `C-000202` suben `pagos_revision` y `updated_by_*` y dejan `revision` igual. La huella de validación del embarque de `C-000202` (08f/08o) **no cambia**. La huella del Flujo **sí cambia** (por `updated_at` y el evento nuevo): solo obliga a recalcular la caché, sin cambiar ninguna cifra (M2) | E1 |
| R-15 | **Concurrencia** | Dos `PUT` con el mismo `pagos_revision`: el segundo, `409 pagos_cambio`. Un `PUT` con el `pagos_revision` de antes de que alguien marcara una parte: `pagos_cambio`. Dos personas marcan dos partes distintas de la misma compra: las dos pasan | E1 |
| R-16 | **Motivo con OC** | `PUT` en `C-000202` sin motivo → `motivo_requerido`; con motivo → ok y evento `editar_pagos` con `antes`, `despues` y `motivo` | E1 |
| R-17 | **Sin forma de pago no rompe nada** | En `C-000203`: editar una línea, recibir, cerrar llegadas, reprogramar, cancelar y Mover o partir responden igual que en `0.39.2`. `GET` la marca `sin_forma_pago` | E1 |
| R-18 | **Moneda** | Cambiar la moneda de `C-000201` con partes devuelve `moneda_sin_conversion` con la frase de pagos, y las partes conservan sus cifras | E1 |
| R-19 | **Importador de la E1** | Un archivo con una compra nueva la crea sin partes y el reporte la lista en `sin_forma_de_pago`; una carga inicial hace lo mismo con la confirmada; una compra existente con partes que recibe líneas nuevas no aparece en la lista | E1 |
| R-20 | **Firme y sin OC emitida separados** | En la hoja, el crédito de `C-000202` es firme y las partes de `C-000201` son sin OC emitida. Con el interruptor apagado, `C-000201` desaparece de KPIs y cuadro | E1 |
| R-21 | **Vencido** | Una parte sin pagar del 01-dic-2026 va a «Vencido» y no a dic-26; una del 20-dic-2026 va a dic-26 y suma en «Este mes»; una pagada no suma en ninguno | E1 |
| R-22 | **Monedas** | USD y PEN van en bloques distintos y no se suman; el filtro de moneda deja uno solo | E1 |
| R-23 | **Sin forma de pago** | `C-000203` no aparece en el cuadro y sí en `sin_forma_pago`, con su valor (costo sin IGV), `numero_oc` nulo y `firme = true` | E1 |
| R-24 | **Canceladas y permisos en la hoja** | Una compra cancelada no aparece en la hoja básica. `puede_marcar` es verdadero para C1 en `C-000202` y falso en `C-000201`; `puede_desmarcar` es falso para C1 y verdadero para P | E1 |
| R-25 | **Pantalla** | `textoCelda` → «12,000 (4,000 sin OC emitida)»; `tarjetasMes` en el celular ordena «Vencido» primero; `C-000203` se rotula «OC —»; el Excel lleva la hoja `PAGOS` con «Registrada por» y `celdaSegura` neutraliza un proveedor que empieza con `=` | E1 |
| R-26 | **Casilla «Pagos con IGV»** | Cambiar solo la casilla de `C-000202` es `editar_pagos`, sube `pagos_revision` y la foto de antes y después difiere solo en `con_igv`. El editor la propone marcada en PEN y desmarcada en USD; con PEN, marcada y proveedor con país distinto de Perú, sale el aviso en línea | E1 |
| R-27 | **Cancelar con pagos marcados** | El diálogo de cancelar de una compra con 2 partes pagadas dice «Tiene 2 pagos marcados como pagados»; cancelar no se bloquea y las partes quedan | E1 |
| R-28 | **Avisos de fecha contra las llegadas** | Para `C-000201` (llegada mar-2027): adelanto 15-abr-2027 → `adelanto_despues_de_llegada`; contado 10-may-2027 → `contado_lejos_de_llegada`; crédito 30-nov-2027 → `credito_lejos_de_llegada`; crédito 30-abr-2027 → ninguno; adelanto posterior a un contado → `adelanto_despues_de_credito`; fecha anterior a la de la compra → `pago_antes_de_compra` | E2 |
| R-29 | **El embarque se mueve y el aviso sigue** | Mover las entregas de `C-000201` de mar-2027 a jun-2027 no cambia ninguna fecha de pago. Un contado del 20-mar-2027 pasa a tener `contado_lejos_de_llegada` | E2 |
| R-30 | **Hoja `PAGOS`, compra nueva** | Sin filas → sin forma de pago, en `sin_forma_de_pago`; `TIPO = CUOTA` → crédito; una `FECHA` inválida → la compra se importa sin pagos y la fila da `pago_invalido`; una modalidad `{contado, credito}` → sin pagos y `modalidad_no_admitida`; carga inicial que no cuadra → se importa con el aviso | E2 |
| R-31 | **Hoja `PAGOS`, compra existente** | `C-000203` sin líneas nuevas y con `PAGOS` → `pagos_completados`, motivo «Importado de <archivo>»; con partes iguales → nada; distintas → `pagos_distintos` sin escribir | E2 |
| R-32 | **Filas huérfanas** | Una fila de `PAGOS` sin su compra → `pago_sin_compra` | E2 |
| R-33 | **`PAGADO_EL`** | P importa `C-000203` con una parte con `PAGADO_EL` → queda pagada, con P como quien la marcó; C1 con el mismo archivo → la compra no se toca y la fila da `pagado_no_admitido`; en una compra en negociación, también `pagado_no_admitido` | E2 |
| R-34 | **Todo en soles** | Con TC 3.5 da `12,000 × 3.5 + 9,440`; sin TC, la opción no está | E2 |
| R-35 | **Mostrar pagados** | Una parte pagada el 05-dic-2026 va a «Pagado (últimos 12 meses)» y no a los KPIs; una de una compra cancelada sale con «Compra cancelada»; una pagada hace 13 meses no viene | E2 |
| R-36 | **Excel completo** | Lleva `PAGOS`, `POR_MES` y `SIN_FORMA_DE_PAGO`, con los filtros en la primera fila | E2 |
| R-37 | **Correo a SA** | Con partes, lleva la tabla de forma de pago; sin partes, dice «Sin forma de pago» | E2 |

## 6. Criterios de aceptación / hito BK (los redacta `documentador` en el checklist)

**E1 · `0.40.0 · Pagos` (sección BK):**

1. **Nueva compra (PC):** como C1, creo una compra de Proveedor Norte en USD con dos líneas con costo. «Pagos con IGV» viene desmarcada. Sin forma de pago, Guardar me lleva a «Indica la forma de pago.». Elijo «Adelanto + crédito», adelanto con el selector en «%» y 30 (veo el monto calculado), dos cuotas de crédito con fechas escritas a mano y «Completar con el saldo» en la última. El pie dice «Diferencia: 0.00». Guardo.
2. **Compra local con IGV:** creo una compra de Taller Sur en soles. La casilla viene marcada y el pie muestra el valor para pagar con IGV y, debajo, el costo vigente más el IGV. Escribo pagos que no cuadran: el pie se pone en ámbar con la diferencia y el porcentaje, y **guardo igual**.
3. **Nueva compra (celular, 390 px):** repito con «Adelanto + contado». Las filas son tarjetas y la diferencia queda visible abajo, sin scroll horizontal.
4. **Fechas desordenadas:** escribo las cuotas en desorden y el detalle las muestra ordenadas, como «Crédito 1 de 3», «2 de 3» y «3 de 3».
5. **Proponer:** una compra sin forma de pago en negociación no se deja proponer y dice por qué; la completo y ya se propone. Una con pagos que no cuadran **sí** se propone, con el aviso a la vista.
6. **En aprobación:** en una compra sin forma de pago en aprobación JPA aparece «Completar forma de pago»; en una que ya tiene partes no aparece «Editar».
7. **Emitir la OC:** el diálogo muestra la forma de pago; sin ella, no deja emitir. Con pagos que no cuadran, avisa y deja emitir.
8. **Con OC emitida:** como planner, cambio la fecha de una cuota de una compra confirmada. Me pide el motivo y el historial muestra antes y después. La validación del embarque de esa compra **sigue vigente**.
9. **Marcar pagado:** como comprador, en una compra con OC que no es mía, marco una parte pagada con la fecha de ayer. Ya no la puedo editar y no veo [Desmarcar]. En un borrador no veo [Marcar pagado].
10. **Desmarcar:** como planner, desmarco esa parte con un motivo; el historial lo muestra.
11. **Cancelar:** al cancelar una compra con OC con una parte pagada, el diálogo avisa «Tiene 1 pago marcado como pagado» y deja cancelar.
12. **Registro:** el chip «Sin forma de pago» sale en las compras sin partes y el filtro viaja en la URL.
13. **Importar:** importo un archivo de siempre con una compra nueva. Se importa y el resumen dice «1 compra quedó sin forma de pago» con el enlace «Completar», que abre su detalle.
14. **Pagos comprometidos (PC):** el menú muestra la hoja a los cuatro roles. Veo un bloque por moneda, con KPIs, «Vencido» en ámbar, el cuadro por tipo y mes y el detalle por proveedor › compra › parte, con «OC —» en las compras sin número de OC y «Registrada por». Lo sin OC emitida va en tono claro con «(N sin OC emitida)»; al apagar el interruptor, desaparece. Marco una parte desde la hoja y deja de sumar. El aviso dice cuántas compras no tienen forma de pago y su valor, y el enlace abre Registro filtrado.
15. **Pagos comprometidos (celular) y Excel:** una tarjeta por mes, primero «Vencido»; tocar un proveedor abre su detalle. El Excel trae la hoja `PAGOS` con los filtros aplicados.
16. Pasan `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`. `seguridad`, sin críticos ni altos; `pruebas`, en VERDE. El pie del menú dice `0.40.0 · Pagos`.

**E2 · `0.40.1 · Pagos` (sección BK, segunda parte):**

17. **Avisos de fecha:** pongo un adelanto después del mes de llegada y veo el aviso sin que se bloquee el guardado. Muevo el embarque de la compra a un mes posterior: la fecha de pago no cambia y aparece «Revisar fechas de pago» en Registro.
18. **Plantilla:** descargo la plantilla y trae la hoja `PAGOS` con `CON_IGV` y la guía de las cinco modalidades.
19. **Importar con `PAGOS`:** una compra con sus filas de `PAGOS` queda con su forma de pago; una con una fila mala se importa sin pagos y la fila dice por qué; al reimportar una compra sin forma de pago con su hoja `PAGOS`, se completa.
20. **`PAGADO_EL`:** como planner, cargo las partes ya pagadas de una compra con OC y quedan pagadas; como comprador, el mismo archivo da el aviso y no las marca.
21. **Todo en soles:** dice el TC y que es referencial.
22. **Mostrar pagados:** aparece la columna «Pagado (últimos 12 meses)» y las partes pagadas en el detalle, sin tocar los KPIs.
23. **Excel y correo:** el Excel trae sus tres hojas; el correo a SA lleva la forma de pago, o «Sin forma de pago».
24. Pasan lint, tipos, vitest y build; `seguridad` sin críticos ni altos; `pruebas` en VERDE. El pie dice `0.40.1 · Pagos`.

## 7. Fuera de alcance

- **Corregir la moneda o el costo de las 37 compras de proveedores de EE. UU. que hoy están en PEN.** Es una tarea de datos aparte, que decide Javier (§13.3). La 08p no toca ningún dato.
- **Pagos reales y conciliación:** monto pagado distinto del comprometido, pagos parciales de una parte, comprobantes, facturas, retenciones o detracciones. «Pagado» es una marca con fecha, todo o nada (decisión 576).
- **Otra moneda por parte** y diferencia de cambio. El TC de la hoja es el teórico de M15 y solo sirve de referencia.
- **Calcular fechas** desde hitos (zarpe + 60 días) o mover fechas con el embarque. Javier lo descartó; solo hay avisos.
- **Derivar el IGV del país del proveedor.** La casilla es por compra (§13.1); el país solo da un aviso en el editor.
- **Corregir pagos en la vista previa del importador** (un corrector al estilo de la 08n): se corrige el archivo.
- **Marcar pagado en lote** desde la hoja.
- **Ingresos** (venta) y saldo de caja: la hoja es solo de egresos comprometidos a proveedores.
- **Notas de crédito** o montos negativos.
- Un aviso de pagos vencidos en Inicio › Pendientes: se decide después del hito, con el uso real.
- **Partir una compra en dos:** no existe; 08m no parte compras.

## 8. Riesgos y casos borde

### 8.1 Casos borde

| Caso | Comportamiento |
|---|---|
| Pago con fecha en el pasado | Se acepta con el aviso `pago_en_pasado`. En la hoja va a «Vencido» hasta que alguien lo marque pagado o cambie la fecha. **[E2]** En la carga por archivo, `PAGADO_EL` lo registra pagado (solo gestores, solo con OC emitida) |
| Fechas desordenadas | Se aceptan en cualquier orden y se leen ordenadas (R-4). **[E2]** Un adelanto posterior a un contado o crédito da aviso, no error |
| Monto 0 o negativo | `400` en zod y `check (monto > 0)` en la base |
| Dos partes iguales (mismo tipo, fecha y monto) | Se aceptan: pueden ser dos facturas. Marcar una no confunde a la otra: la ruta va por `pagoId` y `esperado` |
| Pagos que no cuadran | Se guarda, se propone, se emite y se importa igual, siempre con el aviso, la diferencia y el porcentaje |
| Compra anulada (desestimada o cancelada con OC) | Sus partes quedan como historial y no se editan. En una cancelada después de la OC se puede seguir marcando y desmarcando (un pago hecho antes de cancelar). La hoja básica no la muestra; **[E2]** sus pagadas salen con «Mostrar pagados». Cancelar no se bloquea por tener partes pagadas; el diálogo avisa |
| Recibida con saldo cerrado | El valor para pagar baja (unidades − canceladas) y, si las partes exceden, sale `pagos_no_cuadran`. No bloquea |
| Borrador sin líneas (se quitaron todas) | Conserva sus partes; `cuadre = sin_lineas`. Sigue en la hoja, sin OC emitida. Proponer ya respondía `sin_lineas` |
| Líneas sin costo | `sin_costo`: no se compara y sale `costo_incompleto`. Exigir costo para emitir la OC queda fuera (§12.5). Hoy hay 0 líneas sin costo |
| Editar unidades o costo después de fijar los pagos | Se permite (también con OC y motivo). Si deja de cuadrar, sale el aviso |
| Cambiar la moneda de la compra | Las partes conservan las cifras y sale el aviso `moneda_sin_conversion` (R-18). La casilla del IGV no cambia sola: el editor la muestra al volver a abrirlo |
| Compra local de un proveedor sin país | La casilla se propone por la moneda; la persona decide |
| Compra con OC sin número de OC (44 hoy) | Se rotula «OC —» en la hoja y el Excel; se puede marcar igual (lo que cuenta es la etapa) |
| Mover o partir (08m), reprogramar, cambiar fechas del embarque | No tocan los pagos; **[E2]** los avisos se recalculan (R-29) |
| Compra intercompany | Igual que las demás (§12.5). La hoja permite excluirlas. Hoy hay 0 |
| Ventana de despliegue (migración aplicada, código viejo) | El código viejo crea compras sin partes, que quedan «Sin forma de pago». Inocuo |

### 8.2 Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| 1 | Los 10 borradores de hoy (6 en negociación y 4 en aprobación JPA) se frenan al proponer o al emitir | El aviso y el botón «Completar» en el detalle. La excepción de aprobación evita devolverlas a negociación |
| 2 | El flujo de caja parece completo sin estarlo: al publicar, las 66 compras con OC no tienen forma de pago | Aviso fijo en la hoja con cantidad y valor. **[E2]** la hoja `PAGOS` del importador, con `PAGADO_EL`, permite cargarlas de una vez; y la hoja `SIN_FORMA_DE_PAGO` del Excel |
| 3 | «Vencido» se infla porque nadie marca los pagos | El rótulo dice «sin marcar como pagado», no «deuda». Marcar lo pueden los cuatro roles. Si después del hito no se usa, se puede dejar la hoja solo con lo futuro |
| 4 | Sumar USD y PEN por error | Bloques separados; **[E2]** la conversión solo con la opción explícita y rotulada como referencial |
| 5 | La casilla del IGV queda mal (por ejemplo, propuesta marcada en una compra en PEN de un proveedor del exterior) y el cuadre avisa de más | Se propone por la moneda y siempre está a la vista; el aviso por país en el editor; el cuadre no bloquea, así que el costo de un error es un aviso, no una compra frenada |
| 6 | Un cambio futuro de firma de `crear_compra` o `importar_compra` rompe los envoltorios | Llaman por nombre con `(jsonb, jsonb)`. El humo de `datos` verifica que existan y que el envoltorio deshaga la compra si los pagos fallan |
| 7 | Un comprador desmarca o edita lo que no debe por una vía lateral | Guard por ruta (`requirePlanner` en desmarcar), permisos puros y **la base repite cada control leyendo el rol de `perfiles`** (§5.1). Lo revisa `seguridad` |
| 8 | Exposición de montos al comprador | Hoy ya ve costos y totales de todas las compras; la hoja no agrega datos que no vea (decisión 578) |
| 9 | Carrera entre proponer o emitir y una edición de pagos | Solo bloquea `sin_forma_de_pago`, y una compra con partes **no puede volver a cero** (`compra_escribir_pagos` exige al menos una). Lo que se comprueba en TS no puede cambiar de verdadero a falso por una edición en paralelo |
| 10 | **Las 37 compras de proveedores de EE. UU. que hoy están en PEN se ven en soles** en la hoja, en los KPIs y en el bloque PEN, aunque se les paga en dólares | **Hasta que Javier decida corregirlas, esas compras se ven en soles en la hoja.** La corrección (moneda o costo) es una tarea de datos aparte, fuera de la 08p. Mientras tanto, al completar su forma de pago, el editor propone «Pagos con IGV» marcada (son PEN) y avisa por el país del proveedor |
| 11 | La huella del Flujo cambia con cada edición o marca de pagos (por `updated_at` y el evento) | Solo obliga a recalcular la caché del Flujo; ninguna cifra cambia (R-14). Con el volumen de la T0, el costo es despreciable |

## 9. Inventario por agente

**T0 · `datos`** (opus, solo lectura en `vector-two`): **hecha** el 2026-12-20; sus cifras están en §0.2.

### 9.1 E1 · `0.40.0 · Pagos`

**T1 · `datos`:** `supabase/migrations/0065_forma_de_pago.sql` (marcador `08P1`, idempotente, sin `DROP`). Lleva:
- `compra_pagos` con sus dos índices, trigger, RLS y privilegios, sin `activo`;
- `compras.pagos_revision` y `compras.pagos_con_igv`, con restricciones en línea en `add column if not exists`, sin `do $$`;
- las seis funciones de §2.4, con `revoke`, `grant` y `comment on`;
- al final, el `insert` en `migraciones_aplicadas` (M8).

Además:
- humo: que existan las funciones; que `crear_compra_con_pagos` deshaga la compra si los pagos fallan; que `desmarcar_pago_compra` rechace un perfil comprador aunque el actor diga otra cosa; que `marcar_pago_compra` rechace un perfil inactivo y un `esperado` distinto (todo en una transacción con `rollback`);
- tipos regenerados en `database.types.ts`;
- se aplica con el MCP a `vector-two` antes del código.

**T2 · `backend`** (opus):
- `tipos.ts`: `TIPOS_PAGO`, `MODALIDADES_PAGO` (cinco), límites y las acciones de evento;
- `tipos-api.ts`: `PagoApi`, `FormaPagoApi`, `PagoHojaApi`, los códigos de error y de aviso y sus mensajes;
- `esquemas.ts`: `parteSchema`, `partesSchema`, `formaPagoSchema`, `guardarPagosSchema`, `marcarPagoSchema`, `desmarcarPagoSchema` y `crearCompraSchema`;
- `src/lib/compras/pagos.ts` (puro): modalidad, costo vigente, valor para pagar, cuadre, avisos de la E1, orden y resumen de evento;
- `permisos.ts`: `puedeEditarPagos`, `puedeMarcarPagado`, `puedeDesmarcarPagado` y `puede`;
- `etapas.ts` y la ruta de confirmar: `sin_forma_de_pago` al proponer y al emitir; la vista previa de emitir con la forma de pago;
- `servicio.ts`: lectura de partes e IGV en detalle, lista y filtro `forma_pago=sin`; crear con pagos; guardar, marcar y desmarcar;
- `importar.ts`: la lista `sin_forma_de_pago` del reporte;
- `src/lib/pagos/servicio.ts`: la lectura de la hoja con `puede_marcar` y `puede_desmarcar`;
- rutas nuevas:
  - `src/app/api/compras/[id]/pagos/route.ts` (PUT);
  - `src/app/api/compras/[id]/pagos/[pagoId]/pagado/route.ts` (POST);
  - `src/app/api/compras/[id]/pagos/[pagoId]/desmarcar/route.ts` (POST);
  - `src/app/api/compras/pagos/route.ts` (GET);
- listas de `tests/api.guards.analizador.ts`;
- pruebas: R-1 a R-19 y R-26 (la parte de pantalla de R-26, con `frontend`).

**T3 · `frontend`** (opus, en paralelo sobre los tipos de T2):
- `editor-pagos.tsx` (nuevo; compartido por Nueva compra y el `Modal` del detalle, con la casilla del IGV y el selector «monto / %») y `vista-pagos.ts` (puro);
- `nueva-compra.tsx`, `detalle-compra.tsx` (tarjeta, marcar, desmarcar), `dialogo-confirmar-compra.tsx` y `dialogo-cancelar.tsx` (aviso de pagos marcados, M12);
- `lista-compras.tsx` y `barra-filtros-compras.tsx` (chip y filtro «Sin forma de pago»);
- `importar-compras.tsx` (bloque de compras sin forma de pago con enlaces);
- `src/app/(app)/compras/pagos/` (página, `loading.tsx`, filtros, KPIs, cuadro, detalle con marcar, tarjetas del celular);
- `src/lib/pagos/vista.ts` (agregación pura) y `src/lib/pagos/excel.ts` (hoja `PAGOS`);
- entrada en `src/lib/nav.ts`;
- pruebas R-20 a R-25 y R-27, y la parte de pantalla de R-26; 390 px sin scroll horizontal.

**T4 · `qa`.**

**T5 · `seguridad`** (sonnet). Revisa:
- que el comprador no pueda desmarcar por ninguna vía (ruta o función), ni editar pagos ajenos o de compras con OC;
- que marcar y desmarcar lean el rol y el nombre de `perfiles` y no del cuerpo;
- `celdaSegura` en el Excel;
- que los envoltorios no amplíen privilegios.

**T6 · `pruebas`** (haiku).

**T7 · `documentador`:**
- checklist BK y CHANGELOG;
- decisiones 570 a 584 en `docs/DECISIONES.md`;
- `docs/PLAN.md` (tabla de §4 con `compra_pagos` y las dos columnas, registro de migraciones con la `0065`);
- nota de una línea en 08g, 08h y 08n;
- `APP_VERSION = "0.40.0 · Pagos"`.

### 9.2 E2 · `0.40.1 · Pagos`

**T1 · `datos`:** migración siguiente libre (marcador `08P2`) con `importar_compra_con_pagos`, su humo (incluido `PAGADO_EL` rechazado para un perfil comprador) y su fila en `migraciones_aplicadas`; se aplica antes del código.

**T2 · `backend`:** `filaPagoImportacionSchema` e `importarComprasSchema`; `importar.ts` y `correcciones-importar.ts` (hoja `PAGOS`, clasificación, avisos por fila, `PAGADO_EL`); avisos de fecha contra las llegadas en `pagos.ts`; filtros `no_cuadra` y `con_avisos`; `?pagados=1` y `tc_usd` en la hoja; `correo-sa.ts`; pruebas R-28 a R-33 y R-37.

**T3 · `frontend`:** `plantilla-compras.ts`, `guia-importar.ts`, `use-importar-compras.ts` e `importar-compras.tsx` (lectura de `PAGOS` y vista previa); columna y chips de Registro; «Todo en soles» y «Mostrar pagados» en la hoja; hojas `POR_MES` y `SIN_FORMA_DE_PAGO` del Excel; pruebas R-34 a R-36.

**T4 · `qa`**, **T5 · `seguridad`** (`PAGADO_EL` y el importador), **T6 · `pruebas`**, **T7 · `documentador`** (checklist BK segunda parte, CHANGELOG, PLAN con la migración `08P2`, `APP_VERSION = "0.40.1 · Pagos"`).

## 10. Decisiones (570 a 584; Javier puede vetar cualquiera)

- **570 · La forma de pago es una lista de partes con tipo, fecha probable y monto; la modalidad se deriva.** Los tipos son adelanto (antes de la llegada), contado (al recibir o facturar) y crédito (después). Se admiten las cinco modalidades de Javier: adelanto, contado, crédito, adelanto + contado y adelanto + crédito, con una o más partes de cada tipo. Ampliar la lista no pide migración. `compra_pagos` **no lleva `activo`**, como excepción a PLAN §3: quitar una parte borra la fila y el historial queda en `compra_eventos`. *Descartado:* columnas fijas de modalidad y cuotas en `compras`, y guardar la modalidad aparte (podría contradecir a las partes).
- **571 · Obligatoria desde el borrador en el formulario; «Sin forma de pago» es un estado, venga de donde venga.** Crear una compra en Nueva compra exige al menos una parte. El importador importa igual la compra que no la trae y su resumen la lista con un enlace para completarla (§12.4). Una compra sin partes se exige completar **al proponer** y **al emitir la OC** (único bloqueo), y en propuesta o aprobación se puede completar aunque el contenido esté congelado. Las compras con OC sin partes no se bloquean: la hoja las muestra aparte. *Descartado:* omitir en el importador la compra sin forma de pago (Javier lo cambió), bloquear cualquier edición de una compra sin partes y una fecha de corte.
- **572 · Los montos son lo que se gira al proveedor, en la moneda de la compra; el cuadre solo avisa.** Casilla por compra `compras.pagos_con_igv`, escrita junto con las partes y propuesta por la moneda; no se deriva del país. El «Valor para pagar» es Σ (unidades − canceladas) × costo de las líneas activas, por (1 + IGV de M15) si la casilla está marcada. Si la diferencia pasa de ±1.00 sale el aviso con la diferencia y el porcentaje; **nunca bloquea**, en ninguna vía. Sin costo completo no se compara. La pantalla ofrece «Completar con el saldo» y el selector «monto / %». *Descartado:* bloquear con OC emitida o en la carga inicial (dejaba compras con OC sin poder guardar pagos), tolerancia porcentual y derivar el IGV del país.
- **573 · Fechas a mano que nunca se mueven solas; avisos calculados al leer.** En la E1, `pago_en_pasado` y los de cuadre; en la E2, los de fecha contra la compra y los meses de entrega. Mover un embarque cambia los avisos, no las fechas. *Descartado:* avisar de un crédito anterior a la llegada y comparar con los hitos del embarque.
- **574 · Concurrencia propia: `compras.pagos_revision`.** Editar o marcar pagos no sube `revision`, así que no desactualiza la validación de embarques ni choca con quien edita líneas. Sí actualiza `updated_at` y `updated_by_*`, lo que solo hace recalcular la caché del Flujo. Marcar y desmarcar no piden `pagos_revision`: comprueban `esperado` (fecha y monto de esa parte).
- **575 · Quién edita la forma de pago y cómo se audita.** Editan las mismas personas que la cabecera (`puedeEditarCompra`, 237), y la base lo repite derivando el actor de `perfiles`. La compra está congelada en propuesta y aprobación salvo para completar una sin partes; con OC emitida hace falta motivo y el comprador no edita. Cada cambio deja en `compra_eventos` `definir_pagos`, `editar_pagos`, `marcar_pago` o `desmarcar_pago`, con la foto de antes y la de después (partes y casilla).
- **576 · Marcar pagado: cualquiera de los cuatro roles, en cualquier compra con OC emitida; desmarcar, solo gestión y con motivo.** «Con OC emitida» es `etapa = 'oc_emitida'`, que incluye la cancelada después de la OC. Lleva la fecha real (no futura) y es todo o nada por parte. Una parte pagada no se cambia ni se quita. Desmarcar es de admin, planner y gerente de compras, con motivo, por una ruta propia con `requirePlanner`, y `desmarcar_pago_compra` lo vuelve a exigir en la base leyendo el rol de `perfiles`. *Descartado:* marcar solo gestión (Javier lo amplió al comprador) y marcar antes de emitir la OC.
- **577 · Hoja «Pagos comprometidos» en `/compras/pagos`.** E1: cuadro por tipo y mes, columnas «Vencido» y «Más adelante», detalle proveedor › compra › parte con marcar, firme frente a sin OC emitida con el criterio y el tono claro de la 08o (560, 561), un bloque por moneda, aviso de las compras sin forma de pago, tarjetas por mes en el celular y Excel con la hoja `PAGOS`. E2: «Todo en soles» con el TC teórico vigente de M15, rotulado referencial (267); «Mostrar pagados» en una sola columna «Pagado (últimos 12 meses)»; hojas `POR_MES` y `SIN_FORMA_DE_PAGO`.
- **578 · Quién ve montos y fechas de pago: los cuatro roles**, igual que los costos y totales de las compras hoy. El Excel de la hoja también es de los cuatro: la 510 solo restringe el directorio de Proveedores, por sus contactos, y esta hoja no los lleva.
- **579 · Importador.** E1: importa como siempre, la compra nueva queda «Sin forma de pago» y el resumen la lista con su enlace. E2: hoja `PAGOS`, una fila por parte, clave `(PROVEEDOR, REFERENCIA)`, con `CON_IGV`; una fila mala deja la compra sin pagos y da su aviso (nunca una forma de pago a medias); reimportar completa una compra sin partes y avisa `pagos_distintos` si no coinciden; `PAGADO_EL` solo para admin, planner y gerente y solo en compras con OC emitida. *Descartado:* una columna `PAGOS` con texto compacto en cada fila de `COMPRAS` (el problema que la 08n resolvió con `ENTREGAS`) y omitir la compra que no trae forma de pago.
- **580 · Mover o partir (08m), reprogramar y las fechas del embarque no tocan los pagos.** Ninguna de esas acciones parte una compra ni cambia su valor; solo cambian los avisos.
- **581 · Escritura atómica con envoltorios** (`crear_compra_con_pagos` en la E1, `importar_compra_con_pagos` en la E2), sin reescribir `crear_compra` ni `importar_compra`. `compra_escribir_pagos` nace con `p_admite_pagado` para que la E2 no cambie su firma. Las migraciones son inocuas y se aplican antes del código.
- **582 · El diálogo de emitir la OC (E1) y el correo a SA (E2) muestran la forma de pago**, porque la aprobación también aprueba el compromiso de pago. Sin partes, el correo dice «Sin forma de pago».
- **583 · Dos entregas.** E1 `0.40.0 · Pagos` (menor: tabla, rutas y pantalla nuevas), migración `0065` (marcador `08P1`), hito BK. E2 `0.40.1 · Pagos`, migración siguiente libre al cerrar (marcador `08P2`), hito BK segunda parte. Commits `M8:`.
- **584 · Revisión independiente incorporada (2026-12-20).** La revisión del `arquitecto-revisor` sobre la versión del 2026-12-18 y las respuestas de Javier del 2026-12-20 entraron en la ficha antes de construir:
  - **B2:** las respuestas del 2026-12-18 (§12) quedan en el cuerpo: adelanto + contado en §2.1, R-1 y 570; el comprador marca en §2.4, §3.4, §4.2, §4.5, §5.1, R-7, criterio 9, 576 y T5; el importador importa sin forma de pago en §2.5, §3.7, §4.4, R-19, criterio 13, 571 y 579. «Heredada» pasa a ser «Sin forma de pago», venga de donde venga.
  - **I1:** `PAGADO_EL` en la E2, solo gestión y con `p_admite_pagado`. **I2** desaparece: el cuadre ya no bloquea. **I3:** contrato propio de marcar con `esperado` y `puede_marcar` / `puede_desmarcar` por compra en la hoja. **I4:** «Mostrar pagados» en una sola columna (E2). **I5:** una fila mala de `PAGOS` deja la compra sin pagos y da su aviso. **I7:** las funciones de marcar y desmarcar derivan el rol de `perfiles`.
  - **M2:** `updated_by_*` y la aclaración de huellas en R-14. **M3:** «Valor para pagar» rotulado aparte del «Costo». **M4:** «OC —». **M5:** selector «monto / %». **M6:** `Modal` del kit. **M7:** sin `activo`. **M8:** la `0065` termina en `migraciones_aplicadas`. **M10:** sin `?desde` ni índice por fecha. **M11:** «Registrada por». **M12:** aviso al cancelar. **M13:** la quinta modalidad en editor, etiquetas y avisos. **M14:** «Sin forma de pago» en el correo.
  - Además: la casilla «Pagos con IGV» en `compras` (572), el corte E1/E2 (583), la T0 en §0.2 y el riesgo de las 37 compras de EE. UU. en PEN (§8.2, riesgo 10).

## 11. Preguntas abiertas para Javier

**No queda ninguna pregunta abierta que frene la construcción de la E1 ni de la E2.** Todas las de la versión anterior las respondió Javier el 2026-12-18 (§12) y el 2026-12-20 (§13).

**Valores por defecto que conviene vetar si no sirven** (se construyen así si no hay respuesta; el hito BK se los pide confirmar):
- la casilla «Pagos con IGV» se propone marcada en PEN y desmarcada en USD, y avisa si el proveedor tiene un país distinto de Perú;
- tolerancia del aviso de cuadre de ±1.00 en la moneda de la compra;
- ventana de la hoja de 12 meses;
- **[E2]** aviso de crédito a más de 180 días de la última llegada;
- **[E2]** «Mostrar pagados» trae los últimos 12 meses, en una sola columna.

## 12. Respuestas de Javier (2026-12-18)

Ya incorporadas en el cuerpo (decisión 584, B2). Donde las del 2026-12-20 (§13) las precisan, mandan esas.

1. **Adelanto + contado: se acepta.** Combinaciones válidas: adelanto; contado; crédito; adelanto + contado; adelanto + crédito. Cada tipo puede ir en una o varias partes.
2. **«Pagado»: sí, y lo marcan admin, planner, gerente y también el comprador.** Se marca con la fecha real (no futura). Una parte pagada no se edita y desmarcarla pide motivo; todo queda en `compra_eventos`. (El 2026-12-20 precisó quién desmarca: §13.2.)
3. **Quién ve la hoja y su Excel: los cuatro roles.**
4. **Importador: una compra nueva sin forma de pago se importa igual, marcada «Sin forma de pago», y la pantalla pide completarla.** Esto cambió la propuesta de omitirla:
   - el resumen del importador avisa qué compras quedaron sin forma de pago, con enlace para completarlas;
   - la compra no se puede proponer ni emitir OC hasta completarla (571).
5. **Las demás preguntas tomaron la opción recomendada:**
   - las compras intercompany también llevan forma de pago, con un interruptor en la hoja para excluirlas;
   - no se exige costo en todas las líneas para emitir la OC, pero se muestra el aviso `costo_incompleto`;
   - el comprador no cambia fechas de pago una vez emitida la OC; sí puede marcar pagado, según el punto 2.

## 13. Respuestas de Javier (2026-12-20)

Mandan sobre todo lo anterior y ya están incorporadas en el cuerpo.

1. **Los pagos se escriben con lo que realmente se gira al proveedor; en las compras locales, con IGV.** Cada compra lleva la casilla «Pagos con IGV», por compra y no derivada del país (30 proveedores no tienen país). El valor contra el que se compara es Σ (unidades − canceladas) × costo, por (1 + `igv_pct`/100) si la casilla está marcada, con el IGV de M15. **El cuadre solo avisa y no bloquea nunca**: ni al proponer, ni al emitir la OC, ni al guardar pagos con OC, ni en la carga inicial; se muestran la diferencia y el porcentaje. El único bloqueo que queda al proponer y al emitir la OC es `sin_forma_de_pago`. → §2.3, §2.6, §5.2, 572.
2. **El comprador marca «pagado» en cualquier compra con OC. Desmarcar lo pueden solo admin, planner y gerente, con motivo.** La ruta de marcar usa `requireUser` y entra en `ESCRITURAS_ABIERTAS_A_COMPRADOR`; la de desmarcar usa `requirePlanner`. En la base, marcar deriva el rol de `perfiles` y exige perfil activo, y desmarcar comprueba que el rol sea de gestión. No se marca antes de emitir la OC; sí en una compra cancelada que llegó a tener OC. → §2.4, §3.4, §3.5, §5.1, 576.
3. **A los proveedores de EE. UU. se les paga en dólares.** Corregir la moneda o el costo de esas 37 compras es una tarea de datos aparte, que decide Javier; no entra en la 08p y no se toca ningún dato. Hasta que se corrija, esas compras se ven en soles en la hoja. → §7, §8.2 riesgo 10.
4. **Se publica en dos partes:** E1 `0.40.0 · Pagos` y E2 `0.40.1 · Pagos`, con el reparto de §1.1. → 583.

## 14. Cambios respecto a la especificación (E1, 2026-12-20)

Lo que se construyó en la E1 difiere de las secciones anteriores en lo que sigue. Ninguno de estos cambios toca una regla de negocio de Javier; son de ubicación del código, de contrato menor o de presentación, casi todos pedidos por QA o seguridad. Los que un lector futuro podría cuestionar están también en su decisión.

### 14.1 Base de datos

- **Una segunda migración en la E1: la `0066`** (`0066_forma_de_pago_ajustes.sql`, marcador `08P1b`), con `create or replace` de `guardar_pagos_compra`, `marcar_pago_compra` y `desmarcar_pago_compra` y las mismas firmas. Trae dos cosas que pidieron seguridad y QA después de aplicar la `0065`: una lista blanca de roles leída de `perfiles` en guardar y marcar (cualquier rol fuera de los cuatro de hoy recibe `sin_permiso`; §2.4 decía «cualquiera de los cuatro roles», sin cerrar la puerta a uno nuevo), y los resúmenes del historial de marcar y desmarcar con la fecha «15-mar-27» y «se quitó» con tilde. Por eso la migración de la E2 ya no será la `0066` (§0.2 y encabezado) sino la siguiente libre al cerrar, hoy la `0067`. Decisión 575.

### 14.2 Backend

- **Servicio en `src/lib/compras/servicio-pagos.ts`**, no en `src/lib/pagos/servicio.ts` (§9.1, T2). La forma de pago es parte del dominio de Compras y el servicio reutiliza la lectura, los permisos y el actor de `servicio.ts`, `consultas.ts` y `permisos.ts`; en una carpeta aparte habría importado de vuelta todo `src/lib/compras`. Las rutas comparten la lectura de ids en `src/lib/compras/rutas-pagos.ts`.
- **Agregación de la hoja en `src/lib/compras/pagos-hoja.ts`**, no en `src/lib/pagos/vista.ts` (§9.1, T3), y la hizo `backend` en lugar de `frontend`: `armarHojaPagos` (lo que entrega `GET /api/compras/pagos`) y `agregarHojaPagos` (filtros, bloques por moneda, KPIs, cuadro y detalle) son puras y comparten tipos, así que van juntas. Lo que es solo de pantalla quedó en `src/lib/compras/pagos-vista.ts` y el Excel en `src/lib/compras/pagos-excel.ts` (no en `src/lib/pagos/excel.ts`).
- **El 404 de una compra que no existe es `compra_no_encontrada`**, no `no_encontrada` (§3.3 a §3.5): es el código que ya usan todas las rutas de Compras. La base sigue respondiendo `no_encontrada` y el servicio lo traduce. Un id mal formado en la ruta responde lo mismo, sin llegar a Postgres.
- **Código `400 pagos_invalidos`** (no estaba en la tabla de §3.3): es la respuesta de `CP003`, cuando la base rechaza la forma de la lista (más de 24 partes, un monto con más de dos decimales, una fecha que no existe, un id repetido o de otra compra). Los errores `CP001` a `CP003` responden el mensaje propio de la API y el detalle de la base va solo al log (QA 4, decisión 581).
- **Campos aditivos:** `FormaPagoApi.lineas_sin_costo` (para el texto «Falta el costo de N líneas») y `PagoHojaApi.compra.con_igv` (para la columna «Pagos con IGV» del Excel).
- **La vista previa de emitir la OC no responde `409` sin forma de pago:** trae `sin_forma_de_pago: true` en `VistaPreviaConfirmarApi`, junto con `forma_pago` y `pagos`, para que el diálogo se abra y explique qué falta. Emitir de verdad sí responde `409 sin_forma_de_pago` (§3.2).
- **El reporte del importador trae `sin_forma_de_pago` solo al aplicar**, no en la vista previa (§3.7): antes de aplicar todavía no hay compras que listar con su enlace.
- **Montos:** `montoPagoSchema` redondea a 2 decimales lo que acepta, para que la base nunca reciba un monto que zod dio por bueno por la tolerancia de coma flotante (QA 4). `POST /api/compras` sin forma de pago responde con el texto «Indica la forma de pago.» (QA 5).

### 14.3 Pantallas

- **Montos con coma de miles en el editor** (QA 1, decisión 572): «9,440» y «9,440.00» valen 9440; «9,44» y lo mal formado se rechazan con un mensaje. La captura de líneas no cambia (ahí la coma sigue siendo decimal).
- **Pie compacto en el celular** (QA 2, decisión 572): en lugar del pie completo fijo encima de Guardar (§4.1), una sola línea de 44 px fija abajo, «Pagos S/ X de Y · Dif Z», que se abre para ver el detalle del cuadre. Con cero partes el pie dice «Indica la forma de pago.» (QA 3).
- **[Marcar pagado] y [Desmarcar] van dentro de la columna «Total»** de la hoja, no en una columna «Acciones» aparte (§4.5): «Total» queda fija a la derecha al desplazar los meses (QA 10, decisión 577), y así el botón se ve siempre. En la tarjeta del detalle de la compra, la columna «Acciones» solo aparece si alguna parte tiene un botón (QA 7).
- **`Modal` a pantalla completa en el celular**, con la prop `pantallaCompleta` del kit (08k), para el editor de la forma de pago del detalle y para el detalle de un proveedor de la hoja. §4.5 hablaba de una «hoja inferior» para este último: con el mismo `Modal` a pantalla completa se ganan el foco atrapado, Esc y el título accesible sin un componente nuevo.
- **Componente nuevo del kit: `Segmentado`** (`src/components/ui/segmentado.tsx`), para el selector «monto / %» de cada parte: dos opciones pegadas con `aria-pressed`, 44 px en pantallas táctiles y el motivo en el título de la opción deshabilitada. Los `Chips` son para filtrar y las `opciones-grandes` para la modalidad; ninguno servía para elegir cómo se escribe un dato junto al campo.
- **`fijaDerecha` en `DataTable`** (y sus clases en `src/components/ui/tabla-fija.ts`): una columna fija a la derecha con fondo opaco, línea a la izquierda y sombra, para «Total» en el cuadro y en el detalle de la hoja. No se combina con `fija`.
- **Bloques de moneda en orden fijo** (QA 9, decisión 577): ya incorporado en §4.5.
- **Una parte recién marcada en la hoja deja de mostrar sus avisos** (QA 8).
- **Más componentes que los de §9.1, T3:** la tarjeta del detalle va en `tarjeta-forma-pago.tsx`, los diálogos de editar, marcar y desmarcar en `dialogos-pagos.tsx`, el bloque del importador en `sin-forma-pago-importacion.tsx`, y la pantalla de la hoja se parte en `pagos-panel.tsx`, `cuadro-pagos.tsx`, `tarjetas-pagos.tsx` y `celdas-pagos.tsx`.

### 14.4 Hito

El hito BK de la E1 está en `docs/pruebas/cowork-checklist.md`, en la PC y en el celular, con registros «PRUEBA-08P-n» y su limpieza. El criterio 7 sin forma de pago (emitir la OC de una compra en Aprobación SA que no la tiene) no se puede armar con datos de prueba, porque proponer ya la exige; lo cubren las pruebas automáticas (R-11). El criterio 8 (la validación del embarque sigue vigente tras editar los pagos) lo cubre R-14.

## 15. Cambios respecto a la especificación (E2)

### 15.1 Base de datos (`0067`, 2026-12-22)

- **Una función más de las previstas: `completar_pagos_compra`.** §3.7 mandaba el caso «compra que ya existe, sin partes y sin líneas nuevas» por `guardar_pagos_compra`. Esa función llama a `compra_escribir_pagos` con `p_admite_pagado = false`, así que habría rechazado `PAGADO_EL` con `CP002`; y por `importar_compra` tampoco se puede, porque una compra con OC emitida responde `compra_con_oc`. Quedaba sin camino el uso principal de `PAGADO_EL`: cargar de una vez lo ya pagado de las compras con OC emitida que hoy no tienen forma de pago. **No se amplió `guardar_pagos_compra`**, que es la del editor de pantalla y debe seguir rechazando `pagado_el` (R-9).
  - Firma: `completar_pagos_compra(p_compra uuid, p_pagos_revision integer, p_con_igv boolean, p_pagos jsonb, p_motivo text, p_actor jsonb, p_resumen text default null) returns jsonb`.
  - Mismos permisos, candado y orden que `guardar_pagos_compra`: `sin_permiso`, `datos_invalidos`, `no_encontrada`, `compra_cancelada`, `solo_borrador_propio`, `pagos_cambio`, `motivo_requerido`. No hay `en_aprobacion`: con partes nunca escribe, y de cero a N siempre se permitió (§2.5). El motivo solo se exige si se va a escribir.
  - Responde `{ ok, compra_id, pagos: "completados" | "sin_cambios" | "distintos", pagos_revision }`.
- **La regla común vive en una función interna, `compra_escribir_pagos_si_faltan`**, que usan `importar_compra_con_pagos` y `completar_pagos_compra`: escribe solo si la compra no tiene partes, decide quién puede traer `pagado_el` y deja el evento `definir_pagos`. Quien marca es siempre el actor, leído de `perfiles`; los `pagado_por_*` del cuerpo se ignoran.
- **Qué es «iguales» y qué es «distintas»** (§3.7 no lo precisaba). Son iguales si coinciden la casilla del IGV y las partes `(tipo, fecha, monto)`, con sus repeticiones y sin importar el orden. `PAGADO_EL` cuenta solo donde el archivo lo trae: reimportar el mismo archivo después de que alguien marcó un pago en pantalla no da aviso, pero un archivo que dice «pagado» sobre una parte sin pagar, o con otra fecha, sale `distintos`. **La nota no cuenta.**
- **La respuesta de `importar_compra_con_pagos` suma también `pagos_revision`.** Con `pagos` exige perfil activo (`sin_permiso`) y `pagos_con_igv` booleano (`datos_invalidos`) antes de escribir. Un `ok: false` de `importar_compra` vuelve tal cual, sin la clave `pagos`.
- **Para el backend:** la base no hace a medias lo que pide I5 («la compra se importa sin pagos»): con `CP002` o `CP003` deshace la compra entera. Las filas malas de `PAGOS` y el `PAGADO_EL` no admitido se filtran antes en TS. Una compra existente con OC se completa siempre con `completar_pagos_compra`, aunque el archivo traiga líneas nuevas para ella (`compra_con_oc`). Si `CON_IGV` viene vacío y la compra ya tiene partes, conviene enviar la casilla guardada: proponerla por la moneda podría dar un `distintos` falso.

### 15.2 Backend (2026-12-22)

- **Un archivo puede traer solo la hoja `PAGOS`.** `filas` ya no exige una fila si `pagos` trae alguna; sin ninguna de las dos sigue el `400` «No hay filas que importar.». Es el caso principal: completar compras que ya existen.
- **Los avisos de `PAGOS` van en `reporte.pagos`, no en `omitidas`** (§4.4 los ponía en la tabla de omitidas). `omitidas` se indexa por el número de fila de `COMPRAS` (así funcionan las correcciones en pantalla de la 08n), y la fila 3 de `PAGOS` se confundiría con la 3 de `COMPRAS`. La pantalla puede mostrarlos juntos con la marca «Hoja PAGOS».
- **`reporte.pagos` trae un resultado por compra:** `pagos_definidos` (compra nueva), `pagos_completados`, `pagos_sin_cambios`, `pagos_distintos` o `pagos_omitidos`. `compras_a_crear[].forma_pago` es la forma de pago con la que **queda** la compra: si ya tenía una, la guardada, con el cuadre recalculado con las líneas nuevas.
- **Tres avisos más de los previstos:**
  - `compra_ambigua`: `(PROVEEDOR, REFERENCIA)` coincide con más de una compra viva. No se elige ninguna. Las líneas de `COMPRAS` no cambian: siguen yendo a la primera, como hasta ahora.
  - `pagos_sin_permiso`: un comprador sobre una compra que no es su borrador.
  - `pago_no_aplicado`: solo al aplicar (la compra no se aplicó, alguien la cambió o falló la base).
- **`MONTO` se lee como en el editor, no como `COSTO_UNITARIO`:** punto decimal y coma solo de miles. «1,5» y «1.234,56» se rechazan con `pago_invalido`; «1.234» también, por llevar tres decimales. Los límites de fecha, monto y nota son los de `parteSchema`.
- **`FECHA` y `PAGADO_EL` se leen como `FECHA_COMPRA`:** día/mes/año, `aaaa-mm-dd` o la serie de Excel.
- **`CON_IGV` vale en cualquiera de las filas de la compra**, no solo en la primera; dos valores distintos dan `pago_invalido`. Vacío: la casilla guardada si la compra ya tiene partes; si no, la propuesta por la moneda (`con_igv_propuesto`).
- **Última barrera:** si la base rechaza los pagos de una compra del plan (`CP002`, `CP003`), se reintenta la compra sin ellos y se avisa con `pago_no_aplicado`. No debería ocurrir: esos casos se filtran antes.
- **Los avisos de fecha no salen en las partes pagadas** (§5.3 no lo decía): su fecha probable ya no se puede cambiar. `adelanto_despues_de_credito` es de la compra (`pago_id: null`) y pide que al menos una de las dos partes siga sin pagar.
- **«Con avisos» (`forma_pago=con_avisos`) son los avisos de fecha**, incluido `pago_en_pasado`; el cuadre tiene su propio filtro. Los tres filtros dejan fuera las canceladas.
- **`tc_usd` viene siempre en `GET /api/compras/pagos`**, no solo con `?pagados=1`. Con `pagados=1` viene también `pagados_desde` (hoy menos 12 meses, por la fecha real del pago).
- **El correo a SA** lleva la modalidad, si es con o sin IGV, una fila por parte y el total. No dice si cuadra. La marca de formato sigue en `SA-1`.

### 15.3 Pantallas (2026-12-22)

**Importador**

- **Las filas de `PAGOS` que no entran van en su propia tabla**, «Filas de la hoja PAGOS que no entran», y no en la de omitidas (§4.4), por lo dicho en §15.2. Salen también las filas correctas que caen por otra fila de su compra («Entra cuando corrijas la fila 9»). Se descargan en CSV.
- **El número de fila es el de Excel.** La pantalla envía `pagos` con las filas vacías incluidas, para que la posición en la lista sea la fila de la hoja.
- **Archivo sin compras** (solo `PAGOS`, o `COMPRAS` vacía, solo con cabecera o con su fila de ejemplo sin tocar): el paso 2 pasa a «Revisar», sin mapeo de columnas, y los textos y el botón hablan de compras que se completan. La carga inicial no viaja en ese caso.
- **Qué hoja es la de compras:** la llamada `COMPRAS`; si no está, la primera que no sea `PAGOS`. El selector suma «Ninguna (solo la hoja PAGOS)». Un libro de una hoja con las columnas de `PAGOS` se lee como tal aunque se llame de otra forma. Un CSV con pagos se rechaza y pide el Excel.
- **Las filas de ejemplo de `PAGOS` sin tocar se ignoran** y no hace falta borrarlas.
- **`MONTO`** viaja como el número de la celda, con dos decimales. Una celda con formato de porcentaje o de fecha viaja como texto, para que se rechace en lugar de guardarse como importe.
- **Neutralización reversible.** Al exportar, `PROVEEDOR` y `REFERENCIA` que empiezan como fórmula llevan un apóstrofo; al importar se quita, en `PAGOS` y también en `COMPRAS`, para que las dos hojas hablen de la misma compra.
- **El archivo corregido** (08n) conserva la hoja `PAGOS`, con el proveedor ya resuelto.

**Registro, editor y detalle**

- La columna «Forma de pago» usa una modalidad corta («Adel. + créd. 1+2»); el crédito de una sola cuota dice «Crédito», sin número.
- En el detalle, cada aviso de fecha va bajo su parte; abajo quedan solo los de la compra. En el editor salen al escribir y no impiden guardar.

**Pagos comprometidos**

- La opción «Todas» de Moneda pasa a «Todas, por separado», para distinguirla de «Todo en soles (referencial)». En soles, cada parte en dólares muestra debajo su monto original, que es el que usan los diálogos de marcar y desmarcar.
- Las partes sin pagar de una compra cancelada no se cuentan nunca, ni al desmarcar una pagada: ya no se deben. Lo pagado de una cancelada se ve aunque se apague «Incluir compras sin OC emitida».
- **`PAGOS` del Excel** conserva siempre monto y moneda originales; en soles suma la columna «Monto en soles (referencial)», y con pagados, «Pagado el» y «Marcado por».
- **`POR_MES`** lleva una fila de total por moneda, sin sumar soles con dólares.
- **`SIN_FORMA_DE_PAGO`** suma «OC EMITIDA» y «CÓMO COMPLETARLA» (avisa si la compra no tiene referencia o la comparte con otra, casos que no se pueden completar por Excel). Sigue solo los filtros «Mis compras» y Moneda, como el aviso de la pantalla.
- La hoja `PAGOS` de este Excel es un reporte y no tiene las columnas de la hoja `PAGOS` de la plantilla: si se sube al importador, se rechaza diciendo qué columna falta.

**API, solo campos añadidos:** `moneda` en `reporte.pagos.compras[]`; `referencia` y `referencia_repetida` en las compras sin forma de pago de `GET /api/compras/pagos`.

### 15.4 Correcciones de QA y seguridad (2026-12-23)

- **Los motivos de `completar_pagos_compra` tienen su propio texto en el importador** (`textoMotivoCompletar`). Los del editor («recarga la compra», «escribe el motivo») no sirven ahí. Si dos personas aplican el mismo archivo a la vez, la segunda lee que otra persona acaba de guardar esa forma de pago y que puede volver a previsualizar.
- **Una fecha real fuera de rango se rechaza por el rango**, sea de 1999, de 2060 o de 2160. Antes, los años anteriores a 2000 y posteriores a 2100 daban el mensaje de formato.
- **La hoja `PAGOS` no se rellena más allá del máximo** (20 000 filas). Un pago más abajo rechaza el archivo diciendo hasta qué fila llega. Las filas del final vacías, solo con formato o con algo fuera de las columnas de la hoja no cuentan.

**Pendientes anotados, sin cambio de código:**

- **Referencias guardadas con un apóstrofo seguido de `=`, `+`, `-` o `@`.** Al importar se quita ese apóstrofo, así que la clave del archivo ya no coincide con la guardada y la compra o el proveedor se duplicarían al reimportar. Contado en producción el 2026-12-23: 0 compras y 0 proveedores.
- **`compra_escribir_pagos_si_faltan` (interna, `0067`) no rechaza un actor no reconocido.** Hoy no es alcanzable: solo la llaman `importar_compra_con_pagos` y `completar_pagos_compra`, que sí lo comprueban. Agregar la guarda en la próxima migración que la toque.
- **Orden de las comprobaciones en el importador.** Hoy la forma de pago del archivo se compara con la guardada antes de mirar el permiso del comprador, así que el resultado le dice si coincide. No revela nada nuevo mientras el comprador vea las compras ajenas. Si algún día deja de verlas, la comprobación de permiso debe ir antes.
- **«Confirmar ingreso» en dos renglones** a 1024 px en el detalle, y **`hojaATabla`**, que congela la pestaña con un Excel cuyo rango llega a la última fila (afecta a los demás importadores y a la hoja `COMPRAS`, no a `PAGOS`). Los dos están en «Pendientes menores de código» de `docs/PLAN.md` §5.

### 15.5 Hito y decisiones

El hito está en `docs/pruebas/cowork-checklist.md`, sección BK, segunda parte (criterios 17 a 23). Para probar `PAGADO_EL` sin tocar compras reales se usa una compra de prueba creada con la carga inicial, la única vía que deja una compra con OC emitida y sin forma de pago. Los puntos de §15.1 y §15.2 que un lector futuro podría cuestionar son las decisiones 585 (`completar_pagos_compra`), 586 (qué es «iguales» y que la nota no cuenta), 587 (avisos en `reporte.pagos`), 588 (compra ambigua) y 589 (regla del monto).
