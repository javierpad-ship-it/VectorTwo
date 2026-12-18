# 08l2 · Necesidades de compra: líneas de temporada que se agotan

> **Estado: construida y publicada en `0.38.1 · Temporada`** (2026-12-18). Migración `0063` (marcador `08L2`) aplicada en Vector2 el 2026-12-17 con `execute_sql`: poscondiciones en verde, `md5(prosrc)` de `guardar_parametros_necesidades` igual al del repo, registro en `migraciones_aplicadas` y la versión 1 de `necesidades_parametros` con `fin_verano` 4, `fin_invierno` 9 y `objetivo_fuera` 5.0. QA con H1 a H5 corregidos y seguridad sin hallazgos altos (los menores, corregidos): ver §13. Decisiones 550 a 559 registradas en `docs/DECISIONES.md`. **Falta el hito BI** con Javier (`docs/pruebas/cowork-checklist.md`), que además confirma o veta los valores por defecto de §13 (mayoría en las mixtas, venta baja con 0 en la temporada siguiente, `repf = min(reposición, objetivo fuera)` y cambio de marca visible al renovarse la caché del Flujo).
>
> Historia de la especificación: del `arquitecto` (opus), 2026-12-17. Primera versión sobre HEAD `5c54373`; **ajustada el mismo día** sobre `3c2427d` (vigente `0.37.2 · Fechas`) con la revisión independiente (§12) y la segunda tanda de respuestas de Javier. Ajusta la ficha `08l` (Necesidades de compra por IMI, publicada en `0.37.0 · Necesidades`) sin reescribirla: lo que no se nombra aquí sigue como dice la 08l, con su §13.
>
> - **Pedido de Javier (2026-12-17, textual):** «Hay un error. Cuando calculas la necesidad de compras hay que tener en cuenta dos cosas. Uno, que las líneas de invierno y verano tienen que agotarse en la temporada. Entonces, por ejemplo, camisas manga corta, ya en marzo no me tiene que pedir una recompra, me tiene que pedir que se agote en abril. Y mantener la venta estacional de los meses siguientes. Y por otro lado, yo no quiero mantener IMI 6 siempre. Lo que yo quiero hacer es, cuando llegue a IMI 3, comprar para IMI 6. Luego vuelvo a llegar a IMI 3, vuelvo a comprar para llegar a IMI 6, luego bajo y así sucesivamente.»
> - **Sus respuestas (mandan sobre todo lo demás; la segunda tanda reemplaza a la primera donde chocan):**
>   1. Qué líneas son de temporada: **la marca de temporada de la agrupación de estacionalidad** (`agrupaciones_estacionalidad.temporada`: verano, invierno o todo el año), la que ya pone el planner y usa la proyección. **No se deduce de la curva** (segunda tanda; reemplaza la primera respuesta, «se deduce de la curva de venta»).
>   2. **El verano termina en abril y el invierno en septiembre**, igual para todas las líneas de cada temporada y editable en parámetros.
>   3. En los meses finales de la temporada: **comprar solo lo que falta hasta el fin**.
>   4. IMI 3 → 6: **ya funciona así** (confirmación, no vio ningún caso que pida todos los meses). Se mantiene, se explica en pantalla y se fija con una prueba.
>   5. **Fuera de temporada** (verano: de mayo a septiembre), textual: «lo lleva a 5 de los meses de venta baja de verano. (esto lo podemos hacer parametrizable?)». Se lee así: fuera de temporada la sugerida lleva el stock a **IMI 5 medido con la venta baja de esos meses**, con el mismo diente de sierra, y el 5 es un **parámetro nuevo**, «IMI objetivo fuera de temporada», guardado como los demás predeterminados.
> - **Numeración (dada por el coordinador):** ficha `08l2`, **decisiones de la 550 a la 559** (la 08m usa de la 526 a la 539 y la 08n de la 540 a la 549), **hito BI** del checklist (BG es de la 08m y BH de la 08n), commits `M8:`.
> - **Una migración** pequeña (§2.3), marcador **`08L2`**, número **`0063`** (la `0062` la tomó la 08m, ya aplicada en vector-two): tres columnas en `necesidades_parametros` y el reemplazo de su función de guardado.
> - **Versión:** el **parche** siguiente a la vigente al publicar, con la etiqueta **`· Temporada`**. Hoy rige `0.37.2 · Fechas` y está por salir `0.38.0 · Embarques`: si esta sale después, será `0.38.1 · Temporada`. Es un arreglo de una regla de cálculo («hay un error»), no una función nueva, así que va como parche (regla de la 491). La etiqueta no lleva «M8», porque `tests/ux10.textos.test.ts` lo prohíbe en `src/`.
> - **No se tocan** las fichas 08m ni 08n, `flujo_parametros`, `TEMPORADAS_DEFECTO`, `flujo_huella_base()`, la proyección (M6, M7), los maestros de agrupaciones (M3), M12, Inicio, la 16b (en pausa) ni `lineas.temporada`.
> - **Sin datos reales de Lukers:** todas las cifras de esta ficha son inventadas. Los conteos de §0 son los que el revisor leyó en vector-two y se citan solo como orden de magnitud.

## 0. Punto de partida (lo que hace hoy `0.37.2`)

| Pieza | Dónde | Qué hace hoy |
|---|---|---|
| Disparo y cuánto | `src/lib/necesidades/calculo.ts` (R4, R5 de la 08l) | Pide solo si `base < reposicion × venta3`, y entonces lleva a `objetivo × venta3`. **Ya es el diente de sierra que pide Javier** (punto 4). No distingue temporadas |
| Venta a 3 meses | R1 y R2 de la 08l | `venta3(j)` promedia los 3 meses siguientes (siempre ÷ 3); después de H se extiende con `extenderDemanda` (repite los últimos 12 meses; la API manda 3) |
| **Marca de temporada** | `agrupaciones_estacionalidad.temporada` (M3, `0011`: `verano`, `invierno`, `todo_el_ano`) | La pone el planner por agrupación de estacionalidad (DECISIONES, 2026-10-13, M6). M7 guarda en cada fila de la proyección su **agrupación dominante** (`proyeccion_filas.agrupacion_estacionalidad_id`, la de más peso de la unidad GML o GMLE; empate por nombre) y su temporada. El Flujo ya la recibe: cada registro de `FlujoCalculado.cerrada.filas` (`FilaCerradaApi`) trae `temporada`, que `armarFilasCerradas` toma del catálogo vigente de esa agrupación. Orden de magnitud que leyó el revisor: 28 GML en verano, 174 en invierno y 376 en todo el año |
| Temporadas globales | `TEMPORADAS_DEFECTO` (`src/lib/marcas-barrer/tipos-api.ts`), editables en `flujo_parametros.temporadas` | Verano de oct a mar e invierno de abr a sep (decisión 31). Ya vienen normalizadas en `FlujoCalculado.parametros.temporadas` (`ParametrosFlujoApi`), cubiertas por la huella del Flujo. Cambiarlas deja obsoletos los repartos de M12 (`huella_config`) |
| `lineas.temporada` | `0001` | Las 87 líneas están en «Todo el año»: nadie la marcó. No sirve como fuente y no se usa |
| Ficha 16b (en pausa) | `docs/modulos/16b-temporada-en-cobertura.md` | El 2026-12-11 Javier dijo que la temporada «no se deduce de la venta». La respuesta de hoy es coherente con eso: la marca manda. La 16b sigue en pausa |

**Por qué la 0.37 «pide recompra en marzo».** En marzo, para una línea de verano, `venta3` promedia abril, mayo y junio: abril todavía vende y mayo y junio casi nada. Con poco stock, el IMI base sale bajo 3 y la regla pide hasta `6 × venta3`. Eso son seis meses de una venta que, después de abril, ya no existe: el sobrante queda inmovilizado. En el fixture F-T1 (§5.4), la 0.37 sugiere 1,800 u en enero y deja 1,200 u sin vender al cerrar agosto.

## 1. Objetivo

Que Necesidades de compra trate distinto a las **líneas de temporada**:

- su temporada sale de la **marca de su agrupación de estacionalidad**, la misma que usa la proyección;
- **en temporada**, su sugerida nunca cubre venta posterior al fin (abril el verano, septiembre el invierno): pide solo lo que falta hasta el fin y el stock llega a cero cerca del fin;
- **fuera de temporada** se sigue atendiendo su venta baja: la sugerida lleva el stock a un IMI propio (5 por defecto, parametrizable) medido con esa venta baja, con el mismo diente de sierra.

Las líneas de todo el año siguen exactamente igual que en la 0.37. Además, la pantalla explica la regla del diente de sierra (bajar de 6 a 3 sin pedir y entonces reponer a 6), que ya funciona así, y una prueba la fija.

## 2. Modelo de datos

### 2.1 Qué se lee (sin tablas nuevas y sin lecturas nuevas)

Todo sale del `FlujoCalculado` que Necesidades ya tiene en la mano (caché por huella), así que **no hay consultas nuevas por petición**:

1. **Marca de cada fila del Flujo.** `f.cerrada.filas[].temporada` (`FilaCerradaApi`), unida a cada fila del Flujo por `claveDeFila` (`gml_id | equivalencia_id | agrupacion_marca_id`). Todos los registros de una misma fila del Flujo (base y tiendas, todos los años) pertenecen a la misma unidad GML o GMLE, y M7 les asigna la misma agrupación dominante: tienen una sola marca. `null` (unidad sin curva vigente) o `todo_el_ano` cuentan como **todo el año**. Una `fila_sin_proyeccion` (no está en la cerrada) es todo el año.
2. **Peso de cada fila del Flujo.** `Σ f.resultado.filas[].proyeccion.meses[j].demanda` sobre el horizonte `k′+1 … H`. Es la demanda por defecto del Flujo («Decidido, o si no hay, propuesto»), **también cuando se pide «Solo decididas»**, porque no depende de `base` (I5: no pasa por `insumosDe`).
3. **Temporadas globales.** `f.parametros.temporadas` (I4), que el Flujo ya normalizó con `temporadasDeVersion` (si no hay fila, `TEMPORADAS_DEFECTO`). Se usan solo para fijar el **mes de inicio** de cada temporada, cuando una línea vuelve a la regla de temporada (R32). Solo se leen: no cambia ninguna huella ni ningún reparto de M12.

**De dónde sale la marca, con precisión.** `FilaCerradaApi.temporada` es la temporada **de hoy** de la agrupación dominante que M7 guardó al calcular la fila (`agrupacionDeFila` lee el catálogo vigente). Si el planner cambia la marca de una agrupación en M3, Necesidades la ve cuando el Flujo vuelve a leer la cerrada, es decir, cuando cambia su huella. `agrupaciones_estacionalidad` no está en `flujo_huella_base()`, pero cambiar la marca deja la proyección con el aviso `temporada_cambiada` (06e) y su recálculo sí mueve la huella. Ver el riesgo 2 y la pregunta 4 de §14.

### 2.2 Por qué el fin de temporada es un parámetro propio de Necesidades y no el global

Javier fija el verano en abril y el invierno en septiembre. Las temporadas globales dicen que el verano va hasta marzo. **No se toca el global**, por tres razones:

1. **Son dos conceptos distintos.**
   - La temporada global es **cuándo se vende** una temporada. La usan los repartos de M12 y, aquí, el mes de inicio.
   - El fin de Necesidades es **hasta cuándo debe durar el stock** comprado en temporada: el mes en que debe quedar agotado.

   El de invierno coincide (septiembre). El de verano cae un mes después (abril), y es lo que Javier pide: lo que se vende en abril es la cola del verano.
2. **Cambiar el global rompe M12 y las cachés.** `PUT /api/flujo/parametros` con otras temporadas deja obsoletos todos los repartos aprobados de M12 (`huella_config`). Además, `flujo_huella_base()` incluye `max(updated_at)` de `flujo_parametros`, así que el cambio tira las cachés de Flujo, Huecos, Compras, Inicio y Precios objetivo (08l §2.3, punto 1).
3. **Historial.** `necesidades_parametros` ya es versionada (decisión 513). El fin de temporada y el IMI fuera de temporada quedan con autor, fecha y nota, como los demás predeterminados.

### 2.3 Migración `0063` (marcador `08L2`): tres columnas en `necesidades_parametros`

| Columna nueva | Tipo | Nulo | Por defecto | Check (con nombre propio) | Para qué |
|---|---|---|---|---|---|
| `fin_verano` | `smallint` | no | `4` | `necesidades_parametros_fin_verano_check`: `between 1 and 12` | Mes en que el verano se agota (abril) |
| `fin_invierno` | `smallint` | no | `9` | `necesidades_parametros_fin_invierno_check`: `between 1 and 12` | Mes en que el invierno se agota (septiembre) |
| `objetivo_fuera` | `numeric(3,1)` | no | `5.0` | `necesidades_parametros_objetivo_fuera_check`: `between 1 and 12` | IMI objetivo fuera de temporada, medido con la venta baja (R36) |

- **Idempotente sin `do $$`** (como la 0061, que declara «sin bloques `do $$` ni SQL dinámico»). Cada columna va en un solo subcomando con su `check` en línea:
  `alter table public.necesidades_parametros add column if not exists fin_verano smallint not null default 4 constraint necesidades_parametros_fin_verano_check check (fin_verano between 1 and 12);`
  Si la columna ya existe, Postgres salta el subcomando entero, `check` incluido, así que la migración se corre dos veces sin error.
- **Sin `check` entre `objetivo_fuera` y `reposicion`.** El punto de reposición fuera de temporada es `min(reposicion, objetivo_fuera)` (R36): cualquier combinación tiene un comportamiento definido. Además, un `check` cruzado podría fallar al aplicar la migración sobre una versión guardada con reposición 6.
- **Las filas existentes** (la semilla y las guardadas) quedan con 4, 9 y 5.0. Es lo que Javier pidió, así que no hace falta una versión nueva.
- **Inmutabilidad intacta.**
  - Agregar una columna con un default constante es un cambio de catálogo: no reescribe filas ni dispara el trigger por fila.
  - El trigger `tg_necesidades_parametros_inmutable` compara `to_jsonb(new) - 'perfil_id'` con `to_jsonb(old) - 'perfil_id'`, así que cubre las columnas nuevas sin tocarlo.
  - El humo comprueba que un `update` de `fin_verano` falla.
- **`create or replace function guardar_parametros_necesidades`**, con la misma firma (`integer, jsonb, jsonb`):
  - lee `fin_verano`, `fin_invierno` y `objetivo_fuera` de `p_parametros`. **Si falta una clave, toma el valor de la vigente** (`coalesce`), para que un navegador con el bundle viejo durante el despliegue guarde sin borrar lo nuevo;
  - redondea `objetivo_fuera` a un decimal, como `objetivo` y `reposicion`;
  - compara los **nueve** valores (los seis de la 0061 más los tres nuevos) para devolver `sin_cambios`, e inserta los nueve.

  El `comment on function` y el `comment on column` de las tres columnas se actualizan. Los privilegios no cambian: `execute` solo para `service_role`, y se repiten el `revoke` y el `grant` por si acaso.
- **Sin cambios** en RLS, grants de la tabla, `flujo_huella_base()` ni la época de maestros. La tabla sigue fuera de toda huella.
- **Archivos:** `supabase/migrations/0063_necesidades_temporada.sql` (marcador `08L2`), `scripts/humo-0063.sql` y el `insert` final en `migraciones_aplicadas`. Se aplica con el MCP de Supabase **solo a `vector-two`**, nunca a `lukers-compras`. Después se regeneran los tipos en `src/lib/supabase/database.types.ts`.
- **Inocua:** no hay backfill ni datos nuevos, y no se toca ninguna otra tabla.

### 2.4 Diagrama

```
  FlujoCalculado (caché por huella)
    ├─ resultado.filas[]  (clave, gml_id, agrupacion_marca_id, proyeccion.meses[].demanda)
    ├─ cerrada.filas[]    (FilaCerradaApi: clave de fila + temporada de su agrupación dominante)
    └─ parametros.temporadas (inicio de verano / invierno)
        |
  temporadasPorGmlam (puro, WeakMap por FlujoCalculado)          armarInsumos (base pedida, sin cambios)
    marca por fila del Flujo, peso = demanda por defecto del horizonte      |
    → mayoría de venta por GMLam (R30)                                      |
        |                                                                   |
        +---------------- GET /api/necesidades: filas[].temporada (+ mezcla), temporadas
                                   |
      navegador: temporada efectiva = corrección de sesión › marca; «Agotar»; horizonte corto (R31)
                                   |
      calcularNecesidad (R1–R13 + R32–R38) → tabla · KPIs · panel · Excel (con fórmulas de temporada)

  necesidades_parametros (+ fin_verano, fin_invierno, objetivo_fuera)  ◄── PUT /api/necesidades/parametros
```

## 3. Contratos de API

Las reglas de la casa siguen como en la 08l §3: guard al principio, `supabaseAdmin()` solo en el servicio, zod v4, `{ data }` con `ok`, `{ error, codigo }`, `force-dynamic` y `no-store`. **No hay rutas nuevas** y los guards no cambian.

### 3.1 `GET /api/necesidades` (guard `requireUser`)

```ts
// NecesidadesApi, además de lo de la 08l:
{
  /** Temporadas globales del Flujo (`f.parametros.temporadas`): el mes de inicio de cada temporada (R32). */
  temporadas: TemporadasConfig,   // { verano: { desde_mes, hasta_mes }, invierno: { … } }
}

// FilaEntradaApi, además de lo de la 08l:
{
  /** R30: temporada de la GMLam por la marca de sus agrupaciones de estacionalidad. Ausente = todo el año. */
  temporada?: "verano" | "invierno",
  /**
   * Solo si sus filas del Flujo con venta tienen marcas distintas: el porcentaje entero (0–100) de su venta proyectada del horizonte
   * que corresponde a cada marca. Suma 100 (el redondeo lo absorbe la mayor). Explica la mayoría de R30 en pantalla.
   */
  temporada_mezcla?: { verano: number; invierno: number; todo: number },
}
```

- **`predeterminados`** (`PredeterminadosApi`) suma `fin_verano`, `fin_invierno` y `objetivo_fuera`.
- **Cálculo en el servidor.** `temporadasPorGmlam(f.resultado.filas, f.cerrada.filas)` (`src/lib/necesidades/temporada.ts`, puro) se calcula una vez por `FlujoCalculado`, en un `WeakMap` como `insumosPorFlujo`, y no depende de `base`. Las dos bases dan la misma temporada. Costo lineal en filas.
- **Sin vía de error nueva:** no hay lectura extra. Si una fila no tiene marca, es todo el año.
- **Tamaño:** solo las GMLam de temporada llevan el campo (unos 30 bytes cada una) y la mezcla aparece en pocas. El tope de 0.8 MB de la 08l no se mueve.
- **Errores:** los mismos de la 08l §3.1.
- **Comprador:** recibe los dos campos (la marca es un maestro que ya ve, y la mezcla son proporciones de venta proyectada que el Flujo ya muestra, decisión 99).

### 3.2 Parámetros de cálculo (navegador, en la URL)

Se suman a `parametrosCalculoSchema` y a `camposCalculoSchema` (`src/lib/necesidades/esquemas.ts`), con sus límites en `LIMITES_NECESIDADES` (`objetivoFueraMin: 1`, `objetivoFueraMax: 12`) y sus textos en `MENSAJES_NECESIDADES`.

| Parámetro | Esquema | Si falta o es inválido |
|---|---|---|
| `agotar` | solo `"0"` apaga (como `sin_oc`) | encendido |
| `fin_ver` | `z.coerce.number().int().min(1).max(12).optional()` | predeterminado, con el aviso de la 08l si era inválido |
| `fin_inv` | ídem | ídem |
| `obj_fuera` | `z.coerce.number().min(1).max(12)`, con un decimal como máximo (`tieneUnDecimal`), `.optional()` | ídem |
| `temp` | lista separada por comas de `verano`, `invierno` y `todo`. Es un **filtro de vista** y no cambia el cálculo | sin filtro |

- **No hay refines cruzados nuevos.** Cualquier combinación de fines tiene un comportamiento definido (R32), y `obj_fuera` menor que la reposición también (R36). El refine de la 08l «objetivo ≥ reposición» sigue igual y no alcanza a `obj_fuera`.
- **Mensajes de campo inválido:** «El verano se agota en», «El invierno se agota en» e «IMI objetivo fuera de temporada» (con «debe estar entre 1 y 12» y «Usa como máximo un decimal»).
- Los cinco parámetros van a `PARAMETROS_QUE_NUNCA_VIAJAN` (o se excluyen en `aNecesidades`): nunca llegan al servidor (decisión 514).

### 3.3 `GET /api/necesidades/parametros` (guard `requireUser`)

`vigente` e `historial` suman los tres campos. La lista de campos permitidos por rol no cambia: son valores, no autores.

### 3.4 `PUT /api/necesidades/parametros` (guard `requirePlanner`)

`guardarParametrosNecesidadesSchema` suma tres campos **opcionales**:

```ts
fin_verano: z.number().int().min(1).max(12).optional(),
fin_invierno: z.number().int().min(1).max(12).optional(),
objetivo_fuera: z.number().min(1).max(12).refine(tieneUnDecimal).optional(),
```

- **Si faltan, se conservan los de la vigente** (la función hace el `coalesce`, §2.3). Así, un cuerpo de la 0.37 sigue siendo válido.
- Sigue siendo `strictObject`: `agotar`, `temp` o la corrección de temporada en el cuerpo dan 400 `parametros_invalidos`.
- Un valor fuera de rango da 400 `parametros_invalidos` con el mensaje del campo. Las demás respuestas y errores son los de la 08l §3.4 (409 `parametros_cambiaron`, `sin_cambios`).

## 4. Pantallas

Los permisos de la 08l §4.1 no cambian: los cuatro roles ven todo lo nuevo y solo admin, planner y gerente guardan predeterminados.

### 4.1 Barra de parámetros: bloque «Líneas de temporada»

Un `<details>` nuevo, cerrado por defecto, después de «Base de venta». Su `summary` resume el estado: «Líneas de temporada: se agotan (verano en abr, invierno en sep); fuera de temporada, IMI 5.0», o «Líneas de temporada: sin agotar» si el interruptor está apagado.

| Control | Componente | Valores | URL |
|---|---|---|---|
| Agotar las líneas de temporada | `Switch` | encendido siempre al abrir (no se guarda, como el interruptor de compras sin OC) | `agotar=0` solo apagado |
| El verano se agota en | `select` de mes (ene … dic) | predeterminado abr | `fin_ver` |
| El invierno se agota en | `select` de mes | predeterminado sep | `fin_inv` |
| IMI objetivo fuera de temporada | campo numérico (paso 0.1, de 1.0 a 12.0) | predeterminado 5.0 | `obj_fuera` |

- **Texto fijo debajo, en gris:** «La temporada de cada línea es la marca de su agrupación de estacionalidad (Maestros). En temporada se pide solo lo que falta hasta el fin. Fuera de temporada se repone al bajar de {min(reposición, objetivo fuera)} hasta {objetivo fuera} meses de su venta baja. Vuelven a la regla de temporada desde su inicio: verano en {oct}, invierno en {abr} (Parámetros del Flujo).» Los meses salen de `temporadas`.
- **Recálculo instantáneo,** igual que los demás parámetros: todo corre en el navegador. El campo numérico espera 300 ms (debounce).
- **«Guardar como predeterminados»** guarda también los dos fines y el IMI fuera de temporada, y el modal los muestra. «Volver a los predeterminados» también los repone.
- Con el interruptor apagado, los tres controles quedan deshabilitados, con el texto «Las líneas de temporada se calculan como las de todo el año».

### 4.2 Explicación del diente de sierra (punto 4 de Javier)

- **`AYUDA_REPOSICION`** cambia a: «Si el IMI del mes queda por debajo de este valor (estrictamente menor), se sugiere una llegada en ese mes para volver al objetivo. Entre una llegada y la siguiente no se pide nada: el IMI baja desde el objetivo hasta este punto y recién ahí se vuelve a comprar. Puede ser igual al objetivo: entonces se repone cada vez que baja.»
- **Línea gris debajo de la barra,** calculada con los parámetros vigentes (`textoCiclo(objetivo, reposicion)` en `vista.ts`):
  - con 6.0 y 3.0: «Con venta pareja, una línea pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6»;
  - con objetivo igual a la reposición: «Con venta pareja, una línea pide todos los meses»;
  - con un objetivo decimal, por ejemplo 6.5 y 3.0: «… cada 4 meses: 6.5 → 5.5 → 4.5 → 3.5 → se pide → 6.5».

  El período es `p = ⌊objetivo − reposición + EPS⌋ + 1` (R40). La cadena muestra `objetivo − k` para `k = 0 … p − 1`, con un decimal si el objetivo no es entero.
- **En las líneas de temporada,** la misma ayuda agrega: «Las líneas de temporada siguen la misma regla: en temporada, en el último tramo solo se pide lo que falta hasta el fin; fuera de temporada, con el IMI objetivo fuera de temporada y su venta baja».

### 4.3 KPIs

Las cinco tarjetas de la 08l siguen igual. Cambian dos detalles:

- **Total sugerido** suma una línea debajo, solo si el interruptor está encendido y hay líneas de temporada visibles. `N` es el total calculado con el interruptor apagado menos el total actual, sobre las mismas filas filtradas (R44):
  - si `N > 0`: «Sin agotar las líneas de temporada serían N u más»;
  - si `N < 0`: «Sin agotar las líneas de temporada serían |N| u menos»;
  - si `N = 0`, no se muestra.
- **En quiebre sin solución** usa el quiebre de R37: los meses de temporada en que el stock alcanza hasta el fin no cuentan.

### 4.4 Tabla principal

- **Columna nueva «Temporada»,** después de «Decisión {año}», con un `Badge` de texto:
  - «Verano» (tono informativo) e «Invierno» (tono informativo, con otra trama);
  - «Todo el año», en gris;
  - junto al chip, en texto chico: «mixta» si trae `temporada_mezcla`, y «cambiada» si tiene corrección de sesión (§4.6).

  El texto `sr-only` dice el motivo. Por ejemplo: «Verano por la marca de su agrupación de estacionalidad; se agota en abr» o «Verano: el 80 % de su venta proyectada es de agrupaciones de verano y el 20 %, de todo el año; se agota en abr». Sin mayoría: «Todo el año: ninguna marca llega a la mitad de su venta (verano 45 %, invierno 40 %, todo el año 15 %)».
- **Celdas de mes en las líneas de temporada.** Mandan sobre la banda de la 08l §4.5.1 (R38):

| Estado | Cuándo | Cómo se ve | `sr-only` |
|---|---|---|---|
| Fuera de temporada | el mes no es de su temporada | el IMI (medido con la venta baja, R36) con la banda de la 08l calculada con el objetivo y la reposición de fuera de temporada, y debajo el texto gris «fuera de temp.» | «Fuera de temporada: IMI 3.0 sobre su venta baja (objetivo 5.0)» |
| Cubre hasta el fin | en temporada, sin sugerida, con el IMI de cierre bajo la reposición, pero el stock y las llegadas alcanzan hasta el fin | sin color de alerta, glifo `◆` y el texto «cubre hasta abr» | «IMI 1.4, pero el stock alcanza hasta abr: no se pide» |
| Sugerida recortada | en temporada, la sugerida quedó en lo que falta hasta el fin (R35) | la sugerida en negrita con «hasta abr» debajo | «Llegan 450 u, lo que falta hasta abr (para volver a 6.0 harían falta 1,800 u)» |
| Las demás | — | como en la 08l | como en la 08l |

- **Leyenda de bandas:** suma «fuera de temp.» (con la nota «IMI sobre la venta baja, con el objetivo fuera de temporada») y «◆ cubre hasta el fin», solo si hay alguna línea de temporada visible.
- **Filtro «Temporada»:** `ChipsMultiples` con Verano, Invierno y Todo el año, dentro del `<details>` «Filtros». URL `temp`. Respeta la corrección de sesión.
- **«Agrupar por»** suma la opción **Temporada** (`NIVELES_AGRUPACION`), con el orden Verano, Invierno, Todo el año.
- Las columnas «Llegadas registradas», «Venta», «Total sugerido» y «N.º de llegadas» no cambian de definición.

### 4.5 Celular (375 px)

- La tarjeta de cada GMLam suma el chip de temporada y, si es de temporada, «se agota en abr».
- Los meses con sugerida recortada llevan «(hasta abr)» y los de fuera de temporada, «(fuera de temp.)».
- El bloque «Líneas de temporada» de la barra va dentro del `<details>` de parámetros.

### 4.6 Panel del flujo de una GMLam

- **Encabezado:** una línea nueva:
  - «Temporada: Verano (marca de su agrupación de estacionalidad). Se agota en abr; fuera de temporada (may a sep) se repone hasta IMI 5.0 de su venta baja; vuelve a la regla de temporada en oct.»
  - Con mezcla: «Temporada: Verano por mayoría: el 80 % de su venta proyectada es de agrupaciones de verano y el 20 %, de todo el año.»
  - Para una de todo el año: «Temporada: Todo el año (marca de su agrupación)», o «Todo el año: ninguna marca llega a la mitad de su venta (…)».
  - Siempre: «La marca se cambia en Maestros › Agrupaciones de estacionalidad y se ve aquí cuando la proyección se recalcula.»
- **Corrección de sesión** (decisión 555): un `select` «Tratar como» con «Según la marca» (la de arriba), Verano, Invierno y Todo el año.
  - Se guarda en `sessionStorage` (`necesidades:temporadas:<perfil_id>`, por `clave` de GMLam), igual que los ajustes (decisión 524). Nunca viaja al servidor.
  - Aplica solo a esta GMLam.
  - «Quitar ajustes» borra también la corrección de temporada de esa GMLam.
  - La fila de la tabla muestra «cambiada» junto al chip.
- **Tabla del flujo:**
  - las columnas fuera de temporada llevan una cabecera gris «fuera de temporada», como «antes de la ventana»;
  - fila nueva **«Falta hasta el fin»**, solo en líneas de temporada y solo en los meses de temporada: el tope de R33;
  - fila nueva **«Venta baja prom. 3 m»**, solo en líneas de temporada y solo en los meses fuera de temporada: la `venta3_baja` de R36;
  - la fila «Stock final» del mes de fin lleva la marca «fin de temporada».
- **Nota de cálculo** (una línea por mes con algo que decir, IMI base con dos decimales; la frase de quiebre de la 08l sigue igual):
  - recorte: «Ene: IMI 2.00 < 3.0 → para volver a 6.0 harían falta 1,800 u, pero la línea es de verano y se agota en abr: se sugieren 450 u, lo que falta hasta el fin.»
  - cubre: «Feb: IMI 2.78 < 3.0, pero el stock y las llegadas alcanzan hasta abr: no se pide.»
  - fuera, con compra: «May: fuera de temporada. IMI −2.00 sobre su venta baja (30 u por mes) < 3.0 → se repone hasta 5.0: 210 u.»
  - fuera, sin venta baja por delante: «Sep: fuera de temporada y los meses siguientes ya son de temporada: no se pide por IMI.»
  - fin fuera de lo que se ve: si el fin cae después de la última columna del panel, «(el fin, abr-28, queda fuera de las columnas del panel; la cuenta usa la venta extendida)».
  - punto ciego cerrado (R34 y R36): «Abr: no queda venta después del fin, pero la venta de abr no estaba cubierta: se sugieren 200 u.»
- **Pie del panel:** suma la línea de §4.2 sobre el diente de sierra.

### 4.7 Excel

Las cuatro hojas de la 08l, con estos cambios. Las fórmulas siguen sin dividir dentro de `AND` u `OR` y cada celda lleva su valor en caché (decisión 523).

**Resumen.** Nombres definidos nuevos (se suman a `NOMBRES_DEFINIDOS`):

| Nombre | Celda | Editable | Contenido |
|---|---|---|---|
| `AgotarOn` | 1 o 0 | sí (amarilla) | el interruptor |
| `FinVerano`, `FinInvierno` | mes 1 a 12 | sí (amarillas) | los fines |
| `ObjetivoFuera` | IMI | sí (amarilla) | el IMI objetivo fuera de temporada |
| `InicioVerano`, `InicioInvierno` | mes 1 a 12 | no | `temporadas.*.desde_mes`, con la nota «se cambian en Parámetros del Flujo» |

- La tabla suma la columna **«Temporada» como última columna** (I2), para no mover las letras de las columnas que leen las fórmulas `SUMIFS` de «Por agrupación». Es una fórmula a la celda de temporada del bloque en Flujo: `IF(T=1,"Verano",IF(T=2,"Invierno","Todo el año"))`. Son textos constantes del sistema, no datos.
- La nota de la hoja suma: «La temporada de cada línea es la marca de su agrupación de estacionalidad. En temporada se agota en FinVerano o FinInvierno; fuera de temporada se repone hasta ObjetivoFuera meses de su venta baja. Para tratar una línea de otra forma, cambia su código en la hoja Flujo (0 todo el año, 1 verano, 2 invierno).»

**Flujo.**

- **Cabecera:** una fila oculta más, **«Mes»** (el número de mes calendario de cada columna, como valor), debajo de la del índice `i`.
- **Venta extendida a 12 columnas** después de H (antes, 3), para que la cuenta llegue al fin aunque caiga hasta 11 meses después. Los rótulos de las 12 columnas y la fila «Mes» salen en el navegador de `sumarMes(extra[0], k)` (`src/lib/flujo/filas.ts`), porque la API manda solo los 3 de `extra`. Sus valores salen de `extenderDemanda(f.venta, true).slice(n)`.

Cada bloque suma **ocho filas** (Temporada, En temporada, Meses al fin, Neto acumulado, Mín. neto al fin, Falta hasta el fin, Venta baja prom. 3 m y Estado). Las marcadas «oculta» van con `hidden`:

| Fila | Columnas | Fórmula (columna `j`; `P` = columna anterior, `S1`, `S2`, `S3` = las tres siguientes) |
|---|---|---|
| Stock inicial … Venta | como en la 08l | Venta suma las 12 columnas extendidas, como valores |
| Base, Venta prom. 3 m (`VP3`) | como en la 08l | sin cambios |
| **Temporada** (celdas sueltas) | C, D, E y F de la fila | `C` = código `T` (amarilla: 0 todo el año, 1 verano, 2 invierno, con el valor de la pantalla, corrección de sesión incluida); `D` = `Est` = `IF(AND(AgotarOn=1,OR(C=1,C=2)),1,0)`; `E` = `FinT` = `IF(C=2,FinInvierno,FinVerano)`; `F` = `IniT` = `IF(C=2,InicioInvierno,InicioVerano)` |
| **En temporada** (oculta) | 0 … n+2 | `IF($D=0,1,IF(MOD(Mes−$F,12)<=MOD($E−$F,12),1,0))` |
| **Meses al fin** (oculta) | 0 … n+11 | `MOD($E−Mes,12)` |
| **Neto acumulado** (oculta) | 0 … n+11 | en `j = 0`: `ConOC+SinOC*SinOcOn+IC+Ajuste−Venta`; en `0 < j < n`: `P + ConOC+SinOC*SinOcOn+IC+Ajuste−Venta`; en las extendidas: `P − Venta` |
| **Mín. neto al fin** (oculta) | 0 … n+11, **de derecha a izquierda** | en la última extendida: `=Neto`; en las demás: `IF(MesesAlFin=0,Neto,MIN(Neto,S1))` |
| **Falta hasta el fin** | 0 … n−1 | `IF(AND($D=1,EnTemp=1),MAX(0,Neto−MinNeto−Base),0)` (cero fuera de temporada, como en el panel) |
| **Venta baja prom. 3 m** (`VB3`, oculta) | 0 … n−1 | `(VentaS1*(1−EnTempS1)+VentaS2*(1−EnTempS2)+VentaS3*(1−EnTempS3))/3`: siempre ÷ 3, como `VP3`; vale 0 en todo el año |
| Sugerida | 0 … n−1 | ver abajo |
| Stock final | como en la 08l | sin cambios |
| IMI | 0 … n−1 | `IF(EnTemp=1, <la de la 08l con VP3>, IF(VB3>0,StockFin/VB3,IF(StockFin>0,"sin venta","—")))` |
| **Estado** | 0 … n−1 | `IF($D=0,"",IF(EnTemp=0,"fuera de temporada",IF(AND(Sugerida=0,Base>=0,ROUND(Falta+1E-9,0)=0,OR(AND(VP3>0,StockFin<(Reposicion-1E-9)*VP3),AND(VP3<=0,StockFin<=0))),"cubre hasta el fin","")))` |
| Quiebre | 0 … n−1 | ver abajo |

**Sugerida.** Para una línea de todo el año (`$D = 0`, `EnTemp = 1`) da exactamente lo mismo que la fórmula de la 08l (R39: equivalencia de resultados, no de texto):

```
=IF(AND(i>=iPrimer, i>=iDesde, i<=iHasta),
    IF(EnTemp=1,
       IF(OR(AND(VP3>0, Base<(Reposicion-1E-9)*VP3), AND($D=1, VP3<=0, Base<0)),
          IF($D=1,
             MIN(MAX(0, ROUND(Objetivo*VP3-Base+1E-9, 0)), ROUND(Falta+1E-9, 0)),
             MAX(0, ROUND(Objetivo*VP3-Base+1E-9, 0))),
          0),
       IF(OR(AND(VB3>0, Base<(MIN(Reposicion,ObjetivoFuera)-1E-9)*VB3), AND(VB3<=0, Base<0)),
          MAX(0, ROUND(ObjetivoFuera*VB3-Base+1E-9, 0)),
          0)),
    0)
```

**Quiebre.** También coincide con el de la 08l cuando `$D = 0`:

```
=IF(AND(i>=iDesde, i<iPrimer,
        IF(EnTemp=1,
           AND(OR(AND(VP3>0, Base<(Reposicion-1E-9)*VP3), AND($D=1, VP3<=0, Base<0)),
               OR($D=0, ROUND(Falta+1E-9,0)>0)),
           OR(AND(VB3>0, Base<(MIN(Reposicion,ObjetivoFuera)-1E-9)*VB3), AND(VB3<=0, Base<0)))),
    "Quiebre", "")
```

- **Por qué de derecha a izquierda y sin `INDEX(…):INDEX(…)`.** El mínimo hasta el fin cubre un rango que cambia por columna. La recursión «si este mes es el fin, me quedo con el mío; si no, con el menor entre el mío y el del mes siguiente» da el mismo resultado con referencias fijas. Así se evitan `OFFSET` (volátil) y los rangos dinámicos, y el evaluador de las pruebas solo necesita `MIN`, `MOD` e `IF` encadenados.
- **Sin divisiones nuevas en condiciones:** ninguna condición divide; la única división nueva es la del IMI fuera de temporada, dentro de la rama `VB3>0`. `MOD` con divisor 12 nunca da error.
- **Evaluador de las pruebas** (`tests/necesidades.excel.evaluador.ts`): suma `MIN` y `MOD`, con el `MOD` de Excel (el resultado toma el signo del divisor: `MOD(-3,12) = 9`). JavaScript da `-3 % 12 = -3`, así que `calculo.ts` usa `((x % 12) + 12) % 12`. Ya soporta `OR`.
- **Pruebas X que se actualizan** (I2): X-3 suma a su lista de textos `"fuera de temporada"`, `"cubre hasta el fin"`, `"Verano"`, `"Invierno"` y `"Todo el año"`, y a `NOMBRES_DEFINIDOS` los seis nombres nuevos; X-4 cambia la expresión regular de la Sugerida, que ahora empieza por `IF(AND(`. Las letras de Resumen que fijan las líneas 306 y 310 de `tests/necesidades.excel.test.ts` (`I15`, `$M$15`, `$H$15`) no se mueven, porque «Temporada» va al final.
- **Tamaño:** ver el riesgo 4 en §10.

**Por agrupación y Llegadas:** sin cambios.

## 5. Reglas de negocio

Notación de la 08l §5.1: `j = 0 … n−1` son las columnas de `k′+1` en adelante, `v(t)` la venta (la extendida para `t ≥ n`), `EPS = 1e-9` e `iPrimerEf = max(iPrimer, iDesde)`. Las nuevas pruebas de cálculo siguen en `tests/necesidades.calculo.test.ts` (C-11 en adelante, I-7 en adelante).

### 5.1 Cambios de firma (puros, sin E/S)

```ts
// src/lib/necesidades/calculo.ts
EntradaNecesidad = {
  ...lo de la 08l,
  venta_extra: readonly number[];                       // 3 a 12 meses después de H (antes, tupla de 3); la vista pasa 12
  temporada?: { inicio: number; fin: number } | null;   // meses 1–12; ausente o null = todo el año («Agotar» apagado, horizonte corto)
};
ParametrosNecesidad = {
  ...lo de la 08l,
  mes0?: number;                // mes calendario (1–12) de la columna 0; obligatorio con temporada
  objetivo_fuera?: number;      // IMI objetivo fuera de temporada (R36); obligatorio con temporada
};
ResultadoNecesidad = {
  ...lo de la 08l,              // venta3 sigue siendo la de R1 en todos los meses (R39)
  en_temporada: boolean[];      // todo true sin temporada
  venta3_baja: (number | null)[];  // R36; null en temporada o sin temporada
  tope: (number | null)[];      // R33; null sin temporada o fuera de temporada
  recortada: number[];          // índices con 0 < tope(j) < cantidad de R5 (I3)
  cubre_fin: boolean[];         // R38
  fin: (number | null)[];       // índice F(j) del mes de fin, solo en temporada; null en lo demás
};
// imi_base e imi de los meses fuera de temporada se miden con venta3_baja (R36); en lo demás, como en la 08l.

// src/lib/necesidades/temporada.ts (NUEVO, puro)
temporadasPorGmlam(
  filas: readonly { clave: string; gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string;
                    proyeccion: { meses: readonly { demanda: number }[] } }[],
  registros: readonly { gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string; temporada: string | null }[],
): Map<string /* `${gml_id}|${agrupacion_marca_id}` */, { temporada: "verano" | "invierno" | "todo";
  motivo: "marca" | "mayoria" | "sin_mayoria"; mezcla: { verano: number; invierno: number; todo: number } | null }>
rangoNecesidades(t: "verano" | "invierno", temporadas: TemporadasConfig, fines: { fin_verano; fin_invierno }): { inicio: number; fin: number }
mod12(x: number): number                                   // ((x % 12) + 12) % 12
textoCiclo(objetivo: number, reposicion: number): string   // §4.2 (puede vivir en vista.ts)
```

- **`entradaDeFila`** (`vista.ts`) pasa `venta_extra = extenderDemanda(f.venta, true).slice(n)` (12 valores). Sus 3 primeros son exactamente `f.venta_extra`, la misma función que usó el servidor (prueba V-9).
- **`entradaDeFila`** también arma `temporada` con la temporada efectiva de R31.

### 5.2 Reglas nuevas (R30 a R44)

**R30 · Temporada de la GMLam por la marca, en el servidor.** Para cada GMLam (todas las filas del Flujo con el mismo `gml_id` y la misma agrupación de marca, cualquiera sea la equivalencia, como en R14):

1. **Marca de cada fila del Flujo** `r`: la `temporada` de los registros de `f.cerrada.filas` con la misma `claveDeFila`. `verano` o `invierno` tal cual; `todo_el_ano`, `null` o sin registro (fila sin proyección), **todo**.
2. **Peso de cada fila:** `P(r) = Σ_{j<n} max(0, demanda_r(j))` con la demanda por defecto del Flujo (`f.resultado.filas[].proyeccion.meses[].demanda`). Sumar por marca: `P_verano`, `P_invierno`, `P_todo`, y `P = P_verano + P_invierno + P_todo`.
3. **Si `P > 0`:** la temporada es la marca con **más de la mitad** del peso (`P_t > P / 2`, sin dividir: `2 × P_t > P`).
   - Si es la única marca con peso: motivo `marca` y `mezcla = null`.
   - Si hay otras con peso: motivo `mayoria` y `mezcla` con los porcentajes enteros.
   - Si ninguna pasa de la mitad: **todo**, motivo `sin_mayoria`, con `mezcla`.
4. **Si `P = 0`:** la marca de las filas si todas coinciden (motivo `marca`); si no, **todo** (`sin_mayoria`, `mezcla = null`).

**Por qué la mayoría y no la más grande (pluralidad).** Una marca con un tercio de la venta no debería recortar la compra de los otros dos tercios. Si ninguna marca reúne más de la mitad, queda la regla de siempre (todo el año), que nunca corta compras. Es el mismo criterio de «dominante por peso» que usa M7 para la fila (`agrupacionDominante`), endurecido a mayoría porque aquí la marca decide cuánto se compra y no solo una etiqueta.

**Cuándo hay mezcla.** Solo en una GMLam con varias filas del Flujo, es decir, un GMLE con equivalencias en agrupaciones de distinta marca, o un nodo con una fila GML y filas GMLE (`con_fila_gml`). En un nodo GML, M7 ya eligió una sola agrupación dominante para toda la unidad. Cuántas GMLam tienen mezcla y cuánta venta suman se mide en la T0 (§6.1), antes de construir.

*D-1 a D-8 en `tests/necesidades.temporada.test.ts`: una fila verano, `marca`; dos filas verano 700 y todo 300, verano con `mayoria` y mezcla 70/0/30; verano 500 e invierno 500, todo con `sin_mayoria` (la mitad exacta no basta); verano 501 e invierno 499, verano; tres marcas 45/40/15, todo; todas en peso 0 con la misma marca, esa marca; peso 0 con marcas distintas, todo; registro con `temporada: null` y fila del Flujo sin registro, todo. N-7: el mismo resultado con «Solo decididas» que con la base por defecto, y las filas de tienda no cambian la marca de su fila.*

**R31 · Temporada efectiva, en el navegador.** Para cada GMLam, en este orden:

1. Si «Agotar» está apagado: **sin temporada** (`temporada: null`).
2. Si `horizonte_corto` (menos de 12 meses en `meses`): **sin temporada**, con el aviso «Con menos de 12 meses de horizonte, las líneas de temporada se calculan como de todo el año». Motivo: con menos de 12 meses, `extenderDemanda` repite `demanda[j % n]` y la venta de un mes extendido no es la de su mes calendario, así que el tope y la venta baja apuntarían a la venta de otro mes.
3. Si tiene corrección de sesión (R41): esa.
4. Si no: la de R30 (`temporada` ausente = todo el año).

Verano o invierno se traducen con `rangoNecesidades` a `{ inicio, fin }`; todo el año, a `null`. *V-12.*

**R32 · Meses de temporada y fin.** Para una fila con `temporada = { inicio, fin }`, sea `mes(t) = mod12(mes0 − 1 + t) + 1` (también para `t ≥ n`). Entonces:

- `en_temporada(t) ⇔ mod12(mes(t) − inicio) ≤ mod12(fin − inicio)`;
- `d(t) = mod12(fin − mes(t))`, los meses que faltan para el fin (0 en el mes de fin);
- `F(j) = j + d(j)`, el índice del fin de su tramo, solo en meses de temporada. Siempre `F(j) ≤ j + 11 ≤ n + 10`, dentro de la venta extendida de 12 meses.

**Valores:**

- **`inicio`** es `temporadas.{verano|invierno}.desde_mes` (verano 10 e invierno 4 por defecto). **`fin`** es `fin_verano` o `fin_invierno` (4 y 9 por defecto).
- Con los valores por defecto, el verano está en temporada de **oct a abr** (fuera, de may a sep) y el invierno de **abr a sep** (fuera, de oct a mar).
- **El mes de fin está en temporada:** se vende en abril y el stock comprado en temporada debe quedar cerca de 0 **al cierre** de abril.
- Si `fin = inicio − 1`, todos los meses quedan en temporada (no hay meses fuera) y el tope sigue valiendo.

Sin temporada, `en_temporada` vale siempre `true` y no hay `F`. *C-12.*

**R33 · Lo que falta hasta el fin (el tope), en temporada.** Sean `e(t) = llegadas(t) + reposicion_ic(t) + ajuste(t)` para `t < n` y `e(t) = 0` para `n ≤ t < n + 12`. Entonces:

- `N(t) = Σ_{u ≤ t} (e(u) − v(u))`: el neto acumulado **sin sugeridas**, que no depende de la cadena de stock;
- `M(j) = min_{t ∈ [j, F(j)]} N(t)`, calculado de derecha a izquierda: `M(n+11) = N(n+11)`, y `M(t) = N(t)` si `d(t) = 0`; si no, `M(t) = min(N(t), M(t+1))`;
- `falta(j) = max(0, N(j) − M(j) − base(j))`;
- `tope(j) = ⌊falta(j) + 0.5 + EPS⌋`. Solo existe en meses de temporada; fuera de ella, o sin temporada, es `null`.

**Lectura:** `falta(j)` es lo mínimo que tiene que llegar en `j` para que el stock no quede negativo en ningún mes desde `j` hasta el fin, contando el stock, las llegadas registradas, la reposición intercompany y los ajustes de los meses siguientes, y suponiendo que no llega nada más sugerido.

- **No se usa «venta hasta el fin menos stock y llegadas»,** porque fallaría con una llegada tardía: daría 0 y dejaría un quiebre antes de que llegue (el fixture F-T2, «puente», lo fija).
- **La venta posterior a H** sale de la venta extendida (R2). *C-13 y C-14.*

**R34 · Disparo en temporada.** Hay sugerida en un mes `j` de temporada si se cumplen las dos condiciones:

- `iPrimerEf ≤ j ≤ iHasta`;
- `bajo(j) ∨ (venta3(j) ≤ 0 ∧ base(j) < 0)`, con `bajo(j)` = la condición de R4 sin dividir.

La segunda rama cierra, **solo para líneas de temporada**, el punto ciego de R11 en el mes de fin. Si después del fin no queda venta proyectada (`venta3 = 0`), la venta del propio mes de fin se cubre igual. Para las líneas de todo el año, R4 y R11 siguen tal cual. *C-15.*

**R35 · Cuánto, en temporada.** Con disparo: `sugerida(j) = min(cantidad de R5, tope(j))`. Si `tope(j) = 0` («ya alcanza»), la sugerida es 0. El mes va en `recortada` **si y solo si `0 < tope(j) < cantidad de R5`** (I3: con tope 0 no es un recorte, es «cubre»). Sin temporada, R5 sin cambios.

**Consecuencias:**

- la sugerida en temporada nunca es mayor que la de la regla del IMI;
- tras una sugerida recortada, el stock baja hasta cerca de 0 al llegar al fin, con un margen de ±0.5 u.

*C-12 a C-16, I-8.*

**R36 · Fuera de temporada: IMI objetivo propio sobre la venta baja (respuesta 5 de Javier).** En un mes `j` con `en_temporada(j) = false`:

- **Venta baja:** `vb(t) = v(t)` si `t` está fuera de temporada, y `0` si ya es de temporada. `venta3_baja(j) = (vb(j+1) + vb(j+2) + vb(j+3)) / 3`, **siempre ÷ 3** como R1. La venta de los meses que ya son de la temporada siguiente cuenta 0, porque esa temporada se compra con su propia regla desde su inicio.
- **Punto de reposición fuera de temporada:** `repf = min(reposicion, objetivo_fuera)`. Por defecto es el mismo punto de reposición de la barra (3); solo baja si el objetivo fuera de temporada es menor.
- **Disparo:** `iPrimerEf ≤ j ≤ iHasta` y `(venta3_baja(j) > 0 ∧ base(j) < (repf − EPS) × venta3_baja(j)) ∨ (venta3_baja(j) ≤ 0 ∧ base(j) < 0)`.
- **Cuánto:** `sugerida(j) = max(0, ⌊objetivo_fuera × venta3_baja(j) − base(j) + 0.5 + EPS⌋)`. **Sin tope:** el tope de R33 es de los meses de temporada.
- **IMI** del mes: `imi_base(j) = imiDe(base(j), venta3_baja(j))` e `imi(j) = imiDe(stock_fin(j), venta3_baja(j))`. La banda (R38) se calcula con `{ objetivo: objetivo_fuera, reposicion: repf }`.

**Lectura.** Es el mismo diente de sierra de R4 y R5, con 5 en vez de 6 y con la venta baja en vez de la venta a 3 meses. Como la venta baja se apaga al acercarse el inicio de la temporada siguiente, el tramo fuera de temporada llega a ese inicio con poco stock, sin comprar en septiembre la venta de octubre.

- **La siguiente temporada** vuelve a R33 a R35 desde su mes de inicio (oct el verano, abr el invierno). R3 deja que la llegada de ese mes cubra su propia venta.
- **El pedido se emite antes,** según el plazo de cada proveedor. Esta pantalla no lo modela, más allá del «Primer mes en que se puede sugerir».
- **`sin_cubrir`** (08l): con temporada, cuenta solo los meses con la venta que decide en 0 (`venta3` en temporada, `venta3_baja` fuera) y base negativa en los que no hubo sugerida (fuera de la ventana).

*C-17 (F-T1 fuera de temporada), C-18 (F-T7, dos compras fuera de temporada), C-19 (F-T8, `objetivo_fuera` menor que la reposición), I-8.*

**R37 · Quiebre sin solución (refina R12).** El mes `j` está en quiebre si `iDesde ≤ j < iPrimerEf` y:

- en un mes de temporada: la condición de disparo de R34 **y `tope(j) > 0`**;
- en un mes fuera de temporada: la condición de disparo de R36;
- sin temporada: la de R12, sin cambios.

Una línea de temporada bajo la reposición cuyo stock alcanza hasta el fin no está en quiebre. *C-15, C-20 (F-T4, quiebre fuera de temporada).*

**R38 · Estados de celda y banda.** Para una fila con temporada, en este orden:

1. Si `en_temporada(j) = false`: **«fuera de temp.»**, con la banda de la 08l sobre el IMI de R36, calculada con `objetivo_fuera` y `repf`.
2. Si `cubre_fin(j)`: **«cubre hasta {mes de F(j)}»**, sin color de alerta y con glifo `◆`. Se cumple si se cumplen las cinco condiciones:
   - la fila está en temporada;
   - **`sugerida(j) = 0`** (I1: un mes con sugerida recortada no «cubre»);
   - el IMI de cierre está bajo la reposición (`stock_fin < (reposicion − EPS) × venta3`, o `venta3 ≤ 0` con `stock_fin ≤ 0`);
   - **`base(j) ≥ 0`**;
   - **`N(j) − M(j) − base(j) < 0.5`** (menos la tolerancia: es `tope(j) = 0`, la misma condición que apaga el quiebre de R37).

   Se mide con la **base**, no con `stock_fin` (que tiene piso en 0): en el mes de fin `N − M = 0`, y con una base negativa `stock_fin = 0` cumplía la condición y el mes salía a la vez «Quiebre» y «cubre hasta el fin». Por eso **`quiebre ∩ cubre_fin = ∅`** (I-8 y X-5; caso F-T9 en C-21).
3. Si no: la banda de la 08l (R21).

`bandaNecesidad` recibe el estado y el par `{ objetivo, reposicion }` que corresponde al mes, y devuelve las variantes nuevas. **El color nunca va solo:** lleva glifo, texto visible y `sr-only` (UX 4). *V-10.*

**R39 · Identidad con la 0.37.** Con `temporada` ausente o `null` (todo el año, «Agotar» apagado u horizonte corto), `calcularNecesidad` devuelve **exactamente** lo de la 0.37 en todos los campos de la 08l.

- Las pruebas C-1 a C-10 e I-1 a I-6 pasan sin tocar sus expectativas (solo se adapta la forma del fixture a la nueva firma).
- Las fórmulas del Excel cambian de texto pero dan **los mismos resultados** que las de la 08l cuando `$D = 0` (I2): X-1 y X-2 pasan sin tocar sus expectativas, y X-3 y X-4 se actualizan como dice §4.7.
- *I-9: 1,000 casos aleatorios con semilla fija; `temporada: null` con `mes0` y `objetivo_fuera` cualesquiera dan el mismo resultado que sin esos campos.*

**R40 · Diente de sierra (punto 4 de Javier, sin cambio de cálculo).** Con venta constante `V > 0`, sin llegadas, con el stock inicial en `objetivo × V` y con `objetivo × V` entero, las sugeridas son periódicas, cada `p = ⌊objetivo − reposicion + EPS⌋ + 1` meses. Entre dos sugeridas no hay ninguna, y el IMI de cierre recorre `objetivo, objetivo − 1, …` sin bajar de la reposición.

- *C-11 (F-S): objetivo 6, reposición 3, stock 1,800 y venta 300. Pide 1,200 u en j3, j7 y j11; el IMI de cierre va 5, 4, 3, 6, 5, 4, 3, 6, …; j2 cierra en 3.0 exacto y no pide.*
- *I-7: la propiedad con objetivos y reposiciones al azar de un decimal y `V` múltiplo de 10.*
- *V-11: `textoCiclo` para 6/3, 6/6 y 6.5/3.*

**R41 · Corrección de sesión.**

- Vive en `sessionStorage` por perfil y por `clave` de GMLam (`"verano" | "invierno" | "todo"`; la ausencia significa «según la marca») y nunca viaja al servidor.
- Manda sobre la temporada de R30 solo en esa GMLam.
- Con «Agotar» apagado o con horizonte corto, no tiene efecto.
- El Excel la refleja en el código `T` de cada bloque.

*V-12.*

**R42 · Parámetros.**

- Los predeterminados suman `fin_verano`, `fin_invierno` y `objetivo_fuera`.
- El `PUT` sin esas claves conserva los de la vigente, y con las nueve iguales a la vigente responde `sin_cambios`.
- La URL los pisa (§3.2).
- `difiereDePredeterminados` y `sinLosPredeterminados` los incluyen; `agotar` y `temp` no se guardan.

*P-2, A-8 (con y sin las claves), A-9 (`agotar` en el cuerpo da 400; `objetivo_fuera` 0.5 o 12.1 dan 400) y el humo de la migración.*

**R43 · Excel fiel (extiende R28).**

- Con líneas de temporada, las fórmulas evaluadas dan lo mismo que `calcularNecesidad`: sugerida, stock final, IMI, quiebre y estado, con ±1 u en empates de redondeo.
- Cambiar en el libro `FinVerano`, `ObjetivoFuera`, `AgotarOn` o el código `T` de un bloque da lo mismo que recalcular en la pantalla con esos valores.
- Ningún error `#DIV/0!` ni `#VALUE!`.

*X-5 sobre F-T1 a F-T4 y F-T8; X-6 con `FinVerano = 3` (igual a F-T7), con `ObjetivoFuera = 2` (igual a F-T8) y con `T = 0` en un bloque de verano; X-7 con `AgotarOn = 0`, igual a X-1.*

**R44 · Contrafactual del KPI.**

- `kpisDe` recibe además el total calculado con «Agotar» apagado sobre las mismas filas filtradas.
- La diferencia es 0 si no hay líneas de temporada visibles.
- **Puede tener cualquier signo:** el recorte en temporada baja la compra, pero la cadena de stock cambia y fuera de temporada la regla compra con otro objetivo. La tarjeta dice «serían N u más» si `N > 0` y «serían |N| u menos» si `N < 0` (§4.3).

*V-13 (con un caso de cada signo).*

### 5.3 Reglas de la 08l que cambian de texto

| Regla | Cambio |
|---|---|
| R2 | La API sigue enviando 3 meses de `venta_extra`; el navegador extiende a 12 con la misma función para el tope (R33) y la venta baja (R36) |
| R4, R5 | En los meses fuera de temporada de una línea de temporada se aplican con `objetivo_fuera`, `repf` y `venta3_baja` (R36) |
| R7 | El IMI de los meses fuera de temporada se mide con `venta3_baja` (R36) |
| R8 | El invariante de reposición vale para las filas sin temporada, para los meses de temporada sin recorte (con `venta3`) y para los de fuera de temporada (con `repf` y `venta3_baja`). Con recorte, vale I-8 |
| R11 | Su punto ciego se cierra solo para las líneas de temporada (R34 y R36) |
| R12 | La reemplaza R37 (idéntica sin temporada) |
| R21 | La precede R38 en las líneas de temporada |
| R28 | Lo extiende R43 |

### 5.4 Fixtures sintéticos (cifras inventadas)

Viven en `tests/fixtures/necesidades.ts`. Salvo que se diga otra cosa, valen los mismos supuestos de la 08l §5.3:

- objetivo 6, reposición 3 y **objetivo fuera de temporada 5** (así `repf = 3`);
- la ventana cubre todas las columnas, con `iPrimer = 0`;
- sin llegadas;
- temporadas globales por defecto, con fines 4 y 9.

Verano = `{ inicio: 10, fin: 4 }` (fuera, de may a sep) e invierno = `{ inicio: 4, fin: 9 }` (fuera, de oct a mar).

| Fixture | Entrada | Resultado esperado | Qué fija |
|---|---|---|---|
| **F-S** | todo el año; stock 1,800; venta 300 constante; 12 columnas | sugeridas de 1,200 en j3, j7 y j11; IMI de cierre 5, 4, 3, 6, …; total 3,600 en 3 llegadas | diente de sierra 6 → 3 (R40) |
| **F-T1** | verano; `mes0 = 1` (ene); stock 1,500; venta ene…dic = 600, 600, 450, 300, 60, 30, 30, 30, 60, 300, 450, 600 | **ene:** base 900, IMI base 2.0 → R5 1,800, tope 450 → **450** (recortada), cierra 1,350. **feb a abr:** IMI bajo 3 pero «cubre hasta abr», sin sugerida; cierres 750, 300 y **0 en abr**. **may** (fuera): base −60, venta baja (30+30+30)/3 = 30 → **210**, cierra 150 (IMI 5.0). **jun:** base 120, venta baja (30+30+60)/3 = 40, IMI 3.0 exacto: no pide. **jul:** base 90, venta baja (30+60+0)/3 = 30, IMI 3.0: no pide. **ago:** base 60, venta baja 60/3 = 20, IMI 3.0: no pide. **sep:** base 0, venta baja 0 (oct ya es temporada): no pide, cierra **0**. **oct:** base −300 → R5 3,600, tope 3,300 (oct a abr) → **3,300** (recortada), cierra 3,000. **Total 3,960 en 3 llegadas.** Sin temporada (0.37): 1,800 + 1,560 + 1,950 = 5,310 en 3, con 1,200 u sobrando en ago (KPI: «serían 1,350 u más») | recorte, cubre, fuera de temporada con venta baja que se apaga, vuelta en oct (R32 a R36) |
| **F-T2** | verano; `mes0 = 1`; stock 600; venta 500, 500, 500, 500, 50, 50, 50, 50, 50, 200, 300, 400; **llegada con OC de 1,500 en mar** | **ene:** R5 2,900, tope **400** (puente hasta la llegada) → 400, cierra 500. **feb:** cierra 0, sin sugerida, «cubre hasta abr». **abr:** cierra **500** (sobrante inevitable de la llegada registrada). **may a sep** (fuera): IMI sobre la venta baja 9.0, 8.0, 10.5, 18 y «sin venta»: no pide; el stock baja de 450 a 250. **oct:** R5 2,350 < tope 2,650 → 2,350 (sin recorte). Con «venta hasta el fin menos stock y llegadas», feb quedaría en quiebre | mínimo acumulado, llegada tardía (R33); sobrante que no dispara fuera de temporada |
| **F-T3** | verano; `mes0 = 3` (mar); stock 500; venta mar…feb = 300, 400, 0, 0, 0, 0, 0, 100, 200, 300, 300, 300; `iPrimer = 1` | **mar:** IMI base 1.5 y tope 200 → **quiebre** (antes del primer mes y no alcanza hasta abr). **abr:** `venta3 = 0` y base −200 → **200** (punto ciego cerrado, R34), cierra 0. **may a sep:** fuera, venta baja 0: no pide. **oct:** base −100, R5 1,700 < tope 1,900 → 1,700, cierra 1,600 (6.0). **ene:** base 800, R5 1,200, tope **200** (el fin, abr, cae después de H y usa la venta extendida: mar 300 y abr 400) → 200, cierra 1,000. **feb:** IMI 3.0 exacto, no pide | quiebre de R37, R34, fin más allá de H |
| **F-T4** | invierno; `mes0 = 12` (dic); 14 columnas; stock 100; venta 40, 40, 40, 60, 300, 500, 600, 600, 450, 200, 60, 40, 40, 40; ventana ene–jul (`iDesde = 1`, `iHasta = 7`); `iPrimer = 2` | **dic** (fuera, antes de la ventana): cierra 60. **ene** (fuera): base 20, venta baja (40+60+0)/3 = 33.3, IMI 0.6 < 3 → **quiebre** (antes del primer mes). **feb** (fuera): base −20, venta baja 60/3 = 20 → **120**, cierra 100 (IMI 5.0). **mar** (fuera): base 40, venta baja 0: no pide. **abr:** base −260, R5 3,660, tope **2,610** (abr a sep, menos 40 de stock) → 2,610 (recortada), cierra 2,350. **jun:** IMI 3.0 exacto, no pide. **jul:** IMI 2.75, sin sugerida, «cubre hasta sep». **sep:** cierra 0. `meses_quiebre = 1`. Total 2,730 en 2 llegadas | ventana que abarca dos temporadas, invierno, `mes0 = 12`, quiebre fuera de temporada (R37) |
| **F-T5** | F-T1 con ajuste −300 en feb y reposición intercompany +200 en mar | ene: tope **550** (450 + 300 − 200) → 550 | ajuste e intercompany en el tope |
| **F-T6** | F-T1 con «Agotar» apagado, y F-T1 con `temporada: null` | igual a la 0.37 (5,310 en 3) | R39 |
| **F-T7** | F-T1 con `fin_verano = 3` | **ene:** tope **150** (ene a mar = 1,650, menos 1,500 de stock) → 150. **feb y mar:** «cubre hasta mar»; mar cierra 0. **abr** (ya fuera): base −300, venta baja (60+30+30)/3 = 40 → **500**, cierra 200. **may:** base 140, venta baja 30, IMI 4.67: no pide. **jun:** base 110, venta baja 40 → **90**, cierra 200 (diente de sierra fuera de temporada). **jul a sep:** no pide; sep cierra 80. **oct:** base −220, R5 3,520, tope 2,920 (oct a mar) → **2,920**. Total 3,660 en 4 llegadas | fin editable; dos compras fuera de temporada |
| **F-T8** | F-T1 con `objetivo_fuera = 2` (así `repf = min(3, 2) = 2`) | ene a abr como F-T1. **may:** base −60, venta baja 30 → **120**, cierra 60. **jun:** base 30, venta baja 40 → **50**, cierra 80. **jul:** base 50, venta baja 30 → **10**, cierra 60. **ago:** base 30, venta baja 20 → **10**, cierra 40. **sep:** base −20, venta baja 0 → **20** (punto ciego cerrado), cierra 0. **oct:** 3,300 como F-T1. Total 3,960 en 7 llegadas | parámetro nuevo; `repf = min(reposición, objetivo fuera)` |
| **F-D1 … F-D8** | marcas y pesos de R30 | ver R30 | temporada por mayoría |
| **F-N7** | `FlujoCalculado` sintético: un GMLE con dos equivalencias en agrupaciones de marca distinta (verano y todo el año), una fila por tienda, otra GMLam con una sola marca y una fila sin proyección | `temporadasPorGmlam` da la mayoría y la mezcla esperadas; con «Solo decididas», lo mismo; la fila sin proyección cuenta como todo el año con peso 0 | R30 |

Las cifras de F-T1 a F-T8 están comprobadas a mano con R1 a R7 y R32 a R36. Las de temporada (ene a abr y oct) de F-T1 a F-T3 son las que comprobó el revisor; las de fuera de temporada y las de F-T4, F-T7 y F-T8 cambian con la R36 nueva y se recalcularon en este ajuste. La prueba las fija exactas; si al construir alguna difiere por un redondeo, manda la regla y se corrige la tabla en §13.

### 5.5 Casos borde

| Caso | Qué pasa |
|---|---|
| La línea cruza el fin de temporada a mitad de la ventana | Antes del fin, recorte y «cubre»; desde el mes siguiente, la regla de fuera de temporada; desde el inicio, la de temporada otra vez (F-T1) |
| La ventana abarca dos temporadas | Cada mes se evalúa con su regla. Los meses de temporada compran con tope hasta **su** fin, aunque caiga después de «hasta» o de H (F-T3, F-T4) |
| El fin cae después de H | El tope usa la venta extendida (R2, hasta 12 meses) |
| Horizonte corto (menos de 12 meses) | Sin temporada, con aviso (R31): la venta extendida cicla y no corresponde a su mes calendario |
| Quiebre antes de la ventana | Igual que en la 08l (Q3): banda visible y sin conteo |
| Meses antes del primer mes | En temporada, son quiebre solo si no alcanzan hasta el fin (si alcanzan, «cubre»). Fuera de temporada, si quedan bajo `repf` sobre la venta baja (F-T4, ene) |
| Último mes fuera de temporada | La venta baja es 0 (los siguientes ya son de temporada): no pide por IMI; solo cubre su propia venta si la base es negativa (F-T8, sep) |
| Venta cero en todo el horizonte | Sin sugeridas, como en la 08l; la marca no cambia nada |
| Venta cero después del fin y venta del mes de fin sin cubrir | Se cubre (R34, F-T3) |
| Stock sobrante al fin (llegadas registradas de más) | Sigue en los meses fuera de temporada; no dispara mientras el IMI sobre la venta baja no baje de `repf` (F-T2) |
| Ajuste manual | Entra en `e(t)`, así que mueve el tope de los meses anteriores (F-T5), y en la base de los meses fuera de temporada |
| Reposición intercompany | Igual que el ajuste, con su signo |
| Llegada registrada fuera de temporada | Suma al stock y lo arrastra; baja las sugeridas siguientes |
| «Solo decididas» | El cálculo usa la venta decidida; la temporada, la marca con el peso de la venta por defecto (R30) |
| GMLE con equivalencias de distinta marca | Mayoría de venta (R30); la mezcla se ve en el chip («mixta») y en el panel. La corrección de sesión es por GMLam |
| Nodo GML cuyas equivalencias son de distinta marca | Una sola marca: la de la agrupación dominante que eligió M7 (aviso `temporadas_mezcladas` en la proyección) |
| Unidad sin curva vigente (`temporada: null`) | Todo el año; su venta es 0 de todos modos |
| El planner cambia la marca de una agrupación en M3 | Se ve al renovarse la caché del Flujo; en la práctica, cuando la proyección se recalcula (aviso `temporada_cambiada`). La corrección de sesión sirve mientras tanto (riesgo 2) |
| Alguien cambia las temporadas en Parámetros del Flujo | Cambia el mes de inicio, y también los repartos de M12 (que ya lo sabe). El fin de Necesidades no cambia |
| `fin = inicio − 1` (por ejemplo, el verano se agota en sep) | Toda la temporada en curso y sin meses fuera; el tope sigue apuntando a sep |
| `fin_verano = fin_invierno` | Válido; cada línea usa el suyo |
| `objetivo_fuera` menor que la reposición | `repf = objetivo_fuera`: se repone cada vez que baja de ese objetivo (F-T8) |
| La sugerida de inicio de temporada cubre toda la temporada | Pasa cuando `objetivo × venta3` es mayor que la venta que queda hasta el fin (F-T1, oct). Es lo esperado: la temporada dura menos que el objetivo. La nota lo dice |

## 6. Criterios de aceptación / hito de prueba

### 6.1 Antes de construir y antes de pedir el hito

- [x] **T0 de datos, ANTES de construir** (hecha: 0 GMLam mixtas, ver §13) (solo `select` sobre `vector-two`, proyecto `tzjsxzmsvvhxyiooihyq`; nunca `lukers-compras`). Este ajuste no pudo consultarla y lo deja como comprobación de la construcción. Sobre la proyección que lee el Flujo, por GMLam (`gml_id` × `agrupacion_marca_id`):
  - cuántas GMLam y cuánta venta proyectada quedan en Verano, Invierno y Todo el año con R30;
  - cuántas tienen filas de marcas distintas (mezcla), cuánta venta suman y cuántas cambiarían de temporada entre «mayoría» y «la más grande»;
  - que las líneas que Javier nombró (camisas manga corta, polos y shorts) salgan Verano;
  - cuántas filas activas tienen `proyeccion_filas.temporada` distinta de la marca de hoy de su agrupación (marcas cambiadas después del cálculo).

  Se entrega a Javier **fuera del repo**. Si la mezcla pasa del 5 % de la venta, se le vuelve a preguntar por la decisión 550 antes de construir.
- [x] `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`, en verde (cierre del 2026-12-18).
- [x] Las pruebas de la 08l (C-1 a C-10, I-1 a I-6, N-1 a N-6, V-1 a V-8, X-1 y X-2, A-1 a A-7, P-1 y E-1) pasan **sin tocar sus expectativas** (R39). Solo se permite adaptar la forma del fixture a la nueva firma. X-3 y X-4 se actualizan como dice §4.7.
- [x] Pruebas nuevas (las V de temporada, en `tests/necesidades.vista-temporada.test.ts`; más C-21 y X-4b de QA):
  - `necesidades.calculo`: C-11 a C-20 e I-7 a I-9;
  - `necesidades.temporada`: D-1 a D-8;
  - `necesidades.insumos` (o `necesidades.temporada`): N-7;
  - `necesidades.vista`: V-9 a V-13;
  - `necesidades.parametros`: P-2;
  - `necesidades.esquemas`: los parámetros nuevos de la URL y del `PUT`;
  - `necesidades.api`: A-8 y A-9;
  - `necesidades.excel`: X-5 a X-7, con el evaluador ampliado (`MIN` y `MOD` de Excel).
- [x] I-8, propiedad con 1,000 casos de temporada y semilla fija:
  - en los meses fuera de temporada, la sugerida es la de R36 y `venta3_baja(j) ≤ venta3(j)`;
  - en temporada, `sugerida(j) ≤ cantidad de R5`, y si `tope(j) = 0`, `sugerida(j) = 0`;
  - `recortada` contiene exactamente los meses con `0 < tope(j) < cantidad de R5`;
  - tras cada sugerida recortada, el mínimo del camino sin piso desde `j` hasta `F(j)`, sin más sugeridas, está en `[−0.5 − EPS, 0.5 + EPS]`;
  - ningún mes está a la vez en `recortada` y en `cubre_fin`;
  - ningún mes está a la vez en `quiebre` y en `cubre_fin`, y todo mes «cubre» tiene `base(j) ≥ 0`.
- [x] I-6 (tiempo) sigue por debajo de 200 ms con 2,000 GMLam × 24 meses, **todas de temporada**.
- [x] Migración `0063` aplicada a `vector-two` el 2026-12-17 con `execute_sql` (poscondiciones en verde, `md5(prosrc)` igual al del repo, registro en `migraciones_aplicadas`) (nunca a `lukers-compras`), con su humo en verde:
  - las tres columnas existen y las filas viejas quedan con 4, 9 y 5.0;
  - los `check` rechazan 0 y 13 en los fines, y 0.9 y 12.1 en `objetivo_fuera`;
  - un `update` de `fin_verano` falla y el `truncate` sigue fallando;
  - la función devuelve `sin_cambios` con los nueve valores iguales y `guardada` si solo cambia `objetivo_fuera`;
  - sin las claves nuevas conserva las de la vigente;
  - `flujo_huella_base()` es la misma antes y después de guardar;
  - correr la migración dos veces no falla.
- [x] Tipos en `src/lib/supabase/database.types.ts`: escritos a mano antes de aplicar y marcados como aplicados al cerrar; la deriva la comprueba `tests/integracion/deriva-tipos.int.test.ts`.
- [ ] Medido en producción:
  - la respuesta crece menos de 50 KB;
  - el Excel con todas las GMLam se arma en menos de 15 s (si no, se aplica la mitigación del riesgo 4).
- [ ] `seguridad` (sonnet) sin hallazgos altos (cumplido: los menores, corregidos en §13) y `pruebas` (haiku) en VERDE o ÁMBAR justificado (después del push).

### 6.2 Hito con Javier: sección **BI** de `docs/pruebas/cowork-checklist.md`

Se escribe con el formato de BF.

1. **Ayuda del diente de sierra.** Con 6.0 y 3.0, la barra dice «pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6». En una línea de todo el año con venta pareja, el panel muestra el ciclo: no pide en los meses en que el IMI baja de 6 a 3 y pide cuando cae bajo 3.
2. **Temporada por la marca.**
   - La columna «Temporada» muestra Verano, Invierno o Todo el año según la marca de la agrupación de estacionalidad, y el filtro y «Agrupar por Temporada» funcionan.
   - Javier revisa la lista de la T0 y dice si las líneas que conoce (por ejemplo, camisas manga corta) caen donde deben, y si las «mixtas» le parecen bien resueltas por mayoría.
   - Si alguna no, prueba la corrección de sesión del panel.
3. **Camisas manga corta** (o la línea de verano que Javier elija), con la ventana de ene a jul:
   - en marzo no aparece una recompra a IMI 6: aparece, como mucho, lo que falta hasta abril, con «hasta abr»;
   - el stock de cierre de abril queda cerca de 0;
   - de mayo a julio, «fuera de temp.»: la sugerida lleva el stock a IMI 5 de su venta baja y vuelve a pedir solo cuando baja de 3.
4. **Parámetro fuera de temporada.** Con el IMI objetivo fuera de temporada en 2, las compras de mayo a septiembre se vuelven más chicas y frecuentes; en 8, más grandes. «Guardar como predeterminados» lo guarda y aparece en el historial.
5. **Vuelta de temporada.** Con una ventana que llegue a octubre, en septiembre no se compra la venta de octubre, y la compra de temporada cae en octubre con tope hasta abril.
6. **Invierno.** Una línea de invierno, con la ventana de ene a jul: regla de fuera de temporada hasta marzo, primera compra de temporada en abril con tope hasta septiembre, y «cubre hasta sep» donde corresponde.
7. **Interruptor.** «Agotar las líneas de temporada» apagado: las cifras vuelven a las de la 0.37 (compararlas con una captura previa) y el KPI deja de mostrar la línea «serían N u más/menos». Encendido, la línea del KPI aparece con una cifra coherente.
8. **Fines editables.** Con el verano en marzo, la línea de verano deja de pedir para abril con la regla de temporada y abril pasa a la de fuera de temporada. «Guardar como predeterminados» guarda los fines, aparecen en el historial y «Volver a los predeterminados» los repone.
9. **Quiebre.** Con el primer mes en marzo, una línea de verano que no llega a abril marca «Quiebre» en febrero. Si llega, marca «cubre hasta abr» y no cuenta.
10. **Todo el año intacto.** Una línea de todo el año da las mismas sugeridas que en la 0.37.
11. **Excel.**
    - Abre sin reparaciones ni errores, y la columna Temporada (al final de Resumen) y las filas «Falta hasta el fin» y «Estado» están.
    - Cambiar `FinVerano`, `ObjetivoFuera` o el código de un bloque recalcula igual que la pantalla.
    - Con `AgotarOn = 0`, queda igual que el Excel de la 0.37.
    - **Se abre en un Excel de verdad**, no solo en LibreOffice: es un pendiente heredado de BF.
12. **Celular (375 px).** Chip de temporada, «se agota en abr», «(fuera de temp.)» y el bloque de parámetros plegado.
13. **Validación de negocio (Javier).**
    - ¿Las cantidades de fin de temporada son las que pediría?
    - ¿Las compras fuera de temporada con IMI 5 sobre la venta baja son las que esperaba (decisión 553)?
    - ¿La resolución por mayoría de las GMLam mixtas le sirve (decisión 550)?
    - ¿Siguen valiendo los valores por defecto de §11?

## 7. Fuera de alcance

- **El cociente «veces» de la curva como control de marcas raras.** Javier lo dejó como opcional («si complica, sácalo»). Se saca porque la curva de la proyección es por agrupación de estacionalidad: el cociente repetiría, con ruido, la marca que ya existe (B1 de la revisión), y para calcularlo bien habría que resolver la ventana de 12 meses que el revisor vio inflada (B2). Si Javier quiere un control, el lugar natural es Maestros › Agrupaciones de estacionalidad o M6, junto a la curva.
- **Mostrar el nombre de la agrupación de estacionalidad** que decide la marca. `FilaCerradaApi` trae su id, no su nombre; requeriría sumar el catálogo de agrupaciones a la respuesta.
- **Guardar la corrección de temporada** para todos (por GMLam, o en la marca). Va a una ficha aparte si Javier lo pide después del hito (alternativa de la decisión 555). La forma correcta de cambiarla para todos es la marca de la agrupación en M3.
- Sumar `agrupaciones_estacionalidad` a `flujo_huella_base()` para ver al instante un cambio de marca (riesgo 2).
- Cambiar las temporadas globales, `TEMPORADAS_DEFECTO`, los repartos de M12, el Flujo, Huecos o Inicio.
- Un punto de reposición fuera de temporada propio (alternativa de la decisión 553).
- Un tope «hasta el inicio de la temporada siguiente» para las compras fuera de temporada: la venta baja que se apaga (R36) ya evita comprar en septiembre la venta de octubre.
- Fines de temporada distintos por línea, agrupación o proveedor.
- Llegadas anticipadas al inicio de temporada (por ejemplo, un mes antes del inicio).
- Lead time por proveedor (ya fuera de alcance en la 08l).
- La fase 2 del spec de Necesidades (08l §7).

## 8. Inventario de archivos

**Nuevos**

| Archivo | Contenido | Agente |
|---|---|---|
| `supabase/migrations/0063_necesidades_temporada.sql` (marcador `08L2`) | §2.3 | datos |
| `scripts/humo-0063.sql` | humo de §6.1 | datos |
| `src/lib/necesidades/temporada.ts` | `temporadasPorGmlam`, `rangoNecesidades`, `mod12` (R30 y R32) | backend |
| `tests/necesidades.temporada.test.ts` | D-1 a D-8 y N-7 | backend |

**Modificados**

| Archivo | Cambio | Agente |
|---|---|---|
| `src/lib/necesidades/calculo.ts` | R32 a R38, firma de §5.1 (los comentarios de cabecera con las fórmulas nuevas) | backend |
| `src/lib/necesidades/servicio.ts` | `temporadasPorGmlam` en un `WeakMap` por `FlujoCalculado`; `temporada` y `temporada_mezcla` en cada fila; `temporadas` desde `f.parametros.temporadas` | backend |
| `src/lib/necesidades/tipos-api.ts`, `esquemas.ts`, `parametros.ts`, `consultas.ts` | campos y esquemas nuevos, `LIMITES_NECESIDADES` y `MENSAJES_NECESIDADES`, semilla con 4, 9 y 5.0 | backend |
| `src/lib/supabase/database.types.ts` | columnas nuevas | datos |
| `src/lib/necesidades/vista.ts` | `entradaDeFila` (venta extendida a 12 y temporada efectiva), URL, filtro y agrupación por temporada, bandas de R38, `textoCiclo`, KPI contrafactual, corrección de sesión | frontend |
| `src/lib/necesidades/vista-panel.ts` | notas de recorte, cubre, fuera y punto ciego; filas «Falta hasta el fin» y «Venta baja prom. 3 m»; columnas fuera de temporada | frontend |
| `src/lib/necesidades/use-necesidades.ts` | corrección de temporada en `sessionStorage` | frontend |
| `src/lib/necesidades/excel.ts` | §4.7 | frontend |
| `src/app/(app)/compras/necesidades/barra-parametros.tsx`, `dialogo-predeterminados.tsx`, `filtros-necesidades.tsx`, `kpis.tsx`, `tabla-necesidades.tsx`, `tarjetas-necesidades.tsx`, `panel-flujo.tsx`, `necesidades-panel.tsx` | §4 | frontend |
| `src/components/compras/filtros-compartidos.ts` | parámetros que nunca viajan: `agotar`, `fin_ver`, `fin_inv`, `obj_fuera`, `temp` | frontend |
| `tests/fixtures/necesidades.ts`, `tests/necesidades.*.test.ts`, `tests/necesidades.excel.evaluador.ts` | §5.4 y §6.1 (X-3 y X-4 actualizadas) | cada agente, las suyas |
| `src/lib/version.ts` | `APP_VERSION` con `· Temporada` | backend, en el último commit |
| `docs/DECISIONES.md`, `docs/PLAN.md` (§4, la fila de `necesidades_parametros`, y §5, el registro de migraciones), `docs/CHANGELOG.md`, `docs/pruebas/cowork-checklist.md` (BI), `docs/modulos/08l-necesidades-de-compra-imi.md` (una línea en su cabecera que apunte a esta ficha) | registro | documentador |

## 9. Lotes y versión

- **T0 · Datos** (solo lectura, antes de construir): la consulta de §6.1 y su entrega a Javier.
- **T1 · Cálculo y datos.**
  - **datos:** la migración, el humo y los tipos.
  - **backend:** `temporada.ts`, `calculo.ts`, `servicio.ts`, los esquemas y la API, con las pruebas C, I, D, N, P y A.
- **T2 · Pantalla y Excel** (**frontend**): vista, barra, tabla, tarjetas, panel, KPIs y Excel, con las pruebas V y X.
- **Orden y publicación.**
  - T2 puede empezar en paralelo contra la firma de §5.1.
  - Se publican juntos como el **parche siguiente** con `· Temporada`, con el hito BI.
  - Si la 08m o la 08n cierran antes, esta ficha **rebasa** sobre ellas: no comparten archivos, salvo `version.ts`, el CHANGELOG, DECISIONES y el checklist.
  - Commits con prefijo `M8:`.
- **Cierre:** `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` → hito BI.

## 10. Riesgos

1. **GMLam con marcas mezcladas.** Un GMLE con equivalencias de verano y de todo el año se resuelve por mayoría, y la minoría sigue la regla de la mayoría. **Mitigación:** la mezcla se ve («mixta» y porcentajes); la corrección de sesión; la T0 mide cuántas hay antes de construir; fuera de temporada la regla sigue comprando (R36), así que la minoría de todo el año no queda sin atender.
2. **Un cambio de marca en M3 tarda en verse.** `agrupaciones_estacionalidad` no está en la huella del Flujo: Necesidades lo ve cuando la caché se renueva, normalmente al recalcular la proyección (que muestra `temporada_cambiada`). Es coherente: la curva de la proyección también usa la marca con que se calculó. **Mitigación:** el texto del panel lo dice; la corrección de sesión sirve mientras tanto; sumar la tabla a la huella queda fuera de alcance (§7) y es la pregunta 4.
3. **Marcas que no coinciden con la realidad** (Oriente, o una agrupación marcada «todo el año» con líneas de verano). La regla confía en la marca. **Mitigación:** la T0 con las líneas que Javier conoce; la corrección de sesión; el arreglo de fondo es la marca en M3.
4. **Un Excel más pesado.** Cada bloque suma ocho filas, y las filas extendidas, nueve columnas. **Mitigación:**
   - las filas auxiliares van ocultas;
   - se mide en §6.1;
   - si pasa de 15 s, las filas de temporada se escriben **solo en los bloques de temporada**, y en los de todo el año el código `T` queda fijo con la nota «para tratarla como de temporada, cámbiala en la pantalla y vuelve a descargar».
5. **Dos meses de «temporada» que se confunden:** el verano de M12 va de oct a mar y el de Necesidades se agota en abr. **Mitigación:** los rótulos dicen «se agota en» y «vuelven a la regla de temporada desde», nunca «temporada de verano: oct–abr». La ayuda explica de dónde sale cada mes.
6. **Una sugerida grande al empezar la temporada.** Con objetivo 6, una temporada de 5 a 7 meses se compra casi entera de una vez (F-T1, oct). Es coherente con la regla, pero puede sorprender. **Mitigación:** la nota del panel y el paso 13 del hito.
7. **Compras chicas y frecuentes fuera de temporada** con un `objetivo_fuera` bajo (F-T8: 5 llegadas de may a sep). **Mitigación:** el default es 5 (una o dos compras por tramo), y el parámetro se ve y se guarda.
8. **Rebases con la 08m y la 08n:** solo en los archivos de registro. Los archivos de código no se cruzan.
9. **Cambio de firma de `calcularNecesidad`** (`venta_extra` deja de ser una tupla). **Mitigación:** R39 y las pruebas de la 08l sin cambios de expectativas; `tsc` marca cada uso.
10. **`MOD` negativo distinto entre JavaScript y Excel.** **Mitigación:** `mod12`, una prueba con `mes0 = 12` (F-T4) y el evaluador con el `MOD` de Excel.

## 11. Decisiones (550 a 559) y valores por defecto vetables

Se registran en `docs/DECISIONES.md` al construir. Las marcadas «por defecto» se construyen así y el hito BI le pide a Javier confirmarlas o vetarlas.

| N.º | Decisión | Alternativa si Javier la veta |
|---|---|---|
| 550 | **La temporada sale de la marca de la agrupación de estacionalidad** (respuesta de Javier del 2026-12-17, segunda tanda): `FilaCerradaApi.temporada` de cada fila del Flujo, que es la de la agrupación dominante que M7 guardó, con su marca de hoy. **Una GMLam con filas de marcas distintas toma la marca con más de la mitad de su venta proyectada por defecto del horizonte; si ninguna pasa de la mitad, todo el año (por defecto).** No se deduce de la curva ni se lee `lineas.temporada` | Pluralidad (la marca con más venta, aunque no llegue a la mitad); o cualquier mezcla, todo el año |
| 551 | **El fin de temporada es un parámetro propio de Necesidades:** `fin_verano = 4` y `fin_invierno = 9` en `necesidades_parametros`, versionados. No se tocan `flujo_parametros.temporadas` ni `TEMPORADAS_DEFECTO` (M12 intacto). El mes de fin está en temporada: el stock comprado en temporada debe quedar cerca de 0 a su cierre | Cambiar el global (rompe los repartos de M12 y tira las cachés: no recomendado) |
| 552 | **Regla de agotamiento en temporada.** La sugerida es la menor entre la del IMI y **lo que falta hasta el fin**: el mínimo que tiene que llegar para no quedar en negativo en ningún mes hasta el fin, con las llegadas registradas, la reposición intercompany y los ajustes. Si ya alcanza, no pide. El disparo sigue siendo el IMI bajo la reposición, más la venta del mes de fin sin cubrir. Con horizonte corto, las líneas de temporada se calculan como de todo el año | Tope simple «venta hasta el fin menos stock y llegadas» (falla con llegadas tardías, F-T2) |
| 553 | **Fuera de temporada, IMI objetivo propio sobre la venta baja** (respuesta de Javier del 2026-12-17, segunda tanda; reemplaza «fuera de temporada no se compra»). Parámetro nuevo `objetivo_fuera` (5.0 por defecto, de 1 a 12, un decimal), guardado con los predeterminados, en la URL y en el Excel. La venta baja promedia los 3 meses siguientes **siempre ÷ 3, contando 0 los que ya son de temporada (por defecto)**. El punto de reposición fuera de temporada es **`min(reposicion, objetivo_fuera)` (por defecto)**. Sin tope. La línea vuelve a la regla de temporada desde el inicio global de su temporada | Promediar solo los meses fuera de temporada (mantiene IMI 5 hasta el final del tramo y lleva stock a la temporada siguiente); un punto de reposición fuera de temporada propio, como otro parámetro |
| 554 | **El diente de sierra 3 → 6 no cambia** (Javier lo confirmó). Se explica con la ayuda de la reposición, una línea calculada debajo de la barra y el pie del panel, y lo fijan C-11 e I-7 | — |
| 555 | **Corrección de temporada solo en la sesión, por defecto:** en el panel, por GMLam, en `sessionStorage` como los ajustes (524). El interruptor «Agotar las líneas de temporada» abre siempre encendido y viaja en la URL solo apagado | Guardarla para todos, en otra ficha (la vía normal es cambiar la marca en M3) |
| 556 | **Pantalla:** chip de temporada en tabla, tarjetas y panel, con «mixta» y «cambiada»; filtro y agrupación por temporada; estados «fuera de temp.» (con la banda sobre la venta baja), «cubre hasta {mes}» y «hasta {mes}» en la sugerida recortada, que mandan sobre las bandas de la 518 solo en esas celdas; el KPI «serían N u más/menos sin agotar» | Sin el KPI contrafactual |
| 557 | **Excel:** los nombres `AgotarOn`, `FinVerano`, `FinInvierno` y `ObjetivoFuera` (editables), e `InicioVerano` e `InicioInvierno` (fijos); el código de temporada editable por bloque; «Temporada» como última columna de Resumen; filas auxiliares ocultas, con el mínimo hasta el fin calculado de derecha a izquierda y la venta baja, sin rangos dinámicos ni divisiones en condiciones; venta extendida a 12 columnas. X-3 y X-4 se actualizan; la identidad con la 08l es de resultados | Filas de temporada solo en los bloques de temporada (si el tamaño lo exige, riesgo 4) |
| 558 | **Migración `0063` (`08L2`):** tres columnas con default en `necesidades_parametros` (`fin_verano`, `fin_invierno`, `objetivo_fuera`), sin `do $$`, y `create or replace` de `guardar_parametros_necesidades`, que compara nueve valores y toma los de la vigente si falta una clave. El `PUT` acepta los tres campos como opcionales. Sin rutas nuevas ni lecturas nuevas (todo sale del `FlujoCalculado`) | — |
| 559 | **Versión: el parche siguiente** a la vigente al publicar, con `· Temporada` (hoy, `0.38.1 · Temporada` si la `0.38.0 · Embarques` sale antes), por ser un arreglo de regla (491); hito BI y commits `M8:` | Versión menor |

## 12. Revisión independiente (2026-12-17)

Revisión del `arquitecto-revisor` (opus) sobre la primera versión, más la segunda tanda de respuestas de Javier.

| Id | Qué cambió | Sección |
|---|---|---|
| B1 · La fuente de la temporada ya existe | Javier eligió la marca de la agrupación de estacionalidad. R30 la lee de `FilaCerradaApi.temporada` y resuelve las GMLam mezcladas por mayoría de venta. Se quitaron la detección por la curva, el umbral, `temporada_gml` y la columna `umbral_temporada`. El cociente «veces» como control queda fuera de alcance (desacuerdo menor: §7) | Encabezado, §0, §1, §2.1, §3.1, R30, R31, §7, decisión 550 |
| B2 · La detección clasifica mal las líneas grandes | No se aplica: ya no hay detección por la curva. Lo que sigue valiendo del punto (adelantar la T0) se aplicó: la T0 va antes de construir y mide la mezcla | §6.1, §9 (T0) |
| B3 · La 553 contradice el pedido | Javier eligió reponer fuera de temporada con IMI 5 sobre la venta baja, parametrizable. R36 nueva, parámetro `objetivo_fuera`, F-T1, F-T4 y F-T7 recalculados, F-T8 nuevo. Se quitó `fuera_sin_cubrir` | R36, §2.3, §3, §4, §5.4, decisión 553 |
| I1 · Recortada y «cubre» a la vez | `cubre_fin(j)` exige `sugerida(j) = 0`, también en la fórmula «Estado» del Excel; I-8 lo comprueba | R38, §4.7, §6.1 |
| I2 · X-1 a X-4 no pasarían sin tocarlas | R39 es equivalencia de resultados; X-3 y X-4 se actualizan (textos, `NOMBRES_DEFINIDOS`, expresión de la Sugerida); «Temporada» como última columna de Resumen | R39, §4.7, §6.1 |
| I3 · `recortada` mal definida | `recortada ⇔ 0 < tope(j) < cantidad de R5`; I-8 lo comprueba | §5.1, R35, §6.1 |
| I4 · Las temporadas ya vienen en el Flujo | Se usa `f.parametros.temporadas`; sin lectura extra ni vía de error. El nombre `leerTemporadasFlujo` ya no aparece (la función real es `leerTemporadasDb` y no hace falta) | §2.1, §3.1 |
| I5 · El cuadre de R18 no arma los insumos por defecto | R30 recorre `f.resultado.filas[].proyeccion.meses[].demanda` agrupando por GMLam, sin pasar por `insumosDe` | §2.1, R30 |
| M · Bloque `do $$` | Las columnas van con `add column if not exists … constraint … check (…)`, sin `do $$` | §2.3 |
| M · «Falta hasta el fin» en el Excel fuera de temporada | `IF(AND($D=1,EnTemp=1),…,0)` | §4.7 |
| M · Rótulos de las 12 columnas extendidas | Salen de `sumarMes(extra[0], k)` en el navegador | §4.7 |
| M · Conteo de filas del Excel | Son ocho filas por bloque (se sumó «Venta baja prom. 3 m») | §4.7, riesgo 4 |
| M · Contrafactual del KPI con N negativo | Unificado: «serían N u más» o «serían \|N\| u menos» | §4.3, R44 |
| M · `veces` en «pareja» | No se aplica: el cociente salió del alcance | — |
| M · Versión | Ejemplo corregido: hoy rige `0.37.2 · Fechas`; si sale antes la `0.38.0 · Embarques`, esta será `0.38.1 · Temporada` | Encabezado, decisión 559 |
| M · Horizonte corto | Con menos de 12 meses, las líneas de temporada se calculan como de todo el año, con aviso | R31, decisión 552, §5.5 |

## 13. Cambios respecto a la especificación

Construida el 2026-12-17 en tres commits (datos; cálculo y API; pantalla). Lo que se apartó de la ficha o la completó:

**T0 y valores por defecto (quedan para vetar en el hito BI).**

- **T0 (§14):** 1 635 GMLam en la proyección viva y **0** con agrupaciones de marcas distintas (0 % de la venta). No hizo falta la pregunta 1 antes de construir; la regla de mayoría (R30) quedó implementada igual y probada con datos sintéticos (N-7).
- Quedan como valores por defecto, sin cambios: la mezcla por mayoría (550); la venta baja cuenta 0 los meses que ya son de la temporada siguiente (553); `repf = min(reposición, objetivo fuera de temporada)` (553); un cambio de marca en M3 se ve al renovar la caché del Flujo (no se tocó `flujo_huella_base()`).

**Datos (0063).**

- El humo de la 0061 contaba las columnas de `parametros_necesidades`; ahora compara solo las 12 primeras (`ordinal_position <= 12`), así sigue sirviendo con las 3 nuevas.
- `database.types.ts` se editó a mano con las tres columnas y los tres argumentos nuevos de la función (el coordinador aplica la migración).

**Cálculo.**

- `promedio3` vive en `src/lib/necesidades/temporada.ts` y no en `calculo.ts`, para que C-4 de la 08l no cambie.
- F-T4: el IMI de jul da 2.7465 y la ficha dice 2.75; la prueba (C-20) usa `toBeCloseTo`.
- C-15 suma un caso además del de la ficha.
- La venta extendida (12 meses) conserva los 3 de `venta_extra` de la API y completa con `extenderDemanda` (V-9): así una línea de todo el año da exactamente lo de la 0.37 (R39).

**Pruebas existentes que se ajustaron.** A-1 (la lista exacta de claves suma `temporadas` y los tres predeterminados); el ayudante de fixtures de la vista (`temporadas: TEMPORADAS_DEFECTO`); la integración de parámetros (los tres campos y una prueba de R42); X-3 (lista de textos) y X-4 (la sugerida empieza por `IF(AND(C$2>=iPrimer,`); el evaluador de fórmulas de las pruebas suma `MIN` y `MOD`. N-7 espera 69/0/31 y no 67/33: la fila de tienda también suma peso en la mezcla. Las pruebas V de temporada están en `tests/necesidades.vista-temporada.test.ts` (no en `necesidades.vista.test.ts`); N-7 está en `temporada.test` y en `api.test`.

**Pantalla.**

- Los meses usan «set» para septiembre, como el resto de la app (la ficha dice «sep»).
- El chip de temporada usa los tonos del kit: Verano en ámbar (`aviso`), Invierno en azul (`marca`), Todo el año en gris. El `Badge` no tiene un tono informativo con otra trama; el texto siempre dice cuál es.
- El KPI contrafactual sale de `kpisDe` como `sinAgotar` (total sin agotar menos el actual).
- «Volver a los predeterminados» también vuelve a encender «Agotar» y limpia los fines y el objetivo fuera de temporada de la URL.
- Con una corrección de sesión, el encabezado del panel dice «Temporada: X (corrección de esta sesión; la marca dice Y).». El `select` «Tratar como» también la quita («Según la marca»), aunque la línea no tenga ajustes.
- El diálogo de predeterminados muestra los fines y el objetivo fuera de temporada que se guardan, y el historial suma la columna «Temporada».
- La banda «cubre» se agregó a `BandaNecesidad` (glifo ◆, sin color de alerta).

**Excel.**

- Los 6 nombres nuevos van en `B7:B12` de Resumen (y los de la 08l, en `B1:B6`; ver H4 abajo). Para hacerles lugar, el título, la base, la fecha, los filtros y las notas pasaron a las columnas J/K.
- Con horizonte corto, `AgotarOn` sale en 0 (lo mismo que la pantalla).
- La fila oculta «Mes» del Flujo deja la columna B vacía.

**Correcciones de QA y seguridad (2026-12-17, segunda tanda).**

- **H1 · «cubre hasta el fin» con «Quiebre» y stock negativo.** R38 medía `N − M − stock_fin < 0.5`; en el mes de fin `N − M = 0` y, con base negativa, `stock_fin = 0` cumplía. Ahora exige `base(j) ≥ 0` y `tope(j) = 0` (`N − M − base < 0.5`, menos la tolerancia), en `calcularNecesidad` y en la fórmula «Estado» del Excel (`Base>=0,ROUND(Falta+1E-9,0)=0`, la misma condición que apaga el quiebre). Texto de R38 corregido. Fixture nuevo F-T9 (verano, `mes0 = 4`, `iPrimer = 1`, stock 100, venta abr 300 y may 30): abr con quiebre y sin «cubre» (C-21 y un caso más en X-5). I-8 y X-5 comprueban `quiebre ∩ cubre_fin = ∅`; con el código anterior fallan las tres (I-8 también con los casos al azar).
- **H2 · «Peor IMI» de la tarjeta.** `peorImi` recibe los parámetros: no cuenta los meses «cubre hasta el fin» (se agotan a propósito), mide cada mes contra su propio par (`parDelMes`: fuera de temporada, el objetivo y la reposición de R36 sobre la venta baja), ordena por `IMI / reposición` del mes y devuelve también la banda. Si todos los meses de la ventana son «cubre», sale el primero con la banda «cubre», sin color de alerta. Sin temporada, el mismo orden de la 08l. Con F-T1, el peor pasa de abr (0.0, rojo) a ene (3.0, «Bajo»).
- **H3 · Horizonte corto.** El `summary` del bloque «Líneas de temporada» dice «Líneas de temporada: no se agotan (horizonte de menos de 12 meses)» cuando hay aviso de R31, en vez de «se agotan (…)». El aviso sigue dentro del bloque.
- **H4 · Fila 13 de Resumen.** Los 12 nombres definidos suben una fila: `B1:B12` (Objetivo en `B1` … InicioInvierno en `B12`). La fila 13 queda solo para los totales, con el rótulo de nuevo en `A13` (como en la 08l); el título del libro pasa a `J1`, encima de la base, la fecha, los filtros y las notas. La cabecera (fila 14) y la tabla (desde la fila 15) no se mueven, ni las letras de las fórmulas (`I15`, `$M$15`, `$H$15`): las fórmulas leen los nombres, no las direcciones. Prueba X-4b.
- **H5 · Gráfico del panel.** La banda se dibuja por tramos: en los meses fuera de temporada va entre `repf` y `objetivo_fuera` (sobre la venta baja, la misma base que el IMI de esos meses); el tope del eje mira el objetivo mayor. La leyenda suma «; fuera de temporada, entre 3.0 y 5.0 sobre la venta baja» cuando hay meses fuera de temporada en el gráfico.
- **Seguridad · correcciones de sesión.** `leerCorrecciones`, `conCorreccion` y `sinCorreccion` devuelven mapas sin prototipo (`Object.create(null)`), y la lectura de una corrección pasa por `correccionDe` (`Object.hasOwn`): una clave `__proto__` o `constructor` de `sessionStorage` queda como dato propio y nunca toca ni lee `Object.prototype`.

**Cierre (2026-12-18).** La `0063` se aplicó en Vector2 el 2026-12-17 con `execute_sql`, después de las correcciones de QA y seguridad: poscondiciones en verde, `md5(prosrc)` de `guardar_parametros_necesidades` igual al del repo (`c06110a5799fcbe0fd320cd74fee2ecb`), fila en `migraciones_aplicadas` y la versión 1 de `necesidades_parametros` con 4, 9 y 5.0. El encabezado de `database.types.ts` pasó de «provisional» a «aplicada». Se publica como `0.38.1 · Temporada`, con las decisiones 550 a 559 en `docs/DECISIONES.md` y el hito en la sección BI del checklist. La ficha 08l lleva una línea en su cabecera que apunta a esta.

## 14. Preguntas abiertas

**Ninguna bloquea la construcción**, salvo que la T0 muestre más del 5 % de la venta en GMLam mixtas (entonces, la pregunta 1 antes de construir). Todo lo demás está en §11 como valor por defecto vetable y se confirma en el hito BI, pasos 2, 4 y 13:

1. **GMLam con marcas distintas (decisión 550):** ¿se resuelven por mayoría de venta (más de la mitad; si no, todo el año), o con la marca que más vende aunque no llegue a la mitad?
2. **Cómo se mide la venta baja (decisión 553):** ¿promedio de los 3 meses siguientes contando 0 los que ya son de la temporada siguiente (recomendado: el tramo llega al inicio con poco stock, como F-T1), o solo los meses fuera de temporada (mantiene IMI 5 hasta septiembre y entra en octubre con stock)?
3. **Punto de reposición fuera de temporada (decisión 553):** ¿el mismo de la barra (3) sin pasar del objetivo fuera de temporada, o un segundo parámetro propio?
4. **Cambio de marca en M3:** ¿le basta con que se vea al recalcular la proyección, o quiere que Necesidades lo vea al instante? Lo segundo exige sumar `agrupaciones_estacionalidad` a la huella del Flujo, que hoy esta ficha no toca.
