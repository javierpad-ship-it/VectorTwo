# 08l · Necesidades de compra por IMI

> **Estado: especificación del `arquitecto` (opus) del 2026-12-16, sin construir.** Antes de construir pasa por el `arquitecto-revisor` y por las preguntas de §12.
>
> - **Pedido de Javier (2026-12-16):** «por otro lado dentro de compras construyamos este spec». El spec es `datos/specs/SPEC-necesidades-compra-imi.md`. Esa carpeta está ignorada por git y debe seguir así: el spec trae cifras reales de Lukers. **Esta ficha no repite ninguna cifra real ni nombra las líneas de sus casos de prueba.** Cuando hace falta, cita «el caso 8.x del spec en `datos/specs/`».
> - **Alcance:** la fase 1 del spec (§1 a §8). La fase 2 (§10: alertas, guardar escenarios, convertir una sugerida en borrador, etc.) queda fuera (§7).
> - **Numeración fija (dada por el coordinador):** ficha `08l`, **decisiones 512 a 525**, **hito BF** del checklist y commits `M8:`. No son de esta ficha:
>   - la 505 a 508 (UX 11, sin construir);
>   - la 509 y la BC (SEG 1, `0.36.0`);
>   - la 510 y la BD (UX 12, `0.35.6`);
>   - la 511 y la BE (08k, contacto del proveedor, que propone la `0.37.0 · M8 k`).
> - **Una migración** (§2.3), con marcador `08L1`. Su número sale de la regla de la decisión 48 (siguiente libre por orden de cierre). La 0059 y la 0060 están reservadas por SEG 1 y la 08k no lleva migración, así que **previsiblemente es la `0061`**. El `datos` confirma el número contra `supabase/migrations/` y el registro de PLAN §5 el día que cierra. Ese registro todavía dice «siguiente libre: 0059»; lo corrige el `documentador` (ver §10, riesgo 12).
> - **Versión propuesta: la siguiente menor libre al cerrar**, por la regla de la 491 (que matiza la 298): módulo con migración, rutas y pantalla nuevas. Con el orden previsto (UX 12 `0.35.6`, SEG 1 `0.36.0`, 08k `0.37.0`) es la **`0.38.0 · M8 l`**. Si la 08k cierra después, esta toma la `0.37.0 · M8 l` y la 08k corre a la siguiente. Se construye en dos lotes que se publican juntos (§9).
> - **Esta pantalla no escribe compras, proyecciones ni stock.** Lo único que escribe son los parámetros predeterminados, con su historial (§2.3).

## 1. Objetivo

Javier compra con una política de mínimos y máximos medida en IMI (meses de inventario): cuando el IMI proyectado de una línea cae por debajo del **punto de reposición**, hay que pedir lo necesario para volver al **IMI objetivo**. Hoy esa cuenta se hace a mano en una planilla, GMLam por GMLam (GML × agrupación de marca), cruzando el stock, las compras en camino y la venta proyectada.

Este módulo la automatiza sobre los mismos datos que usa el Flujo mensual. Para cada GMLam y cada mes de una ventana elegida dice cuánto conviene que llegue, en qué mes y con qué IMI queda. Lo muestra en una tabla agrupable con KPIs, un panel con el flujo de cada GMLam y un Excel con fórmulas, para que el planner, el gerente de compras y los compradores vean de un vistazo qué falta comprar en 2027 y dónde ya no llega a tiempo.

## 2. Modelo de datos

### 2.1 De dónde sale cada dato: el cálculo se monta sobre el Flujo

**La regla de oro del spec** («las entradas cuadran con `/api/flujo`») se cumple de la manera más directa: Necesidades no relee stock, compras ni proyección por su cuenta. Parte del mismo `FlujoCalculado` que arma `obtenerFlujo` (`src/lib/flujo/servicio.ts`), con la misma caché por huella (`huellaCalculoFlujo`, `VERSION_METODO_FLUJO`). Toma sus series por fila y las suma por GMLam. Así las tres entradas (stock inicial, llegadas y venta) salen idénticas por construcción, y cualquier corrección futura del Flujo llega sola a Necesidades.

Al contrastar cada definición del §4 del spec con el código aparecen diferencias. En todos los casos manda lo que hace el Flujo, porque es lo que pide la regla de oro:

| # | El spec dice | El código (Flujo) hace | Qué hace Necesidades |
|---|---|---|---|
| 1 | Ruta `/planificacion/necesidades`, botón «Abrir en Flujo» a `/planificacion/flujo` | El Flujo vive en `/compras/flujo`, menú **Compras**, visible para los cuatro roles | **`/compras/necesidades`**, en Compras, justo después de «Flujo mensual». La ve quien ve el Flujo (§4.1) |
| 2 | Predeterminados en `flujo_parametros`, clave `'necesidades'` | `flujo_parametros` no tiene historial, y `flujo_huella_base()` lee `max(updated_at)` de todas sus filas sin filtrar por clave (ver §2.3) | **Tabla propia `necesidades_parametros`**, versionada y de solo inserción (§2.3) |
| 3 | Stock: `venta_stock_vigente` del último mes cerrado | `stock_k.total` de la fila: CD más tiendas activas del mes k′ (último cerrado), con el negativo truncado por fila | Igual que el Flujo: suma de `stock_k.total` de las filas de la GMLam |
| 4 | Llegadas en el mes de `compra_lineas.llegada_periodo` | Cada **entrega** (`compra_linea_entregas.periodo`) en su mes, con el pendiente repartido en FIFO (`pendientesPorEntrega`). `llegada_periodo` solo guarda la primera entrega | Igual que el Flujo: por entrega. Una línea con tres entregas llega en tres meses, no en uno |
| 5 | Si el mes de llegada ya pasó, cuenta en el primer mes del flujo | Igual (la entrega vencida, con periodo ≤ k′, cuenta en k′+1). Además, una recepción registrada con mes mayor que k′ cuenta en el mes de la recepción | Igual que el Flujo |
| 6 | Agrupación: `coalesce(linea.agrupacion_marca_id, agrupación de la marca)` | `linea.agrupacion_marca_id ?? agrupacionDeMarca(unidadDeMarca(marca))`: si la marca es parte de un conjunto, la agrupación de la cabeza. Los lotes se reparten por su reparto guardado; lo que no encuentra fila va a `sin_fila` | Igual que el Flujo. Lo que va a `sin_fila` se informa en un aviso (§3.1) |
| 7 | «Incluir borradores» (Sí por defecto) | «Posibles» = compras en estado `borrador`, en cualquier etapa previa a la OC (`ESTADOS_COMPRA_POSIBLES`). Suman según el interruptor «Incluir compras sin OC» (decisión 468), parámetro `sin_oc` en la URL | **El mismo interruptor del Flujo**, con el mismo rótulo, encendido por defecto y viajando por la URL igual (§4.2). No se inventa un segundo nombre para lo mismo |
| 8 | Venta: proyección viva con `nivel_proyectado = 'GML'` más las filas por tienda | La demanda de cada fila del Flujo suma **todas** las filas de su clave en la viva, la base y las de tienda (R511 y R512 de 07k). Los nodos GMLE dan una fila del Flujo por equivalencia | La demanda del Flujo, sumada por GMLam. Con `'GML'` solo se perderían los nodos GMLE; aquí sus filas de equivalencia se suman a su GMLam (pregunta P5) |
| 9 | Después del último mes, la venta repite ene–mar, como la Mesa | `extenderDemanda(demanda, true)` repite los últimos 12 meses: con 12 o más meses, el mismo mes calendario; con menos, cicla | `extenderDemanda`. Con el horizonte cerrando en diciembre da exactamente ene–mar. Con horizonte corto (menos de 12 meses) cicla y sale un aviso (§5.2) |
| 10 | Stock final = `max(0, base + sugerida)` | El Flujo arrastra el stock negativo (lo vendido sin stock se descuenta de lo que llega después) | Necesidades corta en 0, como pide el spec. **Después de un mes en quiebre, su stock difiere del Flujo a propósito.** La regla de oro cubre las entradas (venta, llegadas, stock inicial), no el stock proyectado (R5, R22) |
| 11 | IMI = stock final ÷ promedio de venta de los 3 meses siguientes | El IMI del Flujo es stock ÷ VPM a 12 meses | IMI a 3 meses, como pide el spec y como hace Inicio (`meses_promedio: 3` de M16). La pantalla lo rotula «IMI a 3 meses» en todos lados para que no se confunda con el del Flujo (§4.9) |
| 12 | No menciona intercompany | La reposición directa de intercompany (`proyeccion.meses[i].reposicion`, M13) entra en el stock del Flujo | Entra en la base con el mismo signo que en `calcularFlujo`, como término propio. En el panel tiene su fila solo si algún mes es distinto de 0 |
| 13 | Estado de decisión: `proyeccion_fila_anios` del año siguiente, fila de cadena | El Flujo no lee el estado de decisión | Lectura nueva y liviana sobre la misma proyección que alimenta al Flujo (§2.2) |
| 14 | «Viaje» en el detalle de cada compra | `LlegadaApi` no tiene viaje: trae embarque y paquete | Se muestran **Embarque / paquete**, que es lo que existe |

### 2.2 Lecturas nuevas, sin migración

1. **Estado de decisión por GMLam.** Función nueva en `src/lib/proyeccion/servicio.ts`, con su conjunto de columnas en `consultas.ts`. Lee los registros de cadena (`proyeccion_filas.tienda_id is null`) del año de decisión y de la misma proyección que usó el Flujo (el id sale de `FlujoCalculado.cerrada`, nunca de una segunda búsqueda de «la viva»). Columnas: de la fila, `id, gml_id, equivalencia_id, agrupacion_marca_id, tienda_id, activo`; del año, `anio, decidido, origen, decidido_at, decidido_por_nombre`. Se cachea con la misma clave que `filasLigerasCacheadas` (id de la proyección, revisión, `updated_at`), así que no relee mientras la viva no cambie.
   - `COLUMNAS_ANIO_LIGERA` no trae `decidido_at` ni `decidido_por_nombre`, y `FilaCerradaApi` no trae ninguno de los campos de decisión. Por eso es una lectura aparte, sin ensanchar la que usa el Flujo: ensancharla haría más pesada la respuesta de `/api/flujo`.
   - **Año de decisión** = el año del mes «desde» de la ventana. Con los predeterminados de diciembre de 2026 es 2027, que es el «Decisión 2027» del spec. La columna se rotula con ese año («Decisión 2027», «Decisión 2028»).
2. **«Solo decididas».** Recalcula la venta solo con los registros decididos, con las mismas funciones puras del Flujo (`filasFlujo` y `demandaDeFila` de `src/lib/flujo/filas.ts`) aplicadas a las filas de la `cerrada` filtradas. No toca stock ni llegadas, que no dependen de la decisión (R17).
3. **Lámina de la GML.** `laminaDeGml(gmlId)` en `src/lib/mesa/consultas.ts`, sobre el único `lamina_gml` activo por GML (`lamina_gml_gml_activo_uniq`). Solo se pide para los roles que ven la Mesa.
4. **Detalle de llegadas de una GMLam.** Se reutiliza lo que hace `leerFilaDetalle` en `src/lib/flujo/servicio-llegadas.ts` (`armarLlegadas`, `agrupadoresDe`, `nombresDe`, `filasVisiblesPorRol`). Se extrae a un ayudante compartido, sin cambiar lo que devuelve el Flujo (refactor con sus pruebas actuales en verde), y se llama para las filas de la GMLam.
5. **Grupo.** Sale del código de género de la GML con `grupoPantallaDe` (`src/lib/mesa/laminas.ts`): `H` es Hombre, `M` es Mujer, `JOVENCITOS`, `JOVENCITAS`, `NINOS`, `NINAS` y `BEBE` son Infantil, y cualquier otro código cae en **«Otros»**. No hace falta columna nueva. El código de género sale del árbol que ya carga el Flujo (`catalogo`). El `backend` lo verifica al construir; si el árbol no lo trajera, se lee de `generos` por el `genero_id` de la GML.

### 2.3 Tabla nueva `necesidades_parametros`

**Por qué no `flujo_parametros`, aunque el spec lo pida:**

1. **Invalidaría las cachés de media aplicación.** `flujo_huella_base()` (0025 §10, reescrita en 0055 sin cambiar esa línea) incluye `'parametros', (select max(fp.updated_at) from public.flujo_parametros fp)`, sin filtrar por clave. Cada vez que alguien guardara sus predeterminados de Necesidades cambiaría la huella del Flujo. Eso tira las cachés de todo lo que la consume: Flujo, Huecos, el contexto de Compras, Inicio › Cobertura (`src/lib/cobertura/servicio.ts`) y Precios objetivo (`src/lib/precios-objetivo/consultas.ts`). Todos los usuarios pagarían un recálculo en frío (hasta 8 s) por un cambio que no afecta ninguno de esos números.
2. **Mezclaría significados.** En `flujo_parametros`, `imi_min` e `imi_max` son el rango 4–8 del IMI a 12 meses del Flujo. Guardar ahí la reposición y el objetivo de un IMI a 3 meses invita a confundirlos.
3. **No tiene historial**, y el spec lo pide.
4. No rompería las lecturas actuales, que filtran `clave = 'global'`, pero los puntos 1 a 3 alcanzan.

**Patrón:** el de `parametros_teoricos` (0052) y el de los parámetros de cobertura de M16. Es una tabla versionada de solo inserción: cada guardado es una versión nueva, la vigente es la de mayor `version` y las anteriores son el historial. **No entra en `flujo_huella_base()` ni en la época de maestros de REND 1**: el cálculo de Necesidades no depende de los predeterminados, sino de los parámetros que lleguen en la consulta.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `uuid` | no | `default gen_random_uuid()`, PK |
| `version` | `integer` | no | **único**, `check (version >= 1)`. La vigente es la de mayor versión |
| `objetivo` | `numeric(3,1)` | no | `check (objetivo between 4 and 12)` |
| `reposicion` | `numeric(3,1)` | no | `check (reposicion between 1 and 6)` |
| `desde_offset` | `smallint` | no | Meses desde el mes actual de Lima hasta el primer mes de la ventana. `check (desde_offset between 0 and 23)` |
| `hasta_offset` | `smallint` | no | Ídem para el último mes. `check (hasta_offset between 0 and 23)` |
| `lead_meses` | `smallint` | no | Meses desde el mes actual hasta el primer mes en que se puede sugerir. `check (lead_meses between 0 and 23)` |
| `incluir_sin_oc` | `boolean` | no | `default true` (decisión 468) |
| `base_venta` | `text` | no | `check (base_venta in ('decidido_o_propuesto','solo_decididas'))` |
| `nota` | `text` | sí | `check (char_length(nota) <= 200)` |
| `perfil_id` | `uuid` | sí | FK a `perfiles(id)` `on delete set null`, con índice |
| `usuario_nombre` | `text` | no | Copia del nombre al guardar, `check (char_length(usuario_nombre) <= 120)` |
| `created_at` | `timestamptz` | no | `default now()` |

- **Checks de conjunto:** `objetivo >= reposicion`, `desde_offset <= hasta_offset`, `lead_meses <= hasta_offset`. **La igualdad se admite** porque el caso 8.4 del spec (el total general contra la hoja v3) se calcula con reposición igual al objetivo, y eso choca con la validación «mayor que» del §3 y el caso 8.5 del mismo spec. Es la pregunta P0; si Javier mantiene «mayor que», el check pasa a `>` y el caso 8.4 se valida con el Excel (§4.7), cambiando ahí las celdas amarillas. La regla «primer mes ≥ desde» no se exige: el primer mes efectivo es el mayor de los dos (R9), y un `lead_meses` menor que `desde_offset` es válido (sugerir desde que empieza la ventana).
- **Sin `activo` ni `updated_at`.** Es la misma excepción documentada que `parametros_teoricos`: las filas no se editan ni se apagan; se agrega una versión. Se suma a la lista de tablas de solo inserción de PLAN §4 y del humo de 0035.
- **Por qué offsets y no meses fijos.** Los predeterminados se guardan relativos al mes actual de Lima. Con 1, 7 y 2, en diciembre de 2026 dan ventana ene–jul 2027 y primer mes feb-27, que es exactamente lo que pide el spec («horizonte ene–jul del año siguiente; primer mes = mes actual + 2»). En enero de 2027 dan feb–ago 2027 y primer mes mar-27, así que nunca queda una ventana vencida guardada. En la URL viajan meses absolutos (§3.1). La alternativa, meses fijos del año siguiente, es la pregunta P4.
- **Inmutabilidad:** un trigger `before update` rechaza cualquier cambio salvo poner `perfil_id` en nulo (lo que hace el `on delete set null`), y un trigger `before truncate` rechaza el truncado, igual que en 0052.
- **Semilla:** la versión 1 con 6, 3, 1, 7, 2, `true`, `'decidido_o_propuesto'` y `usuario_nombre = 'Sistema'`, insertada con `where not exists`.
- **Función** `guardar_parametros_necesidades(p_base_version integer, p_parametros jsonb, p_actor jsonb)`, igual que `guardar_parametros_teoricos`:
  - toma `pg_advisory_xact_lock` con una clave propia;
  - si `p_base_version` no es la vigente, devuelve `parametros_cambiaron` con la versión vigente;
  - si los valores son iguales a la vigente, devuelve `sin_cambios`, sin insertar;
  - si no, inserta `version = vigente + 1` y devuelve `guardada` con la fila.
- **Seguridad:** RLS activo sin políticas; `revoke all` a `public`, `anon` y `authenticated`; `grant select, insert` a `service_role`, sin `update` ni `delete`. Las funciones (la de guardar y las de los triggers) son `security invoker`, con `search_path = ''` y `execute` solo para `service_role`, como en 0052.
- **Migración** `supabase/migrations/00NN_necesidades_parametros.sql` (previsiblemente 0061), idempotente (`create table if not exists`, `create or replace`, triggers con `drop … if exists`), con su `scripts/humo-00NN.sql` y el `insert` final en `migraciones_aplicadas`. Es **inocua**: no toca tablas existentes, no cambia `flujo_huella_base()` y no hace backfill. Se aplica con el MCP de Supabase solo al proyecto `vector-two`, nunca a `lukers-compras`.

### 2.4 Diagrama

```
        compras · entregas · recepciones      proyección viva (07k)      stock k′
                       \                            |                      /
                        +----------- obtenerFlujo (caché por huella) -----+
                                             |
                                   FlujoCalculado (filas gml|eq|agr)
                                             |
                  +--------------------------+---------------------------+
                  |                          |                           |
        insumos por GMLam            estado de decisión            catálogo y grupo
   (suma de filas: stock, llegadas,  (cadena del año de decisión,  (árbol, grupoPantallaDe)
    posibles, reposición, venta)      caché por revisión)
                  |                          |
                  +------------+-------------+
                               |
                 calcularNecesidad (pura, src/lib/necesidades/calculo.ts)
                   + parámetros de la consulta (objetivo, reposición, ventana)
                               |
            GET /api/necesidades  ·  GET /api/necesidades/[gml]/[agr]
                               |
           pantalla /compras/necesidades (tabla, KPIs, panel, Excel)

   necesidades_parametros (versionada)  <-- PUT /api/necesidades/parametros
   (solo predeterminados; no entra en ninguna huella)
```

## 3. Contratos de API

Todas las rutas siguen las reglas de la casa:

- cada handler empieza con su guard;
- los datos se leen solo con `supabaseAdmin()` desde el servicio;
- la entrada se valida con zod v4 (`leerConsulta`, `leerCuerpo`);
- la respuesta va en `{ data }` con `ok` de `src/lib/api/respuestas.ts`;
- los errores van como `{ error, codigo }` con `errorConCodigo` o `errorConDetalle`;
- `export const dynamic = "force-dynamic"` y `Cache-Control: no-store`, como `/api/flujo`;
- las tres rutas se agregan a `tests/api.guards.analizador.ts`.

Los tipos viven en `src/lib/necesidades/tipos-api.ts` y los esquemas en `src/lib/necesidades/esquemas.ts`. Los errores que vienen del Flujo (`sin_proyeccion`, `sin_mes`, `fila_no_encontrada`) se propagan con su código, su estado y su mensaje de `MENSAJE_ERROR_FLUJO`, sin traducirlos de nuevo.

### 3.1 `GET /api/necesidades`, la lista (guard `requireUser`)

**Consulta** (`necesidadesQuerySchema`):

| Parámetro | Esquema | Si falta |
|---|---|---|
| `objetivo` | `z.coerce.number().min(4).max(12)`, con refine de un decimal como máximo (`Math.abs(x*10 - Math.round(x*10)) < 1e-9`) | el predeterminado vigente |
| `reposicion` | `z.coerce.number().min(1).max(6)`, ídem un decimal | el predeterminado vigente |
| `desde`, `hasta`, `primer_mes` | `z.string().regex(/^\d{4}-(0[1-9]\|1[0-2])$/)` | el predeterminado vigente, convertido a mes absoluto con el mes actual de Lima |
| `sin_oc` | `incluyeSinOc` de `src/lib/flujo/esquemas.ts` (solo `"0"` apaga) | el predeterminado vigente (`incluir_sin_oc`) |
| `base` | `z.enum(["decidido_o_propuesto", "solo_decididas"])` | el predeterminado vigente |

- **Refines con error 400**, código `parametros_invalidos`:
  - `objetivo < reposicion`: «El objetivo no puede ser menor que el punto de reposición». La igualdad se admite (P0). Si Javier mantiene la regla estricta del spec, el refine pasa a `objetivo <= reposicion` con su texto original, «El objetivo tiene que ser mayor que el punto de reposición».
  - `desde > hasta`: «El primer mes no puede ser posterior al último».
  - `primer_mes > hasta`: «El primer mes en que se puede sugerir tiene que estar dentro del horizonte».
- **Los filtros de árbol, de grupo y de decisión y la búsqueda no viajan al servidor.** Son vista, no cálculo, y se aplican en el cliente con funciones puras compartidas (§4.5). Así, cambiar un filtro no recalcula nada. Solo los cinco parámetros de la tabla de arriba piden datos nuevos.
- **Meses fuera del horizonte del Flujo.** El horizonte va de k′+1 a H (`planHorizonte`, hasta 24 meses). Si `desde` es anterior a k′+1 se lleva a k′+1; si `hasta` es posterior a H se lleva a H. En los dos casos sale el aviso `ventana_ajustada` con los meses efectivos. Si la ventana queda vacía (por ejemplo, toda antes de k′+1), se usan los predeterminados y sale el aviso `ventana_vacia`. Esto no es un error 400: una URL guardada de hace meses debe seguir abriendo algo útil.
- **Errores:** 400 `parametros_invalidos` (con `detalle.campo`); 404 `sin_proyeccion` y 404 `sin_mes`, que vienen del Flujo; 401 y 403 de los guards.

**Respuesta** `NecesidadesApi`:

```ts
{
  parametros: { objetivo, reposicion, desde, hasta, primer_mes, sin_oc, base },  // los EFECTIVOS, ya ajustados
  predeterminados: { version, objetivo, reposicion, desde, hasta, primer_mes, sin_oc, base, usuario_nombre, created_at },
  k_prima: Mes,                    // último mes cerrado (stock inicial)
  meses: Mes[],                    // k′+1 … min(hasta+3, H): columnas del cálculo
  extra: Mes[],                    // los meses posteriores a H que se rellenaron con extenderDemanda (0 a 3)
  i_desde: number, i_hasta: number, i_primer: number,   // índices en `meses`
  anio_decision: number,
  proyeccion: { id, nombre, es_viva: boolean, revision: number },  // la misma que usó el Flujo
  catalogo: { generos, mundos, lineas, agrupaciones, ... },        // el mismo formato indexado del Flujo
  mis_combinaciones: string[],     // para «Mis líneas», igual que el Flujo
  filas: FilaNecesidadApi[],
  kpis: KpisNecesidades,           // del universo completo, sin filtros (el cliente recalcula los filtrados)
  cuadre: CuadreFlujo,             // §5, R22
  avisos: AvisoNecesidades[],
}
```

`FilaNecesidadApi` es compacta, para cuidar el tamaño:

```ts
{
  clave: string,                    // `${gml_id}|${agrupacion_marca_id ?? "-"}`
  gml_id, agrupacion_marca_id: string | null,
  g: number, m: number, l: number, a: number | null,   // índices en el catálogo
  grupo: "hombre" | "mujer" | "infantil" | "otros",
  nodos: number,                    // filas del Flujo sumadas (más de 1 si es GMLE)
  decision: { estado: "decidida" | "pendiente" | "sin_proyeccion", origen: "manual" | "propuesta" | "escalada" | "mixto" | null,
              por: string | null, fecha: string | null, venta_anio: number },
  stock_ini: number,
  venta: number[],                  // largo = meses.length; los extra van aparte
  venta_extra: number[],            // 3 valores: los meses siguientes a la última columna
  llegadas: Dispersa,               // firmes + posibles según sin_oc; [índice, unidades][] solo con valor distinto de 0
  posibles: Dispersa,               // la parte de las llegadas que es sin OC (para el desglose); vacía si sin_oc=0
  reposicion_ic: Dispersa,          // intercompany; casi siempre vacía
  sugerida: Dispersa,
  imi: (number | "inf" | null)[],   // IMI a 3 meses del stock final, sin redondear
  imi_base: (number | "inf" | null)[],
  quiebre: number[],                // índices de meses en quiebre sin solución
  total_sugerido: number, n_llegadas: number,
  llegadas_horizonte: number, venta_horizonte: number,
}
```

- **Qué se manda y qué no.** No se mandan `base` ni `stock_fin`: el cliente los reconstruye con la misma función pura cuando abre el panel. La tabla solo necesita `imi` y `sugerida`.
- **Tope de tamaño:** 1.0 MB con 13 meses y 1.6 MB con 24, medidos con la base de producción (la de `/api/flujo` mide entre 1.38 y 1.49 MiB con 1,600 filas). Si se pasa, la primera palanca es mandar `imi` con dos decimales en vez de sin redondear (§10, riesgo 1).
- **Tiempos:** con caché del Flujo caliente, ≤ 0.4 s; en frío, ≤ el frío del Flujo más 1.5 s.
- **Avisos** (`{ codigo, mensaje, n? }`):
  - `ventana_ajustada` y `ventana_vacia`;
  - `sin_fila`: llegadas que el Flujo no pudo ubicar en ninguna fila, con las unidades;
  - `fuera_de_horizonte`: llegadas posteriores a H, que no entran;
  - `horizonte_corto`: la venta extra cicla menos de 12 meses;
  - `sin_curva`: GMLam con filas del Flujo sin curva de proyección; su venta es 0 y salen «sin venta»;
  - `gmlam_vacias`: GMLam con todo en 0, que se omiten, con la cantidad;
  - `descuadre_flujo` (R22);
  - `proyeccion_no_viva`: el Flujo está leyendo la foto de referencia y no la viva (lo dice `proyeccion.es_viva`).

### 3.2 `GET /api/necesidades/[gmlId]/[agrupacionId]`, el panel de una GMLam (guard `requireUser`)

- **Ruta:** `gmlId` es `z.uuid()`; `agrupacionId` es `z.uuid()` o el literal `-` (GMLam sin agrupación). Los `params` son una `Promise` en Next 16. Se esperan y se validan antes de tocar datos.
- **Consulta:** los mismos cinco parámetros de §3.1 con el mismo esquema, porque el panel muestra la misma cuenta que la tabla.
- **Respuesta** `NecesidadDetalleApi`:
  - la `FilaNecesidadApi` completa, con `base`, `stock_fin` y `venta3` explícitos, para que el cliente pueda comprobar su recálculo con ajustes;
  - `componentes`: las filas del Flujo que forman la GMLam (equivalencias de un GMLE), con su nombre y su `enlaceFila` al Flujo;
  - `llegadas`: `LlegadaApi[]` por mes, del ayudante compartido de §2.2 (número, número de OC, proveedor, etapa, marca, embarque, paquete, unidades, pendiente, firme, vencida, id de la compra);
  - `llegadas_ocultas`: por mes, las unidades que el rol no puede ver en detalle (decisión 297; ver §4.1);
  - `lamina_id`: solo para los roles que ven la Mesa (`PLANIFICACION`); para el comprador viaja siempre `null`, sin consultar.
- **Errores:** 400 `parametros_invalidos`; 404 `fila_no_encontrada` si la GMLam no existe en el Flujo con esos parámetros; 404 `sin_proyeccion` y 404 `sin_mes`.

### 3.3 `GET /api/necesidades/parametros` (guard `requireUser`)

Devuelve `{ vigente, historial }`. `vigente` es la versión mayor con sus valores y sus meses absolutos para el mes actual. `historial` son las últimas 20 versiones, de la más nueva a la más vieja, con `version`, los valores, `nota`, `usuario_nombre` y `created_at`. Lo ven todos los roles: es transparente quién cambió el punto de partida de todos.

### 3.4 `PUT /api/necesidades/parametros` (guard `requirePlanner`)

`requirePlanner` deja pasar a `admin`, `planner` y `gerente_compras`, que es el mismo conjunto de `puedeEditarMaestros`. El gerente de compras puede guardar predeterminados, como pidió el coordinador.

**Cuerpo** (`guardarParametrosNecesidadesSchema`, `z.strictObject`):

```ts
{
  base_version: z.number().int().min(1),
  objetivo: z.number().min(4).max(12),        // + refine un decimal
  reposicion: z.number().min(1).max(6),       // + refine un decimal
  desde_offset: z.number().int().min(0).max(23),
  hasta_offset: z.number().int().min(0).max(23),
  lead_meses: z.number().int().min(0).max(23),
  incluir_sin_oc: z.boolean(),
  base_venta: z.enum(["decidido_o_propuesto", "solo_decididas"]),
  nota: z.string().trim().max(200).optional(),
}
```

- **Refines:** `objetivo >= reposicion` (P0), `desde_offset <= hasta_offset` y `lead_meses <= hasta_offset`, con los mismos textos de §3.1. La pantalla convierte los meses absolutos de la barra a offsets con el mes actual de Lima antes de mandar.
- **Respuesta 200:** `{ data: { vigente, accion: "guardada" | "sin_cambios" } }`.
- **Errores:**
  - 400 `parametros_invalidos`;
  - 409 `parametros_cambiaron`, con `detalle.version` (otro usuario guardó antes; la pantalla recarga los predeterminados y avisa);
  - 413 y 415 de `leerCuerpo`;
  - 401 y 403.
- **El actor** (`perfil_id`, `usuario_nombre`) sale de la sesión, nunca del cuerpo.

## 4. Pantallas

### 4.1 Ubicación, rol por rol

- **Menú:** bloque **Compras** (`src/lib/nav.ts`), ítem nuevo **«Necesidades de compra»** en `/compras/necesidades`, justo después de «Flujo mensual», con ancho amplio como el Flujo. El bloque ya es visible para los cuatro roles (`TODOS`); el ítem también.
- **Por qué los cuatro roles.** La decisión 99 deja al comprador ver venta y stock en el Flujo. Necesidades no muestra nada que el Flujo no muestre ya, salvo el estado de decisión con su autor y su fecha, que el comprador ve hoy en Proyección (decisión 501).
- **Atajos entre pantallas.** El interruptor «Incluir compras sin OC» y los filtros compartidos viajan por el menú entre Huecos, Flujo y Necesidades con `hrefConFiltros`, igual que entre Huecos y Flujo (08j «Al construir» 3). El `frontend` agrega la ruta a esa lista y deja fuera los parámetros propios de Necesidades (`objetivo`, `reposicion`, `desde`, `hasta`, `primer_mes`, `base`, `solo_piden`, `agrupar`, `nl`), que no significan nada en las otras pantallas.

| Acción | admin | planner | gerente_compras | comprador |
|---|---|---|---|---|
| Ver la pantalla, cambiar parámetros, filtrar, ordenar y agrupar | sí | sí | sí | sí |
| Abrir el panel de una GMLam y hacer ajustes manuales (solo en su sesión) | sí | sí | sí | sí |
| Descargar el Excel | sí | sí | sí | sí |
| Ver el detalle compra por compra de las llegadas | sí, todas | sí, todas | sí, todas | solo las de sus GM; las demás como un total «de otras líneas», sin detalle (decisión 297) |
| «Abrir lámina en Mesa» | sí | sí | sí | no (no ve la Mesa) |
| «Guardar como predeterminados» y ver el historial | guarda y ve | guarda y ve | guarda y ve | solo ve el historial; no tiene el botón |

El comprador entra con «Mis líneas» encendido, como en el Flujo (`alcanceInicial`), y puede apagarlo.

### 4.2 Barra de parámetros

Arriba, debajo de `IntroPantalla` («Qué hay que comprar para mantener cada línea entre el punto de reposición y el IMI objetivo»), una barra con los parámetros del spec §3. Todo se lee y se escribe en la URL con `useParametrosUrl`: `replace` mientras se escribe y `push` al soltar, igual que el Flujo.

| Control | Componente del kit | Valores | URL |
|---|---|---|---|
| IMI objetivo | botones 6, 7 y 8 y un campo «Otro» (`Field`, numérico, paso 0.1, de 4 a 12) | predeterminado 6 | `objetivo` |
| Punto de reposición | botones 3 y 4 y un campo «Otro» (paso 0.1, de 1 a 6) | predeterminado 3 | `reposicion` |
| Horizonte | dos `select` de mes, «Desde» y «Hasta», con los meses k′+1 … H | predeterminado ene–jul del año siguiente | `desde`, `hasta` |
| Primer mes en que se puede sugerir | `select` de mes, entre «Desde» y «Hasta» | predeterminado mes actual + 2 | `primer_mes` |
| Base de venta | radio de dos opciones: «Decidido, o si no hay, propuesto» y «Solo decididas» | la primera | `base` (solo cuando no es la predeterminada) |
| Incluir compras sin OC | `InterruptorSinOc` (`src/components/compras/interruptor-sin-oc.tsx`), con su rótulo y su ayuda | encendido | `sin_oc=0` solo cuando está apagado |

- **Recálculo.** Cada cambio pide `GET /api/necesidades` con un **debounce de 300 ms**. Mientras llega, la tabla anterior queda visible y atenuada, con «Recalculando…» (`aria-live="polite"`). Si llega una respuesta vieja después de una nueva, se descarta: cada pedido lleva su número y solo se pinta el último, como hace `useLectura`.
- **Error de validación (patrón A5 de UX 10).** Si el objetivo es menor que la reposición (o no es mayor, si Javier mantiene la regla estricta: P0), si «Desde» es posterior a «Hasta» o si el primer mes queda fuera del horizonte:
  - el campo queda con `aria-invalid` y su mensaje debajo (`Field`);
  - arriba sale `ResumenErrores` con enlace al campo, y `useFocoAlFallar` lleva el foco ahí;
  - **no se pide nada al servidor**: la tabla se queda con el último cálculo válido y un aviso «Mostrando el último cálculo válido (objetivo X, reposición Y)». Los textos son los de §3.1. La validación vive en `esquemas.ts` y la usan la barra y el servidor, para que nunca digan cosas distintas.
- **Predeterminados.** A la derecha de la barra:
  - «Volver a los predeterminados», que limpia de la URL los parámetros de cálculo;
  - para admin, planner y gerente de compras, **«Guardar como predeterminados»**, que abre un `Modal` con los valores, el texto «Así abrirá la pantalla para todos», una nota opcional y el historial (§3.3).
  - Si responde 409, el modal dice «Otra persona guardó predeterminados mientras tanto» y muestra los nuevos. Si responde `sin_cambios`, «Ya eran los predeterminados».
  - Debajo de la barra, en gris: «Predeterminados: versión N, de {usuario}, el {fecha}».
- **Filtros de vista**, en una segunda línea plegable («Filtros»), con los componentes y los ids de `filtros-compartidos.ts`:
  - Grupo (Hombre, Mujer, Infantil, Otros), con `ChipsMultiples`;
  - género, mundo, línea y agrupación, con `SelectMultiple`;
  - «Decisión {año}» (Decidida, Pendiente, Sin proyección), con `ChipsMultiples`;
  - «Mis líneas», como en el Flujo.
  - Viajan en la URL con los nombres compartidos (`mio`, `genero`, `mundo`, `linea`, `agrupacion`) y los propios `grupo` y `decision`.

### 4.3 KPIs

Una franja de cinco tarjetas (`Card`), que **respetan la barra de filtros y la búsqueda**, pero no el interruptor «Solo las que piden», que es de visualización de la tabla:

| KPI | Definición |
|---|---|
| Total sugerido | Σ `total_sugerido` de las GMLam visibles, en unidades |
| Llegadas sugeridas | Σ `n_llegadas`: cuántos pares (GMLam, mes) tienen sugerida mayor que 0 |
| GMLam que piden | cuántas tienen `total_sugerido > 0` |
| En quiebre sin solución | cuántas tienen al menos un mes en `quiebre`. Debajo: «N meses en total» |
| Sugerido en pendientes | Σ sugerido de las GMLam con decisión Pendiente o Sin proyección ÷ total sugerido, en %, con un decimal. «—» si el total es 0 |

- Si «Solo las que piden» está encendido y hay GMLam ocultas con quiebre sin solución, la tarjeta de quiebre lo dice: «incluye N que no piden». Puede pasar: una GMLam en quiebre antes del primer mes sin nada que sugerir dentro de la ventana.
- Las cuentas salen de `kpisDe(filas, filtros)` en `src/lib/necesidades/vista.ts`. Es la misma función que usa el servidor para `kpis` del universo, así que no hay dos fórmulas.

### 4.4 Gráfico de lo sugerido por mes

Debajo de los KPIs, barras apiladas por mes de la ventana (desde … hasta), una por grupo: Hombre, Mujer, Infantil y, si hay, Otros.

- **SVG propio**, como `grafico-tiendas.tsx` de la Mesa: la app no tiene librería de gráficos y no se agrega una por esto. La geometría (escalas, alturas, marcas del eje) sale de funciones puras en `vista.ts`, probadas con vitest.
- **Accesible:**
  - `role="img"` con `aria-label` que resume («Sugerido por mes: ene 12,000 u, feb …»);
  - leyenda en texto con el total de cada grupo;
  - cada grupo con su color y además su trama (lisa, rayada, punteada), para que el color no sea lo único que lo distingue;
  - un `<details>` «Ver como tabla» con los mismos números.
- Respeta los mismos filtros que los KPIs. Si el total es 0: «Con estos parámetros no hay nada que sugerir».

### 4.5 Tabla principal

**Componente:** `TablaAgrupada` del kit, con subtotales **arriba** de cada grupo y el total general arriba de todo (convención de la casa, como la grilla de Inicio), grupos plegables y cabecera fija. Agrupación por defecto: **Grupo → Mundo**. Un selector «Agrupar por» permite Grupo, Género, Mundo, Línea, Agrupación o ninguna, en dos niveles como máximo (URL `agrupar`, por ejemplo `grupo,mundo`).

| Columna | Contenido |
|---|---|
| GMLam | género · mundo · línea · agrupación. «Sin agrupación» si es nula. Con un indicador «GMLE» si `nodos > 1` |
| Decisión {año} | `Badge`: verde «Decidida», naranja «Pendiente», gris «Sin proyección», siempre con texto. Título con origen, quién y fecha («Decidida a mano por {nombre} el 07/12/2026») |
| Stock hoy | `stock_ini`, en u. Título: «Stock al cierre de {k′}» |
| Llegadas registradas | Σ de llegadas entre «desde» y «hasta» |
| Venta | Σ de venta entre «desde» y «hasta» |
| Un mes por columna (desde … hasta) | **celda doble:** arriba el IMI a 3 meses con su banda (§4.5.1); abajo la sugerida del mes, en negrita, solo si es mayor que 0. Un mes en quiebre sin solución lleva además el `Badge` «Quiebre» |
| Total sugerido | ordenable; es el **orden por defecto, de mayor a menor** |
| Nº de llegadas | cuántos meses tienen sugerida mayor que 0 |

- **Subtotales:** stock, llegadas, venta, sugerida por mes, total y nº de llegadas se suman. El IMI del subtotal es Σ stock final ÷ Σ venta a 3 meses de sus GMLam, como `agregar` de cobertura (nunca el promedio de los IMI). En los subtotales no hay `Badge` de quiebre; va un contador «N en quiebre».
- **Fila clicable:** toda la fila abre el panel (§4.6) con clic, Enter o Espacio. Es un `<button>` dentro de la primera celda que cubre la fila; no un `onClick` en el `<tr>`.
- **Buscador** (`CampoBusqueda`): texto sobre línea, mundo, agrupación y género, sin tildes ni mayúsculas (como el Flujo). URL `q`.
- **«Solo las que piden»** (`Switch`), encendido por defecto: oculta las GMLam con total sugerido 0. URL `solo_piden=0` solo cuando está apagado. Con todo oculto: `EmptyState` «Ninguna línea necesita compras con estos parámetros», con un botón para apagarlo.
- **Números:** separador de miles con coma y decimal con punto, como el resto de la app (`src/lib/formato.ts`). IMI con un decimal (`etiquetaImi`).
- **Rendimiento del DOM:** con «Solo las que piden» apagado puede haber más de 1,000 filas. Los grupos de segundo nivel arrancan plegados cuando hay más de 300 filas visibles, como la grilla de Inicio. Sin virtualización en esta fase.

#### 4.5.1 Bandas de color del IMI

El spec pide rojo por debajo de 3, ámbar de 3 a 4, verde de 4 a 8 y azul por encima de 8. La casa tiene dos convenciones vivas:

- **Compras (decisión 358, `tonoImi`):** rojo ▼ debajo del mínimo, azul ▲ encima del máximo, sin color en el rango.
- **Inicio (decisiones 477, 480 y 497):** Quiebre < 2 ▼▼, Bajo 2–4 ▼, Sano 4–8 en verde, Exceso > 8 ▲. Además, la UX 11 reserva la 505 a 508 para llevar el exceso azul ▲ y los nombres de banda a toda la app.

**Propuesta (pregunta P1):** las cuatro bandas del spec, con los glifos y los nombres de la casa y con el corte inferior atado al punto de reposición, que es lo que el usuario está mirando.

| Banda | Condición (sobre el valor real, no el redondeado: decisión 480) | Color | Glifo | Nombre |
|---|---|---|---|---|
| Bajo la reposición | IMI < reposición | rojo | ▼▼ | «Bajo el punto de reposición» |
| Bajo | reposición ≤ IMI < 4 | ámbar | ▼ | «Bajo» |
| Sano | 4 ≤ IMI ≤ máx(8, objetivo) | verde | sin glifo | «Sano» |
| Exceso | IMI > máx(8, objetivo), o «sin venta» con stock | azul | ▲ | «Exceso» |

- Con la reposición predeterminada (3) coincide con el spec. Si la reposición es 4 o más, la banda «Bajo» queda vacía. Si el objetivo es mayor que 8, el techo de «Sano» sube al objetivo, para que no pinte de azul justo los meses que se repusieron al objetivo pedido.
- Se usa `bandaDe` de `src/lib/cobertura/calculo.ts` con `{ banda_quiebre: reposicion, banda_min: 4, banda_max: max(8, objetivo) }`, que ya compara con tolerancia `1e-9`, sin reimplementarla.
- No se usa el nombre «Quiebre» para la banda roja: en Inicio «Quiebre» es < 2, y en esta pantalla «quiebre sin solución» es otra cosa (R12).
- Matiza la 358 (que no pinta el rango) solo en esta pantalla, porque el spec pide verde explícito. Se coordina con la UX 11 (505 y 506): si la UX 11 fija otra cosa para Compras, esta tabla la sigue.
- **El color nunca va solo:** glifo, nombre de banda en el título de la celda y una leyenda arriba de la tabla con los cuatro nombres y sus rangos efectivos («Bajo la reposición: menos de 3.0»).

### 4.6 Panel del flujo de una GMLam

Al hacer clic en una fila se abre un **panel lateral derecho** de aproximadamente 60 % del ancho en escritorio y pantalla completa en el celular. El kit no tiene panel lateral (07k lo dejó dicho: «no se inventa uno»), así que esta ficha agrega una **variante `lateral` al `Modal` del kit**. Es aditiva: el `<dialog>` nativo, el foco atrapado, Escape y el título no cambian, y solo cambian la posición y el tamaño. Ningún uso actual cambia. La URL lleva `nl=<clave>`, así que el panel se puede compartir y el «atrás» del navegador lo cierra.

**Encabezado:**

- la GMLam;
- el `Badge` de decisión con su título;
- «Venta {año}: N u ({decidida|propuesta})», que es `venta_anio`. Siempre es la venta vigente de V2, aunque la base sea «Solo decididas»; en ese caso agrega «(la cuenta usa solo lo decidido)».

**Tabla del flujo:** meses en columnas desde k′+1 hasta min(hasta + 3, H); los que caen fuera de la ventana van en gris.

| Fila | Contenido |
|---|---|
| Stock inicial | `stock_ini` del mes (el primero es el de k′; los siguientes, el stock final del anterior) |
| Llegadas registradas | por mes. Con «Incluir compras sin OC» encendido se desglosa en «con OC» y «sin OC». Se expande (`<details>` por mes, o una subtabla) con cada compra: número (enlace a `/compras/registro?compra=<id>`, `hrefCompraLlegada`), marca, embarque / paquete, estado (confirmada / borrador con su etapa) y unidades pendientes. Para el comprador, las de otras GM salen como «N u de otras líneas», sin detalle |
| Reposición intercompany | solo si algún mes es distinto de 0 |
| Llegada sugerida | resaltada, en negrita |
| Ajuste manual | un campo numérico por mes, en todas las columnas del panel (entero, puede ser negativo), en amarillo claro como las celdas editables del Excel |
| Venta proyectada | por mes |
| Stock final | `max(0, base + sugerida)` |
| IMI a 3 meses | con la banda de §4.5.1 |

- **Ajustes manuales:** se guardan solo en `sessionStorage`, por perfil y por GMLam, y nunca viajan al servidor (spec §5). Al cambiar uno se recalcula **en el navegador** con la misma `calcularNecesidad`, sin pedir nada. La fila de la tabla principal y los KPIs usan el resultado con ajustes y la fila muestra «con ajustes». Un botón «Quitar ajustes» los borra. Al cambiar los parámetros de cálculo, los ajustes se conservan por mes calendario.
- **Gráfico** (SVG propio, geometría pura en `vista.ts`):
  - barras del stock final por mes, en el eje izquierdo;
  - línea del IMI a 3 meses en el eje derecho;
  - banda sombreada entre la reposición y el objetivo;
  - marcador ▲ sobre los meses con sugerida;
  - `role="img"` con `aria-label` resumido y leyenda en texto. La tabla de arriba es la alternativa accesible.
- **Nota de cálculo**, una línea por mes con sugerida, con el IMI base a **dos decimales** para que se vea por qué disparó aunque la celda muestre «3.0». Por ejemplo: «Feb: IMI 2.94 < 3.0 → se sugieren 1,840 u para volver a 6.0». Para un mes en quiebre sin solución: «Ene: IMI 1.40 < 3.0, antes del primer mes en que se puede sugerir (feb): quiebre sin solución».
- **Botones:**
  - «Abrir en Flujo», a `/compras/flujo?gml=&agr=&eq=` con `enlaceFila`. Si la GMLam es GMLE, uno por componente o un menú;
  - «Abrir lámina en Mesa», solo si `lamina_id` no es nulo, con `enlaceLaminaMesa(lamina_id, anio_decision)` y el título de `tituloAbreMesa(rol)`.

### 4.7 Excel

Botón **«Descargar Excel»** en la cabecera. Lo arma el navegador, con la misma importación dinámica de `xlsx` que `descarga-libro.ts`, a partir de la respuesta que ya tiene, más los detalles de llegadas que pide en un solo lote. Exporta las GMLam que pasan la barra de filtros y la búsqueda (no aplica «Solo las que piden», para que el Excel tenga todo lo filtrado), con los ajustes de la sesión.

- **Nombre:** `necesidades-imi-<objetivo>-<reposicion>-<AAAAMMDD>.xlsx`, con el objetivo y la reposición escritos con punto (`necesidades-imi-6.0-3.0-20261216.xlsx`).
- **Hojas:**

| Hoja | Contenido |
|---|---|
| Resumen | Celdas de parámetros (amarillas y editables): `Objetivo`, `Reposicion`. Además, como valores fijos: los índices de ventana `iDesde`, `iHasta` e `iPrimer`, la base, el interruptor, la fecha y los filtros aplicados. Todos como **nombres definidos** (`Workbook.Names`). Debajo, una fila por GMLam con grupo, género, mundo, línea, agrupación, decisión, stock, llegadas, venta, sugerida por mes y total, cada sugerida como **fórmula** que apunta a la hoja Flujo. Fila de totales **arriba** con `SUBTOTAL(9, …)` y autofiltro, para que los totales sigan al filtro |
| Flujo | Un bloque por GMLam, en filas: Stock inicial, Llegadas, Reposición IC (si hay), **Ajuste** (amarilla), Venta (con tres columnas extra a la derecha), Base, Venta prom. 3 m, Sugerida, Stock final, IMI, Quiebre. Columnas = meses |
| Llegadas | Una fila por compra y mes: GMLam, mes, número, marca, embarque / paquete, estado, etapa, unidades. Valores, no fórmulas. Para el comprador, las de otras GM como una fila «Otras líneas» por mes, con el total |
| Por agrupación | Sugerida por mes y total por agrupación, con `SUMIFS` que apuntan a las celdas de Resumen. Totales arriba con `SUBTOTAL` |

- **Fórmulas de la hoja Flujo** (mes en la columna de índice `i`; los nombres son los definidos):
  - Base: `=StockIni + Llegadas + ReposIC + Ajuste − Venta`.
  - Venta prom. 3 m: `=AVERAGE(Venta[i+1]:Venta[i+3])`.
  - Sugerida: `=IF(AND(i>=iPrimer, i>=iDesde, i<=iHasta, VP3>0, Base/VP3 < Reposicion-1E-9), MAX(0, ROUND(Objetivo*VP3-Base+1E-9, 0)), 0)`.
  - Stock final: `=MAX(0, Base+Sugerida)`.
  - Stock inicial del mes siguiente: `=StockFinal` del anterior.
  - IMI: `=IF(VP3>0, StockFinal/VP3, IF(StockFinal>0, "sin venta", "—"))`.
  - Quiebre: `=IF(AND(i<iPrimer, VP3>0, Base/VP3 < Reposicion-1E-9), "Quiebre", "")`.
- **Cada celda con fórmula lleva también su valor (`v`) calculado por nosotros**, así el libro se ve bien aunque el programa no recalcule al abrir. El índice `i` de cada columna va escrito en una fila oculta del bloque, como número.
- **Seguridad del libro:**
  - todo texto que viene de datos (nombres de línea, marca, proveedor, notas) pasa por `celdaSegura` de `src/lib/mesa/excel.ts`, que antepone `'` a lo que empieza con `= + - @`, tabulador o retorno;
  - las fórmulas propias son objetos `{ t, v, f }`, que `celdaSegura` no toca;
  - **ningún texto de datos se interpola dentro de una `f`**: las fórmulas solo contienen referencias a celdas, nombres definidos y números. Por ejemplo, `SUMIFS` compara contra la celda que tiene el nombre de la agrupación, no contra el nombre escrito en la fórmula. La prueba `necesidades.excel` lo verifica recorriendo todas las `f`.
- **Estilos (pregunta P3).** El SheetJS de la casa (`xlsx` = `@e965/xlsx` 0.20.3, edición comunitaria) escribe fórmulas, autofiltro y nombres definidos, pero **no escribe fuentes ni rellenos**. Su `styles.xml` es fijo, con Calibri. Tampoco escribe `calcPr`. Propuesta sin dependencia nueva:
  1. las celdas a pintar llevan formatos numéricos «marcadores» (variantes de `#,##0` que SheetJS convierte en índices de estilo distintos);
  2. después de `XLSX.write(..., { type: "array" })`, se abre el zip con el `CFB` que exporta el mismo paquete;
  3. se reescribe `xl/styles.xml`: fuente por defecto Arial 10, negrita para cabeceras y totales y relleno amarillo `FFFF00` para los marcadores editables;
  4. se agrega `<calcPr fullCalcOnLoad="1"/>` a `xl/workbook.xml`, para que el programa recalcule al abrir.
  - Vive aislado en `src/lib/necesidades/excel-estilos.ts`, con una prueba que abre el libro resultante y comprueba la fuente, el relleno y `calcPr`.
  - **Si el parche falla, el libro se descarga igual, sin estilos**, con un aviso «El Excel salió sin colores». Nunca se bloquea la descarga.
- **Diferencias aceptadas:** el `ROUND` de Excel y el de JavaScript pueden diferir en ±1 u en los empates exactos .5 por coma flotante; la tolerancia `1E-9` de las fórmulas lo reduce. Lo dice una nota en la hoja Resumen.

### 4.8 Celular (375 px)

- La barra de parámetros se pliega en un `<details>` «Parámetros: objetivo 6.0 · reposición 3.0 · ene–jul 27», abierto la primera vez.
- KPIs en dos por fila; el gráfico de lo sugerido con desplazamiento horizontal dentro de `ContenedorDesplazable`.
- **La tabla pasa a tarjetas**, una por GMLam, con:
  - la ruta y el chip de decisión;
  - el total sugerido en grande y el nº de llegadas;
  - los meses con sugerida en una línea («feb 1,840 · may 1,200»);
  - el peor IMI de la ventana con su banda y la marca «Quiebre» si la hay.
- Los grupos son `<details>` con su subtotal en el `summary`. Tocar una tarjeta abre el panel a pantalla completa. En el panel, la tabla del flujo se desplaza en horizontal con la primera columna fija, y los campos de ajuste usan `inputMode="numeric"`.
- Objetivos táctiles de 44 px como mínimo (UX 4).

### 4.9 Textos y ayudas

- «IMI a 3 meses» en la cabecera de la tabla, en el panel y en el Excel, con una `Ayuda`: «Stock al final del mes dividido por el promedio de venta de los tres meses siguientes. No es el IMI del Flujo, que usa 12 meses».
- Ayuda del punto de reposición: «Si el IMI del mes queda por debajo de este valor (estrictamente menor), se sugiere una llegada en ese mes para volver al objetivo».
- Ayuda del primer mes: «Antes de este mes ya no llega una compra nueva. Si una línea cae por debajo de la reposición antes, queda marcada como quiebre sin solución».

### 4.10 Estados

- **Carga:** `loading.tsx` con `Esqueleto` de KPIs y tabla.
- **Sin proyección** (404 `sin_proyeccion`): `EmptyState` con el mensaje del Flujo y un enlace a Proyección para los roles que la ven.
- **Sin mes** (404 `sin_mes`): `EmptyState` «El último mes de Venta y stock no está publicado».
- **Error de red:** `Alert` con «Reintentar».
- **Avisos** de §3.1: en un `AvisoPie` plegable debajo de la tabla, con su cantidad. El de `descuadre_flujo` va arriba, en ámbar.
- **Pie de cuadre**, siempre visible debajo de la tabla, en gris: «Cuadra con el Flujo: stock N, llegadas N, venta N (meses de la ventana)». Si no cuadra, el aviso ámbar dice qué no cuadra y por cuánto.

## 5. Reglas de negocio

### 5.1 Notación y función pura

El cálculo vive en `src/lib/necesidades/calculo.ts`, sin E/S ni fechas del sistema. Lo usan el servidor, el panel (para recalcular con ajustes) y el Excel (para los valores en caché de las fórmulas).

```ts
calcularNecesidad(
  e: { stock_ini: number; llegadas: number[]; reposicion_ic: number[]; venta: number[]; venta_extra: [number, number, number]; ajuste?: number[] },
  p: { objetivo: number; reposicion: number; iDesde: number; iHasta: number; iPrimer: number },
): {
  base: number[]; venta3: number[]; imi_base: Imi[]; sugerida: number[]; stock_fin: number[]; imi: Imi[];
  quiebre: number[]; total_sugerido: number; n_llegadas: number; meses_quiebre: number; sin_venta: boolean;
}
```

- `j = 0 … n−1` son las columnas (`meses`, de k′+1 en adelante). `Imi` es el tipo de cobertura: `number | "inf" | null`.
- `iPrimerEf = max(iPrimer, iDesde)` es el primer mes en que se puede sugerir.
- `EPS = 1e-9`, la misma tolerancia de coma flotante de `bandaDe`. No es una tolerancia de redondeo.
- Cada regla nombra la prueba vitest que la fija; `C-n` son pruebas de `tests/necesidades.calculo.test.ts`.

### 5.2 Reglas

**R1 · Venta a 3 meses.** `venta3(j) = (v[j+1] + v[j+2] + v[j+3]) / 3`, donde `v` es `venta` seguida de `venta_extra`. Siempre se divide por 3, aunque algún mes valga 0. *Prueba C-1.*

**R2 · Venta después de la última columna.** `venta_extra` sale de `extenderDemanda(venta_completa, true)` de `src/lib/flujo/imi.ts`, igual que el Flujo:

- con 12 o más meses de horizonte, cada mes extra repite el mismo mes calendario del año anterior. Si el horizonte termina en diciembre, son ene, feb y mar, como pide el spec;
- con menos de 12, cicla lo que hay y la respuesta lleva el aviso `horizonte_corto`.

Cuando la última columna (`hasta + 3`) cae dentro del horizonte del Flujo, los extra salen de la venta real del Flujo y no de la extensión. *Prueba C-2 (dos casos: H en diciembre con 13 meses, y horizonte corto de 9 meses).*

**R3 · Base.** `base(j) = stock_ini(j) + llegadas(j) + reposicion_ic(j) + ajuste(j) − venta(j)`, con `stock_ini(0) = stock inicial de la GMLam` y `stock_ini(j+1) = stock_fin(j)`. La base puede ser negativa: lo que llega en el mes sirve para vender ese mes (spec §5). *Prueba C-3, fixture F-B.*

**R4 · Disparo con «menor que».** Se sugiere en `j` si y solo si:

- `iPrimerEf ≤ j ≤ iHasta`, y
- `venta3(j) > 0`, y
- `base(j) / venta3(j) < reposicion − EPS`.

Un IMI base de exactamente la reposición no dispara; uno apenas menor sí. `0.6 ÷ 0.2` (que en coma flotante da 2.9999999999999996) no dispara con reposición 3. *Prueba C-4, fixtures F-A y F-H.*

**R5 · Cuánto se sugiere.** Si dispara, `sugerida(j) = max(0, ⌊objetivo × venta3(j) − base(j) + 0.5 + EPS⌋)`: un entero redondeado hacia arriba en el .5 exacto, igual que el `ROUND` de Excel para positivos. Si no dispara, 0. Cuando dispara, el término siempre es positivo, porque la reposición no supera el objetivo; el `max` queda como defensa. *Prueba C-5, fixture F-G (empate .5).*

**R6 · Stock final y piso en 0.** `stock_fin(j) = max(0, base(j) + sugerida(j))`. A diferencia del Flujo, no se arrastra stock negativo (§2.1, fila 10). *Prueba C-6.*

**R7 · IMI a 3 meses.**

- `imi(j) = stock_fin(j) / venta3(j)` si `venta3(j) > 0`.
- Si `venta3(j) = 0`: `"inf"` cuando `stock_fin(j) > 0` (se muestra «sin venta») y `null` cuando es 0 (se muestra «—»).
- `imi_base` sigue la misma regla con `base(j)`; si la base es ≤ 0 y no hay venta, es `null`.
- Los valores no se redondean en el cálculo; solo al mostrarlos, con `etiquetaImi` (un decimal) o con dos decimales en la nota de cálculo.

*Prueba C-7.*

**R8 · Invariante de reposición.** Si `sugerida(j) > 0`, entonces `stock_fin(j) = round(objetivo × venta3(j))` (con el redondeo de R5) y `imi(j) ≥ objetivo − 0.5 / venta3(j)`. Es la forma comprobable de «vuelve al objetivo». *Prueba de propiedad I-1 (1,000 casos aleatorios con semilla fija).*

**R9 · Ventana y primer mes efectivo.** Nunca hay sugerida fuera de `[iPrimerEf, iHasta]`. Fuera de la ventana el flujo se sigue calculando (stock, IMI y bandas), pero sin reponer. Los meses después de `hasta` se muestran en gris en el panel. *Prueba I-2.*

**R10 · Enteros y no negativos.** `sugerida(j)` es entero y ≥ 0; `stock_fin(j) ≥ 0`. `total_sugerido = Σ sugerida`; `n_llegadas = #{ j : sugerida(j) > 0 }`. *Prueba I-3.*

**R11 · Sin venta.**

- Una GMLam con `venta3 = 0` en un mes no sugiere en ese mes.
- Si `venta3 = 0` en todos los meses de la ventana, `sin_venta = true`, `total_sugerido = 0`, y su IMI muestra «sin venta» si tiene stock (banda Exceso, ▲ azul) o «—» si no.

*Prueba C-8, fixture F-D.*

**R12 · Quiebre sin solución.** El mes `j` está en quiebre sin solución si `j < iPrimer`, `venta3(j) > 0` y `imi_base(j) < reposicion − EPS`.

- Son los meses en que hay que reponer y ya no llega nada (spec §5). Se cuenta en `meses_quiebre`, y la GMLam está «en quiebre sin solución» si `meses_quiebre > 0`.
- Un mes bajo la reposición pero posterior a `hasta` no es «sin solución»: es fuera de la ventana. Tampoco lo es un mes posterior al primer mes pero anterior a «desde»; ese se resuelve corriendo «desde».

*Prueba C-9, fixture F-C.*

**R13 · Ajuste manual.** Entero, positivo o negativo, por mes. Entra en la base (R3), así que la sugerida lo descuenta. Vive solo en `sessionStorage` (clave `necesidades:ajustes:<perfil_id>`, por GMLam y por mes calendario) y nunca viaja al servidor: ni el `GET` ni el `PUT` lo aceptan (`z.strictObject`, y la consulta lo ignora). *Pruebas C-10 (fixture F-I) y `necesidades.esquemas` (el `PUT` con `ajuste` da 400).*

**R14 · GMLam = suma de filas del Flujo.**

- La GMLam `(gml, agrupación)` suma todas las filas del Flujo con ese `gml_id` y esa `agrupacion_marca_id`, para cualquier `equivalencia_id` (nodos GMLE).
- Se suman por mes `stock_k.total`, `ingresos` (firmes), `posibles_por_mes`, `reposicion` y `demanda`.
- Las filas `sin_curva` entran con su stock y sus llegadas, y aportan 0 de venta; generan el aviso `sin_curva`.
- El piso en 0 de R6 se aplica a la GMLam ya sumada, no a cada fila.

*Prueba `necesidades.insumos` N-1, con un `FlujoCalculado` sintético de un GMLE con dos equivalencias, una fila por tienda y una fila sin curva.*

**R15 · Llegadas según el interruptor.** `llegadas(j) = ingresos firmes(j) + (sin_oc ? posibles(j) : 0)`. Los firmes son los de estados `confirmada` y `recibida`, por entrega, con lo vencido en la primera columna, exactamente como `calcularFlujo`. Los posibles son los `borrador` de `ESTADOS_COMPRA_POSIBLES`. *Prueba N-2, con F-J, que tiene una entrega vencida y un borrador.*

**R16 · Estado de decisión.** Para el año de decisión (el de «desde»), sobre los registros de cadena de las filas de la proyección que forman la GMLam:

- **Decidida** si hay registros y todos tienen `decidido` no nulo;
- **Pendiente** si hay registros y alguno no está decidido;
- **Sin proyección** si no hay ninguno (la GML no está en la proyección, o la GMLam sale solo de stock o compras).

`origen` es el común o `mixto`. `por` y `fecha` son los del registro decidido más reciente. `venta_anio` es la suma de la venta vigente del año de decisión de la GMLam, base y tiendas. *Prueba N-3.*

**R17 · «Solo decididas».** La venta se recalcula con las mismas funciones puras del Flujo (`filasFlujo`, `demandaDeFila`), pero con las filas de la proyección cuyo año está decidido:

- un registro (fila × año) aporta su venta a los meses de ese año solo si `decidido` no es nulo;
- los meses de años anteriores al año de decisión (por ejemplo, diciembre del año en curso) usan siempre la venta vigente, porque ese año ya no se decide;
- las filas por tienda siguen la decisión de su registro de cadena;
- stock y llegadas no cambian.

Con «Decidido, o si no hay, propuesto», la venta es la del Flujo sin tocar. *Prueba N-4. Pregunta P2 por la alternativa de filtrar el universo.*

**R18 · Cuadre con el Flujo (regla de oro).** Para los mismos `sin_oc` y la base «Decidido, o si no hay, propuesto», deben coincidir con tolerancia `1e-6`, sumando todas las filas del Flujo, incluidas las `sin_curva`, y todas las GMLam, incluidas las omitidas por vacías:

- Σ `stock_ini` de las GMLam = Σ `stock_k.total`;
- por mes, Σ llegadas firmes = Σ `ingresos`;
- por mes, Σ posibles = Σ `posibles_por_mes`;
- por mes, Σ venta = Σ `demanda`;
- por mes, Σ reposición intercompany = Σ `reposicion`.

El servidor arma el objeto `cuadre` con las dos columnas. Si algo no cuadra, sale el aviso `descuadre_flujo` y se registra en el log del servidor. Con «Solo decididas», el cuadre de venta no aplica y se informa como «no aplica». *Prueba de propiedad I-4 (N-5): con varios `FlujoCalculado` sintéticos, siempre cuadra.*

**R19 · GMLam vacía.** Una GMLam con stock 0, llegadas 0 en todos los meses y venta 0 en todos (incluidos los extra) se omite de `filas` y se cuenta en el aviso `gmlam_vacias`. Una GMLam con solo llegadas o solo stock no está vacía. *Prueba N-6.*

**R20 · Subtotales.** Los subtotales suman stock, llegadas, venta, sugerida y nº de llegadas. El IMI del subtotal es `Σ stock_fin(j) / Σ venta3(j)` de sus GMLam (`"inf"` o `null` con las mismas reglas de R7), igual que `agregar` de cobertura. Nunca es un promedio de los IMI. *Prueba `necesidades.vista` V-1.*

**R21 · Bandas.** `bandaDe(imi, { banda_quiebre: reposicion, banda_min: 4, banda_max: max(8, objetivo) })`, sobre el valor real (decisión 480). Si la reposición es ≥ 4, la banda «Bajo» queda vacía. `"inf"` es Exceso y `null` no tiene banda. *Prueba V-2 (bordes exactos 3.0, 4.0, 8.0 y el techo con objetivo 10).*

**R22 · Filtros, búsqueda, KPIs y gráfico son vista.**

- Se calculan en el cliente con funciones puras de `vista.ts` (`filtrarFilas`, `kpisDe`, `sugeridoPorGrupo`, `agruparFilas`).
- Los KPIs respetan la barra de filtros y la búsqueda, pero no «Solo las que piden».
- Cambiar un filtro no pide nada al servidor.
- `kpisDe` sobre el universo sin filtros da exactamente el `kpis` del servidor.

*Pruebas V-3 a V-5.*

**R23 · Grupo.** `grupo = grupoPantallaDe(codigo_genero)`, y `null` se muestra como «Otros». El gráfico apila Hombre, Mujer, Infantil y Otros, este último solo si tiene algo. *Prueba V-6.*

**R24 · Predeterminados.**

- Los offsets se convierten a meses absolutos con el mes actual de Lima: `desde = mes + desde_offset`, `hasta = mes + hasta_offset`, `primer = mes + lead_meses`.
- Después se ajustan al horizonte `[k′+1, H]` del Flujo, con el aviso `ventana_ajustada`. Si la ventana queda vacía, se usa la ventana predeterminada ajustada y sale `ventana_vacia`.
- Con los valores semilla, en diciembre dan ene–jul del año siguiente y primer mes febrero.

*Prueba `necesidades.parametros` P-1 (diciembre, enero y un k′ atrasado dos meses).*

**R25 · Guardado versionado.**

- `PUT` con la versión vigente inserta `vigente + 1`. Con una versión vieja da 409 `parametros_cambiaron`. Con valores iguales a la vigente da `sin_cambios` y no inserta.
- La tabla rechaza `update` (salvo `perfil_id` a nulo), `delete` y `truncate`.
- Solo `admin`, `planner` y `gerente_compras` pueden guardar.

*Pruebas `necesidades.api` A-4 a A-7 y `scripts/humo-00NN.sql`.*

**R26 · Solo lectura sobre lo demás.** Los `GET` de `/api/necesidades*` no escriben en ninguna tabla, y el `PUT` solo inserta en `necesidades_parametros`. Ninguna ruta del módulo llama a funciones que escriban compras, proyecciones, stock ni `flujo_parametros`. *Prueba `necesidades.estatico` E-1 (busca en `src/lib/necesidades/` y `src/app/api/necesidades/` cualquier `.insert(`, `.update(`, `.upsert(`, `.delete(` o `.rpc(` que no sea `guardar_parametros_necesidades`).*

**R27 · Visibilidad por rol.**

- Para el comprador, el detalle de llegadas de GM que no son suyas viaja solo como total en `llegadas_ocultas` (decisión 297); `lamina_id` viaja siempre `null` y no se consulta la Mesa.
- Las cifras (stock, llegadas, venta, sugerida) son las mismas para todos los roles.

*Pruebas A-2 y A-3.*

**R28 · Excel fiel y seguro.**

- Las fórmulas de la hoja Flujo, evaluadas con los valores del libro, dan lo mismo que `calcularNecesidad`, con ±1 u en empates (la prueba evalúa las fórmulas con un evaluador mínimo propio de los operadores usados).
- Ninguna `f` contiene texto que venga de datos.
- Todo texto de datos pasa por `celdaSegura`.

*Prueba `necesidades.excel` X-1 a X-4.*

**R29 · Determinismo y tiempo.** Para las mismas entradas, `calcularNecesidad` da exactamente lo mismo (no lee la hora ni nada aleatorio). Con 2,000 GMLam × 24 meses corre en menos de 200 ms en la máquina de CI. *Pruebas I-5 e I-6.*

### 5.3 Fixtures sintéticos

Viven en `tests/fixtures/necesidades.ts`, con números redondos inventados que no son datos de Lukers. Salvo que se diga otra cosa, la reposición es 3, el objetivo 6, la ventana cubre todas las columnas, `iPrimer = 0` y no hay llegadas.

| Fixture | Entrada | Resultado esperado | Mecánica que fija |
|---|---|---|---|
| F-A | stock 1,000; venta 400 en j0 y 300 desde j1; 9 columnas | j0: base 600, venta3 300, IMI base 2.0 → sugerida 1,200, stock final 1,800 (6.0). j1 5.0; j2 4.0; j3 base 900 = **3.0 exacto, no dispara**; j4 2.0 → 1,200. Se repite en j8. Total 3,600 en 3 llegadas | disparo «menor que», ciclo de reposición |
| F-H | stock 1,175; venta 300 constante | j0: base 875, IMI base 2.92 → sugerida 925, stock final 1,800 | justo debajo del punto sí dispara |
| F-B | stock 100; venta 500 en j0 y 200 después; 6 columnas | j0: base −400, IMI base −2.0 → sugerida 1,600, stock final 1,200 (6.0). j4: 400 → 800 | base negativa: la sugerida cubre la venta del mes |
| F-C | stock 300; venta 100 constante; `iPrimer = 2` | j0 IMI base 2.0 y j1 1.0: **quiebre sin solución**, sugerida 0; j2 base 0 → 600. `meses_quiebre = 2` | quiebre sin solución y primera sugerida en el primer mes |
| F-D | stock 50; venta 0 en todo, extras incluidos | IMI «sin venta» (`"inf"`), banda Exceso, sugerida 0, `sin_venta = true`; con stock 0, IMI `null` («—») | sin venta |
| F-E | F-A con reposición 6 y objetivo 6 | j0 1,200 y después 300 en cada mes (j1 a j8), stock final 1,800 siempre. Total 3,600 en 9 llegadas: mismo total que F-A, llegadas más chicas y frecuentes | reposición igual al objetivo (la regla de la hoja v3; depende de P0) |
| F-G | stock 0; venta 0 en j0 y 1 después; objetivo 6.5 | j0: base 0, venta3 1 → sugerida 7 (6.5 sube) | redondeo del .5 |
| F-I | F-A con ajuste +600 en j0 | j0: base 1,200, IMI base 4.0 → no dispara; la primera sugerida se corre a un mes posterior | el ajuste se descuenta |
| F-7 | 13 columnas de dic a dic; venta distinta por mes calendario | `venta_extra` = venta de ene, feb y mar de la serie; con 9 columnas cicla y avisa | extensión de la venta |
| F-J | `FlujoCalculado` sintético: un GMLE con 2 equivalencias, una fila por tienda, una entrega vencida, un borrador y una fila sin curva | la GMLam suma las dos equivalencias; la vencida cae en j0; el borrador suma solo con `sin_oc`; el cuadre de R18 da 0 de diferencia | regla de oro, GMLE, posibles, vencidas |
| F-K | objetivo 4 y reposición 5; ventana con «desde» posterior a «hasta»; primer mes fuera | 400 `parametros_invalidos` con `detalle.campo`; la barra no pide al servidor | validaciones |

Las cifras exactas de F-I las fija la prueba al escribirla, con R1 a R6: lo que importa es que el ajuste corre la primera sugerida y la achica.

### 5.4 Casos borde

| Caso | Qué pasa |
|---|---|
| GMLam sin stock ni venta, pero con llegadas | IMI «sin venta» (Exceso ▲) desde el mes de la llegada; sugerida 0. Si además no tiene llegadas, se omite (R19) |
| Agrupación nula | La GMLam se muestra como «Sin agrupación»; clave `gml\|-` y segmento `-` en la ruta del panel. En el Excel, «Sin agrupación» |
| GML con stock o compras pero sin proyección | El Flujo la arma como `fila_sin_proyeccion`: venta 0, decisión «Sin proyección», IMI «sin venta» y sugerida 0 (el caso 8.7 del spec en `datos/specs/`) |
| No hay proyección viva | El Flujo lee la foto de referencia: se muestra igual, con el aviso `proyeccion_no_viva`. Si tampoco hay foto, 404 `sin_proyeccion` y `EmptyState` |
| Ventana fuera del horizonte del Flujo (más allá de H o antes de k′+1) | Se ajusta con `ventana_ajustada`; si queda vacía, predeterminados y `ventana_vacia` (§3.1) |
| `hasta + 3` más allá de H | Los meses que faltan se rellenan con `extenderDemanda` (R2) y se listan en `extra` |
| Mes actual de diciembre | k′ = noviembre, H = diciembre del año siguiente (13 meses). Ventana semilla ene–jul, primer mes feb, decisión del año siguiente |
| Mes actual de enero, con el stock de diciembre todavía sin cerrar | k′ queda en noviembre: la primera columna es diciembre, aunque ya pasó. La ventana semilla es feb–ago y el primer mes marzo; la decisión es del año en curso |
| Año siguiente sin proyección todavía | `planHorizonte` corta en diciembre del año en curso (`horizonte_corto`): menos columnas, la venta extra cicla (R2) y sale el aviso |
| Llegadas con mes ya pasado | Cuentan en la primera columna (vencidas), como en el Flujo |
| Recepción registrada con mes posterior a k′ | Cuenta en el mes de la recepción, como en el Flujo |
| Compras en borrador | Suman solo con «Incluir compras sin OC». En el panel se ven con su etapa |
| Lote sin reparto vigente o compra sin fila en el Flujo | No entra en ninguna GMLam; aviso `sin_fila` con las unidades, igual que el Flujo |
| Filas por tienda en la proyección | Su venta suma en la GMLam (es la demanda del Flujo). La decisión se lee del registro de cadena |
| GMLE con varias equivalencias | Una GMLam; el panel lista los componentes, con un enlace al Flujo por cada uno |
| Venta con decimales | `venta3` y la base pueden tener decimales; la sugerida siempre es entera (R5) y el stock final se muestra redondeado a la unidad |
| Objetivo con decimal (por ejemplo 6.5) | Se admite un decimal; el nombre del archivo Excel lo lleva con punto |
| Comprador que filtra «Mis líneas» | Ve solo sus combinaciones; los KPIs se recalculan sobre ellas |
| La viva cambia mientras se mira la pantalla | La siguiente consulta trae la nueva huella; los ajustes de la sesión se conservan |

## 6. Criterios de aceptación / hito de prueba

### 6.1 Antes de pedir el hito (QA, seguridad y pruebas)

- [ ] `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- [ ] Pruebas nuevas en verde: `tests/necesidades.calculo.test.ts` (C-1 a C-10 e I-1 a I-6), `necesidades.insumos` (N-1 a N-6), `necesidades.esquemas`, `necesidades.parametros` (P-1), `necesidades.vista` (V-1 a V-6), `necesidades.excel` (X-1 a X-4), `necesidades.api` (A-1 a A-7) y `necesidades.estatico` (E-1). Las pruebas actuales de `servicio-llegadas` siguen en verde tras extraer el ayudante.
- [ ] `tests/api.guards.analizador.ts` reconoce las tres rutas nuevas: `requireUser` en los `GET` y `requirePlanner` en el `PUT`.
- [ ] Migración aplicada a `vector-two` (nunca a `lukers-compras`), con `scripts/humo-00NN.sql` en verde:
  - la semilla v1 existe;
  - `update`, `delete` y `truncate` fallan;
  - `anon` y `authenticated` no leen la tabla;
  - la función de guardado devuelve `guardada`, `sin_cambios` y `parametros_cambiaron`.
- [ ] Guardar predeterminados **no** cambia `flujo_huella_base()`: se lee antes y después del `PUT` y es igual.
- [ ] Medido en producción con la base real:
  - respuesta de `/api/necesidades` ≤ 1.0 MB con 13 meses;
  - ≤ 0.4 s con la caché caliente;
  - en frío, ≤ el frío del Flujo más 1.5 s.
- [ ] Revisión de `seguridad` (sonnet) sin hallazgos altos: guards, zod estricto, actor de la sesión, fórmulas sin texto de datos, `celdaSegura`, nada sensible en el `sessionStorage`.
- [ ] Informe del agente `pruebas` (haiku) en VERDE o ÁMBAR justificado.

### 6.2 Hito con Javier: sección **BF** de `docs/pruebas/cowork-checklist.md`

El `documentador` escribe la sección con el formato de BA y BB (Contexto, Prerrequisitos, pasos numerados y «Validación de negocio (Javier)»). Pasos mínimos:

1. **Menú y permisos.** Con cada rol, Compras muestra «Necesidades de compra» después de «Flujo mensual». Como comprador:
   - no aparece «Guardar como predeterminados»;
   - el historial se ve;
   - en el panel no está «Abrir lámina en Mesa»;
   - las llegadas de otras GM salen como «N u de otras líneas».
2. **Predeterminados.** La pantalla abre con objetivo 6.0, reposición 3.0, ene–jul del año siguiente, primer mes feb, base «Decidido, o si no hay, propuesto» y «Incluir compras sin OC» encendido.
3. **Validación (A5).** Con objetivo menor que la reposición (o igual, si en P0 se mantiene la regla estricta) se ve el error en el campo y en el resumen, el foco va al campo y la tabla no cambia.
4. **Cuadre con el Flujo** (caso 8.1 del spec en `datos/specs/`). Para la GMLam de ese caso, el stock inicial, las llegadas por mes y la venta por mes del panel son los del spec y los del detalle de esa fila en `/compras/flujo`, con el mismo interruptor. El pie de cuadre no muestra el aviso ámbar.
5. **Sugeridas de una GMLam** (casos 8.2 y 8.3 del spec). Con sus parámetros, las sugeridas por mes, el total, el nº de llegadas y los IMI de cierre son los del spec.
6. **Total general** (caso 8.4 del spec, que necesita resuelta la P0). El KPI «Total sugerido» queda dentro de la tolerancia del spec. Si se sale, las diferencias de §2.1 (llegadas por entrega, recepciones, conjuntos, venta de los GMLE, stock con piso en 0, intercompany) son las primeras sospechosas, no defectos automáticos: se revisan con el `backend` una por una antes de dar el paso por bueno o malo.
7. **Quiebre sin solución** (caso 8.6 del spec). Con primer mes en marzo, la GMLam del caso sale con «Quiebre» en ene y feb y su primera sugerida en marzo. El KPI de quiebre la cuenta.
8. **Sin venta** (caso 8.7 del spec). La GMLam del caso sale con «Sin proyección», IMI «sin venta» en azul con ▲ y sin sugerida.
9. **Tabla.** Agrupada Grupo → Mundo con subtotales arriba; orden por total sugerido de mayor a menor. Además:
   - «Solo las que piden» encendido y apagado;
   - la búsqueda por línea;
   - los filtros de Grupo y Decisión;
   - los KPIs cambian con los filtros y no con «Solo las que piden».
10. **Colores.** Las cuatro bandas con su glifo y su nombre en el título de la celda, y la leyenda con los rangos efectivos. Probar con reposición 4 (sin banda «Bajo») y con objetivo 10 (el techo verde sube).
11. **Panel.**
    - Se abre con clic y con Enter, y cierra con Escape y con «atrás».
    - Desglose de compras con enlace a la compra, gráfico con la banda y los ▲, y nota de cálculo con dos decimales.
    - «Abrir en Flujo» lleva a la fila correcta.
    - Un ajuste manual cambia la sugerida al instante y marca la fila «con ajustes»; al recargar la pestaña sigue, al abrir otra sesión no está, y «Quitar ajustes» lo borra.
12. **Guardar predeterminados** (admin, planner o gerente). Guardar con una nota: aparece en el historial con su versión, su autor y su fecha. Guardar de nuevo sin cambios: «Ya eran los predeterminados». Con dos pestañas, guardar en una y después en la otra: «Otra persona guardó predeterminados mientras tanto». Después de guardar, el Flujo **no** se recalcula en frío (abre rápido).
13. **Excel.**
    - El archivo se llama `necesidades-imi-6.0-3.0-<fecha>.xlsx` y abre en Excel sin reparaciones.
    - Las cuatro hojas, en Arial, con los totales arriba con `SUBTOTAL` y el autofiltro.
    - Cambiar las celdas amarillas de objetivo y reposición recalcula las sugeridas y los totales; un ajuste en la hoja Flujo cambia esa GMLam.
    - Las cifras sin tocar son las de la pantalla, con ±1 u en algún empate.
14. **Celular (375 px).** Parámetros plegables, KPIs de a dos, tarjetas por GMLam y panel a pantalla completa con la tabla desplazable. Nada se corta.
15. **Validación de negocio (Javier).** ¿Las sugeridas son las que habría pedido con su planilla? ¿El IMI a 3 meses se entiende sin confundirse con el del Flujo? ¿Las respuestas a las preguntas de §12 siguen valiendo?

## 7. Fuera de alcance

- **Toda la fase 2 del spec (§10):**
  - crear una compra borrador desde una sugerida;
  - guardar escenarios con nombre y compararlos;
  - lead time por agrupación de marca o por origen;
  - alertas de quiebre sin solución en GMLam decididas.
- Crear, editar o cancelar compras, cambiar la proyección o el stock desde esta pantalla (spec §9).
- Bajar la necesidad a tienda o talla (spec §9).
- Guardar los ajustes manuales entre sesiones o compartirlos (spec §9): viven en `sessionStorage`.
- Lead time distinto por proveedor u origen (spec §9): hay un solo «primer mes» global.
- Cambiar el IMI del Flujo, su VPM a 12 meses, sus señales o su arrastre de stock negativo. Necesidades no toca el motor del Flujo, salvo extraer el ayudante de llegadas sin cambiar su comportamiento.
- Unificar las bandas de color de toda la app: es de la UX 11 (505 a 508). Esta ficha solo fija las de esta pantalla y se alinea con lo que la UX 11 decida.
- Un panel lateral genérico con más variantes que la `lateral` del `Modal`, o una librería de gráficos.
- Exportar a CSV o PDF.
- Una ruta de servidor para el Excel: se arma en el navegador, como los demás libros de la app.

## 8. Inventario de archivos

**Nuevos**

| Archivo | Contenido |
|---|---|
| `supabase/migrations/00NN_necesidades_parametros.sql` | §2.3 (marcador `08L1`; previsiblemente 0061) |
| `scripts/humo-00NN.sql` | humo de la migración |
| `src/lib/necesidades/tipos-api.ts` | `NecesidadesApi`, `FilaNecesidadApi`, `NecesidadDetalleApi`, `KpisNecesidades`, `CuadreFlujo`, avisos y códigos de error |
| `src/lib/necesidades/esquemas.ts` | `necesidadesQuerySchema`, `guardarParametrosNecesidadesSchema` y refines compartidos con la barra |
| `src/lib/necesidades/parametros.ts` | semilla, offsets a meses absolutos y ajuste al horizonte (R24) |
| `src/lib/necesidades/calculo.ts` | `calcularNecesidad` y ayudantes (R1 a R13) |
| `src/lib/necesidades/insumos.ts` | suma de filas del Flujo por GMLam, venta extra, «Solo decididas» y cuadre (R14 a R19) |
| `src/lib/necesidades/servicio.ts` | orquesta `obtenerFlujo`, la decisión, el catálogo y el cálculo |
| `src/lib/necesidades/consultas.ts` | lectura y guardado de `necesidades_parametros` (RPC) |
| `src/lib/necesidades/vista.ts` | filtros, KPIs, agrupación, subtotales, bandas, geometría de los gráficos y notas de cálculo |
| `src/lib/necesidades/excel.ts` | armado del libro (hojas, fórmulas, nombres definidos) |
| `src/lib/necesidades/excel-estilos.ts` | parche de `styles.xml` y `calcPr` con el `CFB` de SheetJS |
| `src/lib/necesidades/use-necesidades.ts` | hooks de lectura con debounce, ajustes en `sessionStorage` y guardado |
| `src/app/api/necesidades/route.ts` | §3.1 |
| `src/app/api/necesidades/[gmlId]/[agrupacionId]/route.ts` | §3.2 |
| `src/app/api/necesidades/parametros/route.ts` | §3.3 y §3.4 |
| `src/app/(app)/compras/necesidades/page.tsx` y `loading.tsx` | página y esqueleto |
| `src/app/(app)/compras/necesidades/necesidades-panel.tsx` | pantalla |
| `…/barra-parametros.tsx`, `kpis.tsx`, `grafico-sugerido.tsx`, `tabla-necesidades.tsx`, `tarjetas-necesidades.tsx`, `panel-flujo.tsx`, `grafico-flujo.tsx`, `dialogo-predeterminados.tsx` | componentes de §4 |
| `tests/fixtures/necesidades.ts` y `tests/necesidades.*.test.ts` | §5 y §6.1 |

**Modificados**

| Archivo | Cambio |
|---|---|
| `src/components/ui/modal.tsx` | variante `lateral`, aditiva |
| `src/lib/nav.ts` | ítem «Necesidades de compra» y ruta en `hrefConFiltros` |
| `src/components/compras/filtros-compartidos.ts` | parámetros propios de Necesidades que nunca viajan a otras pantallas |
| `src/lib/proyeccion/servicio.ts` y `consultas.ts` | lectura liviana del estado de decisión, con caché por revisión |
| `src/lib/mesa/consultas.ts` | `laminaDeGml` |
| `src/lib/flujo/servicio-llegadas.ts` | se extrae el ayudante de llegadas por filas, sin cambiar su comportamiento |
| `src/lib/supabase/database.types.ts` | tipos de la tabla y la función nuevas |
| `tests/api.guards.analizador.ts` | rutas nuevas |
| `src/lib/version.ts` | `APP_VERSION` (§9) |
| `docs/DECISIONES.md`, `docs/PLAN.md` (§4 tablas de solo inserción y §5 registro de migraciones y versiones), `CHANGELOG`, `docs/pruebas/cowork-checklist.md` (BF) | lo hace el `documentador` |

## 9. Lotes y versión

- **Lote E1 (cálculo, API y tabla):**
  - migración y humo;
  - `src/lib/necesidades/` (tipos, esquemas, parámetros, cálculo, insumos, servicio, consultas y vista);
  - `GET /api/necesidades` y las dos rutas de parámetros;
  - la pantalla con barra, KPIs, gráfico de lo sugerido, tabla, filtros, URL, tarjetas de celular y «Guardar como predeterminados»;
  - las pruebas C, I, N, P, V, A (salvo las del detalle) y E.
- **Lote E2 (panel y Excel):**
  - la ruta del detalle y la extracción del ayudante de llegadas;
  - la variante `lateral` del `Modal`;
  - el panel con ajustes, gráfico y nota;
  - `laminaDeGml`;
  - el Excel con su parche de estilos;
  - las pruebas X y las del detalle.
- **Se publican juntos** como una sola versión menor, la siguiente libre al cerrar: previsiblemente **`0.38.0 · M8 l`**, o la `0.37.0 · M8 l` si la 08k cierra después. El hito BF se hace sobre esa versión.
- Si Javier quiere ver E1 antes (pregunta P6), E1 sale como la menor siguiente y E2 como la menor que le sigue, cada una con su parte del hito. Es la regla de la 491: las dos son funciones nuevas visibles.
- Commits con prefijo `M8:`. Al cerrar se le dice a Javier la versión vigente (`APP_VERSION`).

## 10. Riesgos

1. **Tamaño de la respuesta** con 24 meses y la tabla completa. Mitigación: filas compactas, series dispersas y sin `base` ni `stock_fin`. Si se pasa del tope, el IMI con dos decimales.
2. **Confundir el IMI a 3 meses con el del Flujo** (12 meses, con stock negativo arrastrado). Mitigación: rótulo «IMI a 3 meses» en todos lados, la ayuda y la nota de §4.9.
3. **Fragilidad del parche de estilos del Excel** si cambia la versión de SheetJS. Mitigación: aislado en un archivo, con prueba que abre el libro, y el libro se descarga sin colores si el parche falla.
4. **Excel que no recalcula o redondea distinto.** Mitigación: valores en caché en cada fórmula, `fullCalcOnLoad`, tolerancia `1E-9` y la nota de ±1 u.
5. **Tamaño y tiempo del Excel** (del orden de 10 a 20 mil filas en la hoja Flujo con todo filtrado). Mitigación: se arma con `aoa_to_sheet` en una pasada, con un indicador «Armando el Excel…»; si pasa de 15 s en la máquina de Javier, la hoja Flujo se limita a las GMLam que piden, con aviso.
6. **El caso 8.4 del spec puede no cuadrar dentro de la tolerancia**, por las diferencias de modelo de §2.1 frente a la hoja v3, y porque necesita resuelta la P0. Mitigación: el paso 6 del hito y el cuadre en el producto.
7. **Enero y el cambio de año**, con el horizonte corto, el k′ atrasado y el año de decisión. Mitigación: casos borde de §5.4 y la prueba P-1.
8. **Cachés de instancia única** (decisión R9 de REND 1): con más de una instancia, la caché de decisión de una puede quedar vieja un rato. Mitigación: la clave lleva la revisión de la viva, así que una instancia vieja solo puede servir algo viejo hasta que relea la huella.
9. **Coordinación con UX 11 y UX 12.** `nav.ts`, `globals.css` (los tokens `--mes-1..5` de UX 12 están sin commit) y los nombres de banda (505 y 506). Mitigación: E1 se construye sobre la rama con UX 12 ya publicada; las bandas siguen a la UX 11 si cambia.
10. **El cambio al `Modal`** podría tocar sus usos actuales. Mitigación: variante opcional; sin la prop, el `className` es idéntico (prueba de instantánea del atributo).
11. **DOM pesado** con «Solo las que piden» apagado. Mitigación: grupos plegados por encima de 300 filas. Si en el celular sigue lento, se pagina la lista de tarjetas.
12. **Registro de migraciones desactualizado:** PLAN §5 dice «siguiente libre: 0059», pero la 0059 y la 0060 ya están reservadas por SEG 1. Mitigación: el `documentador` lo corrige al registrar esta ficha, y el `datos` confirma el número contra el árbol al cerrar.
13. **El comprador ve quién decidió y cuándo.** Es información que ya ve en Proyección (501), pero conviene que Javier lo confirme en el hito (paso 15).

## 11. Decisiones propuestas (512 a 525)

Las registra el `documentador` en `docs/DECISIONES.md` cuando Javier apruebe la ficha, con la fecha de la aprobación.

| N.º | Decisión |
|---|---|
| 512 | Necesidades vive en Compras (`/compras/necesidades`), después de «Flujo mensual», visible para los cuatro roles. Guardan predeterminados admin, planner y gerente de compras (`requirePlanner`). Cambia la ruta `/planificacion/necesidades` del spec |
| 513 | Predeterminados en la tabla propia `necesidades_parametros`, versionada y de solo inserción, fuera de toda huella. No se usa `flujo_parametros`, porque su `max(updated_at)` entra sin filtro en `flujo_huella_base()` y no tiene historial |
| 514 | El cálculo se monta sobre el `FlujoCalculado` (mismas entradas por construcción), suma las filas del Flujo por GMLam (GMLE incluidos), corre en el servidor y se repite en el cliente solo para los ajustes. La regla de oro se verifica en cada respuesta (`cuadre`) |
| 515 | «Incluir borradores» es el mismo interruptor «Incluir compras sin OC» del Flujo (468), con el mismo parámetro `sin_oc` y los posibles de `ESTADOS_COMPRA_POSIBLES` |
| 516 | IMI a 3 meses, rotulado así, con la venta después del horizonte extendida con `extenderDemanda` |
| 517 | La política del cálculo (R1 a R13): disparo con «menor que» y `EPS`, sugerida entera redondeada hacia arriba en el .5, piso en 0, quiebre sin solución antes del primer mes y reposición igual al objetivo admitida (si Javier lo confirma en P0) |
| 518 | Bandas de esta pantalla: Bajo la reposición ▼▼ rojo, Bajo ▼ ámbar, Sano verde, Exceso ▲ azul, con el corte inferior en la reposición y el techo en máx(8, objetivo). Matiza la 358 solo aquí y se alinea con la UX 11 |
| 519 | Estado de decisión por GMLam, desde los registros de cadena del año de «desde» en la misma proyección del Flujo: Decidida (todos), Pendiente o Sin proyección |
| 520 | «Solo decididas» filtra registros (fila × año) para la venta; no filtra el universo de GMLam |
| 521 | El kit gana una variante `lateral` del `Modal` para el panel del flujo. Matiza lo dicho en 07k sobre no inventar un panel lateral |
| 522 | Gráficos en SVG propio con geometría pura, sin librería |
| 523 | Excel con el SheetJS de la casa: fórmulas con valores en caché, nombres definidos y `SUBTOTAL` arriba, y estilos (Arial, amarillo) con un parche de `styles.xml` y `calcPr` vía `CFB`, sin dependencia nueva. Nunca texto de datos dentro de una fórmula |
| 524 | Los ajustes manuales viven en `sessionStorage` por perfil y nunca llegan al servidor |
| 525 | Versión menor siguiente al cerrar (previsiblemente `0.38.0 · M8 l`), hito BF, migración con marcador `08L1` (previsiblemente 0061), dos lotes publicados juntos y commits `M8:` |

## 12. Preguntas abiertas para Javier

Cada una tiene un valor por defecto: si Javier no responde, se construye con él.

- **P0 · Reposición igual al objetivo (bloquea el caso 8.4 del spec).** El spec pide que el objetivo sea **mayor** que la reposición, y el caso 8.5 da error con los dos iguales. Pero el caso 8.4, el total general contra la hoja v3, se calcula con reposición igual al objetivo. Las dos cosas no pueden valer a la vez.
  - **Por defecto:** se admite la igualdad y solo da error si el objetivo es menor que la reposición. El caso 8.5 pasa a «objetivo 4 con reposición 5».
  - **Alternativa:** mantener «mayor que» y validar el caso 8.4 en el Excel, cambiando las celdas amarillas.
- **P1 · Bandas de color.**
  - **Por defecto:** las de §4.5.1, con el rojo atado al punto de reposición (con reposición 3 es igual al spec) y el techo verde en máx(8, objetivo).
  - **Alternativas:** cortes fijos 3/4/8 como dice el spec, o las bandas de Inicio (2/4/8).
- **P2 · «Solo decididas».**
  - **Por defecto:** la venta usa solo los registros decididos, y las GMLam con todo pendiente quedan «sin venta» y sin sugerida.
  - **Alternativa:** dejar la venta vigente y solo ocultar las GMLam que no estén decididas, como un filtro.
- **P3 · Estilos del Excel.**
  - **Por defecto:** el parche sobre SheetJS (Arial, amarillo, negrita), sin dependencia nueva.
  - **Alternativas:** el libro sin estilos, o agregar ExcelJS (otra dependencia de unos 1 MB en el navegador).
- **P4 · Predeterminados que corren con el mes.**
  - **Por defecto:** se guardan relativos al mes actual, así que en enero la ventana pasa a feb–ago.
  - **Alternativa:** meses fijos («ene–jul del año siguiente»), que en enero saltarían al año siguiente.
- **P5 · GMLE.**
  - **Por defecto:** sus equivalencias se suman en una sola GMLam, como pide el spec al hablar de GML × agrupación.
  - **Alternativa:** una fila por equivalencia, como el Flujo.
- **P6 · Publicación.**
  - **Por defecto:** E1 y E2 juntos, en una sola versión.
  - **Alternativa:** E1 primero, para empezar a usar la tabla antes de tener el panel y el Excel.
