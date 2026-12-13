# M16 b · Temporada de las líneas en Inicio › Cobertura

> **Estado: especificación** del `arquitecto` (opus), 2026-12-11, sobre HEAD `519731e` (`0.33.3 · M8 j`). Sin construir.
>
> **EN PAUSA (2026-12-11).** Javier pidió «dejemos este tema para después». No se construye hasta que lo retome. Las preguntas que quedan abiertas son la 1 (uso) y la 3 (dónde se marca). La recomendación es marcar por línea del catálogo con excepciones por género·mundo, porque V1 muestra 23 líneas con temporada distinta según género·mundo. Las decisiones 477–483 quedan propuestas: no se registran en DECISIONES.md mientras siga en pausa. **Al retomarla, sus números se renumeran:** la `0.33.4 · M16` (bandas de IMI y bloque «Por comprador», 2026-12-11) registró las 477 a 479 y la `0.33.5` las 480 y 481, todas con otro contenido, así que las de esta ficha toman las siguientes libres **desde la 495** (la 482 la tomó la 0.33.6, la ficha 16c usa las 483 a 491, la `0.35.0 · M7` tomó la 492, la 493 queda reservada para la ficha rend1 y la `0.35.2 · UX 8` tomó la 494, todas el 2026-12-13 o antes; si al retomarla ya hay otras registradas, desde la siguiente libre) y también la siguiente sección libre del checklist (la AT es de la `0.33.4`, la AU de la `0.33.6`, la AV de la 16c, la AW de la `0.35.0 · M7`, la AX queda reservada para rend1 y la AY es de la `0.35.2 · UX 8`, así que hoy le toca la **AZ**). Esa versión dejó las bandas en cuatro (< 2, 2–4, 4–8, > 8); la `0.33.5` decide la banda con el IMI real y deja `VERSION_METODO_COBERTURA` en 3.
>
> - **Pedido de Javier (textual):** «quiero poder marcar si se consideran líneas de invierno, verano y toda temporada, pero no sé si tenemos esa tabla».
> - **Correcciones de Javier del mismo día (mandan sobre lo demás):** (A) Son tres categorías, **Invierno, Verano y Todo el año**, las del `check` de `lineas.temporada`. (B) ARTICULOS DEPORTIVOS es «Todo el año», aunque sus equivalencias caen solo en una agrupación de verano: la estacionalidad de las agrupaciones es una **pista, no la verdad**. (C) Las líneas de verano se venden todo el año en las tiendas de **Oriente** (zona cálida), así que la temporada **no se deduce de la venta**: es una etiqueta de planificación que marca una persona. (D) El IMI de Inicio ya es stock de fin de mes ÷ promedio de la venta proyectada de los **3 meses siguientes** (`imiDeLinea`, `src/lib/cobertura/calculo.ts`): la estacionalidad ya está en el denominador, así que **la temporada no corrige el IMI; solo filtra (y, opcionalmente, agrupa) líneas**.
> - **Número:** `16b` (libre; la 16 es la ficha madre). Commits `M16:`. Decisiones propuestas aquí como **477 a 483**; al retomarla se renumeran **desde la 495** (ver la nota de pausa; la 492 la tomó la `0.35.0 · M7`, la 493 es de rend1 y la 494 de la `0.35.2 · UX 8`).
> - **Migración: ninguna** (§2). **Rutas nuevas: ninguna** (§3).
> - **Versión propuesta:** el parche siguiente libre, `0.33.x · M16 b` (regla de las decisiones 467 y 474: sin migración ni rutas, parche). Hito: sección **AT** de `docs/pruebas/cowork-checklist.md`, o la siguiente libre si el cambio de bandas publica antes.
> - **Convivencia:** otro agente está cambiando en paralelo las bandas del IMI del indicador y la grilla (< 2 rojo, 2–4 naranja, 4–8 verde, > 8 rojo). Esta ficha **no toca bandas ni semáforo**: el filtro solo cambia qué líneas entran, y el indicador se recalcula con las bandas que estén vigentes. Si las dos tandas se construyen a la vez, la segunda en cerrar rebasa sobre la primera (§10).
> - **Datos:** el arquitecto **no tuvo acceso a la base** en esta sesión (sin MCP de Supabase ni credenciales). Lo verificado en `tzjsxzmsvvhxyiooihyq` lo aportó quien encargó la ficha (punto 0.2). Las consultas que faltan están en §12 (solo `select`) y se corren en la T0.

## 0. Punto de partida

### 0.1 Qué existe

| Pieza | Dónde | Estado |
|---|---|---|
| `lineas.temporada` | `0001_arbol_producto.sql`: `text not null default 'Todo el año'`, `check in ('Verano','Invierno','Todo el año')` | Existe. Se edita en Maestros › Árbol › Catálogos › Líneas (`Select` por fila, `PATCH /api/lineas/[id]`, `requirePlanner`) y se ve como badge en el árbol. **Único escritor:** `catalogoLineas` de `src/lib/arbol/catalogos.ts` |
| `agrupaciones_estacionalidad.temporada` | `0011`: `invierno` / `verano` / `todo_el_ano` | Existe y tiene datos (0.2). Decide a qué agrupaciones afecta un periodo atípico (el Niño), decisión del 2026-10-13 |
| Sugerencia en sentido inverso | `temporadaSugerida` (`src/lib/curvas/atipicos.ts`) y `temporadasDeLineasPorAgrupacion` (`src/lib/estacionalidad/reglas.ts`) | La agrupación muestra «Las líneas sugieren …» con la mayoritaria de las líneas de sus equivalencias; solo avisa cuando la sugerida es invierno o verano (`temporadaSugeridaDistinta`). Hoy nunca avisa porque las 87 líneas están en «Todo el año» |
| Línea de Inicio | `LineaCoberturaApi` (`src/lib/cobertura/tipos-api.ts`) | Es una **lámina** de la mesa, no una línea del catálogo: `laminas` **no tiene `linea_id`** (`0044`); agrupa uno o más GML (212 láminas, 571 vínculos), que pueden ser de **varias líneas del catálogo**, y las «Otras» mezclan muchas. Cada `gml[]` de la línea ya trae su `linea_id` |
| Filtros de Inicio | `leerFiltrosCobertura` (`src/components/inicio/vista-cobertura.ts`) | En el navegador, sobre la URL; `GET /api/cobertura` no tiene parámetros (`z.strictObject({})`, decisión 313) |
| `tiendas.zona` | `0004_tiendas.sql` | Texto libre normalizado («hoy son dos zonas», DECISIONES 2026-10-06). No se sabe si alguna es Oriente (§12, V3) |

### 0.2 Datos aportados por quien encargó la ficha (solo lectura, 2026-12-11)

- Las 87 líneas activas están en «Todo el año»: nadie marcó nunca la temporada.
- Agrupaciones con temporada real: invierno (AASE_INVIERNO, HO/INF/MU INVIERNO), verano (HO VERANO NAVIDAD, INF VERANO, MU_VER) y 9 «todo el año».
- Por equivalencias, caen **solo en invierno**: ACCESORIOS INVIERNO, BOXER, CAFARENA, CAMISACO, CARDIGAN, NECESER, PANTUFLAS, PARKA, POLOS MT; **solo en verano**: ARTICULOS DEPORTIVOS (que Javier dice que es «Todo el año»); muchas son mixtas (ZAPATILLAS: todo el año + verano; POLOS: las tres).

**Lectura:** la pista de agrupaciones acierta en algunos casos y falla en otros (ARTICULOS DEPORTIVOS; probablemente BOXER y NECESER, que no suenan a invierno). Con Oriente aplanando la venta, ninguna regla automática es fiable: por eso esta ficha **no propone sugerencia automática** (§5, R-2).

## 1. Objetivo

Que Planificación marque en el maestro qué líneas del catálogo son de **Invierno**, de **Verano** o de **Todo el año**, y que Inicio › Cobertura permita **filtrar** el indicador, la grilla y el Excel por esa temporada, para leer por separado la cobertura de las líneas de cada temporada. La temporada es una **etiqueta de planificación**: no cambia ninguna cifra (stock, llegadas, venta ni IMI), solo qué líneas se miran.

## 2. Modelo de datos

### 2.1 Recomendación: basta `lineas.temporada` (catálogo), sin migración

| Opción | Qué es | Migración | Veredicto |
|---|---|---|---|
| **A. `lineas.temporada`** (catálogo) | Una temporada por línea del catálogo; la de la lámina se deriva de las líneas de sus GML | No | **Recomendada** |
| B. Temporada por GML (`genero_mundo_linea.temporada`, nula = hereda la de la línea) | Permite que POLOS sea Verano en Hombre y Todo el año en Infantil | Sí (una columna nullable) | Solo si la T0 muestra que hace falta y Javier lo pide (§2.3) |
| C. Temporada por lámina (`laminas.temporada`) | La unidad exacta de Inicio | Sí | Descartada: las láminas se dividen y recomponen (`dividir_lamina_mesa`, `version_composicion`); la marca se perdería o habría que heredarla en cada división, y Javier pidió marcar **líneas**, no láminas |

**Por qué A:**

1. **Es lo que Javier pidió y ya existe:** columna, `check`, pantalla de edición, guard (`requirePlanner`) y badge. Cero migraciones, cero rutas.
2. **¿Cambia una misma línea de temporada según género·mundo?** Los datos de 0.2 dicen que **las equivalencias** de algunas líneas caen en agrupaciones de distinta temporada (POLOS, ZAPATILLAS). Eso no prueba que la *línea* cambie de temporada por género·mundo: (a) la agrupación es una pista que falla (ARTICULOS DEPORTIVOS), (b) la mezcla puede estar **dentro** de un mismo GML (varias equivalencias del mismo nodo en agrupaciones distintas), donde ni la opción B la resuelve. La consulta **V1** (§12) separa los tres casos: línea uniforme en todos sus GML; GML puros pero distintos entre sí (el único caso que justifica B); mezcla dentro del GML. **No se pudo correr en esta sesión**; se corre en la T0 y el resultado va a Javier (pregunta 3).
3. **La unidad de Inicio es la lámina**, que ya mezcla líneas del catálogo (y siempre en las «Otras»). Ni A ni B evitan tener que derivar la temporada de una lámina desde varias piezas; la regla de derivación (§5, R-3) es la misma con A o con B. Pasar de A a B más adelante solo cambia **de dónde** sale la temporada de cada GML, no el contrato de Inicio.
4. **Efecto lateral conocido, inocuo:** marcar líneas activa la sugerencia inversa de M6 («Las líneas sugieren …» en la agrupación, aviso `temporada_sugerida_distinta`). Es solo un aviso: las curvas usan la temporada **de la agrupación** (`obsolescencia.ts` compara la de la agrupación), no la de las líneas. Ninguna cifra de curvas, proyección, Flujo ni mesa cambia al marcar una línea (R-6).

### 2.2 Qué no se agrega

- **Ninguna tabla de sugerencias** ni columna de «sugerida» o «revisada»: no hay sugerencia automática (§5, R-2).
- **Ninguna temporada «Mixta»** en el maestro: son tres categorías (corrección A). «Mixta» existe solo como **marca derivada** de una lámina de Inicio (R-3), nunca guardada.

### 2.3 Opción B, si llega a hacer falta (no se construye ahora)

Migración `0M16b_temporada_gml` (la siguiente libre al cerrar, regla de la decisión 48): `alter table public.genero_mundo_linea add column if not exists temporada text null check (temporada is null or temporada in ('Verano','Invierno','Todo el año'))`; nula = hereda `lineas.temporada`; se edita en la columna del árbol del nodo, `requirePlanner`; idempotente, sin `drop`, RLS sin cambios. La derivación de R-3 pasa a leer `coalesce(nodo.temporada, linea.temporada)`. Ficha propia si Javier la pide.

### 2.4 Diagrama

```
lineas.temporada (la marca una persona en Maestros) ──┐
genero_mundo_linea.linea_id ──────────────────────────┤
lamina_gml (rol = propio) ────────────────────────────┴─► insumos.ts: temporadaDeLamina (R-3) ─► LineaCoberturaApi.temporada, .temporada_mixta
                                                                                                  │
URL de Inicio ?temporadas=invierno,verano ─► leerFiltrosCobertura ─► filtrarLineas ───────────────┴─► indicador · grilla · hoja «indicador» del Excel
                                                                     (calculo.ts no cambia: el IMI no lee la temporada)
```

## 3. Contratos de API

**Sin rutas nuevas.** Se reutilizan:

| Ruta | Método | Guard | Cambio |
|---|---|---|---|
| `/api/lineas` | GET | `requireUser` | Ninguno (ya trae `temporada`) |
| `/api/lineas/[id]` | PATCH | `requirePlanner` (admin, planner, gerente de compras; decisión 275) | Ninguno. Cuerpo de `src/lib/arbol/esquemas.ts` (`temporada: z.enum(TEMPORADAS)`); `400` con «La temporada debe ser Verano, Invierno o Todo el año.»; `404` si no existe. Invalida la caché de catálogos por el prefijo `/api/lineas` (`INVALIDACIONES` de `src/lib/catalogos/cache-catalogos.ts`); se corrige su `motivo` para que diga «nombre, código, temporada, activo» |
| `/api/cobertura` | GET | `requireUser` | **Sin parámetros nuevos** (`coberturaQuerySchema` sigue `z.strictObject({})`): el filtro se aplica en el navegador (decisión 313). Dos campos nuevos por línea (abajo) |

### 3.1 Campos nuevos de `LineaCoberturaApi` (`src/lib/cobertura/tipos-api.ts`)

```ts
export const TEMPORADAS_COBERTURA = ["invierno", "verano", "todo_el_ano"] as const;   // mismos códigos que agrupaciones y que el tablero de M14
export type TemporadaCobertura = (typeof TEMPORADAS_COBERTURA)[number];

// en LineaCoberturaApi:
temporada: TemporadaCobertura;          // R-3; "todo_el_ano" si mezcla temporadas o no tiene GML con línea conocida
temporada_mixta: boolean;               // true si sus GML propios son de líneas con temporadas distintas
temporadas_lineas?: { linea: string; temporada: TemporadaCobertura }[];   // solo si temporada_mixta, para el detalle; ordenado por nombre de línea
```

- La etiqueta de `lineas.temporada` («Verano», «Invierno», «Todo el año») pasa a código con `temporadaDeLinea` de `src/lib/curvas/atipicos.ts` (ya existe; lo desconocido es `todo_el_ano`). No se crea otra conversión.
- **Comprador:** `recortarParaRol` arma la línea con una **lista de campos permitidos** (`servicio.ts`, punto 17 de la ficha 16). `temporada`, `temporada_mixta` y `temporadas_lineas` **se agregan a esa lista**: no delatan el plan y sin ellas el filtro no funciona para el comprador (prueba T-8).
- Tamaño: dos campos cortos por lámina y la lista solo en las mixtas; con 212 láminas, < 15 KB más sin comprimir. El tope de 400 KB de la ficha 16 se vuelve a medir en `qa`.

### 3.2 Caché y `VERSION_METODO_COBERTURA`

- **`VERSION_METODO_COBERTURA` sube** (hoy `2`; pasa a la siguiente sobre la que haya al construir: si el cambio de bandas ya la subió, esta suma una más). Motivo: cambia la forma de la línea cacheada. No cambia ninguna cifra.
- **La marca de temporada entra en la clave de caché.** La decisión 311 (e) deja los maestros fuera de la clave (hasta 5 min de retraso). Aquí no conviene: Javier marcará líneas en Maestros y abrirá Inicio enseguida para filtrarlas. Se agrega `leerHuellaLineas(d)` en `src/lib/arbol/consultas.ts` (una lectura: `updated_at` máximo y conteo de `lineas`, con `order(updated_at desc).limit(1)` y `count: "exact"`, ≤ 30 ms), en paralelo con `leerHuellaBase` y `leerHuellaMesa`, y su resultado entra en `claveCobertura` como `lineas`. `src/lib/cobertura/` sigue sin `.from(` (prueba estática de la ficha 16).
- La temporada se deriva **dentro** del cálculo cacheado (en `insumos.ts`, con el árbol que la mesa ya lee: `nodos.get(g).linea_id` y las líneas del árbol), no después de la caché: no hay lecturas nuevas en el camino caliente salvo la huella.
- `VERSION_METODO_FLUJO` no cambia (Flujo fuera de alcance, §7).

### 3.3 Parámetro de la URL de Inicio (`src/components/inicio/vista-cobertura.ts`)

```ts
/** `?temporadas=invierno,verano`. Ausente = las tres (no se escribe en la URL). Valores desconocidos se ignoran; si no queda ninguno, las tres. */
export const temporadasUrlSchema = z
  .string()
  .max(60)
  .transform((s) => [...new Set(s.split(",").map((x) => x.trim()))].filter((x): x is TemporadaCobertura => (TEMPORADAS_COBERTURA as readonly string[]).includes(x)));
```

- `FiltrosCobertura` gana `temporadas: TemporadaCobertura[] | null` (`null` = todas). Al escribir la URL: si están las tres o ninguna, no se escribe; si no, en el orden de `TEMPORADAS_COBERTURA`.
- Mismo nombre y formato que el filtro `temporadas` del tablero de M14 (`vista-tablero.ts`), sin `sin_temporada`, que aquí no existe.

## 4. Pantallas

### 4.1 Maestros › Árbol › Catálogos › Líneas (`/maestros/arbol/catalogos?pestana=lineas`; solo `puedeEditarMaestros`: admin, planner y gerente de compras; el comprador es redirigido a Inicio por `page.tsx` y ve la temporada solo como badge en el árbol)

Se conserva el `Select` por fila (Verano / Invierno / Todo el año) que ya existe. Se agrega:

| Elemento | Detalle |
|---|---|
| Texto bajo el título de la pestaña | «La temporada es una etiqueta de planificación que marcas tú: Invierno, Verano o Todo el año (por defecto). Sirve para filtrar Inicio › Cobertura y no cambia ninguna cifra. La venta de Oriente hace que las líneas de verano se vendan todo el año, por eso no se calcula sola.» |
| Filtro «Temporada» | Chips Todas / Invierno / Verano / Todo el año, junto a la búsqueda que ya existe. Contador «*n* líneas de Invierno · *n* de Verano · *n* de Todo el año» |
| Columna «Pista: estacionalidad» (solo lectura) | Cuántas equivalencias activas de la línea caen en agrupaciones de cada temporada, p. ej. «Invierno 3 · Todo el año 1 · sin agrupación 2», con `Ayuda`: «Dónde están sus equivalencias en Maestros › Estacionalidad. Es una pista, no una regla: ARTICULOS DEPORTIVOS cae solo en verano y es de Todo el año». Se calcula en el navegador con `GET /api/arbol` (equivalencias con su agrupación) y `GET /api/agrupaciones-estacionalidad` (temporada), que la pantalla ya tiene en la caché de catálogos; función pura `pistaTemporadaLinea` en `src/lib/arbol/temporada.ts`. **No hay botón «Aplicar»** |
| Al cambiar el `Select` | Igual que hoy (`PATCH`, recarga, error en el `Alert` de la pestaña). Sin confirmación: es reversible con el mismo `Select` |

**Sin «Aplicar sugerencias» ni marcado en bloque** (decisión 478). Son 87 líneas y, por los datos de 0.2, las candidatas a Invierno o Verano son una decena: el `Select` por fila basta. Si Javier quiere marcar en bloque, es una tanda aparte (pregunta 5).

### 4.2 Inicio › Cobertura (los cuatro roles)

| Elemento | Detalle |
|---|---|
| Control «Temporada» | Multiselección con tres casillas, **Invierno · Verano · Todo el año**, todas marcadas por defecto, junto a los chips «Mis GM» / «Todas» y al interruptor «Incluir compras sin OC». Desmarcar la última no se permite (queda marcada y no hace nada): sin temporada no hay líneas. En el celular (390 px), un `Select` de varias opciones dentro del panel de filtros, como el género |
| Qué recalcula | **Indicador** (Total, Hombre, Mujer, Infantil, con las bandas vigentes), **grilla** (Total, géneros, subtotales y líneas) y la hoja `indicador` del Excel. Todo en el navegador, sin volver a pedir la API (decisión 313) |
| Título del indicador | Con filtro: «Cobertura de líneas · IMI a 3 meses · Invierno, Verano» (las temporadas elegidas); sin filtro, como hoy |
| Chip en la línea de la grilla | «Invierno» o «Verano» (tonos de `BadgeTemporada`); nada para «Todo el año» (para no llenar la grilla). Lámina mixta: sin chip y, en el detalle de la línea (`Ayuda`), «Mezcla líneas de varias temporadas: PARKA (Invierno), CASACA (Todo el año). Cuenta como Todo el año.» |
| «Quitar filtros» | También vuelve a las tres temporadas (es un filtro de filas, no de cálculo; a diferencia de «Incluir compras sin OC», decisión 469) |
| Vacío por falta de marcas | Si el filtro deja fuera «Todo el año» y **ninguna** línea del maestro está en Invierno ni Verano: `Alert` «Todavía ninguna línea está marcada como Invierno o Verano.» con, para `puedeEditarMaestros`, el enlace «Marcar en Maestros › Líneas» (`/maestros/arbol/catalogos?pestana=lineas`) |
| Vacío normal | «Ninguna línea con este filtro», como hoy |
| Ayuda (dentro de `IntroPantalla`, texto plegado; y `Ayuda` junto al control) | Texto de §4.4 |

### 4.3 Excel de Inicio y hoja `cobertura` del Excel de la Mesa

- Hoja **`cobertura`**: columna nueva **Temporada** después de Línea («Invierno», «Verano», «Todo el año»; en las mixtas, «Todo el año (mixta)»). Sigue con **todas las líneas** (decisión 312): quien quiera filtrar en Excel, filtra esa columna.
- Hoja **`indicador`**: respeta el filtro de temporada (como respeta el mes y el interruptor; sigue ignorando «Mis GM», punto 25 de la ficha 16).
- Hoja **`parametros`**: fila «Temporadas» con las elegidas («Todas» si son las tres).
- El Excel de la Mesa recibe la columna sin cambios propios (usa `hojasCobertura`).

### 4.4 Textos de ayuda (español, definitivos salvo corrección de Javier)

- **Control (`Ayuda`):** «Filtra las líneas por la temporada que Planificación marca en Maestros › Líneas. No cambia el IMI de ninguna línea: solo cuáles se miran.»
- **En «¿Cómo se lee esta pantalla?»** (párrafo nuevo, al final):
  «Temporada. Cada línea del catálogo se marca como Invierno, Verano o Todo el año en Maestros › Líneas (por defecto, Todo el año). Una línea de esta tabla que junta líneas de varias temporadas cuenta como Todo el año. El IMI no se corrige por temporada: ya divide el stock entre la venta proyectada de los 3 meses siguientes, que trae la estacionalidad. Las tiendas de Oriente venden las líneas de verano todo el año, así que fuera de temporada la venta proyectada de una línea de verano baja pero no llega a cero: su IMI sube (puede pasar a la banda alta) sin quedar en «sin venta». Al leer solo las de Verano en pleno invierno, un IMI alto puede ser normal si se acerca la temporada.»

## 5. Reglas de negocio (cada una con su prueba)

- **R-1 · La temporada la marca una persona.** Solo `PATCH /api/lineas/[id]` (y la creación de una línea, con «Todo el año» por defecto) escriben `lineas.temporada`, con `requirePlanner`. Ningún proceso, importador, cálculo ni carga la escribe. El único escritor de `lineas` sigue siendo `catalogoLineas` de `src/lib/arbol/catalogos.ts` (prueba estática T-9).
- **R-2 · No hay sugerencia automática.** La pista de §4.1 es informativa: no hay botón que la aplique, ni valor «sugerido» guardado, ni cálculo de concentración de venta. *Por qué:* la estacionalidad de las agrupaciones falla en casos conocidos (ARTICULOS DEPORTIVOS) y la venta total no sirve porque Oriente la aplana; separar Oriente exige que `tiendas.zona` la identifique, lo que no está verificado (V3), y aun así la regla quedaría débil. Si Javier quiere una pista de venta sin Oriente, es la pregunta 6.
- **R-3 · Temporada de una lámina** (`temporadaDeLamina`, pura, en `src/lib/cobertura/insumos.ts`):
  - se miran las líneas del catálogo de sus **GML propios** (los mal clasificados no cuentan, igual que para VARIOS y para `gml`; punto 9 de la ficha 16); los GML desconocidos o sin línea se ignoran;
  - si todas tienen la misma temporada → esa, `temporada_mixta = false`;
  - si hay dos o más temporadas distintas → `todo_el_ano`, `temporada_mixta = true`, con `temporadas_lineas`;
  - sin ninguna línea conocida → `todo_el_ano`, `temporada_mixta = false`;
  - se usa la temporada de la línea esté activa o no (un GML inactivo ya suma con `gml_inactivo`).
- **R-4 · El IMI no lee la temporada.** `calculo.ts` (`imiDeLinea`, `agregar`, `indicador`) no cambia ni menciona `temporada`. Una línea tiene exactamente el mismo `end`, `avg` e IMI con cualquier marca. La temporada solo decide **qué líneas entran** al indicador, a los subtotales y al total.
- **R-5 · Filtro.** Con las tres temporadas elegidas (o el parámetro ausente) el resultado es idéntico al de hoy, cifra por cifra. Con un subconjunto, indicador, subtotales y totales son los de `calculo.ts` sobre las líneas filtradas (Σ end ÷ Σ avg, decisión 307; nunca se promedian IMI). El filtro se combina con género, mundo, búsqueda y «Mis GM» (intersección) y con el interruptor de llegadas.
- **R-6 · Nada más cambia al marcar una línea:** ni curvas, ni proyección, ni Flujo, ni mesa, ni compras. El único efecto fuera de Inicio es el aviso de M6 «Las líneas sugieren …» en las agrupaciones, que ya existía (2.1, punto 4).
- **R-7 · Coherencia con la pista inversa de M6.** No se requiere ni se impone: una línea de Todo el año dentro de una agrupación de verano (ARTICULOS DEPORTIVOS) es válida y no genera aviso en la agrupación (la sugerida «todo el año» no avisa, `temporadaSugeridaDistinta`).
- **R-8 · Caché.** Cambiar la temporada de una línea cambia la clave de cobertura en la siguiente lectura (huella de `lineas`); no cambiarla no la mueve. El resultado sigue sin nada por usuario.

## 6. Criterios de aceptación

### 6.1 Pruebas vitest (sin datos reales; líneas y láminas sintéticas)

Fixture: el de la ficha 16 (láminas A a F) más las líneas del catálogo «PARKA» (Invierno), «ARTICULOS DEPORTIVOS» (Todo el año, con sus equivalencias solo en una agrupación de verano), «POLOS» (Todo el año), «SHORT» (Verano) y «CASACA» (Todo el año). A y D se componen de GML de PARKA; B de SHORT; C de ARTICULOS DEPORTIVOS; E de POLOS; una lámina G mezcla PARKA y CASACA.

| # | Archivo | Qué prueba |
|---|---|---|
| T-1 | `tests/cobertura.temporada.test.ts` | R-3: A y D → `invierno`; B → `verano`; G → `todo_el_ano` con `temporada_mixta` y `temporadas_lineas` = [CASACA Todo el año, PARKA Invierno]; un mal clasificado de SHORT en A no la vuelve mixta; lámina sin GML conocido → `todo_el_ano` |
| T-2 | ídem | **ARTICULOS DEPORTIVOS:** con sus equivalencias solo en una agrupación de verano y la línea en «Todo el año», la lámina C sale `todo_el_ano`, aparece con el filtro «Todo el año» y **no** con «Verano»; `pistaTemporadaLinea` da «Verano 100 %» y **nada** escribe ni propone cambiarla (no existe función de sugerencia que la toque) |
| T-3 | ídem | Etiqueta → código con `temporadaDeLinea` («Todo el año» → `todo_el_ano`; valor desconocido → `todo_el_ano`) |
| T-4 | `tests/cobertura.vista.test.ts` (se amplía) | URL: ausente → todas; `invierno,verano` → esas dos; `verano,verano,xyz` → `verano`; `xyz` → todas; las tres → no se escribe; orden de escritura fijo; «Quitar filtros» las vuelve a todas y no toca `sin_oc` |
| T-5 | `tests/cobertura.calculo.test.ts` (se amplía) | R-4: el IMI de A a E es idéntico con cualquier temporada; `calculo.ts` no contiene «temporada» (estática). R-5: con las tres, indicador y grilla idénticos a C-4 de la ficha 16; con solo `invierno` (A y D), el indicador de dic-26 tiene Líneas 2 y el agregado del mundo es el de C-3 (END 2 100, AVG 720, IMI 2,9); con solo `verano`, B «sin venta» y Líneas 1 (con las bandas vigentes al construir) |
| T-6 | ídem | El filtro se combina con género, «Mis GM» y el interruptor (intersección); sin líneas → vacío «Ninguna línea con este filtro»; sin ninguna línea marcada Invierno o Verano y el filtro sin «Todo el año» → el aviso de §4.2 |
| T-7 | `tests/cobertura.servicio.test.ts` (se amplía) | R-8: `claveCobertura` cambia si cambia la huella de `lineas` y no cambia si no; incluye `VERSION_METODO_COBERTURA` nuevo |
| T-8 | ídem | `recortarParaRol` con `COMPRADOR_VE_CIFRAS_PLAN = false` conserva `temporada`, `temporada_mixta` y `temporadas_lineas`; con `true`, también |
| T-9 | `tests/cobertura.estatico.test.ts` (se amplía) | R-1: solo `src/lib/arbol/catalogos.ts` hace `.from("lineas")` con `insert`/`update`; `src/lib/cobertura/` sigue sin `.from(`; no existe ruta nueva bajo `src/app/api/lineas/` |
| T-10 | `tests/cobertura.excel.test.ts` (se amplía) | Columna Temporada en `cobertura` (todas las líneas, «Todo el año (mixta)» en G); `indicador` filtrado; `parametros` con «Temporadas» |
| T-11 | `tests/arbol.temporada-pista.test.ts` (nuevo) | `pistaTemporadaLinea`: cuenta por temporada de agrupación activa, «sin agrupación» aparte, ignora equivalencias inactivas y agrupaciones inactivas |
| T-12 | `tests/ux6.cache-catalogos.test.ts` | Sigue pasando (ninguna ruta de escritura nueva) |

Antes de cada commit: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`.

### 6.2 Hito con Javier (sección AT o la siguiente libre; en Railway)

Precondición: las consultas de §12 corridas (T0) y anotadas.

- [ ] En Maestros › Árbol › Catálogos › Líneas, cambiar PARKA a «Invierno» con el selector: se guarda, el badge cambia en el árbol y el filtro «Invierno» de la pestaña la muestra.
- [ ] La columna «Pista: estacionalidad» de ARTICULOS DEPORTIVOS dice verano y la línea sigue en «Todo el año»: nada la cambió sola.
- [ ] Como comprador, Catálogos no abre (vuelve a Inicio) y en el árbol la temporada se ve solo como badge; en Inicio no aparece el enlace «Marcar en Maestros › Líneas».
- [ ] En Inicio, con las tres temporadas el indicador y la grilla dan lo mismo que antes del cambio.
- [ ] Marcar solo «Invierno»: el indicador y la grilla se recalculan solo con las líneas de invierno, sin recargar la página; la URL lleva `temporadas=invierno`; al copiar la URL en otra pestaña abre igual.
- [ ] El IMI de una línea de invierno es el mismo con y sin filtro.
- [ ] Una lámina que mezcla líneas de invierno y de todo el año sale en «Todo el año», con el detalle que lo explica.
- [ ] Tras marcar una línea en Maestros, Inicio la filtra sin esperar 5 minutos.
- [ ] El Excel trae la columna Temporada con todas las líneas, el indicador filtrado y «Temporadas» en parámetros.
- [ ] Como comprador, el filtro funciona igual.
- [ ] La ayuda explica que el IMI no se corrige por temporada y el efecto de Oriente.

## 7. Fuera de alcance

- **Flujo y Huecos** (opcional, pregunta 4): allí una fila es un GML, así que el filtro sería directo por `lineas.temporada` (sin derivación), pero toca la URL de UX 3, el menú que lleva filtros entre Flujo y Huecos (decisión 476) y su Excel. Tanda aparte si Javier lo pide.
- **Desglose del indicador por temporada** (filas Invierno / Verano / Todo el año en lugar de, o además de, Hombre / Mujer / Infantil): opcional, pregunta 1.
- Temporada por GML (opción B, §2.3) o por lámina.
- Sugerencia automática, marcado en bloque, importación de temporadas desde Excel.
- Pista por concentración de venta sin Oriente (pregunta 6).
- Corregir el IMI o las bandas por temporada (corrección D: la estacionalidad ya está en el denominador). Las bandas son del otro agente.
- Unificar las etiquetas «Toda temporada» (agrupaciones, M6) y «Todo el año» (líneas): se deja como está; Inicio usa «Todo el año», la del maestro de líneas.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| Nadie marca las líneas y el filtro no sirve | Aviso con enlace a Maestros cuando el filtro deja fuera «Todo el año» y no hay marcas (§4.2) |
| La lámina mixta queda en «Todo el año» aunque sea casi toda de invierno | Detalle visible con sus líneas; pregunta 2 (regla por mayoría de venta si Javier la prefiere) |
| Una línea cambia de temporada según género·mundo y la marca del catálogo no alcanza | V1 en la T0; opción B lista (§2.3); pregunta 3 |
| Leer «Verano» en invierno y ver IMI altos lleva a pensar que sobra stock | Texto de ayuda (§4.4): la venta proyectada ya trae la estacionalidad y Oriente |
| El cambio de bandas en paralelo choca en `indicador-cobertura.tsx`, `vista-cobertura.ts` o `VERSION_METODO_COBERTURA` | Esta ficha no toca bandas; quien cierre segundo rebasa y sube la versión de método sobre la del otro (§10) |
| Marcar líneas dispara avisos «Las líneas sugieren …» en agrupaciones de M6 | Es el comportamiento registrado el 2026-10-13; solo aviso, no cambia curvas (R-6) |

## 9. Decisiones propuestas (477 a 483; se registran al construir, renumeradas desde la 495)

- **477 · La temporada de Inicio sale de `lineas.temporada`, sin migración.** Tres valores (Invierno, Verano, Todo el año). La de una lámina se deriva de las líneas de sus GML propios: todas iguales, esa; mezcladas, Todo el año con la marca «mixta» y su detalle. *Descartado:* temporada por lámina (se pierde al dividir) y por GML (solo si la T0 lo justifica y Javier lo pide, §2.3).
- **478 · La temporada la marca una persona; no hay sugerencia automática ni «Aplicar sugerencias».** Por defecto, Todo el año. La pantalla de Líneas muestra como pista, solo lectura, dónde caen sus equivalencias en Estacionalidad. *Por qué:* la estacionalidad de las agrupaciones falla (ARTICULOS DEPORTIVOS) y la venta total no sirve porque Oriente vende las líneas de verano todo el año. *Reemplaza* lo pedido en el encargo original (sugerencia con botón); no cambia ninguna decisión registrada (la del 2026-10-13 ya descartaba heredar temporadas automáticamente).
- **479 · La temporada no corrige el IMI: solo filtra.** `calculo.ts` no cambia; el IMI ya divide entre la venta proyectada de los 3 meses siguientes, que trae la estacionalidad.
- **480 · Filtro «Temporada» en Inicio, multiselección, por defecto las tres, en la URL como `temporadas=` (códigos de M14).** Recalcula en el navegador el indicador, la grilla y la hoja `indicador` del Excel; la hoja `cobertura` lleva la columna Temporada con todas las líneas (312). «Quitar filtros» lo reinicia. Sin parámetro nuevo en `GET /api/cobertura` (313).
- **481 · `temporada`, `temporada_mixta` y `temporadas_lineas` viajan a los cuatro roles** (lista de permitidos del comprador).
- **482 · La huella de `lineas` entra en la clave de cobertura** (`leerHuellaLineas`) y `VERSION_METODO_COBERTURA` sube; excepción acotada a la 311 (e), que deja los maestros fuera: una marca nueva debe verse en Inicio al instante.
- **483 · Alcance mínimo: solo Inicio** (y la hoja `cobertura` del Excel de la Mesa). Flujo, Huecos y el desglose del indicador por temporada quedan como opcionales.

## 10. Plan de construcción

| Tanda | Quién | Qué |
|---|---|---|
| T0 | quien tenga el MCP en `vector-two` (solo lectura) | Correr V1 a V4 (§12), anotar conteos aquí y llevar el resultado de V1 y V3 a Javier (preguntas 3 y 6) |
| T1 | `backend` (opus) | `leerHuellaLineas` (`src/lib/arbol/consultas.ts`); `temporadaDeLamina` en `insumos.ts`; tipos de §3.1; lista de permitidos; clave y versión de método; `motivo` de `INVALIDACIONES`; T-1 a T-3, T-5 (estática), T-7 a T-9 |
| T2 | `frontend` (opus) | Pantalla de Líneas (§4.1, `src/lib/arbol/temporada.ts`, T-11); Inicio (§4.2, §4.4; `vista-cobertura.ts`, `cobertura.tsx`, `indicador-cobertura.tsx`, `grilla-cobertura.tsx`); Excel (§4.3, T-10); T-4 a T-6 |
| T3 | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | Tamaño de la respuesta, 390 px, comprador; PLAN, DECISIONES 477 a 483, CHANGELOG, checklist, `APP_VERSION` |

**Convivencia con el cambio de bandas:** los dos tocan `indicador-cobertura.tsx`, `grilla-cobertura.tsx`, `vista-cobertura.ts` y quizá `parametros.ts`. Esta ficha no toca ninguna constante de banda ni el semáforo. Si las dos tandas están abiertas a la vez, se construye primero la de bandas y esta rebasa encima; `git add` por ruta, nunca `-A`.

## 11. Preguntas abiertas para Javier (cada una con su defecto; ninguna bloquea)

1. **¿Para qué vas a usar el filtro?** ¿Para ver por separado la cobertura de las líneas de cada temporada (y entonces conviene además un desglose del indicador con filas Invierno / Verano / Todo el año), o para sacar algunas líneas del indicador (por ejemplo, dejar fuera las de verano en invierno)? *Por defecto: solo el filtro, que sirve para las dos cosas; el desglose queda como opcional.*
2. **Una línea de Inicio que junta líneas de distinta temporada** (por ejemplo, PARKA de invierno con CASACA de todo el año, o las «Otras»), ¿cuenta como Todo el año, o como la temporada que más vende? *Por defecto: Todo el año, con el detalle a la vista.*
3. **¿Una misma línea puede ser de una temporada en un género o mundo y de otra en otro** (por ejemplo, POLOS de verano en Hombre y de todo el año en Infantil)? *Por defecto: no, una temporada por línea del catálogo. Si la consulta V1 muestra casos y dices que sí, se agrega la temporada por género·mundo·línea con una migración pequeña (§2.3).*
4. **¿Quieres el mismo filtro en Compras › Flujo y Huecos?** *Por defecto: no por ahora; solo Inicio.*
5. **¿Te basta marcar línea por línea** (son 87 y, por lo que se ve, una decena candidatas a Invierno o Verano), o quieres marcar varias a la vez? *Por defecto: línea por línea.*
6. **¿Quieres una pista calculada con la venta sin las tiendas de Oriente** (qué parte de la venta cae en los meses de invierno o de verano)? Solo es posible si la zona de las tiendas distingue Oriente (consulta V3), y seguiría siendo una pista, nunca un valor aplicado. *Por defecto: no; la pista es solo dónde caen las equivalencias en Estacionalidad.*
7. **¿Está bien el texto de ayuda de §4.4** sobre Oriente y sobre que el IMI no se corrige por temporada? *Por defecto: sí.*

## 12. Anexo: verificación de datos (solo `select`, proyecto `vector-two`, `tzjsxzmsvvhxyiooihyq`; nunca `lukers-compras`)

**Estado: corrido el 2026-12-11** (solo `select`, proyecto `vector-two`). Se anotan solo conteos y nombres de línea del catálogo; ninguna cifra de negocio.

- **V1.** Hay 87 líneas con GML en alguna agrupación.
  - **49 son uniformes**: todos sus GML caen en la misma combinación de temporadas. Las de una sola temporada son:
    - invierno: ACCESORIOS INVIERNO, BOXER, CAFARENA, CAMISACO, CARDIGAN, NECESER, PANTUFLAS, PARKA y POLOS MT;
    - verano: ARTICULOS DEPORTIVOS, que según Javier es «Todo el año»;
    - el resto: todo_el_ano.
  - **38 tienen GML en combinaciones distintas.** De ellas:
    - 23 tienen **cada GML puro pero distinto entre sí**, así que la temporada varía según género·mundo. Por ejemplo: CONJUNTO y TOP (invierno | todo_el_ano | verano), CALENTADOR (invierno | verano), BUZO, JOGGER, GORROS y SACOS (invierno | todo_el_ano), SHORT, BERMUDA, ZAPATILLAS y ROPA DE BAÑO (todo_el_ano | verano).
    - 15 tienen algún GML que **ya mezcla** dentro de sí: BLAZER, BODY, CALZADOS, CAMISAS, CAMISAS ML, PANTALON, POLERAS, POLOS, ABRIGO, BLUSAS, CASACAS, CHALECOS, CHOMPAS, CROPTOP y FALDA.

  Conclusión: la pista de agrupaciones sugiere que la temporada **puede variar por género·mundo en 23 líneas**. Como la pista no es fiable (lo muestra ARTICULOS DEPORTIVOS), esto pasa a la pregunta 3 de Javier. Los dos modelos son compatibles: se construye por línea del catálogo y, si Javier lo pide, se agrega la excepción por GML de §2.3.
- **V2.** De 212 láminas activas, solo **7 mezclan líneas del catálogo**, y las 7 son «Otras». La regla de mixtas (pregunta 2) afecta poco.
- **V3.** Ninguna tienda activa tiene `zona` (11 tiendas y 1 CD, todas «(sin zona)»). **No se puede separar Oriente**, así que la pregunta 6 queda en «no» sin preguntarle a Javier.
- **V4.** Las 87 líneas activas están en «Todo el año», como se esperaba.

| # | Qué responde | Uso |
|---|---|---|
| V1 | Por línea del catálogo: ¿sus GML caen en la misma combinación de temporadas de agrupación (uniforme), en combinaciones distintas pero cada GML puro (varía por género·mundo), o hay GML que ya mezclan? | Pregunta 3 y opción B |
| V2 | Cuántas láminas activas mezclan líneas del catálogo (y cuántas de ellas son «Otras») | Peso real de la regla de mixtas (pregunta 2) |
| V3 | Valores de `tiendas.zona` | Si Oriente se puede separar (pregunta 6) |
| V4 | Temporadas actuales de `lineas` | Línea base (se espera 87 «Todo el año») |

```sql
-- V1
with eq as (
  select n.linea_id, n.id as gml_id, a.temporada
  from public.equivalencias e
  join public.genero_mundo_linea n on n.id = e.genero_mundo_linea_id and n.activo
  join public.agrupaciones_estacionalidad a on a.id = e.agrupacion_estacionalidad_id and a.activo
  where e.activo),
por_gml as (
  select linea_id, gml_id, array_agg(distinct temporada order by temporada) as t
  from eq group by linea_id, gml_id)
select l.nombre,
       count(*)                                   as gml_con_agrupacion,
       count(distinct p.t)                        as combinaciones,
       bool_and(cardinality(p.t) = 1)             as cada_gml_puro,
       string_agg(distinct array_to_string(p.t, '+'), ' | ') as detalle
from por_gml p join public.lineas l on l.id = p.linea_id and l.activo
group by l.nombre
order by count(distinct p.t) desc, l.nombre;
-- combinaciones = 1 → uniforme (basta el catálogo); > 1 y cada_gml_puro → varía por género·mundo; not cada_gml_puro → mezcla dentro del GML

-- V2
select count(*) filter (where x.lineas > 1)                as laminas_multilinea,
       count(*) filter (where x.lineas > 1 and x.es_otras) as de_ellas_otras,
       count(*)                                            as laminas_activas
from (select l.id, l.es_otras, count(distinct n.linea_id) as lineas
      from public.laminas l
      join public.lamina_gml lg on lg.lamina_id = l.id and lg.activo and lg.rol = 'propio'
      join public.genero_mundo_linea n on n.id = lg.gml_id
      where l.activo group by l.id, l.es_otras) x;

-- V3
select coalesce(zona, '(sin zona)') as zona, tipo, count(*) as tiendas
from public.tiendas where activo group by zona, tipo order by zona, tipo;

-- V4
select temporada, count(*) filter (where activo) as activas, count(*) as total
from public.lineas group by temporada order by temporada;
```
