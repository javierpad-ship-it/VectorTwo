# 07k · Una sola proyección viva (proyección continua)

> **Estado de E2 (2026-12-09): hecha.** **E2b construida, `0.32.0 · M7 s`:** Deshacer y Rehacer de las decisiones de fila, de total de tienda y de IA de la viva, desde el Historial y desde el detalle de fila, con vista previa (qué vuelve a qué y qué no se puede restaurar, con su motivo), nota opcional, todo o nada e idempotente por autor y huella; los lotes siguen en su módulo. Ruta nueva `POST /api/proyeccion/eventos/[eventoId]/deshacer`. Migración `0057_deshacer_evento.sql` (marcador `07K2`), solo la función `deshacer_evento_proyeccion` (md5 `f2f4d2c365c9ec7383dc24b286f44d29`), que se aplica en Vector2 antes del código. Seguridad apta con tres menores (H1 y H3 corregidos; H2, el límite de frecuencia de la simulación, pendiente). QA no apta en la primera revisión, corregida en `23b8438` y `da124e9`; la segunda revisión está en curso. Decisiones 425 a 431 y 437 registradas en `docs/DECISIONES.md`. Hito: sección **AM** de `docs/pruebas/cowork-checklist.md`. Los desvíos están en «Cambios respecto a la especificación (E2b)», más abajo.
>
> **E2a construida, `0.31.0 · M7 r`.** La E2a, sin migración, suma el Historial de solo lectura de la viva y de las fotos (con filtro por grupo y paginado), el historial de una fila en su detalle, el chip «Cambió desde …» en Por línea, los enlaces al lote concreto (`?lote=` en la pestaña Aprobación, `?escritura=` en la Mesa), la página Comparar (`/planificacion/proyeccion/fotos/comparar`, con Excel) y la columna «Plan vivo» en Seguimiento, con tres rutas de lectura. QA apta con arreglos (H1 a H6, cerrados en `651a856`) y seguridad apta. Decisiones 432 a 436, 438 y 439 registradas en `docs/DECISIONES.md`. Hito: sección **AK** de `docs/pruebas/cowork-checklist.md`. Los desvíos están en «Cambios respecto a la especificación (E2a)», más abajo.
>
> **Plan de E2 (2026-12-09):** listo y ajustado con la segunda opinión del `arquitecto-revisor`. Revisado contra el código de `main` `4d6d7f2` (`0.30.0 · UX 3`), con E1 y E3 publicadas: ver **§12 «Plan de construcción de E2»**, que manda sobre §3 a §5 donde no coincidan. **Se parte en dos entregas** (decisión 436): **E2a · `0.31.0 · M7 r`**, sin migración (Historial de solo lectura, Comparar, chip «Cambió desde…» y Plan vivo; hito **AK**), y **E2b · `0.32.0 · M7 s`**, con la migración `07K2`, la siguiente libre al cerrar (hoy la `0057`), solo con la función atómica `deshacer_evento_proyeccion` (Deshacer y Rehacer; hito **AM**, porque la AL es de UX 5). Decisiones provisionales 425 a 439; preguntas P7 a P13 (§11) con sus defaults. Hallazgo que cambia R17: una decisión de tienda pisa el `evento_id` de todas las filas de la tienda, así que deshacer decide por estado y no por `evento_id` (§12.1, decisión 425).
>
> **Estado de E3 (2026-12-08): construida, `0.29.0 · M7 q`**, antes de la fecha límite (publicarla antes de que se publique enero de 2027). Migración `0056` (marcador `07K3`, solo las funciones `registrar_herencia_anio` y `pasar_viva`) validada en local y enmendada en el lugar con el orden de candados de QA; **aplicada en Vector2 el 2026-12-09** (en dos partes, cada una una función; md5 de las dos funciones idéntico al de la base local, permisos solo para `service_role`, huella de las proyecciones sin cambios), antes de publicar el código. Ruta nueva `POST /api/proyeccion/cambio-de-anio` (vista previa y confirmación), `cambio_de_anio` en `GET /api/proyeccion`, barra «Año nuevo» en Proyección e Inicio y modal «Abrir *Y+1*–*Y+2*» en dos pasos. QA apta (un importante y cinco menores, corregidos en `7b2ea3b`) y seguridad apta (cuatro bajos: B2 corregido, B4 confirmado, B1 y B3 aceptados). Hoy (diciembre de 2026) no se ofrece nada: aparece cuando se publique enero de 2027. Decisiones 392 a 403 en `docs/DECISIONES.md`. Hito: sección **AI** de `docs/pruebas/cowork-checklist.md`. Los desvíos están en §2.11 y resumidos en «Cambios respecto a la especificación (E3)», más abajo. Queda E2.
>
> **Estado (2026-12-08): E1 construida, `0.27.0 · M7 p`.** Migración `0055` validada en local (humo-0055) y enmendada con las correcciones de QA y seguridad; **aplicada en Vector2 el 2026-12-08**. QA apta (el hallazgo importante de `calculo_incompleto` quedó corregido en `c3cfcbe`) y seguridad apta sin hallazgos críticos, altos ni medios. **El paso a la viva se hizo el 2026-12-08** con el «sí» de Javier (`pasar_a_proyeccion_viva`, referencia 2026-11-01): la viva es «Proyección 2026–2027» y la cerrada quedó como foto «Cerrada del 7-nov (hasta sep-26)»; los conteos de filas y registros no cambiaron. Se puede deshacer como dueño con `revertir_paso_a_viva`. Decisiones 334 a 348 (§10.1) y 373 a 379 (construcción) registradas en `docs/DECISIONES.md`. Hito: sección AH de `docs/pruebas/cowork-checklist.md`, en dos partes (antes y después del paso). Siguen E2 y E3. Los desvíos de la construcción están marcados en el texto («Construido») y resumidos en «Cambios respecto a la especificación (E1)», más abajo.
>
> **Estado de diseño:** especificada el 2026-12-07 y **ajustada el 2026-12-08 con la revisión del `arquitecto-revisor`**. Pedido de Javier del 2026-12-07: «el flujo es un trabajo que nunca se cierra… se va actualizando mes a mes… esto tenemos que mejorarlo como flujo y dinámica de trabajo. Solo hay un flujo en proceso constante.»
> - **Migración:** una sola, con marcador `07K1` (decisión 48), que toma **la siguiente libre al construir**: es la **`0055_proyeccion_viva.sql`** (escrita y validada en local el 2026-12-08; la `0054` es de 08h T1 y la T3 condicional de M16 pasa a la siguiente libre). Humo `scripts/humo-0055.sql` y reporte de solo lectura `scripts/t0-0055.sql`; desvíos de la construcción en §2.10. Es aditiva e inocua para el código vigente. **El paso de los datos no es una migración**: es la función `pasar_a_proyeccion_viva` que crea la `07K1` y se invoca después, con el código nuevo publicado y el «sí» de Javier (§2.9).
> - **Entregas:** E1 (la viva y todo lo que Compras necesita, con el historial capturando desde el primer día), E2 (pantallas de Historial, Deshacer, Comparar y «Plan vivo») y E3 (cambio de año, **publicado antes de que se publique enero de 2027**). Ver §9. Cada una toma la siguiente versión libre al cerrar, con la letra siguiente de M7 que esté libre en ese momento (la `· M7 o` la tiene reservada E3a de 07j; decisión 196).
> - **Decisiones 334 a 348** (§10), **registradas con su número al construir E1** (2026-12-08); las de la construcción son la 373 a la 379. **Esta ficha cambia decisiones registradas**: la lista, con su número y su porqué, está en §10.2 y en la entrada de `docs/DECISIONES.md` del 2026-12-07.
> - **Checklist:** una sección nueva por entrega en `docs/pruebas/cowork-checklist.md` (la siguiente libre al construir). E1 tomó la **AH** (AE es de 08h, AF está reservada para 08i y AG es de UX 1) y E3, la **AI**.

### Cambios respecto a la especificación (E1, 2026-12-08)

- **Cerrar y archivar** responden `410 retirada` solo si existe la viva; antes del paso funcionan como siempre (decisión 373; §3.2 y R7).
- **Crear sin viva** no marca `es_viva`: la viva solo nace del paso (decisión 374; §3.2).
- **`calculo_incompleto`** se enciende con un `update` condicional justo antes de la primera escritura del cálculo, no al empezar (decisión 375; §2.2 y R11).
- **Avanzar el corte** es todo o nada, sin `PATCH` previo: `hasta_periodo` va en el guardado final y el bloqueo optimista pasa al candado (decisión 376; §2.10 punto 11, §3.2, R11 y §5.3).
- **Sellos «Sin decidir» y salud barata** solo con la viva o su foto de referencia; antes del paso el Flujo se ve como siempre (decisión 377; §3.3).
- **`flujo_huella_base`** lleva el `updated_at` de la viva además de la revisión (decisión 378; §2.7).
- **Chips de salud** con un solo destino por chip, en `src/lib/proyeccion/salud-destino.ts` (decisión 379; §3.2).
- **Mesa con viva de otro año:** los códigos `409 sin_viva_del_anio` y `proyeccion_no_editable` de §3.4 no se construyeron; quedan para E3, que es cuando puede pasar.
- **Pendientes de E1 sin hacer:** ninguno grave. Los mensajes de la Mesa del punto anterior, y la medición de peso con datos reales (P3), que hace T0 antes del paso.

### Cambios respecto a la especificación (E3, 2026-12-08)

- **La herencia la hace el cálculo, no SQL:** la nueva se calcula con `previasDe = saliente` y `registrar_herencia_anio` solo verifica por clave, anota las revisiones y devuelve heredadas, no heredadas y bajo lo vendido. `crearEnPreparacion` es el único camino de año + 1; `crearProyeccion` conserva `copia_otro_anio` (decisión 392; §2.11.1, §5.6.3).
- **La revisión de la saliente se anota en un evento** `cambio_de_anio` (`accion = 'heredar'`) de la nueva, no en una columna; `pasar_viva` recibe su id y es idempotente (decisión 393; §2.11.2).
- **Códigos:** HA001 a HA003 en la herencia; PV001 a PV006 en el pase (PV006 `poscondicion` es nuevo). `payload_invalido` y `poscondicion` dan 500; el resto, 409 (decisión 394; §2.11.3).
- **Orden de candados fila → hijas** en el pase, con `for no key update`; el ciclo raro que queda responde `409 operacion_cruzada` (decisión 395; §2.11.4).
- **Referencia de la saliente** creada por el pase si falta, nombres «Cierre *Y*–*Y+1*» y «Proyección *Y+1*–*Y+2*», `PV003` si la nueva cambia entre herencia y pase, y `revertir_paso_a_viva` negado desde la primera herencia (decisiones 396 a 399; §2.11.5 a §2.11.8).
- **Un solo reintento por petición** (decisión 400), **reutilización de la vista previa** solo si la nueva sigue al día (decisión 401) y **la en preparación de solo lectura** en las 17 rutas de escritura (`409 en_preparacion`; decisión 402). §2.11.9.
- **Seguridad:** B1 (la vista previa escribe la en preparación) y B3 (sin límite de frecuencia) aceptados (decisión 403).
- **Mesa con viva de otro año:** los `409 proyeccion_no_editable` y `sin_viva_del_anio` de §3.4, que E1 dejó pendientes, se construyeron en E3 como dice la ficha.

### Cambios respecto a la especificación (E2a, 2026-12-09)

- **La cuenta de cambios del Historial lee en paralelo** (QA, H2). §12.3.2 decía «con `leerTodo`», que pide las páginas de 1 000 filas una tras otra. Se construyó con `leerTodoEnParalelo` (`src/lib/arbol/consultas.ts`): la cuenta y la primera página juntas y el resto en tandas de 6 páginas a la vez (`PAGINAS_SIMULTANEAS`), en orden por id. Con eso no hizo falta la función `stable` de agregado ni el índice de §12.2.3, que tampoco entran en la E2b salvo que una medición nueva los pida (decisiones 432 y 436).
- **Regla nueva `cambioLaRampa`** (`historial-reglas.ts`; QA, H3). `rampasDelResumen` deja `rampa_despues = null` cuando la rampa se reenvió igual, así que `rampa: true` solo dice que el cuerpo traía rampa, no que cambiara. Con `rampa_antes` en el resumen, la rampa cambió solo si `rampa_despues !== null`; en los eventos de E1, sin esas claves, `rampa: true` se toma como cambiada. El motivo `rampa` de §12.4.1 y la descripción («rampa sin cambio») usan esta regla. **Afecta a la E2b:** la función SQL `deshacer_evento_proyeccion` (§12.2.1 y §12.4) tiene que usar el mismo criterio, o una decisión que reenvió la misma rampa quedaría bloqueada por `rampa` en SQL y deshacible en la lista (decisión 438).
- **H6, limitación documentada.** Si la foto de referencia tenía la fila pero inactiva, o con el registro inactivo o sin cifra, el chip dice «Nueva desde …» en vez de algo como «Sin cifra en …». `foto_comparacion` es solo `{ id, nombre, periodo }` y `vigente_foto` es `number | null`, así que no distinguen un tercer estado. Haría falta un campo por registro en `AnioFilaApi` (por ejemplo `en_foto: "no_estaba" | "sin_cifra" | "con_cifra"`) que lea `chipCambioFila`. Se acepta y queda para más adelante; el detalle está en el comentario de `vigentesDeFoto` (`src/lib/proyeccion/comparar.ts`) (decisión 435).
- **El chip se abre con clic o toque**, no al pasar el cursor como decía §12.5.4: es la `Ayuda` del kit del contrato §8.1 de UX 5 (decisión 445). Por la misma razón el rótulo «Plan vivo» de Seguimiento es una `Ayuda` y es la única columna que no se ordena (decisión 434).
- **Comparar en frío y en caliente** (§12.2.3, riesgo 6). Estimado en producción con unas 9 000 filas por dos años: de 1 a 2,5 s la primera lectura de un par (en frío) y unos 17 ms las siguientes (en caliente). La caché vive en memoria de cada instancia del servidor: se pierde al reiniciar o al publicar, y cada instancia hace su primera lectura. Los selectores de A y B leen hasta 10 páginas de fotos (QA, H5) (decisión 433).
- **La lectura `cambiosDe` del historial de una fila sigue en `servicio-historial.ts`**, junto a la lista de eventos, en vez de pasar a `consultas.ts`. R20 (que el historial y Comparar no importen el motor de cálculo) se comprueba sobre ese archivo.
- **«Ver su lote» en el Historial de una foto** (QA, H4): en una foto no se deshace nada, así que el enlace al lote no dice «Ir a su deshacer» (decisión 439).
- **La Ayuda del kit parte el texto** aunque su celda lleve `nowrap` (QA, H1). Es un arreglo de `src/components/ui/ayuda.tsx` que vale para toda la app.
- **Arreglo fuera del alcance:** `aplicarDecision` con `crecimiento_pct: null` no quitaba el crecimiento propio de la fila (error de 2026-10-15). Ahora lo quita (`tests/proyeccion.crecimiento-null.test.ts`).

### Cambios respecto a la especificación (E2b, 2026-12-09)

Migración `0057_deshacer_evento.sql`; md5 de la función `deshacer_evento_proyeccion` en local: `f2f4d2c365c9ec7383dc24b286f44d29` (el que hay que comparar al aplicarla en Vector2).

**Al construir el plan y el servicio (B2).**
- **Trazas de IA:** `decision_ia_fila_id` se conserva si la decisión del registro no cambió; solo se pone en nulo cuando la restauración deja una decisión que no es manual. El rehacer repone la traza solo si la propuesta de IA todavía existe (decisión 429).
- **`decision_lote_id`** se restaura solo si el lote no se revirtió, como decía §12.4.4.
- **Sin firma nueva en derivadas sin cambio:** una fila escalada o derivada cuya decisión no cambia no reescribe `decidido_at` ni `decidido_por_*`. No se firma lo que nadie tocó.
- **Dos casos nuevos de «no restaurable» con motivo `regla`:** un cambio que tocó el total de la tienda en dos años, y un «mover» que dejaría las fijadas por encima del total del año. El motor de M7 los rechazaría y se corrigen a mano en Tiendas (decisión 427).
- **Orden de comprobaciones en el servidor:** 404 → `no_es_viva` → tipo y lote (`usar_deshacer_del_lote`) → ya deshecho o `repetida` → rampa → cálculo en curso → plan. Lo barato y lo que no depende del plan va primero; la rampa, con el criterio `cambioLaRampa` (decisión 438), también en la función (`ba99f6d`).
- **`armarPayload`** recibe el `evento_id` a deshacer y arma el payload exacto de la función.

**Al construir la función (B0).**
- **`finales` exactos:** tienen que ser justo el conjunto de `(tienda, año)` de las piezas de tienda del payload; si falta o sobra uno, `DE001` (P1 de la cabecera de la `0057`).
- **Bloqueo de la tienda entera:** la función bloquea todos los registros y el total de cada `(tienda, año)` de `finales`, también los que no vienen en el payload, para que la poscondición lea la tienda entera bajo candado (decisión 437).
- **P2 a P5, lo más estricto donde la ficha dejaba abierto:** `restaura` con `set` vacío es `DE001`; `resumen.unidades` es obligatorio (el rehacer usa la forma guardada); `bajo_vendido` vale también para un total de tienda; un tipo malo en `set` o `esperado` es `DE001` y no un error suelto de Postgres.
- **Poscondición** en un bloque `do $$` que solo lee y falla en voz alta: función con `security invoker` y `search_path` vacío, solo `service_role` la ejecuta, el único parcial de R18 sigue y los triggers de la `0055` están como estaban.

**Arreglos de QA y seguridad** (`23b8438` y `da124e9`).
- **QA, H1:** `meses_propuestos` y `curva_origen_propuesta` entran en la lista fija de §12.2.1 y quedan en nulo en todo registro cuyos meses reescribe el deshacer. Si no, «Aplicar curva» copiaría a `meses` un reparto pendiente calculado sobre la cifra de antes, que ya no suma lo decidido.
- **QA, H2:** los `finales` llevan la forma por año: solo el año movido lleva `mover`; el año siguiente de la misma tienda va `reescalar` (con total decidido) o `fila_tienda`. Cada final se comprueba solo.
- **QA, H8:** solo cuentan los cambios con `proyeccion_cambios.activo`, ni como cambio del evento ni como cambio posterior, con el mismo filtro en TypeScript (`cambiosActivos`) y en SQL.
- **QA, H4:** la huella de la vista previa se compara antes de decidir `nada_que_deshacer`; al confirmar, `nada_que_deshacer` también vuelve a simular solo.
- **Seguridad, H3, `demasiado_grande`:** el servidor no manda a la función más de 2 000 registros, 200 totales de tienda ni un resumen de más de 10 000 bytes; si el plan los pasa, la ruta responde `409 demasiado_grande` y la simulación trae el campo `demasiado_grande: true`, que deja el botón deshabilitado. La función tiene sus topes (2 000, 200 y 12 KB) como `DE001` con detalle `demasiado_grande`, que la ruta traduce al mismo 409.
- **Seguridad, H1:** `esEnlaceInterno`, común en `src/lib/seguridad/enlaces.ts`, para el enlace del error `usar_deshacer_del_lote` y los de lotes del Historial (y el tablero de Dirección).
- **QA, H3:** el `Modal` del kit acepta `focoAlCerrar`: en el Historial el foco vuelve a la entrada del evento, y en el detalle de fila, al encabezado de su Historial.
- **Recarga tras deshacer:** se releen el Historial y la viva, y la pestaña abierta se vuelve a montar con una `key` nueva. Se pierde lo que no está en la URL, por ejemplo la búsqueda de Por línea.

**Pendientes.**
- Límite de frecuencia de la simulación (seguridad, H2). Cada simulación lee el evento, sus cambios y las tiendas tocadas; solo la piden admin, planner y gerente de compras.
- Una prueba que compare la lista fija de columnas de TypeScript (`COLUMNAS_SET_REGISTRO` y `COLUMNAS_SET_TIENDA`) con la de la `0057`. Hoy se mantienen a mano en los dos lados.
- *Hechos en 0.32.1:* los dos de arriba (H2, con 30 solicitudes por minuto y perfil y `429 demasiadas_solicitudes`; y la prueba `tests/proyeccion.deshacer-columnas.test.ts`). Queda el del foco.
- Revisar el foco del modal con un lector de pantalla real.

### Cambios tras la revisión (2026-12-08)

- **Modelo de estados:** se adopta la alternativa del revisor. La viva es la proyección `en_trabajo` marcada con `es_viva` (fuera del cambio de año, la única en trabajo) y una foto es una `archivada` con `foto_motivo`. El `check` de estados no cambia. Desaparecen el `DROP` del `check` y casi toda la refactorización de las 164 comparaciones de estado en 55 archivos (§2.1).
- **M14:** la foto y la aprobación se hacen en una sola función SQL, sobre la viva (`estado_proyeccion = 'en_trabajo'`, que el `check` de la `0041` ya admite), con `foto_id` nuevo. No quedan fotos huérfanas (§2.7, §3.6).
- **Escaladas:** el recálculo reescribe `decidido` y `origen` de las filas de tienda `escalada` (`payloadAnioEscalada`, `src/lib/proyeccion/persistencia.ts:189`; la viva tiene 2 233). El historial las ignora y deshacer una decisión de tienda restaura solo el total y vuelve a escalar (§2.5, §5.5).
- **Triggers:** son por fila, sin tablas de transición. Postgres no admite tablas de transición en un trigger con más de un evento (lo confirma el texto del error en el binario de Postgres 16 local), y por fila no hacen falta. La revisión y la guardia corren **una vez por transacción y proyección**, con una bandera local. La revisión vive en una tabla aparte, así que no mueve `proyecciones.updated_at` y no rompe el `PATCH` condicional (`servicio.ts:645`) ni el orden de `proyeccionesDestino`. La bandera `tomando_foto` vuelve a `0` al terminar (§2.6).
- **Fotos:** se reutilizan si la huella no cambió, con la tabla `proyeccion_fotos_referencia` (año, mes) → foto. Octubre y noviembre se publicaron el mismo día. El peso por foto (≈ 8 a 10 MB, 4 524 filas y 6 130 registros por año) se mide en T0 (§2.3).
- **Cambio de año:** la referencia es por `(año, mes)`, y `pasar_viva` toma la de la nueva en la misma transacción; `PV005` si la saliente cambió entre la herencia y el pase (§5.6).
- **Paso de los datos:** datos corregidos (la en trabajo no tiene lotes ni escrituras de la mesa; los 7 lotes son de la cerrada; `copiada_de_id` nulo; sin aprobaciones ni revisiones ligadas); precondición = la huella y los totales que Javier vio en T0; función de vuelta probada; Δ de 2026 citado (§2.9).
- **Salud en el Flujo:** solo los códigos baratos; la completa, en Proyección, cacheada por revisión (§3.2, §5.4).
- **Deshacer:** `aplicar_curva` deja de ser deshacible; los registros inactivos o bajo lo vendido no se restauran; la condición `evento_id = X` va en el `WHERE` (§5.5). Evento nuevo `ia`.
- **Sin interruptor** «Compras lee la foto» (R15 retirada): `flujo_parametros` no cambia.
- **Menos carga visible:** cuatro etiquetas de foto y cinco chips de salud (§4.1, §4.2).
- **Numeración:** decisiones desde la 334; `VERSION_METODO_FLUJO` de 5 a 6 (choque anotado con 08h T1 a T3).

---

## 0. Punto de partida (verificado en el árbol el 2026-12-08, HEAD `656db78`, `0.26.1 · M8 h1`)

> Las cifras de producción se escriben como símbolos (C₂₆, C₂₇: cerrada; V₂₆, V₂₇: la que será viva; Δ: diferencia); los valores reales están en el T0 que se le muestra a Javier, no en el repo.

### 0.1 Qué hay hoy en producción (consultas de solo lectura del coordinador)

| Proyección | Estado | Datos hasta | Total 2026 | Total 2027 | Qué la lee |
|---|---|---|---|---|---|
| «Proyección 2026–2027» | `cerrada` el 7-nov | sep-26 | C₂₆ u | C₂₇ u | Flujo, Huecos, Compras, M12, M13, M15, M14 (por defecto) y 07i (referencia). Tiene los 7 lotes de la proyección |
| «Proyección 2026–2027 (seguimiento sep)» | `en_trabajo` | sep-26 | V₂₆ u (**+Δ₂₆ u**) | V₂₇ u (**+Δ₂₇ u, +Δ₂₇ %**) | la Mesa (destino), Proyección. Sin lotes, sin escrituras de la mesa, `copiada_de_id` nulo, sin aprobaciones ni revisiones ligadas. Javier sigue decidiendo filas |

Último mes publicado (`k'`): nov-26 (octubre y noviembre se publicaron el mismo día). Mesa: una corrida de Claudio y 0 láminas, `decisiones_lamina` = 0 (falta «Crear láminas desde Vector2»; es aparte). La base pesa hoy 358 MB.

### 0.2 Cómo funciona hoy (código)

- **Ciclo de vida** (`src/lib/proyeccion/servicio.ts`): `crearProyeccion` (con `copiar_de`, del mismo año, guarda `copiada_de_id`), `cerrarProyeccion` (las reglas de `motivoRechazoCerrar`; **archiva la cerrada anterior del año** sin transacción, con compensación), `archivarProyeccion`, `eliminarProyeccion` (solo en trabajo, sin decisiones ni aprobaciones), tope de proyecciones en trabajo por año.
- **Lo que lee Compras:** `buscarCerrada(anio)` → `leerCerradaDeAnio`. Lo usan `leerCerradaParaFlujo` (Flujo y Huecos), `leerProyeccionCerrada` (`GET /api/proyeccion/cerrada`, M12), `leerParticipacionesDeCerrada` (M13) y `precios-objetivo/consultas.ts` (M15). M14 y 07i usan la misma regla con `proyeccionQueUsaCompras`.
- **Lo que se edita:** todo el código decide por el estado. `en_trabajo` es editable y `cerrada`/`archivada`, de solo lectura. Lo hacen los guards de TypeScript (`motivoRechazoEdicion`, `motivoRechazoDecision`, los ternarios de `estadoDe`) y las tres funciones SQL de escritura, que rechazan `estado <> 'en_trabajo'`: `aplicar_lote_proyeccion` (LP001), `devolver_cola_larga` (DC001) y `aplicar_decision_mesa` (MD001, última versión en la `0053`). En total hay 164 comparaciones de estado en 55 archivos, entre ellos 06d (crecimientos), IA, consultas, mesa/escritura, seguimiento y curvas.
- **Caché del Flujo:** `flujo_huella_base()` (`0025`) trae `cerradas: { id, anio_en_curso, updated_at }`; `huellaCalculoFlujo` = sha(base + mes de Lima + `VERSION_METODO_FLUJO`, hoy **5**).
- **Mesa:** escribe en la en trabajo elegida (`proyeccionesDestino`: del año de `k'`, la de `updated_at` más reciente). Avisa en Cerrar y Archivar (decisión 213). Su texto final dice «el flujo cambia al cerrar».
- **07i:** compara contra la cerrada que usa Compras; «Ajustar» exige una en trabajo.
- **M14:** `aprobaciones_direccion.estado_proyeccion` tiene `check in ('en_trabajo','cerrada')` (`0041:61`) y la función inserta el estado leído.
- **Trazabilidad que existe:** cerradas y archivadas, lotes con `anterior` y deshacer, la firma del registro y las aprobaciones por huella. **No hay historial de las decisiones individuales.**
- **Escaladas:** el total decidido de una tienda nueva se reparte en sus filas con `origen = 'escalada'`, y el recálculo lo rehace (`payloadAnioEscalada`).

### 0.3 El problema

1. Javier trabaja en la copia y el Flujo lee la cerrada: **no ve sus decisiones en Compras** hasta cerrar.
2. El ciclo «copiar → trabajar → cerrar y archivar» no es su dinámica: para él la proyección es **una** y se corrige cada mes.
3. Cada módulo elige «su» proyección con reglas distintas.

---

## 1. Objetivo

Que exista **una sola proyección viva**, en proceso constante, que es la que leen el Flujo, Huecos, Compras, la Mesa, el Seguimiento, la Aprobación de dirección, M12, M13, M15 y el futuro Inicio (M16). El ciclo mensual (venta publicada → seguimiento → mesa → decisiones → Flujo) la actualiza **en el lugar**, sin copiar ni cerrar. La trazabilidad que hoy dan las cerradas y archivadas se conserva con **fotos inmutables automáticas** (una por mes publicado, reutilizada si nada cambió, más las guardadas a mano y las de aprobación), un **historial de cambios por fila** y **deshacer**.

---

## 2. Modelo de datos

Convenciones de `docs/PLAN.md` §3: español, `id uuid`, `activo`, `created_at`/`updated_at`, RLS activo sin políticas, privilegios solo de `service_role` (solo inserción: `select, insert`, `0035`), funciones `security invoker` con `search_path = ''`, registro en `migraciones_aplicadas`.

### 2.1 Modelo de estados: la viva es una `en_trabajo` y la foto, una `archivada` (alternativa del revisor, adoptada)

| Concepto | Cómo se guarda | Qué sigue funcionando sin tocarlo |
|---|---|---|
| **Viva** | `estado = 'en_trabajo'` y `es_viva = true` | Todo lo que hoy edita según `en_trabajo`: decisiones, tiendas, 07g, cola larga, la mesa, IA, crecimientos, calcular, las tres funciones SQL |
| **En preparación** (solo durante el cambio de año) | `estado = 'en_trabajo'` y `es_viva = false` | Se calcula y se edita como hoy |
| **Foto** | `estado = 'archivada'` y `foto_motivo` no nulo | Todo lo que hoy protege una archivada (API `409 archivada`, LP001, DC001, MD001), más el trigger de inmutabilidad (§2.6) |
| Histórico de antes | `cerrada` o `archivada` sin `foto_motivo` | Lectura, como hoy |

**Por qué se adopta.** Es la de menos fricción y menos riesgo, que es la prioridad de Javier. El `check` de estados no cambia (no hay `DROP` y no hace falta extender la decisión 278). El `check` de M14 tampoco cambia, porque la aprobación se registra sobre la viva (§2.7). Las 164 comparaciones de estado siguen siendo correctas: una foto es una archivada, de solo lectura en todas partes, y la viva es una en trabajo, editable en todas partes. Lo que sí cambia es solo lo que hoy **elige** una proyección: la que lee Compras (la cerrada) y la que se mira por defecto (la en trabajo más reciente). Pasa a un único resolutor (§3.1), con una prueba estática y una de comportamiento (R13).

**Por qué hace falta `es_viva` y no basta con «la única en trabajo».** En el cambio de año conviven unos minutos la viva y la del año nuevo, que tiene que estar `en_trabajo` para calcularse. La bandera, con su índice único, dice sin ambigüedad cuál lee Compras. Fuera de ese momento, la viva es la única en trabajo.

*Descartado:* los estados nuevos `viva` y `foto` de la primera versión de esta ficha (exigían el `DROP` del `check`, tocar el `check` de M14 y revisar una por una las 164 comparaciones, y un ternario olvidado podía tratar una foto como editable); tablas de fotos paralelas (duplicarían cada lector); dos capas «publicado / trabajo» por registro (§5.4, opción C).

### 2.2 `proyecciones` (columnas nuevas; ninguna constraint existente se toca)

| Columna / objeto | Tipo | Nulo | Regla y porqué |
|---|---|---|---|
| `es_viva` | `boolean not null default false` | no | `check (not es_viva or estado = 'en_trabajo')`. |
| `proyecciones_viva_uniq` | índice único parcial `on ((true)) where es_viva` | — | A lo sumo una viva en todo el sistema. |
| `proyecciones_en_trabajo_anio_uniq` | índice único parcial `on (anio_en_curso) where estado = 'en_trabajo'` | — | A lo sumo una en trabajo por año (la viva y, en el cambio de año, la del siguiente). Lo crea `pasar_a_proyeccion_viva` después de comprobar que hay una sola (la `07K1` no puede crearlo si hubiera dos). |
| `foto_motivo` | `text` `check in ('mensual','manual','aprobacion','cierre_anio','cerrada_anterior')` | sí | `check (foto_motivo is null or (estado = 'archivada' and not es_viva))`. |
| `foto_de_id` | `uuid` → `proyecciones(id)` `on delete restrict` | sí | De qué viva sale. Nula en `cerrada_anterior`. Índice. |
| `foto_huella` | `text` `check (foto_huella ~ '^[0-9a-f]{32}$')` | sí | `huella_proyeccion` en el instante de la foto. Con ella se reutiliza una foto (§2.3). Índice `(foto_de_id, foto_huella)`. |
| `foto_tomada_at`, `foto_por_id` (→ `perfiles` `on delete set null`, índice), `foto_por_nombre` (1-200) | | sí | Obligatorias con `foto_motivo` salvo `foto_por_id` (nulo en las automáticas, con nombre «Automática»). |
| `calculo_incompleto` | `boolean not null default false` | no | **Construido (decisión 375):** `calcular` lo pone en `true` con un `update` condicional (estado `en_trabajo` y el mismo candado) **justo antes de la primera escritura**, no al empezar, y en `false` solo si termina bien. Las salidas tempranas (mes sin cargar, `409 prerrequisitos`, carrera con otro cálculo) la dejan como estaba. Mientras está en `true`, el Flujo lee la foto de referencia (§5.4). Es dato de la API, nunca `update` en la migración. `calcular` ya toca `proyecciones` (`calculando_desde`, `resumen`), así que no cambia nada de `updated_at` que no cambie hoy. |

Nombres: el índice `(anio_en_curso, upper(nombre))` de la `0018` vale también para las fotos. Las automáticas llevan fecha y hora («Foto nov-26 · 2026-12-07 20:15»). Una manual repetida da `409 nombre_repetido`.

### 2.3 Fotos: motivos, reutilización y peso

| Motivo (etiqueta en pantalla) | Cuándo nace | Cómo |
|---|---|---|
| `mensual` («Mensual») | M5 la pide al publicar, para el mes que da `flujo_k_prima()`. Si no se tomó, la guardia la toma antes de la primera escritura en la viva con un `k'` sin referencia (§2.6) | copia o **reutilización** |
| `manual` («Guardada a mano») | «Guardar foto» en Proyección, con nombre | copia, siempre |
| `aprobacion` («Aprobación de dirección») | Al registrar una decisión de dirección (§2.7) | copia o reutilización |
| `cierre_anio` («Cierre de año») | Al pasar al año siguiente (§5.6) | la viva saliente cambia de estado |
| `cerrada_anterior` (se muestra como «Mensual», con la nota «cerrada del 7-nov») | En el paso de los datos, una vez | la cerrada cambia de estado |

Se retira el motivo `inicio_viva` de la primera versión: la vuelta atrás no lo necesita (§2.9), y la primera mensual llega con la publicación de diciembre.

**`proyeccion_fotos_referencia`** (tabla nueva, solo inserción): `id`, `anio_en_curso integer`, `periodo date` (primer día de mes), `foto_id uuid → proyecciones(id) on delete restrict`, `created_at`, `updated_at`, `activo`. Tiene un único `(anio_en_curso, periodo)` e índice por `foto_id`, con trigger de inmutabilidad. Es **la foto de referencia del mes** de ese año: «lo que Compras leía cuando *periodo* pasó a ser el último mes publicado».
- **Reutilización:** si `huella_proyeccion(viva)` es igual a la `foto_huella` de la foto más reciente de esa viva, la fila nueva apunta a esa foto y no se copia nada. Octubre y noviembre, publicados el mismo día, comparten foto. Lo mismo vale para `aprobacion`: aprobar dos veces sin cambios no copia dos veces.
- **Por qué por año y mes:** en el cambio de año, la viva saliente (2026) y la nueva (2027) necesitan cada una su referencia para ene-27 (§5.6).

**Qué se copia:** las cuatro **tablas hijas** (`proyeccion_filas`, `proyeccion_fila_anios`, `proyeccion_tiendas` y `proyeccion_crecimientos`, que entra en `huella_proyeccion`), con `decision_lote_id` y `decision_ia_fila_id` tal cual (FK válidas). Así M14 clasifica igual la foto y la viva, y `huella_proyeccion(foto) = huella_proyeccion(viva)` en el instante de la copia (R3).

**Peso.** Según el revisor, cada copia trae 4 524 filas y 6 130 registros por año, unos 8 a 10 MB: entre 150 y 200 MB al año sin reutilizar, frente a 358 MB de la base. **Default: las copias no llevan `historico`** (`'{}'::jsonb`). Ni la Matriz, ni la Mensual, ni el Flujo, ni M14, ni 07i lo leen. **T0 mide** el peso de una proyección con y sin `historico`: si conservarlo agrega menos del 30 % por foto, se conserva (pregunta P3). Con reutilización y sin histórico se esperan unas 10 fotos al año. Las que nacen por cambio de estado (`cierre_anio`, `cerrada_anterior`) conservan todo.

### 2.4 `proyeccion_eventos` (tabla nueva, solo inserción)

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `proyeccion_id` | `uuid` → `proyecciones(id)` `on delete cascade` | no | `cascade` solo para retirar una en preparación que falló (§5.6). Índice `(proyeccion_id, created_at desc)`. |
| `tipo` | `text` `check in ('decision','decision_tienda','ia','aplicar_curva','parametros','recalcular','avanzar_corte','lote_aprobacion','lote_cola_larga','lote_mesa','deshacer','foto','cambio_de_anio','paso_a_viva')` | no | `ia`: las rutas `ia/filas/[filaId]/aceptar` y `ia/gm/[clave]` escriben decisiones. |
| `lote_id` | `uuid` → `proyeccion_lotes(id)` `on delete no action` | sí | En los `lote_*`. Índice. |
| `deshace_evento_id` | `uuid` → `proyeccion_eventos(id)` `on delete no action` | sí | Solo con `tipo = 'deshacer'` (`check`); único parcial. |
| `foto_id` | `uuid` → `proyecciones(id)` `on delete no action` | sí | En `foto` y `cambio_de_anio`. Índice. |
| `resumen` | `jsonb` objeto, ≤ 16 KB | no | Registros tocados, Δ u por año y bloque, corte antes y después, lámina, filtro. Lo calcula el servidor. |
| `nota` | `text` ≤ 300 | sí | |
| `perfil_id` (→ `perfiles` `set null`, índice), `usuario_nombre` (1-200), `rol` (`check in ('admin','planner','gerente_compras','sistema')`) | | | |
| `activo`, `created_at`, `updated_at` | | no | |

Inmutabilidad por trigger (patrón de `aprobaciones_direccion`). Solo admite poner `perfil_id` en `null` y los `delete` en cascada de una proyección en trabajo que no es la viva.

### 2.5 `proyeccion_cambios` (tabla nueva, solo inserción) y `evento_id` en los registros

Una fila por **registro cuya decisión cambió** en la viva.

| Columna | Tipo | Nulo | Regla |
|---|---|---|---|
| `id` | `uuid` pk | no | |
| `proyeccion_id` | `uuid` → `proyecciones(id)` `on delete no action` | no | Índice `(proyeccion_id, created_at desc)`. |
| `evento_id` | `uuid` → `proyeccion_eventos(id)` `on delete no action` | sí | Lo trae el registro. Nulo solo si un camino de escritura no lo puso (R8). Índice. |
| `objetivo` | `text` `check in ('registro','total_tienda')` | no | |
| `fila_anio_id` / `proyeccion_tienda_id` | `uuid` → `on delete no action` | sí | Según `objetivo`. Índices. |
| `clave`, `anio`, `tienda_id` | | | Copiados, para leer aunque la fila quede inactiva. |
| `antes`, `despues` | `jsonb` | no | `{ decidido, origen, nota, crecimiento_pct, propuesta_al_decidir, vigente, decidido_por_id, decidido_por_nombre, decision_lote_id }`. |
| `created_at` | | no | |

**Quién la escribe:** un trigger `after update` por fila en `proyeccion_fila_anios` y en `proyeccion_tiendas`, solo si la proyección es la viva. Inserta cuando cambia `decidido`, `origen`, `nota` o `crecimiento_pct`, **salvo que ni antes ni después el registro tenga `origen` en (`propuesta`,`manual`)**. Así se ignoran las filas `escalada`, que el recálculo y los totales de tienda reescriben en masa (2 233 en la viva) y que no son decisiones del planner (regla 23 de M7). El total de la tienda (`proyeccion_tiendas`) sí se registra: esa es la decisión.

**`evento_id`:** columna nueva `uuid null` → `proyeccion_eventos(id)` `on delete no action`, con índice, en `proyeccion_fila_anios` y `proyeccion_tiendas`. La escriben **solo las escrituras de decisión**: en TypeScript, `payloadAnioDecision` y el equivalente de tienda (también las rutas de IA); en SQL, las tres funciones de escritura, que la leen de su `p jsonb` (clave nueva, `create or replace` con la misma firma). No la escriben ni el recálculo ni `payloadAnioEscalada`.

### 2.6 Triggers (por fila, sin tablas de transición)

Postgres no admite tablas de transición en un trigger con más de un evento («transition tables cannot be specified for triggers with more than one event»). Por fila no hacen falta. Todos usan banderas locales de la transacción (`set_config(…, true)`):
- `vector2.tomando_foto`: la pone en `'1'` `tomar_foto_proyeccion` antes de copiar y la **vuelve a `'0'` al terminar**.
- `vector2.vista_<id sin guiones>`: «esta transacción ya pasó la guardia y subió la revisión de esta proyección».

1. **Fotos inmutables.** `before insert or update or delete` por fila en las cuatro tablas hijas, y `before update or delete` en `proyecciones`: si la proyección tiene `foto_motivo`, rechaza con `restrict_violation`. Las excepciones son los `insert` con `tomando_foto = '1'`, los `update` que solo ponen en `null` una FK a `perfiles` y la función de vuelta del paso (§2.9), con su propia bandera. Las archivadas sin `foto_motivo` no se tocan, por si algún camino viejo las escribe; T0 lo inventaría.
2. **Guardia y revisión, una vez por transacción y proyección.** `before insert or update or delete` por fila en las cuatro tablas hijas. Resuelve la proyección (en `proyeccion_fila_anios`, por `fila_id`, una lectura por índice). Si la bandera `vista_<id>` está puesta, no hace nada más. Si no:
   - la pone;
   - si la proyección es la viva, falta su foto de referencia para `(anio_en_curso, flujo_k_prima())` y no se está tomando una foto, llama a `tomar_foto_proyeccion` (motivo `mensual`) **antes** de que cambie la primera fila;
   - sube la revisión con `insert … on conflict do update set revision = revision + 1, cambiada_at = now()` en **`proyeccion_revision`**.

   `aplicar_decision_mesa` hace un `UPDATE` por registro en un bucle: con la bandera, la guardia y la revisión corren una sola vez por tanda. La guardia **nunca hace fallar la escritura**: si no puede tomar la foto porque la viva se está calculando, deja pasar; por eso `calcular` y «Avanzar el corte» la piden antes de poner `calculando_desde` (R11).

**`proyeccion_revision`** (tabla nueva, editable): `proyeccion_id uuid pk → proyecciones(id) on delete cascade`, `revision bigint not null default 0`, `cambiada_at timestamptz`, `created_at`, `updated_at`. *Por qué aparte y no una columna de `proyecciones`:* subirla en `proyecciones` dispararía `set_updated_at` en cada escritura. Eso rompería el `PATCH` condicional por `updated_at` (`servicio.ts:645`), reordenaría `proyeccionesDestino` y bloquearía la fila de la proyección en cada sentencia. *Por qué no el último evento:* un camino que olvidara su evento dejaría el Flujo con cifras viejas, y el trigger no se olvida.

### 2.7 Funciones SQL

| Función | Qué hace |
|---|---|
| `tomar_foto_proyeccion(p jsonb) returns jsonb` (nueva) | `p = { proyeccion_id, motivo, anio?, periodo?, nombre?, nota?, perfil_id?, usuario_nombre, rol }`. Bloquea la viva `for no key update`. Rechaza si no es la viva (`FT002 no_es_viva`) o si está calculando o con `calculo_incompleto` (`FT001 calculo_en_curso`). Con `mensual`: si ya hay referencia para `(anio, periodo)`, la devuelve (`repetida`); si la huella es igual a la de su foto más reciente, inserta solo la referencia (`reutilizada`); si no, copia. **Copia en una sola sentencia con CTE de modificación** (una sola instantánea), con `tomando_foto` encendida y apagada al final. Inserta el evento `foto` en la viva. Devuelve `{ foto_id, repetida, reutilizada }`. |
| `aprobar_direccion_con_foto(p jsonb) returns jsonb` (nueva) | **Una transacción:** bloquea la viva; comprueba `huella_proyeccion(viva) = p.huella` (`409 huella_distinta`, sin foto); obtiene la foto `aprobacion` (reutiliza una de esa huella o copia); inserta en `aprobaciones_direccion` sobre la **viva** (`estado_proyeccion = 'en_trabajo'`, que el `check` ya admite), con la columna nueva `foto_id`, y con el mismo cuerpo de validaciones que `registrar_aprobacion_direccion`, que se reutiliza como ayudante interno. Si algo falla, no queda nada: ni foto ni aprobación. |
| `pasar_viva(p jsonb) returns jsonb` (nueva, E3) | Cambio de año, en una transacción (§5.6, `PV001` a `PV005`). |
| `pasar_a_proyeccion_viva(p jsonb)` y `revertir_paso_a_viva(p jsonb)` (nuevas) | El paso de los datos y su vuelta (§2.9). |
| `aplicar_lote_proyeccion`, `devolver_cola_larga`, `aplicar_decision_mesa` (`create or replace`, misma firma) | **Siguen aceptando solo `en_trabajo`** (así rechazan las fotos sin tocar su lógica). Lo único nuevo es que escriben `evento_id` de `p` en cada registro que escriben y su condición. La de la mesa parte de la versión de la `0053`. |
| `flujo_huella_base()` (`create or replace`) | **Conserva** `cerradas` (la lee la `0.26.1`) y **añade** `proyeccion_compras: { viva: { id, anio_en_curso, revision, updated_at, calculando, calculo_incompleto } \| null, foto_referencia: { id } \| null }`. **Construido (decisión 378):** `updated_at` se agregó en las correcciones de QA, porque la revisión no cubre los cambios en la propia fila de la proyección (corte, parámetros, bandera). Para el código viejo solo cambia la huella (una recarga de caché). |

**`aprobaciones_direccion.foto_id`** (columna nueva): `uuid null → proyecciones(id) on delete restrict`, con índice. Es la foto de las cifras aprobadas. El trigger de inmutabilidad de la tabla no cambia (no se actualiza después de insertar). El `check` de `estado_proyeccion` **no cambia**.

`huella_proyeccion`, `tablero_proyeccion`, `venta_seguimiento`, `mesa_*` y `registrar_aprobacion_direccion` (como ruta para las cerradas viejas) no cambian.

### 2.8 Diagrama

```
M5 publica ──► tomar_foto_proyeccion(mensual, (año, flujo_k_prima()))   [copia o reutiliza; y la guardia antes de la 1.ª escritura]
                    │
                    ▼
  proyecciones: en_trabajo + es_viva (una sola) ◄── decisiones (Por línea, Tiendas, IA, 07g, cola larga, mesa)
     │   proyeccion_revision ↑ (una vez por transacción)      │ evento_id en cada decisión
     │                                                          ├─► proyeccion_eventos (quién, qué, Δ)
     │                                                          └─► proyeccion_cambios (antes → después; sin escaladas)
     ├─► Flujo / Huecos / Compras / M12 / M13 / M15 / M16   (proyeccionDeCompras; con cálculo en curso o incompleto, la foto de referencia)
     ├─► Mesa (destino único), Seguimiento (Plan vivo, E2), M14 (por defecto)
     └── fotos = archivada + foto_motivo (inmutables) ◄── proyeccion_fotos_referencia (año, mes) → foto
              └─► Seguimiento (referencia), sello «Cambió desde la foto», M14 (aprobaciones_direccion.foto_id), Comparar (E2)

Cambio de año (E3): en_trabajo 2027–2028 (hereda las decisiones de 2027) ──pasar_viva──► es_viva ; la saliente ──► archivada + cierre_anio
```

### 2.9 Paso de los datos (función, no migración)

**`07K1` (aditiva, inocua para la `0.26.1`):** §2.2 a §2.7. Es inocua porque ninguna proyección queda con `es_viva` ni con `foto_motivo`: la guardia no encuentra viva, el trigger de cambios no actúa, la revisión sube en las en trabajo (no la lee nadie), las funciones de escritura aceptan lo mismo y `flujo_huella_base` conserva `cerradas`. Se aplica antes del código, con `apply_migration`, validada en local dos veces con su humo.

**Código nuevo con modo de transición:** sin viva, el resolutor lee la cerrada como hoy. El código se publica antes del paso sin dejar el Flujo sin demanda.

**`pasar_a_proyeccion_viva(p jsonb)`**, con `p = { en_trabajo_id, cerrada_id, huella_en_trabajo, huella_cerrada, totales_en_trabajo: { 2026, 2027 }, perfil_id, usuario_nombre }`. Se invoca después de publicar el código, con el «sí» de Javier. Javier sigue decidiendo filas, así que **la precondición es lo que vio en T0**:
1. **Precondiciones** (si falla una, `raise` y nada cambia):
   - exactamente una `en_trabajo` y una `cerrada` de 2026, y son las del cuerpo;
   - ninguna `es_viva` ni `foto_motivo`;
   - ningún cálculo en curso;
   - `huella_proyeccion` de las dos y los totales por año de la en trabajo iguales a los del cuerpo. Si Javier cambió algo después de T0, se rehace el reporte (sale «cambió desde el reporte»).
2. La cerrada → `estado = 'archivada'`, `foto_motivo = 'cerrada_anterior'`, `foto_huella`, `foto_tomada_at = cerrada_at`, `foto_por_nombre = cerrada_por_nombre`, nombre «Cerrada del 7-nov (hasta sep-26)». Conserva su id, sus filas, su histórico, sus 7 lotes, `cerrada_at` y `cerrada_por_*`. Si alguna revisión o aprobación la cita (T0 las cuenta), sigue valiendo.
3. Referencia `(2026, 2026-11)` → la ex-cerrada: es lo que Compras leía cuando se publicó noviembre.
4. La en trabajo → `es_viva = true` y nombre «Proyección 2026–2027». Conserva su id y las decisiones de Javier. **No se recalcula** (avanzar a nov-26 lo decide Javier con el botón). No tiene lotes ni escrituras de la mesa; los registros que en la cerrada venían de los 7 lotes llegaron por `copiar_de`, que no copia `decision_lote_id`, así que en la viva cuentan como «fijados a mano» (M14 los clasifica así ya hoy).
5. Las demás archivadas quedan como están.
6. Índice `proyecciones_en_trabajo_anio_uniq`; evento `paso_a_viva` en la viva.
7. **Poscondiciones** (`raise` y vuelta): una viva y cero cerradas; los conteos de filas, registros, tiendas y crecimientos de las dos no cambiaron; sus huellas tampoco.
8. **No toca** `cargas_venta_stock`, `venta_stock_mensual` ni `venta_stock_vigente`. Una prueba estática lo verifica sobre el cuerpo de la función (R12).

**`revertir_paso_a_viva(p jsonb)`** (probada en local y en el humo, ida y vuelta): la viva → `es_viva = false` (sigue `en_trabajo` con todas sus decisiones, incluidas las tomadas después); la ex-cerrada → `estado = 'cerrada'`, sin metadatos de foto; borra su referencia `(2026, 2026-11)`, con la bandera de vuelta. Las fotos tomadas después del paso quedan como archivadas inofensivas. **Se niega** (`RV001`) si ya hubo un cambio de año o si alguna aprobación o revisión apunta a una foto creada después del paso. Como la viva nunca dejó de ser `en_trabajo`, volver atrás no pierde nada.

**Efecto el mismo día:** el Flujo pasa a la viva. En 2026 son V₂₆ u en vez de C₂₆ (+Δ₂₆ u) y en 2027, V₂₇ en vez de C₂₇ (+Δ₂₇ u, +Δ₂₇ %). Huecos y sugerencias cambian en consecuencia. T0 entrega antes el comparativo por género × mundo.

---

### 2.10 Construcción de la `0055` (2026-12-08): desvíos y mediciones

Escrita por `datos` en `supabase/migrations/0055_proyeccion_viva.sql` y validada solo en local (cadena completa dos veces, 31 humos en verde). **Aplicada en Vector2 el 2026-12-09.** Lo que se aparta de §2.2 a §2.9:

1. **Número.** `0055`, no `0056`: la T3 condicional de M16 toma la siguiente libre.
2. **`proyeccion_eventos.lote_id` sin FK.** El evento se inserta antes del lote que crea la RPC (el lote aún no existe). Las RPC validan que `evento_id` sea del tipo correcto y de la misma proyección, y que su `lote_id` sea nulo o el del lote (LP007, DC007, MD011).
3. **Referencias sin `DELETE`.** `proyeccion_fotos_referencia` tiene un único parcial `(anio_en_curso, periodo) where activo`, y la vuelta del paso desactiva la referencia (`activo = false`, con su bandera).
4. **`proyeccion_revision`.** Lleva `id` como pk y un único sobre `proyeccion_id`, según la convención de la casa.
5. **Historial más amplio.** El trigger de cambios también registra los cambios de `nota` y de `crecimiento_pct` en registros sin decidir de la viva. Ignora `origen = 'escalada'` en los dos lados.
6. **`evento_id` vencido.** Si un registro cambia de decisión sin un evento nuevo, la guardia pone en `null` el `evento_id` anterior.
7. **`aprobaciones_direccion.foto_id`.** Se llena con un default que lee la bandera `vector2.aprobacion_foto_id` de la transacción. Así `registrar_aprobacion_direccion` no cambia: `aprobar_direccion_con_foto` la llama tal cual.
8. **PA003 relajada.** Bloquea el paso si ya hay una viva, una foto `cerrada_anterior` o `cierre_anio`, o una referencia activa del mes. Las fotos mensuales, manuales o de aprobación que dejó un paso revertido no lo impiden. Con «ninguna foto», volver a pasar tras una vuelta sería imposible.
9. **Reutilización de la foto de aprobación.** M14 solo reutiliza una foto `aprobacion` con la misma huella, nunca una mensual ni una manual. La foto manual siempre copia; la mensual reutiliza la más reciente si la huella no cambió.
10. **Índice de una en trabajo por año.** `proyecciones_en_trabajo_anio_uniq` lo crea el paso y queda después de una vuelta. Es inofensivo: a lo sumo hay una en trabajo por año.
11. **Avanzar el corte no lleva SQL.** Se hace en TypeScript. **Construido (decisión 376):** no es un `PATCH` de `hasta_periodo` más «calcular», sino un solo cálculo que escribe `hasta_periodo` en el guardado final; el bloqueo optimista lo da el candado.
12. **Guardias de vaciado.** Hay triggers por sentencia contra `truncate` mientras existan fotos (proyecciones y sus cuatro hijas) y en las tres tablas de historial.
13. **Humos anteriores ajustados.** `humo-0025`: clave `proyeccion_compras`. `humo-0031`, `0042`, `0043` y `0046`: `evento_id` fuera de la lista fija R14; el truncate de lotes nombra `proyeccion_cambios`. `humo-0035`: las cuatro tablas nuevas en las listas de privilegios. `humo-0053`: la huella de antes se compara sin `aplicar_decision_mesa`, que la `0055` reemplaza después.

**Medido en local** (PG 16, 4 524 filas y 6 130 registros por proyección, histórico inventado de unos 900 B por fila):

| Operación | Tiempo |
|---|---|
| `huella_proyeccion` | 13 a 26 ms |
| Paso | 167 ms |
| Foto copiada sin histórico | 245 a 275 ms |
| Foto copiada con histórico | 271 ms |
| Foto reutilizada en la primera escritura del mes | 23 ms |
| Primera escritura del mes con copia de la foto mensual | 240 ms |
| Escritura de un registro | 1,8 a 3,7 ms (0,7 ms sin los triggers de 07k) |
| 1 840 updates de un registro en una transacción | 444 ms (182 ms sin triggers): una revisión y 1 840 cambios |
| Un update de 1 840 registros | 138 ms (48 ms sin triggers) |
| Recálculo de los 6 130 registros | 133 ms (105 ms sin triggers): 0 cambios |

Peso: el histórico multiplica por 7 el de las filas (636 kB sin él, 4,5 MB con él; +204 % sobre filas y registros). Con esta muestra, la P3 se queda en **sin histórico**; T0 lo confirma con los datos reales. `proyeccion_cambios` ocupa unos 1,6 kB por cambio, con índices incluidos.

### 2.11 Construcción de la `0056` (E3 T1, 2026-12-08): desvíos

Escrita por `datos` en `supabase/migrations/0056_cambio_de_anio.sql` (marcador `07K3`) y validada solo en local (cadena completa dos veces, `scripts/humo-0056.sql` y `tests/integracion/cambio-de-anio.int.test.ts` con dos conexiones). **Aplicada en Vector2 el 2026-12-09.** Solo crea dos funciones: ninguna tabla, columna, índice ni `check` cambia (el `check` de `foto_motivo` ya admitía `cierre_anio`, el tipo de evento `cambio_de_anio` ya existía y `copiada_de_id` no tiene regla de año en la base). El detalle está en la cabecera del SQL (D1 a D8):

1. **La copia la hace el cálculo, no SQL.** Copiar en SQL solo la decisión dejaría mal el reparto en meses (Σ meses = vigente, con enero real) y la propuesta de Y+2 que sale de Y+1 (B2). La nueva se calcula con `copiar_de = saliente` (las claves `clave#anio` de la Y+1 de la saliente son las de la Y de la nueva: basta quitar la regla «mismo año» en `crearProyeccion` para este caso). `registrar_herencia_anio` verifica por clave (R21), anota la revisión y devuelve heredadas, no heredadas con motivo y bajo lo vendido.
2. **La revisión se anota en un evento** `cambio_de_anio` (`accion = 'heredar'`) de la nueva, no en una columna. El servidor lee la revisión de la saliente antes de leer sus decisiones y la pasa; la herencia ya responde PV005 si cambió. `pasar_viva` recibe el id de ese evento (`herencia_evento_id`) y es idempotente (`repetida`).
3. **Códigos:** PV001 `payload_invalido`, PV002 `anio_no_disponible`, PV003 `datos_cambiaron`, PV004 `calculo_en_curso`, PV005 `viva_cambio` y PV006 `poscondicion` (este último no estaba). La herencia usa HA001 a HA003 y PV005.
4. **El pase bloquea las escrituras un instante, con el orden de candados de los demás escritores: primero la fila, después las hijas** (arreglo de QA, 2026-12-08). `pasar_viva` bloquea las dos proyecciones (por id, `for no key update`) y después toma `share row exclusive` en las cuatro tablas hijas. Es el orden que ya siguen las funciones de la `0055` que escriben (`aplicar_lote_proyeccion`, `devolver_cola_larga`, `aplicar_decision_mesa`, `tomar_foto_proyeccion`, `aprobar_direccion_con_foto`, `pasar_a_proyeccion_viva`, `revertir_paso_a_viva`) y `registrar_herencia_anio`. Las escrituras directas de TypeScript son una sentencia por transacción: toman `row exclusive` en una hija y la guardia solo lee la fila de `proyecciones` y sube `proyeccion_revision`; un `insert` hijo toma `for key share` por la FK, que no choca con `for no key update` (por eso el pase dejó `for update`). La primera versión tomaba las hijas antes que la fila y se cruzaba con los lotes (40P01; `tests/integracion/cambio-de-anio.int.test.ts` lo reproduce con dos conexiones y falla con el orden viejo). La carrera que el candado cierra sigue cerrada (una decisión que pasó la guardia con la saliente aún viva terminaría en la foto `cierre_anio`; la integración lo detecta si se quita el candado): una escritura en curso hace esperar al pase, que después responde PV005, y una que llega con el pase en curso espera y choca con la foto. **Queda un ciclo raro:** si falta la referencia (año saliente, `k'`) —la publicación de enero la toma—, la guardia de la primera escritura en la viva toma la foto mensual y pide la fila cuando ya tiene `row exclusive`; si cae justo entre los dos candados del pase, Postgres aborta uno (normalmente el pase; nada cambia). La ruta reintenta una vez y, si vuelve, responde `409 operacion_cruzada` («Otra operación sobre la proyección viva se cruzó con el cambio de año. No cambió nada: vuelve a intentarlo.»).
5. **Referencia de la saliente:** si la de (año saliente, `k'`) falta, el pase la crea apuntando a la foto `cierre_anio`.
6. **Nombres:** «Cierre 2026–2027» y «Proyección 2027–2028» (con cuatro caracteres del id si chocan).
7. **La nueva tampoco puede cambiar entre la herencia y el pase** (PV003); se repite la herencia, como con PV005.
8. **`revertir_paso_a_viva`** se niega (RV001) en cuanto hay un evento `cambio_de_anio`, también el de una herencia sin pase.
9. **Arreglos de QA y seguridad de la ruta (2026-12-08).** Un solo reintento por petición, en total (herencia o pase; PV005, PV003 o el cruce 40P01/55P03): a lo sumo dos cálculos, con `maxDuration = 300` en la ruta. La vista previa se reutiliza solo si además la nueva no está desactualizada (la misma regla de la marca «desactualizada»: venta publicada, crecimientos o factores del Niño aprobados o cambiados, curvas, tiendas, configuración…); al reutilizar se vuelven a mirar los prerrequisitos que bloquean el cálculo (`409 prerrequisitos`). La en preparación es de solo lectura: todas las rutas de escritura bajo `/api/proyeccion/proyecciones/[id]/…` responden `409 en_preparacion` sobre ella (solo la escribe el servicio del cambio de año) y la pantalla, con viva, no la abre por `?proyeccion=`. La firma corta el nombre a 200 caracteres. La nota de la referencia nueva dice «Estado de partida de la Proyección 2027–2028 (cambio de año)».

## 3. Contratos de API

Convenciones de M7: `ok` / `error` / `leerCuerpo` / `idDeRuta` de `src/lib/api/respuestas.ts`, `errorConCodigo` para los `409` con código, `traducirErrorDb`. Ninguna mutación va por `GET`. Guards de `src/lib/auth`: `requirePlanner` (admin, planner y gerente de compras, decisión 275), `requireAdmin`, `requireUser`. Errores comunes: `401`, `403`, `400` (zod), `404`, `409`, `500`. Las rutas marcadas **E2** o **E3** van en esa entrega.

### 3.1 Servicio compartido (no es ruta)

`src/lib/proyeccion/viva.ts` (nuevo, solo servidor):

```ts
export type FuenteCompras = "viva" | "foto_referencia" | "cerrada_transicion";
export type ProyeccionDeCompras = {
  proyeccion: ProyeccionDb;                       // la que se lee
  fuente: FuenteCompras;
  motivo_foto: "calculando" | "calculo_incompleto" | null;
  viva: ProyeccionDb | null;
  foto_referencia: ProyeccionDb | null;           // la de (año de la viva, k'); si falta, null y la viva vale como tal (R6)
  cubre: "en_curso" | "siguiente";                // regla 33 de M8 (planHorizonte)
};
export function leerViva(d: Db): Promise<Salida<ProyeccionDb | null>>;
export function proyeccionDeCompras(d: Db, anio: number): Promise<Salida<ProyeccionDeCompras>>;   // 404 sin_proyeccion
export function asegurarFotoReferencia(d: Db, actor: ActorFoto | null): Promise<Salida<{ foto_id: string | null; tomada: boolean; reutilizada: boolean }>>;
```

- **Regla de lectura:** la viva. Si está calculando o con `calculo_incompleto`, la foto de referencia de `k'`. Sin viva (antes del paso), la cerrada con la regla de hoy.
- **A quién reemplaza:** a `buscarCerrada` en `leerCerradaParaFlujo`, `leerProyeccionCerrada`, `leerParticipacionesDeCerrada` y M15; a `proyeccionQueUsaCompras` en M14 y 07i; y a `proyeccionesDestino`/`proyeccionMirada` en la Mesa, su aviso de pendientes, Inicio y M16. Son las que eligen «la en trabajo más reciente», que en el cambio de año podrían tomar la en preparación.

### 3.2 Proyección (M7)

| Ruta | Método | Guard | Cuerpo (zod) | Respuesta `{ data }` y errores |
|---|---|---|---|---|
| `/api/proyeccion` | GET | `requirePlanner` | — | Lo de hoy más `viva: ProyeccionVivaApi \| null` y (E3) `cambio_de_anio: { disponible, anio_nuevo, motivo }` |
| `/api/proyeccion/viva` | GET | `requirePlanner` | — | `ProyeccionVivaApi`; `404 sin_viva` |
| `…/[id]/avanzar-corte` | POST | `requirePlanner` | `{ hasta_periodo?: mes }` (por defecto `k'`) | `201 ProyeccionApi`. Pide antes la foto de referencia y calcula con el corte nuevo, todo o nada (**construido, decisión 376:** sin `PATCH` previo; `hasta_periodo` se escribe en el guardado final que apaga `calculo_incompleto`), con el evento `avanzar_corte` (corte antes y después, Δ u por año y bloque, filas bajo lo vendido). `409 no_es_viva`, `409 ya_al_dia`, `409 calculo_en_curso`, `409 hasta_periodo_sin_cargar`, `409 prerrequisitos`, `409 datos_cambiaron` |
| `…/[id]/calcular` | POST | `requirePlanner` | `{}` | Como hoy; en la viva, además: foto previa, `calculo_incompleto` y el evento `recalcular` |
| `…/[id]` | PATCH | `requirePlanner` | `editarSchema` | Como hoy, más el evento `parametros` |
| `…/[id]` | DELETE | `requirePlanner` | — | De la viva o de una foto: **`409 no_se_elimina`** |
| decisiones (`filas/…/anios/…`, `tiendas/…/anios/…`), `aplicar-curva`, `aprobacion/*`, `aprobacion/devolver-cola-larga`, `ia/filas/[filaId]/aceptar`, `ia/gm/[clave]` | PUT / POST | como hoy | como hoy | Como hoy; cada una inserta su evento (`decision`, `decision_tienda`, `aplicar_curva`, `lote_aprobacion`, `lote_cola_larga`, `ia`) y pasa `evento_id`. Sobre una foto responden el `409 archivada` de hoy, con el texto «Es una foto: solo lectura» |
| `…/[id]/cerrar` y `…/[id]/archivar` | POST | `requirePlanner` | — | **`410 retirada`** («Ya no se cierra ni se archiva: la proyección viva es la que usa Compras. Guarda una foto si quieres conservar este momento.»). *Por qué también archivar:* archivar la viva la dejaría como una archivada sin foto y Compras se quedaría sin proyección. **Decisión de construcción (2026-12-08): 410 solo con viva.** El `410` sale solo cuando existe una viva; antes del paso (que espera el «sí» de Javier) cerrar y archivar funcionan como siempre y la pantalla los ofrece, porque el argumento de arriba solo vale con viva y E1 deja todo igual hasta el paso |
| `/api/proyeccion/proyecciones` | POST | `requirePlanner` | `crearSchema` | **`409 una_sola_viva`** si hay viva. ~~Sin viva (instalación nueva), la crea marcada `es_viva`.~~ **Construido (decisión 374):** sin viva se crea como siempre, **sin** marcar `es_viva`; la viva solo nace del paso. Con viva, la pantalla no ofrece crear ni copiar |
| `/api/proyeccion/fotos` | GET | `requirePlanner` | `?anio&motivo&cursor` | `{ fotos: FotoApi[], archivadas: ProyeccionApi[], siguiente }`; `FotoApi = { id, nombre, motivo, meses_referencia: string[], foto_tomada_at, foto_por_nombre, hasta_periodo, anio_en_curso, totales: { anio, total }[] }` |
| `/api/proyeccion/fotos` | POST | `requirePlanner` | `{ nombre: 1-60 (trim), nota?: ≤ 300 }` | `201 FotoApi` (`manual`); `409 sin_viva`, `409 calculo_en_curso`, `409 nombre_repetido` |
| `/api/proyeccion/fotos/comparar` (**E2**) | GET | `requirePlanner` | `?a&b&anio&nivel=total\|genero\|genero_mundo\|gml\|fila&genero_id&mundo_id&gml_id&solo_cambios=1` (por defecto, `a` = foto de referencia y `b` = viva) | `{ a, b, anio, nivel, filas: { clave_nivel, nombre, total_a, total_b, delta_u, delta_pct, meses_a?, meses_b? }[], totales }`. Suma lo guardado, no recalcula. El Excel se arma en el navegador |
| `…/[id]/eventos` (**E2**) | GET | `requirePlanner` | `?tipo&desde&cursor` | `{ eventos: EventoApi[], siguiente }` con `deshacible` y `motivo_no_deshacible` |
| `…/[id]/filas/[filaId]/historial` (**E2**) | GET | `requirePlanner` | — | `{ cambios: CambioApi[], en_fotos: { foto_id, nombre, meses_referencia, por_anio: { anio, vigente, decidido, origen }[] }[] }` (las 6 referencias más recientes y las manuales del año) |
| `/api/proyeccion/eventos/[eventoId]/deshacer` (**E2**) | POST | `requirePlanner` | `{ simular: boolean, nota?: ≤ 300 }` | Al simular: `{ restaurables, no_restaurables: { clave, anio, motivo: 'cambiado_despues' \| 'inactivo' \| 'bajo_vendido', por?, cuando? }[], resumen }`. Al escribir: `201 EventoApi`. `409 no_deshacible`, `409 usar_deshacer_del_lote`, `409 ya_deshecho`, `409 nada_que_deshacer`, `409 calculo_en_curso` |
| `/api/proyeccion/cambio-de-anio` (**E3**) | POST | `requirePlanner` | `{ simular: boolean, confirmacion?: true }` | Simular: `{ anio_nuevo, k, heredadas, no_heredadas: { clave, motivo }[], bajo_vendido, prerrequisitos }`. Confirmar: `201 ProyeccionVivaApi`. `409 anio_no_disponible`, `409 en_preparacion`, `409 prerrequisitos`, `409 calculo_en_curso`, `409 datos_cambiaron`, `409 viva_cambio` (PV005), `409 operacion_cruzada` (40P01/55P03 tras el único reintento; §2.11.4). La en preparación es de solo lectura para las demás rutas de escritura (`409 en_preparacion`, §2.11.9) |
| `/api/proyeccion/cerrada` | GET | `requirePlanner` | `?anio` | Mismo nombre y contrato (M12); lee `proyeccionDeCompras` y suma `fuente`. `404 sin_proyeccion` |

```ts
export type SaludGrupo = "sin_decidir" | "meses" | "aprobaciones" | "mesa" | "al_dia";     // los cinco chips visibles
export type SaludApi = { grupo: SaludGrupo; gravedad: "critico" | "aviso"; texto: string; cuantas: number | null; enlace: string | null; codigos: string[] };
export type ProyeccionVivaApi = ProyeccionApi & {
  revision: number;
  salud: SaludApi[];
  foto_referencia: { id: string; nombre: string; periodo: string; es_la_viva: boolean } | null;
  cambios_desde_foto: { anio: number; delta_u: number }[];
  ultimo_evento: { tipo: string; usuario_nombre: string; created_at: string } | null;
  k_prima: string | null;
};
```

**Salud** (decisión 141: las reglas de `motivoRechazoCerrar` con los mismos argumentos que hoy arma `cerrarProyeccion`, nunca una copia). Se agrupa en **cinco chips** para no cargar a Javier, con los códigos dentro:

| Chip | Códigos | Gravedad |
|---|---|---|
| «Filas sin decidir» | `filas_sin_decidir`, `revision_cola_larga`, `tiendas_sin_decidir`, `filas_bajo_vendido` | aviso |
| «Meses que no suman» | `meses_descuadrados`, `calculo_incompleto` | crítico |
| «Crecimientos o factor sin aprobar» | `crecimientos_sin_aprobar`, `crecimientos_cambiados`, `bloqueos_nino`, `metodo_viejo` | crítico |
| «Láminas sin escribir» | `laminas_sin_escribir` | aviso |
| «Al día» | `desactualizada`, `corte_atrasado` (`k'` > `hasta_periodo`) | aviso |

**Construido (decisión 379):** el destino de cada chip sale de una sola regla pura, `src/lib/proyeccion/salud-destino.ts`, que usan el servidor (`enlace`) y la pantalla; un enlace nunca recalcula solo. La salud completa necesita el contexto de cálculo de M7 (es cara). Se pide en `GET /api/proyeccion/viva` y en `GET /api/direccion/bloqueos`, que pasa a llamar al mismo servicio, y se cachea por `revision` + huella de cargas + crecimientos vigentes. **El Flujo solo calcula los códigos baratos**, con las filas que ya lee (§3.3).

### 3.3 Flujo, Huecos y Compras (M8)

`GET /api/flujo`, `/huecos` y `/fila` (`requireUser`, como hoy) ganan dos cosas:
- **`proyeccion`:** `{ id, nombre, fuente, motivo_foto, revision, actualizada_at, hasta_periodo, foto_referencia: { id, nombre, periodo } | null, cambio_vs_foto_u: { anio, delta_u }[], salud_barata: { meses_descuadrados: n, sin_decidir: n, corte_atrasado: boolean } }`;
- **en cada fila:** `cambio_vs_foto_u` (Δ de la demanda del horizonte frente a la foto de referencia) y `sin_decidir` (su registro vigente es una propuesta de una fila que hoy bloquearía el cierre).

Todo lo de `salud_barata` sale de las filas que el Flujo ya leyó y de la foto (cacheada para siempre por id). **Construido (decisión 377):** los sellos «Sin decidir» y la salud barata salen solo con la viva o su foto de referencia; antes del paso el Flujo se ve como siempre. El comprador recibe los números, sin enlaces (decisión 113). `404 sin_cerrada` pasa a `404 sin_proyeccion`. Fórmulas sin cambios.

**`flujo_parametros` no cambia** (hoy tiene 0 filas): el interruptor «Compras lee la foto» de la primera versión se retira.

### 3.4 Mesa (07j)

| Ruta | Cambio |
|---|---|
| `POST /api/mesa/escritura/simular`, `/escritura`, `/escritura/adoptar` | Destino: **la viva**, si es del año de la mesa. `proyeccion` en el cuerpo pasa a opcional; si llega y no es la viva, `409 proyeccion_no_editable`. Sin viva del año: `409 sin_viva_del_anio` («Abre *año*–*año+1* en Proyección»). Inserta el evento `lote_mesa` y pasa `evento_id`. **Construido en E1:** destino único y evento; la regla `destinosDeEscritura` no ofrece ningún destino con una viva de otro año, pero **los dos códigos de esta fila no se construyeron**: quedan para E3, que es cuando puede haber una viva de otro año |
| `GET /api/mesa/pendientes` | Por defecto, la viva |
| `POST /api/mesa/lotes/[loteId]/deshacer` | Como hoy, más el evento `deshacer` con `lote_id` |

### 3.5 Seguimiento (07i)

| Ruta | Cambio |
|---|---|
| `GET /api/seguimiento` | `referencia` por defecto = la foto de referencia de `(año, k')` o la viva si es la viva sin cambios (R6). **E2:** cada nodo gana `plan_vivo` y `delta_vivo_u` |
| `GET /api/seguimiento/opciones` | Elegibles: las referencias mensuales del año, `cierre_anio` y `aprobacion`, y las cerradas o archivadas que se cerraron (como hoy). La regla de elegibilidad suma «o `foto_motivo` no nulo» a «`cerrada_at` no nulo» |
| `POST /api/seguimiento/revisiones` | Antes de insertar, `asegurarFotoReferencia`: la revisión queda atada a una foto, nunca a la viva. «Ajustar» siempre tiene destino (la viva); `409 sin_proyeccion_en_trabajo` queda solo para una instalación sin viva (`409 sin_viva`) |

### 3.6 Aprobación de dirección (M14)

| Ruta | Cambio |
|---|---|
| `GET /api/direccion/*` | Por defecto, la viva. «Comparar con» = la `foto_id` de la última aprobación (decisión 142) |
| `POST /api/direccion/aprobaciones` (`requireAdmin`) | Con la viva, llama a `aprobar_direccion_con_foto` (una transacción, sin fotos huérfanas). `409 huella_distinta` si la viva cambió desde que el admin la vio. El estado («vigente», «difiere», «idéntica a lo aprobado») sale como hoy de la huella por contenido (decisión 137) |
| `GET /api/direccion/bloqueos` | El servicio de salud (§3.2) |

---

## 4. Pantallas

### 4.1 Planificación → «Proyección de unidades» (`/planificacion/proyeccion`)

**Una sola pantalla, sin selector de versión.** Abre siempre la viva; `?foto=<id>` abre una foto en solo lectura.

**Cabecera** (admin, planner y gerente):

| Elemento | Qué dice / hace |
|---|---|
| Título | «Proyección 2026–2027 · datos hasta sep-26» y debajo «Compras, Huecos y la Mesa leen esta proyección.» |
| Botón principal | **«Actualizar con la venta hasta nov-26»** si `k'` > `hasta_periodo`. El modal explica en una frase qué pasa («oct y nov pasan a reales; lo no decidido recalcula su propuesta; lo decidido no cambia») y muestra progreso y resumen al terminar |
| Cambios | «Desde la foto de nov-26: 2026 +Δ₂₆ u · 2027 +Δ₂₇ u». En E2, con **Ver cambios** |
| Salud | Los cinco chips de §3.2, solo los que tienen algo, cada uno con su enlace. Reemplazan el modal de Cerrar |
| Acciones | **Guardar foto** (nombre y nota), **Fotos**, **Recalcular** (si está desactualizada). En E2, además, **Historial** |
| Año nuevo (E3) | Barra «Ya se publicó enero de 2027: abre la proyección 2027–2028» con **Abrir 2027–2028** |

**Se retiran:** «Nueva proyección», «Copiar», el selector, «Cerrar», «Archivar» y «Eliminar».

**Pestañas:** como hoy, sobre la viva. En **E2**, Por línea suma el chip «Cambió desde nov-26» (antes y después al pasar el cursor) y, en el detalle de la fila, la sección **Historial** (cambios y vigente en las fotos) con **Deshacer** en el último cambio deshacible.

**Con una foto abierta:** banda gris «Foto de nov-26 · solo lectura» con **Volver a la viva**; sin controles de decisión.

**Comprador:** sin acceso (decisión 113).

### 4.2 Fotos (`/planificacion/proyeccion/fotos`; mismo rol)

Tabla con nombre, tipo, mes de referencia, datos hasta, tomada (cuándo y por quién, o «Automática»), total 2026, total 2027 y Δ frente a la viva. Javier ve **cuatro tipos**: «Mensual» (incluye la cerrada del 7-nov, con su nota), «Guardada a mano», «Aprobación de dirección» y «Cierre de año». Acciones: **Abrir** (solo lectura) y, en **E2**, **Comparar con la viva** y **Comparar dos fotos**. Plegado al pie, «Archivo anterior», con las archivadas de antes.

**Comparar (E2):** nivel de Total a Fila con clic para bajar, «Solo lo que cambió», columnas A, B, Δ u y Δ %, serie de doce meses al elegir un nodo y **Descargar Excel**.

### 4.3 Historial (E2; panel lateral)

Lista de eventos con filtro, del más nuevo al más viejo, por ejemplo: «hoy 20:12 · Javier · decisión · DENIM HO × RECONOCIDO 2027: 4 300 → 4 650» o «3-dic · Automática · Foto de nov-26». **Deshacer** en los deshacibles, con vista previa de lo restaurable y lo no restaurable con su motivo. **Ir a su deshacer** en los lotes. En los no deshacibles, una frase del porqué.

### 4.4 Flujo mensual, Huecos y Compras

- **Línea de origen**, siempre: «Proyección 2026–2027 · datos hasta sep-26 · actualizada hoy 20:12 · 2027 +Δ₂₇ u desde la foto de nov-26». Con enlace para admin, planner y gerente; sin enlace para el comprador.
- **Con la foto en uso** (cálculo en curso o incompleto): banda ámbar «La proyección se está recalculando: ves la foto de nov-26».
- **Meses que no suman** (barato): banda roja para admin, planner y gerente. El comprador ve «Planificación tiene pendientes en la proyección».
- **Por fila:** insignias «Cambió» (Δ u del horizonte) y «Sin decidir»; filtro «Solo lo que cambió».
- El aviso de dirección (decisión 138) compara con la última foto aprobada.
- Las láminas sin escribir se ven en la salud de Proyección y en Inicio (ya está). En el Flujo no hacen falta.

### 4.5 «Abrir 2027–2028» (E3, modal)

Vista previa («se calcula con la venta hasta ene-27; se heredan *n* decisiones de 2027; *m* quedan bajo lo vendido; la viva actual pasa a foto “Cierre 2026–2027”; mientras tanto Compras sigue con 2026–2027»), casilla «Entiendo que Compras pasará a 2027–2028», **Abrir**, progreso y, si falla, «Compras sigue con 2026–2027» con **Reintentar**.

### 4.6 Mesa, Seguimiento, M14 e Inicio

- **Mesa:** sin selector de destino: «Escribe en: Proyección 2026–2027». Tras escribir: «Listo: el Flujo y las compras ya leen estas cifras.».
- **Seguimiento:** «Comparar contra: Foto de nov-26 (lo que Compras leía al publicarse noviembre)». «Ajustar» siempre habilitado. En E2, la columna **Plan vivo**.
- **M14:** abre la viva. El modal de aprobar dice «Se guarda una foto de estas cifras con la decisión».
- **Inicio:** una línea con la salud de la viva (admin, planner y gerente) y, en E3, la barra de año nuevo. M16 lee la misma viva.

---

## 5. Reglas de negocio

### 5.1 El ciclo mensual, en el lugar

| Paso | Qué pasa en la viva |
|---|---|
| 1. Se publica un mes en M5 | Al terminar, M5 llama a `asegurarFotoReferencia` para `(año de la viva, flujo_k_prima())`: copia o reutiliza. Si falla, la publicación no se revierte y la guardia la toma después. La viva no cambia. |
| 2. Seguimiento (07i) | Compara contra esa foto, confirma o ajusta. |
| 3. «Actualizar con la venta hasta *m*» (opcional, en cualquier momento) | Meses reales, propuestas de lo no decidido, B2 y reescalado de tiendas; lo decidido no cambia. Evento `avanzar_corte`. |
| 4. Mesa (07j) | «Escribir en Vector2» va directo a la viva. Evento `lote_mesa`. |
| 5. Decisiones a mano | Un evento por acto. |
| 6. Flujo | Lee la viva en cuanto sube su revisión. |

No hay paso «cerrar».

### 5.2 Fotos y viva

- **R1.** Hay a lo sumo una viva (`es_viva`), es `en_trabajo`, y hay a lo sumo una `en_trabajo` por año.
- **R2.** Una foto (`foto_motivo` no nulo) no cambia nunca: ningún `insert`, `update` ni `delete` sobre ella o sus tablas hijas pasa, salvo la copia que la crea, el `set null` de una FK a `perfiles` y la función de vuelta del paso. El humo lo prueba con cada tabla y cada operación.
- **R3.** Una foto por copia es idéntica a la viva en el instante de la copia (claves, `decidido`, `propuesto`, `origen`, `meses`, `origen_meses`, tiendas, crecimientos y parámetros) y `huella_proyeccion(foto) = foto_huella = huella_proyeccion(viva)`. Solo puede diferir `historico`.
- **R4.** Hay una sola referencia por `(año, mes)`. Pedirla dos veces devuelve la misma. Si la huella no cambió desde la última foto de la viva, no se copia (`reutilizada`). Dos pedidos simultáneos dan una sola.
- **R5.** **Copia al escribir:** tras cambiar `k'`, la primera escritura en la viva encuentra su referencia ya tomada. Consecuencia que se prueba: la referencia de `(año, k')` es el estado de la viva en el instante en que `k'` pasó a ser el último mes publicado.
- **R6.** Si la referencia de `k'` no existe, la viva no cambió desde entonces (R5) y los lectores la usan como tal (`es_la_viva`).
- **R7.** Ni la viva ni las fotos se eliminan. `cerrar` y `archivar` responden `410` **solo si existe la viva** (construido, decisión 373); antes del paso funcionan como siempre.
- **R8.** Cada escritura de una decisión en la viva lleva el `evento_id` de un evento de su tipo, y cada registro decidido que cambió (no `escalada`) deja exactamente una fila en `proyeccion_cambios`.
  - **Prueba estática:** todo handler de mutación bajo `src/app/api/proyeccion/` (también `ia/*`) y `src/app/api/mesa/escritura*` pasa por el servicio que inserta el evento, y todo `payloadAnioDecision` recibe `eventoId`.
  - **Humo:** un caso por camino (fila, tienda, aplicar curva, IA, lote 07g, cola larga, mesa, deshacer).
- **R9.** Un recálculo o un avance del corte no cambia ninguna decisión de las filas con `origen` en (`propuesta`,`manual`) ni ningún total de tienda, y **no genera filas en `proyeccion_cambios`**. Las filas `escalada` sí cambian (las reescala el cálculo) y quedan fuera del historial a propósito. El evento lleva el Δ por año.
- **R10.** La revisión de una proyección en trabajo sube **una vez por transacción** que escribe en sus tablas hijas, nunca en una foto, y nunca cambia `proyecciones.updated_at`. Prueba: una tanda de la mesa con 300 `UPDATE` sube la revisión en 1, y el `PATCH` condicional por `updated_at` sigue funcionando después de una decisión.
- **R11.** `calcular` y `avanzar-corte` piden la foto de referencia **antes** de poner `calculando_desde`, ponen `calculo_incompleto = true` **justo antes de la primera escritura** (construido, decisión 375; la ficha decía «al empezar») y `false` solo si terminan bien. `avanzar-corte` mueve `hasta_periodo` en ese mismo guardado final (decisión 376).
- **R12.** Todo registro activo de la viva cumple `Σ meses = vigente` (regla 49 de M7) tras cualquier operación, también tras deshacer. El paso de los datos no toca las tablas de venta (prueba estática sobre la función).
- **R13.** Ninguna lectura elige «la que usa Compras» o «la en trabajo» por su cuenta.
  - **Prueba estática:** fuera de `src/lib/proyeccion/viva.ts` y de una lista corta de archivos de visualización histórica, no aparecen `buscarCerrada`, `leerCerradaDeAnio`, `proyeccionQueUsaCompras`, `proyeccionesDestino`, ni comparaciones con `"cerrada"` (`===`, `!==`, `.eq("estado"`, `.in("estado"`). En SQL nuevo no aparece `estado = 'cerrada'` ni `estado <> 'cerrada'`.
  - **Prueba de comportamiento:** con la viva y una en preparación del año siguiente, la Mesa, sus pendientes, 07i («Ajustar»), M14, Inicio y M16 eligen la viva.
  - El inventario completo (las 164 comparaciones en 55 archivos, `===`, `!==`, `.eq`/`.in("estado"` y `estado =`/`<>` en SQL) lo lista T0 y lo clasifica en «editable» (sin cambio), «elige proyección» (al resolutor) y «solo lectura» (sin cambio).

### 5.3 Avanzar el corte

Un cálculo con el corte nuevo, sobre la viva, con los mismos prerrequisitos de hoy. **Construido (decisión 376):** todo o nada; `hasta_periodo` se escribe en el guardado final, no en un `PATCH` previo. Las filas decididas que quedan bajo lo vendido se avisan en la salud («Filas sin decidir» → `filas_bajo_vendido`) y no se rechazan. Las fijadas a mano no se mueven solas.

### 5.4 Qué lee Compras: la tensión «no comprar contra cifras a medio decidir»

| Opción | Qué lee el Flujo | A favor | En contra |
|---|---|---|---|
| **A · La viva, con sellos (default)** | La viva (decidido, o propuesta donde no hay), con «Cambió desde la foto» y «Sin decidir» | Es lo que pidió Javier; sin pasos extra | Puede verse un estado intermedio entre dos actos |
| B · La última foto; la viva se «publica» con un botón | Una foto marcada | Nunca ve trabajo a medias | Es «cerrar» con otro nombre |
| C · Valor publicado frente a valor de trabajo por registro | Dos capas | Granular | Dos verdades por fila en todo M7, la Mesa, 07g y M14 |
| D · La viva, salvo filas sin decidir, que leen la foto | Mezcla por fila | Protege de propuestas | Una fila mezcla dos estados; no cuadra con la Mensual |

**Default A**, con las protecciones que cubren los intermedios peligrosos:
- **R14.** Con cálculo en curso o incompleto, el Flujo lee la foto de referencia y lo dice. El recálculo escribe por tandas sin transacción.
- **R16.** Las escrituras de la mesa son atómicas por GML (decisión 189). Una escritura de varias tandas a medias se ve como hoy («escrita a medias»).

Lo que bloqueaba el cierre pasa a **salud** (§3.2) y no frena a Compras. (R15, el interruptor, se retiró en la revisión: menos piezas y la foto de referencia siempre está para comparar.)

### 5.5 Historial y deshacer (E2; las tablas capturan desde E1)

- **R17.** **Deshacibles:** `decision`, `ia` y `decision_tienda` y su propio `deshacer` (rehacer). **Ajustada en §12.4 (2026-12-09):** la condición «no cambió después» es de estado, no `evento_id = X` (decisión 425), y se aplica por unidades en una función SQL atómica (decisiones 426 y 427).
  - Para `decision` e `ia`: por cada cambio del evento, `update … set (antes) where id = $registro and evento_id = $evento and activo and coalesce(antes.decidido, propuesto) >= vendido`. **La condición va en el `WHERE`**: lo que no cumple queda como no restaurable, con su motivo (`cambiado_despues`, `inactivo`, `bajo_vendido`). Los `meses` se rehacen con `aplicarDecision`, y B2 cuando corresponde.
  - Para `decision_tienda`: se restaura **solo el total de la tienda** (con la misma condición sobre `proyeccion_tiendas.evento_id`) y sus filas se reescalan como en un `PUT` de tienda. Las escaladas nunca se restauran una por una.
- **R18.** El deshacer es un evento (`deshace_evento_id`) y se deshace una sola vez. Deshacerlo es rehacer.
- **R19.** No se deshacen `recalcular`, `avanzar_corte`, `aplicar_curva`, `parametros`, `foto`, `cambio_de_anio` ni `paso_a_viva`. Los `lote_*` se deshacen con el deshacer de su módulo (decisiones 207 a 210).
- **R20.** El historial de una fila lista sus cambios y su vigente en las fotos; nunca recalcula.

### 5.6 Cambio de año (E3; 2026–2027 → 2027–2028)

**No se extiende la viva con un tercer año.** M7, la Mesa, M14 y el contrato de M8 están hechos para dos. **Se pasa la posta:**
1. Se ofrece cuando `k'` está en `Y+1` (con enero de 2027 publicado): `crearProyeccion` toma el año del último mes cerrado. Hasta entonces el Flujo de enero lee la viva 2026–2027 con `cubre = "siguiente"`, como hoy.
2. **Abrir 2027–2028** crea la `en_trabajo` del año nuevo (`es_viva = false`) y la calcula con `hasta_periodo = k'`. El «plan anterior» (I4 de M7, `leerCerradaDeAnio(anio − 1)`, `servicio.ts:735`) pasa a leer la viva de `anio − 1` y, después del pase, su foto `cierre_anio`.
3. **Herencia:** las decisiones de 2027 de la saliente (registros de base y de tienda no escalados, y totales de tienda) se copian al año 2027 de la nueva por `clave`, con firma y nota. `copiar_de` se amplía a «año siguiente → año en curso», `copiada_de_id` = la saliente (la decisión 212 sigue valiendo). Las claves de `M(2027)` coinciden porque `bloquesDeAnio` depende solo del año y de M4. Lo que queda bajo lo vendido en enero se avisa. La herencia anota la **revisión de la saliente** que copió.
4. `pasar_viva`, en una transacción:
   - rechaza con **`PV005 viva_cambio`** si la revisión de la saliente cambió desde la herencia: alguien decidió en el medio, y se repite la herencia;
   - la saliente → `archivada` + `cierre_anio` (con su histórico) y sin `es_viva`;
   - la nueva → `es_viva`;
   - toma la referencia `(2027, k')` de la nueva, su estado de partida.

   La referencia `(2026, ene-27)` de la saliente ya existe (la tomó la publicación de enero) y sirve a 07i para el cierre de 2026. Si el cálculo falla, la en trabajo se retira y nada cambia para Compras.
5. **R21.** Tras el pase hay una viva, del año nuevo; la saliente es foto `cierre_anio`; cada decisión de 2027 de la saliente está en la nueva con el mismo `decidido` o se lista como no heredada con su motivo.

**Fecha límite:** E3 tiene que estar publicada **antes de que se publique enero de 2027** (previsiblemente a mediados de febrero). **Construida el 2026-12-08 como `0.29.0 · M7 q`, antes de la fecha**; la `0056` se aplicó en Vector2 el 2026-12-09.

### 5.7 Efectos en otros módulos

| Módulo | Efecto |
|---|---|
| **Flujo, Huecos y Compras (M8)** | Leen la viva por el resolutor; sellos de §4.4; fórmulas sin cambios. |
| **Mesa (07j), escritura** | Destino único, la viva. `aplicar_decision_mesa` solo suma `evento_id`. «Deriva» muestra cualquier cambio a mano posterior. |
| **Mesa, aviso «aprobadas sin escribir»** | Sale de Cerrar y Archivar y va a la salud de Proyección («Láminas sin escribir») y a Inicio (ya está). |
| **Mesa, `mesa_copiada` y adoptables** | Solo reaparecen tras el cambio de año. |
| **07g, cola larga, IA** | Sin cambio de reglas; cada acto inserta su evento. |
| **Seguimiento (07i)** | Referencia = la foto de `(año, k')`; ventana sin cambio de regla; revisiones atadas a fotos; «Ajustar» siempre tiene destino; «Plan vivo» en E2. |
| **M14** | Abre la viva; aprobar en una sola función con `foto_id`; el `check` de `estado_proyeccion` no cambia; «Bloqueos» = la salud. |
| **M12, M13, M15** | Leen la viva por el resolutor. El candidato de M12 se mueve cuando la viva cambia (riesgo 6). |
| **M16 (ficha 16)** | Lee la viva por el resolutor. **Su caché por `(proyeccion_id, updated_at)` no ve las decisiones** (no tocan `updated_at`): tiene que usar `proyeccion_revision.revision`. Nota para la ficha 16; no se edita aquí. |
| **Crecimientos (06d) y factores (06e)** | Aprobar o confirmar marca la viva desactualizada, como hoy; lo que impedía cerrar pasa al chip «Crecimientos o factor sin aprobar». |

### 5.8 Caché del Flujo

- `flujo_huella_base()` añade `proyeccion_compras` (§2.7). `ClavesCache.cerradas` pasa a `proyeccion` (sha de ese bloque).
- **R22.** La huella del cálculo cambia si cambia algo que el Flujo lee: una transacción que escribió en la viva (revisión), el inicio o el fin de un cálculo, una referencia nueva. Una foto manual, una aprobación o una referencia reutilizada no la cambian.
- La foto de referencia (para el sello «Cambió») se cachea por id, **sin caducidad**.
- `planHorizonte` recibe el año de la viva.
- **`VERSION_METODO_FLUJO` sube de 5 a 6**: cambian la fuente de la demanda y la forma del resultado (`proyeccion`, `cambio_vs_foto_u`, `sin_decidir`). *Choque anotado:* 08h T1 a T3 también la sube; la que cierre después toma la siguiente.

### 5.9 Roles y permisos

| Acción | admin | planner | gerente | comprador |
|---|---|---|---|---|
| Ver Proyección, Fotos, Historial y Comparar | ✓ | ✓ | ✓ | — (113) |
| Decidir, avanzar el corte, recalcular, guardar foto, deshacer (también lo de otra persona, como la 208) | ✓ | ✓ | ✓ | — |
| Abrir el año nuevo | ✓ | ✓ | ✓ | — |
| Aprobar en dirección | ✓ | — | — (280) | — |
| Origen de la demanda en Flujo, Huecos y Compras | ✓ con enlaces | ✓ con enlaces | ✓ con enlaces | ✓ sin enlaces |
| Invocar `pasar_a_proyeccion_viva` y su vuelta | coordinador, con el «sí» de Javier (no hay ruta) | | | |

---

## 6. Criterios de aceptación / hito de prueba

Caso sintético `tests/viva.fixture.ts` (cifras inventadas): viva 2026–2027 con 6 filas base, una tienda nueva con filas escaladas y una apertura; dos cargas publicadas el mismo día; una cerrada anterior; una en preparación de 2027–2028 para E3.

**QA de E1** (apta el 2026-12-08, con el hallazgo de `calculo_incompleto` corregido en `c3cfcbe`):
- [x] R1 a R16 y R22 con su prueba (R7 en su forma construida, decisión 373). Humo de `07K1` (`scripts/humo-0055.sql`) en dos pasadas, detrás de la `0054`.
- [x] Paso y vuelta en el humo: precondiciones (también la huella de T0) que fallan sin cambiar nada; poscondiciones; `revertir_paso_a_viva` deja todo como antes y se niega con `RV001` cuando corresponde.
- [x] Foto: misma huella; dos meses publicados juntos comparten una foto; dos pedidos simultáneos dan una; `tomando_foto` vuelve a `'0'` (una escritura posterior en la misma transacción pasa la guardia).
- [x] Guardia: con `k'` nuevo y sin referencia, el primer `PUT` deja primero la foto con el valor anterior.
- [x] Revisión: 300 `UPDATE` en una transacción suben 1; `proyecciones.updated_at` no cambia con una decisión; el `PATCH` condicional sigue funcionando.
- [x] Recálculo: no deja filas en `proyeccion_cambios`, aunque reescale las tiendas.
- [x] Cálculo cortado a mitad: el Flujo lee la foto hasta un cálculo completo.
- [x] M14: aprobar crea foto y aprobación en una transacción; con la huella cambiada no queda ninguna de las dos; aprobar dos veces sin cambios reutiliza la foto.
- [x] Mesa, 07i, M14 e Inicio eligen la viva aunque exista una en preparación (R13). M16 no está construida: lo prueba su ficha.

**QA de E2:** R17 a R20, también el deshacer de una decisión de tienda (restaura el total y reescala) y los no restaurables por motivo. Comparar suma lo guardado. **Forma construible (2026-12-09):** R17 a R20 reescritas y R23 a R33 en §12.6; humo `humo-0057` e integración con dos conexiones (§12.2.2).

**QA de E3** (apta el 2026-12-08; un hallazgo importante y cinco menores, corregidos en `7b2ea3b`): herencia por clave, `PV005` con una decisión entre herencia y pase, referencia de la nueva tomada en el pase, I4 desde la `cierre_anio`, fallo inyectado sin efecto. Además: el lote cruzado con el pase sin interbloqueo (integración con dos conexiones), un solo reintento, reutilización de la vista previa y la en preparación de solo lectura.

**Hito con Javier (E1):** pendiente (sección AH del checklist; los pasos 2 a 9 solo después del paso autorizado).
1. Revisar el reporte de T0 y autorizar el paso.
2. Proyección: una sola proyección, sin selector; dice que Compras la lee; los chips muestran lo que antes estaba detrás de «Cerrar».
3. Flujo: la línea de origen; 2026 en V₂₆ u y 2027 en V₂₇ u; sello «Cambió» en las filas movidas.
4. Cambiar una fila → el Flujo la refleja en la siguiente carga.
5. «Actualizar con la venta hasta nov-26».
6. «Guardar foto» → aparece en Fotos y se abre en solo lectura.
7. Seguimiento contra la foto de nov-26; «Ajustar» abre la viva.
8. Mesa: el destino es la viva (escribir una lámina, solo con autorización, como manda 07j).
9. M14: aprobar crea «Aprobación de dirección» en Fotos.

**Hito E2:** Historial, Deshacer y Rehacer de una decisión, Comparar con la viva hasta Fila y Excel, Plan vivo. **Hito E3:** abrir el año en el entorno de prueba con una carga de enero inventada, antes de la real. Pendiente: sección **AI** del checklist. Necesita el entorno de pruebas aparte de producción (N5 de `docs/pruebas/plan-integral.md`, decisión de Javier pendiente) y una fecha de febrero de 2027 o posterior, porque Venta y stock solo publica meses terminados y `k'` solo cuenta meses anteriores al de hoy: la ventana es del 1 de febrero a la publicación real.

---

## 7. Fuera de alcance

- Escenarios aislados («¿y si…?») sin tocar Compras: fotos y deshacer cubren lo urgente.
- «Traer de una foto» (devolver a la viva las decisiones de una foto para un GML o una lámina).
- Un tercer año; abrir el año nuevo con `k'` en diciembre.
- Cron o tareas programadas.
- Editar, renombrar o eliminar fotos.
- Reparar la cerrada anterior a la 149 (P7 de 07i).
- «Crear láminas desde Vector2» en producción, el rediseño de M14 y la construcción de M16.

---

## 8. Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| 1 | Compras compra contra un estado intermedio | R14, R16, sellos, chips de salud y la foto del mes para comparar |
| 2 | El día del paso, el Flujo sube +Δ₂₆ u en 2026 y +Δ₂₇ u en 2027 | Reporte de T0 y «sí» de Javier; el sello «Cambió» muestra dónde; vuelta atrás con una función probada |
| 3 | Una lectura sigue eligiendo «la cerrada» o «la en trabajo más reciente» | Resolutor único y R13 (estática y de comportamiento) |
| 4 | Un camino de escritura sin evento o sin foto previa | Guardia y revisión en triggers; R8 estática y humo por camino |
| 5 | Peso de las fotos (8 a 10 MB cada una; la base tiene 358 MB) | Reutilización por huella, sin `historico` salvo que T0 muestre que pesa poco, unas 10 por año |
| 6 | M12 marca sus repartos como cambiados más seguido | Se acepta; si molesta, M12 lee la foto del mes (decisión aparte) |
| 7 | La copia de la guardia cae dentro de un `PUT` corto | Casi siempre la toma M5; `calcular` y `avanzar-corte` la piden antes |
| 8 | Contención por la revisión | Tabla aparte, una subida por transacción; integración con dos conexiones |
| 9 | Entre la publicación de enero y «Abrir 2027–2028», horizonte corto | Igual que hoy; E3 antes de la fecha límite y barra de aviso |
| 10 | Javier sigue decidiendo entre T0 y el paso | La función compara la huella y los totales de T0 y se niega si cambiaron |
| 11 | M16 cachea por `updated_at` y no vería las decisiones | Nota en §5.7 para la ficha 16: usar `proyeccion_revision` |

---

## 9. Entregas, tandas y reparto

| Entrega | Contenido |
|---|---|
| **E1 · La viva** | `07K1` completa (también las tablas y triggers del historial, que capturan desde el primer día); el resolutor y todos los lectores; fotos mensual, manual y de aprobación (con reutilización); la salud (cinco chips; barata en el Flujo); avanzar el corte; la Mesa, 07i y M14 con su destino o referencia; sellos del Flujo; retiro de cerrar, archivar y crear; `VERSION_METODO_FLUJO` 6; el paso y su vuelta |
| **E2 · Historial y comparar** | Pantallas y rutas de Historial, Deshacer y Rehacer, Comparar y Excel, chip «Cambió» en Por línea, «Plan vivo» en 07i. **Plan de construcción en §12** (2026-12-09, ajustado con el `arquitecto-revisor`): en dos entregas (decisión 436). **E2a · `0.31.0 · M7 r`**, sin migración: Historial de solo lectura, Comparar, chip y Plan vivo (tareas A0 a A9, hito AK). **E2b · `0.32.0 · M7 s`**: migración `07K2` con `deshacer_evento_proyeccion`, Deshacer y Rehacer (tareas B0 a B7, hito AM). §12.7 |
| **E3 · Cambio de año** | Herencia, `pasar_viva`, modal y barras. **Publicada antes de que se publique enero de 2027**; puede ir antes que E2. **Construida como `0.29.0 · M7 q` (2026-12-08)**, antes que E2; migración `0056` aplicada en Vector2 el 2026-12-09; commits `5808cb6` (T1), `4144dca` (T2), `811adcc` (T2') y `7b2ea3b` (QA y seguridad) |

| Tanda | Agente | Qué |
|---|---|---|
| **T0** (lectura, sin código) | coordinador | Consultas de solo lectura: estados y conteos; salud de la en trabajo; comparativo cerrada frente a en trabajo por género × mundo y año, con **las huellas y los totales** que serán la precondición del paso; peso de una proyección con y sin `historico`; revisiones y aprobaciones que citan cada una; **el inventario de las comparaciones de estado** clasificado (R13); caminos que escriben en archivadas, si los hay. Se lo muestra a Javier |
| **T1** | `datos` (opus) | `07K1` con humo e integración (dos conexiones para la guardia y la revisión; ida y vuelta del paso) y el registro de migraciones del PLAN |
| **T2 / T2'** | `backend` y `frontend` (opus), en paralelo sobre los tipos de §3 | Lo de la entrega |
| **T3** | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) → `documentador` | Puerta QA; auditoría (guards nuevos, comprador sin detalle, inmutabilidad, funciones sin ruta); informe; PLAN, DECISIONES, CHANGELOG, checklist, `APP_VERSION` |
| **Publicación de E1** | coordinador con Javier | `07K1` → código → T0 actualizado → `pasar_a_proyeccion_viva` con el «sí» → verificación |

---

## 10. Decisiones

### 10.1 Propuestas nuevas (provisionales, 334 a 348)

- **334 · Una sola proyección viva:** la `en_trabajo` marcada `es_viva` (fuera del cambio de año, la única en trabajo). La leen todos los módulos por un único resolutor. Se acaban copiar, cerrar y archivar en el trabajo diario. *Descartado:* estados nuevos `viva` y `foto` (primera versión de la ficha); publicar con un botón.
- **335 · Una foto es una `archivada` con `foto_motivo`**, inmutable por trigger. Se copia en una sola sentencia, sin `historico` salvo que T0 muestre que pesa poco. Cinco motivos en la base y cuatro tipos en pantalla.
- **336 · Una referencia por `(año, mes)` en `proyeccion_fotos_referencia`**, que reutiliza la última foto si la huella no cambió. M5 la pide para `flujo_k_prima()` y la guardia la toma antes de la primera escritura.
- **337 · El Flujo lee la viva con sellos**, y la foto de referencia mientras hay un cálculo en curso o incompleto. Sin interruptor.
- **338 · Lo que bloqueaba el cierre pasa a salud** (cinco chips; con las reglas de M7, decisión 141). No bloquea. El Flujo calcula solo lo barato.
- **339 · La revisión vive en `proyeccion_revision`** y sube una vez por transacción y proyección (triggers por fila con bandera local, sin tablas de transición). Nunca toca `proyecciones.updated_at`.
- **340 · Historial:** `proyeccion_eventos` y `proyeccion_cambios` (por trigger, sin las escaladas), con `evento_id` en los registros decididos y FK `no action`. Tipo de evento `ia`.
- **341 · Deshacer por evento** para `decision`, `ia` y `decision_tienda` (esta restaura el total y reescala), con la condición en el `WHERE` y los no restaurables con su motivo. No se deshacen ni el recálculo, ni el avance del corte, ni aplicar curva, ni los parámetros, ni las fotos. Los lotes, con su propio deshacer.
- **342 · «Actualizar con la venta hasta *m*»** avanza el corte de la viva y recalcula, con evento, sin tocar decisiones.
- **343 · Cambio de año por posta:** herencia de `Y+1` por clave; `pasar_viva` con `PV005` y la referencia de la nueva en la misma transacción. Fecha límite: antes de publicar enero de 2027.
- **344 · El Seguimiento compara contra la referencia del mes**; las revisiones se atan a fotos; «Ajustar» siempre tiene destino; «Plan vivo» en E2.
- **345 · La aprobación de dirección se registra sobre la viva con `foto_id`, en una sola función** (`aprobar_direccion_con_foto`). Sin fotos huérfanas y sin tocar el `check` de `estado_proyeccion`.
- **346 · La Mesa escribe solo en la viva**; el aviso de láminas sin escribir va a la salud y a Inicio.
- **347 · El paso de los datos es una función creada en `07K1`** (`pasar_a_proyeccion_viva`), invocada con la huella y los totales que Javier vio en T0, con su vuelta probada (`revertir_paso_a_viva`). La en trabajo pasa a viva sin recalcular y la cerrada del 7-nov, a referencia de nov-26.
- **348 · Una sola migración `07K1`** (la siguiente libre: la `0055`), `VERSION_METODO_FLUJO` 6 y tres entregas (E1, E2, E3).

### 10.2 Decisiones registradas que esta ficha cambia

| Decisión | Qué decía | Qué pasa | Por qué |
|---|---|---|---|
| **M7, 2026-10-15** («la proyección cerrada, una sola por año, es el único insumo de volumen de M8») | Compras lee una cerrada | Compras lee la viva (334, 337) | Pedido de Javier |
| **M7, 2026-10-15** (Paso 7 «Cerrar» de la ficha 07; una cerrada «se copia para seguir» y «nunca se vuelve a repartir») | `en_trabajo → cerrada → archivada` | Una viva en trabajo y fotos archivadas. Lo que no se vuelve a repartir es la foto (335) | El ciclo de copias no es su dinámica |
| **06d, 2026-10-27** (el cierre exige crecimientos aprobados, sin excepción); **66** y **67** en su parte «no se cierra»; **149** en su parte de cierre | Bloqueos del cierre | Salud crítica que no bloquea; la invariante de la 149 sigue en cada escritura (338) | No hay cierre |
| **69** (la cerrada de método 4 sigue sirviendo con aviso) | Sobre cerradas | Lo mismo sobre la viva (`metodo_viejo`) | Mismo sentido |
| **138**, **141** y **142** | Aprobación y bloqueos sobre la cerrada o la en trabajo; el tablero abre la que usa Compras | Aprobación sobre la viva con `foto_id`; bloqueos = salud de la viva; el tablero abre la viva (345, 338) | Lo aprobado tiene que quedar fijo aunque la viva cambie |
| **174** y **177** | Referencia = la cerrada; «Ajustar» exige una en trabajo | Referencia = la foto del mes; «Ajustar» siempre tiene destino (344) | La misma referencia fija, sin cerrar |
| **212** y **213**, y la frase de 07j §5.7 «el flujo cambia al cerrar» | Copias del día a día; aviso en Cerrar y Archivar | `mesa_copiada` solo tras el cambio de año; aviso en la salud e Inicio; destino único (346) | Sin cierre ni copias |
| **Tope de proyecciones en trabajo por año** (M7) | Varias por año | Una por año, y la viva es una sola (334) | Una sola viva |

**Ya no se pide** extender la decisión 278 (`DROP` de un `check`): con el modelo adoptado no se toca ningún `check`. La **137** no cambia: es la que hace que una foto y su viva se reconozcan iguales.

---

## 11. Preguntas para Javier (cortas, con su default; se construye con él si no dice otra cosa)

1. **P1 · ¿Compras ve tus cambios al instante?** Default: **sí**.
2. **P2 · ¿Una foto automática por mes publicado, sin repetirla si nada cambió?** Default: **sí**.
3. **P3 · ¿Las fotos guardan el histórico de venta de cada fila?** Default: **no**, salvo que pese poco (lo mide T0).
4. **P4 · Año nuevo: ¿un clic con enero publicado, heredando lo decidido de 2027?** Default: **sí**.
5. **P5 · ¿Las filas sin decidir alimentan Compras con su propuesta, marcadas «Sin decidir»?** Default: **sí**.
6. **P6 · ¿El paso deja la «(seguimiento sep)» como viva, tal como la viste en el reporte, y la cerrada del 7-nov como foto?** Default: **sí**; avanzar a nov-26 lo haces tú con el botón.

**Preguntas de E2** (2026-12-09, ajustadas el mismo día con la segunda opinión del `arquitecto-revisor`; P1 a P6 no tocan E2 y siguen con sus defaults). Se construye con el default mientras no contestes; entre paréntesis, la entrega a la que afecta. **[cambia el diseño]** = si la respuesta no es el default, hay que rehacer parte de §12 antes de construir.

7. **P7 · Al deshacer, ¿la cifra que vuelve conserva el nombre de quien la había decidido?** Default: **sí**; quien deshizo queda en el historial. **La fecha que queda es la del deshacer, y es la única posible:** el historial (`proyeccion_cambios.antes`) guarda quién decidió pero no cuándo (`decidido_at`), así que la fecha original no se puede reponer. Si esa persona ya no tiene usuario, vuelve solo su nombre. Si prefieres que firme quien deshace, es un cambio de una línea. (E2b)
8. **P8 · ¿Se puede deshacer una decisión vieja, de hace semanas, si nadie tocó después esas filas?** Default: **sí, sin límite de tiempo**; si alguien las tocó, se dice quién y cuándo y no se restauran. (E2b)
9. **P9 · ¿Comparar deja cruzar años, por ejemplo «Cierre 2026–2027» contra la viva 2027–2028, en el año que comparten (2027)?** Default: **sí**, solo en el año común. (E2a)
10. **P10 · «Plan vivo» en Seguimiento, ¿el plan del año entero o solo el de los meses de la ventana?** Default: **el año entero**, al lado de «Plan anual» (cambia una suma, no el diseño). (E2a)
11. **P11 · ¿Hace falta deshacer también un cambio de rampa de una tienda?** Default: **no**; se corrige a mano en Tiendas. **Lo que sí entra, sin migración (E2a):** cada decisión de tienda guarda en su evento la rampa de antes y la de después (`resumen.rampa_antes`, `resumen.rampa_despues`) y el Historial las muestra, así sabes a qué rampa volver si la corriges a mano. **[cambia el diseño]** si la respuesta es sí: habría que restaurar la rampa y las unidades maduras de la tienda en la unidad de deshacer (E2b).
12. **P12 · ¿Deshacer un lote (aprobación en bloque, cola larga, mesa) directamente desde el Historial?** Default: **no**: el Historial lleva a su propio deshacer (decisiones 207 a 210). **Lo que sí entra (E2a):** «Ir a su deshacer» abre **ese lote** (su id va en la dirección), no solo la lista de lotes. **[cambia el diseño]** si la respuesta es sí: unificar los tres deshaceres de lote con el de E2.
13. **P13 · ¿Un enlace «Ver qué cambió desde lo aprobado» en Aprobación de dirección, que abra Comparar?** Default: **sí** (solo el enlace; M14 no cambia). (E2a)

---

## 12. Plan de construcción de E2 (2026-12-09, contra el árbol de `main` 4d6d7f2, `0.30.0 · UX 3`; ajustado el mismo día con la segunda opinión del `arquitecto-revisor`)

> Escrito por el `arquitecto` antes de construir, leyendo el código de E1 y E3 tal como está publicado (no lo que se suponía en §3 a §5), y ajustado con la revisión independiente del `arquitecto-revisor` (§12.0). Donde este plan y las secciones anteriores no coinciden, **manda este plan**. **E2 se construye y se publica en dos entregas** (decisión 436):
>
> - **E2a · `0.31.0 · M7 r`, sin migración (hecha el 2026-12-09; desvíos en «Cambios respecto a la especificación (E2a)», al principio de la ficha):** Historial de solo lectura (lista de eventos, historial de fila, «Ir a su deshacer» de los lotes), Comparar (página, Excel, acciones de Fotos, enlace de M14), chip «Cambió desde…» en Por línea y columna «Plan vivo» en Seguimiento. Hito: sección **AK** de `docs/pruebas/cowork-checklist.md`.
> - **E2b · `0.32.0 · M7 s`, con la migración `07K2`** (la siguiente libre al cerrar; hoy, la **`0057`**; §12.2): la función atómica `deshacer_evento_proyeccion`, la ruta de Deshacer, el modal Deshacer/Rehacer y los botones en el Historial y en el detalle de fila. Hito: sección **AM** (la **AL** está reservada por UX 5).
>
> Las decisiones nuevas son la **425 a la 439** (§12.10), provisionales hasta construir (la 440 a la 450 son de UX 5; si hicieran falta más, desde la 451). El `documentador` escribe las secciones del checklist en la tarea final de cada entrega; aquí solo se referencian.

### 12.0 Ajustes tras la segunda opinión (2026-12-09)

Cada punto del revisor se verificó contra el código antes de incorporarlo. En la columna «Entrega», «(hecha)» marca lo construido en la E2a (`0.31.0 · M7 r`, 2026-12-09). Ninguno se rechaza; dos se precisan (I5 e I6) porque la evidencia pide una forma algo distinta de la propuesta.

| Punto | Qué se verificó | Qué cambia en este plan | Entrega |
|---|---|---|---|
| **B1** | El trigger `historial_cambios` solo mira `decidido`, `origen`, `nota` y `crecimiento_pct` (`0055`, sección 10); `aplicarCurva` (`servicio-edicion.ts`, 07k R8) reescribe `meses` y `curva_origen_usada` sin cambiar la decisión; las tres funciones hermanas comparan `calculado_at` bajo candado (LP003, DC003 y MD003 en la `0055`) | **Toda pieza** del payload lleva `esperado.updated_at` (también las que se restauran), y la función compara bajo candado `calculado_at` y `hasta_periodo` de la proyección con los leídos al planificar. Cualquier diferencia → `DE006` (§12.2.1, pasos 4 y 7) | E2b |
| **I1** | El cálculo reescribe las escaladas con `payloadAnioEscalada` (`persistencia.ts`) y `tg_proyeccion_cambios` no registra un cambio si ni antes ni después es `propuesta` o `manual` (`0055`) | Si `despues.origen` no es `manual` ni `propuesta` (escalada o sin decidir), «sigue como lo dejó el evento» compara solo `origen`, `nota` y `crecimiento_pct`, más la regla de «sin cambio posterior de otro evento» (§12.4.3, punto 2; paso 7 de la función) | E2b |
| **I2** | `restaurarDecision` (`decision.ts`) solo trata filas base y no toca `crecimiento_pct`; `restaurarDecisionTienda` existe en `src/lib/mesa/servicio-escribir.ts`; `moverTotalTienda` (`decision.ts`) es el camino de «solo se mueve lo modificado» (07b) | Restaurar usa esas dos funciones, no `aplicarDecision` + reponer origen. `restaurarDecisionTienda` se **muda a `decision.ts`** sin cambios (la mesa la importa desde ahí) y las dos aceptan `crecimiento_pct` opcional (con él, en `Y+1` rehacen la propuesta como hace `aplicarDecision`). Una unidad que viene de un «mover» se deshace con `moverTotalTienda` al total de antes, sin reescalar a las demás (§12.4.2 y §12.4.4) | E2b |
| **I3** | El `evento.id` lo generaba el servidor en cada petición: un reintento de red llevaría otro id y recibiría `409 ya_deshecho` aunque el primero escribió | La huella del plan se guarda en `resumen.huella` del deshacer. Si el evento ya está deshecho **por el mismo perfil con la misma huella**, la respuesta es `201` con `repetida: true` (en la ruta antes de planificar y en la función, también tras el índice único). El id del evento lo pone la base (§12.2.1, pasos 5 y 9; §12.4.5) | E2b |
| **I4** | Los `lote_*` tienen miles de cambios por evento (1 840 en §2.10); sin `leerTodo` PostgREST corta en 1 000 filas | En la lista, los lotes y los deshacer de lote toman `cambios` de su `resumen` y `delta_por_anio = null` («se ve en su lote»); el resto suma con `leerTodo` y columnas mínimas. Si la medición de E2a pasa de 300 ms, la función `stable` de agregado y el índice van en la `07K2` de E2b (§12.3.2, §12.2.3) | E2a (hecha) |
| **I5** | `proyeccion_filas` no guarda nombres; `gml_id`, `equivalencia_id` y `agrupacion_marca_id` tienen FK `on delete restrict` (`0018`), así que su nombre siempre existe aunque el nodo esté inactivo | Comparar arma el árbol con **todos** los nodos que aparecen en A o en B, activos o no («(inactiva)» al lado del nombre), y suma en un grupo **«Fuera del árbol de hoy»** lo que no tenga padre en el catálogo de hoy (defensivo: con las FK no debería pasar). R28 suma el caso de una GML inactiva en una foto vieja. *Precisión:* no hace falta «nombre guardado»: la FK lo garantiza (§12.3.5) | E2a (hecha) |
| **I6** | `propagarTienda` reescribe todas las filas de la tienda en los años que toca (`servicio-edicion.ts`); `escalarTienda` admite `Σ fijadas > D` con el aviso `fijadas_exceden` (regla 23 de 07), así que «Σ fijadas ≤ D» no es un invariante general (solo lo es en el «mover» de 07b, D3) | La unidad de tienda lleva **todos los registros activos de la tienda en los años tocados**, cada uno con `esperado.updated_at`; se admite `set` vacío (solo bloquea y compara). La poscondición SQL por `(tienda, año)` tocado no es «Σ fijadas ≤ D» sino **el estado final que calculó el plan** (total decidido, Σ fijadas y Σ vigente), que es más estricta; en la forma «mover» se exige además `Σ fijadas ≤ D` (D3). Nuevo `DE009` (§12.2.1, pasos 7 y 11) | E2b |
| **M1** | La guardia es un trigger `before` por fila: Postgres bloquea la fila antes de dispararlo, y la guardia toma `proyeccion_revision` en la primera fila de la sentencia. Una sentencia de TypeScript de varias filas puede tener la primera fila y la revisión y esperar una fila que tiene la función, mientras la función espera la revisión en su pasada 2 | Prueba nueva «deshacer frente a `decidirTienda` sobre la misma tienda» en la integración. Tomar la revisión antes en la función **no** lo arregla (la sentencia de TypeScript bloquea su primera fila antes de pedir la revisión). Si se reproduce, se documenta como riesgo compartido con lotes y mesa (que tienen la misma forma) y el deshacer responde `409 operacion_cruzada` (§12.4.6, §12.8) | E2b |
| **M2** | `proyeccion_cambios.created_at` es `now()` (inicio de la transacción, `0055`) y un evento de TypeScript escribe en varias transacciones | «Cambio posterior» = cambio con `evento_id is distinct from X` y `created_at >` el del **último** cambio de X sobre ese registro. El «antes» de una pieza es el del **primer** cambio de X y el «después», el del último (§12.4.3) | E2b |
| **M3** | `decidido_por_id` tiene FK a `perfiles` `on delete set null` (`0018`); `revertir_cola_larga` ya resuelve el caso (0043, S2) | Si el autor de `antes` ya no existe, `decidido_por_id` va nulo y se conserva el nombre. El autor del deshacer se valida en la función: perfil activo admin, planner o gerente de compras, o `DE008 perfil_no_valido` (403), como MD011 (§12.2.1, pasos 2 y 8) | E2b |
| **M4** | `motivoRechazoDecision` (`reglas.ts`) no exige `≥ vendido` al volver a «sin decidir» ni al aceptar la propuesta | `bajo_vendido` solo cuando se restaura **una cifra decidida** (`antes.decidido` no nulo), contra lo vendido de hoy (§12.4.3, punto 3; paso 7 de la función) | E2b |
| **M5** | `CURSOR` de `viva.ts` acepta `[\d:.]+` en la hora (admite puntos de más) | El cursor de eventos tiene su propia expresión estricta (§12.3.2). Para no depender de cómo PostgREST combina dos `.or()`, la consulta lleva **un solo** `.or()` cuya rama es `and(or(grupo),or(cursor))` cuando hacen falta los dos; R27 lo prueba | E2a (hecha) |
| **M6** | `id\|updated_at` de una proyección no cambia si cambian sus filas; la guardia sube `proyeccion_revision` en cualquier proyección que no sea foto | Caché de Comparar: foto sin caducidad; todo lo demás (viva, archivada, cerrada) por `id\|revision\|updated_at` (§12.3.5) | E2a (hecha) |
| **M7** | Las rutas llaman a `refrescarResumen`, que cambia `proyecciones.updated_at` | R26 dice «la función no cambia `proyecciones.updated_at`» (§12.6) | E2b |
| **M8** | La prueba estática de `tests/proyeccion.cambio-de-anio.test.ts` recorre solo `src/app/api/proyeccion/proyecciones/[id]/` | R31 suma la ruta de deshacer: guard primero y `no_es_viva` (que cubre la en preparación) antes de planificar (§12.6) | E2b |
| **P7 a P13** | — | P7 reescrita (la fecha del deshacer es la única posible); P11 y P12 con default «no» y sus agregados baratos en E2a (decisiones 438 y 439); P8, P9, P10 y P13, defaults (§11) | E2a (hecha) / E2b |

**T0 en producción** queda especificado como consulta de solo lectura (§12.7, tarea A0) para que el revisor la corra.

### 12.1 Qué cambió desde que se especificó E2

| # | Qué hay hoy en el código | Consecuencia para E2 |
|---|---|---|
| 1 | **E3 está construida y publicada** (`0.29.0 · M7 q`, `0056`). Puede convivir una proyección **en preparación** del año siguiente (en trabajo, sin `es_viva`), de solo lectura para las 17 rutas de escritura (`rechazoEnPreparacion`, decisión 402). Tras el pase, la viva saliente es la foto `cierre_anio` **con todos sus eventos y cambios** (los eventos cuelgan de la proyección, que conserva su id) | Deshacer solo actúa sobre eventos **de la viva de ahora** (`409 no_es_viva` para los de una foto, de la `cierre_anio` o de la en preparación). El historial de una foto se puede **leer** (`GET …/[id]/eventos` acepta cualquier proyección), nunca deshacer. Comparar rechaza la en preparación (`409 en_preparacion`) |
| 2 | Eventos que ya existen y que la ficha no listaba como tales: `cambio_de_anio` con `resumen.accion = 'heredar'` (herencias de E3, en la nueva), `paso_a_viva`, y **`deshacer` con `lote_id` y sin `deshace_evento_id`**: así registran hoy su vuelta atrás los lotes de 07g (`revertir`), la cola larga (`revertir_cola_larga`) y la Mesa (`revertir_mesa`) | El historial muestra los `deshacer` de lote como «Deshacer de lote» con **Ir a su deshacer**; no son rehacibles desde aquí (R19). Solo un `deshacer` con `deshace_evento_id` (los que nacen en E2b) es un «Rehacer» posible |
| 3 | `TipoEvento` de `src/lib/proyeccion/viva.ts` tiene 11 tipos; la base admite 14 (`foto`, `cambio_de_anio` y `paso_a_viva` los inserta SQL). Las etiquetas de los tipos están **dentro del componente** `cabecera-viva.tsx` (`TIPO_EVENTO`) | `EventoApi.tipo` usa los 14. Las etiquetas pasan a una sola tabla pura en `viva-vista.ts`, que usan la cabecera, el panel de Historial y el detalle de fila |
| 4 | **Hallazgo (decisión 425):** `propagarTienda` (`servicio-edicion.ts`) reescribe con `payloadAnioDecision(…, actor.evento_id)` **todas** las filas de la tienda en los años que toca (también las escaladas y las fijadas que no cambiaron). El trigger `historial_cambios` no se dispara (su `when` no mira `evento_id`) y la guardia no anula el `evento_id` (la decisión no cambió). Resultado: **una decisión de tienda pisa el `evento_id` de todas las demás filas de esa tienda** | La condición `evento_id = X` de R17 **no sirve** para saber si un registro «no cambió después»: marcaría como `cambiado_despues` filas que nadie tocó. Se reemplaza por una condición de **estado** (§12.4.3). No se toca `propagarTienda` en E2 (cambiarlo movería el `evento_id` de todos los caminos de tienda y su prueba R8). T0 mide cuántos registros están en ese caso (§12.7, A0) |
| 5 | `aplicarDecision` con `origen = 'propuesta'` toma la propuesta **de hoy** (`registro.propuesto`). **Ya existen** `restaurarDecision` (`decision.ts`, filas base, 07h) y `restaurarDecisionTienda` (`src/lib/mesa/servicio-escribir.ts`, filas de tienda, 07j), que vuelven a dejar una decisión **tal cual** (cifra y `propuesta_al_decidir` de la foto) con `armarRegistro`; ninguna toca `crecimiento_pct` | Restaurar usa esas dos funciones (I2). `restaurarDecisionTienda` se muda a `decision.ts` y las dos ganan `crecimiento_pct` opcional (§12.4.4) |
| 6 | `cabecera-viva.tsx` ya muestra el último evento, los cambios desde la foto y «Guardar foto» / «Fotos». `fotos-panel.tsx` dice «Comparar es de E2». La pantalla de fotos (`/planificacion/proyeccion/fotos`) hereda el permiso del menú por prefijo (comentario de `src/lib/nav.ts`) | «Historial» y «Ver cambios» se suman a la cabecera; Comparar es la subruta `/planificacion/proyeccion/fotos/comparar`, que también hereda el permiso: **sin cambios en el menú** |
| 7 | **UX 3** (`0.30.0`): menú en bloques plegables con subtítulos en Planificación; «Quitar filtros» como único texto; el panel de Seguimiento ya usa la barra común de su tanda. **UX 4** (`0.28.2`): no queda ningún `confirm()`; las confirmaciones van por `useConfirmar` / `dialogo-confirmar.tsx` (la prueba R-14 de UX 3 lo vigila). **UX 1**: objetivos táctiles de 44 px, mensajes de red con «Reintentar», «Mostrar más» | El Deshacer abre un `Modal` del kit con la vista previa (no un `confirm()`); la lista de eventos pagina con «Mostrar más»; los errores de red, con «Reintentar». UX 5 se prepara en paralelo y toca las mismas tablas de Proyección (Matriz y Por línea): quien cierre segundo rebasa (§12.8, riesgo 10) |
| 8 | Seguimiento (07i) ya compara contra la foto de `(año, k')` o la viva (`ReferenciaSeguimientoApi.es_viva`, `foto_motivo`); su tabla define columnas con `{ clave, titulo, render }` en `tabla-nodos.tsx` | «Plan vivo» es una columna más de esa lista y dos campos aditivos por nodo (§12.3.6) |
| 9 | M14 ya compara por defecto con la foto de la última aprobación (`idComparadaDe`, `foto_id`) | E2a solo agrega el enlace **Ver qué cambió desde lo aprobado** a Comparar (§12.5.8). Ninguna regla de M14 cambia |
| 10 | E3 dejó el patrón de los cruces raros (`409 operacion_cruzada` tras 40P01/55P03) y el orden de candados **fila de `proyecciones` → hijas** de la `0056` | La función de deshacer sigue ese orden; antes de llamarla, el servidor asegura la foto de referencia (§12.4.6) |
| 11 | PLAN §5: la `0055` y la `0056` aplicadas; la siguiente libre es la `0057`; la letra `· M7 o` sigue reservada para E3a de 07j; `· M7 p` y `· M7 q` son de E1 y E3. La ficha de UX 5 reserva la sección **AL** del checklist y las decisiones **440 a 450** | E2a `0.31.0 · M7 r` sin migración; E2b `0.32.0 · M7 s` con la `07K2` (hoy la `0057`); checklist AK y AM (§12.9) |
| 12 | El `resumen` de un `decision_tienda` guarda `rampa: true/false` pero no la rampa en sí (`decidirTienda`, `servicio-edicion.ts`) | E2a agrega `rampa_antes` y `rampa_despues` al resumen (sin migración; el `check` de 16 KB sobra) para que el Historial diga a qué rampa volver (decisión 438, P11) |

**Las preguntas abiertas de §11 (P1 a P6) no tocan E2**: son de E1 y E3 y siguen con sus defaults. Las de E2 son la P7 a la P13 (§11), cada una con su default, con el que se construye mientras Javier no conteste; las marcadas **[cambia el diseño]** obligan a rehacer parte de este plan si la respuesta no es el default.

### 12.2 Migración `07K2` (E2b; la siguiente libre al cerrar; hoy, la `0057_deshacer_evento.sql`)

**E2a no lleva migración.** Sus lecturas (eventos, historial de fila, comparar, plan vivo, chip «Cambió») se resuelven en TypeScript con los índices que ya creó la `0055` (§12.2.3). **E2b lleva una, solo con una función** (y, si la medición de E2a lo pidiera, un índice y una función de lectura; §12.2.3). Lo que no se puede hacer bien sin SQL es el **deshacer**, por tres razones:

1. **El evento y la escritura tienen que ser una sola transacción.** `proyeccion_eventos_deshace_uniq` (único parcial sobre `deshace_evento_id`, de la `0055`) es lo que garantiza R18 («se deshace una sola vez»). Con el patrón de hoy (TypeScript inserta el evento y después escribe, `registrarEvento`), si la escritura fallara después del `insert`, quedaría un `deshacer` sin cambios que **bloquearía para siempre** el deshacer de ese evento (el índice no deja insertar otro y la tabla es inmutable). Para los otros tipos un evento huérfano es inofensivo; para este no.
2. **La condición tiene que comprobarse bajo candado.** Restaurar solo si el registro sigue como lo dejó el evento (§12.4.3) y nadie lo reescribió desde que se planificó exige leer y escribir con el registro bloqueado, en el orden de los demás escritores.
3. **Todo o nada.** Una unidad de tienda escribe el total, varias filas y la base del año siguiente: a medias rompería el estado de la tienda y `Σ meses = vigente` (R12).

#### 12.2.1 `deshacer_evento_proyeccion(p jsonb) returns jsonb` (nueva)

Patrón de `aplicar_decision_mesa` (0046/0053/0055): el servidor calcula con el motor de TypeScript **qué** escribir y la función lo aplica de una vez, con las comprobaciones bajo candado.

**Entrada** (la arma solo el servidor; nunca viene del navegador):

```
p = {
  evento: { proyeccion_id, deshace_evento_id, resumen jsonb (≤ 12 KB; lleva huella y unidades[].forma), nota?, perfil_id },
  esperado_proyeccion: { calculado_at, hasta_periodo },            -- leídos al planificar (B1)
  registros: [ { id (proyeccion_fila_anios.id), restaura: boolean,
                 esperado: { updated_at,                            -- SIEMPRE: el leído al planificar (B1)
                             decision?: { decidido, origen, nota, crecimiento_pct, compara_decidido: boolean } },
                                                                    -- solo si restaura: el `despues` del último cambio del evento (I1, M2)
                 set: { …columnas de la lista fija… } } ],          -- puede ser {}: solo bloquea y compara (I6)
  tiendas:   [ { id (proyeccion_tiendas.id), restaura: boolean, esperado: (igual, sin crecimiento_pct), set: { … } } ],
  finales:   [ { tienda_id, anio, forma: 'mover' | 'reescalar' | 'fila_tienda',
                 decidido: int | null, suma_fijadas: int, suma_vigente: int } ]   -- estado final por (tienda, año) tocado (I6)
}
```

El `id` del evento lo pone la base (`gen_random_uuid()`): la idempotencia va por autor y huella (paso 5), no por id (I3). `usuario_nombre` y `rol` se leen de `perfiles` (los del cuerpo se ignorarían, como en la mesa).

**Lista fija de columnas** de `set` (la de 07g/la mesa, sin `activo`, `fila_id`, `anio`, `bloque` ni ids): en registros, `vendido`, `propuesto`, `meses`, `origen_meses`, `curva_origen_usada`, `base_siguiente`, `base_normalizada`, `avisos`, `explicacion`, `metodo`, `crecimiento_pct`, `decidido`, `origen`, `propuesta_al_decidir`, `nota`, `decidido_at`, `decidido_por_id`, `decidido_por_nombre`, `decision_ia_fila_id`, `decision_lote_id`; en tiendas, `vendido`, `propuesto`, `decidido`, `origen`, `propuesta_al_decidir`, `nota`, `decidido_at`, `decidido_por_id`, `decidido_por_nombre`. Una clave fuera de la lista → `DE001`. *Construido:* los registros suman `meses_propuestos` y `curva_origen_propuesta` (QA, H1; ver «Cambios respecto a la especificación (E2b)»).

**Pasos, en este orden:**

1. Valida la forma (`DE001 payload_invalido`): ids `uuid`, `restaura` booleano, `esperado.updated_at` presente en toda pieza y `esperado.decision` presente si y solo si `restaura`; `resumen.huella` de 64 hexadecimales; a lo sumo 2 000 registros y 200 tiendas, sin ids repetidos; al menos un `restaura = true`; `finales` sin `(tienda_id, anio)` repetidos, y un `final` por cada `(tienda, año)` de las tiendas y de los registros de tienda del payload.
2. **Autor** (M3): `perfil_id` es un perfil **activo** con rol admin, planner o gerente de compras (`for key share`, como la `0043`); si no, `DE008 perfil_no_valido`.
3. **Candado de la fila:** `select … from proyecciones where id = p.evento.proyeccion_id for no key update`. Es el primer candado de tablas de proyección, como en la `0055` y la `0056`.
4. Estado, ya con el candado: la proyección es la viva (`es_viva`, `en_trabajo`, sin `foto_motivo`), si no `DE002 no_es_viva`; sin cálculo vivo (`calculando_desde` dentro de la misma ventana de 15 minutos que usan la guardia y `limiteCalculoVivo`) ni `calculo_incompleto`, si no `DE003 calculo_en_curso`; **`calculado_at` y `hasta_periodo` iguales a `esperado_proyeccion`** (`is not distinct from`), si no `DE006 datos_cambiaron` (B1; como LP003, DC003 y MD003: un cálculo o un «Avanzar el corte» que terminó entre el plan y la función).
5. El evento a deshacer (`deshace_evento_id`): existe, es de esta proyección y es deshacible por su tipo (`decision`, `ia`, `decision_tienda`, o `deshacer` **con** `deshace_evento_id`; un `decision_tienda` que cambió la rampa no lo es, con el criterio `cambioLaRampa` de la decisión 438: si el resumen trae `rampa_antes`, la rampa cambió solo si `rampa_despues` no es null; en los eventos de E1, sin esas claves, `resumen.rampa = true` cuenta como cambiada), si no `DE004 no_deshacible`. **Si ya hay un evento que lo deshace** (I3): si su `perfil_id` es el de `p` y su `resumen ->> 'huella'` es la de `p`, devuelve `{ evento_id: <el existente>, repetida: true, registros: 0, tiendas: 0 }` sin escribir; si no, `DE005 ya_deshecho`.
6. **Candados de las hijas**, en el orden de `aplicar_decision_mesa` (pasada 1): `proyeccion_fila_anios` `for update` ordenados por `(fila_id, anio)` y después `proyeccion_tiendas` `for update` por `(tienda_id, anio)`. Todas deben ser de esta proyección (registros, por su fila) y estar activas (registro y fila), si no `DE006 datos_cambiaron`.
7. **Condiciones, en el `WHERE` de la pasada 1** (cualquiera que falle → `DE006 datos_cambiaron`, y nada se escribe):
   - **Toda pieza** (B1): `updated_at = esperado.updated_at` (timestamptz exacto, el patrón MD007). Así ni «aplicar curva», ni un cálculo, ni una decisión de TypeScript que reescribió el registro sin cambiar su decisión pasan desapercibidos.
   - **`restaura = true`**, además:
     - el registro tiene al menos un cambio de **ese** evento (`proyeccion_cambios.evento_id = deshace_evento_id` y el mismo `fila_anio_id` / `proyeccion_tienda_id`);
     - su decisión de hoy es la de `esperado.decision` (`is not distinct from`): `origen`, `nota` y `crecimiento_pct` siempre, y `decidido` solo si `compara_decidido` (es decir, si `despues.origen` es `manual` o `propuesta`; con escalada o sin decidir el cálculo puede reescribir la cifra sin dejar cambio, I1);
     - **no hay ningún cambio con `evento_id is distinct from deshace_evento_id`** sobre ese registro con `created_at` **mayor** que el del **último** cambio del evento sobre él (M2; cierra el caso A → B → A y cuenta los caminos sin evento, cuyo `evento_id` es nulo);
     - si es del año en curso y `set.decidido` no es nulo (se restaura **una cifra decidida**, M4), `set.decidido ≥ vendido` de hoy (si no, también `DE006`: se vendió más mientras tanto).
8. **Firma** (M3): en cada `set` con `decidido_por_id` no nulo que ya no exista en `perfiles`, se escribe `decidido_por_id = null` conservando `decidido_por_nombre` (como `revertir_cola_larga`, 0043 S2), en lugar de un 23503.
9. Inserta el evento `deshacer` (`deshace_evento_id`, `resumen`, `nota`, firma leída de `perfiles`). Si el índice único salta (otra transacción lo deshizo en el mismo instante), se relee el que ganó y se aplica la regla del paso 5: mismo perfil y huella → `repetida: true`; si no, `DE005 ya_deshecho`.
10. **Pasada 2:** `update` con la lista fija, solo de las piezas con `set` no vacío. Las filas `restaura = true` llevan además `evento_id` = el evento nuevo; las derivadas **no tocan `evento_id`** (la guardia lo anula en una escalada si su decisión cambia, que es lo correcto). `row_count = 1` por sentencia, si no `DE006`.
11. **Poscondiciones:**
    - por registro escrito: registro activo con `meses` ⇒ `Σ meses = coalesce(decidido, propuesto)` (regla 49 de M7, R12), si no `DE007 meses_descuadrados`;
    - por cada `final` (I6): sobre **todos** los registros activos de la tienda en ese año y su total, `decidido` del total `is not distinct from final.decidido`, `Σ decidido de las fijadas (origen manual con cifra) = final.suma_fijadas` y `Σ coalesce(decidido, propuesto) = final.suma_vigente`; con `forma = 'mover'`, además `suma_fijadas ≤ decidido` (D3 de 07b). Si no, `DE009 tienda_descuadrada`. *Por qué no «Σ fijadas ≤ D» siempre:* `escalarTienda` admite `Σ fijadas > D` con el aviso `fijadas_exceden` (regla 23 de 07), así que un `antes` legítimo de una decisión de tienda puede no cumplirlo; comparar contra el estado final del plan es más estricto y no rechaza ese caso.
12. Devuelve `{ evento_id, repetida: false, registros: n, tiendas: m }`.

Los triggers de la `0055` hacen el resto solos: la guardia toma la foto de referencia si faltara (con el candado de la fila ya tomado: es la misma transacción) y sube la revisión una vez; `historial_cambios` escribe los cambios del deshacer con su `evento_id`, que es lo que permite **rehacer** con la misma función.

**Códigos:** `DE001 payload_invalido` (500), `DE002 no_es_viva` (409), `DE003 calculo_en_curso` (409), `DE004 no_deshacible` (409), `DE005 ya_deshecho` (409), `DE006 datos_cambiaron` (409), `DE007 meses_descuadrados` (500), `DE008 perfil_no_valido` (403), `DE009 tienda_descuadrada` (500). Patrón de PV001 a PV006 (decisión 394). `DE007` y `DE009` son errores del planificador: llegan a `500` y se registran en el log.

**Reglas de la casa, como la `0055` y la `0056`:** `create or replace function`, `language plpgsql`, `volatile`, **`security invoker`**, **`set search_path = ''`**, todo calificado con `public.`, cuerpo sin comentarios `--` (el editor de Supabase los parsea mal dentro de `$$`), `revoke execute … from public, anon, authenticated` y `grant execute … to service_role` (solo `service_role`), `comment on function`. **Idempotente:** solo `create or replace`, `revoke`/`grant`/`comment` repetibles, la poscondición que solo lee y el registro en `migraciones_aplicadas` con `on conflict do nothing`. Sin tablas, columnas, `check`, triggers, `drop`, `delete`, `truncate` ni `update` a nivel de migración (el índice y la función de lectura de §12.2.3, solo si la medición los pide, con `if not exists` / `create or replace`).

**Poscondición** (bloque `do $$ … $$` que falla en voz alta, como la sección 12 de la `0055`): la función existe con `security invoker` y `search_path` vacío; `anon` y `authenticated` no la ejecutan y `service_role` sí; las tablas y los triggers de la `0055` siguen como estaban (conteo de triggers `guardia_proyeccion`, `historial_cambios` y `historial_inmutable`).

**Inocua para la `0.31.0` (E2a), que estará publicada:** solo crea una función que nadie llama. Se aplica **antes** del código de E2b, con `apply_migration` (una transacción), como la `0056`.

#### 12.2.2 Validación local (E2b, tarea B0)

- `scripts/humo-0057.sql` (dos pasadas detrás de la `0056`, con `validar-migraciones-local.sh`): un caso por código DE001 a DE009; restaurar un registro base y rehacerlo; unidad de tienda «reescalar» (total + fila fijada + escaladas reescaladas) y «mover» (fila + total, las demás intactas); A → B → A rechazado; `updated_at` cambiado sin cambio de decisión (lo que hace «aplicar curva») → `DE006`; `calculado_at` cambiado → `DE006`; `repetida` con el mismo perfil y huella, `DE005` con otro perfil; autor de `antes` borrado → firma nula con nombre; la revisión sube 1; el cambio del deshacer lleva su `evento_id`; privilegios y `search_path`.
- `tests/integracion/deshacer.int.test.ts` con **dos conexiones** (patrón de `cambio-de-anio.int.test.ts`): dos deshacer simultáneos del mismo evento (uno gana; el otro `repetida` si es el mismo perfil y huella, `DE005` si no); deshacer frente a `aplicar_lote_proyeccion` sobre los mismos registros (sin 40P01); deshacer frente a `pasar_viva` (se ordenan por la fila; si gana el pase, `DE002`; si gana el deshacer, el pase da `PV005`); deshacer con `calculando_desde` puesto (`DE003`); una escritura entre el plan y la función (`DE006`, nada escrito, ningún evento); **deshacer frente a una sentencia de varias filas sobre la misma tienda, como la de `decidirTienda`** (M1: se anota si da 40P01 y cuál de los dos aborta); una fila G de la tienda fijada entre el plan y la función (`DE006` por su `updated_at`, I6).

#### 12.2.3 Índices: ninguno nuevo de entrada

| Lectura | Índice que ya existe (0055) |
|---|---|
| Eventos de una proyección, por fecha, con cursor | `proyeccion_eventos_proyeccion_created_idx (proyeccion_id, created_at desc)`; se filtra por tipo sobre pocas miles de filas al año |
| ¿Está deshecho? / ¿quién lo deshizo? | `proyeccion_eventos_deshace_uniq` |
| Cambios de un evento | `proyeccion_cambios_evento_id_idx` |
| Historial de un registro / «hay un cambio posterior» | `proyeccion_cambios_fila_anio_id_idx`, `proyeccion_cambios_proyeccion_tienda_id_idx` (pocas filas por registro) |
| La fila de una clave en una foto | `proyeccion_filas_proyeccion_clave_key (proyeccion_id, clave)` |
| Lote de un evento y si se revirtió | `proyeccion_eventos_lote_id_idx`; `proyeccion_lotes` por `revierte_lote_id` / `deshace_lote_id` (índices de la 0031 y la 0042) |

La medición es de E2a (tarea A6): `GET …/eventos` con 5 000 eventos y con una página que mezcle decisiones de tienda grandes. Si pasa de **300 ms**, la `07K2` de E2b suma `(proyeccion_id, tipo, created_at desc)` y, si lo lento es la suma de cambios, una función `stable` `resumen_cambios_eventos(uuid[])` que devuelva `(evento_id, anio, cambios, delta_u)` (solo `service_role`, `security invoker`, `search_path` vacío); E2a se publica igual, porque el Historial se abre a pedido. Si pasara de **1 s**, se avisa a Javier antes de publicar E2a.

### 12.3 Contratos de API exactos (E2)

Convenciones de §3: `ok` / `error` / `errorConCodigo` / `leerCuerpo` / `idDeRuta` / `leerSegmentos`, `traducirErrorDb`, datos con `supabaseAdmin()`. **Todas con `requirePlanner`** (admin, planner y gerente de compras; el comprador recibe `403`, decisión 113). Tipos nuevos en `src/lib/proyeccion/tipos-viva.ts` (compartidos por servidor y navegador); esquemas zod en `src/lib/proyeccion/esquemas.ts`. Entre paréntesis, la entrega.

#### 12.3.1 Tipos comunes (E2a; los de la simulación, E2b)

```ts
export type TipoEventoApi =
  | "decision" | "decision_tienda" | "ia" | "aplicar_curva" | "parametros" | "recalcular" | "avanzar_corte"
  | "lote_aprobacion" | "lote_cola_larga" | "lote_mesa" | "deshacer" | "foto" | "cambio_de_anio" | "paso_a_viva";
export type GrupoEventoApi = "decisiones" | "lotes" | "calculo" | "fotos";   // decisiones: decision, decision_tienda, ia, deshacer sin lote_id
                                                                            // lotes: lote_*, deshacer con lote_id; calculo: recalcular, avanzar_corte, aplicar_curva, parametros
                                                                            // fotos: foto, cambio_de_anio, paso_a_viva
export type MotivoNoDeshacible =
  | "tipo"          // recalcular, avanzar_corte, aplicar_curva, parametros, foto, cambio_de_anio, paso_a_viva (R19)
  | "lote"          // lote_* o deshacer de lote: se deshace en su módulo
  | "no_es_viva"    // evento de una foto, de la cierre_anio o de la en preparación
  | "ya_deshecho"
  | "rampa"         // decision_tienda que cambió la rampa (decisión 428)
  | "sin_cambios";  // no dejó ningún cambio (p. ej. anterior al paso, o solo rampa)
export type MotivoNoRestaurable = "cambiado_despues" | "inactivo" | "bajo_vendido" | "regla";

export type EventoApi = {
  id: string;
  proyeccion_id: string;
  tipo: TipoEventoApi;
  grupo: GrupoEventoApi;
  created_at: string;
  usuario_nombre: string;              // «Automática» para rol sistema
  rol: "admin" | "planner" | "gerente_compras" | "sistema";
  nota: string | null;
  descripcion: string;                 // una línea armada en el servidor: «DENIM HO × RECONOCIDO 2027: 4 300 → 4 650»
  cambios: number | null;              // filas de proyeccion_cambios con este evento; en lotes y deshacer de lote, las del resumen (I4)
  delta_por_anio: { anio: number; delta_u: number }[] | null;   // Σ (despues.vigente − antes.vigente); [] si no tiene; null en lotes («se ve en su lote», I4)
  rampa: { antes: number[] | null; despues: number[] | null } | null;   // decision_tienda con rampa_antes/rampa_despues en el resumen (decisión 438); null si no
  lote: { id: string; tipo: string; enlace: string } | null;      // lotes y deshacer de lote; enlace al lote concreto (decisión 439)
  foto: { id: string; nombre: string } | null;                    // foto, cambio_de_anio
  deshace: { id: string; tipo: TipoEventoApi; descripcion: string } | null;   // si es un deshacer de E2b
  deshecho_por: { id: string; usuario_nombre: string; created_at: string } | null;
  deshacible: boolean;                 // E2a: siempre false (ver abajo)
  es_rehacer: boolean;                 // deshacible y tipo = deshacer: la pantalla dice «Rehacer»
  motivo_no_deshacible: MotivoNoDeshacible | null;
  texto_no_deshacible: string | null;  // la frase para la pantalla
};

export type CambioApi = {
  id: string;
  evento: { id: string; tipo: TipoEventoApi; usuario_nombre: string; deshacible: boolean; es_rehacer: boolean } | null;  // null: camino sin evento
  objetivo: "registro" | "total_tienda";
  anio: number;
  created_at: string;
  antes: EstadoDecisionApi;
  despues: EstadoDecisionApi;
  es_ultimo: boolean;                  // no hay un cambio posterior sobre este registro
};
export type EstadoDecisionApi = { decidido: number | null; origen: "propuesta" | "manual" | "escalada" | null; vigente: number | null; nota: string | null; crecimiento_pct: number | null; decidido_por_nombre: string | null };
```

`deshacible` en la lista es **a nivel de evento** (tipo, viva, no deshecho, con cambios, sin rampa): barato, una consulta por página. Qué se puede restaurar registro por registro lo dice la vista previa (§12.3.4), nunca la lista.

**En E2a** los tipos van completos para que `frontend` no los cambie en E2b, pero la regla pura `deshacibleEvento(evento, { viva, deshecho, cambios, deshacerDisponible })` recibe `deshacerDisponible = false` (constante `DESHACER_DISPONIBLE` de `servicio-historial.ts`): los eventos que serían deshacibles salen con `deshacible = false`, `motivo_no_deshacible = null` y `texto_no_deshacible = null` (la pantalla no muestra nada), y los demás motivos (`tipo`, `lote` con su enlace, `no_es_viva`, `sin_cambios`, `rampa`) salen como en E2b. E2b pone la constante en `true` y suma `ya_deshecho` real (en E2a no hay deshaceres de E2). R19 prueba la regla pura completa en E2a.

#### 12.3.2 `GET /api/proyeccion/proyecciones/[id]/eventos` (E2a)

- Consulta (zod): `grupo?: GrupoEventoApi`, `tipo?: TipoEventoApi`, `desde?: aaaa-mm-dd`, `cursor?: string`. `grupo` y `tipo` no van juntos (`400`).
- Página de **50**, del más nuevo al más viejo (`created_at desc, id desc`). Cursor `created_at|id` con una expresión **propia**, estricta y anclada (M5), con la misma nota de seguridad que `CURSOR` de `viva.ts` (va dentro de un `.or()` de PostgREST, que no escapa):

  ```ts
  const CURSOR_EVENTOS = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2}))\|([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  ```

  Un cursor que no casa → `400`. **Un solo `.or()` por consulta** (M5): el cursor es `or(created_at.lt.F,and(created_at.eq.F,id.lt.I))`; `grupo = decisiones` se escribe sin `.or()` (`tipo in (decision, decision_tienda, ia, deshacer)` y `lote_id is null`, porque un `deshacer` de E2 nunca lleva `lote_id`), igual que `calculo` y `fotos` (`in`); `grupo = lotes`, que sí necesita una disyunción, va junto con el cursor en **una sola** rama `and(or(tipo.in.(lote_aprobacion,lote_cola_larga,lote_mesa),and(tipo.eq.deshacer,lote_id.not.is.null)),or(<cursor>))` de un único `.or()`. Así no se depende de cómo combina PostgREST dos parámetros `or`. R27 verifica la URL que arma la consulta.
- **Cuenta de cambios** (I4): los `lote_*` y los `deshacer` con `lote_id` toman `cambios` de su `resumen` (`filas` en 07g y cola larga; `registros + tiendas` en la mesa) y `delta_por_anio = null`; para el resto de la página, una lectura con `leerTodo` (`src/lib/arbol/consultas.ts`) de `proyeccion_cambios` con columnas mínimas (`evento_id, anio, antes->vigente, despues->vigente`) e `in("evento_id", ids)`, sumada en TypeScript. Nunca una lectura de `proyeccion_cambios` sin `leerTodo` (se cortaría en 1 000 filas).
- Respuesta `200 { eventos: EventoApi[], siguiente: string | null, viva: boolean }` (`viva`: la proyección es la viva; si no, ningún evento es deshacible).
- Errores: `404` proyección no encontrada; `400` consulta.
- `descripcion` sale de una regla pura (`describirEvento` en `historial-reglas.ts`) con el catálogo (`cargarCatalogo`) y las tiendas de la proyección. Debe tolerar los `resumen` de E1 a los que les falte una clave («decisión · 2027» si no hay nombre; un `decision_tienda` sin `rampa_antes` no muestra rampa).

#### 12.3.3 `GET /api/proyeccion/proyecciones/[id]/filas/[filaId]/historial` (E2a)

- Respuesta `200 HistorialFilaApi`:

```ts
export type HistorialFilaApi = {
  fila: { id: string; clave: string; nombre: string; tienda: { id: string; codigo: string } | null };
  cambios: CambioApi[];                // de sus registros (los dos años), del más nuevo al más viejo, hasta 100
  cambios_tienda: CambioApi[];         // solo filas de tienda: los del total de su tienda (mismos años), hasta 50
  en_fotos: { foto_id: string; nombre: string; tipo: TipoFotoApi; meses_referencia: string[]; foto_tomada_at: string;
              por_anio: { anio: number; vigente: number | null; decidido: number | null; origen: string | null }[] }[];
};
```

- `en_fotos`: las **6 referencias más recientes** del año de la proyección (sin repetir foto) y las fotos **manuales** del año, de la más reciente a la más vieja; la fila se busca por `clave` en cada foto con una sola consulta (`in (fotos)` + `clave`). Una foto sin esa clave sale con `por_anio = []` («no estaba»).
- Nunca recalcula (R20): solo lee `proyeccion_cambios`, `proyeccion_eventos` y las filas de las fotos.
- `es_ultimo` usa el orden `created_at desc, id desc` de los cambios del registro (M2: los cambios de una misma transacción comparten `created_at`).
- Errores: `404` proyección o fila.

#### 12.3.4 `POST /api/proyeccion/eventos/[eventoId]/deshacer` (E2b)

- Cuerpo (zod, `.strict()`): `{ simular: boolean, huella?: string /^[0-9a-f]{64}$/, nota?: string (trim, ≤ 300) }`; con `simular = false`, `huella` es obligatoria (`400`).
- **Orden en el servicio:** `requirePlanner` → leer el evento (`404`) → su proyección es la viva (si no, `409 no_es_viva`, que cubre la en preparación y la `cierre_anio`; R31) → si ya está deshecho: con `simular = false`, mismo perfil y `resumen.huella` igual a la del cuerpo → `201` con `repetida: true` (I3); si no, `409 ya_deshecho` → planificar.
- **Simular** → `200 SimulacionDeshacerApi`:

```ts
export type FormaUnidad = "base" | "fila_tienda" | "mover" | "reescalar";   // §12.4.2
export type UnidadDeshacerApi = {
  forma: FormaUnidad;
  clave: string | null; tienda_id: string | null; anio: number; nombre: string;     // registro base, o «Tienda COD · 2027»
  registros: { fila_anio_id: string; nombre: string; ahora: EstadoDecisionApi; vuelve_a: EstadoDecisionApi }[];
  total_tienda: { ahora: EstadoDecisionApi; vuelve_a: EstadoDecisionApi } | null;
  reescala_filas: number;              // escaladas de la tienda que se reescalan (no se listan una por una); 0 en «mover»
};
export type NoRestaurableApi = {
  objetivo: "registro" | "total_tienda"; clave: string | null; tienda_id: string | null; anio: number; nombre: string;
  motivo: MotivoNoRestaurable; texto: string; por: string | null; cuando: string | null;   // quién y cuándo lo cambió después (cambiado_despues)
};
export type SimulacionDeshacerApi = {
  evento: EventoApi;                   // el que se deshace
  es_rehacer: boolean;
  restaurables: UnidadDeshacerApi[];
  no_restaurables: NoRestaurableApi[];
  resumen: { registros: number; tiendas: number; delta_por_anio: { anio: number; delta_u: number }[] };
  huella: string;                      // sha-256 del plan: unidades, ids, updated_at y estados esperados, calculado_at y hasta_periodo
};
```

- **Escribir** → `201 { evento: EventoApi (el deshacer nuevo), deshecho: EventoApi (el original, con deshecho_por), resumen, repetida: boolean }`. El servidor **vuelve a planificar** con los datos de ese momento; si la huella del plan nuevo no es la del cuerpo → `409 vista_previa_vieja` y nada se escribe (la pantalla vuelve a simular sola). La huella va en `resumen.huella` del deshacer (I3).
- Errores: `404 evento_no_encontrado`; `403 perfil_no_valido` (`DE008`); `409 no_es_viva`, `409 no_deshacible` (con `motivo` en el cuerpo del error), `409 usar_deshacer_del_lote` (con `enlace`), `409 ya_deshecho`, `409 nada_que_deshacer` (cero unidades restaurables, o `sin_cambios`), `409 calculo_en_curso`, `409 vista_previa_vieja`, `409 datos_cambiaron` (`DE006`), `409 operacion_cruzada` (40P01/55P03, sin reintento); `500` para `DE001`, `DE007` y `DE009`.
- `maxDuration` por defecto (son milisegundos: sin venta ni cálculo).

#### 12.3.5 `GET /api/proyeccion/fotos/comparar` (E2a)

- Consulta (zod): `a?: uuid`, `b?: uuid`, `anio?: entero`, `nivel: "total" | "genero" | "genero_mundo" | "gml" | "fila"` (por defecto `total`), `genero_id?`, `mundo_id?`, `gml_id?` (uuid), `solo_cambios?: "1"`. `nivel = fila` exige `gml_id` (`400`).
- Defaults: `b` = la viva; `a` = la foto de referencia de `(año de la viva, k')`; si no existe (R6, `es_la_viva`), la foto más reciente de la viva; si no hay ninguna, `409 sin_fotos`. `anio` = el año en curso de la viva (o de `b`).
- `a` y `b` pueden ser la viva, cualquier foto o una archivada o cerrada de antes; **no** la en preparación (`409 en_preparacion`, regla `esEnPreparacionDeCambioDeAnio`). `anio` tiene que estar en los dos (`{Y, Y+1}` de cada una), si no `400 anio_no_comun` (así se compara la `cierre_anio` 2026–2027 con la viva 2027–2028 en 2027).
- Respuesta `200 ComparacionApi`:

```ts
export type LadoComparacionApi = { id: string; nombre: string; tipo: "viva" | TipoFotoApi | "archivo"; anio_en_curso: number; hasta_periodo: string; foto_tomada_at: string | null };
export type FilaComparacionApi = { clave_nivel: string; nombre: string; inactiva: boolean; total_a: number; total_b: number; delta_u: number; delta_pct: number | null; meses_a: number[]; meses_b: number[]; solo_en: "a" | "b" | null };
export type ComparacionApi = {
  a: LadoComparacionApi; b: LadoComparacionApi; anio: number; nivel: NivelComparacion;
  ruta: { genero: { id: string; nombre: string } | null; mundo: { id: string; nombre: string } | null; gml: { id: string; nombre: string } | null };
  filas: FilaComparacionApi[];
  totales: Omit<FilaComparacionApi, "clave_nivel" | "nombre" | "inactiva" | "solo_en">;
  anios_comunes: number[];
};
```

- **Suma lo guardado, no recalcula** (R20): por registro activo del año, `vigente = coalesce(decidido, propuesto)` y `meses` tal cual (R12 garantiza que suman). `delta_pct = null` si `total_a = 0`. `solo_cambios`: filas con `Δ u` redondeado distinto de 0 **o** algún mes distinto (un cambio de curva mueve meses sin mover el total). `nivel = fila`: cada clave de la GML (base y filas de tienda), con nombre «Agrupación de marca · Equivalencia» o «… · Tienda COD».
- **Árbol** (I5): se arma con el catálogo de hoy **incluidos los nodos inactivos** que aparezcan en A o en B (`inactiva = true`, la pantalla añade «(inactiva)»). Los nombres siempre existen: `gml_id`, `equivalencia_id` y `agrupacion_marca_id` de `proyeccion_filas` tienen FK `on delete restrict` (`0018`). Lo que no tenga padre en el catálogo de hoy (defensivo) se suma en un nodo **«Fuera del árbol de hoy»** (`clave_nivel = "fuera"`) en el nivel donde se pierde el padre. Así `Σ nodos = total` en cada nivel (R28), aunque una foto vieja tenga GML que hoy no están.
- Caché en memoria del agregado por proyección (no de la respuesta), con tope de 6 entradas: una foto **sin caducidad** (es inmutable); **todo lo demás** (la viva, una archivada o una cerrada de antes) por `id|revision|updated_at` (M6: la guardia sube `proyeccion_revision` en cualquier proyección que no sea foto; `updated_at` solo no ve cambios en las filas).
- Errores: `404` proyección; `400` consulta o `anio_no_comun`; `409 sin_viva` (sin `b` y sin viva), `409 sin_fotos`, `409 en_preparacion`.
- El Excel se arma en el navegador con lo ya cargado (sin ruta nueva; patrón de `src/lib/proyeccion/excel.ts`).

#### 12.3.6 Cambios aditivos a rutas que ya existen (E2a)

| Ruta | Qué gana | Regla |
|---|---|---|
| `GET /api/proyeccion/proyecciones/[id]/lineas` (Por línea, con línea elegida) | `foto_comparacion: { id, nombre, periodo } \| null` y, en cada registro de cada fila (base y de tienda), `vigente_foto: number \| null` | Solo si `[id]` es la viva y su foto de referencia existe y no es la viva (R6); si no, `foto_comparacion = null` y no se agrega nada. `vigente_foto = null` con foto: la clave no estaba en la foto («Nueva desde …»). Una lectura de las filas de la foto para esa GML (`proyeccion_filas_gml_idx`) |
| `GET /api/seguimiento` | En cada `NodoSeguimientoApi`: `plan_vivo: number \| null` y `delta_vivo_u: number \| null` | `plan_vivo` = Σ `meses[1..12]` del año `Y` de los registros activos de **la viva** del nodo, con la misma regla de segmento que el plan (por el bloque de la propia viva). `delta_vivo_u = plan_vivo − plan_anual`. Los dos `null` si la referencia **es** la viva (`es_viva`), si la viva es de otro año que la referencia, o sin viva. Lectura de la viva cacheada por `id\|revision\|updated_at`, como el plan de la referencia (`plan\|id\|huella`) |
| `PUT /api/proyeccion/proyecciones/[id]/tiendas/[tiendaId]/anios/[anio]` (`decidirTienda`, `servicio-edicion.ts`) | En el `resumen` del evento `decision_tienda`: `rampa_antes` (la `rampa` guardada en `proyeccion_tiendas` antes de escribir) y `rampa_despues` (la del cuerpo, o `null` si no cambió) | Decisión 438 (P11). Solo cambia el `resumen`; la respuesta de la ruta no cambia |
| `GET /api/proyeccion/viva` | Nada | La cabecera ya trae `foto_referencia` y `cambios_desde_foto` para «Ver cambios» |

Ninguna otra ruta cambia. El Flujo no cambia (`VERSION_METODO_FLUJO` sigue en 7).

### 12.4 Reglas de Deshacer (E2b, salvo la tabla de §12.4.1, cuya regla pura entra en E2a)

#### 12.4.1 Qué es deshacible (a nivel de evento)

| Evento | ¿Deshacible? | Si no, `motivo_no_deshacible` y frase |
|---|---|---|
| `decision`, `ia` | Sí | — |
| `decision_tienda` | Sí, salvo que haya cambiado la rampa (`resumen.rampa = true`) | `rampa`: «Cambió la rampa de la tienda: se corrige a mano en Tiendas.» (con la rampa de antes si el resumen la tiene, decisión 438) |
| `deshacer` con `deshace_evento_id` (nacido en E2b) | Sí: es **Rehacer** | — |
| `deshacer` con `lote_id` (07g, cola larga, mesa) | No | `lote`: «Es el deshacer de un lote: se gestiona en su historial.» + **Ir a su deshacer** |
| `lote_aprobacion`, `lote_cola_larga`, `lote_mesa` | No | `lote`: «Se deshace desde su historial de lotes.» + **Ir a su deshacer** (decisiones 207 a 210) |
| `recalcular`, `avanzar_corte`, `aplicar_curva`, `parametros`, `foto`, `cambio_de_anio`, `paso_a_viva` | No (R19) | `tipo`: «No se deshace: no cambia decisiones» (recalcular, avanzar, curva, parámetros) o «Es un registro del sistema» (foto, año, paso) |
| Cualquiera de una proyección que no es la viva | No | `no_es_viva`: «Es de una foto: solo lectura.» |
| Ya deshecho | No | `ya_deshecho`: «Ya se deshizo el … por …» |
| Sin cambios | No | `sin_cambios`: «No cambió ninguna decisión.» |

En una cadena deshacer → rehacer → deshacer…, **solo el último eslabón** es deshacible (los anteriores quedan `ya_deshecho`).

`Ir a su deshacer` (decisión 439, P12) abre **el lote concreto**: para `lote_aprobacion`, `lote_cola_larga` y sus `deshacer`, `/planificacion/proyeccion?pestana=aprobacion&lote=<lote_id>`, que abre «Ver lote» de `historial-lotes.tsx` con ese lote (si no está en la página cargada, lo lee por id); para `lote_mesa` y su `deshacer`, `/planificacion/mesa?pestana=mesa&escritura=<lote_id>`, que abre el historial de escrituras (`DialogoHistorial` de `escritura-mesa.tsx`) con esa escritura resaltada. El enlace sale de una regla pura (`enlaceDeshacerLote(tipoLote, loteId)`) y el servidor lo pone en `EventoApi.lote.enlace`. `lote` y `escritura` se suman a las claves de la URL de cada página (`vista.ts` de Proyección y la vista de la Mesa); un id que no exista se ignora en silencio.

#### 12.4.2 Unidades de restauración

Los cambios del evento se agrupan en **unidades**, que se restauran enteras o no se restauran. Cada unidad tiene una **forma**, que decide cómo se rehace (§12.4.4) y viaja en `resumen.unidades[].forma` del deshacer (así un **rehacer** usa la forma del evento que deshace, no la vuelve a adivinar):

- **`base`**: un registro de fila base (`tienda_id` nulo). Una unidad por registro.
- **`fila_tienda`**: cambios de filas de una tienda **sin** cambio del total en ese `(tienda, año)` (la tienda no tenía total decidido, antes ni después).
- **`mover`**: un `decision` (o `ia`) sobre una fila de tienda que **movió el total** («solo se mueve lo modificado», 07b, 0.10.7): en el mismo `(tienda, año)` hay cambio de fila y cambio del total, con `antes.decidido` del total no nulo. Las demás filas no se tocaron y no se tocan al deshacer.
- **`reescalar`**: un `decision_tienda`: el total y, si las hubo, las filas fijadas que cambiaron; las escaladas se reescalaron y se vuelven a reescalar.

Una unidad de tienda (`fila_tienda`, `mover`, `reescalar`) **lleva todos los registros activos de la tienda en los años que toca** (`anio` y, si `anio = Y`, también `Y+1`, como `propagarTienda`), cada uno con su `esperado.updated_at`, aunque su `set` quede vacío (I6): así una fila G fijada por otra persona entre el plan y la función hace fallar la condición, y la poscondición del estado final ve la tienda entera. Si una pieza no se puede restaurar, ninguna de la unidad (con el motivo de la primera). Las escaladas **nunca** se restauran una por una (§5.5): se reescalan.

#### 12.4.3 Cuándo se puede restaurar una pieza (motivos de no)

«Antes» de una pieza es el `antes` del **primer** cambio del evento sobre ese registro y «después», el `despues` del **último** (M2: un evento de TypeScript puede escribir el mismo registro en varias transacciones). Por cada pieza de la unidad, contra el registro de hoy (en este orden; el primero que falle es el motivo):

1. **`inactivo`**: el registro, su fila o el total de tienda están inactivos (los desactivó un recálculo).
2. **`cambiado_despues`**:
   - si `despues.origen` es `manual` o `propuesta`: sus `decidido`, `origen`, `nota` o `crecimiento_pct` ya no son los de «después»;
   - si `despues.origen` es `escalada` o nulo: sus `origen`, `nota` o `crecimiento_pct` ya no son los de «después» (I1: el cálculo reescribe la cifra de una escalada sin dejar cambio, así que comparar `decidido` daría «cambiado» tras cualquier «Actualizar con la venta» sin que nadie haya decidido nada);
   - **o** hay un cambio con `evento_id` distinto de este (o nulo) sobre ese registro con `created_at` **posterior** al del último cambio del evento, aunque haya vuelto al mismo valor (M2; `created_at` es el inicio de la transacción).
   `por` y `cuando` salen de ese cambio posterior (su evento), o de la primera diferencia si no lo hay. *Por qué así y no `evento_id = X`:* el hallazgo 4 de §12.1 (decisión 425).
3. **`bajo_vendido`**: solo si se restaura **una cifra decidida** (`antes.decidido` no nulo; M4), del año en curso, y esa cifra queda por debajo de lo ya vendido hoy (meses que pasaron a reales con «Actualizar con la venta»). En un total de tienda, contra lo vendido de la tienda. Volver a «sin decidir» nunca es `bajo_vendido` (igual que `motivoRechazoDecision`, que no lo exige al volver a la propuesta).
4. **`regla`**: cualquier otro rechazo de las reglas de decisión de M7 (`motivoRechazoDecision` / `motivoRechazoTotalTienda`, nunca una copia; decisión 141), con su texto.

La vista previa y la escritura usan **la misma función pura** (`planDeshacer` en `deshacer-reglas.ts`), y la función SQL vuelve a comprobar 2 y 3 bajo candado, más el `updated_at` de toda pieza y el `calculado_at` y `hasta_periodo` de la proyección (§12.2.1, pasos 4 y 7).

#### 12.4.4 Qué se escribe al restaurar

- **`base`:** `restaurarDecision(fila, tiendasDeLaFila, anio, antes, ctx)` de `decision.ts` (I2): la decisión de «antes» **tal cual**, con su cifra y su `propuesta_al_decidir` aunque hoy la propuesta sea otra (la vista previa lo dice), meses rehechos con la curva vigente y, en `Y`, la base de `Y+1` con B2 como derivada (`update` condicional por `updated_at`, sin columnas de decisión), igual que `guardarDecisionBase`. Si el evento cambió `crecimiento_pct` (p. ej. un «solo crecimiento»), se pasa `antes.crecimiento_pct` y, en `Y+1`, se rehace la propuesta de la fila como hace `aplicarDecision` cuando cambia el crecimiento.
- **`fila_tienda`:** `restaurarDecisionTienda` (mudada de `src/lib/mesa/servicio-escribir.ts` a `decision.ts` sin cambiar su comportamiento; la mesa la importa desde ahí) sobre cada fila de la unidad, y después la misma propagación de `propagarTienda` sin decisión de total (suelta escaladas huérfanas, conserva fijadas y rehace el año siguiente de la tienda, D2, y la base de `Y+1` de sus GML-AM, B2).
- **`mover`:** `restaurarDecisionTienda` sobre la fila y `moverTotalTienda` con `{ decidido: antes.decidido del total, nota: antes.nota }` (I2): las demás filas **no** se reescalan, porque el evento no las movió. El total queda además con el `origen`, la `propuesta_al_decidir` y la firma de «antes».
- **`reescalar`:** el total vuelve a «antes»; cada fila fijada de la unidad vuelve a «antes» con `restaurarDecisionTienda` si `antes.origen` era `manual` o `propuesta`, o queda **suelta** (para reescalar) si era `escalada` o nula; después, las demás filas de la tienda se reescalan con el total restaurado y se rehace el año siguiente de la tienda (D2) y la base de `Y+1` de sus GML-AM (B2), **con la misma lógica de `propagarTienda`**, extraída a una función pura que usan los dos caminos (§12.8, riesgo 1; R33).
- **`crecimiento_pct` en las dos funciones** (I2): parámetro opcional; `undefined` conserva el del registro (lo que hacen hoy la cola larga y la mesa, que no cambian).
- **Firma** del valor restaurado: `decidido_por_id` y `decidido_por_nombre` de «antes» (quien decidió esa cifra), `decidido_at` = el momento del deshacer (es la única fecha posible: `antes` no guarda `decidido_at`; P7). Si ese perfil ya no existe, `decidido_por_id` nulo con el nombre (M3; la función lo resuelve bajo candado, paso 8). Quién deshizo queda en el evento. Si `antes.decidido` es nulo, la firma va en nulo (la base lo exige).
- **Trazas:** `decision_lote_id` vuelve al de «antes» **solo si ese lote no se revirtió** después (no hay un lote con `revierte_lote_id` o `deshace_lote_id` igual a él); si se revirtió, va en nulo (cuenta como «a mano»). `decision_ia_fila_id` va en nulo al deshacer (como toda decisión que no es «Aceptar IA») y el deshacer guarda en su `resumen.trazas` las que quitó; un **rehacer** las repone si siguen siendo válidas (la fila de IA existe y el registro vuelve a `manual`).
- **Estado final por `(tienda, año)`** (I6): el plan calcula `decidido` del total, `Σ fijadas` y `Σ vigente` de la tienda tras aplicar la unidad y los manda en `finales`; la función los vuelve a sumar después de escribir (`DE009`).
- Una unidad de restauración **no** cambia la rampa, la composición ni las unidades maduras de la tienda.

#### 12.4.5 Todo o nada, vista previa e idempotencia

- La escritura aplica **todas** las unidades restaurables del plan o **ninguna** (una función, una transacción). Las no restaurables de la vista previa nunca se intentan.
- La huella del plan viaja de la vista previa a la confirmación: si al confirmar el plan es otro, `409 vista_previa_vieja` (la pantalla vuelve a simular y lo explica). Si algo cambia entre el plan del servidor y la función (milisegundos), `409 datos_cambiaron` y nada se escribe. **Sin reintento automático**: un reintento cambiaría en silencio lo que Javier vio.
- **Idempotencia por autor y huella** (I3): la huella se guarda en `resumen.huella` del deshacer. Un reintento de red del mismo usuario con la misma huella, después de que el primero escribió, recibe `201` con `repetida: true` y el deshacer que ya existe (lo detecta la ruta antes de planificar y, en la carrera, la función en los pasos 5 y 9). Otro usuario, u otra huella, recibe `409 ya_deshecho`.
- Después de escribir, `refrescarResumen` (como los lotes) y nada más: la salud y el Flujo se renuevan solos por la revisión (R22).

#### 12.4.6 Concurrencia

| Con | Qué pasa | Por qué |
|---|---|---|
| **El cálculo** (`calcular`, «Actualizar con la venta») | Si el cálculo empezó antes, el deshacer responde `409 calculo_en_curso` (la función lo mira con el candado de la fila). Si terminó entre el plan y la función, `calculado_at` cambió: `409 datos_cambiaron` (B1). Si el deshacer tiene la fila, el `update` condicional con que `calcular` pone `calculando_desde` espera a que termine. Con `calculo_incompleto` también `409` | Mismo candado (`for no key update` frente al `update` de la fila) y misma ventana de 15 minutos que la guardia |
| **«Aplicar curva»** y cualquier escritura que no cambia la decisión | Cambia `updated_at` del registro: `409 datos_cambiaron` si fue entre el plan y la función (B1) | El trigger de historial no la ve; el `updated_at` sí |
| **El cambio de año** (`registrar_herencia_anio`, `pasar_viva`) | Se ordenan por la fila de la viva. Si gana el pase, la viva ya es la foto `cierre_anio` y el deshacer responde `409 no_es_viva`. Si gana el deshacer, la revisión de la saliente cambió y el pase responde `PV005`, que su único reintento resuelve (decisión 400). Durante la preparación, deshacer en la viva está permitido | Mismo orden de candados que la `0056`: **primero la fila de `proyecciones`, después las hijas** (decisión 395) |
| **Lotes y mesa** (`aplicar_lote_proyeccion`, `devolver_cola_larga`, `aplicar_decision_mesa`) | Se ordenan por la fila; registros en `(fila_id, anio)` y tiendas en `(tienda_id, anio)`, como la mesa. Sin interbloqueo (la integración lo prueba) | Mismo orden |
| **Decisiones de TypeScript** (cada sentencia, su transacción) | Una que escribió antes de la función hace fallar la condición (`409 datos_cambiaron`); una que escribe después es simplemente un cambio posterior. **Riesgo M1:** una sentencia de varias filas (las de `propagarTienda`) bloquea su primera fila, la guardia toma `proyeccion_revision` y la sentencia puede esperar una fila que tiene la función, mientras la función espera la revisión en su pasada 2: Postgres aborta uno (40P01). Si aborta el deshacer, `409 operacion_cruzada`; si aborta la decisión, su ruta responde como hoy ante un error de base. Tomar la revisión antes en la función no lo evita (la sentencia bloquea su primera fila antes de pedirla). La integración lo intenta reproducir; es el mismo riesgo que ya tienen los lotes y la mesa frente a esas sentencias | Igual que hoy entre dos decisiones; el ciclo es raro (milisegundos, misma tienda) |
| **La guardia de la foto** (ciclo raro de §2.11.4) | Antes de llamar a la función, el servidor llama a `asegurarFotoReferencia` (como `calcular`), así que otra escritura no necesita tomar la foto en el mismo instante. Si aun así Postgres aborta uno (40P01/55P03), `409 operacion_cruzada` («Otra operación se cruzó con el deshacer. No cambió nada: vuelve a intentarlo.»), sin reintento | Mismo patrón que E3, con el caso aún más raro (la foto ya existe) |
| **Otro deshacer del mismo evento** | Uno gana; el otro `repetida` (mismo usuario y huella) o `409 ya_deshecho` | R18, I3 |

### 12.5 Pantallas

#### 12.5.1 Proyección (`/planificacion/proyeccion`), cabecera de la viva (E2a)

| Elemento | Quién | Qué hace |
|---|---|---|
| **Historial** (botón, junto a «Guardar foto» y «Fotos») | admin, planner, gerente | Abre el panel de §12.5.2 |
| **Ver cambios** (al lado de «Desde la foto de nov-26: …») | los mismos | Abre Comparar con `a` = foto de referencia, `b` = viva, `nivel = total`, `solo_cambios = 1`. No aparece si la foto de referencia es la viva (R6) |
| «Último cambio: …» | los mismos | Igual que hoy; la etiqueta del tipo sale de la tabla pura común |

Con una foto abierta (`?foto=`) solo se ve **Historial** en solo lectura (sus eventos, sin botones de deshacer).

#### 12.5.2 Panel «Historial» (`Modal` del kit, ancho `max-w-3xl`)

*Construcción:* el «panel lateral» de §4.3 se hace con el `Modal` del kit, sin variante nueva (el kit no tiene panel lateral y no se inventa uno).

- **Filtro** con chips del kit: Todos · Decisiones · Lotes · Cálculo · Fotos y año (`grupo`). (E2a)
- **Lista**, del más nuevo al más viejo, una línea por evento: «hoy 20:12 · Javier · decisión · DENIM HO × RECONOCIDO 2027: 4 300 → 4 650» o «3-dic · Automática · Foto de nov-26». Con Δ por año si lo hay; en un lote, «*n* filas · se ve en su lote». Una decisión de tienda con rampa muestra «Rampa 0,7 · 0,85 · 1 → 1 · 1 · 1» (decisión 438). (E2a) Un evento deshecho lleva la insignia «Deshecho por Ana el 5-dic». (E2b)
- **Acciones por evento:** **Ir a su deshacer** en lotes, que abre ese lote (E2a, decisión 439); en los no deshacibles, la frase del porqué (`texto_no_deshacible`), en gris (E2a). **Deshacer** (o **Rehacer**) si es deshacible (E2b).
- **Mostrar más** (cursor). Error de red: `Alert` con **Reintentar**. Vacío: «Todavía no hay cambios registrados en esta proyección.» (E2a)
- Comprador: no llega (la página ya lo excluye).

#### 12.5.3 Modal «Deshacer» (y «Rehacer») (E2b)

1. Al abrir, simula. Mientras: «Mirando qué se puede deshacer…».
2. Muestra: «Se restauran *n* decisiones» con la lista (nombre, año, **ahora → vuelve a**, con «sin decidir (propuesta de hoy: 4 100)» cuando corresponde) y, por tienda, «y se reescalan *m* filas de la tienda» (en «mover»: «el total de la tienda vuelve a 1 200; las demás filas no cambian»); «No se pueden restaurar *k*» con su motivo en castellano y quién y cuándo lo cambió después; el Δ por año.
3. Nota opcional (≤ 300).
4. Botones **Deshacer** (deshabilitado con cero restaurables, con la frase «Nada que deshacer: todo cambió después») y **Cancelar**. Mientras envía, el modal no se cierra (`cerrable = false`) y el botón evita el doble envío.
5. Tras escribir (también con `repetida`): «Listo: se deshizo. El Flujo y las compras ya leen estas cifras.» y se recargan la viva, la pestaña y el historial.
6. `409 vista_previa_vieja` o `datos_cambiaron`: «La proyección cambió mientras mirabas: esta es la vista previa de ahora.» y vuelve a simular. `409 operacion_cruzada`: mensaje y **Reintentar**. `403 perfil_no_valido`: «Tu usuario no puede deshacer (perfil inactivo o sin rol). Pide a un admin que lo revise.»

#### 12.5.4 Por línea: chip «Cambió desde nov-26» y detalle de fila

- En cada registro de la tabla (`tabla-filas.tsx`), si `vigente_foto` existe y difiere (redondeado) del vigente de hoy: chip **«Cambió desde nov-26»**, con el antes y el después al pasar el cursor o al enfocarlo («nov-26: 4 300 → hoy 4 650»). Si la foto existe y la clave no estaba: **«Nueva desde nov-26»**. Sin foto (o la foto es la viva): nada. (E2a)
- En el **detalle de la fila** (`detalle-fila.tsx`), sección **Historial**:
  - los cambios de sus registros (y, en una fila de tienda, los del total de su tienda, aparte), cada uno con cuándo, quién, tipo, **antes → después** (vigente y cómo: «Propuesta aceptada», «A mano», «Escalada», «Sin decidir») y nota (E2a);
  - «En las fotos»: tabla foto × año con vigente y cómo; «no estaba» si la foto no tiene la clave (E2a);
  - **Deshacer** solo en el **último cambio** (`es_ultimo`) cuyo evento es deshacible; abre el mismo modal de §12.5.3 (deshace el evento entero, que casi siempre es este registro) (E2b).

#### 12.5.5 Fotos (`/planificacion/proyeccion/fotos`) (E2a)

- Por foto, **Comparar con la viva** (abre Comparar con `a` = la foto, `b` = la viva).
- Casilla por foto y botón **Comparar dos fotos** (activo con exactamente dos marcadas; `a` = la más vieja).
- En el «Archivo anterior», **Comparar con la viva** también (si tiene un año en común).
- Se quita el texto «Comparar es de E2».

#### 12.5.6 Comparar (`/planificacion/proyeccion/fotos/comparar`, página nueva; admin, planner, gerente) (E2a)

- Encabezado: «A: Foto de nov-26 (Mensual, 3-dic) · B: Proyección 2026–2027 (viva)», con selectores de A y B (la viva, las fotos y el archivo) y del año (solo los comunes).
- Migas: Total › Género › Género × mundo › Línea › Fila; clic en una fila baja un nivel.
- Tabla: Nombre, A, B, Δ u, Δ % (ordenable; por defecto por |Δ u| descendente), con las filas que solo están en un lado marcadas («solo en B»), los nodos inactivos con «(inactiva)» y, si lo hay, el grupo «Fuera del árbol de hoy» al final (I5).
- Interruptor **Solo lo que cambió**.
- Al elegir una fila: la **serie de doce meses** de A y B (gráfico del kit de la pantalla, `grafico-barras.tsx`, y tabla de meses).
- **Descargar Excel**: una hoja «Comparar» con el nivel y los filtros a la vista (A, B, Δ u, Δ % y los 24 meses), armada en el navegador.
- Todo en la URL (`a`, `b`, `anio`, `nivel`, `genero_id`, `mundo_id`, `gml_id`, `solo_cambios`), para compartir el enlace. Solo lectura.

#### 12.5.7 Seguimiento (07i) (E2a)

- Columna **Plan vivo** a la derecha de «Plan anual»: la cifra y debajo el Δ («+120 desde la referencia»), con el título «Lo que dice hoy la proyección viva para el año». No aparece cuando la referencia es la viva (no hay diferencia que mostrar).

#### 12.5.8 Aprobación de dirección (M14) (E2a)

- Si la comparada es la foto de la última aprobación (`foto_id`), enlace **Ver qué cambió desde lo aprobado** → Comparar (`a` = esa foto, `b` = la viva). Solo el enlace: ninguna regla de M14 cambia. *(P13.)*

### 12.6 Pruebas (R-*)

Continúan la numeración de §5 (la última era R22). R17 a R20 se reescriben con la forma construida. La columna «Entrega» dice en qué tanda se escriben y deben pasar.

| # | Qué se prueba | Dónde | Entrega |
|---|---|---|---|
| **R17** (forma de E2) | Deshacer `decision` / `ia` de una fila base restaura «antes» exacto con `restaurarDecision` (también una «propuesta aceptada» con propuesta distinta hoy, y un «solo crecimiento» que repone `crecimiento_pct` y rehace la propuesta de `Y+1`), rehace los meses (Σ = vigente) y la base de `Y+1` (B2); `reescalar` restaura el total y reescala; `mover` restaura fila y total **sin tocar las demás filas** | `tests/proyeccion.deshacer.test.ts` (regla pura) + humo | E2b |
| **R18** | Se deshace una sola vez; rehacer = deshacer el deshacer (con la forma guardada en el resumen); en la cadena solo el último es deshacible; dos deshacer simultáneos → uno gana | integración dos conexiones | E2b |
| **R19** | Tabla de §12.4.1 completa (cada tipo, lotes con su enlace al lote concreto, `rampa`, `no_es_viva` para foto, `cierre_anio` y en preparación, `sin_cambios`), con `deshacerDisponible` en `false` (E2a: nada deshacible, sin frase) y en `true` | regla pura (E2a) + rutas (E2b) | E2a / E2b |
| **R20** | Historial de fila y Comparar no importan el motor de cálculo (estática sobre `servicio-historial.ts` y `servicio-comparar.ts`: ni `calculo`, ni `venta_proyeccion`, ni `contextoModelo`) | estática | E2a |
| **R23** | Motivos por pieza y por unidad: `inactivo`; `cambiado_despues` (también A → B → A, el `evento_id` pisado por otra decisión de la tienda **sin** cambio de valor, que **sí** se restaura —hallazgo 425—, y una escalada cuya cifra reescribió el cálculo sin cambio de origen, que **sí** se restaura —I1—); `bajo_vendido` tras avanzar el corte al restaurar una cifra, y **no** al volver a «sin decidir» (M4); `regla`; «antes» del primer cambio y «después» del último cuando el evento escribió dos veces el registro (M2) | regla pura con `tests/viva.fixture.ts` | E2b |
| **R24** | Todo o nada: un cambio entre el plan y la función (`DE006`) no deja ni escrituras ni evento, también cuando solo cambió `updated_at` («aplicar curva») o `calculado_at` (B1), o cuando se fijó otra fila de la tienda que no estaba en el evento (I6); `vista_previa_vieja` con la huella cambiada; reintento del mismo usuario con la misma huella → `201 repetida`, otro usuario → `409 ya_deshecho` (I3); `DE009` si el estado final no es el del plan | integración + rutas | E2b |
| **R25** | Concurrencia: deshacer frente a `aplicar_lote_proyeccion` (sin 40P01), frente a `pasar_viva` (orden por la fila; `no_es_viva` o `PV005`), frente a `calcular` (`calculo_en_curso`), y frente a una sentencia de varias filas de la misma tienda como la de `decidirTienda` (M1: se registra el resultado; si hay 40P01, el deshacer responde `operacion_cruzada` y nada queda a medias) | integración dos conexiones | E2b |
| **R26** | El deshacer deja sus cambios en `proyeccion_cambios` con su `evento_id` y sube la revisión 1 vez; **la función** no cambia `proyecciones.updated_at` (R10; la ruta sí lo cambia después, con `refrescarResumen`, M7) | humo | E2b |
| **R27** | `GET …/eventos`: orden, página de 50, cursor estricto (rechaza `,`, `(`, espacios, puntos de más en la hora, id sin guiones y cadenas sin ancla; M5), un solo parámetro `or` en la URL con `grupo = lotes` y cursor juntos, `grupo` y `tipo` excluyentes, `descripcion` con resúmenes de E1 incompletos, `cambios` del resumen y `delta_por_anio = null` en lotes (I4), `rampa` con `rampa_antes`/`rampa_despues`, `viva = false` en una foto. `deshecho_por` en E2b | rutas | E2a / E2b |
| **R28** | Comparar: Σ de los nodos = total en cada nivel, **también con una GML inactiva en una foto vieja** (sale con `inactiva`) y con un nodo sin padre en el catálogo de hoy (va a «Fuera del árbol de hoy») (I5); `a = b` → Δ 0; una foto contra la viva en el instante de la copia → Δ 0 (R3); `anio_no_comun`; `en_preparacion`; `solo_cambios` incluye un cambio solo de meses; la foto se lee una vez (caché) | regla pura + rutas | E2a |
| **R29** | Plan vivo: `null` con la referencia viva o de otro año; tras una decisión en la viva, `delta_vivo_u` del nodo = Δ de los meses de ese registro | `tests/seguimiento.plan-vivo.test.ts` | E2a |
| **R30** | Chip «Cambió»: `vigente_foto` por registro, `null` + `foto_comparacion` para una clave nueva, sin foto o con foto = viva no se agrega nada | rutas + vista | E2a |
| **R31** | Estática: las rutas nuevas empiezan con `requirePlanner`; ningún archivo de TypeScript inserta en `proyeccion_eventos` con `deshace_evento_id` (solo la función SQL); R8 suma la ruta de deshacer (pasa por `deshacer_evento_proyeccion`); R13 sigue en verde; sin `confirm()` (R-14 de UX 3). **La ruta de deshacer, que vive fuera de `/proyecciones/[id]/` y por eso no la ve la prueba de `tests/proyeccion.cambio-de-anio.test.ts`, se comprueba aquí:** guard antes que nada y `no_es_viva` antes de planificar (M8) | `tests/proyeccion.viva.estatico.test.ts` | E2a (rutas de lectura) / E2b (deshacer) |
| **R32** | Pantallas: el Historial no muestra botones de deshacer con una foto abierta ni en E2a; «Ir a su deshacer» lleva el id del lote; el modal no se cierra mientras envía; Excel de Comparar con las columnas de §12.5.6 | `tests/proyeccion.historial-pantalla.test.ts`, `tests/proyeccion.comparar-excel.test.ts` | E2a / E2b (modal) |
| **R33** | `decidirTienda` y `decidirFila` (tienda) dan exactamente lo mismo que antes de extraer la función pura de `propagarTienda` (comparación con el resultado guardado de la versión anterior sobre el fixture); `revertir_mesa` da lo mismo tras mudar `restaurarDecisionTienda` | `tests/proyeccion.tienda-plan.test.ts` | E2b |
| **R34** | Firma: autor de «antes» borrado → `decidido_por_id` nulo con su nombre, sin 23503; autor del deshacer inactivo o comprador → `403 perfil_no_valido` (`DE008`) (M3) | humo + rutas | E2b |
| **R35** | Caché de Comparar: una archivada cuyas filas cambian (sube su revisión) no devuelve el agregado viejo; una foto no se relee (M6) | regla pura del servicio con contador de lecturas | E2a |
| **R36** | El `resumen` de `decision_tienda` lleva `rampa_antes` y `rampa_despues` (con rampa) o no los lleva (sin rampa), sin cambiar la respuesta de la ruta (decisión 438) | rutas | E2a |

`humo-0057` y la integración corren con la suite de humos (`scripts/humo-*.sql`) y no tocan los humos anteriores salvo `humo-0035` si su lista de funciones de solo `service_role` lo exige.

### 12.7 Tareas

#### 12.7.1 E2a · `0.31.0 · M7 r` (sin migración; hito AK) · hecha el 2026-12-09

| T | Agente (modelo) | Qué | Archivos | Depende de |
|---|---|---|---|---|
| **A0** (opcional, lectura) | coordinador o `arquitecto-revisor` (opus), solo lectura en Vector2 | Conteo de eventos por tipo y de cambios, hallazgo 425, peso de las tablas y autores borrados (M3), con la consulta de abajo. Ninguna escritura | — | — |
| **A1** | `backend` (opus) | Tipos de §12.3.1 (sin los de la simulación), esquemas zod de las consultas de eventos y de Comparar, tabla pura de etiquetas de tipos, `historial-reglas.ts` (`describirEvento`, `grupoDeEvento`, `deshacibleEvento` con `deshacerDisponible`, `enlaceDeshacerLote(tipoLote, loteId)`, `CURSOR_EVENTOS` y el armado del único `.or()`), y `rampa_antes`/`rampa_despues` en el resumen de `decidirTienda` (decisión 438). Primer commit, para que `frontend` arranque | `src/lib/proyeccion/tipos-viva.ts`, `src/lib/proyeccion/esquemas.ts`, `src/lib/proyeccion/viva-vista.ts`, `src/lib/proyeccion/historial-reglas.ts` (nuevo), `src/lib/proyeccion/servicio-edicion.ts` | — |
| **A2** | `backend` (opus) | `servicio-historial.ts` (lista con cursor y un solo `.or()`, cuenta de cambios con resumen o `leerTodo`, historial de fila con `en_fotos`, `DESHACER_DISPONIBLE = false`) y sus dos rutas | `src/lib/proyeccion/servicio-historial.ts` (nuevo), `src/app/api/proyeccion/proyecciones/[id]/eventos/route.ts` (nueva), `src/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/historial/route.ts` (nueva) | A1 |
| **A3** | `backend` (opus) | `comparar.ts` (agregado puro por nivel, con nodos inactivos y «Fuera del árbol de hoy») y `servicio-comparar.ts` con su caché (`id\|revision\|updated_at` salvo fotos); ruta de Comparar; `vigente_foto` y `foto_comparacion` en `lineas`; `plan_vivo` y `delta_vivo_u` en Seguimiento | `src/lib/proyeccion/comparar.ts` (nuevo), `src/lib/proyeccion/servicio-comparar.ts` (nuevo), `src/app/api/proyeccion/fotos/comparar/route.ts` (nueva), `src/lib/proyeccion/servicio-lectura.ts`, `src/lib/proyeccion/tipos-api.ts`, `src/app/api/proyeccion/proyecciones/[id]/lineas/route.ts` (si hace falta), `src/lib/seguimiento/servicio.ts`, `src/lib/seguimiento/tipos-api.ts` | A1 |
| **A4** | `frontend` (opus) | Cabecera (Historial, Ver cambios), panel Historial de solo lectura (con rampa, «Ir a su deshacer» al lote concreto), sección Historial del detalle de fila sin botón, chip «Cambió desde …» en Por línea; abrir un lote por `?lote=` en el historial de lotes y una escritura por `?escritura=` en la Mesa | `src/app/(app)/planificacion/proyeccion/cabecera-viva.tsx`, `historial-panel.tsx` (nuevo, misma carpeta), `detalle-fila.tsx`, `tabla-filas.tsx`, `historial-lotes.tsx`, `aprobacion-tab.tsx`, `vista.ts`; `src/app/(app)/planificacion/mesa/escritura-mesa.tsx`, `mesa-panel.tsx` y `vista.ts` | A1 (tipos); se integra con A2 y A3 |
| **A5** | `frontend` (opus) | Página Comparar con Excel, acciones de Fotos, columna Plan vivo en Seguimiento, enlace de M14 | `src/app/(app)/planificacion/proyeccion/fotos/comparar/page.tsx` (nueva) y `comparar-panel.tsx` (nuevo), `src/lib/proyeccion/comparar-excel.ts` (nuevo, puro), `src/app/(app)/planificacion/proyeccion/fotos/fotos-panel.tsx`, `src/app/(app)/planificacion/seguimiento/tabla-nodos.tsx`, `src/app/(app)/planificacion/aprobacion-direccion/tablero-panel.tsx` (o el componente que muestra la comparada) | A1; se integra con A3 |
| **A6** | `qa` | R19 (regla pura), R20, R27, R28, R29, R30, R31 (rutas de lectura), R32 (sin modal), R35 y R36; medición de `GET …/eventos` con 5 000 eventos y de Comparar con dos proyecciones de tamaño real (§12.2.3) | `tests/proyeccion.historial*.test.ts`, `tests/proyeccion.comparar*.test.ts`, `tests/seguimiento.plan-vivo.test.ts`, `tests/proyeccion.viva.estatico.test.ts` | A1 a A5 |
| **A7** | `seguridad` (sonnet) | Guards de las rutas nuevas, comprador sin acceso, el cursor y el único `.or()` (sin inyección), `a`/`b` de Comparar (en preparación rechazada), nada de escritura en las rutas de lectura | — | A6 |
| **A8** | `pruebas` (haiku) | Pruebas integrales según `docs/pruebas/plan-integral.md`; informe VERDE/ÁMBAR/ROJO | — | A7 |
| **A9** | `documentador` | PLAN (versión y estado de 07k), DECISIONES 432 a 436, 438 y 439, CHANGELOG, checklist **AK** (hito de E2a), `APP_VERSION = "0.31.0 · M7 r"`, «Cambios respecto a la especificación (E2a)» en esta ficha | `docs/PLAN.md`, `docs/DECISIONES.md`, `docs/CHANGELOG.md`, `docs/pruebas/cowork-checklist.md`, `src/lib/version.ts`, esta ficha | A8 |
| **Publicación** | coordinador | Sin migración: publicar el código y verificar | — | A9 |

A2 y A3 van en paralelo después de A1; A4 y A5, en paralelo con ellas sobre los tipos.

**Consulta de A0** (solo lectura; se corre tal cual en el editor de SQL de Vector2 o con una conexión de solo lectura; no escribe nada):

```sql
begin read only;
-- 1. Eventos de la viva por tipo
select e.tipo, count(*) as eventos, min(e.created_at) as primero, max(e.created_at) as ultimo
  from public.proyeccion_eventos e join public.proyecciones p on p.id = e.proyeccion_id and p.es_viva
 group by e.tipo order by 2 desc;
-- 2. Cambios de la viva por objetivo
select c.objetivo, count(*) as cambios, count(distinct c.evento_id) as eventos, count(*) filter (where c.evento_id is null) as sin_evento
  from public.proyeccion_cambios c join public.proyecciones p on p.id = c.proyeccion_id and p.es_viva
 group by c.objetivo;
-- 3. Hallazgo 425: registros de tienda cuyo evento_id es de un evento que no les dejó cambio
select count(*) as registros_tienda_con_evento,
       count(*) filter (where not exists (select 1 from public.proyeccion_cambios c
                                           where c.fila_anio_id = a.id and c.evento_id = a.evento_id)) as sin_cambio_de_ese_evento
  from public.proyeccion_fila_anios a
  join public.proyeccion_filas f on f.id = a.fila_id
  join public.proyecciones p on p.id = f.proyeccion_id and p.es_viva
 where f.tienda_id is not null and a.evento_id is not null;
-- 4. Cambios por evento (I4: tamaño de los lotes)
select e.tipo, count(*) as eventos, max(x.n) as max_cambios, round(avg(x.n), 1) as media_cambios
  from (select evento_id, count(*) as n from public.proyeccion_cambios where evento_id is not null group by evento_id) x
  join public.proyeccion_eventos e on e.id = x.evento_id
 group by e.tipo order by 3 desc;
-- 5. M3: cambios cuyo autor de «antes» ya no existe
select count(*) as autores_borrados
  from public.proyeccion_cambios c
 where c.antes ->> 'decidido_por_id' is not null
   and not exists (select 1 from public.perfiles pe where pe.id = (c.antes ->> 'decidido_por_id')::uuid);
-- 6. Peso
select pg_size_pretty(pg_total_relation_size('public.proyeccion_cambios')) as cambios,
       pg_size_pretty(pg_total_relation_size('public.proyeccion_eventos')) as eventos;
rollback;
```

(Probada en la base local con migraciones hasta la `0056`: corre sin errores y sin filas, porque allí no hay proyecciones.)

#### 12.7.2 E2b · `0.32.0 · M7 s` (migración `07K2`, la `0057`; hito AM) · hecha el 2026-12-09

| T | Agente (modelo) | Qué | Archivos | Depende de |
|---|---|---|---|---|
| **B0** | `datos` (opus) | Migración `07K2` con la siguiente libre (hoy `0057_deshacer_evento.sql`): `deshacer_evento_proyeccion` (§12.2.1), y el índice y la función de lectura de §12.2.3 solo si la medición de A6 los pidió; poscondición y registro; humo; integración con dos conexiones; fila nueva en el registro de migraciones de PLAN §5; tipos de la RPC. Validación local dos veces detrás de la `0056` | `supabase/migrations/0057_deshacer_evento.sql` (nueva), `scripts/humo-0057.sql` (nuevo), `tests/integracion/deshacer.int.test.ts` (nuevo), `src/lib/supabase/database.types.ts`, `docs/PLAN.md` §5 | E2a publicada |
| **B1** | `backend` (opus) | Mudar `restaurarDecisionTienda` a `decision.ts` (la mesa la importa desde ahí) y dar a las dos funciones de restaurar `crecimiento_pct` opcional; extraer la parte pura de `propagarTienda` a una función común que usan `decidirTienda`, `decidirFila` (tienda) y el deshacer (R33) | `src/lib/proyeccion/decision.ts`, `src/lib/proyeccion/servicio-edicion.ts`, `src/lib/mesa/servicio-escribir.ts`, `tests/proyeccion.tienda-plan.test.ts` (nuevo) | E2a publicada (puede ir en paralelo con B0) |
| **B2** | `backend` (opus) | Tipos de la simulación; `deshacer-reglas.ts` (`planDeshacer`, formas, unidades completas de tienda, motivos, huella, `finales`, payload) y `servicio-deshacer.ts` (lee, idempotencia por autor y huella, `asegurarFotoReferencia`, RPC, traducción DE001 a DE009 y 40P01/55P03, `refrescarResumen`); ruta de deshacer; `DESHACER_DISPONIBLE = true` y `deshecho_por` en el Historial | `src/lib/proyeccion/tipos-viva.ts`, `src/lib/proyeccion/esquemas.ts`, `src/lib/proyeccion/deshacer-reglas.ts` (nuevo), `src/lib/proyeccion/servicio-deshacer.ts` (nuevo), `src/app/api/proyeccion/eventos/[eventoId]/deshacer/route.ts` (nueva), `src/lib/proyeccion/servicio-historial.ts` | B0, B1 |
| **B3** | `frontend` (opus) | Modal Deshacer/Rehacer; botones e insignia «Deshecho por …» en el panel Historial; botón en el último cambio del detalle de fila | `src/app/(app)/planificacion/proyeccion/deshacer-modal.tsx` (nuevo), `historial-panel.tsx`, `detalle-fila.tsx` | B2 (tipos); se integra con B2 |
| **B4** | `qa` | R17, R18, R19 (rutas), R23 a R26, R27 (`deshecho_por`), R31 (deshacer), R32 (modal), R33 y R34; humo e integración | `tests/proyeccion.deshacer*.test.ts`, `tests/proyeccion.viva.estatico.test.ts`, `tests/integracion/deshacer.int.test.ts` | B0 a B3 |
| **B5** | `seguridad` (sonnet) | Privilegios y `search_path` de la función, que la ruta no deje elegir filas ajenas (el payload lo arma el servidor), autor validado en SQL (`DE008`), que `repetida` solo responda al mismo perfil, ningún evento huérfano | — | B4 |
| **B6** | `pruebas` (haiku) | Pruebas integrales según `docs/pruebas/plan-integral.md`; informe VERDE/ÁMBAR/ROJO | — | B5 |
| **B7** | `documentador` | PLAN (versión, registro de la migración, estado de 07k), DECISIONES 425 a 431 y 437, CHANGELOG, checklist **AM** (hito de E2b), `APP_VERSION = "0.32.0 · M7 s"`, «Cambios respecto a la especificación (E2b)» en esta ficha | `docs/PLAN.md`, `docs/DECISIONES.md`, `docs/CHANGELOG.md`, `docs/pruebas/cowork-checklist.md`, `src/lib/version.ts`, esta ficha | B6 |
| **Publicación** | coordinador | Aplicar la `07K2` en Vector2 antes del código (inocua; md5 de la función igual al local, solo `service_role`), publicar el código, verificar | — | B7 |

B0 y B1 van en paralelo; B2 espera a los dos; B3 arranca con los tipos de B2.

### 12.8 Riesgos principales

| # | Riesgo | Mitigación |
|---|---|---|
| 1 | **El deshacer de tienda diverge de `decidirTienda`** (reescalado, D2, B2, estado de la tienda) | Una sola función pura extraída de `propagarTienda`, usada por los dos caminos, con R33 como prueba de que `decidirTienda` no cambió; `moverTotalTienda` para la forma «mover»; `DE007` y `DE009` como red en SQL |
| 2 | **`evento_id` no dice «quién tocó por última vez»** en filas de tienda (hallazgo 425) | Condición de estado (sin `decidido` en escaladas, I1) + «sin cambio posterior de otro evento», comprobada en TypeScript y otra vez bajo candado en SQL, más `updated_at` de toda pieza (B1) |
| 3 | Interbloqueo con lotes, mesa o el pase | Orden fila → hijas de la `0056`; registros y tiendas en el orden de la mesa; `asegurarFotoReferencia` antes; integración con dos conexiones; `409 operacion_cruzada` como último recurso |
| 4 | Javier confirma una vista previa vieja | Huella del plan; `409 vista_previa_vieja` y nueva simulación automática |
| 5 | «Deshacer» devuelve a «sin decidir» con una propuesta distinta de la que había | La vista previa muestra la propuesta de hoy; se avisa en el texto |
| 6 | Peso de Comparar (dos lecturas de ~4 500 filas y ~6 000 registros) | Caché por foto sin caducidad (inmutable) y por revisión en lo demás; `nivel = fila` acotado a una GML; medición en A6 |
| 7 | Seguimiento más lento por leer la viva | Caché por `id\|revision\|updated_at`; solo si la referencia no es la viva |
| 8 | Eventos de E1 con `resumen` incompleto o sin cambios (anteriores al paso) | `describirEvento` tolerante; `sin_cambios` explícito |
| 9 | Una rampa cambiada no se puede deshacer | Se dice en la pantalla, con la rampa de antes a la vista (decisión 438); P11 por si Javier lo pide (cambia el diseño) |
| 10 | **UX 5 se prepara en paralelo** y toca las tablas de Proyección (Matriz y Por línea, `tabla-filas.tsx`), donde E2a pone el chip | Quien cierre segundo rebasa sobre el primero; el chip es una celda más y no cambia la estructura de la tabla. Versiones: si UX 5 cierra entre E2a y E2b, toma `0.31.1 · UX 5` y E2b sigue en `0.32.0` |
| 11 | **Ciclo 40P01 con sentencias de varias filas de TypeScript** (M1) | Prueba en la integración; si se reproduce, `409 operacion_cruzada` sin escrituras a medias y se anota como riesgo compartido con lotes y mesa (que tienen la misma forma). No hay arreglo barato del lado de la función |
| 12 | E2a publica los tipos de deshacer sin usarlos | `deshacible` siempre `false` en E2a con la regla pura ya probada (R19); E2b solo cambia una constante y suma la ruta |

### 12.9 Versión y numeración

- **Versiones:** **E2a `0.31.0 · M7 r`** (menor porque suma rutas, regla de PLAN §5, aunque no lleve migración) y **E2b `0.32.0 · M7 s`** (menor: suma una ruta y una migración). Letras `r` y `s`, las siguientes libres de M7 (`o` reservada para E3a de 07j, `p` y `q` de E1 y E3). Si antes cierra otra versión menor, cada una toma la siguiente menor libre con su letra. UX 5 es un parche (`0.30.1` o `0.31.1 · UX 5`) y no mueve estas.
- **Migración:** solo E2b: `07K2`, la siguiente libre al cerrar (decisión 48); hoy, la `0057`. La decisión 348 («una sola migración») ya se amplió con la `0056` de E3; E2b suma la tercera.
- **Commits:** `M7:`.
- **Hitos:** sección **AK** del checklist para E2a y **AM** para E2b (AH es de E1, AI de E3, AJ de UX 3 y la **AL** la reserva UX 5).
- **Decisiones:** 425 a 439 (la 440 a la 450 son de UX 5; si hicieran falta más, desde la 451).

### 12.10 Decisiones nuevas (provisionales, 425 a 439; se registran con su número al construir)

E2a registró la 432 a la 436, la 438 y la 439; E2b, la 425 a la 431 y la 437, con sus notas «Al construir» en `docs/DECISIONES.md`. Todas están registradas; la siguiente libre es la 451.

- **425 · El deshacer decide «no cambió después» por estado, no por `evento_id`:** un registro se restaura si su decisión de hoy es la que dejó el evento (sin comparar la cifra cuando el evento la dejó escalada o sin decidir, porque el cálculo la reescribe sin dejar cambio) y no hay un cambio posterior de otro evento sobre él (`evento_id is distinct from X` y `created_at` mayor que el del último cambio de X). *Por qué:* `propagarTienda` reescribe el `evento_id` de todas las filas de la tienda en cada decisión de tienda sin cambiarles la decisión (§12.1, punto 4); con `evento_id = X` se negarían restauraciones válidas. *Descartado:* cambiar `propagarTienda` para que escriba `evento_id` solo en lo que cambia (toca todos los caminos de tienda y R8 sin ganancia para E2; queda como mejora posible).
- **426 · El deshacer es una función SQL atómica, `deshacer_evento_proyeccion` (`07K2`):** inserta el evento y escribe en una transacción, con las condiciones bajo candado y en el orden fila → hijas; compara el `updated_at` de toda pieza y el `calculado_at` y `hasta_periodo` de la proyección con los leídos al planificar; valida el autor (`DE008`). *Por qué:* un evento `deshacer` huérfano bloquearía para siempre ese deshacer (índice único e inmutabilidad); una unidad de tienda a medias rompería R12; «aplicar curva» o un cálculo cambian el registro sin dejar cambio en el historial. *Descartado:* el patrón de TypeScript de hoy (evento y después escrituras) y una transacción en TypeScript (no la hay con PostgREST).
- **427 · Unidades de restauración con forma:** `base`, `fila_tienda`, `mover` y `reescalar`, que se restauran enteras o no se restauran; la forma viaja en el resumen del deshacer para que el rehacer la use; las escaladas se reescalan, nunca se restauran una por una.
- **428 · No se deshace una decisión de tienda que cambió la rampa** (`motivo = rampa`). *Por qué:* la rampa no está en `proyeccion_cambios` (la `0055` registra decisión, origen y nota) y restaurar el total sin ella dejaría la tienda a medias. *(P11, cambia el diseño.)*
- **429 · Qué se escribe al restaurar:** con `restaurarDecision` y `restaurarDecisionTienda` (mudada a `decision.ts`), extendidas con `crecimiento_pct` opcional; `moverTotalTienda` en la forma «mover»; la cifra exacta de «antes»; B2 y D2 como derivados; firma de quien decidió esa cifra (nula con el nombre si su perfil ya no existe) con la fecha del deshacer, que es la única posible; `decision_lote_id` solo si el lote no se revirtió; `decision_ia_fila_id` en nulo, con rehacer que la repone desde el `resumen`. *Descartado:* `aplicarDecision` como `manual` y reponer el origen después (duplicaba lo que ya hacen las funciones de restaurar de 07h y 07j).
- **430 · Todo o nada con huella de vista previa, sin reintento automático, e idempotencia por autor y huella** (`409 vista_previa_vieja`, `409 datos_cambiaron`; `201 repetida` para el mismo usuario con la misma huella). *Por qué:* lo que se escribe tiene que ser lo que Javier vio, y un reintento de red no debe dar un error falso. *Descartado:* idempotencia por un id que genera el servidor en cada petición (no sobrevive a un reintento).
- **431 · El deshacer solo actúa sobre la viva;** el historial de una foto (también la `cierre_anio`) se lee pero no se deshace.
- **432 · Historial:** lista paginada de 50 con cursor estricto propio y un solo `.or()` por consulta, `descripcion` armada en el servidor, cuenta de cambios del resumen en los lotes y con `leerTodo` en el resto, `deshacible` a nivel de evento en la lista y por registro solo en la vista previa; panel con el `Modal` del kit (sin variante lateral nueva).
- **433 · Comparar suma lo guardado en TypeScript**, entre dos proyecciones cualesquiera (no la en preparación) en un año común, con el árbol de hoy incluidos los nodos inactivos y un grupo «Fuera del árbol de hoy», caché por foto sin caducidad y por `id|revision|updated_at` en lo demás; Excel en el navegador. *Descartado:* una función SQL de agregado (sin necesidad medida) y `tablero_proyeccion` (su forma es la de M14, no la de dos lados).
- **434 · «Plan vivo» del Seguimiento = plan anual de la viva por nodo**, con la misma regla de segmento, y su Δ frente al plan anual de la referencia; nulo si la referencia es la viva o de otro año. *(P10.)*
- **435 · Chip «Cambió desde …» en Por línea contra la foto de referencia de `(año, k')`**, con «Nueva desde …» para claves que no estaban; nada si la foto es la viva (R6).
- **436 · E2 se publica en dos entregas:** E2a `0.31.0 · M7 r` sin migración (Historial de solo lectura, Comparar, chip y Plan vivo; hito AK) y E2b `0.32.0 · M7 s` con la `07K2` (Deshacer y Rehacer; hito AM), sin índices nuevos salvo que la medición de E2a los pida. *Por qué:* lo de solo lectura no depende de la función y le sirve a Javier antes; el deshacer, que es lo delicado, se prueba aparte. *Descartado:* una sola entrega `0.31.0` con todo.
- **437 · La unidad de tienda lleva todos los registros activos de la tienda en los años tocados, y la función comprueba el estado final que calculó el plan** (total decidido, Σ fijadas y Σ vigente por `(tienda, año)`; con «mover», además `Σ fijadas ≤ D`), con `DE009`. *Por qué:* `propagarTienda` reescribe la tienda entera, y una fila fijada entre el plan y la función rompería el estado sin que lo vea una comprobación por registro. *Descartado:* exigir siempre `Σ fijadas ≤ D` (`escalarTienda` lo admite con `fijadas_exceden`, así que un estado de antes legítimo podría no cumplirlo).
- **438 · La decisión de tienda guarda en su evento la rampa de antes y la de después** (`resumen.rampa_antes`, `resumen.rampa_despues`) y el Historial las muestra. *Por qué:* deshacer una rampa queda fuera (428), pero saber a cuál volver cuesta una línea y ninguna migración. *(P11.)*
- **439 · «Ir a su deshacer» abre el lote concreto** (`?lote=` en Proyección, `?escritura=` en la Mesa). *Por qué:* el deshacer de lotes sigue en su módulo (P12), pero llegar a la lista sin el lote obligaba a buscarlo. *(P12.)*
