# 08l · Necesidades de compra por IMI

> **Estado: construida, pendiente de hito.** Lotes E1 y E2 construidos el 2026-12-16 en la rama `necesidades-e1`, para publicarse juntos como **`0.37.0 · Necesidades`**. Decisiones 512 a 525, migración `0061` (marcador `08L1`, validada en local y aplicada en Vector2 el 2026-12-16). QA y seguridad con sus hallazgos corregidos. **Falta el hito BF con Javier**, que incluye abrir el Excel en un Excel real (hasta ahora solo se abrió en LibreOffice y con el evaluador de las pruebas) y confirmar los valores por defecto de §12. Lo que la construcción cambió respecto de esta especificación está en §13, y lo que hay que avisar al equipo, en §12.2.
>
> **Ajustada por la ficha `08l2-necesidades-por-temporada.md`** (`0.38.1 · Temporada`, decisiones 550 a 559): las líneas de verano e invierno se agotan al fin de su temporada y, fuera de ella, se reponen a un IMI propio sobre su venta baja. Las líneas de todo el año siguen exactamente como dice esta ficha.
>
> Especificación del `arquitecto` (opus) del 2026-12-16, revisada el mismo día por el `arquitecto-revisor` (opus). Veredicto: «construible con ajustes», ya incorporados en esta versión. La revisión confirmó que la mecánica reproduce exacto el caso 8.4 del spec contra producción. Javier respondió la única pregunta bloqueante (P0, §12): **el objetivo puede ser igual al punto de reposición**. Las demás preguntas de §12 se construyeron con su valor por defecto, pendientes de su veto.
>
> - **Pedido de Javier (2026-12-16):** «por otro lado dentro de compras construyamos este spec». El spec es `datos/specs/SPEC-necesidades-compra-imi.md`. Esa carpeta está ignorada por git y debe seguir así, porque el spec trae cifras reales de Lukers.
>   - **Esta ficha no repite ninguna cifra real ni nombra las líneas de sus casos de prueba.** Cuando hace falta, cita «el caso 8.x del spec en `datos/specs/`».
>   - Los conteos de producción de la revisión se describen solo en forma cualitativa.
> - **Alcance:** la fase 1 del spec (§1 a §8). La fase 2 (§10) queda fuera (§7).
> - **Numeración fija (dada por el coordinador):** ficha `08l`, **decisiones 512 a 525**, **hito BF** del checklist y commits `M8:`. No son de esta ficha:
>   - la 505 a 508 (UX 11);
>   - la 509 y la BC (SEG 1, `0.36.0`);
>   - la 510 y la BD (UX 12, `0.35.6`);
>   - la 511 y la BE (08k, contacto del proveedor, `0.35.7 · Contactos`).
> - **Una migración** (§2.3), con marcador `08L1`. Su número es el siguiente libre por orden de cierre (decisión 48). La 0059 y la 0060 son de SEG 1 y la 08k no lleva migración: **es la `0061`**, confirmada al construir.
> - **Versión:** la siguiente menor libre al cerrar, por la regla de la 491. La 08k salió como parche (`0.35.7 · Contactos`) y SEG 1 conserva la `0.36.0`, así que esta es la **`0.37.0 · Necesidades`**. No se llama «M8 l», como proponía esta ficha, porque `tests/ux10.textos.test.ts` prohíbe «M8» en `src/` y la versión vive en `src/lib/version.ts` (§13). Dos lotes que se publican juntos (§9).
> - **Esta pantalla no escribe compras, proyecciones ni stock.** Lo único que escribe son los parámetros predeterminados, con su historial (§2.3).

## 1. Objetivo

Javier compra con una política de mínimos y máximos medida en IMI (meses de inventario): cuando el IMI proyectado de una línea cae por debajo del **punto de reposición**, hay que pedir lo necesario para volver al **IMI objetivo**. Hoy esa cuenta se hace a mano en una planilla, GMLam por GMLam (GML × agrupación de marca), cruzando el stock, las compras en camino y la venta proyectada.

Este módulo la automatiza sobre los mismos datos del Flujo mensual. Para cada GMLam y cada mes de una ventana elegida, dice cuánto conviene que llegue, en qué mes y con qué IMI queda. Lo muestra en tres formatos:

- una tabla agrupable con KPIs;
- un panel con el flujo de cada GMLam;
- un Excel con fórmulas.

Así, el planner, el gerente de compras y los compradores ven de un vistazo qué falta comprar en el año siguiente y dónde ya no llega a tiempo.

**Convive con las sugerencias de Huecos y del Flujo.** Esas sugerencias apuntan a no bajar del IMI mínimo del Flujo: `imi_min` de 4, a 12 meses (`src/lib/flujo/imi.ts`). Esta pantalla aplica otra política, reposición y objetivo a 3 meses. Las cifras no tienen por qué coincidir, y lo dicen la intro y el panel (§4.9). No se toca Huecos (pregunta Q5).

## 2. Modelo de datos

### 2.1 De dónde sale cada dato: entradas del Flujo y cálculo en el navegador

**Regla de oro del spec:** «las entradas cuadran con `/api/flujo`». Se cumple por construcción: Necesidades no relee stock, compras ni proyección por su cuenta.

- El servidor parte del mismo `FlujoCalculado` que arma `obtenerFlujo` (`src/lib/flujo/servicio.ts`), con la misma caché por huella y **en el modo por defecto** (`incluyeSinOc = true`). No hace falta el modo `sin_oc=0`: `ingresos` (solo con OC) y `posibles_por_mes` vienen separados en los dos modos (`modelo.ts`, 08j «Al construir» 9).
- Suma por GMLam las series de las filas del Flujo y devuelve **solo entradas**, para todo el horizonte, una vez: stock inicial, venta, venta extra, llegadas con OC, posibles, reposición intercompany y decisión.
- **El navegador corre `calcularNecesidad`** (§5). Objetivo, reposición, desde, hasta, primer mes e «Incluir compras sin OC» se recalculan ahí, sin pedir nada. Solo la base de venta («Solo decididas») pide datos nuevos al servidor.
- El spec decía que el cálculo corre en el servidor, para no cargar el navegador. Esta ficha lo cambia (decisión 514) por tres razones:
  - la respuesta queda mucho más chica;
  - mover un parámetro es instantáneo;
  - los KPIs del cliente y los del universo salen de la misma función.

Al contrastar cada definición del §4 del spec con el código aparecen diferencias. En todas manda lo que hace el Flujo, porque es lo que pide la regla de oro:

| # | El spec dice | El código (Flujo) hace | Qué hace Necesidades |
|---|---|---|---|
| 1 | Ruta `/planificacion/necesidades`; «Abrir en Flujo» a `/planificacion/flujo` | El Flujo vive en `/compras/flujo`, menú Compras, para los cuatro roles | **`/compras/necesidades`**, en Compras, después de «Flujo mensual» (§4.1) |
| 2 | Predeterminados en `flujo_parametros`, clave `'necesidades'` | Sin historial; `flujo_huella_base()` lee `max(updated_at)` de todas sus filas sin filtrar por clave | **Tabla propia `necesidades_parametros`**, versionada y de solo inserción (§2.3) |
| 3 | Stock: `venta_stock_vigente` del último mes cerrado | `stock_k.total`: CD más tiendas activas de k′, con el negativo truncado por fila | Igual que el Flujo, sumado por GMLam |
| 4 | Llegadas en el mes de `compra_lineas.llegada_periodo` | Cada **entrega** (`compra_linea_entregas.periodo`) en su mes, con el pendiente en FIFO (`pendientesPorEntrega`). `llegada_periodo` es solo la primera entrega | Por entrega, como el Flujo |
| 5 | Si el mes ya pasó, cuenta en el primer mes | Igual. Además, una recepción con mes posterior a k′ cuenta en su mes | Igual que el Flujo |
| 6 | Agrupación: `coalesce(linea.agrupacion_marca_id, la de la marca)` | `linea.agrupacion_marca_id ?? agrupacionDeMarca(unidadDeMarca(marca))`, con la cabeza del conjunto; los lotes van por su reparto guardado; lo que no encuentra fila va a `sin_fila` | Igual que el Flujo; `sin_fila` sale como aviso |
| 7 | «Incluir borradores», Sí por defecto | Posibles = `borrador` en cualquier etapa previa a la OC (`ESTADOS_COMPRA_POSIBLES`); interruptor «Incluir compras sin OC», `sin_oc` (decisiones 468 y 469) | **El mismo interruptor**, con el mismo rótulo y el mismo parámetro; siempre encendido al abrir (§4.2) |
| 8 | Venta: viva con `nivel_proyectado = 'GML'` más filas por tienda | La demanda de cada fila suma todas las filas de su clave, base y tiendas; los GMLE dan una fila por equivalencia | Demanda del Flujo sumada por GMLam, GMLE incluidos (Q10). Con `'GML'` solo se perderían los GMLE |
| 9 | Después del último mes, la venta repite ene–mar | `extenderDemanda(demanda, true)`: el mismo mes calendario con 12 meses o más; cicla con menos | `extenderDemanda`; con horizonte corto sale un aviso (R2) |
| 10 | Stock final = `max(0, base + sugerida)` | El Flujo arrastra el stock negativo | Piso en 0, como el spec. Tras un mes en quiebre, el stock difiere del Flujo a propósito; la regla de oro cubre las entradas |
| 11 | IMI = stock final ÷ promedio de los 3 meses siguientes | IMI = stock ÷ VPM a 12 meses | IMI a 3 meses, rotulado así en todos lados (§4.9) |
| 12 | No menciona intercompany | La reposición directa (`meses[i].reposicion`, M13) entra en el stock | Entra en la base con el mismo signo que en `calcularFlujo` |
| 13 | Decisión: `proyeccion_fila_anios` del año siguiente, fila de cadena | El Flujo marca «Sin decidir» con `filaBloqueaCierre` (sello `sin_decidir` de `cerrada.filas`) | El mismo predicado (R16), más una lectura liviana para origen, autor y fecha (§2.2) |
| 14 | «Viaje» en el detalle de cada compra | `LlegadaApi` trae embarque y paquete | **Embarque / paquete** |
| 15 | Cálculo en el servidor, con debounce | — | Cálculo en el navegador sobre entradas del servidor (decisión 514) |

### 2.2 Lecturas, sin migración

1. **Estado de decisión.**
   - **Pendiente** sale de `cerrada.filas[].sin_decidir`, que ya calcula `armarFilasCerradas` (`src/lib/proyeccion/mensual.ts`). Es `filaBloqueaCierre` (`src/lib/proyeccion/reglas.ts`) sobre cada registro de cadena (`tienda_id` nulo) y año, el mismo sello «Sin decidir» del Flujo. No hace falta lectura nueva.
   - **Origen, autor y fecha** salen de una lectura liviana nueva en `src/lib/proyeccion/servicio.ts`, con su conjunto de columnas en `consultas.ts`. Lee los registros de cadena de la misma proyección que usó el Flujo (el id sale de `FlujoCalculado.cerrada`, nunca de una segunda búsqueda de «la viva»). Columnas: `fila_id, anio, decidido, origen, decidido_at, decidido_por_nombre`. Se cachea por id, revisión y `updated_at`, como `filasLigerasCacheadas`.
     - No se ensancha la lectura del Flujo: haría más pesada la respuesta de `/api/flujo`.
     - **Solo se hace para admin, planner y gerente**: al comprador no le viajan autor ni fecha (§4.1).
   - Si la `cerrada` es la foto de referencia y no trae `sin_decidir`, todo cuenta como resuelto: una foto se cierra sin filas que bloqueen.
2. **«Solo decididas».**
   - Se arma un mapa `(clave de fila, año) → resuelto`, donde resuelto significa `sin_decidir = false`, con los registros de cadena de `cerrada.filas`.
   - Se filtran las filas de `cerrada.filas` (cadena y tienda) por ese mapa. **Las filas de tienda siguen a su cadena**: se miran con la clave de su fila base.
   - Con esas filas filtradas se recalcula la demanda con las funciones puras del Flujo (`filasFlujo` y `demandaDeFila` de `src/lib/flujo/filas.ts`).
   - Vale igual para todos los años del horizonte (R17). Stock y llegadas no cambian.
3. **Láminas.** Un mapa `gml_id → lamina_id` desde los `lamina_gml` activos (único activo por GML, `lamina_gml_gml_activo_uniq`), en una sola lectura: `laminasDeGmls` en `src/lib/mesa/consultas.ts`. Solo para los roles que ven la Mesa.
4. **Detalle de llegadas** (panel y hoja Llegadas del Excel): se reutiliza **`GET /api/flujo/llegadas`**, que ya aplica la regla del comprador (decisión 297).
   - Para una GMLam se pide con `grupo=linea:<gml_id>&agrupacion_marca_id=<id>`, que trae todas las filas del nodo, equivalencias incluidas. El `backend` lo verifica; si no las trae, se pide una vez por componente con `gml_id`, `agrupacion_marca_id` y `equivalencia_id`.
   - Para el Excel se pide una sola vez, con los mismos filtros compartidos de la barra.
   - No hay ruta de detalle propia ni se toca `servicio-llegadas.ts`.
5. **Grupo.** Sale del código de género de la GML con `grupoPantallaDe` (`src/lib/mesa/laminas.ts`): Hombre, Mujer, Infantil, y cualquier otro código cae en «Otros». El código sale del árbol que ya carga el Flujo; si no estuviera, se lee de `generos` por el `genero_id` de la GML. El `backend` lo verifica.

### 2.3 Tabla nueva `necesidades_parametros`

**Por qué no `flujo_parametros`:**

1. **Invalidaría cachés de media aplicación.** `flujo_huella_base()` (0025 §10, reescrita en 0055 sin cambiar esa línea) incluye `max(fp.updated_at)` de todas las filas de `flujo_parametros`, sin filtrar por clave. Cada guardado de Necesidades cambiaría la huella y tiraría las cachés de Flujo, Huecos, el contexto de Compras, Inicio › Cobertura y Precios objetivo: hasta 8 s de recálculo en frío para todos.
2. **Mezclaría significados.** Allí, `imi_min` e `imi_max` son el rango del IMI a 12 meses del Flujo.
3. **No tiene historial**, y el spec lo pide.

**Patrón:** el de `parametros_teoricos` (0052). Tabla versionada de solo inserción; la vigente es la de mayor `version`. **No entra en ninguna huella ni en la época de maestros de REND 1.**

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `uuid` | no | `default gen_random_uuid()`, PK |
| `version` | `integer` | no | **único**, `check (version >= 1)` |
| `objetivo` | `numeric(3,1)` | no | `check (objetivo between 4 and 12)` |
| `reposicion` | `numeric(3,1)` | no | `check (reposicion between 1 and 6)` |
| `desde_offset` | `smallint` | no | meses desde el mes actual de Lima al primer mes de la ventana, `check (desde_offset between 0 and 23)` |
| `hasta_offset` | `smallint` | no | ídem para el último mes, `check (hasta_offset between 0 and 23)` |
| `lead_meses` | `smallint` | no | meses desde el mes actual al primer mes en que se puede sugerir, `check (lead_meses between 0 and 23)` |
| `base_venta` | `text` | no | `check (base_venta in ('decidido_o_propuesto','solo_decididas'))` |
| `nota` | `text` | sí | `check (char_length(nota) <= 200)` |
| `perfil_id` | `uuid` | sí | FK a `perfiles(id)` `on delete set null`, con índice |
| `usuario_nombre` | `text` | no | copia del nombre al guardar, `check (char_length(usuario_nombre) between 1 and 120)` (§13) |
| `created_at` | `timestamptz` | no | `default now()` |

- **Checks de conjunto:** `objetivo >= reposicion` (P0, igualdad permitida por Javier), `desde_offset <= hasta_offset` y `lead_meses <= hasta_offset`. Un `lead_meses` menor que `desde_offset` es válido: el primer mes efectivo es el mayor de los dos (R9).
- **No guarda «Incluir compras sin OC».** La pantalla siempre abre con el interruptor encendido, como el Flujo:
  - `incluyeSinOc` (`src/lib/flujo/esquemas.ts`) toma la ausencia como encendido;
  - la decisión 469 escribe solo `sin_oc=0` cuando está apagado.

  Un predeterminado «apagado» rompería esa convención.
- **Sin `activo` ni `updated_at`.** Es la misma excepción documentada de `parametros_teoricos`. Se suma a la lista de tablas de solo inserción de PLAN §4 y del humo de 0035.
- **Por qué offsets y no meses fijos:**
  - con 1, 7 y 2, en diciembre dan ene–jul del año siguiente con primer mes febrero, que es lo que pide el spec;
  - en enero dan feb–ago, así que nunca queda guardada una ventana vencida;
  - en la URL viajan meses absolutos;
  - la alternativa de meses fijos es la Q8.
- **Inmutabilidad, igual que en 0052:**
  - un trigger por fila `before update or delete` rechaza `update` y `delete` para todos, `service_role` incluido, salvo el `update` que solo pone `perfil_id` en nulo (lo emite la FK al borrar un usuario);
  - un trigger por sentencia `before truncate` rechaza el truncado (uno por fila no lo cubre). Entre los dos, la tabla rechaza `update`, `delete` y `truncate`;
  - los dos con **`create or replace trigger`**, nunca `drop trigger if exists` (regla del 2026-10-05 en `docs/DECISIONES.md`).
- **Semilla:** la versión 1 con 6, 3, 1, 7, 2, `'decidido_o_propuesto'` y `usuario_nombre = 'Sistema'`, insertada con `where not exists`.
- **Función** `guardar_parametros_necesidades(p_base_version integer, p_parametros jsonb, p_actor jsonb) returns jsonb`, igual que `guardar_parametros_teoricos`:
  - toma `pg_advisory_xact_lock` con una clave propia;
  - con una versión base vieja, devuelve `parametros_cambiaron` con la versión vigente;
  - con los mismos valores que la vigente, devuelve `sin_cambios` sin insertar;
  - si no, inserta `vigente + 1` y devuelve `guardada`.
- **Seguridad:** RLS activo sin políticas. `revoke all` a `public`, `anon` y `authenticated`; `grant select, insert` a `service_role`. Las funciones (la de guardar y las de los triggers) son `security invoker`, con `search_path = ''` y `execute` solo para `service_role`, como en 0052.
- **Migración** `supabase/migrations/0061_necesidades_parametros.sql`, idempotente, con `scripts/humo-0061.sql` y el `insert` final en `migraciones_aplicadas`.
  - Es **inocua**: no toca tablas existentes, no cambia `flujo_huella_base()` y no hace backfill.
  - Se aplica con el MCP de Supabase solo a `vector-two`.

### 2.4 Diagrama

```
   compras · entregas · recepciones     proyección viva (07k)      stock k′
                      \                         |                    /
                       +------- obtenerFlujo (caché por huella, modo por defecto) --+
                                                |
                                 FlujoCalculado (filas gml|eq|agr, sin_decidir)
                                                |
          +-------------------------------------+-------------------------------+
          |                                     |                               |
  entradas por GMLam                  decisión por año                 catálogo, grupo, láminas
  (stock, venta, venta extra,         (sin_decidir; origen/autor/       (árbol, grupoPantallaDe,
   con OC, posibles, intercompany)     fecha solo para Planificación)    lamina_gml)
          |                                     |
          +----------------- GET /api/necesidades?base= --------------------+
                                                |
                     navegador: calcularNecesidad (pura, src/lib/necesidades/calculo.ts)
                     con objetivo, reposición, ventana, primer mes, sin_oc y ajustes
                                                |
                  tabla · KPIs · gráfico · panel (+ GET /api/flujo/llegadas) · Excel

   necesidades_parametros (versionada)  <--  PUT /api/necesidades/parametros   (fuera de toda huella)
```

## 3. Contratos de API

Reglas de la casa para las tres rutas:

- cada handler empieza con su guard;
- los datos se leen solo con `supabaseAdmin()` desde el servicio;
- la entrada se valida con zod v4 (`leerConsulta`, `leerCuerpo`);
- la respuesta va en `{ data }` con `ok` de `src/lib/api/respuestas.ts`, y los errores como `{ error, codigo }`;
- `dynamic = "force-dynamic"` y `Cache-Control: no-store`, como `/api/flujo`.

**Guards y lista del comprador.** Las tres rutas van en `tests/api.guards.analizador.ts`. Los dos `GET` van además en `LECTURAS_ABIERTAS_A_COMPRADOR`, con el motivo «08l: Necesidades de compra la ven los cuatro roles, como el Flujo (decisión 99); el comprador recibe la decisión sin autor ni fecha».

**Archivos.** Tipos en `src/lib/necesidades/tipos-api.ts` y esquemas en `src/lib/necesidades/esquemas.ts`. Los errores que vienen del Flujo (`sin_proyeccion`, `sin_mes`) se propagan con el código, el estado y el mensaje de `MENSAJE_ERROR_FLUJO`.

### 3.1 `GET /api/necesidades`, las entradas (guard `requireUser`)

**Consulta** (`necesidadesQuerySchema`): solo `base`, con `z.enum(["decidido_o_propuesto", "solo_decididas"]).optional()`. Si falta, se usa el predeterminado vigente. Los parámetros de cálculo, el interruptor `sin_oc` y los filtros no viajan al servidor: los resuelve el navegador.

**Respuesta** `NecesidadesApi`:

```ts
{
  base: "decidido_o_propuesto" | "solo_decididas",
  predeterminados: { version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, created_at,
                     usuario_nombre?: string },          // el autor no viaja al comprador
  mes_actual: Mes,                  // mes de Lima, para convertir offsets
  k_prima: Mes,                     // último mes cerrado (stock inicial)
  meses: Mes[],                     // k′+1 … H: el horizonte completo del Flujo
  extra: Mes[],                     // los 3 meses posteriores a H (venta extendida)
  horizonte_corto: boolean,
  proyeccion: { id, nombre, es_viva: boolean, revision: number },
  catalogo: { generos, mundos, lineas, agrupaciones, equivalencias, ... },  // formato indexado del Flujo
  mis_combinaciones: string[],      // para «Mis líneas»
  laminas?: Record<string, string>, // gml_id → lamina_id; solo admin, planner y gerente
  filas: FilaEntradaApi[],
  avisos: AvisoNecesidades[],
}
```

`FilaEntradaApi`, compacta:

```ts
{
  clave: string,                    // `${gml_id}|${agrupacion_marca_id}`
  gml_id: string, agrupacion_marca_id: string,
  g: number, m: number, l: number, a: number,   // índices en el catálogo
  eqs?: number[],                   // equivalencias (componentes) si es GMLE
  grupo: "hombre" | "mujer" | "infantil" | "otros",
  decision: Record<number, {        // por año del horizonte
    estado: "decidida" | "pendiente" | "sin_proyeccion",
    origen?: "manual" | "propuesta" | "escalada" | "mixto", por?: string, fecha?: string,   // no viajan al comprador
    venta_anio: number,             // venta vigente del año (base y tiendas)
  }>,
  stock_ini: number,
  venta: number[],                  // largo = meses.length, según `base`
  venta_extra: [number, number, number],
  con_oc: Dispersa,                 // [índice, unidades][] solo con valor ≠ 0
  posibles: Dispersa,
  reposicion_ic: Dispersa,
  sin_decidir?: number[],           // solo con base «Solo decididas»: índices de meses con venta excluida por pendiente
}
```

- **Avisos** (`{ codigo, mensaje, n? }`):
  - `sin_fila`: llegadas sin fila en el Flujo, con las unidades;
  - `fuera_de_horizonte`;
  - `horizonte_corto`: la venta extra cicla;
  - `sin_curva`: GMLam con filas sin curva, con venta 0;
  - `gmlam_vacias`: omitidas por estar todo en 0, con la cantidad;
  - `proyeccion_no_viva`;
  - `descuadre_flujo`: solo si el cuadre de R18 falla. El cuadre se calcula siempre y se registra en el log del servidor, pero no se muestra cuando cuadra (por construcción, cuadra).
- **Tamaño:** ≤ 0.8 MB con 24 meses y la base de producción. Las series de llegadas van dispersas y la respuesta no trae nada calculado.
- **Tiempos:** con la caché del Flujo caliente, ≤ 0.4 s; en frío, ≤ el frío del Flujo más 1 s. Con «Solo decididas», más el recálculo de la demanda.
- **Errores:**
  - 400 `parametros_invalidos` (`base` desconocida);
  - 404 `sin_proyeccion` y 404 `sin_mes`, que vienen del Flujo;
  - 401 y 403 de los guards.

### 3.2 Parámetros de cálculo (navegador, sin ruta)

`parametrosCalculoSchema`, en `esquemas.ts`, lo usan la barra y la lectura de la URL:

| Parámetro | Esquema | Si falta o es inválido en la URL |
|---|---|---|
| `objetivo` | `z.coerce.number().min(4).max(12).optional()`, con un decimal como máximo | predeterminado, con aviso si era inválido |
| `reposicion` | `z.coerce.number().min(1).max(6).optional()`, con un decimal como máximo | ídem |
| `desde`, `hasta`, `primer_mes` | `aaaa-mm` (`/^\d{4}-(0[1-9]\|1[0-2])$/`), opcionales | predeterminados convertidos con `mes_actual` |
| `sin_oc` | `incluyeSinOc` (solo `"0"` apaga) | encendido |

- **Refines, con los textos que muestra la barra:**
  - `objetivo < reposicion`: «El objetivo no puede ser menor que el punto de reposición». **La igualdad vale** (P0).
  - `desde > hasta`: «El primer mes no puede ser posterior al último».
  - `primer_mes > hasta`: «El primer mes en que se puede sugerir tiene que estar dentro del horizonte».
- **Ventana fuera del horizonte** `[k′+1, H]`: se ajusta y sale el aviso «Ajustamos la ventana a los meses del Flujo». Si queda vacía, se usan los predeterminados ajustados, con aviso. Así, una URL guardada de hace meses sigue abriendo algo útil.

### 3.3 `GET /api/necesidades/parametros` (guard `requireUser`)

Devuelve `{ vigente, historial }`, donde el historial son las últimas 20 versiones, de la más nueva a la más vieja, con los valores, `nota` y `created_at`.

- `usuario_nombre` viaja solo a admin, planner y gerente, con la lista de campos permitidos de la 310 (Q2).
- El comprador ve qué cambió y cuándo, pero no quién.

### 3.4 `PUT /api/necesidades/parametros` (guard `requirePlanner`)

`requirePlanner` deja pasar a admin, planner y gerente de compras, el mismo conjunto de `puedeEditarMaestros`.

**Cuerpo** (`guardarParametrosNecesidadesSchema`, `z.strictObject`):

```ts
{
  base_version: z.number().int().min(1),
  objetivo: z.number().min(4).max(12),        // + un decimal
  reposicion: z.number().min(1).max(6),       // + un decimal
  desde_offset: z.number().int().min(0).max(23),
  hasta_offset: z.number().int().min(0).max(23),
  lead_meses: z.number().int().min(0).max(23),
  base_venta: z.enum(["decidido_o_propuesto", "solo_decididas"]),
  nota: z.string().trim().max(200).optional(),
}
```

- **Refines:** `objetivo >= reposicion`, `desde_offset <= hasta_offset` y `lead_meses <= hasta_offset`.
- **Respuesta 200:** `{ data: { vigente, accion: "guardada" | "sin_cambios" } }`.
- **Errores:**
  - 400 `parametros_invalidos`;
  - 409 `parametros_cambiaron`, con `detalle.version`;
  - 413 y 415 de `leerCuerpo`;
  - 401 y 403.
- **El actor** sale de la sesión, nunca del cuerpo. Un cuerpo con `ajuste` o con `incluir_sin_oc` da 400 (`strictObject`).

## 4. Pantallas

### 4.1 Ubicación, rol por rol

- **Menú:** bloque **Compras** (`src/lib/nav.ts`), ítem nuevo «Necesidades de compra» en `/compras/necesidades`, después de «Flujo mensual», con ancho amplio, para los cuatro roles (`TODOS`).
- **Por qué el comprador la ve:**
  - la decisión 99 le deja ver venta y stock en el Flujo, y Necesidades no muestra cifras que el Flujo no muestre ya;
  - el estado de decisión le llega **sin autor ni fecha**. La 113 dice que la 99 no se extiende a la proyección, y por eso aquí se usa la lista de campos permitidos de la 310 (Q2).
- **Filtros que viajan.** El interruptor «Incluir compras sin OC» y los cuatro filtros compartidos viajan por el menú entre Huecos, Flujo y Necesidades.
  - Para eso hay que tocar `src/components/compras/filtros-compartidos.ts`:
    - `PantallaCompras` suma `"necesidades"`;
    - `RUTA_DE_PANTALLA` suma `/compras/necesidades`;
    - nace una función `aNecesidades(f)`, como `aFlujo`.
  - Los parámetros propios no viajan a otras pantallas (`objetivo`, `reposicion`, `desde`, `hasta`, `primer_mes`, `base`, `grupo`, `decision`, `q`, `solo_piden`, `min_llegada`, `agrupar`, `nl`): se suman a `PARAMETROS_QUE_NUNCA_VIAJAN`, o se excluyen en `aNecesidades` y en las demás.

| Acción | admin | planner | gerente_compras | comprador |
|---|---|---|---|---|
| Ver la pantalla, cambiar parámetros, filtrar, ordenar, agrupar y descargar el Excel | sí | sí | sí | sí |
| Abrir el panel de una GMLam y hacer ajustes manuales (solo en su sesión) | sí | sí | sí | sí |
| Ver el estado de decisión | con origen, autor y fecha | ídem | ídem | solo el estado (Q2) |
| Ver el detalle compra por compra | todas | todas | todas | solo las de sus GM; las demás como total «de otras líneas» (297) |
| «Abrir lámina en Mesa» | sí | sí | sí | no |
| «Guardar como predeterminados» | sí | sí | sí | no; ve el historial sin autores |

El comprador entra con «Mis líneas» encendido, como en el Flujo (`alcanceInicial`).

### 4.2 Barra de parámetros

Arriba va `IntroPantalla` con dos frases:

- «Qué hay que comprar para mantener cada línea entre el punto de reposición y el IMI objetivo».
- «Huecos y el Flujo sugieren con otra regla (no bajar de IMI 4 a 12 meses): las cifras no tienen por qué coincidir».

Todo se lee y se escribe en la URL con `useParametrosUrl`: `replace` mientras se escribe y `push` al soltar.

| Control | Componente | Valores | URL |
|---|---|---|---|
| IMI objetivo | botones 6, 7 y 8 más un campo «Otro» (`Field`, paso 0.1, de 4 a 12) | predeterminado 6 | `objetivo` |
| Punto de reposición | botones 3 y 4 más un campo «Otro» (paso 0.1, de 1 a 6) | predeterminado 3 | `reposicion` |
| Horizonte | dos `select` de mes, «Desde» y «Hasta», con los meses k′+1 … H | ene–jul del año siguiente | `desde`, `hasta` |
| Primer mes en que se puede sugerir | `select` de mes | mes actual + 2 | `primer_mes` |
| Base de venta | radio: «Decidido, o si no hay, propuesto» y «Solo decididas» | la primera | `base` (solo si no es la predeterminada) |
| Incluir compras sin OC | `InterruptorSinOc` (`src/components/compras/interruptor-sin-oc.tsx`) | encendido siempre al abrir | `sin_oc=0` solo apagado |

- **Recálculo en el navegador.** Los botones, los `select`, el interruptor y los ajustes recalculan al instante. Los campos numéricos esperan 300 ms (debounce). El cálculo corre sobre un `useDeferredValue` de los parámetros, para que escribir no se trabe. Solo «Base de venta» pide al servidor; mientras llega, la tabla queda atenuada con «Recalculando…» (`aria-live="polite"`) y una respuesta vieja se descarta.
- **Errores de validación (patrón A5 de UX 10).** Aplican cuando el objetivo es menor que la reposición, cuando «Desde» es posterior a «Hasta» o cuando el primer mes queda fuera del horizonte:
  - el campo queda con `aria-invalid` y su mensaje debajo;
  - sale `ResumenErrores` arriba y `useFocoAlFallar` lleva el foco al campo;
  - **no se recalcula**: la tabla queda con el último cálculo válido y el aviso «Mostrando el último cálculo válido (objetivo X, reposición Y)»;
  - los textos son los de §3.2.
- **Predeterminados.** A la derecha de la barra:
  - «Volver a los predeterminados»;
  - para admin, planner y gerente, **«Guardar como predeterminados»**. Abre un `Modal` con los valores, el texto «Así abrirá la pantalla para todos», una nota opcional y el historial (§3.3). El interruptor no se guarda: siempre abre encendido.
  - Con 409, el modal dice «Otra persona guardó predeterminados mientras tanto» y muestra los nuevos. Con `sin_cambios`, «Ya eran los predeterminados».
  - Debajo de la barra, en gris: «Predeterminados: versión N del {fecha}», más «de {usuario}» para quien ve autores.
- **Filtros de vista**, en un `<details>` «Filtros»:
  - género, mundo, línea y agrupación con **selección única**, como el Flujo: `leerFiltrosCompartidos` acepta un solo UUID por campo, y se usan sus ids y componentes;
  - Grupo (Hombre, Mujer, Infantil, Otros) y «Decisión {año}» (Decidida, Pendiente, Sin proyección), con `ChipsMultiples`, que son parámetros propios (`grupo`, `decision`);
  - «Mis líneas»;
  - **«Mínimo por llegada»** (Q4): campo numérico opcional, vacío por defecto. Con un valor, las sugeridas menores se muestran en gris y no cuentan para «Solo las que piden». **No cambia el cálculo**: es solo vista. URL `min_llegada`.

### 4.3 KPIs

Cinco tarjetas (`Card`). Respetan los filtros y la búsqueda, pero no «Solo las que piden» ni «Mínimo por llegada»:

| KPI | Definición |
|---|---|
| Total sugerido | Σ `total_sugerido`, en unidades |
| Llegadas sugeridas | Σ `n_llegadas` |
| GMLam que piden | cuántas tienen `total_sugerido > 0` |
| En quiebre sin solución | cuántas tienen `meses_quiebre > 0` (R12), con «N meses en total» debajo |
| Sugerido en pendientes | Σ sugerido de las GMLam con decisión Pendiente o Sin proyección (año de «desde») ÷ total, en % con un decimal; «—» si el total es 0 |

- Si hay GMLam ocultas por «Solo las que piden» que están en quiebre, la tarjeta lo dice: «incluye N que no piden».
- Las cuentas salen de `kpisDe` en `src/lib/necesidades/vista.ts`, la única fórmula.

### 4.4 Gráfico de lo sugerido por mes

Barras apiladas por mes de la ventana (de «desde» a «hasta»), una capa por grupo: Hombre, Mujer, Infantil y Otros si tiene algo.

- **SVG propio**, como `grafico-tiendas.tsx` de la Mesa: la app no tiene librería de gráficos y no se agrega una. La geometría (escalas, alturas, marcas) sale de funciones puras de `vista.ts`, probadas con vitest.
- **Accesible:**
  - `role="img"` con un `aria-label` que resume;
  - leyenda en texto con el total de cada grupo;
  - cada grupo con color y trama, para que el color no sea lo único;
  - un `<details>` «Ver como tabla».
- Con total 0: «Con estos parámetros no hay nada que sugerir».

### 4.5 Tabla principal

**Componente.** `TablaAgrupada` del kit no sirve: es de un solo nivel, sin subtotales ni orden.

- Se parte de la grilla de Inicio (`src/components/inicio/grilla-cobertura.tsx` y `vista-cobertura.ts`), que ya tiene subtotales arriba, grupos plegables y cabecera fija.
- Se arma un componente propio de la pantalla, `tabla-necesidades.tsx`, sin tocar el de Inicio.
- Es la pieza más grande de E1 (§9).

**Agrupación.**

- Por defecto, **Grupo → Mundo**, con subtotales arriba y el total general arriba de todo.
- «Agrupar por» ofrece Grupo, Género, Mundo, Línea, Agrupación o ninguna, en dos niveles como máximo (URL `agrupar`).

| Columna | Contenido |
|---|---|
| GMLam | género · mundo · línea · agrupación. Es un **botón** que abre el panel; lleva un indicador «GMLE» si tiene componentes |
| Decisión {año de «desde»} | `Badge` con texto: verde «Decidida», naranja «Pendiente», gris «Sin proyección». Origen, autor y fecha van en texto `sr-only` en la celda y en el panel; nada de `title` |
| Stock hoy | stock al cierre de k′ |
| Stock al inicio de la ventana | `stock_ini(iDesde)`, igual al stock de hoy si la ventana empieza en k′+1. Con él, la fila se lee sin los meses previos (M10) |
| Llegadas registradas | Σ entre «desde» y «hasta» (con OC, más sin OC si el interruptor está encendido) |
| Venta | Σ entre «desde» y «hasta» |
| Un mes por columna (desde … hasta) | **celda doble.** Arriba, el IMI a 3 meses de cierre con su banda (§4.5.1). En los meses que reponen dice **«2.9 → 6.0»** (IMI base → cierre). Abajo, la sugerida en negrita, si es mayor que 0. Un mes en quiebre sin solución lleva el `Badge` «Quiebre». Todo con su texto `sr-only` («IMI base 2.9, llegan 1,200 u, cierra en 6.0») |
| Total sugerido | ordenable; **orden por defecto, de mayor a menor** |
| Nº de llegadas | meses con sugerida mayor que 0 |

- **Subtotales:**
  - suman stock, llegadas, venta, sugerida y nº de llegadas;
  - el IMI del subtotal es Σ stock final ÷ Σ venta a 3 meses (R20), nunca un promedio;
  - llevan «N en quiebre» en lugar del `Badge`.
- **Abrir el panel:** el botón de la celda GMLam abre con teclado. Un clic con el mouse en cualquier parte de la fila también lo abre, como atajo. La fila no es un botón entero.
- **Buscador** (`CampoBusqueda`): busca en línea, mundo, agrupación y género, sin tildes ni mayúsculas. URL `q`.
- **«Solo las que piden»** (`Switch`), encendido por defecto. URL `solo_piden=0` solo cuando está apagado. Si oculta todo: `EmptyState` con un botón para apagarlo.
- **Números:** coma de miles y punto decimal (`src/lib/formato.ts`). El IMI va con un decimal (`etiquetaImi`).
- **DOM:** por encima de 300 filas visibles, los grupos de segundo nivel arrancan plegados, como en Inicio.

#### 4.5.1 Bandas de color del IMI (Q6)

| Banda | Condición (valor real, decisión 480) | Color | Glifo | Nombre |
|---|---|---|---|---|
| Bajo la reposición | IMI < reposición | rojo | ▼▼ | «Bajo el punto de reposición» |
| Bajo | reposición ≤ IMI < 4 | ámbar | ▼ | «Bajo» |
| Sano | 4 ≤ IMI ≤ máx(8, objetivo) | verde | sin glifo | «Sano» |
| Exceso | IMI > máx(8, objetivo), o «sin venta» con stock | azul | ▲ | «Exceso» |
| Sin decidir | solo con «Solo decididas»: venta a 3 meses en 0 porque hay registros pendientes (R17) | sin color | sin glifo | texto «sin decidir» |

- **Coincide con el spec** cuando la reposición es 3: rojo bajo 3, ámbar 3–4, verde 4–8 y azul sobre 8.
- **Si la reposición es 4 o más**, la banda «Bajo» queda vacía.
- **Si el objetivo supera 8**, el techo verde sube al objetivo, para que no pinte de azul justo los meses repuestos al objetivo pedido.
- **Implementación:** `bandaDe` de `src/lib/cobertura/calculo.ts` con `{ banda_quiebre: reposicion, banda_min: 4, banda_max: max(8, objetivo) }`.
- **Nombres:** no se usa «Quiebre» para la banda roja, porque en Inicio es < 2 y aquí «quiebre sin solución» es otra cosa.
- **Relación con otras decisiones:** matiza la 358 solo en esta pantalla, porque el spec pide el verde, y se alinea con la UX 11 (505 y 506) si cambia.
- **El color nunca va solo:** lleva glifo, nombre en texto `sr-only` y una leyenda visible arriba de la tabla con los rangos efectivos.

### 4.6 Panel del flujo de una GMLam

**Contenedor.** Es un panel lateral derecho, de unos 60 % del ancho en escritorio y a pantalla completa en el celular.

- Esta ficha agrega al kit una **variante `lateral` del `Modal`**, aditiva: el `<dialog>` nativo, el foco atrapado, Escape y el título no cambian. Matiza lo dicho en 07k sobre no inventar un panel lateral.
- La URL lleva `nl=<clave>`, y el «atrás» del navegador lo cierra.

**Datos.** El panel no pide cálculo: usa las entradas que ya tiene y `calcularNecesidad`. Solo pide el detalle de llegadas a `GET /api/flujo/llegadas` (§2.2, punto 4).

**Encabezado:**

- la GMLam;
- la decisión (con origen, autor y fecha para quien los ve);
- «Venta {año}: N u ({decidida|propuesta})», que es `venta_anio` vigente. Con «Solo decididas» agrega «(la cuenta usa solo lo decidido)».

**Tabla del flujo.** Meses en columnas desde k′+1 hasta min(hasta + 3, H) más los extra. Los meses anteriores a «desde» van bajo una cabecera gris **«antes de la ventana»**, y los posteriores a «hasta», bajo «después».

| Fila | Contenido |
|---|---|
| Stock inicial | el de k′ en la primera columna; después, el stock final del mes anterior |
| Llegadas registradas | por mes, desglosadas en «con OC» y «sin OC» (esta última solo con el interruptor). Se expanden con cada compra: número (enlace con `hrefCompraLlegada`), marca, embarque / paquete, estado y etapa, y unidades pendientes. La diferencia entre la entrada y el detalle visible sale como «N u de otras líneas» (comprador) |
| Reposición intercompany | solo si algún mes es distinto de 0 |
| Llegada sugerida | resaltada, en negrita |
| Ajuste manual | campo numérico entero (puede ser negativo), en todas las columnas, en amarillo claro, con `inputMode="numeric"` |
| Venta proyectada | por mes; con «Solo decididas», los meses con registros pendientes llevan «sin decidir» |
| Stock final | `max(0, base + sugerida)` |
| IMI a 3 meses | con la banda de §4.5.1 y «base → cierre» en los meses que reponen |

- **Ajustes manuales.** Se guardan en `sessionStorage` (`necesidades:ajustes:<perfil_id>`, por GMLam y mes calendario) y nunca viajan al servidor.
  - Recalculan al instante. La fila de la tabla y los KPIs usan el resultado con ajustes, y la fila muestra «con ajustes».
  - «Quitar ajustes» los borra.
  - Cuando corre el mes, se descartan los ajustes de meses ≤ k′.
- **Gráfico** (SVG propio, geometría pura en `vista.ts`):
  - barras del stock final en el eje izquierdo;
  - la línea del IMI a 3 meses en el eje derecho;
  - una banda sombreada entre la reposición y el objetivo;
  - un ▲ en los meses con sugerida;
  - `role="img"` con `aria-label` y leyenda en texto; la tabla es la alternativa accesible.
- **Nota de cálculo:** una línea por mes con sugerida, con el IMI base a **dos decimales**. Por ejemplo: «Feb: IMI 2.94 < 3.0 → se sugieren 1,840 u para volver a 6.0». En quiebre: «Ene: IMI 1.40 < 3.0, antes del primer mes en que se puede sugerir (feb): quiebre sin solución».
- **Pie del panel:** una línea de ayuda, «Huecos y el Flujo sugieren con otra regla (IMI 4 a 12 meses); esta cuenta usa reposición y objetivo a 3 meses».
- **Botones:**
  - «Abrir en Flujo», a `/compras/flujo?gml=&agr=&eq=` con `enlaceFila`, uno por componente si es GMLE;
  - «Abrir lámina en Mesa», solo si `tituloAbreMesa(rol)` es verdadero (el rol ve la Mesa) y `laminas[gml_id]` existe, con `enlaceLaminaMesa(lamina_id, año de «desde»)`.

### 4.7 Excel

Botón **«Descargar Excel»** en la cabecera. Lo arma el navegador con la importación dinámica de `xlsx`, como `src/app/(app)/planificacion/proyeccion/descarga-libro.ts`.

- **Qué exporta:** las GMLam que pasan los filtros y la búsqueda, sin aplicar «Solo las que piden» ni «Mínimo por llegada», con los ajustes de la sesión.
- **Llegadas:** pide `GET /api/flujo/llegadas` una sola vez con los filtros compartidos (regla del comprador de la 297) y se queda con las de las GMLam exportadas.
- **Nombre del archivo:** `necesidades-imi-<objetivo>-<reposicion>-<AAAAMMDD>.xlsx`, con punto decimal (por ejemplo `necesidades-imi-6.0-3.0-20261216.xlsx`).

| Hoja | Contenido |
|---|---|
| Resumen | Celdas amarillas editables `Objetivo` y `Reposicion`, más los valores fijos `iDesde`, `iHasta`, `iPrimer`, base, interruptor, fecha y filtros, todos como **nombres definidos**. Debajo, una fila por GMLam con sus datos y una sugerida por mes como fórmula a la hoja Flujo. Totales **arriba** con `SUBTOTAL(9, …)` y autofiltro |
| Flujo | Un bloque por GMLam, en filas: Stock inicial, Con OC, Sin OC, Reposición IC (si hay), **Ajuste** (amarilla), Venta (con 3 columnas extra), Base, Venta prom. 3 m, Sugerida, Stock final, IMI y Quiebre. Una fila oculta lleva el índice `i` de cada columna |
| Llegadas | Una fila por compra y mes, como valores. Para el comprador, «Otras líneas» con el total por mes |
| Por agrupación | Sugerida por mes y total por agrupación, con `SUMIFS` a las celdas de Resumen, y totales arriba con `SUBTOTAL` |

**Fórmulas de la hoja Flujo.** El `AND` de Excel y de LibreOffice **no corta la evaluación**: con `VP3 = 0`, una división dentro del `AND` da `#DIV/0!` y el error se arrastra a la sugerida, al stock final y a todos los meses siguientes. Por eso **ninguna condición divide**, y el `IF` externo, que sí evalúa solo la rama elegida, protege todo:

- Base: `=StockIni + ConOC + SinOC*SinOcOn + ReposIC + Ajuste - Venta`.
- Venta prom. 3 m: `=AVERAGE(Venta[i+1]:Venta[i+3])`.
- Sugerida: `=IF(VP3>0, IF(AND(i>=iPrimer, i>=iDesde, i<=iHasta, Base<(Reposicion-1E-9)*VP3), MAX(0, ROUND(Objetivo*VP3-Base+1E-9, 0)), 0), 0)`.
- Stock final: `=MAX(0, Base+Sugerida)`. El stock inicial del mes siguiente es el stock final del anterior.
- IMI: `=IF(VP3>0, StockFinal/VP3, IF(StockFinal>0, "sin venta", "—"))`.
- Quiebre: `=IF(VP3>0, IF(AND(i>=iDesde, i<iPrimer, Base<(Reposicion-1E-9)*VP3), "Quiebre", ""), "")`.

**Valores en caché.** Cada fórmula lleva también su valor (`v`) calculado por `calcularNecesidad`, así el libro se ve bien aunque el programa no recalcule al abrir.

**Seguridad del libro:**

- todo texto de datos pasa por `celdaSegura` (`src/lib/mesa/excel.ts`);
- las fórmulas propias son objetos `{ t, v, f }`, que `celdaSegura` no toca;
- **ningún texto de datos va dentro de una `f`**: `SUMIFS` compara contra la celda con el nombre, no contra el nombre escrito.

**Estilos (Q7).** El SheetJS de la casa (`@e965/xlsx` 0.20.3) escribe fórmulas, autofiltro y nombres definidos, pero no fuentes ni rellenos: su `styles.xml` es fijo, con **Calibri 12**, y tampoco escribe `calcPr`. Propuesta, sin dependencia nueva:

1. Las celdas a pintar llevan formatos numéricos «marcadores», que SheetJS convierte en índices de estilo distintos.
2. Tras `XLSX.write(…, { type: "array" })` se abre el zip con el `CFB` del mismo paquete.
3. En `xl/styles.xml`:
   - la fuente por defecto pasa a Arial 10;
   - se agrega una fuente en negrita;
   - **el amarillo `FFFF00` entra como relleno 2** (el 0 y el 1 están reservados);
   - se actualizan los atributos `count` de `fonts`, `fills` y `cellXfs`;
   - los `xf` marcadores apuntan a esa fuente o a ese relleno.
4. En `xl/workbook.xml` se agrega `<calcPr fullCalcOnLoad="1"/>` **después de `<definedNames>`**, como pide el orden del esquema.

El código vive aislado en `src/lib/necesidades/excel-estilos.ts`.

- **Prueba de concepto antes de E2:** abrir el libro parchado en Excel y en LibreOffice, y comprobar que abre sin reparaciones y con la fuente, el relleno y el recálculo esperados.
- **Si el parche falla en ejecución,** el libro se descarga igual, sin estilos, con el aviso «El Excel salió sin colores».

**Diferencias aceptadas:** ±1 u entre el `ROUND` de Excel y el de JavaScript en empates exactos. Lo dice una nota en la hoja Resumen.

### 4.8 Celular (375 px)

- **Parámetros:** se pliegan en un `<details>` con un resumen («objetivo 6.0 · reposición 3.0 · ene–jul»).
- **KPIs y gráfico:** KPIs de dos por fila; el gráfico se desplaza en horizontal (`ContenedorDesplazable`).
- **Tarjetas por GMLam,** en vez de la tabla:
  - la ruta y el chip de decisión;
  - el total sugerido y el nº de llegadas;
  - los meses con sugerida («feb 1,840 · may 1,200»);
  - el peor IMI de la ventana con su banda, y «Quiebre» si lo hay.
- **Grupos:** son `<details>` con el subtotal en el `summary`.
- **Panel:** a pantalla completa, con la tabla desplazable y la primera columna fija.
- **Objetivos táctiles:** de 44 px como mínimo (UX 4).

### 4.9 Textos y ayudas

- **«IMI a 3 meses»**, con una `Ayuda`: «Stock al final del mes dividido por el promedio de venta de los tres meses siguientes. No es el IMI del Flujo, que usa 12 meses. Inicio también usa 3 meses, pero por lámina y con su propia venta: las cifras no tienen por qué coincidir».
- **Punto de reposición:** «Si el IMI del mes queda por debajo de este valor (estrictamente menor), se sugiere una llegada en ese mes para volver al objetivo. Puede ser igual al objetivo: entonces se repone cada vez que baja».
- **Primer mes:** «Antes de este mes ya no llega una compra nueva. Si una línea cae por debajo de la reposición dentro de la ventana y antes de este mes, queda marcada como quiebre sin solución».

### 4.10 Estados

- **Carga:** `loading.tsx` con `Esqueleto`.
- **404 `sin_proyeccion`:** `EmptyState` con el mensaje del Flujo y un enlace a Proyección para quien la ve.
- **404 `sin_mes`:** «El último mes de Venta y stock no está publicado».
- **Error de red:** `Alert` con «Reintentar».
- **Avisos:** en un `AvisoPie` plegable debajo de la tabla. `descuadre_flujo`, si aparece, va arriba en ámbar.

## 5. Reglas de negocio

### 5.1 Notación y función pura

El cálculo vive en `src/lib/necesidades/calculo.ts`, sin E/S ni fechas del sistema. Lo usan la tabla, el panel y el Excel (para los valores en caché), todos en el navegador, y las pruebas.

```ts
calcularNecesidad(
  e: { stock_ini: number; llegadas: number[]; reposicion_ic: number[]; venta: number[]; venta_extra: [number, number, number]; ajuste?: number[] },
  p: { objetivo: number; reposicion: number; iDesde: number; iHasta: number; iPrimer: number },
): {
  base: number[]; venta3: number[]; imi_base: Imi[]; sugerida: number[]; stock_fin: number[]; imi: Imi[];
  quiebre: number[]; total_sugerido: number; n_llegadas: number; meses_quiebre: number; sin_venta: boolean;
}
```

- **`llegadas`** = con OC más, si el interruptor está encendido, sin OC. La suma la hace `entradaDeFila(fila, sin_oc)` en `vista.ts`.
- **Notación:**
  - `j = 0 … n−1` son las columnas, de k′+1 en adelante;
  - `iPrimerEf = max(iPrimer, iDesde)`;
  - `EPS = 1e-9` es la tolerancia de coma flotante de `bandaDe`, no una tolerancia de redondeo.
- **Pruebas:** `C-n` son pruebas de `tests/necesidades.calculo.test.ts`.

### 5.2 Reglas

**R1 · Venta a 3 meses.** `venta3(j) = (v[j+1] + v[j+2] + v[j+3]) / 3`, donde `v` es `venta` seguida de `venta_extra`. Siempre se divide por 3. *C-1.*

**R2 · Venta después del horizonte.** `venta_extra` sale de `extenderDemanda(venta, true)` (`src/lib/flujo/imi.ts`), igual que el Flujo.

- Con 12 meses o más, se repite el mismo mes calendario. Si H es diciembre, son ene, feb y mar, como pide el spec.
- Con menos de 12, cicla y sale el aviso `horizonte_corto`.
- Las columnas posteriores a «hasta» que caen dentro de H usan la venta real.

*C-2: H en diciembre con 13 meses, y horizonte corto de 9 meses.*

**R3 · Base.** `base(j) = stock_ini(j) + llegadas(j) + reposicion_ic(j) + ajuste(j) − venta(j)`, con `stock_ini(0)` = el stock de k′ y `stock_ini(j+1) = stock_fin(j)`. La base puede ser negativa: lo que llega en el mes sirve para vender ese mes. *C-3, F-B.*

**R4 · Disparo con «menor que», sin dividir.** Hay sugerida en `j` si y solo si se cumplen las tres condiciones:

- `iPrimerEf ≤ j ≤ iHasta`;
- `venta3(j) > 0`;
- `base(j) < (reposicion − EPS) × venta3(j)`.

Es la misma condición que la fórmula del Excel, así que no hay división ni `#DIV/0!` (§4.7). Un IMI base igual a la reposición no dispara; uno apenas menor sí. *C-4, F-A y F-H.*

**R5 · Cuánto.** `sugerida(j) = max(0, ⌊objetivo × venta3(j) − base(j) + 0.5 + EPS⌋)`: un entero, que en el .5 exacto redondea hacia arriba, como el `ROUND` de Excel para positivos. Si no dispara, 0. *C-5, F-G.*

**R6 · Piso en 0.** `stock_fin(j) = max(0, base(j) + sugerida(j))`. No se arrastra stock negativo. *C-6.*

**R7 · IMI a 3 meses.**

- `imi(j) = stock_fin(j) / venta3(j)` si `venta3(j) > 0`.
- Si no: `"inf"` cuando `stock_fin(j) > 0` (se muestra «sin venta») y `null` cuando es 0 (se muestra «—»).
- `imi_base` sigue la misma regla con la base: con base ≤ 0 y sin venta, `null`.
- Los valores no se redondean en el cálculo; se redondean al mostrarlos. *C-7.*

**R8 · Invariante de reposición.** Si `sugerida(j) > 0`, entonces `|stock_fin(j) − objetivo × venta3(j)| ≤ 0.5 + EPS`. La base puede no ser entera, porque la reposición intercompany y la venta traen decimales. *I-1: propiedad con 1,000 casos aleatorios y semilla fija.*

**R9 · Ventana.** Nunca hay sugerida fuera de `[iPrimerEf, iHasta]`. Fuera de la ventana el flujo se sigue calculando (stock, IMI y bandas), pero sin reponer. *I-2.*

**R10 · Enteros y no negativos.** `sugerida(j)` es un entero ≥ 0 y `stock_fin(j) ≥ 0`. Además, `total_sugerido = Σ sugerida` y `n_llegadas = #{ j : sugerida(j) > 0 }`. *I-3.*

**R11 · Sin venta y su punto ciego.**

- Con `venta3(j) = 0` no hay sugerida en `j`. Si pasa en todos los meses de la ventana, `sin_venta = true`.
- **Punto ciego, aceptado y documentado:** si `venta3(j) = 0` pero la base del mes es negativa (se vendió más de lo que había y después no hay venta), no se sugiere nada. El piso en 0 da por perdida esa venta del mes.
  - El panel lo marca con «venta del mes sin cubrir».
  - No genera KPI: la política del spec repone sobre la venta futura, y aquí no hay.

*C-8, F-D y F-L.*

**R12 · Quiebre sin solución, solo dentro de la ventana.** El mes `j` está en quiebre sin solución si se cumplen las tres condiciones:

- `iDesde ≤ j < iPrimerEf`;
- `venta3(j) > 0`;
- `base(j) < (reposicion − EPS) × venta3(j)`.

Cuenta en `meses_quiebre`, y la GMLam está «en quiebre sin solución» si es mayor que 0.

- Los meses anteriores a «desde» muestran su banda en el panel («antes de la ventana»), pero no cuentan en el KPI ni en la marca (Q3).
- Con el primer mes en o antes de «desde», no hay meses de quiebre posibles.

*C-9, F-C y su variante F-C′.*

**R13 · Ajuste manual.** Es un entero por mes y entra en la base, así que la sugerida lo descuenta.

- Vive solo en `sessionStorage`.
- Cuando corre el mes, se descartan los ajustes de meses ≤ k′.
- El `PUT` lo rechaza (`strictObject`), y el `GET` no tiene dónde recibirlo.

*C-10 (F-I), `necesidades.esquemas` y `necesidades.vista` V-7 (descarte al correr el mes).*

**R14 · GMLam = suma de filas del Flujo.**

- Se suman todas las filas con el mismo `gml_id` y la misma `agrupacion_marca_id`, cualquiera sea la equivalencia.
- Por mes se suman `stock_k.total`, `ingresos` (con OC), `posibles_por_mes`, `reposicion` y `demanda`.
- Las filas `sin_curva` aportan su stock y sus llegadas, y venta 0 (aviso `sin_curva`).
- El piso de R6 se aplica a la GMLam ya sumada.
- Si alguna vez llegara una fila sin agrupación, se agrupa como «Sin agrupación». Es solo defensa: el Flujo siempre la trae, y no lleva fixture.

*`necesidades.insumos` N-1.*

**R15 · Llegadas y el interruptor.**

- Con OC son las de `ingresos`: estados `confirmada` y `recibida`, por entrega, con lo vencido en la primera columna, como `calcularFlujo`.
- Sin OC son las de `posibles_por_mes` (`borrador`).
- Las dos vienen siempre y el interruptor solo decide si se suma la segunda.

*N-2 con F-J, y V-8: apagar el interruptor no pide nada al servidor.*

**R16 · Estado de decisión, por año.** Se calcula sobre los registros de cadena del año, de las filas de la proyección que forman la GMLam:

- **Pendiente** si alguno tiene `sin_decidir` (es decir, `filaBloqueaCierre` no nulo: el sello «Sin decidir» del Flujo).
- **Sin proyección** si no hay registros.
- **Decidida** en los demás casos. Los registros sin decidir que no bloquean el cierre (sin propuesta, o cola larga que se cierra sola) cuentan como resueltos, igual que en el cierre.

Además:

- `origen` es el común o `mixto`, y `por` y `fecha` son los del decidido más reciente. Solo viajan a admin, planner y gerente.
- `venta_anio` es la venta vigente del año, base y tiendas.
- La columna y el KPI usan el año de «desde».

*N-3, y A-2: al comprador no le llegan `origen`, `por` ni `fecha`.*

**R17 · «Solo decididas», por registro y por año.**

- Un registro (fila × año) aporta venta a los meses de su año solo si está resuelto según R16.
- Vale igual para **todos los años del horizonte**. Con 24 meses, el año posterior al de «desde» suele estar todavía sin decidir y aporta 0: sus meses salen «sin decidir», no «sin venta».
- Las filas de tienda siguen a su registro de cadena.
- Stock y llegadas no cambian.
- `sin_decidir` de la fila lista los meses con venta excluida. Si `venta3(j) = 0` y alguno de `j+1 … j+3` está en esa lista, la celda dice «sin decidir», sin banda y sin sugerida (§4.5.1).

*N-4.*

**R18 · Cuadre con el Flujo (regla de oro).** Con la base «Decidido, o si no hay, propuesto», el servidor comprueba, con tolerancia `1e-6`, sumando todas las filas del Flujo (también las `sin_curva`) y todas las GMLam (también las omitidas):

- Σ stock inicial = Σ `stock_k.total`;
- por mes, Σ con OC = Σ `ingresos`;
- por mes, Σ sin OC = Σ `posibles_por_mes`;
- por mes, Σ venta = Σ `demanda`;
- por mes, Σ reposición intercompany = Σ `reposicion`.

Siempre lo registra en el log del servidor. Si algo no cuadra, agrega el aviso `descuadre_flujo`. Con «Solo decididas», el renglón de venta no aplica. *I-4 (N-5): propiedad sobre varios `FlujoCalculado` sintéticos.*

**R19 · GMLam vacía.** Con stock 0 y llegadas y venta en 0 en todos los meses (los extra incluidos), la GMLam se omite y se cuenta en `gmlam_vacias`. *N-6.*

**R20 · Subtotales.** Suman las cantidades. El IMI del subtotal es `Σ stock_fin(j) / Σ venta3(j)`, con las reglas de R7, igual que `agregar` de cobertura. *V-1.*

**R21 · Bandas.** `bandaDe(imi, { banda_quiebre: reposicion, banda_min: 4, banda_max: max(8, objetivo) })`, sobre el valor real; con «Solo decididas» se suma el caso «sin decidir» de R17. *V-2: los bordes 3.0, 4.0 y 8.0, la reposición 4 y el objetivo 10.*

**R22 · Vista en el navegador.**

- `filtrarFilas`, `kpisDe`, `sugeridoPorGrupo` y `agruparFilas` viven en `vista.ts`.
- Los KPIs respetan los filtros y la búsqueda, no «Solo las que piden» ni «Mínimo por llegada».
- «Mínimo por llegada» no cambia ninguna cifra calculada.

*V-3 a V-5.*

**R23 · Grupo.** `grupoPantallaDe(codigo_genero)`; `null` es «Otros». *V-6.*

**R24 · Predeterminados.**

- Los offsets se convierten con `mes_actual`.
- La ventana se ajusta a `[k′+1, H]`.
- Con la semilla, en diciembre da ene–jul del año siguiente con primer mes febrero; en enero, feb–ago con marzo.

*`necesidades.parametros` P-1: diciembre, enero y un k′ atrasado dos meses.*

**R25 · Guardado versionado.**

- Con la versión vigente inserta `vigente + 1`; con una vieja responde 409, y con valores iguales responde `sin_cambios`.
- La tabla rechaza `update`, `delete` y `truncate`.
- Solo admin, planner y gerente pueden guardar.

*`necesidades.api` A-4 a A-7 y `scripts/humo-0061.sql`.*

**R26 · Solo lectura sobre lo demás.**

- Los `GET` no escriben nada.
- El `PUT` solo inserta en `necesidades_parametros`, mediante `guardar_parametros_necesidades`.

*`necesidades.estatico` E-1: busca `.insert(`, `.update(`, `.upsert(`, `.delete(` y `.rpc(` en `src/lib/necesidades/` y `src/app/api/necesidades/`.*

**R27 · Visibilidad por rol.**

- Las cifras son las mismas para todos los roles.
- Al comprador no le viajan el origen, el autor ni la fecha de la decisión, ni el autor de los predeterminados, ni `laminas`.
- El detalle de llegadas sigue la 297, que ya aplica `/api/flujo/llegadas`.

*A-2 y A-3.*

**R28 · Excel fiel y seguro.**

- Las fórmulas, evaluadas, dan lo mismo que `calcularNecesidad`, con ±1 u en empates.
- El evaluador de la prueba **imita a Excel**:
  - `AND` y `OR` evalúan todos sus argumentos y propagan errores;
  - `IF` evalúa solo la rama elegida;
  - dividir por 0 da `#DIV/0!` y el error se propaga.
- Ninguna `f` contiene texto de datos, y todo texto de datos pasa por `celdaSegura`.

*`necesidades.excel` X-1 a X-4, con X-1 sobre un fixture que tiene un mes con `VP3 = 0` (F-D y F-L) y ningún error en el libro.*

**R29 · Determinismo y tiempo.** Para las mismas entradas, `calcularNecesidad` da el mismo resultado. Con 2,000 GMLam × 24 meses corre en menos de 200 ms en CI. *I-5 e I-6.*

### 5.3 Fixtures sintéticos

Viven en `tests/fixtures/necesidades.ts`, con números redondos inventados: ninguno es un dato de Lukers. Salvo que se diga otra cosa, la reposición es 3, el objetivo 6, la ventana va de j0 a la última columna, `iPrimer = 0` y no hay llegadas.

| Fixture | Entrada | Resultado esperado | Mecánica |
|---|---|---|---|
| F-A | stock 1,000; venta 400 en j0 y 300 desde j1; 9 columnas | j0: base 600, venta3 300, IMI base 2.0 → sugerida 1,200, stock final 1,800 (6.0). j1 5.0; j2 4.0; j3 base 900 = **3.0 exacto, no dispara**; j4 → 1,200. Lo mismo en j8. Total 3,600 en 3 llegadas | «menor que», ciclo |
| F-H | stock 1,175; venta 300 constante | j0: base 875, IMI base 2.92 → sugerida 925, stock final 1,800 | justo debajo sí dispara |
| F-B | stock 100; venta 500 en j0 y 200 después; 6 columnas | j0: base −400 → sugerida 1,600, stock final 1,200 (6.0); j4: 400 → 800 | base negativa |
| F-C | stock 300; venta 100 constante; `iPrimer = 2` | j0 (2.0) y j1 (1.0) en **quiebre sin solución**, sin sugerida; j2: base 0 → 600. `meses_quiebre = 2` | quiebre y primera sugerida |
| F-C′ | F-C con `iDesde = 1` | solo j1 en quiebre (`meses_quiebre = 1`); j0 muestra su banda roja, pero no cuenta | quiebre solo dentro de la ventana |
| F-D | stock 50; venta 0 en todo | IMI «sin venta» (`"inf"`), Exceso, sugerida 0, `sin_venta`; con stock 0, `null` | sin venta |
| F-L | stock 100; venta 300 en j0 y 0 después | j0: base −200, venta3 0 → no dispara, stock final 0, marca «venta del mes sin cubrir»; ninguna fórmula del Excel da error | punto ciego de R11 y `VP3 = 0` |
| F-E | F-A con reposición 6 y objetivo 6 | j0: 1,200; de j1 a j8, 300 cada mes; stock final siempre 1,800. Total 3,600 en 9 llegadas | reposición igual al objetivo (P0; la regla de la hoja v3) |
| F-G | stock 0; venta 0 en j0 y 1 después; objetivo 6.5 | j0: sugerida 7 (el 6.5 sube) | redondeo del .5 |
| F-I | F-A con ajuste +600 en j0 | j0: base 1,200, IMI base 4.0 → no dispara; la primera sugerida se corre a un mes posterior. La prueba fija las cifras exactas con R1 a R6 | ajuste |
| F-7 | 13 columnas de dic a dic, con venta distinta por mes | `venta_extra` = ene, feb y mar; con 9 columnas, cicla y avisa | extensión |
| F-J | `FlujoCalculado` sintético: un GMLE con 2 equivalencias, una fila por tienda, una entrega vencida, un borrador y una fila sin curva | suma las equivalencias, la vencida cae en j0, el borrador suma solo con el interruptor y el cuadre de R18 da 0 | regla de oro |
| F-M | `cerrada` sintética con dos años: la cadena resuelta en el primero y `sin_decidir` en el segundo, con fila de tienda | con «Solo decididas», los meses del segundo año van en 0 y «sin decidir», también la tienda; estado del segundo año Pendiente | R16 y R17 |
| F-K | objetivo 4 y reposición 5; «desde» posterior a «hasta»; primer mes fuera | errores de §3.2 sin recalcular; el `PUT` responde 400. Objetivo 6 con reposición 6 **es válido** | validaciones (P0) |

### 5.4 Casos borde

| Caso | Qué pasa |
|---|---|
| GMLam sin stock ni venta, con llegadas | «sin venta» (Exceso ▲) desde la llegada, sin sugerida. Sin llegadas, se omite (R19) |
| GML con stock o compras pero sin proyección | `fila_sin_proyeccion` del Flujo: venta 0, «Sin proyección», «sin venta» y sin sugerida (caso 8.7 del spec en `datos/specs/`) |
| No hay viva | El Flujo usa la foto de referencia: aviso `proyeccion_no_viva`. Sin foto, 404 `sin_proyeccion` |
| Ventana fuera del horizonte | Se ajusta en el navegador, con aviso (§3.2) |
| `hasta + 3` más allá de H | Se completa con `extenderDemanda` (R2) |
| Mes actual de diciembre | k′ = noviembre y H = diciembre del año siguiente (13 meses); ventana ene–jul, primer mes febrero |
| Enero, con diciembre sin cerrar | k′ = noviembre: la primera columna es diciembre (antes de la ventana). Ventana feb–ago, primer mes marzo |
| Año siguiente sin proyección | `horizonte_corto`: menos columnas, la venta extra cicla y hay aviso |
| Llegadas vencidas o recepciones posteriores a k′ | Igual que el Flujo (R15) |
| Compras en borrador | Suman solo con el interruptor, y el panel muestra su etapa |
| Lote sin reparto o compra sin fila | Aviso `sin_fila` |
| Filas por tienda | Su venta suma en la GMLam; la decisión sale de su cadena |
| GMLE | Una GMLam; el panel lista los componentes, con un enlace al Flujo por cada uno |
| Venta o reposición intercompany con decimales | La sugerida es entera y el stock se muestra redondeado; R8 tolera 0.5 |
| Sugeridas muy chicas | Se calculan igual. «Mínimo por llegada» las atenúa en la vista (Q4) |
| La viva cambia mientras se mira | Al cambiar la base o al recargar llega la nueva; los ajustes se conservan |
| Corre el mes con ajustes guardados | Se descartan los ajustes de meses ≤ k′ (R13) |

## 6. Criterios de aceptación / hito de prueba

### 6.1 Antes de pedir el hito (QA, seguridad y pruebas)

- [ ] `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`, en verde.
- [x] Pruebas nuevas en verde (12 archivos, 223 pruebas, más la integración contra Postgres):
  - `necesidades.calculo`: C-1 a C-10 e I-1 a I-6;
  - `necesidades.insumos`: N-1 a N-6;
  - `necesidades.esquemas`;
  - `necesidades.parametros`: P-1;
  - `necesidades.vista`: V-1 a V-8;
  - `necesidades.excel`: X-1 a X-4, con el evaluador que imita a Excel;
  - `necesidades.api`: A-1 a A-7;
  - `necesidades.estatico`: E-1.
- [x] `tests/api.guards.analizador.ts` reconoce las tres rutas, y los dos `GET` están en `LECTURAS_ABIERTAS_A_COMPRADOR` con su motivo.
- [ ] Migración aplicada a `vector-two` (nunca a `lukers-compras`), con `scripts/humo-0061.sql` en verde. *Al cerrar la rama: validada en local con el humo (45 comprobaciones) y la integración; aplicada en Vector2 el 2026-12-16 y tipos regenerados (coinciden con los provisionales).*
  - la semilla existe;
  - `update`, `delete` y `truncate` fallan;
  - `anon` y `authenticated` no leen;
  - la función devuelve `guardada`, `sin_cambios` y `parametros_cambiaron`;
  - los triggers se crean con `create or replace trigger`.
- [ ] Guardar predeterminados no cambia `flujo_huella_base()`: se lee antes y después del `PUT`.
- [ ] Prueba de concepto del parche de estilos del Excel aprobada antes de E2: abre sin reparaciones en Excel y en LibreOffice. *Hecha en LibreOffice y con el evaluador de las pruebas; **falta abrirlo en un Excel real**, y pasa al hito (§6.2, paso 14).*
- [ ] Medido en producción:
  - respuesta ≤ 0.8 MB;
  - ≤ 0.4 s con la caché caliente;
  - en frío, ≤ el frío del Flujo más 1 s;
  - un cambio de objetivo recalcula la tabla en menos de 150 ms en la laptop de referencia.
- [ ] `seguridad` (sonnet) sin hallazgos altos y `pruebas` (haiku) en VERDE o ÁMBAR justificado. *Seguridad: el H2 (la nota de los predeterminados) quedó corregido. QA: hallazgos 3 a 8 corregidos.*

### 6.2 Hito con Javier: sección **BF** de `docs/pruebas/cowork-checklist.md`

Escrita en el checklist con el formato de BA y BB.

1. **Menú y permisos.**
   - «Necesidades de compra» aparece después de «Flujo mensual» para los cuatro roles.
   - Como comprador:
     - no tiene «Guardar como predeterminados»;
     - ve la decisión sin autor ni fecha y el historial sin autores;
     - no tiene «Abrir lámina en Mesa»;
     - las llegadas de otras GM salen como «N u de otras líneas».
2. **Predeterminados.** Abre con objetivo 6.0, reposición 3.0, ene–jul del año siguiente, primer mes febrero, base «Decidido, o si no hay, propuesto» y el interruptor encendido.
3. **Validación (A5, caso 8.5 del spec ajustado por P0).**
   - Con objetivo 4 y reposición 5: error en el campo y en el resumen, foco en el campo, y la tabla no cambia.
   - Con objetivo 6 y reposición 6 no hay error.
4. **Cuadre con el Flujo** (caso 8.1 del spec en `datos/specs/`). Para la GMLam del caso, el stock inicial, las llegadas por mes y la venta por mes del panel son los del spec y los del detalle de esa fila en `/compras/flujo`, con el mismo interruptor. No aparece el aviso `descuadre_flujo`.
5. **Sugeridas de una GMLam** (casos 8.2 y 8.3 del spec). Con sus parámetros:
   - los importes, el total y el nº de llegadas son los del spec;
   - **la segunda llegada cae en el mes en que el IMI base baja de la reposición: abril en 8.2 y mayo en 8.3**, no en el mes que rotula el spec (Q1);
   - la celda de cada mes que repone muestra el IMI de cierre ya con la sugerida, y a su izquierda el IMI base («base → cierre»), que es el que se compara con la reposición.
6. **Total general** (caso 8.4 del spec, con **reposición = objetivo = 6 y primer mes = enero**, ene–jul, base por defecto y el interruptor encendido).
   - El KPI «Total sugerido» queda dentro de la tolerancia del spec. La revisión ya lo reprodujo exacto contra producción.
   - Con primer mes febrero sale algo menor, y es lo esperado.
7. **Quiebre sin solución** (caso 8.6 del spec). Con «desde» en enero y primer mes en marzo:
   - la GMLam del caso marca «Quiebre» en enero y febrero, y su primera sugerida cae en marzo;
   - el KPI la cuenta;
   - si «desde» pasa a febrero, enero deja de contar (Q3).
8. **Sin venta** (caso 8.7 del spec). «Sin proyección», IMI «sin venta» en azul con ▲ y sin sugerida.
9. **Tabla.**
   - Grupo → Mundo con subtotales arriba, y orden por total sugerido.
   - «Solo las que piden», búsqueda y filtros (los compartidos, de selección única), probados.
   - Los KPIs cambian con los filtros y no con «Solo las que piden».
   - «Mínimo por llegada» atenúa sin cambiar cifras.
   - Las columnas «Stock hoy» y «Stock al inicio de la ventana» se entienden.
10. **Recálculo.**
    - Cambiar el objetivo, la reposición, la ventana o el interruptor es instantáneo y sin «Recalculando…».
    - Cambiar a «Solo decididas» pide datos y muestra «sin decidir» donde corresponde.
11. **Colores.** Las bandas, con glifo, leyenda y texto para lector de pantalla. Probar con reposición 4 y con objetivo 10.
12. **Panel.**
    - Abre con el botón y con clic en la fila, y cierra con Escape y con «atrás».
    - Muestra el desglose con enlace a la compra, el gráfico con la banda y los ▲, la nota de cálculo y la cabecera «antes de la ventana».
    - Un ajuste recalcula al instante, sigue al recargar la pestaña, no está en otra sesión, y «Quitar ajustes» lo borra.
13. **Guardar predeterminados** (admin, planner o gerente).
    - Aparece la versión en el historial y sale «Ya eran los predeterminados» si no hay cambios.
    - Con dos pestañas, la segunda en guardar ve el 409.
    - El Flujo no se recalcula en frío después de guardar.
14. **Excel.**
    - El nombre es correcto, y abre en Excel y en LibreOffice sin reparaciones y sin `#DIV/0!`. **Abrirlo en un Excel de verdad es obligatorio**: hasta el cierre solo se probó en LibreOffice.
    - Tiene cuatro hojas en Arial, con `SUBTOTAL` arriba.
    - Cambiar objetivo o reposición en las celdas amarillas recalcula, y un ajuste en la hoja Flujo cambia esa GMLam.
    - Las cifras sin tocar son las de la pantalla (±1 u en algún empate).
15. **Celular (375 px):** parámetros plegables, tarjetas y panel a pantalla completa.
16. **Validación de negocio (Javier).**
    - ¿Las sugeridas son las que pediría con su planilla?
    - ¿Se entiende la diferencia con el IMI del Flujo y con las sugerencias de Huecos?
    - ¿Siguen valiendo los valores por defecto de §12?

## 7. Fuera de alcance

- **Fase 2 del spec (§10):**
  - crear un borrador desde una sugerida;
  - escenarios con nombre;
  - lead time por agrupación u origen;
  - alertas de quiebre sin solución.
- Crear o editar compras, ni cambiar la proyección o el stock, desde esta pantalla (spec §9).
- Bajar la necesidad a tienda o talla (spec §9).
- Guardar o compartir ajustes manuales entre sesiones (spec §9).
- Lead time por proveedor u origen (spec §9): hay un solo primer mes global.
- Tocar el motor del Flujo, su IMI a 12 meses, sus señales o las sugerencias de Huecos (Q5).
- Unificar las bandas de toda la app, que le toca a la UX 11.
- Un panel lateral genérico más allá de la variante `lateral`, o una librería de gráficos.
- Una ruta de detalle propia (se reutiliza `/api/flujo/llegadas`) o una ruta de servidor para el Excel.
- Exportar a CSV o PDF.

## 8. Inventario de archivos

**Nuevos**

| Archivo | Contenido | Agente |
|---|---|---|
| `supabase/migrations/0061_necesidades_parametros.sql` (marcador `08L1`) | §2.3 | datos |
| `scripts/humo-0061.sql` | humo | datos |
| `src/lib/necesidades/tipos-api.ts` | `NecesidadesApi`, `FilaEntradaApi`, avisos y errores | backend |
| `src/lib/necesidades/esquemas.ts` | `necesidadesQuerySchema`, `parametrosCalculoSchema`, `guardarParametrosNecesidadesSchema` | backend |
| `src/lib/necesidades/parametros.ts` | semilla, offsets y ajuste de la ventana (R24) | backend |
| `src/lib/necesidades/calculo.ts` | `calcularNecesidad` (R1 a R13) | backend |
| `src/lib/necesidades/insumos.ts` | suma por GMLam, venta extra, «Solo decididas», decisión por año y cuadre (R14 a R19) | backend |
| `src/lib/necesidades/servicio.ts` | orquesta `obtenerFlujo`, la decisión, el catálogo, las láminas y el recorte por rol | backend |
| `src/lib/necesidades/consultas.ts` | lectura y guardado de `necesidades_parametros` | backend |
| `src/app/api/necesidades/route.ts` y `parametros/route.ts` | §3.1, §3.3 y §3.4 | backend |
| `src/lib/necesidades/vista.ts` | `entradaDeFila`, filtros, KPIs, agrupación, subtotales, bandas, geometría y notas | frontend |
| `src/lib/necesidades/use-necesidades.ts` | lectura por base, cálculo diferido, ajustes y guardado | frontend |
| `src/lib/necesidades/excel.ts` y `excel-estilos.ts` | libro y parche de estilos | frontend |
| `src/app/(app)/compras/necesidades/page.tsx`, `loading.tsx`, `necesidades-panel.tsx`, `barra-parametros.tsx`, `kpis.tsx`, `grafico-sugerido.tsx`, `tabla-necesidades.tsx`, `tarjetas-necesidades.tsx`, `panel-flujo.tsx`, `grafico-flujo.tsx`, `dialogo-predeterminados.tsx` | §4 | frontend |
| `tests/fixtures/necesidades.ts` y `tests/necesidades.*.test.ts` | §5 y §6.1 | cada agente, las suyas |

**Modificados**

| Archivo | Cambio | Agente |
|---|---|---|
| `src/lib/proyeccion/servicio.ts` y `consultas.ts` | lectura liviana de origen, autor y fecha, con caché por revisión | backend |
| `src/lib/mesa/consultas.ts` | `laminasDeGmls` | backend |
| `src/lib/supabase/database.types.ts` | tabla y función nuevas | datos |
| `tests/api.guards.analizador.ts` | rutas nuevas y `LECTURAS_ABIERTAS_A_COMPRADOR` | backend |
| `src/components/ui/modal.tsx` | variante `lateral`, aditiva | frontend |
| `src/lib/nav.ts` | ítem «Necesidades de compra» | frontend |
| `src/components/compras/filtros-compartidos.ts` | `PantallaCompras` con `"necesidades"`, `RUTA_DE_PANTALLA`, `aNecesidades` y los parámetros que nunca viajan | frontend |
| `src/lib/version.ts` | `APP_VERSION` | backend, en el último commit |
| `docs/DECISIONES.md`, `docs/PLAN.md` (§4 y §5), `CHANGELOG`, `docs/pruebas/cowork-checklist.md` (BF) | registro | documentador |

## 9. Lotes y versión

- **E1, cálculo, entradas y tabla.** Es el lote más grande, por la tabla agrupada de dos niveles armada a partir de la grilla de Inicio.
  - **datos:** la migración y el humo.
  - **backend:** `src/lib/necesidades/` (tipos, esquemas, parámetros, cálculo, insumos, servicio y consultas), la lectura de decisión, `laminasDeGmls` y las tres rutas, con las pruebas C, I, N, P, A y E.
  - **frontend:** `vista.ts`, el hook, la pantalla con barra, KPIs, gráfico, tabla, tarjetas, filtros compartidos, URL y «Guardar como predeterminados», con las pruebas V.
  - **frontend, en paralelo:** la prueba de concepto del parche de estilos.
- **E2, panel y Excel.**
  - La variante `lateral` del `Modal`.
  - El panel: llegadas desde `/api/flujo/llegadas`, ajustes, gráfico y nota.
  - El Excel con fórmulas y estilos, con las pruebas X.
- **Publicación.** Los dos lotes se publican juntos, como **`0.37.0 · Necesidades`**, con el hito BF.
  - Si Javier quiere E1 antes (Q11), E1 toma la menor siguiente y E2 la que le sigue (regla de la 491).
  - Commits con prefijo `M8:`.

## 10. Riesgos

1. **Carga del navegador.** El cálculo de toda la tabla corre en el cliente. Mitigación: es lineal (miles de GMLam por una o dos docenas de meses), usa `useDeferredValue`, tiene una prueba de tiempo (I-6) y una medición en el hito.
2. **Confundir el IMI a 3 meses con el del Flujo, o las sugeridas con las de Huecos.** Mitigación: los rótulos, las ayudas y la intro de §4.9 y §4.2.
3. **El parche de estilos del Excel.** Mitigación: prueba de concepto antes de E2, aislado en un archivo, y descarga sin colores si falla.
4. **Excel que no recalcula o redondea distinto.** Mitigación: valores en caché, `fullCalcOnLoad`, condiciones sin división y una nota de ±1 u.
5. **Tamaño y tiempo del Excel** (del orden de diez mil filas en la hoja Flujo). Mitigación: una sola pasada y el indicador «Armando el Excel…». Si pasa de 15 s, la hoja Flujo se limita a las GMLam que piden, con aviso.
6. **El caso 8.4 del spec** depende de usar los parámetros exactos del paso 6 (reposición igual al objetivo y primer mes enero). La revisión lo reprodujo exacto; el riesgo es bajo.
7. **Enero y el cambio de año.** Mitigación: los casos borde y la prueba P-1.
8. **Cachés de instancia única** (REND 1). Mitigación: la clave lleva la revisión de la viva.
9. **Coordinación con UX 11 y con UX 12** (`nav.ts`, `globals.css`, nombres de banda). Mitigación: E1 se construye sobre la versión publicada de UX 12, y las bandas siguen a UX 11.
10. **Cambio en el `Modal`.** Mitigación: variante opcional; sin la prop, el marcado no cambia.
11. **DOM pesado con «Solo las que piden» apagado.** Mitigación: grupos plegados por encima de 300 filas.
12. **Registro de migraciones de PLAN §5 desactualizado** (decía «siguiente libre: 0059»). Corregido al cerrar: la `0061` es de esta ficha y la siguiente libre es la `0062`.
13. **`/api/flujo/llegadas` con `grupo=linea:<gml_id>`** podría no traer todas las equivalencias de un GMLE. Mitigación: el `backend` lo verifica y, si no, se pide una vez por componente.

## 11. Decisiones (512 a 525)

Registradas en `docs/DECISIONES.md` (2026-12-16), con los ajustes de la construcción de §13.

| N.º | Decisión |
|---|---|
| 512 | Necesidades vive en Compras (`/compras/necesidades`) para los cuatro roles. Guardan los predeterminados admin, planner y gerente. El comprador recibe la decisión sin autor ni fecha y el historial sin autores (lista de campos permitidos, como la 310; la 113 no extiende la 99 a la proyección). Cambia la ruta del spec |
| 513 | Predeterminados en `necesidades_parametros`: versionada, de solo inserción, fuera de toda huella, sin el interruptor de compras sin OC. No en `flujo_parametros` |
| 514 | **El servidor entrega entradas y el navegador calcula.** El servidor arma las entradas por GMLam desde el `FlujoCalculado` en modo por defecto. `calcularNecesidad` corre en el navegador, y solo la base de venta pide datos nuevos. Cambia «el cálculo corre en el servidor» del spec |
| 515 | «Incluir borradores» es el interruptor «Incluir compras sin OC» del Flujo (468 y 469): siempre encendido al abrir, resuelto en el navegador porque las dos series vienen separadas |
| 516 | IMI a 3 meses, rotulado así, con la venta posterior al horizonte extendida con `extenderDemanda` |
| 517 | Política del cálculo, R1 a R13:<br>• disparo con «menor que», sin dividir y con `EPS`;<br>• sugerida entera, que en el .5 redondea hacia arriba;<br>• piso en 0, con el punto ciego documentado;<br>• quiebre sin solución solo en `[desde, primer mes)`;<br>• **objetivo ≥ reposición, con la igualdad permitida (Javier, 2026-12-16)** |
| 518 | Bandas de esta pantalla:<br>• rojo ▼▼ bajo la reposición;<br>• ámbar ▼ hasta 4;<br>• verde hasta máx(8, objetivo);<br>• azul ▲ por encima;<br>• «sin decidir» sin color.<br>Matiza la 358 solo aquí y se alinea con la UX 11 |
| 519 | Estado de decisión por año con el sello `sin_decidir` del Flujo (`filaBloqueaCierre`): Pendiente, Sin proyección o Decidida |
| 520 | «Solo decididas» filtra registros (fila × año) con el mismo predicado, en todos los años del horizonte, con las filas de tienda detrás de su cadena. No filtra el universo |
| 521 | El kit gana la variante `lateral` del `Modal`; matiza lo dicho en 07k |
| 522 | Gráficos en SVG propio con geometría pura |
| 523 | Excel con el SheetJS de la casa:<br>• fórmulas sin división dentro de `AND`, con valores en caché;<br>• nombres definidos y `SUBTOTAL` arriba;<br>• estilos con un parche de `styles.xml` y `calcPr`, validado con una prueba de concepto.<br>Nunca va texto de datos en una fórmula |
| 524 | Los ajustes manuales viven en `sessionStorage` por perfil; se descartan los de meses ya cerrados y nunca llegan al servidor |
| 525 | Versión menor siguiente al cerrar, **`0.37.0 · Necesidades`** (sin «M8 l»: §13), hito BF, migración 0061 con marcador `08L1`, dos lotes publicados juntos y commits `M8:` |

## 12. Preguntas para Javier y avisos al equipo

### 12.1 Preguntas para Javier

**Respondida**

- **P0 · Reposición igual al objetivo.** Javier, 2026-12-16: «Permitir igualdad».
  - Solo da error si el objetivo es menor que la reposición.
  - El caso 8.5 pasa a «objetivo 4 con reposición 5».
  - La revisión confirmó que el caso 8.4 solo cuadra con igualdad.

**Abiertas.** Se construyó con el valor por defecto; el hito BF le pide a Javier confirmarlas o vetarlas.

- **Q1 · Mes de la segunda llegada en los casos 8.2 y 8.3.** Con la fórmula del propio spec, la sugerida entra en el mes en que el IMI base cae bajo la reposición: abril en 8.2 y mayo en 8.3. El spec rotula otro mes, aunque los importes coinciden exactos.
  - **Por defecto:** vale la fórmula, y el hito usa los meses calculados.
- **Q2 · Qué ve el comprador.**
  - **Por defecto:** ve el estado de decisión sin autor ni fecha, y el historial de predeterminados sin autores. Al construir se le quitó también la nota de los predeterminados (hallazgo H2 de seguridad, decidido por defecto).
  - **Alternativa:** que vea todo.
- **Q3 · Quiebre antes de la ventana.**
  - **Por defecto:** los meses anteriores a «desde» muestran su banda, pero no cuentan como quiebre sin solución ni en el KPI.
- **Q4 · Sugeridas muy chicas.**
  - **Por defecto:** el cálculo no cambia, y el filtro de vista «Mínimo por llegada» empieza apagado.
  - **Alternativa:** un mínimo de compra en el cálculo, que sería otro parámetro.
- **Q5 · Huecos y Necesidades.**
  - **Por defecto:** conviven, con la diferencia explicada en la intro y en el panel, sin tocar Huecos.
  - **Alternativa:** que Huecos use esta política.
- **Q6 · Bandas.**
  - **Por defecto:** las de §4.5.1, con el rojo en la reposición (con reposición 3, igual que el spec) y el techo verde en máx(8, objetivo).
  - **Alternativas:** cortes fijos 3/4/8, o las bandas de Inicio.
- **Q7 · Estilos del Excel.**
  - **Por defecto:** el parche sobre SheetJS.
  - **Alternativas:** el libro sin estilos, o agregar ExcelJS.
- **Q8 · Predeterminados.**
  - **Por defecto:** relativos al mes actual, así que en enero la ventana pasa a feb–ago.
  - **Alternativa:** meses fijos del año siguiente.
- **Q9 · «Solo decididas».**
  - **Por defecto:** filtra registros, y lo pendiente sale «sin decidir».
  - **Alternativa:** ocultar las GMLam no decididas, como un filtro.
- **Q10 · GMLE.**
  - **Por defecto:** una sola GMLam, que suma sus equivalencias.
  - **Alternativa:** una fila por equivalencia.
- **Q11 · Publicación.**
  - **Por defecto:** E1 y E2 juntos.
  - **Alternativa:** E1 primero.

### 12.2 Para avisar al equipo

Javier avisa al planner, al gerente de compras y a los compradores al publicar la `0.37.0 · Necesidades`:

1. **Hay una pantalla nueva, Compras › «Necesidades de compra».** Dice qué conviene comprar, en qué mes y con qué IMI queda cada línea × agrupación de marca, con la política de punto de reposición e IMI objetivo. No compra nada ni cambia la proyección: es una ayuda para decidir.
2. **Sus sugeridas no tienen por qué coincidir con las de Huecos ni con las del Flujo.** Huecos y el Flujo buscan no bajar de IMI 4 medido a 12 meses; esta pantalla repone cuando el IMI a 3 meses cae bajo la reposición y lleva al objetivo. Son dos reglas distintas sobre los mismos datos.
3. **Los ajustes manuales del panel quedan solo en esa pestaña del navegador.** No los ve nadie más y se pierden al cerrar la pestaña. Para compartir un escenario, se comparte el enlace (lleva los parámetros), no los ajustes.
4. **«Guardar como predeterminados» cambia cómo abre la pantalla para todos.** Lo pueden hacer admin, planner y gerente de compras; queda en el historial con la versión y la fecha.

## 13. Cambios respecto a la especificación (construcción, 2026-12-16)

Lo construido sigue la ficha salvo en estos puntos. Los de fondo están también en las decisiones 512 a 525.

| Punto | Qué decía la ficha | Qué se construyó | Por qué |
|---|---|---|---|
| Nombre de la versión (§9, 525) | `0.38.0 · M8 l` o `0.37.0 · M8 l` | **`0.37.0 · Necesidades`** | `tests/ux10.textos.test.ts` prohíbe «M8» en `src/`, y la versión vive en `src/lib/version.ts`. La 08k salió como parche, así que la menor siguiente después de SEG 1 es la `0.37.0` |
| Rótulos de la tabla y del KPI (§4.3, §4.5) | Columna «GMLam» y KPI «GMLam que piden» | Columna **«Línea · agrupación»** y KPI **«Líneas que piden»**. «GMLam» queda en el código y como encabezado de las hojas Flujo y Llegadas del Excel | En pantalla se lee mejor sin la sigla |
| Avisos (§4.10) | En un `AvisoPie` plegable debajo de la tabla | En un `<details>` **«Avisos del cálculo (N)»** debajo de la tabla; `descuadre_flujo` sigue arriba en ámbar | Mismo comportamiento con el elemento nativo, que ya se abre y cierra con teclado |
| Tabla sin agrupar (§4.5) | Solo decía que por encima de 300 filas los grupos arrancan plegados | Sin agrupación se pintan **300 filas con «Mostrar más»**. Se ordenan todas antes de cortar y el total suma todas las visibles | Sin grupos no hay nada que plegar, y pintar miles de filas traba el navegador. Ordenar después de cortar mostraba las 300 primeras sin orden real (hallazgo 4 de QA) |
| Gráfico «Sugerido por mes» (§4.4) | Desplazable solo en el celular | Dentro de un `ContenedorDesplazable` siempre que no quepa | Con muchos meses no cabía en su recuadro; la región desplazable lleva nombre y solo toma el foco si desborda, como las tablas del kit (hallazgo 5 de QA) |
| Columnas del panel (§4.6) | De k′+1 hasta min(hasta + 3, H), más los extra | De k′+1 hasta **hasta + 3**; las que pasan de H son los meses de venta extendida | Así siempre se ve la venta que usa el IMI del último mes de la ventana |
| Detalle de llegadas del panel (§4.6) | Filas expandibles dentro de la tabla del flujo | Se pide a `/api/flujo/llegadas` **solo al desplegar** «Llegadas registradas» y se muestra en una tabla aparte, **«Compras que llegan»**, por mes, con «N u de otras líneas» para el comprador | El panel abre sin esperar una segunda lectura, que solo se hace si alguien quiere ver las compras, y la tabla del flujo queda en una fila por concepto |
| `Modal` lateral (§4.6) | Unos 60 % del ancho en escritorio, pantalla completa en el celular | 100 % en el celular, **75 % en tableta** y 60 % desde 1024 px | Un escalón intermedio entre el celular y el escritorio; el `<dialog>`, el foco y Escape no cambian |
| `SUMIFS` de «Por agrupación» (§4.7) | Compara contra la celda con el nombre | Cruza por un **número de agrupación** escrito en una columna de Resumen | Ningún texto de datos entra en la fórmula ni en la comparación, y dos agrupaciones de nombre parecido no se mezclan |
| Trigger de inmutabilidad (§2.3) | `before update` más `before truncate` | El trigger por fila es **`before update or delete`**; el de `truncate` sigue aparte. La tabla rechaza `update`, `delete` y `truncate` | La ficha pedía rechazar `delete` en R25 y en el humo, pero el trigger de §2.3 no lo nombraba |
| `check` de `usuario_nombre` (§2.3) | `char_length <= 120` | **`between 1 and 120`** | Un autor vacío no tiene sentido; la función ya exigía el nombre |
| 400 del `PUT` (§3.4) | 400 `parametros_invalidos` | 400 `parametros_invalidos` con **«Los parámetros enviados no son válidos.»**, sin el texto de zod | El mensaje de zod salía en inglés (hallazgo 8 de QA) |
| Nota de los predeterminados (§3.3) | Viajaba a todos los roles; solo `usuario_nombre` se recortaba | La nota, en la vigente y en el historial, **solo viaja a quien ve autores**, y el diálogo muestra «Nota» y «Por» solo si llegan | Una nota libre puede nombrar a quien guardó (hallazgo H2 de seguridad, decidido por defecto) |
| Ventana del enlace (§3.2) | Fuera del horizonte se ajusta con aviso | Igual, y además: dentro del horizonte una ventana incoherente sigue siendo error, y los avisos de la URL se acumulan en vez de pisarse | Una URL vieja con varios parámetros malos perdía avisos (hallazgos 6 y 7 de QA) |

**Aparte.** La puerta de calidad de esta entrega encontró que los buscadores con espera (`useTextoDiferido`) no filtraban en Chromium por llamar a `setTimeout` como método de un objeto. Como afectaba a producción, el arreglo salió solo como `0.35.8 · Búsqueda` y esta rama lo incorporó por fusión.
