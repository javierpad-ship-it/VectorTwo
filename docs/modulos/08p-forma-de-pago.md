# 08p · Forma de pago de las compras y hoja de pagos comprometidos

> **Estado: especificación del `arquitecto` (opus), 2026-12-18, sin construir y pendiente de la revisión independiente del `arquitecto-revisor` (opus).** Se construye **encima de la `0.39.1 · Sin OC`** (08o, `c505c2c`), en la rama `pagos-08p`.
>
> - **Pedido de Javier (2026-12-18, textual):** «Al momento de registrar una compra, hay que poner si es que se paga a crédito, contado, si se paga a crédito, en cuántas cuotas, y si es así, cuáles serían las fechas probables de pago.» Y después: «y me haces una hojita donde pongamos el flujo de los pagos comprometidos».
> - **Sus respuestas del mismo día (mandan sobre lo que propone esta ficha):**
>   1. **Fechas a mano.** El comprador escribe cada fecha probable y ninguna se calcula desde un hito. Si el embarque se mueve, las fechas no se mueven solas.
>   2. **Montos a mano**, parte por parte.
>   3. **Modalidades:** «hay adelanto, contado, adelanto + credito en 1 o varias partes, credito en 1 o varias parte».
>   4. **Obligatoria desde el borrador**, «para contarlo en el flujo de caja».
>   5. **La hoja de pagos comprometidos entra en esta ficha**: el flujo de caja no se deja para otro módulo.
> - **Numeración (la da el coordinador):**
>   - ficha `08p`;
>   - migración **`0065`**, marcador **`08P1`**;
>   - versión **`0.40.0 · Pagos`** (versión menor: tabla nueva, rutas nuevas y una pantalla nueva; sin «M8» en el nombre, porque `tests/ux10.textos.test.ts` lo prohíbe en `src/`);
>   - **decisiones 570 a 584** (la 08o usa de la 560 a la 566);
>   - **hito BK** del checklist;
>   - commits `M8:`.
> - **Base real.** El arquitecto **no pudo leer `vector-two` en esta sesión** (no había credenciales a mano). Las cifras que hacen falta para dimensionar las mide `datos` en la T0, en solo lectura (§9). Nunca contra `lukers-compras`.
> - **Sin datos reales.** Proveedores «Proveedor Norte» (importación, USD) y «Taller Sur» (local, PEN). Compras `C-000201` (en negociación), `C-000202` (OC 4601, confirmada), `C-000203` (heredada, confirmada, sin forma de pago) y `C-000204` (en aprobación JPA). Usuarios: admin A, planner P, gerente de compras G, comprador C1 (dueño de `C-000201`) y comprador C2. Cifras inventadas.
> - **Vector-One** no registraba forma de pago ni flujo de caja: no aporta modelo.

## 0. Punto de partida (verificado en el árbol de `pagos-08p`, `c505c2c`)

| Pieza | Estado real |
|---|---|
| Moneda | `compras.moneda text not null default 'PEN'`, catálogo en zod `MONEDAS = ["PEN", "USD"]` (`src/lib/compras/tipos.ts:59`), sin `check` (criterio I9). **Una sola moneda por compra**; las líneas no tienen moneda propia |
| Costo | `compra_lineas.costo_unitario numeric(12,4)`, **nulo permitido** (`esquemas.ts:207`: opcional). No hay precio de venta en la compra |
| Total de la compra | No se guarda. `servicio.ts:724-757` lo calcula al leer: `totales.costo = Σ costo_unitario × unidades` **solo de las líneas con costo** (nulo si ninguna tiene). Usa `unidades` originales, también con saldo cerrado |
| Quién ve costos de compras | **Los cuatro roles.** `GET /api/compras` y `GET /api/compras/[id]` van con `requireUser` y entregan `costo_unitario` y `totales.costo`; el detalle muestra «Costo» y «Costo unitario». La restricción de la decisión de M5 (2026-10-11) es sobre venta y costo vendido de `/api/ventas`, no sobre compras |
| Proveedor | `proveedores.condiciones_pago text` (≤ 200, libre, 08c) y `moneda`. No se interpreta: es una nota |
| Crear compra | `POST /api/compras` (`requireUser`) → `crear_compra(p_compra jsonb, p_actor jsonb)` (`0054`). Nace en borrador, etapa negociación, con **al menos una línea** (`crearCompraSchema`) |
| Editar | Cabecera por `PATCH /api/compras/[id]` (`editar_compra`), líneas por `…/lineas` (`guardar_linea`, `quitar_linea`). Cada una sube `compras.revision`. `puedeEditarCompra`: nadie edita una cancelada; admin, planner y gerente cualquier otra (con motivo si no es borrador); el comprador, **solo sus borradores**. En propuesta y aprobaciones el contenido está **congelado** (`ETAPAS_EN_APROBACION`, R-5 de 08h) |
| Borrador sin líneas | Posible: `quitar_linea` solo rechaza la última línea de una compra **no** borrador (`captura.ts:635`, `ultima_linea`). `proponer` responde `sin_lineas` |
| Emitir la OC | `POST /api/compras/[id]/confirmar` (`requirePlanner`) → `confirmar_compra`; solo en Aprobación SA (08h) |
| Proponer | `POST /api/compras/[id]/etapa` → `puedeCambiarEtapa` (`etapas.ts:240`): `sin_lineas` y `llegada_vencida` se comprueban en TS antes del RPC |
| Importador | Una fila de `COMPRAS` = una línea; la compra son las filas con el mismo `(PROVEEDOR, REFERENCIA)`. Una llamada a `importar_compra(p_compra, p_actor)` por compra, que devuelve `compra_id` y `creada`. Solo agrega líneas a una compra existente **en negociación**. El esquema ya admite una **segunda hoja** (`mezcla`, `importarComprasSchema`), aunque la pantalla todavía no la lee |
| Partir o mover (08m) | **No parte compras**: mueve asignaciones de entregas entre embarques y paquetes y, a lo sumo, cambia el mes de las entregas. La compra, sus líneas y su total no cambian |
| Historial | `compra_eventos` (inmutable por trigger, también para `service_role`), con `accion` (catálogo en zod, sin `check`), `antes`, `despues`, `motivo` y `resumen` |
| Tipo de cambio | `parametros_teoricos.tipo_cambio_usd` (M15, decisión 267: **única fuente** del TC en Vector2), leído con `leerParametrosVigente` (`src/lib/precios-objetivo/consultas.ts`) |
| Exportar a Excel | Abierto a los cuatro roles en todas las pantallas, salvo el directorio de Proveedores (decisión 510: solo admin, por los contactos) |
| Flujo de caja | **No existe.** El Flujo mensual es de unidades |

**Conclusión:** hace falta una tabla de partes de pago por compra, su captura en las tres vías de alta (formulario, importador normal y carga inicial), su edición y auditoría, y una pantalla nueva de lectura. Nada de esto toca el Flujo de unidades, los embarques ni las huellas de validación.

## 1. Objetivo

Que cada compra diga, desde que se guarda como borrador, **cómo y cuándo se le paga al proveedor**: una o varias partes, cada una con su tipo (adelanto, contado o crédito), su fecha probable y su monto, escritos a mano. Con eso, la hoja nueva **«Pagos comprometidos»** muestra mes a mes cuánto hay que pagar, a quién, cuánto ya venció sin marcarse como pagado y cuánto es firme (OC emitida) o todavía sin OC emitida, con el mismo criterio de la 08o.

## 2. Modelo de datos

### 2.1 La forma de pago es una lista de partes; la modalidad se deriva

Una **parte** es `(tipo, fecha probable, monto)`. Los tres tipos:

| Tipo | Qué es | Cuándo se paga |
|---|---|---|
| `adelanto` | Pago antes de que llegue la mercadería | Antes de la llegada (típicamente al pedir o antes del zarpe) |
| `contado` | Pago al recibir o al facturar | En la llegada |
| `credito` | Pago diferido después de recibir o facturar | Después de la llegada |

La **modalidad** no se guarda: se deriva del conjunto de tipos presentes. Así no puede contradecir a las partes. Se admiten las cuatro de Javier:

| Modalidad (`ModalidadPago`) | Tipos presentes | Partes |
|---|---|---|
| `adelanto` · «Adelanto» | solo `adelanto` | 1 o más |
| `contado` · «Contado» | solo `contado` | 1 o más (una por entrega, si se recibe en tandas) |
| `credito` · «Crédito» | solo `credito` | 1 o más («en N cuotas») |
| `adelanto_credito` · «Adelanto + crédito» | `adelanto` y `credito` | 1 o más de cada uno |

Cualquier otro conjunto (`adelanto` + `contado`, `contado` + `credito` o los tres) se rechaza con `400 modalidad_no_admitida`. Ampliarlo es una regla de zod, **sin migración** (pregunta 1 de §11).

*Por qué una lista y no columnas fijas* (`modalidad`, `n_cuotas`, `fecha_cuota_1..n`): Javier pide montos y fechas a mano y combinaciones con N partes de cada tipo. Una lista cubre todas las modalidades con la misma tabla, y la hoja de pagos la lee tal cual, una fila por parte.

### 2.2 Tabla nueva `compra_pagos`

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `uuid` PK `default gen_random_uuid()` | no | |
| `compra_id` | `uuid` FK `compras(id) on delete restrict` | no | Las compras nunca se borran |
| `tipo` | `text` | no | `adelanto`, `contado` o `credito`. Catálogo en zod, **sin `check`** (criterio I9, como `estado`, `etapa` y `accion`) |
| `fecha` | `date` | no | Fecha **probable** de pago, en día. La escribe la persona; nada la mueve |
| `monto` | `numeric(14,2)` | no | `check (monto > 0)`. En la moneda de la compra (`compras.moneda`) |
| `nota` | `text` | sí | `check (nota is null or char_length(nota) <= 120)`. Ej.: «contra copia de BL» |
| `pagado_el` | `date` | sí | Fecha real del pago. Nula = sin pagar |
| `pagado_por_id` | `uuid` FK `perfiles(id) on delete set null` | sí | Quién lo marcó |
| `pagado_por_nombre` | `text` | sí | Foto del nombre, como `usuario_nombre` en el resto del modelo |
| `pagado_registrado_at` | `timestamptz` | sí | Cuándo se marcó |
| `activo` | `boolean not null default true` | no | Por convención y **sin uso**: quitar una parte borra la fila, como una entrega (`compra_linea_entregas`); el historial queda en `compra_eventos` |
| `created_at`, `updated_at` | `timestamptz not null default now()` | no | Trigger `set_updated_at` |

- `check compra_pagos_pagado_check ((pagado_el is null) = (pagado_registrado_at is null))`.
- **Sin moneda por parte.** La moneda es la de la compra: una compra en USD se paga en USD. Pagar una parte en otra moneda queda fuera (§7).
- **Sin columna de orden.** Las partes se ordenan al leer por `(fecha, tipo en el orden adelanto · contado · crédito, created_at, id)`. «Crédito 2 de 3» es la posición dentro de su tipo. Por eso las fechas se pueden escribir en cualquier orden.
- **Índices:** `(compra_id, fecha)` (detalle y escritura; cubre la FK), `(fecha)` (hoja por rango) y `(pagado_por_id)` (FK; el advisor marca toda FK sin índice).
- RLS activo sin políticas; `revoke all` a `public`, `anon` y `authenticated`; `grant select, insert, update, delete` a `service_role` (como `compra_linea_entregas`).

### 2.3 Columna nueva en `compras`

`pagos_revision integer not null default 0`, con `check (pagos_revision >= 0)`.

*Por qué una revisión aparte y no `compras.revision`*: editar los pagos **no cambia unidades, meses ni costos**. Si subiera `revision`:
- desactualizaría la validación de embarques, porque la huella de 08f/08o lleva la `revision` de las compras firmes;
- haría chocar con `409 compra_cambio` a quien edita líneas en paralelo.

Es el mismo criterio que `editar_oc_compra` (08b-1b) y las fotos (decisión 88), que tampoco suben `revision`. Para no pisar dos ediciones de pagos simultáneas basta con `pagos_revision`.

### 2.4 Funciones de la `0065` (todas `security invoker`, `search_path = ''` y solo `service_role`)

1. **`compra_pagos_foto(p_compra uuid) returns jsonb`**: devuelve el arreglo ordenado de partes, con `id`, `tipo`, `fecha`, `monto`, `nota` y `pagado_el`. Es lo que va en `antes` y `despues` de los eventos.
2. **`compra_escribir_pagos(p_compra uuid, p_pagos jsonb) returns void`** (interna):
   - recibe la lista completa: una parte con `id` se actualiza, sin `id` se inserta y una parte guardada que no viene se borra;
   - una parte con `pagado_el` no nulo **no se cambia ni se borra**: si cambia el tipo, la fecha o el monto, o si falta en la lista, lanza `CP001 pago_pagado`;
   - valida la forma (arreglo de 1 a 24, `tipo` no vacío, `fecha` válida y `monto > 0` con dos decimales); el catálogo de tipos y de modalidades lo valida zod.
3. **`guardar_pagos_compra(p_compra uuid, p_pagos_revision integer, p_pagos jsonb, p_motivo text, p_actor jsonb, p_resumen text default null) returns jsonb`**. Bajo `for no key update` de la compra comprueba, en este orden:
   - `no_encontrada`;
   - `compra_cancelada`;
   - `solo_borrador_propio`: con `p_actor.restringido` (comprador), solo su borrador, la misma regla que `editar_compra`;
   - `pagos_cambio`: `pagos_revision` distinta;
   - `en_aprobacion`: etapa en propuesta o aprobación y **la compra ya tenía partes**; con cero partes se permite completar (§5, R-6);
   - `motivo_requerido`: compra no borrador sin motivo.

   Luego escribe con `compra_escribir_pagos`, sube `pagos_revision`, **no toca `revision`** y deja el evento `editar_pagos` (o `definir_pagos` si antes no había partes) con la foto de antes y la de después. Devuelve `{ ok, pagos_revision, accion }`.
4. **`marcar_pago_compra(p_pago uuid, p_pagos_revision integer, p_pagado boolean, p_fecha date, p_motivo text, p_actor jsonb) returns jsonb`**. Bloquea la compra de la parte y comprueba:
   - `pago_no_encontrado` y `pagos_cambio`;
   - `sin_permiso`: actor restringido;
   - `compra_cancelada`, solo al marcar;
   - `sin_oc_emitida`: compra en borrador, solo al marcar;
   - `ya_pagado` y `no_pagado`;
   - `fecha_invalida`: al marcar, `p_fecha` mayor que la fecha de Lima de hoy;
   - `motivo_requerido`: al desmarcar.

   Sube `pagos_revision` y deja el evento `marcar_pago` o `desmarcar_pago`, con `antes`/`despues` de esa parte y `linea_id` nulo.
5. **`crear_compra_con_pagos(p_compra jsonb, p_actor jsonb) returns jsonb`**: llama a `crear_compra(p_compra - 'pagos', p_actor)`. Si responde `ok`, escribe `p_compra->'pagos'` con `compra_escribir_pagos` y deja `definir_pagos`. Todo pasa en la misma transacción: si los pagos fallan, la excepción deshace también la compra. Si `crear_compra` responde `ok:false`, lo devuelve sin escribir nada.
6. **`importar_compra_con_pagos(p_compra jsonb, p_actor jsonb) returns jsonb`**: igual sobre `importar_compra`. Si `p_compra` no trae `pagos` (compra existente a la que solo se le agregan líneas), no toca los pagos. Si la compra ya existía, solo escribe cuando no tenía partes. La respuesta suma `pagos: "definidos" | "completados" | "sin_cambios" | "distintos" | "no_vienen"`. Con `distintos` no escribe nada: la pantalla avisa (§3.6).

*Por qué envoltorios y no reescribir `crear_compra` e `importar_compra`*: las dos son largas y ya se reemplazaron en la `0049`, la `0054` y la `0034`. Copiarlas otra vez arriesga perder un ajuste. Un envoltorio en plpgsql corre en la misma transacción que la función que llama, así que da la misma atomicidad sin tocar su cuerpo. Las funciones viejas siguen vivas: el código de antes del despliegue las sigue llamando sin pagos. La migración es **inocua** y se aplica antes del código.

*Lo que la base no garantiza y sí TS:* «al menos una parte» al crear (en la base no cabe sin un trigger diferido entre tablas), la modalidad admitida, el cuadre con el total y las reglas de proponer y emitir la OC. Es el mismo reparto que `sin_oc_vencido` y `fecha_compra_posterior` (08o): la base garantiza la forma y la auditoría; TS, las reglas de negocio.

### 2.5 Compras que ya existen

**No se inventa nada y no hay backfill.** Una compra sin ninguna parte es una compra **«Sin forma de pago»**. Es un estado derivado (`forma_pago.cuadre = "sin_forma_pago"`), sin columna ni fecha de corte: después de esta versión ninguna vía crea compras sin partes, así que toda compra sin partes es heredada (o se creó en la ventana entre la migración y el código).

| Situación de la compra heredada | Qué pasa | Cuándo se exige completarla |
|---|---|---|
| Borrador en negociación | Se edita como hoy. El detalle y Registro la marcan «Sin forma de pago» | **Al proponer** (`409 sin_forma_de_pago`) |
| Borrador en propuesta, aprobación JPA o SA | Su contenido sigue congelado, **salvo completar la forma de pago** (de cero a N partes) | **Al emitir la OC** (`409 sin_forma_de_pago`). Sin esta excepción habría que devolverla a negociación solo para escribir los pagos |
| Confirmada o recibida | Edita quien hoy edita una compra con OC (admin, planner y gerente, con motivo) | **Nunca se bloquea nada**: no se puede volver a emitir. La hoja la muestra en el aviso «Sin forma de pago» con su valor, para que el flujo de caja no parezca completo |
| Cancelada (desestimada o cancelada con OC) | No se edita | No se exige |

Ningún flujo de hoy se rompe: editar cabecera y líneas, recibir, cerrar, reprogramar, mover o partir y validar siguen igual. Solo **proponer** y **emitir la OC** ganan una condición nueva.

## 3. Contratos de API

Todas las respuestas van con `{ data }` (`ok()` de `src/lib/api/respuestas.ts`) y los errores con `errorConCodigo` o `errorConDetalle`. Los montos viajan como `number` con dos decimales y las fechas como `aaaa-mm-dd`.

### 3.1 Tipos comunes (`src/lib/compras/tipos.ts` y `tipos-api.ts`)

```ts
export const TIPOS_PAGO = ["adelanto", "contado", "credito"] as const;
export type TipoPago = (typeof TIPOS_PAGO)[number];
export const MODALIDADES_PAGO = ["adelanto", "contado", "credito", "adelanto_credito"] as const;
export const MAX_PARTES_PAGO = 24;
export const TOLERANCIA_CUADRE_PAGOS = 1;      // ±1.00 en la moneda de la compra
export const DIAS_CREDITO_LEJOS = 180;

type PagoApi = {
  id: string; tipo: TipoPago; parte: number; partes_del_tipo: number;   // «Crédito 2 de 3»
  fecha: string; monto: number; nota: string | null;
  pagado: { el: string; por_nombre: string | null; registrado_at: string } | null;
  estado: "pagado" | "vencido" | "por_pagar";    // vencido = sin pagar y fecha < hoy (Lima)
};
type FormaPagoApi = {
  modalidad: ModalidadPago | null;               // null = sin forma de pago
  partes: { adelanto: number; contado: number; credito: number };
  total_pagos: number;
  valor: number | null;                          // Σ (unidades − canceladas) × costo de las líneas activas, a 2 decimales
  valor_completo: boolean;                       // todas las líneas activas tienen costo
  cuadre: "cuadra" | "no_cuadra" | "sin_costo" | "sin_lineas" | "sin_forma_pago";
  diferencia: number | null;                     // total_pagos − valor, si se puede comparar
  avisos: AvisoPagoApi[];
};
type AvisoPagoApi = { codigo: CodigoAvisoPago; pago_id: string | null; texto: string };
```

`parteSchema` (zod, `esquemas.ts`): `strictObject({ id?: uuid, tipo: enum(TIPOS_PAGO), fecha: fechaSchema, monto: number > 0 y ≤ 100,000,000,000 con dos decimales a lo sumo, nota?: texto ≤ 120 })`. La fecha debe caer entre `2020-01-01` y hoy + 5 años. `partesSchema = array(parteSchema).min(1, "Indica la forma de pago.").max(24)` con `superRefine`: modalidad admitida (`modalidad_no_admitida`) e `id` sin repetir.

### 3.2 Compras: lo que cambia

| Ruta | Guard | Cambio |
|---|---|---|
| `POST /api/compras` | `requireUser` | `crearCompraSchema` suma **`pagos: partesSchema`** (obligatoria). Sin ella, `400` con «Indica la forma de pago.». Escribe con `crear_compra_con_pagos`. La respuesta suma `forma_pago` y los avisos de pago entre sus `avisos` |
| `GET /api/compras` | `requireUser` | Cada compra suma `forma_pago` (sin la lista `pagos`, para no engordar la lista). Filtro nuevo `?forma_pago=sin\|no_cuadra\|con_avisos` |
| `GET /api/compras/[id]` | `requireUser` | Suma `pagos: PagoApi[]`, `pagos_revision`, `forma_pago`, `puede.editar_pagos` y `puede.marcar_pagado` |
| `PATCH /api/compras/[id]` | `requireUser` | Si cambia la moneda y hay partes, el aviso `moneda_sin_conversion` dice también «Los pagos conservan sus cifras: revísalos» |
| `POST /api/compras/[id]/etapa` (`proponer`) | `requireUser` | `409 sin_forma_de_pago` o `409 pagos_no_cuadran`, comprobados en `puedeCambiarEtapa` después de `sin_lineas` y antes de `llegada_vencida`. `pagos_no_cuadran` lleva `detalle: { moneda, valor, total_pagos, diferencia }` |
| `POST /api/compras/[id]/confirmar` (emitir OC) | `requirePlanner` | Los mismos dos `409`, antes del RPC |
| `GET /api/compras/[id]/historial` | `requireUser` | Lista los eventos `definir_pagos`, `editar_pagos`, `marcar_pago` y `desmarcar_pago` con su resumen («Pagos: Crédito 1 de 2 · 15-mar-27 → 30-mar-27») |

`ACCIONES_EVENTO` suma las cuatro acciones nuevas.

### 3.3 `PUT /api/compras/[id]/pagos` (nueva): guardar la forma de pago

- **Guard:** `requireUser`. Se registra en `ESCRITURAS_ABIERTAS_A_COMPRADOR` (`tests/api.guards.analizador.ts`). El permiso fino es `puedeEditarPagos`.
- **Cuerpo:** `strictObject({ pagos_revision: int ≥ 0, pagos: partesSchema, motivo?: texto ≤ 300 })`.
- **Respuesta `200`:** `{ data: { compra_id, pagos_revision, pagos: PagoApi[], forma_pago: FormaPagoApi } }`.

| Código | HTTP | Cuándo |
|---|---|---|
| `datos_invalidos` / `modalidad_no_admitida` | 400 | zod |
| `sin_permiso` / `solo_borrador_propio` | 403 | `puedeEditarPagos` falso, o la base lo repite bajo candado |
| `no_encontrada` | 404 | |
| `pagos_cambio` | 409 | Otra persona guardó antes (ofrece recargar) |
| `compra_cancelada` | 409 | |
| `en_aprobacion` | 409 | En propuesta o aprobación, con partes ya guardadas |
| `motivo_requerido` | 409 | Compra con OC emitida sin motivo |
| `pagos_no_cuadran` | 409 | **Solo con OC emitida** y `valor_completo`: \|diferencia\| > 1.00. En borrador es aviso |
| `pago_pagado` | 409 | Se cambió o quitó una parte pagada (detalle: `pago_id`) |

### 3.4 `POST /api/compras/[id]/pagos/[pagoId]/pagado` (nueva): marcar o desmarcar pagado

- **Guard:** `requirePlanner` (admin, planner y gerente de compras).
- **Cuerpo:** unión discriminada `{ pagos_revision, pagado: true, fecha: aaaa-mm-dd }` | `{ pagos_revision, pagado: false, motivo: 1 a 300 }`.
- **Respuesta `200`:** `{ data: { pagos_revision, pago: PagoApi, forma_pago: FormaPagoApi } }`.
- **Errores:**
  - `400`: zod, o `fecha_invalida` (fecha futura).
  - `403`: el comprador lo recibe del guard.
  - `404 pago_no_encontrado`: también si la parte no es de esa compra.
  - `409`: `pagos_cambio`, `compra_cancelada`, `sin_oc_emitida`, `ya_pagado`, `no_pagado` o `motivo_requerido`.

### 3.5 `GET /api/compras/pagos` (nueva): la hoja

- **Guard:** `requireUser`, registrada en `LECTURAS_ABIERTAS_A_COMPRADOR` (decisión 578).
- **Consulta:** `?pagados=1` suma las partes pagadas de los últimos 12 meses; sin él, solo vienen las sin pagar. Los demás filtros se aplican en el navegador, como en Necesidades de compra.
- **Lee:** compras no canceladas con sus partes, líneas activas (costo, unidades y canceladas), meses de entrega y proveedor. Las partes pagadas de compras canceladas solo vienen con `pagados=1`.
- **Respuesta:**

```ts
{ data: {
  hoy: string;                                    // fecha de Lima
  tc_usd: { valor: number; version: number } | null;   // parametros_teoricos vigente
  pagos: PagoHojaApi[];
  sin_forma_pago: { compra_id: string; numero: string; numero_oc: string | null; etapa: EtapaCompra; firme: boolean;
                    proveedor: string; moneda: Moneda; valor: number | null; mia: boolean }[];
} }
type PagoHojaApi = PagoApi & {
  compra: { id: string; numero: string; numero_oc: string | null; etapa: EtapaCompra; firme: boolean; cancelada: boolean;
            moneda: Moneda; proveedor: { id: string; nombre: string; es_intercompany: boolean };
            comprador: string | null; mia: boolean; cuadre: FormaPagoApi["cuadre"] };
  mes: string;                                    // aaaa-mm de `fecha` (o de `pagado.el` si está pagada)
  avisos: CodigoAvisoPago[];
};
```

- `firme` = estado `confirmada` o `recibida` (`ESTADOS_QUE_CUENTAN`). Sin OC emitida = `ESTADOS_SIN_OC_EMITIDA`, el criterio de la 08o. `mia` es la misma regla que «Mis compras» del Registro: un filtro, no un permiso (decisión 28).
- **Errores:** los del guard y `500` de lectura.
- **Tamaño:** `datos` mide en la T0 cuántas partes habría con una compra media de 3. Si la respuesta pasa de 2 MB, `backend` agrega `?desde=aaaa-mm` antes de publicar (§8, riesgo 7).

### 3.6 `POST /api/compras/importar`: lo que cambia

- **Cuerpo:** `importarComprasSchema` suma `pagos: array(filaPagoImportacionSchema).max(20_000).default([])`, la hoja `PAGOS`. Cada fila lleva las celdas `proveedor`, `referencia`, `tipo`, `fecha`, `monto`, `nota` y `pagado_el`; `pagado_el` solo vale en la carga inicial y se ignora en la normal.
- **Lectura:**
  - `TIPO` acepta `ADELANTO`/`ANTICIPO`, `CONTADO` y `CREDITO`/`CRÉDITO`/`CUOTA`;
  - `FECHA` y `PAGADO_EL` se leen con `leerFecha`;
  - `MONTO` con el mismo lector numérico que `COSTO_UNITARIO`;
  - la clave es `(PROVEEDOR, REFERENCIA)` normalizada como la de las compras.
- **Compra nueva** (normal o carga inicial):
  - sin filas en `PAGOS` → la compra se omite con `sin_forma_de_pago`;
  - con filas inválidas → `pagos_invalidos`, con la fila de `PAGOS` y el motivo;
  - modalidad fuera de las cuatro → `modalidad_no_admitida`;
  - en la carga inicial, partes que no cuadran con el valor completo → `pagos_no_cuadran`;
  - en la normal, las que no cuadran pasan con aviso.
- **Compra que ya existe:**
  - sin partes guardadas → se completan (`pagos_completados`) con `guardar_pagos_compra` y el motivo «Importado de <archivo>» si la compra tiene OC. Si no hay líneas nuevas, se escribe sin llamar a `importar_compra`;
  - iguales a las guardadas → nada;
  - distintas → aviso `pagos_distintos` («edítalos en el detalle»), sin escribir. Mismo criterio que una línea `cambiada`.
- **Filas de `PAGOS` sin su compra** (ni en `COMPRAS` ni en la base): `pago_sin_compra`, en la lista de filas omitidas.
- **Reporte:** cada compra suma `forma_pago: { modalidad, partes, total, cuadre }`.
- **Escritura:** con `importar_compra_con_pagos`.
- **Ruta y guard:** los mismos.

## 4. Pantallas

### 4.1 Nueva compra (Registro › Nueva compra, los cuatro roles)

Una tarjeta nueva **«Forma de pago»**, después de «Líneas» y antes de guardar (el valor sale de las líneas).

| Elemento | Comportamiento |
|---|---|
| Recordatorio | Si el proveedor tiene `condiciones_pago`: «Condiciones del proveedor: …» en gris, como ayuda |
| Modalidad | Cuatro opciones grandes (`opciones-grandes.tsx`): Adelanto · Contado · Crédito · Adelanto + crédito. Elegirla crea las filas vacías de sus tipos. Cambiarla con filas llenas pide confirmar |
| «¿En cuántas cuotas?» | Con crédito, un contador de 1 a 24 que agrega o quita filas de crédito vacías. Con adelanto, otro igual («¿En cuántas partes el adelanto?»). Contado y adelanto solo: botón «+ Agregar parte» |
| Cada fila | Tipo (fijo, o lista de adelanto/crédito en la modalidad combinada), **Fecha probable** (fecha), **Monto** (número; acepta «30%» y lo convierte con el valor de la compra, si se conoce) y Nota (plegada). Botón «Quitar» |
| Pie de la tarjeta, fijo | «Valor de la compra: US$ 12,000.00 · Pagos: US$ 12,000.00 · Diferencia: 0.00», en verde si cuadra (±1.00) y en ámbar si no. Sin costo completo: «Valor sin calcular: N líneas sin costo». Botón «Completar con el saldo», que pone la diferencia en la fila con el foco |
| Validaciones | Sin partes: «Indica la forma de pago.». Monto vacío, 0 o negativo: «El monto debe ser mayor que 0.». Fecha vacía o fuera de rango. Combinada sin una de sus dos partes: «Adelanto + crédito necesita al menos un adelanto y un crédito.». El foco va al error (decisión de UX 10) |
| Avisos (no bloquean) | Los de §5.3, bajo cada fila |
| Celular (390 px) | Cada fila es una tarjeta apilada (tipo como `Badge`, fecha y monto a todo el ancho, objetivos de 44 px). El pie con la diferencia queda fijo abajo, encima del botón Guardar. Sin scroll horizontal |

### 4.2 Detalle de la compra (los cuatro roles ven; editan según `puede`)

- **Tarjeta «Forma de pago»**, debajo de los datos de cabecera:
  - modalidad en una línea («Crédito en 3 cuotas», «Adelanto + crédito: 1 + 2»);
  - tabla con Parte · Tipo · Fecha probable · Monto · Estado (`Por pagar`, `Vencido` en ámbar, `Pagado el 12-ene-27` en verde);
  - la línea del cuadre y los avisos.

  En el celular, la tabla pasa a tarjetas.
- **Sin forma de pago:** `Alert` de aviso con «Esta compra no tiene forma de pago. Complétala para que cuente en Pagos comprometidos.» y el botón «Completar forma de pago», si se puede.
- **[Editar forma de pago]** (`puede.editar_pagos`): abre un `Modal` con el mismo editor de §4.1. Las partes pagadas aparecen bloqueadas con «Pagada: desmárcala para cambiarla». Con OC emitida pide el motivo. En propuesta y aprobación no aparece, salvo para completar una heredada sin partes.
- **[Marcar pagado]** por parte (`puede.marcar_pagado`): diálogo con la fecha real (por defecto hoy, no futura). **[Desmarcar]** pide el motivo. El comprador no ve ninguno de los dos.
- **Historial:** los cuatro eventos nuevos, con antes y después.
- **Diálogo «Emitir OC»** (`dialogo-confirmar-compra.tsx`): resume la forma de pago y no deja confirmar sin partes o sin cuadre (muestra el `409` en el diálogo).
- **Correo a SA** (`correo-sa.ts`): suma la tabla de forma de pago, porque SA aprueba también el compromiso de pago (decisión 582).

### 4.3 Registro de compras

- Columna nueva **«Forma de pago»** (modalidad corta: «Crédito 3», «Adel. + créd. 1+2», «Contado»).
- Chips:
  - «Sin forma de pago», en tono de aviso;
  - «Pagos no cuadran»;
  - «Revisar fechas de pago», cuando hay avisos de fecha.
- En «Más filtros», el filtro **Forma de pago**: todas · sin forma de pago · no cuadra · con avisos, en la URL `forma_pago`.
- Las tarjetas del celular muestran la modalidad.

### 4.4 Importar compras

- **Plantilla:**
  - hoja nueva **`PAGOS`** con `PROVEEDOR`, `REFERENCIA`, `TIPO`, `FECHA`, `MONTO`, `NOTA` y, solo en la carga inicial, `PAGADO_EL`;
  - fila de ejemplo «Proveedor Norte · PO-2211 · ADELANTO · 2026-11-15 · 5700» y otra de crédito;
  - `FECHA` con formato de fecha y `MONTO` numérico;
  - `INSTRUCCIONES` suma una sección «Forma de pago» con las cuatro modalidades y una fila por columna.
- **Lectura:** el importador lee la hoja de compras que se elija y, además, la hoja llamada `PAGOS` (sin distinguir mayúsculas), si existe. Sin esa hoja, avisa antes de previsualizar: «El libro no trae la hoja PAGOS: las compras nuevas se omitirán».
- **Vista previa:**
  - cada compra muestra su forma de pago, o la omisión con su motivo y la fila de `PAGOS`;
  - las filas de `PAGOS` omitidas van en la misma tabla de filas omitidas, marcadas «Hoja PAGOS».
  - Corregir pagos en pantalla queda fuera (§7): se corrige el archivo.

### 4.5 Hoja nueva «Pagos comprometidos» (`/compras/pagos`)

**Menú:** Compras › «Pagos comprometidos», después de «Registro de compras», `ancho: "amplio"`, para los cuatro roles (`roles: TODOS` de la sección). Abre con `IntroPantalla` y la explicación plegable: qué cuenta, qué es firme, qué es vencido.

**Filtros** (`barra-filtros`, todos en la URL):
- búsqueda (proveedor, compra u OC);
- **Moneda** (USD · PEN · «Todo en soles (referencial)»);
- **Tipo** (chips múltiples: Adelanto, Contado, Crédito);
- **«Incluir compras sin OC emitida»** (interruptor, encendido por defecto, como el del Flujo y la 08o);
- «Mis compras»;
- «Incluir intercompany» (encendido);
- **Ventana** (6, 12 o 18 meses desde el mes actual; por defecto 12);
- «Mostrar pagados» (apagado).

«Quitar filtros» conserva la búsqueda.

**Moneda.** Nunca se suman montos de monedas distintas sin decirlo:
- **por defecto**, un bloque por moneda (primero el de más monto), cada uno con sus KPIs y su cuadro;
- **«Todo en soles (referencial)»** convierte el USD con el `tipo_cambio_usd` vigente de M15 y lo rotula «al TC teórico S/ 3.50 por US$ (versión N), referencial». Si no hay TC, la opción no aparece.

**KPIs** (por moneda):
- **Vencido sin pagar**: fecha anterior a hoy y sin marca de pagado; en ámbar;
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

Debajo va el **detalle por proveedor**, con las mismas columnas. Cada proveedor se despliega en sus compras (`C-000202 · OC 4601`, o `C-000201 · sin OC emitida · en negociación`) y cada compra en sus partes (tipo, parte, fecha, monto, avisos, enlace a la compra y [Marcar pagado] para quien puede).

- **Celdas:** el total; lo sin OC emitida va en el **tono claro del color del mes** (`--mes-N-claro` de la 08o) y entre paréntesis dentro de la celda: «12,000 (4,000 sin OC emitida)».
- **Columna «Vencido»:** en ámbar.
- **Pagados:** con «Mostrar pagados», las partes pagadas suman en el mes de su pago real en una fila aparte «Pagado», en gris y con ✓. No entran en los KPIs ni en «Total comprometido».
- **Encabezado y primera columna fijos** (`DataTable` con `encabezadoFijo` y `pie`).

**Aviso «Sin forma de pago»** (sobre el cuadro):

> «N compras no tienen forma de pago y no están en este cuadro: X con OC emitida (US$ … y S/ …) y Y sin OC emitida.» [Ver en Registro]

El enlace abre Registro con `forma_pago=sin`. Si son cero, no aparece.

**Celular (390 px):**
- los KPIs se apilan;
- en lugar del cuadro, **una tarjeta por mes** (primero «Vencido»), con el total, el desglose por tipo y los proveedores ordenados por monto (hasta 5, con «+N»);
- tocar un proveedor abre su detalle en una hoja inferior;
- sin scroll horizontal.

**Excel** (botón en la cabecera, los cuatro roles, generado en el navegador con SheetJS y `celdaSegura`):
- hoja `PAGOS`, una fila por parte: proveedor, compra, OC, etapa, firme o sin OC emitida, tipo, parte, fecha probable, mes, monto, moneda, estado, pagado el, avisos;
- hoja `POR_MES`, el cuadro por proveedor × mes de cada moneda;
- hoja `SIN_FORMA_DE_PAGO`;
- respeta los filtros y lo dice en la primera fila.

**Lo que ve cada rol:**
- **admin, planner y gerente de compras:** todo, más [Marcar pagado] y [Desmarcar];
- **comprador:** todo en lectura, y abre en «Mis compras» si tiene GM asignados.

## 5. Reglas de negocio

### 5.1 Permisos (puros, en `src/lib/compras/permisos.ts`)

- **`puedeEditarPagos(rol, compra, perfilId, tienePartes)`**:
  - cancelada: nadie;
  - en propuesta o aprobación: solo si **no tiene partes**, y entonces quien podría editarla en negociación (gestores o el comprador dueño);
  - en lo demás: `puedeEditarCompra` (gestores cualquiera; el comprador, solo su borrador).
- **`puedeMarcarPagado(rol, compra)`**: `esPlanner(rol)` y compra `confirmada` o `recibida` (decisión 576).
- **Ver** montos y fechas: los cuatro roles, igual que los costos de las compras (decisión 578).

### 5.2 Valor, cuadre y modalidad (puros, en `src/lib/compras/pagos.ts`)

- **Valor de la compra** = `Σ (unidades − unidades_canceladas) × costo_unitario` de las líneas activas, redondeado a 2 decimales. Se usan las unidades vigentes y no las originales: con saldo cerrado, al proveedor se le paga lo recibido. `valor_completo` = todas las líneas activas tienen costo.
- **Cuadre:**
  - sin partes: `sin_forma_pago`;
  - sin líneas activas: `sin_lineas`;
  - con alguna línea sin costo: `sin_costo` (no se compara);
  - si \|Σ montos − valor\| ≤ 1.00: `cuadra`;
  - si no: `no_cuadra`.
- **Dónde bloquea el cuadre:** al proponer, al emitir la OC, al guardar pagos con OC emitida y en la carga inicial. En los demás casos es un aviso: crear o editar un borrador, editar líneas (también con OC), cambiar la moneda.
- **Modalidad:** derivada del conjunto de tipos (§2.1); `null` sin partes.

### 5.3 Avisos de fecha (calculados al leer, nunca guardados)

Se calculan cada vez contra los meses de entrega **vigentes** de la compra. Por eso, si un embarque se mueve (fechas, reprogramar, Mover o partir), **las fechas de pago no cambian, pero el aviso aparece solo**. Llegada = meses de `compra_linea_entregas` de las líneas activas: primer mes `L1`, último `Ln`. Sin entregas no hay avisos de llegada.

| Código | Cuándo | Texto |
|---|---|---|
| `pago_en_pasado` | Sin pagar y `fecha < hoy` | «La fecha probable ya pasó: márcala como pagada o cámbiala.» |
| `pago_antes_de_compra` | `fecha < fecha_compra` | «Es anterior a la fecha de la compra.» |
| `adelanto_despues_de_llegada` | Adelanto con `fecha >` último día de `L1` | «Un adelanto se paga antes de que llegue la mercadería (llega en L1).» |
| `contado_lejos_de_llegada` | Contado fuera de [1.º del mes anterior a `L1`, último día del mes siguiente a `Ln`] | «El contado se paga al recibir: la mercadería llega entre L1 y Ln.» |
| `credito_lejos_de_llegada` | Crédito con `fecha >` último día de `Ln` + 180 días | «Queda a más de 180 días de la última llegada.» |
| `adelanto_despues_de_credito` | Algún adelanto posterior a algún crédito | «Hay un adelanto después de una cuota de crédito.» |
| `sin_oc_pago_vencido` | Compra sin OC emitida con una parte vencida | «La compra aún no tiene OC emitida y su pago del … ya pasó: cámbialo o avanza la compra.» |
| `pagos_no_cuadran` | `cuadre = no_cuadra` | «Los pagos suman X y la compra vale Y (diferencia Z).» |
| `costo_incompleto` | `cuadre = sin_costo` | «N líneas sin costo: no se puede comprobar que los pagos cuadren.» |

*Descartado:* avisar de un crédito **antes** de la llegada. En las importaciones el crédito suele contarse desde el BL o el zarpe y vence antes de que la mercadería entre al stock, así que el aviso saldría casi siempre y dejaría de leerse. *Descartado también:* comparar con las fechas del embarque (zarpe, arribo). Exige leer asignaciones por compra y daría avisos distintos según la parte asignada; con los meses de entrega basta para el nivel de precisión de un aviso.

### 5.4 Reglas con su prueba vitest

**Archivos:**
- `tests/compras.pagos.reglas.test.ts` (puras): R-1 a R-12;
- `tests/compras.pagos.handlers.test.ts` (rutas con Supabase simulado): R-13 a R-18;
- `tests/compras.pagos.importar.test.ts`: R-19 a R-21;
- `tests/pagos.hoja.test.ts` (agregación): R-22 a R-26;
- `tests/pagos.hoja.pantalla.test.ts`: R-27;
- `tests/api.guards.*`: las tres rutas nuevas en sus listas.

**Datos comunes:** hoy `2026-12-18`.
- `C-000201`: Proveedor Norte, USD, negociación, dueño C1; dos líneas de 500 u a US$ 12.00, valor 12,000.00; entregas en mar-2027.
- `C-000202`: Taller Sur, PEN, OC 4601, confirmada, valor S/ 8,000.00; entregas en ene-2027.
- `C-000203`: heredada, confirmada, sin partes.
- `C-000204`: aprobación JPA, sin partes.

| | Regla | Prueba |
|---|---|---|
| R-1 | **Modalidad derivada** | `{adelanto}` → `adelanto`; `{credito×3}` → `credito` con `partes.credito = 3`; `{adelanto, credito, credito}` → `adelanto_credito`; `{adelanto, contado}` → `modalidad_no_admitida`; `[]` → `null` |
| R-2 | **Al menos una parte** | `crearCompraSchema` sin `pagos` o con `[]` falla con «Indica la forma de pago.»; con 25 partes falla |
| R-3 | **Monto > 0 con dos decimales** | 0, −5 y 10.005 fallan; 0.01 pasa |
| R-4 | **Orden estable** | Partes cargadas como `[crédito 30-abr, adelanto 15-ene, crédito 31-mar]` se leen `[adelanto 15-ene (1/1), crédito 31-mar (1/2), crédito 30-abr (2/2)]`; dos partes con la misma fecha se ordenan por tipo y después por `created_at` |
| R-5 | **Cuadre** | `C-000201` con 3,600 + 8,400 → `cuadra`; con 3,600 + 8,399.50 → `cuadra` (dif. −0.50); con 3,600 + 8,000 → `no_cuadra` (dif. −400); con una línea sin costo → `sin_costo`; sin líneas activas → `sin_lineas`; con saldo cerrado de 200 u el valor baja a 9,600 |
| R-6 | **Permisos de edición** | C1 edita los pagos de `C-000201`; C2 no (`solo_borrador_propio`). En `C-000204` (aprobación, sin partes) P y el dueño pueden completar; con partes ya guardadas, `en_aprobacion`. Una cancelada: nadie. En `C-000202`, P con motivo sí y C1 no |
| R-7 | **Marcar pagado** | P marca el crédito de `C-000202` con fecha de hoy; con fecha futura, `fecha_invalida`; en `C-000201` (borrador), `sin_oc_emitida`; C1 recibe `403`; marcar dos veces, `ya_pagado`; desmarcar sin motivo, `motivo_requerido` |
| R-8 | **Parte pagada inmutable** | Guardar `C-000202` cambiando el monto de una parte pagada, o sin ella, da `pago_pagado`; cambiar las otras partes, sí |
| R-9 | **Proponer exige forma de pago** | Proponer una negociación sin partes → `sin_forma_de_pago`; con partes que no cuadran y costo completo → `pagos_no_cuadran` con el detalle; con `sin_costo` → pasa. `sin_lineas` sigue teniendo precedencia |
| R-10 | **Emitir la OC exige forma de pago** | `C-000204` en Aprobación SA sin partes → `409 sin_forma_de_pago` sin llamar al RPC; completada y cuadrada → ok |
| R-11 | **Avisos de fecha** | Para `C-000201` (llegada mar-2027): adelanto 15-abr-2027 → `adelanto_despues_de_llegada`; contado 10-may-2027 → `contado_lejos_de_llegada`; crédito 30-nov-2027 → `credito_lejos_de_llegada`; crédito 30-abr-2027 → ninguno; adelanto 01-dic-2026 sin pagar → `pago_en_pasado` y `sin_oc_pago_vencido` |
| R-12 | **El embarque se mueve y el aviso sigue** | Mover las entregas de `C-000201` de mar-2027 a jun-2027 no cambia ninguna fecha de pago. Un contado del 20-mar-2027 pasa a tener `contado_lejos_de_llegada` |
| R-13 | **Crear atómico** | `POST /api/compras` llama a `crear_compra_con_pagos` con `pagos` dentro de `p_compra`; si la RPC lanza `CP001`, responde el error y no queda compra (simulado) |
| R-14 | **Editar no sube `revision`** | `PUT …/pagos` en `C-000202` sube `pagos_revision` y deja `revision` igual. La huella de contenido del embarque de `C-000202` (08f/08o) no cambia |
| R-15 | **Concurrencia** | Dos `PUT` con el mismo `pagos_revision`: el segundo, `409 pagos_cambio` |
| R-16 | **Motivo con OC** | `PUT` en `C-000202` sin motivo → `motivo_requerido`; con motivo → ok y evento `editar_pagos` con `antes`, `despues` y `motivo` |
| R-17 | **Heredadas no rompen nada** | En `C-000203`: editar una línea, recibir, cerrar llegadas, reprogramar y Mover o partir responden igual que en `0.39.1`. `GET` la marca `sin_forma_pago` |
| R-18 | **Moneda** | Cambiar la moneda de `C-000201` con partes devuelve `moneda_sin_conversion` con la frase de pagos, y las partes conservan sus cifras |
| R-19 | **Importador, compra nueva** | Sin filas en `PAGOS` → `sin_forma_de_pago`; con `TIPO = CUOTA` → crédito; con `FECHA` inválida → `pagos_invalidos` con la fila; carga inicial que no cuadra → `pagos_no_cuadran`; importación normal que no cuadra → importa con aviso |
| R-20 | **Importador, compra existente** | `C-000203` (sin partes) en el archivo, sin líneas nuevas y con `PAGOS` → `pagos_completados`, motivo «Importado de <archivo>»; una compra con partes iguales → nada; con partes distintas → `pagos_distintos` sin escribir |
| R-21 | **Filas huérfanas** | Una fila de `PAGOS` cuya `(PROVEEDOR, REFERENCIA)` no está en `COMPRAS` ni en la base → `pago_sin_compra` |
| R-22 | **Firme y sin OC emitida separados** | En la hoja, el crédito de `C-000202` es firme y las partes de `C-000201` son sin OC emitida. Con el interruptor apagado, `C-000201` desaparece de KPIs y cuadro |
| R-23 | **Vencido** | Una parte sin pagar del 01-dic-2026 va a «Vencido» y no a dic-26; una del 20-dic-2026 va a dic-26 y suma en «Este mes»; una pagada no suma en ninguno |
| R-24 | **Monedas** | USD y PEN no se suman; «Todo en soles» con TC 3.5 da `12,000 × 3.5 + 8,000`; sin TC, la opción no está |
| R-25 | **Sin forma de pago** | `C-000203` no aparece en el cuadro y sí en `sin_forma_pago`, con su valor y `firme = true` |
| R-26 | **Canceladas** | Una compra cancelada sin partes pagadas no aparece; con una pagada, solo con `pagados=1`, en «Pagado» y con «Compra cancelada» |
| R-27 | **Pantalla** | `textoCelda` → «12,000 (4,000 sin OC emitida)»; `tarjetasMes` en el celular ordena «Vencido» primero; el Excel lleva las tres hojas y `celdaSegura` neutraliza un proveedor que empieza con `=` |

## 6. Criterios de aceptación / hito BK (los redacta `documentador` en el checklist)

1. **Nueva compra (PC):** como C1, creo una compra de Proveedor Norte en USD con dos líneas con costo. Sin forma de pago, Guardar me lleva a «Indica la forma de pago.». Elijo «Adelanto + crédito», adelanto 30% (se convierte a monto), dos cuotas de crédito con fechas escritas a mano y «Completar con el saldo» en la última. El pie dice «Diferencia: 0.00». Guardo.
2. **Nueva compra (celular, 390 px):** repito con «Crédito» en 3 cuotas. Las filas son tarjetas y la diferencia queda visible abajo, sin scroll horizontal.
3. **Fechas desordenadas:** escribo las cuotas en desorden y el detalle las muestra ordenadas, como «Crédito 1 de 3», «2 de 3» y «3 de 3».
4. **Avisos:** pongo un adelanto después del mes de llegada y veo el aviso sin que se bloquee el guardado. Muevo el embarque de la compra a un mes posterior: la fecha de pago no cambia y aparece «Revisar fechas de pago».
5. **Proponer:** una compra heredada en negociación sin forma de pago no se deja proponer y dice por qué; la completo y ya se propone. Con pagos que no cuadran, tampoco.
6. **En aprobación:** en una heredada en aprobación aparece «Completar forma de pago», y en una que ya tiene partes no aparece «Editar».
7. **Emitir la OC:** el diálogo muestra la forma de pago; sin ella, no deja emitir.
8. **Con OC emitida:** como planner, cambio la fecha de una cuota de una compra confirmada. Me pide el motivo y el historial muestra antes y después. La validación del embarque de esa compra **sigue vigente**.
9. **Marcar pagado:** como planner marco una parte pagada con la fecha de ayer y ya no la puedo editar sin desmarcarla (con motivo). Como comprador no veo ni [Marcar pagado] ni [Desmarcar].
10. **Registro:** el chip «Sin forma de pago» lista las compras heredadas; el filtro viaja en la URL.
11. **Importar:** descargo la plantilla y trae la hoja `PAGOS`. Un archivo con una compra sin filas en `PAGOS` la omite con «Sin forma de pago». Al reimportar una heredada con su forma de pago, se completa.
12. **Pagos comprometidos (PC):** el menú muestra la hoja a los cuatro roles. Veo un bloque por moneda, con KPIs, «Vencido» en ámbar, el cuadro por tipo y mes y el detalle por proveedor. Lo sin OC emitida va en tono claro con «(N sin OC emitida)»; al apagar el interruptor, desaparece. «Todo en soles» dice el TC y que es referencial.
13. **Pagos comprometidos (celular):** una tarjeta por mes, primero «Vencido»; tocar un proveedor abre su detalle.
14. **Aviso de heredadas:** la hoja dice cuántas compras no tienen forma de pago y su valor, y el enlace abre Registro filtrado.
15. **Excel:** descargo el Excel de la hoja con sus tres hojas y con los filtros aplicados.
16. Pasan `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`. `seguridad`, sin críticos ni altos; `pruebas`, en VERDE. El pie del menú dice `0.40.0 · Pagos`.

## 7. Fuera de alcance

- **Pagos reales y conciliación:** monto pagado distinto del comprometido, pagos parciales de una parte, comprobantes, facturas, retenciones o detracciones. «Pagado» es una marca con fecha, todo o nada (decisión 576).
- **Otra moneda por parte** y diferencia de cambio. El TC de la hoja es el teórico de M15 y solo sirve de referencia.
- **Calcular fechas** desde hitos (zarpe + 60 días) o mover fechas con el embarque. Javier lo descartó; solo hay avisos.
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
| Pago con fecha en el pasado | Se acepta con el aviso `pago_en_pasado`. En la hoja va a «Vencido» hasta que alguien lo marque pagado o cambie la fecha. En la carga inicial, `PAGADO_EL` lo registra pagado al importar (solo el admin) |
| Fechas desordenadas | Se aceptan en cualquier orden y se leen ordenadas (R-4). Un adelanto posterior a un crédito da aviso, no error |
| Monto 0 o negativo | `400` en zod y `check (monto > 0)` en la base |
| Dos partes iguales (mismo tipo, fecha y monto) | Se aceptan: pueden ser dos facturas |
| Compra anulada (desestimada o cancelada con OC) | Sus partes quedan como historial, no se editan y salen de la hoja. Las ya pagadas se ven solo con «Mostrar pagados», con «Compra cancelada». Cancelar no se bloquea por tener partes pagadas; el diálogo avisa «Tiene N pagos marcados como pagados» |
| Recibida con saldo cerrado | El valor baja (unidades − canceladas) y, si las partes exceden, sale `pagos_no_cuadran`. No bloquea: ya tiene OC |
| Borrador sin líneas (se quitaron todas) | Conserva sus partes; `cuadre = sin_lineas` y sin avisos de llegada. Sigue en la hoja, sin OC emitida. Proponer ya respondía `sin_lineas` |
| Líneas sin costo | `sin_costo`: no se compara ni bloquea, y sale el aviso `costo_incompleto`. Exigir costo para emitir la OC queda fuera (pregunta 5) |
| Editar unidades o costo después de fijar los pagos | Se permite (también con OC y motivo). Si deja de cuadrar, sale el aviso y el chip; con OC, el siguiente guardado de pagos debe cuadrar |
| Cambiar la moneda de la compra | Las partes conservan las cifras y sale el aviso `moneda_sin_conversion` (R-18) |
| Mover o partir (08m), reprogramar, cambiar fechas del embarque | No tocan los pagos; los avisos se recalculan (R-12) |
| Compra intercompany | Igual que las demás (pregunta 4). La hoja permite excluirlas |
| Ventana de despliegue (migración aplicada, código viejo) | El código viejo crea compras sin partes, que quedan como heredadas. Inocuo |

### 8.2 Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| 1 | Las heredadas en negociación y aprobación se frenan al proponer o al emitir | El aviso y el botón «Completar» en el detalle. La excepción de aprobación evita devolverlas a negociación. `datos` cuenta en la T0 cuántas hay por etapa, para que Javier sepa el tamaño |
| 2 | El flujo de caja parece completo sin estarlo (heredadas confirmadas sin partes) | Aviso fijo en la hoja con cantidad y valor, y en el Excel la hoja `SIN_FORMA_DE_PAGO` |
| 3 | «Vencido sin pagar» se infla porque nadie marca los pagos | El rótulo dice «sin marcar como pagado», no «deuda». Marcar es de admin, planner y gerente. Si después del hito no se usa, se puede dejar la hoja solo con lo futuro |
| 4 | Sumar USD y PEN por error | Bloques separados por defecto; la conversión solo con la opción explícita y rotulada como referencial |
| 5 | Cuadre imposible por costos que faltan | `sin_costo` no bloquea; el aviso lo hace visible |
| 6 | Un cambio futuro de firma de `crear_compra` o `importar_compra` rompe los envoltorios | Llaman por nombre con `(jsonb, jsonb)`. `scripts/humo-0035.sql` (o su sucesor) verifica que existan; una prueba de `datos` lo deja escrito |
| 7 | La hoja lee todas las compras no canceladas con líneas | T0 mide el volumen. La lectura reutiliza las consultas del Registro sin recepciones. Por encima de 2 MB, `?desde=` |
| 8 | Exposición de montos al comprador | Hoy ya ve costos y totales de todas las compras; la hoja no agrega datos que no vea (decisión 578). Si Javier lo quiere restringir, es un cambio de guard (pregunta 3) |
| 9 | Carrera entre proponer o emitir y una edición de pagos | El cuadre se comprueba en TS antes del RPC, como `sin_oc_vencido`. En propuesta y aprobación la base rechaza editar partes ya guardadas, así que la ventana se reduce a la última edición en negociación |

## 9. Inventario por agente

**T0 · `datos`** (opus, solo lectura en `vector-two`). Mide:
- compras no canceladas por estado, etapa y moneda;
- cuántas tienen alguna línea activa sin costo;
- borradores sin líneas activas;
- compras intercompany;
- reparto del valor por moneda.

Las cifras van a la cabecera de la ficha y a §8.

**T1 · `datos`:** `supabase/migrations/0065_forma_de_pago.sql` (marcador `08P1`, idempotente, sin `DROP`). Lleva:
- `compra_pagos` con sus índices, trigger, RLS y privilegios;
- `compras.pagos_revision`;
- las seis funciones de §2.4, con `revoke`, `grant` y `comment on`.

Además:
- humo: que existan las funciones y que `crear_compra_con_pagos` deshaga la compra si los pagos fallan (en una transacción con `rollback`);
- tipos regenerados en `database.types.ts`;
- se aplica con el MCP a `vector-two` antes del código.

**T2 · `backend`** (opus):
- `tipos.ts`: `TIPOS_PAGO`, `MODALIDADES_PAGO`, límites y las acciones de evento;
- `tipos-api.ts`: `PagoApi`, `FormaPagoApi`, `PagoHojaApi`, los códigos de error y los mensajes;
- `esquemas.ts`: `parteSchema`, `partesSchema`, `guardarPagosSchema`, `marcarPagoSchema`, `filaPagoImportacionSchema`, `crearCompraSchema` e `importarComprasSchema`;
- `src/lib/compras/pagos.ts` (puro): modalidad, valor, cuadre, avisos, orden y resumen de evento;
- `permisos.ts`: `puedeEditarPagos`, `puedeMarcarPagado` y `puede`;
- `etapas.ts` y `captura.ts`: las condiciones de proponer y emitir;
- `servicio.ts`: lectura de partes en detalle, lista y filtro; crear con pagos; guardar y marcar;
- `importar.ts` y `correcciones-importar.ts`: hoja `PAGOS`, clasificación y omisiones;
- `correo-sa.ts`: el bloque de forma de pago;
- `src/lib/pagos/servicio.ts`: la lectura de la hoja;
- rutas nuevas:
  - `src/app/api/compras/[id]/pagos/route.ts` (PUT);
  - `src/app/api/compras/[id]/pagos/[pagoId]/pagado/route.ts` (POST);
  - `src/app/api/compras/pagos/route.ts` (GET);
- listas de `tests/api.guards.analizador.ts`;
- pruebas: R-1 a R-21.

**T3 · `frontend`** (opus, en paralelo sobre los tipos de T2):
- `editor-pagos.tsx` (nuevo; compartido por Nueva compra y el modal del detalle) y `vista-pagos.ts` (puro);
- `nueva-compra.tsx`, `detalle-compra.tsx` y `dialogo-confirmar-compra.tsx`;
- `lista-compras.tsx` y `barra-filtros-compras.tsx`;
- `plantilla-compras.ts`, `guia-importar.ts`, `use-importar-compras.ts` e `importar-compras.tsx` (lectura de la hoja `PAGOS` y vista previa);
- `src/app/(app)/compras/pagos/` (página, `loading.tsx`, filtros, KPIs, cuadro, tarjetas del celular);
- `src/lib/pagos/vista.ts` (agregación pura) y `src/lib/pagos/excel.ts`;
- entrada en `src/lib/nav.ts`;
- prueba R-22 a R-27; 390 px sin scroll horizontal.

**T4 · `qa`.**

**T5 · `seguridad`** (sonnet). Revisa:
- que el comprador no pueda marcar pagado ni editar pagos ajenos o de compras con OC por ninguna vía (ruta, importador o envoltorio);
- `celdaSegura` en el Excel;
- que los envoltorios no amplíen privilegios.

**T6 · `pruebas`** (haiku).

**T7 · `documentador`:**
- checklist BK y CHANGELOG;
- decisiones 570 a 584;
- `docs/PLAN.md` (tabla de §4 y registro de migraciones con la `0065`);
- nota de una línea en 08g, 08h y 08n;
- `APP_VERSION = "0.40.0 · Pagos"`.

## 10. Decisiones (provisionales, 570 a 584; Javier puede vetar cualquiera)

- **570 · La forma de pago es una lista de partes con tipo, fecha probable y monto; la modalidad se deriva.** Los tipos son adelanto (antes de la llegada), contado (al recibir o facturar) y crédito (después). Se admiten las cuatro modalidades de Javier: adelanto, contado, crédito y adelanto + crédito, con una o más partes de cada tipo. Ampliar la lista no pide migración. *Descartado:* columnas fijas de modalidad y cuotas en `compras`, y guardar la modalidad aparte (podría contradecir a las partes).
- **571 · Obligatoria desde el borrador; las heredadas quedan «Sin forma de pago» sin inventar datos.** Todas las vías de alta exigen al menos una parte: formulario, importador normal y carga inicial. Una compra sin partes es heredada; se le exige completarla **al proponer** y **al emitir la OC**, y en propuesta o aprobación se puede completar aunque el contenido esté congelado. Las confirmadas sin partes no se bloquean: la hoja las muestra aparte. *Descartado:* bloquear cualquier edición de una heredada (rompe flujos que funcionan) y una fecha de corte (la ausencia de partes basta).
- **572 · Montos en la moneda de la compra y cuadre de ±1.00 contra el valor vigente.** El valor es Σ (unidades − canceladas) × costo de las líneas activas. El cuadre bloquea al proponer, al emitir la OC, al guardar pagos con OC emitida y en la carga inicial; en lo demás es un aviso. Sin costo completo no se compara. La pantalla ofrece «Completar con el saldo» y acepta porcentajes. *Descartado:* tolerancia porcentual (con montos grandes deja pasar diferencias reales) y exigir cuadre en el borrador (en negociación los costos cambian).
- **573 · Fechas a mano que nunca se mueven solas; avisos calculados al leer contra los meses de entrega.** Hay siete avisos de fecha y dos de cuadre (§5.3). Mover un embarque cambia los avisos, no las fechas. *Descartado:* avisar de un crédito anterior a la llegada (en importación es lo normal) y comparar con los hitos del embarque.
- **574 · Concurrencia propia: `compras.pagos_revision`.** Editar o marcar pagos no sube `revision`, así que no desactualiza la validación de embarques (huella de 08f/08o) ni choca con quien edita líneas. Es el mismo criterio que la OC (08b-1b) y las fotos (88).
- **575 · Quién edita y cómo se audita.** Editan las mismas personas que la cabecera (`puedeEditarCompra`, 237). La compra está congelada en propuesta y aprobación salvo para completar una heredada, y con OC emitida hace falta motivo. Cada cambio deja en `compra_eventos` `definir_pagos`, `editar_pagos`, `marcar_pago` o `desmarcar_pago`, con la foto de antes y la de después.
- **576 · Marcar pagado, mínimo.** Lo hacen admin, planner y gerente de compras, solo en compras con OC emitida. Lleva la fecha real (no futura) y es todo o nada por parte. Una parte pagada no se cambia ni se quita, y desmarcarla pide motivo. Sin esta marca la hoja no puede separar lo vencido sin pagar de lo futuro.
- **577 · Hoja «Pagos comprometidos» en `/compras/pagos`.**
  - Cuadro por tipo y mes y detalle por proveedor › compra › parte.
  - Columna «Vencido» y «Más adelante».
  - Firme vs sin OC emitida con el criterio y el tono claro de la 08o (560, 561), con el interruptor encendido por defecto.
  - Un bloque por moneda y la opción «Todo en soles» con el TC teórico vigente de M15, rotulada como referencial (267).
  - Aviso de las compras sin forma de pago, Excel de tres hojas y tarjetas por mes en el celular.
- **578 · Quién ve montos y fechas de pago: los cuatro roles**, igual que los costos y totales de las compras hoy (`GET /api/compras` con `requireUser`). El Excel de la hoja también es de los cuatro: la 510 solo restringe el directorio de Proveedores, por sus contactos, y esta hoja no los lleva.
- **579 · Importador: hoja `PAGOS`, una fila por parte, con la clave `(PROVEEDOR, REFERENCIA)`.**
  - Una compra nueva sin partes se omite.
  - Reimportar completa una heredada sin partes y avisa `pagos_distintos` si no coinciden.
  - `PAGADO_EL` solo en la carga inicial.
  - *Descartado:* una columna `PAGOS` con texto compacto en cada fila de `COMPRAS`, porque obliga a escribir fechas y montos dentro de una celda de texto, el problema que la 08n acaba de resolver con `ENTREGAS`.
- **580 · Mover o partir (08m), reprogramar y las fechas del embarque no tocan los pagos.** Ninguna de esas acciones parte una compra ni cambia su valor; solo cambian los avisos.
- **581 · Escritura atómica con envoltorios** (`crear_compra_con_pagos`, `importar_compra_con_pagos`), sin reescribir `crear_compra` ni `importar_compra`. La migración es inocua y se aplica antes del código.
- **582 · El diálogo de emitir la OC y el correo a SA muestran la forma de pago**, porque la aprobación también aprueba el compromiso de pago.
- **583 · Versión `0.40.0 · Pagos`** (menor: tabla, rutas y pantalla nuevas), migración `0065` (marcador `08P1`), hito BK, commits `M8:`.
- **584 · Reservada** para incorporar la revisión independiente del `arquitecto-revisor`.

## 11. Preguntas abiertas para Javier (cada una con la opción recomendada)

1. **¿Existe «adelanto + saldo al recibir» (adelanto + contado)?** Es frecuente (por ejemplo, 30% al pedir y 70% contra entrega) y no está en tu lista. *Recomendado:* **sí, admitirla como quinta modalidad**. Es una regla de zod, sin migración. Si no respondes, se construye con tus cuatro.
2. **¿El importador omite la compra nueva que no trae forma de pago, o la importa marcada «Sin forma de pago»?** *Recomendado:* **omitirla**, para que la regla «obligatoria desde el borrador» no tenga una puerta trasera. El costo es que hay que agregar la hoja `PAGOS` a los archivos que ya se usan.
3. **¿Quién ve la hoja «Pagos comprometidos» y su Excel?** *Recomendado:* **los cuatro roles**, porque el comprador ya ve costos y totales de todas las compras. *Alternativa:* solo admin, planner y gerente: cambia el guard de la ruta de lectura y oculta el menú al comprador, sin tocar el resto.
4. **¿Las compras intercompany también llevan forma de pago obligatoria?** *Recomendado:* **sí**: también se pagan, y la hoja permite excluirlas con un interruptor. *Alternativa:* exentas, sin partes y fuera de la hoja.
5. **¿Exigir costo en todas las líneas para emitir la OC?** Sin costo, el cuadre de los pagos no se puede comprobar. *Recomendado:* **no, en esta versión**: hoy se emite sin costo, y cambiarlo es otra regla; queda el aviso `costo_incompleto`.
6. **¿El comprador puede cambiar las fechas de pago de su compra después de emitida la OC?** *Recomendado:* **no**, igual que el resto de una compra con OC (237). Las cambian admin, planner y gerente, con motivo.
7. **¿Hace falta marcar «pagado», o la hoja muestra solo fechas, sin distinguir lo pagado?** *Recomendado:* **sí, la marca mínima** de la decisión 576. Sin ella, todo lo pasado parece vencido y la hoja no sirve para saber qué falta pagar. ¿Quién la marcaría en la práctica? Si es alguien de finanzas sin usuario, habría que darle un rol (fuera de esta ficha).

**Valores por defecto que conviene vetar si no sirven** (se construyen así si no hay respuesta):
- tolerancia del cuadre de ±1.00 en la moneda de la compra;
- aviso de crédito a más de 180 días de la última llegada;
- ventana de la hoja de 12 meses;
- «Mostrar pagados» trae solo los últimos 12 meses;
- marcar pagado solo con OC emitida.

## 12. Respuestas de Javier (2026-12-18)

Estas respuestas mandan sobre cualquier decisión provisional de §10 o pregunta de §11 que las contradiga.

1. **Adelanto + contado: se acepta.** Combinaciones válidas: adelanto; contado; crédito; adelanto + contado; adelanto + crédito. Cada tipo puede ir en una o varias partes.
2. **«Pagado»: sí, y lo marcan admin, planner, gerente y también el comprador.** Se marca con la fecha real (no futura). Una parte pagada no se edita y desmarcarla pide motivo; todo queda en `compra_eventos`.
3. **Quién ve la hoja y su Excel: los cuatro roles.**
4. **Importador: una compra nueva sin forma de pago se importa igual, marcada «Sin forma de pago», y la pantalla pide completarla.** Esto cambia la decisión 579, que proponía omitirla:
   - el resumen del importador avisa qué compras quedaron sin forma de pago, con enlace para completarlas;
   - la compra no se puede proponer ni emitir OC hasta completarla (571).
5. **Las demás preguntas de §11 toman la opción recomendada:**
   - las compras intercompany también llevan forma de pago, con un interruptor en la hoja para excluirlas;
   - no se exige costo en todas las líneas para emitir la OC, pero se muestra el aviso `costo_incompleto`;
   - el comprador no cambia fechas de pago una vez emitida la OC; sí puede marcar pagado, según el punto 2.
