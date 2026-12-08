# 08i · Recorrido «hueco → compra»: «Comprar» desde el hueco con la línea propuesta y el saldo a la vista

> **Estado: especificación del `arquitecto` (opus), 2026-12-08. Sin construir, sin revisión independiente y sin respuestas de Javier.** Responde al hallazgo **A2** del informe `docs/ux/informe-ux-2026-12-07.md` (cambio de fondo 1, tanda 2). El otro cambio de fondo de la tanda 2 (A3, llegadas del Flujo con marca, proveedor y fecha) ya está construido en la `0.26.1 · M8 h1` y **no se rediseña aquí**.
>
> - **Base de datos: ninguna migración, ninguna tabla, columna ni función nueva.** Es una decisión de diseño (349), no un recorte: todo lo que hace falta ya existe.
> - **API: ninguna ruta nueva ni ningún contrato cambiado.** Se reutilizan `GET /api/flujo/fila` (la referencia del hueco, leída siempre del servidor) y `POST /api/compras` (la compra, con su validación de siempre). Lo único nuevo es un **contrato de URL** de la pantalla `/compras/registro` (§3.1).
> - **Versión propuesta:** la siguiente **de parche** libre al cerrar, con la letra de la ficha: `0.26.2 · M8 i` si cierra antes que las etapas de 08h, o `0.27.1 · M8 i` si 08h toma antes la `0.27.0 · M8 h` (regla de PLAN §5: sin migración ni ruta nueva, parche). Commits `M8:`. Hito: la siguiente sección libre de `docs/pruebas/cowork-checklist.md` (previsiblemente **AF**; la AE es de 08h).
> - **Compatible con 08h** (etapas de compra, migración `0054` en otra rama): no depende de ella ni la bloquea. Lo que cambia según esté o no está 08h va en §8.
> - Decisiones propuestas: **349 a 356, provisionales** (§10), a continuación de las 334 a 348 de 07k; se registran en `docs/DECISIONES.md` al construir, corridas a la siguiente libre si otra ficha cierra antes. La 350 extiende la 297 (regla de presentación) a un botón nuevo: ver la entrada propuesta en §10.
> - Sin datos reales en pruebas: comprador C1 (responsable de HOMBRE · URBANO) y C2 (de MUJER · CASUAL), planner P, gerente de compras G, admin A; fila «HOMBRE · URBANO · DENIM × VALOR»; marcas ALFA (RECONOCIDO) y BETA (VALOR, al barrer); proveedor «Proveedor Norte».

## 0. Punto de partida (verificado en el árbol el 2026-12-08, `0.26.1 · M8 h1`)

| Pieza | Estado real |
|---|---|
| Tarjeta del hueco (`src/components/compras/tarjeta-hueco.tsx`) | Toda la tarjeta es un enlace al flujo de la fila (el `Link` del título con `after:absolute after:inset-0 after:z-10`); el único rótulo de acción es «Ver flujo» (un `span` `aria-hidden`). El comentario dice que «Comprar» llegaría con `0.13.1`: no llegó. El sello va en `relative z-20` para quedar por encima del enlace |
| Datos de la tarjeta (`vista-huecos.ts`, `TarjetaVista`) | Ya trae todo el contexto: `gml_id`, `equivalencia_id`, `agrupacion_marca_id`, nombres, `mia` (calculado en el servidor), `saldo_n_meses` (`Σ C_m` de los próximos `N` meses de la pantalla), `primer_mes_falta`, `saldo_primer_mes`, `senal`. `enlaceFila(t)` arma `/compras/flujo?gml&agr&eq`. Huecos guarda sus filtros en la URL **por nombre** (A8) |
| Detalle de la fila del flujo (`detalle-fila.tsx`) | Cabecera con la ruta, el stock y el sello; matriz; «Llegadas de esta fila» (08h T3b). No recibe el rol: el panel le pasa enlaces ya armados (`hrefLlegadasGml`). `FilaFlujoDetalleApi` trae `mia`, `resumen` completo (`primer_mes_falta`, `posibles`) y `meses` con `saldo` por mes (`meses[0]` es `k'`, con saldo 0) |
| `GET /api/flujo/fila` | `requireUser`; `404 fila_no_encontrada` si la fila no está en el flujo de hoy; `sin_cerrada` / `sin_mes` si no hay flujo. Calcula `mia` con la sesión, no con nada que mande el navegador. Hook `useFilaFlujo` en `src/lib/flujo/use-flujo.ts` |
| «Nueva compra» (`nueva-compra.tsx`, 08g) | Vive en `/compras/registro?nueva=1` (decisión 243). Nace vacía: `cabeceraVacia(hoy, viaje)` y cero líneas; «+ Agregar línea» abre `DialogoLinea` con `lineaVacia(mesPorDefecto(fecha))`. Al guardar (`POST /api/compras`) el panel pasa a `?compra=<id>` con el mensaje `textoCompraCreada`. «← Volver a Compras» con la guardia de salida (`useGuardiaSalida`) |
| `vista-compras.ts` | `leerParametrosCompras` / `consultaCompras`: la URL de Compras admite `compra`, `nueva`, `importar` y los filtros de la lista (`genero`, `mundo`, `linea`, `marca`… por id). No hay ningún parámetro de partida para la compra nueva |
| `POST /api/compras` | `requireUser`; `crearCompraSchema` es `strictObject` (una clave desconocida da `400`); valida la regla 15 contra el catálogo vigente, nace en borrador a nombre de quien la crea. El comprador puede comprar **cualquier** GML, marca o proveedor (decisión 109, compras cruzadas) |
| Saldo por comprar | `C_m = max(0, obj_m − (S*_{m−1} + I_m − D_m))`, secuencial (`src/lib/flujo/imi.ts`): `Σ C_m` de los `N` meses es lo que hay que comprar en ese tramo. Un borrador **no** cuenta en el flujo (`ESTADOS_QUE_CUENTAN`); desde 08h T3b se ve como «posible» (`resumen.posibles`, `posibles_por_mes`) sin sumar |

**Consecuencia.** El recorrido se puede armar entero en la pantalla: la tarjeta y la fila ya saben qué fila son, el servidor ya sabe dar la referencia fresca de esa fila y ya valida la compra. Lo que falta es el puente (botón, URL, línea propuesta, recuadro y vuelta).

## 1. Objetivo

Que el comprador (y el planner, el gerente y el admin) pase **de un hueco a registrar su compra en un toque**, sin volver a elegir género, mundo, línea y agrupación de memoria, viendo mientras captura **cuánto falta comprar y desde qué mes**, y cuánto de ese saldo deja cubierto la compra que está armando; y que al guardar pueda **volver al hueco** de donde salió. El contexto viaja solo como ayuda de pantalla: nunca da permisos ni sustituye la validación del servidor, y la referencia del saldo se lee siempre fresca.

## 2. Modelo de datos

**Sin cambios de base de datos** (decisión 349). Ninguna tabla, columna, índice, función ni migración; no se regenera `database.types.ts`.

Por qué no hace falta nada:

- El contexto del hueco (fila = GML × equivalencia × agrupación de marca) se identifica con tres ids que ya existen (`genero_mundo_linea.id`, `equivalencias.id`, `agrupaciones_marca.id`).
- La referencia (saldo por mes, mes de necesidad, en camino, posibles) la calcula el flujo de hoy en `GET /api/flujo/fila`.
- La compra se guarda con `crear_compra` (0049) por `POST /api/compras`, sin cambiar su cuerpo.

*Descartado:* una columna `compras.hueco_origen` o una tabla de vínculo compra ↔ fila (pediría migración y una regla para cuando la fila cambie o desaparezca; ver pregunta 6); escribir el origen en el `resumen` del evento `crear` (lo escribe siempre la `0049`, 08g §12 punto 1).

## 3. Contratos

### 3.1 Contrato de URL de `/compras/registro` (nuevo; solo pantalla)

La compra nueva acepta un **contexto de hueco** opcional. Solo se lee con `nueva=1` (captura) o con `compra=<id>` (detalle recién creado, para «Volver al hueco»); en la lista se ignora.

| Parámetro | Valor | Para qué | Si no es válido |
|---|---|---|---|
| `nueva` | `1` | abre «Nueva compra» (08g, sin cambios) | — |
| `hueco_gml` | uuid | nodo género · mundo · línea de la fila | **no hay contexto**: «Nueva compra» abre en blanco con el aviso «El enlace del hueco no es válido: completa la compra a mano» |
| `hueco_agr` | uuid | agrupación de marca de la fila | se ignora: contexto «GML sin agrupación» (§4.4, caso B1) |
| `hueco_eq` | uuid | equivalencia (solo filas GMLE) | se ignora |
| `hueco_meses` | entero 1 a 24 | los `N` meses del saldo con que se vio el hueco | se usa `parametros.meses_tarjeta` |
| `hueco_saldo` | entero 0 a 10 000 000 | el saldo **que vio** la persona en la tarjeta o la fila | se ignora (no hay comparación «cambió») |
| `hueco_mes` | `aaaa-mm` | el mes de necesidad **que vio** | se ignora |
| `volver` | ruta relativa (abajo) | a dónde lleva «Volver al hueco» | se arma desde la fila (`enlaceFila`) |

**No viajan** género, mundo ni línea por separado (se derivan de `hueco_gml` con el árbol: dos fuentes podrían contradecirse), ni nombres.

**Validación con zod** (en `src/components/compras/vista-hueco-compra.ts`, puro, reutilizando el patrón de `leerParametrosCompras`): cada campo se valida por separado con `safeParse` y el que falla se descarta solo, salvo `hueco_gml`, sin el cual no hay contexto.

```ts
// src/components/compras/vista-hueco-compra.ts (esbozo del contrato, no código de producción)
export const RUTA_VOLVER = /^\/compras(\/flujo)?(\?[^\s#\\]*)?$/;     // solo Huecos y Flujo mensual, relativa, sin fragmento
const volverSchema = z.string().max(600).regex(RUTA_VOLVER).refine((v) => !v.includes("//"));
export const contextoHuecoSchema = z.object({
  hueco_gml: z.uuid(),
  hueco_agr: z.uuid().optional(),
  hueco_eq: z.uuid().optional(),
  hueco_meses: z.coerce.number().int().min(1).max(24).optional(),
  hueco_saldo: z.coerce.number().int().min(0).max(10_000_000).optional(),
  hueco_mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  volver: volverSchema.optional(),
});
export type ContextoHueco = { gml: string; agr: string | null; eq: string | null; meses: number | null; saldoVisto: number | null; mesVisto: string | null; volver: string | null };
export function leerContextoHueco(get: (k: string) => string | null): { contexto: ContextoHueco | null; invalido: boolean };
export function consultaContextoHueco(c: ContextoHueco): URLSearchParams;      // para conservarlo al pasar de ?nueva=1 a ?compra=<id>
export function hrefComprar(f: { gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string }, op: { meses: number; saldo: number; mes: string | null; volver: string }): string;
```

`ParametrosCompras` (`vista-compras.ts`) suma `hueco: ContextoHueco | null`; `consultaCompras` lo escribe solo si `nueva` o `compra` están puestos, y `irA` lo quita al volver a la lista o al abrir otra compra.

**Lo que este contrato NO es** (decisión 349): no es un permiso, no es un dato que se guarde y no llega al servidor como tal. `hueco_saldo` y `hueco_mes` sirven **solo** para avisar «cambió desde que lo viste»; las cifras que se muestran son siempre las de `GET /api/flujo/fila`. `volver` se valida contra una lista cerrada de dos rutas internas para que no sirva de redirección abierta.

### 3.2 Rutas de la API (sin cambios)

| Ruta | Método | Guard | Uso en 08i | Cuerpo / consulta | Respuesta `{ data }` | Errores que la pantalla trata |
|---|---|---|---|---|---|---|
| `/api/flujo/fila` | GET | `requireUser` | referencia del hueco en el recuadro (§4.3) | `filaQuerySchema` (`gml_id`, `equivalencia_id?`, `agrupacion_marca_id`), sin cambios | `FilaFlujoDetalleApi`, sin cambios: se usan `meses[].saldo`, `resumen` (`senal`, `primer_mes_falta`, `en_camino`, `posibles`), `mia`, `responsable`, nombres y, si no vienen ocultas, `llegadas` posibles | `404 fila_no_encontrada` (caso B2), `404 sin_cerrada` / `404 sin_mes` y cualquier `5xx` (caso B3), `400` si falta la agrupación (no se llama: caso B1) |
| `/api/compras` | POST | `requireUser` | guardar la compra | `crearCompraSchema`, **sin cambios** y `strictObject`: el contexto del hueco **no** viaja en el cuerpo | `201 { compra, avisos }`, sin cambios | los de 08g §3.2, sin cambios |
| `/api/flujo/huecos`, `/api/flujo` | GET | `requireUser` | sin cambios (ya traen `mia` y los ids) | — | — | — |

**El servidor revalida todo, como hoy:** que la fila existe y qué saldo tiene (flujo de hoy), si es `mia` para quien llama (sesión), y que la línea es válida (regla 15 contra el catálogo vigente: GML activo, equivalencia del nodo, agrupación activa…). Nada de lo que traiga la URL cambia lo que el servidor acepta o rechaza. **Ninguna prueba de guardas cambia** (`tests/api.guards.*`): no hay rutas nuevas ni guards distintos.

### 3.3 Funciones puras nuevas (contrato para `frontend` y `qa`)

En `src/components/compras/vista-hueco-compra.ts`:

| Función | Qué devuelve |
|---|---|
| `puedeComprarDesdeHueco(rol, mia)` | `true` si `puedeEditarMaestros(rol)` (admin, planner, gerente de compras) o si el rol es comprador y `mia` (decisión 350). Usa los predicados de `src/lib/auth/roles.ts`, nunca literales de rol (00b R-8) |
| `lineaPropuesta(contexto, detalle \| null, catalogo, fechaCompra)` | `{ borrador: BorradorLinea, avisos: CodigoAvisoPropuesta[] }`: la línea de §4.2 sobre `lineaVacia`, con los avisos de lo que no se pudo prellenar |
| `mesPropuesto(primerMesFalta, fechaCompra)` | el mayor entre el mes de necesidad y `mesPorDefecto(fechaCompra)`; sin mes de necesidad, `mesPorDefecto` |
| `referenciaHueco(detalle, n)` | `{ saldo, porMes: { periodo, saldo }[], mesNecesidad, senal, enCamino, posibles, kPrima }` con `saldo = Σ meses[1..n].saldo` |
| `aporteAlHueco(referencia, lineas, contexto, catalogo)` | la estimación de §4.3: unidades que cuentan para la fila, saldo que quedaría, desde qué mes, sobrante, y las líneas que no cuentan con su motivo |
| `saldoCambio(visto, fresco, n)` | `null` si `|visto − fresco| ≤ n` (tolerancia de redondeo: el saldo de la tarjeta redondea la suma y el recuadro suma meses redondeados); si no, `{ antes, ahora }` |
| `textoCuandoCuenta()` | «No cubre el hueco hasta que la confirme un planner» (antes de 08h) o «… hasta que se emita la OC» (con 08h): **el único sitio** con ese texto (§8) |

## 4. Pantallas

Kit de Vector2 (`Button`, `Card`, `Alert`, `Badge`, `EmptyState`, `DialogoConfirmar`, `Field`/`Select`), `es-PE`, 390 px. Nada nuevo usa `confirm()` (A7).

### 4.1 Dónde aparece «Comprar» y quién lo ve

| Dónde | admin · planner · gerente de compras | comprador |
|---|---|---|
| **Tarjeta del hueco** (Compras › Huecos) | en todas las tarjetas | solo en las de sus GM (`t.mia`) |
| **Detalle de una fila** (Compras › Flujo mensual, cabecera, junto al sello) | en todas las filas | solo en las de sus GM (`detalle.mia`) |
| «Nueva compra» en Compras (08g) | sin cambios | sin cambios: puede comprar cualquier GML (decisión 109) |

Un comprador sin GM asignados no ve «Comprar» en ningún lado y sigue usando «Nueva compra». Es una **regla de presentación** como la 297 (decisión 350): ocultar el botón ordena la pantalla, no protege nada.

**En la tarjeta** (`tarjeta-hueco.tsx`, prop nueva `hrefComprar?: string`; si no llega, no hay botón):

- Abajo a la derecha, al lado de «Ver flujo»: enlace con aspecto de botón **«Comprar»**, en `relative z-20` para quedar por encima del enlace de toda la tarjeta (como el sello), con `aria-label="Comprar para HOMBRE URBANO DENIM, VALOR"`. Primario cuando la señal es falta o quiebre; secundario en el resto (al día, exceso, sin demanda, sin curva), decisión 356.
- En pantalla táctil, 44 px de alto (M11). El orden de tabulación: título (ver flujo) → «Comprar».
- El enlace lo arma `huecos-panel.tsx` con `hrefComprar(t, { meses, saldo: t.saldo_n_meses, mes: t.primer_mes_falta, volver: <URL actual de Huecos con sus filtros> })`.

**En el detalle de la fila** (`detalle-fila.tsx`, prop nueva `hrefComprar?: string`): botón **«Comprar»** en la cabecera, a la izquierda del sello, con las mismas reglas de tono. Lo arma `flujo-panel.tsx` (que ya tiene el rol) con `meses = parametros.meses_tarjeta`, `saldo = Σ` de esos meses, `mes = resumen.primer_mes_falta` y `volver = <URL actual del flujo con la fila abierta>`.

### 4.2 «Nueva compra» con contexto de hueco

`registro-panel.tsx` lee el contexto y se lo pasa a `NuevaCompra` (prop nueva `hueco?: { contexto: ContextoHueco }`); `NuevaCompra` pide la fila con `useFilaFlujo` (si hay `agr`).

De arriba abajo:

1. **«← Volver al hueco»** en lugar de «← Volver a Compras» (con la misma guardia de salida: «¿Salir sin guardar?»). Lleva a `volver` (o a la fila si falta).
2. Título «Nueva compra» y la línea de ayuda de siempre.
3. **Recuadro de referencia del hueco** (§4.3), en una `Card` con tono informativo. En el celular, plegado a una línea («Hueco: 1 200 u desde ene-27 ▾») y desplegable.
4. Cabecera (sin cambios; ningún campo se prellena desde el hueco: proveedor, fecha, moneda, OC y viaje son de la compra, no de la fila).
5. **Líneas**: mientras no se haya agregado ninguna, en lugar del `EmptyState` vacío, una tarjeta **«Línea propuesta desde el hueco»** con su resumen («Específica · HOMBRE · URBANO · DENIM · agrupación VALOR · llega ene-27 · faltan las unidades») y el botón **«Completar la línea»**, que abre `DialogoLinea` con `inicial = lineaPropuesta(...)`. Debajo, «o agrega otra línea» (abre la línea vacía de siempre). La línea propuesta **no** se agrega sola: entra al guardar el diálogo, como cualquier línea (decisión 351). Si se cierra el diálogo sin guardar, la tarjeta propuesta sigue ahí.
6. Total y «Guardar borrador» (sin cambios).

**La línea propuesta** (`lineaPropuesta`, decisión 351):

| Campo | Valor propuesto | Cuándo no se prellena (y aviso en el diálogo) |
|---|---|---|
| Tipo | Específica | — |
| Género, Mundo, Línea | los del nodo `hueco_gml` | el nodo no está en el árbol o no está vigente → vacíos: «Esa línea ya no está vigente en el árbol: elige otra» |
| Equivalencia | `hueco_eq`, si el nodo es GMLE y la equivalencia es suya y está activa | nodo GMLE sin equivalencia válida → vacía y el formulario la pide como siempre |
| Marca o agrupación | **Agrupación** = `hueco_agr` | agrupación inexistente o inactiva, o sin `hueco_agr` → «Marca» seleccionado y vacío: «Elige la marca o la agrupación» |
| Unidades | **vacío** (pregunta 3) | — |
| Mes de llegada | `mesPropuesto(primer_mes_falta, fecha)` | si el mes de necesidad es anterior al primero permitido: «El hueco empieza en dic-26; lo más pronto que se propone es ene-27» |
| Tallas, destino, costo, nota | los de `lineaVacia` | — |

**Dentro de `DialogoLinea`** (prop nueva opcional `referencia?: { texto: string; saldo: number | null }`): un renglón fijo arriba con «Hueco: saldo ene–jun 1 200 u · hace falta desde ene-27» y, junto a Unidades, el botón **«Usar el saldo (1 200 u)»** que solo escribe ese número en el campo (se puede cambiar). Si la persona cambia a «Marca», el `Select` de marcas muestra primero un grupo «Marcas de VALOR» y después «Otras marcas» (solo orden; todas siguen elegibles). Si elige una marca de otra agrupación, aviso no bloqueante: «ALFA es RECONOCIDO: esta línea no cuenta para el hueco de VALOR».

### 4.3 Recuadro de referencia del hueco

Lo que muestra, siempre leído de `GET /api/flujo/fila` y calculado con `referenciaHueco` y `aporteAlHueco`:

| Bloque | Ejemplo |
|---|---|
| Título | «Hueco: HOMBRE · URBANO · DENIM × VALOR» (› equivalencia si la hay), con el sello de la señal y, si no es suyo para un comprador, «Responsable: C2» |
| Mes de necesidad | «Hace falta desde ene-27» · o «Sin saldo por comprar en los próximos 6 meses» |
| Saldo | «Saldo por comprar ene–jun: **1 200 u**» y, en chico, los meses con saldo («ene 300 · feb 200 · abr 700») |
| Lo que ya viene | «En camino (firme): 300 u · Posibles sin confirmar: 600 u (no suman)». Si los posibles son ≥ el saldo: `Alert` de aviso «Las compras sin confirmar de esta fila ya suman 600 u: revisa que no estés duplicando» con el enlace «Ver esas compras» (a la lista de Compras filtrada por el género, el mundo y la línea, en borrador; con 08h, «Antes de la OC») |
| Con esta compra (estimado) | Se recalcula al agregar, editar o quitar líneas: «Esta compra aporta 800 u a la fila: quedaría un saldo de 400 u, desde abr-27» · «Cubre el saldo de los próximos 6 meses» · «Cubre el saldo y sobran 200 u: al confirmar, el sistema calcula si excede el tope y puede pedir justificación». Debajo, las líneas que no cuentan: «Línea 2 (ALFA · RECONOCIDO): es de otra fila» · «Línea 3 (lote al barrer de BETA): se reparte al confirmar, no se estima aquí» |
| Aviso fijo | `textoCuandoCuenta()`: «No cubre el hueco hasta que la confirme un planner» (con 08h: «hasta que se emita la OC») |
| Frescura | «Flujo con datos hasta nov-26» y el enlace «Actualizar» (vuelve a pedir la fila) |
| Cambió | Si `saldoCambio(hueco_saldo, saldo, n)` no es nulo: «El saldo cambió desde que lo viste: era 1 500 u, ahora 1 200 u» (tono info); si `hueco_mes` difiere del mes de necesidad de hoy, «… y ahora hace falta desde feb-27 (antes ene-27)» |

**La estimación** (`aporteAlHueco`, decisión 352) es exacta para el saldo de una fila sin subflujo **con las líneas que se pueden atribuir**, porque reproduce la fórmula secuencial de `C_m`: si `A_m` son las unidades de la compra que llegan en el mes `m` a esta fila y `E` el sobrante que se arrastra, `C'_m = max(0, C_m − E_{m−1} − A_m)` y `E_m = max(0, E_{m−1} + A_m − C_m)`. Quedaría `Σ C'_m` de los `N` meses; «desde» es el primer mes con `C'_m > 0`; el sobrante es `E` al final. Cuentan solo las líneas **específicas** de la misma fila: mismo nodo, misma equivalencia si es GMLE, y agrupación igual a la del hueco (directa, o la de la **unidad** de la marca, la cabeza de su conjunto, con `unidadDeMarca`). No cuentan los lotes al barrer (su reparto se decide al confirmar), las líneas de otra fila ni las entregas posteriores al último mes del tramo. No calcula el exceso contra el tope: eso lo hace el servidor al confirmar (decisión 26, 08g R13). En una fila con subflujo intercompany (M13) el saldo de la fila es la suma de sus componentes, cada uno con su rango, y la estimación pasa a ser aproximada: el recuadro lo dice («fila con subflujo: estimación aproximada»).

### 4.4 Casos borde (qué ve la persona)

| Caso | Qué pasa |
|---|---|
| **A1 · La compra ya cubre el hueco** | El recuadro lo dice («Cubre el saldo…», con el sobrante si lo hay). No bloquea: se puede guardar y seguir agregando líneas |
| **A2 · El hueco ya no tiene saldo al abrir** (alguien confirmó otra compra, se publicó un mes nuevo) | «Sin saldo por comprar en los próximos N meses» y, si venía `hueco_saldo`, el aviso «cambió desde que lo viste». La línea se propone igual (sin mes de necesidad: `mesPorDefecto`). No bloquea |
| **A3 · Las compras posibles ya cubren el saldo** | Aviso de posible duplicado con «Ver esas compras» (§4.3). No bloquea |
| **B1 · GML sin agrupación** (enlace sin `hueco_agr` o con una agrupación inexistente o inactiva; hoy ningún botón lo genera, pero puede llegar por un enlace a mano o por una entrada futura desde los totales por GML) | Se propone la línea con el GML y «Marca» vacío; **no hay recuadro de saldo**, porque el hueco es por agrupación: «El saldo se mide por agrupación de marca: elige una para verlo». No se llama a `GET /api/flujo/fila` (pediría `agrupacion_marca_id`) |
| **B1b · Fila sin curva o sin demanda** | El recuadro lo dice con el texto de la tarjeta («Venta anual proyectada sin repartir por mes: no se calcula el saldo» / «Sin venta proyectada en el horizonte») y no estima aporte |
| **B2 · La fila ya no existe** (`404 fila_no_encontrada`: GML o agrupación desactivados, cambio de nivel GML ⇄ GMLE, proyección nueva sin esa fila) | Recuadro: «Este hueco ya no está en el flujo de hoy: la compra sigue, sin referencia». La línea se propone solo con lo que el catálogo vigente admite (§4.2). «Volver al hueco» sigue llevando a `volver`; allí el Flujo muestra su propio «No encontramos esa fila en el flujo» |
| **B3 · Flujo no disponible** (`sin_cerrada`, `sin_mes`, error de red o del servidor; ver pregunta 8 sobre «flujo cerrado») | Recuadro con el mensaje de la API («Todavía no hay una proyección … que alimente el flujo») y «Reintentar». La línea se propone igual desde el catálogo. No bloquea la captura |
| **B4 · El mes de necesidad ya está publicado** (`k'` avanzó entre ver y guardar) | El mes propuesto nunca es anterior a `mesPorDefecto(fecha)`; si la persona escribe un mes `≤ k'`, sigue el aviso `entrega_pasada` de 08g (R14). Con 08h, «Enviar a aprobación» exigirá una llegada posterior (`llegada_vencida`) |
| **C1 · El saldo cambia entre ver y abrir** | Aviso «cambió desde que lo viste» (con tolerancia de un redondeo por mes). Las cifras son las nuevas |
| **C2 · El saldo cambia entre abrir y guardar** | No se comprueba al guardar ni se bloquea: el borrador no cuenta en el flujo, así que guardarlo no depende del saldo, y el servidor nunca usó ese saldo. «Actualizar» lo refresca a mano. El exceso real se calcula fresco al confirmar (08g R13). Al «Volver al hueco», la tarjeta o la fila muestran el saldo del momento |
| **C3 · Dos compradores sobre el mismo hueco** | El segundo ve los posibles del primero si este ya guardó (A3). Si guardan a la vez, quedan dos borradores; lo resuelve quien confirma (con 08h, quien aprueba) |
| **D1 · Comprador con un enlace de un hueco que no es de sus GM** | Se respeta: línea propuesta y recuadro, con «Responsable: C2» a la vista. Puede comprarlo (decisión 109); las llegadas de esa fila no se le listan (297), solo el total de posibles |
| **D2 · Parámetros manipulados** | Un id que no es uuid, un mes mal escrito o `volver` hacia otro sitio (`//otro.sitio`, `https://…`, `javascript:…`, `/usuarios`) se descartan sin error (§3.1); `hueco_gml` inválido abre en blanco con aviso. Ids bien formados pero de otra cosa caen en B1 o B2. Nada de eso cambia lo que guarda el servidor |
| **D3 · Salir sin guardar** | «← Volver al hueco», Atrás o un enlace del menú piden «¿Salir sin guardar?» como hoy (`useGuardiaSalida`) |

### 4.5 Al guardar: «Volver al hueco»

- El panel pasa al detalle de la compra creada como hoy (`?compra=<id>`), **conservando en la URL el contexto del hueco** (ids y `volver`), así que sobrevive a una recarga (decisión 353).
- El mensaje de éxito suma un renglón y un botón: «C-000123 quedó en borrador. No cuenta en el flujo hasta que el planner la confirme. **Mientras tanto el hueco no cambia: la verás como “posible” en su fila.**» [**Volver al hueco**].
- Arriba, junto a «← Volver a la lista», el enlace **«← Volver al hueco»** mientras el contexto esté en la URL. Ir a la lista o abrir otra compra lo quita.
- «Volver al hueco» lleva a `volver` tal cual (Huecos con sus filtros, o el Flujo con la fila abierta); sin `volver`, a la fila (`enlaceFila`).

### 4.6 Qué ve cada rol, resumido

| Rol | Ve «Comprar» | Captura con contexto | Recuadro |
|---|---|---|---|
| admin, planner, gerente de compras | en toda tarjeta y fila | sí | completo, con la lista de compras posibles de la fila |
| comprador | solo en las de sus GM | sí, también por enlace de otro GM (D1) | completo en sus GM; en otras, sin la lista de posibles (solo el total), por la 297 |

## 5. Reglas de negocio (cada una con su prueba en vitest)

Archivo nuevo `tests/compras.hueco-compra.test.ts` (lógica pura de `vista-hueco-compra.ts`) y casos nuevos en `tests/compras.pantalla.estatico.test.ts` y `tests/compras.pantalla.render.test.ts`.

1. **R-1 El contexto no da permisos.** El cuerpo que arma «Guardar borrador» con contexto de hueco es un `CrearCompraCuerpo` normal: pasa `crearCompraSchema` y no lleva ninguna clave `hueco_*` ni `volver` (si la llevara, `strictObject` daría `400`). Prueba: armar el cuerpo con y sin contexto para la misma línea da el mismo objeto. Prueba estática: `vista-hueco-compra.ts`, `nueva-compra.tsx` y `registro-panel.tsx` no mandan `hueco_` a ninguna ruta.
2. **R-2 Validación de la URL.** `leerContextoHueco`: uuid válido → contexto; `hueco_gml` ausente o inválido → `null` (e `invalido: true` si venía); `hueco_meses` fuera de 1–24, `hueco_saldo` negativo o no entero, `hueco_mes` con mes 13 → ese campo se descarta y el resto vale. `volver`: acepta `/compras`, `/compras?estado=falta&genero=HOMBRE`, `/compras/flujo?gml=…&agr=…`; rechaza `//x.y`, `/compras//x`, `https://x.y`, `javascript:alert(1)`, `/usuarios`, `/compras/registro`, `/compras#x`, textos de más de 600.
3. **R-3 Visibilidad de «Comprar».** `puedeComprarDesdeHueco`: admin, planner y gerente → `true` con `mia` verdadero o falso; comprador → igual a `mia`. Prueba estática: el archivo no compara roles con literales (00b R-8). La prueba estática existente «el rol llega al panel de Huecos solo para decidir «Mis líneas»» se amplía a «… y si se ve «Comprar»», sin dejar de ser un filtro.
4. **R-4 Línea propuesta.** Con nodo vigente GML y agrupación activa: tipo específica, género, mundo y nodo puestos, `quien = agrupacion`, unidades vacías. Nodo GMLE con equivalencia suya y activa: puesta; de otro nodo o inactiva: vacía. Nodo no vigente o inexistente: género, mundo y nodo vacíos con aviso. Agrupación inactiva o ausente: `quien = marca` vacío con aviso. Nunca se propone una línea de lote.
5. **R-5 Mes propuesto.** `mesPropuesto("2027-01", "2026-12-08") = "2027-01"`; `mesPropuesto("2026-12", "2026-12-08") = "2027-01"` (con aviso); `mesPropuesto(null, "2026-12-08") = "2027-01"`; `mesPropuesto("2027-04", …) = "2027-04"`.
6. **R-6 La referencia sale del servidor.** `referenciaHueco` usa solo `FilaFlujoDetalleApi`: `saldo = Σ meses[1..n].saldo` (ignora `meses[0]`, que es `k'`), `porMes` solo con saldo > 0, `mesNecesidad = resumen.primer_mes_falta`. Con `hueco_saldo = 999 999` en la URL, el recuadro muestra el saldo de la API y solo el aviso «cambió».
7. **R-7 Estimación del aporte.** Casos: saldo ene 300 · feb 200 · abr 700 (N = 6). (a) 800 u en ene → `C'` = 0 · 0 · 400 ⇒ queda 400 desde abr, sobrante 0. (b) 1 500 u en ene → queda 0, sobrante 300. (c) 500 u en mar → ene 300 y feb 200 quedan (llega tarde), abr 200 ⇒ queda 700 desde ene. (d) dos entregas (300 ene, 900 abr) → queda 200 en feb, sobrante 200. (e) línea por marca ALFA (RECONOCIDO) en hueco VALOR → no cuenta, motivo «otra fila». (f) marca miembro de un conjunto cuya cabeza es VALOR → cuenta. (g) lote al barrer → no cuenta, motivo «lote». (h) GMLE con otra equivalencia → no cuenta. (i) entrega posterior al tramo → no cuenta en el saldo del tramo. (j) fila con subflujo → la estimación lleva la marca «aproximada».
8. **R-8 Saldo que cambió.** `saldoCambio(1500, 1200, 6)` → `{ antes: 1500, ahora: 1200 }`; `saldoCambio(1203, 1200, 6)` → `null` (redondeo); `saldoCambio(null, 1200, 6)` → `null`.
9. **R-9 Casos sin referencia.** Sin `hueco_agr`: no se pide la fila y el recuadro muestra el texto de B1. Con `404 fila_no_encontrada`: texto de B2 y línea propuesta según el catálogo. Con `sin_cerrada` o error: texto de B3 con «Reintentar». En los tres, «Guardar borrador» funciona igual (prueba de render con la API simulada).
10. **R-10 Nunca bloquea.** Ningún estado del recuadro (cubre, sobra, sin saldo, posibles que cubren, cambió, sin fila, sin flujo) deshabilita «Guardar borrador» ni agrega una validación al cuerpo. Prueba de render.
11. **R-11 «Volver al hueco» sobrevive al guardar.** Tras `onCreada`, la URL tiene `compra=<id>` y el mismo contexto (`consultaContextoHueco`); «← Volver a la lista» y abrir otra compra lo quitan; con `volver` inválido o ausente, el destino es `enlaceFila` del contexto.
12. **R-12 Guardar no mueve el hueco.** Con el fixture del flujo (`tests/flujo.fixture.ts`): agregar como borrador la compra armada desde el hueco deja igual `saldo`, `stock_fin`, `imi`, la señal y `en_camino` de la fila, y sube `posibles` y `posibles_por_mes` en sus unidades (es la R-20 de 08h aplicada a este recorrido).
13. **R-13 Texto de cuándo cuenta.** `textoCuandoCuenta()` es el único texto con «hasta que la confirme» o «hasta que se emita la OC» en `vista-hueco-compra.ts` y en el mensaje de guardado (prueba estática), para que 08h lo cambie en un solo sitio.
14. **R-14 Sin base de datos ni rutas nuevas.** La entrega no agrega archivos en `supabase/migrations/` ni en `src/app/api/` (lo revisa `qa` en el diff; las listas de rutas de `tests/api.guards.*` no cambian).

## 6. Criterios de aceptación / hito de prueba

**Automáticos** (antes de cada commit): `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`. R-1 a R-14 en verde. Sin migración que aplicar. `seguridad` (sonnet) revisa la validación de `volver` y de los `hueco_*` (redirección abierta, inyección en enlaces) y que ninguna ruta cambió. `pruebas` (haiku) suma el recorrido a `docs/pruebas/plan-integral.md` y entrega VERDE antes de publicar.

**Hito con Javier** (sección nueva del checklist, previsiblemente **AF**), con compras rotuladas «PRUEBA 08i» que se cancelan (con 08h, se desestiman) al terminar:

- [ ] En Huecos, como admin (o planner, o gerente), cada tarjeta tiene «Comprar»: destacado en las que tienen falta o quiebre, discreto en las demás. Tocar el resto de la tarjeta sigue abriendo el flujo.
- [ ] Toco «Comprar» en una tarjeta en falta: se abre «Nueva compra» con «← Volver al hueco», el recuadro del hueco (saldo de los mismos meses que la tarjeta, mes de necesidad, por mes, en camino y posibles) y la tarjeta «Línea propuesta» con el género, mundo, línea y agrupación del hueco y la llegada en el mes de necesidad.
- [ ] «Completar la línea»: el formulario viene lleno salvo las unidades; «Usar el saldo» pone el saldo; cambio a «Marca» y veo primero las marcas de esa agrupación.
- [ ] Mientras agrego líneas, el recuadro dice cuánto quedaría por comprar y desde qué mes; con más unidades que el saldo dice que cubre y cuánto sobra. Una línea de otra agrupación o un lote al barrer aparecen como «no cuenta» con su razón.
- [ ] Guardo: veo el detalle de la compra con el mensaje, el aviso de que el hueco no cambia hasta confirmar y el botón «Volver al hueco»; recargo la página y el botón sigue. «Volver al hueco» me deja en Huecos con los mismos filtros que tenía; la tarjeta tiene el mismo saldo.
- [ ] En Compras › Flujo, en el detalle de esa fila, la compra aparece como «posible» en «Llegadas de esta fila»; el botón «Comprar» de la cabecera abre la captura con la misma fila y «Volver al hueco» me devuelve a ese detalle.
- [ ] Como comprador C1: «Comprar» aparece solo en las tarjetas y filas de HOMBRE · URBANO (sus GM); en una de MUJER · CASUAL no está. Si abro a mano el enlace de un hueco de C2, la captura se abre con el recuadro y «Responsable: C2», y puedo guardar.
- [ ] Abro «Comprar», en otra pestaña confirmo (como planner) una compra que cubre ese hueco, y en la primera toco «Actualizar»: el saldo baja; si vuelvo a abrir «Comprar» desde la tarjeta vieja (sin recargar Huecos) veo «El saldo cambió desde que lo viste».
- [ ] Con dos borradores para la misma fila que ya suman más que el saldo, el recuadro avisa de posible duplicado y «Ver esas compras» me lleva a la lista filtrada.
- [ ] Cambio a mano la dirección: borro `hueco_agr` (la línea viene sin agrupación y el recuadro pide elegirla); pongo un `hueco_gml` inventado (se abre en blanco con el aviso); pongo `volver=https://…` (el botón me lleva a la fila, no a otro sitio).
- [ ] «← Volver al hueco» con algo escrito pide «¿Salir sin guardar?».
- [ ] Todo lo anterior en el celular (390 px): el recuadro plegado en una línea, «Comprar» fácil de tocar y nada se sale de la pantalla.

## 7. Fuera de alcance

| Queda fuera | Motivo | Cuándo |
|---|---|---|
| Guardar de qué hueco salió la compra (vínculo compra ↔ fila) | Pediría migración y una regla para filas que cambian o desaparecen; no se pidió | Si Javier lo quiere (pregunta 6), ficha propia |
| «Comprar» desde los totales por GML o desde «Llegadas de …» del grupo | El hueco es por GML × agrupación; desde un GML entero no hay un saldo único (caso B1) | Pregunta 9 |
| Posibles en la tarjeta de Huecos | 08h los deja solo en Compras › Flujo (su pregunta 8); aquí se ven en el recuadro | Con la respuesta de Javier a 08h |
| Impacto completo (IMI antes y después, exceso contra el tope mientras se captura) | Es la entrega de impacto pendiente desde 08g §7; el recuadro estima solo el saldo | Entrega de impacto |
| Comprar varios huecos a la vez («carrito») o proponer una línea por mes de falta | No se pidió; una compra ya admite varias líneas y entregas | Mejora |
| Prellenar el proveedor (habitual de la marca o de la fila) o el costo (precio objetivo de M15) | El hueco no dice a quién se compra; M15 es referencia de precio, no costo | Mejora, con Javier |
| Barra de filtros única y filtros por id entre Huecos, Flujo y Compras (A8) | Tanda 3 del informe; `volver` ya conserva los filtros tal como estén | Tanda 3 |
| Reemplazar los `confirm()` que ya existen en la captura (p. ej. «Quitar línea») | A7, tanda 4; lo nuevo de esta ficha no usa `confirm()` | Tanda 4 |
| Tarjetas en lugar de tabla para Compras en el celular | M11, tanda 5 | Tanda 5 |

## 8. Compatibilidad con 08h (etapas de compra, migración `0054`, en construcción en otra rama)

**08i no depende de 08h ni de la `0054`**: funciona igual con o sin las etapas, porque solo lee la fila (`GET /api/flujo/fila`) y crea con `POST /api/compras`, y 08h no cambia la forma de ninguno de los dos para lo que usa 08i.

| Tema | Antes de 08h | Con 08h | Qué hace 08i |
|---|---|---|---|
| Cuándo cubre el hueco | al confirmar (planner) | al emitir la OC | `textoCuandoCuenta()` (R-13): 08h cambia esa función y `textoCompraCreada`; nada más |
| «Posibles» del recuadro | borradores | etapas de negociación a aprobación SA | sin cambios: `resumen.posibles` ya viene calculado así por el servidor (`ESTADOS_LLEGADA_POSIBLES`) |
| Rótulo de las compras posibles listadas | «Borrador» | la etapa (`ETIQUETA_ESTADO_LLEGADA`) | sin cambios: usa la etiqueta del contrato |
| «Ver esas compras» | lista filtrada `estado=borrador` | «Antes de la OC» (`?etapa=…`; 08h lee el `?estado=borrador` viejo como «Antes de la OC», su §4.1) | sin cambios necesarios |
| Campo «Llegada esperada (todas las líneas)» de la cabecera (08h §2.9) | no existe | existe | si existe, se prellena con el mismo mes propuesto que la línea |
| Mes propuesto y `llegada_vencida` al proponer | — | proponer exige llegada `> k'` | `mesPropuesto` nunca baja de `mesPorDefecto(fecha)`, que es `> k'` en la práctica (caso B4) |
| Compra nueva | nace en borrador | nace en Negociación | sin cambios |

**Riesgo de choque en archivos.** 08h T3 toca también `nueva-compra.tsx`, `formulario-linea.tsx` (rótulo «Llegada esperada»), `vista-captura.ts` (`textoCompraCreada`), `vista-compras.ts` (`?etapa=`) y `registro-panel.tsx`. **Recomendación:** construir 08i después de que T3 de 08h esté en la rama principal, o, si va antes, que 08h rebase sobre 08i. `tarjeta-hueco.tsx`, `huecos-panel.tsx`, `detalle-fila.tsx` y `flujo-panel.tsx` no los toca 08h T1–T3.

## 9. Plan por tandas

| Tanda | Agente (modelo) | Depende de | Archivos | Se da por buena cuando |
|---|---|---|---|---|
| T0 · Revisión | `arquitecto-revisor` (opus) | — | solo lectura | feedback incorporado a esta ficha |
| T1 · Pantalla | `frontend` (opus) | T0; idealmente 08h T3 en la rama principal (§8) | nuevos `src/components/compras/vista-hueco-compra.ts` y `recuadro-hueco.tsx`; `tarjeta-hueco.tsx`, `src/app/(app)/compras/huecos-panel.tsx`, `detalle-fila.tsx`, `src/app/(app)/compras/flujo/flujo-panel.tsx`, `vista-compras.ts`, `src/app/(app)/compras/registro/registro-panel.tsx`, `nueva-compra.tsx`, `formulario-linea.tsx`, `vista-captura.ts` (solo si hace falta exportar algo); pruebas `tests/compras.hueco-compra.test.ts`, `tests/compras.pantalla.estatico.test.ts`, `tests/compras.pantalla.render.test.ts`. Antes de tocar nada, leer la guía de Next 16 en `node_modules/next/dist/docs/` (`useSearchParams` y `Link`), como exige `AGENTS.md` | R-1 a R-14; lint, tsc, vitest y build limpios; 390 px sin nada fuera |
| T2 · QA | `qa` | T1 | solo lectura | hito de §6 recorrido en Chromium con datos sintéticos; diff sin migraciones ni rutas nuevas |
| T3 · Seguridad | `seguridad` (sonnet) | T2 | solo lectura | sin críticos ni altos: `volver`, `hueco_*`, ningún guard cambiado |
| T4 · Pruebas | `pruebas` (haiku) | T3 | solo lectura | VERDE según `docs/pruebas/plan-integral.md` |
| T5 · Cierre | `documentador` | T4 | `docs/**`, `src/lib/version.ts` | PLAN, CHANGELOG, DECISIONES (349 a 356), checklist (AF); versión anunciada a Javier |

No hay tanda de `datos` ni de `backend`: no cambia la base ni la API (decisión 349).

## 10. Decisiones propuestas (provisionales; se registran al construir)

- **349 · El recorrido «hueco → compra» no toca la base de datos ni la API.** El contexto viaja en la URL de `/compras/registro?nueva=1` como ids validados con zod (`hueco_gml`, `hueco_agr`, `hueco_eq`, `hueco_meses`, más `hueco_saldo` y `hueco_mes` solo para avisar que cambió, y `volver`); la referencia del hueco se lee siempre de `GET /api/flujo/fila`; la compra se guarda con el `POST /api/compras` de siempre, sin campos nuevos. El contexto nunca es un permiso ni un dato guardado. *Descartado:* columna o tabla de vínculo compra ↔ hueco (migración sin pedido); ruta nueva «crear desde hueco» (duplicaría la validación de 08g); usar el saldo de la URL como dato (se puede manipular y envejece).
- **350 · Quién ve «Comprar»: admin, planner y gerente de compras en toda tarjeta y fila; el comprador solo en las de sus GM (`mia`).** Extiende la 297 como **regla de presentación** a este botón. «Nueva compra» sigue abierta a cualquier GML (decisión 109, compras cruzadas) y un enlace con contexto de un GM ajeno se respeta, con el responsable a la vista. *Por qué:* que el comprador vea la acción donde le toca actuar sin cerrarle las compras cruzadas. *Descartado:* ocultar el contexto al comprador fuera de sus GM (contradiría la 109 sin proteger nada); mostrarle el botón en todas (Javier pidió sus GM). **Entrada propuesta para `DECISIONES.md`, por cambiar una decisión registrada:** «La 297 (las tablas de llegadas muestran al comprador solo sus GM) se extiende, como regla de presentación, al botón “Comprar” de Huecos y del detalle de la fila; “el responsable es un filtro, no un permiso” (decisión 28) y la 109 siguen valiendo».
- **351 · La línea propuesta:** específica, con el GML (y la equivalencia si es GMLE) y **la agrupación de marca del hueco**, llegada en el mes de necesidad o en el primero permitido (`mesPorDefecto`), **sin unidades** (botón «Usar el saldo»); no se agrega sola: tarjeta «Línea propuesta desde el hueco» con «Completar la línea». Lo que el catálogo vigente no admite queda vacío con aviso. *Descartado:* abrir el diálogo solo al entrar (tapa el recuadro en el celular); prellenar las unidades (empuja a comprar justo el saldo sin mirar); una línea por mes de falta.
- **352 · El recuadro de referencia** muestra saldo de los mismos `N` meses del origen, mes de necesidad, saldo por mes, en camino y posibles, y estima lo que dejaría la compra con la fórmula secuencial de `C_m` (exacta para el saldo de una fila sin subflujo intercompany con las líneas específicas atribuibles; aproximada con subflujo; sin lotes ni otras filas). **Nunca bloquea**; el exceso contra el tope lo calcula el servidor al confirmar (decisión 26, 08g R13). *Descartado:* restar unidades al saldo sin la fórmula (daría por cubierto un mes al que la compra llega tarde); calcular el impacto completo (es la entrega de impacto).
- **353 · «Volver al hueco»:** `volver` es una ruta relativa validada contra dos destinos (`/compras` y `/compras/flujo`, con su consulta), se conserva en la URL del detalle tras guardar y sobrevive a la recarga; «← Volver» de la captura también vuelve al hueco con la guardia de salida; sin `volver` válido, se arma desde la fila. Al guardar, la persona queda en el detalle de la compra (avisos, embarque, fotos) con el botón. *Descartado:* volver directo al hueco al guardar (se pierden los avisos de la creación, pregunta 10); aceptar cualquier ruta interna en `volver`.
- **354 · Casos borde sin bloqueo:** fila inexistente, flujo no disponible, GML sin agrupación, fila sin curva, saldo que cambió, hueco ya cubierto o posibles que lo cubren: la captura sigue con un aviso y nada de lo que acepta el servidor cambia. El saldo no se recomprueba al guardar (el borrador no cuenta).
- **355 · Compatible con 08h sin depender de ella:** no usa la `0054`; el texto de cuándo cubre el hueco vive en una sola función; con 08h, el campo «Llegada esperada (todas las líneas)» también se prellena. Versión de parche (`· M8 i`).
- **356 · «Comprar» en todas las tarjetas**, destacado (primario) en falta y quiebre y discreto (secundario) en las demás señales. *Por qué:* también se compra para reponer una fila al día o para una temporada que la curva no ve; ocultarlo obligaría a volver al menú. *Descartado:* solo en falta y quiebre (pregunta 1).

## 11. Preguntas para Javier (con la respuesta por defecto con que se construiría)

1. **¿«Comprar» va en todas las tarjetas o solo en las que tienen falta o quiebre?** *Por defecto: en todas, destacado en falta y quiebre (decisión 356).*
2. **¿La línea propuesta va por agrupación de marca (como el hueco) o te pide la marca?** *Por defecto: por agrupación; si cambias a marca, primero salen las marcas de esa agrupación.*
3. **¿Las unidades se prellenan con el saldo por comprar?** *Por defecto: no; hay un botón «Usar el saldo» junto al campo.*
4. **¿La llegada propuesta es el mes en que hace falta (o el mes siguiente a la compra si ese ya pasó)?** *Por defecto: sí.*
5. **Un comprador ve «Comprar» solo en sus GM; si abre un enlace de un hueco de otro, ¿lo dejamos comprar con la línea propuesta?** *Por defecto: sí (las compras cruzadas siguen permitidas, decisión 109), con el responsable a la vista.*
6. **¿Quieres que la compra recuerde de qué hueco salió** (para ver después qué huecos se atacaron)? *Por defecto: no; pediría un cambio en la base de datos y otra ficha.*
7. **¿Mostramos en la tarjeta del hueco las unidades ya «posibles» (compras sin confirmar) para no duplicar?** *Por defecto: no en esta entrega (es la pregunta 8 de 08h); se ven en el recuadro de la compra nueva y en el Flujo.*
8. **Cuando dices «si el flujo está cerrado», ¿a qué te refieres?** Lo interpretamos como: no hay flujo (falta la proyección o el mes publicado) o el mes de necesidad ya quedó publicado; en los dos casos se puede comprar igual, con aviso. *Por defecto: esa interpretación.* Si quieres otra cosa (por ejemplo, no dejar comprar en filas con exceso), se ajusta.
9. **¿Hace falta «Comprar» también desde los totales por línea (GML entero, sin agrupación)?** *Por defecto: no en esta entrega; el hueco se mide por agrupación.*
10. **Al guardar, ¿te quedas en el detalle de la compra con «Volver al hueco», o vuelves directo al hueco?** *Por defecto: te quedas en el detalle (ves los avisos y puedes asignar embarque y fotos) con el botón «Volver al hueco» a la vista.*
