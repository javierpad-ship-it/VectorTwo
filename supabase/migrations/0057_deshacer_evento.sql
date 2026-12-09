-- 0057 · Deshacer un evento de la proyección viva (M7 · 07k, entrega E2b, marcador `07K2`; decisiones propuestas 425 a 431 y 437).
--
-- Ficha: docs/modulos/07k-proyeccion-continua.md §12 (plan de E2, ajustado con la segunda opinión del `arquitecto-revisor`): §12.0 (B1, I1,
-- I3, I6, M1, M2, M3, M4 y M7), §12.2.1 (contrato y pasos), §12.2.2 (validación local), §12.4 (reglas de Deshacer) y §12.6 (R17 a R26, R34).
-- Reutiliza las convenciones de la `0055` (07K1) y la `0056` (07K3).
-- Depende de 0000 (`perfiles`), 0018 (`proyecciones` y sus tablas hijas), 0035 (`migraciones_aplicadas`) y 0055 (`es_viva`, `foto_motivo`,
-- `calculo_incompleto`, `proyeccion_eventos` con el único parcial `proyeccion_eventos_deshace_uniq`, `proyeccion_cambios`, `evento_id` en
-- los registros y los triggers `guardia_proyeccion` e `historial_cambios`).
--
-- QUÉ CREA: UNA función, `deshacer_evento_proyeccion(p jsonb) returns jsonb`. Ninguna tabla, columna, índice, `check` ni trigger nuevo o
-- cambiado (el índice y la función de lectura de §12.2.3 no entran: la medición de E2a no los pidió).
--
-- POR QUÉ EN SQL (§12.2): (1) el evento `deshacer` y la escritura son UNA transacción: con el patrón de TypeScript (inserta el evento y
-- después escribe), una escritura que fallara dejaría un `deshacer` sin cambios que, por `proyeccion_eventos_deshace_uniq` y la
-- inmutabilidad de la tabla, bloquearía para siempre el deshacer de ese evento; (2) «restaurar solo si el registro sigue como lo dejó el
-- evento y nadie lo reescribió desde que se planificó» se comprueba con los registros bloqueados, en el orden de los demás escritores;
-- (3) todo o nada: una unidad de tienda escribe total, filas y base del año siguiente, y a medias rompería la tienda y `Σ meses = vigente`.
-- Patrón de `aplicar_decision_mesa` (0046/0053/0055): el servidor calcula con el motor de TypeScript QUÉ escribir (`planDeshacer`, B2) y la
-- función lo aplica de una vez con las comprobaciones bajo candado.
--
-- ENTRADA (la arma solo el servidor; nunca viene del navegador):
--   p = {
--     evento: { proyeccion_id uuid, deshace_evento_id uuid, perfil_id uuid, nota?: text (<= 300, se recorta; vacía = null),
--               resumen: objeto (<= 12 KB) con huella (64 hexadecimales en minúscula) y unidades (arreglo no vacío; cada una con
--               forma 'base' | 'fila_tienda' | 'mover' | 'reescalar') },
--     esperado_proyeccion: { calculado_at: timestamptz | null, hasta_periodo: date },          (leídos al planificar; B1)
--     registros: [ { id (proyeccion_fila_anios.id), restaura: boolean,
--                    esperado: { updated_at: timestamptz,                                    (SIEMPRE; B1)
--                                decision?: { decidido, origen, nota, crecimiento_pct, compara_decidido: boolean } },
--                                                                     (presente si y solo si restaura: el `despues` del último cambio
--                                                                      del evento sobre el registro; I1 y M2)
--                    set: { …lista fija… } } ],                       (puede ser {} salvo con restaura: solo bloquea y compara; I6)
--     tiendas:   [ { id (proyeccion_tiendas.id), restaura, esperado: { updated_at, decision?: { decidido, origen, nota,
--                    compara_decidido } }, set } ],
--     finales:   [ { tienda_id, anio, forma: 'mover' | 'reescalar' | 'fila_tienda', decidido: int | null, suma_fijadas: int,
--                    suma_vigente: int } ]                            (estado final por (tienda, año) tocado; I6)
--   }
--   `registros`, `tiendas` y `finales` pueden faltar (= []). `usuario_nombre` y `rol` del evento se leen de `perfiles` (no del cuerpo).
--   Lista fija de `set`: registros `vendido`, `propuesto`, `meses`, `origen_meses`, `curva_origen_usada`, `meses_propuestos`,
--   `curva_origen_propuesta`, `base_siguiente`, `base_normalizada`, `avisos`, `explicacion`, `metodo`, `crecimiento_pct`, `decidido`,
--   `origen`, `propuesta_al_decidir`, `nota`, `decidido_at`, `decidido_por_id`, `decidido_por_nombre`, `decision_ia_fila_id`,
--   `decision_lote_id`; tiendas `vendido`, `propuesto`, `decidido`, `origen`, `propuesta_al_decidir`, `nota`, `decidido_at`,
--   `decidido_por_id`, `decidido_por_nombre`.
--   `meses_propuestos` (integer[] de 12 o null, check de la 0018) y `curva_origen_propuesta` (jsonb o null) entran por QA H1: el
--   servidor manda las dos en null en todo registro cuyo `meses` reescribe el deshacer; si no, «Aplicar curva» copiaría a `meses` un
--   reparto pendiente calculado sobre la cifra de antes del deshacer, que suma otra cosa (mismo patrón que `aplicar_lote` de la 0055).
--   `finales` lleva la forma POR (tienda, año) y cada final se comprueba solo (QA H2): en una unidad «mover» del año Y el final de Y
--   va `mover` y el de Y+1 `fila_tienda` o `reescalar`; nada exige que los finales de una misma tienda o unidad compartan forma.
-- SALIDA: { evento_id, repetida: boolean, registros: n, tiendas: m }   (n y m = piezas ESCRITAS, las de `set` no vacío; 0 si repetida).
--
-- PASOS (§12.2.1, en este orden):
--   1. Forma (DE001): ids uuid, `restaura` booleano, `esperado.updated_at` en toda pieza, `esperado.decision` si y solo si `restaura`,
--      huella y unidades del resumen, a lo sumo 2 000 registros y 200 tiendas sin ids repetidos, al menos un `restaura`, `set` dentro de
--      la lista fija y con tipos válidos, `finales` sin (tienda_id, anio) repetidos.
--   2. Autor (M3): perfil activo admin, planner o gerente de compras, bloqueado `for key share` (como la 0043); si no, DE008.
--   3. Candado de la fila: `proyecciones` `for no key update` (el primer candado de tablas de proyección, como la 0055 y la 0056).
--   4. Con el candado: es la viva (`es_viva`, `en_trabajo`, sin `foto_motivo`, activa), si no DE002; sin cálculo vivo (15 minutos, la ventana
--      de la guardia y de `limiteCalculoVivo`) ni `calculo_incompleto`, si no DE003; `calculado_at` y `hasta_periodo` iguales a los del
--      plan, si no DE006 (B1).
--   5. El evento: existe, es de esta proyección y es deshacible (`decision`, `ia`, `decision_tienda` sin rampa cambiada, o
--      `deshacer` CON `deshace_evento_id`), si no DE004. Si ya lo deshizo otro evento: mismo perfil y misma huella → `repetida` sin
--      escribir (I3); si no, DE005.
--      «Rampa cambiada» es el criterio de la E2a (decisión 438), el mismo de `cambioLaRampa` (historial-reglas.ts) y `rampaCambiada`
--      (deshacer-reglas.ts), para que la lista y la función no discrepen: con la clave `rampa_antes` en el resumen, la rampa cambió solo
--      si `rampa_despues` viene y no es null (`rampasDelResumen` lo deja null cuando la rampa se reenvió igual, así que `rampa: true` solo
--      dice que el cuerpo traía rampa); si `rampa_despues` falta, no cambió (en TS es `undefined`). Sin `rampa_antes` (eventos de E1) vale
--      `rampa: true`. `resumen` siempre es objeto (check de la 0055), así que `?` mira claves y no elementos de un array.
--   6. Candados de las hijas en el orden de `aplicar_decision_mesa`: `proyeccion_fila_anios` `for update` por (fila_id, anio) y después
--      `proyeccion_tiendas` `for update` por (tienda_id, anio). Se bloquean las piezas del payload Y todos los registros y totales de las
--      (tienda, año) de `finales` (así la poscondición del paso 11 lee la tienda entera bloqueada). Toda pieza debe ser de esta proyección
--      y estar activa (registro y fila), si no DE006.
--   7. Condiciones (cualquiera → DE006, nada se escribe): toda pieza con `updated_at` = el del plan (B1: «aplicar curva» o un cálculo que
--      reescribió sin cambiar la decisión); con `restaura`, además: al menos un cambio de ESE evento sobre el registro; su decisión de hoy
--      = `esperado.decision` (`origen`, `nota`, `crecimiento_pct` siempre; `decidido` solo con `compara_decidido`, I1); ningún cambio de
--      otro evento (o sin evento) con `created_at` mayor que el del ÚLTIMO cambio del evento (M2, cierra A → B → A); y, si es del año en
--      curso y `set.decidido` no es nulo, `set.decidido >= vendido` de hoy (M4).
--      Solo cuentan los cambios con `proyeccion_cambios.activo` (QA H8), ni como «cambio del evento» ni como «cambio posterior»: TypeScript
--      lee el historial sin los `activo = false` (`CambioDeshacer`, «los cambios activos de ESE evento») y la función no debe discrepar.
--      Hoy ningún camino deja uno inactivo (la tabla es inmutable y nadie los inserta así), pero la columna existe.
--   8. Firma (M3): un `set.decidido_por_id` cuyo perfil ya no existe se escribe nulo conservando `decidido_por_nombre` (0043 S2), en lugar
--      de un 23503. Los perfiles nombrados se bloquean `for key share` antes, para que no se borren entre la comprobación y la escritura.
--   9. Inserta el evento `deshacer` (el id lo pone la base). Si el único parcial salta, se relee el que ganó y vale la regla del paso 5.
--  10. Pasada 2: `update` con la lista fija de las piezas con `set` no vacío; las `restaura` llevan además `evento_id` = el evento nuevo
--      (las derivadas no lo tocan: la guardia lo anula si cambia su decisión). `row_count = 1` por sentencia, si no DE006.
--  11. Poscondiciones: por registro escrito con `meses`, `Σ meses = coalesce(decidido, propuesto)` (regla 49, R12), si no DE007; por cada
--      `final`, sobre TODOS los registros activos de la tienda en ese año y su total: `decidido` del total, Σ de las fijadas (origen manual
--      con cifra) y Σ vigente iguales a los del plan, y con `forma = 'mover'` además Σ fijadas <= total (D3 de 07b); si no, DE009.
--  12. Devuelve { evento_id, repetida: false, registros, tiendas }.
--   Los triggers de la 0055 hacen el resto: la guardia sube la revisión una vez (y toma la foto de referencia si faltara) e
--   `historial_cambios` escribe los cambios del deshacer con su `evento_id`, que es lo que permite REHACER con esta misma función.
--   La función NO cambia `proyecciones.updated_at` (R26; la ruta lo cambia después con `refrescarResumen`, M7): solo bloquea la fila.
--
-- CÓDIGOS (patrón de PV001 a PV006, decisión 394): DE001 `payload_invalido` (500), DE002 `no_es_viva` (409), DE003 `calculo_en_curso`
-- (409), DE004 `no_deshacible` (409), DE005 `ya_deshecho` (409), DE006 `datos_cambiaron` (409), DE007 `meses_descuadrados` (500), DE008
-- `perfil_no_valido` (403), DE009 `tienda_descuadrada` (500). El mensaje empieza por el nombre del código; DE001, DE006, DE007 y DE009
-- llevan después de «: » el detalle (qué pieza y por qué) para el log. Los topes de tamaño (más de 2 000 registros o 200 tiendas, resumen de
-- más de 12 KB; Seguridad H3) son DE001 con mensaje `payload_invalido: demasiado_grande: …` y DETAIL `demasiado_grande`, para que
-- TypeScript los distinga de un payload mal armado.
--
-- PRECISIONES RESPECTO A LA FICHA (lo que la ficha deja abierto se resolvió con lo más estricto):
--   P1. `finales` debe ser EXACTAMENTE el conjunto de (tienda, año) de las piezas de tienda del payload (registros de una fila con tienda y
--       totales): falta uno o sobra uno → DE001. Y la unidad de tienda debe traer TODOS los registros activos (registro y fila) de cada
--       (tienda, año) de `finales` (I6): si uno activo falta en el payload → DE001 (es un error del planificador: sin un cálculo, que el
--       paso 4 excluye, no aparecen registros nuevos). El total de tienda puede no venir (no hay total en todas las tiendas); si existe
--       y no viene, igual se bloquea y la poscondición lo lee.
--   P2. Una pieza con `restaura = true` y `set` vacío → DE001 (restaurar es escribir el «antes», que difiere del «después» vigente).
--   P3. `resumen.unidades` es obligatorio (arreglo no vacío con `forma` válida): un rehacer usa la forma guardada (§12.4.2).
--   P4. `bajo_vendido` (M4) se aplica también a un total de tienda restaurado, contra `proyeccion_tiendas.vendido` (§12.4.3, punto 3).
--   P5. Los tipos de `set` y de `esperado` se validan con `jsonb_populate_record` y casts dentro de un bloque de excepción: un tipo malo es
--       DE001 y no un 22P02 suelto (también un `meses_propuestos` que no es arreglo de enteros; `curva_origen_propuesta` es jsonb y
--       acepta cualquier valor JSON). Una violación de `check` en la pasada 2 (p. ej. `decision_ia_fila_id` sin origen manual) sale con su
--       código de Postgres (también 500): es un payload mal armado que el planificador no debe producir.
--
-- CONCURRENCIA (§12.4.6): mismo orden de candados que la 0056 (fila de `proyecciones` → hijas; registros por (fila_id, anio) y totales por
-- (tienda_id, anio), como la mesa), así que con lotes, mesa, cola larga, pase y otro deshacer se ordena sin interbloqueo. Dos deshacer
-- del mismo evento se ordenan ya en el paso 3: el segundo encuentra el primero en el paso 5 (`repetida` o DE005); el paso 9 es la red.
-- Riesgo M1 (compartido con lotes y mesa): una sentencia de TypeScript de varias filas que ya tiene una fila y `proyeccion_revision`
-- puede esperar un registro que tiene la función mientras la función espera la revisión en su pasada 2; Postgres aborta a uno (40P01) y
-- nada queda a medias. La ruta responde `409 operacion_cruzada` si el abortado es el deshacer (tests/integracion/deshacer.int.test.ts).
--
-- REGLAS DE LA CASA: `create or replace`, `language plpgsql`, `volatile`, `security invoker`, `set search_path = ''`, todo calificado con
-- `public.`, cuerpo SIN comentarios `--` (el SQL Editor de Supabase los parsea mal dentro de `$$`), `revoke execute … from public, anon,
-- authenticated` y `grant execute … to service_role`, `comment on function`.
-- IDEMPOTENTE: solo `create or replace`, `revoke`/`grant`/`comment` repetibles, la poscondición (bloque `do $$ … $$` que solo lee y falla
-- en voz alta, como la sección 12 de la 0055) y el registro con `on conflict do nothing`. Sin tablas, columnas, `check`, triggers, `drop`,
-- `delete`, `truncate` ni `update` a nivel de migración.
-- INOCUA PARA LA 0.31.0 (E2a, publicada): solo crea una función que nadie llama. Se aplica ANTES del código de E2b.

-- ===========================================================================================================================================
-- 1. `deshacer_evento_proyeccion(p jsonb) returns jsonb`
-- ===========================================================================================================================================
create or replace function public.deshacer_evento_proyeccion(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_ev jsonb;
  v_esp jsonb;
  v_regs jsonb;
  v_tis jsonb;
  v_fins jsonb;
  v_resumen jsonb;
  v_huella text;
  v_nota text;
  v_proy_id uuid;
  v_des_id uuid;
  v_perfil uuid;
  v_calc timestamptz;
  v_hasta date;
  v_rol text;
  v_usuario text;
  v_proy public.proyecciones%rowtype;
  v_xev public.proyeccion_eventos%rowtype;
  v_ex public.proyeccion_eventos%rowtype;
  v_a public.proyeccion_fila_anios%rowtype;
  v_w public.proyeccion_fila_anios%rowtype;
  v_s public.proyeccion_fila_anios%rowtype;
  v_t public.proyeccion_tiendas%rowtype;
  v_tw public.proyeccion_tiendas%rowtype;
  v_ts public.proyeccion_tiendas%rowtype;
  v_r jsonb;
  v_d jsonb;
  v_set jsonb;
  v_f jsonb;
  v_reg_ids uuid[] := '{}'::uuid[];
  v_ti_ids uuid[] := '{}'::uuid[];
  v_fin_claves text[] := '{}'::text[];
  v_fin_tiendas uuid[] := '{}'::uuid[];
  v_fin_anios integer[] := '{}'::integer[];
  v_piezas_claves text[] := '{}'::text[];
  v_clave text;
  v_restaura boolean;
  v_alguna boolean := false;
  v_tienda uuid;
  v_fila_activa boolean;
  v_ultimo timestamptz;
  v_nuevo uuid;
  v_n integer;
  v_escritos integer := 0;
  v_escritas integer := 0;
  v_suma bigint;
  v_total integer;
  v_fijadas bigint;
  v_vigente bigint;
  v_re_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_cols_reg constant text[] := array[
    'vendido', 'propuesto', 'meses', 'origen_meses', 'curva_origen_usada', 'meses_propuestos', 'curva_origen_propuesta', 'base_siguiente',
    'base_normalizada', 'avisos', 'explicacion', 'metodo', 'crecimiento_pct', 'decidido', 'origen', 'propuesta_al_decidir', 'nota',
    'decidido_at', 'decidido_por_id', 'decidido_por_nombre', 'decision_ia_fila_id', 'decision_lote_id'
  ];
  v_cols_ti constant text[] := array[
    'vendido', 'propuesto', 'decidido', 'origen', 'propuesta_al_decidir', 'nota', 'decidido_at', 'decidido_por_id', 'decidido_por_nombre'
  ];
  v_dec_reg constant text[] := array['decidido', 'origen', 'nota', 'crecimiento_pct', 'compara_decidido'];
  v_dec_ti constant text[] := array['decidido', 'origen', 'nota', 'compara_decidido'];
begin
  v_ev := p -> 'evento';
  v_esp := p -> 'esperado_proyeccion';
  v_regs := coalesce(p -> 'registros', '[]'::jsonb);
  v_tis := coalesce(p -> 'tiendas', '[]'::jsonb);
  v_fins := coalesce(p -> 'finales', '[]'::jsonb);
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(v_ev) is distinct from 'object'
     or jsonb_typeof(v_esp) is distinct from 'object' or jsonb_typeof(v_regs) <> 'array' or jsonb_typeof(v_tis) <> 'array'
     or jsonb_typeof(v_fins) <> 'array' then
    raise exception 'payload_invalido: evento, esperado_proyeccion, registros, tiendas o finales con forma incorrecta' using errcode = 'DE001';
  end if;
  if jsonb_typeof(v_ev -> 'proyeccion_id') is distinct from 'string' or (v_ev ->> 'proyeccion_id') !~ v_re_uuid
     or jsonb_typeof(v_ev -> 'deshace_evento_id') is distinct from 'string' or (v_ev ->> 'deshace_evento_id') !~ v_re_uuid
     or jsonb_typeof(v_ev -> 'perfil_id') is distinct from 'string' or (v_ev ->> 'perfil_id') !~ v_re_uuid then
    raise exception 'payload_invalido: evento.proyeccion_id, deshace_evento_id o perfil_id no son uuid' using errcode = 'DE001';
  end if;
  v_proy_id := (v_ev ->> 'proyeccion_id')::uuid;
  v_des_id := (v_ev ->> 'deshace_evento_id')::uuid;
  v_perfil := (v_ev ->> 'perfil_id')::uuid;

  v_resumen := v_ev -> 'resumen';
  if jsonb_typeof(v_resumen) is distinct from 'object' then
    raise exception 'payload_invalido: evento.resumen no es un objeto' using errcode = 'DE001';
  end if;
  if pg_column_size(v_resumen) > 12288 then
    raise exception 'payload_invalido: demasiado_grande: evento.resumen pasa de 12 KB'
      using errcode = 'DE001', detail = 'demasiado_grande';
  end if;
  if jsonb_typeof(v_resumen -> 'huella') is distinct from 'string' or (v_resumen ->> 'huella') !~ '^[0-9a-f]{64}$' then
    raise exception 'payload_invalido: evento.resumen.huella no son 64 hexadecimales' using errcode = 'DE001';
  end if;
  v_huella := v_resumen ->> 'huella';
  if jsonb_typeof(v_resumen -> 'unidades') is distinct from 'array' or jsonb_array_length(v_resumen -> 'unidades') = 0
     or exists (
       select 1 from jsonb_array_elements(v_resumen -> 'unidades') as u
        where jsonb_typeof(u.value) <> 'object'
           or coalesce(u.value ->> 'forma', '') not in ('base', 'fila_tienda', 'mover', 'reescalar')
     ) then
    raise exception 'payload_invalido: evento.resumen.unidades vacio o con una forma desconocida' using errcode = 'DE001';
  end if;
  if coalesce(jsonb_typeof(v_ev -> 'nota'), 'null') not in ('null', 'string') then
    raise exception 'payload_invalido: evento.nota no es texto' using errcode = 'DE001';
  end if;
  v_nota := nullif(btrim(coalesce(v_ev ->> 'nota', '')), '');
  if v_nota is not null and char_length(v_nota) > 300 then
    raise exception 'payload_invalido: evento.nota pasa de 300 caracteres' using errcode = 'DE001';
  end if;

  if not (v_esp ? 'calculado_at') or coalesce(jsonb_typeof(v_esp -> 'calculado_at'), 'null') not in ('null', 'string')
     or jsonb_typeof(v_esp -> 'hasta_periodo') is distinct from 'string' then
    raise exception 'payload_invalido: esperado_proyeccion sin calculado_at o hasta_periodo' using errcode = 'DE001';
  end if;
  begin
    v_calc := (v_esp ->> 'calculado_at')::timestamptz;
    v_hasta := (v_esp ->> 'hasta_periodo')::date;
  exception when others then
    raise exception 'payload_invalido: esperado_proyeccion.calculado_at o hasta_periodo con formato incorrecto' using errcode = 'DE001';
  end;

  if jsonb_array_length(v_regs) > 2000 or jsonb_array_length(v_tis) > 200 then
    raise exception 'payload_invalido: demasiado_grande: mas de 2000 registros o de 200 tiendas'
      using errcode = 'DE001', detail = 'demasiado_grande';
  end if;

  for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
    if jsonb_typeof(v_r) <> 'object' or jsonb_typeof(v_r -> 'id') is distinct from 'string' or (v_r ->> 'id') !~ v_re_uuid
       or jsonb_typeof(v_r -> 'restaura') is distinct from 'boolean' or jsonb_typeof(v_r -> 'esperado') is distinct from 'object'
       or jsonb_typeof(v_r -> 'esperado' -> 'updated_at') is distinct from 'string'
       or jsonb_typeof(v_r -> 'set') is distinct from 'object' then
      raise exception 'payload_invalido: registro sin id uuid, restaura booleano, esperado.updated_at o set objeto' using errcode = 'DE001';
    end if;
    if (v_r ->> 'id')::uuid = any (v_reg_ids) then
      raise exception 'payload_invalido: el registro % aparece dos veces', v_r ->> 'id' using errcode = 'DE001';
    end if;
    v_reg_ids := v_reg_ids || (v_r ->> 'id')::uuid;
    v_restaura := (v_r ->> 'restaura')::boolean;
    v_set := v_r -> 'set';
    v_d := v_r -> 'esperado' -> 'decision';
    if exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_cols_reg)) then
      raise exception 'payload_invalido: set del registro % con una columna fuera de la lista fija', v_r ->> 'id' using errcode = 'DE001';
    end if;
    if v_restaura then
      v_alguna := true;
      if v_set = '{}'::jsonb then
        raise exception 'payload_invalido: el registro % restaura con set vacio', v_r ->> 'id' using errcode = 'DE001';
      end if;
      if jsonb_typeof(v_d) is distinct from 'object'
         or exists (select 1 from unnest(v_dec_reg) as k where not (v_d ? k))
         or exists (select 1 from jsonb_object_keys(v_d) as k where k <> all (v_dec_reg))
         or jsonb_typeof(v_d -> 'compara_decidido') <> 'boolean'
         or coalesce(v_d ->> 'origen', 'manual') not in ('propuesta', 'manual', 'escalada') then
        raise exception 'payload_invalido: el registro % restaura sin esperado.decision completa', v_r ->> 'id' using errcode = 'DE001';
      end if;
    elsif coalesce(jsonb_typeof(v_d), 'null') <> 'null' then
      raise exception 'payload_invalido: el registro % no restaura y trae esperado.decision', v_r ->> 'id' using errcode = 'DE001';
    end if;
    begin
      perform (v_r -> 'esperado' ->> 'updated_at')::timestamptz;
      v_s := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
      if v_restaura then
        perform (v_d ->> 'decidido')::integer, (v_d ->> 'crecimiento_pct')::numeric;
      end if;
    exception when others then
      raise exception 'payload_invalido: el registro % trae un valor con tipo incorrecto (%)', v_r ->> 'id', sqlerrm using errcode = 'DE001';
    end;
  end loop;

  for v_r in select e.value from jsonb_array_elements(v_tis) as e loop
    if jsonb_typeof(v_r) <> 'object' or jsonb_typeof(v_r -> 'id') is distinct from 'string' or (v_r ->> 'id') !~ v_re_uuid
       or jsonb_typeof(v_r -> 'restaura') is distinct from 'boolean' or jsonb_typeof(v_r -> 'esperado') is distinct from 'object'
       or jsonb_typeof(v_r -> 'esperado' -> 'updated_at') is distinct from 'string'
       or jsonb_typeof(v_r -> 'set') is distinct from 'object' then
      raise exception 'payload_invalido: total de tienda sin id uuid, restaura booleano, esperado.updated_at o set objeto' using errcode = 'DE001';
    end if;
    if (v_r ->> 'id')::uuid = any (v_ti_ids) then
      raise exception 'payload_invalido: el total de tienda % aparece dos veces', v_r ->> 'id' using errcode = 'DE001';
    end if;
    v_ti_ids := v_ti_ids || (v_r ->> 'id')::uuid;
    v_restaura := (v_r ->> 'restaura')::boolean;
    v_set := v_r -> 'set';
    v_d := v_r -> 'esperado' -> 'decision';
    if exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_cols_ti)) then
      raise exception 'payload_invalido: set del total de tienda % con una columna fuera de la lista fija', v_r ->> 'id' using errcode = 'DE001';
    end if;
    if v_restaura then
      v_alguna := true;
      if v_set = '{}'::jsonb then
        raise exception 'payload_invalido: el total de tienda % restaura con set vacio', v_r ->> 'id' using errcode = 'DE001';
      end if;
      if jsonb_typeof(v_d) is distinct from 'object'
         or exists (select 1 from unnest(v_dec_ti) as k where not (v_d ? k))
         or exists (select 1 from jsonb_object_keys(v_d) as k where k <> all (v_dec_ti))
         or jsonb_typeof(v_d -> 'compara_decidido') <> 'boolean'
         or coalesce(v_d ->> 'origen', 'manual') not in ('propuesta', 'manual') then
        raise exception 'payload_invalido: el total de tienda % restaura sin esperado.decision completa', v_r ->> 'id' using errcode = 'DE001';
      end if;
    elsif coalesce(jsonb_typeof(v_d), 'null') <> 'null' then
      raise exception 'payload_invalido: el total de tienda % no restaura y trae esperado.decision', v_r ->> 'id' using errcode = 'DE001';
    end if;
    begin
      perform (v_r -> 'esperado' ->> 'updated_at')::timestamptz;
      v_ts := jsonb_populate_record(null::public.proyeccion_tiendas, v_set);
      if v_restaura then
        perform (v_d ->> 'decidido')::integer;
      end if;
    exception when others then
      raise exception 'payload_invalido: el total de tienda % trae un valor con tipo incorrecto (%)', v_r ->> 'id', sqlerrm using errcode = 'DE001';
    end;
  end loop;

  if not v_alguna then
    raise exception 'payload_invalido: ninguna pieza restaura' using errcode = 'DE001';
  end if;

  for v_f in select e.value from jsonb_array_elements(v_fins) as e loop
    if jsonb_typeof(v_f) <> 'object' or jsonb_typeof(v_f -> 'tienda_id') is distinct from 'string' or (v_f ->> 'tienda_id') !~ v_re_uuid
       or jsonb_typeof(v_f -> 'anio') is distinct from 'number' or not (v_f ? 'decidido')
       or jsonb_typeof(v_f -> 'decidido') not in ('number', 'null')
       or jsonb_typeof(v_f -> 'suma_fijadas') is distinct from 'number' or jsonb_typeof(v_f -> 'suma_vigente') is distinct from 'number'
       or coalesce(v_f ->> 'forma', '') not in ('mover', 'reescalar', 'fila_tienda') then
      raise exception 'payload_invalido: final sin tienda_id, anio, forma, decidido, suma_fijadas o suma_vigente' using errcode = 'DE001';
    end if;
    begin
      perform (v_f ->> 'anio')::integer, (v_f ->> 'decidido')::integer, (v_f ->> 'suma_fijadas')::bigint, (v_f ->> 'suma_vigente')::bigint;
    exception when others then
      raise exception 'payload_invalido: final con anio, decidido o sumas que no son enteros' using errcode = 'DE001';
    end;
    if v_f ->> 'forma' = 'mover' and v_f -> 'decidido' = 'null'::jsonb then
      raise exception 'payload_invalido: un final mover lleva el total decidido' using errcode = 'DE001';
    end if;
    v_clave := lower(v_f ->> 'tienda_id') || '#' || ((v_f ->> 'anio')::integer)::text;
    if v_clave = any (v_fin_claves) then
      raise exception 'payload_invalido: el final % aparece dos veces', v_clave using errcode = 'DE001';
    end if;
    v_fin_claves := v_fin_claves || v_clave;
    v_fin_tiendas := v_fin_tiendas || (v_f ->> 'tienda_id')::uuid;
    v_fin_anios := v_fin_anios || (v_f ->> 'anio')::integer;
  end loop;

  select pf.rol, left(coalesce(nullif(btrim(pf.nombre), ''), 'Usuario'), 200)
    into v_rol, v_usuario
    from public.perfiles pf
   where pf.id = v_perfil
     and pf.activo
     and pf.rol in ('admin', 'planner', 'gerente_compras')
     for key share;
  if not found then
    raise exception 'perfil_no_valido' using errcode = 'DE008';
  end if;

  select * into v_proy
    from public.proyecciones
   where id = v_proy_id
     for no key update;
  if not found or not v_proy.activo or not v_proy.es_viva or v_proy.estado <> 'en_trabajo' or v_proy.foto_motivo is not null then
    raise exception 'no_es_viva' using errcode = 'DE002';
  end if;
  if v_proy.calculo_incompleto
     or (v_proy.calculando_desde is not null and v_proy.calculando_desde > now() - interval '15 minutes') then
    raise exception 'calculo_en_curso' using errcode = 'DE003';
  end if;
  if v_proy.calculado_at is distinct from v_calc or v_proy.hasta_periodo is distinct from v_hasta then
    raise exception 'datos_cambiaron: la proyeccion se recalculo o avanzo el corte desde el plan' using errcode = 'DE006';
  end if;

  select * into v_xev
    from public.proyeccion_eventos
   where id = v_des_id
     and proyeccion_id = v_proy_id;
  if not found
     or not (v_xev.tipo in ('decision', 'ia', 'decision_tienda') or (v_xev.tipo = 'deshacer' and v_xev.deshace_evento_id is not null))
     or (v_xev.tipo = 'decision_tienda' and case
           when v_xev.resumen ? 'rampa_antes'
             then (v_xev.resumen ? 'rampa_despues') and jsonb_typeof(v_xev.resumen -> 'rampa_despues') <> 'null'
           else coalesce(v_xev.resumen -> 'rampa', 'false'::jsonb) = 'true'::jsonb end) then
    raise exception 'no_deshacible' using errcode = 'DE004';
  end if;
  select * into v_ex
    from public.proyeccion_eventos
   where deshace_evento_id = v_des_id;
  if found then
    if v_ex.perfil_id is not distinct from v_perfil and v_ex.resumen ->> 'huella' = v_huella then
      return jsonb_build_object('evento_id', v_ex.id, 'repetida', true, 'registros', 0, 'tiendas', 0);
    end if;
    raise exception 'ya_deshecho' using errcode = 'DE005';
  end if;

  perform 1
     from public.proyeccion_fila_anios a
     join public.proyeccion_filas f on f.id = a.fila_id
    where f.proyeccion_id = v_proy_id
      and (a.id = any (v_reg_ids)
           or (f.tienda_id, a.anio) in (select x.t, x.y from unnest(v_fin_tiendas, v_fin_anios) as x(t, y)))
    order by a.fila_id, a.anio
      for update of a;
  perform 1
     from public.proyeccion_tiendas t
    where t.proyeccion_id = v_proy_id
      and (t.id = any (v_ti_ids)
           or (t.tienda_id, t.anio) in (select x.t, x.y from unnest(v_fin_tiendas, v_fin_anios) as x(t, y)))
    order by t.tienda_id, t.anio
      for update;

  for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
    select a.* into v_a
      from public.proyeccion_fila_anios a
      join public.proyeccion_filas f on f.id = a.fila_id
     where a.id = (v_r ->> 'id')::uuid
       and f.proyeccion_id = v_proy_id;
    if not found then
      raise exception 'datos_cambiaron: el registro % no es de esta proyeccion', v_r ->> 'id' using errcode = 'DE006';
    end if;
    select f.tienda_id, f.activo into v_tienda, v_fila_activa
      from public.proyeccion_filas f
     where f.id = v_a.fila_id;
    if not v_a.activo or not v_fila_activa then
      raise exception 'datos_cambiaron: el registro % o su fila estan inactivos', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if v_tienda is not null then
      v_clave := v_tienda::text || '#' || v_a.anio::text;
      if not (v_clave = any (v_fin_claves)) then
        raise exception 'payload_invalido: el registro de tienda % no tiene final para %', v_r ->> 'id', v_clave using errcode = 'DE001';
      end if;
      v_piezas_claves := v_piezas_claves || v_clave;
    end if;
  end loop;
  for v_r in select e.value from jsonb_array_elements(v_tis) as e loop
    select t.* into v_t
      from public.proyeccion_tiendas t
     where t.id = (v_r ->> 'id')::uuid
       and t.proyeccion_id = v_proy_id;
    if not found then
      raise exception 'datos_cambiaron: el total de tienda % no es de esta proyeccion', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if not v_t.activo then
      raise exception 'datos_cambiaron: el total de tienda % esta inactivo', v_r ->> 'id' using errcode = 'DE006';
    end if;
    v_clave := v_t.tienda_id::text || '#' || v_t.anio::text;
    if not (v_clave = any (v_fin_claves)) then
      raise exception 'payload_invalido: el total de tienda % no tiene final para %', v_r ->> 'id', v_clave using errcode = 'DE001';
    end if;
    v_piezas_claves := v_piezas_claves || v_clave;
  end loop;
  select x.c into v_clave
    from unnest(v_fin_claves) as x(c)
   where not (x.c = any (v_piezas_claves))
   limit 1;
  if v_clave is not null then
    raise exception 'payload_invalido: el final % no corresponde a ninguna pieza del payload', v_clave using errcode = 'DE001';
  end if;
  select a.id::text into v_clave
    from public.proyeccion_fila_anios a
    join public.proyeccion_filas f on f.id = a.fila_id
   where f.proyeccion_id = v_proy_id
     and a.activo
     and f.activo
     and (f.tienda_id, a.anio) in (select x.t, x.y from unnest(v_fin_tiendas, v_fin_anios) as x(t, y))
     and not (a.id = any (v_reg_ids))
   limit 1;
  if v_clave is not null then
    raise exception 'payload_invalido: el registro activo % de una tienda del plan no viene en el payload', v_clave using errcode = 'DE001';
  end if;

  for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
    select a.* into v_a from public.proyeccion_fila_anios a where a.id = (v_r ->> 'id')::uuid;
    if v_a.updated_at is distinct from (v_r -> 'esperado' ->> 'updated_at')::timestamptz then
      raise exception 'datos_cambiaron: el registro % se reescribio desde el plan', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if not (v_r ->> 'restaura')::boolean then
      continue;
    end if;
    v_d := v_r -> 'esperado' -> 'decision';
    select max(c.created_at) into v_ultimo
      from public.proyeccion_cambios c
     where c.fila_anio_id = v_a.id
       and c.evento_id = v_des_id
       and c.activo;
    if v_ultimo is null then
      raise exception 'datos_cambiaron: el registro % no tiene cambios del evento', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if v_a.origen is distinct from (v_d ->> 'origen')
       or v_a.nota is distinct from (v_d ->> 'nota')
       or v_a.crecimiento_pct is distinct from (v_d ->> 'crecimiento_pct')::numeric
       or ((v_d ->> 'compara_decidido')::boolean and v_a.decidido is distinct from (v_d ->> 'decidido')::integer) then
      raise exception 'datos_cambiaron: la decision del registro % ya no es la que dejo el evento', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if exists (
      select 1 from public.proyeccion_cambios c
       where c.fila_anio_id = v_a.id
         and c.evento_id is distinct from v_des_id
         and c.activo
         and c.created_at > v_ultimo
    ) then
      raise exception 'datos_cambiaron: el registro % cambio despues del evento', v_r ->> 'id' using errcode = 'DE006';
    end if;
    v_set := v_r -> 'set';
    if v_a.anio = v_proy.anio_en_curso and v_set ? 'decidido' and (v_set ->> 'decidido') is not null
       and (v_set ->> 'decidido')::integer < v_a.vendido then
      raise exception 'datos_cambiaron: el registro % quedaria bajo lo vendido (%)', v_r ->> 'id', v_a.vendido using errcode = 'DE006';
    end if;
  end loop;
  for v_r in select e.value from jsonb_array_elements(v_tis) as e loop
    select t.* into v_t from public.proyeccion_tiendas t where t.id = (v_r ->> 'id')::uuid;
    if v_t.updated_at is distinct from (v_r -> 'esperado' ->> 'updated_at')::timestamptz then
      raise exception 'datos_cambiaron: el total de tienda % se reescribio desde el plan', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if not (v_r ->> 'restaura')::boolean then
      continue;
    end if;
    v_d := v_r -> 'esperado' -> 'decision';
    select max(c.created_at) into v_ultimo
      from public.proyeccion_cambios c
     where c.proyeccion_tienda_id = v_t.id
       and c.evento_id = v_des_id
       and c.activo;
    if v_ultimo is null then
      raise exception 'datos_cambiaron: el total de tienda % no tiene cambios del evento', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if v_t.origen is distinct from (v_d ->> 'origen')
       or v_t.nota is distinct from (v_d ->> 'nota')
       or ((v_d ->> 'compara_decidido')::boolean and v_t.decidido is distinct from (v_d ->> 'decidido')::integer) then
      raise exception 'datos_cambiaron: la decision del total de tienda % ya no es la que dejo el evento', v_r ->> 'id' using errcode = 'DE006';
    end if;
    if exists (
      select 1 from public.proyeccion_cambios c
       where c.proyeccion_tienda_id = v_t.id
         and c.evento_id is distinct from v_des_id
         and c.activo
         and c.created_at > v_ultimo
    ) then
      raise exception 'datos_cambiaron: el total de tienda % cambio despues del evento', v_r ->> 'id' using errcode = 'DE006';
    end if;
    v_set := v_r -> 'set';
    if v_t.anio = v_proy.anio_en_curso and v_set ? 'decidido' and (v_set ->> 'decidido') is not null
       and (v_set ->> 'decidido')::integer < v_t.vendido then
      raise exception 'datos_cambiaron: el total de tienda % quedaria bajo lo vendido (%)', v_r ->> 'id', v_t.vendido using errcode = 'DE006';
    end if;
  end loop;

  perform 1
     from public.perfiles pe
    where pe.id in (
      select (e.value -> 'set' ->> 'decidido_por_id')::uuid
        from jsonb_array_elements(v_regs) as e
       where (e.value -> 'set' ->> 'decidido_por_id') is not null
      union
      select (e.value -> 'set' ->> 'decidido_por_id')::uuid
        from jsonb_array_elements(v_tis) as e
       where (e.value -> 'set' ->> 'decidido_por_id') is not null
    )
    order by pe.id
      for key share;

  begin
    insert into public.proyeccion_eventos (proyeccion_id, tipo, deshace_evento_id, resumen, nota, perfil_id, usuario_nombre, rol)
    values (v_proy_id, 'deshacer', v_des_id, v_resumen, v_nota, v_perfil, v_usuario, v_rol)
    returning id into v_nuevo;
  exception
    when unique_violation then
      select * into v_ex
        from public.proyeccion_eventos
       where deshace_evento_id = v_des_id;
      if found and v_ex.perfil_id is not distinct from v_perfil and v_ex.resumen ->> 'huella' = v_huella then
        return jsonb_build_object('evento_id', v_ex.id, 'repetida', true, 'registros', 0, 'tiendas', 0);
      end if;
      raise exception 'ya_deshecho' using errcode = 'DE005';
  end;

  for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
    v_set := v_r -> 'set';
    if v_set = '{}'::jsonb then
      continue;
    end if;
    v_restaura := (v_r ->> 'restaura')::boolean;
    v_s := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
    update public.proyeccion_fila_anios a
       set vendido = case when v_set ? 'vendido' then v_s.vendido else a.vendido end,
           propuesto = case when v_set ? 'propuesto' then v_s.propuesto else a.propuesto end,
           meses = case when v_set ? 'meses' then v_s.meses else a.meses end,
           origen_meses = case when v_set ? 'origen_meses' then v_s.origen_meses else a.origen_meses end,
           curva_origen_usada = case when v_set ? 'curva_origen_usada' then v_s.curva_origen_usada else a.curva_origen_usada end,
           meses_propuestos = case when v_set ? 'meses_propuestos' then v_s.meses_propuestos else a.meses_propuestos end,
           curva_origen_propuesta = case when v_set ? 'curva_origen_propuesta' then v_s.curva_origen_propuesta else a.curva_origen_propuesta end,
           base_siguiente = case when v_set ? 'base_siguiente' then v_s.base_siguiente else a.base_siguiente end,
           base_normalizada = case when v_set ? 'base_normalizada' then v_s.base_normalizada else a.base_normalizada end,
           avisos = case when v_set ? 'avisos' then v_s.avisos else a.avisos end,
           explicacion = case when v_set ? 'explicacion' then v_s.explicacion else a.explicacion end,
           metodo = case when v_set ? 'metodo' then v_s.metodo else a.metodo end,
           crecimiento_pct = case when v_set ? 'crecimiento_pct' then v_s.crecimiento_pct else a.crecimiento_pct end,
           decidido = case when v_set ? 'decidido' then v_s.decidido else a.decidido end,
           origen = case when v_set ? 'origen' then v_s.origen else a.origen end,
           propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_s.propuesta_al_decidir else a.propuesta_al_decidir end,
           nota = case when v_set ? 'nota' then v_s.nota else a.nota end,
           decidido_at = case when v_set ? 'decidido_at' then v_s.decidido_at else a.decidido_at end,
           decidido_por_id = case
             when not (v_set ? 'decidido_por_id') then a.decidido_por_id
             when v_s.decidido_por_id is not null
                  and not exists (select 1 from public.perfiles pe where pe.id = v_s.decidido_por_id) then null
             else v_s.decidido_por_id
           end,
           decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_s.decidido_por_nombre else a.decidido_por_nombre end,
           decision_ia_fila_id = case when v_set ? 'decision_ia_fila_id' then v_s.decision_ia_fila_id else a.decision_ia_fila_id end,
           decision_lote_id = case when v_set ? 'decision_lote_id' then v_s.decision_lote_id else a.decision_lote_id end,
           evento_id = case when v_restaura then v_nuevo else a.evento_id end
     where a.id = (v_r ->> 'id')::uuid
       and a.activo
    returning a.* into v_w;
    get diagnostics v_n = row_count;
    if v_n <> 1 then
      raise exception 'datos_cambiaron: el registro % no se pudo escribir', v_r ->> 'id' using errcode = 'DE006';
    end if;
    v_escritos := v_escritos + 1;
    if v_w.meses is not null then
      select sum(x) into v_suma from unnest(v_w.meses) as x;
      if coalesce(v_suma, 0) <> coalesce(v_w.decidido, v_w.propuesto, 0) then
        raise exception 'meses_descuadrados: el registro % suma % en meses y su vigente es %', v_w.id, coalesce(v_suma, 0),
          coalesce(v_w.decidido, v_w.propuesto, 0) using errcode = 'DE007';
      end if;
    end if;
  end loop;

  for v_r in select e.value from jsonb_array_elements(v_tis) as e loop
    v_set := v_r -> 'set';
    if v_set = '{}'::jsonb then
      continue;
    end if;
    v_restaura := (v_r ->> 'restaura')::boolean;
    v_ts := jsonb_populate_record(null::public.proyeccion_tiendas, v_set);
    update public.proyeccion_tiendas t
       set vendido = case when v_set ? 'vendido' then v_ts.vendido else t.vendido end,
           propuesto = case when v_set ? 'propuesto' then v_ts.propuesto else t.propuesto end,
           decidido = case when v_set ? 'decidido' then v_ts.decidido else t.decidido end,
           origen = case when v_set ? 'origen' then v_ts.origen else t.origen end,
           propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_ts.propuesta_al_decidir else t.propuesta_al_decidir end,
           nota = case when v_set ? 'nota' then v_ts.nota else t.nota end,
           decidido_at = case when v_set ? 'decidido_at' then v_ts.decidido_at else t.decidido_at end,
           decidido_por_id = case
             when not (v_set ? 'decidido_por_id') then t.decidido_por_id
             when v_ts.decidido_por_id is not null
                  and not exists (select 1 from public.perfiles pe where pe.id = v_ts.decidido_por_id) then null
             else v_ts.decidido_por_id
           end,
           decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_ts.decidido_por_nombre else t.decidido_por_nombre end,
           evento_id = case when v_restaura then v_nuevo else t.evento_id end
     where t.id = (v_r ->> 'id')::uuid
       and t.activo
    returning t.* into v_tw;
    get diagnostics v_n = row_count;
    if v_n <> 1 then
      raise exception 'datos_cambiaron: el total de tienda % no se pudo escribir', v_r ->> 'id' using errcode = 'DE006';
    end if;
    v_escritas := v_escritas + 1;
  end loop;

  for v_f in select e.value from jsonb_array_elements(v_fins) as e loop
    v_tienda := (v_f ->> 'tienda_id')::uuid;
    v_total := null;
    select t.decidido into v_total
      from public.proyeccion_tiendas t
     where t.proyeccion_id = v_proy_id
       and t.tienda_id = v_tienda
       and t.anio = (v_f ->> 'anio')::integer
       and t.activo;
    select coalesce(sum(a.decidido) filter (where a.origen = 'manual' and a.decidido is not null), 0),
           coalesce(sum(coalesce(a.decidido, a.propuesto, 0)), 0)
      into v_fijadas, v_vigente
      from public.proyeccion_fila_anios a
      join public.proyeccion_filas f on f.id = a.fila_id
     where f.proyeccion_id = v_proy_id
       and f.tienda_id = v_tienda
       and a.anio = (v_f ->> 'anio')::integer
       and a.activo
       and f.activo;
    if v_total is distinct from (v_f ->> 'decidido')::integer
       or v_fijadas <> (v_f ->> 'suma_fijadas')::bigint
       or v_vigente <> (v_f ->> 'suma_vigente')::bigint
       or (v_f ->> 'forma' = 'mover' and v_fijadas > v_total) then
      raise exception 'tienda_descuadrada: %#% queda con total %, fijadas % y vigente % (el plan: %, %, %, forma %)',
        v_tienda, v_f ->> 'anio', v_total, v_fijadas, v_vigente, v_f ->> 'decidido', v_f ->> 'suma_fijadas', v_f ->> 'suma_vigente',
        v_f ->> 'forma' using errcode = 'DE009';
    end if;
  end loop;

  return jsonb_build_object('evento_id', v_nuevo, 'repetida', false, 'registros', v_escritos, 'tiendas', v_escritas);
end;
$$;

revoke execute on function public.deshacer_evento_proyeccion(jsonb) from public, anon, authenticated;
grant execute on function public.deshacer_evento_proyeccion(jsonb) to service_role;
comment on function public.deshacer_evento_proyeccion(jsonb) is
  'M7 07k E2b (0057, 07K2): deshace (o rehace) un evento decision, ia, decision_tienda sin rampa cambiada o deshacer con deshace_evento_id de la proyeccion viva, en UNA transaccion, todo o nada. El servidor arma el payload (evento con resumen.huella y resumen.unidades, esperado_proyeccion, registros y tiendas con restaura, esperado.updated_at, esperado.decision y set de lista fija, finales por tienda y anio). Autor perfil activo admin, planner o gerente_compras (DE008); candados proyeccion for no key update, registros for update por (fila_id, anio) y totales por (tienda_id, anio); viva DE002, calculo DE003, calculado_at y hasta_periodo DE006; evento deshacible DE004; ya deshecho DE005 salvo mismo perfil y huella (repetida); updated_at de toda pieza, decision vigente igual a la que dejo el evento, sin cambio posterior de otro evento y sin quedar bajo lo vendido DE006; firma de un perfil borrado a NULL con su nombre; inserta el evento deshacer; Sigma meses = vigente DE007; estado final por tienda y anio DE009. Devuelve evento_id, repetida, registros y tiendas escritos. No cambia proyecciones.updated_at. Solo service_role.';

-- ===========================================================================================================================================
-- 2. Poscondición (falla en voz alta: aplicada como UNA consulta, como `execute_sql`, el `raise` revierte el archivo entero)
-- ===========================================================================================================================================
-- Solo lee. La función existe con su firma, `security invoker`, `search_path` vacío y `volatile`; anon y authenticated no la ejecutan (ni
-- por PUBLIC) y service_role sí (se mira solo si los roles existen); el único parcial que da R18 sigue; los triggers de la 0055 que hacen
-- el resto siguen como estaban (4 `guardia_proyeccion`, 2 `historial_cambios`, 3 `historial_inmutable`).
do $$
declare
  v_oid oid := pg_catalog.to_regprocedure('public.deshacer_evento_proyeccion(jsonb)');
  v_falta text;
begin
  if v_oid is null then
    raise exception '0057 poscondicion: falta public.deshacer_evento_proyeccion(jsonb)';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_proc p
     where p.oid = v_oid
       and not p.prosecdef
       and p.provolatile = 'v'
       and p.prorettype = 'jsonb'::regtype
       and p.proconfig = array['search_path=""']
  ) then
    raise exception '0057 poscondicion: deshacer_evento_proyeccion no es security invoker, volatile, jsonb y con search_path vacio';
  end if;
  select string_agg(r.rolname, ', ' order by r.rolname) into v_falta
    from pg_catalog.pg_roles r
   where r.rolname in ('anon', 'authenticated')
     and pg_catalog.has_function_privilege(r.oid, v_oid, 'EXECUTE');
  if v_falta is not null then
    raise exception '0057 poscondicion: ejecutan deshacer_evento_proyeccion: %', v_falta;
  end if;
  if exists (
    select 1 from pg_catalog.pg_proc p, pg_catalog.aclexplode(p.proacl) x
     where p.oid = v_oid and x.grantee = 0 and x.privilege_type = 'EXECUTE'
  ) then
    raise exception '0057 poscondicion: PUBLIC ejecuta deshacer_evento_proyeccion';
  end if;
  if exists (select 1 from pg_catalog.pg_roles r where r.rolname = 'service_role')
     and not pg_catalog.has_function_privilege('service_role', v_oid, 'EXECUTE') then
    raise exception '0057 poscondicion: service_role no ejecuta deshacer_evento_proyeccion';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_index i
     where i.indexrelid = pg_catalog.to_regclass('public.proyeccion_eventos_deshace_uniq')
       and i.indisunique
       and i.indpred is not null
  ) then
    raise exception '0057 poscondicion: falta el unico parcial proyeccion_eventos_deshace_uniq (R18)';
  end if;
  if (select count(*) from pg_catalog.pg_trigger tg
       where tg.tgname = 'guardia_proyeccion' and not tg.tgisinternal
         and tg.tgrelid in ('public.proyeccion_filas'::regclass, 'public.proyeccion_fila_anios'::regclass,
                            'public.proyeccion_tiendas'::regclass, 'public.proyeccion_crecimientos'::regclass)) <> 4
     or (select count(*) from pg_catalog.pg_trigger tg
          where tg.tgname = 'historial_cambios' and not tg.tgisinternal
            and tg.tgrelid in ('public.proyeccion_fila_anios'::regclass, 'public.proyeccion_tiendas'::regclass)) <> 2
     or (select count(*) from pg_catalog.pg_trigger tg
          where tg.tgname = 'historial_inmutable' and not tg.tgisinternal
            and tg.tgrelid in ('public.proyeccion_eventos'::regclass, 'public.proyeccion_cambios'::regclass,
                               'public.proyeccion_fotos_referencia'::regclass)) <> 3 then
    raise exception '0057 poscondicion: los triggers guardia_proyeccion, historial_cambios o historial_inmutable de la 0055 no estan completos';
  end if;
end
$$;

-- ===========================================================================================================================================
-- 3. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0057_deshacer_evento', 'M7 07k E2b (07K2): deshacer_evento_proyeccion (DE001 a DE009): deshace o rehace un evento de la viva en una transaccion, con candados proyeccion -> registros -> tiendas, condiciones bajo candado (updated_at, decision vigente, sin cambio posterior, bajo lo vendido), idempotencia por perfil y huella (repetida) y estado final por tienda y anio')
on conflict (nombre) do nothing;
