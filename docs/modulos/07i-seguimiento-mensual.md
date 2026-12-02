# 07i · Seguimiento mensual del año en curso con alerta de desvío (`0.21.0 · M7 j`)

> **Estado: construido en `0.21.0 · M7 j` (2026-12-02); falta el hito con Javier** (sección V de `docs/pruebas/cowork-checklist.md`). Migración `0043` aplicada en Vector2 el 2026-12-02 antes del código. Lo que se apartó de la especificación, los hallazgos aceptados y lo pendiente están en §15 «Construido y desviaciones». Especificación del 2026-12-02, ajustada el mismo día con la revisión independiente del `arquitecto-revisor` (opus). Entrega **E0** del análisis de la mesa v2: va **antes** de la mesa de decisión por GML, que pasa a la ficha **07j** con la versión **`0.22.0 · M7 k`** y la migración siguiente libre (hoy `0044`). Lleva la migración **`0043_seguimiento_mensual.sql`** (§2.4). Ficha de la familia de M7. Commits `M7: ...`. Base: rama `claude/epic-faraday-40fzee`, commit `ae4d122`, versión vigente **`0.20.0 · M7 i`**.
>
> **Qué reemplaza.** La acción «Reaceptar la propuesta de hoy» de 07g §13 (que había tomado la `0.21.0 · M7 j`, la `0043_reaceptar_propuesta.sql` y la decisión 174) **queda abandonada**. De su trabajo guardado en `git stash@{0}` **solo se aprovecha** el `create or replace` de `devolver_cola_larga` con los arreglos de seguridad S1 y S2 (07g §13.1), su sección del humo y, en TypeScript, el campo `autor_borrado?: true` (que es de S2) (§2.4). La 174 queda libre y la toma esta ficha (§10).
>
> **Depende de:** [07](07-proyeccion-anual.md) (filas base y de tienda, bloques `M(Z)`/`N(Z)`, `meses` y `origen_meses`, cierre por avance de la regla 8 a 11, avance propio de la regla 21, reparto `curva × φ × r` de la regla 16, una sola cerrada por año), [M5](05-venta-stock.md) (venta publicada, solo tiendas), [M8](08-flujo-y-compras.md) (la proyección que usa Compras), [M14](14-dashboard-aprobacion-direccion.md) (regla «por defecto», semáforo de lecturas pesadas, alertas, avisos que no bloquean), [07g](07g-aprobacion-en-bloque.md) §13.1 (S1 y S2) y [07h](07h-plan-por-tienda.md) §8.1 (pendientes de seguridad de la `0.20.0`).
>
> **Todas las cifras de esta ficha son sintéticas** (marcas, líneas, fechas de tiendas y unidades inventadas). Las del primer seguimiento real que hizo el coordinador viven en un artifact privado y **no entran al repositorio**; aquí solo se cita su conclusión cualitativa.
>
> **Qué cambió con la revisión (resumen para quien ya leyó la versión anterior).** El ritmo es **exactamente** la cuenta de M7 (avance con `φ` en el numerador y rampa en el denominador), reutilizando sus funciones puras, con la invariante SG18 (B1). La vigencia de una revisión se ata al **último mes de la ventana** (`hasta_ventana`) y no al último mes publicado; al terminar el año no hay alertas obligatorias (I1). «vs año anterior» solo con las tiendas abiertas en los dos periodos (I2). Plan anual = Σ de los doce meses, con aviso `meses_descuadrados` (I3). Diagnóstico nuevo «Plan corto» y Δ u partido en «por el plan» y «por la venta» (I4). La venta sin fila entra a su segmento con plan 0 y ritmo = real (I5). En GML la alerta exige además un desvío mínimo en unidades (I6). La revisión de un GM o un género cubre a sus hijos con el mismo diagnóstico (I7). Más ocho precisiones menores (M1 a M8) señaladas en su sitio.

---

## 1. Objetivo

Cada mes que se publica en Venta y stock, Javier necesita saber si la venta real del año en curso va como se planificó y, si se aparta, **por qué**: si la venta está floja o fuerte, o si el plan pide para esos meses más (o menos) de lo que suelen vender. Este módulo compara, para los meses publicados después del corte de la proyección cerrada que usa Compras, la venta real con el plan y con el «ritmo por estacionalidad» de lo ya vendido (la misma cuenta con que M7 propone el cierre), por GML, género × mundo, género y total, y **obliga a revisar** (confirmar con una nota o ajustar) todo desvío de más de 5 %. No cambia ninguna cifra de la proyección ni bloquea nada.

**Qué lo motiva (cualitativo, sin cifras).** En el primer seguimiento real (cerrada con datos hasta septiembre, frente a octubre y noviembre publicados) la red quedó claramente **bajo el plan** pero claramente **sobre su propio ritmo** y sobre el mismo periodo del año anterior. El desvío no venía de una venta débil: venía de **totales anuales 2026 inalcanzables** (sobre todo en los géneros infantiles), que dejaban para el resto del año más de lo que esos meses venden normalmente. La tienda nueva (R511) quedó **sobre** el plan. Con solo «real frente al plan», la alerta habría dicho «venta floja» en toda la red y habría empujado a recortar compras cuando lo que había que corregir era el anual. Por eso cada alerta lleva un diagnóstico y el desvío se parte en lo que es «por el plan» y lo que es «por la venta» (§5.4).

---

## 1.1 Decisiones de partida (defectos del coordinador, 2026-12-02)

Las fija el coordinador como defecto. Javier puede corregir cualquiera; las que se le preguntan están marcadas **[P1]** a **[P7]** y van en §13 con el **defecto tomado** (se construye con él si Javier no dice otra cosa).

| # | Decisión | Dónde se concreta |
|---|---|---|
| D1 | **Plan de referencia = una proyección cerrada.** Por defecto, la que usa Compras (la regla «por defecto» de M8 y M14), que **siempre es elegible**. Se puede elegir otra cerrada o archivada que se haya cerrado (`cerrada_at` no nulo), del mismo año que la por defecto y con ventana no vacía. La **ventana** son los meses publicados después de su `hasta_periodo`, sin pasar de diciembre de su año (hoy, octubre y noviembre de 2026). **Real** = venta M5 **solo de tiendas tipo Tienda** (sin CD), por GML × agrupación de marca × tienda; la tienda nueva (R511) se separa de las «mismas». | §2.1, §5.1, §5.2 |
| D2 | **Alerta** (regla de Javier: «si la venta real se desvía más de 5 % sobre la estacionalidad prevista, alerta que obligue a revisar el plan del año en curso»): acumulado de la ventana, real frente a Σ meses del plan; \|desvío\| > 5 % (parámetro); ámbar de 5 a 10 %, rojo de más de 10 %; en los dos sentidos. En GML, además, plan de la ventana ≥ 300 u **y** \|Δ u\| ≥ 150 u **[P4]**; en género × mundo, género y total, el 5 % solo. Por tienda, solo detalle. **[P2]** alertas solo sobre la red, con el Δ % de las mismas y de cada tienda con filas propias al lado. Se cierra con «Confirmar el plan» (nota de 10 caracteres o más) o con «Ajustar» **[P3]** (solo si hay proyección en trabajo; abre la línea en Proyección). Se guarda en `revisiones_seguimiento` (solo inserción) y se reabre cuando la ventana crece o cambia una carga de la ventana, si sigue fuera. Al terminar el año no hay alertas obligatorias **[P6]**. | §5.3, §5.5, §2.2 |
| D3 | **Ritmo por estacionalidad = la cuenta de M7** **[P1]**: `[Σ_{m≤k} meses/φ] ÷ [Σ_{m≤k} c·r] × Σ_{m∈W} c·r·φ`, con `r = 1` en filas base y la rampa de la tienda en filas de tienda. Diagnósticos: «Plan inalcanzable», «Venta floja», «Venta fuerte», «Plan corto» **[P5]**, «En línea», «Poco volumen», «Sin plan». Δ u = «por el plan» + «por la venta». Columna «vs mismo periodo del año anterior» sobre la red comparable. | §5.2, §5.4 |
| D4 | **Cierre estimado** = real de enero a `max(W)` + meses restantes según el ritmo × `clamp(real/ritmo de la ventana, 0,5, 1,5)`; se compara con el **plan anual = Σ de los doce meses** de la referencia (el anual vigente solo se muestra, marcado, si difiere). El cierre con el motor «Claudio» queda para la mesa (07j). | §5.6 |
| D5 | **Migración `0043_seguimiento_mensual.sql`**: `revisiones_seguimiento` + función de lectura `venta_seguimiento` (§2.3; ninguna función existente da venta por fila × tienda) + S1 y S2 de `devolver_cola_larga` (la versión del `stash@{0}`). «Reaceptar» de 07g §13 abandonada. **No** repara la cerrada guardada antes de la decisión 149 **[P7]**. | §2.4 |
| D6 | **Dónde se ve:** página «Seguimiento mensual» en Planificación (vista «Grupos» por defecto, lista ordenada por \|Δ u\|, filtros por diagnóstico, segmento red / mismas / R511, detalle por agrupación de marca y tienda); aviso «N alertas sin revisar» en Proyección y en Inicio; alerta `desvio_seguimiento` en M14. | §4, §3.6 |

**Lo que esta ficha añade a los defectos** (decisiones del arquitecto, sin pregunta):
- Solo la referencia **por defecto** produce alertas obligatorias y admite revisiones. Con otra referencia elegida, la página es informativa (§5.5, R11).
- Una revisión vale para la referencia, el nodo, el **último mes de la ventana** (`hasta_ventana`) **y la huella de las cargas de la ventana**: si se publica un mes que alarga la ventana o se vuelve a publicar un mes de la ventana con otras cifras, la alerta se reabre. Publicar enero del año siguiente no alarga la ventana y no reabre nada (§5.5, I1).
- Una revisión de un género × mundo o de un género cubre a sus hijos que estén en alerta con el mismo diagnóstico (§5.5, I7).
- Planificación no tiene cabecera común (es una sección del menú, `src/lib/nav.ts:63-81`). El aviso «N alertas sin revisar» va en la cabecera de **Proyección de unidades** (junto al de dirección, `src/app/(app)/planificacion/proyeccion/cabecera-proyeccion.tsx:131`), en **Inicio** y, como alerta, en **Aprobación de dirección** (§4.3).
- Los umbrales son constantes del código en esta entrega (`src/lib/seguimiento/reglas.ts`) y cada revisión guarda en su foto los que se usaron. Editarlos desde pantalla queda fuera (§9).

---

## 2. Modelo de datos

### 2.1 Lo que se lee y no cambia (verificado en el código)

| Dato | Dónde | Uso |
|---|---|---|
| La proyección que usa Compras | `leerPanorama` en `src/lib/direccion/servicio.ts:170-183`: `k' = hastaPorDefecto(publicados, hoy)` (`src/lib/curvas/anios.ts:234`) y `planHorizonte(k', años con cerrada).anio_cerrada` (`src/lib/flujo/filas.ts:214-225`; el año es el de `k'+1`, así que con `k'` = diciembre de `Y` y sin cerrada de `Y+1` sigue siendo la de `Y`). Hay **una sola cerrada por año** (índice `proyecciones_cerrada_anio_uniq`, `supabase/migrations/0018_proyeccion_anual.sql:409`; al cerrar, la anterior pasa a `archivada`, `src/lib/proyeccion/servicio.ts:1111-1122`) | Referencia por defecto (D1). Se reutiliza la misma regla; `backend` la extrae a una función compartida (§3.7) para que M14 y el seguimiento no diverjan. |
| `proyecciones.hasta_periodo` | `0018:376` (primer día de un mes del año en curso, `check` en `0018:399-403`) | `k` = mes del corte (`kDe`, `src/lib/proyeccion/servicio-base.ts:102`). |
| `proyecciones.parametros` | `bloques[Y]` = `BloquesAnioApi = { mismas, nuevas, cierres, fuera }` de `TiendaBloqueApi` (`src/lib/proyeccion/tipos-api.ts:194-216`); `umbral_avance` (`leerParametros`, `servicio-base.ts:64-79`) | Qué tiendas son «mismas» (`M(Y)`), cuáles tienen filas propias y cuáles están fuera del plan; umbral con que M7 dejó de usar el avance (M2). |
| `proyeccion_filas` | `0018:448-510`: `tienda_id` (nulo = fila base de las mismas tiendas), `gml_id`, `equivalencia_id` (solo GMLE), `agrupacion_marca_id`, `clave`, `nivel_proyectado`, `temporada`, `curva` (12 fracciones que suman 1, nula sin curva), `factores_mes` (`{ [anio]: number[12] }`, φ del Niño), `activo` | Identidad de la fila, curva y φ para el ritmo. |
| `proyeccion_fila_anios` del año `Y` | `0018:564-660`: `bloque`, `subbloque`, `vendido`, `propuesto`, `decidido`, `metodo`, `meses` (12 enteros), `origen_meses` (`real` hasta `k`, `proyectado` después) | Plan de la ventana (Σ `meses`), real de enero a `k` para el ritmo (`meses[1..k]`), plan anual (Σ `meses[1..12]`), anual vigente (`vigenteDe`, `src/lib/proyeccion/tipos.ts:237`) solo como dato, `metodo` para SG18. **Se filtra en el servicio el registro activo de `Y`** (M7). |
| `proyeccion_tiendas` del año `Y` | `0018:664-734`; una fila por `(proyeccion_id, tienda_id, anio)`: `tienda_id`, `bloque`, `subbloque`, **`fecha_usada`** (apertura o cierre con que se calculó), **`rampa`** (jsonb de 1 a 6 valores), `activo` | Rampa mensual `r_m = rampaMensual(fecha_usada, rampa, Y)` y meses completos de las filas de tienda (B1, M3). Es la rampa y la fecha **de la referencia**, no las de hoy de `tiendas`. |
| `tiendas` | `0004:80-93`: `tipo`, `fecha_apertura`, `fecha_cierre` (último día que vende) | Tiendas comparables para «vs año anterior» (I2) y aviso de tienda de las mismas cerrada dentro de la ventana (M8). |
| Venta publicada | `venta_stock_vigente` (solo cargas publicadas). Identidad de fila como `tablero_venta` (`supabase/migrations/0041_tablero_direccion.sql:1170-1232`): GML por `equivalencias.genero_mundo_linea_id`, agrupación de marca por la **unidad** de marca (`marcas_unidad` → `marcas.agrupacion_marca_id` de la cabecera), equivalencia solo si el nodo se proyectó a nivel GMLE, solo `tiendas.tipo = 'Tienda'` | Real de la ventana y del mismo periodo del año anterior, por la función nueva §2.3. |
| Cargas publicadas | `leerCargasPublicadas` (`src/lib/curvas/consultas.ts:318`) y `huellaCargas` (`src/lib/curvas/huellas.ts:35`, md5 de 32 hex) | Meses de la ventana y huella que ata cada revisión. |
| Huella de la referencia | `huella_proyeccion` (`0041:306`, `leerHuella` en `src/lib/direccion/consultas.ts:35`) | Clave de la caché del plan (M5): si se repara la cerrada (decisión 149), la caché no sirve cifras viejas. |

**Por qué Σ `meses` y no el anual (I3).** El plan de octubre y noviembre es lo que la cerrada repartió en esos meses: lo que muestra la vista Mensual (Parte 3) de la cerrada y lo que el Flujo de M8 leyó mientras esos meses eran futuros. Comparar con «anual × peso» daría otra cifra que nadie compra. **Por la misma razón, el «plan anual» del seguimiento es Σ `meses[1..12]`**, no el anual vigente: la decisión 149 exige que coincidan, pero la cerrada guardada antes de su arreglo tiene registros donde no (la reparación espera el visto bueno de Javier, **[P7]**). Si difieren, el anual vigente se muestra al lado, marcado, y la página avisa `meses_descuadrados` con cuántas unidades (`descuadre_u`, §5.6). *Corrección respecto de la versión anterior de esta ficha*, que daba por hecho que `meses` siempre suma el vigente.

**Lo que no hace falta leer.** `historico` (pesa cientos de KB por línea, `src/lib/proyeccion/consultas.ts:207-209`), `participaciones`, lotes, decisiones de IA. El seguimiento lee una lista de columnas nueva y corta (§3.7).

### 2.2 Tabla nueva `revisiones_seguimiento` (solo inserción)

Una fila por acto de revisión de una alerta. Plantilla: `aprobaciones_direccion` (`0041:51-160`), con su trigger de inmutabilidad.

| Columna | Tipo | Nulo | Regla / por qué |
|---|---|---|---|
| `id` | `uuid` pk `default gen_random_uuid()` | no | |
| `proyeccion_id` | `uuid` → `proyecciones(id)` **`on delete restrict`** | no | La referencia revisada. Solo se revisan cerradas (`cerrada_at` no nulo), que nunca se eliminan: `eliminarProyeccion` solo borra proyecciones en trabajo sin decisiones (`src/lib/proyeccion/servicio.ts:649-671`). El `restrict` no le quita nada a M7. |
| `anio` | `integer` `check (anio between 2024 and 2100)` | no | Año seguido (= `anio_en_curso` de la referencia). |
| `hasta_ventana` | `date` `check (extract(day from hasta_ventana) = 1)` y `check (extract(year from hasta_ventana) = anio)` | no | **Último mes de la ventana** (`max(W)`) que vio quien revisó (I1). Con la referencia fija, `W` va de `k+1` a `hasta_ventana`, así que esta columna y la huella identifican exactamente qué venta se revisó. *Por qué no el último mes publicado (`k'`, nombre anterior `k_prima`):* al publicarse enero del año siguiente `k'` cambia pero la ventana no (no pasa de diciembre de `Y`), y se habrían reabierto revisiones sin ningún dato nuevo. `k'` queda en la `foto`. |
| `huella_cargas` | `text` `check (huella_cargas ~ '^[0-9a-f]{32}$')` | no | `huellaCargas` de las cargas de los meses de la ventana. Si se vuelve a publicar un mes de la ventana, la huella cambia y la alerta se reabre. |
| `ambito` | `text` `check in ('total','genero','genero_mundo','gml')` | no | Nivel del nodo revisado. |
| `genero_id` | `uuid` → `generos(id)` `restrict` | sí | Con `genero` y `genero_mundo`. |
| `mundo_id` | `uuid` → `mundos(id)` `restrict` | sí | Con `genero_mundo`. |
| `gml_id` | `uuid` → `genero_mundo_linea(id)` `restrict` | sí | Con `gml`. |
| `accion` | `text` `check in ('confirmar','ajustar')` | no | |
| `nota` | `text` `check (nota is null or char_length(nota) <= 500)` | sí | |
| `diagnostico` | `text` `check in ('plan_inalcanzable','venta_floja','venta_fuerte','plan_corto')` | no | Solo los diagnósticos que alertan se revisan (§5.4). La cobertura de los hijos (I7) compara contra esta columna. |
| `semaforo` | `text` `check in ('ambar','rojo')` | no | |
| `foto` | `jsonb` `check (jsonb_typeof(foto) = 'object')` y `check (pg_column_size(foto) <= 16384)` | no | Cifras del nodo al revisar (`FotoRevisionApi`, §3.2): plan, real, ritmo, Δ u por el plan y por la venta, año anterior comparable, desvíos, plan anual, anual vigente y `descuadre_u`, cierre estimado, meses de la ventana, `k_prima`, `hasta_periodo`, umbrales usados y `version_seguimiento`. Así la revisión se lee igual aunque cambien las fórmulas o los umbrales. La calcula el servidor; el cliente nunca la manda. |
| `perfil_id` | `uuid` → `perfiles(id)` **`on delete set null`** | sí | |
| `usuario_nombre` | `text` `check (char_length(usuario_nombre) between 1 and 200)` | no | Sale de la sesión. |
| `rol` | `text` `check in ('admin','planner')` | no | |
| `activo` | `boolean` `default true` | no | Convención §3 del plan; no se usa para «borrar» (la tabla es inmutable). |
| `created_at`, `updated_at` | `timestamptz default now()` | no | |

**Restricciones de tabla:**
- `revisiones_seguimiento_ambito_check`: `total` → los tres ids nulos; `genero` → solo `genero_id`; `genero_mundo` → `genero_id` y `mundo_id`; `gml` → solo `gml_id`. *Por qué tres FK y no una `clave text`:* las FK impiden revisiones de nodos inexistentes y dan nombre al leer el historial; el GML ya lleva su género y mundo, así que no se repiten.
- `revisiones_seguimiento_nota_check`: `accion = 'ajustar' or (nota is not null and char_length(btrim(nota)) >= 10)`. La regla «confirmar exige nota» vive también en la base.

**Índices:** `(proyeccion_id, hasta_ventana, ambito, created_at desc)` (las revisiones vigentes de la referencia en la ventana: la lectura de cada pantalla); uno por cada FK `restrict` o `set null` que no cubra el anterior: `(genero_id)`, `(mundo_id)`, `(gml_id)`, `(perfil_id)`.

**Inmutabilidad:** `tg_revisiones_seguimiento_inmutable()`, mismo patrón que `tg_aprobaciones_direccion_inmutable` (`0041:120-160`): por fila rechaza `delete` y todo `update` salvo el que solo pone `perfil_id` en `null` (lo emite la FK al borrar un perfil); por sentencia rechaza `truncate`. Vale para todos los roles. SQLSTATE `restrict_violation`.

**Seguridad:** RLS activo sin políticas; `revoke all` a `anon` y `authenticated`; `grant select, insert` a `service_role` (convención de la `0035` para las tablas de solo inserción). Se escribe con un `insert` directo desde `src/lib/seguimiento/consultas.ts` (no hace falta función: no hay invariante entre filas y dos revisiones simultáneas del mismo nodo no hacen daño, manda la más reciente).

**Sin unicidad** por `(proyeccion_id, hasta_ventana, ámbito, nodo)`: se puede revisar dos veces la misma ventana (por ejemplo, confirmar y después ajustar). La vigente es la más reciente (§5.5).

### 2.3 Función nueva de lectura `venta_seguimiento(p jsonb) returns jsonb`

**Por qué una función nueva** (verificado): `tablero_venta` agrupa por `(tienda, periodo)`, `(equivalencia, agrupación)` y `(unidad de marca)` por separado (`0041:1249-1253`), nunca por fila × tienda. `venta_tienda_nodos` da tienda × mes sin agrupación de marca (`0033:17-22`). `venta_proyeccion` da venta por fila con W12, stock y CD, y es la lectura más cara de M7 (`0037:14-34`). Leer `venta_stock_vigente` directo pasa el corte de 1 000 filas de PostgREST.

**Contrato** (lo diseña `datos`; esto es lo que el backend necesita):

```text
p = {
  proyeccion_id: uuid,          -- la referencia: decide el nivel del nodo (GMLE si la referencia tiene alguna fila GMLE de ese GML)
  desde: date, hasta: date,     -- ventana del año Y (primer día de mes, inclusive)
  desde_ant: date, hasta_ant: date,  -- el mismo periodo de Y-1
  gml_ids: uuid[] | null,       -- null = todos (lista); uno o pocos = detalle
  tiendas_mismas: uuid[] | null, -- si viene, esas tiendas se suman en un solo grupo "m" (lista); si es null, cada tienda va sola (detalle)
  por_mes: boolean              -- false = suma de la ventana; true = un valor por mes (detalle)
}
→ {
  cargas: { "aaaa-mm": carga_id },               -- de los dos rangos, mismo estado de datos
  claves: [ [gml_id, eq_nodo | null, agrupacion_marca_id], ... ],   -- diccionario
  grupos: [ "m" | tienda_id, ... ],               -- diccionario
  u: [ [i_clave, i_grupo, mes | 0, u_actual, u_anterior], ... ]     -- enteros netos; mes = 0 si por_mes = false
}
```

- Solo `tiendas.tipo = 'Tienda'` (el CD nunca entra) y solo `unidades` (ni soles, ni costo, ni stock). Unidades netas (las devoluciones restan). No filtra por `activo` de tiendas ni equivalencias (como `0033`).
- **Qué manda el servicio en `tiendas_mismas` (I2):** solo las tiendas de `bloques[Y].mismas` que son **comparables** en la ventana (§5.2: abiertas todo el periodo en `Y−1` y en `Y`). Una tienda de las mismas que cerró dentro de la ventana, o cualquier otra tienda, va en su propio grupo. Así el grupo `"m"` sirve a la vez para el real de las mismas y para el año anterior comparable sin pedir la venta tienda por tienda. Las mismas no comparables son, en la práctica, cero o una, y no mueven el tamaño.
- Preagrega por `(equivalencia, unidad de marca, tienda, periodo)` antes de subir a la clave, como `0033`; `set work_mem = '16MB'` como las lecturas pesadas de la `0037`.
- `stable`, `security invoker`, `search_path` vacío, todo calificado, sin comentarios `--` en el cuerpo, `execute` solo para `service_role`. Orden determinista.
- **Tamaño esperado:** con `tiendas_mismas` la lista son claves × (1 + tiendas con plan propio + tiendas fuera + mismas no comparables); la consulta pendiente C5 (§12) lo mide. Si pasara de ~2 MB, `datos` propone en la misma migración agregar a `(gml, agrupación)` para la lista.

### 2.4 Migración `0043_seguimiento_mensual.sql` (la arma `datos`)

Idempotente, sin `do $$`, sin `drop`/`delete`/`truncate`/`update` a nivel de migración, cuerpos sin comentarios `--`. Se aplica **antes del código** y es inocua para la `0.20.0` desplegada. Orden:

1. `revisiones_seguimiento` (§2.2, **con `hasta_ventana`** y el `check` de `diagnostico` **con `plan_corto`**): tabla, restricciones, índices, comentarios, trigger de inmutabilidad (por fila y por sentencia), RLS, privilegios.
2. `venta_seguimiento(p jsonb)` (§2.3), con `revoke`/`grant`/`comment`.
3. `create or replace function public.devolver_cola_larga(p jsonb)` **con S1 y S2**, tomado tal cual del `stash@{0}`: `git show 'stash@{0}^3:supabase/migrations/0043_reaceptar_propuesta.sql'`, sección «2.» (líneas 630 a 1112: encabezado de S1 y S2, cuerpo, `revoke`, `grant`, `comment`). **No** se copia `reaceptar_propuesta` (líneas 34 a 628). El contrato de `devolver_cola_larga` no cambia en nada más (mismo payload, mismos códigos `DC00x`):
   - **S1.** Para toda fila del payload, también las que traen `rechazo`: si trae `fila_id` y es de esta proyección, su `clave` debe ser `fila_clave`; si no, `DC007` y nada se escribe.
   - **S2.** En `revertir_cola_larga`, si el `decidido_por_id` de la foto `anterior` ya no existe en `perfiles`, se restaura `null` y se conserva `decidido_por_nombre`, en vez de un `500` por la FK. La comparación con la foto acepta exactamente ese valor.
4. Registro: `insert into public.migraciones_aplicadas (nombre, nota) values ('0043_seguimiento_mensual', '...') on conflict do nothing` (convención de la `0035`, última sentencia).

**Lo que la `0043` no hace [P7].** No toca ningún registro de proyecciones: la reparación de la cerrada guardada antes del arreglo de la decisión 149 sigue pendiente de Javier. El seguimiento la sobrelleva con Σ `meses` y el aviso `meses_descuadrados` (§2.1, §5.6).

**Humo** `scripts/humo-0043.sql`:
- la tabla (checks, `hasta_ventana` del mismo año, `plan_corto` aceptado, trigger, privilegios: `anon`/`authenticated` sin acceso, `service_role` sin `update`/`delete`);
- la función nueva (solo tiendas, identidad GML/GMLE y unidad de marca, grupos, `por_mes`, rangos vacíos);
- la sección «7. S1 y S2 en devolver_cola_larga» del humo del stash (`git show 'stash@{0}^3:scripts/humo-0043.sql'`, líneas 712 a 760) **con lo que necesita para correr** (M6): los datos de prueba de sus secciones 1 y 2 (filas `H43-D1` y `H43-D2`, el GM `GM-H43` y el perfil Z2, que la sección 7 borra para probar S2), la tabla temporal de resultados `res` y las funciones `pg_temp` que usa: **`dc`, `payload`, `lote`, `id`, `fila_dev`, `fila_rev`, `cod`, `intacto`, `decision_como_antes` y `a`**, más las que estas llaman por dentro: **`mm`** (la usa `fila_dev`) e **`iso`** (la usa `lote`). Nada de `reaceptar_propuesta` (ni `ra`, `reg`, `set_rea`, `fila_rea` ni las secciones 3 a 6).

**El resto del stash no se aplica (M6).** De `src/lib/aprobacion/tipos-api.ts` del stash **solo** se conserva el campo `autor_borrado?: true` de la línea de un «Deshacer» con su comentario, que es de S2; el resto de ese archivo (tipos de lote `reaceptar_propuesta` y `revertir_reaceptar`, `esLoteDeshacible`, etc.) es de «reaceptar» y se descarta, igual que `database.types.ts` del stash (se regenera). Que el coordinador decida cuándo hacer `git stash drop` (después de que `datos` y `backend` hayan extraído lo suyo).

---

## 3. Contratos de API

Todas las rutas son de **`requirePlanner`** (admin y planner; el comprador no ve Planificación, decisión 113). Cada handler empieza con el guard, valida con zod, llama al servicio (`supabaseAdmin()` solo en el servicio) y responde con `ok` / `errorConCodigo` de `src/lib/api/respuestas.ts`. La query string se lee con `leerConsultaDireccion` (`src/lib/direccion/rutas.ts`: un parámetro repetido da `400`), que `backend` mueve o reexporta desde `src/lib/api/` si lo prefiere.

### 3.1 Rutas

| Ruta | Método | Guard | Entrada (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/seguimiento/opciones` | GET | `requirePlanner` | — | `OpcionesSeguimientoApi` | `409 sin_mes` |
| `/api/seguimiento` | GET | `requirePlanner` | `seguimientoQuerySchema` | `SeguimientoApi` | `400`, `404 referencia_no_encontrada`, `404 segmento_no_encontrado`, `409 sin_mes`, `409 sin_referencia`, `409 referencia_no_elegible` (nunca con la por defecto), `503 lectura_lenta` (con `Retry-After`) |
| `/api/seguimiento/detalle` | GET | `requirePlanner` | `detalleQuerySchema` | `DetalleGmlApi` | los de arriba + `404 nodo_no_encontrado` |
| `/api/seguimiento/resumen` | GET | `requirePlanner` | — | `ResumenSeguimientoApi` | nunca `5xx` por la venta: si la lectura no entra, `{ estado: "no_disponible" }` con `200` (lo pintan avisos que no deben romper la pantalla que los aloja) |
| `/api/seguimiento/revisiones` | GET | `requirePlanner` | `revisionesQuerySchema` | `RevisionApi[]` (más reciente primero, máx. 100) | `400`, `404 referencia_no_encontrada` |
| `/api/seguimiento/revisiones` | POST | `requirePlanner` | `revisarSchema` | `201` `RevisarRespuestaApi` (`{ revision, enlace_ajustar, enlace_ajustar_motivo }`) | `400`, `404 referencia_no_encontrada`, `404 nodo_no_encontrado`, `409 no_es_por_defecto`, `409 anio_terminado`, `409 datos_cambiados` (con `hasta_ventana` y `huella_cargas` actuales), `409 sin_alerta`, `409 sin_proyeccion_en_trabajo` (solo `ajustar`), `503 lectura_lenta` |

### 3.2 Esquemas y tipos (`src/lib/seguimiento/esquemas.ts`, `src/lib/seguimiento/tipos-api.ts`)

```ts
const uuid = z.string().uuid();
const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const SEGMENTO = z.union([z.enum(["red", "mismas"]), uuid]); // uuid = una tienda con filas propias en la referencia (si no, 404 segmento_no_encontrado)

export const seguimientoQuerySchema = z.object({
  referencia: uuid.optional(),            // ausente = la por defecto
  segmento: SEGMENTO.default("red"),
}).strict();

export const detalleQuerySchema = seguimientoQuerySchema.extend({ gml_id: uuid }).strict();

export const revisionesQuerySchema = z.object({
  referencia: uuid,
  ambito: z.enum(["total", "genero", "genero_mundo", "gml"]).optional(),
  clave: z.string().min(1).max(80).optional(),
}).strict();

export const revisarSchema = z.object({
  referencia_id: uuid,
  ambito: z.enum(["total", "genero", "genero_mundo", "gml"]),
  clave: z.string().min(1).max(80),       // "total" | genero_id | `${genero_id}.${mundo_id}` | gml_id (lo valida claveDeNodo)
  accion: z.enum(["confirmar", "ajustar"]),
  nota: z.string().trim().max(500).optional(),
  hasta_ventana: mes,                      // max(W) que vio quien revisa (antes `k_prima`)
  huella_cargas: z.string().regex(/^[0-9a-f]{32}$/),
}).strict().superRefine((v, ctx) => {
  if (v.accion === "confirmar" && (v.nota ?? "").length < MIN_NOTA_CONFIRMAR)
    ctx.addIssue({ code: "custom", path: ["nota"], message: "Para confirmar el plan escribe por qué (10 caracteres o más).", params: { codigo: "nota_corta" } });
});
```

```ts
export type Diagnostico = "plan_inalcanzable" | "venta_floja" | "venta_fuerte" | "plan_corto" | "en_linea" | "poco_volumen" | "sin_plan";
export type DiagnosticoRevisable = Extract<Diagnostico, "plan_inalcanzable" | "venta_floja" | "venta_fuerte" | "plan_corto">;
export type Semaforo = "verde" | "ambar" | "rojo" | "gris";
export type Ambito = "total" | "genero" | "genero_mundo" | "gml";

export type CifrasSeguimiento = {
  plan_ventana: number;             // Σ meses de la ventana (u)
  real_ventana: number;             // u netas (incluye la venta sin fila en el plan, I5)
  ritmo_ventana: number;            // decimal (se redondea al mostrar); fórmula de M7 (§5.2)
  filas_sin_ritmo: number;          // filas que aportan su plan en vez de ritmo (§5.2)
  desvio_u: number;                 // real − plan
  desvio_por_plan_u: number;        // ritmo − plan   («por el plan»; decimal)
  desvio_por_venta_u: number;       // real − ritmo   («por la venta»; decimal). Suma exacta: desvio_u
  desvio_plan_pct: number | null;   // (real/plan − 1) × 100; null si plan = 0
  desvio_ritmo_pct: number | null;
  brecha_plan_pct: number | null;   // (plan/ritmo − 1) × 100: cuánto pide el plan sobre el ritmo
  real_comparable: number | null;   // real de la ventana de las tiendas comparables del nodo (I2); null si no hay ninguna
  real_anterior: number | null;     // mismo periodo de Y-1, mismas tiendas comparables; null si no hay ninguna
  tiendas_comparables: number;
  vs_anterior_pct: number | null;   // (real_comparable/real_anterior − 1) × 100; null si no hay comparables o real_anterior ≤ 0
  vendido_hasta_k: number;          // Σ meses[1..k]
  plan_anual: number;               // Σ meses[1..12] (I3): con lo que se compara el cierre
  anual_vigente: number;            // Σ (decidido ?? propuesto): solo se muestra si descuadre_u > 0
  descuadre_u: number;              // Σ por fila de |anual_vigente_f − plan_anual_f| (≥ 0, aditivo)
  cierre_estimado: number;          // entero, «estimado»
  cierre_vs_plan_pct: number | null;// (cierre/plan_anual − 1) × 100
  sin_fila_en_plan_u: number;       // venta del nodo cuya clave no tiene fila en la referencia (I5)
};

export type NodoSeguimientoApi = CifrasSeguimiento & {
  ambito: Ambito;
  clave: string;
  nombre: string;                   // «H · Urbano · Polos»
  padre: string | null;             // clave del nodo de arriba
  genero_id: string | null; mundo_id: string | null; gml_id: string | null;
  diagnostico: Diagnostico;
  semaforo: Semaforo;
  alerta: boolean;                  // §5.5: referencia por defecto, segmento "red", año no terminado, diagnóstico revisable y mínimo de u en GML
  bajo_minimo_u: boolean;           // GML fuera del 5 % pero con |Δ u| < MIN_DESVIO_U_GML: sin alerta (I6)
  por_segmento: { segmento: "mismas" | string; nombre: string; desvio_plan_pct: number | null; diagnostico: Diagnostico }[];   // [P2]: solo en "red"
  revision: RevisionBreveApi | null;// la vigente propia o heredada (§5.5) o null
};

export type SeguimientoApi = {
  referencia: { id: string; nombre: string; estado: "cerrada" | "archivada"; anio: number; hasta_periodo: string; k: number;
                cerrada_at: string; cerrada_por_nombre: string | null; usa_compras: boolean; es_por_defecto: boolean };
  ventana: { meses: string[]; k_prima: string; hasta_ventana: string | null; huella_cargas: string; meses_faltantes: string[]; anio_terminado: boolean };   // meses = [] → no hay nada que seguir
  segmento: "red" | "mismas" | string;
  segmentos: { clave: "red" | "mismas" | string; nombre: string; tipo: "red" | "mismas" | "nueva" | "cierre" }[];
  parametros: { umbral_pct: number; rojo_pct: number; volumen_min_gml: number; min_desvio_u_gml: number; factor_min: number; factor_max: number; version_seguimiento: number };
  sensibilidad: { volumen_min_gml: 300 | 600 | 1000; alertas_gml: number }[];   // I6: cuántas alertas GML saldrían con cada volumen mínimo (mismo mínimo de u)
  nodos: NodoSeguimientoApi[];      // total, géneros, GM y GML; orden §5.7
  fuera_del_plan: { real_ventana: number; tiendas: number };   // tiendas tipo Tienda sin bloque o en "fuera": no entran al desvío
  excluidas: { filas_sin_reparto: number; anual: number; real_ventana: number };     // registros sin `meses` (sin curva): fuera del seguimiento; real_ventana = venta de la ventana de esas filas (construido: va en la nota al pie)
  resumen: { alertas: number; sin_revisar: number; rojas_sin_revisar: number; por_diagnostico: Record<Diagnostico, number> };
  avisos: { codigo: "meses_faltantes" | "ventana_vacia" | "anio_terminado" | "otra_referencia" | "sin_proyeccion_en_trabajo"
                  | "meses_descuadrados" | "sin_fila_en_plan" | "tienda_cerrada_en_ventana"; mensaje: string; cifras?: Record<string, number | string> }[];
};

export type DetalleGmlApi = {
  nodo: NodoSeguimientoApi;
  por_agrupacion: (CifrasSeguimiento & { agrupacion_marca_id: string; nombre: string; equivalencia_id: string | null; diagnostico: Diagnostico; semaforo: Semaforo })[];
  por_tienda: { tienda_id: string; codigo: string; nombre: string; tipo: "mismas" | "nueva" | "cierre" | "fuera"; comparable: boolean;
                fecha_apertura: string | null; fecha_cierre: string | null;   // construido: de `tiendas`, para «no comparable: abrió/cerró el …»
                real_ventana: number; real_anterior: number | null; vs_anterior_pct: number | null;   // null si la tienda no es comparable (I2)
                participacion_pct: number | null; participacion_anterior_pct: number | null;
                plan_ventana: number | null; ritmo_ventana: number | null }[];   // plan y ritmo solo en tiendas con filas propias
  por_mes: { mes: string; plan: number; real: number; real_comparable: number | null; real_anterior: number | null }[];
  revisiones: RevisionApi[];
  enlace_ajustar: string | null;
  enlace_ajustar_motivo: string | null;   // construido: por qué no hay enlace (sin proyección en trabajo del año, o el GML sin línea en el catálogo); null si lo hay
};

export type RevisarRespuestaApi = { revision: RevisionApi; enlace_ajustar: string | null; enlace_ajustar_motivo: string | null };   // construido: respuesta 201 del POST

export type ResumenSeguimientoApi =
  | { estado: "ok"; referencia_id: string; referencia_nombre: string; k_prima: string; hasta_ventana: string; meses: string[]; alertas: number; sin_revisar: number; rojas_sin_revisar: number }
  | { estado: "sin_referencia" | "ventana_vacia" | "anio_terminado" | "no_disponible" };

export type RevisionBreveApi = { id: string; accion: "confirmar" | "ajustar"; usuario_nombre: string; created_at: string;
                                 heredada_de: { ambito: "genero" | "genero_mundo"; clave: string; nombre: string } | null };   // I7
export type RevisionApi = Omit<RevisionBreveApi, "heredada_de"> & { ambito: Ambito; clave: string; nombre: string; hasta_ventana: string; nota: string | null;
                                               diagnostico: DiagnosticoRevisable; semaforo: "ambar" | "rojo"; foto: FotoRevisionApi; vigente: boolean };
export type FotoRevisionApi = CifrasSeguimiento & { meses: string[]; k_prima: string; hasta_periodo: string; parametros: SeguimientoApi["parametros"] };

export type OpcionesSeguimientoApi = {
  k_prima: string;
  por_defecto: { proyeccion_id: string; motivo: "usa_compras" } | null;
  elegibles: { id: string; nombre: string; estado: "cerrada" | "archivada"; hasta_periodo: string; cerrada_at: string; usa_compras: boolean }[];
};
```

### 3.3 Qué hace cada ruta

- **`GET /opciones`.** `k'`, la por defecto y las elegibles. **La por defecto siempre está en la lista** (aunque su ventana esté vacía o el año haya terminado: la página lo dice con su aviso). Las otras: `estado in ('cerrada','archivada')`, `cerrada_at` no nulo, `activo`, `anio_en_curso` = el año de la por defecto (sin por defecto, el año de `k'`) y ventana no vacía (`hasta_periodo < min(k', diciembre de su año)`). Sin lectura de venta.
- **`GET /`.** Resuelve la referencia (ausente = por defecto; si no hay cerrada que use Compras, `409 sin_referencia`), valida el segmento (un uuid que no es tienda con filas propias de la referencia da `404 segmento_no_encontrado`, M7), arma la ventana (§5.1), lee el plan (caché por id y huella de la referencia, §3.4) y la venta (`venta_seguimiento` con `tiendas_mismas` = las mismas comparables, caché por contenido), agrega (§5.7), une las revisiones vigentes (sin caché) y responde. Elegir una referencia que no cumple las condiciones de `/opciones` da `409 referencia_no_elegible` con el motivo; **la por defecto nunca lo da**.
- **`GET /detalle`.** Lo mismo para un GML: `venta_seguimiento` con `gml_ids = [gml]`, `tiendas_mismas = null` y `por_mes = true`; plan por agrupación de marca (y equivalencia si GMLE), por tienda y por mes; historial de revisiones del nodo (y las de su GM y género que lo cubren), con `heredada_de.nombre` legible («cubierta por H · Urbano»); enlace para ajustar o, si no lo hay, `enlace_ajustar_motivo`.
- **`GET /resumen`.** El resumen de la referencia por defecto con segmento red. Lo llaman el aviso de Proyección y el de Inicio; lee la misma caché que `GET /` y, si no está, la calcula pidiendo turno en el semáforo (si no entra, `no_disponible`). Con el año terminado, `{ estado: "anio_terminado" }`.
- **`POST /revisiones`.** Quién revisa sale de la sesión, nunca del cuerpo. **Lo primero que hace `revisar()` es validar la nota** (`400 nota_corta`), antes de leer proyecciones, plan o venta (construido, corrección de QA: un «Confirmar» sin nota no dispara lecturas). Después vuelve a calcular el nodo en el servidor y exige, en este orden: la referencia existe (`404`), es la por defecto (`409 no_es_por_defecto`), el año no terminó (`409 anio_terminado`), `hasta_ventana` y `huella_cargas` son los actuales (`409 datos_cambiados`), el nodo existe (`404 nodo_no_encontrado`), **sigue en alerta** (`409 sin_alerta`; un nodo ya cubierto por la revisión de su GM o género sigue en alerta y admite su revisión propia) y, con `ajustar`, hay proyección en trabajo del año (`409 sin_proyeccion_en_trabajo`, M4). Inserta con la `foto` calculada en el servidor y devuelve `enlace_ajustar` (§5.8) con `ajustar`, `null` con `confirmar`, y `enlace_ajustar_motivo` cuando el enlace es `null` por falta de proyección en trabajo o de línea.
- **`GET /revisiones`.** Historial de la referencia (opcionalmente de un nodo) con `vigente` calculado (§5.5).

### 3.4 Caché y carga de la base (M5)

- **Plan:** `CacheDireccion` (`src/lib/direccion/cache.ts:27`) con clave `plan|<referencia_id>|<huella_proyeccion>|v<VERSION_SEGUIMIENTO>`. Una cerrada es de solo lectura para M7, pero la reparación pendiente de la decisión 149 **sí** cambiaría sus registros: con la huella en la clave, la caché nunca sirve el plan de antes de una reparación. La huella se lee primero (barata), como hace `docProyeccion` en `src/lib/direccion/servicio.ts`.
- **Venta:** clave `venta|<referencia_id>|<desde..hasta>|<huella de cargas de los dos rangos>|<grupos o detalle>|<gml_ids>`. El TTL de 5 min de la caché cubre un cambio de agrupación de marca de una marca o de fechas de una tienda (R1).
- **Nodos:** se cachea el árbol calculado **sin** revisiones, con clave `nodos|<clave del plan>|<clave de la venta>|<segmento>`. **Las revisiones nunca se cachean**: se leen en cada petición (consulta indexada y corta) y se unen al árbol, de modo que una revisión recién guardada baja el contador al instante.
- **Tablero de dirección:** `leerTablero` usa el resumen **solo si el árbol de la referencia por defecto con segmento red ya está en la caché** (método nuevo `CacheDireccion.consultar(clave): T | null`, que no carga nada); si no está, pasa `null` y la alerta no sale en esa lectura. Así abrir M14 nunca dispara una lectura de venta del seguimiento. Las revisiones sí se leen (son baratas).
- **Semáforo:** las lecturas de `venta_seguimiento` piden turno en **el mismo** `semaforoVenta` de M14 (`src/lib/direccion/servicio.ts:87`, decisión 147): la base es una sola. Sin cupo en 5 s: `503 lectura_lenta` con `Retry-After`, salvo en `/resumen` (§3.1).

### 3.5 Errores con su mensaje

| Código | HTTP | Mensaje |
|---|---|---|
| `sin_mes` | 409 | «Todavía no hay meses publicados en Venta y stock.» |
| `sin_referencia` | 409 | «Todavía no hay una proyección cerrada que use Compras: el seguimiento compara la venta con un plan cerrado.» |
| `referencia_no_encontrada` | 404 | «La proyección elegida no existe.» |
| `referencia_no_elegible` | 409 | «Solo se compara con una proyección cerrada de {año} que tenga meses publicados después de su corte.» |
| `segmento_no_encontrado` | 404 | «Esa tienda no tiene filas propias en el plan elegido.» |
| `nodo_no_encontrado` | 404 | «Esa línea o grupo no está en el plan elegido.» |
| `no_es_por_defecto` | 409 | «Solo se revisan las alertas del plan que usa Compras.» |
| `anio_terminado` | 409 | «El año {Y} ya terminó: el seguimiento queda como consulta y no pide revisiones.» |
| `datos_cambiados` | 409 | «Se publicó venta nueva mientras mirabas: vuelve a cargar.» |
| `sin_alerta` | 409 | «Esta línea ya no está fuera del margen: no hace falta revisarla.» |
| `sin_proyeccion_en_trabajo` | 409 | «No hay una proyección en trabajo de {año}: crea una copia de la cerrada en Proyección para ajustar el plan, o confirma el plan con una nota.» |
| `nota_corta` | 400 | «Para confirmar el plan escribe por qué (10 caracteres o más).» |
| `lectura_lenta` | 503 | `MENSAJE_COLA_LLENA` de M14. |

### 3.6 Alerta `desvio_seguimiento` en M14

- `src/lib/direccion/tipos-api.ts:296`: `CodigoAlerta` suma `"desvio_seguimiento"`; `ORDEN_ALERTAS` (`src/lib/direccion/alertas.ts:34-56`) la pone al principio de las de alcance `proyeccion`.
- Función pura nueva `alertaDesvioSeguimiento(r: ResumenSeguimientoApi | null, proyeccionMostradaId: string): AlertaApi[]` en `src/lib/direccion/alertas.ts`:
  - nada si `r` no es `ok` o si la mostrada no es `r.referencia_id`;
  - `importante` con `sin_revisar > 0`: «{n} desvíos del plan sin revisar» / «Con la venta de {meses}, {n} líneas o grupos se apartan más de {umbral} % del plan ({r} en rojo). Revísalos en Seguimiento mensual.»;
  - `info` con alertas y todas revisadas: «Desvíos del plan revisados»;
  - `enlace: "/planificacion/seguimiento"`, `cifras: { sin_revisar, rojas_sin_revisar, alertas, hasta_ventana }`.
- `armarTablero` (`src/lib/direccion/tablero.ts:876`, montaje de alertas en `:1083-1088`) recibe `seguimiento: ResumenSeguimientoApi | null` en su entrada; `leerTablero` (`src/lib/direccion/servicio.ts:425`) lo arma solo desde la caché (§3.4) y, si no está o falla, pasa `null` (el tablero no se rompe ni espera por el seguimiento).
- **No bloquea nada**, como la decisión 138: ni cerrar, ni el Flujo, ni la aprobación de dirección.

### 3.7 Funciones puras en `src/lib/seguimiento/` (firmas)

```ts
// reglas.ts — constantes y reglas de un nodo; sin datos ni fechas del sistema
export const VERSION_SEGUIMIENTO = 1;
export const UMBRAL_DESVIO_PCT = 5;        // > 5 % alerta
export const UMBRAL_ROJO_PCT = 10;         // > 10 % rojo
export const VENTA_FUERTE_SOBRE_RITMO_PCT = 5; // real > 1,05 × ritmo → venta fuerte; si no, plan corto (I4)
export const VOLUMEN_MIN_GML = 300;        // u de plan en la ventana [P4]
export const MIN_DESVIO_U_GML = 150;       // |Δ u| mínimo para alertar en GML [P4]
export const SENSIBILIDAD_VOLUMEN = [300, 600, 1000] as const;
export const FACTOR_CIERRE_MIN = 0.5;
export const FACTOR_CIERRE_MAX = 1.5;
export const MIN_NOTA_CONFIRMAR = 10;

export function ventanaSeguimiento(a: { anio: number; k: number; kPrima: string; publicados: ReadonlySet<string> }):
  { meses: string[]; mesesIdx: number[]; faltantes: string[]; hastaVentana: string | null; anioTerminado: boolean };   // §5.1
export function planVentana(meses: readonly number[] | null, mesesIdx: readonly number[]): number | null;
export function desvioPct(real: number, base: number): number | null;          // (real/base − 1) × 100; null si base ≤ 0
export function semaforoDe(real: number, plan: number, p?: UmbralesSeguimiento): Semaforo;   // comparación entera §5.3
export function diagnosticoDe(n: { ambito: Ambito; plan: number; real: number; ritmo: number }, p?: UmbralesSeguimiento): Diagnostico;   // §5.4
export function generaAlerta(d: Diagnostico): d is DiagnosticoRevisable;
export function alertaDe(n: { ambito: Ambito; diagnostico: Diagnostico; desvioU: number; esPorDefecto: boolean; segmento: string; anioTerminado: boolean }, p?: UmbralesSeguimiento):
  { alerta: boolean; bajoMinimoU: boolean };                                    // §5.5
export function cierreEstimado(n: { vendidoK: number; real: number; ritmo: number; resto: number }, p?: UmbralesSeguimiento): number;   // §5.6
export function revisionVigente<R extends { proyeccion_id: string; ambito: Ambito; clave: string; hasta_ventana: string; huella_cargas: string; diagnostico: DiagnosticoRevisable; created_at: string }>(
  revisiones: readonly R[],
  nodo: { referenciaId: string; ambito: Ambito; clave: string; diagnostico: Diagnostico; ancestros: readonly { ambito: "genero_mundo" | "genero"; clave: string }[] },
  hastaVentana: string, huellaCargas: string): { revision: R; heredada: boolean } | null;   // §5.5 (I7)
export function claveDeNodo(n: { ambito: Ambito; genero_id?: string | null; mundo_id?: string | null; gml_id?: string | null }): string;
export function nodoDeClave(ambito: Ambito, clave: string): { genero_id: string | null; mundo_id: string | null; gml_id: string | null } | null;

// ritmo.ts — la cuenta de M7, sin fórmulas propias (B1). Reutiliza src/lib/proyeccion/{cierre,tiendas-nuevas,reparto}.ts
export function rampaDeFila(f: { tienda_id: string | null }, tienda: { fecha_usada: string; rampa: readonly number[] } | null, anio: number): readonly number[];
  // filas base: RAMPA_PLANA; filas de tienda: rampaMensual(fecha_usada, rampa, anio) (tiendas-nuevas.ts:91)
export function conRitmo(a: { tienda_id: string | null; bloque: string; curva: readonly number[] | null; k: number; umbralAvance: number;
  fechaUsada: string | null; rampa: readonly number[]; anio: number }): boolean;            // §5.2 (M2, M3)
export function ritmoFila(a: { meses: readonly number[]; k: number; curva: readonly number[]; rampa: readonly number[]; phi: readonly number[];
  mesesIdx: readonly number[] }): { ritmo: number; resto: number };
  // = avancePropio({ serie: meses, k, curva, rampa, factoresMes: phi }) (tiendas-nuevas.ts:149) → A;
  //   ritmo = A × sumaCurva(curva, rampa, phi, k, max(W)); resto = A × sumaCurva(curva, rampa, phi, max(W), 12) (tiendas-nuevas.ts:119)

// filas.ts — de la referencia y la venta a filas comparables
export type FilaSeguimiento = { clave: string; gml_id: string; eq_nodo: string | null; agrupacion_marca_id: string; segmento: "mismas" | string /* tienda_id */;
  bloque: "mismas" | "nuevas" | "cierres" | "sin_fila"; subbloque: "nuevas_anterior" | "aperturas" | null; metodo: string | null;
  vendidoK: number; planAnual: number; anualVigente: number; plan: number; restoPlan: number; ritmo: number | null; resto: number | null;
  real: number; realComparable: number | null; realAnterior: number | null };
export function segmentoDeTienda(tiendaId: string, bloques: BloquesAnioApi): "mismas" | "propia" | "fuera";
export function tiendasComparables(tiendas: readonly { id: string; fecha_apertura: string | null; fecha_cierre: string | null }[], ventana: { desdeAnt: string; hasta: string }): Set<string>;   // §5.2 (I2)
export function armarFilas(a: { referencia: ReferenciaPlan; venta: VentaSeguimiento; ventana: ReturnType<typeof ventanaSeguimiento>; comparables: ReadonlySet<string> }):
  { filas: FilaSeguimiento[]; fueraDelPlan: { real: number; tiendas: number }; excluidas: { filas: number; anual: number } };
  // la venta sin fila sale como FilaSeguimiento con bloque "sin_fila", plan 0, ritmo = real, resto 0 (I5)

// arbol.ts — agregación y orden
export function agregarNodos(filas: readonly FilaSeguimiento[], catalogo: CatalogoNodos, segmento: "red" | "mismas" | string, p?: UmbralesSeguimiento): NodoSeguimientoApi[];   // §5.7
export function ordenarNodos(nodos: readonly NodoSeguimientoApi[]): NodoSeguimientoApi[];
export function resumenDe(nodos: readonly NodoSeguimientoApi[]): SeguimientoApi["resumen"];
export function sensibilidadDe(nodos: readonly NodoSeguimientoApi[], p?: UmbralesSeguimiento): SeguimientoApi["sensibilidad"];

// enlaces.ts
export function enlaceAjustar(a: { proyeccionEnTrabajoId: string | null; nodo: Pick<NodoSeguimientoApi, "ambito" | "genero_id" | "mundo_id" | "gml_id">; lineaId: string | null; agrupacionMarcaId?: string }): string | null;   // §5.8
```

**Cambios fuera de `src/lib/seguimiento/`:**
- `src/lib/proyeccion/consultas.ts:156-185`: `ColumnasFilas` suma `"seguimiento"`: filas `id, clave, tienda_id, gml_id, equivalencia_id, agrupacion_marca_id, nivel_proyectado, temporada, curva, factores_mes, activo`; registros `id, fila_id, anio, bloque, subbloque, vendido, propuesto, decidido, metodo, meses, origen_meses, activo`. Se llama con `soloAnio: Y` y `soloActivas: true` (`leerFilasConAnios`, `:211`) y el servicio **descarta igual todo registro que no sea el activo de `Y`** (M7: no depende de que el filtro de la consulta se respete). Nunca `historico`. Más una lectura corta de `proyeccion_tiendas` (`tienda_id, anio, bloque, subbloque, fecha_usada, rampa, activo`, solo `anio = Y` y `activo`).
- `src/lib/direccion/servicio.ts:170-183`: la elección de «la que usa Compras» pasa a una función pura exportada (`proyeccionQueUsaCompras(proyecciones, publicados, hoy)`) que llaman M14 y el seguimiento. Sin cambio de comportamiento (las pruebas de M14 lo cuidan).
- `src/lib/direccion/cache.ts`: método `consultar(clave)` (lee sin cargar, respeta el TTL; prueba propia).
- `src/lib/direccion/contexto.ts` (construido, corrección de QA): `MaestrosDireccion.nodos[]` gana `linea_id`, el id de la línea del catálogo (`genero_mundo_linea.linea_id`). El «id» de una línea en los filtros de M14 es el del nodo GML, pero Proyección lee en `linea=` el de la línea del catálogo; el enlace «Ajustar» (§5.8) usa `linea_id`.
- **Nada se copia de M7**: `ritmo.ts` importa `avancePropio`, `sumaCurva`, `rampaMensual`, `mesesCompletos`, `RAMPA_PLANA` (`tiendas-nuevas.ts`), `avanceAcumulado` (`cierre.ts`) y `MESES_MIN_AVANCE` (`tipos-api.ts`); las pruebas de SG18 arman las filas de la referencia con `proponerCierre` (`cierre.ts:57`), `proponerFilaTienda` (`tiendas-nuevas.ts:240`) y `repartirResto` (`reparto.ts:57`), las mismas que usa `calcularProyeccion` (`calculo.ts:780` para las base, `:540-621` para las de tienda con `pesosExtra = r`).

---

## 4. Pantallas

### 4.1 Planificación → «Seguimiento mensual» (`/planificacion/seguimiento`)

Ítem nuevo de `NAV_SECTIONS` justo después de «Proyección de unidades» (`src/lib/nav.ts:74`), sección Planificación (admin y planner); `puedeVerRuta` protege la página por la misma lista. El comprador no la ve ni entra.

**Cabecera**
- Selector «Plan de referencia»: la por defecto marcada «la que usa Compras»; las elegibles de `/opciones` con nombre, estado, «datos hasta» y fecha de cierre.
- Línea de contexto: «Plan: «{nombre}» (cerrado el {fecha} por {quién}, datos hasta {mes k}) · comparado con la venta publicada de {meses de la ventana}».
- Con otra referencia elegida: aviso informativo «Estás viendo otro plan: las cifras sirven para comparar, pero las alertas que hay que revisar son las del plan que usa Compras».
- Chips de segmento: «Red» (por defecto), «Mismas tiendas» y una por cada tienda con filas propias en la referencia («R511 · nueva»; una tienda que cierra en el año saldría como «· cierra»).
- Texto de los parámetros: «Alerta si la venta se aparta más de 5 % del plan (rojo desde 10 %); en una línea, solo si su plan de estos meses es de 300 u o más y el desvío llega a 150 u». Debajo, en gris, la sensibilidad (I6): «Con un mínimo de 300 u salen {a} alertas de línea; con 600 u, {b}; con 1 000 u, {c}».

**Tarjetas del total del segmento**
- Plan de la ventana · Real · Desvío (u y %) con su semáforo, partido en «{x} u por el plan» y «{y} u por la venta» · Ritmo por estacionalidad y desvío frente al ritmo · «vs mismo periodo del año anterior · red comparable (mismas tiendas)» · Cierre estimado («estimado») frente al plan anual.
- Contador: «{n} alertas sin revisar ({r} en rojo) · {m} revisadas», y por diagnóstico.
- Notas al pie cuando apliquen: «{u} u vendidas en {n} tiendas fuera del plan no entran al desvío»; «{n} filas sin reparto mensual ({u} u del anual) quedan fuera»; «{u} u vendidas sin fila en el plan cuentan en el real con plan 0» (I5); «Los meses de {n} filas no suman su anual vigente: el plan anual que se usa es la suma de los meses ({u} u de diferencia)» (I3); «{tienda} (de las mismas) cerró el {fecha}, dentro de estos meses: su venta se ve aparte y no entra al año anterior comparable» (M8).

**Tabla principal** (`DataTable`, `src/components/ui/data-table.tsx`)
- Vista **«Grupos» por defecto** (M8): total, géneros y género × mundo con sus GML plegados, para revisar primero el GM (una revisión del GM cubre a sus GML con el mismo diagnóstico, I7). Vista «Líneas»: solo GML.
- Columnas: semáforo · nodo · diagnóstico (insignia) · plan ventana · real · Δ u · por el plan · por la venta · Δ % vs plan · (en «Red») Δ % mismas y Δ % de cada tienda con filas propias, lado a lado [P2] · ritmo · Δ % vs ritmo · vs año anterior (comparable) · plan anual (con «anual vigente {v}» marcado debajo si difiere) · cierre estimado · vs plan anual · revisión (quién y cuándo, «cubierta por {GM}» si es heredada, o «Sin revisar») · acción «Revisar».
- Orden por defecto: \|Δ u\| de mayor a menor (§5.7); todas las columnas ordenables.
- Filtros: chips por diagnóstico, «Solo sin revisar», género, mundo y buscador por nombre. Viven en la URL (`?referencia=&segmento=&vista=&diagnostico=&sin_revisar=&genero=&mundo=&q=&gml=`), como Proyección. `vista` ausente = `grupos`.
- Insignias: «Plan inalcanzable», «Venta floja», «Venta fuerte» (texto «riesgo de quiebre») y «Plan corto» (texto «el plan pide menos de lo que se vende») con el tono del semáforo; «En línea» verde; «Poco volumen» y «Sin plan» grises; un GML fuera del 5 % pero bajo el mínimo de u lleva su diagnóstico en gris con «sin alerta: menos de 150 u». `Badge` gana el tono `aviso` (ámbar), que hoy solo tiene `Alert` (`src/components/ui/badge.tsx:3`, `src/components/ui/alert.tsx:9`).
- Con segmento distinto de «Red» no hay columna de revisión ni botón «Revisar» (las alertas son de la red, [P2]). Con el año terminado tampoco (aviso `anio_terminado`). Construido: la columna «Revisión» tampoco sale con una referencia distinta de la por defecto.

**Detalle de un GML** (panel al hacer clic; `?gml=` en la URL)
- Cabecera con el nodo, su diagnóstico explicado en una frase (§5.4), la partición del Δ u y «Ajustar en Proyección» si hay enlace. Con «Plan inalcanzable», el recordatorio (M8): «El plan de estos meses sale del anual decidido en la cerrada. Para corregirlo, cambia el anual en una proyección en trabajo y ciérrala: hasta entonces Compras sigue con este plan».
- «Por agrupación de marca» (y por equivalencia si el GML es GMLE): las mismas columnas que la tabla, con diagnóstico informativo (no alerta en este nivel).
- «Por tienda»: tienda · tipo (mismas / nueva / cierra / fuera del plan) · real · año anterior · vs año anterior (vacío con «no comparable: abrió el {fecha}» o «cerró el {fecha}» si no estuvo abierta en los dos periodos) · participación en la ventana · participación hace un año · plan y ritmo (solo las tiendas con filas propias). Una tienda de las mismas no tiene plan propio: el plan de las mismas es de la red (regla de M7).
- «Por mes»: mes de la ventana · plan · real · real comparable · año anterior.
- «Revisiones de esta línea»: historial con quién, cuándo, acción, nota, ventana y cifras de la foto, más las de su GM o género que la cubren; la vigente marcada.
- Aviso si hay venta sin fila en el plan (I5).

**Modal «Revisar»** (`Modal`, `src/components/ui/modal.tsx`)
- Muestra plan, real, ritmo, desvíos, Δ u por el plan y por la venta, diagnóstico explicado y la ventana que se revisa. En un GM o un género: «Esta revisión cubre también a {n} líneas de este grupo con el mismo diagnóstico» (I7).
- «Confirmar el plan»: nota obligatoria con contador (mínimo 10, máximo 500); el botón se habilita al llegar a 10.
- «Ajustar»: nota opcional; registra la revisión y abre la línea en Proyección (§5.8). **Sin proyección en trabajo del año, el botón está deshabilitado** con el texto «No hay una proyección en trabajo de {año}: crea una copia de la cerrada en Proyección para ajustar el plan» (M4); se puede confirmar con nota.
- Errores `409` con su mensaje (§3.5) y botón «Volver a cargar».

**Estados vacíos**
- Sin cerrada que use Compras: el mensaje de `sin_referencia` con enlace a Proyección.
- Ventana vacía (la referencia ya incluye el último mes publicado): «Este plan ya tiene la venta hasta {mes}: no hay meses que seguir. El seguimiento empieza cuando se publique {mes siguiente}».
- Año terminado (I1): las cifras se ven, sin alertas obligatorias, con el aviso «El año {Y} terminó: este seguimiento queda como consulta. El de {Y+1} empieza cuando se cierre su primera proyección».
- Meses faltantes: aviso «Falta publicar {mes}: el seguimiento llega hasta {último mes seguido}».

### 4.2 Qué ve cada rol

| Rol | Ve | Hace |
|---|---|---|
| `admin` | Todo | Revisar (confirmar o ajustar) |
| `planner` | Todo | Revisar (confirmar o ajustar) |
| `comprador` | Nada (menú, página y API `403`) | — |

### 4.3 Avisos fuera de la página

- **Componente** `src/components/seguimiento/aviso-seguimiento.tsx` (patrón de `src/components/direccion/aviso-direccion.tsx`) con su vista pura `vista-aviso.ts`: lee `GET /api/seguimiento/resumen`; con `sin_revisar > 0` pinta un `Alert` tono `aviso`: «Seguimiento mensual: {n} desvíos del plan sin revisar ({r} en rojo) con la venta de {meses}. [Revisar]»; en cualquier otro estado no pinta nada. Nunca rompe la pantalla que lo aloja.
- **Proyección de unidades:** en `cabecera-proyeccion.tsx`, junto a `AvisoDireccion` (`:131`).
- **Inicio:** `src/app/(app)/page.tsx` (`InicioPage`, `:94`), solo si `puedeVerRuta(rol, "/planificacion/seguimiento")`; tarjeta arriba de las de fases.
- **Aprobación de dirección:** la alerta `desvio_seguimiento` (§3.6), pintada por el componente de alertas que ya existe, solo si el resumen está en caché.

---

## 5. Reglas de cálculo

Notación: referencia `R` con año `Y` y corte `k = mes(R.hasta_periodo)`; `k'` = último mes publicado y terminado en Lima (`hastaPorDefecto`); para cada fila activa `f` con **su registro activo de `Y`**: `meses_f[1..12]`, `curva_f` = `c`, `φ_f = factores_mes_f[Y]` (o unos si no hay), `r_f` = rampa mensual (§5.2). Índices de mes de 1 a 12.

### 5.1 Ventana

- `W = { k+1, k+2, … }` mientras el mes esté publicado y sea `≤ min(k', diciembre de Y)`. Se corta en el primer mes sin carga publicada; los meses publicados después de ese hueco van en `meses_faltantes` y no se usan. `hasta_ventana = max(W)`.
- `k ≥ k'` (o `k = 12`) → `W` vacía: `200` con `ventana.meses = []`, aviso `ventana_vacia`, sin alertas.
- **Año terminado (I1):** `max(W) = 12` y `k' > diciembre de Y` → `anio_terminado = true`: las cifras se calculan igual, pero **ningún nodo tiene `alerta`**, `POST` da `409 anio_terminado` y el resumen es `{ estado: "anio_terminado" }`. Pasa cuando se publica enero de `Y+1` y todavía no hay cerrada de `Y+1` (la por defecto sigue siendo la de `Y`, regla de M8). Con `k'` = diciembre de `Y` (publicado diciembre, en enero) el año **no** está terminado: diciembre se revisa como cualquier mes.
- El seguimiento del año nuevo empieza cuando exista una cerrada de ese año (§9).
- Invariante: para todo `m ∈ W`, `origen_meses_f[m] = 'proyectado'` (se cumple por construcción en M7; si no, la fila va a `excluidas` y se cuenta).

### 5.2 Plan, real, año anterior y ritmo por fila

- **Plan:** `plan_f = Σ_{m∈W} meses_f[m]`. Registro con `meses` nulo → excluido (`excluidas`, con su anual).
- **Plan anual (I3):** `plan_anual_f = Σ_{m=1..12} meses_f[m]`; `anual_vigente_f = decidido ?? propuesto` (`vigenteDe`); `descuadre_f = |anual_vigente_f − plan_anual_f|`.
- **Real:** venta de `W` de las tiendas del segmento de la fila: fila base → tiendas de `bloques[Y].mismas`; fila de tienda → esa tienda. Venta de una tienda en `bloques[Y].fuera` o sin bloque → `fuera_del_plan` (no entra al desvío).
- **Venta sin fila (I5):** la venta de una tienda de las mismas o con filas propias cuya clave no tiene fila en `R` **pertenece al segmento de su tienda** (mismas o esa tienda), entra al real de su GML y de los niveles de arriba como una fila `sin_fila` con **plan 0, ritmo = real y resto 0**, y se informa en `sin_fila_en_plan_u`. *Por qué ritmo = real:* esa venta no tiene historia en el plan; con ritmo = real todo su efecto cae en «por el plan» (el plan no la previó) y nada en «por la venta».
- **Tiendas comparables (I2):** tienda tipo Tienda con `fecha_apertura` nula o `≤` primer día de `min(W)` en `Y−1`, y `fecha_cierre` nula o `≥` último día de `max(W)` en `Y` (fechas de hoy de `tiendas`: es la venta real lo que se compara). **Real comparable** = real de la ventana de las tiendas comparables del segmento; **año anterior** = venta de los mismos meses de `Y−1` de **esas mismas tiendas**. Así numerador y denominador tienen las mismas tiendas. Una tienda no comparable tiene `real_anterior = null` y `vs_anterior_pct = null` (por ejemplo, una tienda nueva que abrió a mitad del periodo en `Y−1`). La etiqueta en pantalla es **«red comparable (mismas tiendas)»**.
- **Rampa de la fila (B1, M3):** filas base `r_m = 1`. Filas de tienda `r = rampaMensual(fecha_usada, rampa, Y)` con `fecha_usada` y `rampa` de `proyeccion_tiendas` de **la referencia** para esa tienda y `Y`: es la rampa con la que M7 repartió sus meses (`pesosExtra`, `calculo.ts:547-570`).
- **Ritmo (B1, [P1]) = la cuenta de M7:**

```text
A_f       = [ Σ_{m≤k} max(0, meses_f[m]) / φ_m ]  ÷  [ Σ_{m≤k} c_m · r_m ]          (avancePropio → A; con r = 1 es T' = V'/C_k de la regla 8)
ritmo_f   = A_f × Σ_{m∈W}      c_m · r_m · φ_m
resto_f   = A_f × Σ_{m>max(W)} c_m · r_m · φ_m
```

  Es exactamente el resto que M7 propuso y repartió (`proponerCierre`, `cierre.ts:57-122`; `avancePropio`, `tiendas-nuevas.ts:149-185`; reparto `curva × φ × r`, `reparto.ts:57-79`), así que plan y ritmo se miden con la misma estacionalidad y, si nadie cambió el anual propuesto, plan ≈ ritmo (SG18): la «brecha del plan» solo refleja lo que se decidió encima de la propuesta. `φ` va **dividiendo** en lo vendido (lo normaliza) y **multiplicando** en los meses de la ventana; la rampa va en el **denominador** (una tienda que vendió de más en sus primeros meses no infla su ritmo). *Corrige la versión anterior de esta ficha*, que usaba `vendido × Σ_W cφ / Σ_{≤k} cφ`: no es la cuenta de M7 cuando el real no sigue la forma de `cφ`, ni con rampa (§6, caso SG-B).
- **Fila sin ritmo** (aporta `plan_f` como ritmo y `restoPlan_f = Σ_{m>max(W)} meses_f[m]` como resto; cuenta en `filas_sin_ritmo`):
  - curva nula, o `Σ_{m≤k} c_m · r_m = 0`;
  - fila base con `C_k = avanceAcumulado(c, k) < umbral_avance` de la referencia (M2: es donde M7 dejó de usar el avance y propuso el plan anterior, o avisó `avance_bajo`);
  - fila de tienda del bloque `cierres`;
  - fila de tienda del bloque `nuevas` con `mesesCompletos(fecha_usada, Y, k) < MESES_MIN_AVANCE` (3), sea `nuevas_anterior` o `aperturas` (M3: la misma condición con que M7 elige `avance_propio` o `apertura`, `tiendas-nuevas.ts:277-298`; una apertura del año con tres meses completos **sí** tiene ritmo).
  *Por qué el plan y no cero:* una fila sin ritmo no debe empujar el diagnóstico de su GML hacia ningún lado; con su plan, su aporte a «por el plan» es cero.
- **Vendido hasta `k`:** `vendido_hasta_k_f = Σ_{m≤k} meses_f[m]` (los meses `real`; la consulta C11 comprueba que coincida con la columna `vendido`).

### 5.3 Desvío y semáforo

- `desvio_u = real − plan` = `desvio_por_plan_u + desvio_por_venta_u` con `desvio_por_plan_u = ritmo − plan` y `desvio_por_venta_u = real − ritmo` (I4; suma exacta antes de redondear; al mostrar se redondea cada una por separado y la pantalla avisa que pueden diferir en 1 u del Δ u). `desvio_plan_pct = (real/plan − 1) × 100`; `desvio_ritmo_pct = (real/ritmo − 1) × 100`; `vs_anterior_pct = (real_comparable/real_anterior − 1) × 100`; `brecha_plan_pct = (plan/ritmo − 1) × 100`; `cierre_vs_plan_pct = (cierre/plan_anual − 1) × 100`. Denominador ≤ 0 → `null`. Se redondean a un decimal **solo al mostrar**.
- **Semáforo** con aritmética entera sobre unidades (sin flotantes en el borde): `verde` si `100·|real − plan| ≤ 5·plan`; `ambar` si además `100·|real − plan| ≤ 10·plan`; `rojo` en otro caso. Simétrico (vale igual por encima que por debajo). `plan = 0` → `gris` (`sin_plan`).

### 5.4 Diagnóstico

Por nodo, con los valores sin redondear, `U = 5` y `F = 5` (`VENTA_FUERTE_SOBRE_RITMO_PCT`):

| Condición (en este orden) | Diagnóstico | Revisable | Frase en el detalle |
|---|---|---|---|
| `plan = 0` | `sin_plan` | no | «No hay plan para estos meses.» |
| `ambito = 'gml'` y `plan < 300` | `poco_volumen` | no | «Plan de menos de 300 u en estos meses: se sigue en su género × mundo.» |
| `100·|real − plan| ≤ U·plan` | `en_linea` | no | «La venta va con el plan.» |
| `real > plan` y `100·real > (100 + F)·ritmo` | `venta_fuerte` | sí | «Se vende más que el plan y más que su propio ritmo: riesgo de quiebre de stock.» |
| `real > plan` y `100·real ≤ (100 + F)·ritmo` | `plan_corto` | sí | «Se vende a su ritmo de siempre, pero el plan pide para estos meses menos de lo que suelen vender: riesgo de quiebre si no se corrige el plan.» |
| `real < plan` y `100·(ritmo − real) ≤ U·ritmo` | `plan_inalcanzable` | sí | «Se vende a su ritmo de siempre, pero el plan pide para estos meses más de lo que suelen vender.» |
| `real < plan` y `100·(ritmo − real) > U·ritmo` | `venta_floja` | sí | «Se vende menos que el plan y menos que su propio ritmo.» |

*Por qué `plan_corto` (I4):* sin él, todo nodo por encima del plan salía «venta fuerte» aunque vendiera exactamente a su ritmo: la asimetría con «plan inalcanzable» habría escondido planes cortos (lo opuesto del caso que motivó el módulo) detrás de un mensaje de «la venta está fuerte». Los dos diagnósticos de abajo y los dos de arriba quedan simétricos alrededor del ritmo.

En género × mundo, género y total no se aplica el volumen mínimo. En agrupación de marca, tienda y mes el diagnóstico es informativo y nunca alerta.

### 5.5 Alertas y revisiones

- **Alerta** = nodo de la **referencia por defecto**, segmento **red** [P2], año no terminado (§5.1), ámbito GML, género × mundo, género o total, con diagnóstico revisable (`plan_inalcanzable`, `venta_floja`, `venta_fuerte` o `plan_corto`) y, **solo en GML**, `|desvio_u| ≥ MIN_DESVIO_U_GML` (150 u) [P4]. Un GML fuera del 5 % que no llega al mínimo lleva `bajo_minimo_u = true` y no alerta (I6). *Por qué un mínimo en u solo en GML:* con 300 u de plan, el 5 % son 15 u, ruido de una semana; en GM, género y total los volúmenes ya son grandes y el 5 % basta. El mínimo de volumen (300 u) se mantiene; la página muestra cuántas alertas de GML saldrían con 300, 600 y 1 000 u (`sensibilidad`) para que Javier elija con datos.
- **Revisión vigente propia** de un nodo: la más reciente de `revisiones_seguimiento` con la misma `proyeccion_id`, `ambito`, nodo, `hasta_ventana = max(W)` actual y `huella_cargas` = la de hoy (I1). Un mes publicado que alarga la ventana (otro `hasta_ventana`) o una carga vuelta a publicar en la ventana (otra huella) **reabre** la alerta si sigue fuera. Publicar meses de `Y+1` no reabre nada. Una referencia nueva (al cerrar otra proyección del año) empieza sin revisiones: se compara con otro plan.
- **Cobertura por el padre (I7):** un nodo GML sin revisión propia vigente está **cubierto** si su género × mundo o su género tiene una revisión vigente (misma referencia, `hasta_ventana` y huella) con **el mismo diagnóstico** que el GML tiene hoy; un nodo género × mundo, si la tiene su género. El total no cubre a nadie (sería «revisar todo» de una vez, fuera de alcance, §9). Si hay revisión propia, manda la propia; si no, la heredada más reciente (empate: la del nivel más cercano). La regla vive en `revisionVigente` (§3.7) y `RevisionBreveApi.heredada_de` dice de quién viene. *Por qué con el mismo diagnóstico:* confirmar «el GM tiene el plan inalcanzable» no dice nada de un GML del mismo GM que tiene venta floja.
- **Confirmar** exige nota de 10 caracteres o más (zod + `check`); **Ajustar** [P3] solo con proyección en trabajo del año: cierra la alerta de la ventana igual que confirmar y lleva a Proyección; sin ella, el botón está deshabilitado y el `POST` da `409 sin_proyeccion_en_trabajo` (M4).
- «Sin revisar» = alertas sin revisión vigente propia ni heredada. Es el número de los avisos.

### 5.6 Cierre estimado

Por **nodo** (no por fila, para que una fila pequeña no dispare su propio factor):

```text
factor = clamp(Σ real / Σ ritmo, 0,5, 1,5)                         (Σ ritmo ≤ 0 → 1)
cierre = Σ vendido_hasta_k + Σ real_ventana + Σ resto × factor      (resto = resto_f, o restoPlan_f en filas sin ritmo; 0 en la venta sin fila)
```

- Con `max(W) = 12`, `resto = 0` y el cierre es el real del año.
- Se compara con el **plan anual** `Σ plan_anual_f` (I3, `cierre_vs_plan_pct`) y se rotula siempre «estimado». Si `descuadre_u > 0`, el anual vigente se muestra al lado, marcado «los meses de este plan no suman su anual vigente», con el aviso `meses_descuadrados` (filas y unidades) en la página y `descuadre_u` en la `foto` de cada revisión.
- **No es aditivo:** cada nivel usa su propio factor, así que la suma de los GML no da exacto el cierre del GM. La pantalla lo dice en una nota al pie. El cierre con el motor de la mesa queda para 07j.

### 5.7 Agregación y orden

- Una fila suma en su GML; el GML en su género × mundo; el GM en su género; el género en el total. Segmento `red` = todas las filas con plan más la venta sin fila de las mismas y de las tiendas con filas propias; `mismas` = filas base más la venta sin fila de las mismas; una tienda = sus filas más su venta sin fila.
- `plan`, `real`, `real_comparable`, `real_anterior`, `tiendas_comparables` (por tienda distinta), `ritmo`, `vendido`, `plan_anual`, `anual_vigente`, `descuadre_u`, `resto`, `filas_sin_ritmo` y `sin_fila_en_plan_u` son **sumas exactas**: el total es la suma de los géneros, y así hacia abajo (`tiendas_comparables` se cuenta, no se suma).
- `por_segmento` [P2] se calcula con los mismos nodos de los segmentos «mismas» y de cada tienda con filas propias.
- Orden: `|desvio_u|` de mayor a menor, luego nombre (`localeCompare` `es`), luego clave. Determinista.

### 5.8 Enlace «Ajustar»

`/planificacion/proyeccion?proyeccion={en trabajo}&pestana=linea&genero={g}&mundo={m}&linea={linea_id}` (`linea_id` = `MaestrosDireccion.nodos[].linea_id`, el id de la línea del catálogo, **no** el id del nodo GML; un GML sin `linea_id` no lleva enlace y `enlace_ajustar_motivo` lo explica) (más `&agrupacion_marca={am}` si se abre desde una agrupación). Son los parámetros que ya lee la página (`src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx:53-78`, `leerFiltro` en `vista.ts:112-127`). La proyección en trabajo es la más reciente (`updated_at`) en trabajo del año `Y`; no hay → `null` y el botón «Ajustar» deshabilitado (M4). Para género × mundo se omite `linea`; para género, `mundo` y `linea`; para el total, solo `proyeccion` y `pestana`. No se usa `fila=` porque el id de una fila cambia de una proyección a otra (la clave es lo estable).

### 5.9 Invariantes (cada una con su prueba vitest; las de la base, también en el humo)

| # | Invariante |
|---|---|
| SG1 | `plan_f = Σ_{m∈W} meses_f[m]` del registro activo de `Y` de la referencia: la misma cifra que muestra la vista Mensual (Parte 3) de la cerrada para esos meses (M1). *No* se compara con el Flujo de hoy, que empieza en `k'+1` y ya no muestra los meses de la ventana. |
| SG2 | Aditividad exacta del árbol y de los segmentos: total = Σ géneros = Σ GM = Σ GML; red = mismas + Σ tiendas con filas propias, **con la venta sin fila incluida en el segmento de su tienda** (I5) (plan, real, real comparable, real anterior, ritmo, vendido, plan anual, descuadre). `fuera_del_plan` no entra en ninguno. |
| SG3 | Ventana: consecutiva desde `k+1`, cortada en el primer mes sin carga, nunca pasa de diciembre de `Y`; vacía si `k ≥ k'`; `anio_terminado` solo con `max(W) = 12` y `k' > diciembre de Y`. |
| SG4 | Semáforo entero y simétrico: con `plan = 1 000`, `real = 1 050` es verde, `1 051` ámbar, `1 100` ámbar, `1 101` rojo; lo mismo con `950`/`949`/`900`/`899`. |
| SG5 | GML con `plan < 300` → `poco_volumen`, nunca alerta; GML con `|Δ u| < 150` → `bajo_minimo_u`, sin alerta, con su diagnóstico; GM, género y total se evalúan con cualquier plan > 0 y cualquier `|Δ u|`. `sensibilidad` cuenta bien con 300, 600 y 1 000. |
| SG6 | Tabla de verdad del diagnóstico (§5.4), incluidos los bordes de 5 % frente al ritmo por debajo (`plan_inalcanzable` / `venta_floja`) y por encima (`plan_corto` / `venta_fuerte`, con `100·real = 105·ritmo` → `plan_corto`). |
| SG7 | Las filas «sin ritmo» de §5.2 aportan su plan como ritmo y su `restoPlan` como resto y se cuentan: curva nula, `C_k < umbral_avance` en base, cierres, nuevas con menos de 3 meses completos desde `fecha_usada`. Una apertura con 3 o más meses completos tiene ritmo. |
| SG8 | Cierre estimado con factor acotado a [0,5; 1,5]; con la ventana hasta diciembre es el real del año; se compara con Σ `meses[1..12]`. |
| SG9 | Revisión vigente propia solo con la misma referencia, nodo, `hasta_ventana` y huella; manda la más reciente; otro `hasta_ventana` u otra huella reabren; otro `k'` con la misma ventana (enero de `Y+1`) **no** reabre. |
| SG10 | Solo la referencia por defecto con segmento red y año no terminado da `alerta: true`; `POST` con otra referencia → `409 no_es_por_defecto`; con el año terminado → `409 anio_terminado`; la por defecto nunca da `referencia_no_elegible`. |
| SG11 | Confirmar sin nota de 10 caracteres → `400 nota_corta` (y el `check` de la base lo rechaza aunque el servidor fallara). `ajustar` sin proyección en trabajo → `409 sin_proyeccion_en_trabajo`. |
| SG12 | `revisiones_seguimiento` es inmutable para todos los roles (humo): `update` (salvo `perfil_id` a null), `delete` y `truncate` fallan. |
| SG13 | El seguimiento no escribe en ninguna tabla salvo `revisiones_seguimiento` (prueba estática sobre `src/lib/seguimiento/` y `src/app/api/seguimiento/`). |
| SG14 | Real solo de tiendas tipo Tienda (humo de `venta_seguimiento` y prueba estática del archivo de la migración). |
| SG15 | «vs año anterior» usa en el numerador y en el denominador **solo las tiendas comparables** (abiertas todo el periodo en `Y−1` y en `Y`): una tienda que abrió dentro del periodo de `Y−1` o cerró dentro de `W` no entra en ninguno de los dos; una tienda no comparable tiene `vs_anterior_pct = null`; las mismas no comparables no van en el grupo `"m"` de `venta_seguimiento` (I2). |
| SG16 | Mismo estado de datos, misma respuesta (orden determinista, caché por contenido); una revisión nueva se ve en la siguiente lectura (las revisiones no se cachean); el plan en caché cambia si cambia `huella_proyeccion`. |
| SG17 | `devolver_cola_larga` con S1 y S2 (humo de la sección 7 del stash): `fila_clave` ajena → `DC007`; perfil de la foto borrado → restaura `decidido_por_id = null` con el nombre, sin `500`. |
| SG18 | **Ritmo = M7 (B1).** Para toda fila con ritmo cuyo registro de `Y` tenga `metodo in ('avance','avance_propio')`, vigente = propuesto y meses sin descuadre: `|plan_f − ritmo_f| ≤ 0,5 + min(|W|, 12 − max(W))` (≤ 0,5 si `max(W) = 12`; ≤ 1,5 con `k = 9` y `W = {oct, nov}`). El 0,5 es el redondeo del propuesto; el resto, lo que el reparto de mayores restos puede mover entre la ventana y los meses de después (cada mes se aparta menos de 1 u de su parte exacta y las desviaciones suman cero). Se prueba armando la referencia con `proponerCierre` / `proponerFilaTienda` + `repartirResto` en el fixture con `φ ≠ 1` y con una tienda con rampa (§6, SG-B), y comprobando además que `ritmoFila` da lo mismo que `propio.resto` de M7 cuando `W` llega a diciembre. |
| SG19 | **Cobertura (I7).** Una revisión vigente de un GM cubre a sus GML en alerta con el mismo diagnóstico y no a los de otro diagnóstico; la de un género cubre a sus GM y GML con el mismo diagnóstico; la del total no cubre; otra `hasta_ventana` u otra huella en la del padre deja de cubrir; la revisión propia manda sobre la heredada. |
| SG20 | **Venta sin fila (I5).** Entra al real de su segmento con plan 0, ritmo = real y resto 0: aporta todo a «por el plan» y nada a «por la venta», y aparece en `sin_fila_en_plan_u`. |
| SG21 | `desvio_por_plan_u + desvio_por_venta_u = desvio_u` exactamente (sin redondear), en cada nodo. |
| SG22 | `plan_anual = Σ meses[1..12]` (I3); `descuadre_u = Σ |anual_vigente_f − plan_anual_f|`; con `descuadre_u > 0` sale el aviso `meses_descuadrados` y la foto lo guarda. |

---

## 6. Ejemplo numérico sintético (`tests/seguimiento.fixture.ts`)

### 6.1 Caso SG-A (`φ = 1`, sin rampa)

Referencia «Cierre sep 2026» (cerrada, `k = 9`). Publicados hasta noviembre (`k' = 2026-11`) → `W = {oct, nov}`, `hasta_ventana = 2026-11`. Las tres filas del GML **H · Urbano · Polos** tienen la misma curva y temporada «todo el año» (`φ = 1`). R511 (sintética) abrió el **15-10-2025** con rampa `1 · 1 · 1` (fecha y rampa de `proyeccion_tiendas` de la referencia): en 2026 su `r` vale 1 todos los meses y tiene 11 meses completos hasta septiembre (con ritmo), pero **no es comparable** para octubre y noviembre (abrió a mitad de octubre de 2025).

```text
curva = [0,06 0,06 0,07 0,07 0,08 0,08 0,09 0,10 0,10 | 0,10 0,09 | 0,10]
C_9 = Σ c ene..sep = 0,71   peso ventana (oct+nov) = 0,19   peso dic = 0,10
con φ = 1 y r = 1: ritmo = (Σ meses ene..sep ÷ 0,71) × 0,19
```

| Fila | Segmento | Meses ene–sep (Σ) | Plan anual (Σ meses) | Meses oct / nov / dic (reparto de M7) | Plan ventana | Real ventana | Año anterior | Ritmo |
|---|---|---|---|---|---|---|---|---|
| A1 · AM Alfa | mismas | 900 | 1 500 | 207 / 186 / 207 | 393 | 245 | 230 | 240,85 |
| A2 · AM Beta | mismas | 400 | 560 | 55 / 50 / 55 | 105 | 95 | 100 | 107,04 |
| A3 · AM Alfa | R511 (nueva desde 2025) | 60 | 90 | 11 / 9 / 10 | 20 | 26 | 15 (no comparable) | 16,06 |

(Reparto de A1: resto 600 con pesos 0,10/0,09/0,10 → exactos 206,90/186,21/206,90 → pisos 206/186/206 = 598; las 2 u que faltan van a los mayores restos, empate al mes más temprano: oct y dic. En las tres filas el anual vigente = plan anual: sin descuadre.)

**Por fila (informativo, en el detalle por agrupación):**
- A1: Δ % vs plan = 245/393 − 1 = **−37,7 %** (rojo); vs ritmo = 245/240,85 − 1 = **+1,7 %** → **Plan inalcanzable**; brecha del plan = 393/240,85 − 1 = +63,2 %; vs año anterior +6,5 %.
- A2: −9,5 % (ámbar); vs ritmo −11,25 % → **Venta floja**; vs año anterior −5,0 %.
- A3: +30,0 %; real 26 > 1,05 × 16,06 = 16,86 → **Venta fuerte** (como R511 es una tienda, solo detalle); vs año anterior: vacío, «no comparable: abrió el 15-10-2025».

**GML Polos, segmento red:** plan 518, real 366, ritmo 363,94.
- Semáforo: `100·|366 − 518| = 15 200 > 10·518 = 5 180` → **rojo**. Δ u = −152; Δ % = **−29,3 %**.
- Partición: **−154,06 u por el plan** (363,94 − 518) y **+2,06 u por la venta** (366 − 363,94); en pantalla «−154 u por el plan · +2 u por la venta».
- Frente al ritmo: `100·(363,94 − 366) < 0 ≤ 5·363,94` → no está bajo el ritmo (+0,6 %) → **Plan inalcanzable**; `|Δ u| = 152 ≥ 150` → **alerta**.
- vs año anterior, red comparable (mismas tiendas): A1 + A2 → 340 frente a 330 → **+3,0 %** (R511 no entra ni arriba ni abajo).
- Cierre estimado: vendido 1 360; resto del ritmo = 1 360 × 0,10/0,71 = 191,55; factor = clamp(366/363,94 = 1,0057) → cierre = 1 360 + 366 + 192,63 = **1 919** (estimado, entero) frente a un plan anual de 2 150 → **−10,7 %** (el % se calcula sobre el entero).
- Columnas [P2]: Δ % mismas = 340/498 − 1 = **−31,7 %** · Δ % R511 = **+30,0 %**, lado a lado.
- Segmento «Mismas tiendas»: plan 498, real 340, ritmo 347,89 → −31,7 % vs plan, −2,3 % vs ritmo → Plan inalcanzable (sin botón «Revisar», [P2]). Segmento «R511»: plan 20, real 26 → +30 %, Venta fuerte.

**Volumen mínimo, mínimo en u y nivel GM.** El otro GML del GM, **H · Urbano · Casacas**: plan 282, real 300, ritmo 290 → +6,4 %, pero 282 < 300 → **Poco volumen**, sin alerta (sin el volumen mínimo habría sido «Plan corto»: 300 ≤ 1,05 × 290 = 304,5). El GM **H · Urbano** = Polos + Casacas: plan 800, real 666, ritmo 653,94 → −16,75 % (rojo) y +1,8 % frente al ritmo → **Plan inalcanzable**, alerta (en GM no hay mínimos). Si Polos hubiera vendido 368 (Δ u = −150) seguiría en alerta; con 369 (Δ u = −149) quedaría `bajo_minimo_u`.

**Revisión y cobertura.** El planner confirma el GM **H · Urbano** en la ventana oct–nov con la nota «El anual de polos salió del crecimiento viejo; se corrige en la mesa» (≥ 10 caracteres): el GM deja de contar en «sin revisar» y **Polos queda cubierto** (mismo diagnóstico, «cubierta por H · Urbano»). Al publicarse diciembre (`hasta_ventana = 2026-12`, `W = {oct, nov, dic}`), si el GM y Polos siguen a más de 5 %, las dos alertas vuelven a aparecer sin revisar. Al publicarse enero de 2027 sin cerrada de 2027, `max(W)` sigue en diciembre, nada se reabre y la página pasa a «año terminado» sin alertas.

### 6.2 Caso SG-B (`φ ≠ 1` y una tienda con rampa: la fórmula de M7)

Misma curva, `k = 9`, `W = {oct, nov}`.

**B1 · fila base de invierno**, `φ = 0,8` en junio, julio y agosto y 1 en el resto. Meses ene–sep = `60 60 70 70 80 | 80 90 100 | 100` (Σ = 710: en invierno se vendió como un año normal, no como uno del Niño).

```text
V' = 60+60+70+70+80 + 80/0,8 + 90/0,8 + 100/0,8 + 100 = 777,5       C_9 = 0,71 (r = 1)
A  = 777,5 / 0,71 = 1 095,07
ritmo = 1 095,07 × (0,10 + 0,09) = 208,06        resto (dic) = 1 095,07 × 0,10 = 109,51
M7: propuesto = 710 + round(1 095,07 × 0,29) = 710 + 318 = 1 028; reparto de 318 con 0,10/0,09/0,10 → 110 / 99 / 109
plan ventana = 209   →   |209 − 208,06| = 0,94 ≤ 1,5  (SG18)
fórmula anterior de esta ficha: 710 × 0,19 / Σ_{≤9} cφ (0,656) = 205,64   → 2,4 u de diferencia con lo que M7 repartió
```

**B2 · fila de tienda «T-B»** (sintética), apertura **01-02-2026**, subbloque `aperturas`, rampa `2 · 1,5 · 1,2`, `φ = 1` → `r = [0, 2, 1,5, 1,2, 1, 1, 1, 1, 1 | 1, 1 | 1]`; `mesesCompletos = 8 ≥ 3` → con ritmo (método `avance_propio` en M7). Meses ene–sep = `0 130 100 80 80 80 90 100 100` (Σ = 760).

```text
Σ_{m≤9} c·r = 0,12 + 0,105 + 0,084 + 0,08 + 0,08 + 0,09 + 0,10 + 0,10 = 0,759
A = 760 / 0,759 = 1 001,32       ritmo = 1 001,32 × 0,19 = 190,25       resto (dic) = 100,13
M7: propuesto = 760 + round(1 001,32 × 0,29) = 760 + 290 = 1 050; reparto de 290 → 100 / 90 / 100
plan ventana = 190   →   |190 − 190,25| = 0,25  (SG18)
fórmula anterior (sin rampa): 760 × 0,19 / 0,71 = 203,38   → 13 u de más: la rampa de los primeros meses inflaba el ritmo
```

### 6.3 Otras variantes del fixture

- **Plan corto con alerta:** GML «M · Urbano · Jeans», plan 2 000, real 2 180, ritmo 2 150 → +9,0 % (ámbar), `2 180 ≤ 1,05 × 2 150 = 2 257,5` → **Plan corto**; Δ u = +180 ≥ 150 → alerta; partición +150 u por el plan, +30 u por la venta.
- **Bajo el mínimo en u:** GML con plan 1 000, real 1 080, ritmo 1 060 → +8 % y Plan corto, pero Δ u = 80 < 150 → `bajo_minimo_u`, sin alerta; su GM sí se evalúa.
- **Venta sin fila:** 40 u de una agrupación de marca sin fila en la referencia, vendidas en las mismas → real +40, plan 0, ritmo +40: el Δ u del GML baja 40 u «por el plan» y «por la venta» no se mueve.
- **Meses descuadrados:** una fila de tienda con anual vigente 120 y Σ meses 110 → plan anual 110, `descuadre_u = 10`, aviso.
- Fila sin curva, base con `C_k < umbral_avance`, cierre de tienda, tienda fuera del plan, tienda de las mismas cerrada dentro de la ventana, hueco de carga, `k = 12`, año terminado.

---

## 7. Criterios de aceptación / hito de prueba (sección **V** del checklist de Cowork)

**Verificación previa (`datos` y el coordinador, después de aplicar la `0043`):** las consultas C1 a C13 de §12 y la medición de `venta_seguimiento` en `vector-two` (tiempo y tamaño de la lista y de un detalle; pie «MEDICIÓN 0043» de la migración).

**Hito (Javier):**
- [ ] Planificación → «Seguimiento mensual» abre con el plan que usa Compras, la ventana correcta (hoy, octubre y noviembre de 2026) y la vista «Grupos»; el comprador no ve el ítem y la URL le da «sin acceso».
- [ ] El total de la red y de cada género cuadra con la suma de sus GML (plan, real, ritmo). **El plan de un GML en la ventana coincide con la vista Mensual de la cerrada** para esos meses (M1).
- [ ] El real de un GML en la ventana cuadra con lo que da Venta y stock para esos meses, sin el CD (la venta sin fila en el plan está incluida y se dice cuánta es).
- [ ] Los segmentos «Mismas tiendas» y «R511» suman la red (más lo de tiendas que cierran, si las hay).
- [ ] En una línea con mucho Niño o en R511, el ritmo de la ventana está a 1,5 u o menos del plan si nadie cambió la propuesta de M7 (SG18; lo comprueba QA con una fila elegida de la consulta C9 o C10).
- [ ] «vs año anterior» dice «red comparable (mismas tiendas)» y R511 aparece como no comparable si abrió dentro del periodo de 2025.
- [ ] Hay alertas en GML (solo con plan ≥ 300 u y Δ ≥ 150 u), en GM, en género y en total; ninguna dentro del ±5 %; ámbar y rojo como dice §5.3. **Javier mira la línea de sensibilidad (cuántas alertas de GML con 300, 600 y 1 000 u) y confirma o cambia el mínimo [P4].**
- [ ] Los diagnósticos tienen sentido frente a lo que Javier sabe de la red (en particular, que la red sale «Plan inalcanzable» y no «Venta floja», como en el primer seguimiento real, y que la partición pone casi todo el Δ u «por el plan»).
- [ ] Si la cerrada tiene meses descuadrados, la página lo avisa con cuántas unidades y el cierre se compara con la suma de los meses.
- [ ] «Confirmar el plan» exige nota de 10 caracteres; queda en el historial con quién y cuándo, y el contador baja. Confirmar un GM cubre a sus líneas con el mismo diagnóstico.
- [ ] «Ajustar» registra la revisión y abre la línea en la proyección en trabajo con los filtros puestos; sin proyección en trabajo, el botón está deshabilitado con el motivo.
- [ ] El aviso «N desvíos sin revisar» sale en Proyección de unidades, en Inicio y como alerta en Aprobación de dirección; desaparece al revisar todo.
- [ ] Elegir otra cerrada o archivada cambia las cifras y quita los botones «Revisar».
- [ ] Cerrar, el Flujo y la aprobación de dirección funcionan igual que antes (nada se bloquea; M14 no tarda más).
- [ ] «Devolver la cola larga» y su «Deshacer» funcionan igual que en la `0.20.0` (S1 y S2 no cambian lo visible).

---

## 8. Plan de pruebas

| Archivo | Qué cubre | Dueño |
|---|---|---|
| `tests/seguimiento.fixture.ts` | Casos SG-A y SG-B (§6) y las variantes de §6.3 | `backend` |
| `tests/seguimiento.ritmo.test.ts` | SG7 y **SG18**: `ritmoFila` contra `proponerCierre` / `proponerFilaTienda` + `repartirResto` de M7 con `φ ≠ 1` y con rampa; `conRitmo` (umbral de avance, meses completos desde `fecha_usada`, cierres) | `backend` |
| `tests/seguimiento.reglas.test.ts` | SG3 a SG6, SG8, SG9, SG11, SG19, SG21 (puras) con el caso SG-A, bordes enteros del semáforo y del 105 % del ritmo, mínimo de u, año terminado | `backend` |
| `tests/seguimiento.arbol.test.ts` | SG1, SG2, SG15, SG16, SG20, SG22; orden; resumen; sensibilidad; `por_segmento` | `backend` |
| `tests/seguimiento.servicio.test.ts` + `tests/seguimiento.fake-db.ts` | Referencia por defecto (siempre elegible) y elegibles, errores §3.5 (`segmento_no_encontrado`, `anio_terminado`, `sin_proyeccion_en_trabajo`), filtro del registro activo de `Y`, caché con `huella_proyeccion`, revisiones sin caché, semáforo compartido (`503`), `POST` (`409 no_es_por_defecto`, `datos_cambiados` por `hasta_ventana` y por huella, `sin_alerta`), `foto` calculada en el servidor, `/resumen` sin `5xx` | `backend` |
| `tests/seguimiento.rutas.test.ts` y `tests/api.guards.roles.test.ts` (casos nuevos) | Guards reales: las seis rutas con `requirePlanner`, comprador `403`, parámetros repetidos `400` | `backend` |
| `tests/seguimiento.estatico.test.ts` | SG13 (solo `src/lib/seguimiento/consultas.ts` nombra `venta_seguimiento` y `revisiones_seguimiento`; ningún `update`/`insert` a otras tablas), SG14 sobre el archivo de la `0043`, cada handler empieza con su guard, `ritmo.ts` importa de `src/lib/proyeccion/` y no redefine `avancePropio` | `backend` |
| `tests/direccion.cache.test.ts` (ampliado) | `consultar` no carga, respeta el TTL y devuelve lo guardado | `backend` |
| `tests/direccion.alertas.test.ts` (ampliado) | `alertaDesvioSeguimiento`: nada / importante / info, solo con la mostrada = referencia | `backend` |
| `tests/direccion.tablero.test.ts` (ampliado) | El tablero no falla con `seguimiento = null` y no lee venta del seguimiento si no está en caché | `backend` |
| `tests/aprobacion.devolver.test.ts` (ampliado) | S2 en TypeScript: con el perfil del autor borrado, el `set` de deshacer manda `decidido_por_id = null` y la línea lleva `autor_borrado: true` | `backend` |
| `tests/seguimiento.vista.test.ts` | Vista pura de la página y del aviso: filtros en la URL (vista «grupos» por defecto), insignias (también «Plan corto» y «sin alerta: menos de 150 u»), partición del Δ u, textos, estados vacíos (año terminado), «Confirmar» con 10 caracteres, «Ajustar» deshabilitado sin proyección en trabajo, «cubierta por» | `frontend` |
| `scripts/humo-0043.sql` | SG12, SG14, SG17 y la forma de `venta_seguimiento`; `hasta_ventana` y `plan_corto` en los checks | `datos` |

`npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build` y `npm run humos` antes de cada commit.

---

## 9. Fuera de alcance

- El cierre con el motor «Claudio», la mesa de decisión por GML, láminas y escritura de vuelta: **07j** (`0.22.0 · M7 k` y siguientes, migración siguiente libre, hoy `0044`).
- Seguimiento del año nuevo antes de su primera cerrada (con la cerrada del año anterior la página queda en «año terminado», sin alertas).
- Seguimiento contra el registro del año siguiente de una cerrada (2027 dentro de la cerrada de 2026).
- Alertas por tienda o por segmento distinto de la red ([P2]); por agrupación de marca.
- Revisar en bloque más allá de la cobertura de I7 (por ejemplo, que el total cubra todo o revisar varios GM de una vez). Si el primer mes trae decenas de alertas, se especifica aparte (R5).
- Reparar la cerrada guardada antes de la decisión 149 ([P7]): sigue pendiente de Javier, fuera de la `0043`.
- Editar los umbrales desde la pantalla; soles; Excel del seguimiento; notificaciones por correo.
- Cambiar cifras de la proyección desde esta página («Ajustar» solo lleva a Proyección).
- «Reaceptar la propuesta de hoy» (07g §13): abandonada.

---

## 10. Decisiones propuestas para `docs/DECISIONES.md` (174 a 180)

La 174 estaba pedida por 07g §13 («reaceptar»), que se abandona sin haberse registrado. **La siguiente libre después de esta ficha es la 181.** Las 150 a 163 y 167 a 171 siguen reservadas para la mesa (07j).

- **174 · Seguimiento mensual contra una proyección cerrada.** Referencia por defecto: la que usa Compras (regla compartida con M8 y M14), siempre elegible. Otras elegibles: cerradas o archivadas que se cerraron, del mismo año, con ventana no vacía. Ventana: meses publicados consecutivos después de `k`, sin pasar de diciembre. Plan = Σ `meses` de la ventana (lo que muestra la vista Mensual de la cerrada); plan anual = Σ de los doce meses, con aviso si no suma el anual vigente (la reparación de la 149 queda pendiente). Real = venta M5 de tiendas tipo Tienda por fila × tienda; la venta sin fila entra a su segmento con plan 0; las tiendas fuera del plan no entran al desvío. «vs año anterior» solo con tiendas comparables en los dos periodos. *Descartado:* comparar con «anual × peso» (no es lo que se compra); seguir una proyección en trabajo (cambia sola en cada recálculo); comparar el año anterior con todas las tiendas (una tienda nueva infla el crecimiento).
- **175 · Ritmo = la cuenta de M7 y diagnóstico.** `ritmo = [Σ_{m≤k} meses/φ] ÷ [Σ_{m≤k} c·r] × Σ_{m∈W} c·r·φ`, reutilizando las funciones puras de M7 [P1]; filas sin ritmo (sin curva, avance bajo, cierres, nuevas con menos de 3 meses completos) aportan su plan; diagnósticos de §5.4 con «Plan corto» simétrico de «Plan inalcanzable» [P5]; Δ u = por el plan + por la venta. *Por qué:* el primer seguimiento real mostró que un desvío bajo el plan puede venir de un anual inalcanzable y no de venta floja; con la misma cuenta de M7, plan ≈ ritmo si nadie cambió la propuesta (SG18). *Descartado:* `vendido × peso(ventana)/peso(ene..k)` (no es lo que M7 repartió con `φ` ni con rampa).
- **176 · Alerta de desvío.** \|desvío\| > 5 % (ámbar hasta 10 %, rojo después), en los dos sentidos, comparación entera; en GML además plan ≥ 300 u y \|Δ u\| ≥ 150 u [P4]; GM, género y total con el 5 % solo; solo la red [P2] con el Δ % de los segmentos al lado; solo la referencia por defecto; sin alertas obligatorias con el año terminado [P6]. Umbrales en código, guardados en cada revisión.
- **177 · Revisiones de solo inserción.** `revisiones_seguimiento` inmutable; confirmar con nota ≥ 10; ajustar cierra la alerta de la ventana y exige proyección en trabajo [P3]; vigencia por referencia, nodo, `hasta_ventana` y huella de las cargas de la ventana; la revisión de un GM o un género cubre a sus hijos con el mismo diagnóstico. *Descartado:* columnas de estado en otra tabla (se pierde el historial); unicidad por ventana (impide confirmar y luego ajustar); vigencia por último mes publicado (reabre todo en enero sin datos nuevos); que el total cubra todo.
- **178 · Cierre estimado por nodo con factor acotado.** `vendido + real + resto × clamp(real/ritmo, 0,5, 1,5)`, frente a Σ de los doce meses, rotulado estimado, no aditivo. *Descartado:* factor por fila (ruido en filas pequeñas); compararlo con el anual vigente (no coincide con los meses en la cerrada sin reparar).
- **179 · El seguimiento avisa y no bloquea.** Aviso en Proyección e Inicio y alerta `desvio_seguimiento` en M14, que solo la muestra si el resumen ya está en caché; nada se bloquea (como la 138). La lectura `venta_seguimiento` comparte el semáforo de la 147.
- **180 · La `0043` es del seguimiento (`0043_seguimiento_mensual.sql`)**: `revisiones_seguimiento`, `venta_seguimiento` y `devolver_cola_larga` con S1 y S2 (cierra el pendiente de la 166). No repara la cerrada de la 149 [P7]. «Reaceptar» (07g §13) queda abandonada; la mesa pasa a 07j, `0.22.0 · M7 k` y la siguiente libre (hoy `0044`).

---

## 11. Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| R1 | La identidad de la venta no coincide con la fila del plan (una marca cambió de agrupación o un GML cambió de nivel GML/GMLE después del cierre). | El nivel lo decide la referencia (§2.3). Lo que no tiene fila entra al real de su segmento con plan 0 y ritmo = real y se informa como `sin_fila_en_plan_u` (I5). C12 mide cuánto es. |
| R2 | La cerrada guardada antes del arreglo de la 149 tiene registros cuyos meses no suman su anual (reparación pendiente del visto bueno de Javier, `docs/PLAN.md`) [P7]. | Plan de la ventana y plan anual salen de `meses`, igual que lo que se compra; el anual vigente se muestra marcado y la página avisa `meses_descuadrados` con las unidades. C3 y C3b cuentan los casos. Si Javier aprueba la reparación, la huella de la proyección cambia y la caché del plan se renueva (§3.4). |
| R3 | Leer todas las filas de una cerrada (decenas de miles de registros) en cada petición. | Caché por id y huella de la referencia, columnas mínimas, `soloAnio`. C2 mide el tamaño. |
| R4 | `venta_seguimiento` compite con el tablero de dirección por la base. | Semáforo compartido (decisión 147), caché por contenido, `work_mem` de la `0037`, M14 solo lee el resumen de la caché. Medición en `vector-two` antes del hito. |
| R5 | Muchas alertas el primer mes (lo que mostró el seguimiento real: casi toda la red bajo el plan) y revisar una por una cansa. | Vista «Grupos» por defecto, cobertura de los hijos por el GM y el género (I7), mínimo de u en GML con sensibilidad a la vista; si Javier lo pide, «revisar en bloque» va en una entrega aparte (§9). |
| R6 | Ritmo inestable en filas con poca venta de enero a `k`. | Las filas con avance bajo no tienen ritmo (M2); el diagnóstico se toma en el nodo (sumas), no por fila; los mínimos de GML filtran las líneas chicas; el factor del cierre está acotado. |
| R7 | φ o rampa distintos entre la referencia y hoy (factores reconfirmados o rampa cambiada después del cierre). | Se usan el φ guardado en la fila y la `fecha_usada` / `rampa` de `proyeccion_tiendas` de la referencia: son los que repartieron el plan. C9 y C10 los muestran. |
| R8 | Un mes de la ventana se vuelve a publicar con otras cifras después de revisar. | La huella de cargas reabre la alerta (§5.5). |
| R9 | «Ajustar» sin proyección en trabajo del año. | Botón deshabilitado con el camino (copiar la cerrada) y `409 sin_proyeccion_en_trabajo`; se puede confirmar con nota. |
| R10 | La parte de S1 y S2 se validó dentro de una migración que también traía `reaceptar_propuesta`. | `datos` copia el bloque de `devolver_cola_larga` sin cambios y repite la sección 7 del humo con sus datos y funciones `pg_temp` (§2.4); `seguridad` compara el cuerpo con el del stash. |
| R11 | Alguien revisa mirando otra referencia. | Las revisiones solo se aceptan sobre la por defecto (`409 no_es_por_defecto`). |
| R12 | El mínimo de 150 u en GML deja sin alerta líneas medianas con desvíos grandes en % (una línea de 500 u a −25 % no alerta). | Su GM sí se evalúa sin mínimos y la cobertura funciona hacia abajo; la sensibilidad y C13 dan a Javier el dato para mover el mínimo [P4]. |

---

## 12. Consultas pendientes (solo lectura en `vector-two`; las corre el coordinador)

Sustituir `:cerrada` por el id que devuelva C1, `:Y` por su año y `:k` por el mes de su `hasta_periodo`. Las de la ventana suponen hoy `k = 9` y `W = {10, 11}`. Ninguna cifra que salga de aquí entra al repositorio: en la ficha solo se anota «hecho» y, si cambia el diseño, la consecuencia.

```sql
-- C1. Cerradas y meses publicados (confirma la referencia por defecto y k')
select id, nombre, anio_en_curso, hasta_periodo, cerrada_at from public.proyecciones where estado = 'cerrada' order by anio_en_curso desc;
select periodo from public.cargas_venta_stock where estado = 'publicada' order by periodo desc limit 4;

-- C2. Tamaño de la lectura del plan: filas activas y registros de Y, base y tienda, sin meses y sin curva
select (f.tienda_id is null) as base, count(*) as registros,
       count(*) filter (where a.meses is null) as sin_meses, count(*) filter (where f.curva is null) as sin_curva
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
where f.proyeccion_id = :cerrada and f.activo group by 1;

-- C3. Registros de Y cuyos meses no suman el vigente (decisión 149, reparación pendiente)
select count(*) from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
where f.proyeccion_id = :cerrada and f.activo and a.meses is not null
  and (select sum(x) from unnest(a.meses) x) <> coalesce(a.decidido, a.propuesto);

-- C4. Meses de la ventana marcados 'proyectado' (con k = 9: oct y nov) y cuántos GML tienen plan de ventana >= 300
select count(*) filter (where a.origen_meses[10] <> 'proyectado' or a.origen_meses[11] <> 'proyectado') as no_proyectados
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
where f.proyeccion_id = :cerrada and f.activo and a.origen_meses is not null;
select count(*) filter (where plan >= 300) as gml_con_volumen, count(*) as gml
from (select f.gml_id, sum(a.meses[10] + a.meses[11]) as plan
      from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
      where f.proyeccion_id = :cerrada and f.activo and a.meses is not null group by f.gml_id) x;

-- C5. Tamaño de venta_seguimiento sin agrupar las mismas: claves (gml, equivalencia, unidad, tienda) con venta en la ventana y un año antes
select count(*) from (
  select e.genero_mundo_linea_id, v.equivalencia_id, cab.agrupacion_marca_id, v.tienda_id
  from public.venta_stock_vigente v
  join public.tiendas t on t.id = v.tienda_id and t.tipo = 'Tienda'
  join public.equivalencias e on e.id = v.equivalencia_id
  join public.marcas_unidad mu on mu.marca_id = v.marca_id
  join public.marcas cab on cab.id = mu.unidad_marca_id
  where v.periodo in ('2026-10-01', '2026-11-01', '2025-10-01', '2025-11-01')
  group by 1, 2, 3, 4) x;

-- C6. Bloques de Y de la cerrada (solo cuántas tiendas y los códigos de las que no son «mismas»)
select jsonb_array_length(parametros -> 'bloques' -> :Y::text -> 'mismas') as mismas,
       parametros -> 'bloques' -> :Y::text -> 'nuevas' as nuevas,
       parametros -> 'bloques' -> :Y::text -> 'cierres' as cierres,
       parametros -> 'bloques' -> :Y::text -> 'fuera' as fuera
from public.proyecciones where id = :cerrada;

-- C7. Filas de tienda de la cerrada por bloque y subbloque (confirma que R511 va en nuevas_anterior y que no hay aperturas en Y)
select f.tienda_id, a.bloque, a.subbloque, count(*) from public.proyeccion_filas f
join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
where f.proyeccion_id = :cerrada and f.activo and f.tienda_id is not null group by 1, 2, 3;

-- C8. Proyecciones en trabajo del año (destino de «Ajustar»)
select id, nombre, updated_at from public.proyecciones where estado = 'en_trabajo' and anio_en_curso = :Y and activo order by updated_at desc;

-- C9. Filas de la cerrada con φ de Y distinto de 1 en algún mes de enero a k (dónde la fórmula de M7 se aparta de la anterior; B1)
select f.temporada, (f.tienda_id is null) as base, count(*) as filas, count(distinct f.gml_id) as gml
from public.proyeccion_filas f
where f.proyeccion_id = :cerrada and f.activo
  and jsonb_typeof(f.factores_mes -> :Y::text) = 'array'
  and exists (select 1 from jsonb_array_elements_text(f.factores_mes -> :Y::text) with ordinality as x(v, i)
              where x.i <= :k and abs(x.v::numeric - 1) > 0.000001)
group by 1, 2 order by 1, 2;

-- C10. Rampa y fecha usadas por la cerrada para cada tienda con filas propias en Y (R511 incluida), frente a las fechas de hoy (B1, M3, I2)
select t.codigo, pt.anio, pt.bloque, pt.subbloque, pt.fecha_usada, pt.rampa, pt.metodo,
       t.fecha_apertura as apertura_hoy, t.fecha_cierre as cierre_hoy
from public.proyeccion_tiendas pt join public.tiendas t on t.id = pt.tienda_id
where pt.proyeccion_id = :cerrada and pt.activo and pt.anio = :Y
order by t.codigo;

-- C3b. Descuadres (decisión 149) por base / tienda y por GML: cuántos registros y cuántas unidades
select (f.tienda_id is null) as base, count(*) as registros,
       sum(abs((select sum(x) from unnest(a.meses) x) - coalesce(a.decidido, a.propuesto))) as descuadre_u
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
where f.proyeccion_id = :cerrada and f.activo and a.meses is not null
  and (select sum(x) from unnest(a.meses) x) <> coalesce(a.decidido, a.propuesto)
group by 1;
select f.gml_id, count(*) as registros,
       sum(abs((select sum(x) from unnest(a.meses) x) - coalesce(a.decidido, a.propuesto))) as descuadre_u
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
where f.proyeccion_id = :cerrada and f.activo and a.meses is not null
  and (select sum(x) from unnest(a.meses) x) <> coalesce(a.decidido, a.propuesto)
group by 1 order by descuadre_u desc limit 20;

-- C11. Registros de Y cuya suma de meses de enero a k no es su columna vendido (el ritmo usa los meses)
select (f.tienda_id is null) as base, count(*) as registros,
       sum(abs((select sum(x) from unnest(a.meses[1:9]) x) - a.vendido)) as diferencia_u
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
where f.proyeccion_id = :cerrada and f.activo and a.meses is not null
  and (select sum(x) from unnest(a.meses[1:9]) x) <> a.vendido
group by 1;

-- C12. Venta de oct-nov de Y en tiendas de las mismas o con filas propias cuya clave no tiene fila en la cerrada (I5)
with b as (select parametros -> 'bloques' -> :Y::text as b from public.proyecciones where id = :cerrada),
mismas as (select (x ->> 'tienda_id')::uuid as tienda_id from b, jsonb_array_elements(b.b -> 'mismas') x),
propias as (select distinct f.tienda_id from public.proyeccion_filas f where f.proyeccion_id = :cerrada and f.activo and f.tienda_id is not null),
v as (
  select v.tienda_id, e.genero_mundo_linea_id as gml_id, v.equivalencia_id, cab.agrupacion_marca_id as am_id, sum(v.unidades) as u
  from public.venta_stock_vigente v
  join public.tiendas t on t.id = v.tienda_id and t.tipo = 'Tienda'
  join public.equivalencias e on e.id = v.equivalencia_id
  join public.marcas_unidad mu on mu.marca_id = v.marca_id
  join public.marcas cab on cab.id = mu.unidad_marca_id
  where v.periodo in ('2026-10-01', '2026-11-01')
  group by 1, 2, 3, 4)
select case when v.tienda_id in (select tienda_id from propias) then 'propia' else 'mismas' end as segmento,
       count(*) as claves, sum(v.u) as u_sin_fila
from v
where (v.tienda_id in (select tienda_id from mismas) or v.tienda_id in (select tienda_id from propias))
  and not exists (
    select 1 from public.proyeccion_filas f
    where f.proyeccion_id = :cerrada and f.activo
      and f.gml_id = v.gml_id and f.agrupacion_marca_id = v.am_id
      and (f.equivalencia_id is null or f.equivalencia_id = v.equivalencia_id)
      and ((v.tienda_id in (select tienda_id from propias) and f.tienda_id = v.tienda_id)
        or (v.tienda_id not in (select tienda_id from propias) and f.tienda_id is null)))
group by 1;

-- C13. GML por tramo de plan de la ventana (oct+nov) en la red: cuántos y qué parte del plan quedan bajo 300, 600 y 1 000 u (I6)
select case when plan < 300 then 'a: < 300' when plan < 600 then 'b: 300-599' when plan < 1000 then 'c: 600-999' else 'd: >= 1000' end as tramo,
       count(*) as gml, sum(plan) as plan_u, round(100.0 * sum(plan) / sum(sum(plan)) over (), 1) as pct_plan
from (select f.gml_id, sum(a.meses[10] + a.meses[11]) as plan
      from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y and a.activo
      where f.proyeccion_id = :cerrada and f.activo and a.meses is not null group by f.gml_id) x
group by 1 order by 1;
```

**Qué cambia si sale algo en ellas.** C9 sin filas: SG18 se prueba solo con el fixture. C10: si la `fecha_usada` de R511 cae dentro del periodo comparado de 2025, R511 es no comparable (I2); si su rampa no es plana en 2026, su ritmo se aparta de la fórmula anterior. C3/C3b con casos: el aviso `meses_descuadrados` sale en el hito. C11 con casos: se avisa a `datos` (contradice la regla 16 de M7) antes de construir. C12 grande: se revisa R1 antes del hito. C13: elegir el defecto de [P4].

**Medición después de aplicar la `0043`** (la corre el coordinador o `datos`): `explain (analyze, buffers)` de `venta_seguimiento` en modo lista (con `tiendas_mismas`) y en modo detalle (un GML grande, `por_mes`), y el tamaño en bytes de cada respuesta. Objetivo: lista < 3 s y < 2 MB; detalle < 1 s.

---

## 13. Preguntas para Javier (cada una con su **defecto tomado**: se construye con él si Javier no dice otra cosa)

1. **[P1] Cuenta del ritmo.** ¿El ritmo es exactamente la cuenta con que M7 propuso el cierre (lo vendido normalizado por el Niño, dividido por el avance de la curva con la rampa de la tienda, por el peso de los meses seguidos con el Niño y la rampa), o una cuenta más simple con la curva sola? **Defecto tomado: la de M7.** Así, si nadie cambió el anual propuesto, plan y ritmo coinciden y «Plan inalcanzable» mide solo lo que se decidió encima de la propuesta.
2. **[P2] Dónde nacen las alertas.** ¿Solo en la red (mismas + tiendas nuevas juntas) o también por separado en las mismas y en cada tienda nueva? **Defecto tomado: solo la red**, con el Δ % de las mismas y de R511 en columnas al lado en la misma tabla; los segmentos se ven pero no piden revisión.
3. **[P3] «Ajustar».** ¿Registrar «Ajustar» cierra la alerta de la ventana? **Defecto tomado: sí, si hay una proyección en trabajo del año** (abre la línea allí); sin ella el botón está deshabilitado y hay que confirmar con nota. La alerta se reabre cuando la ventana crece si sigue fuera.
4. **[P4] Mínimos en una línea.** ¿Una línea (GML) alerta solo si su plan de los meses seguidos llega a 300 u y el desvío a 150 u? **Defecto tomado: 300 u y 150 u.** La página muestra cuántas alertas de línea salen con 300, 600 y 1 000 u para decidir con datos; los grupos (GM, género, total) alertan con el 5 % solo.
5. **[P5] «Plan corto».** ¿Separar «la venta va sobre el plan porque el plan es corto» (vende a su ritmo) de «la venta está fuerte» (vende sobre su ritmo)? **Defecto tomado: sí**, las dos alertan.
6. **[P6] Fin de año.** Publicado enero sin cerrada del año nuevo, ¿el seguimiento del año anterior sigue pidiendo revisiones? **Defecto tomado: no**: queda como consulta con el aviso «año terminado».
7. **[P7] Reparación de la cerrada (decisión 149).** ¿Se repara en esta entrega la cerrada guardada con filas cuyos meses no suman su anual? **Defecto tomado: no** (sigue pendiente de Javier, con las dos opciones de `docs/PLAN.md`); el seguimiento usa la suma de los meses y avisa cuántas unidades difieren.

---

## 14. Reparto por agentes (un dueño por archivo y tanda)

Orden: **`datos` → `backend` → `frontend` → `qa` → `seguridad` → `documentador`**, todos con `opus` salvo `seguridad` (`sonnet`). La revisión del `arquitecto-revisor` (opus) ya se hizo y está incorporada; antes de construir, el coordinador corre C9 a C13 y C3b (§12).

| Tanda | Agente | Archivos |
|---|---|---|
| T1 | `datos` | `supabase/migrations/0043_seguimiento_mensual.sql` (nuevo, §2.4: `revisiones_seguimiento` con `hasta_ventana` y `plan_corto`, `venta_seguimiento`, el bloque de `devolver_cola_larga` del stash), `scripts/humo-0043.sql` (nuevo; sección 7 del stash con sus datos, `res` y las funciones `pg_temp` listadas en §2.4), `src/lib/supabase/database.types.ts` (tabla y función, regenerado, sin nada del stash), `docs/PLAN.md` (registro de migraciones: `0043` del seguimiento, mesa a la siguiente libre). Valida en local, aplica en `vector-two` antes del código y deja la medición. No toca registros de proyecciones ([P7]). |
| T2 | `backend` | Nuevos: `src/lib/seguimiento/{tipos-api,esquemas,reglas,ritmo,filas,arbol,enlaces,consultas,servicio}.ts`; `src/app/api/seguimiento/route.ts`, `…/opciones/route.ts`, `…/detalle/route.ts`, `…/resumen/route.ts`, `…/revisiones/route.ts`. Cambios: `src/lib/proyeccion/consultas.ts` (columnas `seguimiento` con `metodo`; lectura corta de `proyeccion_tiendas`), `src/lib/direccion/servicio.ts` (regla compartida y resumen al tablero solo desde la caché), `src/lib/direccion/cache.ts` (`consultar`), `src/lib/direccion/tipos-api.ts`, `src/lib/direccion/alertas.ts`, `src/lib/direccion/tablero.ts`; S2 en TypeScript: `src/lib/aprobacion/servicio-cola-larga.ts`, `src/lib/aprobacion/consultas.ts` (perfiles que existen), `src/lib/aprobacion/tipos-api.ts` (solo `autor_borrado?: true` del stash). Sin tocar `src/lib/proyeccion/{cierre,tiendas-nuevas,reparto,calculo}.ts` (se importan). Pruebas de §8 de su columna. |
| T3 | `frontend` | `src/lib/nav.ts` (ítem nuevo); nuevos `src/app/(app)/planificacion/seguimiento/{page.tsx, seguimiento-panel.tsx, vista.ts, use-seguimiento.ts, tabla-nodos.tsx, detalle-gml.tsx, revisar-modal.tsx, historial-revisiones.tsx}`; nuevos `src/components/seguimiento/{aviso-seguimiento.tsx, vista-aviso.ts}`; cambios en `src/app/(app)/planificacion/proyeccion/cabecera-proyeccion.tsx`, `src/app/(app)/page.tsx`, `src/components/ui/badge.tsx` (tono `aviso`). `tests/seguimiento.vista.test.ts`. |
| T4 | `qa` | Recorre §7 con datos sintéticos (casos SG-A y SG-B), completa las pruebas que falten, añade la sección **V** a `docs/pruebas/cowork-checklist.md` con los pasos de sensibilidad [P4], cobertura del GM y año terminado. |
| T5 | `seguridad` | Solo lectura: tabla nueva (inmutabilidad, privilegios, checks), `venta_seguimiento` (solo tiendas, sin soles ni costo, `search_path`, `execute`), S1/S2 idénticos al stash, guards de las seis rutas, `foto` y autor nunca del cliente, `hasta_ventana` y huella validadas en el servidor, semáforo. Informe en `docs/seguridad/`. |
| T6 | `documentador` | `docs/DECISIONES.md` (174 a 180), `docs/PLAN.md` (estado de módulos, versión; la reparación de la 149 sigue pendiente), `docs/CHANGELOG.md`, `docs/modulos/07g-aprobacion-en-bloque.md` §13 (nota «abandonada»; la 174 pasó a 07i), `docs/modulos/07h-plan-por-tienda.md` (la mesa pasa a 07j y `0.22.0 · M7 k`), esta ficha («Construido» y respuestas de Javier a §13), `src/lib/version.ts` (`APP_VERSION = "0.21.0 · M7 j"`). |

---

## 15. Construido y desviaciones (2026-12-02)

Construido en `0.21.0 · M7 j` por `datos`, `backend` y `frontend` (opus), con QA y auditoría de `seguridad` (sonnet, `docs/seguridad/auditoria-2026-12-02-07i.md`) y sus correcciones aplicadas. 8 435 pruebas en 385 archivos; `lint`, `typecheck` y `build` en verde. Decisiones 174 a 180 de `docs/DECISIONES.md`; entrada `0.21.0 · M7 j` de `docs/CHANGELOG.md`. Las preguntas P1 a P7 (§13) se construyeron con su defecto.

**La migración.** La `0043` se aplicó en `vector-two` el 2026-12-02 a las 04:30 UTC, antes del código, y se verificó en la base: RLS activo sin políticas en `revisiones_seguimiento`, solo `service_role` con `select` e `insert`, los tres triggers activos y las funciones `security invoker` con `search_path` vacío. El bloque de `devolver_cola_larga` es idéntico al del trabajo guardado de «reaceptar» (seguridad lo comparó con `diff`).

**Consultas corridas en `vector-two` el 2026-12-02** (sin cifras en el repositorio). **C2:** ningún registro de 2026 de la cerrada sin `meses`. **C4:** ningún mes de la ventana marcado distinto de `proyectado`. Por eso la regla de filas excluidas (§5.1 y §5.2) no cambia nada hoy: `excluidas` sale en cero y la nota al pie no aparece. La regla se deja porque una cerrada futura sí podría tener filas sin curva.

**Cambios respecto a la especificación** (todos salieron de QA y no cambian ninguna regla de cálculo):
- **Enlace «Ajustar».** La primera versión ponía en `linea=` el id del nodo GML, que Proyección no reconoce, y abría una lista vacía. Ahora usa `MaestrosDireccion.nodos[].linea_id` (§3.7, §5.8). Si el GML no tiene línea en el catálogo, no hay enlace.
- **`enlace_ajustar_motivo`**, en `DetalleGmlApi` y en `RevisarRespuestaApi` (nuevo nombre de la respuesta 201 del `POST`): dice por qué no hay enlace, para que la pantalla no muestre un botón muerto sin explicación.
- **`heredada_de.nombre`** legible también en el detalle («cubierta por H · Urbano» en vez de una clave).
- **`nota_corta` se valida al inicio de `revisar()`**, antes de cualquier lectura (§3.3).
- **`SeguimientoApi.excluidas.real_ventana`**: la nota al pie de filas sin reparto dice también cuánta venta de la ventana queda fuera.
- **`PorTiendaApi.fecha_apertura` y `fecha_cierre`**: el detalle por tienda dice «no comparable: abrió el …» o «cerró el …» con la fecha de `tiendas` (§4.1).
- **Columna «Revisión» solo con la referencia por defecto** (§4.1), además de solo en el segmento «Red».

**Hallazgos de seguridad** (sin bloqueantes ni importantes):
- **H-1, aceptado.** `POST /api/seguimiento/revisiones` no tiene límite de frecuencia ni unicidad, y la tabla no se puede vaciar. Se acepta porque solo lo usan admin y planner y la foto la arma el servidor (1 a 2 KB por fila). Si la pantalla se abre a más roles, poner un límite por usuario, nodo y ventana. Anotado en la decisión 177.
- **H-2, mitigado.** El resumen que piden los avisos de Inicio y de Proyección es la lectura más cara del módulo; un F5 repetido podría ocupar el semáforo y dar `503 lectura_lenta` a otros planners. Lo mitigan la caché por contenido, el semáforo compartido con M14 y que el resumen nunca responde 5xx. Queda vigilar el tiempo de la primera lectura en el hito.
- **H-3, por diseño.** Una revisión no se corrige ni se retira; un error se corrige registrando otra encima. El checklist lo advierte antes de los pasos que escriben. Anotado en la decisión 177.

**Pendiente.**
- **QA #7.** Los porcentajes negativos se redondean con `Math.round` en `src/components/direccion/formato.ts`, que comparte M14: `Math.round` redondea los medios hacia arriba, así que −16,75 % se ve −16,7 % (debería verse −16,8 %). El caso del GM sintético de §6.1 lo muestra. Como el arreglo cambia también lo que muestra M14, queda para un ajuste aparte.
- **No verificado:** el recorrido en el navegador (escritorio y 390 px), el tiempo de la primera lectura con el volumen real y la medición de `venta_seguimiento` (objetivo: lista < 3 s y < 2 MB, detalle < 1 s). Quedan para el hito.
- La reparación de la cerrada guardada antes de la decisión 149 sigue esperando a Javier (P7).
