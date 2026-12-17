# 08l2 · Necesidades de compra: líneas de temporada que se agotan

> **Estado: especificación** del `arquitecto` (opus), 2026-12-17, sobre HEAD `5c54373` (vigente `0.37.1 · Selección`). Sin construir. Ajusta la ficha `08l` (Necesidades de compra por IMI, publicada en `0.37.0 · Necesidades`) sin reescribirla: lo que no se nombra aquí sigue como dice la 08l, con su §13.
>
> - **Pedido de Javier (2026-12-17, textual):** «Hay un error. Cuando calculas la necesidad de compras hay que tener en cuenta dos cosas. Uno, que las líneas de invierno y verano tienen que agotarse en la temporada. Entonces, por ejemplo, camisas manga corta, ya en marzo no me tiene que pedir una recompra, me tiene que pedir que se agote en abril. Y mantener la venta estacional de los meses siguientes. Y por otro lado, yo no quiero mantener IMI 6 siempre. Lo que yo quiero hacer es, cuando llegue a IMI 3, comprar para IMI 6. Luego vuelvo a llegar a IMI 3, vuelvo a comprar para llegar a IMI 6, luego bajo y así sucesivamente.»
> - **Sus respuestas del mismo día (mandan sobre todo lo demás):**
>   1. Qué líneas son de temporada: **se deduce de la curva de venta**, no se marca a mano.
>   2. **El verano termina en abril y el invierno en septiembre**, igual para todas las líneas de cada temporada y editable en parámetros.
>   3. En los meses finales: **comprar solo lo que falta hasta el fin**.
>   4. IMI 3 → 6: **ya funciona así** (confirmación, no vio ningún caso que pida todos los meses). Se mantiene, se explica en pantalla y se fija con una prueba.
> - **Numeración (dada por el coordinador):** ficha `08l2`, **decisiones desde la 550** (la 08m usa de la 526 a la 539 y la 08n de la 540 a la 549), **hito BI** del checklist (BG es de la 08m y BH de la 08n), commits `M8:`.
> - **Una migración** pequeña (§2.3), marcador **`08L2`**: tres columnas en `necesidades_parametros` y el reemplazo de su función de guardado. Su número es el siguiente libre al cerrar (decisión 48). En el repo la siguiente libre es la `0062`, pero la 08m la tiene reservada (marcador `08M1`) y la 08n reserva la `0063` (marcador `08N1`): si las dos cierran antes, esta es la **`0064`**.
> - **Versión:** el **parche** siguiente a la vigente al cerrar, con la etiqueta **`· Temporada`**. Por ejemplo, `0.37.2 · Temporada` si cierra antes que la 08m, o `0.38.1 · Temporada` / `0.39.1 · Temporada` si cierra después. Es un arreglo de una regla de cálculo («hay un error»), no una función nueva, así que va como parche (regla de la 491). La etiqueta no lleva «M8», porque `tests/ux10.textos.test.ts` lo prohíbe en `src/`.
> - **No se tocan** las fichas 08m ni 08n, `flujo_parametros`, `TEMPORADAS_DEFECTO`, M12, Inicio, la 16b (en pausa) ni `lineas.temporada`.
> - **Sin datos reales de Lukers:** todas las cifras de esta ficha son inventadas.

## 0. Punto de partida (lo que hace hoy `0.37.1`)

| Pieza | Dónde | Qué hace hoy |
|---|---|---|
| Disparo y cuánto | `src/lib/necesidades/calculo.ts` (R4, R5 de la 08l) | Pide solo si `base < reposicion × venta3`, y entonces lleva a `objetivo × venta3`. **Ya es el diente de sierra que pide Javier** (punto 4). No distingue temporadas |
| Venta a 3 meses | R1 y R2 de la 08l | `venta3(j)` promedia los 3 meses siguientes; después de H se extiende con `extenderDemanda` (3 meses en la API) |
| Temporadas globales | `TEMPORADAS_DEFECTO` (`src/lib/marcas-barrer/tipos-api.ts`), editables en `flujo_parametros.temporadas` | Verano de oct a mar e invierno de abr a sep (decisión 31). Hoy no hay fila en `flujo_parametros`, así que rigen los valores por defecto. Cambiarlas deja obsoletos los repartos de M12 (`huella_config`) y cambia la huella del Flujo |
| `lineas.temporada` | `0001` | Las 87 líneas están en «Todo el año» (verificado por el coordinador en vector-two): **nadie la marcó**. No sirve como fuente |
| Ficha 16b (en pausa) | `docs/modulos/16b-temporada-en-cobertura.md` | El 2026-12-11 Javier dijo que la temporada «no se deduce de la venta», por Oriente. **Su respuesta de hoy manda para Necesidades.** La 16b sigue en pausa y no registró decisiones, así que no hay ninguna decisión que contradecir. El riesgo de Oriente queda en §10 |

**Por qué la 0.37 «pide recompra en marzo».** En marzo, para una línea de verano, `venta3` promedia abril, mayo y junio: abril todavía vende y mayo y junio casi nada. Con poco stock, el IMI base sale bajo 3 y la regla pide hasta `6 × venta3`. Eso son seis meses de una venta que, después de abril, ya no existe: el sobrante queda inmovilizado hasta el verano siguiente. En el fixture F-T1 (§5.4), la 0.37 sugiere 1,800 u en enero y deja 1,200 u sin vender al cerrar agosto.

## 1. Objetivo

Que Necesidades de compra trate distinto a las **líneas de temporada**:

- se detectan solas con su curva de venta;
- su sugerida nunca cubre venta posterior al fin de su temporada (abril el verano, septiembre el invierno), así que el stock llega a cero cerca del fin y no sobra;
- fuera de temporada no se pide nada hasta que empiece la siguiente, que se compra con su propia venta.

Las líneas de todo el año siguen exactamente igual que en la 0.37. Además, la pantalla explica la regla del diente de sierra (bajar de 6 a 3 sin pedir y entonces reponer a 6), que ya funciona así, y una prueba la fija.

## 2. Modelo de datos

### 2.1 Qué se lee (sin tablas nuevas)

1. **Venta para detectar la temporada.** Sale de la demanda por defecto del Flujo (`f.proyeccion.meses[i].demanda`, la base «Decidido, o si no hay, propuesto»), que el servidor ya suma en `armarInsumos`.
   - Siempre la base por defecto, **también cuando se pide «Solo decididas»**. Si no, los meses de un año sin decidir saldrían en 0 y falsearían la curva.
   - Es la venta proyectada, que es la curva de M6 (por agrupación de estacionalidad) por el volumen de M7: «la curva de venta» de la que habla Javier. No se lee venta histórica (decisión 550; la alternativa está en §11).
2. **Temporadas globales.** El servidor lee `flujo_parametros.temporadas` con `leerTemporadasFlujo` (`src/lib/flujo/consultas.ts`, la lectura liviana que ya usa M12) y la normaliza con `temporadasDeVersion` (si no hay fila, `TEMPORADAS_DEFECTO`). Las usa para dos cosas:
   - **detectar** la temporada (verano y invierno globales, R30);
   - fijar el **mes de inicio** de cada temporada, que es cuando una línea vuelve a comprarse (R32).

   Solo se leen: Necesidades no escribe ahí. Por eso no cambia ninguna huella ni ningún reparto de M12.

### 2.2 Por qué el fin de temporada es un parámetro propio de Necesidades y no el global

Javier fija el verano en abril y el invierno en septiembre. Las temporadas globales dicen que el verano va hasta marzo. **No se toca el global**, por tres razones:

1. **Son dos conceptos distintos.**
   - La temporada global es **cuándo se vende** una temporada. La usan los repartos de M12 por temporada y la detección de esta ficha.
   - El fin de Necesidades es **hasta cuándo debe durar el stock** de una línea de temporada: el mes en que debe quedar agotada.

   El de invierno coincide (septiembre). El de verano cae un mes después (abril), y es lo que Javier pide: lo que se vende en abril es la cola del verano.
2. **Cambiar el global rompe M12 y las cachés.** `PUT /api/flujo/parametros` con otras temporadas deja obsoletos todos los repartos aprobados de M12 (`huella_config`). Además, `flujo_huella_base()` incluye `max(updated_at)` de `flujo_parametros`, así que el cambio tira las cachés de Flujo, Huecos, Compras, Inicio y Precios objetivo (08l §2.3, punto 1).
3. **Historial.** `necesidades_parametros` ya es versionada (decisión 513). El fin de temporada queda con autor, fecha y nota, como los demás predeterminados.

### 2.3 Migración `08L2`: tres columnas en `necesidades_parametros`

| Columna nueva | Tipo | Nulo | Por defecto | Check | Para qué |
|---|---|---|---|---|---|
| `fin_verano` | `smallint` | no | `4` | `between 1 and 12` | Mes en que el verano se agota (abril) |
| `fin_invierno` | `smallint` | no | `9` | `between 1 and 12` | Mes en que el invierno se agota (septiembre) |
| `umbral_temporada` | `numeric(3,1)` | no | `2.0` | `between 1.2 and 5.0` | Cuántas veces más debe vender por mes en su temporada una línea para ser «de temporada» (R31) |

- **`alter table … add column if not exists … not null default …`**, idempotente. Los `check` van con nombre propio y se agregan dentro de un bloque `do` que primero mira `pg_constraint`, para que la migración se pueda correr dos veces.
- **Las filas existentes** (versión 1, la semilla, y las que se hayan guardado) quedan con 4, 9 y 2.0. Es lo que Javier pidió, así que no hace falta una versión nueva.
- **Inmutabilidad intacta.**
  - Agregar una columna con un default constante es un cambio de catálogo: no reescribe filas ni dispara el trigger por fila.
  - El trigger `tg_necesidades_parametros_inmutable` compara `to_jsonb(new) - 'perfil_id'` con `to_jsonb(old) - 'perfil_id'`, así que cubre solo las columnas nuevas, sin tocarlo.
  - El humo comprueba que un `update` de `fin_verano` falla.
- **`create or replace function guardar_parametros_necesidades`**, con la misma firma (`integer, jsonb, jsonb`):
  - lee `fin_verano`, `fin_invierno` y `umbral_temporada` de `p_parametros`. **Si falta una clave, toma el valor de la vigente** (`coalesce`), para que un navegador con el bundle viejo durante el despliegue guarde sin borrar lo nuevo;
  - redondea el umbral a un decimal;
  - compara los **nueve** valores para devolver `sin_cambios`, e inserta los nueve.

  El `comment on function` se actualiza. Los privilegios no cambian: `execute` solo para `service_role`, y se repiten el `revoke` y el `grant` por si acaso.
- **Sin cambios** en RLS, grants de la tabla, `flujo_huella_base()` ni la época de maestros. La tabla sigue fuera de toda huella.
- **Archivos:** `supabase/migrations/00NN_necesidades_temporada.sql` (marcador `08L2`), `scripts/humo-00NN.sql` y el `insert` final en `migraciones_aplicadas`. Se aplica con el MCP de Supabase **solo a `vector-two`**, nunca a `lukers-compras`. Después se regeneran los tipos en `src/lib/supabase/database.types.ts`.
- **Inocua:** no hay backfill ni datos nuevos, y no se toca ninguna otra tabla.

### 2.4 Diagrama

```
  FlujoCalculado (caché por huella)            flujo_parametros.temporadas (solo lectura; defecto oct–mar / abr–sep)
        |                                                   |
  armarInsumos (base pedida)  ──►  filas (sin cambios)      |
        |                                                   |
  demanda por defecto, sumada por GML,  ◄───────────────────+   (verano / invierno globales)
  12 meses k'+1 … k'+12
        |
  temporada_gml[gml_id] = { v, i, mv, mi }      temporadas (inicio de cada una)
        |                                                   |
        +----------- GET /api/necesidades (+ 2 campos) -----+
                                   |
      navegador: clasificar (umbral) → corrección de sesión → { inicio, fin } por fila
                                   |
      calcularNecesidad (R1–R13 + R32–R37) → tabla · KPIs · panel · Excel (con fórmulas de temporada)

  necesidades_parametros (+ fin_verano, fin_invierno, umbral_temporada)  ◄── PUT /api/necesidades/parametros
```

## 3. Contratos de API

Las reglas de la casa siguen como en la 08l §3: guard al principio, `supabaseAdmin()` solo en el servicio, zod v4, `{ data }` con `ok`, `{ error, codigo }`, `force-dynamic` y `no-store`. **No hay rutas nuevas** y los guards no cambian.

### 3.1 `GET /api/necesidades` (guard `requireUser`), dos campos nuevos en `NecesidadesApi`

```ts
{
  ...lo de la 08l,
  /** Temporadas globales vigentes (flujo_parametros o TEMPORADAS_DEFECTO): detección e inicio de cada temporada. */
  temporadas: TemporadasConfig,                       // { verano: { desde_mes, hasta_mes }, invierno: { … } }
  /**
   * Por GML (todas sus agrupaciones de marca, equivalencias y tiendas), con la demanda POR DEFECTO de k'+1 … k'+min(12, n):
   * v / i = venta sumada de los meses que caen en verano / invierno globales; mv / mi = cuántos de esos meses hay.
   * Solo los GML que aparecen en `filas`. No depende de `base`.
   */
  temporada_gml: Record<string, { v: number; i: number; mv: number; mi: number }>,
}
```

- **`predeterminados`** (`PredeterminadosApi`) suma `fin_verano`, `fin_invierno` y `umbral_temporada`.
- **`FilaEntradaApi` no cambia.** La detección es por GML y viaja una sola vez en `temporada_gml`.
- **Cálculo en el servidor.** Las sumas salen de los insumos de la base por defecto, que ya están en la caché junto al `FlujoCalculado` (`insumosPorFlujo`). Se calculan en cada petición, porque `temporadas` se lee en cada una y es una sola fila; el costo es lineal en las filas.
  - Con «Solo decididas», el servidor arma (o toma de la caché) también los insumos por defecto. Hoy ya los calcula para el cuadre de R18, así que no hay lectura extra.
  - **Sin `extenderDemanda`:** con menos de 12 meses se usan solo los meses que hay (R30).
- **Si `leerTemporadasFlujo` falla:** se usa `TEMPORADAS_DEFECTO` y el error queda en el log del servidor. No se corta la respuesta.
- **Tamaño:** cuatro números por GML, unos pocos KB. El tope de 0.8 MB de la 08l no se mueve.
- **Errores:** los mismos de la 08l §3.1.
- **Comprador:** recibe los dos campos (son cifras que el Flujo ya muestra, decisión 99).

### 3.2 Parámetros de cálculo (navegador, en la URL)

Se suman a `parametrosCalculoSchema` (`src/lib/necesidades/esquemas.ts`) y a `PARAMETROS_QUE_NUNCA_VIAJAN` (o se excluyen en `aNecesidades`).

| Parámetro | Esquema | Si falta o es inválido |
|---|---|---|
| `agotar` | solo `"0"` apaga (como `sin_oc`) | encendido |
| `fin_ver` | `z.coerce.number().int().min(1).max(12).optional()` | predeterminado, con el aviso de la 08l si era inválido |
| `fin_inv` | ídem | ídem |
| `umbral_temp` | `z.coerce.number().min(1.2).max(5).optional()`, con un decimal como máximo | ídem |
| `temp` | lista separada por comas de `verano`, `invierno` y `todo`. Es un **filtro de vista** y no cambia el cálculo | sin filtro |

- **No hay refines cruzados.** Cualquier combinación de fines tiene un comportamiento definido (R32), incluso que un fin caiga justo antes del inicio de su temporada (ahí no hay meses fuera de temporada).
- **Nombres de los mensajes de campo inválido:** «El verano se agota en», «El invierno se agota en» y «Umbral de temporada».

### 3.3 `GET /api/necesidades/parametros` (guard `requireUser`)

`vigente` e `historial` suman los tres campos. La lista de campos permitidos por rol no cambia: son valores, no autores.

### 3.4 `PUT /api/necesidades/parametros` (guard `requirePlanner`)

`guardarParametrosNecesidadesSchema` suma tres campos **opcionales**:

```ts
fin_verano: z.number().int().min(1).max(12).optional(),
fin_invierno: z.number().int().min(1).max(12).optional(),
umbral_temporada: z.number().min(1.2).max(5).optional(),   // + un decimal, como objetivo
```

- **Si faltan, se conservan los de la vigente** (la función hace el `coalesce`, §2.3). Así, un cuerpo de la 0.37 sigue siendo válido.
- Sigue siendo `strictObject`: `agotar`, `temp` o la corrección de temporada en el cuerpo dan 400.
- Las respuestas y los errores son los de la 08l §3.4.

## 4. Pantallas

Los permisos de la 08l §4.1 no cambian: los cuatro roles ven todo lo nuevo y solo admin, planner y gerente guardan predeterminados.

### 4.1 Barra de parámetros: bloque «Líneas de temporada»

Un `<details>` nuevo, cerrado por defecto, después de «Base de venta». Su `summary` resume el estado: «Líneas de temporada: se agotan (verano en abr, invierno en sep)», o «Líneas de temporada: sin agotar» si el interruptor está apagado.

| Control | Componente | Valores | URL |
|---|---|---|---|
| Agotar las líneas de temporada | `Switch` | encendido siempre al abrir (no se guarda, como el interruptor de compras sin OC) | `agotar=0` solo apagado |
| El verano se agota en | `select` de mes (ene … dic) | predeterminado abr | `fin_ver` |
| El invierno se agota en | `select` de mes | predeterminado sep | `fin_inv` |
| Una línea es de temporada si vende por mes al menos … veces más en su temporada | campo numérico (paso 0.1, de 1.2 a 5.0) con botones 1.5, 2 y 3 | predeterminado 2.0 | `umbral_temp` |

- **Texto fijo debajo, en gris:** «Vuelven a comprarse desde el inicio de su temporada: verano en {oct}, invierno en {abr}. Esos meses vienen de Parámetros del Flujo». Los meses salen de `temporadas`.
- **Recálculo instantáneo,** igual que los demás parámetros: todo corre en el navegador. Los campos numéricos esperan 300 ms (debounce).
- **«Guardar como predeterminados»** guarda también los dos fines y el umbral, y el modal los muestra. «Volver a los predeterminados» también los repone.
- Con el interruptor apagado, los tres controles quedan deshabilitados, con el texto «Las líneas de temporada se calculan como las de todo el año».

### 4.2 Explicación del diente de sierra (punto 4 de Javier)

- **`AYUDA_REPOSICION`** cambia a: «Si el IMI del mes queda por debajo de este valor (estrictamente menor), se sugiere una llegada en ese mes para volver al objetivo. Entre una llegada y la siguiente no se pide nada: el IMI baja desde el objetivo hasta este punto y recién ahí se vuelve a comprar. Puede ser igual al objetivo: entonces se repone cada vez que baja.»
- **Línea gris debajo de la barra,** calculada con los parámetros vigentes (`textoCiclo(objetivo, reposicion)` en `vista.ts`):
  - con 6.0 y 3.0: «Con venta pareja, una línea pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6»;
  - con objetivo igual a la reposición: «Con venta pareja, una línea pide todos los meses»;
  - con un objetivo decimal, por ejemplo 6.5 y 3.0: «… cada 4 meses: 6.5 → 5.5 → 4.5 → 3.5 → se pide → 6.5».

  El período es `p = ⌊objetivo − reposición + EPS⌋ + 1` (R40). La cadena muestra `objetivo − k` para `k = 0 … p − 1`, con un decimal si el objetivo no es entero.
- **En las líneas de temporada,** la misma ayuda agrega: «Las líneas de temporada siguen la misma regla, pero en el último tramo solo se pide lo que falta hasta el fin».

### 4.3 KPIs

Las cinco tarjetas de la 08l siguen igual. Cambian dos detalles:

- **Total sugerido** suma una línea debajo, solo si el interruptor está encendido y hay líneas de temporada visibles: «Sin agotar las líneas de temporada serían N u más». `N` es el total calculado con el interruptor apagado menos el total actual, sobre las mismas filas filtradas (R44). Si `N` es 0, no se muestra.
- **En quiebre sin solución** usa el quiebre de R37: los meses fuera de temporada, o en que el stock alcanza hasta el fin, no cuentan.

### 4.4 Tabla principal

- **Columna nueva «Temporada»,** después de «Decisión {año}», con un `Badge` de texto:
  - «Verano» (tono informativo) e «Invierno» (tono informativo, con otra trama);
  - «Todo el año», en gris;
  - una marca «cambiada» si tiene corrección de sesión (§4.6).

  El texto `sr-only` dice el motivo. Por ejemplo: «Verano: vende 2.6 veces más por mes en oct–mar que en abr–sep; se agota en abr». Para una de todo el año: «Todo el año: vende parejo (1.3 veces)», o «Todo el año: sin venta para deducirla».
- **Celdas de mes en las líneas de temporada.** Mandan sobre la banda de la 08l §4.5.1 (R38):

| Estado | Cuándo | Cómo se ve | `sr-only` |
|---|---|---|---|
| Fuera de temporada | el mes no es de su temporada | sin color ni glifo, IMI en gris y el texto «fuera de temp.». Si queda stock, «sobra N u» | «Fuera de temporada: no se compra. Quedan N u» |
| Cubre hasta el fin | en temporada, el IMI de cierre está bajo la reposición, pero el stock y las llegadas alcanzan hasta el fin | sin color de alerta, glifo `◆` y el texto «cubre hasta abr» | «IMI 1.4, pero el stock alcanza hasta abr: no se pide» |
| Sugerida recortada | la sugerida quedó en lo que falta hasta el fin (R35) | la sugerida en negrita con «hasta abr» debajo | «Llegan 450 u, lo que falta hasta abr (para volver a 6.0 harían falta 1,800 u)» |
| Las demás | — | como en la 08l | como en la 08l |

- **Leyenda de bandas:** suma «fuera de temporada» y «◆ cubre hasta el fin» solo si hay alguna línea de temporada visible.
- **Filtro «Temporada»:** `ChipsMultiples` con Verano, Invierno y Todo el año, dentro del `<details>` «Filtros». URL `temp`. Respeta la corrección de sesión.
- **«Agrupar por»** suma la opción **Temporada** (`NIVELES_AGRUPACION`), con el orden Verano, Invierno, Todo el año.
- Las columnas «Llegadas registradas», «Venta», «Total sugerido» y «N.º de llegadas» no cambian de definición.

### 4.5 Celular (375 px)

- La tarjeta de cada GMLam suma el chip de temporada y, si es de temporada, «se agota en abr».
- Los meses con sugerida recortada llevan «(hasta abr)».
- El bloque «Líneas de temporada» de la barra va dentro del `<details>` de parámetros.

### 4.6 Panel del flujo de una GMLam

- **Encabezado:** una línea nueva:
  - «Temporada: Verano (deducida: vende 2.6 veces más por mes en oct–mar que en abr–sep). Se agota en abr y vuelve a comprarse desde oct.»
  - Para una de todo el año: «Temporada: Todo el año (vende parejo: 1.3 veces)». Si se aplica, «sin venta para deducirla» o «sin meses de las dos temporadas en el horizonte».
- **Corrección de sesión** (decisión 555): un `select` «Tratar como» con Deducida (la de arriba), Verano, Invierno y Todo el año.
  - Se guarda en `sessionStorage` (`necesidades:temporadas:<perfil_id>`, por `gml_id`), igual que los ajustes (decisión 524). Nunca viaja al servidor.
  - Aplica a **todas las agrupaciones de marca de esa línea**, y el panel lo dice: «Cambia esta línea en todas sus agrupaciones de marca, solo en esta pestaña».
  - «Quitar ajustes» borra también la corrección de temporada de esa GML.
  - La fila de la tabla muestra «cambiada» junto al chip.
- **Tabla del flujo:**
  - las columnas fuera de temporada llevan una cabecera gris «fuera de temporada», como «antes de la ventana»;
  - fila nueva **«Falta hasta el fin»**, solo en líneas de temporada y solo en los meses de temporada: el tope de R33;
  - la fila «Stock final» del mes de fin lleva la marca «fin de temporada».
- **Nota de cálculo** (una línea por mes con algo que decir, IMI base con dos decimales; la frase de quiebre de la 08l sigue igual):
  - recorte: «Ene: IMI 2.00 < 3.0 → para volver a 6.0 harían falta 1,800 u, pero la línea es de verano y se agota en abr: se sugieren 450 u, lo que falta hasta el fin.»
  - cubre: «Feb: IMI 2.78 < 3.0, pero el stock y las llegadas alcanzan hasta abr: no se pide.»
  - fuera: un resumen por tramo, «May a sep: fuera de temporada, no se pide. Quedan sin cubrir 210 u de venta proyectada.» (R36).
  - fin fuera de lo que se ve: si el fin cae después de la última columna del panel, «(el fin, abr-28, queda fuera de las columnas del panel; la cuenta usa la venta extendida)».
  - punto ciego cerrado (R34): «Abr: no queda venta después del fin, pero la venta de abr no estaba cubierta: se sugieren 200 u.»
- **Pie del panel:** suma la línea de §4.2 sobre el diente de sierra.

### 4.7 Excel

Las cuatro hojas de la 08l, con estos cambios. Las fórmulas siguen sin dividir dentro de `AND` u `OR` y cada celda lleva su valor en caché (decisión 523).

**Resumen.** Nombres definidos nuevos:

| Nombre | Celda | Editable | Contenido |
|---|---|---|---|
| `AgotarOn` | 1 o 0 | sí (amarilla) | el interruptor |
| `FinVerano`, `FinInvierno` | mes 1 a 12 | sí (amarillas) | los fines |
| `InicioVerano`, `InicioInvierno` | mes 1 a 12 | no | `temporadas.*.desde_mes`, con la nota «se cambian en Parámetros del Flujo» |

- La tabla suma la columna **«Temporada»**, como fórmula a la celda de temporada del bloque en Flujo: `IF(T=1,"Verano",IF(T=2,"Invierno","Todo el año"))`. Son textos constantes del sistema, no datos.
- La nota de la hoja suma: «Las líneas de temporada se agotan en FinVerano y FinInvierno. Para tratar una línea de otra forma, cambia su código en la hoja Flujo (0 todo el año, 1 verano, 2 invierno)». El umbral no está en el libro: la detección ya viene hecha.

**Flujo.**

- **Cabecera:** una fila oculta más, **«Mes»** (el número de mes calendario de cada columna, como valor), debajo de la del índice `i`.
- **Venta extendida a 12 columnas** después de H (antes, 3), para que la cuenta llegue al fin aunque caiga hasta 11 meses después.

Cada bloque queda así. Las filas nuevas están en negrita en la tabla y las marcadas «oculta» van con `hidden`:

| Fila | Columnas | Fórmula (columna `j`; `P` = columna anterior, `S` = columna siguiente) |
|---|---|---|
| Stock inicial … Venta | como en la 08l | Venta suma las 12 columnas extendidas, como valores |
| Base, Venta prom. 3 m | como en la 08l | sin cambios |
| **Temporada** (celdas sueltas) | C, D, E y F de la fila | `C` = código `T` (amarilla: 0 todo el año, 1 verano, 2 invierno, con el valor de la pantalla, corrección de sesión incluida); `D` = `Est` = `IF(AND(AgotarOn=1,OR(C=1,C=2)),1,0)`; `E` = `FinT` = `IF(C=2,FinInvierno,FinVerano)`; `F` = `IniT` = `IF(C=2,InicioInvierno,InicioVerano)` |
| **En temporada** (oculta) | 0 … n−1 | `IF($D=0,1,IF(MOD(Mes−$F,12)<=MOD($E−$F,12),1,0))` |
| **Meses al fin** (oculta) | 0 … n+11 | `MOD($E−Mes,12)` |
| **Neto acumulado** (oculta) | 0 … n+11 | en `j = 0`: `ConOC+SinOC*SinOcOn+IC+Ajuste−Venta`; en `0 < j < n`: `P + ConOC+SinOC*SinOcOn+IC+Ajuste−Venta`; en las extendidas: `P − Venta` |
| **Mín. neto al fin** (oculta) | 0 … n+11, **de derecha a izquierda** | en la última extendida: `=Neto`; en las demás: `IF(MesesAlFin=0,Neto,MIN(Neto,S))` |
| **Falta hasta el fin** | 0 … n−1 | `IF($D=1,MAX(0,Neto−MinNeto−Base),0)` |
| Sugerida | 0 … n−1 | ver abajo |
| Stock final, IMI | como en la 08l | sin cambios |
| **Estado** | 0 … n−1 | `IF($D=0,"",IF(EnTemp=0,"fuera de temporada",IF(AND(Neto−MinNeto−StockFin<0.5,OR(AND(VP3>0,StockFin<(Reposicion-1E-9)*VP3),AND(VP3<=0,StockFin<=0))),"cubre hasta el fin","")))` |
| Quiebre | 0 … n−1 | ver abajo |

**Sugerida.** Para una línea de todo el año (`$D = 0`, `EnTemp = 1`), se reduce exactamente a la fórmula de la 08l:

```
=IF(AND(i>=iPrimer, i>=iDesde, i<=iHasta, EnTemp=1),
    IF(OR(AND(VP3>0, Base<(Reposicion-1E-9)*VP3), AND($D=1, VP3<=0, Base<0)),
       IF($D=1,
          MIN(MAX(0, ROUND(Objetivo*VP3-Base+1E-9, 0)), ROUND(Falta+1E-9, 0)),
          MAX(0, ROUND(Objetivo*VP3-Base+1E-9, 0))),
       0),
    0)
```

**Quiebre.** También coincide con el de la 08l cuando `$D = 0`:

```
=IF(AND(i>=iDesde, i<iPrimer, EnTemp=1,
        OR(AND(VP3>0, Base<(Reposicion-1E-9)*VP3), AND($D=1, VP3<=0, Base<0)),
        OR($D=0, ROUND(Falta+1E-9,0)>0)), "Quiebre", "")
```

- **Por qué de derecha a izquierda y sin `INDEX(…):INDEX(…)`.** El mínimo hasta el fin cubre un rango que cambia por columna. La recursión «si este mes es el fin, me quedo con el mío; si no, con el menor entre el mío y el del mes siguiente» da el mismo resultado con referencias fijas. Así se evitan `OFFSET` (volátil) y los rangos dinámicos, y el evaluador de las pruebas solo necesita `MIN`, `MOD` e `IF` encadenados.
- **Sin divisiones nuevas:** ninguna condición divide, y `MOD` con divisor 12 nunca da error.
- **Evaluador de las pruebas** (`tests/necesidades.excel.evaluador.ts`): suma `MIN` y `MOD`, con el `MOD` de Excel (el resultado toma el signo del divisor: `MOD(-3,12) = 9`). JavaScript da `-3 % 12 = -3`, así que `calculo.ts` usa `((x % 12) + 12) % 12`.
- **Tamaño:** cada bloque suma cinco filas visibles u ocultas más la de Temporada, y cada fila extendida nueve columnas. Ver el riesgo 4 en §10.

**Por agrupación y Llegadas:** sin cambios.

## 5. Reglas de negocio

Notación de la 08l §5.1: `j = 0 … n−1` son las columnas de `k′+1` en adelante, `EPS = 1e-9` e `iPrimerEf = max(iPrimer, iDesde)`. Las nuevas pruebas de cálculo siguen en `tests/necesidades.calculo.test.ts` (C-11 en adelante, I-7 en adelante).

### 5.1 Cambios de firma (puros, sin E/S)

```ts
// src/lib/necesidades/calculo.ts
EntradaNecesidad = {
  ...lo de la 08l,
  venta_extra: readonly number[];                       // 3 a 12 meses después de H (antes, tupla de 3); la vista pasa 12
  temporada?: { inicio: number; fin: number } | null;   // meses 1–12; ausente o null = todo el año (o «Agotar» apagado)
};
ParametrosNecesidad = { ...lo de la 08l, mes0?: number };   // mes calendario (1–12) de la columna 0; obligatorio con temporada
ResultadoNecesidad = {
  ...lo de la 08l,
  en_temporada: boolean[];        // todo true sin temporada
  tope: (number | null)[];        // R33; null sin temporada o fuera de temporada
  recortada: number[];            // índices con sugerida = tope < cantidad de R5
  cubre_fin: boolean[];           // R38
  fin: (number | null)[];         // índice F(j) del mes de fin; null sin temporada
  fuera_sin_cubrir: number;       // R36, solo dentro de la ventana
};

// src/lib/necesidades/temporada.ts (NUEVO, puro)
clasificarTemporada(s: { v; i; mv; mi }, umbral: number): { temporada: "verano" | "invierno" | "todo";
  motivo: "deducida" | "pareja" | "sin_venta" | "sin_meses"; veces: number | "inf" | null }
rangoNecesidades(t: "verano" | "invierno", temporadas: TemporadasConfig, fines: { fin_verano; fin_invierno }): { inicio: number; fin: number }
mod12(x: number): number                                // ((x % 12) + 12) % 12
textoCiclo(objetivo: number, reposicion: number): string   // §4.2 (puede vivir en vista.ts)
```

- **`entradaDeFila`** (`vista.ts`) pasa `venta_extra = extenderDemanda(f.venta, true).slice(n)` (12 valores). Sus 3 primeros son exactamente `f.venta_extra`, la misma función que usó el servidor (prueba V-9).
- **`entradaDeFila`** también arma `temporada` según la corrección de sesión, la clasificación con el umbral y el interruptor `agotar`.

### 5.2 Reglas nuevas (R30 a R44)

**R30 · Sumas para detectar, en el servidor.** Para cada `gml_id` presente en `filas`:

- `W` = los meses `k′+1 … k′+min(12, n)`, sin extender.
- `v` = Σ de la demanda por defecto de **todas** las filas del Flujo de ese GML (todas las agrupaciones de marca, equivalencias y filas de tienda; las `sin_curva` aportan 0) en los meses de `W` cuyo mes calendario es de verano según `temporadas`.
- `i` = lo mismo para invierno.
- `mv` y `mi` = cuántos meses de `W` caen en cada una.

No depende de `base`. *N-7: dos GMLam del mismo GML con agrupaciones distintas dan una sola entrada sumada; «Solo decididas» da las mismas sumas que la base por defecto; con 9 meses, `mv + mi = 9`.*

**R31 · Clasificación, en el navegador, sin dividir.** Con `U` = umbral (de 1.2 a 5.0):

1. Si `mv = 0` o `mi = 0`: **todo el año**, motivo `sin_meses` (horizonte corto).
2. Si `v ≤ 0` y `i ≤ 0`: **todo el año**, motivo `sin_venta`.
3. Si `v × mi ≥ U × i × mv`: **verano** (vende por mes al menos `U` veces más en verano).
4. Si `i × mv ≥ U × v × mi`: **invierno**.
5. Si no: **todo el año**, motivo `pareja`.

- Como `U > 1`, 3 y 4 no pueden cumplirse a la vez con venta positiva.
- **`veces`** (solo para mostrar) = `(v/mv) / (i/mi)` para verano o pareja, y la inversa para invierno, con un decimal. Si el denominador es 0, `"inf"` («solo vende en verano»). Con `sin_venta` o `sin_meses`, `null`.
- La normalización por meses hace que unas temporadas globales de largo distinto (por ejemplo, 5 y 7 meses) no inclinen la balanza.

*D-1 a D-8 en `tests/necesidades.temporada.test.ts`: venta 6×500 contra 6×100, verano (veces 5.0); 6×300 contra 6×200, todo el año, y verano con U = 1.4; 6×50 contra 6×200, invierno; exactamente 2.0, verano (es ≥); `i = 0` con `v > 0`, verano, `"inf"` y sin `NaN`; todo en 0, `sin_venta`; 5 meses solo de verano, `sin_meses`; temporadas de 5 y 7 meses con la misma venta mensual, todo el año.*

**R32 · Meses de temporada y fin.** Para una fila con `temporada = { inicio, fin }`, sea `mes(j) = mod12(mes0 − 1 + j) + 1`. Entonces:

- `en_temporada(j) ⇔ mod12(mes(j) − inicio) ≤ mod12(fin − inicio)`;
- `d(j) = mod12(fin − mes(j))`, los meses que faltan para el fin (0 en el mes de fin);
- `F(j) = j + d(j)`, el índice del fin de su tramo. Siempre `F(j) ≤ j + 11 ≤ n + 10`, dentro de la venta extendida de 12 meses.

**Valores:**

- **`inicio`** es `temporadas.{verano|invierno}.desde_mes` (verano 10 e invierno 4 por defecto). **`fin`** es `fin_verano` o `fin_invierno` (4 y 9 por defecto).
- Con los valores por defecto, el verano está en temporada de **oct a abr** (fuera, de may a sep) y el invierno de **abr a sep** (fuera, de oct a mar).
- **El mes de fin está en temporada:** se vende en abril y el stock debe quedar cerca de 0 **al cierre** de abril.
- Si `fin = inicio − 1`, todos los meses quedan en temporada (no hay meses fuera) y el tope sigue valiendo.

Sin temporada, `en_temporada` vale siempre `true` y no hay `F`. *C-12.*

**R33 · Lo que falta hasta el fin (el tope).** Sean `e(t) = llegadas(t) + reposicion_ic(t) + ajuste(t)` para `t < n` y `e(t) = 0` para `n ≤ t < n + 12`. Entonces:

- `N(t) = Σ_{u ≤ t} (e(u) − v(u))`: el neto acumulado **sin sugeridas**, que no depende de la cadena de stock;
- `M(j) = min_{t ∈ [j, F(j)]} N(t)`, calculado de derecha a izquierda: `M(n+11) = N(n+11)`, y `M(t) = N(t)` si `d(t) = 0`; si no, `M(t) = min(N(t), M(t+1))`;
- `falta(j) = max(0, N(j) − M(j) − base(j))`;
- `tope(j) = ⌊falta(j) + 0.5 + EPS⌋`. Solo existe en meses de temporada; fuera de ella, o sin temporada, es `null`.

**Lectura:** `falta(j)` es lo mínimo que tiene que llegar en `j` para que el stock no quede negativo en ningún mes desde `j` hasta el fin, contando el stock, las llegadas registradas, la reposición intercompany y los ajustes de los meses siguientes, y suponiendo que no llega nada más sugerido.

- **No se usa «venta hasta el fin menos stock y llegadas»,** porque fallaría con una llegada tardía: daría 0 y dejaría un quiebre antes de que llegue (el fixture F-T2, «puente», lo fija).
- **La venta posterior a H** sale de la venta extendida (R2). *C-13 y C-14.*

**R34 · Disparo de una línea de temporada.** Hay sugerida en `j` si se cumplen las tres condiciones:

- `iPrimerEf ≤ j ≤ iHasta`;
- `en_temporada(j)`;
- `bajo(j) ∨ (venta3(j) ≤ 0 ∧ base(j) < 0)`, con `bajo(j)` = la condición de R4 sin dividir.

La segunda rama cierra, **solo para líneas de temporada**, el punto ciego de R11 en el mes de fin. Si después del fin no queda venta proyectada (`venta3 = 0`), la venta del propio mes de fin se cubre igual. Para las líneas de todo el año, R4 y R11 siguen tal cual. *C-15.*

**R35 · Cuánto.** Con temporada y disparo: `sugerida(j) = min(cantidad de R5, tope(j))`. Si `tope(j) = 0` («ya alcanza»), la sugerida es 0. Si el tope gana, el mes va en `recortada`. Sin temporada, R5 sin cambios.

**Consecuencias:**

- la sugerida nunca es mayor que la de la regla del IMI;
- tras una sugerida recortada, el stock baja hasta cerca de 0 al llegar al fin, con un margen de ±0.5 u.

*C-12 a C-16, I-8.*

**R36 · Fuera de temporada.** En `j` con `en_temporada(j) = false`:

- no hay sugerida, aunque el IMI esté bajo;
- no hay quiebre;
- la celda muestra «fuera de temporada» (R38).

La venta proyectada de esos meses que el stock no cubre se pierde a propósito (piso en 0, R6). Se informa como `fuera_sin_cubrir = Σ max(0, −base(j))` sobre los meses fuera de temporada dentro de `[iDesde, iHasta]`, en el panel y en el `sr-only` de la fila. **No es un KPI.**

- **La siguiente temporada** se compra con su propia venta: la primera llegada posible cae en el mes de inicio (oct el verano, abr el invierno), y R3 deja que esa llegada cubra la venta del mismo mes.
- **El pedido se emite antes,** según el plazo de cada proveedor. Esta pantalla no lo modela, más allá del «Primer mes en que se puede sugerir». *C-12 y C-16.*

**R37 · Quiebre sin solución (refina R12).** El mes `j` está en quiebre si se cumplen las cuatro condiciones:

- `iDesde ≤ j < iPrimerEf`;
- `en_temporada(j)`;
- la condición de disparo de R34 (o la de R4 sin temporada);
- **sin temporada o `tope(j) > 0`**.

Una línea de temporada bajo la reposición cuyo stock alcanza hasta el fin no está en quiebre. Para las de todo el año, R12 sin cambios. *C-15.*

**R38 · Estados de celda y banda.** Para una fila con temporada, en este orden:

1. Si `en_temporada(j) = false`: **«fuera de temporada»**, sin banda de color (con «sobra N u» si `stock_fin(j) > 0`).
2. Si `cubre_fin(j)`: **«cubre hasta {mes de F(j)}»**, sin color de alerta y con glifo `◆`. Se cumple si:
   - la fila está en temporada;
   - el IMI de cierre está bajo la reposición (`stock_fin < (reposicion − EPS) × venta3`, o `venta3 ≤ 0` con `stock_fin ≤ 0`);
   - `N(j) − M(j) − stock_fin(j) < 0.5`.
3. Si no: la banda de la 08l (R21).

`bandaNecesidad` recibe el estado y devuelve las variantes nuevas. **El color nunca va solo:** lleva glifo, texto visible y `sr-only` (UX 4). *V-10.*

**R39 · Identidad con la 0.37.** Con `temporada` ausente o `null`, o con «Agotar» apagado, `calcularNecesidad` devuelve **exactamente** lo de la 0.37 en todos los campos de la 08l, y las fórmulas del Excel se reducen a las de la 08l. Las pruebas C-1 a C-10, I-1 a I-6 y X-1 a X-4 **pasan sin tocarlas**. *I-9: 1,000 casos aleatorios con semilla fija; `temporada: null` y `mes0` cualquiera dan el mismo resultado que sin esos campos.*

**R40 · Diente de sierra (punto 4 de Javier, sin cambio de cálculo).** Con venta constante `V > 0`, sin llegadas, con el stock inicial en `objetivo × V` y con `objetivo × V` entero, las sugeridas son periódicas, cada `p = ⌊objetivo − reposicion + EPS⌋ + 1` meses. Entre dos sugeridas no hay ninguna, y el IMI de cierre recorre `objetivo, objetivo − 1, …` sin bajar de la reposición.

- *C-11 (F-S): objetivo 6, reposición 3, stock 1,800 y venta 300. Pide 1,200 u en j3, j7 y j11; el IMI de cierre va 5, 4, 3, 6, 5, 4, 3, 6, …; j2 cierra en 3.0 exacto y no pide.*
- *I-7: la propiedad con objetivos y reposiciones al azar de un decimal y `V` múltiplo de 10.*
- *V-11: `textoCiclo` para 6/3, 6/6 y 6.5/3.*

**R41 · Corrección de sesión.**

- Vive en `sessionStorage` por perfil y por `gml_id` (`"verano" | "invierno" | "todo"`; la ausencia significa «deducida») y nunca viaja al servidor.
- Manda sobre la clasificación de R31 para todas las GMLam de ese GML.
- Con «Agotar» apagado, no tiene efecto.
- El Excel la refleja en el código `T` de cada bloque.

*V-12.*

**R42 · Parámetros.**

- Los predeterminados suman `fin_verano`, `fin_invierno` y `umbral_temporada`.
- El `PUT` sin esas claves conserva los de la vigente, y con las nueve iguales a la vigente responde `sin_cambios`.
- La URL los pisa (§3.2).
- `difiereDePredeterminados` y `sinLosPredeterminados` los incluyen; `agotar` y `temp` no se guardan.

*P-2, A-8 (con y sin las claves), A-9 (`agotar` en el cuerpo da 400) y el humo de la migración.*

**R43 · Excel fiel (extiende R28).**

- Con líneas de temporada, las fórmulas evaluadas dan lo mismo que `calcularNecesidad`: sugerida, stock final, quiebre y estado, con ±1 u en empates de redondeo.
- Cambiar en el libro `FinVerano`, `AgotarOn` o el código `T` de un bloque da lo mismo que recalcular en la pantalla con esos valores.
- Ningún error `#DIV/0!` ni `#VALUE!`.

*X-5 sobre F-T1 a F-T4; X-6 con `FinVerano = 3` y con `T = 0` en un bloque de verano; X-7 con `AgotarOn = 0`, igual a X-1.*

**R44 · Contrafactual del KPI.**

- `kpisDe` recibe además el total calculado con «Agotar» apagado sobre las mismas filas filtradas.
- La diferencia es 0 si no hay líneas de temporada visibles.
- Es ≥ 0 en los fixtures, pero **no es un invariante**: la cadena de stock cambia y un recorte temprano puede adelantar otra compra. Por eso la tarjeta dice «serían N u más» solo si `N > 0` y, si `N < 0`, «serían N u menos».

*V-13.*

### 5.3 Reglas de la 08l que cambian de texto

| Regla | Cambio |
|---|---|
| R2 | La API sigue enviando 3 meses de `venta_extra`; el navegador extiende a 12 con la misma función para el tope (R33) |
| R8 | El invariante de reposición vale para las filas sin temporada y para los meses de temporada sin recorte. Con recorte, vale I-8 |
| R11 | Su punto ciego se cierra solo para las líneas de temporada en meses de temporada (R34) |
| R12 | La reemplaza R37 (idéntica sin temporada) |
| R21 | La precede R38 en las líneas de temporada |
| R28 | Lo extiende R43 |

### 5.4 Fixtures sintéticos (cifras inventadas)

Viven en `tests/fixtures/necesidades.ts`. Salvo que se diga otra cosa, valen los mismos supuestos de la 08l §5.3:

- objetivo 6 y reposición 3;
- la ventana cubre todas las columnas, con `iPrimer = 0`;
- sin llegadas;
- temporadas globales por defecto, con fines 4 y 9.

Verano = `{ inicio: 10, fin: 4 }` e invierno = `{ inicio: 4, fin: 9 }`.

| Fixture | Entrada | Resultado esperado | Qué fija |
|---|---|---|---|
| **F-S** | todo el año; stock 1,800; venta 300 constante; 12 columnas | sugeridas de 1,200 en j3, j7 y j11; IMI de cierre 5, 4, 3, 6, …; total 3,600 en 3 llegadas | diente de sierra 6 → 3 (R40) |
| **F-T1** | verano; `mes0 = 1` (ene); stock 1,500; venta ene…dic = 600, 600, 450, 300, 60, 30, 30, 30, 60, 300, 450, 600 | **ene:** base 900, IMI base 2.0 → R5 1,800, tope 450 → **450** (recortada), cierra 1,350 (3.0). **feb a abr:** IMI bajo 3 pero «cubre hasta abr», sin sugerida; cierres 750, 300 y **0 en abr**. **may a sep:** fuera de temporada; `fuera_sin_cubrir` = 210. **oct:** base −300 → R5 3,600, tope 3,300 → **3,300** (recortada: todo oct a abr), cierra 3,000. **Total 3,750 en 2 llegadas.** Sin temporada (0.37): 1,800 + 1,560 + 1,950 = 5,310 en 3, con 1,200 u sobrando en ago | recorte, cubre, fuera, vuelta en oct (R32 a R36) |
| **F-T2** | verano; `mes0 = 1`; stock 600; venta 500, 500, 500, 500, 50, 50, 50, 50, 50, 200, 300, 400; **llegada con OC de 1,500 en mar** | **ene:** R5 2,900, tope **400** (puente hasta la llegada) → 400, cierra 500. **feb:** cierra 0 y «cubre hasta abr». **abr:** cierra **500** (sobrante inevitable de la llegada registrada). **may a sep:** fuera, «sobra» 450 → 250. **oct:** R5 2,350 < tope 2,650 → 2,350 (sin recorte). Con «venta hasta el fin menos stock y llegadas», feb quedaría en quiebre | mínimo acumulado, llegada tardía (R33) |
| **F-T3** | verano; `mes0 = 3` (mar); stock 500; venta mar…feb = 300, 400, 0, 0, 0, 0, 0, 100, 200, 300, 300, 300; `iPrimer = 1` | **mar:** IMI base 1.5 y tope 200 → **quiebre** (antes del primer mes y no alcanza hasta abr). **abr:** `venta3 = 0` y base −200 → **200** (punto ciego cerrado, R34), cierra 0. **may a sep:** fuera. **oct:** base −100, R5 1,700 < tope 1,900 → 1,700, cierra 1,600 (6.0). **ene:** base 800, R5 1,200, tope **200** (el fin, abr, cae después de H y usa la venta extendida: mar 300 y abr 400) → 200, cierra 1,000. **feb:** IMI 3.0 exacto, no pide | quiebre de R37, R34, fin más allá de H |
| **F-T4** | invierno; `mes0 = 12` (dic); 14 columnas; stock 100; venta 40, 40, 40, 60, 300, 500, 600, 600, 450, 200, 60, 40, 40, 40; ventana ene–jul (`iDesde = 1`, `iHasta = 7`); `iPrimer = 2` | **dic a mar:** fuera de temporada, sin sugerida ni quiebre, aunque ene muestre IMI 0.15; `fuera_sin_cubrir` = 80 (feb 20 + mar 60). **abr:** base −300, R5 3,700, tope **2,650** (abr a sep completo) → 2,650. **jul:** IMI 2.75, «cubre hasta sep». **sep:** cierra 0. `meses_quiebre = 0`. Total 2,650 en 1 llegada | ventana que abarca dos temporadas, invierno |
| **F-T5** | F-T1 con ajuste −300 en feb y reposición intercompany +200 en mar | ene: tope **550** (450 + 300 − 200) → 550 | ajuste e intercompany en el tope |
| **F-T6** | F-T1 con «Agotar» apagado, y F-T1 con `temporada: null` | igual a la 0.37 (5,310 en 3) | R39 |
| **F-T7** | F-T1 con `fin_verano = 3` | ene: tope **150** (ene a mar = 1,650, menos 1,500 de stock) → 150; cierra mar en 0; abr ya está fuera de temporada (sus 300 u quedan sin cubrir); oct: R5 3,600, tope 3,000 (oct a mar) → 3,000 | fin editable |
| **F-D1 … F-D8** | sumas de R31 | ver R31 | detección |
| **F-N7** | `FlujoCalculado` sintético: un GML con dos agrupaciones de marca, un GMLE con dos equivalencias, una fila por tienda y 9 meses de horizonte | `temporada_gml` suma todo por GML; con «Solo decididas», las mismas sumas; `mv + mi = 9` | R30 |

Las cifras de F-T1 a F-T5 están comprobadas a mano con R1 a R6 y R32 a R35. La prueba las fija exactas; si al construir alguna difiere por un redondeo, manda la regla y se corrige la tabla en §13.

### 5.5 Casos borde

| Caso | Qué pasa |
|---|---|
| La línea cruza el fin de temporada a mitad de la ventana | Antes del fin, recorte y «cubre»; desde el mes siguiente, fuera de temporada; desde el inicio, vuelve a comprar (F-T1) |
| La ventana abarca dos temporadas | Cada mes se evalúa con su `F(j)`. Los meses de la temporada siguiente dentro de la ventana compran con tope hasta **su** fin, aunque caiga después de «hasta» o de H (F-T3, F-T4) |
| El fin cae después de H | El tope usa la venta extendida (R2, hasta 12 meses). Con horizonte corto la venta cicla, como ya avisa `horizonte_corto` |
| Quiebre antes de la ventana | Igual que en la 08l (Q3): banda visible y sin conteo. En una línea de temporada, un mes fuera de temporada antes de la ventana muestra «fuera de temporada» |
| Primer mes posterior al inicio de temporada | Los meses de temporada antes del primer mes que no alcanzan hasta el fin son quiebre (R37). Si alcanzan, «cubre» |
| Venta cero en todo el horizonte | `sin_venta` en la detección → todo el año; el cálculo es el de la 08l |
| Venta cero después del fin y venta del mes de fin sin cubrir | Se cubre (R34, F-T3) |
| Stock sobrante al fin (llegadas registradas de más) | Sigue en los meses fuera de temporada como «sobra N u». No se compra hasta que el stock no alcance en la temporada siguiente |
| Ajuste manual | Entra en `e(t)`, así que mueve el tope de los meses anteriores (F-T5). Un ajuste negativo fuera de temporada solo baja el stock |
| Reposición intercompany | Igual que el ajuste, con su signo |
| Llegada registrada fuera de temporada | Suma al stock y lo arrastra a la temporada siguiente, donde baja la primera sugerida |
| «Solo decididas» | El cálculo usa la venta decidida; la detección, la venta por defecto (R30) |
| GMLE | Una GMLam con sus equivalencias; la temporada es la de su GML |
| Mismo GML con temporadas «reales» distintas por agrupación de marca | Se trata como uno solo (decisión 550). La corrección de sesión también es por GML |
| Un GML de todo el año en el que una equivalencia es de verano | La suma pondera: si el GML vende parejo, es todo el año |
| Horizonte corto sin meses de una temporada | `sin_meses` → todo el año, con el aviso «N líneas no tienen meses de las dos temporadas en el horizonte: se calculan como de todo el año» |
| Alguien cambia las temporadas en Parámetros del Flujo | Cambian la detección y el inicio, y también los repartos de M12 (que ya lo sabe). El fin de Necesidades no cambia |
| `fin = inicio − 1` (por ejemplo, el verano se agota en sep) | Toda la temporada en curso y sin meses fuera; el tope sigue apuntando a sep |
| `fin_verano = fin_invierno` | Válido; cada línea usa el suyo |
| La sugerida de inicio de temporada cubre toda la temporada | Pasa cuando `objetivo × venta3` es mayor que la venta que queda hasta el fin (F-T1, oct). Es lo esperado: la temporada dura menos que el objetivo. La nota lo dice |

## 6. Criterios de aceptación / hito de prueba

### 6.1 Antes de pedir el hito (QA, seguridad y pruebas)

- [ ] `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`, en verde.
- [ ] Las pruebas de la 08l (C-1 a C-10, I-1 a I-6, N-1 a N-6, V-1 a V-8, X-1 a X-4, A-1 a A-7, P-1 y E-1) pasan **sin tocar sus expectativas** (R39). Solo se permite adaptar la forma del fixture a la nueva firma.
- [ ] Pruebas nuevas:
  - `necesidades.calculo`: C-11 a C-16 e I-7 a I-9;
  - `necesidades.temporada`: D-1 a D-8;
  - `necesidades.insumos`: N-7;
  - `necesidades.vista`: V-9 a V-13;
  - `necesidades.parametros`: P-2;
  - `necesidades.esquemas`: los parámetros nuevos de la URL y del `PUT`;
  - `necesidades.api`: A-8 y A-9;
  - `necesidades.excel`: X-5 a X-7, con el evaluador ampliado (`MIN` y `MOD` de Excel).
- [ ] I-8, propiedad con 1,000 casos de temporada y semilla fija:
  - no hay sugerida en meses fuera de temporada;
  - `sugerida(j) ≤ cantidad de R5`;
  - si `tope(j) = 0`, `sugerida(j) = 0`;
  - tras cada sugerida recortada, el mínimo del camino sin piso desde `j` hasta `F(j)`, sin más sugeridas, está en `[−0.5 − EPS, 0.5 + EPS]`.
- [ ] I-6 (tiempo) sigue por debajo de 200 ms con 2,000 GMLam × 24 meses, **todas de temporada**.
- [ ] Migración `08L2` aplicada a `vector-two` (nunca a `lukers-compras`), con su humo en verde:
  - las tres columnas existen y las filas viejas quedan con 4, 9 y 2.0;
  - los `check` rechazan 0, 13, 1.1 y 5.1;
  - un `update` de `fin_verano` falla y el `truncate` sigue fallando;
  - la función devuelve `sin_cambios` con los nueve valores iguales y `guardada` si solo cambia el umbral;
  - sin las claves nuevas conserva las de la vigente;
  - `flujo_huella_base()` es la misma antes y después de guardar;
  - correr la migración dos veces no falla.
- [ ] Tipos regenerados en `src/lib/supabase/database.types.ts`.
- [ ] Medido en producción:
  - la respuesta crece menos de 50 KB;
  - el Excel con todas las GMLam se arma en menos de 15 s (si no, se aplica la mitigación del riesgo 4).
- [ ] `seguridad` (sonnet) sin hallazgos altos y `pruebas` (haiku) en VERDE o ÁMBAR justificado.
- [ ] **T0 de datos** (solo `select` sobre `vector-two`, nunca `lukers-compras`): cuántos GML salen Verano, Invierno y Todo el año con el umbral 2.0, y cuáles quedan cerca del borde (veces entre 1.6 y 2.4). Se entrega a Javier **fuera del repo**, para el paso 2 del hito.

### 6.2 Hito con Javier: sección **BI** de `docs/pruebas/cowork-checklist.md`

Se escribe con el formato de BF.

1. **Ayuda del diente de sierra.** Con 6.0 y 3.0, la barra dice «pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6». En una línea de todo el año con venta pareja, el panel muestra el ciclo: no pide en los meses en que el IMI baja de 6 a 3 y pide cuando cae bajo 3.
2. **Detección.**
   - La columna «Temporada» muestra Verano, Invierno o Todo el año, y el filtro y «Agrupar por Temporada» funcionan.
   - Javier revisa la lista de la T0 y dice si las líneas que conoce (por ejemplo, camisas manga corta) caen donde deben.
   - Si alguna no, prueba otro umbral (1.5, 3) y la corrección de sesión del panel.
3. **Camisas manga corta** (o la línea de verano que Javier elija), con la ventana de ene a jul:
   - en marzo no aparece una recompra a IMI 6: aparece, como mucho, lo que falta hasta abril, con «hasta abr»;
   - el stock de cierre de abril queda cerca de 0;
   - de mayo a septiembre, «fuera de temporada», sin sugeridas ni quiebres;
   - la nota dice cuánta venta queda sin cubrir fuera de temporada.
4. **Vuelta de temporada.** Con una ventana que llegue a octubre, la primera sugerida de esa línea cae en octubre y no antes.
5. **Invierno.** Una línea de invierno, con la ventana de ene a jul: fuera de temporada hasta marzo, primera llegada en abril con tope hasta septiembre, y «cubre hasta sep» donde corresponde.
6. **Interruptor.** «Agotar las líneas de temporada» apagado: las cifras vuelven a las de la 0.37.1 (compararlas con una captura previa) y el KPI deja de mostrar «serían N u más». Encendido, la línea del KPI aparece con una cifra coherente.
7. **Fines editables.** Con el verano en marzo, la línea de verano deja de pedir para abril. «Guardar como predeterminados» guarda los fines y el umbral, aparecen en el historial y «Volver a los predeterminados» los repone.
8. **Quiebre.** Con el primer mes en marzo, una línea de verano que no llega a abril marca «Quiebre» en febrero. Si llega, marca «cubre hasta abr» y no cuenta.
9. **Todo el año intacto.** Una línea de todo el año da las mismas sugeridas que en la 0.37.1.
10. **Excel.**
    - Abre sin reparaciones ni errores, y la columna Temporada y las filas «Falta hasta el fin» y «Estado» están.
    - Cambiar `FinVerano` o el código de un bloque recalcula igual que la pantalla.
    - Con `AgotarOn = 0`, queda igual que el Excel de la 0.37.
    - **Se abre en un Excel de verdad**, no solo en LibreOffice: es un pendiente heredado de BF.
11. **Celular (375 px).** Chip de temporada, «se agota en abr» y el bloque de parámetros plegado.
12. **Validación de negocio (Javier).**
    - ¿Las cantidades de fin de temporada son las que pediría?
    - ¿Le sirve que fuera de temporada no se compre nada (decisión 553)?
    - ¿El umbral de 2.0 separa bien?
    - ¿Siguen valiendo los valores por defecto de §11?

## 7. Fuera de alcance

- **Guardar la corrección de temporada** (por GML o en `lineas.temporada`) para todos. Va a una ficha aparte si Javier lo pide después del hito (alternativa de la decisión 555). Si la 16b se retoma con la marca manual por línea, esa marca debería mandar sobre la deducida en esta pantalla. Se decide al retomarla.
- Cambiar las temporadas globales, `TEMPORADAS_DEFECTO`, los repartos de M12, el Flujo, Huecos o Inicio.
- Detectar la temporada con venta histórica real o por tienda o zona (Oriente aparte).
- Comprar la venta residual fuera de temporada (alternativa de la decisión 553).
- Fines de temporada distintos por línea, agrupación o proveedor.
- Llegadas anticipadas al inicio de temporada (por ejemplo, un mes antes del inicio).
- Lead time por proveedor (ya fuera de alcance en la 08l).
- La fase 2 del spec de Necesidades (08l §7).

## 8. Inventario de archivos

**Nuevos**

| Archivo | Contenido | Agente |
|---|---|---|
| `supabase/migrations/00NN_necesidades_temporada.sql` (marcador `08L2`) | §2.3 | datos |
| `scripts/humo-00NN.sql` | humo de §6.1 | datos |
| `src/lib/necesidades/temporada.ts` | `clasificarTemporada`, `rangoNecesidades`, `mod12` (R31 y R32) | backend |
| `tests/necesidades.temporada.test.ts` | D-1 a D-8 | backend |

**Modificados**

| Archivo | Cambio | Agente |
|---|---|---|
| `src/lib/necesidades/calculo.ts` | R32 a R37, firma de §5.1 (los comentarios de cabecera con las fórmulas nuevas) | backend |
| `src/lib/necesidades/insumos.ts` y `servicio.ts` | `temporada_gml` (R30), lectura de `temporadas` | backend |
| `src/lib/necesidades/tipos-api.ts`, `esquemas.ts`, `parametros.ts`, `consultas.ts` | campos y esquemas nuevos, semilla con 4, 9 y 2.0 | backend |
| `src/lib/supabase/database.types.ts` | columnas nuevas | datos |
| `src/lib/necesidades/vista.ts` | `entradaDeFila` (venta extendida a 12 y temporada), URL, filtro y agrupación por temporada, bandas de R38, `textoCiclo`, KPI contrafactual, corrección de sesión | frontend |
| `src/lib/necesidades/vista-panel.ts` | notas de recorte, cubre, fuera y punto ciego; columnas fuera de temporada | frontend |
| `src/lib/necesidades/use-necesidades.ts` | corrección de temporada en `sessionStorage` | frontend |
| `src/lib/necesidades/excel.ts` | §4.7 | frontend |
| `src/app/(app)/compras/necesidades/barra-parametros.tsx`, `dialogo-predeterminados.tsx`, `filtros-necesidades.tsx`, `kpis.tsx`, `tabla-necesidades.tsx`, `tarjetas-necesidades.tsx`, `panel-flujo.tsx`, `necesidades-panel.tsx` | §4 | frontend |
| `src/components/compras/filtros-compartidos.ts` | parámetros que nunca viajan: `agotar`, `fin_ver`, `fin_inv`, `umbral_temp`, `temp` | frontend |
| `tests/fixtures/necesidades.ts`, `tests/necesidades.*.test.ts`, `tests/necesidades.excel.evaluador.ts` | §5.4 y §6.1 | cada agente, las suyas |
| `src/lib/version.ts` | `APP_VERSION` con `· Temporada` | backend, en el último commit |
| `docs/DECISIONES.md`, `docs/PLAN.md` (§4, la fila de `necesidades_parametros`, y §5, el registro de migraciones), `docs/CHANGELOG.md`, `docs/pruebas/cowork-checklist.md` (BI), `docs/modulos/08l-necesidades-de-compra-imi.md` (una línea en su cabecera que apunte a esta ficha) | registro | documentador |

## 9. Lotes y versión

- **T1 · Cálculo y datos.**
  - **datos:** la migración, el humo y los tipos.
  - **backend:** `temporada.ts`, `calculo.ts`, `insumos.ts`, `servicio.ts`, los esquemas y la API, con las pruebas C, I, D, N, P y A.
- **T2 · Pantalla y Excel** (**frontend**): vista, barra, tabla, tarjetas, panel, KPIs y Excel, con las pruebas V y X.
- **Orden y publicación.**
  - T2 puede empezar en paralelo contra la firma de §5.1.
  - Se publican juntos como el **parche siguiente** con `· Temporada`, con el hito BI.
  - Si la 08m o la 08n cierran antes, esta ficha **rebasa** sobre ellas: no comparten archivos, salvo `version.ts`, el CHANGELOG, DECISIONES y el checklist. La migración toma el siguiente número libre en ese momento.
  - Commits con prefijo `M8:`.
- **Cierre:** `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` → hito BI.

## 10. Riesgos

1. **Oriente aplana la curva** (lo que Javier dijo en la 16b). Una línea de verano puede vender por mes solo 1.6 o 1.8 veces más en verano y salir «Todo el año». **Mitigación:**
   - las veces se ven en el panel;
   - el umbral se puede editar;
   - la corrección de sesión;
   - la T0 con las líneas cerca del borde, para que Javier elija el umbral en el hito.
2. **La curva es de la agrupación, no de la línea.** Un GML cuyas equivalencias están en agrupaciones de estacionalidad «todo el año» hereda una curva pareja, aunque la línea sea de verano en la realidad. **Mitigación:** las mismas del riesgo 1. Si es frecuente, la alternativa de la decisión 550 (venta histórica) queda planteada.
3. **Venta perdida fuera de temporada.** De may a sep, una línea de verano no compra, y la venta proyectada de esos meses (Oriente) queda sin cubrir. **Mitigación:** se informa (`fuera_sin_cubrir`), y la alternativa de la decisión 553 es comprar ese residuo con la regla normal.
4. **Un Excel más pesado.** Cada bloque suma cinco filas más la de temporada, y las filas extendidas suman nueve columnas. **Mitigación:**
   - las filas auxiliares van ocultas;
   - se mide en §6.1;
   - si pasa de 15 s, las filas de temporada se escriben **solo en los bloques de temporada**, y en los de todo el año el código `T` queda fijo con la nota «para tratarla como de temporada, cámbiala en la pantalla y vuelve a descargar».
5. **Dos meses de «temporada» que se confunden:** el verano de M12 va de oct a mar y el de Necesidades se agota en abr. **Mitigación:** los rótulos dicen «se agota en» y «vuelven a comprarse desde», nunca «temporada de verano: oct–abr». La ayuda explica de dónde sale cada mes.
6. **Una sugerida grande al empezar la temporada.** Con objetivo 6, una temporada de 5 a 7 meses se compra casi entera de una vez (F-T1, oct). Es coherente con la regla, pero puede sorprender. **Mitigación:** la nota del panel y el paso 12 del hito.
7. **Rebases con la 08m y la 08n:** solo en los archivos de registro y en el número de migración. Los archivos de código no se cruzan.
8. **Cambio de firma de `calcularNecesidad`** (`venta_extra` deja de ser una tupla). **Mitigación:** R39 y las pruebas de la 08l sin cambios de expectativas; `tsc` marca cada uso.
9. **`MOD` negativo distinto entre JavaScript y Excel.** **Mitigación:** `mod12`, una prueba con `mes0 = 12` (F-T4) y el evaluador con el `MOD` de Excel.

## 11. Decisiones (desde la 550) y valores por defecto vetables

Se registran en `docs/DECISIONES.md` al construir. Las marcadas «por defecto» se construyen así y el hito BI le pide a Javier confirmarlas o vetarlas.

| N.º | Decisión | Alternativa si Javier la veta |
|---|---|---|
| 550 | **Temporada deducida, por defecto.** Se compara la venta media mensual en el verano y el invierno globales, con la **demanda proyectada por defecto** del Flujo, **por GML** (todas sus agrupaciones de marca) y en los 12 meses desde `k′+1`. Es de temporada si vende al menos **2.0 veces** más por mes en una que en la otra. Sin venta, o sin meses de las dos temporadas, es todo el año. No escribe `lineas.temporada` ni toca Inicio ni la 16b | Detectar por GMLam (por agrupación de marca); usar la venta histórica de los últimos 12 meses cerrados; otro umbral |
| 551 | **El fin de temporada es un parámetro propio de Necesidades:** `fin_verano = 4` y `fin_invierno = 9` en `necesidades_parametros`, versionados. No se tocan `flujo_parametros.temporadas` ni `TEMPORADAS_DEFECTO` (M12 intacto). El mes de fin está en temporada: el stock debe quedar cerca de 0 a su cierre | Cambiar el global (rompe los repartos de M12 y tira las cachés: no recomendado) |
| 552 | **Regla de agotamiento.** La sugerida de una línea de temporada es la menor entre la del IMI y **lo que falta hasta el fin**: el mínimo que tiene que llegar para no quedar en negativo en ningún mes hasta el fin, con las llegadas registradas, la reposición intercompany y los ajustes. Si ya alcanza, no pide. El disparo sigue siendo el IMI bajo la reposición, más la venta del mes de fin sin cubrir | Tope simple «venta hasta el fin menos stock y llegadas» (falla con llegadas tardías, F-T2) |
| 553 | **Fuera de temporada no se compra, por defecto.** Entre el mes siguiente al fin y el anterior al inicio global de su temporada, no hay sugerida ni quiebre. La venta proyectada no cubierta se informa. La línea vuelve a recibir llegadas sugeridas desde el **inicio de su temporada** (oct el verano, abr el invierno), y el pedido se emite antes, según el plazo del proveedor | Reponer la venta residual con la regla normal fuera de temporada (para Oriente); o permitir la primera llegada un mes antes del inicio |
| 554 | **El diente de sierra 3 → 6 no cambia** (Javier lo confirmó). Se explica con la ayuda de la reposición, una línea calculada debajo de la barra y el pie del panel, y lo fijan C-11 e I-7 | — |
| 555 | **Corrección de temporada solo en la sesión, por defecto:** en el panel, por GML, en `sessionStorage` como los ajustes (524). El interruptor «Agotar las líneas de temporada» abre siempre encendido y viaja en la URL solo apagado | Guardarla para todos: una tabla por GML o la marca de `lineas.temporada`, en otra ficha |
| 556 | **Pantalla:** chip de temporada en tabla, tarjetas y panel; filtro y agrupación por temporada; estados «fuera de temporada», «cubre hasta {mes}» y «hasta {mes}» en la sugerida recortada, que mandan sobre las bandas de la 518 solo en esas celdas; el KPI «serían N u más sin agotar» | Sin el KPI contrafactual |
| 557 | **Excel:** los nombres `AgotarOn`, `FinVerano` y `FinInvierno` (editables), e `InicioVerano` e `InicioInvierno` (fijos); el código de temporada editable por bloque; filas auxiliares ocultas, con el mínimo hasta el fin calculado de derecha a izquierda, sin rangos dinámicos ni divisiones; venta extendida a 12 columnas | Filas de temporada solo en los bloques de temporada (si el tamaño lo exige, riesgo 4) |
| 558 | **Migración `08L2`:** tres columnas con default en `necesidades_parametros` y `create or replace` de `guardar_parametros_necesidades`, que compara nueve valores y toma los de la vigente si falta una clave. El `PUT` acepta los tres campos como opcionales. Sin rutas nuevas | — |
| 559 | **Versión: el parche siguiente** con `· Temporada`, por ser un arreglo de regla (491); hito BI y commits `M8:` | Versión menor |

## 12. Preguntas abiertas

**Ninguna bloquea la construcción.** Todo lo discutible está en §11 como valor por defecto vetable, y se confirma en el hito BI, pasos 2 y 12. Las dos que más conviene mirar con Javier en el hito:

- **Decisión 553:** ¿se acepta perder la venta proyectada fuera de temporada (por ejemplo, la de Oriente en invierno para las líneas de verano), o se repone ese residuo?
- **Decisión 550:** ¿el umbral de 2.0 veces separa bien las líneas que él conoce, una vez vista la lista de la T0?

## 13. Cambios respecto a la especificación

Se completa al construir.
