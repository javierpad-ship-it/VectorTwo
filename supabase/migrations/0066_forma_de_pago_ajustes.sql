-- 0066 · Ajustes de la forma de pago (M8 · 08p, entrega E1; marcador `08P1b`; versión prevista `0.40.0 · Pagos`). Correcciones de la 0065
-- tras QA y la revisión de seguridad, antes de publicar.
--
-- Ficha: docs/modulos/08p-forma-de-pago.md §2.4, §3.2 y §5.1. Depende de 0050 (`compra_mes_corto`) y 0065 (las tres funciones que se
-- reemplazan).
--
-- Qué corrige (y nada más: mismos motivos, mismo orden de comprobaciones, mismas escrituras y misma respuesta que en la 0065):
--   1. QA 6, textos del historial.
--        * `desmarcar_pago_compra`: «se quito la marca de pagado» pasa a «se quitó la marca de pagado».
--        * `marcar_pago_compra` y `desmarcar_pago_compra`: la fecha del resumen deja el «15/03/2027» y pasa a «15-mar-27», como el resto
--          del historial de pagos (el resumen de `editar_pagos` lo arma TS con `fechaPagoCorta`, src/lib/compras/pagos.ts, y la ficha
--          escribe «Crédito 1 de 2 · 15-mar-27 → 30-mar-27»).
--          No había en las migraciones una función de día-mes-año; sí `compra_mes_corto(date)` (0050), que da «mar-2027» con los meses
--          cortos de es-PE («set» para septiembre, igual que `MESES_CORTOS` de TS). Se reúsa su mes con `split_part(…, '-', 1)` en vez de
--          copiar otra vez la lista de meses: así el rótulo del mes sale de un solo lugar en la base. `to_char` con `DD` y `YY` no depende
--          de `lc_time`.
--   2. Seguridad 2, lista blanca de roles (antes bastaba un perfil activo, con cualquier rol).
--        * `guardar_pagos_compra`: admin, planner y gerente_compras sin restricción por su rol; comprador restringido (solo su borrador,
--          como en la 0065); cualquier otro rol, `sin_permiso`. `p_actor.restringido = true` sigue restringiendo a quien sea: solo puede
--          ESTRECHAR permisos, nunca ampliarlos, y la API lo manda solo para el comprador (`actorCaptura`).
--        * `marcar_pago_compra`: perfil activo con rol admin, planner, gerente_compras o comprador; si no, `sin_permiso`.
--      Hoy `perfiles_rol_check` (0053) solo admite esos cuatro roles, así que nada cambia para nadie. Es defensa en profundidad: si mañana se
--      agrega un rol (p. ej. uno de solo lectura), no hereda en silencio el permiso de escribir la forma de pago ni de marcar pagos.
--      `desmarcar_pago_compra` ya exigía admin, planner o gerente_compras desde la 0065.
--
-- `create or replace` con las firmas IDÉNTICAS a la 0065 (en plpgsql una firma distinta crearía una sobrecarga nueva, no un reemplazo).
-- `create or replace` conserva dueño y privilegios; igual se repiten `revoke`/`grant` y los comentarios, que son repetibles. Las cláusulas
-- `security invoker` y `set search_path = ''` van en cada definición.
--
-- INOCUA para el código desplegado: mismas firmas, mismos motivos y la misma respuesta; solo cambian dos textos de `compra_eventos.resumen`
-- (que nadie analiza, se muestran tal cual) y el rechazo de un rol que hoy no existe.
--
-- Idempotente: se corre dos veces sin error. Sin bloques `do $$`, sin SQL dinámico, sin sentencias destructivas ni de borrado de objetos y
-- sin modificar filas existentes (los eventos ya escritos conservan su texto: el historial no se reescribe).

-- ===========================================================================================================================================
-- 1. `guardar_pagos_compra`: lista blanca de roles (Seguridad 2). Resto idéntico a la 0065 §3.3.
-- ===========================================================================================================================================
create or replace function public.guardar_pagos_compra(
  p_compra uuid,
  p_pagos_revision integer,
  p_con_igv boolean,
  p_pagos jsonb,
  p_motivo text,
  p_actor jsonb,
  p_resumen text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_pf public.perfiles%rowtype;
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_motivo text := nullif(btrim(p_motivo), '');
  v_c public.compras%rowtype;
  v_tenia boolean;
  v_antes jsonb;
  v_despues jsonb;
  v_accion text;
  v_revision integer;
  v_n integer;
  v_total numeric;
begin
  if v_perfil is not null then
    select * into v_pf from public.perfiles pf where pf.id = v_perfil and pf.activo;
  end if;
  -- Lista blanca (0066): admin, planner y gerente_compras sin restricción por rol; comprador restringido; cualquier otro rol (uno que se
  -- agregue mañana a `perfiles_rol_check`) no entra hasta que alguien decida qué puede hacer aquí.
  if v_pf.id is null or v_pf.rol is null or v_pf.rol not in ('admin', 'planner', 'gerente_compras', 'comprador') then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;
  v_restringido := v_restringido or v_pf.rol = 'comprador';
  if p_con_igv is null then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;

  select * into v_c from public.compras where id = p_compra for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cancelada');
  end if;
  if v_restringido and (v_c.estado <> 'borrador' or v_c.perfil_id is distinct from v_perfil) then
    return jsonb_build_object('ok', false, 'motivo', 'solo_borrador_propio');
  end if;
  if p_pagos_revision is null or v_c.pagos_revision <> p_pagos_revision then
    return jsonb_build_object('ok', false, 'motivo', 'pagos_cambio');
  end if;
  v_tenia := exists (select 1 from public.compra_pagos p where p.compra_id = p_compra);
  if v_c.etapa in ('propuesta', 'aprobacion_jpa', 'aprobacion_sa') and v_tenia then
    return jsonb_build_object('ok', false, 'motivo', 'en_aprobacion', 'detalle', jsonb_build_object('etapa', v_c.etapa));
  end if;
  if v_c.estado <> 'borrador' and v_motivo is null then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := public.compra_pagos_foto(p_compra);

  perform public.compra_escribir_pagos(p_compra, p_pagos, false);

  update public.compras
  set pagos_con_igv = p_con_igv,
      pagos_revision = pagos_revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_pf.nombre
  where id = p_compra
  returning pagos_revision into v_revision;

  v_despues := public.compra_pagos_foto(p_compra);
  v_accion := case when v_tenia then 'editar_pagos' else 'definir_pagos' end;
  select count(*), coalesce(sum(p.monto), 0) into v_n, v_total from public.compra_pagos p where p.compra_id = p_compra;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    v_accion,
    v_antes,
    v_despues,
    left(v_motivo, 300),
    left(coalesce(nullif(btrim(p_resumen), ''),
                  format('Forma de pago %s: %s parte(s), total %s %s, %s',
                         case when v_tenia then 'editada' else 'definida' end,
                         v_n, v_c.moneda, to_char(v_total, 'FM999,999,999,990.00'),
                         case when p_con_igv then 'con IGV' else 'sin IGV' end)), 300),
    v_perfil,
    v_pf.nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'pagos_revision', v_revision,
    'accion', v_accion
  );
end;
$$;

revoke execute on function public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) to service_role;

comment on function public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) is
  'M8 08p (0065, 0066): guarda la forma de pago completa (partes y pagos_con_igv) de una compra en una transaccion. Actor de perfiles, activo y con rol admin, planner, gerente_compras o comprador (lista blanca de la 0066; si no, sin_permiso); restringido si p_actor.restringido o rol comprador. Candado for no key update de la compra. Motivos: sin_permiso, datos_invalidos, no_encontrada, compra_cancelada, solo_borrador_propio, pagos_cambio, en_aprobacion (con partes ya guardadas; sin partes se permite completar), motivo_requerido (no borrador). Escribe con compra_escribir_pagos (CP001/CP002/CP003 se propagan), sube pagos_revision y updated_by_*, no toca revision, evento definir_pagos o editar_pagos con compra_pagos_foto antes y despues. Devuelve { ok, compra_id, pagos_revision, accion }. Solo service_role.';

-- ===========================================================================================================================================
-- 2. `marcar_pago_compra`: lista blanca de roles (Seguridad 2) y fecha «15-mar-27» en el resumen (QA 6). Resto idéntico a la 0065 §3.4.
-- ===========================================================================================================================================
create or replace function public.marcar_pago_compra(
  p_compra uuid,
  p_pago uuid,
  p_fecha date,
  p_esperado jsonb,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_pf public.perfiles%rowtype;
  v_c public.compras%rowtype;
  v_p public.compra_pagos%rowtype;
  v_antes jsonb;
  v_despues jsonb;
  v_revision integer;
  v_parte integer;
  v_de integer;
begin
  if v_perfil is not null then
    -- Lista blanca (0066): los cuatro roles de hoy, leídos de `perfiles`; un rol nuevo no marca pagos hasta que se decida.
    select * into v_pf from public.perfiles pf
    where pf.id = v_perfil and pf.activo and pf.rol in ('admin', 'planner', 'gerente_compras', 'comprador');
  end if;
  if v_pf.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;

  select * into v_c from public.compras where id = p_compra for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  select * into v_p from public.compra_pagos p where p.id = p_pago and p.compra_id = p_compra;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  if v_c.etapa is distinct from 'oc_emitida' then
    return jsonb_build_object('ok', false, 'motivo', 'sin_oc_emitida');
  end if;
  if jsonb_typeof(p_esperado) is distinct from 'object'
     or (p_esperado ->> 'fecha') is distinct from to_char(v_p.fecha, 'YYYY-MM-DD')
     -- `case` y no `or`: el orden de evaluación de un `or` no está garantizado y el cast fallaría con un monto que no es número. Entre
     -- paréntesis: sin ellos, el `then` del `case` cerraría la condición del `if` de plpgsql.
     or (case when jsonb_typeof(p_esperado -> 'monto') = 'number' then (p_esperado ->> 'monto')::numeric <> v_p.monto else true end) then
    return jsonb_build_object('ok', false, 'motivo', 'pago_cambio');
  end if;
  if v_p.pagado_el is not null then
    return jsonb_build_object('ok', false, 'motivo', 'ya_pagado');
  end if;
  if p_fecha is null or p_fecha > (now() at time zone 'America/Lima')::date or p_fecha < date '2020-01-01' then
    return jsonb_build_object('ok', false, 'motivo', 'fecha_invalida');
  end if;

  v_antes := jsonb_build_object('id', v_p.id, 'tipo', v_p.tipo, 'fecha', v_p.fecha, 'monto', v_p.monto, 'nota', v_p.nota,
                                'pagado_el', v_p.pagado_el, 'pagado_por_nombre', v_p.pagado_por_nombre);

  update public.compra_pagos
  set pagado_el = p_fecha,
      pagado_por_id = v_perfil,
      pagado_por_nombre = v_pf.nombre,
      pagado_registrado_at = now()
  where id = p_pago;

  update public.compras
  set pagos_revision = pagos_revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_pf.nombre
  where id = p_compra
  returning pagos_revision into v_revision;

  v_despues := v_antes || jsonb_build_object('pagado_el', p_fecha, 'pagado_por_nombre', v_pf.nombre);

  -- «Crédito 2 de 3»: posición de la parte dentro de su tipo, en el orden de lectura.
  select x.parte, x.de into v_parte, v_de
  from (
    select p.id,
           row_number() over (order by p.fecha, p.created_at, p.id)::integer as parte,
           count(*) over ()::integer as de
    from public.compra_pagos p
    where p.compra_id = p_compra and p.tipo = v_p.tipo
  ) x
  where x.id = p_pago;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'marcar_pago',
    v_antes,
    v_despues,
    null,
    -- Fecha «15-mar-27», como el resto del historial de pagos (0066).
    left(format('Pagos: %s %s de %s (%s %s) · pagado el %s',
                case v_p.tipo when 'adelanto' then 'Adelanto' when 'contado' then 'Contado' when 'credito' then 'Crédito' else v_p.tipo end,
                v_parte, v_de, v_c.moneda, to_char(v_p.monto, 'FM999,999,999,990.00'),
                to_char(p_fecha, 'DD') || '-' || split_part(public.compra_mes_corto(p_fecha), '-', 1) || '-' || to_char(p_fecha, 'YY')), 300),
    v_perfil,
    v_pf.nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'pago_id', p_pago,
    'pagos_revision', v_revision
  );
end;
$$;

revoke execute on function public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb) to service_role;

comment on function public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb) is
  'M8 08p (0065, 0066): marca una parte como pagada con su fecha real. Perfil activo con rol admin, planner, gerente_compras o comprador, leido de perfiles (lista blanca de la 0066; si no, sin_permiso). Candado for no key update de la compra. Motivos: sin_permiso, pago_no_encontrado (no existe o no es de la compra), sin_oc_emitida (etapa distinta de oc_emitida; la cancelada despues de la OC si se marca), pago_cambio (p_esperado { fecha, monto } distinto de lo guardado), ya_pagado, fecha_invalida (futura en Lima o anterior a 2020). Escribe pagado_el, pagado_por_id, pagado_por_nombre (de perfiles) y pagado_registrado_at; sube pagos_revision y updated_by_*; evento marcar_pago con antes y despues de la parte y resumen con la fecha dd-mmm-aa. Devuelve { ok, compra_id, pago_id, pagos_revision }. Solo service_role.';

-- ===========================================================================================================================================
-- 3. `desmarcar_pago_compra`: «se quitó» con tilde y fecha «15-mar-27» en el resumen (QA 6). Resto idéntico a la 0065 §3.5.
-- ===========================================================================================================================================
create or replace function public.desmarcar_pago_compra(
  p_compra uuid,
  p_pago uuid,
  p_motivo text,
  p_esperado jsonb,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_pf public.perfiles%rowtype;
  v_motivo text := nullif(btrim(p_motivo), '');
  v_c public.compras%rowtype;
  v_p public.compra_pagos%rowtype;
  v_antes jsonb;
  v_despues jsonb;
  v_revision integer;
  v_parte integer;
  v_de integer;
begin
  if v_perfil is not null then
    select * into v_pf from public.perfiles pf
    where pf.id = v_perfil and pf.activo and pf.rol in ('admin', 'planner', 'gerente_compras');
  end if;
  if v_pf.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;

  select * into v_c from public.compras where id = p_compra for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  select * into v_p from public.compra_pagos p where p.id = p_pago and p.compra_id = p_compra;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  if jsonb_typeof(p_esperado) is distinct from 'object'
     or (p_esperado ->> 'fecha') is distinct from to_char(v_p.fecha, 'YYYY-MM-DD')
     -- `case` y no `or`: el orden de evaluación de un `or` no está garantizado y el cast fallaría con un monto que no es número. Entre
     -- paréntesis: sin ellos, el `then` del `case` cerraría la condición del `if` de plpgsql.
     or (case when jsonb_typeof(p_esperado -> 'monto') = 'number' then (p_esperado ->> 'monto')::numeric <> v_p.monto else true end) then
    return jsonb_build_object('ok', false, 'motivo', 'pago_cambio');
  end if;
  if v_p.pagado_el is null then
    return jsonb_build_object('ok', false, 'motivo', 'no_pagado');
  end if;
  if v_motivo is null or char_length(v_motivo) > 300 then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := jsonb_build_object('id', v_p.id, 'tipo', v_p.tipo, 'fecha', v_p.fecha, 'monto', v_p.monto, 'nota', v_p.nota,
                                'pagado_el', v_p.pagado_el, 'pagado_por_nombre', v_p.pagado_por_nombre);

  update public.compra_pagos
  set pagado_el = null,
      pagado_por_id = null,
      pagado_por_nombre = null,
      pagado_registrado_at = null
  where id = p_pago;

  update public.compras
  set pagos_revision = pagos_revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_pf.nombre
  where id = p_compra
  returning pagos_revision into v_revision;

  v_despues := v_antes || jsonb_build_object('pagado_el', null, 'pagado_por_nombre', null);

  select x.parte, x.de into v_parte, v_de
  from (
    select p.id,
           row_number() over (order by p.fecha, p.created_at, p.id)::integer as parte,
           count(*) over ()::integer as de
    from public.compra_pagos p
    where p.compra_id = p_compra and p.tipo = v_p.tipo
  ) x
  where x.id = p_pago;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'desmarcar_pago',
    v_antes,
    v_despues,
    v_motivo,
    -- Tilde y fecha «15-mar-27», como el resto del historial de pagos (0066).
    left(format('Pagos: %s %s de %s (%s %s) · se quitó la marca de pagado del %s',
                case v_p.tipo when 'adelanto' then 'Adelanto' when 'contado' then 'Contado' when 'credito' then 'Crédito' else v_p.tipo end,
                v_parte, v_de, v_c.moneda, to_char(v_p.monto, 'FM999,999,999,990.00'),
                to_char(v_p.pagado_el, 'DD') || '-' || split_part(public.compra_mes_corto(v_p.pagado_el), '-', 1) || '-' || to_char(v_p.pagado_el, 'YY')), 300),
    v_perfil,
    v_pf.nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'pago_id', p_pago,
    'pagos_revision', v_revision
  );
end;
$$;

revoke execute on function public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb) to service_role;

comment on function public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb) is
  'M8 08p (0065, 0066): quita la marca de pagado de una parte, con motivo. Exige en la base perfil activo con rol admin, planner o gerente_compras leido de perfiles (el rol de p_actor no se lee; si no, sin_permiso). Candado for no key update de la compra. Motivos: sin_permiso, pago_no_encontrado, pago_cambio (p_esperado { fecha, monto }), no_pagado, motivo_requerido (1 a 300). Vacia pagado_el, pagado_por_id, pagado_por_nombre y pagado_registrado_at; sube pagos_revision y updated_by_*; evento desmarcar_pago con el motivo y resumen con la fecha dd-mmm-aa. Devuelve { ok, compra_id, pago_id, pagos_revision }. Solo service_role.';

-- ===========================================================================================================================================
-- 4. Poscondición (solo lee; falla en voz alta). Sin `do $$`, como la 0065: cada `select` devuelve una fila solo si algo falla y el cast
--    del mensaje a `integer` aborta. `values` de dos filas o más a propósito (con una sola, el planificador pliega el mensaje constante y
--    el cast aborta aunque el `where` sea falso).
-- ===========================================================================================================================================
-- (a) Las tres funciones: una sola definición por nombre (ninguna sobrecarga), `security invoker`, `search_path` vacío y ejecutables por
-- service_role y por nadie más.
select ('0066 poscondicion: la funcion ' || f.sig || ' falta, tiene sobrecargas, es security definer, no fija search_path vacio o tiene privilegios de mas o de menos')::integer
  from (values ('public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text)', 'guardar_pagos_compra'),
               ('public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb)', 'marcar_pago_compra'),
               ('public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb)', 'desmarcar_pago_compra')) as f(sig, nombre)
 where case
         when to_regprocedure(f.sig) is null then true
         else (select count(*) from pg_catalog.pg_proc p
                where p.pronamespace = 'public'::regnamespace and p.proname = f.nombre) <> 1
              or (select p.prosecdef or p.proconfig is distinct from array['search_path=""']
                    from pg_catalog.pg_proc p where p.oid = to_regprocedure(f.sig))
              or has_function_privilege('anon', f.sig, 'execute')
              or has_function_privilege('authenticated', f.sig, 'execute')
              or not has_function_privilege('service_role', f.sig, 'execute')
       end;

-- (b) El rótulo de fecha que usan los resúmenes: «15-mar-27» y «set» para septiembre.
select ('0066 poscondicion: el rotulo de fecha de ' || e.d::text || ' no es ' || e.esperado)::integer
  from (values (date '2027-03-15', '15-mar-27'),
               (date '2026-09-01', '01-set-26')) as e(d, esperado)
 where to_char(e.d, 'DD') || '-' || split_part(public.compra_mes_corto(e.d), '-', 1) || '-' || to_char(e.d, 'YY') is distinct from e.esperado;

-- ===========================================================================================================================================
-- 5. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0066_forma_de_pago_ajustes', 'M8 08p E1 (08P1b): ajustes tras QA y seguridad. guardar_pagos_compra y marcar_pago_compra con lista blanca de roles leida de perfiles (otro rol: sin_permiso); resumenes de marcar_pago y desmarcar_pago con fecha dd-mmm-aa (compra_mes_corto) y «se quitó» con tilde. Mismas firmas, sin sobrecargas')
on conflict (nombre) do nothing;
