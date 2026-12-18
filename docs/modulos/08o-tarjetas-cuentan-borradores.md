# 08o · Las compras sin OC emitida cuentan en los embarques: tarjetas, retrasos, «Por cerrar» y reprogramación

> **Estado: construida como `0.39.1 · Sin OC` (2026-12-18), sin migración ni rutas nuevas, en tres commits (backend, pantalla y correcciones de QA, con H1, H2 y H4 corregidos). Falta el hito BJ con Javier, que confirma además los valores por defecto vetables de la §11.** Lo que la construcción cambió respecto a esta especificación está en «Cambios respecto a la especificación», al final. Especificación del `arquitecto` (opus), 2026-12-18, ajustada el mismo día con la revisión independiente del `arquitecto-revisor` (opus), que la aprobó con ajustes (§12). Ficha corta. Se construye **encima de la `0.39.0 · Importador`** (08n, rama `importador-08n`, `60d7239`). Se revisó que no choca con ella: la 08n tocó `leerOpciones`, `ganchosAgrupadoresCompras` y `detalleDeFallo` en `servicio.ts`, y `OpcionesAgrupadoresApi` en `tipos-api.ts`. Ninguna de esas piezas la toca esta ficha. Las líneas de `servicio.ts` citadas aquí son anteriores a la línea 1152 y no se mueven. **Sin migración y sin rutas nuevas.**
>
> - **Pedido de Javier (2026-12-18, textual):** «tienen que aparecer como embarques en el cuadro por más que no estén confirmadas porque asumen llegada de producto para el flujo». Y después: «una demora de esa supuesta compra mueve fechas de llegada e ingresos al CD que terminan moviendo los flujos».
> - **Cifras de `vector-two` (medidas por el revisor, en solo lectura):** **19 embarques con 120,924 u, todos solo con compras en borrador.** Hoy salen con «Por ingresar: 0 u» en «Sin pendiente», que no es el chip por defecto. Con esta ficha, «Con pendiente» pasa de **23 a 42** embarques. **3 pasan a «Retrasado»**: son locales, con 4,936 u en dic-2026. **0 embarques recibidos con borradores** y **0 asignaciones de borradores vencidas** hoy. **4 borradores en aprobación JPA ya tienen número de OC.**
> - **Versión:** `0.39.1 · Sin OC` (parche: cambia una regla de cálculo de pantallas existentes, sin migración ni rutas; mismo criterio que en las 474 y 559). **Decisiones:** de la **560** a la **566** (la 08n usa la 540 a la 549 y la 08l2 la 550 a la 559). **Hito:** sección **BJ** del checklist. Commits `M8:`.
> - **Vocabulario:** en pantalla, «**sin OC emitida**» (decisión 290). No basta «sin OC», porque hay borradores en aprobación que ya tienen número de OC. En el código y la API, `posibles` (como `MesProyectado.posibles` del Flujo). Una compra sin OC emitida es una compra en `borrador`, en cualquiera de las cuatro etapas previas (`ESTADOS_COMPRA_POSIBLES`, `ETAPAS_PREVIAS_A_OC`).
> - Sin datos reales en la ficha: embarques `261101` (mixto) y `270901` (solo sin OC emitida); compras `C-000031` (OC 4512, confirmada), `C-000140` (en negociación) y `C-000141` (OC 4530, en aprobación JPA); proveedor «Proveedor Norte»; planner P, comprador C1, admin A. Los códigos reales del hito no van al repo (§8).

## 0. Punto de partida (verificado en `6d033b7`, `0.38.1`)

| Pieza | Hoy |
|---|---|
| `cuenta` (`src/lib/compras/agrupadores/tarjetas.ts:72`) | `!historica && ESTADOS_QUE_CUENTAN.includes(estado)` (`confirmada`, `recibida`). De ahí salen `por_ingresar`, `por_mes`, `por_marca`, `primer_mes`, `ocs` y la insignia. El borrador solo suma a `ingreso.borrador` («+ N u sin OC emitida (no cuentan)») |
| `esVencidaEn` (`tarjetas.ts:85`) | Exige `cuenta`: un borrador nunca es «Ingreso vencido» ni entra en «Por cerrar» |
| `estadoTarjeta` | Recibe solo el `por_mes` firme: un embarque solo con borradores sale «Sin pendientes» y nunca «Retrasado» |
| `pasaFiltroPendiente`, `ordenTarjetas` (`tarjetas.ts`), `pasaPendiente`, `opcionesMesIngreso`, `resumenTarjetas`, `posicionSinEmbarque`, `sumaPorIngresar` (`vista-tarjetas.ts`) | Miran `por_ingresar` o `ESTADOS_QUE_CUENTAN` |
| `llegadas.ts` (08e) | `vencidas` sale de `esVencidaEn` (sin borradores); `borradores_excluidos` solo los cuenta |
| **Mover fechas** (`construirCambioFechas`, `movimiento.ts:1102-1116`; SQL `aplicar_movimiento_agrupador` de la `0038` y `agrupador_mover_entregas`) | **Ya mueve las entregas de los borradores**: solo salta las históricas, y la base solo rechaza compras `cancelada` (asignación activa = borrador o confirmada, `0032` §8.3). Desde el detalle ya se pueden cambiar las fechas de un embarque solo sin OC emitida, y eso ya mueve sus unidades en el Flujo |
| **Flujo** (pasada de posibles, `modelo.ts:253`; decisión 468) | Ya suma los borradores como posibles en el mes de su entrega, y los vencidos en `k'+1`. **No cambia** |
| **Inicio** (`src/lib/cobertura/insumos.ts:566-567`) | Ya avisa de las posibles vencidas, todas con enlace a Registro: «… mueve la fecha esperada de la compra» |
| `registrar_recepciones` (`0025`/`0050`) | Rechaza las compras no confirmadas (`no_confirmada`): un borrador nunca se recibe ni se cierra |
| `proponer` (08h, `etapas.ts:245`) | Rechaza `llegada_vencida`: una compra en negociación no puede pasar a propuesta con una entrega `≤ k'` |

**Conclusión:** falta lectura y presentación (tarjetas, «Por cerrar», Inicio y la vista previa de Mover o partir), más una guarda en el plan de cierre. La base y el Flujo ya se comportan como pide Javier.

## 1. Objetivo

Que un embarque cuyas compras todavía no tienen OC emitida se vea y se gestione como cualquier otro. Debe aparecer en «Con pendiente» y decir cuánto entra y en qué mes. Debe marcarse «Retrasado» o «Ingreso vencido», entrar en «Por cerrar» y en la alerta, y poder reprogramarse; esa reprogramación mueve sus unidades en el Flujo como posibles. Solo dos cosas siguen siendo distintas: **lo sin OC emitida no se cierra ni pasa a Recibido**, y **las cifras separan siempre lo firme (OC emitida) de lo sin OC emitida**.

## 2. Modelo de datos

**Sin cambios. Sin migración.** La T0 de lectura que pedía la primera versión ya la hizo el revisor (cifras arriba). Con 0 embarques recibidos con borradores, **no se construye el caso borde** de un embarque recibido con algo sin OC emitida.

## 3. Qué cuenta y qué no (la regla central)

Tres predicados en `tarjetas.ts`, uno por concepto. Ningún otro archivo los copia.

| Predicado | Definición | Lo usan |
|---|---|---|
| `cuenta(a)` (**sin cambios**) | Compra `confirmada` o `recibida`, no histórica: lo **firme**, lo que dice «Por recibir» | `por_ingresar`, `asignadas`, validación, recepciones de cierre, `desalineadas`, `pendientes` para decidir Recibido |
| `esPosible(a)` (nuevo; reemplaza a `esBorrador`) | `!historica && ESTADOS_COMPRA_POSIBLES.includes(compra.estado)` (importado de `@/lib/flujo/tipos`, como `cobertura/insumos.ts`) | `borrador`, `posibles` de mes y marca, `compras_sin_oc` |
| `seEspera(a)` (nuevo) | `cuenta(a) || esPosible(a)`: lo que el Flujo espera que llegue | Insignia, «Con pendiente», orden, `primer_mes`, `esVencidaEn`, «Por cerrar», reprogramar |

**`esVencidaEn(a, k)` pasa a usar `seEspera`.** Se mantiene la equivalencia de 08e R-2: un embarque tiene «Ingreso vencido» si y solo si está en «Por cerrar».

**Huella de contenido (R-4 de 08f):** las filas de asignaciones **no firmes** dejan de llevar `compra.revision`. Siguen llevando id, unidades, pendiente, mes, paquete y estado de la compra, así que confirmar el borrador o cambiarle unidades o mes sigue desactualizando la validación. Lo que deja de desactualizarla es pasar el borrador de etapa o editarle la cabecera. Las filas firmes no cambian, de modo que tampoco cambia la huella de los embarques sin borradores. Hoy hay 0 validaciones guardadas: el cambio de fórmula no invalida a nadie.

### 3.1 Consumidores de `ESTADOS_QUE_CUENTAN` y de `cuenta`, uno por uno

| Consumidor | Decisión |
|---|---|
| `tarjetas.ts` `ingresoDeEmbarque`: `por_ingresar`, `asignadas`, `ocs` | **No cambia** (firme) |
| `tarjetas.ts` `por_mes`, `por_marca`, `primer_mes`, `estado`, `en_cd_desde`, `huellaContenido` | **Cambia** (§4.1 y §3) |
| `tarjetas.ts` `pasaFiltroPendiente`, `ordenTarjetas` | **Cambia**: deciden por `por_ingresar + borrador` |
| `tarjetas.ts` `sinEmbarque` (tarjeta «Sin embarque») | **No cambia**: los borradores sueltos siguen fuera (§7) |
| `llegadas.ts` `vencidas`, `noVencido`, `sigueVencidaTras`, `cambioReprogramarEmbarque` | **Cambia**: usan `seEspera` |
| `llegadas.ts` `recepciones`, `desalineadas`, `pendientes`, `quedaCompleto`, `estadoTrasCerrar`, `vacios` | **No cambia**: solo firmes. Un borrador sigue impidiendo Recibido (258) |
| `servicio.ts:904` (paquetes con pendiente, para «Cerrado sin mover stock») | **No cambia** el criterio; el rótulo suma «(quedan N u sin OC emitida)» (§5.3) |
| `servicio.ts:1086` (búsqueda `q` de la lista) y `vista-agrupadores.ts:229` | **Cambia**: también busca en `compras_sin_oc` (número y OC) |
| `servicio.ts` validar (`unidades`, `resumen`) | **No cambia** de sentido: firme; `resumen` filtra `unidades > 0` |
| `mover-partir.ts` `porIngresar` (08m, `EfectoTarjetaApi`) | **Cambia**: suma lo posible antes y después (§4.3); `por_mes_despues` filtra `unidades > 0` |
| `vista-tarjetas.ts` `sumaPorIngresar` (bloque «Por ingresar» del detalle) | **Cambia**: usa `seEspera` y marca la OC «sin OC emitida» |
| `cobertura/insumos.ts:567` (aviso de Inicio `vencidas_posibles_al_primer_mes`) | **Cambia**: separa lo asignado a embarque de lo suelto (§5.4) |
| `compras/servicio.ts:542` (`entregas[].vencida` en el detalle de una compra) | **No cambia** |
| `flujo/*`, Mesa (`mesa/stock.ts`), llegadas del Flujo, Excel de embarques (`totales.pendientes` ya incluía borradores) | **No cambian** |

## 4. Contratos de API (solo se agregan campos; mismas rutas y guards)

### 4.1 `IngresoEmbarqueApi` (`GET /api/compras/embarques` y `…/[id]`, `requireUser`)

```ts
por_ingresar: number;   // sin cambios: firme (Σ por_mes.unidades)
asignadas: number;      // sin cambios: firme
borrador: number;       // valor sin cambios; se documenta como «sin OC emitida» = Σ por_mes.posibles
por_mes: { mes: Mes; unidades: number; posibles: number; paquetes: string[] }[];
  // CAMBIA: un mes entra si unidades + posibles > 0 (puede venir con unidades = 0)
por_marca: { etiqueta: string; unidades: number; posibles: number }[];  // CAMBIA: se ordena por el total; «Otras» suma los dos
primer_mes: Mes | null; // CAMBIA: menor mes con unidades + posibles > 0
estado; en_cd_desde;    // CAMBIA: se calculan sobre firme + sin OC emitida
ocs: string[];          // sin cambios: compras firmes con pendiente
compras_sin_oc: { numero: string; numero_oc: string | null; etapa: EtapaCompra }[];  // NUEVO: compras en borrador con pendiente, por número
huella: string;         // fórmula ajustada (§3)
```

- **No se agrega `por_ingresar_posible`:** `borrador` ya vale eso. R-1 fija la igualdad.
- **`por_ingresar` sigue siendo firme:** lo leen la validación contra «Por recibir» y el criterio de 08f «cabecera + Sin embarque = lo confirmado de Por recibir».
- **Filtro de la API** `?pendiente=con|sin`: decide por `por_ingresar + borrador`. La búsqueda `q` también mira en `compras_sin_oc`.

### 4.2 «Por cerrar» (`GET /api/compras/llegadas` `requireUser`, `GET …/resumen` `requirePlanner`, `POST …/cerrar` `requirePlanner`, `POST …/reprogramar` `requireUser`)

| Tipo | Cambio |
|---|---|
| `GrupoEmbarqueLlegadaApi`, `PaqueteLlegadaApi` | `vencido` sigue siendo firme; **nuevo `vencido_posibles`**. El grupo existe si `vencido + vencido_posibles > 0` |
| `NoVencidoApi` | **nuevo `posibles`**; el mes entra si `unidades + posibles > 0` |
| `CompraLlegadaApi` | **nuevos `sin_oc: boolean` y `etapa: EtapaCompra`** |
| `BloqueoCierreApi` | `motivo: "fecha_compra_posterior" \| "sin_oc_vencido"`. Si concurren los dos: `motivo = "sin_oc_vencido"`, `texto` con las dos frases (primero la de sin OC emitida) y `compras` con todas (R-6) |
| `TotalesLlegadasApi` y `ResumenLlegadasApi` | `unidades` sigue siendo firme; **nuevo `unidades_posibles`**. `llegadas` y `embarques` cuentan también los grupos solo sin OC emitida |
| `borradores_excluidos` | Se conserva. La pantalla no muestra su aviso cuando hay bloqueo `sin_oc_vencido` (sería redundante) |
| Respuesta de `reprogramar` (`unidades`, `desde`) | Firme + sin OC emitida: es lo que se mueve |

**Error nuevo:** `409 sin_oc_vencido` en `POST …/cerrar` (y en su `?previsualizar=1`). Es un motivo **solo de TS**, como `fecha_compra_posterior`. Hay que agregarlo en cinco lugares:
- `MOTIVOS_FUNCION_AGRUPADOR`;
- `ESTADO_HTTP_ERROR_AGRUPADOR` (409);
- `MENSAJE_ERROR_AGRUPADOR`;
- `MOTIVOS_DETALLE_COMPLETO` (`servicio.ts:276`: el detalle es la frase completa por etapa);
- `CODIGOS_OFRECEN_RECARGA` (`vista-por-cerrar.ts:410`).

### 4.3 Mover o partir (08m): `EfectoTarjetaApi`

Suma `posibles_antes: number`, `posibles_despues: number` y `posibles` en cada fila de `por_mes_despues`. `por_ingresar_antes` y `por_ingresar_despues` siguen siendo firmes. La vista previa dice el total y, de él, lo sin OC emitida: al sacar C-000140 de 261101, «261101: por ingresar 400 → 300 u (de ellas 100 → 0 sin OC emitida)». Mover una compra en borrador deja de verse como «0 → 0».

Ninguna ruta cambia de guard ni de esquema zod. `tests/api.guards.roles.test.ts` no cambia.

## 5. Pantallas (los tres roles ven lo mismo que hoy; los permisos no cambian salvo §5.2)

### 5.1 Pestaña Embarques

| Lugar | Cómo queda |
|---|---|
| **Chips** | «Con pendiente»: no cancelado con firme + sin OC emitida > 0. «Sin pendiente»: los dos en 0 |
| **Cabecera** | «**42 embarques con pendiente · N u por ingresar** (de ellas 120,924 sin OC emitida) · …». Sin nada sin OC emitida, sin paréntesis |
| **Orden, color, «Entra al stock»** | Por `primer_mes` sobre el total |
| **Mes de ingreso** | Ofrece y filtra los meses con firme o sin OC emitida |
| **«Por ingresar»** | Cifra grande = firme + sin OC emitida. Debajo, en gris: «de ellas 7,000 sin OC emitida», o «todas sin OC emitida» si el firme es 0. «de 15,000» sobre `asignadas + borrador`. Desaparece «+ N u sin OC emitida (no cuentan)» |
| **Por mes / por marca** | El total del mes y, entre paréntesis dentro de la misma pastilla, lo sin OC emitida: «mar-2027 · 400 u (100 sin OC emitida)», o «mar-2027 · 10,000 u (2,000 sin OC emitida)»; un mes solo sin OC emitida: «abr-2027 · 7,000 u sin OC emitida». En la marca, «(N sin OC emitida)» solo si tiene |
| **Subtítulo** | «OC 4512 · Sin OC emitida: C-000140 (en negociación), C-000141 (OC 4530, por aprobar) · Proveedor Norte · Local». Etapa con `ETIQUETA_ETAPA` en minúscula; «por aprobar» para JPA y SA. Hasta 3 por lista, con «+N» |
| **Insignia** | La misma única insignia, sobre el total |
| **Búsqueda** | Encuentra el embarque por el número de su compra sin OC emitida o por su OC |
| **Tarjeta «Sin embarque»** | Sin cambios |
| **Color (pedido de Javier)** | Lo sin OC emitida usa un **tono más claro del mismo color del mes** que lo confirmado. Tarjeta con todo sin OC emitida: la banda de cabecera y los recuadros «Entra al stock»/«Por ingresar» en el tono claro (con el texto oscuro, contraste AA), y la insignia «Sin OC emitida». Tarjeta mixta: el color normal del mes y, en «Por mes» y «Por marca», la parte sin OC emitida en el tono claro. La leyenda de colores suma «tono claro = sin OC emitida». El tono claro sale de la misma paleta de 5 colores (no es un sexto color), para que dos meses seguidos sigan distinguiéndose |

### 5.2 Detalle del embarque

- **Bloque «Por ingresar»:** incluye las compras sin OC emitida, cada una con un `Badge` de su etapa («Sin OC emitida · por aprobar»). Los totales del paquete dicen «(de ellas N sin OC emitida)».
- **Validar** (admin y planner): confirma solo lo firme. Con algo sin OC emitida, el modal agrega «Las 7,000 u sin OC emitida no están en Por recibir y no se validan». **Cuando el firme es 0 y hay algo sin OC emitida, no se ofrece [Validar]**: la barra dice «Nada con OC emitida que validar contra Por recibir» (vetable, §11 punto 4). Se oculta solo en pantalla, sin guarda en la API: validar 0 u es inocuo. El embarque vacío (sin nada) se sigue pudiendo validar como en 08f §7. Se guarda lo de hoy: `unidades` firme y `resumen` con los meses con firme > 0.
- **Fechas** (`DialogoFechas`): la lógica no cambia. **La ayuda del diálogo explica las dos variantes**: «Si cambias solo el Ingreso CD y el Ingreso al stock está fijado, el mes de ingreso no cambia, ni tampoco el Flujo. Si el Ingreso al stock está sin fijar (o lo igualas al Ingreso CD), sigue al CD: el mes cambia y las unidades, con OC emitida o sin ella, se mueven en el Flujo».

### 5.3 «Por cerrar»

- **Tarjeta de embarque:** el pie dice el total y, de él, lo sin OC emitida: «Vencido: 400 u (de ellas 100 sin OC emitida)» para 261101 (300 firmes y 100 sin OC emitida), o «Vencido: 7,000 u sin OC emitida» si todo lo es. En el despliegue, cada compra sin OC emitida lleva su etapa.
- **[Cerrar] y casilla:** no aparecen si el embarque (o el paquete) tiene algo sin OC emitida vencido. En su lugar va el aviso `sin_oc_vencido`, con enlace a cada compra. El texto depende de la etapa:
  - en negociación o propuesta: «La compra C-000140 está en negociación: no puede haber llegado. Reprográmala.»;
  - en aprobación JPA o SA: «La compra C-000141 está por aprobar: si llegó, completa la aprobación, emite la OC y vuelve a cerrar; si no llegó, reprográmala.»;
  - embarque mixto (algo firme vencido): agrega «Para mover solo esa compra, usa Partir ingreso… en el detalle del embarque; después cierra el resto.»
  
  «Cerrar seleccionados» ignora esos grupos. Un paquete del mismo embarque **sin** nada sin OC emitida se sigue cerrando desde el despliegue. Con bloqueo `sin_oc_vencido` no se muestra el aviso de `borradores_excluidos`.
- **Paquete cerrado con lo sin OC emitida pendiente:** el rótulo dice «Cerrado sin mover stock (quedan 100 u sin OC emitida)».
- **[Reprogramar]** (todos los roles): la vista previa cuenta firme + sin OC emitida, por ejemplo «Embarque 270901 · 7,000 u sin OC emitida de nov-2026 → ene-2027».
- **Embarques vacíos:** sin cambios. Un embarque con algo sin OC emitida nunca es «vacío» (258).

### 5.4 Alerta e Inicio

- **Alerta de llegadas** (Inicio y cabeceras; admin y planner): «… 3 llegadas … · 850 u, de ellas 300 sin OC emitida …».
- **Aviso de cobertura en Inicio:** el aviso `vencidas_posibles_al_primer_mes` se parte en dos, para no avisar dos veces de las mismas unidades:
  - lo **asignado a un embarque** se suma a una frase con enlace a «Por cerrar»: «N u de compras sin OC emitida en embarques tenían que llegar en meses ya cerrados: reprográmalas en Por cerrar»;
  - lo **suelto** conserva el texto y el enlace a Registro de hoy.

  `CandidataCobertura` suma `en_embarque: number`: la parte del pendiente asignada a embarques activos (`Σ` asignaciones de la entrega, tope el pendiente; exacta en los borradores, que no tienen recepciones). Hace falta que la lectura de Inicio traiga las asignaciones activas por entrega; `backend` usa la que ya hace la Mesa (`mesa/stock.ts`, `CandidataLlegada.embarque`) sin una consulta nueva por fila.

## 6. Reglas de negocio (cada una con su prueba vitest)

**Archivos de prueba:**
- `tests/agrupadores.tarjetas.test.ts`: se ajustan R-1 y el caso «solo borradores» de 08f.
- `tests/llegadas.reglas.test.ts`.
- `tests/agrupadores.sin-oc.test.ts` (nuevo): R-9, R-10 y R-14.
- `tests/cobertura.*`: R-12.
- `tests/agrupadores.tarjetas.pantalla.test.ts`: R-13.

**Datos comunes:** `k' = nov-2026`, hoy `2026-12-18`.
- `261101`: C-000031 (OC 4512, 300 u en nov) y C-000140 (en negociación, 100 u en nov).
- `270901`: C-000141 (OC 4530, en aprobación JPA, 7,000 u; Ingreso CD 10-dic-2026, stock ene-2027).

| | Regla | Prueba |
|---|---|---|
| R-1 | **Firme y sin OC emitida siempre separados** | `ingresoDeEmbarque(261101)`: `por_ingresar = 300 = Σ por_mes.unidades`; `borrador = 100 = Σ por_mes.posibles`; `ocs = ["4512"]`; `compras_sin_oc = [{ numero: "C-000140", numero_oc: null, etapa: "negociacion" }]`. Un borrador histórico no suma a nada |
| R-2 | **Solo sin OC emitida = con pendiente** | `270901` con Ingreso CD futuro: `estado = "ingreso_pendiente"`, `primer_mes = "2027-01"`, `por_mes = [{ mes: "2027-01", unidades: 0, posibles: 7000, paquetes: [] }]`, `compras_sin_oc[0].numero_oc = "4530"`. `pasaFiltroPendiente("con")` da verdadero y `"sin"`, falso; `ordenTarjetas` lo pone en el grupo 0. La búsqueda `q=4530` lo encuentra |
| R-3 | **Retrasado igual que uno firme** | `270901` tal cual: `estado = "retrasado"`, `en_cd_desde = "2026-12-10"` |
| R-4 | **Vencido igual que uno firme** | `270901` con entrega en nov-2026: `esVencidaEn` verdadero, `estado = "ingreso_vencido"`. Desalineada (ingreso en ene-2027, entrega en nov-2026): vencida, porque manda la entrega (259) |
| R-5 | **«Por cerrar» y alerta con lo sin OC emitida** | Con los dos vencidos: 2 grupos. 261101: `vencido = 300`, `vencido_posibles = 100`. 270901: `vencido = 0`, `vencido_posibles = 7000`. `totales = { llegadas: 2, embarques: 2, compras: 0, unidades: 300, unidades_posibles: 7100 }`. «Ingreso vencido» si y solo si el embarque está en la lista |
| R-6 | **Lo sin OC emitida no se cierra** | `planCerrar(270901)` → `sin_oc_vencido` con el texto exacto de aprobación de §5.3, **antes** de la guarda de desalineado (`desalineadas = 0` y `recepciones = []`; nunca el texto «está desalineado»). `planCerrar(261101)` → `sin_oc_vencido` con el texto de negociación más el de Partir ingreso. Con además C-000031 fechada después de nov: `motivo = "sin_oc_vencido"` y `texto` = frase sin OC emitida + frase de fecha de compra. Un paquete T1 solo con C-000031 → `ok`, con recepciones solo de C-000031. Ningún plan lleva una recepción de un borrador (I-E1). `POST …/cerrar` → `409 sin_oc_vencido` sin llamar al RPC; el mensaje es el detalle completo |
| R-7 | **Lo sin OC emitida no pasa a Recibido** | Cerrado todo lo firme de un embarque con un borrador asignado, `estadoTrasCerrar` da `null` (la R-20 de 08e sigue igual). Un embarque con borrador nunca está en `vacios`. El rótulo del paquete cerrado dice «(quedan 100 u sin OC emitida)» |
| R-8 | **Reprogramar desde «Por cerrar»** | `cambioReprogramarEmbarque(270901, "2027-01-05")` → `ok`. `sigueVencidaTras` con `2026-11-20` → `sigue_vencida` por C-000141. Un paquete solo sin OC emitida vencido no da `sin_vencido`. La respuesta trae `unidades = 7000` |
| R-9 | **Las fechas mueven lo sin OC emitida (regresión, dos variantes)** | (a) `270901` con Ingreso al stock **sin fijar**: Ingreso CD → 15-feb-2027 da un movimiento de C-000141 a `2027-02`. (b) Ingreso al stock **fijado** el 20-ene-2027: solo el Ingreso CD → 15-ene-2027 no da ningún movimiento, y la insignia sigue según el CD. Con la asignación histórica, ninguno |
| R-10 | **El Flujo se mueve como posible** | Con los movimientos de R-9 (a) aplicados a las entregas, `ingresosPorFila` con `ESTADOS_COMPRA_POSIBLES` pasa las 7,000 u de ene-2027 a feb-2027; con los estados firmes no aparecen. Con entrega en nov-2026, antes de reprogramar, la pasada de posibles las pone en dic-2026 (`k'+1`) |
| R-11 | **La validación sigue firme** | Validar 261101 manda `unidades = 300` y `resumen` solo con meses con `unidades > 0`. Para 270901 la pantalla no ofrece [Validar] (`puedeValidar` falso); el embarque vacío sí. `huellaContenido` no cambia si solo cambia la `revision` o la etapa de C-000140, y sí cambia si cambian sus unidades o su mes, o si se confirma. Un embarque sin borradores tiene la misma huella que en `0.39.0` |
| R-12 | **Inicio: un aviso por unidad** | Posibles vencidas: 100 u asignadas a 261101 y 50 sueltas. El aviso de embarques dice 100 con `ENLACE_POR_CERRAR`; el de Registro, 50; la suma da `llegadas_vencidas.posibles` = 150 |
| R-13 | **Pantalla** | `textoPorIngresar` → «7,100 u» con «de ellas 7,000 sin OC emitida» / «todas sin OC emitida». `desgloseMes` con un mes solo sin OC emitida. `partesCabecera`: con paréntesis, y sin él cuando es 0. `subtituloTarjeta` con «C-000141 (OC 4530, por aprobar)». `conteosPendiente` y `opcionesMesIngreso` incluyen 270901. `porIngresarDetalle` marca C-000141. Con bloqueo `sin_oc_vencido`, `vista-por-cerrar` no devuelve el aviso de `borradores_excluidos` y ofrece recarga ante `409 sin_oc_vencido` |
| R-14 | **Mover o partir** | Mover C-000140 de 261101 a otro embarque: `posibles_antes = 100`, `posibles_despues = 0` en el origen y 0 → 100 en el destino; `por_ingresar_*` sin cambios. El texto dice «(de ellas 100 → 0 sin OC emitida)» |
| R-15 | **Lo que no cambia** | `sinEmbarque` no cuenta un borrador sin embarque. `armarLineaApi` no marca `vencida` la entrega de un borrador. `cuenta` sigue siendo `ESTADOS_QUE_CUENTAN` |

## 7. Fuera de alcance

- **Compras sin OC emitida sin embarque** en «Por cerrar» y en «Sin embarque»: siguen fuera. Se reprograman desde la compra (modo previa a la OC de 08h) y en Inicio conservan su aviso con enlace a Registro (§5.4).
- Marcar «vencida» la entrega de un borrador en el detalle de la compra.
- Cambiar el Flujo, la Mesa o el Excel de embarques.
- Validar lo sin OC emitida contra un archivo.
- Emitir la OC o completar aprobaciones desde «Por cerrar»: se hace en la compra (08h).
- El caso de un embarque recibido con borradores: hoy hay 0.

## 8. Criterios de aceptación / hito BJ (para el checklist; lo redacta `documentador`)

Los códigos reales de los embarques no se escriben en el repo. El `documentador` redacta los pasos con «los 3 embarques locales de dic-2026 que pasan a Retrasado (4,936 u en total)», y el coordinador le dice a Javier cuáles son al presentarle el hito.

1. En Compras › Viajes y embarques › Embarques, el chip «Con pendiente» muestra **42** embarques (antes 23). Los 19 solo sin OC emitida dicen cuánto entra y en qué mes, con «todas sin OC emitida». La cabecera dice «(de ellas 120,924 sin OC emitida)».
2. Los **3 embarques locales de dic-2026** dicen «Retrasado · en CD desde …».
3. Una compra en aprobación con número de OC se ve como «C-… (OC …, por aprobar)». Buscar por esa OC encuentra el embarque.
4. **Variante A, retrasar solo el Ingreso CD:** en uno de los 3, con el Ingreso al stock fijado, cambio solo el Ingreso CD a enero. El mes de la tarjeta y el Flujo no cambian. La ayuda del diálogo lo explica.
5. **Variante B, el ingreso al stock sigue al CD:** en otro de los 3, con el Ingreso al stock sin fijar (o «Igualar al Ingreso CD»), muevo el Ingreso CD a enero. La tarjeta pasa a ene-2027 y deja de estar «Retrasado». En Compras › Flujo, sus unidades pasan de dic-2026 a ene-2027 en la fila «Posibles (sin OC)», no en «Ingresos (con OC)».
6. «Por ingresar» menos lo sin OC emitida, más «Sin embarque», sigue dando lo confirmado de «Por recibir».
7. Un embarque con algo con OC emitida y algo sin ella muestra «de ellas N sin OC emitida». Validarlo confirma solo lo firme y lo dice. En uno solo sin OC emitida no aparece [Validar].
8. «Por cerrar» y su alerta: hoy no hay borradores vencidos. QA lo prueba con datos inventados (R-5 a R-8). Javier lo verá cuando se publique diciembre si alguno de los 3 sigue en dic-2026.
9. Un comprador ve lo mismo que hoy y no ve [Cerrar] ni [Validar].
10. Deben pasar `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build`; `seguridad`, sin críticos ni altos; `pruebas`, en VERDE. El pie del menú dice `0.39.1 · Sin OC`.

## 9. Inventario por agente

**T1 · `backend`** (opus; `datos` no interviene)
- `src/lib/compras/agrupadores/tarjetas.ts`: `esPosible`, `seEspera`, `esVencidaEn`, `ingresoDeEmbarque` (§4.1), `huellaContenido` (§3), `pasaFiltroPendiente`, `ordenTarjetas`.
- `tipos-api.ts`:
  - campos de §4.1, §4.2 y §4.3, y `BloqueoCierreApi`;
  - `sin_oc_vencido` en `ESTADO_HTTP_ERROR_AGRUPADOR` y `MENSAJE_ERROR_AGRUPADOR`;
  - comentarios al día.
- `tipos.ts`: `sin_oc_vencido` en `MOTIVOS_FUNCION_AGRUPADOR`.
- `llegadas.ts`:
  - `vencido_posibles`;
  - recepciones y `desalineadas` solo firmes;
  - `noVencido` con posibles;
  - `totalesDe` con `unidades_posibles`;
  - bloqueo `sin_oc_vencido` con texto por etapa, evaluado antes del desalineado y con precedencia sobre `fecha_compra_posterior`;
  - `cambioReprogramarEmbarque` y `sigueVencidaTras` con `seEspera`;
  - `etapa` y `sin_oc` en las compras.
- `servicio.ts`:
  - `MOTIVOS_DETALLE_COMPLETO`;
  - búsqueda (l. 1086);
  - `resumen` de validar filtrado;
  - `unidades` y `sin_vencido` de reprogramar con el total;
  - rótulo del paquete cerrado con lo sin OC emitida que queda;
  - serialización de «Por cerrar» y del resumen.
- `mover-partir.ts`: `posibles_antes` y `posibles_despues`.
- `src/lib/cobertura/insumos.ts`: `CandidataCobertura.en_embarque` y el aviso partido (§5.4), con su lectura.
- Pruebas: R-1 a R-12, R-14 y R-15.

**T2 · `frontend`** (opus; en paralelo sobre los tipos de T1)
- `vista-tarjetas.ts`: `pasaPendiente`, `mesesDeIngreso`, `opcionesMesIngreso`, `resumenTarjetas`/`partesCabecera`, `subtituloTarjeta` (con etapa), `textoPorIngresar`, `desgloseMes`, `desgloseMarca`, `textoBorrador` (reemplazado), `textoConfirmarValidacion`, `puedeValidar` (nuevo), `posicionSinEmbarque`, `sumaPorIngresar`/`porIngresarDetalle`.
- `vista-agrupadores.ts:229` (búsqueda).
- `tarjeta-embarque.tsx`, `detalle-embarque.tsx`, `dialogo-validar.tsx`.
- `dialogo-fechas.tsx` (ayuda de las dos variantes).
- `vista-por-cerrar.ts` (`CODIGOS_OFRECEN_RECARGA`, aviso de borradores oculto con bloqueo), `panel-por-cerrar.tsx`, `dialogo-cerrar-llegadas.tsx`.
- `vista-mover-partir.ts` (texto del efecto).
- `src/components/compras/aviso-llegadas.tsx` y el aviso de cobertura de Inicio (texto y enlace nuevos).
- Prueba R-13; 390 px sin scroll horizontal.

**T3 · `qa`**
**T4 · `seguridad`** (sonnet): no hay rutas ni guards nuevos. Revisar que `sin_oc_vencido` no deje ninguna vía para cerrar un borrador.
**T5 · `pruebas`** (haiku)
**T6 · `documentador`**:
- checklist BJ y CHANGELOG;
- decisiones 560 a 566;
- notas en 08f §2/§7, 08e §2/§3.4 g y 08m (sin reescribirlas);
- `docs/PLAN.md`;
- `APP_VERSION = "0.39.1 · Sin OC"`.

## 10. Decisiones (provisionales 560 a 566; Javier puede vetar cualquiera)

- **560 · En Embarques y «Por cerrar», lo que se espera es firme + sin OC emitida.** Un embarque solo con compras sin OC emitida tiene pendiente, entra en «Con pendiente», se ordena, toma color y lleva insignia como cualquiera. *Revisa* la 232 (lo pendiente sale solo de «Por recibir»), la parte de la 290 que deja las etapas previas «aparte en las tarjetas de embarques» y la frase de la 468 según la cual embarques y «Por cerrar» cuentan solo lo que tiene OC. La 290 sigue mandando en «Por recibir»; «En camino» y «Por confirmar» del Flujo no cambian.
- **561 · Las cifras separan siempre lo firme de lo sin OC emitida.** `por_ingresar`, `vencido` y `unidades` siguen siendo firmes. Lo sin OC emitida va en `borrador`, `posibles`, `vencido_posibles` y `unidades_posibles` (también en la vista previa de Mover o partir). En pantalla: un total y «de ellas N sin OC emitida». El rótulo es «sin OC emitida» porque hay borradores en aprobación que ya tienen número de OC. *Descartado:* cambiar el sentido de `por_ingresar`.
- **562 · Un retraso de una compra sin OC emitida es un retraso.** Valen igual «Retrasado», «Ingreso vencido», «Por cerrar», la alerta y reprogramar (`esVencidaEn` con `seEspera`). Reprogramar mueve sus entregas y, con ellas, sus posibles del Flujo, sin cambios en la base. En Inicio, lo vencido en un embarque se avisa con enlace a «Por cerrar» y lo suelto con enlace a Registro.
- **563 · Lo sin OC emitida no se cierra ni pasa a Recibido.** Un embarque o paquete con algo sin OC emitida vencido no ofrece [Cerrar] (`sin_oc_vencido`, solo en TS), con un texto por etapa: en negociación o propuesta, reprogramar; en aprobación, emitir la OC si llegó; si el embarque es mixto, usar «Partir ingreso…». Tiene precedencia sobre `fecha_compra_posterior`, y se muestran los dos textos. La 258 sigue igual.
- **564 · La validación contra «Por recibir» sigue siendo solo de lo firme.** La huella deja de mirar la revisión de las compras sin OC emitida, y [Validar] no se ofrece cuando el firme es 0 y hay algo sin OC emitida.
- **565 · Revisión independiente incorporada** (§12): las recomendaciones del revisor quedan como valores por defecto vetables.
- **566 · Versión `0.39.1 · Sin OC`, parche sin migración, hito BJ, commits `M8:`.** Va después de la `0.39.0 · Importador`; si esta no saliera antes, se toma la siguiente libre, sin reutilizar números.

## 11. Respuestas de Javier (2026-12-18) y preguntas que siguen abiertas

**Respondido por Javier el 2026-12-18:**
- Rótulo: **«sin OC emitida»**, y lo sin OC emitida **con un tono de color más claro que lo confirmado** (§5.1, fila «Color»).
- Una compra en negociación con la llegada vencida **no llegó: se reprograma** (563, texto por etapa).
- **[Validar] se oculta** cuando el firme es 0 y hay algo sin OC emitida (564).
- Dos compras de producción que el revisor sospechó duplicadas son **distintas** (no se toca nada).

**Siguen con su valor por defecto (vetables):**


1. **¿Bloquear [Cerrar] mientras haya algo sin OC emitida vencido?** *Por defecto: sí.* Si se cerrara solo lo firme, reprogramar después el resto movería también lo cerrado, y la base lo rechaza (`embarque_con_recepciones`). Con el bloqueo, el camino es «Partir ingreso…» para la compra sin OC emitida y después cerrar el resto.
2. **¿Deben entrar en «Por cerrar» las compras sin OC emitida que no tienen embarque?** *Por defecto: no.* En Inicio conservan su aviso con enlace a Registro. Meterlas exigiría una migración (`reprogramar_compra_suelta` pide compra confirmada).
3. **¿La alerta de llegadas debe salir aunque lo único vencido sea sin OC emitida?** *Por defecto: sí*, con «de ellas N sin OC emitida», porque mueve el Flujo igual (562).
4. **¿Ocultar [Validar] cuando el firme es 0?** *Por defecto: sí* (recomendación del revisor): no hay nada de «Por recibir» que validar. *Alternativa:* dejarlo, con la frase «no trae nada con OC emitida».
5. **¿«Por aprobar» para JPA y SA, o el nombre de la etapa completo** («aprobación JPA»)? *Por defecto: «por aprobar»*, que es más corto para el celular.

## 12. Revisión independiente (`arquitecto-revisor`, opus, 2026-12-18)

Dictamen: **aprobada con ajustes**. Los 12 hallazgos se incorporaron así:

| # | Hallazgo | Dónde quedó |
|---|---|---|
| 1 | Vocabulario: hay 4 borradores en aprobación JPA que ya tienen número de OC; «sin OC» confunde | «sin OC emitida» en toda la ficha. `compras_sin_oc` pasa a `{ numero, numero_oc, etapa }[]`; `CompraLlegadaApi.etapa` (§4.1, §4.2, §5.1, R-1, R-2) |
| 2 | Un solo texto de bloqueo no sirve: en negociación o propuesta no pudo haber llegado (`proponer` rechaza `llegada_vencida`) | Texto por etapa; el mixto usa «Partir ingreso…» en lugar de mover a paquete (§5.3, R-6, 563) |
| 3 | Inicio avisaría dos veces las mismas unidades (su aviso de posibles vencidas enlaza a Registro) | Aviso partido por `en_embarque` (§5.4, R-12, T1) |
| 4 | La vista previa de Mover o partir mostraría «0 → 0» al mover un borrador | `EfectoTarjetaApi` con posibles (§4.3, R-14) |
| 5 | Con solo borradores, `planCerrar` caería en la guarda de desalineado con un texto falso; faltaba la precedencia con `fecha_compra_posterior` | `recepciones` y `desalineadas` solo firmes; `sin_oc_vencido` va primero y muestra los dos textos (§4.2, R-6) |
| 6 | La huella con la revisión del borrador desactualiza la validación del firme por cambios ajenos | Opción a: fuera `compra.revision` en filas no firmes. Opción b (vetable): sin [Validar] con firme 0 (§3, §5.2, R-11, 564) |
| 7 | Cifras reales y T0 | 19 embarques, 120,924 u; de 23 a 42; 3 Retrasado (4,936 u en dic-26); 0 recibidos con borradores (no se construye el caso borde); 0 vencidos (cabecera, §2, §8) |
| 8 | Faltaban dos catálogos de pantalla y servicio | `MOTIVOS_DETALLE_COMPLETO` y `CODIGOS_OFRECEN_RECARGA` (§4.2, R-6, R-13) |
| 9 | La búsqueda no encontraría el embarque por su compra sin OC emitida | `servicio.ts:1086` y `vista-agrupadores.ts:229` (§3.1, §4.1, R-2) |
| 10 | Aviso redundante y rótulo engañoso del paquete cerrado | Se oculta `borradores_excluidos` con bloqueo; el rótulo dice «(quedan N u sin OC emitida)» (§5.3, R-7, R-13) |
| 11 | Faltaba citar la 290 | 560 |
| 12 | El hito debía probar las dos formas de retrasar | Variantes A y B en el hito, ayuda del diálogo y R-9 (§5.2, §8) |

**Choque con la 08n:** se revisó el árbol de `importador-08n` (`60d7239`). Sus cambios en `servicio.ts` (`leerOpciones`, `ganchosAgrupadoresCompras`, `detalleDeFallo`) y en `tipos-api.ts` (`OpcionesAgrupadoresApi.codigos`) no se cruzan con nada de esta ficha. Los modales de viaje y embarque y `importar.ts` no se tocan aquí.

## Cambios respecto a la especificación

Construida en `6cd1224` (backend), `932b93b` (pantalla) y `f805f73` (correcciones de QA), sobre la `0.39.0 · Importador`. Las reglas R-1 a R-15 quedaron con sus pruebas en `tests/agrupadores.sin-oc.test.ts` (servidor) y `tests/agrupadores.sin-oc.pantalla.test.ts` (pantalla, con la R-13; la §6 la ubicaba en `agrupadores.tarjetas.pantalla`, que solo ajustó sus expectativas de 08f), más bloques 08o en `llegadas.reglas`, `llegadas.handlers`, `agrupadores.tarjetas.*`, `cobertura.llegadas` y `mesa.stock-servicio`.

- **Cómo se escribe lo sin OC emitida (decisión 561).** En los totales, «de ellas» va sobre el total, no sobre lo firme: «Vencido: 400 u (de ellas 100 sin OC emitida)», «por ingresar 400 → 300 u (de ellas 100 → 0 sin OC emitida)», «850 u, de ellas 300 sin OC emitida» en la alerta. En las pastillas del desglose por mes y por marca, sin «de ellas» y con el paréntesis dentro de la pastilla, que no se parte en el celular: «mar-2027 · 400 u (100 sin OC emitida)» (QA H2). Los ejemplos de §4.3 y §5.3 se corrigieron para que digan lo que muestra la pantalla.
- **«Ingreso pendiente» a secas (QA H1, decisión 564).** Una tarjeta con todo sin OC emitida dice «Ingreso pendiente» sin «(Por recibir)», en la tarjeta y en el bloque «Por ingresar» del detalle, porque nada de eso está en «Por recibir». La mixta lo conserva.
- **Reparto entero en Inicio (QA H4, decisión 562).** La parte en embarque de las posibles vencidas es proporcional y puede traer decimales; los dos avisos se reparten en enteros por el resto mayor (`repartirEnteros` en `src/lib/cobertura/insumos.ts`), para que sumen exactamente el total. El aviso nuevo se llama `vencidas_posibles_en_embarques` y su enlace, «Reprogramar en «Por cerrar»», sale para los cuatro roles (reprogramar es de todos). `VERSION_METODO_COBERTURA` pasa a 5.
- **`ESTADOS_SIN_OC_EMITIDA` (decisión 560).** Los estados se fijan en `src/lib/compras/tipos.ts` y no se importan de `@/lib/flujo/tipos`, porque `src/lib/compras/**` no importa el flujo; una prueba fija que vale lo mismo que `ESTADOS_COMPRA_POSIBLES`.
- **Color.** Los cinco tonos claros son `--mes-1-claro` a `--mes-5-claro` en `globals.css`: el color del mes al 25 % sobre blanco, con el texto oscuro encima (10,8:1 o más). Sobre el claro, los rótulos van en tinta y no en tinta suave, que no llega a 4,5:1.
- **Cifra de cierre de paquete.** El rótulo «(quedan N u sin OC emitida)» lee el campo nuevo `quedan_posibles` del cierre de paquete, que la §4.2 no listaba.
- Las notas en 08f, 08e y 08m que pedía la T6 van como una línea en la cabecera de cada ficha, sin reescribirlas.

