# 08j · Las compras sin OC suman en el Flujo, Excel desde la tarjeta de totales y plantilla Excel de compras

> **Estado: construida como `0.33.2 · M8 j` (2026-12-11), sin migración ni rutas nuevas; falta el hito con Javier (sección AS de `docs/pruebas/cowork-checklist.md`) y sus respuestas a la §10, con cuyos valores por defecto se construyó.** Decisiones registradas en `docs/DECISIONES.md`: 468 a 474 (las de §3, con su número) y 475 (la plantilla Excel de compras, §11, que salió en la misma versión). Pruebas nuevas: `tests/flujo.sin-oc.test.ts` (P-1 a P-13) y `tests/compras.plantilla.test.ts`. Lo que se apartó de esta ficha está en «Al construir», justo debajo; el resto describe lo construido.
>
> **Al construir** (sin número propio; ninguna cambia lo que Javier ve respecto de la §5 salvo donde se dice):
>
> 1. **`FilaFlujoDetalleApi.incluye_sin_oc`.** El contrato de §4 no lo pedía en `GET /api/flujo/fila`, pero el detalle, la matriz del detalle (`filaPosibles` en `matriz.ts`) y el recuadro del hueco (`referenciaHueco`) necesitan saber con qué modo se calculó la fila. Se leen de ese campo, no del estado de la pantalla: una sola fuente, así una respuesta vieja no se pinta con el rótulo del modo nuevo.
> 2. **`textoReferenciaLinea` también cambia con el modo.** El renglón fijo del formulario de «Nueva compra» decía «(con lo firme en camino ya descontado)»; con las compras sin OC sumando dice «(con lo con OC en camino y las compras sin OC ya descontados)». La §5.2 solo nombraba el recuadro; sin este cambio, el renglón y el recuadro se contradecían. Los dos textos salen de `textoDescuentaSaldo` en `vista-hueco-compra.ts`.
> 3. **El interruptor viaja por el menú entre Huecos y Flujo, no al Registro.** `hrefConFiltros` lo lleva cuando se pasa de una a otra por el menú (además de «Huecos» / «Flujo mensual»), y nunca hacia ni desde Registro, que no lo tiene ni lo usa. `hueco_sin_oc` se suma a `PARAMETROS_QUE_NUNCA_VIAJAN`.
> 4. **Un componente compartido, `src/components/compras/interruptor-sin-oc.tsx`**, con el `Switch` del kit, el rótulo y la `Ayuda` (rótulo y ayuda en `filtros-compartidos.ts`: `ROTULO_SIN_OC`, `AYUDA_SIN_OC`). Lo usan la barra del Flujo y la de Huecos, para que los dos lugares digan exactamente lo mismo.
> 5. **Huecos pasa a seis columnas de filtros** (`md:grid-cols-3 lg:grid-cols-6`, antes `md:grid-cols-5`) para que el interruptor quepa junto a «Próximos meses» sin empujar el resto a otra fila.
> 6. **`ayudaPosibles(incluye)` reemplaza a `AYUDA_POSIBLES`**, sin dejar la constante como alias: cualquier uso que quedara con el texto viejo falla al compilar.
> 7. **La caché reutiliza las lecturas del otro modo.** `CacheLectura` gana `mirar(clave)`, que lee sin tocar el orden LRU. Si el otro modo de la misma huella ya está calculado, `obtenerFlujo` parte de su entrada y solo vuelve a correr `calcularFlujo` (`conResultado` en `servicio.ts`). La decisión 471 lo pedía; así se hizo sin releer nada y sin que mirar el otro modo lo «rejuvenezca» en la caché.
> 8. **«No cuenta en el flujo» se mantiene en el aviso del lote sin reparto vigente** (`vista-compras.ts` y `detalle-compra.tsx`): es otro concepto (una línea UNA_MARCA sin reparto aprobado no se reparte a ninguna fila en ningún modo). La prueba estática de P-13 lo deja fuera de la búsqueda.
> 9. **`serie.posibles` de cada fila sale en los dos modos** (cuando algún mes es mayor que 0), no solo con el interruptor encendido: el Excel y la columna «Posibles» muestran lo mismo en los dos, y la hoja `FILTROS` (`compras_sin_oc`) dice si sumaron.
>
> Pedido de Javier del 2026-12-11. Ficha del arquitecto, corta y construible. Sin migración. Versión `0.33.2 · M8 j` (§8). Hito: sección **AS** del checklist.
> Revierte la **295**, la parte de la **290** que toca al Flujo y la frase «nunca suman» de la **296**. Reemplaza la prueba **R-20** de `08h-etapas-de-compra.md`.

## 1. Objetivo

Javier quiere comprobar si las compras que está armando (negociación, propuesta, aprobación JPA o SA: los «posibles») alcanzan para el flujo. Hoy el Flujo las muestra aparte y no las suma, así que HOMBRE · URBANO · ZAPATILLAS · VALOR sale en quiebre todo 2027 aunque tiene 509 u en dos borradores de New Athletic (C-000131 y C-000132) que llegan en dic-26. Esta ficha hace que **sumen por defecto** al stock, al IMI, al saldo, al exceso y a la señal, con un interruptor para ver el flujo solo con OC. También agrega un botón «Excel» dentro de la tarjeta «Total de las filas mostradas», que en el celular queda lejos del botón de la cabecera.

## 2. Qué se encontró en el código (y decide el alcance)

| Lugar | Hoy | Con 08j |
|---|---|---|
| Flujo: lista, totales, detalle (`/api/flujo`, `/api/flujo/fila`) | posibles aparte (`ingPosibles`, `modelo.ts` l. 245) | **suman** según el interruptor |
| Huecos (`/api/flujo/huecos`) | saldo sin posibles | **siguen el interruptor**: un hueco cubierto por un borrador deja de ser hueco |
| Recuadro de 08i en «Nueva compra» (`/api/flujo/fila` + `aporteConPosibles`) | saldo firme y simula aparte «con posibles» | sigue el modo con que se vio el hueco; con «suman» no simula aparte (contaría dos veces) |
| «En camino» (`resumen.en_camino` = Σ `m.ingresos`), «Por confirmar», «Por recibir», tarjetas de embarques, «Por cerrar», alertas de llegadas vencidas | solo OC | **sin cambio**: solo OC |
| Conciliación, sugerencias, `contextoParaCompras` | solo firmes | sin cambio (meses cerrados) |
| Exceso al confirmar una OC y en el importador (`excedeTopeDeLineas`, 08g R13) | flujo cacheado + líneas hipotéticas | **sigue solo con OC**: con «suman», el borrador que se confirma estaría a la vez como posible y como firme |
| Mesa (07j, `src/lib/mesa/stock.ts`) | **ya suma** los borradores («estimado») en «por llegar» y en la cobertura | sin cambio |
| Inicio (M16, `src/lib/cobertura/*`) | **ya suma** por defecto, con el interruptor «Incluir compras sin OC» (decisión 304) | sin cambio en el cálculo; sus enlaces al Flujo llevan `sin_oc=0` si el interruptor está apagado |

Conclusión: el Flujo era el único que no sumaba. Con 08j, Flujo, Huecos, Mesa e Inicio cuentan igual por defecto.

## 3. Decisiones (siguiente libre: 468)

- **468 · Las compras sin OC suman por defecto en Compras › Flujo.** Las compras en `borrador` (`ESTADOS_COMPRA_POSIBLES`, las cuatro etapas antes de la OC) suman, en su mes de llegada, al stock `S_m`, al IMI, al saldo `C_m`, al exceso `X_m` y a la señal, por fila y en los totales. Las vencidas suman en el primer mes, igual que las firmes y que Inicio (304). Las filas siguen separadas a la vista («Ingresos (con OC)» y «Posibles (sin OC)») y el stock suma las dos. Las desestimadas y canceladas (`estado = cancelada`) nunca suman. «En camino», «Por confirmar», «Por recibir», embarques y «Por cerrar» siguen contando solo lo que tiene OC. *Revierte* la 295 y la parte de la 290 que toca al Flujo. *Por qué:* es el pedido de Javier, y así el Flujo cuenta igual que la Mesa y que Inicio. *Descartado:* sumarlas a «En camino» (es un compromiso logístico y cuadra con las llegadas y los embarques).
- **469 · Un interruptor, el mismo de Inicio: «Incluir compras sin OC», encendido por defecto.** Usa `Switch` del kit con el mismo texto que Inicio (`src/components/inicio/cobertura.tsx` l. 231). Va en la barra de filtros de la pestaña Flujo y en la de Huecos. Se guarda en la URL solo cuando está apagado (`sin_oc=0`), viaja entre Flujo y Huecos como los filtros compartidos, «Quitar filtros» no lo toca (no filtra filas, cambia el cálculo) y lo ven todos los roles que ven el Flujo, porque no es un permiso. *Corrige el pedido* («Compras sin OC: Sumar / No sumar»): Inicio ya tiene un control para lo mismo, y dos controles con nombres distintos para un solo concepto confunden (pregunta 1).
- **470 · Cálculo: `I_m + P_m` entra en la aritmética y `ingresos` sigue siendo solo con OC.** `proyectarFilaConSubflujos` recibe `posibles` (fila) y cada `SubflujoEntrada` sus `posibles` por marca (`ingresosDeMarca` sobre la pasada de posibles). Los componentes proyectan con la suma. `MesProyectado.ingresos` sigue siendo solo lo que tiene OC y suma un campo nuevo, `posibles`. Con el interruptor apagado, `posibles` vale 0 en la aritmética y todo da exactamente lo de hoy. Las filas que se muestran no cambian: un posible de una fila que no está en el flujo sigue en «Sin fila» y no suma en ninguna (en esas filas no hay demanda, así que tampoco cambiaría el IMI).
- **471 · Caché y versión.** La clave del resultado pasa a ser `${huellaCalculoFlujo}|sin_oc=${0|1}`. Las lecturas (`cachesDeLectura`) se comparten entre los dos modos, así que cambiar de modo solo recalcula `calcularFlujo`. `cacheResultado` pasa de 2 a 3 entradas (los dos modos actuales más el anterior del modo por defecto). `FlujoCalculado.huella` sigue siendo la que no depende del modo, porque la usa la caché de agrupadores. `VERSION_METODO_FLUJO` sube de 7 a **8**: cambian la aritmética por defecto y la forma de `MesProyectado`.
- **472 · Botón «Excel» en la cabecera de la tarjeta «Total de las filas mostradas»** (`acciones` de `Card`). Llama a la misma `exportar()` con los filtros de la pantalla, el interruptor incluido, y se desactiva con las mismas condiciones. Es `Button variante="secundario" tamano="sm"`: el kit ya le da 44 px en pantallas táctiles (`tactil:min-h-11`). El botón de la cabecera de la página se queda. **Sin HTML:** una sola exportación, y el Excel se abre en el celular. **Tampoco en el detalle de una fila:** ahí la exportación sacaría la lista, no lo que se está mirando (pregunta 4).
- **473 · «Cuenta en el flujo»: los textos de las etapas se dicen de nuevo desde una sola fuente** (§5.3). Siguen la regla de la 388.
- **474 · Versión `0.33.2 · M8 j`, parche** (ajuste sin migración ni rutas nuevas: se agrega un parámetro a rutas que ya existen; regla de la 08i, `0.28.1 · M8 i`). Commits `M8:`. Hito AS.

## 4. Contratos de API (sin rutas nuevas; todas con `requireUser`)

`src/lib/flujo/esquemas.ts`:

```ts
/** `sin_oc`: «1» o ausente = las compras sin OC suman (468); «0» = solo con OC. */
const incluyeSinOc = z.enum(["0", "1"], "sin_oc debe ser 1 o 0.").optional().transform((v) => v !== "0");
// flujoQuerySchema gana `sin_oc: incluyeSinOc`; filaQuerySchema también. llegadasQuerySchema la hereda (se acepta y no cambia nada).
```

| Ruta | Cambio | Respuesta |
|---|---|---|
| `GET /api/flujo?…&sin_oc=0` | `leerFlujo` → `obtenerFlujo(d, { incluyeSinOc })` | `{ data: FlujoApi }`; `datos.incluye_sin_oc: boolean` (nuevo); `filas[].serie.posibles?: number[]`, nuevo por fila y **solo si algún mes > 0** (como en `totales`), para que el Excel cuadre |
| `GET /api/flujo/huecos?…&sin_oc=0` | igual | `datos.incluye_sin_oc` |
| `GET /api/flujo/fila?…&sin_oc=0` | `leerFilaDetalle` con el modo | `meses[].stock_fin`/`imi`/`saldo`/`exceso`/`senal` con el modo; `meses[].ingresos` solo con OC; `posibles_por_mes` sin cambio |
| `GET /api/flujo/llegadas`, `/conciliacion` | ninguno (siempre el modo por defecto; no dependen de él) | iguales en los dos modos (prueba P-7) |

Errores: un `sin_oc` distinto de `0` o `1` → **400** con el mensaje de zod, como los otros filtros. Los demás errores, sin cambio (`404 sin_proyeccion`, `sin_mes`, `fila_no_encontrada`).
`use-flujo.ts`: `urlFlujo`, `urlHuecos` y `urlFila` escriben `sin_oc=0` solo cuando está apagado; `useHuecos(1)` de Registro y de la cabecera del Flujo no lo pasan.

## 5. Pantallas (textos exactos)

### 5.1 Flujo y Huecos
- **Interruptor** (todos los roles; Flujo: solo en la pestaña Flujo, en la lista; Huecos: junto a «Próximos meses»): `Switch` con el rótulo «Incluir compras sin OC» y, al lado, `Ayuda`: «Compras en negociación, propuesta o aprobación (JPA o SA), todavía sin OC. Encendido, suman en su mes de llegada al stock, al IMI, al saldo por comprar, al exceso y a la señal; apagado, ves el flujo solo con OC. «En camino» y «Por confirmar» cuentan siempre solo lo que tiene OC. Las desestimadas no suman nunca.»
- **Tarjeta «Total de las filas mostradas»**, descripción: «Cambia con los filtros. El IMI no cuenta las filas sin curva de estacionalidad: su stock se mostraría sin su venta.» y, según el modo, « El stock suma los ingresos con OC y las compras sin OC.» o « El stock suma solo los ingresos con OC; las compras sin OC se ven aparte y no suman.». En `acciones`, el botón «Excel» («Preparando Excel…» mientras arma), `aria-label` «Descargar en Excel el flujo con los filtros que ves».
- **Matriz de totales** (`filasMatrizTotales`) y del detalle (`matriz.ts`): la fila «Ingresos» pasa a llamarse «Ingresos (con OC)», con la ayuda «En el último mes publicado, lo que entró según el inventario; después, las entregas programadas de las compras con OC.». En el detalle, «Entregas programadas (compras confirmadas)» pasa a «Entregas programadas (con OC)». La fila de posibles:
  - encendido: «Posibles (sin OC) · suman al stock y al IMI», con la ayuda «Compras antes de la OC que esperan llegar ese mes. Suman al stock, al IMI, al saldo y a la señal, pero no a «En camino». Apaga «Incluir compras sin OC» para ver el flujo solo con OC.», en tono normal;
  - apagado: el rótulo y la ayuda de hoy («Llegadas posibles (sin OC) · no suman al stock ni al IMI»), en gris.
  - La ayuda del stock del detalle: «Tiendas + CD. Proyectado: stock anterior + ingresos con OC + compras sin OC (si se incluyen) + reposición directa − demanda; puede ser negativo (quiebre).»
- **Columna «Posibles»** de la lista y de Totales por grupo: `AYUDA_POSIBLES` pasa a ser `ayudaPosibles(incluye)`: «compras antes de la OC: suman al stock y al IMI, no a «En camino»» o el texto de hoy.
- **Llegadas** (`vista-llegadas.ts`, `tabla-llegadas.tsx`): textos que valen en los dos modos. El chip «Posibles (no suman)» pasa a «Posibles (sin OC)»; el sufijo de grupo « (no suman)», a « (sin OC)»; la cabecera, a «Firme por recibir: X u · Posibles (sin OC): Y u»; el sello, a `title` «Compra antes de la OC».

### 5.2 Recuadro del hueco (08i, «Nueva compra»)
El contexto de hueco suma `hueco_sin_oc` (solo «0», validado como los demás campos con `contextoHuecoSchema`) y `hrefComprar` lo escribe con el modo de la pantalla de origen. El recuadro lee `/api/flujo/fila` con ese modo, así que el aviso «cambió desde que lo viste» compara cifras del mismo modo.
- Encendido: «Saldo por comprar …: N u (ya descuenta lo con OC en camino y las compras sin OC)»; la lista se titula «Compras sin OC para esta fila (ya restadas del saldo):» y `aporteConPosibles` devuelve `null`.
- Apagado: los textos y la simulación de hoy, con el título «Compras sin OC para esta fila (no restadas del saldo):».

### 5.3 Textos de las etapas (una fuente, decisión 473)
En `vista-captura.ts`, `cuandoCuenta(plural)` → «Hasta que se emita su OC, suma en el flujo como compra sin OC» / «Hasta que se emita su OC, suman en el flujo como compras sin OC». `textoCompraCreada` queda «C-000123 quedó en Negociación. Cuando esté lista, envíala a aprobación: hasta que se emita su OC, suma en el flujo como compra sin OC.». En `vista-etapas.ts`, «no cuenta en el flujo» / «No cuenta en el flujo.» → «suma en el flujo como compra sin OC» / «Suma en el flujo como compra sin OC.» (negociación, propuesta y aprobación JPA). Aprobación SA: «… Entra al flujo cuando se emita.» → «… Suma en el flujo como compra sin OC; con la OC pasa a contar como firme.». `AYUDA_GRUPO_ETAPA.antes_oc` → «Negociación, propuesta y aprobaciones: suman en el flujo como compras sin OC». El texto de los embarques «sin OC emitida (no cuentan)» no cambia, porque los embarques siguen solo con OC.

### 5.4 Excel (`src/lib/flujo/excel.ts`)
- `FLUJO`: la magnitud «Ingresos» pasa a «Ingresos (con OC)» y se agrega «Posibles (sin OC)» detrás, solo en las filas que traen `serie.posibles` y en TOTAL. Así, stock = stock anterior + ingresos + posibles (si se incluyen) + reposición − demanda.
- `FILTROS`: fila nueva `["compras_sin_oc", datos.incluye_sin_oc ? "suman (con OC y sin OC)" : "no suman (solo con OC)"]`. Se lee del `FlujoApi` que se exporta (una sola fuente), no del estado de la pantalla.

### 5.5 Inicio
`vista-cobertura.ts` (enlace de una línea al Flujo): con «Incluir compras sin OC» apagado, el enlace lleva `sin_oc=0`. No cambia nada más.

## 6. Reglas de negocio y pruebas vitest

Archivo nuevo `tests/flujo.sin-oc.test.ts`. Los casos son sintéticos y salen de los ayudantes de `tests/flujo.llegadas.test.ts`.

1. **P-1 (reemplaza a R-20).** Con el interruptor encendido, agregar a una fila con demanda un borrador en etapa `propuesta` de 300 u en `k'+2` sube `S_m` en 300 desde `k'+2`. También cambia `imi_m`, baja `Σ C_m`, cambia `X_m` si pasa el tope y la señal de `k'+2` pasa de `quiebre` a otra, en la fila y en los totales. **No** cambian `ingresos`, `en_camino`, `por_confirmar` ni `entregas`, y `posibles_por_mes[k'+2]` = 300.
2. **P-2.** Con el interruptor apagado, el mismo caso deja todas las cifras firmes igual que sin el borrador (el R-20 de hoy, literal).
3. **P-3.** Una compra desestimada (`estado = cancelada`, `etapa = desestimada`) no cambia nada en ninguno de los dos modos, ni siquiera `posibles_por_mes`.
4. **P-4.** Emitir la OC de ese borrador (pasa a `confirmada`): con el interruptor encendido, `S_m`, IMI, saldo y señal **no cambian** y la cifra pasa de `posibles` a `ingresos`. `en_camino` sube 300.
5. **P-5.** Con subflujo (regla de M13 para la marca del borrador), el posible entra en el componente de su marca, no en el resto, y la suma de los componentes da el stock de la fila.
6. **P-6.** Un posible vencido (entrega en un periodo ≤ `k'`) suma en `k'+1`.
7. **P-7.** `leerLlegadas` y `leerConciliacion` responden igual con `sin_oc=0` y con `sin_oc=1`.
8. **P-8.** Caché: pedir los dos modos con la misma huella da 2 cálculos y 1 lectura de compras (`contadores`); `VERSION_METODO_FLUJO` = 8. Actualizar a 8, con la razón, `tests/flujo.llegadas.test.ts` l. 474 y `tests/cobertura.estatico.test.ts` l. 47.
9. **P-9.** `excedeTopeDeLineas`: confirmar un borrador que ya está en la fila da el mismo exceso que hoy (no cuenta dos veces), porque calcula con `incluye_sin_oc: false`.
10. **P-10.** zod: sin `sin_oc` → `true`; `"1"` → `true`; `"0"` → `false`; `"x"` → 400.
11. **P-11.** Vista: `consultaFlujo` escribe `sin_oc=0` solo cuando está apagado; `deFlujo` → `aHuecos` → `aFlujo` lo conserva; `quitarFiltros("flujo")` no lo toca; `hrefComprar` escribe `hueco_sin_oc=0` y `aporteConPosibles` da `null` con el interruptor encendido.
12. **P-12.** Excel: `FILTROS` trae `compras_sin_oc`; en `FLUJO`, el stock de TOTAL cuadra mes a mes con la suma de las magnitudes.
13. **P-13.** Textos: actualizar `tests/compras.pantalla.estatico.test.ts` (l. 159 y 160), `compras.pantalla.captura.test.ts` (l. 281 y 326) y `compras.etapas.pantalla.test.ts` (l. 237), y hacer que R-13 de 08i busque «se emita su OC». Prueba estática: no queda «no cuenta en el flujo» ni «(no suman)» en `src/components/compras` fuera de la fila apagada de `matriz.ts` y de `ayudaPosibles`.

## 7. Archivos que cambian

`src/lib/flujo/`: `tipos.ts` (versión 8 y el comentario de `ESTADOS_COMPRA_POSIBLES`), `esquemas.ts`, `subflujo.ts`, `modelo.ts` (`EntradaCalculoFlujo.incluye_sin_oc`, `calcularFila`, `aSerieFlujoApi`, comentarios R-20), `servicio.ts` (`obtenerFlujo`, clave, `datosDe`, `excedeTopeDeLineas`), `servicio-llegadas.ts`, `cache.ts`, `tipos-api.ts`, `use-flujo.ts`, `excel.ts`.
`src/components/compras/`: `vista-flujo.ts`, `filtros-compartidos.ts`, `barra-filtros-flujo.tsx`, `vista-huecos.ts`, `matriz.ts`, `posibles.tsx`, `lista-filas.tsx`, `totales-grupo.tsx`, `vista-llegadas.ts`, `tabla-llegadas.tsx`, `vista-hueco-compra.ts`, `recuadro-hueco.tsx`, `nueva-compra.tsx`, `vista-captura.ts`, `vista-etapas.ts`.
Pantallas: `src/app/(app)/compras/flujo/flujo-panel.tsx` y `src/app/(app)/compras/huecos-panel.tsx`. Inicio: `src/components/inicio/vista-cobertura.ts` y `cobertura.tsx`, que le pasa el interruptor. `src/lib/version.ts`.
Documentos (lo hace `documentador`): `DECISIONES.md` (468 a 474, y notas «revisada por la 468» en la 290, la 295 y la 296), `PLAN.md` (versiones), nota en R-20 de `08h-etapas-de-compra.md`, `CHANGELOG.md` y la sección AS del checklist.

## 8. Hito AS: checklist para Javier (solo lectura, laptop y celular)

La versión que se recorre es la sección AS de `docs/pruebas/cowork-checklist.md`: sigue estos diez pasos, con las cifras como ejemplo de la fila de la ficha, y suma el «Excel» de la tarjeta y la plantilla de compras (§11, descargar y previsualizar sin aplicar).

1. Pie del menú: `0.33.2 · M8 j`.
2. Compras › Flujo, con HOMBRE · URBANO · ZAPATILLAS y la agrupación VALOR. «Incluir compras sin OC» está encendido. En «Total de las filas mostradas», «Posibles (sin OC) · suman al stock y al IMI» muestra 509 en dic-26, y el stock de dic-26 = stock de nov-26 + ingresos (con OC) + posibles − venta. Anota el stock, el IMI y la señal de 2027.
3. Apaga el interruptor: la URL lleva `sin_oc=0`, el stock baja 509 desde dic-26, vuelve el quiebre y la fila dice «no suman». «En camino» de la lista no cambia entre los dos modos.
4. Enciéndelo y abre la fila: el detalle cuadra con el paso 2, y «Llegadas» muestra C-000131 y C-000132 con el sello «posible» y el chip «Posibles (sin OC)».
5. Pulsa «Huecos»: el interruptor viaja. Encendido, la tarjeta de VALOR muestra un saldo menor (o no aparece); apagado, vuelve el de antes.
6. Desde el detalle, «Comprar»: el recuadro dice «ya descuenta lo con OC en camino y las compras sin OC» y lista las dos compras como «ya restadas del saldo». Sal sin guardar.
7. Compras › Registro, abre C-000132: la nota de la etapa dice «Propuesta: … Suma en el flujo como compra sin OC.».
8. Una compra desestimada de esa misma fila, si la hay, no aparece en «Posibles».
9. En el celular, la tarjeta de totales tiene su propio «Excel» en la cabecera y es fácil de tocar. El archivo trae «Posibles (sin OC)» en `FLUJO` y `compras_sin_oc` en `FILTROS`, con el valor del interruptor.
10. Inicio, en la misma línea, con el interruptor encendido: «Llega» de dic-26 coincide con ingresos + posibles del Flujo. Apágalo y pulsa «Llegadas»: el Flujo abre con el interruptor apagado.

## 9. Fuera de alcance

Excel o HTML de una sola fila (pregunta 4). El interruptor en la Mesa (pregunta 3). Contar los posibles en el exceso al confirmar o en el importador (pregunta 2). Sumarlos a «En camino», «Por recibir», embarques o «Por cerrar». Ampliar el universo de filas con filas que solo tienen posibles. Recordar el interruptor por usuario (vive en la URL, como los filtros).

## 10. Preguntas abiertas para Javier (se construye con el valor por defecto)

1. **¿Control?** Por defecto: el interruptor «Incluir compras sin OC», igual que en Inicio. Lo otro es el selector «Compras sin OC: Sumar / No sumar» que pediste; cambiarlo es solo de texto.
2. **¿Al confirmar una OC, el aviso de exceso cuenta las otras compras sin OC de la fila?** Por defecto: no; el aviso queda como hoy, solo con OC.
3. **¿La Mesa tiene que tener el mismo interruptor?** Hoy suma siempre las compras sin OC («estimado»). Por defecto: no se toca.
4. **¿Hace falta Excel de una sola fila desde su detalle?** Por defecto: no; el Excel de la tarjeta de totales ya sale con los filtros que dejan esa fila.
5. **¿Un borrador con fechas vencidas (p. ej., una negociación vieja) debe sumar en el primer mes?** Por defecto: sí, como las firmes y como Inicio. Conviene desestimar los borradores muertos antes del hito.

## 11. Agregado en la misma versión: plantilla Excel de compras (decisión 475)

Pedido de Javier del 2026-12-11: «una nueva compra debería poderse subir en Excel, con un formato con toda la data que necesitas para descargar y luego importar». No pasó por ficha del arquitecto: reutiliza el importador de compras que ya existe (`POST /api/compras/importar`, sin cambios) y solo cambia la plantilla y dónde se ofrece. Sin migración ni rutas.

**El libro** (`src/components/compras/plantilla-compras.ts`, puro; la descarga vive en `use-plantilla-compras.ts` y usa SheetJS en el navegador). Archivo `plantilla-compras.xlsx`, con estas hojas en orden:

| Hoja | Qué trae |
|---|---|
| `COMPRAS` | La cabecera de siempre, **sin cambios** (los archivos ya armados siguen importando igual), y la fila de ejemplo. `RECIBIDAS` solo con la carga inicial marcada. |
| `INSTRUCCIONES` | «Cómo funciona» en seis puntos (una fila por línea de compra, PROVEEDOR + REFERENCIA identifican la compra, LINEA_ORDINAL, reimportar no duplica, en qué etapa entra, dónde están los valores válidos) y una fila por columna de `COMPRAS`: COLUMNA, OBLIGATORIA, QUÉ PONER, FORMATO y EJEMPLO. Si faltó un catálogo, un AVISO que lo nombra. |
| `GML` | Género, mundo y línea vigentes; las líneas que se planifican por equivalencia, una fila por equivalencia activa, y la columna «COMO SE PLANIFICA». |
| `MARCAS` | Las activas, con código, agrupación, la marca con la que cuentan y si admiten un lote UNA_MARCA. |
| `AGRUPACIONES` | Las agrupaciones de marca activas. |
| `PROVEEDORES` | Los activos, con su moneda habitual (un nombre que no está se crea al aplicar). |
| `DESTINOS` | CD, DIRECTO y el código de cada tienda activa. |
| `VIAJES`, `EMBARQUES`, `PAQUETES` | Los que se pueden asignar: sin cancelados ni embarques ya recibidos. |

Los catálogos son los de quien descarga, leídos al pulsar (los maestros, de la caché de catálogos de la pestaña; proveedores y agrupadores, de sus rutas de lectura). Los textos que vienen de la base pasan por `celdaSegura`: un nombre que empieza por `=`, `+`, `-` o `@` no se abre como fórmula.

**Si un catálogo no se puede leer, la plantilla se descarga igual**, sin esa hoja, con el AVISO en `INSTRUCCIONES` y un aviso en pantalla («La plantilla se descargó sin estos catálogos, que no se pudieron leer: … La hoja COMPRAS y las instrucciones vienen completas; vuelve a descargarla más tarde para tener los valores válidos.»). Solo un fallo al escribir el archivo da error («No se pudo generar la plantilla: …»).

**Dónde se ofrece.**
- En el importador (Registro › «Importar compras»), «Descargar plantilla (Excel)» descarga ahora el libro completo (con la carga inicial, si está marcada) y la descripción de la tarjeta dice que trae instrucciones y hojas de valores válidos.
- En **«Nueva compra»**, bajo el título: «¿Tienes la compra en Excel?» con **«Subir desde Excel»** (lleva al importador; si ya se escribió algo, pide confirmar porque se pierde) y **«Descargar plantilla»** (sin carga inicial). Solo aparecen si el Registro le pasa la vía del importador, cosa que hace solo con `puedeImportar(rol, false)`; hoy eso vale para los cuatro roles, así que todos los ven, y si la regla cambia, desaparecen solos.

**Pruebas** (`tests/compras.plantilla.test.ts`): orden y contenido de las hojas, que el archivo escrito se vuelve a leer con la detección de columnas del importador, la descarga sin catálogos o con uno que falla, `leerCatalogoPlantilla` que nunca rechaza, una fila de `INSTRUCCIONES` por columna, solo lo activo en cada catálogo, `celdaSegura`, y que los botones de «Nueva compra» solo salen con `puedeImportar`.
