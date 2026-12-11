# M16 · Inicio: cobertura de líneas con IMI proyectado

> **Estado: construida.** T1 y T2 salen juntas como **`0.33.0 · M16`** (2026-12-11): la T1 en `57620b0` (cálculo, insumos, servicio y `GET /api/cobertura`) con los arreglos de seguridad en `619e695`, y la T2 (Inicio, `/acerca`, Excel y la hoja `cobertura` en el Excel de la Mesa) en el commit de cierre. Sin migración. La T3 (parámetros versionados) es condicional y no está construida. §11 va con los defectos (autorizado por Javier el 2026-12-11, de vacaciones); la pregunta 3 queda en «sí» con el recorte listo para pasar a «no» con una constante. Lo que se apartó de esta especificación está en §13 (puntos 1 a 21 de la T1, 22 a 29 de la T2). Decisiones 299 a 316 registradas en `docs/DECISIONES.md`. Falta el hito con Javier: sección **AR** de `docs/pruebas/cowork-checklist.md`.
>
> **`0.33.4 · M16` (2026-12-11), dos pedidos de Javier:** una sola escala de IMI de cuatro bandas para el indicador, la grilla, la leyenda y el Excel (< 2 Quiebre, 2–4 Bajo, 4–8 Sano, > 8 Exceso), y el bloque «Por comprador» en el indicador. Sin migración ni rutas nuevas. Esta ficha está editada en el sitio donde cambiaron las bandas (§2.1, §3.3, §4.3, §4.4, §4.6, §5.6, §5.8); el detalle y lo que se lee distinto en §6.1, en §14. Decisiones 477 a 479. Hito: sección **AT** del checklist.
>
> Historia de la ficha: especificación del `arquitecto` (opus), 2026-12-07; ajustada el mismo día con la revisión independiente del `arquitecto-revisor` y dos correcciones de Javier (Infantil va por subgénero; una sola proyección, la del Flujo, ficha 07k). Puesta al día el 2026-12-11 contra HEAD `2d577b2` (`0.32.7 · UX 8`), con 07k construida entera (E1 `0.27.0`, E3 `0.29.0`, E2a `0.31.0`, E2b `0.32.0`). Si Javier responde §11 distinto al volver, se corrige con un parche.
>
> - **Pedido de Javier (textual):** «la página de inicio debería ser esta». Adjuntó la especificación [`16-inicio-cobertura-lineas-spec-javier.md`](16-inicio-cobertura-lineas-spec-javier.md) (copiada sin cambios; en esta ficha, «la spec»), que replica la pestaña «Cobertura» de la Mesa de decisión GML 2027 del prototipo (Claudio). La spec no trae datos reales: el 120 000 de `inf27` es un parámetro.
> - **Correcciones de Javier del 2026-12-07 (mandan sobre la ficha y la revisión):** (A) «Infantil va con subgénero, esto ya lo habíamos definido»: §0.3 y §5.9. (B) Una sola proyección viva, en proceso constante, sin cerrar ni copiar (ficha `07k-proyeccion-continua.md`, construida): M16 lee **la misma proyección que el Flujo**, por su resolutor (§0.4).
> - **Número de módulo:** M16 (M15 es la última; M9a y M10, la PWA, siguen reservados). Commits `M16:`.
> - **Migración:** solo en la **T3, que es condicional** (§2.2, §10): se construye cuando Javier quiera mover el objetivo de Infantil o la banda sin publicar una versión. Marcador `0M16_parametros_cobertura`: toma la siguiente libre **por orden de cierre** (decisión 48). La última aplicada es la `0057` (07k E2b, deshacer); la T3 tomaría la **`0058` o una posterior**. Nunca se aplica una migración detrás de otra de número mayor. **La T1 y la T2 no tienen migración.**
> - **Versión propuesta:** T1 y T2 salen juntas como **`0.33.0 · M16`** (la siguiente menor libre sobre `0.32.7 · UX 8`; si otra tanda publica antes, la siguiente libre); la T3, la parche siguiente. Hito: sección **AR** de `docs/pruebas/cowork-checklist.md` (la AF es de 08i y la última escrita es la AQ, de UX 8).
> - **Láminas en producción:** el 2026-12-11 la mesa de `vector-two` tiene **212 láminas**, 571 filas en `lamina_gml` y 198 en `decisiones_lamina` (dato de quien encargó la puesta al día). La precondición «0 láminas» de la versión anterior ya no aplica; el aviso «sin láminas» (§4.2) se conserva solo como estado vacío. La verificación de forma de los datos (§12) queda **pendiente de correr con el MCP**: este agente no tuvo acceso a la base.
> - **Decisiones 299 a 316, registradas al cerrar** (§9; en `DECISIONES.md`, con los ajustes de §13). Texto original de la reserva: Verificado el 2026-12-11: ninguna está registrada en `docs/DECISIONES.md` (la última registrada es la **467**, UX 7) y siguen reservadas para esta ficha (nota de numeración de la entrada de la T3b de 08h, que saltó de la 298 a la 329; el solape 314 a 316 con 07k quedó sin efecto porque 07k cerró con la 334 a la 348 y la 373 a la 379). Se registran con esos números al construir. Ninguna cambia una decisión registrada.
> - **Cambios sin commitear de otro agente** en `src/components/compras/agrupadores/*` y en tres archivos de Compras (2026-12-11): M16 no toca ninguno ni depende de lo que agregan (§10.4).
> - Sin datos reales en pruebas: láminas «A» a «F», GML sintéticos, cifras inventadas (§6).

## 0. Punto de partida y mapeo de la spec a Vector2 (verificado en el árbol el 2026-12-11, HEAD `2d577b2`)

### 0.1 Qué muestra hoy Inicio

`src/app/(app)/page.tsx` (componente de servidor): saludo con el rol y, en este orden, cinco avisos que ya existen, cada uno solo para quien puede abrir su pantalla y sin ruido cuando no hay nada:

| Componente | Origen | Quién lo ve (condición en `page.tsx`) | Qué dice |
|---|---|---|---|
| `SaludVivaInicio` (`src/components/proyeccion/salud-inicio.tsx`) | 07k E1 y E3 | `puedeVerRuta(rol, "/planificacion/proyeccion")`: admin, planner, gerente | Título de la viva, sus chips de salud, «Abrir la proyección» y, con E3, la barra «Año nuevo» |
| `AvisoAprobaciones` (`src/components/compras/aviso-aprobaciones.tsx`) | 08h | todos | Compras que esperan mi aprobación como JPA o SA y las que esperan su OC |
| `AvisoSeguimiento` (`src/components/seguimiento/aviso-seguimiento.tsx`) | 07i | `puedeVerRuta(rol, "/planificacion/seguimiento")` | Desvíos sin revisar |
| `AccesoMesa` (`src/components/mesa/aviso-mesa.tsx`) | 07j E2 | `puedeVerRuta(rol, "/planificacion/mesa")` | «Mesa de decisión: *n* pendientes» |
| `AvisoLlegadasVencidas` (`src/components/compras/aviso-llegadas.tsx`) | 08e | `puedeCerrarLlegadas(rol)` (de `src/components/compras/agrupadores/vista-agrupadores.ts`; hoy es `puedeEditarMaestros`) | Llegadas vencidas sin confirmar |

Debajo, dos tarjetas con el estado de construcción de M0 a M6 (`MODULOS` y `MODULOS_FASE_2`, desactualizadas: no listan nada después de M6). M14 no avisa en Inicio. El informe de UX del 2026-12-07 (`docs/ux/informe-ux-2026-12-07.md`, hallazgo M1 y cambio de fondo 5) pide que Inicio muestre lo que cada rol tiene pendiente y que el estado de los módulos pase a un enlace «Acerca de»; UX 6 dejó ese cambio de fondo expresamente para M16.

### 0.2 Mapeo dato por dato

Una «línea» de la spec es una **lámina activa** de la mesa de 07j (`laminas` + `lamina_gml`), que agrupa uno o más GML. Casi todo existe; lo que falta se resuelve sin tocar `src/lib/flujo/` ni las cifras de la mesa.

| Dato de la spec | Qué existe en Vector2 (nombre real) | Cómo se usa (sin recalcular) | Qué falta |
|---|---|---|---|
| Línea, composición | `laminas` (slug, `genero_id` = subgénero en Infantil, `mundo_id` nulo en «Otras», `es_otras`, `version_composicion`) y `lamina_gml` (un GML en una sola lámina activa, `rol` `propio` / `mal_clasificado`) | `leerLaminas` / `leerVinculos` de `src/lib/mesa/consultas.ts` (único archivo que nombra las tablas de la mesa) | Nada |
| `genero`, `subgenero`, `mundo` | `grupoPantallaDe(codigo)` y `CODIGOS_INFANTIL` (`src/lib/mesa/laminas.ts`); `mezclaMundos(esOtras, gml)` (mismo archivo) | Género = grupo de pantalla; subgénero = nombre del género de la lámina en Infantil; mundo = el de la lámina, o **VARIOS** en «Otras» o si `mezclaMundos` da verdadero (los mal clasificados no cuentan) | Nada (§0.3) |
| Decisión por lámina | `decisiones_lamina` (solo inserción), leída por `leerEstadoLaminas` (RPC `mesa_estado_laminas`) con `aprobacion.d_cierre` / `d_siguiente` (`{ fuente, valor, tiendas, aperturas }`); `aprobacionVigente` y `estadoDesdeResumen` en `src/lib/mesa/decisiones.ts` | **«Aprobada» = estado `aprobada` o `aprobada_con_cambios`.** Una lámina **`desactualizada`** (su composición ya no es la aprobada, `mismaComposicion`) **no cuenta como aprobada**: la escritura de E2 la rechaza (`lamina_desactualizada`, `src/lib/mesa/escritura.ts`) y su cifra aprobada cubriría GML que ya no tiene o le faltarían los nuevos. Usa Claudio con el aviso `aprobacion_desactualizada` y queda fuera de «aprobado» en el ajuste de Infantil (§5.5). **Ojo:** el KPI «aprobadas» de `leerMesa` sí cuenta las desactualizadas; la ayuda de Inicio lo explica para que las dos cifras no parezcan contradecirse | Nada |
| Propuesta Claudio | `mesa_corridas` + `mesa_valores_tienda`; `Ctx.referencia` de `leerCtx` (la vigente o la última motor del año) | `LaminaResumenApi.cierre` / `.siguiente` (`CifrasAnioApi.claudio`: tiendas actuales **con los ajustes guardados**, sin aperturas) y `.aperturas` (`AperturaApi.final`), que arma `armarResumen` (privada, `src/lib/mesa/servicio.ts`) | Extraer `resumenesDeLaminas` de `leerMesa` con tres condiciones (§3.4) |
| Ajustes por tienda y Benavides R512 | Ajustes: `tiendas` de la última versión. Benavides: **apertura** (07j §5.2), nunca en `mesa_valores_tienda`; `AperturaApi.final = ajustado ?? vector2`, con `vector2` leído de la proyección **de la mesa** (`leerVector2`, RPC `mesa_vector2`); al aprobar queda en `d_siguiente.aperturas` | Sin decisión: `total_siguiente = claudio (con ajustes) + Σ aperturas.final`. Con decisión: `d_siguiente.valor`. Benavides siempre suma | Nada; `final = null` se toma 0 con el aviso `apertura_sin_valor` |
| `vendido_ene_nov_26` | `ValorTienda.real_corte` de `valoresDeCorrida(referencia.id)` (caché por id) y, como respaldo, `ventaPorAgrupacion(ctx, gmlIds)` (07i, con semáforo) | Σ `real_corte` de los GML de la lámina **en las tiendas del cierre** (`ctx.tiendas.tiendasPorAnio.cierre`, las mismas que suma `cifrasLamina` para el cierre) si `k'` de la referencia = `ctx.kPrimaHoy`; si no, `ventaPorAgrupacion` (tercera posición, a nivel GML y todas las tiendas: lo dice el aviso `corrida_desactualizada`) | Nada |
| `stock_ini` (cierre de `k'`, tiendas + CD) | `leerContextoStock(d, { hoy, kPrimaHoy, cargas, nombreGml })` (`src/lib/mesa/servicio-stock.ts`): `stockPorGml` = stock de **CD + tiendas activas** del cierre de `k'` (`leerStockFlujo` + `stockPorFila` + `stockDelFlujo`), sin negativos; caché de 60 s por `carga|hoy`, compartida con la mesa | **No por `contextoStockDe`** (`src/lib/mesa/servicio.ts`), que se traga los fallos y devuelve `listo(null)`: todo saldría con stock 0, todo «corto». Tampoco llamando a `leerContextoStock` con otro `nombreGml`: la caché es la misma y el primero que la llena pone los nombres que ve la mesa | Exportar `contextoStockEstricto(ctx)` (el cuerpo de hoy de `contextoStockSinProteger` sin convertir el fallo en `null`); `contextoStockDe` pasa a envolverla. Si falla o viene nulo: `503 stock_no_disponible`, sin cachear (§5.10) |
| `llegadas[13]` | El mismo contexto: `candidatasPorGml` (entregas **pendientes** de compras `ESTADOS_MESA = ["borrador", "confirmada", "recibida"]`, repartidas con `ingresosPorFila`, con `periodo`, `vencida` y `pendiente`) y `recepcionesPorGml` (con `periodo` de recepción) | §5.4. «Posible» se decide con el **mismo predicado que el Flujo**, `ESTADOS_COMPRA_POSIBLES` de `src/lib/flujo/tipos.ts` (hoy `["borrador"]`; las cuatro etapas previas a la OC de 08h son borradores), nunca con `CandidataLlegada.estado`, que es el estado **logístico** (`estimado`, `por_embarcar`…) | **`CandidataLlegada` no lleva el estado de la compra** (verificado): campo aditivo `estado_compra: EstadoCompra` en `src/lib/mesa/stock.ts`, que `cargar` llena con `cand.estado` (ya viene en `EntregaCandidata`). Sin tocar `src/lib/flujo/` |
| `curva[12]` 2027 | `proyeccionDeCompras(d, anio)` (`src/lib/proyeccion/viva.ts`) y `leerMesesDeAnio(d, proyeccionId, anio, gmlIds)` (`src/lib/proyeccion/consultas.ts`: `meses` de los registros activos de las filas activas, base y de tienda) | Curva de la lámina = Σ meses de sus GML ÷ total (§5.3), de la proyección que elige el resolutor con el `anio` del Flujo (§0.4) | Nada |
| Ajuste Infantil (`inf27`) | No existe | §5.5 | Parámetro (§2) |
| Parámetros | No existen para esta métrica (`flujo_parametros.imi_min/imi_max`, constantes `IMI_MIN`/`IMI_MAX` de `flujo/tipos.ts`, son del IMI del Flujo, §5.7) | Constantes; tabla versionada solo si Javier la pide (T3) | §2.2 |
| §9: Infantil sin subgénero | Ver §0.3 | Control con aviso y unidades (§5.9) | Nada; propuesta opcional para el maestro (§0.3) |
| §9: origen de las llegadas | `proveedor_nombre` está en `EntregaCandidata` del flujo (`src/lib/flujo/ingresos.ts`), **no** en `CandidataLlegada` de la mesa; la sección «Llegadas de …» del Flujo (decisión 296) tiene la columna Proveedor | Inicio no repite el detalle: el clic lleva al Flujo (§4.4). «Contrato» no existe en Vector2 | Pregunta 12 |
| §9: ene–mar 2028 aproximado | — | Se repiten los meses de calendario de `Y+1` (§5.2), con nota visible | Nada |
| §9: R512 sin stock inicial | Benavides abre en 2027 | Suma venta y no stock. Nota visible | Nada |
| «Mis GM» | `leerAsignacionesActivasDe(d, perfilId)` (`src/lib/responsables/consultas.ts`) y `esMia` (`src/lib/flujo/mio.ts`, puro) | Una lámina es «mía» si alguno de sus GML cae en una combinación género × mundo del usuario (§4.1) | Nada |

### 0.3 Infantil va por subgénero (corrección A de Javier)

**Cómo está definido.** Vector2 **no tiene un género «Infantil»**: los subgéneros infantiles son **géneros del maestro** (`generos`), confirmados con la consulta Q10 el 2026-12-02 (ficha 07j, S2): `JOVENCITOS`, `JOVENCITAS`, `NINOS`, `NINAS` y `BEBE`, además de `H`, `M` y `OTROS`. Por eso el subgénero vive **en el GML** (género × mundo × línea): todo GML infantil, toda fila de venta y stock de M5 y toda línea de compra (que siempre apunta a un GML) llevan su subgénero. La lámina lo hereda: `laminas.genero_id` es el subgénero y una lámina tiene **un solo** subgénero (decisión 184; ids `i-{subgénero}-{mundo}-{línea}`, decisión 217; un GML solo entra en una lámina de su género). El grupo de pantalla «Infantil» se deriva del código del género (`CODIGOS_INFANTIL` en `src/lib/mesa/laminas.ts`, verificado el 2026-12-11); `OTROS` no entra a la mesa (`grupoPantallaDe` devuelve `null`).

**Qué hace M16 con eso (como pide la spec §3 y §6).**

- La jerarquía de Infantil es **Infantil › subgénero · mundo › línea**: el subtotal es `subgénero · mundo` (p. ej. «NIÑAS · URBANO»), las líneas cuelgan del subgénero de su lámina y el Excel lleva la columna Subgénero. En el indicador, Infantil es la suma de sus cinco subgéneros.
- **La advertencia de la spec §9 se conserva como control**, no se da por resuelta. En Vector2, «Infantil sin subgénero» es una unidad que debería ser infantil y no cae en ninguno de los cinco subgéneros: hoy, llegadas o stock de GML del género `OTROS` (fuera de la mesa) o de GML sin lámina activa. Inicio calcula esas unidades en cada lectura y, si hay, muestra el aviso con las unidades de stock y de llegadas por mes, sin sumarlas a ninguna línea (§5.9). La decisión 219 retiró ese aviso de la mesa porque entonces nunca se disparaba; aquí vuelve como cuadre, porque la captura manual (08g) y el importador pueden crear compras en cualquier GML. Mientras Javier no responda la pregunta 10, el rótulo es «sin lámina» (`stock_sin_lamina` / `llegadas_sin_lamina`); si confirma que `OTROS` contiene mercadería infantil, pasa a `infantil_sin_subgenero`.
- **Lo que el maestro no tiene:** qué géneros forman «Infantil» está en código (`CODIGOS_INFANTIL`), no en el maestro. Un subgénero nuevo exigiría tocar el código. **Propuesta, no incluida en M16:** una columna `generos.grupo` (`hombre` / `mujer` / `infantil` / nula) en una migración de M1, editable en el árbol, que `grupoPantallaDe` leería en vez de la lista. Pregunta 11.

### 0.4 La proyección es la del Flujo (corrección B de Javier, ficha 07k construida)

El resolutor único existe: **`proyeccionDeCompras(d, anio)`** en `src/lib/proyeccion/viva.ts` (regla pura `elegirProyeccionDeCompras` en `viva-reglas.ts`; 07k §3.1, R13). Devuelve `{ proyeccion, fuente: "viva" | "foto_referencia" | "cerrada_transicion", cubre, revision, … }` o `404 sin_proyeccion`. Hoy elige la viva, «Proyección 2026–2027»; con un cálculo en curso o incompleto, su foto de referencia de `k'`.

**Cómo lo llama M16, igual que el Flujo** (`calcular` de `src/lib/flujo/servicio.ts`) y que M15 (`paresDelPlan` de `src/lib/precios-objetivo/consultas.ts`, el modelo a copiar):

```
huella  = leerHuellaBase(d)                                   // flujo_huella_base(), ≤ 0,15 s
k'      = hastaPorDefecto(huella.cargas.map(c => c.periodo), hoyLima())
plan    = planHorizonte(k', aniosDeCompras(huella))           // null → sin proyección
c       = proyeccionDeCompras(d, plan.anio)                   // 404 → sin proyección (no es un error de Inicio)
meses   = leerMesesDeAnio(d, c.proyeccion.id, año, gmlIds)    // para Y y para Y+1, en paralelo
```

- M16 usa `c.data.proyeccion` tal como viene y **no elige**: no llama a `leerCerradaDeAnio`, `destinosDeEscritura`, `proyeccionMirada`, `listarProyeccionesDb` ni `vivaDeLista` para elegir la proyección de la curva (prueba estática, C-12; la de 07k, `tests/proyeccion.viva.estatico.test.ts`, ya vigila `leerCerradaDeAnio`). Muestra `proyeccion.nombre` en la ayuda.
- **Lo que sigue saliendo de la mesa:** la cifra de Benavides sin ajuste (`AperturaApi.final`) la calcula la mesa con **su** proyección (`proyeccionMirada(ctx, null)` = el destino de escritura de 07k: la viva si su `anio_en_curso` es el año de la mesa). M16 la toma tal cual dentro de `resumenesDeLaminas` (es una cifra de la mesa). Hoy las dos son la viva. **Después del cambio de año (E3)**, si la viva pasa a 2027 mientras Inicio sigue mirando la mesa de 2026 (`anio_origen = "anterior"`, §5.1), la mesa de 2026 queda sin destino, `vector2` de las aperturas viene nulo y las láminas sin decisión de Infantil, Hombre y Mujer salen con el aviso `apertura_sin_valor` (Benavides en 0). Es correcto (la mesa de 2026 ya no decide Benavides) y está en los riesgos (§8).
- **Sin proyección** (`plan = null` o `404 sin_proyeccion`): curvas planas y aviso `proyeccion_ausente`; el tablero se sigue mostrando.
- **Caché:** la clave usa **`clavesCache(huella).proyeccion`** (`src/lib/flujo/huella.ts`), la misma parte de la huella con que el Flujo cachea la proyección: con viva, cubre su id, `revision` (que cambia con cada decisión; `updated_at` no basta, 07k §5.7), `calculando`, `calculo_incompleto` y la foto de referencia; sin viva, las cerradas.

### 0.5 Lo que esta ficha **no** cambia

Ningún archivo de `src/lib/flujo/` (`VERSION_METODO_FLUJO` está en 7; M16 no lo toca), ni `src/lib/proyeccion/`, las cifras y la pantalla de la mesa (salvo la hoja opcional en su Excel, §4.6), `venta_stock_vigente`, las compras ni `src/components/compras/agrupadores/*`. Los cambios fuera de `src/lib/cobertura/` son **cuatro, aditivos y con prueba**:

1. `resumenesDeLaminas` extraída de `leerMesa` en `src/lib/mesa/servicio.ts` (§3.4);
2. `contextoStockEstricto(ctx)` exportada en `src/lib/mesa/servicio.ts`, de la que pasa a colgar `contextoStockDe` (§0.2);
3. `estado_compra` en `CandidataLlegada` (`src/lib/mesa/stock.ts`), llenado en `cargar` de `src/lib/mesa/servicio-stock.ts` (§0.2);
4. `leerHuellaMesa(d)` en `src/lib/mesa/consultas.ts` para la clave de caché (§5.10).

## 1. Objetivo

Que la primera pantalla de Vector2 diga, por género › mundo › línea (en Infantil, por subgénero · mundo), **cuántos meses de venta cubre el stock proyectado al cierre de cada mes** desde el primer mes sin publicar hasta diciembre del año que decide la mesa (hoy, dic-26 a dic-27), con un indicador arriba que resuma qué parte de las líneas está corta, sana o sobrestockeada y qué parte llega con stock a fin de 2027. Se arma con lo decidido en la mesa (o la propuesta de Claudio donde no hay decisión vigente), el stock real publicado, las compras registradas y la proyección del Flujo, sin recalcular lo que otro módulo ya calcula. Los avisos que Inicio mostraba quedan arriba, en una franja de pendientes.

## 2. Modelo de datos

### 2.1 T1 y T2: sin tablas nuevas

Se calcula al leer (§5.10). Los parámetros viven en `COBERTURA_POR_DEFECTO` (`src/lib/cobertura/parametros.ts`) con los valores de la spec: banda sana 4–8 y, desde `0.33.4`, umbral de quiebre `banda_quiebre = 2` (§14), promedio de 3 meses, `objetivo_infantil = 120000` para 2027, llegadas por defecto `firmes_y_posibles`, `anio_mesa = null` (se deriva, §5.1). El mes de corte y el horizonte no son parámetros (§5.1).

### 2.2 T3 (condicional): `parametros_cobertura` (migración `0M16_parametros_cobertura`, previsiblemente la `0058` o posterior; solo inserción, versionada)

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
- Convenciones de `docs/PLAN.md` §3 y de `0035` a `0057`: idempotente, sin `drop`, `delete`, `truncate` ni `do $$`, cuerpos sin `--`; RLS activo **sin políticas**; `revoke all … from public, anon, authenticated`; `grant select, insert` a `service_role`; trigger de inmutabilidad por fila y por sentencia (`tg_parametros_cobertura_inmutable`) que solo admite poner `perfil_id` en nulo; entra en la lista de tablas de solo inserción de PLAN; última sentencia, el `insert` en `public.migraciones_aplicadas`.
- **Función** `guardar_parametros_cobertura(p_base_version int, p_parametros jsonb, p_actor jsonb)`, `plpgsql`, `security invoker`, `set search_path = ''`, `execute` solo para `service_role`: candado propio; vigente distinta de `p_base_version` → `{ ok: false, motivo: 'parametros_cambiaron', version }`; sin cambios → `{ ok: true, sin_cambios: true }`; si no, inserta `version + 1`. La API solo usa `.rpc(` (prueba estática como M15).
- Inocua para el código publicado. Se aplica con el MCP **en `vector-two`, nunca en `lukers-compras`**, antes del código de la T3, tras el humo (`scripts/humo-0M16.sql`, dos pasadas en local). Anotada en el registro único de `docs/PLAN.md` §5.

### 2.3 Diagrama

```
flujo_huella_base ─► leerHuellaBase ─► k' · planHorizonte(k', aniosDeCompras) · clavesCache(huella).proyeccion ─────────────────────┐
laminas · lamina_gml · decisiones_lamina · mesa_corridas ─► leerHuellaMesa ──────────────────────────────────────────────────────────┤ clave de caché
                                                                                                                                      │
leerCtx(Y) ─► resumenesDeLaminas(ctx, { grupo: null, soloCifras: true }) ─► cierre, total_siguiente, aperturas, estado, gml por lámina
            ─► valoresDeCorrida(referencia) ─► Σ real_corte (tiendas del cierre)   (o ventaPorAgrupacion si la corrida no es del k' de hoy)
            ─► contextoStockEstricto(ctx) ─► leerContextoStock (60 s, compartida con la mesa; falla → 503) ─► stock_ini, candidatas, recepciones
proyeccionDeCompras(d, plan.anio) (07k; la misma del Flujo) ─► leerMesesDeAnio(Y) ‖ leerMesesDeAnio(Y+1) ─► curva y reparto del resto de Y
COBERTURA_POR_DEFECTO (o parametros_cobertura, T3) ─┐
                                                    └► src/lib/cobertura/insumos.ts (puro, servidor) ─► LineaCoberturaApi[] + avisos
                                                       src/lib/cobertura/calculo.ts (puro, servidor y navegador) ─► end, avg, imi, agregados, indicador
                                                       ─► GET /api/cobertura (+ «mía» por usuario) ─► Inicio · Excel «cobertura»
```

## 3. Contratos de API

Convenciones de M1 a M15: `ok` / `errorConCodigo` / `errorConDetalle` / `leerCuerpo` de `src/lib/api/respuestas.ts`, zod 4 `strictObject`, respuesta `{ data }` o `{ error, codigo }`; cada handler empieza con su guard (`tests/api.guards.estatico.test.ts` y `tests/api.guards.roles.test.ts`); datos solo con `supabaseAdmin()` desde el servicio. Query con `leerConsultaDireccion` (`src/lib/direccion/rutas.ts`). Lecturas pesadas con el semáforo de la decisión 147 (`semaforoVenta`, `respuestaColaLlena` de `src/lib/direccion/semaforo.ts`: `503 lectura_lenta`).

### 3.1 Rutas

| Ruta | Método | Guard | Entrada (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/cobertura` | GET | `requireUser` (los cuatro roles, §4.1) | `coberturaQuerySchema = z.strictObject({})`: sin parámetros (un parámetro cualquiera da `400`) | `CoberturaApi` | `400`; `409 sin_mes` (de `leerCtx`); `503 stock_no_disponible` («No se pudo leer el stock y las llegadas. Vuelve a intentarlo.»: `contextoStockEstricto` falló o vino nulo; **no se cachea**); `503 lectura_lenta`; `500`. Sin láminas o sin corrida responde `200` con `estado` (§3.3). Sin proyección responde `200` con el aviso `proyeccion_ausente` |
| `/api/cobertura/parametros` (T3) | GET | `requireUser` | — | `{ vigente: ParametrosCoberturaApi, historial: ParametrosCoberturaApi[] /* 20 últimas */ }` | `500` |
| `/api/cobertura/parametros` (T3) | POST | `requirePlanner` (admin, planner, gerente de compras; decisión 275) | `guardarParametrosCoberturaSchema` | `{ vigente, sin_cambios }` (`200`; `201` si creó versión) | `400`; `409 parametros_cambiaron`; `500` |

### 3.2 Esquemas (`src/lib/cobertura/esquemas.ts`)

```ts
export const LLEGADAS_COBERTURA = ["firmes_y_posibles", "solo_firmes"] as const;

/** GET /api/cobertura: sin parámetros. El servidor manda las dos series de llegadas y el navegador elige (§5.4). */
export const coberturaQuerySchema = z.strictObject({});

/** POST /api/cobertura/parametros (T3; no se escribe en la T1). */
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
export type BandaImi = "quiebre" | "bajo" | "sano" | "exceso";   // desde 0.33.4 (§14); antes "corto" | "sano" | "sobrestock" y ClaseSemaforo "i0".."i3"
export type Serie = { firmes: number[]; posibles: number[] };   // largo = meses.length

export type ParametrosCoberturaApi = {
  version: number | null;                              // null mientras sea la constante
  banda_quiebre: number;                               // desde 0.33.4: < banda_quiebre = «Quiebre» (§14)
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
  subgenero_orden: number | null;                      // generos.orden, para ordenar los subtotales de Infantil
  mundo: string;                                       // "VARIOS" en «Otras» y con mundos mezclados
  mundo_id: string | null;                             // null en VARIOS
  es_otras: boolean;
  gml: { id: string; genero_id: string; mundo_id: string; linea_id: string; nombre: string; activo: boolean }[];  // solo rol «propio»
  mia: boolean;                                        // por usuario, después de la caché (§5.10)
  responsables: string[];                              // desde 0.33.4: ids de perfil de sus compradores, después de la caché (§14)
  stock_ini: number;
  llegadas: Serie;
  llegadas_vencidas: { firmes: number; posibles: number };   // parte de llegadas[0] que viene de meses ≤ k', por serie
  avisos: CodigoAvisoLinea[];
  // ── Cifras del plan: viajan para todos los roles (defecto de la pregunta 3); si Javier dice «no», el servidor las omite al comprador (§4.1) ──
  aprobada?: boolean;                                  // aprobación vigente y estado aprobada o aprobada_con_cambios
  estado?: EstadoLamina;                               // de src/lib/mesa/tipos-api.ts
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
  version_metodo: number;                              // VERSION_METODO_COBERTURA = 1
  estado: "ok" | "sin_laminas" | "sin_corrida";
  anio: number;                                        // Y
  anio_origen: "derivado" | "parametro" | "anterior";  // §5.1
  k_prima: string;                                     // aaaa-mm
  meses: string[];                                     // §5.1
  cobertura_hasta: string;                             // último mes de la grilla (rótulo de «cobertura completa»)
  parametros: ParametrosCoberturaApi;
  corrida: { id: string; k_prima: string; vigente: boolean } | null;
  proyeccion: { id: string; nombre: string } | null;   // la del Flujo (§0.4)
  mis_gm: boolean;                                     // el usuario tiene combinaciones (abre en «Mis GM»); por usuario
  responsables: { id: string; nombre: string }[];      // desde 0.33.4: los compradores de lineas[].responsables, por nombre (§14)
  infantil?: { objetivo: number; anio: number; aprobado: number; claudio_sin_decision: number; k: number | null; aplicado: boolean; motivo: "sin_objetivo" | "otro_anio" | "sin_claudio" | null };
  lineas: LineaCoberturaApi[];
  avisos: { codigo: CodigoAvisoCobertura; texto: string; unidades?: number; por_mes?: number[]; enlace?: string }[];
  calculado_at: string;
};

export type CodigoAvisoCobertura =
  | "corrida_desactualizada"           // corrida de referencia de un k' anterior: recalcular Claudio
  | "vencidas_firmes_al_primer_mes"    // compras con OC de meses ≤ k': cerrar o reprogramar (08e, «Por cerrar»)
  | "vencidas_posibles_al_primer_mes"  // compras sin OC con llegada esperada vencida: mover la fecha esperada (08h)
  | "infantil_sin_subgenero"           // §0.3 y §5.9 (solo si Javier confirma la pregunta 10)
  | "llegadas_sin_lamina" | "stock_sin_lamina"
  | "sin_reparto" | "sin_clave" | "llegadas_fuera"
  | "k_infantil_extremo"               // k fuera de [0,5; 2] o k = 0 (§5.5)
  | "anio_anterior" | "grilla_recortada"
  | "proyeccion_ausente";
```

**Qué calcula cada lado.** El servidor manda los insumos resueltos por línea (stock, llegadas por serie, venta, venta extra) y los avisos. `end`, `avg`, `imi`, agregados e indicador los calcula **la misma función pura** (`src/lib/cobertura/calculo.ts`, sin `server-only` ni imports de servidor) en el servidor (pruebas) y en el navegador (filtros, «Mis GM», interruptor de llegadas y Excel, sin volver a pedir nada). Tamaño máximo de la respuesta: 400 KB sin comprimir (con 212 láminas se estima en ~250 KB; se mide en `qa`).

### 3.4 Servicio (`src/lib/cobertura/servicio.ts`, `import "server-only"`)

`obtenerCobertura(usuario: { perfilId: string; rol: Rol }): Promise<Salida<CoberturaApi>>`, en este orden:

1. **Clave barata** (en paralelo): `leerHuellaBase(d)` y `leerHuellaMesa(d)` (§5.10). Con ellas, `k'` (`hastaPorDefecto`) y la clave del resultado. Si está en la caché de resultado, salta al paso 6.
2. **Año de la mesa** (§5.1): `leerCtx(undefined)` (`src/lib/mesa/servicio.ts`; da `kPrimaHoy`, `vigente`, `referencia`, tiendas, géneros, maestros); `Y = año(k')` si hay corrida vigente y al menos una aprobación vigente (lo dice `leerEstadoLaminas(d, { anio, lamina_ids: null })`); si no, `leerCtx(año(k') − 1)`. `409 sin_mes` si `leerCtx` lo da.
3. **En paralelo:**
   - **`resumenesDeLaminas(ctx, { grupo: null, soloCifras: true })`**, extraída de `leerMesa` (que pasa a llamarla con `{ grupo: q.grupo, proyeccion: q.proyeccion }`). Devuelve los `LaminaResumenApi` con sus vínculos y el estado de cada lámina. Condiciones del revisor, todas vigentes el 2026-12-11:
     1. Con `grupo = null`, **excluye las láminas cuyo género no tiene grupo de pantalla**: `armarResumen` sigue haciendo `grupo: genero?.grupo ?? "hombre"`, y una lámina de `OTROS` caería en Hombre. (`leerMesa` ya filtra por `grupo === q.grupo`, así que con un grupo no cambia nada.)
     2. Con `soloCifras`, **no lee** escrituras (`leerEscrituras`), plan de Luis (`leerPlanLuis`), grupos de GMLE (`leerGruposGmle`) ni los valores de la corrida de cada aprobación vigente: lee solo la corrida de referencia (`valoresDeCorrida`), el estado de las láminas y Vector2 de las aperturas (`leerVector2`, de la proyección de la mesa). Por eso, con `soloCifras`, el Claudio de una lámina aprobada o desactualizada sale de la **corrida de referencia** y no de la de su aprobación: es lo que M16 quiere (una desactualizada se trata como sin decisión, con el Claudio de hoy; una aprobada usa `d_siguiente.valor`).
     3. **Prueba de igualdad** (C-12) con las consultas simuladas (`vi.mock("@/lib/mesa/consultas")`, como `tests/mesa.stock-servicio.test.ts`): verificado el 2026-12-11, ninguna prueba ejercita `leerMesa` todavía, así que la extracción no se da por segura sin ella.
   - **Stock y llegadas:** `contextoStockEstricto(ctx)`; fallo o nulo → `503 stock_no_disponible` y nada en caché (C-15).
   - **Proyección:** `planHorizonte` + `proyeccionDeCompras` + `leerMesesDeAnio` de `Y` y de `Y+1` en paralelo (§0.4), cacheados por `clavesCache(huella).proyeccion|año` (dos entradas).
   - **Vendido:** Σ `real_corte` de `valoresDeCorrida(ctx.referencia.id)` en las tiendas del cierre, si `k'` de la referencia = `ctx.kPrimaHoy`; si no, `ventaPorAgrupacion(ctx, gmlIds)` (con su semáforo; si la cola está llena, `503 lectura_lenta`).
4. **Insumos puros** (`src/lib/cobertura/insumos.ts`): por lámina, `stock_ini`, llegadas por serie y mes, venta por mes, venta extra, curva, ajuste de Infantil, avisos y cuadres (§5.1 a §5.5 y §5.9).
5. **Caché** del resultado sin usuario (§5.10).
6. **Por usuario, fuera de la caché:** `leerAsignacionesActivasDe(d, perfilId)` (en paralelo con el paso 1) → `mia` de cada línea con `esMia` y `mis_gm`; si Javier responde «no» a la pregunta 3, se omiten los campos del plan al comprador (`recortarParaRol`, con la constante `COMPRADOR_VE_CIFRAS_PLAN = true` por defecto; la prueba cubre los dos valores).

`src/lib/cobertura/consultas.ts` será el único archivo que nombre `parametros_cobertura` (T3; prueba estática). En la T1 no existe.

## 4. Pantallas

Reutiliza el kit: `DataTable` (con `claseFila`, `encabezadoFijo` y `pie`, UX 5), `Alert`, `Badge`, `Card`, `Tabs`, `IntroPantalla` (decisión 465) para «¿Cómo se calcula?», `Ayuda` (decisión 466) para las definiciones de los encabezados, la utilidad `num` para las cifras (decisión 461), esqueletos de carga (UX 6) y `EnlaceBoton` (decisión 463).

### 4.1 Quién ve Inicio

| Rol | Franja de pendientes | Indicador y grilla | Clic en una línea | Parámetros |
|---|---|---|---|---|
| `admin` | Salud de la viva (con «Año nuevo»), aprobaciones, desvíos 07i, Mesa pendientes, llegadas vencidas | Todo, abre en «Todas» | Su lámina en la Mesa; icono «Llegadas» al Flujo | Ve y edita (T3) |
| `planner` | Ídem | Ídem | Ídem | Ve y edita (T3) |
| `gerente_compras` | Ídem (decisión 275) | Todo; abre en **«Mis GM»** si `mis_gm` | Ídem | Ve y edita (T3) |
| `comprador` | Aprobaciones (08h) y «Nueva compra» | Todas las líneas, abre en **«Mis GM»** si `mis_gm`; las cifras del plan según la pregunta 3 (defecto: sí) | Al Flujo | Solo lectura |

- **«Mis GM» es un filtro, no un permiso** (decisión 28; ficha 08 regla 9): una lámina es «mía» (`mia`) si alguno de sus GML propios tiene un género × mundo del que soy responsable.
- **Cifras del plan para el comprador (pregunta 3).** La **decisión 113** dice que el comprador **no ve Planificación** (la decisión 99, que le deja ver venta y stock del flujo, no se extiende a los datos de la proyección), y `GET /api/mesa` usa `requirePlanner`. Inicio mostraría al comprador la venta de la mesa por lámina. *Defecto con el que se construye:* sí la ve, porque el Flujo ya le muestra la venta proyectada de cada GML (decisión 99) y aquí van solo unidades por lámina, sin tiendas, soles ni costos. Si Javier dice que no, **el servidor** omite para ese rol `cierre`, `vendido`, `total_siguiente`, `aperturas`, `fuente`, `estado`, `aprobada` e `infantil` (la venta por mes sigue, porque sin ella no hay IMI, y es la misma información que el Flujo); la columna «Venta Mesa» y los chips «Aprobada» y «×k» no se pintan.
- **Comprador en «Todas» con una línea de GM ajeno:** el enlace al Flujo va **sin** `llegadas=` y rotulado «Ver en el Flujo (las llegadas las ve su responsable)», porque la sección de llegadas del Flujo oculta las de GM ajenos (decisión 297). El predicado es `veSoloSusGmEnLlegadas(rol)` de `src/lib/auth/roles.ts`, no una comparación de rol.

### 4.2 Orden de la página (`src/app/(app)/page.tsx`)

1. **Cabecera:** «Hola, *nombre*» y el rol en una línea (sin la frase «Vector2 se está construyendo módulo por módulo…»).
2. **Salud de la viva** (`SaludVivaInicio`, sin cambios, con su misma condición): es estado, no un pendiente, y queda arriba en una línea.
3. **Franja «Pendientes»** (informe de UX, M1): `AvisoAprobaciones`, `AvisoSeguimiento`, `AccesoMesa` y `AvisoLlegadasVencidas` **con sus mismas condiciones de rol y sin tocar sus componentes**, en una columna compacta; al final, «Nueva compra» (`EnlaceBoton` a `/compras/registro?nueva=1`, los cuatro roles). Sin pendientes, solo queda «Nueva compra». Se pinta en el servidor y no espera al tablero. `puedeCerrarLlegadas` se sigue importando de donde está hoy, sin modificar `vista-agrupadores.ts` (§10.4).
4. **Cobertura de líneas** (§4.3, §4.4): componente cliente `src/components/inicio/cobertura.tsx` que pide `GET /api/cobertura` con esqueleto de carga y «Reintentar» ante `503` o fallo de red. **Sin láminas** (`estado = "sin_laminas"`): no se pinta el tablero; en su lugar, un `Alert` «La mesa de decisión aún no tiene láminas: la cobertura de líneas aparece cuando existan» con, para quien puede abrir la Mesa, el enlace a ella.
5. **El estado de los módulos** pasa a **`/acerca`** («Acerca de Vector2», `src/app/(app)/acerca/page.tsx`, con `MODULOS` y `MODULOS_FASE_2` tal cual), enlazado desde la versión al pie del menú (`src/components/layout/sidebar.tsx`, la línea `v{APP_VERSION}`). Para que `puedeVerRuta` la admita sin casos especiales, entra en la sección General de `NAV_SECTIONS` como `{ href: "/acerca", label: "Acerca de Vector2", enMenu: false }` (decisión 416: cuenta para el guard, no se pinta en el menú).

Los pendientes nuevos del informe de UX para comprador y gerente quedan fuera (§7); la franja queda lista para sumarlos.

### 4.3 Vista 1: indicador resumen (spec §5)

- **Título:** «Cobertura de líneas · IMI a 3 meses». Debajo, `IntroPantalla` con la primera frase visible y «¿Cómo se calcula?» plegado: fórmula, corte («Stock real de tiendas y CD al cierre de *nov-26*»), qué llegadas cuentan, ene–mar 2028 = ene–mar 2027, Benavides suma venta y no stock, la proyección usada («la del Flujo: *nombre*»), que una lámina desactualizada no cuenta como aprobada (aunque el KPI de la Mesa la cuente) y, si aplica, el ajuste de Infantil con sus cifras.
- **Controles:** selector «Indicador de IMI al cierre de [mes]» (por defecto el primer mes de la grilla); chips «Mis GM» / «Todas» (si `mis_gm`); interruptor «Incluir compras sin OC», que recalcula en el navegador; «Descargar Excel»; «Parámetros» (T3, `requirePlanner`).
- **Tabla** (`DataTable`): filas Total, el bloque **«Por comprador»** (desde `0.33.4`, §14) y, debajo de «Por género», Hombre, Mujer, Infantil; columnas Líneas · % líneas «Quiebre < 2» · «Bajo 2–4» · «Sano 4–8» · «Exceso > 8» · los mismos cuatro en % ponderado por venta · Cobertura completa hasta *dic-27* % líneas · % venta. Cada encabezado de banda lleva su muestra de color, su nombre y su rango. Un decimal. Colores de las cifras: quiebre y exceso `text-quiebre`, bajo `text-alerta` (`aviso` no llega a AA sobre el fondo gris de la fila Total), sano `text-exito`. Sin líneas con IMI: «—». *Hasta `0.33.3`: tres bandas, < 4 / 4–8 / > 8.*
- **Celular (375 px):** una tarjeta por fila con la barra apilada de cuatro tramos (el exceso, rayado) y una tabla corta banda × (% líneas, % venta), con el nombre y el rango de cada banda siempre a la vista, más la cobertura completa; los títulos «Por comprador» y «Por género» separan las tarjetas.

### 4.4 Vista 2: grilla de cobertura (spec §6)

- **Filtros en la URL de Inicio** (`?genero=hombre&mundo=<id>&q=…&mes=2026-12&mio=1`): género (Hombre, Mujer, Infantil); mundo (en Infantil, `subgénero · mundo`); búsqueda por texto (regla de `coincideBusqueda` de `src/lib/mesa/laminas.ts`); «Quitar filtros». `mio` con los mismos tres estados que Compras (`1`, `0`, ausente = el defecto por `mis_gm`).
- **Jerarquía en una sola tabla** (`DataTable` con `claseFila`; no `TablaAgrupada`, que no alinea las 13 columnas entre grupos): fila **Total** del género o del filtro; filas **subtotal** por mundo (en Infantil, **por subgénero · mundo**, ordenadas por `subgenero_orden` y luego por venta), plegables, abiertas si el filtro deja ≤ 40 líneas; **líneas** de mayor a menor venta de la grilla.
- **Columnas:** Línea (fija; chip «Aprobada», chip «×0,70» si se escaló, punto de aviso con su texto) · Stock cierre *nov* · Llega *dic-26 a dic-27* (detalle: «Firmes 1 200 u · sin OC 800 u · de meses vencidos: 100 u con OC, 50 u sin OC») · Venta Mesa · 13 columnas de IMI. Encabezado y primera columna fijos (`encabezadoFijo`, UX 5).
- **Celda de IMI:** una decimal; «99+» si el redondeado es ≥ 99; «sin venta» si es ∞; «—» si es nulo. Tooltip: «*dic-26*: stock fin de mes *900* u · venta prom. 3 meses siguientes *500* u». Color por banda sobre el valor redondeado (§5.6), la misma escala del indicador desde `0.33.4` (§14; `CLASE_BANDA` de `vista-cobertura.ts`):

| Banda | Rango (con 2/4/8) | Estilo |
|---|---|---|
| Quiebre | < `banda_quiebre` (< 2) | `bg-quiebre-suave text-quiebre` (rojo) |
| Bajo | `banda_quiebre` a < `banda_min` (2 a < 4) | `bg-aviso-suave text-aviso` (naranja) |
| Sano | `banda_min` a `banda_max`, incluidos (4 a 8) | `bg-exito-suave text-exito` (verde) |
| Exceso | > `banda_max` (> 8) o «sin venta» | rosa del quiebre con rayas blancas finas a 135° y texto `text-quiebre` (rojo rayado) |
| — | nulo | sin color |

La leyenda bajo la grilla dice el nombre y el rango de cada banda («Quiebre (< 2)», «Bajo (2 a < 4)», «Sano (4 a 8)», «Exceso (> 8 o sin venta)»), con su definición en `Ayuda`. *Hasta `0.33.3`:* semáforo propio, `i0` rojo < 1, `i1` ámbar de 1 a < 4, `i2` verde, `i3` azul > 8.

- **Clic en la línea:** para admin, planner y gerente, el título abre su lámina en la Mesa (`/planificacion/mesa?grupo=<grupo>&lamina=<id>`, que `leerFiltrosUrl` de `src/app/(app)/planificacion/mesa/vista.ts` entiende) y el icono «Llegadas» abre el Flujo; para el comprador, el título abre el Flujo. **Destino en el Flujo** (contrato de URL por id de UX 3, armado con `consultaFlujo` de `src/components/compras/vista-flujo.ts`): con un GML, `/compras/flujo?genero=<id>&mundo=<id>&linea=<id>&llegadas=linea:<gml_id>` (formato que acepta `esGrupoLlegadas`; sin `llegadas=` en la excepción de §4.1); con varios GML, el Flujo filtrado por género (y mundo si la lámina tiene uno).
- **Vacíos:** `sin_corrida` → `Alert` «La mesa de *2026* no tiene corrida de Claudio: las láminas sin decisión no tienen venta.» y «—» en las líneas sin plan; filtro sin resultados → «Ninguna línea con este filtro».
- **Avisos generales** plegados bajo el título, con unidades y enlace: vencidas con OC → Viajes y embarques › Por cerrar (solo a quien puede cerrar); vencidas sin OC → «mueve la fecha esperada de la compra» (al Registro, filtrado); Infantil sin subgénero o sin lámina; `k` extremo; grilla recortada.

### 4.5 Parámetros (T3)

Modal «Parámetros de cobertura»: banda, meses del promedio, objetivo de Infantil y su año, año de la mesa (vacío = derivado), llegadas por defecto y nota obligatoria; versión vigente, autor, fecha e historial. Validaciones iguales a zod. Comprador: solo lectura.

### 4.6 Excel (spec §7)

«Descargar Excel» arma en el navegador (SheetJS bajo demanda con `descargarLibro`, como la Mesa; celdas de texto con `celdaSegura` de `src/lib/mesa/excel.ts`) `Cobertura <aaaa-mm-dd>.xlsx`, con las hojas que da la función pura `hojasCobertura(api, opciones)` de `src/lib/cobertura/excel.ts`:

- hoja **`cobertura`**, una fila por línea, **todas las líneas** (los filtros de pantalla no recortan): Género · Subgénero · Mundo · Línea · Stock cierre *nov-26* · Llega *dic-26 a dic-27* · Venta Mesa *dic-26 a dic-27* · `IMI <mes>` × meses (número redondeado a un decimal, sin tope de 99; «sin venta»; vacío si es nulo); llegadas según el interruptor;
- hoja **`indicador`** del mes elegido (desde `0.33.4`, cuatro bandas y las filas «Comprador · *nombre*» entre Total y los géneros, §14); hoja **`parametros`** (versión, las bandas, promedio, objetivo de Infantil, llegadas, `k'`, `Y` y su origen, corrida, proyección del Flujo, fecha y hora).
- Para el comprador, si la pregunta 3 dice «no», sin la columna «Venta Mesa».

Además (pregunta 8, defecto sí): la hoja `cobertura` en el Excel de la Mesa. El libro de la Mesa se arma en el navegador desde `GET /api/mesa/exportar` (`hojasMesa`); la descarga de la Mesa pide también `GET /api/cobertura` y agrega la hoja con la misma `hojasCobertura`. Sin cambios en `servicio-exportar.ts`.

## 5. Reglas de negocio (cada una con su prueba en `tests/cobertura.*.test.ts`)

### 5.1 Corte, año de la mesa y horizonte (R-1)

- **Corte** = `k'` (último mes publicado, `hastaPorDefecto`, decisión 182).
- **Año de la mesa `Y`:** si `anio_mesa` (parámetro) no es nulo, ese (`anio_origen = "parametro"`). Si no, `Y = año(k')` **solo si** la mesa de ese año tiene una **corrida vigente** (motor, `k'` de hoy) **y al menos una aprobación vigente**; si no, `año(k') − 1` (`anio_origen = "anterior"`, aviso `anio_anterior` si `año(k') − 1 ≠ año(k')`). *Por qué:* una corrida exploratoria al publicar enero no debe mover el tablero al año siguiente con todo en «sin plan».
- **Horizonte** = `k'+1 … dic(Y+1)`, con **tope de 15 columnas**: si fueran más, la grilla se corta en `k'+13` (13 columnas), `cobertura_hasta` lo dice y sale el aviso `grilla_recortada`. Caso actual: `k' = nov-26`, `Y = 2026` → `dic-26 … dic-27`, 13 columnas, como la spec. `k' = oct-26` → 14; `k' = dic-26` → 12; `k' = 2027-01` con `Y = 2026` → 11 (feb-27 a dic-27); `k' = 2027-01` con `Y = 2027` → serían 23, se recortan a 13 (feb-27 a feb-28). El largo final lo confirma Javier (pregunta 6).
- Horizonte vacío (`k' ≥ dic(Y+1)`) → `estado = "sin_corrida"`.

### 5.2 Venta por mes de una línea (R-2)

Con `R` = meses de la grilla en `Y` y `S` = meses en `Y+1`:

- `resto_Y = max(0, cierre − vendido)`, repartido en `R` en proporción a los **meses de `Y` de la misma proyección** (Σ de las filas de los GML de la lámina, normalizado sobre `R`); si suman 0, con la curva de `Y+1` de esos meses de calendario; si también, en partes iguales. Los meses de `Y` salen de `leerMesesDeAnio(…, Y, …)` de la misma proyección; con `cubre = "siguiente"` (`k'` = diciembre) `R` está vacío y no se leen. Con un solo mes en `R` (hoy, dic-26): `venta[dic-26] = max(0, cierre_26 − vendido_ene_nov_26)`, la spec.
- `venta[m] = total_siguiente × curva[mes de calendario]` para `m ∈ S`.
- `venta_extra` = la venta del mismo mes de calendario de `Y+1` (ene–mar 2028 = ene–mar 2027).
- Sin plan, la parte correspondiente es 0 y la línea lleva `sin_plan`. Nada se redondea.
- **`vendido` en las mismas tiendas que el cierre:** Σ `real_corte` solo de `ctx.tiendas.tiendasPorAnio.cierre` (las que suma `cifrasLamina` para el cierre de Claudio y las que cubre el cierre aprobado). Si se sumaran todas, una tienda cerrada en el año inflaría `vendido` y achicaría `resto_Y`. El respaldo `ventaPorAgrupacion` es a nivel GML y de todas las tiendas: con él la línea lleva el aviso general `corrida_desactualizada`, que ya pide recalcular Claudio.

### 5.3 Curva de `Y+1` (R-3)

`curva[mes] = Σ meses de Y+1 de todas las filas de los GML de la lámina ÷ su total`, de la **proyección del Flujo** (§0.4). Sin filas con total > 0: la del subtotal (mismo género o subgénero y mundo; `curva_de_grupo`); si tampoco, 1/12 (`curva_plana`). Sin proyección del Flujo: todas planas y `proyeccion_ausente`. Suma 1.

### 5.4 Llegadas por mes (R-4)

Del contexto de stock de la mesa (borrador, confirmada, recibida), por GML de la lámina:

- **Entrega pendiente:** con `periodo ≤ k'` (vencida), suma en el **primer mes** y en `llegadas_vencidas` **de su serie**; dentro del horizonte, en su mes; después del horizonte, no entra (`llegadas_fuera`).
- **Recepción** con `recibida_periodo > k'`: suma en su mes (el stock publicado aún no la trae, como el flujo). Con `≤ k'`: nada.
- **Cierre de 08e** (recepción dirigida en un mes `≤ k'`): nada, y la entrega deja de estar pendiente. Coherente con la **decisión 262**: recibir o cerrar no mueve el stock real, solo sale de «por recibir».
- **Serie:** posible si `estado_compra` de la candidata está en **`ESTADOS_COMPRA_POSIBLES`** (`src/lib/flujo/tipos.ts`, el predicado del Flujo; hoy `["borrador"]`); firme si no. Las cuatro etapas previas a la OC de 08h (negociación, propuesta, aprobación JPA y aprobación SA) son borradores; desestimada pasa a cancelada y no se lee (decisión 283). Las recepciones son siempre firmes. Nunca se decide con `CandidataLlegada.estado` (logístico: `estimado`, `por_embarcar`…).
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

- `end = 0` con `avg > 0` → IMI 0,0, quiebre.
- **Banda y «99+» sobre el valor redondeado a un decimal** (mitad hacia arriba, tolerancia 1e-9): 1,99 → «2,0» bajo; 3,96 → «4,0» sano; 8,01 y 8,04 → «8,0» sano; 8,05 → «8,1» exceso.
- Banda (`bandaDe`, una sola escala para el indicador, la grilla, la leyenda y el Excel desde `0.33.4`, §14): `quiebre` < `banda_quiebre`; `bajo` de `banda_quiebre` (incluido) a < `banda_min`; `sano` entre `banda_min` y `banda_max`, incluidos; `exceso` > `banda_max` o ∞. *Hasta `0.33.3`:* tres bandas (`corto`, `sano`, `sobrestock`) en el indicador y un semáforo aparte en la grilla (`i0` < 1, fijo; `i1`; `i2`; `i3`).

### 5.7 Nombre de la métrica (R-7)

Vector2 ya tiene el **IMI del Flujo** (stock ÷ promedio de los **doce** meses siguientes, con la banda de `flujo_parametros`) y la **cobertura de la mesa** (stock + llegadas ÷ venta mensual media de `Y+1`). Esta se llama siempre **«IMI a 3 meses»**, con banda propia; la ayuda dice en qué se diferencia del Flujo.

### 5.8 Agregados e indicador (R-8)

- **Subtotales y totales:** `IMI[i] = imi(Σ end[i], Σ avg[i])`. **Nunca se promedian IMI.** Stock, llegadas y venta del subtotal son sumas.
- **Indicador** del mes `i` (Total, Hombre, Mujer, Infantil; respeta «Mis GM» y el interruptor): Líneas = IMI no nulo; % por banda (las cuatro de §5.6) = conteo ÷ Líneas (∞ en exceso); % ponderado = Σ `venta_Y+1` de la banda ÷ Σ `venta_Y+1` de las líneas con IMI (divisor 0 → «—»); cobertura completa = líneas con `venta_Y+1 > 0` **y** `end > 0` en toda la grilla ÷ líneas con `venta_Y+1 > 0` (el numerador se limita al divisor), y su versión ponderada. Total = Hombre + Mujer + Infantil (líneas, no porcentajes).
- **Por comprador** (desde `0.33.4`, §14): la misma fila, con la misma aritmética que el Total, sobre las líneas de cada comprador. Una línea con dos compradores entra en las dos filas; el Total la cuenta una vez.

### 5.9 Universo de líneas, Infantil por subgénero y cuadres (R-9)

- Entran las láminas **activas con grupo de pantalla** (H, M y los cinco subgéneros infantiles) y al menos un GML. Un GML desactivado suma su stock y sus llegadas, con `gml_inactivo`.
- **Infantil por subgénero:** cada lámina infantil pertenece a un solo subgénero (`genero_id`); el subtotal es `subgénero · mundo`; ninguna lámina infantil cae en Hombre ni en Mujer (prueba con una lámina de `OTROS`, que se excluye).
- **Infantil sin subgénero** (§0.3): stock y llegadas de GML de `OTROS` o sin lámina activa se suman aparte, con unidades por mes (`por_mes`), sin sumarse a ninguna línea. Con el defecto de la pregunta 10 van como `stock_sin_lamina` / `llegadas_sin_lamina`; `infantil_sin_subgenero` se usa para `OTROS` solo si Javier confirma que contiene mercadería infantil.
- **Cuadre de stock:** Σ `stock_ini` + stock sin lámina (incluido `OTROS`) + `sin_clave.stock` = stock de CD + tiendas activas de `k'` del contexto.
- **Cuadre de llegadas**, por serie: Σ llegadas de la grilla + sin lámina + `llegadas_fuera` = pendiente del contexto con periodo `> k'` o vencido + recepciones con `recibida_periodo > k'`.

### 5.10 Rendimiento y caché (R-10)

- **Se calcula al leer**, sin tabla de resultados ni `VERSION_METODO_FLUJO`. Las piezas pesadas ya tienen caché: contexto de stock de la mesa (60 s por `carga|hoy`, compartido con la mesa), valores de corrida (por id), venta por agrupación (por huella). M16 suma **`leerMesesDeAnio` cacheada por `clavesCache(huella).proyeccion|año`** (`CacheDireccion`, dos entradas).
- **`leerHuellaMesa(d)`** (nueva, `src/lib/mesa/consultas.ts`, cuatro lecturas mínimas en paralelo): `id` y `created_at` de la última fila de `decisiones_lamina` (solo inserción: cualquier decisión nueva la cambia), y `updated_at` máximo y conteo de `laminas`, `lamina_gml` y `mesa_corridas` (`order(updated_at desc).limit(1)` y `count: "exact", head: true`). Tablas chicas (cientos de filas): ≤ 50 ms en total.
- **Caché del resultado sin usuario** (`CacheDireccion`, TTL 5 min, el de serie): clave = `VERSION_METODO_COBERTURA` · las partes de `clavesCache(huella)` que gobiernan lo que M16 lee (todas salvo `parametros`, que es de `flujo_parametros`: `proyeccion`, `cargas`, `compras`, `repartos`, `reglas`, `config`, `stock`) · `leerHuellaMesa` · versión de parámetros (o `"constante"`) · día de Lima. Sin el interruptor de llegadas (§3.2) y **sin nada del usuario**. **Un fallo nunca se guarda** (`CacheDireccion` ya no guarda errores ni `null`), y un contexto de stock nulo es un fallo (C-15). `mia`, `mis_gm` y la omisión de cifras por rol se aplican después (paso 6 de §3.4).
- **Presupuesto** (servidor, sin red del navegador):

| Pieza | Frío | Con caché |
|---|---|---|
| `leerHuellaBase` ‖ `leerHuellaMesa` ‖ `leerAsignacionesActivasDe` | ≤ 0,2 s | ≤ 0,2 s (no se cachean: son la clave) |
| `leerCtx` (+ `leerEstadoLaminas` para decidir `Y`) | ≤ 0,6 s | — |
| `resumenesDeLaminas(soloCifras)`: láminas, vínculos, estado, `valoresDeCorrida(referencia)`, `leerVector2` | ≤ 1,5 s | — |
| ‖ `contextoStockEstricto` | ≤ 1,5 s | 0 si la mesa lo leyó en el último minuto |
| ‖ `proyeccionDeCompras` + 2 × `leerMesesDeAnio` | ≤ 1,2 s | 0 |
| Insumos y cálculo puros (212 láminas, 13 meses) | ≤ 50 ms | — |
| **Total `GET /api/cobertura`** | **≤ 4 s** | **≤ 300 ms** |

  Se mide en `qa` con 300 láminas y 600 GML sintéticos y, además, **en producción** (solo lectura: un `GET` con sesión en Railway, en frío tras el despliegue y en caliente), porque desde el 2026-12-11 hay 212 láminas reales. La T1 deja la medición por pieza en el encabezado `Server-Timing` de la respuesta (solo nombres y milisegundos, sin datos). Si el frío pasa de 4 s, el primer candidato es `leerMesesDeAnio` (pagina de a 1 000 filas base **y de tienda**): leer solo los `gmlIds` de las láminas activas (no `null`) y, si no basta, una consulta propia de los dos años en una sola pasada en `src/lib/proyeccion/consultas.ts`, con su prueba. Inicio no espera al tablero.

### 5.11 Invariantes de los parámetros (T3, R-11)

Solo inserción (trigger, humo); vigente = versión máxima; `base_version` vieja → `409`; sin cambios no crea versión; banda máxima > mínima; objetivo y año juntos; solo `.rpc(`; desde la T3, `COBERTURA_POR_DEFECTO` solo en `tests/`.

### 5.12 Seguridad (R-12)

`GET` con `requireUser`, `POST` con `requirePlanner`. La respuesta no lleva costos, soles, precios ni cifras por tienda. **No se apoya en la decisión 113 como permiso:** la 113 dice lo contrario (el comprador no ve Planificación ni datos de la proyección); que el comprador vea la venta de la mesa por lámina es una excepción que Javier decide (pregunta 3), y si dice que no, el servidor omite esos campos (§4.1). La caché no guarda nada por usuario.

## 6. Criterios de aceptación / hito de prueba

### 6.1 Casos sintéticos (`tests/cobertura.fixture.ts`; cifras inventadas)

Banda 4–8, promedio 3, `k' = 2026-11`, `Y = 2026`, grilla dic-26 … dic-27.

> **Desde `0.33.4`** las clases `i0` a `i3` y las bandas `corto` / `sobrestock` de estas tablas ya no existen. Con las cuatro bandas (umbral de quiebre 2), A queda quiebre, quiebre, quiebre, bajo (3,0), bajo (2,0), quiebre (1,0) y quiebre; B «sin venta» es exceso (rojo rayado, no azul); en E, 5,5 y 6,4 son sano, 10,0 y 9,0 exceso, y 0,9, 0,3 y 0,0 quiebre; en C-5, 0,95 → «1,0» es quiebre. Las pruebas (`tests/cobertura.calculo.test.ts`, C-6 nueva) usan estas lecturas; la tabla se deja como se especificó.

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

**Criterios** (marcados: cubiertos por `tests/cobertura.*.test.ts`, `tests/api.guards.roles.test.ts` y `tests/mesa.stock-servicio.test.ts`, 144 pruebas de M16 en verde al cerrar; los números decimales de la pantalla van con punto, punto 22 de §13):

- [x] **C-1 Cálculo:** A a E dan exactamente las tablas (incluidos el 0 de feb-27 y el 1 500 de mar-27 de A).
- [x] **C-2 ∞ y nulo:** B «sin venta» en azul y en > 8; C «—» y fuera de «Líneas».
- [x] **C-3 Agregado:** A y D en un mundo → dic-26 `END = 2 100`, `AVG = 720`, IMI **2,9** (no 3,6).
- [x] **C-4 Indicador dic-26** con A a E: Líneas 4; < 4 25,0, sano 25,0, > 8 50,0; ponderado (divisor 8 400) 71,4 · 14,3 · 14,3; cobertura completa 33,3 % de líneas y 14,3 % de venta.
- [x] **C-5 Redondeo:** 3,96 → «4,0» sano; 8,04 → «8,0» sano; 8,05 → «8,1» sobrestock; 0,95 → «1,0» `i1`; 98,96 → «99+».
- [x] **C-6 Infantil:** objetivo 120 000 (2027); aprobado 50 000; Claudio sin decisión 100 000 → `k = 0,70`, una lámina de 10 000 pasa a 7 000 con «×0,70». Aprobado 130 000 → `k = 0` y aviso `k_infantil_extremo`. Claudio 40 000 con objetivo 120 000 y aprobado 0 → `k = 3` y el mismo aviso. Claudio 0 → `sin_claudio`. Objetivo de 2027 con `Y+1 = 2028` → `otro_anio`.
- [x] **C-7 Llegadas:** firme vencida de oct-26 → dic-26 y `vencidas.firmes`, aviso «Por cerrar»; borrador vencido (cualquier etapa previa a la OC) → dic-26 en la serie posible, `vencidas.posibles` y aviso «mueve la fecha esperada»; recepción `recibida_periodo = 2026-12` → dic-26 en firmes; cierre de 08e → nada; entrega de ene-28 → fuera; cancelada → nunca. La serie sale de `estado_compra` con `ESTADOS_COMPRA_POSIBLES` (prueba estática: `insumos.ts`, `calculo.ts` y `servicio.ts` de `src/lib/cobertura/` no comparan con `"estimado"` ni con `"borrador"` y sí importan `ESTADOS_COMPRA_POSIBLES`). `CandidataLlegada.estado_compra` llega lleno desde `cargar` (prueba en `tests/mesa.stock-servicio.test.ts`, que ya simula sus lecturas).
- [x] **C-8 Resto de `Y` con dos meses:** `k' = 2026-10`, `cierre = 5 000`, `vendido = 4 000`, meses de 2026 de la proyección nov 100 · dic 300 → nov-26 250, dic-26 750; 14 columnas.
- [x] **C-9 Año de la mesa:** `k' = 2027-01`, sin corrida vigente de 2027 → `Y = 2026`, `anio_anterior`, grilla feb-27 … dic-27 (11). **C-9b:** con corrida vigente de 2027 pero sin aprobaciones → sigue `Y = 2026`; con corrida vigente y una aprobación → `Y = 2027`, 23 columnas recortadas a 13 (feb-27 … feb-28), `grilla_recortada`; con `anio_mesa = 2026` → `Y = 2026` siempre.
- [x] **C-10 Mundo VARIOS:** «Otras» y una lámina con GML propios de dos mundos van a VARIOS; un `mal_clasificado` no la vuelve VARIOS. **C-10b Subgénero:** dos láminas de «NIÑAS · URBANO» y una de «NIÑOS · URBANO» dan dos subtotales distintos; una lámina de `OTROS` no aparece en ningún grupo y su stock sale en el aviso.
- [x] **C-11 Cuadres** de §5.9, por serie; y `vendido` suma solo las tiendas del cierre (con una tienda cerrada en el año y venta en ella, `resto_Y` no cambia).
- [x] **C-12 Sin cambios fuera:** ningún archivo de `src/lib/flujo/` ni de `src/lib/proyeccion/` cambia (prueba sobre el diff contra la base de la rama); `leerMesa` da la misma salida antes y después de extraer `resumenesDeLaminas` (prueba con `vi.mock("@/lib/mesa/consultas")` y una instantánea de `MesaApi` para los tres grupos); `resumenesDeLaminas(ctx, { grupo: null })` excluye `OTROS`; con `soloCifras` no llama a `leerEscrituras`, `leerPlanLuis`, `leerGruposGmle` ni a `valoresDeCorrida` de corridas distintas de la referencia (espías); `contextoStockDe` sigue devolviendo `listo(null)` ante un fallo (la mesa no cambia) y `contextoStockEstricto` devuelve el fallo. **Proyección:** `obtenerCobertura` llama a `proyeccionDeCompras` con `planHorizonte(k', aniosDeCompras(huella)).anio` (2026 con `k' = 2026-11`; 2027 con `k' = 2026-12`), con una viva y una en preparación del año siguiente (E3) usa la viva (07k R13), y la prueba estática confirma que `src/lib/cobertura/` no nombra `leerCerradaDeAnio`, `destinosDeEscritura`, `proyeccionMirada`, `listarProyeccionesDb` ni `vivaDeLista`.
- [x] **C-13 Guards y roles:** `GET /api/cobertura` con `requireUser` (en `tests/api.guards.roles.test.ts`: los cuatro roles `200`, sin sesión `401`); `mia` y `mis_gm` salen de las asignaciones del usuario y no entran en la caché (dos usuarios seguidos con la misma caché ven su propio `mia`); con `COMPRADOR_VE_CIFRAS_PLAN = false`, la respuesta del comprador no trae `cierre`, `vendido`, `total_siguiente`, `aperturas`, `fuente`, `estado`, `aprobada` ni `infantil`, y con `true` (el defecto) sí. El `POST` de parámetros (`403` para el comprador) se prueba en la T3.
- [x] **C-14 Excel:** hoja `cobertura` con una fila por línea; E 99,0 (no «99+»), B «sin venta», C vacío; Subgénero lleno solo en Infantil.
- [x] **C-15 Stock no disponible:** si `contextoStockEstricto` falla o devuelve nulo, `GET /api/cobertura` responde `503 stock_no_disponible`, la siguiente lectura vuelve a intentarlo (nada en la caché de resultado) y ninguna línea sale «corta» por stock 0. M16 y la mesa usan el mismo `nombreGml` (la caché de `leerContextoStock` es compartida).
- [x] **C-16 Desactualizada:** F usa Claudio de la corrida de referencia (10 000), no 9 000; no lleva «Aprobada»; aviso `aprobacion_desactualizada`; no suma en `aprobado` del ajuste de Infantil y sí en `claudio_sin_decision`.

### 6.2 Hito con Javier (sección AR; en Railway, sin escribir nada)

Pendiente: lo recorre Javier (o Cowork con él) con la `0.33.0 · M16` publicada. Los pasos, en la sección AR de `docs/pruebas/cowork-checklist.md`.

Precondición: las láminas existen en producción (212 el 2026-12-11). Si Javier no respondió §11, el recorrido confirma también los defectos de las preguntas 1 a 3, 6, 7 y 9, que son visibles en pantalla.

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

- Tablero de pendientes por rol completo del informe de UX (mis huecos, mis borradores, embarques con hitos vencidos): ficha propia. «Compras por aprobar» ya existe (`AvisoAprobaciones`, 08h) y entra en la franja.
- Detalle de llegadas dentro de Inicio (lo da la sección «Llegadas de …» del Flujo, decisión 296); «contrato» como origen (no existe).
- La columna `generos.grupo` en el maestro (§0.3; pregunta 11).
- Elegir o cambiar la proyección (es de 07k); proyección de 2028.
- Objetivos para Hombre y Mujer; cualquier ajuste que cambie la mesa o la proyección.
- Cobertura por agrupación o por GML (la mesa la tiene por agrupación); histórico del IMI; cambiar o unificar el IMI del Flujo; avisos por correo.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| Un fallo de lectura del stock haría todo «corto» y quedaría en caché | `contextoStockEstricto`, `503` sin cachear (C-15) |
| Usar `leerContextoStock` con otros nombres de GML ensuciaría la ventana de llegadas de la mesa (caché compartida) | M16 entra por `contextoStockEstricto(ctx)`, con el `nombreGml` de la mesa (C-15) |
| La extracción de `resumenesDeLaminas` cambia en silencio la Mesa (no hay pruebas de `leerMesa`) | Prueba de igualdad con consultas simuladas antes de extraer (C-12) |
| Contar dos veces una lámina desactualizada | Se trata como sin decisión, con el Claudio de la referencia (C-16) |
| El KPI «aprobadas» de la Mesa cuenta las desactualizadas y Inicio no: parecen cifras contradictorias | La ayuda de Inicio lo dice (§4.3); no se toca la Mesa |
| Tres métricas de cobertura con nombres parecidos | «IMI a 3 meses» siempre, ayuda que explica la diferencia (§5.7) |
| El comprador ve la venta de la mesa, que la decisión 113 reserva a Planificación | Pregunta 3 (defecto sí); si Javier dice que no, una constante y el servidor omite los campos (C-13) |
| `k` de Infantil extremo (0 o muy alto) distorsiona todo Infantil | Aviso con cifras; tope opcional (pregunta 5) |
| Una corrida exploratoria cambia el año del tablero | `Y` solo cambia con corrida vigente y una aprobación, o con `anio_mesa` (C-9b) |
| **Tras el cambio de año de la viva (E3)**, la mesa del año anterior queda sin proyección destino: Benavides sin ajuste sale en 0 con `apertura_sin_valor` mientras Inicio mire ese año | Es el comportamiento de la mesa; el aviso lo dice. Se revisa en el hito de enero, cuando ocurra por primera vez |
| 07k cambia cómo se elige la proyección | M16 solo llama a `proyeccionDeCompras` con el `anio` del Flujo y no elige (C-12) |
| Borradores y etapas previas a la OC inflan la cobertura | Interruptor y las dos series en tooltip y Excel |
| Vencidas sin resolver inflan el primer mes | Avisos por serie con el camino correcto (cerrar o mover la fecha) |
| Mercadería infantil cargada en `OTROS` o en GML sin lámina | Aviso con unidades y cuadre (§5.9); pregunta 10 |
| `vendido` de una corrida vieja, o de tiendas que ya no están | Solo `real_corte` de la referencia si es del `k'` de hoy y en las tiendas del cierre; si no, `venta_seguimiento` con aviso (C-11) |
| **Frío lento con datos reales** (212 láminas desde el 2026-12-11; las filas de la viva, base y de tienda, no se han medido para M16) | Presupuesto por pieza con `Server-Timing`, medición en producción, primer recorte en `leerMesesDeAnio` (§5.10); Inicio no espera al tablero |
| Cambios sin commitear de otro agente en `src/components/compras/agrupadores/*` | M16 no toca esos archivos; `page.tsx` conserva el import de `puedeCerrarLlegadas` tal como está en `HEAD` (§10.4) |

## 9. Decisiones propuestas (provisionales; se registran al construir con estos números, verificados libres el 2026-12-11)

- **299 · Inicio = salud de la viva + franja de pendientes por rol + cobertura de líneas**; sin láminas, solo la franja y un aviso; el estado de los módulos pasa a `/acerca`, que entra en `NAV_SECTIONS` con `enMenu: false`.
- **300 · Una línea es una lámina activa con grupo de pantalla**; VARIOS para «Otras» y mundos mezclados; GML sin lámina fuera, con aviso y cuadre.
- **301 · Corte y horizonte derivados:** corte = `k'`; `Y` = `año(k')` solo con corrida vigente y al menos una aprobación de ese año, si no el anterior, o el parámetro `anio_mesa`; grilla `k'+1 … dic(Y+1)` con tope de 15 columnas (si no, 13 desde `k'+1`).
- **302 · Fuentes de venta:** aprobación vigente con estado `aprobada` o `aprobada_con_cambios`; si no, Claudio de la corrida de referencia con ajustes + Benavides; sin corrida, «sin plan». `vendido` = Σ `real_corte` de la corrida, en las tiendas del cierre, si es del `k'` de hoy; si no, `venta_seguimiento`.
- **303 · Curva de `Y+1` y reparto del resto de `Y`** con los meses de la proyección del Flujo; respaldo de subtotal y plana, con aviso.
- **304 · Llegadas** del contexto de la mesa: vencidas al primer mes por serie, recepciones `> k'` en su mes, cierres de 08e nada (262), posteriores fuera; posible = `ESTADOS_COMPRA_POSIBLES` del Flujo sobre `estado_compra` (campo aditivo de `CandidataLlegada`); por defecto suman firmes y posibles, con interruptor. M16 no toca `src/lib/flujo/`.
- **305 · «IMI a 3 meses» con banda propia**, separada de `flujo_parametros`.
- **306 · Banda, semáforo y «99+» sobre el valor redondeado a un decimal.** *(Para la banda, reemplazada por la 480: se decide con el valor real.)*
- **307 · Agregados con `Σ end ÷ Σ avg`**; cobertura completa limitada a las líneas con venta de `Y+1`.
- **308 · Ajuste de Infantil** con `k = max(0, objetivo − aprobado) ÷ Claudio sin decisión`, solo para el año `Y+1` y solo en Inicio; aviso fuera de [0,5; 2] o con `k = 0`.
- **309 · Parámetros en constante; tabla versionada `parametros_cobertura` solo cuando Javier pida moverlos** (T3, migración `0M16`, la siguiente libre al cerrar).
- **310 · Visibilidad:** los cuatro roles ven todas las líneas; comprador y gerente con GM abren en «Mis GM» (`mia` por usuario, fuera de la caché); el comprador ve las cifras del plan (defecto de la pregunta 3, excepción a la decisión 113, reversible con una constante); enlace al Flujo sin `llegadas=` en GM ajenos (297, `veSoloSusGmEnLlegadas`).
- **311 · Se calcula al leer**, con caché del resultado sin usuario de 5 min por las partes de `clavesCache(huella)` y `leerHuellaMesa`; un contexto de stock fallido o nulo es `503` y no se cachea; M16 entra al stock por `contextoStockEstricto`.
- **312 · Excel** con `cobertura`, `indicador` y `parametros`; la hoja `cobertura` también en el Excel de la Mesa, armada en el navegador.
- **313 · Una sola función pura de cálculo** para servidor y navegador.
- **314 · Una lámina desactualizada no cuenta como aprobada** en Inicio ni en el ajuste de Infantil.
- **315 · M16 lee la proyección del Flujo por `proyeccionDeCompras(d, planHorizonte(k', aniosDeCompras(huella)).anio)`**, como el Flujo y M15; nunca elige ni se acopla al ciclo viva / foto / cerrada; caché por `clavesCache(huella).proyeccion` (incluye la revisión de la viva).
- **316 · Infantil va por subgénero** (el subgénero es el género del GML y de la lámina, Q10 y decisión 184): subtotal `subgénero · mundo` y control de unidades sin subgénero (`OTROS` o sin lámina) con aviso. La lista de géneros infantiles sigue en código hasta que Javier pida llevarla al maestro.

## 10. Plan de construcción

| Tanda | Quién | Qué | Sale con |
|---|---|---|---|
| **T0** | — | §11 va con los defectos (Javier, 2026-12-11). Antes de la T1, correr las consultas de §12 con el MCP en `vector-two` (solo lectura) y anotar los conteos | — |
| **T1** | `backend` (opus) | §10.1. Sin migración, sin UI | Rama; no se publica sola |
| **T2** | `frontend` (opus), sobre el contrato de §3.3 (puede empezar en paralelo con una respuesta de ejemplo) | §10.2 | **`0.33.0 · M16`**, T1 + T2 juntas |
| **T3** (condicional) | `datos` (opus) → `backend` + `frontend` | Migración `0M16` (la `0058` o posterior) con humo; rutas de parámetros; modal | Parche siguiente; migración antes del código |
| **T4** | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | Puerta QA (presupuesto en frío y caliente, también en producción; 390 px; 400 KB); auditoría (guards, caché sin datos por usuario, campos del plan); informe VERDE/ÁMBAR/ROJO; PLAN, DECISIONES 299–316, CHANGELOG, checklist AR, `APP_VERSION` | Hito con Javier |

Orden: M16 ya no depende de nada pendiente: 07k y 08h están construidas, `proyeccionDeCompras` y `ESTADOS_COMPRA_POSIBLES` existen.

### 10.1 T1 (backend): archivos y pruebas

**Archivos nuevos** (`src/lib/cobertura/`):

| Archivo | Contenido | Puro |
|---|---|---|
| `parametros.ts` | `COBERTURA_POR_DEFECTO` (§2.1), `VERSION_METODO_COBERTURA = 1`, `COMPRADOR_VE_CIFRAS_PLAN = true`, tope de columnas (15 / 13) | sí |
| `esquemas.ts` | `coberturaQuerySchema` (el de la T3 se escribe en la T3) | sí |
| `tipos-api.ts` | §3.3 | sí |
| `calculo.ts` | `imiDeLinea`, `redondearImi`, `bandaDe`, `claseSemaforo`, `agregar` (Σ end ÷ Σ avg), `indicador`, `coberturaCompleta`, `sumarLlegadas(serie, incluirPosibles)`. Sin imports de servidor (lo usa el navegador) | sí |
| `insumos.ts` | `horizonteCobertura(k', Y)` y `anioDeMesa` (§5.1), `ventaPorMes` (§5.2), `curvaDeLamina` (§5.3), `llegadasDeLamina` (§5.4), `ajusteInfantil` (§5.5), `mundoDeLinea` y `subgenero` (§0.3), `cuadres` y avisos (§5.9) | sí |
| `servicio.ts` | `obtenerCobertura` (§3.4), las dos cachés, `recortarParaRol`, `Server-Timing` | no (`server-only`) |

**Ruta nueva:** `src/app/api/cobertura/route.ts` (`GET`, `requireUser` primero, `leerConsultaDireccion(request, coberturaQuerySchema)`, `ok(data)` con el encabezado `Server-Timing`).

**Cambios aditivos fuera de `src/lib/cobertura/`** (los cuatro de §0.5):

| Archivo | Cambio |
|---|---|
| `src/lib/mesa/servicio.ts` | `resumenesDeLaminas(ctx, { grupo, proyeccion?, soloCifras? })` extraída de `leerMesa` (que pasa a llamarla); `contextoStockEstricto(ctx)` exportada y `contextoStockDe` envolviéndola |
| `src/lib/mesa/stock.ts` | `CandidataLlegada.estado_compra: EstadoCompra` (no entra en `claveLinea` ni en lo que ve la ventana de llegadas) |
| `src/lib/mesa/servicio-stock.ts` | `cargar` llena `estado_compra: cand.estado` |
| `src/lib/mesa/consultas.ts` | `leerHuellaMesa(d)` (§5.10) |

**Pruebas** (`tests/`, sin datos reales):

| Archivo | Criterios |
|---|---|
| `cobertura.fixture.ts` | Láminas A a F, GML, corridas, contexto de stock y meses de proyección sintéticos (§6.1) |
| `cobertura.calculo.test.ts` | C-1, C-2, C-3, C-4, C-5 |
| `cobertura.insumos.test.ts` | C-6, C-8, C-9 y C-9b, C-10 y C-10b, C-16 |
| `cobertura.llegadas.test.ts` | C-7, C-11 |
| `cobertura.servicio.test.ts` | C-12 (igualdad de `leerMesa`, espías de `soloCifras`, `contextoStockDe` sin cambio, proyección con `planHorizonte` y viva + en preparación), C-13 (`mia` fuera de la caché, `recortarParaRol` con los dos valores), C-15 |
| `cobertura.estatico.test.ts` | C-7 (sin `"estimado"` ni `"borrador"` en `src/lib/cobertura/`), C-12 (sin `leerCerradaDeAnio`, `destinosDeEscritura`, `proyeccionMirada`, `listarProyeccionesDb`, `vivaDeLista`; sin cambios en `src/lib/flujo/` ni `src/lib/proyeccion/`), `calculo.ts` sin imports de servidor, `servicio.ts` con `server-only`, ningún `.from(` en `src/lib/cobertura/` |
| `tests/api.guards.roles.test.ts` (se amplía) | C-13: la ruta nueva con `requireUser` |
| `tests/mesa.stock-servicio.test.ts` (se amplía) | `estado_compra` en las candidatas (C-7) |

C-14 (Excel) es de la T2. Antes del commit: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`.

### 10.2 T2 (frontend): archivos y pruebas

| Archivo | Cambio |
|---|---|
| `src/app/(app)/page.tsx` | Orden de §4.2: cabecera, `SaludVivaInicio`, franja, `<Cobertura />`; sin las tarjetas de módulos |
| `src/app/(app)/acerca/page.tsx` (nuevo) | Las tarjetas de módulos, tal cual |
| `src/lib/nav.ts` | `{ href: "/acerca", label: "Acerca de Vector2", enMenu: false }` en General |
| `src/components/layout/sidebar.tsx` | La versión enlaza a `/acerca` |
| `src/app/globals.css` | `--quiebre`, `--quiebre-suave` y sus `--color-*` |
| `src/components/inicio/franja-pendientes.tsx` (nuevo) | Componente de servidor con los cuatro avisos y «Nueva compra» |
| `src/components/inicio/cobertura.tsx` (nuevo, cliente) | Pide la API, esqueleto, reintento, estados vacíos, filtros en la URL |
| `src/components/inicio/indicador-cobertura.tsx`, `grilla-cobertura.tsx` (nuevos) | §4.3 y §4.4 |
| `src/components/inicio/vista-cobertura.ts` (nuevo, puro) | Filtros de URL, formato y clase de la celda, enlaces a Mesa y Flujo por rol (con `consultaFlujo` y `veSoloSusGmEnLlegadas`), jerarquía y orden |
| `src/lib/cobertura/excel.ts` (nuevo, puro) | `hojasCobertura` (§4.6), con `celdaSegura` |
| Descarga del Excel de la Mesa | Agrega la hoja `cobertura` (pregunta 8, defecto sí) |

Pruebas: `tests/cobertura.vista.test.ts` (formato, semáforo, enlaces por rol y la excepción de la 297), `tests/cobertura.excel.test.ts` (C-14), `tests/cobertura.render.test.ts` (render de Inicio con los cuatro roles, sin láminas, `sin_corrida` y `503`) y la prueba del menú (`tests/ux3.menu*.test.ts`): `/acerca` no se pinta y `puedeVerRuta` la admite para los cuatro roles.

### 10.3 Lo que la T1 puede tomar ya hecho

`proyeccionDeCompras`, `planHorizonte`, `aniosDeCompras`, `clavesCache`, `leerHuellaBase`, `hastaPorDefecto`, `hoyLima`, `leerCtx`, `leerEstadoLaminas`, `valoresDeCorrida`, `ventaPorAgrupacion`, `leerContextoStock`, `leerMesesDeAnio`, `leerAsignacionesActivasDe`, `esMia`, `grupoPantallaDe`, `CODIGOS_INFANTIL`, `mezclaMundos`, `estadoDesdeResumen`, `CacheDireccion`, `semaforoVenta` y `respuestaColaLlena`, `leerConsultaDireccion`, `ok` / `errorConCodigo`. El modelo de llamada a la proyección es `paresDelPlan` de `src/lib/precios-objetivo/consultas.ts`; el de pruebas de servicio con lecturas simuladas, `tests/mesa.stock-servicio.test.ts`.

### 10.4 Convivencia con el trabajo de otro agente

El 2026-12-11 hay cambios sin commitear en `src/components/compras/agrupadores/*` (y en `registro-panel.tsx`, `dialogo-viaje-compra.tsx`, `formulario-cabecera.tsx`, `nueva-compra.tsx` y `tests/ux7.vista-previa-movil.test.ts`). Son aditivos (p. ej. `conViajesCreados`) y no tocan `puedeCerrarLlegadas`. La T1 no toca ninguno. La T2 tampoco: `page.tsx` conserva su import de `puedeCerrarLlegadas` tal como está. Ningún commit de M16 incluye esos archivos (`git add` por ruta, nunca `-A`).

## 11. Preguntas abiertas para Javier (cada una con su defecto; ninguna bloquea)

**Sin respuesta al 2026-12-11. Se construye con el defecto de cada una** (autorización de Javier del 2026-12-11, de vacaciones). Las que cambian algo visible (1 a 3, 6, 7 y 9) se confirman en el hito AR; si alguna respuesta difiere, se corrige con un parche: la 3 es una constante (`COMPRADOR_VE_CIFRAS_PLAN`), la 1 el valor inicial del interruptor, la 4, 5, 6 y 9 parámetros o reglas de `insumos.ts` / `calculo.ts`, la 7 y la 8 de la T2, la 10 un rótulo y la 11 y la 13 fichas o tandas aparte.

1. **¿Las compras sin OC (borradores: negociación, propuesta, aprobación JPA y aprobación SA) suman al stock proyectado?** *Por defecto: sí, como tu spec, con un interruptor para ver solo las firmes.*
2. **¿El comprador ve todas las líneas o solo las de sus GM?** *Por defecto: todas, abriendo en «Mis GM».*
3. **¿El comprador ve la venta de la mesa por línea (cierre, 2027, aprobada o no)?** Hoy no ve Planificación (decisión 113). *Por defecto: sí, porque el Flujo ya le muestra la venta proyectada (decisión 99); si dices que no, se le ocultan esas cifras y queda solo el IMI.*
4. **¿Banda sana propia (4–8) o la del Flujo?** *Por defecto: propia.*
5. **¿El objetivo de Infantil (120 000 u con Benavides) es solo para 2027, y quieres un tope para el factor de escala?** *Por defecto: solo 2027 y sin tope, con aviso si el factor queda bajo 0,5, sobre 2 o en 0.*
6. **¿Cuántas columnas al cambiar de año?** *Por defecto: hasta diciembre del año que decide la mesa (hoy 13), y si fueran más de 15, los 13 meses siguientes al corte. El año solo cambia cuando la mesa nueva tiene corrida vigente y al menos una aprobación.*
7. **¿El estado de los módulos pasa a «Acerca de Vector2»?** *Por defecto: sí.*
8. **¿La hoja `cobertura` va también en el Excel de la Mesa?** *Por defecto: sí.*
9. **¿El color se decide con el número redondeado que se ve?** *Por defecto: sí.* **Respuesta de Javier (2026-12-11): no, con el valor real** (decisión 480).
10. **¿El género `OTROS` tiene mercadería infantil sin subgénero?** *Por defecto: no se sabe; su stock y sus llegadas se muestran aparte, sin sumar a ninguna línea.*
11. **¿Llevamos al maestro de géneros a qué grupo (Hombre, Mujer, Infantil) pertenece cada uno, para que un subgénero nuevo no requiera código?** *Por defecto: no por ahora.*
12. **¿Basta con el proveedor como origen de las llegadas (visible en el Flujo), ya que el contrato no existe?** *Por defecto: sí.*
13. **¿Quieres mover el objetivo y la banda sin publicar una versión (tabla de parámetros con historial)?** *Por defecto: no hasta que lo pidas; quien edita será admin, planner y gerente de compras, con nota.*

## 12. Anexo: verificación de datos para la T1 (solo `select`, proyecto `vector-two`)

**Estado: corridas el 2026-12-11 con el MCP en `vector-two` (solo conteos). Todo dentro de «Sano si»; la T1 arranca.**

| # | Resultado |
|---|---|
| V1 | 212 láminas activas: H 60, M 83, BEBE 11, JOVENCITAS 18, JOVENCITOS 11, NINAS 15, NINOS 14; 0 en `OTROS`; cada género tiene 1 lámina `es_otras` (sin mundo); 0 inactivas |
| V2 | 571 vínculos activos; `mal_clasificado` 0; `gml_en_dos` 0; `laminas_sin_gml` 0; `genero_distinto` 0; GML inactivos 0 |
| V3 | GML activos sin lámina: BEBE 3, H 1, JOVENCITAS 1, JOVENCITOS 2, M 2, NINAS 3, OTROS 7 |
| V4 | 2026: 98 aprobaciones vigentes, 0 desactualizadas, 0 con `d_siguiente` incompleto; además 100 `ajustes` en 98 láminas |
| V5 | `k'` = 2026-11; una corrida motor 2026 con `k'` 2026-11 activa, 3 749 valores, todos con `real_corte` |
| V6 | Carga 2026-11 publicada y `stock_flujo` no nulo |
| V7 | Una viva («Proyección 2026–2027», `anio_en_curso` 2026, `en_trabajo`), sin cálculo en curso ni incompleto; 2026: 3 145 registros (578 GML), 2027: 2 844 (578 GML), todos con 12 meses |
| V8 | 13 GML de láminas activas sin venta de 2027 en la viva |
| V9 | `borrador`/`negociacion`: 5 compras, 647 líneas, 647 entregas; `confirmada`/`oc_emitida`: 66 compras, 1 105 líneas, 1 105 entregas; 0 líneas sin GML |
| V10 | 1 apertura en 2027 |

Nota aparte (no es de M16): la viva tiene 32 registros base de 2026 con meses que no suman su total; en los 32 lo decidido (7-nov, antes de la viva) quedó por debajo de lo ya vendido, así que los meses suman lo vendido. Se resuelven re-decidiendo esas filas; no los toca la T1.

Lo que sigue es el texto original del anexo.

**Estado original: pendiente de correr.** El 2026-12-11 el `arquitecto` no tuvo acceso a la base (sin MCP de Supabase en su sesión y sin credenciales locales). Quien construya la T1 (o quien la encargue) corre estas consultas con el MCP en **`vector-two` (`tzjsxzmsvvhxyiooihyq`), nunca en `lukers-compras`**, y anota aquí **solo conteos** (sin cifras de negocio). Ninguna escribe. Lo que se espera está en la columna «Sano si»; un resultado fuera de eso no bloquea la T1, pero se anota y se avisa.

| # | Qué verifica | Sano si |
|---|---|---|
| V1 | Láminas activas por género (incluye `OTROS`) | Solo `H`, `M` y los cinco infantiles tienen láminas activas; 0 en `OTROS` |
| V2 | Vínculos | `gml_en_dos = 0`; `genero_distinto = 0`; `laminas_sin_gml` pequeño (salen como `incompleta`) |
| V3 | GML activos sin lámina activa, por género | Cualquier número: es lo que irá a `stock_sin_lamina` / `llegadas_sin_lamina` |
| V4 | Decisiones: aprobaciones vigentes por año y desactualizadas; forma de `d_siguiente` | Aprobaciones vigentes de 2026 > 0; `d_siguiente` con `fuente`, `valor`, `tiendas` y `aperturas` en todas las vigentes |
| V5 | Corridas y `k'` | `k'` = `2026-11` (o `2026-10` si noviembre aún no se publicó: 14 columnas); una corrida motor de 2026 con ese `k'` (vigente) y `real_corte` no nulo en la mayoría de sus filas |
| V6 | Stock publicado de `k'` | La carga de `k'` publicada y `stock_flujo` no nulo |
| V7 | La viva y sus meses por año | Una sola viva, `anio_en_curso = 2026`, sin cálculo en curso; filas de 2026 y 2027 con `meses` de 12 valores |
| V8 | GML de láminas activas sin venta de 2027 en la viva | Pocos (irán con `curva_de_grupo`) |
| V9 | Compras por estado y etapa con entregas activas | Hay `borrador` (posibles) y `confirmada` (firmes); 0 líneas activas sin GML en compras no canceladas, o se anotan (irán a `sin_clave`) |
| V10 | Aperturas de 2027 (Benavides) | Al menos una tienda con `fecha_apertura` en 2027 |

```sql
-- V1
select g.codigo,
       count(*) filter (where l.activo)                         as activas,
       count(*) filter (where l.activo and l.es_otras)          as otras,
       count(*) filter (where l.activo and l.mundo_id is null)  as sin_mundo,
       count(*) filter (where not l.activo)                     as inactivas
from public.laminas l join public.generos g on g.id = l.genero_id
group by g.codigo order by g.codigo;

-- V2
select
  (select count(*) from public.lamina_gml where activo)                                   as vinculos_activos,
  (select count(*) from public.lamina_gml where activo and rol = 'mal_clasificado')       as mal_clasificados,
  (select count(*) from (select lg.gml_id from public.lamina_gml lg join public.laminas l on l.id = lg.lamina_id
                         where lg.activo and l.activo group by lg.gml_id having count(*) > 1) x) as gml_en_dos,
  (select count(*) from public.laminas l where l.activo
     and not exists (select 1 from public.lamina_gml lg where lg.lamina_id = l.id and lg.activo)) as laminas_sin_gml,
  (select count(*) from public.lamina_gml lg join public.laminas l on l.id = lg.lamina_id
     join public.genero_mundo_linea n on n.id = lg.gml_id
     where lg.activo and l.activo and n.genero_id <> l.genero_id)                         as genero_distinto,
  (select count(*) from public.lamina_gml lg join public.genero_mundo_linea n on n.id = lg.gml_id
     where lg.activo and not n.activo)                                                    as gml_inactivos;

-- V3
select g.codigo, count(*) as gml_sin_lamina
from public.genero_mundo_linea n join public.generos g on g.id = n.genero_id
where n.activo and not exists (
  select 1 from public.lamina_gml lg join public.laminas l on l.id = lg.lamina_id
  where lg.gml_id = n.id and lg.activo and l.activo)
group by g.codigo order by g.codigo;

-- V4 (aprobación vigente = la última `aprobacion` sin un `retiro` de versión mayor, como `aprobacionVigente`)
with ult as (
  select distinct on (lamina_id, anio) lamina_id, anio, tipo, gml_ids, d_siguiente
  from public.decisiones_lamina where tipo in ('aprobacion', 'retiro')
  order by lamina_id, anio, version desc)
select u.anio,
       count(*) filter (where u.tipo = 'aprobacion') as aprobaciones_vigentes,
       count(*) filter (where u.tipo = 'aprobacion' and
         (select array_agg(distinct lg.gml_id::text order by lg.gml_id::text) from public.lamina_gml lg
          where lg.lamina_id = u.lamina_id and lg.activo)
         is distinct from
         (select array_agg(distinct g::text order by g::text) from unnest(u.gml_ids) g)) as desactualizadas,
       count(*) filter (where u.tipo = 'aprobacion' and not (u.d_siguiente ?& array['fuente', 'valor', 'tiendas', 'aperturas'])) as d_siguiente_incompleto
from ult u join public.laminas l on l.id = u.lamina_id and l.activo
group by u.anio order by u.anio;
select anio, tipo, count(*) as filas, count(distinct lamina_id) as laminas
from public.decisiones_lamina group by anio, tipo order by anio, tipo;

-- V5
select public.flujo_k_prima() as k_prima;
select c.anio, c.origen, to_char(c.k_prima, 'YYYY-MM') as k, c.activo, count(v.*) as valores,
       count(v.*) filter (where v.real_corte is not null) as con_real_corte
from public.mesa_corridas c left join public.mesa_valores_tienda v on v.corrida_id = c.id
where c.anio >= 2026 group by c.id, c.anio, c.origen, c.k_prima, c.activo order by c.anio, c.k_prima desc;

-- V6
select to_char(periodo, 'YYYY-MM') as periodo, estado, publicada_at is not null as publicada,
       public.stock_flujo(id) is not null as stock_flujo_ok
from public.cargas_venta_stock
where periodo = (select (public.flujo_k_prima() || '-01')::date);

-- V7
select id, nombre, anio_en_curso, estado, calculando_desde is not null as calculando, calculo_incompleto
from public.proyecciones where es_viva;
select a.anio, count(*) as registros, count(distinct f.gml_id) as gml,
       count(*) filter (where f.tienda_id is not null) as de_tienda,
       count(*) filter (where a.meses is null) as sin_meses,
       count(*) filter (where array_length(a.meses, 1) = 12) as con_12_meses
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo
where f.proyeccion_id = (select id from public.proyecciones where es_viva) and f.activo
group by a.anio order by a.anio;

-- V8
select count(distinct lg.gml_id) as gml_sin_venta_2027
from public.lamina_gml lg join public.laminas l on l.id = lg.lamina_id and l.activo
where lg.activo and not exists (
  select 1 from public.proyeccion_filas f
  join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo and a.anio = 2027
  where f.proyeccion_id = (select id from public.proyecciones where es_viva) and f.activo
    and f.gml_id = lg.gml_id and exists (select 1 from unnest(a.meses) m where m > 0));

-- V9
select c.estado, c.etapa, count(distinct c.id) as compras, count(distinct ln.id) as lineas,
       count(e.id) as entregas_activas,
       count(distinct ln.id) filter (where ln.genero_mundo_linea_id is null) as lineas_sin_gml
from public.compras c
join public.compra_lineas ln on ln.compra_id = c.id and ln.activo
left join public.compra_linea_entregas e on e.linea_id = ln.id and e.activo
where c.activo group by c.estado, c.etapa order by c.estado, c.etapa;

-- V10
select count(*) as aperturas_2027 from public.tiendas
where activo and fecha_apertura >= '2027-01-01' and fecha_apertura < '2028-01-01';
```

`V6` llama a `stock_flujo` (lectura, la misma que hace la mesa); si tarda, basta con `publicada`. Ninguna consulta toca `lukers-compras`.

## 13. Cambios respecto a la especificación (T1 y T2)

**T1.** Construida por `backend` el 2026-12-11 sobre `ac2c806` (commit `57620b0`). Donde la ficha y el código no cuadraban, se siguió el código; cada punto dice por qué.

1. **Año de la mesa `Y` (§5.1).** La ficha pide una corrida **vigente** (motor, `k'` de hoy). Se usa la **corrida de referencia** de la mesa del año (`ctx.referencia`: la vigente o, en un mes nuevo, la última motor del año) más al menos una aprobación vigente. Con la regla literal, al publicar diciembre y hasta que se recalcule a Claudio, Inicio saltaba al año anterior con la grilla vacía (`k' = dic-26`, `Y = 2025` → horizonte vacío). Con la corrida de un `k'` anterior sale el aviso `corrida_desactualizada`. Está en el JSDoc de `anioDeMesa` y probado en `cobertura.servicio.test.ts`.
2. **`corrida_desactualizada`** sale siempre que la corrida de referencia sea de un `k'` anterior en el año en curso (no solo cuando se usa la venta de seguimiento como respaldo de `vendido`). El texto menciona la venta de seguimiento solo si se usó. Así también avisa en diciembre, cuando la grilla no tiene meses de `Y` y `vendido` no se lee.
3. **Prueba de igualdad de `leerMesa` (C-12)** en un archivo propio, `tests/cobertura.igualdad-mesa.test.ts`, con su referencia `tests/cobertura.igualdad-mesa.golden.json` generada sobre `ac2c806` **antes** de extraer `resumenesDeLaminas` (11 consultas: los tres grupos, año, proyección, filtros de estado, mundo y dos búsquedas, una que activa `gml_coincidentes` en Otras). Los ids al azar se normalizan. El resto de C-12 está en `cobertura.servicio.test.ts`, como dice la ficha.
4. **Caché del resultado: ventana de 60 s.** Además de la caché de 5 min (§5.10), durante el primer minuto de una clave nueva el resultado se guarda solo 60 s (`cacheReciente`, `TTL_STOCK_MESA_MS`). Motivo: el contexto de stock es compartido con la mesa y vive 60 s por `carga|hoy`. Un cambio de compra cambia la huella al instante, pero el contexto puede seguir trayendo las llegadas de antes hasta 60 s, y sin esta ventana ese resultado viejo quedaría guardado 5 min bajo la clave nueva. Una prueba estática comprueba que los dos TTL siguen siendo iguales.
5. **`calculo.ts` no importa `ESTADOS_COMPRA_POSIBLES`.** Trabaja con las series ya separadas (`firmes` / `posibles`). Quien lo importa y decide la serie es `insumos.ts` (`esPosible(c.estado_compra)`). Así `calculo.ts` queda sin imports de servidor, que es lo que pide §10.1.
6. **`etiquetaImi`** («—», «sin venta», «99+», «x,y») vive en `calculo.ts` para que el «99+» de C-5 se pruebe sobre el valor redondeado, igual que la banda.
7. **Avisos de vencidas con `enlace`.** Firmes → `/compras/agrupadores?pestana=por-cerrar`; posibles → `/compras/registro`. El servidor no filtra por rol: la pantalla decide mostrar «Por cerrar» solo a quien puede cerrar (`puedeCerrarLlegadas`), porque el resultado se cachea sin usuario.
8. **`infantil` siempre viaja** (con `motivo: "sin_objetivo"` si no hay objetivo; el defecto de `COBERTURA_POR_DEFECTO` sí lo trae, 120 000 u para 2027, así que hoy el ajuste de Infantil se aplica) y lo quita `recortarParaRol` solo si se apaga `COMPRADOR_VE_CIFRAS_PLAN`.
9. **GML mal clasificados** de una lámina (vínculo con `rol = "mal_clasificado"`) suman su stock, llegadas y venta a la línea, pero no aparecen en `gml` de la línea ni cuentan para VARIOS. No hay aviso propio: V2 dio 0 mal clasificados.
10. **`venta_Y+1` del indicador** = Σ de la venta de los meses de `Y+1` que tiene la grilla (no el total anual de la línea), para que el ponderado sea coherente con lo que la grilla muestra.
11. **`vendido` solo se lee si la grilla tiene meses de `Y`** (con `k'` = diciembre no hace falta, y se evita leer `ventaPorAgrupacion`).
12. **`leerHuellaMesa`** hace cuatro lecturas con `count: "exact"` y `.limit(1)` (la fila más reciente y el conteo en la misma llamada), en vez de dos por tabla con `head: true`. Las tablas siguen siendo las de §5.10.
13. **«Sin cambios en `src/lib/flujo/` ni `src/lib/proyeccion/`» (C-12 estático).** El repo no tenía pruebas que corrieran `git`. `cobertura.estatico.test.ts` lo cubre de tres formas: (a) ningún archivo del Flujo, de la proyección ni de la mesa importa `@/lib/cobertura`; (b) `VERSION_METODO_FLUJO` sigue en 7; (c) si hay historia de git desde `ac2c806`, ningún commit con prefijo `M16:` toca esas carpetas. Si no hay git o el clon es superficial, (c) no corre. En la T1, `git status` confirma que ninguna de las dos carpetas cambió.
14. **`estado` de una lámina sin decisión** = `"pendiente"` (el de `estadoDesdeResumen` sin resumen), para que la pantalla no tenga que distinguir «sin estado».
15. **`api.guards.roles.test.ts`** prueba la ruta con el guard real y el servicio reemplazado por un stub: sin sesión 401; los cuatro roles 200 con `Server-Timing`; con un parámetro, 400 antes de calcular. La ruta se agregó a `LECTURAS_ABIERTAS_A_COMPRADOR` (decisión 310).
16. **`tests/proyeccion.viva-pendientes-e1.test.ts`** buscaba el texto literal `es_viva: proy.data.es_viva === true` en `src/lib/mesa/servicio.ts`. Al extraer `resumenesDeLaminas`, `leerMesa` recibe la proyección ya resuelta y el texto pasa a ser `es_viva: proyeccion.es_viva === true`. Se actualizó el literal de la prueba. El comportamiento no cambia, y la prueba de igualdad (punto 3) lo confirma.

**Arreglos de la auditoría de seguridad sobre la T1** (2026-12-11, sobre `57620b0`; commit `619e695`):

17. **Recorte completo del comprador** si `COMPRADOR_VE_CIFRAS_PLAN` pasa a `false`. La constante sigue en `true`, el defecto de §11.3. Con `false` se omiten:
    - de cada línea, las cifras del plan y además `curva_origen`, más los avisos `sin_plan`, `cierre_menor_que_vendido`, `apertura_sin_valor` y `aprobacion_desactualizada`;
    - de la respuesta, `infantil` y los avisos generales `k_infantil_extremo` e `infantil_sin_subgenero`;
    - de `parametros`, `objetivo_infantil`, `objetivo_infantil_anio`, `nota` y `usuario_nombre`, que van en `null`.

    La línea del comprador se arma con una **lista de campos permitidos**: un campo nuevo no le llega hasta que alguien lo agregue. El tipo es `CoberturaSinPlan` en `servicio.ts`. Si algún día se apaga la constante, `tipos-api.ts` debe declarar `curva_origen` opcional y la pantalla debe tolerar que falte. Una prueba recorre el JSON recortado y confirma que no queda ningún código ni campo prohibido.
18. **`Server-Timing`:** el detalle por etapa y `cache` son solo para el admin; los demás roles reciben únicamente `total`.
19. **Fallo de stock recordado 10 s** (`TTL_FALLA_STOCK_MS`). Tras un `503 stock_no_disponible`, durante 10 s se responde lo mismo (con `Retry-After: 10`) sin volver a calcular. El fallo sigue sin guardarse como resultado.
20. **Semáforo del cálculo en frío.** `calcular` corre con permiso de un semáforo propio, `semaforoCobertura`: `Semaforo` de `src/lib/direccion/semaforo.ts`, sin cambiar contratos, con 1 cálculo a la vez y 8 s de cola. El permiso se pide dentro del cargador de la caché: las peticiones con la misma clave cuentan una vez y lo que sale de la caché no pide permiso. Sin cupo a tiempo, `503 lectura_lenta` con `Retry-After` (`respuestaColaLlena`). No se reutiliza `semaforoVenta` porque `calcular` puede pedirlo por dentro (`ventaPorAgrupacion`) y compartirlo lo trabaría.
21. **Maestros fuera de la clave de caché** (punto 5 de la auditoría, aceptado). La clave lleva la huella del Flujo y la de la mesa, pero no los maestros: nombres de géneros, mundos y GML, el estado `activo` de un GML y el orden de los géneros. Un cambio en ellos tarda **como máximo 5 min** (el TTL del resultado) en verse en Inicio.

**T2** (pantalla, `frontend`, 2026-12-11; sale en el commit de cierre de `0.33.0 · M16`):

22. **Decimales con punto en pantalla.** La ficha escribe «1,8», «×0,70» o «8,1»; la pantalla muestra «1.8», «×0.70» y «8.1», con `formatearDecimal` de `src/lib/formato.ts`, igual que el IMI del Flujo y el resto de Vector2 (regla 6 del checklist). Las reglas no cambian: banda, semáforo y «99+» siguen sobre el valor redondeado a un decimal. En el Excel las cifras van como números.
23. **La explicación usa `IntroPantalla` con su rótulo fijo**, «¿Cómo se lee esta pantalla?» (decisión 465), no «¿Cómo se calcula?». El texto plegado es fijo: fórmula, corte, llegadas, venta, Benavides y láminas desactualizadas. Las cifras que cambian (corte, año de la mesa, proyección del Flujo, banda, meses del promedio y, si aplica, el ajuste de Infantil con su factor) van en una línea a la vista debajo del título (`DatosCalculo`). *Por qué:* el rótulo es el mismo en las 13 pantallas que lo usan, y una cifra que cambia cada mes no debe quedar escondida tras un pliegue.
24. **Filas por género en la grilla.** Sin filtro de género, entre el Total y los subtotales va una fila por género (Hombre, Mujer, Infantil), con sus subtotales y líneas debajo. El filtro de mundo queda deshabilitado («Elige un género») hasta elegir un género. *Por qué:* un mismo mundo existe en varios géneros, y en Infantil la opción es «subgénero · mundo»: sin el género, el filtro mezclaría líneas que no se suman.
25. **Excel.** La hoja `indicador` usa **todas** las líneas aunque la pantalla esté en «Mis GM»; sí respeta el mes elegido y el interruptor de llegadas, como la hoja `cobertura`. Los rótulos de mes usan `mesCorto` de la Mesa (`src/lib/mesa/avisos.ts`), para que el libro de Inicio y el de la Mesa se lean igual. En el Excel de la Mesa, la descarga pide `GET /api/cobertura` a la par: sin láminas, el libro sale sin la hoja `cobertura`; si esa lectura falla, también, y el mensaje de la barra dice por qué.
26. **Enlaces al Flujo.** Para comprador y gerente (`puedeSerResponsableGm`), una línea que no es de sus GM lleva `mio=0`, para que el Flujo abra en «Todas» y no la esconda bajo «Mis líneas». Una lámina con varios GML va sin `llegadas=` (la sección de llegadas del Flujo abre un solo GML), filtrada por género y, si la lámina tiene uno, por mundo. La excepción de la decisión 297 (comprador con línea ajena: sin `llegadas=` y con el rótulo «las llegadas las ve su responsable») queda como decía la ficha.
27. **El detalle de cada celda de IMI va en `title` nativo** («dic-26: stock fin de mes … u · venta prom. 3 meses siguientes … u»), no en `Ayuda`. *Por qué:* es una definición repetida por celda (cientos de líneas por 13 meses), el caso que la decisión 466 deja en `title`; una `Ayuda` por celda llenaría el tabulador. En táctil no se ve; el detalle de llegadas de cada línea sí va con `Ayuda`.
28. **Inicio sigue con el ancho normal** de las pantallas de la app (`max-w-6xl`: `/` no entra en las rutas anchas de `anchoDeRuta`, en `src/lib/nav.ts`). La grilla de 13 meses desplaza dentro de su propio contenedor, con el encabezado y la columna Línea fijos, así que no hizo falta ensanchar la página.
29. **«Pendientes» siempre se ve.** El título de la franja aparece aunque no haya avisos y solo quede «Nueva compra». *Por qué:* la franja no cambia de lugar según el día y el botón queda con su rótulo.

**Arreglos del backend tras la QA de 0.33.0 · M16** (2026-12-11, sobre `ffbfdaf`, sin commit):

30. **`venta` y `venta_extra` viajan redondeadas a una décima** (`aDecima` de `insumos.ts`), sin cambiar la forma de `CoberturaApi`. Con 300 láminas × 2 GML, la respuesta pasaba de los 400 KB de §3.3 (409 KB), sobre todo por los decimales largos. Medición con el escenario de QA (JSON del admin):

    | Escenario | Antes | Ahora | Con gzip |
    |---|---|---|---|
    | 300 láminas × 2 GML | 409 KB | 375 KB | 37 KB |
    | 212 × 3, escala real | — | 322 KB | 31 KB |

    Con un decimal, la venta difiere del valor exacto en a lo sumo 0.05 u por mes. El orden, los cuadres y el ajuste de Infantil se calculan con el valor sin redondear. Los GML de cada línea siguen llevando `genero_id`, `mundo_id` y `linea_id`. No se pueden deducir de la línea: la línea no tiene `genero_id`, `linea_id` es propio de cada GML y en VARIOS el mundo varía. Quitarlos obligaba a cambiar el contrato con la pantalla; queda como reserva si el tamaño vuelve a apretar (con eso se bajaría a unos 333 KB).
31. **Lecturas en vuelo en `calcular`.** La proyección del Flujo y el contexto de stock arrancan en paralelo. Si el año de la mesa o los resúmenes fallan o lanzan antes de usarlas, `calcular` espera a que terminen (`Promise.allSettled`) antes de responder, y desde que arrancan llevan un `.catch` que no hace nada: ningún rechazo queda sin manejar, y el permiso de `semaforoCobertura` cubre también esas lecturas. El tramo «año de la mesa y resúmenes» pasó a `anioYResumenes`.
32. **El aviso `k_infantil_extremo` escribe el factor con punto** («×0.40», con `formatearDecimal`), igual que la pantalla (punto 22).

## 14. Cambios 0.33.4: una sola escala de IMI y el indicador por comprador

Dos pedidos de Javier del 2026-12-11, construidos el mismo día sin ficha previa. Sale como **`0.33.4 · M16`**, parche: sin migración ni rutas nuevas; `GET /api/cobertura` suma campos. Decisiones 477 (bandas), 478 (por comprador) y 479 (versión). Hito: sección **AT** de `docs/pruebas/cowork-checklist.md`.

### 14.1 Cuatro bandas, una sola escala

Hasta `0.33.3` había dos escalas para el mismo número: el indicador contaba tres bandas (< 4 corto, 4–8 sano, > 8 sobrestock) y la grilla pintaba otro semáforo (rojo < 1, ámbar 1–4, verde 4–8, azul > 8). Javier pidió una sola, que ahora usan el indicador, la grilla, su leyenda y el Excel:

| Banda | Rango (meses) | Color |
|---|---|---|
| Quiebre | < 2 | rojo |
| Bajo | 2 a < 4 | naranja |
| Sano | 4 a 8, ambos incluidos | verde |
| Exceso | > 8 o «sin venta» | rojo con rayado |

- **Lectura del pedido.** Javier escribió «3–4» para Bajo y «< 8» para Exceso. Se tomó 2–4, para que entre 2 y 3 no quede un hueco sin banda, y > 8, que es lo que dice el resto del pedido. Si quiso otra cosa, se cambian los parámetros.
- **El borde se decide con el valor REAL** (decisión 480, `0.33.5`; en `0.33.4` se decidía con el redondeado). La celda muestra un decimal, pero 1,99 se ve «2.0» y es Quiebre, 3,99 se ve «4.0» y es Bajo, y 8,01 se ve «8.0» y es Exceso. El límite inferior de cada rango pertenece a la banda de arriba (2 es Bajo, 4 es Sano) y 8 exacto es Sano.
- **Parámetros.** `COBERTURA_POR_DEFECTO` suma `banda_quiebre: 2`; `banda_min` (4) y `banda_max` (8) no cambian. Los umbrales salen de los parámetros, no están fijos en el código. `VERSION_METODO_COBERTURA` pasa de 1 a 2, así que la caché de la cobertura se recalcula una vez al publicar. Si se construye la T3 (§2.2), la tabla necesitará la columna `banda_quiebre`.
- **El rayado del exceso.** Quiebre y exceso son rojos porque los dos son un problema, pero no pueden distinguirse solo por el tono. El exceso lleva un rayado a 135°: en la celda de la grilla, el rosa del quiebre con líneas blancas finas (el texto rojo mide 6,6:1 sobre el rosa y 8,2:1 sobre el blanco); en la barra y en la muestra del indicador, el rojo del quiebre con franjas rosas. Además, cada banda lleva siempre su nombre al lado del color: en los encabezados del indicador («Quiebre < 2»), en la tabla de la tarjeta del celular y en la leyenda de la grilla.
- **Colores de las cifras del indicador.** Quiebre y exceso en `text-quiebre`; Bajo en `text-alerta` y no en `text-aviso`, porque sobre el fondo gris de la fila Total `aviso` queda en 4,4:1 (no llega a AA) y `alerta` en 4,9:1; Sano en `text-exito`.
- **Código.** `BandaImi` pasa a `"quiebre" | "bajo" | "sano" | "exceso"` y `BANDAS_IMI` da el orden de pantalla y Excel. Desaparecen `ClaseSemaforo`, `claseSemaforo` y `CLASE_SEMAFORO`; la grilla usa `CLASE_BANDA` sobre `bandaDe`. `FilaIndicador` cambia `corto` / `sano` / `sobrestock` por `conteo`, `pct` y `pct_venta` por banda, que suman las líneas y 100.
- **Excel.** La hoja `indicador` trae «% líneas quiebre < 2», «% líneas bajo 2–4», «% líneas sano 4–8», «% líneas exceso > 8» y lo mismo en % de venta; `parametros` suma la fila «Bandas del IMI (meses)» con las cuatro.

### 14.2 Bloque «Por comprador»

Entre Total y el detalle por género, el indicador muestra una fila por comprador con las mismas columnas. En la pantalla, dos títulos separan los bloques («Por comprador» y «Por género»); en la hoja `indicador` del Excel, las filas se llaman «Comprador · *nombre*».

- **Quién es el comprador de una línea.** El responsable **activo** de la combinación género × mundo de alguno de los GML propios de la línea; es la misma regla que decide `mia` («Mis GM»). Como cada combinación tiene un solo responsable, una línea tiene a lo más un comprador por combinación; una que cruza combinaciones de dos responsables (Infantil por subgénero puede hacerlo) tiene dos.
- **Sin doble conteo en el Total.** Una línea con dos compradores cuenta en las dos filas, así que las filas por comprador pueden sumar más que el Total; el Total la cuenta una vez. La ayuda de la columna «Grupo» lo dice.
- **«Sin responsable»** va al final y solo si hay líneas sin responsable. Si nadie tiene combinaciones en el alcance, no hay bloque: sería una copia del Total. Salen solo los compradores con alguna línea, ordenados por nombre.
- **Alcance.** En pantalla respeta «Mis GM» y el interruptor de compras sin OC: con «Mis GM», salen los compradores de las líneas propias (el usuario y, si una línea es compartida, el otro). La hoja `indicador` del Excel, como el resto de esa hoja, usa todas las líneas con el mes y el interruptor de la pantalla.
- **Fuera de la caché.** El servidor lee en cada petición todas las asignaciones de `responsables_genero_mundo` (unas 40 filas) y los perfiles, y arma `responsables` después de la caché del resultado, como `mia` (`aplicarResponsables` en `src/lib/cobertura/responsables.ts`, pura). Un cambio de responsable se ve en la petición siguiente, sin tocar la clave. La misma lectura da las combinaciones del usuario para «Mis GM», que antes se leían aparte.
- **Nombre.** El del perfil; si no tiene, «Sin nombre». Nunca el correo: la lista llega a los cuatro roles y al Excel, y el servicio solo le pasa `id` y `nombre`.
- **Visibilidad.** Lo ven los cuatro roles. Es el defecto con el que se construyó; queda como **pregunta abierta para Javier** (¿el comprador debe ver la cobertura de los otros compradores?). Si dice que no, el parche es que el servidor no envíe `responsables` a ese rol y la pantalla no pinte el bloque.
- **API.** `CoberturaApi.responsables` (`{ id, nombre }[]`, por nombre) y `LineaCoberturaApi.responsables` (ids de perfil, sin repetir). `recortarParaRol` los conserva.

### 14.3 Pruebas

`tests/cobertura.compradores.test.ts` (nueva): regla del comprador con una, dos y ninguna combinación; asignación inactiva; nombre sin correo; no muta lo cacheado; «Sin responsable» solo si hace falta; sin bloque si nadie tiene combinaciones; Total sin doble conteo; respeta «Mis GM»; filas del Excel. En `tests/cobertura.calculo.test.ts`, C-6 prueba las cuatro bandas, los bordes 1,99, 3,99 y 8,01 y que los umbrales salen de los parámetros; `cobertura.vista`, `cobertura.render`, `cobertura.excel` y `cobertura.servicio` se actualizaron a las cuatro bandas y al bloque.

### 14.4 Rediseño del indicador (`0.33.6 · M16`, decisión 482)

Se hizo a partir de la maqueta de Javier del 2026-12-11. El cálculo y la API no cambian.

- **Tarjeta «Salud general del inventario».**
  - Subtítulo: «Compañía · *Mes año*», o «Mis GM · …» si ese filtro está activo.
  - A la derecha, las líneas activas.
  - Cuatro tarjetas de banda, cada una con el % de líneas en grande y el % de venta debajo. Su borde superior lleva el color de la banda; el del exceso va rayado.
  - Debajo, la barra de distribución (`role="img"`) con «+N sin stock ni venta».
- **Tablas separadas «Desempeño por comprador» y «Desempeño por género».** Las arma `TablaCobertura`, que se reutiliza también para la futura vista por agrupación de marca (ficha 16c).
  - Encabezados agrupados con `DataTable.grupos`.
  - Una pastilla por cifra; un 0.0 va en gris.
  - Al pasar el puntero, la fila toma `bg-marca-suave`.
  - Chip con el conteo de compradores o de géneros.
  - «Completa hasta» solo como % de líneas.
- **Celular:** las cuatro tarjetas en 2×2 y una tarjeta por fila.
