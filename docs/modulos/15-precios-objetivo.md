# M15 · Precios objetivo de compra por GML × agrupación de marca, en cinco orígenes, y parámetros teóricos

> **Estado: construida en `0.25.0 · M15` (2026-12-07); la migración `0052` está por aplicar en Vector2 antes de publicar el código.** El código lee y escribe las tres tablas de la `0052`, así que sin ella todas las rutas de M15 fallarían: primero la migración, después el despliegue. Falta la puerta técnica completa (§6: auditoría de `seguridad` y `pruebas`) y el hito con Javier, que es la sección **AC** de `docs/pruebas/cowork-checklist.md`. Lo construido se aparta de esta especificación en los puntos de §13; donde §13 y el resto de la ficha discrepan, manda §13.
>
> *Historia de la ficha:* especificada el 2026-12-05; ajustada el 2026-12-07 con las respuestas de Javier y la revisión independiente del `arquitecto-revisor` (opus), que cambiaron el diseño (un factor de importación por origen, cinco orígenes con moneda fija y el origen de una compra según el país del proveedor). De la revisión se incorporaron B1, I1 a I10 y los menores (trazabilidad en §12). Las preguntas de §11 no bloqueaban y se construyó con la recomendación de cada una.
>
> - **Id: M15**, módulo nuevo. No es una entrega de M8: es un maestro propio que leen después Compras (la alerta de la E2 de esta ficha, §7) y las Proformas de 08c E2. Por eso no toma letra de M8 (`08h`), igual que M13 Intercompany, que también es un maestro que lee M8.
> - **Migración: `0052_precios_objetivo.sql`**, la siguiente libre después de la `0051` (decisión 48). Humo: `scripts/humo-0052.sql` (92 comprobaciones); concurrencia: `scripts/integracion-0052.ts` (22 comprobaciones). Las dos en verde contra la base local.
> - **Versión: `0.25.0 · M15`**, la siguiente menor libre después de la `0.24.1 · M8 e`, porque trae migración y pantalla nuevas (regla de 08b-1b, PLAN §5).
> - **Decisiones: 263 a 274** (§9), registradas en `DECISIONES.md`. La 262 ya existía («recibir no mueve el stock»).
> - Commits `M15:`. Sin datos reales en pruebas ni en el humo: GML sintéticos (HOMBRE · URBANO · DENIM, MUJER · CASUAL · BLUSAS), agrupaciones de la semilla de M2 (ULTRA LOW, RECONOCIDO), planner P, comprador C, admin A, proveedores «Proveedor Norte» y «Taller Lima Centro».
> - Convención de números: en el texto, la coma decimal de Javier (1,3; 3,5). En pantalla y en los ejemplos de pantalla, el formato `es-PE` de Vector2 (`1.30`, `S/ 99.90`), como el resto del sistema (`src/lib/formato.ts`).

## 0. Punto de partida (verificado en el repo y en la base el 2026-12-07)

**Pedido de Javier (2026-12-05), literal.** «Lo que necesito como una nueva sección es definir un PVP máximo y un PVP mínimo, marcaje y por tanto precio objetivo de compra en Perú, USA y Europa para cada GML - agrupación de marca. Un mantenimiento para definir factor de importación teórico (1.3). Y tipo de cambio teórico de dólares (3.5) y euros (4.1).»

**Respuestas de Javier (2026-12-05), que mandan sobre el pedido inicial:**

- **Factor de importación por origen:** Perú (local) 1; Panamá 1,25; USA 1,35; Europa 1,30; Asia 1,30.
- **Monedas fijas:** USA, Panamá y Asia en dólares (TC 3,5); solo Europa en euros (TC 4,1); Perú en soles.
- **Origen de una compra:** sale del país del proveedor, con Asia y Europa como bloques de países.
- **La tabla muestra el objetivo en los cinco orígenes.**

| Pieza | Qué hay hoy |
|---|---|
| GML | `genero_mundo_linea` (M1): **590 GML vigentes** (nodo, género, mundo y línea activos: `nodoVigente`, regla 13 de M1). `nivel_planificacion` GML o GMLE no cambia nada aquí: el precio objetivo es por GML |
| Agrupación de marca | `agrupaciones_marca` (M2): semilla de 5 (ULTRA LOW, MID VALUE, VALOR, RECONOCIDO, PREMIUM), editable. Las marcas tienen `agrupacion_marca_id` obligatoria; en los conjuntos manda la cabeza (`marcas_unidad`, 02b) |
| Combinaciones | 590 × 5 = **2 950** combinaciones vigentes; **1 606 pares** GML × agrupación con unidades en el horizonte de la cerrada que usa Flujo |
| GML × agrupación como unidad | Ya es la fila de M7 (`proyeccion_filas.gml_id` + `agrupacion_marca_id`, con los meses en `proyeccion_fila_anios.meses`) y la de Huecos y Flujo de M8. Las líneas de compra llevan `genero_mundo_linea_id`, `marca_id` y `agrupacion_marca_id` (0025) |
| Costo de compra | `compra_lineas.costo_unitario numeric(12,4)` en la moneda de la compra. `compras.moneda` es catálogo zod `PEN \| USD`, sin `EUR`. El costo es siempre FOB (decisión 102) |
| País del proveedor | `proveedores.pais`: texto validado contra `PAISES` (`src/lib/proveedores/paises.ts`, 56 países más «Otro»); puede estar vacío (6 proveedores de la carga C1 quedaron sin país, PLAN §7). Hay **37 compras de proveedores de Estados Unidos registradas en PEN** que probablemente están en dólares (§11, pregunta 3) |
| Parámetros de precio | Solo especificados en 08c E2 (§2.6 `parametros_precio`, versionada e insert-only: `markup` 13,4, `factor_importacion` 1,3, `tipo_cambio` 3,4, `igv_pct` 18, `markup_local` 3,94, `factor_local` 1). **Sin construir**; la decisión 89 sigue reservada |
| Fórmula de COTV (`cotbv2/lib/pricing.ts`) | PVP sugerido = FOB × 13,4 redondeado a X9,90; CV % = FOB × factor × TC × (1 + IGV) ÷ PVP × 100. **El CV de COTV es el inverso del marcaje** de esta ficha (§2.4) |
| Precedente en COTV | `otb_needs.pvp_objetivo` y `otb_needs.fob_objetivo` por necesidad (género, línea, mundo, agrupación). La tarjeta de necesidad pinta en rojo el FOB promedio comprado si supera el FOB objetivo (`components/NeedCard.tsx`). Los datos de ejemplo (`lib/sample-data.ts`) cuadran exactos con **FOB objetivo = PVP ÷ 1,18 ÷ 2,5 ÷ 1,3 ÷ TC** (TC 3,40 en dos filas y 3,45 en las otras dos: 75 → 5,75; 129,9 → 9,96; 99,9 → 7,55; 49,9 → 3,77). La idea funcionó: un objetivo por combinación y un semáforo al comprar. Falló en que cada necesidad lo traía escrito a mano en cada viaje, sin parámetros comunes ni historial |
| Vector-One | No tiene nada de precios objetivo, marcaje ni tipo de cambio |

## 1. Objetivo

Javier y los compradores negocian sin una referencia común de cuánto se puede pagar por una prenda según dónde se compre. M15 guarda, para cada combinación **GML × agrupación de marca**, el rango de precio de venta en tienda (PVP máximo y mínimo) y el marcaje que se quiere obtener. Con eso **calcula, sin guardarlo**, el precio objetivo de compra máximo y mínimo en **cinco orígenes**:

| Origen | Moneda |
|---|---|
| Perú | soles, compra local |
| Panamá | dólares |
| USA | dólares |
| Europa | euros |
| Asia | dólares |

El cálculo usa **parámetros teóricos versionados**: un factor de importación por origen, un tipo de cambio para el dólar, otro para el euro y el IGV. M15 es la base de la alerta posterior en la captura de compras (§7), que no entra en la primera entrega.

## 2. Modelo de datos (`0052_precios_objetivo.sql`)

Tres tablas y cuatro funciones de escritura. Se siguen las convenciones de PLAN §4:

- dominio en español e `id uuid`;
- RLS activo sin políticas;
- en cada objeto nuevo, `revoke` a `public`, `anon` y `authenticated` y `grant` solo a `service_role`.

Las dos tablas de solo inserción son la misma excepción documentada que `compra_eventos` y `proveedor_eventos`: no llevan `activo` ni `updated_at`. La migración es idempotente y termina insertándose en `public.migraciones_aplicadas`. **Los `check` de la base son los mismos rangos que zod (§3.3)**, para que una escritura que pase la API nunca choque con la base, ni al revés.

### 2.1 `precios_objetivo` (editable; una fila por GML × agrupación de marca)

| Columna | Tipo | Regla | Por qué |
|---|---|---|---|
| `id` | `uuid` pk | `default gen_random_uuid()` | |
| `genero_mundo_linea_id` | `uuid not null` | FK → `genero_mundo_linea` `on delete restrict` | Un GML con precios no se borra; se desactiva en M1 |
| `agrupacion_marca_id` | `uuid not null` | FK → `agrupaciones_marca` `on delete restrict`; índice propio | Igual |
| `pvp_maximo` | `numeric(10,2) not null` | `check (pvp_maximo > 0 and pvp_maximo <= 99999.99)` | Precio de etiqueta en soles, con IGV (§2.4) |
| `pvp_minimo` | `numeric(10,2) not null` | `check (pvp_minimo > 0 and pvp_minimo <= 99999.99)`; `check (pvp_minimo <= pvp_maximo)` | Si el mínimo es igual al máximo, es un precio único |
| `marcaje` | `numeric(6,3) not null` | `check (marcaje > 0 and marcaje <= 20)` | Un solo marcaje por fila para los cinco orígenes y para el máximo y el mínimo (pregunta 1). Lleva tres decimales porque hay valores reales así: el 13,4 de COTV equivale a 2,569 con TC 3,4. El tope de 20 atrapa un 25 escrito en vez de 2,5 |
| `nota` | `text null` | `check (nota is null or length(nota) <= 200)` | «PVP según competencia», «solo outlet» |
| `revision` | `integer not null default 1` | `check (revision >= 1)` | Concurrencia optimista (`409 precio_cambio`) |
| `updated_by_id` | `uuid null` | FK → `perfiles` `on delete set null`; índice | Quién guardó por última vez, como en `proveedores` (08c) |
| `updated_by_nombre` | `text null` | ≤ 120 | Se conserva aunque se borre el usuario |
| `activo` | `boolean not null default true` | **con uso** | «Quitar» pone `false` y conserva los valores. Volver a definir reactiva la misma fila. La fila nunca se borra porque el historial la referencia |
| `created_at`, `updated_at` | `timestamptz not null default now()` | trigger `set_updated_at` con `public.tg_set_updated_at()` | Convención |

- **Único `(genero_mundo_linea_id, agrupacion_marca_id)`, sin filtrar por `activo`** (`precios_objetivo_par_uidx`): una combinación tiene a lo sumo una fila en toda su vida y un solo historial. El índice cubre también la búsqueda por GML.
- **«Sin definir»** = no hay fila o la fila está inactiva. No se crean filas vacías: las combinaciones sin definir se arman en memoria con el producto de GML vigentes × agrupaciones activas, como la matriz de responsables de M1b.
- **Los precios objetivo de cada origen no se guardan**: se calculan al leer con los parámetros vigentes (§2.4). Cambiar un tipo de cambio o un factor mueve todos los objetivos a la vez, sin recalcular ni migrar nada.
- **Sin seed.**

### 2.2 `precio_objetivo_eventos` (solo inserción; el historial de cada fila)

| Columna | Tipo | Regla |
|---|---|---|
| `id` | `uuid` pk | |
| `precio_objetivo_id` | `uuid not null` | FK → `precios_objetivo` `on delete restrict`; índice `(precio_objetivo_id, created_at desc, id desc)` |
| `combinacion` | `text not null` | ≤ 300. Foto del nombre al escribir: «HOMBRE · URBANO · DENIM × RECONOCIDO». Así el historial se lee igual aunque después se renombre la línea o la agrupación |
| `accion` | `text not null` | `check (accion in ('crear', 'editar', 'quitar', 'reactivar'))` |
| `origen` | `text not null` | `check (origen in ('pantalla', 'importacion'))` |
| `lote_id` | `uuid null` | Mismo valor en todos los eventos de una importación aplicada; nulo desde la pantalla. `check ((origen = 'importacion') = (lote_id is not null))`; índice parcial `where lote_id is not null` |
| `archivo_nombre` | `text null` | ≤ 200; solo con `origen = 'importacion'` (`check`) |
| `antes`, `despues` | `jsonb null` | `{ pvp_maximo, pvp_minimo, marcaje, nota, activo }`; `antes` es nulo al crear |
| `resumen` | `text null` | ≤ 500, legible: «PVP máx 89.90 → 99.90 · marcaje 2.400 → 2.500» |
| `parametros_version` | `integer not null` | Versión de parámetros vigente al escribir. Permite reconstruir qué objetivo veía quien guardó |
| `perfil_id` | `uuid null` | FK → `perfiles` `on delete set null`; índice |
| `usuario_nombre` | `text null` | ≤ 120 |
| `created_at` | `timestamptz not null default now()` | índice `(created_at desc, id desc)` para el historial general paginado por cursor |

Es inmutable por trigger (`tg_precio_objetivo_eventos_inmutable`) contra `update`, `delete` y `truncate`, también para `service_role`. La única excepción es el `update` que solo pone `perfil_id` en nulo cuando se borra un usuario (decisión 60). `service_role` tiene solo `select` e `insert` (patrón de la `0035`).

### 2.3 `parametros_teoricos` (solo inserción, versionada; la configuración común de todo Vector2)

| Columna | Tipo | Regla (igual a zod) | Valor de la v1 |
|---|---|---|---|
| `id` | `uuid` pk | | |
| `version` | `integer not null` | único; `check (version >= 1)`; la siguiente la asigna la función bajo candado | 1 |
| `factor_peru` | `numeric(6,3) not null` | `check (factor_peru between 0.5 and 5)` | **1,000** |
| `factor_panama` | `numeric(6,3) not null` | ídem | **1,250** |
| `factor_usa` | `numeric(6,3) not null` | ídem | **1,350** |
| `factor_europa` | `numeric(6,3) not null` | ídem | **1,300** |
| `factor_asia` | `numeric(6,3) not null` | ídem | **1,300** |
| `tipo_cambio_usd` | `numeric(8,4) not null` | `check (between 0.5 and 20)`; soles por dólar | **3,5000** |
| `tipo_cambio_eur` | `numeric(8,4) not null` | ídem; soles por euro | **4,1000** |
| `igv_pct` | `numeric(5,2) not null` | `check (between 0 and 100)`; guarda 18, no 0,18 | **18,00** |
| `nota` | `text null` | ≤ 200 | «Valores de Javier (2026-12-05)» |
| `perfil_id` | `uuid null` | FK → `perfiles` `on delete set null`; índice | nulo |
| `usuario_nombre` | `text null` | ≤ 120 | «Sistema» |
| `created_at` | `timestamptz not null default now()` | | |

- **Vigente = la de `version` máxima.** Nunca se edita una versión: guardar crea la siguiente. Es inmutable por trigger, como 2.2 y con la misma excepción de `perfil_id`; `service_role` tiene `select` e `insert`.
- **Con semilla v1** (`insert … select … where not exists (select 1 from public.parametros_teoricos)`), a diferencia de 08c §2.6, que no sembraba. *Por qué:* Javier dio los valores. Así siempre hay una versión que citar en la pantalla, el Excel y el historial (`parametros_version not null`), y no hacen falta valores por defecto en el código.
- **No hay `factor_importacion` ni `factor_local` sueltos.** Hay un factor por origen, y el de Perú cumple el papel del factor local de 08c.
- **La moneda de cada origen no es un parámetro**: es fija y vive en el código (§2.4, `origenes.ts`). Javier la dio como regla («USA, Panamá y Asia en dólares; solo Europa en euros»). Una moneda que cambiara cambiaría el significado de los objetivos ya guardados en el historial, no un valor.
- **El IGV no lo pidió Javier, pero la fórmula lo necesita.** Se muestra y se edita en el mismo formulario.
- **`paises_origen` no entra en la `0052`** (I1). Es el mapa país → origen, y llega con la E2 (§2.8).

### 2.4 Orígenes y fórmula (derivada, nunca guardada)

**Orígenes** (`src/lib/precios-objetivo/origenes.ts`, constante pura compartida por servidor y cliente, en este orden):

| Clave | Nombre | Moneda | Factor (columna) | Tipo de cambio |
|---|---|---|---|---|
| `peru` | Perú | PEN | `factor_peru` | 1 |
| `panama` | Panamá | USD | `factor_panama` | `tipo_cambio_usd` |
| `usa` | USA | USD | `factor_usa` | `tipo_cambio_usd` |
| `europa` | Europa | EUR | `factor_europa` | `tipo_cambio_eur` |
| `asia` | Asia | USD | `factor_asia` | `tipo_cambio_usd` |

**Fórmula** (`src/lib/precios-objetivo/calculo.ts`, lógica pura), con `g = 1 + igv_pct / 100`:

```
objetivo_o = PVP ÷ g ÷ marcaje ÷ factor_o ÷ TC(moneda_o)        TC(PEN) = 1
```

- **Dos objetivos por fila y origen:** con `pvp_maximo` sale el **objetivo máximo** y con `pvp_minimo`, el **objetivo mínimo**.
- **Redondeo:** ningún paso intermedio se redondea. Cada resultado se redondea a 2 decimales, mitad hacia arriba, al final: es lo que se muestra, se exporta y se compara en la alerta futura.
- **Función de redondeo segura:** `redondearMitadArriba(n, decimales)` trabaja con notación exponencial (`Number(Math.round(Number(n + "e2")) + "e-2")`) o un equivalente sin error de coma flotante. Con 1,005 debe dar 1,01. El `redondear2` de M4 (`Math.round(n × 100) ÷ 100`) da 1,00 y no se usa aquí.
- **Marcaje = PVP sin IGV ÷ costo puesto en soles sin IGV** = PVP ÷ (costo en su moneda × factor del origen × TC × g). Es exactamente el inverso del CV de COTV y de 08c R19: con marcaje 2,5 el CV esperado es 40 %. M15 y las Proformas hablan del mismo número.
- **El PVP incluye IGV**: es el precio de etiqueta, y en Perú el precio al consumidor se exhibe con impuestos. La venta de M5 es neta de IGV.
- **Perú se muestra sin IGV** (el IGV de la compra local es crédito fiscal) **y debajo, con IGV**: el objetivo × `g`, como referencia para la factura del proveedor local (pregunta 5).

**Casos sintéticos** (parámetros v1: Perú 1 · Panamá 1,25 · USA 1,35 · Europa 1,30 · Asia 1,30 · USD 3,5 · EUR 4,1 · IGV 18 %):

| PVP | Marcaje | Perú S/ | Panamá US$ | USA US$ | Europa € | Asia US$ |
|---|---|---|---|---|---|---|
| 99.90 (máx) | 2.500 | 33.86 (con IGV 39.96) | 7.74 | 7.17 | 6.35 | 7.44 |
| 49.90 (mín) | 2.500 | 16.92 (con IGV 19.96) | 3.87 | 3.58 | 3.17 | 3.72 |
| 129.90 (máx) | 2.600 | 42.34 | 9.68 | 8.96 | 7.94 | 9.31 |
| 39.90 (mín) | 2.600 | 13.01 | 2.97 | 2.75 | 2.44 | 2.86 |
| 99.90 con TC USD 3.60 (v2) | 2.500 | 33.86 | **7.53** | **6.97** | 6.35 | **7.24** |

Comprobación contra COTV: PVP 75, marcaje 2,5, factor 1,3, TC 3,4 → 5,75 USD, igual que su dato de ejemplo.

### 2.5 Funciones (plpgsql, `security invoker`, `set search_path = ''`, solo `service_role`, `returns jsonb` con `{ ok: true, … }` o `{ ok: false, motivo }`)

**`guardar_precio_objetivo(p_gml uuid, p_agrupacion uuid, p_revision int, p_valores jsonb, p_actor jsonb)`**

- Comprueba que el GML exista y esté vigente (nodo, género, mundo y línea activos) y que la agrupación esté activa.
- Busca la fila del par con `for update`:
  - **Sin fila:** exige `p_revision` nulo, inserta y escribe el evento `crear`.
  - **Con fila:** exige `p_revision = revision`; si se mandó nulo o una revisión vieja, `precio_cambio`. Si la fila está inactiva, la reactiva con los valores nuevos (`reactivar`). Si está activa y algo cambió, actualiza (`editar`). Si nada cambió, no escribe (`sin_cambios`, con `ok: true`).
- Al escribir, sube `revision`, pone `updated_by_*` y escribe el evento con `combinacion` y `parametros_version` = vigente.
- Si dos personas crean el mismo par a la vez, atrapa el `unique_violation` y responde `precio_cambio`.
- `motivo` posibles: `combinacion_no_vigente`, `gml_no_encontrado`, `agrupacion_no_encontrada`, `precio_cambio`.

**`quitar_precio_objetivo(p_id uuid, p_revision int, p_actor jsonb)`**

- Bloquea la fila, compara `revision`, pone `activo = false`, sube `revision` y escribe el evento `quitar`.
- Se permite también en combinaciones que ya no son vigentes, para limpiar.
- `motivo` posibles: `no_encontrado`, `precio_cambio`, `ya_quitado`.

**`importar_precios_objetivo(p_filas jsonb, p_archivo text, p_actor jsonb)`**

- Recibe hasta 5 000 filas `{ gml_id, agrupacion_marca_id, revision_esperada (nula si no había fila), pvp_maximo, pvp_minimo, marcaje, nota }`, que la API ya validó y que **solo traen cambios**.
- Bloquea las filas existentes en orden `(genero_mundo_linea_id, agrupacion_marca_id)` para no interbloquear. Vuelve a comprobar vigencia y `revision` de **todas**; si alguna no coincide, no escribe nada.
- Si todo cuadra, genera un `lote_id` y crea, edita o reactiva cada fila con su evento (`origen = 'importacion'`, `lote_id`, `archivo_nombre`).
- **Todo o nada**, en una transacción. Un `unique_violation`, porque alguien creó el par entre la vista previa y el candado, se atrapa y responde `precios_cambiaron` (I9).
- `motivo` posibles: `precios_cambiaron` (con `claves`), `combinacion_no_vigente` (con `claves`), `demasiadas_filas`.

**`guardar_parametros_teoricos(p_base_version int, p_parametros jsonb, p_actor jsonb)`**

- Toma un `pg_advisory_xact_lock` propio. Si la vigente no es `p_base_version`, rechaza.
- Redondea cada valor a la precisión de su columna: 3 decimales los factores, 4 los TC y 2 el IGV. Si todos coinciden con la vigente, no escribe (`sin_cambios`, con `ok: true`). Si no, inserta `version + 1`.
- `motivo` posibles: `parametros_cambiaron`.

`p_actor` = `{ perfil_id, usuario_nombre, rol }`, como en 08c. La API **no escribe directamente en las tablas de M15**: solo usa `.rpc(` (prueba estática como la de 08c).

### 2.6 Relación con 08c E2 (`parametros_precio`, sin construir)

08c E2 especifica una tabla versionada con un solo factor y un solo tipo de cambio (3,4). Con los cinco orígenes de Javier, ese diseño ya no alcanza, y tener dos tablas daría dos tipos de cambio y factores que se desalinean sin que nadie lo note. Propuesta (decisión 267):

1. **`parametros_teoricos` es la única fuente** de los factores por origen, los tipos de cambio y el IGV en todo Vector2.
2. **Las columnas `factor_importacion`, `tipo_cambio`, `igv_pct` y `factor_local` de 08c §2.6 dejan de existir.** `parametros_precio`, si sobrevive, conserva solo la política de PVP sugerido: `markup` 13,4 y `markup_local` 3,94. Desaparece si la Proforma sugiere el PVP con el marcaje de la combinación de cada línea (§7).
3. **El CV esperado de las Proformas (R19 de 08c) usa el factor y el TC del origen del proveedor** de la compra: `CV = costo × factor_o × TC(moneda_o) × g ÷ PVP`. Necesita `paises_origen` (E2 de M15), así que E2 de 08c va después de la E2 de M15. Una compra de proveedor sin origen sale sin CV, con el aviso `sin_origen`.
4. **El CV ya no coincidirá con el de COTBV** (factor 1,3 y TC 3,4 para todo). El punto de 08d que compara el CV con COTBV se hace con un proveedor de Europa o Asia y el TC fijado igual, o se acepta la diferencia.
5. Al aprobar esta ficha, el `documentador` anota en 08c §2.6, R19 y en 08d que los factores, el TC y el IGV pasan a M15. La decisión 89 (reservada) se registra con ese recorte cuando se construya E2.

### 2.7 Lecturas (I2, I3)

- **Toda lectura que pueda pasar de 1 000 filas usa `leerTodo`** (`src/lib/arbol/consultas.ts`, paginación con `range`) **con un orden estable**:
  - `precios_objetivo` por `id`;
  - nodos, géneros, mundos y líneas como ya los lee el árbol;
  - los pares del plan por `id` de fila.
  
  Con 2 950 combinaciones, una lectura sin paginar se corta en silencio en 1 000 (PostgREST). Hay prueba con más de 1 000 filas simuladas.
- **El historial se pagina por cursor** `(created_at, id)` descendente: `?antes=<created_at>|<id>`, 200 por página. No usa `offset`.
- **«Del plan» (`en_plan`) usa la misma cerrada que Flujo** (`paresDelPlan(d)` en `consultas.ts`):
  1. Lee `flujo_huella_base()`.
  2. Saca `k'` con `hastaPorDefecto` y el horizonte con `planHorizonte` (`src/lib/flujo/filas.ts`).
  3. Ubica la cerrada del `anio_cerrada` con la misma búsqueda que `leerCerradaParaFlujo`: `buscarCerrada` de `src/lib/proyeccion/servicio.ts`, que pasa a exportarse sin cambiar su cuerpo.
  4. Lee **solo** `proyeccion_filas (id, gml_id, agrupacion_marca_id)` activas y `proyeccion_fila_anios (fila_id, anio, meses)` de los `anios_a_leer`.
  5. Un par está «en el plan» si suma unidades > 0 en algún mes del horizonte; `meses` nulo cuenta 0.
  
  No llama a `obtenerFlujo` (pesado) ni guarda nada. Hoy da 1 606 pares. Sin cerrada o sin mes publicado, `plan` es nulo y todos los `en_plan` son falsos.

### 2.8 E2: país del proveedor → origen (`paises_origen`, fuera de la `0052`; I1)

Va en la migración de la E2 de M15, con `alter table public.parametros_teoricos add column if not exists paises_origen jsonb`:

- Es un objeto `{ "<país de PAISES>": "<clave de origen>" }`, versionado con el resto de parámetros (cambiarlo crea versión).
- La API lo valida contra `PAISES` y las cinco claves.
- Las versiones anteriores quedan con nulo y se leen como «sin mapa».

**Semilla propuesta** para la primera versión de la E2:

| Origen | Países |
|---|---|
| `peru` | Perú |
| `panama` | Panamá |
| `usa` | Estados Unidos |
| `europa` | España, Portugal, Francia, Italia, Alemania, Reino Unido, Países Bajos, Bélgica, Suiza |
| `asia` | China, India, Indonesia, Vietnam, Bangladés, Camboya, Pakistán, Corea del Sur, Japón, Taiwán, Hong Kong, Tailandia, Filipinas, Malasia, Singapur, Sri Lanka, Birmania, Laos, Nepal |
| sin origen | El resto de América (también Puerto Rico y Canadá), Turquía, Emiratos Árabes Unidos, Australia, Nueva Zelanda, Sudáfrica, «Otro» (pregunta 2) |

**Reglas:**

- Un proveedor sin país, con «Otro» o con un país fuera del mapa **no tiene origen**: la alerta y el CV dicen «sin origen» y piden completar el país.
- **Nunca se cae a la moneda de la compra**, y nunca se convierte por moneda sola: una compra en USD a un proveedor sin país no se compara con USA, Panamá ni Asia.
- El proveedor sigue su país aunque la mercadería venga de otro lado: un intermediario de Panamá es Panamá (pregunta 4).

**En la E1 solo se muestra el estado:** en la pestaña «Parámetros teóricos», «*N* proveedores activos sin país» con enlace a Compras → Proveedores. Así Javier puede completarlos antes de la E2.

### 2.9 Diagrama

```
generos ─┐
mundos  ─┼─► genero_mundo_linea (GML) ──┐
lineas  ─┘                              ├─► precios_objetivo (pvp_max, pvp_min, marcaje; único por par)
agrupaciones_marca ─────────────────────┘          │
                                                   └─► precio_objetivo_eventos (solo inserción; combinacion, lote_id)
parametros_teoricos (versionada, solo inserción; v1 = 1 · 1,25 · 1,35 · 1,30 · 1,30 · USD 3,5 · EUR 4,1 · 18 %)
   │   (+ paises_origen en la E2)
   └─► origenes.ts (5 orígenes, moneda fija) + calculo.ts (puro)
          ─► objetivos Perú S/ · Panamá US$ · USA US$ · Europa € · Asia US$ (máx y mín, sin guardar)
               ├─► pantalla M15 y Excel
               ├─► (E2 de M15) alerta en la captura: proveedores.pais ─► paises_origen ─► origen
               └─► (08c E2) CV esperado de Proformas con el factor y el TC del origen del proveedor
flujo_huella_base + planHorizonte + buscarCerrada ─► pares con unidades en el horizonte ─► «Del plan» (solo marca)
```

## 3. Contratos de API

Los handlers van en `src/app/api/precios-objetivo/`. Cada uno:

- empieza con su guard;
- valida con zod (`leerCuerpo` / `leerConsulta` de `src/lib/api/respuestas.ts`);
- llama a `src/lib/precios-objetivo/servicio.ts`;
- responde `ok(data)`.

Los motivos de las funciones se traducen a HTTP con un mapa en `reglas.ts`, como `errorDeMotivo` de compras. Los `409` llevan `codigo` con `errorConCodigo`.

### 3.1 Quién hace qué (decisión 270)

| Acción | admin | planner | comprador |
|---|---|---|---|
| Ver la tabla, los objetivos, los parámetros y el historial | sí | sí | **sí** (lo necesita para negociar) |
| Descargar el Excel | sí | sí | sí |
| Definir, editar, reactivar o quitar una combinación | sí | sí | no (`403`) |
| Importar el Excel | sí | sí | no (`403`) |
| Guardar una versión de parámetros | sí | sí | no (`403`) |

Coincide con PLAN §3: el planner edita maestros, y el comprador solo escribe lo que la tabla de roles enumera (aquí, nada).

### 3.2 Rutas

| Ruta | Método | Guard | Cuerpo / consulta (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/precios-objetivo` | GET | `requireUser` | — | `TablaPreciosObjetivoApi` | `401`, `403` (inactivo) |
| `/api/precios-objetivo` | POST | `requirePlanner` | `guardarPrecioObjetivoSchema` | `{ accion: 'crear' \| 'editar' \| 'reactivar' \| 'sin_cambios', definicion: DefinicionApi, aviso_parametros: ParametrosTeoricosApi \| null }`. `201` al crear; `200` en el resto, también `sin_cambios` | `400` validación; `404 gml_no_encontrado`, `404 agrupacion_no_encontrada`; `409 combinacion_no_vigente`; `409 precio_cambio` |
| `/api/precios-objetivo/[id]/quitar` | POST | `requirePlanner` | `{ revision: int ≥ 1 }`; `id` con `z.uuid()` | `{ definicion: DefinicionApi }` (inactiva) | `404 no_encontrado`; `409 precio_cambio`; `409 ya_quitado` |
| `/api/precios-objetivo/historial` | GET | `requireUser` | `historialQuerySchema = { precio_objetivo_id?: uuid, antes?: cursor, limite?: coerce int 1–200 (200) }` | `{ eventos: EventoPrecioApi[], siguiente: string \| null }`, los más recientes primero | `400` (cursor mal formado) |
| `/api/precios-objetivo/importar` | POST | `requirePlanner` | `importarPreciosObjetivoSchema` | `ReporteImportacionPreciosApi` | `400` (validación o archivo con errores en `aplicar`); `409 precios_cambiaron` (con `claves`); `409 combinacion_no_vigente`; `413` (cuerpo > 6 MB, el de `leerCuerpo`) |
| `/api/precios-objetivo/parametros` | GET | `requireUser` | — | `{ vigente: ParametrosTeoricosApi, versiones: ParametrosTeoricosApi[], proveedores_sin_pais: number }` | — |
| `/api/precios-objetivo/parametros` | POST | `requirePlanner` | `guardarParametrosSchema` | `{ vigente: ParametrosTeoricosApi, accion: 'guardada' \| 'sin_cambios' }`. `201` si guarda; `200` si `sin_cambios` | `400`; `409 parametros_cambiaron` |

**Versión de parámetros vista (I10).** `POST /api/precios-objetivo` y el `aplicar` de la importación reciben `parametros_version_vista`, la versión con que la pantalla mostró la vista previa. Si ya no es la vigente, **se guarda igual** (los PVP y el marcaje no dependen de los parámetros) y la respuesta trae `aviso_parametros` con la vigente. La pantalla avisa: «Los parámetros cambiaron a la v3 mientras editabas; los objetivos que ves ahora usan la v3».

### 3.3 Esquemas (`src/lib/precios-objetivo/esquemas.ts`, mensajes en castellano; rangos iguales a los `check`)

```ts
const pvp = z.number("El PVP debe ser un número.")
  .positive("El PVP debe ser mayor que 0.").max(99_999.99, "El PVP no puede superar 99,999.99.")
  .transform(v => redondearMitadArriba(v, 2));
const marcaje = z.number("El marcaje debe ser un número.")
  .positive("El marcaje debe ser mayor que 0.").max(20, "El marcaje no puede superar 20.")
  .transform(v => redondearMitadArriba(v, 3));
const nota = z.string().trim().max(200, "La nota no puede superar 200 caracteres.").transform(v => v || null).nullish();
const versionVista = z.number().int().min(1);

export const guardarPrecioObjetivoSchema = z.object({
  genero_mundo_linea_id: z.uuid(),
  agrupacion_marca_id: z.uuid(),
  revision: z.number().int().min(1).nullable(),   // null solo si la combinación nunca tuvo fila; para reactivar, la revisión de la fila inactiva (I4)
  pvp_maximo: pvp, pvp_minimo: pvp, marcaje, nota,
  parametros_version_vista: versionVista,
}).refine(v => v.pvp_minimo <= v.pvp_maximo,
  { message: "El PVP mínimo no puede ser mayor que el máximo.", path: ["pvp_minimo"] });

export const filaImportacionPreciosSchema = z.object({     // celdas como texto; los números se leen en el servidor
  genero: celdaTexto("genero"), mundo: celdaTexto("mundo"), linea: celdaTexto("linea"),
  agrupacion_marca: celdaTexto("agrupacion_marca"),
  pvp_maximo: celdaTexto("pvp_maximo").default(""), pvp_minimo: celdaTexto("pvp_minimo").default(""),
  marcaje: celdaTexto("marcaje").default(""), nota: celdaTexto("nota", MAX_CELDA_NOTA).default(""),
});
export const importarPreciosObjetivoSchema = z.object({
  modo: z.enum(["previsualizar", "aplicar"], "El modo debe ser previsualizar o aplicar."),
  archivo_nombre: z.string().trim().min(1).max(200),
  huella_previa: z.string().regex(/^[0-9a-f]{32}$/).optional(),   // obligatoria con 'aplicar' (refine)
  parametros_version_vista: versionVista.optional(),               // obligatoria con 'aplicar' (refine)
  filas: z.array(filaImportacionPreciosSchema).min(1, "No hay filas que importar.").max(5_000, "Se admiten hasta 5 000 filas por importación."),
});

const factor = z.number().min(0.5, "El factor debe estar entre 0.5 y 5.").max(5, "El factor debe estar entre 0.5 y 5.");
const tc = z.number().min(0.5, "El tipo de cambio debe estar entre 0.5 y 20.").max(20, "El tipo de cambio debe estar entre 0.5 y 20.");
export const guardarParametrosSchema = z.object({
  base_version: z.number().int().min(1),
  factor_peru: factor, factor_panama: factor, factor_usa: factor, factor_europa: factor, factor_asia: factor,
  tipo_cambio_usd: tc, tipo_cambio_eur: tc,
  igv_pct: z.number().min(0).max(100),
  nota,
});
```

**Lector de celdas numéricas (I6).** Es nuevo: `leerDecimalCelda(valor, decimales)` en `src/lib/api/celdas.ts`, el archivo que ya existe. Reglas:

- quita `S/`, `S/.`, `US$`, `$`, `€` y espacios;
- acepta un número de Excel tal cual;
- un texto con una sola coma y sin punto, seguida de 1 o 2 dígitos, es decimal: `99,90` → 99,9;
- con punto y comas, las comas son de miles: `1,299.90` → 1 299,9;
- redondea con `redondearMitadArriba`: `2.4999999` → 2,500 con 3 decimales;
- `S/ 99.90` → 99,9;
- negativo, vacío con signo o texto → inválido.

`leerCosto` del importador de compras **no se toca**.

### 3.4 Formas de respuesta (`src/lib/precios-objetivo/tipos-api.ts`)

```ts
type ParametrosTeoricosApi = { version: number; factor_peru: number; factor_panama: number; factor_usa: number; factor_europa: number;
  factor_asia: number; tipo_cambio_usd: number; tipo_cambio_eur: number; igv_pct: number; nota: string | null;
  usuario_nombre: string | null; created_at: string };
type DefinicionApi = { id: string; pvp_maximo: number; pvp_minimo: number; marcaje: number; nota: string | null;
  activo: boolean; revision: number; updated_at: string; updated_by_nombre: string | null };
type FilaPrecioObjetivoApi = {
  gml_id: string; genero_id: string; mundo_id: string; linea_id: string; agrupacion_marca_id: string;   // nombres en `catalogos`
  vigente: boolean;                    // GML vigente y agrupación activa
  en_plan: boolean;                    // §2.7
  definicion: DefinicionApi | null;    // null = nunca definida; activo=false = quitada (se ve como sin definir, reactivable)
};
type TablaPreciosObjetivoApi = {
  parametros: ParametrosTeoricosApi;
  catalogos: { generos: CatalogoApi[]; mundos: CatalogoApi[]; lineas: CatalogoApi[]; agrupaciones: (CatalogoApi & { orden: number })[] };
  filas: FilaPrecioObjetivoApi[];      // GML vigentes × agrupaciones activas, más las definidas activas que ya no son vigentes
  plan: { proyeccion_id: string; anio: number; horizonte: { desde: string; hasta: string } } | null;
  totales: { combinaciones: number; definidas: number; sin_definir: number; en_plan_sin_definir: number; no_vigentes: number };
};
type EventoPrecioApi = { id: string; precio_objetivo_id: string; combinacion: string;
  accion: 'crear' | 'editar' | 'quitar' | 'reactivar'; origen: 'pantalla' | 'importacion'; lote_id: string | null; archivo_nombre: string | null;
  antes: ValoresPrecioApi | null; despues: ValoresPrecioApi | null; resumen: string | null; parametros_version: number;
  usuario_nombre: string | null; created_at: string };
type ReporteImportacionPreciosApi = {
  modo: 'previsualizar' | 'aplicar'; huella: string;      // md5 de (clave, revisión) ordenados de las filas que cambiarían
  parametros_version: number;
  resumen: { crear: number; editar: number; reactivar: number; sin_cambios: number; sin_valores: number; errores: number };
  filas: { fila_archivo: number; clave: string | null; accion: 'crear' | 'editar' | 'reactivar' | 'sin_cambios' | 'sin_valores' | 'error';
    motivo?: MotivoFilaImportacion; antes?: ValoresPrecioApi; despues?: ValoresPrecioApi; avisos: AvisoPrecio[] }[];
  aviso_parametros: ParametrosTeoricosApi | null;
};
```

- **Los catálogos van aparte** y las filas solo llevan ids. Con 2 950 filas, la respuesta no repite 2 950 veces los nombres.
- **Los objetivos derivados no viajan en la respuesta.** La pantalla y el Excel los calculan con `calculo.ts` y `origenes.ts`, y la vista previa del formulario usa la misma función.

## 4. Pantallas

### 4.1 Menú y ruta

- **Ruta:** Maestros → «Precios objetivo» (`/maestros/precios-objetivo`), con una entrada **sin `roles`** en `nav.ts`. La sección Maestros es de los tres roles, así que el comprador la ve, como Árbol de producto y Responsables. Va después de «Agrupaciones y marcas».
- **Pestañas** (`?pestana=`): **Precios** (por defecto), **Parámetros teóricos** e **Historial**.
- **Escritura:** las acciones se ocultan al comprador y la API las exige con `requirePlanner`; la prueba estática de la pantalla lo comprueba.
- **Kit de Vector2:** `Tabs`, `TablaAgrupada`, `DataTable`, `Modal`, `Field`, `Chips`, `Badge`, `Alert`, `EmptyState`; formato `es-PE`; usable en 390 px.

### 4.2 Pestaña «Precios»

**Cabecera**

- Banda de parámetros: «Parámetros v1 · Perú 1.00 · Panamá 1.25 · USA 1.35 · Europa 1.30 · Asia 1.30 · US$ 3.50 · € 4.10 · IGV 18 % · guardados por Sistema el 05/12/2026», con enlace a la pestaña.
- Contador: «Definidas *N* de 2,950 combinaciones · *K* del plan sin definir · *J* definidas fuera de vigencia».
- Sin cerrada: `Alert` informativo «No hay una proyección cerrada que use Compras: no se puede marcar qué combinaciones están en el plan».
- Botones: [Descargar Excel] para los tres roles; [Importar Excel] para admin y planner.

**Filtros**

- Género y mundo (chips), búsqueda por línea («contiene», siempre visible, también en 390 px) y agrupación de marca (chips múltiples).
- Estado: **Todas** · **Definidas** · **Sin definir** · **Del plan sin definir** · **Fuera de vigencia**.
- **Filtro por defecto:**
  - admin y planner entran con «Del plan sin definir» si hay cerrada, y con «Todas» si no la hay;
  - **el comprador entra con «Definidas»** (I7): lo suyo es consultar.

**Tabla**

Va agrupada por género × mundo (`TablaAgrupada`, con resumen del grupo «HOMBRE · URBANO · definidas 12 de 40»), con una fila por línea × agrupación:

| Columna | Contenido |
|---|---|
| Línea | Nombre; `Badge` «Del plan» si `en_plan`; `Badge` «Fuera de vigencia» si `vigente = false`; `Badge` «Quitada» si la definición está inactiva |
| Agrupación | Nombre, en el `orden` de M2 |
| PVP máx · mín | `S/ 99.90 · S/ 49.90`; «Sin definir» en gris |
| Marcaje | `2.50`; con tercer decimal visible cuando no es 0 (`2.569`) |
| Perú (S/) | `33.86 – 16.92` sin IGV; debajo, en pequeño, «con IGV 39.96 – 19.96» |
| Panamá (US$) | `7.74 – 3.87` |
| USA (US$) | `7.17 – 3.58` |
| Europa (€) | `6.35 – 3.17` |
| Asia (US$) | `7.44 – 3.72` |
| Acciones | según el estado (tabla siguiente) |

**Acciones por estado** (el comprador solo ve [Historial] donde aplique):

| Estado | admin y planner |
|---|---|
| Sin definir (nunca tuvo fila) | [Definir] |
| Definida | [Editar], [Quitar], [Historial] |
| Quitada (fila inactiva) | [Definir], que reactiva: abre el formulario **prellenado con los últimos valores** y manda `definicion.revision` (I4); y [Historial] |
| Fuera de vigencia (definida activa) | [Quitar], [Historial] |

En 390 px cada fila se lee como tarjeta dentro del grupo: arriba la línea y la agrupación; luego PVP y marcaje; luego **cinco renglones**, uno por origen, con máximo y mínimo.

**Formulario «Definir / Editar»** (`Modal`)

- Campos: PVP máximo (S/, con IGV), PVP mínimo (S/, con IGV), marcaje y nota.
- Vista previa en vivo con `calculo.ts`: los diez objetivos (cinco orígenes × máximo y mínimo), Perú también con IGV, y el «CV esperado» (1 ÷ marcaje, en %), con los parámetros vigentes y su versión.
- **Errores que bloquean**, con los mismos textos que zod:
  - «El PVP mínimo no puede ser mayor que el máximo.»
  - «El PVP debe ser mayor que 0.»
  - «El PVP no puede superar 99,999.99.»
  - «El marcaje debe ser mayor que 0.»
  - «El marcaje no puede superar 20.»
  - «La nota no puede superar 200 caracteres.»
- **Aviso que no bloquea:** «El marcaje es menor que 1: el PVP sin IGV no cubre el costo puesto.» No hay aviso de terminación 9,90 salvo que Javier lo pida (pregunta 6).
- **Respuestas de la API:**
  - `409 precio_cambio`: «Alguien guardó este precio mientras lo editabas. Recarga para ver lo último.», con [Recargar].
  - `409 combinacion_no_vigente`: «Este GML o esta agrupación ya no están vigentes.»
  - `aviso_parametros`: el aviso de §3.2.

**Quitar:** `DialogoConfirmar` «Quitar el precio objetivo de HOMBRE · URBANO · DENIM × RECONOCIDO. La combinación vuelve a «Sin definir»; los valores quedan en el historial y puedes volver a definirla.»

**Importar Excel**

Reutiliza `src/components/importador`: paso archivo, paso mapeo y reporte.

- **Columnas:** `GENERO`, `MUNDO`, `LINEA` y `AGRUPACION_MARCA` (por nombre o código, sin distinguir mayúsculas ni tildes), `PVP_MAXIMO`, `PVP_MINIMO`, `MARCAJE` y `NOTA` (opcional). Las columnas calculadas, `ESTADO`, `EN_PLAN` y la hoja `PARAMETROS` del Excel exportado se ignoran.
- **Orden de clasificación de cada fila** (I5):
  1. **`sin_valores`** si los tres valores están vacíos. Se ignora y no es error.
  2. Errores de formato: `fila_incompleta`, `numero_invalido`, `minimo_mayor_que_maximo`, `marcaje_fuera_de_rango`, `pvp_fuera_de_rango`, `nota_larga`.
  3. Resolución de la combinación: busca el GML **también entre los inactivos** y la agrupación también entre las inactivas. `gml_desconocido` y `agrupacion_desconocida` solo si no existen.
  4. Combinación repetida en el archivo: error `duplicada` en todas sus filas.
  5. **`sin_cambios`** si es igual a lo guardado, **aunque la combinación ya no esté vigente**.
  6. **Vigencia**: `gml_no_vigente` o `agrupacion_inactiva` **solo si la fila trae un cambio**.
  7. `crear`, `editar` o `reactivar`.
  
  Así, el Excel exportado (que trae las filas «Fuera de vigencia») se puede reimportar sin errores.
- **Reporte previo:**
  - conteos de lo que se crea, edita y reactiva, lo que queda sin cambios, lo que no trae valores y los errores;
  - tabla por fila con antes → después y el motivo de cada error en castellano: «No existe el GML HOMBRE · URBANO · DENIMS», «El GML no está vigente y la fila trae cambios», «Faltan valores: llena PVP máximo, PVP mínimo y marcaje, o deja los tres vacíos», «La combinación está repetida en el archivo (filas 12 y 40)».
- **[Aplicar]** queda deshabilitado si hay errores: es todo o nada.
- **Errores al aplicar:** `409 precios_cambiaron`: «Alguien cambió precios desde la vista previa. Vuelve a previsualizar.»

**Descargar Excel** (en el navegador, como `src/components/compras/descarga.ts`)

- **Hoja `PRECIOS`:** las columnas de importación, más `ESTADO` (`DEFINIDA`, `SIN_DEFINIR`, `QUITADA`, `FUERA_DE_VIGENCIA`), `EN_PLAN` (`SI` o `NO`) y **diez columnas calculadas**:
  - `PERU_PEN_MAX` y `PERU_PEN_MIN`;
  - `PANAMA_USD_MAX` y `PANAMA_USD_MIN`;
  - `USA_USD_MAX` y `USA_USD_MIN`;
  - `EUROPA_EUR_MAX` y `EUROPA_EUR_MIN`;
  - `ASIA_USD_MAX` y `ASIA_USD_MIN`.
  
  Trae todas las combinaciones del filtro vigente, también las sin definir con los tres valores vacíos.
- **Hoja `PARAMETROS`:** versión, los ocho valores, quién y cuándo, y la moneda de cada origen.

El Excel es la plantilla para llenar de golpe: se descarga «Del plan sin definir», se llenan los tres valores y se importa el mismo archivo.

### 4.3 Pestaña «Parámetros teóricos»

- **Tarjeta de la versión vigente:**
  - tabla de los cinco orígenes con su moneda (fija, se lee de `origenes.ts`) y su factor;
  - tipo de cambio USD, tipo de cambio EUR e IGV %;
  - nota, quién y cuándo.
- **Estado de los países:** «*N* proveedores activos sin país: completa su país para que la alerta de compras sepa su origen» con [Ver proveedores] (Compras → Proveedores). Debajo, «La asignación de países a orígenes llega en la siguiente entrega» (§2.8).
- **[Guardar nueva versión]** (admin y planner):
  - formulario con los ocho valores precargados y una nota opcional;
  - antes de guardar, «Cambia los precios objetivo de las *N* combinaciones definidas» y un ejemplo con la primera combinación definida, antes → después, en los cinco orígenes;
  - errores: los rangos de zod y `409 parametros_cambiaron` («Alguien guardó otra versión: recarga»);
  - guardar sin cambiar nada, contando el redondeo de cada columna, no crea versión: «No cambiaste ningún valor».
- **Tabla de versiones:** versión, los ocho valores, nota, quién y cuándo, la más reciente primero. No se edita ni se borra ninguna.

### 4.4 Pestaña «Historial»

- **Contenido:** los cambios de todas las combinaciones, de 200 en 200 con [Ver más] (cursor): fecha y hora, quién, combinación (la foto `combinacion`), acción, resumen, origen («Pantalla» o «Importación: *archivo*») y versión de parámetros.
- **Por lote:** los eventos de una misma importación se pueden filtrar por su lote («Ver esta importación»).
- **Por combinación:** desde [Historial] de una fila se abre el mismo listado filtrado (`?pestana=historial&precio=<id>`), con «Quitar filtro».
- Lo ven los tres roles.

## 5. Reglas de negocio (cada una con su prueba en vitest; las de SQL, también en el humo)

- **R1 · Fórmula.**
  - `calcularObjetivos(def, p)` devuelve, por cada clave de `ORIGENES` y en su orden, `{ moneda, max, min }`, y para Perú también `max_con_igv` y `min_con_igv`, según §2.4.
  - Casos: las cinco filas de la tabla de §2.4 y el de COTV (75; 2,5; factor 1,3; TC 3,4; 18 % → 5,75).
- **R2 · Moneda fija por origen.** Panamá, USA y Asia usan `tipo_cambio_usd`; Europa, `tipo_cambio_eur`; Perú, 1. Cambiar el TC USD no mueve Perú ni Europa, y cambiar el TC EUR solo mueve Europa (prueba con la fila v2 de §2.4).
- **R3 · Redondeo al final y seguro.**
  - Ningún paso intermedio se redondea; un caso en que redondear el costo puesto antes cambia el centavo prueba que no se hace.
  - `redondearMitadArriba(1.005, 2)` = 1,01 y `redondearMitadArriba(2.4999999, 3)` = 2,5.
- **R4 · Objetivo máximo ≥ objetivo mínimo** en los cinco orígenes para toda definición válida. Prueba con propiedades sobre valores aleatorios.
- **R5 · Validaciones.**
  - `pvp_minimo ≤ pvp_maximo`; los dos PVP > 0 y ≤ 99 999,99; marcaje > 0 y ≤ 20; nota ≤ 200; factores entre 0,5 y 5; TC entre 0,5 y 20; IGV entre 0 y 100.
  - Son los mismos rangos en zod, en los `check` (humo: cada borde, adentro y afuera) y en el importador.
  - El aviso de marcaje < 1 nunca bloquea.
- **R6 · Solo se define una combinación vigente.**
  - Crear, editar o reactivar exige GML vigente (los cuatro `activo`) y agrupación activa (`409 combinacion_no_vigente`). Quitar se permite siempre.
  - Una definición de un GML que dejó de estar vigente se sigue mostrando como «Fuera de vigencia», sale en el Excel y no cuenta en «definidas».
  - La definición sigue al `id` del nodo: si en M1 el nodo cambia de nombre o se reorganiza su tripleta conservando el `id`, el precio lo acompaña.
- **R7 · Una fila por par, para siempre; reactivar.**
  - Quitar desactiva.
  - Volver a definir reactiva la misma fila (mismo `id`, `revision` + 1, evento `reactivar`) solo si se manda la `revision` de la fila inactiva.
  - Con `revision` nula sobre una fila existente, responde `409 precio_cambio` (I4).
  - El formulario de reactivar llega prellenado con los últimos valores.
- **R8 · Concurrencia.**
  - Guardar o quitar con una `revision` vieja responde `409 precio_cambio` y no escribe.
  - Si dos personas crean la misma combinación a la vez, una gana y la otra recibe `409 precio_cambio`. Se prueba en la **prueba de integración con dos conexiones** (`scripts/integracion-0052.ts`, contra la base local), porque el humo SQL es de una sola sesión.
- **R9 · Un evento por escritura.**
  - Cada crear, editar, quitar o reactivar deja exactamente un evento con `combinacion`, `antes`, `despues`, `resumen` y la `parametros_version` vigente.
  - Guardar sin cambios no escribe fila ni evento y responde `200 sin_cambios`.
  - Los eventos no se pueden editar ni borrar, tampoco con `service_role` (humo: `update`, `delete` y `truncate` fallan).
- **R10 · Importación.**
  - (a) Se clasifica en el orden de §4.2; `sin_valores` no es error.
  - (b) Si falta uno o dos de los tres valores, error `fila_incompleta`.
  - (c) Una combinación repetida en el archivo da error en todas sus filas.
  - (d) Una fila igual a lo guardado es `sin_cambios`, aunque la combinación no esté vigente.
  - (e) Una combinación no vigente con cambios da error.
  - (f) Si hay algún error, `aplicar` responde `400` y no escribe.
  - (g) `aplicar` vuelve a planificar en el servidor y compara su huella con `huella_previa`; si no coincide, `409 precios_cambiaron`.
  - (h) La función vuelve a comprobar las revisiones bajo candado y atrapa el `unique_violation`; si algo cambió, no escribe ninguna fila.
  - (i) Todos los eventos de una importación comparten `lote_id`.
  - (j) Importar nunca quita.
- **R11 · Ida y vuelta.** Exportar la tabla completa (con quitadas y fuera de vigencia) e importar el mismo archivo sin tocarlo da 0 errores y solo `sin_cambios` y `sin_valores`.
- **R12 · Lector de celdas.** `leerDecimalCelda` lee `2.4999999` → 2,5 (3 decimales), `1,299.90` → 1 299,9, `99,90` → 99,9 y `S/ 99.90` → 99,9. Rechaza `-5`, `abc` y `1,2,3`.
- **R13 · «Del plan».**
  - `en_plan` sale de la misma cerrada y el mismo horizonte que Flujo (§2.7).
  - Un par con filas en la cerrada pero sin unidades en el horizonte no está en el plan.
  - Sin cerrada o sin mes publicado, todas son falsas y `plan` es nulo.
  - Solo marca y filtra la pantalla; nunca impide definir.
- **R14 · Lectura completa.** Con más de 1 000 definiciones, más de 1 000 filas de la cerrada y más de 1 000 eventos simulados, la tabla, los pares del plan y el historial traen todo, sin cortes ni repetidos (`leerTodo` con orden estable y cursor).
- **R15 · Parámetros.**
  - Vigente = versión máxima. Guardar exige `base_version` igual a la vigente (`409 parametros_cambiaron`).
  - Guardar los mismos valores, después del redondeo de cada columna, no crea versión (`200 sin_cambios`).
  - Las versiones son inmutables (humo).
  - Tras la migración existe la v1 con 1 · 1,25 · 1,35 · 1,30 · 1,30 · 3,5 · 4,1 · 18, y aplicarla dos veces no crea otra.
- **R16 · Versión vista.** Guardar con `parametros_version_vista` vieja guarda y devuelve `aviso_parametros` con la vigente.
- **R17 · Los derivados nunca se guardan.** Ninguna tabla tiene columnas de objetivo por origen, y `parametros_teoricos` no tiene moneda por origen (prueba estática sobre `database.types.ts`).
- **R18 · Roles.**
  - Con el comprador, todo `GET` responde `200` y todo `POST` responde `403` (pruebas de guardas de cada ruta).
  - La pantalla no muestra al comprador [Definir], [Editar], [Quitar], [Importar Excel] ni [Guardar nueva versión] (prueba estática).
  - El comprador entra con el filtro «Definidas».
- **R19 · Sin escritura directa.** `src/lib/precios-objetivo/**` y `src/app/api/precios-objetivo/**` no llaman a `.insert(`, `.update(`, `.upsert(` ni `.delete(` sobre las tres tablas: solo `.rpc(` (prueba estática).

### 5.1 Casos borde

- **Agrupación nueva en M2:** aparece al instante como combinaciones sin definir. Desactivarla deja sus definiciones «Fuera de vigencia».
- **GML que pasa a GMLE:** no cambia nada, porque el precio sigue siendo por GML (por equivalencia queda fuera de alcance, §7).
- **Renombrar una línea o una agrupación:** no rompe nada, porque se guarda por `id`. El historial conserva el nombre de entonces en `combinacion`. Un Excel viejo con el nombre anterior da «No existe…» en esas filas.
- **Usuario borrado:** deja `updated_by_id` y `perfil_id` en nulo y su nombre en el historial.
- **Excel con números de fórmula** (2.4999999): se redondean a 3 decimales el marcaje y a 2 los PVP, y la vista previa muestra el valor redondeado.

## 6. Criterios de aceptación / hito de prueba

**Puerta técnica** (`qa`, después `seguridad` con `sonnet` y `pruebas` con `haiku`):

- [ ] `0052` aplicada en Vector2 con el MCP (proyecto `vector-two`, nunca `lukers-compras`) y registrada en `migraciones_aplicadas`.
- [x] `0052` idempotente: aplicarla dos veces no cambia nada (validado en la base local).
- [x] `scripts/humo-0052.sql` en verde (92 comprobaciones, base local):
  - `check` en sus bordes;
  - inmutabilidad;
  - privilegios: `anon` y `authenticated` sin nada; `service_role` solo con `select, insert` en las dos tablas de solo inserción;
  - semilla v1;
  - todo o nada de la importación.
- [x] Prueba de integración de dos conexiones en verde (R8; `scripts/integracion-0052.ts`, 22 comprobaciones).
- [ ] Tipos regenerados; `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` limpios. *Al cerrar la documentación (2026-12-07):* tipos escritos a mano en `database.types.ts` con `deriva-tipos` en verde; lint, `tsc` y vitest limpios (9 642 pruebas, 2 omitidas, 436 archivos); falta confirmar `npm run build` antes del commit.
- [x] Todas las rutas empiezan con su guard; R18 y R19 en verde (`tests/api.guards.estatico.test.ts`, `tests/precios-objetivo.handlers.test.ts`, `tests/precios-objetivo.estatico.test.ts`).
- [ ] Auditoría de seguridad sin críticos ni altos.

**Hito para Javier** (sección **AC** de `docs/pruebas/cowork-checklist.md`, ya agregada). La versión al pie del menú es la `0.25.0 · M15`.

1. [ ] **Entrada y cabecera.** Como planner: Maestros → «Precios objetivo». La banda dice «Parámetros v1 · Perú 1.00 · Panamá 1.25 · USA 1.35 · Europa 1.30 · Asia 1.30 · US$ 3.50 · € 4.10 · IGV 18 %». El contador muestra cuántas combinaciones del plan faltan.
2. [ ] **Definir una combinación.**
   - Filtrar «Del plan sin definir» y definir una combinación real con PVP máximo, mínimo y marcaje. La vista previa y la fila muestran los cinco orígenes.
   - Con 99.90 / 49.90 / 2.5 deben salir: Perú S/ 33.86 – 16.92 (con IGV 39.96 – 19.96), Panamá US$ 7.74 – 3.87, USA US$ 7.17 – 3.58, Europa € 6.35 – 3.17 y Asia US$ 7.44 – 3.72.
   - **Confirmar que la fórmula es la que usas.**
3. [ ] **Validaciones.** Un mínimo mayor que el máximo y un marcaje 0 no dejan guardar, y la pantalla explica por qué. Un marcaje 0.8 avisa sin bloquear.
4. [ ] **Historial de una fila.** Editar la misma combinación y abrir su historial: antes → después, quién, cuándo y versión de parámetros.
5. [ ] **Excel.** Descargar el Excel con «Del plan sin definir», llenar unas filas, importarlo, revisar el reporte previo y aplicar. En Historial, «Ver esta importación» muestra solo esas filas. Importar otra vez el mismo archivo: todo «sin cambios».
6. [ ] **Parámetros.**
   - Guardar el TC USD en 3.60 con una nota. Panamá, USA y Asia bajan (99.90 / 2.5 → 7.53, 6.97 y 7.24); Perú y Europa no cambian.
   - Volver a 3.50 (v3). Las tres versiones quedan en la lista.
   - Ver el aviso de proveedores sin país.
7. [ ] **Quitar y reactivar.** Quitar una definición: vuelve a «Sin definir» y el historial lo registra. [Definir] sobre ella abre los últimos valores; guardar queda como «reactivar».
8. [ ] **Concurrencia.** Abrir la misma combinación en dos pestañas y guardar en las dos: la segunda avisa que alguien guardó antes.
9. [ ] **Comprador.** Como comprador, en el celular (390 px): entra con «Definidas», busca una línea y ve los cinco orígenes en cinco renglones, los parámetros y el historial. Puede descargar el Excel y no ve ningún botón de escritura.

## 7. Fuera de alcance

**E2 de M15** (entrega posterior, con la versión siguiente libre al cerrar). Su migración solo agrega `paises_origen` (§2.8).

- **Mapa país → origen**, versionado en `parametros_teoricos`, con la semilla de §2.8 editable en la pestaña de parámetros.
- **Alerta en la captura de compras** (formulario de línea de 08g):
  - Cuando el costo unitario supera el objetivo máximo de su GML × agrupación en el **origen del proveedor**: «Costo US$ 8.10 sobre el objetivo máximo US$ 7.17 (USA) de HOMBRE · URBANO · DENIM × RECONOCIDO». Es un aviso que no bloquea, con el mínimo como referencia («por debajo del mínimo» informa, no alarma).
  - La agrupación de la línea es la de la **unidad** de su marca (`marcas_unidad`, la cabeza del conjunto); la línea al barrer usa su `agrupacion_marca_id`.
  - Un proveedor sin origen da «sin origen: completa el país del proveedor» y nunca se compara por la moneda.
  - Si la moneda de la compra no es la del origen (por ejemplo, PEN con un proveedor de Estados Unidos), el aviso es «moneda distinta de la del origen» y no se convierte.
  - EUR exige ampliar el catálogo zod `MONEDAS` de compras; no pide migración porque la columna es texto.
- **Las 37 compras de proveedores de Estados Unidos en PEN** se revisan antes de construir la E2 (pregunta 3).
- La misma marca en la lista y el detalle de Compras, y en Huecos (como el semáforo de COTV).

**Para otras fichas:**

- **Proformas (08c E2):** CV esperado con el factor y el TC del origen del proveedor (§2.6), y PVP sugerido con el marcaje de la combinación en vez del 13,4 global (se decide al especificar E2).
- **Marcaje real** de cada combinación (venta neta ÷ costo vendido de M5, últimos 12 meses) como referencia junto al definido. Usa costos y soles de M5, que el comprador no ve (decisión 113); iría solo para admin y planner, en una entrega aparte.
- **Otras dimensiones:** precios por equivalencia (nodos GMLE), por marca o por talla, y marcaje distinto por origen (pregunta 1).
- **Vigencias** por año o temporada; hoy hay una sola tabla vigente con historial.
- **Tipo de cambio y monedas:** tipo de cambio automático (SUNAT, SBS), monedas distintas de PEN, USD y EUR, y orígenes nuevos (un origen nuevo pide columna y migración).
- **Edición masiva:** copia masiva en pantalla (se cubre con el Excel) y quitar definiciones por importación.

## 8. Plan de construcción

El orden es `datos` → `backend` + `frontend` → `qa` → `seguridad` → `pruebas` → `documentador`, y los tres que programan corren con `opus`. Cada archivo tiene un solo dueño y ningún agente toca archivos de otro.

| Tanda | Dueño | Archivos (exclusivos) |
|---|---|---|
| T0 | `backend` | `src/lib/precios-objetivo/tipos-api.ts`, `esquemas.ts`, `origenes.ts` y `calculo.ts` (contrato y cálculo compartidos, con `redondearMitadArriba`), y sus pruebas `src/lib/precios-objetivo/__tests__/{calculo,esquemas}.test.ts`. Va antes que nadie; `frontend` los importa y no los edita |
| T1 | `datos` | `supabase/migrations/0052_precios_objetivo.sql`, `scripts/humo-0052.sql`, `scripts/integracion-0052.ts`, `src/lib/supabase/database.types.ts` (regenerado) |
| T2 | `backend` | `src/lib/precios-objetivo/{reglas,importar,consultas,servicio}.ts` y sus pruebas; `src/lib/api/celdas.ts` (`leerDecimalCelda`) y su prueba; `src/lib/proyeccion/servicio.ts` (solo `export` de `buscarCerrada`, sin cambiar su cuerpo); `src/app/api/precios-objetivo/route.ts`, `[id]/quitar/route.ts`, `historial/route.ts`, `importar/route.ts`, `parametros/route.ts`; pruebas de guardas y estáticas (`src/app/api/precios-objetivo/__tests__/**`) |
| T3 | `frontend` | `src/app/(app)/maestros/precios-objetivo/**` (página y paneles); `src/components/precios-objetivo/**`: `tabla-precios.tsx`, `formulario-precio.tsx`, `panel-parametros.tsx`, `panel-historial.tsx`, `importar-precios.tsx`, `descarga.ts`; `src/lib/nav.ts` (una entrada) y la prueba estática de la pantalla (`src/components/precios-objetivo/__tests__/**`) |
| T4 | `qa` · `seguridad` · `pruebas` | La puerta técnica de §6. Solo lectura, salvo las correcciones que vuelven a su dueño |
| T5 | `documentador` | `docs/PLAN.md` (§4 tabla del modelo, §5 estado y reservas), `docs/DECISIONES.md` (263 a 274), `docs/CHANGELOG.md`, la sección AC de `docs/pruebas/cowork-checklist.md`, las notas en `docs/modulos/08c-proveedores-y-fotos-de-compras.md` §2.6 y R19 y en `08d-paridad-cotbv.md` (§2.6 de esta ficha), esta ficha (estado «Hecho») y `src/lib/version.ts` (`APP_VERSION = "0.25.0 · M15"`) |

## 9. Decisiones (registradas en `docs/DECISIONES.md`, 263 a 274)

- **263 · M15 es un módulo nuevo, no una entrega de M8.** Toma la versión `0.25.0 · M15` y la migración `0052` (o las siguientes libres al cerrar); commits `M15:`. *Por qué:* es un maestro que leen Compras y Proformas, como M13.
- **264 · Fórmula.** `objetivo_o = PVP ÷ (1 + IGV) ÷ marcaje ÷ factor_o ÷ TC(moneda_o)`, con TC 1 para soles y redondeo mitad hacia arriba a 2 decimales solo al final. El PVP es precio de etiqueta con IGV. El marcaje es PVP sin IGV ÷ costo puesto sin IGV (el inverso del CV de COTV). Perú se muestra sin IGV y, debajo, con IGV.
- **265 · Los precios objetivo se calculan, no se guardan.** Solo se guardan PVP máximo, PVP mínimo y marcaje por combinación, y los parámetros versionados.
- **266 · Una fila por GML × agrupación de marca, para siempre.** «Sin definir» = sin fila activa. Quitar desactiva y volver a definir reactiva con la revisión de la fila inactiva; nunca se borra. El historial (`precio_objetivo_eventos`) es de solo inserción, con la foto del nombre, el lote de importación y la versión de parámetros vigente.
- **267 · `parametros_teoricos` es la única fuente** de los cinco factores por origen, el TC USD, el TC EUR y el IGV en Vector2. Es versionada, de solo inserción y con semilla v1 (1 · 1,25 · 1,35 · 1,30 · 1,30 · 3,5 · 4,1 · 18 %). Las columnas `factor_importacion`, `tipo_cambio`, `igv_pct` y `factor_local` de 08c §2.6 dejan de existir, y el CV de Proformas usa el factor y el TC del origen del proveedor. Recorta la reservada 89.
- **268 · Cinco orígenes con moneda fija en el código** (Javier, 2026-12-05): Perú en PEN; Panamá, USA y Asia en USD; Europa en EUR. La moneda no es un parámetro editable.
- **269 · El origen de una compra sale del país del proveedor**, con Europa y Asia como bloques (Javier, 2026-12-05). El mapa `paises_origen` va versionado en `parametros_teoricos` y llega con la E2. Sin país, con «Otro» o con un país fuera del mapa no hay origen: nunca se cae a la moneda de la compra ni se convierte por moneda sola.
- **270 · Roles.** Admin y planner definen, editan, reactivan, quitan, importan y guardan parámetros. El comprador ve todo, incluidos los PVP y el marcaje, descarga el Excel y entra con el filtro «Definidas». *Por qué:* lo necesita para negociar, y no es venta real de M5.
- **271 · Menú.** Maestros → «Precios objetivo», sin `roles`, con las pestañas Precios, Parámetros teóricos e Historial.
- **272 · Importación todo o nada.** Tres celdas vacías = sin cambio; una fila igual a lo guardado es `sin_cambios` aunque no esté vigente; una fila incompleta, repetida, inválida o no vigente con cambios bloquea el archivo entero. La huella de la vista previa, las revisiones bajo candado y el `unique_violation` atrapado impiden pisar cambios ajenos. Importar nunca quita.
- **273 · «Del plan»** = el par tiene unidades en el horizonte de la misma cerrada que usa Flujo. Solo marca y filtra; no restringe qué se puede definir.
- **274 · La alerta en la captura de compras es la E2 de M15**, no bloquea y compara solo en el origen del proveedor.

## 10. Riesgos

1. **La fórmula no es la de Javier.** Mitigación: queda aislada en `calculo.ts` y sus casos. Cambiarla después no pide migración, porque los objetivos no se guardan. El hito la confirma con un caso real (paso 2).
2. **Dos fuentes de factor y TC** si 08c E2 se construye con su §2.6 tal cual. Mitigación: §2.6 de esta ficha y la nota del `documentador` en 08c y 08d.
3. **Tamaño de la tabla:** 2 950 combinaciones. Mitigación: catálogos aparte en la respuesta, agrupación plegada por género × mundo, búsqueda por línea y filtros por defecto según el rol. Si el render en 390 px se pone lento, se pagina por grupo sin cambiar el contrato.
4. **Proveedores sin país o mal registrados** dejarían la alerta de la E2 sin origen. Mitigación: el aviso de la E1 y la revisión de las 37 compras en PEN antes de la E2.

## 11. Preguntas abiertas para Javier (ninguna bloquea: si no respondes, se construye con la recomendación)

1. **Un solo marcaje para todos los orígenes.** ¿Un mismo marcaje por GML × agrupación vale para Perú, Panamá, USA, Europa y Asia? *Recomendación: sí. El factor y el tipo de cambio de cada origen ya recogen la diferencia de costo.*
2. **Países sin bloque claro** (resto de América, también Puerto Rico y Canadá, Turquía, Emiratos, Australia, Nueva Zelanda, Sudáfrica, «Otro»). *Recomendación: quedan sin origen hasta que digas a cuál van; la alerta los marca «sin origen». Afecta a la E2, no a esta entrega.*
3. **Las 37 compras de proveedores de Estados Unidos registradas en soles.** *Recomendación: probablemente están en dólares; revisarlas contigo antes de la E2, porque la alerta no convierte monedas y diría «moneda distinta de la del origen».*
4. **Proveedor intermediario.** ¿Un proveedor de Panamá que vende mercadería de Asia se compara con Panamá? *Recomendación: sí, el proveedor sigue su país; su factor (1,25) ya refleja que compras en Panamá.*
5. **Perú con y sin IGV.** *Recomendación: el objetivo se muestra sin IGV y debajo, en pequeño, con IGV.*
6. **Aviso de PVP que no termina en 9,90.** *Recomendación: sin aviso, salvo que confirmes que todos tus PVP terminan en 9,90; entonces se agrega como aviso que no bloquea.*

## 12. Cambios respecto de la versión del 2026-12-05

| Origen | Cambio | Dónde |
|---|---|---|
| Javier | Factor por origen, cinco orígenes, moneda fija, origen por país del proveedor | §0, §1, §2.3, §2.4, §2.8, §4, §9 (264, 267 a 269, 274) |
| B1 | `parametros_teoricos` con cinco factores, sin `factor_importacion` ni `factor_local`; moneda en `origenes.ts`; tabla de §2.4 recalculada; hito y §2.6 ajustados | §2.3, §2.4, §2.6, §6 |
| I1 | `paises_origen` versionado, en la E2 (no en la `0052`); semilla propuesta; sin país = sin origen, nunca por moneda; aviso de proveedores sin país en la E1 | §2.8, §4.3, §7 |
| I2 | `leerTodo` con orden estable en toda lectura grande; prueba con más de 1 000 filas | §2.7, R14 |
| I3 | «Del plan» con consulta liviana sobre la cerrada y el horizonte de Flujo, con unidades > 0 | §2.7, R13 |
| I4 | Reactivar manda la revisión de la fila inactiva y prellena | §2.5, §4.2, R7 |
| I5 | Orden de clasificación del importador; GML y agrupaciones inactivos se encuentran; vigencia solo si hay cambio | §4.2, R10 |
| I6 | `leerDecimalCelda` nuevo en `celdas.ts`; `leerCosto` no se toca | §3.3, R12 |
| I7 | El comprador entra con «Definidas» y búsqueda por línea | §4.2, R18 |
| I8 | Eventos con `lote_id` y `combinacion`; historial por cursor | §2.2, §3.2, §4.4 |
| I9 | La importación atrapa `unique_violation` → `precios_cambiaron` | §2.5, R10 |
| I10 | `parametros_version_vista` y `aviso_parametros` | §3.2, R16 |
| Menores | 590 GML, 2 950 combinaciones y 1 606 pares; `check` iguales a zod; redondeo de parámetros y `sin_cambios` = 200; el nodo sigue a su `id`; tercer decimal visible; acciones por estado; cinco renglones en 390 px y diez columnas calculadas en el Excel; redondeo mitad hacia arriba seguro (1,005); catálogos aparte; concurrencia en prueba de integración; el hito acepta la versión que toque; la 262 existe y se empieza en la 263 | varias |

## 13. Cambios respecto a la especificación (construido en `0.25.0 · M15`, 2026-12-07)

Lo construido sigue esta ficha salvo en los puntos siguientes. Ninguno cambia lo que Javier ve en el hito; son ajustes que salieron al programar y que un lector de la ficha podría echar en falta en el código.

1. **Las pruebas viven en `tests/`, no en carpetas `__tests__`.** §8 asignaba `src/lib/precios-objetivo/__tests__/`, `src/app/api/precios-objetivo/__tests__/` y `src/components/precios-objetivo/__tests__/`. El repo guarda todas sus pruebas en `tests/` con el prefijo del módulo, y M15 sigue esa convención: `tests/precios-objetivo.{calculo,esquemas,reglas,importar,plan,handlers,estatico}.test.ts`, las tres de pantalla (`pantalla.estatico`, `pantalla.vista`, `pantalla.render`) con su fixture, el doble de base `precios-objetivo.fake-db.ts` y la de integración del servicio contra Postgres local en `tests/integracion/precios-objetivo-servicio.int.test.ts` (corre con `npm run test:integracion`).
2. **«Del plan» lee la cerrada con `leerFilasConAnios` de M7**, no con una consulta propia a `proyeccion_filas` y `proyeccion_fila_anios` como decía §2.7, paso 4. La regla 44 de M7 deja esas tablas solo a `src/lib/proyeccion/consultas.ts`; M15 usa su lector con columnas ligeras y solo filas activas (paginado de a 1 000 por `clave, id`) y se queda con los años del horizonte. El resultado es el mismo: un par está en el plan si suma unidades > 0 en algún mes del horizonte de la cerrada que usa Flujo.
3. **`plan.anio` es el `anio_en_curso` de la cerrada encontrada.** La ficha no decía de dónde salía. Se toma de la cerrada que devuelve `buscarCerrada`, la misma que usa Flujo, para que la cabecera nombre el año del plan que de verdad se leyó.
4. **`leerDecimalCelda` rechaza las comas ambiguas.** Además de `1,2,3`, da inválido un texto con una sola coma seguida de tres dígitos y sin punto (`2,569`, `1,299`): podría ser el marcaje 2,569 o el número 2 569, y adivinar mal un marcaje mueve todos los objetivos de la fila sin que nadie lo note. La celda se marca `numero_invalido` y la vista previa pide corregirla. Con punto decimal (`1,299.90`) o con un número de Excel no hay ambigüedad y se lee.
5. **Función extra `precio_objetivo_resumen(p_accion, p_antes, p_despues)`** en la `0052`, además de las cuatro de §2.5. Arma el texto `resumen` del evento («PVP máx 89.90 → 99.90 · marcaje 2.400 → 2.500», «Crea · PVP 99.90 – 49.90 · marcaje 2.500»), con punto decimal fijo e independiente del idioma de la base. Es pura (`immutable`), no escribe y solo la tiene `service_role`; la usan `guardar_precio_objetivo`, `quitar_precio_objetivo` e `importar_precios_objetivo`, para que la pantalla y la importación escriban el mismo texto.
6. **El reporte de `aplicar` trae `lote_id`.** `ReporteImportacionPreciosApi` suma `lote_id?: string | null`: con `aplicar`, el lote de los eventos escritos (nulo si no había nada que escribir); con `previsualizar` no viene. Así la pantalla puede ofrecer «Ver esta importación» apenas termina de aplicar.
7. **El historial filtra por `lote_id`.** `historialQuerySchema` (§3.2) suma `lote_id?: uuid`, que es lo que hace funcionar «Ver esta importación» de §4.4. Se combina con `precio_objetivo_id` y con el cursor.
