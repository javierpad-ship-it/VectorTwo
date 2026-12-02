# 07j · Mesa de decisión del objetivo anual por lámina (`0.22.0 · M7 k` construida; E1b, E2 y E3 por construir)

> **Estado: E1a construida el 2026-12-02 como `0.22.0 · M7 k` (bloque «Construido E1a» justo debajo); falta el hito con Javier (sección W del checklist). E1b, E2 y E3 sin construir.** Especificación del 2026-12-02, ajustada el mismo día con la revisión independiente del `arquitecto-revisor` (bloque «Cambios tras la revisión»). Ficha de la familia de M7. Commits `M7: ...`. Base: rama `claude/epic-faraday-40fzee`, commit `ae4d122`, versión vigente **`0.20.0 · M7 i`**; la entrega previa del seguimiento mensual (07i, `0.21.0 · M7 j`) va **antes** que esta. Su migración `0043_seguimiento_mensual.sql` **ya está aplicada en `vector-two`**: E1 depende de la función `venta_seguimiento` de esa migración, no del código de 07i (§10, R10).
>
> **Fuente principal:** la «Especificación: Mesa de decisión del objetivo anual dentro de Vector2», versión 2 de Javier (1-dic-2026; en esta ficha, «la spec», citada por sección, p. ej. «spec §5.5»), y el prototipo «Mesa de decisión GML 2027» (`logica.js`, `datos.json` y los documentos de decisiones guardados). **Reemplaza** el diseño de la mesa de [07h](07h-plan-por-tienda.md) (§2 a §7 y las entregas `0.21.0`/`0.21.1 · M7 j` de esa ficha, que nunca se construyeron); de 07h se **reutilizan** el motor por tienda (§5.1, adaptado a corte de fin de mes), la clasificación de tiendas por bloques de M7 (§5.1.3), el orden de escritura con la lógica de M7 (§5.6 paso 4) y la forma de los lotes con `anterior` y deshacer (§5.6, `0042`).
>
> **Tres entregas** (§8): **E1 `0.22.0 · M7 k`** (migración `0044_mesa_decision.sql` **sin nada de escritura**: catálogo de láminas, corridas, decisiones y sus lecturas; importador del prototipo, motor «Claudio» al último mes publicado, la mesa completa con ajustes, mix, stock y llegadas, aprobación con versiones y Excel), **E2 `0.22.1`** (migración **`0045_mesa_escritura.sql`**: columnas nuevas de `proyeccion_lote_filas`, `aplicar_decision_mesa` y la clase «Mesa de decisión» en `tablero_proyeccion`; escritura en la proyección por lámina y «todas las pendientes», validación «no cambió nada», adopción de lo ya escrito a mano, GML mal clasificados al escribir, M14 y menú de la opción B) y **E3 `0.22.2`** (dividir láminas, editar composición y grupos de GMLE; sin migración).
>
> **Depende de:** [07](07-proyeccion-anual.md) (filas base y de tienda, bloques `M(Z)`/`N(Z)`/`C(Z)`, `aplicarDecision`, reparto mensual `curva × φ`, decisión 149: Σ meses = vigente), [07b](07b-apertura-en-la-linea.md) (`moverTotalTienda`: `max(D + Δ, Σ fijadas)`), [07g](07g-aprobacion-en-bloque.md) (lotes inmutables, `aplicar_lote_proyeccion` como plantilla), [07h](07h-plan-por-tienda.md) (motor y escritura), [07i](07i-seguimiento-mensual.md) (`venta_seguimiento`, regla de la proyección en trabajo del año, semáforo), [M5](05-venta-stock.md), [M8](08-flujo-y-compras.md) (ingresos y stock del flujo, regla 4 y 4b), [08b](08b-fechas-logisticas.md) (hitos del embarque), [08c](08c-proveedores-y-fotos-de-compras.md) (`numero_oc`) y [M14](14-dashboard-aprobacion-direccion.md).
>
> **Todas las cifras de esta ficha son sintéticas** (tiendas T1–T5, GML G1/G5, marcas Alfa y Beta, unidades inventadas). Las cifras de la spec (§10 de la spec) y del prototipo son reales: **no entran al repositorio** (ni fichas, ni pruebas, ni fixtures, ni commits). QA y el hito las comprueban contra la base con una hoja fuera del repo (`datos/`, ignorada).

### Construido E1a (2026-12-02, `0.22.0 · M7 k`)

**Hito: pendiente.** Lo recorre Javier con Cowork en la sección **W** de `docs/pruebas/cowork-checklist.md` (puntos 1 a 4, 6 y 8 de §6.2 E1; los puntos 5 y 7, stock, llegadas, ventana flotante y Excel, son de E1b). Decisiones 181 a 187, 192, 193, 196, 197 y 199 a 202 de `docs/DECISIONES.md`; siguen reservadas la 188 (E1b), 189 a 191, 194 y 198 (E2) y 195 (E3).

**Qué se construyó.** E1 se partió en E1a y E1b, como permite §8 (decisión 201). E1a trae el catálogo de láminas, la mesa con Claudio («Recalcular»), Vector2 y Luis, el mix por agrupación, los ajustes por tienda y Benavides, aprobar, guardar sin aprobar, retirar y versiones, el importador del prototipo (Administración, solo admin) y las pestañas Corridas y Láminas. Rutas de §3.1 salvo `exportar`; código en `src/lib/mesa/`, `src/app/api/mesa/`, `src/app/(app)/planificacion/mesa/` y `src/app/(app)/administracion/mesa-importar/`. En la API, los campos de stock y llegadas van nulos hasta E1b. QA y seguridad pasados (`docs/seguridad/auditoria-2026-12-02-0044.md` y `docs/seguridad/auditoria-2026-12-02-07j-e1a.md`).

**Base de datos.** La `0044_mesa_decision.sql` se aplicó en Vector2 el 2026-12-02 con `apply_migration`, en una transacción, y se verificó (funciones idénticas al local por md5, RLS y privilegios, advisors). Al medirla, `mesa_venta_motor` tardaba 16,2 s en frío y 8,0 s en caliente, por encima del límite de 8 s de PostgREST; la **`0045_mesa_venta_motor_plan.sql`** (aplicada el mismo día) fija `work_mem` y `enable_nestloop = off` en la función y la deja en 2,73 s y 318 KB. `mesa_vector2`: 82 ms y 195 KB (30 % sobre los 150 KB previstos; menor). Cifras al pie de la `0044`.

**Pendiente.** E1b, la siguiente versión (hoy `0.22.1 · M7 l`), sin migración: stock y llegadas (§5.6, decisión 188), la ventana flotante, el Excel (§8) y los parámetros `estados` de `leerRegistrosCompras` e `ingresosPorFila`. Después, E2 (escritura y clase `mesa` de M14, con la siguiente migración libre, hoy `0046`; hoy `0.22.2 · M7 m`) y E3 (hoy `0.22.3 · M7 n`), por la regla de la decisión 196. La comparación de Claudio con `engine.py` al mismo corte (P11) se hace fuera del repositorio.

**Cambios respecto a la especificación.**
- **La corrida prototipo ya no sirve para ajustar ni aprobar** (decisión 199). La `0044`, endurecida tras la auditoría (M-3), solo acepta corridas `motor` activas del año. Una lámina importada se ajusta o aprueba con la corrida vigente de Claudio, recargando sus valores; el detalle trae `corrida_guardado` (con qué corrida se guardará) y la pantalla avisa cuando difiere de la mostrada, o deshabilita «Guardar» y «Aprobar» si no hay ninguna. §3.4 pasos 2 y 5 quedan corregidos abajo.
- **Parámetros de partida del motor sin vigente: los de la última corrida motor activa del año**, no los de defecto (decisión 200). §5.1.5 queda corregido abajo.
- **La `0045` es el plan de `mesa_venta_motor`** (decisión 202). Donde esta ficha dice «`0045_mesa_escritura.sql`» o «la `0045` de E2», léase la siguiente migración libre (hoy `0046`), y el humo de E2 tomará ese número.
- **Versiones** (decisión 196). Donde esta ficha dice `0.22.1` (E2) y `0.22.2` (E3), léase el parche que toque al cerrar: hoy `0.22.2 · M7 m` y `0.22.3 · M7 n`, porque E1b toma la `0.22.1 · M7 l`.
- **«Versiones» compara solo lo comparable**: unos ajustes no tienen totales aprobados y no se listan como cambio de totales. En una aprobada de varios GML, las 2027 u por agrupación se reparten con `foto.pesos_gml` (I5), como escribirá E2.
- **Importador:** lo omitido se explica en español; un archivo de otro año da `anio_solo_lectura` (pasado) o `anio_distinto` (futuro), con los dos años en el mensaje.
- **Errores:** `nota_requerida` al retirar con nota corta (antes salía la validación de zod con el prefijo «nota:»); `decision_invalida` dice qué falló (composición o valores); un `check` de tamaño de la base (`23514`) responde 400 genérico, aceptado. Un `409 sin_corrida` con corrida vigente dice «Claudio cambió de corrida mientras mirabas…».

### Cambios tras la revisión (2026-12-02)

Revisión independiente del `arquitecto-revisor` (opus): 5 bloqueantes (B1–B5), 16 importantes (I1–I16) y menores. Lo ajustado:

- **B1** Las decisiones importadas guardan el mix que vio el prototipo: el importador trae `ag` y `fotoDePrototipo` reproduce su regla (base del prototipo, ÷ suma si las fijadas pasan de 100) con `mix_origen = 'prototipo'` y aviso `mix_normalizado` [D5] (§2.1 g, §3.3, §5.11).
- **B2** Tabla nueva `mesa_valores_prototipo` por lámina × tienda; en las importadas con varios GML, `pesos_gml` sale de Vector2 al importar, congelado en la foto (§2.1 f2, §5.11).
- **B3** Las «Otras» se crean con los GML resueltos y listan los no resueltos; el mundo vacío del prototipo se asigna en la vista previa (`mundo_vacio_id`, consulta QA) (§4.6, §5.11).
- **B4** `leerRegistrosCompras` gana `estados?` aditivo (segundo cambio fuera de `src/lib/mesa/`); lotes en borrador sin reparto van a `sin_reparto` (§3.6, §5.6, R20).
- **B5** El importador marca GML `mal_clasificado` con destino [D9]; la regla de escritura del mal clasificado pasa a E2; E2 rechaza láminas con mundos mezclados sin resolver (`lamina_por_resolver`) (§4.6, §5.7, §5.11).
- **I1** El id de cada decisión sale del nombre del archivo; sin `.zip`; el mapeo de usuarios cubre `por ∪ ajustado_por`. **I2** Grupos de GMLE: tabla de vínculo `lamina_grupo_equivalencias` (sin `uuid[]`); se importan «por definir»; E1 solo muestra el mix guardado.
- **I3** Aprobación vigente = la última `aprobacion` sin `retiro` posterior; el retiro copia tiendas, mix y eqmix. **I4** Se quita `409 lamina_con_cambios_sin_aprobar`: se escribe la aprobación vigente con aviso `cambios_sin_aprobar`.
- **I5** `pesos_gml` por bloque se calcula **por tienda** (respeta el ajuste de cada tienda). **I6** Con fuente Vector2 sin ajustes ni mix fijado y Vector2 igual a lo aprobado, ese año no se escribe [D7]; lo mismo con el bloque de aperturas sin ajuste.
- **I7** Sin Vector2, aprobar exige cifra explícita de cada apertura (`400 apertura_requerida`). **I8** En una aprobada, la tabla de agrupaciones muestra el mix y las u de la foto (la base en vivo, como referencia) y la tabla por tienda la corrida de la foto, con «Comparar con la corrida vigente».
- **I9** Proyecciones copiadas: `clasificarManual` y `aplicar_decision_mesa` reconocen lo escrito por la mesa en la copia (nota «Mesa de decisión» + autor aprobador) y no lo cuentan como ajeno (hecho verificado: `copiar_de` no copia `decision_lote_id`, `0031`).
- **I10** Parámetros distintos de la vigente: solo admin [D8]; deduplicación por huella con la vigente, sin ventana de 10 min, con candado de aviso. **I11** Aviso `cargas_cambiaron` si se volvió a publicar un mes. **I12** `?anio=` en las rutas y la URL; el año anterior queda de solo lectura (`409 anio_solo_lectura`).
- **I13** Escritura y M14 a E2 con su migración `0045` [D10]; E1 depende de la `0043` aplicada, no del código de 07i. **I14** Lecturas grandes por RPC compacta (`mesa_leer_corrida`, `mesa_estado_laminas`) o `leerTodo`; el listado nunca trae `foto`.
- **I15** Mix en láminas de varios GML: sin fijadas, cada GML con su propia base; con fijadas, el mix de la lámina [D6]. **I16** Clase `mesa` en M14 (E2): fuera de `CLASES_SIN_CAMBIAR`, arreglos de clases y analizador ampliados.
- **Menores:** cierres de tienda `C(Z)`; `mes_faltante` desde enero de `Y−1`; rótulo del stock puente; importadas con `proyeccion_id` nulo, Benavides = `d27.benavides`, `fecha_origen` por tipo y la corrida `prototipo` definida; lectura de `mundo` y detección de «Otras»; zod 4 (`z.uuid()`, `z.iso.*`); textos con `{Y}`, `{Y+1}` y el nombre de la apertura; `fila_clave = 'tienda:<tienda_id>'`; un GML de más de 300 registros va solo en su tanda; GML desactivado redistribuye su peso; nombres de funciones corregidos; «las agrupaciones activas» en vez de 5 fijas; `R_temp` definido; afirmaciones que dependen de consultas marcadas; estado vacío sin corridas.
- Preguntas nuevas a Javier con defecto tomado (§15, 4 a 9) y consultas QA–QD (§12).

---

## 1. Objetivo

Hoy el objetivo anual se decide en un prototipo fuera de Vector2: lámina por lámina (un GML, o «Otras líneas menores»), Javier compara la proyección por tienda («Claudio»), la de Vector2 y la de Luis, corrige tiendas, reparte por agrupación de marca mirando stock y compras por llegar, aprueba, y después **escribe a mano** lo aprobado en la proyección. Esta ficha trae esa mesa a Vector2 con las mismas reglas, guarda cada aprobación como versión inmutable con la foto de lo que se vio, y **escribe lo aprobado en la proyección en trabajo** como un lote auditable y reversible, comprobando antes que lo ya escrito no cambia («no cambió nada»).

### 1.1 Defectos tomados por el coordinador (Javier puede cambiarlos)

| # | Defecto | Dónde se concreta | Si Javier dice otra cosa |
|---|---|---|---|
| **[D1]** | **Simplificación opción B** (§1.2): se construye la mesa de la spec, no la de 07h; la planificación del año se ordena en dos momentos de primera clase (objetivo anual y seguimiento mensual) y el menú de Planificación se reagrupa sin quitar nada. | §1.2, §4.8, decisión 181 y 194 | Opción A: solo cambia que no se reordena el menú (E2 pierde un punto). Opción C: ficha aparte (retira caminos de M7). |
| **[D2]** | **Lo aprobado queda fijo al publicar un mes nuevo**: la aprobación guarda la foto del vector por tienda (y los pesos por GML y el mix efectivo); una corrida nueva de Claudio solo cambia las láminas pendientes. | §2.1 g, §5.3, decisión 186 | «Sigue a Claudio»: la foto se recalcularía con la corrida vigente y una aprobación con fuente Claudio quedaría «desactualizada» al publicar un mes; cambia `fotoAprobacion` y el estado, no el modelo. |
| **[D3]** | **Corte = fin del último mes publicado en M5** (`k'`), **sin carga parcial** del mes en curso. | §5.1, decisión 182 | Volver a la carga parcial de 07h §5.4 exigiría tablas nuevas (otra migración). |
| **[D4]** | **Sobrescribir cifras fijadas a mano por otra persona: solo el admin** (decisión 171), con una confirmación por lámina que muestra **cuántas filas y de quién**. Las propias se sobrescriben con la confirmación general. | §5.7, R27, decisión 190 | Permitirlo al planner: un cambio de guard y de un texto. |
| **[D5]** | **Las aprobaciones importadas con fijadas que suman más de 100 se normalizan ÷ suma**, como calculaba el prototipo, con aviso `mix_normalizado`. En la mesa de Vector2 sigue sin poder aprobarse un mix que no sume 100. | §5.5, §5.11, pregunta 4 | Importarlas como `ajustes` (sin aprobar) para que Javier las reapruebe. |
| **[D6]** | **Mix en láminas de varios GML: sin agrupaciones fijadas, cada GML con su propia base; con fijadas, el mix de la lámina para todos sus GML.** | §5.5, §5.7 paso 3, pregunta 5 | Un solo mix de lámina siempre: se quita `mix_por_gml` de la foto. |
| **[D7]** | **Fuente «Vector2» sin ajustes ni mix fijado no se escribe** si lo vigente hoy es igual a lo aprobado (el año queda `sin_cambios`). | §5.7 paso 1 b, pregunta 6 | Escribir siempre con el mix y los pesos de la foto (reescribe la composición aunque el total sea igual). |
| **[D8]** | **Solo el admin corre Claudio con parámetros distintos de los de la corrida vigente**; el planner recalcula con los vigentes. | §3.1, §5.1.5, pregunta 7 | Cualquiera cambia parámetros (la corrida nueva pasa a ser la vigente de todos). |
| **[D9]** | **El GML urbano de la lámina de pijamas RI de Mujer se marca `mal_clasificado` al importar** (destino: el GML RI de la lámina) y se escribe en 0 en `Y+1` desde E2. | §4.6, §5.7 paso 2, §5.11, pregunta 8 | Importarla como `mundos_mezclados` y no escribirla hasta E3. |
| **[D10]** | **La escritura y los cambios del tablero (M14) pasan a E2 con su migración `0045`**; E1 no lleva código de escritura. | §2, §8, pregunta 9 | Volver a meter `aplicar_decision_mesa` y `tablero_proyeccion` en la `0044` (código sin llamador hasta E2). |

### 1.2 Simplificación: opciones y por qué B

| Opción | Qué es | Coste | Por qué no / por qué sí |
|---|---|---|---|
| A · mínima | La mesa como un ítem más del menú, sin tocar nada de lo existente. | E1 + E2 sin menú | Deja la planificación con ocho entradas sin orden; el seguimiento (07i) y la mesa quedan perdidos entre herramientas de detalle. |
| **B · intermedia (defecto)** | La mesa de la spec (no la de 07h) y un menú de Planificación en tres grupos: **Decidir** (Mesa de decisión anual, Seguimiento mensual, Aprobación de dirección), **Proyección en detalle** (Proyección de unidades, Crecimiento por GM, Marcas al barrer por GML) y **Datos** (Carga de venta y stock, Curvas de estacionalidad). Ninguna ruta cambia ni se quita; la mesa es el camino para el objetivo del año siguiente y Por línea queda para corregir filas sueltas. | E1–E3; el menú es un cambio de `src/lib/nav.ts` | Construye **menos** que 07h y alinea la pantalla con los dos momentos que Javier usa. |
| C · radical | La mesa como único camino para el año siguiente: se retiran «Crecimiento por GM» y la aprobación en bloque del año siguiente, Por línea solo lectura en `Y+1`. | Toca M7, 07c, 07g y M14 | Rompe flujos ya validados el 2026-11-27 (07g) y obliga a migrar decisiones; no se justifica antes de usar la mesa un ciclo. |

**Qué deja de construirse de 07h con la opción B** (todo diseñado y nunca construido): la carga parcial del mes en curso (`plan_tienda_cargas`), las versiones del motor atadas a una proyección destino (cada versión nacía sin aprobaciones, H10 de 07h), el importador del Excel del planner por la fila «Vta» (`planner_*`), «Otras líneas menores» implícita, la elección «respetar / pisar» por lámina y la segunda columna Vector2. Las decisiones pasan a colgar de la **lámina y el año**, no de una corrida ni de una proyección.

### 1.3 Lo que cambia respecto de la spec (con su porqué)

| # | La spec dice | Esta ficha | Por qué |
|---|---|---|---|
| S1 | `laminas.gml_ids uuid[]` (y equivalencias de los grupos de GMLE por nombre) | Tablas de vínculo `lamina_gml` (un GML en una sola lámina activa, con su rol) y `lamina_grupo_equivalencias` (una equivalencia en un solo grupo activo) | Un `uuid[]` no admite FK ni el único «un GML, una lámina». |
| S2 | `laminas.genero` HOMBRE / MUJER / INFANTIL | `genero_id` del maestro (en Infantil, el subgénero) y el grupo de pantalla derivado | Vector2 no tiene un género INFANTIL: por lo que usa el árbol (`resolverGml` con subgéneros en los nombres del prototipo), tiene subgéneros infantiles propios. **Confirmado con Q10 (2026-12-02):** códigos `H`, `M`, `JOVENCITOS`, `JOVENCITAS`, `NINOS`, `NINAS`, `BEBE`, `OTROS`. Hombre = `H`, Mujer = `M`; Infantil = `JOVENCITOS`, `JOVENCITAS`, `NINOS`, `NINAS` y `BEBE` (subgéneros); `OTROS` no entra a la mesa. `grupoPantallaDe` usa ese mapa. |
| S3 | `laminas.temporada` | Derivada al leer de la corrida (temporada del motor por GML) | Una lámina «Otras» mezcla temporadas; guardarla se desincroniza. |
| S4 | `proyeccion_tienda_claudio(…)` | `mesa_corridas` + `mesa_valores_tienda` (solo inserción) | Una corrida por corte con sus parámetros y su huella; los valores no cambian después. |
| S5 | `decisiones_lamina.vigente bool`, `escrito_en_v2_at`, `escrito_lote` | Tabla de solo inserción: la vigente es la de mayor `version`; lo escrito se deriva de las líneas de lámina de los lotes `mesa` | En una tabla inmutable no se puede apagar `vigente` ni sellar la escritura después. |
| S6 | Llaves de tiendas y agrupaciones por código y nombre (`R401`, `VALOR`) | Por `uuid` (`tienda_id`, `agrupacion_marca_id`); el importador traduce | Los códigos y nombres se pueden editar en los maestros. |
| S7 | 2026: el resto «según la curva oct–dic actual de las filas» | Los meses los arma `aplicarDecision` de M7 (reales hasta `k` de la proyección y el resto con `curva × φ`) | Es la misma curva; reimplementar el reparto mensual rompería la decisión 149 (C8 de 07h). |
| S8 | Si una agrupación con mix > 0 no tiene fila, «si el usuario lo pide, se crea la fila» | Se reparte entre las existentes con aviso; crear filas queda fuera (§7) | Las filas las crea el cálculo de M7 (con su curva, su clave y su B2); crearlas desde la mesa es otro módulo. |
| S9 | Mix: libres con base 0 «quedan en 0» (el prototipo las repartía en partes iguales) | Quedan en 0, como dice la spec; si el mix no suma 100 no se aprueba. **Excepción: las decisiones importadas** conservan el mix que calculó el prototipo (su base y su ÷ suma) [D5] | Manda la spec para lo que se decide en Vector2; lo ya aprobado en el prototipo no cambia al importarlo (B1). |
| S10 | «Escribir todas las aprobadas pendientes» todo o nada | Todo o nada **por tanda** (≤ 300 registros, nunca parte un GML; un GML que solo ya pasa de 300 va solo en su tanda); las tandas fallidas se listan y se reintentan | Una lámina «Otras» supera el límite de una petición (H7 de 07h). |
| S11 | Escribir ya la lámina de pijamas RI (spec §11) con su GML mal clasificado | El importador marca el GML `mal_clasificado` (E1) y la escritura lo respeta desde E2; la pantalla para marcarlo a mano sigue en E3 | Escribirla como dos GML normales duplicaría unidades (B5). |

---

## 2. Modelo de datos

> **Nota de E1a (decisión 202):** la `0045` la tomó el plan de `mesa_venta_motor` (`0045_mesa_venta_motor_plan.sql`); la migración de la escritura de E2 es la siguiente libre, hoy la `0046`. El resto de esta sección conserva el nombre «`0045_mesa_escritura`» del diseño.

Dos migraciones [D10]: **`supabase/migrations/0044_mesa_decision.sql`** (E1: §2.1 y las funciones de §2.3 marcadas E1; **nada de escritura en la proyección**) y **`supabase/migrations/0045_mesa_escritura.sql`** (E2: §2.2 y `aplicar_decision_mesa`). Son las siguientes libres después de la `0043` de 07i (ya aplicada); si otra entrega con migración cierra antes, `datos` toma la siguiente libre y actualiza el registro de `docs/PLAN.md`. Lo que sigue vale para las dos. Convenciones de `docs/PLAN.md` §3 y de `0035` a `0043`: idempotente (`create table if not exists`, `add column if not exists`, `create or replace function`, `create index if not exists`, `create or replace trigger`), sin `drop`, `delete`, `truncate` ni `update`, sin `do $$`, sin seed ni backfill, cuerpos de función sin `--`, identificadores ≤ 63. Tablas editables: `id uuid`, `activo`, `created_at`, `updated_at` (`tg_set_updated_at`), RLS activo sin políticas, `revoke all … from public, anon, authenticated`, `grant select, insert, update` a `service_role`. **Tablas de solo inserción** (`mesa_valores_tienda`, `mesa_valores_prototipo`, `decisiones_lamina`): sin `activo` ni `updated_at` (excepción documentada como 07g, M14 y 07i), trigger de inmutabilidad por fila y por sentencia (solo admite poner en `null` una FK `on delete set null`), `grant select, insert` a `service_role`; entran en la lista de tablas de solo inserción de `docs/PLAN.md`. Funciones `security invoker`, `set search_path = ''`, todo calificado, `execute` solo para `service_role`, `comment on`. Última sentencia: `insert into public.migraciones_aplicadas (nombre, nota) values ('0044_mesa_decision', '…') on conflict (nombre) do nothing` (y `'0045_mesa_escritura'` en la de E2). Cada una se aplica con el MCP **en `vector-two`, nunca en `lukers-compras`**, antes del código de su entrega y tras el humo dos veces en local; la `0044` es inocua para la `0.21.0` desplegada (solo crea tablas y funciones nuevas) y la `0045` para la `0.22.0` (columnas nulas nuevas y una función nueva; el `create or replace` de `tablero_proyeccion` solo añade una clase).

### 2.1 Tablas nuevas

#### a) `laminas` (editable; catálogo de láminas)

| Columna | Tipo | Nulo | Regla / por qué |
|---|---|---|---|
| `id` | `text` pk | no | **Slug estable**, clave de las decisiones y del Excel: `check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 80)`. No se renombra nunca: dividir o unir crea ids nuevos (§5.10). *Por qué texto y no `uuid`:* la spec y el prototipo ya usan el slug como clave de sus decisiones (`m-urbano-polos`), y así el importador es idempotente sin tabla de equivalencias. |
| `genero_id` | `uuid` → `generos(id)` `restrict` | no | El género del maestro; en Infantil, el **subgénero** (NINAS, NINOS…). El grupo de pantalla (Hombre / Mujer / Infantil) se deriva del código del género (`grupoPantallaDe`, §3.6): no es columna. |
| `mundo_id` | `uuid` → `mundos(id)` `restrict` | sí | **Un mundo por lámina** (spec §1). Nulo solo en «Otras líneas menores»: `check (es_otras or mundo_id is not null)`. |
| `titulo` | `text` | no | 1–80. Único entre activas por `(genero_id, coalesce(mundo_id, '00000000-0000-0000-0000-000000000000'), upper(titulo))` (índice único parcial). |
| `es_otras` | `boolean default false` | no | «Otras líneas menores» del género o subgénero (spec §3.3): única excepción a «una lámina = un GML». Única por `genero_id` entre activas. |
| `nota` | `text` | sí | ≤ 300. La nota de la lámina (de dónde viene, qué agrupa). |
| `luis_grupo` | `text` | sí | ≤ 80. Clave del grupo con que Luis planifica esta lámina en `plan_luis` (§2.1 d). Varias láminas pueden compartirla. |
| `orden` | `integer` | sí | Desempate manual de la lista; la lista se ordena por volumen (§4.3). |
| `origen` | `text` `check in ('prototipo','mesa','division')` | no | Cómo nació. |
| `dividida_de` | `text` → `laminas(id)` `restrict` | sí | E3: la lámina de la que salió (§5.10). |
| `version_composicion` | `integer default 1` `check (>= 1)` | no | Sube con cada cambio de GML (E3). La decisión guarda la composición; si no coincide, la aprobación queda `desactualizada`. |
| `activo`, `created_at`, `updated_at` | | no | `activo` con uso: retirar una lámina no la borra (las decisiones la citan). |

Índices: `(genero_id) where activo`, `(dividida_de)`.

#### b) `lamina_gml` (editable; vínculo lámina × GML)

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `lamina_id` | `text` → `laminas(id)` `restrict` | no | índice |
| `gml_id` | `uuid` → `genero_mundo_linea(id)` `restrict` | no | **Único entre activos** (índice único parcial `(gml_id) where activo`): un GML en a lo sumo una lámina activa. El API exige que el GML sea del género de la lámina (o, en Infantil, de su subgénero). |
| `rol` | `text default 'propio'` `check in ('propio','mal_clasificado')` | no | Spec §3.4: un GML que el maestro tiene en otro mundo y que en realidad pertenece a esta lámina. Lo marca el importador en E1 (B5) o la pantalla de composición en E3; la escritura lo respeta desde E2. |
| `destino_gml_id` | `uuid` → `genero_mundo_linea(id)` `restrict` | sí | `check ((rol = 'mal_clasificado') = (destino_gml_id is not null))`: a qué GML de la lámina va lo suyo al escribir. |
| `activo`, `created_at`, `updated_at` | | no | Quitar un GML lo desactiva (E3); la historia queda. |

#### c) `lamina_grupos_gmle` (editable; grupos de equivalencias de una lámina, spec §5.6)

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk | no | La clave de `eqmix` en las decisiones. |
| `lamina_id` | `text` → `laminas(id)` `restrict` | no | índice |
| `grupo` | `text` | no | 1–60; único entre activos por `(lamina_id, upper(grupo))`. |
| `es_resto` | `boolean default false` | no | El grupo que se queda con las equivalencias no listadas («Resto de GMLE»); uno por lámina entre activos (índice único parcial). |
| `descripcion` | `text` | sí | ≤ 300 (qué incluye, para la pantalla y el Excel). El importador guarda aquí el texto libre `eq.det` del prototipo, que **no es una lista de equivalencias** (I2, hecho verificado por la revisión). |
| `orden`, `activo`, `created_at`, `updated_at` | | | |

**Por definir** (derivado, no columna): un grupo que no es «resto» y no tiene ningún vínculo activo en `lamina_grupo_equivalencias`. Es el estado de todos los grupos que trae el importador: su mix guardado (`eqmix`) se muestra, pero su venta por equivalencia no se puede calcular hasta definirlos en E3. El mix por grupo **no se escribe en la proyección** (la proyección es por GML): sirve para comprar (spec §5.6).

#### c2) `lamina_grupo_equivalencias` (editable; vínculo grupo × equivalencia, E3)

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `grupo_id` | `uuid` → `lamina_grupos_gmle(id)` `restrict` | no | índice |
| `equivalencia_id` | `uuid` → `equivalencias(id)` `restrict` | no | **Único entre activos** (índice único parcial `(equivalencia_id) where activo`): una equivalencia en un solo grupo activo. El API comprueba que la equivalencia sea de un GML de la lámina del grupo. |
| `activo`, `created_at`, `updated_at` | | no | Desactivar una lámina (E3, dividir) desactiva sus grupos y sus vínculos en la misma transacción. |

*Por qué tabla y no `uuid[]`:* el mismo argumento de S1 (FK y único). En E1 la tabla queda vacía: el importador no crea vínculos; la escribe el editor de E3 (sin migración nueva).

#### d) `plan_luis` (editable; plan del planner por grupo, spec §4.3)

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `luis_grupo` | `text` | no | 1–80. Una lámina lo usa si `laminas.luis_grupo` coincide. |
| `anio` | `integer` `check between 2024 and 2100` | no | Año en curso `Y` del plan (cierre `Y`, objetivo `Y+1`). |
| `real_anterior` | `integer` `check >= 0` | sí | `p25` de la spec: real de `Y−1` según Luis. |
| `real_ytd` | `integer` `check >= 0` | sí | `pytd`: real de `Y` a la fecha de su archivo. |
| `ytd_hasta` | `date` | sí | Último mes real de `real_ytd` (día 1); nulo si no consta. |
| `cierre` | `integer` `check >= 0` | sí | `p26`. |
| `siguiente` | `integer` `check >= 0` | sí | `p27`. |
| `incluye_aperturas` | `text default 'desconocido'` `check in ('si','no','desconocido')` | no | Si su `Y+1` trae Benavides (default de la pregunta 7 de 07h: «no consta»; se compara con tiendas actuales y se avisa). |
| `archivo`, `fecha_archivo` | `text` (1–200), `date` | no / sí | De dónde salió. |
| `origen` | `text` `check in ('prototipo','csv')` | no | E1 solo carga desde el prototipo (§3.1); el CSV queda para después (§7). |
| `perfil_id` (→ `perfiles` `set null`), `usuario_nombre` | | | Quién lo cargó. |
| `activo`, `created_at`, `updated_at` | | no | Único entre activos por `(luis_grupo, anio)`. Reimportar con otras cifras desactiva la anterior e inserta otra (queda la historia). |

#### e) `mesa_corridas` (editable solo en `activo`; una corrida del motor «Claudio»)

| Columna | Tipo | Nulo | Regla / por qué |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `anio` | `integer` | no | Año en curso `Y` (el de `k'`). |
| `k_prima` | `date` `check (extract(day from k_prima) = 1)` | no | Último mes publicado en M5 al correr. **Corte = último día de ese mes** [D3]. |
| `parametros` | `jsonb` `check (jsonb_typeof = 'object')` | no | `ParametrosMotorMesa` usados (§5.1.4): todas las perillas del motor, incluidas las variantes pendientes de Cowork (§11). **Cambiar una fórmula dentro de las variantes previstas no exige migración.** |
| `version_motor` | `integer` `check >= 0` | no | `VERSION_MOTOR` del código al correr (0 = importada del prototipo). |
| `origen` | `text` `check in ('motor','prototipo')` | no | `prototipo`: los valores precalculados del `datos.json`, solo como foto de las decisiones importadas y para compararlos; nunca es la corrida vigente. |
| `archivo_prototipo` | `jsonb` | sí | `{ nombre, huella, corte, proyeccion_referencia }` del archivo importado; `check ((origen = 'prototipo') = (archivo_prototipo is not null))`. En la corrida `prototipo`: `k_prima` = día 1 del mes de `corte` (el día exacto queda en `corte`), `bloques` = `bloquesDeAnio` de `Y` e `Y+1` al importar, `huella_cargas = huella_maestros = 'prototipo'`, `huella` = huella del archivo y `version_motor = 0`. |
| `bloques` | `jsonb` | no | Foto de `bloquesDeAnio` de `Y` y `Y+1` con que se clasificaron las tiendas. |
| `huella_cargas`, `huella_maestros` | `text` | no | md5 de las cargas publicadas leídas y de tiendas, nodos, equivalencias y temporadas. |
| `huella` | `text` | no | md5 de `version_motor`, `parametros`, `huella_cargas` y `huella_maestros` (o de la huella del archivo, en `prototipo`). **Misma huella ⇒ mismos valores.** Índice `(huella)` (no único: volver a unos parámetros anteriores crea otra corrida con los mismos valores, que pasa a ser la vigente, §5.1.5). |
| `resumen` | `jsonb` | no | Totales por grupo de pantalla (tiendas actuales; las aperturas no las proyecta el motor), conteo de avisos, `duracion_ms`. `check (pg_column_size(resumen) <= 65536)`. |
| `perfil_id` (`set null`), `usuario_nombre` | | | |
| `activo`, `created_at`, `updated_at` | | no | Índice `(anio, k_prima, created_at desc) where activo`. |

Trigger `tg_mesa_corridas_inmutable`: rechaza, también para `service_role`, cambios en columnas distintas de `activo`, `perfil_id` (a `null`) y `updated_at`. **Corrida vigente** (derivada): la más reciente activa con `origen = 'motor'`, `anio = Y` y `k_prima = k'` de hoy; si no hay, la mesa muestra «Hay un mes nuevo publicado: recalcular Claudio» y sigue mostrando la última corrida del año rotulada con su corte. Si la vigente existe pero su `huella_cargas` ya no es la de las cargas publicadas de hoy (se volvió a publicar un mes con el mismo `k'`, I11), sigue siendo la vigente y la mesa avisa `cargas_cambiaron` («Se volvió a publicar *mes*: recalcular Claudio»). Sin ninguna corrida `motor` del año (solo la `prototipo`), la mesa muestra el estado vacío de §4.2.

#### f) `mesa_valores_tienda` (solo inserción; una fila por corrida × GML × tienda)

| Columna | Tipo | Nulo | Nombre en la spec / regla |
|---|---|---|---|
| `corrida_id` | `uuid` → `mesa_corridas(id)` `restrict` | no | PK `(corrida_id, gml_id, tienda_id)`. Solo corridas `origen = 'motor'` (lo comprueba `guardar_corrida_mesa`; el humo lo prueba). |
| `gml_id` | `uuid` → `genero_mundo_linea(id)` `restrict` | no | índice `(corrida_id, gml_id)` |
| `tienda_id` | `uuid` → `tiendas(id)` `restrict` | no | Solo tiendas tipo Tienda (el CD nunca). |
| `tratamiento` | `text` `check in ('antigua','nueva')` | no | §5.1.2. Las aperturas (Benavides) **no** se guardan aquí: salen de Vector2 en vivo (§5.2). |
| `temporada` | `text` | sí | Del GML para el motor. |
| `historia` | `integer[]` `check (cardinality(historia) = 4)` | no | `h[2023..2026]`: `Y−3`, `Y−2`, `Y−1` y `Y` al corte; un elemento nulo = «—» (tienda cerrada todo ese año). |
| `real_corte` | `integer` | sí | `f26`: venta de `Y` de enero a `k'`. |
| `mismo_periodo_ant` | `integer` | sí | `l25`: venta de `Y−1` de enero a `k'`. |
| `ritmo`, `ritmo_siguiente` | `numeric(8,4)` | sí | `T_sg` del cierre y el ritmo de `Y+1` de su temporada, ya acotados. |
| `cierre` | `integer` `check >= 0` | sí | `c26`: cierre de `Y` propuesto. |
| `siguiente` | `integer` `check >= 0` | sí | `p27`: `Y+1` propuesto. |
| `venta_soles`, `costo` | `numeric(14,2)` | sí | `s26`, `costo26` de `Y` al corte (margen = `1 − costo ÷ venta`). |
| `avisos` | `text[] default '{}'` | no | `anualizada`, `tienda_nueva`, `ritmo_acotado`, `sin_dato`, `posible_quiebre`… |
| `created_at` | | no | |

Tamaño estimado (**sin verificar: lo confirma Q8**): ≈ 600 GML con venta × 10 tiendas ≈ 6 000 filas por corrida; se escribe en una sola llamada a `guardar_corrida_mesa` y se lee con `mesa_leer_corrida` (§2.3), nunca con un `select` plano (pasa las 1 000 filas de PostgREST, I14).

#### f2) `mesa_valores_prototipo` (solo inserción; una fila por corrida `prototipo` × lámina × tienda, B2)

El prototipo trae sus valores por **lámina × tienda** (`st`), no por GML: varias láminas tienen varios GML (las «Otras», dos de Hombre y una aprobada de Mujer; hecho verificado por la revisión). Inventar un reparto por GML para guardarlos en `mesa_valores_tienda` falsearía la foto; se guardan aparte.

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `corrida_id` | `uuid` → `mesa_corridas(id)` `restrict` | no | PK `(corrida_id, lamina_id, tienda_id)`. Solo corridas `origen = 'prototipo'` (lo comprueba `importar_mesa_prototipo`). |
| `lamina_id` | `text` → `laminas(id)` `restrict` | no | |
| `tienda_id` | `uuid` → `tiendas(id)` `restrict` | no | Solo tiendas tipo Tienda; las aperturas no (salen de la decisión: `d27.benavides`). |
| `historia` | `integer[]` `check (cardinality(historia) = 4)` | no | `h` del prototipo; nulo = «—». |
| `real_corte`, `mismo_periodo_ant`, `cierre`, `siguiente` | `integer` | sí | `f26`, `l25`, `c26`, `p27`. |
| `venta_soles` | `numeric(14,2)` | sí | `s26`. |
| `margen` | `numeric(6,4)` | sí | `mg` (el prototipo trae el margen, no el costo). |
| `created_at` | | no | |

Unas pocas miles de filas (láminas × tiendas), una sola vez. La pantalla de una lámina importada muestra estos valores mientras su aprobación vigente sea la importada (§4.4, I8).

#### g) `decisiones_lamina` (solo inserción; una fila por acto, versionada)

| Columna | Tipo | Nulo | Regla / por qué |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `lamina_id` | `text` → `laminas(id)` `restrict` | no | |
| `anio` | `integer` | no | Año en curso `Y`: la decisión fija el cierre de `Y` y el objetivo de `Y+1`. |
| `version` | `integer` `check >= 1` | no | Único `(lamina_id, anio, version)`; `max + 1` lo asigna la función comprobando la versión vista (§2.3). **La vigente es la de mayor versión** (S5). |
| `tipo` | `text` `check in ('ajustes','aprobacion','retiro')` | no | «Guardar ajustes», «Aprobar», «Retirar aprobación». |
| `origen` | `text` `check in ('mesa','prototipo','division')` | no | `prototipo`: importada (§5.11); `division`: E3 (§5.10). |
| `corrida_id` | `uuid` → `mesa_corridas(id)` `restrict` | no | La corrida de Claudio que se vio. |
| `proyeccion_id` | `uuid` → `proyecciones(id)` `restrict` | sí | La proyección de la que salió la columna Vector2 que se vio (nula si no había en trabajo). **No ata la decisión**: la misma aprobación se escribe en cualquier proyección en trabajo del año (§5.7). **Nula en las importadas**: el Vector2 del prototipo salió de otra proyección, que queda en `archivo_prototipo.proyeccion_referencia` de su corrida. |
| `gml_ids` | `uuid[]` | no | Composición de la lámina al decidir (para detectar `desactualizada`). |
| `tiendas` | `jsonb` | no | Solo ajustes: `{ "cierre": { tienda_id: entero }, "siguiente": { tienda_id: entero } }` (la apertura va en `siguiente`). Vacío = sin ajustes. En `retiro`, copia de la versión anterior (con `mix` y `eqmix`): retirar no pierde los ajustes (I3). |
| `mix` | `jsonb` | no | Solo agrupaciones fijadas: `{ agrupacion_marca_id: número con un decimal }`. |
| `eqmix` | `jsonb` | no | Solo grupos fijados: `{ lamina_grupos_gmle.id: número }`. |
| `d_cierre` | `jsonb` | sí | `d26`: `{ fuente: 'claudio'\|'vector2'\|'luis'\|'manual', valor }`. Obligatorio en `aprobacion`. |
| `d_siguiente` | `jsonb` | sí | `d27`: `{ fuente, tiendas, aperturas, valor }` con `valor = tiendas + aperturas` (Benavides siempre aparte). Obligatorio en `aprobacion`. |
| `foto` | `jsonb` | sí | Solo en `aprobacion` (`check ((tipo = 'aprobacion') = (foto is not null))`): lo que se escribirá y por qué, **fijo aunque cambie la corrida** [D2]: `{ vector: { cierre: { tienda_id: n }, siguiente: { tienda_id: n } }` (final por tienda, tiendas actuales y aperturas), `pesos_gml: { bloque: { gml_id: n } } \| null` (peso de cada GML en cada bloque de escritura, **por tienda** con la fórmula de §5.7 paso 2 (I5); aperturas, Vector2 de la apertura; nulo con un solo GML), `pesos_origen: 'claudio' \| 'vector2_al_importar' \| 'foto_anterior'`, `mix_efectivo` (las agrupaciones activas, suma 100), `mix_origen: 'mesa' \| 'prototipo'` (B1), `mix_normalizado: boolean` [D5], `mix_por_gml: { gml_id: { agrupacion_marca_id: pct } } \| null` (solo con varios GML y ninguna fijada [D6]; omite los ceros), `eqmix_efectivo`, `fuentes_vistas` (las cuatro cifras de cada año, con Benavides), `k_prima`, `huella_corrida` }. `check (pg_column_size(foto) <= 262144)` (subido de 128 a 256 KB al construir la 0044: 200 GML × 8 agrupaciones ≈ 135 KB): una «Otras» de 100 GML con `mix_por_gml` ocupa ≈ 45 KB en texto (se mide en el humo con una de 200 GML). |
| `nota` | `text` | sí | ≤ 1 000; obligatoria (≥ 10) con fuente `manual` y en `retiro`. |
| `perfil_id` (→ `perfiles` `set null`, índice), `usuario_nombre`, `rol` | | | `check (rol in ('admin','planner'))`. Ajustan, aprueban y retiran admin y planner (decisión 171). El rol sale de la sesión. |
| `fecha_origen` | `timestamptz` | sí | En `prototipo`, cuándo se aprobó o ajustó en el prototipo (spec §1: «quién, cuándo»): `at` en una `aprobacion`, `ajustado_at` en unos `ajustes`; `created_at` es el momento de la importación. |
| `huella_origen` | `text` | sí | sha-256 del documento del prototipo normalizado; único parcial `(lamina_id, anio, huella_origen) where huella_origen is not null`: reimportar no duplica. |
| `created_at` | `timestamptz default now()` | no | |

Restricciones: `aprobacion` ⇒ `d_cierre`, `d_siguiente` y `foto` no nulos; `retiro` ⇒ los tres nulos y nota ≥ 10; `d_siguiente.valor = tiendas + aperturas` lo comprueba la función (un `check` sobre `jsonb` anidado es frágil). Índices `(lamina_id, anio, version desc)`, `(corrida_id)`, `(proyeccion_id)`, `(perfil_id)`.

**Mapa a la spec §7.1:** `aprobado_por/aprobado_at` = `perfil_id`/`created_at` de la **aprobación vigente** (la última `aprobacion` sin un `retiro` posterior, §5.3); `ajustado_por/ajustado_at` = los de la última `ajustes`; `vigente` = mayor versión; `escrito_en_v2_at`/`escrito_lote` = la última línea de lámina de un lote `mesa` aplicado con esta decisión en la proyección mirada (§2.2).

### 2.2 Cambios en tablas existentes (aditivos; **todos en la `0045` de E2**)

La `0044` no toca ninguna tabla existente. Lo que sigue lo necesita solo la escritura y va con ella en la `0045` [D10]:

- **`proyeccion_lote_filas`** (`0031`, con `anterior` desde la `0042`): `objetivo text null` (catálogo en zod: `'fila_anio' | 'tienda' | 'lamina'`), `tienda_id uuid null → tiendas restrict` y **`decision_lamina_id uuid null → decisiones_lamina restrict`**, índice `(decision_lamina_id)`. Cada lote `mesa` lleva una **línea de lámina** por lámina tratada (`objetivo = 'lamina'`, claves sintéticas `fila_clave = 'lamina:<id>'`, `gm_clave = 'lamina'`, `anio = Y`, `resultado` = `escrita` · `adoptada` · `sin_cambios` · `omitida_manual_ajeno` · código de rechazo, `valor` = total de `Y+1` escrito), una por registro escrito (`objetivo = 'fila_anio'`) y una por total de tienda movido (`objetivo = 'tienda'`, `fila_clave = 'tienda:<tienda_id>'`, `gm_clave = 'tienda'`; el `tienda_id` y no el código, que es editable, S6). De ahí se deriva el estado de escritura (S5).
- **`proyeccion_lotes.tipo`** (catálogo zod, sin `check`, 07g §2.0) gana `mesa` y `revertir_mesa`; `deshace_lote_id` (`0042`) ya admite `revertir_mesa` (`tipo like 'revertir\_%'`). `fuente` de las líneas gana `mesa`. `resumen` de un lote `mesa` = forma de 07g más `{ mesa: { laminas: { resultado: n }, gml, registros, unidades_por_anio, manual_sobrescritas: { propias, ajenas }, totales_tienda } }`.
- **`tablero_proyeccion`** (`create or replace`, M14): clasifica «lote `mesa`» (clase nueva `mesa`) antes que «lote» de 07g, para que «Cómo se decidió» y el puente muestren «Mesa de decisión» aparte de «Aprobado en bloque» y de «Fijado a mano». La huella de M14 no cambia. **El TypeScript de M14 cambia en la misma entrega** (I16, hecho verificado): `ClaseDecision` (`src/lib/direccion/tipos-api.ts:282`), `CLASES` (`src/lib/direccion/tablero.ts:846`), el arreglo local `clases` de `alertaOrigenDecisiones` y su etiqueta; `mesa` queda **fuera** de `CLASES_SIN_CAMBIAR` (`src/lib/direccion/alertas.ts:323`): es una decisión humana, no un «aceptado sin cambiar», y no dispara la alerta de decisión masiva. El analizador de la salida del SQL acepta la clave nueva y, sin ella (una `0045` no aplicada), la toma como 0.

Ningún `check` existente cambia (en particular el de `origen` de `proyeccion_fila_anios`: lo escrito por la mesa es `origen = 'manual'` con `decision_lote_id`, como planeó 07h C7).

### 2.3 Funciones de la `0044` (E1) y la `0045` (E2)

| Función | Tipo | Qué hace |
|---|---|---|
| `mesa_venta_motor(p jsonb)` (E1) | `sql stable`, `work_mem = '16MB'` | `{ anio, k_prima, cubetas: [{ c, desde, hasta }] (≤ 16) }` → por tienda tipo Tienda × GML: unidades netas por cubeta, soles y costo de `Y` de enero a `k'`, stock de tiendas en `k'`; temporada de cada GML (agrupación de estacionalidad de la equivalencia con más unidades en `Y−2` e `Y−1`; empate por código) con `pct_minoritaria`; mapa `cargas` del mismo estado. Nunca `stock_valorizado`. Hereda el contrato de `plan_tienda_venta_motor` de 07h §2.3. Presupuesto: ≤ 3 s en frío, ≤ 800 KB. |
| `mesa_vector2(p jsonb)` (E1) | `sql stable` | `{ proyeccion_id, gml_ids \| null, puente: { desde, hasta } \| null }` → por GML: Σ vigente de `Y` y de `Y+1` partido en filas base y por tienda (`[tienda_id, bloque, subbloque, Σ]`), `q_sin_stock` (§11 P10), y por `(gml, equivalencia del nodo, agrupación)` la Σ de `meses` de `Y` entre `puente.desde` y `puente.hasta` (la venta proyectada de los meses sin publicar para el stock, §5.6); más `calculado_at` y `parametros.bloques`. Hereda `plan_tienda_vector2` de 07h. ≤ 300 ms, ≤ 150 KB. |
| `guardar_corrida_mesa(p jsonb)` (E1) | `plpgsql` | Candado de aviso de transacción por `('mesa_corrida', anio)`; si la `huella` es la de la **corrida vigente** → devuelve la vigente (`repetida`), sin ventana de tiempo (I10); si no, inserta la corrida (`origen = 'motor'`) y sus valores (`jsonb_to_recordset`, ≤ 12 000 filas) en una transacción. ≤ 2 s. |
| `mesa_leer_corrida(p jsonb)` (E1) | `sql stable` | `{ corrida_id, gml_ids \| null }` → los valores de la corrida en forma compacta (diccionarios de GML y tiendas y una tupla por valor), en un solo `jsonb` (I14: evita el límite de 1 000 filas). Para `prototipo`, los de `mesa_valores_prototipo` por lámina. El servidor la guarda en caché por `corrida_id` (inmutable). ≤ 400 ms, ≤ 700 KB (se mide al aplicar). |
| `mesa_estado_laminas(p jsonb)` (E1) | `sql stable` | `{ anio, lamina_ids \| null }` → por lámina: la última versión (versión, tipo, `tiendas`, `mix`, `eqmix`, `corrida_id`), la aprobación vigente (última `aprobacion` sin `retiro` posterior: versión, `d_cierre`, `d_siguiente`, `gml_ids`, autor, fecha, `corrida_id`) y si hay `ajustes` posteriores a ella. **Nunca devuelve `foto`** (la lee la lámina abierta y la escritura). Con `distinct on` y `not exists`; ≤ 200 ms. |
| `registrar_decision_lamina(p jsonb)` (E1) | `plpgsql` | Candado de aviso por `(lamina_id, anio)`; `version_vista` distinta de la máxima → `{ codigo: 'lamina_cambio', version }` (sin `raise`, patrón M14); comprueba `d_siguiente.valor = tiendas + aperturas` y las reglas de tipo; en `retiro` copia `tiendas`, `mix` y `eqmix` de la versión máxima (I3); inserta la versión `max + 1`. **Única escritura** de `decisiones_lamina` fuera del importador (prueba estática). |
| `importar_mesa_prototipo(p jsonb)` (E1) | `plpgsql` | Todo el importador en una transacción (§5.11): láminas que no existen, vínculos (con `rol` y `destino_gml_id` de los mal clasificados marcados), grupos (sin vínculos), `plan_luis`, la corrida `prototipo` con sus valores en `mesa_valores_prototipo` y las decisiones (versión `max + 1`, `huella_origen`). Devuelve conteos por tipo y lo omitido por motivo. Idempotente: la segunda pasada con el mismo archivo inserta 0 filas. |
| `aplicar_decision_mesa(p jsonb)` (**E2, `0045`**) | `plpgsql` | La escritura. Hermana de `aplicar_lote_proyeccion` y `devolver_cola_larga` (que no se tocan): §5.7, paso 7. Escribe lotes `mesa` y `revertir_mesa`. Códigos `MD001`–`MD012`. Se construye y se prueba con su llamador (`escritura.ts`), no antes (I13). |

### 2.4 Diagrama

```
venta_stock_vigente (meses publicados, solo tiendas) ─► mesa_venta_motor(cubetas) ─┐
tiendas ─► bloquesDeAnio (M7) ──────────────────────────────────────────────────────┼─► motor.ts (puro, ParametrosMotorMesa) ─► guardar_corrida_mesa ─► mesa_corridas + mesa_valores_tienda
proyección en trabajo del año ─► mesa_vector2 (Vector2, Benavides, venta puente) ──┘
datos.json + decisiones del prototipo ─(navegador)─► importar_mesa_prototipo ─► laminas · lamina_gml · lamina_grupos_gmle · plan_luis · corrida 'prototipo' + mesa_valores_prototipo · decisiones_lamina (v1)
venta_seguimiento (07i) ─► venta por agrupación (mix base) ┐
stock_flujo(k') + leerRegistrosCompras/ingresosPorFila con borradores (M8) ─► stock hoy · por llegar · detalle ┼─► GET /api/mesa/… ─► mesa
plan_luis · laminas ───────────────────────────────────────────────────────┘
   registrar_decision_lamina ─► decisiones_lamina (ajustes · aprobacion con foto · retiro)
E2 (0045): aprobación vigente + filas de la proyección ─► planLamina (bloques · GML · mix · piso · aplicarDecision/moverTotalTienda de M7)
   ─► aplicar_decision_mesa ─► proyeccion_fila_anios (manual + decision_lote_id) · proyeccion_tiendas · proyeccion_lotes 'mesa' + lote_filas (lámina, filas, tiendas; anterior)
   ─► cerrar (M7) ─► M8 lee la cerrada ─► flujo y compras
```

---

## 3. Contratos de API

Convenciones de M1 a 07i: `ok` / `errorConCodigo` / `errorConDetalle` / `leerCuerpo` de `src/lib/api/respuestas.ts`, `traducirErrorDb`, zod 4 `strictObject`, respuesta `{ data }` o `{ error, codigo }`. **Cada handler empieza con su guard** (prueba estática y `tests/api.guards.roles.test.ts`). Datos solo con `supabaseAdmin()` desde `src/lib/mesa/servicio.ts`; **`src/lib/mesa/consultas.ts` es el único archivo que nombra** las tablas y funciones de §2.1 y §2.3 (prueba estática). La query string se lee con `leerConsultaDireccion` (un parámetro repetido da `400`). Errores: `401` · `403` · `400` · `404` · `409` (regla) · `413` · `503 lectura_lenta` (semáforo de la decisión 147, compartido con M14 y 07i) · `500` sin detalles.

**Se reutiliza sin modificar:** de `src/lib/proyeccion/`: `bloquesDeAnio`, `repartirEntero`, `leerFilasConAnios`, `calculoEnCurso`, `vigenteDe`, `aplicarDecision`, `restaurarDecision`, `moverTotalTienda`, `payloadAnioDecision`, `motivoRechazoDecision`; de `src/lib/flujo/`: `leerStockFlujo` + el reparto de `stock.ts`, `leerConfiguracion`, y `leerRegistrosCompras` (`src/lib/flujo/consultas.ts`) e `ingresosPorFila` (`src/lib/flujo/ingresos.ts`) con los **dos** cambios aditivos de §3.6; de `src/lib/compras/`: `pendientesPorEntrega` y `lineaDeTiempo` (`src/lib/compras/agrupadores/hitos.ts`, 08b-1b); de `src/lib/arbol/`: `normalizarNombre`, `resolverGml` y `leerTodo` (`src/lib/arbol/consultas.ts`, lecturas paginadas de más de 1 000 filas); de 07i: la función `venta_seguimiento` (`0043`, aplicada) y la elección de la proyección en trabajo del año (07i §5.8); de M14: el semáforo y `leerConsultaDireccion`. La mesa **no** necesita «la proyección que usa Compras» de M14 (es interna de `src/lib/direccion/servicio.ts`): su destino es siempre una proyección en trabajo. El número de OC, el embarque y los hitos de cada compra del detalle de llegadas los lee `src/lib/mesa/consultas.ts` por ids (`leerRegistrosCompras` no los trae).

**Año de la mesa (I12).** Todas las rutas de lectura aceptan `?anio=` (por defecto, el año de `k'`) y lo devuelven; el cuerpo de ajustar, aprobar y retirar lleva `anio`. Si `anio` no es el año de `k'` de hoy, la mesa de ese año es **de solo lectura**: ajustar, aprobar, retirar y recalcular responden `409 anio_solo_lectura` («La mesa de {Y} quedó cerrada al publicarse enero de {Y+1}: solo se puede consultar y escribir lo aprobado»); escribir lo aprobado (E2) sigue permitido mientras haya una proyección en trabajo de ese año.

### 3.1 Rutas de E1 (`0.22.0 · M7 k`)

| Ruta | Método | Guard | Entrada | Respuesta y errores |
|---|---|---|---|---|
| `/api/mesa/opciones` | GET | `requirePlanner` | `?anio=` | `OpcionesMesaApi`: `anio` (`Y`), `anios` (los que tienen corridas o decisiones), `solo_lectura`, `k_prima`, corrida vigente o `null` con `mes_nuevo: true`, últimas corridas del año, proyecciones en trabajo del año (la más reciente primero = destino por defecto), grupos de pantalla con sus mundos, `parametros_vigentes` (los de la corrida vigente o, sin ella, los de defecto), `version_motor`, `puede_cambiar_parametros` y `puede_sobrescribir_ajeno` (admin), avisos globales (`gml_sin_lamina`, `compras_infantil_sin_subgenero`, `mes_nuevo`, `cargas_cambiaron` si la `huella_cargas` de la vigente ya no es la de hoy, `sin_corrida_motor`). |
| `/api/mesa/corridas` | POST | `requirePlanner`; **`requireAdmin` si los parámetros difieren de `parametros_vigentes`** [D8] | `corridaSchema` | `201 CorridaApi` (o `200` con `repetida: true` si la huella es la de la vigente). `403 parametros_solo_admin`; `409 mes_faltante` (falta un mes publicado entre enero de `Y−1` y `k'`), `ventana_incompleta` (`k'` < `mes_inicio_ritmo`), `sin_venta`, `calculo_en_curso` (otra corrida en los últimos 60 s), `anio_solo_lectura`, `503 lectura_lenta`. |
| `/api/mesa` | GET | `requirePlanner` | `?anio=&grupo=hombre\|mujer\|infantil&estado=todas\|pendientes\|aprobadas\|con_luis&mundo=&q=&proyeccion=` | `MesaApi` (§3.3): KPIs del grupo y lista ordenada (§4.3). `404 proyeccion_no_encontrada`, `409 proyeccion_no_editable` (si se pidió una que no está en trabajo; el Vector2 de una cerrada se consulta en Proyección). |
| `/api/mesa/laminas/[id]` | GET | `requirePlanner` | `?anio=&proyeccion=&comparar=vigente` | `LaminaDetalleApi` (§3.3): tiendas, cifras de cada fuente, agrupaciones con stock, llegadas **y su detalle** (la ventana flotante no hace otra petición: así su total es por construcción la cifra de la celda), grupos de GMLE (solo lectura en E1), versión vigente y estado. Con aprobación vigente, la tabla por tienda y el mix salen de la **foto** y de su corrida (I8); `comparar=vigente` añade la columna de la corrida vigente. `404 lamina_no_encontrada`. |
| `/api/mesa/laminas/[id]/ajustes` | POST | `requirePlanner` | `ajustesSchema` | `201` con la lámina recalculada. Con `modo = 'reaprobar'` sobre una aprobada: nueva versión `aprobacion` con las mismas fuentes y totales recalculados (§5.3). `400 mix_invalido`, `valor_invalido`; `409 lamina_cambio` (trae la versión actual), `sin_corrida`, `tienda_no_editable` (cierre de una apertura; tienda fuera de los bloques), `anio_solo_lectura`. |
| `/api/mesa/laminas/[id]/aprobar` | POST | `requirePlanner` | `aprobarSchema` | `201`. `400 fuente_requerida` («Elige de dónde sale la cifra de {Y} y la de {Y+1}»), `valor_manual_requerido`, `nota_requerida`, `mix_invalido`, `apertura_requerida` (sin Vector2 de la apertura y sin cifra escrita, I7); `409 fuentes_cambiaron` (con las actuales), `luis_no_elegible` (su grupo abarca varias láminas), `lamina_cambio`, `sin_corrida`, `anio_solo_lectura`. |
| `/api/mesa/laminas/[id]/retirar` | POST | `requirePlanner` | `{ anio, version_vista, nota }` | `201` (la versión `retiro` copia tiendas, mix y eqmix de la anterior). `409 sin_aprobacion` (no hay aprobación vigente), `lamina_cambio`, `anio_solo_lectura`. |
| `/api/mesa/laminas/[id]/versiones` | GET | `requirePlanner` | `?anio=` | Las versiones de la lámina (más reciente primero) con quién, rol, cuándo, tipo, fuentes, totales y qué cambió respecto de la anterior; y las escrituras (lote, proyección, resultado). |
| `/api/mesa/laminas/[id]` | PATCH | `requirePlanner` (`activo`: `requireAdmin`) | `{ nota?, orden?, activo? }` | Cambiar la composición es E3. |
| `/api/mesa/estado` | GET | `requirePlanner` | `?anio=&grupo=` | `{ versiones: { [lamina_id]: n }, corrida_id, k_prima }` para refrescar al volver a la pestaña (≤ 100 ms). |
| `/api/mesa/exportar` | GET | `requirePlanner` | `?anio=&grupo=&proyeccion=` | Todas las láminas del grupo (o todas) con tiendas, agrupaciones, stock, llegadas y GMLE para el Excel del navegador (≤ 1,5 MB). |
| `/api/mesa/importar/previsualizar` | POST | **`requireAdmin`** | `importarSchema` con `simular: true` | `VistaPreviaImportacionApi` (§3.3): láminas nuevas / iguales / cambiadas / no resueltas, «Otras» parciales (con sus GML no resueltos), GML con mundo vacío, mal clasificados propuestos, GML resueltos por lámina, grupos de GMLE (por definir), Luis, decisiones a importar / ya importadas / huérfanas / con versiones posteriores en Vector2 / con mix normalizado, usuarios del prototipo (`por ∪ ajustado_por`) sin perfil asignado, descuadres, `huella_previa`. Sin escribir. |
| `/api/mesa/importar` | POST | **`requireAdmin`** | `importarSchema` con `simular: false` y `huella_previa` | `201` con conteos (o `200 repetida` si no hay nada nuevo). `409 vista_previa_distinta`, `usuarios_sin_perfil`, `destino_invalido` (un mal clasificado con destino fuera de su lámina). Las decisiones importadas llevan `proyeccion_id = null` (§5.11). |

### 3.2 Rutas de E2 (`0.22.1`) y E3 (`0.22.2`)

| Ruta | Método | Guard | Entrada | Respuesta y errores |
|---|---|---|---|---|
| `/api/mesa/escritura/simular` | POST | `requirePlanner` | `simularEscrituraSchema` | `PlanEscrituraApi` (§3.3): por lámina, su clase (`nueva`, `cambiada` con qué cambió, `sin_cambios`, `adoptable`, `deriva`, `rechazada`), filas a escribir por año y bloque con antes y después (y los años o bloques que no se escriben por [D7]), conflictos con lo fijado a mano agrupados por persona (propias / ajenas), avisos (`mix_sin_fila`, `menor_que_vendido`, `bloques_distintos`, `cambios_sin_aprobar`, `pesos_redistribuidos`), rechazos (`lamina_por_resolver`, `vector2_cambio`, `sin_filas`, `bloques_distintos`), totales de tienda que se mueven y **las tandas** (≤ 300 registros, nunca parten un GML); `huella_simulacion`. La validación «no cambió nada» (§5.8) va siempre incluida para **todas** las láminas ya escritas en esa proyección. |
| `/api/mesa/escritura` | POST | `requirePlanner`; **`requireAdmin` si alguna lámina trae `sobrescribir_manual = 'todas'` con filas ajenas** | `escribirSchema` | Una petición por tanda con su `lote_id` y el mismo `confirmacion_id` → `201` (o `200 repetido`). `409 proyeccion_no_editable`, `calculo_en_curso`, `proyeccion_desactualizada`, `datos_cambiaron` (recalculada desde la simulación), `simulacion_distinta`, `decision_no_vigente`, `manual_ajeno_sin_confirmar`, `filas_cambiaron` (cambió el número de filas esperado de un GML), `cambio_concurrente`, `lote_ajeno`, `conflicto_reintentar`. `403 manual_ajeno_requiere_admin`. |
| `/api/mesa/escritura/adoptar` | POST | `requirePlanner` | `adoptarSchema` | `201`: lote `mesa` solo con líneas de lámina `adoptada` (ningún registro cambia). `409 no_adoptable` (alguna lámina ya no da 0 filas distintas), `simulacion_distinta`, `proyeccion_no_editable`. |
| `/api/mesa/escrituras` | GET | `requirePlanner` | `?proyeccion=` | Lotes `mesa` y `revertir_mesa` de la proyección con su resumen. |
| `/api/mesa/lotes/[loteId]/deshacer` | POST | `requirePlanner` | `{ lote_id: uuid (nuevo), confirmacion_id, simular }` | Lote `revertir_mesa` del lote entero con `restaurarDecision` sobre lo que sigue con ese `decision_lote_id` (lo cambiado después queda `cambiada_despues`). `409 no_revertible`, `proyeccion_no_editable`, `conflicto_reintentar`. |
| `/api/mesa/laminas/[id]/dividir` (E3) | POST | `requirePlanner` | `dividirSchema` | `simular` → vista previa de las láminas nuevas con sus tiendas repartidas y el cuadre por GML con lo escrito; si no → `201`. `409 gml_no_cubiertos`, `lamina_cambio`, `cuadre_imposible`. |
| `/api/mesa/laminas/[id]/composicion` (E3) | PATCH | `requirePlanner` | `{ version_composicion_vista, agregar: [{ gml_id, rol, destino_gml_id? }], quitar: uuid[] }` | `200` con `aviso: 'aprobacion_desactualizada'` si tenía aprobación. `409 gml_en_otra_lamina`, `genero_distinto`, `destino_invalido`. |
| `/api/mesa/laminas/[id]/grupos-gmle` (E3) | GET · PUT | `requirePlanner` | PUT: `{ version_vista, grupos: [{ id?, grupo, equivalencia_ids, es_resto, descripcion? }] (1..12) }` | `409 equivalencia_repetida`, `equivalencia_ajena`, `dos_restos`. |

### 3.3 Esquemas y tipos (`src/lib/mesa/esquemas.ts`, `src/lib/mesa/tipos-api.ts`, autocontenido)

```ts
const uuid = z.uuid();                                                 // zod 4 (^4.6.6), como el resto del repo
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80);
const entero = z.int().min(0).max(MAX_TOTAL);                         // MAX_TOTAL de M7
const pct = z.number().min(0).max(100);                               // el servidor redondea a 0,1
export const FUENTES = ["claudio", "vector2", "luis", "manual"] as const;

const ajustesTiendas = z.strictObject({
  cierre: z.record(uuid, entero.nullable()),                           // null = vuelve a la propuesta
  siguiente: z.record(uuid, entero.nullable()),                        // incluye la apertura (Benavides)
}).refine((t) => Object.keys(t.cierre).length + Object.keys(t.siguiente).length <= 60);

const anio = z.int().min(2024).max(2100);                             // debe ser el año de k' de hoy (si no, 409 anio_solo_lectura)
export const ajustesSchema = z.strictObject({
  anio, version_vista: z.int().min(0), corrida_id: uuid, proyeccion_id: uuid.nullable(),
  tiendas: ajustesTiendas, mix: z.record(uuid, pct.nullable()), eqmix: z.record(uuid, pct.nullable()).optional(),
  nota: z.string().trim().max(1000).nullable(), modo: z.enum(["borrador", "reaprobar"]).default("borrador"),
});

const decisionAnio = z.strictObject({ fuente: z.enum(FUENTES), valor_manual: entero.nullable() });   // valor_manual: tiendas actuales
const visto = z.strictObject({ claudio: entero.nullable(), vector2: entero.nullable(), luis: entero.nullable() });
export const aprobarSchema = z.strictObject({
  anio, version_vista: z.int().min(0), corrida_id: uuid, proyeccion_id: uuid.nullable(),
  tiendas: ajustesTiendas, mix: z.record(uuid, pct.nullable()), eqmix: z.record(uuid, pct.nullable()).optional(),
  cierre: decisionAnio, siguiente: decisionAnio,
  visto: z.strictObject({ cierre: visto, siguiente: visto, aperturas: z.record(uuid, entero.nullable()) }),   // null = sin Vector2 (I7)
  nota: z.string().trim().max(1000).nullable(),
}).superRefine(/* manual ⇒ valor_manual y nota ≥ 10 */);
export const retirarSchema = z.strictObject({ anio, version_vista: z.int().min(0), nota: z.string().trim().min(10).max(1000) });

export const corridaSchema = z.strictObject({ anio, parametros: parametrosMotorSchema.partial().optional() });   // distintos de los vigentes ⇒ solo admin [D8]

export const simularEscrituraSchema = z.strictObject({
  proyeccion_id: uuid, laminas: z.union([z.literal("pendientes"), z.array(slug).min(1).max(250)]),
});
export const escribirSchema = z.strictObject({
  confirmacion_id: uuid, lote_id: uuid, proyeccion_id: uuid, huella_simulacion: z.string().length(64),
  laminas: z.array(z.strictObject({ lamina_id: slug, decision_id: uuid, sobrescribir_manual: z.enum(["no", "propias", "todas"]) })).min(1).max(60),
  gml_ids: z.array(uuid).min(1).max(200),                               // los GML de esta tanda (enteros)
  confirmo: z.literal(true), nota: z.string().trim().max(300).nullable(),
});
export const adoptarSchema = z.strictObject({
  confirmacion_id: uuid, lote_id: uuid, proyeccion_id: uuid, huella_simulacion: z.string().length(64),
  laminas: z.array(z.strictObject({ lamina_id: slug, decision_id: uuid })).min(1).max(250),
});

// Importador: el navegador lee el JSON y manda solo lo tipado. sk y skd del prototipo NO se importan (se recalculan en vivo);
// ag SÍ: es la base con que el prototipo calculó el mix de lo aprobado (B1) y solo la usa fotoDePrototipo.
const tiendaPrototipo = z.strictObject({ l25: z.int().nullable(), h: z.array(z.int().nullable()).length(4), f26: z.int().nullable(),
  c26: z.int().nullable(), p27: z.int().nullable(), s26: z.number().nullable(), mg: z.number().nullable().optional() });
export const laminaPrototipo = z.strictObject({
  id: slug, gen: z.enum(["HOMBRE", "MUJER", "INFANTIL"]), title: z.string().min(1).max(80), mundo: z.string().max(80),
  gmls: z.array(z.string().min(1).max(160)).min(1).max(200), note: z.string().max(300).nullable(),
  luis: z.strictObject({ p25: z.int().nullable(), pytd: z.int().nullable(), p26: z.int().nullable(), p27: z.int().nullable() }).nullable(),
  v2: z.strictObject({ d26: z.int(), d27: z.int(), d512: z.int(), q26: z.int() }),          // solo para comparar en la vista previa
  st: z.record(z.string().max(10), tiendaPrototipo),
  ag: z.record(z.string().max(60), z.tuple([z.int(), z.int(), z.int()])),                     // venta por agrupación (3 años) que vio el prototipo
  eq: z.strictObject({ titulo: z.string().max(80), rows: z.record(z.string().max(60), z.array(z.int()).length(3)),
                       det: z.record(z.string().max(60), z.string().max(300)) }).nullable(),   // det es texto libre, no equivalencias (I2)
});
// Los documentos del prototipo NO traen id (I1, hecho verificado): normalizarDecision lo toma del nombre del archivo
// («h-urbano-polos.json» → «h-urbano-polos») y lo valida con slug antes de mandarlo.
export const decisionPrototipo = z.strictObject({
  id: slug, tiendas: z.strictObject({ c26: z.record(z.string(), z.int().min(0)), p27: z.record(z.string(), z.int().min(0)) }),
  mix: z.record(z.string(), pct).optional(), eqmix: z.record(z.string(), pct).optional(),
  d26: z.strictObject({ src: z.enum(FUENTES), val: z.int().min(0) }).optional(),
  d27: z.strictObject({ src: z.enum(FUENTES), tiendas: z.int().min(0), benavides: z.int().min(0), val: z.int().min(0) }).optional(),
  nota: z.string().max(1000).optional(), por: z.string().max(64).optional(), at: z.iso.datetime({ offset: true }).optional(),
  ajustado_por: z.string().max(64).optional(), ajustado_at: z.iso.datetime({ offset: true }).optional(), nota_split: z.string().max(300).optional(),
  gen: z.string().optional(), titulo: z.string().optional(), mundo: z.string().optional(),
});
export const importarSchema = z.strictObject({
  simular: z.boolean(), huella_previa: z.string().length(64).optional(),
  archivo: z.strictObject({ nombre: z.string().min(1).max(200), huella: z.string().length(64) }),
  meta: z.strictObject({ corte: z.iso.date(), stores: z.array(z.tuple([z.string().max(10), z.string().max(80)])).max(20) }),
  laminas: z.array(laminaPrototipo).min(1).max(400), decisiones: z.array(decisionPrototipo).max(400),
  usuarios: z.array(z.strictObject({ por: z.string().max(64), perfil_id: uuid })).max(20),   // cubre por ∪ ajustado_por
  mundo_vacio_id: uuid.nullable(),                                       // a qué mundo va el «mundo vacío» del prototipo (B3); null = no resueltos
  mal_clasificados: z.array(z.strictObject({ lamina_id: slug, gml: z.string().max(160), destino_gml: z.string().max(160) })).max(20),   // B5
});
```

Tipos principales (`tipos-api.ts`):

```ts
export type Fuente = "claudio" | "vector2" | "luis" | "manual";
export type GrupoPantalla = "hombre" | "mujer" | "infantil";
export type EstadoLamina = "pendiente" | "con_ajustes" | "aprobada" | "aprobada_con_cambios" | "desactualizada";
export type EstadoEscritura = "sin_escribir" | "escrita" | "adoptada" | "escrita_otra_version" | "deriva" | "sin_proyeccion";

export type CifrasAnioApi = {            // tiendas actuales, SIEMPRE sin aperturas
  claudio: number | null; claudio_sin_ajustes: number | null; vector2: number | null;
  luis: number | null; luis_nota: "grupo_de_varias" | "no_consta_aperturas" | "incluye_aperturas_restadas" | null;
  base_pct: number | null; base_pct_anterior: number | null;   // Y: 2025 real; Y+1: cierre Claudio y 2025 real
  aprobado: number | null; fuente_aprobada: Fuente | null };
export type AperturaApi = { tienda_id: string; codigo: string; nombre: string; abre: string | null;
  vector2: number | null; ajustado: number | null; final: number | null; aprobado: number | null };

export type LaminaResumenApi = {
  id: string; titulo: string; grupo: GrupoPantalla; genero: string; mundo: string | null; es_otras: boolean;
  cierre: CifrasAnioApi; siguiente: CifrasAnioApi; aperturas: AperturaApi[];
  orden_volumen: number;                 // aprobado tiendas si hay, si no Claudio tiendas con ajustes
  estado: EstadoLamina; escritura: EstadoEscritura; version: number; tiene_luis: boolean; avisos: AvisoMesa[] };

export type TiendaLaminaApi = { tienda_id: string; codigo: string; nombre: string; tratamiento_y: "antigua" | "nueva";
  historia: (number | null)[]; vs_mismo_periodo: number | null; margen: number | null;
  cierre: { propuesto: number | null; ajustado: number | null; final: number | null };
  siguiente: { propuesto: number | null; ajustado: number | null; final: number | null; vs_cierre: number | null; vs_anterior: number | null };
  avisos: AvisoMesa[] };

export type LineaLlegadaApi = { periodo: string; por_ingresar: boolean; compra_numero: string; numero_oc: string | null;
  embarque: string | null; marca: string | null; gml: string | null; estado: EstadoLogistico; unidades: number };
export type EstadoLogistico = "almacen_sin_ingresar" | "aduana" | "transito" | "por_embarcar" | "estimado";
export type AgrupacionLaminaApi = { agrupacion_marca_id: string; nombre: string;          // las activas, siempre
  venta: [number, number, number]; pct: [number | null, number | null, number | null]; pp: number | null;
  mix_base: number; mix: number; fijada: boolean; unidades_siguiente: number;
  origen_mix: "foto" | "vivo";           // con aprobación vigente, mix y u de la foto (I8); mix_base queda como referencia en vivo
  stock_hoy: number; llegadas_dic: number; llegadas_siguiente: number; cobertura: number | "inf" | null;
  detalle: { dic: LineaLlegadaApi[]; siguiente: LineaLlegadaApi[] } };

export type LaminaDetalleApi = LaminaResumenApi & {
  gml: { id: string; nombre: string; rol: "propio" | "mal_clasificado"; temporada_motor: string | null }[];
  tiendas: TiendaLaminaApi[]; totales: { actuales: { cierre: number; siguiente: number }; aperturas: number; total: { cierre: number; siguiente: number } };
  agrupaciones: AgrupacionLaminaApi[]; total_vigente_siguiente: { valor: number; rotulo: string };   // base del mix (§5.5)
  venta_por_gml: { gml_id: string; agrupaciones: Record<string, [number, number, number]> }[] | null;   // solo con varios GML [D6]
  stock: { k_prima: string; hoy: string; puente: string[]; aviso_infantil: boolean };
  grupos_gmle: { id: string; grupo: string; descripcion: string | null; por_definir: boolean;
                 venta: [number, number, number] | null; mix: number | null; fijada: boolean }[] | null;   // E1: venta null (I2)
  luis: { grupo: string; laminas_del_grupo: string[]; real_anterior: number | null; real_ytd: number | null; cierre: number | null; siguiente: number | null;
          elegible: boolean; incluye_aperturas: "si" | "no" | "desconocido"; archivo: string } | null;
  decision: { version: number; tipo: "ajustes" | "aprobacion" | "retiro"; por: string; rol: string; at: string; fecha_origen: string | null; nota: string | null;
              tiendas: Record<"cierre" | "siguiente", Record<string, number>>; mix: Record<string, number>; eqmix: Record<string, number> } | null;
  aprobacion_vigente: { version: number; por: string; at: string; cierre: { fuente: Fuente; valor: number };
              siguiente: { fuente: Fuente; tiendas: number; aperturas: number; valor: number } } | null;
  corrida: { id: string; k_prima: string; origen: "motor" | "prototipo"; parametros: ParametrosMotorMesa | null; vigente: boolean; de_la_foto: boolean };
  comparacion: { corrida_id: string; tiendas: { tienda_id: string; cierre: number | null; siguiente: number | null }[] } | null;   // ?comparar=vigente
  como_se_proyecta: string[]; puede_editar: boolean };

export type MesaApi = { kpis: { aprobadas: number; total: number;
    siguiente: { claudio: [number, number]; vector2: [number, number]; aprobado: [number, number] } };  // [tiendas actuales, Benavides]
  laminas: LaminaResumenApi[]; corrida: { id: string; k_prima: string; vigente: boolean } | null;
  proyeccion: { id: string; nombre: string; calculado_at: string } | null };

export type AvisoMesa = { codigo: CodigoAvisoMesa; texto: string; nivel: "info" | "atencion" };
export type CodigoAvisoMesa = "anualizada" | "tienda_nueva" | "ritmo_acotado" | "sin_dato" | "crecimiento_alto" | "posible_quiebre"
  | "temporadas_mezcladas" | "sin_temporada" | "mundos_mezclados" | "gml_inactivo" | "luis_grupo" | "luis_no_consta_aperturas"
  | "corrida_anterior" | "ajustes_de_otra_corrida" | "aperturas_cambiaron" | "compras_infantil_sin_subgenero" | "mix_no_suma"
  | "otras_gml_grande" | "lamina_chica" | "bloques_distintos" | "mix_normalizado" | "cargas_cambiaron" | "pesos_de_vector2"
  | "tienda_cierra" | "historia_incompleta" | "grupo_gmle_por_definir" | "lamina_por_resolver" | "cambios_sin_aprobar" | "sin_corrida_motor";

export type PlanEscrituraApi = { proyeccion: { id: string; calculado_at: string };
  laminas: { id: string; titulo: string; clase: "nueva" | "cambiada" | "sin_cambios" | "adoptable" | "deriva" | "rechazada";
    cambios: ("total_cierre" | "total_siguiente" | "aperturas" | "mix" | "tiendas" | "composicion")[];
    filas: { anio: number; bloque: string; antes: number; despues: number; registros: number }[];
    manual: { propias: number; ajenas: { persona: string; filas: number; unidades: number }[] };
    avisos: AvisoEscritura[]; rechazo: CodigoRechazoMesa | null }[];
  tandas: { gml_ids: string[]; laminas: string[]; registros: number }[];
  totales: { registros: number; laminas_a_escribir: number; adoptables: number; deriva: number };
  huella_simulacion: string };

export type VistaPreviaImportacionApi = {
  laminas: { nuevas: number; iguales: number; cambiadas: { id: string; que: string[] }[]; no_resueltas: { id: string; motivo: string; gml: string[] }[];
             otras: { id: string; gml_resueltos: number; gml_no_resueltos: string[] }[];   // B3: se crean con lo resuelto
             mundos_mezclados: string[]; mundo_vacio: { nombre: string; lamina: string }[];
             mal_clasificados_propuestos: { lamina_id: string; gml: string; destino_gml: string }[] };   // B5
  grupos_gmle: { lamina: string; grupo: string; descripcion: string | null }[];   // todos «por definir» (I2)
  luis: { nuevos: number; iguales: number; cambiados: number };
  decisiones: { a_importar: number; ya_importadas: number; huerfanas: { id: string; motivo: string }[];
                con_versiones_posteriores: string[]; descuadres: { id: string; anio: "cierre" | "siguiente"; aprobado: number; foto: number }[];
                mix_normalizado: { id: string; suma_fijadas: number }[] };   // [D5]
  usuarios: { por: string; decisiones: number; perfil_id: string | null }[];
  corrida_prototipo: { corte: string; laminas: number; valores: number; ya_existe: boolean };
  huella_previa: string };
```

### 3.4 Qué hace el servidor al aprobar (y al guardar ajustes)

1. Guard, zod, perfil, nombre y rol de la sesión (nunca del cuerpo). `anio` distinto del año de `k'` de hoy → `409 anio_solo_lectura`.
2. Lee la lámina, su composición activa, la corrida pedida (debe ser una corrida `motor` activa del año: la vigente, la de la última versión o la de la aprobación vigente; **la `prototipo` no vale**, porque la `0044` no la admite en ajustes ni aprobaciones: una importada se ajusta o aprueba con la vigente, que la pantalla recibe en `corrida_guardado`; si no, `409 sin_corrida` con la vigente en `corrida_id`, y el mensaje «Claudio cambió de corrida mientras mirabas…» cuando sí hay vigente; corregido en E1a, decisión 199), Vector2 de la proyección pedida (si hay), el plan de Luis y la venta por agrupación (por GML si la lámina tiene varios).
3. **Recalcula las cifras de cada año con `cifrasLamina`** (el mismo código que la pantalla) y las compara con `visto`; si difieren → `409 fuentes_cambiaron`.
4. Cada apertura necesita una cifra: la ajustada o la de Vector2; si no hay ninguna (sin proyección en trabajo o sin filas de la apertura), `400 apertura_requerida` (I7: nunca se aprueba un 0 implícito). Un 0 escrito a mano es válido.
5. Calcula `d_cierre`, `d_siguiente` (tiendas + aperturas por separado), el mix efectivo (`mixEfectivo`, debe sumar 100 ± 0,05; con varios GML y sin fijadas, además `mixPorGml` [D6]) y la `foto` (`fotoAprobacion`, §3.6). Una importada se reaprueba con la corrida vigente de Claudio (paso 2), así que la foto nueva lleva los pesos de esa corrida (el diseño copiaba los de la foto anterior; cambió en E1a, decisión 199).
6. Llama a `registrar_decision_lamina` con la `version_vista`; traduce `lamina_cambio`.

### 3.5 Errores con su mensaje (los que ve el usuario)

| Código | HTTP | Mensaje |
|---|---|---|
| `fuente_requerida` | 400 | «Elige de dónde sale la cifra de {Y} y la de {Y+1}.» |
| `apertura_requerida` | 400 | «Escribe la cifra de {apertura} {Y+1}: no hay Vector2 de donde tomarla.» |
| `anio_solo_lectura` | 409 | «La mesa de {Y} quedó cerrada al publicarse enero de {Y+1}: solo se puede consultar y escribir lo aprobado.» |
| `parametros_solo_admin` | 403 | «Solo un admin puede recalcular Claudio con otros parámetros. Puedes recalcular con los vigentes.» |
| `valor_manual_requerido` · `nota_requerida` | 400 | «Escribe la otra cifra.» · «Con otra cifra (o al retirar) la nota es obligatoria: al menos 10 caracteres.» |
| `mix_invalido` | 400 | «El mix suma {s} %: debe sumar 100 %. Las agrupaciones que fijaste suman {f} %.» |
| `lamina_cambio` | 409 | «{nombre} guardó esta lámina a las {hora}. Recarga para ver sus cambios (perderás los tuyos).» |
| `fuentes_cambiaron` | 409 | «Las cifras cambiaron mientras mirabas (otra corrida de Claudio o un cambio en Vector2). Revisa y vuelve a aprobar.» |
| `luis_no_elegible` | 409 | «Luis planifica esta lámina junto con {otras}: su cifra es referencia del grupo, no se puede elegir.» |
| `sin_corrida` | 409 | «No hay corrida de Claudio para el último mes publicado: pulsa “Recalcular Claudio”.» |
| `manual_ajeno_requiere_admin` | 403 | «{n} filas de esta lámina las fijó a mano {personas}. Solo un admin puede sobrescribirlas; puedes escribir las demás láminas.» |
| `filas_cambiaron` · `cambio_concurrente` · `datos_cambiaron` | 409 | «La proyección cambió desde la vista previa ({qué}). No se escribió nada: vuelve a simular.» |
| `no_adoptable` | 409 | «{lámina} ya no coincide con lo aprobado ({n} filas distintas): escríbela en vez de adoptarla.» |
| `lamina_por_resolver` (rechazo, E2) | — | «{lámina} mezcla GML de dos mundos sin resolver: divídela o marca el GML mal clasificado antes de escribirla.» |
| `vector2_cambio` (rechazo, E2) | — | «Vector2 de {lámina} cambió desde que se aprobó con fuente Vector2: vuelve a aprobarla.» |

Ningún mensaje lleva años ni nombres de tienda fijos: `{Y}`, `{Y+1}` y `{apertura}` (código y nombre de la apertura de los bloques) se rellenan al armar el texto; lo mismo en la pantalla y en el Excel.

### 3.6 Funciones puras en `src/lib/mesa/` (firmas)

```ts
// motor.ts — §5.1; sin reloj ni base. VERSION_MOTOR = 1.
export const VERSION_MOTOR = 1;
export const PARAMETROS_MOTOR_DEFECTO: ParametrosMotorMesa;
export function cubetasDe(anio: number, kPrima: number, p: ParametrosMotorMesa): Cubeta[];
export function correrMotor(e: { anio: number; kPrima: number; cubetas: VentaCubetas; bloques: BloquesMotor;
  temporadas: Map<string, TemporadaGml>; corrInvM6: number | null }, p: ParametrosMotorMesa):
  { valores: ValorTienda[]; corrInv: { valor: number; fuente: "motor" | "m6" | "manual" }; avisos: Map<string, CodigoAvisoMesa[]> };
export function ritmoEncogido(a: { propio26: number; propio25: number; red: number; k: number; min: number; max: number }): { ritmo: number; acotado: boolean };

// laminas.ts
export function grupoPantallaDe(codigoGenero: string): GrupoPantalla | null;     // H→hombre, M→mujer, subgéneros infantiles→infantil; OTROS→null
export function coberturaLaminas(vinculos: readonly { lamina_id: string; gml_id: string; activo: boolean }[], gmlConVenta: ReadonlySet<string>):
  { sinLamina: string[]; enDos: string[] };                                         // R12
export function ordenarLista(l: readonly LaminaResumenApi[]): LaminaResumenApi[];  // volumen desc, Otras al final, luego título, id

// fuentes.ts — mismo código en navegador y servidor
export function valorTienda(propuestos: ReadonlyMap<string, number | null>, ajustes: Readonly<Record<string, number>>, tiendaId: string): number | null;
export function cifrasLamina(a: { valores: readonly ValorTienda[]; ajustes: AjustesLamina; vector2: Vector2Lamina | null;
  luis: LuisLamina | null; aperturas: readonly AperturaVector2[]; tiendasActuales: TiendasPorAnio }):
  { cierre: CifrasAnioApi; siguiente: CifrasAnioApi; aperturas: AperturaApi[] };
export function totalVigenteSiguiente(a: { aprobacion: AprobacionVigente | null; fuenteMarcada: Fuente; cifras: ReturnType<typeof cifrasLamina>; manual: number | null }):
  { valor: number; rotulo: string };                                                // §5.5: base del mix

// mix.ts — §5.5 (siempre las agrupaciones ACTIVAS de agrupaciones_marca, sin un número fijo)
export function mixBase(venta: ReadonlyMap<string, [number, number, number]>, agrupaciones: readonly string[]): Map<string, number>;
export function mixEfectivo(base: ReadonlyMap<string, number>, fijadas: Readonly<Record<string, number>>): { mix: Map<string, number>; suma: number; valido: boolean };
export function mixPorGml(ventaPorGml: ReadonlyMap<string, ReadonlyMap<string, [number, number, number]>>, agrupaciones: readonly string[],
  fijadas: Readonly<Record<string, number>>): Map<string, Map<string, number>> | null;    // [D6]: null si hay fijadas o un solo GML
export function mixPrototipo(ag: ReadonlyMap<string, [number, number, number]>, fijadas: Readonly<Record<string, number>>):
  { mix: Map<string, number>; normalizado: boolean };                                      // B1: la regla de logica.js (÷ suma)
export function unidadesPorMix(total: number, mix: ReadonlyMap<string, number>): Map<string, number>;   // enteros, mayor resto, suma = total
export function unidadesPorMixLamina(totalesGml: ReadonlyMap<string, number>, mixes: ReadonlyMap<string, ReadonlyMap<string, number>>): Map<string, number>;   // Σ por GML

// stock.ts — §5.6
export function mesesPuente(kPrima: string, hoy: string): string[];               // k'+1 … mes(hoy)−1
export function stockHoy(a: { stockKPrima: number; recepcionesPuente: number; ventaPuente: number }): number;   // max(0, …)
export function llegadasDe(candidatas: readonly CandidataLlegada[], anio: number): { dic: LineaLlegadaApi[]; siguiente: LineaLlegadaApi[]; totalDic: number; totalSiguiente: number };
export function estadoLogistico(a: { estadoCompra: EstadoCompra; hitos: readonly HitoConfirmado[] }): EstadoLogistico;
export function cobertura(stock: number, llegadas: number, unidadesSiguiente: number): number | "inf" | null;

// decisiones.ts — §5.3
export function estadoLamina(versiones: readonly VersionDecision[], composicionActual: readonly string[]): EstadoLamina;
export function aprobacionVigente(versiones: readonly VersionDecision[]): VersionDecision | null;   // última aprobacion SIN retiro posterior (I3)
export function pesosGml(a: { bloques: BloquesEscritura; finalPorTienda: ReadonlyMap<string, number>;
  claudioPorGmlTienda: ReadonlyMap<string, ReadonlyMap<string, number>>; aperturasPorGml: ReadonlyMap<string, number> }): Record<string, Record<string, number>>;   // §5.7 paso 2 (I5)
export function fotoAprobacion(a: { valores: readonly ValorTienda[]; ajustes: AjustesLamina; aperturas: readonly AperturaVector2[];
  bloques: BloquesEscritura; mixEfectivo: ReadonlyMap<string, number>; mixPorGml: ReadonlyMap<string, ReadonlyMap<string, number>> | null;
  pesosAnteriores: PesosGml | null;                                     // con la corrida prototipo (sin Claudio por GML)
  eqmixEfectivo: ReadonlyMap<string, number> | null;
  fuentes: { cierre: CifrasAnioApi; siguiente: CifrasAnioApi }; corrida: { k_prima: string; huella: string } }): FotoDecision;
export function diferenciasEntreVersiones(a: VersionDecision, b: VersionDecision): ("total_cierre" | "total_siguiente" | "aperturas" | "mix" | "tiendas" | "composicion")[];

// escritura.ts — E2, §5.7
export function destinoPorBloque(foto: FotoDecision, aprob: AprobacionVigente, bloques: BloquesEscritura): Map<BloqueEscritura, number>;   // vector escalado al aprobado
export function bloquesAEscribir(a: { aprob: AprobacionVigente; destino: ReadonlyMap<BloqueEscritura, number>;
  vigentePorBloqueGml: ReadonlyMap<BloqueEscritura, ReadonlyMap<string, number>> }): { escribir: Set<BloqueEscritura>; sinCambios: Set<BloqueEscritura>; rechazo: "vector2_cambio" | null };   // [D7]
export function repartirEntreGml(total: number, pesos: ReadonlyMap<string, number>, respaldo: ReadonlyMap<string, number>,
  activos: ReadonlySet<string>, malClasificados: ReadonlyMap<string, string>): Map<string, number>;   // redistribuye inactivos; mal clasificado → destino
export function repartirPorMix(total: number, filas: readonly FilaEscritura[], mix: ReadonlyMap<string, number>): { valores: Map<string, number>; avisos: AvisoEscritura[] };
export function repartirAnioEnCurso(total: number, filas: readonly FilaEscritura[]): { valores: Map<string, number>; avisos: AvisoEscritura[] };   // piso vendido
export function planLamina(a: { lamina: LaminaEscritura; aprob: AprobacionVigente; foto: FotoDecision; filas: readonly FilaModelo[];
  tiendas: ContextoTiendas; ctx: ContextoModelo; actorId: string }): PlanLamina;  // usa aplicarDecision y moverTotalTienda de M7
export function diffConVigente(plan: PlanLamina, tolerancia?: number): { distintas: RegistroDiff[]; iguales: number };   // tolerancia ±1 por fila
export function clasificarManual(registros: readonly RegistroDiff[], actorId: string, autoresAprobacion: ReadonlySet<string>):
  { propias: RegistroDiff[]; mesaCopiada: RegistroDiff[]; ajenas: Map<string, RegistroDiff[]> };   // I9
export function armarTandas(planes: readonly PlanLamina[], max?: number): Tanda[];   // ≤ 300 registros, nunca parte un GML; un GML > max va solo
export function huellaSimulacion(p: PlanEscrituraApi): string;

// dividir.ts — E3, §5.10
export function dividirLamina(a: { origen: FotoDecision | null; ajustes: AjustesLamina; valores: readonly ValorTienda[];
  aperturasPorGml: ReadonlyMap<string, number>; nuevas: readonly { id: string; gml_ids: string[] }[]; escritoPorGml: ReadonlyMap<string, { cierre: number; siguiente: number }> | null }):
  { laminas: { id: string; tiendas: AjustesLamina; cierre: number; siguiente: number; aperturas: number }[]; ajustesCuadre: string[] };

// importar.ts — §5.11 (normalizar en el navegador, resolver en el servidor)
export function normalizarPrototipo(json: unknown): { meta: MetaPrototipo; laminas: LaminaPrototipo[] } | { error: string };
export function normalizarDecision(nombreArchivo: string, json: unknown): DecisionPrototipo | { error: string };   // id = nombre sin «.json» (I1)
export function leerNombreGml(nombre: string, grupo: "HOMBRE" | "MUJER" | "INFANTIL"): { subgenero: string | null; mundo: string; linea: string };   // «MUNDO · LINEA» o «SUBGÉNERO · MUNDO · LINEA»; mundo puede venir vacío
export function esOtras(l: Pick<LaminaPrototipo, "id" | "title">): boolean;          // id con el segmento «otras» o título que empieza por «Otras» (normalizado)
export function resolverPrototipo(a: { laminas: readonly LaminaPrototipo[]; decisiones: readonly DecisionPrototipo[]; catalogo: CatalogoArbol;
  tiendas: readonly TiendaMaestro[]; agrupaciones: readonly AgrupacionMarca[]; existentes: EstadoImportado; usuarios: ReadonlyMap<string, string> }): PlanImportacion;
export function fotoDePrototipo(l: LaminaPrototipo, d: DecisionPrototipo, ids: IdsResueltos, pesosVector2: PesosGml | null): FotoDecision;   // B1, B2
```

**Dos cambios fuera de `src/lib/mesa/` (E1), aditivos y sin cambio de comportamiento para M8** (B4, hecho verificado: `leerRegistrosCompras` filtra `.in("estado", ["confirmada","recibida"])` en `src/lib/flujo/consultas.ts:184-193`, así que pasar `estados` solo a `ingresosPorFila` no basta):
1. `leerRegistrosCompras(db, opciones?: { estados?: readonly EstadoCompra[] })` de `src/lib/flujo/consultas.ts`: por defecto `["confirmada", "recibida"]` (lo de hoy). El flujo sigue llamándola sin opciones.
2. `EntradaIngresos` de `src/lib/flujo/ingresos.ts` gana `estados?: readonly EstadoCompra[]` (por defecto `ESTADOS_QUE_CUENTAN`).

La mesa llama a las dos con `["borrador", "confirmada", "recibida"]` para que los borradores entren como «estimado» (spec §6.2). Pruebas: el flujo de M8 da lo mismo que antes (pruebas de M8 intactas y una nueva que compara el resultado con y sin el parámetro por defecto), y la base falsa de la mesa **atraviesa `leerRegistrosCompras`** (el falso respeta el filtro `.in`), para que una prueba falle si los borradores no se leen.

---

## 4. Pantallas

### 4.1 Dónde vive y quién la ve

- **`/planificacion/mesa`**, ítem **«Mesa de decisión anual»** en Planificación (roles `PLANIFICACION`). En E1 va primero de la sección; en E2 encabeza el grupo «Decidir» de la opción B (§4.8). El comprador no la ve y la página lo redirige (decisión 113).
- **`/administracion/mesa-importar`**, ítem **«Importar mesa (prototipo)»** en Administración (solo admin).
- Año, grupo, filtros, búsqueda, lámina y proyección en la URL (`?anio=&grupo=&estado=&mundo=&q=&lamina=&proyeccion=`), para compartir un enlace a una lámina; sin `anio`, el año de `k'`.
- Kit de Vector2 (D14 de 07h: no la marca del prototipo): `Card`, `DataTable`, `Chips`, `ChipFiltro`, `Tabs`, `Modal`, `DialogoConfirmar`, `Alert`, `Badge`, `EmptyState`, `Switch`; gráfico con `src/lib/curvas/grafico.ts`; formato `es-PE`; hook `use-mesa.ts` (patrón `useColeccion`). Usable en 390 px.

| Rol | Mesa | Escritura (E2) | Importador |
|---|---|---|---|
| admin | ver, recalcular Claudio **con otros parámetros** [D8], ajustar, aprobar, retirar | escribir, adoptar, deshacer; **sobrescribir cifras fijadas a mano por otras personas** [D4] | sí |
| planner | ver, recalcular Claudio con los parámetros vigentes, ajustar, aprobar, retirar (decisión 171) | escribir, adoptar, deshacer; sobrescribe solo sus propias cifras fijadas a mano | no (el ítem no aparece; la API da `403`) |
| comprador | nada | nada | nada |

### 4.2 Barra superior (spec §5.1)

- Segmento **Hombre · Mujer · Infantil**, selector de **año** (solo si hay más de uno con corridas o decisiones; el anterior con `Badge` «solo lectura») y, a la derecha, **KPIs del grupo**: «Aprobadas *n* / *total*»; «{Y+1} Claudio · tiendas + {apertura}» (dos números); «{Y+1} Vector2 · tiendas + {apertura}»; «{Y+1} aprobado · tiendas + {apertura}». Botón **«Descargar Excel»**. En esta sección, «2026», «2027» y «Benavides» de los ejemplos son `{Y}`, `{Y+1}` y el nombre de la apertura: la pantalla nunca los fija.
- Línea de contexto: «Claudio con venta hasta *nov-26* (corrida del *fecha*, motor v1) · Vector2: *nombre de la proyección* (calculada el *fecha*)» con selector de proyección si hay más de una en trabajo del año.
- `Alert` ámbar, sin bloquear, cuando corresponde: **«Hay un mes nuevo publicado (dic-26): recalcular Claudio»** con el botón **«Recalcular Claudio»** (lo aprobado no cambia [D2]; las pendientes sí); «*N* GML con venta no están en ninguna lámina» con enlace a la pestaña Láminas; «No hay proyección en trabajo del año: la columna Vector2 sale “—”, cada apertura necesita su cifra escrita y no se puede escribir»; **«Se volvió a publicar *mes*: recalcular Claudio»** (`cargas_cambiaron`, I11).
- **Estado vacío** (sin ninguna corrida `motor` del año; puede haber solo la `prototipo`): `EmptyState` «Todavía no hay una corrida de Claudio con la venta de Vector2» con **«Recalcular Claudio»**; las láminas importadas se pueden consultar con la corrida del prototipo (rotulada «Claudio del prototipo, corte *fecha*») y las pendientes muestran Claudio «—».
- Pestañas: **Mesa** · **Láminas** (catálogo, cobertura y avisos de §5.4; editar composición es E3) · **Corridas** (corte, parámetros, huella, quién, totales por grupo, origen; «Repetir con los mismos parámetros»; «Recalcular con otros parámetros» solo para el admin [D8]; la `prototipo` al lado para comparar).

### 4.3 Columna izquierda: lista (spec §5.2)

- Filtros: estado (Todas · Pendientes · Aprobadas · Con Luis), mundo (desplegable con los mundos de las láminas del grupo; una lámina tiene un solo mundo), búsqueda por texto (título, mundo, nombres de GML).
- **Orden: de mayor a menor 2027 proyectado** de tiendas actuales (aprobado si existe; si no, Claudio con ajustes); «Otras líneas menores» al final; empate por título y por id (`ordenarLista`).
- Cada ítem: título, mundo, «2027 tiendas: C *x* · V *y* · L *z*» (L solo si hay Luis), chip **Pendiente / Aprobada** en texto (con «con cambios» o «desactualizada» si aplica) y, desde E2, `Badge` «Escrita» / «Adoptada» / «Escrita otra versión».
- En 390 px la lista es la primera vista; al elegir una lámina se abre a pantalla completa con «Volver».

### 4.4 La lámina

1. **Cabecera:** grupo · mundo · título; los GML incluidos (con `Badge` «mal clasificado» en E3) y su temporada del motor; la nota; avisos (§5.12). Botones **«Anterior»** y **«Siguiente pendiente»** (recorre la lista filtrada).
2. **Bloque de decisión, dos columnas** (spec §5.3):
   - **Cierre 2026:** radios **Claudio** (suma de tiendas con ajustes) · **Vector2** · **Luis** · **Otra cifra** (campo), cada una con barra y **% frente a 2025 real**. Por defecto marcada la fuente aprobada o, si no hay, Claudio.
   - **2027 · tiendas actuales:** las mismas cuatro, **Vector2 sin Benavides**, con **% frente al cierre 2026 de Claudio** y debajo **% frente a 2025 real**. Luis deshabilitado con «referencia del grupo» si su grupo abarca varias láminas (la cifra del grupo va en la nota) y con «no consta si trae Benavides» si `incluye_aperturas = desconocido`.
   - **Benavides 2027, caja aparte:** el valor final (ajustado o el de Vector2 de hoy) y «Vector2 propone *x* · se ajusta en la tabla».
   - Sin Vector2 de una apertura, su caja pide la cifra («Escribe la cifra de {apertura}: no hay Vector2») y «Aprobar» queda deshabilitado hasta escribirla (I7).
   - **Nota** (≤ 1 000) y **«Aprobar lámina»**; debajo, «Aprobada por *nombre* (*rol*) el *fecha*» o «Sin aprobar todavía»; en importadas, «aprobada en el prototipo el *fecha*, importada el *fecha*». Enlaces «Retirar aprobación» y «Versiones».
3. **Tabla por tienda** (spec §5.4): Tienda · 2023 · 2024 · 2025 · 2026 al corte · vs 2025 (mismo periodo; «nueva» para la tienda nueva) · Margen 2026 · **Cierre 2026** (editable) · **2027** (editable) · 27 vs 26 · 27 vs 25. Filas: tiendas actuales; **Total tiendas actuales** (el «vs 2025» sin la tienda nueva, con asterisco); **Benavides (R512) · abre *fecha*** (2027 editable, 2026 «—»); **Total con Benavides**. Celda cambiada con fondo y el texto «ajustado» para lectores de pantalla; **vacía = vuelve a la propuesta**; validación «Escribe un número entero de 0 en adelante». Botones **«Volver a la propuesta»** y **«Guardar ajustes»** (con la lámina aprobada abre el diálogo de §5.3). **Con aprobación vigente** (I8), «propuesto» es el de la corrida de la foto (en una importada, la del prototipo) y la cabecera de la tabla lo dice («Claudio de la corrida de *mes*»); el conmutador **«Comparar con la corrida vigente»** añade una columna gris con el Claudio vigente por tienda, sin cambiar nada. Una tienda de `C(Y+1)` (cierra el año siguiente) aparece aparte, en gris, con «cierra el *fecha* · Vector2 *x*», sin sumar en tiendas actuales ni ser editable (§5.1.2). Todo se recalcula en el navegador al escribir (totales, %, la opción Claudio y el reparto por agrupación). En 390 px: columna Tienda fija, celdas de 44 px, `inputMode="numeric"`.
4. **Gráfico por tienda:** barras 2025 / cierre 2026 / 2027 por tienda y Benavides solo 2027 (spec §5.4), con los ajustes en vivo.
5. **Por agrupación de marca** (spec §5.5), **todas las agrupaciones activas siempre** (hoy cinco): Agrupación · 2024 · % · 2025 · % · 2026 ene–*k'* · % · pp 26 vs 25 · **Mix 2027 %** (editable, un decimal; fijada en azul; vacía = se ajusta sola) · 2027 u · Stock hoy (est.) · Por llegar a dic · Por llegar 2027 en adelante · Cobertura (meses de venta 2027). Fila Total con la suma del mix (en rojo si no es 100 %). Debajo: «2027 u = *rótulo de la base* × mix 2027» (§5.5) y la explicación de stock y llegadas con las fechas reales del cálculo. Botón **«Volver al mix 2026»**. **Con aprobación vigente** (I8), «Mix 2027 %» y «2027 u» son los de la foto (`origen_mix = 'foto'`, rótulo «aprobado el *fecha*») y una columna gris **«Mix base hoy»** muestra la base en vivo como referencia; al editar algo se pasa a «en vivo» hasta guardar. En una lámina de varios GML sin fijadas [D6], la nota dice «cada GML se reparte con su propia composición» y las 2027 u por agrupación son la suma por GML (`unidadesPorMixLamina`). En una importada con `mix_normalizado`, el aviso «Las fijadas sumaban *s* %: se normalizaron como en el prototipo». En Infantil, el aviso «Las compras infantiles aún no tienen subgénero en Vector2: no aparecen llegadas» en vez de ceros.
6. **Ventana flotante de «por llegar»** (spec §5.7): al pasar el mouse, tocar o enfocar con teclado una cifra de llegadas > 0 se abre un panel con las líneas de compra: Llega (mes; los pasados marcados «por ingresar») · Compra / OC · Embarque · Marca (y GML si la lámina tiene varios) · Estado (`almacen_sin_ingresar` «En almacén, sin ingresar», `aduana`, `transito` «En tránsito», `por_embarcar`, `estimado` «Estimado (borrador)») · Unidades; fila Total. En la fila Total de la tabla, las líneas de todas las agrupaciones con su agrupación. Clic fija el panel; Esc o clic fuera lo cierra; `role="dialog"` con foco atrapado cuando está fijo. **El total del panel es la cifra de la celda** (salen de la misma lista, R18).
7. **Por grupo de GMLE** (spec §5.6), solo en láminas con grupos: en E1, tabla de lectura con **grupo, descripción, mix guardado y 2027 u** (sin venta por grupo: los grupos importados están «por definir», I2) y el texto «Los grupos se definen y se editan en 0.22.2»; en E3, venta por equivalencia, mix editable con la misma regla y «Volver al mix 2026».
8. **«Cómo proyecta Claudio»** (desplegable): §5.1 en palabras con las fechas de la corrida («ritmo de julio a noviembre de 2026 frente a julio a noviembre de 2025…»), los parámetros usados y, si la corrida no es la del último mes, «esta lámina se aprobó con la corrida de *mes*».

Salir con ajustes sin guardar pide confirmar.

### 4.5 Refresco y concurrencia

Sin tiempo real (decisión 163 de 07h, que pasa a esta ficha): al volver a la pestaña, `GET /api/mesa/estado`; si cambió la versión de una lámina, se recarga la lista y, si es la abierta y no hay cambios sin guardar, también la lámina; si los hay, `Alert` con el texto de `lamina_cambio`. Guardar o aprobar con una versión vieja → `409 lamina_cambio`.

### 4.6 Importador del prototipo (admin, `/administracion/mesa-importar`)

1. **Archivos:** `datos.json` del prototipo y los documentos de decisiones con un selector de **varios `.json`** (sin `.zip`: el repo no tiene lector de zip y no se añade una dependencia para unas decenas de archivos, I1), leídos en el navegador; se muestran nombre, tamaño y huella. El id de cada decisión es el **nombre del archivo** sin «.json» (los documentos no traen id); un nombre que no es un slug válido se lista y se omite. Nada se sube crudo: el navegador normaliza con `normalizarPrototipo` y `normalizarDecision` y manda solo lo tipado (`importarSchema`).
2. **Usuarios del prototipo:** una fila por identificador distinto de **`por` o `ajustado_por`** (hay documentos que solo traen `ajustado_por`) con cuántas decisiones lleva y un selector de perfil (admin o planner activos). Sin asignar no se puede importar (`usuarios_sin_perfil`).
3. **Mundo vacío** (B3): si algún GML del prototipo viene sin mundo («SUBGÉNERO ·  · LINEA»), un selector «El mundo vacío del prototipo es…» con los mundos activos (defecto: ninguno; el coordinador lo elige con la consulta QA). Sin elegir, esos GML quedan no resueltos.
4. **Mal clasificados** (B5): una tabla con los GML de cada lámina cuyo mundo no es el de la lámina, con la casilla «mal clasificado» y el GML destino (un GML de la misma lámina y otro mundo). La vista previa **propone** marcar el GML cuyo mundo no coincide con el del título en una lámina de un solo mundo por título (la de pijamas RI de Mujer, [D9]); el admin confirma o desmarca. Un marcado deja de contar como «varios mundos».
5. **Vista previa** (`/previsualizar`): tarjetas con láminas nuevas / iguales / cambiadas (qué cambió) / no resueltas (con los GML que no se encontraron en el árbol y el motivo), **«Otras» que se crean con parte de sus GML** (con la lista de los no resueltos, que si tienen venta caerán en «sin lámina»), GML con mundo vacío, láminas con varios mundos (se importan con aviso `mundos_mezclados`, a dividir en E3; no se podrán escribir hasta resolverlas), mal clasificados marcados, grupos de GMLE (nombre y descripción; quedan «por definir»), plan de Luis, decisiones a importar / ya importadas / huérfanas (lámina inexistente en el archivo, p. ej. de antes de una división) / con versiones posteriores hechas en Vector2 (no se tocan) / **con mix normalizado** [D5], descuadres entre lo aprobado y la foto, y la corrida `prototipo` (corte, filas, ya existe o no).
6. **«Importar»** (con la casilla «Revisé la vista previa»): `201` con los conteos; repetir con los mismos archivos responde «No había nada nuevo que importar».

### 4.7 Escritura en la proyección (E2)

- En la lámina aprobada: **«Escribir en Vector2»** (y «Adoptar» si ya coincide, §5.9). En la barra: **«Escribir todas las aprobadas pendientes»**.
- **Vista previa** (`/escritura/simular`), en este orden:
  1. **«No cambió nada»** (§5.8): «*N* láminas ya escritas · *0* filas distintas» en verde; si alguna da filas distintas, tabla «Deriva» con lámina, filas, quién las cambió y cuándo (no se reescriben salvo que se marquen).
  2. **Láminas nuevas** y **láminas cambiadas** (con qué cambió: total 2026, total 2027, Benavides, mix, tiendas) con el antes y el después por año y bloque (tiendas actuales y Benavides por separado) y las filas a escribir.
  3. **Adoptables:** «*N* láminas ya están escritas a mano igual que lo aprobado (±1 u por fila)» con «Adoptar todas».
  4. **Cifras fijadas a mano**, una caja por lámina con conflicto: «*n* filas tuyas» (se sobrescriben con la confirmación general) y «*m* filas de *persona* (*u* unidades) · *k* de *otra*»; casilla «Sobrescribir las *m* filas de *personas*» **solo visible al admin** [D4]; para el planner, esa lámina queda «omitida: tiene cifras fijadas por otra persona» y el resto sigue.
  5. Avisos (`mix_sin_fila`, `menor_que_vendido`, `cambios_sin_aprobar` —«se escribe la aprobación del *fecha*; los ajustes guardados después no están aprobados»—, `pesos_redistribuidos`), años o bloques que no se escriben por [D7] («{Y}: fuente Vector2 sin cambios, no se toca») y rechazos con su texto (`lamina_por_resolver`, `vector2_cambio`, `sin_filas`).
  6. Casilla **«Revisé el antes y el después»** y **«Escribir»** → tandas con barra de progreso; si una falla, la lista de láminas pendientes y «Reintentar lo pendiente».
- Después: el resumen escrito por la base, «El flujo y las compras cambian cuando cierres esta proyección en Proyección» con enlace, e **Historial de escrituras** con «Deshacer» por lote.

### 4.8 Menú de la opción B (E2) [D1]

`src/lib/nav.ts`: la sección «Planificación» se parte en tres secciones con el mismo rol `PLANIFICACION` y títulos **«Planificación · Decidir»** (Mesa de decisión anual, Seguimiento mensual, Aprobación de dirección), **«Planificación · Proyección en detalle»** (Proyección de unidades, Crecimiento por GM, Marcas al barrer por GML) y **«Planificación · Datos»** (Carga de venta y stock, Curvas de estacionalidad). Ninguna ruta cambia, `puedeVerRuta` sigue autorizando lo mismo y el orden de secciones fijado por Javier (Inicio, Compras, Planificación, Maestros, Administración) se respeta. Inicio gana dos accesos directos: «Mesa de decisión: *n* pendientes» y el aviso de seguimiento de 07i.

### 4.9 E3

- **Dividir** (desde la cabecera de la lámina, admin y planner): elegir cómo se reparten los GML en láminas nuevas (título, mundo, id sugerido), vista previa con las tiendas repartidas, los totales que se conservan y el cuadre por GML con lo escrito, confirmar.
- **Composición** (pestaña Láminas): agregar un GML sin lámina, quitar uno, marcar uno como **mal clasificado** con su GML destino (con la nota «Las compras se reclasifican en Compras; el maestro se corrige en Árbol de producto»).
- **Grupos de GMLE:** editor de grupos (nombre, equivalencias de los GML de la lámina, «resto»), y el mix por grupo editable en la lámina.

---

## 5. Reglas de negocio

### 5.1 Motor «Claudio» por tienda (`src/lib/mesa/motor.ts`, puro, `VERSION_MOTOR = 1`)

Es el motor de 07h §5.1 (instrucciones de Javier del 2026-11-16, generalizadas a año `Y` y corte) con **una simplificación** por [D3]: el corte es siempre el **último día de `k'`** (último mes publicado en M5), así que el peso del mes del corte es `α = 1`, no hay carga parcial (`real(Y) = A`, la venta de M5 de enero a `k'`) y desaparecen `X`, `carga_menor_que_v2`, `sin_carga` y `venta_posterior_rara`. Todo lo demás de 07h §5.1.2 a §5.1.7 vale tal cual, con los nombres de la spec §4.1 entre paréntesis. **Las fórmulas de la spec §4.1 vienen resumidas**: los puntos que dependen de `como-se-construyo-mesa-decision-gml-2027.md` §3 y de `engine.py` están en §11 («Pendiente de Cowork») y **cada uno es una perilla de `ParametrosMotorMesa`** (§5.1.4), de modo que ajustar el motor a lo que entregue Cowork es cambiar un parámetro o una variante en código y subir `VERSION_MOTOR`, **nunca una migración**.

#### 5.1.1 Ventanas con corte de fin de mes (`m = k'`, `i = mes_inicio_ritmo`)

| Spec / 07h | Con corte de fin de mes |
|---|---|
| `real26` (`f26`), venta de `Y` al corte | `A = Σ_{1..m} v_{Y}` |
| `mp25` (`l25`), mismo periodo de `Y−1` | `Σ_{1..m} v_{Y−1}` |
| `W26` | `Σ_{i..m} v_{Y}` (hoy: jul–nov) |
| `W25` | `Σ_{i..m} v_{Y−1}` |
| `resto25` | `Σ_{m+1..12} v_{Y−1}` (hoy: dic); con `m = 12`, 0 y el cierre es el real |
| `y25` | `Σ_{1..12} v_{Y−1}` |
| Verano `H26` / `H25` | `Σ_{meses_verano} v_{Y}` / `v_{Y−1}` (ene–jun) |
| Invierno `I26` / `I25` | `A` / `mp25` (ene–corte) |
| Ventana corta de la tienda nueva `C26` / `C25` | últimos `meses_ventana_corta` (2) meses hasta `m`: de `Y` en la tienda / de `Y−1` en la red |

**Cubetas** que pide el servidor a `mesa_venta_motor` (12): `y23`, `y24`, `y25`; de `Y−1`: `H25`, `W25`, `R25` (`m+1..12`), `I25`, `C25`; de `Y`: `H26`, `W26`, `C26`, `A`. **Requisitos:** `k' ≥ i` y `k' ≥ max(meses_verano)` (`409 ventana_incompleta`); sin meses publicados faltantes entre **enero de `Y−1`** y `k'` (`mes_faltante`): las fórmulas solo usan `Y−1` e `Y`. Si faltan meses de `Y−3` o `Y−2`, esos años de la historia salen «—» en todas las tiendas y la corrida lleva el aviso global `historia_incompleta` (no es error).

#### 5.1.2 Tiendas por bloques de M7 (07h §5.1.3 sin cambios)

`bloquesDeAnio(tiendas, Z)` para `Z ∈ {Y, Y+1}`: **antiguas** = `M(Y)` (año anterior completo); **nueva** = en `M(Z) ∪ N(Z).nuevas_anterior` y no en `M(Y)` (hoy R511: nueva en 2026 y misma en 2027); **aperturas** = `N(Z).aperturas` (hoy R512 en 2027, siempre aparte: el motor no la proyecta, sale de Vector2 en vivo, §5.2); **cierres** `C(Z)`: una tienda que cierra en `Y` tiene `cierre(Y) = real(Y)` (sin resto: no venderá el resto del año) y no está en las tiendas actuales de `Y+1`; una que cierra en `Y+1` no suma en tiendas actuales de `Y+1`, se muestra aparte con lo vigente de Vector2 (`tienda_cierra`) y **la mesa no escribe sus filas** (quedan como están). Hoy no hay ninguna (comprobar con Q3); el caso queda cubierto por una prueba. El CD y lo que no es tipo Tienda nunca entran. Las sumas de red usan solo las antiguas. Bloques de la corrida distintos de los de la proyección → aviso `bloques_distintos` y la escritura de esa lámina se rechaza hasta recalcular una u otra.

#### 5.1.3 Fórmulas (07h §5.1.4 a §5.1.6; supuestos marcados con su perilla)

```
T_temp = Σ_{g∈temp} Σ_antiguas W26 ÷ Σ Σ W25          (spec: TS)    ámbito: ts_ambito ('red' | 'genero')          [P2 de Cowork]
T_g    = (Σ_antiguas W26 + K·T_temp) ÷ (Σ_antiguas W25 + K)        K = 500
T_sg   = (W26 + k·T_g) ÷ (W25 + k)                                  k = 150;   ritmo_min ≤ T_sg ≤ ritmo_max (0,25 – 6)
cierre(Y) = real(Y) + resto25 × T_sg                                 (c26; siempre ≥ real)
Y+1, todo el año:  p27 = y25 × T_sg
Y+1, verano:       p27 = y25 × T27_H   (encogido igual sobre H26/H25)
Y+1, invierno:     p27 = y25 × T27_I ÷ corr_inv   (encogido sobre I26/I25; spec: «÷ NL_inv»)   corr_inv.fuente: 'motor' | 'm6' | 'manual'   [P4]
Anualizar (ventana de Y−1 de su temporada < umbral_anualizar = 100 u):  p27 = B26 ÷ peso   (invierno además ÷ corr_inv)
   peso = Σ_antiguas B25 ÷ Σ_antiguas y25 del ámbito peso_anualizar ('red_gml' | 'red_temporada')                [P3]
Tienda nueva sin año comparable (R511):  R_temp = Σ_{g∈temp} Σ_antiguas resto25 ÷ Σ_{g∈temp} Σ_antiguas C25      (ámbito: ts_ambito, como T_temp)
                                         R_g = (Σ_antiguas resto25 + K_resto·R_temp) ÷ (Σ_antiguas C25 + K_resto),  K_resto = 300
   cierre(Y) = real(Y) + C26 × R_g ;  p27 = B26 ÷ peso (la anualización con su propia venta reciente)          [P6]
```

Redondeo una sola vez por GML × tienda × año (mitades hacia arriba); toda suma de lámina, tienda o grupo es suma de enteros. «—» y no 0: un elemento de `historia` es nulo si la tienda no estuvo abierta ningún día de ese año; un 0 es dato. Orden determinista (GML, código de tienda): misma entrada, misma salida.

#### 5.1.4 Parámetros (`ParametrosMotorMesa`, en `mesa_corridas.parametros`; zod con rangos)

| Parámetro | Defecto | Rango / variantes | Pregunta de Cowork (§11) |
|---|---|---|---|
| `K`, `k`, `K_resto` | 500 · 150 · 300 | `0 < x ≤ 100 000` | P1 |
| `ritmo_min`, `ritmo_max` | 0,25 · 6 | `0,01 ≤ min < max ≤ 20` | P1 |
| `mes_inicio_ritmo` | 7 | 1 – `k'` | P1 (ventana `W`) |
| `ts_ambito` | `'red'` | `'red'` (todas las tiendas antiguas y GML de la temporada) · `'genero'` | P2 |
| `umbral_anualizar` | 100 | 0 – 100 000 | P3 |
| `ventana_anualizar` | `'temporada'` | `'temporada'` (W, H o I) · `'anual'` (`y25`) | P3 |
| `peso_anualizar` | `'red_gml'` | `'red_gml'` · `'red_temporada'` | P3 |
| `anualizar_cierre` | `false` | `true` aplica la anualización también al cierre | P3 |
| `meses_verano` | `[1, 6]` | dentro de 1 – `k'` | P5 |
| `corr_inv` | `{ fuente: 'motor' }` | `'motor'` (ritmo de red de invierno ÷ todo el año en ene–corte) · `'m6'` (factor de M6 de `Y`) · `'manual'` (0,30 – 1,50) | P4 |
| `corr_inv_en_cierre` | `false` | `true` divide también el resto del cierre | P4 |
| `meses_ventana_corta` | 2 | 1 – 4 | P6 |
| `ritmo_nueva` | `'resto_red'` | `'resto_red'` (R_g de arriba) · `'ritmo_red'` (`T_g` sobre su ventana corta) | P6 |
| `redondeo` | `'mitad_arriba'` | `'mitad_arriba'` · `'banquero'` | P8 |
| `umbral_otras` | `{ adultos: 300, infantil: 500 }` | 0 – 100 000 (no es del motor: avisos de §5.4) | — |

`PARAMETROS_MOTOR_DEFECTO` en código; la corrida guarda los usados. **`VERSION_MOTOR` sube con cualquier cambio de fórmula, ventana, variante nueva o redondeo**, en el mismo commit y con nota en `docs/DECISIONES.md`; entra en la huella. Una variante nueva que pida Cowork y no esté en la tabla es código (`motor.ts`, `esquemas.ts`) y `VERSION_MOTOR = 2`, sin migración.

#### 5.1.5 Corridas

- **Una corrida = un corte** (`k'`) con sus parámetros. La crea «Recalcular Claudio»: el planner, **con los parámetros de la corrida vigente** (si no hay, los de la última corrida motor activa del año; los de defecto solo si no hay ninguna: corregido en E1a, decisión 200); el admin, también con otros [D8] (`403 parametros_solo_admin` al planner). Si la huella es la de la vigente, devuelve la vigente (`repetida`), sin ventana de tiempo; si es distinta (otros parámetros, otro motor, otras cargas o maestros), crea una corrida nueva que pasa a ser la vigente para todos, aunque una corrida anterior tuviera la misma huella (sus valores son iguales). `guardar_corrida_mesa` toma un candado de aviso por año: dos «Recalcular» simultáneos no crean dos corridas (I10). Presupuesto: ≤ 3 s de SQL + ≤ 300 ms de TS + ≤ 2 s de guardado.
- **Volver a publicar un mes ya publicado** (mismo `k'`, otra carga) cambia `huella_cargas`: la mesa avisa `cargas_cambiaron` y la corrida vigente sigue hasta que alguien recalcule (I11).
- **Publicar un mes nuevo en M5 no recalcula solo**: la mesa avisa «hay un mes nuevo» (§4.2). Al recalcular, las láminas pendientes y con ajustes muestran la corrida nueva; **las aprobadas siguen con su foto** [D2] y la cabecera dice «aprobada con la corrida de *mes*»; los ajustes guardados (números absolutos por tienda) se conservan con el aviso `ajustes_de_otra_corrida`.
- La corrida `prototipo` del importador nunca es vigente: solo sostiene la foto de las decisiones importadas y deja comparar Claudio del prototipo con Claudio de Vector2 en la pestaña Corridas.

### 5.2 Tiendas actuales y Benavides

- **Tiendas actuales de `Y+1`** = antiguas ∪ nueva (hoy diez tiendas, R511 incluida); **de `Y`** = las mismas (R511 «nueva» en 2026). **Aperturas** (Benavides) aparte en toda suma, tabla, KPI, decisión y hoja del Excel: **total = tiendas actuales + aperturas**; nunca hay un total intermedio que las mezcle (spec §1).
- **Benavides no tiene selector de fuente** (spec §5.3): su valor es el ajustado si lo hay; si no, **el vigente de Vector2 de hoy** de las filas de la apertura de los GML de la lámina (`d512`, sigue a Vector2 en vivo, H9 de 07h). Al aprobar se fija en `d_siguiente.aperturas` y en la foto. **Sin Vector2** (no hay proyección en trabajo o la apertura no tiene filas de esos GML) no hay valor por defecto: aprobar exige escribirlo (`400 apertura_requerida`, I7); nunca se aprueba un 0 implícito que E2 escribiría después.
- **Vector2 de una lámina** (spec §4.2), de la proyección en trabajo mirada: `d26` = Σ vigente de `Y` de las filas base + filas de tienda de `N(Y).nuevas_anterior`; `d27` = Σ vigente de `Y+1` de todas sus filas; `d512` = Σ vigente de `Y+1` de las filas de aperturas; la opción «Vector2» de 2027 es `d27 − d512` («sin R512»).
- **Luis** (spec §4.3): la lámina usa `plan_luis` de su `luis_grupo` y del año. **Elegible solo si exactamente una lámina activa tiene ese grupo**; si son varias, su cifra se muestra en la nota de cada una («Luis planifica *A*, *B* y *C* juntas: *x* u en {Y+1}») y no se puede elegir (`409 luis_no_elegible`). Si `incluye_aperturas = 'si'`, a su 2027 se le resta Benavides de Vector2 de la lámina y se rotula; con `'desconocido'` se compara tal cual con el aviso.

### 5.3 Decisiones, versiones y estados

- **Cada acto es una versión nueva** de la lámina × año (`registrar_decision_lamina`); **nunca se sobrescribe ni se borra** (spec §1). Tipos:
  - **Guardar ajustes** (`ajustes`): tiendas, mix y eqmix sin aprobar. Si la lámina estaba **aprobada**, el diálogo ofrece **«Guardar y volver a aprobar»** (nueva versión `aprobacion` con las mismas fuentes, totales y foto recalculados con lo que está en pantalla: es la «regla de consistencia» de la spec §5.4) o **«Guardar sin aprobar»** (versión `ajustes`: la lámina queda «aprobada con cambios sin aprobar» y para escribir se usa la **aprobación vigente**, con el aviso `cambios_sin_aprobar` visible en la simulación; no hay `409` por eso, I4).
  - **Aprobar** (`aprobacion`): exige fuente en los dos años; «Otra cifra» exige valor y nota ≥ 10; el mix debe sumar 100 ± 0,05. Guarda `d_cierre`, `d_siguiente`, la **foto** y quién, rol y cuándo.
  - **Retirar** (`retiro`): con nota ≥ 10; solo si hay aprobación vigente (`409 sin_aprobacion`). La versión `retiro` **copia `tiendas`, `mix` y `eqmix` de la anterior** (I3): retirar no borra los ajustes. Retirar una aprobación **ya escrita no deshace lo escrito** (la pantalla lo dice y remite a «Deshacer» del historial de escrituras).
- **Aprobación vigente** (`aprobacionVigente`, I3) = la última `aprobacion` **sin un `retiro` de versión mayor**. Es la que se escribe, la que da el estado y la que muestra la pantalla; una aprobación retirada nunca se escribe, aunque haya `ajustes` después.
- **Estados** (derivados, `estadoLamina`), con `A` = la aprobación vigente:
  - `A` nula: `con_ajustes` si la última versión trae ajustes (`tiendas`, `mix` o `eqmix` no vacíos; también tras un retiro, que los copia); si no, o sin versiones, `pendiente`.
  - `A` no nula: `desactualizada` si la composición activa no coincide con `A.gml_ids` (E3); si no, `aprobada_con_cambios` si hay una `ajustes` de versión mayor que `A`; si no, `aprobada`.
  - La spec solo distingue Pendiente / Aprobada: el chip dice «Aprobada» en los tres últimos con un sufijo.
- **[D2] La foto manda.** Lo que se escribe sale de `foto.vector` (por tienda), `foto.pesos_gml` y `foto.mix_efectivo` (o `foto.mix_por_gml` [D6]), **escalado al valor aprobado** de cada año (identidad cuando la fuente es Claudio). Una corrida nueva, un cambio de la venta por agrupación (que mueve el mix base) o un cambio de Vector2 **no cambian** una aprobación; solo una versión nueva lo hace. Excepción viva: si la fuente aprobada fue `vector2`, la escritura de ese año compara con Vector2 de hoy: si es igual y no hay ajustes ni mix fijado, **no se escribe** [D7]; si cambió, rechaza con `vector2_cambio` (volver a aprobar), como 07h §5.6 (§5.7 paso 1 b).
- **Total vigente de la lámina** (spec §7.2, base de los repartos de la pantalla): con aprobación vigente → `d_siguiente.valor` (y, con `ajustes` posterior, recalculado con los ajustes guardados y rotulado «sin aprobar»); si no → la fuente marcada en pantalla (por defecto Claudio con ajustes) + Benavides.

### 5.4 Láminas

1. Id = slug estable; un género (o subgénero); **un mundo** (salvo «Otras»); 1 a 200 GML del mismo género; **un GML en a lo sumo una lámina activa** (índice único).
2. **«Otras líneas menores»** (spec §3.3) es explícita: una por género adulto y una por subgénero infantil como mucho. Avisos (no bloquean): `otras_gml_grande` si un GML de «Otras» vendió ≥ `umbral_otras` en `Y−1` (300 u adultos, 500 u infantil); `lamina_chica` si una lámina propia de un GML vendió menos.
3. **Cobertura** (`coberturaLaminas`): todo GML activo con venta en `Y−1` o `Y` debería estar en una lámina. Los que no están se listan en la pestaña Láminas y en el aviso de la barra (con su venta y su Vector2 de 2027); **no suman en los KPI** y la mesa no los escribe. Agregarlos es E3 (o el importador).
4. **Varios mundos** en una lámina que no es «Otras» (los dos casos de Hombre que la spec manda separar): se importan con `mundo_id` del GML de más venta y aviso `mundos_mezclados`; se separan con «Dividir» (E3). Un GML marcado `mal_clasificado` no cuenta para esta regla (el mundo de la lámina es el de su destino). **Una lámina con `mundos_mezclados` sin resolver no se escribe** (rechazo `lamina_por_resolver` en E2, B5): se puede ver, ajustar y aprobar, pero repartir por pesos entre mundos podría duplicar unidades.
5. GML desactivado en el árbol → deja de sumar y se muestra tachado (`gml_inactivo`); su decisión se conserva. Si se desactiva entre aprobar y escribir, su peso de `foto.pesos_gml` se redistribuye entre los GML activos del bloque en proporción a sus pesos (aviso `pesos_redistribuidos`), para que el bloque siga cuadrando (R22).

### 5.5 Mix por agrupación de marca (`mix.ts`, spec §5.5)

- **Todas las agrupaciones activas siempre** (las de `agrupaciones_marca`, en su orden; hoy cinco, por confirmar con Q14), aunque no tengan venta. El código no fija el número.
- **Venta por agrupación** (columnas 2024, 2025, 2026 ene–`k'`): unidades de **tiendas** de los GML de la lámina por agrupación de la unidad de marca (misma identidad que M14 y 07i), leídas con `venta_seguimiento` de 07i (dos llamadas: `Y` ene–`k'` con `Y−1` completo como rango anterior, y `Y−2` completo). **% de cada año**, **pp 26 vs 25** = diferencia de participación.
- **Mix base** = participación de `Y` ene–`k'`; si el total es 0, la de `Y−1`; si también, la de `Y−2`; si también, todo 0.
- **Regla de mix** (`mixEfectivo`): lo fijado queda; las no fijadas se escalan a su mix base para completar `100 − Σ fijadas` (si `Σ fijadas > 100`, las libres quedan en 0); **si las no fijadas suman 0 de base, quedan en 0** (S9). Se puede guardar un mix que no sume 100 como ajuste (con el aviso `mix_no_suma`), pero **no aprobar** (`mix_invalido`). «Volver al mix 2026» borra las fijadas. Se guarda solo lo fijado (`mix`) y, al aprobar, el efectivo completo (`foto.mix_efectivo`).
- **2027 u por agrupación** = total vigente de 2027 (tiendas actuales + Benavides, §5.3) × mix, en enteros por mayor resto (`unidadesPorMix`: suman exactamente el total).
- **Láminas de varios GML** [D6, I15]: si **no hay ninguna agrupación fijada**, cada GML usa su propia base (`mixPorGml`, la misma regla de base sobre la venta de ese GML; un GML sin venta en tres años toma la base de la lámina) y las 2027 u de la lámina son la suma por GML (`unidadesPorMixLamina`, con el total de cada GML repartido por sus pesos Claudio); al aprobar se guarda `foto.mix_por_gml`. Si **hay alguna fijada**, el mix efectivo de la lámina vale para todos sus GML (`mix_por_gml = null`). *Por qué:* en una «Otras» de decenas de GML, imponer la composición agregada a cada GML le daría a un GML casi todo de una agrupación la cuota media de la lámina. La venta de un GML mal clasificado suma a la de su destino.
- **Decisiones importadas** (B1, [D5]): conservan el mix que calculó el prototipo (`mixPrototipo`: base = `ag` del último de sus tres años con venta, libres escaladas a esa base, y **÷ suma** si las fijadas pasan de 100), guardado en `foto.mix_efectivo` con `mix_origen = 'prototipo'` y `mix_normalizado` cuando hubo que dividir. La base en vivo de Vector2 no cambia esas aprobaciones; reaprobar una importada en la mesa aplica ya la regla de Vector2.
- **Lámina aprobada** (I8): la tabla muestra el mix y las 2027 u **de la foto**, que es lo que se escribirá; la base de hoy va en una columna de referencia. Solo al editar se recalcula en vivo.
- **Coherencia** (spec §5.4): cualquier cambio del total por tienda, de la fuente marcada o de la otra cifra recalcula en el acto las 2027 u y la cobertura.

### 5.6 Stock y llegadas (`stock.ts`, spec §6, con el modelo de ingresos de M8)

Por GML × agrupación (y sumado a la lámina), con `k'` = último mes publicado y `hoy` en hora de Lima:

- **Stock hoy (estimado)** = `max(0, stock(k') + recepciones_puente − venta_puente)`:
  - `stock(k')` = stock de **CD + tiendas activas** del cierre de `k'` con `leerStockFlujo` y el reparto de `src/lib/flujo/stock.ts` (la misma ubicación por `(nodo [× equivalencia], agrupación de la unidad de marca)` que el flujo, incluidas las marcas al barrer).
  - `recepciones_puente` = recepciones con `recibida_periodo` en `(k', mes(hoy)]` (`recepciones_por_mes` de `ingresosPorFila`): ya entraron, pero el stock publicado aún no las trae.
  - `venta_puente` = Σ `meses` de la proyección mirada en los **meses puente** `k'+1 … mes(hoy)−1` (meses terminados sin publicar; `mesa_vector2` con `puente`). Cuando esos meses se publican, el puente se vacía y manda la venta real (spec §6.1). El mes en curso no se descuenta pero sus recepciones sí se suman: el rótulo dice **«Stock hoy (est.): incluye lo recibido en *mes*; no descuenta la venta de *mes*»** (no «al 1 de *mes*», que sería falso).
- **Por llegar** = entregas **pendientes** (`pendientesPorEntrega`: `unidades − asignadas − canceladas` por entrega, FIFO de recepciones) de compras **borrador, confirmada y recibida** con líneas activas, leídas con `leerRegistrosCompras` **y** repartidas con `ingresosPorFila`, las dos con el parámetro `estados` (§3.6, B4). Agrupación = la de la línea o, si es nula, la de su marca (lotes: su reparto guardado; **un lote en borrador sin reparto guardado** no se reparte: va a `sin_reparto` y se informa en la nota de la tabla con sus unidades, consulta QC). **«Por llegar a dic»** = entregas con periodo ≤ diciembre de `Y`, **incluidas las vencidas** («por ingresar»); **«2027 en adelante»** = el resto. Los borradores se rotulan «estimado».
- **Estado logístico** de cada línea del detalle (`estadoLogistico`, con la línea de tiempo de 08b-1b): borrador → `estimado`; sin embarque o sin zarpe confirmado → `por_embarcar`; zarpe sin arribo → `transito`; arribo sin ingreso al CD → `aduana`; ingreso al CD sin ingreso al stock → `almacen_sin_ingresar`.
- **Cobertura** = `(stock hoy + por llegar a dic + por llegar después) ÷ (2027 u de la agrupación ÷ 12)`, con un decimal; `«∞»` si 2027 u = 0 y hay stock o llegadas; «—» si todo es 0.
- **Infantil** (spec §6.2): si la lámina es infantil, sus GML no tienen líneas pendientes y existen líneas pendientes infantiles sin subgénero (consulta Q4 define cómo se reconocen), la tabla muestra el aviso `compras_infantil_sin_subgenero` en las columnas de llegadas y **no** muestra ceros.
- Unidades sin agrupación resoluble (`sin_clave` de M8) se informan en una nota, no se reparten.

### 5.7 Escritura en la proyección (E2, `escritura.ts` + `aplicar_decision_mesa`; spec §8)

**Destino:** una proyección **en trabajo** del año (la elegida en la barra; por defecto la más reciente, regla de 07i §5.8). Nunca una cerrada ni una archivada (spec §1). La decisión no está atada a esa proyección: la misma aprobación se puede escribir en otra copia en trabajo (por ejemplo, la del mes siguiente), y el estado de escritura se mira por proyección. **Unidad atómica: el GML** (los dos años, todos sus registros y su parte de los totales de tienda), como 07h H7.

**Paso 1 · Total por bloque** (`destinoPorBloque`, spec §8.1), con el vector de la foto escalado al valor aprobado de cada año (`repartirEntero`, orden por código de tienda):

| Año | Bloque | Total de la lámina |
|---|---|---|
| `Y` | filas base (`M(Y)`) | Σ cierre de las tiendas antiguas |
| `Y` | filas de tienda de cada `N(Y).nuevas_anterior` (R511) | su cierre |
| `Y+1` | filas base (`M(Y+1)`, incluye R511) | Σ 2027 de las tiendas actuales |
| `Y+1` | filas de tienda de cada apertura (R512) | Benavides aprobado |

Comprobación: Σ de los bloques de `Y` = `d_cierre.valor`; base de `Y+1` = `d_siguiente.tiendas`; aperturas = `d_siguiente.aperturas` (spec §10, «write-back de una lámina»). Las tiendas de `C(Y+1)` no forman bloque: sus filas no se escriben (§5.1.2).

**Paso 1 b · Qué bloques se escriben** (`bloquesAEscribir`, [D7], I6). Escribir siempre reescribiría con el mix y los pesos de la foto cientos de filas cuyo total ya es el aprobado. Por eso:
- Año con **fuente `vector2`**, sin ajustes de tienda en ese año y (en `Y+1`) sin agrupaciones fijadas: si Σ vigente hoy de la lámina en ese año (tiendas actuales: en `Y`, filas base + R511; en `Y+1`, filas base) es igual al valor aprobado (`d_cierre.valor` o `d_siguiente.tiendas`), **ese año no se escribe** (`sin_cambios`, se lista) y conserva el reparto entre bloques, GML y agrupaciones que ya tiene Vector2; si es distinto, la lámina se rechaza con `vector2_cambio`.
- **Bloque de aperturas** sin ajuste de la apertura y sin agrupaciones fijadas: si Σ vigente hoy de las filas de la apertura por GML = lo aprobado, no se escribe.
- Todo lo demás se escribe. La validación «no cambió nada» (§5.8) y R22 cuentan los bloques no escritos como cuadrados (su vigente es, por la condición, lo aprobado).

**Paso 2 · Entre GML** (`repartirEntreGml`): si la lámina tiene varios GML, cada bloque se reparte según `foto.pesos_gml[bloque]`, mayor resto por id de GML. Los pesos se calculan al aprobar (`pesosGml`, I5) **por tienda**, para respetar el ajuste de cada una:

```
pesos_gml[bloque][g] = Σ_{t ∈ bloque} final_t × Claudio_{g,t} ÷ Claudio_{lámina,t}
```

(si `Claudio_{lámina,t} = 0` y `final_t > 0`, esa tienda se reparte por el Claudio de cada GML en todo el bloque; si también es 0, por lo vigente de Vector2 del GML en esa tienda). En aperturas, `d512` del GML. Pesos todos 0 → por lo vigente de Vector2 del GML en el bloque; también 0 → partes iguales con aviso. En las importadas con varios GML, `pesos_gml` es lo vigente de Vector2 por GML y bloque **al importar** (`pesos_origen = 'vector2_al_importar'`, aviso `pesos_de_vector2`): el prototipo no da Claudio por GML (B2). Un GML desactivado redistribuye su peso (§5.4.5). **GML mal clasificado** (E2, B5): su peso se suma al de su `destino_gml_id` y él recibe 0 en `Y+1` y su `vendido` en `Y` (spec §3.4). **Lámina con `mundos_mezclados` sin resolver:** se rechaza (`lamina_por_resolver`).

**Paso 3 · Dentro del GML y bloque**:
- **`Y+1`, por mix** (`repartirPorMix`, spec §8.2): el total del bloque × el mix del GML (`foto.mix_por_gml[g]` si existe [D6]; si no, `foto.mix_efectivo`) por agrupación con mayor resto **entre las agrupaciones que tienen filas activas** en ese GML y bloque; el % de una agrupación con mix > 0 sin fila se reparte entre las que sí tienen, en proporción a su mix, con aviso `mix_sin_fila` (S8); si ninguna agrupación con mix > 0 tiene fila pero hay filas, se reparte por lo vigente de esas filas (aviso `mix_sin_filas_validas`); sin filas y total > 0 → la lámina se rechaza (`sin_filas`). Dentro de una agrupación con varias filas (nodo GMLE: una por equivalencia), en proporción a lo vigente de cada fila (si es 0, `propuesto`; si también, partes iguales).
- **`Y`, con piso de lo vendido** (`repartirAnioEnCurso`, spec §8.2): cada fila recibe al menos su `vendido` (los meses reales hasta el `k` de la proyección no se tocan); `resto = T − Σ vendido` se reparte en proporción a lo que a cada fila le quedaba por vender (`max(vigente − vendido, 0)`; si todo es 0, `max(propuesto − vendido, 0)`; si también, por `vendido`). **Si `T < Σ vendido`**, cada fila queda en su `vendido` y la lámina se escribe con el aviso `menor_que_vendido` (spec: «se deja en real y se avisa»).
- Todo en enteros con mayor resto y orden por `clave` de fila (determinista).

**Paso 4 · Aplicar con la lógica de M7, en memoria y en este orden** (07h §5.6 paso 4, sin cambios): (1) filas de tienda de `Y` (R511) con `aplicarDecision` y su total con `moverTotalTienda` (`max(D + Δ, Σ fijadas)`; las filas de esa tienda de otros GML no cambian; B2 solo de las claves de los GML de la tanda); (2) filas base de `Y` con `aplicarDecision` (B2 recalcula el `propuesto` de `Y+1`); (3) filas base de `Y+1`; (4) filas de aperturas de `Y+1` y el total de la apertura con `moverTotalTienda` (si no tenía `D`, `D' = Σ vigente antes + Δ`; nunca `aplicarDecisionTienda`, que reescalaría las filas de esa tienda de todas las láminas). Los `meses` salen de `aplicarDecision` (S7); antes de mandar nada se comprueba **Σ meses = vigente** en cada registro tocado. **Solo se mandan los registros que cambian.**

**Paso 5 · Qué se escribe en cada fila** (spec §8.3): `decidido`, `meses`, `origen = 'manual'`, `propuesta_al_decidir = propuesto`, `decidido_at` = sello del lote, `decidido_por_id/nombre` = **quien aprobó la lámina**, `nota` = «Mesa de decisión *Y+1* · *lámina* · aprobada por *nombre* el *fecha* · reparto por agrupación con el mix de la mesa · escrita por *nombre*» (tope de nota de M7), `decision_lote_id` = el lote, `decision_ia_fila_id = null`. Lo reemplazado de cualquier clase (sin decidir, aceptado tal cual, lote de 07g, escalada, mesa anterior) queda en `anterior`.

**Paso 6 · Cifras fijadas a mano** [D4] (`clasificarManual`): un registro está «fijado a mano» si `origen = 'manual'`, sin `decision_lote_id` ni `decision_ia_fila_id` (la clase «Fijado a mano» de M14, decisión 145) y su `decidido` difiere de lo que le toca. **Escrito por la mesa en una proyección copiada** (I9; hecho verificado: `copiar_de` no copia `decision_lote_id`, comentario de la `0031`): si su nota empieza por «Mesa de decisión» y `decidido_por_id` es el autor de alguna aprobación de esa lámina, no es ajeno ni propio sino `mesa_copiada`: se sobrescribe con la confirmación general. La misma regla la aplica `aplicar_decision_mesa` antes de `MD009`. (Si coincide con lo aprobado, la lámina es directamente adoptable, §5.9.) **Propios** (`decidido_por_id` = quien escribe): se listan y se sobrescriben con la confirmación general. **Ajenos**: por lámina, «*m* filas de *persona*»; sobrescribirlos exige **admin** y la casilla de esa lámina (`sobrescribir_manual = 'todas'`); sin ella, la lámina se omite (`omitida_manual_ajeno`) y las demás siguen. No hay «respetar y absorber» (simplificación de la opción B; 07h D10).

**Paso 7 · Tandas y la función** (`armarTandas`, `aplicar_decision_mesa`): tandas de ≤ 300 registros escritos que nunca parten un GML (un GML que solo ya pasa de 300 —posible con nivel GMLE, consulta QB— va **solo** en su tanda, con tope duro de 2 000 registros y `413` si lo supera), mismo `confirmacion_id`, un lote `mesa` por tanda. La función, en una transacción por tanda (**todo o nada por lote**, spec §8.3):
1. `select … from proyecciones … for no key update`; idempotencia por `lote_id` + `huella_cuerpo` (`repetido` / `MD004 lote_ajeno`); en `revertir_mesa`, `deshace_lote_id` de un lote `mesa` de la misma proyección (`MD005`).
2. `estado ≠ 'en_trabajo'` → `MD001`; cálculo en curso → `MD002`; `calculado_at` distinto del simulado → `MD003 datos_cambiaron`.
3. **Pasada 1, sin escribir:** `for update` en orden `(fila_id, anio)` de todos los registros y totales de tienda que se leen o escriben; **cuántas filas activas tiene cada GML de la tanda** debe ser lo simulado (si no, `MD006 filas_cambiaron`, spec §8.3); `updated_at::text` igual al leído en cada registro (`MD007 cambio_concurrente`: cubre «el decidido sigue siendo el que se leyó»); la decisión usada sigue siendo la vigente de su lámina (`MD008`); un registro fijado a mano por otra persona solo se escribe con `sobrescribir_ajeno = true` y `rol = 'admin'` en su lámina (`MD009`; defensa en profundidad del guard).
4. **Pasada 2:** escribe con la lista fija de columnas de `payloadAnioDecision` más `decision_lote_id` (prueba estática: igual a la de `aplicar_lote_proyeccion`); los totales de tienda con `decidido`, `origen = 'manual'`, `nota`, `decidido_*`; comprueba Σ meses = vigente en cada registro escrito (`MD010`).
5. Inserta las líneas (`objetivo`, `tienda_id`, `decision_lamina_id`, `anterior`, `fuente = 'mesa'`) y **al final** la cabecera (`tipo = 'mesa'`, `anio = Y`, `resumen` calculado con lo escrito). FK diferibles como 07g.
6. `MD011` (payload inválido), `MD012` (un registro que debía escribirse no se escribió). `40P01`/`55P03`/`57014` → `409 conflicto_reintentar`. TypeScript llama una vez a `refrescarResumen` de M7.

**Deshacer** (`revertir_mesa`, lote entero): restaura `anterior` con `restaurarDecision` en cada registro que **sigue** con `decision_lote_id` = el lote (lo cambiado después queda `cambiada_despues`); los totales de tienda bajan en el `Δ` del lote (`max(D'', Σ fijadas)`); las líneas de lámina quedan `deshecha` y la lámina vuelve al estado de escritura anterior. Regla de `decision_lote_id` de 07h §5.6 (solo `null`, el lote propio o el `anterior` de esa línea).

**Efectos en M7, 07g y M14:** las filas escritas son decisiones normales (sobreviven al recálculo y no bloquean el cierre); Por línea muestra el `Badge` «Mesa · *lámina*»; toda decisión individual posterior limpia `decision_lote_id` (ya es así); **«Reaprobar» de 07g excluye los registros de un lote `mesa`** y «Revertir» de 07g los rechaza (`LP005`); M14 clasifica «Mesa de decisión» (§2.2) y escribir invalida la aprobación de dirección de esa proyección (es lo esperado). «Cerrar» y «Archivar» de M7 avisan, sin bloquear, «*N* láminas aprobadas no están escritas en esta proyección». M8 no cambia: el flujo cambia al cerrar.

### 5.8 Validación «no cambió nada» (spec §8.4)

Antes de cualquier escritura, la simulación recalcula `planLamina` de **todas las láminas ya escritas o adoptadas** en esa proyección con la decisión con que se escribieron y lo compara con lo vigente (`diffConVigente`, ±1 u por fila; se compara `decidido`, no `meses`, que M7 rehace al recalcular con la curva vigente):
- Láminas **sin cambios** (misma decisión vigente que la escrita): deben dar **0 filas distintas**. El plan es un punto fijo: repartir un total con pesos que ya son el resultado da el mismo resultado (R25). Si no da 0, la lámina es **`deriva`**: alguien cambió filas después en Por línea, la proyección se recalculó con más meses reales y una fila quedó bajo lo vendido, o cambió el número de filas. Se lista con quién y cuándo y **no se reescribe** salvo que se marque.
- Láminas **cambiadas** (decisión vigente más nueva que la escrita): «qué cambió» con `diferenciasEntreVersiones` (total 2026, total 2027, Benavides, mix, tiendas, composición) y las filas a escribir.
- Láminas **nuevas** (aprobadas y nunca escritas en esta proyección) y **adoptables** (§5.9). En una proyección **copiada** de otra donde ya se escribió, las láminas salen «adoptables» (la copia no trae los lotes, I9): adoptarlas las vuelve a enlazar sin tocar registros.

### 5.9 Adopción de lo ya escrito a mano

Una lámina aprobada que **nunca** se escribió con la mesa en esta proyección pero cuyo plan da **0 filas distintas** (±1 u por fila) es **adoptable**: se escribió a mano igual que lo aprobado (spec §11: láminas aprobadas que se cargaron a mano y las tres ya divididas que cuadran). «Adoptar» crea un lote `mesa` con **solo líneas de lámina** (`resultado = 'adoptada'`, `valor` = total de 2027), sin tocar ningún registro (ni `updated_at`, ni origen, ni lote): la lámina pasa a «Adoptada» y entra en la validación de §5.8. Las filas conservan su autoría manual (M14 las sigue contando como «Fijado a mano»).

### 5.10 E3: dividir, mal clasificados y grupos de GMLE (spec §3.4, §3.5, §5.6)

- **Dividir** (`dividirLamina`): se crean láminas nuevas con ids nuevos (`origen = 'division'`, `dividida_de`, nota «viene de *lámina*») y la original se desactiva (sus versiones quedan). Ajustes por tienda: cada tienda se reparte según el peso de cada GML nuevo en Claudio de esa tienda; Benavides según `d512` por GML; mayor resto. **Si estaba aprobada:** las nuevas nacen con una versión `aprobacion` (`origen = 'division'`, mismo autor y fecha de origen) que **conserva la suma exacta** de 2026 y 2027 y **cuadra por GML con lo ya escrito** en la proyección mirada (si hay diferencia de redondeo, se ajusta la tienda más grande; si no puede cuadrar, `409 cuadre_imposible`). Mix y eqmix se copian.
- **Mal clasificados**: `lamina_gml.rol = 'mal_clasificado'` con `destino_gml_id`; la lámina suma su venta e historia en la del destino, y la escritura le pone `Y+1 = 0` y `Y = vendido` (paso 2). El importador ya puede marcarlos (E1, B5) y la escritura los respeta desde E2; E3 añade la pantalla para marcarlos o desmarcarlos a mano. Reclasificar las compras y corregir el maestro siguen siendo de Compras y de Árbol (spec §1: el maestro manda); la mesa solo lo muestra y escribe bien mientras tanto.
- **Grupos de GMLE**: editor de `lamina_grupos_gmle` y de sus vínculos `lamina_grupo_equivalencias` (define los grupos «por definir» del importador); mix por grupo con la misma regla de §5.5 sobre la venta por equivalencia, cuya lectura (venta por equivalencia de tiendas) se diseña con E3: `venta_seguimiento` solo da el nivel de equivalencia cuando la proyección tiene filas GMLE de ese GML (`0043`, I2), así que si hace falta una función nueva, E3 toma la siguiente migración libre; se guarda en `eqmix`; no se escribe a la proyección.

### 5.11 Importador del prototipo (`importar.ts` + `importar_mesa_prototipo`)

- **Archivos y ids (I1).** `datos.json` y los documentos de decisiones como varios `.json` (sin `.zip`). El id de cada decisión es el nombre de su archivo sin «.json»; los documentos traen `ajustado_at`, `ajustado_por`, `at`, `d26`, `d27`, `gen`, `mix`, `mundo`, `nota`, `por`, `tiendas`, `titulo` y a veces `eqmix` o `nota_split` (hecho verificado por la revisión), nunca `id`.
- **Láminas.** Id, género o subgénero, mundo, título, «Otras», nota y `luis_grupo` (= id de la lámina si trae Luis).
  - **Género:** `HOMBRE` y `MUJER` por el nombre del género del maestro (normalizado, sin códigos en duro; Q10); `INFANTIL` por el **subgénero** del primer segmento de los nombres de sus GML («NIÑAS · URBANO · DENIM» → NIÑAS). Subgéneros distintos en una lámina → no resuelta (`subgeneros_mezclados`).
  - **Nombres de GML** (`leerNombreGml`): «MUNDO · LINEA» en adultos y «SUBGÉNERO · MUNDO · LINEA» en Infantil, partidos por « · »; cada parte con `normalizarNombre` y resuelta con `resolverGml` en el género de la lámina. **Mundo vacío** (B3; hay nombres como «SUBGÉNERO ·  · LINEA» o « · LINEA», hecho verificado): si el admin eligió `mundo_vacio_id`, se resuelve con ese mundo; si no, queda no resuelto (`mundo_vacio`).
  - **Mundo de la lámina:** el del GML propio de más venta en `Y−1` (sin contar los mal clasificados); el texto `mundo` del prototipo («Niñas · URBANO», «CASUAL+FORMAL», «VARIOS») solo se compara y, si difiere, se avisa en la vista previa. En «Otras», `mundo_id` nulo.
  - **«Otras»** (`esOtras`): id con el segmento `otras` o título que empieza por «Otras», normalizado; la vista previa las lista para que el admin lo vea.
- **GML no resueltos** (B3). En una lámina de **un solo GML**, la lámina no se crea y su decisión se omite (motivo). En una **«Otras»**, la lámina **se crea con los GML resueltos** y lista los no resueltos (si tienen venta, caerán en «sin lámina», §5.4.3); ninguna «Otras» tiene decisión, así que crearla a medias no rompe ninguna aprobación. En una lámina propia de **varios GML** con alguno no resuelto, no se crea (motivo `gml_no_resuelto`): partirla sería decidir por Javier.
- **Mal clasificados** (B5, [D9]). Los que el admin marcó en la vista previa (`mal_clasificados`) se crean con `rol = 'mal_clasificado'` y `destino_gml_id`; el destino debe ser otro GML resuelto de la misma lámina (`409 destino_invalido`). La lámina deja de tener `mundos_mezclados` por ese GML.
- **Grupos de GMLE** (I2). Nombre (las claves de `eq.rows`), descripción (`eq.det`, texto libre) y orden; **sin vínculos de equivalencias** («por definir»); el grupo cuyo nombre normalizado empieza por «RESTO» es `es_resto`. `eqmix` de las decisiones se traduce por nombre al id del grupo.
- **Plan de Luis.** `luis.p25…p27` en `plan_luis` con `incluye_aperturas = 'desconocido'`.
- **Corrida `prototipo`.** Una por huella del archivo, con `k_prima`, `bloques` y huellas de §2.1 e; sus valores en `mesa_valores_prototipo` por lámina × tienda (`st`: historia, mismo periodo, real al corte, cierre, `Y+1`, soles y margen) (B2).
- **Decisiones.** Por documento, una versión `aprobacion` si trae `d26` y `d27` (autor = el perfil asignado a `por`, `fecha_origen = at`); si no, `ajustes` (autor = el de `ajustado_por`, `fecha_origen = ajustado_at`). Si una aprobación trae además `ajustado_at` posterior a `at`, la nota añade «ajustada en el prototipo el *fecha* por *nombre*». Tiendas (códigos → `tienda_id`, la apertura en `siguiente`), mix (nombres → `agrupacion_marca_id`), eqmix (nombres → grupo), nota (más «importada del prototipo») y `proyeccion_id = null`.
- **Foto de una importada** (`fotoDePrototipo`, B1 y B2): `vector` = los finales de `mesa_valores_prototipo` con los ajustes; aperturas = **`d27.benavides`** (no `v2.d512`); `mix_efectivo` = `mixPrototipo(ag, mix)` con `mix_origen = 'prototipo'` y `mix_normalizado` si las fijadas pasaban de 100 [D5]; con varios GML, `pesos_gml` = lo vigente de Vector2 por GML y bloque en la proyección en trabajo más reciente al importar (`pesos_origen = 'vector2_al_importar'`; sin proyección en trabajo, nulo y E2 usa el respaldo del paso 2 con aviso) y, sin fijadas, `mix_por_gml` con la base de cada GML en Vector2 (ene–`k'`) [D6]; `fuentes_vistas` = `v2`, `luis` y los totales de `st`.
- **Qué no importa:** `sk`, `skd` (se recalculan en vivo con el stock y las compras de Vector2) ni `v2` como dato (solo se compara en la vista previa con Vector2 de hoy y se guarda en `fuentes_vistas`).
- **Idempotencia:** láminas por id (igual → nada; cambiada → se lista y **no** se modifica: los cambios de composición son E3); vínculos por `gml_id` activo; grupos por `(lámina, grupo)`; Luis por `(grupo, año)` (otras cifras → nueva fila y la anterior inactiva); corrida por huella del archivo; decisiones por `huella_origen`. Una lámina con versiones hechas en Vector2 después de una importación no recibe decisiones del prototipo (se lista). Segunda pasada con los mismos archivos y las mismas elecciones: 0 filas.
- **Omisiones con motivo:** GML no resuelto (según la regla de arriba), lámina cuyo GML ya está en otra lámina activa, decisión huérfana (su id no está en el archivo: las de antes de una división), nombre de archivo que no es slug, tienda o agrupación desconocida.
- **Descuadre** (aviso, importa igual): Σ de la foto distinto del valor aprobado en más de 1 u; manda el aprobado (la foto se escala a él al escribir, paso 1 de §5.7).

### 5.12 Avisos de la lámina

| Código | Cuándo | Nivel |
|---|---|---|
| `crecimiento_alto` | 2027 por tiendas > 1,5 × cierre 2026 («revisa si entró una marca nueva en 2025–2026»; spec §11) | atención |
| `posible_quiebre` | stock de tiendas del GML en `k'` < venta media mensual de julio a `k'` y `T_g` < 0,9 («la caída puede ser falta de stock: el motor no ve el stock») | atención |
| `anualizada` · `tienda_nueva` · `ritmo_acotado` · `sin_dato` | §5.1 | info |
| `temporadas_mezcladas` · `sin_temporada` | §5.1 (07h §5.1.2) | info |
| `mundos_mezclados` · `gml_inactivo` · `otras_gml_grande` · `lamina_chica` | §5.4 | atención · info |
| `luis_grupo` · `luis_no_consta_aperturas` | §5.2 | info |
| `corrida_anterior` · `ajustes_de_otra_corrida` | la lámina se aprobó con otra corrida / tiene ajustes guardados con otra corrida | info |
| `aperturas_cambiaron` | Benavides sin ajuste y Vector2 de la apertura cambió desde la aprobación (la aprobación conserva su cifra [D2]) | info |
| `compras_infantil_sin_subgenero` · `mix_no_suma` · `bloques_distintos` | §5.6 · §5.5 · §5.1.2 | atención |
| `mix_normalizado` | aprobación importada cuyas fijadas sumaban más de 100: se normalizó ÷ suma como en el prototipo [D5] | info |
| `pesos_de_vector2` | aprobación importada de varios GML: el reparto entre GML sale de Vector2 al importar (B2) | info |
| `lamina_por_resolver` | `mundos_mezclados` sin resolver: no se podrá escribir (B5) | atención |
| `grupo_gmle_por_definir` | la lámina tiene grupos de GMLE importados sin equivalencias (E3) | info |
| `tienda_cierra` · `historia_incompleta` | §5.1.2 · §5.1.1 | info |
| `cargas_cambiaron` · `sin_corrida_motor` | globales de la barra (§4.2) | atención |
| `cambios_sin_aprobar` | aprobada con `ajustes` posteriores: se escribe la aprobación vigente (I4) | atención |

### 5.13 Invariantes (cada una con su prueba vitest; las de la base, también en el humo)

**Motor (E1)**
- **R1 · Corte de fin de mes.** `α = 1` siempre; las ventanas de §5.1.1 salen de `k'` y de los parámetros; con `k' = 12`, `resto25 = 0` y `cierre = real`. Ningún literal de año ni de mes en `motor.ts` y `cubetasDe` (prueba estática: sin `2025`, `2026`, `0.4`, `0.6`, `11`, `12` fuera de `PARAMETROS_MOTOR_DEFECTO`).
- **R2 · Ritmo encogido.** Las tres fórmulas con `K` y `k` de parámetro; acotado a `[ritmo_min, ritmo_max]` con aviso; sin venta propia `T_sg = T_g`; con un solo GML en la temporada `T_g = T_temp`.
- **R3 · Cierre ≥ real** en toda tienda × GML.
- **R4 · 2027 por temporada** y neutralidad (tienda que se mueve igual que la red ⇒ `p27 = y25 × T_temp`; en invierno, `÷ corr_inv`).
- **R5 · Anualización** bajo `umbral_anualizar` con el `peso` del ámbito elegido; nunca `y25 × ritmo` en ese caso.
- **R6 · Tienda nueva** proyecta sin error con `R_g` encogido con `K_resto`; `cierre ≥ real`.
- **R7 · Parametrizable y reproducible.** Misma entrada y parámetros ⇒ misma huella y mismos valores; cambiar un parámetro, una variante, `VERSION_MOTOR` o una carga de M5 cambia la huella. Cada variante de §5.1.4 tiene un caso que la distingue.
- **R31 · Corridas (I10, I11).** Misma huella que la vigente ⇒ `repetida`, sin crear filas, a cualquier hora; dos «Recalcular» simultáneos ⇒ una sola corrida; el planner con parámetros distintos de los vigentes ⇒ `403 parametros_solo_admin`; volver a publicar un mes con el mismo `k'` ⇒ aviso `cargas_cambiaron` y la vigente no cambia.
- **R32 · Cierres de tienda.** Una tienda de `C(Y)` tiene `cierre(Y) = real(Y)`; una de `C(Y+1)` no suma en tiendas actuales de `Y+1` y la mesa no escribe sus filas; `mes_faltante` solo mira desde enero de `Y−1`.
- **R8 · Aperturas aparte.** Ninguna apertura suma en tiendas actuales (en `cifrasLamina`, en `mesa_vector2`, en la API, en los KPI y en el Excel); total = tiendas actuales + aperturas. El CD nunca aparece.
- **R9 · «—» y no 0** en la historia; redondeo una vez por GML × tienda × año; toda suma es suma de enteros.

**Láminas, decisiones e importador (E1)**
- **R10 · Cobertura.** Un GML en a lo sumo una lámina activa (el índice lo rechaza también con `service_role`); los GML con venta sin lámina se listan y no suman.
- **R11 · Slug estable.** El id no cambia; dividir crea ids nuevos y desactiva el viejo con sus versiones intactas.
- **R12 · Versiones inmutables.** `update`, `delete` y `truncate` sobre `decisiones_lamina`, `mesa_valores_tienda` y `mesa_valores_prototipo` fallan también con `service_role`; las columnas de `mesa_corridas` salvo `activo` no cambian. Cada acto crea `version = max + 1`; dos actos con la misma versión vista: uno `201`, el otro `409 lamina_cambio`, ninguna versión duplicada.
- **R13 · Aprobar exige** fuente en los dos años (`400 fuente_requerida`), valor y nota con «Otra cifra», mix que sume 100 ± 0,05 y una cifra para cada apertura (`400 apertura_requerida` sin Vector2 ni ajuste, I7); aprueban y retiran admin y planner con el rol de la sesión (`check` de rol también con `service_role`); comprador `403`; con `anio` distinto del de `k'`, `409 anio_solo_lectura` (I12).
- **R33 · Aprobación vigente y retiro (I3).** Con la secuencia aprobación → retiro → ajustes, `aprobacionVigente` es nula, el estado es `con_ajustes` y nada se escribe; el `retiro` conserva `tiendas`, `mix` y `eqmix` de la versión anterior; aprobación → ajustes da `aprobada_con_cambios` y se escribe la aprobación con aviso (I4).
- **R14 · Valores = fuentes.** El servidor recalcula con `cifrasLamina` y rechaza con `409 fuentes_cambiaron`; `d_siguiente.valor = tiendas + aperturas`.
- **R15 · Foto fija [D2].** Una corrida nueva, un mes nuevo en la venta por agrupación o un cambio de Vector2 no cambian `d_cierre`, `d_siguiente`, la foto ni el estado `aprobada` (salvo `vector2_cambio` al escribir con fuente Vector2).
- **R16 · Mix.** Fijadas quedan; libres escalan a su base para completar `100 − Σ fijadas`; libres de base 0 quedan en 0; `unidadesPorMix` suma exactamente el total; todas las agrupaciones activas aparecen siempre. Con varios GML y ninguna fijada, cada GML usa su base y la suma por GML cuadra con el total [D6]; con alguna fijada, `mix_por_gml` es nulo. `mixPrototipo` reproduce el prototipo: fijadas que suman más de 100 se normalizan ÷ suma y el resultado suma 100 [D5].
- **R34 · Lo que se ve en una aprobada es lo que se escribe (I8).** Con aprobación vigente y sin ediciones, las 2027 u por agrupación de la pantalla son las que da la foto (`origen_mix = 'foto'`), aunque la base en vivo haya cambiado; la tabla por tienda muestra la corrida de la foto.
- **R17 · Coherencia.** Cambiar el total por tienda de una lámina aprobada recalcula las 2027 u por agrupación con el total en pantalla; «Guardar y volver a aprobar» guarda totales y foto nuevos en una versión nueva.
- **R18 · Ventana flotante.** El total del detalle es la cifra de la celda en toda agrupación y en la fila Total (salen de la misma lista).
- **R19 · Stock.** `stockHoy ≥ 0`; con los meses puente publicados, `venta_puente = 0`; las recepciones de `k'` o antes no se suman (ya están en el stock publicado); ninguna unidad cuenta a la vez en stock y en llegadas.
- **R20 · Llegadas.** «A dic» + «después» = Σ pendientes de entregas de compras borrador, confirmada y recibida de los GML de la lámina, **leídas a través de `leerRegistrosCompras` con `estados`** (la base falsa respeta el filtro: sin el parámetro, los borradores no aparecen y la prueba falla, B4); las vencidas caen en «a dic»; un lote en borrador sin reparto va a `sin_reparto`; el flujo de M8 sin el parámetro `estados` no cambia (pruebas de M8 intactas).
- **R21 · Importador idempotente.** Segunda pasada con los mismos archivos: 0 filas nuevas en todas las tablas; huérfanas y no resueltas listadas con motivo; `huella_previa` distinta → `409`; solo admin.
- **R35 · Importador frente a la forma real del prototipo.** El id de cada decisión sale del nombre del archivo; los usuarios a asignar son `por ∪ ajustado_por`; una «Otras» con GML de mundo vacío se crea con los resueltos (y con todos si se eligió `mundo_vacio_id`); `eq.det` no crea vínculos (grupos «por definir»); un mal clasificado marcado se guarda con su destino y no deja `mundos_mezclados`; la foto de una importada usa `ag` (no la base en vivo), `d27.benavides` y `proyeccion_id` nulo.

**Escritura (E2)**
- **R36 · Pesos por tienda (I5).** `pesos_gml` de un bloque suma el final del bloque y, para cada tienda, reparte su final en proporción a Claudio de cada GML en esa tienda (caso B); un GML desactivado redistribuye su peso; un mal clasificado recibe 0 en `Y+1` y su `vendido` en `Y`, y su destino recibe su parte (sin duplicar unidades, B5); una lámina con `mundos_mezclados` sin resolver se rechaza (`lamina_por_resolver`).
- **R37 · Vector2 sin cambios no se escribe ([D7], I6).** Fuente `vector2`, sin ajustes ni fijadas y vigente = foto ⇒ 0 registros de ese año cambian; vigente distinto ⇒ `vector2_cambio`; bloque de aperturas sin ajuste ni fijadas y Σ igual ⇒ no se escribe.
- **R38 · Proyección copiada (I9).** Lo escrito por la mesa en la proyección de origen y copiado con `copiar_de` no cuenta como ajeno (ni en TS ni en `MD009`) y, si coincide con lo aprobado, la lámina sale adoptable.
- **R22 · Cuadre por bloque.** Por lámina (con todas sus tandas) y año: Σ vigente de las filas base de `Y` + las de R511 de `Y` = `d_cierre.valor` (salvo `menor_que_vendido`, donde es Σ vendido); Σ vigente de las filas base de `Y+1` = `d_siguiente.tiendas`; Σ vigente de las filas de R512 de `Y+1` = `d_siguiente.aperturas`; exacto.
- **R23 · Año en curso.** Ningún registro de `Y` queda bajo su `vendido`; los meses reales hasta `k` no cambian; Σ meses = vigente en cada registro escrito (TS y `MD010`).
- **R24 · Mix escrito.** En cada GML y bloque de `Y+1`, la parte de cada agrupación con fila es su cuota del mix con la redistribución de §5.7 (±1 u).
- **R25 · Punto fijo («no cambió nada»).** Aplicar el plan de una lámina recién escrita da 0 registros distintos; adoptar no cambia ningún `updated_at`.
- **R26 · Solo lo de la lámina.** Los registros de otros GML (incluidas las filas de R511 y R512 de otras láminas y sus registros de B2) no cambian ni de valor ni de `updated_at`; solo se escriben los registros que cambian.
- **R27 · Manual ajeno [D4].** Con filas fijadas a mano por otra persona y sin la casilla, la lámina se omite; el planner recibe `403 manual_ajeno_requiere_admin` si la manda igual; la función rechaza (`MD009`) aunque el guard fallara.
- **R28 · Todo o nada por lote.** Un registro cambiado entre simulación y escritura (`MD007`), un número de filas distinto (`MD006`) o un recálculo (`MD003`) ⇒ ningún registro de la tanda cambia; reintento con el mismo `lote_id` → `repetido`; otro cuerpo → `lote_ajeno`.
- **R29 · Lote auditable.** Un `proyeccion_lotes` `mesa` por tanda con líneas de lámina, de registro (con `anterior`) y de total de tienda; inmutable; «Deshacer» restaura `anterior` de lo que nadie cambió después.
- **R30 · 07g, M14 y la cerrada.** «Reaprobar» de 07g no ofrece registros de un lote `mesa`; M14 clasifica «Mesa de decisión» (clase `mesa`, fuera de `CLASES_SIN_CAMBIAR`: no cuenta para la alerta de decisión masiva, I16) y el puente sigue exacto; ninguna operación de la mesa cambia una cerrada ni el flujo (comparación antes y después en la base falsa).

**Lecturas (E1)**
- **R39 · Más de 1 000 filas (I14).** Las lecturas de valores de corrida, estado de láminas y vínculos no se cortan en 1 000: pasan por `mesa_leer_corrida`, `mesa_estado_laminas` o `leerTodo` (prueba con la base falsa de 1 500 vínculos y 6 000 valores); el listado nunca selecciona `foto` (prueba estática sobre `consultas.ts`).

### 5.14 Casos borde

| Caso | Comportamiento |
|---|---|
| Se publica un mes nuevo | Aviso y «Recalcular Claudio»; aprobadas fijas [D2]; pendientes con la corrida nueva; ajustes guardados se conservan con aviso |
| Se publica diciembre (`k' = 12`) | `resto25 = 0`: el cierre es el real; la mesa del año `Y` sigue hasta que se publique enero de `Y+1`; entonces `Y` pasa a ser el año siguiente y la mesa de `Y` queda de solo lectura (sus decisiones siguen y se pueden escribir mientras haya una proyección en trabajo de ese año) |
| No hay proyección en trabajo del año | Vector2 «—», Benavides solo con cifra escrita (`apertura_requerida` si falta), escritura deshabilitada; se puede aprobar |
| Sin ninguna corrida `motor` del año | Estado vacío con «Recalcular Claudio»; las importadas se consultan con la corrida `prototipo` |
| Se vuelve a publicar un mes con el mismo `k'` | Aviso `cargas_cambiaron`; la vigente sigue hasta recalcular |
| Planner pide otros parámetros | `403 parametros_solo_admin`; puede recalcular con los vigentes |
| Aprobación → retiro → ajustes | `con_ajustes`; nada se escribe hasta otra aprobación |
| Se publica enero de `Y+1` | La mesa de `Y` queda de solo lectura (`?anio=`); sus aprobaciones se pueden escribir mientras haya proyección en trabajo de `Y` |
| Tienda que cierra en `Y+1` | Aparte, no suma ni se escribe (`tienda_cierra`) |
| Lámina con dos mundos sin resolver | Se ajusta y aprueba; E2 la rechaza (`lamina_por_resolver`) |
| GML mal clasificado (pijamas RI) | Su 2027 va a su destino; él queda en 0 en `Y+1` (E2) |
| Importada con fijadas que suman más de 100 | Normalizada ÷ suma con aviso `mix_normalizado` [D5] |
| Fuente Vector2 sin cambios ni ajustes | Ese año no se escribe [D7]; si Vector2 cambió, `vector2_cambio` |
| Proyección copiada después de escribir | Las láminas salen adoptables; lo escrito por la mesa no cuenta como ajeno (I9) |
| GML con más de 300 registros | Va solo en su tanda (tope duro 2 000) |
| Dos proyecciones en trabajo del año | Selector; la decisión no cambia; el estado de escritura es por proyección |
| Lámina sin Luis | Opción deshabilitada «sin plan»; filtro «Con Luis» no la muestra |
| Luis agrupa varias láminas | Cifra en la nota de cada una, no elegible (`409 luis_no_elegible`) |
| Agrupación sin venta en tres años | Aparece con 0 %; se le puede fijar un % |
| Las fijadas suman más de 100 | Libres en 0; no se aprueba (`mix_invalido`) |
| R512 sin fila de una agrupación con mix > 0 | Se reparte entre las existentes con aviso `mix_sin_fila` (el total escrito de esa agrupación puede diferir de las 2027 u de la pantalla, que reparten tiendas + Benavides juntos) |
| Aprobado de 2026 menor que lo vendido | Cada fila en su vendido, aviso `menor_que_vendido`, se escribe igual |
| Fila fijada a mano por otra persona | Admin: casilla por lámina con cuántas y de quién; planner: lámina omitida |
| Lámina escrita y después alguien cambia una fila en Por línea | `deriva` en la validación; no se reescribe salvo que se marque |
| Proyección recalculada entre simulación y escritura | `409 datos_cambiaron`, nada escrito |
| «Otras líneas menores» con decenas de GML | Varias tandas; si una falla, «Reintentar lo pendiente» |
| Decisión del prototipo de una lámina que ya no existe | Huérfana, listada, no se importa |
| GML de la lámina desactivado | Tachado, no suma, no se escribe; la decisión queda |
| Compras infantiles sin subgénero | Aviso en las columnas de llegadas, sin ceros |
| Stock negativo por el puente | 0 (spec §1) |

---

## 6. Criterios de aceptación / hito de prueba

### 6.1 Caso sintético (`tests/mesa.fixture.ts`; todas las cifras inventadas)

**Tiendas** (`Y = 2026`, `k'` = noviembre, corte 30-nov, `α = 1`): T1, T2 y T3 antiguas (`M(2026)`); T4 abrió el 2025-11-20 (`N(2026).nuevas_anterior`, `M(2027)`: la «R511»); T5 abre el 2027-06-15 (`N(2027).aperturas`: la «Benavides»); un CD con venta y stock (nunca entra en el motor; sí en el stock).

**A · Motor, lámina L1 = GML G1 (todo el año).** En la temporada «todo el año» hay además G5, solo en T1 (`W25` = 200, `W26` = 180, oct–nov 2025 = 80, dic 2025 = 60).

| G1 | `W25` (jul–nov 25) | oct–nov 25 | dic 25 | `y25` | ene–jun 26 | `W26` (jul–nov 26) | real 26 (ene–nov) |
|---|---|---|---|---|---|---|---|
| T1 | 500 | 220 | 200 | 1 200 | 600 | 550 | 1 150 |
| T2 | 250 | 110 | 100 | 600 | 300 | 200 | 500 |
| T3 | 50 | 22 | 20 | 120 | 50 | 70 | 120 |
| T4 | — | — | — | (solo nov–dic) | 190 | 210 | 400 (oct–nov 26 = 90) |

Esperado con los parámetros por defecto: **`T_temp` = (820 + 180) ÷ (800 + 200) = 1**; `T_g(G1)` = (820 + 500) ÷ (800 + 500) = 1,015385; `T_sg` = 1,080473 / 0,880769 / 1,111538. **Cierre 2026:** T1 = 1 150 + 200 × 1,080473 = **1 366**; T2 = 500 + 100 × 0,880769 = **588**; T3 = 120 + 20 × 1,111538 = **142**; T4 (nueva): `R_temp` = (320 + 60) ÷ (352 + 80) = 0,879630, `R_g` = (320 + 300 × 0,879630) ÷ (352 + 300) = 0,895535, cierre = 400 + 90 × 0,895535 = **481**. **2027:** T1 = 1 200 × 1,080473 = **1 297**; T2 = **528**; T3 tiene `W25` = 50 < 100 ⇒ anualizada: `peso` = 800 ÷ 1 920 = 0,416667, 70 ÷ 0,416667 = **168**; T4 = 210 ÷ 0,416667 = **504**. **Tiendas actuales L1: cierre 2026 = 2 577 (antiguas 2 096 + T4 481); 2027 = 2 497.** T5 (Benavides) = **300** (Vector2 de sus filas de G1). Total 2027 = **2 797**. Variantes (R7): con `peso_anualizar = 'red_temporada'` T3 cambia; con `ritmo_min = 0,9`, T2 queda acotada en 0,9 con aviso.

**B · Ajustes (spec §5.4).** Corregir T1 2027 de **1 297 a 1 100** y Benavides de **300 a 360**: tiendas actuales **2 300**, Benavides **360**, total **2 660**; la opción Claudio de 2027 muestra 2 300; vaciar la celda de T1 vuelve a 1 297 y 2 497. En una lámina L2 = Ga + Gb con Claudio de 2027 en T1 de 300 (Ga) y 100 (Gb) y en T2 de 0 (Ga) y 400 (Gb), ajustar T1 a 500 y dejar T2 en 400: bloque base = **900**; los pesos **por tienda** (I5) dan T1 → 375 / 125 y T2 → 0 / 400, es decir `pesos_gml.base` = **Ga 375 · Gb 525**. (Con el peso de cada GML en el bloque, la regla descartada, saldría 337,5 / 562,5: le quitaría a Ga parte del ajuste de T1.)

**C · Mix (spec §5.5, §10).** Venta de tiendas de L1 en 2026 ene–nov por agrupación: Premium 0, Reconocido 200, Valor 300, Mid Value 1 500, Ultra Low 0 ⇒ mix base **0 / 10 / 15 / 75 / 0 %**. Fijar **Valor 20 %**: Reconocido 80 × 10/85 = **9,4 %**, Mid Value **70,6 %**, Premium y Ultra Low **0 %**; suma 100. Con el total vigente **2 797** (Claudio + Benavides): **Reconocido 263, Valor 560, Mid Value 1 974** (suma 2 797; Valor = 20 % ± 1). Fijar Reconocido 10, Valor 15 y Mid Value 70 deja libres Premium y Ultra Low con base 0 ⇒ quedan en 0, el mix suma 95: se guarda como ajuste con `mix_no_suma` pero «Aprobar» responde `400 mix_invalido`. Aprobar L1 y después cambiar T1 a 1 100 con «Guardar y volver a aprobar»: las 2027 u se recalculan sobre 2 300 + 300 = 2 600 (Valor 520).

**C2 · Mix por GML [D6] y mix importado [D5].** L2 sin agrupaciones fijadas, con venta de `Y` ene–`k'`: Ga = Premium 80 y Valor 20; Gb = Valor 400. Cada GML con su base: Ga 80 % / 20 %, Gb 0 % / 100 %; con los totales 2027 de B (375 y 525): **Premium 300, Valor 600** (Ga 300 / 75, Gb 525). Con un solo mix de lámina (base agregada 16 % / 84 %) saldría 144 / 756: la prueba fija que no se use. Fijar Valor 50 % en L2 apaga `mix_por_gml` y aplica el mix de la lámina a los dos. **Importada:** un documento con Reconocido 60 y Valor 50 fijados (suman 110) se importa con `mix_efectivo` **54,5 / 45,5** y las demás en 0, `mix_normalizado = true` y aviso; en la mesa de Vector2, fijar esos mismos valores da `mix_invalido` al aprobar.

**D · Stock y llegadas (spec §6), con `k'` = octubre y hoy = 2-dic (puente = noviembre).** G1 × Valor: stock de octubre = CD 250 + tiendas 150 = **400**; recepción de noviembre = **50** (una recepción de octubre no se suma: ya está en el stock publicado); venta proyectada de noviembre de las filas Valor = **120** ⇒ **stock hoy = 330**. Llegadas: C-0101 confirmada, entrega de octubre con 100 pendientes (vencida: «por ingresar», en aduana); C-0102 confirmada, diciembre, 200 (en tránsito); C-0103 **borrador**, febrero de 2027, 300 («estimado»); C-0104 confirmada, marzo de 2027, 150 programadas con 50 canceladas (100, por embarcar) ⇒ **por llegar a dic = 300**, **2027 en adelante = 400**; el detalle de cada celda suma exactamente eso. Con 2027 u de Valor = 560: **cobertura = (330 + 300 + 400) ÷ (560 ÷ 12) = 22,1 meses**. Con stock 30, sin recepciones y venta puente 120 ⇒ **0**, no −90. Lámina infantil sin líneas propias y con líneas infantiles sin subgénero ⇒ aviso, sin ceros. **C-0103 es borrador:** la base falsa lo devuelve solo si `leerRegistrosCompras` recibe `estados` con `borrador`; sin el parámetro, «2027 en adelante» daría 100 y la prueba falla (B4). Un lote en borrador sin reparto guardado (C-0105, 40 u) no entra en ninguna agrupación y aparece en la nota «40 u sin reparto».

**E · Versiones.** L1 importada del prototipo (v1 `aprobacion`, Claudio / Claudio, autor el perfil asignado, `fecha_origen` del documento); guardar el ajuste de T1 «sin aprobar» → v2 `ajustes`, estado «aprobada con cambios»; «Guardar y volver a aprobar» → v3 `aprobacion` con 2 300 + 360; dos aprobaciones simultáneas con versión vista 3 → una `201` (v4) y otra `409 lamina_cambio`; un `update` sobre v1 falla también con `service_role`. **Retiro (I3):** retirar v4 → v5 `retiro` con las tiendas de v4 copiadas, estado `con_ajustes` (trae ajustes), `aprobacionVigente = null`; guardar otro ajuste → v6 `ajustes`, sigue `con_ajustes` y la simulación de E2 no la incluye. Publicar diciembre y recalcular: L1 (aprobada) conserva 2 300 + 360 y su foto; una lámina pendiente cambia sus cifras.

**F · Escritura (E2), L1 aprobada en v1** (`d_cierre` 2 577; `d_siguiente` 2 497 + 300; mix Valor 20 % fijado) en una proyección en trabajo con, para G1:
- **2027, filas base:** Reconocido (vigente 250), Valor (vigente 500), Mid Value (vigente 1 800); no hay filas Premium ni Ultra Low. Total del bloque **2 497** ⇒ **235 / 499 / 1 763**.
- **2027, filas de T5:** solo Valor y Mid Value. Total **300**: la cuota de Reconocido se reparte entre las dos en proporción a 20 : 70,6 ⇒ **66 / 234**, aviso `mix_sin_fila`.
- **2026, filas base:** Reconocido (vigente 230, vendido 190), Valor (490, 400), Mid Value (1 490, 1 300). Total **2 096**: piso 1 890, resto 206 por 40 : 90 : 190 ⇒ **216 / 458 / 1 422**; meses de enero a `k` intactos.
- **2026, filas de T4:** una fila Mid Value (escalada, vigente 400, vendido 380) y total decidido de T4 `D = 3 000` ⇒ fila **481**, `D' = max(3 000 + 81, Σ fijadas) = 3 081`; las filas de T4 de otros GML no cambian.
- **Manual ajeno:** si Valor 2027 estaba fijada a mano en 520 por «Planner B», como planner la lámina sale «omitida: 1 fila de Planner B» (`403` si se manda igual); como admin con la casilla, se escribe 499 y la línea guarda `anterior` (520, manual, Planner B).
- Un lote `mesa` con una línea de lámina (`escrita`, valor 2 797), una por registro y una por cada total de tienda; Σ meses = vigente en todos; R22 exacto; «Reaprobar» de 07g no ofrece esas filas; M14 muestra «Mesa de decisión».
- **No cambió nada:** volver a simular da L1 «sin cambios», **0 filas distintas**. Una lámina L2 escrita a mano igual que lo aprobado (una fila con 1 u de diferencia) es **adoptable**; adoptarla crea solo la línea de lámina y ningún `updated_at` cambia. Cambiar en Por línea una fila de L1 ⇒ L1 aparece en «Deriva».
- **Concurrencia:** otra persona cambia la fila Valor entre la simulación y la escritura ⇒ `409 cambio_concurrente` y **nada** de la tanda cambia; desactivar una fila de G1 ⇒ `filas_cambiaron`.
- **[D7]:** L4 = G4 aprobada con fuente Vector2 en los dos años, sin ajustes ni fijadas, y Vector2 igual que al aprobar ⇒ 0 registros escritos, la lámina sale «sin cambios» con «no se toca»; subir una fila de G4 en Por línea ⇒ `vector2_cambio`.
- **Mal clasificado (B5):** L5 = Gr (destino) + Gu (`mal_clasificado` → Gr), aprobada con 2027 tiendas 1 000: Gr recibe **1 000** y Gu **0** en `Y+1`; en `Y`, Gu queda en su `vendido`. L6 con dos mundos sin resolver ⇒ rechazo `lamina_por_resolver`.
- **Proyección copiada (I9):** copiar con `copiar_de` la proyección donde se escribió L1 ⇒ en la copia, las filas de L1 tienen `decision_lote_id` nulo y nota «Mesa de decisión…»; la simulación no las cuenta como ajenas y L1 sale adoptable.
- **Deshacer** el lote: Reconocido, Valor y Mid Value vuelven a 250 / 500 / 1 800 con su origen y lote de antes; T4 vuelve a `D = 3 000`.

**G · Dividir (E3).** L3 = Ga + Gb + Gc aprobada, con T1 2027 ajustada a 600 (Claudio 400 / 90 / 10) y Benavides 120 (`d512` 80 / 15 / 5): las tres láminas nuevas quedan aprobadas con T1 = **480 / 108 / 12** y Benavides **96 / 18 / 6**; las sumas de 2026 y 2027 son las de L3 y cuadran por GML con lo escrito; L3 queda inactiva con sus versiones.

**H · Importador.** Un `datos.json` sintético con seis láminas —una con dos GML, una «Otras» con tres GML de los que uno trae mundo vacío («NIÑAS ·  · LÍNEA X»), una de un solo GML que no existe en el árbol, una con dos mundos, una con un GML de otro mundo que se marca mal clasificado y una con grupos de GMLE (`eq.det` en texto libre)— y seis documentos sin `id` (los ids salen de los nombres de archivo: uno huérfano, uno ya importado, uno con un `por` sin perfil, uno que solo trae `ajustado_por`, uno con mix de fijadas que suman 110 y uno con `eqmix`). La vista previa da: 5 láminas nuevas y 1 no resuelta; la «Otras» se crea con 2 GML y lista 1 no resuelto (con 3 si se elige `mundo_vacio_id`); 1 con `mundos_mezclados`; 1 mal clasificado propuesto; grupos «por definir»; 1 huérfana, 1 ya importada, 1 con mix normalizado; `usuarios_sin_perfil` hasta asignar los **dos** identificadores (`por` y `ajustado_por`). Importar crea lo esperado (la foto con `ag`, `d27.benavides` y `proyeccion_id` nulo; los valores en `mesa_valores_prototipo`); repetir crea 0 filas.

### 6.2 Hito (Javier y Cowork; sección **W** de `docs/pruebas/cowork-checklist.md`)

**E1 (`0.22.0 · M7 k`)**
1. Octubre y noviembre publicados en M5 (por la plataforma, spec §11). Importar el prototipo como admin: asignar los usuarios (`por` y `ajustado_por`), elegir el mundo vacío (con el resultado de QA), confirmar el mal clasificado propuesto de la lámina de pijamas RI, revisar la vista previa (huérfanas, no resueltas, «Otras» completas o parciales, dos láminas de Hombre con dos mundos, las dos aprobaciones con mix normalizado), importar; repetir y ver «No había nada nuevo». Abrir una importada aprobada: tabla por tienda con la corrida del prototipo y mix de la foto; «Comparar con la corrida vigente».
2. «Recalcular Claudio» con el corte de noviembre; comparar con la salida de `engine.py` **al mismo corte** (§11, P11) ±0,5 % por género y en una lámina grande, fuera del repo (§6.3).
3. Recorrer Hombre, Mujer e Infantil: filtro de mundo (solo láminas de ese mundo), orden por 2027, «Otras» al final, ninguna lámina de Mujer con dos mundos.
4. En una lámina grande: ajustar una tienda y Benavides, ver totales y 2027 u por agrupación recalcularse; fijar el mix de una agrupación y ver el resto escalar; todas las agrupaciones activas siempre.
5. Stock y llegadas de una lámina grande contra lo que Javier sabe de sus compras (spec §10, cifras fuera del repo); la ventana flotante con mouse, tacto y teclado, total = celda; una lámina infantil con el aviso.
6. Aprobar como admin y como planner; «Guardar sin aprobar» y «Guardar y volver a aprobar»; retirar y ver que los ajustes siguen; ver las versiones. Como planner, intentar recalcular con otros parámetros (`403`).
7. Descargar el Excel y revisar las cinco hojas, Benavides aparte y agrupaciones en cero omitidas.
8. En un teléfono (390 px): lista, lámina, editar una celda, ventana flotante, aprobar.

**E2 (`0.22.1`)**
9. «Escribir todas las aprobadas pendientes» en la proyección en trabajo: ver «no cambió nada», nuevas, cambiadas, adoptables (las escritas a mano antes del 25-nov y las tres divididas que cuadran) y las cifras fijadas a mano por persona; adoptar las adoptables; escribir; comprobar en Proyección que Σ decidido de las filas base + R511 es lo aprobado de tiendas actuales y R512 lo de Benavides, y que 2026 ene–`k` no cambió.
10. Volver a simular: todo «sin cambios», 0 filas. Cambiar una fila en Por línea: aparece en «Deriva». Deshacer un lote.
11. Como planner, una lámina con cifras de otra persona sale omitida; como admin, la casilla dice cuántas y de quién.
12. El menú de la opción B; M14 con «Mesa de decisión» (y sin alerta de decisión masiva por esas filas); «Reaprobar» de 07g sin esas filas; cerrar la proyección y ver el flujo.
12b. La lámina de pijamas RI escrita: su GML urbano en 0 en `Y+1`; una lámina con fuente Vector2 sin cambios sale «no se toca».

**E3 (`0.22.2`)**
13. Separar las dos láminas de Hombre con dos mundos con «Dividir» (después se pueden escribir); dividir una aprobada y ver que cuadra por GML con lo escrito; marcar a mano otro GML mal clasificado y ver su 2027 en 0 al escribir; definir las equivalencias de los grupos de GMLE importados y editar su mix.

Siempre: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build` y `npm run humos`; `APP_VERSION` de cada entrega.

### 6.3 Las cifras reales: fuera del repositorio

Las cifras de la spec §10 (stock y llegadas de una lámina, el cuadre de la división por GML), los totales del prototipo y las salidas de `engine.py` **no se escriben** en fichas, pruebas, fixtures, commits ni `docs/`. QA y el hito las comprueban contra la base con una hoja que el coordinador guarda en `datos/` (ignorada). **Ojo al comparar:** el prototipo cortó el 12 de noviembre con un Excel de venta diaria; la mesa corta a fin de noviembre con M5 [D3]. Sus Claudio no son iguales por diseño: la comparación válida es contra `engine.py` corrido al mismo corte (P11), y la corrida `prototipo` importada sirve para ver la diferencia lámina por lámina en la pestaña Corridas.

### 6.4 Seguridad (la revisa `seguridad`, sonnet, solo lectura)

- Cada handler de `src/app/api/mesa/` empieza con su guard; importar con `requireAdmin`; recalcular con otros parámetros con `requireAdmin` [D8]; escribir (E2) con `requirePlanner` y `requireAdmin` cuando se sobrescriben cifras ajenas (y la función lo vuelve a comprobar, `MD009`, con la misma excepción de lo copiado por la mesa, I9); ninguna ruta con `requireUser` (decisión 113).
- Perfil, nombre y rol de la sesión; valores, fuentes, foto y mix efectivo los recalcula el servidor; el cliente nunca manda la foto.
- Tablas nuevas con RLS sin políticas; `anon` y `authenticated` sin privilegios; inmutabilidad (por fila y por sentencia) en `decisiones_lamina`, `mesa_valores_tienda` y `mesa_valores_prototipo`; columnas de `mesa_corridas` inmutables salvo `activo`; `check (rol in ('admin','planner'))`.
- Funciones `security invoker`, `search_path = ''`, `execute` solo `service_role`; las de lectura `stable`; `mesa_venta_motor` no lee `stock_valorizado`; costo y margen solo para admin y planner.
- Límites: ≤ 400 láminas y 400 decisiones por importación, ≤ 60 celdas por ajuste, ≤ 300 registros por tanda (un GML solo, ≤ 2 000), ≤ 60 láminas por tanda, notas ≤ 1 000, `foto` ≤ 256 KB (subido de 128 a 256 KB al construir la 0044: 200 GML × 8 agrupaciones ≈ 135 KB), cuerpo ≤ `MAX_BYTES_CUERPO`. Las rutas de E1 no escriben ningún registro de proyección (prueba estática: ningún archivo de E1 nombra `proyeccion_fila_anios` ni `proyeccion_lotes`). Los archivos se leen en el navegador; el servidor recibe filas tipadas. `500` sin detalles.

---

## 7. Fuera de alcance

- **Carga parcial del mes en curso** y venta diaria [D3]: la mesa corta en el último mes publicado.
- **Reimportar el plan de Luis desde su Excel «AGRUP MARCA»** (o un CSV): en E1 `plan_luis` solo se carga desde el prototipo; un importador propio es una entrega corta posterior (la tabla ya admite `origen = 'csv'`).
- **Crear filas de proyección** para una agrupación con mix > 0 sin fila (S8): se reparte con aviso; crear filas es de M7.
- **Corregir el motor por stock y por marcas nuevas** (spec §11): solo avisos (`posible_quiebre`, `crecimiento_alto`).
- **Reclasificar compras y corregir el maestro** de un GML mal clasificado (spec §3.4 y §11): es de Compras y de Árbol; la mesa lo muestra y escribe bien.
- **Registrar el subgénero de las compras infantiles** (spec §11): es de Compras; la mesa avisa.
- **Detalle por tienda en el flujo de M8**, en 07f o en la atribución de M14 (decisión 111 sin cambios).
- **Deshacer parcial** (una lámina de un lote de varias): se deshace el lote entero.
- **Unir láminas** (lo inverso de dividir); editar el id de una lámina (nunca).
- **Venta por equivalencia de los grupos de GMLE**: se diseña y construye en E3 junto con su editor (I2); en E1 los grupos importados quedan «por definir».
- **Tiempo real** por canales; sondeo periódico.
- **Escribir en una cerrada** o en otro año que no sea el de la mesa.
- La opción C de simplificación (§1.2).

---

## 8. Entregas

| Entrega | Versión | Migración | Contenido |
|---|---|---|---|
| E1 (E1a construida; E1b, siguiente) | **`0.22.0 · M7 k`** (E1a); E1b, hoy `0.22.1 · M7 l` | **`0044_mesa_decision.sql`** (siguiente libre tras la `0043` de 07i, ya aplicada) | §2.1 y las funciones E1 de §2.3 (**sin** `aplicar_decision_mesa`, sin `tablero_proyeccion` y sin tocar `proyeccion_lote_filas`); §3.1; §4.1 a §4.6; §5.1 a §5.6, §5.11 y §5.12; Excel; los dos parámetros `estados` (`leerRegistrosCompras` e `ingresosPorFila`). Requiere la `0043` aplicada (`venta_seguimiento`; hecho según el coordinador), no el código de la `0.21.0`, y octubre y noviembre publicados. |
| E2 | hoy **`0.22.2 · M7 m`** (decisión 196; la ficha reservaba `0.22.1`) | la siguiente libre, hoy **`0046`** (la `0045` la tomó el plan de `mesa_venta_motor`, decisión 202) | §2.2 y `aplicar_decision_mesa`; §3.2 (escritura, adoptar, deshacer, historial), §4.7, §4.8, §5.7 a §5.9 (con el mal clasificado del paso 2 y `lamina_por_resolver`); exclusión de lotes `mesa` en «Reaprobar» de 07g; clase `mesa` en M14 (SQL y TypeScript, I16); `Badge` en Por línea; aviso al cerrar o archivar. Precedente de versión de parche con migración: `0.16.1 · M7 d` con la `0033`. |
| E3 | hoy **`0.22.3 · M7 n`** (la ficha reservaba `0.22.2`) | ninguna (si la venta por equivalencia necesita una función, la siguiente libre) | §3.2 (dividir, composición, grupos de GMLE), §4.9, §5.10. |

**Por qué la escritura sale de E1** (I13, [D10]): meterla en la `0044` dejaba código sin llamador bajo auditoría y fijaba el contrato de las líneas de lote antes de que existiera su productor. **Si E1 resulta larga**, el coordinador puede partirla en E1a (todo menos stock, llegadas y Excel) y E1b (esos tres), las dos con la `0044`; E1b toma la siguiente versión libre. **Así se hizo** (decisión 201): E1a es la `0.22.0 · M7 k`, con la `0044` y la `0045`; E1b va sin migración. Si otra entrega con migración cierra antes que E1 o E2 (08b-2, 08c E2), toman los números siguientes y lo anotan en `docs/PLAN.md`.

**Excel** (`src/lib/mesa/excel.ts`, navegador, SheetJS bajo demanda; `mesa-decision-<Y+1>.xlsx`; spec §9): **`plan`** (una fila por lámina: grupo, género, mundo, título, GML, temporada, 2025 real, 2026 al corte; cierre 2026 Claudio con ajustes / Vector2 / Luis / aprobado / fuente; 2027 tiendas Claudio con ajustes / Vector2 sin Benavides / Luis; Benavides Vector2 / final; aprobado tiendas / Benavides / total / fuente; ajustes por tienda, mix fijado, nota, quién, rol, cuándo, versión, estado y —desde E2— estado de escritura); **`tiendas`** (lámina × tienda: historia, mismo periodo, margen, cierre y 2027 propuesto y final, y una fila de Benavides por lámina marcada «apertura»); **`agrupaciones`** (lámina × agrupación: 2024–2026 u y %, mix 2027, 2027 u, stock hoy, por llegar a dic, después, cobertura, base del mix y si es aprobado; **omite las agrupaciones en cero en todo**); **`gmle`** (lámina × grupo); **`notas`** (fuentes, corte de la corrida y parámetros, proyección de Vector2 y su fecha, plan de Luis por archivo, fecha del stock y meses puente, la convención «Benavides no suma en tiendas actuales; total = tiendas actuales + Benavides»).

---

## 9. Plan de pruebas

| Archivo | Qué cubre | Dueño | Entrega |
|---|---|---|---|
| `tests/mesa.fixture.ts` · `tests/mesa.fake-db.ts` | Casos A–H de §6.1 y variantes | `backend` | E1 (F en E2, G en E3) |
| `tests/mesa.motor.test.ts` | R1–R9, caso A, cada variante de §5.1.4 | `backend` | E1 |
| `tests/mesa.fuentes.test.ts` | `cifrasLamina`, Luis elegible / de grupo / con aperturas, Benavides vivo, caso B | `backend` | E1 |
| `tests/mesa.mix.test.ts` | R16, R17, R34, casos C y C2, bordes (fijadas > 100, libres de base 0, sin venta en tres años, `mixPorGml`, `mixPrototipo`) | `backend` | E1 |
| `tests/mesa.stock.test.ts` | R18–R20, caso D, `estadoLogistico`, `mesesPuente` (incluido cambio de año), infantil | `backend` | E1 |
| `tests/mesa.decisiones.test.ts` | R12–R15, R33, caso E (con el retiro), estados, «guardar y volver a aprobar», `diferenciasEntreVersiones`, `pesosGml` (caso B, R36 en su parte de E1) | `backend` | E1 |
| `tests/mesa.corridas.test.ts` | R31, R32: huella con la vigente, candado, parámetros solo admin, `cargas_cambiaron`, cierres de tienda, `mes_faltante` desde `Y−1` | `backend` | E1 |
| `tests/mesa.laminas.test.ts` | R10, R11, cobertura, avisos de «Otras» | `backend` | E1 |
| `tests/mesa.importar.test.ts` | R21, R35, caso H, `normalizarPrototipo`, `normalizarDecision`, `leerNombreGml`, `esOtras`, `fotoDePrototipo`, descuadres | `backend` | E1 |
| `tests/mesa.rutas.test.ts` y `tests/api.guards.roles.test.ts` (casos nuevos) | Guards reales (importar solo admin; comprador `403` en todo), errores de §3.5, semáforo `503` | `backend` | E1–E3 |
| `tests/mesa.estatico.test.ts` | Guard primero; único archivo de base (`consultas.ts`); sin literales de año ni mes en el motor ni en los textos; `registrar_decision_lamina` única escritura de decisiones; E1 no nombra tablas de proyección; (E2) lista de columnas de la escritura igual a la de 07g | `backend` | E1 (+E2) |
| `tests/flujo.ingresos.test.ts` (ampliado) y `tests/flujo.consultas.test.ts` (nuevo o ampliado) | `estados` por defecto = comportamiento actual en `ingresosPorFila` **y** en `leerRegistrosCompras`; con borradores, los lee (B4) | `backend` | E1 |
| `tests/mesa.lecturas.test.ts` | R39: valores de corrida, estado de láminas y vínculos de más de 1 000 filas; el listado sin `foto` | `backend` | E1 |
| `tests/mesa.escritura.test.ts` | R22–R30, R36–R38, caso F (bloques, mix, piso, R511, R512, manual propio y ajeno, punto fijo, adopción, deriva, tandas, deshacer, [D7], mal clasificado, proyección copiada) | `backend` | E2 |
| `tests/aprobacion.*` (ajuste) | «Reaprobar» excluye lotes `mesa` | `backend` | E2 |
| `tests/direccion.*` (ajuste) | Clase `mesa`: arreglos, etiqueta, fuera de `CLASES_SIN_CAMBIAR`, analizador que tolera su ausencia | `backend` | E2 |
| `tests/mesa.dividir.test.ts` | Caso G, cuadre por GML, mal clasificado en la escritura, grupos de GMLE | `backend` | E3 |
| `tests/mesa.vista.test.ts` | Vista pura: lista, orden, filtros en la URL, tabla por tienda, «—», totales, mix en vivo, popover = celda, Excel (5 hojas, Benavides aparte, agrupaciones en cero omitidas) | `frontend` | E1 (+E2, E3) |
| `tests/mesa.render.test.ts` | Roles, botones, 390 px, `409 lamina_cambio`, diálogo de guardar sobre aprobada, casilla de manual ajeno solo admin | `frontend` | E1–E2 |
| `tests/nav.test.ts` (ampliado) | Menú de la opción B: mismas rutas autorizadas por rol | `frontend` | E2 |
| `scripts/humo-0044.sql` | Tablas, checks, únicos parciales (incluido `lamina_grupo_equivalencias`), inmutabilidad (también `truncate`) de las tres tablas de solo inserción, privilegios, `guardar_corrida_mesa` (huella de la vigente y candado), `mesa_leer_corrida` y `mesa_estado_laminas` (sin `foto`; retiro), `registrar_decision_lamina` (concurrencia, retiro que copia), `importar_mesa_prototipo` (dos pasadas = 0; valores en `mesa_valores_prototipo`), tamaño de una `foto` de 200 GML, dos aplicaciones de la migración | `datos` | E1 |
| `scripts/humo-0045.sql` | Columnas nuevas de `proyeccion_lote_filas`, `aplicar_decision_mesa` con el caso F (incluidos `MD006`, `MD007`, `MD009` con la excepción de lo copiado y un `revertir_mesa`), `tablero_proyeccion` con la clase `mesa` y el humo de M14 repetido, dos aplicaciones | `datos` | E2 |
| `tests/mesa.qa.test.ts` | Casos borde de §5.14 que falten | `qa` | E1–E3 |

---

## 10. Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| R1 | El motor no reproduce `engine.py` porque la spec resume las fórmulas. | Cada supuesto es una perilla (§5.1.4); P1–P11 de §11 a Cowork; QA compara al mismo corte; ajuste con `VERSION_MOTOR = 2`, sin migración. |
| R2 | Comparar Claudio de Vector2 (corte fin de mes, M5) con el del prototipo (12-nov, Excel) y concluir que está mal. | §6.3 lo explica; la corrida `prototipo` se muestra al lado en Corridas. |
| R3 | La proyección en trabajo trae cientos de cifras fijadas a mano por el planner: muchas láminas quedan omitidas para el planner. | Por defecto escribe el admin (Javier aprueba); la vista previa agrupa por persona; sin «pisar» por fila. Si molesta, [D4] es un guard. |
| R4 | Una fila de la proyección sin la agrupación que pide el mix (sobre todo en R512) deja el total por agrupación escrito distinto del de la pantalla. | Aviso `mix_sin_fila` en la simulación y en el lote; crear filas queda fuera (S8). |
| R5 | `deriva` masiva después de un recálculo con más meses reales (filas bajo lo vendido). | La validación lo dice con causa; no se reescribe solo; el piso de M7 ya evita la mayoría. |
| R6 | La foto fija [D2] deja aprobaciones con un cierre 2026 viejo cuando llegan meses reales. | El cierre escrito nunca baja de lo vendido (piso); la lámina muestra «aprobada con la corrida de *mes*» y se puede reaprobar en un clic. |
| R7 | Tamaño de las lecturas (venta motor, Vector2 de todas las láminas, stock y compras de todas las láminas para el Excel). | Funciones con cubetas y sumas en SQL; caché por corrida (inmutable) y por `calculado_at`; semáforo compartido; mediciones de Q8 y tras aplicar la `0044`. |
| R8 | El importador asigna mal un autor (identificadores del prototipo sin nombre). | Asignación explícita por el admin en la vista previa, con el número de decisiones de cada uno; `fecha_origen` conserva cuándo. |
| R9 | Compras infantiles sin subgénero: la cobertura de Infantil es engañosa. | Aviso en vez de ceros; arreglarlo es de Compras (§7). |
| R10 | `venta_seguimiento` (07i) no sirve para la mesa o el código de 07i se retrasa. | Hecho por lectura de código (revisión): acepta rangos de distinta longitud (`0043`, filtros independientes) y sin `proyeccion_id` da todo a nivel GML; la `0043` ya está aplicada, así que E1 no espera al código de 07i. Si aun así no sirviera, `datos` añade en la `0044` una lectura `mesa_venta_agrupacion` con el mismo contrato de salida. |
| R11 | `tablero_proyeccion` es una función grande de M14: reescribirla puede romper el tablero. | Va en la `0045` de E2 con su llamador; `datos` cambia solo la clasificación (diff mínimo, revisado por `seguridad`); el humo de M14 se repite; el TypeScript de M14 tolera la clave ausente. |
| R12 | La forma real de los archivos del prototipo no es la que asume el importador (la revisión encontró cuatro diferencias). | El esquema se ajustó a lo verificado (ids por archivo, `ag`, mundo vacío, «Otras» parciales, `eq.det` libre, `ajustado_por`); el hito importa los archivos reales y repasa la vista previa antes de confirmar. |
| R13 | `foto` crece con `mix_por_gml` en las «Otras». | Se omiten los ceros; tope de 256 KB (subido de 128 a 256 KB al construir la 0044: 200 GML × 8 agrupaciones ≈ 135 KB), medido en el humo con 200 GML. |

---

## 11. Pendiente de Cowork

Cowork debe entregar **`como-se-construyo-mesa-decision-gml-2027.md` §3** y **`engine.py`** (y, si existe, `build.py`). Hasta entonces el motor se construye con los supuestos de la columna «Defecto»; cada respuesta se traduce a un parámetro o variante de §5.1.4.

| # | Pregunta concreta | Defecto con que se construye | Perilla |
|---|---|---|---|
| P1 | **Definición exacta de `W25` y `W26`**: ¿ventana de julio al corte (con corte a fin de noviembre, jul–nov) o los últimos *n* meses? ¿`K` = 500 y `k` = 150 fijos? ¿límites 0,25–6 sobre `T_sg` y también sobre `T_g`? | jul–corte; 500 y 150; límites solo sobre `T_sg` y el ritmo de `Y+1` | `mes_inicio_ritmo`, `K`, `k`, `ritmo_min/max` |
| P2 | **`TS`**: ¿ritmo de la temporada sumando todos los GML de esa temporada en toda la red, o solo los del mismo género? ¿solo tiendas antiguas o también R511? | toda la red, solo antiguas | `ts_ambito` |
| P3 | **Anualizar**: ¿el umbral de 100 u se mide en la ventana de la temporada (`W`, `H` o `I` de 2025) o en el año completo? ¿el `peso` es el de la red **del GML** o el de la temporada? ¿se anualiza también el cierre 2026? | ventana de la temporada; red del GML; solo 2027 | `ventana_anualizar`, `peso_anualizar`, `anualizar_cierre` |
| P4 | **Invierno ÷ NL_inv**: ¿NL_inv es un número fijo (el de la spec) o se calcula (ritmo de red de invierno ÷ todo el año, ene–corte)? ¿se aplica solo a 2027 o también al resto del cierre? | se calcula; solo 2027; se muestra junto al de M6 | `corr_inv`, `corr_inv_en_cierre` |
| P5 | **Verano**: ¿ventana ene–jun de cada año? ¿qué pasa con un GML de verano con corte antes de junio? | ene–jun; exige `k' ≥ 6` | `meses_verano` |
| P6 | **R511 sin 2025**: ¿su resto de año sale de su ventana corta (oct–nov) × `R_g` encogido con 300? ¿su 2027 es su venta reciente ÷ peso de la red (la anualización)? ¿qué ventana es `B26` para él? | sí (07h §5.1.6), ventana corta de 2 meses, `B26` = su `W26` | `meses_ventana_corta`, `ritmo_nueva`, `K_resto` |
| P7 | **R512**: ¿`d512` es el vigente de las filas de la apertura en 2027 de la proyección abierta, por GML? | sí, en vivo hasta aprobar | — |
| P8 | **Redondeo**: ¿por tienda × GML una vez al final, mitades hacia arriba? ¿o por lámina? | por tienda × GML, mitades hacia arriba | `redondeo` |
| P9 | **Luis por grupo**: ¿cómo se forman los grupos de Luis (una pestaña del archivo = un grupo)? ¿`p26` incluye R511? ¿`p27` incluye Benavides? ¿hasta qué mes es real `pytd`? | grupo = lámina (como el prototipo, ninguno compartido); `incluye_aperturas = 'desconocido'`; `ytd_hasta` nulo | `luis_grupo`, `incluye_aperturas`, `ytd_hasta` |
| P10 | **`q26` («filas sin stock»)**: ¿qué cuenta exactamente? | Σ vigente de `Y` de las filas con aviso de cola larga (`revision_cola_larga` o `disponibilidad_bajo_minimo`) | cálculo en `mesa_vector2` (cambiarlo es `create or replace` en una migración posterior o TS) |
| P11 | **Salida de `engine.py` con corte = fin del último mes publicado** (no el 12-nov), por lámina × tienda, para cuadrar ±0,5 %. | — | — |

---

## 12. Consultas pendientes (solo lectura en `vector-two`; las corre el coordinador)

Sustituir `:Y` por el año en curso, `:kprima` por el último mes publicado (`'aaaa-mm-01'`) y `:proy` por la proyección en trabajo de Q2. **Ninguna cifra que salga de aquí entra al repositorio**: en la ficha solo se anota «hecho» y, si cambia el diseño, la consecuencia.

```sql
-- Q1. Meses publicados (confirma k' y que no faltan meses desde enero de Y-3)
select periodo from public.cargas_venta_stock where estado = 'publicada' order by periodo desc limit 48;

-- Q2. Proyecciones en trabajo del año, su k y sus bloques (R511 en nuevas_anterior de Y, R512 en aperturas de Y+1)
select id, nombre, hasta_periodo, calculado_at, updated_at,
       parametros -> 'bloques' -> (:Y)::text as bloques_y, parametros -> 'bloques' -> (:Y + 1)::text as bloques_y1
from public.proyecciones where estado = 'en_trabajo' and anio_en_curso = :Y and activo order by updated_at desc;

-- Q3. Tiendas: códigos únicos, tipo y apertura (las actuales, la apertura y lo que no es tienda)
select codigo, nombre, tipo, activo, fecha_apertura, fecha_cierre from public.tiendas order by tipo, codigo;
select codigo, count(*) from public.tiendas group by codigo having count(*) > 1;

-- Q4. Compras infantiles sin subgénero: cómo están guardadas (GML nulo, género OTROS u otro) y cuántas líneas pendientes
select coalesce(g.codigo, '(sin gml)') as genero, c.estado, count(*) as lineas,
       sum(l.unidades - l.unidades_recibidas - l.unidades_canceladas) as pendientes
from public.compra_lineas l join public.compras c on c.id = l.compra_id
left join public.genero_mundo_linea n on n.id = l.genero_mundo_linea_id
left join public.generos g on g.id = n.genero_id
where l.activo and c.estado in ('borrador','confirmada','recibida')
group by 1, 2 order by 1, 2;

-- Q5. ¿Los borradores tienen entregas? (si no, la mesa usa llegada_periodo con el pendiente de la línea)
select c.estado, count(*) filter (where not exists (select 1 from public.compra_linea_entregas e where e.linea_id = l.id)) as sin_entregas, count(*) as lineas
from public.compra_lineas l join public.compras c on c.id = l.compra_id where l.activo group by 1;

-- Q6. Cifras fijadas a mano en la proyección en trabajo, por persona y año (volumen de conflictos de [D4])
select a.anio, a.decidido_por_nombre, count(*) as registros, sum(a.decidido) as unidades
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo
where f.proyeccion_id = :proy and f.activo and a.origen = 'manual' and a.decision_lote_id is null and a.decision_ia_fila_id is null
group by 1, 2 order by 1, 3 desc;

-- Q7. ¿Cuántos GML × bloque de Y+1 no tienen fila de todas las agrupaciones activas? (frecuencia de mix_sin_fila)
select base, n_am, count(*) as gml_bloque
from (select f.gml_id, f.tienda_id, (f.tienda_id is null) as base, count(distinct f.agrupacion_marca_id) as n_am
      from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.anio = :Y + 1 and a.activo
      where f.proyeccion_id = :proy and f.activo group by 1, 2, 3) x
group by 1, 2 order by 1, 2;

-- Q8. Tamaño de una corrida: combinaciones tienda × GML con venta de Y-3 a k' (solo tiendas)
select count(*) from (select v.tienda_id, e.genero_mundo_linea_id
  from public.venta_stock_vigente v join public.tiendas t on t.id = v.tienda_id and t.tipo = 'Tienda'
  join public.equivalencias e on e.id = v.equivalencia_id
  where v.periodo between make_date(:Y - 3, 1, 1) and :kprima::date group by 1, 2) x;

-- Q9. GML con venta en Y-1 o Y por género (para la cobertura de láminas tras importar)
select g.codigo, count(distinct e.genero_mundo_linea_id)
from public.venta_stock_vigente v join public.tiendas t on t.id = v.tienda_id and t.tipo = 'Tienda'
join public.equivalencias e on e.id = v.equivalencia_id join public.genero_mundo_linea n on n.id = e.genero_mundo_linea_id
join public.generos g on g.id = n.genero_id
where v.periodo >= make_date(:Y - 1, 1, 1) group by 1 order by 1;

-- Q10. Códigos y nombres de géneros (mapa a Hombre / Mujer / Infantil y subgéneros del prototipo)
select id, codigo, nombre, orden, activo from public.generos order by orden, codigo;

-- Q11. Perfiles que pueden recibir las decisiones importadas
select id, nombre, rol, activo from public.perfiles where rol in ('admin','planner') order by rol, nombre;

-- Q12. Firma de venta_seguimiento tras la 0043. RESPONDIDA por lectura de código en la revisión (los filtros de los dos rangos son
--      independientes); se corre solo para confirmar que la versión aplicada en vector-two es la del repositorio.
select pg_get_function_identity_arguments(p.oid), pg_get_functiondef(p.oid) like '%hasta_ant%' as tiene_rango_anterior
from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'venta_seguimiento';

-- Q13. Registros de la proyección en trabajo cuyos meses no suman el vigente (la escritura fallaría con MD010)
select a.anio, count(*) from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo
where f.proyeccion_id = :proy and f.activo and a.meses is not null
  and (select sum(x) from unnest(a.meses) x) <> coalesce(a.decidido, a.propuesto) group by 1;

-- Q14. Agrupaciones de marca activas («todas las activas, siempre») y nombres para mapear el mix del prototipo
select id, codigo, nombre, orden, activo from public.agrupaciones_marca order by orden, nombre;

-- Consultas de la revisión (2026-12-02). Solo lectura; las corre el coordinador.

-- QA. ¿Qué mundo es el «vacío» del prototipo? (B3: decide mundo_vacio_id en la vista previa del importador)
select id, codigo, '[' || nombre || ']' as nombre, activo from public.mundos order by nombre;
select g.codigo, '[' || m.nombre || ']' as mundo, l.nombre as linea, n.activo
from public.genero_mundo_linea n
join public.generos g on g.id = n.genero_id
join public.mundos m on m.id = n.mundo_id
join public.lineas l on l.id = n.linea_id
where (g.codigo = 'M' and l.nombre in ('BLUSAS','BUZO','CASACAS','CHOMPAS','LEGGING','POLOS','VESTIDOS'))
   or (g.codigo in ('NINAS','NINOS','JOVENCITAS') and l.nombre in ('DENIM','ENTERIZO','JOGGER','SHORT','CASACAS','PANTALON','POLERAS','POLOS','BIVIDI','CAPA'))
order by 1, 3, 2;

-- QB. Máximo de registros por GML en la proyección en trabajo (tope de 300 por tanda; un GML mayor va solo, tope duro 2 000)
select f.gml_id, count(*) as regs
from public.proyeccion_filas f join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo
where f.proyeccion_id = :proy and f.activo group by 1 order by 2 desc limit 10;

-- QC. Borradores: líneas de lote sin reparto guardado (B4: irían a «sin reparto»)
select c.estado, count(*)
from public.compra_lineas l join public.compras c on c.id = l.compra_id
where l.activo and l.tipo <> 'especifica'
  and not exists (select 1 from public.compra_linea_repartos r where r.linea_id = l.id)
group by 1;

-- QD. GML con filas en la proyección pero sin filas de la apertura (posibles «sin_filas» o pesos de apertura en 0 en E2)
select count(distinct f.gml_id)
from public.proyeccion_filas f
where f.proyeccion_id = :proy and f.activo
  and not exists (select 1 from public.proyeccion_filas g join public.tiendas t on t.id = g.tienda_id
                  where g.proyeccion_id = f.proyeccion_id and g.gml_id = f.gml_id and g.activo and t.codigo = 'R512');
```

**Estado de las consultas (2026-12-02).** Hechas: **Q12** (confirmada: `venta_seguimiento(p jsonb)` de la 0043 aplicada es la del repositorio), **Q10** (mapa de S2, arriba), **Q14** (cinco agrupaciones activas; «todas las activas» se lee del maestro, sin códigos en duro), **Q8** (la corrida real queda por debajo de la estimación de «≈ 6 000 filas»: las cifras de tamaño de esta ficha son cotas superiores), **QA** (ningún mundo del maestro tiene nombre vacío: el «mundo vacío» del prototipo no se puede inferir y `mundo_vacio_id` lo elige el admin en la vista previa, sin defecto) y **QC** (hoy no hay líneas de lote sin reparto: `sin_reparto` queda solo para el caso futuro). Siguen pendientes Q1 a Q7, Q9, Q11, Q13, QB y QD. Antes de construir E1 importan **QA** (mundo vacío), **Q10** (códigos de género: S2), **Q14** (agrupaciones activas) y **Q8** (tamaño de corrida; las cifras de «≈ 6 000 filas» y «≈ 640 vínculos» de esta ficha son estimaciones hasta entonces). QB, QC y QD afectan a E2 (tandas, `sin_reparto`, aperturas). Q3 confirma que hoy no hay cierres de tienda. Ninguna cifra que salga de aquí entra al repositorio.

**Medición después de aplicar la `0044`** (`datos` o el coordinador): `explain (analyze, buffers)` y bytes de `mesa_venta_motor` (todas las cubetas) y de `mesa_vector2` (todos los GML, con y sin puente), `mesa_leer_corrida` (una corrida entera) y `mesa_estado_laminas` (todas las láminas del año). Objetivo: motor ≤ 3 s y ≤ 800 KB; Vector2 ≤ 300 ms y ≤ 150 KB. Se anota al pie de la migración como en la `0041`.

---

## 13. Decisiones propuestas para `docs/DECISIONES.md` (desde la 181)

> **Registradas al cerrar E1a (2026-12-02):** 181 a 187, 192, 193, 196 (reescrita con la regla de versiones) y 197, más las nuevas 199 a 202 (corrida motor obligatoria, herencia de parámetros, partición E1a/E1b y la `0045`). El texto vigente es el de `docs/DECISIONES.md`.
>
> **Numeración.** 07i registra la 174 a la 180; esta ficha empieza en la **181**. **Las reservadas 150 a 163 y 167 a 171** (mesa y escritura de 07h, nunca construidas) **se liberan sin usar** —no se reutilizan, para no confundir— y lo que sigue vigente de ellas se reescribe aquí: 152 → 183, 153 → 183, 156 → 184, 158 → 189, 159 → 190, 160 → 189, 163 → 185, 167 → 185, 168 → 189 y **171** (respuesta de Javier del 2026-11-24) → 190. La 151 (carga parcial) y la 157 (planner por la fila «Vta») quedan descartadas por [D3] y la opción B.

- **181 · La mesa de decisión es la ficha 07j y sigue la spec v2 de Javier; reemplaza la mesa de 07h** [D1, defecto del coordinador]. Simplificación opción B: sin carga parcial, sin versiones del motor atadas a una proyección, sin importador del Excel del planner, «Otras» explícita, sin «respetar» al escribir; el menú de Planificación se agrupa en Decidir / Proyección en detalle / Datos. *Descartado:* opción A (solo un ítem más) y C (retirar caminos de M7 ya validados).
- **182 · Corte de la mesa = fin del último mes publicado en M5; sin carga parcial** [D3]. El motor usa `α = 1` y `real(Y)` = venta de M5. *Descartado:* la carga parcial de 07h (tablas propias y conciliación con un Excel para ganar unos días).
- **183 · Motor «Claudio» en TypeScript puro, parametrizable sin migración.** Las fórmulas de 07h §5.1 con corte de fin de mes; todas las perillas y variantes pendientes de Cowork en `mesa_corridas.parametros` (zod); `VERSION_MOTOR` en código; una corrida por corte, inmutable, con huella reproducible; las tiendas se clasifican con los bloques de M7 y las aperturas nunca suman en tiendas actuales.
- **184 · Láminas explícitas con id = slug estable**, un género (o subgénero infantil) y un mundo por lámina, un GML en una sola lámina activa, «Otras líneas menores» explícita por género o subgénero con avisos de 300 / 500 u; el grupo de pantalla se deriva del género. *Descartado:* `gml_ids uuid[]` (sin FK ni único).
- **185 · Decisiones por lámina y año, de solo inserción y versionadas** (ajustes, aprobación, retiro); la última versión manda en los ajustes y la **aprobación vigente** es la última `aprobacion` sin `retiro` posterior (el retiro copia los ajustes); no atadas a una corrida ni a una proyección; concurrencia por versión vista (`409 lamina_cambio`); refresco al volver a la pestaña. La columna Vector2 es siempre lo vigente real de la proyección mirada.
- **186 · Lo aprobado queda fijo al publicar un mes nuevo** [D2]: la aprobación guarda la foto del vector por tienda, los pesos por GML por bloque y el mix efectivo; lo escrito sale de la foto escalada al valor aprobado. *Descartado:* que una aprobación con fuente Claudio siga a la corrida nueva (cambiaría lo aprobado sin un acto).
- **187 · Mix por agrupación:** todas las agrupaciones activas siempre; base = participación de tiendas de `Y` ene–`k'` (luego `Y−1`, luego `Y−2`); fijadas quedan, libres escalan a su base; libres de base 0 quedan en 0; aprobar exige suma 100 ± 0,05; 2027 u = total vigente × mix con mayor resto. En láminas de varios GML sin fijadas, cada GML con su propia base [D6]. Las aprobaciones importadas conservan el mix del prototipo (base `ag`, ÷ suma si las fijadas pasan de 100) [D5]. En una aprobada, la pantalla muestra el mix de la foto.
- **188 · Stock y llegadas con el modelo de M8:** stock = `max(0, stock de CD + tiendas en k' + recepciones posteriores − venta proyectada de los meses terminados sin publicar)`; llegadas = entregas pendientes de borradores («estimado»), confirmadas y recibidas con `ingresosPorFila` (parámetro `estados`, sin cambio para el flujo); vencidas en «a dic»; estado logístico de la línea de tiempo de 08b; cobertura en meses de venta 2027.
- **189 · La escritura de la mesa es un lote `mesa` por tanda, escrito por `aplicar_decision_mesa`** (E2, migración `0045`; hermana de 07g y de `devolver_cola_larga`): `origen = 'manual'` + `decision_lote_id`, líneas de lámina, de registro (con `anterior`) y de total de tienda; bloques de la spec §8.1; reparto entre GML por la foto (pesos por tienda; mal clasificado a su destino; láminas con mundos mezclados rechazadas), años con fuente Vector2 sin cambios sin escribir [D7], `Y+1` por mix con redistribución si falta la fila, `Y` con piso de lo vendido (si no cabe, se deja en lo vendido y se avisa); meses por `aplicarDecision`; totales de tienda con `moverTotalTienda`; todo o nada por tanda con `updated_at` y número de filas; atómica por GML; «Reaprobar» de 07g excluye estos lotes y M14 los clasifica «Mesa de decisión».
- **190 · Sobrescribir cifras fijadas a mano por otra persona: solo el admin, con confirmación por lámina que dice cuántas filas y de quién** [D4]; las propias, con la confirmación general; sin confirmación la lámina se omite. Ajustan, aprueban, retiran y escriben admin y planner (retoma la 171 de Javier, 2026-11-24). *Descartado:* «respetar y absorber» por lámina (07h D10), por simplificación.
- **191 · «No cambió nada» y adopción.** Antes de escribir se recalcula el plan de todas las láminas escritas: sin cambios ⇒ 0 filas distintas (±1); las que difieren son «deriva» y no se reescriben solas. Lo escrito a mano igual a lo aprobado se adopta con un lote de solo líneas de lámina, sin tocar registros.
- **192 · Importador del prototipo** (solo admin): láminas («Otras» con los GML resueltos; mundo vacío asignado por el admin; mal clasificados marcados en la vista previa), GML, grupos de GMLE «por definir», plan de Luis, corrida `prototipo` con valores por lámina × tienda (`mesa_valores_prototipo`) y decisiones (id = nombre del archivo, versión con `origen = 'prototipo'`, autor asignado por el admin a `por` o `ajustado_por`, `fecha_origen`, `proyeccion_id` nulo, foto con el mix del prototipo), idempotente por huellas; no importa stock ni llegadas (se recalculan).
- **193 · El plan de Luis se guarda por grupo** (`plan_luis.luis_grupo`); es opción elegible solo si su grupo es una sola lámina; si abarca varias, se muestra en la nota.
- **194 · Menú de la opción B** [D1]: Planificación en tres secciones (Decidir, Proyección en detalle, Datos), sin cambiar rutas ni permisos.
- **195 · Dividir, mal clasificados y grupos de GMLE (E3):** dividir crea ids nuevos y conserva sumas y el cuadre por GML con lo escrito; un GML mal clasificado aporta su historia a su destino y se escribe en 0 en `Y+1`; el mix por grupo de GMLE se guarda y no se escribe en la proyección.
- **196 · Versiones y migración** [D10]: `0.22.0 · M7 k` con `0044_mesa_decision.sql` (sin escritura); `0.22.1` con `0045_mesa_escritura.sql` (columnas de lotes, `aplicar_decision_mesa` y la clase `mesa` de M14); `0.22.2` sin migración (letra siguiente libre al cerrar).
- **197 · Corridas de Claudio:** el planner recalcula con los parámetros de la vigente; solo el admin con otros [D8]; misma huella que la vigente ⇒ la vigente, sin ventana de tiempo; candado por año; aviso `cargas_cambiaron` al volver a publicar un mes. *Descartado:* deduplicar por 10 minutos (no garantiza «misma huella, mismos valores» y deja carreras).
- **198 · Escritura conservadora:** con fuente Vector2 sin ajustes ni fijadas y Vector2 igual a lo aprobado, ese año no se escribe; el bloque de aperturas sin ajuste ni fijadas y con el mismo total, tampoco [D7]. *Descartado:* reescribir siempre con el mix y los pesos de la foto (cientos de filas pasarían a «manual» con otra composición sin cambiar el total).

---

## 14. Reparto por agentes (un dueño por archivo y tanda)

Orden de cada entrega: **`datos` → `backend` + `frontend` → `qa` → `seguridad` → `documentador`**, todos con `opus` salvo `seguridad` (`sonnet`). La revisión del `arquitecto-revisor` (opus) se hizo el 2026-12-02 y está incorporada (bloque «Cambios tras la revisión»).

| Entrega · tanda | Agente | Archivos |
|---|---|---|
| E1 · T1 | `datos` | `supabase/migrations/0044_mesa_decision.sql` (nuevo, §2.1 y funciones E1 de §2.3; nada de §2.2), `scripts/humo-0044.sql` (nuevo), `src/lib/supabase/database.types.ts`, `docs/PLAN.md` (registro de migraciones y tablas de solo inserción). Valida en local dos veces, aplica en `vector-two` antes del código, deja la medición al pie. |
| E1 · T1 (en paralelo) | `backend` | `src/lib/mesa/tipos-api.ts` y `src/lib/mesa/esquemas.ts` (commit solo, desbloquea a `frontend`). |
| E1 · T2 | `backend` | Nuevos: `src/lib/mesa/{motor,laminas,fuentes,mix,stock,decisiones,importar,consultas,servicio}.ts`; rutas `src/app/api/mesa/{route.ts, opciones, corridas, estado, exportar, laminas/[id] (route, ajustes, aprobar, retirar, versiones), importar (route, previsualizar)}`. Cambios: `src/lib/flujo/ingresos.ts` y `src/lib/flujo/consultas.ts` (parámetro `estados` en los dos, B4). Pruebas de su columna en §9 (E1). |
| E1 · T2 | `frontend` | `src/lib/nav.ts` (ítems «Mesa de decisión anual» e «Importar mesa (prototipo)»); nuevos `src/app/(app)/planificacion/mesa/{page.tsx, mesa-panel.tsx, vista.ts, use-mesa.ts, lista-laminas.tsx, lamina.tsx, bloque-decision.tsx, tabla-tiendas.tsx, tabla-agrupaciones.tsx, ventana-llegadas.tsx, grafico-tiendas.tsx, pestana-laminas.tsx, pestana-corridas.tsx}`, `src/app/(app)/administracion/mesa-importar/{page.tsx, importador.tsx, vista.ts}`, `src/lib/mesa/excel.ts`. Pruebas de su columna. |
| E1 · T3 | `qa` | Recorre §6.1 A–E y H con la base falsa, casos borde, tamaños y tiempos; comprobación de cifras reales fuera del repo (§6.3) cuando Cowork entregue P11; sección **W** de `docs/pruebas/cowork-checklist.md`. |
| E1 · T4 | `seguridad` | §6.4 sobre la `0044` y las rutas; informe en `docs/seguridad/`. |
| E1 · T5 | `documentador` | `docs/DECISIONES.md` (181 a 188, 192, 193, 196, 197; liberación de 150–163 y 167–171), `docs/PLAN.md` (estado, versión), `docs/CHANGELOG.md`, `docs/modulos/07h-plan-por-tienda.md` (nota: la mesa pasó a 07j), esta ficha («Construido»), `src/lib/version.ts` (`APP_VERSION = "0.22.0 · M7 k"`). |
| E2 · T0 | `datos` | `supabase/migrations/0045_mesa_escritura.sql` (nuevo: §2.2 y `aplicar_decision_mesa`), `scripts/humo-0045.sql` (nuevo), `src/lib/supabase/database.types.ts`, `docs/PLAN.md` (registro). Valida en local dos veces, repite el humo de M14 y aplica en `vector-two` antes del código de E2. |
| E2 · T1 | `backend` | Nuevo `src/lib/mesa/escritura.ts`; rutas `src/app/api/mesa/{escritura (route, simular, adoptar), escrituras, lotes/[loteId]/deshacer}`; cambios en `src/lib/aprobacion/` (Reaprobar excluye `mesa`), `src/lib/proyeccion/servicio.ts` (aviso de láminas sin escribir al cerrar o archivar), `src/lib/direccion/{tipos-api,tablero,alertas}.ts` y el analizador del SQL (clase `mesa`, I16). Pruebas E2. |
| E2 · T1 | `frontend` | `src/app/(app)/planificacion/mesa/{escritura-modal.tsx, historial-escrituras.tsx}`, `src/lib/nav.ts` (menú de la opción B), `src/app/(app)/page.tsx` (acceso «Mesa: *n* pendientes»), `Badge` «Mesa» en Por línea (`src/app/(app)/planificacion/proyeccion/…`), clase en M14. Pruebas E2. |
| E2 · T2–T4 | `qa` → `seguridad` → `documentador` | Caso F, hito 9–12b; `docs/DECISIONES.md` (189–191, 194, 198); `APP_VERSION = "0.22.1 · M7 l"` (o la letra que corresponda). |
| E3 · T1 | `backend` | Nuevo `src/lib/mesa/dividir.ts`; rutas `src/app/api/mesa/laminas/[id]/{dividir, composicion, grupos-gmle}` (el mal clasificado ya lo respeta `escritura.ts` desde E2); lectura de venta por equivalencia de los grupos. Pruebas E3. |
| E3 · T1 | `frontend` | `src/app/(app)/planificacion/mesa/{dividir-modal.tsx, composicion.tsx, grupos-gmle.tsx}`, tabla de GMLE editable. |
| E3 · T2–T4 | `qa` → `seguridad` → `documentador` | Caso G, hito 13; `docs/DECISIONES.md` (195); `APP_VERSION = "0.22.2 · M7 m"`. |

---

## 15. Preguntas para Javier (cada una con su **defecto tomado**: se construye con él si Javier no dice otra cosa; ninguna bloquea E1)

1. **[D1] ¿Simplificación opción B?** (la mesa de la spec en lugar de la de 07h y el menú de Planificación en Decidir / Proyección en detalle / Datos). **Defecto: sí, B.** Con A, solo se pierde el menú de E2; con C, ficha aparte.
2. **[D2] Al publicar un mes nuevo, ¿lo aprobado queda fijo o sigue a Claudio?** **Defecto: queda fijo** (foto por tienda al aprobar; reaprobar es un clic). Con «sigue a Claudio», las aprobadas con fuente Claudio quedarían desactualizadas en cada mes publicado.
3. **[D4] ¿Quién puede sobrescribir cifras fijadas a mano por otra persona al escribir?** **Defecto: solo el admin**, con confirmación por lámina que dice cuántas filas y de quién (decisión 171). Con «también el planner», cambia un guard y un texto.

4. **[D5] Las dos aprobaciones de Hombre (bermuda y denim urbanos) tienen agrupaciones fijadas que suman más de 100. ¿Cómo se importan?** **Defecto tomado: normalizadas ÷ suma**, como las calculaba el prototipo, con el aviso «se normalizaron» en la lámina. Alternativa: importarlas como ajustes sin aprobar para que las reapruebes.
5. **[D6] En una lámina de varios GML (las «Otras» y las de dos o tres GML), ¿el mix por agrupación se aplica igual a cada GML o cada GML conserva su composición?** **Defecto tomado: sin agrupaciones fijadas, cada GML con su propia base; si fijas alguna, el mix de la lámina vale para todos.** Alternativa: un solo mix de lámina siempre (más simple, pero un GML casi todo de una agrupación recibiría la cuota media).
6. **[D7] Si apruebas un año con la fuente «Vector2» y no tocas tiendas ni mix, ¿se reescribe ese año en la proyección?** **Defecto tomado: no se escribe** (queda como está, porque ya es lo aprobado); si Vector2 cambió desde que aprobaste, la escritura te pide volver a aprobar. Lo mismo con Benavides sin ajuste. Alternativa: escribir siempre con el mix y el reparto de la mesa (cambia la composición por agrupación y deja esas filas como «fijadas a mano» aunque el total sea igual).
7. **[D8] ¿Quién puede recalcular Claudio con otros parámetros?** **Defecto tomado: solo el admin**; el planner recalcula con los vigentes (la corrida nueva es la de todos y cambia todas las láminas pendientes). Alternativa: cualquiera.
8. **[D9] La lámina de pijamas RI de Mujer (`m-ri-pijamas`) tiene el GML urbano de pijamas, que el maestro clasifica en otro mundo. ¿Se trata como mal clasificado?** **Defecto tomado: sí**: al importar se marca `mal_clasificado` con destino el GML RI de pijamas; desde E2 el urbano se escribe en 0 en {Y+1} y su parte va al RI. Alternativa: importarla como «mundos mezclados» y no escribirla hasta dividirla en E3.
9. **[D10] ¿La escritura en la proyección y el cambio del tablero de dirección (M14) van en la segunda entrega?** **Defecto tomado: sí**, con su propia migración (`0045`), para no dejar código de escritura sin usar en la primera entrega. Alternativa: todo en la `0044` (E2 sin migración).

El corte sin carga parcial [D3] también es defecto del coordinador; no se pregunta porque octubre y noviembre ya se cargan por M5.

**Qué falta para construir E1:** correr QA (mundo vacío), Q10 (géneros), Q14 (agrupaciones) y Q8 (tamaño) y anotar en esta ficha «hecho» y la consecuencia si cambia algo; confirmar que la `0043` aplicada en `vector-two` es la del repositorio (Q12). Las preguntas 1 a 9 no bloquean: se construye con sus defectos.
