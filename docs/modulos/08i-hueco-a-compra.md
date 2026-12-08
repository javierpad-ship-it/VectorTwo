# 08i · Recorrido «hueco → compra»: «Comprar» desde el hueco con la línea propuesta y el saldo a la vista

> **Estado: construida como `0.28.1 · M8 i` (2026-12-08), encima de la `0.28.0 · M8 h`; QA, seguridad y pruebas integrales pasadas; falta el hito con Javier (sección AF de `docs/pruebas/cowork-checklist.md`) y sus respuestas a la §11, con cuyos valores por defecto se construyó.** Commits `8db8459` (T1) y `aadb663` (correcciones de QA). Decisiones registradas en `docs/DECISIONES.md`: 349 a 356 (las de §10, con su número) y 388 a 391 (de la construcción). Lo que se apartó de esta ficha está en «Cambios respecto a la especificación», justo debajo; el resto de la ficha describe lo construido.
>
> **Cambios respecto a la especificación** (decisiones 388 a 391):
>
> - **Texto de «cuándo cuenta» (388).** Con 08h ya mezclada, `TEXTO_CUANDO_CUENTA` dice «No cuenta en el flujo hasta que JPA y SA la aprueben y se emita su OC», no los dos textos que preveía §3.4. Sale de una plantilla con variante plural, `TEXTO_CUANDO_CUENTAN`, que usa también el importador (un cuarto sitio que §3.4 no listaba). R-13 busca además «se emita su OC» y «hasta que se aprueben».
> - **Aviso de otra agrupación (389).** El aviso no bloqueante de §4.2 sale también cuando se elige «Agrupación de marcas» con una agrupación distinta de la del hueco, no solo con una marca de otra agrupación.
> - **`k'` y meses del tramo (390).** `k'` se toma de `meses[0]` de la fila leída. Sin `hueco_meses`, el tramo usa `meses_tarjeta` de la cabecera de Huecos que ya lee el registro, con 6 por defecto mientras no llega (§3.1 decía `parametros.meses_tarjeta` sin decir de dónde).
> - **Arreglos de QA (391).** El «Volver al hueco» del mensaje de compra creada solo se pinta mientras el contexto sigue en la URL (`mensajeEnRecorrido`) y se suelta en toda transición que limpia el contexto. El aviso «El saldo cambió desde que lo viste» queda fuera del contenido plegable y la línea plegada termina en «· cambió» (§4.2 punto 3 solo pedía «Hueco: 1 200 u desde ene-27 ▾»).
> - **Versión.** `0.28.1 · M8 i` y no `0.26.3` ni `0.27.1`: 08h cerró antes con la `0.28.0 · M8 h` y la regla de PLAN §5 da un parche de la vigente con la letra de la ficha. La sección del hito es la AF, como se preveía.
>
> **Especificación original** (se conserva como se escribió, con los ajustes de arriba): especificación del `arquitecto` (opus), 2026-12-08, ajustada el mismo día con la revisión independiente del `arquitecto-revisor` (estimación por componente y sobre todo el horizonte, posibles por la misma fórmula, «Comprar» para el comprador en todas las tarjetas con predicado propio, línea propuesta por marca, invariante contra `proyectarFila`, 404 del flujo y 07k, navegación con `Link`, una sola constante de «cuándo cuenta»). Sin construir y sin respuestas de Javier.** Responde al hallazgo **A2** del informe `docs/ux/informe-ux-2026-12-07.md` (cambio de fondo 1, tanda 2). El otro cambio de fondo de la tanda 2 (A3, llegadas del Flujo con marca, proveedor y fecha) ya está construido en la `0.26.1 · M8 h1` y **no se rediseña aquí**.
>
> - **Base de datos: ninguna migración, ninguna tabla, columna ni función nueva.** Es una decisión de diseño (349), no un recorte: todo lo que hace falta ya existe.
> - **API: ninguna ruta nueva ni ningún contrato cambiado.** Se reutilizan `GET /api/flujo/fila` (la referencia del hueco, leída siempre del servidor) y `POST /api/compras` (la compra, con su validación de siempre). Lo único nuevo es un **contrato de URL** de la pantalla `/compras/registro` (§3.1) y un predicado de rol en `src/lib/auth/roles.ts` (§3.3).
> - **Versión propuesta:** la siguiente **de parche** libre al cerrar, con la letra de la ficha: `0.26.3 · M8 i` si cierra antes que las etapas de 08h (la `0.26.2` la tomó la tanda 1 de UX, decisión 362), o `0.27.1 · M8 i` si 08h toma antes la `0.27.0 · M8 h` (regla de PLAN §5: sin migración ni ruta nueva, parche). Commits `M8:`. Hito: la siguiente sección libre de `docs/pruebas/cowork-checklist.md` (previsiblemente **AF**; la AE es de 08h).
> - **Compatible con 08h** (etapas de compra, migración `0054`, en otra rama) y con **07k** (proyección viva): no depende de ninguna ni las bloquea. Lo que cambia según estén o no va en §8.
> - Decisiones propuestas: **349 a 356, provisionales** (§10), a continuación de las 334 a 348 de 07k; se registran en `docs/DECISIONES.md` al construir, corridas a la siguiente libre si otra ficha cierra antes. La 350 toca el alcance de la 297 y la 109: ver la entrada propuesta en §10.
> - Sin datos reales en pruebas: comprador C1 (responsable de HOMBRE · URBANO), C2 (de MUJER · CASUAL) y C3 (sin GM asignados), planner P, gerente de compras G, admin A; fila «HOMBRE · URBANO · DENIM × VALOR»; marcas ALFA (RECONOCIDO), GAMA (VALOR, con subflujo intercompany en la fila) y BETA (VALOR, al barrer); proveedor «Proveedor Norte».

## 0. Punto de partida (verificado en el árbol el 2026-12-08, `0.26.1 · M8 h1`)

| Pieza | Estado real |
|---|---|
| Tarjeta del hueco (`src/components/compras/tarjeta-hueco.tsx`) | Toda la tarjeta es un enlace al flujo de la fila (el `Link` del título con `after:absolute after:inset-0 after:z-10`); el único rótulo de acción es «Ver flujo» (un `span` `aria-hidden`). El comentario dice que «Comprar» llegaría con `0.13.1`: no llegó. El sello va en `relative z-20` para quedar por encima del enlace |
| Datos de la tarjeta (`vista-huecos.ts`, `TarjetaVista`) | Ya trae todo el contexto: `gml_id`, `equivalencia_id`, `agrupacion_marca_id`, nombres, `mia` (calculado en el servidor), `saldo_n_meses` (`Σ C_m` de los próximos `N` meses de la pantalla), `primer_mes_falta`, `saldo_primer_mes`, `senal`. `enlaceFila(t)` arma `/compras/flujo?gml&agr&eq`. Huecos guarda sus filtros en la URL **por nombre** (A8) y su «Mostrar más» en memoria |
| Detalle de la fila del flujo (`detalle-fila.tsx`) | Cabecera con la ruta, el stock y el sello; matriz; «Llegadas de esta fila» (08h T3b). No recibe el rol: el panel le pasa enlaces ya armados (`hrefLlegadasGml`). `FilaFlujoDetalleApi` trae `mia`, `resumen` completo (`senal`, `saldo_n_meses` con `meses_tarjeta`, `primer_mes_falta`, `posibles`), `meses` con `saldo` y `senal` por mes (`meses[0]` es `k'`, con saldo 0), `posibles_por_mes`, `llegadas` (con `firme`) y, en filas con regla de intercompany (M13), `subflujos[]` (`marca_id`, `meses[].saldo`) y `resto.meses[].saldo` |
| Saldo por comprar | `C_m = max(0, obj_m − (S*_{m−1} + I_m − D_m))`, secuencial (`src/lib/flujo/imi.ts`, `proyectarFila`): `Σ C_m` de los `N` meses es lo que hay que comprar en ese tramo, **con lo firme en camino ya descontado** (`I_m`). En una fila con subflujo, el saldo de la fila es la **suma por componente** (cada marca con regla y el resto, cada uno con su rango; `modelo.ts` suma `m.saldo` de los componentes). Una entrega con mes `≤ k'` ingresa en `k'+1` y queda «vencida» (`ingresos.ts`). Un borrador **no** cuenta (`ESTADOS_QUE_CUENTAN`); desde 08h T3b se ve como «posible» sin sumar |
| `GET /api/flujo/fila` | `requireUser`; `404 fila_no_encontrada` si la fila no está en el flujo de hoy; `404 sin_cerrada` / `404 sin_mes` si no hay flujo (con 07k, `sin_cerrada` pasa a `sin_proyeccion`). Calcula `mia` con la sesión. `filaQuerySchema` pide `agrupacion_marca_id`. Hook `useFilaFlujo` (`src/lib/flujo/use-flujo.ts`) |
| «Nueva compra» (`nueva-compra.tsx`, 08g) | Vive en `/compras/registro?nueva=1` (decisión 243). Nace vacía: `cabeceraVacia(hoy, viaje)` y cero líneas; «+ Agregar línea» abre `DialogoLinea` con `lineaVacia(mesPorDefecto(fecha))`. Al guardar (`POST /api/compras`) el panel pasa a `?compra=<id>` con `textoCompraCreada`. «← Volver a Compras» con la guardia de salida (`useGuardiaSalida`). El panel navega dentro de sí con `irA` (`window.history.pushState`/`replaceState` sobre la misma ruta) |
| `vista-compras.ts` | `leerParametrosCompras` / `consultaCompras`: `compra`, `nueva`, `importar` y los filtros de la lista por id. Ningún parámetro de partida para la compra nueva |
| `POST /api/compras` | `requireUser`; `crearCompraSchema` es `strictObject`; regla 15 contra el catálogo vigente; nace en borrador a nombre de quien la crea. El comprador puede comprar **cualquier** GML, marca o proveedor (decisión 109, compras cruzadas) |
| Roles (`src/lib/auth/roles.ts`) | Fuera de `roles.ts` y `nav.ts` nadie compara un rol con un literal (00b R-8, prueba estática). `veSoloSusGmEnLlegadas(rol)` existe para la 297 y **no** se reutiliza aquí (su significado es otro) |

**Consecuencia.** El recorrido se arma entero en la pantalla: la tarjeta y la fila ya saben qué fila son, el servidor ya da la referencia fresca de esa fila (también por componente) y ya valida la compra. Lo que falta es el puente (botón, URL, línea propuesta, recuadro y vuelta).

## 1. Objetivo

Que el comprador (y el planner, el gerente y el admin) pase **de un hueco a registrar su compra en un toque**, sin volver a elegir género, mundo, línea y agrupación de memoria, viendo mientras captura **cuánto falta comprar y desde qué mes**, qué compras sin confirmar ya apuntan a ese hueco y cuánto del saldo deja cubierto la compra que está armando; y que al guardar pueda **volver al hueco** de donde salió. El contexto viaja solo como ayuda de pantalla: nunca da permisos ni sustituye la validación del servidor, y la referencia se lee siempre fresca.

## 2. Modelo de datos

**Sin cambios de base de datos** (decisión 349). Ninguna tabla, columna, índice, función ni migración; no se regenera `database.types.ts`.

- El contexto del hueco (fila = GML × equivalencia × agrupación de marca) se identifica con tres ids que ya existen (`genero_mundo_linea.id`, `equivalencias.id`, `agrupaciones_marca.id`).
- La referencia (saldo por mes y por componente, mes de necesidad, en camino, posibles) la calcula el flujo de hoy en `GET /api/flujo/fila`.
- La compra se guarda con `crear_compra` (0049) por `POST /api/compras`, sin cambiar su cuerpo.

*Descartado:* una columna `compras.hueco_origen` o una tabla de vínculo compra ↔ fila (pediría migración y una regla para filas que cambian o desaparecen; pregunta 7); escribir el origen en el `resumen` del evento `crear` (lo escribe siempre la `0049`, 08g §12 punto 1).

## 3. Contratos

### 3.1 Contrato de URL de `/compras/registro` (nuevo; solo pantalla)

La compra nueva acepta un **contexto de hueco** opcional. Solo se lee con `nueva=1` (captura) o con `compra=<id>` (detalle recién creado, para «Volver al hueco»); en la lista se ignora.

| Parámetro | Valor | Para qué | Si no es válido |
|---|---|---|---|
| `nueva` | `1` | abre «Nueva compra» (08g, sin cambios) | — |
| `hueco_gml` | uuid | nodo género · mundo · línea de la fila | **no hay contexto**: «Nueva compra» abre en blanco con el aviso «El enlace del hueco no es válido: completa la compra a mano» |
| `hueco_agr` | uuid | agrupación de marca de la fila | se ignora: caso B1 (GML sin agrupación) |
| `hueco_eq` | uuid | equivalencia | se ignora; **también se ignora si el nodo es GML** (§3.3, `normalizarContexto`) |
| `hueco_meses` | entero 1 a 24 | los `N` meses del saldo con que se vio el hueco | se usa `parametros.meses_tarjeta` |
| `hueco_saldo` | entero 0 a 10 000 000 | el saldo **que vio** la persona | se ignora (no hay aviso «cambió») |
| `hueco_mes` | `aaaa-mm` | el mes de necesidad que vio | se ignora |
| `volver` | ruta relativa (abajo) | a dónde lleva «Volver al hueco» | se arma desde la fila (`enlaceFila`); sin `hueco_agr`, `/compras` |

**No viajan** género, mundo ni línea por separado (se derivan de `hueco_gml` con el árbol: dos fuentes podrían contradecirse), ni nombres.

**Uso de cada uno.** `hueco_saldo` solo sirve para el aviso «cambió desde que lo viste»; `hueco_mes` **solo prellena el mes** de la línea propuesta mientras la referencia no llegó o si falla (B2, B3): cuando llega la fila, manda su `primer_mes_falta`. Ninguno se muestra como dato. Las cifras son siempre las de `GET /api/flujo/fila`.

**Validación con zod** (en `src/components/compras/vista-hueco-compra.ts`, puro, con el patrón de `leerParametrosCompras`): cada campo se valida por separado con `safeParse` y el que falla se descarta solo, salvo `hueco_gml`, sin el cual no hay contexto.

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
/** Contrato reutilizable: lo usan Huecos y el Flujo, y lo usará «Comprar» de Pendientes (08d P4). */
export function hrefComprar(f: { gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string }, op: { meses: number; saldo: number; mes: string | null; volver: string }): string;
```

`ParametrosCompras` (`vista-compras.ts`) suma `hueco: ContextoHueco | null`; `consultaCompras` lo escribe solo si `nueva` o `compra` están puestos. **Limpieza explícita:** toda transición del panel que no sea «guardar la compra nueva» (volver a la lista, abrir otra compra desde un enlace o un aviso, abrir el importador, abrir otra «Nueva compra» desde el botón de siempre) pone `hueco: null`. No basta con el `...parametros` de `irA`, que lo arrastraría.

**Lo que este contrato NO es** (decisión 349): no es un permiso, no es un dato que se guarde y no llega al servidor. `volver` se valida contra una lista cerrada de dos rutas internas para que no sirva de redirección abierta.

### 3.2 Rutas de la API (sin cambios)

| Ruta | Método | Guard | Uso en 08i | Cuerpo / consulta | Respuesta `{ data }` | Errores que la pantalla trata |
|---|---|---|---|---|---|---|
| `/api/flujo/fila` | GET | `requireUser` | referencia del hueco (§4.3) | `filaQuerySchema` con el **contexto normalizado** (`gml_id`, `equivalencia_id` solo si el nodo es GMLE, `agrupacion_marca_id`), sin cambios | `FilaFlujoDetalleApi`, sin cambios: `meses[].saldo` y `.senal`, `subflujos[].marca_id` y `.meses[].saldo`, `resto.meses[].saldo`, `resumen`, `posibles_por_mes`, `llegadas` (las de `firme = false`), `llegadas_ocultas`, `mia`, `responsable`, nombres | `404 fila_no_encontrada` → caso B2. **Cualquier otro 404** (`sin_cerrada`, `sin_mes`, con 07k `sin_proyeccion`, o uno futuro), `5xx` o fallo de red → caso B3 con el mensaje de la API. Sin `hueco_agr` no se llama (B1) |
| `/api/compras` | POST | `requireUser` | guardar la compra | `crearCompraSchema`, **sin cambios** (`strictObject`): el contexto **no** viaja en el cuerpo | `201 { compra, avisos }` | los de 08g §3.2 |
| `/api/flujo/huecos`, `/api/flujo` | GET | `requireUser` | sin cambios (ya traen `mia` y los ids) | — | — | — |

**El servidor revalida todo, como hoy:** que la fila existe y qué saldo tiene (flujo de hoy), si es `mia` para quien llama (sesión) y que la línea es válida (regla 15 contra el catálogo vigente). Nada de lo que traiga la URL cambia lo que el servidor acepta o rechaza. **Ninguna prueba de guardas de la API cambia** (`tests/api.guards.*`).

### 3.3 Predicado de rol y funciones puras nuevas (contrato para `frontend` y `qa`)

**En `src/lib/auth/roles.ts`** (el único sitio donde se comparan roles, 00b R-8): `limitaComprarASusGm(rol: Rol): boolean` → `true` para el comprador, `false` para admin, planner y gerente de compras. Predicado propio y no `veSoloSusGmEnLlegadas`: la 297 y esta decisión pueden separarse (Javier puede restringir una y no la otra, pregunta 1), y reutilizar el de llegadas las ataría. Con el valor por defecto de la 350, el predicado solo decide el **tono** del botón; si Javier elige restringir, decide además si se ve.

**En `src/components/compras/vista-hueco-compra.ts`:**

| Función | Qué devuelve |
|---|---|
| `botonComprar(rol, mia, senal)` | `{ visible, tono }`. Por defecto (350): `visible = true` siempre; `tono = "primario"` si la señal es falta o quiebre **y** (`!limitaComprarASusGm(rol)` o `mia`), si no `"secundario"`. Con la variante restringida (pregunta 1): `visible = !limitaComprarASusGm(rol) || mia` |
| `normalizarContexto(contexto, catalogo)` | el contexto con `eq = null` si el nodo es GML (nivel `GML`) o si la equivalencia no es de ese nodo; es el que se usa para la consulta de la fila, la línea propuesta y `enlaceFila` |
| `lineaPropuesta(contexto, referencia \| null, catalogo, fechaCompra)` | `{ borrador: BorradorLinea, avisos: CodigoAvisoPropuesta[] }`: la línea de §4.2 sobre `lineaVacia` |
| `mesPropuesto(mesNecesidad, fechaCompra)` | el mayor entre el mes de necesidad (de la fila; si aún no llegó, `hueco_mes`) y `mesPorDefecto(fechaCompra)`; sin mes, `mesPorDefecto` |
| `referenciaHueco(detalle, n)` | `{ componentes, saldoTramo, saldoDespues, porMes, mesNecesidad, senal, enCaminoFirme, posiblesTramo, posiblesLista, kPrima, conSubflujo }`. `componentes` = los subflujos (`marca_id`, saldo por mes) y el `resto`, o un solo componente `fila` si no hay subflujos; `saldoTramo = Σ meses[1..n].saldo`; `saldoDespues = Σ meses[n+1..H].saldo`; `senal = peorSenal(meses[1..n].senal)` (no `resumen.senal`, que usa `meses_tarjeta` y puede ser otro `N`; con la fila sin curva, `sin_curva`); `posiblesTramo` = `posibles_por_mes` recortado a los `N` meses; `posiblesLista` = `llegadas` con `firme = false` (vacía si `llegadas_ocultas`) |
| `simularSaldo(saldos, llegadas)` | la fórmula de §4.3 sobre una serie: `{ queda: number[], sobrante: number }` |
| `aporteAlHueco(referencia, lineas, contexto, catalogo)` | §4.3: por componente y sobre todo el horizonte: `{ quedaTramo, desdeTramo, quedaDespues, desdeDespues, sobrante, cubreTramo, lineasQueNoCuentan: { indice, motivo }[] }` |
| `aporteConPosibles(referencia, aporte)` | lo mismo sumando los posibles del tramo (§4.3); `null` si no se puede atribuir (fila con subflujo y posibles sin marca identificable) |
| `entregasComoSaldo(referencia, fechaCompra)` | las entregas para «Repartir como el saldo» (§4.2) |
| `saldoCambio(visto, fresco, n)` | `null` si `|visto − fresco| ≤ n` (tolerancia de redondeo: un redondeo por mes); si no, `{ antes, ahora }` |
| `TEXTO_CUANDO_CUENTA` | **una sola constante** (§3.4) |

### 3.4 Una sola constante para «cuándo cuenta»

`TEXTO_CUANDO_CUENTA` (en `vista-captura.ts`, junto a `textoCompraCreada`, que pasa a usarla) = «No cuenta en el flujo hasta que la confirme un planner» antes de 08h; con 08h, «… hasta que se emita la OC». La usan **tres** sitios: `textoCompraCreada`, el párrafo de ayuda de `nueva-compra.tsx` y el aviso fijo del recuadro. Prueba estática (R-13): ese texto no aparece escrito en ningún otro archivo, para que 08h lo cambie en un solo lugar.

## 4. Pantallas

Kit de Vector2 (`Button`, `Card`, `Alert`, `Badge`, `EmptyState`, `DialogoConfirmar`, `Field`/`Select`), `es-PE`, 390 px. Nada nuevo usa `confirm()` (A7).

### 4.1 Dónde aparece «Comprar» y quién lo ve (decisiones 350 y 356)

| Dónde | admin · planner · gerente de compras | comprador |
|---|---|---|
| **Tarjeta del hueco** (Compras › Huecos) | en todas; primario en falta o quiebre | en todas las que ve; **primario solo en las de sus GM** con falta o quiebre, secundario en el resto (también en las de otros GM) |
| **Detalle de una fila** (Compras › Flujo mensual, cabecera, junto al sello) | ídem | ídem (`detalle.mia`) |
| «Nueva compra» en Compras (08g) | sin cambios | sin cambios: cualquier GML (decisión 109) |

*Por qué el comprador lo ve también fuera de sus GM:* las compras cruzadas por paquetes son el caso normal (109) y un comprador sin GM asignados (C3) no vería ningún «Comprar» si se restringiera. El tono marca lo suyo sin cerrarle lo demás. Es una regla de **presentación** (como la 297): el botón no protege nada.

**En la tarjeta** (`tarjeta-hueco.tsx`, props nuevas `hrefComprar?: string` y `tonoComprar?: "primario" | "secundario"`; sin `hrefComprar`, no hay botón):

- Abajo a la derecha, al lado de «Ver flujo»: un `Link` de Next con aspecto de botón, **«Comprar»**, en `relative z-20` para quedar por encima del enlace de toda la tarjeta (como el sello), con `aria-label="Comprar para HOMBRE URBANO DENIM, VALOR"`. 44 px en pantalla táctil (M11). Orden de tabulación: título (ver flujo) → «Comprar».
- El enlace lo arma `huecos-panel.tsx` con `hrefComprar(t, { meses, saldo: t.saldo_n_meses, mes: t.primer_mes_falta, volver: <URL actual de Huecos con sus filtros> })`.

**En el detalle de la fila** (`detalle-fila.tsx`, mismas props): botón «Comprar» en la cabecera, a la izquierda del sello. Lo arma `flujo-panel.tsx` (que ya tiene el rol) con `meses = parametros.meses_tarjeta`, **`saldo = detalle.resumen.saldo_n_meses`** (el que calcula el servidor con esos meses, no una suma en el navegador), `mes = resumen.primer_mes_falta` y `volver = <URL actual del flujo con la fila abierta>`.

**Navegación.** Pasar de Huecos o del Flujo a la captura, y de la captura o del detalle de vuelta al hueco, es **cambiar de página**: siempre con `Link` o `router.push` de Next, **nunca** con `irA` del panel de Compras (que solo reescribe la URL de su propia ruta con `history.pushState`). Antes de construir, leer la guía de Next 16 en `node_modules/next/dist/docs/` (`Link`, `useRouter`, `useSearchParams`), como exige `AGENTS.md`.

### 4.2 «Nueva compra» con contexto de hueco

`registro-panel.tsx` lee y normaliza el contexto y se lo pasa a `NuevaCompra` (prop nueva `hueco?: { contexto: ContextoHueco }`); `NuevaCompra` pide la fila con `useFilaFlujo` (si hay `agr`).

De arriba abajo:

1. **«← Volver al hueco»** en lugar de «← Volver a Compras», con la guardia de salida de siempre («¿Salir sin guardar?»). Lleva a `volver`; si falta, a la fila (`enlaceFila`); sin `hueco_agr`, a `/compras`.
2. Título «Nueva compra» y la ayuda de siempre, con `TEXTO_CUANDO_CUENTA`.
3. **Recuadro de referencia del hueco** (§4.3). Mientras se lee la fila: «Calculando la referencia del hueco…» (la captura ya se puede usar). En el celular, plegado a una línea («Hueco: 1 200 u desde ene-27 ▾»).
4. Cabecera (sin cambios; nada se prellena desde el hueco: proveedor, fecha, moneda, OC y viaje son de la compra, no de la fila). Con 08h, ver §8 sobre «Llegada esperada (todas las líneas)».
5. **Líneas**: mientras no se haya agregado ninguna, en lugar del `EmptyState` vacío, una tarjeta **«Línea propuesta desde el hueco»** con su resumen («Específica · HOMBRE · URBANO · DENIM · marca de VALOR por elegir · llega ene-27 · faltan las unidades») y el botón **«Completar la línea»**, que abre `DialogoLinea` con `inicial = lineaPropuesta(...)`. Debajo, «o agrega otra línea». La línea propuesta **no** se agrega sola (decisión 351). Si se cierra el diálogo sin guardar, la tarjeta propuesta sigue.
6. Total y «Guardar borrador» (sin cambios).

**La línea propuesta** (`lineaPropuesta`, decisión 351):

| Campo | Valor propuesto | Cuándo no se prellena (y aviso en el diálogo) |
|---|---|---|
| Tipo | Específica | — |
| Género, Mundo, Línea | los del nodo `hueco_gml` | nodo inexistente o no vigente → vacíos: «Esa línea ya no está vigente en el árbol: elige otra» |
| Equivalencia | `hueco_eq`, si el nodo es GMLE y la equivalencia es suya y está activa | nodo GMLE sin equivalencia válida → vacía y el formulario la pide como siempre |
| Marca o agrupación | **«Marca» seleccionado y vacío**, con las marcas de la agrupación del hueco primero (grupo «Marcas de VALOR», luego «Otras marcas»). «Agrupación de marcas» queda como opción y, si se elige, viene puesta la del hueco | agrupación inexistente o inactiva, o sin `hueco_agr` → «Marca» vacío sin grupo destacado: «Elige la marca» |
| Unidades | **vacío** (pregunta 4) | — |
| Mes de llegada | `mesPropuesto(mes de necesidad, fecha)` | si el mes de necesidad es anterior al primero permitido: «El hueco empieza en dic-26; lo más pronto que se propone es ene-27» |
| Tallas, destino, costo, nota | los de `lineaVacia` | — |

*Por qué «Marca» por defecto:* según la revisión independiente, el **81 %** de las líneas de compra registradas en Vector2 son por marca; proponer la agrupación empujaría a guardar líneas menos precisas. Las marcas de la agrupación del hueco salen primero porque son las que cuentan para él.

**Dentro de `DialogoLinea`** (prop nueva opcional `referencia?: { texto: string; saldoTramo: number; entregas: { periodo: string; unidades: number }[] }`):

- Un renglón fijo arriba: «Hueco: saldo ene–jun 1 200 u (con lo firme en camino ya descontado) · hace falta desde ene-27».
- Junto a Unidades, **«Usar el saldo (1 200 u)»**: escribe ese número (una entrega en el mes propuesto).
- **«Repartir como el saldo»**: activa «Partir en varias entregas» con una entrega por mes con saldo del tramo y esas unidades (`entregasComoSaldo`): los meses anteriores a `mesPorDefecto(fecha)` se juntan en el primero permitido; respeta el tope de 24 entregas. Todo se puede cambiar después.
- Si elige una marca cuya agrupación (la de su unidad de marca) no es la del hueco, aviso no bloqueante: «ALFA es RECONOCIDO: esta línea no cuenta para el hueco de VALOR».

### 4.3 Recuadro de referencia del hueco

Siempre leído de `GET /api/flujo/fila` y calculado con `referenciaHueco`, `aporteAlHueco` y `aporteConPosibles`:

| Bloque | Ejemplo |
|---|---|
| Título | «Hueco: HOMBRE · URBANO · DENIM × VALOR» (› equivalencia si la hay), con el sello de `peorSenal(meses[1..N])` y, si no es suyo para un comprador, «Responsable: C2» |
| Mes de necesidad | «Hace falta desde ene-27». Sin saldo en el tramo pero con `primer_mes_falta` después: «Sin saldo por comprar en los próximos 6 meses; hace falta desde ago-27, fuera de ese tramo». Sin falta en todo el horizonte: «Sin saldo por comprar en el horizonte» |
| Saldo | «Saldo por comprar ene–jun: **1 200 u**» con la nota «ya descuenta lo firme en camino», y en chico los meses con saldo («ene 300 · feb 200 · abr 700»). Aparte: «Después de jun: 900 u más» si `saldoDespues > 0` |
| Lo que ya viene | «En camino (firme): 300 u, ya restado del saldo». **Compras sin confirmar para esta fila** (posibles, no suman): una línea por compra de `posiblesLista`, con número (enlace a su detalle, `/compras/registro?compra=<id>`), proveedor, marca, mes y unidades; total del tramo. Al comprador en una fila que no es de sus GM, solo el total («600 u en compras sin confirmar»), por la 297 |
| Con esta compra (estimado) | Se recalcula al agregar, editar o quitar líneas: «Esta compra aporta 800 u: en los próximos 6 meses quedaría un saldo de 400 u, desde abr-27» · «Cubre el saldo de los próximos 6 meses» · «Cubre el saldo y sobran 200 u: al confirmar, el sistema calcula si excede el tope y puede pedir justificación». Aparte, «Después del tramo quedaría 900 u, desde ago-27». Las líneas que no cuentan, con su motivo: «Línea 2 (ALFA · RECONOCIDO): es de otra fila» · «Línea 3 (lote al barrer de BETA): se reparte al confirmar, no se estima aquí» |
| Con las compras sin confirmar | «Si también se confirmaran las compras sin confirmar (600 u), quedaría 0 u en los próximos 6 meses: revisa que no estés duplicando». Si los posibles del tramo ya cubren el saldo por sí solos, `Alert` de aviso. Si no se puede atribuir (abajo), solo el total |
| Aviso fijo | `TEXTO_CUANDO_CUENTA` |
| Frescura | «Flujo con datos hasta nov-26» y «Actualizar» (vuelve a pedir la fila) |
| Cambió | Si `saldoCambio(hueco_saldo, saldoTramo, N)` no es nulo: «El saldo cambió desde que lo viste: era 1 500 u, ahora 1 200 u» (tono info) |

**La estimación** (`aporteAlHueco`, decisión 352) reproduce la fórmula secuencial de `C_m` **por componente y sobre todo el horizonte** (`k'+1 … H`):

- **Fórmula.** Si `A_m` son las unidades que la compra suma al componente en el mes `m` y `E` el sobrante que se arrastra (`E_0 = 0`): `C'_m = max(0, C_m − E_{m−1} − A_m)` y `E_m = max(0, E_{m−1} + A_m − C_m)`. Sale de `S*_m = max(obj_m, S*_{m−1} + I_m − D_m)`: sumar `A` al ingreso solo sube `S*` y baja `C` de los meses siguientes hasta agotarse. `obj_m` no depende de los ingresos.
- **Componentes.** Sin subflujos, un solo componente (`meses[].saldo`). Con subflujos (M13), uno por subflujo (`subflujos[].meses[].saldo`) más el `resto` (`resto.meses[].saldo`): una línea específica **cuya unidad de marca** (`unidadDeMarca`, la cabeza del conjunto) es el `marca_id` de un subflujo va a ese componente; las demás líneas de la fila (otras marcas de la agrupación o por agrupación) van al `resto`. Es la misma partición que hace el flujo (`por_marca` por unidad de marca en `ingresos.ts`), y el saldo de la fila es la suma de los componentes. Así la estimación es exacta también con subflujo, sin «aproximada».
- **Qué cuenta.** Solo las líneas **específicas** de la misma fila: mismo nodo, misma equivalencia si es GMLE, y agrupación igual a la del hueco (directa, o la de la unidad de la marca), con cualquier destino (el flujo suma todos los destinos). No cuentan los lotes al barrer (su reparto se decide al confirmar) ni las líneas de otra fila. **Entregas con mes `≤ k'`** se tratan como en el flujo: ingresan en `k'+1` y se marcan «vencida» en el resumen de la línea. Entregas después de `H`: no cuentan.
- **Qué muestra.** `quedaTramo = Σ C'_m` de los `N` meses, `desdeTramo` (primer mes con `C'_m > 0` en el tramo), `quedaDespues = Σ C'_m` de `N+1 … H` y su `desde`, y el sobrante `E_H` sumado sobre componentes. Simular todo el horizonte importa: una compra que llega tarde no cubre el tramo pero sí lo de después, y un sobrante en el tramo baja el saldo de después.
- **Posibles.** `aporteConPosibles` corre la misma simulación sumando a `A_m` los posibles del tramo: por componente con `posiblesLista` cuando se puede atribuir; en una fila **sin** subflujo basta `posibles_por_mes` recortado al tramo. **Límite:** `LlegadaApi` no trae `marca_id`, así que en una fila **con** subflujo los posibles no se pueden atribuir con seguridad a un componente; ahí se muestra solo su total, sin estimar. Sumar `marca_id` a `LlegadaApi` es un cambio menor de contrato que queda fuera (§7).
- **Qué no hace.** No calcula el exceso contra el tope: lo hace el servidor al confirmar (decisión 26, 08g R13). La prueba de invariante R-12 la ata a `proyectarFila`.

### 4.4 Casos borde (qué ve la persona)

| Caso | Qué pasa |
|---|---|
| **A1 · La compra ya cubre el hueco** | El recuadro lo dice («Cubre el saldo…», con el sobrante). No bloquea |
| **A2 · El hueco ya no tiene saldo al abrir** (alguien confirmó otra compra, se publicó un mes nuevo, con 07k cambió la viva) | «Sin saldo por comprar en los próximos N meses» (con el mes de después si lo hay) y, si venía `hueco_saldo`, «cambió desde que lo viste». La línea se propone igual. No bloquea |
| **A3 · Las compras sin confirmar ya cubren el saldo** | Aviso de posible duplicado, con cada compra enlazada a su detalle (§4.3). No bloquea |
| **A4 · Saldo 0 en el tramo pero falta después** | Texto «hace falta desde ago-27, fuera de ese tramo»; el mes propuesto es ese mes; la estimación muestra «después del tramo» |
| **B1 · GML sin agrupación** (enlace sin `hueco_agr` o con una agrupación inexistente o inactiva; ningún botón lo genera hoy) | Línea con el GML y «Marca» vacío; **sin recuadro de saldo**: «El saldo se mide por agrupación de marca: elige una para verlo». No se llama a `GET /api/flujo/fila`. «Volver» lleva a `/compras` |
| **B1b · Fila sin curva o sin demanda** | El recuadro lo dice con el texto de la tarjeta y no estima aporte |
| **B2 · La fila ya no existe** (`404 fila_no_encontrada`: GML o agrupación desactivados, cambio de nivel GML ⇄ GMLE, proyección sin esa fila) | «Este hueco ya no está en el flujo de hoy: la compra sigue, sin referencia». La línea se propone con lo que el catálogo vigente admite y el mes de `hueco_mes`. «Volver al hueco» sigue llevando a `volver`, donde el Flujo dice «No encontramos esa fila en el flujo» |
| **B3 · Flujo no disponible** (cualquier otro 404: `sin_cerrada`, `sin_mes`, con 07k `sin_proyeccion`; `5xx`; red) | Recuadro con **el mensaje de la API tal cual** y «Reintentar». La línea se propone desde el catálogo con el mes de `hueco_mes`. No bloquea. Ver pregunta 10 sobre «flujo cerrado» |
| **B4 · El mes de necesidad ya está publicado** (`k'` avanzó) | El mes propuesto nunca baja de `mesPorDefecto(fecha)`. Si la persona escribe un mes `≤ k'`, sigue el aviso `entrega_pasada` de 08g (R14) y la estimación lo ubica en `k'+1` como «vencida». Con 08h, «Enviar a aprobación» exigirá una llegada posterior (`llegada_vencida`) |
| **C1 · El saldo cambia entre ver y abrir** | Aviso «cambió desde que lo viste» (tolerancia de un redondeo por mes). Con 07k (la viva se actualiza en el lugar), este aviso saldrá más a menudo: es esperado y solo informa |
| **C2 · El saldo cambia entre abrir y guardar** | No se comprueba al guardar ni se bloquea: el borrador no cuenta y el servidor nunca usó ese saldo. «Actualizar» lo refresca. El exceso real se calcula fresco al confirmar (08g R13) |
| **C3 · Dos compradores sobre el mismo hueco** | El segundo ve la compra del primero en «Compras sin confirmar» si ya se guardó (A3). Si guardan a la vez, quedan dos borradores; lo resuelve quien confirma (con 08h, quien aprueba) |
| **D1 · Comprador en un hueco que no es de sus GM** | Ve «Comprar» en secundario y la captura completa, con «Responsable: C2». Puede comprarlo (109). De las compras sin confirmar ve solo el total (297) |
| **D2 · Parámetros manipulados** | Ids que no son uuid, meses mal escritos o `volver` hacia otro sitio (`//otro.sitio`, `https://…`, `javascript:…`, `/usuarios`) se descartan sin error (§3.1); `hueco_gml` inválido abre en blanco con aviso; `hueco_eq` en un nodo GML se ignora. Ids de otra cosa caen en B1 o B2. Nada cambia lo que guarda el servidor |
| **D3 · Salir sin guardar** | «← Volver al hueco», Atrás o un enlace del menú piden «¿Salir sin guardar?» como hoy |

### 4.5 Al guardar: «Volver al hueco»

- El panel pasa al detalle de la compra creada como hoy (`?compra=<id>`, con `irA` porque es la misma ruta), **conservando el contexto del hueco** en la URL (decisión 353): sobrevive a una recarga.
- El mensaje de éxito: `textoCompraCreada` (con `TEXTO_CUANDO_CUENTA`) más «Mientras tanto el hueco no cambia: la verás entre las compras sin confirmar de su fila.» y el botón **«Volver al hueco»** (`Link`).
- Arriba, junto a «← Volver a la lista», **«← Volver al hueco»** mientras el contexto esté en la URL. Ir a la lista, abrir otra compra o el importador lo quitan (limpieza explícita, §3.1).
- Destino: `volver` tal cual; sin `volver`, la fila (`enlaceFila`); sin `hueco_agr`, `/compras`.
- **Límite conocido:** `volver` conserva los filtros de Huecos, pero no cuántas tarjetas había a la vista con «Mostrar más» (se guarda en memoria) ni la posición del scroll; al volver se ven las primeras. Igual pasa en la lista del Flujo (M6 del informe). Se acepta.

### 4.6 Qué ve cada rol, resumido

| Rol | «Comprar» | Captura con contexto | Recuadro |
|---|---|---|---|
| admin, planner, gerente de compras | en toda tarjeta y fila; primario en falta o quiebre | sí | completo, con la lista de compras sin confirmar de la fila |
| comprador con GM | en toda tarjeta y fila que ve; primario solo en sus GM con falta o quiebre | sí | completo en sus GM; en otras, solo el total de compras sin confirmar (297) |
| comprador sin GM asignados | en todas, siempre secundario | sí | solo el total de compras sin confirmar |

## 5. Reglas de negocio (cada una con su prueba en vitest)

Archivo nuevo `tests/compras.hueco-compra.test.ts` (lógica pura de `vista-hueco-compra.ts`) y casos nuevos en `tests/compras.pantalla.estatico.test.ts`, `tests/compras.pantalla.render.test.ts` y `tests/auth.roles.estatico.test.ts`.

1. **R-1 El contexto no da permisos.** El cuerpo que arma «Guardar borrador» con contexto es un `CrearCompraCuerpo` normal: pasa `crearCompraSchema` y no lleva `hueco_*` ni `volver`. Armar el cuerpo con y sin contexto para la misma línea da el mismo objeto. Prueba estática: ningún archivo manda `hueco_` a una ruta de la API.
2. **R-2 Validación de la URL.** `leerContextoHueco`: uuid válido → contexto; `hueco_gml` ausente o inválido → `null` (con `invalido: true` si venía); `hueco_meses` fuera de 1–24, `hueco_saldo` negativo o no entero, `hueco_mes` con mes 13 → ese campo se descarta. `volver`: acepta `/compras`, `/compras?estado=falta&genero=HOMBRE`, `/compras/flujo?gml=…&agr=…`; rechaza `//x.y`, `/compras//x`, `https://x.y`, `javascript:alert(1)`, `/usuarios`, `/compras/registro`, `/compras#x`, más de 600 caracteres. `normalizarContexto` quita `eq` en un nodo GML o si la equivalencia es de otro nodo.
3. **R-3 «Comprar».** `limitaComprarASusGm`: comprador `true`; admin, planner y gerente `false` (en `roles.ts`, cubierto por `tests/auth.roles.estatico.test.ts`; `vista-hueco-compra.ts` no compara roles con literales ni usa `veSoloSusGmEnLlegadas`). `botonComprar`: visible siempre por defecto; primario solo con falta o quiebre y (rol no limitado o `mia`); comprador sin `mia`, siempre secundario. La prueba estática «el rol llega al panel de Huecos solo para decidir «Mis líneas»» se amplía a «… y el tono de «Comprar»», sin dejar de ser un filtro.
4. **R-4 Línea propuesta.** Nodo vigente GML y agrupación activa: específica, género, mundo y nodo puestos, `quien = "marca"` y marca vacía, marcas de la agrupación primero en el orden de opciones; al cambiar a agrupación, viene la del hueco. Nodo GMLE con equivalencia suya y activa: puesta; de otro nodo o inactiva: vacía. Nodo no vigente: vacíos con aviso. Agrupación inactiva o ausente: sin grupo destacado. Nunca un lote; unidades siempre vacías.
5. **R-5 Mes propuesto.** `mesPropuesto("2027-01", "2026-12-08") = "2027-01"`; `("2026-12", …) = "2027-01"` con aviso; `(null, …) = "2027-01"`; `("2027-08", …) = "2027-08"`. Antes de llegar la fila usa `hueco_mes`; al llegar, `primer_mes_falta` de la fila.
6. **R-6 La referencia sale del servidor.** `referenciaHueco`: `saldoTramo = Σ meses[1..n].saldo` (ignora `meses[0]`), `saldoDespues` el resto del horizonte, `senal = peorSenal(meses[1..n].senal)`, `posiblesTramo` recortado a `n`. Con `hueco_saldo = 999 999` en la URL, el recuadro muestra el saldo de la API y solo el aviso «cambió». El `hueco_saldo` que arma el Flujo es `detalle.resumen.saldo_n_meses`.
7. **R-7 Estimación del aporte** (`N = 6`, saldo ene 300 · feb 200 · mar 0 · abr 700 · may 0 · jun 0 · jul 0 · ago 900 en un horizonte de 8 meses). (a) 800 u en ene → tramo 0 · 0 · 0 · 400 ⇒ queda 400 desde abr; después, 900 desde ago. (b) 1 500 u en ene → tramo 0, sobrante en el tramo 300, que baja ago a 600. (c) 500 u en mar → ene 300 y feb 200 quedan (llega tarde), abr 200 ⇒ queda 700 desde ene. (d) dos entregas (300 ene, 900 abr) → queda 200 en feb, y el sobrante 200 baja ago a 700. (e) 900 u en ago → tramo intacto (1 200), después 0: «cubre lo de después del tramo». (f) **Saldo 0 en el tramo y falta en ago**: texto A4 y mes propuesto ago. (g) línea por marca ALFA (RECONOCIDO) en hueco VALOR → no cuenta, «otra fila». (h) marca miembro de un conjunto cuya cabeza es VALOR → cuenta. (i) lote al barrer → no cuenta, «lote». (j) GMLE con otra equivalencia → no cuenta. (k) **Fila con subflujo GAMA**: una línea de GAMA baja solo el componente GAMA y una por agrupación solo el `resto`; la suma de componentes da el total. (l) entrega con mes `≤ k'` → entra en `k'+1`, marcada vencida. (m) posibles de 600 u en ene en una fila sin subflujo → `aporteConPosibles` los suma por la misma fórmula; en una fila con subflujo → `null` (solo total).
8. **R-8 Saldo que cambió.** `saldoCambio(1500, 1200, 6)` → `{ antes: 1500, ahora: 1200 }`; `(1203, 1200, 6)` → `null`; `(null, 1200, 6)` → `null`.
9. **R-9 Casos sin referencia.** Sin `hueco_agr`: no se pide la fila, texto B1, «Volver» a `/compras`. `404 fila_no_encontrada`: texto B2. `404 sin_cerrada`, `404 sin_mes`, un 404 con código desconocido, `500` y fallo de red: texto B3 con el mensaje de la API y «Reintentar». Mientras carga: «Calculando la referencia del hueco…». En todos, «Guardar borrador» funciona igual.
10. **R-10 Nunca bloquea.** Ningún estado del recuadro (cubre, sobra, sin saldo, posibles que cubren, cambió, sin fila, sin flujo, cargando) deshabilita «Guardar borrador» ni agrega una validación al cuerpo.
11. **R-11 «Volver al hueco» y limpieza.** Tras `onCreada`, la URL tiene `compra=<id>` y el mismo contexto; «← Volver a la lista», abrir otra compra, el importador o una «Nueva compra» desde el botón de Compras lo quitan (`hueco: null`). Con `volver` inválido, el destino es `enlaceFila`; sin `hueco_agr`, `/compras`. Prueba estática: «Volver al hueco» y «Comprar» usan `Link` o `router.push`, no `irA`.
12. **R-12 La estimación coincide con el flujo (invariante).** Con series sintéticas (demanda, stock inicial, ingresos firmes, rango) se calcula `C_m` con `proyectarFila` (`src/lib/flujo/imi.ts`); se suman a los ingresos unas llegadas `A_m` y se vuelve a llamar a `proyectarFila`: el `saldo` de la segunda llamada es igual, mes a mes, al `queda` de `simularSaldo(C, A)`. Casos obligatorios: stock inicial negativo y meses en **quiebre**; llegadas en **`k'+1`** (incluidas las de meses `≤ k'` trasladadas allí); varias llegadas con sobrante que cruza meses sin saldo; demanda cero en algún mes; y **componentes**: dos subflujos y un resto, cada uno con su serie, donde la suma de los `queda` por componente es igual al saldo de la fila recalculado. Más una pasada con 200 series aleatorias de semilla fija. Si algún caso no cuadra, la estimación debe llamar a `proyectarFila` en lugar de la fórmula (y la ficha se corrige).
13. **R-13 Una sola constante.** `TEXTO_CUANDO_CUENTA` es el único sitio con «hasta que la confirme» o «hasta que se emita la OC» en `src/components/compras/**`; la usan `textoCompraCreada`, la ayuda de `nueva-compra.tsx` y el recuadro.
14. **R-14 Sin base de datos ni rutas nuevas.** La entrega no agrega archivos en `supabase/migrations/` ni en `src/app/api/` (lo revisa `qa` en el diff; las listas de rutas de `tests/api.guards.*` no cambian).

## 6. Criterios de aceptación / hito de prueba

**Automáticos** (antes de cada commit): `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`. R-1 a R-14 en verde. Sin migración que aplicar. `seguridad` (sonnet) revisa `volver` y los `hueco_*` (redirección abierta, inyección en enlaces) y que ninguna ruta cambió. `pruebas` (haiku) suma el recorrido a `docs/pruebas/plan-integral.md` y entrega VERDE antes de publicar.

**Cumplido (2026-12-08, `0.28.1 · M8 i`):** los cuatro checks en verde, R-1 a R-14 cubiertas, QA con sus hallazgos corregidos (391 y 388), seguridad sin cambios en rutas ni guardas, y pruebas integrales pasadas. El plan integral no tiene todavía un nivel con sesión (N5), así que el recorrido con sesión queda en el hito con Javier. Las integrales vuelven a marcar la CSP completa en solo reporte (pendiente S-04 de `docs/seguridad/auditoria-2026-10-total.md`, sin cambio aquí).

**Hito con Javier** (sección nueva del checklist, previsiblemente **AF**), con compras rotuladas «PRUEBA 08i» que se cancelan (con 08h, se desestiman) al terminar:

- [ ] En Huecos, como admin (o planner, o gerente), cada tarjeta tiene «Comprar»: destacado en las que tienen falta o quiebre, discreto en las demás. Tocar el resto de la tarjeta sigue abriendo el flujo.
- [ ] Toco «Comprar» en una tarjeta en falta: veo «Calculando la referencia…» un momento y luego el recuadro (saldo de los mismos meses que la tarjeta, con lo firme ya descontado, mes de necesidad, por mes, lo de después del tramo y las compras sin confirmar de esa fila, cada una con su enlace), «← Volver al hueco» y la tarjeta «Línea propuesta» con el género, mundo, línea y la llegada en el mes de necesidad.
- [ ] «Completar la línea»: «Marca» viene elegido y vacío con las marcas de la agrupación del hueco primero; puedo cambiar a «Agrupación» y viene la del hueco. «Usar el saldo» pone el saldo; «Repartir como el saldo» arma una entrega por mes con saldo.
- [ ] Mientras agrego líneas, el recuadro dice cuánto quedaría en los próximos meses y después; una línea que llega tarde no cubre los primeros meses; una de otra agrupación o un lote salen como «no cuenta». En una fila con subflujo, una línea de esa marca baja su parte y una por agrupación baja el resto.
- [ ] Guardo: veo el detalle con el mensaje, el aviso de que el hueco no cambia hasta confirmar y «Volver al hueco»; recargo y sigue. «Volver al hueco» me deja en Huecos con los mismos filtros; la tarjeta tiene el mismo saldo. Abro otra compra desde la lista y el botón ya no está.
- [ ] En Compras › Flujo, en el detalle de esa fila, la compra aparece como posible; «Comprar» de la cabecera abre la captura con la misma fila y «Volver al hueco» me devuelve a ese detalle.
- [ ] Como comprador C1: «Comprar» destacado solo en sus tarjetas en falta de HOMBRE · URBANO; en una de MUJER · CASUAL está discreto, puedo comprar, veo «Responsable: C2» y solo el total de compras sin confirmar. Como C3 (sin GM): «Comprar» discreto en todas.
- [ ] Abro «Comprar», en otra pestaña confirmo (como planner) una compra que cubre ese hueco, y en la primera toco «Actualizar»: el saldo baja; si vuelvo a abrir «Comprar» desde la tarjeta vieja veo «El saldo cambió desde que lo viste».
- [ ] Con dos borradores para la misma fila que ya suman más que el saldo, el recuadro avisa de posible duplicado.
- [ ] Cambio a mano la dirección: sin `hueco_agr` (la línea viene sin agrupación, sin recuadro y «Volver» va a Huecos); `hueco_gml` inventado (en blanco con aviso); `volver=https://…` (el botón me lleva a la fila).
- [ ] «← Volver al hueco» con algo escrito pide «¿Salir sin guardar?».
- [ ] Todo lo anterior en el celular (390 px): recuadro plegado en una línea, «Comprar» fácil de tocar, nada fuera de pantalla.

## 7. Fuera de alcance

| Queda fuera | Motivo | Cuándo |
|---|---|---|
| **«Agregar a un borrador mío»** (desde el hueco, sumar la línea propuesta a un borrador propio ya abierto, p. ej. el de la negociación con ese proveedor) | Pide elegir el borrador, abrir el formulario de línea sobre una compra existente con su `revision` y, con 08h, respetar que solo se edita en negociación; es otro recorrido | Pregunta 6; si Javier lo quiere, mejora siguiente sobre la misma URL de contexto |
| Guardar de qué hueco salió la compra | Pediría migración y una regla para filas que cambian o desaparecen | Pregunta 7 |
| `marca_id` en `LlegadaApi` (para atribuir posibles por componente en filas con subflujo) | Cambio de contrato de 08h T3b; hoy esas filas muestran solo el total de posibles | Mejora menor de `backend` |
| «Comprar» desde los totales por GML o desde «Llegadas de …» | El hueco es por GML × agrupación; desde un GML entero no hay un saldo único (B1) | Pregunta 11 |
| Posibles en la tarjeta de Huecos | 08h los deja solo en Compras › Flujo (su pregunta 8) | Con la respuesta de Javier a 08h |
| Impacto completo (IMI antes y después, exceso contra el tope mientras se captura) | Entrega de impacto pendiente desde 08g §7 | Entrega de impacto |
| Comprar varios huecos a la vez | No se pidió | Mejora |
| Prellenar el proveedor o el costo (precio objetivo de M15) | El hueco no dice a quién se compra; M15 es referencia de precio | Mejora, con Javier |
| Barra de filtros única y conservar «Mostrar más» al volver (A8, M6) | Tanda 3 del informe; aquí, límite conocido (§4.5) | Tanda 3 |
| Reemplazar los `confirm()` que ya existen en la captura | A7, tanda 4 | Tanda 4 |
| Tarjetas en lugar de tabla para Compras en el celular | M11, tanda 5 | Tanda 5 |

## 8. Compatibilidad con 08h (etapas, `0054`) y con 07k (proyección viva)

**08i no depende de 08h ni de 07k** ni de sus migraciones: solo lee la fila y crea con `POST /api/compras`, y ninguna de las dos cambia para lo que usa 08i.

| Tema | Hoy | Con 08h o 07k | Qué hace 08i |
|---|---|---|---|
| Cuándo cubre el hueco | al confirmar | con 08h, al emitir la OC | `TEXTO_CUANDO_CUENTA` (§3.4): 08h cambia esa constante y nada más |
| Posibles | borradores | con 08h, etapas de negociación a aprobación SA | sin cambios: `posibles_por_mes` y `llegadas` (`firme = false`) ya vienen así del servidor |
| Rótulo de cada compra sin confirmar | «Borrador» | la etapa (`ETIQUETA_ESTADO_LLEGADA`) | sin cambios |
| «Llegada esperada (todas las líneas)» en la cabecera (08h §2.9) | no existe | existe | **precedencia:** la línea propuesta lleva el mes del hueco; el campo de cabecera se prellena con ese mismo mes **solo si está vacío** y vale para las líneas que se agreguen después; si la persona lo cambia, no toca la línea propuesta ya guardada |
| `llegada_vencida` al proponer (08h) | — | proponer exige llegada `> k'` | el mes propuesto nunca baja de `mesPorDefecto(fecha)` (B4) |
| Error sin flujo | `404 sin_cerrada` | con 07k, `404 sin_proyeccion` | todo 404 distinto de `fila_no_encontrada` es B3 con el mensaje de la API: no hay que tocar nada |
| Aviso «cambió desde que lo viste» | sale cuando alguien confirma o se publica un mes | con 07k, también cuando se actualiza la viva | esperado (C1); solo informa |
| «Flujo cerrado» | hay una proyección cerrada que alimenta el flujo | con 07k el flujo ya no se cierra: lee la viva | no se bloquea nada por esto (pregunta 10) |

**Riesgo de choque en archivos.** 08h T3 toca también `nueva-compra.tsx`, `formulario-linea.tsx`, `vista-captura.ts`, `vista-compras.ts` y `registro-panel.tsx`. **Recomendación:** construir 08i después de que T3 de 08h esté en la rama principal, o que 08h rebase sobre 08i. `tarjeta-hueco.tsx`, `huecos-panel.tsx`, `detalle-fila.tsx` y `flujo-panel.tsx` no los toca 08h T1–T3.

**Reutilización.** `hrefComprar` es el contrato que debe usar «Comprar» de Pendientes (08d P4) para abrir la misma captura con contexto, sin inventar otra URL.

## 9. Plan por tandas

| Tanda | Agente (modelo) | Depende de | Archivos | Se da por buena cuando |
|---|---|---|---|---|
| T1 · Pantalla | `frontend` (opus) | esta ficha; idealmente 08h T3 en la rama principal (§8) | `src/lib/auth/roles.ts` (solo `limitaComprarASusGm`); nuevos `src/components/compras/vista-hueco-compra.ts` y `recuadro-hueco.tsx`; `tarjeta-hueco.tsx`, `src/app/(app)/compras/huecos-panel.tsx`, `detalle-fila.tsx`, `src/app/(app)/compras/flujo/flujo-panel.tsx`, `vista-compras.ts`, `src/app/(app)/compras/registro/registro-panel.tsx`, `nueva-compra.tsx`, `formulario-linea.tsx`, `vista-captura.ts` (`TEXTO_CUANDO_CUENTA`); pruebas `tests/compras.hueco-compra.test.ts`, `tests/compras.pantalla.estatico.test.ts`, `tests/compras.pantalla.render.test.ts`, `tests/auth.roles.estatico.test.ts`. Antes, la guía de Next 16 (`AGENTS.md`) | R-1 a R-14; lint, tsc, vitest y build limpios; 390 px sin nada fuera |
| T2 · QA | `qa` | T1 | solo lectura | hito de §6 en Chromium con datos sintéticos; diff sin migraciones ni rutas nuevas |
| T3 · Seguridad | `seguridad` (sonnet) | T2 | solo lectura | sin críticos ni altos: `volver`, `hueco_*`, guards sin cambios |
| T4 · Pruebas | `pruebas` (haiku) | T3 | solo lectura | VERDE según `docs/pruebas/plan-integral.md` |
| T5 · Cierre | `documentador` | T4 | `docs/**`, `src/lib/version.ts` | PLAN, CHANGELOG, DECISIONES (349 a 356), checklist (AF); versión anunciada a Javier |

No hay tanda de `datos` ni de `backend` (decisión 349).

## 10. Decisiones propuestas (provisionales; se registran al construir)

- **349 · El recorrido «hueco → compra» no toca la base de datos ni la API.** El contexto viaja en la URL de `/compras/registro?nueva=1` como ids validados con zod (`hueco_gml`, `hueco_agr`, `hueco_eq`, `hueco_meses`; `hueco_saldo` solo para avisar que cambió; `hueco_mes` solo para prellenar el mes; y `volver`); la referencia se lee siempre de `GET /api/flujo/fila`; la compra se guarda con el `POST /api/compras` de siempre. El contexto nunca es un permiso ni un dato guardado. *Descartado:* vínculo compra ↔ hueco en la base (migración sin pedido); ruta «crear desde hueco» (duplicaría la validación de 08g); usar el saldo de la URL como dato.
- **350 · «Comprar» aparece en todas las tarjetas y filas para todos los roles; para el comprador va destacado solo en las de sus GM y discreto en las demás**, con el predicado propio `limitaComprarASusGm` en `roles.ts`. Regla de presentación: «Nueva compra» y la captura con contexto siguen abiertas a cualquier GML (decisión 109, compras cruzadas). *Por qué:* restringir el botón a sus GM dejaría a un comprador sin GM asignados sin ningún «Comprar» y contradiría en la pantalla las compras cruzadas; el tono marca lo suyo. *Descartado:* reutilizar `veSoloSusGmEnLlegadas` (ataría esta regla a la 297); ocultar el botón fuera de sus GM, que queda como variante si Javier la elige (pregunta 1, enlazada a la pregunta 11 de 08h). **Entrada propuesta para `DECISIONES.md`:** «La 297 (tablas de llegadas: el comprador ve solo sus GM) no se extiende al botón “Comprar”: el comprador lo ve en todas las filas, destacado en las suyas. “El responsable es un filtro, no un permiso” (28) y la 109 siguen valiendo».
- **351 · La línea propuesta:** específica, con el GML (y la equivalencia si es GMLE), **por marca** (vacía, con las marcas de la agrupación del hueco primero) y con la agrupación como opción ya puesta, llegada en el mes de necesidad o en el primero permitido, **sin unidades** (botones «Usar el saldo» y «Repartir como el saldo»); no se agrega sola. *Por qué marca:* el 81 % de las líneas registradas son por marca. *Descartado:* proponer por agrupación (línea menos precisa); abrir el diálogo solo al entrar (tapa el recuadro en el celular); prellenar las unidades.
- **352 · El recuadro de referencia** muestra el saldo de los mismos `N` meses del origen (con lo firme ya descontado), lo de después del tramo, el mes de necesidad, la señal de esos `N` meses y las compras sin confirmar de la fila (cada una enlazada; para el comprador fuera de sus GM, solo el total), y estima lo que dejaría la compra con la fórmula secuencial de `C_m` **por componente** (subflujos y resto) **y sobre todo el horizonte**, exacta y atada a `proyectarFila` por una prueba de invariante; los posibles del tramo pasan por la misma fórmula cuando se pueden atribuir. **Nunca bloquea**; el exceso contra el tope lo calcula el servidor al confirmar (26, 08g R13). *Descartado:* restar unidades al saldo sin la fórmula; estimar solo el tramo; impacto completo.
- **353 · «Volver al hueco»:** `volver` es una ruta relativa validada contra `/compras` y `/compras/flujo`, se conserva tras guardar y sobrevive a la recarga; la captura también vuelve al hueco con la guardia de salida; sin `volver`, la fila; sin agrupación, `/compras`. Cambiar de página va siempre con `Link` o `router.push`, nunca con `irA`, y el contexto se limpia explícitamente al salir del recorrido. Al guardar, la persona queda en el detalle de la compra con el botón. *Descartado:* volver directo al hueco al guardar (pregunta 12); aceptar cualquier ruta interna en `volver`.
- **354 · Casos borde sin bloqueo:** fila inexistente (`404 fila_no_encontrada`), flujo no disponible (cualquier otro 404, `5xx` o red, con el mensaje de la API), GML sin agrupación, fila sin curva, saldo que cambió, hueco cubierto o compras sin confirmar que lo cubren: la captura sigue con un aviso y nada de lo que acepta el servidor cambia. El saldo no se recomprueba al guardar.
- **355 · Compatible con 08h y 07k sin depender de ellas:** no usa la `0054`; el texto de cuándo cuenta es una sola constante; con 08h, «Llegada esperada (todas las líneas)» se prellena solo si está vacía; con 07k, `sin_proyeccion` cae en B3 sin cambios. Versión de parche (`· M8 i`). `hrefComprar` es el contrato que reutilizará 08d P4.
- **356 · El tono de «Comprar» sigue a la señal:** primario en falta y quiebre (para el comprador, solo en sus GM), secundario en las demás señales. *Por qué:* también se compra para reponer una fila al día o para una temporada que la curva no ve. *Descartado:* mostrarlo solo en falta y quiebre (pregunta 2).

## 11. Preguntas para Javier (con la respuesta por defecto con que se construiría)

1. **Para el comprador, ¿«Comprar» va en todas las tarjetas o solo en las de sus GM?** Es la misma pregunta que la 11 de 08h aplicada a este botón. Si se restringe, un comprador sin GM asignados no verá ningún «Comprar». *Por defecto: en todas, destacado en sus GM y discreto en las demás (decisión 350).*
2. **¿«Comprar» va en todas las señales o solo en falta y quiebre?** *Por defecto: en todas, destacado en falta y quiebre (decisión 356).*
3. **¿La línea propuesta va por marca o por agrupación de marca?** *Por defecto: por marca (vacía, con las marcas de la agrupación del hueco primero), porque el 81 % de las líneas se registran por marca; la agrupación queda como opción, ya puesta.*
4. **¿Las unidades se prellenan con el saldo?** *Por defecto: no; hay dos botones, «Usar el saldo» y «Repartir como el saldo».*
5. **¿La llegada propuesta es el mes en que hace falta (o el mes siguiente a la compra, si ese ya pasó)?** *Por defecto: sí.*
6. **¿Quieres, desde el hueco, «Agregar a un borrador mío»** (sumar la línea a una compra tuya que ya está abierta, por ejemplo la del mismo proveedor), además de crear una compra nueva? *Por defecto: no en esta entrega; queda como mejora siguiente sobre la misma dirección.*
7. **¿La compra debe recordar de qué hueco salió?** *Por defecto: no; pediría un cambio en la base de datos y otra ficha.*
8. **¿Mostramos en la tarjeta del hueco las unidades ya en compras sin confirmar?** *Por defecto: no en esta entrega (pregunta 8 de 08h); se ven en el recuadro de la compra nueva y en el Flujo.*
9. **Un comprador con un enlace de un hueco de otro, ¿puede comprar con la línea propuesta?** *Por defecto: sí, con el responsable a la vista (decisión 109).*
10. **¿Qué quieres decir con «si el flujo está cerrado»?** Con 07k el flujo ya no se cierra: lee la proyección viva. Lo interpretamos como «no hay flujo» (falta la proyección o el mes publicado) o «el mes de necesidad ya quedó publicado»; en los dos casos se compra igual, con aviso. *Por defecto: esa interpretación.* Si quieres otra cosa (por ejemplo, no dejar comprar en filas con exceso), se ajusta.
11. **¿También «Comprar» desde los totales por línea (GML entero, sin agrupación)?** *Por defecto: no en esta entrega; el saldo se mide por agrupación.*
12. **Al guardar, ¿te quedas en el detalle de la compra con «Volver al hueco», o vuelves directo al hueco?** *Por defecto: te quedas en el detalle (ves los avisos y puedes asignar embarque y fotos), con el botón a la vista.*
