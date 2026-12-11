# M16 c · Inicio › Cobertura: desempeño por agrupación de marca

> **Numeración (2026-12-11):** la `0.33.6 · M16` registró la 482 (rediseño del indicador). Las decisiones de esta ficha, numeradas aquí 482–488, se corren al construirla y empiezan en la siguiente libre. A la 16b, en pausa, le tocan las que sigan. **Pendiente de las preguntas de Javier (§ preguntas): ¿agrupación de marca o mundo? ¿Fila «Todas las agrupaciones»?** Las verificaciones V1–V6 no se han corrido.

> **Estado: especificación** del `arquitecto` (opus), 2026-12-11, sobre HEAD `a3db744` (`0.33.5 · M16`). Sin construir.
>
> - **Pedido de Javier (2026-12-11):** abrir el indicador de Inicio, que hoy va por Total, por comprador y por género, también **por agrupación de marca** (`agrupaciones_marca`, las del Flujo), en una tabla más, «Desempeño por agrupación de marca», con las mismas columnas: % de líneas y % de venta en las cuatro bandas (< 2, 2–4, 4–8, > 8, con el IMI real, decisión 480) y «Completa hasta».
> - **Ficha madre:** [`16-inicio-cobertura-lineas.md`](16-inicio-cobertura-lineas.md) (§14, `0.33.4` y `0.33.5`). Código: `src/lib/cobertura/*`.
> - **Número:** `16c` (la `16b`, temporada, está en pausa). Commits `M16:`. Decisiones **482 a 488** (la última registrada es la **481**). **La 16b reservaba «desde la 482» al retomarse; con esta ficha, la 16b pasa a la siguiente libre (hoy, la 489).**
> - **Migración: ninguna. Rutas nuevas: ninguna.** `GET /api/cobertura` suma campos (§3).
> - **Versión propuesta:** el parche siguiente libre, `0.33.6 · M16` (regla de las decisiones 467, 474 y 479). Hito: la siguiente sección libre del checklist (hoy, **AU**).
> - **Convivencia:** otro agente está rediseñando en paralelo el indicador en tarjetas y tablas separadas y deja una tabla reutilizable para esta tercera vista. Esta ficha no toca bandas, colores ni la forma de las otras dos tablas: entrega las filas (`FilaIndicador`) y la pantalla las pinta con esa tabla (§4). Quien cierre segundo rebasa sobre el otro; `git add` por ruta.
> - **Datos: la verificación en la base NO se pudo correr en esta sesión.** El arquitecto no tuvo el MCP de Supabase ni credenciales de `vector-two` (`tzjsxzmsvvhxyiooihyq`). Las consultas están en §10 (solo `select`, nunca en `lukers-compras`) y se corren en la T0. La recomendación se apoya en el diseño de la Mesa, que ya reparte cada lámina en varias agrupaciones (§2.2), y no depende de esos conteos: estos solo fijan el tamaño de la respuesta (§3.3) y cuántas láminas usan los respaldos del reparto (§5, R-A2).

## 1. Objetivo

Que Javier vea, para el mes elegido, qué parte de la cobertura está en quiebre, baja, sana o en exceso **dentro de cada agrupación de marca** (ULTRA LOW, MID VALUE, VALOR, RECONOCIDO, PREMIUM o las que tenga el maestro). Hoy el indicador solo dice cómo está cada lámina en conjunto, y una lámina «sana» puede esconder una agrupación sin stock y otra con exceso. La tabla nueva usa la misma aritmética, el mismo mes, «Mis GM» y el mismo interruptor que las otras dos, sin lecturas nuevas pesadas.

## 2. Modelo de datos

Sin tablas ni columnas nuevas. Lo que cambia es qué se cuenta.

### 2.1 Qué es una «línea» en esta tabla

| Opción | Qué es | Veredicto |
|---|---|---|
| **(a) Lámina × agrupación**, cada una con su IMI | Cada lámina se parte en una **parte** por agrupación. Stock y llegadas de cada parte son exactos (ya vienen por GML × agrupación). La venta de la lámina se reparte con un peso | **Recomendada** |
| (b) Agrupación dominante | La lámina entera va a la agrupación con más peso | Descartada |

**Por qué se descarta (b):**

1. **La Mesa ya reconoce que una lámina tiene varias agrupaciones.** Cada lámina tiene una tabla de mix por agrupación (`AgrupacionLaminaApi`, `mix.ts`). Al aprobar se guarda el mix efectivo (`foto.mix_efectivo`, y `mix_por_gml` si tiene varios GML), y la escritura en la proyección reparte `Y+1` por agrupación con ese mix (`repartirPorMix`, `src/lib/mesa/escritura.ts`). Asignar la lámina entera a una sola agrupación contradice ese modelo.
2. **Casi ninguna lámina es pura.** VARIOS, OTROS y SIN MARCA van siempre a MID VALUE (decisión del 2026-10-06; VARIOS pesaba ~7 % del stock). En la práctica, toda lámina con esas marcas tiene MID VALUE además de las agrupaciones de sus marcas propias. Con (b), MID VALUE se quedaría con láminas enteras de VALOR o RECONOCIDO, o al revés, y la fila de cada agrupación mezclaría stock y venta de otras.
3. **(b) esconde justamente lo que la tabla debe mostrar:** dentro de la lámina, el stock de una agrupación no cubre la venta de otra.

La T0 (§10, V2 y V3) cuantifica cuántas láminas tienen más de una agrupación y el peso de la principal. Aunque la mediana de la principal pasara del 90 %, (a) da el mismo resultado que (b) en esas láminas y no se equivoca en las demás, así que la recomendación no cambia.

### 2.2 El peso para repartir la venta de la lámina

Stock y llegadas no se reparten: el contexto de stock de la mesa ya los trae por GML × agrupación (`ContextoStock.stockPorGml`, `candidatasPorGml` y `recepcionesPorGml` son `HechoAgrupacion` con `agrupacion_marca_id`). Hoy `servicio.ts` los suma por GML (`sumaPorGml`) y pierde la agrupación. Solo la **venta** de la lámina (cierre − vendido de `Y`, total de `Y+1` con aperturas y ×k de Infantil) viene por lámina y necesita un peso.

| Peso | Lecturas nuevas | Qué refleja | Problema |
|---|---|---|---|
| **Proyección del Flujo por GML × agrupación, mes a mes** | **Ninguna.** `leerMesesDeAnio` ya devuelve `agrupacion_marca_id` por fila. Hoy `mesesDeAnio` (servicio) lo suma por GML | Es la **demanda del Flujo** (`proyeccion_filas` es GML × agrupación). Cuando una aprobación se escribe en la viva, lleva el mix de la Mesa (la escritura reparte con él). Trae la estacionalidad propia de cada agrupación | Una lámina aprobada y **aún no escrita** usa el mix de la viva, no el aprobado (riesgo 2, pregunta 2) |
| Mix de la Mesa (fijadas + base) | La venta trienal por agrupación (`ventaPorAgrupacion`, con semáforo) y las versiones de 212 láminas. Con mix fijado o aprobado, además las fotos (≤ 256 KB cada una) | Lo que el planner fijó | Caro. `resumenesDeLaminas` con `soloCifras` no lo lee. Es anual, sin curva por agrupación |
| Venta real de los últimos 12 meses | Venta por agrupación (con semáforo) | El pasado | No ve los cambios de mix que ya se decidieron ni la estacionalidad proyectada |

**Recomendación: la proyección del Flujo, mes a mes**, que es la misma de la que Inicio ya toma la curva (decisión 303). Para la lámina `L` (todos sus vínculos, como hoy para la curva), la agrupación `a` y el mes `m` de la grilla:

```
P[a][m] = Σ_{g ∈ L} meses del año de m (Y o Y+1) de las filas (g, a), en el mes de calendario de m      (venta_extra: los de Y+1)
w[a][m] = P[a][m] ÷ Σ_a P[·][m]
venta_a[m] = venta_L[m] × w[a][m]        venta_extra_a[j] = venta_extra_L[j] × w[a][mes de j]
```

**Respaldos**, en orden, cuando `Σ_a P[·][m] = 0` y la lámina tiene venta ese mes:

1. El peso **anual** de la lámina en el año siguiente (`Y+1`); si es 0, el de `Y`.
2. El peso del **subtotal** (mismo género o subgénero y mundo; el mismo respaldo que la curva, decisión 303), primero del mes y después anual. La línea lleva el aviso `agrupacion_de_grupo`.
3. El peso del **grupo de pantalla** (Hombre, Mujer, Infantil), con el mismo aviso.

Sin proyección del Flujo (`proyeccion_ausente`) no hay peso posible. No se arma la tabla, y la pantalla lo dice (§4).

### 2.3 Diagrama

```
contextoStockEstricto ─► stockPorGml · candidatasPorGml · recepcionesPorGml   (ya por GML × agrupación; hoy se suman por GML)
leerMesesDeAnio(Y), (Y+1) ─► cacheMeses por GML × agrupación (hoy por GML)  ─► curva de la lámina (Σ agrupaciones, sin cambio)
                                                                             └► pesos w[a][m] (R-A2)
leerNombresAgrupacionesMarca ‖ leerAgrupacionesActivas ─► CoberturaApi.agrupaciones (nombre, orden, activa)
insumos.ts: armarCobertura ─► LineaCoberturaApi (sin cambio) + por_agrupacion: ParteAgrupacionApi[]
calculo.ts: indicadorPorAgrupacion (navegador) ─► «Todas las agrupaciones» + una fila por agrupación (filaDeLineas)
```

## 3. Contratos de API

### 3.1 `GET /api/cobertura` (sin cambio de ruta, guard ni entrada)

`requireUser`, `coberturaQuerySchema = z.strictObject({})`, los mismos errores (`409 sin_mes`, `503 stock_no_disponible`, `503 lectura_lenta`, `500`). La respuesta `{ data: CoberturaApi }` suma:

```ts
// src/lib/cobertura/tipos-api.ts

/** Una agrupación de marca de la tabla «Desempeño por agrupación de marca». */
export type AgrupacionCoberturaApi = { id: string; nombre: string; orden: number | null; activa: boolean };

/**
 * La parte de una línea (lámina) en una agrupación de marca, en forma de tupla para no repetir claves (cientos de partes):
 * [índice en `CoberturaApi.agrupaciones`, stock de k', llegadas firmes, llegadas posibles, venta, venta_extra].
 * `firmes` / `posibles` en `null` = todo 0. `venta` y `venta_extra` van a una décima, como las de la línea (§13, punto 30, de la ficha 16).
 * Σ de las partes = la línea (R-A1).
 */
export type ParteAgrupacionApi = [
  agrupacion: number,
  stock_ini: number,
  firmes: number[] | null,
  posibles: number[] | null,
  venta: number[],
  venta_extra: number[],
];

// en CoberturaApi:
agrupaciones: AgrupacionCoberturaApi[];   // las que tienen alguna parte, por `orden` y nombre; [] sin proyección del Flujo

// en LineaCoberturaApi:
por_agrupacion: ParteAgrupacionApi[];      // solo partes con algo (R-A5); [] sin proyección del Flujo

// en CodigoAvisoLinea:
| "agrupacion_de_grupo"                    // el peso del reparto salió del subtotal o del grupo (R-A2, respaldos 2 y 3)
```

- **Comprador.** `recortarParaRol` arma la línea con una **lista de campos permitidos**. Se agrega `por_agrupacion`, porque solo trae stock, llegadas y venta por mes, lo mismo que ya ve en la línea (decisión 310). `agrupaciones` viaja en `...resto`. Prueba A-8.
- **Lecturas nuevas:** solo los nombres del maestro de agrupaciones, dentro del cálculo cacheado, con dos lectores que ya existen y sin cambiarlos: `leerNombresAgrupacionesMarca` (`src/lib/proyeccion/consultas.ts`: todas, con `orden`) y `leerAgrupacionesActivas` (`src/lib/mesa/consultas.ts`). Son 5 filas. `src/lib/proyeccion/` no se toca (C-12 de la ficha 16).
- **Cambios en `servicio.ts`:**
  - `cacheMeses` guarda `Record<gml, Record<agrupación, number[]>>` en vez de `Record<gml, number[]>`. Es la misma lectura, sin agregar.
  - `stock.porGml` deja de sumarse antes de entrar a `insumos.ts`: entran los `HechoAgrupacion`, y `insumos.ts` suma para la línea y separa para las partes.
  - `candidatas` y `recepciones` conservan `agrupacion_marca_id` (campo aditivo en `CandidataCobertura` y `RecepcionCobertura`).

### 3.2 Caché y `VERSION_METODO_COBERTURA`

- **`VERSION_METODO_COBERTURA` pasa de 3 a 4**, porque cambia la forma de lo cacheado. Si la 16b u otra tanda la sube antes, esta suma una más.
- **La clave no cambia.** Lo que mueve el reparto ya está en ella:
  - la proyección: `clavesCache(huella).proyeccion`, que incluye la revisión de la viva;
  - las compras y el stock: `compras`, `repartos` y `stock`;
  - el cambio de agrupación de una marca: `config`.

  Los nombres de las agrupaciones son maestro y, como los demás, tardan hasta 5 min en verse (decisión 311, punto 21 de la ficha 16).
- Nada por usuario en la caché. «Mis GM» y el recorte se aplican después, como hoy.

### 3.3 Tamaño de la respuesta

Hoy: 322 KB sin comprimir con el escenario sintético de escala real (212 láminas × 3 GML) y 31 KB con gzip (§13, punto 30, de la ficha 16). El tope de §3.3 es de **400 KB sin comprimir**.

Cada parte en tupla ocupa unos **110 a 190 bytes**: 16 ventas a una décima, el stock y dos series de llegadas, en `null` si están vacías. El número de partes sale de la T0 (V4). Con 3 a 4 agrupaciones por lámina (estimado, sin verificar), son 640 a 850 partes, es decir **+70 a +160 KB**, y la respuesta quedaría entre **390 y 480 KB**. Lo más probable es que pase de 400 KB.

**Propuesta (decisión 486):**

- El tope pasa a **600 KB sin comprimir y 80 KB con gzip**. El tope existe para la transferencia y el análisis en el celular: con gzip (~10:1) se transfieren menos de 60 KB, y analizar 600 KB de JSON toma pocos milisegundos.
- `qa` mide con 300 láminas × 4 agrupaciones y en producción.
- Si pasa de 600 KB, la primera palanca es la reserva de §13, punto 30, de la ficha 16: quitar `genero_id`, `mundo_id` y `linea_id` de `gml[]`, unos −40 KB.
- La segunda es mover `por_agrupacion` a una ruta propia, `GET /api/cobertura/agrupaciones` (`requireUser`, misma caché), que pide solo la tercera tabla. Sería una versión menor, por la ruta nueva.

*Descartado:*

- Calcular las filas en el servidor (unos 15 KB). Rompe la decisión 313: el mes, «Mis GM» y el interruptor se recalculan en el navegador.
- Mandar los pesos en vez de la venta por parte. Ocupan lo mismo o más: 24 pesos por año de calendario frente a 16 ventas.

## 4. Pantallas

**Dónde:** Inicio, tercera tabla del indicador, debajo de «Por género», con la tabla reutilizable que deja el rediseño en curso. Recibe filas `{ clave, nombre, tipo, f: FilaIndicador }` con las mismas columnas y colores. La ven los **cuatro roles** (decisión 481: el comprador ve todo el indicador).

| Elemento | Detalle |
|---|---|
| Título | «Desempeño por agrupación de marca» |
| Primera frase, a la vista | «Cada línea se parte en sus agrupaciones de marca: el stock y las llegadas son los de cada agrupación, y la venta de la línea se reparte con el peso de cada agrupación en la proyección del Flujo.» |
| Filas | «Todas las agrupaciones» (con el estilo de la fila Total; pregunta 3) y una por agrupación en el `orden` del maestro. Una agrupación inactiva que todavía tiene stock o llegadas sale con «(inactiva)», al final |
| Columnas | Las mismas del indicador: Líneas, las cuatro bandas en % de líneas y en % de venta, y «Completa hasta *dic-27*». «Líneas» lleva `Ayuda`: «Aquí cada línea cuenta una vez por cada agrupación en la que tiene stock, llegadas o venta.» |
| Controles | Ninguno propio. Respeta el mes elegido, «Mis GM» y el interruptor «Incluir compras sin OC», como las otras dos tablas. Se recalcula en el navegador |
| Sin proyección del Flujo | En lugar de la tabla, un `Alert`: «Sin proyección del Flujo no se puede repartir la venta por agrupación de marca.» |
| Aviso de reparto | Si alguna línea usó el respaldo (`agrupacion_de_grupo`), una nota bajo la tabla: «*n* líneas no tienen venta proyectada por agrupación: su venta se repartió con el peso de su mundo o de su género.» |
| Celular (375 px) | Las mismas tarjetas que las otras dos tablas, con el título «Por agrupación de marca» |

### 4.1 Cómo cuadra con el Total (texto de ayuda, `Ayuda` junto al título)

> **Esta tabla no suma el Total de arriba.** Arriba, cada línea es una sola unidad y el stock de una agrupación cubre la venta de otra. Aquí cada agrupación de la línea va por su cuenta: si en una línea VALOR tiene stock de sobra y MID VALUE no tiene, arriba la línea puede salir Sana y aquí sale una vez en Exceso y otra en Quiebre. Por eso aquí suele haber más líneas en los extremos. Como cada línea cuenta una vez por agrupación, «Todas las agrupaciones» tiene más líneas que el Total. Las filas de las agrupaciones sí suman «Todas las agrupaciones», en líneas y en venta, y la venta que pondera los % es la misma del Total, repartida.

Qué cuadra y qué no (R-A1 y R-A4):

| Magnitud | ¿Σ agrupaciones = «Todas»? | ¿«Todas» = Total? |
|---|---|---|
| Stock de `k'`, llegadas por serie, venta por mes | Sí | **Sí**: es una partición exacta de cada línea |
| Venta de `Y+1` que pondera los % | Sí | Sí, salvo las partes o líneas sin IMI en el mes, que no ponderan en ninguno de los dos lados |
| Líneas (conteo) | Sí | **No**: «Todas» cuenta partes (≥ Total) |
| % por banda | No se suman (son %) | **No**: cada parte se quiebra o sobra sola; sin préstamo entre agrupaciones (R-A3) |
| Completa hasta | Igual | **No**: una parte se agota aunque la línea no |

### 4.2 Excel (`hojasCobertura`)

- Hoja **`indicador`:** un bloque más, después de los géneros: «Agrupación · *todas*» y «Agrupación · *nombre*», con las mismas columnas. Usa todas las líneas, con el mes y el interruptor de la pantalla, como el resto de la hoja (punto 25 de la ficha 16).
- Hoja nueva **`por_agrupacion`** (pregunta 4, defecto sí): una fila por parte, con Género · Subgénero · Mundo · Línea · Agrupación · Stock cierre *nov-26* · Llega *dic-26 a dic-27* · Venta *dic-26 a dic-27* · `IMI <mes>` × meses. Usa todas las líneas. Sirve para auditar una fila de la tabla.
- Hoja `cobertura`: sin cambios. El Excel de la Mesa recibe lo mismo por `hojasCobertura`.

## 5. Reglas de negocio (cada una con su prueba en `tests/cobertura.*.test.ts`)

- **R-A1 · Partición exacta.** Para cada línea, Σ de sus partes = la línea, con tolerancia 1e-6 y sin redondear: `stock_ini`, cada mes de `firmes` y `posibles`, cada mes de `venta` y `venta_extra`. Por eso el cuadre de stock y llegadas de §5.9 de la ficha 16 sigue igual.
- **R-A2 · Peso de la venta.** Es la proyección del Flujo por GML × agrupación, en el mes de calendario y del año de cada mes de la grilla (§2.2), con los respaldos en orden: anual de `Y+1`, anual de `Y`, subtotal y grupo. En cada mes con venta, los pesos son ≥ 0 y suman 1. Los GML de la lámina son todos sus vínculos, mal clasificados incluidos, como la curva (decisión 303). El peso no lee la Mesa, la venta real ni el mix fijado.
- **R-A3 · IMI de cada parte con la misma función.** `imiDeLinea` y `calcularLinea` de `calculo.ts`, sin préstamo de stock entre agrupaciones: cada parte tiene su piso en 0.
- **R-A4 · Filas.** La fila de una agrupación es `filaDeLineas(partes de esa agrupación)` y «Todas» es `filaDeLineas(todas las partes)`, con la misma aritmética que el Total (Σ end ÷ Σ avg, decisión 307; bandas con el IMI real, decisión 480). Σ `conteo` de las filas = `conteo` de «Todas», y Σ `sumas.venta` de las filas = `sumas.venta` de «Todas».
- **R-A5 · Qué partes existen.** Una parte existe si su agrupación tiene, en la lámina, stock > 0, una llegada > 0 en cualquier serie o venta > 0 en algún mes, incluida `venta_extra`. Sin nada, no viaja: su IMI sería nulo de todos modos.
- **R-A6 · Agrupación inactiva o desconocida.** Sale como fila propia («(inactiva)», o «Sin nombre» si el id no está en el maestro), al final. Ninguna unidad se pierde.
- **R-A7 · Sin proyección del Flujo:** `agrupaciones = []` y `por_agrupacion = []` en todas las líneas, y la tabla no se arma. El resto de Inicio no cambia.
- **R-A8 · Alcance.** La tabla usa las mismas líneas que el indicador: «Mis GM» filtra por la línea (`mia` de la lámina) y el interruptor suma o no las posibles de cada parte.
- **R-A9 · Comprador.** `recortarParaRol` conserva `por_agrupacion` y `agrupaciones`, con `COMPRADOR_VE_CIFRAS_PLAN` en `true` o en `false`. El aviso `agrupacion_de_grupo` no delata el plan y se conserva.
- **R-A10 · Nada fuera de `src/lib/cobertura/` cambia de comportamiento.** No se tocan archivos de `src/lib/flujo/` ni de `src/lib/proyeccion/` (C-12). La curva, la venta, el IMI y el indicador de cada línea dan exactamente lo de `0.33.5`.

## 6. Criterios de aceptación

### 6.1 Pruebas vitest (cifras inventadas, agrupaciones «AG-1» y «AG-2»)

**Lámina G** (la tabla no suma el Total): stock `k'` AG-1 3 000 y AG-2 0; venta 500 por mes en toda la grilla y en `venta_extra` (dic-26 = cierre − vendido = 500); proyección 50 % / 50 % todos los meses; sin llegadas. En dic-26:

| | end | avg | IMI | Banda |
|---|---|---|---|---|
| Lámina G (Total) | 2 500 | 500 | 5,0 | Sano |
| G · AG-1 | 2 750 | 250 | 11,0 | Exceso |
| G · AG-2 | 0 | 250 | 0,0 | Quiebre |

Indicador de dic-26 con solo G: Total, 1 línea y Sano 100 %. «Todas las agrupaciones», 2 líneas: Quiebre 50 % y Exceso 50 % en líneas; en venta, 50 % y 50 % (3 000 de `Y+1` cada una).

| # | Archivo | Qué prueba |
|---|---|---|
| A-1 | `cobertura.agrupacion.test.ts` (nuevo) | R-A1 con G y con una lámina de dos GML (uno mal clasificado), llegadas firmes, posibles y vencidas y recepciones: las partes suman la línea mes a mes |
| A-2 | ídem | R-A2, pesos por mes: proyección AG-1 en ene 100 y feb 0, AG-2 en ene 0 y feb 100 → toda la venta de ene a AG-1 y la de feb a AG-2. Un mes con las dos en 0 usa el peso anual de `Y+1`. Lámina sin filas en la proyección → peso del subtotal y aviso `agrupacion_de_grupo`. Subtotal sin filas → peso del grupo. Con `k' = dic`, sin meses de `Y` |
| A-3 | ídem | R-A3 y R-A4: la tabla de G; Σ `conteo` de las filas = «Todas»; Σ `sumas.venta` de las filas = «Todas»; «Todas» ≠ Total en conteo y en bandas |
| A-4 | ídem | R-A5: no viaja una parte sin stock, llegadas ni venta; `firmes` o `posibles` en `null` si son todo 0, y la pantalla los lee como ceros |
| A-5 | ídem | R-A6: agrupación inactiva con stock → fila «(inactiva)» al final; id ausente del maestro → «Sin nombre» |
| A-6 | ídem | R-A7: sin proyección, `agrupaciones = []`, `por_agrupacion = []` y las líneas idénticas a `0.33.5` |
| A-7 | `cobertura.calculo.test.ts` | `indicadorPorAgrupacion` respeta «Mis GM», el interruptor y el mes (R-A8); bandas con el IMI real (bordes 1,99, 3,99 y 8,01 en una parte) |
| A-8 | `cobertura.servicio.test.ts` | R-A9: `recortarParaRol` conserva los campos con `true` y con `false`. `VERSION_METODO_COBERTURA = 4` entra en `claveCobertura`. Con un contexto de stock simulado por GML × agrupación, el `stock_ini` de cada línea es el de `0.33.5` (R-A10) |
| A-9 | `cobertura.insumos.test.ts` | Tamaño: escenario de 300 láminas × 4 agrupaciones < 600 KB de JSON; venta de las partes a una décima |
| A-10 | `cobertura.excel.test.ts` | Bloque «Agrupación · …» en `indicador`; hoja `por_agrupacion` con una fila por parte; Σ de la venta de las partes de una línea = su «Venta Mesa» (± 0,05 × partes) |
| A-11 | `cobertura.estatico.test.ts` | `src/lib/cobertura/` sigue sin `.from(`; ningún commit `M16:` toca `src/lib/flujo/` ni `src/lib/proyeccion/` |
| A-12 | `cobertura.render.test.ts` | La tercera tabla con «Todas las agrupaciones», la `Ayuda` de §4.1, el `Alert` sin proyección y la nota de reparto |

Antes de cada commit: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`.

### 6.2 Pasos del checklist (sección AU o la siguiente libre; en Railway, sin escribir nada)

- [ ] Inicio muestra «Desempeño por agrupación de marca» debajo de «Por género», con «Todas las agrupaciones» y una fila por agrupación en el orden del maestro.
- [ ] Las líneas de las filas suman las de «Todas las agrupaciones», que son más que las del Total. La `Ayuda` del título explica por qué.
- [ ] En el Excel, hoja `por_agrupacion`: en una línea de un solo GML, el stock de cada agrupación coincide con el de esa fila en el Flujo (Compras › Flujo, mismo mes publicado), y la venta de sus partes suma su «Venta Mesa».
- [ ] Una línea Sana arriba con una agrupación en Quiebre aparece así en la hoja `por_agrupacion` (buscar una; si no hay, anotarlo).
- [ ] Al cambiar el mes, «Mis GM» y «Incluir compras sin OC», la tabla cambia junto con las otras dos.
- [ ] Como comprador, la tabla se ve igual.
- [ ] En el celular (375 px), tarjetas como las otras dos tablas.
- [ ] Hoja `indicador` con el bloque «Agrupación · …».

## 7. Fuera de alcance

- La grilla por agrupación (desplegar una línea en sus agrupaciones). Si Javier la quiere, va en otra tanda: los datos ya viajan.
- Cruzar agrupación con género o con comprador (pregunta 5).
- Leer el mix de la Mesa o de la foto de aprobación como peso (pregunta 2).
- Por mundo: ya está en la grilla como subtotal; ver la pregunta 1.
- Cambiar el Total, por comprador o por género, las bandas o la ficha 16b.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| La respuesta pasa del tope | Tope de 600 KB y 80 KB con gzip, medido en `qa` y en producción; dos palancas en orden (§3.3) |
| Lámina aprobada y aún no escrita en la viva: el peso es el mix de la viva, no el aprobado | La ayuda dice «peso en la proyección del Flujo». Pregunta 2. Al escribir, se alinea sola (cambia la revisión de la viva y con ella la clave) |
| Una marca que cambia de agrupación: el stock sigue la configuración nueva y las filas de la proyección quedan en la vieja hasta que se recalculen | `config` está en la clave. La parte de la agrupación vieja queda con venta y sin stock (quiebre) y la nueva con stock sin venta (exceso) hasta recalcular la proyección. Es lo mismo que ve el Flujo |
| Leer «Todas las agrupaciones» como si fuera el Total | Fila con nombre propio, `Ayuda` y la tabla de §4.1 |
| Choque con el rediseño en paralelo | Esta ficha solo entrega filas; la pantalla usa la tabla reutilizable. Quien cierre segundo rebasa |

## 9. Decisiones propuestas (482 a 488; se registran al construir)

- **482 · El indicador de Inicio suma «Desempeño por agrupación de marca»; ahí la unidad es la lámina × agrupación**, con su propio IMI. Stock y llegadas son los de la agrupación, sin reparto. *Descartado:* asignar la lámina a su agrupación dominante, porque la Mesa ya reparte cada lámina en varias agrupaciones y VARIOS, OTROS y SIN MARCA ponen MID VALUE en casi todas. No cambia la decisión 300, que sigue valiendo para el Total, por comprador, por género, la grilla y el Excel.
- **483 · La venta de la lámina se reparte con la proyección del Flujo por GML × agrupación, mes a mes.** Respaldos: anual de `Y+1`, anual de `Y`, subtotal y grupo, con aviso. Sin proyección, no hay tabla. *Descartado:* el mix de la Mesa (lecturas caras y anual) y la venta real (mira atrás).
- **484 · La tabla no suma el Total, y lo dice.** Va con la fila «Todas las agrupaciones», que sí es la suma de sus filas en líneas y en venta. No hay préstamo de stock entre agrupaciones de una lámina.
- **485 · Agrupación inactiva o desconocida, fila propia al final**; ninguna unidad se pierde.
- **486 · Contrato.** `CoberturaApi.agrupaciones` y `LineaCoberturaApi.por_agrupacion` (tupla `ParteAgrupacionApi`, en la lista de campos permitidos del comprador) y el aviso `agrupacion_de_grupo`. `VERSION_METODO_COBERTURA = 4`. El tope de la respuesta pasa de 400 KB a **600 KB sin comprimir y 80 KB con gzip**; si se pasa, primero se quitan los ids redundantes de `gml[]` y después `por_agrupacion` va a una ruta propia.
- **487 · Pantalla y Excel.** La tercera tabla del indicador respeta el mes, «Mis GM» y el interruptor y la ven los cuatro roles. En el Excel, un bloque en `indicador` y una hoja `por_agrupacion`.
- **488 · Versión `0.33.6 · M16`, parche, con hito en la siguiente sección libre (AU).** Sin migración ni rutas nuevas.

## 10. Anexo: verificación de datos (T0; solo `select`, proyecto `vector-two`, `tzjsxzmsvvhxyiooihyq`; **nunca** `lukers-compras`)

**Estado: pendiente.** No hubo acceso a la base en esta sesión. Se anotan solo conteos y nombres del catálogo de agrupaciones, nunca cifras de negocio. Se corre con `Y+1 = 2027`.

| # | Qué responde | Uso |
|---|---|---|
| V1 | Catálogo de agrupaciones de marca (¿existe «URBANO» como agrupación?) | Pregunta 1 |
| V2 | Láminas activas por número de agrupaciones con venta proyectada de 2027 en la viva, y peso de la principal (media, mediana, cuántas ≥ 80 % y ≥ 95 %) | §2.1; cuántas partes salen de la venta |
| V3 | Lo mismo con el stock del último mes publicado (aproximado: CD + tiendas activas, sin las reglas de reparto del Flujo) | §2.1 |
| V4 | Partes (lámina × agrupación con venta proyectada o stock) | Tamaño (§3.3) |
| V5 | Láminas sin ninguna fila de la viva con unidades en 2027 | Cuántas usan el respaldo (R-A2) |
| V6 | ¿Existe una venta proyectada por agrupación? (filas de la viva por agrupación con `meses`) | Confirma que el peso recomendado tiene datos |

```sql
-- V1
select codigo, nombre, orden, activo from public.agrupaciones_marca order by orden nulls last, nombre;

-- V2 (venta proyectada de 2027 en la viva, por lámina × agrupación)
with viva as (select id from public.proyecciones where es_viva limit 1),
lam as (
  select l.id as lamina_id, lg.gml_id
  from public.laminas l join public.lamina_gml lg on lg.lamina_id = l.id and lg.activo
  where l.activo),
pa as (
  select lam.lamina_id, f.agrupacion_marca_id, sum(t.u) as u
  from lam
  join public.proyeccion_filas f on f.gml_id = lam.gml_id and f.activo and f.proyeccion_id = (select id from viva)
  join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo and a.anio = 2027
  cross join lateral (select coalesce(sum(x), 0) as u from unnest(a.meses) as x) t
  group by 1, 2),
por as (
  select lamina_id, count(*) filter (where u > 0) as n_ag, max(u) / nullif(sum(u), 0) as principal
  from pa group by 1)
select n_ag, count(*) as laminas,
       round(avg(principal) * 100, 1) as peso_principal_medio,
       round((percentile_cont(0.5) within group (order by principal))::numeric * 100, 1) as mediana,
       count(*) filter (where principal >= 0.80) as con_80,
       count(*) filter (where principal >= 0.95) as con_95
from por group by n_ag order by n_ag;

-- V3 (stock del último mes publicado, por lámina × agrupación; aproximado)
with k as (select max(periodo) as p from public.venta_stock_vigente),
lam as (
  select l.id as lamina_id, lg.gml_id
  from public.laminas l join public.lamina_gml lg on lg.lamina_id = l.id and lg.activo
  where l.activo),
st as (
  select e.genero_mundo_linea_id as gml_id, m.agrupacion_marca_id, sum(v.stock_unidades) as s
  from public.venta_stock_vigente v
  join public.equivalencias e on e.id = v.equivalencia_id
  join public.marcas m on m.id = v.marca_id
  join public.tiendas t on t.id = v.tienda_id and t.activo
  where v.periodo = (select p from k)
  group by 1, 2),
la as (
  select lam.lamina_id, st.agrupacion_marca_id, sum(greatest(st.s, 0)) as s
  from lam join st on st.gml_id = lam.gml_id
  group by 1, 2),
por as (
  select lamina_id, count(*) filter (where s > 0) as n_ag, max(s)::numeric / nullif(sum(s), 0) as principal
  from la group by 1)
select n_ag, count(*) as laminas, round(avg(principal) * 100, 1) as peso_principal_medio,
       count(*) filter (where principal >= 0.80) as con_80
from por group by n_ag order by n_ag;

-- V4 (partes: unión de V2 y V3 por lámina × agrupación)
-- Repetir los CTE `viva`, `lam`, `pa` (de V2), `k`, `st` y `la` (de V3) y cerrar con:
-- select count(*) as partes, count(distinct lamina_id) as laminas
-- from (select lamina_id, agrupacion_marca_id from pa where u > 0
--       union
--       select lamina_id, agrupacion_marca_id from la where s > 0) x;

-- V5 (láminas que usarían el respaldo)
-- Con los CTE de V2: select count(*) from (select l.id from public.laminas l where l.activo) x
--   where not exists (select 1 from pa where pa.lamina_id = x.id and pa.u > 0);

-- V6 (existencia de venta proyectada por agrupación)
select count(*) as filas, count(distinct f.agrupacion_marca_id) as agrupaciones
from public.proyeccion_filas f
join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo and a.anio = 2027 and a.meses is not null
where f.activo and f.proyeccion_id = (select id from public.proyecciones where es_viva limit 1);
```

## 11. Preguntas abiertas para Javier (cada una con su defecto; ninguna bloquea)

1. **En tu pedido nombraste URBANO junto a VALOR y MID VALUE, pero en Vector2 URBANO es un mundo** («HOMBRE · URBANO»), no una agrupación de marca (las agrupaciones son ULTRA LOW, MID VALUE, VALOR, RECONOCIDO y PREMIUM, salvo que V1 muestre otra cosa). ¿Quieres la tabla por **agrupación de marca** o por **mundo**? *Por defecto: por agrupación de marca, como dice el título que pediste.* Por mundo sería más simple: casi toda lámina tiene un solo mundo (salvo VARIOS) y no habría que repartir la venta.
2. **¿Con qué peso se reparte la venta de cada línea entre sus agrupaciones?** *Por defecto: con la proyección del Flujo por agrupación, mes a mes, que es la demanda del Flujo y, una vez escrita la decisión de la Mesa, su mix.* La alternativa es el mix de la Mesa (lo que fijaste al aprobar), que es más lento y anual. Con el defecto, una línea aprobada pero todavía no escrita en la proyección se reparte con el mix de la proyección y no con el aprobado.
3. **¿Agregamos la fila «Todas las agrupaciones»?** Es la suma de las filas de esta tabla y no es igual al Total de arriba (§4.1). *Por defecto: sí, para que la tabla cuadre consigo misma y se vea la diferencia con el Total.*
4. **¿Agregamos al Excel una hoja con una fila por línea × agrupación** (`por_agrupacion`), para revisar de dónde sale cada fila? *Por defecto: sí.*
5. **¿Quieres además la agrupación cruzada con el género** (por ejemplo, «VALOR · Mujer») **o con el comprador?** *Por defecto: no; solo agrupación sola.*
6. **¿Te sirve el texto de ayuda de §4.1** que explica por qué esta tabla no suma el Total? *Por defecto: sí.*
