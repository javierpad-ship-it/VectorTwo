# M16 · Inicio: cobertura de líneas con IMI proyectado

> **Estado: especificación del `arquitecto` (opus), 2026-12-07; ajustada el mismo día con la revisión independiente del `arquitecto-revisor` y dos correcciones de Javier (Infantil va por subgénero; una sola proyección, la del Flujo, ficha 07k). Sin respuestas de Javier a §11.**
>
> - **Pedido de Javier (textual):** «la página de inicio debería ser esta». Adjuntó la especificación [`16-inicio-cobertura-lineas-spec-javier.md`](16-inicio-cobertura-lineas-spec-javier.md) (copiada sin cambios; en esta ficha, «la spec»), que replica la pestaña «Cobertura» de la Mesa de decisión GML 2027 del prototipo (Claudio). La spec no trae datos reales: el 120 000 de `inf27` es un parámetro.
> - **Correcciones de Javier del 2026-12-07 (mandan sobre la ficha y la revisión):** (A) «Infantil va con subgénero, esto ya lo habíamos definido»: §0.3 y §5.9. (B) Una sola proyección viva, en proceso constante, sin cerrar ni copiar (ficha `07k-proyeccion-continua.md`, en redacción por otro arquitecto): M16 lee **la misma proyección que el Flujo**, sea cual sea (§0.4).
> - **Número de módulo:** M16 (M15 es la última; M9a y M10, la PWA, siguen reservados). Commits `M16:`.
> - **Migración:** solo en la **T3, que es condicional** (§2.2, §10): se construye cuando Javier quiera mover el objetivo de Infantil o la banda sin publicar una versión. Marcador `0M16_parametros_cobertura`: toma la siguiente libre **por orden de cierre** (decisión 48); con 08h en la `0054` y 07k en la `0055` (E1) y la `0056` (E3, cambio de año; escritas el 2026-12-08), previsiblemente la `0057` o una posterior. Nunca se aplica una migración detrás de otra de número mayor. La T1 y la T2 no tienen migración.
> - **Versión propuesta:** la siguiente menor libre al cerrar, con sufijo `· M16`; la T3, la parche siguiente. Hito: sección **AF** de `docs/pruebas/cowork-checklist.md` (la AE es de 08h).
> - **Precondición para publicar la T2:** la mesa de producción tiene **0 láminas**; Javier las crea con «Crear láminas desde Vector2» (07j E1c) antes de publicar. Mientras no haya láminas, Inicio muestra la franja de pendientes y un aviso, sin el tablero (§4.2).
> - **Decisiones propuestas: 299 a 316, provisionales** (§9). Se registran en `docs/DECISIONES.md` al construir, corridas a la siguiente libre si otra ficha cierra antes. Ninguna cambia una decisión registrada.
> - Sin datos reales en pruebas: láminas «A» a «F», GML sintéticos, cifras inventadas (§6).

## 0. Punto de partida y mapeo de la spec a Vector2 (verificado en el árbol el 2026-12-07, HEAD `a510360`)

### 0.1 Qué muestra hoy Inicio

`src/app/(app)/page.tsx`: saludo con el rol, tres avisos que ya existen (desvíos sin revisar de 07i, `AvisoSeguimiento`; «Mesa de decisión: *n* pendientes» de 07j E2, `AccesoMesa`; llegadas vencidas de 08e, `AvisoLlegadasVencidas`; los tres solo para quien puede abrir su pantalla y sin ruido con 0) y dos tarjetas con el estado de construcción de M0 a M6. M14 no avisa en Inicio. El informe de UX del 2026-12-07 (`docs/ux/informe-ux-2026-12-07.md`, hallazgo M1 y cambio de fondo 5) pide que Inicio muestre lo que cada rol tiene pendiente y que el estado de los módulos pase a un enlace «Acerca de».

### 0.2 Mapeo dato por dato

Una «línea» de la spec es una **lámina activa** de la mesa de 07j (`laminas` + `lamina_gml`), que agrupa uno o más GML. Casi todo existe; lo que falta se resuelve sin tocar `src/lib/flujo/` ni las cifras de la mesa.

| Dato de la spec | Qué existe en Vector2 | Cómo se usa (sin recalcular) | Qué falta |
|---|---|---|---|
| Línea, composición | `laminas` (slug, `genero_id` = subgénero en Infantil, `mundo_id` nulo en «Otras», `es_otras`) y `lamina_gml` (un GML en una sola lámina activa, `rol` `propio` / `mal_clasificado`) | `leerLaminas` / `leerVinculos` de `src/lib/mesa/consultas.ts` (único archivo que nombra esas tablas) | Nada |
| `genero`, `subgenero`, `mundo` | Grupo de pantalla por `grupoPantallaDe`; subgénero = género del maestro de la lámina y de sus GML (§0.3); `mezclaMundos` | Género = grupo de pantalla; subgénero = nombre del género de la lámina en Infantil; mundo = el de la lámina, o **VARIOS** en «Otras» o si `mezclaMundos` da verdadero (los mal clasificados no cuentan) | Nada (§0.3) |
| Decisión por lámina | `decisiones_lamina` (solo inserción): la **aprobación vigente** (`aprobacionVigente`) con `d_cierre.valor` y `d_siguiente.valor` (= tiendas + aperturas) | **«Aprobada» = estado `aprobada` o `aprobada_con_cambios`.** Una lámina **`desactualizada`** (su composición ya no es la aprobada) **no cuenta como aprobada**: la escritura de E2 la rechaza (`lamina_desactualizada`, `src/lib/mesa/escritura.ts`, `planLamina`) y su cifra aprobada cubriría GML que ya no tiene o le faltarían los nuevos, con riesgo de contar dos veces. Usa Claudio con el aviso `aprobacion_desactualizada` y queda fuera de «aprobado» en el ajuste de Infantil (§5.5) | Nada |
| Propuesta Claudio | `mesa_corridas` + `mesa_valores_tienda`; corrida de referencia (`ctx.referencia`) | `CifrasAnioApi.claudio` de cada lámina (tiendas actuales **con los ajustes por tienda guardados**, sin aperturas), que arma `armarResumen` | Extraer `resumenesDeLaminas` de `leerMesa` con tres condiciones (§3.4) |
| Ajustes por tienda y Benavides R512 | Ajustes: `decisiones_lamina.tiendas` de la última versión. Benavides: **apertura** (07j §5.2), nunca en `mesa_valores_tienda`; valor = ajustado o, si no, Vector2 de hoy de las filas de la apertura (`AperturaApi.final`); al aprobar queda en `d_siguiente.aperturas` | Sin decisión: `total_27 = claudio (con ajustes) + Σ aperturas.final`. Con decisión: `d_siguiente.valor`. Benavides siempre suma en `total_27` | Nada; `final = null` se toma 0 con el aviso `apertura_sin_valor` |
| `vendido_ene_nov_26` | `mesa_valores_tienda.real_corte` (venta de `Y` de enero a `k'` por GML × tienda; el revisor verificó que suma igual que la venta de tiendas de enero a noviembre) y, como respaldo, `ventaPorAgrupacion` (07i) | Σ `real_corte` de los GML de la lámina en la corrida de referencia **si su `k'` es el de hoy** (ahorra dos llamadas a `venta_seguimiento`); si la corrida es de un `k'` anterior, `ventaPorAgrupacion` (tercera posición). Solo lectura: `venta_stock_vigente` no se toca | Nada |
| `stock_ini` (cierre de nov-26, tiendas + CD) | `leerContextoStock` (`src/lib/mesa/servicio-stock.ts`): `stockPorGml` = stock de **CD + tiendas activas** del cierre de `k'` (`leerStockFlujo` + `stockPorFila`), sin negativos | Se llama **directo**, no por `contextoStockDe`, que se traga los fallos y devuelve `listo(null)` (`src/lib/mesa/servicio.ts`): con eso todo saldría con stock 0, todo «corto», y quedaría en caché. Si falla o viene nulo: `503 stock_no_disponible`, sin cachear (§5.10) | Nada |
| `llegadas[13]` | El mismo contexto: `candidatasPorGml` (entregas **pendientes** de compras `borrador`, `confirmada` y `recibida`, `ESTADOS_MESA`, repartidas con `ingresosPorFila`, con `periodo`, `vencida` y `pendiente`) y `recepcionesPorGml` | §5.4. «Posible» se decide con el **mismo predicado que el Flujo**, `ESTADOS_COMPRA_POSIBLES` de `src/lib/flujo/tipos.ts` (llega con la T3b de 08h; hoy `["borrador"]`), nunca con el estado logístico `estimado` | Que `CandidataLlegada` de la mesa lleve el estado de la compra (cambio aditivo en `servicio-stock.ts`, sin tocar `src/lib/flujo/`) |
| `curva[12]` 2027 | Meses de `Y+1` (y de `Y`) de **la proyección del Flujo** (§0.4), con `leerMesesDeAnio` (regla 44 de M7) | Curva de la lámina = Σ meses de sus GML ÷ total (§5.3) | `proyeccionDeCompras` (07k, §0.4) |
| Ajuste Infantil (`inf27`) | No existe | §5.5 | Parámetro (§2) |
| Parámetros | No existen para esta métrica (`flujo_parametros.imi_min/imi_max` son del IMI del Flujo, §5.7) | Constantes; tabla versionada solo si Javier la pide (T3) | §2.2 |
| §9: Infantil sin subgénero | Ver §0.3 | Control con aviso y unidades (§5.9) | Nada; propuesta opcional para el maestro (§0.3) |
| §9: origen de las llegadas | `proveedor_nombre` está en `EntregaCandidata` del flujo (`src/lib/flujo/ingresos.ts`), **no** en `CandidataLlegada` de la mesa; la tabla «Llegadas de …» de 08h §4.5 tiene la columna Proveedor | Inicio no repite el detalle: el clic lleva al Flujo (§4.4). «Contrato» no existe en Vector2 | Pregunta 12 |
| §9: ene–mar 2028 aproximado | — | Se repiten los meses de calendario de `Y+1` (§5.2), con nota visible | Nada |
| §9: R512 sin stock inicial | Benavides abre en 2027 | Suma venta y no stock. Nota visible | Nada |

### 0.3 Infantil va por subgénero (corrección A de Javier)

**Cómo está definido.** Vector2 **no tiene un género «Infantil»**: los subgéneros infantiles son **géneros del maestro** (`generos`), confirmados con la consulta Q10 el 2026-12-02 (ficha 07j, S2): `JOVENCITOS`, `JOVENCITAS`, `NINOS`, `NINAS` y `BEBE`, además de `H`, `M` y `OTROS`. Por eso el subgénero vive **en el GML** (género × mundo × línea): todo GML infantil, toda fila de venta y stock de M5 y toda línea de compra (que siempre apunta a un GML) llevan su subgénero. La lámina lo hereda: `laminas.genero_id` es el subgénero y una lámina tiene **un solo** subgénero (decisión 184; ids `i-{subgénero}-{mundo}-{línea}`, decisión 217; un GML solo entra en una lámina de su género). El grupo de pantalla «Infantil» se deriva del código del género (`CODIGOS_INFANTIL` en `src/lib/mesa/laminas.ts`); `OTROS` no entra a la mesa.

**Qué hace M16 con eso (como pide la spec §3 y §6).**

- La jerarquía de Infantil es **Infantil › subgénero · mundo › línea**: el subtotal es `subgénero · mundo` (p. ej. «NIÑAS · URBANO»), las líneas cuelgan del subgénero de su lámina y el Excel lleva la columna Subgénero. En el indicador, Infantil es la suma de sus cinco subgéneros.
- **La advertencia de la spec §9 se conserva como control**, no se da por resuelta. En Vector2, «Infantil sin subgénero» es una unidad que debería ser infantil y no cae en ninguno de los cinco subgéneros: hoy, llegadas o stock de GML del género `OTROS` (fuera de la mesa) o de GML sin lámina activa. Inicio calcula esas unidades en cada lectura y, si hay, muestra el aviso `infantil_sin_subgenero` con las unidades de stock y de llegadas por mes, sin sumarlas a ninguna línea (§5.9). La decisión 219 retiró ese aviso de la mesa porque entonces nunca se disparaba; aquí vuelve como cuadre, porque la captura manual (08g) y el importador pueden crear compras en cualquier GML. Si `OTROS` contiene mercadería infantil, Javier lo dice y el rótulo pasa de «sin lámina» a «Infantil sin subgénero» (pregunta 10).
- **Lo que el maestro no tiene:** qué géneros forman «Infantil» está en código (`CODIGOS_INFANTIL`), no en el maestro. Un subgénero nuevo exigiría tocar el código. **Propuesta, no incluida en M16:** una columna `generos.grupo` (`hombre` / `mujer` / `infantil` / nula) en una migración de M1, editable en el árbol, que `grupoPantallaDe` leería en vez de la lista. Pregunta 11.

### 0.4 La proyección es la del Flujo (corrección B de Javier, ficha 07k)

M16 no elige proyección: lee **la misma que el Flujo**, por el **resolutor único que define la ficha 07k** (`docs/modulos/07k-proyeccion-continua.md` §3.1, en redacción): **`proyeccionDeCompras(d, anio)`**, llamado con el mismo `anio` que usa el Flujo (`planHorizonte(k', …).anio`). Con 07k devuelve la proyección viva (o la foto de referencia de `k'` mientras la viva calcula o quedó incompleta, o si el admin lo pide); antes de su paso de datos, la cerrada con la regla de hoy (`cerrada_transicion`). M16 usa `ProyeccionDeCompras.proyeccion` tal como viene y **nunca nombra «cerrada», «en trabajo», «viva», «foto» ni `proyeccionMirada`**: si 07k cambia la regla, M16 no cambia.

- **Si M16 se construye antes que 07k:** la T1 crea ese resolutor con **la firma de 07k** y el cuerpo de hoy (`buscarCerrada`, la misma búsqueda que hacen `leerCerradaParaFlujo` y `paresDelPlan` de M15), en `src/lib/proyeccion/`, y 07k lo completa. M16 no cambia a Flujo ni a M15 de resolutor (eso es de 07k): solo comparte la regla, con una prueba de que elige la misma proyección que el Flujo en los casos de `planHorizonte`.
- **Lo que sigue saliendo de la mesa:** la cifra de Benavides sin ajuste (`AperturaApi.final`) la calcula la mesa con su propia proyección; M16 la toma tal cual (es una cifra de la mesa). Con 07k, las dos son la misma.
- **Sin proyección** (`404 sin_proyeccion` del resolutor): curvas planas y aviso `proyeccion_ausente`; el tablero se sigue mostrando.
- **Caché:** la parte de la proyección de `flujo_huella_base()` entra en la clave (§5.10); con 07k esa parte trae la `revision` de la viva, que cambia con cada escritura (07k explica por qué `updated_at` no basta).

### 0.5 Lo que esta ficha **no** cambia

Ningún archivo de `src/lib/flujo/` (la T3b de 08h ya subió `VERSION_METODO_FLUJO` a 5; M16 no lo toca), las cifras y la pantalla de la mesa (salvo la hoja opcional de su Excel, §4.6), `venta_stock_vigente` y las compras. Los cambios fuera de `src/lib/cobertura/` son tres extracciones o ampliaciones aditivas con su prueba: `resumenesDeLaminas` (§3.4), `proyeccionDeCompras` (07k, §0.4) y el estado de la compra en `CandidataLlegada` (§0.2).

## 1. Objetivo

Que la primera pantalla de Vector2 diga, por género › mundo › línea (en Infantil, por subgénero · mundo), **cuántos meses de venta cubre el stock proyectado al cierre de cada mes** desde el primer mes sin publicar hasta diciembre del año que decide la mesa (hoy, dic-26 a dic-27), con un indicador arriba que resuma qué parte de las líneas está corta, sana o sobrestockeada y qué parte llega con stock a fin de 2027. Se arma con lo decidido en la mesa (o la propuesta de Claudio donde no hay decisión vigente), el stock real publicado, las compras registradas y la proyección del Flujo, sin recalcular lo que otro módulo ya calcula. Los avisos que Inicio mostraba quedan arriba, en una franja de pendientes.

## 2. Modelo de datos

### 2.1 T1 y T2: sin tablas nuevas

Se calcula al leer (§5.10). Los parámetros viven en `COBERTURA_POR_DEFECTO` (`src/lib/cobertura/parametros.ts`) con los valores de la spec: banda 4–8, promedio de 3 meses, `objetivo_infantil = 120000` para 2027, llegadas por defecto `firmes_y_posibles`, `anio_mesa = null` (se deriva, §5.1). El mes de corte y el horizonte no son parámetros (§5.1).

### 2.2 T3 (condicional): `parametros_cobertura` (migración `0M16_parametros_cobertura`; solo inserción, versionada)

Se construye cuando Javier pida mover el objetivo de Infantil, la banda o el año de la mesa sin publicar una versión (decisión 309). Mismo patrón que `parametros_teoricos` de M15 (decisión 267).

| Columna | Tipo | Nulo | Regla (igual a zod) / por qué | v1 (semilla) |
|---|---|---|---|---|
| `id` | `uuid` pk `default gen_random_uuid()` | no | | |
| `version` | `integer` | no | único; `check (version >= 1)`; la siguiente la asigna la función bajo candado | 1 |
| `banda_min` | `numeric(4,1)` | no | `check (banda_min > 0)` | 4,0 |
| `banda_max` | `numeric(4,1)` | no | `check (banda_max > banda_min and banda_max <= 36)` | 8,0 |
| `meses_promedio` | `smallint` | no | `check (meses_promedio between 1 and 12)` | 3 |
| `objetivo_infantil` | `integer` | sí | `check (objetivo_infantil is null or objetivo_infantil >= 0)`. Total de Infantil **con Benavides**; nulo = sin ajuste | 120000 |
| `objetivo_infantil_anio` | `integer` | sí | `check ((objetivo_infantil is null) = (objetivo_infantil_anio is null))` y `between 2024 and 2100`: el objetivo es de un año; uno de 2027 no escala 2028 en silencio | 2027 |
| `anio_mesa` | `integer` | sí | `between 2024 and 2100`; nulo = derivado (§5.1). Fija `Y` a mano | nulo |
| `llegadas` | `text` | no | `check (llegadas in ('firmes_y_posibles', 'solo_firmes'))`: cómo abre el interruptor de §4.3 | `firmes_y_posibles` |
| `nota` | `text` | no | 10 a 300 | «Valores de la spec de Javier (2026-12-07)» |
| `perfil_id` | `uuid` → `perfiles(id)` `on delete set null` | sí | índice | nulo |
| `usuario_nombre` | `text` | no | 1 a 120 | «Sistema» |
| `rol` | `text` | no | foto del rol (sin `check` de catálogo) | `sistema` |
| `created_at` | `timestamptz` `default now()` | no | sin `updated_at` ni `activo` (solo inserción, como M14, 07i, 07j y M15) | |

- **Por qué no columnas en `parametros_teoricos`** (son precios: cada cambio de objetivo crearía una versión de precios) **ni en `flujo_parametros`** (su banda gobierna el saldo por comprar y las señales del Flujo; mover la de Inicio no debe mover compras sugeridas, §5.7).
- **Semilla v1** con `insert … select … where not exists (select 1 from public.parametros_cobertura)`; desde la T3 la constante de §2.1 queda solo en las pruebas.
- Convenciones de `docs/PLAN.md` §3 y de `0035` a `0053`: idempotente, sin `drop`, `delete`, `truncate` ni `do $$`, cuerpos sin `--`; RLS activo **sin políticas**; `revoke all … from public, anon, authenticated`; `grant select, insert` a `service_role`; trigger de inmutabilidad por fila y por sentencia (`tg_parametros_cobertura_inmutable`) que solo admite poner `perfil_id` en nulo; entra en la lista de tablas de solo inserción de PLAN; última sentencia, el `insert` en `public.migraciones_aplicadas`.
- **Función** `guardar_parametros_cobertura(p_base_version int, p_parametros jsonb, p_actor jsonb)`, `plpgsql`, `security invoker`, `set search_path = ''`, `execute` solo para `service_role`: candado propio; vigente distinta de `p_base_version` → `{ ok: false, motivo: 'parametros_cambiaron', version }`; sin cambios → `{ ok: true, sin_cambios: true }`; si no, inserta `version + 1`. La API solo usa `.rpc(` (prueba estática como M15).
- Inocua para el código publicado. Se aplica con el MCP **en `vector-two`, nunca en `lukers-compras`**, antes del código de la T3, tras el humo (`scripts/humo-0M16.sql`, dos pasadas en local). Anotada en el registro único de `docs/PLAN.md` §5.

### 2.3 Diagrama

```
laminas · lamina_gml · decisiones_lamina · mesa_corridas + mesa_valores_tienda ─► resumenesDeLaminas({ soloCifras }) ─► cierre, total_27, aperturas, estado, real_corte
venta_stock_vigente ─► stock_flujo(k') ─► stockPorFila ──────────────────────────────┐
compras (borrador, confirmada, recibida) ─► leerRegistrosCompras + ingresosPorFila ──┴► leerContextoStock (directo; falla → 503) ─► stock_ini, llegadas firmes / posibles
flujo_huella_base ─► proyeccionDeCompras (07k; la misma del Flujo) ─► leerMesesDeAnio(Y, Y+1) ─► curva y reparto del resto de Y
COBERTURA_POR_DEFECTO (o parametros_cobertura, T3) ─┐
                                                     └► src/lib/cobertura/calculo.ts (puro, servidor y navegador) ─► GET /api/cobertura ─► Inicio · Excel «cobertura»
```

## 3. Contratos de API

Convenciones de M1 a M15: `ok` / `errorConCodigo` / `errorConDetalle` / `leerCuerpo` de `src/lib/api/respuestas.ts`, zod 4 `strictObject`, respuesta `{ data }` o `{ error, codigo }`; cada handler empieza con su guard (prueba estática y `tests/api.guards.roles.test.ts`); datos solo con `supabaseAdmin()` desde el servicio. Query con `leerConsultaDireccion`. Lecturas pesadas con el semáforo de la decisión 147 (`503 lectura_lenta`).

### 3.1 Rutas

| Ruta | Método | Guard | Entrada (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/cobertura` | GET | `requireUser` (los cuatro roles, §4.1) | `coberturaQuerySchema = z.strictObject({})`: sin parámetros (un parámetro cualquiera da `400`) | `CoberturaApi` | `400`; `409 sin_mes`; `503 stock_no_disponible` («No se pudo leer el stock y las llegadas. Vuelve a intentarlo.»: `leerContextoStock` falló o vino nulo; **no se cachea**); `503 lectura_lenta`; `500`. Sin láminas o sin corrida responde `200` con `estado` (§3.3) |
| `/api/cobertura/parametros` (T3) | GET | `requireUser` | — | `{ vigente: ParametrosCoberturaApi, historial: ParametrosCoberturaApi[] /* 20 últimas */ }` | `500` |
| `/api/cobertura/parametros` (T3) | POST | `requirePlanner` (admin, planner, gerente de compras; decisión 275) | `guardarParametrosCoberturaSchema` | `{ vigente, sin_cambios }` (`200`; `201` si creó versión) | `400`; `409 parametros_cambiaron`; `500` |

### 3.2 Esquemas (`src/lib/cobertura/esquemas.ts`)

```ts
export const LLEGADAS_COBERTURA = ["firmes_y_posibles", "solo_firmes"] as const;

/** GET /api/cobertura: sin parámetros. El servidor manda las dos series de llegadas y el navegador elige (§5.4). */
export const coberturaQuerySchema = z.strictObject({});

/** POST /api/cobertura/parametros (T3). */
export const guardarParametrosCoberturaSchema = z
  .strictObject({
    base_version: z.number().int().min(1),
    banda_min: z.number().gt(0).max(36).multipleOf(0.1),
    banda_max: z.number().gt(0).max(36).multipleOf(0.1),
    meses_promedio: z.number().int().min(1).max(12),
    objetivo_infantil: z.number().int().min(0).max(100_000_000).nullable(),
    objetivo_infantil_anio: z.number().int().min(2024).max(2100).nullable(),
    anio_mesa: z.number().int().min(2024).max(2100).nullable(),
    llegadas: z.enum(LLEGADAS_COBERTURA),
    nota: z.string().trim().min(10).max(300),
  })
  .refine((p) => p.banda_max > p.banda_min, { message: "El máximo de la banda debe ser mayor que el mínimo.", path: ["banda_max"] })
  .refine((p) => (p.objetivo_infantil === null) === (p.objetivo_infantil_anio === null), { message: "El objetivo de Infantil va con su año.", path: ["objetivo_infantil_anio"] });
```

El actor sale de la sesión, nunca del cuerpo.

### 3.3 Tipos (`src/lib/cobertura/tipos-api.ts`)

```ts
export type Imi = number | "inf" | null;              // sin redondear; "inf" = stock > 0 y venta futura 0; null = sin dato
export type BandaImi = "corto" | "sano" | "sobrestock";
export type ClaseSemaforo = "i0" | "i1" | "i2" | "i3";
export type Serie = { firmes: number[]; posibles: number[] };   // largo = meses.length

export type ParametrosCoberturaApi = {
  version: number | null;                              // null mientras sea la constante
  banda_min: number; banda_max: number; meses_promedio: number;
  objetivo_infantil: number | null; objetivo_infantil_anio: number | null;
  anio_mesa: number | null;
  llegadas: "firmes_y_posibles" | "solo_firmes";       // cómo abre el interruptor
  nota: string | null; usuario_nombre: string | null; created_at: string | null;
};

export type LineaCoberturaApi = {
  lamina_id: string;
  titulo: string;
  grupo: "hombre" | "mujer" | "infantil";
  subgenero: string | null;                            // Infantil: nombre del género (subgénero) de la lámina
  mundo: string;                                       // "VARIOS" en «Otras» y con mundos mezclados
  mundo_id: string | null;
  es_otras: boolean;
  gml: { id: string; genero_id: string; mundo_id: string; linea_id: string; clave: string; nombre: string }[];
  stock_ini: number;
  llegadas: Serie;
  llegadas_vencidas: { firmes: number; posibles: number };   // parte de llegadas[0] que viene de meses ≤ k', por serie
  avisos: CodigoAvisoLinea[];
  // ── Cifras del plan: se omiten para el comprador si Javier responde «no» a la pregunta 3 (§4.1) ──
  aprobada?: boolean;                                  // aprobación vigente y estado aprobada o aprobada_con_cambios
  estado?: EstadoLamina;
  fuente?: { cierre: "aprobado" | "claudio" | null; siguiente: "aprobado" | "claudio" | "claudio_escalado" | null };
  cierre?: number | null;
  vendido?: number;
  total_siguiente?: number | null;                     // con aperturas y, si aplica, escalado
  aperturas?: number;
  venta: number[];                                     // largo = meses.length (siempre viaja: sin ella no hay IMI)
  venta_extra: number[];                               // los meses_promedio posteriores al último (§5.2)
  curva_origen: "proyeccion" | "grupo" | "plana";
};

export type CodigoAvisoLinea =
  | "sin_plan" | "cierre_menor_que_vendido" | "apertura_sin_valor"
  | "aprobacion_desactualizada"                        // tiene aprobación, pero su composición cambió: se usa Claudio
  | "curva_de_grupo" | "curva_plana" | "gml_inactivo";

export type CoberturaApi = {
  version_metodo: number;                              // VERSION_METODO_COBERTURA
  estado: "ok" | "sin_laminas" | "sin_corrida";
  anio: number;                                        // Y
  anio_origen: "derivado" | "parametro" | "anterior";  // §5.1
  k_prima: string;                                     // aaaa-mm
  meses: string[];                                     // §5.1
  cobertura_hasta: string;                             // último mes de la grilla (rótulo de «cobertura completa»)
  parametros: ParametrosCoberturaApi;
  corrida: { id: string; k_prima: string; vigente: boolean } | null;
  proyeccion: { id: string; nombre: string } | null;   // la del Flujo (§0.4)
  infantil?: { objetivo: number; anio: number; aprobado: number; claudio_sin_decision: number; k: number | null; aplicado: boolean; motivo: "sin_objetivo" | "otro_anio" | "sin_claudio" | null };
  lineas: LineaCoberturaApi[];
  avisos: { codigo: CodigoAvisoCobertura; texto: string; unidades?: number; enlace?: string }[];
  calculado_at: string;
};

export type CodigoAvisoCobertura =
  | "corrida_desactualizada"           // corrida de referencia de un k' anterior: recalcular Claudio
  | "vencidas_firmes_al_primer_mes"    // compras con OC de meses ≤ k': cerrar o reprogramar (08e, «Por cerrar»)
  | "vencidas_posibles_al_primer_mes"  // compras sin OC con llegada esperada vencida: mover la fecha esperada (08h)
  | "infantil_sin_subgenero"           // §0.3 y §5.9
  | "llegadas_sin_lamina" | "stock_sin_lamina"
  | "sin_reparto" | "sin_clave" | "llegadas_fuera"
  | "k_infantil_extremo"               // k fuera de [0,5; 2] o k = 0 (§5.5)
  | "anio_anterior" | "grilla_recortada"
  | "proyeccion_ausente";
```

**Qué calcula cada lado.** El servidor manda los insumos resueltos por línea (stock, llegadas por serie, venta, venta extra) y los avisos. `end`, `avg`, `imi`, agregados e indicador los calcula **la misma función pura** (`src/lib/cobertura/calculo.ts`) en el servidor (Excel de la Mesa, pruebas) y en el navegador (filtros, «Mis GM» e interruptor de llegadas, sin volver a pedir nada). Tamaño máximo de la respuesta: 400 KB (se mide en `qa`).

### 3.4 Servicio (`src/lib/cobertura/servicio.ts`, solo servidor)

- **`resumenesDeLaminas(ctx, proy, grupo: GrupoPantalla | null, opciones?: { soloCifras?: boolean })`**, extraída de `leerMesa` (que pasa a llamarla con su grupo y sin opciones). Condiciones del revisor:
  1. Con `grupo = null`, **excluye las láminas cuyo género no tiene grupo de pantalla**: hoy `armarResumen` hace `grupo: genero?.grupo ?? "hombre"` (`src/lib/mesa/servicio.ts`), y una lámina de `OTROS` caería en Hombre.
  2. Con `soloCifras`, **no lee** escrituras, plan de Luis, grupos de GMLE ni los valores de la corrida de cada aprobación vigente (la cifra aprobada está en `d_cierre` / `d_siguiente`, que trae `mesa_estado_laminas`): lee solo la corrida de referencia, el estado de las láminas y Vector2 de las aperturas.
  3. **Prueba de igualdad** (C-12) con las consultas simuladas (`vi.mock` de `src/lib/mesa/consultas.ts`) o de integración: hoy ninguna prueba ejercita `leerMesa`, así que la extracción no se puede dar por segura sin ella.
- **Stock y llegadas:** `leerContextoStock` **directo** (no `contextoStockDe`); fallo o nulo → `503 stock_no_disponible` y nada en caché (C-15).
- **Proyección:** `proyeccionDeCompras` (07k, §0.4) y `leerMesesDeAnio(d, id, Y, gmlIds)` / `(…, Y+1, …)`, cacheadas por `(proyeccion_id, updated_at)`.
- **Vendido:** Σ `real_corte` de la corrida de referencia si su `k'` es el de hoy; si no, `ventaPorAgrupacion`.
- **Responsables:** las combinaciones del usuario (M1b, como `combinacionesDe` del flujo), aparte del resultado cacheado (§5.10).
- `src/lib/cobertura/consultas.ts` es el único archivo que nombra `parametros_cobertura` (T3; prueba estática).

## 4. Pantallas

### 4.1 Quién ve Inicio

| Rol | Franja de pendientes | Indicador y grilla | Clic en una línea | Parámetros |
|---|---|---|---|---|
| `admin` | Desvíos 07i, Mesa pendientes, Llegadas vencidas | Todo, abre en «Todas» | Su lámina en la Mesa; icono «Llegadas» al Flujo | Ve y edita (T3) |
| `planner` | Ídem | Ídem | Ídem | Ve y edita (T3) |
| `gerente_compras` | Ídem (decisión 275) | Todo; abre en **«Mis GM»** si tiene combinaciones | Ídem | Ve y edita (T3) |
| `comprador` | Lo que su rol ve hoy y «Nueva compra» | Todas las líneas, abre en **«Mis GM»** si tiene combinaciones; las cifras del plan según la pregunta 3 | Al Flujo | Solo lectura |

- **«Mis GM» es un filtro, no un permiso** (decisión 28; ficha 08 regla 9): una lámina es «mía» si alguno de sus GML tiene un género × mundo del que soy responsable.
- **Cifras del plan para el comprador (pregunta 3).** La **decisión 113** dice que el comprador **no ve Planificación** (la decisión 99, que le deja ver venta y stock del flujo, no se extiende a los datos de la proyección), y `GET /api/mesa` usa `requirePlanner`. Inicio mostraría al comprador la venta de la mesa por lámina. *Por defecto:* sí la ve, porque el Flujo ya le muestra la venta proyectada de cada GML (decisión 99) y aquí van solo unidades por lámina, sin tiendas, soles ni costos. Si Javier dice que no, **el servidor** omite para ese rol `cierre`, `vendido`, `total_siguiente`, `aperturas`, `fuente`, `estado`, `aprobada` e `infantil` (la venta por mes sigue, porque sin ella no hay IMI, y es la misma información que el Flujo); la columna «Venta Mesa» y los chips «Aprobada» y «×k» no se pintan.
- **Comprador en «Todas» con una línea de GM ajeno:** el enlace al Flujo va **sin** `llegadas=` y rotulado «Ver en el Flujo (las llegadas las ve su responsable)», porque la tabla de llegadas de 08h oculta las de GM ajenos (decisión 297).

### 4.2 Orden de la página (`src/app/(app)/page.tsx`)

1. **Cabecera:** «Hola, *nombre*» y el rol en una línea.
2. **Franja «Pendientes»** (informe de UX, M1): los tres avisos existentes con sus mismas condiciones de rol, en una fila compacta (`Alert` en tono `aviso` o `info`, cada uno con su enlace); sin pendientes no se pinta; al final, «Nueva compra» para los roles que pueden crear compras. Se monta antes que el tablero y no espera su carga.
3. **Cobertura de líneas** (§4.3, §4.4): componente cliente `src/components/inicio/cobertura.tsx` que pide `GET /api/cobertura` con esqueleto de carga y «Reintentar» ante `503` o fallo de red. **Sin láminas** (`estado = "sin_laminas"`, hoy en producción): no se pinta el tablero; en su lugar, un `Alert` «La mesa de decisión aún no tiene láminas: la cobertura de líneas aparece cuando existan» con, para el admin, el enlace a la Mesa (que ya explica cómo crearlas, `a510360`).
4. **El estado de los módulos** pasa a **`/acerca`** («Acerca de Vector2»), enlazado desde la versión al pie del menú (`sidebar.tsx`); `puedeVerRuta` trata `/acerca` como `/`.

Los pendientes nuevos del informe de UX para comprador y gerente quedan fuera (§7); la franja queda lista para sumarlos.

### 4.3 Vista 1: indicador resumen (spec §5)

- **Título:** «Cobertura de líneas · IMI a 3 meses». Debajo, una línea de ayuda y «¿Cómo se calcula?», que despliega la nota de la spec §6: fórmula, corte («Stock real de tiendas y CD al cierre de *nov-26*»), qué llegadas cuentan, ene–mar 2028 = ene–mar 2027, Benavides suma venta y no stock, la proyección usada («la del Flujo: *nombre*») y, si aplica, el ajuste de Infantil con sus cifras.
- **Controles:** selector «Indicador de IMI al cierre de [mes]» (por defecto el primer mes de la grilla); chips «Mis GM» / «Todas» (si hay combinaciones); interruptor «Incluir compras sin OC» (antes de 08h, «Incluir borradores»), que recalcula en el navegador; «Descargar Excel»; «Parámetros» (T3, `requirePlanner`).
- **Tabla** (`DataTable`): filas Total, Hombre, Mujer, Infantil; columnas Líneas · % líneas < 4 · Sano 4–8 · > 8 · % ponderado por venta < 4 · Sano · > 8 · Cobertura completa hasta *dic-27* % líneas · % venta. Un decimal. Colores: < 4 `text-alerta`, sano `text-exito`, > 8 `text-marca-oscura`. Sin líneas con IMI: «—».
- **Celular (390 px):** una tarjeta por fila con barra apilada.

### 4.4 Vista 2: grilla de cobertura (spec §6)

- **Filtros en la URL** (`?genero=hombre&mundo=<id>&q=…&mes=2026-12&mio=1`): género (Hombre, Mujer, Infantil); mundo (en Infantil, `subgénero · mundo`); búsqueda por texto (regla de `coincideBusqueda` de la mesa); «Quitar filtros».
- **Jerarquía en una sola tabla** (`DataTable` con `claseFila`; no `TablaAgrupada`, que no alinea las 13 columnas entre grupos): fila **Total** del género o del filtro; filas **subtotal** por mundo (en Infantil, **por subgénero · mundo**, ordenadas por el orden del subgénero y luego por venta), plegables, abiertas si el filtro deja ≤ 40 líneas; **líneas** de mayor a menor venta de la grilla.
- **Columnas:** Línea (fija; chip «Aprobada», chip «×0,70» si se escaló, punto de aviso con su texto) · Stock cierre *nov* · Llega *dic-26 a dic-27* (`title`: «Firmes 1 200 u · sin OC 800 u · de meses vencidos: 100 u con OC, 50 u sin OC») · Venta Mesa · 13 columnas de IMI.
- **Celda de IMI:** una decimal; «99+» si el redondeado es ≥ 99; «sin venta» si es ∞; «—» si es nulo. Tooltip: «*dic-26*: stock fin de mes *900* u · venta prom. 3 meses siguientes *500* u». Semáforo sobre el valor redondeado (§5.6):

| Clase | Rango | Estilo |
|---|---|---|
| `i0` | < 1 | fondo `#FBE3E1`, texto `#9B1C12`: tokens nuevos `--quiebre-suave` y `--quiebre` en `globals.css` (`alerta` es naranja) |
| `i1` | 1 a < `banda_min` | `bg-aviso-suave text-aviso` |
| `i2` | `banda_min` a `banda_max` | `bg-exito-suave text-exito` |
| `i3` | > `banda_max` o «sin venta» | `bg-marca-suave text-marca-oscura` |
| — | nulo | sin color |

- **Clic en la línea:** para admin, planner y gerente, el título abre su lámina en la Mesa (`/planificacion/mesa?grupo=<grupo>&lamina=<id>`, que `leerFiltrosUrl` ya entiende) y el icono «Llegadas» abre el Flujo; para el comprador, el título abre el Flujo. Destino en el Flujo: con un GML, `/compras/flujo?genero_id=…&mundo_id=…&linea_id=…` y, desde la T3b de 08h, `&llegadas=linea:<clave>` (salvo la excepción de §4.1); con varios GML, el Flujo filtrado por género (y mundo si tiene uno).
- **Vacíos:** `sin_corrida` → `Alert` «La mesa de *2026* no tiene corrida de Claudio: las láminas sin decisión no tienen venta.» y «—» en las líneas sin plan; filtro sin resultados → «Ninguna línea con este filtro».
- **Avisos generales** plegados bajo el título, con unidades y enlace: vencidas con OC → Viajes y embarques › Por cerrar (solo a quien puede cerrar); vencidas sin OC → «mueve la fecha esperada de la compra» (al detalle de compras, filtrado); Infantil sin subgénero; sin lámina; `k` extremo; grilla recortada.

### 4.5 Parámetros (T3)

Modal «Parámetros de cobertura»: banda, meses del promedio, objetivo de Infantil y su año, año de la mesa (vacío = derivado), llegadas por defecto y nota obligatoria; versión vigente, autor, fecha e historial. Validaciones iguales a zod. Comprador: solo lectura.

### 4.6 Excel (spec §7)

«Descargar Excel» arma en el navegador (SheetJS, como `src/lib/mesa/excel.ts`) `Cobertura <aaaa-mm-dd>.xlsx`:

- hoja **`cobertura`**, una fila por línea, **todas las líneas** (los filtros de pantalla no recortan): Género · Subgénero · Mundo · Línea · Stock cierre *nov-26* · Llega *dic-26 a dic-27* · Venta Mesa *dic-26 a dic-27* · `IMI <mes>` × meses (número redondeado a un decimal, sin tope de 99; «sin venta»; vacío si es nulo); llegadas según el interruptor;
- hoja **`indicador`** del mes elegido; hoja **`parametros`** (versión, banda, promedio, objetivo de Infantil, llegadas, `k'`, `Y` y su origen, corrida, proyección del Flujo, fecha y hora).
- Para el comprador, si la pregunta 3 dice «no», sin la columna «Venta Mesa».

Además (pregunta 8, por defecto sí): la hoja `cobertura` en el Excel de la Mesa (`GET /api/mesa/exportar` suma `cobertura`).

## 5. Reglas de negocio (cada una con su prueba en `tests/cobertura.*.test.ts`)

### 5.1 Corte, año de la mesa y horizonte (R-1)

- **Corte** = `k'` (último mes publicado, `hastaPorDefecto`, decisión 182).
- **Año de la mesa `Y`:** si `anio_mesa` (parámetro) no es nulo, ese (`anio_origen = "parametro"`). Si no, `Y = año(k')` **solo si** la mesa de ese año tiene una **corrida vigente** (motor, `k'` de hoy) **y al menos una aprobación vigente**; si no, `año(k') − 1` (`anio_origen = "anterior"`, aviso `anio_anterior` si `año(k') − 1 ≠ año(k')`). *Por qué:* una corrida exploratoria al publicar enero no debe mover el tablero al año siguiente con todo en «sin plan».
- **Horizonte** = `k'+1 … dic(Y+1)`, con **tope de 15 columnas**: si fueran más, la grilla se corta en `k'+13` (13 columnas), `cobertura_hasta` lo dice y sale el aviso `grilla_recortada`. Caso actual: `k' = nov-26`, `Y = 2026` → `dic-26 … dic-27`, 13 columnas, como la spec. `k' = oct-26` → 14; `k' = dic-26` → 12; `k' = 2027-01` con `Y = 2026` → 11 (feb-27 a dic-27); `k' = 2027-01` con `Y = 2027` → serían 23, se recortan a 13 (feb-27 a feb-28). El largo final lo confirma Javier (pregunta 6).
- Horizonte vacío (`k' ≥ dic(Y+1)`) → `estado = "sin_corrida"`.

### 5.2 Venta por mes de una línea (R-2)

Con `R` = meses de la grilla en `Y` y `S` = meses en `Y+1`:

- `resto_Y = max(0, cierre − vendido)`, repartido en `R` en proporción a los **meses de `Y` de la misma proyección** (Σ de las filas de los GML de la lámina, normalizado sobre `R`); si suman 0, con la curva de `Y+1` de esos meses de calendario; si también, en partes iguales. Con un solo mes en `R` (hoy, dic-26): `venta[dic-26] = max(0, cierre_26 − vendido_ene_nov_26)`, la spec.
- `venta[m] = total_siguiente × curva[mes de calendario]` para `m ∈ S`.
- `venta_extra` = la venta del mismo mes de calendario de `Y+1` (ene–mar 2028 = ene–mar 2027).
- Sin plan, la parte correspondiente es 0 y la línea lleva `sin_plan`. Nada se redondea.

### 5.3 Curva de `Y+1` (R-3)

`curva[mes] = Σ meses de Y+1 de todas las filas de los GML de la lámina ÷ su total`, de la **proyección del Flujo** (§0.4). Sin filas con total > 0: la del subtotal (mismo género o subgénero y mundo; `curva_de_grupo`); si tampoco, 1/12 (`curva_plana`). Sin proyección del Flujo: todas planas y `proyeccion_ausente`. Suma 1.

### 5.4 Llegadas por mes (R-4)

Del contexto de stock de la mesa (borrador, confirmada, recibida), por GML de la lámina:

- **Entrega pendiente:** con `periodo ≤ k'` (vencida), suma en el **primer mes** y en `llegadas_vencidas` **de su serie**; dentro del horizonte, en su mes; después del horizonte, no entra (`llegadas_fuera`).
- **Recepción** con `recibida_periodo > k'`: suma en su mes (el stock publicado aún no la trae, como el flujo). Con `≤ k'`: nada.
- **Cierre de 08e** (recepción dirigida en un mes `≤ k'`): nada, y la entrega deja de estar pendiente. Coherente con la **decisión 262**: recibir o cerrar no mueve el stock real, solo sale de «por recibir».
- **Serie:** posible si el estado de la compra está en **`ESTADOS_COMPRA_POSIBLES`** (`src/lib/flujo/tipos.ts`, el predicado del Flujo; hoy `["borrador"]`); firme si no. Antes y después de 08h es el mismo conjunto (las etapas negociación a aprobación SA son borradores; desestimada es cancelada y no se lee, decisión 283): solo cambia el rótulo.
- **Avisos de vencidas por serie:** las firmes vencidas → «ciérralas o reprográmalas» (08e, «Por cerrar»); las posibles vencidas → «mueve la fecha esperada de la compra» (no tienen OC: no se cierran).
- **Qué suma:** con el interruptor encendido, firmes + posibles (la spec); apagado, solo firmes. Las dos series viajan siempre.
- Lotes sin reparto y unidades sin agrupación resoluble no se ubican en ninguna lámina: `sin_reparto` y `sin_clave` con unidades.

### 5.5 Ajuste de Infantil (R-5)

Solo si `objetivo_infantil` no es nulo **y** `objetivo_infantil_anio = Y+1`. Sobre las láminas del grupo Infantil (los cinco subgéneros):

- `aprobado = Σ d_siguiente.valor` de las que tienen aprobación vigente **y estado `aprobada` o `aprobada_con_cambios`** (con Benavides). Las `desactualizada` van con las de Claudio (§0.2).
- `claudio_sin_decision = Σ (claudio con ajustes + aperturas)` de las demás.
- `k = max(0, objetivo − aprobado) ÷ claudio_sin_decision`; cada lámina sin decisión vigente usa `(claudio + aperturas) × k` (`claudio_escalado`, chip «×k»).
- `claudio_sin_decision = 0` → no se escala (`motivo = "sin_claudio"`).
- **Límites:** sin tope por defecto; aviso `k_infantil_extremo` si `k < 0,5`, `k > 2` o `k = 0` (con `k = 0`, toda línea sin decisión de Infantil sale con venta 0 y «sin venta»; el aviso lo dice con las cifras). Si Javier quiere un tope, es un parámetro más (pregunta 5).
- El cierre de `Y` no se escala; Hombre y Mujer no tienen objetivo; el ajuste existe **solo en Inicio**.

### 5.6 IMI de una línea (R-6)

```
st = stock_ini
para cada mes i de la grilla:
    st      = max(0, st + llegadas[i] − venta[i])      # sin stock, el mes siguiente parte de 0
    end[i]  = st
    avg[i]  = Σ venta de los meses_promedio siguientes (con venta_extra al final) ÷ meses_promedio
    imi[i]  = avg > 0 ? end ÷ avg : (end > 0 ? ∞ : null)
```

- `end = 0` con `avg > 0` → IMI 0,0, clase `i0`.
- **Banda, semáforo y «99+» sobre el valor redondeado a un decimal** (mitad hacia arriba, tolerancia 1e-9): 3,96 → «4,0» sano; 8,04 → «8,0» sano; 8,05 → «8,1» sobrestock.
- Banda: `corto` < `banda_min`; `sano` entre `banda_min` y `banda_max`, incluidos; `sobrestock` > `banda_max` o ∞. Semáforo: `i0` < 1 (fijo, spec §6); `i1` de 1 a < `banda_min`; `i2` sano; `i3` sobrestock.

### 5.7 Nombre de la métrica (R-7)

Vector2 ya tiene el **IMI del Flujo** (stock ÷ promedio de los **doce** meses siguientes, con la banda de `flujo_parametros`) y la **cobertura de la mesa** (stock + llegadas ÷ venta mensual media de `Y+1`). Esta se llama siempre **«IMI a 3 meses»**, con banda propia; la ayuda dice en qué se diferencia del Flujo.

### 5.8 Agregados e indicador (R-8)

- **Subtotales y totales:** `IMI[i] = imi(Σ end[i], Σ avg[i])`. **Nunca se promedian IMI.** Stock, llegadas y venta del subtotal son sumas.
- **Indicador** del mes `i` (Total, Hombre, Mujer, Infantil; respeta «Mis GM» y el interruptor): Líneas = IMI no nulo; % por banda = conteo ÷ Líneas (∞ en > 8); % ponderado = Σ `venta_Y+1` de la banda ÷ Σ `venta_Y+1` de las líneas con IMI (divisor 0 → «—»); cobertura completa = líneas con `venta_Y+1 > 0` **y** `end > 0` en toda la grilla ÷ líneas con `venta_Y+1 > 0` (el numerador se limita al divisor), y su versión ponderada. Total = Hombre + Mujer + Infantil (líneas, no porcentajes).

### 5.9 Universo de líneas, Infantil por subgénero y cuadres (R-9)

- Entran las láminas **activas con grupo de pantalla** (H, M y los cinco subgéneros infantiles) y al menos un GML. Un GML desactivado suma su stock y sus llegadas, con `gml_inactivo`.
- **Infantil por subgénero:** cada lámina infantil pertenece a un solo subgénero (`genero_id`); el subtotal es `subgénero · mundo`; ninguna lámina infantil cae en Hombre ni en Mujer (prueba con una lámina de `OTROS`, que se excluye).
- **Infantil sin subgénero** (§0.3): stock y llegadas de GML de `OTROS` o sin lámina activa se suman aparte (`infantil_sin_subgenero` para `OTROS` si Javier confirma la pregunta 10; si no, `stock_sin_lamina` / `llegadas_sin_lamina`), con unidades por mes, sin sumarse a ninguna línea.
- **Cuadre de stock:** Σ `stock_ini` + stock sin lámina (incluido `OTROS`) + `sin_clave.stock` = stock de CD + tiendas activas de `k'` del contexto.
- **Cuadre de llegadas**, por serie: Σ llegadas de la grilla + sin lámina + `llegadas_fuera` = pendiente del contexto con periodo `> k'` o vencido + recepciones con `recibida_periodo > k'`.

### 5.10 Rendimiento y caché (R-10)

- **Se calcula al leer**, sin tabla de resultados ni `VERSION_METODO_FLUJO`. Las piezas pesadas ya tienen caché (contexto de stock de la mesa, 60 s; valores de corrida, por id; venta por agrupación, por huella), más **`leerMesesDeAnio` cacheada por `(proyeccion_id, año)` y la parte de proyección de `flujo_huella_base()`**.
- **Caché del resultado sin usuario** (`CacheDireccion`, **TTL 5 min**, el de serie): clave = `VERSION_METODO_COBERTURA` · **`flujo_huella_base()`** (cubre compras, cargas publicadas y proyecciones) · `Y` y su origen · versión de parámetros (o `"constante"`) · id de la proyección leída · id de la corrida de referencia · huella de versiones de láminas (lámina y versión máxima) · `updated_at` máximo de `laminas` y `lamina_gml` · día de Lima. Sin el parámetro de llegadas (§3.2). **Un fallo nunca se guarda**, y un contexto de stock nulo es un fallo (C-15). «Mis GM» y la omisión de cifras por rol se aplican después, por usuario.
- **Presupuesto** (medido en `qa` con 300 láminas y 600 GML sintéticos): ≤ 4 s en frío, ≤ 300 ms con caché. Inicio no espera al tablero.

### 5.11 Invariantes de los parámetros (T3, R-11)

Solo inserción (trigger, humo); vigente = versión máxima; `base_version` vieja → `409`; sin cambios no crea versión; banda máxima > mínima; objetivo y año juntos; solo `.rpc(`; desde la T3, `COBERTURA_POR_DEFECTO` solo en `tests/`.

### 5.12 Seguridad (R-12)

`GET` con `requireUser`, `POST` con `requirePlanner`. La respuesta no lleva costos, soles, precios ni cifras por tienda. **No se apoya en la decisión 113 como permiso:** la 113 dice lo contrario (el comprador no ve Planificación ni datos de la proyección); que el comprador vea la venta de la mesa por lámina es una excepción que Javier decide (pregunta 3), y si dice que no, el servidor omite esos campos (§4.1). La caché no guarda nada por usuario.

## 6. Criterios de aceptación / hito de prueba

### 6.1 Casos sintéticos (`tests/cobertura.fixture.ts`; cifras inventadas)

Banda 4–8, promedio 3, `k' = 2026-11`, `Y = 2026`, grilla dic-26 … dic-27.

**Lámina A** (corta, quiebre y rebote): `stock_ini = 1 000`; `cierre = 5 000`, `vendido = 4 600` → `venta[dic-26] = 400`; `total_siguiente = 6 000` plano (500 por mes); llegadas firmes dic-26 300 (100 vencidas de oct-26) y mar-27 2 000.

| Mes | dic-26 | ene-27 | feb-27 | mar-27 | abr-27 | may-27 | jun-27 … dic-27 |
|---|---|---|---|---|---|---|---|
| `end` | 900 | 400 | **0** (sería −100) | **1 500** (sin tope, 1 400) | 1 000 | 500 | 0 |
| `avg` | 500 | 500 | 500 | 500 | 500 | 500 | 500 |
| IMI | 1,8 (`i1`) | 0,8 (`i0`) | 0,0 (`i0`) | 3,0 (`i1`) | 2,0 (`i1`) | 1,0 (`i1`) | 0,0 (`i0`) |

Stock 1 000 · Llega 2 300 (`llegadas_vencidas.firmes = 100`) · Venta Mesa 6 400 · `venta_Y+1 = 6 000` · cobertura completa: no.

**Lámina B** (sin venta): stock 3 000; `cierre = 2 000`, `vendido = 2 100` → `venta[dic-26] = 0` y `cierre_menor_que_vendido`; `total_siguiente = 0`. `end = 3 000` siempre, `avg = 0` → «sin venta», `i3`, sobrestock; fuera del divisor de cobertura completa.

**Lámina C** (sin dato): stock 0, sin llegadas, `cierre = vendido`, total 0 → «—», fuera del indicador.

**Lámina D** (estacional): stock 1 200; `total_siguiente = 1 200` con curva ene 0,25 · feb 0,25 · mar a dic 0,05.

| Mes | dic-26 | ene-27 | feb-27 | mar-27 | oct-27 | nov-27 | dic-27 |
|---|---|---|---|---|---|---|---|
| `end` | 1 200 | 900 | 600 | 540 | 120 | 60 | 0 |
| `avg` | 220 | 140 | 60 | 60 | 140 | 220 | 220 |
| IMI | 5,5 (`i2`) | 6,4 (`i2`) | 10,0 (`i3`) | 9,0 (`i3`) | 0,9 (`i0`) | 0,3 (`i0`) | 0,0 (`i0`) |

**Lámina E** (cubierta, «99+»): stock 10 000; `venta[dic-26] = 100`; 1 200 plano. `end[dic-26] = 9 900`, `avg = 100` → «99+»; `end[dic-27] = 8 700` → cobertura completa: sí.

**Lámina F** (aprobación desactualizada, Infantil «NIÑAS · URBANO»): aprobada con `d_siguiente.valor = 9 000` y dos GML; se le agrega un tercero (estado `desactualizada`); Claudio con ajustes + aperturas = 10 000.

**Criterios:**

- [ ] **C-1 Cálculo:** A a E dan exactamente las tablas (incluidos el 0 de feb-27 y el 1 500 de mar-27 de A).
- [ ] **C-2 ∞ y nulo:** B «sin venta» en azul y en > 8; C «—» y fuera de «Líneas».
- [ ] **C-3 Agregado:** A y D en un mundo → dic-26 `END = 2 100`, `AVG = 720`, IMI **2,9** (no 3,6).
- [ ] **C-4 Indicador dic-26** con A a E: Líneas 4; < 4 25,0, sano 25,0, > 8 50,0; ponderado (divisor 8 400) 71,4 · 14,3 · 14,3; cobertura completa 33,3 % de líneas y 14,3 % de venta.
- [ ] **C-5 Redondeo:** 3,96 → «4,0» sano; 8,04 → «8,0» sano; 8,05 → «8,1» sobrestock; 0,95 → «1,0» `i1`; 98,96 → «99+».
- [ ] **C-6 Infantil:** objetivo 120 000 (2027); aprobado 50 000; Claudio sin decisión 100 000 → `k = 0,70`, una lámina de 10 000 pasa a 7 000 con «×0,70». Aprobado 130 000 → `k = 0` y aviso `k_infantil_extremo`. Claudio 40 000 con objetivo 120 000 y aprobado 0 → `k = 3` y el mismo aviso. Claudio 0 → `sin_claudio`. Objetivo de 2027 con `Y+1 = 2028` → `otro_anio`.
- [ ] **C-7 Llegadas:** firme vencida de oct-26 → dic-26 y `vencidas.firmes`, aviso «Por cerrar»; borrador vencido → dic-26 en la serie posible, `vencidas.posibles` y aviso «mueve la fecha esperada»; recepción `recibida_periodo = 2026-12` → dic-26; cierre de 08e → nada; entrega de ene-28 → fuera; cancelada → nunca. La serie posible usa `ESTADOS_COMPRA_POSIBLES` (prueba estática: `calculo.ts` y `servicio.ts` no comparan con `"estimado"`).
- [ ] **C-8 Resto de `Y` con dos meses:** `k' = 2026-10`, `cierre = 5 000`, `vendido = 4 000`, meses de 2026 de la proyección nov 100 · dic 300 → nov-26 250, dic-26 750; 14 columnas.
- [ ] **C-9 Año de la mesa:** `k' = 2027-01`, sin corrida vigente de 2027 → `Y = 2026`, `anio_anterior`, grilla feb-27 … dic-27 (11). **C-9b:** con corrida vigente de 2027 pero sin aprobaciones → sigue `Y = 2026`; con corrida vigente y una aprobación → `Y = 2027`, 23 columnas recortadas a 13 (feb-27 … feb-28), `grilla_recortada`; con `anio_mesa = 2026` → `Y = 2026` siempre.
- [ ] **C-10 Mundo VARIOS:** «Otras» y una lámina con GML propios de dos mundos van a VARIOS; un `mal_clasificado` no la vuelve VARIOS. **C-10b Subgénero:** dos láminas de «NIÑAS · URBANO» y una de «NIÑOS · URBANO» dan dos subtotales distintos; una lámina de `OTROS` no aparece en ningún grupo y su stock sale en el aviso.
- [ ] **C-11 Cuadres** de §5.9.
- [ ] **C-12 Sin cambios fuera:** ningún archivo de `src/lib/flujo/` cambia (prueba sobre el diff); `leerMesa` da la misma salida antes y después de extraer `resumenesDeLaminas` (prueba con consultas simuladas); `resumenesDeLaminas(…, null)` excluye `OTROS`; con `soloCifras` no llama a las lecturas de escrituras, Luis, GMLE ni corridas de aprobaciones (espías); `proyeccionDeCompras` elige la misma proyección que el Flujo en los casos de `planHorizonte`.
- [ ] **C-13 Guards y roles:** las rutas con su guard; comprador `200` en `GET /api/cobertura` y `403` en el `POST`; con la pregunta 3 en «no», la respuesta del comprador no trae `cierre`, `total_siguiente`, `fuente`, `estado` ni `infantil`.
- [ ] **C-14 Excel:** hoja `cobertura` con una fila por línea; E 99,0 (no «99+»), B «sin venta», C vacío; Subgénero lleno solo en Infantil.
- [ ] **C-15 Stock no disponible:** si `leerContextoStock` falla o devuelve nulo, `GET /api/cobertura` responde `503 stock_no_disponible`, la siguiente lectura vuelve a intentarlo (nada en caché) y ninguna línea sale «corta» por stock 0.
- [ ] **C-16 Desactualizada:** F usa Claudio (10 000), no 9 000; no lleva «Aprobada»; aviso `aprobacion_desactualizada`; no suma en `aprobado` del ajuste de Infantil y sí en `claudio_sin_decision`.

### 6.2 Hito con Javier (sección AF; en Railway, sin escribir nada)

Precondición: las láminas existen en producción.

- [ ] Inicio abre con la franja de pendientes y el tablero debajo; el estado de los módulos está en «Acerca de».
- [ ] El indicador muestra Total, Hombre, Mujer e Infantil para dic-26 y cambia de mes.
- [ ] Hombre: total, subtotales por mundo y líneas por venta; **Infantil: subtotales «subgénero · mundo»**, cada línea en su subgénero.
- [ ] Una línea aprobada coincide con el total aprobado de la mesa (tiendas + Benavides); una sin decisión usa Claudio con ajustes + Benavides (en Infantil, «×k» si hay objetivo).
- [ ] El stock de una línea de un solo GML coincide con el stock del GML en el Flujo (tiendas + CD) para el mismo mes publicado.
- [ ] Las llegadas firmes de una línea de un solo GML coinciden con las del Flujo **dentro del mismo horizonte y solo en las filas que el Flujo ubica** (los posibles sin fila van a «Sin fila» en el Flujo y a `sin_reparto` / `sin_clave` aquí); al apagar «Incluir compras sin OC» quedan solo las firmes.
- [ ] La proyección que nombra la ayuda es la misma que usa el Flujo.
- [ ] Tooltip y colores según el semáforo; clic a la Mesa o al Flujo según el rol; comprador con GM abre en «Mis GM».
- [ ] La descarga trae `cobertura`, `indicador` y `parametros`.
- [ ] (T3, si se construye) Cambiar el objetivo de Infantil crea una versión con nota y cambia el escalado.

## 7. Fuera de alcance

- Tablero de pendientes por rol completo del informe de UX (mis huecos, mis borradores, embarques con hitos vencidos, compras por aprobar): ficha propia, después de 08h.
- Detalle de llegadas dentro de Inicio (lo da el Flujo, 08h §4.5); «contrato» como origen (no existe).
- La columna `generos.grupo` en el maestro (§0.3; pregunta 11).
- Elegir o cambiar la proyección (es de 07k); proyección de 2028.
- Objetivos para Hombre y Mujer; cualquier ajuste que cambie la mesa o la proyección.
- Cobertura por agrupación o por GML (la mesa la tiene por agrupación); histórico del IMI; cambiar o unificar el IMI del Flujo; avisos por correo.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| **Producción tiene 0 láminas**: el nuevo Inicio no tendría tablero | Precondición para publicar la T2: Javier crea las láminas (07j E1c). Mientras tanto, franja + aviso, sin tablero (§4.2) |
| Un fallo de lectura del stock haría todo «corto» y quedaría en caché | `leerContextoStock` directo, `503` sin cachear (C-15) |
| Contar dos veces una lámina desactualizada | Se trata como sin decisión (C-16) |
| Tres métricas de cobertura con nombres parecidos | «IMI a 3 meses» siempre, ayuda que explica la diferencia (§5.7) |
| El comprador ve la venta de la mesa, que la decisión 113 reserva a Planificación | Pregunta 3; si no, el servidor omite los campos |
| `k` de Infantil extremo (0 o muy alto) distorsiona todo Infantil | Aviso con cifras; tope opcional (pregunta 5) |
| Una corrida exploratoria cambia el año del tablero | `Y` solo cambia con corrida vigente y una aprobación, o con `anio_mesa` (C-9b) |
| 07k cambia cómo se elige la proyección | El resolutor único de 07k, `proyeccionDeCompras`, el mismo del Flujo (§0.4) |
| Borradores y negociaciones inflan la cobertura | Interruptor y las dos series en tooltip y Excel |
| Vencidas sin resolver inflan el primer mes | Avisos por serie con el camino correcto (cerrar o mover la fecha) |
| Mercadería infantil cargada en `OTROS` o en GML sin lámina | Aviso con unidades y cuadre (§5.9); pregunta 10 |
| `vendido` de una corrida vieja | Solo se usa `real_corte` si la corrida es del `k'` de hoy; si no, `venta_seguimiento` |
| Frío lento | Cachés existentes, `flujo_huella_base()` en la clave, TTL 5 min, Inicio no espera |

## 9. Decisiones propuestas (provisionales; se registran al construir)

- **299 · Inicio = franja de pendientes por rol + cobertura de líneas**; sin láminas, solo la franja y un aviso; el estado de los módulos pasa a `/acerca`.
- **300 · Una línea es una lámina activa con grupo de pantalla**; VARIOS para «Otras» y mundos mezclados; GML sin lámina fuera, con aviso y cuadre.
- **301 · Corte y horizonte derivados:** corte = `k'`; `Y` = `año(k')` solo con corrida vigente y al menos una aprobación de ese año, si no el anterior, o el parámetro `anio_mesa`; grilla `k'+1 … dic(Y+1)` con tope de 15 columnas (si no, 13 desde `k'+1`).
- **302 · Fuentes de venta:** aprobación vigente con estado `aprobada` o `aprobada_con_cambios`; si no, Claudio con ajustes + Benavides; sin corrida, «sin plan». `vendido` = Σ `real_corte` de la corrida si es del `k'` de hoy, si no `venta_seguimiento`.
- **303 · Curva de `Y+1` y reparto del resto de `Y`** con los meses de la proyección del Flujo; respaldo de subtotal y plana, con aviso.
- **304 · Llegadas** del contexto de la mesa: vencidas al primer mes por serie, recepciones `> k'` en su mes, cierres de 08e nada (262), posteriores fuera; posible = `ESTADOS_COMPRA_POSIBLES` del Flujo; por defecto suman firmes y posibles, con interruptor. M16 no toca `src/lib/flujo/`.
- **305 · «IMI a 3 meses» con banda propia**, separada de `flujo_parametros`.
- **306 · Banda, semáforo y «99+» sobre el valor redondeado a un decimal.**
- **307 · Agregados con `Σ end ÷ Σ avg`**; cobertura completa limitada a las líneas con venta de `Y+1`.
- **308 · Ajuste de Infantil** con `k = max(0, objetivo − aprobado) ÷ Claudio sin decisión`, solo para el año `Y+1` y solo en Inicio; aviso fuera de [0,5; 2] o con `k = 0`.
- **309 · Parámetros en constante; tabla versionada `parametros_cobertura` solo cuando Javier pida moverlos** (T3, migración `0M16`).
- **310 · Visibilidad:** los cuatro roles ven todas las líneas; comprador y gerente con GM abren en «Mis GM»; el comprador ve las cifras del plan solo si Javier lo confirma (excepción a la decisión 113); enlace al Flujo sin `llegadas=` en GM ajenos (297).
- **311 · Se calcula al leer**, con caché del resultado sin usuario de 5 min por `flujo_huella_base()` y el resto de la clave; un contexto de stock fallido o nulo es `503` y no se cachea.
- **312 · Excel** con `cobertura`, `indicador` y `parametros`; la hoja `cobertura` también en el Excel de la Mesa.
- **313 · Una sola función pura de cálculo** para servidor y navegador.
- **314 · Una lámina desactualizada no cuenta como aprobada** en Inicio ni en el ajuste de Infantil.
- **315 · M16 lee la proyección del Flujo por el resolutor único de 07k, `proyeccionDeCompras`**, con el `anio` del Flujo; nunca se acopla al ciclo cerrada / en trabajo / viva.
- **316 · Infantil va por subgénero** (el subgénero es el género del GML y de la lámina, Q10 y decisión 184): subtotal `subgénero · mundo` y control de unidades sin subgénero (`OTROS` o sin lámina) con aviso. La lista de géneros infantiles sigue en código hasta que Javier pida llevarla al maestro.

## 10. Tandas de construcción

| Tanda | Quién | Qué | Sale con |
|---|---|---|---|
| **T0** | Javier | Respuestas a §11 (la revisión del `arquitecto-revisor` ya está incorporada) | — |
| **T1** | `backend` (opus) | `src/lib/cobertura/{calculo,parametros,esquemas,tipos-api,servicio}.ts`; `resumenesDeLaminas` con sus tres condiciones; `proyeccionDeCompras` de 07k (o, si 07k no está construida, con su firma y el cuerpo de hoy); estado de la compra en `CandidataLlegada`; `GET /api/cobertura`; pruebas C-1 a C-16 | Sin migración |
| **T2** | `frontend` (opus), en paralelo sobre §3.3 | Inicio (cabecera, franja, tablero, vacío sin láminas), `/acerca`, tokens `--quiebre*`, `puedeVerRuta`, Excel | T1 + T2 juntas, **después de que Javier cree las láminas** |
| **T3** (condicional) | `datos` (opus) → `backend` + `frontend` | Migración `0M16` con humo; rutas de parámetros; modal; hoja `cobertura` en el Excel de la Mesa (esta parte puede ir en la T2 si es barata) | Parche siguiente; migración antes del código |
| **T4** | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | Puerta QA (presupuesto en frío y caliente, 390 px); auditoría (guards, campos omitidos al comprador si aplica, caché sin datos por usuario); informe; PLAN, DECISIONES 299–316, CHANGELOG, checklist AF, `APP_VERSION` | Hito con Javier |

Orden: M16 no depende de 08h (la serie posible usa el predicado del Flujo, que ya está en la T3b de 08h; si se construyera antes, se define igual en `flujo/tipos.ts`). Depende de 07k solo a través de `proyeccionDeCompras`.

## 11. Preguntas abiertas para Javier (cada una con su defecto; ninguna bloquea la T1)

1. **¿Las compras sin OC (borradores; desde 08h, negociación a aprobación SA) suman al stock proyectado?** *Por defecto: sí, como tu spec, con un interruptor para ver solo las firmes.*
2. **¿El comprador ve todas las líneas o solo las de sus GM?** *Por defecto: todas, abriendo en «Mis GM».*
3. **¿El comprador ve la venta de la mesa por línea (cierre, 2027, aprobada o no)?** Hoy no ve Planificación (decisión 113). *Por defecto: sí, porque el Flujo ya le muestra la venta proyectada (decisión 99); si dices que no, se le ocultan esas cifras y queda solo el IMI.*
4. **¿Banda sana propia (4–8) o la del Flujo?** *Por defecto: propia.*
5. **¿El objetivo de Infantil (120 000 u con Benavides) es solo para 2027, y quieres un tope para el factor de escala?** *Por defecto: solo 2027 y sin tope, con aviso si el factor queda bajo 0,5, sobre 2 o en 0.*
6. **¿Cuántas columnas al cambiar de año?** *Por defecto: hasta diciembre del año que decide la mesa (hoy 13), y si fueran más de 15, los 13 meses siguientes al corte. El año solo cambia cuando la mesa nueva tiene corrida vigente y al menos una aprobación.*
7. **¿El estado de los módulos pasa a «Acerca de Vector2»?** *Por defecto: sí.*
8. **¿La hoja `cobertura` va también en el Excel de la Mesa?** *Por defecto: sí.*
9. **¿El color se decide con el número redondeado que se ve?** *Por defecto: sí.*
10. **¿El género `OTROS` tiene mercadería infantil sin subgénero?** *Por defecto: no se sabe; su stock y sus llegadas se muestran aparte, sin sumar a ninguna línea.*
11. **¿Llevamos al maestro de géneros a qué grupo (Hombre, Mujer, Infantil) pertenece cada uno, para que un subgénero nuevo no requiera código?** *Por defecto: no por ahora.*
12. **¿Basta con el proveedor como origen de las llegadas (visible en el Flujo), ya que el contrato no existe?** *Por defecto: sí.*
13. **¿Quieres mover el objetivo y la banda sin publicar una versión (tabla de parámetros con historial)?** *Por defecto: no hasta que lo pidas; quien edita será admin, planner y gerente de compras, con nota.*
