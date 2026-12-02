-- M7 07j · Mesa de decisión del objetivo anual por lámina, entrega E2 (versión 0.22.2 · M7 m): ESCRITURA EN LA PROYECCIÓN.
--
-- Ficha: docs/modulos/07j-mesa-de-decision.md (§2.2 cambios aditivos, §2.3 `aplicar_decision_mesa`, §5.7 a §5.9 escritura, «no cambió
-- nada» y adopción, §5.13 invariantes de escritura R22 a R30 y R36 a R38, §6.1 caso F). Decisiones reservadas 189 a 191, 194 y 198.
-- NUMERACIÓN: la ficha la llama `0045_mesa_escritura.sql`; la 0045 la tomó el plan de `mesa_venta_motor` (decisión 202), así que esta es
-- la siguiente libre, la 0046. Depende de 0004 (`tiendas`), 0006 (`perfiles`), 0018 (`proyecciones`, `proyeccion_filas`,
-- `proyeccion_fila_anios`, `proyeccion_tiendas`), 0031 (`proyeccion_lotes`, `proyeccion_lote_filas`, `decision_lote_id`, inmutabilidad),
-- 0035 (`migraciones_aplicadas`), 0041 (`tablero_proyeccion`), 0042 (`anterior`, `deshace_lote_id`) y 0044 (`decisiones_lamina`).
--
-- SE APLICA ANTES DEL CÓDIGO DE E2 y es inocua para el código desplegado (0.22.x sin escritura):
--   1. `proyeccion_lote_filas` gana tres columnas NULAS sin default (`objetivo`, `tienda_id`, `decision_lamina_id`) con su índice: no
--      reescribe filas (el trigger de inmutabilidad de la 0031 no se dispara) y los lotes anteriores quedan en NULL. `proyecciones` gana
--      `copiada_de_id` (nula, sin default; FK `set null` e índice): la escribe solo la creación con `copiar_de` del código de E2.
--   2. Dos funciones NUEVAS: `respuesta_decision_mesa` y `aplicar_decision_mesa` (lotes `mesa` y `revertir_mesa`). `aplicar_lote_proyeccion`
--      y `devolver_cola_larga` NO se tocan.
--   3. `tablero_proyeccion` (M14) con `create or replace` que SOLO añade la clase `mesa` (§2.2): el cuerpo es el de la 0041 (la última que la
--      definió) con tres cambios y nada más: (a) `pr.lotes_mesa` = ids de los lotes `mesa` de la proyección; (b) en `dec`, `mesa` va ANTES
--      que `lote`; (c) la clave `decisiones.mesa` en la salida. La huella de M14 (`huella_proyeccion`) no cambia. El
--      código desplegado ignora la clave nueva (no hay zod estricto sobre `decisiones`) y, mientras no exista ningún lote `mesa`, `lote`
--      sigue dando lo mismo que antes.
-- Sin seed ni backfill. Ningún `check` existente cambia (en particular el de `origen` de `proyeccion_fila_anios`: lo escrito por la mesa es
-- `origen = 'manual'` con `decision_lote_id`, como planeó 07h C7; ni el de `revierte_lote_id` de la 0031: `revertir_mesa` usa
-- `deshace_lote_id`, cuyo `check` de la 0042 ya admite `tipo like 'revertir\_%'`).
--
-- TIPOS DE LOTE Y CATÁLOGOS (ficha §2.2): `proyeccion_lotes.tipo` sigue sin `check` de catálogo (07g §2.0): `mesa` y `revertir_mesa` los
-- añade zod. Igual `fuente` (gana `mesa`) y `resultado`. `objetivo` tampoco lleva catálogo en la base (`fila_anio` | `tienda` | `lamina`,
-- en zod): solo un tope de longitud, como `fuente`. La única función que escribe lotes de la mesa fija ella misma `objetivo`, `fuente` y
-- `resultado` de los registros y tiendas; el `resultado` de las líneas de lámina lo trae TypeScript.
--
-- Idempotente: `add column if not exists` (que omite también la FK y el `check` en línea si la columna ya existe), `create index if not
-- exists`, `create or replace function`, `revoke`/`grant`/`comment` repetibles y registro final con `on conflict do nothing`. Sin
-- `do $$ ... $$`. Sin `drop`, `delete`, `truncate` ni `update` A NIVEL DE MIGRACIÓN; dentro de `aplicar_decision_mesa` sí hay `insert` y
-- `update` (es su trabajo).
--
-- Seguridad: las tablas ya tienen RLS sin políticas y `service_role` con `select, insert` a nivel de TABLA en `proyeccion_lote_filas`
-- (0031 y 0035): las columnas nuevas quedan cubiertas por ese privilegio, sin grants por columna. Funciones `security invoker`,
-- `search_path` vacío, todo calificado, sin SQL dinámico, `execute` solo para `service_role`. El rol que permite sobrescribir cifras
-- fijadas a mano por otra persona (MD009, [D4]) se lee de `perfiles` con el `perfil_id` del lote, nunca del cuerpo (como
-- `registrar_decision_lamina` de la 0044). Los cuerpos van sin comentarios `--` (el SQL Editor de Supabase los parsea mal dentro de `$$`):
-- lo que hay que saber está aquí, encima. Todos los identificadores miden <= 63 caracteres.

-- ===========================================================================================================================================
-- 1. `proyeccion_lote_filas`: objetivo, tienda_id y decision_lamina_id (§2.2)
-- ===========================================================================================================================================
-- Un lote `mesa` lleva tres clases de línea, y de ellas se deriva el estado de escritura de cada lámina en cada proyección (S5):
--   * `objetivo = 'lamina'`: una por lámina tratada; `fila_clave = 'lamina:<lamina_id>'`, `gm_clave = 'lamina'`, `anio = Y`, `resultado`
--     = escrita | adoptada | sin_cambios | omitida_manual_ajeno | código de rechazo (lamina_por_resolver, vector2_cambio, sin_filas...),
--     `valor` = total de Y+1 escrito, `decision_lamina_id` = la aprobación usada. En `revertir_mesa`, `resultado = 'deshecha'`.
--   * `objetivo = 'fila_anio'`: una por registro escrito (`fila_clave` y `anio` del registro), con `anterior` y `decision_lamina_id`.
--   * `objetivo = 'tienda'`: una por total de tienda movido (`fila_clave = 'tienda:<tienda_id>'`, `gm_clave = 'tienda'`, `anio` del total;
--     se guarda el `tienda_id` y no el código, que es editable, S6). Es UNA por lote y (tienda, año) aunque la muevan varias láminas: el
--     único `(lote_id, fila_clave, anio)` de la 0031 lo exige; por eso no lleva `decision_lamina_id` y su `anterior` trae `delta_por_gml`.
-- Las tres FK son `restrict` (una tienda o una decisión citadas no se borran; además los lotes son inmutables) y NO entran en la lista de
-- excepciones del trigger de la 0031 (solo `fila_id`, que es `set null`). Índices de las dos FK (advisor `unindexed_foreign_keys`) que
-- además sirven a «¿qué lotes escribieron esta decisión?».
alter table public.proyeccion_lote_filas
  add column if not exists objetivo text
    constraint proyeccion_lote_filas_objetivo_len_check
      check (objetivo is null or char_length(objetivo) between 1 and 20);

alter table public.proyeccion_lote_filas
  add column if not exists tienda_id uuid
    constraint proyeccion_lote_filas_tienda_id_fkey
      references public.tiendas(id) on delete restrict;

alter table public.proyeccion_lote_filas
  add column if not exists decision_lamina_id uuid
    constraint proyeccion_lote_filas_decision_lamina_id_fkey
      references public.decisiones_lamina(id) on delete restrict;

create index if not exists proyeccion_lote_filas_decision_lamina_id_idx
  on public.proyeccion_lote_filas (decision_lamina_id);
create index if not exists proyeccion_lote_filas_tienda_id_idx
  on public.proyeccion_lote_filas (tienda_id);

comment on column public.proyeccion_lote_filas.objetivo is
  'M7 07j E2 (0046): clase de linea de un lote mesa o revertir_mesa: fila_anio (un registro), tienda (un total de proyeccion_tiendas; fila_clave tienda:<tienda_id>) o lamina (una por lamina; fila_clave lamina:<id>). Catalogo en zod, sin check. NULL en los lotes de 07g y de la cola larga.';
comment on column public.proyeccion_lote_filas.tienda_id is
  'M7 07j E2 (0046): en las lineas objetivo = tienda, la tienda cuyo total se movio (no el codigo, que es editable). FK restrict.';
comment on column public.proyeccion_lote_filas.decision_lamina_id is
  'M7 07j E2 (0046): la aprobacion de decisiones_lamina con que se escribio o adopto (lineas lamina y fila_anio). De aqui se deriva el estado de escritura de una lamina en una proyeccion. FK restrict.';

-- ===========================================================================================================================================
-- 1 b. `proyecciones.copiada_de_id` (tras la QA final de E2, I9 / [D4])
-- ===========================================================================================================================================
-- La proyección de la que se copiaron las decisiones al crearla (`copiar_de` de M7). La lee `aplicar_decision_mesa` para reconocer lo que la mesa
-- escribió en la proyección de ORIGEN y llegó copiado (`mesa_copiada`): solo en una proyección con `copiada_de_id` y solo si el registro se
-- decidió ANTES de crear la copia (`decidido_at < proyecciones.created_at`), con la nota de la mesa y firmado (`decidido_por_id`, que la copia
-- conserva) por el autor de una aprobación de la lámina o por quien la escribió con un lote `mesa` en la proyección de origen. Antes bastaban la nota «Mesa de decisión…» y el autor de una
-- aprobación, y una edición a mano en Por línea que conservaba la nota pasaba por copiada: un planner pisaba cifras fijadas por otra persona
-- sin ser admin. Nula, sin default ni backfill (no hay escrituras de la mesa antes de la 0046); `on delete set null`: si se borra la de origen,
-- lo copiado deja de reconocerse y vuelve a pedir admin (lo seguro). Índice de la FK (advisor `unindexed_foreign_keys`).
alter table public.proyecciones
  add column if not exists copiada_de_id uuid
    constraint proyecciones_copiada_de_id_fkey
      references public.proyecciones(id) on delete set null;

create index if not exists proyecciones_copiada_de_id_idx
  on public.proyecciones (copiada_de_id);

comment on column public.proyecciones.copiada_de_id is
  'M7 07j E2 (0046): proyeccion de la que se copiaron las decisiones al crear esta (copiar_de). Con ella, aplicar_decision_mesa reconoce como mesa_copiada un registro fijado a mano con nota Mesa de decision, decidido_at anterior a created_at y como autor el de una aprobacion de la lamina o el perfil de un lote mesa no deshecho que escribio esa lamina en la proyeccion de origen antes de la copia. La copia conserva decidido_por_id. FK set null.';

-- ===========================================================================================================================================
-- 2. `respuesta_decision_mesa(p_lote_id, p_repetido)`
-- ===========================================================================================================================================
-- Respuesta de `aplicar_decision_mesa`, armada SIEMPRE con lo guardado (así un reintento `repetido` devuelve lo mismo):
--   { lote_id, repetido, tipo, deshace_lote_id, resumen,
--     laminas:   [ { lamina_id, decision_lamina_id, resultado, valor } ]                          (orden: lamina_id)
--     registros: [ { fila_id, fila_clave, anio, gm_clave, resultado, valor, decidido_anterior } ] (orden: gm_clave, fila_clave, anio)
--     tiendas:   [ { tienda_id, anio, valor, decidido_anterior } ] }                              (orden: tienda_id, anio)
-- No reutiliza `respuesta_lote_proyeccion` (0031) porque ésta mapea todo `resultado <> 'aplicada'` a «rechazada» y las líneas de lámina
-- llevan `escrita`, `adoptada`... `lamina_id` sale de `fila_clave` sin el prefijo `lamina:`. NULL si el lote no existe.
create or replace function public.respuesta_decision_mesa(p_lote_id uuid, p_repetido boolean)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'lote_id', l.id,
    'repetido', p_repetido,
    'tipo', l.tipo,
    'deshace_lote_id', l.deshace_lote_id,
    'resumen', l.resumen,
    'laminas', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'lamina_id', substr(f.fila_clave, 8),
          'decision_lamina_id', f.decision_lamina_id,
          'resultado', f.resultado,
          'valor', f.valor
        )
        order by f.fila_clave collate "C"
      )
      from public.proyeccion_lote_filas f
      where f.lote_id = l.id
        and f.objetivo = 'lamina'
    ), '[]'::jsonb),
    'registros', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'fila_id', f.fila_id,
          'fila_clave', f.fila_clave,
          'anio', f.anio,
          'gm_clave', f.gm_clave,
          'resultado', f.resultado,
          'valor', f.valor,
          'decidido_anterior', f.decidido_anterior
        )
        order by f.gm_clave collate "C", f.fila_clave collate "C", f.anio
      )
      from public.proyeccion_lote_filas f
      where f.lote_id = l.id
        and f.objetivo = 'fila_anio'
    ), '[]'::jsonb),
    'tiendas', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'tienda_id', f.tienda_id,
          'anio', f.anio,
          'valor', f.valor,
          'decidido_anterior', f.decidido_anterior
        )
        order by f.tienda_id, f.anio
      )
      from public.proyeccion_lote_filas f
      where f.lote_id = l.id
        and f.objetivo = 'tienda'
    ), '[]'::jsonb)
  )
  from public.proyeccion_lotes l
  where l.id = p_lote_id;
$$;

revoke execute on function public.respuesta_decision_mesa(uuid, boolean) from public, anon, authenticated;
grant execute on function public.respuesta_decision_mesa(uuid, boolean) to service_role;

comment on function public.respuesta_decision_mesa(uuid, boolean) is
  'M7 07j E2 (0046): respuesta de aplicar_decision_mesa armada con lo guardado: { lote_id, repetido, tipo, deshace_lote_id, resumen, laminas[], registros[], tiendas[] }. NULL si el lote no existe. Solo service_role.';

-- ===========================================================================================================================================
-- 3. `aplicar_decision_mesa(p jsonb) returns jsonb` (§2.3 y §5.7 paso 7)
-- ===========================================================================================================================================
-- Escribe UN lote `mesa` (una tanda de la escritura, o una adopción) o `revertir_mesa` («Deshacer» de un lote `mesa` entero) en UNA
-- transacción, la que abre la llamada RPC. TODO O NADA POR LOTE (spec §8.3): a diferencia de 07g (atómico por fila o grupo), cualquier
-- comprobación que falla lanza su código y no queda nada escrito. Hermana de `aplicar_lote_proyeccion` (0031) y `devolver_cola_larga`
-- (0042), que no se tocan. La llama solo `src/lib/mesa/escritura.ts` (vía consultas) con `service_role`.
--
-- PAYLOAD (lo arma `escritura.ts`; los `set` de los registros salen de `payloadAnioDecision`, como en 07g):
--   { lote: { id, confirmacion_id, proyeccion_id, tipo: 'mesa' | 'revertir_mesa', deshace_lote_id? (solo y siempre en revertir_mesa),
--             anio (= Y = proyecciones.anio_en_curso = decisiones_lamina.anio), huella_cuerpo (64 hex), calculado_at_esperado (texto con
--             microsegundos, como en 07g), perfil_id (QUIEN ESCRIBE; su rol sale de perfiles), usuario_nombre?, nota? (<= 300), filtro?,
--             efecto_gm_previsto?, revision_confirmada? },
--     laminas:   [ { lamina_id, resultado, decision_lamina_id?, valor?, sobrescribir_ajeno?: boolean,
--                    gml?: [ { gml_id, filas } ], lectura?: [ { id, updated_at_esperado } ] } ]     -- solo en `mesa` (>= 1); vacío en revertir
--     registros: [ { id, lamina_id (en mesa), fila_clave, gm_clave?, anio (Y o Y+1), updated_at_esperado, objetivo: boolean,
--                    set: { ... }, valor_esperado?, rechazo? (solo en revertir_mesa) } ],
--     tiendas:   [ { id (proyeccion_tiendas.id), updated_at_esperado, set: { decidido, origen?, nota?, propuesta_al_decidir?,
--                    decidido_at?, decidido_por_id?, decidido_por_nombre? }, delta_por_gml?: { gml_id: n } } ] }
--   * `laminas[].resultado`: `escrita` (trae registros y/o tiendas), `escrita_parcial` (igual, pero la tanda escribe solo una parte de los
--     GML de la lámina: no cuenta como escrita hasta que otra tanda deja su `escrita`), `adoptada` (§5.9: ningún registro; `lectura` = los
--     registros que la simulación comparó, que deben seguir con el `updated_at` leído), `sin_cambios`, `omitida_manual_ajeno` o un rechazo
--     de TypeScript (`lamina_desactualizada`, `lamina_por_resolver`, `vector2_cambio`, `sin_filas`, `bloques_distintos`...). `escrita`,
--     `escrita_parcial`, `adoptada` y `sin_cambios` exigen `decision_lamina_id` y que sea la aprobación VIGENTE y AL DÍA (MD008).
--     `deshecha` está reservado a `revertir_mesa`.
--   * `laminas[].gml`: cuántas `proyeccion_filas` ACTIVAS tenía cada GML de la lámina en la simulación (MD006, spec §8.3).
--   * Registro objetivo (su decisión cambia): `set` con LAS NUEVE columnas de decisión; en `mesa`, `decidido` no nulo, `origen = 'manual'`,
--     `decision_lote_id` = el id del lote y `decision_ia_fila_id` nulo; en `revertir_mesa`, exactamente las nueve de `anterior` de su línea
--     `fila_anio` aplicada en el lote deshecho (así `decision_lote_id` solo vuelve a lo que tenía: regla de 07h §5.6). Registro NO objetivo
--     (el `propuesto` que B2 recalcula): ninguna columna de decisión ni `crecimiento_pct`. Lista fija de claves: la misma de 07g y la 0042
--     (26 columnas). En `mesa`, el registro debe ser de una lámina `escrita` o `escrita_parcial` del lote y de una fila de un GML activo de
--     esa lámina (R26). En `revertir_mesa`, TODO registro (objetivo o no: también el `Y+1` base que B2 recalcula) debe tener una línea
--     `fila_anio` `aplicada` en el lote deshecho con su misma `fila_clave` y `anio` (si no, MD011; auditoría de seguridad, menor 2): deshacer
--     solo vuelve a tocar lo que el lote deshecho tocó, no cualquier registro activo de la proyección. El GML va dentro de `fila_clave`
--     (`…|<gml_id>|…`), así que la misma `fila_clave` es el mismo GML; `gm_clave` no se compara (TypeScript lo manda vacío).
--   * `rechazo` (solo `revertir_mesa`): lo que TypeScript ya vio cambiado después (`cambiada_despues`) o ya no está (`fila_inactiva`): se
--     guarda la línea con ese `resultado` y no se escribe. Un rechazo se identifica por `(fila_clave, anio)` (único en el lote), no por `id`:
--     una fila desactivada no tiene registro activo que nombrar, así que su `id` puede repetirse o ser el de la fila; la línea guarda el
--     `fila_id` de la fila con esa `fila_clave` en la proyección. En `mesa` no hay rechazos por registro: la lámina entera se omite antes.
--   * Totales de tienda: en `mesa`, `decidido` no nulo y `origen = 'manual'` (`moverTotalTienda`, `max(D + Δ, Σ fijadas)`, lo calcula
--     TypeScript); en `revertir_mesa`, lo que calcule TypeScript (`max(D'' , Σ fijadas)`), pero solo de un (tienda, año) con una línea
--     `tienda` `aplicada` en el lote deshecho (si no, MD011 en la pasada 1, que es donde se lee la tienda y el año del total).
--
-- PASOS (el orden importa; mismo esqueleto que la 0042):
--   1. Validación de forma (MD011) de todo el payload, antes de bloquear nada.
--   2. CANDADO de la proyección (`for no key update`) ANTES de mirar `lote.id`; idempotencia: mismo id, misma proyección y misma
--      `huella_cuerpo` -> lo guardado con `repetido: true`; si no, MD004. Proyección: no existe o inactiva -> MD001
--      `proyeccion_no_encontrada`; `estado <> 'en_trabajo'` -> MD001 `proyeccion_cerrada|proyeccion_archivada`; `anio_en_curso <> anio`
--      -> MD011; cálculo vivo (< 15 min) -> MD002; `calculado_at` distinto -> MD003. En `revertir_mesa`: el lote deshecho es `mesa`, de
--      la misma proyección y del mismo año, nadie lo deshizo antes y no queda sin deshacer ninguna tanda POSTERIOR de la misma escritura
--      (mismo `confirmacion_id`): las tandas de una escritura se deshacen juntas y en orden inverso -> si no, MD005; ni otra escritura
--      POSTERIOR (otro `confirmacion_id`) sin deshacer con una línea `escrita`/`escrita_parcial`/`adoptada` de una lámina que el lote escribió
--      o adoptó (recheck de QA, H2) -> MD005 `escritura_posterior_sin_deshacer`: primero se deshace la más reciente.
--   3. En `mesa`: candado de aviso de transacción por lámina con la MISMA clave que `registrar_decision_lamina` (0044:
--      `hashtext('mesa_decision:' || lamina_id), anio`), en orden de `lamina_id`: una aprobación o un retiro concurrentes esperan al
--      commit, así MD008 es exacto. MD008: la decisión es `aprobacion`, sin otra `aprobacion` ni `retiro` de versión mayor (aprobación
--      vigente, I3), la lámina sigue activa y su composición de hoy (vínculos `lamina_gml` activos) es la de la aprobación (`gml_ids`, sin
--      orden ni repetidos: `mismaComposicion` de E1a). Una aprobación desactualizada por composición (E3, E1c) no se escribe ni se adopta;
--      TypeScript ya la rechaza en la simulación con `lamina_desactualizada` y esto es la segunda defensa.
--   4. PASADA 1 (nada se escribe): `for update` de todos los registros (escritos y de `lectura`) en orden `(fila_id, anio)` y solo de esta
--      proyección, y de los totales de tienda en orden `(tienda_id, anio)`. Con todo bloqueado: MD006 por GML (`filas` activas distintas
--      de lo simulado) y por registro o total inactivo; MD007 por `updated_at` distinto (texto con microsegundos convertido a
--      timestamptz: exacto) o ausente (un id de otra proyección cuenta como ausente); MD011 si `fila_clave`/`anio` no son los del
--      registro. En `mesa`, MD009 [D4]: un objetivo «fijado a mano» (`origen = 'manual'`, sin `decision_lote_id` ni
--      `decision_ia_fila_id`) cuyo `decidido` cambia es PROPIO si lo fijó quien escribe; `mesa_copiada` (I9: `copiar_de` no copia
--      `decision_lote_id`) si la proyección es una copia (`copiada_de_id`), el registro se decidió antes de crearla (`decidido_at <
--      created_at`), su nota empieza por «Mesa de decisión» y su autor aprobó alguna versión de esa lámina en el año O es el `perfil_id` de
--      un lote `mesa` de la proyección de ORIGEN (`copiada_de_id`), creado antes de la copia y no deshecho antes de ella, con una línea de
--      esa lámina `escrita` o `escrita_parcial` (recheck de QA, H1: cubre al planner que escribió una lámina que aprobó otra persona; la
--      copia conserva `decidido_por_id`, `decidido_por_nombre` y `decidido_at`; mismo criterio que `esMesaCopiada`); si no, AJENO, y solo
--      se escribe con `sobrescribir_ajeno = true` en su lámina Y perfil admin activo. En `revertir_mesa`, un objetivo debe seguir con
--      `decision_lote_id` = el lote deshecho (si no, MD007: TypeScript debió mandarlo con `rechazo = 'cambiada_despues'`).
--   5. PASADA 2: cada registro con el `update` de lista fija de 07g (clave ausente = columna intacta; clave con null = null;
--      `where activo`); `row_count <> 1` -> MD012; MD010 si, tras escribir, `meses` no suma el vigente (`coalesce(decidido, propuesto, 0)`)
--      o un objetivo decidido queda sin `meses`. Los totales de tienda con su lista fija de siete columnas. Una línea por registro
--      (`objetivo = 'fila_anio'`, `resultado = 'aplicada'` o el rechazo, `valor` = vigente escrito, `decidido_anterior`, `anterior` = las
--      nueve columnas de decisión más `vigente` de antes, `decision_lamina_id`), una por total (`objetivo = 'tienda'`, `anterior` = las
--      siete columnas de antes más `delta_por_gml`) y una por lámina (en `revertir_mesa`, copia de las `escrita`/`escrita_parcial`/`adoptada` del lote
--      deshecho con `resultado = 'deshecha'`). `fuente` = `mesa` o `revertir`.
--   6. `resumen` con la forma de 07g (`pedidas`, `aplicadas`, `rechazadas`, `por_fuente` con `ia` y `metodo` en cero) sobre las líneas de
--      registro, más `mesa: { laminas: { resultado: n }, gml, registros, unidades_por_anio: { anio: { antes, despues } },
--      manual_sobrescritas: { propias, ajenas, mesa_copiada }, totales_tienda }`; cabecera AL FINAL (FK diferibles de la 0031), con
--      `revierte_lote_id` null y `deshace_lote_id`. Su `created_at` es `clock_timestamp()` (no el inicio de la transacción): dos tandas de una
--      escritura quedan siempre ordenadas aunque compartan transacción, y ese orden `(created_at, id)` es el que exige deshacerlas (MD005).
--   7. Devuelve `respuesta_decision_mesa(lote_id, false)`.
--
-- ERRORES (SQLSTATE con `raise`, como LP de 07g y DC de la 0042; el mensaje empieza por el código de texto y, si aplica, `: <detalle>`):
--   MD001 proyeccion_no_encontrada | proyeccion_cerrada | proyeccion_archivada  (409 proyeccion_no_editable)
--   MD002 calculo_en_curso                    MD003 datos_cambiaron            MD004 lote_ajeno
--   MD005 no_revertible[: tanda_posterior_sin_deshacer | escritura_posterior_sin_deshacer] | ya_deshecho          MD006 filas_cambiaron: <gml_id o registro>
--   MD007 cambio_concurrente: <id>            MD008 decision_no_vigente: <lamina_id>
--   MD009 manual_ajeno_sin_confirmar: <lamina_id>  (403 manual_ajeno_requiere_admin si el perfil no es admin)
--   MD010 meses_no_cuadran: <fila_clave>#<anio>    MD011 payload_invalido: <motivo>    MD012 registro_no_escrito
--   Tras QA y seguridad: una línea `adoptada` de una decisión que ya tiene una línea `escrita` o `adoptada` en un lote `mesa` no deshecho de la
--   proyección da MD007 `cambio_concurrente: ya_adoptada` (dos adopciones simultáneas no duplican el lote); un registro con `rechazo` en
--   `revertir_mesa` debe ser una línea `aplicada` del lote deshecho (MD011), y lo mismo todo registro objetivo o no objetivo y todo total
--   de tienda de `revertir_mesa` (menor 2: un payload armado no puede mover `propuesto`, `meses`… de un registro ni un total que el lote
--   deshecho no tocó); los autores de `mesa_copiada` se miran solo en el año del lote.
--   `40P01`, `55P03` y `57014` los traduce TypeScript a `409 conflicto_reintentar`. Un `23505` concurrente sobre el id del lote se traduce
--   aquí (subtransacción), como en la 0042.
create or replace function public.aplicar_decision_mesa(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_lote jsonb := p -> 'lote';
  v_lams jsonb := coalesce(p -> 'laminas', '[]'::jsonb);
  v_regs jsonb := coalesce(p -> 'registros', '[]'::jsonb);
  v_tis jsonb := coalesce(p -> 'tiendas', '[]'::jsonb);
  v_lote_id uuid;
  v_proy_id uuid;
  v_tipo text;
  v_deshace uuid;
  v_huella text;
  v_calc timestamptz;
  v_anio integer;
  v_perfil uuid;
  v_es_admin boolean;
  v_proy public.proyecciones%rowtype;
  v_ex public.proyeccion_lotes%rowtype;
  v_des public.proyeccion_lotes%rowtype;
  v_d public.decisiones_lamina%rowtype;
  v_a public.proyeccion_fila_anios%rowtype;
  v_x public.proyeccion_fila_anios%rowtype;
  v_w public.proyeccion_fila_anios%rowtype;
  v_ti public.proyeccion_tiendas%rowtype;
  v_tx public.proyeccion_tiendas%rowtype;
  v_tw public.proyeccion_tiendas%rowtype;
  v_l jsonb;
  v_g jsonb;
  v_q jsonb;
  v_r jsonb;
  v_t jsonb;
  v_e jsonb;
  v_set jsonb;
  v_lid text;
  v_res text;
  v_rech text;
  v_dec uuid;
  v_dlam uuid;
  v_clave text;
  v_fila_activa boolean;
  v_ranio integer;
  v_obj boolean;
  v_n integer;
  v_suma bigint;
  v_lam_ids text[] := '{}'::text[];
  v_escritas text[] := '{}'::text[];
  v_ajeno_ok text[] := '{}'::text[];
  v_lam_dec jsonb := '{}'::jsonb;
  v_reg_ids uuid[] := '{}'::uuid[];
  v_lect uuid[] := '{}'::uuid[];
  v_ti_ids uuid[] := '{}'::uuid[];
  v_claves text[] := '{}'::text[];
  v_propias integer := 0;
  v_ajenas integer := 0;
  v_copiadas integer := 0;
  v_fuente text;
  v_resumen jsonb;
  v_permitidas text[] := array[
    'bloque', 'subbloque', 'vendido', 'propuesto', 'metodo', 'referencia_alternativa', 'referencia_tres_meses', 'explicacion',
    'base_siguiente', 'base_normalizada', 'meses', 'origen_meses', 'curva_origen_usada', 'meses_propuestos',
    'curva_origen_propuesta', 'avisos', 'crecimiento_pct', 'decidido', 'origen', 'propuesta_al_decidir', 'nota', 'decidido_at',
    'decidido_por_id', 'decidido_por_nombre', 'decision_ia_fila_id', 'decision_lote_id'
  ];
  v_decision text[] := array[
    'decidido', 'origen', 'nota', 'propuesta_al_decidir', 'decidido_por_id', 'decidido_por_nombre', 'decidido_at',
    'decision_lote_id', 'decision_ia_fila_id'
  ];
  v_cols_tienda text[] := array[
    'decidido', 'origen', 'nota', 'propuesta_al_decidir', 'decidido_at', 'decidido_por_id', 'decidido_por_nombre'
  ];
begin
  if v_lote is null or jsonb_typeof(v_lote) <> 'object' or jsonb_typeof(v_lams) <> 'array'
     or jsonb_typeof(v_regs) <> 'array' or jsonb_typeof(v_tis) <> 'array' then
    raise exception 'payload_invalido: lote, laminas, registros o tiendas con forma incorrecta' using errcode = 'MD011';
  end if;
  v_lote_id := (v_lote ->> 'id')::uuid;
  v_proy_id := (v_lote ->> 'proyeccion_id')::uuid;
  v_tipo := v_lote ->> 'tipo';
  v_deshace := nullif(v_lote ->> 'deshace_lote_id', '')::uuid;
  v_huella := v_lote ->> 'huella_cuerpo';
  v_calc := (v_lote ->> 'calculado_at_esperado')::timestamptz;
  v_anio := (v_lote ->> 'anio')::integer;
  v_perfil := nullif(v_lote ->> 'perfil_id', '')::uuid;
  if v_lote_id is null or v_proy_id is null or v_huella is null or v_anio is null or v_perfil is null then
    raise exception 'payload_invalido: lote sin id, proyeccion_id, huella_cuerpo, anio o perfil_id' using errcode = 'MD011';
  end if;
  if v_tipo is null or v_tipo not in ('mesa', 'revertir_mesa') then
    raise exception 'payload_invalido: tipo de lote desconocido' using errcode = 'MD011';
  end if;
  if (v_tipo = 'revertir_mesa') <> (v_deshace is not null) then
    raise exception 'payload_invalido: deshace_lote_id va con el tipo revertir_mesa y solo con el' using errcode = 'MD011';
  end if;
  if v_tipo = 'mesa' and jsonb_array_length(v_lams) = 0 then
    raise exception 'payload_invalido: un lote mesa trae al menos una lamina' using errcode = 'MD011';
  end if;
  if v_tipo = 'revertir_mesa' and jsonb_array_length(v_lams) > 0 then
    raise exception 'payload_invalido: revertir_mesa no trae laminas, las copia del lote deshecho' using errcode = 'MD011';
  end if;

  select (pf.rol = 'admin') into v_es_admin
    from public.perfiles pf
   where pf.id = v_perfil
     and pf.activo
     and pf.rol in ('admin', 'planner');
  if not found then
    raise exception 'payload_invalido: perfil_no_valido' using errcode = 'MD011';
  end if;

  for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
    if jsonb_typeof(v_l) <> 'object' then
      raise exception 'payload_invalido: lamina que no es un objeto' using errcode = 'MD011';
    end if;
    v_lid := nullif(v_l ->> 'lamina_id', '');
    v_res := nullif(v_l ->> 'resultado', '');
    v_dec := nullif(v_l ->> 'decision_lamina_id', '')::uuid;
    if v_lid is null or v_res is null or char_length(v_res) > 60 or v_res = 'deshecha' then
      raise exception 'payload_invalido: lamina sin lamina_id o con resultado invalido' using errcode = 'MD011';
    end if;
    if v_lid = any (v_lam_ids) then
      raise exception 'payload_invalido: una lamina aparece dos veces en el lote' using errcode = 'MD011';
    end if;
    v_lam_ids := v_lam_ids || v_lid;
    if v_res in ('escrita', 'escrita_parcial', 'adoptada', 'sin_cambios') and v_dec is null then
      raise exception 'payload_invalido: % exige decision_lamina_id', v_res using errcode = 'MD011';
    end if;
    if v_dec is not null and not exists (
      select 1 from public.decisiones_lamina d where d.id = v_dec and d.lamina_id = v_lid and d.anio = v_anio
    ) then
      raise exception 'payload_invalido: la decision no es de la lamina o del anio del lote' using errcode = 'MD011';
    end if;
    if (v_l ? 'gml' and jsonb_typeof(v_l -> 'gml') <> 'array') or (v_l ? 'lectura' and jsonb_typeof(v_l -> 'lectura') <> 'array') then
      raise exception 'payload_invalido: gml y lectura son arreglos' using errcode = 'MD011';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(v_l -> 'gml', '[]'::jsonb)) as g
       where nullif(g ->> 'gml_id', '') is null or nullif(g ->> 'filas', '') is null or (g ->> 'filas')::integer < 0
    ) then
      raise exception 'payload_invalido: gml sin gml_id o sin filas' using errcode = 'MD011';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as q
       where nullif(q ->> 'id', '') is null or nullif(q ->> 'updated_at_esperado', '') is null
    ) then
      raise exception 'payload_invalido: lectura sin id o sin updated_at_esperado' using errcode = 'MD011';
    end if;
    v_lect := v_lect || coalesce((
      select array_agg((q ->> 'id')::uuid) from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as q
    ), '{}'::uuid[]);
    v_lam_dec := v_lam_dec || jsonb_build_object(v_lid, v_dec);
    if v_res in ('escrita', 'escrita_parcial') then
      v_escritas := v_escritas || v_lid;
      if coalesce((v_l ->> 'sobrescribir_ajeno')::boolean, false) then
        v_ajeno_ok := v_ajeno_ok || v_lid;
      end if;
    end if;
  end loop;

  for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
    if jsonb_typeof(v_r) <> 'object' or nullif(v_r ->> 'id', '') is null or nullif(v_r ->> 'fila_clave', '') is null
       or nullif(v_r ->> 'anio', '') is null then
      raise exception 'payload_invalido: registro sin id, fila_clave o anio' using errcode = 'MD011';
    end if;
    v_rech := nullif(v_r ->> 'rechazo', '');
    if v_rech is null then
      if (v_r ->> 'id')::uuid = any (v_reg_ids) then
        raise exception 'payload_invalido: un registro aparece dos veces en el lote' using errcode = 'MD011';
      end if;
      v_reg_ids := v_reg_ids || (v_r ->> 'id')::uuid;
    end if;
    v_ranio := (v_r ->> 'anio')::integer;
    if v_ranio not in (v_anio, v_anio + 1) then
      raise exception 'payload_invalido: un registro no es de Y ni de Y+1' using errcode = 'MD011';
    end if;
    if left(v_r ->> 'fila_clave', 7) in ('lamina:', 'tienda:') then
      raise exception 'payload_invalido: fila_clave reservada' using errcode = 'MD011';
    end if;
    if ((v_r ->> 'fila_clave') || '#' || v_ranio::text) = any (v_claves) then
      raise exception 'payload_invalido: una fila y anio aparecen dos veces en el lote' using errcode = 'MD011';
    end if;
    v_claves := v_claves || ((v_r ->> 'fila_clave') || '#' || v_ranio::text);
    if v_rech is not null then
      if v_tipo = 'mesa' then
        raise exception 'payload_invalido: un lote mesa es todo o nada, sus registros no traen rechazo' using errcode = 'MD011';
      end if;
      if char_length(v_rech) > 60 or v_rech = 'aplicada' then
        raise exception 'payload_invalido: rechazo invalido' using errcode = 'MD011';
      end if;
      if not exists (
        select 1 from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio
           and lf.resultado = 'aplicada'
      ) then
        raise exception 'payload_invalido: el registro rechazado no lo escribio el lote deshecho' using errcode = 'MD011';
      end if;
      continue;
    end if;
    if nullif(v_r ->> 'updated_at_esperado', '') is null then
      raise exception 'payload_invalido: registro sin updated_at_esperado' using errcode = 'MD011';
    end if;
    if v_tipo = 'mesa' and not (coalesce(v_r ->> 'lamina_id', '') = any (v_escritas)) then
      raise exception 'payload_invalido: el registro no es de una lamina escrita del lote' using errcode = 'MD011';
    end if;
    if v_tipo = 'revertir_mesa' and not exists (
      select 1 from public.proyeccion_lote_filas lf
       where lf.lote_id = v_deshace
         and lf.objetivo = 'fila_anio'
         and lf.fila_clave = v_r ->> 'fila_clave'
         and lf.anio = v_ranio
         and lf.resultado = 'aplicada'
    ) then
      raise exception 'payload_invalido: el registro no lo escribio el lote deshecho' using errcode = 'MD011';
    end if;
    v_set := coalesce(v_r -> 'set', '{}'::jsonb);
    if jsonb_typeof(v_set) <> 'object' then
      raise exception 'payload_invalido: set no es un objeto' using errcode = 'MD011';
    end if;
    if exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_permitidas)) then
      raise exception 'payload_invalido: columna fuera de la lista fija de set' using errcode = 'MD011';
    end if;
    if coalesce((v_r ->> 'objetivo')::boolean, false) then
      if exists (select 1 from unnest(v_decision) as k where not (v_set ? k)) then
        raise exception 'payload_invalido: el set del objetivo lleva las nueve columnas de decision' using errcode = 'MD011';
      end if;
      v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
      if v_tipo = 'mesa' then
        if v_x.decidido is null or v_x.origen is distinct from 'manual' or v_x.decision_lote_id is distinct from v_lote_id
           or v_x.decision_ia_fila_id is not null then
          raise exception 'payload_invalido: el objetivo de la mesa es manual, decidido y con decision_lote_id = el lote' using errcode = 'MD011';
        end if;
      else
        v_e := null;
        select lf.anterior into v_e
          from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio
           and lf.resultado = 'aplicada';
        if v_e is null then
          raise exception 'payload_invalido: el registro no lo escribio el lote deshecho' using errcode = 'MD011';
        end if;
        v_w := jsonb_populate_record(null::public.proyeccion_fila_anios, v_e);
        if v_x.decidido is distinct from v_w.decidido
           or v_x.origen is distinct from v_w.origen
           or v_x.nota is distinct from v_w.nota
           or v_x.propuesta_al_decidir is distinct from v_w.propuesta_al_decidir
           or v_x.decidido_por_id is distinct from v_w.decidido_por_id
           or v_x.decidido_por_nombre is distinct from v_w.decidido_por_nombre
           or v_x.decidido_at is distinct from v_w.decidido_at
           or v_x.decision_lote_id is distinct from v_w.decision_lote_id
           or v_x.decision_ia_fila_id is distinct from v_w.decision_ia_fila_id then
          raise exception 'payload_invalido: deshacer restaura exactamente la decision de anterior' using errcode = 'MD011';
        end if;
      end if;
    else
      if exists (select 1 from unnest(v_decision || 'crecimiento_pct'::text) as k where v_set ? k) then
        raise exception 'payload_invalido: un registro no objetivo no lleva columnas de decision' using errcode = 'MD011';
      end if;
    end if;
  end loop;

  for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
    if jsonb_typeof(v_t) <> 'object' or nullif(v_t ->> 'id', '') is null or nullif(v_t ->> 'updated_at_esperado', '') is null then
      raise exception 'payload_invalido: total de tienda sin id o sin updated_at_esperado' using errcode = 'MD011';
    end if;
    if (v_t ->> 'id')::uuid = any (v_ti_ids) then
      raise exception 'payload_invalido: un total de tienda aparece dos veces en el lote' using errcode = 'MD011';
    end if;
    v_ti_ids := v_ti_ids || (v_t ->> 'id')::uuid;
    v_set := coalesce(v_t -> 'set', '{}'::jsonb);
    if jsonb_typeof(v_set) <> 'object' or not (v_set ? 'decidido')
       or exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_cols_tienda)) then
      raise exception 'payload_invalido: set del total de tienda fuera de su lista fija' using errcode = 'MD011';
    end if;
    if v_tipo = 'mesa' and (nullif(v_set ->> 'decidido', '') is null or v_set ->> 'origen' is distinct from 'manual') then
      raise exception 'payload_invalido: la mesa fija el total de tienda a mano con cifra' using errcode = 'MD011';
    end if;
    if v_t ? 'delta_por_gml' and jsonb_typeof(v_t -> 'delta_por_gml') not in ('object', 'null') then
      raise exception 'payload_invalido: delta_por_gml no es un objeto' using errcode = 'MD011';
    end if;
  end loop;

  select * into v_proy
    from public.proyecciones
   where id = v_proy_id
     for no key update;
  if not found then
    raise exception 'proyeccion_no_encontrada' using errcode = 'MD001';
  end if;

  select * into v_ex
    from public.proyeccion_lotes
   where id = v_lote_id;
  if found then
    if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
      return public.respuesta_decision_mesa(v_lote_id, true);
    end if;
    raise exception 'lote_ajeno' using errcode = 'MD004';
  end if;

  if not v_proy.activo then
    raise exception 'proyeccion_no_encontrada' using errcode = 'MD001';
  end if;
  if v_proy.estado <> 'en_trabajo' then
    raise exception 'proyeccion_%', v_proy.estado using errcode = 'MD001';
  end if;
  if v_proy.anio_en_curso <> v_anio then
    raise exception 'payload_invalido: el anio del lote no es el de la proyeccion' using errcode = 'MD011';
  end if;
  if v_proy.calculando_desde is not null and v_proy.calculando_desde > now() - interval '15 minutes' then
    raise exception 'calculo_en_curso' using errcode = 'MD002';
  end if;
  if v_proy.calculado_at is null or v_calc is distinct from v_proy.calculado_at then
    raise exception 'datos_cambiaron' using errcode = 'MD003';
  end if;
  if v_tipo = 'revertir_mesa' then
    select * into v_des
      from public.proyeccion_lotes
     where id = v_deshace;
    if not found or v_des.proyeccion_id is distinct from v_proy_id or v_des.tipo <> 'mesa' or v_des.anio <> v_anio then
      raise exception 'no_revertible' using errcode = 'MD005';
    end if;
    if exists (select 1 from public.proyeccion_lotes l where l.deshace_lote_id = v_deshace) then
      raise exception 'ya_deshecho' using errcode = 'MD005';
    end if;
    if exists (
      select 1 from public.proyeccion_lotes l
       where l.proyeccion_id = v_proy_id
         and l.tipo = 'mesa'
         and l.confirmacion_id = v_des.confirmacion_id
         and (l.created_at, l.id) > (v_des.created_at, v_des.id)
         and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
    ) then
      raise exception 'no_revertible: tanda_posterior_sin_deshacer' using errcode = 'MD005';
    end if;
    if exists (
      select 1
        from public.proyeccion_lote_filas lf0
        join public.decisiones_lamina d0 on d0.id = lf0.decision_lamina_id
        join public.proyeccion_lotes l on l.proyeccion_id = v_proy_id
                                      and l.tipo = 'mesa'
                                      and l.confirmacion_id <> v_des.confirmacion_id
                                      and (l.created_at, l.id) > (v_des.created_at, v_des.id)
        join public.proyeccion_lote_filas lf1 on lf1.lote_id = l.id
                                            and lf1.objetivo = 'lamina'
                                            and lf1.resultado in ('escrita', 'escrita_parcial', 'adoptada')
        join public.decisiones_lamina d1 on d1.id = lf1.decision_lamina_id
       where lf0.lote_id = v_deshace
         and lf0.objetivo = 'lamina'
         and lf0.resultado in ('escrita', 'escrita_parcial', 'adoptada')
         and d1.lamina_id = d0.lamina_id
         and d1.anio = d0.anio
         and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
    ) then
      raise exception 'no_revertible: escritura_posterior_sin_deshacer' using errcode = 'MD005';
    end if;
  end if;

  for v_lid in select x from unnest(v_lam_ids) as x order by x collate "C" loop
    perform pg_advisory_xact_lock(hashtext('mesa_decision:' || v_lid), v_anio);
  end loop;
  for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
    if v_l ->> 'resultado' in ('escrita', 'escrita_parcial', 'adoptada', 'sin_cambios') then
      select * into v_d from public.decisiones_lamina where id = (v_l ->> 'decision_lamina_id')::uuid;
      if v_d.tipo <> 'aprobacion'
         or exists (
           select 1 from public.decisiones_lamina d2
            where d2.lamina_id = v_d.lamina_id
              and d2.anio = v_d.anio
              and d2.version > v_d.version
              and d2.tipo in ('aprobacion', 'retiro')
         )
         or not exists (select 1 from public.laminas lm where lm.id = v_d.lamina_id and lm.activo)
         or exists (
           select 1 from unnest(v_d.gml_ids) as g(gml_id)
            where not exists (
              select 1 from public.lamina_gml lg
               where lg.lamina_id = v_d.lamina_id and lg.gml_id = g.gml_id and lg.activo
            )
         )
         or exists (
           select 1 from public.lamina_gml lg
            where lg.lamina_id = v_d.lamina_id and lg.activo and not (lg.gml_id = any (v_d.gml_ids))
         ) then
        raise exception 'decision_no_vigente: %', v_d.lamina_id using errcode = 'MD008';
      end if;
      if v_l ->> 'resultado' = 'adoptada' and exists (
        select 1
          from public.proyeccion_lote_filas lf
          join public.proyeccion_lotes l on l.id = lf.lote_id
         where l.proyeccion_id = v_proy_id
           and l.tipo = 'mesa'
           and lf.objetivo = 'lamina'
           and lf.decision_lamina_id = v_d.id
           and lf.resultado in ('escrita', 'adoptada')
           and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
      ) then
        raise exception 'cambio_concurrente: ya_adoptada %', v_d.lamina_id using errcode = 'MD007';
      end if;
    end if;
  end loop;

  begin
    perform 1
       from public.proyeccion_fila_anios a
       join public.proyeccion_filas pf on pf.id = a.fila_id
      where a.id = any (v_reg_ids || v_lect)
        and pf.proyeccion_id = v_proy_id
      order by a.fila_id, a.anio
        for update of a;
    perform 1
       from public.proyeccion_tiendas t
      where t.id = any (v_ti_ids)
        and t.proyeccion_id = v_proy_id
      order by t.tienda_id, t.anio
        for update;

    for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
      for v_g in select e.value from jsonb_array_elements(coalesce(v_l -> 'gml', '[]'::jsonb)) as e loop
        select count(*) into v_n
          from public.proyeccion_filas pf
         where pf.proyeccion_id = v_proy_id
           and pf.gml_id = (v_g ->> 'gml_id')::uuid
           and pf.activo;
        if v_n <> (v_g ->> 'filas')::integer then
          raise exception 'filas_cambiaron: %', v_g ->> 'gml_id' using errcode = 'MD006';
        end if;
      end loop;
      for v_q in select e.value from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as e loop
        select a.* into v_a
          from public.proyeccion_fila_anios a
          join public.proyeccion_filas pf on pf.id = a.fila_id
         where a.id = (v_q ->> 'id')::uuid
           and pf.proyeccion_id = v_proy_id;
        if not found or v_a.updated_at is distinct from (v_q ->> 'updated_at_esperado')::timestamptz then
          raise exception 'cambio_concurrente: %', v_q ->> 'id' using errcode = 'MD007';
        end if;
      end loop;
    end loop;

    for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
      if nullif(v_r ->> 'rechazo', '') is not null then
        continue;
      end if;
      select a.* into v_a
        from public.proyeccion_fila_anios a
        join public.proyeccion_filas pf on pf.id = a.fila_id
       where a.id = (v_r ->> 'id')::uuid
         and pf.proyeccion_id = v_proy_id;
      if not found then
        raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
      end if;
      select pf.clave, pf.activo into v_clave, v_fila_activa
        from public.proyeccion_filas pf
       where pf.id = v_a.fila_id;
      if v_clave is distinct from v_r ->> 'fila_clave' or v_a.anio <> (v_r ->> 'anio')::integer then
        raise exception 'payload_invalido: fila_clave o anio no son los del registro' using errcode = 'MD011';
      end if;
      if v_tipo = 'mesa' and not exists (
        select 1
          from public.proyeccion_filas pf
          join public.lamina_gml lg on lg.gml_id = pf.gml_id and lg.activo
         where pf.id = v_a.fila_id
           and lg.lamina_id = v_r ->> 'lamina_id'
      ) then
        raise exception 'payload_invalido: el registro no es de un GML de la lamina' using errcode = 'MD011';
      end if;
      if v_a.updated_at is distinct from (v_r ->> 'updated_at_esperado')::timestamptz then
        raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
      end if;
      if not v_a.activo or not v_fila_activa then
        raise exception 'filas_cambiaron: %', v_r ->> 'id' using errcode = 'MD006';
      end if;
      if coalesce((v_r ->> 'objetivo')::boolean, false) then
        if v_tipo = 'mesa' then
          v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, coalesce(v_r -> 'set', '{}'::jsonb));
          if v_a.decidido is not null and v_a.origen = 'manual' and v_a.decision_lote_id is null
             and v_a.decision_ia_fila_id is null and v_a.decidido is distinct from v_x.decidido then
            if v_a.decidido_por_id is not distinct from v_perfil then
              v_propias := v_propias + 1;
            elsif v_proy.copiada_de_id is not null and v_a.decidido_at is not null and v_a.decidido_at < v_proy.created_at
              and left(coalesce(v_a.nota, ''), 16) = 'Mesa de decisión' and v_a.decidido_por_id is not null and (
              exists (
                select 1 from public.decisiones_lamina d
                 where d.lamina_id = v_r ->> 'lamina_id'
                   and d.anio = v_anio
                   and d.tipo = 'aprobacion'
                   and d.perfil_id = v_a.decidido_por_id
              )
              or exists (
                select 1
                  from public.proyeccion_lotes l
                  join public.proyeccion_lote_filas lf on lf.lote_id = l.id
                  join public.decisiones_lamina d on d.id = lf.decision_lamina_id
                 where l.proyeccion_id = v_proy.copiada_de_id
                   and l.tipo = 'mesa'
                   and l.perfil_id = v_a.decidido_por_id
                   and l.created_at < v_proy.created_at
                   and lf.objetivo = 'lamina'
                   and lf.resultado in ('escrita', 'escrita_parcial')
                   and d.lamina_id = v_r ->> 'lamina_id'
                   and d.anio = v_anio
                   and not exists (
                     select 1 from public.proyeccion_lotes r
                      where r.deshace_lote_id = l.id
                        and r.created_at < v_proy.created_at
                   )
              )
            ) then
              v_copiadas := v_copiadas + 1;
            else
              v_ajenas := v_ajenas + 1;
              if not (v_es_admin and (v_r ->> 'lamina_id') = any (v_ajeno_ok)) then
                raise exception 'manual_ajeno_sin_confirmar: %', v_r ->> 'lamina_id' using errcode = 'MD009';
              end if;
            end if;
          end if;
        elsif v_a.decision_lote_id is distinct from v_deshace then
          raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
        end if;
      end if;
    end loop;

    for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
      select * into v_ti
        from public.proyeccion_tiendas
       where id = (v_t ->> 'id')::uuid
         and proyeccion_id = v_proy_id;
      if not found or v_ti.updated_at is distinct from (v_t ->> 'updated_at_esperado')::timestamptz then
        raise exception 'cambio_concurrente: %', v_t ->> 'id' using errcode = 'MD007';
      end if;
      if not v_ti.activo then
        raise exception 'filas_cambiaron: %', v_t ->> 'id' using errcode = 'MD006';
      end if;
      if v_tipo = 'revertir_mesa' and not exists (
        select 1 from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'tienda'
           and lf.tienda_id = v_ti.tienda_id
           and lf.anio = v_ti.anio
           and lf.resultado = 'aplicada'
      ) then
        raise exception 'payload_invalido: el lote deshecho no movio ese total de tienda' using errcode = 'MD011';
      end if;
    end loop;

    v_fuente := case when v_tipo = 'mesa' then 'mesa' else 'revertir' end;

    for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
      v_rech := nullif(v_r ->> 'rechazo', '');
      v_ranio := (v_r ->> 'anio')::integer;
      v_dlam := null;
      if v_tipo = 'mesa' then
        v_dlam := nullif(v_lam_dec ->> (v_r ->> 'lamina_id'), '')::uuid;
      else
        select lf.decision_lamina_id into v_dlam
          from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio;
      end if;
      if v_rech is not null then
        insert into public.proyeccion_lote_filas (
          lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, valor_actual, decidido_anterior,
          anterior, objetivo, decision_lamina_id
        )
        values (
          v_lote_id,
          (select pf.id from public.proyeccion_filas pf where pf.proyeccion_id = v_proy_id and pf.clave = v_r ->> 'fila_clave'),
          v_r ->> 'fila_clave', coalesce(v_r ->> 'gm_clave', ''), v_ranio, v_fuente, v_rech, null,
          nullif(v_r ->> 'valor_esperado', '')::integer, nullif(v_r ->> 'valor_actual', '')::integer,
          nullif(v_r ->> 'decidido_anterior', '')::integer, null, 'fila_anio', v_dlam
        );
        continue;
      end if;

      select a.* into v_a from public.proyeccion_fila_anios a where a.id = (v_r ->> 'id')::uuid;
      v_set := coalesce(v_r -> 'set', '{}'::jsonb);
      v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
      update public.proyeccion_fila_anios a
         set bloque = case when v_set ? 'bloque' then v_x.bloque else a.bloque end,
             subbloque = case when v_set ? 'subbloque' then v_x.subbloque else a.subbloque end,
             vendido = case when v_set ? 'vendido' then v_x.vendido else a.vendido end,
             propuesto = case when v_set ? 'propuesto' then v_x.propuesto else a.propuesto end,
             metodo = case when v_set ? 'metodo' then v_x.metodo else a.metodo end,
             referencia_alternativa = case when v_set ? 'referencia_alternativa' then v_x.referencia_alternativa else a.referencia_alternativa end,
             referencia_tres_meses = case when v_set ? 'referencia_tres_meses' then v_x.referencia_tres_meses else a.referencia_tres_meses end,
             explicacion = case when v_set ? 'explicacion' then v_x.explicacion else a.explicacion end,
             base_siguiente = case when v_set ? 'base_siguiente' then v_x.base_siguiente else a.base_siguiente end,
             base_normalizada = case when v_set ? 'base_normalizada' then v_x.base_normalizada else a.base_normalizada end,
             meses = case when v_set ? 'meses' then v_x.meses else a.meses end,
             origen_meses = case when v_set ? 'origen_meses' then v_x.origen_meses else a.origen_meses end,
             curva_origen_usada = case when v_set ? 'curva_origen_usada' then v_x.curva_origen_usada else a.curva_origen_usada end,
             meses_propuestos = case when v_set ? 'meses_propuestos' then v_x.meses_propuestos else a.meses_propuestos end,
             curva_origen_propuesta = case when v_set ? 'curva_origen_propuesta' then v_x.curva_origen_propuesta else a.curva_origen_propuesta end,
             avisos = case when v_set ? 'avisos' then v_x.avisos else a.avisos end,
             crecimiento_pct = case when v_set ? 'crecimiento_pct' then v_x.crecimiento_pct else a.crecimiento_pct end,
             decidido = case when v_set ? 'decidido' then v_x.decidido else a.decidido end,
             origen = case when v_set ? 'origen' then v_x.origen else a.origen end,
             propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_x.propuesta_al_decidir else a.propuesta_al_decidir end,
             nota = case when v_set ? 'nota' then v_x.nota else a.nota end,
             decidido_at = case when v_set ? 'decidido_at' then v_x.decidido_at else a.decidido_at end,
             decidido_por_id = case when v_set ? 'decidido_por_id' then v_x.decidido_por_id else a.decidido_por_id end,
             decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_x.decidido_por_nombre else a.decidido_por_nombre end,
             decision_ia_fila_id = case when v_set ? 'decision_ia_fila_id' then v_x.decision_ia_fila_id else a.decision_ia_fila_id end,
             decision_lote_id = case when v_set ? 'decision_lote_id' then v_x.decision_lote_id else a.decision_lote_id end
       where a.id = (v_r ->> 'id')::uuid
         and a.activo = true
      returning a.* into v_w;
      get diagnostics v_n = row_count;
      if v_n <> 1 then
        raise exception 'registro_no_escrito' using errcode = 'MD012';
      end if;
      select sum(x) into v_suma from unnest(v_w.meses) as x;
      if (v_w.meses is null and v_w.decidido is not null and coalesce((v_r ->> 'objetivo')::boolean, false))
         or (v_w.meses is not null and coalesce(v_suma, 0) <> coalesce(v_w.decidido, v_w.propuesto, 0)) then
        raise exception 'meses_no_cuadran: %#%', v_r ->> 'fila_clave', v_ranio using errcode = 'MD010';
      end if;

      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, decidido_anterior, anterior, objetivo,
        decision_lamina_id
      )
      values (
        v_lote_id, v_a.fila_id, v_r ->> 'fila_clave', coalesce(v_r ->> 'gm_clave', ''), v_ranio, v_fuente, 'aplicada',
        coalesce(v_w.decidido, v_w.propuesto, 0), nullif(v_r ->> 'valor_esperado', '')::integer, v_a.decidido,
        jsonb_build_object(
          'decidido', v_a.decidido,
          'origen', v_a.origen,
          'nota', v_a.nota,
          'propuesta_al_decidir', v_a.propuesta_al_decidir,
          'decidido_por_id', v_a.decidido_por_id,
          'decidido_por_nombre', v_a.decidido_por_nombre,
          'decidido_at', v_a.decidido_at,
          'decision_lote_id', v_a.decision_lote_id,
          'decision_ia_fila_id', v_a.decision_ia_fila_id,
          'vigente', coalesce(v_a.decidido, v_a.propuesto, 0)
        ),
        'fila_anio', v_dlam
      );
    end loop;

    for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
      select * into v_ti from public.proyeccion_tiendas where id = (v_t ->> 'id')::uuid;
      v_set := coalesce(v_t -> 'set', '{}'::jsonb);
      v_tx := jsonb_populate_record(null::public.proyeccion_tiendas, v_set);
      update public.proyeccion_tiendas t
         set decidido = case when v_set ? 'decidido' then v_tx.decidido else t.decidido end,
             origen = case when v_set ? 'origen' then v_tx.origen else t.origen end,
             nota = case when v_set ? 'nota' then v_tx.nota else t.nota end,
             propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_tx.propuesta_al_decidir else t.propuesta_al_decidir end,
             decidido_at = case when v_set ? 'decidido_at' then v_tx.decidido_at else t.decidido_at end,
             decidido_por_id = case when v_set ? 'decidido_por_id' then v_tx.decidido_por_id else t.decidido_por_id end,
             decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_tx.decidido_por_nombre else t.decidido_por_nombre end
       where t.id = (v_t ->> 'id')::uuid
         and t.activo = true
      returning t.* into v_tw;
      get diagnostics v_n = row_count;
      if v_n <> 1 then
        raise exception 'registro_no_escrito' using errcode = 'MD012';
      end if;
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, decidido_anterior, anterior, objetivo, tienda_id
      )
      values (
        v_lote_id, null, 'tienda:' || v_ti.tienda_id::text, 'tienda', v_ti.anio, v_fuente, 'aplicada', v_tw.decidido, v_ti.decidido,
        jsonb_build_object(
          'decidido', v_ti.decidido,
          'origen', v_ti.origen,
          'nota', v_ti.nota,
          'propuesta_al_decidir', v_ti.propuesta_al_decidir,
          'decidido_at', v_ti.decidido_at,
          'decidido_por_id', v_ti.decidido_por_id,
          'decidido_por_nombre', v_ti.decidido_por_nombre,
          'delta_por_gml', case when jsonb_typeof(v_t -> 'delta_por_gml') = 'object' then v_t -> 'delta_por_gml' else null end
        ),
        'tienda', v_ti.tienda_id
      );
    end loop;

    if v_tipo = 'mesa' then
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, objetivo, decision_lamina_id
      )
      select v_lote_id, null, 'lamina:' || (e.value ->> 'lamina_id'), 'lamina', v_anio, v_fuente, e.value ->> 'resultado',
             nullif(e.value ->> 'valor', '')::integer, 'lamina', nullif(e.value ->> 'decision_lamina_id', '')::uuid
        from jsonb_array_elements(v_lams) as e;
    else
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, objetivo, decision_lamina_id
      )
      select v_lote_id, null, lf.fila_clave, 'lamina', v_anio, v_fuente, 'deshecha', lf.valor, 'lamina', lf.decision_lamina_id
        from public.proyeccion_lote_filas lf
       where lf.lote_id = v_deshace
         and lf.objetivo = 'lamina'
         and lf.resultado in ('escrita', 'escrita_parcial', 'adoptada');
    end if;

    select jsonb_build_object(
        'pedidas', count(*) filter (where f.objetivo = 'fila_anio'),
        'aplicadas', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
        'rechazadas', coalesce((
          select jsonb_object_agg(q.resultado, q.n)
            from (
              select f2.resultado, count(*) as n
                from public.proyeccion_lote_filas f2
               where f2.lote_id = v_lote_id
                 and f2.objetivo = 'fila_anio'
                 and f2.resultado <> 'aplicada'
               group by f2.resultado
            ) q
        ), '{}'::jsonb),
        'por_fuente', '{"ia": {"filas": 0, "unidades": 0}, "metodo": {"filas": 0, "unidades": 0}}'::jsonb || jsonb_build_object(
          v_fuente, jsonb_build_object(
            'filas', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
            'unidades', coalesce(sum(f.valor) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'), 0)
          )
        ),
        'mesa', jsonb_build_object(
          'laminas', coalesce((
            select jsonb_object_agg(q.resultado, q.n)
              from (
                select f3.resultado, count(*) as n
                  from public.proyeccion_lote_filas f3
                 where f3.lote_id = v_lote_id
                   and f3.objetivo = 'lamina'
                 group by f3.resultado
              ) q
          ), '{}'::jsonb),
          'gml', (
            select count(distinct pf.gml_id)
              from public.proyeccion_lote_filas f4
              join public.proyeccion_filas pf on pf.id = f4.fila_id
             where f4.lote_id = v_lote_id
               and f4.objetivo = 'fila_anio'
               and f4.resultado = 'aplicada'
          ),
          'registros', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
          'unidades_por_anio', coalesce((
            select jsonb_object_agg(q.anio::text, jsonb_build_object('antes', q.antes, 'despues', q.despues))
              from (
                select f5.anio, sum((f5.anterior ->> 'vigente')::integer) as antes, sum(f5.valor) as despues
                  from public.proyeccion_lote_filas f5
                 where f5.lote_id = v_lote_id
                   and f5.objetivo = 'fila_anio'
                   and f5.resultado = 'aplicada'
                 group by f5.anio
              ) q
          ), '{}'::jsonb),
          'manual_sobrescritas', jsonb_build_object('propias', v_propias, 'ajenas', v_ajenas, 'mesa_copiada', v_copiadas),
          'totales_tienda', count(*) filter (where f.objetivo = 'tienda')
        )
      )
      into v_resumen
      from public.proyeccion_lote_filas f
     where f.lote_id = v_lote_id;

    insert into public.proyeccion_lotes (
      id, confirmacion_id, proyeccion_id, tipo, revierte_lote_id, deshace_lote_id, anio, huella_cuerpo, calculado_at_proyeccion,
      filtro, resumen, efecto_gm_previsto, revision_confirmada, propuestas_gm, nota, perfil_id, usuario_nombre, created_at
    )
    select
      x.id, x.confirmacion_id, v_proy_id, v_tipo, null, v_deshace, v_anio, v_huella, v_proy.calculado_at,
      case when jsonb_typeof(x.filtro) = 'object' then x.filtro else '{}'::jsonb end,
      v_resumen,
      case when jsonb_typeof(x.efecto_gm_previsto) = 'array' then x.efecto_gm_previsto else '[]'::jsonb end,
      coalesce(x.revision_confirmada, false), '{}'::uuid[], x.nota, v_perfil, x.usuario_nombre, clock_timestamp()
    from jsonb_to_record(v_lote) as x(
      id uuid, confirmacion_id uuid, filtro jsonb, efecto_gm_previsto jsonb, revision_confirmada boolean, nota text, usuario_nombre text
    );
  exception
    when unique_violation then
      select * into v_ex
        from public.proyeccion_lotes
       where id = v_lote_id;
      if not found then
        raise;
      end if;
      if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
        return public.respuesta_decision_mesa(v_lote_id, true);
      end if;
      raise exception 'lote_ajeno' using errcode = 'MD004';
  end;

  return public.respuesta_decision_mesa(v_lote_id, false);
end;
$$;

revoke execute on function public.aplicar_decision_mesa(jsonb) from public, anon, authenticated;
grant execute on function public.aplicar_decision_mesa(jsonb) to service_role;

comment on function public.aplicar_decision_mesa(jsonb) is
  'M7 07j E2 (0046): escribe un lote mesa (una tanda de la escritura de laminas aprobadas, o una adopcion) o revertir_mesa (deshace_lote_id: deshacer un lote mesa entero) en una transaccion, TODO O NADA. Valida el payload (MD011), bloquea la proyeccion (for no key update) antes de la idempotencia por lote.id (repetido o MD004), estado MD001, calculo vivo MD002, calculado_at MD003, lote deshecho MD005; candado de aviso por lamina (misma clave que registrar_decision_lamina) y aprobacion vigente y con la composicion de hoy MD008; pasada 1 for update en orden (fila_id, anio) y (tienda_id, anio): filas activas por GML MD006, updated_at MD007, manual ajeno sin admin ni casilla MD009 (con la excepcion de lo copiado por copiar_de); pasada 2 update de lista fija de 07g, Sigma meses = vigente MD010, row_count MD012. Lineas lamina, fila_anio (con anterior) y tienda (con delta_por_gml); resumen 07g + mesa; cabecera al final. Devuelve respuesta_decision_mesa. Solo service_role.';

-- ===========================================================================================================================================
-- 4. `tablero_proyeccion` (M14) con la clase `mesa` (§2.2, I16)
-- ===========================================================================================================================================
-- `create or replace` que SOLO añade la clase. El cuerpo es, línea a línea, el de la 0041 (la última migración que definió esta función;
-- ninguna de la 0042 a la 0045 la toca) con estos tres cambios, y ningún otro:
--   (a) `pr.lotes_mesa`: los ids de los lotes `tipo = 'mesa'` de la proyección, UNA vez por llamada (índice
--       `proyeccion_lotes_proyeccion_created_idx` de la 0031). Así no se cruza `reg` con `proyeccion_lotes` (la nota «CÓMO ESTÁ ESCRITA» de
--       la 0041: nada de cruces que el planificador pueda convertir en un bucle anidado sin índice).
--   (b) en `dec`, la clase `mesa` (el registro lo escribió un lote `mesa` y nadie lo cambió después) va ANTES que `lote` (orden excluyente:
--       mesa > lote > ia > origen > sin decidir), para que «Cómo se decidió» y el puente muestren «Mesa de decisión» aparte de «Aprobado
--       en bloque» y de «Fijado a mano». Se compara con `coalesce((select pr.lotes_mesa from pr), '{}')` (un initplan que se evalúa una
--       vez) y NO con una columna nueva en `reg`: una primera versión con `reg.es_mesa` ensanchaba ese CTE materializado y duplicaba el
--       derrame a disco del sort de su ventana (temp 470 -> 977 páginas con 6 400 registros); así queda igual que la 0041 (medición al pie).
--   (c) la clave `decisiones.mesa` = { n, u } en cada año, antes de `lote`.
-- Lo demás no cambia: en particular `es_manual` (y con él `delta_manual` del puente) sigue exigiendo `decision_lote_id` nulo, así que lo
-- escrito por la mesa nunca cuenta como «a mano» (y un `revertir_mesa` que devuelve la decisión manual anterior la vuelve a contar). La
-- huella (`huella_proyeccion`) no cambia: las aprobaciones de dirección vigentes siguen valiendo. El TypeScript de M14 (`ClaseDecision`,
-- `CLASES`, `alertaOrigenDecisiones`, fuera de `CLASES_SIN_CAMBIAR`) cambia en la misma entrega; el analizador toma `mesa` ausente como 0.
create or replace function public.tablero_proyeccion(p_proyeccion_id uuid, p jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with pr as materialized (
    select
      pp.id,
      pp.anio_en_curso as y,
      extract(month from pp.hasta_periodo)::integer as k,
      case
        when jsonb_typeof(pp.parametros #> '{crecimiento_resto_usado,pct}') = 'number'
          then (pp.parametros #>> '{crecimiento_resto_usado,pct}')::numeric
        else null
      end as resto_pct,
      case
        when jsonb_typeof(pp.parametros #> '{crecimiento_resto_usado,sobre_base}') = 'string'
          then pp.parametros #>> '{crecimiento_resto_usado,sobre_base}'
        else null
      end as resto_sobre_base,
      array(
        select e.t ->> 'tienda_id'
        from jsonb_array_elements(
               case
                 when jsonb_typeof(pp.parametros #> array['bloques', (pp.anio_en_curso + 1)::text, 'mismas']) = 'array'
                   then pp.parametros #> array['bloques', (pp.anio_en_curso + 1)::text, 'mismas']
                 else '[]'::jsonb
               end
             ) as e(t)
        where e.t ->> 'tienda_id' is not null
      ) as mis_ids,
      case when jsonb_typeof(p -> 'gml_ids') = 'array'
           then array(select jsonb_array_elements_text(p -> 'gml_ids'))::uuid[] end as gml_ids,
      case when jsonb_typeof(p -> 'agrupacion_marca_ids') = 'array'
           then array(select jsonb_array_elements_text(p -> 'agrupacion_marca_ids'))::uuid[] end as am_ids,
      case when jsonb_typeof(p -> 'temporadas') = 'array'
           then array(select jsonb_array_elements_text(p -> 'temporadas')) end as temporadas,
      nullif(p ->> 'unidad_marca_id', '')::uuid as unidad,
      nullif(p ->> 'desglose', '') as desglose,
      array(
        select l.id
        from public.proyeccion_lotes l
        where l.proyeccion_id = pp.id
          and l.tipo = 'mesa'
      ) as lotes_mesa
    from public.proyecciones pp
    where pp.id = p_proyeccion_id
  ),
  filas as materialized (
    select
      f.id,
      f.clave,
      f.gml_id,
      coalesce(f.equivalencia_id, '00000000-0000-0000-0000-000000000000'::uuid) as eq_nodo,
      f.agrupacion_marca_id,
      f.tienda_id,
      f.temporada,
      f.factores_mes -> (select pr.y::text from pr) as phi,
      n.genero_id,
      n.mundo_id,
      first_value(case when f.tienda_id is null then f.id end) over w as base_id,
      first_value(case when f.tienda_id is null then f.participaciones -> 'por_marca' end) over w as pm_base
    from public.proyeccion_filas f
    join public.genero_mundo_linea n on n.id = f.gml_id
    where f.proyeccion_id = p_proyeccion_id
      and f.activo
    window w as (
      partition by f.gml_id, coalesce(f.equivalencia_id, '00000000-0000-0000-0000-000000000000'::uuid), f.agrupacion_marca_id
      order by (f.tienda_id is not null), f.clave collate "C"
    )
  ),
  reg as materialized (
    select
      a.anio,
      (a.anio = pr.y) as es_y,
      a.bloque,
      a.subbloque,
      a.vendido,
      a.propuesto,
      a.decidido,
      a.origen,
      a.decision_lote_id,
      a.decision_ia_fila_id,
      a.decidido_por_nombre,
      a.decidido_at,
      a.propuesta_al_decidir,
      a.meses,
      a.meses_propuestos,
      a.base_siguiente,
      a.base_normalizada,
      coalesce(a.decidido, a.propuesto, 0) as vig,
      (
        a.decidido is not null
        and a.decision_lote_id is null
        and a.decision_ia_fila_id is null
        and a.origen is not distinct from 'manual'
      ) as es_manual,
      coalesce((select sum(x.u) from unnest(a.meses) as x(u)), 0) as suma_meses,
      coalesce((select sum(x.u) from unnest(a.meses) with ordinality as x(u, i) where x.i > pr.k), 0) as resto,
      f.clave,
      f.gml_id,
      f.agrupacion_marca_id,
      f.tienda_id,
      f.temporada,
      f.phi,
      exists (
        select 1
        from jsonb_array_elements(case when jsonb_typeof(f.phi) = 'array' then f.phi else '[]'::jsonb end) as e(v)
        where jsonb_typeof(e.v) = 'number'
          and e.v <> '1'::jsonb
      ) as con_factor_y,
      f.genero_id,
      f.mundo_id,
      case when jsonb_typeof(f.pm_base) = 'array' then jsonb_array_length(f.pm_base) > 0 else false end as con_pm,
      case when jsonb_typeof(f.pm_base) = 'array' then f.pm_base else '[]'::jsonb end as pm,
      coalesce(
        bool_or(f.id = f.base_id and a.anio = pr.y + 1 and a.base_siguiente is not null)
          over (partition by f.gml_id, f.eq_nodo, f.agrupacion_marca_id),
        false
      ) as base_con_b,
      (f.tienda_id is not null and f.tienda_id::text = any (pr.mis_ids)) as en_mismas_sig
    from pr
    join filas f on true
    join public.proyeccion_fila_anios a
      on a.fila_id = f.id
     and a.activo
     and a.anio in (pr.y, pr.y + 1)
  ),
  rec as materialized (
    select
      r.*,
      case
        when pr.unidad is null then 1::numeric
        when r.con_pm then coalesce((
          select sum((e.m ->> 'participacion')::numeric)
          from jsonb_array_elements(r.pm) as e(m)
          where jsonb_typeof(e.m -> 'participacion') = 'number'
            and e.m ->> 'marca_id' = pr.unidad::text
        ), 0)
        else 0::numeric
      end as w
    from pr
    join reg r on true
    where (pr.gml_ids is null or r.gml_id = any (pr.gml_ids))
      and (pr.am_ids is null or r.agrupacion_marca_id = any (pr.am_ids))
      and (pr.temporadas is null or coalesce(r.temporada, 'sin_temporada') = any (pr.temporadas))
  ),
  rs as materialized (
    select r.*
    from rec r
    where r.w > 0
  ),
  mes as materialized (
    select
      q.anio,
      q.tienda_id,
      q.bloque,
      q.subbloque,
      jsonb_agg(round(q.u) order by q.i) as meses,
      jsonb_agg(round(q.u_sn, 2) order by q.i) as meses_sn
    from (
      select
        r.anio,
        r.tienda_id,
        case when r.tienda_id is not null then r.bloque end as bloque,
        case when r.tienda_id is not null then r.subbloque end as subbloque,
        x.i,
        coalesce(sum(r.w * x.u), 0) as u,
        coalesce(sum(
          r.w * x.u / (
            case
              when jsonb_typeof(r.phi -> (x.i - 1)::integer) = 'number' then
                case
                  when (r.phi ->> (x.i - 1)::integer)::numeric > 0 then (r.phi ->> (x.i - 1)::integer)::numeric
                  else 1::numeric
                end
              else 1::numeric
            end
          )
        ), 0) as u_sn
      from rs r
      cross join lateral unnest(r.meses) with ordinality as x(u, i)
      group by 1, 2, 3, 4, 5
    ) q
    group by q.anio, q.tienda_id, q.bloque, q.subbloque
  ),
  tot as materialized (
    select
      r.anio,
      r.tienda_id,
      case when r.tienda_id is not null then r.bloque end as bloque,
      case when r.tienda_id is not null then r.subbloque end as subbloque,
      sum(r.w * r.vig) as vigente,
      sum(r.w * r.propuesto) as propuesto,
      sum(r.w * r.vendido) as vendido,
      sum(r.w * (r.vig - r.suma_meses)) as sin_meses,
      sum(r.w * r.base_siguiente) as b,
      sum(r.w * r.base_normalizada) filter (where r.base_siguiente is not null) as b_corr,
      sum(r.w * r.vig) filter (where r.base_siguiente is not null) as vigente_con_b,
      sum(r.w * r.propuesto) filter (where r.base_siguiente is not null) as propuesto_con_b,
      sum(r.w * r.vig) filter (where r.base_siguiente is null) as vigente_sin_b,
      sum(r.w * (r.vig - coalesce(r.propuesto, 0))) filter (
        where r.base_siguiente is not null and r.es_manual
      ) as delta_manual,
      sum(r.w * r.vig) filter (where r.base_con_b) as para_base,
      bool_or(r.en_mismas_sig) as en_mismas_sig
    from rs r
    group by 1, 2, 3, 4
  ),
  dec as materialized (
    select
      r.anio,
      case
        when r.decision_lote_id = any (coalesce((select pr.lotes_mesa from pr), '{}'::uuid[])) then 'mesa'
        when r.decision_lote_id is not null then 'lote'
        when r.decision_ia_fila_id is not null then 'ia'
        when r.decidido is null then 'sin_decidir'
        when r.origen = 'propuesta' then 'propuesta'
        when r.origen = 'escalada' then 'escalada'
        else 'manual'
      end as clase,
      count(*) as n,
      sum(r.w * r.vig) as u
    from rs r
    group by 1, 2
  ),
  aut as materialized (
    select
      r.anio,
      coalesce(r.decidido_por_nombre, '') as nombre,
      count(*) as n,
      sum(r.w * r.vig) as u,
      min((r.decidido_at at time zone 'America/Lima')::date) as desde,
      max((r.decidido_at at time zone 'America/Lima')::date) as hasta
    from rs r
    where r.decidido is not null
    group by 1, 2
  ),
  dia as materialized (
    select
      r.anio,
      (r.decidido_at at time zone 'America/Lima')::date as fecha,
      count(*) as n
    from rs r
    where r.decidido is not null
      and r.decidido_at is not null
    group by 1, 2
  ),
  cnt as materialized (
    select
      r.anio,
      count(*) as registros,
      count(*) filter (where r.decidido is not null and r.propuesto is distinct from r.propuesta_al_decidir) as propuesta_cambio,
      count(*) filter (where r.meses_propuestos is not null) as curva_cambio
    from rs r
    group by 1
  ),
  gm as materialized (
    select
      r.genero_id,
      r.mundo_id,
      coalesce(sum(r.vig) filter (where r.es_y), 0) as y_cierre,
      coalesce(sum(r.vig) filter (where r.es_y and r.tienda_id is null), 0) as y_base,
      coalesce(sum(r.vig) filter (where r.es_y and r.tienda_id is not null), 0)
        - coalesce(sum(r.vig) filter (where r.es_y and r.tienda_id is not null and r.en_mismas_sig and r.base_con_b), 0) as y_fuera,
      sum(r.base_siguiente) filter (where not r.es_y and r.tienda_id is null) as b,
      sum(r.base_normalizada) filter (where not r.es_y and r.tienda_id is null and r.base_siguiente is not null) as b_corr,
      coalesce(sum(r.propuesto) filter (where not r.es_y and r.tienda_id is null and r.base_siguiente is not null), 0) as propuesto_con_b,
      coalesce(sum(r.vig) filter (where not r.es_y and r.tienda_id is null and r.base_siguiente is not null), 0) as vigente_con_b,
      coalesce(sum(r.vig) filter (where not r.es_y and r.tienda_id is null and r.base_siguiente is null), 0) as vigente_sin_b,
      coalesce(sum(r.vig - coalesce(r.propuesto, 0)) filter (
        where not r.es_y and r.tienda_id is null and r.base_siguiente is not null and r.es_manual
      ), 0) as delta_manual,
      coalesce(sum(r.vig - coalesce(r.propuesto, 0)) filter (
        where not r.es_y and r.tienda_id is null and r.base_siguiente is not null and not r.es_manual
      ), 0) as delta_otras,
      coalesce(sum(r.vig) filter (
        where not r.es_y and r.tienda_id is not null and r.bloque <> 'cierres' and r.subbloque is not distinct from 'nuevas_anterior'
      ), 0) as nuevas_anterior,
      coalesce(sum(r.vig) filter (
        where not r.es_y and r.tienda_id is not null and r.bloque <> 'cierres' and r.subbloque is distinct from 'nuevas_anterior'
      ), 0) as aperturas,
      coalesce(sum(r.vig) filter (where not r.es_y and r.tienda_id is not null and r.bloque = 'cierres'), 0) as cierres,
      coalesce(sum(r.vig) filter (where not r.es_y), 0) as total
    from reg r
    group by 1, 2
  ),
  gmm as materialized (
    select
      q.genero_id,
      q.mundo_id,
      jsonb_agg(round(q.u) order by q.i) as meses,
      jsonb_agg(round(q.u_sn, 2) order by q.i) as meses_sn
    from (
      select
        r.genero_id,
        r.mundo_id,
        x.i,
        coalesce(sum(x.u), 0) as u,
        coalesce(sum(
          x.u / (
            case
              when jsonb_typeof(r.phi -> (x.i - 1)::integer) = 'number' then
                case
                  when (r.phi ->> (x.i - 1)::integer)::numeric > 0 then (r.phi ->> (x.i - 1)::integer)::numeric
                  else 1::numeric
                end
              else 1::numeric
            end
          )
        ), 0) as u_sn
      from reg r
      cross join lateral unnest(r.meses) with ordinality as x(u, i)
      where r.es_y
        and r.tienda_id is null
      group by 1, 2, 3
    ) q
    group by q.genero_id, q.mundo_id
  ),
  dimr as materialized (
    select
      case pr.desglose
        when 'genero' then r.genero_id::text
        when 'mundo' then r.mundo_id::text
        when 'linea' then r.gml_id::text
        when 'agrupacion_marca' then r.agrupacion_marca_id::text
        else coalesce(r.temporada, 'sin_temporada')
      end as d,
      r.es_y,
      r.tienda_id,
      r.w * r.vig as v,
      r.w * r.resto as v_resto
    from pr
    join rs r on true
    where pr.desglose in ('genero', 'mundo', 'linea', 'agrupacion_marca', 'temporada')
    union all
    select
      e.m ->> 'marca_id' as d,
      r.es_y,
      r.tienda_id,
      (e.m ->> 'participacion')::numeric * r.vig as v,
      (e.m ->> 'participacion')::numeric * r.resto as v_resto
    from pr
    join rec r on true
    cross join lateral jsonb_array_elements(r.pm) as e(m)
    where pr.desglose = 'marca'
      and r.con_pm
      and jsonb_typeof(e.m -> 'participacion') = 'number'
      and jsonb_typeof(e.m -> 'marca_id') = 'string'
      and (pr.unidad is null or e.m ->> 'marca_id' = pr.unidad::text)
  ),
  dimt as materialized (
    select
      z.d,
      z.es_y,
      z.tienda_id,
      sum(z.v) as v,
      sum(z.v_resto) as v_resto
    from dimr z
    group by 1, 2, 3
  ),
  dimg as materialized (
    select
      x.d,
      round(coalesce(sum(x.v) filter (where x.es_y and x.tienda_id is null), 0)) as y_base,
      round(coalesce(sum(x.v_resto) filter (where x.es_y and x.tienda_id is null), 0)) as y_resto,
      round(coalesce(sum(x.v) filter (where not x.es_y and x.tienda_id is null), 0)) as y1_base,
      coalesce(
        jsonb_agg(jsonb_build_array(x.tienda_id, round(x.v)) order by x.tienda_id) filter (where x.es_y and x.tienda_id is not null),
        '[]'::jsonb
      ) as y_tiendas,
      coalesce(
        jsonb_agg(jsonb_build_array(x.tienda_id, round(x.v)) order by x.tienda_id) filter (where not x.es_y and x.tienda_id is not null),
        '[]'::jsonb
      ) as y1_tiendas
    from dimt x
    group by x.d
  ),
  par as materialized (
    select
      q.gml_id,
      q.am_id,
      q.y_resto,
      q.y1,
      (dense_rank() over (order by q.gml_id) - 1) as i_gml,
      (dense_rank() over (order by q.am_id) - 1) as i_am
    from (
      select
        r.gml_id,
        r.agrupacion_marca_id as am_id,
        round(coalesce(sum(r.w * r.resto) filter (where r.es_y), 0)) as y_resto,
        round(coalesce(sum(r.w * r.vig) filter (where not r.es_y), 0)) as y1
      from rs r
      group by 1, 2
    ) q
    where q.y_resto <> 0
       or q.y1 <> 0
  )
  select jsonb_build_object(
    'huella', public.huella_proyeccion(pr.id),
    'resto', jsonb_build_object('pct', pr.resto_pct, 'sobre_base', pr.resto_sobre_base),
    'anios', (
      select jsonb_agg(
               jsonb_build_object(
                 'anio', z.anio,
                 'base', (
                   select jsonb_build_object(
                            'meses', coalesce(m.meses, '[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]'::jsonb),
                            'vigente', round(coalesce(t.vigente, 0)),
                            'propuesto', round(coalesce(t.propuesto, 0)),
                            'vendido', round(coalesce(t.vendido, 0)),
                            'sin_meses', round(coalesce(t.sin_meses, 0)),
                            'B', case when z.es_y then null else round(t.b) end,
                            'B_corr', case when z.es_y then null else round(t.b_corr, 2) end,
                            'vigente_con_B', case when z.es_y then null else round(coalesce(t.vigente_con_b, 0)) end,
                            'propuesto_con_B', case when z.es_y then null else round(coalesce(t.propuesto_con_b, 0)) end,
                            'vigente_sin_B', case when z.es_y then null else round(coalesce(t.vigente_sin_b, 0)) end,
                            'delta_manual', case when z.es_y then null else round(coalesce(t.delta_manual, 0)) end,
                            'delta_otras', case
                                             when z.es_y then null
                                             else round(coalesce(t.vigente_con_b, 0)) - round(coalesce(t.propuesto_con_b, 0))
                                                  - round(coalesce(t.delta_manual, 0))
                                           end,
                            'meses_sin_nino', case
                                                when z.es_y then coalesce(m.meses_sn, '[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]'::jsonb)
                                                else null
                                              end
                          )
                   from (select 1) uno
                   left join tot t on t.anio = z.anio and t.tienda_id is null
                   left join mes m on m.anio = z.anio and m.tienda_id is null
                 ),
                 'tiendas', coalesce((
                   select jsonb_agg(
                            jsonb_build_object(
                              't', t.tienda_id,
                              'bloque', t.bloque,
                              'subbloque', t.subbloque,
                              'meses', coalesce(m.meses, '[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]'::jsonb),
                              'vigente', round(coalesce(t.vigente, 0)),
                              'sin_meses', round(coalesce(t.sin_meses, 0)),
                              'para_base', case when z.es_y and t.en_mismas_sig then round(coalesce(t.para_base, 0)) else null end
                            )
                            order by t.tienda_id, t.bloque collate "C", t.subbloque collate "C"
                          )
                   from tot t
                   left join mes m
                     on m.anio = t.anio
                    and m.tienda_id = t.tienda_id
                    and m.bloque is not distinct from t.bloque
                    and m.subbloque is not distinct from t.subbloque
                   where t.anio = z.anio
                     and t.tienda_id is not null
                 ), '[]'::jsonb),
                 'decisiones', jsonb_build_object(
                   'mesa', (select jsonb_build_object('n', coalesce(sum(d.n), 0), 'u', round(coalesce(sum(d.u), 0)))
                            from dec d where d.anio = z.anio and d.clase = 'mesa'),
                   'lote', (select jsonb_build_object('n', coalesce(sum(d.n), 0), 'u', round(coalesce(sum(d.u), 0)))
                            from dec d where d.anio = z.anio and d.clase = 'lote'),
                   'ia', (select jsonb_build_object('n', coalesce(sum(d.n), 0), 'u', round(coalesce(sum(d.u), 0)))
                          from dec d where d.anio = z.anio and d.clase = 'ia'),
                   'propuesta', (select jsonb_build_object('n', coalesce(sum(d.n), 0), 'u', round(coalesce(sum(d.u), 0)))
                                 from dec d where d.anio = z.anio and d.clase = 'propuesta'),
                   'manual', (select jsonb_build_object('n', coalesce(sum(d.n), 0), 'u', round(coalesce(sum(d.u), 0)))
                              from dec d where d.anio = z.anio and d.clase = 'manual'),
                   'escalada', (select jsonb_build_object('n', coalesce(sum(d.n), 0), 'u', round(coalesce(sum(d.u), 0)))
                                from dec d where d.anio = z.anio and d.clase = 'escalada'),
                   'sin_decidir', (select jsonb_build_object('n', coalesce(sum(d.n), 0), 'u', round(coalesce(sum(d.u), 0)))
                                   from dec d where d.anio = z.anio and d.clase = 'sin_decidir'),
                   'autores', coalesce((
                     select jsonb_agg(
                              jsonb_build_object(
                                'nombre', u.nombre,
                                'n', u.n,
                                'u', round(u.u),
                                'desde', to_char(u.desde, 'YYYY-MM-DD'),
                                'hasta', to_char(u.hasta, 'YYYY-MM-DD')
                              )
                              order by u.u desc, u.nombre collate "C"
                            )
                     from aut u
                     where u.anio = z.anio
                   ), '[]'::jsonb),
                   'dia_pico', (
                     select jsonb_build_object('fecha', to_char(d.fecha, 'YYYY-MM-DD'), 'n', d.n)
                     from dia d
                     where d.anio = z.anio
                     order by d.n desc, d.fecha desc
                     limit 1
                   )
                 ),
                 'conteos', (
                   select jsonb_build_object(
                            'registros', coalesce(c.registros, 0),
                            'propuesta_cambio', coalesce(c.propuesta_cambio, 0),
                            'curva_cambio', coalesce(c.curva_cambio, 0)
                          )
                   from (select 1) uno
                   left join cnt c on c.anio = z.anio
                 )
               )
               order by z.anio
             )
      from (
        select pr.y as anio, true as es_y
        union all
        select pr.y + 1, false
      ) z
    ),
    'por_gm', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'g', g.genero_id,
                 'm', g.mundo_id,
                 'Y', jsonb_build_object(
                        'cierre', g.y_cierre,
                        'base', g.y_base,
                        'fuera_base_exacto', g.y_fuera,
                        'base_meses', coalesce(mm.meses, '[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]'::jsonb),
                        'base_meses_sin_nino', coalesce(mm.meses_sn, '[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]'::jsonb)
                      ),
                 'Y1', jsonb_build_object(
                         'B', g.b,
                         'B_corr', g.b_corr,
                         'propuesto_con_B', g.propuesto_con_b,
                         'vigente_con_B', g.vigente_con_b,
                         'vigente_sin_B', g.vigente_sin_b,
                         'delta_manual', g.delta_manual,
                         'delta_otras', g.delta_otras,
                         'nuevas_anterior', g.nuevas_anterior,
                         'aperturas', g.aperturas,
                         'cierres', g.cierres,
                         'total', g.total
                       )
               )
               order by g.genero_id, g.mundo_id
             )
      from gm g
      left join gmm mm
        on mm.genero_id = g.genero_id
       and mm.mundo_id = g.mundo_id
    ), '[]'::jsonb),
    'por_dim', case
      when pr.desglose in ('genero', 'mundo', 'linea', 'agrupacion_marca', 'marca', 'temporada') then coalesce((
        select jsonb_agg(
                 jsonb_build_object(
                   'd', x.d,
                   'Y', jsonb_build_object('base', x.y_base, 'base_resto', x.y_resto, 'tiendas', x.y_tiendas),
                   'Y1', jsonb_build_object('base', x.y1_base, 'tiendas', x.y1_tiendas)
                 )
                 order by x.d collate "C"
               )
        from dimg x
      ), '[]'::jsonb)
      else null
    end,
    'por_temporada', coalesce((
      select jsonb_agg(
               jsonb_build_object('temporada', x.temporada, 'Y1', x.y1, 'Y1_con_factor_Y', x.y1f)
               order by x.temporada collate "C" nulls last
             )
      from (
        select
          r.temporada,
          round(coalesce(sum(r.w * r.vig) filter (where not r.es_y), 0)) as y1,
          round(coalesce(sum(r.w * r.vig) filter (where not r.es_y and r.tienda_id is null and r.con_factor_y), 0)) as y1f
        from rs r
        group by r.temporada
      ) x
    ), '[]'::jsonb),
    'por_par', jsonb_build_object(
      'gml', coalesce((
        select jsonb_agg(q.gml_id order by q.i_gml)
        from (select distinct x.gml_id, x.i_gml from par x) q
      ), '[]'::jsonb),
      'am', coalesce((
        select jsonb_agg(q.am_id order by q.i_am)
        from (select distinct x.am_id, x.i_am from par x) q
      ), '[]'::jsonb),
      'filas', coalesce((
        select jsonb_agg(jsonb_build_array(x.i_gml, x.i_am, x.y_resto, x.y1) order by x.i_gml, x.i_am)
        from par x
      ), '[]'::jsonb)
    ),
    'mayores', coalesce((
      select jsonb_agg(
               jsonb_build_object('clave', x.clave, 'gml_id', x.gml_id, 'am_id', x.am_id, 'Y1', x.y1, 'B', x.b)
               order by x.orden
             )
      from (
        select
          r.clave,
          r.gml_id,
          r.agrupacion_marca_id as am_id,
          round(r.w * r.vig) as y1,
          round(r.w * r.base_siguiente) as b,
          row_number() over (order by r.w * r.vig desc, r.clave collate "C") as orden
        from rs r
        where not r.es_y
          and r.tienda_id is null
        order by r.w * r.vig desc, r.clave collate "C"
        limit 20
      ) x
    ), '[]'::jsonb),
    'sin_participacion_marca', case
      when pr.unidad is not null or pr.desglose is not distinct from 'marca' then (
        select jsonb_build_object(
                 'Y', coalesce(sum(r.vig) filter (where r.es_y), 0),
                 'Y1', coalesce(sum(r.vig) filter (where not r.es_y), 0)
               )
        from rec r
        where not r.con_pm
      )
      else null
    end
  )
  from pr;
$$;

revoke execute on function public.tablero_proyeccion(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.tablero_proyeccion(uuid, jsonb) to service_role;

comment on function public.tablero_proyeccion(uuid, jsonb) is
  'M14 0.19.0 (clase mesa: M7 07j E2, 0046): lo proyectado de una proyeccion agregado para el tablero de direccion, en un jsonb { huella (la de huella_proyeccion, misma sentencia), anios [Y, Y+1] con base (filas sin tienda: meses, vigente, propuesto, vendido, sin_meses, B, B_corr, con y sin B, meses_sin_nino), tiendas (filas de tienda por tienda, bloque y subbloque, con para_base), decisiones por origen (mesa > lote > ia > origen > sin decidir; mesa desde la 0046), autores, dia pico y conteos; por_gm (siempre toda la proyeccion); por_dim (desglose pedido, totales por elemento); por_temporada; por_par (gml x agrupacion de marca, para valorizar); mayores (20 filas base); sin_participacion_marca }. Filtros en p: gml_ids, agrupacion_marca_ids, temporadas, unidad_marca_id (estimado con por_marca de la fila base). Suma lo guardado, no recalcula. NULL si la proyeccion no existe. Solo lectura. Solo service_role.';

-- ===========================================================================================================================================
-- MEDICIÓN de `tablero_proyeccion` (base LOCAL, PostgreSQL 16, work_mem por defecto; fixture sintético: 400 GML x 4 agrupaciones x
-- {base, tienda} = 3 200 filas y 6 400 registros, un tercio decididos con 30 lotes de los que 20 son `mesa`; EXPLAIN (ANALYZE, BUFFERS),
-- cuatro llamadas por versión, alternando 0041 / 0046 / 0041 / 0046 en la misma transacción):
--   * 0041: 159-168 ms, temp 470/471 páginas, shared hit +0.
--   * 0046: 161-166 ms en caliente (una llamada en frío de 224 ms, como la 0041 en frío), temp 470/471 páginas, shared hit +5 (la lectura
--     de `pr.lotes_mesa`). Salida +60 bytes (la clave `mesa` en los dos años). No empeora.
--   La primera versión (columna `reg.es_mesa`) daba 166-172 ms y temp 977/979: descartada (ver sección 4).
-- Al aplicarla en `vector-two`, repetir la medición con la proyección real más grande (la 0041 midió 0,31-0,47 s).
-- ===========================================================================================================================================

-- ===========================================================================================================================================
-- 5. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0046_mesa_escritura', 'M7 07j E2 0.22.2: proyeccion_lote_filas objetivo, tienda_id y decision_lamina_id; aplicar_decision_mesa y respuesta_decision_mesa (lotes mesa y revertir_mesa); clase mesa en tablero_proyeccion')
on conflict (nombre) do nothing;
