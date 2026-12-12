# M16 c · Inicio › Cobertura: desempeño por agrupación de marca, con cruces por género y por comprador

> **Numeración (2026-12-12):** la `0.33.6 · M16` registró la 482 (rediseño del indicador). Esta ficha usa las **483 a 491** (§9): de las que la versión del 2026-12-11 numeraba 482–488, las 482–487 pasan a 483–488 y la de la versión (488) pasa a 491; la 489 y la 490 son nuevas, por los cruces (§12). A la 16b, en pausa, le toca desde la **492**. **Respondida el 2026-12-12 (§11.1). V1–V6 corridas (§10.1). Lista para construir.**

> **Estado: especificación** del `arquitecto` (opus), 2026-12-11. Ajustada el 2026-12-12 con las respuestas de Javier, los resultados de V1–V6 y los cruces (§12), sobre la `0.33.6 · M16` publicada. Sin construir.
>
> - **Pedido de Javier (2026-12-11):** abrir el indicador de Inicio, que hoy va por Total, por comprador y por género, también **por agrupación de marca** (`agrupaciones_marca`, las del Flujo), en una tabla más, «Desempeño por agrupación de marca», con las mismas columnas: % de líneas y % de venta en las cuatro bandas (< 2, 2–4, 4–8, > 8, con el IMI real, decisión 480) y «Completa hasta».
> - **Pedido de Javier (2026-12-12, respuesta 5):** además, los cruces **agrupación × género** y **agrupación × comprador**, sin que la tarjeta se vuelva inmanejable (§12).
> - **Ficha madre:** [`16-inicio-cobertura-lineas.md`](16-inicio-cobertura-lineas.md) (§14, de `0.33.4` a `0.33.6`). Código: `src/lib/cobertura/*` y `src/components/inicio/*`.
> - **Número:** `16c` (la `16b`, temporada, está en pausa). Commits `M16:`. Decisiones **483 a 491** (la última registrada es la **482**). La 16b pasa a la siguiente libre, hoy la **492**.
> - **Migración: ninguna. Rutas nuevas: ninguna.** `GET /api/cobertura` suma campos (§3). Los cruces no suman nada a la respuesta: se calculan en el navegador con lo que ya viaja (§12.5).
> - **Versión: `0.34.0 · M16`**, menor, porque es una función nueva (decisión 491). Hito: sección **AV** del checklist (la AU es del rediseño, `0.33.6`).
> - **Base:** el rediseño de la `0.33.6 · M16` (decisión 482) ya está publicado y es la base de esta ficha: `TablaCobertura` exportada de `src/components/inicio/indicador-cobertura.tsx`, `DataTable` con `grupos`, `Card` con `ayuda`, `indicadorPorComprador` de `src/lib/cobertura/calculo.ts` y `src/lib/cobertura/responsables.ts`. Esta ficha los reutiliza (§4) y solo suma a `TablaCobertura` propiedades opcionales que no cambian las otras dos tablas (§4.2).
> - **Datos:** V1–V6 corridas el 2026-12-12 en `vector-two` (§10.1). Confirman que hay que repartir: 190 de las 212 láminas activas venden en 3 o más agrupaciones (V2). Salen 794 partes (V4) y 3 láminas usan el respaldo del reparto (V5).

## 1. Objetivo

Que Javier vea, para el mes elegido, qué parte de la cobertura está en quiebre, baja, sana o en exceso **dentro de cada agrupación de marca** (V1: PREMIUM, RECONOCIDO, VALOR, MID VALUE y ULTRA LOW). Hoy el indicador solo dice cómo está cada lámina en conjunto, y una lámina «sana» puede esconder una agrupación sin stock y otra con exceso. La tabla nueva usa la misma aritmética, el mismo mes, «Mis GM» y el mismo interruptor que las otras dos, sin lecturas nuevas pesadas. Con el selector «Cruzar con», cada agrupación se abre por género o por comprador para ver dónde está el problema dentro de ella (§12).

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

**Lo confirma la T0 (§10.1):** por venta proyectada de 2027, solo 6 láminas venden en una sola agrupación; 190 venden en 3, 4 o 5, y el peso medio de la principal va del 54 % (5 agrupaciones) al 74 % (2). Por stock de nov-26 pasa lo mismo: 180 láminas tienen stock en 3 o más agrupaciones (V3).

### 2.2 El peso para repartir la venta de la lámina

Stock y llegadas no se reparten: el contexto de stock de la mesa ya los trae por GML × agrupación (`ContextoStock.stockPorGml`, `candidatasPorGml` y `recepcionesPorGml` son `HechoAgrupacion` con `agrupacion_marca_id`). Hoy `servicio.ts` los suma por GML (`sumaPorGml`) y pierde la agrupación. Solo la **venta** de la lámina (cierre − vendido de `Y`, total de `Y+1` con aperturas y ×k de Infantil) viene por lámina y necesita un peso.

| Peso | Lecturas nuevas | Qué refleja | Problema |
|---|---|---|---|
| **Proyección del Flujo por GML × agrupación, mes a mes** | **Ninguna.** `leerMesesDeAnio` ya devuelve `agrupacion_marca_id` por fila. Hoy `mesesDeAnio` (servicio) lo suma por GML | Es la **demanda del Flujo** (`proyeccion_filas` es GML × agrupación). Cuando una aprobación se escribe en la viva, lleva el mix de la Mesa (la escritura reparte con él). Trae la estacionalidad propia de cada agrupación | Una lámina aprobada y **aún no escrita** usa el mix de la viva, no el aprobado (§8) |
| Mix de la Mesa (fijadas + base) | La venta trienal por agrupación (`ventaPorAgrupacion`, con semáforo) y las versiones de 212 láminas. Con mix fijado o aprobado, además las fotos (≤ 256 KB cada una) | Lo que el planner fijó | Caro. `resumenesDeLaminas` con `soloCifras` no lo lee. Es anual, sin curva por agrupación |
| Venta real de los últimos 12 meses | Venta por agrupación (con semáforo) | El pasado | No ve los cambios de mix que ya se decidieron ni la estacionalidad proyectada |

**Decisión (respuesta 2 de Javier): la proyección del Flujo, mes a mes**, que es la misma de la que Inicio ya toma la curva (decisión 303). V6 confirma que tiene datos: 2 844 filas de la viva con meses de 2027, en las 5 agrupaciones. Para la lámina `L` (todos sus vínculos, como hoy para la curva), la agrupación `a` y el mes `m` de la grilla:

```
P[a][m] = Σ_{g ∈ L} meses del año de m (Y o Y+1) de las filas (g, a), en el mes de calendario de m      (venta_extra: los de Y+1)
w[a][m] = P[a][m] ÷ Σ_a P[·][m]
venta_a[m] = venta_L[m] × w[a][m]        venta_extra_a[j] = venta_extra_L[j] × w[a][mes de j]
```

**Respaldos**, en orden, cuando `Σ_a P[·][m] = 0` y la lámina tiene venta ese mes:

1. El peso **anual** de la lámina en el año siguiente (`Y+1`); si es 0, el de `Y`.
2. El peso del **subtotal** (mismo género o subgénero y mundo; el mismo respaldo que la curva, decisión 303), primero del mes y después anual. La línea lleva el aviso `agrupacion_de_grupo`.
3. El peso del **grupo de pantalla** (Hombre, Mujer, Infantil), con el mismo aviso.

V5: hoy 3 láminas no tienen venta de 2027 en la viva y usan los respaldos 2 o 3.

Sin proyección del Flujo (`proyeccion_ausente`) no hay peso posible. No se arma la tabla, y la pantalla lo dice (§4).

### 2.3 Diagrama

```
contextoStockEstricto ─► stockPorGml · candidatasPorGml · recepcionesPorGml   (ya por GML × agrupación; hoy se suman por GML)
leerMesesDeAnio(Y), (Y+1) ─► cacheMeses por GML × agrupación (hoy por GML)  ─► curva de la lámina (Σ agrupaciones, sin cambio)
                                                                             └► pesos w[a][m] (R-A2)
leerNombresAgrupacionesMarca ‖ leerAgrupacionesActivas ─► CoberturaApi.agrupaciones (nombre, orden, activa)
insumos.ts: armarCobertura ─► LineaCoberturaApi (sin cambio) + por_agrupacion: ParteAgrupacionApi[]
aplicarResponsables (después de la caché, sin cambio) ─► lineas[].responsables · responsables
───────────────────────────────────────────── navegador ─────────────────────────────────────────────
calculo.ts: partesDeLinea ─► ParteCalculada[] (calcularLinea de cada parte; una vez por respuesta e interruptor)
            indicadorPorAgrupacion(partes del alcance, agrupaciones, mes, bandas, cruce)
              ├► «Todas las agrupaciones» = filaDeLineas(todas las partes)
              ├► una fila por agrupación  = filaDeLineas(partes de a)
              └► subfilas (§12): Género    → indicador(partes de a).hombre | mujer | infantil
                                 Comprador → indicadorPorComprador(partes de a, responsablesDe, responsables)
indicador-cobertura.tsx: TablaCobertura (la misma de comprador y género) ─► cuarta tarjeta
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

- **Los cruces no tocan el contrato.** El género de una parte es el `grupo` de su línea y sus compradores son los `responsables` de su línea, que ya viajan (el segundo, aplicado después de la caché, decisión 478). No hay parámetro `cruce` en la ruta: el selector vive en la URL de la página y se resuelve en el navegador (§12.5).
- **Comprador.** `recortarParaRol` arma la línea con una **lista de campos permitidos**. Se agrega `por_agrupacion`, porque solo trae stock, llegadas y venta por mes, lo mismo que ya ve en la línea (decisión 310). `agrupaciones` viaja en `...resto`. `responsables` ya está en la lista desde la `0.33.4`. Prueba A-8.
- **Lecturas nuevas:** solo los nombres del maestro de agrupaciones, dentro del cálculo cacheado, con dos lectores que ya existen y sin cambiarlos: `leerNombresAgrupacionesMarca` (`src/lib/proyeccion/consultas.ts`: todas, con `orden`) y `leerAgrupacionesActivas` (`src/lib/mesa/consultas.ts`). Son 5 filas (V1). `src/lib/proyeccion/` no se toca (C-12 de la ficha 16).
- **Cambios en `servicio.ts`:**
  - `cacheMeses` guarda `Record<gml, Record<agrupación, number[]>>` en vez de `Record<gml, number[]>`. Es la misma lectura, sin agregar.
  - `stock.porGml` deja de sumarse antes de entrar a `insumos.ts`: entran los `HechoAgrupacion`, y `insumos.ts` suma para la línea y separa para las partes.
  - `candidatas` y `recepciones` conservan `agrupacion_marca_id` (campo aditivo en `CandidataCobertura` y `RecepcionCobertura`).
  - `aplicarResponsables` (`responsables.ts`) no cambia.

### 3.2 Caché y `VERSION_METODO_COBERTURA`

- **`VERSION_METODO_COBERTURA` pasa de 3 a 4**, porque cambia la forma de lo cacheado. Si la 16b u otra tanda la sube antes, esta suma una más.
- **La clave no cambia.** Lo que mueve el reparto ya está en ella:
  - la proyección: `clavesCache(huella).proyeccion`, que incluye la revisión de la viva;
  - las compras y el stock: `compras`, `repartos` y `stock`;
  - el cambio de agrupación de una marca: `config`.

  Los nombres de las agrupaciones son maestro y, como los demás, tardan hasta 5 min en verse (decisión 311, punto 21 de la ficha 16).
- Nada por usuario en la caché. «Mis GM», los responsables y el recorte se aplican después, como hoy. El cruce por comprador usa esos mismos responsables, así que un cambio de responsable se ve en la petición siguiente sin tocar la clave.

### 3.3 Tamaño de la respuesta

Referencia: 322 KB sin comprimir con el escenario sintético de escala real (212 láminas × 3 GML) y 31 KB con gzip (§13, punto 30, de la ficha 16), antes de que la `0.33.4` sumara `responsables` por línea (unos +10 KB). El tope vigente es de **400 KB sin comprimir**.

Cada parte en tupla ocupa unos **110 a 190 bytes**: 16 ventas a una décima, el stock y dos series de llegadas, en `null` si están vacías. **V4: 794 partes en 211 láminas** (3,8 por lámina), es decir **+87 a +151 KB**, y la respuesta quedaría entre **~420 y ~485 KB**. Pasa de 400 KB.

**Los cruces no suman bytes** (§12.5): ni campos ni parámetros nuevos.

**Decisión 487:**

- El tope pasa a **600 KB sin comprimir y 80 KB con gzip**. El tope existe para la transferencia y el análisis en el celular: con gzip (~10:1) se transfieren menos de 60 KB, y analizar 600 KB de JSON toma pocos milisegundos.
- `qa` mide con 300 láminas × 4 agrupaciones y en producción.
- Si pasa de 600 KB, la primera palanca es la reserva de §13, punto 30, de la ficha 16: quitar ids redundantes de `gml[]`. Ya no rinde los −40 KB que se estimaron: la pantalla usa `gml[0].genero_id` en `claveMundo` (`vista-cobertura.ts`) y `responsablesDeLinea` usa `genero_id` y `mundo_id` (en el servidor, antes de enviar). Se pueden quitar `linea_id` y `mundo_id` de cada GML después de aplicar los responsables, unos −15 a −25 KB; `qa` lo mide.
- La segunda es mover `por_agrupacion` a una ruta propia, `GET /api/cobertura/agrupaciones` (`requireUser`, misma caché), que pide solo esta tarjeta.

*Descartado:*

- Calcular las filas en el servidor (unos 15 KB sin cruces). Rompe la decisión 313: el mes, «Mis GM» y el interruptor se recalculan en el navegador. Con los cruces sería peor (§12.5).
- Mandar los pesos en vez de la venta por parte. Ocupan lo mismo o más: 24 pesos por año de calendario frente a 16 ventas.

## 4. Pantallas

**Dónde:** Inicio, **cuarta tarjeta** del indicador, **después de «Desempeño por género»**: Salud general → Desempeño por comprador (si hay) → Desempeño por género → **Desempeño por agrupación de marca**. La arma la misma `TablaCobertura` que las otras dos (decisión 482), con el mismo estilo: encabezados agrupados «Cobertura · % líneas» y «Cobertura · % venta» (`DataTable.grupos`), una pastilla de color suave por cifra (un 0,0 en gris), resaltado `bg-marca-suave` al pasar el puntero, chip de conteo a la derecha del título y «?» (`Card.ayuda`) junto al título. La ven los **cuatro roles** (decisiones 310 y 481: el comprador ve todo el indicador).

| Elemento | Detalle |
|---|---|
| Título | «Desempeño por agrupación de marca» |
| Subtítulo (`descripcion`) | «Cada línea, partida en sus agrupaciones de marca» |
| «?» del título | El texto de §4.1 (respuesta 6 de Javier) |
| Chip | «5 agrupaciones» (las filas sin contar «Todas»). Con cruce: «5 agrupaciones · 3 géneros» o «5 agrupaciones · 4 compradores» (los que aparecen en alguna subfila, sin contar «Sin responsable») |
| Controles | El selector «Cruzar con: — / Género / Comprador» (§12.2), arriba del cuerpo de la tarjeta. Respeta además el mes elegido, «Mis GM» y el interruptor «Incluir compras sin OC», como las otras tarjetas; todo se recalcula en el navegador |
| Filas | **«Todas las agrupaciones»** primero (respuesta 3), en negrita y separada del resto por una línea doble. Después, una por agrupación en el `orden` del maestro (hoy PREMIUM, RECONOCIDO, VALOR, MID VALUE, ULTRA LOW). Una agrupación inactiva que todavía tiene stock o llegadas sale con «(inactiva)», al final; un id ausente del maestro, «Sin nombre» |
| Columnas | Las de `TablaCobertura`: «Agrupación» (fija; con cruce, «Agrupación › Género» o «Agrupación › Comprador»), «Líneas», las cuatro bandas en % de líneas y en % de venta, y «Hasta *dic-27*» en % de líneas. «Líneas» lleva su propia `Ayuda`: la de siempre más «Aquí cada línea cuenta una vez por cada agrupación en la que tiene stock, llegadas o venta.» |
| Sin proyección del Flujo | La tarjeta sale con su título y, en lugar de la tabla y del selector, un `Alert` informativo: «Sin proyección del Flujo no se puede repartir la venta por agrupación de marca.» Sin chip |
| Aviso de reparto | Si alguna línea del alcance usó el respaldo (`agrupacion_de_grupo`), una nota bajo la tabla: «*n* líneas no tienen venta proyectada por agrupación: su venta se repartió con el peso de su mundo o de su género.» |
| Celular (< 768 px) | Una tarjeta por fila, como las otras dos (`TarjetaFila`: nombre y líneas arriba, tabla corta bandas × % líneas y % venta, «Completa hasta»). Con cruce, las subfilas van dentro de la tarjeta de su agrupación (§12.4) |

### 4.1 Cómo cuadra con el Total (texto del «?» del título)

> Cada línea se parte en sus agrupaciones de marca: el stock y las llegadas son los de cada agrupación, y la venta de la línea se reparte con el peso de cada agrupación en la proyección del Flujo.
>
> **Esta tabla no suma el Total de arriba.** Arriba, cada línea es una sola unidad y el stock de una agrupación cubre la venta de otra. Aquí cada agrupación de la línea va por su cuenta: si en una línea VALOR tiene stock de sobra y MID VALUE no tiene, arriba la línea puede salir Sana y aquí sale una vez en Exceso y otra en Quiebre. Por eso aquí suele haber más líneas en los extremos. Como cada línea cuenta una vez por agrupación, «Todas las agrupaciones» tiene más líneas que el Total. Las filas de las agrupaciones sí suman «Todas las agrupaciones», en líneas y en venta, y la venta que pondera los % es la misma del Total, repartida.

Qué cuadra y qué no (R-A1 y R-A4; los cruces, en §12.3):

| Magnitud | ¿Σ agrupaciones = «Todas»? | ¿«Todas» = Total? |
|---|---|---|
| Stock de `k'`, llegadas por serie, venta por mes | Sí | **Sí**: es una partición exacta de cada línea |
| Venta de `Y+1` que pondera los % | Sí | Sí, salvo las partes o líneas sin IMI en el mes, que no ponderan en ninguno de los dos lados |
| Líneas (conteo) | Sí | **No**: «Todas» cuenta partes (≥ Total) |
| % por banda | No se suman (son %) | **No**: cada parte se quiebra o sobra sola; sin préstamo entre agrupaciones (R-A3) |
| Completa hasta | No se suman (son %) | **No**: una parte se agota aunque la línea no |

### 4.2 Qué se agrega a `TablaCobertura` (aditivo)

`TablaCobertura` y `FilaTablaCobertura` ya están exportadas y las usan las tarjetas por comprador y por género. Se suman propiedades **opcionales**; sin ellas, la tabla se ve exactamente igual que en la `0.33.6` (las pruebas de render de esas dos tarjetas pasan sin tocarlas, A-12):

| Propiedad | Dónde | Para qué |
|---|---|---|
| `controles?: ReactNode` | `TablaCobertura` | Lo que va arriba del cuerpo de la tarjeta (el selector «Cruzar con») |
| `pie?: ReactNode` | `TablaCobertura` | Lo que va debajo de la tabla y de las tarjetas del celular (la nota de reparto) |
| `vacio?: ReactNode` | `TablaCobertura` | Si llega, reemplaza la tabla y las tarjetas (el `Alert` sin proyección) y oculta el chip |
| `ayudaLineas?: string` | `TablaCobertura` | Reemplaza la `Ayuda` de la columna «Líneas» (por defecto, la de hoy) |
| `nivel?: "total" \| "sub"` | `FilaTablaCobertura` | `total`: la fila «Todas» (negrita y línea doble debajo). `sub`: subfila de un cruce (§12.4). Sin `nivel`: fila normal |
| `padre?: string` | `FilaTablaCobertura` | En una subfila, la `clave` de su fila padre: el celular agrupa las subfilas dentro de la tarjeta del padre, y el lector de pantalla oye el nombre del padre antes que el de la subfila |

No se crea otra tabla ni otro componente de tarjeta: los cruces son filas de la misma `DataTable`.

### 4.3 Excel (`hojasCobertura`)

- Hoja **`indicador`:** tres bloques más, después de los géneros, con las mismas columnas y la misma regla de la hoja (todas las líneas, con el mes y el interruptor de la pantalla; punto 25 de la ficha 16):
  - «Agrupación · Todas» y «Agrupación · *nombre*»;
  - los cruces, siempre los dos, sea cual sea el selector de la pantalla (§12.6).
- Hoja nueva **`por_agrupacion`** (respuesta 4 de Javier): una fila por parte, con Género · Subgénero · Mundo · Línea · Agrupación · **Compradores** (§12.6) · Stock cierre *nov-26* · Llega *dic-26 a dic-27* · Venta *dic-26 a dic-27* (solo si viajan las cifras del plan, como «Venta Mesa» en `cobertura`) · `IMI <mes>` × meses. Usa todas las líneas. Sirve para auditar una fila o una subfila de la tabla.
- Hoja `cobertura`: sin cambios. El Excel de la Mesa solo usa `hojaCobertura` (`planificacion/mesa/descarga-excel.ts`) y no cambia.

## 5. Reglas de negocio (cada una con su prueba en `tests/cobertura.*.test.ts`)

- **R-A1 · Partición exacta.** Para cada línea, Σ de sus partes = la línea, con tolerancia 1e-6 y sin redondear: `stock_ini`, cada mes de `firmes` y `posibles`, cada mes de `venta` y `venta_extra`. Por eso el cuadre de stock y llegadas de §5.9 de la ficha 16 sigue igual.
- **R-A2 · Peso de la venta.** Es la proyección del Flujo por GML × agrupación, en el mes de calendario y del año de cada mes de la grilla (§2.2), con los respaldos en orden: anual de `Y+1`, anual de `Y`, subtotal y grupo. En cada mes con venta, los pesos son ≥ 0 y suman 1. Los GML de la lámina son todos sus vínculos, mal clasificados incluidos, como la curva (decisión 303). El peso no lee la Mesa, la venta real ni el mix fijado.
- **R-A3 · IMI de cada parte con la misma función.** `imiDeLinea` y `calcularLinea` de `calculo.ts`, sin préstamo de stock entre agrupaciones: cada parte tiene su piso en 0.
- **R-A4 · Filas.** La fila de una agrupación es `filaDeLineas(partes de esa agrupación)` y «Todas» es `filaDeLineas(todas las partes)`, con la misma aritmética que el Total (Σ end ÷ Σ avg, decisión 307; bandas con el IMI real, decisión 480). Σ `conteo` de las filas = `conteo` de «Todas», Σ `sin_imi` de las filas = `sin_imi` de «Todas», y Σ `sumas.venta` de las filas = `sumas.venta` de «Todas».
- **R-A5 · Qué partes existen.** Una parte existe si su agrupación tiene, en la lámina, stock > 0, una llegada > 0 en cualquier serie o venta > 0 en algún mes, incluida `venta_extra`. Sin nada, no viaja: su IMI sería nulo de todos modos.
- **R-A6 · Agrupación inactiva o desconocida.** Sale como fila propia («(inactiva)», o «Sin nombre» si el id no está en el maestro), al final. Ninguna unidad se pierde.
- **R-A7 · Sin proyección del Flujo:** `agrupaciones = []` y `por_agrupacion = []` en todas las líneas; la tarjeta muestra el `Alert` y no el selector. El resto de Inicio no cambia.
- **R-A8 · Alcance.** La tabla usa las mismas líneas que el indicador: «Mis GM» filtra por la línea (`mia` de la lámina) y el interruptor suma o no las posibles de cada parte.
- **R-A9 · Comprador.** `recortarParaRol` conserva `por_agrupacion` y `agrupaciones`, con `COMPRADOR_VE_CIFRAS_PLAN` en `true` o en `false`. El aviso `agrupacion_de_grupo` no delata el plan y se conserva.
- **R-A10 · Nada más cambia de comportamiento.** No se tocan archivos de `src/lib/flujo/` ni de `src/lib/proyeccion/` (C-12). La curva, la venta, el IMI y el indicador de cada línea dan exactamente lo de la `0.33.6`, y las tarjetas «Salud general», «Desempeño por comprador» y «Desempeño por género» se ven igual.
- **R-A11 a R-A16 · Cruces:** en §12.3.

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
| A-3 | ídem | R-A3 y R-A4: la tabla de G; Σ `conteo`, Σ `sin_imi` y Σ `sumas.venta` de las filas = «Todas»; «Todas» ≠ Total en conteo y en bandas |
| A-4 | ídem | R-A5: no viaja una parte sin stock, llegadas ni venta; `firmes` o `posibles` en `null` si son todo 0, y `partesDeLinea` los lee como ceros |
| A-5 | ídem | R-A6: agrupación inactiva con stock → fila «(inactiva)» al final; id ausente del maestro → «Sin nombre» |
| A-6 | ídem | R-A7: sin proyección, `agrupaciones = []`, `por_agrupacion = []` y las líneas idénticas a la `0.33.6` |
| A-7 | `cobertura.calculo.test.ts` | `indicadorPorAgrupacion` respeta «Mis GM», el interruptor y el mes (R-A8); bandas con el IMI real (bordes 1,99, 3,99 y 8,01 en una parte) |
| A-8 | `cobertura.servicio.test.ts` | R-A9: `recortarParaRol` conserva los campos con `true` y con `false`. `VERSION_METODO_COBERTURA = 4` entra en `claveCobertura`. Con un contexto de stock simulado por GML × agrupación, el `stock_ini` de cada línea es el de la `0.33.6` (R-A10) |
| A-9 | `cobertura.insumos.test.ts` | Tamaño: escenario de 300 láminas × 4 agrupaciones < 600 KB de JSON; venta de las partes a una décima |
| A-10 | `cobertura.excel.test.ts` | Bloque «Agrupación · …» en `indicador`; hoja `por_agrupacion` con una fila por parte; Σ de la venta de las partes de una línea = su «Venta Mesa» (± 0,05 × partes) |
| A-11 | `cobertura.estatico.test.ts` | `src/lib/cobertura/` sigue sin `.from(`; ningún commit `M16:` toca `src/lib/flujo/` ni `src/lib/proyeccion/` |
| A-12 | `cobertura.render.test.ts` | La cuarta tarjeta va después de «Desempeño por género», con `TablaCobertura`: título, chip «2 agrupaciones», «Todas las agrupaciones» primero (`nivel: "total"`), encabezados agrupados, pastillas, la `Ayuda` de §4.1 y la de «Líneas», el `Alert` sin proyección (sin selector ni chip) y la nota de reparto. Las pruebas de render de las tarjetas por comprador y por género pasan sin cambios (R-A10) |
| A-13 a A-20 | (§12.7) | Los cruces |

Antes de cada commit: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`.

### 6.2 Pasos del checklist (sección **AV**; en Railway, sin escribir nada)

**Prerrequisitos.** Tener publicada la `0.34.0 · M16`. Planner P y comprador C1, como en la AT. Laptop e iPhone (o una ventana de 375 px).

1. **Versión.** El pie del menú dice `0.34.0 · M16`.
2. **Dónde y cómo se ve.** Después de «Desempeño por género» hay una cuarta tarjeta, «Desempeño por agrupación de marca», con el chip «5 agrupaciones», el «?» junto al título, los encabezados «Cobertura · % líneas» y «Cobertura · % venta», las cifras en pastillas y el resaltado azul al pasar el mouse, igual que las otras dos tablas.
3. **Filas.** «Todas las agrupaciones» va primero, en negrita. Después, PREMIUM, RECONOCIDO, VALOR, MID VALUE y ULTRA LOW, en ese orden.
4. **Cuadre.** Las líneas de las cinco filas suman las de «Todas las agrupaciones», que son más que las líneas activas de «Salud general». El «?» del título explica por qué.
5. **Excel, hoja `por_agrupacion`.** En una línea de un solo GML, el stock de cada agrupación coincide con el de esa fila en el Flujo (Compras › Flujo, mismo mes publicado), y la venta de sus partes suma su «Venta Mesa» de la hoja `cobertura`.
6. **Una línea Sana con una agrupación en Quiebre.** Buscarla en la hoja `por_agrupacion` (si no hay, anotarlo).
7. **Filtros.** Al cambiar el mes, «Mis GM» e «Incluir compras sin OC», la tarjeta cambia junto con las otras tres.
8. **Comprador.** Como C1, la tarjeta se ve igual.
9. **Celular (375 px).** Una tarjeta por fila, como las otras dos tablas; sin desplazamiento horizontal de la página.
10. **Excel, hoja `indicador`.** Trae el bloque «Agrupación · …» después de los géneros.
Los pasos 11 a 18 (cruces) están en §12.8.

**Validación de negocio (Javier).** ¿La tabla por agrupación dice algo que el Total escondía? ¿Se entiende que «Todas» no es el Total? ¿Los cruces se leen bien o la tarjeta quedó larga? (§13).

## 7. Fuera de alcance

- La grilla por agrupación (desplegar una línea en sus agrupaciones). Si Javier la quiere, va en otra tanda: los datos ya viajan.
- Cruzar con los 7 géneros del maestro (Infantil abierto en sus subgéneros), con el mundo o con dos dimensiones a la vez (agrupación × género × comprador). Ver §13, pregunta 1.
- Abrir «Todas las agrupaciones» por género o por comprador (R-A16).
- Subfilas plegables una a una por agrupación (§12.2, opción e).
- Leer el mix de la Mesa o de la foto de aprobación como peso (respuesta 2 de Javier).
- Por mundo: ya está en la grilla como subtotal (respuesta 1 de Javier).
- Cambiar el Total, por comprador o por género, las bandas o la ficha 16b.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| La respuesta pasa del tope (V4: ~420 a ~485 KB) | Tope de 600 KB y 80 KB con gzip, medido en `qa` y en producción; dos palancas en orden (§3.3). Los cruces no suman bytes |
| Lámina aprobada y aún no escrita en la viva: el peso es el mix de la viva, no el aprobado | Es el peso que Javier eligió (respuesta 2). La ayuda dice «peso en la proyección del Flujo». Al escribir, se alinea sola (cambia la revisión de la viva y con ella la clave) |
| Una marca que cambia de agrupación: el stock sigue la configuración nueva y las filas de la proyección quedan en la vieja hasta que se recalculen | `config` está en la clave. La parte de la agrupación vieja queda con venta y sin stock (quiebre) y la nueva con stock sin venta (exceso) hasta recalcular la proyección. Es lo mismo que ve el Flujo |
| Leer «Todas las agrupaciones» como si fuera el Total | Fila con nombre propio, `Ayuda` y la tabla de §4.1 |
| Leer la subfila «PREMIUM › Hombre» como si fuera la fila Hombre de «Desempeño por género», o «PREMIUM › Ana» como la de Ana | Las subfilas solo existen debajo de una agrupación, con sangría y el nombre de la agrupación para el lector de pantalla; «Todas» no se abre (R-A16); la `Ayuda` de «Cruzar con» lo dice (§12.2) |
| Con «Comprador», la tarjeta se alarga (hasta ~31 filas con 4 compradores) | Por defecto va sin cruce (6 filas); solo salen subfilas con partes en el alcance; con «Mis GM», muchas menos. Si a Javier le resulta larga, la mejora es plegar por agrupación (§12.2, opción e) |
| Las subfilas por comprador no suman su agrupación | Es la regla de la 478, la misma de «Desempeño por comprador»; la `Ayuda` lo dice y el cuadre «Sin responsable + partes con comprador = agrupación» se prueba (R-A13) |

## 9. Decisiones propuestas (483 a 491; se registran al construir)

- **483 · El indicador de Inicio suma «Desempeño por agrupación de marca»; ahí la unidad es la lámina × agrupación**, con su propio IMI. Stock y llegadas son los de la agrupación, sin reparto. *Descartado:* asignar la lámina a su agrupación dominante, porque la Mesa ya reparte cada lámina en varias agrupaciones, VARIOS, OTROS y SIN MARCA ponen MID VALUE en casi todas y 190 de 212 láminas venden en 3 o más agrupaciones (V2). No cambia la decisión 300, que sigue valiendo para el Total, por comprador, por género, la grilla y el Excel.
- **484 · La venta de la lámina se reparte con la proyección del Flujo por GML × agrupación, mes a mes** (respuesta 2 de Javier). Respaldos: anual de `Y+1`, anual de `Y`, subtotal y grupo, con aviso. Sin proyección, no hay tabla. *Descartado:* el mix de la Mesa (lecturas caras y anual) y la venta real (mira atrás).
- **485 · La tabla no suma el Total, y lo dice.** Va con la fila «Todas las agrupaciones» (respuesta 3), que sí es la suma de sus filas en líneas y en venta, y con la ayuda de §4.1 (respuesta 6). No hay préstamo de stock entre agrupaciones de una lámina.
- **486 · Agrupación inactiva o desconocida, fila propia al final**; ninguna unidad se pierde.
- **487 · Contrato.** `CoberturaApi.agrupaciones` y `LineaCoberturaApi.por_agrupacion` (tupla `ParteAgrupacionApi`, en la lista de campos permitidos del comprador) y el aviso `agrupacion_de_grupo`. `VERSION_METODO_COBERTURA = 4`. El tope de la respuesta pasa de 400 KB a **600 KB sin comprimir y 80 KB con gzip** (V4: 794 partes, ~420 a ~485 KB); si se pasa, primero se quitan ids redundantes de `gml[]` (`linea_id` y `mundo_id`) y después `por_agrupacion` va a una ruta propia.
- **488 · Pantalla y Excel.** Cuarta tarjeta del indicador, después de «Desempeño por género», armada con la misma `TablaCobertura` y el mismo estilo de la 482; `TablaCobertura` suma solo propiedades opcionales (`controles`, `pie`, `vacio`, `ayudaLineas`, y `nivel` y `padre` en la fila). Respeta el mes, «Mis GM» y el interruptor y la ven los cuatro roles. En el Excel, bloques en `indicador` y la hoja `por_agrupacion` (respuesta 4).
- **489 · Cruces agrupación × género y agrupación × comprador con un selector «Cruzar con: — / Género / Comprador»** (respuesta 5). La agrupación es la fila padre y el cruce, subfilas debajo de ella; «Todas» no se abre. Género = el grupo de pantalla de la línea (Hombre, Mujer, Infantil), el mismo de «Desempeño por género»; una parte está en un solo género. Comprador = los de la línea, con la regla de la 478 (una parte de dos compradores cuenta en los dos; «Sin responsable» solo si hay). Sin cruce por defecto; el cruce se guarda en la URL (`cruce`). En el celular, las subfilas van dentro de la tarjeta de su agrupación. *Descartado:* la inversa (género o comprador como padre), porque pondría filas «Hombre» o «Ana» con cifras distintas de las de sus tarjetas; dos tarjetas más; una matriz con una sola cifra por celda; y los 7 géneros del maestro (35 subfilas; queda como pregunta).
- **490 · Los cruces se calculan en el navegador, sin bytes nuevos.** Reutilizan `indicador` (género) e `indicadorPorComprador` (comprador) sobre las partes de cada agrupación. El Excel trae los dos cruces siempre en `indicador` y la columna «Compradores» en `por_agrupacion`. *Descartado:* calcularlos en el servidor (rompe la 313 y no se puede cachear, porque «Mis GM» es por usuario).
- **491 · Versión `0.34.0 · M16`, menor, con hito AV.** Sin migración ni rutas nuevas. Se aparta de la regla de las 467, 474 y 479, que daban parche a toda entrega sin migración ni rutas: **una función nueva visible (una tarjeta nueva con sus cruces) toma versión menor aunque no lleve migración ni rutas**; los arreglos y rediseños siguen como parche. Commits `M16:`.

## 10. Anexo: verificación de datos (T0; solo `select`, proyecto `vector-two`, `tzjsxzmsvvhxyiooihyq`; **nunca** `lukers-compras`)

**Estado: corrida el 2026-12-12 (resultados en §10.1).** Se anotan solo conteos y nombres del catálogo de agrupaciones, nunca cifras de negocio. Se corre con `Y+1 = 2027`.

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

### 10.1 Resultados (2026-12-12, proyección viva `Proyección 2026–2027`, último mes publicado nov-26)

| # | Resultado |
|---|---|
| V1 | 5 agrupaciones activas, en este orden: PREMIUM (10), RECONOCIDO (20), VALOR (30), MID VALUE (40), ULTRA LOW (50). **URBANO no es una agrupación**: es un mundo. |
| V2 | Láminas activas por número de agrupaciones con venta 2027 en la viva: 0 → 3 · 1 → 6 · 2 → 13 (principal 73,5 % de media) · 3 → 43 (67,4 %) · 4 → 130 (61,4 %) · 5 → 17 (53,9 %). Casi todas las líneas venden en 3 a 5 agrupaciones, así que hay que repartir. |
| V3 | Por stock de nov-26: 1 → 8 · 2 → 21 · 3 → 49 · 4 → 129 · 5 → 2. El stock está algo más concentrado que la venta. |
| V4 | 794 partes (lámina × agrupación) en 211 láminas. |
| V5 | 3 láminas sin venta 2027 en la viva: usan el respaldo (R-A2). |
| V6 | 2 844 filas de la viva con `meses` 2027, que cubren las 5 agrupaciones: el peso recomendado tiene datos. |

## 11. Preguntas para Javier (2026-12-11)

1. **En tu pedido nombraste URBANO junto a VALOR y MID VALUE, pero en Vector2 URBANO es un mundo** («HOMBRE · URBANO»), no una agrupación de marca (las agrupaciones son ULTRA LOW, MID VALUE, VALOR, RECONOCIDO y PREMIUM, salvo que V1 muestre otra cosa). ¿Quieres la tabla por **agrupación de marca** o por **mundo**? *Por defecto: por agrupación de marca, como dice el título que pediste.* Por mundo sería más simple: casi toda lámina tiene un solo mundo (salvo VARIOS) y no habría que repartir la venta.
2. **¿Con qué peso se reparte la venta de cada línea entre sus agrupaciones?** *Por defecto: con la proyección del Flujo por agrupación, mes a mes, que es la demanda del Flujo y, una vez escrita la decisión de la Mesa, su mix.* La alternativa es el mix de la Mesa (lo que fijaste al aprobar), que es más lento y anual. Con el defecto, una línea aprobada pero todavía no escrita en la proyección se reparte con el mix de la proyección y no con el aprobado.
3. **¿Agregamos la fila «Todas las agrupaciones»?** Es la suma de las filas de esta tabla y no es igual al Total de arriba (§4.1). *Por defecto: sí, para que la tabla cuadre consigo misma y se vea la diferencia con el Total.*
4. **¿Agregamos al Excel una hoja con una fila por línea × agrupación** (`por_agrupacion`), para revisar de dónde sale cada fila? *Por defecto: sí.*
5. **¿Quieres además la agrupación cruzada con el género** (por ejemplo, «VALOR · Mujer») **o con el comprador?** *Por defecto: no; solo agrupación sola.*
6. **¿Te sirve el texto de ayuda de §4.1** que explica por qué esta tabla no suma el Total? *Por defecto: sí.*

### 11.1 Respuestas de Javier (2026-12-12)

1. **Por agrupación de marca** (el defecto).
2. **Peso: la proyección del Flujo por agrupación, mes a mes** (el defecto).
3. **Sí** a la fila «Todas las agrupaciones», con la ayuda que explica por qué no suma el Total.
4. **Sí** a la hoja `por_agrupacion` del Excel.
5. **Sí a los dos cruces**: agrupación × género y agrupación × comprador. Hay que diseñarlos de modo que la tabla no se vuelva inmanejable (ver §12).
6. Texto de ayuda: queda el de §4.1.

## 12. Cruces: agrupación × género y agrupación × comprador

### 12.1 El problema

Javier pidió los dos cruces además de la tabla por agrupación sola (respuesta 5). Hay 5 agrupaciones (V1), 7 géneros en el maestro (Hombre, Mujer y los 5 subgéneros de Infantil) y unos pocos compradores. Las dos tablas planas con todas las combinaciones tendrían 35 filas (agrupación × género del maestro) y ~25 (agrupación × comprador, con 4 compradores y «Sin responsable»), cada una con 10 cifras. Eso es inmanejable en la pantalla de inicio y en el celular.

### 12.2 Diseño: selector «Cruzar con» y subfilas bajo cada agrupación

| Opción | Veredicto |
|---|---|
| **(a)** En la misma tarjeta, un selector «Cruzar con: — / Género / Comprador». Con cruce, la **agrupación es la fila padre** y el cruce va en **subfilas** debajo de ella | **Recomendada** |
| (b) La inversa: género o comprador como fila padre y las agrupaciones como subfilas | Descartada |
| (c) Dos tarjetas más, «Agrupación × género» y «Agrupación × comprador» | Descartada: tres tablas casi iguales y la página crece ~50 filas siempre, aunque nadie las mire |
| (d) Una matriz agrupación × género con una sola cifra por celda (p. ej., % en quiebre) | Descartada: pierde las bandas, el % de venta y las pastillas, y obliga a elegir qué banda se mira |
| (e) Subfilas plegables una a una (abrir solo PREMIUM) | No por ahora: `DataTable` no tiene filas plegables y el selector ya pliega y despliega todo de una vez. Queda como mejora si la vista por comprador resulta larga (§13) |

**Por qué la agrupación va de padre, y no la inversa:**

1. **Lo que ya se leía no se mueve.** Con cruce, «Todas» y las filas de agrupación son idénticas a las de «—»: cambiar el selector solo inserta subfilas (R-A14).
2. **No hay dos filas con el mismo nombre y cifras distintas.** Con (b) aparecerían filas «Hombre» o «Ana» que cuentan partes, en la misma pantalla que las filas «Hombre» y «Ana» de «Desempeño por género» y «Desempeño por comprador», que cuentan líneas. Con (a), una subfila siempre va bajo el nombre de una agrupación («PREMIUM › Hombre»).
3. **Con comprador, los padres de (b) no sumarían «Todas»** (una parte de dos compradores cuenta en los dos), y el lector perdería la referencia de la tarjeta.
4. **La tarjeta es «por agrupación de marca»:** el eje de lectura es la agrupación.

**Género = el grupo de pantalla, no los 7 géneros del maestro.** La subfila de género es Hombre, Mujer o Infantil:

- es lo que Inicio llama «género» en «Desempeño por género» y en el filtro de la grilla;
- sale de reutilizar `indicador()`, que ya parte por `grupo`;
- son 15 subfilas en vez de 35.

El subgénero de Infantil queda en la columna «Subgénero» de la hoja `por_agrupacion` para quien quiera abrirlo (§13, pregunta 1).

**Tamaño de la tarjeta:**

| Cruce | Filas (máximo, compañía) |
|---|---|
| — (por defecto) | 1 + 5 = **6** |
| Género | 1 + 5 + 5 × 3 = **21** |
| Comprador | 1 + 5 + 5 × (compradores + 1); con 4 compradores, **31** |

Solo salen las subfilas con alguna parte en el alcance (R-A12, R-A13), así que en la práctica son menos. Con «Mis GM», mucho menos.

**El selector:**

- `Chips` del kit (botones con `aria-pressed`, 44 px en pantallas táctiles), con la etiqueta de grupo «Cruzar con» y tres opciones: «—» (nombre accesible «Sin cruce»), «Género» y «Comprador».
- Va arriba del cuerpo de la tarjeta (`controles` de `TablaCobertura`, §4.2), con un rótulo visible «Cruzar con» y una `Ayuda` al lado:
  > Abre cada agrupación en sus géneros o en sus compradores. Con «Género», cada parte va en el género de su línea, así que las subfilas suman su agrupación. Con «Comprador», una línea con dos compradores cuenta en los dos, igual que en «Desempeño por comprador», así que las subfilas pueden sumar más que su agrupación; «Sin responsable» sale solo si hay partes sin comprador. Las subfilas cuentan partes, no líneas: no son las filas de «Desempeño por género» ni de «Desempeño por comprador».
- Por defecto, «—». El valor vive en la URL, `cruce=genero|comprador`, con `replace`, como el mes: recargar o compartir el enlace abre el mismo cruce. Un valor desconocido se lee como «—».
- «Comprador» solo se ofrece si la tarjeta «Desempeño por comprador» se muestra (algún comprador con líneas en el alcance; decisión 478). Si la URL pide `comprador` y no se ofrece, se lee como «—».
- Sin proyección del Flujo no hay selector (R-A7).

### 12.3 Reglas de los cruces

- **R-A11 · Selector.** «—» por defecto. `cruce` en la URL; un valor desconocido o «comprador» sin compradores en el alcance se leen como «—». Sin proyección, no hay selector.
- **R-A12 · Género de una parte: el de su lámina.** Una parte (lámina × agrupación) pertenece a un solo género, el `grupo` de su línea (Hombre, Mujer o Infantil). Las subfilas de la agrupación `a` son `indicador(partes de a).hombre`, `.mujer` e `.infantil`, en ese orden, y solo las que tienen alguna parte (`lineas + sin_imi > 0`). **Cuadre (partición):** en cada agrupación, Σ de las subfilas = la fila de la agrupación en `conteo` por banda, `sin_imi`, `sumas.venta` y `sumas.venta_banda`. Además, para cada género `g`, Σ sobre las agrupaciones de la subfila `(a, g)` = `indicador(todas las partes)[g]` en conteo y en venta.
- **R-A13 · Compradores de una parte: los de su lámina.** Son los `responsables` de la línea, con la regla de la 478 (responsable válido y activo de la combinación género × mundo de algún GML propio). La parte cuenta en **cada** comprador de su lámina, igual que en «Desempeño por comprador». Las subfilas de la agrupación `a` salen de `indicadorPorComprador(partes de a, responsablesDe, responsables, mes, bandas)`, con el mismo orden: por nombre (el de `api.responsables`), los ids desconocidos detrás y «Sin responsable» al final, **solo si existe** en esa agrupación. Si la agrupación tiene partes pero ninguna con comprador (`indicadorPorComprador` devuelve `[]`), su única subfila es «Sin responsable». **Cuadre:** en cada agrupación y en cada banda, conteo de «Sin responsable» + partes con al menos un comprador = conteo de la agrupación. Cada subfila ≤ su agrupación, y Σ de las subfilas ≥ su agrupación, con igualdad si ninguna parte tiene dos compradores.
- **R-A14 · El cruce no cambia nada más.** «Todas» y las filas de agrupación son idénticas (igualdad profunda de `FilaIndicador`) con «—», «Género» y «Comprador». Las otras tres tarjetas, la grilla y el Excel no dependen del selector.
- **R-A15 · Alcance.** Las subfilas usan las mismas partes que la tarjeta: «Mis GM» por la línea (`mia`), el interruptor y el mes. Con «Mis GM», una línea compartida muestra también al otro comprador (como en la 478).
- **R-A16 · «Todas las agrupaciones» no se abre.** Sus subfilas serían «partes de Hombre» o «partes de Ana» y se confundirían con las tarjetas por género y por comprador.

### 12.4 Pantalla con cruce

**Laptop (≥ 768 px), la misma `DataTable`:**

- Primera columna: «Agrupación › Género» o «Agrupación › Comprador».
- **Fila padre (agrupación):** igual que sin cruce. Desde la segunda agrupación, lleva una línea más marcada encima para separar los bloques.
- **Subfila (`nivel: "sub"`):** el nombre con sangría (≈ 1,5 rem) en peso normal. Para el lector de pantalla, antes del nombre va el de su agrupación, oculto a la vista («PREMIUM › Hombre»): la tabla es plana y una subfila suelta no diría a qué agrupación pertenece. Mismas columnas, pastillas y resaltado al pasar el puntero.
- «Todas las agrupaciones» arriba, sin subfilas.

**Celular (< 768 px):** una tarjeta por agrupación, más la de «Todas» (sin subfilas).

- **Arriba,** la tarjeta de hoy (`TarjetaFila`): nombre, líneas y la tabla corta bandas × % líneas y % venta, con «Completa hasta».
- **Debajo,** con el rótulo «Por género» o «Por comprador», una tabla compacta de las subfilas:
  - columnas: nombre · Líneas · Quiebre · Bajo · Sano · Exceso;
  - en cada celda de banda, la pastilla del % de líneas y, debajo, el % de venta en gris y más chico;
  - una línea de leyenda encima: «Arriba, % de líneas; abajo, % de venta». Para el lector de pantalla, «33,3 % de las líneas, 41,7 % de la venta».
- **Cálculo de ancho (375 px):** quedan ~311 px útiles. El nombre ocupa ~80 px (con salto de línea, hasta dos renglones para nombres largos), «Líneas» ~32 px y cuatro pastillas de 44 px con su margen ~192 px. Cabe sin desplazar la página.
- «Completa hasta» no va en las subfilas del celular (no cabe una sexta columna); está en la tabla de laptop y en el Excel.

### 12.5 Dónde se calcula: en el navegador

- **Lo que se necesita ya viaja.** La agrupación de cada parte está en la tupla, el género en `grupo` de la línea y los compradores en `responsables` de la línea. Los cruces suman **0 bytes** a la respuesta: siguen los ~420 a ~485 KB de §3.3 con las 794 partes de V4.
- **Por qué no en el servidor.** Habría que mandar las subfilas para cada mes (13), cada estado del interruptor (2) y cada alcance (2), unas 50 filas de ~400 bytes en cada combinación: ~1 MB, sobre el tope. Además, «Mis GM» es por usuario y no se puede cachear. Calcularlas a pedido en cada cambio rompe la decisión 313 (cada cambio, un viaje al servidor).
- **Costo en el navegador.** Las partes se calculan una vez por respuesta y estado del interruptor (`partesDeLinea` → `calcularLinea`: 794 partes × 13 meses), en un `useMemo` como `calcularLineas`. Cada cambio de mes, alcance o cruce solo agrupa y suma: `filaDeLineas` sobre ≤ 794 partes, multiplicado por los compradores de cada parte. Son milisegundos.
- **Reutiliza lo que existe, sin tocarlo:** `indicador`, `filaDeLineas` e `indicadorPorComprador` (`calculo.ts`). Lo nuevo es puro y va en `calculo.ts`:

```ts
export type ParteCalculada = LineaCalculada & { agrupacion: number };   // índice en CoberturaApi.agrupaciones
export type CruceAgrupacion =
  | { tipo: "ninguno" }
  | { tipo: "genero" }
  | { tipo: "comprador"; responsablesDe: (laminaId: string) => readonly string[]; responsables: readonly ResponsableCoberturaApi[] };
export type SubfilaAgrupacion = { clave: string; nombre: string; f: FilaIndicador };      // "g:hombre" · "c:<perfil>" · "c:sin"
export type FilaAgrupacion = { indice: number; nombre: string; activa: boolean; f: FilaIndicador; sub: SubfilaAgrupacion[] };

export function partesDeLinea(l: LineaCoberturaApi, meses: readonly string[], anio: number,
  p: Pick<ParametrosCoberturaApi, "meses_promedio">, incluirPosibles: boolean): ParteCalculada[];
export function indicadorPorAgrupacion(partes: readonly ParteCalculada[], agrupaciones: readonly AgrupacionCoberturaApi[],
  i: number, p: Banda, cruce?: CruceAgrupacion): { todas: FilaIndicador; filas: FilaAgrupacion[] };
```

  `partesDeLinea` hereda `lamina_id` y `grupo` de la línea. Así, `indicador` parte por género e `indicadorPorComprador` busca los compradores por `lamina_id` sin cambiar nada. La pantalla convierte `FilaAgrupacion` en `FilaTablaCobertura` (padre sin `nivel` y subfilas con `nivel: "sub"` y `padre`). El Excel llama a la misma función.

### 12.6 Excel

- **Hoja `indicador`:** después del bloque «Agrupación · …» van **siempre los dos cruces**, sea cual sea el selector (el Excel es para analizar, y la hoja ya ignora «Mis GM»):
  - «Agrupación × género · PREMIUM · Hombre», …;
  - «Agrupación × comprador · PREMIUM · *nombre*», …, «… · Sin responsable».

  Mismas columnas y reglas R-A12 y R-A13, con todas las líneas. Son unas 50 filas más.
- **Hoja `por_agrupacion`:** ya trae Género y Subgénero. **Suma la columna «Compradores»**, después de «Agrupación»: los nombres de los compradores de la línea separados por « · » (el nombre del perfil o «Sin nombre», nunca el correo, como en la 478), o «Sin responsable». *Por qué:* con un autofiltro «contiene *Ana*» se audita la subfila «PREMIUM › Ana», y una línea de dos compradores se ve en las dos. No agrega datos nuevos: los nombres ya llegan a los cuatro roles y al Excel (481).

### 12.7 Pruebas vitest de los cruces

**Escenario** (grilla dic-26 a dic-27, `meses_promedio` 3, bandas 2 / 4 / 8; cifras inventadas). Responsables: «Ana» y «Beto», ordenados por nombre.

| Lámina | Grupo | Compradores | AG-1 | AG-2 |
|---|---|---|---|---|
| G (la de §6.1) | Hombre | Ana | stock 3 000; venta 250/mes → **Exceso** (11,0); venta `Y+1` 3 000 | stock 0; venta 250/mes → **Quiebre** (0,0); 3 000 |
| H | Infantil | Ana y Beto | stock 1 500; venta 250/mes → **Sano** (5,0); 3 000 | stock 1 500; venta 250/mes → **Sano** (5,0); 3 000 |
| J | Mujer | ninguno | stock 0; venta 100/mes (proyección 100 % AG-1) → **Quiebre** (0,0); 1 200 | sin parte |

Esperado en dic-26 (% de líneas · % de venta, en Quiebre / Bajo / Sano / Exceso):

| Fila | Líneas | % líneas Q / B / S / E | % venta Q / B / S / E |
|---|---|---|---|
| Todas las agrupaciones | 5 | 40 / 0 / 40 / 20 | 31,8 / 0 / 45,5 / 22,7 |
| AG-1 | 3 | 33,3 / 0 / 33,3 / 33,3 | 16,7 / 0 / 41,7 / 41,7 |
| AG-1 › Hombre | 1 | 0 / 0 / 0 / 100 | 0 / 0 / 0 / 100 |
| AG-1 › Mujer | 1 | 100 / 0 / 0 / 0 | 100 / 0 / 0 / 0 |
| AG-1 › Infantil | 1 | 0 / 0 / 100 / 0 | 0 / 0 / 100 / 0 |
| AG-2 | 2 | 50 / 0 / 50 / 0 | 50 / 0 / 50 / 0 |
| AG-2 › Hombre | 1 | 100 / 0 / 0 / 0 | 100 / 0 / 0 / 0 |
| AG-2 › Infantil | 1 | 0 / 0 / 100 / 0 | 0 / 0 / 100 / 0 |
| *con «Comprador»:* AG-1 › Ana | 2 (G, H) | 0 / 0 / 50 / 50 | 0 / 0 / 50 / 50 |
| AG-1 › Beto | 1 (H) | 0 / 0 / 100 / 0 | 0 / 0 / 100 / 0 |
| AG-1 › Sin responsable | 1 (J) | 100 / 0 / 0 / 0 | 100 / 0 / 0 / 0 |
| AG-2 › Ana | 2 (G, H) | 50 / 0 / 50 / 0 | 50 / 0 / 50 / 0 |
| AG-2 › Beto | 1 (H) | 0 / 0 / 100 / 0 | 0 / 0 / 100 / 0 |

AG-2 no tiene subfila «Mujer» ni «Sin responsable», porque J no tiene parte en AG-2. Con «Comprador», AG-1 suma 4 en sus subfilas frente a 3 de la fila, y se cumple 1 (sin responsable) + 2 (partes con comprador) = 3.

| # | Archivo | Qué prueba |
|---|---|---|
| A-13 | `cobertura.agrupacion.test.ts` | R-A12 con el escenario: subfilas por género, su orden, la ausencia de «AG-2 › Mujer» y los dos cuadres (Σ subfilas = agrupación; Σ por agrupaciones de `(a, g)` = `indicador(todas las partes)[g]`) en conteo, `sin_imi` y venta |
| A-14 | ídem | R-A13 con el escenario: subfilas por comprador, orden por nombre, «Sin responsable» solo en AG-1, Σ 4 > 3 y el cuadre «sin responsable + partes con comprador = agrupación». Una agrupación con partes y ninguna con comprador → única subfila «Sin responsable». Un id que no está en `responsables` va detrás de los conocidos |
| A-15 | ídem | R-A14: `todas` y cada `FilaAgrupacion.f` son iguales (igualdad profunda) con `ninguno`, `genero` y `comprador`; con `ninguno`, `sub = []` en todas las filas; «Todas» nunca tiene subfilas (R-A16) |
| A-16 | `cobertura.calculo.test.ts` | R-A15: con «Mis GM» de Beto (solo H), «Todas» = 2 partes Sano 100 %, AG-1 › Ana 1 y AG-1 › Beto 1, sin «Sin responsable»; el interruptor y el mes cambian las subfilas igual que las filas |
| A-17 | `cobertura.vista.test.ts` | R-A11: `leerFiltrosCobertura` lee `cruce` (`genero`, `comprador`; otro valor → `null`); «Comprador» no se ofrece sin compradores en el alcance y `cruce=comprador` cae en «—»; sin proyección no hay opciones; el chip dice «5 agrupaciones · 3 géneros» |
| A-18 | `cobertura.render.test.ts` | Selector con `aria-pressed` y nombre accesible «Sin cruce» en «—»; encabezado «Agrupación › Género»; subfilas con el nombre de la agrupación para el lector; en el celular, las subfilas dentro de la tarjeta de su agrupación, con % de líneas y % de venta; «Todas» sin subfilas; las tarjetas por comprador y por género sin cambios |
| A-19 | `cobertura.excel.test.ts` | Hoja `indicador` con los bloques «Agrupación × género · …» y «Agrupación × comprador · …» en el orden de R-A12 y R-A13, sin depender del selector; `por_agrupacion` con la columna «Compradores» («Ana · Beto» en las partes de H, «Sin responsable» en J, nunca un correo) |
| A-20 | `cobertura.servicio.test.ts` | §12.5 del lado del servidor: los cruces no tocan la respuesta. `CoberturaApi` no suma campos por los cruces y `coberturaQuerySchema` sigue estricto y vacío (el `cruce` de la URL de la página no viaja a la ruta) |

### 12.8 Pasos del checklist de los cruces (sección AV, continúa §6.2)

11. **Selector.** En la tarjeta hay «Cruzar con: — / Género / Comprador», con «—» marcado. Como P se ofrece «Comprador»; el «?» al lado explica los dos cruces.
12. **Género.** Al elegir «Género», cada agrupación se abre en Hombre, Mujer e Infantil (solo las que tienen líneas), con sangría. «Todas» no se abre, y «Todas» y las cinco agrupaciones muestran las mismas cifras que con «—». El encabezado dice «Agrupación › Género» y el chip, «5 agrupaciones · 3 géneros».
13. **Cuadre por género.** En dos agrupaciones, las líneas de sus subfilas suman las de la agrupación, incluido el «+N s/c ni v.».
14. **Comprador.** Al elegir «Comprador», cada agrupación se abre en sus compradores, ordenados por nombre, con «Sin responsable» al final solo donde haya. Las subfilas pueden sumar más que su agrupación. Si hay una línea con dos compradores (Infantil), buscarla en la hoja `por_agrupacion` (columna «Compradores») y comprobar que sus partes cuentan en los dos; si no hay, anotarlo.
15. **Enlace.** Con un cruce elegido, recargar la página: sigue el mismo cruce. Copiar la URL en otra pestaña: abre igual.
16. **Comprador C1 con «Mis GM».** El cruce por comprador muestra a C1 y, en sus líneas compartidas, al otro comprador. Las cifras cambian con «Mis GM» / «Todas», el mes y el interruptor.
17. **Celular (375 px), con cada cruce.** Una tarjeta por agrupación con su tabla corta y, debajo, las subfilas con la pastilla del % de líneas y el % de venta debajo. Sin desplazamiento horizontal de la página, ni con el nombre de comprador más largo.
18. **Excel.** Con el selector en «—», la hoja `indicador` igual trae los bloques «Agrupación × género · …» y «Agrupación × comprador · …», y `por_agrupacion` trae la columna «Compradores» sin correos.

## 13. Preguntas abiertas para Javier (ninguna bloquea; se construye con el defecto)

1. **¿El cruce por género va por Hombre, Mujer e Infantil, o por los 7 géneros del maestro** (Infantil abierto en JOVENCITOS, JOVENCITAS, NIÑOS, NIÑAS y BEBÉ)? *Por defecto: Hombre, Mujer e Infantil*, como «Desempeño por género» y el filtro de la grilla: 15 subfilas en vez de 35. El subgénero queda en la hoja `por_agrupacion` para filtrarlo. Abrir Infantil después es un parche: una cuarta opción «Subgénero» en el selector o subfilas de Infantil.
2. **Si la vista por comprador te resulta larga, ¿prefieres plegar cada agrupación por separado** (abrir solo PREMIUM, por ejemplo)? *Por defecto: no; el selector abre o cierra todas a la vez.* Se decide después del hito AV, viendo la pantalla con los compradores reales.
