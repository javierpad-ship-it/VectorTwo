# M16 · Inicio: cobertura de líneas con IMI proyectado

> **Estado: especificación del `arquitecto` (opus), 2026-12-07. Sin respuestas de Javier. Pendiente de la revisión del `arquitecto-revisor` antes de construir.**
>
> - **Pedido de Javier (textual):** «la página de inicio debería ser esta». Adjuntó la especificación [`16-inicio-cobertura-lineas-spec-javier.md`](16-inicio-cobertura-lineas-spec-javier.md) (copiada sin cambios; en esta ficha, «la spec»), que replica la pestaña «Cobertura» de la Mesa de decisión GML 2027 del prototipo (Claudio). La spec no trae datos reales: el 120 000 de `inf27` es un parámetro.
> - **Número de módulo:** M16 (M15 es la última; M9a y M10, la PWA, siguen reservados). Commits `M16:`.
> - **Migración:** solo en la T3 (§2.2), con el marcador `0M16_parametros_cobertura`: toma la siguiente libre **por orden de cierre** (decisión 48). Con 08h en la `0054`, previsiblemente la `0055`. Si M16 cerrara antes que 08h, toma la `0054` y 08h corre a la `0055` (hay que actualizar el registro único de `docs/PLAN.md` §5): nunca se aplica una migración detrás de otra de número mayor. La T1 y la T2 no tienen migración.
> - **Versión propuesta:** la siguiente menor libre al cerrar, con sufijo `· M16` (previsiblemente `0.28.0 · M16` si 08h toma la `0.27.0`); la T3, la parche siguiente. Hito: sección **AF** de `docs/pruebas/cowork-checklist.md` (la AE es de 08h).
> - **Decisiones propuestas: 299 a 313, provisionales** (§9). Se registran en `docs/DECISIONES.md` al construir, corridas a la siguiente libre si otra ficha cierra antes. Ninguna cambia una decisión registrada.
> - Sin datos reales en pruebas: láminas «A» a «E», GML sintéticos, cifras inventadas (§6).

## 0. Punto de partida y mapeo de la spec a Vector2 (verificado en el árbol el 2026-12-07, HEAD `6ffc5ca`, `0.26.0 · M0 b`)

### 0.1 Qué muestra hoy Inicio

`src/app/(app)/page.tsx`: saludo con el rol, tres avisos que ya existen (desvíos sin revisar de 07i, `AvisoSeguimiento`; «Mesa de decisión: *n* pendientes» de 07j E2, `AccesoMesa`; llegadas vencidas de 08e, `AvisoLlegadasVencidas`; los tres solo para quien puede abrir su pantalla y sin ruido con 0) y dos tarjetas con el estado de construcción de M0 a M6. M14 no avisa en Inicio (avisa en Proyección y Flujo). El informe de UX del 2026-12-07 (`docs/ux/informe-ux-2026-12-07.md`, hallazgo M1 y cambio de fondo 5) pide que Inicio muestre lo que cada rol tiene pendiente y que el estado de los módulos pase a un enlace «Acerca de».

### 0.2 Mapeo dato por dato

Una «línea» de la spec es una **lámina activa** de la mesa de 07j (`laminas` + `lamina_gml`), que agrupa uno o más GML. Todo lo que la spec pide ya existe; lo que falta es poco y se resuelve sin tocar el flujo de M8 ni la mesa.

| Dato de la spec | Qué existe en Vector2 | Cómo se usa (sin recalcular) | Qué falta |
|---|---|---|---|
| Línea, composición | `laminas` (slug, `genero_id` = subgénero en Infantil, `mundo_id` nulo en «Otras», `es_otras`) y `lamina_gml` (un GML en una sola lámina activa, `rol` `propio` / `mal_clasificado`) | Las lee `leerLaminas` / `leerVinculos` de `src/lib/mesa/consultas.ts` (único archivo que nombra esas tablas) | Nada |
| `genero`, `subgenero`, `mundo` | `grupoPantallaDe` (`src/lib/mesa/laminas.ts`: `H` → Hombre, `M` → Mujer, `JOVENCITOS`, `JOVENCITAS`, `NINOS`, `NINAS`, `BEBE` → Infantil; `OTROS` no entra a la mesa); nombre del género y del mundo de la lámina (`ctx.generos`, maestros); `mezclaMundos` | Género = grupo de pantalla; subgénero = nombre del género de la lámina en Infantil; mundo = el de la lámina, o **VARIOS** si es «Otras» o si `mezclaMundos` da verdadero (los mal clasificados no cuentan) | Nada |
| Decisión por lámina (`cierre_26`, `total_27` decididos) | `decisiones_lamina` (solo inserción, versionada): la **aprobación vigente** (`aprobacionVigente`, `src/lib/mesa/decisiones.ts`) con `d_cierre.valor` y `d_siguiente.valor` (= tiendas + aperturas) | «Aprobada» = estado `aprobada`, `aprobada_con_cambios` o `desactualizada` (los tres con aprobación vigente). Se usa la aprobación vigente, no los ajustes posteriores sin aprobar (igual que la escritura de E2, §5.3 de 07j) | Nada |
| Propuesta Claudio | `mesa_corridas` + `mesa_valores_tienda` (por corrida × GML × tienda: `cierre` = c26, `siguiente` = p27); la corrida de referencia (`ctx.referencia`: la vigente o la última del año) | `CifrasAnioApi.claudio` de cada `LaminaResumenApi` (suma de tiendas actuales **con los ajustes por tienda guardados**, sin aperturas), que ya arma `armarResumen` en `src/lib/mesa/servicio.ts` | Extraer de `leerMesa` la parte que arma los resúmenes de todas las láminas (§3.4); hoy solo se llama por grupo |
| Ajustes por tienda y Benavides R512 | Ajustes: `decisiones_lamina.tiendas` de la última versión (`{ cierre, siguiente }` por tienda). Benavides: **apertura** de `clasificarTiendasMesa` (07j §5.2): nunca se guarda en `mesa_valores_tienda`; su valor es el ajustado si lo hay o, si no, el vigente de Vector2 de hoy de las filas de la apertura (`AperturaApi.final`); al aprobar queda en `d_siguiente.aperturas` | Sin decisión: `total_27 = claudio (con ajustes) + Σ aperturas.final`. Con decisión: `d_siguiente.valor`. Benavides **siempre suma** en `total_27`, como pide la spec | Nada. Benavides sin Vector2 y sin ajuste da `final = null`: se toma 0 con el aviso `apertura_sin_valor` |
| `vendido_ene_nov_26` | `ventaPorAgrupacion(ctx, gmlIds)` (función `venta_seguimiento` de 07i sobre `venta_stock_vigente`, tiendas, por GML × agrupación `[Y−2, Y−1, Y ene–k']`, con caché y semáforo) | Σ de la tercera posición de los GML de la lámina. **Solo lectura**: `venta_stock_vigente` no se toca | Nada |
| `stock_ini` (cierre de nov-26, tiendas + CD) | `leerContextoStock` (`src/lib/mesa/servicio-stock.ts`): `stockPorGml` = stock de **CD + tiendas activas** del cierre de `k'` con `leerStockFlujo` + `stockPorFila` del flujo, sin negativos, por GML × agrupación | Σ de los GML de la lámina (todas sus agrupaciones). Mismo contexto que ya usa la mesa (caché de 60 s por carga de `k'` y día) | Nada |
| `llegadas[13]` | El mismo contexto: `candidatasPorGml` (entregas **pendientes**, `pendientesPorEntrega`, de compras `borrador`, `confirmada` y `recibida`, `ESTADOS_MESA`, repartidas con `ingresosPorFila`; cada una con `periodo`, `vencida`, `pendiente` y `estado` logístico, que es `estimado` si y solo si la compra es borrador) y `recepcionesPorGml` (recepciones con su `recibida_periodo`) | §5.4: vencidas al primer mes; recepciones con `recibida_periodo > k'` en su mes; firmes y posibles por separado | Nada en el flujo ni en la mesa (no cambia `ingresosPorFila`, `ESTADOS_QUE_CUENTAN` ni `VERSION_METODO_FLUJO`) |
| `curva[12]` 2027 | Meses de `Y+1` de la proyección (M7, que ya reparte con las curvas vigentes de M6): `leerMesesDeAnio(d, proyeccionId, Y+1, gmlIds)` de `src/lib/proyeccion/consultas.ts` (regla 44 de M7: solo ese archivo lee `proyeccion_fila_anios`) | Curva de la lámina = Σ meses de `Y+1` de todas las filas de sus GML ÷ su total (§5.3), de la **proyección que mira la mesa** (`proyeccionMirada`: la en trabajo más reciente del año) | Nada |
| Ajuste Infantil (`inf27`) | No existe | §5.5 | Parámetro nuevo (§2) |
| Parámetros (banda, horizonte del promedio, `inf27`, llegadas) | No existen para esta métrica. `flujo_parametros.imi_min/imi_max` (4–8) son del IMI del Flujo, que es otra métrica (§5.7) | Constantes en la T1; tabla versionada desde la T3 (§2) | `parametros_cobertura` (§2.2) |
| Advertencia §9: compras de Infantil sin subgénero | **No aplica en Vector2**: toda línea de compra tiene GML y la base tiene los cinco subgéneros (decisión 219, que retiró ese aviso de la mesa porque nunca se disparaba) | Lo que sí puede pasar: llegadas o stock de GML **sin lámina** (por ejemplo, de `OTROS`) o de lotes sin reparto o sin agrupación resoluble. Se informan con sus unidades (§5.9) | Nada |
| Advertencia §9: origen de las llegadas (proveedor o contrato) | `proveedor_nombre` en cada entrega candidata; la tabla «Llegadas de …» de 08h §4.5 tiene la columna Proveedor | El detalle de las llegadas no se repite en Inicio: el clic lleva al Flujo (§4.4). «Contrato» no existe en Vector2 | Pregunta 8 |
| Advertencia §9: ene–mar 2028 aproximado | — | Se repiten los meses de calendario de `Y+1` (§5.2), con la nota visible | Nada |
| Advertencia §9: R512 sin stock inicial | Benavides abre en 2027: no tiene stock en `k'` | Suma venta y no stock; su abastecimiento llega en las compras. Nota visible | Nada |

### 0.3 Lo que esta ficha **no** cambia

El flujo de M8 (`calcularFlujo`, `ingresosPorFila`, el IMI de doce meses, `VERSION_METODO_FLUJO`), la mesa de 07j (sus cifras, su caché, su pantalla y su Excel salvo la hoja opcional de §4.6), `venta_stock_vigente` y las compras. Inicio solo **lee** lo que esos módulos ya calculan.

## 1. Objetivo

Que la primera pantalla de Vector2 diga, por género › mundo › línea, **cuántos meses de venta cubre el stock proyectado al cierre de cada mes** desde el primer mes sin publicar hasta diciembre del año que decide la mesa (hoy, dic-26 a dic-27), con un indicador arriba que resuma qué parte de las líneas está corta, sana o sobrestockeada y qué parte llega con stock a fin de 2027. Se arma con lo ya decidido en la mesa (o la propuesta de Claudio donde no hay decisión), el stock real publicado y las compras registradas, sin recalcular nada que otro módulo ya calcule. Lo que Inicio mostraba (avisos por rol) queda arriba, en una franja de pendientes.

## 2. Modelo de datos

### 2.1 T1 y T2: sin tablas nuevas

El cálculo se hace al leer (§3.4, §5.10). Los parámetros viven en una constante, `COBERTURA_POR_DEFECTO`, en `src/lib/cobertura/parametros.ts`, con los valores de la spec: banda 4–8, promedio de 3 meses, `objetivo_infantil = 120000` para el año 2027, llegadas `firmes_y_posibles`. El mes de corte y el horizonte **no son parámetros**: se derivan (§5.1).

### 2.2 T3: `parametros_cobertura` (migración `0M16_parametros_cobertura`; solo inserción, versionada)

Mismo patrón que `parametros_teoricos` de M15 (decisión 267): una fila por versión, la vigente es la de `version` máxima, nunca se edita una versión.

| Columna | Tipo | Nulo | Regla (igual a zod) / por qué | v1 (semilla) |
|---|---|---|---|---|
| `id` | `uuid` pk `default gen_random_uuid()` | no | | |
| `version` | `integer` | no | único; `check (version >= 1)`; la siguiente la asigna la función bajo candado | 1 |
| `banda_min` | `numeric(4,1)` | no | `check (banda_min > 0)` | 4,0 |
| `banda_max` | `numeric(4,1)` | no | `check (banda_max > banda_min and banda_max <= 36)` | 8,0 |
| `meses_promedio` | `smallint` | no | `check (meses_promedio between 1 and 12)`: cuántos meses siguientes promedia el denominador del IMI | 3 |
| `objetivo_infantil` | `integer` | sí | `check (objetivo_infantil is null or objetivo_infantil >= 0)`. Total de Infantil **con Benavides** del año `objetivo_infantil_anio`. Nulo = sin ajuste | 120000 |
| `objetivo_infantil_anio` | `integer` | sí | `check ((objetivo_infantil is null) = (objetivo_infantil_anio is null))` y `between 2024 and 2100`. *Por qué una columna de año:* el objetivo es de un año; cuando la mesa pase a decidir 2028, un 120 000 de 2027 no debe escalar 2028 en silencio (§5.5) | 2027 |
| `llegadas` | `text` | no | `check (llegadas in ('firmes_y_posibles', 'solo_firmes'))`: qué compras cuentan por defecto (la pantalla deja cambiarlo sin guardar, §4.3) | `firmes_y_posibles` |
| `nota` | `text` | no | 10 a 300 caracteres (qué cambió y por qué) | «Valores de la spec de Javier (2026-12-07)» |
| `perfil_id` | `uuid` → `perfiles(id)` `on delete set null` | sí | índice | nulo |
| `usuario_nombre` | `text` | no | 1 a 120 (sobrevive al borrado del perfil) | «Sistema» |
| `rol` | `text` | no | foto del rol del actor (sin `check` de catálogo, como `compra_etapa_cambios` de 08h) | `sistema` |
| `created_at` | `timestamptz` `default now()` | no | sin `updated_at` ni `activo`: tabla de solo inserción (excepción documentada como M14, 07i, 07j y M15) | |

- **Por qué tabla y no constante:** el objetivo de Infantil es una cifra de negocio que cambia más de una vez al año y Javier querrá saber quién la movió; con una constante, cambiarla exigiría publicar una versión. **Por qué no columnas en `parametros_teoricos`:** son precios de importación; cada cambio de objetivo crearía una versión de precios. **Por qué no en `flujo_parametros`:** la banda del Flujo gobierna el saldo por comprar (`C_m`) y las señales; mover la banda de Inicio no debe mover compras sugeridas (§5.7). Si Javier quiere una sola banda, es la pregunta 3.
- **Semilla v1** con `insert … select … where not exists (select 1 from public.parametros_cobertura)`, como M15: siempre hay una versión que citar, y desde la T3 la constante de §2.1 desaparece del código de producción (queda solo en las pruebas).
- Convenciones de `docs/PLAN.md` §3 y de las migraciones `0035` a `0053`: idempotente (`create table if not exists`, `create index if not exists`, `create or replace function`, `create or replace trigger`), sin `drop`, `delete`, `truncate` ni `do $$`, cuerpos sin `--`. RLS activo **sin políticas**; `revoke all … from public, anon, authenticated`; `grant select, insert` a `service_role`. Trigger de inmutabilidad por fila y por sentencia (`tg_parametros_cobertura_inmutable`) que solo admite poner `perfil_id` en nulo (cascada `set null`). Entra en la lista de tablas de solo inserción de `docs/PLAN.md`. Última sentencia: `insert into public.migraciones_aplicadas (nombre, nota) values ('00NN_parametros_cobertura', '…') on conflict (nombre) do nothing`.
- **Función** `guardar_parametros_cobertura(p_base_version int, p_parametros jsonb, p_actor jsonb)`, `plpgsql`, `security invoker`, `set search_path = ''`, `execute` solo para `service_role`: `pg_advisory_xact_lock` propio; si la vigente no es `p_base_version` → `{ ok: false, motivo: 'parametros_cambiaron', version }` (sin `raise`, patrón M15); redondea a la precisión de cada columna; si todo coincide con la vigente → `{ ok: true, sin_cambios: true }` sin escribir; si no, inserta `version + 1`. La API nunca escribe en la tabla directamente: solo `.rpc(` (prueba estática como la de M15).
- Inocua para el código publicado (solo crea una tabla y una función). Se aplica con el MCP **en `vector-two`, nunca en `lukers-compras`**, antes del código de la T3, tras el humo (`scripts/humo-0M16.sql`, dos pasadas en local).

### 2.3 Diagrama

```
laminas · lamina_gml · decisiones_lamina · mesa_corridas + mesa_valores_tienda ─► resumenesDeLaminas (mesa, extraído de leerMesa) ─► cierre, total_27, aperturas, estado
venta_stock_vigente ─► venta_seguimiento (07i) ─► ventaPorAgrupacion ─► vendido Y ene–k'
venta_stock_vigente ─► stock_flujo(k') ─► stockPorFila ─┐
compras (borrador, confirmada, recibida) ─► leerRegistrosCompras + ingresosPorFila ─┴► leerContextoStock (mesa, caché 60 s) ─► stock_ini, llegadas por mes (firmes / posibles)
proyección en trabajo del año ─► leerMesesDeAnio(Y+1) ─► curva por lámina
parametros_cobertura (T3; antes, constante) ─┐
                                              └► src/lib/cobertura/calculo.ts (puro) ─► GET /api/cobertura ─► Inicio (indicador + grilla) · Excel «cobertura»
```

## 3. Contratos de API

Convenciones de M1 a M15: `ok` / `errorConCodigo` / `errorConDetalle` / `leerCuerpo` de `src/lib/api/respuestas.ts`, zod 4 `strictObject`, respuesta `{ data }` o `{ error, codigo }`; cada handler empieza con su guard (prueba estática y `tests/api.guards.roles.test.ts`); datos solo con `supabaseAdmin()` desde el servicio. La query string se lee con `leerConsultaDireccion` (un parámetro repetido da `400`). Lecturas pesadas con el semáforo de la decisión 147 (`503 lectura_lenta`, compartido con M14, 07i y la mesa).

### 3.1 Rutas

| Ruta | Método | Guard | Entrada (zod) | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/cobertura` | GET | `requireUser` (los cuatro roles, §4.1) | `coberturaQuerySchema` (abajo) | `CoberturaApi` | `400` consulta inválida; `409 sin_mes` (no hay ningún mes publicado); `503 lectura_lenta`; `500` sin detalles. **No** da error si la mesa no tiene láminas o no tiene corrida: responde `200` con `estado` (§3.3) |
| `/api/cobertura/parametros` (T3) | GET | `requireUser` | — | `{ vigente: ParametrosCoberturaApi, historial: ParametrosCoberturaApi[] /* las 20 últimas */ }` | `500` |
| `/api/cobertura/parametros` (T3) | POST | `requirePlanner` (admin, planner y gerente de compras, decisión 275) | `guardarParametrosCoberturaSchema` (abajo) | `{ vigente: ParametrosCoberturaApi, sin_cambios: boolean }` (`200`; `201` si creó versión) | `400` validación; `409 parametros_cambiaron` («Otra persona cambió los parámetros: recarga»); `500` |

### 3.2 Esquemas (`src/lib/cobertura/esquemas.ts`)

```ts
export const LLEGADAS_COBERTURA = ["firmes_y_posibles", "solo_firmes"] as const;

/** GET /api/cobertura. Todo opcional: el servidor deriva corte, año y horizonte (§5.1). */
export const coberturaQuerySchema = z.strictObject({
  llegadas: z.enum(LLEGADAS_COBERTURA, "llegadas debe ser firmes_y_posibles o solo_firmes.").optional(), // sin él, el de los parámetros vigentes
});

/** POST /api/cobertura/parametros (T3). */
export const guardarParametrosCoberturaSchema = z
  .strictObject({
    base_version: z.number().int().min(1),
    banda_min: z.number().gt(0).max(36).multipleOf(0.1),
    banda_max: z.number().gt(0).max(36).multipleOf(0.1),
    meses_promedio: z.number().int().min(1).max(12),
    objetivo_infantil: z.number().int().min(0).max(100_000_000).nullable(),
    objetivo_infantil_anio: z.number().int().min(2024).max(2100).nullable(),
    llegadas: z.enum(LLEGADAS_COBERTURA),
    nota: z.string().trim().min(10).max(300),
  })
  .refine((p) => p.banda_max > p.banda_min, { message: "El máximo de la banda debe ser mayor que el mínimo.", path: ["banda_max"] })
  .refine((p) => (p.objetivo_infantil === null) === (p.objetivo_infantil_anio === null), { message: "El objetivo de Infantil va con su año.", path: ["objetivo_infantil_anio"] });
```

El actor (`perfil_id`, `usuario_nombre`, `rol`) sale de la sesión, nunca del cuerpo.

### 3.3 Tipos (`src/lib/cobertura/tipos-api.ts`)

```ts
export type Imi = number | "inf" | null;            // número sin redondear; "inf" = stock > 0 y venta futura 0; null = sin dato
export type BandaImi = "corto" | "sano" | "sobrestock";
export type ClaseSemaforo = "i0" | "i1" | "i2" | "i3";

export type ParametrosCoberturaApi = {
  version: number | null;                            // null en T1 (constante)
  banda_min: number; banda_max: number; meses_promedio: number;
  objetivo_infantil: number | null; objetivo_infantil_anio: number | null;
  llegadas: "firmes_y_posibles" | "solo_firmes";
  nota: string | null; usuario_nombre: string | null; created_at: string | null;
};

export type LineaCoberturaApi = {
  lamina_id: string;
  titulo: string;
  grupo: "hombre" | "mujer" | "infantil";
  subgenero: string | null;                          // solo Infantil (nombre del género de la lámina)
  mundo: string;                                     // "VARIOS" en «Otras» y con mundos mezclados
  mundo_id: string | null;
  es_otras: boolean;
  gml: { id: string; genero_id: string; mundo_id: string; linea_id: string; nombre: string }[];  // para «Mis GM» y los enlaces
  aprobada: boolean;
  estado: EstadoLamina;                              // el de la mesa
  fuente: { cierre: "aprobado" | "claudio" | null; siguiente: "aprobado" | "claudio" | "claudio_escalado" | null };
  cierre: number | null;                             // cierre de Y usado
  vendido: number;                                   // venta real de Y de enero a k' (tiendas)
  total_siguiente: number | null;                    // total de Y+1 usado (con aperturas y, si aplica, escalado)
  aperturas: number;                                 // parte de Benavides en total_siguiente
  stock_ini: number;
  llegadas_firmes: number[];                         // largo = meses.length
  llegadas_posibles: number[];                       // siempre viajan; la pantalla suma o no según el interruptor
  llegadas_vencidas: number;                         // parte de llegadas[0] que viene de meses ≤ k'
  venta: number[];                                   // largo = meses.length
  venta_extra: number[];                             // los meses_promedio siguientes al último (repetidos de Y+1, §5.2)
  curva_origen: "proyeccion" | "grupo" | "plana";
  avisos: CodigoAvisoLinea[];
};

export type CodigoAvisoLinea =
  | "sin_plan"                 // sin decisión y sin corrida de Claudio: no hay venta que proyectar
  | "cierre_menor_que_vendido" // el cierre de Y es menor que lo ya vendido: el resto del año queda en 0
  | "apertura_sin_valor"       // Benavides sin ajuste ni Vector2: se toma 0
  | "curva_de_grupo"           // la lámina no tiene filas en Y+1: curva de su subtotal
  | "curva_plana"              // ni la lámina ni su subtotal tienen filas: 1/12 por mes
  | "gml_inactivo";            // algún GML de la lámina está desactivado en el árbol

export type CoberturaApi = {
  version_metodo: number;                            // VERSION_METODO_COBERTURA (§5.10)
  estado: "ok" | "sin_laminas" | "sin_corrida";      // sin_corrida: hay láminas pero ninguna corrida motor del año
  anio: number;                                      // Y: el año de la mesa (cierre de Y, objetivo de Y+1)
  k_prima: string;                                   // mes de corte del stock, aaaa-mm
  meses: string[];                                   // k'+1 … dic(Y+1), aaaa-mm
  llegadas: "firmes_y_posibles" | "solo_firmes";     // con qué se calcularon end/avg del servidor
  parametros: ParametrosCoberturaApi;
  corrida: { id: string; k_prima: string; vigente: boolean } | null;
  proyeccion_curva: { id: string; nombre: string } | null;
  infantil: { objetivo: number; anio: number; aprobado: number; claudio_sin_decision: number; k: number | null; aplicado: boolean; motivo: "sin_objetivo" | "otro_anio" | "sin_claudio" | null } | null;
  lineas: LineaCoberturaApi[];
  avisos: { codigo: CodigoAvisoCobertura; texto: string; unidades?: number; enlace?: string }[];
  calculado_at: string;
};

export type CodigoAvisoCobertura =
  | "corrida_desactualizada"   // la corrida de referencia es de un k' anterior: recalcular Claudio
  | "vencidas_al_primer_mes"   // llegadas de meses ≤ k' sumadas al primer mes (08e: cerrar o reprogramar)
  | "llegadas_sin_lamina"      // pendientes de GML sin lámina activa (p. ej. OTROS)
  | "stock_sin_lamina"         // stock de k' de GML sin lámina activa
  | "sin_reparto"              // lotes sin reparto guardado (no se ubican en ningún GML)
  | "sin_clave"                // unidades sin agrupación de marca resoluble
  | "llegadas_fuera"           // pendientes con mes posterior a dic(Y+1): no entran en la grilla
  | "anio_anterior"            // la mesa de año(k') aún no tiene corrida ni decisiones: se mira la de Y = año(k') − 1 (§5.1)
  | "proyeccion_ausente";      // sin proyección en trabajo del año: todas las curvas son planas
```

**Qué calcula el servidor y qué la pantalla.** El servidor manda por línea los insumos ya resueltos (`stock_ini`, llegadas firmes y posibles, `venta`, `venta_extra`) y los avisos. `end`, `avg`, `imi`, los agregados y el indicador los calcula **la misma función pura** (`src/lib/cobertura/calculo.ts`) en el servidor (para el Excel de la Mesa y las pruebas) y en el navegador (para filtrar por género, mundo, texto, «Mis GM» y el interruptor de llegadas sin volver a pedir nada). *Por qué:* el cálculo por lámina son 13 sumas; repetir la petición por cada filtro costaría más que mandar 300 láminas × 13 meses (≈ 120 KB comprimibles). Tamaño máximo de la respuesta: 400 KB (se mide en `qa`).

### 3.4 Servicio (`src/lib/cobertura/servicio.ts`, solo servidor)

Reutiliza sin copiar:

- **De la mesa:** `leerCtx(anio)`, `proyeccionMirada`, `leerContextoStock` (vía `contextoStockDe`), `ventaPorAgrupacion`, `valoresDeCorrida`, `leerEstadoLaminas`, `leerLaminas`, `leerVinculos`, `leerVector2`, `mezclaMundos`, `grupoPantallaDe`, `aprobacionVigente`, `dCierreDe`, `dSiguienteDe`, `totalAperturas`. **Cambio aditivo único:** extraer de `leerMesa` la función `resumenesDeLaminas(ctx, proy, grupo: GrupoPantalla | null)` que devuelve los `LaminaResumenApi` (y el estado de cada lámina) de un grupo o de todos, sin filtros de pantalla; `leerMesa` pasa a llamarla con su grupo. Prueba: la salida de `GET /api/mesa` es idéntica antes y después sobre el caso sintético de `tests/mesa.fixture.ts` (C-12).
- **De la proyección:** `leerMesesDeAnio(d, proyeccionId, Y+1, gmlIds)`.
- **De responsables:** las combinaciones del usuario (M1b, como `combinacionesDe` del flujo) para marcar «Mis GM» en el navegador; viajan aparte del resultado cacheado (§5.10).

No lee ninguna tabla por su cuenta salvo `parametros_cobertura` (T3), desde `src/lib/cobertura/consultas.ts`, único archivo que la nombra (prueba estática).

## 4. Pantallas

### 4.1 Quién ve Inicio

| Rol | Franja de pendientes | Indicador y grilla | Clic en una línea | Parámetros |
|---|---|---|---|---|
| `admin` | Desvíos 07i, Mesa pendientes, Llegadas vencidas | Todo, abre en «Todas» | Su lámina en la Mesa; icono «Llegadas» al Flujo | Ve y edita (T3) |
| `planner` | Ídem | Todo, abre en «Todas» | Ídem | Ve y edita (T3) |
| `gerente_compras` | Ídem (ya ve Planificación y cierra llegadas, decisión 275) | Todo; abre en **«Mis GM»** si tiene combinaciones, si no en «Todas» | Ídem | Ve y edita (T3) |
| `comprador` | Lo que su rol ve hoy (ninguno de los tres avisos le aplica) y el botón «Nueva compra» | **Todo**, abre en **«Mis GM»** si tiene combinaciones; puede pasar a «Todas» | Al Flujo (no ve Planificación) | Ve (solo lectura) |

«Mis GM» es un **filtro, no un permiso** (decisión 28 de M1b, ficha 08 regla 9): una lámina es «mía» si alguno de sus GML tiene un género × mundo del que soy responsable. La decisión 297 de 08h (el comprador ve solo sus llegadas) es de las tablas de llegadas y no se extiende aquí; si Javier quiere que el comprador vea solo sus GM, es la pregunta 2.

### 4.2 Orden de la página (`src/app/(app)/page.tsx`)

1. **Cabecera:** «Hola, *nombre*» y el rol en una línea (sin el texto «se está construyendo módulo por módulo»).
2. **Franja «Pendientes»** (conciliación con el informe de UX, M1): los tres avisos que ya existen (`AvisoSeguimiento`, `AccesoMesa`, `AvisoLlegadasVencidas`), con sus mismas condiciones de rol, en una fila compacta de tarjetas pequeñas (`Alert` en tono `aviso` o `info`, cada una con su enlace); sin pendientes, la franja no se pinta. Para los roles que pueden crear compras (los cuatro, 08g), el botón «Nueva compra» al final de la franja. **Se monta antes que el tablero y no espera su carga**: cada aviso pide lo suyo como hoy.
3. **Cobertura de líneas** (§4.3 y §4.4), un componente cliente (`src/components/inicio/cobertura.tsx`) que pide `GET /api/cobertura` con esqueleto de carga y «Reintentar» si responde `503` o falla la red.
4. **El estado de los módulos** sale de Inicio y pasa a **`/acerca`** («Acerca de Vector2»), la misma lista de hoy, enlazada desde la versión al pie del menú (`sidebar.tsx`). `puedeVerRuta` trata `/acerca` como `/` (todos los roles), sin entrada en el menú.

Los pendientes nuevos del informe de UX para comprador y gerente (mis huecos en falta o quiebre, mis borradores, embarques con hitos vencidos, compras por aprobar) **no** entran en M16 (§7): dependen de 08h (etapas) y tienen su propia ficha. La franja queda preparada para sumarlos (una lista de tarjetas por rol).

### 4.3 Vista 1: indicador resumen (spec §5)

- **Título:** «Cobertura de líneas · IMI a 3 meses» (el 3 sale de `meses_promedio`). Debajo, una línea de ayuda y el enlace «¿Cómo se calcula?» que despliega la nota de la spec §6: la fórmula de §5.2 en palabras, el corte («Stock real de tiendas y CD al cierre de *nov-26*»), qué llegadas cuentan, que ene–mar 2028 repite ene–mar 2027, que Benavides suma venta y no stock y, si aplica, el ajuste de Infantil con sus cifras («Infantil 2027 ajustado a 120 000 u con Benavides: aprobado 50 000 u; las líneas sin decisión se escalan ×0,70»).
- **Controles** (una barra, `chips.tsx` y `Select`): selector **«Indicador de IMI al cierre de [mes]»** con los meses de la grilla (por defecto, el primero: hoy dic-26); chips **«Mis GM» / «Todas»** (solo si el usuario tiene combinaciones); interruptor **«Incluir compras sin OC»** (`switch.tsx`; encendido si los parámetros dicen `firmes_y_posibles`; antes de 08h el rótulo es «Incluir borradores»); botón **«Descargar Excel»**; para `requirePlanner`, **«Parámetros»** (T3).
- **Tabla** (`DataTable`), filas Total, Hombre, Mujer, Infantil; columnas: Líneas · % líneas < 4 · Sano 4–8 · > 8 · % ponderado por venta < 4 · Sano · > 8 · Cobertura 2027 completa % líneas · % venta (los rótulos de banda salen de los parámetros). Porcentajes con un decimal. Colores de la spec: < 4 rojo (`text-alerta`), sano verde (`text-exito`), > 8 azul (`text-marca-oscura`). Un grupo sin líneas con IMI muestra «—».
- **Celular (390 px):** una tarjeta por fila (Total arriba), con las tres bandas como barra apilada y los porcentajes debajo.

### 4.4 Vista 2: grilla de cobertura (spec §6)

- **Filtros** (en la URL, `?genero=hombre&mundo=<id>&q=…&mes=2026-12&mio=1`, para compartir el enlace): género (Hombre, Mujer, Infantil; por defecto el primero con líneas, o el de «Mis GM»); mundo (todos o uno de los del género; en Infantil, `subgénero · mundo`); búsqueda por texto en el título de la lámina y los nombres de sus GML (misma regla que `coincideBusqueda` de la mesa); «Quitar filtros».
- **Jerarquía en una sola tabla** (`DataTable` con `claseFila`; no `TablaAgrupada`, porque sus tablas por grupo no alinean las 13 columnas): fila **Total** del género o del filtro (fondo `neutro-suave`, negrita); filas **subtotal por mundo** (en Infantil, `subgénero · mundo`), plegables con un clic (abiertas por defecto si el filtro deja ≤ 40 líneas); **líneas** dentro de cada grupo, de mayor a menor venta de la grilla. Subtotales ordenados también por venta; en Infantil, por el orden del subgénero y luego por venta.
- **Columnas:** Línea (fija a la izquierda; título, chip «Aprobada» si tiene aprobación vigente, chip «×0,70» si se escaló por el objetivo de Infantil, punto de aviso si tiene `avisos` con su texto en `title` y en el lector de pantalla) · Stock cierre *nov* · Llega *dic-26 a dic-27* (Σ de la grilla; `title`: «Firmes 1 200 u · sin OC 800 u · de meses vencidos 100 u») · Venta Mesa *dic-26 a dic-27* (Σ `venta` de la grilla) · 13 columnas de IMI (rótulo `dic-26` … `dic-27`).
- **Celda de IMI:** una decimal (`1,8`); «99+» si el valor redondeado es ≥ 99; «sin venta» si es `inf`; «—» si es nulo. Tooltip (`title` y texto para lector de pantalla): «*dic-26*: stock fin de mes *900* u · venta prom. 3 meses siguientes *500* u». El color sigue el semáforo de la spec §6, calculado sobre el valor redondeado (R-6):

| Clase | Rango | Estilo (kit actual) |
|---|---|---|
| `i0` | < 1 | fondo `#FBE3E1`, texto `#9B1C12`: dos tokens nuevos en `globals.css`, `--quiebre-suave` y `--quiebre` (no hay tokens con esos valores; `alerta` es naranja) |
| `i1` | 1 a < `banda_min` | `bg-aviso-suave text-aviso` (ámbar) |
| `i2` | `banda_min` a `banda_max` | `bg-exito-suave text-exito` (verde) |
| `i3` | > `banda_max` o «sin venta» | `bg-marca-suave text-marca-oscura` (azul) |
| — | nulo | sin color |

- **Clic en la línea** (decisión 310): para admin, planner y gerente, el título abre **su lámina en la Mesa** (`/planificacion/mesa?grupo=<grupo>&lamina=<id>`, enlace que la mesa ya entiende, `leerFiltrosUrl`); un icono «Llegadas» al lado abre el **Flujo** con sus llegadas. Para el comprador, el título abre el Flujo. Destino en el Flujo: con un solo GML, `/compras/flujo?genero_id=…&mundo_id=…&linea_id=…` y, desde 08h, además `&llegadas=linea:<clave del GML>` (la sección «Llegadas de …» de 08h §4.5, con proveedor, estado y embarque de cada llegada, y su cuadre); con varios GML («Otras»), el Flujo filtrado por género (y mundo, si la lámina tiene uno), donde la misma sección se abre sola (08h §4.5 a).
- **Vacíos:** `estado = "sin_laminas"` → `EmptyState` «La mesa de decisión aún no tiene láminas. *(admin)* Créalas en Planificación › Mesa de decisión anual con «Crear láminas desde Vector2»»; `estado = "sin_corrida"` → `Alert` «La mesa de *2026* no tiene corrida de Claudio: las láminas sin decisión no tienen venta. Recalcula en la Mesa.» y las líneas sin plan con «—»; filtro sin resultados → «Ninguna línea con este filtro».
- **Avisos generales** (`CoberturaApi.avisos`) en una lista plegada bajo el título, con unidades y enlace (p. ej. «100 u de llegadas de meses ya cerrados se sumaron a dic-26: ciérralas o reprográmalas» → Viajes y embarques › Por cerrar, solo para quien puede cerrar).
- **Celular:** la tabla con scroll horizontal y la columna Línea fija; los subtotales plegados por defecto.

### 4.5 Parámetros (T3)

Modal «Parámetros de cobertura» (`modal.tsx`, `form.tsx`): banda mínima y máxima, meses del promedio, objetivo de Infantil y su año (vacío = sin ajuste), llegadas por defecto y nota obligatoria; muestra la versión vigente, quién y cuándo, y el historial (20 últimas). Validaciones en pantalla iguales a zod: máximo > mínimo; objetivo y año juntos; nota de 10 a 300. Guardar sin cambios avisa «Sin cambios» y no crea versión. El comprador ve el modal en solo lectura.

### 4.6 Excel (spec §7)

Botón «Descargar Excel» en Inicio: el navegador arma con SheetJS (`@e965/xlsx`, como `src/lib/mesa/excel.ts`) el archivo `Cobertura <aaaa-mm-dd>.xlsx` con:

- hoja **`cobertura`**, una fila por línea, **todas las líneas** (no solo las filtradas; el filtro de pantalla no recorta el archivo): Género · Subgénero · Mundo · Línea · Stock cierre *nov-26* · Llega *dic-26 a dic-27* · Venta Mesa *dic-26 a dic-27* · `IMI <mes>` × 13 (número redondeado a un decimal, sin tope de 99; «sin venta» si es ∞; vacío si es nulo). Las llegadas, con el interruptor tal como está en pantalla;
- hoja **`indicador`**: la tabla de §4.3 para el mes elegido;
- hoja **`parametros`**: versión, banda, meses del promedio, objetivo de Infantil, llegadas, `k'`, año de la mesa, corrida y proyección usadas, fecha y hora.

Además (pregunta 6, por defecto sí, T3): la misma hoja `cobertura` en el Excel de la Mesa (`GET /api/mesa/exportar` suma `cobertura: LineaCoberturaApi[]`), para que el Excel de la mesa siga siendo el del prototipo.

## 5. Reglas de negocio (cada una con su prueba vitest en `tests/cobertura.*.test.ts`)

### 5.1 Corte, año de la mesa y horizonte (R-1)

- **Mes de corte** = `k'` = último mes publicado en M5 (`hastaPorDefecto` sobre las cargas publicadas, el mismo de la mesa, decisión 182). El stock inicial es el del cierre de `k'`.
- **Año de la mesa** `Y` = `año(k')` si la mesa tiene al menos una corrida `motor` o una decisión de ese año; si no, `año(k') − 1` (aviso `anio_anterior`: «La mesa de 2027 aún no tiene corrida: se usan las decisiones de 2026»). *Por qué:* al publicar enero, la mesa del año nuevo nace vacía hasta que alguien recalcula Claudio; mientras tanto, lo decidido el año anterior sigue siendo el plan de `Y+1`.
- **Horizonte** = `k'+1 … dic(Y+1)`. Caso actual: `k' = nov-26`, `Y = 2026` → `dic-26 … dic-27`, 13 meses, como la spec. Con `k' = oct-26` son 14 (nov-26 a dic-27); con `k' = dic-26`, 12 (ene-27 a dic-27). Si el horizonte quedara vacío (`k' ≥ dic(Y+1)`), `estado = "sin_corrida"` con el texto de §4.4.
- El «horizonte de la grilla, 13 meses» y el «mes de corte nov-26» de la spec §8 **no son parámetros**: son el caso actual de esta regla.

### 5.2 Venta por mes de una línea (R-2)

Con `M` = meses de la grilla, `R` = los de `M` que caen en `Y` (el resto del año en curso) y `S` = los de `M` que caen en `Y+1`:

- `resto_Y = max(0, cierre − vendido)`, con `vendido` = venta real de `Y` de enero a `k'` (tiendas). Se reparte en `R` en proporción a `curva[mes de calendario]` normalizada sobre esos meses (si la curva suma 0 en `R`, en partes iguales). Con un solo mes en `R` (caso actual, dic-26) es `venta[dic-26] = max(0, cierre_26 − vendido_ene_nov_26)`, exactamente la spec.
- `venta[m] = total_siguiente × curva[mes de calendario de m]` para `m ∈ S`.
- `venta_extra` (los `meses_promedio` meses posteriores a `dic(Y+1)`) = la venta del mismo mes de calendario de `Y+1` (ene–mar 2028 = ene–mar 2027).
- Sin plan (`cierre` o `total_siguiente` nulos), la parte correspondiente es 0 y la línea lleva `sin_plan`.
- Las ventas no se redondean (se muestran sin decimales).

### 5.3 Curva de `Y+1` de una lámina (R-3)

`curva[mes] = Σ meses de Y+1 de todas las filas (base, por tienda y aperturas) de los GML de la lámina ÷ su total`, leída de la proyección que mira la mesa (`proyeccionMirada`). Si la lámina no tiene filas con total > 0 en `Y+1`: la curva de su subtotal (mismo género, o subgénero, y mundo; aviso `curva_de_grupo`); si tampoco: 1/12 por mes (aviso `curva_plana`). Sin proyección en trabajo del año: todas planas y aviso general `proyeccion_ausente`. La curva siempre suma 1 (prueba).

### 5.4 Llegadas por mes (R-4)

Del contexto de stock de la mesa (`ESTADOS_MESA` = borrador, confirmada, recibida), por GML de la lámina:

- **Entrega pendiente** (`candidata`): si su `periodo ≤ k'` (vencida), suma en el **primer mes** de la grilla y en `llegadas_vencidas`; si cae dentro del horizonte, en su mes; si es posterior a `dic(Y+1)`, no entra (aviso general `llegadas_fuera` con sus unidades).
- **Recepción** con `recibida_periodo > k'`: suma en su mes (ya llegó, pero el stock publicado aún no la trae: es lo que hace el flujo, `ingresos.ts`). Con `recibida_periodo ≤ k'` no suma nada: ya está en el stock publicado.
- **Cierre de 08e** (recepción dirigida con `cierre_id`, siempre en un mes `≤ k'`): no suma nada y saca la entrega de lo pendiente. Coherente con la **decisión 262**: recibir o cerrar nunca mueve el stock real, solo sale de «por recibir».
- **Firme / posible:** firme = compra `confirmada` o `recibida`; posible = `borrador` (estado logístico `estimado`). **Antes de 08h** «posible» es todo borrador. **Después de 08h** es lo mismo: las etapas `negociacion` a `aprobacion_sa` son exactamente los borradores, y `desestimada` es `cancelada`, que no se lee (08h §2.1, decisión 283). Por eso esta regla no cambia cuando llegue 08h: solo cambia el rótulo del interruptor («Incluir compras sin OC») y del tooltip.
- **Qué suma al stock proyectado:** con `firmes_y_posibles` (por defecto, la spec), firmes + posibles; con `solo_firmes`, solo firmes. Las dos series viajan siempre (§3.3).
- Lotes sin reparto guardado y unidades sin agrupación resoluble **no** se ubican en ninguna lámina (no se inventa un reparto): avisos generales `sin_reparto` y `sin_clave` con sus unidades, como la nota de la mesa.

### 5.5 Ajuste de Infantil (R-5)

Solo si `objetivo_infantil` no es nulo **y** `objetivo_infantil_anio = Y+1` (si no, `infantil.aplicado = false` con `motivo` `sin_objetivo` u `otro_anio`). Sobre las láminas del grupo Infantil:

- `aprobado = Σ d_siguiente.valor` de las que tienen aprobación vigente (con Benavides); no se tocan.
- `claudio_sin_decision = Σ (claudio con ajustes + aperturas)` de las demás.
- `k = max(0, objetivo − aprobado) ÷ claudio_sin_decision`; cada lámina sin decisión usa `total_siguiente = (claudio + aperturas) × k` y `fuente.siguiente = "claudio_escalado"`.
- Si `claudio_sin_decision = 0`: no se escala (`k = null`, `motivo = "sin_claudio"`).
- El cierre de `Y` no se escala. Hombre y Mujer no tienen objetivo.
- Este ajuste existe **solo en Inicio**: no cambia la mesa ni la proyección. Por eso la línea muestra el chip «×k» y la nota dice las cifras.

### 5.6 IMI de una línea (R-6)

```
st = stock_ini
para cada mes i de la grilla:
    st      = max(0, st + llegadas[i] − venta[i])      # sin stock, el mes siguiente parte de 0
    end[i]  = st
    avg[i]  = (Σ venta de los meses_promedio siguientes a i, usando venta_extra al final) ÷ meses_promedio
    imi[i]  = avg > 0 ? end ÷ avg : (end > 0 ? ∞ : null)
```

- `end = 0` con `avg > 0` da IMI **0,0** (no nulo): clase `i0`.
- **Clasificación sobre el valor redondeado a un decimal** (mitad hacia arriba, con tolerancia de 1e-9): 3,96 se muestra «4,0» y es sano; 8,04 es «8,0» y es sano; 8,05 es «8,1» y es sobrestock. *Por qué:* que el color nunca contradiga el número que se lee (decisión 306).
- Banda: `corto` si < `banda_min`; `sano` si entre `banda_min` y `banda_max`, ambos incluidos; `sobrestock` si > `banda_max` o ∞; nulo no tiene banda.
- Semáforo: `i0` < 1; `i1` de 1 a < `banda_min`; `i2` sano; `i3` sobrestock. El umbral 1 es fijo (spec §6).
- «99+» si el valor redondeado es ≥ 99.

### 5.7 Nombre de la métrica (R-7)

Vector2 ya tiene dos coberturas con otro cálculo: el **IMI del Flujo** (stock ÷ promedio de los **doce** meses siguientes, sin tope en 0, con la banda de `flujo_parametros`) y la **cobertura de la mesa** (stock + llegadas ÷ venta mensual media de `Y+1`). Esta es una tercera: en pantalla y en el Excel se llama siempre **«IMI a 3 meses»** (con el número de `meses_promedio`), nunca «IMI» a secas, y la ayuda dice en qué se diferencia del Flujo. Su banda es propia (§2.2); la del Flujo no se toca.

### 5.8 Agregados e indicador (R-8)

- **Subtotales y totales** (mundo, subgénero · mundo, género, filtro): `END[i] = Σ end[i]`, `AVG[i] = Σ avg[i]` de sus líneas, e `IMI[i] = imi(END[i], AVG[i])` con la misma función. **Nunca se promedian IMI.** El stock, las llegadas y la venta del subtotal son sumas.
- **Indicador** (para el mes elegido `i`, por Total, Hombre, Mujer, Infantil, y respetando «Mis GM»):
  - Líneas = las de IMI no nulo en `i`.
  - % líneas por banda = conteo por banda ÷ Líneas (∞ cuenta como > 8).
  - % ponderado = Σ `venta_Y+1` (enero a diciembre de `Y+1`, `Σ venta[m ∈ S]`) de las líneas de la banda ÷ Σ `venta_Y+1` de las líneas con IMI no nulo. Si el divisor es 0: «—».
  - Cobertura completa, % líneas = líneas con `venta_Y+1 > 0` **y** `end > 0` en todos los meses de la grilla ÷ líneas con `venta_Y+1 > 0`. % venta = lo mismo ponderado por `venta_Y+1`. (La spec no dice si el numerador se limita al divisor; se limita, para que el porcentaje no pase de 100.)
  - Total = Hombre + Mujer + Infantil (las líneas, no los porcentajes).

### 5.9 Universo de líneas y cuadres (R-9)

- Entran las láminas **activas** de los tres grupos de pantalla con al menos un GML. Un GML desactivado en el árbol sigue sumando su stock y sus llegadas (son reales) y la línea lleva `gml_inactivo`.
- **Cuadre de stock:** `Σ stock_ini` de las líneas + stock de GML sin lámina (aviso `stock_sin_lamina`) + `sin_clave.stock` = stock de CD + tiendas activas de `k'` del contexto (prueba sobre el caso sintético).
- **Cuadre de llegadas:** `Σ` llegadas de la grilla de las líneas + llegadas de GML sin lámina + `llegadas_fuera` = pendiente total del contexto con `periodo` o `recibida_periodo` `> k'` o vencido (por serie: firmes y posibles).

### 5.10 Rendimiento y caché (R-10)

- **Se calcula al leer**, sin tabla de resultados ni `VERSION_METODO_FLUJO` (este módulo no toca el flujo). Las piezas pesadas ya tienen caché: el contexto de stock y llegadas de la mesa (60 s por carga de `k'` y día), los valores de cada corrida (por id, inmutables) y la venta por agrupación (por huella de cargas y maestros).
- Encima, una caché en proceso del **resultado sin usuario** (`CacheDireccion`, una entrada por clave, TTL 60 s), con clave de contenido: `VERSION_METODO_COBERTURA` (constante, empieza en 1 y sube con cualquier cambio de fórmula) · `k'` y su `carga_id` · `Y` · versión de parámetros (o `"constante"`) · `llegadas` pedido · id y `updated_at` de la proyección mirada · id de la corrida de referencia · huella de las versiones de las láminas (`mesa_estado_laminas`: lámina y versión máxima) · `updated_at` máximo de `laminas` y `lamina_gml` · día de Lima. Un fallo no se guarda. «Mis GM» se marca después, por usuario.
- Presupuesto (se mide en `qa` con el volumen sintético de 300 láminas y 600 GML): **≤ 4 s en frío** tras un despliegue y **≤ 300 ms** con caché. Si el frío se pasa, la primera mejora es precalentar la caché al arrancar, no una tabla.
- Inicio nunca espera al tablero para pintar la cabecera y la franja de pendientes (§4.2).

### 5.11 Invariantes de los parámetros (T3, R-11)

`parametros_cobertura` es de solo inserción (trigger, humo); la vigente es la de versión máxima; guardar con `base_version` vieja → `409 parametros_cambiaron`; guardar lo mismo no crea versión; banda máxima > mínima; objetivo y año juntos; la API solo usa `.rpc(` (prueba estática); desde la T3, ningún archivo de `src/` fuera de `tests/` usa `COBERTURA_POR_DEFECTO`.

### 5.12 Seguridad (R-12)

`GET /api/cobertura` y `GET /api/cobertura/parametros` con `requireUser`; `POST` con `requirePlanner`. La respuesta no lleva costos, soles, precios ni cifras por tienda (solo unidades por lámina): no abre nada de lo que la decisión 113 reserva a admin y planner (venta por tienda de 07f). La caché no guarda nada por usuario.

## 6. Criterios de aceptación / hito de prueba

### 6.1 Casos sintéticos (`tests/cobertura.fixture.ts`; todas las cifras son inventadas)

Parámetros: banda 4–8, promedio de 3 meses, `k' = 2026-11`, `Y = 2026`, grilla dic-26 … dic-27 (13 meses).

**Lámina A** (corta, quiebre y rebote; prueba el `max(0, …)`): `stock_ini = 1 000`; `cierre = 5 000`, `vendido = 4 600` → `venta[dic-26] = 400`; `total_siguiente = 6 000` con curva plana → 500 por mes en 2027 y en ene–mar 2028; llegadas: dic-26 300 (100 de ellas vencidas de oct-26) y mar-27 2 000.

| Mes | dic-26 | ene-27 | feb-27 | mar-27 | abr-27 | may-27 | jun-27 … dic-27 |
|---|---|---|---|---|---|---|---|
| `end` | 900 | 400 | **0** (sería −100) | **1 500** (sin el tope serían 1 400) | 1 000 | 500 | 0 |
| `avg` | 500 | 500 | 500 | 500 | 500 | 500 | 500 |
| IMI | 1,8 (`i1`) | 0,8 (`i0`) | 0,0 (`i0`) | 3,0 (`i1`) | 2,0 (`i1`) | 1,0 (`i1`) | 0,0 (`i0`) |

Stock cierre nov 1 000 · Llega 2 300 (`llegadas_vencidas = 100`) · Venta Mesa 6 400 · `venta_Y+1 = 6 000` · cobertura completa: no.

**Lámina B** (sin venta): `stock_ini = 3 000`, sin llegadas; `cierre = 2 000`, `vendido = 2 100` → `venta[dic-26] = max(0, −100) = 0` y aviso `cierre_menor_que_vendido`; `total_siguiente = 0`. `end = 3 000` en los 13 meses, `avg = 0` → IMI ∞: la celda dice «sin venta», clase `i3`, banda sobrestock; `venta_Y+1 = 0`, así que no entra en el divisor de cobertura completa.

**Lámina C** (sin dato): stock 0, sin llegadas, `cierre = vendido`, `total_siguiente = 0` → IMI nulo en todos los meses, celdas «—», fuera del indicador.

**Lámina D** (curva estacional): `stock_ini = 1 200`, sin llegadas, `cierre = vendido`; `total_siguiente = 1 200` con curva ene 0,25 · feb 0,25 · mar a dic 0,05 → venta ene 300, feb 300, mar a dic 60.

| Mes | dic-26 | ene-27 | feb-27 | mar-27 | oct-27 | nov-27 | dic-27 |
|---|---|---|---|---|---|---|---|
| `end` | 1 200 | 900 | 600 | 540 | 120 | 60 | 0 |
| `avg` | 220 | 140 | 60 | 60 | 140 (nov, dic y ene-28 = 300) | 220 | 220 |
| IMI | 5,5 (`i2`) | 6,4 (`i2`) | 10,0 (`i3`) | 9,0 (`i3`) | 0,9 (`i0`) | 0,3 (`i0`) | 0,0 (`i0`) |

**Lámina E** (cubierta todo el año, «99+»): `stock_ini = 10 000`, sin llegadas; `venta[dic-26] = 100`; `total_siguiente = 1 200` plano (100 por mes). `end[dic-26] = 9 900`, `avg = 100` → IMI 99,0 → «99+», `i3`; `end[dic-27] = 8 700 > 0` → cobertura completa: sí.

**Criterios:**

- [ ] **C-1 Cálculo:** A, B, C, D y E dan exactamente las tablas de arriba (incluidos el tope en 0 de feb-27 de A y el 1 500 de mar-27).
- [ ] **C-2 ∞ y nulo:** B muestra «sin venta» en azul y cuenta como > 8; C muestra «—» y no cuenta en «Líneas».
- [ ] **C-3 Agregado:** si A y D son el mismo mundo, el subtotal de dic-26 es `END = 2 100`, `AVG = 720`, IMI **2,9** (no el promedio 3,6 de 1,8 y 5,5).
- [ ] **C-4 Indicador en dic-26** con A, B, C, D y E en el mismo género: Líneas 4; % líneas < 4 = 25,0 (A), sano 25,0 (D), > 8 50,0 (B y E); ponderado por venta (A 6 000, B 0, D 1 200, E 1 200; divisor 8 400): < 4 71,4, sano 14,3, > 8 14,3; cobertura completa % líneas 33,3 (E de A, D, E) y % venta 14,3 (1 200 ÷ 8 400).
- [ ] **C-5 Redondeo y clase:** 3,96 → «4,0» sano; 8,04 → «8,0» sano; 8,05 → «8,1» sobrestock; 0,95 → «1,0» `i1`; 98,96 → «99+».
- [ ] **C-6 Infantil:** objetivo 120 000 para 2027; aprobado 50 000; Claudio sin decisión 100 000 → `k = 0,70` y una lámina con 10 000 pasa a 7 000 con el chip «×0,70»; las aprobadas no cambian. Aprobado 130 000 → `k = 0` (sin decisión con venta 0). Claudio sin decisión 0 → sin escalar, `motivo = "sin_claudio"`. Objetivo de 2027 con `Y+1 = 2028` → no escala, `motivo = "otro_anio"`.
- [ ] **C-7 Llegadas:** una entrega vencida de oct-26 suma en dic-26 y en `llegadas_vencidas`; una recepción con `recibida_periodo = 2026-12` suma en dic-26; un cierre de 08e no suma; una entrega de ene-28 no entra (aviso `llegadas_fuera`); un borrador suma con «Incluir compras sin OC» y no suma sin él; una compra cancelada no suma nunca.
- [ ] **C-8 Resto del año con dos meses:** con `k' = 2026-10`, `cierre = 5 000`, `vendido = 4 000` y curva nov 0,10 · dic 0,30 → venta nov-26 250 y dic-26 750; grilla de 14 meses.
- [ ] **C-9 Año de la mesa:** con `k' = 2027-01` y sin corridas ni decisiones de 2027 → `Y = 2026`, aviso `anio_anterior`, grilla feb-27 … dic-27.
- [ ] **C-10 Mundo VARIOS:** una «Otras» y una lámina con GML propios de dos mundos van al subtotal VARIOS; un GML `mal_clasificado` no la vuelve VARIOS.
- [ ] **C-11 Cuadres** de §5.9 sobre el caso sintético.
- [ ] **C-12 Sin cambios fuera:** `GET /api/mesa` da la misma salida antes y después de extraer `resumenesDeLaminas`; el flujo da las mismas cifras (ningún archivo de `src/lib/flujo/` cambia).
- [ ] **C-13 Guards y roles:** las tres rutas con su guard (prueba estática); el comprador recibe `200` en `GET /api/cobertura` y `403` en `POST /api/cobertura/parametros`.
- [ ] **C-14 Excel:** la hoja `cobertura` tiene una fila por línea con las columnas de §4.6; E muestra 99,0 (no «99+»), B «sin venta», C vacío.

### 6.2 Hito con Javier (sección AF del checklist; lo recorre en Railway con los datos de producción, sin escribir nada)

- [ ] Inicio abre con la franja de pendientes arriba (los mismos avisos de hoy, según el rol) y el tablero debajo; el estado de los módulos está en «Acerca de» desde la versión del pie del menú.
- [ ] El indicador muestra Total, Hombre, Mujer e Infantil para dic-26 y cambia al elegir otro mes.
- [ ] La grilla de Hombre muestra el total, los subtotales por mundo y las líneas ordenadas por venta; en Infantil, los subtotales son «subgénero · mundo».
- [ ] Una línea aprobada en la mesa dice «Aprobada» y su venta de 2027 coincide con el total aprobado de la mesa (tiendas + Benavides).
- [ ] Una línea sin decisión usa la cifra de Claudio con ajustes + Benavides de la mesa; en Infantil, escalada con el chip «×k» si hay objetivo.
- [ ] El stock de cierre de nov de una línea de un solo GML coincide con el stock de ese GML en el Flujo (tiendas + CD) para el mismo mes publicado.
- [ ] Las llegadas de una línea de un solo GML coinciden con las del Flujo (firmes) más las de borradores; al apagar «Incluir compras sin OC» quedan solo las firmes.
- [ ] El tooltip de una celda dice el stock fin de mes y la venta promedio de los 3 meses siguientes; los colores siguen el semáforo.
- [ ] El clic en una línea abre su lámina en la Mesa (admin, planner, gerente) o el Flujo filtrado (comprador).
- [ ] Como comprador con GM asignados, el tablero abre en «Mis GM» y se puede pasar a «Todas».
- [ ] La descarga trae las hojas `cobertura`, `indicador` y `parametros`.
- [ ] (T3) Cambiar el objetivo de Infantil crea una versión nueva con nota, cambia el escalado y queda en el historial; el comprador no puede guardarlo.

## 7. Fuera de alcance

- **Tablero de pendientes por rol completo** del informe de UX (M1): mis huecos en falta o quiebre, mis borradores, embarques con hitos vencidos, compras por aprobar (depende de 08h). La franja de §4.2 queda lista para sumarlos en una ficha propia.
- **Detalle de llegadas dentro de Inicio** (proveedor, estado, embarque por llegada): lo da el Flujo con la tabla de 08h §4.5; Inicio enlaza.
- **«Contrato» como origen de una llegada:** no existe en Vector2 (pregunta 8).
- **Proyección de 2028**: ene–mar 2028 se aproximan con ene–mar 2027 hasta que exista.
- **Objetivos por género para Hombre y Mujer** y cualquier ajuste que cambie la mesa o la proyección: el escalado de Infantil vive solo en Inicio.
- **Cobertura por agrupación de marca o por GML dentro de la lámina**: la mesa ya la tiene por agrupación (07j §5.6).
- **Histórico del IMI** (cómo estaba la cobertura en cortes anteriores): no se guarda nada.
- **Cambiar el IMI del Flujo** o unificar las tres métricas.
- **Aviso por correo o notificación** de líneas cortas.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| Tres métricas de cobertura con nombres parecidos (Flujo, mesa, Inicio) dan números distintos para el mismo GML | Siempre «IMI a 3 meses», ayuda que explica la diferencia (§5.7); el hito compara stock y llegadas, no el IMI, contra el Flujo |
| La mesa de producción podría seguir vacía (07j: «hoy la mesa de producción está vacía») y el nuevo Inicio saldría en blanco | Estado `sin_laminas` con el camino para crearlas (§4.4); la franja de pendientes se ve igual |
| La venta de Infantil en Inicio difiere de la mesa por el objetivo `inf27` | Chip «×k» en cada línea escalada y nota con las cifras; el ajuste no se escribe en ningún lado (§5.5) |
| Los borradores (y, desde 08h, las negociaciones) inflan la cobertura con compras que pueden no hacerse | Interruptor «Incluir compras sin OC», las dos series en el tooltip y en el Excel; pregunta 1 |
| Llegadas vencidas sin cerrar inflan el primer mes | Aviso con unidades y enlace a «Por cerrar» (08e) |
| `vendido` incluye tiendas que cerraron en `Y`; si el cierre decidido no las incluye, el resto del año sale menor | El tope en 0 y el aviso `cierre_menor_que_vendido`; se revisa en el hito con una línea conocida |
| La curva sale de la proyección en trabajo y el Flujo usa la cerrada: pueden diferir | Se rotula qué proyección se usó (`proyeccion_curva`); en la práctica las dos reparten con las mismas curvas de M6 |
| Corrida de Claudio de un `k'` anterior | Aviso `corrida_desactualizada` con enlace a la Mesa (para quien puede recalcular) |
| Frío lento tras un despliegue (varias lecturas pesadas) | Reutiliza las cachés de la mesa, semáforo compartido, presupuesto medido en `qa`, Inicio no espera al tablero |
| Stock o llegadas de GML sin lámina, lotes sin reparto o marcas sin agrupación no aparecen en ninguna línea | Avisos generales con unidades y cuadres de §5.9 |
| El comprador ve el plan de GM ajenos | Coherente con la decisión 28 (filtro, no permiso); pregunta 2 si Javier lo quiere restringir |

## 9. Decisiones propuestas (provisionales; se registran al construir)

- **299 · Inicio = franja de pendientes por rol + cobertura de líneas.** Los avisos de hoy (07i, mesa, 08e) quedan arriba con sus mismas reglas; el estado de los módulos pasa a `/acerca`, enlazado desde la versión del pie del menú. *Descartado:* reemplazar Inicio solo por el tablero (se pierden los avisos); dejar el estado de los módulos en Inicio.
- **300 · Una línea es una lámina activa de la mesa del año `Y`**; mundo VARIOS para «Otras» y para láminas con GML propios de varios mundos; los GML sin lámina quedan fuera con aviso y cuadre.
- **301 · Corte y horizonte derivados:** corte = `k'`; `Y` = `año(k')` si la mesa de ese año tiene corrida o decisiones, si no `año(k') − 1`; grilla `k'+1 … dic(Y+1)`; el resto de `Y` se reparte con la curva. Los valores de la spec (nov-26, 13 meses) son el caso actual. *Descartado:* fijar dic-26 a dic-27 (habría que publicar una versión cada mes).
- **302 · Fuentes de venta:** cierre y total de `Y+1` de la aprobación vigente; sin ella, Claudio con ajustes (corrida de referencia) + Benavides (`final`); sin corrida, «sin plan». `vendido` = venta real de tiendas de `Y` hasta `k'` de `venta_seguimiento`. Nada se recalcula: se extrae `resumenesDeLaminas` de `leerMesa` sin cambiar su salida.
- **303 · Curva de `Y+1`** = meses de `Y+1` de los GML de la lámina en la proyección que mira la mesa; si no hay, la del subtotal; si no, plana, con aviso.
- **304 · Llegadas** = el contexto de stock de la mesa (borrador, confirmada y recibida): vencidas al primer mes, recepciones con `recibida_periodo > k'` en su mes, cierres de 08e nada (262), posteriores a `dic(Y+1)` fuera. Firmes y posibles por separado; por defecto suman las dos (la spec) y la pantalla deja ver solo las firmes. Antes y después de 08h es el mismo conjunto. No cambia el flujo ni `VERSION_METODO_FLUJO`.
- **305 · La métrica se llama «IMI a 3 meses»** y su banda es propia, separada de `flujo_parametros` (que gobierna el saldo por comprar del Flujo).
- **306 · Banda, semáforo y «99+» sobre el valor redondeado a un decimal**, para que el color coincida con el número.
- **307 · Agregados con `Σ end ÷ Σ avg`**; el numerador de «cobertura completa» se limita a las líneas con venta de `Y+1` > 0.
- **308 · Ajuste de Infantil** con `k = max(0, objetivo − aprobado) ÷ Claudio sin decisión`, solo si el objetivo es del año `Y+1` y solo en Inicio; sin Claudio, no se escala.
- **309 · Parámetros en una tabla versionada de solo inserción**, `parametros_cobertura` (T3, migración `0M16`), con semilla v1 = la spec; los editan admin, planner y gerente de compras con nota; hasta la T3, constante en el código. *Descartado:* columnas en `parametros_teoricos` o `flujo_parametros`; constantes para siempre.
- **310 · Visibilidad:** los cuatro roles ven todo el tablero; comprador y gerente con GM abren en «Mis GM» (filtro, no permiso, decisión 28). Clic: la lámina en la Mesa para los roles de Planificación y el Flujo (con las llegadas del GML desde 08h) para el comprador.
- **311 · Se calcula al leer**, con las cachés existentes de la mesa y una caché en proceso de 60 s del resultado sin usuario, por clave de contenido con `VERSION_METODO_COBERTURA`. *Descartado:* tabla de resultados; atarse a `VERSION_METODO_FLUJO`.
- **312 · Excel en el navegador** con las hojas `cobertura` (todas las líneas, columnas de la spec), `indicador` y `parametros`; la hoja `cobertura` también en el Excel de la Mesa.
- **313 · El cálculo (`src/lib/cobertura/calculo.ts`) es una sola función pura** que usan el servidor y el navegador; los filtros no vuelven a pedir datos.

## 10. Tandas de construcción

| Tanda | Quién | Qué | Sale con |
|---|---|---|---|
| **T0** | `arquitecto-revisor` (opus) → `arquitecto` (opus) → Javier | Revisión independiente de esta ficha y respuestas a §11 | — |
| **T1** | `backend` (opus) | `src/lib/cobertura/{calculo,parametros,esquemas,tipos-api,servicio}.ts`; extracción de `resumenesDeLaminas` en `src/lib/mesa/servicio.ts` (con la prueba C-12 de salida idéntica); `GET /api/cobertura`; pruebas C-1 a C-13 | Sin migración |
| **T2** | `frontend` (opus), en paralelo con T1 sobre el contrato de §3.3 | Inicio nuevo (cabecera, franja, `src/components/inicio/cobertura.tsx`, indicador y grilla con filtros en la URL), `/acerca`, tokens `--quiebre` y `--quiebre-suave`, `puedeVerRuta` con `/acerca`, Excel de tres hojas | T1 + T2 publican juntas (versión menor siguiente) |
| **T3** | `datos` (opus) → `backend` + `frontend` | Migración `0M16_parametros_cobertura` (§2.2) con humo; `GET`/`POST /api/cobertura/parametros`; modal de parámetros; hoja `cobertura` en el Excel de la Mesa; retiro de la constante | Versión parche siguiente; migración aplicada antes del código |
| **T4** | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | Puerta QA (lint, tsc, vitest, build, presupuesto de §5.10 en frío y en caliente, 390 px); auditoría (guards, que la respuesta no lleve costos ni cifras por tienda, caché sin datos por usuario); informe VERDE/ÁMBAR/ROJO; PLAN, DECISIONES 299–313, CHANGELOG, checklist AF, `APP_VERSION` | Hito con Javier |

Orden respecto de 08h: M16 no depende de 08h (§5.4). T1 y T2 pueden publicarse antes o después; la T3 toma la migración siguiente por orden de cierre. Si 08h cierra antes, el destino «Llegadas de …» del Flujo ya existe; si no, el enlace lleva a la lista filtrada y se completa con 08h.

## 11. Preguntas abiertas para Javier (cada una con su defecto; ninguna bloquea la T1)

1. **¿Las llegadas de compras sin OC (hoy borradores; desde 08h, negociación a aprobación SA) suman al stock proyectado?** *Por defecto: sí, como dice tu spec, con un interruptor para ver solo las firmes.*
2. **¿El comprador ve todas las líneas o solo las de sus GM?** *Por defecto: todas, abriendo en «Mis GM».*
3. **¿La banda sana de Inicio (4–8) es propia o la misma del Flujo?** *Por defecto: propia; si cambias la del Flujo, la de Inicio no se mueve.*
4. **¿El objetivo de Infantil (120 000 u con Benavides) es solo para 2027 y solo para Infantil?** *Por defecto: sí; para 2028 se carga otro.*
5. **¿El estado de los módulos pasa a «Acerca de Vector2», desde la versión al pie del menú?** *Por defecto: sí.*
6. **¿La hoja `cobertura` va también en el Excel de la Mesa?** *Por defecto: sí.*
7. **¿El color se decide con el número redondeado que se ve (3,96 → «4,0», verde)?** *Por defecto: sí.*
8. **«Origen: proveedor o contrato»: en Vector2 no existe el contrato. ¿Basta con el proveedor, visible en las llegadas del Flujo?** *Por defecto: sí.*
9. **¿Quién edita los parámetros?** *Por defecto: admin, planner y gerente de compras, con nota y versión; el comprador solo los ve.*
