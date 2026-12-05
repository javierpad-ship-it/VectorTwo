# M15 · Precios objetivo de compra por GML × agrupación de marca y parámetros teóricos

> **Estado: especificada el 2026-12-05, sin construir. Pendiente de que Javier la apruebe y responda las preguntas de §11** (ninguna bloquea: si no responde, se construye con la recomendación de cada una). Conviene pasarla por el `arquitecto-revisor` (opus) antes de construir.
>
> - **Id: M15**, módulo nuevo. No es una entrega de M8: es un maestro propio que leen después Compras (la alerta de §7, E2 de esta ficha) y las Proformas de 08c E2. Por eso no toma letra de M8 (`08h`), como M13 Intercompany, que también es un maestro que lee M8.
> - **Migración propuesta: `0052_precios_objetivo.sql`** (la siguiente libre después de la `0051`, si M15 es la próxima entrega en cerrar; si otra cierra antes, toma la siguiente libre, decisión 48). Humo: `scripts/humo-0052.sql`.
> - **Versión propuesta: `0.25.0 · M15`**: trae migración y pantalla nuevas, así que toma la siguiente versión menor libre después de la `0.24.1 · M8 e` (regla de 08b-1b, PLAN §5). No se toca `src/lib/version.ts` hasta cerrar.
> - **Decisiones propuestas: 263 a 272** (§9). La 262 queda reservada para otra regla.
> - Commits `M15:`. Sin datos reales en pruebas ni en el humo: GML sintéticos (HOMBRE · URBANO · DENIM, MUJER · CASUAL · BLUSAS), agrupaciones de la semilla de M2 (ULTRA LOW, RECONOCIDO), planner P, comprador C, admin A.
> - Convención de números: en el texto, la coma decimal de Javier (1,3; 3,5); en pantalla y en los ejemplos de pantalla, el formato `es-PE` de Vector2 (`1.30`, `S/ 99.90`), igual que el resto del sistema (`src/lib/formato.ts`).

## 0. Punto de partida (verificado en el repo el 2026-12-05)

**Pedido de Javier (2026-12-05), literal.** «Lo que necesito como una nueva sección es definir un PVP máximo y un PVP mínimo, marcaje y por tanto precio objetivo de compra en Perú, USA y Europa para cada GML - agrupación de marca. Un mantenimiento para definir factor de importación teórico (1.3). Y tipo de cambio teórico de dólares (3.5) y euros (4.1).»

| Pieza | Qué hay hoy |
|---|---|
| GML | `genero_mundo_linea` (M1): unas 556 GML importadas en M1; vigente = el nodo y su género, mundo y línea activos (`nodoVigente`, regla 13 de M1). `nivel_planificacion` GML o GMLE no cambia nada aquí: el precio objetivo es por GML |
| Agrupación de marca | `agrupaciones_marca` (M2): semilla de 5 (ULTRA LOW, MID VALUE, VALOR, RECONOCIDO, PREMIUM), editable; `marcas.agrupacion_marca_id` obligatoria; en los conjuntos manda la cabeza (`marcas_unidad`, 02b) |
| GML × agrupación como unidad | Ya es la fila de M7 (`proyeccion_filas.gml_id` + `agrupacion_marca_id`) y la de Huecos y Flujo de M8. Las líneas de compra llevan `genero_mundo_linea_id`, `marca_id` y `agrupacion_marca_id` (0025) |
| Costo de compra | `compra_lineas.costo_unitario numeric(12,4)` en la moneda de la compra; `compras.moneda` es catálogo zod `PEN \| USD` (sin `EUR`); el costo es siempre FOB (decisión 102) |
| Parámetros de precio | Solo especificados en 08c E2 (§2.6 `parametros_precio`, versionada e insert-only: `markup` 13,4, `factor_importacion` 1,3, `tipo_cambio` 3,4, `igv_pct` 18, `markup_local` 3,94, `factor_local` 1). **Sin construir**; la decisión 89 sigue reservada |
| Fórmula de COTV (`cotbv2/lib/pricing.ts`) | PVP sugerido = FOB × 13,4 redondeado a X9,90; CV % = FOB × factor × TC × (1 + IGV) ÷ PVP × 100. Es decir, **el CV de COTV es el inverso del marcaje** de esta ficha (§2.4) |
| Precedente en COTV | `otb_needs.pvp_objetivo` y `otb_needs.fob_objetivo` por necesidad (género, línea, mundo, agrupación), y la tarjeta de necesidad pinta en rojo el FOB promedio comprado si supera el FOB objetivo (`components/NeedCard.tsx`). Los datos de ejemplo (`lib/sample-data.ts`) cuadran exactos con **FOB objetivo = PVP ÷ 1,18 ÷ 2,5 ÷ 1,3 ÷ TC** (TC 3,40 en dos filas y 3,45 en las otras dos; 75 → 5,75; 129,9 → 9,96; 99,9 → 7,55; 49,9 → 3,77). Funcionó como idea (un objetivo por combinación y un semáforo al comprar); falló en que cada necesidad lo traía escrito a mano en cada viaje, sin parámetros comunes ni historial |
| Vector-One | No tiene nada de precios objetivo, marcaje ni tipo de cambio (búsqueda sin resultados) |

**Lo que se deduce y se confirma con Javier (§11):** el PVP es el precio de etiqueta con IGV; el marcaje es PVP sin IGV ÷ costo puesto en soles sin IGV (equivale a PVP con IGV ÷ (costo puesto × 1,18)); el precio objetivo de compra se obtiene deshaciendo esa cadena hacia el costo en cada origen.

## 1. Objetivo

Javier y los compradores negocian sin una referencia común de cuánto se puede pagar por una prenda según dónde se compre. M15 guarda, para cada combinación **GML × agrupación de marca**, el rango de precio de venta en tienda (PVP máximo y mínimo) y el marcaje que se quiere obtener. De ahí se **calcula, sin guardarlo**, el precio objetivo de compra máximo y mínimo en tres orígenes: Perú (soles), USA (dólares) y Europa (euros). El cálculo usa unos **parámetros teóricos versionados**: factor de importación 1,3, tipo de cambio 3,5 para el dólar y 4,1 para el euro. Es la base de la alerta posterior en la captura de compras (§7), que no entra en la primera entrega.

## 2. Modelo de datos (`0052_precios_objetivo.sql`)

Tres tablas y cuatro funciones de escritura. Convenciones de PLAN §4: español, `id uuid`, RLS activo sin políticas, `revoke` a `public`, `anon` y `authenticated` y `grant` solo a `service_role` en cada objeto nuevo. Las dos tablas de solo inserción son la misma excepción documentada que `compra_eventos` y `proveedor_eventos` (sin `activo` ni `updated_at`). La migración es idempotente y termina insertándose en `public.migraciones_aplicadas`.

### 2.1 `precios_objetivo` (editable; una fila por GML × agrupación de marca)

| Columna | Tipo | Regla | Por qué |
|---|---|---|---|
| `id` | `uuid` pk | `default gen_random_uuid()` | |
| `genero_mundo_linea_id` | `uuid not null` | FK → `genero_mundo_linea` `on delete restrict` | Un GML con precios no se borra; se desactiva en M1 |
| `agrupacion_marca_id` | `uuid not null` | FK → `agrupaciones_marca` `on delete restrict`; índice propio | Igual |
| `pvp_maximo` | `numeric(10,2) not null` | `check (pvp_maximo > 0)` | Precio de etiqueta en soles, con IGV (§2.4) |
| `pvp_minimo` | `numeric(10,2) not null` | `check (pvp_minimo > 0)`; `check (pvp_minimo <= pvp_maximo)` | Mínimo igual al máximo es válido: precio único |
| `marcaje` | `numeric(6,3) not null` | `check (marcaje > 0)` | Un solo marcaje por fila, para el máximo y el mínimo (pregunta 4). Tres decimales porque 2,569 (el 13,4 de COTV con TC 3,4) es un valor real |
| `nota` | `text null` | `check (nota is null or length(nota) <= 200)` | «PVP según competencia», «solo outlet» |
| `revision` | `integer not null default 1` | `check (revision >= 1)` | Concurrencia optimista: dos personas editando la misma fila (`409 precio_cambio`) |
| `updated_by_id` | `uuid null` | FK → `perfiles` `on delete set null`; índice | Último que guardó, como `proveedores` (08c) |
| `updated_by_nombre` | `text null` | ≤ 120 | Se conserva aunque se borre el usuario |
| `activo` | `boolean not null default true` | **con uso** | «Quitar» una definición pone `false` y conserva los valores; volver a definirla reactiva la misma fila. La fila nunca se borra porque el historial la referencia |
| `created_at`, `updated_at` | `timestamptz not null default now()` | trigger `set_updated_at` con `public.tg_set_updated_at()` | Convención |

- **Único `(genero_mundo_linea_id, agrupacion_marca_id)`**, sin filtrar por `activo` (`precios_objetivo_par_uidx`): una combinación tiene a lo sumo una fila en toda su vida, y su historial es uno solo. Cubre también la búsqueda por GML.
- **«Sin definir»** = no hay fila o la fila está inactiva. No se crean filas vacías: las combinaciones sin definir se arman en memoria con el producto de GML vigentes × agrupaciones activas (como la matriz de responsables de M1b).
- **No se guardan los precios objetivo** (Perú, USA, Europa): se calculan al leer con los parámetros vigentes (§2.4). Así, cambiar el tipo de cambio mueve todos los objetivos a la vez, sin recalcular ni migrar nada.
- **Sin seed.**

### 2.2 `precio_objetivo_eventos` (solo inserción; el historial de cada fila)

| Columna | Tipo | Regla |
|---|---|---|
| `id` | `uuid` pk | |
| `precio_objetivo_id` | `uuid not null` | FK → `precios_objetivo` `on delete restrict`; índice `(precio_objetivo_id, created_at desc)` |
| `accion` | `text not null` | `check (accion in ('crear', 'editar', 'quitar', 'reactivar'))` |
| `origen` | `text not null` | `check (origen in ('pantalla', 'importacion'))` |
| `archivo_nombre` | `text null` | ≤ 200; solo con `origen = 'importacion'` (`check`) |
| `antes`, `despues` | `jsonb null` | `{ pvp_maximo, pvp_minimo, marcaje, nota, activo }`; `antes` nulo al crear |
| `resumen` | `text null` | ≤ 500, legible: «PVP máx 89.90 → 99.90 · marcaje 2.400 → 2.500» |
| `parametros_version` | `integer not null` | La versión de parámetros vigente al escribir: permite reconstruir qué objetivo veía quien guardó |
| `perfil_id` | `uuid null` | FK → `perfiles` `on delete set null`; índice |
| `usuario_nombre` | `text null` | ≤ 120 |
| `created_at` | `timestamptz not null default now()` | índice `(created_at desc)` para el historial general |

Inmutable por trigger (`tg_precio_objetivo_eventos_inmutable`) contra `update`, `delete` y `truncate`, también para `service_role`; la única excepción es el `update` que solo pone `perfil_id` en nulo al borrar un usuario (decisión 60). `service_role` solo con `select` e `insert` (patrón de la `0035`).

### 2.3 `parametros_teoricos` (solo inserción, versionada; la configuración común)

| Columna | Tipo | Regla | Valor de la v1 |
|---|---|---|---|
| `id` | `uuid` pk | | |
| `version` | `integer not null` | único; `check (version >= 1)`; la siguiente la asigna la función bajo candado | 1 |
| `factor_importacion` | `numeric(6,3) not null` | `check (> 0)` | **1,300** |
| `tipo_cambio_usd` | `numeric(8,4) not null` | `check (> 0)`; soles por dólar | **3,5000** |
| `tipo_cambio_eur` | `numeric(8,4) not null` | `check (> 0)`; soles por euro | **4,1000** |
| `igv_pct` | `numeric(5,2) not null` | `check (between 0 and 100)`; guarda 18, no 0,18 | **18,00** |
| `factor_local` | `numeric(6,3) not null default 1` | `check (> 0)`; factor de una compra en Perú | **1,000** (pregunta 2) |
| `nota` | `text null` | ≤ 200 | «Valores iniciales pedidos por Javier (2026-12-05)» |
| `perfil_id` | `uuid null` | FK → `perfiles` `on delete set null`; índice | nulo |
| `usuario_nombre` | `text null` | ≤ 120 | «Sistema» |
| `created_at` | `timestamptz not null default now()` | | |

- **Vigente = la de `version` máxima.** Nunca se edita una versión: guardar crea la siguiente. Inmutable por trigger como 2.2 (misma excepción de `perfil_id`), `service_role` con `select` e `insert`.
- **Con semilla v1** (`insert … select … where not exists (select 1 from public.parametros_teoricos)`), a diferencia de 08c §2.6, que no sembraba. *Por qué:* Javier dio los valores; así siempre hay una versión que citar en la pantalla, el Excel y el historial (`parametros_version not null`), y no hacen falta «valores por defecto sin versión guardada» en el código.
- **`igv_pct` y `factor_local` no los pidió Javier, pero la fórmula los necesita** (§2.4). Se muestran y se editan en el mismo formulario. `factor_local` = 1 deja Perú sin factor; si Javier dice que una compra local lleva un factor (flete, comisión), basta con guardar otra versión, sin migración. Se añaden ahora porque una columna creada no se borra (sin `DROP`) y añadirla después pediría otra migración.
- **Un solo factor de importación para USA y Europa**, como lo pidió Javier (pregunta 3).

### 2.4 Fórmula (derivada, nunca guardada; `src/lib/precios-objetivo/calculo.ts`, lógica pura)

Con `g = 1 + igv_pct / 100`:

```
costo puesto objetivo (S/ sin IGV)     C  = PVP ÷ g ÷ marcaje
Perú   (S/ sin IGV, compra local)          = C ÷ factor_local
USA    (USD, FOB)                          = C ÷ factor_importacion ÷ tipo_cambio_usd
Europa (EUR, FOB)                          = C ÷ factor_importacion ÷ tipo_cambio_eur
```

Se calcula dos veces por fila: con `pvp_maximo` sale el **objetivo máximo** y con `pvp_minimo`, el **objetivo mínimo**. Sin redondeos intermedios; cada resultado se redondea a 2 decimales (mitad hacia arriba) al final, que es lo que se muestra, se exporta y se compara en la alerta futura.

- **Marcaje = PVP sin IGV ÷ costo puesto en soles sin IGV** = PVP ÷ (costo FOB × factor × TC × g). Es exactamente el inverso del CV de COTV y de 08c R19 (`CV = costo × factor × tc × (1 + igv) ÷ PVP`): con marcaje 2,5, el CV esperado es 40 %. Así M15 y las Proformas hablan del mismo número.
- **El PVP incluye IGV**: es el precio de etiqueta (en Perú el precio al consumidor se exhibe con impuestos). La venta de M5 es neta de IGV, por eso se divide entre `g` antes de aplicar el marcaje.
- **El costo en Perú se expresa sin IGV**: el IGV de la compra local es crédito fiscal (pregunta 2).
- **Casos sintéticos** (parámetros v1: 1,3 · 3,5 · 4,1 · 18 % · local 1):

| PVP | Marcaje | Perú S/ | USA US$ | Europa € |
|---|---|---|---|---|
| 99.90 (máx) | 2.500 | 33.86 | 7.44 | 6.35 |
| 49.90 (mín) | 2.500 | 16.92 | 3.72 | 3.17 |
| 129.90 (máx) | 2.600 | 42.34 | 9.31 | 7.94 |
| 39.90 (mín) | 2.600 | 13.01 | 2.86 | 2.44 |
| 99.90 con TC USD 3.60 (v2) | 2.500 | 33.86 | **7.24** | 6.35 |

  Comprobación contra COTV: PVP 75, marcaje 2,5, factor 1,3, TC 3,4 → 5,75 USD, igual que su dato de ejemplo.

### 2.5 Funciones (plpgsql, `security invoker`, `set search_path = ''`, solo `service_role`, `returns jsonb` con `{ ok: true, … }` o `{ ok: false, motivo }`)

| Función | Qué hace | `motivo` posibles |
|---|---|---|
| `guardar_precio_objetivo(p_gml uuid, p_agrupacion uuid, p_revision int, p_valores jsonb, p_actor jsonb)` | Comprueba que el GML esté vigente (nodo, género, mundo y línea activos) y la agrupación activa. Busca la fila del par `for update`. **Sin fila**: exige `p_revision` nulo, inserta y escribe el evento `crear`. **Con fila**: exige `p_revision = revision`; si está inactiva, la reactiva con los valores nuevos (`reactivar`); si está activa y algo cambió, actualiza (`editar`); si nada cambió, no escribe. Sube `revision`, pone `updated_by_*` y escribe el evento con `parametros_version` = vigente. Atrapa `unique_violation` (dos altas a la vez) como `precio_cambio` | `combinacion_no_vigente`, `gml_no_encontrado`, `agrupacion_no_encontrada`, `precio_cambio`, `sin_cambios` (con `ok: true`) |
| `quitar_precio_objetivo(p_id uuid, p_revision int, p_actor jsonb)` | Bloquea la fila, compara `revision`, pone `activo = false`, sube `revision`, evento `quitar`. Se permite también en combinaciones ya no vigentes (para limpiar) | `no_encontrado`, `precio_cambio`, `ya_quitado` |
| `importar_precios_objetivo(p_filas jsonb, p_archivo text, p_actor jsonb)` | Hasta 5 000 filas `{ gml_id, agrupacion_marca_id, revision_esperada (nula si no había fila), pvp_maximo, pvp_minimo, marcaje, nota }`, ya validadas y clasificadas por la API. Bloquea las filas existentes en orden `(genero_mundo_linea_id, agrupacion_marca_id)` para no interbloquear, vuelve a comprobar vigencia y `revision` de **todas** y, si alguna no coincide, no escribe nada. Si todo cuadra, crea, edita o reactiva cada una con su evento (`origen = 'importacion'`, `archivo_nombre`). **Todo o nada**, en una transacción | `precios_cambiaron` (con `claves`), `combinacion_no_vigente` (con `claves`), `demasiadas_filas` |
| `guardar_parametros_teoricos(p_base_version int, p_parametros jsonb, p_actor jsonb)` | `pg_advisory_xact_lock` propio. Si la vigente no es `p_base_version`, rechaza. Si coincide e igual a la vigente en todos los valores, no escribe (`sin_cambios`). Si no, inserta `version + 1` | `parametros_cambiaron`, `sin_cambios` (con `ok: true`) |

`p_actor` = `{ perfil_id, usuario_nombre, rol }`, como en 08c. La API **no escribe tablas de M15 directamente**: solo `.rpc(` (prueba estática como la de 08c).

### 2.6 Relación con 08c E2 (`parametros_precio`, sin construir)

08c E2 especifica una tabla versionada con `markup`, `factor_importacion`, `tipo_cambio`, `igv_pct`, `markup_local` y `factor_local`. Tener las dos tablas daría dos tipos de cambio (3,4 en Proformas y 3,5 aquí) y dos factores que se pueden desalinear sin que nadie lo note, que es justo lo que 08c quiso evitar al sacar los parámetros de `localStorage`. Propuesta (decisión 267):

1. **`parametros_teoricos` es la única fuente** del factor de importación, los tipos de cambio, el IGV y el factor local en todo Vector2.
2. **08c E2 no crea esas columnas.** Su tabla se reduce a la política de precio sugerido: `markup` (13,4) y `markup_local` (3,94), o desaparece si Javier acepta que la Proforma sugiera el PVP con el **marcaje de la combinación** de la línea (`PVP sugerido = X9,90(costo × factor × TC × g × marcaje)`) y use el 13,4 solo cuando la combinación no esté definida (pregunta 7).
3. El CV esperado de las Proformas (R19 de 08c) se calcula con `tipo_cambio_usd` de aquí. Ojo: con 3,5 el CV no coincidirá con el de COTBV (3,4). El punto de 08d que compara el CV con COTBV tendrá que hacerse con la misma versión de parámetros o aceptar la diferencia.
4. Al aprobar esta ficha, el `documentador` anota en 08c §2.6 y en 08d que el factor, el TC y el IGV pasan a M15, y la decisión 89 (reservada) se registra con ese recorte cuando se construya E2.

### 2.7 Diagrama

```
generos ─┐
mundos  ─┼─► genero_mundo_linea (GML) ──┐
lineas  ─┘                              ├─► precios_objetivo (pvp_max, pvp_min, marcaje; único por par)
agrupaciones_marca ─────────────────────┘          │
                                                   └─► precio_objetivo_eventos (solo inserción)
parametros_teoricos (versionada, solo inserción; v1 = 1,3 · 3,5 · 4,1 · 18 % · 1)
          │
          └─► calculo.ts (puro) ─► objetivos Perú S/ · USA US$ · Europa € (máx y mín, sin guardar)
                                    ├─► pantalla M15 y Excel
                                    ├─► (E2 de M15) alerta en la captura de compras
                                    └─► (08c E2) CV esperado y PVP sugerido de Proformas
proyeccion_filas de la cerrada que usa Compras ─► «en el plan» (solo marca, no filtra)
```

## 3. Contratos de API

Handlers en `src/app/api/precios-objetivo/`. Cada uno empieza con su guard, valida con zod (`leerCuerpo` / `leerConsulta` de `src/lib/api/respuestas.ts`), llama a `src/lib/precios-objetivo/servicio.ts` y responde `ok(data)`. Los motivos de las funciones se traducen a HTTP con un mapa en `reglas.ts` (como `errorDeMotivo` de compras); los `409` llevan `codigo` con `errorConCodigo`.

### 3.1 Quién hace qué (decisión 268)

| Acción | admin | planner | comprador |
|---|---|---|---|
| Ver la tabla, los objetivos, los parámetros y el historial | sí | sí | **sí** (lo necesita para negociar) |
| Descargar el Excel | sí | sí | sí |
| Definir, editar o quitar una combinación | sí | sí | no (`403`) |
| Importar el Excel | sí | sí | no (`403`) |
| Guardar una versión de parámetros | sí | sí | no (`403`) |

Coincide con PLAN §3: el planner edita maestros y el comprador solo escribe lo que la tabla de roles enumera (aquí, nada).

### 3.2 Rutas

| Ruta | Método | Guard | Cuerpo / consulta (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/precios-objetivo` | GET | `requireUser` | — | `TablaPreciosObjetivoApi` (abajo) | `401`, `403` (inactivo) |
| `/api/precios-objetivo` | POST | `requirePlanner` | `guardarPrecioObjetivoSchema` | `{ accion: 'crear' \| 'editar' \| 'reactivar' \| 'sin_cambios', definicion: DefinicionApi }` (`201` al crear) | `400` validación; `404 gml_no_encontrado`, `404 agrupacion_no_encontrada`; `409 combinacion_no_vigente`; `409 precio_cambio` |
| `/api/precios-objetivo/[id]/quitar` | POST | `requirePlanner` | `{ revision: int ≥ 1 }`; `id` con `z.uuid()` | `{ definicion: DefinicionApi }` (inactiva) | `404 no_encontrado`; `409 precio_cambio`; `409 ya_quitado` |
| `/api/precios-objetivo/historial` | GET | `requireUser` | `historialQuerySchema = { precio_objetivo_id?: uuid, limite?: coerce int 1–1 000 (200) }` | `{ eventos: EventoPrecioApi[], hay_mas: boolean }`, más recientes primero | `400` |
| `/api/precios-objetivo/importar` | POST | `requirePlanner` | `importarPreciosObjetivoSchema` | `ReporteImportacionPreciosApi` | `400`; `409 precios_cambiaron` (con `claves`); `409 combinacion_no_vigente`; `413` (cuerpo > 6 MB, el de `leerCuerpo`) |
| `/api/precios-objetivo/parametros` | GET | `requireUser` | — | `{ vigente: ParametrosTeoricosApi, versiones: ParametrosTeoricosApi[] }` | — |
| `/api/precios-objetivo/parametros` | POST | `requirePlanner` | `guardarParametrosSchema` | `201` `{ vigente: ParametrosTeoricosApi, accion: 'guardada' \| 'sin_cambios' }` | `400`; `409 parametros_cambiaron` |

### 3.3 Esquemas (`src/lib/precios-objetivo/esquemas.ts`, mensajes en castellano)

```ts
const pvp = z.number("El PVP debe ser un número.")
  .positive("El PVP debe ser mayor que 0.").max(99_999.99, "El PVP no puede superar 99,999.99.")
  .transform(redondear2);
const marcaje = z.number("El marcaje debe ser un número.")
  .positive("El marcaje debe ser mayor que 0.").max(20, "El marcaje no puede superar 20.")   // atrapa 25 por 2,5
  .transform(redondear3);
const nota = z.string().trim().max(200, "La nota no puede superar 200 caracteres.").transform(v => v || null).nullish();

export const guardarPrecioObjetivoSchema = z.object({
  genero_mundo_linea_id: z.uuid(),
  agrupacion_marca_id: z.uuid(),
  revision: z.number().int().min(1).nullable(),            // null = la combinación no tenía fila
  pvp_maximo: pvp, pvp_minimo: pvp, marcaje, nota,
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
  huella_previa: z.string().regex(/^[0-9a-f]{32}$/).optional(),   // obligatoria con modo 'aplicar' (refine)
  filas: z.array(filaImportacionPreciosSchema).min(1, "No hay filas que importar.").max(5_000, "Se admiten hasta 5 000 filas por importación."),
});

export const guardarParametrosSchema = z.object({
  base_version: z.number().int().min(1),
  factor_importacion: z.number().min(0.5).max(5),          // 3 decimales
  tipo_cambio_usd: z.number().min(0.5).max(20),            // 4 decimales
  tipo_cambio_eur: z.number().min(0.5).max(20),
  igv_pct: z.number().min(0).max(100),                     // 2 decimales; guarda 18
  factor_local: z.number().min(0.5).max(5),
  nota,
});
```

Los números de las celdas se leen con el lector de decimales del importador de compras (`src/lib/compras/importar.ts`, «decimal ≥ 0 con hasta cuatro decimales: `38`, `22.5`, `22,5`, `1,234.56`»), que se mueve a `src/lib/api/celdas.ts` para compartirlo sin duplicarlo; acepta también `S/` delante del PVP (como `leerMonto` de M4).

### 3.4 Formas de respuesta (`src/lib/precios-objetivo/tipos-api.ts`)

```ts
type ParametrosTeoricosApi = { version: number; factor_importacion: number; tipo_cambio_usd: number; tipo_cambio_eur: number;
  igv_pct: number; factor_local: number; nota: string | null; usuario_nombre: string | null; created_at: string };
type DefinicionApi = { id: string; pvp_maximo: number; pvp_minimo: number; marcaje: number; nota: string | null;
  activo: boolean; revision: number; updated_at: string; updated_by_nombre: string | null };
type FilaPrecioObjetivoApi = {
  clave: string;                       // `${gml_id}|${agrupacion_marca_id}`
  gml_id: string; genero: CatalogoApi; mundo: CatalogoApi; linea: CatalogoApi;     // { id, codigo, nombre }
  agrupacion_marca: CatalogoApi & { orden: number };
  vigente: boolean;                    // GML vigente y agrupación activa
  en_plan: boolean;                    // el par tiene fila activa en la cerrada que usa Compras (§5 R11)
  definicion: DefinicionApi | null;    // null = sin definir; activo=false también se lee como sin definir en pantalla
};
type TablaPreciosObjetivoApi = {
  parametros: ParametrosTeoricosApi;
  filas: FilaPrecioObjetivoApi[];      // GML vigentes × agrupaciones activas, más las definidas activas que ya no son vigentes
  plan: { proyeccion_id: string; anio: number } | null;   // null: no hay cerrada y `en_plan` es false en todas
  totales: { combinaciones: number; definidas: number; sin_definir: number; en_plan_sin_definir: number; no_vigentes: number };
};
type EventoPrecioApi = { id: string; precio_objetivo_id: string; genero: string; mundo: string; linea: string; agrupacion_marca: string;
  accion: 'crear' | 'editar' | 'quitar' | 'reactivar'; origen: 'pantalla' | 'importacion'; archivo_nombre: string | null;
  antes: ValoresPrecioApi | null; despues: ValoresPrecioApi | null; resumen: string | null; parametros_version: number;
  usuario_nombre: string | null; created_at: string };
type ReporteImportacionPreciosApi = {
  modo: 'previsualizar' | 'aplicar'; huella: string;      // md5 de (clave, revisión) de las filas que tocaría
  resumen: { crear: number; editar: number; reactivar: number; sin_cambios: number; sin_valores: number; errores: number };
  filas: { fila_archivo: number; clave: string | null; accion: 'crear' | 'editar' | 'reactivar' | 'sin_cambios' | 'sin_valores' | 'error';
    motivo?: MotivoFilaImportacion; antes?: ValoresPrecioApi; despues?: ValoresPrecioApi; avisos: AvisoPrecio[] }[];
};
```

**Los objetivos derivados no viajan en la respuesta**: la pantalla y el Excel los calculan con `calculo.ts`, que es lógica pura compartida entre servidor y cliente. Así la respuesta (unas 2 800 filas) pesa la mitad y la vista previa del formulario usa la misma función.

## 4. Pantallas

### 4.1 Menú y ruta

**Maestros → «Precios objetivo»** (`/maestros/precios-objetivo`), entrada **sin `roles`** en `nav.ts`: la sección Maestros es de los tres roles y así el comprador la ve, como Árbol de producto y Responsables. Va después de «Agrupaciones y marcas». Tres pestañas (`?pestana=`): **Precios** (por defecto), **Parámetros teóricos** e **Historial**. Las acciones de escritura se ocultan al comprador y la API las exige con `requirePlanner` (la prueba estática de la pantalla lo comprueba). Kit de Vector2: `Tabs`, `TablaAgrupada`, `DataTable`, `Modal`, `Field`, `Chips`, `Badge`, `Alert`, `EmptyState`; `es-PE`; usable en 390 px.

### 4.2 Pestaña «Precios»

**Cabecera.**
- Banda de parámetros: «Parámetros v1: factor de importación 1.30 · US$ 3.50 · € 4.10 · IGV 18 % · factor local 1.00 · guardados por Sistema el 05/12/2026», con enlace a la pestaña de parámetros.
- Contador: «Definidas *N* de *M* combinaciones · *K* del plan sin definir · *J* definidas fuera de vigencia».
- Sin cerrada: `Alert` informativo «No hay una proyección cerrada que use Compras: no se puede marcar qué combinaciones están en el plan».
- Botones: [Descargar Excel] (los tres roles), [Importar Excel] (admin y planner).

**Filtros.** Género, mundo (chips), línea (búsqueda «contiene»), agrupación de marca (chips múltiples) y estado: **Todas** · **Definidas** · **Sin definir** · **Del plan sin definir** (por defecto, si hay cerrada; si no, Todas) · **Fuera de vigencia**.

**Tabla** agrupada por género × mundo (`TablaAgrupada`, resumen del grupo «HOMBRE · URBANO · definidas 12 de 40»), una fila por línea × agrupación:

| Columna | Contenido |
|---|---|
| Línea | Nombre; `Badge` «Del plan» si `en_plan`; `Badge` «Fuera de vigencia» si `vigente = false` |
| Agrupación | Nombre, en el `orden` de M2 |
| PVP máx · PVP mín | `S/ 99.90 · S/ 49.90`; «Sin definir» en gris si no hay definición |
| Marcaje | `2.50` (con 3 decimales al pasar el cursor si el tercero no es 0) |
| Perú (S/ sin IGV) | `33.86 – 16.92` (máx – mín) |
| USA (US$ FOB) | `7.44 – 3.72` |
| Europa (€ FOB) | `6.35 – 3.17` |
| Acciones | [Definir] o [Editar], [Quitar], [Historial] (admin y planner); [Historial] (comprador) |

En 390 px cada fila se lee como tarjeta dentro del grupo (línea y agrupación arriba; PVP y marcaje; los tres orígenes en tres renglones).

**Formulario «Definir / Editar»** (`Modal`):
- Campos: PVP máximo (S/, con IGV), PVP mínimo (S/, con IGV), marcaje, nota.
- Vista previa en vivo con `calculo.ts`: los seis objetivos y el «CV esperado» (1 ÷ marcaje, en %), con los parámetros vigentes.
- Errores que bloquean (los mismos textos que zod): «El PVP mínimo no puede ser mayor que el máximo.», «El PVP debe ser mayor que 0.», «El marcaje debe ser mayor que 0.», «El marcaje no puede superar 20.», «La nota no puede superar 200 caracteres.»
- Avisos que no bloquean: «El marcaje es menor que 1: el PVP sin IGV no cubre el costo puesto.»; «El PVP no termina en 9.90.» (cada PVP por separado).
- `409 precio_cambio`: «Alguien guardó este precio mientras lo editabas. Recarga para ver lo último.» con [Recargar]. `409 combinacion_no_vigente`: «Este GML o esta agrupación ya no están vigentes.»

**Quitar**: `DialogoConfirmar` «Quitar el precio objetivo de HOMBRE · URBANO · DENIM × RECONOCIDO. La combinación vuelve a «Sin definir»; los valores quedan en el historial.»

**Importar Excel** (reutiliza `src/components/importador`: paso archivo, paso mapeo y reporte):
- Columnas: `GENERO`, `MUNDO`, `LINEA`, `AGRUPACION_MARCA` (por nombre o código, sin distinguir mayúsculas ni tildes), `PVP_MAXIMO`, `PVP_MINIMO`, `MARCAJE`, `NOTA` (opcional). Las columnas calculadas y la hoja `PARAMETROS` del Excel exportado se ignoran.
- Reporte previo: cuántas se crean, editan, reactivan, quedan sin cambios, sin valores (se ignoran) y con error, y la tabla por fila con antes → después y el motivo de cada error: «No existe el GML HOMBRE · URBANO · DENIMS», «El GML no está vigente», «La agrupación no existe», «La agrupación está inactiva», «Faltan valores: llena PVP máximo, PVP mínimo y marcaje, o deja los tres vacíos», «Número no válido», «El PVP mínimo es mayor que el máximo», «Marcaje fuera de rango», «La combinación está repetida en el archivo (filas 12 y 40)».
- [Aplicar] queda deshabilitado si hay errores. *Por qué:* es todo o nada, y aplicar a medias dejaría una tabla mitad vieja y mitad nueva sin aviso.
- `409 precios_cambiaron`: «Alguien cambió precios desde la vista previa. Vuelve a previsualizar.»

**Descargar Excel** (en el navegador, como `src/components/compras/descarga.ts`):
- Hoja `PRECIOS`: las columnas de importación más `ESTADO` (`DEFINIDA`, `SIN_DEFINIR`, `FUERA_DE_VIGENCIA`), `EN_PLAN` (`SI` o `NO`) y las seis columnas calculadas `PERU_PEN_MAX`, `PERU_PEN_MIN`, `USA_USD_MAX`, `USA_USD_MIN`, `EUROPA_EUR_MAX`, `EUROPA_EUR_MIN`, con todas las combinaciones del filtro vigente (también las sin definir, con los tres valores vacíos).
- Hoja `PARAMETROS`: versión y valores, quién y cuándo.

Es la plantilla para llenar de golpe: se descarga «Del plan sin definir», se llenan los tres valores y se importa el mismo archivo.

### 4.3 Pestaña «Parámetros teóricos»

- Tarjeta con la versión vigente: factor de importación, tipo de cambio USD, tipo de cambio EUR, IGV %, factor local (Perú), nota, quién y cuándo.
- [Guardar nueva versión] (admin y planner): formulario con los cinco valores precargados y una nota opcional. Antes de guardar, muestra «Cambia los precios objetivo de las *N* combinaciones definidas» y un ejemplo con la primera combinación definida (antes → después). Errores: rangos de zod y `409 parametros_cambiaron` («Alguien guardó otra versión: recarga»). Guardar sin cambiar nada no crea versión («No cambiaste ningún valor»).
- Tabla de versiones: versión, los cinco valores, nota, quién y cuándo, la más reciente primero. No se edita ni se borra ninguna.

### 4.4 Pestaña «Historial»

Tabla de los últimos 200 cambios de todas las combinaciones (con [Ver más] hasta 1 000): fecha y hora, quién, combinación (género · mundo · línea × agrupación), acción, resumen, origen («Pantalla» o «Importación: *archivo*») y versión de parámetros. Desde [Historial] de una fila se abre el mismo listado filtrado por esa combinación (`?pestana=historial&precio=<id>`), con «Quitar filtro». Los tres roles lo ven.

## 5. Reglas de negocio (cada una con su prueba en vitest; las de SQL, también en el humo)

- **R1 · Fórmula.** `calcularObjetivos(def, p)` devuelve `{ peru, usa, europa }`, cada uno con `{ max, min }`, según §2.4. Casos: los cinco de la tabla de §2.4 y el de COTV (75; 2,5; 1,3; 3,4; 18 % → USA 5,75). Con `factor_local = 1,10`, Perú de 99,90 y marcaje 2,5 = 30,79.
- **R2 · Redondeo al final.** Ningún paso intermedio se redondea; cada resultado se redondea a 2 decimales, mitad hacia arriba. Un caso en que redondear el costo puesto antes cambia el centavo del USD prueba que no se hace.
- **R3 · Objetivo máximo ≥ objetivo mínimo** en los tres orígenes para toda definición válida (se deriva de `pvp_minimo ≤ pvp_maximo`; prueba con propiedades sobre valores aleatorios).
- **R4 · Validaciones.** `pvp_minimo ≤ pvp_maximo`; los dos PVP > 0 y ≤ 99 999,99; marcaje > 0 y ≤ 20; nota ≤ 200. Las mismas en zod, en los `check` de la tabla (humo: insertar `pvp_minimo > pvp_maximo` o `marcaje = 0` falla) y en el importador. Los avisos (marcaje < 1, PVP que no termina en 9,90) nunca bloquean.
- **R5 · Solo se define una combinación vigente.** Crear, editar o reactivar exige GML vigente (los cuatro `activo`) y agrupación activa (`409 combinacion_no_vigente`); quitar se permite siempre. Una definición de un GML que dejó de estar vigente se sigue mostrando como «Fuera de vigencia», sale en el Excel y no cuenta en «definidas».
- **R6 · Una fila por par, para siempre.** Quitar desactiva; volver a definir reactiva la misma fila (mismo `id`, `revision` + 1, evento `reactivar`). El único `(genero_mundo_linea_id, agrupacion_marca_id)` no filtra por `activo`.
- **R7 · Concurrencia.** Guardar o quitar con una `revision` vieja responde `409 precio_cambio` y no escribe. Dos altas simultáneas de la misma combinación: una gana y la otra recibe `409 precio_cambio` (humo con dos sesiones).
- **R8 · Un evento por escritura.** Cada crear, editar, quitar o reactivar deja exactamente un evento con `antes`, `despues`, `resumen` y la `parametros_version` vigente. Guardar sin cambios no escribe fila ni evento (`sin_cambios`). Los eventos no se pueden editar ni borrar, tampoco con `service_role` (humo: `update`, `delete` y `truncate` fallan).
- **R9 · Importación.** (a) Los tres valores vacíos = `sin_valores` (se ignora, no es error). (b) Uno o dos vacíos = error `fila_incompleta`. (c) Combinación repetida en el archivo = error en todas sus filas. (d) Igual a lo guardado = `sin_cambios`. (e) Distinta = `editar`; sin fila = `crear`; fila inactiva = `reactivar`. (f) Con algún error, `aplicar` responde `400` y no escribe. (g) `aplicar` vuelve a planificar en el servidor y compara su huella con `huella_previa`; si no coincide, `409 precios_cambiaron`. (h) La función vuelve a comprobar las revisiones bajo candado; si una cambió, no escribe ninguna. (i) Importar nunca quita.
- **R10 · Ida y vuelta.** Exportar la tabla e importar el mismo archivo sin tocarlo da 0 errores y solo `sin_cambios` y `sin_valores`.
- **R11 · «Del plan».** `en_plan` es verdadero si el par `(gml_id, agrupacion_marca_id)` tiene alguna fila activa en la proyección cerrada que lee Compras (la misma búsqueda que `leerCerradaParaFlujo` del año en curso). Sin cerrada, todas son falsas y `plan` es nulo. Solo marca y filtra la pantalla; nunca impide definir una combinación fuera del plan.
- **R12 · Parámetros.** Vigente = versión máxima. Guardar exige `base_version` igual a la vigente (`409 parametros_cambiaron`). Guardar los mismos valores no crea versión. Las versiones son inmutables (humo). Tras la migración existe la v1 con 1,3 · 3,5 · 4,1 · 18 · 1, y aplicar la migración dos veces no crea otra.
- **R13 · Los derivados nunca se guardan.** Ninguna tabla tiene columnas de objetivo por origen (prueba estática sobre `database.types.ts`). Cambiar de versión de parámetros cambia los objetivos de todas las filas sin escribir en `precios_objetivo`.
- **R14 · Roles.** Con el comprador: todo `GET` responde `200` y todo `POST` responde `403` (pruebas de guardas de cada ruta). La pantalla no muestra al comprador [Definir], [Editar], [Quitar], [Importar Excel] ni [Guardar nueva versión] (prueba estática).
- **R15 · Sin escritura directa.** `src/lib/precios-objetivo/**` y `src/app/api/precios-objetivo/**` no llaman a `.insert(`, `.update(`, `.upsert(` ni `.delete(` sobre las tres tablas: solo `.rpc(` (prueba estática).

### 5.1 Casos borde

- **Una agrupación nueva en M2** aparece al instante como columna de combinaciones sin definir; desactivarla deja sus definiciones «Fuera de vigencia».
- **Un GML que pasa a GMLE** no cambia nada: el precio sigue siendo por GML (fuera de alcance por equivalencia, §7).
- **Renombrar una línea o una agrupación** no rompe nada (se guarda por `id`); el Excel viejo con el nombre anterior da error «No existe…» en esas filas.
- **Un usuario borrado** deja `updated_by_id` y `perfil_id` en nulo, y su nombre en el historial.
- **Excel con números de fórmula** (2.4999999): se redondea a 3 decimales el marcaje y a 2 los PVP, y la vista previa muestra el valor redondeado.

## 6. Criterios de aceptación / hito de prueba

**Puerta técnica** (`qa`, después `seguridad` con `sonnet` y `pruebas` con `haiku`):

- [ ] `0052` aplicada en Vector2 con el MCP (proyecto `vector-two`, nunca `lukers-compras`), registrada en `migraciones_aplicadas`, idempotente (aplicarla dos veces no cambia nada) y con `scripts/humo-0052.sql` en verde: `check`, inmutabilidad, privilegios (`anon` y `authenticated` sin nada; `service_role` solo `select, insert` en las dos tablas de solo inserción), semilla v1, concurrencia y todo o nada de la importación.
- [ ] Tipos regenerados; `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` limpios.
- [ ] Todas las rutas empiezan con su guard; R14 y R15 en verde.
- [ ] Auditoría de seguridad sin críticos ni altos.

**Hito para Javier** (sección nueva **AC** de `docs/pruebas/cowork-checklist.md`, que agrega el `documentador` al cerrar):

1. [ ] Como planner: Maestros → «Precios objetivo». La banda dice «Parámetros v1: 1.30 · US$ 3.50 · € 4.10 · IGV 18 %». El contador muestra cuántas combinaciones del plan faltan.
2. [ ] Filtrar «Del plan sin definir» y definir una combinación real con PVP máximo, mínimo y marcaje. La vista previa y la fila muestran Perú, USA y Europa. Con 99.90 / 49.90 / 2.5 deben salir S/ 33.86 – 16.92, US$ 7.44 – 3.72 y € 6.35 – 3.17. **Confirmar que la fórmula es la que usas** (pregunta 1).
3. [ ] Probar un mínimo mayor que el máximo y un marcaje 0: no deja guardar y lo explica. Un marcaje 0.8 avisa sin bloquear.
4. [ ] Editar la misma combinación y abrir su historial: antes → después, quién, cuándo y versión de parámetros.
5. [ ] Descargar el Excel con «Del plan sin definir», llenar unas filas, importarlo, revisar el reporte previo y aplicar. Importar otra vez el mismo archivo: todo «sin cambios».
6. [ ] Parámetros teóricos: guardar el TC USD en 3.60 con una nota. Todas las columnas USA bajan (99.90 / 2.5 → US$ 7.24) y Perú y Europa no cambian. Volver a 3.50 (v3). Las tres versiones quedan en la lista.
7. [ ] Quitar una definición: vuelve a «Sin definir» y el historial lo registra. Definirla otra vez: «reactivar».
8. [ ] Abrir la misma combinación en dos pestañas y guardar en las dos: la segunda avisa que alguien guardó antes.
9. [ ] Como comprador (en el celular, 390 px): ve la tabla, los objetivos, los parámetros y el historial, descarga el Excel, y no ve ningún botón de escritura.
10. [ ] Decir si el lugar en el menú (Maestros) está bien o lo quieres en Compras (pregunta 6).

## 7. Fuera de alcance

**E2 de M15 (entrega posterior, versión siguiente libre al cerrar; sin migración si nada cambia):**
- **Alerta en la captura de compras** (formulario de línea de 08g). Cuando el costo unitario de una línea supera el objetivo máximo de su GML × agrupación en el origen de la compra: «Costo US$ 8.10 sobre el objetivo máximo US$ 7.44 de HOMBRE · URBANO · DENIM × RECONOCIDO». Aviso que no bloquea, con el objetivo mínimo como referencia («por debajo del mínimo» informa, no alarma).
  - La agrupación de la línea es la de la **unidad** de su marca (`marcas_unidad`, la cabeza del conjunto); la línea al barrer usa su `agrupacion_marca_id`.
  - El origen sale de la moneda (USD → USA, PEN → Perú, EUR → Europa) o del país del proveedor (pregunta 9).
  - EUR exige ampliar el catálogo zod `MONEDAS` de compras, que no pide migración (la columna es texto).
- La misma marca en la lista y el detalle de Compras, y en Huecos (como el semáforo de COTV).

**Para otras fichas:**
- PVP sugerido y CV de Proformas con el marcaje de la combinación (08c E2, pregunta 7).
- **Marcaje real** de cada combinación (venta neta ÷ costo vendido de M5, últimos 12 meses) como referencia junto al definido: es útil para calibrar, pero usa costos y soles de M5, que el comprador no ve (decisión 113). Iría solo para admin y planner, en una entrega aparte.
- Precios por equivalencia (nodos GMLE), por marca o por talla.
- Marcaje o factor distinto por origen (si Javier lo pide en las preguntas 3 y 4, entra en esta entrega con columnas propias, antes de escribir la `0052`).
- Vigencias por año o temporada (hoy hay una sola tabla vigente con historial; pregunta 8).
- Tipo de cambio automático (SUNAT, SBS) y monedas distintas de USD y EUR.
- Copia masiva en pantalla (de un GML a otros, de una agrupación a otra): se cubre con el Excel.
- Quitar definiciones por importación.

## 8. Plan de construcción (dueño único por archivo; orden `datos` → `backend` + `frontend` → `qa` → `seguridad` → `pruebas` → `documentador`; los tres que programan, con `opus`)

| Tanda | Dueño | Archivos |
|---|---|---|
| T0 | `backend` | `src/lib/precios-objetivo/{tipos-api,esquemas}.ts` (contrato compartido; antes que nadie) |
| T1 | `datos` | `supabase/migrations/0052_precios_objetivo.sql`, `scripts/humo-0052.sql`, tipos regenerados en `src/lib/supabase/database.types.ts` |
| T2 | `backend` | `src/lib/precios-objetivo/{calculo,reglas,importar,consultas,servicio}.ts` y sus pruebas; mover el lector de decimales a `src/lib/api/celdas.ts`; `src/app/api/precios-objetivo/**` |
| T3 | `frontend` | `src/app/(app)/maestros/precios-objetivo/**`, `src/components/precios-objetivo/**` (tabla, formulario, parámetros, historial, `descarga.ts`), entrada en `src/lib/nav.ts` |
| T4 | `qa` · `seguridad` · `pruebas` | Puerta técnica de §6 |
| T5 | `documentador` | PLAN (§4 tabla de modelo, §5 estado y reservas), DECISIONES (263 a 272), CHANGELOG, sección AC del checklist, nota en 08c §2.6 y 08d sobre el factor, el TC y el IGV (§2.6), `APP_VERSION = "0.25.0 · M15"` |

## 9. Decisiones propuestas (se registran en `docs/DECISIONES.md` al construir, 263 a 272)

- **263 · M15 es un módulo nuevo, no una entrega de M8.** Versión `0.25.0 · M15`, migración `0052` (o la siguiente libre al cerrar), commits `M15:`. *Por qué:* es un maestro que leen Compras y Proformas, como M13.
- **264 · Fórmula.** El PVP es precio de etiqueta con IGV. El marcaje es PVP sin IGV ÷ costo puesto en soles sin IGV (el inverso del CV de COTV y de 08c R19). Objetivo Perú = PVP ÷ (1 + IGV) ÷ marcaje ÷ factor local, en soles sin IGV. Objetivo USA y Europa = lo mismo ÷ factor de importación ÷ tipo de cambio de su moneda, FOB. Redondeo a 2 decimales al final.
- **265 · Los precios objetivo se calculan, no se guardan.** Solo se guardan PVP máximo, PVP mínimo y marcaje por combinación, y los parámetros versionados.
- **266 · Una fila por GML × agrupación de marca, para siempre.** «Sin definir» = sin fila activa. Quitar desactiva y volver a definir reactiva; nunca se borra. El historial (`precio_objetivo_eventos`) es de solo inserción, con la versión de parámetros vigente al escribir.
- **267 · `parametros_teoricos` es la única fuente del factor de importación, los tipos de cambio, el IGV y el factor local.** Versionada, de solo inserción y con semilla v1 (1,3 · 3,5 · 4,1 · 18 % · 1). 08c E2 no crea esas columnas en `parametros_precio`: conserva solo el markup del PVP sugerido, o lo reemplaza por el marcaje de la combinación según la pregunta 7. Recorta la reservada 89.
- **268 · Roles.** Admin y planner definen, editan, quitan, importan y guardan parámetros. El comprador ve todo, incluidos los PVP y el marcaje, y descarga el Excel. *Por qué:* lo necesita para negociar, y no es venta real de M5.
- **269 · Menú.** Maestros → «Precios objetivo», sin `roles`, con las pestañas Precios, Parámetros teóricos e Historial.
- **270 · Importación todo o nada.** Tres celdas vacías = sin cambio; una fila incompleta, repetida o inválida bloquea el archivo entero; la huella de la vista previa y las revisiones bajo candado impiden pisar cambios ajenos; importar nunca quita.
- **271 · «Del plan»** = el par tiene fila activa en la cerrada que usa Compras. Solo marca y filtra; no restringe qué se puede definir.
- **272 · La alerta en la captura de compras es la E2 de M15** y no bloquea.

## 10. Riesgos

1. **La fórmula no es la de Javier** (por ejemplo, si su marcaje es PVP con IGV ÷ costo). Mitigación: queda aislada en `calculo.ts` y sus casos. Cambiarla después no pide migración, porque los objetivos no se guardan; solo se reinterpretan los marcajes ya cargados. Por eso la pregunta 1 va primero y el hito la confirma con un caso real (paso 2).
2. **Dos tipos de cambio en el sistema** si 08c E2 se construye con su §2.6 tal cual. Mitigación: §2.6 de esta ficha y la nota del `documentador` en 08c y 08d.
3. **Tamaño de la tabla**: unas 2 800 combinaciones (556 × 5). Se agrupan y pliegan por género × mundo con filtros; el filtro por defecto «Del plan sin definir» reduce la vista a lo accionable. Si el render en 390 px se pone lento, se pagina por grupo (decisión de `frontend` sin cambiar el contrato).

## 11. Preguntas abiertas para Javier (ninguna bloquea: si no respondes, se construye con la recomendación)

1. **Fórmula del marcaje.** ¿Tu marcaje es **PVP sin IGV ÷ costo puesto sin IGV**? Ejemplo: PVP 99.90 y marcaje 2.5 dan un costo puesto de S/ 33.86, igual a US$ 7.44 con factor 1.3 y TC 3.5. ¿O es **PVP con IGV ÷ costo** (con marcaje 2.5 daría S/ 39.96 y US$ 8.78)? *Recomendación: la primera. Es el inverso del CV que ya usabas en COTV, y los datos de ejemplo de COTV cuadran exactos con ella (PVP 75 → FOB 5.75 con 2.5, 1.3 y 3.4).*
2. **Perú.** ¿El precio objetivo de una compra local es en soles **sin IGV y sin factor** (factor local 1)? ¿O una compra local lleva algún costo propio (flete al CD, comisión) que haya que sumar como factor? *Recomendación: sin IGV y con factor local 1.00, editable en Parámetros teóricos si algún día lo necesitas.*
3. **Factor de importación.** ¿El mismo 1.3 para USA y para Europa? *Recomendación: uno solo, como lo pediste. Si Europa lleva otro, se agrega `factor_importacion_eur` antes de escribir la migración.*
4. **Marcaje por origen.** ¿Un solo marcaje por GML × agrupación para los tres orígenes? *Recomendación: sí; el factor y el tipo de cambio ya recogen la diferencia de costo entre orígenes.*
5. **PVP con IGV.** ¿El PVP máximo y mínimo que vas a escribir es el precio de etiqueta, con IGV? *Recomendación: sí (precio al público, terminado en 9.90). La pantalla avisa sin bloquear si no termina en 9.90.*
6. **Lugar en el menú.** ¿Maestros → «Precios objetivo» (lo ven los tres roles) o dentro de Compras? *Recomendación: Maestros, porque es un maestro por GML × agrupación como Intercompany. La alerta de E2 lo llevará a Compras de todos modos.*
7. **Proformas (08c E2).** (a) ¿Aceptas que el factor, los tipos de cambio y el IGV de las Proformas salgan de estos parámetros teóricos? Así hay un solo TC en todo el sistema: el CV de Proformas se calcularía con 3.5 y no con el 3.4 de COTV. (b) ¿La Proforma debería sugerir el PVP con el **marcaje de la combinación** de cada línea, en vez del 13.4 global? *Recomendación: (a) sí. (b) Sí, con el 13.4 solo para las combinaciones sin definir. Se decide al especificar E2; no cambia esta entrega.*
8. **Vigencia.** ¿Basta una sola tabla vigente con historial, o necesitas precios objetivo distintos por año o temporada (por ejemplo, invierno 2027 frente a verano 2027)? *Recomendación: una sola tabla con historial; las vigencias se agregan después si hacen falta.*
9. **Para la alerta futura (E2).** ¿El origen de una compra se decide por su **moneda** (USD → USA, EUR → Europa, soles → Perú) o por el **país del proveedor**? ¿Y una compra en dólares a Asia se compara con el objetivo USA? *Recomendación: por moneda, porque es lo que el comprador ya registra en cada compra; con un aviso si el país del proveedor no cuadra.*
10. **El comprador ve el PVP y el marcaje.** *Recomendación: sí, ve todo (lo necesita para negociar) y no edita nada.*
