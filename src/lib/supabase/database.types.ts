/**
 * Tipos de la base de datos.
 *
 * COMO REGENERAR (nota de la 0035, 2026-11-04). El archivo parte de lo que entrega `generate_typescript_types` y lleva retoques a mano
 * (se listan abajo). Pasos: (1) aplicar la migracion en Vector2 con `execute_sql` y registrarla en `public.migraciones_aplicadas`;
 * (2) llamar `mcp__Supabase__generate_typescript_types` con `project_id = tzjsxzmsvvhxyiooihyq` (devuelve `{ "types": "..." }`; el texto
 * de `types` es el archivo); alternativa con la CLI: `npx supabase gen types typescript --project-id tzjsxzmsvvhxyiooihyq --schema public`;
 * (3) pasar prettier, conservar esta cabecera y correr `npx tsc --noEmit`.
 * El generador NO se puede guardar tal cual todavia: `npx tsc --noEmit` falla con 4 errores en `src/lib/compras/agrupadores/consultas.ts`
 * (lineas ~325, 330, 343 y 348) porque tipa como no nulos los argumentos que las funciones SQL admiten nulos (`guardar_viaje.p_revision`,
 * `guardar_embarque.p_revision`, `cambiar_estado_agrupador.p_motivo`, `asignar_viaje_compras.p_viaje`). Diferencias reales con el
 * generador al 2026-11-04 (todas deliberadas, el esquema coincide): (a) [resuelta por la 0060 de SEG 1: la tabla residual de pruebas
 * creada a mano ya no existe, el generador no la lista]; (b) esos 4 argumentos son `T | null` aqui y `T` alli; (c) `compra_embarques.periodo_llegada`
 * (columna generada) es `never` en Insert y Update aqui y `string | null` alli; (d) los argumentos vacios son `Record<PropertyKey, never>`
 * aqui y `never` alli; (e) el generador agrega `__InternalSupabase` y no pone `;`. Un test de deriva debe comparar tablas, columnas,
 * relaciones y funciones por estructura, no el texto.
 *
 * Actualizados el 2026-12-22 con la 0067 (M8 08p E2, importar la forma de pago; marcador `08P2`), APLICADA en `Vector2` (vector-two) el
 * 2026-12-22 con `execute_sql` (poscondiciones pasaron; md5 de `pg_get_functiondef` igual al local; registro en `migraciones_aplicadas`;
 * ninguna compra ni parte tocada). Bloques del generador de `Vector2` pasados al estilo del archivo: tres funciones que devuelven Json,
 * `importar_compra_con_pagos`, `completar_pagos_compra` y la interna `compra_escribir_pagos_si_faltan` (execute solo para service_role).
 * Ninguna tabla ni columna cambia. Diferencia deliberada (b): `p_motivo` es `string | null` aqui en las dos ultimas y `string` en el
 * generador. La 0066 no cambio ningun tipo.
 *
 * Actualizados el 2026-12-20 con la 0065 (M8 08p E1, forma de pago; marcador `08P1`), APLICADA en `Vector2` (vector-two) el
 * 2026-12-20 con `execute_sql` (poscondiciones pasaron; md5 de `pg_get_functiondef` de las seis funciones igual al local; registro en
 * `migraciones_aplicadas`; las 76 compras con `pagos_revision = 0`, `pagos_con_igv = false` y sin partes). Bloques del generador de
 * `Vector2` pasados al estilo del archivo: la tabla `compra_pagos` (sin `activo`; FK `compra_pagos_compra_id_fkey` a `compras` y
 * `compra_pagos_pagado_por_id_fkey` a `perfiles`, en `Relationships`), las columnas `compras.pagos_revision` (number) y
 * `compras.pagos_con_igv` (boolean), las dos con default (opcionales en Insert y Update), y seis funciones: `compra_pagos_foto(p_compra)
 * -> Json`, `compra_escribir_pagos(p_compra, p_pagos, p_admite_pagado?) -> undefined` (void), `guardar_pagos_compra(..., p_resumen?)
 * -> Json`, `marcar_pago_compra`, `desmarcar_pago_compra` y `crear_compra_con_pagos -> Json` (execute solo para service_role). Diferencia
 * deliberada (b): `guardar_pagos_compra.p_motivo` es `string | null` aqui (la funcion admite nulo en borrador) y `string` en el generador.
 *
 * Actualizados el 2026-12-18 con la 0064 (M8 08n, autoria de las marcas; marcador `08N1`), APLICADA en `Vector2` (vector-two) el
 * 2026-12-18 con `execute_sql` (poscondiciones de la migracion pasaron; registro en `migraciones_aplicadas`; 536 marcas, ninguna fila
 * tocada). El bloque lo escribio a mano `datos` al aplicarla. Agrega 3 columnas nulas, sin default, a `marcas`: `origen` (check
 * maestros | carga_venta | importador_compras), `perfil_id` (FK `marcas_perfil_id_fkey` a `perfiles`, on delete set null, en
 * `Relationships`) y `usuario_nombre` (1..120): `string | null` en Row, opcionales en Insert y Update. Ninguna funcion cambia. Lo
 * comprueba `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada con la 0064.
 *
 * Actualizados el 2026-12-17 con la 0063 (M8 08l2, Necesidades por temporada; marcador `08L2`), APLICADA en `Vector2` (vector-two) el
 * 2026-12-17 con `execute_sql` (poscondiciones de la migracion pasaron; md5 de `prosrc` igual al del repo; registro en
 * `migraciones_aplicadas`). El bloque lo escribio a mano `datos` antes de aplicarla. Agrega 3 columnas a `necesidades_parametros`:
 * `fin_verano` y `fin_invierno` (smallint not null, default 4 y 9) y `objetivo_fuera` (numeric(3,1) not null, default 5.0): `number` en
 * Row, opcionales en Insert y Update. `guardar_parametros_necesidades` mantiene firma y retorno (execute solo para service_role). Lo
 * comprueba `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada con la 0063.
 *
 * Actualizados el 2026-12-17 con la 0062 (M8 08m E2, Partir ingreso; marcador `08M1`; escrita como 0063 provisional), APLICADA en
 * `Vector2` (vector-two) el 2026-12-17 con `execute_sql` (md5 de `prosrc` igual al del repo). El bloque lo escribio a mano `datos` antes
 * de aplicarla; regenerado despues con `generate_typescript_types`, el generador da la misma firma: `embarque_partir(p_plan, p_actor) ->
 * Json` (execute solo para service_role). Ninguna tabla ni columna cambia.
 *
 * Actualizados el 2026-12-16 con la 0061 (M8 08l, Necesidades de compra; marcador `08L1`), APLICADA en `Vector2` (vector-two) el
 * 2026-12-16 con `execute_sql`. Los bloques los escribio a mano el `backend` desde la ficha 08l §2.3 antes de aplicarla; tras aplicarla se
 * regenero con `generate_typescript_types` de `Vector2` y, normalizado el formato nuevo del generador (ver la nota de la 0048), los
 * bloques coinciden exactamente: la tabla `necesidades_parametros` (versionada y de solo insercion, 12 columnas, sin `activo` ni
 * `updated_at`, FK `perfil_id` a `perfiles` en `Relationships`) y la funcion `guardar_parametros_necesidades(p_base_version, p_parametros,
 * p_actor) -> Json`. Las funciones de los triggers no aparecen en los tipos. Tablas (83) y funciones (102) iguales a las del generador.
 *
 * Actualizados el 2026-12-16 con la 0059 y la 0060 (SEG 1, `0.36.0 · SEG 1`), APLICADAS en `Vector2` (vector-two) el 2026-12-16 con
 * `execute_sql`, a partir de `generate_typescript_types` de `Vector2` (bloques del generador pasados al estilo del archivo). La 0059 agrega
 * 1 tabla, `usuario_eventos` (de solo insercion, SIN FK a proposito: `Relationships: []`), y 1 funcion `(p) -> Json`,
 * `guardar_perfil_usuario` (execute para service_role); sus tres funciones de trigger no aparecen en los tipos. La 0060 borra la
 * tabla residual de pruebas: el generador ya no la lista, asi que la diferencia deliberada (a) de abajo desaparece y
 * `TABLAS_SOLO_EN_PRODUCCION` de `tests/integracion/deriva-tipos.int.test.ts` queda vacio.
 *
 * Actualizados A MANO el 2026-12-12 con la 0058 (M7, avance del calculo para la barra de «Recalcular»), sin el generador. La 0058 esta
 * APLICADA en `Vector2` (vector-two) desde el 2026-12-13. Agrega 1 columna: `proyecciones.calculo_avance` (jsonb, nula: `Json | null` en
 * Row, opcional en Insert y Update). Recrea el trigger `set_updated_at` de `proyecciones` con un `when` (no cambia tipos). Ninguna funcion
 * cambia.
 *
 * Actualizados A MANO el 2026-12-09 con la 0057 (07k E2b, deshacer un evento de la proyeccion viva), sin el generador (validada solo en
 * la base local; NO aplicada en `Vector2`, cuyo generador aun no la ve). Solo agrega 1 funcion `(p) -> Json`: `deshacer_evento_proyeccion`
 * (execute para service_role). Ninguna tabla ni columna cambia. Lo comprueba `tests/integracion/deriva-tipos.int.test.ts` contra la base
 * local migrada con la 0057.
 *
 * Actualizados A MANO el 2026-12-08 con la 0056 (07k E3, cambio de anio de la proyeccion viva), sin el generador (validada solo en la
 * base local; NO aplicada en `Vector2`, cuyo generador aun no la ve). Solo agrega 2 funciones `(p) -> Json`: `registrar_herencia_anio` y
 * `pasar_viva` (execute para service_role). Ninguna tabla ni columna cambia. Lo comprueba `tests/integracion/deriva-tipos.int.test.ts`
 * contra la base local migrada con la 0056.
 *
 * Actualizados A MANO el 2026-12-08 con la 0055 (07k E1, una sola proyeccion viva), sin el generador (validada en la base local; NO
 * aplicada en `Vector2`, cuyo generador aun no la ve). Los bloques se generaron desde `information_schema` de la base local migrada,
 * con el mismo formato. Hay 4 tablas nuevas: `proyeccion_eventos` (de solo insercion; `lote_id` SIN FK, a proposito), `proyeccion_cambios` (de
 * solo insercion), `proyeccion_fotos_referencia` y `proyeccion_revision`. Hay columnas nuevas en `proyecciones` (`es_viva`, `foto_motivo`,
 * `foto_de_id`, `foto_huella`, `foto_tomada_at`, `foto_por_id`, `foto_por_nombre` y `calculo_incompleto`), `evento_id` en
 * `proyeccion_fila_anios` y `proyeccion_tiendas`, y `foto_id` en `aprobaciones_direccion` (opcional al insertar: su default lee una
 * bandera de la transaccion). Hay 4 funciones `(p) -> Json`: `tomar_foto_proyeccion`, `aprobar_direccion_con_foto`,
 * `pasar_a_proyeccion_viva` y `revertir_paso_a_viva` (estas dos sin `execute` para service_role: solo las invoca el dueño). Las que
 * reemplaza (`aplicar_lote_proyeccion`, `devolver_cola_larga`, `aplicar_decision_mesa` y `flujo_huella_base`) mantienen firma y
 * retorno. Lo comprueba `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada con la 0055.
 *
 * Actualizados A MANO el 2026-12-08 con la 0054 (M8 08h T1, etapas de una compra), sin el generador (validada en la base local; se
 * aplica en `Vector2` al publicar): `compras.etapa` (text not null SIN default: la pone el trigger `compras_etapa_coherente`, pero el
 * generador la marca obligatoria en Insert; nadie inserta compras desde TypeScript, solo las funciones), `compras.etapa_desde`
 * (timestamptz, default now()) y `compras.sin_aprobacion` (boolean, default false); 2 tablas nuevas (`compra_aprobadores`, con FK a
 * `perfiles`; `compra_etapa_cambios`, de solo insercion, con FK a `compras`, `compra_eventos` y `perfiles`; ambas en `Relationships`) y 3
 * funciones: `cambiar_etapa_compra(p_compra, p_revision, p_accion, p_motivo, p_sustitucion, p_actor) -> Json`,
 * `compra_registrar_etapa(...) -> string` (ayudante interno) y `compras_migrar_etapas() -> Json` (backfill). Las demas funciones que
 * reemplaza la 0054 conservan firma y retorno. `p_motivo`, `p_desde` y `p_evento` son `T | null` (diferencia deliberada (b)).
 * Comprobado con `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada. Agregado 12 de la 0054 (correccion del
 * 2026-12-08, freno atomico): tabla `compra_correo_sa_intentos` (FK a `compras`, `compra_eventos` y `perfiles`) y la funcion
 * `reservar_envio_correo_sa(p_compra, p_revision, p_canal, p_actor) -> Json`.
 * (Mezcla de `claude/m7k` en `claude/m8h`, 2026-12-08: el archivo es la union de los bloques de la 0054 y de la 0055; la deriva
 * se comprobo contra una base local con las dos migraciones.)
 *
 * Revisados A MANO el 2026-12-07 con la 0053 (M0 00b T1, rol `gerente_compras`), sin el generador (validada en la base local; la aplica
 * el coordinador en `Vector2`): NO cambian. La 0053 solo amplia tres `check` (`perfiles_rol_check`, `revisiones_seguimiento_rol_check`,
 * `decisiones_lamina_rol_check`), que el generador no refleja (`rol` sigue siendo `string` en `perfiles`, `revisiones_seguimiento`,
 * `decisiones_lamina` y `aprobaciones_direccion`), y reemplaza con la MISMA firma y retorno `agrupador_responsable_asignable(p_perfil)
 * -> boolean`, `guardar_corrida_mesa(p)`, `registrar_decision_lamina(p)` y `aplicar_decision_mesa(p)` (las tres `-> Json`). Sin tablas,
 * columnas, relaciones ni funciones nuevas. La lista de roles valida vive en `src/lib/auth/roles.ts` (`ROLES`), no en estos tipos.
 * Comprobado con `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada con la 0053.
 *
 * Actualizados A MANO el 2026-12-07 con la 0052 (M15 E1, precios objetivo), sin el generador (la 0052 se valido en la base local y la
 * aplica el coordinador en `Vector2`): 3 tablas nuevas (`precios_objetivo`, con FK a `genero_mundo_linea`, `agrupaciones_marca` y
 * `perfiles`; `precio_objetivo_eventos`, de solo insercion, con FK a `precios_objetivo` y `perfiles`; `parametros_teoricos`, versionada y
 * de solo insercion, con FK a `perfiles`; todas en `Relationships`) y 5 funciones: `precio_objetivo_resumen(p_accion, p_antes, p_despues)
 * -> string` (ayudante) y `guardar_precio_objetivo(p_gml, p_agrupacion, p_revision, p_valores, p_actor)`, `quitar_precio_objetivo(p_id,
 * p_revision, p_actor)`, `importar_precios_objetivo(p_filas, p_archivo, p_actor)` y `guardar_parametros_teoricos(p_base_version,
 * p_parametros, p_actor)`, todas `-> Json`. `guardar_precio_objetivo.p_revision` es `number | null` (nula = la combinacion nunca tuvo
 * fila; diferencia deliberada (b)). Comprobado con `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada. Al
 * aplicarla en `Vector2`, compararlos con `generate_typescript_types`.
 *
 * Actualizados el 2026-12-04 con la 0048 (M8 08f, `0.22.4 · M8 f`: validación de embarques, aplicada en `Vector2` con `execute_sql`),
 * a partir de `generate_typescript_types` de `Vector2`: la tabla `compra_embarque_validaciones` (FK a `compra_embarques` y dos a
 * `perfiles`, en `Relationships`) y las funciones `embarque_validar(p_embarque_id, p_revision, p_huella, p_unidades, p_resumen, p_nota,
 * p_actor) -> Json` y `embarque_quitar_validacion(p_embarque_id, p_validacion_id, p_actor) -> Json`; los bloques son los del generador
 * pasados al estilo del archivo y `p_nota` es `string | null` (la función admite nula; diferencia deliberada (b)). El generador de esa fecha
 * ya trae un formato nuevo (`ComputedFields: never` en cada tabla, `NonNullable<Json>` en las columnas jsonb no nulas y
 * `__InternalSupabase.PostgrestVersion = "14.18"`): no se adopta todavía (cambia el archivo entero sin cambiar el esquema). Normalizado ese
 * formato, la comparación con el archivo solo deja el orden de las columnas y las diferencias deliberadas de arriba; 0044 a 0046 ya
 * estaban al día. Comprobado con `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada.
 *
 * Actualizados A MANO el 2026-12-04 con la 0049 (M8 08g, `0.23.0 · M8 g`: captura manual de compras), aplicada y verificada en `Vector2`
 * (md5 de `pg_get_functiondef` igual al local): solo 5 funciones nuevas, todas `Returns: Json` (`crear_compra(p_actor, p_compra)`,
 * `editar_compra`, `guardar_linea`, `quitar_linea` y `confirmar_compra`). Los argumentos que la funcion admite nulos van `T | null` y
 * `p_resumen` (con `default null`) es opcional, como en las notas de arriba. Sin tablas ni columnas nuevas.
 *
 * Actualizados A MANO el 2026-12-02 con la 0043 (M7 07i, `0.21.0 · M7 j`: seguimiento mensual), sin el generador (la 0043 se valido en
 * local y la aplica el coordinador en `Vector2`): la tabla `revisiones_seguimiento` (de solo insercion, con FK a `proyecciones`,
 * `generos`, `mundos`, `genero_mundo_linea` y `perfiles`, en `Relationships`) y la funcion `venta_seguimiento(p) -> Json`
 * (`{ cargas, claves, grupos, u }`, ficha 07i 2.3). `devolver_cola_larga` cambia de cuerpo (S1 y S2) pero no de firma. Nada del
 * `database.types.ts` del stash de «reaceptar» (abandonada). Al aplicarla en `Vector2`, compararlos con `generate_typescript_types`.
 *
 * Actualizados A MANO el 2026-12-02 con la 0046 (M7 07j E2, `0.22.2 · M7 m`: escritura de la mesa), sin el generador (la 0046 se
 * valido en local y la aplica el coordinador en `Vector2`): `proyeccion_lote_filas.objetivo` (text null), `tienda_id` (uuid null, FK a
 * `tiendas`) y `decision_lamina_id` (uuid null, FK a `decisiones_lamina`), con sus `Relationships`, y las funciones
 * `aplicar_decision_mesa(p) -> Json` y `respuesta_decision_mesa(p_lote_id, p_repetido) -> Json`. `tablero_proyeccion` cambia de cuerpo
 * (clase `mesa`), no de firma. Comprobado con `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada.
 *
 * Actualizados A MANO el 2026-11-24 con la 0042 (M7 07h, entrega previa 0.20.0 · M7 i: devolver la cola larga heredada), sin el
 * generador (la 0042 se valido en local y la aplica el coordinador en `Vector2` despues de revisarla): `proyeccion_lote_filas.anterior`
 * (jsonb null), `proyeccion_lotes.deshace_lote_id` (uuid null, FK restrict a `proyeccion_lotes`, en `Relationships`) y la funcion
 * `devolver_cola_larga(p) -> Json`. Comprobado con `tests/integracion/deriva-tipos.int.test.ts` contra la base local migrada. Al aplicarla
 * en `Vector2`, compararlos con `generate_typescript_types`.
 *
 * Actualizados el 2026-11-10 con la 0041 (M14, tablero de direccion, aplicada completa en `Vector2`), a partir de `generate_typescript_types`
 * de `Vector2`: 1 tabla nueva (`aprobaciones_direccion`, de solo insercion, con FK a `perfiles` y a `proyecciones`; el bloque es el del
 * generador tal cual, con prettier) y 4 funciones (`huella_proyeccion(p_proyeccion_id) -> string`, `tablero_proyeccion(p, p_proyeccion_id)
 * -> Json`, `tablero_venta(p) -> Json` y `registrar_aprobacion_direccion(p) -> Json`). Comparado por estructura con el generador entero:
 * fuera de la 0041 solo quedan las diferencias deliberadas de la nota de arriba, que desde la 0038 y la 0039 alcanzan tambien a
 * `editar_oc_compra` (`p_antes`, `p_motivo`, `p_numero_oc`), `editar_ficha_linea` (`p_descripcion`, `p_modelo`), `guardar_proveedor`
 * (`p_id`, `p_revision`) y a la columna generada `compra_paquetes.periodo_ingreso`. La 0040 (privilegios) no cambia tipos.
 *
 * Actualizados a mano el 2026-11-06 con la 0039 (08c E1, proveedores y fotos de compras): 3 tablas nuevas (`proveedor_contactos`,
 * `proveedor_eventos`, de solo insercion, y `compra_linea_fotos`), 12 columnas nuevas en `proveedores` (`direccion`, `region`,
 * `puerto_embarque`, `incoterm`, `moneda`, `plazo_produccion_dias`, `plazo_transito_dias`, `condiciones_pago`, `revision`, `updated_by_id`,
 * `updated_by_nombre`, `clave_origen`), `compra_lineas.descripcion` y `.modelo`, y 9 funciones (`proveedor_foto`, `guardar_proveedor`,
 * `cambiar_activo_proveedor`, `eliminar_proveedor`, `agregar_foto_linea`, `quitar_foto_linea`, `traer_fotos_linea`, `editar_ficha_linea` y
 * `fotos_huerfanas`, todas con `Returns: Json`). El bucket de Storage no aparece en estos tipos (es del esquema `storage`).
 *
 * Actualizados a mano el 2026-11-04 con la 0033 (M7 07f, venta por tienda en Crecimientos, aplicada en `Vector2`): solo la funcion de lectura
 * `venta_tienda_nodos(p_gml_ids uuid[], p_desde date, p_hasta date) -> Json` (`{ series: [{ t, p, u, s }], cargas: { 'aaaa-mm': carga_id } }`).
 * Sin tablas ni columnas nuevas. Firma tomada de `pg_proc` de `Vector2` (no se regenero el archivo entero).
 *
 * Actualizados a mano el 2026-11-04 con la 0032 (M8 08b-1, agrupadores de compras): 5 tablas nuevas (`compra_viajes`, `compra_embarques` con
 * `periodo_llegada` generada, `compra_paquetes`, `compra_entrega_asignaciones` y `compra_agrupador_eventos`, de solo insercion), las columnas
 * `compras.viaje_id` y `compra_linea_recepciones.asignacion_id` (uuid null con FK) y 15 funciones (`guardar_viaje`, `guardar_embarque`,
 * `guardar_paquete`, `cambiar_estado_agrupador`, `asignar_viaje_compras`, `agrupador_mover_entregas`, `aplicar_movimiento_agrupador`,
 * `importar_agrupadores`, `compra_foto_entregas`, `agrupadores_desalineados` y 5 ayudantes `agrupador_*`). PENDIENTE: en `Vector2` solo se
 * aplicaron las tablas, columnas, triggers y las funciones hasta `asignar_viaje_compras` (el `execute_sql` de `agrupador_mover_entregas`, que
 * contiene `delete`, espero una confirmacion que no llego); faltan `agrupador_mover_entregas`, `aplicar_movimiento_agrupador`,
 * `importar_agrupadores` y el RLS/permisos de las 5 tablas. Al terminar de aplicarla hay que compararlos con `generate_typescript_types`.
 *
 * Verificados el 2026-11-03 contra `generate_typescript_types` de `Vector2` (0031 M7 07g, aprobacion en bloque, aplicada): 2 tablas nuevas
 * (`proyeccion_lotes` y `proyeccion_lote_filas`, de solo insercion), `proyeccion_fila_anios.decision_lote_id` (uuid null, FK diferible a
 * `proyeccion_lotes`) y las funciones `aplicar_lote_proyeccion(p) -> Json` y `respuesta_lote_proyeccion(p_lote_id, p_repetido) -> Json`.
 * El generador ademas listaba la tabla residual de pruebas (borrada por la 0060), ordena las columnas alfabeticamente y escribe
 * `Args: never`: aqui solo cambia lo que toca la 0031.
 *
 * Verificados el 2026-10-31 contra `generate_typescript_types` de `Vector2` (0030 M7 07e, propuesta de la IA, aplicada): 8 tablas
 * nuevas (`ia_evaluaciones`, `ia_configuraciones`, `ia_corridas`, `ia_corrida_gms`, `ia_entradas`, `ia_llamadas`, `ia_propuestas_gm`,
 * `ia_propuestas_filas`), `proyeccion_fila_anios.decision_ia_fila_id` (uuid null, FK a `ia_propuestas_filas`) y las funciones
 * `venta_lineas_ia` y `registrar_propuesta_ia_gm`. Neutral al proveedor: `proveedor` y `modelo` son `string` libres. El generador
 * ademas listaba la tabla residual de pruebas (borrada por la 0060) y ordena las columnas alfabeticamente: aqui solo cambian lo que
 * toca la 0030.
 *
 * Actualizados a mano el 2026-10-27 con la 0025 (M8 0.13.0: tablas `proveedores`, `compras`, `compra_lineas`, `compra_linea_entregas`,
 * `compra_linea_repartos`, `compra_linea_recepciones`, `compra_eventos` y `flujo_parametros`, y las funciones `stock_flujo`, `flujo_huella_base`,
 * `compra_foto`, `compra_recalcular_estado`, `importar_compra`, `registrar_recepciones`, `quitar_recepcion` y `cancelar_compra`). PENDIENTE: la 0025
 * aun no esta aplicada en `Vector2` (el `execute_sql` espero una confirmacion que no llego); al aplicarla hay que compararlos con
 * `generate_typescript_types`.
 *
 * Verificados el 2026-10-30 (0029 M6 06e: `crecimientos_genero_mundo.sobre_base` (text not null default 'bruta'),
 * `proyeccion_crecimientos.sobre_base` (text null) y seis columnas nuevas de `factores_volumen_atipico`: `formula`, `ratio_volumen`,
 * `ratio_control`, `huella_composicion`, `aplicado_huella` y `diagnostico`; `venta_genero_mundo` conserva firma `(p_desde) -> Json`).
 *
 * Verificados el 2026-10-27 (0027 M6 06d: tabla `crecimientos_genero_mundo`, `proyeccion_crecimientos.crecimiento_id` y
 * `.version`, y la funcion `venta_genero_mundo`; antes, 0024 M12: `repartos_marca_barrido.temporadas_usadas`; y 0023 M7 07c:
 * `proyeccion_crecimientos`, `proyeccion_fila_anios.base_siguiente` y `.base_normalizada`) contra
 * `generate_typescript_types` del proyecto Supabase `Vector2` (ref tzjsxzmsvvhxyiooihyq): mismas tablas, vistas, funciones,
 * columnas, obligatoriedad y claves foráneas. Se actualizan a mano (estilo de este archivo)
 * después de cada migración y se comparan con el generador.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      agrupacion_estacionalidad_genero: {
        Row: {
          agrupacion_estacionalidad_id: string;
          created_at: string;
          genero_id: string;
          id: string;
          updated_at: string;
        };
        Insert: {
          agrupacion_estacionalidad_id: string;
          created_at?: string;
          genero_id: string;
          id?: string;
          updated_at?: string;
        };
        Update: {
          agrupacion_estacionalidad_id?: string;
          created_at?: string;
          genero_id?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agrupacion_estacionalidad_genero_agrupacion_id_fkey";
            columns: ["agrupacion_estacionalidad_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_estacionalidad";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agrupacion_estacionalidad_genero_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
        ];
      };
      agrupaciones_estacionalidad: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          descripcion: string | null;
          id: string;
          nombre: string;
          orden: number;
          temporada: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          descripcion?: string | null;
          id?: string;
          nombre: string;
          orden?: number;
          temporada?: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          descripcion?: string | null;
          id?: string;
          nombre?: string;
          orden?: number;
          temporada?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      agrupaciones_marca: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          id: string;
          nombre: string;
          orden: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          id?: string;
          nombre: string;
          orden?: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          id?: string;
          nombre?: string;
          orden?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      agrupaciones_talla: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          id: string;
          nombre: string;
          orden: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          id?: string;
          nombre: string;
          orden?: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          id?: string;
          nombre?: string;
          orden?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      aprobaciones_direccion: {
        Row: {
          activo: boolean;
          anio_en_curso: number;
          comentario: string | null;
          created_at: string;
          estado_proyeccion: string;
          foto_id: string | null;
          huella: string;
          id: string;
          motivo: string | null;
          perfil_id: string | null;
          proyeccion_id: string;
          resultado: string;
          resumen: Json;
          rol: string;
          updated_at: string;
          usuario_nombre: string;
        };
        Insert: {
          activo?: boolean;
          anio_en_curso: number;
          comentario?: string | null;
          created_at?: string;
          estado_proyeccion: string;
          foto_id?: string | null;
          huella: string;
          id?: string;
          motivo?: string | null;
          perfil_id?: string | null;
          proyeccion_id: string;
          resultado: string;
          resumen: Json;
          rol: string;
          updated_at?: string;
          usuario_nombre: string;
        };
        Update: {
          activo?: boolean;
          anio_en_curso?: number;
          comentario?: string | null;
          created_at?: string;
          estado_proyeccion?: string;
          foto_id?: string | null;
          huella?: string;
          id?: string;
          motivo?: string | null;
          perfil_id?: string | null;
          proyeccion_id?: string;
          resultado?: string;
          resumen?: Json;
          rol?: string;
          updated_at?: string;
          usuario_nombre?: string;
        };
        Relationships: [
          {
            foreignKeyName: "aprobaciones_direccion_foto_id_fkey";
            columns: ["foto_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "aprobaciones_direccion_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "aprobaciones_direccion_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      cargas_venta_stock: {
        Row: {
          archivo_nombre: string | null;
          costo_vendido: number | null;
          created_at: string;
          estado: string;
          filas: number | null;
          id: string;
          limpiada_at: string | null;
          perfil_id: string | null;
          periodo: string;
          publicada_at: string | null;
          reporte: Json;
          stock_unidades: number | null;
          stock_valorizado: number | null;
          unidades: number | null;
          updated_at: string;
          usuario_nombre: string | null;
          venta_soles: number | null;
        };
        Insert: {
          archivo_nombre?: string | null;
          costo_vendido?: number | null;
          created_at?: string;
          estado?: string;
          filas?: number | null;
          id?: string;
          limpiada_at?: string | null;
          perfil_id?: string | null;
          periodo: string;
          publicada_at?: string | null;
          reporte?: Json;
          stock_unidades?: number | null;
          stock_valorizado?: number | null;
          unidades?: number | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          venta_soles?: number | null;
        };
        Update: {
          archivo_nombre?: string | null;
          costo_vendido?: number | null;
          created_at?: string;
          estado?: string;
          filas?: number | null;
          id?: string;
          limpiada_at?: string | null;
          perfil_id?: string | null;
          periodo?: string;
          publicada_at?: string | null;
          reporte?: Json;
          stock_unidades?: number | null;
          stock_valorizado?: number | null;
          unidades?: number | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          venta_soles?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "cargas_venta_stock_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_agrupador_eventos: {
        Row: {
          causa: string | null;
          accion: string;
          antes: Json | null;
          compras: Json;
          created_at: string;
          despues: Json | null;
          embarque_id: string | null;
          id: string;
          motivo: string | null;
          paquete_id: string | null;
          perfil_id: string | null;
          resumen: string | null;
          usuario_nombre: string | null;
          viaje_id: string | null;
        };
        Insert: {
          causa?: string | null;
          accion: string;
          antes?: Json | null;
          compras?: Json;
          created_at?: string;
          despues?: Json | null;
          embarque_id?: string | null;
          id?: string;
          motivo?: string | null;
          paquete_id?: string | null;
          perfil_id?: string | null;
          resumen?: string | null;
          usuario_nombre?: string | null;
          viaje_id?: string | null;
        };
        Update: {
          causa?: string | null;
          accion?: string;
          antes?: Json | null;
          compras?: Json;
          created_at?: string;
          despues?: Json | null;
          embarque_id?: string | null;
          id?: string;
          motivo?: string | null;
          paquete_id?: string | null;
          perfil_id?: string | null;
          resumen?: string | null;
          usuario_nombre?: string | null;
          viaje_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compra_agrupador_eventos_embarque_id_fkey";
            columns: ["embarque_id"];
            isOneToOne: false;
            referencedRelation: "compra_embarques";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_agrupador_eventos_paquete_id_fkey";
            columns: ["paquete_id"];
            isOneToOne: false;
            referencedRelation: "compra_paquetes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_agrupador_eventos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_agrupador_eventos_viaje_id_fkey";
            columns: ["viaje_id"];
            isOneToOne: false;
            referencedRelation: "compra_viajes";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_aprobadores: {
        Row: {
          activo: boolean;
          created_at: string;
          email: string | null;
          id: string;
          nombre: string | null;
          paso: string;
          perfil_id: string | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          email?: string | null;
          id?: string;
          nombre?: string | null;
          paso: string;
          perfil_id?: string | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          email?: string | null;
          id?: string;
          nombre?: string | null;
          paso?: string;
          perfil_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_aprobadores_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_cierres_llegada: {
        Row: {
          activo: boolean;
          compra_id: string | null;
          compras: Json;
          created_at: string;
          embarque_id: string | null;
          estado_embarque_antes: string | null;
          estado_embarque_despues: string | null;
          id: string;
          k_prima: string;
          lote_id: string;
          motivo_reversion: string | null;
          nota: string | null;
          paquete_id: string | null;
          paquete_ingreso_fijado: string | null;
          perfil_id: string | null;
          revertido_at: string | null;
          revertido_por_id: string | null;
          revertido_por_nombre: string | null;
          tipo: string;
          unidades: number;
          updated_at: string;
          usuario_nombre: string;
        };
        Insert: {
          activo?: boolean;
          compra_id?: string | null;
          compras?: Json;
          created_at?: string;
          embarque_id?: string | null;
          estado_embarque_antes?: string | null;
          estado_embarque_despues?: string | null;
          id?: string;
          k_prima: string;
          lote_id: string;
          motivo_reversion?: string | null;
          nota?: string | null;
          paquete_id?: string | null;
          paquete_ingreso_fijado?: string | null;
          perfil_id?: string | null;
          revertido_at?: string | null;
          revertido_por_id?: string | null;
          revertido_por_nombre?: string | null;
          tipo: string;
          unidades: number;
          updated_at?: string;
          usuario_nombre: string;
        };
        Update: {
          activo?: boolean;
          compra_id?: string | null;
          compras?: Json;
          created_at?: string;
          embarque_id?: string | null;
          estado_embarque_antes?: string | null;
          estado_embarque_despues?: string | null;
          id?: string;
          k_prima?: string;
          lote_id?: string;
          motivo_reversion?: string | null;
          nota?: string | null;
          paquete_id?: string | null;
          paquete_ingreso_fijado?: string | null;
          perfil_id?: string | null;
          revertido_at?: string | null;
          revertido_por_id?: string | null;
          revertido_por_nombre?: string | null;
          tipo?: string;
          unidades?: number;
          updated_at?: string;
          usuario_nombre?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_cierres_llegada_compra_id_fkey";
            columns: ["compra_id"];
            isOneToOne: false;
            referencedRelation: "compras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_cierres_llegada_embarque_id_fkey";
            columns: ["embarque_id"];
            isOneToOne: false;
            referencedRelation: "compra_embarques";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_cierres_llegada_paquete_id_fkey";
            columns: ["paquete_id"];
            isOneToOne: false;
            referencedRelation: "compra_paquetes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_cierres_llegada_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_cierres_llegada_revertido_por_id_fkey";
            columns: ["revertido_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_embarque_validaciones: {
        Row: {
          activo: boolean;
          created_at: string;
          embarque_id: string;
          fin: string | null;
          fin_at: string | null;
          fin_por_id: string | null;
          fin_por_nombre: string | null;
          id: string;
          nota: string | null;
          resumen: Json;
          unidades_por_ingresar: number;
          updated_at: string;
          validado_huella: string;
          validado_por_id: string | null;
          validado_por_nombre: string;
          validado_revision: number;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          embarque_id: string;
          fin?: string | null;
          fin_at?: string | null;
          fin_por_id?: string | null;
          fin_por_nombre?: string | null;
          id?: string;
          nota?: string | null;
          resumen?: Json;
          unidades_por_ingresar: number;
          updated_at?: string;
          validado_huella: string;
          validado_por_id?: string | null;
          validado_por_nombre: string;
          validado_revision: number;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          embarque_id?: string;
          fin?: string | null;
          fin_at?: string | null;
          fin_por_id?: string | null;
          fin_por_nombre?: string | null;
          id?: string;
          nota?: string | null;
          resumen?: Json;
          unidades_por_ingresar?: number;
          updated_at?: string;
          validado_huella?: string;
          validado_por_id?: string | null;
          validado_por_nombre?: string;
          validado_revision?: number;
        };
        Relationships: [
          {
            foreignKeyName: "compra_embarque_validaciones_embarque_id_fkey";
            columns: ["embarque_id"];
            isOneToOne: false;
            referencedRelation: "compra_embarques";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_embarque_validaciones_fin_por_id_fkey";
            columns: ["fin_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_embarque_validaciones_validado_por_id_fkey";
            columns: ["validado_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_correo_sa_intentos: {
        Row: {
          canal: string;
          cerrado_at: string | null;
          compra_id: string;
          created_at: string;
          estado: string;
          evento_id: string | null;
          id: string;
          perfil_id: string | null;
          revision: number;
        };
        Insert: {
          canal: string;
          cerrado_at?: string | null;
          compra_id: string;
          created_at?: string;
          estado?: string;
          evento_id?: string | null;
          id?: string;
          perfil_id?: string | null;
          revision: number;
        };
        Update: {
          canal?: string;
          cerrado_at?: string | null;
          compra_id?: string;
          created_at?: string;
          estado?: string;
          evento_id?: string | null;
          id?: string;
          perfil_id?: string | null;
          revision?: number;
        };
        Relationships: [
          {
            foreignKeyName: "compra_correo_sa_intentos_compra_id_fkey";
            columns: ["compra_id"];
            isOneToOne: false;
            referencedRelation: "compras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_correo_sa_intentos_evento_id_fkey";
            columns: ["evento_id"];
            isOneToOne: false;
            referencedRelation: "compra_eventos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_correo_sa_intentos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_embarques: {
        Row: {
          fecha_ingreso_estimada: string | null;
          fecha_inicio_operativo_estimada: string | null;
          fecha_puerto_estimada: string | null;
          hito_confirmado: string | null;
          hora_inicio_operativo: string | null;
          origen: string | null;
          activo: boolean;
          codigo: string;
          created_at: string;
          estado: string;
          fecha_llegada_estimada: string;
          fecha_llegada_real: string | null;
          fecha_salida_estimada: string | null;
          id: string;
          nombre: string;
          nota: string | null;
          perfil_id: string | null;
          periodo_llegada: string | null;
          puerto_embarque: string | null;
          referencia_logistica: string | null;
          responsable_id: string | null;
          revision: number;
          tipo: string;
          updated_at: string;
          updated_by_id: string | null;
          updated_by_nombre: string | null;
          usuario_nombre: string | null;
          viaje_id: string | null;
        };
        Insert: {
          fecha_ingreso_estimada?: string | null;
          fecha_inicio_operativo_estimada?: string | null;
          fecha_puerto_estimada?: string | null;
          hito_confirmado?: string | null;
          hora_inicio_operativo?: string | null;
          origen?: string | null;
          activo?: boolean;
          codigo: string;
          created_at?: string;
          estado?: string;
          fecha_llegada_estimada: string;
          fecha_llegada_real?: string | null;
          fecha_salida_estimada?: string | null;
          id?: string;
          nombre: string;
          nota?: string | null;
          perfil_id?: string | null;
          periodo_llegada?: never;
          puerto_embarque?: string | null;
          referencia_logistica?: string | null;
          responsable_id?: string | null;
          revision?: number;
          tipo?: string;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
          viaje_id?: string | null;
        };
        Update: {
          fecha_ingreso_estimada?: string | null;
          fecha_inicio_operativo_estimada?: string | null;
          fecha_puerto_estimada?: string | null;
          hito_confirmado?: string | null;
          hora_inicio_operativo?: string | null;
          origen?: string | null;
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          estado?: string;
          fecha_llegada_estimada?: string;
          fecha_llegada_real?: string | null;
          fecha_salida_estimada?: string | null;
          id?: string;
          nombre?: string;
          nota?: string | null;
          perfil_id?: string | null;
          periodo_llegada?: never;
          puerto_embarque?: string | null;
          referencia_logistica?: string | null;
          responsable_id?: string | null;
          revision?: number;
          tipo?: string;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
          viaje_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compra_embarques_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_embarques_responsable_id_fkey";
            columns: ["responsable_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_embarques_updated_by_id_fkey";
            columns: ["updated_by_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_embarques_viaje_id_fkey";
            columns: ["viaje_id"];
            isOneToOne: false;
            referencedRelation: "compra_viajes";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_entrega_asignaciones: {
        Row: {
          activo: boolean;
          created_at: string;
          embarque_id: string;
          entrega_id: string;
          id: string;
          paquete_id: string | null;
          perfil_id: string | null;
          unidades: number;
          updated_at: string;
          updated_by_id: string | null;
          updated_by_nombre: string | null;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          embarque_id: string;
          entrega_id: string;
          id?: string;
          paquete_id?: string | null;
          perfil_id?: string | null;
          unidades: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          embarque_id?: string;
          entrega_id?: string;
          id?: string;
          paquete_id?: string | null;
          perfil_id?: string | null;
          unidades?: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compra_entrega_asignaciones_embarque_id_fkey";
            columns: ["embarque_id"];
            isOneToOne: false;
            referencedRelation: "compra_embarques";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_entrega_asignaciones_entrega_id_fkey";
            columns: ["entrega_id"];
            isOneToOne: false;
            referencedRelation: "compra_linea_entregas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_entrega_asignaciones_paquete_embarque_fkey";
            columns: ["paquete_id", "embarque_id"];
            isOneToOne: false;
            referencedRelation: "compra_paquetes";
            referencedColumns: ["id", "embarque_id"];
          },
          {
            foreignKeyName: "compra_entrega_asignaciones_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_entrega_asignaciones_updated_by_id_fkey";
            columns: ["updated_by_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_etapa_cambios: {
        Row: {
          accion: string;
          aprobador_nombre: string | null;
          compra_evento_id: string | null;
          compra_id: string;
          created_at: string;
          desde: string | null;
          en_sustitucion: boolean;
          hacia: string;
          id: string;
          motivo: string | null;
          perfil_id: string | null;
          por_correo: boolean;
          respuesta_at: string | null;
          revision: number;
          rol: string;
          sin_aprobacion: boolean;
          usuario_nombre: string;
        };
        Insert: {
          accion: string;
          aprobador_nombre?: string | null;
          compra_evento_id?: string | null;
          compra_id: string;
          created_at?: string;
          desde?: string | null;
          en_sustitucion?: boolean;
          hacia: string;
          id?: string;
          motivo?: string | null;
          perfil_id?: string | null;
          por_correo?: boolean;
          respuesta_at?: string | null;
          revision: number;
          rol: string;
          sin_aprobacion?: boolean;
          usuario_nombre: string;
        };
        Update: {
          accion?: string;
          aprobador_nombre?: string | null;
          compra_evento_id?: string | null;
          compra_id?: string;
          created_at?: string;
          desde?: string | null;
          en_sustitucion?: boolean;
          hacia?: string;
          id?: string;
          motivo?: string | null;
          perfil_id?: string | null;
          por_correo?: boolean;
          respuesta_at?: string | null;
          revision?: number;
          rol?: string;
          sin_aprobacion?: boolean;
          usuario_nombre?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_etapa_cambios_compra_evento_id_fkey";
            columns: ["compra_evento_id"];
            isOneToOne: false;
            referencedRelation: "compra_eventos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_etapa_cambios_compra_id_fkey";
            columns: ["compra_id"];
            isOneToOne: false;
            referencedRelation: "compras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_etapa_cambios_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_eventos: {
        Row: {
          accion: string;
          antes: Json | null;
          causa: string | null;
          compra_id: string;
          created_at: string;
          despues: Json | null;
          id: string;
          linea_id: string | null;
          motivo: string | null;
          perfil_id: string | null;
          resumen: string | null;
          usuario_nombre: string | null;
        };
        Insert: {
          accion: string;
          antes?: Json | null;
          causa?: string | null;
          compra_id: string;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          linea_id?: string | null;
          motivo?: string | null;
          perfil_id?: string | null;
          resumen?: string | null;
          usuario_nombre?: string | null;
        };
        Update: {
          accion?: string;
          antes?: Json | null;
          causa?: string | null;
          compra_id?: string;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          linea_id?: string | null;
          motivo?: string | null;
          perfil_id?: string | null;
          resumen?: string | null;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compra_eventos_compra_id_fkey";
            columns: ["compra_id"];
            isOneToOne: false;
            referencedRelation: "compras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_eventos_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "compra_lineas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_eventos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_linea_entregas: {
        Row: {
          activo: boolean;
          created_at: string;
          id: string;
          linea_id: string;
          origen: string;
          periodo: string;
          unidades: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          id?: string;
          linea_id: string;
          origen?: string;
          periodo: string;
          unidades: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          id?: string;
          linea_id?: string;
          origen?: string;
          periodo?: string;
          unidades?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_linea_entregas_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "compra_lineas";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_linea_fotos: {
        Row: {
          activo: boolean;
          alto: number;
          ancho: number;
          bytes: number;
          bytes_miniatura: number;
          clave_origen: string | null;
          compra_id: string;
          created_at: string;
          id: string;
          linea_id: string;
          origen_foto_id: string | null;
          quitada_at: string | null;
          quitada_por_id: string | null;
          quitada_por_nombre: string | null;
          ruta: string;
          ruta_miniatura: string;
          subida_por_id: string | null;
          subida_por_nombre: string | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          alto: number;
          ancho: number;
          bytes: number;
          bytes_miniatura: number;
          clave_origen?: string | null;
          compra_id: string;
          created_at?: string;
          id?: string;
          linea_id: string;
          origen_foto_id?: string | null;
          quitada_at?: string | null;
          quitada_por_id?: string | null;
          quitada_por_nombre?: string | null;
          ruta: string;
          ruta_miniatura: string;
          subida_por_id?: string | null;
          subida_por_nombre?: string | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          alto?: number;
          ancho?: number;
          bytes?: number;
          bytes_miniatura?: number;
          clave_origen?: string | null;
          compra_id?: string;
          created_at?: string;
          id?: string;
          linea_id?: string;
          origen_foto_id?: string | null;
          quitada_at?: string | null;
          quitada_por_id?: string | null;
          quitada_por_nombre?: string | null;
          ruta?: string;
          ruta_miniatura?: string;
          subida_por_id?: string | null;
          subida_por_nombre?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_linea_fotos_compra_id_fkey";
            columns: ["compra_id"];
            isOneToOne: false;
            referencedRelation: "compras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_fotos_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "compra_lineas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_fotos_origen_foto_id_fkey";
            columns: ["origen_foto_id"];
            isOneToOne: false;
            referencedRelation: "compra_linea_fotos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_fotos_quitada_por_id_fkey";
            columns: ["quitada_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_fotos_subida_por_id_fkey";
            columns: ["subida_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_linea_recepciones: {
        Row: {
          activo: boolean;
          asignacion_id: string | null;
          cierre_id: string | null;
          created_at: string;
          entrega_id: string | null;
          fecha_recepcion: string;
          id: string;
          linea_id: string;
          nota: string | null;
          origen: string;
          perfil_id: string | null;
          recibida_periodo: string;
          unidades: number;
          updated_at: string;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          asignacion_id?: string | null;
          cierre_id?: string | null;
          created_at?: string;
          entrega_id?: string | null;
          fecha_recepcion: string;
          id?: string;
          linea_id: string;
          nota?: string | null;
          origen?: string;
          perfil_id?: string | null;
          recibida_periodo: string;
          unidades: number;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          asignacion_id?: string | null;
          cierre_id?: string | null;
          created_at?: string;
          entrega_id?: string | null;
          fecha_recepcion?: string;
          id?: string;
          linea_id?: string;
          nota?: string | null;
          origen?: string;
          perfil_id?: string | null;
          recibida_periodo?: string;
          unidades?: number;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compra_linea_recepciones_asignacion_id_fkey";
            columns: ["asignacion_id"];
            isOneToOne: false;
            referencedRelation: "compra_entrega_asignaciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_recepciones_cierre_id_fkey";
            columns: ["cierre_id"];
            isOneToOne: false;
            referencedRelation: "compra_cierres_llegada";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_recepciones_entrega_id_fkey";
            columns: ["entrega_id"];
            isOneToOne: false;
            referencedRelation: "compra_linea_entregas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_recepciones_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "compra_lineas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_recepciones_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_linea_repartos: {
        Row: {
          activo: boolean;
          created_at: string;
          entrega_id: string;
          equivalencia_id: string | null;
          error_reparto_pp: number | null;
          genero_mundo_linea_id: string;
          id: string;
          linea_id: string;
          marca_id: string;
          reparto_id: string | null;
          reparto_version: number | null;
          temporada: string | null;
          unidades: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          entrega_id: string;
          equivalencia_id?: string | null;
          error_reparto_pp?: number | null;
          genero_mundo_linea_id: string;
          id?: string;
          linea_id: string;
          marca_id: string;
          reparto_id?: string | null;
          reparto_version?: number | null;
          temporada?: string | null;
          unidades: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          entrega_id?: string;
          equivalencia_id?: string | null;
          error_reparto_pp?: number | null;
          genero_mundo_linea_id?: string;
          id?: string;
          linea_id?: string;
          marca_id?: string;
          reparto_id?: string | null;
          reparto_version?: number | null;
          temporada?: string | null;
          unidades?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_linea_repartos_entrega_id_fkey";
            columns: ["entrega_id"];
            isOneToOne: false;
            referencedRelation: "compra_linea_entregas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_repartos_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_repartos_genero_mundo_linea_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_repartos_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "compra_lineas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_repartos_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_linea_repartos_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
          {
            foreignKeyName: "compra_linea_repartos_reparto_id_fkey";
            columns: ["reparto_id"];
            isOneToOne: false;
            referencedRelation: "repartos_marca_barrido";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_lineas: {
        Row: {
          activo: boolean;
          agrupacion_marca_id: string | null;
          alcance: Json;
          avisos: Json;
          clave_importacion: string | null;
          compra_id: string;
          costo_unitario: number | null;
          created_at: string;
          descripcion: string | null;
          destino: string;
          equivalencia_id: string | null;
          genero_mundo_linea_id: string | null;
          huella_importacion: string | null;
          id: string;
          llegada_periodo: string;
          marca_id: string | null;
          modelo: string | null;
          nota: string | null;
          tallas: string;
          tienda_id: string | null;
          tipo: string;
          unidades: number;
          unidades_canceladas: number;
          unidades_recibidas: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          agrupacion_marca_id?: string | null;
          alcance?: Json;
          avisos?: Json;
          clave_importacion?: string | null;
          compra_id: string;
          costo_unitario?: number | null;
          created_at?: string;
          descripcion?: string | null;
          destino?: string;
          equivalencia_id?: string | null;
          genero_mundo_linea_id?: string | null;
          huella_importacion?: string | null;
          id?: string;
          llegada_periodo: string;
          marca_id?: string | null;
          modelo?: string | null;
          nota?: string | null;
          tallas?: string;
          tienda_id?: string | null;
          tipo?: string;
          unidades: number;
          unidades_canceladas?: number;
          unidades_recibidas?: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          agrupacion_marca_id?: string | null;
          alcance?: Json;
          avisos?: Json;
          clave_importacion?: string | null;
          compra_id?: string;
          costo_unitario?: number | null;
          created_at?: string;
          descripcion?: string | null;
          destino?: string;
          equivalencia_id?: string | null;
          genero_mundo_linea_id?: string | null;
          huella_importacion?: string | null;
          id?: string;
          llegada_periodo?: string;
          marca_id?: string | null;
          modelo?: string | null;
          nota?: string | null;
          tallas?: string;
          tienda_id?: string | null;
          tipo?: string;
          unidades?: number;
          unidades_canceladas?: number;
          unidades_recibidas?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_lineas_agrupacion_marca_id_fkey";
            columns: ["agrupacion_marca_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_marca";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_lineas_compra_id_fkey";
            columns: ["compra_id"];
            isOneToOne: false;
            referencedRelation: "compras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_lineas_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_lineas_genero_mundo_linea_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_lineas_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_lineas_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
          {
            foreignKeyName: "compra_lineas_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_pagos: {
        Row: {
          compra_id: string;
          created_at: string;
          fecha: string;
          id: string;
          monto: number;
          nota: string | null;
          pagado_el: string | null;
          pagado_por_id: string | null;
          pagado_por_nombre: string | null;
          pagado_registrado_at: string | null;
          tipo: string;
          updated_at: string;
        };
        Insert: {
          compra_id: string;
          created_at?: string;
          fecha: string;
          id?: string;
          monto: number;
          nota?: string | null;
          pagado_el?: string | null;
          pagado_por_id?: string | null;
          pagado_por_nombre?: string | null;
          pagado_registrado_at?: string | null;
          tipo: string;
          updated_at?: string;
        };
        Update: {
          compra_id?: string;
          created_at?: string;
          fecha?: string;
          id?: string;
          monto?: number;
          nota?: string | null;
          pagado_el?: string | null;
          pagado_por_id?: string | null;
          pagado_por_nombre?: string | null;
          pagado_registrado_at?: string | null;
          tipo?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compra_pagos_compra_id_fkey";
            columns: ["compra_id"];
            isOneToOne: false;
            referencedRelation: "compras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_pagos_pagado_por_id_fkey";
            columns: ["pagado_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_paquetes: {
        Row: {
          fecha_ingreso_estimada: string | null;
          periodo_ingreso: string | null;
          activo: boolean;
          codigo: string;
          created_at: string;
          embarque_id: string;
          estado: string;
          id: string;
          nombre: string;
          nota: string | null;
          perfil_id: string | null;
          responsable_id: string | null;
          updated_at: string;
          updated_by_id: string | null;
          updated_by_nombre: string | null;
          usuario_nombre: string | null;
        };
        Insert: {
          fecha_ingreso_estimada?: string | null;
          periodo_ingreso?: never;
          activo?: boolean;
          codigo: string;
          created_at?: string;
          embarque_id: string;
          estado?: string;
          id?: string;
          nombre: string;
          nota?: string | null;
          perfil_id?: string | null;
          responsable_id?: string | null;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Update: {
          fecha_ingreso_estimada?: string | null;
          periodo_ingreso?: never;
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          embarque_id?: string;
          estado?: string;
          id?: string;
          nombre?: string;
          nota?: string | null;
          perfil_id?: string | null;
          responsable_id?: string | null;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compra_paquetes_embarque_id_fkey";
            columns: ["embarque_id"];
            isOneToOne: false;
            referencedRelation: "compra_embarques";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_paquetes_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_paquetes_responsable_id_fkey";
            columns: ["responsable_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_paquetes_updated_by_id_fkey";
            columns: ["updated_by_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compra_viajes: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          destino: string | null;
          estado: string;
          fecha_fin: string | null;
          fecha_inicio: string;
          id: string;
          nombre: string;
          nota: string | null;
          perfil_id: string | null;
          responsable_id: string | null;
          revision: number;
          updated_at: string;
          updated_by_id: string | null;
          updated_by_nombre: string | null;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          destino?: string | null;
          estado?: string;
          fecha_fin?: string | null;
          fecha_inicio: string;
          id?: string;
          nombre: string;
          nota?: string | null;
          perfil_id?: string | null;
          responsable_id?: string | null;
          revision?: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          destino?: string | null;
          estado?: string;
          fecha_fin?: string | null;
          fecha_inicio?: string;
          id?: string;
          nombre?: string;
          nota?: string | null;
          perfil_id?: string | null;
          responsable_id?: string | null;
          revision?: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compra_viajes_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_viajes_responsable_id_fkey";
            columns: ["responsable_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compra_viajes_updated_by_id_fkey";
            columns: ["updated_by_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      compras: {
        Row: {
          numero_oc: string | null;
          activo: boolean;
          cancelada_at: string | null;
          cancelada_por_id: string | null;
          cancelada_por_nombre: string | null;
          confirmada_at: string | null;
          confirmada_por_id: string | null;
          confirmada_por_nombre: string | null;
          created_at: string;
          estado: string;
          etapa: string;
          etapa_desde: string;
          excede_tope_al_confirmar: Json;
          fecha_compra: string;
          id: string;
          justificacion_exceso: string | null;
          moneda: string;
          motivo_cancelacion: string | null;
          nota: string | null;
          numero: string;
          origen: string;
          pagos_con_igv: boolean;
          pagos_revision: number;
          perfil_id: string | null;
          proveedor_id: string;
          referencia: string | null;
          revision: number;
          sin_aprobacion: boolean;
          updated_at: string;
          updated_by_id: string | null;
          updated_by_nombre: string | null;
          usuario_nombre: string | null;
          viaje_id: string | null;
        };
        Insert: {
          numero_oc?: string | null;
          activo?: boolean;
          cancelada_at?: string | null;
          cancelada_por_id?: string | null;
          cancelada_por_nombre?: string | null;
          confirmada_at?: string | null;
          confirmada_por_id?: string | null;
          confirmada_por_nombre?: string | null;
          created_at?: string;
          estado?: string;
          etapa: string;
          etapa_desde?: string;
          excede_tope_al_confirmar?: Json;
          fecha_compra: string;
          id?: string;
          justificacion_exceso?: string | null;
          moneda?: string;
          motivo_cancelacion?: string | null;
          nota?: string | null;
          numero?: string;
          origen?: string;
          pagos_con_igv?: boolean;
          pagos_revision?: number;
          perfil_id?: string | null;
          proveedor_id: string;
          referencia?: string | null;
          revision?: number;
          sin_aprobacion?: boolean;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
          viaje_id?: string | null;
        };
        Update: {
          numero_oc?: string | null;
          activo?: boolean;
          cancelada_at?: string | null;
          cancelada_por_id?: string | null;
          cancelada_por_nombre?: string | null;
          confirmada_at?: string | null;
          confirmada_por_id?: string | null;
          confirmada_por_nombre?: string | null;
          created_at?: string;
          estado?: string;
          etapa?: string;
          etapa_desde?: string;
          excede_tope_al_confirmar?: Json;
          fecha_compra?: string;
          id?: string;
          justificacion_exceso?: string | null;
          moneda?: string;
          motivo_cancelacion?: string | null;
          nota?: string | null;
          numero?: string;
          origen?: string;
          pagos_con_igv?: boolean;
          pagos_revision?: number;
          perfil_id?: string | null;
          proveedor_id?: string;
          referencia?: string | null;
          revision?: number;
          sin_aprobacion?: boolean;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
          viaje_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "compras_cancelada_por_id_fkey";
            columns: ["cancelada_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compras_confirmada_por_id_fkey";
            columns: ["confirmada_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compras_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compras_proveedor_id_fkey";
            columns: ["proveedor_id"];
            isOneToOne: false;
            referencedRelation: "proveedores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compras_updated_by_id_fkey";
            columns: ["updated_by_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compras_viaje_id_fkey";
            columns: ["viaje_id"];
            isOneToOne: false;
            referencedRelation: "compra_viajes";
            referencedColumns: ["id"];
          },
        ];
      };
      corridas_estacionalidad: {
        Row: {
          activo: boolean;
          agrupacion_estacionalidad_id: string | null;
          created_at: string;
          efecto_atipico: Json;
          hasta_periodo: string;
          id: string;
          parametros: Json;
          perfil_id: string | null;
          red_comparable: Json;
          referencia: boolean;
          resultado: Json;
          resumen: Json;
          updated_at: string;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          agrupacion_estacionalidad_id?: string | null;
          created_at?: string;
          efecto_atipico?: Json;
          hasta_periodo: string;
          id?: string;
          parametros: Json;
          perfil_id?: string | null;
          red_comparable?: Json;
          referencia?: boolean;
          resultado: Json;
          resumen: Json;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          agrupacion_estacionalidad_id?: string | null;
          created_at?: string;
          efecto_atipico?: Json;
          hasta_periodo?: string;
          id?: string;
          parametros?: Json;
          perfil_id?: string | null;
          red_comparable?: Json;
          referencia?: boolean;
          resultado?: Json;
          resumen?: Json;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "corridas_estacionalidad_agrupacion_fkey";
            columns: ["agrupacion_estacionalidad_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_estacionalidad";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "corridas_estacionalidad_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      crecimientos_genero_mundo: {
        Row: {
          activo: boolean;
          alcance: string;
          anio_aplicacion: number;
          aprobada_at: string;
          base_tipo: string;
          base_valor: number | null;
          created_at: string;
          estado: string;
          genero_id: string | null;
          id: string;
          mundo_id: string | null;
          nota: string | null;
          pct: number;
          perfil_id: string | null;
          proyeccion_referencia_id: string | null;
          referencia: Json;
          sobre_base: string;
          updated_at: string;
          usuario_nombre: string | null;
          version: number;
        };
        Insert: {
          activo?: boolean;
          alcance: string;
          anio_aplicacion: number;
          aprobada_at?: string;
          base_tipo: string;
          base_valor?: number | null;
          created_at?: string;
          estado?: string;
          genero_id?: string | null;
          id?: string;
          mundo_id?: string | null;
          nota?: string | null;
          pct: number;
          perfil_id?: string | null;
          proyeccion_referencia_id?: string | null;
          referencia: Json;
          sobre_base?: string;
          updated_at?: string;
          usuario_nombre?: string | null;
          version: number;
        };
        Update: {
          activo?: boolean;
          alcance?: string;
          anio_aplicacion?: number;
          aprobada_at?: string;
          base_tipo?: string;
          base_valor?: number | null;
          created_at?: string;
          estado?: string;
          genero_id?: string | null;
          id?: string;
          mundo_id?: string | null;
          nota?: string | null;
          pct?: number;
          perfil_id?: string | null;
          proyeccion_referencia_id?: string | null;
          referencia?: Json;
          sobre_base?: string;
          updated_at?: string;
          usuario_nombre?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "crecimientos_genero_mundo_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crecimientos_genero_mundo_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crecimientos_genero_mundo_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crecimientos_genero_mundo_proyeccion_referencia_id_fkey";
            columns: ["proyeccion_referencia_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      curvas_estacionalidad: {
        Row: {
          activo: boolean;
          agrupacion_estacionalidad_id: string;
          anios_utilizados: Json;
          aprobada_at: string;
          corrida_id: string;
          created_at: string;
          curva_manual: Json | null;
          eat: number | null;
          error_max: number | null;
          estado: string;
          id: string;
          medida: string;
          modelo: string;
          nota: string | null;
          origen: string;
          origen_curva: string;
          p01: number;
          p02: number;
          p03: number;
          p04: number;
          p05: number;
          p06: number;
          p07: number;
          p08: number;
          p09: number;
          p10: number;
          p11: number;
          p12: number;
          perfil_id: string | null;
          recomendada: boolean;
          updated_at: string;
          usuario_nombre: string | null;
          version: number;
        };
        Insert: {
          activo?: boolean;
          agrupacion_estacionalidad_id: string;
          anios_utilizados: Json;
          aprobada_at?: string;
          corrida_id: string;
          created_at?: string;
          curva_manual?: Json | null;
          eat?: number | null;
          error_max?: number | null;
          estado?: string;
          id?: string;
          medida: string;
          modelo: string;
          nota?: string | null;
          origen: string;
          origen_curva?: string;
          p01: number;
          p02: number;
          p03: number;
          p04: number;
          p05: number;
          p06: number;
          p07: number;
          p08: number;
          p09: number;
          p10: number;
          p11: number;
          p12: number;
          perfil_id?: string | null;
          recomendada: boolean;
          updated_at?: string;
          usuario_nombre?: string | null;
          version: number;
        };
        Update: {
          activo?: boolean;
          agrupacion_estacionalidad_id?: string;
          anios_utilizados?: Json;
          aprobada_at?: string;
          corrida_id?: string;
          created_at?: string;
          curva_manual?: Json | null;
          eat?: number | null;
          error_max?: number | null;
          estado?: string;
          id?: string;
          medida?: string;
          modelo?: string;
          nota?: string | null;
          origen?: string;
          origen_curva?: string;
          p01?: number;
          p02?: number;
          p03?: number;
          p04?: number;
          p05?: number;
          p06?: number;
          p07?: number;
          p08?: number;
          p09?: number;
          p10?: number;
          p11?: number;
          p12?: number;
          perfil_id?: string | null;
          recomendada?: boolean;
          updated_at?: string;
          usuario_nombre?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "curvas_estacionalidad_agrupacion_fkey";
            columns: ["agrupacion_estacionalidad_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_estacionalidad";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "curvas_estacionalidad_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "corridas_estacionalidad";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "curvas_estacionalidad_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      decisiones_lamina: {
        Row: {
          anio: number;
          corrida_id: string;
          created_at: string;
          d_cierre: Json | null;
          d_siguiente: Json | null;
          eqmix: Json;
          fecha_origen: string | null;
          foto: Json | null;
          gml_ids: string[];
          huella_origen: string | null;
          id: string;
          lamina_id: string;
          mix: Json;
          nota: string | null;
          origen: string;
          perfil_id: string | null;
          proyeccion_id: string | null;
          rol: string;
          tiendas: Json;
          tipo: string;
          usuario_nombre: string;
          version: number;
        };
        Insert: {
          anio: number;
          corrida_id: string;
          created_at?: string;
          d_cierre?: Json | null;
          d_siguiente?: Json | null;
          eqmix?: Json;
          fecha_origen?: string | null;
          foto?: Json | null;
          gml_ids: string[];
          huella_origen?: string | null;
          id?: string;
          lamina_id: string;
          mix?: Json;
          nota?: string | null;
          origen: string;
          perfil_id?: string | null;
          proyeccion_id?: string | null;
          rol: string;
          tiendas?: Json;
          tipo: string;
          usuario_nombre: string;
          version: number;
        };
        Update: {
          anio?: number;
          corrida_id?: string;
          created_at?: string;
          d_cierre?: Json | null;
          d_siguiente?: Json | null;
          eqmix?: Json;
          fecha_origen?: string | null;
          foto?: Json | null;
          gml_ids?: string[];
          huella_origen?: string | null;
          id?: string;
          lamina_id?: string;
          mix?: Json;
          nota?: string | null;
          origen?: string;
          perfil_id?: string | null;
          proyeccion_id?: string | null;
          rol?: string;
          tiendas?: Json;
          tipo?: string;
          usuario_nombre?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "decisiones_lamina_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "mesa_corridas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "decisiones_lamina_lamina_id_fkey";
            columns: ["lamina_id"];
            isOneToOne: false;
            referencedRelation: "laminas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "decisiones_lamina_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "decisiones_lamina_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      equivalencias: {
        Row: {
          activo: boolean;
          agrupacion_estacionalidad_id: string | null;
          codigo: string;
          created_at: string;
          es_generica: boolean;
          genero_mundo_linea_id: string;
          id: string;
          nombre: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          agrupacion_estacionalidad_id?: string | null;
          codigo: string;
          created_at?: string;
          es_generica?: boolean;
          genero_mundo_linea_id: string;
          id?: string;
          nombre: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          agrupacion_estacionalidad_id?: string | null;
          codigo?: string;
          created_at?: string;
          es_generica?: boolean;
          genero_mundo_linea_id?: string;
          id?: string;
          nombre?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "equivalencias_agrupacion_estacionalidad_id_fkey";
            columns: ["agrupacion_estacionalidad_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_estacionalidad";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "equivalencias_genero_mundo_linea_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
        ];
      };
      factores_volumen_atipico: {
        Row: {
          activo: boolean;
          anio: number;
          aplicado_huella: string | null;
          calculado_at: string | null;
          created_at: string;
          diagnostico: Json | null;
          formula: string | null;
          huella_cargas: string | null;
          huella_composicion: string | null;
          id: string;
          meses_comparados: number | null;
          nota: string | null;
          parcial: boolean;
          perfil_id: string | null;
          ratio_aplicado: number | null;
          ratio_calculado: number | null;
          ratio_control: number | null;
          ratio_volumen: number | null;
          temporada: string;
          tiendas_comunes: number | null;
          updated_at: string;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          anio: number;
          aplicado_huella?: string | null;
          calculado_at?: string | null;
          created_at?: string;
          diagnostico?: Json | null;
          formula?: string | null;
          huella_cargas?: string | null;
          huella_composicion?: string | null;
          id?: string;
          meses_comparados?: number | null;
          nota?: string | null;
          parcial?: boolean;
          perfil_id?: string | null;
          ratio_aplicado?: number | null;
          ratio_calculado?: number | null;
          ratio_control?: number | null;
          ratio_volumen?: number | null;
          temporada: string;
          tiendas_comunes?: number | null;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          anio?: number;
          aplicado_huella?: string | null;
          calculado_at?: string | null;
          created_at?: string;
          diagnostico?: Json | null;
          formula?: string | null;
          huella_cargas?: string | null;
          huella_composicion?: string | null;
          id?: string;
          meses_comparados?: number | null;
          nota?: string | null;
          parcial?: boolean;
          perfil_id?: string | null;
          ratio_aplicado?: number | null;
          ratio_calculado?: number | null;
          ratio_control?: number | null;
          ratio_volumen?: number | null;
          temporada?: string;
          tiendas_comunes?: number | null;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "factores_volumen_atipico_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      flujo_parametros: {
        Row: {
          activo: boolean;
          clave: string;
          created_at: string;
          extender_horizonte: boolean;
          id: string;
          imi_max: number;
          imi_min: number;
          meses_tarjeta: number;
          perfil_id: string | null;
          temporadas: Json;
          umbral_conciliacion_pct: number;
          umbral_conciliacion_u: number;
          updated_at: string;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          clave?: string;
          created_at?: string;
          extender_horizonte?: boolean;
          id?: string;
          imi_max?: number;
          imi_min?: number;
          meses_tarjeta?: number;
          perfil_id?: string | null;
          temporadas?: Json;
          umbral_conciliacion_pct?: number;
          umbral_conciliacion_u?: number;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          clave?: string;
          created_at?: string;
          extender_horizonte?: boolean;
          id?: string;
          imi_max?: number;
          imi_min?: number;
          meses_tarjeta?: number;
          perfil_id?: string | null;
          temporadas?: Json;
          umbral_conciliacion_pct?: number;
          umbral_conciliacion_u?: number;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "flujo_parametros_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      genero_mundo_linea: {
        Row: {
          activo: boolean;
          created_at: string;
          genero_id: string;
          id: string;
          linea_id: string;
          mundo_id: string;
          nivel_planificacion: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          genero_id: string;
          id?: string;
          linea_id: string;
          mundo_id: string;
          nivel_planificacion?: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          genero_id?: string;
          id?: string;
          linea_id?: string;
          mundo_id?: string;
          nivel_planificacion?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "genero_mundo_linea_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "genero_mundo_linea_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "lineas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "genero_mundo_linea_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
        ];
      };
      generos: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          id: string;
          nombre: string;
          orden: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          id?: string;
          nombre: string;
          orden?: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          id?: string;
          nombre?: string;
          orden?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      ia_configuraciones: {
        Row: {
          activo: boolean;
          aprobada_at: string;
          capacidades: string[];
          created_at: string;
          estado: string;
          evaluacion_id: string | null;
          id: string;
          incluir_cola_larga: boolean;
          max_filas_llamada: number;
          modelo: string;
          nota: string | null;
          perfil_id: string | null;
          precios: Json;
          presupuesto_razonamiento: number;
          proveedor: string;
          terminos_extra: string[];
          tope_usd_corrida: number;
          tope_usd_dia_usuario: number;
          tope_usd_mes: number;
          updated_at: string;
          usuario_nombre: string | null;
          version: number;
          version_prompt: string;
        };
        Insert: {
          activo?: boolean;
          aprobada_at?: string;
          capacidades?: string[];
          created_at?: string;
          estado?: string;
          evaluacion_id?: string | null;
          id?: string;
          incluir_cola_larga?: boolean;
          max_filas_llamada?: number;
          modelo: string;
          nota?: string | null;
          perfil_id?: string | null;
          precios: Json;
          presupuesto_razonamiento?: number;
          proveedor: string;
          terminos_extra?: string[];
          tope_usd_corrida?: number;
          tope_usd_dia_usuario?: number;
          tope_usd_mes?: number;
          updated_at?: string;
          usuario_nombre?: string | null;
          version: number;
          version_prompt: string;
        };
        Update: {
          activo?: boolean;
          aprobada_at?: string;
          capacidades?: string[];
          created_at?: string;
          estado?: string;
          evaluacion_id?: string | null;
          id?: string;
          incluir_cola_larga?: boolean;
          max_filas_llamada?: number;
          modelo?: string;
          nota?: string | null;
          perfil_id?: string | null;
          precios?: Json;
          presupuesto_razonamiento?: number;
          proveedor?: string;
          terminos_extra?: string[];
          tope_usd_corrida?: number;
          tope_usd_dia_usuario?: number;
          tope_usd_mes?: number;
          updated_at?: string;
          usuario_nombre?: string | null;
          version?: number;
          version_prompt?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ia_configuraciones_evaluacion_id_fkey";
            columns: ["evaluacion_id"];
            isOneToOne: false;
            referencedRelation: "ia_evaluaciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_configuraciones_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ia_corrida_gms: {
        Row: {
          bloque_ids: string[];
          candado_desde: string | null;
          candado_token: string | null;
          corrida_id: string;
          created_at: string;
          error_codigo: string | null;
          estado: string;
          gm_clave: string;
          huella_gm: string | null;
          id: string;
          modo: string | null;
          parcial: Json;
          plan: Json | null;
          pliegue: string;
          propuesta_gm_id: string | null;
          referencia: Json | null;
          updated_at: string;
        };
        Insert: {
          bloque_ids?: string[];
          candado_desde?: string | null;
          candado_token?: string | null;
          corrida_id: string;
          created_at?: string;
          error_codigo?: string | null;
          estado?: string;
          gm_clave: string;
          huella_gm?: string | null;
          id?: string;
          modo?: string | null;
          parcial?: Json;
          plan?: Json | null;
          pliegue?: string;
          propuesta_gm_id?: string | null;
          referencia?: Json | null;
          updated_at?: string;
        };
        Update: {
          bloque_ids?: string[];
          candado_desde?: string | null;
          candado_token?: string | null;
          corrida_id?: string;
          created_at?: string;
          error_codigo?: string | null;
          estado?: string;
          gm_clave?: string;
          huella_gm?: string | null;
          id?: string;
          modo?: string | null;
          parcial?: Json;
          plan?: Json | null;
          pliegue?: string;
          propuesta_gm_id?: string | null;
          referencia?: Json | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ia_corrida_gms_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "ia_corridas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_corrida_gms_propuesta_gm_id_fkey";
            columns: ["propuesta_gm_id"];
            isOneToOne: false;
            referencedRelation: "ia_propuestas_gm";
            referencedColumns: ["id"];
          },
        ];
      };
      ia_corridas: {
        Row: {
          activo: boolean;
          alcance: Json;
          anio_en_curso: number | null;
          calculado_at_proyeccion: string | null;
          configuracion_id: string | null;
          costo_estimado_usd: number;
          created_at: string;
          estado: string;
          evaluacion_id: string | null;
          id: string;
          iniciada_at: string;
          k: number | null;
          modelo: string;
          motivo_fin: string | null;
          perfil_id: string | null;
          proveedor: string;
          proyeccion_id: string | null;
          terminada_at: string | null;
          tipo: string;
          ultima_actividad_at: string;
          updated_at: string;
          usuario_nombre: string | null;
          version_prompt: string;
        };
        Insert: {
          activo?: boolean;
          alcance: Json;
          anio_en_curso?: number | null;
          calculado_at_proyeccion?: string | null;
          configuracion_id?: string | null;
          costo_estimado_usd: number;
          created_at?: string;
          estado?: string;
          evaluacion_id?: string | null;
          id?: string;
          iniciada_at?: string;
          k?: number | null;
          modelo: string;
          motivo_fin?: string | null;
          perfil_id?: string | null;
          proveedor: string;
          proyeccion_id?: string | null;
          terminada_at?: string | null;
          tipo: string;
          ultima_actividad_at?: string;
          updated_at?: string;
          usuario_nombre?: string | null;
          version_prompt: string;
        };
        Update: {
          activo?: boolean;
          alcance?: Json;
          anio_en_curso?: number | null;
          calculado_at_proyeccion?: string | null;
          configuracion_id?: string | null;
          costo_estimado_usd?: number;
          created_at?: string;
          estado?: string;
          evaluacion_id?: string | null;
          id?: string;
          iniciada_at?: string;
          k?: number | null;
          modelo?: string;
          motivo_fin?: string | null;
          perfil_id?: string | null;
          proveedor?: string;
          proyeccion_id?: string | null;
          terminada_at?: string | null;
          tipo?: string;
          ultima_actividad_at?: string;
          updated_at?: string;
          usuario_nombre?: string | null;
          version_prompt?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ia_corridas_configuracion_id_fkey";
            columns: ["configuracion_id"];
            isOneToOne: false;
            referencedRelation: "ia_configuraciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_corridas_evaluacion_id_fkey";
            columns: ["evaluacion_id"];
            isOneToOne: false;
            referencedRelation: "ia_evaluaciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_corridas_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_corridas_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      ia_entradas: {
        Row: {
          bytes: number;
          contenido_gz: string;
          corrida_id: string;
          created_at: string;
          diccionario: Json;
          huella: string;
          id: string;
          tipo: string;
        };
        Insert: {
          bytes: number;
          contenido_gz: string;
          corrida_id: string;
          created_at?: string;
          diccionario: Json;
          huella: string;
          id?: string;
          tipo: string;
        };
        Update: {
          bytes?: number;
          contenido_gz?: string;
          corrida_id?: string;
          created_at?: string;
          diccionario?: Json;
          huella?: string;
          id?: string;
          tipo?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ia_entradas_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "ia_corridas";
            referencedColumns: ["id"];
          },
        ];
      };
      ia_evaluaciones: {
        Row: {
          activo: boolean;
          created_at: string;
          estado: string;
          id: string;
          iniciada_at: string;
          modelo: string;
          parametros: Json;
          perfil_id: string | null;
          proveedor: string;
          resultados: Json | null;
          terminada_at: string | null;
          tope_usd: number;
          updated_at: string;
          usuario_nombre: string | null;
          veredicto: Json | null;
          version_prompt: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          estado?: string;
          id?: string;
          iniciada_at?: string;
          modelo: string;
          parametros: Json;
          perfil_id?: string | null;
          proveedor: string;
          resultados?: Json | null;
          terminada_at?: string | null;
          tope_usd?: number;
          updated_at?: string;
          usuario_nombre?: string | null;
          veredicto?: Json | null;
          version_prompt: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          estado?: string;
          id?: string;
          iniciada_at?: string;
          modelo?: string;
          parametros?: Json;
          perfil_id?: string | null;
          proveedor?: string;
          resultados?: Json | null;
          terminada_at?: string | null;
          tope_usd?: number;
          updated_at?: string;
          usuario_nombre?: string | null;
          veredicto?: Json | null;
          version_prompt?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ia_evaluaciones_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ia_llamadas: {
        Row: {
          bytes_entrada: number;
          corrida_gm_id: string;
          corrida_id: string;
          costo_usd: number;
          created_at: string;
          duracion_ms: number;
          entrada_bloque_id: string | null;
          entrada_sufijo_id: string | null;
          error_codigo: string | null;
          error_detalle: string | null;
          esperar_ms: number | null;
          estado: string;
          filas_enviadas: number;
          huella_llamada: string;
          id: string;
          id_solicitud: string | null;
          intento: number;
          modelo_respuesta: string | null;
          paso: string;
          perfil_id: string | null;
          tipo_llamada: string;
          tokens_entrada: number;
          tokens_entrada_cache: number;
          tokens_salida: number;
        };
        Insert: {
          bytes_entrada: number;
          corrida_gm_id: string;
          corrida_id: string;
          costo_usd?: number;
          created_at?: string;
          duracion_ms: number;
          entrada_bloque_id?: string | null;
          entrada_sufijo_id?: string | null;
          error_codigo?: string | null;
          error_detalle?: string | null;
          esperar_ms?: number | null;
          estado: string;
          filas_enviadas: number;
          huella_llamada: string;
          id?: string;
          id_solicitud?: string | null;
          intento: number;
          modelo_respuesta?: string | null;
          paso: string;
          perfil_id?: string | null;
          tipo_llamada: string;
          tokens_entrada?: number;
          tokens_entrada_cache?: number;
          tokens_salida?: number;
        };
        Update: {
          bytes_entrada?: number;
          corrida_gm_id?: string;
          corrida_id?: string;
          costo_usd?: number;
          created_at?: string;
          duracion_ms?: number;
          entrada_bloque_id?: string | null;
          entrada_sufijo_id?: string | null;
          error_codigo?: string | null;
          error_detalle?: string | null;
          esperar_ms?: number | null;
          estado?: string;
          filas_enviadas?: number;
          huella_llamada?: string;
          id?: string;
          id_solicitud?: string | null;
          intento?: number;
          modelo_respuesta?: string | null;
          paso?: string;
          perfil_id?: string | null;
          tipo_llamada?: string;
          tokens_entrada?: number;
          tokens_entrada_cache?: number;
          tokens_salida?: number;
        };
        Relationships: [
          {
            foreignKeyName: "ia_llamadas_corrida_gm_id_fkey";
            columns: ["corrida_gm_id"];
            isOneToOne: false;
            referencedRelation: "ia_corrida_gms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_llamadas_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "ia_corridas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_llamadas_entrada_bloque_id_fkey";
            columns: ["entrada_bloque_id"];
            isOneToOne: false;
            referencedRelation: "ia_entradas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_llamadas_entrada_sufijo_id_fkey";
            columns: ["entrada_sufijo_id"];
            isOneToOne: false;
            referencedRelation: "ia_entradas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_llamadas_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ia_propuestas_filas: {
        Row: {
          aporte_fijo_al_generar: number | null;
          avisos: string[];
          banderas: string[];
          base_al_generar: number | null;
          base_corregida_al_generar: number | null;
          confianza: string | null;
          created_at: string;
          estado_meta: string;
          fila_clave: string;
          fila_id: string | null;
          id: string;
          meta_y1_al_generar: number | null;
          meta_y1_modelo: number | null;
          natural_y1: number | null;
          p_gm_al_generar: number | null;
          propuesta_gm_id: string;
          razon: string | null;
          razon_natural: string | null;
          senales: string[];
        };
        Insert: {
          aporte_fijo_al_generar?: number | null;
          avisos?: string[];
          banderas?: string[];
          base_al_generar?: number | null;
          base_corregida_al_generar?: number | null;
          confianza?: string | null;
          created_at?: string;
          estado_meta: string;
          fila_clave: string;
          fila_id?: string | null;
          id?: string;
          meta_y1_al_generar?: number | null;
          meta_y1_modelo?: number | null;
          natural_y1?: number | null;
          p_gm_al_generar?: number | null;
          propuesta_gm_id: string;
          razon?: string | null;
          razon_natural?: string | null;
          senales?: string[];
        };
        Update: {
          aporte_fijo_al_generar?: number | null;
          avisos?: string[];
          banderas?: string[];
          base_al_generar?: number | null;
          base_corregida_al_generar?: number | null;
          confianza?: string | null;
          created_at?: string;
          estado_meta?: string;
          fila_clave?: string;
          fila_id?: string | null;
          id?: string;
          meta_y1_al_generar?: number | null;
          meta_y1_modelo?: number | null;
          natural_y1?: number | null;
          p_gm_al_generar?: number | null;
          propuesta_gm_id?: string;
          razon?: string | null;
          razon_natural?: string | null;
          senales?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "ia_propuestas_filas_fila_id_fkey";
            columns: ["fila_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_filas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_propuestas_filas_propuesta_gm_id_fkey";
            columns: ["propuesta_gm_id"];
            isOneToOne: false;
            referencedRelation: "ia_propuestas_gm";
            referencedColumns: ["id"];
          },
        ];
      };
      ia_propuestas_gm: {
        Row: {
          avisos: string[];
          banderas_gm: string[];
          capacidades: string[];
          corrida_gm_id: string;
          corrida_id: string;
          created_at: string;
          desvio_suma_modelo: number | null;
          es_resto: boolean;
          filas_pedidas: number;
          filas_validas: number;
          genero_id: string;
          gm_clave: string;
          huella_gm: string;
          huella_historia: string;
          id: string;
          meta: Json | null;
          modelo: string;
          modo: string;
          mundo_id: string;
          perfil_id: string | null;
          pliegue: string;
          proveedor: string;
          proyeccion_id: string | null;
          razon_gm: string | null;
          usuario_nombre: string | null;
          version_metodo: number;
          version_prompt: string;
        };
        Insert: {
          avisos?: string[];
          banderas_gm?: string[];
          capacidades: string[];
          corrida_gm_id: string;
          corrida_id: string;
          created_at?: string;
          desvio_suma_modelo?: number | null;
          es_resto: boolean;
          filas_pedidas: number;
          filas_validas: number;
          genero_id: string;
          gm_clave: string;
          huella_gm: string;
          huella_historia: string;
          id?: string;
          meta?: Json | null;
          modelo: string;
          modo: string;
          mundo_id: string;
          perfil_id?: string | null;
          pliegue?: string;
          proveedor: string;
          proyeccion_id?: string | null;
          razon_gm?: string | null;
          usuario_nombre?: string | null;
          version_metodo: number;
          version_prompt: string;
        };
        Update: {
          avisos?: string[];
          banderas_gm?: string[];
          capacidades?: string[];
          corrida_gm_id?: string;
          corrida_id?: string;
          created_at?: string;
          desvio_suma_modelo?: number | null;
          es_resto?: boolean;
          filas_pedidas?: number;
          filas_validas?: number;
          genero_id?: string;
          gm_clave?: string;
          huella_gm?: string;
          huella_historia?: string;
          id?: string;
          meta?: Json | null;
          modelo?: string;
          modo?: string;
          mundo_id?: string;
          perfil_id?: string | null;
          pliegue?: string;
          proveedor?: string;
          proyeccion_id?: string | null;
          razon_gm?: string | null;
          usuario_nombre?: string | null;
          version_metodo?: number;
          version_prompt?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ia_propuestas_gm_corrida_gm_id_fkey";
            columns: ["corrida_gm_id"];
            isOneToOne: false;
            referencedRelation: "ia_corrida_gms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_propuestas_gm_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "ia_corridas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_propuestas_gm_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_propuestas_gm_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_propuestas_gm_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ia_propuestas_gm_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      intercompany_reglas: {
        Row: {
          activo: boolean;
          cobertura_max_meses: number;
          cobertura_min_meses: number;
          created_at: string;
          equivalencia_id: string | null;
          genero_mundo_linea_id: string;
          id: string;
          marca_id: string;
          nota: string | null;
          pct_directo: number;
          perfil_id: string | null;
          updated_at: string;
          usuario_nombre: string | null;
          vigente_desde: string;
        };
        Insert: {
          activo?: boolean;
          cobertura_max_meses: number;
          cobertura_min_meses: number;
          created_at?: string;
          equivalencia_id?: string | null;
          genero_mundo_linea_id: string;
          id?: string;
          marca_id: string;
          nota?: string | null;
          pct_directo?: number;
          perfil_id?: string | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          vigente_desde: string;
        };
        Update: {
          activo?: boolean;
          cobertura_max_meses?: number;
          cobertura_min_meses?: number;
          created_at?: string;
          equivalencia_id?: string | null;
          genero_mundo_linea_id?: string;
          id?: string;
          marca_id?: string;
          nota?: string | null;
          pct_directo?: number;
          perfil_id?: string | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          vigente_desde?: string;
        };
        Relationships: [
          {
            foreignKeyName: "intercompany_reglas_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "intercompany_reglas_gml_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "intercompany_reglas_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "intercompany_reglas_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
          {
            foreignKeyName: "intercompany_reglas_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      lamina_gml: {
        Row: {
          activo: boolean;
          created_at: string;
          destino_gml_id: string | null;
          gml_id: string;
          id: string;
          lamina_id: string;
          rol: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          destino_gml_id?: string | null;
          gml_id: string;
          id?: string;
          lamina_id: string;
          rol?: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          destino_gml_id?: string | null;
          gml_id?: string;
          id?: string;
          lamina_id?: string;
          rol?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lamina_gml_destino_gml_id_fkey";
            columns: ["destino_gml_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lamina_gml_gml_id_fkey";
            columns: ["gml_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lamina_gml_lamina_id_fkey";
            columns: ["lamina_id"];
            isOneToOne: false;
            referencedRelation: "laminas";
            referencedColumns: ["id"];
          },
        ];
      };
      lamina_grupo_equivalencias: {
        Row: {
          activo: boolean;
          created_at: string;
          equivalencia_id: string;
          grupo_id: string;
          id: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          equivalencia_id: string;
          grupo_id: string;
          id?: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          equivalencia_id?: string;
          grupo_id?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lamina_grupo_equivalencias_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lamina_grupo_equivalencias_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "lamina_grupos_gmle";
            referencedColumns: ["id"];
          },
        ];
      };
      lamina_grupos_gmle: {
        Row: {
          activo: boolean;
          created_at: string;
          descripcion: string | null;
          es_resto: boolean;
          grupo: string;
          id: string;
          lamina_id: string;
          orden: number | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          descripcion?: string | null;
          es_resto?: boolean;
          grupo: string;
          id?: string;
          lamina_id: string;
          orden?: number | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          descripcion?: string | null;
          es_resto?: boolean;
          grupo?: string;
          id?: string;
          lamina_id?: string;
          orden?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lamina_grupos_gmle_lamina_id_fkey";
            columns: ["lamina_id"];
            isOneToOne: false;
            referencedRelation: "laminas";
            referencedColumns: ["id"];
          },
        ];
      };
      laminas: {
        Row: {
          activo: boolean;
          created_at: string;
          dividida_de: string | null;
          es_otras: boolean;
          genero_id: string;
          id: string;
          luis_grupo: string | null;
          mundo_id: string | null;
          nota: string | null;
          orden: number | null;
          origen: string;
          titulo: string;
          updated_at: string;
          version_composicion: number;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          dividida_de?: string | null;
          es_otras?: boolean;
          genero_id: string;
          id: string;
          luis_grupo?: string | null;
          mundo_id?: string | null;
          nota?: string | null;
          orden?: number | null;
          origen: string;
          titulo: string;
          updated_at?: string;
          version_composicion?: number;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          dividida_de?: string | null;
          es_otras?: boolean;
          genero_id?: string;
          id?: string;
          luis_grupo?: string | null;
          mundo_id?: string | null;
          nota?: string | null;
          orden?: number | null;
          origen?: string;
          titulo?: string;
          updated_at?: string;
          version_composicion?: number;
        };
        Relationships: [
          {
            foreignKeyName: "laminas_dividida_de_fkey";
            columns: ["dividida_de"];
            isOneToOne: false;
            referencedRelation: "laminas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "laminas_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "laminas_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
        ];
      };
      lineas: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          id: string;
          nombre: string;
          temporada: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          id?: string;
          nombre: string;
          temporada?: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          id?: string;
          nombre?: string;
          temporada?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      mapeos_combinacion: {
        Row: {
          activo: boolean;
          created_at: string;
          equivalencia_id: string;
          id: string;
          motivo_origen: string | null;
          nota: string | null;
          origen_equivalencia: string;
          origen_genero: string;
          origen_linea: string;
          origen_mundo: string;
          perfil_id: string | null;
          updated_at: string;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          equivalencia_id: string;
          id?: string;
          motivo_origen?: string | null;
          nota?: string | null;
          origen_equivalencia: string;
          origen_genero: string;
          origen_linea: string;
          origen_mundo: string;
          perfil_id?: string | null;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          equivalencia_id?: string;
          id?: string;
          motivo_origen?: string | null;
          nota?: string | null;
          origen_equivalencia?: string;
          origen_genero?: string;
          origen_linea?: string;
          origen_mundo?: string;
          perfil_id?: string | null;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "mapeos_combinacion_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mapeos_combinacion_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      marca_gml_especial: {
        Row: {
          activo: boolean;
          created_at: string;
          genero_mundo_linea_id: string;
          id: string;
          marca_id: string;
          nota: string | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          genero_mundo_linea_id: string;
          id?: string;
          marca_id: string;
          nota?: string | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          genero_mundo_linea_id?: string;
          id?: string;
          marca_id?: string;
          nota?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "marca_gml_especial_gml_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "marca_gml_especial_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "marca_gml_especial_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
        ];
      };
      marcas: {
        Row: {
          activo: boolean;
          agrupacion_marca_id: string;
          codigo: string;
          conjunto_marca_id: string | null;
          created_at: string;
          id: string;
          modalidad_tratamiento: string | null;
          nombre: string;
          nota_tratamiento: string | null;
          origen: string | null;
          perfil_id: string | null;
          resto_al_barrer: boolean;
          tratamiento_especial: boolean;
          updated_at: string;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          agrupacion_marca_id: string;
          codigo: string;
          conjunto_marca_id?: string | null;
          created_at?: string;
          id?: string;
          modalidad_tratamiento?: string | null;
          nombre: string;
          nota_tratamiento?: string | null;
          origen?: string | null;
          perfil_id?: string | null;
          resto_al_barrer?: boolean;
          tratamiento_especial?: boolean;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          agrupacion_marca_id?: string;
          codigo?: string;
          conjunto_marca_id?: string | null;
          created_at?: string;
          id?: string;
          modalidad_tratamiento?: string | null;
          nombre?: string;
          nota_tratamiento?: string | null;
          origen?: string | null;
          perfil_id?: string | null;
          resto_al_barrer?: boolean;
          tratamiento_especial?: boolean;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "marcas_agrupacion_marca_id_fkey";
            columns: ["agrupacion_marca_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_marca";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "marcas_conjunto_marca_id_fkey";
            columns: ["conjunto_marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "marcas_conjunto_marca_id_fkey";
            columns: ["conjunto_marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
          {
            foreignKeyName: "marcas_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      mesa_corridas: {
        Row: {
          activo: boolean;
          anio: number;
          archivo_prototipo: Json | null;
          bloques: Json;
          created_at: string;
          huella: string;
          huella_cargas: string;
          huella_maestros: string;
          id: string;
          k_prima: string;
          origen: string;
          parametros: Json;
          perfil_id: string | null;
          resumen: Json;
          updated_at: string;
          usuario_nombre: string | null;
          version_motor: number;
        };
        Insert: {
          activo?: boolean;
          anio: number;
          archivo_prototipo?: Json | null;
          bloques: Json;
          created_at?: string;
          huella: string;
          huella_cargas: string;
          huella_maestros: string;
          id?: string;
          k_prima: string;
          origen: string;
          parametros: Json;
          perfil_id?: string | null;
          resumen: Json;
          updated_at?: string;
          usuario_nombre?: string | null;
          version_motor: number;
        };
        Update: {
          activo?: boolean;
          anio?: number;
          archivo_prototipo?: Json | null;
          bloques?: Json;
          created_at?: string;
          huella?: string;
          huella_cargas?: string;
          huella_maestros?: string;
          id?: string;
          k_prima?: string;
          origen?: string;
          parametros?: Json;
          perfil_id?: string | null;
          resumen?: Json;
          updated_at?: string;
          usuario_nombre?: string | null;
          version_motor?: number;
        };
        Relationships: [
          {
            foreignKeyName: "mesa_corridas_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      mesa_valores_prototipo: {
        Row: {
          cierre: number | null;
          corrida_id: string;
          created_at: string;
          historia: number[];
          lamina_id: string;
          margen: number | null;
          mismo_periodo_ant: number | null;
          real_corte: number | null;
          siguiente: number | null;
          tienda_id: string;
          venta_soles: number | null;
        };
        Insert: {
          cierre?: number | null;
          corrida_id: string;
          created_at?: string;
          historia: number[];
          lamina_id: string;
          margen?: number | null;
          mismo_periodo_ant?: number | null;
          real_corte?: number | null;
          siguiente?: number | null;
          tienda_id: string;
          venta_soles?: number | null;
        };
        Update: {
          cierre?: number | null;
          corrida_id?: string;
          created_at?: string;
          historia?: number[];
          lamina_id?: string;
          margen?: number | null;
          mismo_periodo_ant?: number | null;
          real_corte?: number | null;
          siguiente?: number | null;
          tienda_id?: string;
          venta_soles?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "mesa_valores_prototipo_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "mesa_corridas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mesa_valores_prototipo_lamina_id_fkey";
            columns: ["lamina_id"];
            isOneToOne: false;
            referencedRelation: "laminas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mesa_valores_prototipo_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      mesa_valores_tienda: {
        Row: {
          avisos: string[];
          cierre: number | null;
          corrida_id: string;
          costo: number | null;
          created_at: string;
          gml_id: string;
          historia: number[];
          mismo_periodo_ant: number | null;
          real_corte: number | null;
          ritmo: number | null;
          ritmo_siguiente: number | null;
          siguiente: number | null;
          temporada: string | null;
          tienda_id: string;
          tratamiento: string;
          venta_soles: number | null;
        };
        Insert: {
          avisos?: string[];
          cierre?: number | null;
          corrida_id: string;
          costo?: number | null;
          created_at?: string;
          gml_id: string;
          historia: number[];
          mismo_periodo_ant?: number | null;
          real_corte?: number | null;
          ritmo?: number | null;
          ritmo_siguiente?: number | null;
          siguiente?: number | null;
          temporada?: string | null;
          tienda_id: string;
          tratamiento: string;
          venta_soles?: number | null;
        };
        Update: {
          avisos?: string[];
          cierre?: number | null;
          corrida_id?: string;
          costo?: number | null;
          created_at?: string;
          gml_id?: string;
          historia?: number[];
          mismo_periodo_ant?: number | null;
          real_corte?: number | null;
          ritmo?: number | null;
          ritmo_siguiente?: number | null;
          siguiente?: number | null;
          temporada?: string | null;
          tienda_id?: string;
          tratamiento?: string;
          venta_soles?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "mesa_valores_tienda_corrida_id_fkey";
            columns: ["corrida_id"];
            isOneToOne: false;
            referencedRelation: "mesa_corridas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mesa_valores_tienda_gml_id_fkey";
            columns: ["gml_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mesa_valores_tienda_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      migraciones_aplicadas: {
        Row: {
          aplicada_at: string;
          nombre: string;
          nota: string | null;
        };
        Insert: {
          aplicada_at?: string;
          nombre: string;
          nota?: string | null;
        };
        Update: {
          aplicada_at?: string;
          nombre?: string;
          nota?: string | null;
        };
        Relationships: [];
      };
      mundos: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          id: string;
          nombre: string;
          orden: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          id?: string;
          nombre: string;
          orden?: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          id?: string;
          nombre?: string;
          orden?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      necesidades_parametros: {
        Row: {
          base_venta: string;
          created_at: string;
          desde_offset: number;
          fin_invierno: number;
          fin_verano: number;
          hasta_offset: number;
          id: string;
          lead_meses: number;
          nota: string | null;
          objetivo: number;
          objetivo_fuera: number;
          perfil_id: string | null;
          reposicion: number;
          usuario_nombre: string;
          version: number;
        };
        Insert: {
          base_venta: string;
          created_at?: string;
          desde_offset: number;
          fin_invierno?: number;
          fin_verano?: number;
          hasta_offset: number;
          id?: string;
          lead_meses: number;
          nota?: string | null;
          objetivo: number;
          objetivo_fuera?: number;
          perfil_id?: string | null;
          reposicion: number;
          usuario_nombre: string;
          version: number;
        };
        Update: {
          base_venta?: string;
          created_at?: string;
          desde_offset?: number;
          fin_invierno?: number;
          fin_verano?: number;
          hasta_offset?: number;
          id?: string;
          lead_meses?: number;
          nota?: string | null;
          objetivo?: number;
          objetivo_fuera?: number;
          perfil_id?: string | null;
          reposicion?: number;
          usuario_nombre?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "necesidades_parametros_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      parametros_teoricos: {
        Row: {
          created_at: string;
          factor_asia: number;
          factor_europa: number;
          factor_panama: number;
          factor_peru: number;
          factor_usa: number;
          id: string;
          igv_pct: number;
          nota: string | null;
          perfil_id: string | null;
          tipo_cambio_eur: number;
          tipo_cambio_usd: number;
          usuario_nombre: string | null;
          version: number;
        };
        Insert: {
          created_at?: string;
          factor_asia: number;
          factor_europa: number;
          factor_panama: number;
          factor_peru: number;
          factor_usa: number;
          id?: string;
          igv_pct: number;
          nota?: string | null;
          perfil_id?: string | null;
          tipo_cambio_eur: number;
          tipo_cambio_usd: number;
          usuario_nombre?: string | null;
          version: number;
        };
        Update: {
          created_at?: string;
          factor_asia?: number;
          factor_europa?: number;
          factor_panama?: number;
          factor_peru?: number;
          factor_usa?: number;
          id?: string;
          igv_pct?: number;
          nota?: string | null;
          perfil_id?: string | null;
          tipo_cambio_eur?: number;
          tipo_cambio_usd?: number;
          usuario_nombre?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "parametros_teoricos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      perfiles: {
        Row: {
          id: string;
          email: string;
          nombre: string | null;
          rol: string;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          nombre?: string | null;
          rol?: string;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          nombre?: string | null;
          rol?: string;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      periodos_atipicos: {
        Row: {
          activo: boolean;
          alcance: string;
          created_at: string;
          descripcion: string | null;
          desde: string;
          hasta: string;
          id: string;
          motivo: string;
          temporadas: string[] | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          alcance?: string;
          created_at?: string;
          descripcion?: string | null;
          desde: string;
          hasta: string;
          id?: string;
          motivo: string;
          temporadas?: string[] | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          alcance?: string;
          created_at?: string;
          descripcion?: string | null;
          desde?: string;
          hasta?: string;
          id?: string;
          motivo?: string;
          temporadas?: string[] | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      plan_luis: {
        Row: {
          activo: boolean;
          anio: number;
          archivo: string;
          cierre: number | null;
          created_at: string;
          fecha_archivo: string | null;
          id: string;
          incluye_aperturas: string;
          luis_grupo: string;
          origen: string;
          perfil_id: string | null;
          real_anterior: number | null;
          real_ytd: number | null;
          siguiente: number | null;
          updated_at: string;
          usuario_nombre: string | null;
          ytd_hasta: string | null;
        };
        Insert: {
          activo?: boolean;
          anio: number;
          archivo: string;
          cierre?: number | null;
          created_at?: string;
          fecha_archivo?: string | null;
          id?: string;
          incluye_aperturas?: string;
          luis_grupo: string;
          origen: string;
          perfil_id?: string | null;
          real_anterior?: number | null;
          real_ytd?: number | null;
          siguiente?: number | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          ytd_hasta?: string | null;
        };
        Update: {
          activo?: boolean;
          anio?: number;
          archivo?: string;
          cierre?: number | null;
          created_at?: string;
          fecha_archivo?: string | null;
          id?: string;
          incluye_aperturas?: string;
          luis_grupo?: string;
          origen?: string;
          perfil_id?: string | null;
          real_anterior?: number | null;
          real_ytd?: number | null;
          siguiente?: number | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          ytd_hasta?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "plan_luis_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      precio_objetivo_eventos: {
        Row: {
          accion: string;
          antes: Json | null;
          archivo_nombre: string | null;
          combinacion: string;
          created_at: string;
          despues: Json | null;
          id: string;
          lote_id: string | null;
          origen: string;
          parametros_version: number;
          perfil_id: string | null;
          precio_objetivo_id: string;
          resumen: string | null;
          usuario_nombre: string | null;
        };
        Insert: {
          accion: string;
          antes?: Json | null;
          archivo_nombre?: string | null;
          combinacion: string;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          lote_id?: string | null;
          origen: string;
          parametros_version: number;
          perfil_id?: string | null;
          precio_objetivo_id: string;
          resumen?: string | null;
          usuario_nombre?: string | null;
        };
        Update: {
          accion?: string;
          antes?: Json | null;
          archivo_nombre?: string | null;
          combinacion?: string;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          lote_id?: string | null;
          origen?: string;
          parametros_version?: number;
          perfil_id?: string | null;
          precio_objetivo_id?: string;
          resumen?: string | null;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "precio_objetivo_eventos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "precio_objetivo_eventos_precio_objetivo_id_fkey";
            columns: ["precio_objetivo_id"];
            isOneToOne: false;
            referencedRelation: "precios_objetivo";
            referencedColumns: ["id"];
          },
        ];
      };
      precios_objetivo: {
        Row: {
          activo: boolean;
          agrupacion_marca_id: string;
          created_at: string;
          genero_mundo_linea_id: string;
          id: string;
          marcaje: number;
          nota: string | null;
          pvp_maximo: number;
          pvp_minimo: number;
          revision: number;
          updated_at: string;
          updated_by_id: string | null;
          updated_by_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          agrupacion_marca_id: string;
          created_at?: string;
          genero_mundo_linea_id: string;
          id?: string;
          marcaje: number;
          nota?: string | null;
          pvp_maximo: number;
          pvp_minimo: number;
          revision?: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          agrupacion_marca_id?: string;
          created_at?: string;
          genero_mundo_linea_id?: string;
          id?: string;
          marcaje?: number;
          nota?: string | null;
          pvp_maximo?: number;
          pvp_minimo?: number;
          revision?: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "precios_objetivo_agrupacion_marca_id_fkey";
            columns: ["agrupacion_marca_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_marca";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "precios_objetivo_genero_mundo_linea_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "precios_objetivo_updated_by_id_fkey";
            columns: ["updated_by_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      proveedor_contactos: {
        Row: {
          activo: boolean;
          cargo: string | null;
          correo: string | null;
          created_at: string;
          es_principal: boolean;
          id: string;
          nombre: string;
          orden: number;
          proveedor_id: string;
          telefono: string | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          cargo?: string | null;
          correo?: string | null;
          created_at?: string;
          es_principal?: boolean;
          id?: string;
          nombre: string;
          orden?: number;
          proveedor_id: string;
          telefono?: string | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          cargo?: string | null;
          correo?: string | null;
          created_at?: string;
          es_principal?: boolean;
          id?: string;
          nombre?: string;
          orden?: number;
          proveedor_id?: string;
          telefono?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proveedor_contactos_proveedor_id_fkey";
            columns: ["proveedor_id"];
            isOneToOne: false;
            referencedRelation: "proveedores";
            referencedColumns: ["id"];
          },
        ];
      };
      proveedor_eventos: {
        Row: {
          accion: string;
          antes: Json | null;
          created_at: string;
          despues: Json | null;
          id: string;
          perfil_id: string | null;
          proveedor_id: string | null;
          proveedor_nombre: string;
          resumen: string | null;
          usuario_nombre: string | null;
        };
        Insert: {
          accion: string;
          antes?: Json | null;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          perfil_id?: string | null;
          proveedor_id?: string | null;
          proveedor_nombre: string;
          resumen?: string | null;
          usuario_nombre?: string | null;
        };
        Update: {
          accion?: string;
          antes?: Json | null;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          perfil_id?: string | null;
          proveedor_id?: string | null;
          proveedor_nombre?: string;
          resumen?: string | null;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "proveedor_eventos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proveedor_eventos_proveedor_id_fkey";
            columns: ["proveedor_id"];
            isOneToOne: false;
            referencedRelation: "proveedores";
            referencedColumns: ["id"];
          },
        ];
      };
      proveedores: {
        Row: {
          activo: boolean;
          ciudad: string | null;
          clave_origen: string | null;
          codigo: string | null;
          condiciones_pago: string | null;
          created_at: string;
          direccion: string | null;
          es_intercompany: boolean;
          id: string;
          identificacion: string | null;
          incoterm: string | null;
          moneda: string | null;
          nombre: string;
          nota: string | null;
          pais: string | null;
          perfil_id: string | null;
          plazo_produccion_dias: number | null;
          plazo_transito_dias: number | null;
          puerto_embarque: string | null;
          region: string | null;
          revision: number;
          updated_at: string;
          updated_by_id: string | null;
          updated_by_nombre: string | null;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          ciudad?: string | null;
          clave_origen?: string | null;
          codigo?: string | null;
          condiciones_pago?: string | null;
          created_at?: string;
          direccion?: string | null;
          es_intercompany?: boolean;
          id?: string;
          identificacion?: string | null;
          incoterm?: string | null;
          moneda?: string | null;
          nombre: string;
          nota?: string | null;
          pais?: string | null;
          perfil_id?: string | null;
          plazo_produccion_dias?: number | null;
          plazo_transito_dias?: number | null;
          puerto_embarque?: string | null;
          region?: string | null;
          revision?: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          ciudad?: string | null;
          clave_origen?: string | null;
          codigo?: string | null;
          condiciones_pago?: string | null;
          created_at?: string;
          direccion?: string | null;
          es_intercompany?: boolean;
          id?: string;
          identificacion?: string | null;
          incoterm?: string | null;
          moneda?: string | null;
          nombre?: string;
          nota?: string | null;
          pais?: string | null;
          perfil_id?: string | null;
          plazo_produccion_dias?: number | null;
          plazo_transito_dias?: number | null;
          puerto_embarque?: string | null;
          region?: string | null;
          revision?: number;
          updated_at?: string;
          updated_by_id?: string | null;
          updated_by_nombre?: string | null;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "proveedores_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proveedores_updated_by_id_fkey";
            columns: ["updated_by_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_cambios: {
        Row: {
          activo: boolean;
          anio: number;
          antes: Json;
          clave: string | null;
          created_at: string;
          despues: Json;
          evento_id: string | null;
          fila_anio_id: string | null;
          id: string;
          objetivo: string;
          proyeccion_id: string;
          proyeccion_tienda_id: string | null;
          tienda_id: string | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          anio: number;
          antes: Json;
          clave?: string | null;
          created_at?: string;
          despues: Json;
          evento_id?: string | null;
          fila_anio_id?: string | null;
          id?: string;
          objetivo: string;
          proyeccion_id: string;
          proyeccion_tienda_id?: string | null;
          tienda_id?: string | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          anio?: number;
          antes?: Json;
          clave?: string | null;
          created_at?: string;
          despues?: Json;
          evento_id?: string | null;
          fila_anio_id?: string | null;
          id?: string;
          objetivo?: string;
          proyeccion_id?: string;
          proyeccion_tienda_id?: string | null;
          tienda_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_cambios_evento_id_fkey";
            columns: ["evento_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_eventos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_cambios_fila_anio_id_fkey";
            columns: ["fila_anio_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_fila_anios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_cambios_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_cambios_proyeccion_tienda_id_fkey";
            columns: ["proyeccion_tienda_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_crecimientos: {
        Row: {
          activo: boolean;
          created_at: string;
          crecimiento_id: string | null;
          genero_id: string;
          id: string;
          mundo_id: string;
          nota: string | null;
          pct: number;
          perfil_id: string | null;
          proyeccion_id: string;
          sobre_base: string | null;
          updated_at: string;
          usuario_nombre: string | null;
          version: number | null;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          crecimiento_id?: string | null;
          genero_id: string;
          id?: string;
          mundo_id: string;
          nota?: string | null;
          pct: number;
          perfil_id?: string | null;
          proyeccion_id: string;
          sobre_base?: string | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          version?: number | null;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          crecimiento_id?: string | null;
          genero_id?: string;
          id?: string;
          mundo_id?: string;
          nota?: string | null;
          pct?: number;
          perfil_id?: string | null;
          proyeccion_id?: string;
          sobre_base?: string | null;
          updated_at?: string;
          usuario_nombre?: string | null;
          version?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_crecimientos_crecimiento_id_fkey";
            columns: ["crecimiento_id"];
            isOneToOne: false;
            referencedRelation: "crecimientos_genero_mundo";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_crecimientos_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_crecimientos_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_crecimientos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_crecimientos_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_eventos: {
        Row: {
          activo: boolean;
          created_at: string;
          deshace_evento_id: string | null;
          foto_id: string | null;
          id: string;
          lote_id: string | null;
          nota: string | null;
          perfil_id: string | null;
          proyeccion_id: string;
          resumen: Json;
          rol: string;
          tipo: string;
          updated_at: string;
          usuario_nombre: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          deshace_evento_id?: string | null;
          foto_id?: string | null;
          id?: string;
          lote_id?: string | null;
          nota?: string | null;
          perfil_id?: string | null;
          proyeccion_id: string;
          resumen?: Json;
          rol: string;
          tipo: string;
          updated_at?: string;
          usuario_nombre: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          deshace_evento_id?: string | null;
          foto_id?: string | null;
          id?: string;
          lote_id?: string | null;
          nota?: string | null;
          perfil_id?: string | null;
          proyeccion_id?: string;
          resumen?: Json;
          rol?: string;
          tipo?: string;
          updated_at?: string;
          usuario_nombre?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_eventos_deshace_evento_id_fkey";
            columns: ["deshace_evento_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_eventos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_eventos_foto_id_fkey";
            columns: ["foto_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_eventos_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_eventos_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_fila_anios: {
        Row: {
          activo: boolean;
          anio: number;
          avisos: Json;
          base_normalizada: number | null;
          base_siguiente: number | null;
          bloque: string;
          created_at: string;
          crecimiento_pct: number | null;
          curva_origen_propuesta: Json | null;
          curva_origen_usada: Json;
          decidido: number | null;
          decidido_at: string | null;
          decidido_por_id: string | null;
          decidido_por_nombre: string | null;
          decision_ia_fila_id: string | null;
          decision_lote_id: string | null;
          evento_id: string | null;
          explicacion: string;
          fila_id: string;
          id: string;
          meses: number[] | null;
          meses_propuestos: number[] | null;
          metodo: string;
          nota: string | null;
          origen: string | null;
          origen_meses: string[] | null;
          propuesta_al_decidir: number | null;
          propuesto: number | null;
          referencia_alternativa: number | null;
          referencia_tres_meses: number | null;
          subbloque: string | null;
          updated_at: string;
          vendido: number;
        };
        Insert: {
          activo?: boolean;
          anio: number;
          avisos?: Json;
          base_normalizada?: number | null;
          base_siguiente?: number | null;
          bloque: string;
          created_at?: string;
          crecimiento_pct?: number | null;
          curva_origen_propuesta?: Json | null;
          curva_origen_usada?: Json;
          decidido?: number | null;
          decidido_at?: string | null;
          decidido_por_id?: string | null;
          decidido_por_nombre?: string | null;
          decision_ia_fila_id?: string | null;
          decision_lote_id?: string | null;
          evento_id?: string | null;
          explicacion?: string;
          fila_id: string;
          id?: string;
          meses?: number[] | null;
          meses_propuestos?: number[] | null;
          metodo?: string;
          nota?: string | null;
          origen?: string | null;
          origen_meses?: string[] | null;
          propuesta_al_decidir?: number | null;
          propuesto?: number | null;
          referencia_alternativa?: number | null;
          referencia_tres_meses?: number | null;
          subbloque?: string | null;
          updated_at?: string;
          vendido?: number;
        };
        Update: {
          activo?: boolean;
          anio?: number;
          avisos?: Json;
          base_normalizada?: number | null;
          base_siguiente?: number | null;
          bloque?: string;
          created_at?: string;
          crecimiento_pct?: number | null;
          curva_origen_propuesta?: Json | null;
          curva_origen_usada?: Json;
          decidido?: number | null;
          decidido_at?: string | null;
          decidido_por_id?: string | null;
          decidido_por_nombre?: string | null;
          decision_ia_fila_id?: string | null;
          decision_lote_id?: string | null;
          evento_id?: string | null;
          explicacion?: string;
          fila_id?: string;
          id?: string;
          meses?: number[] | null;
          meses_propuestos?: number[] | null;
          metodo?: string;
          nota?: string | null;
          origen?: string | null;
          origen_meses?: string[] | null;
          propuesta_al_decidir?: number | null;
          propuesto?: number | null;
          referencia_alternativa?: number | null;
          referencia_tres_meses?: number | null;
          subbloque?: string | null;
          updated_at?: string;
          vendido?: number;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_fila_anios_decidido_por_id_fkey";
            columns: ["decidido_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_fila_anios_decision_ia_fila_id_fkey";
            columns: ["decision_ia_fila_id"];
            isOneToOne: false;
            referencedRelation: "ia_propuestas_filas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_fila_anios_decision_lote_id_fkey";
            columns: ["decision_lote_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_lotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_fila_anios_evento_id_fkey";
            columns: ["evento_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_eventos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_fila_anios_fila_id_fkey";
            columns: ["fila_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_filas";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_filas: {
        Row: {
          activo: boolean;
          agrupacion_estacionalidad_id: string | null;
          agrupacion_marca_id: string;
          avisos: Json;
          clave: string;
          composicion: Json | null;
          created_at: string;
          curva: Json | null;
          curva_origen: Json;
          equivalencia_id: string | null;
          factores_mes: Json | null;
          gml_id: string;
          historico: Json;
          id: string;
          nivel_proyectado: string;
          participaciones: Json | null;
          proyeccion_id: string;
          temporada: string | null;
          tienda_id: string | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          agrupacion_estacionalidad_id?: string | null;
          agrupacion_marca_id: string;
          avisos?: Json;
          clave: string;
          composicion?: Json | null;
          created_at?: string;
          curva?: Json | null;
          curva_origen?: Json;
          equivalencia_id?: string | null;
          factores_mes?: Json | null;
          gml_id: string;
          historico: Json;
          id?: string;
          nivel_proyectado: string;
          participaciones?: Json | null;
          proyeccion_id: string;
          temporada?: string | null;
          tienda_id?: string | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          agrupacion_estacionalidad_id?: string | null;
          agrupacion_marca_id?: string;
          avisos?: Json;
          clave?: string;
          composicion?: Json | null;
          created_at?: string;
          curva?: Json | null;
          curva_origen?: Json;
          equivalencia_id?: string | null;
          factores_mes?: Json | null;
          gml_id?: string;
          historico?: Json;
          id?: string;
          nivel_proyectado?: string;
          participaciones?: Json | null;
          proyeccion_id?: string;
          temporada?: string | null;
          tienda_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_filas_agrupacion_estacionalidad_id_fkey";
            columns: ["agrupacion_estacionalidad_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_estacionalidad";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_filas_agrupacion_marca_id_fkey";
            columns: ["agrupacion_marca_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_marca";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_filas_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_filas_gml_id_fkey";
            columns: ["gml_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_filas_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_filas_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_fotos_referencia: {
        Row: {
          activo: boolean;
          anio_en_curso: number;
          created_at: string;
          foto_id: string;
          id: string;
          periodo: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          anio_en_curso: number;
          created_at?: string;
          foto_id: string;
          id?: string;
          periodo: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          anio_en_curso?: number;
          created_at?: string;
          foto_id?: string;
          id?: string;
          periodo?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_fotos_referencia_foto_id_fkey";
            columns: ["foto_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_lote_filas: {
        Row: {
          anio: number;
          anterior: Json | null;
          created_at: string;
          decidido_anterior: number | null;
          decision_lamina_id: string | null;
          fila_clave: string;
          fila_id: string | null;
          fuente: string;
          gm_clave: string;
          id: string;
          lote_id: string;
          objetivo: string | null;
          propuesta_fila_id: string | null;
          resultado: string;
          tienda_id: string | null;
          valor: number | null;
          valor_actual: number | null;
          valor_esperado: number | null;
        };
        Insert: {
          anio: number;
          anterior?: Json | null;
          created_at?: string;
          decidido_anterior?: number | null;
          decision_lamina_id?: string | null;
          fila_clave: string;
          fila_id?: string | null;
          fuente: string;
          gm_clave: string;
          id?: string;
          lote_id: string;
          objetivo?: string | null;
          propuesta_fila_id?: string | null;
          resultado: string;
          tienda_id?: string | null;
          valor?: number | null;
          valor_actual?: number | null;
          valor_esperado?: number | null;
        };
        Update: {
          anio?: number;
          anterior?: Json | null;
          created_at?: string;
          decidido_anterior?: number | null;
          decision_lamina_id?: string | null;
          fila_clave?: string;
          fila_id?: string | null;
          fuente?: string;
          gm_clave?: string;
          id?: string;
          lote_id?: string;
          objetivo?: string | null;
          propuesta_fila_id?: string | null;
          resultado?: string;
          tienda_id?: string | null;
          valor?: number | null;
          valor_actual?: number | null;
          valor_esperado?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_lote_filas_decision_lamina_id_fkey";
            columns: ["decision_lamina_id"];
            isOneToOne: false;
            referencedRelation: "decisiones_lamina";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_lote_filas_fila_id_fkey";
            columns: ["fila_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_filas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_lote_filas_lote_id_fkey";
            columns: ["lote_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_lotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_lote_filas_propuesta_fila_id_fkey";
            columns: ["propuesta_fila_id"];
            isOneToOne: false;
            referencedRelation: "ia_propuestas_filas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_lote_filas_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_lotes: {
        Row: {
          anio: number;
          calculado_at_proyeccion: string;
          confirmacion_id: string;
          created_at: string;
          deshace_lote_id: string | null;
          efecto_gm_previsto: Json;
          filtro: Json;
          huella_cuerpo: string;
          id: string;
          nota: string | null;
          perfil_id: string | null;
          propuestas_gm: string[];
          proyeccion_id: string | null;
          resumen: Json;
          revierte_lote_id: string | null;
          revision_confirmada: boolean;
          tipo: string;
          usuario_nombre: string | null;
        };
        Insert: {
          anio: number;
          calculado_at_proyeccion: string;
          confirmacion_id: string;
          created_at?: string;
          deshace_lote_id?: string | null;
          efecto_gm_previsto?: Json;
          filtro?: Json;
          huella_cuerpo: string;
          id: string;
          nota?: string | null;
          perfil_id?: string | null;
          propuestas_gm?: string[];
          proyeccion_id?: string | null;
          resumen: Json;
          revierte_lote_id?: string | null;
          revision_confirmada?: boolean;
          tipo: string;
          usuario_nombre?: string | null;
        };
        Update: {
          anio?: number;
          calculado_at_proyeccion?: string;
          confirmacion_id?: string;
          created_at?: string;
          deshace_lote_id?: string | null;
          efecto_gm_previsto?: Json;
          filtro?: Json;
          huella_cuerpo?: string;
          id?: string;
          nota?: string | null;
          perfil_id?: string | null;
          propuestas_gm?: string[];
          proyeccion_id?: string | null;
          resumen?: Json;
          revierte_lote_id?: string | null;
          revision_confirmada?: boolean;
          tipo?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_lotes_deshace_lote_id_fkey";
            columns: ["deshace_lote_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_lotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_lotes_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_lotes_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_lotes_revierte_lote_id_fkey";
            columns: ["revierte_lote_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_lotes";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_revision: {
        Row: {
          cambiada_at: string | null;
          created_at: string;
          id: string;
          proyeccion_id: string;
          revision: number;
          updated_at: string;
        };
        Insert: {
          cambiada_at?: string | null;
          created_at?: string;
          id?: string;
          proyeccion_id: string;
          revision?: number;
          updated_at?: string;
        };
        Update: {
          cambiada_at?: string | null;
          created_at?: string;
          id?: string;
          proyeccion_id?: string;
          revision?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_revision_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: true;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      proyeccion_tiendas: {
        Row: {
          activo: boolean;
          anio: number;
          avisos: Json;
          bloque: string;
          created_at: string;
          decidido: number | null;
          decidido_at: string | null;
          decidido_por_id: string | null;
          decidido_por_nombre: string | null;
          evento_id: string | null;
          explicacion: string;
          fecha_usada: string;
          id: string;
          metodo: string;
          nota: string | null;
          origen: string | null;
          origen_composicion: string | null;
          propuesta_al_decidir: number | null;
          propuesto: number | null;
          proyeccion_id: string;
          rampa: Json;
          referencia_alternativa: number | null;
          referencia_tres_meses: number | null;
          referente_id_usado: string | null;
          subbloque: string | null;
          tienda_id: string;
          unidades_maduras: number | null;
          updated_at: string;
          vendido: number;
          venta_esperada_usada: number | null;
        };
        Insert: {
          activo?: boolean;
          anio: number;
          avisos?: Json;
          bloque: string;
          created_at?: string;
          decidido?: number | null;
          decidido_at?: string | null;
          decidido_por_id?: string | null;
          decidido_por_nombre?: string | null;
          evento_id?: string | null;
          explicacion?: string;
          fecha_usada: string;
          id?: string;
          metodo?: string;
          nota?: string | null;
          origen?: string | null;
          origen_composicion?: string | null;
          propuesta_al_decidir?: number | null;
          propuesto?: number | null;
          proyeccion_id: string;
          rampa?: Json;
          referencia_alternativa?: number | null;
          referencia_tres_meses?: number | null;
          referente_id_usado?: string | null;
          subbloque?: string | null;
          tienda_id: string;
          unidades_maduras?: number | null;
          updated_at?: string;
          vendido?: number;
          venta_esperada_usada?: number | null;
        };
        Update: {
          activo?: boolean;
          anio?: number;
          avisos?: Json;
          bloque?: string;
          created_at?: string;
          decidido?: number | null;
          decidido_at?: string | null;
          decidido_por_id?: string | null;
          decidido_por_nombre?: string | null;
          evento_id?: string | null;
          explicacion?: string;
          fecha_usada?: string;
          id?: string;
          metodo?: string;
          nota?: string | null;
          origen?: string | null;
          origen_composicion?: string | null;
          propuesta_al_decidir?: number | null;
          propuesto?: number | null;
          proyeccion_id?: string;
          rampa?: Json;
          referencia_alternativa?: number | null;
          referencia_tres_meses?: number | null;
          referente_id_usado?: string | null;
          subbloque?: string | null;
          tienda_id?: string;
          unidades_maduras?: number | null;
          updated_at?: string;
          vendido?: number;
          venta_esperada_usada?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "proyeccion_tiendas_decidido_por_id_fkey";
            columns: ["decidido_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_tiendas_evento_id_fkey";
            columns: ["evento_id"];
            isOneToOne: false;
            referencedRelation: "proyeccion_eventos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_tiendas_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyeccion_tiendas_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      proyecciones: {
        Row: {
          activo: boolean;
          anio_en_curso: number;
          calculado_at: string | null;
          calculando_desde: string | null;
          calculo_avance: Json | null;
          calculo_incompleto: boolean;
          cerrada_at: string | null;
          cerrada_por_id: string | null;
          cerrada_por_nombre: string | null;
          copiada_de_id: string | null;
          created_at: string;
          es_viva: boolean;
          estado: string;
          foto_de_id: string | null;
          foto_huella: string | null;
          foto_motivo: string | null;
          foto_por_id: string | null;
          foto_por_nombre: string | null;
          foto_tomada_at: string | null;
          hasta_periodo: string;
          huella_flujo: string | null;
          id: string;
          nombre: string;
          nota: string | null;
          parametros: Json;
          perfil_id: string | null;
          resumen: Json | null;
          updated_at: string;
          usuario_nombre: string | null;
        };
        Insert: {
          activo?: boolean;
          anio_en_curso: number;
          calculado_at?: string | null;
          calculando_desde?: string | null;
          calculo_avance?: Json | null;
          calculo_incompleto?: boolean;
          cerrada_at?: string | null;
          cerrada_por_id?: string | null;
          cerrada_por_nombre?: string | null;
          copiada_de_id?: string | null;
          created_at?: string;
          es_viva?: boolean;
          estado?: string;
          foto_de_id?: string | null;
          foto_huella?: string | null;
          foto_motivo?: string | null;
          foto_por_id?: string | null;
          foto_por_nombre?: string | null;
          foto_tomada_at?: string | null;
          hasta_periodo: string;
          huella_flujo?: string | null;
          id?: string;
          nombre: string;
          nota?: string | null;
          parametros: Json;
          perfil_id?: string | null;
          resumen?: Json | null;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Update: {
          activo?: boolean;
          anio_en_curso?: number;
          calculado_at?: string | null;
          calculando_desde?: string | null;
          calculo_avance?: Json | null;
          calculo_incompleto?: boolean;
          cerrada_at?: string | null;
          cerrada_por_id?: string | null;
          cerrada_por_nombre?: string | null;
          copiada_de_id?: string | null;
          created_at?: string;
          es_viva?: boolean;
          estado?: string;
          foto_de_id?: string | null;
          foto_huella?: string | null;
          foto_motivo?: string | null;
          foto_por_id?: string | null;
          foto_por_nombre?: string | null;
          foto_tomada_at?: string | null;
          hasta_periodo?: string;
          huella_flujo?: string | null;
          id?: string;
          nombre?: string;
          nota?: string | null;
          parametros?: Json;
          perfil_id?: string | null;
          resumen?: Json | null;
          updated_at?: string;
          usuario_nombre?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "proyecciones_cerrada_por_id_fkey";
            columns: ["cerrada_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyecciones_copiada_de_id_fkey";
            columns: ["copiada_de_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyecciones_foto_de_id_fkey";
            columns: ["foto_de_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyecciones_foto_por_id_fkey";
            columns: ["foto_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proyecciones_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reparto_marca_barrido_gml: {
        Row: {
          activo: boolean;
          created_at: string;
          equivalencia_id: string | null;
          genero_mundo_linea_id: string;
          grupo_resto: string | null;
          id: string;
          mes: number | null;
          participacion_ajustada: number | null;
          participacion_calculada: number;
          participacion_vigente: number;
          reparto_id: string;
          temporada: string | null;
          unidades_ventana: number;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          equivalencia_id?: string | null;
          genero_mundo_linea_id: string;
          grupo_resto?: string | null;
          id?: string;
          mes?: number | null;
          participacion_ajustada?: number | null;
          participacion_calculada: number;
          participacion_vigente: number;
          reparto_id: string;
          temporada?: string | null;
          unidades_ventana?: number;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          equivalencia_id?: string | null;
          genero_mundo_linea_id?: string;
          grupo_resto?: string | null;
          id?: string;
          mes?: number | null;
          participacion_ajustada?: number | null;
          participacion_calculada?: number;
          participacion_vigente?: number;
          reparto_id?: string;
          temporada?: string | null;
          unidades_ventana?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reparto_marca_barrido_gml_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reparto_marca_barrido_gml_gml_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reparto_marca_barrido_gml_reparto_id_fkey";
            columns: ["reparto_id"];
            isOneToOne: false;
            referencedRelation: "repartos_marca_barrido";
            referencedColumns: ["id"];
          },
        ];
      };
      repartos_marca_barrido: {
        Row: {
          activo: boolean;
          alcance: Json;
          aprobada_at: string;
          aprobada_por_id: string | null;
          aprobada_por_nombre: string | null;
          created_at: string;
          eat_pp: number | null;
          error_reparto_pp: number | null;
          factores_usados: Json;
          fuente: string;
          hasta_periodo: string;
          huella_cargas: string;
          huella_config: string;
          id: string;
          marca_id: string;
          modo: string;
          normaliza_nino: boolean;
          nota: string | null;
          share_barrido: number | null;
          temporadas_usadas: Json;
          updated_at: string;
          ventana_meses: number;
          version: number;
          vigente: boolean;
        };
        Insert: {
          activo?: boolean;
          alcance?: Json;
          aprobada_at?: string;
          aprobada_por_id?: string | null;
          aprobada_por_nombre?: string | null;
          created_at?: string;
          eat_pp?: number | null;
          error_reparto_pp?: number | null;
          factores_usados?: Json;
          fuente?: string;
          hasta_periodo: string;
          huella_cargas: string;
          huella_config: string;
          id?: string;
          marca_id: string;
          modo: string;
          normaliza_nino?: boolean;
          nota?: string | null;
          share_barrido?: number | null;
          temporadas_usadas?: Json;
          updated_at?: string;
          ventana_meses: number;
          version: number;
          vigente?: boolean;
        };
        Update: {
          activo?: boolean;
          alcance?: Json;
          aprobada_at?: string;
          aprobada_por_id?: string | null;
          aprobada_por_nombre?: string | null;
          created_at?: string;
          eat_pp?: number | null;
          error_reparto_pp?: number | null;
          factores_usados?: Json;
          fuente?: string;
          hasta_periodo?: string;
          huella_cargas?: string;
          huella_config?: string;
          id?: string;
          marca_id?: string;
          modo?: string;
          normaliza_nino?: boolean;
          nota?: string | null;
          share_barrido?: number | null;
          temporadas_usadas?: Json;
          updated_at?: string;
          ventana_meses?: number;
          version?: number;
          vigente?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "repartos_marca_barrido_aprobada_por_id_fkey";
            columns: ["aprobada_por_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repartos_marca_barrido_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repartos_marca_barrido_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
        ];
      };
      responsables_genero_mundo: {
        Row: {
          activo: boolean;
          created_at: string;
          genero_id: string;
          id: string;
          mundo_id: string;
          perfil_id: string;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          genero_id: string;
          id?: string;
          mundo_id: string;
          perfil_id: string;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          genero_id?: string;
          id?: string;
          mundo_id?: string;
          perfil_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "responsables_genero_mundo_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "responsables_genero_mundo_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "responsables_genero_mundo_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      revisiones_seguimiento: {
        Row: {
          accion: string;
          activo: boolean;
          ambito: string;
          anio: number;
          created_at: string;
          diagnostico: string;
          foto: Json;
          genero_id: string | null;
          gml_id: string | null;
          hasta_ventana: string;
          huella_cargas: string;
          id: string;
          mundo_id: string | null;
          nota: string | null;
          perfil_id: string | null;
          proyeccion_id: string;
          rol: string;
          semaforo: string;
          updated_at: string;
          usuario_nombre: string;
        };
        Insert: {
          accion: string;
          activo?: boolean;
          ambito: string;
          anio: number;
          created_at?: string;
          diagnostico: string;
          foto: Json;
          genero_id?: string | null;
          gml_id?: string | null;
          hasta_ventana: string;
          huella_cargas: string;
          id?: string;
          mundo_id?: string | null;
          nota?: string | null;
          perfil_id?: string | null;
          proyeccion_id: string;
          rol: string;
          semaforo: string;
          updated_at?: string;
          usuario_nombre: string;
        };
        Update: {
          accion?: string;
          activo?: boolean;
          ambito?: string;
          anio?: number;
          created_at?: string;
          diagnostico?: string;
          foto?: Json;
          genero_id?: string | null;
          gml_id?: string | null;
          hasta_ventana?: string;
          huella_cargas?: string;
          id?: string;
          mundo_id?: string | null;
          nota?: string | null;
          perfil_id?: string | null;
          proyeccion_id?: string;
          rol?: string;
          semaforo?: string;
          updated_at?: string;
          usuario_nombre?: string;
        };
        Relationships: [
          {
            foreignKeyName: "revisiones_seguimiento_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revisiones_seguimiento_gml_id_fkey";
            columns: ["gml_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revisiones_seguimiento_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revisiones_seguimiento_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revisiones_seguimiento_proyeccion_id_fkey";
            columns: ["proyeccion_id"];
            isOneToOne: false;
            referencedRelation: "proyecciones";
            referencedColumns: ["id"];
          },
        ];
      };
      tiendas: {
        Row: {
          activo: boolean;
          codigo: string;
          created_at: string;
          fecha_apertura: string | null;
          fecha_cierre: string | null;
          id: string;
          nombre: string;
          razon_social: string | null;
          tienda_referencia_id: string | null;
          tipo: string;
          updated_at: string;
          venta_esperada_promedio: number | null;
          zona: string | null;
        };
        Insert: {
          activo?: boolean;
          codigo: string;
          created_at?: string;
          fecha_apertura?: string | null;
          fecha_cierre?: string | null;
          id?: string;
          nombre: string;
          razon_social?: string | null;
          tienda_referencia_id?: string | null;
          tipo?: string;
          updated_at?: string;
          venta_esperada_promedio?: number | null;
          zona?: string | null;
        };
        Update: {
          activo?: boolean;
          codigo?: string;
          created_at?: string;
          fecha_apertura?: string | null;
          fecha_cierre?: string | null;
          id?: string;
          nombre?: string;
          razon_social?: string | null;
          tienda_referencia_id?: string | null;
          tipo?: string;
          updated_at?: string;
          venta_esperada_promedio?: number | null;
          zona?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tiendas_tienda_referencia_id_fkey";
            columns: ["tienda_referencia_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      ubicaciones_ignoradas: {
        Row: {
          activo: boolean;
          created_at: string;
          id: string;
          nombre: string;
          nota: string | null;
          updated_at: string;
        };
        Insert: {
          activo?: boolean;
          created_at?: string;
          id?: string;
          nombre: string;
          nota?: string | null;
          updated_at?: string;
        };
        Update: {
          activo?: boolean;
          created_at?: string;
          id?: string;
          nombre?: string;
          nota?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      usuario_eventos: {
        Row: {
          accion: string;
          actor_email: string;
          actor_id: string;
          actor_nombre: string | null;
          actor_rol: string;
          antes: Json | null;
          created_at: string;
          despues: Json | null;
          id: string;
          objetivo_email: string;
          objetivo_id: string;
          solicitud_id: string;
        };
        Insert: {
          accion: string;
          actor_email: string;
          actor_id: string;
          actor_nombre?: string | null;
          actor_rol: string;
          antes?: Json | null;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          objetivo_email: string;
          objetivo_id: string;
          solicitud_id: string;
        };
        Update: {
          accion?: string;
          actor_email?: string;
          actor_id?: string;
          actor_nombre?: string | null;
          actor_rol?: string;
          antes?: Json | null;
          created_at?: string;
          despues?: Json | null;
          id?: string;
          objetivo_email?: string;
          objetivo_id?: string;
          solicitud_id?: string;
        };
        Relationships: [];
      };
      venta_stock_mensual: {
        Row: {
          agrupacion_talla_id: string;
          carga_id: string;
          costo_vendido: number;
          equivalencia_id: string;
          marca_id: string;
          stock_unidades: number;
          stock_valorizado: number;
          tienda_id: string;
          unidades: number;
          venta_soles: number;
        };
        Insert: {
          agrupacion_talla_id: string;
          carga_id: string;
          costo_vendido?: number;
          equivalencia_id: string;
          marca_id: string;
          stock_unidades?: number;
          stock_valorizado?: number;
          tienda_id: string;
          unidades?: number;
          venta_soles?: number;
        };
        Update: {
          agrupacion_talla_id?: string;
          carga_id?: string;
          costo_vendido?: number;
          equivalencia_id?: string;
          marca_id?: string;
          stock_unidades?: number;
          stock_valorizado?: number;
          tienda_id?: string;
          unidades?: number;
          venta_soles?: number;
        };
        Relationships: [
          {
            foreignKeyName: "venta_stock_mensual_agrupacion_talla_id_fkey";
            columns: ["agrupacion_talla_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_talla";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_carga_id_fkey";
            columns: ["carga_id"];
            isOneToOne: false;
            referencedRelation: "cargas_venta_stock";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      // Las vistas no entran en `Tables<...>`: consultas.ts declara sus alias.
      intercompany_vigente: {
        Row: {
          cobertura_max_meses: number | null;
          cobertura_min_meses: number | null;
          created_at: string | null;
          equivalencia_id: string | null;
          equivalencia_nombre: string | null;
          genero_id: string | null;
          genero_mundo_linea_id: string | null;
          genero_nombre: string | null;
          hasta_derivado: string | null;
          id: string | null;
          linea_id: string | null;
          linea_nombre: string | null;
          marca_id: string | null;
          marca_nombre: string | null;
          mundo_id: string | null;
          mundo_nombre: string | null;
          nivel_planificacion: string | null;
          nota: string | null;
          pct_directo: number | null;
          perfil_id: string | null;
          updated_at: string | null;
          usuario_nombre: string | null;
          vigente_desde: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "genero_mundo_linea_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "genero_mundo_linea_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "lineas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "genero_mundo_linea_mundo_id_fkey";
            columns: ["mundo_id"];
            isOneToOne: false;
            referencedRelation: "mundos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "intercompany_reglas_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "intercompany_reglas_gml_id_fkey";
            columns: ["genero_mundo_linea_id"];
            isOneToOne: false;
            referencedRelation: "genero_mundo_linea";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "intercompany_reglas_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "intercompany_reglas_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
          {
            foreignKeyName: "intercompany_reglas_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      marca_gml_especial_vigente: {
        Row: {
          agrupacion_marca_id: string | null;
          genero_mundo_linea_id: string | null;
          marca_id: string | null;
          modalidad: string | null;
        };
        Relationships: [];
      };
      marcas_unidad: {
        Row: {
          cabeza_inactiva: boolean | null;
          en_conjunto: boolean | null;
          marca_id: string | null;
          unidad_marca_id: string | null;
        };
        Relationships: [];
      };
      venta_mensual_estacionalidad: {
        Row: {
          agrupacion_estacionalidad_id: string | null;
          costo_vendido: number | null;
          genero_id: string | null;
          linea_id: string | null;
          periodo: string | null;
          tienda_id: string | null;
          unidades: number | null;
          venta_soles: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "equivalencias_agrupacion_estacionalidad_id_fkey";
            columns: ["agrupacion_estacionalidad_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_estacionalidad";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "genero_mundo_linea_genero_id_fkey";
            columns: ["genero_id"];
            isOneToOne: false;
            referencedRelation: "generos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "genero_mundo_linea_linea_id_fkey";
            columns: ["linea_id"];
            isOneToOne: false;
            referencedRelation: "lineas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
      venta_stock_vigente: {
        Row: {
          agrupacion_talla_id: string | null;
          carga_id: string | null;
          costo_vendido: number | null;
          equivalencia_id: string | null;
          marca_id: string | null;
          periodo: string | null;
          stock_unidades: number | null;
          stock_valorizado: number | null;
          tienda_id: string | null;
          unidades: number | null;
          venta_soles: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "venta_stock_mensual_agrupacion_talla_id_fkey";
            columns: ["agrupacion_talla_id"];
            isOneToOne: false;
            referencedRelation: "agrupaciones_talla";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_carga_id_fkey";
            columns: ["carga_id"];
            isOneToOne: false;
            referencedRelation: "cargas_venta_stock";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_equivalencia_id_fkey";
            columns: ["equivalencia_id"];
            isOneToOne: false;
            referencedRelation: "equivalencias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_marca_id_fkey";
            columns: ["marca_id"];
            isOneToOne: false;
            referencedRelation: "marcas_unidad";
            referencedColumns: ["marca_id"];
          },
          {
            foreignKeyName: "venta_stock_mensual_tienda_id_fkey";
            columns: ["tienda_id"];
            isOneToOne: false;
            referencedRelation: "tiendas";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      cargas_pendientes_limpieza: {
        Args: Record<PropertyKey, never>;
        Returns: {
          carga_id: string;
          estado: string;
          filas: number;
        }[];
      };
      guardar_corrida_mesa: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      importar_mesa_prototipo: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      mesa_estado_laminas: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      mesa_leer_corrida: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      mesa_vector2: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      mesa_venta_motor: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      publicar_carga_venta_stock: {
        Args: {
          p_carga: string;
          p_costo: number;
          p_filas: number;
          p_stock_unidades: number;
          p_stock_valorizado: number;
          p_unidades: number;
          p_venta: number;
        };
        Returns: Json;
      };
      registrar_decision_lamina: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };

      sugerir_marcas_relevantes: {
        Args: {
          p_desde: string;
          p_excluir: string[];
          p_hasta: string;
          p_top: number;
        };
        Returns: {
          agrupacion_marca_id: string;
          genero_mundo_linea_id: string;
          marca_id: string;
          participacion: number;
          rango: number;
          unidades: number;
          venta_soles: number;
        }[];
      };
      sugerir_marcas_relevantes_v2: {
        Args: {
          p_desde: string;
          p_excluir?: string[];
          p_hasta: string;
          p_medida?: string;
          p_min_participacion?: number;
          p_top?: number;
        };
        Returns: {
          agrupacion_marca_id: string;
          genero_mundo_linea_id: string;
          marca_id: string;
          participacion: number;
          rango: number;
          unidades: number;
          venta_soles: number;
        }[];
      };
      totales_cargas_publicadas: {
        Args: Record<PropertyKey, never>;
        Returns: {
          carga_id: string;
          costo_vendido: number;
          filas: number;
          periodo: string;
          stock_unidades: number;
          stock_valorizado: number;
          unidades: number;
          venta_soles: number;
        }[];
      };
      unidades_mensuales: {
        Args: {
          p_equivalencias?: string[];
        };
        Returns: {
          periodo: string;
          unidades: number;
          venta_soles: number;
        }[];
      };
      refrescar_venta_mensual_estacionalidad: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      refrescar_y_leer_agregado_estacionalidad: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      venta_mensual_tienda: {
        Args: Record<PropertyKey, never>;
        Returns: {
          periodo: string;
          tienda_id: string;
          unidades: number;
          venta_soles: number;
        }[];
      };
      venta_estacionalidad_agrupacion: {
        Args: {
          p_agrupacion_id?: string;
        };
        Returns: Json;
      };
      venta_composicion_agrupacion: {
        Args: {
          p_agrupacion_id: string;
          p_hasta: string;
          p_red: Json;
        };
        Returns: Json;
      };
      venta_genero_mundo: {
        Args: {
          p_desde: string;
        };
        Returns: Json;
      };
      venta_proyeccion: {
        Args: {
          p_desde: string;
          p_desde_w12: string;
          p_gml_ids: string[];
          p_grupos: Json;
          p_tiendas_detalle: string[];
        };
        Returns: Json;
      };
      venta_tienda_nodos: {
        Args: {
          p_desde: string;
          p_gml_ids: string[];
          p_hasta: string;
        };
        Returns: Json;
      };
      venta_marca_gml: {
        Args: {
          p_desde: string;
          p_hasta: string;
          p_marca_ids: string[];
        };
        Returns: Json;
      };
      venta_marca_gml_resumen: {
        Args: {
          p_desde: string;
          p_hasta: string;
          p_umbral_pequeno?: number;
        };
        Returns: Json;
      };
      stock_flujo: {
        Args: {
          p_carga_id: string;
        };
        Returns: Json;
      };
      flujo_huella_base: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      tomar_foto_proyeccion: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      aprobar_direccion_con_foto: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      pasar_a_proyeccion_viva: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      revertir_paso_a_viva: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      registrar_herencia_anio: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      pasar_viva: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      deshacer_evento_proyeccion: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      compra_foto: {
        Args: {
          p_compra: string;
        };
        Returns: Json;
      };
      compra_recalcular_estado: {
        Args: {
          p_compra: string;
        };
        Returns: string;
      };
      importar_compra: {
        Args: {
          p_actor: Json;
          p_compra: Json;
        };
        Returns: Json;
      };
      registrar_recepciones: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_motivo: string;
          p_recepciones: Json;
          p_revision: number;
        };
        Returns: Json;
      };
      quitar_recepcion: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_recepcion: string;
          p_revision: number;
        };
        Returns: Json;
      };
      cancelar_compra: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_motivo: string;
          p_revision: number;
        };
        Returns: Json;
      };
      registrar_propuesta_ia_gm: {
        Args: {
          p: Json;
        };
        Returns: string;
      };
      venta_lineas_ia: {
        Args: {
          p_desde: string;
          p_gml_ids: string[];
          p_grupos: Json;
          p_hasta: string;
        };
        Returns: Json;
      };
      aplicar_decision_mesa: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      aplicar_lote_proyeccion: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      respuesta_decision_mesa: {
        Args: {
          p_lote_id: string;
          p_repetido: boolean;
        };
        Returns: Json;
      };
      respuesta_lote_proyeccion: {
        Args: {
          p_lote_id: string;
          p_repetido: boolean;
        };
        Returns: Json;
      };
      compra_foto_entregas: {
        Args: {
          p_compra: string;
        };
        Returns: Json;
      };
      agrupadores_desalineados: {
        Args: Record<PropertyKey, never>;
        Returns: {
          asignacion_id: string;
          embarque_id: string;
          entrega_id: string;
          periodo: string;
          periodo_llegada: string;
        }[];
      };
      agrupador_responsable_asignable: {
        Args: {
          p_perfil: string;
        };
        Returns: boolean;
      };
      agrupador_nombre_clave: {
        Args: {
          p_nombre: string;
        };
        Returns: string;
      };
      agrupador_es_activa: {
        Args: {
          p_canceladas: number;
          p_estado: string;
          p_linea_activa: boolean;
          p_recibidas: number;
          p_unidades: number;
        };
        Returns: boolean;
      };
      agrupador_siguiente_codigo: {
        Args: {
          p_referencia: string;
          p_tipo: string;
        };
        Returns: string;
      };
      agrupador_hito_violado: {
        Args: {
          p_embarque: string;
        };
        Returns: string;
      };
      agrupador_hitos_resumen: {
        Args: {
          p_embarques: string[];
        };
        Returns: {
          embarque_id: string;
          fecha_original: string;
          hito: string;
          paquete_id: string;
          reprogramaciones: number;
          ultima_causa: string;
        }[];
      };
      editar_oc_compra: {
        Args: {
          p_actor: Json;
          p_antes: string | null;
          p_compra: string;
          p_motivo: string | null;
          p_numero_oc: string | null;
        };
        Returns: Json;
      };
      agrupador_foto_embarque: {
        Args: {
          p_embarque: string;
        };
        Returns: Json;
      };
      guardar_viaje: {
        Args: {
          p_actor: Json;
          p_revision: number | null;
          p_viaje: Json;
        };
        Returns: Json;
      };
      guardar_embarque: {
        Args: {
          p_actor: Json;
          p_embarque: Json;
          p_revision: number | null;
        };
        Returns: Json;
      };
      guardar_paquete: {
        Args: {
          p_actor: Json;
          p_paquete: Json;
          p_revision_embarque: number;
        };
        Returns: Json;
      };
      cambiar_estado_agrupador: {
        Args: {
          p_accion: string;
          p_actor: Json;
          p_id: string;
          p_motivo: string | null;
          p_revision: number;
          p_tipo: string;
        };
        Returns: Json;
      };
      asignar_viaje_compras: {
        Args: {
          p_actor: Json;
          p_compras: Json;
          p_viaje: string | null;
        };
        Returns: Json;
      };
      agrupador_mover_entregas: {
        Args: {
          p_actor?: Json;
          p_movimientos: Json;
          p_repartos?: Json;
        };
        Returns: Json;
      };
      aplicar_movimiento_agrupador: {
        Args: {
          p_actor: Json;
          p_plan: Json;
        };
        Returns: Json;
      };
      importar_agrupadores: {
        Args: {
          p_actor: Json;
          p_lote: Json;
        };
        Returns: Json;
      };
      proveedor_foto: {
        Args: {
          p_proveedor: string;
        };
        Returns: Json;
      };
      guardar_proveedor: {
        Args: {
          p_actor: Json;
          p_contactos: Json;
          p_id: string | null;
          p_proveedor: Json;
          p_revision: number | null;
        };
        Returns: Json;
      };
      cambiar_activo_proveedor: {
        Args: {
          p_activo: boolean;
          p_actor: Json;
          p_id: string;
        };
        Returns: Json;
      };
      eliminar_proveedor: {
        Args: {
          p_actor: Json;
          p_id: string;
        };
        Returns: Json;
      };
      agregar_foto_linea: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_foto: Json;
          p_linea: string;
        };
        Returns: Json;
      };
      quitar_foto_linea: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_foto: string;
          p_linea: string;
        };
        Returns: Json;
      };
      traer_fotos_linea: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_fotos: Json;
          p_linea: string;
          p_origen: string;
        };
        Returns: Json;
      };
      editar_ficha_linea: {
        Args: {
          p_actor: Json;
          p_antes: Json;
          p_compra: string;
          p_descripcion: string | null;
          p_linea: string;
          p_modelo: string | null;
        };
        Returns: Json;
      };
      fotos_huerfanas: {
        Args: {
          p_horas: number;
          p_limite?: number;
        };
        Returns: Json;
      };
      huella_proyeccion: {
        Args: {
          p_proyeccion_id: string;
        };
        Returns: string;
      };
      tablero_proyeccion: {
        Args: {
          p: Json;
          p_proyeccion_id: string;
        };
        Returns: Json;
      };
      tablero_venta: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      registrar_aprobacion_direccion: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      devolver_cola_larga: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      venta_seguimiento: {
        Args: {
          p: Json;
        };
        Returns: Json;
      };
      crear_compra: {
        Args: {
          p_actor: Json;
          p_compra: Json;
        };
        Returns: Json;
      };
      crear_compra_con_pagos: {
        Args: {
          p_actor: Json;
          p_compra: Json;
        };
        Returns: Json;
      };
      compra_pagos_foto: {
        Args: {
          p_compra: string;
        };
        Returns: Json;
      };
      compra_escribir_pagos: {
        Args: {
          p_admite_pagado?: boolean;
          p_compra: string;
          p_pagos: Json;
        };
        Returns: undefined;
      };
      guardar_pagos_compra: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_con_igv: boolean;
          p_motivo: string | null;
          p_pagos: Json;
          p_pagos_revision: number;
          p_resumen?: string;
        };
        Returns: Json;
      };
      importar_compra_con_pagos: {
        Args: {
          p_actor: Json;
          p_compra: Json;
        };
        Returns: Json;
      };
      completar_pagos_compra: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_con_igv: boolean;
          p_motivo: string | null;
          p_pagos: Json;
          p_pagos_revision: number;
          p_resumen?: string;
        };
        Returns: Json;
      };
      compra_escribir_pagos_si_faltan: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_con_igv: boolean;
          p_motivo: string | null;
          p_pagos: Json;
          p_resumen?: string;
        };
        Returns: Json;
      };
      marcar_pago_compra: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_esperado: Json;
          p_fecha: string;
          p_pago: string;
        };
        Returns: Json;
      };
      desmarcar_pago_compra: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_esperado: Json;
          p_motivo: string;
          p_pago: string;
        };
        Returns: Json;
      };
      editar_compra: {
        Args: {
          p_actor: Json;
          p_cambios: Json;
          p_compra: string;
          p_motivo: string | null;
          p_resumen?: string | null;
          p_revision: number;
        };
        Returns: Json;
      };
      guardar_linea: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_linea: Json;
          p_motivo: string | null;
          p_resumen?: string | null;
          p_revision: number;
        };
        Returns: Json;
      };
      quitar_linea: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_linea: string;
          p_motivo: string | null;
          p_resumen?: string | null;
          p_revision: number;
        };
        Returns: Json;
      };
      confirmar_compra: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_excede_tope: Json;
          p_justificacion: string | null;
          p_repartos: Json;
          p_resumen?: string | null;
          p_revision: number;
        };
        Returns: Json;
      };
      embarque_validar: {
        Args: {
          p_actor: Json;
          p_embarque_id: string;
          p_huella: string;
          p_nota: string | null;
          p_resumen: Json;
          p_revision: number;
          p_unidades: number;
        };
        Returns: Json;
      };
      embarque_quitar_validacion: {
        Args: {
          p_actor: Json;
          p_embarque_id: string;
          p_validacion_id: string;
        };
        Returns: Json;
      };
      embarque_partir: {
        Args: {
          p_actor: Json;
          p_plan: Json;
        };
        Returns: Json;
      };
      flujo_k_prima: {
        Args: {
          p_hoy?: string | null;
        };
        Returns: string | null;
      };
      compra_mes_corto: {
        Args: {
          p_mes: string;
        };
        Returns: string;
      };
      cerrar_llegadas: {
        Args: {
          p_actor: Json;
          p_plan: Json;
        };
        Returns: Json;
      };
      deshacer_cierre_llegada: {
        Args: {
          p_actor: Json;
          p_cierre: string;
          p_motivo: string;
        };
        Returns: Json;
      };
      reprogramar_compra_suelta: {
        Args: {
          p_actor: Json;
          p_plan: Json;
        };
        Returns: Json;
      };
      precio_objetivo_resumen: {
        Args: {
          p_accion: string;
          p_antes: Json | null;
          p_despues: Json | null;
        };
        Returns: string;
      };
      guardar_precio_objetivo: {
        Args: {
          p_actor: Json;
          p_agrupacion: string;
          p_gml: string;
          p_revision: number | null;
          p_valores: Json;
        };
        Returns: Json;
      };
      quitar_precio_objetivo: {
        Args: {
          p_actor: Json;
          p_id: string;
          p_revision: number;
        };
        Returns: Json;
      };
      importar_precios_objetivo: {
        Args: {
          p_actor: Json;
          p_archivo: string;
          p_filas: Json;
        };
        Returns: Json;
      };
      guardar_parametros_necesidades: {
        Args: {
          p_actor: Json;
          p_base_version: number;
          p_parametros: Json;
        };
        Returns: Json;
      };
      guardar_parametros_teoricos: {
        Args: {
          p_actor: Json;
          p_base_version: number;
          p_parametros: Json;
        };
        Returns: Json;
      };
      guardar_perfil_usuario: {
        Args: { p: Json };
        Returns: Json;
      };
      cambiar_etapa_compra: {
        Args: {
          p_accion: string;
          p_actor: Json;
          p_compra: string;
          p_motivo: string | null;
          p_revision: number;
          p_sustitucion: boolean;
        };
        Returns: Json;
      };
      compra_registrar_etapa: {
        Args: {
          p_accion: string;
          p_actor: Json;
          p_aprobador_nombre?: string | null;
          p_compra: string;
          p_desde: string | null;
          p_en_sustitucion: boolean;
          p_evento: string | null;
          p_hacia: string;
          p_motivo: string | null;
          p_por_correo?: boolean;
          p_respuesta_at?: string | null;
          p_sin_aprobacion: boolean;
        };
        Returns: string;
      };
      reservar_envio_correo_sa: {
        Args: {
          p_actor: Json;
          p_canal: string;
          p_compra: string;
          p_revision: number;
        };
        Returns: Json;
      };
      registrar_envio_correo_sa: {
        Args: {
          p_actor: Json;
          p_compra: string;
          p_detalle: Json;
          p_revision: number;
        };
        Returns: Json;
      };
      registrar_respuesta_sa_correo: {
        Args: {
          p_actor: Json;
          p_aprobador: string;
          p_compra: string;
          p_nota: string;
          p_respuesta: string;
          p_respuesta_at: string;
          p_revision: number;
        };
        Returns: Json;
      };
      compras_migrar_etapas: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Update"];
