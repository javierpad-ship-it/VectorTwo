# 07j · Mesa de decisión del objetivo anual por lámina (E1a `0.22.0 · M7 k`, E1b `0.22.1 · M7 l`, E2 `0.22.2 · M7 m` y E1c `0.22.3 · M7 n` construidas; E3 por construir)

> **Estado: E1a construida el 2026-12-02 como `0.22.0 · M7 k`, E1b el mismo día como `0.22.1 · M7 l`, E2 (escritura en la proyección, migración `0046`) también el 2026-12-02 como `0.22.2 · M7 m` y E1c (camino B: láminas desde Vector2 e importación solo de decisiones, sin migración) el mismo día como `0.22.3 · M7 n` (bloques «Construido E1c», «Construido E2», «Construido E1b» y «Construido E1a» justo debajo); falta el hito con Javier (secciones W, X e Y del checklist). Ninguna lámina se escribe en la proyección de producción hasta que Javier lo autorice. Sin construir: E3 (especificación afinada en el bloque «Especificación de E3 afinada», respuestas de Javier en la decisión 195): E3a con la `0047`, previsiblemente la `0.22.4 · M7 o`, y E3b.** Especificación del 2026-12-02, ajustada el mismo día con la revisión independiente del `arquitecto-revisor` (bloque «Cambios tras la revisión»). Ficha de la familia de M7. Commits `M7: ...`. Base: rama `claude/epic-faraday-40fzee`, commit `ae4d122`, versión vigente **`0.20.0 · M7 i`**; la entrega previa del seguimiento mensual (07i, `0.21.0 · M7 j`) va **antes** que esta. Su migración `0043_seguimiento_mensual.sql` **ya está aplicada en `vector-two`**: E1 depende de la función `venta_seguimiento` de esa migración, no del código de 07i (§10, R10).
>
> **Fuente principal:** la «Especificación: Mesa de decisión del objetivo anual dentro de Vector2», versión 2 de Javier (1-dic-2026; en esta ficha, «la spec», citada por sección, p. ej. «spec §5.5»), y el prototipo «Mesa de decisión GML 2027» (`logica.js`, `datos.json` y los documentos de decisiones guardados). **Reemplaza** el diseño de la mesa de [07h](07h-plan-por-tienda.md) (§2 a §7 y las entregas `0.21.0`/`0.21.1 · M7 j` de esa ficha, que nunca se construyeron); de 07h se **reutilizan** el motor por tienda (§5.1, adaptado a corte de fin de mes), la clasificación de tiendas por bloques de M7 (§5.1.3), el orden de escritura con la lógica de M7 (§5.6 paso 4) y la forma de los lotes con `anterior` y deshacer (§5.6, `0042`).
>
> **Tres entregas** (§8): **E1 `0.22.0 · M7 k`** (migración `0044_mesa_decision.sql` **sin nada de escritura**: catálogo de láminas, corridas, decisiones y sus lecturas; importador del prototipo, motor «Claudio» al último mes publicado, la mesa completa con ajustes, mix, stock y llegadas, aprobación con versiones y Excel), **E2 `0.22.1`** (migración **`0045_mesa_escritura.sql`**: columnas nuevas de `proyeccion_lote_filas`, `aplicar_decision_mesa` y la clase «Mesa de decisión» en `tablero_proyeccion`; escritura en la proyección por lámina y «todas las pendientes», validación «no cambió nada», adopción de lo ya escrito a mano, GML mal clasificados al escribir, M14 y menú de la opción B) y **E3 `0.22.2`** (dividir láminas, editar composición y grupos de GMLE; sin migración).
>
> **Depende de:** [07](07-proyeccion-anual.md) (filas base y de tienda, bloques `M(Z)`/`N(Z)`/`C(Z)`, `aplicarDecision`, reparto mensual `curva × φ`, decisión 149: Σ meses = vigente), [07b](07b-apertura-en-la-linea.md) (`moverTotalTienda`: `max(D + Δ, Σ fijadas)`), [07g](07g-aprobacion-en-bloque.md) (lotes inmutables, `aplicar_lote_proyeccion` como plantilla), [07h](07h-plan-por-tienda.md) (motor y escritura), [07i](07i-seguimiento-mensual.md) (`venta_seguimiento`, regla de la proyección en trabajo del año, semáforo), [M5](05-venta-stock.md), [M8](08-flujo-y-compras.md) (ingresos y stock del flujo, regla 4 y 4b), [08b](08b-fechas-logisticas.md) (hitos del embarque), [08c](08c-proveedores-y-fotos-de-compras.md) (`numero_oc`) y [M14](14-dashboard-aprobacion-direccion.md).
>
> **Todas las cifras de esta ficha son sintéticas** (tiendas T1–T5, GML G1/G5, marcas Alfa y Beta, unidades inventadas). Las cifras de la spec (§10 de la spec) y del prototipo son reales: **no entran al repositorio** (ni fichas, ni pruebas, ni fixtures, ni commits). QA y el hito las comprueban contra la base con una hoja fuera del repo (`datos/`, ignorada).

### Construido E1c (2026-12-02, `0.22.3 · M7 n`)

**Hito: pendiente.** Lo recorre Javier con Cowork en la sección **Y** de `docs/pruebas/cowork-checklist.md` (los 16 puntos del hito de la ficha de E1c). **Orden de uso, una sola vez para 2027:** 1) «Crear láminas desde Vector2»; 2) importar las decisiones en «Migración del prototipo (una vez)»; 3) «Recalcular Claudio», para que la regla de la decisión 203 corra ya con el catálogo y la corrida quede al día. Los pasos 1 y 2 exigen una corrida vigente para el último mes publicado (`409 sin_corrida`); si no la hay, se recalcula antes. Decisiones **215 a 230** de `docs/DECISIONES.md` (y una actualización de la 214). La ficha de esta entrega la guarda el coordinador fuera del repositorio porque trae conteos reales; lo que quedó está aquí. QA (cuatro rondas) y auditoría de seguridad (dos pasadas) sin bloqueantes abiertos; la auditoría no dejó informe en `docs/seguridad/`.

**Por qué existe.** La mesa de E1a y E1b solo tenía láminas si se importaba el `datos.json` del prototipo, cuyas cifras ya eran de Vector2 y que dejará de existir (decisiones 204 y 205). E1c genera el catálogo desde el árbol y la venta de Vector2 y reduce el importador a lo único que no está en Vector2: las decisiones que Javier ya tomó.

**Base de datos.** Sin migración: la `0047` queda libre para E3a. Usa lo que ya traía la `0044`: `laminas` (propias con `origen = 'mesa'` y una marca fija en la nota que dice de dónde salió: catálogo, importación o lámina propia), `lamina_gml` (mover un GML = desactivar su vínculo e insertar otro; el índice único sigue garantizando un GML en una sola lámina activa), `lamina_grupos_gmle` (grupos «por definir» del `eqmix`, reutilizados por nombre) y `decisiones_lamina` vía `registrar_decision_lamina`. `importar_mesa_prototipo`, `mesa_valores_prototipo`, la corrida `prototipo` y `plan_luis` quedan sin uso (sin `DROP`).

**Qué se construyó.**
- **Núcleo puro.** En `src/lib/mesa/laminas.ts`: `slugLamina`, `tituloDeLinea`, `tituloLibre`, las marcas de nota, `planCatalogo` (con el bloque por crecimiento premarcado, «Otras» vacías y de más de 200 GML, reutilización por clave natural), `planDeshacer`, `ventaCatalogo`, `desgloseGml`, `ajustesOtraComposicion` y `laminasConAprobacionVigente` acotada al año `Y`. En `src/lib/mesa/importar-decisiones.ts` (reemplaza a `importar.ts`): `claveTexto`, `anioDeClaves` (año por patrón de claves, sin años fijos), `resolverDecision`, `duplicadas`, `MAL_CLASIFICADOS_D9`, `repartoImportado` (piso del cierre y dos respaldos), `planImportacion`, `fotoDeDecisionImportada` y `normalizarArchivoDecisiones`, que rechaza el `datos.json`.
- **Servicios.** `src/lib/mesa/candado.ts` (`conCandadoMesa`, `siCandadoLibre`; decisiones 222 y 223), `servicio-catalogo.ts` (vista previa con huella, crear, deshacer), `servicio-composicion.ts` (`moverGml`, la única función que mueve GML entre láminas, y `darLaminaPropia`) y `servicio-importar.ts` reescrito. `consultas.ts` sigue siendo el único archivo que nombra las tablas.
- **Pantallas.** Pestaña Láminas de la mesa con «Crear láminas desde Vector2» y «Deshacer catálogo» (solo admin; `dialogos-catalogo.tsx`); en la lista, «contiene: …» con «Darle lámina propia» por GML y el badge «incompleta: repite la acción»; en la lámina, la sección «Desglose por GML» (`desglose-gml.tsx`, con `&gml=` resaltado y `&accion=lamina-propia`), el diálogo «Darle lámina propia», la confirmación de composición al aprobar, el rótulo «repartida al importar» en la tabla por tienda y el texto de aprobación «en el prototipo» con la regla nueva de «importada»; `/administracion/mesa-importar` reescrita con requisitos, archivo, usuarios, vista previa agrupada y plegada, huérfanas con «Asignar a…» y resultado. Las tablas de estas pantallas van agrupadas por grupo de pantalla en `<details>` con la primera columna fija (`src/components/ui/tabla-agrupada.tsx`). El menú dice «Migración del prototipo (una vez)».
- **Retirado.** El camino del `datos.json` (`importar.ts`, `importarSchema`, la rama `prototipo` de `valoresDeLamina`), la corrida prototipo en Corridas, contexto y Excel, y el aviso `compras_infantil_sin_subgenero` con su cálculo (decisión 219).

**Rutas y guards.**

| Ruta | Guard | Qué hace |
|---|---|---|
| `POST /api/mesa/catalogo/previsualizar` | `requireAdmin` | Vista previa del catálogo con `umbral` (100 a 100 000, defecto 500) y `excluir_crecimiento` |
| `POST /api/mesa/catalogo` | `requireAdmin` | Crea con `huella_previa` y `confirmo: true`; `201` o `200 repetida` |
| `POST /api/mesa/catalogo/deshacer` | `requireAdmin` | `simular` o deshacer, con `lamina_ids` opcional y `huella_previa` |
| `POST /api/mesa/laminas/[id]/lamina-propia` | `requirePlanner` | «Darle lámina propia» a un GML de la «Otras» `[id]`; `201` o `200 ya_tenia` |
| `POST /api/mesa/importar/previsualizar` | `requireAdmin` | Vista previa de las decisiones (contrato nuevo) |
| `POST /api/mesa/importar` | `requireAdmin` | Importa con la `huella_previa`; `201` o `200 repetida` |

Además: `POST /api/mesa/laminas/[id]/aprobar` gana `confirmo_composicion`; ajustar o aprobar una «Otras» toma el candado; `GET /api/mesa` suma `gml_coincidentes` (con `?q=`) e `incompleta`, y `GET /api/mesa/laminas/[id]` suma `desglose_gml`, `importada` y `repartidas_al_importar`.

**Códigos.** `409 sin_corrida`, `sin_catalogo` («Crea las láminas desde Vector2 primero»), `vista_previa_distinta`, `calculo_en_curso` (nombra Claudio, catálogo, importación, lámina propia o aprobación de una «Otras»), `conflicto_reintentar`, `anio_solo_lectura`, `anio_distinto`, `usuarios_sin_perfil`, `destino_invalido`; en «Darle lámina propia», `404 lamina_no_encontrada` y `409 no_es_otras`, `gml_no_esta`, `gml_inactivo`, `otras_aprobada`, `ajustes_sin_confirmar`, `lamina_cambio`; en aprobar, `409 composicion_sin_confirmar`; `413 demasiado_grande` (más de 2 000 láminas propias nuevas); `400 archivo_no_admitido` (un `datos.json`, un archivo sin claves de año o con años mezclados), `400 asignacion_invalida` y `400` por id de decisión o de asignación repetido. Avisos nuevos del importador: `lejos_de_claudio`, `ajustes_exceden_total`, `reparto_sin_claudio`, `cierre_menor_que_vendido`, `ajuste_menor_que_vendido`, `repartidas_en_cero`, `vector2_distinto`, `fuente_luis`, `mix_normalizado`, `eqmix_por_definir`, `ajuste_tienda_fuera`, `ajustada_despues`, `lamina_chica`, `mal_clasificado_no_movible` y `mal_clasificado_en_lamina`; de la lámina, `ajustes_otra_composicion` e `importada_claudio_prototipo`.

**Pruebas.** `tests/mesa.catalogo.test.ts` (R40 a R43, R53 a R56 y R58 a R60, de punta a punta con la base falsa; R57, una sola implementación de mover GML, en `tests/mesa.estatico.test.ts`), `tests/mesa.e1c.pantalla.test.ts` (catálogo, búsqueda, desglose, diálogo y render a 390 px), `tests/mesa.importar-decisiones.test.ts` (R44 a R46, R49 con prueba estática sobre `src/lib/mesa` y `src/app/api/mesa`, R61), `tests/mesa.importar.test.ts` reescrito (por las rutas: R44 a R51, R58, R61 y los casos borde), `tests/mesa.importar.pantalla.test.ts`, y los fixtures sintéticos `tests/mesa.catalogo.fixture.ts` y `tests/mesa.importar.fixture.ts` (cifras inventadas con la forma real de los archivos); R52 en `tests/api.guards.roles.test.ts`. Total del repo con esta versión: 9 060 pruebas en 416 archivos (2 omitidas).

**Cambios respecto a la especificación.**
- **Decisiones renumeradas:** las 206 a 210 de la ficha de E1c son las 215 a 230 (E2 tomó la 206 a la 214).
- **Tope de 413:** cuenta solo las láminas propias nuevas, no los vínculos a «Otras» (decisión 225).
- **Desglose por GML** también en una «Otras» de un solo GML (decisión 226).
- **`catalogoSchema` acepta `excluir_crecimiento`** en la vista previa, porque entra en la huella que luego exige crear.
- **Asignaciones del importador:** exactamente un `propio` por decisión, del género de la decisión y de un grupo de la mesa (`400 asignacion_invalida`); ids únicos (decisión 230). `omitidas` trae el texto listo para mostrar y la vista previa añade el reparto por tienda (`por_tienda`) y el desglose de láminas nuevas y promovidas.
- **[D9] ya en la lámina tras un corte:** se importa con `mal_clasificado_en_lamina` (decisión 229).
- **El auto-agregado de la 203** sigue insertando con `agregarVinculos` (no saca GML de ninguna lámina); la prueba estática de una sola implementación vigila que solo `servicio-composicion.ts` desactive vínculos.
- **Fixture** `tests/mesa.catalogo.fixture.ts` (la ficha decía `mesa-catalogo.fixture.ts`), por la convención del repo.
- **§4.6 y §5.11 de esta ficha** (importador del `datos.json`) quedan reemplazados por este bloque y la decisión 218.

**Pendiente.**
- El hito con Javier (sección Y). Antes de pulsar «Crear láminas» en producción, conviene que Javier confirme la forma de los ids infantiles (`i-ninas-…` junto a `ninas-otras`), porque no se renombran (decisión 217), y que el coordinador mida fuera del repo cuántas láminas salen por grupo con 500 u.
- **En 390 px la acción del desglose es un botón en la última columna**, no un menú como pedía la ficha; se cambia si el hito lo pide.
- **Los requisitos del importador se leen de `GET /api/mesa/opciones`**, y esa lectura puede auto-agregar GML a «Otras» (regla de la 203, ya con catálogo). Es inocuo (es lo mismo que pasa al abrir la mesa), pero si se quiere que la pantalla de migración no escriba nada, hace falta un GET de requisitos de solo lectura.
- Medir el tamaño del detalle de una «Otras» grande (la ficha estimaba unos 40 KB con 200 GML) y la concurrencia real del candado (decisión 222).
- Pasar el agente `pruebas` tras el push, como pide `CLAUDE.md`.

### Construido E2 (2026-12-02, `0.22.2 · M7 m`)

**Hito: pendiente.** Lo recorre Javier con Cowork en la sección **X** de `docs/pruebas/cowork-checklist.md` (puntos 9 a 12b de §6.2, E2). **Ninguna lámina se escribe en la proyección de producción hasta que Javier lo autorice.** Hoy la mesa de producción está vacía (sin láminas ni aprobaciones): la primera escritura real llega después del camino B y de que se aprueben láminas, y es un paso ✍️ que hace Javier, o Cowork con su «sí» en ese paso. Decisiones **189, 190, 191, 194 y 198** (las reservadas) y **206 a 214** (nuevas) de `docs/DECISIONES.md`. QA (final y recheck) y auditoría de seguridad pasadas y corregidas en el código; la auditoría de E2 no dejó informe en `docs/seguridad/`.

**Base de datos.** `supabase/migrations/0046_mesa_escritura.sql` (la ficha la llamaba `0045_mesa_escritura.sql`; la `0045` la tomó el plan de `mesa_venta_motor`, decisión 202). Aditiva e inocua para el código anterior: `proyeccion_lote_filas` gana `objetivo`, `tienda_id` y `decision_lamina_id` (nulas, FK `restrict`, índices); `proyecciones` gana `copiada_de_id` (FK `set null`); funciones nuevas `aplicar_decision_mesa` y `respuesta_decision_mesa`; `tablero_proyeccion` con el cuerpo de la `0041` más solo la clase `mesa`. Validada en local dos veces con `scripts/humo-0046.sql` (caso F de §6.1 con cifras inventadas, cada código MD, adopción, copiada, mal clasificado, deshacer, inmutabilidad y privilegios). **Se aplica en Vector2 antes de publicar el código**; al cerrar esta documentación la estaba aplicando otro agente: confirmar en `migraciones_aplicadas` antes de publicar.

**Qué se construyó.**
- **Núcleo puro** `src/lib/mesa/escritura.ts`: destino por bloque, [D7] (`bloquesAEscribir`, con el bloque `fija_vigente` de la decisión 198), reparto entre GML (pesos de la foto, GML desactivados, mal clasificados), mix con `mix_sin_fila`, piso de lo vendido, `planLamina`, clasificación de lo fijado a mano (propio, ajeno, `mesa_copiada`), «no cambió nada», adopción, `armarTandas`, estado de escritura, plan de deshacer y traducción de MD001 a MD012. Servicios: `servicio-simular.ts` (simular y adoptar), `servicio-escribir.ts` (una tanda y deshacer), `servicio-escritura.ts` (historial y estados) y `servicio-pendientes.ts` (Inicio y el aviso de Cerrar y Archivar). `consultas.ts` sigue siendo el único archivo que nombra las tablas y funciones de la mesa.
- **Rutas** (todas `requirePlanner`): `POST /api/mesa/escritura/simular`, `POST /api/mesa/escritura` (una tanda por petición, mismo `confirmacion_id` y un `lote_id` por tanda; `403 manual_ajeno_requiere_admin` si un planner pide sobrescribir filas ajenas), `POST /api/mesa/escritura/adoptar`, `GET /api/mesa/escrituras?proyeccion=`, `POST /api/mesa/lotes/[loteId]/deshacer` (`simular` o deshacer; la escritura entera) y `GET /api/mesa/pendientes`.
- **Pantalla** (`src/app/(app)/planificacion/mesa/escritura-mesa.tsx` y su vista pura `vista-escritura.ts`, en una barra propia de la mesa): «Escribir en Vector2» en la lámina aprobada, «Escribir todas las aprobadas pendientes» e «Historial de escrituras». La vista previa sigue el orden de §4.7; «Deriva» con una casilla por lámina; la casilla de filas ajenas solo la ve el admin; tandas con barra de progreso y «Reintentar lo pendiente»; el historial agrupa por escritura con un solo «Deshacer», que antes muestra su vista previa. Badges «Escrita», «Adoptada», «Escrita otra versión» y «escrita a medias» en la lista y en la cabecera.
- **Fuera de la mesa**: Por línea muestra el badge «Mesa · *lámina*» (quién, cuándo y enlace) y no precarga ni conserva la nota de la mesa al editar a mano (`src/lib/proyeccion/nota-mesa.ts`); Cerrar y Archivar avisan sin bloquear (`aviso_mesa`, `src/components/mesa/aviso-mesa.tsx`); Inicio muestra «Mesa de decisión: *n* pendientes»; crear una proyección con `copiar_de` guarda `copiada_de_id` y conserva `decidido_por_id`; «Reaprobar» de 07g excluye los registros de un lote `mesa`; M14 gana la clase `mesa` (`ClaseDecision`, `CLASES`, etiqueta, `alertaOrigenDecisiones`; fuera de `CLASES_SIN_CAMBIAR`; sin la clave cuenta 0); menú de la opción B en `src/lib/nav.ts` (decisión 194).

**Códigos de `aplicar_decision_mesa`** (SQLSTATE con `raise`; todo o nada por lote: en cualquier rechazo no queda nada escrito):

| Código | Cuándo | HTTP |
|---|---|---|
| MD001 | La proyección no existe, está cerrada o archivada | `404 proyeccion_no_encontrada` / `409 proyeccion_no_editable` |
| MD002 | Hay un cálculo en curso | `409 calculo_en_curso` |
| MD003 | `calculado_at` distinto del simulado | `409 datos_cambiaron` |
| MD004 | El `lote_id` ya se usó con otro cuerpo | `409 lote_ajeno` |
| MD005 | Deshacer algo que no es un lote `mesa` de esa proyección, ya deshecho, con una tanda posterior de la misma escritura sin deshacer (`tanda_posterior_sin_deshacer`) o con otra escritura posterior viva sobre sus láminas (`escritura_posterior_sin_deshacer`) | `409 no_revertible` / `409 escritura_posterior_sin_deshacer` |
| MD006 | Cambió el número de filas activas de un GML, o un registro o total está inactivo | `409 filas_cambiaron` |
| MD007 | `updated_at` distinto (otra persona cambió una fila); en deshacer, un objetivo ya no tiene el lote; segunda adopción de la misma decisión (`ya_adoptada`) | `409 cambio_concurrente` (en adopción, `409 no_adoptable`) |
| MD008 | La decisión no es la aprobación vigente, la lámina está inactiva o su composición cambió después de aprobar | `409 decision_no_vigente` |
| MD009 | Un registro fijado a mano por otra persona sin casilla o sin perfil admin | admin: `409 manual_ajeno_sin_confirmar`; planner: `403 manual_ajeno_requiere_admin` |
| MD010 | Tras escribir, `meses` no suma el vigente | `500 error_interno` |
| MD011 | Payload inválido, incluido un registro o total de tienda de un `revertir_mesa` que el lote deshecho no tocó (decisión 209) | `500 error_interno` |
| MD012 | Un registro que debía escribirse no se escribió | `500 error_interno` |
| `40P01`, `55P03`, `57014`, `23505` | Candado, tiempo o carrera sobre el id del lote | `409 conflicto_reintentar` |

**Pruebas.** Unitarias y de pantalla: `tests/mesa.escritura.test.ts` (caso F, R22 a R27 y R36 a R38), `mesa.escritura.vista.test.ts`, `mesa.escritura.render.test.ts`, `mesa.escritura-e2-pantalla.test.ts`, `mesa.escritura-e2b.test.ts`, `mesa.escritura-correcciones.test.ts`, `mesa.escritura-qa-final.test.ts`, `mesa.escritura-recheck.test.ts`, `mesa.nav-opcion-b.test.ts` y `direccion.clase-mesa.test.ts`, más ajustes en guards, 07g (R30), M14, navegación y estáticas. Integración contra Postgres local (`npm run test:integracion`): `tests/integracion/mesa-escritura.int.test.ts` y `mesa-escritura-servicio.int.test.ts` (caso F completo por los servicios, deriva, escrita a medias, composición, copia por `crearProyeccion` real y deshacer cortado). Total del repo con esta versión: 8 944 pruebas en 412 archivos (2 omitidas).

**Cambios respecto a la especificación.**
- **Migración y versión:** `0046` y `0.22.2 · M7 m`, no `0045` y `0.22.1` (decisiones 202 y 214). El humo es `scripts/humo-0046.sql`.
- **«Deshacer» deshace la escritura entera** (todas las tandas del mismo `confirmacion_id`, de la última a la primera) y no un lote suelto; no se deshace una escritura con otra posterior viva sobre sus láminas (decisión 210). Deshacer varias tandas **no es atómico**: si se corta, la pantalla lo dice y otro «Deshacer» retoma (decisión 207). Cualquier planner deshace lo que escribió otro (decisión 208).
- **Totales de tienda ajenos:** §6.4 pedía admin al sobrescribir cifras ajenas; eso vale para los registros. Los totales de tienda los mueve cualquier planner por delta, sin bajar de Σ fijadas (decisión 206).
- **`revertir_mesa` acotado** a lo que tocó el lote deshecho (decisión 209, defensa en profundidad).
- **Tandas:** además de 300 registros y 60 láminas, tope de 200 GML; una lámina partida en tandas deja `escrita_parcial` hasta la última (decisión 211).
- **`mesa_copiada` más estricto que I9:** solo en proyecciones con `copiada_de_id` y para registros decididos antes de la copia; la copia de M7 conserva `decidido_por_id` (decisión 212).
- **[D7] con B2:** con `Y` escrito y la base de `Y+1` sin escribir, sus registros sin decidir se fijan en su vigente (decisión 198).
- **Rechazo nuevo `lamina_desactualizada`** (y MD008 por composición): contrato con E3a (bloque de E3 afinada, punto 7).
- **Pantalla:** un solo componente `escritura-mesa.tsx` en vez de `escritura-modal.tsx` e `historial-escrituras.tsx` (§14).

**Pendiente.** El hito con Javier (sección X), **con su autorización antes de cualquier escritura real**. La lista de versiones de una lámina todavía no trae sus escrituras (`escrituras` va vacío en `GET /api/mesa/laminas/[id]/versiones`) y la hoja `plan` del Excel no tiene la columna «estado de escritura» (§8): los dos quedan para E3a o un ajuste. El camino B (E1c) y E3a toman las versiones siguientes al cerrar (decisión 196).

### Construido E1b (2026-12-02, `0.22.1 · M7 l`)

**Hito: pendiente.** Desde esta versión la sección **W** de `docs/pruebas/cowork-checklist.md` prueba también los puntos 5 y 7 de §6.2 E1 (stock, llegadas, ventana flotante y Excel). Sin migración: todo lo que E1b necesita de la base ya estaba en la `0044` o se lee del flujo de M8. Decisiones **188** (stock y llegadas) y **203** (todo GML con venta en una lámina) de `docs/DECISIONES.md`; el mismo día Javier decidió además lo que viene después (decisiones 204, 205 y 195, bloques de abajo). QA y seguridad de las tres rondas, corregidos en el código (la tercera, sobre el importador y la regla de «Otras», en paralelo con este cierre).

**Qué se construyó.**
- **Stock y llegadas** (§5.6). `src/lib/mesa/stock.ts` es puro: meses puente, stock hoy con piso 0 por GML × agrupación, llegadas a diciembre (con las vencidas) y después, estado logístico de 08b-1b, cobertura y aviso infantil. `src/lib/mesa/servicio-stock.ts` arma el contexto con el modelo de M8: el stock del flujo con su mismo reparto por agrupación, las compras en borrador, confirmada y recibida leídas con `leerRegistrosCompras(db, { estados })` y repartidas con `ingresosPorFila({ estados })`, el número de OC y los embarques. Los dos parámetros `estados` son aditivos: sin ellos, el flujo de M8 calcula exactamente lo de antes (B4). El contexto es el mismo para todas las láminas y se guarda 60 s por carga de `k'` y día, así que abrir láminas seguidas no relee las compras; si la lectura falla, la lámina sale sin stock, con su nota, en vez de dar error.
- **En la tabla por agrupación**: Stock hoy (est.), Por llegar a dic {Y}, Por llegar {Y+1} en adelante y Cobertura (meses de venta de {Y+1}), con el rótulo del stock, la fórmula y las notas del servidor. La cobertura sigue a las 2027 u en pantalla cuando se edita el mix.
- **Ventana flotante** (`ventana-llegadas.tsx`): el mouse o el foco abren una vista previa con las primeras seis líneas, «y *k* líneas más · clic para ver todas» y el Total de todas; un clic o un toque la fija como diálogo (foco atrapado, Esc, clic fuera). El total siempre es la cifra de la celda (R18). La columna Marca muestra la marca de la compra (la de la línea o la de la fila del reparto del lote), no su unidad de marca, porque es la que reconoce quien compró.
- **Excel**: «Descargar Excel» en la barra pide `GET /api/mesa/exportar` (`requirePlanner`, con `?grupo=` y `?anio=`), que devuelve las láminas del grupo con el mismo detalle de la pantalla; el navegador arma `mesa-decision-{Y+1}.xlsx` con SheetJS (`src/lib/mesa/excel.ts`) con las cinco hojas de §8. Todo texto que empieza por `=`, `+`, `-`, `@`, tabulador o retorno se escribe con un apóstrofo delante (`celdaSegura`), para que un nombre no se ejecute como fórmula al abrirlo.
- **Importador**: acepta la forma real del prototipo, con la clave `lam` como alias de `laminas` y un archivo único de decisiones `{ id_de_lamina: documento }` además de los documentos sueltos. La huella de cada decisión la calcula el servidor sobre el documento canónico, así que reimportar sigue siendo idempotente con cualquiera de las dos formas.
- **Todo GML con venta pertenece a una lámina** (decisión 203, regla de Javier del mismo día). Alcance: GML activos de un género de la mesa con venta de tiendas distinta de 0 en `Y−1` o `Y`, o con filas en una proyección en trabajo del año. Si no están en ninguna lámina activa, van a la «Otras líneas menores» de su género, que se crea si falta (id `{genero}-otras`, sin decisiones). Se aplica en tres momentos: en el importador (la vista previa muestra la tarjeta «GML sin lámina que van a Otras» con su venta), al recalcular Claudio y al leer las opciones de la mesa, siempre antes de calcular; la barra avisa «*n* GML nuevos agregados a Otras líneas menores». Una «Otras» con aprobación vigente no recibe GML, porque quedaría desactualizada: esos GML siguen sin lámina y la mesa los muestra como error. Regla pura `planOtras` en `src/lib/mesa/laminas.ts`; la escritura, en `src/lib/mesa/servicio-otras.ts`. **Tras la ronda 3 de QA** se corrigieron dos cosas: retirar una lámina dejaba sus GML vinculados a ella y fuera de la regla (no estaban en ninguna lámina activa, pero tampoco iban a «Otras»); y la auto-agregación ya no corre mientras el año no tenga catálogo de láminas, para no adelantarse a «Crear láminas desde Vector2» (decisión 205) ni al importador creando «Otras» con todos los GML.

**Cambios respecto a la especificación.**
- **Una «Otras» por género, no por género y mundo.** Javier pidió «Otras líneas menores de su género y mundo»; se construyó una por género porque la `0044` solo admite una «Otras» activa por género (índice único) y cambiarlo pedía migración. Es lo que ya decía §5.4.2. Si Javier quiere una por mundo, es una migración aparte.
- **«Sin lámina» pasa de estado normal a error.** §5.4.3 y R10 decían que los GML con venta sin lámina se listaban y no sumaban; ahora se agregan solos a «Otras» y solo quedan sin lámina los bloqueados por una «Otras» aprobada (notas en §5.4.3 y R10).
- **Meses puente del año siguiente** (enero con `k'` = diciembre): `mesa_vector2` solo trae el año de la mesa, así que la venta de esos meses se descuenta con las filas de `Y+1` de la misma proyección, leídas en TypeScript (`leerMesesDeAnio`), sin migración. La nota distingue «sin proyección» de «mes que la proyección no trae».
- **Compras infantiles sin subgénero** (la consulta Q4 no se corrió): se tomó como supuesto que es una línea pendiente cuyo GML no es de un subgénero de la mesa y cuyo género empieza por «INFANT» o «KIDS». **Por confirmar con Javier.** Cambiar la regla es cambiar una función de `stock.ts`. El aviso sale en la lámina y en los avisos de la barra.
- **Notas de lo no repartido**: «sin reparto» (lotes en borrador sin reparto guardado) y «sin agrupación resoluble» informan solo la parte que no se repartió, no el pendiente de la línea entera.
- **Exportar no tiene tope de tamaño.** La revisión lo dejó como menor abierto: se mide con datos reales en el hito; si pesa demasiado, se parte por grupo.

**Pendiente.** El hito con Javier (sección W). Confirmar el supuesto infantil. Medir `exportar` con datos reales. Rotular el importador «migración del prototipo (una vez)» (decisión 204), que todavía dice «Importar mesa (prototipo)»; el importador cambia con el camino B (decisión 205). La siguiente entrega de la mesa que cierre, B o E2, toma la versión siguiente por la decisión 196.

### Decisiones de Javier del 2026-12-02 sobre lo que sigue (decisiones 204 y 205)

**Sin archivos desde 2028 (decisión 204).** La importación del prototipo es una migración de una sola vez, para el objetivo de 2027. Desde la planificación de 2028 nada se importa: las láminas siguen en la base de un año al otro (se corrigen con E3), Claudio se recalcula con la venta publicada en M5, Vector2 se lee de la proyección y las decisiones se toman en la mesa. El plan de Luis, que hoy solo llega en el `datos.json`, lo escribirá Luis por lámina en la mesa (se diseña con E3a). El importador se rotula «migración del prototipo (una vez)» y se retira después del hito de 2027.

**Camino B: la mesa no depende del `datos.json` (decisión 205).** En vez de importar las láminas del prototipo, un botón de admin **«Crear láminas desde Vector2»** arma el catálogo: un GML tiene lámina propia si vendió 500 u o más en `Y−1` o si tiene una decisión del prototipo; el resto va a la «Otras» de su género. Del prototipo solo se importan las decisiones, enganchadas por (género, mundo, línea). Los totales aprobados se respetan exactos y las tiendas que no se ajustaron se reparten con el Claudio recalculado en Vector2, escalado a ese total. **Se especifica aparte** (ficha en construcción, con su propia revisión) y se construye después de E1b; si lleva migración o no, lo dirá su ficha. La respuesta 7 de E3 (importar el prototipo en dos pasadas) queda reemplazada por este camino.

### Construido E1a (2026-12-02, `0.22.0 · M7 k`)

**Hito: pendiente.** Lo recorre Javier con Cowork en la sección **W** de `docs/pruebas/cowork-checklist.md` (puntos 1 a 4, 6 y 8 de §6.2 E1; los puntos 5 y 7, stock, llegadas, ventana flotante y Excel, son de E1b). Decisiones 181 a 187, 192, 193, 196, 197 y 199 a 202 de `docs/DECISIONES.md`; siguen reservadas la 188 (E1b), 189 a 191, 194 y 198 (E2) y 195 (E3).

**Qué se construyó.** E1 se partió en E1a y E1b, como permite §8 (decisión 201). E1a trae el catálogo de láminas, la mesa con Claudio («Recalcular»), Vector2 y Luis, el mix por agrupación, los ajustes por tienda y Benavides, aprobar, guardar sin aprobar, retirar y versiones, el importador del prototipo (Administración, solo admin) y las pestañas Corridas y Láminas. Rutas de §3.1 salvo `exportar`; código en `src/lib/mesa/`, `src/app/api/mesa/`, `src/app/(app)/planificacion/mesa/` y `src/app/(app)/administracion/mesa-importar/`. En la API, los campos de stock y llegadas van nulos hasta E1b. QA y seguridad pasados (`docs/seguridad/auditoria-2026-12-02-0044.md` y `docs/seguridad/auditoria-2026-12-02-07j-e1a.md`).

**Base de datos.** La `0044_mesa_decision.sql` se aplicó en Vector2 el 2026-12-02 con `apply_migration`, en una transacción, y se verificó (funciones idénticas al local por md5, RLS y privilegios, advisors). Al medirla, `mesa_venta_motor` tardaba 16,2 s en frío y 8,0 s en caliente, por encima del límite de 8 s de PostgREST; la **`0045_mesa_venta_motor_plan.sql`** (aplicada el mismo día) fija `work_mem` y `enable_nestloop = off` en la función y la deja en 2,73 s y 318 KB. `mesa_vector2`: 82 ms y 195 KB (30 % sobre los 150 KB previstos; menor). Cifras al pie de la `0044`.

**Pendiente** (al cerrar E1a; E1b ya está construida, bloque de arriba). E1b, la siguiente versión (hoy `0.22.1 · M7 l`), sin migración: stock y llegadas (§5.6, decisión 188), la ventana flotante, el Excel (§8) y los parámetros `estados` de `leerRegistrosCompras` e `ingresosPorFila`. Después, E2 (escritura y clase `mesa` de M14, con la siguiente migración libre, hoy `0046`; hoy `0.22.2 · M7 m`) y E3 (hoy `0.22.3 · M7 n`), por la regla de la decisión 196. La comparación de Claudio con `engine.py` al mismo corte (P11) se hace fuera del repositorio.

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

### Especificación de E3 afinada (2026-12-02)

> **Nota del cierre de E1b (2026-12-02).** Este bloque se escribió y revisó el 2026-12-02, con E1b y E2 en construcción. Los números de versión se dejaron en «la que toque al cerrar» (decisión 196); el de la migración de E3a (`0047`) vale si la de E2 es la `0046` y el camino B no lleva migración. Las respuestas de Javier quedan registradas en la decisión 195 de `docs/DECISIONES.md`; el texto técnico del punto 9 se registra al cerrar E3a. Dos cosas cambiaron después de escribirlo: la respuesta 7 la reemplazó el camino B (decisión 205) y el Excel de E1b se cerró sin la venta por equivalencia de la hoja `gmle` (§7: la añade E3a en `excel.ts` y `exportar`).
>
> **Alcance:** E3 = dividir láminas, editar la composición (agregar, quitar, marcar o desmarcar mal clasificados a mano, y crear una lámina nueva para un GML sin lámina) y grupos de GMLE (editor, venta por equivalencia, mix por grupo). Se entrega en **dos partes** (E3-10): **E3a** = composición, lámina nueva, reactivar y grupos de GMLE, con la siguiente migración libre (al escribir este bloque, la `0047`); **E3b** = dividir, con su propia migración (la siguiente libre por orden de cierre, decisión 48). Cada parte toma la versión que le toque al cerrar por la regla de la decisión 196 (E1b cerró como `0.22.1 · M7 l`; la siguiente entrega de la mesa que cierre, sea el camino B o E2, toma la siguiente, y así). Decisión **195** al cerrar E3a (texto en el punto 9); E3b añade la siguiente libre si cambia algo del diseño. Este bloque **reemplaza** lo que dicen de E3 §3.2 (las tres filas E3), §4.9, §5.10, la fila E3 de §8 y la de §14, y el punto 13 de §6.2. Lo demás de la ficha sigue igual.
>
> **Base de código revisada:** `0.22.0 · M7 k` (`53cdb0e`): `src/lib/mesa/{consultas,servicio,decisiones,mix,laminas,esquemas,tipos-api,avisos}.ts`, `src/app/api/mesa/**` y `0044_mesa_decision.sql` (`registrar_decision_lamina`, tablas `laminas`, `lamina_gml`, `lamina_grupos_gmle`, `lamina_grupo_equivalencias`).

#### 0. Lo que cambia respecto de la ficha (y por qué)

| # | La ficha decía | E3 afinada | Por qué |
|---|---|---|---|
| E3-1 | E3 «sin migración (si la venta por equivalencia necesita una función, la siguiente libre)» | **Migración `0047_mesa_composicion.sql`** (la siguiente libre después de la `0046` de E2; si E2 no cierra antes, la que toque por orden de cierre, decisión 48). Trae 2 columnas aditivas en `laminas`, 5 funciones nuevas y un `create or replace` aditivo de `registrar_decision_lamina` (§2). E3b trae `dividir_lamina_mesa` en su propia migración | (a) `venta_seguimiento` solo da el nivel de equivalencia cuando la proyección tiene filas GMLE de ese GML (`0043`, I2). (b) Dividir, cambiar la composición y guardar los grupos cambian varias filas de varias tablas, que tienen índices únicos parciales, y tienen que pasar todo o nada. Con `supabase-js` serían varias peticiones sin transacción. (c) `registrar_decision_lamina` exige una corrida `motor` (decisión 199) y escribe una sola lámina. La regla 196 permite una migración en un parche («lleve o no migración»). |
| E3-2 | Dividir: «mismo autor y fecha de origen» | **Autor = quien divide**. `fecha_origen` = la fecha de la aprobación original (o su `fecha_origen`). La nota cita al aprobador original | Es la misma regla que la auditoría de la `0044` (I-3): el registro inmutable no puede quedar atribuido a otra persona. Además, el aprobador original puede estar inactivo (`perfil_no_valido`). |
| E3-3 | Dividir: «si no puede cuadrar, `409 cuadre_imposible`» | **El cuadre se elige por bloque y nunca falla.** Si lo vigente de la proyección mirada en ese bloque es exactamente lo aprobado (la lámina está escrita, adoptada o cargada a mano igual), cada nueva recibe la suma de lo vigente de sus GML (vía «vigente»). Si no, recibe lo aprobado repartido con `foto.pesos_gml` (vía «foto»). En los dos casos se reparte por mayor resto. `cuadre_imposible` se quita | Por construcción, las nuevas suman exactamente la original y, por la vía «vigente», cuadran por GML con lo escrito. «Ajustar la tienda más grande» no era determinista frente a empates. |
| E3-4 | `desactualizada` = la composición activa no coincide con `gml_ids` de la aprobación | Además: **cualquier cambio de composición posterior a la aprobación** la deja `desactualizada`, también marcar o desmarcar un mal clasificado. Se detecta con `laminas.composicion_at` (columna nueva) y `aprobacion.created_at` | Cambiar el rol no cambia `gml_ids`, pero sí cambia lo que E2 escribe (el mal clasificado va en 0). El listado no lee la `foto` (R39), y `mesa_estado_laminas` ya devuelve `created_at`. |
| E3-5 | Grupos: `PUT { version_vista, … }` | `version_grupos_vista` contra `laminas.version_grupos` (columna nueva) | Los grupos no tienen versión propia. `version_composicion` es de los GML. |
| E3-6 | Dividir: «Mix y eqmix se copian» | El mix (fijadas y foto) se copia. **El eqmix solo se copia en los grupos que caen enteros en una sola nueva** | Un grupo repartido entre dos láminas no conserva su significado. El eqmix no se escribe en la proyección (solo sirve para comprar). |
| E3-7 | Composición: solo `agregar` y `quitar` | Se añaden `cambiar` (rol y destino de un GML que ya está), `GET` de composición y **`POST /api/mesa/laminas` (lámina nueva)** | Sin `cambiar` no se puede marcar a mano el mal clasificado de un GML que ya está en la lámina. Sin «lámina nueva», un GML con venta de un mundo que no tiene lámina en su género, y sin «Otras» en ese género, no tiene dónde ir (§5.4.3: «agregarlos es E3»). |
| E3-8 | La decisión de dividir cita una corrida `motor` (decisión 199) | **Se mantiene la 199 sin excepciones.** Cada versión `division` cita la corrida de la versión que reparte si es `motor` y está activa; si es `prototipo` (o está inactiva), la vigente de Claudio; sin ninguna, `409 sin_corrida`. La foto conserva `vector`, `huella_corrida` y `k_prima` de A y anota `division.corrida_origen` | La foto manda [D2], así que la cifra no se desliga de lo aprobado. Citar la `prototipo` dejaría vacía la tabla por tienda de las nuevas (`valoresDeLamina` filtra `mesa_valores_prototipo` por `lamina_id`, `servicio.ts:249-271`) y contradiría el descartado de la 199. Es el mismo conjunto que `corridasPermitidas` (`servicio.ts:881`). |
| E3-9 | Dividir: la fuente de las nuevas no se decía (se copiaba la de A) | **`fuente = 'manual'`** en `d_cierre` y `d_siguiente` de cada nueva, con la parte que le toca. La fuente original queda en `foto.division.fuentes_origen` | «Guardar y volver a aprobar» reusa la fuente vigente (`servicio.ts:1224-1231`): con `luis` la nueva daría `409 luis_no_elegible` (Luis queda «grupo de varias»), y con `claudio` o `vector2` la pantalla rotularía una cifra que no es el Claudio ni el Vector2 de la nueva. La nota de la división pasa el mínimo de `manual`. |
| E3-10 | E3 en una sola entrega, después de E2 | **E3a** (composición, lámina nueva, reactivar, grupos, venta por equivalencia; `0047`) y **E3b** (dividir) | Solo dividir y R41 necesitan `destinoPorBloque` y `planLamina` de E2. Lo demás solo necesita que E2 rechace las desactualizadas, que se le pide ya (§7). |

#### 1. Objetivo de E3

Que el catálogo de láminas se pueda corregir dentro de Vector2 sin perder lo aprobado. Javier necesita cuatro cosas. Separar las láminas que mezclan mundos, porque E2 las rechaza (`lamina_por_resolver`). Agregar los GML con venta que quedaron sin lámina. Marcar a mano un GML que el maestro tiene en otro mundo. Definir los grupos de GMLE importados «por definir», para ver su venta y fijar el mix por grupo, que sirve para comprar.

#### 2. Modelo de datos (`supabase/migrations/0047_mesa_composicion.sql` en E3a; `dividir_lamina_mesa` en la migración de E3b)

Mismas convenciones que la `0044`: idempotente, sin `drop`, `delete`, `truncate` ni `do $$`, cuerpos sin `--`, `security invoker`, `search_path = ''`, `execute` solo para `service_role`, `comment on` en todo. Las funciones de escritura devuelven sus errores de regla en el `jsonb` (`{ codigo, … }`), sin `raise` (patrón de `registrar_decision_lamina`). Última sentencia: `insert into public.migraciones_aplicadas (nombre, nota) values ('0047_mesa_composicion', '…') on conflict (nombre) do nothing`. Se aplica con el MCP **en `vector-two`** después del humo dos veces en local y antes del código de E3. Es inocua para la versión desplegada: añade dos columnas con defecto y funciones nuevas, y cambia **una** función existente de forma aditiva: `registrar_decision_lamina` acepta un `version_composicion_vista` opcional (I2); si no viene, no se valida y se comporta como hoy. La migración de E3b sigue las mismas reglas.

**Orden de candados (vale para todas las funciones de E3 y para `registrar_decision_lamina`):** primero los candados de aviso `('mesa_decision:' || lamina_id, anio)`, en orden ascendente de lámina y de año; después los `for update` de filas de `laminas`, en orden de id. Así ninguna de ellas puede quedar esperando a otra en ciclo.

**2.1 Columnas nuevas en `laminas`**

| Columna | Tipo | Nulo | Regla / por qué |
|---|---|---|---|
| `composicion_at` | `timestamptz` | sí | La pone `clock_timestamp()` **tomado después de los candados** en cada cambio de composición (`editar_composicion_lamina`, `dividir_lamina_mesa` en la origen). No `now()`: es el inicio de la transacción, y una edición que esperó un candado quedaría con una hora anterior a la de una aprobación que entró en medio (I2). Nula = sin cambios desde que se creó la lámina. Una aprobación con `created_at < composicion_at` queda `desactualizada` (E3-4). Se declara `add column if not exists composicion_at timestamptz`. |
| `version_grupos` | `integer not null default 1 constraint laminas_version_grupos_check check (version_grupos >= 1)` | no | La sube `guardar_grupos_gmle`. Es la concurrencia del editor de grupos (E3-5). El `check` va en línea dentro de `add column if not exists`, así que se omite entero si la columna ya existe (idempotente sin `do $$`). |

`version_composicion` (de la `0044`) sube en cada cambio de composición. Las láminas nuevas nacen con 1. **Sin tablas nuevas.** `lamina_gml`, `lamina_grupos_gmle` y `lamina_grupo_equivalencias` ya tienen `select, insert, update` para `service_role`. **`decisiones_lamina` gana un tercer escritor en E3b**: `dividir_lamina_mesa`. La prueba estática cambia a «la escriben `registrar_decision_lamina`, `importar_mesa_prototipo` y `dividir_lamina_mesa`; ningún archivo de `src/` hace `insert` directo».

**2.2 Funciones nuevas**

| Función | Tipo | Contrato |
|---|---|---|
| `mesa_venta_equivalencias(p jsonb)` | `sql stable`, `set work_mem = '16MB'` | **Entrada:** `{ gml_ids: uuid[] (1..400), cubetas: [{ c, desde, hasta }] (1..4) }`. **Salida:** un solo jsonb `{ cargas: { "aaaa-mm": carga_id }, gml: [uuid], eq: [uuid], v: [[i_gml, i_eq, [u_c1, …]]] }`. **Reglas:** unidades netas de **tiendas `tipo = 'Tienda'`** (nunca el CD), por `equivalencias.genero_mundo_linea_id` (la identidad del árbol, no la de la proyección), solo cargas publicadas (`venta_stock_vigente`), sin filtrar `activo` de tiendas ni de equivalencias (como la `0033`), solo tuplas con alguna cubeta distinta de 0, orden determinista. Preagrega por (equivalencia, periodo) entrando por la PK de los hechos que empieza por `carga_id`, como `venta_seguimiento`. **Presupuesto:** una lámina ≤ 300 ms y ≤ 50 KB; todas las láminas con grupos (Excel) ≤ 2 s y ≤ 400 KB. Si en frío pasa de 1 s, `set enable_nestloop = off`, como la `0045` (decisión 202). Se mide al aplicar y se anota al pie. |
| `editar_composicion_lamina(p jsonb)` | `plpgsql` | **Entrada:** `{ lamina_id, perfil_id, anio_actual, version_composicion_vista, agregar: [{ gml_id, rol, destino_gml_id }], quitar: [uuid], cambiar: [{ gml_id, rol, destino_gml_id }] }` (cada lista ≤ 200; `anio_actual` = año de `k'`, lo pone el servidor). **Pasos, en una transacción:** (1) Perfil activo admin o planner (`perfil_no_valido`). (2) **Candados `mesa_decision` de todos los años con decisiones de esta lámina y de `anio_actual`, en orden ascendente**, y **después** `select … from laminas where id = … for update`; a partir de aquí se toma `v_ahora = clock_timestamp()` (I2). Este par es el punto de serialización de composición, grupos, división y aprobación. (3) Lámina inactiva o inexistente → `lamina_no_encontrada`. Versión distinta → `{ codigo: 'composicion_cambio', version }`. **Año anterior:** si la lámina tiene una aprobación vigente de un año `< anio_actual` y hay una proyección `en_trabajo` con ese `anio_en_curso` → `{ codigo: 'anio_anterior_pendiente', anio }` (pregunta 2). (4) Validaciones, sin escribir nada si fallan, con `{ codigo, gml_id, … }`. Un GML en dos listas → `gml_repetido`. `agregar`: el nodo existe y está activo (`gml_inactivo`), su `genero_id` es el de la lámina (`genero_distinto`) y no está ya en ella (`gml_repetido`). Si tiene vínculo activo en **otra lámina activa** → `gml_en_otra_lamina` (con `lamina_id` y `titulo`); si el vínculo activo es de una lámina **inactiva**, el GML «se mueve» (paso 5). **`mundo_distinto` solo para las filas que entran como propio** (un `agregar` con rol propio o un `cambiar` a propio) en una lámina que no es «Otras», comparadas con `laminas.mundo_id`; las filas que ya estaban no se revalidan, así que una importada con dos mundos se puede editar (I5). `quitar` y `cambiar`: el GML está activo en la lámina (`gml_fuera_de_lamina`). No se quita el destino de un mal clasificado que se queda (`destino_en_uso`). Al final, cada `mal_clasificado` tiene como destino un **propio activo de la misma lámina, distinto de él** (`destino_invalido`), y quedan de 1 a 200 GML (`lamina_vacia` · `demasiados_gml`). (5) Escribe: desactiva los vínculos quitados y los vínculos de grupo de las equivalencias de esos GML en los grupos de esta lámina; actualiza `rol` y `destino_gml_id` de los cambiados; inserta los agregados. **GML que se mueve (I3):** `for update` de la lámina inactiva de origen (después de la propia, en orden de id), desactiva su vínculo allí y los vínculos de grupo de sus equivalencias en grupos de **cualquier lámina inactiva**. En una lámina que no es «Otras», si todos los propios activos quedan de **un solo mundo distinto** de `mundo_id`, `mundo_id` pasa a ese mundo (una violación del único de título → `titulo_en_uso`). Pone `version_composicion + 1`, `composicion_at = v_ahora` y, si desactivó algún vínculo de grupo, `version_grupos + 1`. (6) Devuelve `{ lamina, aprobaciones_desactualizadas: [{ anio, version }] }`, que son las aprobaciones vigentes de cualquier año que quedan desactualizadas. |
| `crear_lamina_mesa(p jsonb)` | `plpgsql` | **Entrada:** `{ perfil_id, id, titulo, es_otras, nota, gml: [{ gml_id, rol, destino_gml_id }] (1..200) }`. Con candado de aviso `('mesa_lamina:' \|\| id)`. Id ya existente, activo o no → `id_en_uso`. Todos los GML deben ser del mismo género (`genero_distinto`); ese es el `genero_id`, que debe estar activo (`genero_inactivo`). El servidor rechaza antes, en TypeScript, un género sin grupo de pantalla (`grupoPantallaDe` nulo, como `OTROS`): `genero_sin_mesa`, porque esa lámina nunca saldría en la mesa. `mundo_id` = el mundo común de los propios (`mundos_mezclados` si son varios), nulo en «Otras». Aplica las mismas reglas de GML y destino que `editar_composicion_lamina`, incluido mover un GML desde una lámina inactiva con su limpieza de vínculos de grupo (I3), y `mundo_distinto` para los propios fuera de «Otras». Única de título u «Otras» → `titulo_en_uso` · `otras_en_uso`. Inserta con `origen = 'mesa'`, `version_composicion = 1` y `composicion_at` nulo. Devuelve `{ lamina }`. |
| `guardar_grupos_gmle(p jsonb)` | `plpgsql` | **Entrada:** `{ lamina_id, perfil_id, version_grupos_vista, grupos: [{ id \| null, grupo, es_resto, descripcion, orden, equivalencia_ids: uuid[] }] (0..60, ≤ 2 000 equivalencias en total) }`. **Pasos:** (1) Perfil y `for update` de la lámina, como arriba; versión distinta → `{ codigo: 'grupos_cambiaron', version }`. (2) Validaciones: un id que no es de un grupo activo de esta lámina → `grupo_ajeno`; nombre (1–60) repetido sin distinguir mayúsculas → `grupo_repetido`; más de un resto → `dos_restos`; resto con equivalencias → `resto_con_equivalencias` (el resto es implícito); una equivalencia dos veces → `equivalencia_repetida`; una equivalencia que no es de un GML activo de la lámina (propio o mal clasificado), según `equivalencias.genero_mundo_linea_id` → `equivalencia_ajena`. (3) Escribe en un orden que no choca con los únicos parciales: desactiva los grupos de la lámina que no vienen y sus vínculos; pone `es_resto = false` y `grupo = id::text` a los que se conservan (nombre provisional, así un intercambio de nombres no choca); aplica los valores finales; inserta los nuevos; desactiva los vínculos que sobran y después inserta los que faltan. Antes de insertar, **libera los vínculos huérfanos (I3):** si una equivalencia pedida está activa en un grupo de otra lámina que está inactiva, o cuya equivalencia ya no es de ningún GML activo de esa lámina (el árbol la reclasificó o el GML se movió), ese vínculo se desactiva y esa lámina sube `version_grupos`. Si no es huérfano → `{ codigo: 'equivalencia_en_otra_lamina', equivalencia_id, lamina_id, titulo }` (también si llega del `23505` del índice por carrera). (4) Pone `version_grupos + 1`. Devuelve `{ version_grupos, grupos: [{ id, grupo }] }`. **No toca `decisiones_lamina`:** el eqmix guardado es historia (§5.3 de E3). |
| `reactivar_lamina_mesa(p jsonb)` | `plpgsql` | **Entrada:** `{ lamina_id, perfil_id }`. Perfil activo **admin** (`perfil_no_valido`). `for update` de la lámina. Inexistente → `lamina_no_encontrada`; ya activa → devuelve la lámina sin cambios. Con nuevas (`exists laminas.dividida_de = id`) → `lamina_dividida`. Sin vínculos activos, o con algún vínculo propio inactivo cuyo GML está hoy activo en otra lámina → `{ codigo: 'gml_movidos', gml: [{ gml_id, lamina_id, titulo }] }`. Un `23505` de título o de «Otras» → `titulo_en_uso` · `otras_en_uso`. Pone `activo = true`. Como mover un GML toma el `for update` de la lámina inactiva de origen, reactivar y mover se serializan (menor 6). |
| `registrar_decision_lamina(p jsonb)` (cambio aditivo, `create or replace`) | `plpgsql` | Igual que en la `0044` más un paso tras el candado y la lectura de la lámina: si `p ? 'version_composicion_vista'` y difiere de `laminas.version_composicion` → `{ codigo: 'composicion_cambio', version }`, sin escribir. Si no viene, no se valida (compatible con el código desplegado). `decidir()` lo manda siempre desde E3a, con la versión que leyó `cargarLamina` (I2). Firma, permisos y `comment on` iguales. |
| `dividir_lamina_mesa(p jsonb)` **(E3b)** | `plpgsql` | **Entrada:** `{ anio, perfil_id, origen_id, version_vista, version_composicion_vista, nuevas: [{ id, titulo, mundo_id \| null, es_otras, nota, luis_grupo, orden, gml: [{ gml_id, rol, destino_gml_id }], grupos: [{ grupo, es_resto, descripcion, orden, equivalencia_ids }], decisiones: [{ tipo: 'aprobacion' \| 'ajustes', corrida_id, proyeccion_id, gml_ids, tiendas, mix, eqmix (claves = NOMBRE del grupo, como el importador), d_cierre, d_siguiente, foto (foto.eqmix_efectivo por nombre), nota, fecha_origen }] (0..2) }] (2..8) }`. **Topes** antes del candado (`demasiado_grande`): ≤ 8 nuevas, ≤ 200 GML en total, ≤ 60 grupos por nueva, foto ≤ 256 KB. **Pasos, en una transacción:** (1) Perfil. Candados de aviso `('mesa_decision:' \|\| origen_id, a)` de **todos los años** con decisiones de la origen, en orden ascendente (el de `anio` es el mismo de `registrar_decision_lamina`), y después `for update` de la lámina origen. Año anterior pendiente → `anio_anterior_pendiente`, como en `editar_composicion_lamina`. (2) Origen activa (`lamina_no_encontrada`); versión máxima del año = `version_vista` (`lamina_cambio`); `version_composicion` = vista (`composicion_cambio`). (3) La unión de los `gml` de las nuevas es **exactamente** la composición activa de la origen, sin repetidos → si no, `{ codigo: 'gml_no_cubiertos', faltan, sobran, repetidos }`. Cada mal clasificado va en la misma nueva que su destino y conserva rol y destino (`destino_separado`). Todos los GML de una nueva que no es «Otras» son propios del mismo mundo, que es su `mundo_id` (`nueva_mezcla_mundos`). Una nueva «Otras» solo si la origen es «Otras», y como mucho una (`otras_no_permitida`). Un id ya existente, activo o no → `id_en_uso`. Cada equivalencia de un grupo debe ser de un GML de su nueva (`equivalencia_ajena`). (4) Decisiones: la corrida existe, está activa, es del año y es **`motor`** (decisión 199, E3-8) → si no, `corrida_invalida`. `d_cierre.fuente` y `d_siguiente.fuente` = `'manual'` (E3-9). `gml_ids` = la composición de la nueva. En una aprobación: enteros de 0 a 100 000 000, `d_siguiente.valor = tiendas + aperturas` y foto objeto. **Cuadre** (defensa en profundidad del servidor): si la origen tiene aprobación vigente en `anio`, Σ de las nuevas de `d_cierre.valor`, `d_siguiente.tiendas` y `d_siguiente.aperturas` = los de esa aprobación, exacto → si no, `cuadre_invalido`. (5) Escribe, en este orden: desactiva los vínculos de grupo, los grupos y los `lamina_gml` de la origen y la origen misma (`activo = false`, `composicion_at = clock_timestamp()`). Inserta las nuevas (`origen = 'division'`, `dividida_de = origen_id`, `genero_id` de la origen, `version_composicion = 1`), sus vínculos y sus grupos con sus vínculos. Inserta las decisiones con versión 1, 2…, `origen = 'division'` y autor (nombre y rol) **leído de `perfiles`**. Un `23505` de título o de «Otras» → `titulo_en_uso` · `otras_en_uso`. (6) Devuelve `{ laminas: [id], decisiones: n }`. |

#### 3. Contratos de API (E3)

Convenciones de §3: guard primero, zod 4 `strictObject`, `{ data }` o `{ error, codigo }`, `leerConsultaDireccion` para la query y `leerCuerpo` para el cuerpo. Todo el acceso a la base pasa por `src/lib/mesa/consultas.ts` (nombra las 6 funciones nuevas (5 en E3a y 1 en E3b), la versión aditiva de `registrar_decision_lamina`, las 2 columnas y `equivalencias` para el editor). La lógica va en un archivo nuevo, **`src/lib/mesa/servicio-laminas.ts`**, para no engordar `servicio.ts` (1 405 líneas). Con `anio` distinto del año de `k'`, dividir responde `409 anio_solo_lectura`. Las filas marcadas «E3b» son de E3b; el resto es E3a. La composición y los grupos no son por año, así que no tienen ese error.

| Ruta | Método | Guard | Entrada | Respuesta y errores |
|---|---|---|---|---|
| `/api/mesa/laminas` | POST | `requirePlanner` | `crearLaminaSchema` | `201 { lamina: LaminaResumenApi }`. `400`; `409 id_en_uso`, `titulo_en_uso`, `otras_en_uso`, `genero_distinto`, `genero_inactivo`, `genero_sin_mesa`, `mundos_mezclados`, `mundo_distinto`, `gml_en_otra_lamina`, `gml_inactivo`, `destino_invalido`. |
| `/api/mesa/laminas/[id]/composicion` | GET | `requirePlanner` | `?anio=` | `ComposicionLaminaApi` (abajo). `404 lamina_no_encontrada`. |
| `/api/mesa/laminas/[id]/composicion` | PATCH | `requirePlanner` | `composicionSchema` | `200 { lamina: LaminaDetalleApi, avisos: ['aprobacion_desactualizada'?] }`. `400`; `404`; `409 composicion_cambio`, `anio_anterior_pendiente`, `gml_en_otra_lamina`, `genero_distinto`, `mundo_distinto`, `gml_inactivo`, `gml_repetido`, `gml_fuera_de_lamina`, `destino_invalido`, `destino_en_uso`, `lamina_vacia`, `demasiados_gml`, `titulo_en_uso`. |
| `/api/mesa/laminas/[id]/dividir` **(E3b)** | POST | `requireAdmin` (pregunta 1) | `dividirSchema` | `simular: true` → `200 DivisionSimuladaApi`. `simular: false` → `201 { laminas: string[], decisiones: number }`. `400`; `404`; `409 gml_no_cubiertos`, `destino_separado`, `nueva_mezcla_mundos`, `otras_no_permitida`, `id_en_uso`, `titulo_en_uso`, `otras_en_uso`, `lamina_cambio`, `composicion_cambio`, `aprobacion_desactualizada` (la origen tiene una aprobación vigente desactualizada: hay que reaprobarla antes), `anio_anterior_pendiente`, `sin_corrida` (ninguna corrida motor que citar, E3-8), `referencia_requerida` (algún bloque iría por la foto sin `pesos_gml` y no se eligió proyección, §5.2.3), `simulacion_distinta`, `anio_solo_lectura`, `proyeccion_no_encontrada`, `proyeccion_no_editable`; `503 lectura_lenta`. |
| `/api/mesa/laminas/[id]/grupos-gmle` | GET | `requirePlanner` | `?anio=` | `GruposGmleEditorApi` (abajo). `404`; `503 lectura_lenta`. |
| `/api/mesa/laminas/[id]/grupos-gmle` | PUT | `requirePlanner` | `gruposGmleSchema` | `200 GruposGmleEditorApi`. `400`; `404`; `409 grupos_cambiaron`, `grupo_ajeno`, `grupo_repetido`, `dos_restos`, `resto_con_equivalencias`, `equivalencia_repetida`, `equivalencia_ajena`, `equivalencia_en_otra_lamina`. |
| `/api/mesa/laminas/[id]/versiones` (cambio, E3b) | GET | `requirePlanner` | `?anio=` | Ya responde para láminas inactivas (`leerVersiones` no mira `activo`). Solo gana `dividida_en: string[]` y `dividida_de: string \| null`: la historia de la origen sigue consultable desde «viene de». |
| `/api/mesa/laminas/[id]` PATCH (cambio) | PATCH | igual | igual | Reactivar (`activo: true`, solo admin como hoy) pasa por `reactivar_lamina_mesa`: `409 lamina_dividida`, `409 gml_movidos` (con la lista de GML y dónde están), `409 titulo_en_uso` · `otras_en_uso`. Retirar sigue como hoy. |
| `/api/mesa/laminas/[id]/ajustes` · `aprobar` (cambio) | POST | igual | igual | (a) **eqmix con grupos retirados (B1):** `detalleDe` filtra `decision.eqmix` a los ids de `c.grupos` (hoy lo devuelve entero, `servicio.ts:1080`), y `decidir()` **descarta** las claves de grupos inactivos de esta misma lámina con el aviso `eqmix_grupo_inactivo`, en vez de responder 400 (hoy `servicio.ts:1187-1189`). Una clave que no es un grupo de esta lámina, activo o no, sigue en `400 valor_invalido`. (b) Nuevo `400 eqmix_invalido`: la lámina tiene grupos, **ninguno por definir**, la base de algún grupo es mayor que 0 (o hay fijadas), y el eqmix efectivo no suma 100 ± 0,05; solo al aprobar. (c) Nuevo `409 composicion_cambio`: `decidir()` manda a `registrar` el `version_composicion` que leyó (I2). |

```ts
// esquemas.ts (añadidos)
const gmlRol = z.strictObject({ gml_id: uuid, rol: z.enum(["propio", "mal_clasificado"]), destino_gml_id: uuid.nullable() })
  .refine((g) => (g.rol === "mal_clasificado") === (g.destino_gml_id !== null) && g.destino_gml_id !== g.gml_id, { message: "destino" });
export const composicionSchema = z.strictObject({
  version_composicion_vista: z.int().min(1),
  agregar: z.array(gmlRol).max(200).default([]), quitar: z.array(uuid).max(200).default([]), cambiar: z.array(gmlRol).max(200).default([]),
}).refine((c) => c.agregar.length + c.quitar.length + c.cambiar.length > 0, { message: "sin_cambios" });
export const crearLaminaSchema = z.strictObject({
  id: slugLamina, titulo: z.string().trim().min(1).max(80), es_otras: z.boolean().default(false),
  nota: z.string().trim().max(300).nullable().default(null), gml: z.array(gmlRol).min(1).max(200),
});
const nuevaLamina = z.strictObject({
  id: slugLamina, titulo: z.string().trim().min(1).max(80), es_otras: z.boolean().default(false),
  gml_ids: z.array(uuid).min(1).max(200), nota: z.string().trim().max(300).nullable().default(null),
});
export const dividirSchema = z.strictObject({
  anio, simular: z.boolean(), version_vista: z.int().min(0), version_composicion_vista: z.int().min(1),
  proyeccion_id: uuid.nullable(),                       // null = repartir con la foto (sin proyección de referencia)
  huella_simulacion: z.string().length(64).optional(),  // obligatoria con simular: false
  nuevas: z.array(nuevaLamina).min(2).max(8),
}).superRefine(/* ids distintos; un GML en una sola nueva; simular false ⇒ huella_simulacion */);
export const gruposGmleSchema = z.strictObject({
  version_grupos_vista: z.int().min(1),
  grupos: z.array(z.strictObject({
    id: uuid.nullable(), grupo: z.string().trim().min(1).max(60), es_resto: z.boolean(),
    descripcion: z.string().trim().max(300).nullable(), equivalencia_ids: z.array(uuid).max(2000),
  })).max(60),
}).refine((g) => g.grupos.reduce((s, x) => s + x.equivalencia_ids.length, 0) <= 2000);
```

```ts
// tipos-api.ts (añadidos y cambios)
export type ComposicionLaminaApi = {
  lamina: { id: string; titulo: string; es_otras: boolean; genero: string; mundo: { id: string; nombre: string } | null; version_composicion: number };
  gml: { id: string; nombre: string; mundo: string; rol: "propio" | "mal_clasificado"; destino_gml_id: string | null; activo_arbol: boolean;
         venta: [number, number] | null }[];                         // [Y−1, Y ene–k'], tiendas; misma fuente que candidatos
  candidatos: { id: string; nombre: string; mundo_id: string; mundo: string; venta: [number, number] | null; de_lamina_retirada: string | null }[];   // mismo género, sin lámina activa; venta de la corrida de referencia como `gml_sin_lamina` (servicio.ts:514-535); sin corrida, null
  aprobaciones: { anio: number; version: number; solo_lectura: boolean }[];   // las vigentes que un cambio dejaría desactualizadas
};
export type DivisionSimuladaApi = {
  origen: { id: string; titulo: string; estado: EstadoLamina; version: number; aprobacion_version: number | null; tiene_ajustes: boolean };
  nuevas: { id: string; titulo: string; es_otras: boolean; mundo: { id: string; nombre: string } | null;
    gml: { id: string; nombre: string; rol: "propio" | "mal_clasificado" }[];
    versiones: ("aprobacion" | "ajustes")[];
    cierre: number | null; siguiente: { tiendas: number; aperturas: number; valor: number } | null;   // null sin aprobación
    tiendas: { tienda_id: string; cierre: number | null; siguiente: number | null }[];               // el vector que guarda la foto
    grupos_gmle: { grupo: string; equivalencias: number; por_definir: boolean; es_resto: boolean; eqmix: number | null }[];
    mix_fijado: Record<string, number> }[];
  bloques: { bloque: string; aprobado: number; via: "vigente" | "foto"; vigente: number | null; por_nueva: Record<string, number> }[];
  cuadre: { cierre: [number, number]; siguiente_tiendas: [number, number]; aperturas: [number, number] } | null;   // [origen, Σ nuevas]
  avisos: AvisoMesa[];
  huella_simulacion: string };
export type GruposGmleEditorApi = {
  version_grupos: number;
  grupos: { id: string; grupo: string; es_resto: boolean; descripcion: string | null; orden: number | null; equivalencia_ids: string[] }[];
  equivalencias: { id: string; gml_id: string; gml: string; codigo: string; nombre: string; es_generica: boolean; activo: boolean;
                   venta: [number, number, number]; grupo_id: string | null }[];   // activas, más las inactivas con venta; se leen con `leerTodo` por tandas de 100 GML (hasta 5 000 filas: pasa el límite de 1 000 de PostgREST y el largo de URL de un `.in()` de 200 uuid)
  sin_grupo: number };                                                // equivalencias sin grupo (con resto, van al resto)
export type GrupoGmleLaminaApi = {    // reemplaza la de E1a
  id: string; grupo: string; descripcion: string | null; es_resto: boolean; por_definir: boolean;
  venta: [number, number, number] | null; pct: [number | null, number | null, number | null]; pp: number | null;
  mix_base: number | null; mix: number | null; fijada: boolean; unidades_siguiente: number | null; origen_mix: "foto" | "vivo" };
// LaminaDetalleApi gana: grupos_gmle_resumen: { version_grupos: number; por_definir: number; calculable: boolean;
//   sin_grupo: [number, number, number] | null } | null; composicion: { version: number; composicion_at: string | null };
//   dividida_de: { id: string; titulo: string } | null
// CodigoAvisoMesa gana: "aprobacion_desactualizada" | "composicion_cambio" | "equivalencias_sin_grupo" | "eqmix_grupo_inactivo"
//   | "division_por_foto" | "eqmix_no_se_copia" | "grupos_por_definir_copiados" | "viene_de_division" | "grupos_cambiaron_tras_aprobar"
// FotoDecision.pesos_origen gana "division"; FotoDecision gana version_grupos?: number y
//   division?: { de: string; version: number; via: Record<string, "vigente" | "foto">; corrida_origen: string;
//                fuentes_origen: { cierre: FuenteDecision; siguiente: FuenteDecision } }
// GrupoGmleLaminaApi reemplaza la de E1a: se coordina con la hoja `gmle` del Excel de E1b (§7).
```

**Mensajes nuevos** (en `avisos.ts`, con `{Y}`, `{Y+1}` y nombres, sin literales):

| Código | HTTP | Mensaje |
|---|---|---|
| `gml_en_otra_lamina` | 409 | «{gml} ya está en la lámina {título}. Quítalo de ahí primero.» |
| `mundo_distinto` | 409 | «{gml} es de {mundo}, no de {mundo de la lámina}: agrégalo como mal clasificado, a «Otras» o a otra lámina.» |
| `genero_distinto` | 409 | «{gml} no es de {género de la lámina}.» |
| `destino_invalido` · `destino_en_uso` | 409 | «El destino de un mal clasificado debe ser un GML propio de la misma lámina.» · «{gml} es el destino de {mal clasificado}: cambia o quita primero el mal clasificado.» |
| `lamina_vacia` | 409 | «Una lámina necesita al menos un GML. Para retirarla, pide a un admin que la desactive.» |
| `composicion_cambio` · `grupos_cambiaron` | 409 | «{nombre} cambió esta lámina mientras editabas. Recarga para ver su versión (perderás tus cambios).» |
| `gml_no_cubiertos` | 409 | «Cada GML de la lámina debe ir en una sola lámina nueva. Faltan: {lista}. Repetidos: {lista}.» |
| `destino_separado` | 409 | «{mal clasificado} va con su destino {gml}: déjalos en la misma lámina nueva.» |
| `nueva_mezcla_mundos` | 409 | «{nueva} mezcla GML de {mundos}: sepáralos o márcalos como mal clasificados.» |
| `id_en_uso` · `titulo_en_uso` | 409 | «Ya existe una lámina con el id {id} (las ids no se reutilizan).» · «Ya hay una lámina activa «{título}» en {mundo}.» |
| `aprobacion_desactualizada` | 409 | «La aprobación de {lámina} es de antes de su último cambio de composición: vuelve a aprobarla antes de dividirla.» |
| `simulacion_distinta` | 409 | «La lámina o la proyección cambiaron desde la vista previa. No se dividió nada: vuelve a simular.» |
| `equivalencia_repetida` · `equivalencia_ajena` · `dos_restos` | 409 | «{equivalencia} está en dos grupos.» · «{equivalencia} no es de un GML de esta lámina.» · «Solo puede haber un grupo «Resto».» |
| `eqmix_invalido` | 400 | «El mix por grupo de GMLE suma {s} %: debe sumar 100 %.» |
| `lamina_dividida` | 409 | «{lámina} se dividió en {nuevas}: no se puede reactivar.» |
| `gml_movidos` | 409 | «No se puede reactivar {lámina}: {gml} ya está en {lámina}. Crea una lámina nueva o devuelve esos GML primero.» |
| `anio_anterior_pendiente` | 409 | «{lámina} tiene una aprobación de {anio} sin cerrar y la proyección de {anio} sigue en trabajo: escríbela o cierra esa proyección antes de cambiar la composición.» |
| `genero_sin_mesa` · `genero_inactivo` | 409 | «{género} no tiene mesa de láminas.» · «{género} está inactivo en el árbol.» |
| `referencia_requerida` | 409 | «Esta lámina se importó sin pesos por GML: elige una proyección de referencia para repartir.» |
| `eqmix_grupo_inactivo` (aviso) | — | «El mix por grupo citaba grupos que ya no existen; se quitaron. Revisa el mix por grupo antes de aprobar.» |

#### 4. Pantallas (E3)

| Rol | Composición · lámina nueva · dividir · grupos de GMLE |
|---|---|
| admin | Todo, incluido reactivar una lámina retirada. |
| planner | Composición, lámina nueva y grupos de GMLE (ficha §4.9). **Dividir no** (pregunta 1): no tiene deshacer y desactiva la origen, como retirar. Ve «Dividir» deshabilitado con «Solo un admin puede dividir láminas». |
| comprador | Nada: la página lo redirige y la API responde `403`. |

Todo queda deshabilitado, con el texto de `anio_solo_lectura`, cuando la mesa mirada es de solo lectura. Excepción: composición y grupos, que no son por año, se pueden editar desde la mesa del año en curso.

**4.1 Cabecera de la lámina.** Un menú «Lámina» con «Editar composición», «Dividir» (solo con 2 GML o más) y «Grupos de GMLE». Los GML muestran el `Badge` «mal clasificado → *destino*» y, en una lámina dividida, «viene de *origen*», que enlaza a sus versiones. Con estado `desactualizada`, un `Alert` ámbar: «La composición cambió el *fecha* (después de la aprobación del *fecha*): vuelve a aprobar antes de escribir». Junto a él va el botón «Volver a aprobar», que es el flujo normal de aprobar.

**4.2 Editar composición** (`composicion.tsx`, `Modal`; también desde una fila de la pestaña Láminas).
- Tabla de GML: GML · Mundo · Venta {Y−1} · Venta {Y} al corte · Rol (Propio / Mal clasificado; si es mal clasificado, un selector de destino con los propios) · «Quitar». Un GML tachado si está inactivo en el árbol.
- «Agregar GML»: un buscador sobre `candidatos` (mismo género, sin lámina activa, los de más venta primero). Uno de otro mundo en una lámina que no es «Otras» solo se ofrece «como mal clasificado». Uno de una lámina retirada se rotula «estaba en *lámina retirada*».
- Nota fija: «Las compras se reclasifican en Compras; el maestro se corrige en Árbol de producto».
- Resumen antes de guardar: «+n · −m · k cambios de rol». Si hay aprobaciones vigentes: «La aprobación de {Y} quedará desactualizada: tendrás que volver a aprobarla antes de escribirla». Si una es de un año de solo lectura y esa proyección sigue en trabajo, el botón queda deshabilitado con el texto de `anio_anterior_pendiente` (pregunta 2); si la proyección de ese año ya no está en trabajo: «La aprobación de {Y−1} quedará desactualizada (ese año ya no se escribe)». Botón «Guardar composición».
- Los errores se muestran en la fila del GML. Un `409 composicion_cambio` muestra el `Alert` de recarga.

**4.3 Lámina nueva** (pestaña Láminas, botón «Nueva lámina», y la acción «Crear lámina» en una fila de «GML con venta sin lámina»): campos título, id sugerido (slug del título, editable, con la validación del slug), «Otras líneas menores» (casilla) y los GML, con el mismo buscador y la misma regla de mundo. Sin decisiones: nace «Pendiente».

**4.4 Dividir** (E3b, `dividir-modal.tsx`, dos pasos; solo admin).
1. **Reparto.** Cantidad de láminas nuevas (de 2 a 8). Por cada una: título (sugerido «*título* · *mundo*»), id sugerido y editable, y «Otras» (solo si la origen es «Otras», como mucho una). Tabla GML × «Va a» con un selector por GML. El mal clasificado sigue a su destino (selector deshabilitado, con la nota). Muestra el mundo de cada GML y avisa en la fila si una nueva mezcla mundos. «Proyección de referencia»: la de la barra, o «Sin proyección: repartir con la foto» (deshabilitada, con el texto de `referencia_requerida`, si la aprobación no tiene `pesos_gml`).
2. **Vista previa** (`simular`). Una tarjeta por nueva: GML, mundo, versiones que nacen («aprobada», «aprobada con cambios», «con ajustes» o «pendiente»), cierre {Y}, {Y+1} tiendas y {apertura}, y grupos de GMLE que lleva («por definir» marcados). Tabla por tienda con las nuevas lado a lado. Una nota: «Las nuevas quedan con cifra manual (la parte de *origen*, fuente original *fuente*) y citan la corrida *k'*». **Cuadre**: origen frente a Σ nuevas por año y aperturas, en verde. **Bloques**: por cada bloque, lo aprobado, la vía («cuadra con lo escrito en *proyección*» o «repartido con la foto») y lo de cada nueva. Avisos. Casilla «Revisé la vista previa» y botón «Dividir».
3. Después se abre la primera nueva. La origen sale de la lista (inactiva) y sigue en «Versiones» desde «viene de».

**4.5 Grupos de GMLE.**
- **Editor** (`grupos-gmle.tsx`, `Modal`; «Definir grupos» en una lámina sin grupos, «Editar grupos» si tiene). A la izquierda, los grupos (nombre, descripción, casilla «Resto», orden, «Quitar grupo»). A la derecha, las equivalencias de los GML de la lámina agrupadas por GML: código · nombre · venta de los tres años · selector «Grupo» (vacío = resto, o «sin grupo» si no hay resto). Búsqueda y contador «*n* sin grupo». Con «sin grupo» > 0 y sin resto, aviso: «Su venta no entrará en el mix por grupo: agrega un grupo «Resto»». Botón «Guardar grupos».
- **Tabla de la lámina** (sección 7 de §4.4, `tabla-gmle.tsx`): Grupo · {Y−2} · % · {Y−1} · % · {Y} ene–*k'* · % · pp · **Mix {Y+1} %** (editable, con la misma regla y el mismo estilo que las agrupaciones) · {Y+1} u. Fila «Sin grupo» de solo lectura si corresponde, fila Total con la suma del mix (en rojo si no es 100, todos están definidos y alguna base es mayor que 0) y botón «Volver al mix {Y}». Con algún grupo por definir: venta «—» y el texto «Define las equivalencias de *n* grupos para ver la venta y la base del mix». **Con aprobación vigente:** el mix y las u de la foto, con la columna gris «Mix base hoy», como las agrupaciones (I8). Si `version_grupos` subió después de aprobar, un `Alert` gris con `grupos_cambiaron_tras_aprobar` («Los grupos cambiaron después de aprobar; el mix aprobado se refiere a los grupos de entonces»).

#### 5. Reglas de negocio (E3)

**5.1 Composición**
1. Un GML en a lo sumo una lámina activa (índice de la `0044`). Un vínculo activo en una lámina **retirada** no cuenta como ocupado: agregar ese GML a otra lámina lo mueve.
2. El género del GML es el de la lámina (en Infantil, el subgénero). En una lámina que no es «Otras», un GML que **entra como propio** (agregado o cambiado a propio) es del mundo de la lámina. Para otro mundo están el rol mal clasificado, «Otras» u otra lámina. Las filas que ya estaban no se revalidan: una importada con dos mundos se edita sin tener que resolverla entera.
3. Mal clasificado: el destino es un propio activo de la misma lámina, distinto de él (sin cadenas). No se quita un destino en uso. Desde E2, la escritura pone `Y+1 = 0` al mal clasificado y `Y = vendido`, y su peso va al destino.
4. **Pliegue en la pantalla:** la venta por agrupación de un mal clasificado se suma a la de su destino antes de `mixPorGml`, y `mix_por_gml` no lleva entrada para él (`plegarMalClasificados`). En la foto, `pesos_gml` sigue calculado por GML y E2 lo pliega al escribir (§5.7 paso 2).
5. Cada cambio sube `version_composicion` y pone `composicion_at` (`clock_timestamp()` después de los candados `mesa_decision` de la lámina, §2). Una aprobación que se armó con una composición anterior no entra: `registrar` compara `version_composicion_vista` y responde `composicion_cambio`. **`desactualizada`** = aprobación vigente con `gml_ids` distinto de la composición activa **o** con `created_at < composicion_at` (`estadoLamina` y `estadoDesdeResumen` reciben `{ gmlIds, composicionAt }`). Una `desactualizada` se ve y se ajusta, y se reaprueba con el flujo normal. **E2 no la escribe** (§7).
6. Unos `ajustes` guardados con otra composición se conservan (son cifras absolutas por tienda), con el aviso `composicion_cambio`.
7. Quitar un GML desactiva sus vínculos de grupo en esta lámina, en la misma transacción, y sube `version_grupos`.
8. **GML que se mueve** desde una lámina retirada: su vínculo allí y los vínculos de grupo de sus equivalencias en láminas inactivas se desactivan en la misma transacción. `guardar_grupos_gmle` libera además los vínculos huérfanos de otra lámina (inactiva, o cuya equivalencia ya no es de ninguno de sus GML activos). Nunca queda una equivalencia bloqueada por una lámina que no se puede abrir.
9. **Año anterior:** no se cambia la composición (ni se divide) de una lámina con una aprobación vigente de un año anterior mientras la proyección de ese año siga `en_trabajo` (`anio_anterior_pendiente`, pregunta 2). Así esa aprobación nunca queda desactualizada sin poder reaprobarse ni escribirse.
10. **Reactivar** solo por `reactivar_lamina_mesa`: no se reactiva una dividida ni una que perdió GML por un movimiento.

**5.2 Dividir** (`dividir.ts`, puro, y `dividir_lamina_mesa`)
1. Solo un admin (pregunta 1). Se puede dividir una origen activa con 2 GML o más, del año de `k'`, sin aprobación vigente desactualizada y sin año anterior pendiente (§5.1.9). Cada GML va en exactamente una nueva, con su rol. El mal clasificado va con su destino. Cada nueva que no es «Otras» tiene un solo mundo. Los ids son nuevos y no se reutilizan. El género, `luis_grupo` y `orden` se copian de la origen. Luis queda «grupo de varias» y no es elegible, por la decisión 193; por eso las nuevas nacen con fuente `manual` (punto 5).
2. **Totales por bloque de la aprobación vigente `A`**: `destinoPorBloque(foto, A, bloques)` de E2 (`escritura.ts`), que se reutiliza y no se reimplementa.
3. **Vía por bloque** `b`:
   - **vigente**: hay proyección de referencia **y** Σ vigente de los GML de la origen en `b` = total de `b`, exacto. Entonces `nueva_b = Σ vigente de sus GML en b`.
   - **foto**: en cualquier otro caso. `nueva_b = repartirEntero(total_b, { N: Σ_{g∈N} foto.pesos_gml[b][g] })`, con mayor resto y empate por id de la nueva. Si los pesos dan todos 0, por lo vigente de cada nueva en `b`; si también es 0, en partes iguales con aviso. Si `foto.pesos_gml` es nulo (una importada sin proyección en trabajo al importar) y no hay proyección de referencia → `409 referencia_requerida`: no se reparte todo «a partes iguales».
   - Se lista con `division_por_foto` cuando el bloque tenía vigente pero no coincidía (la lámina tenía deriva).
4. **Vector por tienda de cada nueva** (va en `tiendas` de su versión **y** en `foto.vector`): `vector_{N,t} = repartirEntero(nueva_b, participación_{N,t} sobre t ∈ b)`, con mayor resto y orden por código de tienda.
   - Participación: `final_t(A) × Σ_{g∈N} Claudio_{g,t} ÷ Claudio_{origen,t}` con la corrida de la foto si es `motor`. Si `Claudio_{origen,t} = 0`, el respaldo de `pesosGml`.
   - Con la corrida `prototipo` (no hay Claudio por GML): por Vector2 por GML y tienda de la referencia; si no hay, `final_t × pesos_b(N) ÷ Σ pesos_b`.
   - En una apertura, `vector = nueva_b`.
   - Así Σ del vector de cada bloque = `nueva_b`, el escalado de E2 es la identidad y E2 escribe exactamente `nueva_b` por bloque.
5. **Versiones que nacen** (año `anio`, autor = quien divide, `origen = 'division'`; nota «División de «*título*» (*id*, v*n*, aprobada por *nombre* el *fecha*) · *nota original*», hasta 1 000 caracteres):
   - **Corrida citada (E3-8):** la de la versión que se reparte si es `motor` y está activa; si no, la vigente de Claudio; sin ninguna → `409 sin_corrida`. Solo se exige si nace alguna versión (origen `pendiente` no la necesita).
   - Origen `aprobada` → v1 `aprobacion`: `d_cierre = { fuente: 'manual', valor: Σ bloques Y }`, `d_siguiente = { fuente: 'manual', tiendas: base Y+1, aperturas: Σ bloques de apertura, valor }` (E3-9), `tiendas` = el vector completo, `mix` = las fijadas de A, `eqmix` según el punto 7 y `fecha_origen` = la de A (su `fecha_origen` o su `created_at`). Foto: `vector`; `pesos_gml` (vía vigente: lo vigente por GML; vía foto: los de A restringidos a sus GML); `pesos_origen = 'division'`; `mix_origen` y `mix_normalizado` de A; `eqmix_efectivo` remapeado; `version_grupos` de la nueva; `fuentes_vistas`, `k_prima` y `huella_corrida` de A; `division = { de, version, via, corrida_origen, fuentes_origen }`.
   - **Mix de la nueva (B2)**, para que E2 reparta como se aprobó cada GML ([D6], `mixPorGml` en `servicio.ts:1280-1291`):
     - A **sin** `mix_por_gml` (tenía fijadas): `mix_efectivo` = el de A y `mix_por_gml` nulo.
     - A **con** `mix_por_gml` y la nueva con **un solo** GML propio `g`: `mix_efectivo = A.mix_por_gml[g]` (ya plegado con sus mal clasificados) y `mix_por_gml` nulo.
     - A **con** `mix_por_gml` y la nueva con **varios** propios: `mix_por_gml` = el de A restringido a sus GML, y `mix_efectivo` = el promedio de esos mix ponderado por el total `Y+1` de cada GML en la nueva (lo vigente en la vía «vigente», `pesos_gml` en la vía «foto»), redondeado a 0,1 y cerrado a 100 por mayor resto.
   - Origen `aprobada_con_cambios` → además, v2 `ajustes`: la **última versión** de A (sea `ajustes` o `retiro`, que copia las tiendas) se reparte tienda a tienda como en la viñeta `con_ajustes` de abajo.
   - Origen `con_ajustes` → v1 `ajustes`: cada tienda **ajustada** en la origen se reparte por la participación del punto 4 (con la corrida de esa versión si es motor; si no, la vigente; si no hay, Vector2; si no, partes iguales). Las tiendas no ajustadas quedan sin ajuste. Mix fijado copiado. Corrida citada según la primera viñeta.
   - Origen `pendiente` → sin versiones.
   - Solo se reparten las versiones del año `anio`. Una aprobación vigente de otro año con su proyección en trabajo bloquea (`anio_anterior_pendiente`); si esa proyección ya no está en trabajo, la aprobación queda en la origen inactiva como historia.
6. **Cuadre exacto:** Σ de las nuevas de `d_cierre.valor`, `d_siguiente.tiendas` y `d_siguiente.aperturas` = los de `A`, por año, por bloque y por apertura. Lo comprueban el TS y la función (`cuadre_invalido`).
7. **Grupos de GMLE al dividir:**
   - Un grupo con equivalencias va a cada nueva que tenga alguna de ellas, solo con las suyas.
   - Un grupo por definir va a todas las nuevas, con el aviso `grupos_por_definir_copiados`.
   - El resto va a las nuevas que reciben algún otro grupo.
   - **El eqmix solo se copia** para los grupos que caen enteros en una sola nueva. Los demás quedan sin fijar (`eqmix_no_se_copia`).
8. Todo o nada: si falla algo, la origen sigue activa y nada cambia. **Sin deshacer** (§8).
9. **Huella de simulación:** sha-256 del JSON canónico de lo simulado (nuevas, vectores, versiones, `version_vista`, `version_composicion` y `calculado_at` de la referencia). Al confirmar, el servidor vuelve a simular. Si la huella difiere → `409 simulacion_distinta`.
10. Reimportar el prototipo después de dividir no toca nada. La origen existe (inactiva), así que se cuenta como «existente», y sus decisiones se omiten con `lamina_inactiva` (la `0044` ya lo hace).

**5.3 Grupos de GMLE** (`grupos.ts`, puro)
1. Una equivalencia en un solo grupo activo (índice de la `0044`), que es de un GML activo de la lámina. Como mucho un resto, y sin equivalencias: el resto es implícito. Nombres únicos sin distinguir mayúsculas. Un grupo que no es resto y no tiene equivalencias está **por definir** (permitido, para ir definiendo de a poco).
2. **Venta por grupo** = Σ de `mesa_venta_equivalencias` de sus equivalencias en las cubetas `[Y−2 completo, Y−1 completo, Y ene–k']`, las mismas columnas que las agrupaciones. Resto = las equivalencias de los GML de la lámina que no están en ningún grupo. Sin resto, esas equivalencias forman la fila «Sin grupo»: se ven, pero no entran en la base (aviso `equivalencias_sin_grupo`).
3. **Calculable** solo si **ningún grupo está por definir**: si no, la venta de los definidos se mezclaría con la del resto. Si no es calculable, la venta es `null` en todos, no hay base y el eqmix efectivo = las fijadas (como en E1a).
4. **Mix por grupo** = la regla de §5.5 (`mixBase` y `mixEfectivo`) sobre la venta por grupo: base de `Y` al corte, luego `Y−1` y luego `Y−2`; las fijadas quedan y las libres escalan; las libres de base 0 quedan en 0. {Y+1} u = `unidadesPorMix(total vigente, eqmix efectivo)`.
5. **Aprobar:** si es calculable, el eqmix efectivo debe sumar 100 ± 0,05 (`400 eqmix_invalido`) y `foto.eqmix_efectivo` guarda **el efectivo completo**. Si no es calculable, no se valida y la foto guarda las fijadas, como en E1a. Guardar ajustes con un eqmix que no suma 100 se permite, con aviso. Si todas las bases son 0 y no hay fijadas, no se valida (un mix que solo sirve para comprar no bloquea aprobar una lámina sin venta en sus equivalencias).
6. El eqmix **no se escribe en la proyección**. Cambiar los grupos no deja la aprobación desactualizada, pero `foto.version_grupos` permite avisar `grupos_cambiaron_tras_aprobar`. Un eqmix guardado que cita grupos inactivos se conserva en la versión (es historia). **El detalle filtra `decision.eqmix` a los grupos activos y `decidir()` descarta las claves de grupos inactivos de la lámina con el aviso `eqmix_grupo_inactivo`**, así que quitar un grupo nunca deja la lámina sin poder guardarse ni aprobarse (B1).

**5.4 Invariantes (cada una con su prueba vitest; las de la base, también en `scripts/humo-0047.sql`)**
- **R40 · División exacta.** Σ de las nuevas = la origen en `d_cierre.valor`, `d_siguiente.tiendas` y `d_siguiente.aperturas`, y en cada bloque. En cada nueva, Σ del vector por bloque = su total de bloque. Caso G y G2.
- **R41 · Cuadre por GML con lo escrito.** Si la vía es «vigente», `nueva_b` = Σ vigente de sus GML. Con `planLamina` de E2, la simulación de cada nueva da **0 filas distintas, por GML y por agrupación** (sale «adoptable»), también cuando A se aprobó con `mix_por_gml` (B2).
- **R42 · Cobertura y atomicidad.** Cada GML de la origen queda en exactamente una nueva, con su rol. La origen queda inactiva con sus versiones intactas (el trigger de inmutabilidad no se dispara). Ningún GML ni ninguna equivalencia queda en dos láminas o grupos activos. Un error a mitad de camino (por ejemplo `titulo_en_uso` en la última nueva) deja todo como estaba (humo).
- **R43 · Composición.** Cada cambio sube `version_composicion` y pone `composicion_at`. Una aprobación anterior queda `desactualizada` en la lista y en el detalle, también por un cambio de rol solo. Al reaprobar, vuelve a `aprobada`. `gml_en_otra_lamina`, `genero_distinto`, `mundo_distinto`, `destino_invalido`, `destino_en_uso` y `anio_anterior_pendiente` no escriben nada. Marcar un mal clasificado en una importada con dos mundos da 200. Agregar el GML de una lámina retirada lo mueve y libera sus vínculos de grupo; después, un `PUT grupos-gmle` con esas equivalencias en otra lámina da 200. Reactivar una lámina que perdió un GML por un movimiento → `gml_movidos`.
- **R44 · Mal clasificado.** `mix_por_gml` no tiene entrada para el mal clasificado y la venta de su destino incluye la suya (caso G3). Con E2: recibe 0 en `Y+1` y su `vendido` en `Y`.
- **R45 · Grupos.** Σ de la venta de los grupos + el resto + «sin grupo» = Σ de la venta de las equivalencias de la lámina, en cada año. Con un grupo por definir, la venta es `null` y no hay validación. El eqmix sigue la regla de R16. Aprobar con todos definidos y un eqmix que no suma 100 → `400 eqmix_invalido`. Intercambiar el nombre de dos grupos en un solo `PUT` funciona (nombre provisional). **Identidad:** Σ de la venta de grupos + resto + «sin grupo» = la venta por agrupación de la lámina que da `venta_seguimiento` (misma identidad de equivalencia en las dos funciones). Con todas las bases en 0 y sin fijadas, aprobar no valida. **Quitar un grupo con eqmix fijado y después aprobar da 201** con `eqmix_grupo_inactivo` (B1).
- **R46 · Concurrencia.** Dos `PATCH` de composición con la misma versión: uno da `200` y el otro `409 composicion_cambio`. Lo mismo con los grupos (`grupos_cambiaron`). Dividir con una `version_vista` vieja → `409 lamina_cambio`, sin escribir nada. Dividir y aprobar a la vez la origen se serializan por el candado de aviso. **Composición frente a aprobación (I2):** si la composición cambia entre que `decidir()` lee la lámina y llama a `registrar`, la respuesta es `409 composicion_cambio` y no se escribe nada; una edición que esperó el candado deja `composicion_at` posterior a toda aprobación ya confirmada (humo con dos sesiones).
- **R47 · Huella.** Confirmar una división con la huella de una simulación anterior a un cambio (otra versión, un recálculo de la referencia) → `409 simulacion_distinta` y nada cambia.
- **R48 · Estáticas.** Guard primero en las 5 rutas nuevas. `consultas.ts` es el único archivo que nombra las funciones de la `0047` y las columnas nuevas. `decisiones_lamina` solo la escriben las tres funciones (dos hasta E3b). La reactivación solo pasa por `reactivar_lamina_mesa`. `mesa_venta_equivalencias` no lee soles, costo ni stock.

**5.5 Casos borde**

| Caso | Comportamiento |
|---|---|
| Dividir una lámina con dos mundos sin resolver | Es el caso principal. Las nuevas salen de un solo mundo y dejan de dar `lamina_por_resolver` en E2. |
| Dividir una importada aprobada (corrida `prototipo`) | Las nuevas citan la corrida vigente de Claudio (E3-8) y su tabla por tienda muestra la historia y el propuesto de esa corrida; la cifra es la de la foto. La participación por tienda sale de Vector2 por GML (punto 5.2.4). Sin corrida vigente → `409 sin_corrida`. |
| Dividir una lámina escrita y después cambiada en Por línea (deriva) | Ese bloque va por la vía «foto» con el aviso `division_por_foto`. E2 tratará las nuevas como «nuevas» y escribirá lo repartido. |
| Dividir sin proyección en trabajo | Todo por la vía «foto». Las aperturas salen de la foto. |
| Origen con aprobación vigente desactualizada | `409 aprobacion_desactualizada`: hay que reaprobarla antes. |
| Origen «aprobada con cambios» | Nacen v1 `aprobacion` y v2 `ajustes`. Las nuevas quedan «aprobadas con cambios». |
| Dividir «Otras» para sacar un GML grande | Una nueva de un solo mundo y otra «Otras» (`es_otras`, mundo nulo). Como la origen se desactiva antes de insertar, no choca el único de «Otras». |
| Una nueva queda con el título de la origen | Se permite (la origen se desactiva antes). |
| Deshacer en E2 un lote de la origen después de dividir | Funciona igual (va por registros). Las nuevas pueden pasar a «deriva» o dejar de ser adoptables; la simulación de E2 lo dice. |
| Reactivar la origen dividida | `409 lamina_dividida`. |
| Reactivar una lámina que perdió GML por un movimiento | `409 gml_movidos`. |
| Aprobación de {Y−1} de una lámina cuya composición cambia | Con la proyección de {Y−1} en trabajo: `409 anio_anterior_pendiente`. Sin ella: se permite y queda desactualizada como historia (pregunta 2). |
| Lámina importada con dos mundos: marcar un mal clasificado | 200: `mundo_distinto` solo mira lo que entra como propio. |
| El árbol reclasifica una equivalencia a un GML de otra lámina | El vínculo viejo queda huérfano; el `PUT grupos-gmle` de la otra lámina lo libera. |
| Retirar una lámina con grupos y mover su GML a otra | Sus vínculos de grupo se liberan al mover; la otra lámina puede definir grupos con esas equivalencias. |
| GML inactivo en el árbol dentro de una lámina que se divide | Va a una nueva como cualquier otro. E2 redistribuye su peso al escribir (§5.4.5). |
| Equivalencia nueva en el árbol después de definir los grupos | Cae en el resto o, si no hay resto, en «Sin grupo» con aviso. |
| Agregar un GML a una lámina hasta pasar de 200 | `409 demasiados_gml`. |
| Lámina con grupos de un GML que se quita | Los vínculos de sus equivalencias se desactivan. Un grupo que se queda sin equivalencias pasa a «por definir». |
| Quitar el último GML | `409 lamina_vacia`. Retirar la lámina es del admin (PATCH `activo`). |

#### 6. Criterios de aceptación (casos sintéticos en `tests/mesa.fixture.ts`; todas las cifras son inventadas)

**G · Dividir por la foto** (E3b; se mantiene el caso G de §6.1, **sin proyección de referencia**). L3 = Ga + Gb + Gc, aprobada con T1 {Y+1} ajustada a 600 (Claudio 400 / 90 / 10) y Benavides 120 (`d512` 80 / 15 / 5). Las tres nuevas quedan aprobadas con T1 = **480 / 108 / 12** y Benavides **96 / 18 / 6**. Las sumas por año, bloque y apertura son las de L3 exactamente (R40). L3 queda inactiva con sus versiones y «Versiones» de L3 sigue respondiendo. El autor de las nuevas es quien divide y su `fecha_origen` es la de la aprobación de L3. Las nuevas tienen fuente `manual` y citan la corrida motor de A (o la vigente); «Guardar y volver a aprobar» en una nueva da 201.

**G2 · Dividir con lo escrito** (E3b). L7 = Ga + Gb aprobada con {Y+1} tiendas 1 000 y `foto.pesos_gml` base 650 / 350, escrita en la proyección P. Vigente de la base de {Y+1}: Ga 700 y Gb 300 (Σ 1 000). Dividir con referencia P da las nuevas **700 / 300** por la vía «vigente», y la simulación de E2 las da **adoptables, 0 filas distintas por GML y por agrupación** (R41). L7 sin fijadas, aprobada con `mix_por_gml` Ga = Premium 60 · Valor 40 y Gb = Premium 20 · Valor 80: la nueva Ga nace con `mix_efectivo` 60 / 40 y `mix_por_gml` nulo (B2). Sin referencia da **650 / 350** por la vía «foto». Si se sube en Por línea una fila de Ga a 710 (Σ 1 010) y se divide con P, ese bloque va por la foto (650 / 350) con `division_por_foto`.

**G3 · Composición y mal clasificado** (E3a).
- En L1 (aprobada) se agrega G7, del mismo género y mundo: `version_composicion` 2 y L1 «desactualizada»; E2 la rechaza con `lamina_desactualizada`; al reaprobarla queda «aprobada».
- Se marca G7 como mal clasificado → G1: L1 vuelve a quedar desactualizada, y en la lámina la venta de G1 incluye la de G7 (venta de G1 Valor 100; G7 Premium 100 ⇒ `mix_por_gml` solo de G1, con Premium 50 · Valor 50).
- Agregar un GML de otro género → `genero_distinto`. Agregar uno de otro mundo como propio → `mundo_distinto`. Agregar uno de L2 → `gml_en_otra_lamina`. Quitar G1 mientras G7 lo tiene de destino → `destino_en_uso`. Agregar el GML de una lámina retirada lo mueve y libera sus vínculos de grupo.
- En una importada con propios de dos mundos, marcar uno como mal clasificado da 200. L1 con una aprobación de {Y−1} y la proyección de {Y−1} en trabajo: cualquier cambio → `anio_anterior_pendiente`.
- Cambiar la composición entre la lectura y el `registrar` de una aprobación → `409 composicion_cambio` (I2).

**G4 · Grupos de GMLE** (E3a).
- L1 con las equivalencias de G1, ventas [{Y−2}, {Y−1}, {Y} al corte]: E1 100 / 120 / 150 · E2 50 / 60 / 30 · E3 0 / 20 / 20 · E4 (genérica) 10 / 0 / 0.
- Grupos «Skinny» = {E1}, «Recto» = {E2, E3} y Resto ⇒ ventas Skinny 100 / 120 / 150, Recto 50 / 80 / 50 y Resto 10 / 0 / 0. Mix base **75 / 25 / 0 %**.
- Fijar Recto en 30 ⇒ Skinny 70 y Resto 0 (base 0). Con el total vigente 2 797 ⇒ **Skinny 1 958 · Recto 839**.
- Fijar Skinny 60 y Recto 35 deja el Resto libre con base 0 ⇒ suma 95 ⇒ aprobar da `400 eqmix_invalido`.
- Un grupo «Bootcut» por definir ⇒ venta `null` en todos, sin validación y con el aviso `grupo_gmle_por_definir`.
- E3 en dos grupos → `equivalencia_repetida`. Una equivalencia de G5 → `equivalencia_ajena`. Dos restos → `dos_restos`. Intercambiar en un `PUT` los nombres «Skinny» y «Recto» conserva los ids y el eqmix.
- Con Recto fijado en 30, quitar «Recto» y aprobar da 201 con `eqmix_grupo_inactivo`, y el detalle ya no trae Recto en `decision.eqmix` (B1).
- Una lámina cuyos grupos tienen todos venta 0 y sin fijadas se aprueba sin `eqmix_invalido`.

**H2 · Lámina nueva y reactivar** (E3a). Un GML de un mundo sin lámina en su género y sin «Otras» se crea como lámina «Pendiente». Repetir el id → `id_en_uso`. Un GML de `OTROS` → `genero_sin_mesa`. Retirar L5 (con grupos), mover su GML a L8, definir grupos en L8 con esas equivalencias → 200; reactivar L5 → `gml_movidos`.

**Hito (Javier y Cowork; sección W del checklist, punto 13 desglosado)**
- **13a** (E3b, como admin). Separar con «Dividir» las dos láminas de Hombre con dos mundos. Revisar la vista previa (cuadre en verde y vía por bloque). Después, la simulación de E2 ya no da `lamina_por_resolver`.
- **13b** (E3b, como admin). Dividir una aprobada ya escrita con la proyección en trabajo como referencia. Ver «cuadra con lo escrito» y, en E2, las nuevas «adoptables» con 0 filas. Adoptarlas.
- **13c** (E3a). Marcar a mano otro GML mal clasificado. Ver la lámina «desactualizada», reaprobarla, escribirla y comprobar en Proyección su {Y+1} en 0.
- **13d** (E3a). Agregar un GML con venta sin lámina (o crear su lámina) y ver que sale del aviso de la barra.
- **13e** (E3a). Definir las equivalencias de los grupos de GMLE importados, ver la venta por grupo y su %, fijar un mix, aprobar y ver «Mix base hoy» en la aprobada.
- **13f.** Como planner, repetir 13c y 13e y ver «Dividir» deshabilitado (`403` en la ruta). Como comprador, `403` en las rutas nuevas.

Siempre: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build` y `npm run humos`, y la `APP_VERSION` de la entrega.

#### 7. Contratos con E1b y E2 (construidos en paralelo)

- **E2 (`escritura.ts` y la `0046`)**, lo que E3 necesita. **Pedirlo ya**, porque E3a solo depende del punto 2 y del 5. Si E2 cierra sin esto, lo añade E3a (puntos 2, 3 y 5) o E3b (punto 1) sobre los mismos archivos:
  1. Exportar `destinoPorBloque` y `planLamina`, puros, para la división y para R41.
  2. En la simulación, una lámina `desactualizada` sale con `clase: 'rechazada'` y `rechazo: 'lamina_desactualizada'` («{lámina} cambió de composición después de aprobarse: vuelve a aprobarla antes de escribirla»). En la validación «no cambió nada» (§5.8) se lista aparte como «desactualizada», sin calcular su plan (no es «deriva»).
  3. Los roles (mal clasificado y destino) se leen de `lamina_gml` al escribir. Como una lámina desactualizada no se escribe, coinciden con los de la aprobación.
  4. `pesos_origen = 'division'` se trata igual que `claudio`.
  5. **En la base (MD008):** además de lo que ya rechaza (una decisión no vigente o de una lámina inactiva, así que una origen dividida nunca se escribe: `0046:555-566`), rechazar una aprobación **desactualizada**: `gml_ids` distinto de la composición activa o `created_at < laminas.composicion_at`. Así la garantía no depende solo de TypeScript. Si la `0046` ya está aplicada sin esto, la `0047` hace `create or replace` de esa función con el cuerpo vigente más esta condición (lo prepara `datos` y lo revisa `seguridad`).
  6. En la validación «no cambió nada» (§5.8) y en «todas las pendientes», las láminas inactivas se excluyen (una origen dividida no es pendiente).
- **E1b (Excel):** la hoja `gmle` gana la venta de los tres años y el % por grupo cuando los grupos son calculables. `GET /api/mesa/exportar` llama a `mesa_venta_equivalencias` con los GML de las láminas que tienen grupos, **en tandas de 400 GML** (hay 590 GML: el tope se puede pasar). La forma de cada fila de la hoja sigue `GrupoGmleLaminaApi` de E3, que reemplaza la de E1a: acordarla con quien construye E1b ahora. Si E1b cierra antes, E3a lo añade en `excel.ts` y `exportar`.
- **Estado y lista (E1a):** `estadoLamina` y `estadoDesdeResumen` pasan a recibir `{ gmlIds, composicionAt }`, y `COLUMNAS_LAMINA` gana `composicion_at` y `version_grupos`. El listado sigue sin leer `foto`.

#### 8. Fuera de alcance de E3

Deshacer una división. Unir láminas. Cambiar el id o el género de una lámina. Repartir al dividir las decisiones de años anteriores. Crear filas de proyección. Reclasificar compras o corregir el maestro (Compras y Árbol). Editar el título de una lámina existente (`PATCH` sigue con nota, orden y activo). Escribir el eqmix en la proyección.

#### 9. Decisión 195 (texto técnico para `docs/DECISIONES.md` al cerrar E3a; las respuestas de Javier ya están registradas en la 195)

- **195 · Composición, división y grupos de GMLE (E3, `0047_mesa_composicion.sql`).**
  - Las operaciones son funciones de una transacción con los candados `mesa_decision` de la lámina y después su `for update`, porque cambian varias tablas con únicos parciales: `editar_composicion_lamina`, `crear_lamina_mesa`, `guardar_grupos_gmle`, `reactivar_lamina_mesa` y (E3b) `dividir_lamina_mesa`. `registrar_decision_lamina` gana `version_composicion_vista` opcional para no aprobar sobre una composición vieja. La venta por equivalencia es una función de lectura propia (`mesa_venta_equivalencias`), porque `venta_seguimiento` solo da la equivalencia si la proyección tiene filas GMLE.
  - **Composición:** un cambio, también de rol, sube `version_composicion`, pone `composicion_at` y deja `desactualizada` toda aprobación anterior. E2 no escribe una lámina desactualizada (TypeScript y MD008). `mundo_distinto` solo mira lo que entra como propio. No se cambia la composición con una aprobación de un año anterior cuya proyección sigue en trabajo. Mover un GML desde una lámina retirada libera sus vínculos de grupo.
  - **Dividir:** crea ids nuevos y desactiva la origen. El cuadre se elige por bloque: lo vigente por GML si coincide con lo aprobado (las nuevas cuadran por GML con lo escrito y salen adoptables); si no, lo aprobado repartido con los pesos de la foto. Las sumas son exactas, sin `cuadre_imposible`. Las versiones que nacen son de quien divide, con la fecha de la aprobación original, con fuente `manual` y citan una corrida `motor` (la de la versión que reparten o la vigente; la 199 queda intacta). El mix de cada nueva reproduce el mix por GML aprobado. El eqmix solo se copia en los grupos que caen enteros en una nueva. Solo divide un admin.
  - **Mal clasificado:** aporta su venta e historia a su destino y se escribe en 0 en `Y+1`.
  - **Grupos de GMLE:** venta por equivalencia y mix con la regla de la 187, calculable solo sin grupos por definir. Al aprobar exige 100 % si es calculable y alguna base es mayor que 0. Quitar un grupo nunca bloquea aprobar (sus claves se descartan con aviso). No se escribe en la proyección.
  - *Descartado:* E3 sin migración (escrituras no atómicas desde `supabase-js`); `cuadre_imposible` y «ajustar la tienda más grande» (no deterministas); atribuir la división al aprobador original (contradice la I-3 de la auditoría de la `0044`); citar la corrida `prototipo` en las nuevas (tabla por tienda vacía y contra la 199); copiar la fuente de A (Luis no elegible al reaprobar); `composicion_at = now()` (no ordena frente a una aprobación concurrente).

#### 10. Plan de pruebas y reparto (E3)

| Archivo | Qué cubre | Dueño |
|---|---|---|
| **E3a:** `supabase/migrations/0047_mesa_composicion.sql`, `scripts/humo-0047.sql`, `src/lib/supabase/database.types.ts`, `docs/PLAN.md` (registro) | §2 sin `dividir`. Humo: las 5 funciones nuevas con sus errores; `registrar` con y sin `version_composicion_vista`; orden de candados (composición y aprobación en dos sesiones); intercambio de nombres de grupos; un GML que se mueve desde una lámina retirada y libera sus grupos; vínculo huérfano liberado; `reactivar` con `gml_movidos`; `anio_anterior_pendiente`; MD008 si toca (§7.5); idempotencia (dos aplicaciones); tiempos de `mesa_venta_equivalencias` al pie | `datos` |
| **E3b:** migración de `dividir_lamina_mesa` (la siguiente libre), su humo | Atomicidad (un fallo en la última nueva deja todo igual); `corrida_invalida` con una `prototipo`; fuentes `manual`; `cuadre_invalido`; idempotencia | `datos` |
| E3a: `src/lib/mesa/{composicion,grupos}.ts` (puros), `servicio-laminas.ts`, cambios en `consultas.ts`, `decisiones.ts` (estado con `composicionAt`), `servicio.ts` (detalle: grupos, pliegue, **filtro de `decision.eqmix` en `detalleDe`**; `decidir`: **descarte de claves inactivas**, `version_composicion_vista`, `eqmix_invalido` con base 0; `editarLamina` reactivar por la función), `esquemas.ts`, `tipos-api.ts`, `avisos.ts`; rutas `src/app/api/mesa/laminas/route.ts` (POST) y `laminas/[id]/{composicion,grupos-gmle}/route.ts`. E3b: `dividir.ts` (puro), `laminas/[id]/dividir/route.ts`, `versiones` con `dividida_*` | §3 y §5 | `backend` |
| E3a: `tests/mesa.composicion.test.ts` · `tests/mesa.grupos.test.ts` (R43–R46, R48; G3, G4, H2). E3b: `tests/mesa.dividir.test.ts` (R40–R42, R47; G, G2) | | `backend` |
| `tests/mesa.estatico.test.ts` (ampliado) · `tests/api.guards.roles.test.ts` · `tests/mesa.rutas.test.ts` | R48 y guards de las rutas nuevas (comprador `403`) | `backend` |
| E3a: `src/app/(app)/planificacion/mesa/{composicion,grupos-gmle,tabla-gmle,nueva-lamina}.tsx`, cambios en `lamina.tsx` (menú y avisos), `pestana-laminas.tsx` y `vista.ts` (se retira `ENTREGA_POSTERIOR` de lo que entra en E3a; `eqmixGuardado` pasa a mandar el eqmix editado). E3b: `dividir-modal.tsx` | §4 | `frontend` |
| `tests/mesa.vista.test.ts` · `tests/mesa.render.test.ts` (ampliados) | Reparto GML × nueva, mal clasificado bloqueado, vista previa, editor de grupos, tabla de GMLE en vivo y de la foto, 390 px | `frontend` |
| `tests/mesa.qa.test.ts` | Casos borde de §5.5 que falten | `qa` |
| Auditoría de la `0047` y de las rutas | `docs/seguridad/` | `seguridad` (sonnet) |
| `docs/DECISIONES.md` (195), `docs/PLAN.md`, `docs/CHANGELOG.md`, esta ficha («Construido E3»), `src/lib/version.ts` (la versión que toque al cerrar, decisión 196) | | `documentador` |

**Orden** (en cada parte): `datos` (la migración aplicada en `vector-two`) → `backend` + `frontend` → `qa` → `seguridad` → `pruebas` → `documentador`, todos con `opus` salvo `seguridad` (`sonnet`) y `pruebas` (`haiku`). **E3a empieza cuando E2 tenga el rechazo `lamina_desactualizada`** (§7.2 y §7.5), sin esperar a que E2 cierre del todo; la `0047` se puede preparar y probar en local antes. **E3b empieza cuando E2 esté construida**: la división y R41 usan `destinoPorBloque` y `planLamina`.

#### 11. Preguntas para Javier (cada una con su defecto tomado; ninguna bloquea)

1. **¿Quién puede dividir?** **Defecto: solo el admin** (no tiene deshacer y desactiva la origen, como retirar). Composición, lámina nueva y grupos de GMLE: admin y planner (§4.9). Alternativa: también el planner (cambia un guard).
2. **Si una lámina tiene una aprobación de {Y−1} y la proyección de {Y−1} sigue en trabajo, ¿se puede cambiar su composición o dividirla?** **Defecto: no** (`anio_anterior_pendiente`): primero se escribe esa aprobación o se cierra esa proyección; si no, quedaría desactualizada sin poder reaprobarse ni escribirse. Alternativa: avisar y permitir, sabiendo que esa aprobación de {Y−1} ya no se podrá escribir.
3. **¿A nombre de quién quedan las aprobaciones que nacen de dividir?** **Defecto: de quien divide**, con el aprobador original y su fecha en la nota y en `fecha_origen`. Alternativa: a nombre del aprobador original (lo que decía la ficha), relajando solo para las divisiones la regla de autoría de la base.
4. **¿El mix por grupo de GMLE debe sumar 100 % para aprobar?** **Defecto: sí, cuando todos los grupos están definidos y alguno tiene venta**; con grupos «por definir» o sin venta en ninguno, no se exige. Alternativa: no exigirlo nunca (solo sirve para comprar).
5. **Al dividir, los grupos de GMLE «por definir» (sin equivalencias) no se pueden asignar a ninguna lámina nueva.** **Defecto: se copian a todas las nuevas**, con aviso, y sobran donde no correspondan. Alternativa: descartarlos.
6. **¿Partimos E3 en dos entregas?** **Defecto: sí**: E3a (composición, lámina nueva, grupos de GMLE) en cuanto E2 rechace las láminas desactualizadas, y E3b (dividir) cuando E2 esté construida. Alternativa: una sola entrega después de E2, más tarde. El hito 13 se recorre en dos tandas (13c–13f con E3a; 13a–13b con E3b).
7. **Para el hito 13a hace falta el prototipo importado en `vector-two`**: hoy la mesa está vacía (0 láminas, 0 decisiones, 0 corridas), así que ninguna cifra real de esta ficha se pudo contrastar. ¿Lo importas (o autorizas importarlo) antes de construir E3b? Sin eso, E3b solo se prueba con los casos sintéticos.

#### Cambios tras la revisión (2026-12-02)

**Aceptado**
- **B1 · eqmix con grupos retirados.** Verificado: `detalleDe` devuelve `decision.eqmix` entero (`servicio.ts:1080`), la pantalla lo reenvía (`vista.ts:726`) y `decidir` responde 400 (`servicio.ts:1187-1189`). Ahora el detalle filtra a los grupos activos y `decidir` descarta las claves de grupos inactivos de la misma lámina con `eqmix_grupo_inactivo`; una clave ajena sigue en 400. Prueba en R45 y G4. (§3 fila ajustes/aprobar, §5.3.6, §10.)
- **B2 · mix de las nuevas.** Con `mix_por_gml` en A, la nueva de un solo GML hereda `A.mix_por_gml[g]` y la de varios, el promedio ponderado por `Y+1`; con fijadas, se copia el de A. R41 y G2 exigen 0 filas también por agrupación. (§5.2.5, §5.4, §6.)
- **I1 · corrida citada.** Se quita la excepción a la 199 (E3-8 reescrita): la corrida de la versión si es motor y está activa; si no, la vigente; si no, `409 sin_corrida`. Matiz respecto del revisor: no siempre la vigente, sino el mismo conjunto que `corridasPermitidas` (`servicio.ts:881`), para que una nueva de una A motor muestre la misma historia que la foto. Sale la pregunta 6 anterior.
- **I2 · carrera composición/aprobación.** (a) Candados `mesa_decision` antes del `for update` y `composicion_at = clock_timestamp()`, con un orden de candados común (§2). (b) `registrar_decision_lamina` gana `version_composicion_vista` opcional (aditivo, compatible con lo desplegado). Corregido «no cambia ninguna función existente». En `editar_composicion_lamina` se toma también el candado de `anio_actual`, aunque no tenga decisiones, para cubrir la primera aprobación del año.
- **I3 · vínculos huérfanos.** Mover un GML desde una lámina retirada libera sus vínculos de grupo en láminas inactivas, y `guardar_grupos_gmle` libera los huérfanos de otra lámina; el 409 nombra la lámina.
- **I4 · fuente de las nuevas.** `manual` con la parte de cada nueva; la original va en `foto.division.fuentes_origen` (E3-9).
- **I5 · alcance de `mundo_distinto`.** Solo lo que entra como propio; prueba con una importada de dos mundos.
- **I6 · partir E3.** E3a y E3b, con versiones y reparto propios (E3-10, §10, pregunta 6).
- **I7 · contrato con E2.** MD008 rechaza también la aprobación desactualizada (y, si la `0046` ya está aplicada, la `0047` la reemplaza con esa condición); inactivas fuera de «no cambió nada» y de «todas las pendientes»; anotado que MD008 ya cubre las inactivas (§7.5 y §7.6).
- **Pregunta 2 del revisor:** el defecto pasa a **bloquear** (`anio_anterior_pendiente`) mientras la proyección de {Y−1} siga en trabajo.
- **Pregunta 1 del revisor:** el defecto pasa a **solo admin para dividir**.
- **Menores 1–12**, todos: `versiones` solo gana `dividida_*`; el reparto de `aprobada_con_cambios` remite a la viñeta `con_ajustes` y usa la última versión, incluido un `retiro`; `genero_sin_mesa` y `genero_inactivo` en lámina nueva; `version_grupos` sube al desactivar vínculos, va en la foto y avisa `grupos_cambiaron_tras_aprobar`; `eqmix_invalido` no valida con base 0 y sin fijadas; reactivar por una función nueva `reactivar_lamina_mesa` (con `for update`, `gml_movidos` y `23505` traducido); el editor lee las equivalencias con `leerTodo` por tandas; `candidatos.venta` sale de la corrida de referencia; el Excel llama por tandas de 400 GML; invariante de identidad de venta en R45; coordinación de `GrupoGmleLaminaApi` con E1b; `referencia_requerida` cuando la foto no tiene `pesos_gml`.

**Descartado**
- **I2 (c), roles en la foto (`foto.mal_clasificados`).** No hace falta: con (a), (b) y MD008, una lámina cuyos roles cambiaron después de aprobar no se escribe, así que los roles de `lamina_gml` coinciden con los de la aprobación. Con el bloqueo de la pregunta 2 tampoco hace falta para {Y−1}. Añadirlo cambiaría el contrato de E2, que está en construcción. Se reconsidera si Javier elige «avisar y permitir» en la pregunta 2.
- **«La misma `0047` si aún no se aplicó» para dividir (I6).** La `0047` se aplica antes del código de E3a, así que E3b lleva siempre su propia migración; así no se reabre una migración aplicada.

#### Respuestas de Javier (2026-12-02; decisión 195)

Javier tomó como decididos los siete defectos de las preguntas:
1. Dividir: solo el admin (composición, lámina nueva y grupos: admin y planner).
2. Con una aprobación de {Y−1} sin escribir y su proyección en trabajo, no se cambia la composición ni se divide (`anio_anterior_pendiente`): primero se escribe o se cierra.
3. Las aprobaciones que nacen de dividir quedan a nombre de quien divide, con el aprobador original y su fecha en la nota y en `fecha_origen`.
4. El mix por grupo de GMLE suma 100 % para aprobar cuando todos los grupos están definidos y alguno tiene venta; con grupos por definir, se guarda con aviso.
5. Al dividir, los grupos «por definir» se copian a todas las nuevas, con aviso.
6. E3 se parte en E3a (migración propia, la siguiente libre, hoy `0047`: composición, mal clasificados a mano y grupos de GMLE) y E3b (dividir, migración propia). Las versiones, las que toquen al cerrar (decisión 196).
7. El prototipo se importa en producción ya, en dos pasadas: primero solo `datos.json` (láminas, Luis, corrida prototipo y GML sueltos a «Otras»), revisión de la vista previa, y después las decisiones. *Reemplazada el mismo día por el camino B (decisión 205): las láminas se crean desde Vector2 y del prototipo solo se importan las decisiones.*

Regla nueva previa (misma fecha): todo GML activo con venta en Y−1 o Y, o con filas en la proyección en trabajo, pertenece a una lámina; si no está en ninguna, va a «Otras líneas menores» de su género y mundo (se crea si falta), al importar y al recalcular Claudio (construido en E1b, decisión 203, con una «Otras» por género y no por género y mundo: la `0044` solo admite una activa por género; también se aplica al leer las opciones de la mesa).

#### Decisión de Javier (2026-12-02): sin archivos desde 2028 (decisión 204)

La importación del prototipo es una migración de una sola vez para el objetivo 2027. Desde la planificación de 2028 nada se importa: las láminas siguen en la base de un año al otro (se editan con E3a/E3b), Claudio se recalcula con la venta publicada en M5, Vector2 se lee de la proyección y las decisiones se toman en la mesa. Falta dentro de Vector2 una forma de cargar el plan de Luis (hoy solo llega en el datos.json): Luis (planner) lo escribe por lámina en la mesa; se diseña con E3a. El importador queda rotulado como «migración del prototipo (una vez)» y se retira después del hito de 2027.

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
6. **Ventana flotante de «por llegar»** (spec §5.7): al pasar el mouse, tocar o enfocar con teclado una cifra de llegadas > 0 se abre un panel con las líneas de compra: Llega (mes; los pasados marcados «por ingresar») · Compra / OC · Embarque · Marca (la de la compra, no su unidad de marca; construido en E1b) (y GML si la lámina tiene varios) · Estado (`almacen_sin_ingresar` «En almacén, sin ingresar», `aduana`, `transito` «En tránsito», `por_embarcar`, `estimado` «Estimado (borrador)») · Unidades; fila Total. En la fila Total de la tabla, las líneas de todas las agrupaciones con su agrupación. Clic fija el panel; Esc o clic fuera lo cierra; `role="dialog"` con foco atrapado cuando está fijo. **El total del panel es la cifra de la celda** (salen de la misma lista, R18). *Construido (E1b):* la vista previa (mouse o foco) muestra las primeras seis líneas, «y *k* líneas más · clic para ver todas» y el Total de todas las líneas; el diálogo fijo muestra todo.
7. **Por grupo de GMLE** (spec §5.6), solo en láminas con grupos: en E1, tabla de lectura con **grupo, descripción, mix guardado y 2027 u** (sin venta por grupo: los grupos importados están «por definir», I2) y el texto «Los grupos se definen y se editan en 0.22.2»; en E3, venta por equivalencia, mix editable con la misma regla y «Volver al mix 2026».
8. **«Cómo proyecta Claudio»** (desplegable): §5.1 en palabras con las fechas de la corrida («ritmo de julio a noviembre de 2026 frente a julio a noviembre de 2025…»), los parámetros usados y, si la corrida no es la del último mes, «esta lámina se aprobó con la corrida de *mes*».

Salir con ajustes sin guardar pide confirmar.

### 4.5 Refresco y concurrencia

Sin tiempo real (decisión 163 de 07h, que pasa a esta ficha): al volver a la pestaña, `GET /api/mesa/estado`; si cambió la versión de una lámina, se recarga la lista y, si es la abierta y no hay cambios sin guardar, también la lámina; si los hay, `Alert` con el texto de `lamina_cambio`. Guardar o aprobar con una versión vieja → `409 lamina_cambio`.

### 4.6 Importador del prototipo (admin, `/administracion/mesa-importar`)

> **Reemplazado en E1c (`0.22.3 · M7 n`):** el importador ya no lee el `datos.json`; solo importa decisiones. Ver el bloque «Construido E1c» y la decisión 218. Lo que sigue describe E1a.

1. **Archivos:** `datos.json` del prototipo y los documentos de decisiones con un selector de **varios `.json`** (sin `.zip`: el repo no tiene lector de zip y no se añade una dependencia para unas decenas de archivos, I1), leídos en el navegador; se muestran nombre, tamaño y huella. El id de cada decisión es el **nombre del archivo** sin «.json» (los documentos no traen id); un nombre que no es un slug válido se lista y se omite. Nada se sube crudo: el navegador normaliza con `normalizarPrototipo` y `normalizarDecision` y manda solo lo tipado (`importarSchema`).
2. **Usuarios del prototipo:** una fila por identificador distinto de **`por` o `ajustado_por`** (hay documentos que solo traen `ajustado_por`) con cuántas decisiones lleva y un selector de perfil (admin o planner activos). Sin asignar no se puede importar (`usuarios_sin_perfil`).
3. **Mundo vacío** (B3): si algún GML del prototipo viene sin mundo («SUBGÉNERO ·  · LINEA»), un selector «El mundo vacío del prototipo es…» con los mundos activos (defecto: ninguno; el coordinador lo elige con la consulta QA). Sin elegir, esos GML quedan no resueltos.
4. **Mal clasificados** (B5): una tabla con los GML de cada lámina cuyo mundo no es el de la lámina, con la casilla «mal clasificado» y el GML destino (un GML de la misma lámina y otro mundo). La vista previa **propone** marcar el GML cuyo mundo no coincide con el del título en una lámina de un solo mundo por título (la de pijamas RI de Mujer, [D9]); el admin confirma o desmarca. Un marcado deja de contar como «varios mundos».
5. **Vista previa** (`/previsualizar`): tarjetas con láminas nuevas / iguales / cambiadas (qué cambió) / no resueltas (con los GML que no se encontraron en el árbol y el motivo), **«Otras» que se crean con parte de sus GML** (con la lista de los no resueltos, que si tienen venta caerán en «sin lámina»), GML con mundo vacío, láminas con varios mundos (se importan con aviso `mundos_mezclados`, a dividir en E3; no se podrán escribir hasta resolverlas), mal clasificados marcados, grupos de GMLE (nombre y descripción; quedan «por definir»), plan de Luis, decisiones a importar / ya importadas / huérfanas (lámina inexistente en el archivo, p. ej. de antes de una división) / con versiones posteriores hechas en Vector2 (no se tocan) / **con mix normalizado** [D5], descuadres entre lo aprobado y la foto, y la corrida `prototipo` (corte, filas, ya existe o no).
6. **«Importar»** (con la casilla «Revisé la vista previa»): `201` con los conteos; repetir con los mismos archivos responde «No había nada nuevo que importar».

*Construido en E1b:* el paso 1 acepta también la forma real del prototipo: `lam` en lugar de `laminas` y un único archivo de decisiones `{ id_de_lamina: documento }` (cada clave se valida como slug; la huella la calcula el servidor sobre el documento canónico, así que reimportar sigue siendo idempotente). La vista previa gana la tarjeta **«GML sin lámina que van a Otras»** con su venta (decisión 203, §5.4.3). **Este importador es una migración de una sola vez** (decisión 204): se rotulará «migración del prototipo (una vez)» y se retira tras el hito de 2027; con el camino B (decisión 205) las láminas se crean desde Vector2 y del prototipo solo se importan las decisiones, así que estos pasos cambiarán con su ficha.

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

*Reemplazado por el bloque «Especificación de E3 afinada (2026-12-02)», al principio de la ficha (su §4). Lo de abajo queda como registro del diseño original.*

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
   *Cambiado en E1b (decisión 203):* «sin lámina» ya no es un estado normal sino un error. Todo GML activo de un género de la mesa con venta de tiendas distinta de 0 en `Y−1` o `Y`, o con filas en una proyección en trabajo del año, se agrega solo a la «Otras líneas menores» de su género (una por género, id `{genero}-otras`, creada sin decisiones si falta), al importar, al recalcular Claudio y al leer las opciones, con el aviso de la barra «*n* GML nuevos agregados a Otras líneas menores». Solo quedan sin lámina los GML cuya «Otras» tiene una aprobación vigente (agregarlos la dejaría desactualizada), y se muestran como error.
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

*Construido en E1b (decisión 188).* Como dice este apartado, con cuatro precisiones. (1) **Meses puente del año siguiente** (enero con `k'` = diciembre): `mesa_vector2` solo trae `Y`, así que su venta se descuenta con las filas de `Y+1` de la misma proyección, leídas en TypeScript (`leerMesesDeAnio`), sin migración; la nota distingue «sin proyección» de «mes que la proyección no trae». (2) **Infantil sin subgénero**: Q4 no se corrió; se tomó como supuesto que es una línea pendiente cuyo GML no es de un subgénero de la mesa y cuyo género empieza por «INFANT» o «KIDS» (**por confirmar**; cambiarlo es cambiar una función de `stock.ts`); el aviso sale en la lámina y en los avisos de la barra. (3) Las notas «sin reparto» y «sin agrupación resoluble» informan solo la parte no repartida. (4) El contexto (stock y compras) es común a todas las láminas y se guarda 60 s por carga de `k'` y día; si falla, la lámina sale sin stock y con su nota.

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

*Reemplazado por el bloque «Especificación de E3 afinada (2026-12-02)», al principio de la ficha (su §5). Lo de abajo queda como registro del diseño original.*

- **Dividir** (`dividirLamina`): se crean láminas nuevas con ids nuevos (`origen = 'division'`, `dividida_de`, nota «viene de *lámina*») y la original se desactiva (sus versiones quedan). Ajustes por tienda: cada tienda se reparte según el peso de cada GML nuevo en Claudio de esa tienda; Benavides según `d512` por GML; mayor resto. **Si estaba aprobada:** las nuevas nacen con una versión `aprobacion` (`origen = 'division'`, mismo autor y fecha de origen) que **conserva la suma exacta** de 2026 y 2027 y **cuadra por GML con lo ya escrito** en la proyección mirada (si hay diferencia de redondeo, se ajusta la tienda más grande; si no puede cuadrar, `409 cuadre_imposible`). Mix y eqmix se copian.
- **Mal clasificados**: `lamina_gml.rol = 'mal_clasificado'` con `destino_gml_id`; la lámina suma su venta e historia en la del destino, y la escritura le pone `Y+1 = 0` y `Y = vendido` (paso 2). El importador ya puede marcarlos (E1, B5) y la escritura los respeta desde E2; E3 añade la pantalla para marcarlos o desmarcarlos a mano. Reclasificar las compras y corregir el maestro siguen siendo de Compras y de Árbol (spec §1: el maestro manda); la mesa solo lo muestra y escribe bien mientras tanto.
- **Grupos de GMLE**: editor de `lamina_grupos_gmle` y de sus vínculos `lamina_grupo_equivalencias` (define los grupos «por definir» del importador); mix por grupo con la misma regla de §5.5 sobre la venta por equivalencia, cuya lectura (venta por equivalencia de tiendas) se diseña con E3: `venta_seguimiento` solo da el nivel de equivalencia cuando la proyección tiene filas GMLE de ese GML (`0043`, I2), así que si hace falta una función nueva, E3 toma la siguiente migración libre; se guarda en `eqmix`; no se escribe a la proyección.

### 5.11 Importador del prototipo (`importar.ts` + `importar_mesa_prototipo`)

> **Reemplazado en E1c (`0.22.3 · M7 n`):** `importar.ts` e `importar_mesa_prototipo` ya no se usan; el importador es `importar-decisiones.ts` + `servicio-importar.ts` (bloque «Construido E1c», decisiones 218 y 219). Lo que sigue describe E1a.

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
- **R10 · Cobertura.** Un GML en a lo sumo una lámina activa (el índice lo rechaza también con `service_role`); los GML con venta sin lámina se listan y no suman. *Desde E1b (decisión 203):* se agregan solos a la «Otras» de su género; un GML sin lámina es un error y solo ocurre si esa «Otras» está aprobada (`tests/mesa.otras.test.ts`).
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

**E2 (`0.22.2 · M7 m`; sección X del checklist; ninguna escritura real sin la autorización de Javier)**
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
| E1 (E1a y E1b construidas) | **`0.22.0 · M7 k`** (E1a) y **`0.22.1 · M7 l`** (E1b, sin migración) | **`0044_mesa_decision.sql`** (siguiente libre tras la `0043` de 07i, ya aplicada) | §2.1 y las funciones E1 de §2.3 (**sin** `aplicar_decision_mesa`, sin `tablero_proyeccion` y sin tocar `proyeccion_lote_filas`); §3.1; §4.1 a §4.6; §5.1 a §5.6, §5.11 y §5.12; Excel; los dos parámetros `estados` (`leerRegistrosCompras` e `ingresosPorFila`). Requiere la `0043` aplicada (`venta_seguimiento`; hecho según el coordinador), no el código de la `0.21.0`, y octubre y noviembre publicados. |
| Camino B | la siguiente al cerrar (decisión 196) | la que diga su ficha | «Crear láminas desde Vector2» e importar solo las decisiones del prototipo (decisión 205). Ficha aparte. |
| E2 (**construida**, bloque «Construido E2») | **`0.22.2 · M7 m`** (decisión 214; la ficha reservaba `0.22.1`) | **`0046_mesa_escritura.sql`** (la `0045` la tomó el plan de `mesa_venta_motor`, decisión 202) | §2.2 y `aplicar_decision_mesa`; §3.2 (escritura, adoptar, deshacer, historial), §4.7, §4.8, §5.7 a §5.9 (con el mal clasificado del paso 2 y `lamina_por_resolver`); exclusión de lotes `mesa` en «Reaprobar» de 07g; clase `mesa` en M14 (SQL y TypeScript, I16); `Badge` en Por línea; aviso al cerrar o archivar. Precedente de versión de parche con migración: `0.16.1 · M7 d` con la `0033`. |
| E3 (E3a y E3b) | la que toque a cada parte al cerrar (la ficha reservaba `0.22.2`) | una propia en cada parte, la siguiente libre (E3a, hoy `0047`) | Bloque «Especificación de E3 afinada (2026-12-02)», que reemplaza lo que esta tabla decía de E3 (decisión 195). |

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
> **Registradas al cerrar E2 (2026-12-02):** 189, 190, 191, 194 y 198, más las nuevas 206 a 214 (totales de tienda ajenos, deshacer por tandas no atómico, deshacer de cualquier planner, `revertir_mesa` acotado, deshacer por escritura entera, topes de tanda y `escrita_parcial`, `mesa_copiada` con `copiada_de_id`, aviso al cerrar y archivar, y la `0046` con la `0.22.2 · M7 m`). El texto de abajo es el propuesto; manda el de `docs/DECISIONES.md`.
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
